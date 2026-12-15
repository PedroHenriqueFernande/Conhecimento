# GestãoNF - RLS 04 - CRM - Plan

> **Para agentes:** use `superpowers:subagent-driven-development` (ou `executing-plans`). Siga as tarefas em ordem e marque os passos `- [ ]`. As regras do projeto prevalecem sobre a skill, inclusive quanto a commits.

**Objetivo:** corrigir antes do RLS o slug, os lembretes e o logo (E1, com a migration aditiva, implantável sozinha) e proteger as 20 tabelas do CRM com a migration de RLS (E2), com prova de plano e testes negativos (E3).

**Arquitetura:**
- função DEFINER só de slugs;
- varreduras de lembretes e do logo no pool `system`;
- lease único por arquivo de logo (padrão da 03);
- 16 tabelas com policy por empresa e 4 tabelas de log só com leitura e inclusão;
- contexto `public` vigiado por regra de código e por teste de tabelas permitidas.

**Stack:** NestJS 12 com Fastify, Drizzle 0.45.3, postgres.js 3.4.9, PG 17 local e 18 no Neon, Vitest 5.

**Documentos:**
- [[GestãoNF - RLS 04 - CRM - Spec]]
- [[GestãoNF - RLS - Spec Mestra]]
- [[GestãoNF - RLS 03 - Vendas e financeiro - Plan]] (a API de teste que este Plan reutiliza)

## Regras de execução
- **Pré-condição:** o Plan 03 commitado (`a3c655e`) e em produção desde 14/12 (90 migrations, `jit=off`). Docker de pé (`docker compose ps postgres`; se estiver parado, `npm run infra:up`).
- **Sem commit, stash, reset, restore nem checkout.** Para desfazer um arquivo novo, apague-o; para desfazer uma edição, edite de volta. Os commits da fase A e da fase B são do Pedro.
- **Não edite arquivos da 03** fora do que este Plan manda (catálogo, kit, F2, `rls-plans.test.ts` e o import de `cloneRows` em `sales-finance-seed.ts`).
- **Comandos** no PowerShell, a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`:
  - um arquivo: `npm run test -w @gestaonf/api -- tests/rls/<arquivo>.test.ts`
  - suíte: `npm run backend:test`
  - `npm run backend:typecheck`
  - `npm run db:check`
- **Ambiente `PROD_*`** (`PROD_US_DATABASE_URL`, `PROD_DATABASE_URL`, `PROD_DATABASE_URL_POOLED`): não ler, não copiar, não imprimir. Nunca definir `GESTAONF_CONFIRM_REMOTE_DB` fora do checklist de produção conduzido pelo Pedro. Nada no Neon sem autorização do Pedro.
- **Ordem segura:**
  - E1 inteira e aprovada antes da migration de RLS. Sem a E1, o RLS quebra os lembretes e a limpeza do logo, e muda a sugestão de slug em silêncio;
  - em produção, a migration aditiva vai **antes** do push da E1, porque o código novo usa a função e as colunas.
- **Números das migrations:** os dois próximos livres depois da 0089 `planner_jit_off` (confirmados na Tarefa 0 em 14/12: 0090 e 0091). Neste Plan aparecem como **M1** (aditiva) e **M2** (RLS).
- **Simulação de RLS** (helper `simulateCompanyRls`) só em banco temporário de teste, criado por `createTestDatabase`. Nunca no banco local de desenvolvimento.
- **Sem dependência nova.**
- **Divergência com a Tarefa 0:** se mudou só o nome, use o real e registre. Se mudou a semântica, pare e acione o Arquiteto.

## Estrutura de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/database/drizzle/<M1>_crm_rls_prep.sql` | criar (E1) | Colunas de lease do logo e função `app_form_slugs_taken` |
| `backend/database/drizzle/<M2>_rls_crm.sql` | criar (E2) | RLS nas 20 tabelas e `crm_forms_owner_definer` |
| `backend/database/src/schema.ts` | modificar | `lease_token`/`lease_until` em `companyLogoFiles` |
| `backend/src/crm/forms.service.ts` | modificar | `freeSlug` pela função |
| `backend/src/crm/form-submission.service.ts` | modificar (E1, Tarefa 6b) | Slug do envio pela função da R2b |
| `backend/src/crm/meeting-reminder-candidates.ts` | criar | Varredura dos lembretes no `system` |
| `backend/src/crm/meeting-reminder.service.ts`, `crm.module.ts` | modificar | `dispatchDue` usa a varredura |
| `backend/src/companies/company-logo-cleanup.ts` | criar | Limpeza do logo no `system` |
| `backend/src/companies/company-logo.service.ts`, `companies.module.ts` | modificar | `complete()` com lease; sai `cleanup` |
| `backend/src/jobs/company-logo-cleanup-worker.service.ts` | modificar | Chama o serviço novo |
| `backend/tests/rls/simulated-rls.ts` | criar | RLS simulado em banco temporário |
| `backend/tests/rls/crm-entrypoints.test.ts` | criar | T-R1 a T-R7 (E1 começa por T-R2 e T-R3) |
| `backend/tests/rls/company-logo-system.test.ts` | criar | T-R8 e T-R9 |
| `backend/tests/rls/crm-prep-migration.test.ts` | criar | Objetos da M1 |
| `backend/tests/rls/crm-seed.ts`, `crm-policies.test.ts`, `crm-plans.test.ts` e `plans/crm/` | criar (E2 e E3) | Seed, kit, T-R10 e F7 |
| `backend/tests/rls/volume-kit.ts` | criar (E2) | `cloneRows` do volume do F7 (03, 04 e 05) |
| `backend/tests/rls/sales-finance-seed.ts` | modificar (E2) | Importa `cloneRows` do kit |
| `backend/tests/rls/catalog.ts`, `catalog-check.ts`, `rls-catalog.test.ts`, `source-rules.test.ts`, `rls-plans.test.ts`, `links-entrypoints.test.ts` | modificar | Catálogo, F1, F2, R11 e R25 do logo |

---

## Etapa 0: Conferência

### Tarefa 0: conferir o estado depois da 03 (sem editar)
- [ ] 1. Com o coordenador: o Plan 03 tem revisão final ✅? Se não tiver, pare.
- [ ] 2. `git log -3 --format='%h %s'` e `git status --short`: anote o estado. Os arquivos da 03 podem estar sem commit; os da 04 não podem existir.
- [ ] 3. Journal:
  - `(Get-Content backend/database/drizzle/meta/_journal.json | ConvertFrom-Json).entries.Count`: espere **90**;
  - a última entrada é `0089_planner_jit_off`, com `when` 1797262741675 (**W89**);
  - não existe arquivo 0090.
  - Anote **N_A = 90** e **ultima_A = W89**.
- [ ] 4. API da 03 nos testes:
  - `catalog.ts`: `RlsMode` com `'movimento'` e `PENDING_LIMIT = 73`;
  - `catalog-check.ts`: `MOVIMENTO_POLICIES` com as 3 tabelas da 03, `appPolicy` e `system`;
  - `policy-kit.ts`: `protectedCompanyTables(spec?)`;
  - `rls-catalog.test.ts`: 26 protegidas;
  - `rls-plans.test.ts`: `REFERENCE` só com `crm-overview-opportunities`, e `plans/reference/` só com `crm-overview-opportunities.json`;
  - `source-rules.test.ts`: `SYSTEM_ALLOWLIST` com `src/files/file-cleanup.ts`.

  Anote qualquer divergência de nome.
- [ ] 5. Âncoras do CRM e do logo:
  - `forms.service.ts:37-48` (`freeSlug` com `like(crmForms.slug, ...)`);
  - `meeting-reminder.service.ts:37-38` (candidatos sem contexto) e `:42` (job por item);
  - `company-logo.service.ts`: `complete` em `:71-108` (R2 em transação), `setLogo` em `:116-146` (exige `READY` em `:134`), `cleanup` em `:196-235` e `unavailable(event, ids, error): never` em `:240`;
  - `status` de `company_logo_files` é `varchar(16)` (`schema.ts:444`);
  - `requireMembershipPermission(db: AccountDb, ...)` em `permission-resolver.ts:153`: confira que `AccountDb` aceita `DatabaseService['db']`.
- [ ] 6. Módulos:
  - `src/jobs/worker.module.ts:35` importa `CrmModule` e `CompaniesModule`;
  - `companies.module.ts:12` provê `CompanyLogoService`;
  - `SystemDatabaseService` é global;
  - em `crm-test-env.ts`, `createContext` e `createHttpApp` registram `SystemDatabaseService` (para `crm.get(...)` com o serviço novo). Se não registrarem, anote como os testes da 02 injetam `InvitationExpiryCandidates`.
- [ ] 7. Quem constrói os serviços à mão:
  - `Select-String -Path backend/tests -Recurse -Pattern 'new MeetingReminderService|new CompanyLogoService|dispatchDue|\.cleanup\('`;
  - esperado: `links-entrypoints.test.ts:92` e `:108`, e `billing-enforcement-nero-workers.test.ts:341`.
- [ ] 8. Fontes de preparação para os testes:
  - `public-forms-http.test.ts:29-45` (app público com `registerPublicRequestHandling`) e o helper `attachLogo` (por volta de `:175-188`);
  - `crm-meetings-intx.test.ts:50` (`createMeetingSchema` com `reminderMinutes`);
  - `crm-status-automation.test.ts` (confirmação e cancelamento de venda com efeito no CRM);
  - `crm-proposals-intx.test.ts` (criação e envio de proposta);
  - `links-entrypoints.test.ts:100-104` (colunas obrigatórias de `company_logo_files`).
- [ ] 9. Owner das tabelas no banco de teste: `0083_rls_links.sql:70-78` (laço com `pg_get_userbyid(c.relowner)`).
- [ ] 10. Índices que começam por `company_id` nas 20 tabelas, no banco local, com a mesma consulta do item 9 da Tarefa 0 do Plan 03, trocando a lista de tabelas pela lista do §1.1 da Spec 04. Registre as tabelas sem esse índice. Não crie índices.
- [ ] 11. Leitores das 20 tabelas fora do módulo `crm`:
  - `Select-String -Path backend/src -Recurse -Pattern 'crmContacts|crmPipelines|crmPipelineStages|crmForms|crmLeadEntries|crmOpportunities|crmSettings|crmMeetings|crmMeetingParticipants|crmMeetingReminders|crmMeetingReminderOccurrences|crmMeetingEvents|crmProposalCounters|crmProposals|crmProposalItems|crmProposalEvents|crmProposalCommands|crmActivities|userNotifications|companyLogoFiles' -List | Where-Object Path -notmatch '\\crm\\'`;
  - esperado: `assistant/tools/crm-read-tools.ts`, `meeting-operations.ts`, `proposal-operations.ts`, `proposal-read-tools.ts`, `sale-draft-operations.ts` e `companies/company-logo.service.ts`.
  - Leitor novo sem contexto: pare.
- [ ] 12. `kind: 'public'`: `Select-String -Path backend/src -Recurse -Pattern "kind: 'public'"` deve achar só `crm/form-submission.service.ts` e `users/users.service.ts`.
- [ ] 13. Preencha o "Registro da conferência E0" (parte 2).

---

## Etapa 1: Correções antes do RLS (implantável sozinha, com a M1 aditiva)

### Tarefa 1: helper de RLS simulado (somente teste)

**Arquivo:** criar `backend/tests/rls/simulated-rls.ts`.

- [ ] 1. Crie:

