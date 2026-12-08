"use server";

import { eq, sql as dsql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, t } from "@/db";
import { criarSessao, encerrarSessao } from "@/server/auth/medico";
import { conferirSenha, hashSenha, iguais } from "@/server/crypto";
import { env } from "@/server/env";
import { ipDoCliente, permitir } from "@/server/limite";
import { normalizarCelular } from "@/lib/formato";

export type Estado = { erro?: string } | undefined;

export async function entrar(_: Estado, fd: FormData): Promise<Estado> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const senha = String(fd.get("senha") ?? "");
  if (!permitir(`login:${await ipDoCliente()}`, 10, 15 * 60_000))
    return { erro: "Muitas tentativas. Espere alguns minutos." };

  const [m] = await db.select().from(t.doctors).where(eq(dsql`lower(${t.doctors.email})`, email)).limit(1);
  if (!m || !(await conferirSenha(senha, m.senhaHash))) return { erro: "E-mail ou senha incorretos." };
  await criarSessao(m.id);
  redirect("/app");
}

const cadastro = z.object({
  nome: z.string().trim().min(3, "Informe o nome completo."),
  nomeExibicao: z.string().trim().min(3, "Informe como o paciente vê o seu nome."),
  consultorio: z.string().trim().max(80).optional(),
  telefone: z.string().trim().max(30).optional(),
  email: z.email("E-mail inválido.").transform((e) => e.toLowerCase()),
  senha: z.string().min(10, "A senha precisa ter pelo menos 10 caracteres."),
  codigo: z.string().trim(),
});

export async function criarConta(_: Estado, fd: FormData): Promise<Estado> {
  if (!permitir(`cadastro:${await ipDoCliente()}`, 5, 60 * 60_000))
    return { erro: "Muitas tentativas. Espere um pouco." };
  const r = cadastro.safeParse(Object.fromEntries(fd));
  if (!r.success) return { erro: r.error.issues[0].message };
  const d = r.data;
  if (!env.signupCode || !iguais(d.codigo, env.signupCode))
    return { erro: "Código de convite inválido." };

  const telefone = d.telefone ? normalizarCelular(d.telefone) : null;
  if (d.telefone && !telefone) return { erro: "Telefone inválido. Use DDD + número." };

  const [existe] = await db.select({ id: t.doctors.id }).from(t.doctors).where(eq(dsql`lower(${t.doctors.email})`, d.email));
  if (existe) return { erro: "Já existe uma conta com este e-mail." };

  const [m] = await db
    .insert(t.doctors)
    .values({
      nome: d.nome,
      nomeExibicao: d.nomeExibicao,
      consultorio: d.consultorio || null,
      telefone,
      email: d.email,
      senhaHash: await hashSenha(d.senha),
    })
    .returning();
  await criarSessao(m.id);
  redirect("/app");
}

export async function sair() {
  await encerrarSessao();
  redirect("/entrar");
}
