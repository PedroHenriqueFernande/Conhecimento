# GestãoNF - RLS 00 - Fundação - Plan

> **Para agentes:** use `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans`, com o Implementador e o Revisor do Pedro, etapa por etapa. Passos com checkbox (`- [ ]`).

**Objetivo:** API e worker rodando como `gestaonf_app` e `gestaonf_system`, com a infraestrutura de RLS completa e o RLS ativo em `customers`, `services` e `service_municipal_tax_codes`.

**Arquitetura:** o contexto fica num AsyncLocalStorage. O pool `app` é envolvido por um Proxy do postgres.js: com contexto ativo, toda transação começa com o `SET LOCAL` do contexto (na mesma escrita da primeira consulta) e toda consulta avulsa vira transação curta. As policies por empresa leem o contexto por funções SQL que dão erro quando ele falta. O contexto nasce num interceptor Nest (HTTP), no registro de ferramentas do Nero e nas transações de ações.

**Stack:** NestJS 12 com Fastify, Drizzle 0.45.3, postgres.js 3.4.9, PostgreSQL 17, Vitest 5, zod 4, `node:async_hooks`.

**Documentos:** [[GestãoNF - RLS - Spec Mestra]] (Mx.y) e [[GestãoNF - RLS 00 - Fundação - Spec]] (Rn, C1 a C5, T-*). Este Plan não repete as justificativas; cita os requisitos.

---

## Regras de execução (valem para todas as etapas)

- **Sem commit.** Não use `git stash`, `git reset`, `git restore` nem `git checkout` de arquivos. Para desfazer um arquivo **novo** criado neste Plan, apague-o. Para arquivo existente, edite de volta.
- **Comandos** sempre a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF` (unidade `C:` maiúscula). No PowerShell: `Set-Location C:\Users\pedro\Documents\GitHub\GestaoNF`.
- **Um arquivo de teste:** `npm run test -w @gestaonf/api -- tests/rls/<arquivo>.test.ts`.
- **Suíte inteira:** `npm run backend:test`. Tipos: `npm run backend:typecheck`. Schema: `npm run db:check`.
- **Pré-requisito:** Postgres local no ar (`npm run infra:up`).
- **Ambiente:** todo comando deste Plan roda contra o Postgres local. O `.env` tem `PROD_DATABASE_URL` e `PROD_DATABASE_URL_POOLED` (Neon, produção): não leia, não copie e não altere essas linhas, e nunca defina `GESTAONF_CONFIRM_REMOTE_DB`. A aplicação em produção é passo do Pedro (checklist de produção, no fim): nenhuma migration, bootstrap ou script roda no Neon sem a autorização explícita dele para aquela vez. O Pedro aceita a janela curta com `api` e `worker` parados (09/12/2026).
- **Ordem segura:** a suíte fica verde ao fim de cada etapa (checkpoint). Dentro de uma etapa, só o teste da tarefa pode ficar vermelho.
- **Última migration conferida em 09/12/2026:** `0080_signup_ticket.sql`. As novas são **0081** e **0082**. Antes de gerar, rode `ls backend/database/drizzle`. Se já houver 0081, renumere e avise.
- **Sem dependência nova**, exceto declarar o `rxjs` (já instalado como peer obrigatório do Nest, 7.8.2) em `backend/package.json` (Tarefa 12).

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/database/tenant-context.ts` (novo) | tipo `TenantContext`, AsyncLocalStorage, `runWithContext`, `contextSql` (único lugar com `SET LOCAL app.*`) |
| `backend/src/database/contextual-client.ts` (novo) | Proxy do postgres.js que aplica o contexto em `begin` e `unsafe` |
| `backend/src/database/database-boot-check.ts` (novo) | verificação do papel de runtime no boot |
| `backend/src/database/system-database.service.ts` (novo) | pool `gestaonf_system` |
| `backend/src/database/tenant-context.interceptor.ts` (novo) | interceptor HTTP e `TenantContextModule` |
| `backend/src/database/database.module.ts` | pool `app` com contexto; registra os dois serviços |
| `backend/src/assistant/execution-context.ts` | `tenantContextOf(ctx)` do Nero |
| `backend/src/assistant/tools/registry.ts` | ferramentas de leitura sob contexto (R16) |
| `backend/src/assistant/actions/action.service.ts` | `propose` e `confirm` sob contexto (R17) |
| `backend/scripts/db-bootstrap-roles.ts` (novo) | cria e atualiza os papéis (R1) |
| `backend/database/src/migration-target.ts` (novo), `backend/database/package.json` | trava de ambiente das operações de dono (R29) |
| `backend/database/drizzle/0081_rls_foundation.sql`, `0082_rls_pilot.sql` (novos) | grants e funções; ativação do piloto |
| `backend/scripts/users-preflight.ts`, `whatsapp-cutover.ts` | passam a usar `SYSTEM_DATABASE_URL` (R18) |
| `backend/tests/rls/*` (novos) | `global-setup`, `pg-error`, `context-kit`, `catalog`, `catalog-check`, `pilot-seed`, `policy-kit`, `plan-capture`, os testes e os planos de base em `plans/` |
| `backend/tests/nero-crm-fixture.ts`, `backend/tests/crm-status-automation.test.ts` | helpers de domínio sob contexto; teste no harness (R23) |
| `.env.example`, `backend/database/drizzle.config.ts`, `package.json`, `backend/package.json` | variáveis e scripts do bootstrap (R2, R3, R5) |
| `backend/Dockerfile`, `compose.yaml` | migrations fora do boot; serviço `migrate` (R4) |
| `backend/tests/helpers/crm-test-env.ts` | admin por `MIGRATION_DATABASE_URL`, clientes por papel, módulos de teste com os serviços reais |

---

# Etapa E1: protótipo e gate (Spec seção 3)

Nada do runtime muda nesta etapa. O código de `tenant-context.ts` e `contextual-client.ts` já é o definitivo; se o gate escolher B, os dois arquivos novos são apagados.

### Tarefa 1: contexto em AsyncLocalStorage

**Arquivos:** criar `backend/src/database/tenant-context.ts` e `backend/tests/rls/tenant-context.test.ts`.

> **Delta de 09/12/2026 (achado Importante de Planejamento na revisão da E4; decisão do Arquiteto): teto técnico do contexto em 1000.** O `CompanyScopeGuard` em `companies=all` traz todas as empresas autorizadas, sem teto. Com `max(50)` no contexto, quem tinha 51 ou mais recebia HTTP 500. O limite de 50 continua no `companyIds=` do cliente (no guard) e o de 5 no Nero.
> - **Implementação (`tenant-context.ts`):** antes de `const contextSchema`, acrescentar:
>   ```ts
>   /**
>    * Teto técnico do contexto, não regra de negócio (Spec 00, R10). As empresas vêm só do banco (I5): o limite de 50 vale
>    * para o `companyIds=` do cliente (CompanyScopeGuard) e o de 5 para o turno do Nero; `companies=all` traz todas as
>    * autorizadas. Com 1000 UUIDs, o literal do SET LOCAL tem 37 KB e custa cerca de 0,5 ms.
>    */
>   export const MAX_CONTEXT_COMPANIES = 1000;
>   ```
>   e trocar `companyIds: z.array(z.uuid()).max(50),` por `companyIds: z.array(z.uuid()).max(MAX_CONTEXT_COMPANIES),`.
> - **Teste (`tenant-context.test.ts`):** importar `MAX_CONTEXT_COMPANIES` e trocar a linha `expect(run({ kind: 'job', userId: null, companyIds: Array.from({ length: 51 }, () => randomUUID()) })).toThrow();` por:
>   ```ts
>       expect(run({ kind: 'job', userId: null, companyIds: Array.from({ length: MAX_CONTEXT_COMPANIES + 1 }, () => randomUUID()) })).toThrow();
>       expect(run({ kind: 'user', userId: user, companyIds: Array.from({ length: MAX_CONTEXT_COMPANIES }, () => randomUUID()) })).not.toThrow();
>   ```
> - O teste HTTP com 51 empresas está na Tarefa 12 e o de 52 na Tarefa 18.

- [x] **Passo 1: teste que falha**

```ts
// backend/tests/rls/tenant-context.test.ts
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { contextSql, currentContext, runWithContext } from '../../src/database/tenant-context.js';

const user = randomUUID(), a = randomUUID(), b = randomUUID();

describe('contexto de tenant', () => {
  it('existe só dentro do run, inclusive depois de await', async () => {
    expect(currentContext()).toBeUndefined();
    await runWithContext({ kind: 'user', userId: user, companyIds: [a] }, async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      expect(currentContext()).toEqual({ kind: 'user', userId: user, companyIds: [a] });
    });
    expect(currentContext()).toBeUndefined();
  });
  it('o contexto interno vale só dentro dele', () => {
    runWithContext({ kind: 'user', userId: user, companyIds: [a] }, () => {
      runWithContext({ kind: 'job', userId: null, companyIds: [b] }, () => expect(currentContext()?.companyIds).toEqual([b]));
      expect(currentContext()?.companyIds).toEqual([a]);
    });
  });
  it('recusa contexto inválido', () => {
    const run = (ctx: Parameters<typeof runWithContext>[0]) => () => runWithContext(ctx, () => undefined);
    expect(run({ kind: 'user', userId: 'x', companyIds: [] })).toThrow();
    expect(run({ kind: 'job', userId: null, companyIds: [] })).toThrow();
    expect(run({ kind: 'user', userId: null, companyIds: [a] })).toThrow();
    expect(run({ kind: 'job', userId: null, companyIds: [a, a] })).toThrow();
    expect(run({ kind: 'job', userId: null, companyIds: Array.from({ length: 51 }, () => randomUUID()) })).toThrow();
  });
  it('monta os três SET LOCAL e recusa valor fora do formato', () => {
    expect(contextSql({ kind: 'job', userId: null, companyIds: [a, b] })).toBe(`set local app.context = 'job'; set local app.user_id = ''; set local app.company_ids = '{${a},${b}}'`);
    expect(contextSql({ kind: 'user', userId: user, companyIds: [] })).toBe(`set local app.context = 'user'; set local app.user_id = '${user}'; set local app.company_ids = '{}'`);
    expect(() => contextSql({ kind: 'job', userId: null, companyIds: ["x'; reset all; --"] })).toThrow('rls_context_invalid');
  });
  it('thenable devolvido sem await executa com o contexto de dentro, também aninhado', async () => {
    const seen: unknown[] = [];
    const lazy = { then(resolve: (value: string) => void) { seen.push(currentContext()?.companyIds); resolve('ok'); } };
    expect(await runWithContext({ kind: 'job', userId: null, companyIds: [a] }, () => lazy)).toBe('ok');
    await runWithContext({ kind: 'job', userId: null, companyIds: [a, b] }, () => runWithContext({ kind: 'job', userId: null, companyIds: [b] }, () => lazy));
    expect(seen).toEqual([[a], [b]]);
  });
  it('retorno síncrono e erro síncrono não mudam', () => {
    const ctx = { kind: 'job', userId: null, companyIds: [a] } as const;
    expect(runWithContext(ctx, () => 42)).toBe(42);
    expect(() => runWithContext(ctx, () => { throw new Error('x'); })).toThrow('x');
  });
  it('contextos concorrentes não se misturam', async () => {
    const ids = Array.from({ length: 50 }, () => randomUUID());
    const seen = await Promise.all(ids.map((id) => runWithContext({ kind: 'job', userId: null, companyIds: [id] }, async () => {
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 5));
      return currentContext()?.companyIds[0];
    })));
    expect(seen).toEqual(ids);
  });
});
```

- [x] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/tenant-context.test.ts`. Esperado: FAIL, módulo `tenant-context.js` inexistente.

- [x] **Passo 3: implementação**

```ts
// backend/src/database/tenant-context.ts
import { AsyncLocalStorage } from 'node:async_hooks';
import { z } from 'zod';

/** Quem pede e para quais empresas (Spec mestra 3.2). Empresas só de resolveMemberships, resolvedor ou linha reservada (I5). */
export type TenantContext = Readonly<{ kind: 'user' | 'job' | 'public'; userId: string | null; companyIds: readonly string[] }>;

const storage = new AsyncLocalStorage<TenantContext>();
const contextSchema = z.object({
  kind: z.enum(['user', 'job', 'public']),
  userId: z.uuid().nullable(),
  companyIds: z.array(z.uuid()).max(50),
})
  .refine((c) => c.companyIds.length > 0 || c.kind === 'user', 'Contexto sem empresa só vale para usuário')
  .refine((c) => c.kind !== 'user' || c.userId !== null, 'Contexto de usuário exige userId')
  .refine((c) => new Set(c.companyIds).size === c.companyIds.length, 'Empresas repetidas');

/**
 * Roda `fn` sob o contexto. Thenable devolvido por `fn` (query builder do Drizzle, consulta do postgres.js) é preguiçoso:
 * o `then` é chamado aqui dentro, e a consulta usa ESTE contexto mesmo que o `await` venha de fora ou de outro contexto (R10).
 */
export function runWithContext<T>(context: TenantContext, fn: () => PromiseLike<T>): Promise<T>;
export function runWithContext<T>(context: TenantContext, fn: () => T): T;
export function runWithContext(context: TenantContext, fn: () => unknown): unknown {
  const parsed = contextSchema.parse(context);
  return storage.run(Object.freeze({ ...parsed, companyIds: Object.freeze([...parsed.companyIds]) }), () => {
    const result = fn();
    return isThenable(result) ? new Promise((resolve, reject) => { result.then(resolve, reject); }) : result;
  });
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof value === 'object' && value !== null && typeof (value as { then?: unknown }).then === 'function';
}

export function currentContext(): TenantContext | undefined {
  return storage.getStore();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS: ReadonlySet<string> = new Set(['user', 'job', 'public']);

/**
 * Único ponto que aplica o contexto no banco (I4): três SET LOCAL num só comando, sempre dentro de transação.
 * Não troque por um SELECT com a função `set_config`: o SELECT tira snapshot e o `set transaction isolation level` do Drizzle falha (25001).
 * SET não aceita parâmetro: os valores só viram literal depois de conferidos aqui. Não use SET de sessão em lugar nenhum.
 */
export function contextSql(context: TenantContext): string {
  const ids = context.companyIds;
  if (!KINDS.has(context.kind) || (context.userId !== null && !UUID.test(context.userId)) || !ids.every((id) => UUID.test(id))) {
    throw new Error('rls_context_invalid');
  }
  return `set local app.context = '${context.kind}'; set local app.user_id = '${context.userId ?? ''}'; set local app.company_ids = '{${ids.join(',')}}'`;
}
```

- [x] **Passo 4:** rode o mesmo comando. Esperado: PASS (7 testes).

### Tarefa 2: cliente com contexto e matriz C1, C2 e C5

**Arquivos:**
- Criar: `backend/src/database/contextual-client.ts`, `backend/tests/rls/pg-error.ts`, `backend/tests/rls/contextual-client.test.ts`.
- Modificar: `backend/tests/helpers/crm-test-env.ts` (devolver `url`).

- [x] **Passo 1:** em `createTestDatabase`, acrescente `url: url.toString(),` ao objeto devolvido, logo depois de `client,`.

- [x] **Passo 2: helper de erro**

```ts
// backend/tests/rls/pg-error.ts
import { expect } from 'vitest';

/** O Drizzle 0.45 embrulha o erro do driver em `cause`; aqui se lê o código e a mensagem do Postgres. */
export function pgError(error: unknown): { code?: string; message: string } {
  const cause = (error as { cause?: unknown })?.cause ?? error;
  return { code: (cause as { code?: string })?.code, message: cause instanceof Error ? cause.message : String(cause) };
}

export async function expectPgError(promise: Promise<unknown>, code: string, message?: string) {
  const error = await promise.then(() => null, (failure: unknown) => failure);
  expect(error, 'a operação deveria falhar').not.toBeNull();
  const detail = pgError(error);
  expect(detail.code).toBe(code);
  if (message) expect(detail.message).toContain(message);
}
```

- [x] **Passo 3: matriz que falha.** Nesta etapa usa um papel e funções de protótipo. Na Tarefa 8, passa para as migrations reais.

```ts
// backend/tests/rls/contextual-client.test.ts
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import postgres, { type Sql } from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { contextualClient } from '../../src/database/contextual-client.js';
import { runWithContext, type TenantContext } from '../../src/database/tenant-context.js';
import { createTestDatabase } from '../helpers/crm-test-env.js';
import { expectPgError } from './pg-error.js';

const items = pgTable('proto_items', {
  id: uuid('id').defaultRandom().primaryKey(), companyId: uuid('company_id').notNull(), name: text('name').notNull(),
}, (t) => [unique('proto_items_company_name_uq').on(t.companyId, t.name)]);
const schema = { items };
const ROLE = 'gestaonf_rls_proto';
const FUNCTIONS = [
  `CREATE FUNCTION public.app_context_kind() RETURNS text LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
   DECLARE k text := current_setting('app.context', true);
   BEGIN IF k IS NULL OR k = '' THEN RAISE EXCEPTION 'rls_context_missing' USING ERRCODE = '42501'; END IF; RETURN k; END $$`,
  `CREATE FUNCTION public.app_user_id() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
   BEGIN PERFORM public.app_context_kind(); RETURN NULLIF(current_setting('app.user_id', true), '')::uuid; END $$`,
  `CREATE FUNCTION public.app_company_ids() RETURNS uuid[] LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
   DECLARE ids uuid[];
   BEGIN PERFORM public.app_context_kind();
     ids := NULLIF(current_setting('app.company_ids', true), '')::uuid[];
     IF ids IS NULL OR cardinality(ids) = 0 THEN RAISE EXCEPTION 'rls_company_context_missing' USING ERRCODE = '42501'; END IF;
     RETURN ids; END $$`,
];
const SETUP = [
  `DO $do$ BEGIN CREATE ROLE ${ROLE} LOGIN PASSWORD '${ROLE}' NOSUPERUSER NOBYPASSRLS NOINHERIT; EXCEPTION WHEN duplicate_object THEN NULL; END $do$`,
  ...FUNCTIONS,
  `CREATE TABLE proto_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL, name text NOT NULL, CONSTRAINT proto_items_company_name_uq UNIQUE (company_id, name))`,
  `ALTER TABLE proto_items ENABLE ROW LEVEL SECURITY`,
  `ALTER TABLE proto_items FORCE ROW LEVEL SECURITY`,
  `CREATE POLICY proto_items_app ON proto_items FOR ALL TO ${ROLE} USING (company_id = ANY ((SELECT public.app_company_ids())::uuid[])) WITH CHECK (company_id = ANY ((SELECT public.app_company_ids())::uuid[]))`,
  `GRANT SELECT, INSERT, UPDATE, DELETE ON proto_items TO ${ROLE}`,
  `GRANT EXECUTE ON FUNCTION public.app_context_kind(), public.app_user_id(), public.app_company_ids() TO ${ROLE}`,
];

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let raw: Sql;
let db: ReturnType<typeof drizzle<typeof schema>>;
const A = randomUUID(), B = randomUUID();
const ctx = (company: string): TenantContext => ({ kind: 'job', userId: null, companyIds: [company] });
const roleUrl = () => { const url = new URL(env.url); url.username = ROLE; url.password = ROLE; return url.toString(); };

beforeAll(async () => {
  env = await createTestDatabase('rls_proto');
  for (const statement of SETUP) await env.client.unsafe(statement);
  await env.client.unsafe(`INSERT INTO proto_items (company_id, name) VALUES ('${A}', 'a1'), ('${A}', 'a2'), ('${B}', 'b1')`);
  raw = postgres(roleUrl(), { max: 4, onnotice: () => {} });
  db = drizzle(contextualClient(raw), { schema });
});
afterAll(async () => { await raw?.end(); await env?.drop(); });

describe('C1: contexto aplicado em todas as APIs do Drizzle em uso', () => {
  it('select sem filtro só vê a empresa do contexto', async () => {
    const rows = await runWithContext(ctx(A), () => db.select().from(items));
    expect(rows.map((row) => row.name).sort()).toEqual(['a1', 'a2']);
  });
  it('insert returning na empresa do contexto; em outra empresa dá 42501', async () => {
    const [row] = await runWithContext(ctx(A), () => db.insert(items).values({ companyId: A, name: 'a3' }).returning());
    expect(row.companyId).toBe(A);
    await runWithContext(ctx(A), () => expectPgError(db.insert(items).values({ companyId: B, name: 'x' }), '42501', 'proto_items'));
  });
  it('update e delete em outra empresa afetam 0 linhas', async () => {
    const updated = await runWithContext(ctx(A), () => db.update(items).set({ name: 'hack' }).where(sql`${items.companyId} = ${B}`).returning());
    const deleted = await runWithContext(ctx(A), () => db.delete(items).where(sql`${items.companyId} = ${B}`).returning());
    expect([updated.length, deleted.length]).toEqual([0, 0]);
  });
  it('execute, query, prepare e for update skip locked', async () => {
    const [count] = await runWithContext(ctx(B), () => db.execute<{ n: number }>(sql`select count(*)::int as n from proto_items`));
    expect(count.n).toBe(1);
    expect((await runWithContext(ctx(B), () => db.query.items.findMany())).map((row) => row.name)).toEqual(['b1']);
    const prepared = db.select().from(items).prepare('proto_list');
    expect((await runWithContext(ctx(B), () => prepared.execute())).map((row) => row.name)).toEqual(['b1']);
    expect((await runWithContext(ctx(A), () => prepared.execute())).every((row) => row.companyId === A)).toBe(true);
    const locked = await runWithContext(ctx(B), () => db.transaction((tx) => tx.select().from(items).for('update', { skipLocked: true })));
    expect(locked.map((row) => row.name)).toEqual(['b1']);
  });
  it('transação e savepoint herdam o contexto; advisory lock funciona', async () => {
    const seen = await runWithContext(ctx(A), () => db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(4242)`);
      return tx.transaction(async (inner) => (await inner.execute<{ ids: string }>(sql`select current_setting('app.company_ids') as ids`))[0].ids);
    }));
    expect(seen).toBe(`{${A}}`);
  });
  it('isolationLevel e accessMode com contexto: valem os pedidos e só a própria empresa aparece', async () => {
    const seen = await runWithContext(ctx(A), () => db.transaction(async (tx) => {
      const [setting] = await tx.execute<{ iso: string; ro: string }>(sql`select current_setting('transaction_isolation') as iso, current_setting('transaction_read_only') as ro`);
      const rows = await tx.select().from(items);
      return { ...setting, companies: [...new Set(rows.map((row) => row.companyId))] };
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' }));
    expect(seen).toEqual({ iso: 'repeatable read', ro: 'on', companies: [A] });
  });
  it('builder devolvido sem await num contexto aninhado usa só o contexto de dentro', async () => {
    const both: TenantContext = { kind: 'job', userId: null, companyIds: [A, B] };
    const rows = await runWithContext(both, async () => runWithContext(ctx(A), () => db.select().from(items)));
    expect([...new Set(rows.map((row) => row.companyId))]).toEqual([A]);
  });
  it('C5: erro dentro da transação faz rollback e preserva o SQLSTATE', async () => {
    await runWithContext(ctx(A), () => expectPgError(db.transaction(async (tx) => {
      await tx.insert(items).values({ companyId: A, name: 'temp' });
      await tx.insert(items).values({ companyId: A, name: 'a1' });
    }), '23505'));
    const [row] = await env.client.unsafe(`select count(*)::int as n from proto_items where name = 'temp'`);
    expect(row.n).toBe(0);
  });
  it('sem contexto: rls_context_missing; contexto só de usuário: rls_company_context_missing', async () => {
    await expectPgError(db.select().from(items), '42501', 'rls_context_missing');
    await runWithContext({ kind: 'user', userId: randomUUID(), companyIds: [] }, () =>
      expectPgError(db.select().from(items), '42501', 'rls_company_context_missing'));
  });
  it('pool de 1 conexão não vaza contexto entre usos', async () => {
    const single = postgres(roleUrl(), { max: 1, onnotice: () => {} });
    try {
      const one = drizzle(contextualClient(single), { schema });
      expect((await runWithContext(ctx(A), () => one.select().from(items))).length).toBeGreaterThan(0);
      await expectPgError(one.select().from(items), '42501', 'rls_context_missing');
    } finally { await single.end(); }
  });
  it('100 unidades simultâneas com empresas alternadas não se misturam', async () => {
    const results = await Promise.all(Array.from({ length: 100 }, (_, index) => {
      const company = index % 2 ? A : B;
      return runWithContext(ctx(company), async () => {
        await new Promise((resolve) => setTimeout(resolve, Math.random() * 5));
        const rows = await db.select({ companyId: items.companyId }).from(items);
        return rows.length > 0 && rows.every((row) => row.companyId === company);
      });
    }));
    expect(results.every(Boolean)).toBe(true);
  });
});

describe('C2 e C3', () => {
  it('C2: sem contexto, o Proxy repassa a consulta como hoje', async () => {
    const [row] = await db.execute<{ one: number }>(sql`select 1 as one`);
    expect(row.one).toBe(1);
  });
  it('C3: o Drizzle só usa begin e unsafe do cliente raiz', async () => {
    const used = new Set<string>();
    const spy = new Proxy(raw, { get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof value === 'function' && typeof property === 'string') used.add(property);
      return value;
    } });
    const spyDb = drizzle(contextualClient(spy), { schema });
    await runWithContext(ctx(A), async () => {
      await spyDb.select().from(items);
      await spyDb.execute(sql`select 1`);
      await spyDb.query.items.findMany();
      await spyDb.transaction((tx) => tx.select().from(items));
    });
    expect([...used].sort()).toEqual(['begin', 'unsafe']);
  });
  it('C3: com contexto, template tag na raiz do cliente falha alto', () => {
    const client = contextualClient(raw);
    expect(() => runWithContext(ctx(A), () => client`select 1`)).toThrow('rls_unsupported_client_api');
  });
  it('C3: versões validadas (trocar de versão exige refazer a matriz)', () => {
    const version = (name: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../node_modules/${name}/package.json`, import.meta.url)), 'utf8')).version;
    expect(version('drizzle-orm')).toBe('0.45.3');
    expect(version('postgres')).toBe('3.4.9');
  });
});
```

- [x] **Passo 4:** `npm run test -w @gestaonf/api -- tests/rls/contextual-client.test.ts`. Esperado: FAIL, módulo `contextual-client.js` inexistente.

- [x] **Passo 5: implementação (alternativa A)**

```ts
// backend/src/database/contextual-client.ts
import type { Sql, TransactionSql } from 'postgres';
import { contextSql, currentContext, type TenantContext } from './tenant-context.js';

