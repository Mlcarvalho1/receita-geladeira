import { TZDate } from "@date-fns/tz";
import { format, formatDistanceStrict } from "date-fns";
import { ptBR } from "date-fns/locale";

export const FUSOS = [
  ["America/Sao_Paulo", "Brasília (SP, RJ, MG, Sul, GO, DF)"],
  ["America/Recife", "Nordeste (PE, PB, RN, CE, AL, SE, PI, MA)"],
  ["America/Bahia", "Bahia"],
  ["America/Belem", "Pará e Amapá"],
  ["America/Araguaina", "Tocantins"],
  ["America/Manaus", "Amazonas (maior parte), RR"],
  ["America/Cuiaba", "Mato Grosso"],
  ["America/Campo_Grande", "Mato Grosso do Sul"],
  ["America/Porto_Velho", "Rondônia"],
  ["America/Rio_Branco", "Acre"],
  ["America/Noronha", "Fernando de Noronha"],
] as const;

const z = (d: Date, fuso: string) => new TZDate(d, fuso);

/** "terça, 08 de dezembro" */
export const dataLonga = (d: Date, fuso: string) => format(z(d, fuso), "EEEE, dd 'de' MMMM", { locale: ptBR });
/** "ter 08/12" */
export const dataCurta = (d: Date, fuso: string) => format(z(d, fuso), "EEE dd/MM", { locale: ptBR }).replace(".", "");
/** "terça 08/12" */
export const diaSemanaData = (d: Date, fuso: string) =>
  format(z(d, fuso), "EEEE dd/MM", { locale: ptBR }).replace("-feira", "");
export const hora = (d: Date, fuso: string) => format(z(d, fuso), "HH:mm");
export const dataHora = (d: Date, fuso: string) => format(z(d, fuso), "dd/MM HH:mm");

export function saudacao(d: Date, fuso: string) {
  const h = z(d, fuso).getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/** "há 25 min" */
export function ha(d: Date, agora = new Date()) {
  const s = (agora.getTime() - d.getTime()) / 1000;
  if (s < 60) return "agora";
  return "há " + formatDistanceStrict(d, agora, { locale: ptBR }).replace(" minutos", " min").replace(" minuto", " min");
}

export const ordinal = (n: number) => `${n}º`;

/** "+5581999990000" → "(81) 9 9999-0000" */
export function celularBonito(e164: string) {
  const d = e164.replace(/\D/g, "").replace(/^55/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d[2]} ${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return e164;
}

/** "(81) 9 ••••-4417" */
export function celularMascarado(e164: string) {
  const d = e164.replace(/\D/g, "").replace(/^55/, "");
  return `(${d.slice(0, 2)}) ${d.length === 11 ? d[2] + " " : ""}••••-${d.slice(-4)}`;
}

/** Aceita "(81) 99999-0000", "81999990000", "+55 81 ..." → "+5581999990000" ou null */
export function normalizarCelular(s: string) {
  let d = s.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  if (!/^55\d{10,11}$/.test(d)) return null;
  return "+" + d;
}

export const telLink = (e164: string) => `tel:${e164}`;
