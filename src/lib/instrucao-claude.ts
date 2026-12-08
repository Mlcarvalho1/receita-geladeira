/** Texto que o médico cola no Claude depois de montar a receita. */
export const INSTRUCAO_CLAUDE = `Gere o JSON da receita de geladeira deste paciente, no formato abaixo, para eu importar no app Receita.

Regras do formato:
- Responda só com o JSON, dentro de um bloco \`\`\`json.
- "hora" no formato "HH:MM" (24 h). Para remédios "se precisar" ou "várias vezes ao dia", use um horário com "hora": null e "quando": "Dia todo", e informe "vezes": {"min": X, "max": Y}.
- Cada horário tem um "id" curto (ex.: "acordar", "cafe", "almoco") e cada remédio tem um "id" curto que se repete igual sempre que for o mesmo remédio (ex.: "doxy").
- "nome" traz o remédio e a concentração (ex.: "Doxiciclina 100 mg"). "detalhe" traz como tomar (ex.: "com bastante água").
- Se a dose muda no 1º dia, use "dose": {"1": "dose do 1º dia", "demais": "dose dos outros dias"}. Se a dose é sempre a mesma e não está no nome, use "dose": {"demais": "..."}.
- Se o remédio só entra em alguns dias, use "dias": [1] (ex.: só no 1º dia).
- "cor" é a cor do remédio na tela, uma destas letras: p (roxo), o (laranja), g (cinza), t (terra), m (rosa), i (anil), b (azul), v (verde). Use a mesma cor para o mesmo remédio.
- "duracao": "min_dias" e "max_dias" (iguais se a duração for fixa).
- "regras": orientações gerais curtas (ex.: "Não usar paracetamol.").
- "sinais_alerta": sinais que exigem ligar para o médico na hora (ex.: "falta de ar", "dor no peito"). O app avisa o médico se o paciente escrever um deles.
- Não inclua nome, CPF nem dados do paciente: só o protocolo.

Exemplo:
\`\`\`json
{
  "app": "receita-de-geladeira",
  "versao": 1,
  "protocolo": "Virose Plus HCQ",
  "duracao": { "min_dias": 4, "max_dias": 7, "texto": "de 4 a 7 dias, conforme a reavaliação" },
  "horarios": [
    { "id": "acordar", "hora": "07:00", "quando": "Ao acordar", "itens": [
      { "id": "doxy", "nome": "Doxiciclina 100 mg", "detalhe": "com bastante água", "cor": "p" }
    ]},
    { "id": "posjantar", "hora": "20:30", "quando": "Após o jantar", "itens": [
      { "id": "hcq", "nome": "Hidroxicloroquina 400 mg", "dose": { "1": "2 comprimidos, só no 1º dia", "demais": "1 comprimido" }, "cor": "b" },
      { "id": "vitd", "nome": "Vitamina D 50.000 UI", "dias": [1], "cor": "v" }
    ]},
    { "id": "diatodo", "hora": null, "quando": "Dia todo", "itens": [
      { "id": "melagriao", "nome": "Melagrião spray", "vezes": { "min": 4, "max": 6 } }
    ]}
  ],
  "regras": ["Vitergan só se estiver sem enjoo.", "Não usar paracetamol (Tylenol)."],
  "sinais_alerta": ["falta de ar", "oxímetro 91% ou menos", "dor no peito", "desmaio"]
}
\`\`\`

Se você também gerar a página HTML da receita, coloque este mesmo JSON dentro dela em <script type="application/json" id="receita"> … </script>.`;
