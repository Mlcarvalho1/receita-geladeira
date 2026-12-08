import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gerarDoses, resumir, fmtHora } from "./doses";
import { importarTexto } from "./importar";

const FUSO = "America/Recife";
const json = readFileSync(join(__dirname, "__fixtures__/virose.json"), "utf8");

function proto() {
  const r = importarTexto(json);
  if (!r.ok) throw new Error(r.erros.join("\n"));
  return r.protocolo;
}

describe("importarTexto", () => {
  it("lê o JSON puro", () => {
    const p = proto();
    expect(p.protocolo).toBe("Virose Plus HCQ");
    expect(p.duracao).toMatchObject({ min_dias: 4, max_dias: 7 });
    expect(p.horarios.at(-1)?.hora).toBeNull();
  });

  it("lê a resposta do Claude com bloco ```json", () => {
    const r = importarTexto("Aqui está:\n```json\n" + json + "\n```\nQualquer dúvida...");
    expect(r.ok).toBe(true);
  });

  it("lê o bloco do .html e ignora o resto", () => {
    const html = `<html><script>alert(1)</script><script type="application/json" id="receita">${json}</script></html>`;
    expect(importarTexto(html).ok).toBe(true);
  });

  it("aceita duração em texto livre", () => {
    const p = JSON.parse(json);
    p.duracao = "de 4 a 7 dias, conforme a reavaliação";
    const r = importarTexto(JSON.stringify(p));
    expect(r.ok && r.protocolo.duracao).toMatchObject({ min_dias: 4, max_dias: 7 });
  });

  it("normaliza hora 7:00 e 7h00", () => {
    const p = JSON.parse(json);
    p.horarios[0].hora = "7h00";
    const r = importarTexto(JSON.stringify(p));
    expect(r.ok && r.protocolo.horarios[0].hora).toBe("07:00");
  });

  it("aponta o caminho do erro", () => {
    const p = JSON.parse(json);
    p.horarios[1].hora = "25:00";
    const r = importarTexto(JSON.stringify(p));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.erros[0]).toMatch(/horarios\[2\]\.hora/);
  });

  it("recusa texto sem JSON", () => {
    expect(importarTexto("oi").ok).toBe(false);
  });
});

describe("gerarDoses", () => {
  // terça 08/12/2026 16:30 em Recife (UTC-3)
  const inicio = new Date("2026-12-08T19:30:00Z");

  it("pula os horários do 1º dia antes do início", () => {
    const d1 = gerarDoses(proto(), inicio, FUSO, 7).filter((d) => d.dia === 1);
    expect(new Set(d1.map((d) => d.horarioId))).toEqual(new Set(["anoitecer", "jantar", "posjantar"]));
    expect(fmtHora(d1[0].previstoEm, FUSO)).toBe("18:00");
  });

  it("aplica dose do 1º dia e dos demais", () => {
    const ds = gerarDoses(proto(), inicio, FUSO, 3).filter((d) => d.itemId === "hcq");
    expect(ds.map((d) => d.doseTexto)).toEqual(["2 comprimidos, só no 1º dia", "1 comprimido", "1 comprimido"]);
  });

  it("item só no 1º dia não aparece depois", () => {
    const ds = gerarDoses(proto(), new Date("2026-12-08T09:00:00Z"), FUSO, 3);
    expect(ds.filter((d) => d.itemId === "vitd").map((d) => d.dia)).toEqual([1]);
  });

  it("não gera doses para itens do dia todo", () => {
    expect(gerarDoses(proto(), inicio, FUSO, 7).some((d) => d.itemId === "melagriao")).toBe(false);
  });

  it("conta 15 doses num dia cheio (1+4+2+2+4+2)", () => {
    const ds = gerarDoses(proto(), inicio, FUSO, 2).filter((d) => d.dia === 2);
    expect(ds).toHaveLength(15);
    expect(ds[0].previstoEm.toISOString()).toBe("2026-12-09T10:00:00.000Z");
  });

  it("respeita o fuso de São Paulo e de Manaus", () => {
    const sp = gerarDoses(proto(), inicio, "America/Sao_Paulo", 2).find((d) => d.dia === 2)!;
    const mao = gerarDoses(proto(), inicio, "America/Manaus", 2).find((d) => d.dia === 2)!;
    expect(sp.previstoEm.toISOString()).toBe("2026-12-09T10:00:00.000Z");
    expect(mao.previstoEm.toISOString()).toBe("2026-12-09T11:00:00.000Z");
  });
});

describe("resumir", () => {
  it("conta e avisa", () => {
    const r = resumir(proto(), new Date("2026-12-08T19:30:00Z"), FUSO);
    expect(r).toMatchObject({ horarios: 7, regras: 2 });
    expect(r.avisos.join(" ")).toMatch(/Hidroxicloroquina 400 mg muda de dose/);
    expect(r.avisos.join(" ")).toMatch(/07:00, 09:00, 13:00 do 1º dia não entram/);
    expect(r.avisos.join(" ")).toMatch(/Vitamina D .* não vai aparecer/);
  });
});
