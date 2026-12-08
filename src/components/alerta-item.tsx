"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { lembrarDeNovo, marcarVisto } from "@/app/app/actions";

type Props = {
  id: string;
  tipo: "sintoma" | "atraso" | "nao_abriu" | "bloqueado";
  paciente: string;
  patientId: string;
  protocolId: string;
  celular: string;
  texto: React.ReactNode;
  quando: string;
  dados: Record<string, unknown>;
};

const TAG = {
  sintoma: ["tag-sintoma", "Sintoma"],
  atraso: ["tag-atraso", "Atrasado"],
  nao_abriu: ["tag-neutra", "Não abriu"],
  bloqueado: ["tag-sintoma", "Bloqueado"],
} as const;

export function AlertaItem(p: Props) {
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [cls, rotulo] = TAG[p.tipo];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-borda px-4 py-3.5 last:border-b-0 md:px-[18px]">
      <span className={cls}>{rotulo}</span>
      <p className="m-0 min-w-0 flex-[1_1_280px]">
        <b>{p.paciente}</b> {p.texto} <span className="text-mudo">{p.quando}</span>
        {msg && <span className="mt-1 block text-sm font-semibold text-verde">{msg}</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        {p.tipo === "sintoma" && <a className="btn-primario" href={`tel:${p.celular}`}>Ligar</a>}
        {p.tipo === "atraso" && (
          <button
            type="button"
            className="btn-secundario"
            disabled={pend}
            onClick={() =>
              start(async () => {
                const r = await lembrarDeNovo(p.protocolId, Number(p.dados.dia), String(p.dados.horarioId));
                setMsg(r.jaMarcado ? "Já foi marcado." : r.enviados ? "Lembrete enviado." : "Paciente sem lembretes ativos no celular.");
              })
            }
          >
            Lembrar de novo
          </button>
        )}
        {(p.tipo === "nao_abriu" || p.tipo === "bloqueado") ? (
          <Link className="btn-secundario" href={`/app/pacientes/${p.patientId}#acesso`}>
            {p.tipo === "bloqueado" ? "Liberar" : "Reenviar link"}
          </Link>
        ) : (
          <Link className="btn-secundario" href={`/app/pacientes/${p.patientId}`}>Abrir</Link>
        )}
        <button type="button" className="btn-secundario" disabled={pend} onClick={() => start(() => marcarVisto(p.id))} title="Marcar como visto">
          Visto
        </button>
      </div>
    </div>
  );
}