```ts
// backend/tests/rls/simulated-rls.ts
import type { Sql } from 'postgres';

const EXPR = 'company_id = any ((select public.app_company_ids())::uuid[])';

/**
 * Só em banco temporário (createTestDatabase): liga o RLS de uma tabela com a policy por empresa da 0082, para provar na E1 o
 * caminho que a migration de RLS da Spec 04 vai exigir. Idempotente: depois da migration de RLS, a tabela já protegida é ignorada.
 */
export async function simulateCompanyRls(admin: Sql, table: string, options: { ownerDefiner?: boolean } = {}) {
  const [state] = await admin<{ rls: boolean; owner: string }[]>`
    select c.relrowsecurity as rls, pg_get_userbyid(c.relowner) as owner from pg_class c where c.oid = ${`public.${table}`}::regclass`;
  if (state.rls) return;
  await admin.unsafe(`alter table public."${table}" enable row level security`);
  await admin.unsafe(`alter table public."${table}" force row level security`);
  await admin.unsafe(`create policy "${table}_app" on public."${table}" for all to gestaonf_app using (${EXPR}) with check (${EXPR})`);
  await admin.unsafe(`create policy "${table}_system" on public."${table}" for all to gestaonf_system using (true) with check (true)`);
  if (options.ownerDefiner) await admin.unsafe(`create policy "${table}_owner_definer" on public."${table}" for select to "${state.owner}" using (true)`);
}
```

- [ ] 2. `npm run backend:typecheck`.

### Tarefa 2: migration aditiva M1 (R2 sem a policy, R6)

**Arquivos:** modificar `backend/database/src/schema.ts`; criar `<M1>_crm_rls_prep.sql` e `backend/tests/rls/crm-prep-migration.test.ts`.

- [ ] 1. Teste primeiro:

```ts
// backend/tests/rls/crm-prep-migration.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextualClient, runWithContext } from '../../src/database/tenant-context.js';
import { createTestDatabase, roleClientsOf, seedCompany } from '../helpers/crm-test-env.js';
import { companyContext } from './context-kit.js';
import { expectPgError } from './pg-error.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let a: Awaited<ReturnType<typeof seedCompany>>, b: typeof a;
beforeAll(async () => {
  env = await createTestDatabase('rls_crm_prep'); await env.migrate();
  a = await seedCompany(env.db, 'A'); b = await seedCompany(env.db, 'B');
}, 60_000);
afterAll(async () => { await env?.drop(); });

describe('Spec 04, R2 e R6: migration aditiva', () => {
  it('app_form_slugs_taken devolve slugs de todas as empresas, com o prefixo escapado e só para gestaonf_app', async () => {
    // Formulários mínimos pelo admin: copie as colunas obrigatórias de um insert de crm_forms existente (Tarefa 0, item 8) ou crie pelo FormsService.
    await insertForm(env, a.companyId, a.ownerId, 'contato-a');
    await insertForm(env, b.companyId, b.ownerId, 'contato-b');
    await insertForm(env, b.companyId, b.ownerId, 'outro');
    const app = contextualClient(roleClientsOf(env.db).appClient);
    const slugs = await runWithContext(companyContext(a.companyId, a.ownerId), () => app`select * from public.app_form_slugs_taken('contato')`);
    expect(slugs.map((row) => row.app_form_slugs_taken).sort()).toEqual(['contato-a', 'contato-b']);
    expect(await runWithContext(companyContext(a.companyId), () => app`select * from public.app_form_slugs_taken('%')`)).toEqual([]);
    const [grant] = await env.client`select has_function_privilege('public', 'public.app_form_slugs_taken(text)', 'execute') as pub,
      has_function_privilege('gestaonf_app', 'public.app_form_slugs_taken(text)', 'execute') as app`;
    expect(grant).toEqual({ pub: false, app: true });
  });
  it('sem contexto, a função falha como app_resolve_public_form', async () => {
    await expectPgError(roleClientsOf(env.db).appClient`select * from public.app_form_slugs_taken('x')`, '42501');
  });
  it('company_logo_files ganha lease_token e lease_until anuláveis', async () => {
    const cols = await env.client`select column_name, is_nullable, data_type from information_schema.columns
      where table_name = 'company_logo_files' and column_name in ('lease_token', 'lease_until') order by 1`;
    expect(cols).toEqual([
      { column_name: 'lease_token', is_nullable: 'YES', data_type: 'uuid' },
      { column_name: 'lease_until', is_nullable: 'YES', data_type: 'timestamp with time zone' },
    ]);
  });
});
```

  - `insertForm(env, companyId, userId, slug)` fica local no teste. Se o insert direto exigir colunas demais, crie os formulários com `withCallerContext(app.get(FormsService)).create(...)`, como em `public-forms-http.test.ts:42`, e registre.
  - Confira em `pg-error.ts` e no comportamento de `app_context_kind()` qual código sai sem contexto (esperado `42501`, com a mensagem `rls_context_missing`), e ajuste o terceiro argumento de `expectPgError`.
- [ ] 2. Rode: **falha** (função e colunas não existem).
- [ ] 3. Em `schema.ts`, em `companyLogoFiles` (`:424`), depois de `objectDeletedAt`:

```ts
  /** Spec RLS 04, R6: lease de operação no arquivo (envio e limpeza), como put_lease_* de stored_files. */
  leaseToken: uuid('lease_token'),
  leaseUntil: timestamp('lease_until', { withTimezone: true }),
```

- [ ] 4. `npm run db:generate -w backend/database -- --name=crm_rls_prep`. O arquivo gerado tem só o `ALTER TABLE ... ADD COLUMN` (x2) e atualiza o snapshot. Confira o número (M1) e o `when` (> W89).
- [ ] 5. **Acrescente ao fim** do arquivo gerado (cada comando separado por `--> statement-breakpoint`):

```sql
--> statement-breakpoint
-- Spec RLS 04, R2: slugs ocupados de todas as empresas (o slug é público: é a URL). Só os textos; sem empresa nem ID.
-- A policy crm_forms_owner_definer entra com o FORCE, na migration de RLS da 04 (o F1 reprova policy em tabela pendente).
CREATE FUNCTION public.app_form_slugs_taken(p_prefix text)
RETURNS SETOF text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN QUERY SELECT f.slug::text FROM public.crm_forms f
    WHERE f.slug LIKE replace(replace(replace(p_prefix, '\', '\\'), '%', '\%'), '_', '\_') || '%';
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_form_slugs_taken(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_form_slugs_taken(text) TO gestaonf_app;
```

  Confira na 0083 (`:47-53` e `:65-68`) que `app_resolve_public_form` usa o mesmo `PERFORM public.app_context_kind()`. Se a forma for outra, copie a real e registre.
- [ ] 6. `npm run db:migrate`, `npm run db:check` e o teste do passo 1: verde. `migrations-owner.test.ts` e `rls-catalog.test.ts`: verdes (a função é do dono e nenhuma tabela ganhou policy).

### Tarefa 3: slug pela função (R1, T-R2)

**Arquivos:** criar `backend/tests/rls/crm-entrypoints.test.ts`; modificar `backend/src/crm/forms.service.ts`.

- [ ] 1. Teste primeiro. Use o app do CRM (`createHttpApp(env.db, CrmModule)`) e `withCallerContext(app.get(FormsService))`, como em `public-forms-http.test.ts`:

```ts
describe('T-R2 (Spec 04, R1): slug global sob RLS', () => {
  it('a conferência em A vê o slug de B e sugere um livre; criar com ele dá SLUG_TAKEN', async () => {
    await forms.create({ userId: b.ownerId, companyId: b.companyId }, createFormSchema.parse({ name: 'B', slug: 'contato-x', fields: fixed }), randomUUID());
    await simulateCompanyRls(env.client, 'crm_forms', { ownerDefiner: true });
    const ctxA = { userId: a.ownerId, companyId: a.companyId };
    expect(await forms.suggestSlug(ctxA, 'contato-x')).toEqual({ slug: 'contato-x', available: false, suggestion: 'contato-x-2', reason: 'TAKEN' });
    await expect(forms.create(ctxA, createFormSchema.parse({ name: 'A', slug: 'contato-x', fields: fixed }), randomUUID()))
      .rejects.toMatchObject({ response: { code: 'SLUG_TAKEN', suggestion: 'contato-x-2' } });
  });
});
```

  - `fixed` é copiado de `public-forms-http.test.ts:21`.
  - Se `createFormSchema` não aceitar `slug`, use o campo real (Tarefa 0, item 8) e registre.
- [ ] 2. Rode: **falha** (`available: true`). Copie a saída para o Registro.
- [ ] 3. Em `forms.service.ts`, troque a consulta de `freeSlug` (`:37-48`):

```ts
    // Spec RLS 04, R1: slugs de todas as empresas pela função DEFINER (unicidade global; o RLS de crm_forms esconderia os outros).
    const rows = await db.execute<{ slug: string }>(sql`select app_form_slugs_taken as slug from public.app_form_slugs_taken(${prefix})`);
    const taken = new Set(rows.map(({ slug }) => slug));
```

  Ajuste os imports: entra `sql`; sai `like`, se ficar sem uso.
- [ ] 4. Rode o T-R2: verde. Rode também `crm-forms.test.ts`, `crm-forms-routes.test.ts` e `public-forms-http.test.ts`: verdes.

### Tarefa 4: lembretes no `system` (R3, T-R3)

**Arquivos:** criar `backend/src/crm/meeting-reminder-candidates.ts`; modificar `meeting-reminder.service.ts`, `crm.module.ts` e `tests/rls/source-rules.test.ts`; acrescentar o T-R3 em `crm-entrypoints.test.ts`.

- [ ] 1. Teste primeiro. Crie reuniões com `reminderMinutes: [30]` em A e em B, pelo `MeetingsService` em contexto, copiando a preparação de `crm-meetings-intx.test.ts:40-90`. Depois:

```ts
describe('T-R3 (Spec 04, R3): lembretes sob RLS', () => {
  it('a varredura acha A e B no system; cada notificação nasce na sua empresa', async () => {
    for (const table of ['crm_meetings', 'crm_meeting_reminder_rules', 'crm_meeting_reminder_occurrences', 'user_notifications']) {
      await simulateCompanyRls(env.client, table);
    }
    const stats = await app.get(MeetingReminderService).dispatchDue(new Date('2030-01-15T12:31:00.000Z'));
    expect(stats).toMatchObject({ delivered: 2 });
    const rows = await env.db.select({ companyId: s.userNotifications.companyId, recipient: s.userNotifications.recipientUserId }).from(s.userNotifications);
    expect(rows.map((r) => r.companyId).sort()).toEqual([a.companyId, b.companyId].sort());
  });
});
```

  - Os horários vêm da preparação copiada: reuniões às 13:00Z de 15/01/2030, com lembrete às 12:30Z.
  - Acrescente uma ocorrência já `CANCELED` em A, que tem de continuar `CANCELED`.
- [ ] 2. Rode: **falha** (`rls_context_missing` na seleção dos candidatos). Registre.
- [ ] 3. Crie:

```ts
// backend/src/crm/meeting-reminder-candidates.ts
import { Inject, Injectable } from '@nestjs/common';
import { crmMeetingReminderOccurrences as occurrences } from '@gestaonf/database/schema';
import { and, asc, eq, lte } from 'drizzle-orm';
import { SystemDatabaseService } from '../database/system-database.service.js';

/**
 * R3 (Spec RLS 04): a varredura de lembretes vencidos atravessa empresas, por isso roda no pool system (F2).
 * Devolve só as chaves. O processamento fica no app, uma ocorrência por vez, no contexto de job da empresa (R25 da 01).
 */
@Injectable()
export class MeetingReminderCandidates {
  constructor(@Inject(SystemDatabaseService) private readonly system: SystemDatabaseService) {}

  dueOccurrences(now: Date, limit = 100) {
    return this.system.db.select({ id: occurrences.id, meetingId: occurrences.meetingId, companyId: occurrences.companyId })
      .from(occurrences).where(and(eq(occurrences.status, 'PENDING'), lte(occurrences.remindAt, now)))
      .orderBy(asc(occurrences.remindAt), asc(occurrences.id)).limit(limit);
  }
}
```

