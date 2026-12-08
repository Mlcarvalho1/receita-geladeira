"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Semana } from "@/components/semana";
import { chip } from "@/lib/cores";
import { montarDia, type Celula, type DoseLinha, type PrnLinha } from "@/lib/grade";
import { estadoPush } from "@/lib/push-cliente";
import type { Protocolo } from "@/server/protocolo/schema";
import { alternarDose, contarPrn, enviarRelato } from "./actions";

type Aba = "hoje" | "semana" | "como";

type Props = {
  token: string;
  aba: Aba;
  paciente: string;
  medico: { nome: string; consultorio: string | null; telefone: string | null };
  spec: Protocolo;
  encerrado: boolean;
  hoje: number;
  diaSel: number;
  dias: { n: number; data: string; titulo: string; pct: number }[];
  doses: DoseLinha[];
  prn: PrnLinha[];
  semana: { rotulo: string; celulas: Celula[] }[];
  relatos: { id: string; dia: number; texto: string; criadoEm: Date }[];
  fuso: string;
  vapid: string;
};

const fmt = (d: Date, fuso: string) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: fuso }).format(d);

export function AppPaciente(p: Props) {
  const router = useRouter();
  const [aba, setAba] = useState<Aba>(p.aba);
  const [dia, setDia] = useState(p.diaSel);
  const [marcas, setMarcas] = useState<Record<string, Date | null>>(() => Object.fromEntries(p.doses.map((d) => [d.id, d.marcadoEm])));
  const [lembretes, setLembretes] = useState<"ativo" | "outro" | null>(null);

  // Dados novos do servidor (refresh) substituem as marcações locais.
  const [base, setBase] = useState(p.doses);
  if (base !== p.doses) {
    setBase(p.doses);
    setMarcas(Object.fromEntries(p.doses.map((d) => [d.id, d.marcadoEm])));
  }

  useEffect(() => {
    estadoPush(`/r/${p.token}`).then((e) => setLembretes(e === "ativo" ? "ativo" : "outro"));
    // Atualiza ao voltar para o app (ex.: marcou pela notificação).
    const vis = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, [p.token, router]);

  function irPara(a: Aba, d = dia) {
    setAba(a);
    setDia(d);
    const q = new URLSearchParams();
    if (a !== "hoje") q.set("aba", a);
    if (d !== p.hoje) q.set("dia", String(d));
    history.replaceState(null, "", `/r/${p.token}${q.size ? `?${q}` : ""}`);
    window.scrollTo({ top: 0 });
  }

  const doses = useMemo(() => p.doses.map((d) => ({ ...d, marcadoEm: marcas[d.id] ?? null })), [p.doses, marcas]);
  const v = montarDia(p.spec, doses, p.prn, dia);
  const agora = new Date();
  const proximo = dia === p.hoje ? v.slots.find((s) => s.previstoEm > agora && s.marcados < s.itens.length) : undefined;
  const titulo = p.dias.find((d) => d.n === dia)?.titulo ?? "";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-azul px-4 pt-[max(22px,env(safe-area-inset-top))] pb-4 text-white">
        <h1 className="m-0 text-[26px] leading-tight font-extrabold">Receita de geladeira</h1>
        <p className="mt-1.5 mb-0 text-[15px]">{p.paciente}, o seu plano: {p.spec.protocolo}</p>
        <p className="mt-1.5 mb-0 text-[13px]"><b>{p.medico.nome}</b>{p.medico.consultorio ? ` · ${p.medico.consultorio}` : ""}</p>
      </header>

      <main className="flex flex-1 flex-col gap-3 px-4 pt-3 pb-28">
        {p.encerrado && <p className="m-0 rounded-xl border border-borda bg-white p-3 text-suave">Este protocolo foi encerrado pelo seu médico.</p>}

        {lembretes === "outro" && !p.encerrado && (
          <Link href={`/r/${p.token}/lembretes`} className="flex items-center gap-3 rounded-xl border border-azul-borda bg-azul-claro px-3.5 py-3 text-azul-texto no-underline hover:text-azul-texto">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
            <span className="flex-1 text-[15px]"><b>Ativar lembretes</b><br />Avisamos na hora de cada remédio.</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
          </Link>
        )}

        {aba === "hoje" && (
          <>
            <nav aria-label="Dias do protocolo" className="-mx-1 flex gap-2 overflow-x-auto px-1 pt-2.5 pb-1">
              {p.dias.map((d) => (
                <button
                  key={d.n}
                  type="button"
                  aria-current={d.n === dia ? "date" : undefined}
                  onClick={() => irPara("hoje", d.n)}
                  className={`relative min-w-[68px] shrink-0 rounded-xl bg-white px-2 pt-[7px] pb-2 text-center ${d.n === dia ? "border-2 border-azul" : "border-[1.5px] border-borda-forte"}`}
                >
                  <b className="block text-[15px]">{d.n}º dia</b>
                  <span className="block text-xs text-mudo">{d.data}</span>
                  <span className="mt-1.5 block h-1 overflow-hidden rounded bg-cinza"><span className="block h-1 bg-verde" style={{ width: `${d.n === dia && v.total ? (100 * v.marcados) / v.total : d.pct}%` }} /></span>
                </button>
              ))}
            </nav>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="m-0 text-[19px] font-bold">{dia}º dia, {titulo}</h2>
                <span className="text-sm text-mudo">{v.marcados} de {v.total} marcados</span>
              </div>
              <div aria-hidden="true" className="mt-2 mb-0.5 h-2 overflow-hidden rounded-[5px] border border-borda bg-cinza">
                <div className="h-2 bg-verde transition-all" style={{ width: `${v.total ? (100 * v.marcados) / v.total : 0}%` }} />
              </div>
              {proximo && <p className="mt-1.5 mb-0 font-semibold text-suave">Próximo: {proximo.hora}, {proximo.quando.toLowerCase()}.</p>}
              {dia > p.hoje && <p className="mt-1.5 mb-0 font-semibold text-suave">Este dia ainda não chegou. Dá para ver, mas só marca no dia.</p>}
            </div>

            {v.slots.length === 0 && <p className="text-mudo">Nenhum remédio com horário neste dia.</p>}
            {v.slots.map((s) => (
              <section key={s.horarioId} id={s.horarioId} className="scroll-mt-4 overflow-hidden rounded-[14px] border border-borda bg-white">
                <div className="flex items-baseline gap-2.5 border-b border-borda bg-cinza px-3.5 py-[9px]">
                  <b className="min-w-[58px] text-[19px] font-extrabold">{s.hora}</b>
                  <span className="text-suave">{s.quando}</span>
                  <span className="ml-auto text-[13px] whitespace-nowrap text-mudo">{s.marcados} de {s.itens.length}</span>
                </div>
                {s.itens.map((it) => (
                  <BotaoDose key={it.id} token={p.token} dose={it} fuso={p.fuso} bloqueado={dia > p.hoje || p.encerrado} mudar={(m) => setMarcas((x) => ({ ...x, [it.id]: m }))} />
                ))}
              </section>
            ))}

            {v.diaTodo.length > 0 && (
              <section className="overflow-hidden rounded-[14px] border border-borda bg-white">
                <h3 className="m-0 border-b border-borda bg-cinza px-3.5 py-[9px] text-[15px] text-suave">Dia todo</h3>
                {v.diaTodo.map((it) => (
                  <ContadorPrn key={it.itemId} token={p.token} item={it} podeMarcar={dia === p.hoje && !p.encerrado} />
                ))}
              </section>
            )}
          </>
        )}

        {aba === "semana" && (
          <section className="rounded-[14px] border border-borda bg-white p-3.5">
            <h2 className="mt-0 mb-3 text-[19px] font-bold">A semana</h2>
            <Semana linhas={p.semana} dias={p.dias.length} diaAtual={p.hoje} />
          </section>
        )}

        {aba === "como" && <ComoEstou {...p} />}
      </main>

      <nav aria-label="Seções" className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-[520px] border-t border-borda bg-white px-1 pt-1.5 pb-[max(10px,env(safe-area-inset-bottom))]">
        <Aba on={aba === "hoje"} onClick={() => irPara("hoje", p.hoje >= 1 && p.hoje <= p.dias.length ? p.hoje : dia)} rotulo="Hoje" d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        <Aba on={aba === "semana"} onClick={() => irPara("semana")} rotulo="A semana" d="M3 4h18v18H3zM16 2v4M8 2v4M3 10h18" />
        <Aba on={aba === "como"} onClick={() => irPara("como")} rotulo="Como estou" d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        {p.medico.telefone && (
          <a href={`tel:${p.medico.telefone}`} className="flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[12.5px] font-semibold text-suave no-underline">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
            Ligar
          </a>
        )}
      </nav>
    </div>
  );
}

