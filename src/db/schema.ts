import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Protocolo } from "@/server/protocolo/schema";

const criadoEm = () => timestamp("criado_em", { withTimezone: true }).notNull().defaultNow();
const ts = (n: string) => timestamp(n, { withTimezone: true });

export const doctors = pgTable("doctors", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  /** Como aparece para o paciente: "Dr. Gustavo Carvalho" */
  nomeExibicao: text("nome_exibicao").notNull(),
  email: text("email").notNull(),
  senhaHash: text("senha_hash").notNull(),
  consultorio: text("consultorio"),
  telefone: text("telefone"),
  fusoPadrao: text("fuso_padrao").notNull().default("America/Sao_Paulo"),
  criadoEm: criadoEm(),
}, (t) => [uniqueIndex("doctors_email_uq").on(sql`lower(${t.email})`)]);

export const sessions = pgTable("sessions", {
  /** sha256 do token do cookie */
  id: text("id").primaryKey(),
  doctorId: uuid("doctor_id").notNull().references(() => doctors.id, { onDelete: "cascade" }),
  expiraEm: ts("expira_em").notNull(),
  criadoEm: criadoEm(),
});

export const patients = pgTable("patients", {
  id: uuid("id").primaryKey().defaultRandom(),
  doctorId: uuid("doctor_id").notNull().references(() => doctors.id, { onDelete: "cascade" }),
  nome: text("nome").notNull(),
  /** E.164: +5581999990000 */
  celular: text("celular").notNull(),
  /** HMAC dos 4 últimos dígitos do CPF. O CPF completo não é guardado. */
  cpfUltimos4Hmac: text("cpf_ultimos4_hmac"),
  pesoKg: real("peso_kg"),
  criadoEm: criadoEm(),
}, (t) => [index("patients_doctor_idx").on(t.doctorId)]);

export const templates = pgTable("templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  doctorId: uuid("doctor_id").notNull().references(() => doctors.id, { onDelete: "cascade" }),
  nome: text("nome").notNull(),
  spec: jsonb("spec").$type<Protocolo>().notNull(),
  criadoEm: criadoEm(),
});

export const statusProtocolo = pgEnum("status_protocolo", ["enviado", "ativo", "encerrado"]);
export const verificacao = pgEnum("verificacao", ["cpf", "celular"]);

export const protocols = pgTable("protocols", {
  id: uuid("id").primaryKey().defaultRandom(),
  doctorId: uuid("doctor_id").notNull().references(() => doctors.id, { onDelete: "cascade" }),
  patientId: uuid("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  nome: text("nome").notNull(),
  /** Cópia congelada do protocolo enviado. */
  spec: jsonb("spec").$type<Protocolo>().notNull(),
  status: statusProtocolo("status").notNull().default("enviado"),
  inicioEm: ts("inicio_em").notNull(),
  fuso: text("fuso").notNull(),
  duracaoMinDias: integer("duracao_min_dias").notNull(),
  duracaoMaxDias: integer("duracao_max_dias").notNull(),
  /** null até a reavaliação */
  duracaoFinalDias: integer("duracao_final_dias"),
  encerradoEm: ts("encerrado_em"),
  /** O link para de abrir depois desta data (fim + 2 dias). */
  expiraEm: ts("expira_em").notNull(),
  verificacao: verificacao("verificacao").notNull(),
  tokenHash: text("token_hash").notNull(),
  /** Versão do acesso: muda ao reenviar o link e invalida os cookies antigos. */
  acessoVersao: integer("acesso_versao").notNull().default(1),
  tentativasErradas: integer("tentativas_erradas").notNull().default(0),
  bloqueadoEm: ts("bloqueado_em"),
  alertaAtrasoMin: integer("alerta_atraso_min").notNull().default(120),
  sinaisAlerta: text("sinais_alerta").array().notNull().default(sql`'{}'::text[]`),
  criadoEm: criadoEm(),
}, (t) => [
  uniqueIndex("protocols_token_uq").on(t.tokenHash),
  index("protocols_doctor_idx").on(t.doctorId, t.status),
  index("protocols_patient_idx").on(t.patientId),
]);

export const doses = pgTable("doses", {
  id: uuid("id").primaryKey().defaultRandom(),
  protocolId: uuid("protocol_id").notNull().references(() => protocols.id, { onDelete: "cascade" }),
  dia: integer("dia").notNull(),
  horarioId: text("horario_id").notNull(),
  itemId: text("item_id").notNull(),
  nome: text("nome").notNull(),
  doseTexto: text("dose_texto"),
  detalhe: text("detalhe"),
  cor: text("cor"),
  previstoEm: ts("previsto_em").notNull(),
  marcadoEm: ts("marcado_em"),
}, (t) => [
  uniqueIndex("doses_uq").on(t.protocolId, t.dia, t.horarioId, t.itemId),
  index("doses_previsto_idx").on(t.previstoEm),
]);

/** Itens "Dia todo": cada uso marcado. */
export const prnLogs = pgTable("prn_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  protocolId: uuid("protocol_id").notNull().references(() => protocols.id, { onDelete: "cascade" }),
  dia: integer("dia").notNull(),
  itemId: text("item_id").notNull(),
  marcadoEm: ts("marcado_em").notNull().defaultNow(),
}, (t) => [index("prn_protocol_idx").on(t.protocolId, t.dia)]);