- [ ] 4. `MeetingReminderService`:
  - acrescente ao construtor, **no fim**, `@Inject(MeetingReminderCandidates) private readonly candidates: MeetingReminderCandidates`;
  - em `dispatchDue`, troque a consulta de `:37-38` por `const candidates = await this.candidates.dueOccurrences(now, limit);`;
  - o resto não muda.
- [ ] 5. `crm.module.ts`: acrescente `MeetingReminderCandidates` em `providers`.
- [ ] 6. `source-rules.test.ts`, `SYSTEM_ALLOWLIST`: `'src/crm/meeting-reminder-candidates.ts', // varredura de lembretes (Spec RLS 04, R3)`.
- [ ] 7. Rode o T-R3, `source-rules.test.ts`, `links-entrypoints.test.ts` (o teste da R25 dos lembretes, em `:80-95`, continua valendo, porque o processamento ainda é job por item) e `billing-enforcement-nero-workers.test.ts`: verdes. Se um teste construir o serviço à mão (Tarefa 0, item 7), passe `new MeetingReminderCandidates(new SystemDatabaseService(roleClientsOf(env.db).systemClient))`.

### Tarefa 5: limpeza do logo no `system` (R4, T-R8)

**Arquivos:** criar `backend/src/companies/company-logo-cleanup.ts` e `backend/tests/rls/company-logo-system.test.ts`; modificar `company-logo.service.ts`, `companies.module.ts`, `jobs/company-logo-cleanup-worker.service.ts`, `source-rules.test.ts` e `links-entrypoints.test.ts`.

- [ ] 1. Teste primeiro, no padrão de `file-cleanup-system.test.ts` da 03:
  - `createTestDatabase('rls_logo_sys')` e `seedCompany` para A e B;
  - helper `logo(company, patch)` que insere em `company_logo_files` pelo admin, com as colunas de `links-entrypoints.test.ts:100-104`;
  - R2 falso com `remove`, que confere `currentContext()` indefinido, roda a sonda `select id from company_logo_files where $1 in (staging_key, object_key, thumb_object_key) for update nowait` pelo admin e registra a chave;
  - serviço: `new CompanyLogoCleanupService(new SystemDatabaseService(roleClientsOf(env.db).systemClient), r2 as unknown as R2StorageService)`.

  Casos:
  - (a) `DELETING` em A, `READY` vencido em B, `PENDING` vencido em A e `REJECTED` em B:
    - estados `DELETED`, `EXPIRED`, `EXPIRED` e `REJECTED`;
    - `objectDeletedAt` preenchido;
    - staging, objeto e miniatura removidos uma vez cada;
    - `leaseToken` nulo.
  - (b) Logo em uso: `ACTIVE` com `companies.logo_id` apontando para ele e staging vencido não limpo. Só o staging é removido; `objectDeletedAt` continua nulo e o estado continua `ACTIVE`.
  - (c) Concorrência: 5 `DELETING` e `Promise.all([run(), run()])`. A soma de `cleaned` é 5, cada chave é removida uma vez.
  - (d) Lease ativo (`leaseUntil` futuro) não é tocado.
  - (e) O primeiro `remove` falha: `{ failed: 1 }`, `leaseToken` nulo, e o `run()` seguinte conclui.
  - (f) `enabled: false` → `{ cleaned: 0, failed: 0 }`.
- [ ] 2. Rode: **falha** (o módulo não existe).
- [ ] 3. Em `company-logo.service.ts`:
  - exporte as constantes do lease:

```ts
import { CLEANUP_GRACE_MS, R2_PUT_TIMEOUT_MS } from '../files/files.config.js';
/** Spec RLS 04, R5 e R6: um ator por arquivo (envio ou limpeza). Cobre leitura, normalização e duas gravações no R2. */
export const LOGO_LEASE_MS = 3 * R2_PUT_TIMEOUT_MS + CLEANUP_GRACE_MS;
export const logoLeaseFree = or(isNull(companyLogoFiles.leaseUntil), lte(companyLogoFiles.leaseUntil, sql`clock_timestamp()`))!;
```

  - apague o método `cleanup` (`:196-235`) e os imports que ficarem sem uso.
- [ ] 4. Crie:

```ts
// backend/src/companies/company-logo-cleanup.ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import { companies, companyLogoFiles as f } from '@gestaonf/database/schema';
import { and, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { SystemDatabaseService } from '../database/system-database.service.js';
import { R2StorageService } from '../files/r2-storage.service.js';
import { LOGO_LEASE_MS, logoLeaseFree } from './company-logo.service.js';

type LogoFile = typeof f.$inferSelect;
const STAGING_GRACE_MS = 60_000;

/**
 * Spec RLS 04, R4: a limpeza do logo atravessa empresas, por isso roda no pool system (F2). Reivindica cada arquivo num UPDATE
 * atômico (estado de intenção + lease), chama o R2 fora de transação e só finaliza com o mesmo lease (padrão da Spec 03).
 * O objeto do logo em uso (companies.logo_id) nunca é removido; o staging vencido dele, sim (como antes).
 */
@Injectable()
export class CompanyLogoCleanupService {
  private readonly logger = new Logger(CompanyLogoCleanupService.name);
  constructor(@Inject(SystemDatabaseService) private readonly system: SystemDatabaseService, @Inject(R2StorageService) private readonly storage: R2StorageService) {}

  /** Mesmo critério de company-logo.service.ts:198-205 (antes da Spec 04), com o lease livre. Sem Date em sql cru (postgres.js; desvio T3 da 03). */
  private due(now: Date) {
    return and(logoLeaseFree, or(
      and(isNull(f.stagingCleanedAt), lt(f.uploadExpiresAt, new Date(now.getTime() - STAGING_GRACE_MS))),
      and(isNull(f.objectDeletedAt), or(
        inArray(f.status, ['REJECTED', 'EXPIRED', 'DELETING']),
        and(eq(f.status, 'PENDING'), lt(f.uploadExpiresAt, now)),
        and(eq(f.status, 'READY'), lt(f.unattachedExpiresAt, now)),
      )),
    ))!;
  }

  async run(limit = 30) {
    if (!this.storage.enabled) return { cleaned: 0, failed: 0 };
    const candidates = await this.system.db.select({ id: f.id }).from(f).where(this.due(new Date())).orderBy(f.updatedAt).limit(limit);
    let cleaned = 0, failed = 0;
    for (const { id } of candidates) {
      const token = randomUUID();
      try {
        const row = await this.claim(id, token, new Date());
        if (!row) continue;
        const outcome = await this.clean(row, token);
        if (outcome === 'cleaned') cleaned++;
        if (outcome === 'lost') failed++;
      } catch (error) {
        failed++;
        this.logger.warn({ event: 'company_logo_cleanup_failed', fileId: id, errorType: error instanceof Error ? error.name : 'Unknown' });
        await this.release(id, token).catch(() => undefined);
      }
    }
    return { cleaned, failed };
  }

  /** Estado de intenção: PENDING e READY vencidos viram EXPIRED já aqui (o setLogo só ativa READY). ACTIVE não muda. */
  private async claim(id: string, token: string, now: Date): Promise<LogoFile | undefined> {
    const [row] = await this.system.db.update(f).set({
      status: sql`CASE WHEN (${f.status} = 'PENDING' AND ${f.uploadExpiresAt} <= ${now.toISOString()}::timestamptz)
        OR (${f.status} = 'READY' AND ${f.unattachedExpiresAt} <= ${now.toISOString()}::timestamptz) THEN 'EXPIRED' ELSE ${f.status} END`,
      leaseToken: token, leaseUntil: sql`clock_timestamp() + ${LOGO_LEASE_MS} * interval '1 millisecond'`, updatedAt: now,
    }).where(and(eq(f.id, id), this.due(now))).returning();
    return row;
  }

  private async clean(row: LogoFile, token: string): Promise<'cleaned' | 'skipped' | 'lost'> {
    const now = row.updatedAt;
    const [referenced] = await this.system.db.select({ id: companies.id }).from(companies)
      .where(and(eq(companies.id, row.companyId), eq(companies.logoId, row.id))).limit(1);
    const removeStaging = !row.stagingCleanedAt && row.uploadExpiresAt.getTime() + STAGING_GRACE_MS < now.getTime();
    const removeObject = !referenced && !row.objectDeletedAt && ['REJECTED', 'EXPIRED', 'DELETING'].includes(row.status);
    if (!removeStaging && !removeObject) { await this.release(row.id, token); return 'skipped'; }
    if (removeStaging) await this.storage.remove(row.bucket, row.stagingKey);
    if (removeObject) {
      await this.storage.remove(row.bucket, row.thumbObjectKey);
      await this.storage.remove(row.bucket, row.objectKey);
    }
    const done = new Date();
    const [finished] = await this.system.db.update(f).set({
      ...(removeStaging ? { stagingCleanedAt: done } : {}),
      ...(removeObject ? { objectDeletedAt: done } : {}),
      ...(removeObject && row.status === 'DELETING' ? { status: 'DELETED' } : {}),
      leaseToken: null, leaseUntil: null, updatedAt: done,
    }).where(and(eq(f.id, row.id), eq(f.leaseToken, token))).returning({ id: f.id });
    return finished ? 'cleaned' : 'lost';
  }

  private release(id: string, token: string) {
    return this.system.db.update(f).set({ leaseToken: null, leaseUntil: null }).where(and(eq(f.id, id), eq(f.leaseToken, token)));
  }
}
```

  O `status` é `varchar`, então o CASE com literal não precisa de cast. Se o `typecheck` reclamar do `sql` em `status`, use `sql<string>`.
Comparação de datas só por operador do drizzle ou por `${date.toISOString()}::timestamptz`, nunca por `${date}` cru.
- [ ] 5. `companies.module.ts`: acrescente `CompanyLogoCleanupService` em `providers` e em `exports`.
- [ ] 6. `company-logo-cleanup-worker.service.ts`: injete `@Inject(CompanyLogoCleanupService) private readonly cleanup: CompanyLogoCleanupService` no lugar de `CompanyLogoService` e chame `this.cleanup.run()`. Logs iguais.
- [ ] 7. `source-rules.test.ts`, `SYSTEM_ALLOWLIST`: `'src/companies/company-logo-cleanup.ts', // varredura do logo (Spec RLS 04, R4)`.
- [ ] 8. `links-entrypoints.test.ts:97-115` (R25: limpeza de logo):
  - troque a construção por `new CompanyLogoCleanupService(new SystemDatabaseService(roleClientsOf(env.db).systemClient), storage as unknown as R2StorageService).run()`;
  - troque a expectativa de contexto por `expect(context).toBeUndefined()`;
  - troque o comentário para: "Spec 04, R4: a limpeza do logo saiu da R25 por item e roda no system, com o R2 fora de transação".
- [ ] 9. Rode `company-logo-system.test.ts` (casos a até f), `links-entrypoints.test.ts` e `source-rules.test.ts`: verdes. `npm run backend:typecheck`.

### Tarefa 6: `complete()` do logo com lease (R5, T-R9) e regra do contexto público (R11)

**Arquivos:** modificar `company-logo.service.ts`, `company-logo-system.test.ts` e `source-rules.test.ts`.

- [ ] 1. Teste primeiro, no mesmo arquivo, `describe('T-R9')`:
  - `new CompanyLogoService(appDatabaseOf(env.db), r2)`, chamado com `asCompany(a.companyId, a.ownerId, ...)`;
  - linha `PENDING` pelo admin, com `uploadExpiresAt` futuro e `createdByUserId = a.ownerId`;
  - imagem PNG válida gerada com `sharp` (como em `public-forms-http.test.ts:7`);
  - R2 falso com `requireClient`, `head`, `read` e `put`, cada um com a sonda `for update nowait`.

  Casos:
  - (a) conclusão: `READY`, dois `put` (logo e miniatura), sonda sem erro;
  - (b) duas conclusões simultâneas: mesmo id `READY` e dois `put` ao todo;
  - (c) `read` devolve bytes inválidos: 400, `REJECTED` e `leaseToken` nulo;
  - (d) `head` lança `ObjectNotUploaded`: 409, a linha continua `PENDING` e o lease fica nulo;
  - (e) no primeiro `put`, o admin troca `lease_token`: 503 e a linha continua `PENDING`;
  - (f) `READY` vencido: 410 com a mensagem atual (`EXPIRED_READY`).
