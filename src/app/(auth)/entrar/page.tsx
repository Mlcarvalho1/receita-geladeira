"use client";

import Link from "next/link";
import { useActionState } from "react";
import { entrar } from "../actions";

export default function Entrar() {
  const [estado, acao, pendente] = useActionState(entrar, undefined);
  return (
    <form action={acao} className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold">Entrar</h1>
      <label>
        <span className="rotulo">E-mail</span>
        <input className="campo" name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        <span className="rotulo">Senha</span>
        <input className="campo" name="senha" type="password" autoComplete="current-password" required />
      </label>
      {estado?.erro && <p role="alert" className="text-sm font-semibold text-vermelho-texto">{estado.erro}</p>}
      <button className="btn-primario" disabled={pendente}>{pendente ? "Entrando…" : "Entrar"}</button>
      <p className="text-sm text-mudo">
        Ainda não tem conta? <Link href="/criar-conta" className="font-semibold">Criar conta</Link>
      </p>
    </form>
  );
}
