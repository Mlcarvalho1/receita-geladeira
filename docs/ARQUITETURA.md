# Receita de geladeira — Arquitetura

Web app em que o médico cria protocolos de medicação e os envia ao paciente por um link no WhatsApp.
O paciente confirma a identidade, marca as doses e recebe lembretes. O médico acompanha a adesão e recebe alertas.
Não é prontuário: não guarda histórico clínico, só o protocolo e o seu cumprimento.

Design de referência: `example/Receita app do médico e do paciente.html` (11 telas).
Domínio: `https://receita-dr-gustavo.mlc-server.com`.

---

## 1. Visão geral

```
                     ┌──────────────────────── Dokploy (1 VPS) ────────────────────────┐
                     │                                                                 │
 Médico (desktop/PWA)│   ┌──────────────── app (1 container) ───────────────┐          │
 ───────────────────▶│   │ Next.js (App Router)                             │          │
                     │   │  /app/*        painel do médico (autenticado)    │          │
 Paciente (PWA)      │   │  /r/[token]/*  app do paciente (link + 4 dígitos)│          │
 ───────────────────▶│   │  /api/*        rotas (import JSON, marcar, push) │          │
                     │   │                                                  │          │
                     │   │ Agendador (mesmo processo, tick a cada minuto)   │──┐       │
                     │   └──────────────────────┬───────────────────────────┘  │       │
                     │                          │                              │       │
                     │                   ┌──────▼──────┐                       │       │
                     │                   │ PostgreSQL  │ (serviço Dokploy)     │       │
                     │                   └─────────────┘                       │       │
                     └─────────────────────────────────────────────────────────┼───────┘
                                                                               │
                              Web Push (VAPID) ◀───────────────────────────────┤
                              WhatsApp Cloud API (fase 2) ◀────────────────────┤
                              E-mail (SMTP/Resend: senha, resumo) ◀────────────┘
```

Um único processo Node atende o painel, o app do paciente e a API, e roda o agendador.
O banco é a única dependência: sem Redis, sem fila externa.

## 2. Stack

| Camada | Escolha | Por quê |
|---|---|---|
| Linguagem | TypeScript | um só idioma no front, no back e no esquema do JSON |
| Framework | Next.js 15 (App Router, `output: "standalone"`) | painel e PWA no mesmo app, server actions para formulários, imagem Docker pequena |
| Banco | PostgreSQL 16 (serviço de banco do Dokploy, com backup agendado) | horários em `timestamptz`, JSON do protocolo em `jsonb`, advisory lock para o agendador |
| ORM / migrações | Drizzle ORM + drizzle-kit | tipado, SQL legível, migração roda no boot do container |
| Validação | Zod | um esquema valida o JSON importado, os formulários e a API |
| Auth do médico | própria: e-mail + senha (scrypt), sessão no banco, cookie httpOnly; cadastro só com código de convite (`SIGNUP_CODE`) | poucas peças, sem serviço externo |
| Acesso do paciente | próprio (token do link + 4 dígitos → cookie assinado) | ver §5 |
| Notificações | Web Push com VAPID (`web-push`) | grátis, funciona no Android e no iPhone com o app na tela de início (iOS 16.4+) |
| WhatsApp automático | WhatsApp Business Cloud API (Meta), **fase 2** | lembrete "se não marcar em 1 h" e "lembrar de novo"; exige templates aprovados e custa por mensagem |
| UI | Tailwind + componentes próprios seguindo o design | o design já define cores, tipografia (Inter) e componentes |
| Testes | Vitest (regras de agenda e import), Playwright (fluxos principais) | |

## 3. Módulos do monólito

```
src/
  app/
    (medico)/app/            painel, pacientes, paciente/[id], novo protocolo, modelos, ajustes
    r/[token]/               confirmar identidade, Hoje, A semana, Como estou, ativar lembretes
    api/
      import/                valida JSON/HTML colado ou enviado
      paciente/[token]/      marcar dose, adiar, relato "Como estou", inscrição push
      push/                  inscrição push do médico
      webhooks/whatsapp/     status de entrega e respostas (fase 2)
    manifest/[token]/        manifest.webmanifest por paciente (start_url = /r/[token])
  server/
    protocolo/               esquema Zod, importador, gerador de doses
    agenda/                  tick do agendador, regras de lembrete e de alerta
    notificacoes/            push, whatsapp, e-mail (uma interface, vários canais)
    acesso/                  token do link, verificação dos 4 dígitos, bloqueio
    alertas/                 detecção de sinais de alerta, atraso, link não aberto
  db/
    schema.ts, migrations/
  instrumentation.ts         inicia o agendador quando RUN_SCHEDULER=true
public/sw.js                 service worker: push, ações "Tomei" e "Daqui a 15 min"
```

## 4. Modelo de dados

