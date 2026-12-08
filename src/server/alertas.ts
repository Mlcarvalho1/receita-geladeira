import "server-only";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { pushParaMedico } from "@/server/notificacoes/push";

type Protocolo = typeof t.protocols.$inferSelect;
type Tipo = (typeof t.tipoAlerta.enumValues)[number];

const TITULO: Record<Tipo, string> = {
  sintoma: "Sinal de alerta",
  atraso: "Dose atrasada",
  nao_abriu: "Ainda não abriu o link",
  bloqueado: "Link bloqueado",
};

/** Push ao médico só no que pede ação rápida. */
const PUSH: Record<Tipo, boolean> = { sintoma: true, atraso: true, nao_abriu: false, bloqueado: true };

export async function criarAlerta(p: Protocolo, tipo: Tipo, dados: Record<string, unknown>) {
  const [alerta] = await db
    .insert(t.alerts)
    .values({ doctorId: p.doctorId, protocolId: p.id, tipo, dados })
    .returning();

  if (PUSH[tipo]) {
    const [pac] = await db.select({ nome: t.patients.nome }).from(t.patients).where(eq(t.patients.id, p.patientId));
    await pushParaMedico(p.doctorId, {
      title: `${TITULO[tipo]} · ${pac?.nome ?? "paciente"}`,
      body: textoAlerta(tipo, dados),
      url: `/app/pacientes/${p.patientId}`,
      tag: `alerta-${alerta.id}`,
    }).catch((e) => console.error("[alerta] push", e));
  }
  return alerta;
}

export function textoAlerta(tipo: Tipo, dados: Record<string, unknown>) {
  switch (tipo) {
    case "sintoma":
      return `Escreveu “${String(dados.texto ?? "").slice(0, 140)}”.`;
    case "atraso":
      return `Não marcou ${String(dados.remedios ?? "as doses")} das ${String(dados.hora ?? "")}.`;
    case "nao_abriu":
      return "Ainda não confirmou a identidade nem abriu o protocolo.";
    case "bloqueado":
      return "Errou os 4 dígitos 5 vezes. Libere o link na ficha do paciente.";
  }
}
