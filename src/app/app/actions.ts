"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { db, t } from "@/db";
import { exigirMedico } from "@/server/auth/medico";
import { marcarAlertasVistos } from "@/server/consultas";
import { normalizarCelular } from "@/lib/formato";
import { hmacCpf4 } from "@/server/acesso/paciente";
import { pushParaProtocolo } from "@/server/notificacoes/push";
import { fmtHora } from "@/server/protocolo/doses";
import { protocoloSchema } from "@/server/protocolo/schema";
import { importarTexto } from "@/server/protocolo/importar";
import { resumir } from "@/server/protocolo/doses";
import {
  criarProtocolo,
  definirDuracao,
  encerrarProtocolo,
  liberarLink,
  linkDoToken,
  linkWhatsApp,
  mensagemWhatsApp,
  novoLink,
} from "@/server/protocolo/servico";

/* ---------------- alertas ---------------- */

export async function marcarVisto(alertId: string) {
  const m = await exigirMedico();
  await marcarAlertasVistos(m.id, [alertId]);
  refresh();
}

/** "Lembrar de novo": push ao paciente com o que falta no horário. */
export async function lembrarDeNovo(protocolId: string, dia: number, horarioId: string) {
  const m = await exigirMedico();
  const [p] = await db.select().from(t.protocols).where(and(eq(t.protocols.id, protocolId), eq(t.protocols.doctorId, m.id)));
  if (!p) return { enviados: 0 };
  const pend = await db
    .select({ nome: t.doses.nome, previstoEm: t.doses.previstoEm, marcadoEm: t.doses.marcadoEm })
    .from(t.doses)
    .where(and(eq(t.doses.protocolId, p.id), eq(t.doses.dia, dia), eq(t.doses.horarioId, horarioId)));
  const falta = pend.filter((d) => !d.marcadoEm);
  if (!falta.length) return { enviados: 0, jaMarcado: true };
  const quando = p.spec.horarios.find((h) => h.id === horarioId)?.quando ?? "";
  const enviados = await pushParaProtocolo(p.id, {
    title: `${m.nomeExibicao}: lembrete das ${fmtHora(falta[0].previstoEm, p.fuso)}`,
    body: `${quando}: ${falta.map((d) => d.nome).join(", ")}. Marque no app quando tomar.`,
    url: `hoje?dia=${dia}#${horarioId}`,
    tag: `dose-${dia}-${horarioId}`,
    actions: [{ action: "tomei", title: "Tomei" }],
    data: { dia, horarioId },
  });
  return { enviados };
}

/* ---------------- protocolo em andamento ---------------- */

export async function acaoDefinirDuracao(protocolId: string, dias: number) {
  const m = await exigirMedico();
  await definirDuracao(m.id, protocolId, dias);
  refresh();
}

export async function acaoEncerrar(protocolId: string) {
  const m = await exigirMedico();
  await encerrarProtocolo(m.id, protocolId);
  refresh();
}

export async function acaoLiberar(protocolId: string) {
  const m = await exigirMedico();
  await liberarLink(m.id, protocolId);
  await db
    .update(t.alerts)
    .set({ vistoEm: new Date() })
    .where(and(eq(t.alerts.protocolId, protocolId), eq(t.alerts.doctorId, m.id), eq(t.alerts.tipo, "bloqueado")));
  refresh();
}

/** Gera um link novo (o antigo deixa de abrir) e devolve o texto para o WhatsApp. */
export async function acaoNovoLink(protocolId: string) {
  const m = await exigirMedico();
  const r = await novoLink(m.id, protocolId);
  if (!r) return null;
  const [pac] = await db.select().from(t.patients).where(eq(t.patients.id, r.protocolo.patientId));
  const link = linkDoToken(r.token);
  const texto = mensagemWhatsApp({ paciente: pac.nome, medico: m.nomeExibicao, link, verificacao: r.protocolo.verificacao });
  refresh();
  return { link, texto, whatsapp: linkWhatsApp(pac.celular, texto) };
}

/* ---------------- novo protocolo ---------------- */

export async function validarJson(texto: string, inicioIso?: string, fuso?: string) {
  const r = importarTexto(texto);
  if (!r.ok) return r;
  const inicio = inicioIso ? new Date(inicioIso) : undefined;
  return { ok: true as const, protocolo: r.protocolo, resumo: resumir(r.protocolo, inicio, fuso) };
}

