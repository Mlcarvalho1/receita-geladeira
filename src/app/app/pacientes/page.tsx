import Link from "next/link";
import { exigirMedico } from "@/server/auth/medico";
import { pacientesDoMedico } from "@/server/consultas";
import { celularBonito, dataHora } from "@/lib/formato";

export default async function Pacientes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const m = await exigirMedico();
  const { q = "" } = await searchParams;
  const todos = await pacientesDoMedico(m.id);
  const busca = q.trim().toLowerCase();
  const lista = busca ? todos.filter((p) => p.nome.toLowerCase().includes(busca) || p.celular.includes(busca.replace(/\D/g, "") || "§")) : todos;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="m-0 text-[26px] font-extrabold md:text-[30px]">Pacientes</h1>
        <Link className="btn-primario" href="/app/novo">Novo protocolo</Link>
      </div>
      <form className="flex gap-2" role="search">
        <input className="campo max-w-md" name="q" defaultValue={q} placeholder="Buscar por nome ou celular" aria-label="Buscar" />
        <button className="btn-secundario">Buscar</button>
      </form>
      <ul className="cartao m-0 list-none overflow-hidden p-0">
        {lista.length === 0 && <li className="px-4 py-4 text-mudo">Nenhum paciente.</li>}
        {lista.map((p) => (
          <li key={p.id} className="border-b border-borda last:border-b-0">
            <Link href={`/app/pacientes/${p.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-texto no-underline hover:bg-cinza hover:text-texto md:px-[18px]">
              <b className="min-w-40 flex-1">{p.nome}</b>
              <span className="text-sm text-mudo">{celularBonito(p.celular)}</span>
              <span className="text-sm text-mudo">{p.protocolos} protocolo{p.protocolos === 1 ? "" : "s"}{p.ultimo ? ` · último ${dataHora(p.ultimo, m.fusoPadrao)}` : ""}</span>
              {p.ativo ? <span className="tag-ok">em tratamento</span> : <span className="tag-neutra">sem protocolo ativo</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
