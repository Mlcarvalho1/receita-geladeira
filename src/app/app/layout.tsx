import type { Metadata } from "next";
import { MenuInferior, MenuLateral } from "@/components/menu-medico";
import { exigirMedico } from "@/server/auth/medico";

export const metadata: Metadata = { title: "Receita · Painel", manifest: "/app/manifest.webmanifest" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const m = await exigirMedico();
  return (
    <div className="flex min-h-screen">
      <MenuLateral nome={m.nomeExibicao} consultorio={m.consultorio} />
      <main className="min-w-0 flex-1 px-4 pt-5 pb-28 md:px-10 md:pt-8 md:pb-12">{children}</main>
      <MenuInferior />
    </div>
  );
}
