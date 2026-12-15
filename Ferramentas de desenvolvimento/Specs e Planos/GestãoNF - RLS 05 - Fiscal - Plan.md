# GestãoNF - RLS 05 - Fiscal - Plan

> **Para agentes:** use `superpowers:subagent-driven-development` (ou `executing-plans`). Siga as tarefas em ordem e marque os passos `- [ ]`. As regras do projeto prevalecem sobre a skill, inclusive quanto a commits.

**Objetivo:** corrigir antes do RLS o worker de NFS-e e o aviso de recusa (E1, sem migration, implantável sozinha) e proteger as 14 tabelas fiscais com a migration de RLS (E2), com prova de plano, testes negativos e a suíte fiscal como app (E3).

**Arquitetura:**
- claim e estado do outbox `nfse.*` no pool `system` (`jobs/nfse-outbox.ts`);
- varredura de alertas no `system` (`fiscal/nfse-alert-candidates.ts`);
- processamento no app, por item, no contexto de job da empresa (R25 da 01);
- 10 tabelas com policy por empresa e 4 tabelas de histórico só com leitura e inclusão;
- nenhuma função, trigger ou índice novo.

**Stack:** NestJS 12 com Fastify, Drizzle 0.45.3, postgres.js 3.4.9, PG 17 local e 18 no Neon, Vitest 5.

**Domínio crítico:** documentos fiscais e dinheiro. Nenhuma mudança de política de retentativa, prazo, estado, mensagem ou numeração. Qualquer diferença observável fora da R14 da Spec: pare.

**Documentos:**
- [[GestãoNF - RLS 05 - Fiscal - Spec]]
- [[GestãoNF - RLS - Spec Mestra]]
- [[GestãoNF - RLS 04 - CRM - Plan]] (`simulateCompanyRls`, estrutura do F7 e do seed)
- [[GestãoNF - RLS 03 - Vendas e financeiro - Plan]] (API de teste, `MOVIMENTO_POLICIES`, volume)

## Regras de execução
- **Pré-condição:** os Plans 03 e 04 concluídos, cada um com a revisão final integrada aprovada. Os arquivos deles estão no estado aprovado, commitados ou não. Docker de pé (`docker compose ps postgres`; se estiver parado, `npm run infra:up`).
- **Sem commit, stash, reset, restore nem checkout.** Para desfazer um arquivo novo, apague-o; para desfazer uma edição, edite de volta. Os commits da fase A e da fase B são do Pedro.
- **Não edite arquivos da 03 e da 04** fora do que este Plan manda:
  - catálogo, kit, F2 e `links-entrypoints.test.ts`;
  - `nfse-fixtures.ts` e os testes da triagem (Tarefa 13).

  A R1b do acompanhamento do Nero (`nfse-followup.service.ts`) é da 03 e não muda aqui.
- **Comandos** no PowerShell, a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`:
  - um arquivo: `npm run test -w @gestaonf/api -- tests/rls/<arquivo>.test.ts`
  - suíte: `npm run backend:test`
  - `npm run backend:typecheck`
  - `npm run db:check`
- **Ambiente `PROD_*`** (`PROD_US_DATABASE_URL`, `PROD_DATABASE_URL`, `PROD_DATABASE_URL_POOLED`): não ler, não copiar, não imprimir. Nunca definir `GESTAONF_CONFIRM_REMOTE_DB` fora do checklist de produção conduzido pelo Pedro. Nada no Neon sem autorização do Pedro.
- **Segredos fiscais:** não leia `FISCAL_CERTIFICATE_*` do `.env`. Os testes geram a chave de cifra (`randomBytes(32)`) e a definem com `vi.stubEnv`.
- **Ordem segura:**
  - a E1 inteira e aprovada antes da migration de RLS. Sem a E1, o RLS para os alertas, perde o reagendamento das DPS e eventos em UNKNOWN e quebra a confirmação de aviso de recusa (B1, B2 e B3);
  - em produção, a fase A (só código) é publicada antes da fase B (migration).
- **Número da migration:** o próximo livre depois da última da 04 (esperado 0092; a 03 terminou na 0089 planner_jit_off e a 04 usa 0090 e 0091). A Tarefa 0 confirma. Neste Plan ela aparece como **M**.
- **Simulação de RLS** (`simulateCompanyRls`, de `tests/rls/simulated-rls.ts`, criado pela 04) só em banco temporário (`createTestDatabase` ou `createIsolatedDatabase`). Nunca no banco local de desenvolvimento.
- **Sem dependência nova.**
- **Divergência com a Tarefa 0:** se mudou só o nome, use o real e registre. Se mudou a semântica, pare e acione o Arquiteto.

## Estrutura de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/jobs/nfse-outbox.ts` | criar (E1) | Claim, `settle` e encerramento das FAILED do outbox `nfse.*`, no `system` (R1) |
| `backend/src/fiscal/nfse-alert-candidates.ts` | criar (E1) | As seis consultas da varredura de alertas, no `system` (R2) |
| `backend/src/jobs/nfse-worker.service.ts` | modificar (E1) | Usa R1 e R2; `next_action_at` em `inCompany` (R3, B1) |
| `backend/src/jobs/worker.module.ts` | modificar (E1) | Provê `NfseOutbox` e `NfseAlertCandidates` |
| `backend/src/fiscal/nfse-rejections.service.ts` | modificar (E1) | `acknowledge` nas empresas do usuário (R4, B3) |
| `backend/database/drizzle/<M>_rls_fiscal.sql` | criar (E2) | RLS nas 14 tabelas (R6 e R7) |
| `backend/tests/nfse-fixtures.ts` | modificar (E1 e E3) | `nfseWorkerOf` (E1); serviços como app e `admin` para asserções (E3, R13) |
| `backend/tests/fixtures/legacy-pfx.ts` | criar (E3) | A1 de teste PJ (CNPJ 12345678000195), movido de `certificate-pfx.test.ts` |
| `backend/tests/rls/nfse-worker-system.test.ts` | criar (E1 e E3) | T-N1, T-N2 e T-N10 |
| `backend/tests/rls/fiscal-entrypoints.test.ts` | criar (E1 e E3) | T-N12 (E1); T-N3 a T-N8 e T-N11 (E3) |
| `backend/tests/rls/fiscal-seed.ts`, `fiscal-policies.test.ts`, `fiscal-plans.test.ts` e `plans/fiscal/` | criar (E2 e E3) | Seed, kit, T-N9 e F7 |
| `backend/tests/rls/catalog.ts`, `catalog-check.ts`, `policy-kit.ts`, `rls-catalog.test.ts`, `source-rules.test.ts` e `links-entrypoints.test.ts` | modificar | Catálogo, F1, F2 e construção do worker |
| `backend/tests/helpers/crm-test-env.ts` | modificar (E3) | Comentário de `adminContextDatabaseOf` |
| Os 9 pontos que constroem o worker nos testes (Tarefa 0, item 9) | modificar (E1) | Passam a usar `nfseWorkerOf` |

---

## Etapa 0: Conferência

### Tarefa 0: conferir o estado depois da 03 e da 04 (sem editar)
- [ ] 1. **Pré-condições**, com o coordenador:
  - o Plan 03 tem revisão final ✅;
  - o Plan 04 tem revisão final ✅.

  Se faltar qualquer uma, pare. (Conferido em 14/12: as duas aprovadas e em produção.)
- [ ] 2. `git log -3 --format='%h %s'` e `git status --short`: anote o estado. Os arquivos da 03 e da 04 podem estar sem commit. Os da 05 não podem existir: `nfse-outbox.ts`, `nfse-alert-candidates.ts`, `tests/rls/fiscal-*` e `nfse-worker-system.test.ts`.
- [ ] 3. **Journal e número da migration (ponto 3):**
  - `(Get-Content backend/database/drizzle/meta/_journal.json | ConvertFrom-Json).entries.Count`: espere **92** (0000 a 0091);
  - a última entrada tem `tag` `0091_…` (a migration de RLS da 04). Anote o nome. O `when` dela vira o **W91**;
  - `Get-ChildItem backend/database/drizzle -Filter '0092_*'` não acha nada.
  - Anote **N_B = 92**, **ultima_B = W91** e **M = 0092**.
  - Se a contagem for outra (por exemplo, entrou uma migration de cobrança), use os números reais, registre e siga: M é o próximo livre e N_B é a contagem real.
- [ ] 4. **API de teste da 03 e da 04:**
  - `catalog.ts`: `RlsMode` com `'movimento'` e `PENDING_LIMIT = 53`;
  - `catalog-check.ts`: a lista que gera `MOVIMENTO_POLICIES` com 7 tabelas (3 da 03 e 4 da 04) e `COMPANY_OWNER_DEFINER` com `crm_forms`;
  - `policy-kit.ts`: `protectedCompanyTables(spec?)` e `assertCompanyIsolation`;
  - `rls-catalog.test.ts`: 46 protegidas;
  - `simulated-rls.ts`: `simulateCompanyRls(admin, table, options?)`;
  - `source-rules.test.ts`: `SYSTEM_ALLOWLIST` com as entradas da 04 (`meeting-reminder-candidates.ts` e `company-logo-cleanup.ts`);
  - `crm-plans.test.ts` (estrutura do F7: `PlanCase`, `compareUnbounded`, `addedByRls`, `relationsOf`, `compareBuffers`, `pointKeys`, `matchSnapshot`, `companyLed`) e o lugar de `cloneRows` (`volume-kit.ts` ou `sales-finance-seed.ts`).

  Anote qualquer divergência de nome.
- [ ] 5. **Movimento (ponto 1).** Busca de UPDATE e DELETE nas 4 tabelas:

```powershell
$alvos = 'backend/src','backend/scripts','backend/database/drizzle'; if (Test-Path scripts) { $alvos += 'scripts' }
Get-ChildItem $alvos -Recurse -File | Select-String -Pattern '\.(update|delete)\((schema\.)?(nfseEvents|companyFiscalCertificateEvents|nfseSeriesAdjustments|nfseTaxProfileRevisions)\)'
Get-ChildItem $alvos -Recurse -File | Select-String -Pattern '(?i)(update|delete\s+from|truncate)\s+"?(public"?\.)?"?(nfse_events|company_fiscal_certificate_events|nfse_series_adjustments|nfse_tax_profile_revisions)\b'
Select-String -Path backend/database/src/schema.ts -Pattern "cascade|set null" | Select-String -Pattern 'nfseEvents|companyFiscalCertificateEvents|nfseSeriesAdjustments|nfseTaxProfileRevisions'
```

  - **Esperado** (leitura de 14/12): nenhum achado nas três buscas. As FKs das 4 tabelas são `restrict` (`schema.ts:846-905`, `:351-365` e `:1111-1127`). A única FK que aponta para uma delas é `sale_items_tax_revision_fk` (`:804`), que referencia as revisões e não muda as linhas delas.
  - **Achado no `backend/src`, ou numa migration, numa cascata ou num script que use `DATABASE_URL` (papel app):** a tabela volta para FOR ALL (regra aprovada pelo Pedro). Registre e ajuste:
    - na Tarefa 10, o bloco dela passa ao formato `company`;
    - na Tarefa 9, ela sai da lista de `MOVIMENTO_POLICIES`;
    - na Tarefa 9, passo 5, ela sai do T-N9;
    - as contagens das Tarefas 10 e 15 mudam.
  - **Achado só em script de operador com o papel dono:** registre como pendência da 09b (revisão dos scripts) e mantenha o `movimento`, porque a policy do modo só restringe o `gestaonf_app`.
- [ ] 6. **R25 (ponto 2).** Leia `links-entrypoints.test.ts:61-80`. Esperado:
  - constrói `new NfseWorkerService(database, processor, events, saleCancellation)` (4 argumentos), insere o outbox pelo admin e chama `dispatchOne()`;
  - não confere qual pool faz o claim.

  Conclusão esperada: depende só do construtor, e a Tarefa 2 troca a construção por `nfseWorkerOf`. Se o caso conferir o pool ou o SQL do claim, registre e ajuste também a asserção na Tarefa 3.
- [ ] 7. **Índices (ponto 4)**, no banco local:

```sql
select tablename, indexname, indexdef from pg_indexes
where tablename in ('company_fiscal_certificates','company_fiscal_certificate_events','nfse_series','nfse_series_adjustments','nfse_tax_profiles',
  'nfse_tax_profile_revisions','nfse_dps','nfse_previews','nfse_emission_requests','nfse_documents','nfse_document_events',
  'nfse_transmission_attempts','nfse_events','accountant_xml_deliveries') order by 1, 2;
```

  Confira e registre:
  - **pendências (0069):** `nfse_dps_company_pending_idx` (`company_id`) WHERE `status IN ('RESERVED','READY','SENDING','UNKNOWN')` (`schema.ts:947`) e `nfse_document_events_company_pending_idx` (`:1075`);
  - **avisos de recusa (exceção do F7):** `nfse_emissions_open_notice_idx` (`created_by_user_id`) WHERE `notice_closed_at IS NULL` (`:985`) e `nfse_document_events_open_notice_idx` (`:1070`);
  - **XML:** `nfse_documents_company_env_authorized_idx` (`:1032`), usado por `nfse-xml-export.service.ts:61` e `:89-90`;
  - **entregas ao contador:** `accountant_xml_deliveries_company_created_idx` (`:1145`);
  - **efeito na venda:** `nfse_document_events_sale_effect_pending_idx` (`:1086`; só a varredura no `system` o usa);
  - as tabelas sem índice que começa por `company_id`. Não crie índices.
- [ ] 8. **Âncoras:**
  - `nfse-worker.service.ts`: `inCompany` em `:27`, `scanAlerts` em `:55-97`, `dispatchOne` em `:99-130` e o UPDATE de `next_action_at` em `:121-122`;
  - `nfse-processor.service.ts`: `discardUnsentDps` em `:50-63` (o descarte grava `status 'REJECTED'` e conclui o outbox em `:60`) e o INSERT `nfse.archive` em `:244`;
  - `nfse-rejections.service.ts`: `pending` em `:21-27` e `acknowledge` em `:73-91`;
  - `nfse-rejections.controller.ts:14` (só `AccessGuard`);
  - `tenant-context.interceptor.ts:11` (`companyIds: []` sem empresa na rota);
  - `0081_rls_foundation.sql:25-27` (`rls_company_context_missing`, `42501`, com lista vazia);
  - `worker.module.ts:35-36` (importa `FiscalModule` e provê `NfseWorkerService`);
  - `SystemDatabaseService` (`src/database/system-database.service.ts`) é global e aceita `new SystemDatabaseService(client)`.
- [ ] 9. **Quem constrói o worker:** `Get-ChildItem backend/tests -Recurse -File | Select-String -Pattern 'new NfseWorkerService\('`. Esperado, 9 pontos:
  - `billing-enforcement-nero-workers.test.ts:441`;
  - `nfse-production.test.ts:673`, `:1018`, `:1043`, `:1055`, `:1073` e `:1097`;
  - `nfse-sale-auto-cancel.test.ts:392`;
  - `rls/links-entrypoints.test.ts:66`.
- [ ] 10. **Fixtures:**
  - `nfse-fixtures.ts`: `salesService` em `:45-49` (`{ db }` cru), `createConfirmedSale` em `:82-93`, `seedEmission` em `:113-129` (grava `createdByUserId: world.owner`), `seedCancellationEvent` em `:131-135`, `fiscalServices` em `:165-188` (`database` admin com contexto; `workerDatabase` app), `emitAndAuthorize` em `:240-246`, `cancelNote` em `:303-308`, `paymentsService` em `:310-312` e `saleCancellationService` em `:314-318`;
  - `createWorld` devolve `actor.accountId`;
  - `seedMember(db, { accountId, companyId }, roleLabel, permissions)` em `crm-test-env.ts:136`;
  - `emissionOutcome` (`nfse-rejections.ts:18-22`) aceita REJECTED sem `last_error`.
