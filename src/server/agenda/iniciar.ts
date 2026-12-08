import { tick } from "./tick";

const g = globalThis as unknown as { __agendaIniciada?: boolean };

/** Roda o tick a cada minuto, logo depois da virada do minuto. */
export function iniciarAgendador() {
  if (g.__agendaIniciada) return;
  g.__agendaIniciada = true;
  const rodar = async () => {
    try {
      const r = await tick();
      if (Object.values(r).some((n) => n > 0)) console.log("[agenda]", r);
    } catch (e) {
      console.error("[agenda] erro no tick", e);
    }
  };
  setTimeout(() => {
    void rodar();
    setInterval(rodar, 60_000);
  }, 60_000 - (Date.now() % 60_000) + 500);
  console.log("[agenda] agendador iniciado");
}
