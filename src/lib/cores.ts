/** Chips de remédio, como no design. */
export const CHIP: Record<string, string> = {
  p: "bg-[#F2E6FF] border-[#C68CFF] text-[#46008C]",
  o: "bg-[#FFF5E6] border-[#FFD18C] text-[#734500]",
  g: "bg-[#F0F2F5] border-[#B4BFC9] text-[#29343D]",
  t: "bg-[#FDEEE8] border-[#F0A98A] text-[#8A3412]",
  m: "bg-[#FFE6F7] border-[#FF8CD9] text-[#8C005E]",
  i: "bg-[#EEEDFF] border-[#ABA6EE] text-[#2B2673]",
  b: "bg-[#E6F3FF] border-[#B2DDFF] text-[#003666]",
  v: "bg-[#E4FAE1] border-[#9FD996] text-[#1A4D0F]",
};
export const chip = (cor: string | null | undefined) => CHIP[cor ?? "g"] ?? CHIP.g;
export const NOMES_CORES: [string, string][] = [
  ["p", "roxo"], ["o", "laranja"], ["g", "cinza"], ["t", "terra"], ["m", "rosa"], ["i", "anil"], ["b", "azul"], ["v", "verde"],
];