- [ ] 2. Rode: (a) e (f) passam; (b) a (e) falham ou dão `55P03` na sonda. Registre.
- [ ] 3. Substitua `complete` (`:71-108`) e acrescente `acquireLease`:

```ts
  async complete(ctx: LogoContext, id: string) {
    this.storage.requireClient();
    await requireMembershipPermission(this.database.db, ctx.userId, ctx.companyId, 'company.edit', 'POST /companies/current/logo/uploads/:id/complete', 'write');
    const claim = await this.acquireLease(ctx, id);
    if ('done' in claim) return claim.done;
    const { row, token, deadline } = claim;
    const owned = and(eq(companyLogoFiles.id, row.id), eq(companyLogoFiles.leaseToken, token))!;
    const release = () => this.database.db.update(companyLogoFiles).set({ leaseToken: null, leaseUntil: null }).where(owned);

    let main: Awaited<ReturnType<typeof normalizeImage>>[0], thumb: Awaited<ReturnType<typeof normalizeImage>>[1];
    try {
      const head = await this.storage.head(row.bucket, row.stagingKey);
      if (head.sizeBytes !== row.expectedBytes || head.mimeType !== row.inputMimeType || !head.etag) throw new InvalidStoredContent('Tipo ou tamanho diferente do declarado');
      const read = await this.storage.read(row.bucket, row.stagingKey, head.etag, row.expectedBytes);
      if (read.body.length !== row.expectedBytes || read.mimeType !== row.inputMimeType) throw new InvalidStoredContent('Upload incompleto ou alterado');
      [main, thumb] = await normalizeImage(read.body, row.inputMimeType, COMPANY_LOGO_IMAGE);
      // O temporário nunca é servido: as variantes aceitas vão para chaves próprias.
      for (const [key, body, name] of [[row.objectKey, main.body, 'logo.webp'], [row.thumbObjectKey, thumb.body, 'logo-128.webp']] as const) {
        const timeout = Math.min(R2_PUT_TIMEOUT_MS, deadline - Date.now());
        if (timeout <= 0) throw new Error('lease_expired');
        const signal = AbortSignal.timeout(timeout);
        await this.storage.put(row.bucket, key, body, 'image/webp', name, signal);
        signal.throwIfAborted();
      }
    } catch (error) {
      if (error instanceof ObjectNotUploaded) { await release(); throw new ConflictException('A imagem ainda não chegou. Conclua o envio e tente novamente.'); }
      if (error instanceof InvalidStoredContent) {
        await this.database.db.update(companyLogoFiles).set({ status: 'REJECTED', leaseToken: null, leaseUntil: null, updatedAt: new Date() })
          .where(and(owned, eq(companyLogoFiles.status, 'PENDING')));
        this.logger.log({ event: 'company_logo_rejected', ...ctx, fileId: id, reason: error.message });
        throw new BadRequestException(error.message);
      }
      await release();
      this.unavailable('company_logo_complete', { ...ctx, fileId: id }, error);
    }
    const now = new Date();
    const [saved] = await this.database.db.update(companyLogoFiles).set({ status: 'READY', mimeType: 'image/webp', sizeBytes: main.body.length,
      width: main.width, height: main.height, sha256: createHash('sha256').update(main.body).digest('hex'), thumbSizeBytes: thumb.body.length,
      thumbWidth: thumb.width, thumbHeight: thumb.height, readyAt: now, unattachedExpiresAt: new Date(now.getTime() + READY_TTL_MS), updatedAt: now,
      leaseToken: null, leaseUntil: null,
    }).where(and(owned, eq(companyLogoFiles.status, 'PENDING'),
      gt(companyLogoFiles.leaseUntil, sql`clock_timestamp() + ${CLEANUP_GRACE_MS} * interval '1 millisecond'`))).returning();
    if (!saved) this.unavailable('company_logo_complete', { ...ctx, fileId: id }, new Error('lease_lost'));
    return { file: publicFile(saved), expiresAt: saved.unattachedExpiresAt!.toISOString() };
  }

  /** Mesmas respostas do complete anterior; a concorrente espera o lease como antes esperava a trava da linha (até R2_PUT_TIMEOUT_MS). */
  private async acquireLease(ctx: LogoContext, id: string) {
    const token = randomUUID(), waitUntil = Date.now() + R2_PUT_TIMEOUT_MS;
    for (;;) {
      const [row] = await this.database.db.select().from(companyLogoFiles).where(this.own(ctx, id)).limit(1);
      if (!row) throw new NotFoundException('Foto não encontrada');
      if (row.status === 'READY' && row.unattachedExpiresAt && row.unattachedExpiresAt <= new Date()) throw new GoneException(EXPIRED_READY);
      if (row.status === 'READY' || row.status === 'ACTIVE') return { done: { file: publicFile(row), expiresAt: row.unattachedExpiresAt?.toISOString() ?? null } };
      if (row.status !== 'PENDING' || row.uploadExpiresAt <= new Date()) throw new GoneException(EXPIRED_UPLOAD);
      const [claimed] = await this.database.db.update(companyLogoFiles).set({
        leaseToken: token, leaseUntil: sql`clock_timestamp() + ${LOGO_LEASE_MS} * interval '1 millisecond'`, updatedAt: new Date(),
      }).where(and(this.own(ctx, id), eq(companyLogoFiles.status, 'PENDING'), gt(companyLogoFiles.uploadExpiresAt, sql`clock_timestamp()`), logoLeaseFree)).returning();
      if (claimed?.leaseUntil) return { row: claimed, token, deadline: claimed.leaseUntil.getTime() - CLEANUP_GRACE_MS };
      if (Date.now() >= waitUntil) this.unavailable('company_logo_complete', { ...ctx, fileId: id }, new Error('lease_busy'));
      await delay(200);
    }
  }
```

  - Imports: `delay` de `node:timers/promises`; `gt`, `lte` e `or` de `drizzle-orm`.
  - A variável `rejection` e o bloco final do método antigo saem: a rejeição agora registra o log e devolve o 400 dentro do `catch`, como antes, mas sem transação.
- [ ] 4. R11, regra de código, em `source-rules.test.ts` (no padrão do F2):

```ts
describe('R11 (Spec RLS 04): origem do contexto público', () => {
  it("kind: 'public' só no formulário público e no aceite de convite", () => {
    const PUBLIC_ALLOWLIST = new Set(['src/crm/form-submission.service.ts', 'src/users/users.service.ts']);
    const offenders = ALL.filter((file) => /kind:\s*'public'/.test(read(file)) && !PUBLIC_ALLOWLIST.has(file));
    expect(offenders).toEqual([]);
  });
});
```

  `ALL` e `read` já existem no arquivo (`:30`). Se os nomes mudaram na 03, use os reais.
- [ ] 5. Rode `company-logo-system.test.ts` (T-R8 e T-R9), `source-rules.test.ts` e `public-forms-http.test.ts`: verdes. Rode também os testes HTTP do envio de logo, se existirem (`Select-String -Path backend/tests -Recurse -Pattern 'logo/uploads' -List`).
- [ ] 6. Leia cada bloco `transaction(` de `company-logo.service.ts` e de `company-logo-cleanup.ts` e confirme que nenhum contém `this.storage.`.

### Tarefa 6b: envio público pelo DEFINER (R1b, R2b, T-R12)
> Achada na E2 (M2 aplicada só no Docker local). Retomada: faça esta tarefa, o checkpoint delta da E1 (passo 7) e depois rode de novo a Tarefa 9, passo 5, e a Tarefa 10, passos 5 e 6.

**Arquivos:** modificar `backend/database/drizzle/0090_crm_rls_prep.sql`, `form-submission.service.ts`, `crm-prep-migration.test.ts` e `crm-entrypoints.test.ts`.

- [ ] 1. Teste primeiro.
  - `crm-prep-migration.test.ts`: `app_resolve_submission_form` devolve `{ form_id, company_id }` de um formulário com `deleted_at` preenchido; `has_function_privilege` dá `public` = false e `gestaonf_app` = true; sem contexto dá 42501 (`expectPgError`).
  - `crm-entrypoints.test.ts`, `describe('T-R12 (Spec 04, R1b)')`: `simulateCompanyRls(env.client, 'crm_forms', { ownerDefiner: true })` (no-op com a M2). Copie a preparação e as expectativas do caso de replay depois da exclusão de `form-submission.test.ts`: envio aceito em A; exclusão; mesma chave → a resposta atual (`created: false`); chave nova → 404 `FORM_NOT_FOUND`; a captação está em A, e B não ganhou linha.
- [ ] 2. Rode: **falha** (a função não existe; com o conserto provisório, o replay dá 404). Registre, junto com os 3 testes existentes em vermelho.
- [ ] 3. Acrescente ao fim de `0090_crm_rls_prep.sql` (não mude o `when` nem o journal):

```sql
--> statement-breakpoint
-- Spec RLS 04, R2b: o envio público resolve o slug inclusive de formulário excluído (replay idempotente de envio aceito).
-- A visualização e a miniatura usam app_resolve_public_form, que filtra os excluídos. Com FORCE, lê por crm_forms_owner_definer.
CREATE FUNCTION public.app_resolve_submission_form(p_slug text)
RETURNS TABLE (form_id uuid, company_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN QUERY SELECT f.id, f.company_id FROM public.crm_forms f WHERE f.slug = p_slug LIMIT 1;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_resolve_submission_form(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_resolve_submission_form(text) TO gestaonf_app;
```

- [ ] 4. **Só o Docker local** (a 0090 já foi aplicada lá, e o migrator não reaplica): rode os três comandos acima uma vez, como o dono local (o mesmo do `npm run db:migrate`), por `docker compose exec -T postgres psql … -v ON_ERROR_STOP=1`. Confira `select has_function_privilege('gestaonf_app', 'public.app_resolve_submission_form(text)', 'execute')` = `t`. Nada fora do Docker; sem `PROD_*`. Registre.
- [ ] 5. Em `form-submission.service.ts`, troque o conserto provisório do `submit` por:

```ts
    // Spec RLS 04, R1b: slug pelo DEFINER, inclusive formulário excluído (o replay de envio aceito continua 200; envio novo dá 404 no submitInTx).
    const ref = await this.submissionForm(slug);
    if (!ref) throw formNotFound();
```

  e acrescente, ao lado de `publicForm`:

```ts
  /** Spec RLS 04, R1b: o envio resolve o slug como antes da 04 (sem filtrar excluídos), pelo DEFINER e sem empresa no contexto. */
  private async submissionForm(slug: string): Promise<FormReference | undefined> {
    const [row] = await runWithContext({ kind: 'public', userId: null, companyIds: [] }, () =>
      this.database.db.execute<{ form_id: string; company_id: string }>(sql`select form_id, company_id from public.app_resolve_submission_form(${slug})`));
    return row && { id: row.form_id, companyId: row.company_id };
  }
```

- [ ] 6. Rode `crm-prep-migration`, `crm-entrypoints` (T-R2, T-R3 e T-R12), `form-submission.test.ts`, `public-forms-http.test.ts` (os 3 testes de replay verdes **sem alteração**), `source-rules.test.ts` (R11), `migrations-owner.test.ts` e `crm-policies.test.ts`: verdes. Depois, `npm run backend:typecheck` e `npm run db:check`.
- [ ] 7. **Checkpoint delta da E1 com o Revisor:** a 0090 alterada, a R1b no código, o T-R12, o registro do passo 4 e as saídas. Só siga com ✅.

