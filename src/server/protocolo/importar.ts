import { protocoloSchema, type Protocolo } from "./schema";

export type ResultadoImport =
  | { ok: true; protocolo: Protocolo }
  | { ok: false; erros: string[] };

/**
 * Lê o que o médico colou ou enviou:
 *  - o JSON puro;
 *  - a resposta do Claude com o JSON dentro de ```json … ```;
 *  - o .html da receita com <script type="application/json" id="receita">.
 * Nunca executa nada do HTML: só extrai esse bloco de texto.
 */
export function importarTexto(entrada: string): ResultadoImport {
  const texto = extrairJson(entrada);
  if (!texto) return { ok: false, erros: ["Não encontrei um JSON da receita no texto."] };

  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch (e) {
    return { ok: false, erros: [`O JSON está com erro de formato: ${(e as Error).message}`] };
  }

  const r = protocoloSchema.safeParse(bruto);
  if (!r.success) {
    return {
      ok: false,
      erros: r.error.issues.map((i) => (i.path.length ? `${caminho(i.path)}: ${i.message}` : i.message)),
    };
  }
  return { ok: true, protocolo: r.data };
}

function extrairJson(entrada: string): string | null {
  const s = entrada.replace(/^﻿/, "").trim();
  if (!s) return null;

  const script = s.match(/<script[^>]*id=["']receita["'][^>]*>([\s\S]*?)<\/script>/i)
    ?? s.match(/<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/i);
  if (script) return script[1].trim();

  const cerca = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (cerca) return cerca[1].trim();

  const ini = s.indexOf("{");
  const fim = s.lastIndexOf("}");
  if (ini >= 0 && fim > ini) return s.slice(ini, fim + 1);
  return null;
}

function caminho(path: PropertyKey[]) {
  return path
    .map((p) => (typeof p === "number" ? `[${p + 1}]` : `.${String(p)}`))
    .join("")
    .replace(/^\./, "");
}
