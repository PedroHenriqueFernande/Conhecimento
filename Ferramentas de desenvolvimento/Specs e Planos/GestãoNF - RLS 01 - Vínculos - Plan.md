# GestãoNF - RLS 01 - Vínculos - Plan

> **Para agentes:** use `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans`, com o Implementador e o Revisor do Pedro, etapa por etapa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** ativar o RLS em `companies`, `company_users`, `accounts`, `account_members` e `account_subscriptions`. Todo caminho que toca essas tabelas passa a rodar com contexto, e passa a valer o limite de 10 empresas por usuário.

**Arquitetura:**
- **Contexto.** Ganha `accountIds` (no máximo 1) e um 4º `SET LOCAL`.
- **Policies.** Formam uma ordem sem ciclo: `companies` é a base, e as outras referenciam só `companies` ou `accounts`.
- **Funções SECURITY DEFINER.** Quatro funções de propósito único:
  - `app_user_memberships` resolve o bootstrap do resolvedor;
  - `app_user_company_count` conta os vínculos para o limite;
  - `app_resolve_invitation` resolve o aceite de convite;
  - `app_resolve_public_form` resolve o formulário público.

  Elas funcionam com FORCE graças a uma policy de leitura para o dono.
- **Titular.** Opera por um contexto de contratação (`asOwner`).
- **Workers, Nero e formulário público.** Ganham contexto no ponto de entrada.

**Stack:** NestJS 12 com Fastify, Drizzle 0.45.3, postgres.js 3.4.9, PostgreSQL 17 (local) e 18 (Neon), Vitest, zod 4.

**Documentos:**
- [[GestãoNF - RLS - Spec Mestra]] (Mx.y);
- [[GestãoNF - RLS 00 - Fundação - Spec]] e [[GestãoNF - RLS 00 - Fundação - Plan]] (a infraestrutura usada aqui);
- [[GestãoNF - RLS 01 - Vínculos - Spec]] (Rn, T-L*, D1 a D7, aprovada em 09/12/2026).

Este Plan não repete as justificativas: cita os requisitos.

---

## Regras de execução (valem para todas as etapas)

- **Pré-condição.** O Plan 00 tem que estar concluído, com a E6 aprovada pelo Revisor e o checklist local da 00 sem falhas. Sem isso, não comece: as Tarefas 0 e 1 alteram arquivos da 00. O checklist de produção desta Spec exige também a 00 implantada e estável no Neon.
- **Sem commit.** Não use `git stash`, `git reset`, `git restore` nem `git checkout` de arquivos. Para desfazer um arquivo **novo** criado por este Plan, apague-o. Para arquivo existente, edite de volta.
- **Comandos.** Sempre a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`, com a unidade `C:` maiúscula. No PowerShell: `Set-Location C:\Users\pedro\Documents\GitHub\GestaoNF`.
  - Um arquivo de teste: `npm run test -w @gestaonf/api -- tests/rls/<arquivo>.test.ts`.
  - Suíte inteira: `npm run backend:test`.
  - Tipos: `npm run backend:typecheck`.
  - Schema: `npm run db:check`.
- **Postgres local no Docker (`127.0.0.1:5173`).** Antes de cada sessão, rode `docker compose ps postgres`. Se o serviço não estiver `running`, rode `npm run infra:up` e confira de novo.
- **Ambiente.** Todo comando deste Plan roda contra o Postgres local.
  - O `.env` tem variáveis `PROD_*` de produção: hoje `PROD_US_DATABASE_URL` (Neon us-east-1) e, possivelmente, as antigas `PROD_DATABASE_URL` e `PROD_DATABASE_URL_POOLED`. Não leia, não copie, não imprima e não altere nenhuma linha `PROD_*`, e nunca defina `GESTAONF_CONFIRM_REMOTE_DB`. Nenhum código lê `PROD_*`.
  - **Nada roda no Neon sem a autorização explícita do Pedro, para aquela vez.** A aplicação em produção é passo do Pedro (checklist de produção, no fim).
- **Ordem segura.** A suíte fica verde ao fim de cada etapa (checkpoint). Dentro de uma etapa, só o teste da tarefa pode ficar vermelho.
  - **Exceção:** depois da Tarefa 3 (migration 0083 aplicada nos bancos de teste), os testes que usam o harness como `gestaonf_app` e passam por caminhos ainda não adaptados falham com `42501` até a E4.
  - Por isso, as etapas E1 a E4 rodam a suíte inteira **só** no Checkpoint E5. Os checkpoints anteriores rodam os arquivos listados neles.
- **Migration.** A esperada é a **0083**, porque a `0082` é a da 00. A Tarefa 0 confere com `ls backend/database/drizzle`. Se o número livre for outro, use-o e troque todas as menções a `0083` neste Plan pelo número real.
- **Sem dependência nova.**
- **Divergência entre o Plan e o código real da 00:** siga a Tarefa 0. Mudou só o nome: use o nome real e registre. Mudou a semântica: pare e acione o Arquiteto.

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/database/tenant-context.ts` | `accountIds` no contexto, tetos técnicos, 4º `SET LOCAL` (R1 a R3) |
| `backend/database/drizzle/0083_rls_links.sql` (novo) | funções de contexto e DEFINER, policy do dono, policies das 5 tabelas (R5 a R8) |
| `backend/src/permissions/permission-resolver.ts` | bootstrap do resolvedor e `runAsMember` (R9, R10) |
| `backend/src/permissions/company-limit.ts` (novo) | limite de 10: constante, trava, contagem, mensagens e erro 409 (R20 a R24) |
| `backend/src/companies/companies.service.ts` | `list` por `runAsMember`; `create` em dois passos com o limite (R10, R12, R21) |
| `backend/src/companies/company-logo.service.ts` | `access` por `runAsMember`; limpeza com contexto por item (R10, R25) |
| `backend/src/accounts/accounts.service.ts` | `applySubscription` com contexto de job (R19) |
| `backend/src/users/users.service.ts` | `asOwner`, fallback 403/404, aceite com resolvedor, limite em `grant` e `applyCompanies`, `expireDue` (R13, R14, R16 a R18, R21) |
| `backend/src/fiscal/nfse-rejections.service.ts` | leituras por `runAsMember` (R10) |
| `backend/src/assistant/tools/types.ts`, `assistant/tools/user-operations.ts`, `assistant/actions/action.service.ts` | escopo de contratação nas ações de gestão do Nero (R15) |
| `backend/src/assistant/execution-context.ts` | fuso lido sob o contexto da empresa (R25) |
| `backend/src/whatsapp/whatsapp-link.service.ts` | `eligibleCompanies` a partir do resolvedor (R25) |
| `backend/src/assistant/fiscal/nfse-followup.service.ts` | leitura da empresa sob contexto (R25) |
| `backend/src/emails/email-dispatch.service.ts` | checagens de empresa e vínculo como consultas avulsas sob contexto de job (R25) |
| `backend/src/crm/meeting-reminder.service.ts` | transação por candidato sob contexto de job (R25) |
| `backend/src/jobs/nfse-worker.service.ts` | processamento por item sob contexto de job (R25) |
| `backend/src/fiscal/accountant-xml-candidates.ts` (novo) | varredura mensal no pool `system` (R25, R29) |
| `backend/src/fiscal/accountant-xml-delivery.service.ts` | usa a varredura nova; processamento por candidato sob contexto (R25) |
| `backend/src/crm/form-submission.service.ts` | resolvedor por slug e contexto `public` com a empresa (R25) |
| `backend/tests/rls/links-seed.ts` (novo) | matriz da Spec 01, seção 6 |
| `backend/tests/rls/links-definers.test.ts` (novo) | T-L3 |
| `backend/tests/rls/links-policies.test.ts` (novo) | T-L1, T-L2, T-L9 (banco) |
| `backend/tests/rls/links-paths.test.ts` (novo) | T-L5, T-L9 e T-L10 pelos serviços e pelo HTTP |
| `backend/tests/rls/company-limit.test.ts` (novo) | T-L7 |
| `backend/tests/rls/links-entrypoints.test.ts` (novo) | R25 por ponto de entrada (parte da T-L6) |
| `backend/tests/rls/links-plans.test.ts` (novo) e `plans/links/` | T-F7 com volume |
| `backend/tests/helpers/crm-test-env.ts` | helper `adminContextDatabaseOf` (Tarefa 18) |
| `backend/tests/rls/plan-capture.ts` | acréscimo de `unboundedScans` e `compareUnbounded` (T-F7) |
| `backend/tests/rls/tenant-context.test.ts`, `catalog.ts`, `catalog-check.ts`, `migrations-owner.test.ts`, `source-rules.test.ts`, `rls-plans.test.ts` | R1 a R3, R28, T-L4, T-L7d, T-L8, R29, F7 |

---

# Etapa E0: pré-condição e conferência do estado da 00

### Tarefa 0: conferir o código real da 00 e a linha de base

**Arquivos:** nenhum de código. Preencha o "Registro da conferência E0", que fica no fim deste Plan (Parte 3).

- [ ] **Passo 1: migrations.** Rode `ls backend/database/drizzle`.
  - Esperado: a última é `0082_rls_pilot.sql`, e não existe `0083`.
  - Se for diferente, anote o próximo número livre. Ele substitui `0083` em todo o Plan.

- [ ] **Passo 2: API da 00.** Rode:

```powershell
git grep -n -E "export (async )?(function|const|type|class) (runWithContext|contextSql|currentContext|TenantContext|contextualClient|DatabaseService|SystemDatabaseService|tenantContextOf|contextFromRequest)\b" -- backend/src
git grep -n -E "export (async )?(function|const|type) (asUser|asCompany|withContext|companyContext|expectPgError|catalogProblems|RLS_CATALOG|RlsMode|capturingClient|planOf|planAsApp|policyInIndexCond|appDatabaseOf|roleClientsOf|createContext|createHttpApp|createTestDatabase|seedCompany)\b" -- backend/tests
```

  Esperado: um resultado para cada nome. Confira também:
  - `runWithContext` chama o `then` dentro do próprio contexto;
  - `contextSql` devolve **um** texto com os `SET LOCAL` separados por `;`;
  - `createContext` e `createHttpApp` aceitam `HarnessOptions` como último parâmetro;
  - `source-rules.test.ts` tem `SYSTEM_ALLOWLIST`.

  Nome diferente com o mesmo papel: anote no registro e use o nome real em todas as tarefas. Semântica diferente: **pare** e acione o Arquiteto com a saída.

- [ ] **Passo 3: linha de base da suíte.**
  - `npm run backend:test`. Esperado: verde, como no fim do Plan 00. Anote o número de testes.
  - `npm run backend:typecheck`. Esperado: verde.

- [ ] **Passo 4: quem tem mais de 10 vínculos ativos (R23; Spec, seção 7).**

```powershell
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select user_id, count(*) as vinculos from company_users where status = 'ACTIVE' group by user_id having count(*) > 10 order by 2 desc"
```

  Anote o resultado no registro. É informativo: não muda nenhuma tarefa, porque a R23 preserva o acesso existente.

- [ ] **Passo 5:** a sessão principal confere o registro antes da E1.

---

# Etapa E1: contexto e migration (R1 a R8, R28, T-L1 a T-L4)

### Tarefa 1: `accountIds` no contexto e o 4º `SET LOCAL` (R1, R2, R3)

**Arquivos:**
- Modificar: `backend/src/database/tenant-context.ts`.
- Teste: `backend/tests/rls/tenant-context.test.ts`.

- [ ] **Passo 1: testes que falham.** Acrescente ao fim de `tenant-context.test.ts`. Se faltarem, inclua `randomUUID` de `node:crypto` e `contextSql`, `currentContext` e `runWithContext` de `../../src/database/tenant-context.js` nos imports.

```ts
describe('Spec 01: contratações no contexto (R1 a R3)', () => {
  const user = randomUUID(), company = randomUUID(), account = randomUUID(), other = randomUUID();

  it('accountIds ausente vira []', () => {
    expect(runWithContext({ kind: 'user', userId: user, companyIds: [] }, () => currentContext()?.accountIds)).toEqual([]);
  });
  it('job só com contratação vale; job sem empresa e sem contratação, não', () => {
    expect(runWithContext({ kind: 'job', userId: null, companyIds: [], accountIds: [account] }, () => currentContext()?.accountIds)).toEqual([account]);
    expect(() => runWithContext({ kind: 'job', userId: null, companyIds: [] }, () => 1)).toThrow();
  });
  it('public vazio vale (só para os resolvedores DEFINER)', () => {
    expect(runWithContext({ kind: 'public', userId: null, companyIds: [] }, () => currentContext()?.kind)).toBe('public');
  });
  it('no máximo 1 contratação', () => {
    expect(() => runWithContext({ kind: 'user', userId: user, companyIds: [], accountIds: [account, other] }, () => 1)).toThrow();
  });
  it('contratação inválida não passa', () => {
    expect(() => runWithContext({ kind: 'user', userId: user, companyIds: [], accountIds: ['x'] }, () => 1)).toThrow();
    expect(() => contextSql({ kind: 'user', userId: user, companyIds: [], accountIds: ["x'; reset all; --"] })).toThrow('rls_context_invalid');
  });
  it('contextSql aplica os 4 SET LOCAL num só comando', () => {
    expect(contextSql({ kind: 'job', userId: null, companyIds: [company], accountIds: [account] })).toBe(
      `set local app.context = 'job'; set local app.user_id = ''; set local app.company_ids = '{${company}}'; set local app.account_ids = '{${account}}'`);
    expect(contextSql({ kind: 'user', userId: user, companyIds: [] })).toBe(
      `set local app.context = 'user'; set local app.user_id = '${user}'; set local app.company_ids = '{}'; set local app.account_ids = '{}'`);
  });
  it('o contexto congela as contratações', () => {
    const ids = runWithContext({ kind: 'user', userId: user, companyIds: [], accountIds: [account] }, () => currentContext()!.accountIds);
    expect(Object.isFrozen(ids)).toBe(true);
  });
});
```

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/tenant-context.test.ts`. Esperado: FAIL nos casos novos.
  - Se algum teste antigo da 00 afirmar que `public` com `companyIds: []` é recusado, troque a expectativa dele para `job`. A regra mudou na R1.
  - Se algum teste antigo comparar o texto exato do `contextSql` com 3 `SET LOCAL`, acrescente ao esperado `; set local app.account_ids = '{}'`.

- [ ] **Passo 3: implementação.** Em `tenant-context.ts`, substitua o tipo, o schema e `runWithContext`:

```ts
/**
 * Quem pede, para quais empresas e para qual contratação (Spec mestra 3.2; Spec 01, R1 a R4).
 * Empresas só de resolveMemberships, resolvedor ou linha reservada (I5). Contratações só das origens da R4 da Spec 01.
 */
export type TenantContext = Readonly<{
  kind: 'user' | 'job' | 'public';
  userId: string | null;
  companyIds: readonly string[];
  accountIds?: readonly string[];
}>;

/** Teto técnico (Spec 01, R3). O limite de negócio é MAX_COMPANIES_PER_USER, em permissions/company-limit.ts. */
export const MAX_CONTEXT_COMPANIES = 50;
export const MAX_CONTEXT_ACCOUNTS = 1;

const storage = new AsyncLocalStorage<TenantContext>();
const contextSchema = z.object({
  kind: z.enum(['user', 'job', 'public']),
  userId: z.uuid().nullable(),
  companyIds: z.array(z.uuid()).max(MAX_CONTEXT_COMPANIES),
  accountIds: z.array(z.uuid()).max(MAX_CONTEXT_ACCOUNTS).default([]),
})
  // R1: sem empresa e sem contratação só para user e public (public vazio existe só para os resolvedores DEFINER).
  .refine((c) => c.kind !== 'job' || c.companyIds.length > 0 || c.accountIds.length > 0, 'Contexto de job exige empresa ou contratação')
  .refine((c) => c.kind !== 'user' || c.userId !== null, 'Contexto de usuário exige userId')
  .refine((c) => new Set(c.companyIds).size === c.companyIds.length, 'Empresas repetidas')
  .refine((c) => new Set(c.accountIds).size === c.accountIds.length, 'Contratações repetidas');
```

  No corpo de `runWithContext`, troque a linha do `storage.run` por:

```ts
  return storage.run(Object.freeze({ ...parsed, companyIds: Object.freeze([...parsed.companyIds]), accountIds: Object.freeze([...parsed.accountIds]) }), () => {
```

  Em `contextSql`:
  - depois de `const source = context.companyIds;`, acrescente `const accountSource = context.accountIds ?? [];`;
  - depois de `const ids = Array.from(source, (id) => uuid(id));`, acrescente `const accounts = Array.from(accountSource, (id) => uuid(id));`;
  - troque o `return` por:

```ts
  return `set local app.context = '${kind}'; set local app.user_id = '${user}'; set local app.company_ids = '{${ids.join(',')}}'; set local app.account_ids = '{${accounts.join(',')}}'`;
```

  Atualize o comentário de `contextSql` de "três SET LOCAL" para "quatro SET LOCAL".

- [ ] **Passo 4:** rode o teste. Esperado: PASS em tudo. Depois, rode estes três; o esperado é verde, porque `app.account_ids` ainda não é lido por nenhuma função:
  - `npm run test -w @gestaonf/api -- tests/rls/contextual-client.test.ts`;
  - `npm run test -w @gestaonf/api -- tests/rls/source-rules.test.ts`;
  - `npm run backend:typecheck`.

### Tarefa 2: semente da matriz e testes das funções DEFINER (T-L3)

**Arquivos:**
- Criar: `backend/tests/rls/links-seed.ts` e `backend/tests/rls/links-definers.test.ts`.

- [ ] **Passo 1: semente** (Spec, seção 6)

```ts
// backend/tests/rls/links-seed.ts
import { randomUUID } from 'node:crypto';
import * as s from '@gestaonf/database/schema';
import { seedCompany, type TestDb } from '../helpers/crm-test-env.js';

/**
 * Matriz da Spec 01 (seção 6), gravada pelo administrador (sem RLS):
 * contratação A (titular OA) com A1 ativa e A2 inativa; contratação B (titular U) com B1;
 * U colaborador só de A1; V colaborador de A2.
 */
export async function seedLinks(db: TestDb) {
  const a = await seedCompany(db, 'Empresa A1');
  const [a2] = await db.insert(s.companies).values({ accountId: a.accountId, tradeName: 'Empresa A2', status: 'INACTIVE' }).returning({ id: s.companies.id });
  await db.insert(s.companyUsers).values({ companyId: a2.id, userId: a.ownerId, role: 'OWNER' });
  const b = await seedCompany(db, 'Empresa B1');
  const u = b.ownerId;
  await db.insert(s.companyUsers).values({ companyId: a.companyId, userId: u, role: 'COLLABORATOR' });
  await db.insert(s.accountMembers).values({ accountId: a.accountId, userId: u, roleLabel: 'COLLABORATOR', permissions: [] });
  const [v] = await db.insert(s.users).values({ name: 'V', email: `${randomUUID()}@example.test`, emailVerifiedAt: new Date() }).returning({ id: s.users.id });
  await db.insert(s.companyUsers).values({ companyId: a2.id, userId: v.id, role: 'COLLABORATOR' });
  await db.insert(s.accountMembers).values({ accountId: a.accountId, userId: v.id, roleLabel: 'COLLABORATOR', permissions: [] });
  return { accountA: a.accountId, accountB: b.accountId, ownerA: a.ownerId, u, v: v.id, a1: a.companyId, a2: a2.id, b1: b.companyId };
}

export type LinksMatrix = Awaited<ReturnType<typeof seedLinks>>;

/** Formulário mínimo para o resolvedor público. */
export async function seedForm(db: TestDb, companyId: string, ownerId: string, slug: string, deleted = false) {
  const [form] = await db.insert(s.crmForms).values({
    companyId, name: 'Campanha', slug, fields: [], commandNamespace: 'teste', idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64),
    createdByUserId: ownerId, updatedByUserId: ownerId, ...(deleted ? { deletedAt: new Date(), deletedByUserId: ownerId } : {}), // crm_forms_deleted_chk: os dois juntos
  }).returning({ id: s.crmForms.id });
  return form.id;
}
```

  Se o typecheck pedir mais colunas obrigatórias em `crmForms`, copie as de `backend/tests/crm-forms-drop-help-migration.test.ts:27` (função `row`).

- [ ] **Passo 2: testes que falham** (R5 a R7, T-L3)

```ts
// backend/tests/rls/links-definers.test.ts
import { createHash, randomBytes } from 'node:crypto';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextualClient } from '../../src/database/contextual-client.js';
import { runWithContext, type TenantContext } from '../../src/database/tenant-context.js';
import { createTestDatabase, roleClientsOf } from '../helpers/crm-test-env.js';
import { seedInvitation } from '../helpers/users-test-kit.js';
import { seedForm, seedLinks, type LinksMatrix } from './links-seed.js';
import { expectPgError } from './pg-error.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: Sql;
let m: LinksMatrix;
const user = (userId: string): TenantContext => ({ kind: 'user', userId, companyIds: [] });
const pub: TenantContext = { kind: 'public', userId: null, companyIds: [] };
const run = (ctx: TenantContext, query: string, params: unknown[] = []) => runWithContext(ctx, () => app.unsafe(query, params as never[]));

beforeAll(async () => {
  env = await createTestDatabase('rls_links_definers');
  await env.migrate();
  m = await seedLinks(env.db);
  app = contextualClient(roleClientsOf(env.db).appClient);
}, 90_000);
afterAll(async () => { await env?.drop(); });

describe('R5: funções de contexto sem erro com conjunto vazio', () => {
  it('devolvem {} no contexto só de usuário e dão erro sem contexto', async () => {
    expect(await run(user(m.u), 'select public.app_company_ids_or_empty() as c, public.app_account_ids() as a')).toEqual([{ c: [], a: [] }]);
    await expectPgError(app.unsafe('select public.app_account_ids()'), '42501', 'rls_context_missing');
  });
});

describe('T-L3: app_user_memberships', () => {
  it('devolve todos os vínculos do usuário do contexto, com os estados', async () => {
    expect(await run(user(m.ownerA), 'select company_id, account_id, link_active, company_active from public.app_user_memberships() order by company_active desc')).toEqual([
      { company_id: m.a1, account_id: m.accountA, link_active: true, company_active: true },
      { company_id: m.a2, account_id: m.accountA, link_active: true, company_active: false },
    ]);
    const rows = await run(user(m.u), 'select company_id from public.app_user_memberships()');
    expect(rows.map((r) => r.company_id).sort()).toEqual([m.a1, m.b1].sort());
  });
  it('nunca traz vínculo de outro usuário; public devolve vazio; sem contexto dá erro', async () => {
    expect((await run(user(m.v), 'select company_id from public.app_user_memberships()')).map((r) => r.company_id)).toEqual([m.a2]);
    expect(await run(pub, 'select * from public.app_user_memberships()')).toEqual([]);
    await expectPgError(app.unsafe('select * from public.app_user_memberships()'), '42501', 'rls_context_missing');
  });
  it('só as colunas do contrato', async () => {
    const [row] = await run(user(m.v), 'select * from public.app_user_memberships()');
    expect(Object.keys(row).sort()).toEqual(['account_id', 'company_active', 'company_id', 'link_active']);
  });
});

describe('T-L3: app_user_company_count', () => {
  it('conta vínculos ACTIVE em qualquer status de empresa e devolve só o número', async () => {
    expect(await run(pub, 'select public.app_user_company_count($1) as n', [m.v])).toEqual([{ n: 1 }]);
    expect(await run(user(m.u), 'select public.app_user_company_count($1) as n', [m.u])).toEqual([{ n: 2 }]);
    expect(await run(pub, 'select public.app_user_company_count($1) as n', ['00000000-0000-4000-8000-000000000000'])).toEqual([{ n: 0 }]);
  });
  it('sem contexto dá erro', async () => {
    await expectPgError(app.unsafe('select public.app_user_company_count($1)', [m.u]), '42501', 'rls_context_missing');
  });
});

describe('T-L3: app_resolve_invitation', () => {
  it('resolve pelo hash, sem listar e sem colunas extras', async () => {
    const token = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    const invite = await seedInvitation(env.db, { accountId: m.accountA, ownerId: m.ownerA }, { name: 'Pessoa', email: 'pessoa@example.test', companyIds: [m.a1] });
    await env.client.unsafe('update user_invitations set token_hash = $1 where id = $2', [hash, invite.id]);
    expect(await run(pub, 'select * from public.app_resolve_invitation($1)', [hash])).toEqual([{ invitation_id: invite.id, account_id: m.accountA }]);
    expect(await run(pub, 'select * from public.app_resolve_invitation($1)', ['0'.repeat(64)])).toEqual([]);
    expect(await run(pub, 'select * from public.app_resolve_invitation($1)', [''])).toEqual([]);
    await expectPgError(app.unsafe('select * from public.app_resolve_invitation($1)', [hash]), '42501', 'rls_context_missing');
  });
});

