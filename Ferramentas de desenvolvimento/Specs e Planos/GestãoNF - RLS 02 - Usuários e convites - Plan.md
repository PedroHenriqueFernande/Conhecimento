# GestãoNF - RLS 02 - Usuários e convites - Plan

> **Para agentes:** use `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans`, com o Implementador e o Revisor do Pedro, etapa por etapa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** ativar o RLS, no modo por contratação, em `user_invitations`, `user_invitation_companies`, `user_management_commands` e `user_management_events`, mexendo o mínimo no código adaptado pela 01. Passa a valer também o limite de 10 empresas por convite (Q1).

**Arquitetura:**
- **Policies:** por contratação, usando `app_account_ids_required()`, que dá erro quando não há contratação no contexto (E1). Comandos e eventos ficam só de inclusão.
- **Evento da criação de contratação:** passa pelo ramo do titular no INSERT de eventos.
- **Expiração:** a varredura vai para o pool `system`, e o processamento fica no `app`, por contratação.
- **Despacho de e-mail de convite:** lê o convite no contexto da contratação dele (origem R4g).
- **Prévia e aceite:** `app_resolve_invitation` passa a funcionar com FORCE graças à `user_invitations_owner_definer`.

**Stack:** NestJS 12 com Fastify, Drizzle 0.45.3, postgres.js 3.4.9, PostgreSQL 17 (local) e 18 (Neon), Vitest, zod 4.

**Documentos:**
- [[GestãoNF - RLS - Spec Mestra]];
- [[GestãoNF - RLS 00 - Fundação - Plan]] e [[GestãoNF - RLS 01 - Vínculos - Plan]] (a infraestrutura e a API usadas aqui);
- [[GestãoNF - RLS 02 - Usuários e convites - Spec]] (Rn, T-C*, E1 a E3; aprovada em 09/12/2026, com a leitura da R13 proposta).

Este Plan não repete as justificativas: cita os requisitos.

---

## Regras de execução (valem para todas as etapas)

- **Pré-condição.** Os Plans 00 e 01 têm que estar concluídos: a E5 da 01 aprovada pelo Revisor e o checklist local da 01 sem falhas. Sem isso, não comece. Este Plan altera arquivos da 01 (`email-dispatch.service.ts`, `users.service.ts`, `company-limit.ts`, `catalog-check.ts` e `source-rules.test.ts`). O checklist de produção exige também a 01 implantada e estável no Neon.
- **Sem commit.** Não use `git stash`, `git reset`, `git restore` nem `git checkout` de arquivos. Para desfazer um arquivo **novo** criado por este Plan, apague-o. Para arquivo existente, edite de volta.
- **Comandos.** Sempre a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`, com a unidade `C:` maiúscula. No PowerShell: `Set-Location C:\Users\pedro\Documents\GitHub\GestaoNF`.
  - Um arquivo de teste: `npm run test -w @gestaonf/api -- tests/rls/<arquivo>.test.ts`.
  - Suíte inteira: `npm run backend:test`.
  - Tipos: `npm run backend:typecheck`.
  - Schema: `npm run db:check`.
- **Postgres local no Docker (`127.0.0.1:5173`).** Antes de cada sessão, rode `docker compose ps postgres`. Se o serviço não estiver `running`, rode `npm run infra:up` e confira de novo.
- **Ambiente.** Todo comando deste Plan roda contra o Postgres local.
  - O `.env` tem variáveis `PROD_*` de produção: hoje `PROD_US_DATABASE_URL` (Neon us-east-1) e, possivelmente, as antigas `PROD_DATABASE_URL` e `PROD_DATABASE_URL_POOLED`. Não leia, não copie, não imprima e não altere nenhuma linha `PROD_*`, e nunca defina `GESTAONF_CONFIRM_REMOTE_DB`.
  - **Nada roda no Neon sem a autorização explícita do Pedro, para aquela vez.** A aplicação em produção é passo do Pedro (checklist de produção, no fim).
- **Ordem segura.** Depois da Tarefa 2 (0087 nos bancos de teste), três caminhos falham com `42501` até a E2:
  - a expiração (M2);
  - o despacho de convite (M3);
  - qualquer teste que dependa deles.

  Por isso, a suíte inteira roda **só** na E4. Os checkpoints anteriores rodam os arquivos listados neles.
- **Migration.** A esperada é a **0087**: a cobrança ocupou 0084 a 0086. A Tarefa 0 confere. Se o número livre for outro, use-o em todo o Plan.
- **Sem dependência nova. Sem mudança de frontend (R14).**
- **Divergência entre o Plan e o código real da 00 ou da 01:** siga a Tarefa 0. Mudou só o nome: use o nome real e registre. Mudou a semântica: pare e acione o Arquiteto.

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `backend/database/drizzle/0087_rls_invitations.sql` (novo) | `app_account_ids_required`, policy do dono, policies das 4 tabelas (R1 a R5) |
| `backend/src/users/invitation-expiry-candidates.ts` (novo) | varredura de convites vencidos no pool `system` (R7) |
| `backend/src/users/users.service.ts` | `expireDue` com a varredura nova (R7); limite por convite em `create` e `updateInvitationAccess` (R11 a R13) |
| `backend/src/users/users.module.ts` | registra `InvitationExpiryCandidates` (R7) |
| `backend/src/emails/email-dispatch.service.ts` | convite e empresas alvo lidos no contexto da contratação (R8) |
| `backend/src/permissions/company-limit.ts` | código, mensagem e checagem do limite por convite (R11) |
| `backend/tests/rls/invitations-seed.ts` (novo) | matriz da Spec 02, seção 6 |
| `backend/tests/rls/invitations-policies.test.ts` (novo) | T-C1, T-C2, T-C4 e o ramo do titular da R3 |
| `backend/tests/rls/invitations-paths.test.ts` (novo) | T-C5, T-C6, T-C7 |
| `backend/tests/rls/invitations-http.test.ts` (novo) | T-C8, T-C9, T-C10 |
| `backend/tests/rls/invitations-plans.test.ts` (novo) e `plans/invitations/` | F7 (R17) |
| `backend/tests/rls/links-seed.ts` | passa a exportar `seedLinksVolume`, reaproveitada pelo F7 da 02 (R17) |
| `backend/tests/rls/catalog.ts`, `catalog-check.ts` | modo `contratacao` (R15) |
| `backend/tests/rls/migrations-owner.test.ts` | T-C3 |
| `backend/tests/rls/source-rules.test.ts` | F2 (R16) e T-L8 (R9) |

---

# Etapa E0: pré-condição e conferência do estado da 00 e da 01

### Tarefa 0: conferir o código real e a linha de base

**Arquivos:** nenhum de código. Preencha o "Registro da conferência E0", no fim deste Plan.

- [ ] **Passo 1: migrations.** Rode `ls backend/database/drizzle`.
  - Esperado: a 0083 é `0083_rls_links.sql`, a última é `0086_billing_checkout_requests.sql` e não existe `0087`.
  - Sem a 0083, **pare**: a 01 é pré-condição.
  - Se o número livre for outro, anote-o; ele substitui `0087` em todo o Plan.

- [ ] **Passo 2: API da 00 e da 01.** Rode:

```powershell
git grep -n -E "export (async )?(function|const|type|class) (runWithContext|currentContext|TenantContext|MAX_CONTEXT_COMPANIES|DatabaseService|SystemDatabaseService|resolveMemberships|userLinks|runAsMember|MAX_COMPANIES_PER_USER|companyLimitMessage|assertCompanyLimit|companyOperational|assertCompaniesOperational)\b" -- backend/src
git grep -n -E "private (async )?(asOwner|invitationContext|usableCompanies|authorMembership|contextFor)\b" -- backend/src
git grep -n -E "export (async )?(function|const|type) (seedLinks|LinksMatrix|asUser|companyContext|withContext|expectPgError|pgError|catalogProblems|VINCULOS_POLICIES|RlsMode|recordAppQueries|compareUnbounded|comparePlans|appDatabaseOf|roleClientsOf|createContext|createHttpApp|createTestDatabase|seedCompany|stubInvitationEmailEnv|issueTokensAtCurrentVersion|emailStack)\b" -- backend/tests
git grep -n -E "SYSTEM_ALLOWLIST|ACCOUNT_IDS_ALLOWLIST" -- backend/tests/rls/source-rules.test.ts
```

  Esperado: um resultado para cada nome. Confira também:
  - `expireDue` já roda cada contratação em `{ kind: 'job', ..., accountIds: [c.accountId] }` (R18 da 01);
  - em `email-dispatch.service.ts`, as checagens de empresa usam `usableCompanies` e `authorMembership`;
  - `0083_rls_links.sql` cria `app_account_ids()` e `app_resolve_invitation`;
  - o nome e o formato do erro de `app_company_ids()` na 0081. A Tarefa 2 copia esse formato para `rls_account_context_missing`.

  Nome diferente com o mesmo papel: anote e use o nome real. Semântica diferente: **pare** e acione o Arquiteto.

- [ ] **Passo 3: linha de base.**
  - `npm run backend:test`. Esperado: verde, como no fim do Plan 01. Anote o número de testes.
  - `npm run backend:typecheck`. Esperado: verde.

- [ ] **Passo 4: consultas informativas** (Spec, seção 7). Anote os resultados no registro; eles não mudam nenhuma tarefa.

```powershell
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select count(*) from email_messages where invitation_id is not null and company_id is null and send_status in ('QUEUED','RETRYING','SENDING')"
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select i.id, count(*) from user_invitations i join user_invitation_companies c on c.invitation_id = i.id where i.status = 'PENDING' group by i.id having count(*) > 10"
```

  - Primeira consulta: o esperado é 0 (mensagens que a R8 cancelaria).
  - Segunda consulta: lista os convites que a R13 preserva.

- [ ] **Passo 5:** a sessão principal confere o registro antes da E1.

---

# Etapa E1: migration e policies (R1 a R5, R15, T-C1 a T-C4)

### Tarefa 1: semente e testes de policy (T-C1, T-C2, T-C4)

**Arquivos:**
- Criar: `backend/tests/rls/invitations-seed.ts` e `backend/tests/rls/invitations-policies.test.ts`.

- [ ] **Passo 1: semente** (Spec, seção 6)

```ts
// backend/tests/rls/invitations-seed.ts
import { randomBytes } from 'node:crypto';
import * as s from '@gestaonf/database/schema';
import { hashOpaqueToken } from '../../src/common/opaque-token.js';
import type { TestDb } from '../helpers/crm-test-env.js';
import { seedLinks } from './links-seed.js';

/** Convite pendente com token conhecido, mais um comando e um evento da mesma contratação. Gravado pelo administrador (sem RLS). */
export async function seedInvitation(db: TestDb, accountId: string, createdByUserId: string, companyIds: string[], email: string) {
  const token = randomBytes(32).toString('base64url');
  const [row] = await db.insert(s.userInvitations).values({ accountId, createdByUserId, invitedName: 'Convidado', emailNormalized: email,
    tokenHash: hashOpaqueToken(token), expiresAt: new Date(Date.now() + 86_400_000) }).returning({ id: s.userInvitations.id });
  await db.insert(s.userInvitationCompanies).values(companyIds.map((companyId) => ({ invitationId: row.id, accountId, companyId })));
  await db.insert(s.userManagementCommands).values({ accountId, actorUserId: createdByUserId, requestKey: `seed-${row.id}`, requestHash: 'a'.repeat(64),
    operation: 'INVITE', invitationId: row.id, result: { id: row.id } });
  await db.insert(s.userManagementEvents).values({ accountId, actorUserId: createdByUserId, invitationId: row.id, eventType: 'INVITATION_CREATED' });
  return { id: row.id, token };
}

/** Matriz da Spec 02 (seção 6): a da 01, mais um convite de A (A1 e A2) e um de B (B1). */
export async function seedInvitations(db: TestDb) {
  const m = await seedLinks(db);
  const invA = await seedInvitation(db, m.accountA, m.ownerA, [m.a1, m.a2], 'convidado-a@example.test');
  const invB = await seedInvitation(db, m.accountB, m.u, [m.b1], 'convidado-b@example.test');
  return { ...m, invA, invB };
}

export type InvitationsMatrix = Awaited<ReturnType<typeof seedInvitations>>;
```

  O nome `seedInvitation` também existe em `tests/helpers/users-test-kit.ts`, com outra assinatura. Nos arquivos que importarem os dois, use `import { seedInvitation as seedAccountInvitation } from './invitations-seed.js'`.

- [ ] **Passo 2: testes que falham**

```ts
// backend/tests/rls/invitations-policies.test.ts
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextualClient } from '../../src/database/contextual-client.js';
import { runWithContext, type TenantContext } from '../../src/database/tenant-context.js';
import { createTestDatabase, roleClientsOf } from '../helpers/crm-test-env.js';
import { seedInvitations, type InvitationsMatrix } from './invitations-seed.js';
import { expectPgError, pgError } from './pg-error.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: Sql;
let m: InvitationsMatrix;
const run = (ctx: TenantContext, query: string, params: unknown[] = []) => runWithContext(ctx, () => app.unsafe(query, params as never[]));
const ids = async (ctx: TenantContext, query: string) => (await run(ctx, query)).map((r) => Object.values(r).join(':')).sort();
const TABLES = ['user_invitations', 'user_invitation_companies', 'user_management_commands', 'user_management_events'] as const;
const count = async (query: string, params: unknown[]) => (await env.client.unsafe(query, params as never[]))[0].n as number;

