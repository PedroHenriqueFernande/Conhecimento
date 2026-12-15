# Conta Passos - RLS e privilégios do banco - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer API, Workers e WhatsApp Worker rodarem com roles de login sem privilégios administrativos (grupo `contapassos_app`), com RLS deny-by-default em todas as tabelas de `public`, validado integralmente no banco local antes de um rollout de produção com portões de confirmação do usuário.

**Architecture:** Duas migrations Prisma transacionais: M1 cria o grupo e os grants, incluindo default privileges; M2 liga o RLS e cria uma política `USING (true)` por tabela. Roles de login são criadas por script de operador, com senha vinda de entrada sem eco. Um único módulo de checagens de catálogo (`privilege-checks.ts`) é usado pelo CLI `verify-privileges` e pelos testes de integração (fitness function). O perfil Docker de teste passa a PostgreSQL 17 com owner não superuser que imita o `neondb_owner`, e a suíte roda com a role de runtime.

**Tech Stack:** PostgreSQL 17 (Neon em produção, Docker em teste) e 16 (Docker dev), Prisma 5.22 (Migrate, `db execute`, Client), Node 22, TypeScript 5 executado por `tsx`, Vitest 4, Docker Compose.

**Spec:** [[Conta Passos - RLS e privilégios do banco - Spec]] (`C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Conta Passos - RLS e privilégios do banco - Spec.md`), aprovada em 14/11/2026.

---

## Regras para quem executa

- Repositório: `C:\Users\pedro\Documents\GitHub\ContaPassos`. Comandos de backend rodam em `BackEnd/`; comandos de compose rodam na raiz do repositório. Os exemplos usam Git Bash.
- **Sem commits.** O usuário commita os releases. No fim de cada tarefa há um passo "Checkpoint: revisar diff (sem commit)". Nesse passo, rodar `git diff --stat` e `git status --short` e conferir que nenhum segredo entrou no diff, com a varredura: `git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo"`. Saída esperada: `sem segredo`.
- **Nenhum passo do Implementador conecta à produção ou à réplica.** É proibido ler ou imprimir `BackEnd/.env.main`. Somente a Etapa 8 toca produção, e ela é executada pelo usuário ou pela sessão principal, com confirmação explícita do usuário em cada portão.
- **Comandos proibidos** (Spec, 4.4):
  - `prisma migrate reset`;
  - `prisma db push`, com ou sem `--accept-data-loss` ou `--force-reset`;
  - `prisma migrate dev` fora do local;
  - `DROP TABLE`, `DROP SCHEMA` e `TRUNCATE`;
  - `DROP ROLE` de role em uso;
  - `REASSIGN OWNED` ou `DROP OWNED`;
  - `ALTER ... OWNER` em tabelas;
  - alterar atributos do `neondb_owner`;
  - criar roles pelo painel do Neon;
  - `FORCE ROW LEVEL SECURITY`.

  A única exceção é o `DROP DATABASE` do banco temporário criado pelo próprio teste T5/T6 dentro do container efêmero de teste (Tarefa 4.4).
- Não use `docker compose down -v` no perfil de dev (`conta-passos-db`): os volumes de dev têm dados locais. O perfil de teste usa tmpfs e pode ser recriado.
- **Nunca rodar `docker compose ... down` sem `-p contapassos-test`.** Sem o projeto, o `down` remove `conta-passos-db`, `pgadmin` e a rede do dev. Use `npm run test:docker:down`.
- Senhas de teste existem só no `docker-compose.yml` (perfil de teste, banco efêmero, porta não exposta). As senhas de dev são geradas em `BackEnd/.env.local` (gitignored).
- Se um resultado observado divergir do "Expected" de um passo que valida comportamento do PostgreSQL ou do Prisma (principalmente a Tarefa 4.4), pare e reporte como lacuna de planejamento. Não ajuste o teste para passar.

## Comandos de teste (referência)

| Objetivo | Comando (raiz do repo) | Esperado |
|---|---|---|
| Unitários | `cd BackEnd && npm test` | todos passam (a baseline é registrada na Tarefa 1.1) |
| TypeScript | `cd BackEnd && npx tsc --noEmit` | sem erros |
| Integração com banco (Docker, projeto isolado) | `cd BackEnd && npm run test:docker:up && npm run test:docker:migrate && npm run test:docker:integration` | todos passam |
| Derrubar o perfil de teste (não toca o dev) | `cd BackEnd && npm run test:docker:down` | só containers e rede de `contapassos-test` removidos |

## Etapas

| Etapa | Conteúdo | Tarefas |
|---|---|---|
| 1 | Infra de teste: baseline, PG17, owner não superuser, serviço de integração | 1.1 a 1.3 |
| 2 | Módulo de checagens, CLI `verify-privileges` e T1 (falhando) | 2.1 a 2.3 |
| 3 | M1 e `db:roles:ensure`; runtime no perfil de teste | 3.1 a 3.4 |
| 4 | M2, R2, T2, T3, T5 e T6 | 4.1 a 4.5 |
| 5 | Wrapper de env, guarda de produção, scripts npm, `setup-local-env` e `db:probe-login` | 5.1 a 5.5 |
| 6 | Validação no dev local: medição de M2 e smoke em modo mock | 6.1 a 6.3 |
| 7 | Documentação: ADR-017, convenção de migration e runbook | 7.1 a 7.3 |
| 8 | Runbook de produção (executado pelo usuário ou pela sessão principal, com portões) | 8.1 a 8.7 |

## File Structure

**Criar**

| Arquivo | Responsabilidade |
|---|---|
| `BackEnd/prisma/migrations/20261114120000_runtime_role_grants/migration.sql` | M1: cria o grupo `contapassos_app` e aplica grants, revogações e default privileges |
| `BackEnd/prisma/migrations/20261114121000_rls_deny_by_default/migration.sql` | M2: RLS e política `contapassos_app_acesso` nas 89 tabelas; `_prisma_migrations` com RLS e sem política |
| `BackEnd/prisma/rollback/20261114121000_rls_deny_by_default.down.sql` | R2: remove as políticas e desliga o RLS; mantém roles e grants |
| `BackEnd/src/scripts/db/privilege-checks.ts` | Única fonte das checagens de catálogo (modos `pre`, `schema` e `post`) e das constantes de nomes |
| `BackEnd/src/scripts/db/verify-privileges.ts` | CLI read-only que executa as checagens e imprime um relatório JSON sem segredos |
| `BackEnd/src/scripts/db/runtime-role-password.ts` | Regra de validação de senha das roles de login (entropia mínima do Neon) |
| `BackEnd/src/scripts/db/ensure-runtime-roles.ts` | CLI de operador: cria ou confere as roles de login e a associação ao grupo |
| `BackEnd/src/scripts/db/cli-output.ts` | Redação de credenciais em mensagens de CLI (`redactSecrets`, `describeError`) |
| `BackEnd/src/scripts/db/probe-login.ts` | CLI read-only: login de uma role de runtime e leitura de `eventos` (primário ou réplica) |
| `BackEnd/src/scripts/db/__tests__/cli-output.test.ts` | Unitário da redação |
| `BackEnd/src/scripts/db/__tests__/production-guard.test.ts` | Unitário (processo filho) da guarda de produção |
| `BackEnd/src/scripts/db/__tests__/run-with-env-file.test.ts` | Unitário (processo filho) do wrapper de env |
| `BackEnd/src/scripts/db/__tests__/runtime-role-password.test.ts` | Unitário da regra de senha |
| `BackEnd/src/scripts/db/__tests__/privilege-checks.test.ts` | Unitário de `readRlsMigrationTables` e `tableSetHash` |
| `BackEnd/src/scripts/db/__tests__/database-privileges.integration.test.ts` | T1 (catálogo), T2 (negativos do runtime), T3 (deny-by-default) |
| `BackEnd/src/scripts/db/__tests__/rls-migration-lifecycle.integration.test.ts` | T5 (R2) e T6 (falha por `lock_timeout`, `migrate resolve` e reaplicação) num banco temporário |
| `BackEnd/test-support/postgres-test/init/01-owner-role.sql` | Init do Postgres de teste: owner não superuser que imita o `neondb_owner` |
| `BackEnd/scripts/run-with-env-file.mjs` | Executa um comando com variáveis de um arquivo env (owner), sem exibir valores e sem herdar `NODE_ENV` do arquivo |
| `docs/architecture/adr-017-roles-de-runtime-e-rls-deny-by-default.md` | ADR das decisões D1 a D10 da Spec |
| `docs/operations/database-roles-runbook.md` | Runbook de operador: deploy de migrations, roles, verificação, rotação e rollback |

**Modificar**

| Arquivo | Mudança |
|---|---|
| `docker-compose.yml:1,46-118` | Âncora `x-backend-test-env` no topo; `postgres-test` em PG17 com init do owner; `migrate-test` como owner com `db:roles:ensure:local`; novo serviço `integration-test` |
| `BackEnd/package.json:6-46` | Scripts `db:verify-privileges`, `db:probe-login`, `db:roles:ensure:local`, `db:roles:ensure:production`, `db:verify-privileges:production`, `db:status:production`, `db:resolve-rolled-back:production`, `db:rollback-rls:production`; `db:deploy:production` passa a verificar no fim |
| `BackEnd/scripts/assert-production-database.mjs` | Recusa host local e exige a role owner em `DATABASE_URL`/`DIRECT_URL`; continua exigindo `NODE_ENV=production` explícito |
| `BackEnd/scripts/local-environment.mjs:1` | Exporta `localHosts` para reuso pela guarda de produção |
| `BackEnd/scripts/setup-local-env.mjs:29-61` | Gera senhas locais das roles; `DATABASE_URL` com `cp_api_v1`; `DIRECT_URL` com `postgres`; URLs locais para workers e WhatsApp; preserva a URL de notificação do modo real na chave `LOCAL_REAL_MERCADOPAGO_NOTIFICATION_URL` (Task 5.7) |
| `docs/operations/local-development.md` (seção Migrations) | Convenção de migration (RLS e política em toda tabela nova), roles locais e comandos novos |

Arquivos não alterados (lidos para encaixe): `BackEnd/src/config/database.ts`, `BackEnd/src/config/env.ts`, `BackEnd/vitest.config.ts`, `BackEnd/vitest.integration.config.ts`, `BackEnd/Dockerfile.test` e os testes de integração existentes, exceto a preparação de `identity-flows.integration.test.ts`, ajustada pela Task 1.4. O código da aplicação não muda.

Notas de encaixe verificadas:
- O pacote é CommonJS (`package.json` sem `"type"`). Os scripts TS novos não usam `import.meta`; caminhos são resolvidos por `process.cwd()`. Todas as execuções acontecem com cwd em `BackEnd/` (npm scripts, `WORKDIR /app` no Docker, raiz do Vitest).
- `tsconfig.json` inclui `src/**/*`, então os scripts em `src/scripts/db/` passam pelo `tsc`, como os de `src/scripts/` já existentes.
- `vitest.config.ts` exclui `*.integration.test.ts` e força `DATABASE_URL` desabilitada nos unitários; `vitest.integration.config.ts` roda `src/**/__tests__/**/*.integration.test.ts` sem paralelismo de arquivos.
- `presskit.integration.test.ts` exige armazenamento S3 compatível (`R2_PRIVATE_*`), que não existe no compose. Ele fica fora do serviço `integration-test` (`--exclude`). Limitação preexistente, registrada como desvio da Spec T4 na self-review.

## Etapa 1: Infraestrutura de teste (baseline, PG17, owner não superuser)

Comandos de teste da etapa: `cd BackEnd && npm test`; integração Docker (tabela de referência).

### Task 1.1: Serviço `integration-test` e baseline atual

Objetivo: registrar quais testes de integração passam **antes** de qualquer mudança de banco. Sem baseline, uma falha preexistente seria confundida com regressão de privilégio.

**Files:**
- Modify: `docker-compose.yml` (inserir o serviço depois do bloco `backend-test`, que termina antes de `k6:`)

- [x] **Step 1: Adicionar o serviço `integration-test`**

Inserir entre o fim de `backend-test` e a linha `  k6:`:

```yaml
  integration-test:
    build:
      context: ./BackEnd
      dockerfile: Dockerfile.test
    profiles: ["test"]
    environment:
      <<: *backend-test-env
      PORT: 4000
      DISABLE_WORKERS: "true"
    # presskit.integration exige armazenamento S3 compativel, ausente neste compose.
    command: ["npx", "vitest", "run", "--config", "vitest.integration.config.ts", "--exclude", "src/modules/presskit/**"]
    depends_on:
      migrate-test:
        condition: service_completed_successfully
      redis-test:
        condition: service_healthy
      mercadopago-mock-test:
        condition: service_healthy
```

- [x] **Step 2: Validar o compose**

Run (raiz): `docker compose -p contapassos-test --profile test config --quiet && echo compose-ok`
Expected: `compose-ok`

- [x] **Step 3: Rodar a baseline de integração (estado atual: PG16, superuser)**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build integration-test 2>&1 | tail -25
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected: resumo do Vitest com `Test Files` e `Tests`. Anotar no relatório da etapa os arquivos e testes que falham hoje, com a mensagem. Eles ficam como "falha preexistente" e não bloqueiam as etapas seguintes, desde que o mesmo conjunto se repita.

- [x] **Step 4: Baseline unitária**

Run: `cd BackEnd && npm test 2>&1 | tail -8`
Expected: resumo do Vitest; anotar a contagem de testes que passam e que falham.

- [x] **Step 5: Checkpoint: revisar diff (sem commit)**

Run: `git diff --stat && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: só `docker-compose.yml` alterado; `sem segredo`.

### Task 1.2: PostgreSQL 17, âncora de ambiente e owner não superuser

**Files:**
- Create: `BackEnd/test-support/postgres-test/init/01-owner-role.sql`
- Modify: `docker-compose.yml:1` (âncora no topo), `docker-compose.yml:46-55` (`postgres-test`), `docker-compose.yml:87-118` (`migrate-test`)

- [x] **Step 1: Criar o init do owner de teste**

`BackEnd/test-support/postgres-test/init/01-owner-role.sql`:

```sql
-- Imita o neondb_owner do Neon: dono do banco e das tabelas, sem SUPERUSER,
-- com BYPASSRLS, CREATEROLE e CREATEDB. Senha valida somente neste container efemero.
CREATE ROLE contapassos_owner LOGIN NOSUPERUSER CREATEDB CREATEROLE BYPASSRLS PASSWORD 'owner_test_local_only';
ALTER DATABASE contapassos_test OWNER TO contapassos_owner;
```

- [x] **Step 2: Mover o ambiente de teste para uma âncora de topo**

Substituir a primeira linha `services:` do `docker-compose.yml` pelo bloco abaixo. Os valores são os mesmos das linhas 93-114 atuais.

```yaml
x-backend-test-env: &backend-test-env
  NODE_ENV: test
  DATABASE_URL: postgresql://postgres:postgres_test@postgres-test:5432/contapassos_test
  DIRECT_URL: postgresql://postgres:postgres_test@postgres-test:5432/contapassos_test
  TEST_DATABASE_URL: postgresql://postgres:postgres_test@postgres-test:5432/contapassos_test
  REDIS_URL: redis://redis-test:6379
  RATE_LIMIT_REDIS_URL: redis://redis-test:6379
  RATE_LIMIT_KEY_SECRET: docker-test-rate-limit-secret-32-bytes-minimum
  JWT_SECRET: docker-test-jwt-secret-with-at-least-32-bytes
  JWT_ACCESS_SECRET: docker-test-access-secret-at-least-32-bytes
  JWT_REFRESH_SECRET: docker-test-refresh-secret-at-least-32-bytes
  RESEND_API_KEY: docker-test
  MERCADOPAGO_VALIDATE_CREDENTIALS_ON_BOOT: "false"
  PAYMENT_GATEWAY: mock
  MERCADOPAGO_MOCK_URL: http://mercadopago-mock-test:4010
  MERCADOPAGO_MOCK_TIMEOUT_MS: "250"
  PAYMENT_TOKEN_ENCRYPTION_KEYS: '{"v1":"BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc="}'
  PAYMENT_TOKEN_ENCRYPTION_ACTIVE_VERSION: v1
  ASYNC_CARD_ENABLED: "true"
  CARD_PAYMENT_BACKOFF_MS: "100"
  ALLOWED_ORIGINS: http://backend-test:4000,http://backend-load:4000,http://localhost:3000
  FRONTEND_URL: http://localhost:3000
  BACKEND_URL: http://backend-test:4000

services:
```

- [x] **Step 3: Atualizar `postgres-test` (linhas 46-55)**

```yaml
  postgres-test:
    image: postgres:17-alpine
    container_name: conta-passos-db-test
    profiles: ["test", "load"]
    environment:
      POSTGRES_DB: contapassos_test
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres_test
    volumes:
      - ./BackEnd/test-support/postgres-test/init:/docker-entrypoint-initdb.d:ro
    tmpfs:
      - /var/lib/postgresql/data
```
O bloco `healthcheck` existente permanece igual.

- [x] **Step 4: Atualizar `migrate-test` (linhas 87-118) para migrar como owner**

Substituir o bloco inteiro de `migrate-test` (a âncora sai daqui e passa ao topo):

```yaml
  migrate-test:
    build:
      context: ./BackEnd
      dockerfile: Dockerfile.test
    profiles: ["test", "load"]
    environment:
      <<: *backend-test-env
      DATABASE_URL: postgresql://contapassos_owner:owner_test_local_only@postgres-test:5432/contapassos_test
      DIRECT_URL: postgresql://contapassos_owner:owner_test_local_only@postgres-test:5432/contapassos_test
    command: ["npm", "run", "db:migrate:deploy"]
    depends_on:
      postgres-test:
        condition: service_healthy
```
`backend-test`, `backend-load` e `integration-test` já usam `<<: *backend-test-env` e continuam válidos.

- [x] **Step 5: Validar o compose**

Run (raiz): `docker compose -p contapassos-test --profile test --profile load config --quiet && echo compose-ok`
Expected: `compose-ok`

- [x] **Step 6: Subir, migrar e conferir a role e a propriedade das tabelas**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test up -d --wait postgres-test redis-test mercadopago-mock-test
docker compose -p contapassos-test --profile test run --rm --build migrate-test
docker compose -p contapassos-test --profile test exec postgres-test psql -U postgres -d contapassos_test -tAc "SELECT version()"
docker compose -p contapassos-test --profile test exec postgres-test psql -U postgres -d contapassos_test -tAc "SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname = 'contapassos_owner'"
docker compose -p contapassos-test --profile test exec postgres-test psql -U postgres -d contapassos_test -tAc "SELECT pg_get_userbyid(relowner), count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' GROUP BY 1"
```
Expected:
- `migrate-test` termina com `All migrations have been successfully applied.`;
- a versão começa com `PostgreSQL 17`;
- `contapassos_owner|f|t|t|t`;
- `contapassos_owner|90` (89 tabelas de negócio mais `_prisma_migrations`).

Se a contagem diferir de 90, listar com `SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY 1` e reportar a diferença antes de seguir, porque a lista de M2 depende disso.

- [x] **Step 7: Rodar a integração no PG17 com owner migrador**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build integration-test 2>&1 | tail -25
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected: o mesmo conjunto de resultados da baseline (Task 1.1, Step 3). Os testes ainda conectam como superuser; isso muda na Task 3.3.

- [x] **Step 8: Checkpoint: revisar diff (sem commit)**

Run: `git status --short && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: `docker-compose.yml` modificado e `BackEnd/test-support/postgres-test/` novo; `sem segredo`.

### Task 1.3: Isolar o perfil de teste do ambiente de dev

**Files:**
- Modify: `docker-compose.yml` (serviços `mercadopago-mock`, novo `mercadopago-mock-test`, âncora `x-backend-test-env`, `depends_on` de `backend-test`, `backend-load` e `integration-test`)
- Modify: `BackEnd/package.json` (scripts `test:docker:up`, `test:docker:migrate`, `test:docker:integration`, `test:docker:down`)

**Motivo:** `docker compose --profile test down` no projeto padrão remove também `conta-passos-db`, `pgadmin` (sem profile) e a rede `contapassos_default`, derrubando o dev. Os scripts `local:up`/`local:down` não mudam.

- [x] **Step 1: Aplicar as alterações A1 a A4 no `docker-compose.yml` e B no `package.json`** (texto exato no delta da Etapa 6).

- [x] **Step 2: Validar a configuração**

Run (raiz): `docker compose -p contapassos-test --profile test --profile load config --quiet && docker compose -f docker-compose.yml -f docker-compose.local.yml --profile local config --services`
Expected: sem erro; a segunda lista contém `mercadopago-mock` e não contém `mercadopago-mock-test`.

- [x] **Step 3: Recuperar o dev atual (sem apagar volumes)**

Run (raiz): `docker compose -f docker-compose.yml -f docker-compose.local.yml --profile local up -d --wait postgres app-redis bullmq-redis`
Expected: `conta-passos-db`, `conta-passos-app-redis` e `conta-passos-bullmq-redis` Up (healthy). Nunca usar `-v`. Se o `up` acusar conflito de nome com um container `conta-passos-mercadopago-mock` antigo do perfil de teste, remova só esse: `docker rm -f conta-passos-mercadopago-mock`.

- [x] **Step 4: Teste de não regressão do teardown (com o dev de pé)**

Run (BackEnd): `npm run test:docker:integration; npm run test:docker:down; docker ps --format "{{.Names}} {{.Status}}"; docker exec conta-passos-app-redis redis-cli ping; docker exec conta-passos-bullmq-redis redis-cli ping; docker exec conta-passos-db pg_isready -U postgres`
Expected: a suíte passa; `docker ps` ainda lista `conta-passos-db`, `conta-passos-app-redis` e `conta-passos-bullmq-redis` Up e nenhum container com prefixo `contapassos-test-`; os dois `ping` respondem `PONG`; `pg_isready` responde `accepting connections`. O usuário `postgres` é o do `docker-compose.yml:31`.

- [x] **Step 5: Conferir que `local:up`/`local:down` não mudaram**

Run (BackEnd): `git diff -U0 -- package.json | grep -E '^[-+].*"local:(up|down)"' || echo local-inalterado`
Expected: `local-inalterado`.

- [x] **Step 6: Checkpoint: revisar diff (sem commit)**

## Etapa 2: Módulo de checagens, `verify-privileges` e T1 (falhando)

Comandos de teste da etapa: `cd BackEnd && npx vitest run src/scripts/db/__tests__/privilege-checks.test.ts`; `npx tsc --noEmit`; integração Docker só do T1 (Task 2.2, Step 4).

### Task 2.1: Constantes, parser da lista de M2 e hash do conjunto de tabelas

**Files:**
- Create: `BackEnd/src/scripts/db/privilege-checks.ts`
- Test: `BackEnd/src/scripts/db/__tests__/privilege-checks.test.ts`

- [x] **Step 1: Escrever o teste que falha**

`BackEnd/src/scripts/db/__tests__/privilege-checks.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { MIGRATIONS_TABLE, parseRlsMigrationTables, tableSetHash } from '../privilege-checks.js';

describe('parseRlsMigrationTables', () => {
  it('extrai as tabelas com ENABLE ROW LEVEL SECURITY, ordena e remove a tabela do Prisma', () => {
    const sql = [
      'BEGIN;',
      'ALTER TABLE "usuarios" ENABLE ROW LEVEL SECURITY;',
      'CREATE POLICY contapassos_app_acesso ON "usuarios" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);',
      'ALTER TABLE "admin_accesses" ENABLE ROW LEVEL SECURITY;',
      `ALTER TABLE "${MIGRATIONS_TABLE}" ENABLE ROW LEVEL SECURITY;`,
      'COMMIT;',
    ].join('\n');
    expect(parseRlsMigrationTables(sql)).toEqual(['admin_accesses', 'usuarios']);
  });

  it('ignora linhas comentadas ou com outro comando', () => {
    const sql = '-- ALTER TABLE "x" ENABLE ROW LEVEL SECURITY;\nALTER TABLE "y" DISABLE ROW LEVEL SECURITY;';
    expect(parseRlsMigrationTables(sql)).toEqual([]);
  });
});