### Tarefa 7: fechamento da E1
- [ ] 1. `npm run backend:test` (suíte inteira, com a M1 e sem a M2). Triagem conforme a R15 da Spec.
- [ ] 2. `npm run backend:typecheck` e `npm run db:check`.
- [ ] 3. **Checkpoint E1 com o Revisor.** Envie a Spec, o Plan, a lista de arquivos, as falhas vermelhas de T-R2, T-R3, T-R8 e T-R9 e as saídas. Só siga com ✅ Aprovado.
- [ ] 4. **Fase A em produção (pelo Pedro; checklist na parte 2):**
  1. aplicar a M1 no Neon;
  2. conferir;
  3. **depois**, fazer o commit e o push da E1;
  4. verificar slug, lembrete, logo e logs.

  A E2 pode seguir localmente antes da fase A, mas **a fase B em produção exige a fase A publicada**.

---

## Etapa 2: RLS nas 20 tabelas (migration M2)

### Tarefa 8: seed do CRM (A, A2 e B nas 20 tabelas, mais o volume)

**Arquivo:** criar `backend/tests/rls/crm-seed.ts`. Pode também mexer em `sales-finance-seed.ts` (ver passo 3).

- [ ] 1. `seedCrm(env)` usa `seedPilot` e `seedSiblingCompany` para criar A, A2 (do mesmo dono) e B. Monta um app (`createHttpApp(env.db, Feature)`, com `CrmModule`, `CompaniesModule` e `ReportsModule`, e o tratamento público de `public-forms-http.test.ts:29-40`). Para cada empresa, roda os fluxos de produto como `gestaonf_app` (serviços com `withCallerContext` ou `app.inject`, preparação copiada dos testes da Tarefa 0, item 8):
  - contato, oportunidade e atividades (`crm.controller` e `LeadsService`/`OpportunitiesService`); o nome do contato leva a marca `Empresa A-MARCA`, `A2-MARCA` ou `B-MARCA` (T-R11);
  - formulário e um envio público (`POST /public/forms/:slug/submissions`), que preenche `crm_lead_entries`;
  - configurações da agenda e das propostas (preenchem `crm_settings`);
  - reunião com `reminderMinutes: [30]`, com participante (preenche reuniões, regras, ocorrências e eventos de reunião);
  - `dispatchDue` no horário do lembrete (preenche `user_notifications`);
  - proposta com 2 itens, enviada (preenche propostas, itens, eventos, comandos e contador);
  - logo `ACTIVE` pelo helper `attachLogo` (`public-forms-http.test.ts`, por volta de `:175-188`), copiado.

  A função devolve `{ a, a2, b, owner, ownerB, member, formA, formB, proposalA, proposalB, meetingA, meetingB, token, tokenB }`. `member` é um segundo usuário de A, criado com `seedMember`, para o T-R6.
- [ ] 2. Cobertura obrigatória, no fim do arquivo:

```ts
export const CRM_TABLES = ['crm_contacts', 'crm_pipelines', 'crm_pipeline_stages', 'crm_forms', 'crm_lead_entries', 'crm_opportunities',
  'crm_settings', 'crm_meetings', 'crm_meeting_participants', 'crm_meeting_reminder_rules', 'crm_meeting_reminder_occurrences',
  'crm_meeting_events', 'crm_proposal_counters', 'crm_proposals', 'crm_proposal_items', 'crm_proposal_events', 'crm_proposal_commands',
  'crm_activities', 'user_notifications', 'company_logo_files'] as const;

export async function assertCrmCoverage(client: Sql, companies: string[]) {
  for (const table of CRM_TABLES) {
    const rows = await client.unsafe(`select company_id::text as id from public."${table}" where company_id = any($1::uuid[]) group by 1`, [companies]);
    expect(rows.map((row) => row.id).sort(), table).toEqual([...companies].sort());
  }
}
```

  Se alguma tabela ficar vazia, ache quem grava nela (`Select-String -Path backend/src -Recurse -Pattern 'insert\(<simbolo>\)'`), acrescente a ação de produto e registre.
- [ ] 3. Volume (F7):
  - Mova `cloneRows` (`sales-finance-seed.ts:134-140`) para `tests/rls/volume-kit.ts`, exportado e sem mudar o corpo, e importe-o nos dois seeds. Rode `sales-finance-plans.test.ts`: verde.
  - `seedCrmVolume(client, plan)` roda numa transação de admin com `set local session_replication_role = replica`, no mesmo esquema do volume da 03.
  - Para cada empresa: `create temp table vol on commit drop as select gen_random_uuid() as id, g as n from generate_series(1, ${copies}) g`, depois clona a árvore-modelo do contato da empresa (o contato criado no passo 1).
  - Regras de troca de colunas, com `remap(c)` = `md5(v.id::text || r.${c}::text)::uuid`:

| Tabela (ordem) | Filtro da linha-modelo `r` | Colunas trocadas |
|---|---|---|
| `crm_contacts` | `r.id = <contato>` | `id: v.id` |
| `crm_lead_entries` | `r.contact_id = <contato>` | `id: remap(id)`, `contact_id: v.id`, `idempotency_key` e `source_event_id`: `r.<c> \|\| '-' \|\| v.n` (se não nulos) |
| `crm_opportunities` | `r.contact_id = <contato>` | `id: remap(id)`, `contact_id: v.id`, `origin_entry_id: remap(origin_entry_id)` |
| `crm_meetings` | `r.contact_id = <contato>` | `id: remap(id)`, `contact_id: v.id`, `opportunity_id: remap`, `idempotency_key: … \|\| v.n` |
| `crm_meeting_participants`, `crm_meeting_reminder_rules`, `crm_meeting_events` | `r.meeting_id in (reuniões do contato)` | `id: remap`, `meeting_id: remap`, `contact_id: v.id`, `opportunity_id: remap` (as que existirem) |
| `crm_meeting_reminder_occurrences` | idem | `id`, `meeting_id` e `rule_id`: `remap` |
| `user_notifications` | `r.meeting_id in (…)` | `id`, `meeting_id` e `occurrence_id`: `remap` |
| `crm_proposals` | `r.contact_id = <contato>` | `id: remap`, `contact_id: v.id`, `opportunity_id: remap`, `replaces_proposal_id: remap` (se não nulo), `proposal_number: 100000 + v.n` |
| `crm_proposal_items`, `crm_proposal_events` | `r.proposal_id in (…)` | `id: remap`, `proposal_id: remap` |
| `crm_proposal_commands` | idem | `proposal_id: remap`, `idempotency_key: … \|\| v.n` |
| `crm_activities` | `r.contact_id = <contato>` | `id: remap`, `contact_id: v.id`, `opportunity_id`, `proposal_id` e `meeting_id`: `remap` (as que existirem) |

  - Volumes: A 1500, A2 1000 e B 6000. No fim, `vacuum analyze` nas 20 tabelas.
  - Confira em `schema.ts:2014-2490` os nomes reais das colunas. Se uma unicidade recusar a cópia (por exemplo e-mail ou telefone normalizado do contato), troque a coluna por uma expressão com `v.n` e registre.
- [ ] 4. Teste descartável num banco `createTestDatabase('rls_crm_seed')`: `seedCrm`, `assertCrmCoverage` e `seedCrmVolume` ficam verdes em menos de 90 s. Depois, apague o teste.

### Tarefa 9: catálogo, F1 e kit em vermelho (R10)

**Arquivos:** modificar `tests/rls/catalog.ts`, `catalog-check.ts` e `rls-catalog.test.ts`; criar `tests/rls/crm-policies.test.ts`.

- [ ] 1. `catalog.ts`:
  - `PROTECTED` recebe as 16 tabelas do modo `'company'` (R8) e as 4 do modo `'movimento'`: `crm_activities`, `crm_meeting_events`, `crm_proposal_events` e `crm_proposal_commands`;
  - o limite fica assim:

```ts
/** M4: ... 53 = 73 (Spec 03) menos as 20 da Spec 04. As de billing seguem pendentes (Spec 10). */
export const PENDING_LIMIT = 53;
```

- [ ] 2. `catalog-check.ts`:
  - acrescente `'crm_activities', 'crm_meeting_events', 'crm_proposal_events', 'crm_proposal_commands'` à lista que gera `MOVIMENTO_POLICIES` e troque o comentário para "Spec 03 R6 e Spec 04 R8";
  - declare, antes de `catalogProblems`:

```ts
/** Spec 04, R2: tabelas por empresa que um DEFINER do dono lê (com FORCE, exige <t>_owner_definer). */
const COMPANY_OWNER_DEFINER = new Set(['crm_forms']);
```

  - no ramo `entry.mode === 'company'`, troque a conferência de quantidade e acrescente a do dono:

```ts
        const definer = COMPANY_OWNER_DEFINER.has(entry.table);
        const ownerPolicy = own.find((policy) => policy.name === `${entry.table}_owner_definer`);
        if (own.length !== (definer ? 3 : 2) || !app || !system || (definer && !ownerPolicy)) problems.push(`policies diferentes de _app e _system: ${entry.table}`);
        if (ownerPolicy && (ownerPolicy.cmd !== 'SELECT' || ownerPolicy.roles.join() !== table.owner || ownerPolicy.permissive !== 'PERMISSIVE'
          || ownerPolicy.qual !== 'true' || ownerPolicy.check !== null)) problems.push(`policy _owner_definer fora do padrão: ${entry.table}`);
```

  As linhas das conferências de `_app` e `_system` não mudam.
- [ ] 3. `rls-catalog.test.ts`:
  - a lista esperada de tabelas protegidas passa de 26 para 46 (acrescente as 20, em ordem alfabética);
  - acrescente três casos negativos:
    - `drop policy crm_forms_owner_definer on crm_forms` → `['policies diferentes de _app e _system: crm_forms']`;
    - `alter policy crm_activities_app on crm_activities using (true)` → `['policy fora da R6: crm_activities_app']`;
    - `create policy crm_activities_app_update on crm_activities for update to gestaonf_app using (true)` → `['policies diferentes da R6 (Spec 03): crm_activities']`.
  - Se o texto do rótulo da 03 for outro, use o real.
- [ ] 4. Crie `crm-policies.test.ts`:

```ts
// backend/tests/rls/crm-policies.test.ts
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let seed: Awaited<ReturnType<typeof seedCrm>>;
beforeAll(async () => { env = await createTestDatabase('rls_crm_pol'); await env.migrate(); seed = await seedCrm(env);
  await assertCrmCoverage(env.client, [seed.a, seed.b]); }, 180_000);
afterAll(async () => { await seed?.close?.(); await env?.drop(); });

describe('Spec 04, R8: kit de isolamento nas 20 tabelas', () => {
  it('o kit cobre exatamente as 20 tabelas da 04', () => {
    expect(protectedCompanyTables('04').sort()).toEqual([...CRM_TABLES].sort());
  });
  // crm_proposal_items: o trigger BEFORE INSERT (0018:148) não enxerga a proposta de B e não dispara; o WITH CHECK dá 42501.
  it.each([...CRM_TABLES])('%s: leitura, escrita, cópia, sem contexto e system', async (table) => {
    await assertCompanyIsolation(env, table, seed.a, seed.b);
  });
});

describe('T-R10: logs do CRM imutáveis para o app', () => {
  it.each(['crm_activities', 'crm_meeting_events', 'crm_proposal_events', 'crm_proposal_commands'])('%s', async (table) => {
    const app = contextualClient(roleClientsOf(env.db).appClient);
    await runWithContext(companyContext(seed.a), async () => {
      expect(await app.unsafe(`update public."${table}" set company_id = company_id where company_id = $1 returning 1`, [seed.a])).toHaveLength(0);
      expect(await app.unsafe(`delete from public."${table}" where company_id = $1 returning 1`, [seed.a])).toHaveLength(0);
    });
    const [left] = await env.client.unsafe(`select count(*)::int as n from public."${table}" where company_id = $1`, [seed.a]);
    expect(left.n).toBeGreaterThan(0);
  });
});
```

  - Se `seedCrm` devolver o app, feche-o no `afterAll` (o `close` acima).
  - Se o kit falhar numa tabela por um motivo diferente do RLS (por exemplo um trigger), pare e registre a mensagem. Não adapte o kit.
