"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/logo";
import { confirmar } from "./actions";

type Props = {
  token: string;
  medico: string;
  consultorio: string | null;
  telefone: string | null;
  verificacao: "cpf" | "celular";
};

export function Confirmar({ token, medico, consultorio, telefone, verificacao }: Props) {
  const [d, setD] = useState(["", "", "", ""]);
  const [erro, setErro] = useState<string | null>(null);
  const [pend, start] = useTransition();
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const router = useRouter();
  const doc = verificacao === "cpf" ? "CPF" : "celular";

  function set(i: number, v: string) {
    const so = v.replace(/\D/g, "");
    if (so.length > 1) {
      // colou vários dígitos
      const n = [...d];
      for (let k = 0; k < 4 - i && k < so.length; k++) n[i + k] = so[k];
      setD(n);
      refs.current[Math.min(3, i + so.length)]?.focus();
      return;
    }
    const n = [...d];
    n[i] = so;
    setD(n);
    if (so && i < 3) refs.current[i + 1]?.focus();
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const v = d.join("");
    if (v.length !== 4) return setErro("Digite os 4 números.");
    start(async () => {
      const r = await confirmar(token, v);
      if (r.ok) return router.refresh();
      setD(["", "", "", ""]);
      refs.current[0]?.focus();
      setErro(
        r.motivo === "bloqueado" ? `Link bloqueado. Fale com o ${medico} para liberar.`
        : r.motivo === "limite" ? "Muitas tentativas. Espere alguns minutos."
        : r.motivo === "expirado" ? "Este protocolo já terminou."
        : r.motivo === "invalido" ? "Link inválido."
        : `Não confere. ${"restantes" in r && r.restantes !== undefined ? `Restam ${r.restantes} tentativa${r.restantes === 1 ? "" : "s"}.` : ""}`,
      );
      if (r.motivo === "bloqueado") router.refresh();
    });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex flex-col gap-3.5 bg-azul px-6 pt-10 pb-7 text-white">
        <Logo size={44} invertido />
        <p className="m-0 text-xl leading-snug font-bold">O {medico} te enviou o seu protocolo</p>
        {consultorio && <span className="text-sm">{consultorio}</span>}
      </div>
      <form onSubmit={enviar} className="flex flex-1 flex-col gap-2.5 px-6 pt-7 pb-6">
        <h1 className="m-0 text-[26px] leading-tight font-extrabold">Confirme que é você</h1>
        <p className="m-0 text-suave">Digite os 4 últimos dígitos do seu {doc}.</p>
        <div role="group" aria-label={`4 últimos dígitos do ${doc}`} className="mt-3.5 flex gap-3">
          {d.map((v, i) => (
            <input
              key={i}
              ref={(el) => { refs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={i === 0 ? 4 : 1}
              aria-label={`${i + 1}º dígito`}
              value={v}
              onChange={(e) => set(i, e.target.value)}
              onKeyDown={(e) => { if (e.key === "Backspace" && !v && i > 0) refs.current[i - 1]?.focus(); }}
              className={`h-[72px] w-16 rounded-[14px] border-2 bg-white text-center text-3xl font-extrabold outline-none ${v ? "border-azul" : "border-borda-forte"} focus:border-azul`}
            />
          ))}
        </div>
        <p className="mt-1.5 mb-0 text-sm text-mudo">São só os números{verificacao === "cpf" ? ", sem ponto nem traço" : ""}.</p>
        {erro && <p role="alert" className="m-0 font-semibold text-vermelho-texto">{erro}</p>}
        <button className="mt-4 flex min-h-14 items-center justify-center rounded-[14px] bg-azul text-[17px] font-bold text-white disabled:opacity-60" disabled={pend}>
          {pend ? "Conferindo…" : "Abrir meu protocolo"}
        </button>
        <div className="mt-auto flex flex-col gap-2.5 pt-8 text-sm text-mudo">
          {telefone && <p className="m-0">Não lembra ou não é você? <a href={`tel:${telefone}`} className="font-semibold">Ligue para o {medico}</a></p>}
          <p className="m-0">Este link é só seu. Depois de 5 tentativas erradas ele fica bloqueado até o {medico} liberar.</p>
        </div>
      </form>
    </div>
  );
}