- [ ] 11. **Quem importa o `nfse-fixtures`:** `Get-ChildItem backend/tests -Recurse -File | Select-String -Pattern 'nfse-fixtures' -List`. Esperado: 25 arquivos (lista da Tarefa 13). Registre a contagem real.
- [ ] 12. **Leitores das 14 tabelas fora de `src/fiscal`:**

```powershell
Get-ChildItem backend/src -Recurse -File | Select-String -Pattern 'accountantXmlDeliveries|companyFiscalCertificate|nfseSeries|nfseTaxProfile|nfseDocuments\b|nfseDps\b|nfsePreviews|nfseEmissionRequests|nfseEvents|nfseTransmissionAttempts|nfseDocumentEvents' -List | Where-Object Path -notmatch '\\fiscal\\'
```

  Esperado:
  - `assistant/fiscal/nfse-followup.service.ts`
  - `assistant/tools/nfse-operations.ts`
  - `companies/companies.service.ts`
  - `jobs/nfse-worker.service.ts`
  - `sales/sale-nfse-cancellation.service.ts`
  - `sales/sales.service.ts`

  Um leitor novo sem contexto: pare.
- [ ] 13. **Assinaturas dos serviços fiscais (para a Tarefa 13):** `Select-String -Path backend/src/fiscal/nfse-preview.service.ts,backend/src/fiscal/nfse-issuance.service.ts,backend/src/fiscal/nfse-document-actions.service.ts,backend/src/fiscal/nfse-readiness.service.ts -Pattern '^\s+async \w+\('`.
  - Registre os métodos públicos cujo 1º parâmetro não é `companyId: string`. Esperados os `*InTx(tx, …)`.
  - Registre também os que recebem outro id no 2º parâmetro (esperados `previews.build(companyId, saleId)` e `issuance.state(companyId, saleId)`).
- [ ] 14. **Como rodar o worker localmente:** em `backend/package.json`, veja se `npm run backend:dev` sobe o worker ou se há um script próprio. Anote.
- [ ] 15. Preencha o "Registro da conferência E0" (parte 2).

---

## Etapa 1: Correções antes do RLS (implantável sozinha, sem migration)

### Tarefa 1: aviso de recusa nas empresas do usuário (R4, T-N12)

**Arquivos:** criar `backend/tests/rls/fiscal-entrypoints.test.ts`; modificar `backend/src/fiscal/nfse-rejections.service.ts`.

- [ ] 1. Teste primeiro:

```ts
// backend/tests/rls/fiscal-entrypoints.test.ts
// Spec RLS 05: pontos de entrada fiscais como gestaonf_app (T-N12 na E1; T-N3 a T-N8 e T-N11 na E3).
import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { NfseRejectionsService } from '../../src/fiscal/nfse-rejections.service.js';
import { appDatabaseOf, seedMember } from '../helpers/crm-test-env.js';
import { createConfirmedSale, createIsolatedDatabase, createWorld, seedEmission } from '../nfse-fixtures.js';
import { asUser } from './context-kit.js';
import { simulateCompanyRls } from './simulated-rls.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
beforeAll(async () => { env = await createIsolatedDatabase('rls_fiscal_entry'); }, 90_000);
afterAll(async () => { await env?.drop(); });

const closedAt = async (id: string) =>
  (await env.db.select({ at: s.nfseEmissionRequests.noticeClosedAt }).from(s.nfseEmissionRequests).where(eq(s.nfseEmissionRequests.id, id)))[0].at;

describe('T-N12 (Spec 05, R4): confirmar aviso de recusa numa rota sem empresa', () => {
  // A rota só tem AccessGuard: o interceptor monta { kind: 'user', companyIds: [] } (tenant-context.interceptor.ts:11). asUser reproduz isso.
  it('o autor confirma o próprio aviso; o aviso fica encerrado', async () => {
    const world = await createWorld(env.db);
    const sale = await createConfirmedSale(env.db, world);
    const { emission } = await seedEmission(env.db, world, sale, { dpsStatus: 'REJECTED', number: 1 });
    for (const table of ['nfse_emission_requests', 'nfse_dps', 'nfse_document_events']) await simulateCompanyRls(env.client, table);
    const rejections = new NfseRejectionsService(appDatabaseOf(env.db));
    await asUser(world.owner, () => rejections.acknowledge(world.owner, 'EMISSION', emission.id));
    expect(await closedAt(emission.id)).not.toBeNull();
  });

  it('o autor que perdeu sales.access recebe 404, nunca 500 (Spec 05, R14)', async () => {
    const world = await createWorld(env.db);
    const member = await seedMember(env.db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['sales.access']);
    const sale = await createConfirmedSale(env.db, world);
    const { emission } = await seedEmission(env.db, world, sale, { dpsStatus: 'REJECTED', number: 1 });
    await env.db.update(s.nfseEmissionRequests).set({ createdByUserId: member }).where(eq(s.nfseEmissionRequests.id, emission.id));
    await env.db.update(s.accountMembers).set({ permissions: [] }).where(eq(s.accountMembers.userId, member));
    const rejections = new NfseRejectionsService(appDatabaseOf(env.db));
    await expect(asUser(member, () => rejections.acknowledge(member, 'EMISSION', emission.id))).rejects.toBeInstanceOf(NotFoundException);
    expect(await closedAt(emission.id)).toBeNull();
  });
});
```

  - Se `seedMember` ou `world.actor.accountId` tiverem outra forma (Tarefa 0, item 10), use a real e registre.
  - Se a permissão de vendas tiver outra chave em `@gestaonf/permissions`, use a de `SALES_ACCESS` (`nfse-rejections.service.ts:14`).
- [ ] 2. Rode: **falha** nos dois casos, com `42501` (`rls_company_context_missing`). Copie a saída para o Registro.
- [ ] 3. Em `nfse-rejections.service.ts`:
  - acrescente `runAsMember` ao import de `permission-resolver.js`, se ainda não estiver;
  - troque `pending` (só as duas primeiras linhas) e `acknowledge` por:

```ts
  /** D15 e R10: vínculos em que o usuário acessa vendas. A rota não tem empresa; é daqui que saem as empresas do contexto (Spec RLS 05, R4). */
  private async salesMemberships(userId: string) {
    return (await resolveMemberships(this.database.db, userId, 'all')).filter(m => denialOf(m.actor, SALES_ACCESS) === null);
  }

  async pending(userId: string, now = new Date()): Promise<{ rejections: NfseRejectionNotice[]; watch: boolean }> {
    const memberships = await this.salesMemberships(userId);
    const companyIds = memberships.map(m => m.actor.companyId);
    if (!companyIds.length) return { rejections: [], watch: false };
    // R10: as leituras de NFS-e e de empresa rodam com essas empresas no contexto.
    return runAsMember(userId, memberships, () => this.pendingIn(userId, companyIds, now));
  }

  /** Idempotente; só o autor, só nas empresas em que ele acessa vendas (R4) e só recusa com desfecho final. Fora disso: 404, sem revelar o recurso. */
  async acknowledge(userId: string, kind: NfseRejectionKind, id: string) {
    const memberships = await this.salesMemberships(userId);
    if (!memberships.length) throw new NotFoundException('Aviso não encontrado.');
    const companyIds = memberships.map(m => m.actor.companyId);
    await runAsMember(userId, memberships, () => this.acknowledgeIn(userId, companyIds, kind, id));
  }

  private async acknowledgeIn(userId: string, companyIds: string[], kind: NfseRejectionKind, id: string) {
    const db = this.database.db;
    const notFound = () => new NotFoundException('Aviso não encontrado.');
    if (kind === 'EMISSION') {
      const mine = and(eq(nfseEmissionRequests.id, id), eq(nfseEmissionRequests.createdByUserId, userId), inArray(nfseEmissionRequests.companyId, companyIds));
      const [owned] = await db.select({ id: nfseEmissionRequests.id }).from(nfseEmissionRequests).where(mine).limit(1);
      const dps = owned ? await db.select({ status: nfseDps.status, lastError: nfseDps.lastError }).from(nfseDps).where(eq(nfseDps.emissionId, id)) : [];
      if (!emissionOutcome(dps).rejected) throw notFound();
      await db.update(nfseEmissionRequests).set({ noticeClosedAt: sql`coalesce(${nfseEmissionRequests.noticeClosedAt}, now())` }).where(mine);
      return;
    }
    const mine = and(eq(nfseDocumentEvents.id, id), eq(nfseDocumentEvents.createdByUserId, userId), inArray(nfseDocumentEvents.companyId, companyIds));
    const [event] = await db.select({ status: nfseDocumentEvents.status, lastError: nfseDocumentEvents.lastError }).from(nfseDocumentEvents).where(mine).limit(1);
    if (!event || !cancellationOutcome(event.status, event.lastError).rejected) throw notFound();
    await db.update(nfseDocumentEvents).set({ noticeClosedAt: sql`coalesce(${nfseDocumentEvents.noticeClosedAt}, now())` }).where(mine);
  }
```

  O corpo de `pendingIn` e o de `close` não mudam. Confira que o corpo novo do `acknowledge` repete as condições de `:73-91` (autor e desfecho), só com o filtro de empresa a mais.
- [ ] 4. Rode o T-N12: verde. Rode também os testes de avisos de recusa (`Get-ChildItem backend/tests -Recurse -File | Select-String -Pattern 'my-rejections|NfseRejectionsService|acknowledge\(' -List`, esperados casos em `nfse-production.test.ts`): verdes, com as mesmas respostas.

- [ ] 5. **T-N12, filtro por empresa** (acrescentado no checkpoint E0+E1; nasce verde com o código da E1). No mesmo arquivo; `and` entra no import de `drizzle-orm`:

```ts
describe('T-N12 (Spec 05, R4 e R14): filtro por empresa com acesso a vendas', () => {
  /** Autor com vendas em X e em Y (contas diferentes; a permissão é por conta), dono do aviso de Y. */
  async function authorInTwo() {
    const x = await createWorld(env.db), y = await createWorld(env.db);
    const member = await seedMember(env.db, { accountId: y.actor.accountId, companyId: y.company }, 'COLLABORATOR', ['sales.access']);
    await env.db.insert(s.companyUsers).values({ companyId: x.company, userId: member, role: 'COLLABORATOR' });
    await env.db.insert(s.accountMembers).values({ accountId: x.actor.accountId, userId: member, roleLabel: 'COLLABORATOR', permissions: ['sales.access'] });
    const sale = await createConfirmedSale(env.db, y);
    const { emission } = await seedEmission(env.db, y, sale, { dpsStatus: 'REJECTED', number: 1 });
    await env.db.update(s.nfseEmissionRequests).set({ createdByUserId: member }).where(eq(s.nfseEmissionRequests.id, emission.id));
    for (const table of ['nfse_emission_requests', 'nfse_dps', 'nfse_document_events']) await simulateCompanyRls(env.client, table);
    return { x, y, member, emission };
  }
  const acknowledge = (member: string, id: string) => asUser(member, () => new NfseRejectionsService(appDatabaseOf(env.db)).acknowledge(member, 'EMISSION', id));
  const expect404 = async (member: string, id: string) => {
    await expect(acknowledge(member, id)).rejects.toBeInstanceOf(NotFoundException);
    expect(await closedAt(id)).toBeNull();
  };

  it('controle: com vendas em X e Y, o autor confirma o aviso de Y', async () => {
    const { member, emission } = await authorInTwo();
    await acknowledge(member, emission.id);
    expect(await closedAt(emission.id)).not.toBeNull();
  });
  it('(i) perde sales.access em Y e mantém em X: 404', async () => {
    const { y, member, emission } = await authorInTwo();
    await env.db.update(s.accountMembers).set({ permissions: [] }).where(and(eq(s.accountMembers.accountId, y.actor.accountId), eq(s.accountMembers.userId, member)));
    await expect404(member, emission.id);
  });
  it('(ii) perde o vínculo com Y (company_users removido) e mantém X: 404', async () => {
    const { y, member, emission } = await authorInTwo();
    await env.db.delete(s.companyUsers).where(and(eq(s.companyUsers.companyId, y.company), eq(s.companyUsers.userId, member)));
    await expect404(member, emission.id);
  });
  it('(iii) usuário travado pela cobrança (nenhuma empresa operacional): 404, como o pending(), que já esconde o aviso', async () => {
    const { x, y, member, emission } = await authorInTwo();
    // Torne X e Y não operacionais pelo mesmo meio de billing-access-equivalence.test.ts (company_plans ou accounts.status); registre o meio.
    await expect404(member, emission.id);
  });
});
```

  - Se `company_users` exigir outras colunas ou `role` tiver outro valor, copie de `seedMember` (`crm-test-env.ts:136-146`) e registre.

### Tarefa 2: `nfseWorkerOf` e `next_action_at` na empresa (R3 parcial, B1, T-N2)

**Arquivos:** criar `backend/tests/rls/nfse-worker-system.test.ts`; modificar `backend/tests/nfse-fixtures.ts`, `backend/src/jobs/nfse-worker.service.ts` e os 9 pontos da Tarefa 0, item 9.

- [ ] 1. Em `nfse-fixtures.ts`, acrescente o helper. Por enquanto ele usa o construtor atual, de 4 argumentos; a Tarefa 3 o completa.

```ts
/** Worker de NFS-e como em produção: processamento como gestaonf_app, no contexto que o próprio worker dá (Spec RLS 01, R25; Spec RLS 05, R1 a R3). */
export function nfseWorkerOf(db: TestDb, services: { processor: NfseProcessorService; events: NfseEventProcessorService }, cancellation: SaleNfseCancellationService) {
  return new NfseWorkerService(appDatabaseOf(db), services.processor, services.events, cancellation);
}
```

  Acrescente os imports que faltarem (`NfseWorkerService`, `NfseProcessorService`, `NfseEventProcessorService` e `SaleNfseCancellationService`).
- [ ] 2. Troque os 9 pontos da Tarefa 0, item 9:
  - `nfse-production.test.ts`: `new NfseWorkerService(services.database, services.processor, services.events, saleCancellationService(X))` passa a `nfseWorkerOf(X, services, saleCancellationService(X))`, onde `X` é o banco do caso (`wdb` em `:673`, `db` nos outros);
  - `nfse-sale-auto-cancel.test.ts:392`: `nfseWorkerOf(db, services, cancellation)`;
  - `billing-enforcement-nero-workers.test.ts:441`: `workerOf` passa a chamar `nfseWorkerOf(<banco do arquivo>, services, …)`, com o mesmo cancelamento de hoje;
  - `links-entrypoints.test.ts:66`: `nfseWorkerOf(env.db, { processor: processor as unknown as NfseProcessorService, events: { process: record('DONE') } as unknown as NfseEventProcessorService }, { apply: record('DONE') } as unknown as SaleNfseCancellationService)`. O import de `NfseWorkerService` sai, se ficar sem uso.

  Rode os 4 arquivos: verdes. Hoje o worker deles passa do admin ao app. Na E1 as tabelas fiscais ainda não têm RLS, e o worker só grava `next_action_at`. Se algum caso falhar, pare e registre: é sinal de um caminho do worker sem contexto que a Spec não listou.
- [ ] 3. Teste primeiro (T-N2, sem a parte da I7, que entra na Tarefa 12):

