import type { Celula } from "@/lib/grade";

const BASE = "flex min-h-[30px] items-center justify-center rounded-[7px] text-[11.5px] font-bold";

function Cel({ c }: { c: Celula }) {
  switch (c.tipo) {
    case "ok":
      return <div className={`${BASE} bg-verde text-white`} title="tudo marcado">✓</div>;
    case "parcial":
      return <div className={`${BASE} border border-laranja-borda bg-laranja-claro text-laranja-texto`} title="parte marcada">{c.texto}</div>;
    case "perdido":
      return <div className={`${BASE} border border-vermelho-borda bg-vermelho-claro text-vermelho-texto`} title="nada marcado">✗</div>;
    case "futuro":
      return <div className={`${BASE} border border-borda bg-white`} />;
    case "na":
      return <div className={`${BASE} border border-dashed border-borda-forte`} />;
  }
}

export function Semana({ linhas, dias, diaAtual }: { linhas: { rotulo: string; celulas: Celula[] }[]; dias: number; diaAtual: number }) {
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[360px] gap-1" style={{ gridTemplateColumns: `64px repeat(${dias}, minmax(30px, 1fr))` }}>
        <div />
        {Array.from({ length: dias }, (_, i) => (
          <div key={i} className={`text-center text-xs font-bold ${i + 1 === diaAtual ? "text-azul" : "text-mudo"}`}>{i + 1}º</div>
        ))}
        {linhas.map((l) => (
          <div key={l.rotulo} className="contents">
            <div className="py-1.5 text-[13px] font-bold text-texto-2">{l.rotulo}</div>
            {l.celulas.map((c, i) => <Cel key={i} c={c} />)}
          </div>
        ))}
      </div>
      <p className="mt-3 mb-0 text-[13px] text-mudo">Verde: tudo marcado. Laranja: parte. Vermelho: nada marcado. Tracejado: antes do início ou sem remédio.</p>
    </div>
  );
}