describe('T-L3: app_resolve_public_form', () => {
  it('resolve slug ativo; excluído ou inexistente devolve vazio', async () => {
    const formId = await seedForm(env.db, m.a1, m.ownerA, 'contato-a1');
    await seedForm(env.db, m.a1, m.ownerA, 'excluido-a1', true);
    expect(await run(pub, 'select * from public.app_resolve_public_form($1)', ['contato-a1'])).toEqual([{ form_id: formId, company_id: m.a1 }]);
    expect(await run(pub, 'select * from public.app_resolve_public_form($1)', ['excluido-a1'])).toEqual([]);
    expect(await run(pub, 'select * from public.app_resolve_public_form($1)', ['%'])).toEqual([]);
    await expectPgError(app.unsafe('select * from public.app_resolve_public_form($1)', ['contato-a1']), '42501', 'rls_context_missing');
  });
});

describe('R7: execução só para gestaonf_app', () => {
  it('PUBLIC não executa as 6 funções', async () => {
    const rows = await env.client.unsafe(`select p.proname, has_function_privilege('public', p.oid, 'EXECUTE') as pub,
        has_function_privilege('gestaonf_app', p.oid, 'EXECUTE') as app, p.prosecdef as definer
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('app_company_ids_or_empty','app_account_ids','app_user_memberships','app_user_company_count','app_resolve_invitation','app_resolve_public_form')
      order by 1`);
    expect(rows).toEqual([
      { proname: 'app_account_ids', pub: false, app: true, definer: false },
      { proname: 'app_company_ids_or_empty', pub: false, app: true, definer: false },
      { proname: 'app_resolve_invitation', pub: false, app: true, definer: true },
      { proname: 'app_resolve_public_form', pub: false, app: true, definer: true },
      { proname: 'app_user_company_count', pub: false, app: true, definer: true },
      { proname: 'app_user_memberships', pub: false, app: true, definer: true },
    ]);
  });
});
```

  A semente `seedLinks` gera e-mails aleatórios. O convite usa `pessoa@example.test` só neste banco temporário.

- [ ] **Passo 3:** `npm run test -w @gestaonf/api -- tests/rls/links-definers.test.ts`. Esperado: FAIL, porque as funções não existem (`42883`).

### Tarefa 3: migration 0083 (R5 a R8) e testes de policy (T-L1, T-L2, T-L9 no banco)

**Arquivos:**
- Criar: `backend/database/drizzle/0083_rls_links.sql` (via drizzle-kit) e `backend/tests/rls/links-policies.test.ts`.

- [ ] **Passo 1: testes de policy que falham**

```ts
// backend/tests/rls/links-policies.test.ts
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextualClient } from '../../src/database/contextual-client.js';
import { runWithContext, type TenantContext } from '../../src/database/tenant-context.js';
import { createTestDatabase, roleClientsOf } from '../helpers/crm-test-env.js';
import { seedLinks, type LinksMatrix } from './links-seed.js';
import { expectPgError, pgError } from './pg-error.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: Sql;
let m: LinksMatrix;
const run = (ctx: TenantContext, query: string, params: unknown[] = []) => runWithContext(ctx, () => app.unsafe(query, params as never[]));
const ids = async (ctx: TenantContext, query: string) => (await run(ctx, query)).map((r) => Object.values(r).join(':')).sort();
const TABLES = ['companies', 'company_users', 'accounts', 'account_members', 'account_subscriptions'] as const;

let ctx: Record<'uA1' | 'uB1' | 'ownerA' | 'uOnly' | 'jobA1' | 'publicA', TenantContext>;

beforeAll(async () => {
  env = await createTestDatabase('rls_links_policies');
  await env.migrate();
  m = await seedLinks(env.db);
  app = contextualClient(roleClientsOf(env.db).appClient);
  ctx = {
    uA1: { kind: 'user', userId: m.u, companyIds: [m.a1] },
    uB1: { kind: 'user', userId: m.u, companyIds: [m.b1] },
    ownerA: { kind: 'user', userId: m.ownerA, companyIds: [], accountIds: [m.accountA] },
    uOnly: { kind: 'user', userId: m.u, companyIds: [] },
    jobA1: { kind: 'job', userId: null, companyIds: [m.a1] },
    publicA: { kind: 'public', userId: null, companyIds: [], accountIds: [m.accountA] },
  };
}, 90_000);
afterAll(async () => { await env?.drop(); });

describe('T-L1: leitura por contexto (R8)', () => {
  it('companies', async () => {
    const q = 'select id from companies';
    expect(await ids(ctx.uA1, q)).toEqual([m.a1]);
    expect(await ids(ctx.uB1, q)).toEqual([m.b1]);
    expect(await ids(ctx.ownerA, q)).toEqual([m.a1, m.a2].sort());
    expect(await ids(ctx.uOnly, q)).toEqual([]);
    expect(await ids(ctx.jobA1, q)).toEqual([m.a1]);
    expect(await ids(ctx.publicA, q)).toEqual([m.a1, m.a2].sort());
  });
  it('company_users', async () => {
    const q = 'select company_id, user_id from company_users';
    expect(await ids(ctx.uA1, q)).toEqual([`${m.a1}:${m.ownerA}`, `${m.a1}:${m.u}`].sort());
    expect(await ids(ctx.ownerA, q)).toEqual([`${m.a1}:${m.ownerA}`, `${m.a1}:${m.u}`, `${m.a2}:${m.ownerA}`, `${m.a2}:${m.v}`].sort());
    expect(await ids(ctx.uOnly, q)).toEqual([]);
  });
  it('accounts e account_subscriptions', async () => {
    for (const q of ['select id from accounts', 'select account_id from account_subscriptions']) {
      expect(await ids(ctx.uA1, q)).toEqual([m.accountA, m.accountB].sort()); // A pela empresa do contexto; B porque U é titular
      expect(await ids(ctx.uOnly, q)).toEqual([m.accountB]);
      expect(await ids(ctx.ownerA, q)).toEqual([m.accountA]);
      expect(await ids(ctx.jobA1, q)).toEqual([m.accountA]);
    }
  });
  it('account_members: colaborador vê só a própria linha; titular no contexto de contratação vê todas', async () => {
    const q = 'select account_id, user_id from account_members';
    expect(await ids(ctx.uA1, q)).toEqual([`${m.accountA}:${m.u}`]);
    expect(await ids(ctx.ownerA, q)).toEqual([`${m.accountA}:${m.u}`, `${m.accountA}:${m.v}`].sort());
    expect(await ids(ctx.uOnly, q)).toEqual([]);
    expect(await ids(ctx.jobA1, q)).toEqual([]);
  });
});

describe('T-L1: escrita por contexto (R8)', () => {
  it('colaborador não grava em contratação, assinatura nem membros', async () => {
    expect(await run(ctx.uA1, 'update accounts set name = name where id = $1 returning id', [m.accountA])).toHaveLength(0);
    expect(await run(ctx.uA1, 'update account_subscriptions set version = version where account_id = $1 returning account_id', [m.accountA])).toHaveLength(0);
    expect(await run(ctx.uA1, 'update account_members set version = version where account_id = $1 returning user_id', [m.accountA])).toHaveLength(0);
    await expectPgError(run(ctx.uA1, `insert into account_members (account_id, user_id, role_label, permissions) values ($1, $2, 'COLLABORATOR', '{}')`, [m.accountA, m.ownerA]), '42501');
  });
  it('titular no contexto de contratação grava membros; DELETE nas 3 tabelas de contratação não afeta nada', async () => {
    expect(await run(ctx.ownerA, 'update account_members set version = version where account_id = $1 returning user_id', [m.accountA])).toHaveLength(2);
    for (const t of ['accounts', 'account_subscriptions', 'account_members']) {
      expect(await run(ctx.ownerA, `delete from ${t} returning 1`)).toHaveLength(0);
    }
  });
  it('empresa e vínculo fora do contexto violam o WITH CHECK', async () => {
    await expectPgError(run(ctx.uA1, `insert into companies (account_id, trade_name) values ($1, 'Intrusa')`, [m.accountB]), '42501');
    await expectPgError(run(ctx.uA1, `insert into company_users (company_id, user_id, role) values ($1, $2, 'COLLABORATOR')`, [m.a2, m.u]), '42501');
    expect(await run(ctx.ownerA, `insert into companies (account_id, trade_name) values ($1, 'Nova A3') returning id`, [m.accountA])).toHaveLength(1);
  });
  it('contratação e assinatura só são gravadas por job com a contratação (R19); o titular só trava', async () => {
    const ownerOnly: TenantContext = { kind: 'user', userId: m.ownerA, companyIds: [] };
    const jobA: TenantContext = { kind: 'job', userId: null, companyIds: [], accountIds: [m.accountA] };
    const lock = 'select a.id from accounts a join account_subscriptions s on s.account_id = a.id where a.id = $1 for update of a, s';
    for (const c of [ctx.ownerA, ownerOnly]) {
      await expectPgError(run(c, 'update accounts set name = name where id = $1', [m.accountA]), '42501');
      await expectPgError(run(c, 'update account_subscriptions set version = version where account_id = $1', [m.accountA]), '42501');
      expect(await run(c, lock, [m.accountA])).toHaveLength(1);
    }
    expect(await run(jobA, 'update accounts set name = name where id = $1 returning id', [m.accountA])).toHaveLength(1);
    expect(await run(jobA, 'update account_subscriptions set version = version where account_id = $1 returning account_id', [m.accountA])).toHaveLength(1);
    // Contexto de empresa não trava a contratação: o FOR UPDATE usa o USING da policy de UPDATE (nenhum caminho faz isso hoje).
    expect(await run(ctx.uA1, lock, [m.accountA])).toHaveLength(0);
  });
  it('a empresa não muda de contratação, em nenhum papel', async () => {
    const other = await seedCompany(env.db, 'Empresa C');
    await expectPgError(run(ctx.uA1, 'update companies set account_id = $1 where id = $2', [other.accountId, m.a1]), '23514', 'companies_account_immutable');
    await expectPgError(roleClientsOf(env.db).systemClient.unsafe('update companies set account_id = $1 where id = $2', [other.accountId, m.a1]), '23514', 'companies_account_immutable');
    expect(await run(ctx.uA1, 'update companies set trade_name = trade_name, account_id = account_id where id = $1 returning id', [m.a1])).toHaveLength(1);
  });
  it('titular trava a própria contratação no contexto só de usuário', async () => {
    const owner: TenantContext = { kind: 'user', userId: m.ownerA, companyIds: [] };
    expect(await run(owner, 'select id from accounts where id = $1 for update', [m.accountA])).toHaveLength(1);
  });
});

describe('T-L1: sem contexto e papel system', () => {
  it('sem contexto, as 5 tabelas dão erro', async () => {
    for (const t of TABLES) await expectPgError(app.unsafe(`select 1 from ${t} limit 1`), '42501', 'rls_context_missing');
  });
  it('o system vê tudo', async () => {
    const [row] = await roleClientsOf(env.db).systemClient.unsafe('select count(*)::int as n from companies where id = any($1::uuid[])', [[m.a1, m.a2, m.b1]]);
    expect(row.n).toBe(3);
  });
});

describe('T-L2: sem recursão de policy', () => {
  it('SELECT e FOR UPDATE nas 5 tabelas, em todos os contextos, sem 42P17', async () => {
    for (const c of Object.values(ctx)) for (const t of TABLES) for (const suffix of ['', ' for update']) {
      try { await run(c, `select 1 from ${t} limit 1${suffix}`); } catch (error) { expect(pgError(error).code).not.toBe('42P17'); }
    }
  });
  it('companies não cita tabela; nenhuma das 5 cita users', async () => {
    const rows = await env.client.unsafe(`select tablename, coalesce(qual, '') || ' ' || coalesce(with_check, '') as expr from pg_policies
      where schemaname = 'public' and tablename = any($1::text[])`, [[...TABLES]]);
    for (const row of rows) {
      expect(row.expr).not.toMatch(/\busers\b/);
      if (row.tablename === 'companies') expect(row.expr).not.toMatch(/\b(accounts|company_users|account_members|account_subscriptions)\b/);
    }
  });
});

describe('T-L9: entre contratações, no banco', () => {
  it('U no contexto de A1 não chega a A2 nem a V', async () => {
    expect(await run(ctx.uA1, 'select 1 from companies where id = $1', [m.a2])).toHaveLength(0);
    expect(await run(ctx.uA1, 'select 1 from company_users where user_id = $1', [m.v])).toHaveLength(0);
    expect(await run(ctx.uA1, 'select 1 from account_members where user_id = $1', [m.v])).toHaveLength(0);
  });
});
```

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/links-policies.test.ts`. Esperado: FAIL, porque sem RLS o contexto não filtra.

- [ ] **Passo 3: gerar a migration vazia.**
  - Confira `ls backend/database/drizzle`.
  - Rode `npm run db:generate -w backend/database -- --custom --name=rls_links`.
  - Esperado: `backend/database/drizzle/0083_rls_links.sql` vazio, mais o snapshot e a entrada no journal.

- [ ] **Passo 4: conteúdo da 0083.** Substitua o arquivo por:

```sql
-- Spec RLS 01 (R5 a R8): funções de contexto, funções DEFINER, policy do dono e policies das 5 tabelas de vínculo.
-- Ordem sem ciclo (R8): companies é a base e não cita tabela; as outras citam só companies ou accounts; nenhuma cita users.

CREATE FUNCTION public.app_company_ids_or_empty() RETURNS uuid[]
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN COALESCE(NULLIF(current_setting('app.company_ids', true), ''), '{}')::uuid[];
END $$;
--> statement-breakpoint
CREATE FUNCTION public.app_account_ids() RETURNS uuid[]
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN COALESCE(NULLIF(current_setting('app.account_ids', true), ''), '{}')::uuid[];
END $$;
--> statement-breakpoint
-- Bootstrap do resolvedor (R7, R9): vínculos do usuário do contexto, inclusive inativos (fallback 403/404 da R14).
CREATE FUNCTION public.app_user_memberships()
RETURNS TABLE (company_id uuid, account_id uuid, link_active boolean, company_active boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE v_user uuid := public.app_user_id();
BEGIN
  RETURN QUERY SELECT cu.company_id, c.account_id, cu.status = 'ACTIVE', c.status = 'ACTIVE'
    FROM public.company_users cu JOIN public.companies c ON c.id = cu.company_id
    WHERE cu.user_id = v_user ORDER BY cu.company_id;
END $$;
--> statement-breakpoint
-- Limite de 10 (R7, R20): vínculos ACTIVE do usuário em todas as contratações, em qualquer status de empresa. Só o número.
CREATE FUNCTION public.app_user_company_count(p_user_id uuid) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN (SELECT count(*)::int FROM public.company_users cu WHERE cu.user_id = p_user_id AND cu.status = 'ACTIVE');
END $$;
--> statement-breakpoint
-- Aceite de convite (R7, R16). Status e validade são conferidos no TS, sob trava. O cast mantém o índice único de token_hash.
CREATE FUNCTION public.app_resolve_invitation(p_token_hash text)
RETURNS TABLE (invitation_id uuid, account_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN QUERY SELECT ui.id, ui.account_id FROM public.user_invitations ui WHERE ui.token_hash = p_token_hash::char(64) LIMIT 1;
END $$;
--> statement-breakpoint
-- Formulário público (R7, R25; exceção 1 da Spec 04 antecipada, D1).
CREATE FUNCTION public.app_resolve_public_form(p_slug text)
RETURNS TABLE (form_id uuid, company_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN QUERY SELECT f.id, f.company_id FROM public.crm_forms f WHERE f.slug = p_slug AND f.deleted_at IS NULL LIMIT 1;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_company_ids_or_empty() FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_account_ids() FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_user_memberships() FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_user_company_count(uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_resolve_invitation(text) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_resolve_public_form(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_company_ids_or_empty(), public.app_account_ids(), public.app_user_memberships(),
  public.app_user_company_count(uuid), public.app_resolve_invitation(text), public.app_resolve_public_form(text) TO gestaonf_app;
--> statement-breakpoint
-- R6 (D7): com FORCE, o dono também passa pelo RLS; as funções DEFINER leem estas tabelas como dono.
DO $$
DECLARE t text; o text;
BEGIN
  FOREACH t IN ARRAY ARRAY['companies', 'company_users'] LOOP
    SELECT pg_get_userbyid(c.relowner) INTO o FROM pg_class c WHERE c.oid = ('public.' || t)::regclass;
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO %I USING (true)', t || '_owner_definer', t, o);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE POLICY companies_app ON public.companies FOR ALL TO gestaonf_app
  USING (id = ANY ((SELECT public.app_company_ids_or_empty())::uuid[]) OR account_id = ANY ((SELECT public.app_account_ids())::uuid[]))
  WITH CHECK (id = ANY ((SELECT public.app_company_ids_or_empty())::uuid[]) OR account_id = ANY ((SELECT public.app_account_ids())::uuid[]));
--> statement-breakpoint
CREATE POLICY companies_system ON public.companies FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
--> statement-breakpoint
-- R8: o WITH CHECK de companies não pode citar accounts; a troca de contratação é recusada aqui, em todos os papéis.
CREATE FUNCTION public.companies_account_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'companies_account_immutable' USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
CREATE TRIGGER companies_account_immutable BEFORE UPDATE OF account_id ON public.companies FOR EACH ROW
  WHEN (NEW.account_id IS DISTINCT FROM OLD.account_id) EXECUTE FUNCTION public.companies_account_immutable();
--> statement-breakpoint
CREATE POLICY company_users_app ON public.company_users FOR ALL TO gestaonf_app
  USING (company_id = ANY ((SELECT public.app_company_ids_or_empty())::uuid[])
    OR company_id IN (SELECT c.id FROM public.companies c WHERE c.account_id = ANY ((SELECT public.app_account_ids())::uuid[])))
  WITH CHECK (company_id = ANY ((SELECT public.app_company_ids_or_empty())::uuid[])
    OR company_id IN (SELECT c.id FROM public.companies c WHERE c.account_id = ANY ((SELECT public.app_account_ids())::uuid[])));
--> statement-breakpoint
CREATE POLICY company_users_system ON public.company_users FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY accounts_app ON public.accounts FOR SELECT TO gestaonf_app
  USING (owner_user_id = (SELECT public.app_user_id()) OR id = ANY ((SELECT public.app_account_ids())::uuid[])
    OR id IN (SELECT c.account_id FROM public.companies c));
--> statement-breakpoint
CREATE POLICY accounts_app_insert ON public.accounts FOR INSERT TO gestaonf_app
  WITH CHECK (owner_user_id = (SELECT public.app_user_id()) OR id = ANY ((SELECT public.app_account_ids())::uuid[]));
--> statement-breakpoint
-- USING com o titular: o FOR UPDATE do owner(..., lock) passa por ele. Gravação só em job com a contratação (R19).
CREATE POLICY accounts_app_update ON public.accounts FOR UPDATE TO gestaonf_app
  USING (owner_user_id = (SELECT public.app_user_id()) OR id = ANY ((SELECT public.app_account_ids())::uuid[]))
  WITH CHECK ((SELECT public.app_context_kind()) = 'job' AND id = ANY ((SELECT public.app_account_ids())::uuid[]));
--> statement-breakpoint
CREATE POLICY accounts_system ON public.accounts FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY account_subscriptions_app ON public.account_subscriptions FOR SELECT TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids())::uuid[])
    OR account_id IN (SELECT a.id FROM public.accounts a WHERE a.owner_user_id = (SELECT public.app_user_id()))
    OR account_id IN (SELECT c.account_id FROM public.companies c));
--> statement-breakpoint
CREATE POLICY account_subscriptions_app_insert ON public.account_subscriptions FOR INSERT TO gestaonf_app
  WITH CHECK (account_id = ANY ((SELECT public.app_account_ids())::uuid[])
    OR account_id IN (SELECT a.id FROM public.accounts a WHERE a.owner_user_id = (SELECT public.app_user_id())));
--> statement-breakpoint
-- USING com o titular: o FOR UPDATE do owner(..., lock) passa por ele. Gravação só em job com a contratação (R19).
CREATE POLICY account_subscriptions_app_update ON public.account_subscriptions FOR UPDATE TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids())::uuid[])
    OR account_id IN (SELECT a.id FROM public.accounts a WHERE a.owner_user_id = (SELECT public.app_user_id())))
  WITH CHECK ((SELECT public.app_context_kind()) = 'job' AND account_id = ANY ((SELECT public.app_account_ids())::uuid[]));
--> statement-breakpoint
CREATE POLICY account_subscriptions_system ON public.account_subscriptions FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY account_members_app ON public.account_members FOR SELECT TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids())::uuid[])
    OR (user_id = (SELECT public.app_user_id()) AND account_id IN (SELECT c.account_id FROM public.companies c)));
--> statement-breakpoint
CREATE POLICY account_members_app_insert ON public.account_members FOR INSERT TO gestaonf_app
  WITH CHECK (account_id = ANY ((SELECT public.app_account_ids())::uuid[]));
--> statement-breakpoint
CREATE POLICY account_members_app_update ON public.account_members FOR UPDATE TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids())::uuid[]))
  WITH CHECK (account_id = ANY ((SELECT public.app_account_ids())::uuid[]));
--> statement-breakpoint
CREATE POLICY account_members_system ON public.account_members FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.companies FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.company_users ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.company_users FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.accounts FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.account_subscriptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.account_subscriptions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.account_members ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.account_members FORCE ROW LEVEL SECURITY;
```

- [ ] **Passo 5:** rode `links-definers.test.ts` e `links-policies.test.ts`. Esperado: PASS em ambos.
  - Um caso de `links-policies` que falhar por expectativa de linha indica um defeito de policy. **Não ajuste o teste:** compare a policy com a tabela da R8 e reporte ao Arquiteto se a R8 e o teste divergirem.
  - Um `42P17` é um defeito de ordem (R8): reporte.

- [ ] **Passo 6:** `npm run db:check` sem erro. Depois, `npm run db:generate -w backend/database`. Esperado: "No schema changes" e nenhum arquivo novo; se aparecer, apague e reporte.

### Tarefa 4: catálogo F1 no modo `vinculos` e T-L4 com dono sem superusuário (R6, R28)

**Arquivos:**
- Modificar: `backend/tests/rls/catalog.ts`, `backend/tests/rls/catalog-check.ts` e `backend/tests/rls/migrations-owner.test.ts`.

- [ ] **Passo 1: catálogo.** Em `catalog.ts`:
  - troque `export type RlsMode = 'company';` por `export type RlsMode = 'company' | 'vinculos';`;
  - em `PROTECTED`, acrescente:

```ts
  // Spec 01 (R8, R28): policies por tabela, conferidas em catalog-check.ts (VINCULOS_POLICIES).
  companies: 'vinculos', company_users: 'vinculos', accounts: 'vinculos', account_members: 'vinculos', account_subscriptions: 'vinculos',
```

- [ ] **Passo 2: verificador.** Em `catalog-check.ts`:
  - na consulta `tables`, acrescente a coluna `pg_get_userbyid(c.relowner) as owner` e o campo `owner: string` no tipo;
  - acima de `catalogProblems`, acrescente:

