---
projeto: "[[GestãoNF]]"
atualizado: 2026-11-11
---

# Arquitetura e tecnologias

Monólito modular em TypeScript: uma API NestJS/Fastify, um processo worker separado (mesmo código), PostgreSQL como fonte de verdade, Redis/BullMQ para as filas do WhatsApp e frontend React/Vite. Sem microsserviços.

## Stack (versões do `package.json`)

**Backend (`backend/`, pacote `@gestaonf/api`)**
- Node 24, TypeScript 6, ESM, execução com `tsx`
- NestJS 12 sobre Fastify 5 (`@fastify/cookie`, `multipart`, `static`, `fastify-raw-body`)
- Swagger/OpenAPI 3.1 em `/docs` e `/docs-json`
- Drizzle ORM 0.45 + driver `postgres` 3.4 (PostgreSQL 17 no Docker)
- Zod 4 para validação de entrada
- BullMQ 6 + ioredis 6
- `jose` (JWT HS256), `scrypt` nativo para senhas
- OpenAI SDK 7 (Responses API e transcrição)
- Fiscal: `xml-crypto`, `@xmldom/xmldom`, `xmllint-wasm` (XSD), `node-forge` (PFX)
- PDF: `pdfkit` e `pdf-lib`; imagens: `sharp`
- Cloudflare R2 via `@aws-sdk/client-s3` e presigner
- Resend para e-mail
- Testes: Vitest 5

**Banco (`backend/database/`, pacote `@gestaonf/database`)**
- Schema único em `src/schema.ts` (~2.000 linhas, cerca de 70 tabelas)
- Migrations drizzle-kit em `database/drizzle/` (0000 a 0039)

**Frontend (`frontend/`, pacote `@gestaonf/web`)**
- React 19.3, React Router 7, Vite 8, TypeScript 6
- TanStack Query 5, React Hook Form + Zod, lucide-react, qrcode
- Fontes IBM Plex Sans e Space Grotesk
- Testes E2E: Playwright (`frontend/e2e/`)

## Organização do código

```text
backend/src/
  main.ts            API (Fastify, CORS, cookies, multipart, Swagger, porta 4030)
  worker-main.ts     worker (dispatcher da outbox + workers)
  app.module.ts      módulos HTTP
  auth/ accounts/ companies/ users/ profile/
  customers/ services/ sales/ finance/ reports/
  crm/ fiscal/ files/ emails/
  whatsapp/ assistant/ (Nero) support/ (assistente do site)
  jobs/              workers e dispatcher
  common/            validação, origens CORS, HTTPS local
frontend/src/
  main.tsx           rotas
  components/        layout (WorkspaceLayout com sidebar)
  features/<módulo>/ telas por domínio
  api/ utils/
```

Cada domínio mantém controller, service e schemas juntos. Não há camada de repositório: os serviços usam Drizzle diretamente. Comandos que precisam compor transações expõem variantes `...InTx`.

## Processos

| Processo | Comando | Função |
|---|---|---|
| API | `npm run start -w backend` | HTTP; no Docker roda as migrations antes de subir |
| Worker | `npm run worker:start -w backend` | Dispatcher da outbox para BullMQ (WhatsApp) e workers por polling no PostgreSQL |
| Web | `npm run dev -w frontend` | Vite na porta 3001 |
| Desenvolvimento | `npm run backend:dev` | Migrations + API e worker em watch (concurrently) |

Workers (`backend/src/jobs/`): outbox → BullMQ (`whatsapp.inbound` com atraso de rajada e `whatsapp.outbound`); NFS-e (`nfse.process`, `nfse.archive`, `nfse.event`, polling de 1 s); e-mail (1 s); lembretes de reunião (15 s); expiração de convites; limpeza de arquivos e avatares; retenção de mensagens do Nero (1 h).

## Banco de dados

Principais grupos de tabelas:

