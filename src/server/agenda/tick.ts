import "server-only";
import { eq } from "drizzle-orm";
import { db, sql, t } from "@/db";
import { criarAlerta } from "@/server/alertas";
import { pushParaProtocolo } from "@/server/notificacoes/push";
import { fmtHora } from "@/server/protocolo/doses";

/** Avisos atrasados mais que isso (ex.: servidor fora do ar) não saem mais. */
const JANELA_PUSH_MIN = 30;
const LEMBRETE2_MIN = 60;
const NAO_ABRIU_HORAS = 12;

type Slot = {
  protocol_id: string;
  dia: number;
  horario_id: string;
  previsto_em: Date;
  alerta_atraso_min: number;
  fuso: string;
};

/**
 * Cada passo "reivindica" as linhas com UPDATE … RETURNING antes de enviar.
 * Assim cada aviso sai uma vez, mesmo com dois processos rodando o tick.
 * Só conta horários com alguma dose ainda não marcada.
 */
export async function tick(agora = new Date()) {
  const r = { push: 0, adiados: 0, lembretes2: 0, atrasos: 0, naoAbriu: 0 };

  // 1. Na hora do remédio
  const naHora = await sql<Slot[]>`
    update slot_notifications s set push_em = ${agora}
    from protocols p
    where p.id = s.protocol_id and p.status <> 'encerrado' and p.expira_em > ${agora}
      and s.push_em is null
      and s.previsto_em <= ${agora}
      and s.previsto_em > ${agora}::timestamptz - make_interval(mins => ${JANELA_PUSH_MIN})
      and exists (select 1 from doses d where d.protocol_id = s.protocol_id and d.dia = s.dia
                  and d.horario_id = s.horario_id and d.marcado_em is null)
    returning s.protocol_id, s.dia, s.horario_id, s.previsto_em, p.alerta_atraso_min, p.fuso`;
  for (const s of naHora) r.push += await avisarPaciente(s, "agora");

  // 2. "Daqui a 15 min"
  const adiados = await sql<Slot[]>`
    update slot_notifications s set adiado_push_em = ${agora}
    from protocols p
    where p.id = s.protocol_id and p.status <> 'encerrado'
      and s.adiado_ate is not null and s.adiado_ate <= ${agora} and s.adiado_push_em is null
      and exists (select 1 from doses d where d.protocol_id = s.protocol_id and d.dia = s.dia
                  and d.horario_id = s.horario_id and d.marcado_em is null)
    returning s.protocol_id, s.dia, s.horario_id, s.previsto_em, p.alerta_atraso_min, p.fuso`;
  for (const s of adiados) r.adiados += await avisarPaciente(s, "adiado");

  // 3. Segundo lembrete depois de 1 h (fase 2: WhatsApp)
  const seg = await sql<Slot[]>`
    update slot_notifications s set lembrete2_em = ${agora}
    from protocols p
    where p.id = s.protocol_id and p.status <> 'encerrado'
      and s.lembrete2_em is null and s.push_em is not null
      and s.previsto_em <= ${agora}::timestamptz - make_interval(mins => ${LEMBRETE2_MIN})
      and s.previsto_em > ${agora}::timestamptz - make_interval(mins => ${LEMBRETE2_MIN + JANELA_PUSH_MIN})
      and exists (select 1 from doses d where d.protocol_id = s.protocol_id and d.dia = s.dia
                  and d.horario_id = s.horario_id and d.marcado_em is null)
    returning s.protocol_id, s.dia, s.horario_id, s.previsto_em, p.alerta_atraso_min, p.fuso`;
  for (const s of seg) r.lembretes2 += await avisarPaciente(s, "lembrete");

  // 4. Alerta ao médico: dose passou do limite sem marcar
  const atrasados = await sql<Slot[]>`
    update slot_notifications s set alerta_medico_em = ${agora}
    from protocols p
    where p.id = s.protocol_id and p.status = 'ativo' and p.alerta_atraso_min > 0
      and s.alerta_medico_em is null
      and s.previsto_em <= ${agora}::timestamptz - make_interval(mins => p.alerta_atraso_min)
      and s.previsto_em > ${agora}::timestamptz - make_interval(mins => p.alerta_atraso_min + 60)
      and exists (select 1 from doses d where d.protocol_id = s.protocol_id and d.dia = s.dia
                  and d.horario_id = s.horario_id and d.marcado_em is null)
    returning s.protocol_id, s.dia, s.horario_id, s.previsto_em, p.alerta_atraso_min, p.fuso`;
  for (const s of atrasados) {
    const pend = await pendentes(s);
    const [p] = await db.select().from(t.protocols).where(eq(t.protocols.id, s.protocol_id));
    await criarAlerta(p, "atraso", {
      dia: s.dia,
      horarioId: s.horario_id,
      hora: fmtHora(s.previsto_em, s.fuso),
      remedios: pend.map((d) => d.nome).join(", "),
    });
    r.atrasos++;
  }

  // 5. Enviado e ninguém confirmou em 12 h
  const naoAbriu = await sql<{ id: string }[]>`
    select p.id from protocols p
    where p.status = 'enviado'
      and p.criado_em <= ${agora}::timestamptz - make_interval(hours => ${NAO_ABRIU_HORAS})
      and p.expira_em > ${agora}
      and not exists (select 1 from alerts a where a.protocol_id = p.id and a.tipo = 'nao_abriu' and a.visto_em is null)
      and not exists (select 1 from alerts a where a.protocol_id = p.id and a.tipo = 'nao_abriu'
                      and a.criado_em > ${agora}::timestamptz - interval '24 hours')`;
  for (const { id } of naoAbriu) {
    const [p] = await db.select().from(t.protocols).where(eq(t.protocols.id, id));
    await criarAlerta(p, "nao_abriu", {});
    r.naoAbriu++;
  }

  await sql`insert into scheduler_state (id, ultimo_tick) values (1, ${agora})
            on conflict (id) do update set ultimo_tick = excluded.ultimo_tick`;
  return r;
}

async function pendentes(s: Slot) {
  return sql<{ nome: string; dose_texto: string | null }[]>`
    select nome, dose_texto from doses
    where protocol_id = ${s.protocol_id} and dia = ${s.dia} and horario_id = ${s.horario_id} and marcado_em is null
    order by nome`;
}

async function avisarPaciente(s: Slot, tipo: "agora" | "adiado" | "lembrete") {
  const pend = await pendentes(s);
  if (!pend.length) return 0;
  const [p] = await db.select({ spec: t.protocols.spec }).from(t.protocols).where(eq(t.protocols.id, s.protocol_id));
  const quando = p?.spec.horarios.find((h) => h.id === s.horario_id)?.quando ?? "";
  const hora = fmtHora(s.previsto_em, s.fuso);
  const nomes = juntar(pend.map((d) => d.nome));
  const prefixo = tipo === "lembrete" ? "Ainda não marcado · " : "";
  return pushParaProtocolo(s.protocol_id, {
    title: `${prefixo}${hora} · ${quando}`,
    body: nomes,
    url: `hoje?dia=${s.dia}#${s.horario_id}`,
    tag: `dose-${s.dia}-${s.horario_id}`,
    actions: [
      { action: "tomei", title: "Tomei" },
      { action: "adiar", title: "Daqui a 15 min" },
    ],
    data: { dia: s.dia, horarioId: s.horario_id },
  });
}

function juntar(xs: string[]) {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}`;
}
