import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { exigirMedico } from "@/server/auth/medico";
import { dataHora } from "@/lib/formato";
import { ApagarModelo } from "./apagar";

export default async function Modelos() {
  const m = await exigirMedico();
  const lista = await db.select().from(t.templates).where(eq(t.templates.doctorId, m.id)).orderBy(desc(t.templates.criadoEm));
  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-[26px] font-extrabold md:text-[30px]">Modelos de protocolo</h1>
      <p className="m-0 text-suave">Depois de enviar um protocolo, toque em “Salvar como modelo” para reaproveitar.</p>
      <ul className="cartao m-0 list-none overflow-hidden p-0">
        {lista.length === 0 && <li className="px-4 py-4 text-mudo">Nenhum modelo ainda.</li>}
        {lista.map((tp) => {
          const remedios = new Set(tp.spec.horarios.flatMap((h) => h.itens.map((i) => i.nome))).size;
          return (
            <li key={tp.id} className="flex flex-wrap items-center gap-3 border-b border-borda px-4 py-3 last:border-b-0">
              <span className="min-w-48 flex-1">
                <b className="block">{tp.nome}</b>
                <span className="text-sm text-mudo">{tp.spec.horarios.length} horários · {remedios} remédios · salvo {dataHora(tp.criadoEm, m.fusoPadrao)}</span>
              </span>
              <Link className="btn-primario" href={`/app/novo?modelo=${tp.id}`}>Usar</Link>
              <ApagarModelo id={tp.id} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