```ts
// backend/tests/rls/nfse-worker-system.test.ts
// Spec RLS 05: worker de NFS-e com RLS nas tabelas fiscais (T-N1, T-N2 e T-N10).
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import type { NfseEventProcessorService } from '../../src/fiscal/nfse-event-processor.service.js';
import type { NfseProcessorService } from '../../src/fiscal/nfse-processor.service.js';
import type { SaleNfseCancellationService } from '../../src/sales/sale-nfse-cancellation.service.js';
import { recordAppQueries } from '../helpers/crm-test-env.js';
import { createConfirmedSale, createIsolatedDatabase, createWorld, fiscalServices, nfseWorkerOf, saleCancellationService, seedCancellationEvent, seedEmission } from '../nfse-fixtures.js';
import { simulateCompanyRls } from './simulated-rls.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
beforeAll(async () => { env = await createIsolatedDatabase('rls_nfse_worker'); }, 90_000);
afterAll(async () => { await env?.drop(); });

const FISCAL_RLS = ['nfse_dps', 'nfse_document_events', 'nfse_documents', 'nfse_events', 'nfse_emission_requests'];
const protect = async () => { for (const table of FISCAL_RLS) await simulateCompanyRls(env.client, table); };

describe('T-N2 (Spec 05, R3): UNKNOWN reagenda a reconciliação na empresa', () => {
  it('DPS e evento em UNKNOWN ganham next_action_at; o outbox fica PENDING sem o erro genérico', async () => {
    const w = await createWorld(env.db);
    const sale = await createConfirmedSale(env.db, w);
    const { dps } = await seedEmission(env.db, w, sale, { dpsStatus: 'UNKNOWN', number: 1 });
    const { document } = await seedEmission(env.db, w, sale, { dpsStatus: 'AUTHORIZED', number: 2 });
    const event = await seedCancellationEvent(env.db, w, document!.id, 'UNKNOWN');
    const jobs = await env.db.insert(s.integrationOutbox).values([
      { topic: 'nfse.process', aggregateId: dps.id, payload: { companyId: w.company, dpsId: dps.id } },
      { topic: 'nfse.event', aggregateId: event.id, payload: { companyId: w.company, eventId: event.id } },
    ]).returning({ id: s.integrationOutbox.id });
    await protect();
    const unknown = vi.fn(async () => 'UNKNOWN' as const);
    const worker = nfseWorkerOf(env.db, { processor: { process: unknown } as unknown as NfseProcessorService,
      events: { process: unknown } as unknown as NfseEventProcessorService }, {} as SaleNfseCancellationService);
    const before = Date.now();
    await worker.dispatchOne();
    await worker.dispatchOne();
    expect(unknown).toHaveBeenCalledTimes(2);
    const [d] = await env.db.select({ at: s.nfseDps.nextActionAt }).from(s.nfseDps).where(eq(s.nfseDps.id, dps.id));
    const [e] = await env.db.select({ at: s.nfseDocumentEvents.nextActionAt }).from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.id, event.id));
    expect(d.at?.getTime()).toBeGreaterThan(before);
    expect(e.at?.getTime()).toBeGreaterThan(before);
    const states = await env.db.select({ state: s.integrationOutbox.state, lastError: s.integrationOutbox.lastError })
      .from(s.integrationOutbox).where(inArray(s.integrationOutbox.id, jobs.map((j) => j.id)));
    expect(states).toEqual([{ state: 'PENDING', lastError: null }, { state: 'PENDING', lastError: null }]);
  });
});
```

  Os imports ainda sem uso (`randomUUID`, `recordAppQueries`, `fiscalServices` e `saleCancellationService`) servem à Tarefa 3. Se o lint reclamar, acrescente-os só lá.
- [ ] 4. Rode: **falha**. `next_action_at` fica nulo e o outbox fica com "Processamento fiscal pendente. Consulte o recurso fiscal." (o `catch` de `:123-128` engoliu o `42501`). Registre.
- [ ] 5. Em `nfse-worker.service.ts`, troque as linhas `:121-122` por:

```ts
      // B1 (Spec RLS 05, R3): o reagendamento da reconciliação grava em tabela fiscal; roda no contexto de job da empresa da linha.
      if (result === 'UNKNOWN') await inCompany(companyId, async () => {
        const nextActionAt = retry ? new Date(Date.now() + delay) : null;
        if (job.topic === 'nfse.event') await this.database.db.update(nfseDocumentEvents).set({ nextActionAt })
          .where(and(eq(nfseDocumentEvents.companyId, companyId), eq(nfseDocumentEvents.id, String(job.payload.eventId)), eq(nfseDocumentEvents.status, 'UNKNOWN')));
        else await this.database.db.update(nfseDps).set({ nextActionAt })
          .where(and(eq(nfseDps.companyId, companyId), eq(nfseDps.id, String(job.payload.dpsId)), eq(nfseDps.status, 'UNKNOWN')));
      });
```

  Os filtros, os valores e a ordem (depois do UPDATE do outbox) são os de hoje.
- [ ] 6. Rode o T-N2 e os 4 arquivos do passo 2: verdes.

### Tarefa 3: outbox e alertas no `system` (R1, R2, R3, T-N1)

**Arquivos:** criar `backend/src/jobs/nfse-outbox.ts` e `backend/src/fiscal/nfse-alert-candidates.ts`; modificar `nfse-worker.service.ts`, `worker.module.ts`, `tests/nfse-fixtures.ts` (`nfseWorkerOf`), `tests/rls/source-rules.test.ts` e `nfse-worker-system.test.ts`.

- [ ] 1. Teste primeiro, em `nfse-worker-system.test.ts`:

```ts
describe('T-N1 (Spec 05, R1 e R2): claim e alertas no system', () => {
  it('a varredura acha A e B com RLS nas tabelas fiscais; cada descarte fica na sua empresa; a FAILED concluída é encerrada', async () => {
    const seeded: Array<{ company: string; unknown: string; ready: string; doneJob: string }> = [];
    let first: Awaited<ReturnType<typeof createWorld>> | undefined;
    for (const _ of [1, 2]) {
      const w = await createWorld(env.db);
      first ??= w;
      const sale = await createConfirmedSale(env.db, w);
      const { dps: unknown } = await seedEmission(env.db, w, sale, { dpsStatus: 'UNKNOWN', number: 1 }); // DPS_UNKNOWN_EXHAUSTED (next_action_at nulo)
      const { dps: ready } = await seedEmission(env.db, w, sale, { dpsStatus: 'READY', number: 2 });     // descarte D14
      const { dps: done } = await seedEmission(env.db, w, sale, { dpsStatus: 'AUTHORIZED', number: 3 }); // FAILED que deve ser encerrada
      const [, doneJob] = await env.db.insert(s.integrationOutbox).values([
        { topic: 'nfse.process', aggregateId: ready.id, state: 'FAILED', payload: { companyId: w.company, dpsId: ready.id } },
        { topic: 'nfse.process', aggregateId: done.id, state: 'FAILED', payload: { companyId: w.company, dpsId: done.id } },
      ]).returning({ id: s.integrationOutbox.id });
      seeded.push({ company: w.company, unknown: unknown.id, ready: ready.id, doneJob: doneJob.id });
    }
    await protect();
    const worker = nfseWorkerOf(env.db, fiscalServices(env.db, first!), saleCancellationService(env.db));
    const alerts = await worker.scanAlerts(new Date());
    const companies = seeded.map((x) => x.company).sort();
    expect(alerts.filter((a) => a.condition === 'DPS_UNKNOWN_EXHAUSTED').map((a) => a.companyId).sort()).toEqual(companies);
    const ready = await env.db.select({ status: s.nfseDps.status, companyId: s.nfseDps.companyId }).from(s.nfseDps)
      .where(inArray(s.nfseDps.id, seeded.map((x) => x.ready)));
    expect(ready.map((r) => r.status)).toEqual(['REJECTED', 'REJECTED']);
    expect(ready.map((r) => r.companyId).sort()).toEqual(companies);
    const done = await env.db.select({ state: s.integrationOutbox.state }).from(s.integrationOutbox)
      .where(inArray(s.integrationOutbox.id, seeded.map((x) => x.doneJob)));
    expect(done.map((r) => r.state)).toEqual(['COMPLETED', 'COMPLETED']);
  });

  it('o claim e as transições do outbox não passam pelo app', async () => {
    const w = await createWorld(env.db);
    const [job] = await env.db.insert(s.integrationOutbox).values({ topic: 'nfse.archive', payload: { companyId: w.company, documentId: randomUUID() } })
      .returning({ id: s.integrationOutbox.id });
    const archive = vi.fn(async () => undefined);
    const worker = nfseWorkerOf(env.db, { processor: { archive } as unknown as NfseProcessorService, events: {} as NfseEventProcessorService },
      {} as SaleNfseCancellationService);
    const recorder = recordAppQueries(env.db);
    try { await worker.dispatchOne(); } finally { recorder.stop(); }
    expect(archive).toHaveBeenCalledWith(w.company, expect.any(String));
    expect(recorder.queries.filter((q) => /integration_outbox/.test(q.query))).toEqual([]);
    const [row] = await env.db.select({ state: s.integrationOutbox.state }).from(s.integrationOutbox).where(eq(s.integrationOutbox.id, job.id));
    expect(row.state).toBe('COMPLETED');
  });
});
```

  - Se o estado do descarte não for `REJECTED`, use o de `nfse-processor.service.ts:57` (Tarefa 0, item 8) e registre.
  - Se `recordAppQueries` expuser o texto noutro campo, use o real (`crm-test-env.ts:35`).
- [ ] 1b. **T-N1, seis condições em A e B** (acrescentado no checkpoint E0+E1; modelo do Revisor). Dentro do `describe('T-N1 …')`:

```ts
  it('as cinco condições de alerta e o descarte em A e B; o claim pega A e B; o app não toca o outbox', async () => {
    const companies: string[] = [], archiveJobs: string[] = [];
    for (const _ of [1, 2]) {
      const w = await createWorld(env.db); companies.push(w.company);
      const sale = await createConfirmedSale(env.db, w);
      await seedEmission(env.db, w, sale, { dpsStatus: 'UNKNOWN', number: 1 });                        // DPS_UNKNOWN_EXHAUSTED e DPS_STALE
      const { dps: ready } = await seedEmission(env.db, w, sale, { dpsStatus: 'READY', number: 2 });  // descarte D14 (e DPS_STALE)
      const { document } = await seedEmission(env.db, w, sale, { dpsStatus: 'AUTHORIZED', number: 3 });
      await seedCancellationEvent(env.db, w, document!.id, 'UNKNOWN');                                // EVENT_STALE
      const { document: d2 } = await seedEmission(env.db, w, sale, { dpsStatus: 'AUTHORIZED', number: 4 });
      const registered = await seedCancellationEvent(env.db, w, d2!.id, 'REGISTERED');
      await env.client`update nfse_document_events set cancel_sale = true, sale_effect = null, processed_at = now() where id = ${registered.id}`; // SALE_EFFECT_STUCK
      await env.client`insert into integration_outbox (topic, aggregate_id, state, payload)
        values ('nfse.process', ${ready.id}, 'FAILED', ${JSON.stringify({ companyId: w.company, dpsId: ready.id })}::jsonb)`;  // OUTBOX_FAILED
      const [job] = await env.client`insert into integration_outbox (topic, payload)
        values ('nfse.archive', ${JSON.stringify({ companyId: w.company, documentId: document!.id })}::jsonb) returning id`;
      archiveJobs.push(job.id);
    }
    await protect();
    const discarded: string[] = [], archived: string[] = [];
    const processor = { discardUnsentDps: async (company: string) => { discarded.push(company); }, archive: async (company: string) => { archived.push(company); } };
    const worker = nfseWorkerOf(env.db, { processor: processor as unknown as NfseProcessorService, events: {} as NfseEventProcessorService }, {} as SaleNfseCancellationService);
    const recorder = recordAppQueries(env.db);
    let alerts: Awaited<ReturnType<typeof worker.scanAlerts>>;
    try {
      alerts = await worker.scanAlerts(new Date(Date.now() + 3_600_000));
      await worker.dispatchOne(); await worker.dispatchOne();
    } finally { recorder.stop(); }
    const sorted = [...companies].sort();
    const by = (condition: string) => [...new Set(alerts.filter((a) => a.condition === condition).map((a) => a.companyId))].sort();
    for (const condition of ['DPS_UNKNOWN_EXHAUSTED', 'DPS_STALE', 'EVENT_STALE', 'OUTBOX_FAILED', 'SALE_EFFECT_STUCK']) expect(by(condition), condition).toEqual(sorted);
    expect([...discarded].sort()).toEqual(sorted);
    expect([...archived].sort()).toEqual(sorted);
    expect(recorder.queries.filter((q) => /integration_outbox/.test(q.query))).toEqual([]);
    const rows = await env.client`select state, attempts from integration_outbox where id = any(${archiveJobs}::uuid[])`;
    expect(rows.map((r) => ({ state: r.state, attempts: r.attempts }))).toEqual([{ state: 'COMPLETED', attempts: 1 }, { state: 'COMPLETED', attempts: 1 }]);
  });
```

  - Nasce verde com o código da E1 (RLS simulado). Ele vale contra as policies reais da M na Tarefa 10, passo 6, e, com o processor real como app, na Tarefa 13 (L1).
  - Se a assinatura de `discardUnsentDps` ou `archive` for outra, siga a do `nfse-worker.service.ts` e registre.
- [ ] 2. Rode: **falha**. O primeiro caso dá `42501` no UPDATE do outbox com EXISTS (`:60-64`). No segundo, o gravador acha `integration_outbox`. Registre.
- [ ] 3. Crie:

```ts
// backend/src/jobs/nfse-outbox.ts
import { Inject, Injectable } from '@nestjs/common';
import { integrationOutbox, nfseDocumentEvents, nfseDocuments, nfseDps } from '@gestaonf/database/schema';
import { and, asc, eq, exists, inArray, lt, lte, or } from 'drizzle-orm';
import { SystemDatabaseService } from '../database/system-database.service.js';

const NFSE_TOPICS = ['nfse.process', 'nfse.archive', 'nfse.event', 'nfse.sale_cancel'];
/** Item PUBLISHED sem conclusão há mais que isso volta a ser reivindicável (worker que caiu no meio). */
const STALE_PUBLISHED_MS = 240_000;

export type NfseOutboxJob = typeof integrationOutbox.$inferSelect;
export type NfseOutboxSettlement = Pick<typeof integrationOutbox.$inferInsert, 'state'>
  & Partial<Pick<typeof integrationOutbox.$inferInsert, 'availableAt' | 'completedAt' | 'lastError'>>;

/**
 * Estado do outbox `nfse.*` (Spec RLS 05, R1; exceção 1 da Mestra). O claim e as transições atravessam empresas, por isso rodam no
 * pool system (allowlist do F2). Quem processa é o app, no contexto de job da empresa do payload (R25 da 01). Contrato com a 09b: Spec 05, §10.
 */
@Injectable()
export class NfseOutbox {
  constructor(@Inject(SystemDatabaseService) private readonly system: SystemDatabaseService) {}

  claimNext(now = new Date()): Promise<NfseOutboxJob | null> {
    return this.system.db.transaction(async (tx) => {
      const [next] = await tx.select().from(integrationOutbox).where(and(inArray(integrationOutbox.topic, NFSE_TOPICS), or(
        and(eq(integrationOutbox.state, 'PENDING'), lte(integrationOutbox.availableAt, now)),
        and(eq(integrationOutbox.state, 'PUBLISHED'), lt(integrationOutbox.publishedAt, new Date(now.getTime() - STALE_PUBLISHED_MS))),
      ))).orderBy(asc(integrationOutbox.createdAt)).for('update', { skipLocked: true }).limit(1);
      if (!next) return null;
      const [claimed] = await tx.update(integrationOutbox).set({ state: 'PUBLISHED', attempts: next.attempts + 1, publishedAt: now, lastError: null })
        .where(eq(integrationOutbox.id, next.id)).returning();
      return claimed;
    });
  }

  async settle(id: string, change: NfseOutboxSettlement) {
    await this.system.db.update(integrationOutbox).set(change).where(eq(integrationOutbox.id, id));
  }

  /** Ciclo de vida da FAILED: a reconciliação cria tarefa nova; a antiga é encerrada quando o recurso chega ao destino final (last_error preservado). */
  async completeFinishedFailures(now: Date) {
    const db = this.system.db;
    const aggregate = integrationOutbox.aggregateId;
    await db.update(integrationOutbox).set({ state: 'COMPLETED', completedAt: now }).where(and(eq(integrationOutbox.state, 'FAILED'), or(
      and(eq(integrationOutbox.topic, 'nfse.process'), exists(db.select({ id: nfseDps.id }).from(nfseDps).where(and(eq(nfseDps.id, aggregate), inArray(nfseDps.status, ['AUTHORIZED', 'REJECTED']))))),
      and(eq(integrationOutbox.topic, 'nfse.event'), exists(db.select({ id: nfseDocumentEvents.id }).from(nfseDocumentEvents).where(and(eq(nfseDocumentEvents.id, aggregate), inArray(nfseDocumentEvents.status, ['REGISTERED', 'REJECTED']))))),
      and(eq(integrationOutbox.topic, 'nfse.archive'), exists(db.select({ id: nfseDocuments.id }).from(nfseDocuments).where(and(eq(nfseDocuments.id, aggregate), eq(nfseDocuments.archiveStatus, 'ARCHIVED'))))),
    )));
  }
}
```

  Confira linha a linha contra `nfse-worker.service.ts:60-64` e `:100-105`. Os predicados têm de ser idênticos.
