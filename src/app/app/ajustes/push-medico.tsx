"use client";

import { useEffect, useState } from "react";
import { inscreverPushMedico } from "@/app/app/actions";
import { ativarPush, estadoPush, type EstadoPush } from "@/lib/push-cliente";

export function PushMedico({ chave }: { chave: string }) {
  const [estado, setEstado] = useState<EstadoPush | "carregando">("carregando");
  useEffect(() => { estadoPush("/app").then(setEstado); }, []);

  if (estado === "carregando") return null;
  if (estado === "ativo") return <p className="m-0 font-semibold text-verde">Avisos ativos neste aparelho.</p>;
  if (estado === "sem-suporte")
    return <p className="m-0 text-suave">Este navegador não recebe avisos. No iPhone, adicione o painel à Tela de Início (Compartilhar → Adicionar à Tela de Início) e abra por lá.</p>;
  if (estado === "negado") return <p className="m-0 text-vermelho-texto">Os avisos foram bloqueados nas configurações do navegador para este site.</p>;
  return (
    <button
      type="button"
      className="btn-primario"
      onClick={async () => {
        const sub = await ativarPush("/app", chave);
        if (sub && (await inscreverPushMedico(sub))) setEstado("ativo");
        else setEstado(await estadoPush("/app"));
      }}
    >
      Ativar avisos
    </button>
  );
}