| Grupo | Tabelas |
|---|---|
| Identidade e contratação | `users`, `user_credentials`, `auth_sessions`, `accounts`, `account_subscriptions`, `user_invitations`, `user_invitation_companies`, `user_management_commands/events`, `user_avatar_files` |
| Empresa | `companies`, `company_users`, `company_fiscal_certificates`, `company_fiscal_certificate_events` |
| Cadastros | `customers`, `services`, `service_municipal_tax_codes` |
| Vendas e financeiro | `sales`, `sale_items`, `sale_installments`, `receivables`, `receivable_movements`, `sale_status_history`, `sale_reference_history` |
| Fiscal | `nfse_series`, `nfse_series_adjustments`, `nfse_tax_profiles`, `nfse_tax_profile_revisions`, `nfse_previews`, `nfse_emission_requests`, `nfse_dps`, `nfse_documents`, `nfse_document_events`, `nfse_transmission_attempts`, `nfse_events` |
| CRM | `crm_contacts`, `crm_lead_entries`, `crm_opportunities`, `crm_pipelines`, `crm_pipeline_stages`, `crm_activities`, `crm_settings`, `crm_meetings` e participantes/lembretes/ocorrências/eventos, `crm_proposals` e itens/eventos/comandos/contador, `user_notifications` |
| WhatsApp e Nero | `whatsapp_connections`, `whatsapp_links`, `whatsapp_link_challenges`, `whatsapp_link_companies`, `whatsapp_sessions`, `whatsapp_inbox_events`, `whatsapp_requests` (legado), `whatsapp_outbound_messages`, `whatsapp_send_attempts`, `whatsapp_status_events`, `whatsapp_consent_events`, `nero_conversations`, `nero_messages`, `assistant_runs`, `assistant_actions` |
| Suporte (site) | `support_conversations`, `support_messages`, `support_actions` |
| Infra | `integration_outbox`, `stored_files`, `email_messages`, `email_events`, `invitation_request_limits` |

Padrões do schema:
- Chaves estrangeiras **compostas com `company_id`** (`(company_id, id)`), o que impede no banco a ligação entre registros de empresas diferentes.
- Estados como `varchar` + `CHECK` (não há enums do PostgreSQL).
- Muitos invariantes em `CHECK`: totais, coerência de estados e datas, formatos de CPF/CNPJ, CEP, IBGE.
- Idempotência por `request_key`/`idempotency_key` + `request_hash` com unicidade.
- Concorrência otimista por `version`/`expectedVersion`; locks com `FOR UPDATE` e advisory locks.
- Históricos e eventos imutáveis por domínio.

## Autenticação

- Cadastro e login por e-mail e senha (`scrypt`, N=32768). Senha mínima de 12 caracteres no aceite de convite.
- Access token JWT HS256 de 15 minutos (`JWT_SECRET` com 32+ caracteres) e refresh token opaco de 30 dias guardado como hash em `auth_sessions`, com rotação a cada uso.
- Web: cookies HttpOnly (`access_token`, `refresh_token` no caminho `/auth`). Mobile: tokens no corpo (`client=mobile`).
- Proteção CSRF: requisições com cookie e método de escrita exigem `Origin` na lista permitida (`WEB_ORIGIN`, `API_ORIGIN`).
- `AccessGuard` valida o token; `CompanyGuard` exige `X-Company-Id` e vínculo ativo com empresa disponível.
- Cadastro com verificação obrigatória de e-mail por código de 6 dígitos (`account-access/signup.service.ts`). No convite não há código: o e-mail fica verificado ao concluir o aceite.
- Recuperação de senha por link enviado por e-mail (`account-access/password-reset.service.ts`); troca de senha encerra as outras sessões e invalida links de redefinição pendentes (`password-change.service.ts`).
- Login com Google: **não existe**. (Atualizado em 09/12/2026, após o endurecimento de segurança.)

## Contratação, empresas e usuários

- `accounts` é a contratação de um titular (`owner_user_id`). Empresas pertencem a uma contratação.
- Criar empresa exige contratação ativa. Em desenvolvimento, `ACCOUNTS_ALLOW_LOCAL_ACTIVATION=true` cria contratação `LEGACY_DEV` ativa automaticamente (ignorado em produção).
- `AccountsService.applySubscription` é a fronteira interna para uma futura cobrança; não há rota pública para ativar plano.
- Convites: o titular convida por e-mail para uma ou mais empresas; a vaga fica reservada 24 h; o convidado entra como `COLLABORATOR`. Rate limit no PostgreSQL para preview e aceite.
- Cota: 5 usuários adicionais por empresa (configurável na assinatura).
- Meu perfil: nome e foto (avatar WebP no R2).

## Permissões

Permissões granulares por chave (atualizado em 09/12/2026):
- Catálogo único no pacote `packages/permissions` (`@gestaonf/permissions`, usado pela API e pelo frontend): chaves como `sales.create`, `sales.nfse_issue`, `finance.receive`, `crm.assign`, `fiscal.xml_export`, `nero.use`, com dependências entre elas (`requires`) e mapa de telas (`screens.ts`).
- As permissões ficam por contratação em `account_members.permissions` (migration 0041), com rótulo de apresentação `OWNER`, `MANAGER` ou `COLLABORATOR`. O titular da contratação tem todas as permissões. O convite já carrega as permissões (`user_invitations.permissions`).
- `backend/src/permissions/permission-resolver.ts` (`resolveMemberships`) é o ponto único de autorização: vínculo ativo em `company_users`, empresa e contratação disponíveis, titularidade e permissões efetivas. Usado por guards, Nero, suporte e workers; `requireMembershipPolicy` revalida dentro da transação de escrita.
- `company_users.role` (`OWNER`, `ADMIN`, `MANAGER`, `COLLABORATOR`) é campo legado, mantido até a contração; o campo `role` da resposta pública espelha o rótulo.
- Mensagem única para ação negada: "Você não tem permissão para realizar essa ação."
- Gerenciar usuários e convites continua restrito ao titular da contratação.

