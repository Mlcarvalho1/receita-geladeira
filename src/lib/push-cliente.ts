"use client";

export type EstadoPush = "ativo" | "inativo" | "negado" | "sem-suporte";

export function suportaPush() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function instalado() {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true)
  );
}

export function ehIOS() {
  return typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent);
}

export async function registrar(escopo: string) {
  return navigator.serviceWorker.register("/sw.js", { scope: escopo });
}

export async function estadoPush(escopo: string): Promise<EstadoPush> {
  if (!suportaPush()) return "sem-suporte";
  if (Notification.permission === "denied") return "negado";
  const reg = await navigator.serviceWorker.getRegistration(escopo);
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "ativo" : "inativo";
}

function chaveParaBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function ativo(reg: ServiceWorkerRegistration) {
  if (reg.active) return Promise.resolve();
  const sw = reg.installing ?? reg.waiting;
  return new Promise<void>((ok) => {
    if (!sw) return ok();
    sw.addEventListener("statechange", () => sw.state === "activated" && ok());
  });
}

/** Pede permissão e devolve a inscrição em JSON (para mandar ao servidor), ou null. */
export async function ativarPush(escopo: string, chavePublica: string) {
  if (!suportaPush() || !chavePublica) return null;
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return null;
  const reg = await registrar(escopo);
  await ativo(reg);
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(chavePublica) }));
  return sub.toJSON();
}
