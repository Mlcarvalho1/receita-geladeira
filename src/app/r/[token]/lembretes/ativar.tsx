"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ativarPush, ehIOS, estadoPush, instalado, suportaPush } from "@/lib/push-cliente";
import { ativarLembretes } from "../actions";

type Estado = "carregando" | "instalar-ios" | "pode" | "ativo" | "negado" | "sem-suporte" | "erro";

export function AtivarLembretes({ token, vapid, exemplo }: { token: string; vapid: string; exemplo: { hora: string; quando: string; remedios: string } | null }) {
  const router = useRouter();
  const escopo = `/r/${token}`;
  const [estado, setEstado] = useState<Estado>("carregando");
  const [pend, setPend] = useState(false);

  useEffect(() => {
    (async () => {
      // No iPhone o aviso só funciona com o app na Tela de Início.
      if (ehIOS() && !instalado()) return setEstado("instalar-ios");
      if (!suportaPush()) return setEstado("sem-suporte");
      const e = await estadoPush(escopo);
      setEstado(e === "ativo" ? "ativo" : e === "negado" ? "negado" : "pode");
    })();
  }, [escopo]);

  async function ativar() {
    setPend(true);
    try {
      const sub = await ativarPush(escopo, vapid);
      if (!sub) return setEstado(Notification.permission === "denied" ? "negado" : "pode");
      const ok = await ativarLembretes(token, sub, instalado());
      setEstado(ok ? "ativo" : "erro");
    } catch {
      setEstado("erro");
    } finally {
      setPend(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex items-center gap-3 bg-azul px-4 pt-[max(18px,env(safe-area-inset-top))] pb-4 text-white">
        <Link href={escopo} className="font-semibold text-white hover:text-white">← Hoje</Link>
      </div>
      <div className="flex flex-1 flex-col gap-4 px-5 pt-6 pb-8">
        <h1 className="m-0 text-[26px] leading-tight font-extrabold">Quer ser lembrado na hora de cada remédio?</h1>

        {exemplo && (
          <div>
            <p className="mt-0 mb-2 text-sm font-semibold text-mudo">Assim chega no seu celular</p>
            <div className="rounded-2xl border border-borda bg-white p-3.5 shadow-sm">
              <p className="m-0 text-xs text-mudo">Receita · agora</p>
              <p className="mt-1 mb-0 font-bold">{exemplo.hora} · {exemplo.quando}</p>
              <p className="m-0 text-[15px]">{exemplo.remedios}</p>
              <div className="mt-2.5 flex gap-2 text-sm font-semibold text-azul"><span className="flex-1 rounded-lg bg-cinza py-2 text-center">Tomei</span><span className="flex-1 rounded-lg bg-cinza py-2 text-center">Daqui a 15 min</span></div>
            </div>
          </div>
        )}

        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          <li className="rounded-xl border border-borda bg-white p-3"><b>Aviso no celular</b><br /><span className="text-suave">Na hora de cada horário.</span></li>
          <li className="rounded-xl border border-borda bg-white p-3"><b>Lembrete de novo</b><br /><span className="text-suave">Se não marcar em 1 hora.</span></li>
        </ul>

        {estado === "instalar-ios" && (
          <div className="rounded-xl border border-azul-borda bg-azul-claro p-3.5 text-azul-texto">
            <b>No iPhone:</b> toque em <b>Compartilhar</b> (o quadrado com a seta, embaixo) e depois em <b>“Adicionar à Tela de Início”</b>. Abra o Receita pelo ícone novo e toque em Ativar lembretes. Os avisos só chegam com o app lá.
            <p className="mt-2 mb-0 text-sm">Ao abrir pelo ícone, ele vai pedir os 4 dígitos mais uma vez.</p>
          </div>
        )}
        {estado === "ativo" && <p className="m-0 rounded-xl border border-verde-claro bg-verde-claro p-3.5 font-semibold text-verde-texto">Lembretes ativos neste celular.</p>}
        {estado === "negado" && <p className="m-0 rounded-xl border border-vermelho-borda bg-vermelho-claro p-3.5 text-vermelho-texto">Os avisos estão bloqueados. Libere as notificações deste site nas configurações do celular e tente de novo.</p>}
        {estado === "sem-suporte" && <p className="m-0 text-suave">Este navegador não recebe avisos. Tente abrir o link no Chrome (Android) ou no Safari (iPhone).</p>}
        {estado === "erro" && <p className="m-0 text-vermelho-texto">Não deu certo. Tente de novo.</p>}

        <div className="mt-auto flex flex-col gap-2">
          {(estado === "pode" || estado === "erro") && (
            <button type="button" className="flex min-h-14 items-center justify-center rounded-[14px] bg-azul text-[17px] font-bold text-white disabled:opacity-60" disabled={pend} onClick={ativar}>
              {pend ? "Ativando…" : "Ativar lembretes"}
            </button>
          )}
          <button type="button" className="min-h-12 font-semibold text-suave" onClick={() => router.push(escopo)}>
            {estado === "ativo" ? "Voltar para hoje" : "Agora não"}
          </button>
        </div>
      </div>
    </div>
  );
}