```ts
/** Forma guardada em pg_policies (sem `public.`, via `canonical`) das policies da Spec 01, R8. Conferida pelo Revisor contra a R8. */
const CC = '( SELECT app_company_ids_or_empty() AS app_company_ids_or_empty)::uuid[]';
const CA = '( SELECT app_account_ids() AS app_account_ids)::uuid[]';
const ME = '( SELECT app_user_id() AS app_user_id)';
const COMPANIES = `((id = ANY (${CC})) OR (account_id = ANY (${CA})))`;
const COMPANY_USERS = `((company_id = ANY (${CC})) OR (company_id IN ( SELECT c.id FROM companies c WHERE (c.account_id = ANY (${CA})))))`;
const ACCOUNTS_READ = `((owner_user_id = ${ME}) OR (id = ANY (${CA})) OR (id IN ( SELECT c.account_id FROM companies c)))`;
const ACCOUNTS_WRITE = `((owner_user_id = ${ME}) OR (id = ANY (${CA})))`;
const SUBS_READ = `((account_id = ANY (${CA})) OR (account_id IN ( SELECT a.id FROM accounts a WHERE (a.owner_user_id = ${ME}))) OR (account_id IN ( SELECT c.account_id FROM companies c)))`;
// Implementação (12/12/2026): as constantes com subconsulta seguem a forma guardada no pg_policies do PG 17, com `\n   FROM` e `\n  WHERE`.
const SUBS_WRITE = `((account_id = ANY (${CA})) OR (account_id IN ( SELECT a.id FROM accounts a WHERE (a.owner_user_id = ${ME}))))`;
const MEMBERS_READ = `((account_id = ANY (${CA})) OR ((user_id = ${ME}) AND (account_id IN ( SELECT c.account_id FROM companies c))))`;
const MEMBERS_WRITE = `(account_id = ANY (${CA}))`;
const JOB = `( SELECT app_context_kind() AS app_context_kind) = 'job'::text`;
const ACCOUNTS_JOB_WRITE = `((${JOB}) AND (id = ANY (${CA})))`;
const SUBS_JOB_WRITE = `((${JOB}) AND (account_id = ANY (${CA})))`;

type ExpectedPolicy = { name: string; cmd: string; role: 'gestaonf_app' | 'gestaonf_system' | 'owner'; qual: string | null; check: string | null };
const system = (t: string): ExpectedPolicy => ({ name: `${t}_system`, cmd: 'ALL', role: 'gestaonf_system', qual: 'true', check: 'true' });
const ownerRead = (t: string): ExpectedPolicy => ({ name: `${t}_owner_definer`, cmd: 'SELECT', role: 'owner', qual: 'true', check: null });
const writes = (t: string, expr: string, updateCheck = expr): ExpectedPolicy[] => [
  { name: `${t}_app_insert`, cmd: 'INSERT', role: 'gestaonf_app', qual: null, check: expr },
  { name: `${t}_app_update`, cmd: 'UPDATE', role: 'gestaonf_app', qual: expr, check: updateCheck },
];

export const VINCULOS_POLICIES: Readonly<Record<string, readonly ExpectedPolicy[]>> = {
  companies: [{ name: 'companies_app', cmd: 'ALL', role: 'gestaonf_app', qual: COMPANIES, check: COMPANIES }, system('companies'), ownerRead('companies')],
  company_users: [{ name: 'company_users_app', cmd: 'ALL', role: 'gestaonf_app', qual: COMPANY_USERS, check: COMPANY_USERS }, system('company_users'), ownerRead('company_users')],
  accounts: [{ name: 'accounts_app', cmd: 'SELECT', role: 'gestaonf_app', qual: ACCOUNTS_READ, check: null }, ...writes('accounts', ACCOUNTS_WRITE, ACCOUNTS_JOB_WRITE), system('accounts')],
  account_subscriptions: [{ name: 'account_subscriptions_app', cmd: 'SELECT', role: 'gestaonf_app', qual: SUBS_READ, check: null }, ...writes('account_subscriptions', SUBS_WRITE, SUBS_JOB_WRITE), system('account_subscriptions')],
  account_members: [{ name: 'account_members_app', cmd: 'SELECT', role: 'gestaonf_app', qual: MEMBERS_READ, check: null }, ...writes('account_members', MEMBERS_WRITE), system('account_members')],
};

function vinculosProblems(table: string, owner: string, own: { name: string; roles: string[]; cmd: string; qual: string | null; check: string | null }[]): string[] {
  const expected = VINCULOS_POLICIES[table] ?? [];
  const problems: string[] = [];
  if (own.length !== expected.length) problems.push(`policies diferentes da R8 (Spec 01): ${table}`);
  for (const policy of expected) {
    const found = own.find((row) => row.name === policy.name);
    const role = policy.role === 'owner' ? owner : policy.role;
    if (!found || found.cmd !== policy.cmd || found.roles.join() !== role || canonical(found.qual) !== policy.qual || canonical(found.check) !== policy.check) {
      problems.push(`policy fora da R8: ${policy.name}`);
    }
  }
  return problems;
}
```

  No laço de `catalogProblems`, no ramo `else` (tabela protegida), envolva as checagens atuais de `_app` e `_system` em `if (entry.mode === 'company') { ... }` e acrescente:

```ts
      if (entry.mode === 'vinculos') problems.push(...vinculosProblems(entry.table, table.owner, own));
```

- [ ] **Passo 3: rodar o F1.** `npm run test -w @gestaonf/api -- tests/rls/rls-catalog.test.ts`. Esperado: PASS, com 8 protegidas no total. Antes, em `catalog.ts`, baixe `PENDING_LIMIT` de 89 para **84** (regra M4: menos as 5 tabelas) e, em `rls-catalog.test.ts`, troque a lista esperada de protegidas de 3 para 8 nomes (lacuna achada na implementação, 12/12/2026). Se ele falhar só em "policy fora da R8":
  1. Rode a consulta abaixo num banco migrado e compare a saída com as constantes:

```powershell
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select policyname, cmd, roles, qual, with_check from pg_policies where tablename in ('companies','company_users','accounts','account_members','account_subscriptions') order by 1"
```

     O banco `gestaonf` local só tem a 0083 depois do `predev` do Checkpoint E1. Antes disso, use o banco temporário do teste, pondo um `console.log` provisório em `catalogProblems`, e remova-o depois.
  2. Diferença só de formatação (parênteses, espaços, alias): ajuste a constante para o texto do banco.
  3. Diferença de **significado** (outro operador, outra tabela, outro ramo): não ajuste. Reporte ao Arquiteto.
  4. O Revisor confere as constantes finais contra a R8.

- [ ] **Passo 4: T-L4 no F8.** Em `migrations-owner.test.ts`:
  - acrescente o import `import { contextSql } from '../../src/database/tenant-context.js';`;
  - dentro do `try`, depois de `expect(await catalogProblems(inspector)).toEqual([]);`, acrescente:

```ts
      // T-L4 (Spec 01, R6): com FORCE e dono sem superusuário, as funções DEFINER enxergam as linhas pela policy _owner_definer.
      const [u] = await inspector.unsafe(`insert into users (name, email, email_verified_at) values ('Dono F8', 'f8-${name}@example.test', now()) returning id`);
      const [acc] = await inspector.unsafe(`insert into accounts (owner_user_id, name, status, request_key, request_hash) values ($1, 'F8', 'ACTIVE', 'f8', $2) returning id`, [u.id, '0'.repeat(64)]);
      const [co] = await inspector.unsafe(`insert into companies (account_id, trade_name) values ($1, 'Empresa F8') returning id`, [acc.id]);
      await inspector.unsafe(`insert into company_users (company_id, user_id, role) values ($1, $2, 'OWNER')`, [co.id, u.id]);
      const credentials = new URL(process.env.DATABASE_URL!);
      const appUrl = new URL(base); appUrl.username = credentials.username; appUrl.password = credentials.password; appUrl.pathname = `/${name}`;
      const appRole = postgres(appUrl.toString(), { max: 1, onnotice: () => {} });
      try {
        const rows = await appRole.begin(async (tx) => {
          await tx.unsafe(contextSql({ kind: 'user', userId: u.id, companyIds: [] }));
          return [
            ...(await tx.unsafe('select company_id from public.app_user_memberships()')),
            ...(await tx.unsafe('select public.app_user_company_count($1) as n', [u.id])),
          ];
        });
        expect(rows).toEqual([{ company_id: co.id }, { n: 1 }]);
      } finally { await appRole.end(); }
```

  O `inspector` conecta como administrador local (superusuário), por isso a semente passa pelo RLS. O `drop` do `finally` existente apaga o banco.

- [ ] **Passo 5:** `npm run test -w @gestaonf/api -- tests/rls/migrations-owner.test.ts`. Esperado: PASS.

  **Prova de que a R6 é necessária**, feita só para provar e depois desfeita: comente o bloco `DO $$ ... END $$;` da 0083 e rode de novo. Esperado: FAIL em T-L4 (`[]` no lugar da linha) e em F1. Restaure o bloco e rode de novo: PASS.

### Checkpoint E1

- [ ] Rode:
  - `npm run test -w @gestaonf/api -- tests/rls/tenant-context.test.ts tests/rls/contextual-client.test.ts tests/rls/links-definers.test.ts tests/rls/links-policies.test.ts tests/rls/rls-catalog.test.ts tests/rls/migrations-owner.test.ts tests/rls/rls-functions.test.ts tests/rls/rls-pilot-policies.test.ts`;
  - `npm run backend:typecheck`.

  Esperado: verde.
- [ ] **Não rode a suíte inteira nem o `backend:dev`.** Com a 0083, os caminhos ainda não adaptados (E2 a E4) falham com `42501`, como esperado (regra "Ordem segura").
- [ ] **Revisor:**
  - R1 a R8 e R28;
  - a 0083 contra a R8, linha por linha;
  - as constantes de `VINCULOS_POLICIES`;
  - nenhum teste ajustado para esconder um defeito de policy;
  - a prova da R6 feita e desfeita.

---

# Etapa E2: resolvedor e rotas só com `AccessGuard` (R9 a R12)

### Tarefa 5: bootstrap do resolvedor e `runAsMember` (R9, R10, T-L5)

**Arquivos:**
- Modificar: `backend/src/permissions/permission-resolver.ts`.
- Criar: `backend/tests/rls/links-paths.test.ts`.

- [ ] **Passo 1: testes que falham**

```ts
// backend/tests/rls/links-paths.test.ts
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as s from '@gestaonf/database/schema';
import type { DatabaseService } from '../../src/database/database.module.js';
import { runWithContext } from '../../src/database/tenant-context.js';
import { resolveMemberships } from '../../src/permissions/permission-resolver.js';
import { appDatabaseOf, createTestDatabase, seedCompany } from '../helpers/crm-test-env.js';
import { seedLinks, type LinksMatrix } from './links-seed.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let database: DatabaseService;
let m: LinksMatrix;
const companiesOf = (rows: { actor: { companyId: string } }[]) => rows.map((r) => r.actor.companyId).sort();

beforeAll(async () => {
  env = await createTestDatabase('rls_links_paths');
  await env.migrate();
  m = await seedLinks(env.db);
  database = appDatabaseOf(env.db);
}, 90_000);
afterAll(async () => { await env?.drop(); });

describe('T-L5: resolvedor (R9)', () => {
  it('sem contexto prévio (guard), resolve pelo DEFINER: só vínculos e empresas ativas', async () => {
    expect(companiesOf(await resolveMemberships(database.db, m.u, 'all'))).toEqual([m.a1, m.b1].sort());
    expect(companiesOf(await resolveMemberships(database.db, m.ownerA, 'all'))).toEqual([m.a1]); // A2 inativa
    expect(companiesOf(await resolveMemberships(database.db, m.u, [m.b1]))).toEqual([m.b1]);
    expect(await resolveMemberships(database.db, m.v, 'all')).toEqual([]);
  });
  it('titular continua com todas as permissões; colaborador com as dele', async () => {
    const [own] = await resolveMemberships(database.db, m.u, [m.b1]);
    const [member] = await resolveMemberships(database.db, m.u, [m.a1]);
    expect(own.actor.accountOwner).toBe(true);
    expect(member.actor.accountOwner).toBe(false);
    expect(member.actor.accountId).toBe(m.accountA);
  });
  it('dentro de transação usa o contexto dela: empresa fora do contexto vira negação', async () => {
    const inA1 = { kind: 'user' as const, userId: m.u, companyIds: [m.a1] };
    expect(await runWithContext(inA1, () => database.db.transaction((tx) => resolveMemberships(tx, m.u, [m.b1])))).toEqual([]);
    expect(companiesOf(await runWithContext(inA1, () => database.db.transaction((tx) => resolveMemberships(tx, m.u, [m.a1]))))).toEqual([m.a1]);
  });
  it("'all' com 12 vínculos (usuário antigo, R3 e R23) funciona", async () => {
    const host = await seedCompany(env.db, 'Hospedeira 12');
    const ids = [host.companyId];
    for (let i = 1; i < 12; i++) {
      const [c] = await env.db.insert(s.companies).values({ accountId: host.accountId, tradeName: `H12-${i}` }).returning({ id: s.companies.id });
      await env.db.insert(s.companyUsers).values({ companyId: c.id, userId: host.ownerId, role: 'OWNER' });
      ids.push(c.id);
    }
    expect(companiesOf(await resolveMemberships(database.db, host.ownerId, 'all'))).toEqual(ids.sort());
  });
});
```

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/links-paths.test.ts`. Esperado: FAIL com `rls_context_missing` (o resolvedor lê sem contexto).

- [ ] **Passo 3: implementação.** Em `permission-resolver.ts`:
  - imports:
    - acrescente `sql` ao import de `drizzle-orm`;
    - acrescente `import { PgTransaction } from 'drizzle-orm/pg-core';`;
    - acrescente `import { runWithContext } from '../database/tenant-context.js';`;
  - renomeie a função atual `resolveMemberships` para `async function membershipsQuery`, sem `export` e com o mesmo corpo, **sem** a primeira linha (`if (scope !== 'all' && scope.length === 0) return [];`);
  - acrescente acima dela:

```ts
type MembershipLink = { company_id: string; account_id: string; link_active: boolean; company_active: boolean };

/**
 * Vínculos do usuário pelo resolvedor DEFINER `app_user_memberships()` (Spec RLS 01, R7, R9 e R14),
 * inclusive inativos. Abre o próprio contexto de usuário; usa sempre o cliente raiz (fora de transação).
 */
export async function userLinks(db: AccountDb, userId: string): Promise<MembershipLink[]> {
  const rows = await runWithContext({ kind: 'user', userId, companyIds: [] }, () =>
    db.execute<MembershipLink>(sql`select company_id, account_id, link_active, company_active from public.app_user_memberships()`));
  return [...rows];
}

/**
 * Única consulta de autorização (Spec 7.1). Spec RLS 01, R9:
 * - dentro de transação, roda sob o contexto dela (empresa fora do contexto fica invisível e vira negação);
 * - fora, resolve os vínculos pelo DEFINER e roda a consulta com exatamente essas empresas no contexto.
 * A disponibilidade (empresa, contratação e assinatura) continua só em `companyAvailable`.
 */
export async function resolveMemberships(db: AccountDb, userId: string, scope: readonly string[] | 'all'): Promise<ResolvedMembership[]> {
  if (scope !== 'all' && scope.length === 0) return [];
  if (db instanceof PgTransaction) return membershipsQuery(db, userId, scope);
  const wanted = scope === 'all' ? null : new Set(scope);
  const companyIds = (await userLinks(db, userId))
    .filter((link) => link.link_active && link.company_active && (!wanted || wanted.has(link.company_id)))
    .map((link) => link.company_id);
  if (!companyIds.length) return [];
  return runWithContext({ kind: 'user', userId, companyIds }, () => membershipsQuery(db, userId, scope));
}

/** R10: único jeito de uma rota só com AccessGuard ler dados por empresa. As empresas saem do resolvedor (I5). */
export function runAsMember<T>(userId: string, memberships: readonly ResolvedMembership[], fn: () => PromiseLike<T>): Promise<T> {
  return runWithContext({ kind: 'user', userId, companyIds: memberships.map((m) => m.actor.companyId) }, fn);
}
```

  Mantenha o comentário de documentação original acima de `resolveMemberships`. Se o TypeScript recusar `instanceof PgTransaction` por causa do tipo genérico de `AccountDb`, use `db instanceof (PgTransaction as unknown as abstract new (...args: never[]) => object)` e deixe um comentário dizendo que é só o estreitamento de tipo da classe genérica.

- [ ] **Passo 4:** rode o teste. Esperado: PASS (4 testes).

- [ ] **Passo 5: regressão dos guards.**
  - em `rls-pilot-paths.test.ts` (Arquiteto, 12/12/2026):
    - `resolveActor` recebe `appDatabaseOf(env.db).db` (linhas 100 e 121), porque fora de transação o resolvedor abre o próprio contexto (R9);
    - o T-E5 passa a esperar o 403 e prova o SQL cru com `CrmPolicyService.access` substituído. Com o ator fora do contexto, a política do CRM nega antes do SQL (o vínculo de B é invisível no contexto de A). Em caminho real, o contexto sempre contém a empresa do ator, então status e mensagem não mudam (R30). Acrescente `import { CrmPolicyService } from '../../src/crm/crm-policy.service.js';` e substitua o caso `'SQL cru do relatório respeita o contexto'` por:

```ts
  it('SQL cru do relatório respeita o contexto; com a Spec 01, o ator fora do contexto é negado antes', async () => {
    const actorB = await resolveActor(appDatabaseOf(env.db).db, pilot.b.ownerId, pilot.b.companyId);
    if (!actorB) throw new Error('titular B sem acesso');
    const reader = app.get(ReportsReadService);
    const input = reportFiltersSchema.parse({ limit: '1' });
    const own = await asCompany(pilot.b.companyId, pilot.b.ownerId, () => reader.read(actorB, 'customers', input, 'teste'));
    expect((own.summary as { total: number }).total).toBe(1);
    // Spec 01: o vínculo de B é invisível no contexto de A; a política do CRM nega antes do SQL, com a mensagem de sempre.
    await expect(asCompany(pilot.a.companyId, pilot.a.ownerId, () => reader.read(actorB, 'customers', input, 'teste')))
      .rejects.toMatchObject({ status: 403, message: 'Sem acesso ativo à empresa' });
    // Segunda camada (Spec 00, T-E5): mesmo sem a autorização, o SQL cru não devolve linha de B no contexto de A.
    const access = vi.spyOn(CrmPolicyService.prototype, 'access').mockResolvedValue({ timezone: 'America/Sao_Paulo' } as never);
    try {
      const crossed = await asCompany(pilot.a.companyId, pilot.a.ownerId, () => reader.read(actorB, 'customers', input, 'teste'));
      expect((crossed.summary as { total: number }).total).toBe(0);
    } finally { access.mockRestore(); }
  });
```

  - `npm run test -w @gestaonf/api -- tests/rls/rls-pilot-paths.test.ts`. Esperado: verde. Os caminhos HTTP do piloto passam pelos guards, que agora resolvem pelo DEFINER.
  - `npm run backend:typecheck`. Esperado: verde.

### Tarefa 6: rotas só com `AccessGuard` (R10, R11)

**Arquivos:**
- Modificar: `backend/src/companies/companies.service.ts:27-38`, `backend/src/companies/company-logo.service.ts:149-155` e `backend/src/fiscal/nfse-rejections.service.ts:20-34`.
- Teste: `backend/tests/rls/links-paths.test.ts`.

- [ ] **Passo 1: testes que falham.**
  - Nos imports de `links-paths.test.ts`, acrescente:

```ts
import { AccountsService } from '../../src/accounts/accounts.service.js';
import { CompaniesService } from '../../src/companies/companies.service.js';
import { NfseRejectionsService } from '../../src/fiscal/nfse-rejections.service.js';
import { asUser } from './context-kit.js';
```

  - No fim do arquivo, acrescente:

```ts
describe('R10 e R11: rotas só com AccessGuard', () => {
  it('GET /companies: as empresas ativas do usuário, com o contexto do resolvedor', async () => {
    const service = new CompaniesService(database, new AccountsService(database));
    const list = await asUser(m.u, () => service.list(m.u));
    expect(list.map((c) => c.id).sort()).toEqual([m.a1, m.b1].sort());
    expect(list.find((c) => c.id === m.b1)?.accountOwner).toBe(true);
  });
  it('GET /accounts: só as contratações de que ele é titular (R11)', async () => {
    const list = await asUser(m.u, () => new AccountsService(database).list(m.u));
    expect(list.map((a) => a.id)).toEqual([m.accountB]);
  });
  it('avisos de rejeição: lê sob o contexto das empresas do usuário, sem erro', async () => {
    expect(await asUser(m.u, () => new NfseRejectionsService(database).pending(m.u))).toEqual({ rejections: [], watch: false });
  });
});
```

  A rota de logos (`company-logo.service.ts:149`) é coberta pela T-L6 (Parte 3), porque o serviço depende do R2.

- [ ] **Passo 2:** rode o teste. Esperado: FAIL em `GET /companies` e nos avisos, com `42501`, porque a leitura de `companies` não tem as empresas no contexto.

- [ ] **Passo 3: `companies.service.ts`.**
  - acrescente `runAsMember` ao import de `../permissions/permission-resolver.js`;
  - em `list`, troque a leitura de `rows` por:

```ts
    // R10: a leitura roda com as empresas do resolvedor no contexto.
    const rows = await runAsMember(userId, memberships, () => this.database.db.select({ id: companies.id, tradeName: companies.tradeName, accountId: companies.accountId, logoId: companies.logoId })
      .from(companies).where(inArray(companies.id, memberships.map(m => m.actor.companyId))));
```

- [ ] **Passo 4: `company-logo.service.ts`.**
  - acrescente `resolveMemberships` e `runAsMember` ao import de `../permissions/permission-resolver.js`;
  - troque as linhas 150-155 (de `const rows = ...` até `if (!rows.length) return { items: [] };`) por:

```ts
    // R10: vínculo ativo, empresa ativa e disponibilidade vêm do resolvedor; a leitura roda com essas empresas no contexto.
    const memberships = await resolveMemberships(this.database.db, userId, 'all');
    if (!memberships.length) return { items: [] };
    const rows = await runAsMember(userId, memberships, () => this.database.db
      .select({ companyId: companies.id, logoId: companyLogoFiles.id, bucket: companyLogoFiles.bucket, key: companyLogoFiles.thumbObjectKey })
      .from(companies)
      .innerJoin(companyLogoFiles, and(eq(companyLogoFiles.id, companies.logoId), eq(companyLogoFiles.companyId, companies.id)))
      .where(and(inArray(companies.id, memberships.map((m) => m.actor.companyId)), eq(companyLogoFiles.status, 'ACTIVE'), isNull(companyLogoFiles.objectDeletedAt))));
    if (!rows.length) return { items: [] };
