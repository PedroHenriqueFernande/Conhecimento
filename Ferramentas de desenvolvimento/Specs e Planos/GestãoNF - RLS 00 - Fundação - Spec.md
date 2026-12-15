# GestãoNF - RLS 00 - Fundação - Spec

**Status:** aprovada pelo Pedro em 09/12/2026, com o refinamento da seção 10.
**Spec mestra:** [[GestãoNF - RLS - Spec Mestra]] (aprovada em 09/12/2026). Esta Spec não repete a mestra; cita as seções dela como "M3.2", "M4" etc.
**Lote:** 1 (00, 01, 02).
**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`, branch `main`. O inventário abaixo foi levantado em 09/12/2026; a última migration é `0080_signup_ticket.sql`.

## 0. Objetivo e resultado esperado

Deixar o GestãoNF rodando com papéis separados e a infraestrutura de RLS completa:
- papéis e bootstrap;
- serviço `migrate`;
- verificação no boot;
- funções de contexto;
- AsyncLocalStorage e helper de transação;
- os dois pools;
- harness de testes;
- catálogo e F1 a F8;
- EXPLAIN de base.

Também deixa o RLS **ativo em produção** em 3 tabelas piloto (`customers`, `services`, `service_municipal_tax_codes`). O piloto prova a infraestrutura nos pontos de entrada que mais exigem: HTTP com uma empresa e com várias, ferramentas e ações do Nero no worker, assistente de suporte e relatórios com SQL cru.

## 1. Inventário (código de hoje)

### 1.1 Tabelas piloto
Definidas em `backend/database/src/schema.ts:553` (`customers`), `:613` (`services`) e `:654` (`service_municipal_tax_codes`).
- As três têm `company_id NOT NULL`.
- **Unicidade:** todas as chaves incluem `company_id`: `customers_company_id_id_uq`, `customers_company_tax_id_uq`, `services_company_id_id_uq`, `services_company_internal_code_uq` e a PK `(company_id, service_id, municipality_ibge_code)`. **Não há unicidade global.**
- **FKs de saída:** `company_id → companies` (simples, para a tabela de inicialização da Spec 01). `created_by_user_id` é composta com `company_users` (`schema.ts:590`, `:637`). `service_municipal_tax_codes → services` é composta (`:665`).
- **FKs de entrada:** todas compostas `(company_id, x_id)`: `schema.ts:748`, `:802`, `:874`, `:1279`, `:2031`, `:2150`, `:2191`, `:2408`, `:2437`. Não há FK simples para auditar.
- **ON CONFLICT:** um, em `backend/src/services/services.service.ts:136`. O alvo inclui `company_id`, então o conflito sempre cai em linha visível. Sem ação.
- **Triggers:** nenhum trigger das migrations lê as tabelas piloto.

### 1.2 Quem toca as tabelas piloto

| Entrada | Arquivos (backend/src) | Contexto que recebe |
|---|---|---|
| HTTP, uma empresa (`CompanyGuard`) | `customers/customers.service.ts`; `services/services.service.ts`; `crm/leads.service.ts:91`; `crm/proposals.service.ts:108-285`; `crm/proposal-read.service.ts:64-90`; `crm/opportunities.service.ts`; `crm/crm-policy.service.ts:60`; `sales/sales.service.ts:108`, `:514`; `finance/finance-manual.service.ts:106`; `fiscal/fiscal.service.ts`; `fiscal/nfse-preview.service.ts:33-37` (via `nfse-issuance.service.ts`, `nfse-document-actions.service.ts`, `nfse.controller.ts`) | interceptor (R14) |
| HTTP, várias empresas (`CompanyScopeGuard`: até 50 em `companyIds=`, todas as autorizadas em `companies=all`) | `customers/customers-overview.controller.ts`, `services/services-overview.controller.ts`, `crm/crm-overview.controller.ts:70` com `crm/crm-query.ts:61-67` | interceptor (R14) |
| Relatórios com SQL cru | `reports/reports-read.service.ts:133-384` (CTE `report_scope`, checagens `SELECT 1 FROM customers WHERE id=...` em `:219-220`); CSV preguiçoso em `reports/reports-csv.service.ts:46-55` (`queueMicrotask`) | interceptor; o CSV herda pelo AsyncLocalStorage (teste T-E5) |
| Assistente de suporte (HTTP) | `support/support-actions.service.ts:88`, `support/tools/customer-draft.tool.ts:40`, `support/tools/service-draft.tool.ts`, `support/tools/report-pdf.tool.ts` | interceptor |
| Nero: ferramentas de leitura (worker) | `assistant/tools/catalog-tools.ts`, `attachment-operations.ts:37`, `proposal-operations.ts:130`, `lead-operations.ts`, `document-tools.ts`, `nfse-operations.ts`, e as ferramentas de vendas via `sales.service.ts`. Executadas em `assistant/agent-orchestrator.service.ts:200` e `:278` (em "TODAS", uma empresa por vez: `:307`) | wrapper no registro (R16) |
| Nero: operações de escrita (worker) | `assistant/tools/customer-operations.ts`, `service-operations.ts`; executadas dentro das transações de `assistant/actions/action.service.ts:120`, `:138`, `:297` (`handler.execute`, `:97`) | wrapper nas transações de ação (R17) |
| Nero: acompanhamento de NFS-e (worker) | `assistant/fiscal/nfse-followup.service.ts:165` monta `ExecutionContext` e usa `tools/document-tools.ts`. **Não verificado** se alcança as tabelas piloto | R17, condicional |
| Workers (14 em `jobs/worker.module.ts:31`) | Nenhum importa as tabelas piloto. NFS-e (`jobs/nfse-worker.service.ts`, `fiscal/nfse-processor.service.ts`, `fiscal/nfse-event-processor.service.ts`) não usa `nfse-preview` | nenhum |
| Rotas públicas | Nenhuma (`crm/form-submission.service.ts` importa só tabelas de CRM, empresa e logo) | nenhum |
| Scripts | `scripts/users-preflight.ts` e `scripts/whatsapp-cutover.ts` não tocam o piloto, mas usam `DATABASE_URL` | R18 |

### 1.3 Pontos de entrada de contexto
- **Conexão:** um pool só, `postgres(process.env.DATABASE_URL, { max: 10 })`, em `backend/src/database/database.module.ts:8`. Não há AsyncLocalStorage nem `set_config` no código.
- **Guards:**
  - `AccessGuard` define `request.userId` (`backend/src/auth/access.guard.ts:30`);
  - `CompanyGuard` define `request.companyId` e `request.actor` (`:51-52`);
  - `CompanyScopeGuard` define `request.companyIds` e `request.companyActors` (`backend/src/auth/company-scope.guard.ts:55-56`).

  Os guards são aplicados por controller com `@UseGuards`. Não há interceptor global.
- **Fastify:** os hooks são registrados em `backend/src/main.ts:30-37`. **Os testes não passam por `main.ts`**: montam o app em `backend/tests/helpers/crm-test-env.ts:110-130`. Por isso o contexto HTTP vem de um interceptor Nest registrado em módulo, não de hook do Fastify.
- **Nero:**
  - `TurnScope.context` monta o `ExecutionContext` por empresa via `loadExecutionContext` → `resolveActor` (`backend/src/assistant/company-scope.ts:64-91`, `backend/src/assistant/execution-context.ts:31`). A empresa vem do `resolveMemberships`, o que satisfaz a invariante I5.
  - O registro de ferramentas fica em `backend/src/assistant/tools/registry.ts`.
- **Suporte:** roda dentro da requisição HTTP, com `CompanyGuard`.
- **Migrations:** rodam no boot da API (`backend/Dockerfile:13`) e no `predev` (`backend/package.json:7`), com o mesmo `DATABASE_URL`. `backend/database/drizzle.config.ts` lê `DATABASE_URL`.
- **Ambientes (confirmado pelo Pedro em 09/12/2026):** produção no Neon (Postgres 18, migrations até a 0080 aplicadas em 09/12/2026), com API e worker no Railway usando hoje o `neondb_owner` pela conexão direta; Docker local para desenvolvimento. No `.env` da raiz, `DATABASE_URL` e `CRM_TEST_DATABASE_URL` apontam para o Docker local; o Neon fica em `PROD_DATABASE_URL` (direta) e `PROD_DATABASE_URL_POOLED` (pooler), que nenhum código lê. Segundo o Pedro (09/12/2026), as migrations de produção são aplicadas sob demanda, quando ele pede, e não por pre-deploy do Railway. Como o Railway inicia a API (se pelo `Dockerfile`, cujo `CMD` atual também migra no boot) não foi verificado; o R4 remove a migration do `CMD` de qualquer forma.
- **Testes:**
  - `createTestDatabase` usa `CRM_TEST_DATABASE_URL ?? DATABASE_URL` como administrador (`crm-test-env.ts:21`);
  - o módulo de teste fornece `{ db }` como `DatabaseService` (`:101`);
  - 16 arquivos constroem `{ db } as unknown as DatabaseService` direto (ex.: `backend/tests/nfse-fixtures.ts:47`, `:161`, `:290`);
  - `backend/tests/crm-status-automation.test.ts:40` tem módulo próprio e lê `DATABASE_URL`;
  - `backend/vitest.config.ts` não tem `globalSetup`.
- **APIs do Drizzle em uso** (o protótipo precisa cobrir): `.execute(` 53 vezes, `.prepare(` 5, `db.query.` 1, `tx.transaction(` 2 (savepoint), `.for('update')` com `skipLocked`, `returning`. Também `pg_advisory_xact_lock` (`backend/src/accounts/accounts.service.ts:24`, `backend/src/assistant/nilo.service.ts:129`); `db.transaction(fn, { isolationLevel, accessMode })` em 10 chamadas de 6 arquivos (ex.: `backend/src/fiscal/nfse-preview.service.ts:186`, `reports/reports-read.service.ts:265`, `sales/sales.service.ts:291`, `finance/finance-read.service.ts:180`); o Drizzle emite `set transaction ...` como primeiro comando dentro do `begin` (`drizzle-orm/pg-core/session.js:161`).

### 1.4 Exceções desta Spec (teto: 6)
1. **E1. HTTP:** contexto derivado dos guards, com uma empresa, com várias (as autorizadas pelo `CompanyScopeGuard`, sem teto de 50 no modo `all`) ou só de usuário.
2. **E2. Ferramentas de leitura do Nero no worker:** contexto por execução de ferramenta.
3. **E3. Ações de escrita do Nero e acompanhamento de NFS-e:** contexto da ação, aplicado antes de abrir a transação.
4. **E4. Assistente de suporte:** HTTP, com ferramentas e criação de cliente ou serviço.
5. **E5. Relatórios com SQL cru,** inclusive o CSV preguiçoso e o PDF.
6. **E6. Scripts de operador** passam para o papel `system`.

### 1.5 Tamanho
- **Arquivos de domínio com mudança de código:** 2 certos (`assistant/tools/registry.ts`, `assistant/actions/action.service.ts`) e 1 condicional (`assistant/fiscal/nfse-followup.service.ts`). Os demais pontos que tocam o piloto só passam a rodar sob contexto.
- **Arquivos de infraestrutura:** cerca de 14 (seção 5). Ficam fora do teto de arquivos de serviço porque são o mecanismo comum que as 11 Specs seguintes reutilizam (M7, nota do teto).
- **Se o protótipo escolher o codemod** (seção 3), esta Spec se divide (seção 3.4).

## 2. Requisitos

### Papéis, bootstrap e implantação
- **R1.** Criar `backend/scripts/db-bootstrap-roles.ts` e o script `db:bootstrap` (raiz e `backend/database`), seguindo M3.1.
  - Conecta por `MIGRATION_DATABASE_URL`.
  - Em alvo local ou do compose, lê nome e senha dos papéis de `DATABASE_URL` e `SYSTEM_DATABASE_URL`; em alvo remoto, não lê senha. Recusa nomes diferentes de `gestaonf_app` e `gestaonf_system`.
  - Cria cada papel que faltar com `CREATE ROLE ... LOGIN NOINHERIT`; os demais atributos ficam no padrão (`NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION`). Se o papel já existe, reaplica só `LOGIN NOINHERIT NOCREATEROLE` e, em alvo local, a senha. Motivo: no PostgreSQL 16+, um dono sem superusuário (o `neondb_owner`) não pode mencionar `SUPERUSER` no `ALTER ROLE` e só muda `BYPASSRLS`, `REPLICATION` e `CREATEDB` se os tiver.
  - Senha (motivo: o texto de um `ALTER ROLE ... PASSWORD` vai ao log do servidor quando o comando falha e, no Neon, ao `pg_stat_statements` sempre):
    - alvo local ou do compose: envia o verificador SCRAM-SHA-256 calculado no cliente (PBKDF2-SHA256, 4096 iterações, salt aleatório de 16 bytes), nunca a senha; a senha precisa ser ASCII imprimível sem espaço;
    - alvo remoto (Neon, que só aceita texto puro): cria o papel que faltar com uma senha temporária aleatória, descartada, e nunca troca a senha de papel existente. A senha definitiva é gerada no console do Neon (7.2). O bootstrap informa quais papéis criou. *(Fluxo de produção pendente de aprovação do Pedro; ver 7.2.)*
  - Depois confere em `pg_roles` que o papel tem `LOGIN` e nenhum de `SUPERUSER`, `BYPASSRLS`, `INHERIT`, `CREATEDB`, `CREATEROLE` e `REPLICATION`. Se algum estiver fora, falha e manda corrigir como superusuário ou no console do provedor.
  - Teste: roda duas vezes como dono sem superusuário com `CREATEROLE` e `CREATEDB` (simula o `neondb_owner`). Também: nenhum comando nem parâmetro enviado contém a senha; `pg_authid.rolpassword` começa com `SCRAM-SHA-256$4096:`; o login com a senha funciona; no modo remoto, a segunda execução não muda `rolpassword`.
  - Concede `CONNECT` no banco.
  - É idempotente, também em corrida (`duplicate_object` e `unique_violation` tratados).
  - Não imprime senhas.
- **R2.** `backend/database/drizzle.config.ts` passa a ler `MIGRATION_DATABASE_URL` e recusa subir sem ela, com mensagem clara.
- **R3.** No `backend/package.json`, o `predev` passa a rodar `db:bootstrap` e depois `db:migrate`, ambos com `MIGRATION_DATABASE_URL`.
- **R4.** No `backend/Dockerfile`, o `CMD` passa a ser só `npm run start`. No `compose.yaml`:
  - entra o serviço `migrate` (mesma imagem, perfil `full`), com comando `npm run db:bootstrap --prefix database && npm run db:migrate --prefix database` (ou equivalente) e com `MIGRATION_DATABASE_URL`, `DATABASE_URL` e `SYSTEM_DATABASE_URL` no ambiente;
  - `api` e `worker` passam a ter `depends_on: migrate: condition: service_completed_successfully`;
  - `api` e `worker` recebem `DATABASE_URL` (papel `app`) e `SYSTEM_DATABASE_URL`, montadas a partir de `APP_DB_PASSWORD` e `SYSTEM_DB_PASSWORD`;
  - **nenhum** dos dois recebe credenciais do dono.

  O compose vale para o desenvolvimento local (perfil `full`) e para a futura Contabo. A produção atual (Neon + Railway) não usa o serviço `migrate`: segue R31 e a seção 7.2.
- **R5.** No `.env.example`, `POSTGRES_*` continuam sendo o dono. Entram:
  - `APP_DB_PASSWORD` e `SYSTEM_DB_PASSWORD` (valores locais, com comentário: "em produção, senhas fortes e diferentes");
  - `MIGRATION_DATABASE_URL` (dono);
  - `DATABASE_URL` (passa a apontar para `gestaonf_app`);
  - `SYSTEM_DATABASE_URL` (`gestaonf_system`);
  - `SYSTEM_DATABASE_POOL_MAX=3`.

  `backend/src/crm/README.md:93` passa a citar `MIGRATION_DATABASE_URL` para os testes. O `.env.example` registra, só em comentário, que `PROD_DATABASE_URL` e `PROD_DATABASE_URL_POOLED` existem apenas no `.env` do Pedro e que nenhum código as lê, e que `GESTAONF_CONFIRM_REMOTE_DB` nunca vai para arquivo.

### Trava de ambiente e produção
- **R29. Trava de ambiente.** Criar `backend/database/src/migration-target.ts` (exportado como `@gestaonf/database/migration-target`).
  - O bootstrap e o `drizzle.config.ts` (todo comando do drizzle-kit) recusam `MIGRATION_DATABASE_URL` com host fora de `127.0.0.1`, `localhost`, `::1` e `postgres`, salvo `GESTAONF_CONFIRM_REMOTE_DB` igual a `<host>/<banco>` da própria URL (sem porta nem credenciais).
  - A confirmação é lida de `process.env` **antes** de carregar o `.env`; gravada em arquivo, não vale.
  - O `globalSetup` e o `createTestDatabase` recusam alvo não local sempre, mesmo com confirmação.
  - O bootstrap, em alvo local, exige que `DATABASE_URL` e `SYSTEM_DATABASE_URL` apontem para o mesmo `<host>/<banco>` de `MIGRATION_DATABASE_URL`. Em alvo remoto, não lê essas variáveis.
  - Mensagens de erro mostram só `<host>/<banco>`, nunca credenciais.
- **R30. Variáveis de produção.** Teste estático: nenhum arquivo `.ts`/`.js` de `backend/src`, `backend/scripts` e `backend/database` contém `PROD_`.
- **R31. Produção (Neon + Railway).**
  - `api` e `worker` no Railway recebem `DATABASE_URL` (`gestaonf_app`), `SYSTEM_DATABASE_URL` (`gestaonf_system`) e `SYSTEM_DATABASE_POOL_MAX`, pela conexão direta do Neon.
  - Nenhum dos dois tem credencial do dono nem pre-deploy command de migrations.
  - Bootstrap e migrations de produção são aplicados pelo Pedro, da máquina dele, com R29 (seção 7.2).
  - O pooler do Neon não é usado nesta Spec.

### Grants e default privileges
- **R6.** A migration `0081` (seção 4) concede o que M3.1 pede aos dois papéis:
  - `USAGE` no schema `public`;
  - `SELECT, INSERT, UPDATE, DELETE` em todas as tabelas;
  - `USAGE, SELECT` em todas as sequências;
  - `ALTER DEFAULT PRIVILEGES IN SCHEMA public` com o mesmo conjunto para tabelas e sequências futuras criadas pelo dono.

  Nenhum grant em `drizzle.*` nem `TRUNCATE`, `REFERENCES` ou `TRIGGER`.

### Verificação no boot
- **R7.** Criar `backend/src/database/database-boot-check.ts`. Ele roda no `onModuleInit` de cada pool (API e worker), antes de a API escutar ou o worker começar.
  - Confere o papel esperado de cada pool e os critérios de M3.1, usando `pg_has_role(current_user, c.relowner, 'MEMBER')` sobre as tabelas de `public`.
  - Se falhar: log estruturado `{ event: 'rls_boot_check_failed', pool, role, reason }` sem dados sensíveis, e o processo sai com erro.
  - `backend/src/main.ts:21` e `backend/src/worker-main.ts:12` passam a exigir também `SYSTEM_DATABASE_URL`.

### Funções e GUCs
- **R8.** A migration `0081` cria as funções de M3.2. Todas são `LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog`, com nomes qualificados, `REVOKE ALL ... FROM PUBLIC` e `GRANT EXECUTE ... TO gestaonf_app`.
  - `public.app_context_kind()`: devolve `app.context` e dá erro `42501`/`rls_context_missing` se for `NULL` ou `''`.
  - `public.app_user_id()`: chama a anterior e devolve `NULLIF(current_setting('app.user_id', true), '')::uuid`.
  - `public.app_company_ids()`: chama a primeira e converte `app.company_ids` em `uuid[]`. **Se o conjunto for vazio, dá erro `42501`/`rls_company_context_missing`.** Uma consulta em tabela por empresa com contexto só de usuário falha alto, em vez de devolver vazio. Refinamento de M3.2, registrado na seção 10.
- **R9.** Forma da policy (M3.4): `company_id = ANY ((SELECT public.app_company_ids())::uuid[])`. O T-F7 confere que, nas consultas do piloto com índice exigido, a condição aparece como `Index Cond` sobre o InitPlan (`company_id = ANY ((InitPlan N).colM)` no PG 17/18). O T-F1 compara `pg_policies` com a forma canônica `(company_id = ANY (( SELECT app_company_ids() AS app_company_ids)::uuid[]))`.

### Contexto (AsyncLocalStorage e helper)
- **R10.** Criar `backend/src/database/tenant-context.ts` com:
  - o tipo `TenantContext` (M3.2);
  - teto técnico `MAX_CONTEXT_COMPANIES = 1000` no `runWithContext`, que não é regra de negócio: as empresas vêm só do banco (I5), e os limites de entrada continuam onde estão (50 no `companyIds=` do cliente, 5 no turno do Nero). Com 1000 empresas, o literal tem 37 KB e aplicá-lo custa cerca de 0,5 ms;
  - `runWithContext(ctx, fn)`, que valida os UUIDs e o `kind` e, num contexto vazio de empresas, aceita só `kind: 'user'`. Se `fn` devolver um thenable, chama o `then` dentro do próprio contexto e devolve uma `Promise`; retorno síncrono não muda;
  - `currentContext()`;
  - `contextSql(ctx)`, que monta o comando.

  É o **único** arquivo que emite `SET LOCAL app.*`: um só comando de texto com os três GUCs. `SET` não aceita parâmetro; os valores só entram como literal depois de conferidos de novo no `contextSql` (enum e UUID), senão erro `rls_context_invalid`. Proibido `select set_config(...)`: o SELECT tira snapshot e o `set transaction isolation level` do Drizzle falha com `25001`.
- **R11.** `DatabaseService.db` aplica o contexto conforme a alternativa escolhida no protótipo (seção 3), cumprindo C1 a C5. Sem contexto ativo, o comportamento é igual ao de hoje.
- **R12.** Nenhuma transação por requisição. Nenhum I/O externo novo dentro de transação (I7).
- **R13.** Proibido `set_config` em `backend/src`; `SET LOCAL app.` só em `tenant-context.ts`; proibido `SET app.`, `SET SESSION` e `RESET` (F3).

### Pontos de entrada
- **R14. HTTP (E1, E4, E5).** Criar `backend/src/database/tenant-context.interceptor.ts`, registrado como `APP_INTERCEPTOR` num `TenantContextModule` global, importado pelo `AppModule` e pelo harness de testes. O interceptor roda depois dos guards e envolve o handler em `runWithContext`:
  - `request.companyIds` (`CompanyScopeGuard`) vira `companyIds`;
  - senão, `request.companyId` vira `[companyId]`;
  - senão, com `request.userId`, vira `{ kind: 'user', userId, companyIds: [] }`;
  - sem usuário, não há contexto.

  `kind` é `'user'` quando há usuário. As empresas saem **só** desses campos, preenchidos pelos guards a partir do `resolveMemberships` (I5).
- **R15.** Rotas sem guard (públicas e webhooks) continuam sem contexto. Nenhuma toca o piloto (1.2).
- **R16. Nero, leitura (E2).** `ToolRegistry.registerRead` passa a registrar a ferramenta com `run` envolvido em `runWithContext({ kind: 'user', userId: ctx.userId, companyIds: [ctx.companyId] })`, a partir do `ExecutionContext` recebido. Quem chama `tool.run` (orquestrador, testes, `nfse-followup`) recebe o contexto sem mudar.
- **R17. Nero, escrita (E3).**
  - Em `action.service.ts`, cada transação que executa operações (`:120`, `:138`, `:297`) é aberta **dentro** de `runWithContext` com a empresa e o usuário do `ExecutionContext` da ação.
  - `nfse-followup.service.ts` não muda: a verificação estática (Tarefa 16) e a suíte, com o varredor como `app` sem contexto (R23), mostram que não alcança o piloto. Se passar a alcançar, o teste falha com `rls_context_missing` e a mudança volta ao Arquiteto.
- **R18. Scripts (E6).** `scripts/users-preflight.ts` e `scripts/whatsapp-cutover.ts` passam a conectar por `SYSTEM_DATABASE_URL`. O `whatsapp-cutover` mantém a regra de alvo explícito no ambiente do operador, agora com essa variável.

### Pools
- **R19.** `DatabaseService` (papel `app`, `max: 10`) e `SystemDatabaseService` (`backend/src/database/system-database.service.ts`, papel `system`, `max` vindo de `SYSTEM_DATABASE_POOL_MAX`, padrão 3) ficam no `DatabaseModule` global, nos dois processos. Os dois passam pela verificação do boot (R7).
- **R20.** Nesta Spec, nenhum código de domínio usa o `SystemDatabaseService`. A allowlist do F2 começa com:
  - o próprio `system-database.service.ts`;
  - `database.module.ts`;
  - os dois scripts de R18.

### Harness de testes
- **R21.** Criar `backend/tests/rls/global-setup.ts`, registrado como `globalSetup` em `backend/vitest.config.ts`. Ele roda o bootstrap de R1 uma vez, com `MIGRATION_DATABASE_URL`.
- **R22.** `createTestDatabase` passa a:
  - usar `CRM_TEST_DATABASE_URL ?? MIGRATION_DATABASE_URL` como administrador;
  - devolver `db` (administrador, mantém compatibilidade para seeds), `appClient` e `systemClient` (mesmo banco temporário, papéis `app` e `system`), e `appDatabase` e `systemDatabase` (instâncias **reais** de `DatabaseService` e `SystemDatabaseService` sobre esses clientes, com o mesmo código de contexto da produção);
  - fechar os três clientes no `drop()`.
- **R23.** `createContext` e `createHttpApp` fornecem `appDatabase` e `systemDatabase` e importam o `TenantContextModule`. Os testes que exercitam as tabelas piloto por serviço passam a usar `appDatabase` e `runWithContext`:
  - `backend/tests/nfse-fixtures.ts`: os serviços do caminho de worker (`NfseProcessorService`, `NfseEventProcessorService`, `SaleNfseCancellationService`) e o varredor do `nero-nfse-followup.test.ts` rodam como `app` sem contexto, como o worker de produção; os demais (vendas, recebimentos, prévia, emissão e ações, que em produção vêm de HTTP ou do Nero) continuam como administrador até as Specs 03 e 05;
  - `backend/tests/crm-status-automation.test.ts`;
  - os testes de ferramentas do Nero de clientes, serviços e vendas;
  - os de relatórios e suporte.

  As outras construções `{ db } as unknown as DatabaseService` ficam para a Spec que proteger as tabelas que elas tocam.
- **R24.** Criar `backend/tests/rls/context-kit.ts` com `asCompany(companyId, userId?, fn)` e `asUser(userId, fn)`, para os testes chamarem serviços com contexto sem repetir código.

### Catálogo e fitness functions
- **R25.** Criar `backend/tests/rls/catalog.ts` com as 92 tabelas: `{ table, spec, mode, state }`.
  - As 3 piloto ficam `protegida`, modo `company`.
  - As 89 restantes ficam `pendente`, com a Spec prevista em M6.
  - Os testes F1 a F8 (M4) ficam em `backend/tests/rls/`.
  - O F1 também confere que os dois papéis têm `SELECT, INSERT, UPDATE, DELETE` em todas as tabelas.
  - `catalog.ts` guarda o limite de pendentes (M4: só diminui); cada Spec que protege tabelas o reduz.
- **R26.** EXPLAIN de base (F7):
  - Consultas do piloto: listagem de clientes por nome; busca por CPF/CNPJ; listagem de serviços por status e nome; overview de clientes e de serviços com 2 empresas; CSV de clientes (`report_scope`).
  - Consultas quentes das próximas Specs, registradas agora como **referência anterior ao RLS**: CRM overview, listagem de vendas, overview do financeiro e relatórios de vendas.
  - Base do teste: seed de volume (~11 mil linhas em `customers` e `services`, 44 empresas, `ANALYZE`). Com o seed mínimo os índices empatam em custo e a escolha segue a ordem de criação.
  - Critério, com `SET LOCAL enable_seqscan = off`, como `app` e com contexto: nenhum `Seq Scan`; todo acesso às tabelas do piloto por índice que começa por `company_id`, com a policy no `Index Cond` desse nó (R9); a mesma estrutura de nós do plano sem RLS, sem comparar qual índice de `company_id` foi escolhido; índice exigido `customers_company_tax_id_uq` na busca por CPF/CNPJ e `services_company_status_name_id_idx` na listagem de serviços.
  - Exceção registrada (§10): na listagem de clientes por nome, o RLS troca a varredura ordenada de `customers_company_name_id_idx` por bitmap + sort; o teste confere esse índice no plano sem RLS e versiona o plano com RLS.
  - O teste compara estrutura de nós e índices, não custo.

### Ativação do piloto
- **R27.** A migration `0082` liga ENABLE e FORCE e cria as policies `<t>_app` e `<t>_system` (M3.4) nas 3 tabelas.
- **R28.** Depois das migrations, `drizzle-kit generate` (ou `npm run db:check`) não acusa diferença de schema.

## 3. Protótipo: interceptação central x codemod

É a primeira tarefa do Plan. Roda numa pasta scratchpad ou num branch descartável, nunca direto no código de produção.

### 3.1 O que precisa ser provado (matriz executada como `gestaonf_app`, com as 3 tabelas protegidas)
- **C1. Correção.** Com contexto ativo, o contexto é aplicado e respeitado em:
  - `select`, `insert ... returning`, `update`, `delete`, `.for('update', { skipLocked: true })`;
  - `db.execute(sql...)`, `db.query.*`, consulta preparada com `.prepare()`;
  - `db.transaction` e o savepoint `tx.transaction` (herdam, sem reaplicar);
  - `pg_advisory_xact_lock` dentro de transação.

  Também:
  - erro dentro de `fn` faz rollback e preserva o SQLSTATE original;
  - com pool de 1 conexão, a consulta seguinte sem contexto falha com `rls_context_missing`;
  - 100 unidades simultâneas com empresas alternadas não se misturam;
  - `db.transaction(fn, { isolationLevel: 'repeatable read', accessMode: 'read only' })` com contexto: valem o isolamento e o modo pedidos, e só a própria empresa aparece;
  - um builder devolvido sem `await` a `runWithContext([A])` aninhado em `[A, B]` só vê A.
- **C2. Zero mudança nos pontos de acesso,** só nos pontos de entrada (R14, R16, R17).
- **C3. Acoplamento.** Usa só APIs públicas do Drizzle 0.45.3 e do postgres.js 3.4.9. Se usar internals: confinados num arquivo de no máximo 150 linhas, com um teste que quebra se a versão mudar. As versões já são fixas. Com contexto, superfície não suportada do cliente (template tag na raiz) falha com `rls_unsupported_client_api`.
- **C4. Custo.** Para uma consulta avulsa simples com contexto, o p50 local medido em 1000 execuções cresce no máximo 2 ms em relação à mesma consulta sem contexto. O número fica registrado no Plan, junto com as idas ao banco a mais: consulta avulsa +2 (BEGIN e COMMIT; o `SET LOCAL` vai na mesma escrita da consulta) e transação explícita +0.
- **C5. Erros legíveis.** Uma violação de policy chega à aplicação como `42501` com o nome da tabela. A falta de contexto chega como `rls_context_missing`.

### 3.2 Alternativas
- **A. Interceptação central:** o `DatabaseService` envolve o cliente ou a sessão para que toda consulta e toda transação com contexto ativo comece com o `SET LOCAL` de R10.
- **B. Wrapper explícito com codemod:** o `DatabaseService` expõe `run(fn)` e `transaction(fn)` com contexto, e um codemod converte os 516 usos de `database.db` em 79 arquivos.

### 3.3 Regra de escolha
- **A** se passar em C1 a C5.
- **B** se A falhar em C1 ou C3 e B passar em C1, C4 e C5.
- Se A falhar **só** em C4: o Plan para e volta ao Arquiteto; B não entra, porque paga as mesmas idas ao banco (D7).
- Empate técnico: A, porque não mexe nos pontos de acesso.

### 3.4 Consequências
- **Escolhida B:** esta Spec se divide em **00a** (papéis, bootstrap, `migrate`, verificação no boot, funções, pools, harness, catálogo, codemod; nenhuma tabela ativada) e **00b** (pontos de entrada e ativação do piloto). O codemod sozinho passa muito do teto de arquivos e precisa de revisão própria. A divisão é registrada nos desvios da mestra.
- **Nenhuma passa:** o Plan para. O Arquiteto recebe a matriz com os resultados e propõe uma alternativa. Qualquer opção que use `SET` de sessão ou transação por requisição contraria a M2 (D7) e só segue com decisão do Pedro.

## 4. Migrations

A próxima livre é a **0081**. As duas são escritas à mão (`drizzle-kit generate --custom`), com `--> statement-breakpoint` entre os comandos, como as migrations 0050 e 0053.

### 0081_rls_foundation.sql (requisitos R6 e R8)
```sql
GRANT USAGE ON SCHEMA public TO gestaonf_app, gestaonf_system;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO gestaonf_app, gestaonf_system;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO gestaonf_app, gestaonf_system;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gestaonf_app, gestaonf_system;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO gestaonf_app, gestaonf_system;

CREATE FUNCTION public.app_context_kind() RETURNS text
  LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE k text := current_setting('app.context', true);
BEGIN
  IF k IS NULL OR k = '' THEN RAISE EXCEPTION 'rls_context_missing' USING ERRCODE = '42501'; END IF;
  RETURN k;
END $$;

CREATE FUNCTION public.app_user_id() RETURNS uuid
  LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN NULLIF(current_setting('app.user_id', true), '')::uuid;
END $$;

CREATE FUNCTION public.app_company_ids() RETURNS uuid[]
  LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE ids uuid[];
BEGIN
  PERFORM public.app_context_kind();
  ids := NULLIF(current_setting('app.company_ids', true), '')::uuid[];
  IF ids IS NULL OR cardinality(ids) = 0 THEN
    RAISE EXCEPTION 'rls_company_context_missing' USING ERRCODE = '42501';
  END IF;
  RETURN ids;
END $$;

REVOKE ALL ON FUNCTION public.app_context_kind(), public.app_user_id(), public.app_company_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_context_kind(), public.app_user_id(), public.app_company_ids() TO gestaonf_app;
```

Esta migration exige que os papéis existam: o serviço `migrate` roda o bootstrap antes. Ela não muda o comportamento de nenhuma tabela.

**Reversão da 0081** (só depois de reverter a 0082):
```sql
DROP FUNCTION public.app_company_ids(); DROP FUNCTION public.app_user_id(); DROP FUNCTION public.app_context_kind();
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLES FROM gestaonf_app, gestaonf_system;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE USAGE, SELECT ON SEQUENCES FROM gestaonf_app, gestaonf_system;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM gestaonf_app, gestaonf_system;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM gestaonf_app, gestaonf_system;
```
Antes de reverter a 0081, a aplicação já precisa estar de volta ao papel dono (seção 7.3, nível B).

### 0082_rls_pilot.sql (requisito R27)
Para `customers`, `services` e `service_municipal_tax_codes`:
```sql
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers FORCE ROW LEVEL SECURITY;
CREATE POLICY customers_app ON customers FOR ALL TO gestaonf_app
  USING (company_id = ANY ((SELECT public.app_company_ids())::uuid[]))
  WITH CHECK (company_id = ANY ((SELECT public.app_company_ids())::uuid[]));
CREATE POLICY customers_system ON customers FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
-- idem para services e service_municipal_tax_codes
```

**Reversão da 0082:** uma migration nova, ou `psql` como dono numa emergência:
```sql
ALTER TABLE customers NO FORCE ROW LEVEL SECURITY; ALTER TABLE customers DISABLE ROW LEVEL SECURITY;
ALTER TABLE services NO FORCE ROW LEVEL SECURITY; ALTER TABLE services DISABLE ROW LEVEL SECURITY;
ALTER TABLE service_municipal_tax_codes NO FORCE ROW LEVEL SECURITY; ALTER TABLE service_municipal_tax_codes DISABLE ROW LEVEL SECURITY;
```
As policies podem ficar, porque com o RLS desligado não têm efeito. A reversão por `psql` fica fora do journal do Drizzle. Se for definitiva, vira a migration seguinte, com o F1 atualizado (tabelas de volta a `pendente`).

## 5. Arquivos

**Criar:**
- `backend/scripts/db-bootstrap-roles.ts`: cria e atualiza os dois papéis.
- `backend/database/src/migration-target.ts`: trava de ambiente das operações de dono (R29), exportada em `backend/database/package.json`; teste em `backend/tests/rls/environment-guard.test.ts` (R29, R30).
- `backend/src/database/tenant-context.ts`: tipo, AsyncLocalStorage, `runWithContext`, aplicação dos GUCs.
- `backend/src/database/tenant-context.interceptor.ts` e o `TenantContextModule` (mesmo arquivo ou vizinho): contexto HTTP.
- `backend/src/database/system-database.service.ts`: pool `system`.
- `backend/src/database/database-boot-check.ts`: verificação no boot.
- As migrations `0081` e `0082`, com journal e snapshots gerados pelo `--custom`.
- Em `backend/tests/rls/`: `global-setup.ts`, `catalog.ts`, `context-kit.ts`, `policy-kit.ts`, testes F1 a F8 e testes das exceções.

**Modificar:**
- `backend/src/database/database.module.ts`: pool `app` com contexto, registro dos dois serviços, verificação no boot.
- `backend/src/app.module.ts`: importa o `TenantContextModule`.
- `backend/src/main.ts` e `backend/src/worker-main.ts`: exigem `SYSTEM_DATABASE_URL`.
- `backend/src/assistant/tools/registry.ts` (R16).
- `backend/src/assistant/actions/action.service.ts` (R17).
- `backend/src/assistant/fiscal/nfse-followup.service.ts` (condicional, R17).
- `backend/scripts/users-preflight.ts` e `backend/scripts/whatsapp-cutover.ts` (R18).
- `backend/database/drizzle.config.ts` (R2).
- `backend/package.json`, `backend/database/package.json` e `package.json` da raiz (`db:bootstrap`, `predev`).
- `backend/Dockerfile`, `compose.yaml`, `.env.example` (R4, R5).
- `backend/vitest.config.ts` (R21).
- `backend/tests/helpers/crm-test-env.ts` (R22, R23), `backend/tests/nfse-fixtures.ts` e `backend/tests/crm-status-automation.test.ts` (R23).
- `backend/src/crm/README.md` (R5).

## 6. Testes

### 6.1 Kit parametrizado pelo catálogo (`policy-kit.ts`)
Para cada tabela `protegida` no modo `company`, com seed de duas empresas (A e B) feito pelo administrador, roda os 5 casos de M5. O `INSERT` usa cópia genérica com `jsonb_populate_record`, trocando `company_id` (e `id`, quando houver). Nesta Spec, cobre as 3 tabelas piloto. As próximas Specs só acrescentam a seed do domínio.

### 6.2 Fitness functions (M4)

| Teste | Critério desta Spec |
|---|---|
| T-F1 | 92 tabelas no catálogo; 3 protegidas conforme M3.4 (policies `PERMISSIVE`, `_app` na forma canônica de R9); 89 pendentes sem RLS, igual ao limite do catálogo, que só diminui; grants dos dois papéis em todas; casos negativos: tabela fora do catálogo, pendente com RLS, papel sem DML, protegida sem FORCE, `_app` fora da forma, policy extra e `_app` restritiva |
| T-F2 | `SystemDatabaseService` e `SYSTEM_DATABASE_URL` só nos arquivos de R20 |
| T-F3 | estático: nenhum `set_config`; `SET LOCAL app.` só em `tenant-context.ts`; nenhum `SET` de sessão. Execução: o caso de pool com 1 conexão do C1 |
| T-F4 | `createContext` e `createHttpApp` entregam `DatabaseService` com `current_user = gestaonf_app` e `SystemDatabaseService` com `gestaonf_system` |
| T-F5 | a verificação no boot recusa o superusuário local, o dono (papel de F8), um papel temporário com `BYPASSRLS` e um papel membro do dono; aceita os dois papéis corretos |
| T-F6 | 50 requisições HTTP simultâneas a `GET /customers` com usuários de empresas diferentes: cada resposta só traz a própria empresa |
| T-F7 | os planos de R26, com o seed de volume, e a policy como `Index Cond` sobre o InitPlan em cada acesso ao piloto (R9) |
| T-F8 | cria o papel `gestaonf_owner_test` (sem superusuário) e um banco de propriedade dele; aplica as 82 migrations com ele; roda T-F1 nesse banco |

### 6.3 Negativos por exceção
- **T-E1:**
  - com contexto `[A]`, `SELECT * FROM customers` **sem filtro** só devolve A;
  - com contexto só de usuário, consulta ao piloto dá `rls_company_context_missing`;
  - overview com `companyIds=A` para quem tem A e B não traz B;
  - `GET /customers/:id` de B com `X-Company-Id` A dá 404;
  - overview com `companies=all` para quem tem 52 empresas responde 200 com as 52, nunca 500.
- **T-E2:**
  - `buscar_clientes` com `ExecutionContext` de A só traz A;
  - ferramenta de leitura chamada direto (sem orquestrador) também roda sob contexto;
  - em "TODAS", cada empresa só vê a própria.
- **T-E3:**
  - confirmação de `alterar_cliente` em A com o ID de um cliente de B falha sem alterar B;
  - `criar_cliente` sob o contexto de A grava em A;
  - simulação de `INSERT` com `company_id = B` dá `42501`.
- **T-E4:** no rascunho de cliente do suporte, o CPF/CNPJ de um cliente de B não conta como duplicado em A; `CREATE_CUSTOMER` grava em A.
- **T-E5:**
  - `reports-read` com escopo maior que o contexto (escopo A e B, contexto `[A]`) não devolve B;
  - CSV de clientes (`/reports/customers.csv`) termina completo como `app`, provando que o fluxo preguiçoso mantém o contexto;
  - PDF de relatório de clientes funciona.
- **T-E6:**
  - os dois scripts só leem `SYSTEM_DATABASE_URL` (estático);
  - `users-preflight` roda contra um banco temporário como `system`.

### 6.4 Regressão
`npm run backend:test`, `npm run backend:typecheck`, `npm run db:check`, `npm run permissions:test`, a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`. A suíte inteira fica verde, com os testes de R23 rodando como `app`.

## 7. Implantação (passos do Pedro)

Ambientes em 09/12/2026 (confirmados pelo Pedro): produção com banco no Neon (Postgres 18, sa-east-1, dono `neondb_owner`, sem superusuário), API e worker no Railway e frontend na Vercel; o Docker local serve ao desenvolvimento e aos testes; a Contabo (Docker com `compose.yaml`) é o destino futuro. Nenhum agente aplica nada em produção: a seção 7.2 é executada pelo Pedro.

> **Atualização de 10/12/2026:** a produção foi para o Neon us-east-1 (projeto `twilight-wave-71434519`, branch `production`). A URL do dono fica em `PROD_US_DATABASE_URL`, e a 00 foi aplicada lá. O `neondb_owner` tem BYPASSRLS. As implantações seguintes usam o checklist do Plan 01; as menções a sa-east-1 e `PROD_DATABASE_URL` nesta Spec e no Plan 00 são históricas.

### 7.1 Desenvolvimento local
1. No `.env`:
   - crie `MIGRATION_DATABASE_URL` com a linha local (`127.0.0.1:5173`, dono `gestaonf`); não use nem altere as linhas `PROD_*`;
   - defina `APP_DB_PASSWORD` e `SYSTEM_DB_PASSWORD`;
   - aponte `DATABASE_URL` para `gestaonf_app` e crie `SYSTEM_DATABASE_URL` para `gestaonf_system` (modelo no `.env.example`).
2. `npm run infra:up`.
3. `npm run backend:dev`. O `predev` roda o bootstrap e as migrations 0081 e 0082.
4. Confira no log a verificação no boot da API e do worker, sem `rls_boot_check_failed`.
5. Teste rápido: listar clientes e serviços, o overview com duas empresas, o CSV de clientes, uma pergunta ao Nero ("buscar cliente") e o assistente de suporte.

### 7.2 Produção (Neon + Railway)
Pré-condições: E1 a E6 aprovados e 7.1 sem falhas. O Pedro faz o commit, mas **não** faz push para a branch que o Railway implanta (ou desliga o deploy automático) até o passo 8.
> **Pendente de aprovação do Pedro (09/12/2026):** os passos 1, 5 e 6 abaixo seguem o fluxo de senhas proposto pelo Arquiteto na E2 (senhas geradas no console do Neon). O código do bootstrap já segue esse fluxo em alvo remoto. Se o Pedro não aprovar, a Spec e o bootstrap voltam a ser revistos antes da implantação.

1. **Senhas:** não são criadas pelo Pedro. O Neon só aceita senha em texto puro e registra o texto de `ALTER ROLE ... PASSWORD` no `pg_stat_statements`; por isso o bootstrap cria os papéis com uma senha temporária descartada, e as senhas definitivas são geradas pelo Neon no passo 6, que as grava só como verificador SCRAM.
2. **Conferência (só leitura), no SQL Editor do Neon como `neondb_owner`:**
   - atributos do dono (`rolsuper`, `rolcreaterole`, `rolcreatedb`, `rolbypassrls`);
   - o dono do banco é `neondb_owner`;
   - 81 linhas em `drizzle.__drizzle_migrations`;
   - `show max_connections`.
3. **Backup:** no console do Neon, crie um branch filho do branch de produção com "Current data" (cópia copy-on-write) e anote a hora em UTC, para o restore instantâneo. Não use `pg_dump` como backup principal.
4. **Janela:** pare `api` e `worker` no Railway e confira que nenhum serviço tem pre-deploy command de migrations. Com FORCE, se o `neondb_owner` não tiver `BYPASSRLS`, a API antiga perde o acesso às 3 tabelas assim que a 0082 entra.
5. **Aplicação deliberada, da máquina do Pedro (R29):** numa janela nova do terminal, defina só nela:
   - `MIGRATION_DATABASE_URL` (o valor de `PROD_DATABASE_URL`, conexão direta);
   - `GESTAONF_CONFIRM_REMOTE_DB=<host>/<banco>`.

   Depois rode `npm run db:bootstrap` e `npm run db:migrate` e feche a janela. O bootstrap informa os papéis que criou com senha temporária.
6. **Senhas dos papéis:** no console do Neon, branch de produção, Roles: em `gestaonf_app` e depois em `gestaonf_system`, use Reset password e guarde cada senha gerada no gerenciador de senhas (alternativa: `neon roles reset-password <papel>`). Não defina senha pelo SQL Editor nem por `ALTER ROLE` em nenhum cliente. Se um papel não aparecer no console, pare e acione a sessão principal.
7. **Conferência:** papéis com `rolsuper` e `rolbypassrls` falsos; as 3 tabelas com `relrowsecurity` e `relforcerowsecurity` verdadeiros.
8. **Railway:**
   - em `api` e `worker`, defina `DATABASE_URL` (app), `SYSTEM_DATABASE_URL` (system), com as senhas do passo 6, e `SYSTEM_DATABASE_POOL_MAX=3`, pela conexão direta;
   - remova qualquer variável com a credencial do dono;
   - confira o comando de início (`npm run start` e `npm run worker:start`);
   - faça o push ou o deploy do código novo.
9. **Verificação:** logs sem `rls_boot_check_failed` e o teste rápido de 7.1 no frontend de produção.

**Conexão:** a produção usa a conexão direta do Neon, como hoje. O pooler (PgBouncer em modo transação) mantém a conexão durante a transação, então o `SET LOCAL` seria compatível, e ele aceita prepared statements de protocolo. Mesmo assim, adotá-lo exige rodar a matriz C1 (inclusive `.prepare()`) contra o pooler e decidir sobre `prepare: false`, numa Spec própria.

### 7.3 Docker com `compose.yaml`, perfil `full` (desenvolvimento e futura Contabo)
1. Backup: `pg_dump` do banco antes de tudo.
2. No `.env` do servidor: mantenha `POSTGRES_*` (dono) e acrescente `APP_DB_PASSWORD` e `SYSTEM_DB_PASSWORD` fortes e diferentes entre si.
3. Atualize o código e rode `docker compose --profile full up -d --build`. A ordem é automática: `postgres` saudável, depois `migrate` (bootstrap, 0081, 0082), depois `api` e `worker` como `gestaonf_app`. A queda dura o tempo de recriar os contêineres.
4. Verifique:
   - `docker compose logs migrate api worker`, sem `rls_boot_check_failed`;
   - os papéis no banco, com `psql` como dono: `select rolname, rolsuper, rolbypassrls from pg_roles where rolname like 'gestaonf_%'`;
   - o mesmo teste rápido de 7.1.

### 7.4 Reversão
- **Nível A (só o piloto, com o sistema no ar):** rodar o SQL de reversão da 0082 com `psql` como dono. A aplicação continua como `gestaonf_app`, e as 3 tabelas voltam a ser protegidas só pelo código.
- **Nível B (tudo):**
  1. voltar o código para o commit anterior;
  2. no `.env`, `DATABASE_URL` volta a apontar para o dono (o `Dockerfile` antigo roda as migrations no boot com ela);
  3. `up -d --build`.

  Os papéis, grants e funções podem ficar no banco sem efeito. As migrations 0081 e 0082 continuam no journal; se voltar ao código novo depois, não há nada a reaplicar.

**No Neon + Railway:**
- **Nível A:** o SQL de reversão da 0082 no SQL Editor do Neon, como `neondb_owner`.
- **Nível B:** o nível A; depois as variáveis antigas (credencial do dono) em `api` e `worker` e o redeploy do deployment anterior no Railway. O código novo recusa o dono no boot, por isso as trocas vão juntas.
- **Nível C (dados danificados, último recurso):** restore instantâneo do branch de produção para a hora anotada em 7.2, passo 3 (o Neon guarda o estado anterior num branch de backup automático), ou uso do branch criado nesse passo. Sobrescreve o que foi gravado depois.

## 8. Critérios de aceite
1. A API e o worker sobem como `gestaonf_app` e `gestaonf_system` e recusam os papéis da T-F5.
2. Nenhum processo de longa duração roda migrations: o `CMD` da imagem é só `npm run start`; no Docker, o `migrate` roda o bootstrap e as migrations, e `api` e `worker` só sobem depois dele; no Railway, nenhum pre-deploy command de migrations (conferido em 7.2).
3. Nem `api` nem `worker` recebem credenciais do dono (inspeção do `compose.yaml` e das variáveis dos dois serviços no Railway).
4. As migrations 0081 e 0082 aplicam com dono superusuário e com dono não superusuário (T-F8), e `db:check` fica sem diferença.
5. O catálogo tem 92 tabelas: 3 protegidas e 89 pendentes (T-F1).
6. T-F1 a T-F8, o kit parametrizado e T-E1 a T-E6 passam.
7. A suíte inteira, `backend:typecheck` e `db:check` passam.
8. O protótipo está registrado no Plan com a matriz C1 a C5, os números de C4 e a alternativa escolhida. Se for a B, a divisão 00a/00b está registrada nos desvios da mestra.
9. Os planos de base de R26 estão versionados em `backend/tests/rls/`.
10. O status da Spec 00 está atualizado na seção 7 da mestra.
11. A trava recusa alvo remoto sem a confirmação exata, os testes recusam qualquer alvo remoto e nada em `backend/src`, `backend/scripts` e `backend/database` lê `PROD_` (R29, R30).

## 9. Fora do escopo
- RLS em qualquer tabela além das 3 piloto, inclusive `companies` e `company_users`. O `resolveMemberships` continua sem contexto (Spec 01).
- Contexto `kind: 'job'` nos workers de varredura e uso do `SystemDatabaseService` por código de domínio (Specs 02 em diante).
- Funções SECURITY DEFINER (Specs 02, 04 e 09a).
- Converter as construções manuais `{ db } as unknown as DatabaseService` dos caminhos de HTTP e Nero, inclusive as de `nfse-fixtures.ts`; o caminho de worker desse fixture já roda como `app` (R23).
- Runbook geral e log de violações `42501` em produção (09b).
- Pooler do Neon para `api` e `worker`, serviço de migrate no Railway e migrations por CI.

## 10. Riscos específicos e refinamento da mestra

**Refinamento de M3.2 (aprovado pelo Pedro em 09/12/2026; registrado em "Desvios desta Spec mestra"):** `app_company_ids()` dá erro `rls_company_context_missing` quando o conjunto de empresas vem vazio. Na mestra, `{}` era "nenhuma empresa" e só a ausência de contexto dava erro; assim, uma rota autenticada sem empresa que consultasse uma tabela por empresa receberia lista vazia em silêncio, contra a D6. `{}` continua válido para contexto só de usuário (policies por usuário, Spec 01 e 09a). 
| Risco | Mitigação |
|---|---|
| O protótipo passa nos testes e falha num uso raro do Drizzle | Matriz C1 cobre todas as APIs em uso (1.3); versões fixas e teste que quebra na troca (C3) |
| Contexto perdido em fluxo preguiçoso (CSV) ou em promessa disparada fora do handler | T-E5 com o CSV real; o AsyncLocalStorage propaga por `queueMicrotask` e `await`. Qualquer novo fluxo preguiçoso precisa capturar o contexto (regra do helper) |
| Uma rota autenticada sem `CompanyGuard` toca o piloto e passa a falhar | Falha alta (`rls_company_context_missing`) em vez de vazio; inventário 1.2 não encontrou nenhuma; suíte inteira como `app` |
| Caminho do worker não coberto por teste alcança o piloto sem contexto | Os 14 workers não importam o piloto (1.2); `nfse-followup` é verificado no Plan; erro alto em produção, revertível no nível A |
| Teste continua passando por rodar como administrador | T-F4 e R23; a conversão dos testes restantes acompanha cada Spec |
| Papel sem grant numa tabela pendente quebra a produção no primeiro deploy | T-F1 confere os grants nas 92 tabelas; T-F8 aplica tudo com dono comum |
| Faltar senha dos papéis, ou aplicar o bootstrap remoto com as URLs locais | No Docker, o `migrate` falha sem `APP_DB_PASSWORD`/`SYSTEM_DB_PASSWORD`; em alvo remoto, o bootstrap não lê senha (o Neon gera as senhas no 7.2, passo 6); a verificação no boot falha antes de a API subir |
| Subestimativa com RLS: o planner multiplica a seletividade da policy (`= ANY` sobre InitPlan, ~10/n_distinct de `company_id`) pela do filtro da aplicação na mesma coluna e pode trocar a varredura ordenada com LIMIT por bitmap + sort | Custo proporcional às linhas da empresa (medido: listagem por nome 0,13 ms → 44 ms com 50 mil clientes). Sem correção genérica em SQL (toda forma de policy sobre `company_id` é multiplicada). Aceito no piloto e registrado no F7 (R26); cada Spec que ligar tabela de alto volume mede com o seed de volume antes de ativar e decide por consulta. *(Ciência do Pedro pedida em 10/12.)* |
| Escopo `companies=all` com mais de 50 empresas vira 500 (teto do contexto menor que o do guard) | Teto técnico de 1000 no contexto (R10), separado dos limites de entrada; testes com 51 na Tarefa 12 e com 52 na T-E1 |
| Senha dos papéis em log do servidor, no `pg_stat_statements` ou na saída do Vitest | Alvo local: só o verificador SCRAM é enviado (R1); Neon: só uma senha temporária descartada passa por SQL, e a definitiva vem do reset do console (verificador); erro do comando sobe só com o SQLSTATE |
| Mais conexões abertas (13 por processo) | Total por volta de 26 conexões diretas; no Neon, `max_connections` depende do tamanho do compute e é conferido em 7.2 antes do deploy; `SYSTEM_DATABASE_POOL_MAX` ajustável |
| A consulta preparada nomeada (`.prepare`) guarda um plano sem o contexto | Coberto em C1. O plano genérico do Postgres trata `app_company_ids()` em tempo de execução, mas precisa ser provado |
| Operação de dono (bootstrap, migrate, testes) atinge o Neon por engano | R29 e R30 |
| Bootstrap falha no Neon por mencionar atributos que um dono sem superusuário não pode alterar | R1 revisado e teste com dono que simula o `neondb_owner` |
| Sem `BYPASSRLS` no `neondb_owner`, a API antiga perde o piloto entre a 0082 e o deploy novo | Janela com `api` e `worker` parados (7.2, passo 4) |
| Push do código novo antes das migrations: a API nova sobe com o dono e o boot a recusa | Push ou deploy só no passo 8 de 7.2 |
| `isolationLevel`/`accessMode` sob contexto (`select set_config` tira snapshot: 25001) | `SET LOCAL` (R10); caso no C1 |
| Builder do Drizzle devolvido sem `await` a `runWithContext` roda sem contexto ou com o contexto externo (amplia empresas em silêncio) | `runWithContext` chama o `then` dentro do próprio contexto (R10); testes aninhados na Tarefa 1 e no C1 |
| Latência em produção: consulta avulsa com contexto tem +2 idas ao banco | Idas registradas no C4; pergunta P1 ao Pedro |
| postgres.js 3.4.9: conexão derrubada no meio de uma transação gera `TypeError` não tratado (`connection.js:255`) e derruba o processo; consulta avulsa sem transação só dá erro. Com D7, quase toda consulta com contexto vira transação | Pergunta P2 ao Pedro; sem mitigação nesta Spec |
