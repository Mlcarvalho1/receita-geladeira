import "server-only";
import { headers } from "next/headers";

/** Limite simples em memória (uma réplica). Janela deslizante por chave. */
const baldes = new Map<string, number[]>();

export function permitir(chave: string, max: number, janelaMs: number) {
  const agora = Date.now();
  const xs = (baldes.get(chave) ?? []).filter((t) => agora - t < janelaMs);
  if (xs.length >= max) {
    baldes.set(chave, xs);
    return false;
  }
  xs.push(agora);
  baldes.set(chave, xs);
  if (baldes.size > 10_000) for (const [k, v] of baldes) if (!v.some((t) => agora - t < janelaMs)) baldes.delete(k);
  return true;
}

export async function ipDoCliente() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}
