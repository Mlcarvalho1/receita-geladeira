import { redirect } from "next/navigation";
import { medicoAtual } from "@/server/auth/medico";

export default async function Inicio() {
  redirect((await medicoAtual()) ? "/app" : "/entrar");
}
