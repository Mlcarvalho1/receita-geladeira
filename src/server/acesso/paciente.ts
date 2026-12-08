import "server-only";
import { eq, sql as dsql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, t } from "@/db";
import { env } from "@/server/env";
import { hmac, iguais, sha256 } from "@/server/crypto";
import { criarAlerta } from "@/server/alertas";

export const MAX_TENTATIVAS = 5;
const COOKIE = "rg_pac";

export type ProtocoloAcesso = typeof t.protocols.$inferSelect;

export function hmacCpf4(digitos: string) {
  return hmac(env.cpfHmacSecret, `cpf4:${digitos}`);
}

export async function protocoloPorToken(token: string) {
  if (!/^[A-Z0-9]{6,16}$/i.test(token)) return null;
  const [p] = await db.select().from(t.protocols).where(eq(t.protocols.tokenHash, sha256(token.toUpperCase()))).limit(1);
  return p ?? null;
}

export function linkExpirado(p: ProtocoloAcesso) {
  return p.expiraEm.getTime() < Date.now();
}

/* ---------- cookie assinado: protocolId.versao.expira.assinatura ---------- */

function assinar(corpo: string) {
  return hmac(env.patientCookieSecret, `pac:${corpo}`);
}

function caminho(token: string) {
  return `/r/${token.toUpperCase()}`;
}

export async function gravarCookiePaciente(token: string, p: ProtocoloAcesso) {
  const corpo = `${p.id}.${p.acessoVersao}.${p.expiraEm.getTime()}`;
  (await cookies()).set(COOKIE, `${corpo}.${assinar(corpo)}`, {
    httpOnly: true,
    secure: env.secureCookies,
    sameSite: "lax",
    path: caminho(token),
    expires: p.expiraEm,
  });
}

/** Protocolo liberado para quem tem o cookie, ou null (precisa confirmar os 4 dígitos). */
export async function pacienteAutorizado(token: string) {
  const p = await protocoloPorToken(token);
  if (!p || linkExpirado(p) || p.bloqueadoEm) return null;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return null;
  const partes = v.split(".");
  if (partes.length !== 4) return null;
  const [id, versao, expira, sig] = partes;
  const corpo = `${id}.${versao}.${expira}`;
  if (!iguais(sig, assinar(corpo))) return null;
  if (id !== p.id || Number(versao) !== p.acessoVersao || Number(expira) < Date.now()) return null;
  return p;
}

/* ---------- confirmação dos 4 dígitos ---------- */

export type ResultadoVerificacao =
  | { ok: true }
  | { ok: false; motivo: "invalido" | "expirado" | "bloqueado" | "errado"; restantes?: number };

export async function verificarDigitos(token: string, digitos: string): Promise<ResultadoVerificacao> {
  const p = await protocoloPorToken(token);
  if (!p) return { ok: false, motivo: "invalido" };
  if (linkExpirado(p)) return { ok: false, motivo: "expirado" };
  if (p.bloqueadoEm) return { ok: false, motivo: "bloqueado" };
  if (!/^\d{4}$/.test(digitos)) return { ok: false, motivo: "errado", restantes: MAX_TENTATIVAS - p.tentativasErradas };

  const [pac] = await db.select().from(t.patients).where(eq(t.patients.id, p.patientId)).limit(1);
  const certo =
    p.verificacao === "cpf"
      ? !!pac.cpfUltimos4Hmac && iguais(hmacCpf4(digitos), pac.cpfUltimos4Hmac)
      : pac.celular.replace(/\D/g, "").endsWith(digitos);

  if (certo) {
    await db
      .update(t.protocols)
      .set({ tentativasErradas: 0, ...(p.status === "enviado" ? { status: "ativo" as const } : {}) })
      .where(eq(t.protocols.id, p.id));
    await db.insert(t.accessEvents).values({ protocolId: p.id, tipo: "confirmou" });
    await gravarCookiePaciente(token, p);
    return { ok: true };
  }

  // Incremento atômico: duas tentativas ao mesmo tempo não escapam do limite.
  const [upd] = await db
    .update(t.protocols)
    .set({
      tentativasErradas: dsql`${t.protocols.tentativasErradas} + 1`,
      bloqueadoEm: dsql`case when ${t.protocols.tentativasErradas} + 1 >= ${MAX_TENTATIVAS} then now() else null end`,
    })
    .where(eq(t.protocols.id, p.id))
    .returning({ tentativas: t.protocols.tentativasErradas, bloqueadoEm: t.protocols.bloqueadoEm });

  await db.insert(t.accessEvents).values({ protocolId: p.id, tipo: "errou" });
  if (upd.bloqueadoEm) {
    await db.insert(t.accessEvents).values({ protocolId: p.id, tipo: "bloqueou" });
    await criarAlerta(p, "bloqueado", {});
    return { ok: false, motivo: "bloqueado" };
  }
  return { ok: false, motivo: "errado", restantes: MAX_TENTATIVAS - upd.tentativas };
}
