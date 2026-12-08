import type { Protocolo } from "@/server/protocolo/schema";

/** Modelo editável do protocolo (o que os campos da tela mexem). */
export type RegraDias = "todos" | "primeiro" | "dose1" | "outros";

export type ItemR = {
  key: string;
  id: string;
  nome: string;
  detalhe: string;
  cor: string;
  regra: RegraDias;
  dose: string;
  dose1: string;
  /** Só quando regra = "outros" (veio do JSON e a tela não sabe editar). */
  dias?: number[];
  doseExtra?: Record<string, string>;
  vezesMin: number;
  vezesMax: number;
};

export type HorarioR = { key: string; id: string; hora: string | null; quando: string; itens: ItemR[] };

export type Rascunho = {
  protocolo: string;
  minDias: number;
  maxDias: number;
  textoDuracao: string;
  horarios: HorarioR[];
  regras: string[];
  sinais: string[];
};

let seq = 0;
export const chave = () => `k${++seq}${Math.random().toString(36).slice(2, 6)}`;

export const SINAIS_PADRAO = ["falta de ar", "oxímetro 91% ou menos", "dor no peito", "desmaio", "vômitos", "inchaço no rosto"];

export function vazio(): Rascunho {
  return {
    protocolo: "",
    minDias: 5,
    maxDias: 5,
    textoDuracao: "",
    horarios: [novoHorario("08:00", "Café")],
    regras: [],
    sinais: [...SINAIS_PADRAO],
  };
}

export function novoHorario(hora: string | null, quando: string): HorarioR {
  return { key: chave(), id: "", hora, quando, itens: [novoItem()] };
}

export function novoItem(): ItemR {
  return { key: chave(), id: "", nome: "", detalhe: "", cor: "g", regra: "todos", dose: "", dose1: "", vezesMin: 3, vezesMax: 4 };
}

export function deProtocolo(p: Protocolo): Rascunho {
  return {
    protocolo: p.protocolo,
    minDias: p.duracao.min_dias,
    maxDias: p.duracao.max_dias,
    textoDuracao: p.duracao.texto ?? "",
    regras: [...p.regras],
    sinais: [...p.sinais_alerta],
    horarios: p.horarios.map((h) => ({
      key: chave(),
      id: h.id,
      hora: h.hora,
      quando: h.quando,
      itens: h.itens.map((it) => {
        const chavesDose = Object.keys(it.dose ?? {});
        const soDia1 = chavesDose.every((k) => k === "1" || k === "demais");
        let regra: RegraDias = "todos";
        if (it.dias && it.dias.length === 1 && it.dias[0] === 1 && !chavesDose.includes("1")) regra = "primeiro";
        else if (!it.dias && chavesDose.includes("1") && soDia1) regra = "dose1";
        else if (it.dias || !soDia1) regra = "outros";
        return {
          key: chave(),
          id: it.id,
          nome: it.nome,
          detalhe: it.detalhe ?? "",
          cor: it.cor ?? "g",
          regra,
          dose: it.dose?.demais ?? "",
          dose1: it.dose?.["1"] ?? "",
          dias: regra === "outros" ? it.dias : undefined,
          doseExtra: regra === "outros" ? it.dose : undefined,
          vezesMin: it.vezes?.min ?? 3,
          vezesMax: it.vezes?.max ?? it.vezes?.min ?? 4,
        };
      }),
    })),
  };
}

export function slug(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "x"
  );
}

/** Rascunho → objeto no formato do JSON (validar depois com protocoloSchema). */
export function paraProtocolo(r: Rascunho): unknown {
  const usados = new Set<string>();
  return {
    app: "receita-de-geladeira",
    versao: 1,
    protocolo: r.protocolo.trim(),
    duracao: {
      min_dias: Math.min(r.minDias, r.maxDias),
      max_dias: Math.max(r.minDias, r.maxDias),
      ...(r.textoDuracao.trim() ? { texto: r.textoDuracao.trim() } : {}),
    },
    horarios: r.horarios.map((h) => {
      let hid = h.id || slug(h.quando || h.hora || "horario");
      while (usados.has(hid)) hid += "-2";
      usados.add(hid);
      const ids = new Set<string>();
      return {
        id: hid,
        hora: h.hora,
        quando: h.quando.trim() || (h.hora ? h.hora : "Dia todo"),
        itens: h.itens
          .filter((it) => it.nome.trim())
          .map((it) => {
            let iid = it.id || slug(it.nome.split(/\s\d/)[0]);
            while (ids.has(iid)) iid += "-2";
            ids.add(iid);
            const base: Record<string, unknown> = { id: iid, nome: it.nome.trim(), cor: it.cor };
            if (it.detalhe.trim()) base.detalhe = it.detalhe.trim();
            if (h.hora === null) base.vezes = { min: it.vezesMin, max: Math.max(it.vezesMin, it.vezesMax) };
            switch (it.regra) {
              case "todos":
                if (it.dose.trim()) base.dose = { demais: it.dose.trim() };
                break;
              case "primeiro":
                base.dias = [1];
                if (it.dose.trim()) base.dose = { demais: it.dose.trim() };
                break;
              case "dose1":
                base.dose = { "1": it.dose1.trim() || it.dose.trim(), ...(it.dose.trim() ? { demais: it.dose.trim() } : {}) };
                break;
              case "outros":
                if (it.dias) base.dias = it.dias;
                if (it.doseExtra) base.dose = it.doseExtra;
                break;
            }
            return base;
          }),
      };
    }),
    regras: r.regras.map((x) => x.trim()).filter(Boolean),
    sinais_alerta: r.sinais.map((x) => x.trim()).filter(Boolean),
  };
}
