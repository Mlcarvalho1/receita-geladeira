import { exigirMedico } from "@/server/auth/medico";
import { sair } from "@/app/(auth)/actions";
import { celularBonito } from "@/lib/formato";
import { Perfil } from "./perfil";
import { PushMedico } from "./push-medico";

export default async function Ajustes() {
  const m = await exigirMedico();
  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <h1 className="m-0 text-[26px] font-extrabold md:text-[30px]">Ajustes</h1>
      <section className="cartao p-4 md:p-5">
        <h2 className="mt-0 mb-1 text-lg font-bold">Avisos neste aparelho</h2>
        <p className="mt-0 mb-3 text-suave">Receba no celular os alertas de sinal de alerta, dose atrasada e link bloqueado.</p>
        <PushMedico chave={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
      </section>
      <section className="cartao p-4 md:p-5">
        <h2 className="mt-0 mb-3 text-lg font-bold">Perfil</h2>
        <Perfil inicial={{ nomeExibicao: m.nomeExibicao, consultorio: m.consultorio ?? "", telefone: m.telefone ? celularBonito(m.telefone) : "", fusoPadrao: m.fusoPadrao }} />
        <p className="mt-3 mb-0 text-sm text-mudo">Conta: {m.email}</p>
      </section>
      <form action={sair}>
        <button className="btn-secundario">Sair</button>
      </form>
    </div>
  );
}