let ctx: Record<'ownerA' | 'uB' | 'uA1' | 'uOnly' | 'jobA' | 'publicA', TenantContext>;

beforeAll(async () => {
  env = await createTestDatabase('rls_invitations_policies');
  await env.migrate();
  m = await seedInvitations(env.db);
  app = contextualClient(roleClientsOf(env.db).appClient);
  ctx = {
    ownerA: { kind: 'user', userId: m.ownerA, companyIds: [], accountIds: [m.accountA] },
    uB: { kind: 'user', userId: m.u, companyIds: [], accountIds: [m.accountB] },
    uA1: { kind: 'user', userId: m.u, companyIds: [m.a1] },
    uOnly: { kind: 'user', userId: m.u, companyIds: [] },
    jobA: { kind: 'job', userId: null, companyIds: [], accountIds: [m.accountA] },
    publicA: { kind: 'public', userId: null, companyIds: [], accountIds: [m.accountA] },
  };
}, 90_000);
afterAll(async () => { await env?.drop(); });

describe('T-C1: leitura por contratação (R3)', () => {
  it('cada contexto com contratação vê só a dela', async () => {
    for (const t of TABLES) {
      const q = `select distinct account_id from ${t}`;
      for (const c of [ctx.ownerA, ctx.jobA, ctx.publicA]) expect(await ids(c, q)).toEqual([m.accountA]);
      expect(await ids(ctx.uB, q)).toEqual([m.accountB]);
    }
  });
  it('sem contratação no contexto: rls_account_context_missing (R1, E1)', async () => {
    for (const t of TABLES) for (const c of [ctx.uA1, ctx.uOnly]) {
      await expectPgError(run(c, `select 1 from ${t} limit 1`), '42501', 'rls_account_context_missing');
    }
  });
  it('sem contexto: rls_context_missing; o system vê tudo', async () => {
    for (const t of TABLES) await expectPgError(app.unsafe(`select 1 from ${t} limit 1`), '42501', 'rls_context_missing');
    const [row] = await roleClientsOf(env.db).systemClient.unsafe('select count(distinct account_id)::int as n from user_invitations');
    expect(row.n).toBe(2);
  });
});

describe('T-C1: escrita por contratação (R3)', () => {
  it('titular grava convite, empresa do convite, comando e evento na própria contratação', async () => {
    const [inv] = await run(ctx.ownerA, `insert into user_invitations (account_id, invited_name, email_normalized, created_by_user_id, token_hash, expires_at)
      values ($1, 'Novo', 'novo-a@example.test', $2, $3, now() + interval '1 day') returning id`, [m.accountA, m.ownerA, 'c'.repeat(64)]);
    await run(ctx.ownerA, 'insert into user_invitation_companies (invitation_id, account_id, company_id) values ($1, $2, $3)', [inv.id, m.accountA, m.a1]);
    await run(ctx.ownerA, `insert into user_management_commands (account_id, actor_user_id, request_key, request_hash, operation, result)
      values ($1, $2, 'k-a', $3, 'INVITE', '{}')`, [m.accountA, m.ownerA, 'b'.repeat(64)]);
    await run(ctx.ownerA, `insert into user_management_events (account_id, actor_user_id, event_type) values ($1, $2, 'TESTE')`, [m.accountA, m.ownerA]);
    expect(await run(ctx.ownerA, 'update user_invitations set version = version + 1 where id = $1 returning id', [inv.id])).toHaveLength(1);
    expect(await run(ctx.ownerA, 'select id from user_invitations where id = $1 for update', [inv.id])).toHaveLength(1);
    expect(await run(ctx.ownerA, 'delete from user_invitation_companies where invitation_id = $1 returning company_id', [inv.id])).toHaveLength(1);
  });
  it('contratação alheia: o WITH CHECK nega; UPDATE e DELETE não alcançam', async () => {
    await expectPgError(run(ctx.uB, `insert into user_invitations (account_id, invited_name, email_normalized, created_by_user_id, token_hash, expires_at)
      values ($1, 'Intruso', 'intruso@example.test', $2, $3, now() + interval '1 day')`, [m.accountA, m.u, 'd'.repeat(64)]), '42501');
    await expectPgError(run(ctx.uB, `insert into user_management_events (account_id, event_type) values ($1, 'INTRUSO')`, [m.accountA]), '42501');
    expect(await run(ctx.uB, 'update user_invitations set version = version + 1 where id = $1 returning id', [m.invA.id])).toHaveLength(0);
    expect(await run(ctx.uB, 'delete from user_invitation_companies where invitation_id = $1 returning 1', [m.invA.id])).toHaveLength(0);
    expect(await count('select version as n from user_invitations where id = $1', [m.invA.id])).toBe(1);
  });
});

describe('R3: ramo do titular no INSERT de eventos (M1)', () => {
  // Sem RETURNING: ele exigiria a policy de SELECT, que pede contratação no contexto. createInTx também grava sem RETURNING.
  it('contexto só de usuário: o titular grava evento da própria contratação, e não da alheia', async () => {
    const ownerOnly: TenantContext = { kind: 'user', userId: m.ownerA, companyIds: [] };
    const before = await count(`select count(*)::int as n from user_management_events where account_id = $1 and event_type = 'ACCOUNT_CREATED'`, [m.accountA]);
    await run(ownerOnly, `insert into user_management_events (account_id, actor_user_id, event_type) values ($1, $2, 'ACCOUNT_CREATED')`, [m.accountA, m.ownerA]);
    expect(await count(`select count(*)::int as n from user_management_events where account_id = $1 and event_type = 'ACCOUNT_CREATED'`, [m.accountA])).toBe(before + 1);
    await expectPgError(run(ownerOnly, `insert into user_management_events (account_id, actor_user_id, event_type) values ($1, $2, 'ACCOUNT_CREATED')`, [m.accountB, m.ownerA]), '42501');
    await expectPgError(run(ownerOnly, `insert into user_management_commands (account_id, actor_user_id, request_key, request_hash, operation, result)
      values ($1, $2, 'k-o', $3, 'X', '{}')`, [m.accountA, m.ownerA, 'e'.repeat(64)]), '42501');
  });
});

describe('T-C2: só inclusão (R4)', () => {
  it('UPDATE e DELETE sem policy afetam 0 linhas e não mudam nada', async () => {
    const before = await count('select count(*)::int as n from user_management_events where account_id = $1', [m.accountA]);
    for (const q of [
      'update user_management_commands set operation = operation returning 1', 'delete from user_management_commands returning 1',
      'update user_management_events set event_type = event_type returning 1', 'delete from user_management_events returning 1',
      'delete from user_invitations returning 1', 'update user_invitation_companies set created_at = created_at returning 1',
    ]) expect(await run(ctx.ownerA, q)).toHaveLength(0);
    expect(await count('select count(*)::int as n from user_management_events where account_id = $1', [m.accountA])).toBe(before);
    expect(await count('select count(*)::int as n from user_invitations where id = $1', [m.invA.id])).toBe(1);
  });
});

describe('T-C4: recursão e users', () => {
  it('SELECT e FOR UPDATE nas 4 tabelas, em todos os contextos, sem 42P17', async () => {
    for (const c of Object.values(ctx)) for (const t of TABLES) for (const suffix of ['', ' for update']) {
      try { await run(c, `select 1 from ${t} limit 1${suffix}`); } catch (error) { expect(pgError(error).code).not.toBe('42P17'); }
    }
  });
  it('nenhuma policy das 4 tabelas cita users; só o INSERT de eventos cita accounts', async () => {
    const rows = await env.client.unsafe(`select tablename, policyname, coalesce(qual, '') || ' ' || coalesce(with_check, '') as expr from pg_policies
      where schemaname = 'public' and tablename = any($1::text[])`, [[...TABLES]]);
    for (const row of rows) {
      expect(row.expr).not.toMatch(/\busers\b/);
      if (row.policyname !== 'user_management_events_app_insert') expect(row.expr).not.toMatch(/\b(accounts|companies|company_users)\b/);
    }
  });
});
```

- [ ] **Passo 3:** `npm run test -w @gestaonf/api -- tests/rls/invitations-policies.test.ts`. Esperado: FAIL, porque sem RLS o contexto não filtra e a função `app_account_ids_required` não existe.

### Tarefa 2: migration 0087 (R1 a R5)

**Arquivos:**
- Criar: `backend/database/drizzle/0087_rls_invitations.sql` (via drizzle-kit).

- [ ] **Passo 1: gerar a migration vazia.**
  - Confira `ls backend/database/drizzle`.
  - Rode `npm run db:generate -w backend/database -- --custom --name=rls_invitations`.
  - Esperado: o arquivo vazio, mais o snapshot e a entrada no journal.
  - Confira em `meta/_journal.json`: o `when` da entrada `0087_rls_invitations` tem de ser **maior** que 1797128007965 (o da 0086). O migrator só aplica migration com `when` maior que a última aplicada. Com um valor menor, a 0087 seria pulada em silêncio no banco que já tem a 0086. Se for menor, pare e reporte.

- [ ] **Passo 2: conteúdo.** Substitua o arquivo por:

```sql
-- Spec RLS 02 (R1 a R5): contratação obrigatória no contexto, policy do dono e policies das 4 tabelas de convites e gestão.
-- Só o INSERT de eventos cita outra tabela (accounts); nenhuma cita users (R5).

CREATE FUNCTION public.app_account_ids_required() RETURNS uuid[]
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE ids uuid[];
BEGIN
  ids := public.app_account_ids();
  IF cardinality(ids) = 0 THEN
    RAISE EXCEPTION 'rls_account_context_missing' USING ERRCODE = '42501';
  END IF;
  RETURN ids;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_account_ids_required() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_account_ids_required() TO gestaonf_app;
--> statement-breakpoint
-- R2 (D7 da 01): app_resolve_invitation lê user_invitations como dono; com FORCE, o dono também passa pelo RLS.
DO $$
DECLARE o text;
BEGIN
  SELECT pg_get_userbyid(c.relowner) INTO o FROM pg_class c WHERE c.oid = 'public.user_invitations'::regclass;
  EXECUTE format('CREATE POLICY user_invitations_owner_definer ON public.user_invitations FOR SELECT TO %I USING (true)', o);
END $$;
--> statement-breakpoint
CREATE POLICY user_invitations_app ON public.user_invitations FOR SELECT TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]));
--> statement-breakpoint
CREATE POLICY user_invitations_app_insert ON public.user_invitations FOR INSERT TO gestaonf_app
  WITH CHECK (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]));
--> statement-breakpoint
CREATE POLICY user_invitations_app_update ON public.user_invitations FOR UPDATE TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]))
  WITH CHECK (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]));
--> statement-breakpoint
CREATE POLICY user_invitations_system ON public.user_invitations FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY user_invitation_companies_app ON public.user_invitation_companies FOR SELECT TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]));
--> statement-breakpoint
CREATE POLICY user_invitation_companies_app_insert ON public.user_invitation_companies FOR INSERT TO gestaonf_app
  WITH CHECK (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]));
--> statement-breakpoint
CREATE POLICY user_invitation_companies_app_delete ON public.user_invitation_companies FOR DELETE TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]));
--> statement-breakpoint
CREATE POLICY user_invitation_companies_system ON public.user_invitation_companies FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY user_management_commands_app ON public.user_management_commands FOR SELECT TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]));
--> statement-breakpoint
CREATE POLICY user_management_commands_app_insert ON public.user_management_commands FOR INSERT TO gestaonf_app
  WITH CHECK (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]));
--> statement-breakpoint
CREATE POLICY user_management_commands_system ON public.user_management_commands FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY user_management_events_app ON public.user_management_events FOR SELECT TO gestaonf_app
  USING (account_id = ANY ((SELECT public.app_account_ids_required())::uuid[]));
--> statement-breakpoint
-- R3 e R6 (M1): createInTx grava o evento da contratação recém-criada no contexto só de usuário.
CREATE POLICY user_management_events_app_insert ON public.user_management_events FOR INSERT TO gestaonf_app
  WITH CHECK (account_id = ANY ((SELECT public.app_account_ids())::uuid[])
    OR account_id IN (SELECT a.id FROM public.accounts a WHERE a.owner_user_id = (SELECT public.app_user_id())));