- [ ] 5. Rode `rls-catalog.test.ts` e `crm-policies.test.ts`. **Espere falha:** o F1 acusa `protegida sem ENABLE/FORCE` nas 20 tabelas, e o kit falha no caso 1 ou no 4. Registre. `rls-pilot-policies.test.ts` e `sales-finance-policies.test.ts` continuam verdes.

### Tarefa 10: migration M2 (R2 e R8)

- [ ] 1. `npm run db:generate -w backend/database -- --custom --name=rls_crm`. Confira o número (M2, esperado 0091) e o `when`, que tem de ser maior que o da M1.
- [ ] 2. Conteúdo de `backend/database/drizzle/<M2>_rls_crm.sql`:

```sql
-- Spec RLS 04, R2 e R8. Reversão (Spec 04, 7.4, nível A): NO FORCE e DISABLE ROW LEVEL SECURITY nas 20 tabelas; as policies podem ficar.
-- Modo movimento (só SELECT e INSERT para o app): crm_activities, crm_meeting_events, crm_proposal_events e crm_proposal_commands.
ALTER TABLE "crm_contacts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "crm_contacts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "crm_contacts_app" ON "crm_contacts" AS PERMISSIVE FOR ALL TO "gestaonf_app"
  USING ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[])) WITH CHECK ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "crm_contacts_system" ON "crm_contacts" AS PERMISSIVE FOR ALL TO "gestaonf_system" USING (true) WITH CHECK (true);--> statement-breakpoint
```

  - Repita o bloco de 4 comandos, trocando só o nome, para: `crm_pipelines`, `crm_pipeline_stages`, `crm_forms`, `crm_lead_entries`, `crm_opportunities`, `crm_settings`, `crm_meetings`, `crm_meeting_participants`, `crm_meeting_reminder_rules`, `crm_meeting_reminder_occurrences`, `user_notifications`, `crm_proposal_counters`, `crm_proposals`, `crm_proposal_items` e `company_logo_files`.
  - Depois do bloco de `crm_forms`:

```sql
-- R2: com FORCE, os DEFINER app_resolve_public_form e app_form_slugs_taken leem crm_forms como dono (correção M3.7 da Spec 01).
DO $$
DECLARE o text;
BEGIN
  SELECT pg_get_userbyid(c.relowner) INTO o FROM pg_class c WHERE c.oid = 'public.crm_forms'::regclass;
  EXECUTE format('CREATE POLICY %I ON public.crm_forms FOR SELECT TO %I USING (true)', 'crm_forms_owner_definer', o);
END $$;--> statement-breakpoint
```

  - Por fim, para cada uma das 4 do modo `movimento`:

```sql
ALTER TABLE "crm_activities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "crm_activities" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "crm_activities_app" ON "crm_activities" AS PERMISSIVE FOR SELECT TO "gestaonf_app"
  USING ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "crm_activities_app_insert" ON "crm_activities" AS PERMISSIVE FOR INSERT TO "gestaonf_app"
  WITH CHECK ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "crm_activities_system" ON "crm_activities" AS PERMISSIVE FOR ALL TO "gestaonf_system" USING (true) WITH CHECK (true);--> statement-breakpoint
```

  - Repita para `crm_meeting_events`, `crm_proposal_events` e `crm_proposal_commands`. A última linha do arquivo fica sem `--> statement-breakpoint`.
  - Total: 85 comandos (16 × 4 + 1 + 4 × 5).
- [ ] 3. Contagens:
  - `Select-String -Path backend/database/drizzle/<M2>_rls_crm.sql -Pattern 'CREATE POLICY' | Measure-Object`: 44 (16 × 2 + 4 × 3). A policy do dono está dentro do `format(...)` do bloco DO.
  - `-Pattern 'FORCE ROW'`: 20.
  - Nenhum `INDEX`, `TRIGGER` nem `CREATE FUNCTION`.
- [ ] 4. `npm run db:migrate` (Docker local) e `npm run db:check`.
- [ ] 5. Rode `rls-catalog.test.ts`, `crm-policies.test.ts`, `rls-pilot-policies.test.ts`, `sales-finance-policies.test.ts` e `migrations-owner.test.ts`: verdes.
- [ ] 6. Rode de novo os testes da E1: `crm-prep-migration`, `crm-entrypoints` (T-R2 e T-R3; `simulateCompanyRls` agora ignora as tabelas já protegidas) e `company-logo-system` (T-R8 e T-R9). Verdes com a M2.
- [ ] 7. `npm run backend:typecheck`.
- [ ] 8. **Checkpoint E2 com o Revisor.** Envie a M2, o catálogo, a saída do F1, o kit, a cobertura do seed e o Registro. Só siga com ✅ Aprovado.

---

## Etapa 3: Prova de plano, pontos de entrada e suíte

### Tarefa 11: F7 do CRM (R14)

**Arquivos:** criar `tests/rls/crm-plans.test.ts` e `plans/crm/*.json`; modificar `tests/rls/rls-plans.test.ts`; apagar `tests/rls/plans/reference/crm-overview-opportunities.json` e a pasta `plans/reference/`, se ficar vazia.

- [ ] 1. Estrutura copiada de `sales-finance-plans.test.ts` (commit `a3c655e`), trocando `SALES_FINANCE_TABLES` por `CRM_TABLES`:
  - `createTestDatabase('rls_crm_plans')`, `seedCrm` e `seedCrmVolume`;
  - app HTTP (com `ReportsModule`) e `recordAppQueries`; `get(path, scope)`;
  - de `pg_index`, para os índices das 20 tabelas, `companyLed`, `pointKeys` e `tableIndexes` (mesma consulta da 03);
  - `ownNodes`, `violations` (com a isenção `pointKeys`), `relationsOf`, `addedByRls`, `stable` e `matchSnapshot` locais no arquivo, como na 03. Não mexa em `plan-capture.ts` nem no arquivo da 03.
- [ ] 2. Casos. Confira na Tarefa 0 os parâmetros de `meetingListSchema` e se a listagem de oportunidades aceita `from`/`to`; ajuste a URL e registre.

```ts
const T = /\b(crm_\w+|user_notifications|company_logo_files)\b/;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const PERIOD = `from=${day(-364)}&to=${day(0)}`; // relatórios: no máximo 366 dias
const CASES: Record<string, PlanCase> = {
  'crm-opportunities': { run: get('/crm/opportunities', 'company'), companies: () => [a], tables: T, gate: true },
  'crm-leads': { run: get('/crm/leads', 'company'), companies: () => [a], tables: T, gate: true },
  'crm-proposals': { run: get('/crm/proposals', 'company'), companies: () => [a], tables: T, gate: true },
  'crm-meetings': { run: get('/crm/meetings?from=2030-01-01T00:00:00Z&to=2030-02-01T00:00:00Z', 'company'), companies: () => [a], tables: T, gate: true },
  'crm-notifications': { run: get('/crm/notifications', 'company'), companies: () => [a], tables: /\buser_notifications\b/ },
  'crm-forms': { run: get('/crm/forms', 'company'), companies: () => [a], tables: T },
  'crm-overview-opportunities': { run: get('/crm/overview/opportunities?companyIds={A},{A2}', 'overview'), companies: () => [a, a2], tables: T },
  // R14: junção por linha com companies (risco da R11b da 03): inCompanyZone e report_scope.
  'crm-opportunities-period': { run: get(`/crm/opportunities?${PERIOD}`, 'company'), companies: () => [a], tables: T, gate: true },
  'crm-report-lead-entries': { run: get(`/reports/lead-entries?${PERIOD}`, 'company'), companies: () => [a], tables: T, gate: true },
};
```

- [ ] 3. Para cada consulta capturada, como na 03:
  - `addedByRls(compareUnbounded(...))` = `[]`;
  - nenhum `Seq Scan` nas 20 tabelas;
  - `violations(plan.withRls)` = `[]`;
  - `relationsOf(plan.withRls)` igual a `relationsOf(plan.withoutRls)`;
  - `compareBuffers`: com RLS ≤ `Math.max(Math.ceil(sem * 1.1), sem + 16)`;
  - `matchSnapshot` em `plans/crm/<nome>.json` só com `relationsOf(plan.withRls)`.

  Sem `planShape` e sem `estimateFlip`. Não repita o teste `show jit`.

  **Gate:** se qualquer caso falhar, pare. Registre os dois planos e o `EXPLAIN (ANALYZE, BUFFERS)` com e sem RLS (o JIT já está desligado pela 0089) e devolva ao Arquiteto. Não crie índice, não afrouxe o critério e não mude consulta. Se a diferença vier de laços sobre `companies`, diga isso no registro.
- [ ] 4. `rls-plans.test.ts`:
  - remova o objeto `REFERENCE` e o `describe('F7: referência anterior ao RLS das próximas Specs')`;
  - remova os imports que ficarem sem uso (por exemplo `planAsApp`);
  - apague o JSON e a pasta `plans/reference/`;
  - registre: "a referência da 00 foi consumida pelas Specs 03 e 04".
- [ ] 5. Rode `crm-plans.test.ts` duas vezes (a segunda sem gravar), depois `rls-plans.test.ts`, `sales-finance-plans.test.ts`, `links-plans.test.ts` e `invitations-plans.test.ts`. Se um caso `PILOT` da 00 ou um caso da 03 mudar por causa de uma junção com tabela da 04, pare e devolva ao Arquiteto.

### Tarefa 12: pontos de entrada (T-R1 e T-R4 a T-R7)

**Arquivo:** `tests/rls/crm-entrypoints.test.ts` (acrescente `describe`s ao arquivo da E1; use `seedCrm` num banco próprio se o `beforeAll` atual não bastar).

- [ ] 1. **T-R1 (público, R11):** app com o tratamento público (`public-forms-http.test.ts:29-40`) e `recordAppQueries(env.db)`.
  - Rode `GET /public/forms/:slugA`, `GET /public/forms/:slugA/logo` (com o `readFinalObject` do R2 mockado, como em `:194-196`) e `POST /public/forms/:slugA/submissions`.
  - Extraia as tabelas das consultas gravadas com `/\b(?:from|join|into|update(?!\s+set\b))\s+"?(?:public"?\.)?"?(\w+)"?/gi` (o lookahead descarta o `SET` de `ON CONFLICT DO UPDATE SET`).
  - Confira que todas estão em:

```ts
/** Spec 04, R11: tabelas que o fluxo público pode tocar. Incluir outra exige motivo na Spec. */
const PUBLIC_FORM_TABLES = new Set(['crm_forms', 'crm_contacts', 'crm_lead_entries', 'crm_opportunities', 'crm_pipelines', 'crm_pipeline_stages',
  'crm_activities', 'crm_settings', 'company_logo_files', 'companies', 'company_users', 'services', 'public_request_limits',
  // companyOperational (account-policy.ts:23-27): disponibilidade da empresa, só leitura (R11; pendência da Spec 10 em company_plans).
  'accounts', 'company_plans']);
```

  - `app_resolve_public_form` e `app_resolve_submission_form` aparecem como `from` nas consultas gravadas: são DEFINER permitidos. Aceite-os por um `PUBLIC_FORM_DEFINERS` com esses dois nomes, não pela lista de tabelas.

  - Também: o GET devolve `status: 'ACTIVE'`; a captação nova está em A e B não ganhou linha (contagem pelo admin antes e depois).
  - Se aparecer uma tabela fora da lista, pare e devolva ao Arquiteto, com a consulta gravada.
