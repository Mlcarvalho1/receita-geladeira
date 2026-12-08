import { redirect } from "next/navigation";
import { pacienteAutorizado } from "@/server/acesso/paciente";
import { AtivarLembretes } from "./ativar";

export default async function Lembretes({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await pacienteAutorizado(token);
  if (!p) redirect(`/r/${token.toUpperCase()}`);
  const primeiro = p.spec.horarios.find((h) => h.hora);
  return (
    <AtivarLembretes
      token={token.toUpperCase()}
      vapid={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
      exemplo={primeiro ? { hora: primeiro.hora!, quando: primeiro.quando, remedios: primeiro.itens.map((i) => i.nome).join(" e ") } : null}
    />
  );
}
