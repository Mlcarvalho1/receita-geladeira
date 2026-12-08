/** minúsculas, sem acento, espaços simples */
export function normalizar(s: string) {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Sinais de alerta que aparecem no texto do paciente.
 * Simples de propósito: preferimos alertar demais a deixar passar.
 * Para sinais com número ("oxímetro 91% ou menos") procura a palavra principal.
 */
export function encontrarSinais(texto: string, sinais: string[]) {
  const tx = normalizar(texto);
  return sinais.filter((s) => {
    const n = normalizar(s);
    if (tx.includes(n)) return true;
    const chave = n
      .replace(/\d+\s*%?/g, "")
      .replace(/\b(ou|menos|mais|de|do|da|no|na|acima|abaixo)\b/g, "")
      .trim()
      .split(" ")[0];
    return chave.length >= 4 && tx.includes(chave);
  });
}