--> statement-breakpoint
CREATE POLICY user_management_events_system ON public.user_management_events FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE public.user_invitations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_invitations FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_invitation_companies ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_invitation_companies FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_management_commands ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_management_commands FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_management_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_management_events FORCE ROW LEVEL SECURITY;
```

  Se a 0081 lança o erro de `app_company_ids()` em outro formato (por exemplo `USING ERRCODE = 'insufficient_privilege'`, ou com `DETAIL`), use o mesmo formato. A mensagem continua `rls_account_context_missing`. Anote no registro.

- [ ] **Passo 3:** rode `invitations-policies.test.ts`. Esperado: PASS.
  - Falha por expectativa de linha indica um defeito de policy. **Não ajuste o teste:** compare a policy com a R3 e reporte ao Arquiteto se divergirem.
  - Um `42P17` indica um defeito de ordem (R5): reporte.

- [ ] **Passo 4:** `npm run db:check` sem erro. Depois, `npm run db:generate -w backend/database`. Esperado: "No schema changes" e nenhum arquivo novo; se aparecer, apague e reporte.

### Tarefa 3: catálogo F1 no modo `contratacao` e T-C3 com dono sem superusuário (R2, R15)

**Arquivos:**
- Modificar: `backend/tests/rls/catalog.ts`, `backend/tests/rls/catalog-check.ts` e `backend/tests/rls/migrations-owner.test.ts`.

- [ ] **Passo 1: catálogo.** Em `catalog.ts`:
  - `RlsMode` passa a `'company' | 'vinculos' | 'contratacao'`;
  - em `PROTECTED`, acrescente:

```ts
  // Spec 02 (R3, R15): policies por tabela, conferidas em catalog-check.ts (CONTRATACAO_POLICIES).
  user_invitations: 'contratacao', user_invitation_companies: 'contratacao', user_management_commands: 'contratacao', user_management_events: 'contratacao',
```

  - substitua o fim do comentário e a constante:

```ts
 *  91 = 84 do RLS 01 mais 7 tabelas de billing (Spec Planos e Cobrança 11.6). */
export const PENDING_LIMIT = 91;
```
→
```ts
 *  87 = 91 (84 do RLS 01 mais 7 de billing, Spec Planos e Cobrança 11.6) menos as 4 da Spec 02. As de billing seguem pendentes (Spec 10). */
export const PENDING_LIMIT = 87;
```

  - em `rls-catalog.test.ts:31`, troque a lista esperada por `['account_members', 'account_subscriptions', 'accounts', 'companies', 'company_users', 'customers', 'service_municipal_tax_codes', 'services', 'user_invitation_companies', 'user_invitations', 'user_management_commands', 'user_management_events']`. A linha `:26` (99) não muda.

- [ ] **Passo 2: verificador.** Em `catalog-check.ts`, logo abaixo de `VINCULOS_POLICIES`, acrescente:

```ts
/** Spec 02, R3: forma guardada em pg_policies. O INSERT de eventos tem o mesmo texto de SUBS_WRITE (contratação do contexto ou do titular). */
const RA = '( SELECT app_account_ids_required() AS app_account_ids_required)::uuid[]';
const BY_ACCOUNT = `(account_id = ANY (${RA}))`;
const appPolicy = (t: string, suffix: string, cmd: string, qual: string | null, check: string | null): ExpectedPolicy =>
  ({ name: `${t}_app${suffix}`, cmd, role: 'gestaonf_app', qual, check });

export const CONTRATACAO_POLICIES: Readonly<Record<string, readonly ExpectedPolicy[]>> = {
  user_invitations: [appPolicy('user_invitations', '', 'SELECT', BY_ACCOUNT, null), appPolicy('user_invitations', '_insert', 'INSERT', null, BY_ACCOUNT),
    appPolicy('user_invitations', '_update', 'UPDATE', BY_ACCOUNT, BY_ACCOUNT), system('user_invitations'), ownerRead('user_invitations')],
  user_invitation_companies: [appPolicy('user_invitation_companies', '', 'SELECT', BY_ACCOUNT, null), appPolicy('user_invitation_companies', '_insert', 'INSERT', null, BY_ACCOUNT),
    appPolicy('user_invitation_companies', '_delete', 'DELETE', BY_ACCOUNT, null), system('user_invitation_companies')],
  user_management_commands: [appPolicy('user_management_commands', '', 'SELECT', BY_ACCOUNT, null), appPolicy('user_management_commands', '_insert', 'INSERT', null, BY_ACCOUNT),
    system('user_management_commands')],
  user_management_events: [appPolicy('user_management_events', '', 'SELECT', BY_ACCOUNT, null), appPolicy('user_management_events', '_insert', 'INSERT', null, SUBS_WRITE),
    system('user_management_events')],
};
```

  Troque `vinculosProblems` por esta função, que mantém o assert de `permissive` e as mensagens da 01:

```ts
function expectedPolicyProblems(expected: Readonly<Record<string, readonly ExpectedPolicy[]>>, rule: string, spec: string, table: string, owner: string,
  own: { name: string; roles: string[]; cmd: string; permissive: string; qual: string | null; check: string | null }[]): string[] {
  const policies = expected[table] ?? [];
  const problems: string[] = [];
  if (own.length !== policies.length) problems.push(`policies diferentes da ${rule} (${spec}): ${table}`);
  for (const policy of policies) {
    const found = own.find((row) => row.name === policy.name);
    const role = policy.role === 'owner' ? owner : policy.role;
    if (!found || found.cmd !== policy.cmd || found.permissive !== 'PERMISSIVE' || found.roles.join() !== role || canonical(found.qual) !== policy.qual || canonical(found.check) !== policy.check) {
      problems.push(`policy fora da ${rule}: ${policy.name}`);
    }
  }
  return problems;
}
```

  No laço de `catalogProblems`, troque a chamada atual por:

```ts
      if (entry.mode === 'vinculos') problems.push(...expectedPolicyProblems(VINCULOS_POLICIES, 'R8', 'Spec 01', entry.table, table.owner, own));
      if (entry.mode === 'contratacao') problems.push(...expectedPolicyProblems(CONTRATACAO_POLICIES, 'R3', 'Spec 02', entry.table, table.owner, own));
```

  Não declare nada chamado `app` no módulo: `catalogProblems` já tem um `const app` local no bloco `company`.

- [ ] **Passo 3:** `npm run test -w @gestaonf/api -- tests/rls/rls-catalog.test.ts`. Esperado: PASS, com 12 protegidas no total. Se falhar só em "policy fora da R3":
  1. Rode num banco migrado:

```powershell
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select tablename, policyname, cmd, roles, qual, with_check from pg_policies where tablename in ('user_invitations','user_invitation_companies','user_management_commands','user_management_events') order by 1, 2"
```

     O banco `gestaonf` local só tem a 0087 depois do `predev` do checklist local. Antes disso, use o banco temporário do teste, com um `console.log` provisório em `catalogProblems`, e remova-o depois.
  2. Diferença só de formatação: ajuste a constante para o texto do banco.
  3. Diferença de **significado**: não ajuste. Reporte ao Arquiteto.
  4. O Revisor confere as constantes finais contra a R3.

- [ ] **Passo 4: T-C3 no F8.** Em `migrations-owner.test.ts`, logo depois do bloco T-L4 da 01 e dentro do mesmo `try` de `appRole`, acrescente:

```ts
        // T-C3 (Spec 02, R2): com FORCE e dono sem superusuário, app_resolve_invitation enxerga o convite pela policy _owner_definer.
        await inspector.unsafe(`insert into user_invitations (account_id, invited_name, email_normalized, created_by_user_id, token_hash, expires_at)
          values ($1, 'Convidado F8', 'convidado-f8@example.test', $2, $3, now() + interval '1 day')`, [acc.id, u.id, 'f'.repeat(64)]);
        const resolved = await appRole.begin(async (tx) => {
          await tx.unsafe(contextSql({ kind: 'public', userId: null, companyIds: [] }));
          return tx.unsafe('select account_id from public.app_resolve_invitation($1)', ['f'.repeat(64)]);
        });
        expect(resolved).toEqual([{ account_id: acc.id }]);
```

  Se o T-L4 da 01 fechou `appRole` antes desse ponto, abra o bloco T-C3 com o mesmo padrão de criação e `finally { await appRole.end(); }`.

- [ ] **Passo 5:** `npm run test -w @gestaonf/api -- tests/rls/migrations-owner.test.ts`. Esperado: PASS.

  **Prova de que a R2 é necessária**, feita só para provar e depois desfeita: comente o bloco `DO $$ ... END $$;` da 0087 e rode de novo. Esperado: FAIL em T-C3 (`[]`) e em F1. Restaure o bloco e rode de novo: PASS.

### Checkpoint E1

- [ ] Rode:
  - `npm run test -w @gestaonf/api -- tests/rls/invitations-policies.test.ts tests/rls/rls-catalog.test.ts tests/rls/migrations-owner.test.ts tests/rls/links-policies.test.ts tests/rls/links-definers.test.ts`;
  - `npm run backend:typecheck`.

  Esperado: verde.
- [ ] **Não rode a suíte inteira nem o `backend:dev`.** Com a 0087, a expiração e o despacho de convite falham com `42501` até a E2 (regra "Ordem segura").
- [ ] **Revisor:**
  - R1 a R5 e R15;
  - a 0087 contra a tabela da R3, linha por linha;
  - as constantes de `CONTRATACAO_POLICIES`;
  - nenhum teste ajustado para esconder um defeito de policy;
  - a prova da R2 feita e desfeita.

---

# Etapa E2: caminhos com mecanismo próprio (R6 a R10)

### Tarefa 4: evento da criação de contratação (M1, R6, T-C5)

**Arquivos:**
- Criar: `backend/tests/rls/invitations-paths.test.ts`.
- Nenhum arquivo de código. A R6 vale só pela policy.

- [ ] **Passo 1: teste**

```ts
// backend/tests/rls/invitations-paths.test.ts
// Spec RLS 02: T-C5 (M1), T-C6 (M2) e T-C7 (M3), rodando como gestaonf_app.
import 'reflect-metadata';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { AccountsService } from '../../src/accounts/accounts.service.js';
import { CompaniesService } from '../../src/companies/companies.service.js';
import type { DatabaseService } from '../../src/database/database.module.js';
import { UsersModule } from '../../src/users/users.module.js';
import { UsersService } from '../../src/users/users.service.js';
import { AUTH_TEST_SECRET } from '../helpers/auth-test-kit.js';
import { appDatabaseOf, createContext, createTestDatabase, type TestDb } from '../helpers/crm-test-env.js';
import { ACCOUNTANT, emailStack } from '../accountant-xml-fixtures.js';
import { makeCnpj } from '../helpers/billing-seed.js';
import { asUser } from './context-kit.js';
import { seedInvitation as seedAccountInvitation, seedInvitations, type InvitationsMatrix } from './invitations-seed.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let ctx: Awaited<ReturnType<typeof createContext>>;
let database: DatabaseService;
let m: InvitationsMatrix;

beforeAll(async () => {
  // Mesmos stubs do beforeAll de links-entrypoints.test.ts (Plan 01). Se lá houver mais algum, copie também.
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY', Buffer.alloc(32, 5).toString('base64'));
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY_ID', 'rls-invitations');
  vi.stubEnv('EMAIL_PAYLOAD_PREVIOUS_KEYS', '{}');
  vi.stubEnv('WEB_ORIGIN', 'http://localhost:3001');
  env = await createTestDatabase('rls_invitations_paths');
  await env.migrate();
  m = await seedInvitations(env.db);
  ctx = await createContext(env.db, UsersModule);
  database = appDatabaseOf(env.db);
}, 90_000);
afterAll(async () => { await ctx?.close(); await env?.drop(); vi.unstubAllEnvs(); });

const eventsOf = async (accountId: string) =>
  (await env.db.select({ type: s.userManagementEvents.eventType }).from(s.userManagementEvents).where(eq(s.userManagementEvents.accountId, accountId))).map((e) => e.type);
async function newUser() {
  const [user] = await env.db.insert(s.users).values({ name: 'Novo titular', email: `t-${randomUUID()}@example.test`, emailVerifiedAt: new Date() }).returning({ id: s.users.id });
  return user.id;
}