```
doctors            id, nome, email, senha (Better Auth), consultorio, telefone, fuso_padrao
patients           id, doctor_id, nome, celular_e164, cpf_ultimos4_hmac, peso_kg, criado_em
templates          id, doctor_id, nome, spec jsonb                      ← "Salvar como modelo"
protocols          id, patient_id, doctor_id, nome, spec jsonb (cópia congelada do protocolo),
                   status (rascunho|enviado|ativo|encerrado),
                   inicio_em timestamptz, fuso,
                   duracao_min_dias, duracao_max_dias, duracao_final_dias (null até a reavaliação),
                   fim_em, expira_em (= fim + 2 dias),
                   verificacao (cpf|celular), token_hash, tentativas_erradas, bloqueado_em,
                   alerta_atraso_min (padrão 120), sinais_alerta text[]
doses              id, protocol_id, dia (1..n), horario_id, item_id, nome, dose_texto,
                   previsto_em timestamptz, marcado_em, adiado_ate
prn_logs           id, protocol_id, item_id, marcado_em          ← itens "Dia todo, 4 a 6 vezes"
slot_notifications protocol_id, dia, horario_id, previsto_em,
                   push_em, whatsapp_em, alerta_medico_em         ← idempotência do agendador
symptom_reports    id, protocol_id, texto, sinais_encontrados text[], criado_em
alerts             id, doctor_id, protocol_id, tipo (sintoma|atraso|nao_abriu|bloqueado),
                   dados jsonb, criado_em, visto_em
access_events      id, protocol_id, tipo (link_enviado|abriu|confirmou|errou|bloqueou|
                   instalou|ativou_lembretes), criado_em, ip_hash
push_subscriptions id, dono (doctor_id ou protocol_id), endpoint, p256dh, auth, user_agent, criado_em
```

Decisões:
- **O protocolo enviado é uma cópia (`spec`)**. Editar um modelo não muda protocolos em andamento.
- **As doses são geradas ao enviar**, até `duracao_max_dias`. Quando o médico define a duração final ("4 dias") ou encerra, as doses além do fim são apagadas. Assim o painel, a semana e a adesão são consultas simples.
- **1º dia começa em `inicio_em`**: doses de horários anteriores ao início não são geradas (como no design: início às 16:30 tira 07:00, 09:00 e 13:00).
- **Fuso por protocolo** (padrão `America/Sao_Paulo`; Recife e Manaus diferem). Horários do JSON são "relógio de parede"; o gerador converte para `timestamptz`.
- **Adesão** = doses marcadas / doses previstas até agora.

## 5. Acesso do paciente

1. Ao enviar, o servidor cria um token aleatório de 10 caracteres base32 (~50 bits). Guarda só `sha256(token)`. O link é `https://<domínio>/r/<token>`.
2. O médico envia pelo **próprio WhatsApp** com `https://wa.me/<celular>?text=<mensagem>` (fase 1, sem API).
3. O paciente abre o link e digita os 4 últimos dígitos do CPF ou do celular, conforme o médico escolheu.
   - CPF: o sistema **não guarda o CPF**, só `HMAC(segredo, últimos 4)`.
   - Celular: compara com o número cadastrado.
4. Acerto → cookie httpOnly assinado, válido até `expira_em`. 5 erros → link bloqueado e alerta ao médico, que pode liberar.
5. Rate limit por IP nas rotas `/r/*` (em memória basta para uma réplica).
6. Depois de `expira_em`, o link mostra "protocolo encerrado".

**Atenção no iPhone:** o app instalado na tela de início tem cookies separados do Safari. O manifest é gerado por paciente (`start_url = /r/<token>`), e o app instalado pede os 4 dígitos uma vez. Isso é esperado; a tela precisa explicar.

## 6. Formato do JSON (import do Claude)

Versão 1, como no design:

```json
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
      { "id": "hcq", "nome": "Hidroxicloroquina 400 mg",
        "dose": { "1": "2 comprimidos, só no 1º dia", "demais": "1 comprimido" }, "cor": "b" },
      { "id": "vitd", "nome": "Vitamina D 50.000 UI", "dias": [1] }
    ]},
    { "id": "diatodo", "hora": null, "quando": "Dia todo", "itens": [
      { "id": "melagriao", "nome": "Melagrião spray", "vezes": { "min": 4, "max": 6 } }
    ]}
  ],
  "regras": ["Vitergan só se estiver sem enjoo.", "Não usar paracetamol (Tylenol)."],
  "sinais_alerta": ["falta de ar", "oxímetro 91% ou menos", "dor no peito", "desmaio"]
}
```

- `dias` ausente = todos os dias; `[1]` = só no 1º dia. `dose` com chave por dia muda a dose naquele dia.
- `hora: null` = item "Dia todo", marcado como contador (`prn_logs`), sem lembrete por horário.
- O importador valida com Zod, mostra o resumo ("7 horários · 11 remédios · 6 regras") e os avisos ("Confira antes de enviar") antes de gravar. Nada é enviado sem revisão do médico.
- O botão "Copiar instrução para o Claude" copia um prompt com este esquema e um exemplo. Para aceitar o **.html** da receita, a instrução pede que o Claude inclua o JSON em `<script type="application/json" id="receita">` no HTML; o importador lê só esse bloco.
- O app nunca executa o HTML importado.

