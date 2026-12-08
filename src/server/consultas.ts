import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { db, sql, t } from "@/db";
import { diaAtual, diasDoProtocolo } from "@/server/protocolo/servico";

export type LinhaPaciente = {
  protocolId: string;
  patientId: string;
  paciente: string;
  celular: string;
  protocolo: string;
  status: "enviado" | "ativo" | "encerrado";
  inicioEm: Date;
  fuso: string;
  dia: number;
  dias: number;
  duracaoMin: number;
  duracaoMax: number;
  duracaoFinal: number | null;
  previstas: number;
  marcadas: number;
  ultimaMarcacao: Date | null;
  lembretes: boolean;
  bloqueado: boolean;
};

/** Protocolos em andamento do médico, com adesão até agora. */
export async function protocolosEmAndamento(doctorId: string, agora = new Date()): Promise<LinhaPaciente[]> {
  const rows = await sql<
    {
      protocol_id: string; patient_id: string; paciente: string; celular: string; protocolo: string;
      status: LinhaPaciente["status"]; inicio_em: Date; fuso: string; duracao_min_dias: number;
      duracao_max_dias: number; duracao_final_dias: number | null; previstas: number; marcadas: number;
      ultima: Date | null; lembretes: boolean; bloqueado_em: Date | null;
    }[]
  >`
    select p.id protocol_id, pa.id patient_id, pa.nome paciente, pa.celular, p.nome protocolo, p.status,
           p.inicio_em, p.fuso, p.duracao_min_dias, p.duracao_max_dias, p.duracao_final_dias, p.bloqueado_em,
           (select count(*)::int from doses d where d.protocol_id = p.id and d.previsto_em <= ${agora}) previstas,
           (select count(*)::int from doses d where d.protocol_id = p.id and d.previsto_em <= ${agora} and d.marcado_em is not null) marcadas,
           (select max(d.marcado_em) from doses d where d.protocol_id = p.id) ultima,
           exists (select 1 from push_subscriptions s where s.protocol_id = p.id) lembretes
    from protocols p join patients pa on pa.id = p.patient_id
    where p.doctor_id = ${doctorId} and p.status <> 'encerrado' and p.expira_em > ${agora}
    order by pa.nome`;
  return rows.map((r) => ({
    protocolId: r.protocol_id,
    patientId: r.patient_id,
    paciente: r.paciente,
    celular: r.celular,
    protocolo: r.protocolo,
    status: r.status,
    inicioEm: r.inicio_em,
    fuso: r.fuso,
    dia: diaAtual({ inicioEm: r.inicio_em, fuso: r.fuso }, agora),
    dias: diasDoProtocolo({ duracaoFinalDias: r.duracao_final_dias, duracaoMaxDias: r.duracao_max_dias }),
    duracaoMin: r.duracao_min_dias,
    duracaoMax: r.duracao_max_dias,
    duracaoFinal: r.duracao_final_dias,
    previstas: r.previstas,
    marcadas: r.marcadas,
    ultimaMarcacao: r.ultima,
    lembretes: r.lembretes,
    bloqueado: !!r.bloqueado_em,
  }));
}

/** % das doses de hoje (até agora) já marcadas, em todos os pacientes. */
export async function adesaoHoje(doctorId: string, fuso: string, agora = new Date()) {
  const [r] = await sql<{ previstas: number; marcadas: number }[]>`
    select count(*)::int previstas, count(d.marcado_em)::int marcadas
    from doses d join protocols p on p.id = d.protocol_id
    where p.doctor_id = ${doctorId} and p.status <> 'encerrado'
      and d.previsto_em <= ${agora}
      and (d.previsto_em at time zone ${fuso})::date = (${agora}::timestamptz at time zone ${fuso})::date`;
  return r.previstas ? Math.round((100 * r.marcadas) / r.previstas) : null;
}

export async function alertasAbertos(doctorId: string) {
  return db
    .select({ alerta: t.alerts, paciente: t.patients.nome, patientId: t.patients.id, celular: t.patients.celular, protocolo: t.protocols })
    .from(t.alerts)
    .innerJoin(t.protocols, eq(t.protocols.id, t.alerts.protocolId))
    .innerJoin(t.patients, eq(t.patients.id, t.protocols.patientId))
    .where(and(eq(t.alerts.doctorId, doctorId), isNull(t.alerts.vistoEm)))
    .orderBy(desc(t.alerts.criadoEm))
    .limit(50);
}

export async function pacientesDoMedico(doctorId: string) {
  return sql<{ id: string; nome: string; celular: string; protocolos: number; ultimo: Date | null; ativo: boolean }[]>`
    select pa.id, pa.nome, pa.celular,
           count(p.id)::int protocolos, max(p.criado_em) ultimo,
           bool_or(p.status <> 'encerrado' and p.expira_em > now()) ativo
    from patients pa left join protocols p on p.patient_id = pa.id
    where pa.doctor_id = ${doctorId}
    group by pa.id order by ativo desc nulls last, pa.nome`;
}

/** Tudo o que a ficha do paciente mostra. Sempre filtrado pelo médico. */
export async function fichaPaciente(doctorId: string, patientId: string) {
  const [paciente] = await db
    .select()
    .from(t.patients)
    .where(and(eq(t.patients.id, patientId), eq(t.patients.doctorId, doctorId)));
  if (!paciente) return null;

  const protocolos = await db
    .select()
    .from(t.protocols)
    .where(and(eq(t.protocols.patientId, patientId), eq(t.protocols.doctorId, doctorId)))
    .orderBy(desc(t.protocols.criadoEm));
  const atual = protocolos[0] ?? null;
  if (!atual) return { paciente, protocolos, atual: null };

  const [doses, prn, relatos, acessos, alertas, subs] = await Promise.all([
    db.select().from(t.doses).where(eq(t.doses.protocolId, atual.id)).orderBy(asc(t.doses.previstoEm), asc(t.doses.nome)),
    db.select().from(t.prnLogs).where(eq(t.prnLogs.protocolId, atual.id)),
    db.select().from(t.symptomReports).where(eq(t.symptomReports.protocolId, atual.id)).orderBy(desc(t.symptomReports.criadoEm)),
    db.select().from(t.accessEvents).where(eq(t.accessEvents.protocolId, atual.id)).orderBy(asc(t.accessEvents.criadoEm)),
    db.select().from(t.alerts).where(and(eq(t.alerts.protocolId, atual.id), isNull(t.alerts.vistoEm))).orderBy(desc(t.alerts.criadoEm)),
    db.select({ id: t.pushSubscriptions.id }).from(t.pushSubscriptions).where(eq(t.pushSubscriptions.protocolId, atual.id)),
  ]);
  return { paciente, protocolos, atual, doses, prn, relatos, acessos, alertas, lembretes: subs.length > 0 };
}

export async function marcarAlertasVistos(doctorId: string, ids: string[]) {
  if (!ids.length) return;
  await db
    .update(t.alerts)
    .set({ vistoEm: new Date() })
    .where(and(eq(t.alerts.doctorId, doctorId), inArray(t.alerts.id, ids), isNull(t.alerts.vistoEm)));
}