- [ ] 4. Crie:

```ts
// backend/src/fiscal/nfse-alert-candidates.ts
import { Inject, Injectable } from '@nestjs/common';
import { integrationOutbox, nfseDocumentEvents, nfseDps } from '@gestaonf/database/schema';
import { and, asc, desc, eq, isNull, like, lt, sql } from 'drizzle-orm';
import { SystemDatabaseService } from '../database/system-database.service.js';
import { statusIn } from './company-fiscal-lock.js';
import { DPS_IN_PROGRESS, EVENT_IN_PROGRESS } from './sale-fiscal-state.js';

// Spec §9 (NFS-e): pendência parada há mais de 30 minutos; teto por condição para não inundar o log.
export const ALERT_STALE_AFTER_MS = 30 * 60_000;
export const ALERT_SCAN_LIMIT = 200;

/**
 * Varredura dos alertas do worker de NFS-e (Spec RLS 05, R2; exceção 6 da Mestra). Atravessa empresas, por isso roda no pool
 * system (allowlist do F2). Só lê: o descarte D14 e qualquer escrita fiscal ficam no app, item a item, no contexto da empresa.
 */
@Injectable()
export class NfseAlertCandidates {
  constructor(@Inject(SystemDatabaseService) private readonly system: SystemDatabaseService) {}

  async scan(now: Date) {
    const db = this.system.db;
    const cutoff = new Date(now.getTime() - ALERT_STALE_AFTER_MS);
    // Os predicados de status usam `statusIn` (literais): só assim o plano genérico usa os índices parciais da 0069.
    const [exhausted, staleDps, staleEvents, failed, discardable, stuckSaleEffects] = await Promise.all([
      db.select({ id: nfseDps.id, companyId: nfseDps.companyId }).from(nfseDps).where(and(eq(nfseDps.status, 'UNKNOWN'), isNull(nfseDps.nextActionAt))).limit(ALERT_SCAN_LIMIT),
      db.select({ id: nfseDps.id, companyId: nfseDps.companyId }).from(nfseDps).where(and(statusIn(nfseDps.status, DPS_IN_PROGRESS), lt(nfseDps.updatedAt, cutoff))).limit(ALERT_SCAN_LIMIT),
      db.select({ id: nfseDocumentEvents.id, companyId: nfseDocumentEvents.companyId }).from(nfseDocumentEvents).where(and(statusIn(nfseDocumentEvents.status, EVENT_IN_PROGRESS), lt(nfseDocumentEvents.updatedAt, cutoff))).limit(ALERT_SCAN_LIMIT),
      db.select({ id: integrationOutbox.id, topic: integrationOutbox.topic, payload: integrationOutbox.payload }).from(integrationOutbox).where(and(like(integrationOutbox.topic, 'nfse.%'), eq(integrationOutbox.state, 'FAILED'))).orderBy(desc(integrationOutbox.createdAt)).limit(ALERT_SCAN_LIMIT),
      db.select({ dpsId: nfseDps.id, companyId: nfseDps.companyId, lastError: nfseDps.lastError }).from(integrationOutbox)
        .innerJoin(nfseDps, eq(nfseDps.id, integrationOutbox.aggregateId))
        .where(and(eq(integrationOutbox.topic, 'nfse.process'), eq(integrationOutbox.state, 'FAILED'), statusIn(nfseDps.status, ['RESERVED', 'READY']), isNull(nfseDps.sentAt)))
        .orderBy(asc(integrationOutbox.createdAt)).limit(ALERT_SCAN_LIMIT),
      // Efeito na venda pendente há mais de 30 min (Spec Configurações RF1.8). Literais no predicado para usar o índice parcial da 0073.
      db.select({ id: nfseDocumentEvents.id, companyId: nfseDocumentEvents.companyId }).from(nfseDocumentEvents)
        .where(and(sql`${nfseDocumentEvents.cancelSale}`, statusIn(nfseDocumentEvents.status, ['REGISTERED']), isNull(nfseDocumentEvents.saleEffect), lt(nfseDocumentEvents.processedAt, cutoff)))
        .limit(ALERT_SCAN_LIMIT),
    ]);
    return { exhausted, staleDps, staleEvents, failed, discardable, stuckSaleEffects };
  }
}
```

  Confira linha a linha contra `nfse-worker.service.ts:66-79`. Se `statusIn` exigir o tipo do `db` do app, ajuste só o tipo e registre.
- [ ] 5. Em `nfse-worker.service.ts`:
  - **imports:** saem `integrationOutbox`, `nfseDocuments`, `asc`, `desc`, `exists`, `inArray`, `isNull`, `like`, `lt`, `lte`, `or`, `sql`, `statusIn`, `DPS_IN_PROGRESS` e `EVENT_IN_PROGRESS`. Entram `NfseOutbox` (`./nfse-outbox.js`) e `NfseAlertCandidates` (`../fiscal/nfse-alert-candidates.js`). Ficam `and`, `eq`, `nfseDocumentEvents` e `nfseDps`;
  - **constantes:** saem `ALERT_STALE_AFTER_MS` e `ALERT_SCAN_LIMIT` (foram para `nfse-alert-candidates.ts`). O comentário fica: `// Spec §9: varredura a cada 5 minutos (prazo de 30 min e teto em nfse-alert-candidates.ts).`;
  - **construtor:** acrescente, **no fim**, `@Inject(NfseOutbox) private readonly outbox: NfseOutbox, @Inject(NfseAlertCandidates) private readonly candidates: NfseAlertCandidates`;
  - **`scanAlerts`:** troque o começo, até a l.79, por:

```ts
  async scanAlerts(now = new Date()): Promise<OperatorAlert[]> {
    // R2 (Spec RLS 05): a varredura atravessa empresas e roda no system; o descarte abaixo continua por item, no contexto da empresa.
    await this.outbox.completeFinishedFailures(now);
    const { exhausted, staleDps, staleEvents, failed, discardable, stuckSaleEffects } = await this.candidates.scan(now);
```

    Daí em diante (o laço D14 de `:80-81` até o `return fresh`), nada muda;
  - **`dispatchOne`:** troque o claim (`:100-105`) por:

```ts
    // R1 (Spec RLS 05): o claim atravessa empresas e fica no system; o processamento roda no app, no contexto da empresa da linha (R25).
    const job = await this.outbox.claimNext();
```

  - os dois `this.database.db.update(integrationOutbox).set(X).where(eq(integrationOutbox.id, job.id))` (`:119-120` e `:126-128`) passam a `this.outbox.settle(job.id, X)`, com o **mesmo** `X`;
  - o bloco da Tarefa 2 (`next_action_at` em `inCompany`) e o resto não mudam.
- [ ] 6. `nfse-fixtures.ts`, `nfseWorkerOf`:

```ts
export function nfseWorkerOf(db: TestDb, services: { processor: NfseProcessorService; events: NfseEventProcessorService }, cancellation: SaleNfseCancellationService) {
  const system = new SystemDatabaseService(roleClientsOf(db).systemClient);
  return new NfseWorkerService(appDatabaseOf(db), services.processor, services.events, cancellation, new NfseOutbox(system), new NfseAlertCandidates(system));
}
```

  Acrescente os imports (`SystemDatabaseService`, `roleClientsOf`, `NfseOutbox` e `NfseAlertCandidates`).
- [ ] 7. `worker.module.ts`: acrescente `NfseOutbox` e `NfseAlertCandidates` em `providers`, com os imports.
- [ ] 8. `source-rules.test.ts`, `SYSTEM_ALLOWLIST`:

```ts
  'src/jobs/nfse-outbox.ts',                 // claim e estado do outbox de NFS-e (Spec RLS 05, R1)
  'src/fiscal/nfse-alert-candidates.ts',     // varredura de alertas de NFS-e (Spec RLS 05, R2)
```

- [ ] 9. Rode:
  - `nfse-worker-system.test.ts` (T-N1 e T-N2);
  - `source-rules.test.ts`;
  - `links-entrypoints.test.ts` (R25 do worker: os 4 tópicos continuam no contexto da empresa da linha);
  - `nfse-production.test.ts`, `nfse-sale-auto-cancel.test.ts` e `billing-enforcement-nero-workers.test.ts`.

  Todos verdes. Nos testes de alerta de `nfse-production.test.ts`, as ocorrências e o log `nfse_operator_alert` têm de ser os mesmos de antes.
- [ ] 10. `npm run backend:typecheck`. Leia o `nfse-worker.service.ts` final e confirme:
  - nenhum `this.database.db` fora de `inCompany`;
  - nenhum `integrationOutbox` no arquivo.

### Tarefa 4: fechamento da E1
- [ ] 1. `npm run backend:test` (suíte inteira, sem a M). Na E1, nenhuma tabela fiscal tem RLS de verdade. Uma falha nova é regressão da E1: pare e registre.
- [ ] 2. `npm run backend:typecheck` e `npm run db:check` (sem mudança de schema).
- [ ] 3. Smoke local do worker, pelo modo anotado na Tarefa 0, item 14, por dois ciclos de varredura (cerca de 10 minutos):
  - log sem `nfse_worker_failed`;
  - o worker sobe com a injeção nova (`NfseOutbox` e `NfseAlertCandidates`).
- [ ] 4. **Checkpoint E1 com o Revisor.** Envie:
  - a Spec, o Plan e a lista de arquivos;
  - as falhas vermelhas de T-N12, T-N2 e T-N1 e as saídas verdes;
  - o diff de `nfse-worker.service.ts`.

  Só siga com ✅ Aprovado.
- [ ] 5. **Fase A em produção (pelo Pedro; checklist na parte 2):** commit e push da E1, sem migration. Depois, verificação pelos logs.

  A E2 pode seguir localmente antes da fase A, mas **a fase B em produção exige a fase A publicada**.

---

> **Numeração:** as Tarefas 5 a 7 não existem. A numeração continua na Tarefa 8 para manter as referências cruzadas deste Plan.

---

## Etapa 2: RLS nas 14 tabelas (migration M)

### Tarefa 8: seed fiscal (A e B nas 14 tabelas, mais o volume)

**Arquivo:** criar `backend/tests/rls/fiscal-seed.ts`.

- [ ] 1. `seedFiscal(env)` cria A e B com `createWorld` (dois mundos, cada um com conta, série e certificado gravados pelo admin).
  - Para cada empresa, roda os fluxos de produto como `gestaonf_app`, no contexto de usuário da empresa: `asCompany(w.company, w.owner, …)`, que emula o guard.
  - Os serviços são construídos com `appDatabaseOf(env.db)`. O certificado é o falso de `fiscalServices` (`nfse-fixtures.ts:170-173`), e a SEFIN é o `sefinStub`.
  - Fluxos, em ordem:
    - perfil tributário e uma revisão: `FiscalService.createTaxProfile` e `addTaxRevision` (preenchem `nfse_tax_profiles` e `nfse_tax_profile_revisions`);
    - ajuste do próximo número da série: `FiscalService.editSeries` (preenche `nfse_series_adjustments`, `fiscal.service.ts:147`). Confira na Tarefa 0 o formato de `EditSeriesInput`;
    - venda confirmada (`createConfirmedSale`), prévia e emissão (`previewAndEmit`) e processamento autorizado (`processor.process`, em `asCompany(w.company, null, …)`). Preenchem `nfse_previews`, `nfse_emission_requests`, `nfse_dps`, `nfse_events`, `nfse_transmission_attempts` e `nfse_documents`;
    - pedido de cancelamento e processamento do evento (`cancelNote`, com `events.process` em contexto de job). Preenche `nfse_document_events`;
    - uma segunda venda emitida e deixada em `READY`, sem processar (pendência para o F7 das pendências);
    - entrega manual ao contador: `AccountantXmlDeliveryService.sendManual`, com `emailStack(env.db)` de `accountant-xml-fixtures.ts:16`, como em `accountant-xml-delivery.test.ts`. Preenche `accountant_xml_deliveries`. Se o envio exigir ambiente de produção, use `productionWorld` (`accountant-xml-fixtures.ts:46`) para essa empresa e registre;
    - **por último**, `CertificateService.disable(w.company, w.owner)` real (`certificate.service.ts:215-222`), que grava em `company_fiscal_certificate_events`. Depois, o admin insere de novo um certificado `ACTIVE` (como `createWorld`), para os testes seguintes.
  - A função devolve `{ a, b, worldA, worldB, saleA, saleB, documentA, documentB, eventA, eventB, pendingA }`.
- [ ] 2. Cobertura obrigatória, no fim do arquivo:

```ts
export const FISCAL_TABLES = ['company_fiscal_certificates', 'company_fiscal_certificate_events', 'nfse_series', 'nfse_series_adjustments',
  'nfse_tax_profiles', 'nfse_tax_profile_revisions', 'nfse_dps', 'nfse_previews', 'nfse_emission_requests', 'nfse_documents',
  'nfse_document_events', 'nfse_transmission_attempts', 'nfse_events', 'accountant_xml_deliveries'] as const;

export const FISCAL_MOVIMENTO = ['nfse_events', 'company_fiscal_certificate_events', 'nfse_series_adjustments', 'nfse_tax_profile_revisions'] as const;

export async function assertFiscalCoverage(client: Sql, companies: string[]) {
  for (const table of FISCAL_TABLES) {
    const rows = await client.unsafe(`select company_id::text as id from public."${table}" where company_id = any($1::uuid[]) group by 1`, [companies]);
    expect(rows.map((row) => row.id).sort(), table).toEqual([...companies].sort());
  }
}
```

  - Se a Tarefa 0, item 5, devolveu alguma tabela para FOR ALL, tire-a de `FISCAL_MOVIMENTO` e registre.
  - Se alguma tabela ficar vazia, ache quem grava nela (`Select-String -Path backend/src -Recurse -Pattern 'insert\(<simbolo>\)'`), acrescente a ação de produto e registre.