```

  O filtro antigo (`company_users` ativo, empresa ativa e `companyAvailable`) é exatamente o critério do resolvedor. O resultado é o mesmo.
  - Se `companyUsers` ou `companyAvailable` ficarem sem uso no arquivo, remova-os do import.

- [ ] **Passo 5: `nfse-rejections.service.ts`.**
  - acrescente `runAsMember` ao import de `../permissions/permission-resolver.js`;
  - em `pending`, troque as duas primeiras linhas do corpo (`const db = ...` e `const companyIds = ...`) e o `if` seguinte por:

```ts
    const memberships = (await resolveMemberships(this.database.db, userId, 'all')).filter(m => denialOf(m.actor, SALES_ACCESS) === null);
    const companyIds = memberships.map(m => m.actor.companyId);
    if (!companyIds.length) return { rejections: [], watch: false };
    // R10: as leituras de NFS-e e de empresa rodam com essas empresas no contexto.
    return runAsMember(userId, memberships, () => this.pendingIn(userId, companyIds, now));
  }

  private async pendingIn(userId: string, companyIds: string[], now: Date): Promise<{ rejections: NfseRejectionNotice[]; watch: boolean }> {
    const db = this.database.db;
```

  O restante do corpo original, a partir de `const emissions =`, continua **sem mudança**, agora dentro de `pendingIn`. `acknowledge` não muda: veja a nota no início desta parte.

- [ ] **Passo 6:** rode o teste. Esperado: PASS (7 testes). Depois, `npm run backend:typecheck`. Esperado: verde.

### Tarefa 7: `POST /companies` em dois passos (R12)

**Arquivos:**
- Modificar: `backend/src/companies/companies.service.ts:46-57`.
- Teste: `backend/tests/rls/links-paths.test.ts`.

- [ ] **Passo 1: testes que falham.** No fim de `links-paths.test.ts`:

```ts
describe('R12: criação de empresa em dois passos', () => {
  const service = () => new CompaniesService(database, new AccountsService(database));
  it('titular cria na própria contratação, com vínculo OWNER', async () => {
    const created = await asUser(m.ownerA, () => service().create(m.ownerA, { tradeName: 'Nova de A', accountId: m.accountA }));
    const [link] = await env.db.select().from(s.companyUsers).where(eq(s.companyUsers.companyId, created.id));
    expect(created.accountId).toBe(m.accountA);
    expect(link).toMatchObject({ userId: m.ownerA, role: 'OWNER', status: 'ACTIVE' });
  });
  it('sem accountId, usa a contratação disponível do titular', async () => {
    const created = await asUser(m.u, () => service().create(m.u, { tradeName: 'Nova de U' }));
    expect(created.accountId).toBe(m.accountB);
  });
  it('não cria em contratação alheia', async () => {
    const before = await env.db.select({ id: s.companies.id }).from(s.companies).where(eq(s.companies.accountId, m.accountA));
    await expect(asUser(m.u, () => service().create(m.u, { tradeName: 'Intrusa', accountId: m.accountA }))).rejects.toMatchObject({ status: 404 });
    expect(await env.db.select({ id: s.companies.id }).from(s.companies).where(eq(s.companies.accountId, m.accountA))).toHaveLength(before.length);
  });
});
```

  Acrescente `import { eq } from 'drizzle-orm';` aos imports.

- [ ] **Passo 2:** rode o teste. Esperado: FAIL nos dois primeiros, com `42501` no INSERT de `companies` (contexto sem a contratação).

- [ ] **Passo 3: implementação.**
  - em `companies.service.ts`, acrescente `import { runWithContext } from '../database/tenant-context.js';`;
  - troque o bloco `const company = await this.database.db.transaction(async (tx) => { ... });` de `create` por:

```ts
    // R12, passo 1: usa a informada, escolhe uma disponível ou cria a padrão já ACTIVE (qualquer ambiente; idempotente), no contexto de usuário.
    const accountId = await this.database.db.transaction((tx) => this.accounts.companyAccount(tx, userId, input.tradeName, input.accountId));
    // Passo 2: contexto da contratação (origem R4d). Revalida o titular com trava; o limite de empresas entra na Tarefa 12.
    const company = await runWithContext({ kind: 'user', userId, companyIds: [], accountIds: [accountId] }, () => this.database.db.transaction(async (tx) => {
      await this.accounts.owner(accountId, userId, tx, true, true);
      const [created] = await tx.insert(companies).values({ ...input, ...fixedTaxRegimes(input.simplesNationalOption), accountId, kind: COMPANY_KIND }).returning();
      await tx.insert(companyUsers).values({ companyId: created.id, userId, role: 'OWNER' });
      return created;
    }));
```

- [ ] **Passo 4:** rode o teste. Esperado: PASS (10 testes).

### Checkpoint E2

- [ ] Rode:
  - `npm run test -w @gestaonf/api -- tests/rls/links-paths.test.ts tests/rls/links-policies.test.ts tests/rls/links-definers.test.ts tests/rls/rls-pilot-paths.test.ts tests/rls/rls-pilot-policies.test.ts`;
  - `npm run backend:typecheck`.

  Esperado: verde.
- [ ] **Revisor:**
  - R9 a R12;
  - o resolvedor mudou só a forma de obter o contexto, sem mudar a regra (consulta, filtros e permissões);
  - `runAsMember` é o único lugar que monta contexto a partir de vínculos;
  - nenhum caminho deste passo usa contratação vinda de entrada externa.

---

# Etapa E3: titular, convites e limite (R13 a R24)

### Tarefa 8: `asOwner`, fallback 403/404 e lotação (R13, R14, R17)

**Arquivos:**
- Modificar: `backend/src/users/users.service.ts`: `requireOwner` em `:87-98`, `capacity` em `:106-109`, `command` em `:159-161`, `list` em `:415-418` e `companyRoster` em `:522-525`.
- Criar: `backend/tests/rls/links-owner.test.ts`.

- [ ] **Passo 1: testes que falham**

```ts
// backend/tests/rls/links-owner.test.ts
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { UsersModule } from '../../src/users/users.module.js';
import { createHttpApp, createTestDatabase, seedCompany } from '../helpers/crm-test-env.js';
import { stubInvitationEmailEnv } from '../helpers/users-test-kit.js';
import { issueTokensAtCurrentVersion } from '../helpers/auth-test-kit.js';
import { seedLinks, type LinksMatrix } from './links-seed.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: Awaited<ReturnType<typeof createHttpApp>>;
let m: LinksMatrix;

beforeAll(async () => {
  stubInvitationEmailEnv();
  env = await createTestDatabase('rls_links_owner');
  await env.migrate();
  m = await seedLinks(env.db);
  app = await createHttpApp(env.db, UsersModule);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });

async function get(userId: string, accountId: string, path: string) {
  const { accessToken } = await issueTokensAtCurrentVersion(app, userId);
  return app.inject({ method: 'GET', url: `/accounts/${accountId}${path}`, headers: { authorization: `Bearer ${accessToken}` } });
}

describe('R13 e R17: titular no contexto de contratação', () => {
  it('lista membros das empresas ativas e inativas da contratação', async () => {
    const response = await get(m.ownerA, m.accountA, '/users');
    expect(response.statusCode).toBe(200);
    const ids = (response.json().items as { id: string; type: string }[]).filter((i) => i.type === 'MEMBER').map((i) => i.id).sort();
    expect(ids).toEqual([m.ownerA, m.u, m.v].sort());
  });
  it('lotação inclui a empresa inativa (R17)', async () => {
    const response = await get(m.ownerA, m.accountA, '/users/capacity');
    expect(response.statusCode).toBe(200);
    const rows = response.json() as { companyId: string; status: string }[];
    expect(rows.map((r) => r.companyId).sort()).toEqual([m.a1, m.a2].sort());
    expect(rows.find((r) => r.companyId === m.a2)?.status).toBe('INACTIVE');
  });
});

describe('R14 e T-L9: 403 para membro, 404 para quem não pertence', () => {
  it('membro ativo e membro só de empresa inativa recebem 403', async () => {
    expect((await get(m.u, m.accountA, '/users')).statusCode).toBe(403);
    expect((await get(m.v, m.accountA, '/users')).statusCode).toBe(403);
  });
  it('ex-membro (vínculo inativo) recebe 403, como hoje', async () => {
    const [x] = await env.db.insert(s.users).values({ name: 'Ex', email: `${randomUUID()}@example.test`, emailVerifiedAt: new Date() }).returning({ id: s.users.id });
    await env.db.insert(s.companyUsers).values({ companyId: m.a1, userId: x.id, role: 'COLLABORATOR', status: 'INACTIVE' });
    expect((await get(x.id, m.accountA, '/users')).statusCode).toBe(403);
  });
  it('quem não pertence recebe 404', async () => {
    const stranger = await seedCompany(env.db, 'Estranha');
    expect((await get(stranger.ownerId, m.accountA, '/users')).statusCode).toBe(404);
    expect((await get(stranger.ownerId, m.accountA, '/users/capacity')).statusCode).toBe(404);
  });
});
```

  Se a resposta de `/users/capacity` vier embrulhada (por exemplo `{ items: [...] }`), ajuste só a leitura do corpo no teste, conforme `users-service-characterization.test.ts`.

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/links-owner.test.ts`. Esperado: FAIL.
  - A lista e a lotação dão `42501` ou vêm vazias, porque não há contexto de contratação.
  - O caso do ex-membro dá 404, porque a busca antiga não vê vínculos fora do contexto.

- [ ] **Passo 3: `asOwner` e fallback.** Em `users.service.ts`:
  - acrescente os imports `import { runWithContext } from '../database/tenant-context.js';` e `import { userLinks } from '../permissions/permission-resolver.js';`;
  - acrescente depois de `type OwnerDb = ...`:

```ts
type OwnerRow = Awaited<ReturnType<AccountsService['owner']>>;
```

  - em `requireOwner`, troque as duas linhas que procuram o vínculo (`const [member] = await (db ?? this.database.db).select(...)...limit(1);` e `if (!member) throw error;`) por:

```ts
      // R14: o vínculo do ator nesta contratação, ativo ou não, pelo resolvedor DEFINER (os vínculos estão fora do contexto).
      const links = await userLinks(this.database.db, actor);
      if (!links.some((link) => link.account_id === accountId)) throw error;
```

  - acrescente o método, logo depois de `requireOwner`:

```ts
  /**
   * Spec RLS 01, R13: titularidade conferida fora de transação, no contexto da requisição; `fn` roda no contexto da contratação
   * (origem R4a). A revalidação com trava continua dentro da transação (commandInTx, owner com lock).
   */
  private async asOwner<T>(accountId: string, actor: string, fn: (owner: OwnerRow) => Promise<T>): Promise<T> {
    const owner = await this.requireOwner(accountId, actor);
    return runWithContext({ kind: 'user', userId: actor, companyIds: [], accountIds: [accountId] }, () => fn(owner));
  }
```

- [ ] **Passo 4: pontos de entrada do titular.**
  - `capacity`:

```ts
  async capacity(accountId: string, actor: string) {
    return this.asOwner(accountId, actor, () => this.database.db.transaction(tx => this.capacityInTx(tx, accountId)));
  }
```

  - `command`:

```ts
  private command(accountId: string, actor: string, key: string, operation: string, input: unknown, action: (tx: AccountTx, account: Awaited<ReturnType<AccountsService['owner']>>) => Promise<Record<string, unknown>>, requireActive = true) {
    return this.asOwner(accountId, actor, () => this.database.db.transaction(async tx => (await this.commandInTx(tx, accountId, actor, key, operation, input, action, requireActive)).result));
  }
```

  - `list`: troque as duas primeiras linhas do corpo (`const { account } = await this.requireOwner(accountId, actor);` e `return this.database.db.transaction(async tx => {`) por `return this.asOwner(accountId, actor, ({ account }) => this.database.db.transaction(async tx => {`. No fim do método, troque o `});` que fecha a transação por `}));`.
  - `companyRoster`: a mesma troca, com o mesmo fechamento `}));`.

- [ ] **Passo 5:** rode o teste. Esperado: PASS (6 testes). Depois:
  - `npm run test -w @gestaonf/api -- tests/users-service-characterization.test.ts`;
  - `npm run test -w @gestaonf/api -- tests/security-boundaries-characterization.test.ts`.

  Esperado: verde, exceto os casos de aceite de convite, que entram na Tarefa 9. Anote quais falham.

### Tarefa 9: aceite de convite pelo resolvedor (R16, T-L10)

**Arquivos:**
- Modificar: `backend/src/users/users.service.ts`: `preview` em `:277-285`, `acceptNew` em `:286-299` e `acceptExisting` em `:300-314`.
- Teste: `backend/tests/rls/links-owner.test.ts`.

- [ ] **Passo 1: testes que falham.**
  - Nos imports de `links-owner.test.ts`, acrescente:
    - `import { randomBytes } from 'node:crypto';`, junto do `randomUUID`;
    - `import { eq } from 'drizzle-orm';`;
    - `import { hashOpaqueToken } from '../../src/common/opaque-token.js';`;
    - `import { UsersService } from '../../src/users/users.service.js';`;
    - `import { asUser } from './context-kit.js';`;
    - `seedInvitation` no import de `users-test-kit.js`.
  - No fim do arquivo, acrescente:

```ts
/** Convite pendente de `owner` para `email`, com token conhecido. */
async function inviteWithToken(owner: { accountId: string; ownerId: string }, email: string, companyIds: string[]) {
  const token = randomBytes(32).toString('base64url');
  const row = await seedInvitation(env.db, owner, { name: 'Convidado', email, companyIds });
  await env.db.update(s.userInvitations).set({ tokenHash: hashOpaqueToken(token) }).where(eq(s.userInvitations.id, row.id));
  return { token, invitationId: row.id };
}
const emailOf = async (userId: string) => (await env.db.select({ email: s.users.email }).from(s.users).where(eq(s.users.id, userId)))[0].email;
const withPassword = (userId: string) => env.db.insert(s.userCredentials).values({ userId, passwordHash: 'teste-sem-login' }).onConflictDoNothing();

describe('R16: aceite pelo resolvedor DEFINER e contexto de contratação', () => {
  it('prévia pública mostra a contratação e as empresas', async () => {
    const c = await seedCompany(env.db, 'Empresa C1');
    const { token } = await inviteWithToken(c, `novo-${randomUUID()}@example.test`, [c.companyId]);
    const response = await app.inject({ method: 'POST', url: '/user-invitations/preview', payload: { token } });
    expect(response.statusCode).toBe(200);
    expect(response.json().companies).toEqual([{ id: c.companyId, tradeName: 'Empresa C1' }]);
  });
  it('token desconhecido: 410', async () => {
    const response = await app.inject({ method: 'POST', url: '/user-invitations/preview', payload: { token: randomBytes(32).toString('base64url') } });
    expect(response.statusCode).toBe(410);
  });
  it('T-L10 (:324): aceite de quem já tem linha em account_members da contratação atualiza sem erro', async () => {
    const c = await seedCompany(env.db, 'Empresa C2');
    await env.db.insert(s.accountMembers).values({ accountId: c.accountId, userId: m.u, roleLabel: 'MANAGER', permissions: [] });
    await withPassword(m.u);
    const { token } = await inviteWithToken(c, await emailOf(m.u), [c.companyId]);
    const users = app.get(UsersService);
    await expect(asUser(m.u, () => users.acceptExisting(token, m.u))).resolves.toMatchObject({ accepted: true });
    const [link] = await env.db.select().from(s.companyUsers).where(eq(s.companyUsers.companyId, c.companyId));
    expect(link).toBeDefined();
    expect((await env.db.select().from(s.companyUsers).where(eq(s.companyUsers.userId, m.u))).map((r) => r.companyId)).toContain(c.companyId);
  });
});
```

- [ ] **Passo 2:** rode o teste. Esperado: FAIL nos casos novos, com `42501` na leitura de `accounts` e `companies` do aceite.

- [ ] **Passo 3: implementação.** Em `users.service.ts`:
  - acrescente `type TenantContext` ao import de `../database/tenant-context.js`;
  - acrescente depois de `lookup`:

```ts
  /**
   * Spec RLS 01, R16: resolve o convite pelo hash no resolvedor DEFINER e devolve o contexto do aceite, com a contratação dele (origem R4c).
   * Público: `kind: 'public'`; aceite logado: o usuário da requisição.
   */
  private async invitationContext(token: string, userId: string | null): Promise<TenantContext> {
    const base: TenantContext = userId ? { kind: 'user', userId, companyIds: [] } : { kind: 'public', userId: null, companyIds: [] };
    const [row] = await runWithContext(base, () =>
      this.database.db.execute<{ account_id: string }>(sql`select account_id from public.app_resolve_invitation(${hashOpaqueToken(token)})`));
    if (!row) throw new GoneException('Convite inválido ou expirado');
    return { ...base, accountIds: [row.account_id] };
  }
```

  - `preview`: envolva o corpo atual em `return runWithContext(await this.invitationContext(token, null), async () => { <corpo atual> });`. O corpo atual começa em `const original = await this.lookup(token);` e termina no `return this.database.db.transaction(...)`.
  - `acceptNew`: o mesmo, com `this.invitationContext(token, null)`, envolvendo o corpo inteiro (da linha `const original = ...` até o `return this.database.db.transaction(...)`).
  - `acceptExisting`: o mesmo, com `this.invitationContext(token, userId)`.

  `lookup`, `lockToken`, `requirePendingInvitation`, `checkSpace` e `grant` não mudam de regra.

- [ ] **Passo 4:** rode o teste. Esperado: PASS (9 testes). Depois:
  - `npm run test -w @gestaonf/api -- tests/invitation-acceptance-characterization.test.ts`;
  - `npm run test -w @gestaonf/api -- tests/users-service-characterization.test.ts`.

  Esperado: verde.

### Tarefa 10: `expireDue` e `applySubscription` (R18, R19)

**Arquivos:**
- Modificar: `backend/src/users/users.service.ts:567-570` e `backend/src/accounts/accounts.service.ts:42-60`.
- Teste: `backend/tests/rls/links-owner.test.ts`.

- [ ] **Passo 1: testes que falham.**
  - Acrescente `import { AccountsService } from '../../src/accounts/accounts.service.js';` aos imports.
  - No fim do arquivo:

```ts
describe('R18 e R19: tarefas internas por contratação', () => {
  it('expireDue expira o convite vencido sob o contexto de job da contratação', async () => {
    const c = await seedCompany(env.db, 'Empresa C3');
    const invite = await seedInvitation(env.db, c, { name: 'Vencido', email: `v-${randomUUID()}@example.test`, companyIds: [c.companyId], expiresAt: new Date(Date.now() - 60_000) });
    await app.get(UsersService).expireDue();
    expect((await env.db.select({ status: s.userInvitations.status }).from(s.userInvitations).where(eq(s.userInvitations.id, invite.id)))[0].status).toBe('EXPIRED');
  });
  it('applySubscription atualiza assinatura e contratação sob o contexto de job', async () => {
    const c = await seedCompany(env.db, 'Empresa C4');
    const result = await app.get(AccountsService).applySubscription(c.accountId, 1, `evento-${randomUUID()}`,
      { status: 'ACTIVE', source: 'MANUAL', additionalUsersPerCompany: 2, currentPeriodEndsAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect(result).toMatchObject({ accountId: c.accountId, status: 'ACTIVE' });
  });
});
```

  Se o objeto `input` de `applySubscription` tiver campos obrigatórios diferentes, copie o formato do schema zod da primeira linha do método (`accounts.service.ts:43`).

- [ ] **Passo 2:** rode o teste. Esperado: FAIL nos dois, com `rls_context_missing` em `accounts`.

- [ ] **Passo 3: `expireDue`.** Troque a linha do `for` por:

```ts
    // R18: uma transação por contratação, no contexto de job dela (origem R4e; a varredura vai para o system na Spec 02).
    for (const c of candidates) await runWithContext({ kind: 'job', userId: null, companyIds: [], accountIds: [c.accountId] }, () =>
      this.database.db.transaction(async tx => { await tx.select().from(accounts).where(eq(accounts.id, c.accountId)).for('update'); await this.expireInTx(tx, c.accountId); }));
```

- [ ] **Passo 4: `applySubscription`.**
  - acrescente `import { runWithContext } from '../database/tenant-context.js';` em `accounts.service.ts`;
  - troque `return this.database.db.transaction(async tx => {` por `return runWithContext({ kind: 'job', userId: null, companyIds: [], accountIds: [accountId] }, () => this.database.db.transaction(async tx => {`, com o comentário `// R19: fronteira de cobrança (origem R4f).` na linha anterior;
  - feche com `}));` no lugar do `});` final da transação.

- [ ] **Passo 5:** rode o teste. Esperado: PASS (11 testes).

### Tarefa 11: ações de gestão do Nero no contexto da contratação (R15)

**Arquivos:**
- Modificar: `backend/src/assistant/tools/types.ts:74`, `backend/src/assistant/tools/user-operations.ts` (as três fábricas que chamam `revokeInvitationInTx` em `:106`, `resendInvitationInTx` em `:126` e `removeMemberInTx` em `:146`) e `backend/src/assistant/actions/action.service.ts` (`propose` e `confirm` da R17 da 00).
- Teste: `backend/tests/nero-users.test.ts`, que já existe.

- [ ] **Passo 1: confirmar a falha.** `npm run test -w @gestaonf/api -- tests/nero-users.test.ts`. Esperado: FAIL nos casos de desativar com `TODAS_AS_EMPRESAS` e nos de cancelar ou reenviar convite. O contexto só da empresa esconde as outras empresas, os vínculos e a linha da contratação. Anote os casos.

- [ ] **Passo 2: tipo.** Em `types.ts`, depois de `lockCompanyFirst?: true;`:

```ts
  /** Spec RLS 01, R15: operação de gestão do titular; a transação da ação ganha o contexto da contratação (só para o titular). */
  accountScope?: true;
```

- [ ] **Passo 3: operações.** Em `user-operations.ts`, nas três fábricas citadas, acrescente `accountScope: true,` na linha do objeto que começa com `kind: 'WRITE'`.

- [ ] **Passo 4: contexto da ação.** Em `action.service.ts`:
  - acrescente `type TenantContext` ao import de `../../database/tenant-context.js`;
  - confira que `eq` (de `drizzle-orm`) e `assistantActions` (de `@gestaonf/database/schema`) estão importados; o arquivo já usa os dois em `:272`;
  - acrescente o método privado:

```ts
  /** Spec RLS 01, R15: com operação `accountScope` e ator titular (origem R4b), a ação ganha a contratação no contexto; senão, só a empresa. */
  private contextFor(ctx: ExecutionContext, operations: readonly { tool: string }[]): TenantContext {
    const base = tenantContextOf(ctx);
    const accountScope = ctx.actor.accountOwner && operations.some((operation) => this.registry.write(operation.tool)?.accountScope);
    return accountScope ? { ...base, accountIds: [ctx.actor.accountId] } : base;
  }
```

  - troque os métodos públicos `propose` e `confirm` (criados na Tarefa 16 da 00) por:

```ts
  /** R17 (00) e R15 (01): o ensaio, a gravação da proposta e o `beforeConfirm` rodam sob o contexto da execução. */
  propose(ctx: ExecutionContext, operations: ProposedOperation[]): Promise<ProposeResult> {
    return runWithContext(this.contextFor(ctx, operations), () => this.proposeInContext(ctx, operations));
  }

  async confirm(actionId: string, ctx: ExecutionContext): Promise<ConfirmResult> {
    // As operações gravadas decidem o escopo; o confirmInContext relê a ação sob trava e confere o estado.
    const [stored] = await runWithContext(tenantContextOf(ctx), () =>
      this.database.db.select({ operations: assistantActions.operations }).from(assistantActions).where(eq(assistantActions.id, actionId)).limit(1));
    return runWithContext(this.contextFor(ctx, stored?.operations ?? []), () => this.confirmInContext(actionId, ctx));
  }
```

- [ ] **Passo 5:** rode `nero-users.test.ts`. Esperado: verde. Depois, rode `tests/rls/rls-nero-actions.test.ts` (da 00). Esperado: verde.

### Tarefa 12: limite de 10 empresas por usuário (R20 a R24, T-L7, T-L8)

**Arquivos:**
- Criar: `backend/src/permissions/company-limit.ts` e `backend/tests/rls/company-limit.test.ts`.
- Modificar:
  - `backend/src/companies/companies.service.ts` (passo 2 da R12);
  - `backend/src/users/users.service.ts` (`grant` em `:315-339` e `applyCompanies` em `:354-374`);
  - `backend/tests/rls/source-rules.test.ts`.

- [ ] **Passo 1: testes que falham**

```ts
// backend/tests/rls/company-limit.test.ts
import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { AccountsService } from '../../src/accounts/accounts.service.js';
import { hashOpaqueToken } from '../../src/common/opaque-token.js';
import { CompaniesService } from '../../src/companies/companies.service.js';
import { MAX_CONTEXT_COMPANIES } from '../../src/database/tenant-context.js';
import { MAX_COMPANIES_PER_USER, USER_COMPANY_LIMIT_CODE, companyLimitMessage } from '../../src/permissions/company-limit.js';
import { UsersModule } from '../../src/users/users.module.js';
import { UsersService } from '../../src/users/users.service.js';
import { appDatabaseOf, createContext, createTestDatabase, seedCompany, type TestDb } from '../helpers/crm-test-env.js';
import { seedInvitation, stubInvitationEmailEnv } from '../helpers/users-test-kit.js';
import { asUser } from './context-kit.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let ctx: Awaited<ReturnType<typeof createContext>>;
let users: UsersService;
let companies: CompaniesService;

beforeAll(async () => {
  stubInvitationEmailEnv();
  env = await createTestDatabase('rls_company_limit');
  await env.migrate();
  ctx = await createContext(env.db, UsersModule);
  users = ctx.get(UsersService);
  const database = appDatabaseOf(env.db);
  companies = new CompaniesService(database, new AccountsService(database));
}, 90_000);
afterAll(async () => { await ctx?.close(); await env?.drop(); vi.unstubAllEnvs(); });

/** `n` vínculos ativos de `userId` numa contratação hospedeira nova. */
async function linkCompanies(db: TestDb, userId: string, n: number) {
  const host = await seedCompany(db, 'Hospedeira');
  const ids = [host.companyId];
  for (let i = 1; i < n; i++) ids.push((await db.insert(s.companies).values({ accountId: host.accountId, tradeName: `H${i}` }).returning({ id: s.companies.id }))[0].id);
  for (const companyId of ids) await db.insert(s.companyUsers).values({ companyId, userId, role: 'COLLABORATOR' });
  await db.insert(s.accountMembers).values({ accountId: host.accountId, userId, roleLabel: 'COLLABORATOR', permissions: [] });
  return { ...host, companyIds: ids };
}
/** Usuário titular de uma contratação própria (1 vínculo), com senha (o aceite exige credencial). */
async function person() {
  const own = await seedCompany(env.db, 'Própria');
  await env.db.insert(s.userCredentials).values({ userId: own.ownerId, passwordHash: 'teste-sem-login' });
  const [{ email }] = await env.db.select({ email: s.users.email }).from(s.users).where(eq(s.users.id, own.ownerId));
  return { ...own, email };
}
async function inviteToken(owner: { accountId: string; ownerId: string }, email: string, companyIds: string[]) {
  const token = randomBytes(32).toString('base64url');
  const row = await seedInvitation(env.db, owner, { name: 'Convidado', email, companyIds });
  await env.db.update(s.userInvitations).set({ tokenHash: hashOpaqueToken(token) }).where(eq(s.userInvitations.id, row.id));
  return { token, invitationId: row.id };
}
const activeCount = async (userId: string) =>
  (await env.db.select().from(s.companyUsers).where(and(eq(s.companyUsers.userId, userId), eq(s.companyUsers.status, 'ACTIVE')))).length;
const limitError = (message: string) => ({ response: expect.objectContaining({ code: USER_COMPANY_LIMIT_CODE, limit: MAX_COMPANIES_PER_USER, message }) });

describe('R3 e R20', () => {
  it('o teto técnico do contexto comporta o limite de negócio', () => {
    expect(MAX_COMPANIES_PER_USER).toBe(10);
    expect(MAX_COMPANIES_PER_USER).toBeLessThanOrEqual(MAX_CONTEXT_COMPANIES);
  });
});

describe('T-L7: limite nas inclusões', () => {
  it('(a) criar a 11ª: 409, sem gravar; com 9, cria a 10ª', async () => {
    const x = await person();
    await linkCompanies(env.db, x.ownerId, 8); // 1 + 8 = 9
    await asUser(x.ownerId, () => companies.create(x.ownerId, { tradeName: 'Décima', accountId: x.accountId }));
    expect(await activeCount(x.ownerId)).toBe(10);
    await expect(asUser(x.ownerId, () => companies.create(x.ownerId, { tradeName: 'Décima primeira', accountId: x.accountId })))
      .rejects.toMatchObject(limitError(companyLimitMessage('create', 10, 1)));
    expect(await activeCount(x.ownerId)).toBe(10);
    expect(await env.db.select().from(s.companies).where(eq(s.companies.tradeName, 'Décima primeira'))).toEqual([]);
  });
  it('(b) aceite que passaria de 10: 409 com a contagem; o convite continua pendente', async () => {
    const x = await person();
    await linkCompanies(env.db, x.ownerId, 9);
    const d = await seedCompany(env.db, 'Empresa D');
    const { token, invitationId } = await inviteToken(d, x.email, [d.companyId]);
    await expect(asUser(x.ownerId, () => users.acceptExisting(token, x.ownerId))).rejects.toMatchObject(limitError(companyLimitMessage('accept', 10, 1)));
    expect((await env.db.select({ status: s.userInvitations.status }).from(s.userInvitations).where(eq(s.userInvitations.id, invitationId)))[0].status).toBe('PENDING');
  });
  it('(c) titular incluindo empresa num membro: 409 com a mensagem sem contagem', async () => {
    const y = await person();
    await linkCompanies(env.db, y.ownerId, 8);
    const d = await seedCompany(env.db, 'Empresa D');
    const [d2] = await env.db.insert(s.companies).values({ accountId: d.accountId, tradeName: 'Empresa D2' }).returning({ id: s.companies.id });
    await env.db.insert(s.companyUsers).values({ companyId: d2.id, userId: d.ownerId, role: 'OWNER' });
    await env.db.insert(s.companyUsers).values({ companyId: d.companyId, userId: y.ownerId, role: 'COLLABORATOR' });
    await env.db.insert(s.accountMembers).values({ accountId: d.accountId, userId: y.ownerId, roleLabel: 'COLLABORATOR', permissions: [] });
    expect(await activeCount(y.ownerId)).toBe(10);
    const list = await asUser(d.ownerId, () => users.list(d.accountId, d.ownerId, { search: y.email, limit: 25, offset: 0 }));
    const version = (list.items as { id: string; version: string }[]).find((i) => i.id === y.ownerId)!.version;
    const message = companyLimitMessage('member', 10, 1);
    expect(message).not.toMatch(/\b(9|11)\b/);
    await expect(asUser(d.ownerId, () => users.updateCompanies(d.accountId, d.ownerId, y.ownerId, [d.companyId, d2.id], version, randomUUID())))
      .rejects.toMatchObject(limitError(message));
  });
  it('(e) concorrência: dois aceites em contratações diferentes com 9 vínculos; um vence, o outro recebe 409', async () => {
    const x = await person();
    await linkCompanies(env.db, x.ownerId, 8);
    const d = await seedCompany(env.db, 'Empresa D'), e = await seedCompany(env.db, 'Empresa E');
    const [td, te] = [await inviteToken(d, x.email, [d.companyId]), await inviteToken(e, x.email, [e.companyId])];
    const results = await Promise.allSettled([td, te].map((t) => asUser(x.ownerId, () => users.acceptExisting(t.token, x.ownerId))));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected').map((r) => (r as PromiseRejectedResult).reason.response?.code)).toEqual([USER_COMPANY_LIMIT_CODE]);
    expect(await activeCount(x.ownerId)).toBe(10);
  });
  it('(e) concorrência: criação e aceite simultâneos com 9 vínculos', async () => {
    const x = await person();
    await linkCompanies(env.db, x.ownerId, 8);
    const d = await seedCompany(env.db, 'Empresa D');
    const { token } = await inviteToken(d, x.email, [d.companyId]);
    const results = await Promise.allSettled([
      asUser(x.ownerId, () => companies.create(x.ownerId, { tradeName: 'Corrida', accountId: x.accountId })),
      asUser(x.ownerId, () => users.acceptExisting(token, x.ownerId)),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await activeCount(x.ownerId)).toBe(10);
  });
  it('(f) usuário com 12 mantém o acesso e não ganha a 13ª', async () => {
    const x = await person();
    await linkCompanies(env.db, x.ownerId, 11);
    expect(await activeCount(x.ownerId)).toBe(12);
    const d = await seedCompany(env.db, 'Empresa D');
    const { token } = await inviteToken(d, x.email, [d.companyId]);
    await expect(asUser(x.ownerId, () => users.acceptExisting(token, x.ownerId))).rejects.toMatchObject(limitError(companyLimitMessage('accept', 12, 1)));
    expect(await activeCount(x.ownerId)).toBe(12);
  });
  it('(g) reativar um vínculo inativo conta como inclusão', async () => {
    const y = await person();
    await linkCompanies(env.db, y.ownerId, 9); // 10 ativos
    const d = await seedCompany(env.db, 'Empresa D');
    await env.db.insert(s.companyUsers).values({ companyId: d.companyId, userId: y.ownerId, role: 'COLLABORATOR', status: 'INACTIVE' });
    await env.db.insert(s.accountMembers).values({ accountId: d.accountId, userId: y.ownerId, roleLabel: 'COLLABORATOR', permissions: [] });
    const list = await asUser(d.ownerId, () => users.list(d.accountId, d.ownerId, { search: y.email, limit: 25, offset: 0 }));
    const version = (list.items as { id: string; version: string }[]).find((i) => i.id === y.ownerId)!.version;
    await expect(asUser(d.ownerId, () => users.updateCompanies(d.accountId, d.ownerId, y.ownerId, [d.companyId], version, randomUUID())))
      .rejects.toMatchObject(limitError(companyLimitMessage('member', 10, 1)));
  });
  it('(h) R12: sem contratação ativa e com 10 vínculos, o 409 deixa a contratação padrão vazia, reaproveitada no retry', async () => {
    const [x] = await env.db.insert(s.users).values({ name: 'Sem conta', email: `${randomUUID()}@example.test`, emailVerifiedAt: new Date() }).returning({ id: s.users.id });
    await linkCompanies(env.db, x.id, 10);
    const attempt = () => asUser(x.id, () => companies.create(x.id, { tradeName: 'Primeira própria' }));
    await expect(attempt()).rejects.toMatchObject(limitError(companyLimitMessage('create', 10, 1)));
    await expect(attempt()).rejects.toMatchObject(limitError(companyLimitMessage('create', 10, 1)));
    const owned = await env.db.select({ id: s.accounts.id, status: s.accounts.status }).from(s.accounts).where(eq(s.accounts.ownerUserId, x.id));
    expect(owned).toEqual([{ id: expect.any(String), status: 'ACTIVE' }]);
    expect(await env.db.select().from(s.companies).where(eq(s.companies.accountId, owned[0].id))).toEqual([]);
  });
});
```

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/company-limit.test.ts`. Esperado: FAIL na importação de `company-limit.js`.

- [ ] **Passo 3: fonte única do limite**

```ts
// backend/src/permissions/company-limit.ts
import { ConflictException } from '@nestjs/common';
import { companyUsers } from '@gestaonf/database/schema';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { AccountTx } from '../accounts/account-policy.js';

/** Empresas por usuário, somando todas as contratações (Spec RLS 01, P1 e R20). Única fonte do número. */
export const MAX_COMPANIES_PER_USER = 10;
export const USER_COMPANY_LIMIT_CODE = 'USER_COMPANY_LIMIT_REACHED';

/** Quem recebe a mensagem (R24): quem cria a própria empresa, quem aceita o convite ou o titular incluindo empresas num membro. */
export type CompanyLimitAudience = 'create' | 'accept' | 'member';

export function companyLimitMessage(audience: CompanyLimitAudience, current: number, adding: number): string {
  if (audience === 'create') {
    return `Você já participa de ${MAX_COMPANIES_PER_USER} empresas, o limite atual por usuário. Para cadastrar outra, peça ao titular para remover seu acesso a uma delas.`;
  }
  if (audience === 'accept') {
    return `Você participa de ${current} empresas e este convite incluiria mais ${adding}. O limite atual é de ${MAX_COMPANIES_PER_USER} empresas por usuário. `
      + 'Peça a um titular para remover seu acesso a alguma delas ou para enviar um convite com menos empresas.';
  }
  // Sem contagem: ela inclui contratações de que o titular não participa (P2).
  return `Este usuário atingiu o limite de ${MAX_COMPANIES_PER_USER} empresas por usuário e não pode receber acesso a mais empresas agora.`;
}

/**
 * R20 a R23. Chamar depois da trava da contratação e antes das travas de linha de `company_users` do `grant` (R22).
 * `companyIds`: empresas existentes que passariam a ter vínculo ativo (as já ativas não contam). `created`: empresas novas (criação).
 * A trava é por usuário e vale entre contratações; a contagem roda depois dela, num comando novo (READ COMMITTED).
 */
export async function assertCompanyLimit(tx: AccountTx, userId: string, audience: CompanyLimitAudience, companyIds: readonly string[], created = 0): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`user-company-limit:${userId}`}, 0))`);
  const [{ n: current }] = await tx.execute<{ n: number }>(sql`select public.app_user_company_count(${userId}::uuid) as n`);
  const targets = [...new Set(companyIds)];
  const active = targets.length ? await tx.select({ id: companyUsers.companyId }).from(companyUsers)
    .where(and(eq(companyUsers.userId, userId), inArray(companyUsers.companyId, targets), eq(companyUsers.status, 'ACTIVE'))) : [];
  const adding = targets.length - active.length + created;
  if (adding > 0 && current + adding > MAX_COMPANIES_PER_USER) {
    throw new ConflictException({ message: companyLimitMessage(audience, current, adding), code: USER_COMPANY_LIMIT_CODE, limit: MAX_COMPANIES_PER_USER });
  }
}
```

