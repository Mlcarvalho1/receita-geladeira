import { z } from "zod";
import { pacienteAutorizado } from "@/server/acesso/paciente";
import { adiar } from "@/server/acesso/acoes-paciente";

const corpo = z.object({ dia: z.number().int(), horarioId: z.string().max(40) });

/** Chamado pelo service worker no botão "Daqui a 15 min". */
export async function POST(req: Request, ctx: RouteContext<"/r/[token]/api/adiar">) {
  const { token } = await ctx.params;
  const p = await pacienteAutorizado(token);
  if (!p) return new Response(null, { status: 401 });
  const r = corpo.safeParse(await req.json().catch(() => null));
  if (!r.success) return new Response(null, { status: 400 });
  await adiar(p, r.data.dia, r.data.horarioId);
  return Response.json({ ok: true });
}
