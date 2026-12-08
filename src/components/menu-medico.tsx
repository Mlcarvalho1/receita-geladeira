"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  { href: "/app", rotulo: "Painel", icone: "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10" },
  { href: "/app/pacientes", rotulo: "Pacientes", icone: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" },
  { href: "/app/novo", rotulo: "Novo", icone: "M12 5v14M5 12h14", mobileOnly: true },
  { href: "/app/modelos", rotulo: "Modelos", rotuloLongo: "Modelos de protocolo", icone: "M4 4h16v16H4zM4 9h16M9 9v11" },
  { href: "/app/ajustes", rotulo: "Ajustes", icone: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" },
];

function ativo(path: string, href: string) {
  return href === "/app" ? path === "/app" : path.startsWith(href);
}

export function MenuLateral({ nome, consultorio }: { nome: string; consultorio: string | null }) {
  const path = usePathname();
  return (
    <nav aria-label="Menu principal" className="sticky top-0 hidden h-screen w-58 shrink-0 flex-col gap-1 border-r border-borda bg-white px-4 py-6 md:flex">
      <Link href="/app" className="flex items-center gap-2.5 px-2 pb-5 text-texto no-underline hover:text-texto">
        <svg width="32" height="32" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#006DCC" /><path d="M18 33l9 9 19-20" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span className="text-[19px] font-extrabold">Receita</span>
      </Link>
      {ITENS.filter((i) => !i.mobileOnly).map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={ativo(path, i.href) ? "page" : undefined}
          className={`flex min-h-11 items-center rounded-[10px] px-3 no-underline ${
            ativo(path, i.href) ? "bg-azul-claro font-bold text-azul-texto" : "font-semibold text-suave hover:bg-cinza hover:text-texto"
          }`}
        >
          {i.rotuloLongo ?? i.rotulo}
        </Link>
      ))}
      <div className="mt-auto border-t border-borda px-3 pt-4 text-sm">
        <b className="block">{nome}</b>
        {consultorio && <span className="text-mudo">{consultorio}</span>}
      </div>
    </nav>
  );
}

export function MenuInferior() {
  const path = usePathname();
  return (
    <nav aria-label="Seções" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-borda bg-white px-1 pt-1.5 pb-[max(10px,env(safe-area-inset-bottom))] md:hidden">
      {ITENS.map((i) => {
        const on = ativo(path, i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[12.5px] no-underline ${on ? "font-bold text-azul" : "font-semibold text-suave"}`}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={i.icone} /></svg>
            {i.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