function Aba({ on, onClick, rotulo, d }: { on: boolean; onClick: () => void; rotulo: string; d: string }) {
  return (
    <button type="button" onClick={onClick} aria-current={on ? "page" : undefined} className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[12.5px] ${on ? "font-bold text-azul" : "font-semibold text-suave"}`}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
      {rotulo}
    </button>
  );
}

function BotaoDose({ token, dose, fuso, bloqueado, mudar }: { token: string; dose: DoseLinha; fuso: string; bloqueado: boolean; mudar: (m: Date | null) => void }) {
  const [erro, setErro] = useState(false);
  const feito = !!dose.marcadoEm;
  const det = [dose.doseTexto, dose.detalhe].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      aria-pressed={feito}
      disabled={bloqueado}
      onClick={async () => {
        const antes = dose.marcadoEm;
        mudar(feito ? null : new Date());
        const r = await alternarDose(token, dose.id, !feito);
        if (!r) { mudar(antes); setErro(true); } else { mudar(r.marcadoEm); setErro(false); }
      }}
      className="flex min-h-[58px] w-full items-center gap-3 border-0 border-t border-cinza bg-transparent px-3.5 py-[11px] text-left disabled:cursor-default"
    >
      <span className="min-w-0 flex-1">
        <span className={`inline-block rounded-[9px] border px-[9px] py-[3px] text-[14.5px] leading-snug font-semibold ${chip(dose.cor)}`}>{dose.nome}</span>
        {det && <span className="mt-1 block text-sm text-mudo">{det}</span>}
        {feito && <span className="mt-[3px] block text-[13px] font-semibold text-verde">marcado às {fmt(dose.marcadoEm!, fuso)}</span>}
        {erro && <span className="mt-[3px] block text-[13px] font-semibold text-vermelho-texto">Não salvou. Tente de novo.</span>}
      </span>
      <span aria-hidden="true" className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[9px] border-2 ${feito ? "border-verde bg-verde" : bloqueado ? "border-borda-forte bg-cinza" : "border-suave bg-white"}`}>
        {feito && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
      </span>
    </button>
  );
}

