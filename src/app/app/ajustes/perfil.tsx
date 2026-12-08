"use client";

import { useActionState } from "react";
import { salvarPerfil } from "@/app/app/actions";
import { FUSOS } from "@/lib/formato";

export function Perfil({ inicial }: { inicial: { nomeExibicao: string; consultorio: string; telefone: string; fusoPadrao: string } }) {
  const [estado, acao, pend] = useActionState(salvarPerfil, undefined);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <label><span className="rotulo">Como o paciente vê o seu nome</span><input className="campo" name="nomeExibicao" defaultValue={inicial.nomeExibicao} required /></label>
      <label><span className="rotulo">Consultório</span><input className="campo" name="consultorio" defaultValue={inicial.consultorio} /></label>
      <label><span className="rotulo">Telefone para o paciente ligar</span><input className="campo" name="telefone" type="tel" defaultValue={inicial.telefone} /></label>
      <label>
        <span className="rotulo">Fuso padrão</span>
        <select className="campo" name="fusoPadrao" defaultValue={inicial.fusoPadrao}>
          {FUSOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
      </label>
      {estado && "erro" in estado && <p role="alert" className="m-0 font-semibold text-vermelho-texto">{estado.erro}</p>}
      {estado && "ok" in estado && <p className="m-0 font-semibold text-verde">Salvo.</p>}
      <button className="btn-primario self-start" disabled={pend}>Salvar</button>
    </form>
  );
}