- [ ] **Passo 4: os três pontos de inclusão (R21).**
  - **`companies.service.ts`:**
    - acrescente `import { assertCompanyLimit } from '../permissions/company-limit.js';`;
    - no passo 2 de `create`, troque o comentário "o limite de empresas entra na Tarefa 12" por "e aplica o limite (R21)";
    - depois de `await this.accounts.owner(accountId, userId, tx, true, true);`, acrescente `await assertCompanyLimit(tx, userId, 'create', [], 1);`.
  - **`users.service.ts`:** acrescente `import { assertCompanyLimit } from '../permissions/company-limit.js';`.
  - **`grant`:** logo antes de `const added: string[] = [];`, acrescente:

```ts
    // R21 e R22: limite de empresas do convidado, depois de accounts (lockToken) e account_members, antes de company_users.
    await assertCompanyLimit(tx, userId, 'accept', companyIds);
```

  - **`applyCompanies`:** troque a linha `if (added.length) { await this.requireOwner(accountId, actor, tx, false, true); await this.checkSpace(tx, accountId, added.map(c => c.id), user.email); }` por:

```ts
    if (added.length) {
      await this.requireOwner(accountId, actor, tx, false, true);
      await this.checkSpace(tx, accountId, added.map(c => c.id), user.email);
      // R21: limite de empresas do membro (mensagem sem contagem, R24). Reativar conta como inclusão.
      await assertCompanyLimit(tx, userId, 'member', added.map(c => c.id));
    }
```

- [ ] **Passo 5:** rode o teste. Esperado: PASS (9 testes). Se o caso de concorrência falhar por um `40P01` (deadlock), **não** acrescente retry: reporte ao Arquiteto com a ordem das travas observada. Isso contraria a R22.

- [ ] **Passo 6: regras estáticas (T-L7d e T-L8).** Em `source-rules.test.ts`, acrescente:

```ts
describe('Spec 01: T-L7d, só os três pontos de inclusão gravam vínculo ativo', () => {
  it('insert em companyUsers ou reativação só em companies.service e users.service, ambos com o limite', () => {
    const allowed = new Set(['src/companies/companies.service.ts', 'src/users/users.service.ts']);
    const writers = ALL.filter((file) => /\.insert\(companyUsers\)|\.update\(companyUsers\)\.set\(\{[^}]*status:\s*'ACTIVE'/.test(read(file)));
    expect(writers.filter((file) => !allowed.has(file))).toEqual([]);
    for (const file of allowed) expect(read(file)).toContain('assertCompanyLimit(');
  });
});

describe('Spec 01: T-L8, origem de accountIds (R4)', () => {
  it('accountIds não vazio só nos arquivos da allowlist', () => {
    const ACCOUNT_IDS_ALLOWLIST = new Set([
      'src/users/users.service.ts',           // R4a (asOwner), R4c (convite), R4e (expireDue)
      'src/companies/companies.service.ts',   // R4d (passo 2 da criação)
      'src/assistant/actions/action.service.ts', // R4b (Actor titular)
      'src/accounts/accounts.service.ts',     // R4f (applySubscription)
    ]);
    const offenders = ALL.filter((file) => /accountIds:\s*\[(?!\s*\])/.test(read(file)) && !ACCOUNT_IDS_ALLOWLIST.has(file));
    expect(offenders).toEqual([]);
  });
});
```

- [ ] **Passo 7:** `npm run test -w @gestaonf/api -- tests/rls/source-rules.test.ts`. Esperado: PASS.

### Checkpoint E3

- [ ] Rode, numa linha só:
  - `tests/rls/tenant-context.test.ts`, `tests/rls/links-definers.test.ts`, `tests/rls/links-policies.test.ts`, `tests/rls/links-paths.test.ts`, `tests/rls/links-owner.test.ts`, `tests/rls/company-limit.test.ts`, `tests/rls/source-rules.test.ts`, `tests/rls/rls-catalog.test.ts` e `tests/rls/rls-nero-actions.test.ts`;
  - `tests/users-service-characterization.test.ts`, `tests/invitation-acceptance-characterization.test.ts`, `tests/security-boundaries-characterization.test.ts` e `tests/nero-users.test.ts`;
  - todos com `npm run test -w @gestaonf/api -- <arquivos>`.

  Depois, `npm run backend:typecheck`. Esperado: verde.
- [ ] **A suíte inteira ainda não.** Os workers, o Nero fora das ações e o formulário público entram na E4. A suíte inteira roda no Checkpoint E5.
- [ ] **Revisor:**
  - R13 a R24;
  - a ordem de travas da R22 no `grant` e em `applyCompanies`;
  - as três mensagens da R24 com o número vindo da constante;
  - o 403/404 preservado;
  - nenhum caminho do titular sem `asOwner`;
  - as allowlists da T-L7d e da T-L8 sem arquivo a mais.

---

# Etapa E4: pontos de entrada fora do HTTP (R25, R26)

Regra desta etapa:
- cada ponto de entrada recebe o contexto **por item**;
- a empresa vem da linha lida ou reservada, ou do resolvedor (origens da I5);
- nenhum caminho monta `accountIds`, porque T-L8 não permite.

Um caminho novo que aparecer recebe o mesmo tratamento e vai para o registro, como R26.

### Tarefa 13: Nero e WhatsApp (execução, elegibilidade e acompanhamento)

**Arquivos:**
- Modificar:
  - `backend/src/assistant/execution-context.ts:31-37`;
  - `backend/src/whatsapp/whatsapp-link.service.ts:29-51`;
  - `backend/src/assistant/fiscal/nfse-followup.service.ts:162`.
- Criar: `backend/tests/rls/links-entrypoints.test.ts`.

- [ ] **Passo 1: base do arquivo de teste e teste que falha**

```ts
// backend/tests/rls/links-entrypoints.test.ts
// Spec RLS 01, R25 e T-L6: cada ponto de entrada fora do HTTP, rodando como gestaonf_app, sem contexto prévio.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { and, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { loadExecutionContext } from '../../src/assistant/execution-context.js';
import type { DatabaseService } from '../../src/database/database.module.js';
import { currentContext } from '../../src/database/tenant-context.js';
import { AUTH_TEST_SECRET } from '../helpers/auth-test-kit.js';
import { appDatabaseOf, createContext, createTestDatabase, seedCompany, type TestDb } from '../helpers/crm-test-env.js';
import { seedLinks, type LinksMatrix } from './links-seed.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let database: DatabaseService;
let m: LinksMatrix;

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY', Buffer.alloc(32, 5).toString('base64'));
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY_ID', 'rls-links');
  vi.stubEnv('EMAIL_PAYLOAD_PREVIOUS_KEYS', '{}');
  vi.stubEnv('WEB_ORIGIN', 'http://localhost:3001');
  env = await createTestDatabase('rls_links_entry');
  await env.migrate();
  m = await seedLinks(env.db);
  database = appDatabaseOf(env.db);
}, 90_000);
afterAll(async () => { await env?.drop(); vi.unstubAllEnvs(); });

describe('R25: Nero', () => {
  it('loadExecutionContext sem contexto prévio: ator e fuso da empresa; sem vínculo, null', async () => {
    const base = { channel: 'WHATSAPP' as const, userId: m.u, companyId: m.a1, companyLinkId: randomUUID(), companyName: 'A1',
      linkId: randomUUID(), conversationId: randomUUID(), runId: randomUUID() };
    const ctx = await loadExecutionContext(database.db, base);
    expect(ctx).toMatchObject({ userId: m.u, companyId: m.a1, actor: { companyId: m.a1, accountOwner: false } });
    expect(ctx?.timezone).toBeTruthy();
    expect(await loadExecutionContext(database.db, { ...base, companyId: m.a2 })).toBeNull();
  });
});
```

- [ ] **Passo 2:** rode `npm run test -w @gestaonf/api -- tests/rls/links-entrypoints.test.ts`. Esperado: FAIL com `rls_context_missing` na leitura do fuso.

- [ ] **Passo 3: `execution-context.ts`**
  - Acrescente `import { runWithContext } from '../database/tenant-context.js';`.
  - Troque a linha do `const [company] = ...` por:

```ts
  // R25 (Spec RLS 01): o fuso é lido no contexto da empresa que o resolveActor acabou de autorizar.
  // Dentro de transação, vale o contexto dela (o SET LOCAL já foi aplicado no BEGIN).
  const [company] = await runWithContext({ kind: 'user', userId: base.userId, companyIds: [base.companyId] }, () =>
    db.select({ timezone: companies.timezone }).from(companies).where(eq(companies.id, base.companyId)).limit(1));
```

- [ ] **Passo 4: `whatsapp-link.service.ts`**
  - Acrescente `runAsMember` ao import de `../permissions/permission-resolver.js`.
  - `linkedCompanies` não muda.
  - Troque `eligibleCompanies` e `hasLinkedCompanies` por:

```ts
  /**
   * R25 (Spec RLS 01): vínculos pelo resolvedor; a leitura das empresas vinculadas ao número roda com essas empresas no contexto.
   * O resultado é o mesmo de antes: linkedCompanies já exigia vínculo ativo, empresa ativa e disponível.
   */
  private async linkedInContext(linkId: string, userId: string) {
    const memberships = await resolveMemberships(this.database.db, userId, 'all');
    const linked = memberships.length ? await runAsMember(userId, memberships, () => this.linkedCompanies(linkId, userId)) : [];
    return { memberships, linked };
  }

  /** Único ponto de elegibilidade do Nero: vínculo ativo e `nero.use` na empresa (Spec 9). */
  async eligibleCompanies(linkId: string, userId: string) {
    const { memberships, linked } = await this.linkedInContext(linkId, userId);
    const allowed = new Set(memberships.filter((membership) => can(membership.actor, 'nero.use')).map((membership) => membership.actor.companyId));
    return linked.filter((item) => allowed.has(item.companyId));
  }

  /** Distingue "sem empresa vinculada" de "sem permissão do Nero" na resposta. */
  async hasLinkedCompanies(linkId: string, userId: string) {
    return (await this.linkedInContext(linkId, userId)).linked.length > 0;
  }
```

  `canSend`, usado por `whatsapp-send` e `waha-delivery`, passa por `eligibleCompanies` e fica coberto. `hasLinkedCompanies` é achado da R26 (registro, A7).

- [ ] **Passo 5: `nfse-followup.service.ts:162`**
  - Acrescente `import { runWithContext } from '../../database/tenant-context.js';`.
  - Troque a linha do `const [company] = ...` em `access` por:

```ts
    // R25 (Spec RLS 01): nome da empresa da linha do acompanhamento, no contexto do usuário dela (origem: linha lida).
    const [company] = await runWithContext({ kind: 'user', userId: row.userId, companyIds: [row.companyId] }, () =>
      db.select({ tradeName: companies.tradeName }).from(companies).where(eq(companies.id, row.companyId)).limit(1));
```

- [ ] **Passo 6:** rode o teste. Esperado: PASS (1 teste). Depois, a regressão do Nero:
  - `npm run test -w @gestaonf/api -- tests/nero-multicompany.test.ts tests/nero-company-scope.test.ts tests/nero-company-isolation.test.ts tests/waha-delivery-mime.test.ts tests/nero-nfse-followup.test.ts`;
  - esperado: verde;
  - falha com `rls_*` ou `42501`: siga a tabela da Tarefa 18 (caminho de produção, reporte).

### Tarefa 14: workers por empresa (NFS-e, lembrete e limpeza de logo)

**Arquivos:**
- Modificar:
  - `backend/src/jobs/nfse-worker.service.ts:75,102-110`;
  - `backend/src/crm/meeting-reminder.service.ts:34-60`;
  - `backend/src/companies/company-logo.service.ts:205-226`.
- Teste: `backend/tests/rls/links-entrypoints.test.ts`.

- [ ] **Passo 1: testes que falham.** Acrescente aos imports:

```ts
import { CrmModule } from '../../src/crm/crm.module.js';
import { createLeadSchema } from '../../src/crm/crm.schemas.js';
import { LeadCaptureService } from '../../src/crm/lead-capture.service.js';
import { createMeetingSchema } from '../../src/crm/meeting.schemas.js';
import { MeetingReminderService } from '../../src/crm/meeting-reminder.service.js';
import { MeetingsService } from '../../src/crm/meetings.service.js';
import { CompanyLogoService } from '../../src/companies/company-logo.service.js';
import type { R2StorageService } from '../../src/files/r2-storage.service.js';
import type { NfseEventProcessorService } from '../../src/fiscal/nfse-event-processor.service.js';
import type { NfseProcessorService } from '../../src/fiscal/nfse-processor.service.js';
import { NfseWorkerService } from '../../src/jobs/nfse-worker.service.js';
import type { SaleNfseCancellationService } from '../../src/sales/sale-nfse-cancellation.service.js';
import { companyContext, withContext } from './context-kit.js';
```

  No fim do arquivo:

