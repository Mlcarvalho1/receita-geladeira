import "server-only";
import { and, eq, gt, sql as dsql } from "drizzle-orm";
import { TZDate } from "@date-fns/tz";
import { differenceInCalendarDays } from "date-fns";
import { db, t } from "@/db";
import { env } from "@/server/env";
import { sha256, tokenCurto } from "@/server/crypto";
import { gerarDoses, inicioDoDia } from "./doses";
import type { Protocolo } from "./schema";

type Prot = typeof t.protocols.$inferSelect;
const DIAS_APOS_FIM = 2;

/** Fim do último dia (meia-noite do dia seguinte, no fuso do paciente). */
export function fimDoProtocolo(inicio: Date, fuso: string, dias: number) {
  return inicioDoDia(inicio, fuso, dias + 1);
}

export function diaAtual(p: Pick<Prot, "inicioEm" | "fuso">, agora = new Date()) {
  return differenceInCalendarDays(new TZDate(agora, p.fuso), new TZDate(p.inicioEm, p.fuso)) + 1;
}

export function diasDoProtocolo(p: Pick<Prot, "duracaoFinalDias" | "duracaoMaxDias">) {
  return p.duracaoFinalDias ?? p.duracaoMaxDias;
}

export function linkDoToken(token: string) {
  return `${env.appUrl}/r/${token}`;
}

export function mensagemWhatsApp(o: { paciente: string; medico: string; link: string; verificacao: "cpf" | "celular" }) {
  const primeiro = o.paciente.split(" ")[0];
  return (
    `Olá, ${primeiro}. Aqui é o ${o.medico}. O seu protocolo está pronto, com os remédios de cada horário:\n\n` +
    `${o.link}\n\n` +
    `Para abrir, confirme os 4 últimos dígitos do seu ${o.verificacao === "cpf" ? "CPF" : "celular"}.`
  );
}

