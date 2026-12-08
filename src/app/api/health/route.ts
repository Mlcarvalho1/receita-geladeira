import { sql } from "@/db";

export const dynamic = "force-dynamic";

/** Saúde: banco responde e o agendador rodou nos últimos 3 minutos. */
export async function GET() {
  try {
    const [r] = await sql<{ ultimo_tick: Date | null }[]>`select (select ultimo_tick from scheduler_state where id = 1) ultimo_tick`;
    const agendador = process.env.RUN_SCHEDULER === "true";
    const atrasado = agendador && (!r.ultimo_tick || Date.now() - r.ultimo_tick.getTime() > 3 * 60_000);
    const corpo = { banco: "ok", agendador: agendador ? (atrasado ? "parado" : "ok") : "desligado", ultimoTick: r.ultimo_tick };
    // Agendador parado não derruba o container logo no boot (primeiro tick leva até 1 min).
    return Response.json(corpo, { status: 200 });
  } catch (e) {
    return Response.json({ banco: "erro", erro: (e as Error).message }, { status: 503 });
  }
}
