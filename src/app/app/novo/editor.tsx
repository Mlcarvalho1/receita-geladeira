"use client";

import { NOMES_CORES, chip } from "@/lib/cores";
import { novoHorario, novoItem, type HorarioR, type ItemR, type Rascunho } from "./rascunho";

type Props = { r: Rascunho; set: (f: (r: Rascunho) => Rascunho) => void };

/** Edição horário por horário: o mesmo editor serve para montar à mão e revisar o JSON importado. */
export function Editor({ r, set }: Props) {
  const mudarH = (key: string, f: (h: HorarioR) => HorarioR) =>
    set((r) => ({ ...r, horarios: r.horarios.map((h) => (h.key === key ? f(h) : h)) }));
  const mudarI = (hk: string, ik: string, f: (i: ItemR) => ItemR) =>
    mudarH(hk, (h) => ({ ...h, itens: h.itens.map((i) => (i.key === ik ? f(i) : i)) }));
  const ordenar = (hs: HorarioR[]) => [...hs].sort((a, b) => (a.hora ?? "99:99").localeCompare(b.hora ?? "99:99"));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <label>
          <span className="rotulo">Nome do protocolo</span>
          <input className="campo" value={r.protocolo} onChange={(e) => set((r) => ({ ...r, protocolo: e.target.value }))} placeholder="Virose Plus HCQ" />
        </label>
        <label>
          <span className="rotulo">Duração mínima</span>
          <input className="campo w-28" type="number" min={1} max={60} value={r.minDias} onChange={(e) => set((r) => ({ ...r, minDias: Number(e.target.value) || 1 }))} />
        </label>
        <label>
          <span className="rotulo">Máxima (dias)</span>
          <input className="campo w-28" type="number" min={1} max={60} value={r.maxDias} onChange={(e) => set((r) => ({ ...r, maxDias: Number(e.target.value) || 1 }))} />
        </label>
      </div>

      {r.horarios.map((h) => (
        <fieldset key={h.key} className="cartao m-0 overflow-hidden p-0">
          <legend className="sr-only">Horário {h.hora ?? "Dia todo"}</legend>
          <div className="flex flex-wrap items-end gap-3 bg-cinza px-3 py-2.5">
            {h.hora !== null ? (
              <label>
                <span className="rotulo">Hora</span>
                <input
                  className="campo w-32 font-extrabold"
                  type="time"
                  value={h.hora}
                  onChange={(e) => mudarH(h.key, (x) => ({ ...x, hora: e.target.value }))}
                  onBlur={() => set((r) => ({ ...r, horarios: ordenar(r.horarios) }))}
                />
              </label>
            ) : (
              <b className="pb-2.5 text-[17px]">Dia todo</b>
            )}
            <label className="min-w-40 flex-1">
              <span className="rotulo">Quando</span>
              <input className="campo" value={h.quando} onChange={(e) => mudarH(h.key, (x) => ({ ...x, quando: e.target.value }))} placeholder="Ao acordar, Café, Almoço…" />
            </label>
            <button type="button" className="btn-secundario" onClick={() => set((r) => ({ ...r, horarios: r.horarios.filter((x) => x.key !== h.key) }))}>
              Tirar horário
            </button>
          </div>
          {h.itens.map((it) => (
            <div key={it.key} className="flex flex-col gap-2 border-t border-borda px-3 py-3">
              <div className="grid gap-2 sm:grid-cols-[2fr_1.5fr]">
                <label>
                  <span className="rotulo">Remédio e dose</span>
                  <input className="campo" value={it.nome} onChange={(e) => mudarI(h.key, it.key, (x) => ({ ...x, nome: e.target.value }))} placeholder="Doxiciclina 100 mg" />
                </label>
                <label>
                  <span className="rotulo">Como tomar</span>
                  <input className="campo" value={it.detalhe} onChange={(e) => mudarI(h.key, it.key, (x) => ({ ...x, detalhe: e.target.value }))} placeholder="com bastante água" />
                </label>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                {h.hora !== null ? (
                  <label>
                    <span className="rotulo">Em quais dias</span>
                    <select className="campo w-auto" value={it.regra} onChange={(e) => mudarI(h.key, it.key, (x) => ({ ...x, regra: e.target.value as ItemR["regra"] }))}>
                      <option value="todos">Todos os dias</option>
                      <option value="primeiro">Só no 1º dia</option>
                      <option value="dose1">Dose diferente no 1º dia</option>
                      {it.regra === "outros" && <option value="outros">Como veio do JSON (dias {it.dias?.join(", ")})</option>}
                    </select>
                  </label>
                ) : (
                  <>
                    <label><span className="rotulo">Vezes por dia (mín.)</span><input className="campo w-24" type="number" min={1} max={24} value={it.vezesMin} onChange={(e) => mudarI(h.key, it.key, (x) => ({ ...x, vezesMin: Number(e.target.value) || 1 }))} /></label>
                    <label><span className="rotulo">(máx.)</span><input className="campo w-24" type="number" min={1} max={24} value={it.vezesMax} onChange={(e) => mudarI(h.key, it.key, (x) => ({ ...x, vezesMax: Number(e.target.value) || 1 }))} /></label>
                  </>
                )}
                {it.regra === "dose1" && (
                  <label className="min-w-40 flex-1">
                    <span className="rotulo">Dose no 1º dia</span>
                    <input className="campo" value={it.dose1} onChange={(e) => mudarI(h.key, it.key, (x) => ({ ...x, dose1: e.target.value }))} placeholder="2 comprimidos" />
                  </label>
                )}
                {it.regra !== "outros" && (
                  <label className="min-w-40 flex-1">
                    <span className="rotulo">{it.regra === "dose1" ? "Dose nos outros dias" : "Quantidade (opcional)"}</span>
                    <input className="campo" value={it.dose} onChange={(e) => mudarI(h.key, it.key, (x) => ({ ...x, dose: e.target.value }))} placeholder="1 comprimido" />
                  </label>
                )}
                <label>
                  <span className="rotulo">Cor</span>
                  <select className={`campo w-auto font-semibold ${chip(it.cor)}`} value={it.cor} onChange={(e) => mudarI(h.key, it.key, (x) => ({ ...x, cor: e.target.value }))}>
                    {NOMES_CORES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                  </select>
                </label>
                <button type="button" className="btn-secundario" aria-label={`Tirar ${it.nome || "remédio"}`} onClick={() => mudarH(h.key, (x) => ({ ...x, itens: x.itens.filter((i) => i.key !== it.key) }))}>
                  Tirar
                </button>
              </div>
            </div>
          ))}
          <div className="border-t border-borda px-3 py-2.5">
            <button type="button" className="font-semibold text-azul" onClick={() => mudarH(h.key, (x) => ({ ...x, itens: [...x.itens, novoItem()] }))}>
              + Remédio neste horário
            </button>
          </div>
        </fieldset>
      ))}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secundario" onClick={() => set((r) => ({ ...r, horarios: ordenar([...r.horarios, novoHorario("12:00", "")]) }))}>
          + Adicionar horário
        </button>
        {!r.horarios.some((h) => h.hora === null) && (
          <button type="button" className="btn-secundario" onClick={() => set((r) => ({ ...r, horarios: [...r.horarios, novoHorario(null, "Dia todo")] }))}>
            + Remédio “dia todo”
          </button>
        )}
      </div>

      <Lista titulo="Regras" ajuda="Orientações gerais que o paciente vê no app." itens={r.regras} placeholder="Não usar paracetamol." mudar={(regras) => set((r) => ({ ...r, regras }))} />
      <Lista
        titulo="Sinais de alerta"
        ajuda="Aparecem para o paciente em “Me ligue na hora se aparecer”. Se ele escrever um deles em Como estou, você recebe um alerta."
        itens={r.sinais}
        placeholder="falta de ar"
        mudar={(sinais) => set((r) => ({ ...r, sinais }))}
        chips
      />
    </div>
  );
}

function Lista(p: { titulo: string; ajuda: string; itens: string[]; placeholder: string; mudar: (x: string[]) => void; chips?: boolean }) {
  const ids = p.itens.map((_, i) => i);
  return (
    <section className="cartao p-3">
      <h3 className="m-0 text-base font-bold">{p.titulo}</h3>
      <p className="mt-0.5 mb-2 text-sm text-mudo">{p.ajuda}</p>
      <div className={p.chips ? "flex flex-wrap gap-2" : "flex flex-col gap-2"}>
        {ids.map((i) => (
          <div key={i} className="flex items-center gap-1">
            <input
              className={`campo ${p.chips ? "w-52" : ""}`}
              value={p.itens[i]}
              placeholder={p.placeholder}
              onChange={(e) => p.mudar(p.itens.map((x, j) => (j === i ? e.target.value : x)))}
            />
            <button type="button" className="px-2 text-lg text-mudo" aria-label="Tirar" onClick={() => p.mudar(p.itens.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className="self-start font-semibold text-azul" onClick={() => p.mudar([...p.itens, ""])}>+ {p.chips ? "sinal" : "regra"}</button>
      </div>
    </section>
  );
}