```ts
describe('R25: worker de NFS-e', () => {
  it('cada item da outbox roda no contexto de job da empresa da linha reservada', async () => {
    const seen: unknown[] = [];
    const record = <T>(value: T) => vi.fn(async () => { seen.push(currentContext()); return value; });
    const processor = { process: record('DONE'), archive: record(undefined), discardUnsentDps: record(undefined) };
    const worker = new NfseWorkerService(database, processor as unknown as NfseProcessorService,
      { process: record('DONE') } as unknown as NfseEventProcessorService, { apply: record('DONE') } as unknown as SaleNfseCancellationService);
    await env.db.insert(s.integrationOutbox).values({ topic: 'nfse.process', payload: { companyId: m.a1, dpsId: randomUUID() } });
    await env.db.insert(s.integrationOutbox).values({ topic: 'nfse.event', payload: { companyId: m.b1, eventId: randomUUID() } });
    await worker.dispatchOne();
    await worker.dispatchOne();
    expect(seen).toHaveLength(2);
    expect(seen).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'job', userId: null, companyIds: [m.a1] }),
      expect.objectContaining({ kind: 'job', userId: null, companyIds: [m.b1] }),
    ]));
  });
});

describe('R25: lembrete de reunião', () => {
  it('cada ocorrência é tratada no contexto de job da empresa dela', async () => {
    const crm = await createContext(env.db, CrmModule);
    try {
      const inA1 = <T extends object>(service: T) => withContext(service, companyContext(m.a1, m.ownerA));
      const author = { userId: m.ownerA, companyId: m.a1 };
      const lead = await inA1(crm.get(LeadCaptureService)).create(author, createLeadSchema.parse({ lead: { name: 'Maria Souza' } }), randomUUID());
      await inA1(crm.get(MeetingsService)).create(author, createMeetingSchema.parse({ contactId: lead.leadId, opportunityId: lead.opportunityId,
        startsAt: '2030-01-15T10:00:00-03:00', endsAt: '2030-01-15T11:00:00-03:00', reminderMinutes: [30], allowConflict: false }), randomUUID());
      expect(await crm.get(MeetingReminderService).dispatchDue(new Date('2030-01-15T12:31:00.000Z'))).toMatchObject({ delivered: 1, canceled: 0 });
    } finally { await crm.close(); }
  });
});

describe('R25: limpeza de logo', () => {
  it('o arquivo vencido é tratado no contexto de job da empresa dele', async () => {
    const id = randomUUID(), prefix = `company-logos/${m.a1}/${id}`;
    await env.db.insert(s.companyLogoFiles).values({
      id, companyId: m.a1, createdByUserId: m.ownerA, requestKey: randomUUID(), requestHash: 'a'.repeat(64), inputMimeType: 'image/webp', expectedBytes: 10,
      mimeType: 'image/webp', sizeBytes: 10, width: 128, height: 128, sha256: 'b'.repeat(64), thumbSizeBytes: 10, thumbWidth: 128, thumbHeight: 128,
      bucket: 'bucket-teste', stagingKey: `uploads/${prefix}`, objectKey: `${prefix}/logo.webp`, thumbObjectKey: `${prefix}/logo-128.webp`,
      status: 'DELETING', uploadExpiresAt: new Date(Date.now() - 3_600_000), readyAt: new Date(),
    });
    const storage = { enabled: true, remove: vi.fn(async () => undefined) };
    expect(await new CompanyLogoService(database, storage as unknown as R2StorageService).cleanup()).toEqual({ cleaned: 1, failed: 0 });
    const [row] = await env.db.select().from(s.companyLogoFiles).where(eq(s.companyLogoFiles.id, id));
    expect(row.status).toBe('DELETED');
    expect(row.objectDeletedAt).not.toBeNull();
  });
});
```

  Se o insert de `companyLogoFiles` recusar alguma coluna, copie os valores de `attachLogo` em `tests/public-forms-http.test.ts:178`, mantendo `status: 'DELETING'` e `uploadExpiresAt` vencido.

- [ ] **Passo 2:** rode o teste. Esperado: FAIL nos três:
  - no worker, `seen` com `undefined`;
  - no lembrete, `canceled: 1` ou erro `rls_context_missing`;
  - na limpeza, `failed: 1`, porque o `catch` de `cleanup` engole o `42501`.

- [ ] **Passo 3: `nfse-worker.service.ts`**
  - Acrescente `import { runWithContext } from '../database/tenant-context.js';` e, antes da classe:

```ts
/** R25 (Spec RLS 01): o processamento de cada item roda no contexto de job da empresa da linha reservada. */
function inCompany<T>(companyId: string, fn: () => PromiseLike<T>): Promise<T> {
  return runWithContext({ kind: 'job', userId: null, companyIds: [companyId] }, fn);
}
```

  - Linha 75, troque `await this.processor.discardUnsentDps(...)` por `await inCompany(row.companyId, () => this.processor.discardUnsentDps(...))`, com os mesmos argumentos.
  - Linhas 102 a 105: troque `const result = job.topic === ... : await this.processor.process(...)` por:

```ts
      const result = await inCompany(companyId, async () => job.topic === 'nfse.sale_cancel' ? await this.saleCancellation.apply(companyId, String(job.payload.eventId ?? ''))
        : job.topic === 'nfse.archive' ? (await this.processor.archive(companyId, String(job.payload.documentId ?? '')), 'DONE')
        : job.topic === 'nfse.event' ? await this.events.process(companyId, String(job.payload.eventId ?? ''))
        : await this.processor.process(companyId, String(job.payload.dpsId ?? '')));
```

  - Linha 110, envolva também o `discardUnsentDps` da conexão esgotada: `await inCompany(companyId, () => this.processor.discardUnsentDps(...))`.
  - As atualizações de `integrationOutbox`, `nfseDps` e `nfseDocumentEvents` ficam como estão; essas tabelas não são protegidas na 01.
  - **Armadilha:** um `payload.companyId` vazio ou inválido faz `runWithContext` lançar dentro do `try`. O job cai no `catch` e segue a retentativa de hoje. Não acrescente tratamento especial.

- [ ] **Passo 4: `meeting-reminder.service.ts`**
  - Acrescente `import { runWithContext } from '../database/tenant-context.js';`.
  - Em `dispatchDue`, troque `const result = await this.database.db.transaction(async (tx) => {` por:

```ts
      // R25 (Spec RLS 01): uma transação por ocorrência, no contexto de job da empresa da linha.
      const result = await runWithContext({ kind: 'job', userId: null, companyIds: [candidate.companyId] }, () => this.database.db.transaction(async (tx) => {
```

  - Feche com `}));` no lugar do `});` da transação. O corpo não muda.

- [ ] **Passo 5: `company-logo.service.ts` (`cleanup`)**
  - Acrescente `runWithContext` ao import de `../database/tenant-context.js` (ou crie o import).
  - A varredura passa a devolver a empresa: `select({ id: companyLogoFiles.id, companyId: companyLogoFiles.companyId })`.
  - Troque `const changed = await this.database.db.transaction(async tx => {` por:

```ts
        // R25 (Spec RLS 01): cada arquivo é tratado no contexto de job da empresa dona dele (origem: linha lida).
        const changed = await runWithContext({ kind: 'job', userId: null, companyIds: [candidate.companyId] }, () => this.database.db.transaction(async tx => {
```

  - Feche com `}));`.

- [ ] **Passo 6:** rode o teste. Esperado: PASS (4 testes). Depois:
  - `npm run test -w @gestaonf/api -- tests/crm-meetings-intx.test.ts tests/nfse-production.test.ts tests/nfse-sale-auto-cancel.test.ts`;
  - esperado: verde.

### Tarefa 15: despacho de e-mail (checagens fora da transação do claim)

**Arquivos:**
- Modificar: `backend/src/emails/email-dispatch.service.ts:54-70`.
- Teste: `backend/tests/rls/links-entrypoints.test.ts`.

- [ ] **Passo 1: conferir o pool.** As duas checagens passam a usar uma segunda conexão do pool `app` enquanto o claim segura a primeira.
  - Confira em `backend/src/database/database.module.ts` que `poolMax()` nunca devolve menos de 2 por padrão.
  - Se puder devolver 1, **pare** e reporte ao Arquiteto: haveria espera sem fim.

- [ ] **Passo 2: testes que falham.** Acrescente aos imports:

```ts
import { createHash, randomBytes } from 'node:crypto';
import { ACCOUNTANT, emailStack } from '../accountant-xml-fixtures.js';
```

  O `randomUUID` já está importado; junte os três no mesmo import de `node:crypto`. No fim do arquivo:

```ts
describe('R25: despacho de e-mail como gestaonf_app', () => {
  type Stack = ReturnType<typeof emailStack>;
  const appStack = () => emailStack(database.db as unknown as TestDb);
  const rowOf = async (id: string) => (await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.id, id)))[0];
  /** Deixa só a mensagem `id` na fila (preparo como administrador) e despacha pelo pool app. */
  async function dispatchOnly(stack: Stack, id: string) {
    await env.db.update(s.emailMessages).set({ sendStatus: 'CANCELED', encryptedPayload: null, encryptionKeyId: null })
      .where(and(inArray(s.emailMessages.sendStatus, ['QUEUED', 'RETRYING']), ne(s.emailMessages.id, id)));
    await env.db.update(s.emailMessages).set({ lastAttemptAt: new Date(0) }).where(isNotNull(s.emailMessages.lastAttemptAt));
    await stack.dispatcher.dispatchOne();
    return rowOf(id);
  }
  const enqueueMessage = (world: { companyId: string; ownerId: string }) => emailStack(env.db).emails.enqueue({ companyId: world.companyId, userId: world.ownerId },
    { to: ACCOUNTANT, subject: 'Assunto', message: 'Corpo.' }, `rls-links/${randomUUID()}`, 'MESSAGE');
  async function enqueueInvitation(world: { accountId: string; companyId: string; ownerId: string }) {
    const email = `delivered+${randomUUID().slice(0, 8)}@resend.dev`, token = randomBytes(32).toString('base64url');
    const [invite] = await env.db.insert(s.userInvitations).values({ accountId: world.accountId, invitedName: 'Convidada', emailNormalized: email,
      createdByUserId: world.ownerId, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 86_400_000) }).returning();
    await env.db.insert(s.userInvitationCompanies).values({ invitationId: invite.id, accountId: world.accountId, companyId: world.companyId });
    return env.db.transaction((tx) => emailStack(env.db).emails.enqueueInvitationInTx(tx, { companyId: world.companyId, userId: world.ownerId },
      { id: invite.id, version: invite.version, email, name: 'Convidada', accountName: 'Conta', companies: ['Empresa'] }, token));
  }

  it('mensagem do titular: ACCEPTED (vínculo do autor conferido no contexto da empresa)', async () => {
    const world = await seedCompany(env.db, 'Envio E1');
    const stack = appStack();
    expect(await dispatchOnly(stack, (await enqueueMessage(world)).id)).toMatchObject({ sendStatus: 'ACCEPTED' });
    expect(stack.send).toHaveBeenCalledTimes(1);
  });
  it('autor sem vínculo ativo: FAILED com company_access_revoked', async () => {
    const world = await seedCompany(env.db, 'Envio E2');
    const queued = await enqueueMessage(world);
    await env.db.update(s.companyUsers).set({ status: 'INACTIVE' }).where(and(eq(s.companyUsers.companyId, world.companyId), eq(s.companyUsers.userId, world.ownerId)));
    const stack = appStack();
    expect(await dispatchOnly(stack, queued.id)).toMatchObject({ sendStatus: 'FAILED', lastErrorCode: 'company_access_revoked' });
    expect(stack.send).not.toHaveBeenCalled();
  });
  it('convite válido: ACCEPTED', async () => {
    const world = await seedCompany(env.db, 'Envio E3');
    expect(await dispatchOnly(appStack(), (await enqueueInvitation(world)).id)).toMatchObject({ sendStatus: 'ACCEPTED' });
  });
  it('convite com empresa indisponível: CANCELED sem envio (Spec, seção 11)', async () => {
    const world = await seedCompany(env.db, 'Envio E4');
    const queued = await enqueueInvitation(world);
    await env.db.update(s.companies).set({ status: 'INACTIVE' }).where(eq(s.companies.id, world.companyId));
    const stack = appStack();
    expect(await dispatchOnly(stack, queued.id)).toMatchObject({ sendStatus: 'CANCELED', encryptedPayload: null });
    expect(stack.send).not.toHaveBeenCalled();
  });
});
```

- [ ] **Passo 3:** rode o teste. Esperado: FAIL nos quatro, com `rls_context_missing` na transação do claim.

- [ ] **Passo 4: implementação**
  - Acrescente `import { MAX_CONTEXT_COMPANIES, runWithContext } from '../database/tenant-context.js';`.
  - Acrescente os dois métodos privados à classe:

```ts
  /**
   * R25 (Spec RLS 01): as checagens nas tabelas protegidas saem da transação do claim e viram consultas avulsas, no contexto de job das
   * empresas da própria linha. Em READ COMMITTED, cada comando vê o mesmo que veria dentro do claim, que não altera essas tabelas.
   * Lotes de até MAX_CONTEXT_COMPANIES: um convite nunca fica preso por ter muitas empresas.
   */
  private async usableCompanies(companyIds: string[], authorId: string | null) {
    const usable: { id: string }[] = [];
    for (let i = 0; i < companyIds.length; i += MAX_CONTEXT_COMPANIES) {
      const chunk = companyIds.slice(i, i + MAX_CONTEXT_COMPANIES);
      usable.push(...await runWithContext({ kind: 'job', userId: authorId, companyIds: chunk }, () =>
        this.database.db.select({ id: companies.id }).from(companies).where(and(inArray(companies.id, chunk), companyAvailable(companies.id)))));
    }
    return usable;
  }

  private async authorMembership(companyId: string, authorId: string) {
    const [member] = await runWithContext({ kind: 'job', userId: authorId, companyIds: [companyId] }, () =>
      this.database.db.select({ id: companyUsers.userId, ownerUserId: accounts.ownerUserId }).from(companyUsers)
        .innerJoin(companies, eq(companies.id, companyUsers.companyId)).innerJoin(accounts, eq(accounts.id, companies.accountId))
        .where(and(eq(companyUsers.companyId, companyId), eq(companyUsers.userId, authorId), eq(companyUsers.status, 'ACTIVE'), eq(companies.status, 'ACTIVE'), companyAvailable(companies.id)))
        .limit(1));
    return member;
  }
```

  - Em `dispatchOne`, dentro do claim, troque a linha `const usable = targets.length ? await tx.select(...)...` por:

```ts
        const usable = targets.length ? await this.usableCompanies(targets.map(t => t.id), row.createdByUserId) : [];
```

  - Troque a linha `const [member] = await tx.select(...)...limit(1);` do bloco `if (companyId && authorId)` por `const member = await this.authorMembership(companyId, authorId);`.
  - O restante do claim não muda: as leituras de `userInvitations`, `userInvitationCompanies` e `emailMessages`, a ordem das decisões, `cancel` e `finish`.

- [ ] **Passo 5:** rode o teste. Esperado: PASS (8 testes). Depois:
  - `npm run test -w @gestaonf/api -- tests/email-outbox-characterization.test.ts tests/account-emails.test.ts tests/email-attachments.test.ts`;
  - esperado: verde.

### Tarefa 16: XML ao contador (varredura no `system`, F2)

**Arquivos:**
- Criar: `backend/src/fiscal/accountant-xml-candidates.ts`.
- Modificar:
  - `backend/src/fiscal/accountant-xml-delivery.service.ts:47,64-65,133-155`;
  - `backend/src/fiscal/fiscal.module.ts:24`;
  - `backend/tests/rls/source-rules.test.ts` (F2);
  - as construções manuais do serviço: `tests/accountant-xml-automation.test.ts:20,119,146`, `tests/accountant-xml-delivery.test.ts:30,190` e `tests/helpers/nero-xml-kit.ts:35`.
- Teste: `backend/tests/rls/links-entrypoints.test.ts`.

- [ ] **Passo 1: teste que falha.** Acrescente aos imports:

```ts
import { AccountantXmlCandidates } from '../../src/fiscal/accountant-xml-candidates.js';
import { AccountantXmlDeliveryService } from '../../src/fiscal/accountant-xml-delivery.service.js';
import { NfseXmlExportService } from '../../src/fiscal/nfse-xml-export.service.js';
import { SystemDatabaseService } from '../../src/database/system-database.service.js';
import { roleClientsOf } from '../helpers/crm-test-env.js';
import { productionWorld } from '../accountant-xml-fixtures.js';
```

  Junte `roleClientsOf` ao import existente de `crm-test-env.js` e `productionWorld` ao de `accountant-xml-fixtures.js`. No fim do arquivo:

```ts
describe('R25: XML ao contador', () => {
  it('varredura no pool system e processamento no contexto de job da empresa', async () => {
    await productionWorld(env.db);
    const stack = emailStack(database.db as unknown as TestDb);
    const candidates = new AccountantXmlCandidates(new SystemDatabaseService(roleClientsOf(env.db).systemClient));
    const service = new AccountantXmlDeliveryService(database, new NfseXmlExportService(database), stack.emails, stack.provider, candidates);
    // Fevereiro de 2030, dia 2 às 9h em São Paulo: janela aberta e janeiro de 2030 sem notas, então o resultado é EMPTY.
    expect(await service.runMonthlyAutomation(new Date('2030-02-02T12:00:00.000Z'))).toMatchObject({ empty: 1, failed: 0, retry: 0 });
  });
});
```

- [ ] **Passo 2:** rode o teste. Esperado: FAIL na importação de `accountant-xml-candidates.js`.

- [ ] **Passo 3: a varredura**

```ts
// backend/src/fiscal/accountant-xml-candidates.ts
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { companyAvailable } from '../accounts/account-policy.js';
import { SystemDatabaseService } from '../database/system-database.service.js';

export type AccountantXmlCandidate = { companyId: string; ownerUserId: string; period: string; localDay: number };

/**
 * Varredura do envio automático ao contador (Spec RLS 01, R25 e R29; exceção 2 da Spec 05). Atravessa empresas,
 * por isso roda no pool system (allowlist do F2). Devolve só as chaves; cada empresa é processada no pool app, no contexto de job dela.
 */
@Injectable()
export class AccountantXmlCandidates {
  constructor(@Inject(SystemDatabaseService) private readonly system: SystemDatabaseService) {}

  async due(now: Date): Promise<AccountantXmlCandidate[]> {
    const at = now.toISOString();
    const local = sql`(${at}::timestamptz at time zone c.timezone)`;
    return [...await this.system.db.execute<AccountantXmlCandidate>(sql`<a mesma consulta de accountant-xml-delivery.service.ts:137-145, sem mudar uma vírgula>`)];
  }
}
```

  Copie a consulta da linha 137 até a 145 (do `select c.id as "companyId"` até o `order by c.id`) para o lugar indicado.

- [ ] **Passo 4: o serviço**
  - Troque `type Candidate = { ... }` (linha 47) por `type Candidate = AccountantXmlCandidate;`.
  - Acrescente os imports:
    - `import { AccountantXmlCandidates, type AccountantXmlCandidate } from './accountant-xml-candidates.js';`;
    - `import { runWithContext } from '../database/tenant-context.js';`.
  - No construtor, acrescente o 5º parâmetro `@Inject(AccountantXmlCandidates) private readonly candidates: AccountantXmlCandidates`.
  - Em `runMonthlyAutomation`, troque as linhas de `const at = ...` até o fim do `execute(...)` por `const candidates = await this.candidates.due(now);`.
  - No laço, troque `this.processAutomatic(candidate, now)` por:

```ts
runWithContext({ kind: 'job', userId: candidate.ownerUserId, companyIds: [candidate.companyId] }, () => this.processAutomatic(candidate, now))
```

    O `.catch(...)` continua igual. A transação de falha (`recordAutomaticFailure`) roda dentro de `processAutomatic` e herda o contexto.
  - Se `companyAvailable` deixar de ser usado no arquivo, remova-o do import.

- [ ] **Passo 5: registro e construções manuais**
  - `fiscal.module.ts`: acrescente `AccountantXmlCandidates` a `providers` e a `exports`.
  - Nas construções manuais listadas em **Arquivos**, acrescente o 5º argumento com o **mesmo banco administrador** que a linha já usa. Elas continuam como administrador, pela regra da Tarefa 17 da 00:
    - nos testes: `new AccountantXmlCandidates({ db } as unknown as SystemDatabaseService)`, ou `{ db: env.db }`, conforme a linha;
    - no `nero-xml-kit.ts`: `new AccountantXmlCandidates(database as unknown as SystemDatabaseService)`.
  - No módulo de teste de `accountant-xml-delivery.test.ts:190`, acrescente `AccountantXmlCandidates` a `providers`.

- [ ] **Passo 6: F2.** Em `source-rules.test.ts`, acrescente ao `SYSTEM_ALLOWLIST`:

```ts
  'src/fiscal/accountant-xml-candidates.ts',  // varredura do XML ao contador (Spec RLS 01, R25 e R29)
```

- [ ] **Passo 7:** rode o teste. Esperado: PASS (9 testes).
  - Erro `permission denied` do papel `system` em `company_settings` ou `accountant_xml_deliveries`: **pare** e reporte. São os grants da 00, não um ajuste desta tarefa.
  - Depois, rode `npm run test -w @gestaonf/api -- tests/accountant-xml-automation.test.ts tests/accountant-xml-delivery.test.ts tests/nero-xml-accountant.test.ts tests/nero-xml-whatsapp.test.ts tests/rls/source-rules.test.ts`. Esperado: verde.

### Tarefa 17: formulário público (`view`, `logo` e `submit`)

**Arquivos:**
- Modificar: `backend/src/crm/form-submission.service.ts:55-110`.
- Teste: `backend/tests/rls/links-entrypoints.test.ts`.

- [ ] **Passo 1: teste que falha.** Acrescente aos imports:

```ts
import { FormSubmissionService } from '../../src/crm/form-submission.service.js';
import { seedForm } from './links-seed.js';
```

  Junte `seedForm` ao import existente de `links-seed.js`. No fim do arquivo:

```ts
describe('R25: formulário público', () => {
  it('view e logo pelo resolvedor DEFINER; apagado e inexistente dão o 404 de hoje', async () => {
    const crm = await createContext(env.db, CrmModule);
    try {
      const forms = crm.get(FormSubmissionService);
      await seedForm(env.db, m.a1, m.ownerA, 'campanha-a1');
      await seedForm(env.db, m.a1, m.ownerA, 'campanha-apagada', true);
      // INACTIVE devolve antes de validar os campos: o teste mede só a leitura de companies e da disponibilidade.
      await env.db.update(s.crmForms).set({ status: 'INACTIVE' }).where(eq(s.crmForms.slug, 'campanha-a1'));
      const [a1] = await env.db.select({ tradeName: s.companies.tradeName }).from(s.companies).where(eq(s.companies.id, m.a1));
      expect(await forms.view('campanha-a1')).toMatchObject({ status: 'INACTIVE', company: { tradeName: a1.tradeName, logoUrl: null } });
      await expect(forms.view('campanha-apagada')).rejects.toMatchObject({ status: 404 });
      await expect(forms.view('nao-existe')).rejects.toMatchObject({ status: 404 });
      await expect(forms.logo('campanha-a1')).rejects.toMatchObject({ status: 404 }); // sem logo: o 404 de hoje, e não 42501
    } finally { await crm.close(); }
  });
});
```

- [ ] **Passo 2:** rode o teste. Esperado: FAIL com `rls_context_missing` em `view` e `logo`.

- [ ] **Passo 3: implementação**
  - Acrescente `import { runWithContext, type TenantContext } from '../database/tenant-context.js';`.
  - Logo depois de `formNotFound`, acrescente:

```ts
const publicContext = (companyId: string): TenantContext => ({ kind: 'public', userId: null, companyIds: [companyId] });
```

  - Na classe, acrescente:

```ts
  /** R25 (Spec RLS 01): formulário não apagado pelo slug, no resolvedor DEFINER, antes de qualquer transação (contexto público vazio). */
  private async publicForm(slug: string): Promise<{ form_id: string; company_id: string } | undefined> {
    const [row] = await runWithContext({ kind: 'public', userId: null, companyIds: [] }, () =>
      this.database.db.execute<{ form_id: string; company_id: string }>(sql`select form_id, company_id from public.app_resolve_public_form(${slug})`));
    return row;
  }
```

  - **`view`:** depois do teste de `SLUG_PATTERN`, acrescente `const form = await this.publicForm(slug); if (!form) throw formNotFound();`. Envolva a consulta atual em `runWithContext(publicContext(form.company_id), () => <consulta atual>)`. A consulta continua filtrando por `slug` e `deletedAt`.
  - **`logo`:** a mesma mudança. Envolva só a consulta; a leitura do arquivo no R2 continua fora do contexto.
  - **`submit`:** a busca de `ref` continua como está. `crm_forms` não é protegida na 01, e `ref.companyId` vem da linha lida (adaptação A3). Troque a linha do `work` por:

```ts
    // R25 (Spec RLS 01): a transação da captação roda no contexto público da empresa do formulário (origem: linha lida).
    const work = () => runWithContext(publicContext(ref.companyId), () => this.database.db.transaction((tx) => this.submitInTx(tx, ref, input, key)));
```

- [ ] **Passo 4:** rode o teste. Esperado: PASS (10 testes). Depois:
  - `npm run test -w @gestaonf/api -- tests/form-submission.test.ts tests/form-submission-concurrency.test.ts tests/public-forms-http.test.ts tests/crm-form-entries.test.ts`;
  - esperado: verde.

### Checkpoint E4

