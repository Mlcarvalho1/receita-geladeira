import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { eq, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { env } from "@/server/env";

export type PushPayload = {
  title: string;
  body: string;
  /** Para onde o toque leva. */
  url: string;
  /** Notificações com a mesma tag se substituem. */
  tag?: string;
  /** Ações (só Android mostra). */
  actions?: { action: string; title: string }[];
  /** Dados para as ações do service worker. */
  data?: Record<string, unknown>;
};

let configurado = false;
function configurar() {
  if (configurado) return true;
  if (!env.vapidPublic || !env.vapidPrivate) return false;
  setVapidDetails(env.vapidSubject, env.vapidPublic, env.vapidPrivate);
  configurado = true;
  return true;
}

type Sub = typeof t.pushSubscriptions.$inferSelect;

async function enviar(subs: Sub[], payload: PushPayload) {
  if (!subs.length || !configurar()) return 0;
  const mortas: string[] = [];
  let ok = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60, urgency: "high" },
        );
        ok++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) mortas.push(s.id);
        else console.error("[push] falhou", code, (e as Error).message);
      }
    }),
  );
  if (mortas.length) await db.delete(t.pushSubscriptions).where(inArray(t.pushSubscriptions.id, mortas));
  return ok;
}

export async function pushParaProtocolo(protocolId: string, payload: PushPayload) {
  const subs = await db.select().from(t.pushSubscriptions).where(eq(t.pushSubscriptions.protocolId, protocolId));
  return enviar(subs, payload);
}

export async function pushParaMedico(doctorId: string, payload: PushPayload) {
  const subs = await db.select().from(t.pushSubscriptions).where(eq(t.pushSubscriptions.doctorId, doctorId));
  return enviar(subs, payload);
}
