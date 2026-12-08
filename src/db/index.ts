import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const g = globalThis as unknown as { __sqlOrm?: postgres.Sql; __sqlCru?: postgres.Sql };

/*
 * Dois clientes: o adaptador do Drizzle desliga a conversão de datas do cliente que recebe
 * (ele mesmo converte). O SQL cru usa um cliente próprio, com Date ↔ timestamptz normal.
 */
const orm = g.__sqlOrm ?? postgres(process.env.DATABASE_URL!, { max: 8 });
export const sql = g.__sqlCru ?? postgres(process.env.DATABASE_URL!, { max: 4 });
if (process.env.NODE_ENV !== "production") {
  g.__sqlOrm = orm;
  g.__sqlCru = sql;
}

export const db = drizzle(orm, { schema });
export type DB = typeof db;
export * as t from "./schema";

export async function fecharBanco() {
  await Promise.all([orm.end(), sql.end()]);
}