type TxFn = (tx: TransactionSql) => unknown;

/**
 * Pool do papel app com contexto (Spec mestra 3.2, D7). Com contexto ativo, toda transação começa com o SET LOCAL do contexto
 * e toda consulta avulsa vira transação curta; sem contexto, repassa como antes. O contexto é lido uma vez, na criação.
 * Contrato com o Drizzle 0.45.3 (postgres-js): ele só chama `begin` e `unsafe` (com `await` ou `.values()`) no cliente raiz.
 * Verificado em tests/rls/contextual-client.test.ts (C3); trocar a versão exige refazer a matriz.
 */
export function contextualClient(client: Sql): Sql {
  return new Proxy(client, {
    get(target, property, receiver) {
      if (property === 'begin') return contextualBegin(target);
      if (property === 'unsafe') return contextualUnsafe(target);
      return Reflect.get(target, property, receiver);
    },
    // Template tag na raiz (sql`...`) não passa por `begin` nem `unsafe`: com contexto, falha alto em vez de rodar sem ele.
    apply(target, thisArg, args) {
      if (currentContext()) throw new Error('rls_unsupported_client_api');
      return Reflect.apply(target, thisArg, args);
    },
  });
}

/**
 * O SET LOCAL sai sem `await`: é consulta simples (sem parâmetros), e o postgres.js a envia na mesma escrita da primeira
 * consulta de `fn`, na ordem de criação. Se falhar, a transação aborta e o postgres.js devolve o erro dela no lugar do 25P02
 * da consulta seguinte (index.js:272); o handler da transação já trata a rejeição (index.js:292); `await applied` cobre `fn` sem consultas.
 */
function inContext(context: TenantContext, fn: TxFn): TxFn {
  return async (tx) => {
    const applied = tx.unsafe(contextSql(context)).execute();
    const result = await fn(tx);
    await applied;
    return result;
  };
}

function contextualBegin(target: Sql): Sql['begin'] {
  const begin = (...args: [TxFn] | [string, TxFn]) => {
    const context = currentContext();
    const wrap = (fn: TxFn) => (context ? inContext(context, fn) : fn);
    return args.length === 2 ? target.begin(args[0], wrap(args[1])) : target.begin(wrap(args[0]));
  };
  // Cast: `begin` tem sobrecargas (com e sem opções) que uma função só não expressa no tipo.
  return begin as unknown as Sql['begin'];
}

function contextualUnsafe(target: Sql): Sql['unsafe'] {
  const unsafe = (...args: Parameters<Sql['unsafe']>) => {
    const context = currentContext();
    if (!context) return target.unsafe(...args);
    const run = (values: boolean) => target.begin(inContext(context, async (tx) => {
      const pending = tx.unsafe(...args);
      return values ? await pending.values() : await pending;
    }));
    // Só o que o Drizzle usa de PendingQuery: `await` e `.values()` (C3). Os demais métodos não existem aqui de propósito.
    return { values: () => run(true), then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => run(false).then(resolve, reject) };
  };
  return unsafe as unknown as Sql['unsafe'];
}
```

- [x] **Passo 6:** rode o teste da Tarefa 2. Esperado: PASS em todos. Se falhar algum caso de C1, C3 ou C5, **não contorne**: registre qual caso falhou e com qual mensagem, para o gate.

### Tarefa 3: medição C4

**Arquivo:** criar `backend/tests/rls/contextual-client.bench.test.ts`. Só roda com `RLS_BENCH=1`, para não pesar na suíte.

- [x] **Passo 1: código**

```ts
// backend/tests/rls/contextual-client.bench.test.ts
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import postgres, { type Sql } from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import { contextualClient } from '../../src/database/contextual-client.js';
import { runWithContext } from '../../src/database/tenant-context.js';
import { createTestDatabase } from '../helpers/crm-test-env.js';

const ROLE = 'gestaonf_rls_proto';
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let raw: Sql;
const A = randomUUID();

async function p50(run: () => Promise<unknown>) {
  const times: number[] = [];
  for (let i = 0; i < 1000; i += 1) { const start = performance.now(); await run(); times.push(performance.now() - start); }
  return times.sort((x, y) => x - y)[500];
}

describe.skipIf(!process.env.RLS_BENCH)('C4: custo do contexto', () => {
  beforeAll(async () => {
    env = await createTestDatabase('rls_bench');
    await env.client.unsafe(`CREATE TABLE bench_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL)`);
    await env.client.unsafe(`INSERT INTO bench_items (company_id) SELECT '${A}' FROM generate_series(1, 100)`);
    await env.client.unsafe(`GRANT SELECT ON bench_items TO ${ROLE}`);
    const url = new URL(env.url); url.username = ROLE; url.password = ROLE;
    raw = postgres(url.toString(), { max: 4, onnotice: () => {} });
  });
  afterAll(async () => { await raw?.end(); await env?.drop(); });

  it('p50 com contexto cresce no máximo 2 ms', async () => {
    const plain = drizzle(raw), withContext = drizzle(contextualClient(raw));
    const query = sql`select id from bench_items where company_id = ${A} limit 1`;
    const base = await p50(() => plain.execute(query));
    const contextual = await p50(() => runWithContext({ kind: 'job', userId: null, companyIds: [A] }, () => withContext.execute(query)));
    console.log(JSON.stringify({ event: 'rls_c4', baseMs: base, contextMs: contextual, deltaMs: contextual - base }));
    expect(contextual - base).toBeLessThanOrEqual(2);
  }, 120_000);
});
```

Esta medição isola o custo do envoltório: BEGIN, `SET LOCAL` na mesma escrita da consulta, COMMIT. São 2 idas a mais que a consulta sozinha, que já faz 2 (o `unsafe` do postgres.js não prepara: Parse/Describe, depois Bind/Execute). Referência do Arquiteto com postgres.js puro: delta de p50 de 0,99 a 1,07 ms. O custo da policy é medido no F7. O papel do protótipo é criado pelo teste da Tarefa 2: rode-o antes, uma vez.

- [x] **Passo 2:** no PowerShell, `$env:RLS_BENCH='1'; npm run test -w @gestaonf/api -- tests/rls/contextual-client.bench.test.ts; Remove-Item Env:RLS_BENCH`. Esperado: PASS e uma linha `rls_c4` com os números.

### Gate G1 (antes da Etapa E2)

- [x] O Implementador entrega à sessão principal a tabela abaixo preenchida, com a saída dos testes. A sessão principal grava a tabela no fim deste Plan, em "Registro do gate G1".

| Critério | Resultado | Evidência |
|---|---|---|
| C1 (11 casos) | passou / falhou (qual) | saída do Vitest |
| C2 | passou / falhou | |
| C3 (Drizzle usa só `begin` e `unsafe`; versões; template tag com contexto falha) | passou / falhou | lista de `used` |
| C4 (p50: base, com contexto, delta; limite 2 ms; idas a mais: avulsa +2, transação +0) | números | linha `rls_c4` |
| C5 | passou / falhou | |
| **Escolha** | A ou B | regra da Spec 3.3 |

- **Escolha A:** segue para a Etapa E2.
- **Escolha B, ou nenhuma passou:** o Plan **para**. Apague `contextual-client.ts`, `contextual-client.test.ts` e `contextual-client.bench.test.ts`; `tenant-context.ts` e `pg-error.ts` podem ficar. Volte ao Arquiteto com a tabela: Spec 00a/00b ou alternativa nova.
- O Revisor da E1 confere a matriz, não só o código.

---

# Etapa E2: papéis, grants, funções e harness (R1, R2, R3, R5, R6, R8, R21, R22, R29, R30)

Ao fim da E2, o runtime local já conecta como `gestaonf_app`, com grants em tudo e nenhuma tabela com RLS. O comportamento é igual ao de hoje.

### Tarefa 4A: trava de ambiente (R29, R30). Executar antes da Tarefa 4

**Arquivos:** criar `backend/database/src/migration-target.ts` e `backend/tests/rls/environment-guard.test.ts`; modificar `backend/database/package.json`.

- [x] **Passo 1: teste que falha**

```ts
// backend/tests/rls/environment-guard.test.ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assertLocalTestTarget, assertOwnerTarget, databaseTarget, REMOTE_TARGET_VARIABLE } from '@gestaonf/database/migration-target';

const BACKEND = fileURLToPath(new URL('../../', import.meta.url));
const REMOTE = 'postgresql://dono:segredo@ep-exemplo.sa-east-1.aws.neon.tech/neondb?sslmode=require';
const TARGET = 'ep-exemplo.sa-east-1.aws.neon.tech/neondb';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === 'drizzle') return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|mts|js|mjs)$/.test(name) ? [path] : [];
  });
}

describe('R29: trava de ambiente', () => {
  it('aceita os hosts locais e a rede do compose', () => {
    for (const host of ['127.0.0.1:5173', 'localhost:5432', '[::1]:5432', 'postgres:5432']) {
      expect(() => assertOwnerTarget(`postgresql://u:p@${host}/gestaonf`, 'teste', undefined)).not.toThrow();
    }
  });
  it('recusa remoto sem confirmação ou com confirmação de outro alvo, sem expor credenciais', () => {
    for (const confirmation of [undefined, '', 'ep-outro.neon.tech/neondb', 'ep-exemplo.sa-east-1.aws.neon.tech/outro']) {
      expect(() => assertOwnerTarget(REMOTE, 'db:migrate', confirmation)).toThrow(REMOTE_TARGET_VARIABLE);
    }
    try { assertOwnerTarget(REMOTE, 'db:migrate', undefined); } catch (error) { expect(String(error)).not.toContain('segredo'); }
  });
  it('aceita o remoto só com host/banco exatos', () => {
    expect(databaseTarget(REMOTE)).toBe(TARGET);
    expect(() => assertOwnerTarget(REMOTE, 'db:migrate', TARGET)).not.toThrow();
  });
  it('testes nunca aceitam alvo remoto', () => {
    expect(() => assertLocalTestTarget(REMOTE)).toThrow('banco local');
  });
  it('a confirmação é lida antes de carregar o .env', () => {
    for (const file of ['database/drizzle.config.ts', 'scripts/db-bootstrap-roles.ts']) {
      const source = readFileSync(join(BACKEND, file), 'utf8');
      const read = source.indexOf('REMOTE_TARGET_VARIABLE]');
      expect(read, file).toBeGreaterThan(-1);
      expect(read, file).toBeLessThan(source.indexOf('config({'));
    }
  });
});

describe('R30: nenhum código lê as variáveis de produção', () => {
  it('PROD_ não aparece em backend/src, backend/scripts e backend/database', () => {
    const offenders = ['src', 'scripts', 'database'].flatMap((dir) => sourceFiles(join(BACKEND, dir)))
      .filter((file) => readFileSync(file, 'utf8').includes('PROD_'));
    expect(offenders).toEqual([]);
  });
});
```

- [x] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/environment-guard.test.ts`. Esperado: FAIL, módulo inexistente.

- [x] **Passo 3: implementação.** Em `backend/database/package.json`, `exports` passa a ser `{ "./schema": "./src/schema.ts", "./migration-target": "./src/migration-target.ts" }`. O arquivo não pode conter o texto `PROD_` (R30):

```ts
// backend/database/src/migration-target.ts
/** Hosts em que operações de dono rodam sem confirmação: Docker local e a rede do compose (Spec RLS 00, R29). */
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', 'postgres']);

/** Confirmação de alvo remoto: `<host>/<banco>` exatos da URL do dono, só no ambiente de um comando deliberado. */
export const REMOTE_TARGET_VARIABLE = 'GESTAONF_CONFIRM_REMOTE_DB';

const hostOf = (url: URL) => url.hostname.replace(/^\[|\]$/g, '').toLowerCase();

/** `host/banco`, sem credenciais nem porta (seguro para mensagens). */
export function databaseTarget(url: string): string {
  const parsed = new URL(url);
  return `${hostOf(parsed)}${decodeURIComponent(parsed.pathname)}`;
}

export function isLocalDatabase(url: string): boolean {
  return LOCAL_HOSTS.has(hostOf(new URL(url)));
}

/** Bootstrap e drizzle-kit: alvo local passa; remoto só com a confirmação igual a `host/banco`. Leia a confirmação antes do `.env`. */
export function assertOwnerTarget(url: string, operation: string, confirmation: string | undefined): void {
  if (isLocalDatabase(url)) return;
  const target = databaseTarget(url);
  if (confirmation === target) return;
  throw new Error(`${operation} recusado: ${target} não é um banco local. Para aplicar de propósito, defina ${REMOTE_TARGET_VARIABLE}=${target} só no ambiente deste comando.`);
}

/** Testes criam e apagam bancos: nunca rodam fora do banco local, nem com confirmação. */
export function assertLocalTestTarget(url: string): void {
  if (!isLocalDatabase(url)) throw new Error(`Testes de banco só rodam em banco local; alvo recusado: ${databaseTarget(url)}`);
}
```

- [x] **Passo 4:** rode o teste. Esperado: PASS em 5 testes. "a confirmação é lida antes de carregar o .env" fica FAIL até a Tarefa 5, Passo 3 (os dois arquivos ainda não têm a leitura); é o único vermelho permitido na E2 até lá.

### Tarefa 4: bootstrap de papéis

**Arquivos:** criar `backend/scripts/db-bootstrap-roles.ts` e `backend/tests/rls/bootstrap-roles.test.ts`.

> **Atualização de 09/12/2026 (E2, achado Importante do Revisor, decisão do Arquiteto):** a senha dos papéis tem dois modos (`RolePassword = { kind: 'verifier'; password } | { kind: 'provider' }`). Em alvo local, `rolesForTarget` devolve `verifier`, e o `ensureRole` envia o verificador SCRAM-SHA-256 calculado por `scramVerifier` (PBKDF2-SHA256, 4096 iterações, salt de 16 bytes), nunca a senha. Em alvo remoto devolve `provider`: cria o papel que faltar com senha temporária aleatória descartada e nunca troca a senha de papel existente; `bootstrapRoles` devolve os papéis criados assim, e o `main` orienta o reset no console do Neon. Também entram o `withoutStatement` (o erro sobe só com o SQLSTATE), a retentativa limitada em `XX000 tuple concurrently updated` e o advisory lock. Os blocos de código abaixo são a versão original: a referência atual é o código aprovado no working tree (`backend/scripts/db-bootstrap-roles.ts` e `backend/tests/rls/bootstrap-roles.test.ts`, 11 testes, incluindo "R1 verifier" e "R1 provider"). O fluxo do Neon aguarda a aprovação do Pedro (checklist de produção).

- [x] **Passo 1: teste unitário que falha**

```ts
// backend/tests/rls/bootstrap-roles.test.ts
import { describe, expect, it } from 'vitest';
import { credentialsFrom, rolesForTarget } from '../../scripts/db-bootstrap-roles.js';

describe('credenciais dos papéis', () => {
  it('lê nome e senha da URL', () => {
    expect(credentialsFrom('DATABASE_URL', 'postgresql://gestaonf_app:s%40nha@h:5432/db', 'gestaonf_app')).toEqual({ name: 'gestaonf_app', password: 's@nha' });
  });
  it('recusa URL ausente, papel trocado ou sem senha, sem expor a senha', () => {
    expect(() => credentialsFrom('DATABASE_URL', undefined, 'gestaonf_app')).toThrow('DATABASE_URL não definida');
    expect(() => credentialsFrom('DATABASE_URL', 'postgresql://gestaonf:segredo@h/db', 'gestaonf_app')).toThrow('deve usar o papel gestaonf_app');
    expect(() => credentialsFrom('SYSTEM_DATABASE_URL', 'postgresql://gestaonf_system@h/db', 'gestaonf_system')).toThrow('sem senha');
    try { credentialsFrom('DATABASE_URL', 'postgresql://gestaonf:segredo@h/db', 'gestaonf_app'); } catch (error) { expect(String(error)).not.toContain('segredo'); }
  });
  it('R29: papéis no mesmo banco do dono; em alvo remoto, senhas de 20+ caracteres', () => {
    const remote = 'postgresql://dono:x@ep-a.neon.tech/neondb';
    const long = 'Aa1Bb2Cc3Dd4Ee5Ff6Gg7';
    const env = { DATABASE_URL: `postgresql://gestaonf_app:${long}@ep-a.neon.tech/neondb`, SYSTEM_DATABASE_URL: `postgresql://gestaonf_system:${long}@ep-a.neon.tech/neondb` };
    expect(rolesForTarget(remote, env)).toHaveLength(2);
    expect(() => rolesForTarget(remote, { ...env, DATABASE_URL: 'postgresql://gestaonf_app:curta@ep-a.neon.tech/neondb' })).toThrow('20 caracteres');
    expect(() => rolesForTarget(remote, { ...env, DATABASE_URL: `postgresql://gestaonf_app:${long}@127.0.0.1:5173/gestaonf` })).toThrow('outro banco');
  });
});
```

- [x] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/bootstrap-roles.test.ts`. Esperado: FAIL, módulo inexistente.

- [x] **Passo 3: implementação**

```ts
// backend/scripts/db-bootstrap-roles.ts
import { config } from 'dotenv';
import { fileURLToPath, pathToFileURL } from 'node:url';
import postgres, { type Sql } from 'postgres';
import { assertOwnerTarget, databaseTarget, isLocalDatabase, REMOTE_TARGET_VARIABLE } from '@gestaonf/database/migration-target';

/** Papéis de runtime (Spec mestra 3.1). As migrations concedem grants a estes nomes fixos. */
export const RUNTIME_ROLES = ['gestaonf_app', 'gestaonf_system'] as const;
export type RuntimeRole = typeof RUNTIME_ROLES[number];
export type RoleCredentials = { name: RuntimeRole; password: string };

export function credentialsFrom(variable: string, url: string | undefined, expected: RuntimeRole): RoleCredentials {
  if (!url) throw new Error(`${variable} não definida`);
  const parsed = new URL(url);
  if (decodeURIComponent(parsed.username) !== expected) throw new Error(`${variable} deve usar o papel ${expected}`);
  const password = decodeURIComponent(parsed.password);
  if (!password) throw new Error(`${variable} sem senha`);
  return { name: expected, password };
}

const ROLE_NAME = /^gestaonf_[a-z0-9_]{1,40}$/;

/**
 * Cria o papel se faltar e reaplica só o que um dono sem superusuário pode alterar (R1; no Neon, o `neondb_owner`).
 * No PostgreSQL 16+, um não superusuário não pode mencionar SUPERUSER no ALTER ROLE e só muda BYPASSRLS, REPLICATION
 * e CREATEDB se os tiver: esses atributos ficam no padrão do CREATE ROLE (desligados) e são conferidos no fim.
 */
export async function ensureRole(sql: Sql, name: string, password: string) {
  if (!ROLE_NAME.test(name)) throw new Error('Nome de papel inválido');
  await sql.unsafe(`DO $do$ BEGIN CREATE ROLE ${name} LOGIN NOINHERIT; EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; END $do$`);
  const [alter] = await sql<{ statement: string }[]>`select format('ALTER ROLE %I WITH LOGIN NOINHERIT NOCREATEROLE PASSWORD %L', ${name}::text, ${password}::text) as statement`;
  await sql.unsafe(alter.statement);
  const [grant] = await sql<{ statement: string }[]>`select format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), ${name}::text) as statement`;
  await sql.unsafe(grant.statement);
  const [role] = await sql<{ ok: boolean }[]>`select (rolcanlogin and not rolsuper and not rolbypassrls and not rolinherit
    and not rolcreatedb and not rolcreaterole and not rolreplication) as ok from pg_roles where rolname = ${name}`;
  if (!role?.ok) throw new Error(`Papel ${name} com atributos fora do exigido; corrija como superusuário ou no console do provedor`);
}

/** Idempotente, inclusive em corrida. Nunca imprime a senha. */
export async function bootstrapRoles(adminUrl: string, roles: readonly RoleCredentials[]) {
  const sql = postgres(adminUrl, { max: 1, onnotice: () => {} });
  try {
    for (const role of roles) {
      if (!RUNTIME_ROLES.includes(role.name)) throw new Error('Papel de runtime desconhecido');
      await ensureRole(sql, role.name, role.password);
    }
  } finally {
    await sql.end();
  }
}

export function rolesFromEnvironment(env: NodeJS.ProcessEnv = process.env): RoleCredentials[] {
  return [
    credentialsFrom('DATABASE_URL', env.DATABASE_URL, 'gestaonf_app'),
    credentialsFrom('SYSTEM_DATABASE_URL', env.SYSTEM_DATABASE_URL, 'gestaonf_system'),
  ];
}

/** Papéis do ambiente, coerentes com o alvo do dono (R29): mesmo host e banco; em alvo remoto, senhas de 20+ caracteres. */
export function rolesForTarget(adminUrl: string, env: NodeJS.ProcessEnv = process.env): RoleCredentials[] {
  const roles = rolesFromEnvironment(env);
  for (const variable of ['DATABASE_URL', 'SYSTEM_DATABASE_URL'] as const) {
    if (databaseTarget(env[variable]!) !== databaseTarget(adminUrl)) throw new Error(`${variable} aponta para outro banco que MIGRATION_DATABASE_URL`);
  }
  if (!isLocalDatabase(adminUrl) && roles.some((role) => role.password.length < 20)) {
    throw new Error('Em banco remoto, as senhas dos papéis precisam de 20 caracteres ou mais');
  }
  return roles;
}

async function main() {
  // R29: a confirmação de alvo remoto é lida antes do .env, para nunca vir de arquivo.
  const remoteConfirmation = process.env[REMOTE_TARGET_VARIABLE];
  config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
  const admin = process.env.MIGRATION_DATABASE_URL;
  if (!admin) throw new Error('MIGRATION_DATABASE_URL não definida');
  assertOwnerTarget(admin, 'db:bootstrap', remoteConfirmation);
  await bootstrapRoles(admin, rolesForTarget(admin));
  console.log(`Papéis conferidos em ${databaseTarget(admin)}: gestaonf_app, gestaonf_system.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : 'Falha no bootstrap de papéis'); process.exitCode = 1; });
}
```

- [x] **Passo 4:** rode o teste. Esperado: PASS (3 testes).

### Tarefa 5: variáveis, configuração, globalSetup e harness

**Arquivos (modificar):**
- `.env.example`, `.env` (local, não versionado);
- `backend/database/drizzle.config.ts`;
- `backend/package.json`, `package.json`;
- `backend/src/crm/README.md:93`;
- `backend/vitest.config.ts`;
- `backend/tests/helpers/crm-test-env.ts`;
- `backend/tests/crm-status-automation.test.ts`.

**Criar:** `backend/tests/rls/global-setup.ts`.

- [x] **Passo 1: `.env.example`.** Substitua as linhas `POSTGRES_*` e `DATABASE_URL` por:

```bash
# Banco: o dono (POSTGRES_*) só roda bootstrap e migrations. API e worker usam papéis próprios (RLS).
POSTGRES_DB=gestaonf
POSTGRES_USER=gestaonf
POSTGRES_PASSWORD=gestaonf_local_only
POSTGRES_PORT=5173
# Em produção: senhas fortes e diferentes entre si.
APP_DB_PASSWORD=gestaonf_app_local_only
SYSTEM_DB_PASSWORD=gestaonf_system_local_only
MIGRATION_DATABASE_URL=postgresql://gestaonf:gestaonf_local_only@127.0.0.1:5173/gestaonf
DATABASE_URL=postgresql://gestaonf_app:gestaonf_app_local_only@127.0.0.1:5173/gestaonf
SYSTEM_DATABASE_URL=postgresql://gestaonf_system:gestaonf_system_local_only@127.0.0.1:5173/gestaonf
SYSTEM_DATABASE_POOL_MAX=3
# Produção (Neon): as URLs ficam só no .env do Pedro, nas linhas que começam com PROD; nenhum código as lê.
# GESTAONF_CONFIRM_REMOTE_DB nunca vai para arquivo: só vale no ambiente de um comando deliberado (Spec RLS 00, R29).
```

- [x] **Passo 2: `.env` local.** Primeiro confira que `DATABASE_URL` aponta para `127.0.0.1:5173`. Se apontar para outro host, **pare e reporte** sem alterar nada. Então:
  - crie `MIGRATION_DATABASE_URL` com o valor dessa linha local (dono `gestaonf`);
  - acrescente `APP_DB_PASSWORD`, `SYSTEM_DB_PASSWORD`, `SYSTEM_DATABASE_URL` e `SYSTEM_DATABASE_POOL_MAX` como no exemplo;
  - troque `DATABASE_URL` para `gestaonf_app` no mesmo host.

  Não leia, não copie e não altere `PROD_DATABASE_URL`, `PROD_DATABASE_URL_POOLED` nem outras linhas. Avise o Pedro no relatório: o `.env` dele mudou.

- [x] **Passo 3: `backend/database/drizzle.config.ts`.** Substitua tudo antes do `export default` por (o `defineConfig` não muda):

```ts
import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';
import { fileURLToPath } from 'node:url';
import { assertOwnerTarget, REMOTE_TARGET_VARIABLE } from './src/migration-target.js';

