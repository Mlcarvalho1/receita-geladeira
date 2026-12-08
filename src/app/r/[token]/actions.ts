"use server";

import { refresh } from "next/cache";
import { pacienteAutorizado, verificarDigitos, type ResultadoVerificacao } from "@/server/acesso/paciente";
import { inscreverPush, marcarDose, prn, relatar } from "@/server/acesso/acoes-paciente";
import { ipDoCliente, permitir } from "@/server/limite";

export async function confirmar(token: string, digitos: string): Promise<ResultadoVerificacao | { ok: false; motivo: "limite" }> {
  if (!permitir(`verif:${await ipDoCliente()}`, 20, 15 * 60_000)) return { ok: false, motivo: "limite" };
  const r = await verificarDigitos(token, digitos);
  if (r.ok) refresh();
  return r;
}

export async function alternarDose(token: string, doseId: string, marcado: boolean) {
  const p = await pacienteAutorizado(token);
  if (!p) return null;
  const r = await marcarDose(p, doseId, marcado);
  return r ? { marcadoEm: r.marcadoEm } : null;
}

export async function contarPrn(token: string, itemId: string, mais: boolean) {
  const p = await pacienteAutorizado(token);
  if (!p) return;
  await prn(p, itemId, mais);
  refresh();
}

export async function enviarRelato(token: string, texto: string) {
  const p = await pacienteAutorizado(token);
  if (!p) return null;
  const r = await relatar(p, texto);
  refresh();
  return r;
}

export async function ativarLembretes(token: string, sub: unknown, standalone: boolean) {
  const p = await pacienteAutorizado(token);
  if (!p) return false;
  return inscreverPush(p, sub, standalone);
}
