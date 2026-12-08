/**
 * Cria dados de demonstração: médico demo@receita.local / senha-demo-123,
 * uma paciente com o protocolo de exemplo começando ontem. Imprime o link.
 * Uso: pnpm semear
 */
import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db, fecharBanco, sql, t } from "@/db";
import { hashSenha } from "@/server/crypto";
import { hmacCpf4 } from "@/server/acesso/paciente";
import { importarTexto } from "@/server/protocolo/importar";
import { criarProtocolo, linkDoToken } from "@/server/protocolo/servico";
import { tick } from "@/server/agenda/tick";

async function main() {
  const email = "demo@receita.local";
  let [m] = await db.select().from(t.doctors).where(eq(t.doctors.email, email));
  if (!m) {
    [m] = await db
      .insert(t.doctors)
      .values({
        nome: "Gustavo Carvalho",
        nomeExibicao: "Dr. Gustavo Carvalho",
        consultorio: "Consultório Amigo One",
        telefone: "+5581999990000",
        email,
        senhaHash: await hashSenha("senha-demo-123"),
        fusoPadrao: "America/Recife",
      })
      .returning();
  }
  const [pac] = await db
    .insert(t.patients)
    .values({ doctorId: m.id, nome: "Maria Souza", celular: "+5581988884417", cpfUltimos4Hmac: hmacCpf4("2024"), pesoKg: 60 })
    .returning();

  const r = importarTexto(readFileSync("src/server/protocolo/__fixtures__/virose.json", "utf8"));
  if (!r.ok) throw new Error(r.erros.join("\n"));
  const inicio = new Date(Date.now() - 26 * 3600_000);
  const { protocolo, token } = await criarProtocolo({
    doctorId: m.id, patientId: pac.id, spec: r.protocolo, inicioEm: inicio, fuso: "America/Recife",
    duracaoFinalDias: null, verificacao: "cpf", alertaAtrasoMin: 120,
  });
  // simula: confirmou e marcou as doses de ontem
  await db.update(t.protocols).set({ status: "ativo" }).where(eq(t.protocols.id, protocolo.id));
  await sql`update doses set marcado_em = previsto_em + interval '7 min' where protocol_id = ${protocolo.id} and dia = 1`;

  const resultado = await tick();
  const alertas = await db.select().from(t.alerts).where(eq(t.alerts.protocolId, protocolo.id));
  console.log(JSON.stringify({ medico: email, senha: "senha-demo-123", link: linkDoToken(token), cpf4: "2024", tick: resultado, alertas: alertas.map((a) => [a.tipo, a.dados]) }, null, 2));
  await fecharBanco();
}
main();