// R29: a confirmação de alvo remoto é lida antes do .env, para nunca vir de arquivo.
const remoteConfirmation = process.env[REMOTE_TARGET_VARIABLE];
config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const databaseUrl = process.env.MIGRATION_DATABASE_URL;

if (!databaseUrl) {
  throw new Error('MIGRATION_DATABASE_URL não definida (dono do banco, só para migrations). Copie .env.example para .env na raiz.');
}
assertOwnerTarget(databaseUrl, 'drizzle-kit', remoteConfirmation);
```

  Confira que o drizzle-kit carrega o import `.js` (o `schema.ts` já depende disso via `@gestaonf/permissions`): `npm run db:check` sem erro e `npm run db:typecheck` verde. Depois, `tests/rls/environment-guard.test.ts` inteiro deve passar (6 testes).

- [x] **Passo 4: scripts.**
  - Em `backend/package.json`: `"predev": "npm run db:bootstrap && npm run db:migrate --prefix database"` e, nos scripts, `"db:bootstrap": "tsx scripts/db-bootstrap-roles.ts"`.
  - No `package.json` da raiz: `"db:bootstrap": "npm run db:bootstrap -w backend"`.
  - Em `backend/src/crm/README.md:93`, troque "Use `CRM_TEST_DATABASE_URL` ou `DATABASE_URL`" por "Use `CRM_TEST_DATABASE_URL` ou `MIGRATION_DATABASE_URL`" (R5).

- [x] **Passo 5: globalSetup**

```ts
// backend/tests/rls/global-setup.ts
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { assertLocalTestTarget } from '@gestaonf/database/migration-target';
import { bootstrapRoles, rolesFromEnvironment } from '../../scripts/db-bootstrap-roles.js';

/** Papéis valem para o cluster: cria uma vez por execução da suíte (Spec 00, R21). */
export default async function setup() {
  config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
  const admin = process.env.CRM_TEST_DATABASE_URL ?? process.env.MIGRATION_DATABASE_URL;
  if (!admin) throw new Error('Defina MIGRATION_DATABASE_URL (dono do banco) para os testes de banco');
  assertLocalTestTarget(admin); // R29: testes criam e apagam bancos; nunca fora do banco local
  await bootstrapRoles(admin, rolesFromEnvironment());
}
```

Em `backend/vitest.config.ts`, troque o `export default` por:

```ts
export default defineConfig({ test: { hookTimeout: 60_000, testTimeout: 30_000, globalSetup: ['./tests/rls/global-setup.ts'] } });
```

- [x] **Passo 6: `createTestDatabase` com clientes por papel.** Em `backend/tests/helpers/crm-test-env.ts`:
  - acrescente ao import `import postgres, { type Sql } from 'postgres';` (troque o import atual de `postgres`) e `import { assertLocalTestTarget } from '@gestaonf/database/migration-target';`;
  - acrescente, acima de `createTestDatabase`:

```ts
type RoleClients = { appClient: Sql; systemClient: Sql };
const roleClients = new WeakMap<object, RoleClients>();

/** Clientes dos papéis de runtime do banco temporário (Spec 00, R22). */
export function roleClientsOf(db: TestDb): RoleClients {
  const clients = roleClients.get(db);
  if (!clients) throw new Error('Banco de teste desconhecido: crie-o com createTestDatabase');
  return clients;
}

function roleUrl(adminBase: string, variable: 'DATABASE_URL' | 'SYSTEM_DATABASE_URL', database: string) {
  const credentials = new URL(process.env[variable] ?? '');
  const url = new URL(adminBase);
  url.username = credentials.username;
  url.password = credentials.password;
  url.pathname = `/${database}`;
  return url.toString();
}
```

  - em `createTestDatabase`, troque `const base = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;` e a mensagem seguinte por:

```ts
  const base = process.env.CRM_TEST_DATABASE_URL ?? process.env.MIGRATION_DATABASE_URL;
  if (!base) throw new Error('Defina MIGRATION_DATABASE_URL (dono) para o teste isolado');
  assertLocalTestTarget(base);
```

  - logo depois de `const db = drizzle(client, { schema: s });`:

```ts
  // Papéis de runtime: conexão sob demanda e poucas por banco, para caber em max_connections com a suíte em paralelo.
  const appClient = postgres(roleUrl(base, 'DATABASE_URL', name), { max: 5, onnotice: () => {} });
  const systemClient = postgres(roleUrl(base, 'SYSTEM_DATABASE_URL', name), { max: 2, onnotice: () => {} });
  roleClients.set(db, { appClient, systemClient });
```

  - no objeto devolvido, acrescente `appClient, systemClient, appUrl: roleUrl(base, 'DATABASE_URL', name), systemUrl: roleUrl(base, 'SYSTEM_DATABASE_URL', name),`. No `drop()`, troque `await client.end();` por `await Promise.all([appClient.end(), systemClient.end(), client.end()]);`.

- [x] **Passo 7:** em `backend/tests/crm-status-automation.test.ts`, troque a leitura de `process.env.DATABASE_URL` por `(process.env.CRM_TEST_DATABASE_URL ?? process.env.MIGRATION_DATABASE_URL)`. A conversão completa é na Tarefa 17.

- [x] **Passo 8: teste de integração do bootstrap.** Acrescente em `backend/tests/rls/bootstrap-roles.test.ts`:

```ts
import { afterAll, beforeAll } from 'vitest';
import postgres from 'postgres';
import { bootstrapRoles, ensureRole, rolesFromEnvironment } from '../../scripts/db-bootstrap-roles.js';
import { createTestDatabase } from '../helpers/crm-test-env.js';

describe('bootstrap no banco', () => {
  let env: Awaited<ReturnType<typeof createTestDatabase>>;
  beforeAll(async () => { env = await createTestDatabase('rls_bootstrap'); });
  afterAll(async () => { await env?.drop(); });

  it('é idempotente em corrida e deixa os atributos exigidos', async () => {
    const admin = process.env.CRM_TEST_DATABASE_URL ?? process.env.MIGRATION_DATABASE_URL!;
    await Promise.all([bootstrapRoles(admin, rolesFromEnvironment()), bootstrapRoles(admin, rolesFromEnvironment())]);
    const rows = await env.client.unsafe(`select rolname, rolcanlogin, rolsuper, rolbypassrls, rolinherit, rolcreatedb, rolcreaterole
      from pg_roles where rolname in ('gestaonf_app', 'gestaonf_system') order by rolname`);
    expect(rows).toEqual(['gestaonf_app', 'gestaonf_system'].map((rolname) => ({
      rolname, rolcanlogin: true, rolsuper: false, rolbypassrls: false, rolinherit: false, rolcreatedb: false, rolcreaterole: false })));
    const [app] = await env.appClient`select current_user as role`;
    const [system] = await env.systemClient`select current_user as role`;
    expect([app.role, system.role]).toEqual(['gestaonf_app', 'gestaonf_system']);
  });

  it('roda como dono sem superusuário com CREATEROLE, como o neondb_owner do Neon (R1)', async () => {
    // Papéis valem para o cluster: nomes fixos, criados pelo próprio dono de teste, para a execução seguinte também passar.
    await env.client.unsafe(`DO $do$ BEGIN CREATE ROLE gestaonf_neonlike_owner; EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; END $do$`);
    await env.client.unsafe(`ALTER ROLE gestaonf_neonlike_owner WITH LOGIN NOSUPERUSER NOBYPASSRLS CREATEROLE CREATEDB PASSWORD 'neonlike_owner_local_only'`);
    const url = new URL(env.url);
    await env.client.unsafe(`ALTER DATABASE "${url.pathname.slice(1)}" OWNER TO gestaonf_neonlike_owner`);
    url.username = 'gestaonf_neonlike_owner';
    url.password = 'neonlike_owner_local_only';
    const owner = postgres(url.toString(), { max: 1, onnotice: () => {} });
    try {
      await ensureRole(owner, 'gestaonf_neonlike_app', 'neonlike_app_local_only');
      await ensureRole(owner, 'gestaonf_neonlike_app', 'neonlike_app_local_only'); // segunda vez: ALTER pelo criador
    } finally {
      await owner.end();
    }
    const [role] = await env.client.unsafe(`select rolsuper, rolbypassrls, rolinherit, rolcreaterole from pg_roles where rolname = 'gestaonf_neonlike_app'`);
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false, rolinherit: false, rolcreaterole: false });
  });
});
```

- [x] **Passo 9:** `npm run test -w @gestaonf/api -- tests/rls/bootstrap-roles.test.ts tests/rls/contextual-client.test.ts`. Esperado: PASS.

### Tarefa 6: migration 0081 (grants e funções)

**Arquivos:**
- Criar: `backend/database/drizzle/0081_rls_foundation.sql` (via drizzle-kit) e `backend/tests/rls/rls-functions.test.ts`.

- [x] **Passo 1: teste que falha**

```ts
// backend/tests/rls/rls-functions.test.ts
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import postgres from 'postgres';
import { contextSql, type TenantContext } from '../../src/database/tenant-context.js';
import { createTestDatabase } from '../helpers/crm-test-env.js';
import { expectPgError } from './pg-error.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
beforeAll(async () => { env = await createTestDatabase('rls_functions'); await env.migrate(); });
afterAll(async () => { await env?.drop(); });

const asApp = (context: TenantContext | null, query: string) => env.appClient.begin(async (tx) => {
  if (context) await tx.unsafe(contextSql(context));
  return tx.unsafe(query);
});

describe('funções de contexto (R8)', () => {
  const user = randomUUID(), company = randomUUID();
  it('sem contexto: rls_context_missing', () => expectPgError(asApp(null, 'select public.app_company_ids()'), '42501', 'rls_context_missing'));
  it('só usuário: app_user_id devolve; app_company_ids dá rls_company_context_missing', async () => {
    const [row] = await asApp({ kind: 'user', userId: user, companyIds: [] }, 'select public.app_user_id() as id');
    expect(row.id).toBe(user);
    await expectPgError(asApp({ kind: 'user', userId: user, companyIds: [] }, 'select public.app_company_ids()'), '42501', 'rls_company_context_missing');
  });
  it('com empresas devolve o array', async () => {
    const [row] = await asApp({ kind: 'job', userId: null, companyIds: [company] }, 'select public.app_company_ids()::text as ids');
    expect(row.ids).toBe(`{${company}}`);
  });
  it('o GUC vazio que fica na conexão depois da transação conta como ausente', async () => {
    const single = postgres(env.appUrl, { max: 1, onnotice: () => {} });
    try {
      await single.begin(async (tx) => { await tx.unsafe(contextSql({ kind: 'job', userId: null, companyIds: [company] })); });
      await expectPgError(single.begin((tx) => tx.unsafe('select public.app_company_ids()')), '42501', 'rls_context_missing');
    } finally { await single.end(); }
  });
});

describe('grants (R6)', () => {
  it('app e system com DML e sem TRUNCATE; system sem EXECUTE nas funções de contexto', async () => {
    const [row] = await env.client.unsafe(`select
      has_table_privilege('gestaonf_app', 'public.customers', 'SELECT') and has_table_privilege('gestaonf_app', 'public.customers', 'INSERT')
        and has_table_privilege('gestaonf_app', 'public.customers', 'UPDATE') and has_table_privilege('gestaonf_app', 'public.customers', 'DELETE') as app_dml,
      has_table_privilege('gestaonf_system', 'public.users', 'DELETE') as system_dml,
      has_table_privilege('gestaonf_app', 'public.customers', 'TRUNCATE') as app_truncate,
      has_function_privilege('gestaonf_app', 'public.app_company_ids()', 'EXECUTE') as app_exec,
      has_function_privilege('gestaonf_system', 'public.app_company_ids()', 'EXECUTE') as system_exec`);
    expect(row).toEqual({ app_dml: true, system_dml: true, app_truncate: false, app_exec: true, system_exec: false });
  });
});
```

- [x] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/rls-functions.test.ts`. Esperado: FAIL, função `app_company_ids` inexistente.

- [x] **Passo 3: gerar a migration vazia.** `npm run db:generate -w backend/database -- --custom --name=rls_foundation`. Esperado: `backend/database/drizzle/0081_rls_foundation.sql` vazio, mais o snapshot e a entrada no `_journal.json`.

- [x] **Passo 4: conteúdo da 0081** (cada comando separado por `--> statement-breakpoint`, como na 0050):

```sql
GRANT USAGE ON SCHEMA public TO gestaonf_app, gestaonf_system;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO gestaonf_app, gestaonf_system;--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO gestaonf_app, gestaonf_system;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gestaonf_app, gestaonf_system;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO gestaonf_app, gestaonf_system;--> statement-breakpoint
CREATE FUNCTION public.app_context_kind() RETURNS text
  LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE k text := current_setting('app.context', true);
BEGIN
  IF k IS NULL OR k = '' THEN RAISE EXCEPTION 'rls_context_missing' USING ERRCODE = '42501'; END IF;
  RETURN k;
END $$;--> statement-breakpoint
CREATE FUNCTION public.app_user_id() RETURNS uuid
  LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN NULLIF(current_setting('app.user_id', true), '')::uuid;
END $$;--> statement-breakpoint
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
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_context_kind(), public.app_user_id(), public.app_company_ids() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_context_kind(), public.app_user_id(), public.app_company_ids() TO gestaonf_app;
```

- [x] **Passo 5:** rode o teste. Esperado: PASS (5 testes).
- [x] **Passo 6:** `npm run db:check`. Esperado: sem erro. Depois, `npm run db:generate -w backend/database`. Esperado: "No schema changes" (R28) e nenhum arquivo novo; se aparecer, apague e reporte.

### Checkpoint E2

- [x] `npm run backend:typecheck` e `npm run backend:test`: tudo verde (09/12: 1320 passed / 57 skipped; `db:typecheck`, `db:check` e `permissions:test` 9/9 também verdes).
- [ ] `npm run backend:dev`: o `predev` roda o bootstrap e as migrations, e a API sobe conectada como `gestaonf_app`, com grants e sem RLS. Abra uma tela qualquer e pare o servidor. *(09/12: pendente com o Pedro, porque os agentes não sobem os servidores de desenvolvimento dele. O bootstrap e as migrations já foram conferidos isoladamente: papéis com verificador SCRAM, login como `gestaonf_app`/`gestaonf_system` e 82 migrations aplicadas.)*
- [x] Revisor: conformidade com R1, R2, R3, R5, R6, R8, R21 e R22, e nenhuma senha em log (✅ na 2ª rodada, 09/12; senha conferida no log do Postgres local no modo verifier).
- Desvio aceito: `db:bootstrap` da raiz usa `-w @gestaonf/api`, porque `-w backend` também casa com `backend/database`.

---

# Etapa E3: matriz sobre o banco real, catálogo, F1 e F8 (R25, T-F1, T-F8)

### Tarefa 7: matriz e medição sobre as migrations reais

**Arquivos (modificar):** `backend/tests/rls/contextual-client.test.ts` e `backend/tests/rls/contextual-client.bench.test.ts`.

- [ ] **Passo 1:** em `contextual-client.test.ts`:
  - apague as constantes `ROLE`, `FUNCTIONS` e `SETUP` e a função `roleUrl`;
  - troque `postgres(roleUrl(), ...)` por `postgres(env.appUrl, ...)` nos dois lugares;
  - troque o `beforeAll` por:

```ts
// Tabela de brinquedo criada pelo dono: os default privileges da 0081 dão os grants ao app; a policy é a de M3.4.
const TOY = [
  `CREATE TABLE proto_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL, name text NOT NULL, CONSTRAINT proto_items_company_name_uq UNIQUE (company_id, name))`,
  `ALTER TABLE proto_items ENABLE ROW LEVEL SECURITY`,
  `ALTER TABLE proto_items FORCE ROW LEVEL SECURITY`,
  `CREATE POLICY proto_items_app ON proto_items FOR ALL TO gestaonf_app USING (company_id = ANY ((SELECT public.app_company_ids())::uuid[])) WITH CHECK (company_id = ANY ((SELECT public.app_company_ids())::uuid[]))`,
];

beforeAll(async () => {
  env = await createTestDatabase('rls_proto');
  await env.migrate();
  for (const statement of TOY) await env.client.unsafe(statement);
  await env.client.unsafe(`INSERT INTO proto_items (company_id, name) VALUES ('${A}', 'a1'), ('${A}', 'a2'), ('${B}', 'b1')`);
  raw = postgres(env.appUrl, { max: 4, onnotice: () => {} });
  db = drizzle(contextualClient(raw), { schema });
});
```

- [ ] **Passo 2:** em `contextual-client.bench.test.ts`, apague `ROLE` e a linha `GRANT SELECT ON bench_items TO ...`. Depois de criar o banco, chame `await env.migrate();`, e troque a criação de `raw` por `raw = postgres(env.appUrl, { max: 4, onnotice: () => {} });`.

- [ ] **Passo 3:** `npm run test -w @gestaonf/api -- tests/rls/contextual-client.test.ts`. Esperado: PASS, a mesma matriz do gate, agora com as funções da 0081.
- [ ] **Passo 4:** no PowerShell, `$env:RLS_BENCH='1'; npm run test -w @gestaonf/api -- tests/rls/contextual-client.bench.test.ts; Remove-Item Env:RLS_BENCH`. Esperado: PASS.

### Tarefa 8: catálogo e F1

**Arquivos:** criar `backend/tests/rls/catalog.ts`, `backend/tests/rls/catalog-check.ts` e `backend/tests/rls/rls-catalog.test.ts`.

> **Delta de 09/12/2026 (achado Menor de Planejamento na revisão da E3; decisão do Arquiteto).** Aplicar sobre os Passos 1 a 4 abaixo:
> - **Passo 1 (`catalog.ts`):** depois de `const PROTECTED ... = {};`, acrescentar:
>   ```ts
>   /** M4: a lista de pendentes só diminui. Cada Spec que protege tabelas baixa este número; subir exige justificativa na Spec. */
>   export const PENDING_LIMIT = 92;
>   ```
> - **Passo 2 (`catalog-check.ts`):** a consulta de `policies` ganha `permissive` (no tipo, `permissive: string;`; no `select`, `permissive,` depois de `cmd,`). Na condição de `_app`, `app.cmd !== 'ALL' ||` vira `app.cmd !== 'ALL' || app.permissive !== 'PERMISSIVE' ||`. Na de `_system`, `system.cmd !== 'ALL' ||` vira `system.cmd !== 'ALL' || system.permissive !== 'PERMISSIVE' ||`.
> - **Passo 3 (`rls-catalog.test.ts`):** substituir o arquivo por:
>   ```ts
>   // backend/tests/rls/rls-catalog.test.ts
>   import type { TransactionSql } from 'postgres';
>   import { afterAll, beforeAll, describe, expect, it } from 'vitest';
>   import { createTestDatabase } from '../helpers/crm-test-env.js';
>   import { PENDING_LIMIT, RLS_CATALOG } from './catalog.js';
>   import { catalogProblems } from './catalog-check.js';
>
>   let env: Awaited<ReturnType<typeof createTestDatabase>>;
>   beforeAll(async () => { env = await createTestDatabase('rls_catalog'); await env.migrate(); });
>   afterAll(async () => { await env?.drop(); });
>
>   /** Aplica `change` e roda o F1 numa transação desfeita no fim: o banco do arquivo fica como estava. */
>   async function problemsAfter(change: (tx: TransactionSql) => Promise<unknown>): Promise<string[]> {
>     const rollback = new Error('rollback');
>     let problems: string[] = [];
>     await env.client.begin(async (tx) => {
>       await change(tx);
>       problems = await catalogProblems(tx);
>       throw rollback;
>     }).catch((error: unknown) => { if (error !== rollback) throw error; });
>     return problems;
>   }
>
>   describe('F1: catálogo de RLS', () => {
>     it('as 92 tabelas estão classificadas e o banco confere com o catálogo', async () => {
>       expect(RLS_CATALOG).toHaveLength(92);
>       expect(new Set(RLS_CATALOG.map((entry) => entry.table)).size).toBe(92);
>       expect(await catalogProblems(env.client)).toEqual([]);
>     });
>     it('contagem de protegidas desta Spec', () => {
>       expect(RLS_CATALOG.filter((entry) => entry.state === 'protegida').map((entry) => entry.table).sort()).toEqual([]);
>     });
>     it('pendentes iguais ao limite, que só diminui (M4)', () => {
>       expect(RLS_CATALOG.filter((entry) => entry.state === 'pendente')).toHaveLength(PENDING_LIMIT);
>     });
>     it('acusa tabela fora do catálogo, pendente com RLS e papel sem DML', async () => {
>       expect(await problemsAfter((tx) => tx.unsafe('create table rls_f1_probe (id int)'))).toEqual(['fora do catálogo: rls_f1_probe']);
>       expect(await problemsAfter((tx) => tx.unsafe('alter table crm_settings enable row level security'))).toEqual(['pendente com RLS ou policy: crm_settings']);
>       expect(await problemsAfter((tx) => tx.unsafe('revoke update on crm_settings from gestaonf_system'))).toEqual(['sem DML para gestaonf_system: crm_settings']);
>     });
>   });
>   ```
>   `crm_settings` continua pendente depois da Tarefa 15 (é da Spec 04). Cada arquivo tem o próprio banco, e as sondas rodam numa transação desfeita: não sobra resíduo nem há disputa entre execuções paralelas.
> - **Passo 4:** Esperado: PASS (4 testes), com 92 pendentes e nenhuma protegida.
> - Os casos de tabela protegida entram na Tarefa 15, Passo 5.

- [ ] **Passo 1: catálogo** (M6; 92 tabelas, todas pendentes até a Tarefa 15)

```ts
// backend/tests/rls/catalog.ts
/** Classificação de todas as tabelas de public (Spec mestra seção 6). A lista de pendentes só diminui. */
export type RlsMode = 'company';
export type CatalogEntry = { table: string; spec: string; state: 'protegida' | 'pendente'; mode?: RlsMode };

const PLANNED: Record<string, readonly string[]> = {
  '00': ['customers', 'services', 'service_municipal_tax_codes'],
  '01': ['companies', 'company_users', 'accounts', 'account_members', 'account_subscriptions'],
  '02': ['user_invitations', 'user_invitation_companies', 'user_management_commands', 'user_management_events'],
  '03': ['stored_files', 'sale_order_codes', 'sales', 'sale_items', 'sale_installments', 'receivables', 'receivable_movements',
    'finance_manual_entries', 'finance_manual_installments', 'finance_manual_movements', 'finance_manual_commands',
    'sale_status_history', 'sale_reference_history', 'company_settings'],
  '04': ['crm_contacts', 'crm_pipelines', 'crm_pipeline_stages', 'crm_forms', 'crm_lead_entries', 'crm_opportunities', 'crm_settings',
    'crm_meetings', 'crm_meeting_participants', 'crm_meeting_reminder_rules', 'crm_meeting_reminder_occurrences', 'crm_meeting_events',
    'crm_proposal_counters', 'crm_proposals', 'crm_proposal_items', 'crm_proposal_events', 'crm_proposal_commands', 'crm_activities',
    'user_notifications', 'company_logo_files'],
  '05': ['company_fiscal_certificates', 'company_fiscal_certificate_events', 'nfse_series', 'nfse_series_adjustments', 'nfse_tax_profiles',
    'nfse_tax_profile_revisions', 'nfse_dps', 'nfse_previews', 'nfse_emission_requests', 'nfse_documents', 'nfse_document_events',
    'nfse_transmission_attempts', 'nfse_events', 'accountant_xml_deliveries'],
  '06': ['email_messages', 'email_attachments', 'support_conversations', 'support_messages', 'support_actions'],
  '07a': ['whatsapp_connections', 'whatsapp_links', 'whatsapp_identity_aliases', 'whatsapp_link_challenges', 'whatsapp_link_companies',
    'whatsapp_sessions', 'whatsapp_consent_events'],
  '07b': ['whatsapp_inbox_events', 'whatsapp_status_events', 'whatsapp_requests', 'whatsapp_outbound_messages', 'whatsapp_send_attempts',
    'whatsapp_waha_pdf_staging'],
  '08': ['nero_conversations', 'nero_messages', 'assistant_runs', 'assistant_actions', 'nero_nfse_followups'],
  '09a': ['users', 'user_credentials', 'auth_sessions', 'password_reset_tokens', 'signup_requests', 'user_avatar_files'],
  '09b': ['public_request_limits', 'email_events', 'integration_outbox'],
};

/** Tabelas já protegidas e o modo de cada uma. Cada Spec acrescenta as suas aqui, junto com a migration de ativação. */
const PROTECTED: Readonly<Record<string, RlsMode>> = {};

export const RLS_CATALOG: readonly CatalogEntry[] = Object.entries(PLANNED).flatMap(([spec, tables]) =>
  tables.map((table) => (PROTECTED[table] ? { table, spec, state: 'protegida', mode: PROTECTED[table] } : { table, spec, state: 'pendente' })));
```