- [ ] 2. **T-R4 (triggers e contador):** em contexto de A, pelo `ProposalsService` (preparação de `crm-proposals-intx.test.ts`):
  - criar uma proposta com 2 itens e enviar: o trigger adiado roda no COMMIT, sem erro;
  - `Promise.all` de duas criações em A: números distintos e consecutivos;
  - a primeira proposta criada em B depois disso tem o número inicial da numeração de B, independente de A;
  - alterar o cabeçalho de uma proposta enviada mantém o erro atual (`23514` ou a resposta HTTP que o serviço já devolve).
- [ ] 3. **T-R5 (ON CONFLICT), sem `42501`:**
  - duas chamadas das configurações da agenda em A (`meetings.service.ts:300`);
  - `setRules` com as mesmas regras duas vezes (`meeting-reminder.service.ts:33`);
  - inserção repetida da notificação da mesma ocorrência em contexto job de A: 1 linha (`:56`);
  - o contador já é coberto pelo T-R4.
- [ ] 4. **T-R6 (notificações):**
  - com contexto A, `select count(*) from user_notifications where company_id = $B` devolve 0;
  - `notifications()` de `seed.member` não traz a notificação do dono;
  - `read()` de `seed.member` com o id da notificação do dono devolve 404 ("Notificação não encontrada").
- [ ] 5. **T-R7 (automações):**
  - confirmar e cancelar uma venda vinda de proposta pela rota (preparação de `crm-status-automation.test.ts`) atualiza a proposta e a oportunidade de A, como hoje;
  - o cancelamento fiscal em job de A com evento de B (preparação do T-V5 da 03, importada ou copiada) não altera a proposta nem a oportunidade de B;
  - os serviços são construídos com `appDatabaseOf(env.db)`. Se o fixture exigir admin, pare e registre o motivo.
- [ ] 5b. **T-R11 (relatórios do CRM):** no padrão do T-V2 (`sales-finance-entrypoints.test.ts:62`), com o token do dono e `x-company-id: A`:
  - `GET /reports/lead-entries?<últimos 364 dias>` e `/pdf`, e `GET /reports/meetings?from=2030-01-01&to=2030-12-31`: 200, sem `B-MARCA`;
  - `GET /reports/overview/lead-entries?companyIds=A,A2&<período>`: contém `Empresa A-MARCA` e `A2-MARCA`, e não `B-MARCA`.
  - Erro de RLS aqui é caminho de produção: pare e reporte.
- [ ] 6. Rode o arquivo: verde.

### Tarefa 13: suíte como app e inventário de fixtures (R15)
- [ ] 1. `npm run backend:test`. Triagem:
  - chamada direta ou preparo no teste: corrija só o teste (`asCompany`, `withContext`, `withCallerContext`);
  - erro de RLS (`42501`, `rls_*`) em `app.inject`, no Nero, em worker, em job ou no fluxo público: é caminho de produção. Pare e reporte com a pilha;
  - comportamento diferente sem erro de RLS: pare.
- [ ] 2. Inventário, sem converter: `Select-String -Path backend/tests -Recurse -Pattern 'adminContextDatabaseOf|as unknown as DatabaseService|asAdmin: true' -List`. Liste no Registro os arquivos que tocam as 20 tabelas e continuam como admin (esperados `crm-forms-schema.test.ts`, os kits do Nero do CRM e outros).
- [ ] 3. `npm run backend:typecheck` e `npm run db:check`.

### Tarefa 14: verificação final
- [ ] 1. Rode juntos os arquivos da 04: `crm-prep-migration`, `crm-entrypoints`, `company-logo-system`, `crm-policies`, `crm-plans`, `rls-catalog`, `source-rules` e `links-entrypoints`.
- [ ] 2. `npm run backend:test` inteira, verde.
- [ ] 3. Critérios 3 e 4 da Spec:
  - nenhum `this.storage.` dentro de `transaction(` em `company-logo.service.ts` e `company-logo-cleanup.ts`;
  - as duas varreduras usam `SystemDatabaseService` e estão na allowlist.
- [ ] 4. Preencha o Registro e a Autorrevisão.
- [ ] 5. **Checkpoint final com o Revisor** (funcionalidade integrada).

---

## Checklist de implantação local
1. `docker compose ps postgres`. Se estiver parado, `npm run infra:up`.
2. `npm run db:migrate` (aplica M1 e M2 no Docker local) e `npm run db:check`.
3. `select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in (<20 tabelas>) order by 1;` devolve 20 linhas com `t` e `t`.
4. `npm run backend:dev`. Com um usuário local, abra:
   - CRM: quadro, leads, oportunidade, propostas (criar, enviar e PDF), agenda e notificações;
   - formulários: criar com sugestão de slug e abrir a página pública com logo;
   - envio de logo em Empresa.

   Log sem `42501` nem `rls_`.
5. Worker local, por dois ciclos: um lembrete entregue (reunião com lembrete de 1 minuto) e `company_logo_cleanup` sem `company_logo_cleanup_failed`.

## Checklist de produção (conduzido pelo Pedro)

**Alvo:** Neon, projeto `twilight-wave-71434519`, branch `production`, us-east-1, host `ep-….us-east-1.aws.neon.tech`, banco `neondb`.

**Parâmetros, lidos na Tarefa 0:**

| Fase | N (antes) | `ultima` (antes) | N (depois) | Branch de backup |
|---|---|---|---|---|
| A (M1) | **N_A = 90** | **W89** (`when` da 0089, 1797262741675) | 91 | `antes-rls-04-a` |
| B (M2) | **N_B = 91** | **W90** (`when` da M1) | 92 | `antes-rls-04` |

### Fase A (M1 aditiva; a migration vai ANTES do push)
**Pré-condição:** a 03 em produção, com as fases A e B dela verificadas.

1. **Conferência** (SQL Editor, branch `production`):
   ```sql
   select count(*) as migrations, max(created_at) as ultima from drizzle.__drizzle_migrations;
   -- espere N_A e W89
   select count(*) from information_schema.columns where table_name = 'company_logo_files' and column_name in ('lease_token','lease_until');
   -- espere 0
   ```
2. **Backup:** branch `antes-rls-04-a`.
3. **Aplicação.** Não é preciso parar `api` e `worker`: a M1 é aditiva e o código antigo a ignora.
   ```powershell
   $env:MIGRATION_DATABASE_URL = '<URL do neondb_owner, conexão direta, us-east-1>'
   npm run db:migrate            # tem de ser RECUSADO pela trava de ambiente
   $env:GESTAONF_CONFIRM_REMOTE_DB = '<host>/neondb'
   npm run db:migrate
   exit
   ```
4. **Conferência:**
   - 91 migrations; a `ultima` passa a ser o W90;
   - as 2 colunas existem;
   - `select has_function_privilege('gestaonf_app', 'public.app_form_slugs_taken(text)', 'execute'), has_function_privilege('public', 'public.app_form_slugs_taken(text)', 'execute');` devolve `t` e `f`.
   - o mesmo para `public.app_resolve_submission_form(text)`: `t` e `f`.
5. **Depois**, commit e push da E1 (Pedro). O Railway publica `api` e `worker`.
6. **Verificação:**
   - conferir um slug em Formulários (um slug de outra empresa aparece como ocupado);
   - enviar um formulário público (sucesso, sem 500);
   - um lembrete entregue;
   - um logo enviado;
   - 15 minutos de logs sem `company_logo_cleanup_failed` repetido e sem `meeting_reminders_failed`.

### Fase B (M2, RLS)
**Pré-condição:** a fase A publicada e verificada.

1. **Conferência:**
   ```sql
   select count(*) as migrations, max(created_at) as ultima from drizzle.__drizzle_migrations;
   -- espere N_B e W90
   select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in ('crm_contacts','crm_pipelines','crm_pipeline_stages',
     'crm_forms','crm_lead_entries','crm_opportunities','crm_settings','crm_meetings','crm_meeting_participants','crm_meeting_reminder_rules',
     'crm_meeting_reminder_occurrences','crm_meeting_events','crm_proposal_counters','crm_proposals','crm_proposal_items','crm_proposal_events',
     'crm_proposal_commands','crm_activities','user_notifications','company_logo_files') order by 1;
   -- espere 20 linhas com f e f
   ```
2. **Backup:** branch `antes-rls-04`.
3. **Janela:** parar `api` e `worker` no Railway.
4. **Aplicação:** os mesmos comandos da fase A, passo 3.
5. **Conferência:**
   - 92 migrations;
   - as 20 tabelas com `t` e `t`;
   - `select tablename, count(*) from pg_policies where tablename in (<20>) group by 1 order by 1;` devolve 2 por tabela nas 15 do modo `company` sem DEFINER, 3 em `crm_forms` e 3 em cada uma das 4 do modo `movimento`.
6. **Deploy:** religar `api` e `worker` com o commit da E2 e da E3 (sem mudança de runtime).
7. **Verificação:**
   - CRM (quadro, propostas, agenda e notificações);
   - formulário público (abrir e enviar);
   - reenviar um envio aceito depois de excluir o formulário (mesma chave): 200, sem 500 (R1b);
   - criar formulário;
   - enviar logo;
   - 15 minutos de logs sem `42501` e sem `rls_`.

**SQL de reversão (dono, SQL Editor):**
```sql
do $$ declare t text; begin
  foreach t in array array['crm_contacts','crm_pipelines','crm_pipeline_stages','crm_forms','crm_lead_entries','crm_opportunities','crm_settings',
    'crm_meetings','crm_meeting_participants','crm_meeting_reminder_rules','crm_meeting_reminder_occurrences','crm_meeting_events',
    'crm_proposal_counters','crm_proposals','crm_proposal_items','crm_proposal_events','crm_proposal_commands','crm_activities',
    'user_notifications','company_logo_files'] loop
    execute format('alter table public.%I no force row level security', t);
    execute format('alter table public.%I disable row level security', t);
  end loop; end $$;
```

- **Reversão A (fase B):** o bloco acima. As policies, inclusive a `crm_forms_owner_definer`, podem ficar.
- **Reversão B:** restaurar `production` a partir de `antes-rls-04`. Perde os dados gravados depois do backup; só com decisão do Pedro.
- **Reversão C (fase A):** reverter o commit da E1. A M1 fica: é aditiva e inócua.

---

## Registro da conferência E0