- [ ] 3. **Volume (F7):** `seedFiscalVolume(client, plan)` usa `cloneRows` (local anotado na Tarefa 0, item 4), numa transação de admin com `set local session_replication_role = replica`, no esquema do volume da 03 e da 04.
  - Para cada empresa: `vol` com `id`, `n` e um código de pedido livre (como na 03). Depois, clona a venda-modelo (cabeçalho de `sales` e `sale_order_codes`) e a árvore da emissão autorizada, cada cópia na sua venda.
  - Regras de troca de colunas, com `remap(c)` = `md5(v.id::text || r.${c}::text)::uuid`:

| Tabela (ordem) | Filtro da linha-modelo `r` | Colunas trocadas |
|---|---|---|
| `sales` | `r.id = <venda da prévia>` | `id: remap(id)`, `order_code: v.code`, `idempotency_key: v.id` |
| `sale_order_codes` | `r.company_id = <empresa> and r.sale_id = <venda da prévia>` | `sale_id: remap(sale_id)`, `order_code: v.code` |
| `nfse_previews` | `r.id = <prévia>` | `id: v.id`, `sale_id: remap(sale_id)`, `request_key: r.request_key \|\| '-' \|\| v.n` |
| `nfse_emission_requests` | `r.preview_id = <prévia>` | `id: remap(id)`, `preview_id: v.id`, `sale_id: remap(sale_id)`, `request_key: … \|\| v.n`, `notice_closed_at: now()` (fecha o aviso; o F7 dos avisos usa as linhas abertas do seed) |
| `nfse_dps` | `r.emission_id = <emissão>` | `id: remap(id)`, `emission_id: remap(emission_id)`, `source_sale_id`: `remap` se não nulo, `dps_number: 100000 + v.n`, `identifier`: o prefixo de `r.identifier` mais o número com 15 dígitos, `request_key: … \|\| v.n` |
| `nfse_documents` | `r.dps_id in (DPS da emissão)` | `id: remap(id)`, `dps_id: remap(dps_id)`, `access_key: left(r.access_key, 23) \|\| lpad(v.n::text, 27, '0')`, `number: (100000 + v.n)::text`, `authorized_at: now() - (v.n % 60) * interval '1 minute'`, `environment: 'PRODUCTION'`, `status: 'AUTHORIZED'` (passo 3c) |
| `nfse_events`, `nfse_transmission_attempts` | `r.dps_id in (…)` | `id: remap`, `dps_id: remap`, `emission_id: remap` (as que existirem) |
| `nfse_document_events` | `r.document_id = <documento>` | `id: remap`, `document_id: remap(document_id)`, `identifier: r.identifier \|\| v.n`, `request_key: … \|\| v.n`, `notice_closed_at: now()` |
| `accountant_xml_deliveries` | `r.company_id = <empresa>` | `id: v.id`, `request_key: … \|\| v.n`, `trigger: 'MANUAL'` (fora do `auto_uq`) |

  - Volumes: A 1500 e B 6000. No fim, `vacuum analyze` nas 14 tabelas, em `sales` e em `sale_order_codes`.
  - Confira em `schema.ts:906-1145` os nomes reais das colunas e as unicidades: identidade da DPS, `environment_identifier_uq`, `key_uq`, `identifier_uq`, `emission_group_uq` e `request_key_uq`. Se uma unicidade recusar a cópia, troque a coluna por uma expressão com `v.n` e registre.
  - As DPS clonadas ficam no estado da modelo (`AUTHORIZED`). Assim, as pendências do volume são só as do seed, como em produção.
  - Uma árvore por venda: `remap(sale_id)` nas cópias é igual ao `remap(id)` da venda clonada (mesmo `v.id`), e as FKs se preservam por construção. Os documentos copiados ficam em PRODUÇÃO e AUTHORIZED no mês corrente (passo 3c), para o F7 do XML medir a distribuição de produção.
- [ ] 3b. **Correção do checkpoint E2** (`fiscal-seed.ts:156-189`, só o volume; o seed, o kit, o T-N9 e o T-N13 não usam o volume). Em `seedFiscalVolume`, troque a criação de `vol` e acrescente, antes do clone de `nfse_previews`:

```ts
      const sale = `(select sale_id from nfse_previews where id = '${previewId}')`;
      await tx`create temp table vol on commit drop as
        select gen_random_uuid() as id, row_number() over (order by x) as n, lpad(x::text, 5, '0') as code from generate_series(10000, 99999) x
        where not exists (select 1 from sale_order_codes o where o.company_id = ${companyId} and o.order_code = lpad(x::text, 5, '0'))
        order by x limit ${copies}`;
      await cloneRows(tx, 'sales', `vol v join sales r on r.id = ${sale}`, { id: remap('id'), order_code: 'v.code', idempotency_key: 'v.id' });
      await cloneRows(tx, 'sale_order_codes', `vol v join sale_order_codes r on r.company_id = '${companyId}' and r.sale_id = ${sale}`,
        { sale_id: remap('sale_id'), order_code: 'v.code' });
```

  Acrescente `sale_id: remap('sale_id')` aos overrides de `nfse_previews` e `nfse_emission_requests`, `source_sale_id: optional('source_sale_id')` ao de `nfse_dps`, e `sales` e `sale_order_codes` ao `vacuum analyze`. Mova a definição de `remap` para antes do uso. Confira: `select sale_id, count(*) from nfse_emission_requests where company_id = A group by 1 having count(*) > 1` não devolve nada. Se uma unicidade de `sales` recusar a cópia, troque a coluna por uma expressão com `v.n` e registre.
- [ ] 3c. **Correção do gate do F7.** Em `seedFiscalVolume`, no `cloneRows` de `nfse_documents`, troque `authorized_at` por `now() - (v.n % 60) * interval '1 minute'` e acrescente `environment: 'PRODUCTION'` e `status: 'AUTHORIZED'`. Confira, só pelo admin, que A tem cerca de 1501 documentos PRODUCTION e AUTHORIZED no mês corrente. Se um CHECK recusar, pare e registre.
- [ ] 4. Teste descartável num banco `createIsolatedDatabase('rls_fiscal_seed')`: `seedFiscal`, `assertFiscalCoverage` e `seedFiscalVolume` ficam verdes em menos de 120 s. Depois, apague o teste.

### Tarefa 9: catálogo, F1 e kit em vermelho (R8)

**Arquivos:** modificar `tests/rls/catalog.ts`, `catalog-check.ts`, `policy-kit.ts` (se `protectedCompanyTables` exigir o rótulo da Spec) e `rls-catalog.test.ts`; criar `tests/rls/fiscal-policies.test.ts`.

- [ ] 1. `catalog.ts`:
  - `PROTECTED` recebe as 10 tabelas do modo `'company'` (R6) e as 4 do modo `'movimento'` (`FISCAL_MOVIMENTO`), com o rótulo `'05'`;
  - o limite fica assim:

```ts
/** M4: ... 39 = 53 (Spec 04) menos as 14 da Spec 05. As de billing seguem pendentes (Spec 10). */
export const PENDING_LIMIT = 39;
```

- [ ] 2. `catalog-check.ts`: acrescente `'nfse_events', 'company_fiscal_certificate_events', 'nfse_series_adjustments', 'nfse_tax_profile_revisions'` à lista que gera `MOVIMENTO_POLICIES` e troque o comentário para "Spec 03 R6, Spec 04 R8 e Spec 05 R6". A Spec 05 não acrescenta nada a `COMPANY_OWNER_DEFINER`.
- [ ] 3. `rls-catalog.test.ts`:
  - a lista esperada de protegidas passa de 46 para 60 (acrescente as 14, em ordem alfabética);
  - acrescente dois casos negativos:
    - `alter policy nfse_events_app on nfse_events using (true)` → `['policy fora da R6: nfse_events_app']`;
    - `create policy nfse_dps_app_extra on nfse_dps for select to gestaonf_app using (true)` → `['policies diferentes de _app e _system: nfse_dps']`.

    Use os rótulos reais do `catalog-check.ts`, se forem outros.
- [ ] 4. Crie `fiscal-policies.test.ts`:

```ts
// backend/tests/rls/fiscal-policies.test.ts
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextualClient, runWithContext } from '../../src/database/tenant-context.js';
import { roleClientsOf } from '../helpers/crm-test-env.js';
import { createIsolatedDatabase } from '../nfse-fixtures.js';
import { companyContext } from './context-kit.js';
import { FISCAL_MOVIMENTO, FISCAL_TABLES, assertFiscalCoverage, seedFiscal } from './fiscal-seed.js';
import { assertCompanyIsolation, protectedCompanyTables } from './policy-kit.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let seed: Awaited<ReturnType<typeof seedFiscal>>;
beforeAll(async () => {
  env = await createIsolatedDatabase('rls_fiscal_pol');
  seed = await seedFiscal(env);
  await assertFiscalCoverage(env.client, [seed.a, seed.b]);
}, 180_000);
afterAll(async () => { await env?.drop(); });

describe('Spec 05, R6: kit de isolamento nas 14 tabelas', () => {
  it('o kit cobre exatamente as 14 tabelas da 05', () => {
    expect(protectedCompanyTables('05').sort()).toEqual([...FISCAL_TABLES].sort());
  });
  it.each([...FISCAL_TABLES])('%s: leitura, escrita, cópia, sem contexto e system', async (table) => {
    await assertCompanyIsolation(env, table, seed.a, seed.b);
  });
});
```

  - Se `assertCompanyIsolation` exigir o formato `env` de `createTestDatabase`, adapte só a chamada (`{ db, client }`) e registre.
  - Se o kit falhar numa tabela por um motivo diferente do RLS (FK composta, check ou unicidade global na cópia), pare e registre a mensagem. Não adapte o kit.
- [ ] 5. **T-N9 (imutabilidade)**, no mesmo arquivo:

```ts
describe('T-N9 (Spec 05, R6): históricos fiscais imutáveis para o app', () => {
  it.each([...FISCAL_MOVIMENTO])('%s: UPDATE e DELETE afetam 0 linhas; a leitura continua', async (table) => {
    const app = contextualClient(roleClientsOf(env.db).appClient);
    await runWithContext(companyContext(seed.a), async () => {
      expect(await app.unsafe(`update public."${table}" set company_id = company_id where company_id = $1 returning 1`, [seed.a])).toHaveLength(0);
      expect(await app.unsafe(`delete from public."${table}" where company_id = $1 returning 1`, [seed.a])).toHaveLength(0);
      expect((await app.unsafe(`select 1 from public."${table}" where company_id = $1`, [seed.a])).length).toBeGreaterThan(0);
    });
  });
});
```

  O INSERT como app já é provado pelo seed (os fluxos de produto gravam nas 4) e pelo kit.
- [ ] 5b. **T-N13 (ON CONFLICT da prévia)**, no mesmo arquivo:

```ts
describe('T-N13 (Spec 05, §1.1): ON CONFLICT DO NOTHING de nfse_previews sob RLS', () => {
  it('repetir (company_id, request_key) em A não grava nem dá 42501', async () => {
    const app = contextualClient(roleClientsOf(env.db).appClient);
    const count = async () => (await env.client.unsafe('select count(*)::int as n from public.nfse_previews where company_id = $1', [seed.a]))[0].n;
    const before = await count();
    await runWithContext(companyContext(seed.a), async () => {
      expect(await app.unsafe(`insert into public.nfse_previews
        select (jsonb_populate_record(null::public.nfse_previews, to_jsonb(p) || jsonb_build_object('id', gen_random_uuid()))).*
        from public.nfse_previews p where p.company_id = $1 limit 1
        on conflict (company_id, request_key) do nothing returning 1`, [seed.a])).toHaveLength(0);
    });
    expect(await count()).toBe(before);
  });
});
```

  `nfse_previews` não tem coluna gerada. Se o seed não deixar prévia em A, pare e registre.
- [ ] 6. Rode `rls-catalog.test.ts` e `fiscal-policies.test.ts`. **Espere falha:**
  - o F1 acusa `protegida sem ENABLE/FORCE` nas 14 tabelas;
  - o kit falha no caso de leitura cruzada;
  - o T-N9 acha linhas afetadas;
  - o T-N13 já passa antes da M (sem RLS não há o que barrar): ele é prova de não regressão, não de vermelho.

  Registre. `rls-pilot-policies.test.ts`, `sales-finance-policies.test.ts` e `crm-policies.test.ts` continuam verdes.

### Tarefa 10: migration M (R6 e R7)

- [ ] 1. `npm run db:generate -w backend/database -- --custom --name=rls_fiscal`. Confira o número (M, Tarefa 0, item 3) e o `when`, que tem de ser maior que o W91.
- [ ] 2. Conteúdo de `backend/database/drizzle/<M>_rls_fiscal.sql`:

```sql
-- Spec RLS 05, R6 e R7. Reversão (Spec 05, 7.4, nível A): NO FORCE e DISABLE ROW LEVEL SECURITY nas 14 tabelas; as policies podem ficar.
-- Modo movimento (só SELECT e INSERT para o app): nfse_events, company_fiscal_certificate_events, nfse_series_adjustments e nfse_tax_profile_revisions.
ALTER TABLE "company_fiscal_certificates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "company_fiscal_certificates" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "company_fiscal_certificates_app" ON "company_fiscal_certificates" AS PERMISSIVE FOR ALL TO "gestaonf_app"
  USING ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[])) WITH CHECK ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "company_fiscal_certificates_system" ON "company_fiscal_certificates" AS PERMISSIVE FOR ALL TO "gestaonf_system" USING (true) WITH CHECK (true);--> statement-breakpoint
```

  - Repita o bloco de 4 comandos, trocando só o nome, para: `nfse_series`, `nfse_tax_profiles`, `nfse_dps`, `nfse_previews`, `nfse_emission_requests`, `nfse_documents`, `nfse_document_events`, `nfse_transmission_attempts` e `accountant_xml_deliveries`.
  - Depois, para cada uma das 4 do modo `movimento`:

```sql
ALTER TABLE "nfse_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "nfse_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "nfse_events_app" ON "nfse_events" AS PERMISSIVE FOR SELECT TO "gestaonf_app"
  USING ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "nfse_events_app_insert" ON "nfse_events" AS PERMISSIVE FOR INSERT TO "gestaonf_app"
  WITH CHECK ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "nfse_events_system" ON "nfse_events" AS PERMISSIVE FOR ALL TO "gestaonf_system" USING (true) WITH CHECK (true);--> statement-breakpoint
```

  - Repita para `company_fiscal_certificate_events`, `nfse_series_adjustments` e `nfse_tax_profile_revisions`. A última linha do arquivo fica sem `--> statement-breakpoint`.
  - Total: **60 comandos** (10 × 4 + 4 × 5). Se a Tarefa 0, item 5, mudou alguma tabela de modo, recalcule e registre.
- [ ] 3. Contagens:
  - `Select-String -Path backend/database/drizzle/<M>_rls_fiscal.sql -Pattern 'CREATE POLICY' | Measure-Object`: **32** (10 × 2 + 4 × 3);
  - `-Pattern 'FORCE ROW'`: **14**;
  - nenhum `INDEX`, `TRIGGER`, `CREATE FUNCTION` nem `DO $$`.
- [ ] 4. `npm run db:migrate` (Docker local) e `npm run db:check`.
- [ ] 5. Rode `rls-catalog.test.ts`, `fiscal-policies.test.ts` (kit e T-N9), `rls-pilot-policies.test.ts`, `sales-finance-policies.test.ts`, `crm-policies.test.ts` e `migrations-owner.test.ts`: verdes.
- [ ] 6. Rode de novo os testes da E1: `fiscal-entrypoints.test.ts` (T-N12) e `nfse-worker-system.test.ts` (T-N1 e T-N2). Agora `simulateCompanyRls` ignora as tabelas já protegidas. Verdes com a M.
- [ ] 7. `npm run backend:typecheck`.
- [ ] 8. **Checkpoint E2 com o Revisor.** Envie a M, o catálogo, a saída do F1, o kit, o T-N9, a cobertura do seed e o Registro. Só siga com ✅ Aprovado.

