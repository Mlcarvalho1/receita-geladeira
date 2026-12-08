import { TZDate } from "@date-fns/tz";
import { addDays } from "date-fns";
import type { Item, Protocolo } from "./schema";

export type DosePrevista = {
  dia: number;
  horarioId: string;
  itemId: string;
  nome: string;
  doseTexto: string | null;
  detalhe: string | null;
  cor: string | null;
  previstoEm: Date;
};

/** O item aparece neste dia? */
export function itemNoDia(item: Item, dia: number) {
  return !item.dias || item.dias.includes(dia);
}

/** Texto da dose neste dia: dose["2"] → dose.demais → null. */
export function doseNoDia(item: Item, dia: number) {
  if (!item.dose) return null;
  return item.dose[String(dia)] ?? item.dose.demais ?? null;
}

/** Meia-noite (no fuso do paciente) do dia `dia` do protocolo. */
export function inicioDoDia(inicio: Date, fuso: string, dia: number) {
  const z = new TZDate(inicio, fuso);
  const base = new TZDate(z.getFullYear(), z.getMonth(), z.getDate(), 0, 0, 0, fuso);
  return addDays(base, dia - 1);
}

export function horarioNoDia(inicio: Date, fuso: string, dia: number, hora: string) {
  const d = inicioDoDia(inicio, fuso, dia);
  const [hh, mm] = hora.split(":").map(Number);
  return new TZDate(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm, 0, fuso);
}

/**
 * Gera as doses com horário do protocolo, do dia 1 até `dias`.
 * O 1º dia é o dia do calendário em que o protocolo começa: horários antes de `inicio` não entram.
 * Itens "Dia todo" (hora null) não viram doses; são contados à parte.
 */
export function gerarDoses(p: Protocolo, inicio: Date, fuso: string, dias: number): DosePrevista[] {
  const out: DosePrevista[] = [];
  for (let dia = 1; dia <= dias; dia++) {
    for (const h of p.horarios) {
      if (!h.hora) continue;
      const previstoEm = horarioNoDia(inicio, fuso, dia, h.hora);
      if (previstoEm.getTime() < inicio.getTime()) continue;
      for (const item of h.itens) {
        if (!itemNoDia(item, dia)) continue;
        out.push({
          dia,
          horarioId: h.id,
          itemId: item.id,
          nome: item.nome,
          doseTexto: doseNoDia(item, dia),
          detalhe: item.detalhe ?? null,
          cor: item.cor ?? null,
          previstoEm: new Date(previstoEm.getTime()),
        });
      }
    }
  }
  return out;
}

/** Resumo e avisos para a tela "Confira antes de enviar". */
export function resumir(p: Protocolo, inicio?: Date, fuso?: string) {
  const remedios = new Set<string>();
  for (const h of p.horarios) for (const it of h.itens) remedios.add(it.nome.toLowerCase());
  const avisos: string[] = [];

  for (const h of p.horarios) {
    for (const it of h.itens) {
      if (it.dose && Object.keys(it.dose).some((k) => k !== "demais"))
        avisos.push(`${it.nome} muda de dose conforme o dia.`);
      if (it.dias) {
        const quais = it.dias.map((d) => `${d}º`).join(", ");
        avisos.push(`${it.nome} aparece só no ${quais} dia${it.dias.length > 1 ? "s" : ""}.`);
      }
    }
  }

  if (inicio && fuso) {
    const pulados = p.horarios.filter(
      (h) => h.hora && horarioNoDia(inicio, fuso, 1, h.hora).getTime() < inicio.getTime(),
    );
    if (pulados.length) {
      avisos.push(
        `O início é às ${fmtHora(inicio, fuso)}, então as doses das ${pulados.map((h) => h.hora).join(", ")} do 1º dia não entram.`,
      );
      for (const h of pulados)
        for (const it of h.itens)
          if (it.dias && it.dias.every((d) => d === 1))
            avisos.push(`Atenção: ${it.nome} (só no 1º dia, às ${h.hora}) não vai aparecer para o paciente.`);
    }
  }

  return {
    horarios: p.horarios.length,
    remedios: remedios.size,
    regras: p.regras.length,
    avisos: [...new Set(avisos)],
  };
}

export function fmtHora(d: Date, fuso: string) {
  const z = new TZDate(d, fuso);
  return `${String(z.getHours()).padStart(2, "0")}:${String(z.getMinutes()).padStart(2, "0")}`;
}
