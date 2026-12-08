/** Manifest por paciente: o app instalado abre direto no link dele. */
export async function GET(_: Request, ctx: RouteContext<"/r/[token]/manifest.webmanifest">) {
  const { token } = await ctx.params;
  const t = token.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return Response.json(
    {
      name: "Receita de geladeira",
      short_name: "Receita",
      start_url: `/r/${t}`,
      scope: `/r/${t}`,
      id: `/r/${t}`,
      display: "standalone",
      background_color: "#F6F8F9",
      theme_color: "#006DCC",
      lang: "pt-BR",
      icons: [
        { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      ],
    },
    { headers: { "content-type": "application/manifest+json", "cache-control": "no-store" } },
  );
}
