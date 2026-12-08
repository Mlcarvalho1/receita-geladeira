import "server-only";
import { and, desc, eq, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { criarAlerta } from "@/server/alertas";
import { encontrarSinais } from "@/server/sinais";
import { diaAtual } from "@/server/protocolo/servico";
import type { ProtocoloAcesso } from "./paciente";

/** Pode marcar até o fim do dia de hoje (não dá para marcar dias futuros). */
function diaPermitido(p: ProtocoloAcesso, dia: number) {
  return dia >= 1 && dia <= diaAtual(p);
}

export async function marcarDose(p: ProtocoloAcesso, doseId: string, marcado: boolean) {
  const [d] = await db.select().from(t.doses).where(and(eq(t.doses.id, doseId), eq(t.doses.protocolId, p.id)));
  if (!d || !diaPermitido(p, d.dia)) return null;
  const [r] = await db
    .update(t.doses)
    .set({ marcadoEm: marcado ? (d.marcadoEm ?? new Date()) : null })
    .where(eq(t.doses.id, d.id))
    .returning({ marcadoEm: t.doses.marcadoEm });
  return r;
}

/** "Tomei" na notificação: marca tudo o que falta no horário. */
export async function marcarHorario(p: ProtocoloAcesso, dia: number, horarioId: string) {
  if (!diaPermitido(p, dia)) return 0;
  const r = await db
    .update(t.doses)
    .set({ marcadoEm: new Date() })
    .where(and(eq(t.doses.protocolId, p.id), eq(t.doses.dia, dia), eq(t.doses.horarioId, horarioId), isNull(t.doses.marcadoEm), lte(t.doses.previstoEm, new Date(Date.now() + 3 * 3600_000))))
    .returning({ id: t.doses.id });
  return r.length;
}

export async function adiar(p: ProtocoloAcesso, dia: number, horarioId: string, minutos = 15) {
  await db
    .update(t.slotNotifications)
    .set({ adiadoAte: new Date(Date.now() + minutos * 60_000), adiadoPushEm: null })
    .where(and(eq(t.slotNotifications.protocolId, p.id), eq(t.slotNotifications.dia, dia), eq(t.slotNotifications.horarioId, horarioId)));
}

export async function prn(p: ProtocoloAcesso, itemId: string, mais: boolean) {
  const dia = diaAtual(p);
  if (!diaPermitido(p, dia)) return;
  const existe = p.spec.horarios.some((h) => h.hora === null && h.itens.some((i) => i.id === itemId));
  if (!existe) return;
  if (mais) {
    await db.insert(t.prnLogs).values({ protocolId: p.id, dia, itemId });
  } else {
    const [ult] = await db
      .select({ id: t.prnLogs.id })
      .from(t.prnLogs)
      .where(and(eq(t.prnLogs.protocolId, p.id), eq(t.prnLogs.dia, dia), eq(t.prnLogs.itemId, itemId)))
      .orderBy(desc(t.prnLogs.marcadoEm))
      .limit(1);
    if (ult) await db.delete(t.prnLogs).where(eq(t.prnLogs.id, ult.id));
  }
}

export async function relatar(p: ProtocoloAcesso, texto: string) {
  texto = texto.trim().slice(0, 1000);
  if (!texto) return null;
  const sinais = encontrarSinais(texto, p.sinaisAlerta);
  const dia = Math.max(1, diaAtual(p));
  const [r] = await db.insert(t.symptomReports).values({ protocolId: p.id, dia, texto, sinaisEncontrados: sinais }).returning();
  if (sinais.length) await criarAlerta(p, "sintoma", { texto, sinais, relatoId: r.id, dia });
  return { sinais };
}

const sub = z.object({ endpoint: z.url(), keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }) });

export async function inscreverPush(p: ProtocoloAcesso, s: unknown, standalone: boolean) {
  const r = sub.safeParse(s);
  if (!r.success) return false;
  await db
    .insert(t.pushSubscriptions)
    .values({ protocolId: p.id, endpoint: r.data.endpoint, p256dh: r.data.keys.p256dh, auth: r.data.keys.auth, standalone })
    .onConflictDoUpdate({
      target: t.pushSubscriptions.endpoint,
      set: { protocolId: p.id, doctorId: null, p256dh: r.data.keys.p256dh, auth: r.data.keys.auth, standalone },
    });
  const tipos = await db.select({ tipo: t.accessEvents.tipo }).from(t.accessEvents).where(eq(t.accessEvents.protocolId, p.id));
  if (!tipos.some((x) => x.tipo === "ativou_lembretes")) await db.insert(t.accessEvents).values({ protocolId: p.id, tipo: "ativou_lembretes" });
  if (standalone && !tipos.some((x) => x.tipo === "instalou")) await db.insert(t.accessEvents).values({ protocolId: p.id, tipo: "instalou" });
  return true;
}

export async function registrarAbertura(p: ProtocoloAcesso) {
  const [ja] = await db
    .select({ id: t.accessEvents.id })
    .from(t.accessEvents)
    .where(and(eq(t.accessEvents.protocolId, p.id), eq(t.accessEvents.tipo, "abriu")))
    .limit(1);
  if (!ja) await db.insert(t.accessEvents).values({ protocolId: p.id, tipo: "abriu" });
}