/** Um registro por horário de um dia: garante que cada aviso sai uma vez só. */
export const slotNotifications = pgTable("slot_notifications", {
  protocolId: uuid("protocol_id").notNull().references(() => protocols.id, { onDelete: "cascade" }),
  dia: integer("dia").notNull(),
  horarioId: text("horario_id").notNull(),
  previstoEm: ts("previsto_em").notNull(),
  pushEm: ts("push_em"),
  adiadoAte: ts("adiado_ate"),
  adiadoPushEm: ts("adiado_push_em"),
  lembrete2Em: ts("lembrete2_em"),
  alertaMedicoEm: ts("alerta_medico_em"),
}, (t) => [
  primaryKey({ columns: [t.protocolId, t.dia, t.horarioId] }),
  index("slot_previsto_idx").on(t.previstoEm),
]);

export const symptomReports = pgTable("symptom_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  protocolId: uuid("protocol_id").notNull().references(() => protocols.id, { onDelete: "cascade" }),
  dia: integer("dia").notNull(),
  texto: text("texto").notNull(),
  sinaisEncontrados: text("sinais_encontrados").array().notNull().default(sql`'{}'::text[]`),
  criadoEm: criadoEm(),
}, (t) => [index("symptom_protocol_idx").on(t.protocolId)]);

export const tipoAlerta = pgEnum("tipo_alerta", ["sintoma", "atraso", "nao_abriu", "bloqueado"]);

export const alerts = pgTable("alerts", {
  id: uuid("id").primaryKey().defaultRandom(),
  doctorId: uuid("doctor_id").notNull().references(() => doctors.id, { onDelete: "cascade" }),
  protocolId: uuid("protocol_id").notNull().references(() => protocols.id, { onDelete: "cascade" }),
  tipo: tipoAlerta("tipo").notNull(),
  dados: jsonb("dados").$type<Record<string, unknown>>().notNull().default({}),
  criadoEm: criadoEm(),
  vistoEm: ts("visto_em"),
}, (t) => [index("alerts_doctor_idx").on(t.doctorId, t.vistoEm)]);

export const tipoAcesso = pgEnum("tipo_acesso", [
  "link_enviado",
  "abriu",
  "confirmou",
  "errou",
  "bloqueou",
  "liberado",
  "ativou_lembretes",
  "instalou",
]);

export const accessEvents = pgTable("access_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  protocolId: uuid("protocol_id").notNull().references(() => protocols.id, { onDelete: "cascade" }),
  tipo: tipoAcesso("tipo").notNull(),
  criadoEm: criadoEm(),
}, (t) => [index("access_protocol_idx").on(t.protocolId)]);

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  doctorId: uuid("doctor_id").references(() => doctors.id, { onDelete: "cascade" }),
  protocolId: uuid("protocol_id").references(() => protocols.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  standalone: boolean("standalone").notNull().default(false),
  criadoEm: criadoEm(),
}, (t) => [uniqueIndex("push_endpoint_uq").on(t.endpoint)]);

/** Batimento do agendador, para o health check. */
export const schedulerState = pgTable("scheduler_state", {
  id: integer("id").primaryKey(),
  ultimoTick: ts("ultimo_tick").notNull(),
});