function ContadorPrn({ token, item, podeMarcar }: { token: string; item: ReturnType<typeof montarDia>["diaTodo"][number]; podeMarcar: boolean }) {
  const [pend, start] = useTransition();
  return (
    <div className="flex items-center gap-3 border-t border-cinza px-3.5 py-3 first-of-type:border-t-0">
      <span className="min-w-0 flex-1">
        <span className={`inline-block rounded-[9px] border px-[9px] py-[3px] text-[14.5px] font-semibold ${chip(item.cor)}`}>{item.nome}</span>
        {item.detalhe && <span className="mt-1 block text-sm text-mudo">{item.detalhe}</span>}
        <span className="mt-1 block text-sm font-semibold">{item.feitos} de {item.min} vezes</span>
      </span>
      {podeMarcar && (
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Desfazer uma" disabled={pend || item.feitos === 0} onClick={() => start(() => contarPrn(token, item.itemId, false))} className="grid h-11 w-11 place-items-center rounded-[10px] border-[1.5px] border-borda-forte bg-white text-xl font-bold disabled:opacity-40">−</button>
          <button type="button" aria-label="Usei agora" disabled={pend} onClick={() => start(() => contarPrn(token, item.itemId, true))} className="grid h-11 w-11 place-items-center rounded-[10px] bg-azul text-xl font-bold text-white disabled:opacity-60">+</button>
        </div>
      )}
    </div>
  );
}