- [ ] **Passo 2: verificador reutilizável** (F1 e F8)

```ts
// backend/tests/rls/catalog-check.ts
import type { Sql } from 'postgres';
import { RLS_CATALOG } from './catalog.js';

const ROLES = ['gestaonf_app', 'gestaonf_system'] as const;
/** Forma canônica da policy por empresa em pg_policies (M3.4, R9): o Postgres guarda sem `public.` (no search_path) e repõe o `::uuid[]`. */
export const COMPANY_POLICY_EXPR = '(company_id = ANY (( SELECT app_company_ids() AS app_company_ids)::uuid[]))';
const canonical = (expression: string | null) => expression?.replace(/\bpublic\./g, '') ?? null;

/** Lista os desvios entre o banco e o catálogo (vazia = F1 ok). `admin` conecta como dono ou superusuário. */
export async function catalogProblems(admin: Sql): Promise<string[]> {
  const tables = await admin<{ table: string; rls: boolean; force: boolean }[]>`
    select c.relname as table, c.relrowsecurity as rls, c.relforcerowsecurity as force
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p')`;
  const policies = await admin<{ table: string; name: string; roles: string[]; cmd: string; qual: string | null; check: string | null }[]>`
    select tablename as table, policyname as name, roles::text[] as roles, cmd, qual, with_check as check from pg_policies where schemaname = 'public'`;
  const grants = await admin<{ table: string; role: string; ok: boolean }[]>`
    select c.relname as table, r.role, (has_table_privilege(r.role::name, c.oid, 'SELECT') and has_table_privilege(r.role::name, c.oid, 'INSERT')
      and has_table_privilege(r.role::name, c.oid, 'UPDATE') and has_table_privilege(r.role::name, c.oid, 'DELETE')) as ok
    from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join (values ('gestaonf_app'), ('gestaonf_system')) as r(role)
    where n.nspname = 'public' and c.relkind in ('r', 'p')`;
  const problems: string[] = [];
  const known = new Map(RLS_CATALOG.map((entry) => [entry.table, entry]));
  for (const table of tables) if (!known.has(table.table)) problems.push(`fora do catálogo: ${table.table}`);
  for (const entry of RLS_CATALOG) {
    const table = tables.find((row) => row.table === entry.table);
    if (!table) { problems.push(`no catálogo e não no banco: ${entry.table}`); continue; }
    const own = policies.filter((policy) => policy.table === entry.table);
    if (entry.state === 'pendente') {
      if (table.rls || table.force || own.length) problems.push(`pendente com RLS ou policy: ${entry.table}`);
    } else {
      if (!table.rls || !table.force) problems.push(`protegida sem ENABLE/FORCE: ${entry.table}`);
      const app = own.find((policy) => policy.name === `${entry.table}_app`);
      const system = own.find((policy) => policy.name === `${entry.table}_system`);
      if (own.length !== 2 || !app || !system) problems.push(`policies diferentes de _app e _system: ${entry.table}`);
      if (app && (app.roles.join() !== 'gestaonf_app' || app.cmd !== 'ALL' || canonical(app.qual) !== COMPANY_POLICY_EXPR || canonical(app.check) !== COMPANY_POLICY_EXPR)) problems.push(`policy _app fora do padrão: ${entry.table}`);
      if (system && (system.roles.join() !== 'gestaonf_system' || system.cmd !== 'ALL' || system.qual !== 'true' || system.check !== 'true')) problems.push(`policy _system fora do padrão: ${entry.table}`);
    }
    for (const role of ROLES) if (!grants.find((grant) => grant.table === entry.table && grant.role === role)?.ok) problems.push(`sem DML para ${role}: ${entry.table}`);
  }
  return problems;
}
```

- [ ] **Passo 3: teste F1**

```ts
// backend/tests/rls/rls-catalog.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../helpers/crm-test-env.js';
import { RLS_CATALOG } from './catalog.js';
import { catalogProblems } from './catalog-check.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
beforeAll(async () => { env = await createTestDatabase('rls_catalog'); await env.migrate(); });
afterAll(async () => { await env?.drop(); });

describe('F1: catálogo de RLS', () => {
  it('as 92 tabelas estão classificadas e o banco confere com o catálogo', async () => {
    expect(RLS_CATALOG).toHaveLength(92);
    expect(new Set(RLS_CATALOG.map((entry) => entry.table)).size).toBe(92);
    expect(await catalogProblems(env.client)).toEqual([]);
  });
  it('contagem de protegidas desta Spec', () => {
    expect(RLS_CATALOG.filter((entry) => entry.state === 'protegida').map((entry) => entry.table).sort()).toEqual([]);
  });
});
```

- [ ] **Passo 4:** `npm run test -w @gestaonf/api -- tests/rls/rls-catalog.test.ts`. Esperado: PASS, com 92 pendentes e nenhuma protegida. Se acusar "fora do catálogo", o schema mudou depois de 09/12/2026: pare e reporte ao Arquiteto, não classifique por conta própria.

### Tarefa 9: F8, migrations com dono não superusuário

**Arquivo:** criar `backend/tests/rls/migrations-owner.test.ts`.

- [ ] **Passo 1: teste**

```ts
// backend/tests/rls/migrations-owner.test.ts
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import postgres from 'postgres';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { catalogProblems } from './catalog-check.js';

const OWNER = 'gestaonf_owner_test';

