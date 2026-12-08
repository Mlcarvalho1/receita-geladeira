"use client";

import { useState, useTransition } from "react";
import { acaoDefinirDuracao, acaoEncerrar, acaoLiberar, acaoNovoLink, marcarVisto } from "@/app/app/actions";

export function Duracao(p: { protocolId: string; min: number; max: number; final: number | null; diaAtual: number; encerrado: boolean }) {
  const [pend, start] = useTransition();
  const opcoes = Array.from({ length: p.max - p.min + 1 }, (_, i) => p.min + i);
  return (
    <div>
      <p className="m-0 font-semibold">
        {p.final ? `${p.final} dias` : `Ainda não definida (até ${p.max} dias)`}
      </p>
      {!p.encerrado && p.min !== p.max && (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Definir duração">
          {opcoes.map((d) => (
            <button
              key={d}
              type="button"
              disabled={pend || d < p.diaAtual}
              aria-pressed={p.final === d}
              onClick={() => start(() => acaoDefinirDuracao(p.protocolId, d))}
              className={`btn min-h-10 px-3 ${p.final === d ? "bg-azul text-white" : "border-[1.5px] border-borda-forte bg-white text-texto hover:bg-cinza"}`}
            >
              {d} dias
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Encerrar({ protocolId }: { protocolId: string }) {
  const [pend, start] = useTransition();
  const [confirmar, setConfirmar] = useState(false);
  if (!confirmar)
    return <button type="button" className="btn-perigo" onClick={() => setConfirmar(true)}>Encerrar protocolo</button>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm">As doses futuras somem e o link para de abrir em 2 dias.</span>
      <button type="button" className="btn-perigo" disabled={pend} onClick={() => start(() => acaoEncerrar(protocolId))}>Confirmar</button>
      <button type="button" className="btn-secundario" onClick={() => setConfirmar(false)}>Cancelar</button>
    </div>
  );
}

export function Acesso({ protocolId, bloqueado }: { protocolId: string; bloqueado: boolean }) {
  const [pend, start] = useTransition();
  const [novo, setNovo] = useState<{ link: string; whatsapp: string } | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {bloqueado && (
          <button type="button" className="btn-primario" disabled={pend} onClick={() => start(() => acaoLiberar(protocolId))}>
            Liberar o link
          </button>
        )}
        {!confirmar && !novo && (
          <button type="button" className="btn-secundario" onClick={() => setConfirmar(true)}>Gerar link novo</button>
        )}
      </div>
      {confirmar && !novo && (
        <div className="rounded-[10px] border border-laranja-borda bg-laranja-claro p-3 text-sm text-laranja-texto">
          O link atual deixa de abrir, e o paciente vai precisar confirmar os 4 dígitos e ativar os lembretes de novo.
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn-primario"
              disabled={pend}
              onClick={() =>
                start(async () => {
                  const r = await acaoNovoLink(protocolId);
                  if (r) setNovo(r);
                  setConfirmar(false);
                })
              }
            >
              Gerar e enviar
            </button>
            <button type="button" className="btn-secundario" onClick={() => setConfirmar(false)}>Cancelar</button>
          </div>
        </div>
      )}
      {novo && (
        <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-azul-borda bg-azul-claro p-3">
          <code className="text-sm break-all">{novo.link}</code>
          <a className="btn-primario" href={novo.whatsapp} target="_blank" rel="noreferrer">Enviar no WhatsApp</a>
          <button type="button" className="btn-secundario" onClick={() => navigator.clipboard.writeText(novo.link)}>Copiar link</button>
        </div>
      )}
    </div>
  );
}

export function Visto({ alertId }: { alertId: string }) {
  const [pend, start] = useTransition();
  return (
    <button type="button" className="btn-secundario" disabled={pend} onClick={() => start(() => marcarVisto(alertId))}>
      Marcar como visto
    </button>
  );
}
