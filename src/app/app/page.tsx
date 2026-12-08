import Link from "next/link";
import { AlertaItem } from "@/components/alerta-item";
import { Atualizar } from "@/components/atualizar";
import { exigirMedico } from "@/server/auth/medico";
import { adesaoHoje, alertasAbertos, protocolosEmAndamento, type LinhaPaciente } from "@/server/consultas";
import { textoAlerta } from "@/server/alertas";
import { dataHora, dataLonga, ha, hora, ordinal, saudacao } from "@/lib/formato";

export default async function Painel() {
  const m = await exigirMedico();
  const agora = new Date();
  const [linhas, adesao, alertas] = await Promise.all([
    protocolosEmAndamento(m.id, agora),
    adesaoHoje(m.id, m.fusoPadrao, agora),
    alertasAbertos(m.id),
  ]);
  const naoAbriram = linhas.filter((l) => l.status === "enviado").length;
  const primeiroNome = m.nomeExibicao.split(" ").slice(0, 2).join(" ");

  return (
    <div className="flex flex-col gap-6">
      <Atualizar />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="m-0 text-sm text-mudo first-letter:uppercase">{dataLonga(agora, m.fusoPadrao)}</p>
          <h1 className="mt-1 text-[26px] leading-tight font-extrabold tracking-tight md:text-[30px]">
            {saudacao(agora, m.fusoPadrao)}, {primeiroNome}
          </h1>
        </div>
        <div className="hidden flex-wrap gap-2.5 md:flex">
          <Link className="btn-secundario" href="/app/novo?importar=1">Importar JSON do Claude</Link>
          <Link className="btn-primario" href="/app/novo">Novo protocolo</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:flex md:flex-wrap md:gap-4">
        <Numero rotulo="Em tratamento" valor={linhas.length} />
        <Numero rotulo="Doses marcadas hoje" valor={adesao === null ? "—" : `${adesao}%`} />
        <Numero rotulo="Precisam de atenção" valor={alertas.length} alerta={alertas.length > 0} />
        <Numero rotulo="Ainda não abriram o link" valor={naoAbriram} />
      </div>

      <section aria-labelledby="h-atencao" className="cartao overflow-hidden">
        <div className="flex items-center justify-between border-b border-borda px-4 py-3.5 md:px-[18px]">
          <h2 id="h-atencao" className="m-0 text-lg font-bold">Precisa de atenção</h2>
          <span className="text-[13px] text-mudo">atualizado às {hora(agora, m.fusoPadrao)}</span>
        </div>
        {alertas.length === 0 && <p className="m-0 px-[18px] py-4 text-mudo">Nada pendente.</p>}
        {alertas.map(({ alerta, paciente, patientId, celular, protocolo }) => (
          <AlertaItem
            key={alerta.id}
            id={alerta.id}
            tipo={alerta.tipo}
            paciente={paciente}
            patientId={patientId}
            protocolId={protocolo.id}
            celular={celular}
            dados={alerta.dados}
            texto={textoAlerta(alerta.tipo, alerta.dados).replace(/^Escreveu/, "escreveu").replace(/^Não/, "não").replace(/^Ainda/, "ainda").replace(/^Errou/, "errou")}
            quando={ha(alerta.criadoEm, agora)}
          />
        ))}
      </section>

      <section aria-labelledby="h-pacientes" className="cartao overflow-hidden">
        <div className="flex items-center justify-between border-b border-borda px-4 py-3.5 md:px-[18px]">
          <h2 id="h-pacientes" className="m-0 text-lg font-bold">Pacientes em tratamento</h2>
          <Link href="/app/pacientes" className="text-sm font-semibold">Ver todos</Link>
        </div>
        {linhas.length === 0 && (
          <p className="m-0 px-[18px] py-4 text-mudo">
            Nenhum paciente em tratamento. <Link href="/app/novo" className="font-semibold">Criar o primeiro protocolo</Link>
          </p>
        )}
        {/* celular */}
        <ul className="m-0 list-none p-0 md:hidden">
          {linhas.map((l) => (
            <li key={l.protocolId} className="border-b border-borda last:border-b-0">
              <Link href={`/app/pacientes/${l.patientId}`} className="flex items-center gap-3 px-4 py-3 text-texto no-underline hover:bg-cinza hover:text-texto">
                <span className="min-w-0 flex-1">
                  <b className="block">{l.paciente}</b>
                  <span className="block truncate text-sm text-mudo">{l.protocolo} · {resumoDia(l, agora)}</span>
                </span>
                <span className="text-lg font-extrabold">{pct(l)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {/* computador */}
        {linhas.length > 0 && (
          <table className="hidden w-full border-collapse text-left md:table">
            <thead>
              <tr className="text-sm text-mudo">
                {["Paciente", "Protocolo", "Dia", "Doses marcadas", "Última marcação", "Lembretes"].map((h) => (
                  <th key={h} className="border-b border-borda px-[18px] py-2.5 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.protocolId} className="hover:bg-fundo">
                  <td className="border-b border-borda px-[18px] py-3"><Link href={`/app/pacientes/${l.patientId}`} className="font-bold">{l.paciente}</Link></td>
                  <td className="border-b border-borda px-[18px] py-3">{l.protocolo}</td>
                  <td className="border-b border-borda px-[18px] py-3">{resumoDia(l, agora)}</td>
                  <td className="border-b border-borda px-[18px] py-3 font-bold">{pct(l)}</td>
                  <td className="border-b border-borda px-[18px] py-3 text-mudo">{l.ultimaMarcacao ? dataHora(l.ultimaMarcacao, l.fuso) : "nenhuma"}</td>
                  <td className="border-b border-borda px-[18px] py-3">
                    {l.bloqueado ? <span className="tag-sintoma">bloqueado</span> : l.lembretes ? "Celular" : <span className="text-mudo">não ativados</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Numero({ rotulo, valor, alerta }: { rotulo: string; valor: React.ReactNode; alerta?: boolean }) {
  return (
    <div className={`rounded-[14px] border px-4 py-3.5 md:flex-[1_1_180px] md:px-[18px] md:py-4 ${alerta ? "border-vermelho-borda bg-vermelho-claro text-vermelho-texto" : "border-borda bg-white"}`}>
      <p className={`m-0 text-sm ${alerta ? "" : "text-mudo"}`}>{rotulo}</p>
      <p className="mt-1 text-[26px] leading-tight font-extrabold md:text-[30px]">{valor}</p>
    </div>
  );
}

function pct(l: LinhaPaciente) {
  return l.previstas ? `${Math.round((100 * l.marcadas) / l.previstas)}%` : "—";
}

function resumoDia(l: LinhaPaciente, agora: Date) {
  if (l.status === "enviado" && l.inicioEm > agora) return `começa ${dataHora(l.inicioEm, l.fuso)}`;
  if (l.status === "enviado") return "link não aberto";
  if (l.inicioEm > agora) return `começa ${dataHora(l.inicioEm, l.fuso)}`;
  const total = l.duracaoFinal ?? (l.duracaoMin === l.duracaoMax ? l.duracaoMax : `${l.duracaoMin} a ${l.duracaoMax}`);
  return `${ordinal(l.dia)} de ${total}`;
}
