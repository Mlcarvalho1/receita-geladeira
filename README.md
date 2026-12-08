# Receita de geladeira

O médico cria protocolos de medicação (à mão ou importando o JSON do Claude) e envia ao paciente um link pelo WhatsApp.
O paciente confirma os 4 últimos dígitos do CPF ou do celular, marca as doses e recebe lembretes no celular.
O médico acompanha a adesão e recebe alertas de dose atrasada e de sinal de alerta.

Arquitetura: [docs/ARQUITETURA.md](docs/ARQUITETURA.md). Design: `example/`.

## Desenvolvimento

```bash
pnpm install
docker compose -f docker-compose.dev.yml up -d   # Postgres na porta 5433
cp .env.example .env                              # preencha os segredos (abaixo)
pnpm vapid                                        # gera as chaves de push; cole no .env
pnpm dev                                          # http://localhost:3000 (roda as migrações e o agendador)
pnpm semear                                       # opcional: médico demo@receita.local / senha-demo-123 e uma paciente
```

Testes: `pnpm test` (os testes de integração usam o `DATABASE_URL` do ambiente; sem ele, são pulados).
Outros: `pnpm typecheck`, `pnpm lint`, `pnpm db:generate` (depois de mudar `src/db/schema.ts`).

## Deploy no Dokploy

1. **Banco:** crie um serviço PostgreSQL no Dokploy, com backup agendado. Copie a URL interna de conexão.
2. **App:** crie uma Application apontando para este repositório, build type **Dockerfile**.
3. **Build args:** `NEXT_PUBLIC_VAPID_PUBLIC_KEY=<chave pública>` (ela vai para o JavaScript do navegador, então precisa existir no build).
4. **Variáveis de ambiente:**

   ```
   DATABASE_URL=postgres://…            # URL interna do Postgres do Dokploy
   APP_URL=https://receita-dr-gustavo.mlc-server.com
   CPF_HMAC_SECRET=…                    # openssl rand -base64 32  (não troque depois: invalida os CPFs guardados)
   PATIENT_COOKIE_SECRET=…              # openssl rand -base64 32
   NEXT_PUBLIC_VAPID_PUBLIC_KEY=…       # a mesma do build arg
   VAPID_PRIVATE_KEY=…
   VAPID_SUBJECT=mailto:contato@mlc-server.com
   RUN_SCHEDULER=true
   SIGNUP_CODE=…                        # código para criar conta de médico; deixe vazio para fechar o cadastro
   ```

5. **Domínio:** `receita-dr-gustavo.mlc-server.com`, porta do container **3000**, HTTPS com Let's Encrypt. Push e app instalado exigem HTTPS.
6. **Uma réplica só** (o agendador e o limite de tentativas ficam em memória do processo).
7. Health check: `GET /api/health`.

As migrações rodam sozinhas quando o container sobe.
Depois do primeiro deploy, crie a conta em `/criar-conta` com o `SIGNUP_CODE` e, se quiser, esvazie o `SIGNUP_CODE` para fechar o cadastro.

## Fase 1: o que já faz

- Conta do médico, painel, pacientes, ficha, modelos e ajustes.
- Novo protocolo: importar o JSON do Claude (colado, `.json` ou `.html` com o bloco `<script type="application/json" id="receita">`) ou montar à mão; avisos antes de enviar; prévia do celular.
- Envio pelo WhatsApp do próprio médico (`wa.me`), com link único por paciente.
- Paciente: 4 dígitos do CPF ou do celular, bloqueio após 5 erros, telas Hoje, A semana e Como estou.
- Lembretes por push: na hora, "Daqui a 15 min", e de novo depois de 1 h.
- Alertas ao médico (painel e push): sinal de alerta escrito pelo paciente, dose 2 h atrasada, link não aberto em 12 h, link bloqueado.
- Duração definida na reavaliação, encerrar protocolo, gerar link novo, liberar link bloqueado.