describe('F8: banco gerenciado simulado', () => {
  it('aplica todas as migrations com um dono não superusuário e o catálogo fecha', async () => {
    const base = process.env.CRM_TEST_DATABASE_URL ?? process.env.MIGRATION_DATABASE_URL!;
    const name = `gestaonf_rls_owner_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const admin = postgres(base, { max: 1, onnotice: () => {} });
    await admin.unsafe(`DO $do$ BEGIN CREATE ROLE ${OWNER} LOGIN PASSWORD '${OWNER}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE; EXCEPTION WHEN duplicate_object THEN NULL; END $do$`);
    await admin.unsafe(`CREATE DATABASE "${name}" OWNER ${OWNER}`);
    const ownerUrl = new URL(base); ownerUrl.username = OWNER; ownerUrl.password = OWNER; ownerUrl.pathname = `/${name}`;
    const adminUrl = new URL(base); adminUrl.pathname = `/${name}`;
    const owner = postgres(ownerUrl.toString(), { max: 1, onnotice: () => {} });
    const inspector = postgres(adminUrl.toString(), { max: 1, onnotice: () => {} });
    try {
      const migrations = readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../../database/drizzle', import.meta.url)) });
      for (const migration of migrations) for (const statement of migration.sql) await owner.unsafe(statement);
      const [owned] = await inspector.unsafe(`select count(*)::int as n from pg_tables where schemaname = 'public' and tableowner <> '${OWNER}'`);
      expect(owned.n).toBe(0);
      expect(await catalogProblems(inspector)).toEqual([]);
    } finally {
      await owner.end(); await inspector.end();
      await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`); await admin.end();
    }
  }, 120_000);
});
```

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/migrations-owner.test.ts`. Esperado: PASS. Se alguma migration antiga exigir superusuário, **não altere a migration**: registre o comando e o erro e reporte (é um achado de portabilidade para o Arquiteto).

### Checkpoint E3

- [x] `npm run backend:test` verde; `npm run db:check` sem erro (09/12: 1323 passed / 57 skipped; bench C4 com delta de 0,52 a 1,20 ms).
- [x] Revisor: R25 (catálogo, por enquanto só pendentes), T-F1 e T-F8 (✅ em 09/12, com 3 achados Menores: o F8 não reafirma os atributos do dono de teste; papéis de teste ficam no cluster; o F1 não tem caso negativo permanente, este de Planejamento).

---

# Etapa E4: runtime com papéis, verificação no boot, interceptor, pools e scripts (R7, R10 a R15, R18 a R20, R23 parcial, R24)

### Tarefa 10: verificação no boot (R7, T-F5)

**Arquivos:** criar `backend/src/database/database-boot-check.ts` e `backend/tests/rls/boot-check.test.ts`.

- [ ] **Passo 1: teste que falha**

```ts
// backend/tests/rls/boot-check.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import postgres, { type Sql } from 'postgres';
import { assertRuntimeRole, bootCheckFailure } from '../../src/database/database-boot-check.js';
import { createTestDatabase } from '../helpers/crm-test-env.js';

const EXTRA_ROLES = [
  `DO $do$ BEGIN CREATE ROLE gestaonf_boot_owner LOGIN PASSWORD 'gestaonf_boot_owner' NOSUPERUSER; EXCEPTION WHEN duplicate_object THEN NULL; END $do$`,
  `DO $do$ BEGIN CREATE ROLE gestaonf_boot_member LOGIN PASSWORD 'gestaonf_boot_member' NOSUPERUSER IN ROLE gestaonf_boot_owner; EXCEPTION WHEN duplicate_object THEN NULL; END $do$`,
  `DO $do$ BEGIN CREATE ROLE gestaonf_boot_bypass LOGIN PASSWORD 'gestaonf_boot_bypass' NOSUPERUSER BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $do$`,
];
let env: Awaited<ReturnType<typeof createTestDatabase>>;
const opened: Sql[] = [];
const connectAs = (role: string) => {
  const url = new URL(env.url); url.username = role; url.password = role;
  const client = postgres(url.toString(), { max: 1, onnotice: () => {} }); opened.push(client); return client;
};

beforeAll(async () => {
  env = await createTestDatabase('rls_boot');
  await env.migrate();
  for (const statement of EXTRA_ROLES) await env.client.unsafe(statement);
  await env.client.unsafe('CREATE TABLE boot_owned (id int)');
  await env.client.unsafe('ALTER TABLE boot_owned OWNER TO gestaonf_boot_owner');
});
afterAll(async () => { await Promise.all(opened.map((client) => client.end())); await env?.drop(); });

describe('regra pura', () => {
  const ok = { role: 'gestaonf_app', superuser: false, bypass_rls: false, owns_tables: false };
  it('ordena as falhas e aceita o papel certo', () => {
    expect(bootCheckFailure(undefined, 'gestaonf_app')).toBe('role_not_found');
    expect(bootCheckFailure({ ...ok, role: 'x' }, 'gestaonf_app')).toBe('unexpected_role');
    expect(bootCheckFailure({ ...ok, superuser: true }, 'gestaonf_app')).toBe('superuser');
    expect(bootCheckFailure({ ...ok, bypass_rls: true }, 'gestaonf_app')).toBe('bypass_rls');
    expect(bootCheckFailure({ ...ok, owns_tables: true }, 'gestaonf_app')).toBe('owns_tables');
    expect(bootCheckFailure(ok, 'gestaonf_app')).toBeNull();
  });
});

describe('F5: papéis recusados e aceitos', () => {
  it('recusa superusuário, dono, membro do dono, BYPASSRLS e papel trocado', async () => {
    const adminRole = decodeURIComponent(new URL(env.url).username);
    await expect(assertRuntimeRole(env.client, adminRole, 'app')).rejects.toThrow('superuser');
    await expect(assertRuntimeRole(connectAs('gestaonf_boot_owner'), 'gestaonf_boot_owner', 'app')).rejects.toThrow('owns_tables');
    await expect(assertRuntimeRole(connectAs('gestaonf_boot_member'), 'gestaonf_boot_member', 'app')).rejects.toThrow('owns_tables');
    await expect(assertRuntimeRole(connectAs('gestaonf_boot_bypass'), 'gestaonf_boot_bypass', 'app')).rejects.toThrow('bypass_rls');
    await expect(assertRuntimeRole(env.appClient, 'gestaonf_system', 'system')).rejects.toThrow('unexpected_role');
  });
  it('aceita gestaonf_app e gestaonf_system', async () => {
    await expect(assertRuntimeRole(env.appClient, 'gestaonf_app', 'app')).resolves.toBeUndefined();
    await expect(assertRuntimeRole(env.systemClient, 'gestaonf_system', 'system')).resolves.toBeUndefined();
  });
});
```

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/boot-check.test.ts`. Esperado: FAIL, módulo inexistente.

- [ ] **Passo 3: implementação**

```ts
// backend/src/database/database-boot-check.ts
import { Logger } from '@nestjs/common';
import type { Sql } from 'postgres';

export type RuntimeRoleRow = { role: string; superuser: boolean; bypass_rls: boolean; owns_tables: boolean };
export type BootCheckFailure = 'role_not_found' | 'unexpected_role' | 'superuser' | 'bypass_rls' | 'owns_tables';

export function bootCheckFailure(row: RuntimeRoleRow | undefined, expectedRole: string): BootCheckFailure | null {
  if (!row) return 'role_not_found';
  if (row.role !== expectedRole) return 'unexpected_role';
  if (row.superuser) return 'superuser';
  if (row.bypass_rls) return 'bypass_rls';
  if (row.owns_tables) return 'owns_tables';
  return null;
}

// Pertencer ao papel dono equivale a ser dono para o RLS: daí pg_has_role(..., 'MEMBER').
const ROLE_SQL = `select current_user::text as role, r.rolsuper as superuser, r.rolbypassrls as bypass_rls,
  exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and pg_has_role(current_user, c.relowner, 'MEMBER')) as owns_tables
  from pg_roles r where r.rolname = current_user`;

const logger = new Logger('DatabaseBootCheck');

/** I1: o processo não sobe com um papel que ignore o RLS (Spec mestra 3.1). */
export async function assertRuntimeRole(client: Sql, expectedRole: string, pool: 'app' | 'system') {
  const [row] = await client.unsafe<RuntimeRoleRow[]>(ROLE_SQL);
  const failure = bootCheckFailure(row, expectedRole);
  if (!failure) return;
  logger.error({ event: 'rls_boot_check_failed', pool, role: row?.role ?? null, reason: failure });
  throw new Error(`Papel de banco inválido no pool ${pool}: ${failure}`);
}
```

- [ ] **Passo 4:** rode o teste. Esperado: PASS (3 testes).

### Tarefa 11: os dois pools (R11, R19)

**Arquivos:**
- Criar: `backend/src/database/system-database.service.ts`.
- Modificar: `backend/src/database/database.module.ts` (arquivo inteiro), `backend/src/main.ts:21`, `backend/src/worker-main.ts:12`.

- [ ] **Passo 1: pool `system`**

```ts
// backend/src/database/system-database.service.ts
import { Inject, Injectable, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import * as schema from '@gestaonf/database/schema';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';
import { z } from 'zod';
import { assertRuntimeRole } from './database-boot-check.js';

export const SYSTEM_SQL_CLIENT = Symbol('SYSTEM_SQL_CLIENT');
export const SYSTEM_ROLE = 'gestaonf_system';
const createDb = (client: Sql) => drizzle(client, { schema });
const poolMax = () => z.coerce.number().int().min(1).max(20).parse(process.env.SYSTEM_DATABASE_POOL_MAX || '3');

/**
 * Pool do papel gestaonf_system: varreduras, reservas e integrações técnicas (Spec mestra 3.3).
 * Uso restrito à allowlist de tests/rls/system-pool-allowlist.test.ts; o processamento de negócio depois do claim roda no pool app.
 */
@Injectable()
export class SystemDatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly client: Sql;
  private readonly ownsClient: boolean;
  readonly db: ReturnType<typeof createDb>;

  constructor(@Optional() @Inject(SYSTEM_SQL_CLIENT) client?: Sql) {
    this.ownsClient = !client;
    this.client = client ?? postgres(process.env.SYSTEM_DATABASE_URL ?? '', { max: poolMax() });
    this.db = createDb(this.client);
  }
  async onModuleInit() { await assertRuntimeRole(this.client, SYSTEM_ROLE, 'system'); }
  async onModuleDestroy() { if (this.ownsClient) await this.client.end(); }
}
```

- [ ] **Passo 2: pool `app`** (`backend/src/database/database.module.ts` inteiro)

```ts
import { Global, Inject, Injectable, Module, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import * as schema from '@gestaonf/database/schema';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';
import { contextualClient } from './contextual-client.js';
import { assertRuntimeRole } from './database-boot-check.js';
import { SystemDatabaseService } from './system-database.service.js';

export const APP_SQL_CLIENT = Symbol('APP_SQL_CLIENT');
export const APP_ROLE = 'gestaonf_app';
const createDb = (client: Sql) => drizzle(client, { schema });

/** Pool do papel gestaonf_app. Com contexto ativo, cada transação e cada consulta avulsa aplicam o contexto (Spec 00, R11). */
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly client: Sql;
  private readonly ownsClient: boolean;
  readonly db: ReturnType<typeof createDb>;

  constructor(@Optional() @Inject(APP_SQL_CLIENT) client?: Sql) {
    this.ownsClient = !client;
    this.client = client ?? postgres(process.env.DATABASE_URL ?? '', { max: 10 });
    this.db = createDb(contextualClient(this.client));
  }
  async onModuleInit() { await assertRuntimeRole(this.client, APP_ROLE, 'app'); }
  async onModuleDestroy() { if (this.ownsClient) await this.client.end(); }
}

@Global()
@Module({ providers: [DatabaseService, SystemDatabaseService], exports: [DatabaseService, SystemDatabaseService] })
export class DatabaseModule {}
```

- [ ] **Passo 3:** em `backend/src/main.ts` e `backend/src/worker-main.ts`, logo depois da checagem de `DATABASE_URL`:

```ts
  if (!process.env.SYSTEM_DATABASE_URL) throw new Error('SYSTEM_DATABASE_URL não configurada');
```

- [ ] **Passo 4:** `npm run backend:typecheck`. Esperado: sem erros. O tipo de `db` é o mesmo de antes, porque `createDb` repete a chamada antiga.

### Tarefa 12: interceptor HTTP, harness e kit de contexto (R14, R15, R22 a R24, T-F4)

**Arquivos:**
- Criar: `backend/src/database/tenant-context.interceptor.ts`, `backend/tests/rls/context-kit.ts`, `backend/tests/rls/rls-harness.test.ts`.
- Modificar: `backend/src/app.module.ts:34`, `backend/package.json` (rxjs), `backend/tests/helpers/crm-test-env.ts`.

> **Delta de 09/12/2026 (lacuna de Planejamento na triagem da E4; decisão do Arquiteto): observar o SQL do papel app.** Com contexto, as consultas vão por `begin`/`tx.unsafe` e não passam pelo `unsafe` do cliente raiz, então espiar `client.unsafe` deixa de ver o SQL. O jeito único de observar o SQL do papel app passa a ser o `debug` do postgres.js no `appClient` do harness, exposto por `recordAppQueries(db)`. Interceptar `tx.unsafe` no `begin` foi descartado, porque acoplaria o teste aos detalhes internos do `contextualClient`.
> - **Passo 5 (harness), acrescentar ao fim:** em `crm-test-env.ts`, o tipo passa a `type RoleClients = { appClient: Sql; systemClient: Sql; appListeners: Set<(entry: RecordedQuery) => void> };`. Em `createTestDatabase`, a criação do `appClient` passa a:
>   ```ts
>     const appListeners = new Set<(entry: RecordedQuery) => void>();
>     // Papéis de runtime: conexão sob demanda e poucas por banco, para caber em max_connections com a suíte em paralelo.
>     // `debug` vê toda consulta da conexão, inclusive as que o cliente com contexto manda dentro de `begin` (recordAppQueries).
>     const appClient = postgres(roleUrl(base, 'DATABASE_URL', name), { max: 5, onnotice: () => {}, debug: (_connection, query, parameters) => {
>       for (const listener of appListeners) listener({ query, parameters: [...parameters] });
>     } });
>   ```
>   e `roleClients.set(db, { appClient, systemClient, appListeners });`. Novo export, perto de `roleClientsOf`:
>   ```ts
>   export type RecordedQuery = { query: string; parameters: unknown[] };
>   const WRAPPER_SQL = /^\s*(set local app\.|begin\b|commit\b|rollback\b)/i;
>
>   /**
>    * Grava o SQL que o papel app manda ao banco até `stop()`, sem BEGIN/COMMIT nem o SET LOCAL do contexto.
>    * Use no lugar de espiar `client.unsafe`: com contexto, as consultas vão por `begin`/`tx.unsafe` e não passam pelo cliente raiz.
>    */
>   export function recordAppQueries(db: TestDb) {
>     const queries: RecordedQuery[] = [];
>     const listener = (entry: RecordedQuery) => { if (!WRAPPER_SQL.test(entry.query)) queries.push(entry); };
>     const { appListeners } = roleClientsOf(db);
>     appListeners.add(listener);
>     return { queries, stop: () => { appListeners.delete(listener); } };
>   }
>   ```
> - **Passo 2 (`rls-harness.test.ts`), acrescentar no `describe('F4 ...')`:**
>   ```ts
>     it('recordAppQueries vê o SQL do papel app também com contexto', async () => {
>       const recorder = recordAppQueries(env.db);
>       try {
>         await runWithContext({ kind: 'job', userId: null, companyIds: [COMPANY] }, () => app.get(DatabaseService).db.execute(sql`select 42 as probe_recorder`));
>       } finally { recorder.stop(); }
>       expect(recorder.queries.map((entry) => entry.query)).toEqual(['select 42 as probe_recorder']);
>     });
>   ```
>   Imports: `recordAppQueries` (de `../helpers/crm-test-env.js`) e `runWithContext` (de `../../src/database/tenant-context.js`, junto com `currentContext`).
> - **Passo 7:** "PASS (5 testes)", contando também o teste do escopo `all` abaixo.
> - **Passo 2, escopo `all` com mais de 50 (delta de 09/12, achado Importante da E4):** depois de `FakeCompanyGuard`:
>   ```ts
>   const MANY = Array.from({ length: 51 }, () => randomUUID()).sort();
>   @Injectable() class FakeScopeGuard implements CanActivate {
>     canActivate(context: ExecutionContext) { Object.assign(context.switchToHttp().getRequest(), { userId: USER, companyIds: MANY }); return true; }
>   }
>   ```
>   No `ProbeController`: `@Get('scope') @UseGuards(FakeScopeGuard) scope() { return { companies: currentContext()?.companyIds.length ?? null }; }`. No `ProbeModule`: `providers: [FakeCompanyGuard, FakeScopeGuard]`. No `describe('contexto HTTP ...')`:
>   ```ts
>     it('escopo "all" com mais de 50 empresas: 200 e contexto com todas (50 é limite só do companyIds= do cliente)', async () => {
>       const res = await app.inject({ method: 'GET', url: '/probe/scope' });
>       expect(res.statusCode).toBe(200);
>       expect(res.json()).toEqual({ companies: 51 });
>     });
>   ```
> - Busca do Arquiteto: o único spy que observa SQL é `crm-form-listing.test.ts:86`. `signup.test.ts:385` (spy de `db.transaction`) e `rls/contextual-client.test.ts:134` (C3) continuam válidos.

- [ ] **Passo 1: declarar o rxjs** (peer obrigatório do Nest, já instalado). `npm install rxjs@7.8.2 --save-exact -w backend`. Esperado: `"rxjs": "7.8.2"` em `backend/package.json` e só a referência do workspace mudando no `package-lock.json`.

- [ ] **Passo 2: teste que falha**

```ts
// backend/tests/rls/rls-harness.test.ts
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Controller, Get, Injectable, Module, UseGuards, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../../src/database/database.module.js';
import { SystemDatabaseService } from '../../src/database/system-database.service.js';
import { contextFromRequest } from '../../src/database/tenant-context.interceptor.js';
import { currentContext } from '../../src/database/tenant-context.js';
import { createHttpApp, createTestDatabase } from '../helpers/crm-test-env.js';

const USER = randomUUID(), COMPANY = randomUUID();
@Injectable() class FakeCompanyGuard implements CanActivate {
  canActivate(context: ExecutionContext) { Object.assign(context.switchToHttp().getRequest(), { userId: USER, companyId: COMPANY }); return true; }
}
@Controller('probe') class ProbeController {
  @Get() @UseGuards(FakeCompanyGuard) async withUser() { await new Promise((resolve) => setTimeout(resolve, 5)); return { context: currentContext() ?? null }; }
  @Get('anon') anon() { return { context: currentContext() ?? null }; }
  // Retorno preguiçoso (thenable): o `then` precisa rodar dentro do contexto. Se este caso falhar, é defeito de caminho de produção e volta ao Arquiteto.
  @Get('lazy') @UseGuards(FakeCompanyGuard) lazy() { return { then: (resolve: (value: unknown) => void) => resolve({ context: currentContext() ?? null }) }; }
}
@Module({ controllers: [ProbeController], providers: [FakeCompanyGuard] }) class ProbeModule {}

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
beforeAll(async () => { env = await createTestDatabase('rls_harness'); await env.migrate(); app = await createHttpApp(env.db, ProbeModule); });
afterAll(async () => { await app?.close(); await env?.drop(); });

describe('contexto HTTP (R14, R15)', () => {
  it('deriva dos campos dos guards', () => {
    const a = randomUUID(), b = randomUUID();
    expect(contextFromRequest({ userId: USER, companyIds: [a, b], companyId: a })).toEqual({ kind: 'user', userId: USER, companyIds: [a, b] });
    expect(contextFromRequest({ userId: USER, companyId: a })).toEqual({ kind: 'user', userId: USER, companyIds: [a] });
    expect(contextFromRequest({ userId: USER })).toEqual({ kind: 'user', userId: USER, companyIds: [] });
    expect(contextFromRequest({})).toBeNull();
  });
  it('o handler roda com o contexto, também depois de await; rota sem usuário fica sem contexto', async () => {
    expect((await app.inject({ method: 'GET', url: '/probe' })).json()).toEqual({ context: { kind: 'user', userId: USER, companyIds: [COMPANY] } });
    expect((await app.inject({ method: 'GET', url: '/probe/anon' })).json()).toEqual({ context: null });
    expect((await app.inject({ method: 'GET', url: '/probe/lazy' })).json()).toEqual({ context: { kind: 'user', userId: USER, companyIds: [COMPANY] } });
  });
});

describe('F4: harness com os papéis de runtime', () => {
  it('DatabaseService é gestaonf_app e SystemDatabaseService é gestaonf_system', async () => {
    const [app_] = await app.get(DatabaseService).db.execute<{ role: string }>(sql`select current_user as role`);
    const [system] = await app.get(SystemDatabaseService).db.execute<{ role: string }>(sql`select current_user as role`);
    expect([app_.role, system.role]).toEqual(['gestaonf_app', 'gestaonf_system']);
  });
});
```

- [ ] **Passo 3:** `npm run test -w @gestaonf/api -- tests/rls/rls-harness.test.ts`. Esperado: FAIL, módulo do interceptor inexistente.

- [ ] **Passo 4: interceptor e módulo**

```ts
// backend/src/database/tenant-context.interceptor.ts
import { Global, Injectable, Module, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { Observable } from 'rxjs';
import type { RequestContext } from '../auth/access.guard.js';
import { runWithContext, type TenantContext } from './tenant-context.js';

/** As empresas vêm só dos campos que os guards preencheram a partir do resolveMemberships (I5). Sem usuário, sem contexto. */
export function contextFromRequest(request: Pick<RequestContext, 'userId' | 'companyId' | 'companyIds'>): TenantContext | null {
  if (!request.userId) return null;
  return { kind: 'user', userId: request.userId, companyIds: request.companyIds ?? (request.companyId ? [request.companyId] : []) };
}

/** Roda depois dos guards e envolve o handler, inclusive o trabalho assíncrono que ele dispara (Spec 00, R14). */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const tenant = contextFromRequest(context.switchToHttp().getRequest<RequestContext>());
    if (!tenant) return next.handle();
    return new Observable((subscriber) => runWithContext(tenant, () => next.handle().subscribe(subscriber)));
  }
}

@Global()
@Module({ providers: [{ provide: APP_INTERCEPTOR, useClass: TenantContextInterceptor }] })
export class TenantContextModule {}
```

Em `backend/src/app.module.ts:34`, importe `TenantContextModule` de `./database/tenant-context.interceptor.js` e use `imports: [DatabaseModule, TenantContextModule, ...featureModules]`.

- [ ] **Passo 5: harness com os serviços reais.** Em `backend/tests/helpers/crm-test-env.ts`:

```ts
import { APP_SQL_CLIENT, DatabaseService } from '../../src/database/database.module.js';
import { SYSTEM_SQL_CLIENT, SystemDatabaseService } from '../../src/database/system-database.service.js';
import { TenantContextModule } from '../../src/database/tenant-context.interceptor.js';

/** `asAdmin` só para testes de migration parados numa versão anterior à 0081 (o papel app ainda não tem grants). */
export type HarnessOptions = { asAdmin?: boolean };

/** DatabaseService real como gestaonf_app, para testes que constroem serviços sem Nest. */
export function appDatabaseOf(db: TestDb): DatabaseService {
  return new DatabaseService(roleClientsOf(db).appClient);
}

function databaseModule(db: TestDb, options: HarnessOptions = {}): DynamicModule {
  @Global()
  @Module({})
  class TestDatabaseModule {}

  const exports = [DatabaseService, SystemDatabaseService];
  if (options.asAdmin) {
    return { module: TestDatabaseModule, global: true, exports,
      providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }, { provide: SystemDatabaseService, useFactory: () => ({ db }) }] };
  }
  const { appClient, systemClient } = roleClientsOf(db);
  return { module: TestDatabaseModule, global: true, exports,
    providers: [{ provide: APP_SQL_CLIENT, useValue: appClient }, { provide: SYSTEM_SQL_CLIENT, useValue: systemClient }, DatabaseService, SystemDatabaseService] };
}
```

Troque `createContext` e `createHttpApp` para aceitar `options: HarnessOptions = {}` como **último** parâmetro e importar `[databaseModule(db, options), TenantContextModule, feature]`. O `import { DatabaseService }` antigo do topo é substituído pelo novo.

- [ ] **Passo 6: kit de contexto**

```ts
// backend/tests/rls/context-kit.ts
import { runWithContext, type TenantContext } from '../../src/database/tenant-context.js';

export const companyContext = (companyId: string, userId: string | null = null): TenantContext =>
  ({ kind: userId ? 'user' : 'job', userId, companyIds: [companyId] });

export const asCompany = <T>(companyId: string, userId: string | null, fn: () => PromiseLike<T>): Promise<T> => runWithContext(companyContext(companyId, userId), fn);
export const asUser = <T>(userId: string, fn: () => PromiseLike<T>): Promise<T> => runWithContext({ kind: 'user', userId, companyIds: [] }, fn);

/** Proxy de teste: cada método do serviço roda com o contexto dado (evita envolver chamada por chamada). */
export function withContext<T extends object>(target: T, context: TenantContext): T {
  return new Proxy(target, {
    get(object, key, receiver) {
      const value = Reflect.get(object, key, receiver);
      return typeof value === 'function' ? (...args: unknown[]) => runWithContext(context, () => value.apply(object, args)) : value;
    },
  });
}
```

- [ ] **Passo 7:** rode o teste da Tarefa 12. Esperado: PASS (3 testes).

### Tarefa 13: scripts no `system`, F2, F3 e T-E6 (R13, R18, R20)

**Arquivos:**
- Modificar: `backend/scripts/users-preflight.ts:5`, `backend/scripts/whatsapp-cutover.ts:19-20,39,64-65`.
- Criar: `backend/tests/rls/source-rules.test.ts`.

- [ ] **Passo 1: teste que falha**

```ts
// backend/tests/rls/source-rules.test.ts
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../helpers/crm-test-env.js';

const BACKEND = fileURLToPath(new URL('../../', import.meta.url));
const sources = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? sources(path) : path.endsWith('.ts') ? [relative(BACKEND, path).replaceAll('\\', '/')] : [];
});
const ALL = [...sources(join(BACKEND, 'src')), ...sources(join(BACKEND, 'scripts'))];
const read = (file: string) => readFileSync(join(BACKEND, file), 'utf8');

/** F2: quem pode falar com o pool system (Spec mestra 3.3). Toda inclusão exige motivo na Spec do domínio. */
const SYSTEM_ALLOWLIST = new Set([
  'src/database/system-database.service.ts', // definição do pool
  'src/database/database.module.ts',         // registro no módulo
  'src/main.ts', 'src/worker-main.ts',        // só exigem a variável no boot
  'scripts/db-bootstrap-roles.ts',            // lê nome e senha do papel
  'scripts/users-preflight.ts', 'scripts/whatsapp-cutover.ts', // scripts de operador (R18)
]);

describe('F2: uso do pool system', () => {
  it('só nos arquivos da allowlist', () => {
    const offenders = ALL.filter((file) => /SystemDatabaseService|SYSTEM_DATABASE_URL|SYSTEM_SQL_CLIENT/.test(read(file)) && !SYSTEM_ALLOWLIST.has(file));
    expect(offenders).toEqual([]);
  });
});

describe('F3: sem SET de sessão', () => {
  it('contexto só por SET LOCAL em tenant-context.ts; nada de set_config, SET SESSION, SET app., RESET ALL ou RESET app.', () => {
    expect(ALL.filter((file) => /set_config\s*\(/i.test(read(file)))).toEqual([]);
    expect(ALL.filter((file) => /\bSET\s+LOCAL\s+app\./i.test(read(file)) && file !== 'src/database/tenant-context.ts')).toEqual([]);
    expect(ALL.filter((file) => /\bSET\s+(SESSION\b|app\.)|\bRESET\s+(ALL\b|app\.)/i.test(read(file)))).toEqual([]);
  });
});

describe('T-E6: scripts de operador no papel system', () => {
  let env: Awaited<ReturnType<typeof createTestDatabase>>;
  beforeAll(async () => { env = await createTestDatabase('rls_scripts'); await env.migrate(); });
  afterAll(async () => { await env?.drop(); });

  it('não leem DATABASE_URL nem MIGRATION_DATABASE_URL', () => {
    for (const file of ['scripts/users-preflight.ts', 'scripts/whatsapp-cutover.ts']) {
      expect(read(file)).toContain('SYSTEM_DATABASE_URL');
      expect(read(file)).not.toMatch(/(?<![A-Z_])DATABASE_URL/);
      expect(read(file)).not.toContain('MIGRATION_DATABASE_URL');
    }
  });
  it('users-preflight roda como gestaonf_system', () => {
    const result = spawnSync('npx', ['tsx', 'scripts/users-preflight.ts'], {
      cwd: BACKEND, encoding: 'utf8', shell: process.platform === 'win32', env: { ...process.env, SYSTEM_DATABASE_URL: env.systemUrl },
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Empresas verificadas: 0');
  }, 60_000);
});
```

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/source-rules.test.ts`. Esperado: FAIL só em T-E6 (os scripts ainda leem `DATABASE_URL`).

- [ ] **Passo 3: `users-preflight.ts`.** Troque a linha 5 por:

```ts
const url = process.env.SYSTEM_DATABASE_URL;
if (!url) throw new Error('SYSTEM_DATABASE_URL não definida (papel gestaonf_system)');
const client = postgres(url,{max:1,onnotice:()=>{}});
```

- [ ] **Passo 4: `whatsapp-cutover.ts`.** Nas linhas 19-20, 39, 64 e 65, troque `DATABASE_URL` por `SYSTEM_DATABASE_URL` (comentário, mensagens e `process.env.SYSTEM_DATABASE_URL?.trim()`). A regra de alvo explícito no ambiente do operador continua a mesma.

- [ ] **Passo 5:** rode o teste. Esperado: PASS (5 testes).

### Checkpoint E4 (triagem da suíte com o harness como `gestaonf_app`)

- [x] `npm run backend:test`. Falhas esperadas, cada uma com uma única correção permitida (09/12: 1337 passed / 57 skipped / 0 falhas; usadas `{ asAdmin: true }` em `crm-forms-schema.test.ts` e `recordAppQueries` em `crm-form-listing.test.ts`):

| Sintoma | Causa | Correção |
|---|---|---|
| `permission denied` num teste que para antes da 0081 (`migrate(n)`) | o papel app ainda não tem grants | passe `{ asAdmin: true }` ao `createContext` ou ao `createHttpApp` daquele teste |
| `permission denied` ou erro de dono num teste que usa `app.get(DatabaseService).db` para DDL, `TRUNCATE`, `ALTER` ou leitura de catálogo | operação de administrador feita pelo pool app | faça essa operação pelo `env.db` (administrador) |
| `too many clients` | pico de conexões | baixe `max` do `appClient` para 3 em `crm-test-env.ts` e reporte |
| Asserção sobre o SQL enviado falha num teste que espia `unsafe` ou `begin` de um cliente postgres.js | o HTTP e os serviços usam o pool app; com contexto, as consultas vão por `begin`/`tx.unsafe`, fora do cliente raiz | troque o spy por `const recorder = recordAppQueries(env.db)`, leia `recorder.queries.map(({ query }) => query)` e chame `recorder.stop()` no `finally`; a asserção sobre o conteúdo do SQL não muda (09/12: `crm-form-listing.test.ts`, l.86, 93 e 97, mais o import) |

Qualquer outra falha **não é corrigida no teste**: reporte ao Arquiteto com a saída, porque pode ser um caminho de produção que depende do papel dono.

- [x] `npm run backend:typecheck` verde.
- [ ] `npm run backend:dev`: API e worker sobem sem `rls_boot_check_failed`. Para provar a recusa, troque temporariamente `DATABASE_URL` no `.env` pela URL do dono, confira que a API não sobe com `reason: 'superuser'` e desfaça a troca. *(09/12: pendente com o Pedro, porque os agentes não sobem servidores nem trocam o `.env`. `assertRuntimeRole` contra as URLs reais do `.env` aceitou app e system e recusou o dono conectado como app.)*
- [x] Revisor: R7, R10 a R15, R18 a R20 e R24; e que nenhuma correção de teste escondeu dependência de papel dono. (✅ na 2ª rodada, 09/12. A 1ª rodada trouxe 1 Importante de Planejamento, `companies=all` com mais de 50 empresas dando 500, resolvido com teto técnico de 1000; a lacuna do spy de SQL foi resolvida com `recordAppQueries`. Fica 1 Menor aberto: `tenant-context.test.ts:28` não confere o motivo da recusa com 1001 empresas.)

---

# Etapa E5: Nero, piloto e provas de isolamento

A partir daqui o RLS passa a valer em `customers`, `services` e `service_municipal_tax_codes`. Antes da 0082 (Tarefa 15), todo caminho que toca essas tabelas precisa ter contexto: HTTP já tem (E4), o Nero ganha nas Tarefas 14 e 16. A ordem é: contexto do Nero, migration, ações, triagem e provas.

### Tarefa 14: leituras do Nero sob contexto (R16)

**Arquivos:**
- Modificar: `backend/src/assistant/execution-context.ts`, `backend/src/assistant/tools/registry.ts:10-14`.
- Criar: `backend/tests/rls/nero-tool-context.test.ts`.

- [ ] **Passo 1: teste que falha**

```ts
// backend/tests/rls/nero-tool-context.test.ts
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { tenantContextOf, type ExecutionContext } from '../../src/assistant/execution-context.js';
import { ToolRegistry } from '../../src/assistant/tools/registry.js';
import type { ReadTool } from '../../src/assistant/tools/types.js';
import { currentContext } from '../../src/database/tenant-context.js';

const ctx = { userId: randomUUID(), companyId: randomUUID() } as ExecutionContext;
// Sonda: devolve o contexto visto depois de um await (cast só de teste; o tipo real exige mais campos).
const probe = { kind: 'READ', name: 'sonda_contexto', description: 'teste', parameters: {}, permission: 'customers.access',
  run: async () => { await Promise.resolve(); return { output: { context: currentContext() ?? null } }; } } as unknown as ReadTool;

describe('R16: ferramentas de leitura do Nero', () => {
  it('tenantContextOf monta o contexto de usuário com a empresa da execução', () => {
    expect(tenantContextOf(ctx)).toEqual({ kind: 'user', userId: ctx.userId, companyIds: [ctx.companyId] });
  });
  it('toda leitura registrada roda sob o contexto, por qualquer caminho de acesso', async () => {
    const registry = new ToolRegistry().registerRead(probe);
    const [tool] = registry.all() as ReadTool[];
    const result = (await tool.run(ctx, {} as never)) as unknown as { output: { context: unknown } };
    expect(result.output.context).toEqual(tenantContextOf(ctx));
    expect(currentContext()).toBeUndefined();
  });
});
```

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/nero-tool-context.test.ts`. Esperado: FAIL, `tenantContextOf` não exportado.

- [ ] **Passo 3: `tenantContextOf`.** Em `execution-context.ts`, acrescente o import `import type { TenantContext } from '../database/tenant-context.js';` e, depois do tipo `ExecutionContext`:

```ts
/** Contexto de banco de uma execução do Nero: o usuário que fala e a empresa escolhida (Spec RLS 00, R16 e R17). */
export function tenantContextOf(ctx: Pick<ExecutionContext, 'userId' | 'companyId'>): TenantContext {
  return { kind: 'user', userId: ctx.userId, companyIds: [ctx.companyId] };
}
```

- [ ] **Passo 4: registro.** Em `registry.ts`, acrescente os imports `import { runWithContext } from '../../database/tenant-context.js';` e `import { tenantContextOf } from '../execution-context.js';` (o import de tipo atual de `ExecutionContext` passa a ser import normal junto com `tenantContextOf`). Troque `this.reads.set(tool.name, tool);` por:

```ts
    // R16: a leitura roda sob o contexto da execução por qualquer caminho (orquestrador, testes, "TODAS" empresa por empresa).
    this.reads.set(tool.name, { ...tool, run: (ctx, args) => runWithContext(tenantContextOf(ctx), () => tool.run(ctx, args)) });
```

`registerWrite` não muda: as operações de escrita só rodam dentro de `propose` e `confirm`, que ganham contexto na Tarefa 16.

- [ ] **Passo 5:** rode o teste. Esperado: PASS (2 testes). Depois, `npm run test -w @gestaonf/api -- tests/nero` (todos os testes do Nero). Esperado: verde, porque nenhuma tabela tem RLS ainda. Se algum teste comparar a identidade do objeto da ferramenta (`toBe(tool)`), troque a comparação para o nome e reporte.

### Tarefa 15: migration 0082 e policies do piloto (R27, T-F1)

**Arquivos:**
- Criar: `backend/database/drizzle/0082_rls_pilot.sql` (via drizzle-kit), `backend/tests/rls/pilot-seed.ts`, `backend/tests/rls/policy-kit.ts`, `backend/tests/rls/rls-pilot-policies.test.ts`.
- Modificar: `backend/tests/rls/catalog.ts` (`PROTECTED`), `backend/tests/rls/rls-catalog.test.ts` (lista de protegidas).

- [ ] **Passo 1: semente do piloto**

```ts
// backend/tests/rls/pilot-seed.ts
import * as s from '@gestaonf/database/schema';
import { seedCompany, type TestDb } from '../helpers/crm-test-env.js';

export type PilotCompany = Awaited<ReturnType<typeof seedCompany>> & { customerId: string; serviceId: string };

/** Uma linha em cada tabela do piloto, na empresa dada. Usa o administrador (sem RLS). */
async function seedPilotCompany(db: TestDb, tradeName: string): Promise<PilotCompany> {
  const company = await seedCompany(db, tradeName);
  const [customer] = await db.insert(s.customers).values({ companyId: company.companyId, kind: 'PJ', taxId: '11222333000181', name: `Cliente ${tradeName}` }).returning();
  const [service] = await db.insert(s.services).values({ companyId: company.companyId, name: `Serviço ${tradeName}` }).returning();
  await db.insert(s.serviceMunicipalTaxCodes).values({ companyId: company.companyId, serviceId: service.id, municipalityIbgeCode: '3550308', municipalTaxCode: '101' });
  return { ...company, customerId: customer.id, serviceId: service.id };
}

/** Segunda empresa da conta de `company`, com o mesmo titular, um cliente e um serviço: base dos overviews. */
export async function seedSiblingCompany(db: TestDb, company: PilotCompany, tradeName = 'Empresa A2') {
  const [sibling] = await db.insert(s.companies).values({ accountId: company.accountId, tradeName }).returning();
  await db.insert(s.companyUsers).values({ companyId: sibling.id, userId: company.ownerId, role: 'OWNER' });
  await db.insert(s.customers).values({ companyId: sibling.id, name: `Cliente ${tradeName}` });
  await db.insert(s.services).values({ companyId: sibling.id, name: `Serviço ${tradeName}` });
  return sibling.id;
}

/** Duas empresas de contas diferentes, cada uma com uma linha em cada tabela do piloto. */
export async function seedPilot(db: TestDb) {
  return { a: await seedPilotCompany(db, 'Empresa A'), b: await seedPilotCompany(db, 'Empresa B') };
}
```

- [ ] **Passo 2: kit de policy** (Spec seção 8, kit parametrizado; reutilizado pelas Specs seguintes)

```ts
// backend/tests/rls/policy-kit.ts
import { expect } from 'vitest';
import type { Sql } from 'postgres';
import { contextualClient } from '../../src/database/contextual-client.js';
import { runWithContext } from '../../src/database/tenant-context.js';
import { roleClientsOf, type TestDb } from '../helpers/crm-test-env.js';
import { RLS_CATALOG } from './catalog.js';
import { companyContext } from './context-kit.js';
import { expectPgError } from './pg-error.js';

/** Tabelas protegidas por empresa no catálogo: a lista que o kit percorre. */
export const protectedCompanyTables = () => RLS_CATALOG.filter((entry) => entry.state === 'protegida' && entry.mode === 'company').map((entry) => entry.table);

/** Colunas que um INSERT aceita (exclui geradas e identity ALWAYS), para copiar uma linha trocando a empresa. */
async function insertableColumns(admin: Sql, table: string) {
  const rows = await admin<{ name: string }[]>`
    select column_name as name from information_schema.columns
    where table_schema = 'public' and table_name = ${table} and is_generated = 'NEVER' and coalesce(identity_generation, '') <> 'ALWAYS'
    order by ordinal_position`;
  return rows.map((row) => `"${row.name}"`).join(', ');
}

/**
 * Os cinco casos da Spec 00 para uma tabela por empresa. Pré-condição: A e B têm ao menos uma linha cada.
 * `table` vem sempre do catálogo (nunca de entrada externa), por isso entra no SQL como identificador citado.
 */
export async function assertCompanyIsolation(env: { db: TestDb; client: Sql }, table: string, a: string, b: string) {
  const { appClient, systemClient } = roleClientsOf(env.db);
  const app = contextualClient(appClient);
  const inA = <T>(fn: () => T) => runWithContext(companyContext(a), fn);
  const t = `public."${table}"`;

  // 1. Leitura sem filtro só devolve linhas de A.
  const [read] = await inA(() => app.unsafe(`select count(*)::int as total, count(*) filter (where company_id <> $1)::int as foreign_rows from ${t}`, [a]));
  expect(read).toEqual({ total: expect.any(Number), foreign_rows: 0 });
  expect(read.total).toBeGreaterThan(0);

  // 2. UPDATE e DELETE mirando B não afetam nada.
  expect(await inA(() => app.unsafe(`update ${t} set company_id = company_id where company_id = $1 returning 1`, [b]))).toHaveLength(0);
  expect(await inA(() => app.unsafe(`delete from ${t} where company_id = $1 returning 1`, [b]))).toHaveLength(0);

  // 3. Gravar uma linha em B (cópia de uma linha de A com a empresa trocada) viola o WITH CHECK.
  const columns = await insertableColumns(env.client, table);
  await expectPgError(inA(() => app.unsafe(
    `insert into ${t} (${columns}) select ${columns} from jsonb_populate_record(null::${t},
       (select to_jsonb(r) from ${t} r limit 1) || jsonb_build_object('company_id', $1::uuid, 'id', gen_random_uuid()))`, [b])), '42501');

  // 4. Sem contexto, a consulta falha em vez de devolver vazio.
  await expectPgError(app.unsafe(`select 1 from ${t} limit 1`), '42501', 'rls_context_missing');

  // 5. O papel system vê as duas empresas.
  const [system] = await systemClient.unsafe(`select count(distinct company_id)::int as companies from ${t} where company_id = any($1::uuid[])`, [[a, b]]);
  expect(system.companies).toBe(2);
}
```

- [ ] **Passo 3: teste que falha**

```ts
// backend/tests/rls/rls-pilot-policies.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../helpers/crm-test-env.js';
import { seedPilot } from './pilot-seed.js';
import { assertCompanyIsolation, protectedCompanyTables } from './policy-kit.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let pilot: Awaited<ReturnType<typeof seedPilot>>;
beforeAll(async () => { env = await createTestDatabase('rls_pilot'); await env.migrate(); pilot = await seedPilot(env.db); });
afterAll(async () => { await env?.drop(); });

describe('kit de isolamento por empresa', () => {
  it('cobre exatamente o piloto desta Spec', () => {
    expect(protectedCompanyTables().sort()).toEqual(['customers', 'service_municipal_tax_codes', 'services']);
  });
  it.each(['customers', 'services', 'service_municipal_tax_codes'])('%s: leitura, escrita, cópia, sem contexto e system', async (table) => {
    await assertCompanyIsolation(env, table, pilot.a.companyId, pilot.b.companyId);
  });
});
```

- [ ] **Passo 4:** rode o teste. Esperado: FAIL no primeiro caso (`protectedCompanyTables()` vazio) e nos `it.each` (o caso 1 encontra linhas de B).

- [ ] **Passo 5: catálogo.** Em `catalog.ts`, troque `PROTECTED` por:

```ts
const PROTECTED: Readonly<Record<string, RlsMode>> = {
  customers: 'company', services: 'company', service_municipal_tax_codes: 'company',
};
```

Em `rls-catalog.test.ts`, o segundo teste passa a esperar `['customers', 'service_municipal_tax_codes', 'services']`.

Ainda neste passo (delta de 09/12/2026, achado de Planejamento da E3): em `catalog.ts`, `export const PENDING_LIMIT = 89;`. Em `rls-catalog.test.ts`, acrescente:

```ts
  it('acusa protegida sem FORCE, _app fora da forma, policy extra e _app restritiva', async () => {
    expect(await problemsAfter((tx) => tx.unsafe('alter table customers no force row level security'))).toEqual(['protegida sem ENABLE/FORCE: customers']);
    expect(await problemsAfter((tx) => tx.unsafe('alter policy customers_app on customers using (company_id = any (public.app_company_ids()))'))).toEqual(['policy _app fora do padrão: customers']);
    expect(await problemsAfter((tx) => tx.unsafe('create policy customers_extra on customers for select to gestaonf_app using (true)'))).toEqual(['policies diferentes de _app e _system: customers']);
    expect(await problemsAfter(async (tx) => {
      await tx.unsafe('drop policy customers_app on customers');
      await tx.unsafe(`create policy customers_app on customers as restrictive for all to gestaonf_app
        using (company_id = any ((select public.app_company_ids())::uuid[])) with check (company_id = any ((select public.app_company_ids())::uuid[]))`);
    })).toEqual(['policy _app fora do padrão: customers']);
  });
```

- [ ] **Passo 6: migration.** Confira `ls backend/database/drizzle` (a última deve ser `0081_rls_foundation.sql`). Rode `npm run db:generate -w backend/database -- --custom --name=rls_pilot` e preencha `backend/database/drizzle/0082_rls_pilot.sql` com:

```sql
-- Spec RLS 00, R27: piloto. Reversão (Spec 00 seção 4 e 7.3, nível A): NO FORCE e DISABLE ROW LEVEL SECURITY nas três tabelas; as policies podem ficar.
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "customers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "customers_app" ON "customers" AS PERMISSIVE FOR ALL TO "gestaonf_app"
  USING ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[])) WITH CHECK ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "customers_system" ON "customers" AS PERMISSIVE FOR ALL TO "gestaonf_system" USING (true) WITH CHECK (true);--> statement-breakpoint
ALTER TABLE "services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "services" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "services_app" ON "services" AS PERMISSIVE FOR ALL TO "gestaonf_app"
  USING ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[])) WITH CHECK ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "services_system" ON "services" AS PERMISSIVE FOR ALL TO "gestaonf_system" USING (true) WITH CHECK (true);--> statement-breakpoint
ALTER TABLE "service_municipal_tax_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "service_municipal_tax_codes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "service_municipal_tax_codes_app" ON "service_municipal_tax_codes" AS PERMISSIVE FOR ALL TO "gestaonf_app"
  USING ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[])) WITH CHECK ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "service_municipal_tax_codes_system" ON "service_municipal_tax_codes" AS PERMISSIVE FOR ALL TO "gestaonf_system" USING (true) WITH CHECK (true);
```

- [ ] **Passo 7:** rode `rls-pilot-policies.test.ts` e `rls-catalog.test.ts`. Esperado: PASS (4 e 5 testes). Depois, `npm run db:check` e `npm run db:generate -w backend/database`: "No schema changes", nenhum arquivo novo (R28).
- [ ] **Passo 8:** `npm run test -w @gestaonf/api -- tests/rls`. Esperado: verde, inclusive `migrations-owner.test.ts` (F8), que agora aplica a 0082 com o dono não superusuário.

**Armadilha:** com FORCE, o próprio dono passa pela policy quando não é superusuário. Uma migration de dados futura que faça DML numa tabela protegida precisa definir o contexto na própria transação ou rodar pelo `system`; a 0082 só tem DDL.

### Tarefa 16: ações do Nero sob contexto (R17, T-E3)

**Arquivos:**
- Modificar: `backend/src/assistant/actions/action.service.ts:111` (`propose`) e `:269` (`confirm`).
- Criar: `backend/tests/rls/rls-nero-actions.test.ts`.

- [ ] **Passo 1: teste que falha**

```ts
// backend/tests/rls/rls-nero-actions.test.ts
import * as s from '@gestaonf/database/schema';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { tenantContextOf } from '../../src/assistant/execution-context.js';
import { DatabaseService } from '../../src/database/database.module.js';
import { runWithContext } from '../../src/database/tenant-context.js';
import { AUTH_TEST_SECRET } from '../helpers/auth-test-kit.js';
import { setupNeroCrm, type CrmFixture } from '../nero-crm-fixture.js';
import { expectPgError } from './pg-error.js';

let fx: CrmFixture;
beforeAll(async () => { vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET); fx = await setupNeroCrm('rls_nero_actions'); });
afterAll(async () => { await fx?.close(); vi.unstubAllEnvs(); });

describe('R17: propose e confirm sob o contexto da execução', () => {
  it('criar_cliente: o ensaio e a confirmação gravam na empresa da execução', async () => {
    const ctx = await fx.neroContext();
    const { actions } = fx.nero();
    const proposed = await actions.propose(ctx, [{ tool: 'criar_cliente', args: { name: 'Cliente RLS' } }]);
    if (!proposed.ok) throw new Error(`proposta recusada: ${JSON.stringify(proposed.cause)}`);
    expect(await actions.confirm(proposed.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const rows = await fx.db.select({ companyId: s.customers.companyId }).from(s.customers).where(eq(s.customers.name, 'Cliente RLS'));
    expect(rows).toEqual([{ companyId: fx.seed.companyId }]);
  });

  it('alterar_cliente com id de outra empresa: recusado e nada muda', async () => {
    const companyB = await fx.secondCompany();
    const [foreign] = await fx.db.insert(s.customers).values({ companyId: companyB, name: 'Cliente de B' }).returning();
    const ctx = await fx.neroContext();
    const result = await fx.nero().actions.propose(ctx, [{ tool: 'alterar_cliente', args: { id: foreign.id, alteracoes: { email: 'invasor@example.test' } } }]);
    expect(result.ok).toBe(false);
    const [after] = await fx.db.select({ email: s.customers.email }).from(s.customers).where(eq(s.customers.id, foreign.id));
    expect(after.email).toBeNull();
  });

  it('T-E3: sob o contexto da execução, o banco recusa gravar em outra empresa', async () => {
    const companyB = await fx.secondCompany('Terceira empresa');
    const ctx = await fx.neroContext();
    const db = fx.app.get(DatabaseService).db;
    // `.execute()` dentro do callback: a consulta precisa começar sob o contexto.
    await expectPgError(runWithContext(tenantContextOf(ctx), () => db.insert(s.customers).values({ companyId: companyB, name: 'Escrita cruzada' }).execute()), '42501');
  });
});
```

- [ ] **Passo 2:** rode o teste. Esperado: FAIL no primeiro caso, com `rls_context_missing` vindo do ensaio (o `propose` ainda não define contexto e `customers` já tem RLS).

- [ ] **Passo 3: implementação.** Em `action.service.ts`:
  - acrescente `import { runWithContext } from '../../database/tenant-context.js';` e inclua `tenantContextOf` no import de `../execution-context.js` (se o arquivo importa só o tipo, troque por import normal);
  - renomeie o método atual `propose` para `private async proposeInContext` (mesmo corpo) e o `confirm` atual para `private async confirmInContext` (mesmo corpo, que continua chamando `confirmInTransaction`);
  - acrescente os dois métodos públicos no lugar dos antigos, preservando os comentários de documentação:

```ts
  /** R17: o ensaio, a gravação da proposta e o `beforeConfirm` rodam sob o contexto da empresa da execução. */
  propose(ctx: ExecutionContext, operations: ProposedOperation[]): Promise<ProposeResult> {
    return runWithContext(tenantContextOf(ctx), () => this.proposeInContext(ctx, operations));
  }

  confirm(actionId: string, ctx: ExecutionContext): Promise<ConfirmResult> {
    return runWithContext(tenantContextOf(ctx), () => this.confirmInContext(actionId, ctx));
  }
```

O download de `beforeConfirm` continua fora de transação: o contexto só envolve as consultas avulsas dele em transações curtas com `SET LOCAL`, sem segurar conexão durante o I/O externo.

- [ ] **Passo 4:** rode o teste. Esperado: PASS (3 testes). Depois, `npm run test -w @gestaonf/api -- tests/nero`. Esperado: verde ou só falhas da triagem da Tarefa 17.

- [ ] **Passo 5: verificação estática do acompanhamento fiscal.** `git grep -n -E "customers|services|serviceMunicipalTaxCodes" -- backend/src/assistant/fiscal/nfse-followup.service.ts`. Esperado: nenhuma linha. O serviço roda fora de `propose`/`confirm` e não toca o piloto; fica sem mudança nesta Spec (Spec 08). A prova dinâmica fica na Tarefa 17, Passo 4a (o varredor roda como app sem contexto).

### Tarefa 17: triagem dos testes existentes (R23)

**Arquivos:**
- Modificar: `backend/tests/rls/context-kit.ts`, `backend/tests/nero-crm-fixture.ts`, `backend/tests/crm-status-automation.test.ts` e os testes apontados pela triagem.

- [ ] **Passo 1: contexto tardio no kit.** Em `context-kit.ts`, `withContext` passa a aceitar um contexto calculado na hora da chamada (útil quando a empresa é criada no `beforeEach`):

```ts
export function withContext<T extends object>(target: T, context: TenantContext | (() => TenantContext)): T {
  return new Proxy(target, {
    get(object, key, receiver) {
      const value = Reflect.get(object, key, receiver);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => runWithContext(typeof context === 'function' ? context() : context, () => value.apply(object, args));
    },
  });
}
```

- [ ] **Passo 2: fixture do Nero.** Em `nero-crm-fixture.ts`, importe `asCompany` de `./rls/context-kit.js` e acrescente, depois de `const member = ...`:

```ts
  /** Helpers de domínio rodam como o titular na empresa alvo, como faria a rota HTTP (Spec RLS 00, R23). */
  const inCompany = <T>(companyId: string | undefined, fn: () => PromiseLike<T>) => asCompany(companyId ?? seed.companyId, seed.ownerId, fn);
```

  Envolva o corpo de `lead`, `meeting`, `proposal`, `acceptedProposal`, `convertedProposal` e `form` com `inCompany(options.companyId, () => ...)` (em `convertedProposal`, `inCompany(undefined, ...)`). Exemplo:

```ts
  async function lead(name: string, options: { phone?: string; email?: string; companyId?: string; serviceId?: string } = {}) {
    return inCompany(options.companyId, () => leadCapture.create({ userId: seed.ownerId, companyId: options.companyId ?? seed.companyId },
      createLeadSchema.parse({ lead: { name, phone: options.phone, email: options.email }, interest: { primaryServiceId: options.serviceId ?? null } }), randomUUID()));
  }
```

  `submitForm` (rota pública) e as gravações diretas em `db` (administrador) não mudam. `nero().read` e `nero().propose` já passam pelo registro e pelo `ActionService`.

- [ ] **Passo 3: `crm-status-automation.test.ts` no harness.** Troque o banco próprio pelo harness, mantendo o `db` administrador para as gravações diretas:
  - remova os imports de `Global`, `Module`, `NestFactory`, `config`, `fileURLToPath`, `postgres`, `drizzle`, `readMigrationFiles` e `DatabaseService`, as variáveis `databaseName`, `admin` e `client`, e as classes `TestDatabaseModule` e `TestAppModule`;
  - acrescente `import { createContext, createTestDatabase, type TestDb } from './helpers/crm-test-env.js';` e `import { companyContext, withContext } from './rls/context-kit.js';`; declare `let env: Awaited<ReturnType<typeof createTestDatabase>>; let db: TestDb;`;
  - `beforeAll` passa a ser:

```ts
beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'crm-status-isolated-test-secret-with-32-characters');
  env = await createTestDatabase('crm_status');
  await env.migrate();
  db = env.db;
  app = await createContext(db, CrmModule);
  // Domínio como gestaonf_app, na empresa criada pelo beforeEach do teste corrente.
  const scoped = <T extends object>(service: T) => withContext(service, () => companyContext(company, owner));
  leads = scoped(app.get(LeadCaptureService)); cards = scoped(app.get(OpportunitiesService)); meetings = scoped(app.get(MeetingsService));
  proposals = scoped(app.get(ProposalsService)); sales = scoped(app.get(SalesService));
}, 60_000);

afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });
```


- [ ] **Passo 4:** `npm run test -w @gestaonf/api -- tests/crm-status-automation.test.ts`. Esperado: PASS com a mesma contagem de testes de antes.

- [ ] **Passo 5: triagem.** `npm run backend:test`. Cada falha nova tem uma única correção permitida:

| Sintoma | Onde | Correção |
|---|---|---|
| `rls_context_missing` num teste que chama serviço de domínio direto (`app.get(X).metodo(...)`) | só no teste | `withContext(app.get(X), companyContext(empresa, usuario))` ou `asCompany(...)` em volta da chamada |
| `rls_company_context_missing` | só no teste | o teste usou `asUser` onde precisa de empresa: troque por `companyContext` |
| `new row violates row-level security policy` num preparo de teste que grava em outra empresa pelo serviço | só no teste | mova esse preparo para o `env.db` (administrador) |
| erro de RLS numa chamada `app.inject(...)`, numa ferramenta do Nero, no suporte, num job ou num `@Cron` | caminho de produção | **não corrija no teste.** Pare e reporte ao Arquiteto com a pilha: é um caminho sem contexto que a Spec não previu |

Os 16 arquivos com `{ db } as unknown as DatabaseService` continuam como administrador até as Specs 03 e 05, exceto o caminho de worker de `nfse-fixtures.ts` (Passo 4a); não converta os demais.

- [ ] **Passo 4a (delta de 10/12/2026, achado Importante de Planejamento da E5; decisão do Arquiteto; aplicar antes da triagem): o caminho de worker do fixture de NFS-e roda como app.**
  - **Arquivos:** `backend/tests/nfse-fixtures.ts` e `backend/tests/nero-nfse-followup.test.ts`.
  - **Motivo:** em produção, o worker de NFS-e roda como app sem contexto. Com o fixture como administrador, um caminho de worker que alcance o piloto ficaria invisível. Assim, a prova dinâmica da R17 fica neste passo.
  - **`nfse-fixtures.ts`:**
    - o import vira `import { appDatabaseOf, createTestDatabase, type TestDb } from './helpers/crm-test-env.js';`;
    - em `fiscalServices`:
      ```ts
        const database = { db } as unknown as DatabaseService;
        /** Caminho de worker (nfse-worker, acompanhamento do Nero): gestaonf_app sem contexto, como em produção (Spec RLS 00, R17 e R23). */
        const workerDatabase = appDatabaseOf(db);
      ```
      `events` e `processor` passam a receber `workerDatabase` no lugar de `database`; o retorno ganha `workerDatabase` depois de `database`;
    - `saleCancellationService` passa a:
      ```ts
      /** Só o nfse-worker chama `apply` em produção: gestaonf_app sem contexto (Spec RLS 00, R23). */
      export function saleCancellationService(db: TestDb) {
        const worker = appDatabaseOf(db);
        const sales = new SalesService(worker, { syncSaleInTx: async () => undefined } as never, { resolveTax: async () => null } as never);
        return new SaleNfseCancellationService(worker, sales, new SalesPaymentsService(worker, sales));
      }
      ```
  - **`nero-nfse-followup.test.ts:46` e `:174`:** `nero.fiscal.database` vira `nero.fiscal.workerDatabase` no `new NeroNfseFollowupService(...)`.
  - **Continuam como administrador:** `salesService`, `paymentsService`, prévia, emissão, ações e readiness, que em produção vêm de HTTP ou do Nero.
  - **Rode:**
    ```
    npm run test -w @gestaonf/api -- tests/nfse-sale-auto-cancel.test.ts tests/nfse-production.test.ts tests/nero-nfse-followup.test.ts tests/nero-nfse-operations.test.ts tests/nero-nfse-files.test.ts
    ```
    Esperado: a mesma contagem, verde.
  - **Se falhar:**
    - `rls_context_missing` ou `rls_company_context_missing` vindo do processor, events, cancelamento ou varredor é um caminho de produção sem contexto. Pare e reporte com a pilha (linha 4 da tabela).
    - Falha de permissão ou de trava, sem relação com o RLS: reporte também.
  - **Fora do escopo:** passar `services.workerDatabase` ao `NfseWorkerService` em `nfse-production.test.ts:672,1014,1039,1051`. O worker em si não toca o piloto (Spec 02).

- [ ] **Passo 6:** registre no relatório da etapa a lista de arquivos de teste alterados e, para cada um, a linha da tabela aplicada.

  Registro de 10/12/2026 (E5). Todas as correções usaram a linha 1 (`rls_context_missing` em teste que chama um serviço de domínio direto). O Revisor conferiu que os chamadores de produção desses métodos são só HTTP e Nero.
  | Arquivo | Correção |
  |---|---|
  | `crm-form-entries.test.ts` | `asCompany` em `customerCandidates` e `prefill` |
  | `crm-form-listing.test.ts` | `withContext` em `opps` e `capture` |
  | `crm-proposals-intx.test.ts` | `withContext` em `proposals` e `capture` |
  | `crm-proposals-order-code-exhausted.test.ts` | `withContext` em `ProposalsService` |
  | `nero-company-fiscal.test.ts` | `withContext` em `FiscalService`; `consultar_series` e `consultar_tributacao` passam pelo `ToolRegistry`, como em produção |
  | `nero-crm-integration.test.ts` | `asCompany` em `reports.read` |
  | `nero-sales-fixture.ts` | `asCompany` em `draft`, `confirmed` e `proposalDraft`; `sales` e `proposals` exportados com `withContext` |
  | `nero-multicompany.test.ts` | `asCompany` em `sales.create` e `sales.confirm` do `confirmedSale` |
  | `nero-company-isolation.test.ts` | `asCompany` em `sales.create` e `sales.confirm` do `confirmedSale` |

### Tarefa 18: caminhos do piloto (T-E1, T-E2, T-E4, T-E5)

Estes testes caracterizam o que as Tarefas 12 a 17 entregaram. Rodam verdes de primeira; se algum falhar, o defeito está no código de produção (não no teste) e volta ao Implementador com a pilha.

**Arquivos:** criar `backend/tests/rls/rls-pilot-paths.test.ts`; modificar `backend/tests/rls/rls-nero-actions.test.ts` (T-E2).

> **Delta de 09/12/2026 (achado Importante da E4):** no Passo 1, acrescentar **ao fim** de `rls-pilot-paths.test.ts` (fica por último, porque cria empresas no titular A):
> ```ts
> describe('T-E1: escopo "all" sem teto de 50', () => {
>   it('overview de clientes com companies=all para quem tem 52 empresas: 200 e todas', async () => {
>     for (let index = 0; index < 50; index += 1) await seedSiblingCompany(env.db, pilot.a, `Empresa extra ${index}`);
>     const res = await app.inject({ method: 'GET', url: '/customers/overview?companies=all', headers: await headers(pilot.a.ownerId) });
>     expect(res.statusCode).toBe(200);
>     expect(res.json()).toMatchObject({ total: 52 });
>   });
> });
> ```
> O total é 52: o cliente de A, o da `extraCompanyId` e os 50 novos. Se a resposta não trouxer `total`, ajuste a leitura ao formato real e anote; a asserção (200 e as 52 empresas) não muda. O Passo 3 passa a esperar `rls-pilot-paths` com 12 testes. Na Tarefa 19, o `describe('F6 ...')` entra **antes** deste bloco, não no fim, e o Passo 2 espera 13 testes.

O `SupportModule` entra só pela rota de confirmação e pelo `SupportActionsService`; o teste fixa `SUPPORT_AI_ENABLED=false` para não criar cliente de modelo.

- [ ] **Passo 1: HTTP, suporte e relatórios**

```ts
// backend/tests/rls/rls-pilot-paths.test.ts
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import * as s from '@gestaonf/database/schema';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthModule } from '../../src/auth/auth.module.js';
import { CustomersModule } from '../../src/customers/customers.module.js';
import { CustomersService } from '../../src/customers/customers.service.js';
import { listCustomersSchema } from '../../src/customers/customers.schemas.js';
import { ServicesModule } from '../../src/services/services.module.js';
import { ReportsModule } from '../../src/reports/reports.module.js';
import { ReportsReadService } from '../../src/reports/reports-read.service.js';
import { reportFiltersSchema } from '../../src/reports/reports.schemas.js';
import { resolveActor } from '../../src/permissions/permission-resolver.js';
import { SupportActionsService } from '../../src/support/support-actions.service.js';
import { SupportModule } from '../../src/support/support.module.js';
import { customerDraftTool } from '../../src/support/tools/customer-draft.tool.js';
import type { ToolContext } from '../../src/support/tools/tool-types.js';
import { appDatabaseOf, createHttpApp, createTestDatabase } from '../helpers/crm-test-env.js';
import { AUTH_TEST_SECRET, issueTokensAtCurrentVersion } from '../helpers/auth-test-kit.js';
import { asCompany, asUser } from './context-kit.js';
import { expectPgError } from './pg-error.js';
import { seedPilot, seedSiblingCompany } from './pilot-seed.js';

@Module({ imports: [AuthModule, CustomersModule, ServicesModule, ReportsModule, SupportModule] })
class PilotFeature {}

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let pilot: Awaited<ReturnType<typeof seedPilot>>;
let extraCompanyId: string;

async function headers(userId: string, companyId?: string) {
  const { accessToken } = await issueTokensAtCurrentVersion(app, userId);
  return { authorization: `Bearer ${accessToken}`, ...(companyId ? { 'x-company-id': companyId } : {}) };
}
const ids = (body: { items: { id: string }[] }) => body.items.map((item) => item.id).sort();

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  vi.stubEnv('SUPPORT_AI_ENABLED', 'false');
  env = await createTestDatabase('rls_paths');
  await env.migrate();
  pilot = await seedPilot(env.db);
  extraCompanyId = await seedSiblingCompany(env.db, pilot.a);
  app = await createHttpApp(env.db, PilotFeature);
});
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });

describe('T-E1: HTTP de clientes', () => {
  it('a listagem traz só a empresa do cabeçalho', async () => {
    const res = await app.inject({ method: 'GET', url: '/customers', headers: await headers(pilot.a.ownerId, pilot.a.companyId) });
    expect(res.statusCode).toBe(200);
    expect(ids(res.json())).toEqual([pilot.a.customerId]);
  });
  it('id de outra empresa responde 404', async () => {
    const res = await app.inject({ method: 'GET', url: `/customers/${pilot.b.customerId}`, headers: await headers(pilot.a.ownerId, pilot.a.companyId) });
    expect(res.statusCode).toBe(404);
  });
  it('o banco restringe mesmo quando o serviço pede outra empresa', async () => {
    const service = app.get(CustomersService);
    const input = listCustomersSchema.parse({});
    const result = await asCompany(pilot.a.companyId, pilot.a.ownerId, () => service.listForCompanies([pilot.a.companyId, pilot.b.companyId], input));
    expect(ids(result)).toEqual([pilot.a.customerId]);
    await expectPgError(asUser(pilot.a.ownerId, () => service.list(pilot.a.companyId, input)), '42501', 'rls_company_context_missing');
  });
  it('overview: o contexto leva exatamente as empresas escolhidas', async () => {
    const auth = await headers(pilot.a.ownerId);
    const both = await app.inject({ method: 'GET', url: `/customers/overview?companyIds=${pilot.a.companyId},${extraCompanyId}`, headers: auth });
    expect(both.statusCode).toBe(200);
    expect(both.json().items).toHaveLength(2);
    const one = await app.inject({ method: 'GET', url: `/customers/overview?companyIds=${pilot.a.companyId}`, headers: auth });
    expect(ids(one.json())).toEqual([pilot.a.customerId]);
  });
});

describe('T-E4: ferramenta de rascunho do suporte', () => {
  const actions = { prepare: async () => ({ type: 'probe' }) } as unknown as SupportActionsService;
  const ctxFor = (companyId: string) => ({ companyId, userId: pilot.a.ownerId, conversationId: randomUUID(), messageId: randomUUID() }) as unknown as ToolContext;
  const args = { name: 'Novo', tradeName: null, taxId: '11222333000181', email: null, phone: null, cityName: null, stateCode: null, notes: null };

  it('na própria empresa, o CPF/CNPJ existente é duplicado', async () => {
    const tool = customerDraftTool(actions, appDatabaseOf(env.db));
    const result = await asCompany(pilot.a.companyId, pilot.a.ownerId, () => tool.run(ctxFor(pilot.a.companyId), args));
    expect(result.output.ok).toBe(false);
  });
  it('a linha de B não aparece sob o contexto de A, mesmo se o código pedir B', async () => {
    const tool = customerDraftTool(actions, appDatabaseOf(env.db));
    const result = await asCompany(pilot.a.companyId, pilot.a.ownerId, () => tool.run(ctxFor(pilot.b.companyId), args));
    expect(result.output.ok).toBe(true);
  });
  it('sem contexto, falha em vez de concluir "não duplicado"', async () => {
    const tool = customerDraftTool(actions, appDatabaseOf(env.db));
    await expectPgError(tool.run(ctxFor(pilot.a.companyId), args), '42501', 'rls_context_missing');
  });
  it('CREATE_CUSTOMER confirmado pela rota grava em A', async () => {
    const actor = await resolveActor(env.db, pilot.a.ownerId, pilot.a.companyId);
    if (!actor) throw new Error('titular A sem acesso');
    // Conversa e mensagem do suporte pelo administrador; o cartão da ação precisa estar na mensagem para a confirmação.
    const [conversation] = await env.db.insert(s.supportConversations).values({ companyId: pilot.a.companyId, userId: pilot.a.ownerId }).returning();
    const [message] = await env.db.insert(s.supportMessages).values({ conversationId: conversation.id, companyId: pilot.a.companyId, role: 'assistant', blocks: [] }).returning();
    const draft = { companyId: pilot.a.companyId, userId: pilot.a.ownerId, actor, conversationId: conversation.id, messageId: message.id };
    const block = await asCompany(pilot.a.companyId, pilot.a.ownerId, () => app.get(SupportActionsService).prepare(draft, 'CREATE_CUSTOMER', { name: 'Cliente do suporte' }));
    await env.db.update(s.supportMessages).set({ blocks: [block] }).where(eq(s.supportMessages.id, message.id));
    const res = await app.inject({ method: 'POST', url: `/support/actions/${block.actionId}/confirm`, headers: await headers(pilot.a.ownerId, pilot.a.companyId) });
    expect(res.statusCode).toBe(200);
    expect(res.json().block.status).toBe('CONFIRMED');
    const rows = await env.db.select({ id: s.customers.id }).from(s.customers)
      .where(and(eq(s.customers.companyId, pilot.a.companyId), eq(s.customers.name, 'Cliente do suporte')));
    expect(rows).toHaveLength(1);
  });
});

describe('T-E5: relatórios', () => {
  it('SQL cru do relatório respeita o contexto', async () => {
    const actorB = await resolveActor(env.db, pilot.b.ownerId, pilot.b.companyId);
    if (!actorB) throw new Error('titular B sem acesso');
    const reader = app.get(ReportsReadService);
    const input = reportFiltersSchema.parse({ limit: '1' });
    const own = await asCompany(pilot.b.companyId, pilot.b.ownerId, () => reader.read(actorB, 'customers', input, 'teste'));
    const crossed = await asCompany(pilot.a.companyId, pilot.a.ownerId, () => reader.read(actorB, 'customers', input, 'teste'));
    expect([(own.summary as { total: number }).total, (crossed.summary as { total: number }).total]).toEqual([1, 0]);
  });
  it('o CSV gerado depois da resposta termina completo e só com A', async () => {
    const res = await app.inject({ method: 'GET', url: '/reports/customers.csv', headers: await headers(pilot.a.ownerId, pilot.a.companyId) });
    expect(res.statusCode).toBe(200);
    expect(res.payload).toContain('Cliente Empresa A');
    expect(res.payload).not.toContain('Cliente Empresa B');
  });
  it('o PDF de clientes é gerado como gestaonf_app', async () => {
    const res = await app.inject({ method: 'GET', url: '/reports/customers/pdf', headers: await headers(pilot.a.ownerId, pilot.a.companyId) });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
  });
});
```

- [ ] **Passo 2: T-E2.** Em `rls-nero-actions.test.ts`, acrescente:

```ts
describe('T-E2: leituras do Nero', () => {
  it('buscar_clientes conta só a empresa da execução, chamada direto pela ferramenta', async () => {
    const companyB = await fx.secondCompany('Empresa da busca');
    await fx.db.insert(s.customers).values([{ companyId: companyB, name: 'Só em B' }, { companyId: fx.seed.companyId, name: 'Só em A' }]);
    const ctx = await fx.neroContext();
    const expected = (await fx.db.select({ id: s.customers.id }).from(s.customers).where(eq(s.customers.companyId, fx.seed.companyId))).length;
    const result = await fx.nero().read(ctx, 'buscar_clientes')({ busca: null, situacao: 'TODOS' }) as { output: { total: number } };
    expect(result.output.total).toBe(expected);
  });
  it('"TODAS": a mesma ferramenta, empresa por empresa (como o orquestrador), vê só a empresa de cada chamada', async () => {
    const companyB = await fx.secondCompany('Empresa do TODAS');
    await fx.db.insert(s.customers).values({ companyId: companyB, name: 'Cliente do TODAS' });
    for (const companyId of [fx.seed.companyId, companyB]) {
      const ctx = await fx.neroContext({ companyId });
      const expected = (await fx.db.select({ id: s.customers.id }).from(s.customers).where(eq(s.customers.companyId, companyId))).length;
      const result = await fx.nero().read(ctx, 'buscar_clientes')({ busca: null, situacao: 'TODOS' }) as { output: { total: number } };
      expect(result.output.total, companyId).toBe(expected);
    }
  });
});
```

- [ ] **Passo 3:** rode os dois arquivos. Esperado: PASS (`rls-pilot-paths` com 11 testes; `rls-nero-actions` com 5). Se `result.output.ok` vier com outro nome de campo ou `summary.total` não existir, ajuste a leitura ao formato real e anote no relatório; a asserção (duplicado/não duplicado, 1/0) não muda.

### Tarefa 19: F6, concorrência sem vazamento de contexto

**Arquivo:** modificar `backend/tests/rls/rls-pilot-paths.test.ts`.

- [ ] **Passo 1:** acrescente ao arquivo:

```ts
describe('F6: requisições simultâneas de empresas diferentes', () => {
  it('50 listagens intercaladas de A e B: cada resposta só com a própria empresa', async () => {
    const authA = await headers(pilot.a.ownerId, pilot.a.companyId);
    const authB = await headers(pilot.b.ownerId, pilot.b.companyId);
    const calls = Array.from({ length: 50 }, (_, index) => {
      const own = index % 2 ? pilot.a : pilot.b;
      return app.inject({ method: 'GET', url: '/customers', headers: index % 2 ? authA : authB })
        .then((res) => ({ status: res.statusCode, ids: ids(res.json()), expected: [own.customerId] }));
    });
    for (const result of await Promise.all(calls)) {
      expect(result.status).toBe(200);
      expect(result.ids).toEqual(result.expected);
    }
  });
});
```

- [ ] **Passo 2:** rode o arquivo. Esperado: PASS (12 testes). O pool `app` de teste tem 5 conexões: as 50 requisições disputam conexões reaproveitadas, que é o cenário de vazamento (R9). Rode 3 vezes seguidas; qualquer falha intermitente é defeito do cliente com contexto e volta ao Arquiteto.

### Tarefa 20: F7, planos de execução (R26)

**Arquivos:**
- Criar: `backend/tests/rls/plan-capture.ts`, `backend/tests/rls/rls-plans.test.ts` e os snapshots gerados em `backend/tests/rls/plans/` (piloto) e `backend/tests/rls/plans/reference/` (referência anterior ao RLS das próximas Specs).
- Modificar: `backend/tests/helpers/crm-test-env.ts` (`HarnessOptions.appClient`).

> **Delta de 09/12/2026 (decisão do Arquiteto na triagem da E4): esta tarefa usa `recordAppQueries` do harness (Tarefa 12), e prevalece sobre o texto abaixo.**
> - **Arquivos:** sai a linha "Modificar: `crm-test-env.ts` (`HarnessOptions.appClient`)".
> - **Passo 1, substituído por:** "a captura usa `recordAppQueries` do harness (Tarefa 12); `HarnessOptions` não muda."
> - **`plan-capture.ts`:** saem `capturingClient` e o `import postgres`; fica `import type { Sql } from 'postgres'`. `CapturedQuery` passa a `export type { RecordedQuery as CapturedQuery } from '../helpers/crm-test-env.js';`, e o arquivo importa `type RecordedQuery` para as assinaturas.
> - **`rls-plans.test.ts`:**
>   - sai `capturingClient, ` do import, e entra `recordAppQueries` no import de `../helpers/crm-test-env.js`;
>   - `let capture: ReturnType<typeof capturingClient>;` vira `let recorder: ReturnType<typeof recordAppQueries>;`;
>   - no `beforeAll`, as linhas `capture = ...` e `app = await createHttpApp(..., { appClient: capture.client });` viram `app = await createHttpApp(env.db, HotPathsFeature);` e `recorder = recordAppQueries(env.db);`;
>   - `afterAll(async () => { recorder?.stop(); await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });`;
>   - em `capturedFor`: `recorder.queries.length = 0;` e `const queries = recorder.queries.filter((item) => planCase.tables.test(item.query));`.

> **Delta de 10/12/2026 (lacuna de Planejamento no F7 da E5; decisão do Arquiteto com sondas de 400 mil linhas): seed de volume e critério estrutural. Prevalece sobre os Passos 2 a 5 abaixo e sobre o delta anterior no que conflitar.**
> - **Causas medidas pelo Arquiteto:**
>   - **Busca por CPF/CNPJ:** com 3 linhas os índices empatam em custo, e a escolha segue a ordem de criação. Com volume e `ANALYZE`, o plano usa `customers_company_tax_id_uq` com e sem RLS.
>   - **Overviews de 2 empresas:** com volume, os dois planos ficam em bitmap; muda só o índice escolhido entre os que começam por `company_id`. Em 400 mil linhas, os tempos são equivalentes.
>   - **Listagem de clientes por nome:** perde a varredura ordenada com RLS (de 0,13 ms para 44 ms numa empresa com 50 mil clientes), porque o planner multiplica a seletividade da policy pela do filtro da aplicação. Não há correção genérica em SQL. O caso é aceito como exceção (`estimateFlip`) e fica registrado na Spec §10.
> - **Passo 2: `plan-capture.ts` passa a ser:**
>   ```ts
>   // backend/tests/rls/plan-capture.ts
>   import type { Sql } from 'postgres';
>   import { contextualClient } from '../../src/database/contextual-client.js';
>   import { runWithContext, type TenantContext } from '../../src/database/tenant-context.js';
>   import type { RecordedQuery } from '../helpers/crm-test-env.js';
>
>   /** SQL real enviado pelo papel app, gravado por `recordAppQueries` (harness). */
>   export type { RecordedQuery as CapturedQuery } from '../helpers/crm-test-env.js';
>   type PlanNode = { 'Node Type': string; 'Relation Name'?: string; 'Index Name'?: string; 'Index Cond'?: string; Plans?: PlanNode[] };
>
>   /** R9: policy como condição de índice sobre o InitPlan (avaliada uma vez). PG 17/18: "(InitPlan N).colM". */
>   const POLICY = /company_id = ANY \(\(InitPlan \d+\)\.col\d+\)/;
>
>   /**
>    * Nós de acesso, na ordem: "Index Scan customers (customers_company_name_id_idx) [policy]". Inclui o Bitmap Index Scan
>    * (tem índice, não tem relação); "[policy]" marca a policy no Index Cond do próprio nó.
>    */
>   export function scanNodes(node: PlanNode, out: string[] = []): string[] {
>     if (node['Relation Name'] || node['Index Name']) {
>       const relation = node['Relation Name'] ? ` ${node['Relation Name']}` : '';
>       const index = node['Index Name'] ? ` (${node['Index Name']})` : '';
>       out.push(`${node['Node Type']}${relation}${index}${POLICY.test(node['Index Cond'] ?? '') ? ' [policy]' : ''}`);
>     }
>     for (const child of node.Plans ?? []) scanNodes(child, out);
>     return out;
>   }
>
>   /** Estrutura sem o nome do índice nem a marca da policy: o que o F7 compara entre os planos com e sem RLS (R26). */
>   export const planShape = (nodes: string[]) => nodes.map((node) => node.replace(/ \([^)]*\)/, '').replace(' [policy]', ''));
>
>   async function explainRoot(sql: Sql, captured: RecordedQuery): Promise<PlanNode> {
>     const [row] = await sql.begin(async (tx) => {
>       await tx.unsafe('set local enable_seqscan = off');
>       return tx.unsafe(`explain (format json) ${captured.query}`, captured.parameters as never[]);
>     });
>     return (row['QUERY PLAN'] as { Plan: PlanNode }[])[0].Plan;
>   }
>
>   /** Plano com `enable_seqscan = off`; compara estrutura e índices, não custo (R26). */
>   export async function planOf(sql: Sql, captured: RecordedQuery) {
>     return scanNodes(await explainRoot(sql, captured));
>   }
>
>   /** Plano como gestaonf_app, com o contexto aplicado como em produção. */
>   export function planAsApp(appClient: Sql, context: TenantContext, captured: RecordedQuery) {
>     return runWithContext(context, () => planOf(contextualClient(appClient), captured));
>   }
>
>   /** O mesmo SQL explicado como dono (sem RLS) e como gestaonf_app com o contexto da requisição. */
>   export async function comparePlans(admin: Sql, appClient: Sql, context: TenantContext, captured: RecordedQuery) {
>     return { withoutRls: await planOf(admin, captured), withRls: await planAsApp(appClient, context, captured) };
>   }
>   ```
> - **Passo 3: `rls-plans.test.ts`.**
>   1. **Imports:** `import type { Sql } from 'postgres';` e, de `./plan-capture.js`, `comparePlans, planAsApp, planShape, type CapturedQuery`.
>   2. **Tipo dos casos:**
>      ```ts
>      /** `estimateFlip`: troca de plano por subestimativa, conhecida e aceita (Spec 00, R26 e §10); o `index` vale para o plano sem RLS. */
>      type PlanCase = { run: () => Promise<unknown>; companies: () => string[]; tables: RegExp; index?: string; estimateFlip?: string };
>      ```
>      Em `'customers-by-name'`, acrescente: `estimateFlip: 'policy e filtro da aplicação em company_id multiplicam a seletividade; a listagem ordenada vira bitmap + sort'`.
>   3. **Depois de `PILOT_TABLES`:**
>      ```ts
>      const PILOT_INDEX = /\((?:customers|services|service_municipal_tax_codes)_\w+\)/;
>      let companyLed: Set<string>;
>      ```
>   4. **Antes do `beforeAll`:**
>      ```ts
>      /**
>       * Volume do F7 (R26): ~11 mil linhas em customers e services, 44 empresas, e ANALYZE. Com 3 linhas os índices empatam em
>       * custo e o planner escolhe pela ordem de criação. Abaixo de 30 mil linhas o ANALYZE lê a tabela inteira: planos estáveis.
>       */
>      async function seedPlanVolume(client: Sql, pilot: Awaited<ReturnType<typeof seedPilot>>, a2: string) {
>        await client`insert into companies (account_id, trade_name) select ${pilot.b.accountId}, 'Fundo ' || g from generate_series(1, 40) g`;
>        await client`insert into customers (company_id, kind, tax_id, name, status)
>          select c.id, 'PJ', lpad(g::text, 14, '0'), 'Cliente ' || md5(c.id::text || g), case when g % 10 = 0 then 'INACTIVE' else 'ACTIVE' end
>          from companies c, generate_series(1, 200) g where c.trade_name like 'Fundo %'`;
>        for (const [companyId, rows] of [[pilot.a.companyId, 1500], [a2, 1000], [pilot.b.companyId, 500]] as const) {
>          await client`insert into customers (company_id, kind, tax_id, name, status)
>            select ${companyId}, 'PJ', lpad((1000000 + g)::text, 14, '0'), 'Cliente ' || md5(${companyId} || g), case when g % 10 = 0 then 'INACTIVE' else 'ACTIVE' end
>            from generate_series(1, ${rows}) g`;
>        }
>        await client`insert into services (company_id, name, status) select company_id, 'Serviço ' || md5(id::text), status from customers`;
>        await client`analyze customers`; await client`analyze services`; await client`analyze service_municipal_tax_codes`;
>      }
>      ```
>   5. **No `beforeAll`, depois de `a2 = ...`:**
>      ```ts
>        await seedPlanVolume(env.client, pilot, a2);
>        companyLed = new Set((await env.client<{ name: string }[]>`
>          select i.indexrelid::regclass::text as name from pg_index i
>          join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
>          where a.attname = 'company_id' and i.indrelid = any(array['customers', 'services', 'service_municipal_tax_codes']::regclass[])`).map((row) => row.name));
>      ```
>   6. **O `describe` do piloto passa a ser:**
>      ```ts
>      describe('F7: o RLS do piloto mantém o acesso por company_id (R26)', () => {
>        it.each(Object.keys(PILOT))('%s', async (name) => {
>          const planCase = PILOT[name];
>          const plans = [];
>          for (const query of await capturedFor(planCase)) {
>            plans.push(await comparePlans(env.client, roleClientsOf(env.db).appClient, contextOf(planCase.companies()), query));
>          }
>          for (const plan of plans) {
>            expect(plan.withRls.some((node) => node.startsWith('Seq Scan'))).toBe(false);
>            for (const node of plan.withRls.filter((item) => PILOT_INDEX.test(item))) {
>              expect(companyLed.has(node.match(/\(([^)]+)\)/)![1]), `${node}: índice que começa por company_id`).toBe(true);
>              expect(node.endsWith('[policy]'), `${node}: R9, policy como Index Cond sobre o InitPlan`).toBe(true);
>            }
>            if (!planCase.estimateFlip) expect(planShape(plan.withRls)).toEqual(planShape(plan.withoutRls));
>          }
>          if (planCase.index) expect(plans.flatMap((plan) => (planCase.estimateFlip ? plan.withoutRls : plan.withRls)).join('\n')).toContain(planCase.index);
>          matchSnapshot(`${PLANS}${name}.json`, stable(plans.map((plan) => plan.withRls)));
>        });
>      });
>      ```
>      Se a inserção em `services` violar alguma unicidade, ajuste só o nome gerado e anote.
>   7. **Desvios aceitos do Implementador:** `dirname` no `matchSnapshot`, `?from&to` no `sales-report` e `stable()`.
> - **Passo 4, novo texto:**
>   - Apague os 7 snapshots gerados com o seed mínimo, porque o formato antigo não traz o `Bitmap Index Scan`.
>   - Rode `npm run test -w @gestaonf/api -- tests/rls/rls-plans.test.ts`. Esperado: PASS (10) e 10 arquivos.
>   - Rode mais duas vezes. Esperado: PASS, sem alterar os arquivos.
>   - Pela sonda, `customers-by-name.json` deve trazer `Bitmap Heap Scan customers` com RLS.
> - **Passo 5, segundo item, novo texto:** não ajuste o teste nem rode `RLS_PLANS_UPDATE=1`. Reporte ao Arquiteto, com os dois planos, se aparecer:
>   - `Seq Scan`;
>   - acesso ao piloto por índice que não começa por `company_id`;
>   - acesso sem `[policy]`;
>   - estrutura diferente fora de `estimateFlip`;
>   - índice exigido ausente.
>
>   `estimateFlip` em outro caso só com decisão do Arquiteto.

- [ ] **Passo 1: harness com cliente de captura.** Em `crm-test-env.ts`, `HarnessOptions` passa a ser `{ asAdmin?: boolean; appClient?: Sql }` (comentário: "`appClient`: só o F7, para capturar o SQL real do papel app") e, em `databaseModule`, o provider vira `{ provide: APP_SQL_CLIENT, useValue: options.appClient ?? appClient }`. Quem passa o cliente o encerra (o `DatabaseService` não é dono de cliente injetado).

- [ ] **Passo 2: captura e comparação**

```ts
// backend/tests/rls/plan-capture.ts
import postgres, { type Sql } from 'postgres';
import { contextualClient } from '../../src/database/contextual-client.js';
import { runWithContext, type TenantContext } from '../../src/database/tenant-context.js';

export type CapturedQuery = { query: string; parameters: unknown[] };
type PlanNode = { 'Node Type': string; 'Relation Name'?: string; 'Index Name'?: string; 'Index Cond'?: string; Plans?: PlanNode[] };

/** Cliente do papel app que guarda o SQL real enviado ao banco (sem o `SET LOCAL` do contexto e sem BEGIN/COMMIT). */
export function capturingClient(url: string) {
  const captured: CapturedQuery[] = [];
  const client = postgres(url, { max: 1, onnotice: () => {}, debug: (_connection, query, parameters) => {
    if (!/^\s*set local app\.|^\s*(begin|commit|rollback)\b/i.test(query)) captured.push({ query, parameters: [...parameters] });
  } });
  return { client, captured };
}

/** Varreduras de tabela do plano, na ordem: "Index Scan customers (customers_company_name_id_idx)". */
export function scanNodes(node: PlanNode, out: string[] = []): string[] {
  if (node['Relation Name']) out.push(`${node['Node Type']} ${node['Relation Name']}${node['Index Name'] ? ` (${node['Index Name']})` : ''}`);
  for (const child of node.Plans ?? []) scanNodes(child, out);
  return out;
}

async function explainRoot(sql: Sql, captured: CapturedQuery): Promise<PlanNode> {
  const [row] = await sql.begin(async (tx) => {
    await tx.unsafe('set local enable_seqscan = off');
    return tx.unsafe(`explain (format json) ${captured.query}`, captured.parameters as never[]);
  });
  return (row['QUERY PLAN'] as { Plan: PlanNode }[])[0].Plan;
}

/** Plano com `enable_seqscan = off`; compara estrutura e índices, não custo (R26). */
export async function planOf(sql: Sql, captured: CapturedQuery) {
  return scanNodes(await explainRoot(sql, captured));
}

/** R9: a policy é condição de índice sobre o InitPlan (avaliada uma vez), não filtro por linha. PG 17/18: "(InitPlan N).colM". */
export function policyInIndexCond(node: PlanNode): boolean {
  return /company_id = ANY \(\(InitPlan \d+\)\.col\d+\)/.test(node['Index Cond'] ?? '') || (node.Plans ?? []).some(policyInIndexCond);
}

/** Plano como gestaonf_app, com o contexto aplicado como em produção. */
export function planAsApp(appClient: Sql, context: TenantContext, captured: CapturedQuery) {
  return runWithContext(context, () => planOf(contextualClient(appClient), captured));
}

/** O mesmo SQL explicado como dono (sem RLS) e como gestaonf_app com o contexto da requisição. */
export async function comparePlans(admin: Sql, appClient: Sql, context: TenantContext, captured: CapturedQuery) {
  const root = await runWithContext(context, () => explainRoot(contextualClient(appClient), captured));
  return { withoutRls: await planOf(admin, captured), withRls: scanNodes(root), policyIndexCond: policyInIndexCond(root) };
}
```

- [ ] **Passo 3: teste**

```ts
// backend/tests/rls/rls-plans.test.ts
import 'reflect-metadata';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Module } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthModule } from '../../src/auth/auth.module.js';
import { CrmModule } from '../../src/crm/crm.module.js';
import { CustomersModule } from '../../src/customers/customers.module.js';
import { DatabaseService } from '../../src/database/database.module.js';
import { runWithContext, type TenantContext } from '../../src/database/tenant-context.js';
import { FinanceModule } from '../../src/finance/finance.module.js';
import { ReportsModule } from '../../src/reports/reports.module.js';
import { SalesModule } from '../../src/sales/sales.module.js';
import { ServicesModule } from '../../src/services/services.module.js';
import type { SupportActionsService } from '../../src/support/support-actions.service.js';
import { customerDraftTool } from '../../src/support/tools/customer-draft.tool.js';
import type { ToolContext } from '../../src/support/tools/tool-types.js';
import { createHttpApp, createTestDatabase, roleClientsOf } from '../helpers/crm-test-env.js';
import { AUTH_TEST_SECRET, issueTokensAtCurrentVersion } from '../helpers/auth-test-kit.js';
import { capturingClient, comparePlans, planAsApp, type CapturedQuery } from './plan-capture.js';
import { seedPilot, seedSiblingCompany } from './pilot-seed.js';

@Module({ imports: [AuthModule, CustomersModule, ServicesModule, ReportsModule, CrmModule, SalesModule, FinanceModule] })
class HotPathsFeature {}

const PLANS = fileURLToPath(new URL('./plans/', import.meta.url));
const PILOT_TABLES = /\b(customers|services|service_municipal_tax_codes)\b/;
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let capture: ReturnType<typeof capturingClient>;
let a: string, a2: string, owner: string, token: string;

/** Uma consulta: como dispará-la, as empresas do contexto, as tabelas que interessam e o índice exigido (R26). */
type PlanCase = { run: () => Promise<unknown>; companies: () => string[]; tables: RegExp; index?: string };
/** `{A}` e `{A2}` na URL viram os IDs do seed; rotas de uma empresa recebem `x-company-id` de A, as `/overview` não. */
const get = (path: string, scope: 'company' | 'overview') => async () => {
  const url = path.replace('{A}', a).replace('{A2}', a2);
  const headers = { authorization: `Bearer ${token}`, ...(scope === 'company' ? { 'x-company-id': a } : {}) };
  const res = await app.inject({ method: 'GET', url, headers });
  if (res.statusCode !== 200) throw new Error(`${url}: ${res.statusCode} ${res.payload.slice(0, 300)}`);
};
const taxIdLookup = async () => {
  const actions = { prepare: async () => ({ type: 'probe' }) } as unknown as SupportActionsService;
  const ctx = { companyId: a, userId: owner, conversationId: randomUUID(), messageId: randomUUID() } as unknown as ToolContext;
  await runWithContext(contextOf([a]), () => customerDraftTool(actions, app.get(DatabaseService))
    .run(ctx, { name: 'X', tradeName: null, taxId: '11222333000181', email: null, phone: null, cityName: null, stateCode: null, notes: null }));
};
const contextOf = (companies: string[]): TenantContext => ({ kind: 'user', userId: owner, companyIds: companies });

const PILOT: Record<string, PlanCase> = {
  'customers-by-name': { run: get('/customers?search=Cliente', 'company'), companies: () => [a], tables: PILOT_TABLES, index: 'customers_company_name_id_idx' },
  'customers-by-tax-id': { run: taxIdLookup, companies: () => [a], tables: PILOT_TABLES, index: 'customers_company_tax_id_uq' },
  'services-by-status-name': { run: get('/services?status=ACTIVE', 'company'), companies: () => [a], tables: PILOT_TABLES, index: 'services_company_status_name_id_idx' },
  'customers-overview': { run: get('/customers/overview?companyIds={A},{A2}', 'overview'), companies: () => [a, a2], tables: PILOT_TABLES },
  'services-overview': { run: get('/services/overview?companyIds={A},{A2}', 'overview'), companies: () => [a, a2], tables: PILOT_TABLES },
  'customers-csv': { run: get('/reports/customers.csv', 'company'), companies: () => [a], tables: PILOT_TABLES },
};
/** Referência anterior ao RLS (R26): as Specs 03 e 04 comparam com estes snapshots ao ligar as tabelas delas. */
const REFERENCE: Record<string, PlanCase> = {
  'crm-overview-opportunities': { run: get('/crm/overview/opportunities?companyIds={A},{A2}', 'overview'), companies: () => [a, a2], tables: /\bcrm_opportunities\b/ },
  'sales-list': { run: get('/sales', 'company'), companies: () => [a], tables: /\bsales\b/ },
  'finance-overview-ledger': { run: get('/finance/overview/ledger?companyIds={A},{A2}', 'overview'), companies: () => [a, a2], tables: /\b(sales|sale_installments|finance_manual_entries)\b/ },
  'sales-report': { run: get('/reports/closed-services', 'company'), companies: () => [a], tables: /\b(sales|report_rows)\b/ },
};

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  env = await createTestDatabase('rls_plans');
  await env.migrate();
  const pilot = await seedPilot(env.db);
  a = pilot.a.companyId; owner = pilot.a.ownerId;
  a2 = await seedSiblingCompany(env.db, pilot.a);
  capture = capturingClient(env.appUrl);
  app = await createHttpApp(env.db, HotPathsFeature, undefined, { appClient: capture.client });
  token = (await issueTokensAtCurrentVersion(app, owner)).accessToken;
});
afterAll(async () => { await app?.close(); await capture?.client.end(); await env?.drop(); vi.unstubAllEnvs(); });

/** Executa o caso e devolve as consultas que tocam as tabelas dele. */
async function capturedFor(planCase: PlanCase): Promise<CapturedQuery[]> {
  capture.captured.length = 0;
  await planCase.run();
  const queries = capture.captured.filter((item) => planCase.tables.test(item.query));
  expect(queries.length).toBeGreaterThan(0);
  return queries;
}

function matchSnapshot(file: string, snapshot: unknown) {
  if (process.env.RLS_PLANS_UPDATE === '1' || !existsSync(file)) {
    mkdirSync(file.slice(0, file.lastIndexOf('/') + 1), { recursive: true });
    writeFileSync(file, `${JSON.stringify(snapshot, null, 2)}\n`);
  }
  expect(snapshot).toEqual(JSON.parse(readFileSync(file, 'utf8')));
}

describe('F7: o RLS do piloto não troca índice por varredura sequencial', () => {
  it.each(Object.keys(PILOT))('%s', async (name) => {
    const planCase = PILOT[name];
    const plans = [];
    for (const query of await capturedFor(planCase)) {
      plans.push(await comparePlans(env.client, roleClientsOf(env.db).appClient, contextOf(planCase.companies()), query));
    }
    for (const plan of plans) {
      expect(plan.withRls.some((node) => node.startsWith('Seq Scan'))).toBe(false);
      expect(plan.withRls).toEqual(plan.withoutRls);
    }
    if (planCase.index) expect(plans.flatMap((plan) => plan.withRls).join('\n')).toContain(planCase.index);
    if (planCase.index) expect(plans.some((plan) => plan.policyIndexCond), 'R9: policy como Index Cond sobre InitPlan').toBe(true);
    matchSnapshot(`${PLANS}${name}.json`, plans.map((plan) => plan.withRls));
  });
});

describe('F7: referência anterior ao RLS das próximas Specs', () => {
  it.each(Object.keys(REFERENCE))('%s', async (name) => {
    const planCase = REFERENCE[name];
    const plans = [];
    for (const query of await capturedFor(planCase)) plans.push(await planAsApp(roleClientsOf(env.db).appClient, contextOf(planCase.companies()), query));
    matchSnapshot(`${PLANS}reference/${name}.json`, plans);
  });
});
```


- [ ] **Passo 4:** `npm run test -w @gestaonf/api -- tests/rls/rls-plans.test.ts`. Esperado: PASS (10 testes) e 10 arquivos novos (6 em `plans/`, 4 em `plans/reference/`). Rode de novo: PASS sem alterar os arquivos.
- [ ] **Passo 5: se falhar.**
  - Rota de referência com 400: acrescente à URL só os parâmetros mínimos exigidos pelo schema da rota (`listSalesSchema`, `listOverviewSchema`, `financeLedgerOverviewListSchema`, `reportFiltersSchema`) e anote no relatório.
  - `withRls` diferente de `withoutRls`, um `Seq Scan` ou o índice exigido ausente: **não** ajuste o teste nem rode `RLS_PLANS_UPDATE=1`. Reporte ao Arquiteto com os dois planos.
  - `RLS_PLANS_UPDATE=1` só vale quando uma Spec muda índices de propósito.

### Checkpoint E5

- [x] `npm run backend:test` verde; `npm run test -w @gestaonf/api -- tests/rls` verde 3 vezes seguidas (10/12: 1372 passed / 57 skipped / 0 falhas; `tests/rls` com 105 passed nas 3 rodadas; F7 com 10/10 e snapshots estáveis).
- [x] `npm run backend:typecheck` e `npm run db:check` verdes; `npm run db:generate -w backend/database` sem mudanças.
- [ ] `npm run backend:dev` sobe API e worker; a tela de clientes e a de serviços listam normalmente. *(10/12: pendente com o Pedro; os agentes não sobem servidores.)*
- [x] Revisor: R16, R17, R23, R25 a R28, T-E1 a T-E5, F6 e F7; e se alguma correção da triagem (Tarefa 17) escondeu caminho de produção sem contexto. (✅ na 2ª rodada, 10/12. Na 1ª rodada: Importante de Planejamento `nfse-fixtures` como administrador, resolvido no Passo 4a; F7 com seed de volume e critério estrutural. Sondas de mutação: o worker de cancelamento lendo `customers` falha com `rls_context_missing`; o F7 pega índice sem `company_id` e policy fora do Index Cond. Desvio `vacuum analyze` aceito. Fica 1 Menor de Planejamento: `PILOT_INDEX` seleciona nós pelo nome do índice; resolvido no delta abaixo.)

> **Delta de 10/12/2026 (Menor de Planejamento da revisão da E5; alinha o código à R26, sem mudar o critério):**
> - **Problema:** em `rls-plans.test.ts`, `PILOT_INDEX` escolhe os nós pelo nome do índice (`(customers|services|service_municipal_tax_codes)_...`). Um índice fora dessa convenção (sonda S1b: `idx_created_only`) escapa da conferência de índice que começa por `company_id` e de `[policy]`.
> - **Correção:** escolher os nós pelos índices das tabelas do piloto lidos do `pg_index` (`indrelid = any(array['customers','services','service_municipal_tax_codes']::regclass[])`), guardados num `Set` (`pilotIndexes`) no `beforeAll`, como o `companyLed`. O filtro passa a ser `plan.withRls.filter((item) => { const index = item.match(/\(([^)]+)\)/)?.[1]; return index !== undefined && pilotIndexes.has(index); })`. A conferência de `Relation Name` sem índice (Seq Scan) segue como está.
> - **Teste:** uma sonda, ou um caso no próprio arquivo, com um índice fora da convenção (`idx_created_only (created_at, id)` em `customers`, criado e removido numa transação ou num banco próprio), precisa fazer o F7 falhar.

---

# Etapa E6: imagem, compose e verificação final (R4, critérios de aceite 1 a 9)

### Tarefa 21: migrations fora do boot e serviço `migrate` (R4)

**Arquivos (modificar):** `backend/Dockerfile:13`, `compose.yaml` (serviços `api` e `worker`, serviço novo `migrate`).

O serviço `migrate` vale para o Docker local (perfil `full`) e para a futura Contabo. A produção atual (Neon + Railway) não o usa: veja o checklist de produção. Dentro do compose, o host `postgres` passa pela trava de R29 de propósito, porque ali o próprio compose define o ambiente.

- [ ] **Passo 1: Dockerfile.** Troque a última linha por:

```dockerfile
CMD ["npm", "run", "start"]
```

- [ ] **Passo 2: serviço `migrate`.** Em `compose.yaml`, antes de `api:`:

```yaml
  # Execução única: cria/atualiza os papéis e aplica as migrations como dono. API e worker só sobem depois (Spec RLS 00, R4).
  migrate:
    profiles: ["full"]
    build:
      context: .
      dockerfile: backend/Dockerfile
    command: ["sh", "-c", "npm run db:bootstrap && npm run db:migrate --prefix database"]
    restart: "no"
    environment:
      MIGRATION_DATABASE_URL: postgresql://${POSTGRES_USER:?Set POSTGRES_USER in .env}:${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD in .env}@postgres:5432/${POSTGRES_DB:?Set POSTGRES_DB in .env}
      DATABASE_URL: postgresql://gestaonf_app:${APP_DB_PASSWORD:?Set APP_DB_PASSWORD in .env}@postgres:5432/${POSTGRES_DB:?Set POSTGRES_DB in .env}
      SYSTEM_DATABASE_URL: postgresql://gestaonf_system:${SYSTEM_DB_PASSWORD:?Set SYSTEM_DB_PASSWORD in .env}@postgres:5432/${POSTGRES_DB:?Set POSTGRES_DB in .env}
    depends_on:
      postgres:
        condition: service_healthy
```

- [ ] **Passo 3: `api` e `worker`.** Nos dois serviços:
  - troque a linha `DATABASE_URL: postgresql://${POSTGRES_USER...}...` pelas duas linhas abaixo (mesmos valores do `migrate`):

```yaml
      DATABASE_URL: postgresql://gestaonf_app:${APP_DB_PASSWORD:?Set APP_DB_PASSWORD in .env}@postgres:5432/${POSTGRES_DB:?Set POSTGRES_DB in .env}
      SYSTEM_DATABASE_URL: postgresql://gestaonf_system:${SYSTEM_DB_PASSWORD:?Set SYSTEM_DB_PASSWORD in .env}@postgres:5432/${POSTGRES_DB:?Set POSTGRES_DB in .env}
```

  - em `depends_on`, acrescente (mantendo `postgres` e, no worker, `redis`):

```yaml
      migrate:
        condition: service_completed_successfully
```

- [ ] **Passo 4: validação estática.** `docker compose --profile full config --quiet`. Esperado: sem saída e código 0. Depois, `docker compose --profile full config | Select-String -Pattern "POSTGRES_PASSWORD|MIGRATION_DATABASE_URL"` (PowerShell). Esperado: as ocorrências aparecem só nos blocos `postgres` e `migrate`, nunca em `api` ou `worker` (critério de aceite 3).
- [ ] **Passo 5:** `git diff --stat -- backend/Dockerfile compose.yaml`. Esperado: só esses dois arquivos.

**Armadilha:** as senhas entram cruas na URL. Senha com `@`, `:`, `/`, `#` ou `%` quebra a URL; em produção, gere senhas só com letras e números (ou codifique em percent-encoding). O bootstrap usa a senha lida da URL, então os dois lados ficam iguais.

### Tarefa 22: verificação final

- [x] `npm run backend:test`. Esperado: verde, com `tests/rls` inteiro.
- [x] `npm run backend:typecheck`. Esperado: sem erros.
- [x] `npm run db:check`. Esperado: sem erro; `npm run db:generate -w backend/database` sem mudanças.
- [x] `npm run permissions:test`. Esperado: verde (nada mudou no pacote; confirma que o workspace segue íntegro).
- [x] `git status --short`. Esperado: só os arquivos da tabela "Estrutura de arquivos", os testes de `backend/tests/rls/` (inclusive `plans/`), as migrations 0081 e 0082 com o `meta/_journal.json` e os snapshots gerados pelo drizzle-kit, `.env.example`, `compose.yaml`, `backend/Dockerfile`, os `package.json` e `package-lock.json`, `backend/src/crm/README.md`, `backend/database/src/migration-target.ts`, `backend/database/package.json` e os testes ajustados na triagem. `.env` não aparece (não versionado). Nada de commit.
- [x] Revisor (revisão final integrada): a funcionalidade inteira contra os critérios de aceite 1 a 9 da Spec 00 e a autorrevisão abaixo. (✅ em 10/12/2026, junto com a E6. Ficam 2 Menores de Planejamento: a suíte completa opera no limite de `max_connections`, com pico de 93 de 97; a região e o nome da URL do Neon de produção podem estar desatualizados na §7 e no checklist de produção.)

---

## Checklist de implantação local (Pedro)

Depois da E6 aprovada. Tudo a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`.

1. **`.env`** (já alterado na Tarefa 5): confira que existem `MIGRATION_DATABASE_URL` (dono `gestaonf`), `DATABASE_URL` com `gestaonf_app`, `SYSTEM_DATABASE_URL` com `gestaonf_system`, `APP_DB_PASSWORD`, `SYSTEM_DB_PASSWORD` e `SYSTEM_DATABASE_POOL_MAX=3`. Todas as URLs usam `127.0.0.1:5173`; as linhas `PROD_*` continuam como estavam.
2. `npm run infra:up`.
3. `npm run backend:dev`. O `predev` roda o bootstrap e aplica a 0081 e a 0082.
4. No log, a API e o worker sobem sem `rls_boot_check_failed`.
5. Conferência no banco (como dono):

```powershell
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select rolname, rolsuper, rolbypassrls from pg_roles where rolname like 'gestaonf_%' order by 1"
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in ('customers','services','service_municipal_tax_codes') order by 1"
```

   Esperado: `gestaonf_app` e `gestaonf_system` com `f`/`f`; as três tabelas com `t`/`t`.
6. Teste rápido na interface (suba o frontend como de costume):
   - Clientes: listar, buscar por nome e por CNPJ, abrir, criar e editar um cliente;
   - Serviços: listar, criar, editar e salvar um código municipal;
   - visão de várias empresas (overview) de clientes e de serviços, com duas empresas marcadas;
   - Relatórios: exportar o CSV e o PDF de clientes;
   - uma venda nova escolhendo cliente e serviço, e a prévia da NFS-e dessa venda;
   - uma proposta do CRM com item de serviço;
   - assistente de suporte: pedir para cadastrar um cliente e confirmar o cartão;
   - Nero (se o WhatsApp local estiver ligado): "buscar cliente" e "cadastrar cliente", confirmando.
7. Se algo falhar com `rls_context_missing` ou `permission denied`, anote a tela e a ação e acione a sessão principal; não ajuste o banco à mão.

**Reversão local:**
- **Nível A (só o piloto):** rode como dono

```powershell
docker compose exec postgres psql -U gestaonf -d gestaonf -c "ALTER TABLE customers NO FORCE ROW LEVEL SECURITY; ALTER TABLE customers DISABLE ROW LEVEL SECURITY; ALTER TABLE services NO FORCE ROW LEVEL SECURITY; ALTER TABLE services DISABLE ROW LEVEL SECURITY; ALTER TABLE service_municipal_tax_codes NO FORCE ROW LEVEL SECURITY; ALTER TABLE service_municipal_tax_codes DISABLE ROW LEVEL SECURITY;"
```

  A aplicação segue como `gestaonf_app`; as três tabelas voltam a ser protegidas só pelo código. Os testes F1 e do piloto passam a falhar até o RLS voltar (reaplique os `ENABLE`/`FORCE` da 0082 pelo mesmo caminho) ou até uma migration nova tornar a reversão definitiva.
- **Nível B (tudo):** no `.env`, `DATABASE_URL` volta para a URL do dono e o código volta ao estado anterior a este Plan (como não há commit, a decisão de como desfazer o working tree é do Pedro). A verificação no boot do código novo recusa o dono de propósito, por isso o nível B exige as duas trocas juntas. Papéis, grants e funções podem ficar no banco.

**Depois do teste local (sessão principal, com autorização do Pedro):** atualizar o status da Spec 00 na seção 7 da Spec mestra (critério de aceite 10).

---

## Checklist de implantação em produção (Neon + Railway; Spec 00, seção 7.2)

Só o Pedro executa. Antes: checklist local sem falhas e o código commitado, **sem** push para a branch que o Railway implanta (ou com o deploy automático desligado) até o passo 8.

> **Pendente de aprovação do Pedro (09/12/2026):** os passos 1, 5 e 6 seguem o fluxo de senhas geradas no console do Neon (Spec 00, 7.2).

1. **Senhas:** não são criadas aqui. O bootstrap cria os papéis com senha temporária descartada, e as senhas definitivas vêm do Neon no passo 6 (o Neon recusa verificador e registra o texto de `ALTER ROLE ... PASSWORD` no `pg_stat_statements`).
2. **Conferência, só leitura** (SQL Editor do Neon, papel `neondb_owner`):
   ```sql
   select rolname, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls from pg_roles where rolname = current_user;
   select pg_get_userbyid(datdba) as dono from pg_database where datname = current_database();
   select count(*) from drizzle.__drizzle_migrations;
   show max_connections;
   ```
   Esperado: `rolsuper` falso e `rolcreaterole` verdadeiro; dono `neondb_owner`; 81 migrations. Anote `rolbypassrls` e `max_connections` (precisa folga para cerca de 26 conexões).
3. **Backup:** console do Neon, Branches, New branch; pai = branch de produção, "Current data", nome `antes-rls-00`. Anote a hora em UTC.
4. **Janela:** no Railway, pare `api` e `worker` e confira que nenhum dos dois tem pre-deploy command de migrations.
5. **Aplicação** (janela nova do PowerShell, fechada no fim; host = o da conexão direta, sem `-pooler`):
   ```powershell
   Set-Location C:\Users\pedro\Documents\GitHub\GestaoNF
   $env:MIGRATION_DATABASE_URL = '<valor de PROD_DATABASE_URL>'
   $env:GESTAONF_CONFIRM_REMOTE_DB = '<host>/neondb'
   npm run db:bootstrap
   npm run db:migrate
   exit
   ```
   Esperado: "Papéis conferidos em <host>/neondb" e, na primeira vez, "Criados com senha temporária descartada: gestaonf_app, gestaonf_system"; as migrations 0081 e 0082 aplicadas. Qualquer recusa da trava: confira os valores, não contorne.
6. **Senhas dos papéis:** console do Neon, branch de produção, Roles: `gestaonf_app`, Reset password; guarde a senha gerada no gerenciador. Repita para `gestaonf_system` (ou `neon roles reset-password <papel>`). Nunca defina essas senhas pelo SQL Editor nem por `ALTER ROLE`. Se um papel não aparecer no console, pare e acione a sessão principal.
7. **Conferência** (SQL Editor):
   ```sql
   select rolname, rolsuper, rolbypassrls, rolinherit from pg_roles where rolname like 'gestaonf_%' order by 1;
   select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in ('customers','services','service_municipal_tax_codes') order by 1;
   ```
   Esperado: papéis com `f`/`f`/`f`; tabelas com `t`/`t`.
8. **Railway** (`api` e `worker`):
   - `DATABASE_URL` = `postgresql://gestaonf_app:<senha do passo 6>@<host>/neondb?sslmode=require`;
   - `SYSTEM_DATABASE_URL` = `postgresql://gestaonf_system:<senha do passo 6>@<host>/neondb?sslmode=require`;
   - `SYSTEM_DATABASE_POOL_MAX=3`;
   - nenhuma variável com a credencial do dono;
   - confira os comandos de início (`npm run start` e `npm run worker:start`);
   - push ou deploy do código novo.
9. **Verificação:** logs sem `rls_boot_check_failed`; teste rápido do checklist local, no frontend de produção.

**Reversão (Spec 00, 7.4):**
- **A:** o SQL do nível A no SQL Editor do Neon.
- **B:** A, mais as variáveis antigas no Railway e o redeploy do deployment anterior.
- **C:** restore instantâneo para a hora do passo 3, ou o branch `antes-rls-00`.

---

## Registro do gate G1

*Preenchido pela sessão principal ao fim da E1, com a tabela entregue pelo Implementador.*

| Critério | Resultado | Evidência |
|---|---|---|
| C1 (11 casos) | passou, 11/11 | `contextual-client.test.ts`, 16/16; inclui `isolationLevel` + `accessMode` com contexto e builder sem `await` em contexto aninhado |
| C2 | passou | sem contexto, a consulta passa direto pelo Proxy; nenhum ponto de acesso alterado |
| C3 (Drizzle usa só `begin` e `unsafe`; versões 0.45.3 e 3.4.9) | passou | `used=["begin","unsafe"]`; com contexto o cliente raiz só vê `begin`; template tag com contexto falha com `rls_unsupported_client_api` |
| C4 (p50 base, com contexto, delta; limite 2 ms) | passou em 13 de 13 execuções | Implementador (8): base 0,87 a 1,31 ms, com contexto 1,76 a 2,20 ms, delta 0,68 a 1,32 ms. Revisor (5): delta 0,79 a 1,04 ms. Idas a mais ao banco: avulsa +2, transação +0 |
| C5 | passou | `42501` com o nome da tabela; `rls_context_missing`; rollback com `23505` preservado; `fn` que lança devolve o erro original, sem `unhandledRejection` |
| **Escolha** | **A** (interceptação central) | regra da Spec 3.3: A passou em C1 a C5 |
| Data e Revisor | 09/12/2026, ✅ Aprovado pelo Revisor na 2ª rodada | 1ª rodada reprovada por 4 lacunas de planejamento, decididas pelo Arquiteto |

**Histórico do gate (09/12/2026).** A primeira versão do protótipo (contexto por `select set_config(...)`) passou em C1 (9 casos), C2, C3 e C5, mas:
- `db.transaction(fn, { isolationLevel })` com contexto dava `25001` (o SELECT tira snapshot antes do `set transaction` do Drizzle), e a matriz não cobria essa API;
- a policy sem o cast `::uuid[]` não compilava (`42883`);
- um builder do Drizzle devolvido sem `await` a `runWithContext` rodava sem contexto, ou com o contexto externo mais amplo;
- o C4 falhava na maioria das execuções (delta de 1,68 a 2,79 ms), porque o `unsafe` com parâmetros bloqueia o pipeline.

O Arquiteto decidiu: contexto por `SET LOCAL` num comando só, enviado sem `await` na mesma escrita da primeira consulta; policy com cast; `runWithContext` chama o `then` dentro do próprio contexto. Os números acima são da versão corrigida.

**Endurecimentos pedidos pelo Revisor na 2ª rodada (achados Menores, aplicados no início da E2; onde divergir, o código vale sobre os blocos das Tarefas 1 e 2):**
- `contextSql` exige `typeof === 'string'` em `kind`, `userId` e cada id, e monta a lista com `Array.from`, para recusar objetos que burlam o tipo em runtime;
- com contexto, o `begin` aguarda também a forma array do postgres.js (`Promise.all`);
- se o `SET LOCAL` falhar, o erro dele prevalece sobre o erro de `fn`.

---

## Autorrevisão: cobertura da Spec 00

| Requisito | Tarefa |
|---|---|
| R1 bootstrap de papéis | 4 |
| R2 `drizzle.config` com `MIGRATION_DATABASE_URL` | 5 |
| R3 `predev` com bootstrap e migrate | 5 |
| R4 Dockerfile e `migrate` no compose (local e Contabo) | 21 |
| R5 `.env.example` e README | 5 |
| R6 grants e default privileges (0081) | 6 |
| R7 verificação no boot | 10, 11 |
| R8 funções de contexto (0081) | 6 |
| R9 forma da policy | 15 (conferida pelo F1 da Tarefa 8) |
| R10 `tenant-context.ts` | 1 |
| R11 pool `app` com contexto | 2, 11 |
| R12 sem transação por requisição | 2 (consulta avulsa vira transação curta), 12 (interceptor sem transação) |
| R13 `SET LOCAL app.` só em `tenant-context.ts`; sem `set_config` | 1, 13 (F3) |
| R14 e R15 interceptor HTTP; rotas sem guard sem contexto | 12 |
| R16 leituras do Nero | 14 |
| R17 escritas do Nero | 16 |
| R18 scripts no `system` | 13 |
| R19 dois pools | 11 |
| R20 domínio sem `SystemDatabaseService` | 13 (F2) |
| R21 `globalSetup` | 5 |
| R22 `createTestDatabase` com papéis | 5 |
| R23 harness como `app` e triagem | 12, 17 |
| R24 `context-kit` | 12, 17 |
| R25 catálogo | 8, 15 |
| R26 EXPLAIN de base | 20 |
| R27 migration 0082 | 15 |
| R28 schema sem diferença | 6, 15, 22 |
| R29 trava de ambiente | 4A; 4 (bootstrap); 5 (`drizzle.config`, `globalSetup`, harness) |
| R30 nenhum código lê `PROD_` | 4A |
| R31 produção Neon + Railway | checklist de produção |
| Critério de aceite 11 | 4A, 5 |
| C1 a C5 e gate | 2, 3, 7, G1 |
| T-F1 / T-F2 / T-F3 / T-F4 | 8 e 15 / 13 / 13 / 12 |
| T-F5 / T-F6 / T-F7 / T-F8 | 10 / 19 / 20 / 9 |
| Kit parametrizado | 15 |
| T-E1 / T-E2 / T-E3 | 18 / 14 e 18 / 16 |
| T-E4 / T-E5 / T-E6 | 18 / 18 / 13 |
| Critérios de aceite 1 a 9 | 10, 11, 21, 9, 15, 22, G1, 20 |
| Critério de aceite 10 | checklist (sessão principal) |
