/**
 * Integração com o Postgres (precisa de DATABASE_URL; pula sem ele).
 * Roda o tick em horários simulados e confere o que foi reivindicado no banco.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const temBanco = !!process.env.DATABASE_URL;
process.env.CPF_HMAC_SECRET ??= "teste";

describe.skipIf(!temBanco)("tick do agendador", async () => {
  const { db, t, fecharBanco } = await import("@/db");
  const { tick } = await import("./tick");
  const { criarProtocolo, definirDuracao, encerrarProtocolo } = await import("@/server/protocolo/servico");
  const { importarTexto } = await import("@/server/protocolo/importar");

  const r = importarTexto(readFileSync(join(__dirname, "../protocolo/__fixtures__/virose.json"), "utf8"));
  if (!r.ok) throw new Error("fixture");
  const FUSO = "America/Recife";
  // segunda 07/12/2026 06:00 em Recife (09:00Z): o 1º dia tem todos os horários
  const INICIO = new Date("2026-12-07T09:00:00Z");
  const em = (iso: string) => new Date(iso);
  let doctorId = "";
  let protocolId = "";

  beforeAll(async () => {
    const [m] = await db.insert(t.doctors).values({ nome: "Teste", nomeExibicao: "Dr. Teste", email: `t-${randomUUID()}@x.local`, senhaHash: "x" }).returning();
    doctorId = m.id;
    const [p] = await db.insert(t.patients).values({ doctorId, nome: "Paciente Teste", celular: "+5581999990000" }).returning();
    const c = await criarProtocolo({ doctorId, patientId: p.id, spec: r.protocolo, inicioEm: INICIO, fuso: FUSO, duracaoFinalDias: null, verificacao: "celular", alertaAtrasoMin: 120 });
    protocolId = c.protocolo.id;
    await db.update(t.protocols).set({ status: "ativo" }).where(eq(t.protocols.id, protocolId));
  });

  afterAll(async () => {
    if (doctorId) await db.delete(t.doctors).where(eq(t.doctors.id, doctorId));
    await fecharBanco();
  });

  const slot = async (dia: number, horarioId: string) =>
    (await db.select().from(t.slotNotifications).where(and(eq(t.slotNotifications.protocolId, protocolId), eq(t.slotNotifications.dia, dia), eq(t.slotNotifications.horarioId, horarioId))))[0];
  const alertas = () => db.select().from(t.alerts).where(eq(t.alerts.protocolId, protocolId));

  it("gera 7 dias de doses e os horários", async () => {
    const ds = await db.select().from(t.doses).where(eq(t.doses.protocolId, protocolId));
    expect(new Set(ds.map((d) => d.dia)).size).toBe(7);
  });

  it("reivindica o aviso na hora, uma vez só", async () => {
    // 07:00 Recife = 10:00Z, dia 1
    await tick(em("2026-12-07T10:01:00Z"));
    const s = await slot(1, "acordar");
    expect(s.pushEm?.toISOString()).toBe("2026-12-07T10:01:00.000Z");
    await tick(em("2026-12-07T10:02:00Z"));
    expect((await slot(1, "acordar")).pushEm?.toISOString()).toBe("2026-12-07T10:01:00.000Z");
    expect((await slot(1, "cafe")).pushEm).toBeNull();
  });

  it("não avisa horário perdido há mais de 30 min", async () => {
    await tick(em("2026-12-07T12:45:00Z")); // 09:45 Recife: café foi às 09:00
    expect((await slot(1, "cafe")).pushEm).toBeNull();
  });

  it("segundo lembrete depois de 1 h", async () => {
    await tick(em("2026-12-07T11:05:00Z"));
    expect((await slot(1, "acordar")).lembrete2Em).not.toBeNull();
  });

  it("alerta o médico depois de 2 h sem marcar, uma vez só", async () => {
    await tick(em("2026-12-07T12:05:00Z"));
    await tick(em("2026-12-07T12:06:00Z"));
    const a = (await alertas()).filter((x) => x.tipo === "atraso");
    expect(a).toHaveLength(1);
    expect(a[0].dados).toMatchObject({ dia: 1, horarioId: "acordar", hora: "07:00", remedios: "Doxiciclina 100 mg" });
  });

  it("não alerta quando o horário foi marcado", async () => {
    await db.update(t.doses).set({ marcadoEm: em("2026-12-07T16:05:00Z") }).where(and(eq(t.doses.protocolId, protocolId), eq(t.doses.dia, 1), eq(t.doses.horarioId, "almoco")));
    await tick(em("2026-12-07T16:00:30Z")); // 13:00 Recife
    expect((await slot(1, "almoco")).pushEm).toBeNull();
    await tick(em("2026-12-07T18:05:00Z"));
    expect((await alertas()).filter((x) => x.dados.horarioId === "almoco")).toHaveLength(0);
  });

  it("definir duração apaga e recria doses", async () => {
    await definirDuracao(doctorId, protocolId, 4);
    let ds = await db.select().from(t.doses).where(eq(t.doses.protocolId, protocolId));
    expect(Math.max(...ds.map((d) => d.dia))).toBe(4);
    await definirDuracao(doctorId, protocolId, 6);
    ds = await db.select().from(t.doses).where(eq(t.doses.protocolId, protocolId));
    expect(Math.max(...ds.map((d) => d.dia))).toBe(6);
  });

  it("outro médico não mexe no protocolo", async () => {
    expect(await definirDuracao(randomUUID(), protocolId, 4)).toBeNull();
  });

  it("encerrar tira as doses futuras", async () => {
    await encerrarProtocolo(doctorId, protocolId);
    const futuras = (await db.select().from(t.doses).where(eq(t.doses.protocolId, protocolId))).filter((d) => d.previstoEm > new Date());
    expect(futuras).toHaveLength(0);
  });
});
