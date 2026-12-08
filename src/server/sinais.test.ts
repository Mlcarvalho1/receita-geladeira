import { describe, expect, it } from "vitest";
import { encontrarSinais } from "./sinais";

const S = ["falta de ar", "oxímetro 91% ou menos", "dor no peito", "desmaio", "vômitos"];

describe("encontrarSinais", () => {
  it("acha sem depender de acento e maiúsculas", () => {
    expect(encontrarSinais("FALTA DE AR desde cedo", S)).toEqual(["falta de ar"]);
    expect(encontrarSinais("tive vomitos à noite", S)).toEqual(["vômitos"]);
  });
  it("acha o oxímetro pela palavra principal", () => {
    expect(encontrarSinais("oximetro deu 90", S)).toEqual(["oxímetro 91% ou menos"]);
  });
  it("não acha nada em relato tranquilo", () => {
    expect(encontrarSinais("febre de 38,2 à tarde, tomei tudo do jantar", S)).toEqual([]);
  });
});
