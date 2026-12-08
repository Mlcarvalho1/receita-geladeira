"use client";

import { TZDate } from "@date-fns/tz";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { enviarProtocolo, salvarModelo, validarJson, type ResultadoEnvio } from "@/app/app/actions";
import { chip } from "@/lib/cores";
import { FUSOS } from "@/lib/formato";
import { INSTRUCAO_CLAUDE } from "@/lib/instrucao-claude";
import { gerarDoses, resumir } from "@/server/protocolo/doses";
import { protocoloSchema, type Protocolo } from "@/server/protocolo/schema";
import { Editor } from "./editor";
import { deProtocolo, paraProtocolo, vazio, type Rascunho } from "./rascunho";

type Paciente = { id: string; nome: string; celular: string; temCpf: boolean; pesoKg: number | null } | null;

type Props = {
  medico: { nomeExibicao: string; consultorio: string | null; fusoPadrao: string };
  paciente: Paciente;
  modelo: Protocolo | null;
  modelos: { id: string; nome: string }[];
  importar: boolean;
};

function agoraLocal(fuso: string) {
  const z = new TZDate(new Date(), fuso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${z.getFullYear()}-${p(z.getMonth() + 1)}-${p(z.getDate())}T${p(z.getHours())}:${p(z.getMinutes())}`;
}

function paraInstante(local: string, fuso: string) {
  const [d, h] = local.split("T");
  const [y, mo, da] = d.split("-").map(Number);
  const [hh, mi] = h.split(":").map(Number);
  return new Date(new TZDate(y, mo - 1, da, hh, mi, 0, fuso).getTime());
}

export function NovoProtocolo({ medico, paciente, modelo, modelos, importar }: Props) {
  const router = useRouter();
  const [passo, setPasso] = useState(1);

  // passo 1
  const [nome, setNome] = useState(paciente?.nome ?? "");
  const [celular, setCelular] = useState("");
  const [cpf, setCpf] = useState("");
  const [peso, setPeso] = useState(paciente?.pesoKg ? String(paciente.pesoKg) : "");
  const [verificacao, setVerificacao] = useState<"cpf" | "celular">(paciente && !paciente.temCpf ? "celular" : "cpf");

  // passo 2
  const [modo, setModo] = useState<"importar" | "manual">(modelo ? "manual" : importar ? "importar" : "importar");
  const [texto, setTexto] = useState("");
  const [r, setR] = useState<Rascunho>(() => (modelo ? deProtocolo(modelo) : vazio()));
  const [lido, setLido] = useState<string | null>(modelo ? `Modelo: ${modelo.protocolo}` : null);
  const [erros, setErros] = useState<string[]>([]);
  const [copiado, setCopiado] = useState(false);
  const [alerta2h, setAlerta2h] = useState(true);

  // passo 3
  const [fuso, setFuso] = useState(medico.fusoPadrao);
  const [inicio, setInicio] = useState(() => agoraLocal(medico.fusoPadrao));
  const [duracaoFinal, setDuracaoFinal] = useState<number | null>(null);
  const [resultado, setResultado] = useState<ResultadoEnvio | null>(null);
  const [modeloSalvo, setModeloSalvo] = useState(false);
  const [pend, start] = useTransition();

  const validado = useMemo(() => protocoloSchema.safeParse(paraProtocolo(r)), [r]);
  const inicioDate = useMemo(() => (inicio ? paraInstante(inicio, fuso) : new Date()), [inicio, fuso]);
  const resumo = validado.success ? resumir(validado.data, inicioDate, fuso) : null;

  const primeiroNome = (nome || "paciente").split(" ")[0];
  const temCpf = paciente?.temCpf || cpf.replace(/\D/g, "").length === 11;

  async function lerJson(conteudo: string) {
    setTexto(conteudo);
    const res = await validarJson(conteudo);
    if (!res.ok) {
      setErros(res.erros);
      setLido(null);
      return;
    }
    setErros([]);
    setR(deProtocolo(res.protocolo));
    setLido(res.protocolo.protocolo);
  }

  function irPara3() {
    if (!validado.success) {
      setErros(validado.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
      return;
    }
    setErros([]);
    setPasso(3);
  }

  function erroPasso1() {
    if (!paciente) {
      if (nome.trim().length < 2) return "Informe o nome do paciente.";
      if (celular.replace(/\D/g, "").length < 10) return "Informe o celular com DDD.";
    }
    const c = cpf.replace(/\D/g, "");
    if (c && c.length !== 11) return "CPF precisa ter 11 dígitos.";
    if (verificacao === "cpf" && !temCpf) return "Para confirmar pelo CPF, informe o CPF.";
    return null;
  }

  function enviar() {
    if (!validado.success) return;
    start(async () => {
      const res = await enviarProtocolo({
        pacienteId: paciente?.id,
        paciente: { nome, celular, cpf: cpf || undefined, pesoKg: peso ? Number(peso.replace(",", ".")) : null },
        spec: validado.data,
        inicioIso: inicioDate.toISOString(),
        fuso,
        duracaoFinalDias: duracaoFinal,
        verificacao,
        alertaAtrasoMin: alerta2h ? 120 : 0,
      });
      setResultado(res);
    });
  }

  const passos = ["Paciente", "Remédios e horários", "Enviar"];

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="m-0 text-[26px] font-extrabold md:text-[30px]">Novo protocolo</h1>
          <Link href="/app" className="text-sm font-semibold">Cancelar</Link>
        </div>
        <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Passos">
          {passos.map((p, i) => (
            <li key={p} aria-current={passo === i + 1 ? "step" : undefined} className={`rounded-full px-3 py-1 text-sm font-semibold ${passo === i + 1 ? "bg-azul text-white" : passo > i + 1 ? "bg-verde-claro text-verde-texto" : "bg-cinza text-suave"}`}>
              {i + 1} {p}
            </li>
          ))}
        </ol>

        {passo === 1 && (
          <section className="cartao flex flex-col gap-4 p-4 md:p-5">
            <h2 className="m-0 text-lg font-bold">1 · Paciente</h2>
            {paciente ? (
              <p className="m-0"><b>{paciente.nome}</b> · {paciente.celular}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <label><span className="rotulo">Nome</span><input className="campo" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" /></label>
                <label><span className="rotulo">Celular com WhatsApp</span><input className="campo" type="tel" value={celular} onChange={(e) => setCelular(e.target.value)} placeholder="(81) 9 9999-0000" /></label>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span className="rotulo">CPF {paciente?.temCpf ? "(já cadastrado; preencha só para trocar)" : ""}</span>
                <input className="campo" inputMode="numeric" value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="000.000.000-00" autoComplete="off" />
                <span className="mt-1 block text-[13px] text-mudo">Guardamos só os 4 últimos dígitos, de forma cifrada.</span>
              </label>
              <label><span className="rotulo">Peso (kg, opcional)</span><input className="campo" inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} /></label>
            </div>
            <fieldset className="m-0 border-0 p-0">
              <legend className="rotulo">Para abrir o link, o paciente confirma</legend>
              <div className="flex flex-col gap-2">
                <label className="flex items-center gap-2"><input type="radio" checked={verificacao === "cpf"} onChange={() => setVerificacao("cpf")} /> Os 4 últimos dígitos do CPF</label>
                <label className="flex items-center gap-2"><input type="radio" checked={verificacao === "celular"} onChange={() => setVerificacao("celular")} /> Os 4 últimos dígitos do celular</label>
              </div>
            </fieldset>
            {erros[0] && <p role="alert" className="m-0 font-semibold text-vermelho-texto">{erros[0]}</p>}
            <button
              type="button"
              className="btn-primario self-start"
              onClick={() => {
                const e = erroPasso1();
                setErros(e ? [e] : []);
                if (!e) setPasso(2);
              }}
            >
              Continuar
            </button>
          </section>
        )}

        {passo === 2 && (
          <section className="cartao flex flex-col gap-4 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 text-lg font-bold">2 · Remédios e horários <span className="font-normal text-mudo">· para {nome}{peso ? ` · ${peso} kg` : ""}</span></h2>
              <button type="button" className="text-sm font-semibold text-azul" onClick={() => setPasso(1)}>Voltar</button>
            </div>
            <div className="flex rounded-[10px] bg-cinza p-1" role="tablist">
              {(["importar", "manual"] as const).map((m) => (
                <button key={m} role="tab" aria-selected={modo === m} type="button" onClick={() => setModo(m)} className={`flex-1 rounded-lg px-3 py-2 font-semibold ${modo === m ? "bg-white text-azul-texto shadow-sm" : "text-suave"}`}>
                  {m === "importar" ? "Importar do Claude" : "Montar à mão"}
                </button>
              ))}
            </div>

            {modo === "importar" && (
              <div className="flex flex-col gap-3">
                <p className="m-0 text-suave">
                  No Claude, depois de montar a receita, peça <b>“gere o JSON da receita de geladeira”</b>. A instrução abaixo já diz o formato que o app lê.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-secundario" onClick={() => { navigator.clipboard.writeText(INSTRUCAO_CLAUDE); setCopiado(true); }}>
                    {copiado ? "Instrução copiada" : "Copiar instrução para o Claude"}
                  </button>
                  {modelos.length > 0 && (
                    <select className="campo w-auto" defaultValue="" onChange={(e) => e.target.value && router.push(`/app/novo?modelo=${e.target.value}${paciente ? `&paciente=${paciente.id}` : ""}`)}>
                      <option value="">Usar um modelo…</option>
                      {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                    </select>
                  )}
                </div>
                <textarea
                  className="campo min-h-48 py-2 font-mono text-sm"
                  placeholder="Cole o JSON aqui, ou arraste o arquivo .json ou .html da receita"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={async (e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files[0];
                    if (f) await lerJson(await f.text());
                  }}
                />
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-primario" disabled={!texto.trim()} onClick={() => lerJson(texto)}>Ler JSON</button>
                  <label className="btn-secundario">
                    Abrir arquivo
                    <input type="file" accept=".json,.html,.htm,.txt" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) await lerJson(await f.text()); }} />
                  </label>
                </div>
              </div>
            )}

            {erros.length > 0 && (
              <div role="alert" className="rounded-[10px] border border-vermelho-borda bg-vermelho-claro p-3 text-sm text-vermelho-texto">
                <b>Não deu para ler:</b>
                <ul className="m-0 pl-5">{erros.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul>
              </div>
            )}

            {lido && validado.success && (
              <div className="rounded-[10px] border border-verde-claro bg-verde-claro p-3 text-verde-texto">
                <b>Lido: {lido}</b> · {resumo?.horarios} horários · {resumo?.remedios} remédios · {resumo?.regras} regras · duração de {validado.data.duracao.min_dias === validado.data.duracao.max_dias ? `${validado.data.duracao.max_dias}` : `${validado.data.duracao.min_dias} a ${validado.data.duracao.max_dias}`} dias
              </div>
            )}
            {resumo && resumo.avisos.length > 0 && (modo === "manual" || lido) && (
              <div className="rounded-[10px] border border-laranja-borda bg-laranja-claro p-3 text-sm text-laranja-texto">
                <b>Confira antes de enviar</b>
                <ul className="m-0 pl-5">{resumo.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
              </div>
            )}

            {(modo === "manual" || lido) && (
              <>
                {modo === "importar" && <h3 className="m-0 text-base font-bold">Revisar horário por horário</h3>}
                <Editor r={r} set={setR} />
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={alerta2h} onChange={(e) => setAlerta2h(e.target.checked)} />
                  Avisar também quando uma dose passar 2 horas sem marcar
                </label>
                <button type="button" className="btn-primario self-start" onClick={irPara3}>Continuar</button>
              </>
            )}
          </section>
        )}

        {passo === 3 && validado.success && !resultado?.ok && (
          <section className="cartao flex flex-col gap-4 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 text-lg font-bold">3 · Enviar para {primeiroNome}</h2>
              <button type="button" className="text-sm font-semibold text-azul" onClick={() => setPasso(2)}>Voltar</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className="rotulo">Início do protocolo</span><input className="campo" type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
              <label>
                <span className="rotulo">Fuso do paciente</span>
                <select className="campo" value={fuso} onChange={(e) => setFuso(e.target.value)}>
                  {FUSOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </select>
              </label>
            </div>
            {validado.data.duracao.min_dias !== validado.data.duracao.max_dias ? (
              <fieldset className="m-0 border-0 p-0">
                <legend className="rotulo">Duração</legend>
                <div className="flex flex-wrap gap-2">
                  <button type="button" aria-pressed={duracaoFinal === null} onClick={() => setDuracaoFinal(null)} className={`btn ${duracaoFinal === null ? "bg-azul text-white" : "border-[1.5px] border-borda-forte bg-white"}`}>
                    De {validado.data.duracao.min_dias} a {validado.data.duracao.max_dias} dias (definir na reavaliação)
                  </button>
                  {Array.from({ length: validado.data.duracao.max_dias - validado.data.duracao.min_dias + 1 }, (_, i) => validado.data.duracao.min_dias + i).map((d) => (
                    <button key={d} type="button" aria-pressed={duracaoFinal === d} onClick={() => setDuracaoFinal(d)} className={`btn ${duracaoFinal === d ? "bg-azul text-white" : "border-[1.5px] border-borda-forte bg-white"}`}>
                      {d} dias
                    </button>
                  ))}
                </div>
              </fieldset>
            ) : (
              <p className="m-0"><span className="rotulo inline">Duração:</span> {validado.data.duracao.max_dias} dias</p>
            )}
            {resumo && resumo.avisos.length > 0 && (
              <ul className="m-0 rounded-[10px] border border-laranja-borda bg-laranja-claro py-2 pr-3 pl-8 text-sm text-laranja-texto">
                {resumo.avisos.map((a) => <li key={a}>{a}</li>)}
              </ul>
            )}
            <div>
              <span className="rotulo">Mensagem que vai no WhatsApp</span>
              <div className="rounded-[10px] border border-borda bg-fundo p-3 text-[15px] whitespace-pre-line">
                Olá, {primeiroNome}. Aqui é o {medico.nomeExibicao}. O seu protocolo está pronto, com os remédios de cada horário:{"\n\n"}
                <span className="text-azul">(o link aparece aqui)</span>{"\n\n"}
                Para abrir, confirme os 4 últimos dígitos do seu {verificacao === "cpf" ? "CPF" : "celular"}.
              </div>
            </div>
            {resultado && !resultado.ok && <p role="alert" className="m-0 font-semibold text-vermelho-texto">{resultado.erro}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primario" disabled={pend} onClick={enviar}>{pend ? "Criando…" : "Criar e gerar o link"}</button>
            </div>
          </section>
        )}

        {resultado?.ok && (
          <section className="cartao flex flex-col gap-4 p-4 md:p-5">
            <h2 className="m-0 text-lg font-bold">Pronto. Agora envie para {primeiroNome}.</h2>
            <div className="rounded-[10px] border border-borda bg-fundo p-3 text-[15px] whitespace-pre-line">{resultado.texto}</div>
            <div className="flex flex-wrap gap-2">
              <a className="btn-primario" href={resultado.whatsapp} target="_blank" rel="noreferrer">Enviar no WhatsApp</a>
              <button type="button" className="btn-secundario" onClick={() => navigator.clipboard.writeText(resultado.link)}>Copiar link</button>
              <button
                type="button"
                className="btn-secundario"
                disabled={modeloSalvo || !validado.success}
                onClick={async () => { if (validado.success && (await salvarModelo(validado.data)).ok) setModeloSalvo(true); }}
              >
                {modeloSalvo ? "Salvo nos modelos" : "Salvar como modelo"}
              </button>
              <Link className="btn-secundario" href={`/app/pacientes/${resultado.patientId}`}>Ver o paciente</Link>
            </div>
            <p className="m-0 text-sm text-mudo">O link só aparece agora. Se precisar de novo, gere um link novo na ficha do paciente.</p>
          </section>
        )}
      </div>

      <aside className="hidden xl:block">
        <div className="sticky top-8">
          <p className="mb-2 text-sm font-semibold text-mudo">Prévia do celular do paciente</p>
          <Previa nome={primeiroNome} medico={medico} p={validado.success ? validado.data : null} inicio={inicioDate} fuso={fuso} />
        </div>
      </aside>
    </div>
  );
}

function Previa({ nome, medico, p, inicio, fuso }: { nome: string; medico: Props["medico"]; p: Protocolo | null; inicio: Date; fuso: string }) {
  const doses = p ? gerarDoses(p, inicio, fuso, 1) : [];
  const slots = p ? p.horarios.filter((h) => h.hora && doses.some((d) => d.horarioId === h.id)) : [];
  return (
    <div className="overflow-hidden rounded-[28px] border-[6px] border-texto bg-fundo">
      <div className="bg-azul px-4 pt-5 pb-4 text-white">
        <p className="m-0 text-xl font-extrabold">Receita de geladeira</p>
        <p className="mt-1 mb-0 text-sm">{nome}, o seu plano{p ? `: ${p.protocolo}` : ""}</p>
        <p className="mt-1 mb-0 text-xs"><b>{medico.nomeExibicao}</b>{medico.consultorio ? ` · ${medico.consultorio}` : ""}</p>
      </div>
      <div className="flex max-h-[520px] flex-col gap-2.5 overflow-y-auto p-3">
        {!p && <p className="text-sm text-mudo">Os remédios aparecem aqui.</p>}
        {p && <p className="m-0 font-bold">1º dia{slots[0] ? `: as primeiras doses são as das ${slots[0].hora}.` : ""}</p>}
        {slots.map((h) => (
          <div key={h.id} className="overflow-hidden rounded-xl border border-borda bg-white">
            <div className="flex items-baseline gap-2 border-b border-borda bg-cinza px-3 py-1.5">
              <b className="text-base font-extrabold">{h.hora}</b>
              <span className="text-sm text-suave">{h.quando}</span>
            </div>
            {doses.filter((d) => d.horarioId === h.id).map((d) => (
              <div key={d.itemId} className="border-t border-cinza px-3 py-2 first:border-t-0">
                <span className={`inline-block rounded-[9px] border px-2 py-0.5 text-[13px] font-semibold ${chip(d.cor)}`}>{d.nome}</span>
                {(d.doseTexto || d.detalhe) && <span className="mt-0.5 block text-xs text-mudo">{[d.doseTexto, d.detalhe].filter(Boolean).join(" · ")}</span>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
