/* Service worker do Receita: só notificações (sem cache offline).
   Registrado com escopo /app (médico) ou /r/<token> (paciente). */

const base = () => self.registration.scope.replace(/\/?$/, "/");

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch { p = { title: "Receita", body: event.data && event.data.text() }; }
  event.waitUntil(
    self.registration.showNotification(p.title || "Receita", {
      body: p.body || "",
      tag: p.tag,
      renotify: !!p.tag,
      requireInteraction: !!(p.actions && p.actions.length),
      icon: "/icone-192.png",
      badge: "/icone-badge.png",
      actions: p.actions || [],
      data: { url: p.url || "", ...(p.data || {}) },
    }),
  );
});

async function chamar(caminho, corpo) {
  const r = await fetch(base() + caminho, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  return r.ok;
}

async function abrir(url) {
  const alvo = new URL(url || "", base()).href;
  const abertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const c of abertas) {
    if (c.url.startsWith(base().replace(/\/$/, "")) && "focus" in c) {
      await c.focus();
      if ("navigate" in c) return c.navigate(alvo);
      return;
    }
  }
  return self.clients.openWindow(alvo);
}

self.addEventListener("notificationclick", (event) => {
  const n = event.notification;
  const d = n.data || {};
  n.close();
  if (event.action === "tomei" && d.horarioId) {
    event.waitUntil(
      chamar("api/marcar", { dia: d.dia, horarioId: d.horarioId, todos: true }).then((ok) => {
        if (!ok) return abrir(d.url);
        return self.registration.showNotification("Marcado ✓", { body: "Bom trabalho.", tag: n.tag, silent: true });
      }),
    );
    return;
  }
  if (event.action === "adiar" && d.horarioId) {
    event.waitUntil(
      chamar("api/adiar", { dia: d.dia, horarioId: d.horarioId }).then((ok) => (ok ? undefined : abrir(d.url))),
    );
    return;
  }
  event.waitUntil(abrir(d.url));
});