- [ ] Rode, numa linha só, com `npm run test -w @gestaonf/api -- <arquivos>`:
  - `tests/rls/links-entrypoints.test.ts` e `tests/rls/source-rules.test.ts`;
  - os arquivos de regressão das Tarefas 13 a 17.

  Depois, rode `npm run backend:typecheck`. Esperado: verde.
- [ ] Liste no relatório os caminhos encontrados além da R25 (R26), com arquivo, linha e origem da empresa.
- [ ] **Revisor:**
  - R25 e R26;
  - em cada ponto, a empresa vem da linha lida ou reservada, ou do resolvedor (I5), e nunca de entrada externa;
  - nenhum `accountIds` fora da allowlist;
  - as checagens do e-mail têm a mesma ordem de decisões de antes;
  - `submit` sem mudança de comportamento (A3);
  - nenhum `catch` novo que esconda erro de RLS.

---

# Etapa E5: oráculo, planos, bench e verificação final (T-L6, T-F7, R27)

### Tarefa 18: suíte inteira como `gestaonf_app` (T-L6) e triagem

**Arquivos:**
- Modificar: `backend/tests/rls/links-entrypoints.test.ts` e os testes apontados pela triagem.

- [ ] **Passo 1: complemento de T-L9.** Prova que o contexto de contratação usado no aceite de um convite de B não abre A. No fim de `links-entrypoints.test.ts`, acrescente (inclua `runWithContext` no import de `tenant-context.js`):

```ts
describe('T-L9: o contexto do aceite de um convite de B não abre a contratação A', () => {
  it('U com a contratação B não vê A2, nem os membros de V, nem a linha de A', async () => {
    const asAccountB = { kind: 'user' as const, userId: m.u, companyIds: [], accountIds: [m.accountB] };
    const ids = (await runWithContext(asAccountB, () => database.db.select({ id: s.companies.id }).from(s.companies))).map((r) => r.id);
    expect(ids).toContain(m.b1);
    expect(ids).not.toContain(m.a1);
    expect(ids).not.toContain(m.a2);
    const members = await runWithContext(asAccountB, () => database.db.select({ accountId: s.accountMembers.accountId }).from(s.accountMembers));
    expect(members.every((r) => r.accountId === m.accountB)).toBe(true);
    const accounts = await runWithContext(asAccountB, () => database.db.select({ id: s.accounts.id }).from(s.accounts));
    expect(accounts.map((r) => r.id)).toEqual([m.accountB]);
  });
});
```

  Rode o teste. Esperado: PASS de primeira. As policies já estão na 0083; o teste só fecha a cobertura.

- [ ] **Passo 2: suíte inteira.** Rode `npm run backend:test`. Cada falha nova tem uma única correção permitida:

| Sintoma | Onde | Correção |
|---|---|---|
| `rls_context_missing` num teste que chama um serviço de domínio direto (`app.get(X).metodo(...)`) que lê empresa, contratação ou vínculo | só no teste | `withContext(app.get(X), companyContext(empresa, usuario))` ou `asCompany(...)` em volta da chamada, como o guard faria |
| `rls_company_context_missing` | só no teste | o teste usou `asUser` onde precisa de empresa: troque por `companyContext` |
| `rls_context_missing` com a pilha em `userLinks`/`app_user_memberships`, numa chamada direta de `resolveActor`/`resolveMemberships` com `env.db` ou `db: TestDb` | só no teste | passe `appDatabaseOf(env.db).db` (na fixture, `appDatabaseOf(db).db`). Fora de transação, o resolvedor abre o próprio contexto e precisa do cliente contextual (R9) |
| o mesmo erro dentro de um serviço construído com `{ db } as unknown as DatabaseService` | só no teste | troque a construção por `adminContextDatabaseOf(env.db)`: continua administrador (sem RLS) e o `SET LOCAL` chega ao DEFINER. Não converta para `appDatabaseOf` |
| `403 Sem acesso ativo à empresa` (ou negação equivalente) num teste que chama o serviço com um ator cuja empresa não está no contexto | só no teste | o caso testa contexto divergente do ator: espere o 403. Para provar o SQL, isole a autorização como no T-E5 |
| `new row violates row-level security policy` num preparo de teste que grava empresa, vínculo ou contratação de outra contratação pelo serviço | só no teste | mova esse preparo para o `env.db` (administrador) |
| `409 USER_COMPANY_LIMIT_REACHED` num preparo que cria mais de 10 empresas para o mesmo usuário pelo serviço | só no teste | crie as empresas excedentes pelo `env.db`. **Nunca** suba a constante nem desligue o limite |
| erro de RLS numa chamada `app.inject(...)`, numa ferramenta ou ação do Nero, no suporte, num worker ou num job | caminho de produção | **não corrija no teste.** Pare e reporte ao Arquiteto com a pilha: é um caminho sem contexto que a R25 não previu (R26) |
| comportamento diferente sem erro de RLS (status, mensagem, contagem) | caminho de produção | pare e reporte: a R30 proíbe mudança de regra |
| `rls-plans.test.ts` (F7 da 00) difere só em nós das 5 tabelas da 01 | só no teste | aplique `pilotNodes` (abaixo) e regenere com `RLS_PLANS_UPDATE=1` só os snapshots cuja diferença se limita a esses nós. Diferença em `customers`, `services` ou `service_municipal_tax_codes`: pare e reporte |
| teste parado numa migration anterior à 0083 que chama o resolvedor (`rls_context_missing`, ou `app_user_memberships` inexistente) | só no teste | os casos que precisam do schema atual vão para um `describe` próprio com `beforeAll(() => env.migrate())`, sem depender da ordem dos `it`, e usam `appDatabaseOf(env.db).db`. Colunas provisórias (`ALTER TABLE ... ADD COLUMN`) saem |
| `rls-plans.test.ts` falha só na suíte inteira com troca entre índices que começam por `company_id` (ex.: `customers_company_created_id_idx` ↔ `customers_company_id_id_uq`) e passa ao rodar o arquivo sozinho | instabilidade do planner, não regressão | não regenere o snapshot. Registre. Se repetir, reporte ao Arquiteto com o diff e com `select relpages, relallvisible, reltuples from pg_class where relname in ('customers','services')`, coletado no banco do teste. Se falhar também com o arquivo sozinho, trate como regressão |

  As construções com `{ db } as unknown as DatabaseService` continuam como administrador até as Specs 03 e 05; não as converta para `appDatabaseOf`. A única troca permitida é por `adminContextDatabaseOf(env.db)`, quando o serviço resolve vínculos fora de transação, porque ela mantém o administrador.

  **Helper `adminContextDatabaseOf` (Arquiteto, 12/12/2026; já criado na E3, junto com o uso em `nero-test-kit.ts` e `nero-crm-fixture.ts`, e aprovado pelo Revisor; aqui, só o confira).** Em `backend/tests/helpers/crm-test-env.ts`, acrescente `import { contextualClient } from '../../src/database/contextual-client.js';` e, depois de `appDatabaseOf`:

```ts
/**
 * Administrador (superusuário do teste, sem RLS) com o cliente contextual, para serviços construídos como `{ db }` que
 * resolvem vínculos fora de transação (Spec RLS 01, R9): o SET LOCAL chega ao DEFINER `app_user_memberships`.
 * Continua administrador até as Specs 03 e 05; não serve para provar RLS.
 */
export function adminContextDatabaseOf(db: TestDb): DatabaseService {
  return { db: drizzle(contextualClient(db.$client), { schema: s }) } as unknown as DatabaseService;
}
```

  Arquivos prováveis (chamam o resolvedor direto com `env.db`/`db`): `company-settings.test.ts`, `crm-forms-schema.test.ts`, `crm-proposals-intx.test.ts`, `crm-status-automation.test.ts`, `nero-company-isolation.test.ts`, `nero-crm-fixture.ts`, `nero-sales-fixture.ts`, `nfse-fixtures.ts`. Nenhum caminho de produção chama o resolvedor sem o cliente contextual (R26 conferida).

  **`pilotNodes` (linha da tabela sobre o F7 da 00; Arquiteto, 12/12/2026).** Com `companies_app`, `Index Only Scan companies (companies_pkey)` vira `Index Scan` nos snapshots da 00 que têm nós de `companies` (`customers-csv.json`, `reference/finance-overview-ledger.json`, `reference/sales-report.json`). Em `rls-plans.test.ts:161`, troque:

```ts
      if (!planCase.estimateFlip) expect(planShape(plan.withRls)).toEqual(planShape(plan.withoutRls));
```

  por:

```ts
      if (!planCase.estimateFlip) expect(planShape(pilotNodes(plan.withRls))).toEqual(planShape(pilotNodes(plan.withoutRls)));
```

  e acrescente, depois de `pilotViolations`:

```ts
/** A igualdade da 00 é do piloto; os nós das 5 tabelas da Spec 01 têm o F7 próprio (links-plans.test.ts). */
const pilotNodes = (nodes: string[]) => nodes.filter((node) => PILOT_TABLES.test(node) || pilotIndexes.has(node.match(/\(([^)]+)\)/)?.[1] ?? ''));
```

- [ ] **Passo 3:** repita até o verde. Registre no relatório:
  - a lista de arquivos de teste alterados, com a linha da tabela aplicada a cada um;
  - o número de testes, comparado com a linha de base da Tarefa 0 (a diferença só pode vir dos testes novos da 01).

- [ ] **Passo 4:** rode `npm run test -w @gestaonf/api -- tests/rls` 3 vezes seguidas. Esperado: verde nas três. As corridas da T-L7(e) não podem oscilar.

### Tarefa 19: F7, planos de execução (T-F7)

*Reescrita pelo Arquiteto em 12/12/2026 (conferência E0): a API real da 00 é `recordAppQueries` + `appDatabaseOf`; não existem `capturingClient` nem `policyIndexCond`.*

**Arquivos:**
- Modificar: `backend/tests/rls/plan-capture.ts` (só acréscimo; os snapshots da 00 não mudam).
- Criar: `backend/tests/rls/links-plans.test.ts` e os snapshots em `backend/tests/rls/plans/links/`.

- [ ] **Passo 1: helper.** No fim de `plan-capture.ts`:

```ts
/**
 * Spec 01, T-F7: Seq Scan, ou varredura de índice sem Index Cond (varredura completa do índice). O `enable_seqscan = off`
 * não elimina nenhuma das duas quando nenhum índice serve ao filtro.
 */
export function unboundedScans(node: PlanNode, out: string[] = []): string[] {
  const type = node['Node Type'];
  if (type === 'Seq Scan' || (/Index (Only )?Scan$/.test(type) && !node['Index Cond'])) {
    out.push(`${type}${node['Relation Name'] ? ` ${node['Relation Name']}` : ''}${node['Index Name'] ? ` (${node['Index Name']})` : ''}`);
  }
  for (const child of node.Plans ?? []) unboundedScans(child, out);
  return out;
}

/** Varreduras sem limite do mesmo SQL como dono (sem RLS) e como gestaonf_app com o contexto da requisição. */
export async function compareUnbounded(admin: Sql, appClient: Sql, context: TenantContext, captured: RecordedQuery) {
  return {
    withoutRls: unboundedScans(await explainRoot(admin, captured)),
    withRls: unboundedScans(await runWithContext(context, () => explainRoot(contextualClient(appClient), captured))),
  };
}
```

- [ ] **Passo 2: teste**

```ts
// backend/tests/rls/links-plans.test.ts
// Spec RLS 01, T-F7 (adaptação A4): com volume, as policies das 5 tabelas não acrescentam varredura sem limite
// e as consultas quentes mantêm o índice.
import 'reflect-metadata';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Sql } from 'postgres';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import type { DatabaseService } from '../../src/database/database.module.js';
import { runWithContext, type TenantContext } from '../../src/database/tenant-context.js';
import { resolveMemberships } from '../../src/permissions/permission-resolver.js';
import { UsersModule } from '../../src/users/users.module.js';
import { UsersService } from '../../src/users/users.service.js';
import { appDatabaseOf, createContext, createTestDatabase, recordAppQueries, roleClientsOf } from '../helpers/crm-test-env.js';
import { stubInvitationEmailEnv } from '../helpers/users-test-kit.js';
import { comparePlans, compareUnbounded, type CapturedQuery } from './plan-capture.js';
import { seedLinks, type LinksMatrix } from './links-seed.js';

const PLANS = fileURLToPath(new URL('./plans/links/', import.meta.url));
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let ctx: Awaited<ReturnType<typeof createContext>>;
let recorder: ReturnType<typeof recordAppQueries>;
let database: DatabaseService;
let users: UsersService;
let m: LinksMatrix;

/** Consulta quente da Spec 01: como dispará-la, o contexto de produção, o filtro do SQL gravado e o índice da tabela consultada. */
type PlanCase = { run: () => Promise<unknown>; context: () => TenantContext; sql: RegExp; index: string };
const inA1 = (): TenantContext => ({ kind: 'user', userId: m.u, companyIds: [m.a1] });
const CASES: Record<string, PlanCase> = {
  // R9: a consulta de vínculos depois do DEFINER, no contexto que o resolvedor monta (inclui o companyAvailable).
  'resolver-memberships': { run: () => resolveMemberships(database.db, m.u, 'all'),
    context: () => ({ kind: 'user', userId: m.u, companyIds: [m.a1, m.b1] }), sql: /\bcompany_users\b/, index: 'company_users_user_id_idx' },
  'companies-by-id': { run: () => runWithContext(inA1(), () => database.db.select({ id: s.companies.id }).from(s.companies).where(eq(s.companies.id, m.a1))),
    context: inA1, sql: /\bcompanies\b/, index: 'companies_pkey' },
  'company-users-by-company-user': { run: () => runWithContext(inA1(), () => database.db.select().from(s.companyUsers)
    .where(and(eq(s.companyUsers.companyId, m.a1), eq(s.companyUsers.userId, m.u)))), context: inA1, sql: /\bcompany_users\b/, index: 'company_users_pk' },
  // R17: capacityInTx (única consulta que lê user_invitation_companies), no contexto de contratação do asOwner.
  'capacity': { run: () => users.capacity(m.accountA, m.ownerA),
    context: () => ({ kind: 'user', userId: m.ownerA, companyIds: [], accountIds: [m.accountA] }), sql: /\buser_invitation_companies\b/, index: 'companies_account_id_id_uq' },
};

/**
 * Volume do F7, como na 00: 200 contratações com 10 empresas cada e 4 colaboradores por empresa, sem usuário acima de
 * 10 vínculos (R20). São ~2 mil empresas, ~10 mil linhas em company_users e ~8 mil em account_members. Com a matriz
 * pequena, o planner escolhe varredura completa só pelo tamanho. Abaixo de 30 mil linhas, o ANALYZE lê a tabela inteira
 * e os planos ficam estáveis.
 */
async function seedLinksVolume(client: Sql) {
  await client`insert into users (name, email, email_verified_at)
    select 'Volume ' || lpad(g::text, 4, '0'), 'volume-' || gen_random_uuid() || '@example.test', now() from generate_series(1, 1000) g`;
  await client`insert into accounts (owner_user_id, name, status, request_key, request_hash)
    select id, 'Conta ' || name, 'ACTIVE', 'volume', repeat('0', 64) from users where name between 'Volume 0001' and 'Volume 0200'`;
  await client`insert into account_subscriptions (account_id, status, source) select id, 'ACTIVE', 'LEGACY_DEV' from accounts where request_key = 'volume'`;
  await client`insert into companies (account_id, trade_name) select a.id, 'Fundo ' || g from accounts a, generate_series(1, 10) g where a.request_key = 'volume'`;
  await client`insert into company_users (company_id, user_id, role)
    select c.id, a.owner_user_id, 'OWNER' from companies c join accounts a on a.id = c.account_id where a.request_key = 'volume'`;
  await client`with fundo as (select id, row_number() over (order by id) as n from companies where trade_name like 'Fundo %'),
      member as (select id, row_number() over (order by name) - 1 as k from users where name between 'Volume 0201' and 'Volume 1000')
    insert into company_users (company_id, user_id, role)
    select f.id, mb.id, 'COLLABORATOR' from fundo f cross join generate_series(0, 3) j join member mb on mb.k = (f.n * 4 + j) % 800`;
  await client`insert into account_members (account_id, user_id, role_label)
    select distinct c.account_id, cu.user_id, 'COLLABORATOR' from company_users cu join companies c on c.id = cu.company_id
    where c.trade_name like 'Fundo %' and cu.role = 'COLLABORATOR'`;
  // VACUUM, além do ANALYZE: com o mapa de visibilidade fixo, o planner não troca Bitmap Heap Scan por Index Only Scan entre execuções.
  for (const table of ['users', 'accounts', 'account_subscriptions', 'account_members', 'companies', 'company_users']) await client.unsafe(`vacuum analyze ${table}`);
}

beforeAll(async () => {
  stubInvitationEmailEnv();
  env = await createTestDatabase('rls_links_plans');
  await env.migrate();
  m = await seedLinks(env.db);
  await seedLinksVolume(env.client);
  ctx = await createContext(env.db, UsersModule);
  users = ctx.get(UsersService);
  database = appDatabaseOf(env.db);
  recorder = recordAppQueries(env.db);
}, 120_000);
afterAll(async () => { recorder?.stop(); await ctx?.close(); await env?.drop(); vi.unstubAllEnvs(); });

async function capturedFor(planCase: PlanCase): Promise<CapturedQuery[]> {
  recorder.queries.length = 0;
  await planCase.run();
  const queries = recorder.queries.filter((item) => planCase.sql.test(item.query));
  expect(queries.length).toBeGreaterThan(0);
  return queries;
}
/** Diferença de multiconjunto: varreduras sem limite que só existem com RLS. */
function addedByRls(withRls: string[], withoutRls: string[]) {
  const added = [...withRls];
  for (const node of withoutRls) { const i = added.indexOf(node); if (i >= 0) added.splice(i, 1); }
  return added;
}
const stable = (plans: unknown[]) => [...plans].sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)));
function matchSnapshot(file: string, snapshot: unknown) {
  if (process.env.RLS_PLANS_UPDATE === '1' || !existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(snapshot, null, 2)}\n`);
  }
  expect(snapshot).toEqual(JSON.parse(readFileSync(file, 'utf8')));
}

describe('F7 (Spec 01): com volume, as policies das 5 tabelas não acrescentam varredura sem limite', () => {
  it.each(Object.keys(CASES))('%s', async (name) => {
    const planCase = CASES[name];
    const { appClient } = roleClientsOf(env.db);
    const plans: string[][] = [];
    for (const query of await capturedFor(planCase)) {
      const unbounded = await compareUnbounded(env.client, appClient, planCase.context(), query);
      // Uma varredura sem limite que já existia sem RLS (ex.: user_invitations, fora da 01) não é do RLS.
      expect(addedByRls(unbounded.withRls, unbounded.withoutRls)).toEqual([]);
      plans.push((await comparePlans(env.client, appClient, planCase.context(), query)).withRls);
    }
    expect(plans.flat().join('\n')).toContain(`(${planCase.index})`);
    matchSnapshot(`${PLANS}${name}.json`, stable(plans));
  });
});
```

- [ ] **Passo 3:** rode `npm run test -w @gestaonf/api -- tests/rls/links-plans.test.ts tests/rls/rls-plans.test.ts`. Esperado:
  - PASS (4 testes novos) e 4 arquivos novos em `plans/links/`;
  - mais duas execuções, PASS sem alterar os arquivos.

- [ ] **Passo 4: se falhar**
  - `addedByRls` não vazio ou índice ausente: **não** ajuste o teste, não crie índice e não rode `RLS_PLANS_UPDATE=1`. Reporte ao Arquiteto com a saída de `comparePlans` e de `compareUnbounded`. Índice novo e mudança de policy são decisões de Spec.
  - Referência: com a policy `account_subscriptions_app` antiga (`IN (SELECT a.id FROM accounts a)`), `resolver-memberships` e `capacity` falhavam com `['Seq Scan accounts']`. A Tarefa 3 já traz a policy reescrita.

### Tarefa 20: bench do guard (seção 6 da Spec)

**Arquivos:**
- Criar: `backend/tests/rls/links-guard.bench.test.ts`.

- [ ] **Passo 1**

```ts
// backend/tests/rls/links-guard.bench.test.ts
// Spec RLS 01, seção 6: custo do guard (DEFINER + consulta) contra a consulta de vínculos sozinha. Só com RLS_BENCH=1.
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DatabaseService } from '../../src/database/database.module.js';
import { runWithContext } from '../../src/database/tenant-context.js';
import { resolveMemberships } from '../../src/permissions/permission-resolver.js';
import { appDatabaseOf, createTestDatabase } from '../helpers/crm-test-env.js';
import { seedLinks, type LinksMatrix } from './links-seed.js';

const RUNS = 300, WARMUP = 30;
const p50 = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
async function measure(fn: () => Promise<unknown>) {
  for (let i = 0; i < WARMUP; i++) await fn();
  const times: number[] = [];
  for (let i = 0; i < RUNS; i++) { const start = performance.now(); await fn(); times.push(performance.now() - start); }
  return p50(times);
}

describe.runIf(process.env.RLS_BENCH === '1')('bench do guard', () => {
  let env: Awaited<ReturnType<typeof createTestDatabase>>;
  let database: DatabaseService;
  let m: LinksMatrix;
  beforeAll(async () => { env = await createTestDatabase('rls_links_bench'); await env.migrate(); m = await seedLinks(env.db); database = appDatabaseOf(env.db); }, 90_000);
  afterAll(async () => { await env?.drop(); });

  it('base: a consulta de vínculos numa transação com contexto; novo: DEFINER + consulta', async () => {
    const base = await measure(() => runWithContext({ kind: 'user', userId: m.u, companyIds: [m.a1] }, () =>
      database.db.transaction((tx) => resolveMemberships(tx, m.u, [m.a1]))));
    const novo = await measure(() => resolveMemberships(database.db, m.u, [m.a1]));
    console.log(`rls_links_guard base_p50_ms=${base.toFixed(2)} novo_p50_ms=${novo.toFixed(2)} delta_ms=${(novo - base).toFixed(2)}`);
    expect(novo).toBeGreaterThan(0);
  });
});
```

- [ ] **Passo 2:** no PowerShell, rode:

```powershell
$env:RLS_BENCH='1'; npm run test -w @gestaonf/api -- tests/rls/links-guard.bench.test.ts; Remove-Item Env:RLS_BENCH
```

  - Rode com a máquina ociosa (sem a suíte, outro agente ou build em paralelo), em 5 pares: primeiro o controle (C4 da 00), depois o guard, ambos com `--silent=false` (método revisto pelo Arquiteto em 13/12/2026):

```powershell
$env:RLS_BENCH='1'; npm run test -w @gestaonf/api -- tests/rls/contextual-client.bench.test.ts --silent=false; npm run test -w @gestaonf/api -- tests/rls/links-guard.bench.test.ts --silent=false; Remove-Item Env:RLS_BENCH
```

  - Anote no registro as 5 linhas `rls_c4` e as 5 linhas `rls_links_guard`.
  - Um par vale se o controle passar (Δ do C4 ≤ 2 ms, como na aprovação da 00). Com menos de 3 pares válidos, a máquina não está ociosa: não conclua nada e repita depois.
  - Mediana do `delta_ms` dos pares válidos ≤ 2 ms: aceito. Registre a mediana e o custo estrutural: +3 idas ao banco por resolução fora de transação (BEGIN, `SET LOCAL` com o DEFINER e COMMIT).
  - Mediana acima de 2 ms com o controle passando: reporte ao Arquiteto. Não otimize por conta própria. Juntar o DEFINER e a consulta muda a R7 e a R9, e é decisão de Spec.

### Tarefa 21: verificação final

- [ ] `npm run backend:test`. Esperado: verde, com `tests/rls` inteiro.
- [ ] `npm run backend:typecheck`. Esperado: sem erros.
- [ ] `npm run db:check`. Esperado: sem erro. `npm run db:generate -w backend/database` não pode gerar mudanças.
- [ ] **R27.** Confira que a tela de criação de empresa mostra o `message` do erro.
  - Evidência lida pelo Arquiteto: `frontend/src/features/companies/CompanyPage.tsx:200-201` usa `save.error.message`, e `frontend/src/api/client.ts:325-328` extrai `message` do corpo.
  - Nenhuma alteração de frontend é esperada. Se o código tiver mudado e a mensagem não aparecer, reporte.
- [ ] `git status --short`. Esperado, sem commit:
  - os arquivos da tabela "Estrutura de arquivos";
  - `backend/src/fiscal/accountant-xml-candidates.ts`;
  - os testes de `backend/tests/rls/` (inclusive `plans/links/`);
  - a migration 0083 com o `meta/_journal.json` e o snapshot;
  - os testes ajustados na triagem e nas Tarefas 16 e 18.

  `.env` não aparece.
- [ ] **Revisor (revisão final integrada):** a funcionalidade inteira contra os critérios de aceite 1 a 8 da Spec 01 e a autorrevisão abaixo.

### Checkpoint E5

- [ ] Tarefas 18 a 21 verdes. O registro está preenchido com a contagem da suíte, os arquivos da triagem, os achados da R26 e os números do bench.
- [ ] Revisor aprovado.

---

## Checklist de implantação local (Pedro)

Depois da E5 aprovada. Tudo a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`.