function ComoEstou(p: Props) {
  const [texto, setTexto] = useState("");
  const [pend, start] = useTransition();
  const [resp, setResp] = useState<{ sinais: string[] } | null>(null);
  return (
    <>
      <section className="rounded-[14px] border border-borda bg-white p-3.5">
        <h2 className="mt-0 mb-1 text-[19px] font-bold">Como você está hoje?</h2>
        <p className="mt-0 mb-2 text-sm text-mudo">Escreva febre, sintomas, o que sentiu. O {p.medico.nome} vê aqui.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!texto.trim()) return;
            start(async () => {
              const r = await enviarRelato(p.token, texto);
              if (r) { setResp(r); setTexto(""); }
            });
          }}
          className="flex flex-col gap-2"
        >
          <textarea className="campo min-h-24 py-2" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} placeholder="Ex.: febre de 38 à tarde, tomei tudo do jantar" />
          <button className="btn-primario self-start" disabled={pend || !texto.trim()}>{pend ? "Enviando…" : "Enviar"}</button>
        </form>
        {resp && (resp.sinais.length ? (
          <div role="alert" className="mt-3 rounded-[10px] border border-vermelho-borda bg-vermelho-claro p-3 text-vermelho-texto">
            <b>Avisamos o {p.medico.nome} agora.</b> Se estiver difícil de respirar ou piorar, ligue já
            {p.medico.telefone ? <> para <a href={`tel:${p.medico.telefone}`} className="font-bold text-vermelho-texto underline">{p.medico.nome}</a></> : ""} ou para o <a href="tel:192" className="font-bold text-vermelho-texto underline">SAMU 192</a>.
          </div>
        ) : (
          <p className="mt-3 mb-0 font-semibold text-verde">Recebido. Obrigado.</p>
        ))}
      </section>

      {p.spec.sinais_alerta.length > 0 && (
        <section className="rounded-[14px] border border-vermelho-borda bg-vermelho-claro p-3.5 text-vermelho-texto">
          <h2 className="mt-0 mb-1.5 text-[17px] font-bold">Me ligue na hora se aparecer</h2>
          <ul className="m-0 pl-5">{p.spec.sinais_alerta.map((s) => <li key={s}>{s}</li>)}</ul>
          {p.medico.telefone && <a href={`tel:${p.medico.telefone}`} className="btn-primario mt-3">Ligar para o {p.medico.nome}</a>}
        </section>
      )}

      {p.spec.regras.length > 0 && (
        <section className="rounded-[14px] border border-borda bg-white p-3.5">
          <h2 className="mt-0 mb-1.5 text-[17px] font-bold">Regras</h2>
          <ul className="m-0 pl-5">{p.spec.regras.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
      )}

      {p.relatos.length > 0 && (
        <section className="rounded-[14px] border border-borda bg-white p-3.5">
          <h2 className="mt-0 mb-2 text-[17px] font-bold">O que você já escreveu</h2>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {p.relatos.map((r) => (
              <li key={r.id}>
                <span className="text-sm font-semibold text-mudo">{r.dia}º dia · {fmt(r.criadoEm, p.fuso)}</span>
                <p className="m-0">{r.texto}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
