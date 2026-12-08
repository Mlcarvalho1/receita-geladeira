"use client";

import Link from "next/link";
import { useActionState } from "react";
import { criarConta } from "../actions";

export default function CriarConta() {
  const [estado, acao, pendente] = useActionState(criarConta, undefined);
  return (
    <form action={acao} className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold">Criar conta de médico</h1>
      <label>
        <span className="rotulo">Nome completo</span>
        <input className="campo" name="nome" autoComplete="name" required placeholder="Gustavo Carvalho" />
      </label>
      <label>
        <span className="rotulo">Como o paciente vê o seu nome</span>
        <input className="campo" name="nomeExibicao" required placeholder="Dr. Gustavo Carvalho" />
      </label>
      <label>
        <span className="rotulo">Consultório (opcional)</span>
        <input className="campo" name="consultorio" placeholder="Consultório Amigo One" />
      </label>
      <label>
        <span className="rotulo">Telefone para o paciente ligar (opcional)</span>
        <input className="campo" name="telefone" type="tel" placeholder="(81) 9 9999-0000" />
      </label>
      <label>
        <span className="rotulo">E-mail</span>
        <input className="campo" name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        <span className="rotulo">Senha (mínimo 10 caracteres)</span>
        <input className="campo" name="senha" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <label>
        <span className="rotulo">Código de convite</span>
        <input className="campo" name="codigo" required />
      </label>
      {estado?.erro && <p role="alert" className="text-sm font-semibold text-vermelho-texto">{estado.erro}</p>}
      <button className="btn-primario" disabled={pendente}>{pendente ? "Criando…" : "Criar conta"}</button>
      <p className="text-sm text-mudo">
        Já tem conta? <Link href="/entrar" className="font-semibold">Entrar</Link>
      </p>
    </form>
  );
}
