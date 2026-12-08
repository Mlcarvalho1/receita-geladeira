import type { Metadata, Viewport } from "next";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const t = token.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return {
    title: "Receita de geladeira",
    manifest: `/r/${t}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: "Receita", statusBarStyle: "default" },
    icons: { apple: "/icone-180.png" },
    referrer: "no-referrer",
  };
}

export const viewport: Viewport = { themeColor: "#006DCC", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto min-h-screen max-w-[520px] bg-fundo text-texto">{children}</div>;
}
