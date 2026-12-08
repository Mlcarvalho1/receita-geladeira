import { z } from "zod";

/** Cores dos chips de remédio, como no design. */
export const CORES = ["p", "o", "g", "t", "m", "i", "b", "v"] as const;
export type Cor = (typeof CORES)[number];

const hora = z
  .string()
  .trim()
  .regex(/^([01]?\d|2[0-3])[:h]([0-5]\d)$/, "hora deve ser HH:MM")
  .transform((h) => {
    const [hh, mm] = h.split(/[:h]/);
    return `${hh.padStart(2, "0")}:${mm}`;
  });

const id = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[a-z0-9_-]+$/i, "id só com letras, números, - e _");

export const itemSchema = z.object({
  id,
  nome: z.string().trim().min(1).max(120),
  detalhe: z.string().trim().max(200).optional(),
  /** Dose por dia: { "1": "2 comprimidos", "demais": "1 comprimido" } */
  dose: z.record(z.string(), z.string().trim().max(120)).optional(),
  /** Em quais dias aparece (1 = primeiro dia). Ausente = todos os dias. */
  dias: z.array(z.number().int().min(1).max(60)).min(1).optional(),
  cor: z
    .string()
    .optional()
    .transform((c) => (CORES as readonly string[]).includes(c ?? "") ? (c as Cor) : undefined),
  /** Só para itens "Dia todo": quantas vezes por dia. */
  vezes: z
    .object({ min: z.number().int().min(1).max(24), max: z.number().int().min(1).max(24) })
    .optional(),
});

export const horarioSchema = z.object({
  id,
  /** null = "Dia todo" (sem lembrete por horário). */
  hora: hora.nullable(),
  quando: z.string().trim().min(1).max(60),
  itens: z.array(itemSchema).min(1),
});

const duracaoObj = z
  .object({
    min_dias: z.number().int().min(1).max(60),
    max_dias: z.number().int().min(1).max(60),
    texto: z.string().trim().max(120).optional(),
  })
  .refine((d) => d.max_dias >= d.min_dias, "max_dias deve ser ≥ min_dias");

/** Aceita também o texto livre que o Claude às vezes gera: "de 4 a 7 dias". */
const duracao = z.union([
  duracaoObj,
  z
    .string()
    .trim()
    .transform((texto, ctx) => {
      const nums = (texto.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= 60);
      if (nums.length === 0) {
        ctx.addIssue({ code: "custom", message: "duração sem número de dias" });
        return z.NEVER;
      }
      return { min_dias: Math.min(...nums), max_dias: Math.max(...nums), texto };
    }),
]);

export const protocoloSchema = z
  .object({
    app: z.literal("receita-de-geladeira").optional(),
    versao: z.literal(1).default(1),
    protocolo: z.string().trim().min(1).max(120),
    duracao,
    horarios: z.array(horarioSchema).min(1),
    regras: z.array(z.string().trim().min(1).max(300)).default([]),
    sinais_alerta: z.array(z.string().trim().min(1).max(80)).default([]),
  })
  .superRefine((p, ctx) => {
    const ids = new Set<string>();
    p.horarios.forEach((h, i) => {
      if (ids.has(h.id)) ctx.addIssue({ code: "custom", path: ["horarios", i, "id"], message: `id de horário repetido: ${h.id}` });
      ids.add(h.id);
      const itemIds = new Set<string>();
      h.itens.forEach((it, j) => {
        if (itemIds.has(it.id))
          ctx.addIssue({ code: "custom", path: ["horarios", i, "itens", j, "id"], message: `remédio repetido no horário ${h.hora ?? h.quando}: ${it.id}` });
        itemIds.add(it.id);
      });
    });
  })
  .transform((p) => ({
    ...p,
    horarios: [...p.horarios].sort((a, b) => (a.hora ?? "99:99").localeCompare(b.hora ?? "99:99")),
  }));

export type Protocolo = z.output<typeof protocoloSchema>;
export type Horario = Protocolo["horarios"][number];
export type Item = Horario["itens"][number];