describe('T-C5: evento da criação de contratação (M1, R6)', () => {
  // Mesmo contexto que o guard monta para rotas sem empresa (POST /accounts): só usuário, sem contratação.
  it('AccountsService.create grava a contratação e o evento no contexto só de usuário', async () => {
    const userId = await newUser();
    const account = await asUser(userId, () => ctx.get(AccountsService).create(userId, 'Nova', `k-${randomUUID()}`));
    expect(await eventsOf(account.id)).toEqual([expect.stringMatching(/^(LOCAL_ACCOUNT_ACTIVATED|ACCOUNT_CREATED)$/)]);
  });
  // Depois da cobrança (6b7cbe2): com BILLING_ENABLED desligado e sem accountId, o passo 1 é defaultPlansAccount (accounts.service.ts:47-59).
  // Ele cria a contratação padrão e grava ACCOUNT_CREATED (:56) no contexto só de usuário. Sem vaga, a empresa nasce EXEMPT e exige CNPJ.
  it('criação de empresa sem contratação: defaultPlansAccount grava o evento', async () => {
    vi.stubEnv('BILLING_ENABLED', 'false');
    const userId = await newUser();
    const companies = new CompaniesService(database, new AccountsService(database));
    await asUser(userId, () => companies.create(userId, { tradeName: 'Primeira', taxId: makeCnpj(921) }));
    const [account] = await env.db.select({ id: s.accounts.id }).from(s.accounts).where(eq(s.accounts.ownerUserId, userId));
    expect(await eventsOf(account.id)).toEqual(['ACCOUNT_CREATED']);
  });
  it('applySubscription grava evento e comando (primeiro ramo: job com contratação)', async () => {
    await ctx.get(AccountsService).applySubscription(m.accountB, 1, `evento-${randomUUID()}`,
      { status: 'ACTIVE', source: 'MANUAL', additionalUsersPerCompany: 3, currentPeriodEndsAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect(await eventsOf(m.accountB)).toContain('SUBSCRIPTION_UPDATED');
    const commands = await env.db.select().from(s.userManagementCommands).where(and(eq(s.userManagementCommands.accountId, m.accountB), eq(s.userManagementCommands.operation, 'SUBSCRIPTION')));
    expect(commands.length).toBeGreaterThan(0);
  });
});
```

  A recusa do INSERT de evento em contratação de outro titular, no contexto só de usuário, já está em `invitations-policies.test.ts` (bloco "ramo do titular"). Ajustes permitidos:
  - se o input de `companies.create` ou de `applySubscription` exigir outros campos, copie o formato de `company-limit.test.ts` e de `links-owner.test.ts` (Plan 01);
  - se a versão esperada da assinatura de B não for 1 (por causa de um teste anterior), leia a versão pelo `env.db` antes da chamada;
  - o mesmo ramo do titular é usado pelo checkout de empresa nova (`billing-checkout.service.ts:144`), coberto por `tests/rls/billing-links.test.ts`. Esse arquivo entra no Checkpoint da E2.

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/invitations-paths.test.ts`. Esperado: PASS de primeira, porque a R6 é só policy.
  - Uma falha com `new row violates row-level security policy` em `user_management_events` indica um defeito no ramo do titular da 0087. Não ajuste o teste: reporte ao Arquiteto.
  - Rode também `tests/rls/links-owner.test.ts` (R19 da 01). Esperado: PASS, exceto o caso do `expireDue`, que dá `rls_context_missing` até a Tarefa 5 (regra "Ordem segura"); no Checkpoint E2 ele passa.

### Tarefa 5: expiração com a varredura no `system` (M2, R7, R16, T-C6)

**Arquivos:**
- Criar: `backend/src/users/invitation-expiry-candidates.ts`.
- Modificar: `backend/src/users/users.service.ts` (construtor e `expireDue`), `backend/src/users/users.module.ts` e `backend/tests/rls/source-rules.test.ts`.
- Teste: `backend/tests/rls/invitations-paths.test.ts`.

- [ ] **Passo 1: testes que falham.** Acrescente `import { InvitationExpiryCandidates } from '../../src/users/invitation-expiry-candidates.js';` e, no fim do arquivo:

```ts
describe('T-C6: expiração (M2, R7)', () => {
  const expire = (id: string) => env.db.update(s.userInvitations).set({ expiresAt: new Date(Date.now() - 60_000) }).where(eq(s.userInvitations.id, id));
  const statusOf = async (id: string) => (await env.db.select({ status: s.userInvitations.status }).from(s.userInvitations).where(eq(s.userInvitations.id, id)))[0].status;
  const newInvite = (accountId: string, author: string, companyId: string) => seedAccountInvitation(env.db, accountId, author, [companyId], `exp-${randomUUID()}@example.test`);

  it('dueAccounts roda no system: sem contexto, enxerga as duas contratações', async () => {
    const a = await newInvite(m.accountA, m.ownerA, m.a1), b = await newInvite(m.accountB, m.u, m.b1);
    await expire(a.id); await expire(b.id);
    expect(await ctx.get(InvitationExpiryCandidates).dueAccounts()).toEqual(expect.arrayContaining([m.accountA, m.accountB]));
  });
  it('cada contratação na própria transação: só os vencidos dela mudam; e-mail cancelado e evento gravado', async () => {
    const a = await newInvite(m.accountA, m.ownerA, m.a1), b = await newInvite(m.accountB, m.u, m.b1), live = await newInvite(m.accountA, m.ownerA, m.a1);
    const mail = await enqueueFor(m.accountA, m.a1, m.ownerA, a.id);
    await expire(a.id); await expire(b.id);
    const candidates = ctx.get(InvitationExpiryCandidates);
    vi.spyOn(candidates, 'dueAccounts').mockResolvedValueOnce([m.accountA]);
    await ctx.get(UsersService).expireDue();
    expect(await statusOf(a.id)).toBe('EXPIRED');
    expect(await statusOf(b.id)).toBe('PENDING'); // vencido de outra contratação: a transação de A não o alcança
    expect(await statusOf(live.id)).toBe('PENDING');
    expect((await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.id, mail.id)))[0].sendStatus).toBe('CANCELED');
    expect(await eventsOf(m.accountA)).toContain('INVITATION_EXPIRED');
    await ctx.get(UsersService).expireDue();
    expect(await statusOf(b.id)).toBe('EXPIRED');
  });
});
```

  O helper `enqueueFor` é definido na Tarefa 6, Passo 1, no topo do arquivo, junto com os outros helpers de e-mail. Escreva os dois passos antes de rodar.

- [ ] **Passo 2:** rode o arquivo. Esperado: FAIL.
  - O import de `InvitationExpiryCandidates` não existe.
  - Sem o import, `expireDue` falha com `42501` (`rls_context_missing`), porque a varredura atual roda no `app` sem contexto.

- [ ] **Passo 3: provider**

```ts
// backend/src/users/invitation-expiry-candidates.ts
import { Inject, Injectable } from '@nestjs/common';
import { userInvitations } from '@gestaonf/database/schema';
import { and, eq, lte } from 'drizzle-orm';
import { SystemDatabaseService } from '../database/system-database.service.js';

/**
 * R7 (Spec RLS 02): a varredura de convites vencidos atravessa contratações, por isso roda no pool system (F2).
 * Devolve só os IDs. O processamento fica no app, uma contratação por vez (UsersService.expireDue).
 */
@Injectable()
export class InvitationExpiryCandidates {
  constructor(@Inject(SystemDatabaseService) private readonly system: SystemDatabaseService) {}

  async dueAccounts(limit = 50): Promise<string[]> {
    const rows = await this.system.db.selectDistinct({ accountId: userInvitations.accountId }).from(userInvitations)
      .where(and(eq(userInvitations.status, 'PENDING'), lte(userInvitations.expiresAt, new Date()))).limit(limit);
    return rows.map((row) => row.accountId);
  }
}
```

- [ ] **Passo 4: `UsersService` e módulo**
  - `users.module.ts`: importe o provider e troque `providers: [UsersService]` por `providers: [UsersService, InvitationExpiryCandidates]`.
  - `users.service.ts`, construtor:
    - acrescente `@Inject(InvitationExpiryCandidates) private readonly expiryCandidates: InvitationExpiryCandidates` como último parâmetro;
    - acrescente o import `import { InvitationExpiryCandidates } from './invitation-expiry-candidates.js';`.
  - `expireDue`: troque o corpo inteiro (a varredura e o `for` da R18 da 01) por:

```ts
  async expireDue() {
    // R7 (Spec RLS 02): varredura no system; cada contratação numa transação própria no contexto de job dela (origem R4e).
    for (const accountId of await this.expiryCandidates.dueAccounts()) await runWithContext({ kind: 'job', userId: null, companyIds: [], accountIds: [accountId] }, () =>
      this.database.db.transaction(async tx => { await tx.select().from(accounts).where(eq(accounts.id, accountId)).for('update'); await this.expireInTx(tx, accountId); }));
  }
```

  - O import de `lte` em `users.service.ts` pode ficar sem uso. Remova-o só se o typecheck ou o lint reclamar.

- [ ] **Passo 5: F2 (R16).** Em `source-rules.test.ts`, acrescente ao `SYSTEM_ALLOWLIST`:

```ts
  'src/users/invitation-expiry-candidates.ts', // varredura de convites vencidos (Spec 02, R7)
```

- [ ] **Passo 6:** rode `npm run test -w @gestaonf/api -- tests/rls/invitations-paths.test.ts tests/rls/source-rules.test.ts`. Esperado: PASS nos blocos T-C5 e T-C6 e em `source-rules`. O bloco T-C7 ainda não existe.
  - Se o construtor de `UsersService` for montado à mão em algum lugar, o typecheck aponta. A conferência do Arquiteto não achou nenhum (registro da E0). Nesse caso, passe a instância de `InvitationExpiryCandidates` e anote.

### Tarefa 6: despacho de e-mail de convite (M3, R8, R9, T-C7, T-L8)

**Arquivos:**
- Modificar: `backend/src/emails/email-dispatch.service.ts` e `backend/tests/rls/source-rules.test.ts`.
- Teste: `backend/tests/rls/invitations-paths.test.ts`.

- [ ] **Passo 1: helpers e testes que falham.** No topo de `invitations-paths.test.ts`, logo depois de `newUser`, acrescente os helpers. Eles vêm de `links-entrypoints.test.ts` (Plan 01); `enqueueFor` é novo.

```ts
type Stack = ReturnType<typeof emailStack>;
const appStack = () => emailStack(database.db as unknown as TestDb);
const mailOf = async (id: string) => (await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.id, id)))[0];
/** Deixa só a mensagem `id` na fila (preparo como administrador) e despacha pelo pool app. */
async function dispatchOnly(stack: Stack, id: string) {
  await env.db.update(s.emailMessages).set({ sendStatus: 'CANCELED', encryptedPayload: null, encryptionKeyId: null })
    .where(and(inArray(s.emailMessages.sendStatus, ['QUEUED', 'RETRYING']), ne(s.emailMessages.id, id)));
  await env.db.update(s.emailMessages).set({ lastAttemptAt: new Date(0) }).where(isNotNull(s.emailMessages.lastAttemptAt));
  await stack.dispatcher.dispatchOne();
  return mailOf(id);
}
/** E-mail de convite enfileirado como o users.service.ts:205 (enqueueInvitationInTx) faz: company_id = uma empresa do convite, autor = quem convidou. */
function enqueueFor(accountId: string, companyId: string, authorId: string, invitationId: string, version = 1) {
  const email = `delivered+${randomUUID().slice(0, 8)}@resend.dev`, token = randomBytes(32).toString('base64url');
  return env.db.transaction((tx) => emailStack(env.db).emails.enqueueInvitationInTx(tx, { companyId, userId: authorId },
    { id: invitationId, version, email, name: 'Convidada', accountName: `Conta ${accountId.slice(0, 4)}`, companies: ['Empresa'] }, token));
}
```

  Remova `createHash` do import se ficar sem uso. No fim do arquivo:

```ts
describe('T-C7: despacho de convite (M3, R8)', () => {
  const inviteA = () => seedAccountInvitation(env.db, m.accountA, m.ownerA, [m.a1], `d-${randomUUID()}@example.test`);
  async function expectCanceled(mailId: string) {
    const stack = appStack();
    expect(await dispatchOnly(stack, mailId)).toMatchObject({ sendStatus: 'CANCELED', encryptedPayload: null });
    expect(stack.send).not.toHaveBeenCalled();
  }

  it('convite válido: ACCEPTED', async () => {
    const invite = await inviteA();
    expect(await dispatchOnly(appStack(), (await enqueueFor(m.accountA, m.a1, m.ownerA, invite.id)).id)).toMatchObject({ sendStatus: 'ACCEPTED' });
  });
  it('convite revogado: CANCELED sem envio', async () => {
    const invite = await inviteA(), mail = await enqueueFor(m.accountA, m.a1, m.ownerA, invite.id);
    await env.db.update(s.userInvitations).set({ status: 'REVOKED' }).where(eq(s.userInvitations.id, invite.id));
    await expectCanceled(mail.id);
  });
  it('versão trocada: CANCELED sem envio', async () => {
    const invite = await inviteA(), mail = await enqueueFor(m.accountA, m.a1, m.ownerA, invite.id);
    await env.db.update(s.userInvitations).set({ version: 2 }).where(eq(s.userInvitations.id, invite.id));
    await expectCanceled(mail.id);
  });
  it('convite vencido: CANCELED sem envio', async () => {
    const invite = await inviteA(), mail = await enqueueFor(m.accountA, m.a1, m.ownerA, invite.id);
    await env.db.update(s.userInvitations).set({ expiresAt: new Date(Date.now() - 60_000) }).where(eq(s.userInvitations.id, invite.id));
    await expectCanceled(mail.id);
  });
  it('empresa alvo inativa: CANCELED sem envio', async () => {
    const invite = await seedAccountInvitation(env.db, m.accountA, m.ownerA, [m.a1, m.a2], `d-${randomUUID()}@example.test`); // A2 é inativa na matriz
    await expectCanceled((await enqueueFor(m.accountA, m.a1, m.ownerA, invite.id)).id);
  });
  it('convite de outra contratação na linha: invisível no contexto de A, CANCELED sem envio (falha fechada)', async () => {
    const invite = await inviteA(), mail = await enqueueFor(m.accountA, m.a1, m.ownerA, invite.id);
    await env.db.update(s.emailMessages).set({ invitationId: m.invB.id }).where(eq(s.emailMessages.id, mail.id));
    await expectCanceled(mail.id);
  });
  it('mensagem que não é convite: sem mudança (ACCEPTED)', async () => {
    const stack = appStack();
    const queued = await emailStack(env.db).emails.enqueue({ companyId: m.a1, userId: m.ownerA }, { to: ACCOUNTANT, subject: 'Assunto', message: 'Corpo.' }, `rls-inv/${randomUUID()}`, 'MESSAGE');
    expect(await dispatchOnly(stack, queued.id)).toMatchObject({ sendStatus: 'ACCEPTED' });
    expect(stack.send).toHaveBeenCalledTimes(1);
  });
});
```

  O caso "mensagem de convite sem `company_id`" da T-C7 não entra. O CHECK `email_messages_account_purpose_chk` (`schema.ts:94`) impede essa linha, e o passo 1 da R8 fica como defesa. Isso está no registro da E0.

- [ ] **Passo 2:** rode o arquivo. Esperado: FAIL nos casos T-C7. O claim lê `user_invitations` numa transação sem contexto e falha com `42501`, com `rls_context_missing` ou `rls_account_context_missing`. Os blocos T-C5 e T-C6 continuam PASS.

  > **Cobrança (6b7cbe2):** `usableCompanies` agora também exige `companyOperational` (`email-dispatch.service.ts:53`). Convite para empresa só leitura é cancelado, como hoje. O cancelamento com `COMPANY_READ_ONLY` (`:95-97`) é do ramo de mensagens que não são convite e fica intocado. Âncoras conferidas: `const [invite]` e `const targets` em `:81-82`, `usableCompanies` em `:48`, `authorMembership` em `:58`.

- [ ] **Passo 3: implementação.** Em `email-dispatch.service.ts`, acrescente o método privado à classe, ao lado de `usableCompanies` e `authorMembership` (da 01):

```ts
  /**
   * R8 (Spec RLS 02): convite e empresas alvo lidos fora da transação do claim, no contexto da contratação da empresa da linha
   * (origem R4g). Nulo quando não dá para ler no contexto certo; o claim cancela sem enviar (falha fechada).
   * Invariante: users.service.ts enfileira o convite com company_id de uma empresa do próprio convite, da mesma contratação.
   */
  private async invitationState(row: { invitationId: string | null; companyId: string | null; createdByUserId: string | null }) {
    const { invitationId, companyId, createdByUserId: authorId } = row;
    if (!invitationId || !companyId) return null;
    const [company] = await runWithContext({ kind: 'job', userId: authorId, companyIds: [companyId] }, () =>
      this.database.db.select({ accountId: companies.accountId }).from(companies).where(eq(companies.id, companyId)));
    if (!company) return null;
    return runWithContext({ kind: 'job', userId: authorId, companyIds: [], accountIds: [company.accountId] }, () =>
      this.database.db.transaction(async tx => {
        const [invite] = await tx.select().from(userInvitations).where(eq(userInvitations.id, invitationId));
        if (!invite) return null;
        const targets = await tx.select({ id: userInvitationCompanies.companyId }).from(userInvitationCompanies).where(eq(userInvitationCompanies.invitationId, invitationId));
        return { invite, targets };
      }));
  }
```

  Em `dispatchOne`, no bloco `if (row.invitationId)` do claim, troque as duas linhas de leitura, `const [invite] = ...` e `const targets = ...`, por:

```ts
        const state = await this.invitationState(row);
        if (!state) return cancel();
        const { invite, targets } = state;
```

  A linha de `usable` (da 01) e a condição de cancelamento seguinte ficam **exatamente** como estão (R10).

- [ ] **Passo 4: T-L8 (R9).** Em `source-rules.test.ts`, no `ACCOUNT_IDS_ALLOWLIST`:
  - acrescente `'src/emails/email-dispatch.service.ts', // R4g (contratação da empresa da linha de convite)`;
  - troque o comentário de `users.service.ts` por `// R4a (asOwner), R4c (convite), R4e (contratação devolvida pela varredura no system)`.

- [ ] **Passo 5:** rode:
  - `npm run test -w @gestaonf/api -- tests/rls/invitations-paths.test.ts tests/rls/source-rules.test.ts tests/rls/links-entrypoints.test.ts`;
  - `npm run test -w @gestaonf/api -- tests/email-outbox-characterization.test.ts tests/account-emails.test.ts tests/email-attachments.test.ts`.

  Esperado: PASS.
  - Se `links-entrypoints.test.ts` falhar no convite válido ou no convite com empresa inativa (testes da 01), compare com o T-C7: os dois têm que ter o mesmo resultado.
  - Se o caso "outra contratação" falhar porque uma constraint impede a troca de `invitation_id`, remova só esse caso e anote no registro.

### Checkpoint E2

- [ ] Rode:
  - `npm run test -w @gestaonf/api -- tests/rls/invitations-policies.test.ts tests/rls/invitations-paths.test.ts tests/rls/links-entrypoints.test.ts tests/rls/links-owner.test.ts tests/rls/source-rules.test.ts tests/email-outbox-characterization.test.ts`;
  - `npm run backend:typecheck`.

  Esperado: verde.
- [ ] Ainda **sem** a suíte inteira. A E3 mexe em `users.service.ts`.
- [ ] **Revisor:**
  - R6 a R10 e R16;
  - `expireDue` com uma transação por contratação, a trava de `accounts` e `expireInTx` como antes;
  - `invitationState` com falha fechada em todos os caminhos nulos;
  - o claim sem nenhuma outra mudança (R10);
  - as allowlists F2 e T-L8 com comentário;
  - nenhum teste ajustado para esconder uma falha de policy.

---

# Etapa E3: limite de empresas por convite (R11 a R14, T-C9)

### Tarefa 7: `assertInvitationCompanyLimit` em `create` e `updateInvitationAccess`

**Arquivos:**
- Modificar: `backend/src/permissions/company-limit.ts` e `backend/src/users/users.service.ts`.
- Criar: `backend/tests/rls/invitations-http.test.ts`.

- [ ] **Passo 1: testes que falham**

```ts
// backend/tests/rls/invitations-http.test.ts
// Spec RLS 02: T-C9 (limite por convite), T-C8 (entre contratações) e T-C10 (idempotência), por HTTP como gestaonf_app.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { INVITATION_COMPANY_LIMIT_CODE, MAX_COMPANIES_PER_USER, invitationCompanyLimitMessage } from '../../src/permissions/company-limit.js';
import { UsersModule } from '../../src/users/users.module.js';
import { createHttpApp, createTestDatabase, seedCompany } from '../helpers/crm-test-env.js';
import { stubInvitationEmailEnv } from '../helpers/users-test-kit.js';
import { issueTokensAtCurrentVersion } from '../helpers/auth-test-kit.js';
import { seedInvitation as seedAccountInvitation, seedInvitations, type InvitationsMatrix } from './invitations-seed.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: Awaited<ReturnType<typeof createHttpApp>>;
let m: InvitationsMatrix;

beforeAll(async () => {
  stubInvitationEmailEnv();
  env = await createTestDatabase('rls_invitations_http');
  await env.migrate();
  m = await seedInvitations(env.db);
  app = await createHttpApp(env.db, UsersModule);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });

async function call(userId: string, method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown, key: string = randomUUID()) {
  const { accessToken } = await issueTokensAtCurrentVersion(app, userId);
  return app.inject({ method, url, payload: payload as object, headers: { authorization: `Bearer ${accessToken}`, 'idempotency-key': key } });
}
/** Contratação com `n` empresas ativas, todas com o titular como OWNER (preparo como administrador, fora do limite por usuário). */
async function bigAccount(n: number) {
  const host = await seedCompany(env.db, 'Grande 1');
  const ids = [host.companyId];
  for (let i = 2; i <= n; i++) ids.push((await env.db.insert(s.companies).values({ accountId: host.accountId, tradeName: `Grande ${i}` }).returning({ id: s.companies.id }))[0].id);
  for (const companyId of ids.slice(1)) await env.db.insert(s.companyUsers).values({ companyId, userId: host.ownerId, role: 'OWNER' });
  await env.db.update(s.accountSubscriptions).set({ additionalUsersPerCompany: 5 }).where(eq(s.accountSubscriptions.accountId, host.accountId));
  return { ...host, companyIds: ids.sort() };
}
const countWhere = async (email: string, key: string) => ({
  invitations: (await env.db.select().from(s.userInvitations).where(eq(s.userInvitations.emailNormalized, email))).length,
  commands: (await env.db.select().from(s.userManagementCommands).where(eq(s.userManagementCommands.requestKey, key))).length,
  emails: (await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.toAddress, email))).length,
});
const limitBody = () => ({ code: INVITATION_COMPANY_LIMIT_CODE, limit: MAX_COMPANIES_PER_USER, message: invitationCompanyLimitMessage() });

describe('T-C9: limite de empresas por convite (R11 a R13)', () => {
  let big: Awaited<ReturnType<typeof bigAccount>>;
  beforeAll(async () => { big = await bigAccount(12); });
  const access = (version: number, companyIds: string[]) => ({ version, companyIds, roleLabel: 'COLLABORATOR', permissions: [] });

  it('criar com 11: 409 com código, limite e mensagem; nada gravado', async () => {
    const email = `onze-${randomUUID()}@example.test`, key = `k-${randomUUID()}`;
    const response = await call(big.ownerId, 'POST', `/accounts/${big.accountId}/user-invitations`, { name: 'Onze', email, companyIds: big.companyIds.slice(0, 11) }, key);
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject(limitBody());
    expect(await countWhere(email, key)).toEqual({ invitations: 0, commands: 0, emails: 0 });
  });
  it('criar com 10: 202', async () => {
    const response = await call(big.ownerId, 'POST', `/accounts/${big.accountId}/user-invitations`, { name: 'Dez', email: `dez-${randomUUID()}@example.test`, companyIds: big.companyIds.slice(0, 10) });
    expect(response.statusCode).toBe(202);
  });
  it('pendente de 12: editar mantendo 12 dá 409; reduzir para 10 passa', async () => {
    const invite = await seedAccountInvitation(env.db, big.accountId, big.ownerId, big.companyIds, `doze-${randomUUID()}@example.test`);
    const keep = await call(big.ownerId, 'PATCH', `/accounts/${big.accountId}/user-invitations/${invite.id}/access`, access(1, big.companyIds));
    expect(keep.statusCode).toBe(409);
    expect(keep.json()).toMatchObject(limitBody());
    const reduce = await call(big.ownerId, 'PATCH', `/accounts/${big.accountId}/user-invitations/${invite.id}/access`, access(1, big.companyIds.slice(0, 10)));
    expect(reduce.statusCode).toBe(200);
  });
  it('pendente de 12: reenviar passa (R13)', async () => {
    const invite = await seedAccountInvitation(env.db, big.accountId, big.ownerId, big.companyIds, `doze-r-${randomUUID()}@example.test`);
    const response = await call(big.ownerId, 'POST', `/accounts/${big.accountId}/user-invitations/${invite.id}/resend`, { version: 1 });
    expect(response.statusCode).toBe(202);
  });
  it('quem não é titular, com 11: 403 ou 404, nunca 409 (R12)', async () => {
    const response = await call(m.u, 'POST', `/accounts/${big.accountId}/user-invitations`, { name: 'Intruso', email: `i-${randomUUID()}@example.test`, companyIds: big.companyIds.slice(0, 11) });
    expect([403, 404]).toContain(response.statusCode);
  });
});
```

  Ajustes permitidos:
  - se o corpo de `invitationVersionSchema` ou de `invitationAccessSchema` exigir outro campo, copie o formato do teste de usuários que já existe e anote;
  - se a semente `seedAccountInvitation` não gravar `version = 1`, leia a versão pelo `env.db` antes da chamada;
  - se `selected` recusar as empresas semeadas, copie o preparo de empresa de `seedCompany` e anote. **Nunca** baixe o número de empresas do teste.

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/invitations-http.test.ts`. Esperado: FAIL.
  - O import de `invitationCompanyLimitMessage` e o de `INVITATION_COMPANY_LIMIT_CODE` não existem.
  - Sem o import, o teste de 11 recebe 202 e o de editar mantendo 12 recebe 200.

- [ ] **Passo 3: regra.** Em `backend/src/permissions/company-limit.ts`, logo depois de `USER_COMPANY_LIMIT_CODE`:

```ts
/** Spec RLS 02, R11: um convite não pode prometer mais empresas do que um usuário pode ter. */
export const INVITATION_COMPANY_LIMIT_CODE = 'INVITATION_COMPANY_LIMIT';

export function invitationCompanyLimitMessage(): string {
  return `Um convite pode incluir no máximo ${MAX_COMPANIES_PER_USER} empresas, o limite atual por usuário.`;
}

/** R11 e R12: sem banco; conta empresas distintas. Chamada no serviço (não no Zod) para dar 409 com a mensagem. */
export function assertInvitationCompanyLimit(companyIds: readonly string[]): void {
  if (new Set(companyIds).size > MAX_COMPANIES_PER_USER) {
    throw new ConflictException({ statusCode: 409, code: INVITATION_COMPANY_LIMIT_CODE, limit: MAX_COMPANIES_PER_USER, message: invitationCompanyLimitMessage() });
  }
}
```

- [ ] **Passo 4: chamadas** em `users.service.ts`. O import de `company-limit.js` da 01 ganha `assertInvitationCompanyLimit`.
  - `create`: como **primeira linha** da ação de `command`, antes de `const access: Access = ...`, acrescente `assertInvitationCompanyLimit(input.companyIds); // R11 e R12: depois da titularidade e da idempotência`.
  - `updateInvitationAccess`: logo **depois** de `if (invite.status !== 'PENDING') throw new GoneException(...)`, acrescente `assertInvitationCompanyLimit(input.companyIds); // R11 e R13: 404 e 410 vêm antes`.
  - `rotate`, `revoke` e o aceite **não** mudam (R13).
  - Com isso, `INVITATION_COMPANY_LIMIT` vem antes de `COMPANY_READ_ONLY` (`assertCompaniesOperational`, da cobrança). É ordem de validação, e a R12 já põe o limite logo depois da titularidade e da idempotência. Âncoras em `6b7cbe2`: `const access: Access = ...` em `users.service.ts:181`, com `assertCompaniesOperational` depois; o `GoneException` de `updateInvitationAccess` em `:245`.

- [ ] **Passo 5:** rode `invitations-http.test.ts`. Esperado: PASS. Depois rode os testes de usuários que já existem:
  - `npm run test -w @gestaonf/api -- tests/users`, ou os arquivos `tests/*users*.test.ts` se não houver pasta;
  - `tests/nero-users.test.ts`.

  Uma falha com `INVITATION_COMPANY_LIMIT` num teste que cria convite com mais de 10 empresas **para testar outra coisa**:
  - reduza a seleção desse teste para 10 ou menos e anote no registro (R18: só R11 e R13 mudam regra);
  - se o teste testava justamente mais de 10 empresas num convite, pare e reporte.

- [ ] **Passo 6: R14 (frontend sem alteração).** `git status --short -- frontend` não mostra nada novo deste Plan.

### Checkpoint E3

- [ ] Rode:
  - `npm run test -w @gestaonf/api -- tests/rls/invitations-http.test.ts tests/rls/invitations-paths.test.ts tests/rls/company-limit.test.ts tests/nero-users.test.ts`;
  - `npm run backend:typecheck`.

  Esperado: verde.
- [ ] **Revisor:**
  - R11 a R14;
  - a mensagem e o número saem só de `company-limit.ts`;
  - a ordem das checagens (titularidade e idempotência antes em `create`; 404 e 410 antes em `updateInvitationAccess`);
  - o 409 não grava comando, convite nem e-mail;
  - `companySelection` do Zod continua com 100;
  - nenhuma mudança em `frontend/`.

---

# Etapa E4: entre contratações, idempotência, suíte inteira e F7 (R17, R18, T-C8, T-C10)

### Tarefa 8: entre contratações e idempotência por HTTP (T-C8, T-C10)

**Arquivos:**
- Modificar: `backend/tests/rls/invitations-http.test.ts`.

- [ ] **Passo 1: testes.** No fim do arquivo:

```ts
describe('T-C8: entre contratações', () => {
  const invitationIds = (body: { items: { id: string; type: string }[] }) => body.items.filter((i) => i.type === 'INVITATION').map((i) => i.id);

  it('cada titular lista só os convites da própria contratação', async () => {
    const a = await call(m.ownerA, 'GET', `/accounts/${m.accountA}/users`);
    expect(a.statusCode).toBe(200);
    expect(invitationIds(a.json())).toContain(m.invA.id);
    expect(invitationIds(a.json())).not.toContain(m.invB.id);
    const b = await call(m.u, 'GET', `/accounts/${m.accountB}/users`);
    expect(invitationIds(b.json())).toContain(m.invB.id);
    expect(invitationIds(b.json())).not.toContain(m.invA.id);
  });
  it('U (membro de A1, titular de B) e um estranho não chegam aos convites de A; nada é gravado', async () => {
    const stranger = await seedCompany(env.db, 'Estranha');
    const before = (await env.db.select().from(s.userManagementCommands).where(eq(s.userManagementCommands.accountId, m.accountA))).length;
    for (const userId of [m.u, stranger.ownerId]) {
      expect([403, 404]).toContain((await call(userId, 'GET', `/accounts/${m.accountA}/users`)).statusCode);
      expect([403, 404]).toContain((await call(userId, 'PATCH', `/accounts/${m.accountA}/user-invitations/${m.invA.id}/access`,
        { version: 1, companyIds: [m.a1], roleLabel: 'COLLABORATOR', permissions: [] })).statusCode);
      expect([403, 404]).toContain((await call(userId, 'POST', `/accounts/${m.accountA}/user-invitations/${m.invA.id}/revoke`, { version: 1 })).statusCode);
    }
    expect((await env.db.select().from(s.userManagementCommands).where(eq(s.userManagementCommands.accountId, m.accountA))).length).toBe(before);
    const [invA] = await env.db.select().from(s.userInvitations).where(eq(s.userInvitations.id, m.invA.id));
    expect(invA).toMatchObject({ status: 'PENDING', version: 1 });
  });
  it('a prévia pelo token de um convite de B mostra só empresas de B', async () => {
    const response = await app.inject({ method: 'POST', url: '/user-invitations/preview', payload: { token: m.invB.token } });
    expect(response.statusCode).toBe(200);
    const text = JSON.stringify(response.json());
    expect(text).toContain('Empresa B1');
    expect(text).not.toMatch(/Empresa A[12]/);
  });
});

describe('T-C10: idempotência sob RLS', () => {
  const body = () => ({ name: 'Idem', email: `idem-${randomUUID()}@example.test`, companyIds: [m.a1] });
  const rowsFor = async (email: string) => (await env.db.select().from(s.userInvitations).where(and(eq(s.userInvitations.accountId, m.accountA), eq(s.userInvitations.emailNormalized, email)))).length;

  it('mesma chave e mesmo corpo: mesmo resultado e uma linha', async () => {
    const payload = body(), key = `idem-${randomUUID()}`;
    const first = await call(m.ownerA, 'POST', `/accounts/${m.accountA}/user-invitations`, payload, key);
    const second = await call(m.ownerA, 'POST', `/accounts/${m.accountA}/user-invitations`, payload, key);
    expect(first.statusCode).toBe(202);
    expect(second.statusCode).toBe(202);
    expect(second.json().id).toBe(first.json().id);
    expect(await rowsFor(payload.email)).toBe(1);
  });
  it('mesma chave com corpo diferente: IDEMPOTENCY_CONFLICT', async () => {
    const key = `idem-${randomUUID()}`;
    expect((await call(m.ownerA, 'POST', `/accounts/${m.accountA}/user-invitations`, body(), key)).statusCode).toBe(202);
    const response = await call(m.ownerA, 'POST', `/accounts/${m.accountA}/user-invitations`, body(), key);
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  });
  it('duas chamadas iguais em paralelo: as duas terminam com o mesmo convite e uma linha', async () => {
    const payload = body(), key = `idem-${randomUUID()}`;
    const [a, b] = await Promise.all([1, 2].map(() => call(m.ownerA, 'POST', `/accounts/${m.accountA}/user-invitations`, payload, key)));
    expect([a.statusCode, b.statusCode]).toEqual([202, 202]);
    expect(a.json().id).toBe(b.json().id);
    expect(await rowsFor(payload.email)).toBe(1);
  });
});
```

- [ ] **Passo 2:** rode o arquivo. Esperado: PASS de primeira. As policies e o código já estão prontos; esta tarefa fecha a cobertura.
  - Se a forma do corpo de `GET /users` ou de `preview` for outra (por exemplo, empresas como IDs), adapte **só a leitura** do corpo e anote.
  - Se o teste paralelo não der 202 nas duas chamadas: o T-C10 pede "como hoje". Comente temporariamente as policies na 0087, rode só esse teste para ver o comportamento de hoje, restaure a 0087 e reporte os dois resultados ao Arquiteto. Não ajuste a expectativa por conta própria.
  - Qualquer 500 ou `42501`: é caminho de produção. Pare e reporte.

- [ ] **Passo 3: Nero (T-C8).** A permissão `ACCOUNT_OWNER` vem antes da execução e do ensaio (`assistant/actions/action.service.ts:91`, `assertPolicy` antes de `handler.execute` em `:101`; registro da E0). Confirme em `tests/nero-users.test.ts` que existe um caso em que quem não é titular é recusado numa operação de usuários.
  - Se existir: anote o nome do caso no registro.
  - Se não existir: anote a falta e acione o Arquiteto. Não crie o teste por conta própria.

### Tarefa 9: suíte inteira como `gestaonf_app` e triagem (critério de aceite 3)

**Arquivos:**
- Modificar: os testes apontados pela triagem.

- [ ] **Passo 1:** `npm run backend:test`. Cada falha nova tem uma única correção permitida:

| Sintoma | Onde | Correção |
|---|---|---|
| `rls_account_context_missing` num teste que chama direto (`ctx.get(X).metodo(...)`) um método interno que lê as 4 tabelas, sem passar por `command`, `asOwner` ou `invitationContext` | só no teste | envolva a chamada em `runWithContext({ kind: 'user', userId: titular, companyIds: [], accountIds: [contratação] }, ...)`, o contexto que o titular teria |
| `rls_context_missing` ou `new row violates row-level security policy` num **preparo** de teste que grava ou lê convites, comandos ou eventos pelo pool `app` | só no teste | mova o preparo ou a conferência para o `env.db` (administrador) |
| `409 INVITATION_COMPANY_LIMIT` num preparo com mais de 10 empresas num convite, feito para testar outra coisa | só no teste | reduza a seleção para 10 ou menos (Tarefa 7, Passo 5) |
| as linhas da tabela da Tarefa 18 do Plan 01 | como lá | como lá |
| erro de RLS numa chamada `app.inject(...)`, numa ferramenta ou ação do Nero, num worker ou num job | caminho de produção | **não corrija no teste.** Pare e reporte ao Arquiteto com a pilha |
| comportamento diferente sem erro de RLS (status, mensagem, contagem) fora da R11 e da R13 | caminho de produção | pare e reporte: a R18 proíbe mudança de regra |

- [ ] **Passo 2:** repita até o verde. Registre:
  - os arquivos de teste alterados, com a linha da tabela aplicada a cada um;
  - o número de testes, comparado com a linha de base da Tarefa 0. A diferença só pode vir dos testes novos da 02.

- [ ] **Passo 3:** `npm run test -w @gestaonf/api -- tests/rls` 3 vezes seguidas. Esperado: verde nas três. O teste paralelo da T-C10 e as corridas da 01 não podem oscilar.

### Tarefa 10: F7, planos de execução (R17)

**Arquivos:**
- Criar: `backend/tests/rls/invitations-plans.test.ts` e os snapshots em `backend/tests/rls/plans/invitations/`.
- Modificar: `backend/tests/rls/links-seed.ts`, que recebe `seedLinksVolume` exportada, e `backend/tests/rls/links-plans.test.ts`, que passa a importá-la.

- [ ] **Passo 0: mover o volume.** Recorte `seedLinksVolume` de `links-plans.test.ts` (comentário de documentação incluído) e cole em `links-seed.ts` como `export async function`, sem mudar o corpo. Em `links-seed.ts`, acrescente `import type { Sql } from 'postgres';`. Em `links-plans.test.ts`, importe `seedLinksVolume` de `./links-seed.js` e remova o import de `Sql`, se ficar sem uso. Rode `links-plans.test.ts`. Esperado: PASS sem alterar os snapshots.

- [ ] **Passo 1: teste.**

```ts
// backend/tests/rls/invitations-plans.test.ts
// Spec RLS 02, R17 (critério A4 do Plan 01): com volume, as policies das 4 tabelas não acrescentam varredura sem limite
// e as consultas quentes mantêm o índice.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { TenantContext } from '../../src/database/tenant-context.js';
import { UsersModule } from '../../src/users/users.module.js';
import { userListSchema } from '../../src/users/users.schemas.js';
import { UsersService } from '../../src/users/users.service.js';
import { createContext, createTestDatabase, recordAppQueries, roleClientsOf } from '../helpers/crm-test-env.js';
import { stubInvitationEmailEnv } from '../helpers/users-test-kit.js';
import { asUser } from './context-kit.js';
import { comparePlans, compareUnbounded, type CapturedQuery } from './plan-capture.js';
import { seedInvitation, seedInvitations, type InvitationsMatrix } from './invitations-seed.js';
import { seedLinksVolume } from './links-seed.js';

const PLANS = fileURLToPath(new URL('./plans/invitations/', import.meta.url));
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let ctx: Awaited<ReturnType<typeof createContext>>;
let recorder: ReturnType<typeof recordAppQueries>;
let users: UsersService;
let m: InvitationsMatrix;
let tokenInvite: Awaited<ReturnType<typeof seedInvitation>>;
const replayKey = `plan-${randomUUID()}`, replayBody = { name: 'Plano', email: 'plano@example.test', companyIds: [] as string[], roleLabel: 'COLLABORATOR' as const, permissions: [] };

/** Consulta quente da Spec 02: como dispará-la, o contexto de produção, o filtro do SQL gravado e o índice esperado. */
type PlanCase = { run: () => Promise<unknown>; context: () => TenantContext; sql: RegExp; index: string };
// asOwner (R13 da 01): o guard dá o contexto de usuário e o asOwner troca para o da contratação.
const ownerA = (): TenantContext => ({ kind: 'user', userId: m.ownerA, companyIds: [], accountIds: [m.accountA] });
const CASES: Record<string, PlanCase> = {
  // lookup (users.service.ts:272), no contexto que o invitationContext monta para a prévia pública. O mesmo filtro pega lockToken e capacityInTx.
  'invitation-by-token': { run: () => users.preview(tokenInvite.token),
    context: () => ({ kind: 'public', userId: null, companyIds: [], accountIds: [m.accountA] }), sql: /\buser_invitations\b/, index: 'user_invitations_token_hash_unique' },
  // Lista de convites da contratação (users.service.ts:469).
  'invitations-list': { run: () => asUser(m.ownerA, () => users.list(m.accountA, m.ownerA, userListSchema.parse({}))),
    context: ownerA, sql: /\buser_invitations\b/, index: 'user_invitations_account_idx' },
  // Comando anterior (users.service.ts:163): a repetição da mesma chave só lê.
  'command-replay': { run: () => asUser(m.ownerA, () => users.create(m.accountA, m.ownerA, replayBody, replayKey)),
    context: ownerA, sql: /\buser_management_commands\b/, index: 'user_management_commands_key_uq' },
  // capacityInTx (users.service.ts:122-131) com as tabelas de convite protegidas e com volume de convites.
  'capacity': { run: () => asUser(m.ownerA, () => users.capacity(m.accountA, m.ownerA)),
    context: ownerA, sql: /\buser_invitation_companies\b/, index: 'companies_account_id_id_uq' },
};

/**
 * Volume da R17 sobre o da 01: 5 convites por contratação do volume (3 pendentes e 2 vencidos), 2 empresas alvo cada,
 * e 10 comandos por contratação. São ~1 mil convites, ~2 mil alvos e ~2 mil comandos.
 */
async function seedInvitationsVolume(client: Sql) {
  await client`insert into user_invitations (account_id, created_by_user_id, invited_name, email_normalized, token_hash, status, expires_at)
    select a.id, a.owner_user_id, 'Volume', 'convite-' || g || '-' || a.id || '@example.test', encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex'),
      case when g <= 3 then 'PENDING' else 'EXPIRED' end, now() + case when g <= 3 then interval '1 day' else interval '-1 day' end
    from accounts a, generate_series(1, 5) g where a.request_key = 'volume'`;
  await client`insert into user_invitation_companies (invitation_id, account_id, company_id)
    select i.id, i.account_id, c.id from user_invitations i
    cross join lateral (select id from companies where account_id = i.account_id order by id limit 2) c where i.invited_name = 'Volume'`;
  await client`insert into user_management_commands (account_id, actor_user_id, request_key, request_hash, operation, result)
    select a.id, a.owner_user_id, 'volume-' || g, repeat('0', 64), 'INVITE', '{}'::jsonb from accounts a, generate_series(1, 10) g where a.request_key = 'volume'`;
  for (const table of ['user_invitations', 'user_invitation_companies', 'user_management_commands']) await client.unsafe(`vacuum analyze ${table}`);
}

beforeAll(async () => {
  stubInvitationEmailEnv();
  env = await createTestDatabase('rls_invitations_plans');
  await env.migrate();
  m = await seedInvitations(env.db);
  // A prévia exige empresas ativas. O invA inclui A2, que é inativa, e cairia no 404 de selected; este convite tem só A1.
  tokenInvite = await seedInvitation(env.db, m.accountA, m.ownerA, [m.a1], 'plano-token@example.test');
  await seedLinksVolume(env.client);
  await seedInvitationsVolume(env.client);
  ctx = await createContext(env.db, UsersModule);
  users = ctx.get(UsersService);
  replayBody.companyIds = [m.a1];
  await asUser(m.ownerA, () => users.create(m.accountA, m.ownerA, replayBody, replayKey)); // primeira execução; o caso mede a repetição
  recorder = recordAppQueries(env.db);
}, 120_000);
afterAll(async () => { recorder?.stop(); await ctx?.close(); await env?.drop(); vi.unstubAllEnvs(); });

// capturedFor, addedByRls, stable, matchSnapshot e o describe com it.each: copie de links-plans.test.ts sem mudança,
// trocando só o título para 'F7 (Spec 02): com volume, as policies das 4 tabelas não acrescentam varredura sem limite'.
```

  Ajustes permitidos, todos anotados no registro:
  - se `userListSchema.parse({})` exigir campos, passe o mínimo que o controller passa;
  - se o tipo de `create` recusar `replayBody`, use `createInvitationSchema.parse(...)`;
  - **índice:** se o plano **sem** RLS da mesma consulta já usa outro índice da mesma tabela e o plano com RLS usa esse mesmo, troque o `index` do caso por ele. Para conferir, imprima provisoriamente `(await comparePlans(...)).withoutRls`. Exemplo: `user_invitations_account_id_uq` na lista, que também começa por `account_id`.
  - Se o plano sem RLS usa o índice previsto e o plano com RLS não usa, é falha (Passo 3).

- [ ] **Passo 2:** `npm run test -w @gestaonf/api -- tests/rls/invitations-plans.test.ts tests/rls/links-plans.test.ts`. Esperado:
  - PASS nos 4 casos novos, com 4 arquivos novos em `plans/invitations/`;
  - numa segunda execução, PASS sem alterar nenhum arquivo.
  - `links-plans.test.ts` agora roda com a 0087. Uma falha **só** no snapshot de `capacity` da 01, com `addedByRls` vazio e o índice mantido, é esperada, porque as policies da 02 entram no plano de `capacityInTx`. Nesse caso, e só nele:
    - regenere apenas esse caso com `RLS_PLANS_UPDATE=1 npm run test -w @gestaonf/api -- tests/rls/links-plans.test.ts -t capacity`;
    - anexe o diff ao registro; o Revisor confere.
  - Qualquer outra falha em `links-plans`: Passo 3.

- [ ] **Passo 3: se falhar**, siga a Tarefa 19 do Plan 01, Passo 3.
  - Uma varredura sem limite acrescentada pelo RLS (`addedByRls` diferente de `[]`), por exemplo em `user_invitation_companies` dentro de `capacityInTx` ou na subconsulta de `accounts` do INSERT de eventos: **não** ajuste o teste, não crie índice e não rode `RLS_PLANS_UPDATE=1`. Reporte ao Arquiteto com os dois planos.
  - O índice previsto que some com RLS: o mesmo procedimento.

### Tarefa 11: verificação final

- [ ] **Passo 1:** rode, um de cada vez:
  - `npm run backend:test`;
  - `npm run backend:typecheck`;
  - `npm run db:check`;
  - `npm run db:generate -w backend/database`.

  Esperado: verde, e "No schema changes" sem arquivo novo.
- [ ] **Passo 2:** rode `git status --short`. Os arquivos novos ou alterados por este Plan são só:
  - os da "Estrutura de arquivos";
  - o snapshot e o journal da 0087;
  - `links-seed.ts` e `links-plans.test.ts` (Tarefa 10, Passo 0) e, se regenerado pela regra da Tarefa 10, `plans/links/capacity.json`;
  - os testes listados na triagem da Tarefa 9.

  Nada em `frontend/` (R14).
- [ ] **Passo 3:** preencha o registro da E0 com os resultados das Tarefas 6 a 10.

### Checkpoint E4 (revisão final integrada)

- [ ] **Revisor**, sobre a funcionalidade inteira:
  - R1 a R18 contra o código e a 0087;
  - T-C1 a T-C10, T-L8, F1, F2, F7 e F8 (com T-C3) passando;
  - a triagem da Tarefa 9 sem nenhum caminho de produção corrigido no teste;
  - os snapshots de F7 conferidos: nenhuma varredura sem limite acrescentada pelo RLS e índice mantido (critério A4);
  - o registro da E0 completo;
  - os critérios de aceite 1 a 8 da Spec.

---

## Checklist de implantação local (Pedro)

Depois da E4 aprovada. Tudo a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`.

1. Rode as duas consultas informativas da Tarefa 0, Passo 4, se o banco local mudou desde então. Anote os resultados.
2. `npm run infra:up`.
3. `npm run backend:dev`. O `predev` aplica a 0087. No log, a API e o worker sobem sem `rls_boot_check_failed`.
4. **Conferência no banco (como dono):**

```powershell
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in ('user_invitations','user_invitation_companies','user_management_commands','user_management_events') order by 1"
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select tablename, count(*) from pg_policies where tablename in ('user_invitations','user_invitation_companies','user_management_commands','user_management_events') group by 1 order by 1"
docker compose exec postgres psql -U gestaonf -d gestaonf -c "select proname, prosecdef from pg_proc where proname = 'app_account_ids_required'"
```

   Esperado:
   - as 4 tabelas com `t`/`t`;
   - policies por tabela: `user_invitations` 5, `user_invitation_companies` 4, `user_management_commands` 3 e `user_management_events` 3;
   - `prosecdef` falso.
5. **Teste rápido na interface** (Spec, 7.1):
   - como titular, abrir a página de usuários da contratação;
   - convidar, editar o acesso, reenviar e cancelar um convite;
   - tentar um convite com 11 empresas, que deve mostrar "Um convite pode incluir no máximo 10 empresas, o limite atual por usuário.";
   - aceitar um convite com outro usuário, novo e existente, em outro navegador;
   - criar uma contratação nova;
   - no log do worker, o e-mail de convite enviado e a expiração rodando, sem `42501` nem `rls_*`, por 5 minutos.
6. Falhou com `rls_*`, `42501` ou `permission denied`: anote a tela e a ação e acione a sessão principal. Não ajuste o banco à mão.
7. **Docker completo (opcional, perfil `full`; Spec, 7.3):**
   - `pg_dump` do banco;
   - `docker compose --profile full up -d --build`: o serviço `migrate` aplica a 0087 antes de `api` e `worker`;
   - o mesmo teste rápido.

**Reversão local:**
- **Nível A, com o sistema no ar:**
  1. abra `docker compose exec postgres psql -U gestaonf -d gestaonf`;
  2. cole o SQL de reversão da seção de produção (abaixo);
  3. o código da 02 continua funcionando com as tabelas sem RLS, e a R11 continua valendo.
- **Nível B:** o nível A, mais a volta do código ao estado anterior a este Plan. Como não há commit, a forma de desfazer o working tree fica a critério do Pedro. Não há variável nova.

**Depois do teste local (sessão principal, com autorização do Pedro):** atualizar o status da Spec 02 na Spec mestra.

---

## Checklist de implantação em produção (Neon + Railway; Spec 02, seção 7.2)

**Só o Pedro executa, e só com autorização explícita dele para aquela vez.** Nenhum agente aplica nada no Neon nem no Railway.

**Pré-requisitos:**
- a 01 e a cobrança implantadas e estáveis em produção (0083 a 0086 aplicadas); a 02 vai num deploy separado;
- o checklist local sem falhas;
- o código commitado, **sem** push para a branch que o Railway implanta (ou com o deploy automático desligado) até o passo 6;
- no Railway, `DATABASE_POOL_MAX` do `worker` ausente (padrão 10) ou maior ou igual a 2: o despacho de convite usa uma segunda conexão com o claim aberto.

**Alvo:** Neon, projeto `twilight-wave-71434519`, branch `production`, região **us-east-1**, com host `ep-….us-east-1.aws.neon.tech` e banco `neondb`.

1. **Conferência, só leitura.**
   - No console do Neon, abra o projeto `twilight-wave-71434519` → branch `production` → Connection details, papel `neondb_owner`, conexão direta (sem `-pooler`). Anote o host, que precisa terminar em `.us-east-1.aws.neon.tech`. Se o projeto, a branch ou a região forem outros: pare.
   - No SQL Editor dessa branch:

```sql
select count(*) as migrations, max(created_at) as ultima from drizzle.__drizzle_migrations;
select relname, relrowsecurity, relforcerowsecurity from pg_class
  where relname in ('customers','services','service_municipal_tax_codes','companies','company_users','accounts','account_members','account_subscriptions',
    'user_invitations','user_invitation_companies','user_management_commands','user_management_events') order by 1;
select count(*) from email_messages where invitation_id is not null and company_id is null and send_status in ('QUEUED','RETRYING','SENDING');
select i.id, count(*) from user_invitations i join user_invitation_companies c on c.invitation_id = i.id where i.status = 'PENDING' group by i.id having count(*) > 10;
```

   - **N** é o número de entradas do `meta/_journal.json` do código a implantar antes da `0087_rls_invitations`. **`ultima`** é o `when` da entrada imediatamente anterior a ela. Com o código atual: N = **87** (0000 a 0086) e `ultima` = **1797128007965** (`0086_billing_checkout_requests`). Qualquer outro valor: pare.
   - RLS esperado: as 8 tabelas do piloto e da 01 com `true`/`true` e as 4 da 02 com `false`/`false`. Outro estado: pare.
   - As duas últimas consultas são informativas e não bloqueiam: a primeira deve dar 0, e a segunda lista os convites que a R13 preserva. Anote os resultados.
2. **Backup:** no console do Neon, abra Branches e crie um New branch:
   - pai: a branch de produção;
   - dados: "Current data";
   - nome: `antes-rls-02`.

   Anote a hora em UTC.
3. **Janela:** no Railway, pare `api` e `worker`. O código da 01, com a 0087 aplicada, falharia na expiração e no despacho de convites.
4. **Aplicação.** Numa janela nova do PowerShell, fechada no fim. Use a URL do `neondb_owner` com conexão direta, copiada do console no passo 1, ou o valor de `PROD_US_DATABASE_URL`, se ainda valer. Nunca use `PROD_DATABASE_URL`, que é da região anterior.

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

   - Esperado: só a 0087 aplicada. Sem `db:bootstrap`.
   - Se a trava pedir as URLs dos papéis, use as mesmas do checklist da 00, passo 5.
   - Qualquer recusa além da primeira, que é esperada: confira os valores. Não contorne.
5. **Conferência** (SQL Editor): as duas primeiras consultas do passo 1 e as três do passo 4 do checklist local. Esperado: `migrations` = N + 1 (88); as 12 tabelas com `true`/`true`; e o mesmo resultado do checklist local.
6. **Deploy** do código da 02 em `api` e `worker`. Não há variável nova.
7. **Verificação:**
   - o teste rápido do checklist local, no frontend de produção, sem o convite de 11 empresas com dados reais;
   - logs de `api` e `worker` sem `42501`, `rls_*` nem `rls_boot_check_failed` por 15 minutos;
   - com a cobrança ligada, convide para uma empresa operacional (plano ativo ou Liberado). Para empresa só leitura, a recusa `COMPANY_READ_ONLY` é o comportamento esperado.

**SQL de reversão da 0087** (Spec, seção 4; como dono; no Neon, pelo SQL Editor). A função fica, porque não tem efeito sem as policies.

```sql
BEGIN;
ALTER TABLE public.user_invitations NO FORCE ROW LEVEL SECURITY;          ALTER TABLE public.user_invitations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_invitation_companies NO FORCE ROW LEVEL SECURITY; ALTER TABLE public.user_invitation_companies DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_management_commands NO FORCE ROW LEVEL SECURITY;  ALTER TABLE public.user_management_commands DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_management_events NO FORCE ROW LEVEL SECURITY;    ALTER TABLE public.user_management_events DISABLE ROW LEVEL SECURITY;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public'
    AND tablename IN ('user_invitations','user_invitation_companies','user_management_commands','user_management_events') LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;
COMMIT;
```

**Reversão (Spec 02, 7.4):**
- **A:** o SQL acima, com o sistema no ar. O código da 02 funciona sem RLS nas 4 tabelas.
- **B:** A, mais o redeploy do deployment anterior no Railway (código da 01).
- **C:** restore instantâneo para a hora do passo 2, ou o branch `antes-rls-02`.

A 0087 continua no journal. Uma reversão definitiva vira uma migration nova numa Spec própria.

---

## Registro da conferência E0

*A sessão principal preenche ao fim da Tarefa 0 e completa nas Tarefas 2 a 10. Os itens marcados "Arquiteto" já vêm conferidos.*

| Item | Resultado | Evidência |
|---|---|---|
| Passo 1: última migration e número usado pela 02 | 13/12/2026, depois do merge da cobrança (`6b7cbe2` sobre `1d36483`): 0083 `rls_links`, 0084 `billing_plans`, 0085 `billing_effects_authorization`, 0086 `billing_checkout_requests` (`when` 1797128007965). A 02 usa a **0087** | `meta/_journal.json` (87 entradas) |
| Passo 2: nomes da 00 e da 01 diferentes do Plan, e o nome real usado | `capturingClient` não existe: usar `recordAppQueries(env.db)` + `createContext(env.db, UsersModule)` + `appDatabaseOf`, como `links-plans.test.ts` (com `compareUnbounded`); `vinculosProblems` é generalizada na Tarefa 3, mantendo `permissive === 'PERMISSIVE'` e sem sombrear `const app`; `MAX_CONTEXT_COMPANIES` = 1000; `adminContextDatabaseOf`/`withCallerContext` existem; `userLinks` só aceita o cliente raiz; referências de linha mudaram (em `6b7cbe2`: `event` 147 com o insert em 148, `expireDue` 604 com a varredura em 605). Resolvido: Tarefa 3 com PENDING_LIMIT 87 e 12 protegidas; Tarefa 10 no padrão de links-plans | `git grep` da Tarefa 0; Implementador |
| Passo 2: formato do erro de `app_company_ids()` na 0081, copiado na 0087 (Tarefa 2) | `RAISE EXCEPTION 'rls_company_context_missing' USING ERRCODE = '42501'`, mesmo formato do snippet | `0081_rls_foundation.sql:26` |
| Passo 3: número de testes da linha de base | 13/12/2026, em `6b7cbe2`: suíte inteira 117 arquivos passed e 9 skipped; **1614 passed, 58 skipped (1672), 0 falhas**; typecheck exit 0; `db:check` ok; journal local = repo (87, `when` idênticos); `backend:dev` 5 min (14:05-14:10) sem `42501`/`rls_*`, `/health` 200 (sem tráfego no worker) | `scratchpad/suite02.log`; Implementador |
| Passo 4: mensagens de convite sem `company_id` em fila (esperado 0) | 0 | `psql`, banco local |
| Passo 4: convites pendentes com mais de 10 empresas (preservados pela R13) | 0 linhas | `psql`, banco local |
| **Arquiteto:** Nero confere `ACCOUNT_OWNER` antes de executar ou ensaiar a ferramenta (risco da seção 11 da Spec resolvido) | conferido | `backend/src/assistant/actions/action.service.ts:91`: `assertPolicy` antes de `handler.execute` (`:101`). A Spec cita `assistant/tools/user-operations.ts`; o ponto real é este |
| **Arquiteto:** mensagem de convite sem `company_id` é impossível | conferido; caso removido do T-C7, passo 1 da R8 fica como defesa | `backend/database/src/schema.ts:94` (`email_messages_account_purpose_chk`) e `:95` (autor junto com empresa) |
| **Arquiteto:** pool `app` com pelo menos 2 conexões (ida extra da R8) | conferido | `backend/src/database/database.module.ts:14` e `:25` (`DATABASE_POOL_MAX`, padrão 10, aceita de 1 a 50; o checklist de produção confere se é pelo menos 2) |
| **Arquiteto:** nenhuma construção manual de `UsersService` | conferido | `git grep "new UsersService("` sem resultado em `src`, `tests` e `scripts` |
| **Arquiteto:** nenhum script nem trigger toca as 4 tabelas | conferido | só `accounts.service.ts`, `email-dispatch.service.ts` e `users.service.ts` em `src` e `scripts`; nenhum `CREATE TRIGGER` nelas nas migrations |
| Tarefa 3: diferenças de formatação entre `CONTRATACAO_POLICIES` e `pg_policies` | nenhuma (bateram na primeira rodada; mutação `<> ANY` derrubou 4 testes do F1). `when` da 0087 = 1797181975235. Adaptação de dados: T-C3 usa `token_hash` `'e'.repeat(64)` e e-mail próprio, porque o T-L4 da 01 já usa `'f'.repeat(64)` (unique) | Implementador, E1 |
| Tarefa 3: prova da R2 feita e desfeita | feita e desfeita na E1: sem o bloco DO, falharam o F1 e o T-L4 da 01 (parte de convite), que com a 0087 também depende da R2; o T-C3 não chegou a rodar; aceito pelo Revisor | Implementador e Revisor, E1 |
| Tarefa 6: caso "convite de outra contratação na linha" mantido ou removido (constraint) | mantido (nenhuma constraint impede trocar `invitation_id`); o Revisor provou que só o contexto da R4g barra. Adaptação: `revokedAt` junto com `REVOKED` (`user_invitations_revoked_chk`) | Implementador e Revisor, E2 |
| Tarefa 7: testes que já existiam e foram reduzidos para 10 empresas ou menos | nenhum (262 testes de usuários e convites passaram). Âncoras reais `:182` e `:246`. Adaptações do T-C9: `seedExemptPlan` nas empresas extras e e-mails `delivered+…@resend.dev` | Implementador, E3 |
| Tarefa 8: formato real do corpo da lista e da prévia; resultado do paralelo da T-C10 | o suposto pelo Plan (`items` com `{ id, type }`; prévia 200 só com empresas de B); paralelo 202 e 202, mesmo convite, uma linha | Implementador, E4 |
| Tarefa 8: caso do Nero com quem não é titular em `tests/nero-users.test.ts` | existe: `:425` (proposta e confirmação forjadas por não titular negadas) e `:580` (deixou de ser titular) | Implementador, E4 |
| Tarefa 9: contagem final da suíte e arquivos alterados na triagem | 1650 passed, 58 skipped (+36 = testes novos da 02); 1ª execução só com a falha prevista de `links-plans > capacity`; nenhum arquivo alterado na triagem; `tests/rls` 3× com 249 passed | Implementador, E4 |
| Tarefa 10: `kind` do contexto da prévia; snapshots gerados | `public` com `accountIds:[m.accountA]`; 4 snapshots em `plans/invitations/` com os 4 índices previstos e `addedByRls` vazio; `plans/links/capacity.json` regenerado: `Index Only Scan` → `Bitmap Heap/Index Scan` no mesmo `user_invitation_companies_company_idx`. Adaptação: `replayBody.email` `delivered+plano@resend.dev` | Implementador, E4 |

---

## Autorrevisão

**Cobertura da Spec 02:**

| Requisito | Tarefa |
|---|---|
| R1 (`app_account_ids_required`, E1) | 2; testado em 1 (T-C1) |
| R2 (policy do dono) | 2; T-C3 e prova em 3 |
| R3 (policies; ramo do titular) | 2; 1 (T-C1 e ramo); constantes em 3 |
| R4 (comandos e eventos só de inclusão) | 2; 1 (T-C2) |
| R5 (sem ciclo; sem `users`) | 2; 1 (T-C4) |
| R6 (M1) | 4 (T-C5) |
| R7 (M2) | 5 (T-C6) |
| R8 (M3) | 6 (T-C7) |
| R9 (origens de `accountIds`, T-L8) | 5 (comentário da R4e) e 6 (allowlist da R4g) |
| R10 (mínimo no código da 01) | 6, Passo 3; Checkpoints E2 e E4 |
| R11 a R13 (limite por convite) | 7 (T-C9) |
| R14 (sem frontend) | 7, Passo 6; 11, Passo 2 |
| R15 (catálogo `contratacao`, F1) | 3 |
| R16 (F2) | 5, Passo 5 |
| R17 (F7) | 10 |
| R18 (sem outra mudança de regra) | 7, Passo 5; 9 (triagem) |
| T-C8 e T-C10 | 8 |
| F8 com T-C3 | 3, Passos 4 e 5 |

**Critérios de aceite:**
- 1: Tarefa 3;
- 2: Tarefas 1 a 10;
- 3: Tarefa 9;
- 4: Tarefas 1, 5 e 6;
- 5: Tarefa 1 (T-C2);
- 6: Tarefas 5 e 6;
- 7: Tarefa 7;
- 8: Tarefas 6, 8 e 9;
- 9: os dois checklists.

**Conferências:**
- Nenhum passo de commit, `git stash`, `reset`, `restore` ou `checkout`.
- Nada roda no Neon sem a autorização do Pedro, e as variáveis `PROD_*` não são lidas.
- Nenhuma dependência nova.
- Cada teste nasce falhando antes do código. As exceções, declaradas, são as Tarefas 4 e 8, que só confirmam policy pronta.
- Os nomes usados (`runWithContext`, `SystemDatabaseService.db`, `emailStack`, `createContext` com `recordAppQueries`, `seedCompany` e `issueTokensAtCurrentVersion`) vêm do código lido ou do Plan 01. A Tarefa 0 confere os da 00 e da 01.

**Riscos remanescentes:**
- **Formato dos corpos HTTP (Tarefas 7, 8 e 10):** podem diferir do suposto. Só a leitura do corpo pode ser adaptada, e a adaptação vai para o registro.
- **Teste paralelo da T-C10:** o comportamento de hoje foi deduzido da trava de `accounts` em `commandInTx`, não medido. A Tarefa 8, Passo 2, manda medir antes de mudar qualquer expectativa.
- **Ida extra ao pool no despacho (R8):** com o pool `app` cheio, o claim espera. O pool tem `DATABASE_POOL_MAX` conexões (padrão 10; pelo menos 2 conferido no checklist), e o despacho processa uma mensagem por vez.
- **Janela de produção:** entre o passo 4 e o passo 6 do checklist de produção, o código da 01 com a 0087 falharia. Por isso `api` e `worker` ficam parados até o deploy.