| Item | Esperado | Encontrado | Ação |
|---|---|---|---|
| 1 Plan 03 | Revisão final ✅ | ✅ em 14/12; commit `a3c655e`, em produção (0088 e 0089 no Neon) | ok |
| 2 git | Arquivos da 04 inexistentes | `git status` vazio; nenhum arquivo da 04 | ok |
| 3 journal | 90 entradas; 0089_planner_jit_off; W89 = 1797262741675 | 90 entradas; última `0089_planner_jit_off`, W89 = 1797262741675 (W88 = 1797260795755) | M1 = 0090, M2 = 0091, N_A = 90 (Plan reconciliado pelo Arquiteto em 14/12) |
| 4 API da 03 | `movimento`, `PENDING_LIMIT` 73, `MOVIMENTO_POLICIES`, `protectedCompanyTables(spec)`, 26 protegidas, `REFERENCE` só com CRM, F2 com `file-cleanup.ts` | tudo confere; `PENDING_LIMIT` vai a 53 na 04; `COMPLETE_LEASE_MS` não é exportada (o Plan não depende dela) | ok |
| 5 âncoras | `forms.service.ts:37-48`; `meeting-reminder.service.ts:38-39,42`; `company-logo.service.ts:71-108,116-146,196-235,240`; `status` `varchar`; `AccountDb` aceita db | `freeSlug :37-48` (`like :40`); candidatos `:37-38`, job `:42`; logo `complete :71-~110` (R2 na transação `:74`, `put :88-89`), `setLogo :116` (READY `:134`), `cleanup :196`, `unavailable :240`; `status varchar(16)` em `schema.ts:444`; `requireMembershipPermission` em `src/permissions/permission-resolver.ts:153` aceita o db | desvios de linha corrigidos no Plan |
| 6 módulos | `worker.module` importa `CrmModule` e `CompaniesModule`; harness com `SystemDatabaseService` | `src/jobs/worker.module.ts:35`; `companies.module.ts:12` exporta `CompanyLogoService`; `DatabaseModule` @Global; `crm-test-env` registra `SystemDatabaseService` nos dois modos | ok |
| 7 construções à mão | `links-entrypoints:92,108`; `billing-enforcement-nero-workers:341` | confere | ok |
| 8 fontes de preparação | Linhas anotadas | `public-forms-http.test.ts` (`registerPublicRequestHandling :33`, `attachLogo :173`); `crm-meetings-intx.test.ts:50`; `crm-status-automation` e `crm-proposals-intx` existem; `links-entrypoints.test.ts:99-104` | ok |
| 9 dono | Laço da 0083:70-78 | confere | ok |
| 10 índices | Tabelas sem índice que começa por `company_id` | nenhuma; com 1 só: `crm_meeting_events`, `crm_proposal_commands`, `crm_proposal_counters`, `crm_proposal_events`, `crm_proposal_items`, `crm_settings`, `user_notifications` | nada criado |
| 11 leitores | Lista esperada | os 6 esperados; extra com SQL cru: `reports/reports-read.service.ts` (`:152-154`, `:165-166`, `:180-184`), por HTTP e Nero com contexto | Arquiteto, 14/12: T-R11 e casos de F7 (`crm-report-lead-entries`) |
| 12 `kind: 'public'` | Só 2 arquivos | `form-submission.service.ts:20,60` e `users.service.ts:284` | ok |
| W90 | `when` da M1 | `0090_crm_rls_prep`, idx 90, `when` 1797268346838 | ok |
| Falhas vermelhas | T-R2, T-R3, T-R8, T-R9 | M1 (`crm-prep-migration`): 3/3 falharam antes (42883 `app_form_slugs_taken(unknown) does not exist`; colunas `[]`), verdes depois. T-R2: `available: true`, `suggestion: null` em vez de `TAKEN`/`contato-x-2`. T-R3: `rls_context_missing` (42501) na seleção de `crm_meeting_reminder_occurrences`. T-R8: módulo `company-logo-cleanup` inexistente. T-R9: (a) a (d) deram 503 (sonda `for update nowait` bateu na transação aberta; o Plan esperava (a) verde); (e) passou vazio e (f) já valia | verdes depois: T-R2, T-R3 (`delivered: 2`), T-R8 6/6, `company-logo-system` 12/12 |
| Desvios de nome | Tarefas 2 a 12 | E1: `contextualClient` vem de `contextual-client.js`; teste da M1 com `app.unsafe(sql)` e formulários pelo `FormsService`; teste do `%` com `companyContext(companyId, ownerId)`; `result?.file` no T-R9; o `begin` do logo lê só `this.storage.config!.bucket` dentro da transação (sem I/O, como na 03); não há teste HTTP de `logo/uploads`. E0: trigger vigente `crm_proposal_freeze_header` é o da `0051_sale_drafts.sql:24` (só NEW/OLD; Spec corrigida); código do `due()`/`claim()` do logo trocado para não passar `Date` em `sql` cru (desvio T3 da 03) | |
| Volume | `cloneRows` importado ou extraído; unicidades trocadas | `cloneRows` movido sem mudança para `volume-kit.ts` (`sales-finance-plans` verde); `seedCrmVolume` troca `id` (remap), `contact_id`, `opportunity_id`, `meeting_id`, `proposal_id`, `occurrence_id` e sufixa `idempotency_key` e `source_event_id`; teste descartável: 8506 contatos e 68033 atividades em cerca de 4 s | ok |
| W91 | `when` da M2 | `0091_rls_crm`, idx 91, `when` 1797270423747 (maior que W90); snapshot 0091 encadeado | ok |
| Falhas vermelhas E2 | Tarefas 9 e 10 | antes da M2: `rls-catalog` 6/8 e `crm-policies` 24/25 falharam; com a M2: 8/8 e 25/25. M2 com 85 comandos, 20 FORCE e 45 `CREATE POLICY` (44 mais o `format` do dono). Suíte com a M2: só `rls-plans` `crm-overview-opportunities` (sai na Tarefa 11) | Revisor, Checkpoint E2 ✅ em 14/12 |
| Lacuna E2: envio público (Tarefa 6b) | | com a M2 o POST público dava `rls_context_missing` (500). Arquiteto, 14/12: R1b e R2b. Vermelhos: `crm-prep-migration` 1/4 (42883 `app_resolve_submission_form(unknown) does not exist`); T-R12 e os 3 replays depois da exclusão com 404. Passo 4 no Docker local (psql do container, dono `gestaonf`, `ON_ERROR_STOP=1`): `CREATE FUNCTION`, `REVOKE`, `GRANT`; `has_function_privilege` app = `t`, public = `f`. Verdes: `crm-prep-migration` 4/4, `crm-entrypoints` 3/3, `form-submission` 14/14, `public-forms-http` 13/13 (replays sem alteração). R15: `crm-forms.test.ts` "oculta excluídos" dentro de `asCompany`, asserção igual | Revisor, checkpoint delta da E1 ✅ em 14/12 |
| Seed: proposta "enviada" (Tarefa 8, passo 1) | proposta com 2 itens, enviada | `ProposalsService.create` já emite (`createWork` termina em `issue`; `crm-proposals-intx.test.ts:106` confirma `SENT`); um `send` extra dá 409. O seed passou a conferir `status SENT`, `sent_at` e `issued_hash` (64 hex) em A, A2 e B | achado do Revisor contestado com evidência; sem mudança no fluxo |
| Prazo do `complete` do logo (Revisor, E1) | | `LOGO_LEASE_MS` 150 s deixa 90 s até o deadline, sem contar o `head` (15 s); no pior caso (`head` 15 s + `read` 30 s) os dois `put` dividem 45 s em vez de 60 s e a falha vira 503 (R16) | caso extremo aceito, como o item 7 da 03 |
| Fixtures admin restantes | Tarefa 13 | tocam o CRM: `crm-forms-schema.test.ts` (UsersModule com `asAdmin`); `helpers/nero-test-kit.ts`, `nero-crm-fixture.ts`, `nero-sales-fixture.ts` e `nero-company-isolation.test.ts` (só `loadExecutionContext` do Nero); `billing-enforcement-nero-workers.test.ts` (`TurnScope` e XML do contador). Outras 19 usam admin sem tocar o CRM | nenhuma convertida; suíte verde |
| Remoção de `plans/reference/` | Tarefa 11 | `REFERENCE` e o `describe` da referência saíram de `rls-plans.test.ts`; `plans/reference/crm-overview-opportunities.json` e a pasta apagados; a referência da 00 foi consumida pelas Specs 03 e 04. `crm-plans.test.ts` com 9 casos e snapshots em `plans/crm/` (9), verde na primeira execução e 3 vezes seguidas, sem gate e sem índice novo | ok |
| T-R1: tabelas do fluxo público | `PUBLIC_FORM_TABLES` | o fluxo também lê `accounts` e `company_plans` (`companyOperational`, anterior à 04, só leitura); acrescentadas ao conjunto com comentário. Regex: `update(?!\s+set\b)` para não capturar o `SET` do `ON CONFLICT` | Arquiteto, 14/12: aceito (R11 e T-R1 atualizados; asserção `status: 'ACTIVE'`; pendência de `company_plans` na Spec 10). Processo: o certo era parar; desvio ratificado |
| Buffers do F7 da 04 | | sem RLS o planner usa laços aninhados por PK (cerca de 1500 voltas); com RLS, o `company_id = ANY(InitPlan)` leva a Hash/Merge Join e lê menos: `crm-report-lead-entries` #1 7609/171 e `crm-opportunities-period` #1 9037/4589, totais idênticos nas duas ordens (determinístico, não é cache) | Revisor, revisão final: prova da R14 cumprida. Risco residual (Menor · Planejamento, não implementado): o gate relativo fica frouxo quando a base sem RLS é o plano pior; uma regressão do plano com RLS para os laços (cerca de 7600 páginas) passaria. Âncora absoluta opcional, para decidir com o Arquiteto se voltar a importar |
| T-R11 positivo | | `/reports/lead-entries` e `/reports/meetings` passam a exigir `Contato Empresa A-MARCA` (antes, reuniões só tinham a asserção negativa) | Revisor (Menor), corrigido; `crm-entrypoints` 12/12 |
| Revisão final integrada | ✅ | Revisor, 14/12: E3 ✅ e final ✅; suíte 132 arquivos passed + 9 skipped, 1755 testes passed + 58 skipped, 0 falhas; typecheck e `db:check` ok; 0090 e 0091 aplicáveis no Neon como estão | falta: commit e fases A e B em produção (Pedro) |

## Autorrevisão de cobertura

| Requisito ou risco | Tarefa | Prova |
|---|---|---|
| R1 slug pela função | 3 | T-R2 (vermelho com RLS simulado, depois verde) |
| R2 função e `_owner_definer` | 2 e 10 | `crm-prep-migration`; F1 (`COMPANY_OWNER_DEFINER`); T-R1 (o DEFINER resolve sob FORCE) |
| R3 lembretes no `system` | 4 | T-R3; F2 |
| R4 limpeza do logo | 5 | T-R8 (a) a (f); F2; `links-entrypoints` |
| R5 `complete()` com lease | 6 | T-R9 (a) a (f) |
| R6 colunas de lease | 2 | `crm-prep-migration` |
| R1b e R2b: envio público pelo DEFINER | 6b | T-R12; replay depois da exclusão (testes existentes); `crm-prep-migration` |
| R7 E1 implantável sozinha | 6b e 7 | Suíte com M1 e sem M2; fase A |
| R8 e R9 migration de RLS | 10 | Contagens; F1; kit |
| R10 catálogo | 9 | 46 protegidas; `PENDING_LIMIT` 53; negativos |
| R11 contexto público | 6 e 12 | Regra de código; T-R1 com tabelas permitidas |
| R12 notificações N1 | 12 | T-R6 |
| R13 sem mecanismo próprio | 12 | T-R4, T-R5 e T-R7; overview no F7 |
| R14 F7 | 11 | `crm-plans.test.ts`: relações e páginas lidas (critério da 03), gate |
| Relatórios do CRM em SQL cru | 12 | T-R11 |
| Junção por linha com `companies` (R11b da 03) | 11 | `crm-opportunities-period` e `crm-report-lead-entries` |
| R15 triagem | 13 | Registro |
| R16 sem regra nova | 3, 6 e 13 | Respostas iguais no T-R2 e no T-R9; suíte verde |
| T-R10 imutabilidade | 9 | `crm-policies.test.ts` |
| Slug errado em silêncio | 3 | T-R2 |
| Lembretes e logo parando | 4 e 5 | T-R3 e T-R8 |
| Trigger adiado sem contexto | 12 | T-R4 |
| Disputa entre limpeza e envio do logo | 5 e 6 | T-R8 (c) e (d); T-R9 (b) e (e) |
| Apagar o logo em uso | 5 | T-R8 (b) |
| Subestimativa | 11 | Gate |
| Fixtures em admin | 2 a 6, 12 e 13 | Testes novos como app; inventário |
| Contexto público mais largo | 6 e 12 | R11 |
| Ordem de implantação | Checklist A | Migration antes do push |
| LGPD em captações | 10 | `crm_lead_entries` no modo `company` |

**Lacunas conhecidas:**
- O T-R7 depende do fixture do T-V5 da 03. Se ele exigir admin, o caso volta ao Arquiteto.
- `PUBLIC_FORM_TABLES` é a lista esperada pela leitura do código e é confirmada pela gravação no T-R1.

**Campos a preencher:** só o Registro E0 e o W90. Os pontos marcados "confira" seguem a regra de divergência das Regras de execução.