1. `npm run infra:up`.
2. `npm run backend:dev`. O `predev` aplica a 0083. No log, a API e o worker sobem sem `rls_boot_check_failed`.
3. **Conferência no banco (como dono):**

```powershell
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in ('companies','company_users','accounts','account_members','account_subscriptions') order by 1"
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select proname, prosecdef from pg_proc where proname in ('app_company_ids_or_empty','app_account_ids','app_user_memberships','app_user_company_count','app_resolve_invitation','app_resolve_public_form') order by 1"
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select tablename, count(*) from pg_policies where tablename in ('companies','company_users','accounts','account_members','account_subscriptions') group by 1 order by 1"
```

   Esperado:
   - as 5 tabelas com `t`/`t`;
   - `prosecdef` falso em `app_company_ids_or_empty` e `app_account_ids`, e verdadeiro nas outras 4;
   - policies por tabela: `companies` 3, `company_users` 3, `accounts` 4, `account_members` 4 e `account_subscriptions` 4.
4. **Teste rápido na interface:**
   - login;
   - lista de empresas e troca de empresa;
   - criar uma empresa;
   - como titular, abrir a página de usuários da contratação e conferir a lotação;
   - convidar um usuário e aceitar com ele, em outro navegador;
   - com um usuário de 10 empresas, tentar a 11ª, que deve mostrar a mensagem da R24;
   - uma pergunta ao Nero, se o WhatsApp local estiver ligado;
   - abrir e enviar o formulário público;
   - no log do worker, nenhum `42501` nem `rls_*` por 5 minutos (NFS-e, e-mail, lembretes, logo e XML).
5. Falhou com `rls_*`, `42501` ou `permission denied`: anote a tela e a ação e acione a sessão principal. Não ajuste o banco à mão.
6. **Docker completo (opcional, perfil `full`):**
   - `pg_dump` do banco;
   - `docker compose --profile full up -d --build`: o serviço `migrate` aplica a 0083 antes de `api` e `worker`;
   - o mesmo teste rápido.

**Reversão local:**
- **Nível A, com o sistema no ar:** abra `docker compose exec postgres psql -U gestaonf -d gestaonf` e cole o SQL de reversão da seção de produção (abaixo). O código da 01 continua funcionando com as tabelas sem RLS.
- **Nível B:** o nível A, mais a volta do código ao estado anterior a este Plan. Como não há commit, a forma de desfazer o working tree fica a critério do Pedro. Não há variável nova a desfazer.

**Depois do teste local (sessão principal, com autorização do Pedro):** atualizar o status da Spec 01 na Spec mestra.

---

## Integração com a worktree de cobrança (`feat/planos-cobranca`)

**Situação em 13/12/2026.** A worktree `C:\Users\pedro\Documents\GitHub\GestaoNF-planos-cobranca` parte do `bcc719d`.
- Tem `0083_billing_plans.sql`, `0084_billing_effects_authorization.sql` e `0085_billing_checkout_requests.sql`, com `when` 1796935083647, 1796937707457 e 1797119649211. Os três são menores que o `when` da `0083_rls_links` (1797128004965).
- A `0083_billing_plans.sql:143-181` troca os CHECKs de `account_subscriptions` e cria FKs para `accounts` e `companies`.
- Cria 7 tabelas, classificadas no catálogo como Spec `10`, pendentes.
- O código lê as 5 tabelas da 01 sem contexto: `billing-views.ts:54`, `billing-owner.ts:12-16`, e o webhook, o agendador e o reconciliador sobre `AccountTx`.
- Troca `companyAccount` por `planSlotAccount` e `defaultPlansAccount`, e a R12 usa essa função.

**Risco.** O migrator do Drizzle só aplica migrations com `when` maior que o da última aplicada no banco. Mantidos os `when` atuais, qualquer banco que já tenha a `0083_rls_links` pula as migrations da cobrança sem erro. Isso vale para a produção depois da 01 e para o banco de dev compartilhado.

**Ordem de merge recomendada:** a RLS 01 primeiro, porque está aprovada e com a suíte verde. A cobrança faz rebase sobre ela. A ordem de implantação em produção é decisão do Pedro.

**Contrato para a cobrança entrar na main** (executado na worktree dela, depois do rebase):
1. **Numeração.** Renumerar as migrations para depois da última da main (hoje 0084 a 0086) e **regerar** journal e snapshots com o drizzle-kit, para que cada `when` fique maior que o da `0083_rls_links`. Conferir: `npm run db:check` sem diferença e `when` crescente em todo o journal.
2. **Migrations com dados.** Migration que altere dados das 5 tabelas faz `NO FORCE` e `FORCE` na mesma transação (Spec mestra 3.9) e passa no F8. Ler essas tabelas como dono funciona pela `_owner_definer`.
3. **Catálogo F1.** As 7 tabelas da Spec `10` ficam pendentes, com `PENDING_LIMIT` igual ao valor da main depois da 01 mais 7.
4. **R25 em todo ponto de entrada que toca as 5 tabelas:**
   - rotas: o contexto do guard, `runAsMember` ou `asOwner`;
   - webhook, agendador e reconciliador: a varredura entre contratações vai para o pool `system`, com entrada na allowlist da R29, e o processamento por contratação roda em `{ kind: 'job', userId: null, accountIds: [conta] }`, como na R18 e na R19;
   - UPDATE em `accounts` e `account_subscriptions` só em `job` com a contratação (WITH CHECK da R8). O INSERT do titular em contexto de usuário continua valendo (`createInTx`, `defaultPlansAccount`);
   - `companies.account_id` é imutável (trigger da 01).
5. **R12.** A criação de empresa continua em dois passos. No passo 1, em contexto de usuário, `planSlotAccount`/`defaultPlansAccount` substituem `companyAccount`. No passo 2, em contexto de contratação, ficam o limite e os INSERTs. Os testes da R12 e da T-L7 continuam passando.
6. **Antes do merge:** a suíte inteira como `gestaonf_app` (harness padrão, sem `asAdmin`), `tests/rls` 3 vezes, `backend:typecheck` e `db:check`. A triagem segue a tabela da Tarefa 18.
7. **Banco de dev compartilhado** (`127.0.0.1:5173/gestaonf`). Ele já tem as duas linhas aplicadas, com os `when` antigos. Depois da renumeração, o migrator tentaria reaplicar as migrations da cobrança. Antes do primeiro `predev` com o código integrado, recrie o banco de dev (com `pg_dump` antes) ou ajuste o journal dele, por decisão do Pedro.
8. **Produção.** O checklist abaixo usa N e `ultima` do journal do código implantado:
   - com a 01 implantada antes, a cobrança terá o próprio checklist, com N = 84;
   - com a cobrança antes, N passa a incluir as migrations dela, e a `0083_rls_links` precisa ser renumerada para depois delas (a mesma regra do item 1, na direção inversa).

## Checklist de implantação em produção (Neon + Railway; Spec 01, seção 7.2)

**Só o Pedro executa, e só com autorização explícita dele para aquela vez.** Nenhum agente aplica nada no Neon nem no Railway.

**Pré-requisitos:**
- a 00 implantada e estável em produção;
- o checklist local sem falhas;
- o código commitado, **sem** push para a branch que o Railway implanta (ou com o deploy automático desligado) até o passo 6.

**Alvo (desde 10/12/2026):** Neon, projeto `twilight-wave-71434519`, branch `production`, região **us-east-1**, com host `ep-….us-east-1.aws.neon.tech` e banco `neondb`.
- A 00 foi aplicada lá em 10/12: bootstrap em modo provider, migrate, papéis `gestaonf_app` e `gestaonf_system`, RLS e FORCE nas 3 tabelas do piloto.
- No Railway, `api` e `worker` usam `DATABASE_URL` (app), `SYSTEM_DATABASE_URL` e `SYSTEM_DATABASE_POOL_MAX=3`. Nenhuma variável usa o `neondb_owner`.
- O `neondb_owner` tem BYPASSRLS. Lá, as policies `_owner_definer` não fazem diferença, mas continuam necessárias para donos sem BYPASSRLS (F8, Contabo).

1. **Conferência, só leitura.**
   - No console do Neon, abra o projeto `twilight-wave-71434519` → branch `production` → Connection details, papel `neondb_owner`, conexão direta (sem `-pooler`). Anote o host. Ele precisa terminar em `.us-east-1.aws.neon.tech`. Se o projeto, a branch ou a região forem outros: pare.
   - No SQL Editor dessa branch:

```sql
select count(*) as migrations, max(created_at) as ultima from drizzle.__drizzle_migrations;
select relname, relrowsecurity, relforcerowsecurity from pg_class
  where relname in ('customers','services','service_municipal_tax_codes','companies','company_users','accounts','account_members','account_subscriptions') order by 1;
select user_id, count(*) from company_users where status = 'ACTIVE' group by user_id having count(*) > 10;
```

   - **N** é o número de entradas do `backend/database/drizzle/meta/_journal.json` do código a implantar antes da `0083_rls_links`. **`ultima`** é o `when` da entrada imediatamente anterior a ela.
     - Com o código atual, sem a cobrança: N = 83 (0000 a 0082) e `ultima` = `1796870996023` (`0082_rls_pilot`).
     - Se a cobrança tiver sido implantada antes, valem os números da seção "Integração com a worktree de cobrança".
     - Qualquer outro valor: pare.
   - RLS esperado: as 3 tabelas do piloto com `true`/`true` e as 5 da 01 com `false`/`false`. Outro estado: pare.
   - A terceira consulta é informativa e não bloqueia (a R23 preserva o acesso de quem já tem mais de 10). Anote o resultado.
2. **Backup:** no console do Neon, abra Branches e crie um New branch:
   - pai: a branch de produção;
   - dados: "Current data";
   - nome: `antes-rls-01`.

   Anote a hora em UTC.
3. **Janela:** no Railway, pare `api` e `worker`. O código antigo, com a 0083 aplicada, perde o acesso às 5 tabelas.
4. **Aplicação.** Numa janela nova do PowerShell, fechada no fim. Use a URL do `neondb_owner` com conexão direta, copiada do console no passo 1, ou o valor de `PROD_US_DATABASE_URL`, se ainda valer depois do reset de senhas de 10/12. Nunca use `PROD_DATABASE_URL`, que é da região anterior.

```powershell
Set-Location C:\Users\pedro\Documents\GitHub\GestaoNF
$env:MIGRATION_DATABASE_URL = '<URL do neondb_owner, conexão direta, us-east-1>'
npm run db:migrate
```

   - Esse primeiro comando **tem de ser recusado** pela trava, com `... <host>/neondb não é um banco local`. Confira se o `<host>` é exatamente o anotado no passo 1. Só então rode:

```powershell
$env:GESTAONF_CONFIRM_REMOTE_DB = '<host>/neondb'
npm run db:migrate
exit
```

   - Sem `db:bootstrap`, porque os papéis da 00 já existem.
   - Se a trava pedir as URLs dos papéis, use as mesmas do checklist da 00, passo 5.
   - Qualquer recusa além da primeira, que é esperada: confira os valores. Não contorne.
5. **Conferência** (SQL Editor): as duas primeiras consultas do passo 1 e as três do passo 3 do checklist local. Esperado: `migrations` = N + o número de migrations novas do código implantado (com o código atual, N + 1, só a `0083_rls_links`); as 8 tabelas com `true`/`true`; e o resultado do checklist local. Mais migrations aplicadas que o esperado: pare e confira a seção de integração com a cobrança.
6. **Deploy** do código da 01 em `api` e `worker`. Não há variável nova.
7. **Verificação:**
   - o teste rápido do checklist local, no frontend de produção, sem a tentativa da 11ª empresa com usuário real;
   - logs de `api` e `worker` sem `42501`, `rls_*` nem `rls_boot_check_failed` por 15 minutos.

**SQL de reversão da 0083** (como dono; no Neon, pelo SQL Editor). As funções ficam, porque o código da 01 as chama e elas funcionam sem RLS.

```sql
BEGIN;
ALTER TABLE public.companies NO FORCE ROW LEVEL SECURITY;              ALTER TABLE public.companies DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_users NO FORCE ROW LEVEL SECURITY;          ALTER TABLE public.company_users DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts NO FORCE ROW LEVEL SECURITY;               ALTER TABLE public.accounts DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_members NO FORCE ROW LEVEL SECURITY;        ALTER TABLE public.account_members DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_subscriptions NO FORCE ROW LEVEL SECURITY;  ALTER TABLE public.account_subscriptions DISABLE ROW LEVEL SECURITY;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN ('companies','company_users','accounts','account_members','account_subscriptions') LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;
COMMIT;
```

**Reversão (Spec 01, 7.4):**
- **A:** o SQL acima, com o sistema no ar.
- **B:** A, mais o redeploy do deployment anterior no Railway (o código da 00 funciona com as funções da 0083 presentes).
- **C:** restore instantâneo para a hora do passo 2, ou o branch `antes-rls-01`.

A 0083 continua no journal. Uma reversão definitiva vira uma migration nova numa Spec própria.

---

## Registro da conferência E0

*A sessão principal preenche ao fim da Tarefa 0 e completa nas Tarefas 18 a 20.*

| Item | Resultado | Evidência |
|---|---|---|
| Passo 1: última migration e número livre (0083 ou outro) | 12/12/2026: última `0082_rls_pilot.sql`; livre **0083** (sem substituição) | `ls backend/database/drizzle`; journal com 0080-0082; `db:check` "Everything's fine" |
| Passo 2: nomes da API da 00 (diferenças de nome usadas no Plan) | Todos existem, exceto `capturingClient` (real: `recordAppQueries(db)` + `appDatabaseOf(db)`, `crm-test-env.ts:33`) e `policyInIndexCond`/`policyIndexCond` (real: sufixo ` [policy]` nos nós + `planShape`, `plan-capture.ts:17-32`); `HarnessOptions` só tem `asAdmin`. `MAX_CONTEXT_COMPANIES` = **1000** (decisão da 00; o Plan/Spec dizem 50 — prevalece 1000). | `git grep` dos dois comandos; `tenant-context.ts:14,29-41,55-66`; `crm-test-env.ts:145,167,175`; `source-rules.test.ts:18` |
| Passo 3: linha de base da suíte (número de testes; typecheck) | 104 arquivos passed + 9 skipped; **1425 testes passed, 65 skipped, 0 falhas** (279,6 s); typecheck verde | `npm run backend:test`, `npm run backend:typecheck` |
| Passo 4: usuários com mais de 10 vínculos ativos (local) | 0 linhas (o local tem 1 usuário com vínculos ativos, máx. 3) | consulta do Passo 4 |
| Tarefa 15, passo 1: `poolMax()` do pool `app` ≥ 2 | Atende: não há `poolMax()` no pool `app`; é fixo `max: 10` | `database.module.ts:22`; `poolMax()` só em `system-database.service.ts:12` |
| Tarefa 18: contagem final da suíte e arquivos alterados na triagem | 13/12/2026: 111 arquivos passed + 10 skipped; **1512 passed, 66 skipped** (base 1425/65; +1 skip = bench). `tests/rls` 3x: 193 passed/2 skipped. 13/12: flake único em `rls-plans customers-overview` (`created_id_idx` → `id_id_uq`), verde ao repetir; snapshot mantido. Triagem: linha 1 (`crm-forms`, `crm-form-listing`, `lead-capture-characterization`, `lead-capture-form`, `nero-crm-tools`, `nero-proposal-tools`, `nero-company-fiscal`, `crm-proposals-intx` com `withCallerContext`); linha 3 (`company-settings`, `crm-proposals-order-code-exhausted`, `nero-crm-integration`, `crm-proposals-intx`, `crm-status-automation`, `nero-multicompany-eval.live` só fixture, não rodado); linha 4 (`company-accounting-email`, `company-simples-total-tax`, `company-settings`, `fiscal-tax-rates`); fora da tabela: `crm-forms-schema` (`migrate()`, sem ALTER provisório); `nero-tool-context`/`rls-harness` com `accountIds: []`. Antes, na E3/E4: fixtures do Nero, NFS-e e formulários (`withCallerContext`), `createWorld({ownerActor:'literal'})` no teste da 0069 | Implementador, E5 |
| Tarefa 18 e Checkpoint E4: caminhos encontrados além da R25 (R26) | Nenhum além do `hasLinkedCompanies` (A7, tratado) | E4 e E5 |
| Tarefa 19: 4 snapshots F7 gerados; varreduras sem limite acrescentadas pelo RLS por caso (esperado: nenhuma) | `plans/links/` com `capacity`, `companies-by-id`, `company-users-by-company-user` e `resolver-memberships`; `addedByRls` vazio nos 4; índices presentes. Snapshots da 00 regenerados só em nós de `companies` (`customers-csv`, `reference/finance-overview-ledger`, `reference/sales-report`) com `pilotNodes` | E5 |
| Tarefa 20, 1ª rodada (13/12, máquina carregada): inválida | Implementador: Δ 3.99/1.71/2.51/3.19/0.13. Reexecução do Arquiteto: Δ 1.22/0.30/12.35/2.44/2.30, com o controle C4 falhando (Δ 2.15) | descartada: o controle da 00 também falhou |
| Tarefa 20: 5 pares `rls_c4` + `rls_links_guard` com a máquina ociosa; mediana do Δ dos pares válidos | 13/12: C4 Δ 0,92/0,81/1,16/0,96/0,95 (5 válidos); guard Δ 1,68/1,97/1,58/1,84/1,11 (base ~4,8 ms); **mediana 1,68 ms ≤ 2 ms: aceito**. Custo estrutural: +3 idas ao banco por resolução fora de transação | Implementador, E5 |

**Conferido pelo Arquiteto ao escrever o Plan (código de 09/12/2026):**
- **R27:**
  - `CompanyPage.tsx:200-201` mostra `save.error.message`;
  - `client.ts:325-328` lê `message` do corpo;
  - o 409 da criação aparece sem mudança no frontend.
- **Workers que não tocam as 5 tabelas** e ficam fora da R25: `account-tokens-cleanup`, `file-cleanup`, `nero-retention`, `profile-avatar-cleanup`, `public-limits-cleanup` e `waha-pdf-staging`.
- **Workers cobertos pela Tarefa 13:** `whatsapp-send` e `waha-delivery` chegam às 5 tabelas só por `canSend`, que passa por `eligibleCompanies`.
- **Local:** o banco local estava parado. A consulta de mais de 10 vínculos fica para o passo 4.

**Adaptações do Plan à Spec 01** (nenhuma muda regra de negócio):
- **A1, R10:** `nfse-rejections.acknowledge` não é envolvido. Ele não lê as 5 tabelas (`nfse-rejections.service.ts:64-80`); envolvê-lo exigiria vínculo ativo para fechar um aviso próprio.
- **A2, R20 e R24:** `assertCompanyLimit` recebe `audience` com 3 valores (`create`, `accept`, `member`), um por mensagem da R24. A semântica é a da R20.
- **A3, R25:** o `submit` do formulário público usa a linha lida de `crm_forms` (origem I5), e não `app_resolve_public_form`.
  - `crm_forms` não é protegida na 01.
  - O resolvedor filtra `deleted_at`, e o `submit` de hoje não: usá-lo mudaria a resposta do honeypot e os contadores de limite em formulário apagado.
  - `view` e `logo` usam o resolvedor. A Spec 04, ao proteger `crm_forms`, troca a busca do `submit` e decide esse comportamento.
- **A4, T-F7:** com volume (~2 mil empresas, ~10 mil vínculos) e `VACUUM ANALYZE`, o critério tem três partes (revisto em 12/12/2026):
  1. as policies não acrescentam varredura sem limite (Seq Scan, ou varredura de índice sem `Index Cond`), inclusive nas subconsultas delas;
  2. a consulta mantém o índice da tabela consultada;
  3. o plano com RLS fica gravado em snapshot.
  - A condição de contexto como `Index Cond` não é exigida: as policies da 01 têm OR com subconsulta, que vira filtro, e as 4 consultas já têm filtro indexável próprio.
  - A comparação textual com o plano sem RLS saiu: a policy muda estimativas e troca, sem regressão, `Index Only Scan` por `Index Scan` (a policy lê `account_id`).
  - Sem volume, o planner escolhe varredura completa só pelo tamanho. Com `enable_seqscan = off`, ela aparece como `Index Scan` sem condição, que "nenhum Seq Scan" não detecta.
- **A5, R25:** as checagens do e-mail rodam em lotes de `MAX_CONTEXT_COMPANIES`, para que um convite com muitas empresas não fique preso.
- **A6, R26:** o worker de NFS-e também envolve `saleCancellation.apply` e o `discardUnsentDps` da conexão esgotada (`nfse-worker.service.ts:103,110`).
- **A7, R26:** `whatsapp-link.hasLinkedCompanies` recebe o mesmo tratamento de `eligibleCompanies`.
- **A8, R7:** `app_resolve_invitation` compara com `p_token_hash::char(64)`, porque `token_hash` é `char(64)` (Parte 1).
- **A9, bench:** a base é a consulta de vínculos numa transação com contexto. O caminho anterior à 01 (consulta sem contexto) não roda mais como `gestaonf_app`.

---

## Autorrevisão: cobertura da Spec 01

| Requisito | Tarefa |
|---|---|
| R1 a R3 contexto, tetos e 4º `SET LOCAL` | 1 |
| R4 origem de `accountIds` | 7, 8, 9, 10, 11; T-L8 na 12 |
| R5 funções de contexto (0083) | 3 |
| R6 `_owner_definer` | 3; prova na 4 (T-L4) |
| R7 funções DEFINER | 2 (T-L3), 3 |
| R8 policies | 3 (T-L1, T-L2) |
| R9 resolvedor | 5 |
| R10 `runAsMember` e rotas só com AccessGuard | 6 (A1) |
| R11 `GET /accounts` sem mudança | 6 |
| R12 criação em dois passos | 7 |
| R13 `asOwner` | 8 |
| R14 403/404 pelo resolvedor | 8 |
| R15 ações de gestão do Nero | 11 |
| R16 aceite | 9 |
| R17 lotação | 8; F7 na 19 |
| R18 e R19 `expireDue` e `applySubscription` | 10 |
| R20 a R24 limite de 10 | 12 (A2) |
| R25 pontos de entrada fora do HTTP | 13 a 17 (A3, A5) |
| R26 caminhos além da R25 | 13, 14 (A6, A7), 18 |
| R27 frontend | 21 e registro |
| R28 catálogo F1 | 4 |
| R29 F2 e F3 | 16 (F2); 1 (os 4 `SET LOCAL`, conferidos pelo F3 da 00) |
| R30 nenhuma regra muda | caracterizações nas 8, 9, 11, 13 a 17; tabela da 18; Revisor |
| T-L1, T-L2 / T-L3 / T-L4 | 3 / 2 / 4 |
| T-L5 | 5, 8 |
| T-L6 | 13 a 17 (por ponto de entrada), 18 (suíte inteira) |
| T-L7 (a a g) / T-L8 | 12 / 12 |
| T-L9 | 3 (banco), 8 (HTTP), 18 (contexto do aceite) |
| T-L10 | 9 (`:324`); `:394` coberto pelo `updateAccess` nas caracterizações da 8 e pelo caso (g) da 12 |
| T-F1 / T-F2 / T-F3 / T-F7 / T-F8 | 4 / 16 / 1 / 19 (A4) / 4 |
| Bench | 20 (A9) |
| Critérios de aceite 1 a 8 | 4; 2 a 19; 18; 18; 12; 12; caracterizações e 18; checklist local |

**Riscos que ficam só com revisão, sem teste dedicado:**
- `nfse-followup.access`, porque o kit do Nero fiscal monta o serviço como administrador até a Spec 05;
- T-L9 pelo Nero com um colaborador não titular, coberto pela regra de `contextFor` (só titular) e pela T-L8;
- a ida extra ao pool no despacho de e-mail, coberta pelo passo 1 da Tarefa 15.

**Verificações da skill:**
- sem placeholders, exceto a consulta copiada literalmente na Tarefa 16, passo 3, com origem e linhas indicadas;
- nomes consistentes entre as tarefas: `runAsMember`, `userLinks`, `assertCompanyLimit`, `AccountantXmlCandidates`, `publicContext` e `inCompany`;
- nenhum passo de commit.
