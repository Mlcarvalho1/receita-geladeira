import type { Protocolo } from "@/server/protocolo/schema";

export type DoseLinha = {
  id: string;
  dia: number;
  horarioId: string;
  itemId: string;
  nome: string;
  doseTexto: string | null;
  detalhe: string | null;
  cor: string | null;
  previstoEm: Date;
  marcadoEm: Date | null;
};
export type PrnLinha = { dia: number; itemId: string; marcadoEm: Date };

export type SlotDia = {
  horarioId: string;
  hora: string;
  quando: string;
  previstoEm: Date;
  itens: DoseLinha[];
  marcados: number;
};

export type ItemDiaTodo = { itemId: string; nome: string; detalhe: string | null; cor: string | null; min: number; max: number; feitos: number };

/** Horários de um dia, só com as doses que existem nele. */
export function montarDia(spec: Protocolo, doses: DoseLinha[], prn: PrnLinha[], dia: number) {
  const doDia = doses.filter((d) => d.dia === dia);
  const slots: SlotDia[] = [];
  for (const h of spec.horarios) {
    if (!h.hora) continue;
    const ordem = h.itens.map((i) => i.id);
    const itens = doDia
      .filter((d) => d.horarioId === h.id)
      .sort((a, b) => ordem.indexOf(a.itemId) - ordem.indexOf(b.itemId));
    if (!itens.length) continue;
    slots.push({
      horarioId: h.id,
      hora: h.hora,
      quando: h.quando,
      previstoEm: itens[0].previstoEm,
      itens,
      marcados: itens.filter((i) => i.marcadoEm).length,
    });
  }
  const diaTodo: ItemDiaTodo[] = spec.horarios
    .filter((h) => !h.hora)
    .flatMap((h) => h.itens)
    .filter((it) => !it.dias || it.dias.includes(dia))
    .map((it) => ({
      itemId: it.id,
      nome: it.nome,
      detalhe: it.detalhe ?? (it.vezes ? `${it.vezes.min} a ${it.vezes.max} vezes no dia` : null),
      cor: it.cor ?? null,
      min: it.vezes?.min ?? 1,
      max: it.vezes?.max ?? it.vezes?.min ?? 1,
      feitos: prn.filter((p) => p.dia === dia && p.itemId === it.id).length,
    }));
  const total = doDia.length;
  const marcados = doDia.filter((d) => d.marcadoEm).length;
  return { slots, diaTodo, total, marcados };
}

export type Celula =
  | { tipo: "na" }
  | { tipo: "ok" }
  | { tipo: "parcial"; texto: string }
  | { tipo: "perdido" }
  | { tipo: "futuro" };

/** Matriz "A semana": uma linha por horário, uma coluna por dia. */
export function montarSemana(spec: Protocolo, doses: DoseLinha[], prn: PrnLinha[], dias: number, agora: Date) {
  const linhas: { rotulo: string; celulas: Celula[] }[] = [];
  for (const h of spec.horarios) {
    const celulas: Celula[] = [];
    for (let dia = 1; dia <= dias; dia++) {
      if (!h.hora) {
        const its = h.itens.filter((it) => !it.dias || it.dias.includes(dia));
        if (!its.length) { celulas.push({ tipo: "na" }); continue; }
        const meta = its.reduce((s, it) => s + (it.vezes?.min ?? 1), 0);
        const feitos = prn.filter((p) => p.dia === dia && its.some((it) => it.id === p.itemId)).length;
        const temDose = doses.some((d) => d.dia === dia);
        const passado = doses.some((d) => d.dia === dia && d.previstoEm <= agora);
        if (!temDose) celulas.push({ tipo: "na" });
        else if (feitos >= meta) celulas.push({ tipo: "ok" });
        else if (feitos > 0) celulas.push({ tipo: "parcial", texto: `${feitos}/${meta}` });
        else celulas.push(passado ? { tipo: "perdido" } : { tipo: "futuro" });
        continue;
      }
      const ds = doses.filter((d) => d.dia === dia && d.horarioId === h.id);
      if (!ds.length) { celulas.push({ tipo: "na" }); continue; }
      const m = ds.filter((d) => d.marcadoEm).length;
      if (m === ds.length) celulas.push({ tipo: "ok" });
      else if (m > 0) celulas.push({ tipo: "parcial", texto: `${m}/${ds.length}` });
      else celulas.push(ds[0].previstoEm <= agora ? { tipo: "perdido" } : { tipo: "futuro" });
    }
    linhas.push({ rotulo: h.hora ?? "Dia todo", celulas });
  }
  return linhas;
}