## Integrações externas

| Serviço | Uso | Onde |
|---|---|---|
| SEFIN Nacional (NFS-e) | Envio de DPS, consulta, eventos; mTLS com o A1 da empresa | `fiscal/nfse-national.client.ts` |
| Meta WhatsApp Cloud API | Número oficial único da plataforma; webhook com assinatura HMAC SHA-256; envio de texto e botões; download de mídia | `whatsapp/` |
| OpenAI | Modelo do Nero (`OPENAI_MODEL`, padrão `gpt-6-luna`), transcrição (`gpt-transcribe`), assistente de suporte (`SUPPORT_AI_MODEL`) | `assistant/`, `support/llm/` |
| Cloudflare R2 | Bucket privado: anexos de venda, avatares, arquivo do XML fiscal; URLs assinadas | `files/`, `profile/` |
| Resend | E-mails transacionais (convites, mensagens, teste) com outbox e webhook Svix | `emails/` |

Todas são opcionais por flag (`R2_ENABLED`, `RESEND_ENABLED`, `META_WHATSAPP_ENABLED`, `NILO_ENABLED`, `SUPPORT_AI_ENABLED`, `NFSE_HOMOLOGATION_ENABLED`); sem configuração, o resto do sistema sobe normalmente.

## Infraestrutura e ambientes

- `compose.yaml`: `postgres` (17-alpine, porta local padrão 5173) e `redis` (7.4) sempre; `api` (4030), `worker` e `web` (3001) no perfil `full`.
- `npm run infra:up` sobe Postgres e Redis; `docker compose --profile full up -d --build` sobe tudo.
- HTTPS local com CA própria (`npm run https:setup`, pasta `.certs/` ignorada pelo Git).
- `.env` na raiz (ignorado); `.env.example` lista as variáveis. Chaves de cifragem separadas para payload de e-mail e para o certificado fiscal, com rotação por ID de chave.
- `config/fiscal/icp-brasil-ca.pem`: cadeia ICP-Brasil fornecida pelo operador; sem ela a emissão fica bloqueada.
- **Produção:** não há configuração de deploy no repositório, nem CI (`.github` não existe). O contexto mestre cita Neon para o banco e GitHub Actions, mas nada disso está configurado. O frontend tem imagem de produção com Caddy e CSP (`frontend/Dockerfile`, `frontend/Caddyfile`; commit `1b8cc1e`); `WEB_BUILD_TARGET=dev` mantém o Vite no ambiente local.
- **Banco e RLS (09/12/2026):** API, worker e migrations usam o mesmo `DATABASE_URL`, com o usuário `gestaonf`, que é superusuário na imagem oficial do Postgres. As migrations rodam na subida da API (`backend/Dockerfile`). Não há RLS: o isolamento entre empresas é feito na aplicação (filtro por `company_id` e FKs compostas). O desenho do RLS está em andamento.

## Erros e validação

- Entrada validada com Zod (`parseInput`): 400 com lista de campos.
- Conflitos de versão e estado: 409, mensagens em português.
- Constraints do banco como última barreira.
- O Nero traduz erros de validação e de serviço em causa estruturada (`error-translator.ts`) para explicar ao usuário.
- Integrações tratam "resultado desconhecido" separadamente de falha (NFS-e, e-mail, WhatsApp).

## Testes

- Testes de integração em `backend/tests/` com PostgreSQL isolado (bancos temporários criados e apagados): CRM (leads, agenda, propostas), usuários, e-mails, arquivos, NFS-e (ciclo, prontidão, transporte, eventos), vínculos do Nero.
- E2E Playwright em `frontend/e2e/` (propostas, conversão em pedido, anexos, usuários).
- **Procedimento do projeto:** testes novos são temporários. Depois de executar e conferir, os arquivos de teste e os resultados são apagados; ficam só as configurações (`ArquivosMD/procedimento-padrao-testes.md`). Por isso vários READMEs citam testes que não existem mais.
- Verificação usual: `npm run backend:test`, `npm run backend:typecheck`, `npm run frontend:typecheck`, `npm run db:check`. O workspace `backend/database` não tem testes e devolve "No test files found", o que é ruído.
