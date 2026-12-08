import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashSenha(senha: string) {
  const salt = randomBytes(16);
  const h = await scryptAsync(senha, salt, 32, SCRYPT);
  return `scrypt$${salt.toString("base64")}$${h.toString("base64")}`;
}

export async function conferirSenha(senha: string, guardado: string) {
  const [alg, s, h] = guardado.split("$");
  if (alg !== "scrypt" || !s || !h) return false;
  const esperado = Buffer.from(h, "base64");
  const calc = await scryptAsync(senha, Buffer.from(s, "base64"), esperado.length, SCRYPT);
  return timingSafeEqual(calc, esperado);
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const hmac = (secret: string, s: string) => createHmac("sha256", secret).update(s).digest("hex");

export function iguais(a: string, b: string) {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Token aleatório em base32 sem caracteres ambíguos (sem 0/O, 1/I/L). */
const ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function tokenCurto(tamanho = 10) {
  let s = "";
  for (let i = 0; i < tamanho; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return s;
}

export const tokenLongo = () => randomBytes(32).toString("base64url");