---

## Etapa 3: Prova de plano, pontos de entrada e suíte fiscal como app

### Tarefa 11: F7 fiscal (R12)

**Arquivos:** criar `tests/rls/fiscal-plans.test.ts` e `plans/fiscal/*.json`.

- [ ] 1. Estrutura igual à de `crm-plans.test.ts` (04):
  - `createIsolatedDatabase('rls_fiscal_plans')`, `seedFiscal` e `seedFiscalVolume`;
  - app HTTP com `createHttpApp(env.db, FiscalModule)` e o token do dono de A, gerado como em `crm-plans.test.ts`;
  - `recordAppQueries` e `get(path, 'company')`;
  - índices das 14 tabelas lidos de `pg_index` (`companyLed`).
- [ ] 2. Casos HTTP (rotas que não tocam o certificado):

```ts
const T = /\b(nfse_\w+|company_fiscal_\w+|accountant_xml_deliveries)\b/;
const CASES: Record<string, PlanCase> = {
  'nfse-sale-state': { run: get(`/sales/${saleA}/nfse/state`, 'company'), companies: () => [a], tables: T, gate: true },
  'nfse-sale-emissions': { run: get(`/sales/${saleA}/nfse/emissions`, 'company'), companies: () => [a], tables: T, gate: true },
  'nfse-xml-summary': { run: get('/fiscal/nfse/xml-export/summary?period=2026-12', 'company'), companies: () => [a], tables: T, gate: true },
  'nfse-xml-deliveries': { run: get('/fiscal/nfse/xml-deliveries', 'company'), companies: () => [a], tables: T },
  'fiscal-series': { run: get('/fiscal/series', 'company'), companies: () => [a], tables: T },
  'fiscal-tax-profiles': { run: get('/fiscal/tax-profiles', 'company'), companies: () => [a], tables: T },
};
```

  Confira na Tarefa 0 os parâmetros obrigatórios de cada rota (por exemplo, o período do XML) e ajuste a URL.
  - Casos por venda: `saleA` é a venda do seed, com uma só árvore; o volume fica em vendas próprias (Tarefa 8, passo 3b), com a estatística de `sale_id` de produção.
  - Casos do XML: o volume está em PRODUÇÃO e AUTHORIZED no mês corrente (Tarefa 8, passo 3c). No teste descartável do gate, os dois lados usaram `nfse_documents_company_env_authorized_idx` com `[policy]`. O `nfse_documents_key_uq` (environment, access_key) não tem isenção: se aparecer, é violação e volta ao Arquiteto. Isenção `fkKeys` (Spec R12): `fiscal-plans.test.ts` a calcula pelo catálogo (1ª coluna uuid com FK composta `(company_id, coluna)`) e tem um teste de sanidade: contém `nfse_dps_emission_group_uq` e `nfse_document_events_active_uq`, e não `nfse_documents_key_uq`.
- [ ] 3. Para cada consulta capturada:
  - `addedByRls(compareUnbounded(...))` deve dar `[]`;
  - nenhum `Seq Scan` nas 14 tabelas;
  - todo nó em índice dessas tabelas usa índice de `companyLed`, com `[policy]` no Index Cond. Isenções, só em Index Scan e Index Only Scan: `pointKeys` (PK de uma coluna `id`) e `fkKeys` (1ª coluna uuid coberta por FK composta `(company_id, coluna)`; Spec R12);
  - relações iguais com e sem RLS (`relationsOf`) e páginas lidas (`compareBuffers`) ≤ max(ceil(sem×1,10), sem+16), como em `sales-finance-plans.test.ts`;
  - `matchSnapshot` em `plans/fiscal/<nome>.json`.
- [ ] 4. **Pendências (gate):** repita a técnica de `nfse-production.test.ts:887-900`, agora como `gestaonf_app`, numa transação do cliente contextual em `companyContext(a)`, com o volume e **sem** `enable_seqscan = off`:
  - `plan_cache_mode = force_generic_plan`;
  - `PREPARE` de `pendingDpsQuery(tx, a)` e de `pendingEventQuery(tx, a)`;
  - `EXPLAIN EXECUTE` com os literais.

  Exija:
  - `nfse_dps_company_pending_idx` e `nfse_document_events_company_pending_idx` no plano;
  - a policy no Index Cond (ou no `Index Cond` combinado com o `company_id` do serviço);
  - nenhum `Seq Scan`;
  - snapshot em `plans/fiscal/pending-dps.json` e `pending-events.json`.
- [ ] 5. **Avisos de recusa (exceção declarada na R12):** `GET /fiscal/nfse/my-rejections`, com o token do dono de A. Para as consultas em `nfse_emission_requests` e `nfse_document_events`:
  - nenhum `Seq Scan`;
  - relações iguais com e sem RLS (`relationsOf`) e páginas lidas (`compareBuffers`) ≤ max(ceil(sem×1,10), sem+16), como em `sales-finance-plans.test.ts`;
  - o índice usado é `*_open_notice_idx` (Tarefa 0, item 7), com a policy como `Filter`;
  - **não** se exige `companyLed`.

  Snapshot em `plans/fiscal/my-rejections.json`.
- [ ] 6. **Gate:** se um caso com `gate` falhar, ou um dos passos 4 e 5, pare. Registre os dois planos e os tempos de `EXPLAIN (ANALYZE, BUFFERS)` com e sem RLS e devolva ao Arquiteto. Não crie índice nem marque `estimateFlip`.
- [ ] 7. Rode `fiscal-plans.test.ts` duas vezes (a segunda sem gravar), depois `rls-plans.test.ts`, `sales-finance-plans.test.ts`, `crm-plans.test.ts`, `links-plans.test.ts` e `invitations-plans.test.ts`. Se um caso de outra Spec mudar por causa de uma junção com tabela fiscal, pare e devolva ao Arquiteto.

### Tarefa 12: pontos de entrada (T-N2 com I7, T-N3 a T-N8, T-N10 e T-N11)

**Arquivos:** `tests/rls/fiscal-entrypoints.test.ts` e `tests/rls/nfse-worker-system.test.ts` (acrescente `describe`s); criar `tests/fixtures/legacy-pfx.ts`; modificar `tests/certificate-pfx.test.ts` (só o import da constante).

Regras dos testes desta tarefa:
- os serviços são construídos com `appDatabaseOf(env.db)`, com o certificado falso e o `sefinStub` de `nfse-fixtures.ts`;
- as chamadas de usuário rodam em `asCompany(company, owner, …)`, que emula o guard;
- as de job rodam em `asCompany(company, null, …)`;
- leituras de asserção pelo admin (`env.db`).

- [ ] 1. **T-N2, parte I7** (`nfse-worker-system.test.ts`): emissão real em A, processada pelo worker (`nfseWorkerOf`) com um `NationalCall` que, antes de devolver `officialNfseResponse`, roda pelo admin:
  - `select id from nfse_series where id = $1 for update nowait`;
  - `select id from nfse_dps where id = $1 for update nowait`.

  As duas sondas têm de passar (nenhuma trava presa durante a chamada à SEFIN). O resultado final é a DPS `AUTHORIZED` e um outbox `nfse.archive` com `payload.companyId = a`.
- [ ] 2. **T-N3 (numeração concorrente):**
  - duas vendas confirmadas em A;
  - `Promise.all` de duas `previewAndEmit`, cada uma em `asCompany(a, ownerA, …)`;
  - as DPS têm `dps_number` distintos e consecutivos, e o `next_number` da série avançou 2;
  - uma emissão em B depois disso usa o número inicial da série de B, independente de A.

  Se a segunda emissão esperar ou receber o conflito atual (trava fiscal, D8), aceite o comportamento atual e registre qual foi.
- [ ] 3. **T-N4 (idempotência):**
  - `issuance.emit` repetido com o mesmo `requestKey`, em A, devolve a mesma emissão, e existe 1 DPS só;
  - o mesmo `requestKey` usado em B cria uma emissão de B, independente.
- [ ] 4. **T-N5 (certificado real):**
  - Mova `LEGACY_PFX_BASE64` e `PASSPHRASE` de `certificate-pfx.test.ts:7-10` para `tests/fixtures/legacy-pfx.ts` (exportados) e importe-os de lá no teste original. Rode-o: verde.
  - No teste:
    - `vi.stubEnv('FISCAL_CERTIFICATE_ENCRYPTION_KEY', randomBytes(32).toString('base64'))` e `vi.stubEnv('FISCAL_CERTIFICATE_ENCRYPTION_KEY_ID', 'tn5')`;
    - um mundo A cuja empresa tem `kind 'PJ'`, `tax_id '12345678000195'` e `country_code 'BR'` (ajuste pelo admin depois de `createWorld`); o certificado `ACTIVE` do `createWorld` passa a `REPLACED`, com `encrypted_payload` nulo;
    - `new CertificateService(appDatabaseOf(env.db))`.
  - Casos:
    - `install(a, ownerA, pfx, PASSPHRASE)` em `asCompany(a, ownerA)` devolve o certificado ativo;
    - `credential(a)` em `asCompany(a, null)` devolve um `pfx` com tamanho maior que zero;
    - em `asCompany(b, ownerB)`, `view(a)` devolve `null` e `credential(a)` dá `NotFoundException`;
    - o admin copia a linha ativa de A para B (novo `id`, `company_id = b`; antes, o certificado ativo de B passa a `REPLACED`). `credential(b)` em `asCompany(b, null)` falha na decifragem (AAD), sem devolver conteúdo.
  - Se `companies.tax_id` tiver unicidade e outro mundo já usar o CNPJ, crie o mundo de A primeiro neste banco e registre.
- [ ] 5. **T-N6 (fluxos fiscais como app):** em A:
  - prévia, emissão, processamento autorizado (job), pedido de cancelamento (`actions.requestCancellation`) e abertura de substituição (`actions.openSubstitution`), todos sem erro de RLS;
  - pelo HTTP (`createHttpApp(env.db, FiscalModule)`, token do dono de A): `GET /fiscal/nfse/documents/:idA/xml` devolve 200, e `GET /fiscal/nfse/xml-export?…` devolve o zip;
  - com contexto A, os ids de B devolvem 404 nas mesmas chamadas: `GET /fiscal/nfse/documents/:idB/xml`, `GET /fiscal/nfse/emissions/:idB`, `actions.requestCancellation(a, ownerA, documentB, …)` e `previews.create(a, ownerA, saleB, …)`. Use as mensagens atuais.
- [ ] 6. **T-N7 (contador):**
  - A e B com `accountantXmlAutoSend: true` (`setCompanySetting`), em ambiente de produção (`productionWorld`), com um documento autorizado no mês anterior (`seedDocument`), como em `accountant-xml-automation.test.ts`;
  - `AccountantXmlCandidates.due(now)` (pool `system`) devolve A e B;
  - `runMonthlyAutomation(now)` grava uma entrega em A e uma em B, cada uma só com os documentos da própria empresa (contagem pelo admin);
  - `POST /fiscal/nfse/xml-deliveries` como app, em A, cria a entrega manual de A.
- [ ] 7. **T-N8 (payload trocado, I5):** com recursos reais de B (DPS `READY`, documento `AUTHORIZED`, evento `READY` e evento `REGISTERED` com `cancelSale`), insira pelo admin quatro itens de outbox com `payload.companyId = a` e os ids de B:
  - `nfse.process` com o `dpsId`;
  - `nfse.archive` com o `documentId`;
  - `nfse.event` com o `eventId`;
  - `nfse.sale_cancel` com o `eventId`.

  Rode `dispatchOne` quatro vezes, com o worker real (`nfseWorkerOf` e `fiscalServices`), e compare as linhas de B antes e depois, pelo admin:
  - `status`, `updated_at` e `next_action_at` da DPS e do evento;
  - `archive_status` do documento;
  - `status` e `version` da venda.

  Todas iguais. O estado final de cada item do outbox é o atual para recurso inexistente; registre qual é.
- [ ] 8. **T-N10 (contrato do outbox, `nfse-worker-system.test.ts`):** anote `t0`. Em A e em B, rode:
  - prévia e emissão;
  - `issuance.resume`;
  - processamento autorizado;
  - cancelamento com `cancelSale` (`cancelNote`, com a empresa configurada para cancelar a venda);
  - reconciliação de DPS (`POST /fiscal/nfse/dps/:id/reconcile` ou o serviço equivalente, como em `nfse-production.test.ts`).

  Depois:

```sql
select o.topic, o.payload->>'companyId' as payload_company,
  coalesce(d.company_id, e.company_id, doc.company_id)::text as resource_company
from integration_outbox o
left join nfse_dps d on d.id = o.aggregate_id
left join nfse_document_events e on e.id = o.aggregate_id
left join nfse_documents doc on doc.id = o.aggregate_id
where o.topic like 'nfse.%' and o.created_at >= $1;
```

  - Toda linha tem `payload_company = resource_company`.
  - Aparecem os quatro tópicos (`nfse.process`, `nfse.event`, `nfse.archive` e `nfse.sale_cancel`).
  - Os seis pontos de INSERT da Spec, §1.1, foram exercitados (confira pelo tópico e pela origem).
- [ ] 9. **T-N11 (identidade global):**
  - Confira se `companies.tax_id` tem unicidade (`schema.ts` e `pg_indexes`).
  - **Sem unicidade:** B recebe pelo admin o mesmo CNPJ de A. `FiscalService.createSeries(b, ownerB, <mesma série e município>)` em `asCompany(b, ownerB)` devolve 409 "Série já cadastrada…" (`fiscal.service.ts:56-75`).
  - **Com unicidade:** registre que a duplicidade entre tenants não acontece pelo produto e prove só a barreira. Como app em `asCompany(b, null)`, um `insert into nfse_series` com a identidade de A dá `23505`.
  - Em ambos os casos, um `insert into nfse_dps` como app em B, com a identidade global de uma DPS de A, dá `23505`. Copie as colunas obrigatórias de `seedEmission`.
- [ ] 10. Rode os dois arquivos: verdes.

### Tarefa 13: `nfse-fixtures` como app e triagem em lotes (R13)

**Arquivos:** `tests/nfse-fixtures.ts`, `tests/helpers/crm-test-env.ts` (comentário) e os arquivos dos lotes.

- [ ] 1. **Fixture.** Em `fiscalServices` (`:165-188`):
  - `const database = appDatabaseOf(db);` (era `adminContextDatabaseOf`). `workerDatabase` passa a ser o mesmo objeto;
  - `const admin = adminContextDatabaseOf(db);`, devolvido como `admin`, **só para preparo e asserção**;
  - `previews`, `issuance`, `actions` e `readiness` são devolvidos envolvidos por `callerContext(service, world.owner)`;
  - `processor` e `events` são devolvidos **sem proxy**: o worker dá o contexto, e envolvê-los mascararia a R25.

