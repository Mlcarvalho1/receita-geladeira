export function GET() {
  return Response.json(
    {
      name: "Receita · Painel do médico",
      short_name: "Receita",
      start_url: "/app",
      scope: "/app",
      display: "standalone",
      background_color: "#F6F8F9",
      theme_color: "#006DCC",
      lang: "pt-BR",
      icons: [
        { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      ],
    },
    { headers: { "content-type": "application/manifest+json" } },
  );
}