export function linkWhatsApp(celularE164: string, texto: string) {
  return `https://wa.me/${celularE164.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
}

/** Cria o protocolo, as doses e o token. Devolve o token em claro (só existe aqui). */
export async function criarProtocolo(o: {
  doctorId: string;
  patientId: string;
  spec: Protocolo;
  inicioEm: Date;
  fuso: string;
  duracaoFinalDias: number | null;
  verificacao: "cpf" | "celular";
  alertaAtrasoMin: number | null;
}) {
  const token = tokenCurto(10);
  const dias = o.duracaoFinalDias ?? o.spec.duracao.max_dias;
  const fim = fimDoProtocolo(o.inicioEm, o.fuso, dias);

  const prot = await db.transaction(async (tx) => {
    const [p] = await tx
      .insert(t.protocols)
      .values({
        doctorId: o.doctorId,
        patientId: o.patientId,
        nome: o.spec.protocolo,
        spec: o.spec,
        inicioEm: o.inicioEm,
        fuso: o.fuso,
        duracaoMinDias: o.spec.duracao.min_dias,
        duracaoMaxDias: o.spec.duracao.max_dias,
        duracaoFinalDias: o.duracaoFinalDias,
        expiraEm: new Date(fim.getTime() + DIAS_APOS_FIM * 86400_000),
        verificacao: o.verificacao,
        tokenHash: sha256(token),
        alertaAtrasoMin: o.alertaAtrasoMin ?? 0,
        sinaisAlerta: o.spec.sinais_alerta,
      })
      .returning();

    const ds = gerarDoses(o.spec, o.inicioEm, o.fuso, dias);
    if (ds.length) {
      await tx.insert(t.doses).values(ds.map((d) => ({ ...d, protocolId: p.id })));
      const slots = new Map<string, { dia: number; horarioId: string; previstoEm: Date }>();
      for (const d of ds) slots.set(`${d.dia}|${d.horarioId}`, { dia: d.dia, horarioId: d.horarioId, previstoEm: d.previstoEm });
      await tx.insert(t.slotNotifications).values([...slots.values()].map((s) => ({ ...s, protocolId: p.id })));
    }
    await tx.insert(t.accessEvents).values({ protocolId: p.id, tipo: "link_enviado" });
    return p;
  });

  return { protocolo: prot, token };
}

/** Define a duração na reavaliação: apaga as doses além do fim, ou cria as que faltam. */
export async function definirDuracao(doctorId: string, protocolId: string, dias: number) {
  const [p] = await db.select().from(t.protocols).where(and(eq(t.protocols.id, protocolId), eq(t.protocols.doctorId, doctorId)));
  if (!p || p.status === "encerrado") return null;
  dias = Math.max(1, Math.min(60, Math.round(dias)));
  const fim = fimDoProtocolo(p.inicioEm, p.fuso, dias);

  await db.transaction(async (tx) => {
    await tx.delete(t.doses).where(and(eq(t.doses.protocolId, p.id), gt(t.doses.dia, dias)));
    await tx.delete(t.slotNotifications).where(and(eq(t.slotNotifications.protocolId, p.id), gt(t.slotNotifications.dia, dias)));
    const atual = diasDoProtocolo(p);
    if (dias > atual) {
      const ds = gerarDoses(p.spec, p.inicioEm, p.fuso, dias).filter((d) => d.dia > atual);
      if (ds.length) {
        await tx.insert(t.doses).values(ds.map((d) => ({ ...d, protocolId: p.id }))).onConflictDoNothing();
        const slots = new Map<string, { dia: number; horarioId: string; previstoEm: Date }>();
        for (const d of ds) slots.set(`${d.dia}|${d.horarioId}`, { dia: d.dia, horarioId: d.horarioId, previstoEm: d.previstoEm });
        await tx.insert(t.slotNotifications).values([...slots.values()].map((s) => ({ ...s, protocolId: p.id }))).onConflictDoNothing();
      }
    }
    await tx
      .update(t.protocols)
      .set({ duracaoFinalDias: dias, expiraEm: new Date(fim.getTime() + DIAS_APOS_FIM * 86400_000) })
      .where(eq(t.protocols.id, p.id));
  });
  return dias;
}

/** Encerra agora: some com as doses futuras e o link expira em 2 dias. */
export async function encerrarProtocolo(doctorId: string, protocolId: string) {
  const agora = new Date();
  await db.transaction(async (tx) => {
    const [p] = await tx
      .update(t.protocols)
      .set({ status: "encerrado", encerradoEm: agora, expiraEm: new Date(agora.getTime() + DIAS_APOS_FIM * 86400_000) })
      .where(and(eq(t.protocols.id, protocolId), eq(t.protocols.doctorId, doctorId)))
      .returning();
    if (!p) return;
    await tx.delete(t.doses).where(and(eq(t.doses.protocolId, p.id), gt(t.doses.previstoEm, agora)));
    await tx.delete(t.slotNotifications).where(and(eq(t.slotNotifications.protocolId, p.id), gt(t.slotNotifications.previstoEm, agora)));
  });
}

/** Novo link: o antigo para de funcionar e quem já entrou precisa confirmar de novo. */
export async function novoLink(doctorId: string, protocolId: string) {
  const token = tokenCurto(10);
  const [p] = await db
    .update(t.protocols)
    .set({
      tokenHash: sha256(token),
      acessoVersao: dsql`${t.protocols.acessoVersao} + 1`,
      tentativasErradas: 0,
      bloqueadoEm: null,
    })
    .where(and(eq(t.protocols.id, protocolId), eq(t.protocols.doctorId, doctorId)))
    .returning();
  if (!p) return null;
  await db.delete(t.pushSubscriptions).where(eq(t.pushSubscriptions.protocolId, p.id));
  await db.insert(t.accessEvents).values({ protocolId: p.id, tipo: "link_enviado" });
  return { protocolo: p, token };
}

/** Libera o link bloqueado sem trocar o token. */
export async function liberarLink(doctorId: string, protocolId: string) {
  const [p] = await db
    .update(t.protocols)
    .set({ tentativasErradas: 0, bloqueadoEm: null })
    .where(and(eq(t.protocols.id, protocolId), eq(t.protocols.doctorId, doctorId)))
    .returning();
  if (p) await db.insert(t.accessEvents).values({ protocolId: p.id, tipo: "liberado" });
  return p ?? null;
}