```ts
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * Spec RLS 05, R13: emula o guard nas chamadas diretas dos testes. Cada método roda no contexto da empresa do 1º argumento
 * (companyId, convenção dos serviços fiscais). Métodos *InTx(tx, …) seguem o contexto da transação do chamador.
 */
function callerContext<T extends object>(target: T, userId: string): InContext<T> {
  return new Proxy(target, {
    get(object, key, receiver) {
      const value = Reflect.get(object, key, receiver);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => typeof args[0] === 'string' && UUID.test(args[0])
        ? runWithContext(companyContext(args[0], userId), () => value.apply(object, args))
        : value.apply(object, args);
    },
  }) as InContext<T>;
}

/** Chamada direta de caminho de worker (processor, events, apply): contexto de job da empresa, como o nfse-worker dá (R25). */
export const inJob = <T>(companyId: string, fn: () => PromiseLike<T>) => asCompany(companyId, null, fn);
```

  - `salesService(db)` passa a `withCallerContext(new SalesService(appDatabaseOf(db), …))` (`context-kit.ts:33`): a chamada direta com `{ userId, companyId }` no 1º argumento (por exemplo `world.actor`) roda no contexto dessa empresa, como o guard faria; os `*InTx(tx, …)` passam direto. Em `createConfirmedSale`, as três chamadas rodam em `asCompany(world.company, world.owner, …)`. Se o tipo `InContext<T>` der TS2345, devolva `T`, como no `callerContext` (desvio já registrado).
  - `paymentsService(db)` passa a `withCallerContext(new SalesPaymentsService(appDatabaseOf(db), <SalesService cru>))`, com o `SalesService` sem proxy por dentro, como na injeção de produção. As chamadas cujo 1º argumento não é `{ userId, companyId }` seguem sem contexto e aparecem na triagem (ajuste a).
  - `emitAndAuthorize` e `cancelNote` usam `inJob` para `processor.process` e `events.process`, e `admin.db` nas leituras.
  - Comentário de `crm-test-env.ts:157-159`: "Continua administrador para preparo e asserção; os serviços fiscais rodam como app desde a Spec 05 (R13)".
  - Métodos registrados na Tarefa 0, item 13, que recebem outro id no 2º parâmetro (`previews.build` e `issuance.state`) ficam corretos, porque o proxy só usa o 1º argumento.
- [ ] 2. **Ajustes permitidos na triagem** (só em testes):
  - (a) envolver uma chamada direta em `asCompany`, `inJob` ou `withCallerContext`;
  - (b) trocar uma leitura de preparo ou asserção por `services.admin.db` ou pelo `db` admin do arquivo;
  - (c) construir um serviço com `appDatabaseOf(db)` em vez de `{ db }`.
- [ ] 3. **Critério de parada.** Pare e devolva ao Arquiteto, com a pilha e o caso, se:
  - aparecer erro de RLS (`42501` ou `rls_*`) num caminho de produção: `app.inject`, Nero, worker, job ou serviço chamado por outro serviço;
  - o conserto exigir mudar o código de `backend/src`;
  - o conserto exigir mudar um valor esperado, apagar uma asserção ou pular um teste;
  - o comportamento mudar sem erro de RLS.

  Nenhum ajuste fora de (a), (b) e (c).
- [ ] 4. **Lotes.** Depois de cada um, rode os arquivos do lote e `npm run backend:typecheck`, e registre no Registro: arquivo, quantidade de ajustes e tipo (a, b ou c).
  - **L1, fixtures e kits:** `nfse-fixtures.ts`, `helpers/nero-nfse-kit.ts`, `accountant-xml-fixtures.ts` e `helpers/nero-xml-kit.ts`. Rode também `rls/nfse-worker-system.test.ts`: com `fiscalServices` como app, o primeiro caso do T-N1 prova o descarte D14 com o processor real como app, na empresa de cada DPS. Rode também `rls/crm-entrypoints.test.ts` (T-R7) e `rls/sales-finance-entrypoints.test.ts` (T-V5), arquivos da 04 e da 03. O `inJob` de `emitAndAuthorize` e o `withCallerContext` de `salesService` resolvem o preparo, sem edição. **Única edição autorizada em cada um:** a asserção do job de A com o evento de B (`crm-entrypoints.test.ts:299` e `sales-finance-entrypoints.test.ts:108`) troca `.rejects.toThrow()` por `.resolves.toBe('DONE')`, com o comentário `// Spec RLS 05 (R14, esclarecimento): o evento de B é invisível no job de A; apply cai em nfse_sale_auto_cancel_ignored e não toca B (antes, o erro vinha do RLS de sales).`. As asserções de estado seguintes ficam iguais. Qualquer outra falha nesses dois arquivos: pare e devolva ao Arquiteto.
  - **L2, núcleo fiscal:** `nfse-production.test.ts` (o maior, com cerca de 87 usos de `fiscalServices`) e `nfse-xml-export.test.ts`. Em `nfse-production.test.ts`, as chamadas diretas a `processor.discardUnsentDps` (`:582` e `:607`) entram em `inJob` (ajuste a). No descarte concorrente com o claim (asserção em `:792`), o claim e o descarte rodam cada um no seu `inJob`, e a espera pelo lock tem de reaparecer com a mesma asserção. Se não reaparecer, pare (comportamento mudou sem erro de RLS).
  - **L3, efeitos e worker:** `nfse-sale-auto-cancel.test.ts`, `billing-enforcement-nero-workers.test.ts` e `billing-enforcement.test.ts` (o `rls/sales-finance-entrypoints.test.ts` passou para a verificação do L1).
  - **L4, contador e e-mail:** `accountant-xml-automation.test.ts`, `accountant-xml-delivery.test.ts`, `accountant-xml-schema.test.ts`, `email-attachments.test.ts` e `company-accounting-email.test.ts`.
  - **L5, Nero:** `nero-accounting-email.test.ts`, `nero-nfse-files.test.ts`, `nero-nfse-followup.test.ts`, `nero-nfse-followups-migration.test.ts`, `nero-nfse-operations.test.ts`, `nero-xml-accountant.test.ts` e `nero-xml-whatsapp.test.ts`. O `nero-xml-eval.live.test.ts` é só verificado pelo typecheck (teste ao vivo, não roda na suíte).
  - **L6, empresa e configurações:** `company-settings.test.ts`, `company-simples-total-tax.test.ts` e `fiscal-tax-rates.test.ts`.

  São 24 arquivos nos lotes, mais 2 de verificação no L1 (26 importadores, Tarefa 0, item 11). Se a Tarefa 0, item 11, achou outro número, encaixe os extras no lote do assunto e registre.
- [ ] 5. **Inventário, sem converter:** `Get-ChildItem backend/tests -Recurse -File | Select-String -Pattern 'adminContextDatabaseOf|as unknown as DatabaseService|asAdmin: true' -List`. Liste no Registro os que tocam as 14 tabelas e continuam como admin (esperados os kits do Nero com `adminContextDatabaseOf`).

### Tarefa 14: suíte inteira
- [ ] 1. `npm run backend:test`. Triagem pela Tarefa 13, passos 2 e 3. Um arquivo fora dos lotes que falhe por RLS fiscal segue o mesmo critério.
- [ ] 2. `npm run backend:typecheck` e `npm run db:check`.

### Tarefa 15: verificação final
- [ ] 1. Rode juntos os arquivos da 05: `nfse-worker-system`, `fiscal-entrypoints`, `fiscal-policies`, `fiscal-plans`, `rls-catalog`, `source-rules`, `links-entrypoints` e `certificate-pfx`.
- [ ] 2. `npm run backend:test` inteira, verde.
- [ ] 3. Contagens:
  - **migration:** 32 `CREATE POLICY` e 14 `FORCE ROW` (ou os números recalculados na Tarefa 10);
  - **catálogo:** 60 protegidas e `PENDING_LIMIT` 39;
  - **banco local:**
    - `select tablename, count(*) from pg_policies where tablename in (<14>) group by 1;` dá 2 nas 10 do modo `company` e 3 nas 4 do modo `movimento`;
    - `select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in (<14>);` dá 14 linhas com `t` e `t`.
- [ ] 4. Critérios 3 e 4 da Spec:
  - `nfse-worker.service.ts` sem `integrationOutbox` e sem `this.database.db` fora de `inCompany`;
  - `NfseOutbox` e `NfseAlertCandidates` usam `SystemDatabaseService` e estão na allowlist;
  - `fiscalServices` constrói os serviços com `appDatabaseOf` e o Registro tem os 6 lotes.
- [ ] 5. Preencha o Registro e a Autorrevisão.
- [ ] 6. **Checkpoint final com o Revisor** (funcionalidade integrada).

---

## Checklist de implantação local
1. `docker compose ps postgres`. Se estiver parado, `npm run infra:up`.
2. `npm run db:migrate` (aplica a M no Docker local) e `npm run db:check`.
3. Conferir as 14 tabelas:
   - `select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in (<14 tabelas>) order by 1;` devolve 14 linhas com `t` e `t`;
   - `select tablename, count(*) from pg_policies where tablename in (<14>) group by 1 order by 1;` devolve 2 nas 10 do modo `company` e 3 nas 4 do modo `movimento`.
4. `npm run backend:dev`. Com um usuário local, abra:
   - Fiscal: séries (criar e editar o próximo número), perfis tributários (criar e revisar) e certificado (tela de consulta);
   - Vendas: estado fiscal de uma venda, prévia e, com homologação configurada no local, emissão;
   - Notas: exportação de XML e envio ao contador (manual);
   - o aviso de recusa: abrir e confirmar, se houver um.

   Log sem `42501` nem `rls_`.
5. Worker local, pelo modo anotado na Tarefa 0, item 14, por dois ciclos de varredura (cerca de 10 minutos):
   - log sem `nfse_worker_failed`;
   - nenhum `rls_context_missing`;
   - alertas (`nfse_operator_alert`) só se houver pendência real no banco local.

## Checklist de produção (conduzido pelo Pedro)

**Alvo:** Neon, projeto `twilight-wave-71434519`, branch `production`, us-east-1, host `ep-….us-east-1.aws.neon.tech`, banco `neondb`.

**Hoje não há usuários em produção.** Não há janela de horário obrigatória nem nota piloto obrigatória. O Pedro aplica a migration no momento em que publicar.

**Parâmetros, lidos na Tarefa 0 (item 3):**

| Fase | N (antes) | `ultima` (antes) | N (depois) | Branch de backup |
|---|---|---|---|---|
| A (E1, só código) | não se aplica | não se aplica | não se aplica | não há |
| B (M) | **N_B** (esperado 92) | **W91** (`when` da última da 04) | N_B + 1 (esperado 93) | `antes-rls-05` |

### Fase A (E1, sem migration)
**Pré-condição:** nenhuma de banco. Pode ir antes ou depois da 04 em produção.

1. Commit e push da E1 (Pedro). O Railway publica `api` e `worker`.
2. **Verificação**, por 15 minutos de logs do `worker` e da `api`:
   - sem `nfse_worker_failed`;
   - o `worker` subiu com a injeção nova (sem erro de `Nest can't resolve dependencies`);
   - a varredura de alertas rodou sem erro (sem `nfse_worker_failed` depois de 5 minutos).
3. **Smoke opcional:** se houver um aviso de recusa, abrir e confirmar (204).

### Fase B (M, RLS)
**Pré-condição:** a 04 em produção, com a fase B dela verificada, e a fase A da 05 publicada.

1. **Conferência** (SQL Editor, branch `production`):
   ```sql
   select count(*) as migrations, max(created_at) as ultima from drizzle.__drizzle_migrations;
   -- espere N_B e W91
   select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in ('company_fiscal_certificates',
     'company_fiscal_certificate_events','nfse_series','nfse_series_adjustments','nfse_tax_profiles','nfse_tax_profile_revisions',
     'nfse_dps','nfse_previews','nfse_emission_requests','nfse_documents','nfse_document_events','nfse_transmission_attempts',
     'nfse_events','accountant_xml_deliveries') order by 1;
   -- espere 14 linhas com f e f
   ```
2. **Backup:** branch `antes-rls-05`.
3. **Aplicação.** Parar `api` e `worker` é opcional, porque não há usuários.
   ```powershell
   $env:MIGRATION_DATABASE_URL = '<URL do neondb_owner, conexão direta, us-east-1>'
   npm run db:migrate            # tem de ser RECUSADO pela trava de ambiente
   $env:GESTAONF_CONFIRM_REMOTE_DB = '<host>/neondb'
   npm run db:migrate
   exit
   ```
4. **Conferência:**
   - N_B + 1 migrations; a `ultima` passa a ser o `when` da M;
   - as 14 tabelas com `t` e `t`;
   - `select tablename, count(*) from pg_policies where tablename in (<14>) group by 1 order by 1;` devolve 2 nas 10 do modo `company` e 3 em `nfse_events`, `company_fiscal_certificate_events`, `nfse_series_adjustments` e `nfse_tax_profile_revisions`.
5. **Deploy:** o commit da E2 e da E3 (sem mudança de runtime; só migration e testes). Se `api` e `worker` foram parados, religue-os.
6. **Verificação:**
   - 15 minutos de logs sem `42501`, sem `rls_` e sem `nfse_worker_failed`;
   - telas de séries, perfis e certificado abrem.
7. **Smoke opcional:** emissão em homologação, ou nota piloto de até R$ 5 em produção, com a confirmação do Pedro.

**SQL de reversão (dono, SQL Editor):**
```sql
do $$ declare t text; begin
  foreach t in array array['company_fiscal_certificates','company_fiscal_certificate_events','nfse_series','nfse_series_adjustments',
    'nfse_tax_profiles','nfse_tax_profile_revisions','nfse_dps','nfse_previews','nfse_emission_requests','nfse_documents',
    'nfse_document_events','nfse_transmission_attempts','nfse_events','accountant_xml_deliveries'] loop
    execute format('alter table public.%I no force row level security', t);
    execute format('alter table public.%I disable row level security', t);
  end loop; end $$;
```

- **Reversão A (fase B):** o bloco acima. As policies podem ficar.
- **Reversão B:** restaurar `production` a partir de `antes-rls-05`. Perde os dados gravados depois do backup; só com decisão do Pedro.
- **Reversão C (fase A):** reverter o commit da E1. Não há migration a desfazer.

---

## Registro da conferência E0