export async function avisosDoProtocolo(spec: unknown, inicioIso: string, fuso: string) {
  const r = protocoloSchema.safeParse(spec);
  if (!r.success) return { ok: false as const, erros: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  return { ok: true as const, resumo: resumir(r.data, new Date(inicioIso), fuso) };
}

const envio = z.object({
  pacienteId: z.uuid().optional(),
  paciente: z
    .object({
      nome: z.string().trim().min(2, "Informe o nome do paciente."),
      celular: z.string().trim(),
      cpf: z.string().trim().optional(),
      pesoKg: z.number().positive().max(400).nullable().optional(),
    })
    .optional(),
  spec: z.unknown(),
  inicioIso: z.iso.datetime({ offset: true }),
  fuso: z.string().min(3),
  duracaoFinalDias: z.number().int().min(1).max(60).nullable(),
  verificacao: z.enum(["cpf", "celular"]),
  alertaAtrasoMin: z.number().int().min(0).max(24 * 60).nullable(),
});

export type ResultadoEnvio =
  | { ok: true; patientId: string; link: string; texto: string; whatsapp: string }
  | { ok: false; erro: string };

export async function enviarProtocolo(entrada: z.input<typeof envio>): Promise<ResultadoEnvio> {
  const m = await exigirMedico();
  const r = envio.safeParse(entrada);
  if (!r.success) return { ok: false, erro: r.error.issues[0].message };
  const d = r.data;

  const spec = protocoloSchema.safeParse(d.spec);
  if (!spec.success) return { ok: false, erro: `Protocolo inválido: ${spec.error.issues[0].message}` };

  let patientId = d.pacienteId;
  let paciente: typeof t.patients.$inferSelect | undefined;
  if (patientId) {
    [paciente] = await db.select().from(t.patients).where(and(eq(t.patients.id, patientId), eq(t.patients.doctorId, m.id)));
    if (!paciente) return { ok: false, erro: "Paciente não encontrado." };
    // Pode atualizar CPF/peso informados agora.
    const cpf = d.paciente?.cpf?.replace(/\D/g, "");
    const upd: Partial<typeof t.patients.$inferInsert> = {};
    if (cpf && cpf.length === 11) upd.cpfUltimos4Hmac = hmacCpf4(cpf.slice(-4));
    if (d.paciente?.pesoKg) upd.pesoKg = d.paciente.pesoKg;
    if (Object.keys(upd).length) [paciente] = await db.update(t.patients).set(upd).where(eq(t.patients.id, patientId)).returning();
  } else {
    if (!d.paciente) return { ok: false, erro: "Informe o paciente." };
    const celular = normalizarCelular(d.paciente.celular);
    if (!celular) return { ok: false, erro: "Celular inválido. Use DDD + número." };
    const cpf = d.paciente.cpf?.replace(/\D/g, "") ?? "";
    if (cpf && cpf.length !== 11) return { ok: false, erro: "CPF precisa ter 11 dígitos." };
    [paciente] = await db
      .insert(t.patients)
      .values({
        doctorId: m.id,
        nome: d.paciente.nome,
        celular,
        cpfUltimos4Hmac: cpf ? hmacCpf4(cpf.slice(-4)) : null,
        pesoKg: d.paciente.pesoKg ?? null,
      })
      .returning();
    patientId = paciente.id;
  }
  if (d.verificacao === "cpf" && !paciente!.cpfUltimos4Hmac)
    return { ok: false, erro: "Para confirmar pelo CPF, informe o CPF do paciente." };

  const { token } = await criarProtocolo({
    doctorId: m.id,
    patientId: patientId!,
    spec: spec.data,
    inicioEm: new Date(d.inicioIso),
    fuso: d.fuso,
    duracaoFinalDias: d.duracaoFinalDias,
    verificacao: d.verificacao,
    alertaAtrasoMin: d.alertaAtrasoMin,
  });
  const link = linkDoToken(token);
  const texto = mensagemWhatsApp({ paciente: paciente!.nome, medico: m.nomeExibicao, link, verificacao: d.verificacao });
  return { ok: true, patientId: patientId!, link, texto, whatsapp: linkWhatsApp(paciente!.celular, texto) };
}

/* ---------------- modelos ---------------- */

export async function salvarModelo(spec: unknown, nome?: string) {
  const m = await exigirMedico();
  const r = protocoloSchema.safeParse(spec);
  if (!r.success) return { ok: false as const, erro: r.error.issues[0].message };
  const [tp] = await db
    .insert(t.templates)
    .values({ doctorId: m.id, nome: (nome || r.data.protocolo).slice(0, 120), spec: r.data })
    .returning({ id: t.templates.id });
  return { ok: true as const, id: tp.id };
}

export async function apagarModelo(id: string) {
  const m = await exigirMedico();
  await db.delete(t.templates).where(and(eq(t.templates.id, id), eq(t.templates.doctorId, m.id)));
  refresh();
}

/* ---------------- push do médico ---------------- */

const sub = z.object({ endpoint: z.url(), keys: z.object({ p256dh: z.string(), auth: z.string() }) });

export async function inscreverPushMedico(s: unknown) {
  const m = await exigirMedico();
  const r = sub.safeParse(s);
  if (!r.success) return false;
  await db
    .insert(t.pushSubscriptions)
    .values({ doctorId: m.id, endpoint: r.data.endpoint, p256dh: r.data.keys.p256dh, auth: r.data.keys.auth })
    .onConflictDoUpdate({
      target: t.pushSubscriptions.endpoint,
      set: { doctorId: m.id, protocolId: null, p256dh: r.data.keys.p256dh, auth: r.data.keys.auth },
    });
  return true;
}

/* ---------------- ajustes ---------------- */

const perfil = z.object({
  nomeExibicao: z.string().trim().min(3),
  consultorio: z.string().trim().max(80),
  telefone: z.string().trim().max(30),
  fusoPadrao: z.string().min(3),
});

export async function salvarPerfil(_: unknown, fd: FormData) {
  const m = await exigirMedico();
  const r = perfil.safeParse(Object.fromEntries(fd));
  if (!r.success) return { erro: r.error.issues[0].message };
  const tel = r.data.telefone ? normalizarCelular(r.data.telefone) : null;
  if (r.data.telefone && !tel) return { erro: "Telefone inválido. Use DDD + número." };
  await db
    .update(t.doctors)
    .set({ nomeExibicao: r.data.nomeExibicao, consultorio: r.data.consultorio || null, telefone: tel, fusoPadrao: r.data.fusoPadrao })
    .where(eq(t.doctors.id, m.id));
  refresh();
  return { ok: true };
}
