import "server-only";
import { and, eq, gt, sql as dsql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, t } from "@/db";
import { env } from "@/server/env";
import { sha256, tokenLongo } from "@/server/crypto";

const COOKIE = "rg_sess";
const DIAS = 30;

export async function criarSessao(doctorId: string) {
  const token = tokenLongo();
  const expiraEm = new Date(Date.now() + DIAS * 86400_000);
  await db.insert(t.sessions).values({ id: sha256(token), doctorId, expiraEm });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: env.secureCookies,
    sameSite: "lax",
    path: "/",
    expires: expiraEm,
  });
}

export async function encerrarSessao() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(t.sessions).where(eq(t.sessions.id, sha256(token)));
  jar.delete(COOKIE);
}

/** Médico logado, ou null. Uma consulta por requisição. */
export const medicoAtual = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ doctor: t.doctors })
    .from(t.sessions)
    .innerJoin(t.doctors, eq(t.doctors.id, t.sessions.doctorId))
    .where(and(eq(t.sessions.id, sha256(token)), gt(t.sessions.expiraEm, dsql`now()`)))
    .limit(1);
  return row?.doctor ?? null;
});

export async function exigirMedico() {
  const m = await medicoAtual();
  if (!m) redirect("/entrar");
  return m;
}