describe('tableSetHash', () => {
  it('independe da ordem de entrada', () => {
    expect(tableSetHash(['b', 'a'])).toBe(tableSetHash(['a', 'b']));
  });

  it('muda quando o conjunto muda', () => {
    expect(tableSetHash(['a', 'b'])).not.toBe(tableSetHash(['a', 'b', 'c']));
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/privilege-checks.test.ts`
Expected: FAIL com `Failed to resolve import "../privilege-checks.js"` (ou `Cannot find module`).

- [x] **Step 3: Implementação mínima**

`BackEnd/src/scripts/db/privilege-checks.ts` (versão inicial; a Task 2.2 acrescenta as checagens):

```ts
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

// Nomes fixados pela Spec "Conta Passos - RLS e privilegios do banco" (D2, D3, D6).
export const RUNTIME_GROUP = 'contapassos_app';
export const RUNTIME_LOGIN_ROLES = ['cp_api_v1', 'cp_workers_v1', 'cp_whatsapp_v1'] as const;
export const RLS_POLICY_NAME = 'contapassos_app_acesso';
export const MIGRATIONS_TABLE = '_prisma_migrations';
export const RLS_MIGRATION_NAME = '20261114121000_rls_deny_by_default';

export function parseRlsMigrationTables(sql: string): string[] {
  const names = [...sql.matchAll(/^ALTER TABLE "([^"]+)" ENABLE ROW LEVEL SECURITY;$/gm)].map((match) => match[1]);
  return [...new Set(names)].filter((name) => name !== MIGRATIONS_TABLE).sort();
}

// Execucoes acontecem sempre com cwd em BackEnd/ (npm scripts, WORKDIR /app no Docker, raiz do Vitest).
export function readRlsMigrationTables(cwd: string = process.cwd()): string[] {
  const file = path.join(cwd, 'prisma', 'migrations', RLS_MIGRATION_NAME, 'migration.sql');
  if (!existsSync(file)) throw new Error(`Migration de RLS nao encontrada: prisma/migrations/${RLS_MIGRATION_NAME}`);
  return parseRlsMigrationTables(readFileSync(file, 'utf8'));
}

export function tableSetHash(tables: readonly string[]): string {
  return createHash('sha256').update([...tables].sort().join('\n')).digest('hex');
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/privilege-checks.test.ts`
Expected: PASS, 4 testes.

- [x] **Step 5: Checkpoint: revisar diff (sem commit)**

Run: `git status --short`
Expected: os dois arquivos novos em `BackEnd/src/scripts/db/`.

### Task 2.2: Checagens de catálogo e T1 (fica falhando até a Etapa 4)

**Files:**
- Modify: `BackEnd/src/scripts/db/privilege-checks.ts` (arquivo inteiro)
- Test: `BackEnd/src/scripts/db/__tests__/database-privileges.integration.test.ts`

- [x] **Step 1: Escrever o T1**

`BackEnd/src/scripts/db/__tests__/database-privileges.integration.test.ts` (versão inicial; a Task 4.3 substitui o arquivo inteiro incluindo T2 e T3):

```ts
import { afterAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { runPrivilegeChecks } from '../privilege-checks.js';

const runtimeUrl = process.env.TEST_DATABASE_URL;
const suite = runtimeUrl ? describe : describe.skip;
const runtime = runtimeUrl ? new PrismaClient({ datasourceUrl: runtimeUrl }) : null;
const PROBE_ROLE = 'cp_teste_sem_politica';

suite('T1: catalogo de privilegios (fitness function)', () => {
  afterAll(async () => {
    await runtime?.$disconnect();
  });

  it('a suite conecta como cp_api_v1', async () => {
    const [row] = await runtime!.$queryRaw<{ user: string }[]>`SELECT current_user::text AS "user"`;
    expect(row.user).toBe('cp_api_v1');
  });

  it('o catalogo cumpre a Spec no modo post', async () => {
    const report = await runPrivilegeChecks(runtime!, { mode: 'post', allowedGrantees: [PROBE_ROLE] });
    expect(report.checks.filter((check) => !check.ok)).toEqual([]);
    expect(report.tables.count).toBe(89);
    expect(report.tables.rlsEnabled).toBe(90);
  });
});
```

- [x] **Step 2: Rodar o typecheck e ver falhar**

Run: `cd BackEnd && npx tsc --noEmit`
Expected: FAIL com `Module '"../privilege-checks.js"' has no exported member 'runPrivilegeChecks'`.

- [x] **Step 3: Implementar as checagens (substituir o arquivo inteiro)**

`BackEnd/src/scripts/db/privilege-checks.ts`:

```ts
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Prisma } from '@prisma/client';

// Nomes fixados pela Spec "Conta Passos - RLS e privilegios do banco" (D2, D3, D6).
export const RUNTIME_GROUP = 'contapassos_app';
export const RUNTIME_LOGIN_ROLES = ['cp_api_v1', 'cp_workers_v1', 'cp_whatsapp_v1'] as const;
export const RLS_POLICY_NAME = 'contapassos_app_acesso';
export const MIGRATIONS_TABLE = '_prisma_migrations';
export const RLS_MIGRATION_NAME = '20261114121000_rls_deny_by_default';

// pre: antes de M1/M2 (rodar como owner). schema: depois das migrations. post: schema + roles de login.
export type CheckMode = 'pre' | 'schema' | 'post';
export type CheckResult = { id: string; ok: boolean; detail: string[] };
export type PrivilegeReport = {
  mode: CheckMode;
  database: string;
  currentUser: string;
  owner: string | null;
  ok: boolean;
  tables: { count: number; sha256: string; rlsEnabled: number };
  checks: CheckResult[];
};
export type CheckOptions = { mode: CheckMode; loginRoles?: readonly string[]; allowedGrantees?: readonly string[] };
export type CatalogClient = Pick<Prisma.TransactionClient, '$queryRaw'>;

const PRIVILEGED_ATTRIBUTES = ['rolsuper', 'rolbypassrls', 'rolcreaterole', 'rolcreatedb', 'rolreplication'] as const;
type RoleRow = { rolname: string; rolcanlogin: boolean } & Record<(typeof PRIVILEGED_ATTRIBUTES)[number], boolean>;

export function parseRlsMigrationTables(sql: string): string[] {
  const names = [...sql.matchAll(/^ALTER TABLE "([^"]+)" ENABLE ROW LEVEL SECURITY;$/gm)].map((match) => match[1]);
  return [...new Set(names)].filter((name) => name !== MIGRATIONS_TABLE).sort();
}

// Execucoes acontecem sempre com cwd em BackEnd/ (npm scripts, WORKDIR /app no Docker, raiz do Vitest).
export function readRlsMigrationTables(cwd: string = process.cwd()): string[] {
  const file = path.join(cwd, 'prisma', 'migrations', RLS_MIGRATION_NAME, 'migration.sql');
  if (!existsSync(file)) throw new Error(`Migration de RLS nao encontrada: prisma/migrations/${RLS_MIGRATION_NAME}`);
  return parseRlsMigrationTables(readFileSync(file, 'utf8'));
}

export function tableSetHash(tables: readonly string[]): string {
  return createHash('sha256').update([...tables].sort().join('\n')).digest('hex');
}

const result = (id: string, detail: string[]): CheckResult => ({ id, ok: detail.length === 0, detail });
const privilegedAttributes = (row: RoleRow): string[] => PRIVILEGED_ATTRIBUTES.filter((attribute) => row[attribute]);

async function roleRow(db: CatalogClient, name: string): Promise<RoleRow | null> {
  const rows = await db.$queryRaw<RoleRow[]>`
    SELECT rolname::text AS rolname, rolcanlogin, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication
    FROM pg_roles WHERE rolname = ${name}`;
  return rows[0] ?? null;
}

async function businessTables(db: CatalogClient): Promise<string[]> {
  const rows = await db.$queryRaw<{ relname: string }[]>`
    SELECT c.relname::text AS relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname <> ${MIGRATIONS_TABLE}`;
  return rows.map((row) => row.relname).sort();
}

async function migrationsOwner(db: CatalogClient): Promise<string | null> {
  const rows = await db.$queryRaw<{ owner: string }[]>`
    SELECT pg_get_userbyid(c.relowner)::text AS owner
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = ${MIGRATIONS_TABLE}`;
  return rows[0]?.owner ?? null;
}

function checkGroup(row: RoleRow | null): CheckResult {
  if (!row) return result('grupo', [`${RUNTIME_GROUP} nao existe`]);
  const detail = privilegedAttributes(row).map((attribute) => `${RUNTIME_GROUP} tem ${attribute}`);
  if (row.rolcanlogin) detail.push(`${RUNTIME_GROUP} tem LOGIN`);
  return result('grupo', detail);
}

async function checkTables(db: CatalogClient): Promise<CheckResult> {
  const rows = await db.$queryRaw<{ relname: string; rls: boolean; has_policy: boolean; has_dml: boolean }[]>`
    SELECT c.relname::text AS relname,
           c.relrowsecurity AS rls,
           EXISTS (
             SELECT 1 FROM pg_policies p
             WHERE p.schemaname = 'public' AND p.tablename = c.relname AND p.policyname = ${RLS_POLICY_NAME}
               AND p.cmd = 'ALL' AND p.permissive = 'PERMISSIVE'
               AND p.roles = ARRAY[${RUNTIME_GROUP}]::name[]
               AND p.qual = 'true' AND p.with_check = 'true'
           ) AS has_policy,
           (has_table_privilege(${RUNTIME_GROUP}, c.oid, 'SELECT')
             AND has_table_privilege(${RUNTIME_GROUP}, c.oid, 'INSERT')
             AND has_table_privilege(${RUNTIME_GROUP}, c.oid, 'UPDATE')
             AND has_table_privilege(${RUNTIME_GROUP}, c.oid, 'DELETE')) AS has_dml
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname <> ${MIGRATIONS_TABLE}`;
  const detail: string[] = rows.length === 0 ? ['nenhuma tabela de negocio em public'] : [];
  for (const row of rows) {
    if (!row.rls) detail.push(`${row.relname}: RLS desligado`);
    if (!row.has_policy) detail.push(`${row.relname}: sem politica ${RLS_POLICY_NAME} (FOR ALL TO ${RUNTIME_GROUP} USING true WITH CHECK true)`);
    if (!row.has_dml) detail.push(`${row.relname}: ${RUNTIME_GROUP} sem SELECT/INSERT/UPDATE/DELETE`);
  }
  return result('tabelas', detail.sort());
}

async function checkUnexpectedPolicies(db: CatalogClient): Promise<CheckResult> {
  const rows = await db.$queryRaw<{ tablename: string; policyname: string }[]>`
    SELECT tablename::text AS tablename, policyname::text AS policyname
    FROM pg_policies WHERE schemaname = 'public' AND policyname <> ${RLS_POLICY_NAME}`;
  return result('politicas-inesperadas', rows.map((row) => `${row.tablename}: politica ${row.policyname}`).sort());
}

async function checkMigrationsTable(db: CatalogClient): Promise<CheckResult> {
  const rows = await db.$queryRaw<{ rls: boolean; policies: number; group_access: boolean }[]>`
    SELECT c.relrowsecurity AS rls,
           (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = ${MIGRATIONS_TABLE}) AS policies,
           has_table_privilege(${RUNTIME_GROUP}, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') AS group_access
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = ${MIGRATIONS_TABLE}`;
  const row = rows[0];
  if (!row) return result('prisma-migrations', [`${MIGRATIONS_TABLE} nao existe`]);
  const detail: string[] = [];
  if (!row.rls) detail.push(`${MIGRATIONS_TABLE}: RLS desligado`);
  if (row.policies > 0) detail.push(`${MIGRATIONS_TABLE}: ${row.policies} politica(s); esperado nenhuma`);
  if (row.group_access) detail.push(`${MIGRATIONS_TABLE}: ${RUNTIME_GROUP} tem privilegio`);
  return result('prisma-migrations', detail);
}

async function checkSequences(db: CatalogClient): Promise<CheckResult> {
  const rows = await db.$queryRaw<{ relname: string; ok: boolean }[]>`
    SELECT c.relname::text AS relname,
           (has_sequence_privilege(${RUNTIME_GROUP}, c.oid, 'USAGE') AND has_sequence_privilege(${RUNTIME_GROUP}, c.oid, 'SELECT')) AS ok
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'S'`;
  return result('sequences', rows.filter((row) => !row.ok).map((row) => `${row.relname}: ${RUNTIME_GROUP} sem USAGE/SELECT`));
}

async function checkDefaultPrivileges(db: CatalogClient, owner: string | null): Promise<CheckResult> {
  if (!owner) return result('default-privileges', ['owner das migrations desconhecido']);
  const rows = await db.$queryRaw<{ objtype: string; privilege: string }[]>`
    SELECT d.defaclobjtype::text AS objtype, a.privilege_type::text AS privilege
    FROM pg_default_acl d
    JOIN pg_namespace n ON n.oid = d.defaclnamespace AND n.nspname = 'public'
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE pg_get_userbyid(d.defaclrole)::text = ${owner} AND pg_get_userbyid(a.grantee)::text = ${RUNTIME_GROUP}`;
  const granted = new Set(rows.map((row) => `${row.objtype}:${row.privilege}`));
  const expected = ['r:SELECT', 'r:INSERT', 'r:UPDATE', 'r:DELETE', 'S:USAGE', 'S:SELECT'];
  return result('default-privileges', expected.filter((item) => !granted.has(item)).map((item) => `default privileges de ${owner} sem ${item} para ${RUNTIME_GROUP}`));
}

async function checkSchema(db: CatalogClient): Promise<CheckResult> {
  const [row] = await db.$queryRaw<{ usage: boolean; can_create: boolean; public_create: boolean }[]>`
    SELECT has_schema_privilege(${RUNTIME_GROUP}, 'public', 'USAGE') AS usage,
           has_schema_privilege(${RUNTIME_GROUP}, 'public', 'CREATE') AS can_create,
           has_schema_privilege('public', 'public', 'CREATE') AS public_create`;
  const detail: string[] = [];
  if (!row.usage) detail.push(`${RUNTIME_GROUP} sem USAGE em public`);
  if (row.can_create) detail.push(`${RUNTIME_GROUP} pode criar objetos em public`);
  if (row.public_create) detail.push('PUBLIC pode criar objetos em public');
  return result('schema', detail);
}

async function checkForeignGrantees(db: CatalogClient, allowed: ReadonlySet<string>): Promise<CheckResult> {
  const rows = await db.$queryRaw<{ grantee: string }[]>`
    SELECT DISTINCT CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee)::text END AS grantee
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
    CROSS JOIN LATERAL aclexplode(c.relacl) a
    WHERE c.relkind IN ('r', 'p', 'v', 'm', 'S') AND a.grantee <> c.relowner`;
  return result('roles-estranhas', rows.map((row) => row.grantee).filter((name) => !allowed.has(name)).sort().map((name) => `${name} tem privilegio em objetos de public`));
}

async function checkLoginRoles(db: CatalogClient, roles: readonly string[]): Promise<CheckResult> {
  const detail: string[] = [];
  const [{ neon }] = await db.$queryRaw<{ neon: boolean }[]>`SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'neon_superuser') AS neon`;
  for (const name of roles) {
    const row = await roleRow(db, name);
    if (!row) {
      detail.push(`${name} nao existe`);
      continue;
    }
    if (!row.rolcanlogin) detail.push(`${name} sem LOGIN`);
    for (const attribute of privilegedAttributes(row)) detail.push(`${name} tem ${attribute}`);
    const [state] = await db.$queryRaw<{ inherits: boolean; can_create: boolean; owned: number }[]>`
      SELECT pg_has_role(${name}, ${RUNTIME_GROUP}, 'USAGE') AS inherits,
             has_schema_privilege(${name}, 'public', 'CREATE') AS can_create,
             ((SELECT count(*) FROM pg_class WHERE relowner = r.oid)
               + (SELECT count(*) FROM pg_namespace WHERE nspowner = r.oid)
               + (SELECT count(*) FROM pg_proc WHERE proowner = r.oid))::int AS owned
      FROM pg_roles r WHERE r.rolname = ${name}`;
    if (!state.inherits) detail.push(`${name} nao herda ${RUNTIME_GROUP}`);
    if (state.can_create) detail.push(`${name} pode criar objetos em public`);
    if (state.owned > 0) detail.push(`${name} e dono de ${state.owned} objeto(s)`);
    if (neon) {
      const [membership] = await db.$queryRaw<{ member: boolean }[]>`SELECT pg_has_role(${name}, 'neon_superuser', 'MEMBER') AS member`;
      if (membership.member) detail.push(`${name} pertence a neon_superuser`);
    }
  }
  return result('roles-de-login', detail);
}

function compareTableSet(actual: readonly string[], expected: readonly string[]): CheckResult {
  const actualSet = new Set(actual);
  const expectedSet = new Set(expected);
  const detail = [
    ...expected.filter((name) => !actualSet.has(name)).map((name) => `tabela da migration ausente no banco: ${name}`),
    ...actual.filter((name) => !expectedSet.has(name)).map((name) => `tabela do banco ausente da migration: ${name}`),
  ];
  return result('pre-conjunto-de-tabelas', detail);
}

export async function runPrivilegeChecks(db: CatalogClient, options: CheckOptions): Promise<PrivilegeReport> {
  const [context] = await db.$queryRaw<{ database: string; current_user: string }[]>`
    SELECT current_database()::text AS database, current_user::text AS current_user`;
  const owner = await migrationsOwner(db);
  const tables = await businessTables(db);
  const [{ rls }] = await db.$queryRaw<{ rls: number }[]>`
    SELECT count(*)::int AS rls FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relrowsecurity`;
  const allowed = new Set<string>([RUNTIME_GROUP, ...(options.allowedGrantees ?? [])]);
  const checks: CheckResult[] = [];

  if (options.mode === 'pre') {
    checks.push(result('pre-owner', context.current_user === owner ? [] : [`conectado como ${context.current_user}; owner das migrations e ${owner ?? 'desconhecido'}`]));
    checks.push(compareTableSet(tables, readRlsMigrationTables()));
    checks.push(await checkForeignGrantees(db, allowed));
  } else {
    const group = await roleRow(db, RUNTIME_GROUP);
    checks.push(checkGroup(group));
    if (group) {
      checks.push(await checkTables(db));
      checks.push(await checkUnexpectedPolicies(db));
      checks.push(await checkMigrationsTable(db));
      checks.push(await checkSequences(db));
      checks.push(await checkDefaultPrivileges(db, owner));
      checks.push(await checkSchema(db));
      checks.push(await checkForeignGrantees(db, allowed));
      if (options.mode === 'post') checks.push(await checkLoginRoles(db, options.loginRoles ?? RUNTIME_LOGIN_ROLES));
    }
  }

  return {
    mode: options.mode,
    database: context.database,
    currentUser: context.current_user,
    owner,
    ok: checks.every((check) => check.ok),
    tables: { count: tables.length, sha256: tableSetHash(tables), rlsEnabled: rls },
    checks,
  };
}
```

Notas para o Implementador:
- Toda coluna `name` do catálogo é convertida para `::text`. O Prisma pode não desserializar o tipo `name` em `$queryRaw`.
- O catálogo (`pg_class`, `pg_policies`, `pg_default_acl`, `pg_roles`) e as funções `has_*_privilege` e `pg_has_role` funcionam para qualquer role. Por isso o T1 roda como `cp_api_v1`.
- Se o grupo não existe, as demais checagens não são executadas, porque `has_table_privilege` falharia com "role does not exist".

- [x] **Step 4: Typecheck e unitários**

Run: `cd BackEnd && npx tsc --noEmit && npx vitest run src/scripts/db/__tests__/privilege-checks.test.ts`
Expected: tsc sem erros; 4 testes PASS.

- [x] **Step 5: Rodar o T1 no Docker e ver falhar pelos motivos esperados**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/scripts/db/__tests__/database-privileges.integration.test.ts 2>&1 | tail -40
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected: FAIL nos 2 testes:
- `expected 'postgres' to be 'cp_api_v1'`;
- a lista de falhas contém `{ id: 'grupo', ok: false, detail: [ 'contapassos_app nao existe' ] }`.

Esse é o estado esperado: o T1 passa só no fim da Etapa 4.

- [x] **Step 6: Checkpoint: revisar diff (sem commit)**

Run: `git status --short && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: arquivos novos em `BackEnd/src/scripts/db/`; `sem segredo`.

### Task 2.3: Saída sem segredos e CLI `verify-privileges`

**Files:**
- Create: `BackEnd/src/scripts/db/cli-output.ts`
- Create: `BackEnd/src/scripts/db/verify-privileges.ts`
- Test: `BackEnd/src/scripts/db/__tests__/cli-output.test.ts`
- Modify: `BackEnd/package.json:18` (inserir script depois de `"db:status"`)

- [x] **Step 1: Escrever o teste que falha**

`BackEnd/src/scripts/db/__tests__/cli-output.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { redactSecrets } from '../cli-output.js';

describe('redactSecrets', () => {
  it('remove credenciais de connection strings', () => {
    expect(redactSecrets('falha em postgresql://usuario:senha123@host:5432/db')).toBe('falha em postgresql://***@host:5432/db');
    expect(redactSecrets('postgres://a:b@h/d e postgresql://c:d@h/d')).toBe('postgresql://***@h/d e postgresql://***@h/d');
  });

  it('remove valores sensiveis informados', () => {
    expect(redactSecrets("CREATE ROLE x PASSWORD 'Segredo-Forte-123'", ['Segredo-Forte-123'])).toBe("CREATE ROLE x PASSWORD '***'");
  });

  it('ignora valores vazios', () => {
    expect(redactSecrets('texto', [''])).toBe('texto');
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/cli-output.test.ts`
Expected: FAIL com `Failed to resolve import "../cli-output.js"`.

- [x] **Step 3: Implementar `cli-output.ts`**

```ts
// Saida de CLIs de operador: nunca exibir credenciais (Spec, secao 4.1).
export function redactSecrets(text: string, secrets: readonly string[] = []): string {
  let output = text.replace(/postgres(?:ql)?:\/\/[^@\s]+@/g, 'postgresql://***@');
  for (const secret of secrets) {
    if (secret) output = output.split(secret).join('***');
  }
  return output;
}

export function describeError(error: unknown, secrets: readonly string[] = []): string {
  const code = (error as { code?: unknown }).code;
  const message = error instanceof Error ? error.message : String(error);
  return redactSecrets(`${typeof code === 'string' ? `${code}: ` : ''}${message}`, secrets);
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/cli-output.test.ts`
Expected: PASS, 3 testes.

- [x] **Step 5: Implementar o CLI `verify-privileges.ts`**

`BackEnd/src/scripts/db/verify-privileges.ts`:

```ts
import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { describeError } from './cli-output.js';
import { RUNTIME_LOGIN_ROLES, runPrivilegeChecks, type CheckMode } from './privilege-checks.js';

// Somente leitura: transacao READ ONLY com statement_timeout. Conecta por DIRECT_URL (owner) ou DATABASE_URL.
const MODES: readonly CheckMode[] = ['pre', 'schema', 'post'];

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

function listArg(name: string): string[] | undefined {
  return argValue(name)?.split(',').map((item) => item.trim()).filter(Boolean);
}

async function main(): Promise<number> {
  const mode = argValue('expect') as CheckMode | undefined;
  if (!mode || !MODES.includes(mode)) {
    console.error('Uso: npm run db:verify-privileges -- --expect=pre|schema|post [--login-roles=a,b] [--allow-grantee=x,y]');
    return 2;
  }
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) {
    console.error('[verify-privileges] DIRECT_URL ou DATABASE_URL nao configurada');
    return 2;
  }
  const db = new PrismaClient({ datasourceUrl: url, log: [] });
  try {
    const report = await db.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '10000ms'");
        return runPrivilegeChecks(tx, {
          mode,
          loginRoles: listArg('login-roles') ?? [...RUNTIME_LOGIN_ROLES],
          allowedGrantees: listArg('allow-grantee') ?? [],
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30_000 },
    );
    console.log(JSON.stringify(report, null, 2));
    return report.ok ? 0 : 1;
  } finally {
    await db.$disconnect();
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(`[verify-privileges] falha: ${describeError(error)}`);
    process.exitCode = 2;
  });
```

Códigos de saída: `0` aprovado, `1` alguma checagem falhou (relatório impresso), `2` erro de uso ou de conexão.

- [x] **Step 6: Registrar o script npm**

Em `BackEnd/package.json`, logo depois da linha `"db:status": "prisma migrate status",`, inserir:

```json
    "db:verify-privileges": "tsx src/scripts/db/verify-privileges.ts",
```

- [x] **Step 7: Rodar contra o banco de teste (owner, sem M1) e ver o relatório de falha**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test up -d --wait postgres-test
docker compose -p contapassos-test --profile test run --rm --build migrate-test sh -c "npm run db:migrate:deploy && npm run db:verify-privileges -- --expect=schema; echo exit=\$?"
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected: JSON com `"currentUser": "contapassos_owner"`, `"owner": "contapassos_owner"`, `"ok": false`, check `grupo` com `contapassos_app nao existe`, e a última linha `exit=1`. Nenhuma URL ou senha na saída.

- [x] **Step 8: Typecheck e checkpoint (sem commit)**

Run: `cd BackEnd && npx tsc --noEmit && git status --short && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: tsc sem erros; `sem segredo`.

## Etapa 3: M1 e `db:roles:ensure`; runtime no perfil de teste

Comandos de teste da etapa: `cd BackEnd && npx vitest run src/scripts/db/__tests__`; `npx tsc --noEmit`; integração Docker completa (Task 3.4).

### Task 3.1: Migration M1 (grupo, grants e default privileges)

**Files:**
- Create: `BackEnd/prisma/migrations/20261114120000_runtime_role_grants/migration.sql`

Antes de criar: rode `ls BackEnd/prisma/migrations | tail -3`. Se existir migration com timestamp maior ou igual a `20261114120000` (por exemplo, a do achado 2), use timestamps posteriores a ela para M1 e M2, mantendo a ordem M1 < M2. Atualize `RLS_MIGRATION_NAME` em `privilege-checks.ts` e todas as menções a `20261114121000_rls_deny_by_default` neste Plan (Tasks 4.2, 4.4, 5.3, 6.1, 6.2, 7.3 e Etapa 8).

- [x] **Step 1: Criar M1**

`BackEnd/prisma/migrations/20261114120000_runtime_role_grants/migration.sql`:

```sql
-- M1: grupo de runtime e grants. Spec: Conta Passos - RLS e privilegios do banco (secao 4.1).
-- Deve ser aplicada pela role owner do ambiente: os default privileges valem para quem executa.
-- Prisma Migrate nao envolve a migration em transacao; BEGIN/COMMIT explicitos garantem tudo ou nada.
BEGIN;

-- Roles sao globais no cluster (dev, shadow database e testes compartilham): criacao idempotente.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'contapassos_app') THEN
    CREATE ROLE contapassos_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO contapassos_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO contapassos_app;
REVOKE ALL ON TABLE "_prisma_migrations" FROM contapassos_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO contapassos_app;

-- Sem FOR ROLE: vale para a role que executa a migration (owner do ambiente).
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO contapassos_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO contapassos_app;

COMMIT;
```

- [x] **Step 2: Aplicar no banco de teste e verificar o modo `schema`**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test up -d --wait postgres-test
docker compose -p contapassos-test --profile test run --rm --build migrate-test sh -c "npm run db:migrate:deploy && npm run db:verify-privileges -- --expect=schema; echo exit=\$?"
```
Expected:
- `Applying migration 20261114120000_runtime_role_grants`;
- relatório com `ok: true` em `grupo`, `default-privileges`, `schema`, `sequences`, `roles-estranhas` e `politicas-inesperadas`;
- `ok: false` em `tabelas` (todas com `RLS desligado` e `sem politica`) e em `prisma-migrations` (`RLS desligado`);
- `exit=1`.

- [x] **Step 3: Reaplicar para provar idempotência**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build migrate-test npm run db:migrate:deploy
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected: `No pending migrations to apply.`

- [x] **Step 4: Checkpoint: revisar diff (sem commit)**

Run: `git status --short && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: diretório da migration M1 novo; `sem segredo`.

### Task 3.2: Regra de senha das roles de login

**Files:**
- Create: `BackEnd/src/scripts/db/runtime-role-password.ts`
- Test: `BackEnd/src/scripts/db/__tests__/runtime-role-password.test.ts`

- [x] **Step 1: Escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { passwordEnvKey, validateRuntimeRolePassword } from '../runtime-role-password.js';

describe('validateRuntimeRolePassword', () => {
  it('aceita senha forte com caracteres seguros para URL', () => {
    expect(validateRuntimeRolePassword('TestApiRuntime-2026-local-only-x9Q')).toBeNull();
  });

  it('recusa senha curta', () => {
    expect(validateRuntimeRolePassword('Curta-123')).toMatch(/32 a 128/);
  });

  it('recusa caracteres que exigem codificacao na URL', () => {
    expect(validateRuntimeRolePassword('Senha-com-arroba@e-dois-pontos:2026xyzw')).toMatch(/32 a 128/);
  });

  it('exige ao menos 3 classes de caracteres', () => {
    expect(validateRuntimeRolePassword('somenteletrasminusculassemnadamaisaqui')).toMatch(/3 classes/);
  });

  it('recusa o mesmo caractere 3 vezes seguidas', () => {
    expect(validateRuntimeRolePassword('Senha-Forte-2026-aaa-com-repeticao-xyz')).toMatch(/3 vezes/);
  });
});

describe('passwordEnvKey', () => {
  it('deriva a variavel de ambiente da role', () => {
    expect(passwordEnvKey('cp_api_v1')).toBe('CP_API_V1_PASSWORD');
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/runtime-role-password.test.ts`
Expected: FAIL com `Failed to resolve import "../runtime-role-password.js"`.

- [x] **Step 3: Implementar**

`BackEnd/src/scripts/db/runtime-role-password.ts`:

```ts
// Senhas das roles de login (Spec, D5). O Neon exige entropia minima de 60 bits; 32+ caracteres
// de um alfabeto de 66 simbolos com 3 classes supera isso com folga. Alfabeto restrito aos
// caracteres nao reservados de URL, para a senha entrar em DATABASE_URL sem codificacao.
const ALLOWED = /^[A-Za-z0-9._~-]{32,128}$/;
const CLASSES = [/[a-z]/, /[A-Z]/, /[0-9]/, /[._~-]/];

export function validateRuntimeRolePassword(password: string): string | null {
  if (!ALLOWED.test(password)) return 'senha deve ter de 32 a 128 caracteres entre A-Z, a-z, 0-9, ".", "_", "~" e "-"';
  if (CLASSES.filter((pattern) => pattern.test(password)).length < 3) return 'senha deve combinar ao menos 3 classes de caracteres';
  if (/(.)\1\1/.test(password)) return 'senha nao pode repetir o mesmo caractere 3 vezes seguidas';
  return null;
}

export function passwordEnvKey(role: string): string {
  return `${role.toUpperCase()}_PASSWORD`;
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/runtime-role-password.test.ts`
Expected: PASS, 6 testes.

- [x] **Step 5: Checkpoint: revisar diff (sem commit)**

Run: `git status --short`
Expected: dois arquivos novos em `BackEnd/src/scripts/db/`.

### Task 3.3: CLI `db:roles:ensure` e roles no perfil de teste

**Files:**
- Create: `BackEnd/src/scripts/db/ensure-runtime-roles.ts`
- Modify: `BackEnd/package.json` (scripts), `docker-compose.yml` (`migrate-test`)

- [x] **Step 1: Implementar o CLI**

`BackEnd/src/scripts/db/ensure-runtime-roles.ts`:

```ts
import 'dotenv/config';
import type { ReadStream } from 'node:tty';
import { PrismaClient } from '@prisma/client';
import { describeError } from './cli-output.js';
import { RUNTIME_GROUP, RUNTIME_LOGIN_ROLES } from './privilege-checks.js';
import { passwordEnvKey, validateRuntimeRolePassword } from './runtime-role-password.js';

// Cria ou confere as roles de login (Spec, D3 e D5). Senha so e pedida ao criar; role existente
// nunca tem a senha alterada. Rodar como owner (DIRECT_URL). Nunca imprime senha nem URL.
type PasswordSource = 'env' | 'prompt';
const allowedRoles: readonly string[] = RUNTIME_LOGIN_ROLES;

function parseArgs(argv: string[]): { source: PasswordSource; roles: string[] } {
  const env = argv.includes('--password-env');
  const prompt = argv.includes('--password-prompt');
  if (env === prompt) throw new Error('Informe exatamente um modo: --password-env (somente local/teste) ou --password-prompt');
  const rolesArg = argv.find((arg) => arg.startsWith('--roles='))?.slice('--roles='.length);
  const roles = rolesArg ? rolesArg.split(',').map((role) => role.trim()).filter(Boolean) : [...allowedRoles];
  const unknown = roles.filter((role) => !allowedRoles.includes(role));
  if (unknown.length > 0) throw new Error(`Role fora da Spec: ${unknown.join(', ')}`);
  return { source: env ? 'env' : 'prompt', roles };
}

const CTRL_C = String.fromCharCode(3);
const BACKSPACE_KEYS = new Set([String.fromCharCode(127), String.fromCharCode(8)]);
const ENTER_KEYS = new Set([String.fromCharCode(13), String.fromCharCode(10)]);

async function promptHidden(question: string): Promise<string> {
  const stdin = process.stdin as ReadStream;
  if (!stdin.isTTY) throw new Error('--password-prompt exige terminal interativo (PowerShell ou Windows Terminal)');
  process.stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error?: Error) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (ENTER_KEYS.has(char)) return finish();
        if (char === CTRL_C) return finish(new Error('cancelado pelo operador'));
        if (BACKSPACE_KEYS.has(char)) {
          value = value.slice(0, -1);
          continue;
        }
        value += char;
      }
    };
    stdin.on('data', onData);
  });
}

async function obtainPassword(role: string, source: PasswordSource): Promise<string> {
  let password: string;
  if (source === 'env') {
    password = process.env[passwordEnvKey(role)] ?? '';
    if (!password) throw new Error(`${passwordEnvKey(role)} nao definida`);
  } else {
    password = await promptHidden(`Senha para ${role} (sem eco): `);
    const confirmation = await promptHidden(`Confirme a senha de ${role}: `);
    if (password !== confirmation) throw new Error(`confirmacao diferente para ${role}`);
  }
  const problem = validateRuntimeRolePassword(password);
  if (problem) throw new Error(`${role}: ${problem}`);
  return password;
}

async function main(): Promise<void> {
  const { source, roles } = parseArgs(process.argv.slice(2));
  if (source === 'env' && process.env.NODE_ENV === 'production') throw new Error('--password-env e proibido com NODE_ENV=production');
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) throw new Error('DIRECT_URL ou DATABASE_URL nao configurada');
  const db = new PrismaClient({ datasourceUrl: url, log: [] });
  const secrets: string[] = [];
  try {
    const group = await db.$queryRaw<{ ok: boolean }[]>`SELECT true AS ok FROM pg_roles WHERE rolname = ${RUNTIME_GROUP}`;
    if (group.length === 0) throw new Error(`${RUNTIME_GROUP} nao existe; aplique as migrations antes`);
    for (const role of roles) {
      const rows = await db.$queryRaw<{ rolcanlogin: boolean; rolinherit: boolean; privileged: boolean }[]>`
        SELECT rolcanlogin, rolinherit,
               (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication) AS privileged
        FROM pg_roles WHERE rolname = ${role}`;
      if (rows.length === 0) {
        const password = await obtainPassword(role, source);
        secrets.push(password);
        // Identificador vem da lista fixa da Spec; senha validada contra alfabeto sem aspas nem barra.
        await db.$executeRawUnsafe(`CREATE ROLE ${role} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION INHERIT PASSWORD '${password}'`);
        console.log(`[roles] ${role}: criada`);
      } else {
        const [row] = rows;
        if (!row.rolcanlogin || !row.rolinherit || row.privileged) {
          throw new Error(`${role} existe com atributos fora da Spec; seguir o runbook antes de prosseguir`);
        }
        console.log(`[roles] ${role}: ja existe; senha mantida`);
      }
      const [membership] = await db.$queryRaw<{ member: boolean }[]>`SELECT pg_has_role(${role}, ${RUNTIME_GROUP}, 'MEMBER') AS member`;
      if (!membership.member) {
        await db.$executeRawUnsafe(`GRANT ${RUNTIME_GROUP} TO ${role}`);
        console.log(`[roles] ${role}: associada a ${RUNTIME_GROUP}`);
      } else {
        console.log(`[roles] ${role}: ja associada a ${RUNTIME_GROUP}`);
      }
    }
  } catch (error) {
    throw new Error(describeError(error, secrets));
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`[roles] falha: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
```

Observação: o PostgreSQL recebe a senha em texto (o Neon não aceita hash). Se `log_statement` incluir DDL no servidor, o comando pode aparecer no log do banco. Isso é conferido na Etapa 8 (verificação pendente sobre `log_statement`).

- [x] **Step 2: Registrar o script local**

Em `BackEnd/package.json`, depois de `"db:verify-privileges"`, inserir:

```json
    "db:roles:ensure:local": "node scripts/assert-local-database.mjs && tsx src/scripts/db/ensure-runtime-roles.ts",
```

- [x] **Step 3: `migrate-test` cria as roles depois das migrations**

No bloco `migrate-test` do `docker-compose.yml`, substituir `environment` e `command` por:

```yaml
    environment:
      <<: *backend-test-env
      DATABASE_URL: postgresql://contapassos_owner:owner_test_local_only@postgres-test:5432/contapassos_test
      DIRECT_URL: postgresql://contapassos_owner:owner_test_local_only@postgres-test:5432/contapassos_test
      CP_API_V1_PASSWORD: TestApiRuntime-2026-local-only-x9Q
      CP_WORKERS_V1_PASSWORD: TestWorkersRuntime-2026-local-only-x9Q
      CP_WHATSAPP_V1_PASSWORD: TestWhatsappRuntime-2026-local-only-x9Q
    command: ["sh", "-c", "npm run db:migrate:deploy && npm run db:roles:ensure:local -- --password-env"]
```

- [x] **Step 4: Rodar duas vezes e verificar idempotência e o modo `post`**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test up -d --wait postgres-test
docker compose -p contapassos-test --profile test run --rm --build migrate-test
docker compose -p contapassos-test --profile test run --rm --build migrate-test 2>&1 | tee /tmp/roles-second-run.txt
grep -c "local-only" /tmp/roles-second-run.txt
docker compose -p contapassos-test --profile test run --rm --build migrate-test sh -c "npm run db:verify-privileges -- --expect=post; echo exit=\$?"
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected:
- primeira execução: `[roles] cp_api_v1: criada` e `associada a contapassos_app`, o mesmo para as três roles;
- segunda execução: `ja existe; senha mantida` e `ja associada` para as três; o `grep -c` imprime `0` (nenhuma senha na saída);
- relatório com `roles-de-login` `ok: true`, `tabelas` e `prisma-migrations` ainda `ok: false` (M2 ausente), e `exit=1`.

- [x] **Step 5: Typecheck e checkpoint (sem commit)**

Run: `cd BackEnd && npx tsc --noEmit && git status --short && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: tsc sem erros; `sem segredo`. As senhas `*-local-only-x9Q` no compose são de banco de teste efêmero, o que a Spec permite.

### Task 3.4: Suíte de integração conectando como `cp_api_v1`

**Files:**
- Modify: `docker-compose.yml` (âncora `x-backend-test-env`, três URLs)

- [x] **Step 1: Trocar as URLs da âncora para a role de runtime**

Na âncora `x-backend-test-env`, substituir as três linhas de URL por:

```yaml
  DATABASE_URL: postgresql://cp_api_v1:TestApiRuntime-2026-local-only-x9Q@postgres-test:5432/contapassos_test
  DIRECT_URL: postgresql://cp_api_v1:TestApiRuntime-2026-local-only-x9Q@postgres-test:5432/contapassos_test
  TEST_DATABASE_URL: postgresql://cp_api_v1:TestApiRuntime-2026-local-only-x9Q@postgres-test:5432/contapassos_test
```
`migrate-test` continua sobrescrevendo `DATABASE_URL` e `DIRECT_URL` com o owner. Nenhum serviço de teste além de `migrate-test` conhece a senha do owner.

- [x] **Step 2: Rodar a integração completa com runtime (apenas grants, ainda sem RLS)**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build integration-test 2>&1 | tail -40
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected:
- os testes existentes (`lote-capacidade`, `async-card-payment`, `identity-flows`) com o mesmo resultado da baseline da Task 1.1. Qualquer erro novo com `42501`, `permission denied` ou `must be owner` é regressão de privilégio: pare e reporte;
- T1: `a suite conecta como cp_api_v1` PASS; `o catalogo cumpre a Spec no modo post` FAIL apenas com os ids `tabelas` e `prisma-migrations`.

- [x] **Step 3: Checkpoint: revisar diff (sem commit)**

Run: `git diff --stat && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: `sem segredo`.

## Etapa 4: M2, R2 e testes T1, T2, T3, T5 e T6

Comandos de teste da etapa: integração Docker completa; `cd BackEnd && npx tsc --noEmit`.

### Task 4.1: T2 e T3 (escritos antes de M2, para ver falhar)

**Files:**
- Modify: `BackEnd/src/scripts/db/__tests__/database-privileges.integration.test.ts` (arquivo inteiro)
- Modify: `docker-compose.yml` (serviço `integration-test`, `environment`)

- [x] **Step 1: Dar ao serviço de integração as URLs de owner e da role de prova**

No `environment` de `integration-test`, depois de `DISABLE_WORKERS: "true"`, acrescentar:

```yaml
      # Somente para preparar cenarios (role de prova, banco temporario). A suite usa TEST_DATABASE_URL (runtime).
      TEST_OWNER_DATABASE_URL: postgresql://contapassos_owner:owner_test_local_only@postgres-test:5432/contapassos_test
      TEST_PROBE_DATABASE_URL: postgresql://cp_teste_sem_politica:ProbeNoPolicy-2026-local-only-x9Q@postgres-test:5432/contapassos_test
```

- [x] **Step 2: Substituir o arquivo de teste inteiro (T1, T2, T3)**

`BackEnd/src/scripts/db/__tests__/database-privileges.integration.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { RLS_POLICY_NAME, runPrivilegeChecks } from '../privilege-checks.js';

const runtimeUrl = process.env.TEST_DATABASE_URL;
const ownerUrl = process.env.TEST_OWNER_DATABASE_URL;
const probeUrl = process.env.TEST_PROBE_DATABASE_URL;
const runtime = runtimeUrl ? new PrismaClient({ datasourceUrl: runtimeUrl }) : null;
const runtimeSuite = runtimeUrl ? describe : describe.skip;
const probeSuite = runtimeUrl && ownerUrl && probeUrl ? describe : describe.skip;
// Simula uma role externa com grant amplo (como o Data API do Neon com "Grant public schema access").
const PROBE_ROLE = 'cp_teste_sem_politica';
const suffix = `${Date.now()}_${Math.random().toString(36).slice(2)}`;

// SQLSTATE de falhas em $executeRaw/$queryRaw (Prisma P2010 expoe meta.code; mensagem como fallback).
async function sqlState(operation: () => Promise<unknown>): Promise<string | null> {
  try {
    await operation();
    return null;
  } catch (error) {
    const meta = (error as { meta?: { code?: unknown } }).meta;
    if (typeof meta?.code === 'string') return meta.code;
    const match = /Code: `([0-9A-Z]{5})`/.exec(error instanceof Error ? error.message : '');
    return match?.[1] ?? 'sem-sqlstate';
  }
}

afterAll(async () => {
  await runtime?.$disconnect();
});

runtimeSuite('T1: catalogo de privilegios (fitness function)', () => {
  it('a suite conecta como cp_api_v1', async () => {
    const [row] = await runtime!.$queryRaw<{ user: string }[]>`SELECT current_user::text AS "user"`;
    expect(row.user).toBe('cp_api_v1');
  });

  it('o catalogo cumpre a Spec no modo post', async () => {
    const report = await runPrivilegeChecks(runtime!, { mode: 'post', allowedGrantees: [PROBE_ROLE] });
    expect(report.checks.filter((check) => !check.ok)).toEqual([]);
    expect(report.tables.count).toBe(89);
    expect(report.tables.rlsEnabled).toBe(90);
  });
});

runtimeSuite('T2: role de runtime sem privilegios administrativos', () => {
  it.each([
    ['CREATE TABLE', 'CREATE TABLE cp_runtime_nao_pode (id int)'],
    ['CREATE SCHEMA', 'CREATE SCHEMA cp_runtime_nao_pode'],
    ['CREATE ROLE', 'CREATE ROLE cp_runtime_nao_pode'],
    ['ALTER TABLE', 'ALTER TABLE "eventos" ADD COLUMN cp_runtime_nao_pode int'],
    ['DISABLE ROW LEVEL SECURITY', 'ALTER TABLE "eventos" DISABLE ROW LEVEL SECURITY'],
    ['DROP POLICY', `DROP POLICY ${RLS_POLICY_NAME} ON "eventos"`],
    ['SELECT em _prisma_migrations', 'SELECT 1 FROM "_prisma_migrations" LIMIT 1'],
    ['SET ROLE para o owner', 'SET ROLE contapassos_owner'],
  ])('%s falha com 42501', async (_label, sql) => {
    expect(await sqlState(() => runtime!.$executeRawUnsafe(sql))).toBe('42501');
  });
});

probeSuite('T3: role com grant e sem politica nao le nem grava linhas', () => {
  const owner = ownerUrl ? new PrismaClient({ datasourceUrl: ownerUrl }) : null;
  let probe: PrismaClient;
  const rowId = `rls_probe_${suffix}`;

  beforeAll(async () => {
    const password = decodeURIComponent(new URL(probeUrl!).password);
    await owner!.$executeRawUnsafe(
      `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${PROBE_ROLE}') THEN CREATE ROLE ${PROBE_ROLE} LOGIN PASSWORD '${password}'; END IF; END $$`,
    );
    await owner!.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO ${PROBE_ROLE}`);
    await owner!.$executeRawUnsafe(`GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO ${PROBE_ROLE}`);
    await runtime!.trustedIp.create({ data: { id: rowId, ip: `rls-probe-${suffix}`, label: 'teste-rls' } });
    probe = new PrismaClient({ datasourceUrl: probeUrl! });
  });

  afterAll(async () => {
    await runtime!.trustedIp.deleteMany({ where: { id: rowId } });
    await probe?.$disconnect();
    await owner?.$disconnect();
  });

  it('SELECT devolve 0 linhas para a role de prova e 1 para o runtime', async () => {
    const [seenByProbe] = await probe.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM trusted_ips WHERE id = ${rowId}`;
    const [seenByRuntime] = await runtime!.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM trusted_ips WHERE id = ${rowId}`;
    expect(seenByProbe.n).toBe(0);
    expect(seenByRuntime.n).toBe(1);
  });

  it('INSERT da role de prova falha por RLS (42501)', async () => {
    const id = `${rowId}_x`;
    const ip = `rls-probe-insert-${suffix}`;
    expect(await sqlState(() => probe.$executeRaw`INSERT INTO trusted_ips (id, ip) VALUES (${id}, ${ip})`)).toBe('42501');
  });
});
```

A role de prova recebe grants em todas as tabelas, mas não pertence ao grupo. Com RLS ligado e sem política para ela, leituras retornam 0 linhas sem erro e escritas falham. É exatamente o comportamento silencioso que o T1 previne para tabelas novas.

- [x] **Step 3: Rodar antes de M2 e ver falhar**

Pré-condição: M2 ainda não existe (esta tarefa vem antes da Task 4.2).

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/scripts/db/__tests__/database-privileges.integration.test.ts 2>&1 | tail -40
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected:
- T3 FAIL: `expected 1 to be +0` (sem RLS a role de prova enxerga a linha) e `expected null to be '42501'` (o INSERT passa);
- T2 `DROP POLICY`: provável FAIL com `expected '42704' to be '42501'` (a política ainda não existe e o PostgreSQL resolve o objeto antes de checar a propriedade). PASS também é aceitável aqui. Os outros 7 itens do T2 PASS, porque não dependem de M2;
- T1 FAIL nos ids `tabelas` e `prisma-migrations`.

- [x] **Step 4: Checkpoint: revisar diff (sem commit)**

Run: `git diff --stat && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: `sem segredo`.

### Task 4.2: Migration M2 (RLS deny-by-default)

**Files:**
- Create: `BackEnd/prisma/migrations/20261114121000_rls_deny_by_default/migration.sql`

A lista de 89 tabelas abaixo foi gerada de `BackEnd/prisma/schema.prisma` (`@@map` de cada um dos 89 modelos), em ordem C. Antes de criar o arquivo, regenere-a e compare. O comando deve imprimir `89` e nenhuma diferença:

```bash
cd BackEnd
awk '/^model /{m=$2; t=m} /@@map\("/{match($0,/@@map\("[^"]+"\)/); t=substr($0,RSTART+7,RLENGTH-9)} /^}/{if(m!=""){print t; m=""}}' prisma/schema.prisma | LC_ALL=C sort > /tmp/tabelas-schema.txt
wc -l < /tmp/tabelas-schema.txt
```
Depois de criar M2: `grep -oE '^ALTER TABLE "[^"]+" ENABLE' prisma/migrations/20261114121000_rls_deny_by_default/migration.sql | sed -E 's/ALTER TABLE "([^"]+)".*/\1/' | grep -v _prisma_migrations | diff - /tmp/tabelas-schema.txt && echo lista-igual` deve imprimir `lista-igual`. Se o schema ganhou tabela nova (por exemplo, pelo achado 2), inclua as duas linhas dela na posição alfabética.

- [x] **Step 1: Criar M2 com o conteúdo integral abaixo**

```sql
-- M2: RLS deny-by-default. Spec: Conta Passos - RLS e privilegios do banco (secao 4.2).
-- Lista explicita gerada de prisma/schema.prisma (@@map). Toda tabela nova precisa de ENABLE + POLICY na propria migration.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE "admin_accesses" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "admin_accesses" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "asaas_subcontas" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "asaas_subcontas" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "bug_report_attachments" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "bug_report_attachments" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "bug_reports" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "bug_reports" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "cadastros_pendentes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "cadastros_pendentes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "categorias" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "categorias" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "colaborador_pdv_eventos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "colaborador_pdv_eventos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "colaboradores_pdv" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "colaboradores_pdv" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "comprovacoes_meia" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "comprovacoes_meia" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "comprovacoes_meia_arquivos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "comprovacoes_meia_arquivos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "configuracoes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "configuracoes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "cpf_bans" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "cpf_bans" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "cupom_codigos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "cupom_codigos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "cupom_usuarios_elegiveis" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "cupom_usuarios_elegiveis" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "cupons" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "cupons" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "despesas" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "despesas" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "documentos_legais" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "documentos_legais" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "email_change_requests" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "email_change_requests" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "email_jobs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "email_jobs" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "email_recovery_tokens" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "email_recovery_tokens" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "error_logs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "error_logs" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "evento_favoritos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "evento_favoritos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "eventos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "eventos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "filas" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "filas" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "fornecedores" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "fornecedores" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "incidents" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "incidents" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "inscricao_item_kit" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "inscricao_item_kit" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "inscricao_transferencias" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "inscricao_transferencias" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "inscricao_trocas_kit" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "inscricao_trocas_kit" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "inscricao_trocas_kit_itens" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "inscricao_trocas_kit_itens" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "inscricoes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "inscricoes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "ip_bans" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "ip_bans" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "itens_evento" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "itens_evento" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "itens_kit" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "itens_kit" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "kit_categorias" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "kit_categorias" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "kits" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "kits" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "logs_auditoria" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "logs_auditoria" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "lotes_kit" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "lotes_kit" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "magic_link_tokens" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "magic_link_tokens" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "mensagens_suporte" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "mensagens_suporte" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "meta_event_deliveries" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "meta_event_deliveries" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "meta_integrations" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "meta_integrations" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "notificacao_jobs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "notificacao_jobs" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "notificacoes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "notificacoes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "oauth_transacoes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "oauth_transacoes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "pagamentos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "pagamentos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "password_reset_tokens" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "password_reset_tokens" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "payment_allocations" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "payment_allocations" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "payment_attempts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "payment_attempts" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "payment_operations" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "payment_operations" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "payment_provider_identities" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "payment_provider_identities" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "payment_quotes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "payment_quotes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "payment_status_events" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "payment_status_events" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "pedidos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "pedidos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "pedidos_kits_lotes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "pedidos_kits_lotes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "presskit_accesses" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "presskit_accesses" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "presskit_arquivos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "presskit_arquivos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "presskit_pastas" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "presskit_pastas" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "presskit_uploads" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "presskit_uploads" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "provas_conta" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "provas_conta" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "security_events" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "security_events" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "sessoes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "sessoes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "slow_request_logs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "slow_request_logs" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "solicitacoes_suporte" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "solicitacoes_suporte" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "tamanhos_item" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "tamanhos_item" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "tamanhos_item_evento" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "tamanhos_item_evento" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "trusted_ips" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "trusted_ips" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "usuario_documentos_legais" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "usuario_documentos_legais" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "usuarios" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "usuarios" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "webhook_jobs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "webhook_jobs" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "webhook_logs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "webhook_logs" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_campanha_destinatarios" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_campanha_destinatarios" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_campanha_eventos_qualidade" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_campanha_eventos_qualidade" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_campanha_transicoes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_campanha_transicoes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_campanha_variacoes" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_campanha_variacoes" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_campanhas" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_campanhas" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_config" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_config" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_consentimento_eventos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_consentimento_eventos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_consentimentos" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_consentimentos" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_contatos_saude" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_contatos_saude" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_mensagens" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_mensagens" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_mensagens_recebidas" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_mensagens_recebidas" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_opt_outs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_opt_outs" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_pilot" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_pilot" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_pilot_checks" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_pilot_checks" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_provider_state" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_provider_state" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_templates" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_templates" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "whatsapp_webhook_events" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "whatsapp_webhook_events" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
ALTER TABLE "worker_logs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "worker_logs" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);

-- Tabela de controle do Prisma: RLS ligado, nenhuma politica (runtime nao tem grant algum).
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

COMMIT;
```

- [x] **Step 2: Aplicar no banco de teste e rodar `verify-privileges --expect=post`**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test up -d --wait postgres-test
docker compose -p contapassos-test --profile test run --rm --build migrate-test sh -c "npm run db:migrate:deploy && npm run db:roles:ensure:local -- --password-env && npm run db:verify-privileges -- --expect=post; echo exit=\$?"
```
Expected: `Applying migration 20261114121000_rls_deny_by_default`; relatório com `"ok": true`, `"tables": { "count": 89, ..., "rlsEnabled": 90 }`; `exit=0`.

- [x] **Step 3: Rodar o modo `pre` para conferir o conjunto de tabelas contra M2**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build migrate-test sh -c "npm run db:verify-privileges -- --expect=pre; echo exit=\$?"
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected: checks `pre-owner`, `pre-conjunto-de-tabelas` e `roles-estranhas` com `ok: true`; `exit=0`. Anotar o valor de `tables.sha256`: é o hash de referência para a Etapa 8 (Task 8.3). Valor medido (89 tabelas, igual no banco de teste e no dev): `27ed0d9da4c9d1a5790c2e2388550f8ac2273e5c548d805425a6a38c17724e7b`.

- [x] **Step 4: T1, T2 e T3 passam; suíte completa sem regressão**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/scripts/db/__tests__/database-privileges.integration.test.ts 2>&1 | tail -30
docker compose -p contapassos-test --profile test run --rm --build integration-test 2>&1 | tail -40
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected:
- arquivo de privilégios: todos PASS (T1: 2, T2: 8, T3: 2);
- suíte completa: `lote-capacidade`, `async-card-payment` e `identity-flows` com o mesmo resultado da baseline (Task 1.1). Isso comprova que os triggers de capacidade, `FOR UPDATE` e advisory locks funcionam sob RLS com a role de runtime;
- `rls-migration-lifecycle` ainda não existe (Task 4.3).

- [x] **Step 5: Checkpoint: revisar diff (sem commit)**

Run: `git status --short && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: diretório da migration M2 novo; `sem segredo`.

### Task 4.3: T5 e T6 em banco temporário (escritos antes de R2, para ver falhar)

Objetivo: comprovar no PostgreSQL 17, com owner não superuser, que (T5) o R2 desliga RLS sem apagar dados e mantém o runtime funcionando, e que (T6) uma M2 interrompida por `lock_timeout` não deixa efeito parcial e é recuperável com `migrate resolve --rolled-back` e uma nova aplicação. Esse é o procedimento de nova tentativa da produção (Task 8.4).

**Files:**
- Test: `BackEnd/src/scripts/db/__tests__/rls-migration-lifecycle.integration.test.ts`

O teste cria e remove um banco próprio (`contapassos_t6_<timestamp>`) dentro do container efêmero. Esse `DROP DATABASE` é a única exceção permitida às proibições da Spec, e só vale para esse banco temporário.

- [x] **Step 1: Escrever o teste**

`BackEnd/src/scripts/db/__tests__/rls-migration-lifecycle.integration.test.ts`:

```ts
import { spawn } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { RLS_MIGRATION_NAME, runPrivilegeChecks } from '../privilege-checks.js';

const ownerUrl = process.env.TEST_OWNER_DATABASE_URL;
const runtimeUrl = process.env.TEST_DATABASE_URL;
const suite = ownerUrl && runtimeUrl ? describe : describe.skip;
const R2_FILE = `prisma/rollback/${RLS_MIGRATION_NAME}.down.sql`;
const tempDatabase = `contapassos_t6_${Date.now()}`;

function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

function runPrisma(args: string[], url: string): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn('npx', ['prisma', ...args], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
      shell: process.platform === 'win32',
    });
    let output = '';
    child.stdout.on('data', (chunk) => { output += String(chunk); });
    child.stderr.on('data', (chunk) => { output += String(chunk); });
    child.on('close', (code) => resolve({ code, output }));
  });
}

suite('T5 e T6: ciclo de vida da migration de RLS', () => {
  const admin = ownerUrl ? new PrismaClient({ datasourceUrl: ownerUrl }) : null;
  const tempOwnerUrl = ownerUrl ? withDatabase(ownerUrl, tempDatabase) : '';
  let tempOwner: PrismaClient;
  let tempRuntime: PrismaClient;

  const rlsState = async () => {
    const [row] = await tempOwner.$queryRaw<{ rls: number; policies: number }[]>`
      SELECT (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity) AS rls,
             (SELECT count(*)::int FROM pg_policies WHERE schemaname = 'public') AS policies`;
    return row;
  };

  beforeAll(async () => {
    await admin!.$executeRawUnsafe(`CREATE DATABASE "${tempDatabase}"`);
    const deploy = await runPrisma(['migrate', 'deploy'], tempOwnerUrl);
    expect(deploy.code, deploy.output).toBe(0);
    tempOwner = new PrismaClient({ datasourceUrl: tempOwnerUrl });
    tempRuntime = new PrismaClient({ datasourceUrl: withDatabase(runtimeUrl!, tempDatabase) });
  }, 300_000);

  afterAll(async () => {
    await tempRuntime?.$disconnect();
    await tempOwner?.$disconnect();
    await admin?.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${tempDatabase}" WITH (FORCE)`);
    await admin?.$disconnect();
  }, 120_000);

  it('T5: R2 desliga RLS e remove politicas, sem apagar dados, e o runtime continua operando', async () => {
    expect(await rlsState()).toEqual({ rls: 90, policies: 89 });
    const id = `t5_${Date.now()}`;
    await tempRuntime.trustedIp.create({ data: { id, ip: `t5-${id}` } });

    const rollback = await runPrisma(['db', 'execute', '--file', R2_FILE, '--url', tempOwnerUrl], tempOwnerUrl);
    expect(rollback.code, rollback.output).toBe(0);

    expect(await rlsState()).toEqual({ rls: 0, policies: 0 });
    expect(await tempRuntime.trustedIp.count({ where: { id } })).toBe(1);
    await tempRuntime.trustedIp.create({ data: { id: `${id}_b`, ip: `t5-${id}-b` } });
    const report = await runPrivilegeChecks(tempRuntime, { mode: 'post' });
    const failing = report.checks.filter((check) => !check.ok);
    expect(failing.map((check) => check.id).sort()).toEqual(['prisma-migrations', 'tabelas']);
    for (const check of failing) {
      for (const line of check.detail) expect(line).toMatch(/RLS desligado|sem politica/);
    }
  }, 120_000);

  it('T6: M2 interrompida por lock_timeout nao deixa efeito parcial; resolve e nova aplicacao concluem', async () => {
    // Torna M2 pendente outra vez neste banco temporario (estado deixado pelo T5: RLS desligado).
    await tempOwner.$executeRaw`DELETE FROM "_prisma_migrations" WHERE migration_name = ${RLS_MIGRATION_NAME}`;

    const locker = new PrismaClient({ datasourceUrl: tempOwnerUrl });
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    let markLocked!: () => void;
    const locked = new Promise<void>((resolve) => { markLocked = resolve; });
    // ACCESS SHARE em "eventos" conflita com o ACCESS EXCLUSIVE de ALTER TABLE/CREATE POLICY.
    const holder = locker.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('LOCK TABLE "eventos" IN ACCESS SHARE MODE');
      markLocked();
      await released;
    }, { timeout: 180_000, maxWait: 10_000 });
    await locked;

    const started = Date.now();
    const failed = await runPrisma(['migrate', 'deploy'], tempOwnerUrl);
    const elapsedMs = Date.now() - started;
    release();
    await holder;
    await locker.$disconnect();

    expect(failed.code, failed.output).not.toBe(0);
    // Com BEGIN explicito, o Prisma exibe o erro secundario 25P02 (tenta gravar logs na transacao abortada);
    // a causa real (55P03) fica so no log do servidor. Criterio: um dos textos + duracao entre lock_timeout e statement_timeout.
    expect(failed.output).toMatch(/25P02|current transaction is aborted|55P03|lock timeout/i);
    expect(elapsedMs).toBeGreaterThanOrEqual(2000);
    expect(elapsedMs).toBeLessThan(30000);
    console.log(`[T6] migrate deploy falhou por lock_timeout em ${elapsedMs} ms`);

    // Nenhuma tabela ficou com RLS: as tabelas anteriores a "eventos" foram desfeitas junto.
    expect(await rlsState()).toEqual({ rls: 0, policies: 0 });
    const [failedRow] = await tempOwner.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "_prisma_migrations"
      WHERE migration_name = ${RLS_MIGRATION_NAME} AND finished_at IS NULL AND rolled_back_at IS NULL`;
    expect(failedRow.n).toBe(1);

    const resolve = await runPrisma(['migrate', 'resolve', '--rolled-back', RLS_MIGRATION_NAME], tempOwnerUrl);
    expect(resolve.code, resolve.output).toBe(0);
    const retry = await runPrisma(['migrate', 'deploy'], tempOwnerUrl);
    expect(retry.code, retry.output).toBe(0);

    expect(await rlsState()).toEqual({ rls: 90, policies: 89 });
    const report = await runPrivilegeChecks(tempRuntime, { mode: 'post' });
    expect(report.checks.filter((check) => !check.ok)).toEqual([]);
  }, 240_000);
});
```

- [x] **Step 2: Rodar antes de existir o R2 e ver falhar**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/scripts/db/__tests__/rls-migration-lifecycle.integration.test.ts 2>&1 | tail -40
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected:
- T5 FAIL no `expect(rollback.code ...)`, com saída do Prisma indicando que `prisma/rollback/20261114121000_rls_deny_by_default.down.sql` não existe;
- T6 FAIL, porque depende do estado deixado pelo T5 (o RLS continua ligado e o `deploy` reaplica sem lock conflitante, ou falha por política já existente). A causa a observar é a do T5.

- [x] **Step 3: Checkpoint: revisar diff (sem commit)**

Run: `git status --short`
Expected: arquivo de teste novo.

### Task 4.4: Script R2 (rollback de RLS)

**Files:**
- Create: `BackEnd/prisma/rollback/20261114121000_rls_deny_by_default.down.sql`

O diretório `prisma/rollback/` fica fora de `prisma/migrations/` e por isso não é lido pelo Prisma Migrate. É copiado para a imagem de teste pelo `COPY prisma ./prisma` do `Dockerfile.test`.

- [x] **Step 1: Criar R2 com o conteúdo integral abaixo**

```sql
-- R2: desfaz a migration 20261114121000_rls_deny_by_default. Mantem roles e grants. Nao apaga dados.
-- Uso exclusivo do runbook de rollback (docs/operations/database-roles-runbook.md, R2).
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

DROP POLICY IF EXISTS contapassos_app_acesso ON "admin_accesses";
ALTER TABLE "admin_accesses" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "asaas_subcontas";
ALTER TABLE "asaas_subcontas" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "bug_report_attachments";
ALTER TABLE "bug_report_attachments" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "bug_reports";
ALTER TABLE "bug_reports" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "cadastros_pendentes";
ALTER TABLE "cadastros_pendentes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "categorias";
ALTER TABLE "categorias" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "colaborador_pdv_eventos";
ALTER TABLE "colaborador_pdv_eventos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "colaboradores_pdv";
ALTER TABLE "colaboradores_pdv" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "comprovacoes_meia";
ALTER TABLE "comprovacoes_meia" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "comprovacoes_meia_arquivos";
ALTER TABLE "comprovacoes_meia_arquivos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "configuracoes";
ALTER TABLE "configuracoes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "cpf_bans";
ALTER TABLE "cpf_bans" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "cupom_codigos";
ALTER TABLE "cupom_codigos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "cupom_usuarios_elegiveis";
ALTER TABLE "cupom_usuarios_elegiveis" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "cupons";
ALTER TABLE "cupons" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "despesas";
ALTER TABLE "despesas" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "documentos_legais";
ALTER TABLE "documentos_legais" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "email_change_requests";
ALTER TABLE "email_change_requests" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "email_jobs";
ALTER TABLE "email_jobs" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "email_recovery_tokens";
ALTER TABLE "email_recovery_tokens" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "error_logs";
ALTER TABLE "error_logs" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "evento_favoritos";
ALTER TABLE "evento_favoritos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "eventos";
ALTER TABLE "eventos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "filas";
ALTER TABLE "filas" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "fornecedores";
ALTER TABLE "fornecedores" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "incidents";
ALTER TABLE "incidents" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "inscricao_item_kit";
ALTER TABLE "inscricao_item_kit" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "inscricao_transferencias";
ALTER TABLE "inscricao_transferencias" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "inscricao_trocas_kit";
ALTER TABLE "inscricao_trocas_kit" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "inscricao_trocas_kit_itens";
ALTER TABLE "inscricao_trocas_kit_itens" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "inscricoes";
ALTER TABLE "inscricoes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "ip_bans";
ALTER TABLE "ip_bans" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "itens_evento";
ALTER TABLE "itens_evento" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "itens_kit";
ALTER TABLE "itens_kit" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "kit_categorias";
ALTER TABLE "kit_categorias" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "kits";
ALTER TABLE "kits" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "logs_auditoria";
ALTER TABLE "logs_auditoria" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "lotes_kit";
ALTER TABLE "lotes_kit" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "magic_link_tokens";
ALTER TABLE "magic_link_tokens" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "mensagens_suporte";
ALTER TABLE "mensagens_suporte" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "meta_event_deliveries";
ALTER TABLE "meta_event_deliveries" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "meta_integrations";
ALTER TABLE "meta_integrations" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "notificacao_jobs";
ALTER TABLE "notificacao_jobs" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "notificacoes";
ALTER TABLE "notificacoes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "oauth_transacoes";
ALTER TABLE "oauth_transacoes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "pagamentos";
ALTER TABLE "pagamentos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "password_reset_tokens";
ALTER TABLE "password_reset_tokens" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "payment_allocations";
ALTER TABLE "payment_allocations" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "payment_attempts";
ALTER TABLE "payment_attempts" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "payment_operations";
ALTER TABLE "payment_operations" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "payment_provider_identities";
ALTER TABLE "payment_provider_identities" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "payment_quotes";
ALTER TABLE "payment_quotes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "payment_status_events";
ALTER TABLE "payment_status_events" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "pedidos";
ALTER TABLE "pedidos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "pedidos_kits_lotes";
ALTER TABLE "pedidos_kits_lotes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "presskit_accesses";
ALTER TABLE "presskit_accesses" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "presskit_arquivos";
ALTER TABLE "presskit_arquivos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "presskit_pastas";
ALTER TABLE "presskit_pastas" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "presskit_uploads";
ALTER TABLE "presskit_uploads" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "provas_conta";
ALTER TABLE "provas_conta" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "security_events";
ALTER TABLE "security_events" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "sessoes";
ALTER TABLE "sessoes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "slow_request_logs";
ALTER TABLE "slow_request_logs" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "solicitacoes_suporte";
ALTER TABLE "solicitacoes_suporte" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "tamanhos_item";
ALTER TABLE "tamanhos_item" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "tamanhos_item_evento";
ALTER TABLE "tamanhos_item_evento" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "trusted_ips";
ALTER TABLE "trusted_ips" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "usuario_documentos_legais";
ALTER TABLE "usuario_documentos_legais" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "usuarios";
ALTER TABLE "usuarios" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "webhook_jobs";
ALTER TABLE "webhook_jobs" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "webhook_logs";
ALTER TABLE "webhook_logs" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_campanha_destinatarios";
ALTER TABLE "whatsapp_campanha_destinatarios" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_campanha_eventos_qualidade";
ALTER TABLE "whatsapp_campanha_eventos_qualidade" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_campanha_transicoes";
ALTER TABLE "whatsapp_campanha_transicoes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_campanha_variacoes";
ALTER TABLE "whatsapp_campanha_variacoes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_campanhas";
ALTER TABLE "whatsapp_campanhas" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_config";
ALTER TABLE "whatsapp_config" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_consentimento_eventos";
ALTER TABLE "whatsapp_consentimento_eventos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_consentimentos";
ALTER TABLE "whatsapp_consentimentos" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_contatos_saude";
ALTER TABLE "whatsapp_contatos_saude" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_mensagens";
ALTER TABLE "whatsapp_mensagens" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_mensagens_recebidas";
ALTER TABLE "whatsapp_mensagens_recebidas" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_opt_outs";
ALTER TABLE "whatsapp_opt_outs" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_pilot";
ALTER TABLE "whatsapp_pilot" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_pilot_checks";
ALTER TABLE "whatsapp_pilot_checks" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_provider_state";
ALTER TABLE "whatsapp_provider_state" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_templates";
ALTER TABLE "whatsapp_templates" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "whatsapp_webhook_events";
ALTER TABLE "whatsapp_webhook_events" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "worker_logs";
ALTER TABLE "worker_logs" DISABLE ROW LEVEL SECURITY;

ALTER TABLE "_prisma_migrations" DISABLE ROW LEVEL SECURITY;

COMMIT;
```

- [x] **Step 2: Conferir que R2 cobre as mesmas tabelas que M2**

Run: `cd BackEnd && diff <(grep -oE '^ALTER TABLE "[^"]+"' prisma/migrations/20261114121000_rls_deny_by_default/migration.sql) <(grep -oE '^ALTER TABLE "[^"]+"' prisma/rollback/20261114121000_rls_deny_by_default.down.sql) && echo r2-cobre-m2`
Expected: `r2-cobre-m2`.

- [x] **Step 3: T5 e T6 passam; suíte completa da etapa**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/scripts/db/__tests__/rls-migration-lifecycle.integration.test.ts 2>&1 | tail -30
docker compose -p contapassos-test --profile test run --rm --build integration-test 2>&1 | tail -40
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected:
- T5 e T6 PASS. A linha `[T6] migrate deploy falhou por lock_timeout em N ms` mostra N entre 2000 e 10000. Anotar N no relatório da etapa;
- suíte completa: os testes novos (T1, T2, T3, T5, T6) PASS; os existentes com o mesmo resultado da baseline.

Se o T6 falhar em `failedRow.n` (o Prisma não registrou a falha como esperado) ou em `rlsState` depois da falha (efeito parcial), **pare e reporte como lacuna de planejamento**. O procedimento de nova tentativa da Etapa 8 depende desse comportamento.

- [x] **Step 4: Checkpoint: revisar diff (sem commit)**

Run: `git status --short`
Expected: `BackEnd/prisma/rollback/` novo.

### Task 4.5: Parcelamento habilitado no serviço de integração

`CARD_INSTALLMENTS_ENABLED` tem padrão `false` (`BackEnd/src/config/env.ts:67`), e com ele `payment-quote.service.ts` devolve `options: []`. Por isso os casos 2x e 3x de `async-card-payment.integration.test.ts` falham com qualquer role. A variável entra só no `integration-test`: a âncora alimenta também `backend-test` e `backend-load`.

**Files:**
- Modify: `docker-compose.yml` (serviço `integration-test`, `environment`)

- [x] **Step 1: Habilitar o parcelamento na suíte de integração**

No `environment` de `integration-test`, logo depois de `DISABLE_WORKERS: "true"`:

```yaml
      # Parcelamento exercitado pela suite (async-card-payment 2x/3x); padrao do env.ts e false.
      CARD_INSTALLMENTS_ENABLED: "true"
```

- [x] **Step 2: Rodar a suíte completa com a role de runtime**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test run --rm --build integration-test 2>&1 | tail -40
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected: todos PASS, incluindo `async-card-payment` (13/13) e os testes de privilégio (T1, T2, T3, T5, T6).

- [x] **Step 3: Checkpoint: revisar diff (sem commit)**

Run: `git diff --stat docker-compose.yml && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: só o bloco `integration-test` alterado; `sem segredo`.

## Etapa 5: Wrapper de env, guarda de produção, scripts npm e `setup-local-env`

Comandos de teste da etapa: `cd BackEnd && npx vitest run src/scripts/db/__tests__`; `npm test`; `npx tsc --noEmit`.

Fato verificado: os scripts atuais carregam env com `import 'dotenv/config'`, que lê `BackEnd/.env` (perfil local) ou o arquivo apontado por `DOTENV_CONFIG_PATH`. `copy-events-to-local.mjs:15-17` e `setup-local-env.mjs:13` leem `.env.main` explicitamente com `dotenv.parse`. Hoje, `npm run db:deploy:production` executado em `BackEnd/` carregaria o `.env` **local** na guarda e no Prisma CLI. Por isso o comando de operador passa a ser sempre feito pelo wrapper desta etapa.

### Task 5.1: Guarda de produção exige owner e recusa banco local

**Files:**
- Modify: `BackEnd/scripts/local-environment.mjs:1` (exportar `localHosts`)
- Modify: `BackEnd/scripts/assert-production-database.mjs` (arquivo inteiro)
- Test: `BackEnd/src/scripts/db/__tests__/production-guard.test.ts`

- [x] **Step 1: Escrever o teste que falha**

`BackEnd/src/scripts/db/__tests__/production-guard.test.ts`:

```ts
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const guard = path.join(process.cwd(), 'scripts', 'assert-production-database.mjs');
// cwd vazio: o dotenv da guarda nao encontra .env e o teste controla todo o ambiente.
const emptyDir = mkdtempSync(path.join(tmpdir(), 'cp-guard-'));
const FAKE_PASSWORD = 'senha-falsa-do-teste';
const dbUrl = (user: string, host: string) => `postgresql://${user}:${FAKE_PASSWORD}@${host}`;
const remoteOwner = dbUrl('neondb_owner', 'ep-exemplo.invalid:5432/neondb');

function runGuard(env: Record<string, string>, cwd = emptyDir) {
  return spawnSync(process.execPath, [guard], { cwd, env: { PATH: process.env.PATH ?? '', SYSTEMROOT: process.env.SYSTEMROOT ?? '', ...env }, encoding: 'utf8' });
}

describe('assert-production-database', () => {
  it('exige NODE_ENV=production explicito', () => {
    const run = runGuard({ DATABASE_URL: remoteOwner });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('NODE_ENV=production');
  });

  it('NODE_ENV=production dentro do .env nao libera a guarda', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'cp-guard-env-'));
    writeFileSync(path.join(dir, '.env'), `NODE_ENV=production\nDATABASE_URL=${remoteOwner}\n`);
    const run = runGuard({}, dir);
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('NODE_ENV=production');
  });

  it.each(['127.0.0.1', 'LOCALHOST', 'localhost.', '127.0.0.2', '0.0.0.0', '[::ffff:127.0.0.1]', '[::1]', 'host.docker.internal', 'db.localhost'])('recusa banco local (%s)', (host) => {
    const run = runGuard({ NODE_ENV: 'production', DATABASE_URL: dbUrl('neondb_owner', `${host}:5432/neondb`) });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('banco local');
  });

  it('recusa role que nao e a owner', () => {
    const run = runGuard({ NODE_ENV: 'production', DATABASE_URL: dbUrl('cp_api_v1', 'ep-exemplo.invalid/neondb') });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('role owner');
  });

  it('DB_OWNER_ROLE nao troca a role exigida', () => {
    const run = runGuard({ NODE_ENV: 'production', DB_OWNER_ROLE: 'cp_api_v1', DATABASE_URL: dbUrl('cp_api_v1', 'ep-exemplo.invalid/neondb') });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('role owner (neondb_owner)');
  });

  it('recusa DIRECT_URL fora da owner mesmo com DATABASE_URL correta', () => {
    const run = runGuard({ NODE_ENV: 'production', DATABASE_URL: remoteOwner, DIRECT_URL: dbUrl('cp_api_v1', 'ep-exemplo.invalid/neondb') });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('DIRECT_URL');
  });

  it('aceita pooler e direto do mesmo endpoint', () => {
    const run = runGuard({ NODE_ENV: 'production', DATABASE_URL: dbUrl('neondb_owner', 'ep-a-pooler.regiao.invalid/neondb'), DIRECT_URL: dbUrl('neondb_owner', 'ep-a.regiao.invalid/neondb') });
    expect(run.status, run.stderr).toBe(0);
  });

  it('recusa endpoints diferentes', () => {
    const run = runGuard({ NODE_ENV: 'production', DATABASE_URL: dbUrl('neondb_owner', 'ep-a.regiao.invalid/neondb'), DIRECT_URL: dbUrl('neondb_owner', 'ep-b.regiao.invalid/neondb') });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('mesmo endpoint');
  });

  it('recusa bancos diferentes', () => {
    const run = runGuard({ NODE_ENV: 'production', DATABASE_URL: dbUrl('neondb_owner', 'ep-a.regiao.invalid/neondb'), DIRECT_URL: dbUrl('neondb_owner', 'ep-a.regiao.invalid/outro') });
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain('mesmo banco');
  });

  it('aceita owner remoto sem exibir a senha', () => {
    const run = runGuard({ NODE_ENV: 'production', DATABASE_URL: remoteOwner, DIRECT_URL: remoteOwner });
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('como neondb_owner no banco neondb');
    expect(`${run.stdout}${run.stderr}`).not.toContain(FAKE_PASSWORD);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/production-guard.test.ts`
Expected: FAIL em: NODE_ENV dentro do .env, os apelidos de host local (exceto 127.0.0.1), DB_OWNER_ROLE, endpoints/bancos diferentes e na mensagem de aceite. PASS em exige NODE_ENV, recusa role e recusa DIRECT_URL (que a versão já implementada cobre).

- [x] **Step 3: Exportar `localHosts`**

Em `BackEnd/scripts/local-environment.mjs`, manter o `export` em `export const localHosts = new Set([` (linha 1) e acrescentar, logo depois do `Set`:

```js
// Usado pela guarda de producao para recusar qualquer apelido de host local.
// O URL do Node ja converte o hostname para minusculas, normaliza IPv4 e comprime IPv6 (::ffff:127.0.0.1 vira ::ffff:7f00:1).
export function isLocalHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (localHosts.has(host) || host === '0.0.0.0' || host === '::') return true;
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^::ffff:(127\.|7f[0-9a-f]{2}:)/.test(host)) return true;
  return /\.(localhost|local|internal)$/.test(host);
}
```

- [x] **Step 4: Reescrever a guarda**

`BackEnd/scripts/assert-production-database.mjs`:

```js
// Comandos de producao: somente owner (neondb_owner), banco remoto, NODE_ENV=production explicito no SHELL.
// Uso: NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run <script>:production
// NODE_ENV e lido ANTES de carregar qualquer arquivo env: um NODE_ENV dentro de .env/.env.main nunca libera a guarda.
import { isLocalHost } from './local-environment.mjs';

const shellNodeEnv = process.env.NODE_ENV;
const OWNER_ROLE = 'neondb_owner';
const { default: dotenv } = await import('dotenv');
dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || undefined, quiet: true });

if (shellNodeEnv !== 'production') throw new Error('Migrations de producao exigem NODE_ENV=production explicito no shell do operador. Para Docker local, use npm run db:deploy.');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL nao configurada');

const targets = [];
for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
  const value = process.env[key];
  if (!value) continue;
  let url;
  try { url = new URL(value); } catch { throw new Error(`${key} invalida`); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error(`${key} deve ser PostgreSQL`);
  if (isLocalHost(url.hostname)) throw new Error(`${key} aponta para banco local; comando de producao recusado`);
  if (decodeURIComponent(url.username) !== OWNER_ROLE) throw new Error(`${key} deve usar a role owner (${OWNER_ROLE}); comandos de producao rodam somente como owner`);
  targets.push({ endpoint: url.hostname.toLowerCase().replace(/\.$/, '').replace(/-pooler(?=\.)/, ''), database: url.pathname.replace(/^\//, '') });
}
const [first, ...others] = targets;
for (const other of others) {
  if (other.endpoint !== first.endpoint) throw new Error('DATABASE_URL e DIRECT_URL devem apontar para o mesmo endpoint (desconsiderando -pooler)');
  if (other.database !== first.database) throw new Error('DATABASE_URL e DIRECT_URL devem apontar para o mesmo banco');
}
console.log(`[MigrationGuard] Comando explicito de producao como ${OWNER_ROLE} no banco ${first.database}; nao use no desenvolvimento.`);
```

- [x] **Step 5: Rodar e ver passar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/production-guard.test.ts`
Expected: PASS, 18 testes (9 casos de host local).

- [x] **Step 6: Checkpoint: revisar diff (sem commit)**

Run: `git diff --stat && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: `sem segredo`. As URLs do teste são montadas por `dbUrl()` com senha e host fictícios (`.invalid`).

### Task 5.2: Wrapper `run-with-env-file.mjs` (comando de operador)

**Files:**
- Create: `BackEnd/scripts/run-with-env-file.mjs`
- Test: `BackEnd/src/scripts/db/__tests__/run-with-env-file.test.ts`

- [x] **Step 1: Escrever o teste que falha**

`BackEnd/src/scripts/db/__tests__/run-with-env-file.test.ts`:

```ts
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const wrapper = path.join(process.cwd(), 'scripts', 'run-with-env-file.mjs');
const dir = mkdtempSync(path.join(tmpdir(), 'cp-envfile-'));
const FAKE = 'valor-secreto-do-teste';
const fileUrl = `postgresql://dono:${FAKE}@ep-exemplo.invalid/neondb`;
const envFile = path.join(dir, 'operador.env');
writeFileSync(envFile, ['NODE_ENV=production', `DATABASE_URL=${fileUrl}`, 'OUTRA=1'].join('\n'));
const probe = path.join(dir, 'probe.cjs');
writeFileSync(probe, 'const fs = require("node:fs"); const p = process.env.DOTENV_CONFIG_PATH; console.log(JSON.stringify({ nodeEnv: process.env.NODE_ENV ?? null, databaseUrl: process.env.DATABASE_URL, directUrl: process.env.DIRECT_URL, dotenvVazio: !!p && fs.existsSync(p) && fs.readFileSync(p, "utf8") === "", outra: process.env.OUTRA }));');
const baseEnv = { PATH: process.env.PATH ?? '', SYSTEMROOT: process.env.SYSTEMROOT ?? '' };

function run(args: string[], env: Record<string, string> = {}) {
  return spawnSync(process.execPath, [wrapper, ...args], { env: { ...baseEnv, ...env }, encoding: 'utf8' });
}

describe('run-with-env-file', () => {
  it('aplica as variaveis do arquivo sobre o ambiente, sem herdar NODE_ENV do arquivo', () => {
    const result = run([envFile, '--', process.execPath, probe], { NODE_ENV: 'test', DATABASE_URL: 'postgresql://local:x@127.0.0.1/dev' });
    expect(result.status, result.stderr).toBe(0);
    const seen = JSON.parse(result.stdout.trim().split('\n').pop()!);
    expect(seen).toEqual({ nodeEnv: 'test', databaseUrl: fileUrl, directUrl: fileUrl, dotenvVazio: true, outra: '1' });
    expect(result.stderr).toContain('[EnvFile] 3 variaveis de operador.env (valores nao exibidos).');
    expect(result.stderr).not.toContain(FAKE);
  });

  it('recusa uso sem separador', () => {
    expect(run([envFile, process.execPath, probe]).status).toBe(2);
  });

  it('recusa arquivo inexistente', () => {
    const result = run([path.join(dir, 'nao-existe.env'), '--', process.execPath, probe]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Arquivo inexistente');
  });

  it('recusa arquivo sem DATABASE_URL', () => {
    const vazio = path.join(dir, 'vazio.env');
    writeFileSync(vazio, 'OUTRA=1\n');
    const result = run([vazio, '--', process.execPath, probe]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('sem DATABASE_URL');
  });

  it('NODE_ENV=production no arquivo nao libera a guarda de producao (regressao)', () => {
    const guard = path.join(process.cwd(), 'scripts', 'assert-production-database.mjs');
    const ownerFile = path.join(dir, 'owner.env');
    writeFileSync(ownerFile, ['NODE_ENV=production', 'DB_OWNER_ROLE=cp_api_v1', `DATABASE_URL=postgresql://${'neondb_owner'}:${FAKE}@ep-exemplo.invalid/neondb`].join('\n'));
    const semShell = run([ownerFile, '--', process.execPath, guard]);
    expect(semShell.status).not.toBe(0);
    expect(semShell.stderr).toContain('NODE_ENV=production');
    const comShell = run([ownerFile, '--', process.execPath, guard], { NODE_ENV: 'production' });
    expect(comShell.status, comShell.stderr).toBe(0);
    expect(`${comShell.stdout}${comShell.stderr}`).not.toContain(FAKE);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/run-with-env-file.test.ts`
Expected: FAIL nos 5 testes antes do wrapper (`Cannot find module ...run-with-env-file.mjs`; status 1 em vez de 0 ou 2); com o wrapper já existente, falham só o primeiro (`dotenvVazio`) e o de regressão.

- [x] **Step 3: Implementar o wrapper**

`BackEnd/scripts/run-with-env-file.mjs`:

```js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Executa um comando com as variaveis de um arquivo env (ex.: .env.main, owner de producao), sem exibir valores.
// - NODE_ENV nunca vem do arquivo: precisa ser explicito no shell do operador.
// - Os valores do arquivo prevalecem sobre o ambiente. O Prisma CLI carrega BackEnd/.env sem sobrescrever
//   variaveis ja definidas, entao DATABASE_URL/DIRECT_URL do arquivo vencem o perfil local.
// - DOTENV_CONFIG_PATH aponta para um arquivo VAZIO temporario: o `import 'dotenv/config'` dos filhos nao
//   reintroduz o NODE_ENV do arquivo nem mistura o .env local. O filho ve exatamente shell + arquivo.
const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [fileArg, separator, command, ...args] = process.argv.slice(2);
if (!fileArg || separator !== '--' || !command) {
  console.error('Uso: node scripts/run-with-env-file.mjs <arquivo-env> -- <comando> [args...]');
  process.exit(2);
}
const file = path.resolve(backend, fileArg);
if (!fs.existsSync(file)) {
  console.error(`[EnvFile] Arquivo inexistente: ${path.basename(file)}`);
  process.exit(2);
}
const values = dotenv.parse(fs.readFileSync(file));
delete values.NODE_ENV;
if (!values.DATABASE_URL) {
  console.error(`[EnvFile] ${path.basename(file)} sem DATABASE_URL`);
  process.exit(2);
}
// Sem DIRECT_URL no arquivo, o Prisma CLI usaria a DIRECT_URL do .env local: forcar a do arquivo.
values.DIRECT_URL ||= values.DATABASE_URL;
console.error(`[EnvFile] ${Object.keys(values).length} variaveis de ${path.basename(file)} (valores nao exibidos).`);

const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-envfile-'));
const emptyEnv = path.join(emptyDir, 'vazio.env');
fs.writeFileSync(emptyEnv, '');
const cleanup = () => fs.rmSync(emptyDir, { recursive: true, force: true });

const useShell = process.platform === 'win32'; // npm/npx sao .cmd no Windows
const quote = (value) => (useShell && /\s/.test(value) ? `"${value}"` : value);
const child = spawn(quote(command), args.map(quote), {
  cwd: backend,
  stdio: 'inherit',
  shell: useShell,
  env: { ...process.env, ...values, DOTENV_CONFIG_PATH: emptyEnv, DOTENV_CONFIG_QUIET: 'true' },
});
child.on('error', (error) => {
  cleanup();
  console.error(`[EnvFile] Falha ao iniciar o comando: ${error.code ?? error.name}`);
  process.exit(1);
});
child.on('exit', (code, signal) => {
  cleanup();
  process.exit(signal ? 1 : (code ?? 1));
});
```

- [x] **Step 4: Rodar e ver passar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/run-with-env-file.test.ts`
Expected: PASS, 5 testes.

- [x] **Step 5: Provar a precedência sobre o `.env` local no Prisma CLI (somente local)**

Pré-condição: `cd BackEnd && npm run local:up`. O `BackEnd/.env` aponta para `contapassos_dev`; o arquivo temporário aponta para o banco legado `contapassos`, no mesmo container. `migrate status` só lê.

Run:
```bash
cd BackEnd
printf "DATABASE_URL=postgresql://postgres:postgres123@127.0.0.1:55432/contapassos\n" > /tmp/precedencia.env
node scripts/run-with-env-file.mjs /tmp/precedencia.env -- npx prisma migrate status 2>&1 | grep -E 'Datasource|EnvFile'
rm /tmp/precedencia.env
```
Expected: `[EnvFile] 2 variaveis de precedencia.env (valores nao exibidos).` e `Datasource "db": PostgreSQL database "contapassos", schema "public" at "127.0.0.1:55432"`. Se aparecer `contapassos_dev`, o Prisma sobrescreveu as variáveis: pare e reporte como lacuna de planejamento, porque o comando de produção dependeria disso.

- [x] **Step 6: Checkpoint: revisar diff (sem commit)**

Run: `git status --short && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: wrapper e teste novos; `sem segredo`.

### Task 5.3: Scripts npm de produção (todos atrás da guarda)

**Files:**
- Modify: `BackEnd/package.json:12` e o bloco inserido nas Tasks 2.3 e 3.3

- [x] **Step 1: Substituir a linha 12 (`db:deploy:production`)**

```json
    "db:deploy:production": "node scripts/assert-production-database.mjs && prisma migrate deploy && tsx src/scripts/db/verify-privileges.ts --expect=schema",
```
A verificação pós-migration usa o modo `schema` (não exige roles de login). Assim, uma migration futura que crie tabela sem política faz o comando terminar com código 1 e relatório de falha.

- [x] **Step 2: Inserir os scripts de operador depois de `"db:roles:ensure:local"`**

```json
    "db:roles:ensure:production": "node scripts/assert-production-database.mjs && tsx src/scripts/db/ensure-runtime-roles.ts --password-prompt",
    "db:verify-privileges:production": "node scripts/assert-production-database.mjs && tsx src/scripts/db/verify-privileges.ts",
    "db:status:production": "node scripts/assert-production-database.mjs && prisma migrate status",
    "db:resolve-rolled-back:production": "node scripts/assert-production-database.mjs && prisma migrate resolve --rolled-back",
    "db:rollback-rls:production": "node scripts/assert-production-database.mjs && prisma db execute --schema prisma/schema.prisma --file prisma/rollback/20261114121000_rls_deny_by_default.down.sql",
```

O npm acrescenta os argumentos depois de `--` ao fim do último comando da cadeia. Exemplos: `npm run db:verify-privileges:production -- --expect=pre`; `npm run db:resolve-rolled-back:production -- 20261114121000_rls_deny_by_default`.

- [x] **Step 3: Conferir que todos os scripts `:production` passam pela guarda**

Run: `cd BackEnd && node -e "const s=require('./package.json').scripts; const bad=Object.entries(s).filter(([k,v])=>k.endsWith(':production')&&!v.startsWith('node scripts/assert-production-database.mjs && ')); console.log(bad.length===0?'guarda-ok':bad.map(([k])=>k).join(','))"`
Expected: `guarda-ok`

- [x] **Step 4: Conferir que a guarda recusa o perfil local por cada script**

Run:
```bash
cd BackEnd
for s in db:status:production db:verify-privileges:production db:roles:ensure:production db:rollback-rls:production; do
  NODE_ENV=production npm run --silent $s 2>&1 | grep -oE "aponta para banco local|deve usar a role owner" | head -1
done
```
Expected: quatro linhas `aponta para banco local`. O `BackEnd/.env` local aponta para 127.0.0.1 e a guarda recusa antes de qualquer conexão.

- [x] **Step 5: Checkpoint: revisar diff (sem commit)**

Run: `git diff BackEnd/package.json`
Expected: só as linhas desta tarefa e das Tasks 2.3 e 3.3.

### Task 5.4: `setup-local-env.mjs` gera o perfil dev com role de runtime

**Files:**
- Modify: `BackEnd/scripts/setup-local-env.mjs:29` (inserir helpers depois da linha) e `:39-40` (URLs)

- [x] **Step 1: Inserir os helpers depois da linha 29 (`const secret = ...`)**

```js
// Roles de runtime locais (Spec RLS, secao 4.3). Senhas geradas uma vez e preservadas em .env.local.
// Formato atende validateRuntimeRolePassword (src/scripts/db/runtime-role-password.ts): alfabeto de URL e 3+ classes.
const runtimePassword = key => {
  if (previousLocal[key]) return previousLocal[key];
  for (;;) {
    const value = `Cp-${crypto.randomBytes(24).toString('base64url')}-9a`;
    if (!/(.)\1\1/.test(value)) return value;
  }
};
const localDatabase = '127.0.0.1:55432/contapassos_dev';
const runtimeUrl = (role, password) => `postgresql://${role}:${password}@${localDatabase}`;
const rolePasswords = {
  CP_API_V1_PASSWORD: runtimePassword('CP_API_V1_PASSWORD'),
  CP_WORKERS_V1_PASSWORD: runtimePassword('CP_WORKERS_V1_PASSWORD'),
  CP_WHATSAPP_V1_PASSWORD: runtimePassword('CP_WHATSAPP_V1_PASSWORD'),
};
```

- [x] **Step 2: Substituir as linhas 39-40 (`DATABASE_URL` e `DIRECT_URL`) por**

```js
  // Aplicacao com role de runtime; Prisma CLI (migrations, studio de schema) usa DIRECT_URL com o owner local.
  DATABASE_URL: runtimeUrl('cp_api_v1', rolePasswords.CP_API_V1_PASSWORD),
  DIRECT_URL: `postgresql://postgres:postgres123@${localDatabase}`,
  ...rolePasswords,
  LOCAL_WORKERS_DATABASE_URL: runtimeUrl('cp_workers_v1', rolePasswords.CP_WORKERS_V1_PASSWORD),
  LOCAL_WHATSAPP_DATABASE_URL: runtimeUrl('cp_whatsapp_v1', rolePasswords.CP_WHATSAPP_V1_PASSWORD),
```
`postgres:postgres123` é a credencial local já presente nas linhas 39-40 originais e no `docker-compose.yml:127`. Não é segredo novo.

- [x] **Step 3: Conferir a sintaxe sem executar**

Run: `cd BackEnd && node --check scripts/setup-local-env.mjs && echo sintaxe-ok`
Expected: `sintaxe-ok`. A execução fica na Task 6.1, porque reescreve o perfil local.

- [x] **Step 4: Suítes da etapa**

Run: `cd BackEnd && npx tsc --noEmit && npm test 2>&1 | tail -8`
Expected: tsc sem erros; unitários com a contagem da baseline (Task 1.1, Step 4) mais os novos (`privilege-checks` 4, `cli-output` 3, `runtime-role-password` 6, `production-guard` 27, `run-with-env-file` 5), todos PASS.

- [x] **Step 5: Checkpoint: revisar diff (sem commit)**

Run: `git diff --stat && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: `sem segredo`.

### Task 5.5: CLI `db:probe-login` (login de role de runtime numa tabela, somente leitura)

Objetivo: testar, antes de cada corte (Spec, Rollout passo 6), o login de cada role no mesmo formato de host do serviço (primário e réplica), sem imprimir a URL. Também substitui comandos `node -e` na validação local.

**Files:**
- Create: `BackEnd/src/scripts/db/probe-login.ts`
- Modify: `BackEnd/package.json` (script depois de `"db:verify-privileges"`)

- [x] **Step 1: Implementar**

`BackEnd/src/scripts/db/probe-login.ts`:

```ts
import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { describeError } from './cli-output.js';

// Testa o login de uma role de runtime e uma leitura de tabela de negocio, em transacao READ ONLY.
// Le DATABASE_URL do ambiente (em producao, via run-with-env-file com arquivo temporario). Nao imprime a URL.
async function main(): Promise<number> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('[probe-login] DATABASE_URL nao configurada');
    return 2;
  }
  const db = new PrismaClient({ datasourceUrl: url, log: [] });
  try {
    const [row] = await db.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        return tx.$queryRaw<{ role: string; database: string; replica: boolean; eventos: number }[]>`
          SELECT current_user::text AS role, current_database()::text AS database,
                 pg_is_in_recovery() AS replica, (SELECT count(*)::int FROM eventos) AS eventos`;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15_000 },
    );
    console.log(JSON.stringify(row));
    return 0;
  } finally {
    await db.$disconnect();
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(`[probe-login] falha: ${describeError(error)}`);
    process.exitCode = 1;
  });
```

- [x] **Step 2: Registrar o script**

```json
    "db:probe-login": "tsx src/scripts/db/probe-login.ts",
```

- [x] **Step 3: Testar no perfil de teste com cada role**

Run (raiz):
```bash
docker compose -p contapassos-test --profile test up -d --wait postgres-test
docker compose -p contapassos-test --profile test run --rm --build migrate-test
for r in "cp_api_v1:TestApiRuntime-2026-local-only-x9Q" "cp_workers_v1:TestWorkersRuntime-2026-local-only-x9Q" "cp_whatsapp_v1:TestWhatsappRuntime-2026-local-only-x9Q"; do
  docker compose -p contapassos-test --profile test run --rm -e DATABASE_URL="postgresql://${r}@postgres-test:5432/contapassos_test" migrate-test npm run --silent db:probe-login
done
docker compose -p contapassos-test --profile test run --rm -e DATABASE_URL="postgresql://cp_api_v1:senha-errada-de-proposito-2026-xyz@postgres-test:5432/contapassos_test" migrate-test npm run --silent db:probe-login; echo exit=$?
docker compose -p contapassos-test --profile test --profile load down --remove-orphans
```
Expected:
- três linhas JSON `{"role":"cp_api_v1","database":"contapassos_test","replica":false,"eventos":0}`, uma para cada role;
- a tentativa com senha errada imprime `[probe-login] falha: ...` sem a senha nem a URL, e `exit=1`.

- [x] **Step 4: Typecheck e checkpoint (sem commit)**

Run: `cd BackEnd && npx tsc --noEmit && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: tsc sem erros; `sem segredo`.

### Task 5.6: Guarda de produção normaliza o host pelo parser `http:` (achado Menor da re-revisão da Etapa 5)

Achado: `new URL('postgresql://...')` trata o host como opaco e não normaliza formas curtas de IPv4 (`127.1`, `2130706433`, `0x7f000001`, `0177.0.0.1`, `0`) nem decodifica `%6Cocalhost`. Elas passavam em `isLocalHost`. O parser `http:` normaliza todas elas. Host inválido passa a ser recusado.

**Files:**
- Modify: `BackEnd/scripts/local-environment.mjs` (`normalizeHost`, `isLocalHost`)
- Modify: `BackEnd/scripts/assert-production-database.mjs` (comparação de endpoint)
- Test: `BackEnd/src/scripts/db/__tests__/production-guard.test.ts`, `BackEnd/src/scripts/db/__tests__/run-with-env-file.test.ts`

- [x] **Step 1: Escrever os testes que falham**

Em `production-guard.test.ts`:
- trocar `import { mkdtempSync, writeFileSync } from 'node:fs'` por `import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'` e `import { describe, expect, it } from 'vitest'` por `import { afterAll, describe, expect, it } from 'vitest'`;
- registrar todo diretório temporário (`cp-guard-*`) numa lista `tempDirs` por um helper `makeTempDir(prefix)` e acrescentar `afterAll(() => { for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true }); });`;
- no `it.each` de host local, acrescentar `'127.1'`, `'2130706433'`, `'0x7f000001'`, `'0177.0.0.1'`, `'0'`, `'localhost.localdomain'`, `'ip6-localhost'` e `'%6Cocalhost'` (17 casos);
- acrescentar o caso de host inválido:

```ts
  it('recusa host invalido', () => {
    const run = runGuard({ NODE_ENV: 'production', DATABASE_URL: dbUrl('neondb_owner', 'exa mple:5432/neondb') });
    expect(run.status).not.toBe(0);
  });
```

Em `run-with-env-file.test.ts`: o mesmo `afterAll` com `rmSync(dir, { recursive: true, force: true })` para o diretório `cp-envfile-*`.

- [x] **Step 2: Rodar e ver falhar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/production-guard.test.ts`
Expected: FAIL nos casos `127.1`, `2130706433`, `0x7f000001`, `0177.0.0.1`, `0`, `localhost.localdomain`, `ip6-localhost` e `%6Cocalhost` (a guarda atual os aceita). `recusa host invalido` PASS (o `new URL` de `postgresql:` já rejeita o espaço).

- [x] **Step 3: Implementar `normalizeHost` e atualizar `isLocalHost`**

Em `BackEnd/scripts/local-environment.mjs`, substituir o bloco de `isLocalHost` (comentário e função) por:

```js
// Usado pela guarda de producao para recusar qualquer apelido de host local.
// O URL de `postgresql:` NAO normaliza o host (e opaco). A normalizacao vem do parser `http:`, que decodifica %,
// normaliza IPv4 (127.1, 2130706433, 0x7f000001, 0177.0.0.1 e 0 viram 127.0.0.1/0.0.0.0) e comprime IPv6
// (::ffff:127.0.0.1 vira ::ffff:7f00:1).
export function normalizeHost(hostname) {
  try {
    return new URL(`http://${hostname}`).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return null;
  }
}

const extraLocalHosts = new Set(['localhost.localdomain', 'ip6-localhost']);

export function isLocalHost(hostname) {
  const normalized = normalizeHost(hostname);
  if (normalized === null) return true; // host invalido: recusado
  const host = normalized.replace(/^\[|\]$/g, '');
  if (localHosts.has(host) || extraLocalHosts.has(host) || host === '0.0.0.0' || host === '::') return true;
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^::ffff:(127\.|7f[0-9a-f]{2}:)/.test(host)) return true;
  return /\.(localhost|local|internal)$/.test(host);
}
```

Em `BackEnd/scripts/assert-production-database.mjs`: importar `normalizeHost` junto com `isLocalHost` e trocar `url.hostname.toLowerCase().replace(/\.$/, '')` por `(normalizeHost(url.hostname) ?? '')` na montagem de `endpoint` (o `.replace(/-pooler(?=\.)/, '')` continua depois).

- [x] **Step 4: Rodar e ver passar**

Run: `cd BackEnd && npx vitest run src/scripts/db/__tests__/production-guard.test.ts src/scripts/db/__tests__/run-with-env-file.test.ts`
Expected: PASS, 27 testes na guarda e 5 no wrapper.

- [x] **Step 5: Verificações e checkpoint (sem commit)**

Run: `cd BackEnd && npx tsc --noEmit && npm test 2>&1 | tail -6`, a Task 5.3 Step 4 (quatro linhas `aponta para banco local`) e `git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo"`.
Expected: tsc sem erros; unitários todos PASS; `sem segredo`.

### Task 5.7: Teste de ida e volta do `setup-local-env` (preservação da URL de notificação)

**Files:**
- Modify: `BackEnd/scripts/setup-local-env.mjs` (chave `LOCAL_REAL_MERCADOPAGO_NOTIFICATION_URL`, já aplicada na revisão da Etapa 6)
- Test: execução em diretório temporário, sem arquivo versionado

- [x] **Step 1: Ida e volta em diretório temporário com fonte fictícia**

Copiar `setup-local-env.mjs`, `local-environment.mjs` e `node_modules/dotenv` para `<tmp>/BackEnd/` (com `<tmp>/frontEnd/` vazio). Criar `.env.local` e `.env` com `LOCAL_DEVELOPMENT='true'` e `MERCADOPAGO_NOTIFICATION_URL='https://fake.invalid/api/webhooks/mercadopago'`, e um `fonte.env` com valores falsos de `MERCADOPAGO_ACCESS_TOKEN_PROD`, `MERCADOPAGO_PUBLIC_KEY_PROD`, `MERCADOPAGO_WEBHOOK_SECRET` e `RESEND_API_KEY`. Nunca usar `.env.main`. Rodar, nesta ordem: `node scripts/setup-local-env.mjs --mock`, de novo `--mock`, `node scripts/setup-local-env.mjs --source-env fonte.env` e `--mock` outra vez.
Expected, sem imprimir valores: depois de cada execução, `LOCAL_REAL_MERCADOPAGO_NOTIFICATION_URL` em `.env.local` continua preenchida e `CP_API_V1_PASSWORD` tem o mesmo comprimento; no modo mock `MERCADOPAGO_NOTIFICATION_URL` fica vazia; no modo real ela volta preenchida. Conferência final da URL real: `node -e "const f=require('fs').readFileSync('.env.local','utf8');console.log(/^MERCADOPAGO_NOTIFICATION_URL=['\"]?https:/m.test(f)?'real-com-url':'sem-url')"` imprime `real-com-url` depois do modo real. O valor é gravado entre aspas simples, então o regex precisa de `['\"]?`.

- [x] **Step 2: Nos arquivos reais, só o modo mock e com backup**

Fazer backup de `BackEnd/.env` e `.env.local` fora do repositório e rodar `npm run local:env -- --mock --source-env .env.local`. Expected: mesmo perfil mock, senhas `CP_*_PASSWORD`, `LOCAL_ACCOUNT_PASSWORD` e `JWT_SECRET` idênticos, URL real guardada na chave nova. O modo real exige o `.env.main` (usuário).

- [x] **Step 3: Checkpoint (sem commit)**

Run: `git diff -- BackEnd/scripts/setup-local-env.mjs | grep -nE "neon\.tech|npg_" || echo "sem segredo"`
Expected: `sem segredo`.

## Etapa 6: Validação no dev local (medição de M2 e smoke em modo mock)

Pré-condição: Etapas 1 a 5 aprovadas pelo Revisor. Esta etapa altera o perfil local (`BackEnd/.env`, `.env.local`) e o banco `contapassos_dev`. Nada sai da máquina: modo mock, sem cobrança, sem e-mail e sem WhatsApp reais.

Quem executa: o Implementador prepara o ambiente e coleta as evidências (Tasks 6.1 e 6.2). O smoke funcional da Task 6.3 é feito pelo usuário no navegador, com a sessão principal acompanhando os logs. O passo de senha sem eco (Task 6.2, Step 3) também é do usuário, porque exige um terminal interativo.

### Task 6.1: Perfil local em modo mock com role de runtime

**Files:** nenhum arquivo versionado. Altera `BackEnd/.env` e `BackEnd/.env.local`, ambos gitignored.

- [x] **Step 1: Subir a infraestrutura local**

Run: `cd BackEnd && npm run local:up`
Expected: `postgres`, `app-redis` e `bullmq-redis` `Healthy`/`Started`.

- [x] **Step 2: Gerar o perfil mock sem ler `.env.main`**

Run: `cd BackEnd && npm run local:env -- --mock --source-env .env.local`
Expected: `Perfil local ativo; APIs simuladas. ...`. Com `--source-env .env.local`, o script não abre `.env.main`; no modo mock nenhuma credencial de API é copiada.

- [x] **Step 3: Conferir as roles das URLs sem exibir senhas**

Run:
```bash
cd BackEnd
node -e "require('dotenv').config(); for (const k of ['DATABASE_URL','DIRECT_URL','LOCAL_WORKERS_DATABASE_URL','LOCAL_WHATSAPP_DATABASE_URL']) { const u = new URL(process.env[k]); console.log(k, u.username, u.host + u.pathname); } console.log('PAYMENT_GATEWAY', process.env.PAYMENT_GATEWAY, 'RESEND', process.env.RESEND_API_KEY === 'local-development-disabled' ? 'desligado' : 'ATENCAO');"
```
Expected:
```
DATABASE_URL cp_api_v1 127.0.0.1:55432/contapassos_dev
DIRECT_URL postgres 127.0.0.1:55432/contapassos_dev
LOCAL_WORKERS_DATABASE_URL cp_workers_v1 127.0.0.1:55432/contapassos_dev
LOCAL_WHATSAPP_DATABASE_URL cp_whatsapp_v1 127.0.0.1:55432/contapassos_dev
PAYMENT_GATEWAY mock RESEND desligado
```

- [x] **Step 4: Estado antes das migrations**

Run:
```bash
cd BackEnd
npm run db:migrate:status 2>&1 | tail -6
npm run db:verify-privileges -- --expect=pre; echo exit=$?
```
Expected:
- status lista como pendentes `20261114120000_runtime_role_grants` e `20261114121000_rls_deny_by_default`, e eventuais migrations anteriores ainda não aplicadas no dev;
- relatório `pre` com `currentUser` e `owner` = `postgres`; `pre-conjunto-de-tabelas` `ok: true`; `exit=0`.

Se `roles-estranhas` listar alguma role, anote-a no relatório e não remova nada sem decisão do usuário.

### Task 6.2: Aplicar M1 e M2 no dev, medir M2 e criar as roles

- [x] **Step 1: Aplicar as migrations**

Run: `cd BackEnd && npm run db:deploy 2>&1 | tail -8`
Expected: `Applying migration 20261114120000_runtime_role_grants`, `Applying migration 20261114121000_rls_deny_by_default` e `All migrations have been successfully applied.`

- [x] **Step 2: Medir a duração de M2 (tempo em que os locks ACCESS EXCLUSIVE ficam retidos)**

Run (somente leitura, no container de dev):
```bash
docker exec conta-passos-db psql -U postgres -d contapassos_dev -tAc "SELECT migration_name, round(extract(epoch FROM (finished_at - started_at)) * 1000) AS ms FROM _prisma_migrations WHERE migration_name IN ('20261114120000_runtime_role_grants', '20261114121000_rls_deny_by_default') ORDER BY 1"
docker exec conta-passos-db psql -U postgres -d contapassos_dev -tAc "SELECT sum(n_live_tup) FROM pg_stat_user_tables WHERE schemaname = 'public'"
```
Expected: duas linhas `nome|ms` e a contagem aproximada de linhas do banco dev. Registrar os dois valores no relatório da etapa e na seção "Duração medida" do runbook (Task 7.3).

`ENABLE ROW LEVEL SECURITY` e `CREATE POLICY` só alteram o catálogo. A duração não cresce com o volume de dados; em produção, o que pode crescer é a espera por lock, que o `lock_timeout` de 2s limita por comando. Valor esperado: centenas de milissegundos. Se M2 passar de 5000 ms no dev, reporte antes de seguir.

- [ ] **Step 3: Criar as roles (duas por variável local e a terceira pelo modo interativo)**

Implementador, em Git Bash:
```bash
cd BackEnd
npm run db:roles:ensure:local -- --password-env --roles=cp_api_v1,cp_workers_v1
```
Expected: `cp_api_v1: criada`, `cp_workers_v1: criada` e as associações ao grupo.

Usuário, em PowerShell (terminal interativo), para validar o modo sem eco que será usado em produção:
O ensaio passa pela mesma cadeia de produção (wrapper, npm, tsx). Crie um arquivo temporário fora do repositório contendo só `DATABASE_URL` e `DIRECT_URL` do owner local (`postgres@127.0.0.1:55432/contapassos_dev`, copiadas de `BackEnd/.env.local`; abra o arquivo no editor, não imprima no terminal) e rode:
```powershell
cd C:\Users\pedro\Documents\GitHub\ContaPassos\BackEnd
$env:NODE_ENV = 'development'; node scripts/run-with-env-file.mjs <arquivo-temp> -- npm run db:roles:ensure:local -- --password-prompt --roles=cp_whatsapp_v1; Remove-Item Env:NODE_ENV
Remove-Item <arquivo-temp>
```
O wrapper não exige `NODE_ENV=production` (ele só impede que o valor venha do arquivo), e o script `:local` tem a guarda local (`NODE_ENV=development` mais URLs locais). Quando o prompt pedir, cole duas vezes o valor de `CP_WHATSAPP_V1_PASSWORD`, que está em `BackEnd/.env.local` (abra o arquivo no editor; não imprima no terminal).
Expected: nenhum caractere aparece enquanto digita ou cola; `cp_whatsapp_v1: criada` e `associada a contapassos_app`.

- [ ] **Step 4: Verificação pós**

Run: `cd BackEnd && npm run db:verify-privileges -- --expect=post; echo exit=$?`
Expected: `"ok": true`, `tables.count` 89, `rlsEnabled` 90, `exit=0`.

- [ ] **Step 5: Login de cada role numa tabela de negócio**

Run:
```bash
cd BackEnd
npm run --silent db:probe-login
for k in LOCAL_WORKERS_DATABASE_URL LOCAL_WHATSAPP_DATABASE_URL; do
  DATABASE_URL="$(node -e "require('dotenv').config(); process.stdout.write(process.env.$k)")" npm run --silent db:probe-login
done
```
Expected: três linhas JSON com `"role"` igual a `cp_api_v1`, `cp_workers_v1` e `cp_whatsapp_v1`, `"replica":false` e o mesmo `"eventos"` (catálogo local copiado, hoje 6).

- [x] **Step 6: Custo da política no plano de execução (Spec 4.2)**

Run:
```bash
cd BackEnd
node -e "require('dotenv').config(); const { PrismaClient } = require('@prisma/client'); const db = new PrismaClient(); db.\$queryRawUnsafe(\"EXPLAIN SELECT id FROM eventos WHERE slug = 'x'\").then(r => { for (const row of r) console.log(row['QUERY PLAN']); return db.\$disconnect(); });"
```
Expected: plano igual ao do owner, sem linha `Filter: true` nem `SubPlan` vindos da política (a política `true` é eliminada pelo planejador). Para comparar, rode o mesmo `EXPLAIN` como owner: `docker exec conta-passos-db psql -U postgres -d contapassos_dev -c "EXPLAIN SELECT id FROM eventos WHERE slug = 'x'"`. Registre as duas saídas no relatório.

- [x] **Step 7: Checkpoint (sem commit)**

Run: `git status --short`
Expected: nenhum arquivo versionado alterado nesta tarefa.

### Task 6.3: Smoke funcional com as três roles (checklist manual)

Executado pelo usuário no navegador (http://localhost:3002), com a sessão principal acompanhando. Cada item recebe OK ou FALHA, com observação. **Critério global:** todos os fluxos concluem como hoje e não aparece nenhum `42501`, `permission denied`, `row-level security` ou `must be owner` em console, `error_logs` ou `worker_logs`.

- [ ] **Step 1: Subir os processos, cada um com a sua role (PowerShell, três terminais)**

Terminal A (API, sem workers embutidos):
```powershell
cd C:\Users\pedro\Documents\GitHub\ContaPassos\BackEnd
docker compose -f ../docker-compose.yml -f ../docker-compose.local.yml --profile local up -d mercadopago-mock
$env:DISABLE_WORKERS = 'true'
$env:MERCADOPAGO_WEBHOOK_SECRET = 'local-smoke-webhook-secret'
npm run dev 2>&1 | Tee-Object -FilePath "$env:TEMP\smoke-api.log"
```
Terminal B (Workers com `cp_workers_v1`):
```powershell
cd C:\Users\pedro\Documents\GitHub\ContaPassos\BackEnd
$env:DATABASE_URL = (node -e "require('dotenv').config(); process.stdout.write(process.env.LOCAL_WORKERS_DATABASE_URL)")
npm run dev:worker 2>&1 | Tee-Object -FilePath "$env:TEMP\smoke-workers.log"
```
Terminal C (WhatsApp com `cp_whatsapp_v1`; o perfil mock não tem credenciais de provedor, então nada é enviado):
```powershell
cd C:\Users\pedro\Documents\GitHub\ContaPassos\BackEnd
$env:DATABASE_URL = (node -e "require('dotenv').config(); process.stdout.write(process.env.LOCAL_WHATSAPP_DATABASE_URL)")
$env:WHATSAPP_WORKER_ENABLED = 'true'
npm run dev:worker:whatsapp 2>&1 | Tee-Object -FilePath "$env:TEMP\smoke-whatsapp.log"
```
Terminal D (frontend): `cd C:\Users\pedro\Documents\GitHub\ContaPassos\frontEnd; npm run dev`

Anote o horário de início em UTC: `(Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss')`.

Expected:
- A: API respondendo em http://localhost:4000/health com 200;
- B: workers iniciados, sem erro de conexão;
- C: `Worker WhatsApp dedicado iniciado` (o `ensureWhatsappSeed` escreve no banco com `cp_whatsapp_v1`).

- [ ] **Step 2: Checklist de fluxos**

| # | Fluxo | Como | Critério |
|---|---|---|---|
| 1 | Catálogo público | Home e página de um evento aberto | Lista os eventos abertos; página carrega preço, kits e lotes |
| 2 | Cadastro | Criar conta nova com e-mail fictício `smoke+1@contapassos.local` | Conta pendente criada; registro em `email_jobs` criado (envio falha porque o Resend está desligado, o que é esperado) |
| 3 | Login, refresh e logout | `atleta@contapassos.local`, senha em `LOCAL_ACCOUNT_PASSWORD` (`.env.local`) | Entra; depois de 16 minutos (o access token dura 15) a navegação segue sem novo login, o que comprova o refresh; sai. Sessão registrada e revogada em `sessoes` |
| 4 | Checkout anônimo | Deslogado, inscrição Pix em evento aberto | Pedido criado; QR do mock exibido; após cerca de 3 s, a consulta de status aprova; inscrição `CONFIRMADA` |
| 5 | Compra para terceiros | Logado, inscrição de outro atleta (CPF fictício válido) | Inscrição do terceiro criada e vinculada ao comprador |
| 6 | Transferência de inscrição | Painel do atleta, transferir a inscrição do item 4 ou 5 | Transferência registrada em `inscricao_transferencias` |
| 7 | Troca de kit | Painel do atleta, trocar tamanho | Troca registrada; estoque ajustado pelos triggers |
| 8 | Cortesia | Admin cria cupom de cortesia; atleta resgata | Inscrição cortesia confirmada; contadores coerentes |
| 9 | Cartão assíncrono | Checkout com cartão no mock (cenário aprovado) | Tentativa processada pelo worker de cartão (Terminal B) |
| 10 | Webhook | No Terminal E: `cd BackEnd; $env:MERCADOPAGO_WEBHOOK_SECRET='local-smoke-webhook-secret'; npx tsx scripts/test-webhook-hmac.ts` | Script reporta assinatura válida aceita e inválida recusada; linhas em `webhook_logs` |
| 11 | Expiração | Pedido Pix sem pagar; aguardar o ciclo do worker de expiração (ou reduzir o prazo do lote local) | Reserva expira; vaga liberada |
| 12 | Painel admin | `dev-admin@contapassos.local`: eventos, inscrições, exportação de inscritos, financeiro | Telas carregam; exportação baixa só `CONFIRMADA` |
| 13 | PDV | Admin cria colaborador PDV; colaborador vende uma inscrição | Venda registrada |
| 14 | Painel `/dev` | Filas, erros, performance | Telas carregam (leituras de logs com `cp_api_v1`) |

- [ ] **Step 3: Varredura de logs**

Console (PowerShell):
```powershell
Select-String -Path "$env:TEMP\smoke-*.log" -Pattern 'permission denied|row-level security|42501|must be owner' | Measure-Object | Select-Object -ExpandProperty Count
```
Expected: `0`

Banco (somente leitura; troque `<inicio>` pelo horário UTC anotado):
```bash
docker exec conta-passos-db psql -U postgres -d contapassos_dev -tAc "SELECT count(*) FROM error_logs WHERE timestamp > '<inicio>' AND (message ILIKE '%permission denied%' OR message ILIKE '%row-level security%' OR message ILIKE '%42501%' OR message ILIKE '%must be owner%')"
docker exec conta-passos-db psql -U postgres -d contapassos_dev -tAc "SELECT count(*) FROM worker_logs WHERE timestamp > '<inicio>' AND (error ILIKE '%permission denied%' OR error ILIKE '%row-level security%' OR error ILIKE '%42501%')"
docker exec conta-passos-db psql -U postgres -d contapassos_dev -tAc "SELECT usename, count(*) FROM pg_stat_activity WHERE datname = 'contapassos_dev' GROUP BY 1 ORDER BY 1"
```
Expected: `0`, `0` e, na última consulta, conexões de `cp_api_v1`, `cp_workers_v1` e `cp_whatsapp_v1`, sem processo da aplicação como `postgres` (apenas a própria sessão do `psql`).

- [ ] **Step 4: Registrar o resultado**

Anexar ao relatório da etapa: a tabela do Step 2 com OK/FALHA, as contagens do Step 3 e as medições da Task 6.2. Qualquer FALHA ligada a privilégio volta ao Implementador (ou ao Arquiteto, se for lacuna de desenho) antes da Etapa 7.

- [ ] **Step 5: Recuperar a URL de notificação do modo real (usuário)**

O usuário roda `npm run local:env` (modo real) e depois `npm run dev`, que sobe o túnel ngrok e regrava `MERCADOPAGO_NOTIFICATION_URL` em `.env` e `.env.local`, antes de `npm run dev:worker`/`dev:worker:whatsapp` (que exigem a URL HTTPS no modo real). Não restaurar backups inteiros de `.env`/`.env.local`: eles não têm `CP_*_PASSWORD` nem a `DATABASE_URL` da role de runtime.

## Etapa 7: Documentação (ADR-017, convenção de migration e runbook)

Comandos de verificação da etapa: `cd BackEnd && npm test` (sem regressão) e revisão de texto pelo Revisor. Nada é executado contra banco.

### Task 7.1: ADR-017

**Files:**
- Create: `docs/architecture/adr-017-roles-de-runtime-e-rls-deny-by-default.md`

- [x] **Step 1: Criar o ADR com o conteúdo integral**

```markdown
# ADR-017: roles de runtime sem privilégio administrativo e RLS deny-by-default

- Data: 14/11/2026.
- Status: implementado; validação local em andamento (pendentes: role cp_whatsapp_v1 e checklist manual da Task 6.3); rollout de produção conforme `docs/operations/database-roles-runbook.md`.
- Escopo: PostgreSQL de produção (Neon, primário e réplica), dev e teste; serviços Backend, Workers e WhatsApp Worker.
- Origem: `docs/auditorias/2026-11-13-neon-rls.md` (achado 1). Spec e Plan: "Conta Passos - RLS e privilégios do banco" no Obsidian.

## Contexto

As 90 tabelas de `public` estavam sem RLS, e os três serviços conectavam como `neondb_owner` (dono das tabelas, `BYPASSRLS`, `CREATEROLE`, `CREATEDB`, membro de `neon_superuser`). Uma credencial vazada ou um SQL indevido teria alcance administrativo. A autorização por linha vive na API (Fastify + Prisma); nenhum cliente além do backend acessa o banco.

## Decisão

1. `neondb_owner` continua dono do schema e das tabelas e é a única role que aplica migrations.
2. Grupo `contapassos_app` (NOLOGIN, sem atributos privilegiados) recebe DML em todas as tabelas de negócio, USAGE/SELECT em sequences e default privileges do owner. Não recebe nada em `_prisma_migrations` nem CREATE em `public`.
3. Roles de login por serviço, membros do grupo: `cp_api_v1` (Backend), `cp_workers_v1` (Workers), `cp_whatsapp_v1` (WhatsApp Worker). São criadas só por SQL (`npm run db:roles:ensure:production`), nunca pelo painel do Neon, que daria `neon_superuser` e portanto `BYPASSRLS`.
4. RLS habilitado (sem FORCE) em todas as tabelas de `public`, com uma política `contapassos_app_acesso` `FOR ALL TO contapassos_app USING (true) WITH CHECK (true)` por tabela de negócio. `_prisma_migrations` tem RLS e nenhuma política.
5. Toda migration que cria tabela inclui `ENABLE ROW LEVEL SECURITY` e a política. O teste de catálogo (`src/scripts/db/__tests__/database-privileges.integration.test.ts`) e a verificação pós-deploy (`db:deploy:production`) falham se faltar.
6. Scripts operacionais e `db:copy-events` continuam usando o owner pelo `.env.main` local (risco aceito).
7. Não existe quarto consumidor do banco: o worker Python `workers/notifications` não roda em produção (as notificações rodam em `src/workers/notificacoes.worker.ts`, iniciado por `src/worker.ts`). Não há `cp_notifications_v1`.

## Alternativas

| Alternativa | Motivo da decisão |
|---|---|
| Só privilégios, sem RLS | Não protege contra roles que recebam grant por engano (como o Data API do Neon) e não liga o indicador do Neon. Descartada |
| RLS por usuário (`set_config` por transação) | Triggers de capacidade (SECURITY INVOKER) contariam só linhas visíveis, com risco de overbooking. `$transaction` vai ao primário e anula a réplica. A regra de autorização ficaria duplicada em SQL e TypeScript, e o checkout anônimo continuaria sem proteção. Fora do escopo |
| Uma role de login compartilhada | Sem atribuição por serviço, sem revogação isolada e com rotação mais arriscada. Descartada |
| Criar roles pelo painel do Neon | Daria `neon_superuser` e `BYPASSRLS`. Proibido |

## Consequências

- Tabela nova sem política devolve 0 linhas sem erro para o runtime, inclusive dentro de triggers. A convenção, o teste de catálogo e a verificação pós-deploy existem para impedir isso.
- Migration aplicada por outra role que não o owner deixa tabela sem grant (o runtime recebe erro 42501, falha ruidosa).
- Rotação de credencial: criar `cp_<servico>_v2`, trocar a variável do serviço e remover a `_v1` sem sessões.
- RLS por usuário deve ser reavaliado se algum cliente além do backend passar a acessar o banco, se surgir isolamento entre organizadores aplicado no banco, ou se houver incidente causado por filtro de autorização ausente.
```

- [x] **Step 2: Checkpoint (sem commit)**

Run: `git status --short docs/architecture`
Expected: ADR-017 novo.

### Task 7.2: Convenção de migration e roles locais em `local-development.md`

**Files:**
- Modify: `docs/operations/local-development.md:95` (inserir depois do parágrafo que termina em "...mesmo volume de dados 16.")

- [x] **Step 1: Inserir a subseção**

````markdown
### Roles de banco e RLS (desde 11/2026)

A aplicação local roda como `cp_api_v1` (`DATABASE_URL`). O Prisma CLI (migrations) usa `DIRECT_URL` com o owner local `postgres`. `npm run local:env` gera e preserva em `.env.local` as senhas de `cp_api_v1`, `cp_workers_v1` e `cp_whatsapp_v1`, e grava `LOCAL_WORKERS_DATABASE_URL` e `LOCAL_WHATSAPP_DATABASE_URL` para rodar os workers com a própria role. Depois de um banco novo ou de `local:env` em máquina nova:

```powershell
# BackEnd
npm run db:deploy
npm run db:roles:ensure:local -- --password-env
npm run db:verify-privileges -- --expect=post
```

**Convenção obrigatória para migration que cria tabela:** acrescentar no mesmo `migration.sql`, antes do `COMMIT` quando houver transação explícita:

```sql
ALTER TABLE "<tabela>" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "<tabela>" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
```

Sem isso, a aplicação lê 0 linhas dessa tabela **sem erro** (inclusive em triggers) e falha ao gravar. Os grants vêm sozinhos pelos default privileges, desde que a migration seja aplicada pelo owner do ambiente. O teste `src/scripts/db/__tests__/database-privileges.integration.test.ts` (perfil Docker `test`) e a verificação no fim de `db:deploy:production` reprovam a tabela sem política. Não use `prisma db push`: ele cria tabelas sem política.

Para rodar a suíte de integração com a role de runtime (PostgreSQL 17, owner não superuser):

```powershell
# BackEnd/
npm run test:docker:integration
npm run test:docker:down
```

O perfil de teste roda no projeto Compose isolado `contapassos-test`, com mock próprio (`mercadopago-mock-test`). `npm run test:docker:down` remove só os containers e a rede desse projeto; o banco, os Redis e o pgAdmin do dev continuam de pé. Não rode `docker compose --profile test down` sem `-p contapassos-test`: isso derruba o dev.

Num banco de teste reutilizado (sem `npm run test:docker:down` entre execuções), a role de prova `cp_teste_sem_politica`, criada pelo teste T3, continua no cluster. Nesse caso, `npm run db:verify-privileges -- --expect=post` acusa `roles-estranhas`. Verifique com `npm run db:verify-privileges -- --expect=post --allow-grantee=cp_teste_sem_politica` ou recrie o perfil de teste.

Produção: `docs/operations/database-roles-runbook.md`.
````

- [x] **Step 2: Corrigir a contagem desatualizada no mesmo parágrafo**

No parágrafo da linha 95, trocar `As 86 migrations existentes foram aplicadas no banco Docker.` por `As migrations existentes são aplicadas no banco Docker com npm run db:deploy.` (hoje são 95 com M1 e M2; o número fixo envelhece).

- [x] **Step 3: Checkpoint (sem commit)**

Run: `git diff --stat docs/operations/local-development.md`
Expected: só esse arquivo nesta tarefa.

### Task 7.3: Runbook de operador `database-roles-runbook.md`

**Files:**
- Create: `docs/operations/database-roles-runbook.md`

- [x] **Step 1: Criar o runbook com o conteúdo integral**

Substitua `<M1_MS>`, `<M2_MS>`, `<LINHAS>`, `<T6_MS>` e `<DATA>` pelos valores registrados nas Tasks 4.4 e 6.2. São medições desta implementação, não decisões em aberto.

````markdown
# Runbook: roles de banco, migrations e RLS (produção)

Decisão: `docs/architecture/adr-017-roles-de-runtime-e-rls-deny-by-default.md`.

## Regras

- **Todo comando que toca produção exige confirmação explícita do usuário antes de rodar.** A sessão principal (Claude) pode executar os comandos deste runbook somente quando o usuário pedir, mostrando antes o comando e o resultado do passo anterior.
- O owner (`neondb_owner`) só existe em `BackEnd/.env.main`, local e gitignored. Nunca abrir, imprimir ou copiar esse arquivo. Nunca colocá-lo em variável do Railway.
- Comandos proibidos: `prisma migrate reset`, `prisma db push`, `prisma migrate dev` fora do local, `DROP TABLE`/`DROP SCHEMA`/`TRUNCATE`, `DROP ROLE` de role com sessão ou objetos, `REASSIGN OWNED`/`DROP OWNED`, `ALTER ... OWNER`, alterar atributos do `neondb_owner`, criar roles pelo painel do Neon, `FORCE ROW LEVEL SECURITY`.

## Como rodar um comando como owner

Sempre pelo wrapper, que carrega `.env.main` sem exibir valores e sem herdar `NODE_ENV` do arquivo. `NODE_ENV=production` precisa ser explícito.

Git Bash (sessão principal):
```bash
cd /c/Users/pedro/Documents/GitHub/ContaPassos/BackEnd
NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run <script>:production [-- argumentos]
```

PowerShell (usuário):
```powershell
cd C:\Users\pedro\Documents\GitHub\ContaPassos\BackEnd
$env:NODE_ENV = 'production'; node scripts/run-with-env-file.mjs .env.main -- npm run <script>:production; Remove-Item Env:NODE_ENV
```

Saídas esperadas em todo comando: `[EnvFile] N variaveis de .env.main (valores nao exibidos).` e `[MigrationGuard] Comando explicito de producao como neondb_owner no banco neondb`. Se a guarda mostrar outra role ou outro banco, ou recusar, pare.

| Script | Efeito |
|---|---|
| `db:status:production` | `prisma migrate status` (leitura) |
| `db:verify-privileges:production -- --expect=pre\|schema\|post` | Checagens de catálogo em transação READ ONLY |
| `db:deploy:production` | `prisma migrate deploy` seguido de `verify-privileges --expect=schema` |
| `db:roles:ensure:production` | Cria ou confere `cp_api_v1`, `cp_workers_v1`, `cp_whatsapp_v1` (senha sem eco; exige PowerShell interativo) |
| `db:resolve-rolled-back:production -- <migration>` | Marca uma migration que falhou como revertida |
| `db:rollback-rls:production` | R2: desliga RLS e remove as políticas (mantém roles, grants e dados) |

## Subir migrations (pedido do usuário)

1. `db:status:production`: mostrar ao usuário a lista de migrations pendentes e o datasource (`database "neondb"`). Se houver migration marcada como falha, ir para "Nova tentativa".
2. Conferir que cada migration pendente que cria tabela tem `ENABLE ROW LEVEL SECURITY` e `CREATE POLICY contapassos_app_acesso` (convenção em `local-development.md`) e que a suíte de integração passou localmente (`npm run test:docker:up && npm run test:docker:migrate && npm run test:docker:integration`, e `npm run test:docker:down` ao final).
3. **Pedir confirmação explícita do usuário**, citando as migrations e a janela.
4. `db:deploy:production`. Esperado: `All migrations have been successfully applied.` e relatório `"ok": true`. Código 1 no fim significa migration aplicada com catálogo reprovado: ler o relatório e corrigir com nova migration (por exemplo, a política faltante) no mesmo dia.
5. `db:verify-privileges:production -- --expect=post`. Esperado: `"ok": true`.

## Nova tentativa quando M2 (ou outra migration com lock) estoura `lock_timeout`

Sintoma: `db:deploy:production` falha. Com o `BEGIN` explícito, o Prisma costuma exibir só o erro secundário `25P02` (`current transaction is aborted, commands ignored until end of transaction block`); a causa real (`55P03`, `canceling statement due to lock timeout`) fica no log do servidor. Como qualquer erro dentro da migration também aparece como `25P02`, o texto sozinho não classifica a falha. Rode o deploy sempre com `time` na frente (`time NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run db:deploy:production`). A transação explícita desfaz tudo (comprovado no teste T6, `rls-migration-lifecycle.integration.test.ts`).

A falha é lock recuperável **somente se as três condições valerem juntas**:
- (a) a saída contém `25P02`, `current transaction is aborted`, `55P03` ou `lock timeout`, e o comando durou de 2 s até menos de 30 s;
- (b) `db:verify-privileges:production -- --expect=pre` mostra `pre-conjunto-de-tabelas` `ok: true` e `tables.rlsEnabled` igual ao valor anterior (0 na primeira aplicação de M2), ou seja, sem efeito parcial;
- (c) `db:status:production` mostra a migration como falha.

1. Conferir (a), (b) e (c). Se qualquer uma não valer, a falha é "de outro motivo": vá ao item 5 e aborte.
2. Aguardar 2 minutos. Conferir no painel do Neon ou com `SELECT pid, state, xact_start, left(query, 60) FROM pg_stat_activity WHERE state <> 'idle' ORDER BY xact_start` (leitura) se há transação longa.
3. `db:resolve-rolled-back:production -- 20261114121000_rls_deny_by_default`.
4. **Confirmação do usuário** e `db:deploy:production` de novo.
5. **Critério de abortar a janela:** três falhas seguidas classificadas como lock recuperável (critérios a, b e c), ou qualquer falha que não cumpra os três (inclusive `25P02` com duração abaixo de 2 s, que indica erro imediato como tabela ausente, política duplicada ou permissão). Ao abortar, os serviços continuam no owner (sem impacto) e M1 pode ficar aplicada (inofensiva). Investigar antes de uma nova janela.

## Rollback

- **R1 (padrão, segundos):** no Railway, voltar `DATABASE_URL`, `DATABASE_REPLICA_URL` e `DIRECT_URL` do serviço afetado para o valor anterior (owner). Funciona enquanto a senha do owner não for trocada (fase final do rollout).
- **R2 (problema de política sem correção rápida):** **confirmação do usuário**, depois `db:rollback-rls:production`. Mantém roles, grants e dados. O R2 usa o mesmo `lock_timeout` de 2 s da M2: se falhar por lock, a transação desfaz tudo e o comando pode ser repetido. Depois, criar uma migration à frente que reconcilie o estado e repetir a validação local.
- **R3 (último recurso, decisão explícita do usuário):** restore do Neon para o ponto anotado antes da migration. Perde as escritas posteriores.

## Rotação de credencial de um serviço

1. Acrescentar a nova role (por exemplo `cp_api_v2`) a `RUNTIME_LOGIN_ROLES` em `src/scripts/db/privilege-checks.ts` e passar pela validação local.
2. `db:roles:ensure:production -- --roles=cp_api_v2` (PowerShell do usuário).
3. Trocar as variáveis do serviço no Railway e aguardar o redeploy.
4. Confirmar em `pg_stat_activity` que não há sessões da `_v1`. Com **confirmação do usuário**, `DROP ROLE cp_api_v1` (a role não é dona de objetos; o `verify-privileges` confirma).

## Medições locais

- Duração no dev (<DATA>, PostgreSQL 16, cerca de <LINHAS> linhas): M1 = <M1_MS> ms; M2 = <M2_MS> ms. ENABLE RLS e CREATE POLICY só alteram o catálogo. Em produção, o que pode crescer é a espera por lock, limitada a 2 s por comando.
- T6 (PostgreSQL 17): falha por `lock_timeout` detectada em <T6_MS> ms, sem efeito parcial; `resolve` e nova aplicação concluídos.

## Riscos aceitos

- Owner no `.env.main` local para migrations, scripts operacionais e `db:copy-events`.
- A senha das roles de login é enviada ao PostgreSQL em texto (o Neon não aceita hash). Se `log_statement` incluir DDL, o comando pode ir para o log do servidor (verificado no rollout).
- Os três serviços têm os mesmos privilégios (os do grupo).
````

- [x] **Step 2: Conferir os valores medidos**

Run: `grep -nE "<(M1_MS|M2_MS|LINHAS|T6_MS|DATA)>" docs/operations/database-roles-runbook.md || echo medicoes-preenchidas`
Expected: `medicoes-preenchidas`

- [x] **Step 3: Checkpoint (sem commit)**

Run: `git status --short docs && (git diff | grep -nE "neon\.tech|npg_|neondb_owner:[^@]+@" || echo "sem segredo")`
Expected: runbook novo; `sem segredo`.

## Etapa 8: Rollout em produção (checklist operacional)

**Não é executada pelo Implementador.** Quem executa é o usuário, ou a sessão principal quando o usuário pedir, seguindo `docs/operations/database-roles-runbook.md`. Cada item marcado **PORTÃO** exige a confirmação explícita do usuário na conversa antes de rodar. Pré-condição: Etapas 1 a 7 aprovadas pelo Revisor, com a revisão final integrada concluída, e o código desta funcionalidade presente no checkout local de onde os comandos rodam.

Comando-base (Git Bash), abreviado como `OWNER <script>` nos passos abaixo:
```bash
cd /c/Users/pedro/Documents/GitHub/ContaPassos/BackEnd
NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run <script>
```

### Task 8.1: Dependências e verificações pendentes

- [ ] **Step 1: Achado 2 (cookie de pedido) não bloqueia**

Decisão do usuário em 14/11/2026: este rollout pode ocorrer antes da correção do cookie `cp_pedido_{slug}` (Spec, seção 11). Apenas registrar se o achado 2 já está ou não em produção. Se a migration dele já existir no repositório com timestamp anterior a M1/M2, aplicar a nota de timestamps da Task 3.1. Se for criada depois de M2, ela precisa incluir ENABLE ROW LEVEL SECURITY e a política `contapassos_app_acesso` para qualquer tabela nova.

- [ ] **Step 2: Railway (usuário, painel), somente nomes e formatos, sem copiar valores para a conversa**

| Verificação | Se sim | Se não |
|---|---|---|
| O start command de algum dos 3 serviços roda `prisma migrate`? | Remover antes do corte (falharia como runtime) | Nada a fazer |
| O host das URLs contém `-pooler`? | Manter o formato pooler nas URLs novas e testar o login nele (Task 8.5) | Manter o formato direto e testar nele |
| `DATABASE_REPLICA_URL` existe em quais serviços? | Trocar só onde existe | Não criar |
| O Backend usa `DISABLE_WORKERS=true`? | Informativo: workers só no serviço Workers | Workers também rodam sob `cp_api_v1` |

- [ ] **Step 3: Neon (usuário, painel)**

| Verificação | Ação |
|---|---|
| Data API ativo em algum branch? | Ativo e sem uso: desligar no painel depois da Task 8.4 (com M2, já fica em deny-by-default). Inativo: registrar |
| IP Allow ativo? | Registrar o estado; adoção fica como recomendação separada |
| A retenção de histórico (restore) cobre a janela mais 7 dias? | Se não cobrir, ajustar antes da Task 8.2 ou aceitar R3 limitado, por decisão do usuário |

- [ ] **Step 4: `log_statement` (leitura, no SQL Editor do Neon como owner)**

`SHOW log_statement;` Se o resultado for `ddl` ou `all`, o `CREATE ROLE ... PASSWORD` da Task 8.5 pode aparecer no log do servidor. Nesse caso, o usuário decide entre aceitar o risco ou ajustar no painel antes da Task 8.5.

### Task 8.2: Janela e ponto de restauração

- [ ] **Step 1: Escolher a janela (usuário)**

Horário de baixo tráfego. Conferir os eventos com inscrições abertas e evitar abertura de lote, véspera de encerramento e campanhas de WhatsApp ou e-mail programadas.

- [ ] **Step 2: Anotar o ponto de restauração**

Imediatamente antes da Task 8.4, anotar a data e a hora em UTC: `date -u +"%Y-%m-%d %H:%M:%S UTC"`. Esse é o alvo do R3.

### Task 8.3: Verificação prévia (somente leitura)

- [ ] **Step 1: Status das migrations**

`OWNER db:status:production`
Expected: `[MigrationGuard] ... como neondb_owner no banco neondb`, `Datasource "db": PostgreSQL database "neondb"`, e pendentes exatamente `20261114120000_runtime_role_grants` e `20261114121000_rls_deny_by_default`. Se houver outra pendente, ou alguma marcada como falha, parar e reportar.

- [ ] **Step 2: Verificação `pre`**

`OWNER db:verify-privileges:production -- --expect=pre`
Expected:
- `"currentUser": "neondb_owner"` e `"owner": "neondb_owner"`;
- `pre-conjunto-de-tabelas` `ok: true`, com `tables.count` 89 e `tables.sha256` igual a `27ed0d9da4c9d1a5790c2e2388550f8ac2273e5c548d805425a6a38c17724e7b` (referência medida na Task 4.2, Step 3 e no dev);
- `tables.rlsEnabled` 0;
- `roles-estranhas` `ok: true`.

Qualquer role listada em `roles-estranhas` (por exemplo `authenticated` ou `anonymous` do Data API) deve ser investigada com o usuário antes de seguir.

### Task 8.4: Aplicar M1 e M2 (PORTÃO)

- [ ] **Step 1: PORTÃO: confirmação do usuário**

Apresentar ao usuário o resultado da Task 8.3 e o comando abaixo. Seguir só com "confirmo".

- [ ] **Step 2: Deploy**

`time OWNER db:deploy:production` (anotar a duração; ela é usada no Step 3)
Expected: `Applying migration 20261114120000_runtime_role_grants`, `Applying migration 20261114121000_rls_deny_by_default`, `All migrations have been successfully applied.`, e relatório `schema` com `"ok": true`, `rlsEnabled` 90. Os serviços continuam no owner, que ignora RLS: não há impacto para usuários.

- [ ] **Step 3: Se o deploy falhar**

A saída do Prisma deve mostrar `25P02` (`current transaction is aborted`), e não `55P03`, porque o erro real fica no log do servidor. Classificar pelo runbook ("Nova tentativa"). É lock recuperável somente se valerem juntas: (a) saída com `25P02`/`55P03`/`lock timeout` e duração do Step 2 de 2 s até menos de 30 s; (b) `OWNER db:verify-privileges:production -- --expect=pre` com `pre-conjunto-de-tabelas` `ok: true` e `tables.rlsEnabled` 0; (c) `OWNER db:status:production` mostrando M2 como falha. Nesse caso: espera de 2 minutos, `OWNER db:resolve-rolled-back:production -- 20261114121000_rls_deny_by_default`, novo PORTÃO e novo deploy (com `time`). **Abortar a janela** após três falhas recuperáveis seguidas ou em qualquer falha que não cumpra (a), (b) e (c). Ao abortar, os serviços seguem no owner e M1 pode ficar aplicada.

### Task 8.5: Roles de login e teste de login (PORTÃO)

- [ ] **Step 1: PORTÃO: confirmação do usuário**

- [ ] **Step 2: Criar as roles (usuário, PowerShell interativo)**

As senhas são geradas no gerenciador de senhas do usuário: 32 ou mais caracteres de `A-Z a-z 0-9 . _ ~ -`. Ficam guardadas apenas no cofre do usuário e, depois, nas variáveis do Railway.

```powershell
cd C:\Users\pedro\Documents\GitHub\ContaPassos\BackEnd
$env:NODE_ENV = 'production'; node scripts/run-with-env-file.mjs .env.main -- npm run db:roles:ensure:production; Remove-Item Env:NODE_ENV
```
Expected: três pares de prompts sem eco; `cp_api_v1: criada`, `cp_workers_v1: criada`, `cp_whatsapp_v1: criada` e as associações a `contapassos_app`. Se o Neon recusar a senha por força, gerar outra e repetir só para a role recusada com `-- --roles=<role>`.

- [ ] **Step 3: Verificação `post`**

`OWNER db:verify-privileges:production -- --expect=post`
Expected: `"ok": true`, incluindo `roles-de-login` (nenhuma role pertence a `neon_superuser`).

- [ ] **Step 4: Login de cada role no formato do serviço, no primário e na réplica (usuário)**

Para cada role e endpoint (primário e, se o serviço usa, réplica): criar com o editor um arquivo temporário `%TEMP%\probe.env` com uma linha `DATABASE_URL=<URL nova, no mesmo formato de host do serviço>` e rodar:

```powershell
cd C:\Users\pedro\Documents\GitHub\ContaPassos\BackEnd
node scripts/run-with-env-file.mjs $env:TEMP\probe.env -- npm run --silent db:probe-login
Remove-Item $env:TEMP\probe.env
```
Expected: JSON com a role certa, `"database":"neondb"`, `"replica":false` no primário e `true` na réplica, e `"eventos"` maior que 0. Qualquer falha impede o corte daquela role.

### Task 8.6: Corte de credenciais por serviço (um PORTÃO por serviço)

Antes de cada troca, o usuário guarda no cofre os valores atuais das variáveis (para o R1). Em cada serviço, trocar somente usuário e senha em `DATABASE_URL`, `DATABASE_REPLICA_URL` (se existir) e `DIRECT_URL` (igual à `DATABASE_URL` nova). Host, porta, banco e parâmetros ficam idênticos.

- [ ] **Step 1: PORTÃO, WhatsApp Worker (`cp_whatsapp_v1`)**

Após o redeploy, observar no mínimo 30 minutos.
Expected:
- logs do Railway sem `42501`, `permission denied`, `row-level security` ou `must be owner`;
- `Worker WhatsApp dedicado iniciado` no boot;
- fila e supervisor ativos no painel `/dev`.

Se houver falha: R1 neste serviço e parar.

- [ ] **Step 2: PORTÃO, Workers (`cp_workers_v1`)**

Observar no mínimo 30 minutos.
Expected:
- logs sem os termos acima;
- no painel `/dev`, `worker_logs` recentes com resultado de sucesso para expiração, e-mail, webhook e Pix;
- `email_jobs` sendo processados.

Se houver falha: R1 neste serviço e parar.

- [ ] **Step 3: PORTÃO, Backend (`cp_api_v1`, duas instâncias, redeploy rolling)**

Observar no mínimo 30 minutos.
Expected:
- `/health` 200;
- catálogo público carrega;
- login funciona;
- painel admin abre;
- inscrições e webhooks reais seguem sendo registrados;
- logs sem os termos acima.

Uma compra real de baixo valor feita pelo usuário é opcional, a critério dele. Se houver falha: R1 neste serviço e parar.

- [ ] **Step 4: Conferência de sessões (leitura, SQL Editor do Neon como owner, no primário e na réplica)**

```sql
SELECT usename, application_name, count(*) FROM pg_stat_activity WHERE datname = 'neondb' GROUP BY 1, 2 ORDER BY 1, 2;
```
Expected: conexões dos serviços como `cp_api_v1`, `cp_workers_v1` e `cp_whatsapp_v1`. `neondb_owner` aparece apenas na própria sessão do SQL Editor ou em sessões do operador.

### Task 8.7: Observação de 7 dias e contract (PORTÃO)

- [ ] **Step 1: Observação**

Durante 7 dias após o corte do Backend, conferir diariamente no `/dev` e nos logs do Railway que não há os termos de erro de privilégio. Repetir a consulta da Task 8.6, Step 4 no último dia.
Expected: nenhum serviço como `neondb_owner`.

- [ ] **Step 2: PORTÃO: troca da senha do owner (usuário)**

No painel do Neon, resetar a senha de `neondb_owner` (rotação permitida, pois é a role owner existente). Atualizar `BackEnd/.env.main` local. A partir daqui, o R1 exige a nova senha.

- [ ] **Step 3: Verificação final**

`OWNER db:status:production` (sem pendências) e `OWNER db:verify-privileges:production -- --expect=post` (`"ok": true`). Os dois funcionam com a nova senha do owner.

- [ ] **Step 4: Registro**

Atualizar o status do ADR-017 para "implementado em produção em <data real>". Registrar no relatório final as datas do corte de cada serviço, a duração de M2 em produção (`finished_at - started_at` de `_prisma_migrations`, consulta de leitura) e qualquer ocorrência. Sugerir ao usuário registrar a decisão nas notas do projeto no Obsidian (somente com a autorização dele).

## Self-review

### 1. Cobertura da Spec

| Spec | Onde no Plan |
|---|---|
| 3 D1 owner continua dono e único migrador | 3.1 (M1 sem ALTER OWNER), 5.1 (guarda exige owner), 7.3 |
| 3 D2 grupo `contapassos_app` | 3.1; checagem `grupo` em 2.2 |
| 3 D3 roles por serviço | 3.3, 8.5; checagem `roles-de-login` |
| 3 D4 roles só por SQL | 3.3 (`CREATE ROLE`), regras gerais, runbook 7.3 |
| 3 D5 senha por entrada do operador, sem segredo no git | 3.2, 3.3 (`--password-prompt`, redação), 6.2 Step 3, 8.5 |
| 3 D6 RLS e política; `_prisma_migrations` sem política | 4.2; checagens `tabelas` e `prisma-migrations` |
| 3 D7 duas migrations transacionais | 3.1, 4.2, T6 em 4.3 |
| 3 D8 scripts operacionais com owner (risco aceito) | 7.1 (ADR), 7.3 (riscos aceitos) |
| 3 D9 sem RLS por usuário e critério de reavaliação | 7.1 |
| 3 D10 ADR-017 | 7.1; worker Python registrado no item 7 do ADR |
| 4.1 grants, sequences, default privileges, REVOKE | 3.1; checagens `sequences`, `default-privileges`, `schema` |
| 4.2 tabela nova sem política (0 linhas silenciosas) | T1 (2.2 e 4.1), T3 (4.1), convenção (7.2), `db:deploy:production` com verificação (5.3) |
| 4.3 variáveis do Railway e réplica | 8.1 Step 2, 8.6 |
| 4.3 dev com runtime e `setup-local-env` | 5.4, 6.1 |
| 4.3 teste PG17, owner não superuser, role de prova | 1.2, 3.3, 3.4, 4.1 |
| 4.3 avaliação do dev em PG16 | Mantido em 16 (6.2 mede nele); fidelidade de versão e owner no perfil de teste (1.2); documentado em 7.2 |
| 4.4 execução, falha, `migrate resolve`, proibições, guardas | Regras gerais, 4.3 (T6), 5.1, 5.3, 7.3, 8.4 |
| 4.5 T1 a T6 e `verify-privileges` | T1 2.2/4.1; T2 e T3 4.1; T4 3.4 e 4.2; T5 e T6 4.3 e 4.4; CLI 2.3 |
| 5 validação local completa | Etapas 1 a 6 (smoke mock 6.3; EXPLAIN 6.2 Step 6) |
| 6 rollout (ponto de restauração, pre, deploy, roles, login no formato do host, corte em ordem, 7 dias, contract) | 8.2 a 8.7 |
| 7 rollback R1, R2, R3 | R1 8.6 e runbook; R2 4.4, 5.3, T5; R3 8.2 e runbook |
| 8 riscos e riscos aceitos | 7.1, 7.3; `log_statement` em 8.1 Step 4 |
| 9 verificações pendentes | 8.1 (worker Python resolvido: ADR item 7) |
| 11 achado 2 não bloqueia (decisão de 14/11/2026) e ordem | 8.1 Step 1; nota de timestamps em 3.1 |

| Critério de aceite | Tarefa |
|---|---|
| 1 M1 e M2 transacionais, sem senha nem FOR ROLE, 89 tabelas | 3.1, 4.2 (diff contra o schema) |
| 2 `db:roles:ensure` | 3.3, 6.2 Step 3 (prompt real), 8.5 |
| 3 PG17, owner não superuser, suítes com `cp_api_v1` | 1.2, 3.4, 4.2 Step 4, 4.5 |
| 4 T1, T2, T3, T5, T6 | 4.2 Step 4, 4.4 Step 3 |
| 5 `setup-local-env` e dev com as três roles | 5.4, 6.1, 6.2, 6.3 |
| 6 smoke mock sem 42501, cobrança ou envio | 6.3 |
| 7 `db:deploy:production` com verificação | 5.3 |
| 8 hash `pre` igual ao teste e `post` aprovado | 4.2 Step 3, 8.3, 8.5 Step 3 |
| 9 variáveis do Railway sem owner | 8.6 |
| 10 7 dias e troca da senha do owner | 8.7 |
| 11 ADR-017 e convenção | 7.1, 7.2 |
| 12 sem segredo nos commits | Checkpoint de cada tarefa |

### 2. Desvios e acréscimos em relação à Spec (para o Revisor e o usuário)

1. **`presskit.integration.test.ts` não roda no serviço `integration-test`.** Exige armazenamento S3 compatível, que o compose não tem; a limitação é preexistente. A Spec (T4) cita o presskit; a cobertura de privilégio das tabelas `presskit_*` vem do T1 (grants e política) e do smoke do painel. Fechar essa lacuna exigiria um S3 local no compose (recomendação separada).
2. **A verificação dentro de `db:deploy:production` usa `--expect=schema`, não `post`.** Na primeira aplicação, as roles de login só existem depois de M1 (Task 8.5). O runbook roda `--expect=post` em seguida a cada deploy.
3. **Acréscimos não nomeados na Spec, com motivo concreto:**
   - `run-with-env-file.mjs`: o fluxo atual carregaria o `.env` local no comando de produção (ponto 2 da sessão principal);
   - `cli-output.ts`: redação única de segredos usada pelos três CLIs;
   - `probe-login.ts`: teste de login no formato do host antes do corte (Spec, rollout passo 6);
   - scripts `:production` de status, resolve e rollback, todos atrás da guarda.
4. **O serviço `integration-test` recebe a URL do owner de teste** (`TEST_OWNER_DATABASE_URL`) só para preparar cenários (role de prova e banco temporário do T6). As suítes conectam como `cp_api_v1`.
5. **A senha das roles usa alfabeto restrito a caracteres não reservados de URL** (`A-Z a-z 0-9 . _ ~ -`, de 32 a 128). A Spec pedia entropia mínima de 60 bits; a restrição evita erro de codificação nas URLs do Railway.
6. **A role de prova `cp_teste_sem_politica` é criada no `beforeAll` do T3** (`database-privileges.integration.test.ts`) e não no init do Postgres de teste, como diz a Spec (4.3). Como roles são globais no cluster, ela continua existindo num banco de teste reutilizado, e `verify-privileges --expect=post` acusa `roles-estranhas`. Com tmpfs, `docker compose -p contapassos-test --profile test --profile load down --remove-orphans` recria o cluster limpo. Para um banco reutilizado, use `--allow-grantee=cp_teste_sem_politica` (documentado na Task 7.2).
7. **`CARD_INSTALLMENTS_ENABLED: "true"` só no serviço `integration-test`** (Task 4.5). Sem a variável, os casos 2x e 3x de `async-card-payment` falham com qualquer role (limitação preexistente) e o critério de aceite 3 não fica cumprido ao pé da letra.
8. **A guarda de produção lê `NODE_ENV` do shell antes do dotenv. A role owner é fixa (`neondb_owner`, sem `DB_OWNER_ROLE`). Ela recusa apelidos de host local e exige que `DATABASE_URL` e `DIRECT_URL` tenham o mesmo endpoint (descontando `-pooler`) e o mesmo banco.** O wrapper aponta o `dotenv` dos filhos para um arquivo vazio. Origem: revisão da Etapa 5, em que um `NODE_ENV=production` dentro do arquivo liberava a guarda.
9. **A guarda normaliza o host pelo parser `http:` (`normalizeHost`), porque o URL de `postgresql:` trata o host como opaco. Host inválido é recusado.** Origem: re-revisão da Etapa 5.
10. **Projeto Compose de teste isolado** (`-p contapassos-test`) e mock de teste separado (`mercadopago-mock-test`, sem `container_name`), acrescentados na revisão da Etapa 6: o `down` do perfil de teste no projeto padrão removia `conta-passos-db`, `pgadmin` e a rede do dev. `mercadopago-mock` passa a ser só do dev (profile `local`). `local:up`/`local:down` não mudam.
11. **Preservação da URL de notificação** (`LOCAL_REAL_MERCADOPAGO_NOTIFICATION_URL` em `setup-local-env.mjs`), acrescentada na revisão da Etapa 6: o modo mock zerava a URL do modo real em `.env`/`.env.local`.

### 3. Varredura de placeholders

- Não há TBD, TODO nem "semelhante à tarefa N".
- Marcadores intencionais preenchidos na execução, cada um com instrução e verificação: `<M1_MS>`, `<M2_MS>`, `<LINHAS>`, `<T6_MS>` e `<DATA>` (7.3, Step 2 confere); `<inicio>` (horário anotado em 6.3, Step 1); `<data real>` no ADR (8.7).

### 4. Consistência de nomes

- Constantes de `privilege-checks.ts`: `RUNTIME_GROUP`, `RUNTIME_LOGIN_ROLES`, `RLS_POLICY_NAME`, `MIGRATIONS_TABLE` e `RLS_MIGRATION_NAME`. Os testes importam só nomes exportados.
- Funções: `parseRlsMigrationTables`, `readRlsMigrationTables`, `tableSetHash`, `runPrivilegeChecks`, `redactSecrets`, `describeError`, `validateRuntimeRolePassword` e `passwordEnvKey`.
- Ids de checagem usados nos testes e no runbook: `grupo`, `tabelas`, `politicas-inesperadas`, `prisma-migrations`, `sequences`, `default-privileges`, `schema`, `roles-estranhas`, `roles-de-login`, `pre-owner`, `pre-conjunto-de-tabelas`.
- Scripts npm: `db:verify-privileges`, `db:probe-login`, `db:roles:ensure:local`, `db:roles:ensure:production`, `db:verify-privileges:production`, `db:status:production`, `db:resolve-rolled-back:production`, `db:rollback-rls:production` e `db:deploy:production`.
- Migrations: `20261114120000_runtime_role_grants` e `20261114121000_rls_deny_by_default`. O R2 fica em `prisma/rollback/20261114121000_rls_deny_by_default.down.sql`.

## Ajuste de validação de identidade — 14/11/2026

Delta elaborado pelo Arquiteto durante a implementação, após a baseline original da Etapa 1. A Spec permanece suficiente. A inicialização de `identity-flows.integration.test.ts` avaliava getters de pagamento ao copiar `original.env`, exigindo credenciais externas mesmo com gateway mock. A guarda também recusava o destino efêmero configurado pelo próprio Compose. Esses erros impediam executar os cenários necessários a T4 e ao critério de aceite 3.

### Task 1.4: Habilitar a execução real dos cenários de identidade

Executar depois da baseline original registrada e antes da comparação com a role de runtime. Preservar os resultados PG16/PG17 anteriores no relatório.

**Files:**
- Modify: `BackEnd/src/modules/auth/__tests__/identity-flows.integration.test.ts`, somente preparação do mock e guarda do banco de teste.
- Modify: `docker-compose.yml`, somente `integration-test.environment`.

- [x] **Step 1: Preservar getters no mock de ambiente**

Após obter `original` via `importOriginal`, criar `const testEnv: typeof original.env = Object.create(original.env);`. Substituir a cópia `{ ...original.env, ...sobrescritas }` por `Object.assign(testEnv, { ...sobrescritas existentes })`, mantendo todas as sobrescritas explícitas. Isso preserva a leitura das propriedades herdadas sem avaliar getters de pagamentos na preparação do mock.

- [x] **Step 2: Autorizar exclusivamente o destino Docker efêmero**

Adicionar `IDENTITY_TEST_DOCKER: "true"` somente no ambiente de `integration-test`. Se esse marcador for exatamente `true`, a guarda exige simultaneamente `NODE_ENV=test`, protocolo `postgresql:`, host `postgres-test`, porta `5432` e pathname `/contapassos_test`. Sem o marcador, manter a regra existente de host loopback e banco `auth_*`. Destino fora da regra selecionada deve lançar erro antes de conectar.

- [x] **Step 3: Registrar baseline funcional de identidade em PG17 antes de M1**

Run (raiz): `docker compose -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/modules/auth/__tests__/identity-flows.integration.test.ts`.

Expected: arquivo coletado e cenários existentes executados, sem erro de preparação nem skip. Registrar resultados separadamente da baseline original. Diagnosticar eventuais falhas funcionais reveladas, sem ajustar expectativas para encobri-las.

- [x] **Step 4: Validar rejeições da guarda**

Pelo mesmo serviço/comando, sobrescrever variáveis com `docker compose run -e` e comprovar rejeição antes da conexão para host externo fictício com marcador ativo, `postgres-test` com banco `contapassos_dev`, destino Docker correto com marcador `false` e destino Docker correto com `NODE_ENV=production`.

- [x] **Step 5: Typecheck, unitários, integração e checkpoint sem commit**

Rodar `npx tsc --noEmit`, unitários e integração completa. Revisar diff e segredos. A baseline original de `async-card-payment` permanece registrada. Este ajuste cobre a preparação e a execução dos cenários de identidade.

**Atualização das Tasks 3.4 e 4.2:** para `identity-flows`, comparar o resultado sob `cp_api_v1` com a baseline funcional da Task 1.4. Após M2, os cenários de identidade devem passar integralmente. Falha de coleta, preparação ou skip impede comprovar T4. Confirmar a conexão runtime por T1 e pela URL configurada no serviço.

**Complemento da Task 1.4 após executar a baseline funcional:** o cenário de troca de contato compara a inscrição inteira ao estado anterior, embora `email-change.service.ts` e `atleta-email-sync.service.ts` sincronizem o e-mail das inscrições confirmadas desde o commit `66eecb3` (04/11/2026). O Arquiteto confirmou a expectativa desatualizada por leitura do código e histórico. Registrar o resultado anterior de 28 aprovados e 1 falha como evidência. Adequar apenas esse teste para exigir o novo e-mail e preservar integralmente os demais campos, mantendo as comparações integrais de pedido, pagamento e kit e a verificação do e-mail do comprador.

- [x] **Task 1.4, Step 6: Atualizar a expectativa de sincronização de e-mail e validar**

Renomear o cenário para `troca de contato sincroniza email da inscrição confirmada e conserva comprador, pagamento e cotas do kit`. Guardar `const novoEmail = nextEmail();`, chamar `changeRequest(account, novoEmail)` e `confirmEmailChange`, e comparar a inscrição a `{ ...registration, email: novoEmail }`. Manter as demais asserções existentes. Executar o teste de identidade da Task 1.4 e `npx tsc --noEmit`. Expected: 29 cenários aprovados sem skips na baseline PG17. Repetir sob `cp_api_v1` e após M2.

## Complemento da Etapa 2 — relatório prévio de catálogo — 14/11/2026

O Revisor reproduziu a omissão da lista de tabelas e do estado de grants/RLS no modo `pre`. A Spec 4.5 já exige essas informações. O Arquiteto definiu o complemento abaixo, preservando os critérios de aprovação e os campos existentes.

### Task 2.4: Publicar nomes de tabelas e metadados de grants/RLS

**Files:**
- Modify: `BackEnd/src/scripts/db/privilege-checks.ts`.
- Test: `BackEnd/src/scripts/db/__tests__/database-privileges.integration.test.ts`.

- [x] **Step 1: Acrescentar a regressão do JSON real do CLI**

Acrescentar um teste `pre publica nomes, hash e estado de grants/RLS no JSON do CLI` à suíte existente. Usar `spawnSync(process.execPath, ['--import', 'tsx', 'src/scripts/db/verify-privileges.ts', '--expect=pre'])`, com as URLs da própria suíte em `DATABASE_URL` e `DIRECT_URL`, encoding UTF-8 e timeout de 30 segundos. Aceitar exit 0 ou 1, porque o runtime falha corretamente no check de owner do modo pre. Exigir JSON completo mesmo nesse caso.

Asserções obrigatórias: `mode=pre`; `tables.names` tem 89 nomes ordenados e corresponde à contagem e ao hash; `tables.details` tem 90 entradas ordenadas, o mesmo conjunto acrescido de `_prisma_migrations`; total de `rlsEnabled=true` corresponde ao agregado; cada entrada contém owner e flags booleanas de RLS; cada grant contém grantor, grantee, privilege e isGrantable com tipos corretos; a ACL de `_prisma_migrations` representa o SELECT do owner. Registrar o teste falhando antes do complemento.

- [x] **Step 2: Complementar o contrato de relatório e a consulta de metadados**

Exportar `TablePrivilegeState` com `name`, `owner`, `rlsEnabled`, `rlsForced` e `grants`, sendo cada grant `{ grantor: string; grantee: string; privilege: string; isGrantable: boolean }`. Acrescentar `tables.names: string[]` em todos os modos e `tables.details?: TablePrivilegeState[]` preenchido somente no modo `pre`. Preservar `count`, `sha256` e `rlsEnabled`. Nomes, contagem e hash descrevem as mesmas 89 tabelas de negócio. Os detalhes incluem `_prisma_migrations`.

Usar o helper de metadados definido pelo Arquiteto:

```ts
async function tablePrivilegeState(db: CatalogClient): Promise<TablePrivilegeState[]> {
  return db.$queryRaw<TablePrivilegeState[]>`
    SELECT c.relname::text AS name,
           pg_get_userbyid(c.relowner)::text AS owner,
           c.relrowsecurity AS "rlsEnabled",
           c.relforcerowsecurity AS "rlsForced",
           COALESCE((
             SELECT jsonb_agg(
               jsonb_build_object(
                 'grantor', pg_get_userbyid(a.grantor)::text,
                 'grantee', CASE WHEN a.grantee = 0 THEN 'PUBLIC'
                                ELSE pg_get_userbyid(a.grantee)::text END,
                 'privilege', a.privilege_type,
                 'isGrantable', a.is_grantable
               )
               ORDER BY a.grantee, a.grantor, a.privilege_type, a.is_grantable
             )
             FROM aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
           ), '[]'::jsonb) AS grants
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    ORDER BY c.relname::text COLLATE "C"`;
}
```

O CLI existente já serializa o relatório integral dentro de transação READ ONLY com RepeatableRead. Manter esse contrato e a saída sem segredos.

- [x] **Step 3: Validar e preservar a regressão nas etapas seguintes**

Rodar typecheck, os sete unitários da Etapa 2 e o arquivo de integração no Docker. Confirmar também a saída `pre` como owner no banco efêmero. Preservar o novo teste quando a Task 4.1 ampliar/substituir o arquivo de integração. O esperado da Task 8.3 passa a exigir `tables.names` e `tables.details`, além dos agregados e checks anteriores.

**Sequência de validação da Task 2.4, confirmada pelo Arquiteto:** na Etapa 2, registrar o teste real de CLI pre como RED esperado por ausência do arquivo M2, criado na Task 4.2. Exigir typecheck e os sete unitários aprovados. Preservar integralmente as asserções finais do teste. Na Task 4.2, após criar M2, exigir que esse teste passe e publique o JSON completo com nomes, contagem, hash, grants e RLS. Falhas adicionais devem ser investigadas. O Revisor pode usar uma fixture isolada para conferir os metadados nesta etapa. A evidência definitiva será a execução com M2 real na Task 4.2. O comportamento de erro para arquivo ausente em `readRlsMigrationTables` permanece obrigatório.