## 7. Agendador, lembretes e alertas

Um tick por minuto, no mesmo processo, protegido por `pg_try_advisory_lock` (se um dia houver duas réplicas, só uma roda).
Cada passo é idempotente graças às colunas `*_em` de `slot_notifications`.

| Quando | O quê | Canal |
|---|---|---|
| no horário (`previsto_em`) | "18:00 · Anoitecer — Doxiciclina e Melatonina", ações **Tomei** / **Daqui a 15 min** | push ao paciente |
| `adiado_ate` | repete o lembrete | push ao paciente |
| +60 min sem marcar | lembrete | WhatsApp (fase 2) ou push de novo (fase 1) |
| +`alerta_atraso_min` (padrão 2 h) sem marcar | alerta "Atrasado" | painel + push ao médico |
| relato em "Como estou" com sinal de alerta | alerta "Sintoma", imediato | painel + push ao médico |
| link enviado e não aberto em 12 h | alerta "Não abriu" | painel |
| 5 tentativas erradas | alerta "Bloqueado" | painel + push ao médico |

- Detecção de sinal de alerta: normaliza texto (minúsculas, sem acento) e procura cada sinal. Simples e previsível; pode gerar falso positivo, o que é aceitável (melhor alertar demais).
- No iPhone, push web não mostra botões de ação: o toque abre o "Hoje" já no horário certo. No Android os botões funcionam.
- "Tomei" na notificação chama a API pelo service worker com o cookie do paciente.
- O painel atualiza com polling a cada 30 s (ou SSE depois). Não precisa de WebSocket.

## 8. Notificações ao médico

- Web push no celular dele (painel instalado como PWA) para alertas de **Sintoma** e **Bloqueado**; **Atrasado** pode ser agrupado.
- Lista "Precisa de atenção" no painel, com "Marcar como visto".
- (Opcional) resumo diário por e-mail.

## 9. Deploy no Dokploy

- **Serviços:** `app` (Dockerfile, build do repositório Git) e `postgres` (banco gerenciado do Dokploy, backup diário para S3/R2).
- **Dockerfile** multi-stage: `node:22-alpine`, `next build` standalone, roda `drizzle-kit migrate` e depois `node server.js`.
- **Domínio + HTTPS** pelo Traefik do Dokploy (push e PWA exigem HTTPS).
- **Health check:** `GET /api/health` (banco + último tick do agendador).
- **Variáveis de ambiente:**

```
DATABASE_URL=
SIGNUP_CODE=                 # código para criar conta de médico
APP_URL=https://receita-dr-gustavo.mlc-server.com
CPF_HMAC_SECRET=
PATIENT_COOKIE_SECRET=
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:contato@exemplo.com.br
SMTP_URL=                    # ou RESEND_API_KEY
RUN_SCHEDULER=true
WHATSAPP_TOKEN=              # fase 2
WHATSAPP_PHONE_NUMBER_ID=    # fase 2
```

Uma réplica atende com folga um consultório (dezenas a centenas de pacientes ativos). Se crescer: rodar a mesma imagem como segundo serviço com `RUN_SCHEDULER=true` e o web com `false`.

## 10. LGPD e segurança

Dados de saúde são **dados sensíveis** (LGPD art. 11).
- Guardar o mínimo: nome, celular, peso, protocolo. Sem CPF completo, sem diagnóstico.
- O médico é o controlador; o app é operador. Termos de uso e política de privacidade simples; o paciente vê o aviso na tela de confirmação.
- HTTPS em tudo; cookies `Secure`, `HttpOnly`, `SameSite=Lax`.
- Conteúdo do push sem dado sensível além do nome do remédio (aparece na tela bloqueada; avaliar opção "aviso discreto": "Hora do remédio").
- Expirar acesso 2 dias depois do fim; apagar protocolos encerrados depois de N meses (configurável).
- Backups criptografados; log de acesso em `access_events`.
- Cada médico só vê os próprios pacientes: toda consulta filtra por `doctor_id` (testar isso).

## 11. Fases

**Fase 1 — MVP (o que o pai usa no dia a dia)**
1. Conta do médico, pacientes, novo protocolo à mão e por import de JSON, modelos.
2. Envio por `wa.me`, link com 4 dígitos, app do paciente (Hoje, A semana, Como estou).
3. Push ao paciente na hora, adiar 15 min, alerta ao médico por atraso e sintoma.
4. Painel e ficha do paciente; definir duração e encerrar.

**Fase 2**
- WhatsApp Cloud API: lembrete após 1 h, "Lembrar de novo", "Reenviar link" automático.
- Resumo diário por e-mail, SSE no painel.

**Fase 3 (se fizer sentido)**
- Vários médicos por consultório, secretária.
- Classificar o texto de "Como estou" com o Claude, além das palavras-chave.

## 12. Perguntas em aberto

- Conta Meta Business para o WhatsApp da fase 2: número próprio do consultório?
- Por quantos meses guardar protocolos encerrados.
