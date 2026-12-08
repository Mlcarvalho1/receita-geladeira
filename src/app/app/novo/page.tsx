import { and, desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirMedico } from "@/server/auth/medico";
import { NovoProtocolo } from "./novo-protocolo";

const UUID = /^[0-9a-f-]{36}$/;

export default async function Novo({ searchParams }: { searchParams: Promise<{ paciente?: string; modelo?: string; importar?: string }> }) {
  const m = await exigirMedico();
  const sp = await searchParams;

  const [pac] = sp.paciente && UUID.test(sp.paciente)
    ? await db.select().from(t.patients).where(and(eq(t.patients.id, sp.paciente), eq(t.patients.doctorId, m.id)))
    : [];
  const [modelo] = sp.modelo && UUID.test(sp.modelo)
    ? await db.select().from(t.templates).where(and(eq(t.templates.id, sp.modelo), eq(t.templates.doctorId, m.id)))
    : [];
  const modelos = await db
    .select({ id: t.templates.id, nome: t.templates.nome })
    .from(t.templates)
    .where(eq(t.templates.doctorId, m.id))
    .orderBy(desc(t.templates.criadoEm));

  return (
    <NovoProtocolo
      key={`${sp.modelo ?? ""}-${sp.paciente ?? ""}`}
      medico={{ nomeExibicao: m.nomeExibicao, consultorio: m.consultorio, fusoPadrao: m.fusoPadrao }}
      paciente={pac ? { id: pac.id, nome: pac.nome, celular: pac.celular, temCpf: !!pac.cpfUltimos4Hmac, pesoKg: pac.pesoKg } : null}
      modelo={modelo?.spec ?? null}
      modelos={modelos}
      importar={sp.importar === "1"}
    />
  );
}
