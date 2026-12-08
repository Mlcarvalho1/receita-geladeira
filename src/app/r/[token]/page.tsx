import { asc, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, t } from "@/db";
import { Logo } from "@/components/logo";
import { linkExpirado, pacienteAutorizado, protocoloPorToken } from "@/server/acesso/paciente";
import { registrarAbertura } from "@/server/acesso/acoes-paciente";
import { diaAtual, diasDoProtocolo } from "@/server/protocolo/servico";
import { montarSemana } from "@/lib/grade";
import { dataCurta, diaSemanaData } from "@/lib/formato";
import { inicioDoDia } from "@/server/protocolo/doses";
import { Confirmar } from "./confirmar";
import { AppPaciente } from "./app-paciente";

export default async function Paciente({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ dia?: string; aba?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  if (token !== token.toUpperCase()) redirect(`/r/${token.toUpperCase()}`);

  const p = await protocoloPorToken(token);
  if (!p) return <Aviso titulo="Link inválido" texto="Confira se o link está completo, ou peça um novo ao seu médico." />;

  const [medico] = await db.select().from(t.doctors).where(eq(t.doctors.id, p.doctorId));
  if (linkExpirado(p))
    return <Aviso titulo="Este protocolo terminou" texto={`Se ainda tiver dúvidas, fale com o ${medico.nomeExibicao}.`} telefone={medico.telefone} />;
  if (p.bloqueadoEm)
    return <Aviso titulo="Link bloqueado" texto={`Houve 5 tentativas erradas. Peça ao ${medico.nomeExibicao} para liberar.`} telefone={medico.telefone} />;

  const autorizado = await pacienteAutorizado(token);
  if (!autorizado) {
    await registrarAbertura(p);
    return <Confirmar token={token} medico={medico.nomeExibicao} consultorio={medico.consultorio} telefone={medico.telefone} verificacao={p.verificacao} />;
  }

  const [pac] = await db.select({ nome: t.patients.nome }).from(t.patients).where(eq(t.patients.id, p.patientId));
  const [doses, prn, relatos] = await Promise.all([
    db.select().from(t.doses).where(eq(t.doses.protocolId, p.id)).orderBy(asc(t.doses.previstoEm)),
    db.select().from(t.prnLogs).where(eq(t.prnLogs.protocolId, p.id)),
    db.select().from(t.symptomReports).where(eq(t.symptomReports.protocolId, p.id)).orderBy(desc(t.symptomReports.criadoEm)).limit(30),
  ]);

  const agora = new Date();
  const dias = diasDoProtocolo(p);
  const hoje = diaAtual(p, agora);
  const diaSel = Math.max(1, Math.min(dias, Number(sp.dia) || Math.max(1, Math.min(dias, hoje))));
  const diasNav = Array.from({ length: dias }, (_, i) => {
    const n = i + 1;
    const ds = doses.filter((d) => d.dia === n);
    const data = inicioDoDia(p.inicioEm, p.fuso, n);
    return {
      n,
      data: dataCurta(data, p.fuso),
      titulo: diaSemanaData(data, p.fuso),
      pct: ds.length ? Math.round((100 * ds.filter((d) => d.marcadoEm).length) / ds.length) : 0,
    };
  });

  return (
    <AppPaciente
      token={token}
      aba={sp.aba === "semana" || sp.aba === "como" ? sp.aba : "hoje"}
      paciente={pac.nome.split(" ")[0]}
      medico={{ nome: medico.nomeExibicao, consultorio: medico.consultorio, telefone: medico.telefone }}
      spec={p.spec}
      encerrado={p.status === "encerrado"}
      hoje={hoje}
      diaSel={diaSel}
      dias={diasNav}
      doses={doses}
      prn={prn}
      semana={montarSemana(p.spec, doses, prn, dias, agora)}
      relatos={relatos.map((r) => ({ id: r.id, dia: r.dia, texto: r.texto, criadoEm: r.criadoEm }))}
      fuso={p.fuso}
      vapid={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
    />
  );
}

function Aviso({ titulo, texto, telefone }: { titulo: string; texto: string; telefone?: string | null }) {
  return (
    <div className="flex min-h-screen flex-col">
      <div className="bg-azul px-6 pt-10 pb-7 text-white"><Logo size={44} invertido /></div>
      <div className="flex flex-col gap-3 px-6 pt-7">
        <h1 className="m-0 text-[26px] font-extrabold">{titulo}</h1>
        <p className="m-0 text-suave">{texto}</p>
        {telefone && <a className="btn-primario self-start" href={`tel:${telefone}`}>Ligar</a>}
      </div>
    </div>
  );
}