| Item | Esperado | Encontrado | Ação |
|---|---|---|---|
| 1 Pré-condições | Plans 03 e 04 com revisão final ✅ | ✅ Ambos com revisão final aprovada, commitados (`a3c655e` e `60a3234`) e em produção (0088 a 0091 no Neon, 14/12) | Seguir |
| 2 git | Arquivos da 05 inexistentes | HEAD `60a3234`, working tree limpo; nenhum arquivo da 05 existe | Nenhuma |
| 3 journal | 92 entradas; nome da última da 04; W91; 0092 livre (M) | 92 entradas (0 a 91); última `0091_rls_crm`; W91 = 1797270423747; 0092 livre | N_B = 92, ultima_B = 1797270423747, M = 0092 (`0092_rls_fiscal`). O passo 3 dizia 91: corrigido para 92 |
| 4 API da 03 e da 04 | `PENDING_LIMIT` 53; `MOVIMENTO_POLICIES` com 7; `COMPANY_OWNER_DEFINER`; 46 protegidas; `simulateCompanyRls`; F2 com as entradas da 04; estrutura do `crm-plans`; local de `cloneRows` | Tudo confere com os nomes do Plan; `COMPANY_OWNER_DEFINER = {'crm_forms'}`; `compareBuffers` vem de `plan-capture.ts`; `cloneRows` em `tests/rls/volume-kit.ts` | Tarefa 8 usa `volume-kit.ts` |
| 5 movimento (ponto 1) | Nenhum UPDATE ou DELETE nas 4 tabelas (código, SQL cru, scripts, migrations e cascatas) | Nenhum achado nas 3 buscas nem em buscas ampliadas; sem `scripts/` na raiz; única FK para elas é `sale_items_tax_revision_fk` (restrict) | As 4 ficam em `movimento`; Tarefas 9, 10 e 15 sem mudança |
| 6 R25 (ponto 2) | `links-entrypoints:61-80` depende só do construtor | Confere: 4 argumentos, outbox pelo admin, `dispatchOne()`, confere só o contexto por item | Tarefa 2 troca para `nfseWorkerOf`; Tarefa 3 sem ajuste de asserção |
| 7 índices (ponto 4) | Pendências da 0069; `*_open_notice_idx` por autor; XML `company_env_authorized`; entregas `company_created`; tabelas sem índice por `company_id` | Todos conferem (consulta por `docker exec … psql`, proxy de portas do Docker travado). Única tabela sem índice que começa por `company_id`: `nfse_series_adjustments` (só a PK) | Nenhum índice novo. No F7: `nfse_series_adjustments` só INSERT, sem consulta quente; os 2 `*_open_notice_idx` como exceção documentada |
| 8 âncoras | Worker, processor, avisos de recusa, interceptor, 0081, `worker.module`, `SystemDatabaseService` | Todas conferem. Interceptor em `backend/src/database/tenant-context.interceptor.ts:11`. `SystemDatabaseService` é `@Global` em `database.module.ts`, com `client` opcional | Desvio de caminho registrado; sem mudança |
| 9 construções do worker | 9 pontos | 9 pontos, nas linhas esperadas | Nenhuma |
| 10 fixtures | Linhas de `nfse-fixtures`; `actor.accountId`; `seedMember`; `emissionOutcome` | Todas conferem; `emissionOutcome` devolve `REJECTION_WITHOUT_REASON` para REJECTED sem `last_error` | Nenhuma |
| 11 importadores | 25 arquivos | 26: a diferença são `rls/crm-entrypoints` e `rls/sales-finance-entrypoints` (da 03 e da 04) | Tarefa 13 usa 26 e decide se os dois entram em algum lote |
| 12 leitores fora de `src/fiscal` | 6 arquivos | Os 6 esperados; nenhum leitor novo | Nenhuma |
| 13 assinaturas | Métodos `*InTx`; `build` e `state` com outro id no 2º parâmetro | `*InTx`: `previews.createInTx`, `previews.getInTx` (db), `issuance.reserveInTx`, `issuance.emitInTx`, `actions.requestCancellationInTx`, `actions.openSubstitutionInTx`. Outro id no 2º: `build`, `state`, e também `issuance.forSale` e `issuance.activeDocumentsForPdf`; `emissionIssues(companyId, snapshot)` | Tarefa 13 trata `forSale` e `activeDocumentsForPdf` como `build` e `state` |
| 14 worker local | Comando | `npm run backend:dev` sobe API e worker (`concurrently`); só o worker: `npm run worker:start -w backend` | Nenhuma |
| M | Número e `when` | 0092 (`0092_rls_fiscal`), `when` 1797289281322 (> W91 1797270423747); 60 comandos, 32 policies, 14 FORCE, 0 índice/trigger/função/DO; aplicada só no Docker local | Nenhuma |
| Falhas vermelhas | T-N12, T-N2, T-N1 (E1); F1, kit e T-N9 (E2) | E1: T-N12 2/2 (`rls_company_context_missing` 42501 no SELECT de `nfse_emission_requests`; não era `NotFoundException`). T-N2: `next_action_at` nulo (o `catch` engolia o 42501). T-N1 2/2 (`rls_context_missing` 42501 no UPDATE do outbox com EXISTS; 3 consultas do app em `integration_outbox`, esperado `[]`). E2: F1 (`rls-catalog`) 7/9 falharam, `expected [ …(40) ] to deeply equal []` (14 × `protegida sem ENABLE/FORCE`, mais policies faltando) e `policy "nfse_events_app" … does not exist`. Kit 14/14 na leitura cruzada (`{ total: 2, foreign_rows: 1 }`). T-N9 4/4 (`expected [ Array(2) ] to have a length of +0 but got 2`). T-N13 já verde antes da M (não regressão) | |
| Desvios de nome | Tarefas 1 a 12 | E1: `wdb` (e não `db`) no caso do worker em `nfse-sale-auto-cancel.test.ts`. Interceptor em `src/database/` (E0). T-N12 (iii): travamento por `company_plans.state` EXEMPT → CANCELED, com `canceledAt` e `taxId` (constraint `company_plans_tax_id_required_chk`). T-N1 (seis condições): `by` filtra as empresas do caso, e os jobs `nfse.*` alheios são concluídos pelo admin antes dos `dispatchOne` (banco compartilhado). E2: `seedFiscal` devolve também `previewA`/`previewB`; serviços do seed por `appFiscalServices` local (a Tarefa 13 unifica); `editSeries` depois das emissões (`seriesConfigurationLocked`); segunda venda fica RESERVED (não READY); envio ao contador só aceita PRODUÇÃO, então o admin grava uma nota de produção em série própria e o `sendManual` real roda como app; perfil tributário criado depois da emissão (escopo COMPANY); sonda de "pendente" do `rls-catalog` trocada de `nfse_series` para `email_messages` (Spec 06). E3: URL do resumo de XML com `year` e `month`; `callerContext` devolve `T` (o `InContext<T>` dava 10 TS2345); T-N11 com a mensagem real "Série já cadastrada ou já existe outra série padrão para esse ambiente"; T-N6 com a substituição antes do cancelamento. T13: `salesService` e `paymentsService` com `withCallerContext`; T-V5 e T-R7 com `resolves.toBe('DONE')` (Spec 05, R14, esclarecimento) | Usado o nome real |
| Volume | `cloneRows`; unicidades trocadas | `seedFiscalVolume(client, [{companyId, previewId, copies}])` com `cloneRows` de `volume-kit.ts`; A 1500 e B 6000 cópias; 15,5 s no teste descartável (seed 3,2 s, volume 4,6 s); `nfse_dps` 7506, `nfse_events` 60018; pendências: 1 RESERVED por empresa. Correções: passo 3b (uma venda por cópia, clonando `sales` e `sale_order_codes`; nenhuma venda com mais de 1 emissão; 7,7 s) e passo 3c (documentos em PRODUÇÃO e AUTHORIZED no mês corrente). Unicidades: `access_key` com `lpad(100000 + n)`, `request_key` com `md5(… || n)::uuid`, `identifier` do evento com `left(…, 50) || lpad(n, 9, '0')` | |
| F7 | Planos das pendências e dos avisos; gate acionado ou não | `fiscal-plans` 10/10 (9 casos + sanidade do `fkKeys`). Pendências: Index Scan nos `*_company_pending_idx` com a policy no Index Cond. Avisos: `*_open_notice_idx` (exceção da R12). Gate acionado na 1ª medição em `nfse-sale-state`, `nfse-sale-emissions` (índices por `emission_id`/`document_id`, buffers iguais) e `nfse-xml-summary` (troca para `nfse_documents_key_uq` com volume de homologação) | Arquiteto: isenção `fkKeys` (FK composta com `company_id`) nos dois primeiros; volume em PRODUÇÃO no XML (passo 3c). Depois: sem gate, sem Bitmap em `fkKeys`, sem estouro de páginas. Nenhum índice novo |
| T-N3, T-N8 e T-N11 | Comportamento atual registrado; unicidade de `companies.tax_id` | T-N3: a 2ª emissão simultânea em A recebe 409 "Nota travada, aguarde." (D8, `reserveInTx`) e depois retoma com o número seguinte; B independente; `next_number` A = inicial+2, B = inicial+1. T-N8: 4 itens com `payload.companyId = a` e ids de B terminam COMPLETED, `attempts` 1, sem `last_error`; B idêntico; nenhuma chamada à SEFIN. T-N11: `companies.tax_id` sem unicidade; `createSeries` em B dá 409 "Série já cadastrada ou já existe outra série padrão para esse ambiente"; INSERT em `nfse_dps` de B com a identidade de A dá 23505 em `nfse_dps_identity_uq` | Registrado |
| Lotes L1 a L6 | Arquivos, quantidade e tipo de ajuste | L1: `nfse-fixtures` (passo 1, mais `cancelNote` em `asCompany`), `nero-nfse-kit` 1 (a); `accountant-xml-fixtures` e `nero-xml-kit` 0; `rls/crm-entrypoints` e `rls/sales-finance-entrypoints` só a linha autorizada. L2: `nfse-production` 16 (a) com `:582`, `:607` e `:792` em `inJob` (espera de lock reaparece) mais 1 `legacyAdminSalesService`; `nfse-xml-export` 0. L3: `nfse-sale-auto-cancel` 23 (a); `billing-enforcement-nero-workers` 1 (a); `billing-enforcement` 0. L4: 0 nos 5. L5: `nero-nfse-files` e `nero-nfse-followup` 1 (a) cada; os outros 5 com 0. L6: 0 nos 3 | Suíte 136 arquivos e 1805 testes passaram, 0 falhas; typecheck 0; `db:check` ok |
| Fixtures admin restantes | Tarefa 13, passo 5 | `adminContextDatabaseOf`: `billing-enforcement-nero-workers`, `company-accounting-email`, `company-settings`, `company-simples-total-tax`, `fiscal-tax-rates`, `helpers/nero-nfse-kit`, `helpers/nero-test-kit`, `nero-accounting-email`, `nero-company-isolation`, `nero-crm-fixture`, `nero-sales-fixture`, `nero-xml-accountant`, `nfse-fixtures` (campo `admin`). `{ db } as unknown as DatabaseService`: `accountant-xml-automation`, `accountant-xml-delivery`, `accountant-xml-fixtures`, `billing-enforcement-nero-workers`, `helpers/nero-xml-kit`, `nero-accounting-email`, `nero-document-types`, `nfse-fixtures` (`legacyAdminSalesService`), `nfse-production`, `nfse-xml-export`. Nenhum `asAdmin: true` nas tabelas fiscais | Desvio a validar: `legacyAdminSalesService` só no caso da migração 0069 (banco na 0068 sem GRANT do app) |
| Falha intermitente fora da 05 | — | Suíte da E1, 1ª rodada (14/12): 2 falhas em `rls/invitations-plans.test.ts > F7 (Spec 02)`, plano com 26 nós contra 22 do snapshot. Isolado 4/4; 2ª rodada do Implementador e rodada do Revisor sem falha. Anterior à E1, que não toca usuários nem convites | Snapshot não afrouxado. Se repetir, vai ao Arquiteto (snapshot pode depender de estatística sob carga) |
| Checkpoints | — | E0+E1 ✅ (Revisor, 14/12, após as lacunas T-N1, T-N12 e R14 decididas pelo Arquiteto). E2 ✅ (Revisor, 14/12): 0092 com os 60 comandos idênticos ao Plan; 92 falhas da suíte com a M, todas `rls_context_missing` vindas de testes (processor sem contexto), nenhuma de `src`, resolvidas pela Tarefa 13 | Menores da E2 decididos pelo Arquiteto (passos 3b e 3c; L1) |
| Checkpoint E3 e revisão final integrada | — | ✅ e ✅ (Revisor, 14/12). Passo 7 da Tarefa 11 rodado pelo Revisor: `fiscal-plans` 2 × 10/10 com snapshots iguais (md5); outros `*-plans` 31/31 sem mudança. Tarefa 15, passo 3, no banco local: 14/14 ENABLE e FORCE, 2 ou 3 policies por tabela. Suíte 136 arquivos e 1805 testes passaram, 0 falhas; typecheck 0; `db:check` ok. Único Menor (comentário desatualizado em `fiscal-plans.test.ts:4`) corrigido pela sessão principal | Riscos para a produção: fase A publicada e verificada antes da 0092; smoke do Nero fiscal (os kits do Nero seguem em admin, §12); smoke da troca de CNPJ com certificado ativo (409, não 500; `companies.service.ts:142` sem teste como app); contrato do outbox com a 09b (§10) |

## Autorrevisão de cobertura

| Requisito ou risco | Tarefa | Prova |
|---|---|---|
| R1 outbox no `system` | 3 | T-N1 (o claim não passa pelo app); F2; `links-entrypoints` (R25) |
| R2 alertas no `system` | 3 | T-N1 (A e B com RLS; descarte por empresa); F2 |
| R3 worker e B1 | 2 e 3 | T-N2 (vermelho, depois verde) |
| R4 aviso de recusa (B3) | 1 | T-N12 (vermelho, depois verde) |
| R5 E1 implantável sozinha | 4 | Suíte sem a M; fase A |
| R6 e R7 migration | 10 | Contagens (60 comandos, 32 policies, 14 FORCE); F1; kit |
| R8 catálogo | 9 | 60 protegidas; `PENDING_LIMIT` 39; negativos |
| R9 contrato com a 09b | 12 | T-N10 (payload igual à empresa do recurso, 4 tópicos, 6 pontos) |
| R10 certificado | 12 | T-N5 (serviço real, isolamento e AAD) |
| R11 sem mecanismo próprio | 12 | T-N3, T-N4, T-N6, T-N7, T-N8 e T-N11; I7 no T-N2 |
| R12 F7 | 11 | `fiscal-plans.test.ts`; gate nas pendências; exceção dos avisos |
| R13 fixtures como app | 13 | Lotes L1 a L6 no Registro; critério de parada |
| R14 sem regra nova | 1, 3 e 13 | Respostas iguais; 404 novo só no T-N12 (vínculo, `sales.access` ou usuário travado); suíte verde |
| T-N1 | 3, 10 e 13 | `nfse-worker-system`: 5 alertas e descarte em A e B, claim de A e B (RLS simulado na E1, policies reais na Tarefa 10, descarte como app na Tarefa 13) |
| T-N2 | 2 e 12 | `nfse-worker-system` (UNKNOWN e I7) |
| T-N3, T-N4, T-N5, T-N6, T-N7, T-N8 e T-N11 | 12 | `fiscal-entrypoints` |
| T-N9 | 9 | `fiscal-policies` |
| T-N13 (ON CONFLICT de `nfse_previews`) | 9 | `fiscal-policies` |
| T-N10 | 12 | `nfse-worker-system` |
| T-N12 | 1 | `fiscal-entrypoints`: próprio aviso; filtro por empresa (i) e (ii); usuário travado; controle |
| Regressão na emissão ao ligar o RLS | 4, 10, 12 e 14 | E1 antes; T-N2, T-N3, T-N6 e T-N8; suíte como app; logs; reversão A |
| Alertas e descarte parando | 3 e 10 | T-N1 (as seis condições em A e B, contra as policies reais da M) |
| UNKNOWN sem reagendamento | 2 | T-N2 |
| Aviso de recusa com 500 | 1 | T-N12 |
| Empresa trocada no payload (I5) | 12 | T-N8 e T-N10 |
| Certificado lido por outra empresa | 12 | T-N5 |
| Plano trocado nos índices parciais | 11 | Gate |
| Fixtures em admin escondendo caminho | 13 | Conversão; critério de parada; inventário |
| 09b quebrar o UPDATE de `nfse-processor:60` | 12 | Contrato (§10 da Spec); T-N10 e T-N1 (descarte no app) |
| UPDATE ou DELETE futuro nos históricos | 0 e 9 | Regra de volta; T-N9 |

**Lacunas conhecidas:**
- F7: as cópias de documento ficam AUTHORIZED mesmo com o evento de cancelamento da nota-modelo clonado. A incoerência é só do volume: nenhuma consulta do F7 cruza o status da nota com o evento (o estado da venda usa a `saleA` do seed; avisos e pendências usam linhas do seed).
- A prévia e a emissão não são provadas pela rota HTTP. A sonda do certificado real exige a cadeia ICP-Brasil. Elas são provadas pelos serviços como app, no contexto que o guard monta (T-N3, T-N6). O isolamento da rota é provado nas rotas sem certificado (XML, emissões e estado).
- O T-N11 entre tenants depende de `companies.tax_id` não ter unicidade. Se tiver, prova-se só a barreira da constraint, e o Registro anota.
- O proxy `callerContext` (Tarefa 13) assume o `companyId` como 1º argumento. Métodos fora dessa convenção (Tarefa 0, item 13) seguem sem contexto e aparecem na triagem.

**Campos a preencher:** só o Registro E0, N_B, W91 e M. Os pontos marcados "confira" seguem a regra de divergência das Regras de execução.
