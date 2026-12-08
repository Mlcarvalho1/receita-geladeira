import Link from "next/link";
import { notFound } from "next/navigation";
import { Atualizar } from "@/components/atualizar";
import { Barra } from "@/components/barra";
import { Semana } from "@/components/semana";
import { exigirMedico } from "@/server/auth/medico";
import { fichaPaciente } from "@/server/consultas";
import { diaAtual, diasDoProtocolo } from "@/server/protocolo/servico";
import { montarDia, montarSemana } from "@/lib/grade";
import { chip } from "@/lib/cores";
import { celularMascarado, dataHora, diaSemanaData, hora, ordinal } from "@/lib/formato";
import { textoAlerta } from "@/server/alertas";
import { Acesso, Duracao, Encerrar, Visto } from "./controles";

const EVENTO: Record<string, string> = {
  link_enviado: "Link gerado para o WhatsApp",
  abriu: "Abriu o link",
  confirmou: "Confirmou os 4 últimos dígitos",
  errou: "Errou os 4 dígitos",
  bloqueou: "Link bloqueado após 5 erros",
  liberado: "Link liberado",
  ativou_lembretes: "Ativou lembretes",
  instalou: "Instalou na tela inicial",
};

export default async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const m = await exigirMedico();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const f = await fichaPaciente(m.id, id);
  if (!f) notFound();
  const { paciente, atual } = f;
  const agora = new Date();

  if (!atual)
    return (
      <div className="flex flex-col gap-4">
        <Link href="/app/pacientes" className="text-sm font-semibold">← Pacientes</Link>
        <h1 className="m-0 text-[26px] font-extrabold">{paciente.nome}</h1>
        <p className="text-mudo">Nenhum protocolo ainda.</p>
        <Link className="btn-primario self-start" href={`/app/novo?paciente=${paciente.id}`}>Novo protocolo</Link>
      </div>
    );

  const encerrado = atual.status === "encerrado";
  const dias = diasDoProtocolo(atual);
  const hoje = Math.max(1, Math.min(dias, diaAtual(atual, agora)));
  const dia = montarDia(atual.spec, f.doses!, f.prn!, hoje);
  const semana = montarSemana(atual.spec, f.doses!, f.prn!, dias, agora);
  const previstas = f.doses!.filter((d) => d.previstoEm <= agora);
  const adesao = previstas.length ? Math.round((100 * previstas.filter((d) => d.marcadoEm).length) / previstas.length) : null;
  const confirmou = f.acessos!.some((a) => a.tipo === "confirmou");
  const duracaoTxt = atual.duracaoFinalDias ? `${atual.duracaoFinalDias} dias` : atual.duracaoMinDias === atual.duracaoMaxDias ? `${atual.duracaoMaxDias} dias` : `de ${atual.duracaoMinDias} a ${atual.duracaoMaxDias}`;
  const sintomas = f.alertas!.filter((a) => a.tipo === "sintoma");
  const outros = f.alertas!.filter((a) => a.tipo !== "sintoma");

  return (
    <div className="flex flex-col gap-5">
      <Atualizar />
      <Link href="/app" className="text-sm font-semibold">← Painel</Link>

      <header className="flex flex-col gap-3">
        <div>
          <h1 className="m-0 text-[26px] leading-tight font-extrabold md:text-[30px]">{paciente.nome}</h1>
          <p className="mt-1 mb-0 text-suave">
            {atual.nome}
            {paciente.pesoKg ? ` · ${paciente.pesoKg} kg` : ""} ·{" "}
            {encerrado ? <b>encerrado</b> : atual.inicioEm > agora ? <>começa {dataHora(atual.inicioEm, atual.fuso)}</> : <><b>{ordinal(hoje)} dia</b> {duracaoTxt} · começou {diaSemanaData(atual.inicioEm, atual.fuso)} às {hora(atual.inicioEm, atual.fuso)}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {atual.bloqueadoEm ? <span className="tag-sintoma">Link bloqueado</span> : confirmou ? <span className="tag-ok">Identidade confirmada pelo {atual.verificacao === "cpf" ? "CPF" : "celular"}</span> : <span className="tag-neutra">Ainda não abriu o link</span>}
          {f.lembretes ? <span className="tag-ok">Lembretes no celular ativos</span> : <span className="tag-neutra">Lembretes não ativados</span>}
          {adesao !== null && <span className="tag-neutra">{adesao}% das doses</span>}
          <span className="tag-neutra">{celularMascarado(paciente.celular)}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className="btn-primario" href={`tel:${paciente.celular}`}>Ligar</a>
          <a className="btn-secundario" href={`https://wa.me/${paciente.celular.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">Mensagem no WhatsApp</a>
          <Link className="btn-secundario" href={`/app/novo?paciente=${paciente.id}`}>Novo protocolo</Link>
        </div>
      </header>

      {sintomas.map((a) => (
        <section key={a.id} className="rounded-[14px] border border-vermelho-borda bg-vermelho-claro p-4 text-vermelho-texto">
          <p className="m-0 font-bold">Sinal de alerta · {dataHora(a.criadoEm, atual.fuso)}</p>
          <p className="mt-1 mb-0">“{String(a.dados.texto ?? "")}”</p>
          {Array.isArray(a.dados.sinais) && a.dados.sinais.length > 0 && (
            <p className="mt-1 mb-0 text-sm">“{(a.dados.sinais as string[]).join("”, “")}” está na lista de sinais de alerta deste protocolo.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <a className="btn-primario" href={`tel:${paciente.celular}`}>Ligar agora</a>
            <Visto alertId={a.id} />
          </div>
        </section>
      ))}
      {outros.map((a) => (
        <section key={a.id} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-laranja-borda bg-laranja-claro p-4 text-laranja-texto">
          <p className="m-0 flex-1">{textoAlerta(a.tipo, a.dados)} <span className="opacity-80">· {dataHora(a.criadoEm, atual.fuso)}</span></p>
          <Visto alertId={a.id} />
        </section>
      ))}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <section className="cartao overflow-hidden">
            <div className="border-b border-borda px-4 py-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="m-0 text-lg font-bold first-letter:uppercase">{encerrado ? `${ordinal(hoje)} dia` : `Hoje, ${diaSemanaData(agora, atual.fuso)}`}</h2>
                <span className="text-sm text-mudo">{dia.marcados} de {dia.total} marcados</span>
              </div>
              <div className="mt-2"><Barra pct={dia.total ? (100 * dia.marcados) / dia.total : 0} /></div>
            </div>
            {dia.slots.length === 0 && <p className="m-0 px-4 py-3 text-mudo">Nenhuma dose neste dia.</p>}
            {dia.slots.map((s) => (
              <div key={s.horarioId} className="border-b border-borda last:border-b-0">
                <div className="flex items-baseline gap-2.5 bg-cinza px-4 py-2">
                  <b className="min-w-14 text-[17px] font-extrabold">{s.hora}</b>
                  <span className="text-suave">{s.quando}</span>
                </div>
                {s.itens.map((it) => {
                  const atrasado = !it.marcadoEm && it.previstoEm <= agora;
                  return (
                    <div key={it.id} className="flex items-center gap-3 border-t border-cinza px-4 py-2.5">
                      <span className={`rounded-[9px] border px-2 py-0.5 text-sm font-semibold ${chip(it.cor)}`}>{it.nome}{it.doseTexto ? `: ${it.doseTexto}` : ""}</span>
                      <span className={`ml-auto shrink-0 rounded-md px-2 py-0.5 text-[13px] font-semibold ${it.marcadoEm ? "bg-verde-claro text-verde-texto" : atrasado ? "bg-laranja-claro text-laranja-texto" : "bg-cinza text-suave"}`}>
                        {it.marcadoEm ? hora(it.marcadoEm, atual.fuso) : atrasado ? "não marcou" : s.hora}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
            {dia.diaTodo.map((it) => (
              <div key={it.itemId} className="flex items-center gap-3 border-t border-borda px-4 py-2.5">
                <b className="min-w-14">Dia todo</b>
                <span>{it.nome}</span>
                <span className={`ml-auto rounded-md px-2 py-0.5 text-[13px] font-semibold ${it.feitos >= it.min ? "bg-verde-claro text-verde-texto" : "bg-laranja-claro text-laranja-texto"}`}>{it.feitos} de {it.min}</span>
              </div>
            ))}
          </section>

          <section className="cartao p-4">
            <h2 className="mt-0 mb-3 text-lg font-bold">A semana</h2>
            <Semana linhas={semana} dias={dias} diaAtual={hoje} />
          </section>
        </div>

        <div className="flex flex-col gap-5">
          <section className="cartao p-4">
            <h2 className="mt-0 mb-3 text-lg font-bold">Como está</h2>
            {f.relatos!.length === 0 && <p className="m-0 text-mudo">O paciente ainda não escreveu nada.</p>}
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {f.relatos!.map((r) => (
                <li key={r.id} className={r.sinaisEncontrados.length ? "rounded-[10px] border border-vermelho-borda bg-vermelho-claro p-2.5 text-vermelho-texto" : ""}>
                  <span className="text-sm font-semibold text-mudo">{ordinal(r.dia)} dia · {hora(r.criadoEm, atual.fuso)}</span>
                  <p className="m-0">{r.texto}</p>
                </li>
              ))}
            </ul>
          </section>

          <section id="acesso" className="cartao p-4">
            <h2 className="mt-0 mb-3 text-lg font-bold">Acesso</h2>
            <ul className="m-0 mb-3 flex list-none flex-col gap-1 p-0 text-sm">
              {f.acessos!.map((a) => (
                <li key={a.id}><b>{dataHora(a.criadoEm, atual.fuso)}</b> · {EVENTO[a.tipo] ?? a.tipo}</li>
              ))}
            </ul>
            {!encerrado && <Acesso protocolId={atual.id} bloqueado={!!atual.bloqueadoEm} />}
            <p className="mt-3 mb-0 text-[13px] text-mudo">O link deixa de abrir 2 dias depois do fim do ciclo ({dataHora(atual.expiraEm, atual.fuso)}).</p>
          </section>

          <section className="cartao flex flex-col gap-4 p-4">
            <div>
              <h2 className="mt-0 mb-2 text-lg font-bold">Duração do ciclo</h2>
              <Duracao protocolId={atual.id} min={atual.duracaoMinDias} max={atual.duracaoMaxDias} final={atual.duracaoFinalDias} diaAtual={hoje} encerrado={encerrado} />
            </div>
            {!encerrado && <Encerrar protocolId={atual.id} />}
          </section>

          {atual.spec.regras.length > 0 && (
            <section className="cartao p-4">
              <h2 className="mt-0 mb-2 text-lg font-bold">Regras do protocolo</h2>
              <ul className="m-0 pl-5">{atual.spec.regras.map((r) => <li key={r}>{r}</li>)}</ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
