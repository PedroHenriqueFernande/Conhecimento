# GestãoNF - Nero propostas e formulários - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao Nero (WhatsApp) consulta de propostas com envio do PDF ao próprio usuário, criação de proposta (emitida ao gravar), registro de aceite e recusa, geração do rascunho do pedido a partir da proposta aceita e consulta de formulários e das suas entradas, com as mesmas regras e permissões do site e confirmação obrigatória.

**Architecture:** As ferramentas novas seguem o padrão do `ToolRegistry`: leituras como `ReadTool` e gravações como `WriteOperation` executadas por `propor_operacoes`, com ensaio em transação revertida, resumo determinístico e enquete ou botões. O `ProposalsService` ganha um núcleo transacional (`commandInTx`, `createInTx`, `transitionInTx`, `convertInTx`) e a autoria NERO, para que o ensaio nunca grave e o histórico registre o Nero. Preço e totais são calculados só pelo domínio; o Nero lê o que o ensaio gravou. A regra de `WEB_ORIGIN` válido sai do e-mail de convite para um helper único, usado também no link dos formulários.

**Tech Stack:** NestJS 12 + Fastify, Drizzle ORM 0.45 (postgres-js), PostgreSQL, Zod 4, pdfkit, Vitest.

**Spec (fonte):** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Nero propostas e formulários - Spec.md` (aprovada pelo Pedro em 07/12/2026, com D8, limite de 10 itens, encadeamentos, rascunho só leitura e permissões por tela).

**Ponto de partida:** `main` (HEAD `af83160`) **com o Plan A implementado e aprovado** (`GestãoNF - Nero CRM leads e agenda - Plan.md`) e com as duas correções aprovadas no working tree (`backend/src/whatsapp/waha.client.ts` ou equivalente do WAHA, `backend/src/assistant/media/received-media.service.ts`, `backend/tests/waha-client-media.test.ts`, `backend/tests/nero-company-isolation.test.ts`).

---

## Regras do dono (valem para todas as tarefas)

- **Nunca commitar.** Onde a skill diria "Commit", o passo é "Deixar no working tree para revisão". Ao fim de cada etapa, o Revisor avalia o `git diff` e os arquivos novos.
- **Nunca usar `git stash`, `git restore`, `git reset` nem `git checkout`** (de branch ou de arquivo). O working tree já contém o Plan A e as correções, ainda sem commit: qualquer um desses comandos apaga trabalho aprovado.
- **Sem migration.** O banco já aceita tudo o que esta entrega grava:
  - `crm_proposal_events_actor_chk` aceita `actor_type = 'NERO'` com usuário (`backend/database/src/schema.ts:2277`);
  - `crm_activities` aceita `actor_type = 'NERO'` (usado desde o Plan A);
  - `crm_entries_capture_chk` aceita `capture_kind = 'NERO'` (Plan A);
  - o índice parcial `sales_source_proposal_uq` (`schema.ts:657-658`) já garante um único pedido ativo por proposta.
  - Nenhuma tarefa altera `backend/database/src/schema.ts` nem cria arquivo em `backend/database/drizzle/`. Se uma tarefa parecer exigir migration, pare e devolva ao Arquiteto como lacuna de planejamento.
- **Lint:** o repositório não tem script de lint (`package.json` da raiz e de `backend/`). Typecheck e testes são as verificações automáticas (critério 17).

## Como a suíte roda

- PostgreSQL do Docker Compose (`gestaonf-postgres-1`). Suba com `npm run infra:up` na raiz, se não estiver no ar.
- `backend/tests/helpers/crm-test-env.ts` lê `DATABASE_URL` (ou `CRM_TEST_DATABASE_URL`) do `.env` da raiz. Cada arquivo de teste cria um banco temporário `gestaonf_<prefixo>_<hex>` (prefixo só com letras minúsculas e `_`), aplica as migrations e o apaga no fim.
- **Um arquivo** (a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF\backend`): `npx vitest run tests/<arquivo>.test.ts`
- **Um teste:** `npx vitest run tests/<arquivo>.test.ts -t "<nome do teste>"`
- **Suíte do backend:** `npx vitest run`
- **Typecheck** (a partir da raiz): `npm run backend:typecheck` (inclui `backend/tests`).
- **Avaliação com modelo real** (só na Task 17):
  - Git Bash: `NERO_LIVE_EVAL=1 NILO_ENABLED=true npx vitest run tests/nero-proposals-eval.live.test.ts`
  - PowerShell: `$env:NERO_LIVE_EVAL='1'; $env:NILO_ENABLED='true'; npx vitest run tests/nero-proposals-eval.live.test.ts`
  - Exige `OPENAI_API_KEY` no `.env` da raiz. Nunca imprima a chave.

## Pré-condições verificáveis (Plan A implementado)

Antes da Task 1, confira (na raiz, Git Bash). Cada linha precisa de pelo menos um resultado:

```bash
grep -n "async createInTx\|async rescheduleInTx\|async statusInTx" backend/src/crm/meetings.service.ts
grep -n "type: 'NERO'" backend/src/crm/crm-history.service.ts backend/src/crm/lead-capture.service.ts
grep -n "export function localParts\|export function weekdayLong" backend/src/assistant/tools/local-time.ts
grep -n "name: 'buscar_leads'" backend/src/assistant/tools/crm-read-tools.ts
grep -n "name: 'criar_lead'" backend/src/assistant/tools/lead-operations.ts
grep -n "leadCapture: LeadCaptureService" backend/src/assistant/tools/index.ts
grep -n "CrmModule" backend/src/assistant/assistant.module.ts
grep -n "export async function setupNeroCrm" backend/tests/nero-crm-fixture.ts
grep -n "export const NERO_PROMPT_VERSION" backend/src/assistant/prompt.ts
grep -n "Leads e agenda" backend/src/assistant/prompt.ts
test -f backend/tests/nero-company-isolation.test.ts && test -f backend/tests/waha-client-media.test.ts && echo "correções presentes"
```

E a suíte do Plan A verde (em `backend/`):

```bash
npx vitest run tests/crm-meetings-intx.test.ts tests/nero-local-time.test.ts tests/nero-crm-tools.test.ts tests/nero-crm-integration.test.ts tests/waha-client-media.test.ts
```

Se alguma linha vier vazia ou a suíte falhar, **pare**: o Plan B depende do Plan A (Spec B, seção 2.3). Devolva ao coordenador com a saída do comando.

**Atenção (lacuna do Plan A):** o Plan A muda a assinatura de `createToolRegistry` (Task 6 dele) e atualiza `nero-sales-fixture.ts` e `nero-crm-fixture.ts`, mas **não** `backend/tests/nero-company-isolation.test.ts`, que chama `createToolRegistry` em `:182-186` só com os serviços antigos. A Task 1 deste Plan corrige isso antes de qualquer outra mudança.

**Atenção (savepoint e helpers `xmin`, lição do Plan A):** `touchedByThisTransaction` e `createdByThisTransaction` (`backend/src/crm/crm-transaction.ts`), usados por `LeadsService.candidatesInTx` e pelas operações de reunião, não reconhecem linhas gravadas dentro de savepoint: `tx.transaction` aninhado do Drizzle ou bloco `EXCEPTION` em PL/pgSQL. Hoje usam savepoint `backend/src/sales/sales.service.ts:219` (`createDraftRetryingInTx`) e `backend/src/support/support-actions.service.ts:86`. Nenhuma operação nova deste Plan pode gravar contato, negociação ou reunião em savepoint dentro do lote do Nero, sem um teste de integração que prove que candidatos, `negociacao:do-lote` e a recusa de sobreposição continuam corretos. O rascunho de venda da conversão (Task 3) não é contato, negociação nem reunião, então está liberado. Não mova para dentro desse savepoint a criação de lead ou de negociação.

## Estrutura de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/crm/proposals.service.ts` | Modificar | `ProposalContext` (autoria NERO), `commandInTx`, `createInTx`, `transitionInTx`, `convertInTx`; públicos `create`, `transition`, `convert` viram invólucros; histórico com o ator do contexto; captação com origem NERO na negociação criada pela proposta. |
| `backend/src/crm/proposal-sale-link.ts` | Modificar | `recordProposalEventInTx` grava o ator recebido (`USER` ou `NERO` com causa); chamadores de vendas continuam `USER`. |
| `backend/src/sales/sales.service.ts` | Modificar | `createDraftRetryingInTx` aceita `options` (`requestHash`, `sourceProposalId`, `frozenItems`). |
| `backend/src/crm/proposal-read.service.ts` | Modificar | `customerCandidates(a, contact, db)` extraído de `prefill` (regra única de clientes parecidos). |
| `backend/src/crm/leads.service.ts` | Modificar | `formEntries` e `formEntryResponse`. |
| `backend/src/crm/crm.module.ts` | Modificar | Exporta `ProposalReadService`, `ProposalDocumentService`, `FormsService`. |
| `backend/src/common/web-origin.ts` | Criar | Regra única de `WEB_ORIGIN` válido; `webOrigin()` e `publicFormLink(slug)`. |
| `backend/src/emails/emails.service.ts` | Modificar | Convite usa `webOrigin()` (mesma mensagem de erro). |
| `backend/src/assistant/tools/proposal-read-tools.ts` | Criar | `buscar_propostas`, `consultar_proposta`, `enviar_proposta_pdf` e os rótulos de situação. |
| `backend/src/assistant/tools/proposal-operations.ts` | Criar | `criar_proposta`, `registrar_aceite`, `registrar_recusa`, `converter_proposta`: montagem dos itens, resumo, `confirmationKey`. Único lugar das regras do Nero sobre proposta. |
| `backend/src/assistant/tools/form-tools.ts` | Criar | `listar_formularios` e `entradas_formulario`. |
| `backend/src/assistant/tools/document-tools.ts` | Modificar | Extrai `deliverPdf(delivery, ctx, file)`, compartilhado entre o PDF de venda e o de proposta (regra única de envio e recusa). |
| `backend/src/assistant/tools/index.ts` | Modificar | `ReadServices` com `proposals`, `proposalReads`, `proposalDocuments`, `forms`; registro. |
| `backend/src/assistant/assistant.module.ts` | Modificar | Injeta os quatro serviços no `ToolRegistry`. |
| `backend/src/assistant/prompt.ts` | Modificar | Temas, seção "Propostas e formulários", linha de leitura, `NERO_PROMPT_VERSION`. |
| `backend/tests/nero-crm-fixture.ts` | Modificar | Serviços novos no registro; helpers `proposal`, `acceptedProposal`, `convertedProposal`, `proposalVersion`, `configureSentStage`, `clearSentStage`, `form`, `submitForm`; `nero({ delivery })`. |
| `backend/tests/nero-sales-fixture.ts` | Modificar | Serviços novos no registro. |
| `backend/tests/nero-crm-tools.test.ts` | Modificar | Ajusta 2 expectativas do teste de prompt do Plan A à nova redação (Task 15). |
| `backend/tests/nero-company-isolation.test.ts` | Modificar | Serviços do Plan A (Task 1) e do Plan B (Task 9) no registro. |
| `backend/tests/crm-proposals-intx.test.ts` | Criar | Caracterização do `ProposalsService`, INV-1, autoria NERO, `createDraftRetryingInTx` com opções. |
| `backend/tests/web-origin.test.ts` | Criar | `webOrigin`, `publicFormLink` e regressão do link de convite. |
| `backend/tests/crm-form-entries.test.ts` | Criar | `formEntries`, `formEntryResponse`, `customerCandidates`. |
| `backend/tests/nero-proposal-tools.test.ts` | Criar | Leituras, formulários, operações, prompt e catálogo. |
| `backend/tests/nero-proposals-integration.test.ts` | Criar | Ensaio e recusa, concorrência, duas empresas, auditoria, logs e `confirmar_venda`. |
| `backend/tests/nero-proposals-order-code.test.ts` | Criar | Colisão do código do pedido na conversão pelo Nero (`vi.mock` de `sales-codes.js`). |
| `backend/tests/nero-proposals-eval.live.test.ts` | Criar | Avaliação com modelo real (só com `NERO_LIVE_EVAL=1`). |

Nenhum arquivo de `frontend/` muda.

## Etapas (uma revisão do Revisor por etapa)

| Etapa | Tarefas | Por que juntas |
|---|---|---|
| 1. Pré-condições e caracterização | Tasks 1-2 | Base verde e comportamento atual fixado antes de mexer no domínio |
| 2. Núcleo InTx e autoria | Tasks 3-5 | Opções do rascunho, extração com INV-1 e ator NERO; é a garantia de que o ensaio não grava |
| 3. Suporte de domínio | Tasks 6-8 | `web-origin`, entradas de formulário, candidatos e exports |
| 4. Fiação e leituras | Tasks 9-11 | Registro, fixtures e as cinco leituras |
| 5. Criar proposta | Task 12 | A operação mais sensível (preço, cliente, etapa) |
| 6. Aceite, recusa e conversão | Tasks 13-14 | Transições versionadas |
| 7. Prompt e catálogo | Task 15 | Texto do modelo e filtro por permissão |
| 8. Integração e avaliação | Tasks 16-17 | Riscos transversais e modelo real |
| 9. Verificação final | Task 18 | Conferência contra a Spec |

---

## Etapa 1 — Pré-condições e caracterização

### Task 1: Conferir o Plan A e alinhar o teste de isolamento ao registro novo

**Files:**
- Modify: `backend/tests/nero-company-isolation.test.ts` (imports e a chamada `createToolRegistry`, hoje em `:182-186`)

- [ ] **Step 1: Rodar as pré-condições** (seção "Pré-condições verificáveis"). Se algo faltar, pare.

- [ ] **Step 2: Ver o erro do typecheck**

Run (na raiz): `npm run backend:typecheck`
Expected: se o Plan A não atualizou o teste de isolamento, erro em `backend/tests/nero-company-isolation.test.ts` ("is missing the following properties from type 'ReadServices': leads, opportunities, meetings, leadCapture, reminders"). Se não houver erro, o arquivo já foi alinhado: pule para o Step 4.

- [ ] **Step 3: Acrescentar os serviços do Plan A**

Imports (junto aos outros de `../src/crm/`):

```ts
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { LeadsService } from '../src/crm/leads.service.js';
import { MeetingReminderService } from '../src/crm/meeting-reminder.service.js';
import { MeetingsService } from '../src/crm/meetings.service.js';
import { OpportunitiesService } from '../src/crm/opportunities.service.js';
```

Na chamada `createToolRegistry(databaseService, { ... })`, depois de `media,`:

```ts
    leads: app.get(LeadsService), opportunities: app.get(OpportunitiesService), meetings: app.get(MeetingsService),
    leadCapture: app.get(LeadCaptureService), reminders: app.get(MeetingReminderService),
```

O `IsolationFeature` desse arquivo já importa `CrmModule` (linha 19), que exporta os cinco serviços.

- [ ] **Step 4: Rodar**

Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.
Run (em `backend/`): `npx vitest run tests/nero-company-isolation.test.ts` — Expected: PASS.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit). Registrar no relatório da etapa se o Step 3 foi necessário (lacuna do Plan A).

**Critério de conclusão:** typecheck verde e os testes do Plan A e das correções passando; base pronta para o Plan B.

### Task 2: Testes de caracterização do `ProposalsService`

Fixa o comportamento atual de `create`, `transition` e `convert` (Spec seção 7, "Caracterização antes da extração"). Os testes **devem passar já no código atual**; são a rede de segurança da Task 4.

**Files:**
- Create: `backend/tests/crm-proposals-intx.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
// backend/tests/crm-proposals-intx.test.ts
// Caracterização do ProposalsService, INV-1 (ensaio não grava), autoria NERO e rascunho com opções (Spec Nero propostas, seção 7).
import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpException, type INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, asc, eq, ne } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import type { PermissionKey } from '@gestaonf/permissions';
import { createContext, createTestDatabase, seedCompany, seedMember, type TestDb } from './helpers/crm-test-env.js';
import { CrmModule } from '../src/crm/crm.module.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { ProposalsService } from '../src/crm/proposals.service.js';
import { createLeadSchema } from '../src/crm/crm.schemas.js';
import { createProposalSchema } from '../src/crm/proposal.schemas.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';
import { isPermissionDenial } from '../src/permissions/actor.js';

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let db: TestDb;
let app: INestApplicationContext;
let proposals: ProposalsService;
let capture: LeadCaptureService;
let seed: Awaited<ReturnType<typeof seedCompany>>;
let service: typeof s.services.$inferSelect;
const ctx = () => ({ userId: seed.ownerId, companyId: seed.companyId });

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'crm-proposals-intx-isolated-secret-with-32c');
  database = await createTestDatabase('crm_proposals');
  db = database.db;
  await database.migrate();
  app = await createContext(db, CrmModule);
  proposals = app.get(ProposalsService);
  capture = app.get(LeadCaptureService);
}, 60_000);

afterAll(async () => {
  await app?.close();
  await database?.drop();
  vi.unstubAllEnvs();
});

beforeEach(async () => {
  seed = await seedCompany(db);
  [service] = await db.insert(s.services).values({ companyId: seed.companyId, name: 'Consultoria', suggestedUnitPrice: '1000.00' }).returning();
});

const item = (over: Record<string, unknown> = {}) => ({ serviceId: service.id, quantity: '1.0000', unitPrice: '1000.00', ...over });
async function newLead(name = 'Diego Ramos') {
  return capture.create(ctx(), createLeadSchema.parse({ lead: { name, email: `${randomUUID()}@example.test` }, interest: { primaryServiceId: service.id } }), randomUUID());
}
async function proposalRow(id: string) {
  const [row] = await db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id));
  return row;
}
async function actor(userId = seed.ownerId) {
  const resolved = await resolveActor(db, userId, seed.companyId);
  if (!resolved) throw new Error('Usuário sem acesso à empresa de teste');
  return resolved;
}
const member = (permissions: PermissionKey[]) => seedMember(db, seed, 'COLLABORATOR', permissions);
/** Outra etapa do mesmo funil da negociação, configurada como etapa de proposta enviada. */
async function configureSentStage(opportunityId: string) {
  const [deal] = await db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, opportunityId));
  const [stage] = await db.select().from(s.crmPipelineStages)
    .where(and(eq(s.crmPipelineStages.pipelineId, deal.pipelineId), ne(s.crmPipelineStages.id, deal.stageId))).orderBy(asc(s.crmPipelineStages.position)).limit(1);
  await db.insert(s.crmSettings).values({ companyId: seed.companyId, proposalSentStageId: stage.id })
    .onConflictDoUpdate({ target: s.crmSettings.companyId, set: { proposalSentStageId: stage.id } });
  return stage;
}
async function sentProposal(opportunityId: string) {
  const created = await proposals.create(ctx(), createProposalSchema.parse({ opportunityId, items: [item()] }), randomUUID());
  return String(created.proposalId);
}
async function acceptedProposal(opportunityId: string) {
  const id = await sentProposal(opportunityId);
  await proposals.transition(ctx(), id, 'accept', { expectedVersion: (await proposalRow(id)).version }, randomUUID());
  return id;
}
async function status(promise: Promise<unknown>) {
  try { await promise; } catch (error) { return error instanceof HttpException ? error.getStatus() : isPermissionDenial(error) ? 403 : -1; }
  return 200;
}

describe('caracterização: criar', () => {
  it('por negociação emite, congela o documento e repete o resultado com a mesma chave; outra entrada com a mesma chave dá 409', async () => {
    const lead = await newLead();
    const key = randomUUID();
    const input = createProposalSchema.parse({ opportunityId: lead.opportunityId, items: [item({ quantity: '2.0000' })] });
    const first = await proposals.create(ctx(), input, key);
    expect(first).toMatchObject({ status: 'SENT', totalAmount: '2000.00', proposalCode: expect.stringMatching(/^P-\d{6}$/) });
    const row = await proposalRow(String(first.proposalId));
    expect(row.issuedSnapshot).not.toBeNull();
    expect(row.issuedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(row.sentAt).not.toBeNull();
    expect(await proposals.create(ctx(), input, key)).toEqual(first);
    expect(await status(proposals.create(ctx(), createProposalSchema.parse({ opportunityId: lead.opportunityId, items: [item()] }), key))).toBe(409);
  });

  it('move a negociação para a etapa de proposta enviada quando configurada', async () => {
    const lead = await newLead();
    const stage = await configureSentStage(lead.opportunityId);
    await sentProposal(lead.opportunityId);
    const [deal] = await db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, lead.opportunityId));
    expect(deal.stageId).toBe(stage.id);
    const [moved] = await db.select().from(s.crmActivities).where(and(eq(s.crmActivities.opportunityId, lead.opportunityId), eq(s.crmActivities.kind, 'STAGE_CHANGED')));
    expect(moved.causeReference).toMatch(/^proposal:/);
  });

  it('com lead sem cliente cria o cliente e grava CUSTOMER_LINKED', async () => {
    const lead = await newLead('Lia Cliente');
    await sentProposal(lead.opportunityId);
    const [contact] = await db.select().from(s.crmContacts).where(eq(s.crmContacts.id, lead.leadId));
    expect(contact.customerId).not.toBeNull();
    const [customer] = await db.select().from(s.customers).where(eq(s.customers.id, contact.customerId!));
    expect(customer.name).toBe('Lia Cliente');
    const linked = await db.select().from(s.crmActivities).where(and(eq(s.crmActivities.contactId, lead.leadId), eq(s.crmActivities.kind, 'CUSTOMER_LINKED')));
    expect(linked).toHaveLength(1);
  });

  it('para cliente sem negociação cria entrada e negociação', async () => {
    const [customer] = await db.insert(s.customers).values({ companyId: seed.companyId, name: 'Otto Sem Lead' }).returning();
    const created = await proposals.create(ctx(), createProposalSchema.parse({ customerId: customer.id, createOpportunity: true, items: [item()] }), randomUUID());
    const row = await proposalRow(String(created.proposalId));
    const [entry] = await db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.contactId, row.contactId));
    expect(entry.captureKind).toBe('MANUAL');
    const [deal] = await db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, row.opportunityId));
    expect(deal.primaryServiceId).toBe(service.id);
  });

  it('preço diferente do catálogo sem proposals.change_price é negado', async () => {
    const lead = await newLead();
    const userId = await member(['crm.access', 'customers.access', 'services.access', 'proposals.access', 'proposals.manage', 'customers.create']);
    const denied = proposals.create({ userId, companyId: seed.companyId }, createProposalSchema.parse({ opportunityId: lead.opportunityId, items: [item({ unitPrice: '900.00' })] }), randomUUID());
    expect(await status(denied)).toBe(403);
  });
});

describe('caracterização: aceitar, recusar e converter', () => {
  it('aceitar e recusar só de SENT; versão velha dá 409', async () => {
    const lead = await newLead();
    const id = await sentProposal(lead.opportunityId);
    const sent = await proposalRow(id);
    expect(await status(proposals.transition(ctx(), id, 'accept', { expectedVersion: sent.version + 1 }, randomUUID()))).toBe(409);
    await proposals.transition(ctx(), id, 'decline', { expectedVersion: sent.version, reason: 'Achou caro' }, randomUUID());
    const declined = await proposalRow(id);
    expect(declined).toMatchObject({ status: 'DECLINED', declineReason: 'Achou caro' });
    expect(await status(proposals.transition(ctx(), id, 'accept', { expectedVersion: declined.version }, randomUUID()))).toBe(409);
  });

  it('converter cria o rascunho com itens congelados; repetir devolve o mesmo pedido; proposta não aceita dá 409', async () => {
    const lead = await newLead();
    const notAccepted = await sentProposal(lead.opportunityId);
    expect(await status(proposals.convert(ctx(), notAccepted, { expectedVersion: (await proposalRow(notAccepted)).version }, randomUUID(), await actor()))).toBe(409);
    const id = await acceptedProposal(lead.opportunityId);
    const version = (await proposalRow(id)).version;
    const key = randomUUID();
    const first = await proposals.convert(ctx(), id, { expectedVersion: version }, key, await actor());
    expect(first).toMatchObject({ status: 'ACCEPTED', saleStatus: 'DRAFT', orderCode: expect.stringMatching(/^\d{5}$/) });
    const [sale] = await db.select().from(s.sales).where(eq(s.sales.id, String(first.saleId)));
    expect(sale).toMatchObject({ sourceProposalId: id, status: 'DRAFT' });
    const items = await db.select().from(s.saleItems).where(eq(s.saleItems.saleId, sale.id));
    expect(items.map((row) => row.serviceNameSnapshot)).toEqual(['Consultoria']);
    expect(await db.select().from(s.saleInstallments).where(eq(s.saleInstallments.saleId, sale.id))).toHaveLength(0);
    const again = await proposals.convert(ctx(), id, { expectedVersion: version }, randomUUID(), await actor());
    expect(again.saleId).toBe(first.saleId);
    expect((await proposalRow(id)).status).toBe('ACCEPTED');
  });
});
```

Notas:
- `status()` normaliza a recusa: `HttpException` devolve o código; negação de permissão (`PermissionDeniedException`, que pode não estender `HttpException`) vira 403.
- O funil padrão é criado pela captação; `configureSentStage` escolhe outra etapa do mesmo funil. Se o funil padrão tiver uma etapa só, o teste falha no `stage.id`: nesse caso, insira uma etapa (`s.crmPipelineStages`, `position` = maior + 1) no próprio helper e registre no relatório.

- [ ] **Step 2: Rodar no código atual**

Run: `npx vitest run tests/crm-proposals-intx.test.ts`
Expected: PASS (7 testes). Se algum falhar, o teste está descrevendo errado o comportamento atual: corrija o teste (nunca o domínio nesta tarefa) e registre a diferença no relatório.

- [ ] **Step 3: Deixar no working tree para revisão** (sem commit). Fim da Etapa 1.

**Critério de conclusão:** os 7 cenários de caracterização da Spec (seção 7) passam no código atual.

---
## Etapa 2 — Núcleo InTx e autoria NERO

### Task 3: `createDraftRetryingInTx` com a origem da proposta

A conversão pelo Nero precisa criar o rascunho na transação do ensaio, com a colisão de código tratada por savepoint (Spec D13 e seção 6). Hoje `createDraftRetryingInTx` (`backend/src/sales/sales.service.ts:213-224`) não aceita `sourceProposalId`, `requestHash` nem `frozenItems`. Veja a restrição de savepoint em "Pré-condições verificáveis": só o pedido pode ficar no savepoint.

**Files:**
- Modify: `backend/src/sales/sales.service.ts:186-188` (tipo das opções) e `:213-224`
- Test: `backend/tests/crm-proposals-intx.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes** (imports no topo; `describe` no fim do arquivo)

```ts
import { SalesService, type SalesTx } from '../src/sales/sales.service.js';
import type { ProposalSnapshot } from '../src/crm/proposal.types.js';
```

```ts
describe('createDraftRetryingInTx com origem de proposta', () => {
  it('repassa sourceProposalId, requestHash e os itens congelados', async () => {
    const lead = await newLead();
    const created = await proposals.create(ctx(), createProposalSchema.parse({ opportunityId: lead.opportunityId, items: [item({ description: 'Escopo combinado' })] }), randomUUID());
    const id = String(created.proposalId);
    const snapshot = (await proposalRow(id)).issuedSnapshot as unknown as ProposalSnapshot;
    const who = await actor();
    const salesService = app.get(SalesService);
    const sale = await db.transaction((tx) => salesService.createDraftRetryingInTx(tx as unknown as SalesTx, who, randomUUID(), {
      customerId: snapshot.recipient.customerId, installments: [],
      items: snapshot.items.map((i) => ({ serviceId: i.serviceId, quantity: i.quantity, unitPrice: i.unitPrice, discountAmount: i.discountAmount, description: 'Outro texto' })),
    }, 'test:retrying', { sourceProposalId: id, requestHash: 'a'.repeat(64), frozenItems: snapshot.items }));
    expect(sale).toMatchObject({ sourceProposalId: id, requestHash: 'a'.repeat(64), status: 'DRAFT' });
    const [row] = await db.select().from(s.saleItems).where(eq(s.saleItems.saleId, sale.id));
    expect(row.descriptionSnapshot).toBe('Escopo combinado');
  });

  it('sem opções mantém o comportamento atual (sem proposta e com hash calculado)', async () => {
    const [customer] = await db.insert(s.customers).values({ companyId: seed.companyId, name: 'Rita Venda' }).returning();
    const who = await actor();
    const salesService = app.get(SalesService);
    const sale = await db.transaction((tx) => salesService.createDraftRetryingInTx(tx as unknown as SalesTx, who, randomUUID(), {
      customerId: customer.id, installments: [], items: [{ serviceId: service.id, quantity: '1.0000', unitPrice: '1000.00', discountAmount: '0.00' }],
    }, 'test:retrying'));
    expect(sale.sourceProposalId).toBeNull();
    expect(sale.requestHash).toMatch(/^[a-f0-9]{64}$/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/crm-proposals-intx.test.ts -t "createDraftRetryingInTx"`
Expected: o primeiro teste FALHA (`sourceProposalId` nulo: o 6º argumento é ignorado). O typecheck também acusa "Expected 5 arguments, but got 6".

- [ ] **Step 3: Implementar em `backend/src/sales/sales.service.ts`**

Logo abaixo de `export type SalesTx` (linha 20):

```ts
type FrozenSaleItem = Pick<typeof saleItems.$inferSelect, 'serviceId' | 'serviceNameSnapshot' | 'descriptionSnapshot' | 'unitLabelSnapshot' | 'nationalTaxCodeSnapshot' | 'nbsCodeSnapshot'>;
/** Origem do rascunho: o hash do pedido e, na conversão de proposta, a proposta e os itens congelados. */
export type DraftOptions = { requestHash: string; sourceProposalId?: string; frozenItems?: FrozenSaleItem[] };
```

Na assinatura de `createDraftInTx` (linhas 186-187), trocar o tipo literal de `options` por `options: DraftOptions`.

Substituir `createDraftRetryingInTx` (linhas 213-224) por:

```ts
  /** Cria o rascunho na transação recebida. O savepoint permite repetir uma colisão de número. Sem `requestHash`, usa o hash do usuário e da entrada. */
  async createDraftRetryingInTx(tx: SalesTx, actor: Actor, key: string, rawInput: CreateSaleInput, entry: string, options: Partial<DraftOptions> = {}) {
    const input = createSaleSchema.parse(rawInput);
    const requestHash = options.requestHash ?? createHash('sha256').update(JSON.stringify({ userId: actor.userId, input })).digest('hex');
    for (let attempt = 0; attempt < 16; attempt++) {
      try {
        return await tx.transaction((savepoint) => this.createDraftInTx(savepoint, actor, key, input, { ...options, requestHash }, entry));
      } catch (error) {
        if (!isUniqueViolation(error) || constraintName(error) !== ORDER_CODE_TAKEN) throw error;
      }
    }
    throw new ConflictException('Não foi possível reservar um código de pedido; tente novamente');
  }
```

`createSaleSchema` só tem `default` (sem `transform`), então validar de novo uma entrada já validada não muda nada.

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/crm-proposals-intx.test.ts` — Expected: PASS (9 testes).
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** o rascunho criado pelo caminho com savepoint guarda a proposta de origem, o hash recebido e os itens congelados; sem opções, nada muda.

### Task 4: Extrair `commandInTx`, `createInTx`, `transitionInTx` e `convertInTx` guiado por INV-1

**Files:**
- Modify: `backend/src/crm/proposals.service.ts:57-83` (`command`), `:142-162` (`create`), `:212-227` (`transition`), `:280-303` (`convert`)
- Test: `backend/tests/crm-proposals-intx.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes de INV-1** (import no topo; o resto no fim do arquivo)

```ts
import type { CrmTx } from '../src/crm/crm-normalization.js';
```

```ts
class Rollback extends Error {}
/** Executa dentro de uma transação que é sempre desfeita, como o ensaio do Nero. */
async function rolledBack<T>(work: (tx: CrmTx) => Promise<T>): Promise<T> {
  let result: T | undefined;
  await expect(db.transaction(async (tx) => {
    result = await work(tx as unknown as CrmTx);
    throw new Rollback();
  })).rejects.toBeInstanceOf(Rollback);
  return result as T;
}
const sorted = (rows: unknown[]) => rows.map((row) => JSON.stringify(row)).sort();
/** Tudo o que a proposta e a conversão gravam para a empresa (Spec INV-1, mais o histórico de situação do pedido). */
async function snapshot(companyId: string) {
  const tables = await Promise.all([
    db.select().from(s.crmProposals).where(eq(s.crmProposals.companyId, companyId)),
    db.select().from(s.crmProposalItems).where(eq(s.crmProposalItems.companyId, companyId)),
    db.select().from(s.crmProposalEvents).where(eq(s.crmProposalEvents.companyId, companyId)),
    db.select().from(s.crmProposalCommands).where(eq(s.crmProposalCommands.companyId, companyId)),
    db.select().from(s.crmProposalCounters).where(eq(s.crmProposalCounters.companyId, companyId)),
    db.select().from(s.crmActivities).where(eq(s.crmActivities.companyId, companyId)),
    db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.companyId, companyId)),
    db.select().from(s.crmContacts).where(eq(s.crmContacts.companyId, companyId)),
    db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.companyId, companyId)),
    db.select().from(s.customers).where(eq(s.customers.companyId, companyId)),
    db.select().from(s.sales).where(eq(s.sales.companyId, companyId)),
    db.select().from(s.saleItems).where(eq(s.saleItems.companyId, companyId)),
    db.select().from(s.saleInstallments).where(eq(s.saleInstallments.companyId, companyId)),
    db.select().from(s.saleOrderCodes).where(eq(s.saleOrderCodes.companyId, companyId)),
    db.select().from(s.saleStatusHistory).where(eq(s.saleStatusHistory.companyId, companyId)),
  ]);
  return JSON.stringify(tables.map(sorted));
}

describe('INV-1: ensaio não grava', () => {
  it('createInTx (lead sem cliente, etapa configurada) devolve o resultado e não deixa nada', async () => {
    const lead = await newLead('Ina Ensaio');
    await configureSentStage(lead.opportunityId);
    const before = await snapshot(seed.companyId);
    const result = await rolledBack((tx) => proposals.createInTx(tx, ctx(), createProposalSchema.parse({ opportunityId: lead.opportunityId, items: [item()] }), randomUUID()));
    expect(result).toMatchObject({ status: 'SENT', totalAmount: '1000.00' });
    expect(await snapshot(seed.companyId)).toBe(before);
  });

  it('createInTx para cliente sem negociação não deixa lead, entrada nem negociação', async () => {
    const [customer] = await db.insert(s.customers).values({ companyId: seed.companyId, name: 'Ivo Sem Lead' }).returning();
    const before = await snapshot(seed.companyId);
    await rolledBack((tx) => proposals.createInTx(tx, ctx(), createProposalSchema.parse({ customerId: customer.id, createOpportunity: true, items: [item()] }), randomUUID()));
    expect(await snapshot(seed.companyId)).toBe(before);
  });

  it('transitionInTx (aceite e recusa) não deixa nada', async () => {
    const lead = await newLead();
    const id = await sentProposal(lead.opportunityId);
    const version = (await proposalRow(id)).version;
    const before = await snapshot(seed.companyId);
    expect(await rolledBack((tx) => proposals.transitionInTx(tx, ctx(), id, 'accept', { expectedVersion: version }, randomUUID()))).toMatchObject({ status: 'ACCEPTED' });
    expect(await rolledBack((tx) => proposals.transitionInTx(tx, ctx(), id, 'decline', { expectedVersion: version, reason: 'Teste' }, randomUUID()))).toMatchObject({ status: 'DECLINED' });
    expect(await snapshot(seed.companyId)).toBe(before);
  });

  it('convertInTx cria o rascunho dentro da transação e não deixa nada', async () => {
    const lead = await newLead();
    const id = await acceptedProposal(lead.opportunityId);
    const version = (await proposalRow(id)).version;
    const who = await actor();
    const before = await snapshot(seed.companyId);
    const result = await rolledBack((tx) => proposals.convertInTx(tx, ctx(), id, { expectedVersion: version }, randomUUID(), who));
    expect(result).toMatchObject({ saleStatus: 'DRAFT', orderCode: expect.stringMatching(/^\d{5}$/) });
    expect(await snapshot(seed.companyId)).toBe(before);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/crm-proposals-intx.test.ts -t "INV-1"`
Expected: FAIL ("proposals.createInTx is not a function", e o mesmo para `transitionInTx` e `convertInTx`).

- [ ] **Step 3: Implementar a extração em `backend/src/crm/proposals.service.ts`**

3a. Tipo do trabalho do comando, logo abaixo de `const proposalColumns` (linha 27):

```ts
type ProposalWork = (a: CrmAccess, tx: CrmTx) => Promise<Record<string, unknown>>;
```

3b. Substituir `command` (linhas 57-83) por:

```ts
  /** Comando idempotente na transação recebida (D13): acesso, lock da chave, resultado já gravado ou o trabalho. Sem nova tentativa. */
  private async commandInTx(tx: CrmTx, ctx: CrmContext, action: string, key: string, input: unknown, work: ProposalWork) {
    key = parseInput(keySchema, key);
    const namespace = `proposal:${action}:${ctx.userId}`, hash = commandHash(input);
    try {
      const a = await this.policy.access(ctx, tx);
      await lockKeys(tx, [`crm:command:${a.companyId}:${namespace}:${key}`]);
      const [previous] = await tx.select().from(crmProposalCommands).where(and(eq(crmProposalCommands.companyId, a.companyId), eq(crmProposalCommands.namespace, namespace), eq(crmProposalCommands.idempotencyKey, key))).limit(1);
      if (previous) {
        await this.row(a, previous.proposalId, tx);
        if (previous.requestHash !== hash) throw new ConflictException('Chave reutilizada com dados diferentes');
        return previous.result;
      }
      const result = await work(a, tx);
      await tx.insert(crmProposalCommands).values({ companyId: a.companyId, namespace, idempotencyKey: key, requestHash: hash, proposalId: String(result.proposalId), result });
      return result;
    } catch (e) {
      if (constraintName(e) === 'customers_company_tax_id_uq') throw new ConflictException({ code: 'PROPOSAL_CUSTOMER_CONFLICT', message: 'CPF/CNPJ já cadastrado. Selecione o cliente existente.' });
      throw e;
    }
  }
  /** Caminho HTTP: transação própria e nova tentativa inteira quando o código do pedido colide. */
  private async command(ctx: CrmContext, action: string, key: string, input: unknown, work: ProposalWork) {
    for (let attempt = 0; attempt < 128; attempt++) {
      try {
        return await this.database.db.transaction(tx => this.commandInTx(tx, ctx, action, key, input, work));
      } catch (e) {
        if (constraintName(e) === ORDER_CODE_TAKEN) continue;
        throw e;
      }
    }
    throw new ConflictException('Não foi possível reservar o código do pedido');
  }
```

3c. Substituir `create` (linhas 142-162) por:

```ts
  create(ctx: CrmContext, raw: CreateProposal, key: string) {
    const input = parseInput(createProposalSchema, raw);
    return this.command(ctx, 'create', key, input, (a, tx) => this.createWork(a, tx, input, key));
  }
  /** Criação na transação do chamador (ensaio e confirmação do Nero). */
  createInTx(tx: CrmTx, ctx: CrmContext, raw: CreateProposal, key: string) {
    const input = parseInput(createProposalSchema, raw);
    return this.commandInTx(tx, ctx, 'create', key, input, (a, inner) => this.createWork(a, inner, input, key));
  }
  private async createWork(a: CrmAccess, tx: CrmTx, input: CreateProposal, key: string) {
    // corpo de `work` atual (linhas 145-160), sem nenhuma mudança: contextForCreation, customer, CUSTOMER_LINKED,
    // items, contador, insert da proposta e dos itens, evento CREATED e `return this.result(await this.issue(...))`.
  }
```

Copie o corpo literalmente (linhas 145-160 do arquivo atual). Nenhuma mudança de ordem de locks, validações ou eventos.

3d. Substituir `transition` (linhas 212-227) por:

```ts
  transition(ctx: CrmContext, id: string, action: 'send' | 'accept' | 'decline', raw: { expectedVersion: number; reason?: string | null }, key: string) {
    const input = parseInput(action === 'decline' ? declineProposalSchema : proposalCommandSchema, raw);
    return this.command(ctx, `${action}:${id}`, key, input, (a, tx) => this.transitionWork(a, tx, id, action, input));
  }
  /** Envio, aceite ou recusa na transação do chamador (ensaio e confirmação do Nero). */
  transitionInTx(tx: CrmTx, ctx: CrmContext, id: string, action: 'send' | 'accept' | 'decline', raw: { expectedVersion: number; reason?: string | null }, key: string) {
    const input = parseInput(action === 'decline' ? declineProposalSchema : proposalCommandSchema, raw);
    return this.commandInTx(tx, ctx, `${action}:${id}`, key, input, (a, inner) => this.transitionWork(a, inner, id, action, input));
  }
  private async transitionWork(a: CrmAccess, tx: CrmTx, id: string, action: 'send' | 'accept' | 'decline', input: { expectedVersion: number; reason?: string | null }) {
    // corpo de `work` atual (linhas 215-225), sem mudança.
  }
```

Copie o corpo das linhas 215-225. A expressão `'reason' in input && typeof input.reason === 'string'` continua válida com o tipo declarado.

3e. Substituir `convert` (linhas 280-303) por:

```ts
  convert(ctx: CrmContext, id: string, raw: { expectedVersion: number }, key: string, actor: Actor) {
    const input = parseInput(proposalCommandSchema, raw);
    return this.command(ctx, `convert:${id}`, key, input, (a, tx) => this.convertWork(a, tx, id, input, actor));
  }
  /** Conversão na transação do chamador (ensaio e confirmação do Nero). A colisão do código do pedido é repetida em savepoint. */
  convertInTx(tx: CrmTx, ctx: CrmContext, id: string, raw: { expectedVersion: number }, key: string, actor: Actor) {
    const input = parseInput(proposalCommandSchema, raw);
    return this.commandInTx(tx, ctx, `convert:${id}`, key, input, (a, inner) => this.convertWork(a, inner, id, input, actor));
  }
  private async convertWork(a: CrmAccess, tx: CrmTx, id: string, input: { expectedVersion: number }, actor: Actor) {
    // corpo de `work` atual (linhas 283-301), com UMA troca: a linha 297.
  }
```

Copie o corpo das linhas 283-301 e troque só a criação do pedido (linha 297) por:

```ts
      const sale = await this.saleService.createDraftRetryingInTx(tx, actor, randomUUID(), saleInput, 'POST /crm/proposals/:id/convert',
        { sourceProposalId: id, requestHash: commandHash({ proposalId: id, issuedHash: p.issuedHash }), frozenItems: snapshot.items });
```

- A chave do pedido continua `randomUUID()`, como hoje: a idempotência da conversão é a de `crm_proposal_commands`; reaproveitar a chave do comando no pedido poderia colidir com `sales_company_idempotency_key_uq`.
- O laço de 128 tentativas do caminho HTTP continua (Spec seção 7); com o savepoint, ele raramente é usado.
- `update` (`:180`), `remove` (`:248`), `duplicate` (`:259`), `preview`, `get` e `settings` não mudam.

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/crm-proposals-intx.test.ts` — Expected: PASS (13 testes: caracterização, rascunho e INV-1).
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

- [ ] **Step 5: Regressão das propostas no site e no Nero**

Run (em `backend/`): `npx vitest run tests/crm-status-automation.test.ts tests/nero-sales-conversation.test.ts`
Expected: PASS. Depois, `npx vitest run` e confira que nenhum teste de CRM ou vendas falhou (critério 17.1: resposta HTTP inalterada).

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** os três núcleos InTx existem; INV-1 comprovado em 15 tabelas; a caracterização continua verde.

### Task 5: Autoria NERO nos eventos, nas atividades e na captação da proposta

**Files:**
- Modify: `backend/src/crm/proposal-sale-link.ts:8,40-57`
- Modify: `backend/src/crm/proposals.service.ts` (tipos, `commandInTx`, `createWork`, `issue`, `contextForCreation`, `event`, assinaturas)
- Test: `backend/tests/crm-proposals-intx.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes** (fim do arquivo)

```ts
describe('autoria NERO (D12)', () => {
  const neroCtx = (key: string) => ({ ...ctx(), actorType: 'NERO' as const, causeReference: `nero:${key}` });

  it('criar pelo Nero: eventos e atividades NERO; atividade com a causa do Nero e o eventId; etapa mantém proposal:<id>', async () => {
    const lead = await newLead('Nara Nero');
    await configureSentStage(lead.opportunityId);
    const key = randomUUID();
    const result = await db.transaction((tx) => proposals.createInTx(tx as unknown as CrmTx, neroCtx(key), createProposalSchema.parse({ opportunityId: lead.opportunityId, items: [item()] }), key));
    const id = String(result.proposalId);
    const events = await db.select().from(s.crmProposalEvents).where(eq(s.crmProposalEvents.proposalId, id));
    expect(events.map((event) => event.eventType).sort()).toEqual(['CREATED', 'SENT']);
    for (const event of events) expect(event).toMatchObject({ actorType: 'NERO', actorUserId: seed.ownerId });
    const proposalActivities = await db.select().from(s.crmActivities).where(eq(s.crmActivities.proposalId, id));
    expect(proposalActivities.map((row) => row.kind).sort()).toEqual(['PROPOSAL_CREATED', 'PROPOSAL_SENT']);
    for (const row of proposalActivities) {
      expect(row).toMatchObject({ actorType: 'NERO', actorUserId: seed.ownerId, causeReference: `nero:${key}` });
      expect(events.map((event) => event.id)).toContain((row.changes as { eventId: string }).eventId);
    }
    const [linked] = await db.select().from(s.crmActivities).where(and(eq(s.crmActivities.contactId, lead.leadId), eq(s.crmActivities.kind, 'CUSTOMER_LINKED')));
    expect(linked).toMatchObject({ actorType: 'NERO', actorUserId: seed.ownerId, causeReference: `nero:${key}` });
    const [stage] = await db.select().from(s.crmActivities).where(and(eq(s.crmActivities.opportunityId, lead.opportunityId), eq(s.crmActivities.kind, 'STAGE_CHANGED')));
    expect(stage).toMatchObject({ actorType: 'NERO', actorUserId: seed.ownerId, causeReference: `proposal:${id}` });
  });

  it('cliente sem negociação pelo Nero: entrada com origem NERO e a chave da operação', async () => {
    const [customer] = await db.insert(s.customers).values({ companyId: seed.companyId, name: 'Noel Cliente' }).returning();
    const key = randomUUID();
    const result = await db.transaction((tx) => proposals.createInTx(tx as unknown as CrmTx, neroCtx(key), createProposalSchema.parse({ customerId: customer.id, createOpportunity: true, items: [item()] }), key));
    const row = await proposalRow(String(result.proposalId));
    const [entry] = await db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.contactId, row.contactId));
    expect(entry).toMatchObject({ captureKind: 'NERO', sourceNamespace: 'nero:action', sourceEventId: key });
  });

  it('aceite e conversão pelo Nero também ficam com ator NERO', async () => {
    const lead = await newLead();
    const id = await sentProposal(lead.opportunityId);
    const accept = randomUUID(), convert = randomUUID();
    await db.transaction((tx) => proposals.transitionInTx(tx as unknown as CrmTx, neroCtx(accept), id, 'accept', { expectedVersion: 2 }, accept));
    const who = await actor();
    await db.transaction((tx) => proposals.convertInTx(tx as unknown as CrmTx, neroCtx(convert), id, { expectedVersion: 3 }, convert, who));
    const events = await db.select().from(s.crmProposalEvents).where(and(eq(s.crmProposalEvents.proposalId, id), eq(s.crmProposalEvents.actorType, 'NERO')));
    expect(events.map((event) => event.eventType).sort()).toEqual(['ACCEPTED', 'SALE_DRAFT_CREATED']);
  });

  it('pelo site continua USER, com a causa proposal-event:<id>', async () => {
    const lead = await newLead();
    const id = await sentProposal(lead.opportunityId);
    for (const event of await db.select().from(s.crmProposalEvents).where(eq(s.crmProposalEvents.proposalId, id))) expect(event.actorType).toBe('USER');
    for (const row of await db.select().from(s.crmActivities).where(eq(s.crmActivities.proposalId, id))) {
      expect(row.causeReference).toBe(`proposal-event:${(row.changes as { eventId: string }).eventId}`);
    }
  });
});
```

A versão da proposta é 1 na criação, 2 depois da emissão e 3 depois do aceite. Se o teste falhar por versão, leia-a com `proposalRow` antes de cada chamada.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/crm-proposals-intx.test.ts -t "autoria NERO"`
Expected: FAIL (ator `USER` nos eventos e atividades; entrada `MANUAL`). O typecheck acusa `actorType` desconhecido em `CrmContext`.

- [ ] **Step 3: Implementar em `backend/src/crm/proposal-sale-link.ts`**

Trocar o tipo da linha 8:

```ts
/** Quem grava o evento. Sem `actorType`, é o usuário (vendas e site). NERO traz a referência da operação (D12). */
export type ProposalEventActor = { companyId: string; userId: string; actorType?: 'USER' | 'NERO'; causeReference?: string };
type LinkActor = ProposalEventActor;
```

Em `recordProposalEventInTx` (linhas 41-57), trocar `actorType: 'USER'` nas duas gravações por `actorType: actor.actorType ?? 'USER'`, e a causa da atividade por `causeReference: actor.causeReference ?? \`proposal-event:${event.id}\``. O `eventId` continua em `changes`.

`markProposalSaleConfirmedInTx`, `revertProposalConversionInTx` e `recordSaleDraftDiscardedInTx` não mudam: recebem `{ companyId, userId }` e continuam USER.

- [ ] **Step 4: Implementar em `backend/src/crm/proposals.service.ts`**

4a. Imports:

```ts
import { CrmHistoryService, type HistoryActor } from './crm-history.service.js';
import { LeadCaptureService, type VerifiedCaptureSource } from './lead-capture.service.js';
import { activeProposalSale, recordProposalEventInTx, type ProposalEventActor } from './proposal-sale-link.js';
```

4b. Tipos e helper (substituem o `ProposalWork` da Task 4):

```ts
type Authorship = { actorType?: 'USER'; causeReference?: undefined } | { actorType: 'NERO'; causeReference: string };
/** Contexto da proposta com a autoria (D12): sem `actorType`, o usuário; NERO com a referência `nero:<chave da operação>`. */
export type ProposalContext = CrmContext & Authorship;
type ProposalAccess = CrmAccess & Authorship;
type ProposalWork = (a: ProposalAccess, tx: CrmTx) => Promise<Record<string, unknown>>;
const historyActor = (a: ProposalAccess): HistoryActor =>
  a.actorType === 'NERO' ? { type: 'NERO', userId: a.userId, causeReference: a.causeReference } : { type: 'USER', userId: a.userId };
```

A união torna obrigatória a causa quando o ator é NERO (o banco exige usuário, e D12 exige a referência).

4c. Em `commandInTx`, trocar `const a = await this.policy.access(ctx, tx);` por:

```ts
      const access = await this.policy.access(ctx, tx);
      const a: ProposalAccess = ctx.actorType === 'NERO' ? { ...access, actorType: 'NERO', causeReference: ctx.causeReference } : { ...access, actorType: 'USER' };
```

4d. Trocar `ctx: CrmContext` por `ctx: ProposalContext` em `commandInTx`, `command`, `create`, `createInTx`, `transition`, `transitionInTx`, `convert` e `convertInTx`; e `a: CrmAccess` por `a: ProposalAccess` em `createWork`, `transitionWork`, `convertWork`, `contextForCreation` e `issue`. Os chamadores HTTP continuam passando `CrmContext` (compatível com o ramo USER).

4e. `event` aceita qualquer ator de evento (também os `CrmAccess` de `update`, `remove` e `duplicate`, que seguem USER):

```ts
  private event(a: ProposalEventActor, tx: CrmTx, p: Proposal, kind: string, before: Record<string, unknown> | null, after: Record<string, unknown>, reason?: string | null) {
    return recordProposalEventInTx(tx, a, p, kind, before, after, reason);
  }
```

4f. Histórico com o ator do contexto. Em `createWork` (CUSTOMER_LINKED) e em `issue` (STAGE_CHANGED), trocar `this.history.record(tx, a, {` por `this.history.recordAs(tx, a.companyId, historyActor(a), {`. O `causeReference: \`proposal:${p.id}\`` explícito de STAGE_CHANGED prevalece sobre o do ator (`recordAs` usa `data.causeReference ?? actor.causeReference`), como pede D12.

4g. Captação com origem NERO em `contextForCreation` (linhas 134-137). Antes de `const capture = ...`:

```ts
    // Negociação criada pelo Nero: entrada com origem NERO e a chave da operação (Spec seção 14).
    const source: VerifiedCaptureSource | undefined = a.actorType === 'NERO' ? { kind: 'NERO', namespace: 'nero:action', eventId: key } : undefined;
```

e passar `source` como último argumento nas duas chamadas: `captureInTx(a, createEntrySchema.parse(common), captureKey, tx, contacts[0].id, source)` e `captureInTx(a, createLeadSchema.parse({ ... }), captureKey, tx, undefined, source)`. Com origem NERO, a captação do Plan A grava o histórico com ator NERO e causa `nero:<chave>`.

- [ ] **Step 5: Rodar**

Run: `npx vitest run tests/crm-proposals-intx.test.ts` — Expected: PASS (17 testes).
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.
Run (em `backend/`): `npx vitest run tests/crm-status-automation.test.ts tests/nero-sales-conversation.test.ts tests/crm-meetings-intx.test.ts` — Expected: PASS (vendas continuam gravando USER nos eventos de proposta).

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit). Fim da Etapa 2.

**Critério de conclusão:** com `actorType: 'NERO'`, eventos e atividades de proposta têm ator NERO, quem pediu e `nero:<chave>`; STAGE_CHANGED mantém `proposal:<id>`; a negociação criada pela proposta tem entrada NERO; site e vendas continuam USER.

---

## Etapa 3 — Suporte de domínio

### Task 6: `web-origin.ts` (regra única de `WEB_ORIGIN`) e o convite por e-mail

**Files:**
- Create: `backend/src/common/web-origin.ts`
- Modify: `backend/src/emails/emails.service.ts:82-83`
- Create: `backend/tests/web-origin.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
// backend/tests/web-origin.test.ts
// Regra única de WEB_ORIGIN (Spec Nero propostas, seção 6) e regressão do link de convite (teste 17).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { publicFormLink, webOrigin } from '../src/common/web-origin.js';
import { EmailsService } from '../src/emails/emails.service.js';

afterEach(() => vi.unstubAllEnvs());

describe('webOrigin', () => {
  it('aceita https', () => {
    vi.stubEnv('WEB_ORIGIN', 'https://app.example.test');
    expect(webOrigin()?.origin).toBe('https://app.example.test');
  });
  it('aceita http em localhost e 127.0.0.1 fora de produção', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('WEB_ORIGIN', 'http://localhost:3001');
    expect(webOrigin()?.origin).toBe('http://localhost:3001');
    vi.stubEnv('WEB_ORIGIN', 'http://127.0.0.1:3001');
    expect(webOrigin()?.origin).toBe('http://127.0.0.1:3001');
  });
  it('recusa http em produção (mesmo localhost) e http fora de localhost', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('WEB_ORIGIN', 'http://localhost:3001');
    expect(webOrigin()).toBeNull();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('WEB_ORIGIN', 'http://app.example.test');
    expect(webOrigin()).toBeNull();
  });
  it('recusa URL com usuário ou senha e texto que não é URL', () => {
    vi.stubEnv('WEB_ORIGIN', 'https://user:secret@app.example.test');
    expect(webOrigin()).toBeNull();
    vi.stubEnv('WEB_ORIGIN', 'não é url');
    expect(webOrigin()).toBeNull();
  });
  it('publicFormLink monta /f/<slug> ou devolve null', () => {
    vi.stubEnv('WEB_ORIGIN', 'https://app.example.test');
    expect(publicFormLink('contato-site')).toBe('https://app.example.test/f/contato-site');
    vi.stubEnv('WEB_ORIGIN', 'ftp://app.example.test');
    expect(publicFormLink('contato-site')).toBeNull();
  });
});

describe('convite por e-mail (regressão)', () => {
  const invite = { id: randomUUID(), version: 1, email: 'convidado@example.test', name: 'Convidado', accountName: 'Conta', companies: ['Empresa'] };
  const ctx = { companyId: randomUUID(), userId: randomUUID() };
  function emails() {
    const service = new EmailsService(undefined as never, undefined as never, { requireKey: () => Buffer.alloc(32) } as never);
    const enqueue = vi.spyOn(service, 'enqueueInTx').mockResolvedValue(undefined as never);
    return { service, enqueue };
  }
  it('mantém o link de aceite com o token', async () => {
    vi.stubEnv('WEB_ORIGIN', 'https://app.example.test');
    const { service, enqueue } = emails();
    await service.enqueueInvitationInTx(undefined as never, ctx, invite, 'tok123');
    expect(enqueue.mock.calls[0][2].message).toContain('https://app.example.test/aceitar-convite#token=tok123');
  });
  it('WEB_ORIGIN inválido mantém a mensagem de erro', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('WEB_ORIGIN', 'http://app.example.test');
    await expect(emails().service.enqueueInvitationInTx(undefined as never, ctx, invite, 'tok123')).rejects.toThrow('WEB_ORIGIN inválido para convites');
  });
});
```

Os dois testes de convite passam já no código atual (regressão); os de `webOrigin` falham até o arquivo existir.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/web-origin.test.ts`
Expected: FAIL ao importar `../src/common/web-origin.js` (arquivo inexistente).

- [ ] **Step 3: Implementar**

```ts
// backend/src/common/web-origin.ts
/**
 * Regra única de WEB_ORIGIN válido (convites e links públicos): https, ou http em localhost/127.0.0.1 fora de produção;
 * sem usuário e senha. Sem a variável, vale o frontend local (mesmo padrão de `common/origins.ts`).
 */
export function webOrigin(): URL | null {
  let base: URL;
  try {
    base = new URL(process.env.WEB_ORIGIN ?? 'http://localhost:3001');
  } catch {
    return null;
  }
  const localHttp = base.protocol === 'http:' && process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1'].includes(base.hostname);
  if ((base.protocol !== 'https:' && !localHttp) || base.username || base.password) return null;
  return base;
}

/** Link público do formulário (rota `/f/:slug` do frontend, `frontend/src/main.tsx:102`). Null com WEB_ORIGIN inválido. */
export function publicFormLink(slug: string): string | null {
  const base = webOrigin();
  return base ? new URL(`/f/${encodeURIComponent(slug)}`, base).href : null;
}
```

Em `backend/src/emails/emails.service.ts`, importar `import { webOrigin } from '../common/web-origin.js';` e trocar as linhas 82-83 por:

```ts
    const base = webOrigin();
    if (!base) throw new ServiceUnavailableException('WEB_ORIGIN inválido para convites');
```

O resto do método (link, assunto, mensagem) não muda.

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/web-origin.test.ts` — Expected: PASS (7 testes).
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** uma única regra de `WEB_ORIGIN`, usada pelo convite (mesmo link e mesma mensagem) e pronta para o link de formulário.

### Task 7: `LeadsService.formEntries` e `formEntryResponse`

**Files:**
- Modify: `backend/src/crm/leads.service.ts` (imports e dois métodos no fim da classe)
- Create: `backend/tests/crm-form-entries.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
// backend/tests/crm-form-entries.test.ts
// Entradas de formulário para o Nero e candidatos a cliente (Spec Nero propostas, seções 5.1, 6 e 8).
import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { CrmModule } from '../src/crm/crm.module.js';
import { FormsService } from '../src/crm/forms.service.js';
import { FormSubmissionService } from '../src/crm/form-submission.service.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { LeadsService } from '../src/crm/leads.service.js';
import { createFormSchema } from '../src/crm/form.schemas.js';
import { createLeadSchema } from '../src/crm/crm.schemas.js';
import { createHttpApp, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let forms: FormsService, subs: FormSubmissionService, leads: LeadsService, capture: LeadCaptureService;
let seed: Awaited<ReturnType<typeof seedCompany>>;
const ctx = () => ({ userId: seed.ownerId, companyId: seed.companyId });
const ids = { plan: randomUUID(), topics: randomUUID(), notes: randomUUID(), monthly: randomUUID(), yearly: randomUUID(), seo: randomUUID(), ads: randomUUID() };
const fields = [
  { id: 'name', system: true, label: 'Nome' }, { id: 'phone', system: true, label: 'Telefone' }, { id: 'email', system: true, label: 'E-mail' },
  { id: ids.plan, kind: 'SELECT', label: 'Plano', required: false, options: [{ id: ids.monthly, label: 'Mensal' }, { id: ids.yearly, label: 'Anual' }] },
  { id: ids.topics, kind: 'MULTI_SELECT', label: 'Interesses', required: false, options: [{ id: ids.seo, label: 'SEO' }, { id: ids.ads, label: 'Anúncios' }] },
  { id: ids.notes, kind: 'LONG_TEXT', label: 'Mensagem', required: false },
];
async function newForm(name: string, owner = ctx()) {
  return forms.create(owner, createFormSchema.parse({ name, fields }), randomUUID());
}
async function submit(form: { slug: string }, n: number, extra: Record<string, unknown> = {}) {
  const definition = await subs.view(form.slug);
  return subs.submit(form.slug, { formVersion: definition.version, consent: true, consentVersion: definition.consentVersion,
    answers: { name: `Pessoa ${n}`, phone: `119${String(70000000 + n)}`, email: `pessoa${n}@example.test`, ...extra } }, randomUUID(), `192.0.2.${n}`);
}
async function contactByEmail(email: string) {
  const [row] = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.email, email));
  return row;
}

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'crm-form-entries-isolated-secret-with-32-chars');
  env = await createTestDatabase('crm_form_entries');
  await env.migrate();
  app = await createHttpApp(env.db, CrmModule);
  forms = app.get(FormsService); subs = app.get(FormSubmissionService); leads = app.get(LeadsService); capture = app.get(LeadCaptureService);
}, 60_000);
afterAll(async () => {
  try { await app?.close(); } finally { vi.unstubAllEnvs(); await env?.drop(); }
});
beforeEach(async () => { seed = await seedCompany(env.db, 'Acme'); });

describe('formEntries', () => {
  it('lista só entradas de formulário, mais recentes primeiro, sem a resposta, filtrando por formulário e sem lead arquivado', async () => {
    const site = await newForm('Contato do site'), event = await newForm('Evento');
    await submit(site, 1); await submit(event, 2); await submit(site, 3); await submit(site, 4);
    await capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'Manual', email: 'manual@example.test' } }), randomUUID());
    const archived = await contactByEmail('pessoa4@example.test');
    await leads.archive(ctx(), archived.id, archived.version);

    const all = await leads.formEntries(ctx(), { formId: null, limit: 10 });
    expect(all.total).toBe(3);
    expect(all.items.map((entry) => entry.name)).toEqual(['Pessoa 3', 'Pessoa 2', 'Pessoa 1']);
    expect(all.items[0]).toEqual({ id: expect.any(String), leadId: expect.any(String), formId: site.id, formName: 'Contato do site', receivedAt: expect.any(Date),
      name: 'Pessoa 3', phone: expect.any(String), email: 'pessoa3@example.test' });
    expect(Object.keys(all.items[0])).not.toContain('response');

    const onlyEvent = await leads.formEntries(ctx(), { formId: String(event.id), limit: 10 });
    expect(onlyEvent.items.map((entry) => entry.name)).toEqual(['Pessoa 2']);
  });

  it('não mostra entradas de outra empresa', async () => {
    const other = await seedCompany(env.db, 'Outra');
    const theirs = await newForm('Deles', { userId: other.ownerId, companyId: other.companyId });
    await submit(theirs, 5);
    expect((await leads.formEntries(ctx(), { formId: null, limit: 10 })).total).toBe(0);
    expect((await leads.formEntries(ctx(), { formId: String(theirs.id), limit: 10 })).total).toBe(0);
  });
});

describe('formEntryResponse', () => {
  it('devolve a resposta gravada na entrada, com rótulos e valores de opção', async () => {
    const form = await newForm('Orçamento');
    await submit(form, 6, { [ids.plan]: ids.yearly, [ids.topics]: [ids.seo, ids.ads], [ids.notes]: 'Quero começar em março' });
    const [entry] = (await leads.formEntries(ctx(), { formId: String(form.id), limit: 10 })).items;
    const full = await leads.formEntryResponse(ctx(), entry.id);
    expect(full).toMatchObject({ id: entry.id, formName: 'Orçamento', name: 'Pessoa 6' });
    expect(full.answers).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'Plano', value: { optionId: ids.yearly, label: 'Anual' } }),
      expect.objectContaining({ label: 'Interesses', value: [{ optionId: ids.seo, label: 'SEO' }, { optionId: ids.ads, label: 'Anúncios' }] }),
      expect.objectContaining({ label: 'Mensagem', value: 'Quero começar em março' }),
    ]));
  });

  it('entrada de outra empresa dá "Entrada não encontrada"', async () => {
    const other = await seedCompany(env.db, 'Outra');
    const theirs = await newForm('Deles', { userId: other.ownerId, companyId: other.companyId });
    await submit(theirs, 7);
    const [entry] = (await leads.formEntries({ userId: other.ownerId, companyId: other.companyId }, { formId: null, limit: 10 })).items;
    await expect(leads.formEntryResponse(ctx(), entry.id)).rejects.toThrow('Entrada não encontrada');
  });
});
```

Notas:
- O formato das respostas enviadas (`answers` por `fieldId`, opção pelo id, múltipla escolha como lista) é o de `backend/tests/form-answers.test.ts:15` e `crm-form-listing.test.ts:20-24`. Se `buildFormResponse` gravar outra forma de valor de opção, ajuste só as expectativas de `value` e registre no relatório.
- `forms.create` devolve o formulário apresentado (com `id` e `slug`), como em `crm-form-listing.test.ts:19`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/crm-form-entries.test.ts`
Expected: FAIL ("leads.formEntries is not a function").

- [ ] **Step 3: Implementar em `backend/src/crm/leads.service.ts`**

Imports: acrescentar `crmForms` ao import do schema; `isNotNull` ao do `drizzle-orm`; `NotFoundException` ao de `@nestjs/common`; e trocar `import type { z } from 'zod';` por `import { z } from 'zod';`.

Acima da classe:

```ts
/** Identificação da entrada de formulário mostrada ao Nero (D14): lead, formulário, data e contato; nunca a resposta. */
const formEntryColumns = {
  id: crmLeadEntries.id, leadId: crmLeadEntries.contactId, formId: crmLeadEntries.formId, formName: crmForms.name,
  receivedAt: crmLeadEntries.receivedAt, name: crmContacts.name, phone: crmContacts.phone, email: crmContacts.email,
};
/** Respostas como gravadas na submissão (`form-answers.ts`, `SnapshotAnswer`). */
const storedAnswers = z.object({ answers: z.array(z.object({ fieldId: z.string(), label: z.string(), kind: z.string(), value: z.unknown() })) });
```

No fim da classe:

```ts
  /** Entradas recentes de formulário (Nero): da empresa, de lead não arquivado, sem a resposta. */
  async formEntries(ctx: CrmContext, input: { formId: string | null; limit: number }) {
    const a = await this.policy.access(ctx), db = this.database.db;
    const contactJoin = and(eq(crmContacts.companyId, crmLeadEntries.companyId), eq(crmContacts.id, crmLeadEntries.contactId));
    const formJoin = and(eq(crmForms.companyId, crmLeadEntries.companyId), eq(crmForms.id, crmLeadEntries.formId));
    const filter = and(this.policy.entryScope(a), isNotNull(crmLeadEntries.formId), isNull(crmContacts.archivedAt),
      input.formId ? eq(crmLeadEntries.formId, input.formId) : undefined);
    const [items, [total]] = await Promise.all([
      db.select(formEntryColumns).from(crmLeadEntries).innerJoin(crmContacts, contactJoin).innerJoin(crmForms, formJoin)
        .where(filter).orderBy(desc(crmLeadEntries.receivedAt), desc(crmLeadEntries.id)).limit(input.limit),
      db.select({ value: count() }).from(crmLeadEntries).innerJoin(crmContacts, contactJoin).where(filter),
    ]);
    return { items, total: total.value };
  }
  /** Resposta completa de uma entrada, a gravada na submissão (RN-12), nunca recalculada. */
  async formEntryResponse(ctx: CrmContext, entryId: string) {
    const a = await this.policy.access(ctx);
    const [row] = await this.database.db.select({ ...formEntryColumns, response: crmLeadEntries.formResponse }).from(crmLeadEntries)
      .innerJoin(crmContacts, and(eq(crmContacts.companyId, crmLeadEntries.companyId), eq(crmContacts.id, crmLeadEntries.contactId)))
      .innerJoin(crmForms, and(eq(crmForms.companyId, crmLeadEntries.companyId), eq(crmForms.id, crmLeadEntries.formId)))
      .where(and(this.policy.entryScope(a), eq(crmLeadEntries.id, entryId), isNull(crmContacts.archivedAt))).limit(1);
    if (!row) throw new NotFoundException('Entrada não encontrada');
    const { response, ...entry } = row;
    const parsed = storedAnswers.safeParse(response);
    return { ...entry, answers: parsed.success ? parsed.data.answers : [] };
  }
```

O `innerJoin` com `crm_forms` já exclui entradas sem formulário. Formulários excluídos continuam aparecendo pelo nome (a entrada existe e é do lead).

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/crm-form-entries.test.ts` — Expected: PASS (4 testes).
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** entradas de formulário listadas e detalhadas com escopo da empresa, sem lead arquivado, e sem resposta na lista.

### Task 8: `customerCandidates` (regra única de clientes parecidos) e exports do `CrmModule`

**Files:**
- Modify: `backend/src/crm/proposal-read.service.ts:73-74` (extração) e imports
- Modify: `backend/src/crm/crm.module.ts:29` (exports)
- Test: `backend/tests/crm-form-entries.test.ts` (acrescentar)

- [ ] **Step 1: Escrever o teste** (import no topo; `describe` no fim)

```ts
import { ProposalReadService } from '../src/crm/proposal-read.service.js';
import { ProposalDocumentService } from '../src/crm/proposal-document.service.js';
```

```ts
describe('customerCandidates (D7)', () => {
  it('mesmo nome, CPF/CNPJ, e-mail ou telefone, só da empresa; o prefill usa a mesma regra', async () => {
    const reads = app.get(ProposalReadService);
    const lead = await capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'Diego Ramos', email: 'diego@example.test', phone: '11955550000' } }), randomUUID());
    const [byName] = await env.db.insert(s.customers).values({ companyId: seed.companyId, name: 'Diego Ramos' }).returning();
    const [byEmail] = await env.db.insert(s.customers).values({ companyId: seed.companyId, name: 'D. Ramos ME', email: 'diego@example.test' }).returning();
    await env.db.insert(s.customers).values({ companyId: seed.companyId, name: 'Outro Cliente', email: 'outro@example.test' });
    const other = await seedCompany(env.db, 'Outra');
    await env.db.insert(s.customers).values({ companyId: other.companyId, name: 'Diego Ramos' });
    const [contact] = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, lead.leadId));
    const found = await reads.customerCandidates({ companyId: seed.companyId }, contact);
    expect(found.map((row) => row.id).sort()).toEqual([byName.id, byEmail.id].sort());
    const prefill = await reads.prefill(ctx(), { opportunityId: lead.opportunityId });
    if (!('customerCandidates' in prefill)) throw new Error('O prefill por negociação deveria trazer candidatos');
    expect(prefill.customerCandidates.map((row) => row.id).sort()).toEqual([byName.id, byEmail.id].sort());
  });

  it('o CrmModule exporta os serviços de leitura de proposta e de formulário', () => {
    expect(app.get(ProposalReadService)).toBeInstanceOf(ProposalReadService);
    expect(app.get(ProposalDocumentService)).toBeInstanceOf(ProposalDocumentService);
    expect(app.get(FormsService)).toBeInstanceOf(FormsService);
  });
});
```

O segundo teste passa mesmo antes (o contexto de teste resolve providers sem `strict`); quem comprova o export é o `AssistantModule` na Task 9 (o Nest recusa injetar provider não exportado entre módulos).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/crm-form-entries.test.ts -t "customerCandidates"`
Expected: FAIL ("reads.customerCandidates is not a function").

- [ ] **Step 3: Implementar**

Em `backend/src/crm/proposal-read.service.ts`, acrescentar `asc` ao import do `drizzle-orm`, `import type { CrmDb } from './crm-normalization.js';` e o método:

```ts
  /**
   * Clientes parecidos com um lead sem cliente (D7): mesmo nome, CPF/CNPJ, e-mail ou telefone, na empresa; até 20.
   * Regra única do formulário do site (`prefill`) e do Nero (`criar_proposta`). Ordem estável para o `confirmationKey`.
   */
  customerCandidates(a: { companyId: string }, contact: { name: string; taxId: string | null; email: string | null; phone: string | null }, db: CrmDb = this.database.db) {
    return db.select({ id: customers.id, name: customers.name, kind: customers.kind, taxId: customers.taxId, status: customers.status }).from(customers)
      .where(and(eq(customers.companyId, a.companyId), or(eq(customers.name, contact.name),
        ...(contact.taxId ? [eq(customers.taxId, contact.taxId)] : []), ...(contact.email ? [eq(customers.email, contact.email)] : []),
        ...(contact.phone ? [eq(customers.phone, contact.phone)] : []))))
      .orderBy(asc(customers.name), asc(customers.id)).limit(20);
  }
```

Em `prefill`, trocar as linhas 73-74 por:

```ts
    const candidates = !customer ? await this.customerCandidates(a, contact) : [];
```

A única diferença para o site é a ordem estável (antes, sem `ORDER BY`); o conjunto é o mesmo.

Em `backend/src/crm/crm.module.ts`, linha 29:

```ts
  exports: [CrmPolicyService, LeadCaptureService, LeadsService, OpportunitiesService, MeetingsService, MeetingReminderService, ProposalsService, ProposalReadService, ProposalDocumentService, FormsService],
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/crm-form-entries.test.ts` — Expected: PASS (6 testes).
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit). Fim da Etapa 3.

**Critério de conclusão:** a regra de candidatos tem um único lugar, usado pelo site e pronto para o Nero; o `CrmModule` exporta os serviços que o Nero vai usar.

---

## Etapa 4 — Fiação e leituras

### Task 9: Serviços de proposta e formulário no registro, no módulo e nas fixtures

**Files:**
- Modify: `backend/src/assistant/tools/index.ts` (imports e `ReadServices`)
- Modify: `backend/src/assistant/assistant.module.ts` (fábrica do `ToolRegistry`)
- Modify: `backend/tests/nero-crm-fixture.ts` (serviços, `nero({ delivery })` e helpers de proposta e formulário)
- Modify: `backend/tests/nero-sales-fixture.ts` (serviços)
- Modify: `backend/tests/nero-company-isolation.test.ts` (serviços)
- Create: `backend/tests/nero-proposal-tools.test.ts`

- [ ] **Step 1: Escrever o teste de fumaça**

```ts
// backend/tests/nero-proposal-tools.test.ts
// Ferramentas do Nero para propostas e formulários: leituras, operações, prompt e catálogo (Spec Nero propostas, seções 5, 11, 12 e 15).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { setupNeroCrm, type CrmFixture } from './nero-crm-fixture.js';

let f: CrmFixture;
let nero: ReturnType<CrmFixture['nero']>;
beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'nero-proposal-tools-isolated-secret-32c');
  vi.stubEnv('WEB_ORIGIN', 'https://app.example.test');
  f = await setupNeroCrm('nero_proposal_tools');
  nero = f.nero();
}, 60_000);
afterAll(async () => { await f?.close(); vi.unstubAllEnvs(); });
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe('fiação', () => {
  it('o registro monta com os serviços de proposta e formulário e os helpers da fixture funcionam', async () => {
    expect(nero.registry.readTools(await f.neroContext()).map((tool) => tool.name)).toContain('buscar_leads');
    const lead = await f.lead('Fábio Fumaça', { email: 'fabio@example.test', serviceId: f.service.id });
    const proposalId = await f.acceptedProposal(lead.opportunityId);
    const [row] = await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
    expect(row.status).toBe('ACCEPTED');
    const form = await f.form('Fumaça');
    await f.submitForm(form.slug, 1);
    const [entry] = await f.db.select().from(s.crmLeadEntries).where(and(eq(s.crmLeadEntries.formId, form.id)));
    expect(entry.captureKind).toBe('FORM');
  });
});
```

`and`, `eq`, `s` e `UUID` ficam importados desde já: as Tasks 10 a 15 acrescentam testes que os usam.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts`
Expected: FAIL ("f.acceptedProposal is not a function").

- [ ] **Step 3: `ReadServices` e módulo**

Em `backend/src/assistant/tools/index.ts`, acrescentar os imports

```ts
import type { FormsService } from '../../crm/forms.service.js';
import type { ProposalDocumentService } from '../../crm/proposal-document.service.js';
import type { ProposalReadService } from '../../crm/proposal-read.service.js';
import type { ProposalsService } from '../../crm/proposals.service.js';
```

e, no tipo `ReadServices` (como ficou no Plan A), acrescentar ao fim:

```ts
  proposals: ProposalsService; proposalReads: ProposalReadService; proposalDocuments: ProposalDocumentService; forms: FormsService;
```

Em `backend/src/assistant/assistant.module.ts`, acrescentar os imports

```ts
import { FormsService } from '../crm/forms.service.js';
import { ProposalDocumentService } from '../crm/proposal-document.service.js';
import { ProposalReadService } from '../crm/proposal-read.service.js';
import { ProposalsService } from '../crm/proposals.service.js';
```

e, no provider do `ToolRegistry` (escrito pelo Plan A, Task 6), acrescentar os quatro parâmetros ao fim de `useFactory`, as quatro chaves na chamada `createToolRegistry` e os quatro tokens ao fim de `inject`:

```ts
      useFactory: (database: DatabaseService, customers: CustomersService, services: ServicesService, sales: SalesService, payments: SalesPaymentsService, finance: FinanceReadService, reports: ReportsReadService, financeDates: FinanceDatesService, pdfs: ReportsPdfService, delivery: NeroDocumentDelivery, media: ReceivedMediaService,
        leads: LeadsService, opportunities: OpportunitiesService, meetings: MeetingsService, leadCapture: LeadCaptureService, reminders: MeetingReminderService,
        proposals: ProposalsService, proposalReads: ProposalReadService, proposalDocuments: ProposalDocumentService, forms: FormsService) =>
        createToolRegistry(database, { customers, services, sales, payments, finance, reports, financeDates, pdfs, delivery, media, leads, opportunities, meetings, leadCapture, reminders, proposals, proposalReads, proposalDocuments, forms }),
      inject: [DatabaseService, CustomersService, ServicesService, SalesService, SalesPaymentsService, FinanceReadService, ReportsReadService, FinanceDatesService, ReportsPdfService, NeroDocumentDelivery, ReceivedMediaService,
        LeadsService, OpportunitiesService, MeetingsService, LeadCaptureService, MeetingReminderService, ProposalsService, ProposalReadService, ProposalDocumentService, FormsService],
```

`CrmModule` exporta os quatro serviços desde a Task 8 e não importa o `AssistantModule` (sem ciclo).

- [ ] **Step 4: Fixtures**

4a. `backend/tests/nero-sales-fixture.ts` e `backend/tests/nero-company-isolation.test.ts`: importar os quatro serviços (`../src/crm/...`) e acrescentar na chamada `createToolRegistry`, depois de `reminders: ...`:

```ts
      proposals: app.get(ProposalsService), proposalReads: app.get(ProposalReadService), proposalDocuments: app.get(ProposalDocumentService), forms: app.get(FormsService),
```

(`nero-sales-fixture.ts` já importa `ProposalsService`, linha 16; não duplique.)

4b. `backend/tests/nero-crm-fixture.ts`:

Imports novos:

```ts
import { asc, eq, ne, and } from 'drizzle-orm';
import { FormsService } from '../src/crm/forms.service.js';
import { FormSubmissionService } from '../src/crm/form-submission.service.js';
import { ProposalDocumentService } from '../src/crm/proposal-document.service.js';
import { ProposalReadService } from '../src/crm/proposal-read.service.js';
import { ProposalsService } from '../src/crm/proposals.service.js';
import { createFormSchema } from '../src/crm/form.schemas.js';
import { createProposalSchema } from '../src/crm/proposal.schemas.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';
```

(Se o arquivo já importa algo de `drizzle-orm`, junte na mesma linha.)

Dentro de `setupNeroCrm`, depois de `const leadCapture = ..., meetings = ...;`:

```ts
  const proposals = app.get(ProposalsService), forms = app.get(FormsService), submissions = app.get(FormSubmissionService);
  const FORM_FIELDS = [{ id: 'name', system: true, label: 'Nome' }, { id: 'phone', system: true, label: 'Telefone' }, { id: 'email', system: true, label: 'E-mail' }];
```

Helpers novos (antes de `function nero()`):

```ts
  const owner = (companyId = seed.companyId) => ({ userId: seed.ownerId, companyId });
  async function proposalVersion(id: string) {
    const [row] = await db.select({ version: s.crmProposals.version }).from(s.crmProposals).where(eq(s.crmProposals.id, id));
    return row.version;
  }
  /** Proposta emitida (SENT) pelo domínio, para a negociação. Itens padrão: 1 × serviço da fixture pelo preço do catálogo. */
  async function proposal(opportunityId: string, options: { companyId?: string; items?: Record<string, unknown>[] } = {}) {
    const created = await proposals.create(owner(options.companyId), createProposalSchema.parse({ opportunityId,
      items: options.items ?? [{ serviceId: service.id, quantity: '1.0000', unitPrice: '1000.00' }] }), randomUUID());
    return String(created.proposalId);
  }
  async function acceptedProposal(opportunityId: string, options: { companyId?: string; items?: Record<string, unknown>[] } = {}) {
    const id = await proposal(opportunityId, options);
    await proposals.transition(owner(options.companyId), id, 'accept', { expectedVersion: await proposalVersion(id) }, randomUUID());
    return id;
  }
  /** Rascunho de pedido convertido pelo domínio (caminho do site). */
  async function convertedProposal(opportunityId: string) {
    const id = await acceptedProposal(opportunityId);
    const actor = await resolveActor(db, seed.ownerId, seed.companyId);
    if (!actor) throw new Error('Titular sem acesso à empresa de teste');
    const converted = await proposals.convert(owner(), id, { expectedVersion: await proposalVersion(id) }, randomUUID(), actor);
    return { proposalId: id, saleId: String(converted.saleId), orderCode: String(converted.orderCode) };
  }
  /** Configura outra etapa do mesmo funil como etapa de proposta enviada; devolve a etapa. */
  async function configureSentStage(opportunityId: string) {
    const [deal] = await db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, opportunityId));
    const [stage] = await db.select().from(s.crmPipelineStages)
      .where(and(eq(s.crmPipelineStages.pipelineId, deal.pipelineId), ne(s.crmPipelineStages.id, deal.stageId))).orderBy(asc(s.crmPipelineStages.position)).limit(1);
    await db.insert(s.crmSettings).values({ companyId: deal.companyId, proposalSentStageId: stage.id })
      .onConflictDoUpdate({ target: s.crmSettings.companyId, set: { proposalSentStageId: stage.id } });
    return stage;
  }
  async function clearSentStage(companyId = seed.companyId) {
    await db.update(s.crmSettings).set({ proposalSentStageId: null }).where(eq(s.crmSettings.companyId, companyId));
  }
  /** Formulário real (campos fixos, mais `extraFields`). `status: 'INACTIVE'` desativa direto no banco. */
  async function form(name: string, options: { companyId?: string; status?: 'ACTIVE' | 'INACTIVE'; extraFields?: Record<string, unknown>[] } = {}) {
    const created = await forms.create(owner(options.companyId), createFormSchema.parse({ name, fields: [...FORM_FIELDS, ...(options.extraFields ?? [])] }), randomUUID());
    if (options.status === 'INACTIVE') await db.update(s.crmForms).set({ status: 'INACTIVE' }).where(eq(s.crmForms.id, String(created.id)));
    return { id: String(created.id), slug: String(created.slug) };
  }
  /** Envio público do formulário (cria lead e entrada FORM). `n` diferencia nome, telefone e e-mail. */
  async function submitForm(slug: string, n: number, extra: Record<string, unknown> = {}) {
    const definition = await submissions.view(slug);
    return submissions.submit(slug, { formVersion: definition.version, consent: true, consentVersion: definition.consentVersion,
      answers: { name: `Pessoa ${n}`, phone: `119${String(70000000 + n)}`, email: `pessoa${n}@example.test`, ...extra } }, randomUUID(), `192.0.2.${n % 250}`);
  }
```

`nero()` passa a aceitar a entrega de documentos (para o teste do PDF) e registra os serviços novos:

```ts
  function nero(options: { delivery?: NeroDocumentDelivery } = {}) {
    const databaseService = app.get(DatabaseService);
    const registry = createToolRegistry(databaseService, {
      // ... chaves atuais, com `delivery: options.delivery ?? new NeroDocumentDelivery(databaseService, new OfflineMeta(), new WahaPdfStagingService(databaseService)),`
      proposals, proposalReads: app.get(ProposalReadService), proposalDocuments: app.get(ProposalDocumentService), forms,
    });
    // ... resto igual
  }
```

E o `return` de `setupNeroCrm` passa a incluir `proposal, acceptedProposal, convertedProposal, proposalVersion, configureSentStage, clearSentStage, form, submitForm`.

- [ ] **Step 5: Rodar**

Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.
Run (em `backend/`): `npx vitest run tests/nero-proposal-tools.test.ts tests/nero-crm-tools.test.ts tests/nero-sales-conversation.test.ts tests/nero-company-isolation.test.ts`
Expected: PASS. Se `FormSubmissionService.submit` falhar no contexto sem HTTP (`createContext`) por depender de algo do Fastify, troque `createContext` por `createHttpApp` na fixture (como `crm-form-listing.test.ts:28`) e registre no relatório.

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** o registro recebe os quatro serviços no app real e nas três montagens de teste; as fixtures criam proposta, proposta aceita, rascunho convertido, etapa configurada, formulário e envio.

### Task 10: Leituras `buscar_propostas`, `consultar_proposta` e `enviar_proposta_pdf`

**Files:**
- Create: `backend/src/assistant/tools/proposal-read-tools.ts`
- Modify: `backend/src/assistant/tools/document-tools.ts:43-62` (extrair `deliverPdf`, usado pelos dois PDFs)
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-proposal-tools.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes** (imports no topo; `describe` no fim)

```ts
import { NeroDocumentDelivery, type UploadedDocument } from '../src/assistant/documents/document-delivery.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
```

```ts
class RecordingDelivery extends NeroDocumentDelivery {
  readonly files: { bytes: Buffer; fileName: string }[] = [];
  constructor() { super(undefined as never, undefined as never, undefined as never); }
  override async upload(_ctx: ExecutionContext, file: { bytes: Buffer; fileName: string }): Promise<UploadedDocument> {
    this.files.push(file);
    return { mediaId: 'media-de-teste' };
  }
}
const DAY = /^\d{2}\/\d{2}\/\d{4}$/;
/** `money` usa espaço não separável depois de "R$" (Intl pt-BR); os testes comparam com espaço comum. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value).replace(/\u00a0/g, ' '));

describe('leituras de proposta', () => {
  it('buscar_propostas: por nome e situação, só da empresa da conversa, com memória', async () => {
    const diego = await f.lead('Diego Ramos', { email: 'diego@example.test', serviceId: f.service.id });
    const sentId = await f.proposal(diego.opportunityId);
    const acceptedId = await f.acceptedProposal(diego.opportunityId);
    const other = await f.secondCompany('Filial Propostas');
    const [otherService] = await f.db.insert(s.services).values({ companyId: other, name: 'Consultoria', suggestedUnitPrice: '1000.00' }).returning();
    const elsewhere = await f.lead('Diego Ramos', { email: 'diego@filial.test', companyId: other, serviceId: otherService.id });
    await f.proposal(elsewhere.opportunityId, { companyId: other, items: [{ serviceId: otherService.id, quantity: '1.0000', unitPrice: '1000.00' }] });
    const ctx = await f.neroContext({ companyCount: 2 });

    const all = await nero.read(ctx, 'buscar_propostas')({ busca: 'Diego', situacao: 'TODAS' });
    expect((all.output.propostas as { id: string }[]).map((item) => item.id).sort()).toEqual([sentId, acceptedId].sort());
    expect(all.memory).toBe('Busca de propostas por "Diego": 2 encontradas.');
    const accepted = await nero.read(ctx, 'buscar_propostas')({ busca: 'Diego', situacao: 'ACEITA' });
    expect(plain(accepted.output)).toEqual({ total: 1, propostas: [{ id: acceptedId, codigo: expect.stringMatching(/^P-\d{6}$/), destinatario: 'Diego Ramos', lead: 'Diego Ramos',
      situacao: 'aceita', total: 'R$ 1.000,00', criada_em: expect.stringMatching(DAY), tem_pedido: false }] });
    const none = await nero.read(ctx, 'buscar_propostas')({ busca: null, situacao: 'CONVERTIDA' });
    expect(none.memory).toBe('Lista de propostas: 0.');
  });

  it('consultar_proposta: itens, descontos, datas e pedido', async () => {
    const lia = await f.lead('Lia Consulta', { email: 'lia@example.test', serviceId: f.service.id });
    const id = await f.proposal(lia.opportunityId, { items: [
      { serviceId: f.service.id, quantity: '2.0000', unitPrice: '1000.00', discountType: 'PERCENT', discountInput: '10.00', description: 'Diagnóstico' },
      { serviceId: f.service.id, quantity: '1.5000', unitPrice: '100.00', discountType: 'AMOUNT', discountInput: '50.00' },
    ] });
    const ctx = await f.neroContext();
    const result = await nero.read(ctx, 'consultar_proposta')({ proposta_id: id });
    expect(plain(result.output)).toMatchObject({ id, situacao: 'enviada', destinatario: 'Lia Consulta', negociacao: { id: lia.opportunityId, titulo: 'Consultoria' },
      itens: [
        { servico: 'Consultoria', descricao: 'Diagnóstico', quantidade: '2', unitario: 'R$ 1.000,00', desconto: '10% (R$ 200,00)', total: 'R$ 1.800,00' },
        { servico: 'Consultoria', quantidade: '1,5', unitario: 'R$ 100,00', desconto: 'R$ 50,00', total: 'R$ 100,00' },
      ],
      bruto: 'R$ 2.150,00', descontos: 'R$ 250,00', total: 'R$ 1.900,00', enviada_em: expect.stringMatching(DAY), aceita_em: null, recusada_em: null, motivo_recusa: null, pedido: null });
    expect(result.memory).toMatch(/^Proposta P-\d{6} consultada \(enviada\)\.$/);
  });

  it('consultar_proposta mostra o pedido do rascunho convertido; proposta de outra empresa não é encontrada', async () => {
    const caio = await f.lead('Caio Pedido', { email: 'caio@example.test', serviceId: f.service.id });
    const converted = await f.convertedProposal(caio.opportunityId);
    const ctx = await f.neroContext();
    const result = await nero.read(ctx, 'consultar_proposta')({ proposta_id: converted.proposalId });
    expect(result.output.pedido).toEqual({ numero: converted.orderCode, situacao: 'rascunho' });
    const other = await f.secondCompany('Filial Consulta');
    await expect(nero.read(await f.neroContext({ companyId: other }), 'consultar_proposta')({ proposta_id: converted.proposalId })).rejects.toThrow('Proposta não encontrada');
  });

  it('enviar_proposta_pdf entrega o PDF ao usuário da conversa; falha de envio vira motivo fixo; outra empresa não é encontrada', async () => {
    const rui = await f.lead('Rui Documento', { email: 'rui@example.test', serviceId: f.service.id });
    const id = await f.proposal(rui.opportunityId);
    const delivery = new RecordingDelivery();
    const ctx = await f.neroContext();
    const sent = await f.nero({ delivery }).read(ctx, 'enviar_proposta_pdf')({ proposta_id: id });
    const code = String((sent.output as { proposta: string }).proposta);
    expect(sent.output).toEqual({ ok: true, proposta: expect.stringMatching(/^P-\d{6}$/), envio: 'o arquivo segue junto com a sua resposta' });
    expect(sent.memory).toBe(`PDF da proposta ${code} enviado.`);
    expect(sent.documents).toEqual([{ mediaId: 'media-de-teste', fileName: `${code}.pdf`, title: `Proposta ${code} — Rui Documento` }]);
    expect(delivery.files[0].bytes.subarray(0, 4).toString()).toBe('%PDF');
    const failed = await nero.read(ctx, 'enviar_proposta_pdf')({ proposta_id: id }); // fixture padrão: upload indisponível
    expect(failed.output).toEqual({ ok: false, proposta: code, motivo: 'Não consegui gerar o arquivo agora' });
    expect(failed.memory).toBe(`PDF da proposta ${code} não enviado: Não consegui gerar o arquivo agora.`);
    const other = await f.secondCompany('Filial PDF');
    await expect(f.nero({ delivery }).read(await f.neroContext({ companyId: other }), 'enviar_proposta_pdf')({ proposta_id: id })).rejects.toThrow('Proposta não encontrada');
    expect(delivery.files).toHaveLength(1);
  });
});
```

O segundo item da consulta: bruto 1,5 × 100,00 = 150,00, desconto 50,00, total 100,00; total da proposta 1.800,00 + 100,00 = 1.900,00. Os valores vêm do domínio (`proposalAmounts`); se o arredondamento do domínio divergir, o teste segue o domínio e o relatório registra.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts -t "leituras de proposta"`
Expected: FAIL ("Ferramenta buscar_propostas indisponível neste contexto").

- [ ] **Step 3: Extrair `deliverPdf` em `backend/src/assistant/tools/document-tools.ts`**

Acima de `createReportPdfTool`:

```ts
/** Envia um PDF pelo canal da conversa. Recusa por tamanho, capacidade ou falha vira motivo fixo, sem dados do arquivo; os logs são os de sempre. */
export async function deliverPdf(delivery: NeroDocumentDelivery, ctx: ExecutionContext, file: { bytes: Buffer; fileName: string }): Promise<{ uploaded: UploadedDocument } | { refusal: string }> {
  try {
    return { uploaded: await delivery.upload(ctx, file) };
  } catch (error) {
    // (corpo atual do catch, linhas 45-61, trocando cada `return refused(<motivo>)` por `return { refusal: <motivo> }`)
  }
}
```

Importe `import type { ExecutionContext } from '../execution-context.js';`. Em `createReportPdfTool`, troque o bloco `let uploaded ... catch { ... }` por:

```ts
      const sent = await deliverPdf(delivery, ctx, { bytes: pdf.buffer, fileName: pdf.filename });
      if ('refusal' in sent) return refused(sent.refusal);
```

e, no `return`, `documents: [{ ...sent.uploaded, fileName: pdf.filename, title: ... }]`. Comportamento e logs (`nero_document_staging_refused`, `nero_document_upload_failed`) iguais; a regra passa a ter um lugar só para os dois PDFs.

- [ ] **Step 4: Implementar as leituras**

```ts
// backend/src/assistant/tools/proposal-read-tools.ts
import { crmOpportunities } from '@gestaonf/database/schema';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DatabaseService } from '../../database/database.module.js';
import type { ProposalDocumentService } from '../../crm/proposal-document.service.js';
import type { ProposalReadService } from '../../crm/proposal-read.service.js';
import type { ProposalsService } from '../../crm/proposals.service.js';
import { proposalListSchema } from '../../crm/proposal.schemas.js';
import type { NeroDocumentDelivery } from '../documents/document-delivery.js';
import { brDate, money } from '../nero-format.js';
import { deliverPdf } from './document-tools.js';
import { localParts } from './local-time.js';
import { optionalSearch, parseToolArgs, truncate } from './read-support.js';
import type { ReadTool } from './types.js';

/** Situação da proposta como aparece no site. */
export const PROPOSAL_STATUS_LABEL: Record<string, string> = { DRAFT: 'rascunho', SENT: 'enviada', ACCEPTED: 'aceita', DECLINED: 'recusada', CONVERTED: 'convertida' };
/** Situação do pedido vinculado à proposta (só rascunho ou confirmado: o cancelado não é vínculo ativo). */
export const LINKED_SALE_LABEL: Record<string, string> = { DRAFT: 'rascunho', CONFIRMED: 'confirmado' };
const STATUS_FILTER = { TODAS: 'ALL', RASCUNHO: 'DRAFT', ENVIADA: 'SENT', ACEITA: 'ACCEPTED', RECUSADA: 'DECLINED', CONVERTIDA: 'CONVERTED' } as const;

/** Quantidade sem zeros à direita, no formato brasileiro ("2", "1,5"). */
export const quantityText = (quantity: string) => Number(quantity).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
/** Desconto do item: "10% (R$ 200,00)", "R$ 50,00" ou null. Regra única da consulta e do resumo. */
export function discountText(item: { discountType: string; discountInput: string; discountAmount: string }) {
  if (Number(item.discountAmount) === 0) return null;
  return item.discountType === 'PERCENT' ? `${Number(item.discountInput).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% (${money(item.discountAmount)})` : money(item.discountAmount);
}
/** Data no fuso da empresa, em dd/mm/aaaa. */
export const localDay = (at: Date | string | null, timezone: string) => (at ? brDate(localParts(new Date(at), timezone).date) : null);
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const searchArgs = z.object({ busca: optionalSearch(200), situacao: z.enum(['TODAS', 'RASCUNHO', 'ENVIADA', 'ACEITA', 'RECUSADA', 'CONVERTIDA']) }).strict();
const proposalArgs = z.object({ proposta_id: z.uuid() }).strict();
const proposalIdParameters = {
  type: 'object',
  properties: { proposta_id: { type: 'string', description: 'id da proposta vindo de buscar_propostas.' } },
  required: ['proposta_id'], additionalProperties: false,
};

export function createProposalSearchTool(reads: ProposalReadService): ReadTool {
  return {
    kind: 'READ', name: 'buscar_propostas', permission: 'proposals.access',
    description: 'Busca propostas comerciais da empresa atual por código (P-000123), nome do destinatário ou do lead, com a situação e o total. Use antes de consultar, enviar o PDF, registrar aceite ou recusa ou gerar o pedido. Se houver mais de uma, pergunte qual, mostrando código, destinatário, situação e total.',
    parameters: {
      type: 'object',
      properties: {
        busca: { type: ['string', 'null'], description: 'Código, destinatário ou lead citado pelo usuário; null lista as mais recentes.' },
        situacao: { type: 'string', enum: Object.keys(STATUS_FILTER), description: 'TODAS, salvo se o usuário pedir uma situação.' },
      },
      required: ['busca', 'situacao'], additionalProperties: false,
    },
    async run(ctx, raw) {
      const args = parseToolArgs(searchArgs, raw);
      const result = await reads.list({ companyId: ctx.companyId, userId: ctx.userId },
        proposalListSchema.parse({ search: args.busca ?? undefined, status: STATUS_FILTER[args.situacao], limit: 10, offset: 0 }));
      const propostas = result.items.map((p) => ({
        id: p.id, codigo: p.proposalCode, destinatario: p.recipientName, lead: p.contactName, situacao: PROPOSAL_STATUS_LABEL[p.status] ?? p.status,
        total: money(p.totalAmount), criada_em: localDay(p.createdAt, ctx.timezone), tem_pedido: p.hasActiveSale,
      }));
      return {
        output: { total: result.total, propostas },
        memory: args.busca ? `Busca de propostas por "${args.busca}": ${plural(result.total, 'encontrada', 'encontradas')}.` : `Lista de propostas: ${result.total}.`,
      };
    },
  };
}

export function createProposalDetailTool(db: DatabaseService['db'], proposals: ProposalsService): ReadTool {
  return {
    kind: 'READ', name: 'consultar_proposta', permission: 'proposals.access',
    description: 'Mostra uma proposta: itens, descontos, totais, datas, motivo da recusa e o pedido gerado, se houver.',
    parameters: proposalIdParameters,
    async run(ctx, raw) {
      const args = parseToolArgs(proposalArgs, raw);
      const p = await proposals.get({ companyId: ctx.companyId, userId: ctx.userId }, args.proposta_id);
      const [deal] = await db.select({ id: crmOpportunities.id, titulo: crmOpportunities.title }).from(crmOpportunities)
        .where(and(eq(crmOpportunities.companyId, ctx.companyId), eq(crmOpportunities.id, p.opportunityId))).limit(1);
      const situacao = PROPOSAL_STATUS_LABEL[p.status] ?? p.status;
      return {
        output: {
          id: p.id, codigo: p.proposalCode, situacao, destinatario: p.recipientName, negociacao: deal ?? null,
          itens: p.items.map((i) => ({
            servico: i.serviceNameSnapshot, descricao: i.descriptionSnapshot ? truncate(i.descriptionSnapshot, 500) : null, quantidade: quantityText(i.quantity),
            unitario: money(i.unitPrice), desconto: discountText(i), total: money(i.totalAmount),
          })),
          bruto: money(p.subtotalAmount), descontos: money(p.discountAmount), total: money(p.totalAmount),
          enviada_em: localDay(p.sentAt, ctx.timezone), aceita_em: localDay(p.acceptedAt, ctx.timezone), recusada_em: localDay(p.declinedAt, ctx.timezone),
          motivo_recusa: p.declineReason, pedido: p.sale ? { numero: p.sale.orderCode, situacao: LINKED_SALE_LABEL[p.sale.status] ?? p.sale.status } : null,
        },
        memory: `Proposta ${p.proposalCode} consultada (${situacao}).`,
      };
    },
  };
}

/** PDF da proposta só para o usuário da conversa (D4), no padrão de `enviar_relatorio_pdf`. */
export function createProposalPdfTool(proposals: ProposalsService, documents: ProposalDocumentService, delivery: NeroDocumentDelivery): ReadTool {
  return {
    kind: 'READ', name: 'enviar_proposta_pdf', permission: 'proposals.access', sendsDocument: true,
    description: 'Gera o PDF de uma proposta e o envia ao próprio usuário, junto com a resposta, para ele encaminhar ao cliente. Nunca envia ao cliente. Proposta em rascunho sai com a marca RASCUNHO.',
    parameters: proposalIdParameters,
    async run(ctx, raw) {
      const args = parseToolArgs(proposalArgs, raw);
      const crm = { companyId: ctx.companyId, userId: ctx.userId };
      const p = await proposals.get(crm, args.proposta_id);
      const pdf = await documents.pdf(crm, p.id);
      const sent = await deliverPdf(delivery, ctx, { bytes: pdf.bytes, fileName: pdf.filename });
      if ('refusal' in sent) {
        return { output: { ok: false, proposta: p.proposalCode, motivo: sent.refusal }, memory: `PDF da proposta ${p.proposalCode} não enviado: ${sent.refusal}.` };
      }
      return {
        output: { ok: true, proposta: p.proposalCode, envio: 'o arquivo segue junto com a sua resposta' },
        memory: `PDF da proposta ${p.proposalCode} enviado.`,
        documents: [{ ...sent.uploaded, fileName: pdf.filename, title: `Proposta ${p.proposalCode} — ${p.recipientName}` }],
      };
    },
  };
}
```

Notas:
- `proposals.get` aplica o escopo da empresa (`row`, `proposals.service.ts:46-53`): id de outra empresa dá "Proposta não encontrada" antes de qualquer PDF.
- Se o tipo de `items` de `reads.list` não expuser `contactName`, `hasActiveSale` ou `createdAt` com esses nomes, siga os nomes de `proposal-read.service.ts:39-45` (`page`).
- `localDay` aceita `string` porque datas vindas de subconsultas agregadas podem chegar como texto (usado na Task 11).

Em `backend/src/assistant/tools/index.ts`, importar `createProposalDetailTool`, `createProposalPdfTool` e `createProposalSearchTool` de `./proposal-read-tools.js` e registrar depois das leituras do Plan A (antes de `switchCompanyTool`):

```ts
    .registerRead(createProposalSearchTool(readers.proposalReads))
    .registerRead(createProposalDetailTool(database.db, readers.proposals))
    .registerRead(createProposalPdfTool(readers.proposals, readers.proposalDocuments, readers.delivery))
```

- [ ] **Step 5: Rodar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts tests/nero-company-isolation.test.ts`
Expected: PASS (o teste de isolamento cobre `enviar_relatorio_pdf` com o `deliverPdf` extraído).
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** as três leituras devolvem os formatos da Spec (5.1), com escopo da empresa; o PDF vai só ao usuário; o tratamento de falha de envio tem um único lugar.

### Task 11: Leituras `listar_formularios` e `entradas_formulario`

**Files:**
- Create: `backend/src/assistant/tools/form-tools.ts`
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-proposal-tools.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes** (imports no topo; `describe` no fim)

```ts
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
```

```ts
describe('formulários', () => {
  const opt = { plan: randomUUID(), monthly: randomUUID(), yearly: randomUUID(), topics: randomUUID(), seo: randomUUID(), ads: randomUUID(), notes: randomUUID() };
  const extraFields = [
    { id: opt.plan, kind: 'SELECT', label: 'Plano', required: false, options: [{ id: opt.monthly, label: 'Mensal' }, { id: opt.yearly, label: 'Anual' }] },
    { id: opt.topics, kind: 'MULTI_SELECT', label: 'Interesses', required: false, options: [{ id: opt.seo, label: 'SEO' }, { id: opt.ads, label: 'Anúncios' }] },
    { id: opt.notes, kind: 'LONG_TEXT', label: 'Mensagem', required: false },
  ];

  it('listar_formularios: link só dos ativos, a partir de WEB_ORIGIN, com contagem; outra empresa não aparece', async () => {
    const active = await f.form('Captação Ativo');
    await f.form('Captação Pausado', { status: 'INACTIVE' });
    await f.submitForm(active.slug, 11);
    const other = await f.secondCompany('Filial Formulários');
    await f.form('Captação da Filial', { companyId: other });
    const ctx = await f.neroContext({ companyCount: 2 });
    const all = await nero.read(ctx, 'listar_formularios')({ busca: 'Captação', situacao: 'TODOS' });
    expect(all.output).toEqual({ total: 2, formularios: expect.arrayContaining([
      { id: active.id, nome: 'Captação Ativo', situacao: 'ativo', link: `https://app.example.test/f/${active.slug}`, entradas: 1, ultima_entrada: expect.stringMatching(DAY) },
      { id: expect.any(String), nome: 'Captação Pausado', situacao: 'inativo', link: null, entradas: 0, ultima_entrada: null },
    ]) });
    expect(all.memory).toBe('Lista de formulários: 2.');
    const onlyActive = await nero.read(ctx, 'listar_formularios')({ busca: 'Captação', situacao: 'ATIVOS' });
    expect((onlyActive.output.formularios as { nome: string }[]).map((item) => item.nome)).toEqual(['Captação Ativo']);
  });

  it('listar_formularios com WEB_ORIGIN inválido: link nulo, aviso e log sem dados', async () => {
    const spy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.stubEnv('WEB_ORIGIN', 'http://inseguro.example.test');
    vi.stubEnv('NODE_ENV', 'production');
    try {
      await f.form('Origem Inválida');
      const result = await nero.read(await f.neroContext(), 'listar_formularios')({ busca: 'Origem Inválida', situacao: 'ATIVOS' });
      expect(result.output).toMatchObject({ aviso: 'link indisponível no momento', formularios: [{ nome: 'Origem Inválida', link: null }] });
      const logged = spy.mock.calls.map(([payload]) => payload).filter((payload) => (payload as { event?: string })?.event === 'nero_form_link_unavailable');
      expect(logged).toEqual([{ event: 'nero_form_link_unavailable', companyId: f.seed.companyId, runId: expect.any(String) }]);
    } finally {
      spy.mockRestore();
      vi.stubEnv('WEB_ORIGIN', 'https://app.example.test');
      vi.stubEnv('NODE_ENV', 'test');
    }
  });

  it('entradas_formulario: lista resumida sem respostas e resposta completa com rótulos', async () => {
    const form = await f.form('Orçamento Nero', { extraFields });
    await f.submitForm(form.slug, 12);
    await f.submitForm(form.slug, 13, { [opt.plan]: opt.yearly, [opt.topics]: [opt.seo, opt.ads], [opt.notes]: 'x'.repeat(600) });
    const ctx = await f.neroContext();
    const list = await nero.read(ctx, 'entradas_formulario')({ formulario_id: form.id, entrada_id: null });
    expect(list.output).toEqual({ total: 2, entradas: [
      { id: expect.any(String), lead_id: expect.any(String), formulario: 'Orçamento Nero', recebida_em: expect.stringMatching(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/), nome: 'Pessoa 13', telefone: expect.any(String), email: 'pessoa13@example.test' },
      expect.objectContaining({ nome: 'Pessoa 12' }),
    ] });
    expect(JSON.stringify(list.output)).not.toContain('respostas');
    expect(list.memory).toBe('Entradas de formulário: 2.');
    const entryId = (list.output.entradas as { id: string }[])[0].id;
    const full = await nero.read(ctx, 'entradas_formulario')({ formulario_id: null, entrada_id: entryId });
    const answers = (full.output.entrada as { respostas: { pergunta: string; resposta: string }[] }).respostas;
    expect(answers).toEqual(expect.arrayContaining([
      { pergunta: 'Plano', resposta: 'Anual' },
      { pergunta: 'Interesses', resposta: 'SEO, Anúncios' },
      { pergunta: 'Mensagem', resposta: `${'x'.repeat(500)}…` },
    ]));
    expect(full.memory).toBe('Resposta de formulário consultada.');
    for (const memory of [list.memory, full.memory]) expect(memory).not.toMatch(/Pessoa|example\.test|119/);
  });

  it('entradas_formulario de outra empresa: nada na lista e "Entrada não encontrada" na resposta', async () => {
    const other = await f.secondCompany('Filial Entradas');
    const theirs = await f.form('Deles', { companyId: other });
    await f.submitForm(theirs.slug, 14);
    const [entry] = await f.db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.formId, theirs.id));
    const ctx = await f.neroContext();
    expect((await nero.read(ctx, 'entradas_formulario')({ formulario_id: theirs.id, entrada_id: null })).output).toEqual({ total: 0, entradas: [] });
    await expect(nero.read(ctx, 'entradas_formulario')({ formulario_id: null, entrada_id: entry.id })).rejects.toThrow('Entrada não encontrada');
  });
});
```

O valor de `NODE_ENV` restaurado deve ser o mesmo do ambiente do Vitest (`test`); se o projeto rodar com outro, use `vi.unstubAllEnvs()` seguido de `vi.stubEnv('WEB_ORIGIN', 'https://app.example.test')`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts -t "formulários"`
Expected: FAIL ("Ferramenta listar_formularios indisponível neste contexto").

- [ ] **Step 3: Implementar**

```ts
// backend/src/assistant/tools/form-tools.ts
import { Logger } from '@nestjs/common';
import { z } from 'zod';
import { publicFormLink } from '../../common/web-origin.js';
import { formListSchema } from '../../crm/form.schemas.js';
import type { FormsService } from '../../crm/forms.service.js';
import type { LeadsService } from '../../crm/leads.service.js';
import { brDate } from '../nero-format.js';
import { localParts } from './local-time.js';
import { localDay } from './proposal-read-tools.js';
import { optionalSearch, parseToolArgs, truncate } from './read-support.js';
import type { ReadTool } from './types.js';

const logger = new Logger('NeroForms');
const listArgs = z.object({ busca: optionalSearch(200), situacao: z.enum(['ATIVOS', 'TODOS']) }).strict();
const entryArgs = z.object({ formulario_id: z.uuid().nullable(), entrada_id: z.uuid().nullable() }).strict();

/** Resposta legível (D14): opção vira o rótulo; múltipla escolha, rótulos separados por vírgula; texto até 500 caracteres. */
export function answerText(value: unknown): string {
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return '(sem resposta)';
  if (Array.isArray(value)) return value.map(answerText).join(', ');
  if (typeof value === 'object' && 'label' in value && typeof value.label === 'string') return value.label;
  return truncate(String(value), 500);
}

export function createFormListTool(forms: FormsService): ReadTool {
  return {
    kind: 'READ', name: 'listar_formularios', permission: 'forms.access',
    description: 'Lista os formulários de captação da empresa atual, com o link público (só dos ativos), o número de entradas e a data da última. Use quando o usuário pedir o link de um formulário.',
    parameters: {
      type: 'object',
      properties: {
        busca: { type: ['string', 'null'], description: 'Nome do formulário citado pelo usuário; null lista todos.' },
        situacao: { type: 'string', enum: ['ATIVOS', 'TODOS'], description: 'ATIVOS para mandar link; TODOS se o usuário pedir os inativos.' },
      },
      required: ['busca', 'situacao'], additionalProperties: false,
    },
    async run(ctx, raw) {
      const args = parseToolArgs(listArgs, raw);
      const result = await forms.list({ companyId: ctx.companyId, userId: ctx.userId },
        formListSchema.parse({ search: args.busca ?? undefined, status: args.situacao === 'ATIVOS' ? 'ACTIVE' : 'ALL', limit: 20, offset: 0 }));
      let unavailable = false;
      const formularios = result.items.map((form) => {
        const active = form.status === 'ACTIVE';
        const link = active ? publicFormLink(form.slug) : null;
        if (active && !link) unavailable = true;
        return { id: form.id, nome: form.name, situacao: active ? 'ativo' : 'inativo', link, entradas: form.entryCount, ultima_entrada: localDay(form.lastEntryAt, ctx.timezone) };
      });
      // WEB_ORIGIN inválido não é erro para o usuário (Spec seção 13): link nulo, aviso e log sem dados.
      if (unavailable) logger.warn({ event: 'nero_form_link_unavailable', companyId: ctx.companyId, runId: ctx.runId });
      return {
        output: { total: result.total, formularios, ...(unavailable ? { aviso: 'link indisponível no momento' } : {}) },
        memory: `Lista de formulários: ${result.total}.`,
      };
    },
  };
}

type EntrySummary = { id: string; leadId: string; formName: string; receivedAt: Date; name: string; phone: string | null; email: string | null };
function entrySummary(entry: EntrySummary, timezone: string) {
  const at = localParts(entry.receivedAt, timezone);
  return { id: entry.id, lead_id: entry.leadId, formulario: entry.formName, recebida_em: `${brDate(at.date)} ${at.time}`, nome: entry.name, telefone: entry.phone, email: entry.email };
}

export function createFormEntriesTool(leads: LeadsService): ReadTool {
  return {
    kind: 'READ', name: 'entradas_formulario', permission: 'crm.access',
    description: 'Entradas recebidas pelos formulários: sem entrada_id, as 10 mais recentes (de um formulário, ou de todos com formulario_id null), resumidas; com entrada_id, a resposta completa dessa entrada. Só traga a resposta completa quando o usuário pedir.',
    parameters: {
      type: 'object',
      properties: {
        formulario_id: { type: ['string', 'null'], description: 'id vindo de listar_formularios, ou null para todos.' },
        entrada_id: { type: ['string', 'null'], description: 'id de uma entrada já listada, para ver a resposta completa; senão null.' },
      },
      required: ['formulario_id', 'entrada_id'], additionalProperties: false,
    },
    async run(ctx, raw) {
      const args = parseToolArgs(entryArgs, raw);
      const crm = { companyId: ctx.companyId, userId: ctx.userId };
      if (args.entrada_id) {
        const entry = await leads.formEntryResponse(crm, args.entrada_id);
        const respostas = entry.answers.map((answer) => ({ pergunta: answer.label, resposta: answerText(answer.value) }));
        return { output: { entrada: { ...entrySummary(entry, ctx.timezone), respostas } }, memory: 'Resposta de formulário consultada.' };
      }
      const result = await leads.formEntries(crm, { formId: args.formulario_id, limit: 10 });
      return {
        output: { total: result.total, entradas: result.items.map((entry) => entrySummary(entry, ctx.timezone)) },
        memory: `Entradas de formulário: ${result.total}.`,
      };
    },
  };
}
```

Se o tipo de `formName`, `leadId` ou `receivedAt` inferido pelo Drizzle for anulável (por exemplo `formId` em `crm_lead_entries`), ajuste `EntrySummary` ao tipo real; o `innerJoin` garante o valor.

Em `backend/src/assistant/tools/index.ts`, importar `createFormEntriesTool` e `createFormListTool` de `./form-tools.js` e registrar depois das leituras de proposta:

```ts
    .registerRead(createFormListTool(readers.forms))
    .registerRead(createFormEntriesTool(readers.leads))
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts` — Expected: PASS.
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit). Fim da Etapa 4.

**Critério de conclusão:** link só de formulário ativo e a partir de `WEB_ORIGIN` válido; entradas resumidas e resposta completa só sob pedido; memória sem dados pessoais; escopo da empresa.

---

## Etapa 5 — Criar proposta

### Task 12: Operação `criar_proposta`

**Files:**
- Create: `backend/src/assistant/tools/proposal-operations.ts`
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-proposal-tools.test.ts` (acrescentar helpers e testes)

- [ ] **Step 1: Helpers de proposta no arquivo de teste** (imports no topo; o resto logo abaixo de `plain`)

```ts
import type { ProposeResult } from '../src/assistant/actions/action.service.js';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
```

```ts
/** Proposta aceita no ensaio (falha o teste com a causa, se não). O resumo volta com espaço comum depois de "R$". */
function proposed(result: ProposeResult) {
  if (!result.ok) throw new Error(`${result.cause.kind}: ${result.cause.message} ${JSON.stringify(result.cause.fields)}`);
  return { ...result, summary: plain(result.summary) };
}
function refused(result: ProposeResult) {
  if (result.ok) throw new Error(`A proposta deveria falhar, mas gerou: ${result.summary}`);
  return result.cause;
}
/** Mensagem principal e mensagens de campo da recusa. */
const messages = (cause: ReturnType<typeof refused>) => [cause.message, ...cause.fields.map((field) => field.message)];
const one = (ctx: ExecutionContext, tool: string, args: Record<string, unknown>) => nero.propose(ctx, [{ tool, args }]);
const proposalsOf = (opportunityId: string) => f.db.select().from(s.crmProposals).where(eq(s.crmProposals.opportunityId, opportunityId));
const CHANGED = 'O resultado desta operação mudou desde o resumo. Peça uma nova proposta para conferir antes de confirmar.';
/** Lead com negociação de Consultoria e já vinculado a um cliente com o mesmo nome. */
async function linkedLead(name: string, email: string) {
  const lead = await f.lead(name, { email, serviceId: f.service.id });
  const [customer] = await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name, email }).returning();
  await f.db.update(s.crmContacts).set({ customerId: customer.id }).where(eq(s.crmContacts.id, lead.leadId));
  return { ...lead, customerId: customer.id };
}
```

Os nomes de lead e cliente desta tarefa são únicos no arquivo: a regra de candidatos compara nome, e-mail e telefone com todos os clientes da empresa.

- [ ] **Step 2: Escrever os testes — caminho principal, preço e limites**

```ts
describe('criar_proposta: negociação, preço e limites', () => {
  it('o ensaio não grava; o resumo é exato, sem ids nem número; a confirmação emite a proposta com ator NERO', async () => {
    const gil = await linkedLead('Gil Vinculado', 'gil@example.test');
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_proposta', { negociacao_id: gil.opportunityId, itens: [{ servico_id: f.service.id }] }));
    expect(result.summary).toContain('1. Nova proposta para Gil Vinculado (negociação: Consultoria) — emitida ao gravar (fica como enviada): Consultoria: 1 × R$ 1.000,00 = R$ 1.000,00 — total R$ 1.000,00');
    expect(result.summary).not.toContain(' · ');
    expect(result.summary).not.toMatch(UUID);
    expect(result.summary).not.toMatch(/P-\d{6}/);
    expect(await proposalsOf(gil.opportunityId)).toHaveLength(0);
    const confirmed = await nero.actions.confirm(result.actionId, ctx);
    expect(plain(confirmed)).toMatchObject({ status: 'EXECUTED', labels: [expect.stringMatching(/^Proposta P-\d{6} — Gil Vinculado — R\$ 1\.000,00$/)] });
    const [row] = await proposalsOf(gil.opportunityId);
    expect(row).toMatchObject({ status: 'SENT', customerId: gil.customerId, totalAmount: '1000.00' });
    expect(row.issuedSnapshot).not.toBeNull();
    const events = await f.db.select().from(s.crmProposalEvents).where(eq(s.crmProposalEvents.proposalId, row.id));
    for (const event of events) expect(event).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId });
  });

  it('preço dito e descontos em % e em R$: o resumo avisa o catálogo e os totais do resumo são os gravados', async () => {
    const ana = await linkedLead('Ana Preço', 'ana.preco@example.test');
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_proposta', { negociacao_id: ana.opportunityId, itens: [
      { servico_id: f.service.id, quantidade: 2, valor_unitario: '900', desconto: { tipo: 'PERCENTUAL', valor: '10' } },
      { servico_id: f.service.id, quantidade: '1', desconto: { tipo: 'VALOR', valor: '100,00' }, descricao: 'Revisão mensal' },
    ] }));
    expect(result.summary).toContain('Consultoria: 2 × R$ 900,00 (catálogo: R$ 1.000,00), desconto 10% (R$ 180,00) = R$ 1.620,00; Consultoria: 1 × R$ 1.000,00, desconto R$ 100,00 = R$ 900,00 — total R$ 2.520,00 (bruto R$ 2.800,00, descontos R$ 280,00)');
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const [row] = await proposalsOf(ana.opportunityId);
    expect(row).toMatchObject({ subtotalAmount: '2800.00', discountAmount: '280.00', totalAmount: '2520.00' });
    const items = await f.db.select().from(s.crmProposalItems).where(eq(s.crmProposalItems.proposalId, row.id));
    expect(items.map((i) => [i.unitPrice, i.discountType, i.discountInput, i.totalAmount, i.descriptionSnapshot]).sort()).toEqual([
      ['1000.00', 'AMOUNT', '100.00', '900.00', 'Revisão mensal'], ['900.00', 'PERCENT', '10.00', '1620.00', null],
    ].sort());
  });

  it('sem proposals.change_price, preço ou desconto fora do catálogo é negado com a orientação padrão', async () => {
    const bia = await linkedLead('Bia Sem Preço', 'bia@example.test');
    const userId = await f.member(['crm.access', 'customers.access', 'services.access', 'proposals.access', 'proposals.manage']);
    const ctx = await f.neroContext({ userId });
    for (const item of [{ servico_id: f.service.id, valor_unitario: '800' }, { servico_id: f.service.id, desconto: { tipo: 'PERCENTUAL', valor: '5' } }]) {
      expect(refused(await one(ctx, 'criar_proposta', { negociacao_id: bia.opportunityId, itens: [item] }))).toMatchObject({ kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE });
    }
    expect(proposed(await one(ctx, 'criar_proposta', { negociacao_id: bia.opportunityId, itens: [{ servico_id: f.service.id }] })).summary).toContain('R$ 1.000,00');
  });

  it('serviço sem preço no catálogo exige o valor', async () => {
    const [free] = await f.db.insert(s.services).values({ companyId: f.seed.companyId, name: 'Projeto sob medida', suggestedUnitPrice: null }).returning();
    const caio = await linkedLead('Caio Sem Catálogo', 'caio.catalogo@example.test');
    const ctx = await f.neroContext();
    expect(refused(await one(ctx, 'criar_proposta', { negociacao_id: caio.opportunityId, itens: [{ servico_id: free.id }] })).message)
      .toBe('O serviço Projeto sob medida não tem preço no catálogo. Informe o valor.');
    const ok = proposed(await one(ctx, 'criar_proposta', { negociacao_id: caio.opportunityId, itens: [{ servico_id: free.id, valor_unitario: '5.000,00' }] }));
    expect(ok.summary).toContain('Projeto sob medida: 1 × R$ 5.000,00 = R$ 5.000,00');
    expect(ok.summary).not.toContain('catálogo');
  });

  it('limites e combinações inválidas têm as mensagens da Spec', async () => {
    const dani = await linkedLead('Dani Limites', 'dani@example.test');
    const ctx = await f.neroContext();
    const item = { servico_id: f.service.id };
    expect(messages(refused(await one(ctx, 'criar_proposta', { negociacao_id: dani.opportunityId, itens: Array.from({ length: 11 }, () => item) })))).toContain('Pelo WhatsApp a proposta aceita até 10 itens.');
    expect(messages(refused(await one(ctx, 'criar_proposta', { negociacao_id: dani.opportunityId, itens: [{ ...item, desconto: { tipo: 'PERCENTUAL', valor: '150' } }] })))).toContain('O desconto em porcentagem vai de 0 a 100.');
    expect(messages(refused(await one(ctx, 'criar_proposta', { itens: [item] })))).toContain('Diga para qual negociação ou cliente é a proposta.');
    expect(messages(refused(await one(ctx, 'criar_proposta', { negociacao_id: dani.opportunityId, lead_id: dani.leadId, itens: [item] })))).toContain('Informe o lead só quando a proposta for para um cliente sem negociação.');
    expect(messages(refused(await one(ctx, 'criar_proposta', { negociacao_id: dani.opportunityId, cpf_cnpj: '52998224725', itens: [item] })))).toContain('O CPF/CNPJ só é usado quando o cliente será cadastrado.');
    expect(messages(refused(await one(ctx, 'criar_proposta', { negociacao_id: dani.opportunityId, itens: [{ ...item, desconto: { tipo: 'VALOR', valor: '1500' } }] })))).toContain('Desconto maior que o valor do item');
  });

  it('mudança de preço no catálogo entre o resumo e a confirmação faz a confirmação falhar sem gravar', async () => {
    const [service] = await f.db.insert(s.services).values({ companyId: f.seed.companyId, name: 'Auditoria', suggestedUnitPrice: '700.00' }).returning();
    const eva = await linkedLead('Eva Catálogo', 'eva@example.test');
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_proposta', { negociacao_id: eva.opportunityId, itens: [{ servico_id: service.id }] }));
    await f.db.update(s.services).set({ suggestedUnitPrice: '750.00' }).where(eq(s.services.id, service.id));
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT', message: CHANGED } });
    expect(await proposalsOf(eva.opportunityId)).toHaveLength(0);
  });
});
```

- [ ] **Step 3: Escrever os testes — cliente, negociação nova, etapa e encadeamento**

```ts
describe('criar_proposta: cliente e negociação (D7, D8, D9)', () => {
  it('lead sem cliente e sem parecidos: avisa o cadastro com o CPF/CNPJ informado e cria o cliente na confirmação', async () => {
    const lead = await f.lead('Fábio Novo Cliente', { email: 'fabio.novo@example.test', serviceId: f.service.id });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_proposta', { negociacao_id: lead.opportunityId, cpf_cnpj: '529.982.247-25', itens: [{ servico_id: f.service.id }] }));
    expect(result.summary).toContain('— total R$ 1.000,00 · Será cadastrado o cliente Fábio Novo Cliente (CPF/CNPJ 529.982.247-25).');
    expect(await f.db.select().from(s.customers).where(eq(s.customers.name, 'Fábio Novo Cliente'))).toHaveLength(0);
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const [customer] = await f.db.select().from(s.customers).where(eq(s.customers.name, 'Fábio Novo Cliente'));
    expect(customer).toMatchObject({ taxId: '52998224725', email: 'fabio.novo@example.test' });
    const [linked] = await f.db.select().from(s.crmActivities).where(and(eq(s.crmActivities.contactId, lead.leadId), eq(s.crmActivities.kind, 'CUSTOMER_LINKED')));
    expect(linked).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId });
  });

  it('com clientes parecidos: avisa no resumo; um parecido novo entre o resumo e a confirmação faz falhar', async () => {
    const lead = await f.lead('Gabi Parecida', { email: 'gabi@example.test', serviceId: f.service.id });
    await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name: 'Gabi Parecida' });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_proposta', { negociacao_id: lead.opportunityId, itens: [{ servico_id: f.service.id }] }));
    expect(result.summary).toContain(' · Será cadastrado o cliente Gabi Parecida. · ⚠️ Já existem clientes parecidos: Gabi Parecida.');
    await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name: 'G. Parecida ME', email: 'gabi@example.test' });
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT', message: CHANGED } });
    expect(await proposalsOf(lead.opportunityId)).toHaveLength(0);
  });

  it('cliente_id vincula o cliente existente sem customers.create; sem cliente_id e sem customers.create é negado', async () => {
    const lead = await f.lead('Hugo Vincula', { email: 'hugo@example.test', serviceId: f.service.id });
    const [customer] = await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name: 'Hugo Vincula Ltda' }).returning();
    const userId = await f.member(['crm.access', 'customers.access', 'services.access', 'proposals.access', 'proposals.manage']);
    const ctx = await f.neroContext({ userId });
    expect(refused(await one(ctx, 'criar_proposta', { negociacao_id: lead.opportunityId, itens: [{ servico_id: f.service.id }] }))).toMatchObject({ kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE });
    const result = proposed(await one(ctx, 'criar_proposta', { negociacao_id: lead.opportunityId, cliente_id: customer.id, itens: [{ servico_id: f.service.id }] }));
    expect(result.summary).toContain('Nova proposta para Hugo Vincula Ltda (negociação: Consultoria)');
    expect(result.summary).toContain(' · O lead será vinculado ao cliente Hugo Vincula Ltda.');
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const [contact] = await f.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, lead.leadId));
    expect(contact.customerId).toBe(customer.id);
  });

  it('CPF/CNPJ já cadastrado é recusado com a mensagem do domínio', async () => {
    await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name: 'Dono do CPF', taxId: '11144477735' });
    const lead = await f.lead('Íris Documento', { email: 'iris@example.test', serviceId: f.service.id });
    const cause = refused(await one(await f.neroContext(), 'criar_proposta', { negociacao_id: lead.opportunityId, cpf_cnpj: '111.444.777-35', itens: [{ servico_id: f.service.id }] }));
    expect(cause).toMatchObject({ kind: 'CONFLICT', message: 'CPF/CNPJ já cadastrado. Confirme e selecione o cliente existente.' });
  });

  it('cliente sem negociação: cria entrada NERO e negociação; sem crm.create é negado', async () => {
    const [customer] = await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name: 'Jonas Sem Negócio', email: 'jonas@example.test' }).returning();
    const limited = await f.neroContext({ userId: await f.member(['crm.access', 'customers.access', 'services.access', 'proposals.access', 'proposals.manage', 'customers.create', 'proposals.change_price']) });
    expect(refused(await one(limited, 'criar_proposta', { cliente_id: customer.id, itens: [{ servico_id: f.service.id }] }))).toMatchObject({ kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_proposta', { cliente_id: customer.id, itens: [{ servico_id: f.service.id }] }));
    expect(result.summary).toContain('1. Nova proposta para Jonas Sem Negócio (nova negociação: Consultoria) — emitida ao gravar (fica como enviada):');
    expect(await f.db.select().from(s.crmContacts).where(eq(s.crmContacts.customerId, customer.id))).toHaveLength(0);
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const [contact] = await f.db.select().from(s.crmContacts).where(eq(s.crmContacts.customerId, customer.id));
    const [entry] = await f.db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.contactId, contact.id));
    expect(entry).toMatchObject({ captureKind: 'NERO', sourceNamespace: 'nero:action' });
    expect(await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.contactId, contact.id))).toHaveLength(1);
  });

  it('cliente com dois leads exige lead_id', async () => {
    const [customer] = await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name: 'Karla Dois Leads' }).returning();
    const first = await f.lead('Karla Comercial', { email: 'karla1@example.test' });
    const second = await f.lead('Karla Financeiro', { email: 'karla2@example.test' });
    await f.db.update(s.crmContacts).set({ customerId: customer.id }).where(eq(s.crmContacts.id, first.leadId));
    await f.db.update(s.crmContacts).set({ customerId: customer.id }).where(eq(s.crmContacts.id, second.leadId));
    const ctx = await f.neroContext();
    expect(refused(await one(ctx, 'criar_proposta', { cliente_id: customer.id, itens: [{ servico_id: f.service.id }] })).message).toBe('Esse cliente tem mais de um lead. Diga qual deles devo usar.');
    expect(proposed(await one(ctx, 'criar_proposta', { cliente_id: customer.id, lead_id: second.leadId, itens: [{ servico_id: f.service.id }] })).summary).toContain('(nova negociação: Consultoria)');
  });
});

describe('criar_proposta: etapa e encadeamento', () => {
  it('etapa configurada: o resumo avisa; mudar o ajuste antes da confirmação faz falhar; confirmada, a negociação muda', async () => {
    const lara = await linkedLead('Lara Etapa', 'lara@example.test');
    const stage = await f.configureSentStage(lara.opportunityId);
    try {
      const ctx = await f.neroContext();
      const first = proposed(await one(ctx, 'criar_proposta', { negociacao_id: lara.opportunityId, itens: [{ servico_id: f.service.id }] }));
      expect(first.summary).toContain(` · A negociação passará para a etapa ${stage.name}.`);
      await f.clearSentStage();
      expect(await nero.actions.confirm(first.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT', message: CHANGED } });
      await f.configureSentStage(lara.opportunityId);
      const second = proposed(await one(ctx, 'criar_proposta', { negociacao_id: lara.opportunityId, itens: [{ servico_id: f.service.id }] }));
      expect(await nero.actions.confirm(second.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
      const [deal] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, lara.opportunityId));
      expect(deal.stageId).toBe(stage.id);
    } finally {
      await f.clearSentStage();
    }
  });

  it('criar_cliente + criar_proposta com $ref: duas linhas no resumo e os dois gravados na confirmação', async () => {
    const ctx = await f.neroContext();
    const result = proposed(await nero.propose(ctx, [
      { tool: 'criar_cliente', args: { name: 'Mauro Encadeado', email: 'mauro@example.test' } },
      { tool: 'criar_proposta', args: { cliente_id: { $ref: 0 }, itens: [{ servico_id: f.service.id }] } },
    ]));
    expect(result.summary.split('\n').filter((line) => /^\d+\. /.test(line))).toHaveLength(2);
    expect(result.summary).toContain('2. Nova proposta para Mauro Encadeado (nova negociação: Consultoria)');
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const [customer] = await f.db.select().from(s.customers).where(eq(s.customers.name, 'Mauro Encadeado'));
    expect(await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.customerId, customer.id))).toHaveLength(1);
  });
});
```

Notas:
- `'11144477735'` e `'52998224725'` são CPFs válidos de teste. Se o cadastro de cliente validar dígitos de outra forma, troque por outros CPFs válidos.
- No teste de dois leads, os nomes dos leads diferem do cliente; a busca de leads do cliente é a do domínio (`proposals.service.ts:131-133`).

- [ ] **Step 4: Rodar e ver falhar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts -t "criar_proposta"`
Expected: FAIL (a proposta é recusada com "Operação não permitida para o seu usuário": a operação ainda não existe no registro).

- [ ] **Step 5: Implementar `criar_proposta`**

```ts
// backend/src/assistant/tools/proposal-operations.ts
import { BadRequestException, HttpException, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { crmActivities, crmContacts, crmOpportunities, crmPipelineStages, crmProposalItems, crmProposals, customers, services } from '@gestaonf/database/schema';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { CrmTx } from '../../crm/crm-normalization.js';
import { proposalCode } from '../../crm/proposal-money.js';
import type { ProposalReadService } from '../../crm/proposal-read.service.js';
import { createProposalSchema } from '../../crm/proposal.schemas.js';
import type { ProposalContext, ProposalsService } from '../../crm/proposals.service.js';
import type { DbExecutor } from '../db-types.js';
import type { ExecutionContext } from '../execution-context.js';
import { money } from '../nero-format.js';
import { discountText, quantityText } from './proposal-read-tools.js';
import { toMoney, toQuantity } from './sale-support.js';
import type { WriteOperation } from './types.js';
import { formatTaxId } from './write-support.js';

/** Mensagens das regras do Nero sobre proposta (Spec seção 13). */
export const PROPOSAL_MESSAGES = {
  target: 'Diga para qual negociação ou cliente é a proposta.',
  leadOnly: 'Informe o lead só quando a proposta for para um cliente sem negociação.',
  taxIdOnly: 'O CPF/CNPJ só é usado quando o cliente será cadastrado.',
  manyLeads: 'Esse cliente tem mais de um lead. Diga qual deles devo usar.',
  maxItems: 'Pelo WhatsApp a proposta aceita até 10 itens.',
  percent: 'O desconto em porcentagem vai de 0 a 100.',
} as const;

const sha256 = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const candidateNames = (names: string[]) => names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} e mais ${names.length - 3}`;
/** Autoria NERO do domínio (D12): quem pediu e a referência da operação. */
const neroProposalContext = (ctx: ExecutionContext, key: string): ProposalContext =>
  ({ companyId: ctx.companyId, userId: ctx.userId, actorType: 'NERO', causeReference: `nero:${key}` });
/** Código de erro do domínio (`{ code, message }` das exceções do CRM). */
function domainCode(error: unknown) {
  if (!(error instanceof HttpException)) return null;
  const response = error.getResponse();
  return typeof response === 'object' && response !== null && 'code' in response ? response.code : null;
}

const amountText = z.union([z.string().trim().min(1).max(40), z.number().nonnegative()]).transform(String);
const itemArgs = z.object({
  servico_id: z.uuid(),
  quantidade: amountText.optional(),
  valor_unitario: amountText.optional(),
  desconto: z.object({ tipo: z.enum(['VALOR', 'PERCENTUAL']), valor: amountText }).strict().optional(),
  descricao: z.string().trim().min(1).max(2000).optional(),
}).strict();
const createArgs = z.object({
  negociacao_id: z.uuid().optional(),
  cliente_id: z.uuid().optional(),
  lead_id: z.uuid().optional(),
  cpf_cnpj: z.string().trim().min(1).max(32).optional(),
  itens: z.array(itemArgs).min(1, 'Informe ao menos um serviço.').max(10, PROPOSAL_MESSAGES.maxItems),
}).strict()
  .refine((a) => !!(a.negociacao_id || a.cliente_id), { message: PROPOSAL_MESSAGES.target, path: ['negociacao_id'] })
  .refine((a) => !a.lead_id || (!!a.cliente_id && !a.negociacao_id), { message: PROPOSAL_MESSAGES.leadOnly, path: ['lead_id'] })
  .refine((a) => !a.cpf_cnpj || (!!a.negociacao_id && !a.cliente_id), { message: PROPOSAL_MESSAGES.taxIdOnly, path: ['cpf_cnpj'] });
type CreateArgs = z.output<typeof createArgs>;

/** Lead da negociação e o cliente vinculado, no escopo da empresa. */
async function leadOfOpportunity(tx: DbExecutor, companyId: string, opportunityId: string) {
  const [row] = await tx.select({ name: crmContacts.name, taxId: crmContacts.taxId, email: crmContacts.email, phone: crmContacts.phone, customerId: crmContacts.customerId })
    .from(crmOpportunities).innerJoin(crmContacts, and(eq(crmContacts.companyId, crmOpportunities.companyId), eq(crmContacts.id, crmOpportunities.contactId)))
    .where(and(eq(crmOpportunities.companyId, companyId), eq(crmOpportunities.id, opportunityId))).limit(1);
  if (!row) throw new NotFoundException('Negociação não encontrada');
  return row;
}

/** Itens no formato do domínio (seção 9): sem valor, o preço do catálogo; desconto em R$ ou %. O cálculo é do domínio. */
async function proposalItems(tx: DbExecutor, companyId: string, itens: CreateArgs['itens']) {
  const items = [], catalog: (string | null)[] = [];
  for (const item of itens) {
    const [service] = await tx.select({ name: services.name, price: services.suggestedUnitPrice }).from(services)
      .where(and(eq(services.companyId, companyId), eq(services.id, item.servico_id))).limit(1);
    if (!service) throw new NotFoundException('Serviço inválido ou inativo');
    const unitPrice = item.valor_unitario !== undefined ? toMoney(item.valor_unitario, 'valor unitário') : service.price;
    if (unitPrice === null) throw new BadRequestException(`O serviço ${service.name} não tem preço no catálogo. Informe o valor.`);
    const discountType = item.desconto?.tipo === 'PERCENTUAL' ? 'PERCENT' : 'AMOUNT';
    const discountInput = item.desconto ? toMoney(item.desconto.valor, 'desconto') : '0.00';
    if (discountType === 'PERCENT' && Number(discountInput) > 100) throw new BadRequestException(PROPOSAL_MESSAGES.percent);
    items.push({ serviceId: item.servico_id, quantity: toQuantity(item.quantidade ?? null), unitPrice, discountType, discountInput, ...(item.descricao ? { description: item.descricao } : {}) });
    catalog.push(service.price);
  }
  return { items, catalog };
}

/** Proposta nova pelo Nero (D5 a D9, RN-01 a RN-07): o domínio cria e emite; o resumo mostra o que o ensaio gravou. */
export function createProposalOperation(proposals: ProposalsService, reads: ProposalReadService): WriteOperation<CreateArgs> {
  return {
    kind: 'WRITE', name: 'criar_proposta', permission: 'proposals.manage', versionScope: 'proposal',
    description: 'Cria a proposta comercial e já a emite (fica como enviada ao gravar). dados: {"negociacao_id": id de buscar_leads; OU, para cliente sem negociação, "cliente_id": id de buscar_clientes ou {"$ref": n} de criar_cliente nesta proposta; "lead_id": só quando o cliente tiver mais de um lead; "cliente_id" com negociacao_id só para vincular um cliente existente ao lead sem cliente; "cpf_cnpj": só para o cliente que será cadastrado; "itens": [{"servico_id": id de buscar_servicos, "quantidade": "1", "valor_unitario": "1500.00" (omita para usar o preço do catálogo), "desconto": {"tipo": "VALOR" ou "PERCENTUAL", "valor": "10"}, "descricao": "..."}] (1 a 10)}. Nunca invente preço nem desconto.',
    schema: createArgs,
    summarize: (args) => `Nova proposta (${Array.isArray(args.itens) ? args.itens.length : 0} itens)`,
    async execute(tx, ctx, args, options) {
      const key = options.idempotencyKey, crm = { companyId: ctx.companyId, userId: ctx.userId };
      const lead = args.negociacao_id ? await leadOfOpportunity(tx, ctx.companyId, args.negociacao_id) : null;
      if (lead?.customerId && args.cpf_cnpj) throw new BadRequestException(PROPOSAL_MESSAGES.taxIdOnly);
      // Cliente (RN-05). Ids vindos dos argumentos (inclusive de $ref) não entram no confirmationKey: mudam entre ensaio e confirmação.
      const customerKey = !lead ? 'INFORMADO' : lead.customerId ? `EXISTENTE:${lead.customerId}` : args.cliente_id ? 'VINCULAR' : 'NOVO';
      // Candidatos antes do domínio, para não achar o cliente criado agora (D7).
      const candidates = lead && customerKey === 'NOVO' ? await reads.customerCandidates(crm, lead, tx as CrmTx) : [];
      const { items, catalog } = await proposalItems(tx, ctx.companyId, args.itens);
      const input = createProposalSchema.parse(args.negociacao_id
        ? { opportunityId: args.negociacao_id, items, ...(args.cliente_id ? { customerId: args.cliente_id } : {}), ...(args.cpf_cnpj ? { newCustomer: { taxId: args.cpf_cnpj } } : {}) }
        : { customerId: args.cliente_id, createOpportunity: true, ...(args.lead_id ? { contactId: args.lead_id } : {}), items });
      let created: Awaited<ReturnType<ProposalsService['createInTx']>>;
      try {
        // ActionService fornece a transação do lote a toda operação WRITE.
        created = await proposals.createInTx(tx as CrmTx, neroProposalContext(ctx, key), input, key);
      } catch (error) {
        if (domainCode(error) === 'PROPOSAL_CONTACT_REQUIRED') throw new BadRequestException(PROPOSAL_MESSAGES.manyLeads);
        throw error;
      }
      const proposalId = String(created.proposalId);

      // O que o ensaio gravou: o Nero só lê valores (seção 9).
      const [p] = await tx.select().from(crmProposals).where(and(eq(crmProposals.companyId, ctx.companyId), eq(crmProposals.id, proposalId))).limit(1);
      const rows = await tx.select().from(crmProposalItems)
        .where(and(eq(crmProposalItems.companyId, ctx.companyId), eq(crmProposalItems.proposalId, proposalId))).orderBy(asc(crmProposalItems.position));
      const [deal] = await tx.select({ title: crmOpportunities.title, stageId: crmOpportunities.stageId }).from(crmOpportunities)
        .where(and(eq(crmOpportunities.companyId, ctx.companyId), eq(crmOpportunities.id, p.opportunityId))).limit(1);
      const [moved] = await tx.select({ id: crmActivities.id }).from(crmActivities).where(and(eq(crmActivities.companyId, ctx.companyId),
        eq(crmActivities.opportunityId, p.opportunityId), eq(crmActivities.kind, 'STAGE_CHANGED'), eq(crmActivities.causeReference, `proposal:${proposalId}`))).limit(1);
      const [stage] = moved ? await tx.select({ name: crmPipelineStages.name }).from(crmPipelineStages)
        .where(and(eq(crmPipelineStages.companyId, ctx.companyId), eq(crmPipelineStages.id, deal.stageId))).limit(1) : [];
      const [customer] = await tx.select({ name: customers.name, taxId: customers.taxId }).from(customers)
        .where(and(eq(customers.companyId, ctx.companyId), eq(customers.id, p.customerId))).limit(1);

      const lines = rows.map((row, index) => {
        const reference = catalog[index];
        const catalogNote = reference !== null && Number(reference) !== Number(row.unitPrice) ? ` (catálogo: ${money(reference)})` : '';
        const discount = discountText(row);
        return `${row.serviceNameSnapshot}: ${quantityText(row.quantity)} × ${money(row.unitPrice)}${catalogNote}${discount ? `, desconto ${discount}` : ''} = ${money(row.totalAmount)}`;
      });
      const totals = ` — total ${money(p.totalAmount)}${Number(p.discountAmount) > 0 ? ` (bruto ${money(p.subtotalAmount)}, descontos ${money(p.discountAmount)})` : ''}`;
      const warnings = [
        customerKey === 'NOVO' ? `Será cadastrado o cliente ${customer.name}${customer.taxId ? ` (CPF/CNPJ ${formatTaxId(customer.taxId)})` : ''}.` : null,
        customerKey === 'VINCULAR' ? `O lead será vinculado ao cliente ${customer.name}.` : null,
        candidates.length ? `⚠️ Já existem clientes parecidos: ${candidateNames(candidates.map((c) => c.name))}.` : null,
        stage ? `A negociação passará para a etapa ${stage.name}.` : null,
      ].filter((warning): warning is string => warning !== null).map((warning) => ` · ${warning}`).join('');
      const header = `Nova proposta para ${p.recipientName} (${args.negociacao_id ? 'negociação' : 'nova negociação'}: ${deal.title}) — emitida ao gravar (fica como enviada): `;
      const itemsHash = sha256({ catalog, rows: rows.map((r) => [r.serviceId, r.serviceNameSnapshot, r.descriptionSnapshot, r.quantity, r.unitPrice, r.discountType, r.discountInput, r.grossAmount, r.discountAmount, r.totalAmount]) });
      return {
        entityId: proposalId,
        // D11: o número da proposta só na mensagem final.
        label: `Proposta ${proposalCode(p.proposalNumber)} — ${p.recipientName} — ${money(p.totalAmount)}`,
        summary: `${header}${lines.join('; ')}${totals}${warnings}`,
        confirmationKey: [`itens:${itemsHash}`, `total:${p.totalAmount}`, `negociacao:${args.negociacao_id ?? 'NOVA'}`, `etapa:${stage ? deal.stageId : 'mantida'}`,
          `cliente:${customerKey}`, `candidatos:${candidates.map((c) => c.id).sort().join(',')}`].join('|'),
        logs: [{ event: 'nero_crm_proposal_created', companyId: ctx.companyId, userId: ctx.userId, proposalId }],
      };
    },
  };
}
```

Notas:
- `tx as CrmTx` segue `lead-operations.ts` do Plan A (`date-operations.ts:36`). Se o typecheck recusar a conversão direta, use `tx as unknown as CrmTx`, como no teste INV-1.
- A etapa resultante é detectada pela atividade `STAGE_CHANGED` com causa `proposal:<id>` gravada no ensaio, a mesma regra para negociação existente ou nova.
- O hash dos itens inclui o preço de catálogo lido no ensaio, para que o aviso "(catálogo: …)" também seja conferido.
- O limite de 1.024 caracteres do resumo é aplicado pelo `ActionService` (`action.service.ts:118`); propostas com muitos itens longos recebem a mensagem existente, que pede para dividir.

Em `backend/src/assistant/tools/index.ts`, importar `createProposalOperation` de `./proposal-operations.js` e registrar depois das operações do Plan A:

```ts
    .registerWrite(createProposalOperation(readers.proposals, readers.proposalReads))
```

- [ ] **Step 6: Rodar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts` — Expected: PASS.
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

Se a negação por permissão do domínio (`requirePermission` dentro do ensaio) chegar como outro `kind`, confira `translateError` (`error-translator.ts`): negação vira `FORBIDDEN` com `NOT_ALLOWED_GUIDANCE`. Não altere o tradutor nesta tarefa; devolva ao Arquiteto se divergir.

- [ ] **Step 7: Deixar no working tree para revisão** (sem commit). Fim da Etapa 5.

**Critério de conclusão:** `criar_proposta` não grava no ensaio; o resumo traz itens, valores, avisos de catálogo, cliente, parecidos e etapa, sem id nem número; a confirmação emite a proposta com autoria NERO e falha se preço, etapa, vínculo ou parecidos mudarem; permissões extras são do domínio.

---

## Etapa 6 — Aceite, recusa e conversão

### Task 13: Operações `registrar_aceite` e `registrar_recusa`

**Files:**
- Modify: `backend/src/assistant/tools/proposal-operations.ts` (acrescentar)
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-proposal-tools.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes** (import no topo; `describe` no fim)

```ts
import { ProposalsService } from '../src/crm/proposals.service.js';
```

```ts
describe('registrar_aceite e registrar_recusa (RN-08)', () => {
  const codeOf = async (id: string) => {
    const [row] = await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id));
    return `P-${String(row.proposalNumber).padStart(6, '0')}`;
  };

  it('aceite de proposta enviada: resumo exato, ensaio não grava, confirmação aceita com ator NERO e não mexe na negociação', async () => {
    const nina = await f.lead('Nina Aceite', { email: 'nina@example.test', serviceId: f.service.id });
    const id = await f.proposal(nina.opportunityId);
    const code = await codeOf(id);
    const [dealBefore] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, nina.opportunityId));
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'registrar_aceite', { proposta_id: id }));
    expect(result.summary).toContain(`1. Registrar que Nina Aceite aceitou a proposta ${code} (R$ 1.000,00).`);
    expect((await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id)))[0].status).toBe('SENT');
    expect(await nero.actions.confirm(result.actionId, ctx)).toEqual({ status: 'EXECUTED', labels: [`Proposta ${code} aceita`] });
    const [row] = await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id));
    expect(row.status).toBe('ACCEPTED');
    const [event] = await f.db.select().from(s.crmProposalEvents).where(and(eq(s.crmProposalEvents.proposalId, id), eq(s.crmProposalEvents.eventType, 'ACCEPTED')));
    expect(event).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId });
    const [dealAfter] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, nina.opportunityId));
    expect({ stage: dealAfter.stageId, status: dealAfter.commercialStatus }).toEqual({ stage: dealBefore.stageId, status: dealBefore.commercialStatus });
  });

  it('recusa com motivo', async () => {
    const otto = await f.lead('Otto Recusa', { email: 'otto@example.test', serviceId: f.service.id });
    const id = await f.proposal(otto.opportunityId);
    const code = await codeOf(id);
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'registrar_recusa', { proposta_id: id, motivo: 'Achou caro' }));
    expect(result.summary).toContain(`1. Registrar que Otto Recusa recusou a proposta ${code} (R$ 1.000,00) — motivo: Achou caro.`);
    expect(await nero.actions.confirm(result.actionId, ctx)).toEqual({ status: 'EXECUTED', labels: [`Proposta ${code} recusada`] });
    expect((await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id)))[0]).toMatchObject({ status: 'DECLINED', declineReason: 'Achou caro' });
  });

  it('só de proposta enviada; mudança pelo site entre o resumo e a confirmação falha por versão', async () => {
    const pia = await f.lead('Pia Versão', { email: 'pia@example.test', serviceId: f.service.id });
    const accepted = await f.acceptedProposal(pia.opportunityId);
    const ctx = await f.neroContext();
    expect(refused(await one(ctx, 'registrar_recusa', { proposta_id: accepted })).message)
      .toBe(`Só dá para registrar aceite ou recusa de proposta enviada. A proposta ${await codeOf(accepted)} está aceita.`);
    const sent = await f.proposal(pia.opportunityId);
    const result = proposed(await one(ctx, 'registrar_aceite', { proposta_id: sent }));
    await f.app.get(ProposalsService).transition({ userId: f.seed.ownerId, companyId: f.seed.companyId }, sent, 'decline', { expectedVersion: await f.proposalVersion(sent) }, randomUUID());
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT' } });
    expect((await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, sent)))[0].status).toBe('DECLINED');
  });

  it('proposta de outra empresa não é encontrada', async () => {
    const other = await f.secondCompany('Filial Aceite');
    const [otherService] = await f.db.insert(s.services).values({ companyId: other, name: 'Consultoria', suggestedUnitPrice: '1000.00' }).returning();
    const lead = await f.lead('Quim Filial', { email: 'quim@filial.test', companyId: other, serviceId: otherService.id });
    const id = await f.proposal(lead.opportunityId, { companyId: other, items: [{ serviceId: otherService.id, quantity: '1.0000', unitPrice: '1000.00' }] });
    expect(refused(await one(await f.neroContext(), 'registrar_aceite', { proposta_id: id })).message).toBe('Proposta não encontrada');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts -t "registrar_aceite"`
Expected: FAIL ("Operação não permitida para o seu usuário").

- [ ] **Step 3: Implementar** (acrescentar a `proposal-operations.ts`)

Imports adicionais: `ConflictException` (de `@nestjs/common`), `isNull` (de `drizzle-orm`), `sales` (do schema), `activeProposalSale` (de `../../crm/proposal-sale-link.js`), `LINKED_SALE_LABEL` e `PROPOSAL_STATUS_LABEL` (de `./proposal-read-tools.js`), `truncate` (de `./read-support.js`) e `VERSION_CONFLICT_MESSAGE` (de `./write-support.js`).

```ts
const proposalRef = z.object({ proposta_id: z.uuid() }).strict();
const declineArgs = z.object({ proposta_id: z.uuid(), motivo: z.string().trim().min(1).max(1000).optional() }).strict();
type DeclineArgs = z.output<typeof declineArgs>;

/** Proposta da empresa, travada na ordem do domínio (proposta primeiro), não excluída. */
async function lockedProposal(tx: DbExecutor, companyId: string, id: string) {
  const [row] = await tx.select().from(crmProposals)
    .where(and(eq(crmProposals.companyId, companyId), eq(crmProposals.id, id), isNull(crmProposals.deletedAt))).for('update').limit(1);
  if (!row) throw new NotFoundException('Proposta não encontrada');
  return row;
}
/** Versão do ensaio conferida na confirmação (INV-3); no ensaio, a atual. */
function expectedVersionOf(proposal: { version: number }, expected: string | undefined) {
  const version = expected === undefined ? proposal.version : Number(expected);
  if (version !== proposal.version) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
  return version;
}
const statusLabel = (status: string) => PROPOSAL_STATUS_LABEL[status] ?? status;

/** Aceite ou recusa (RN-08): só de proposta enviada; não muda a situação nem a etapa da negociação. */
function transitionOperation(proposals: ProposalsService, action: 'accept' | 'decline'): WriteOperation<DeclineArgs> {
  const accept = action === 'accept';
  return {
    kind: 'WRITE', name: accept ? 'registrar_aceite' : 'registrar_recusa', permission: 'proposals.manage',
    versionScope: 'proposal', requiresVersion: true, versionKey: (args) => args.proposta_id,
    description: accept
      ? 'Registra que o cliente aceitou uma proposta enviada. dados: {"proposta_id": id vindo de buscar_propostas}.'
      : 'Registra que o cliente recusou uma proposta enviada. dados: {"proposta_id": id vindo de buscar_propostas, "motivo": "..." (opcional, o que o usuário disser)}.',
    schema: accept ? proposalRef : declineArgs,
    summarize: () => accept ? 'Registrar aceite de proposta' : 'Registrar recusa de proposta',
    async execute(tx, ctx, args, options) {
      const p = await lockedProposal(tx, ctx.companyId, args.proposta_id);
      const code = proposalCode(p.proposalNumber);
      const expectedVersion = expectedVersionOf(p, options.expectedVersion);
      if (p.status !== 'SENT') throw new ConflictException(`Só dá para registrar aceite ou recusa de proposta enviada. A proposta ${code} está ${statusLabel(p.status)}.`);
      const reason = args.motivo ?? null;
      await proposals.transitionInTx(tx as CrmTx, neroProposalContext(ctx, options.idempotencyKey), p.id, action,
        accept ? { expectedVersion } : { expectedVersion, reason }, options.idempotencyKey);
      const verb = accept ? 'aceitou' : 'recusou';
      return {
        entityId: p.id, version: String(p.version),
        label: `Proposta ${code} ${accept ? 'aceita' : 'recusada'}`,
        summary: `Registrar que ${p.recipientName} ${verb} a proposta ${code} (${money(p.totalAmount)})${!accept && reason ? ` — motivo: ${truncate(reason, 200)}` : ''}.`,
        logs: [{ event: accept ? 'nero_crm_proposal_accepted' : 'nero_crm_proposal_declined', companyId: ctx.companyId, userId: ctx.userId, proposalId: p.id }],
      };
    },
  };
}
export const acceptProposalOperation = (proposals: ProposalsService) => transitionOperation(proposals, 'accept');
export const declineProposalOperation = (proposals: ProposalsService) => transitionOperation(proposals, 'decline');
```

Notas:
- O schema de aceite é estrito e não tem `motivo`; `args.motivo` fica `undefined` e o aceite não manda `reason` ao domínio (`proposalCommandSchema` também é estrito).
- O código da proposta pode aparecer no resumo do aceite e da recusa: a proposta já existe e o código é estável (Spec seção 11).
- Uma mudança pelo site entre o resumo e a confirmação muda a versão; a confirmação falha com `VERSION_CONFLICT_MESSAGE`, antes do domínio. O domínio confere a versão de novo, sob o lock.

Em `index.ts`, importar e registrar depois de `createProposalOperation`:

```ts
    .registerWrite(acceptProposalOperation(readers.proposals))
    .registerWrite(declineProposalOperation(readers.proposals))
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts` — Expected: PASS.
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros. Se o tipo do schema de aceite (`proposalRef`) não for aceito como `z.ZodType<DeclineArgs>`, use `declineArgs.omit({ motivo: true })`.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** aceite e recusa só de proposta enviada, com resumo da Spec, autoria NERO, sem efeito na negociação e falhando por versão se o site mudou a proposta.

### Task 14: Operação `converter_proposta`

**Files:**
- Modify: `backend/src/assistant/tools/proposal-operations.ts` (acrescentar)
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-proposal-tools.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes** (fim do arquivo)

```ts
describe('converter_proposta (RN-09, RN-10, D10)', () => {
  const codeOf = async (id: string) => `P-${String((await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id)))[0].proposalNumber).padStart(6, '0')}`;

  it('de proposta aceita: resumo exato, ensaio sem pedido, confirmação cria o rascunho com itens congelados e sem parcelas', async () => {
    const rita = await f.lead('Rita Conversão', { email: 'rita.conv@example.test', serviceId: f.service.id });
    const id = await f.acceptedProposal(rita.opportunityId, {});
    const code = await codeOf(id);
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'converter_proposta', { proposta_id: id }));
    expect(result.summary).toContain(`1. Gerar o rascunho do pedido da proposta ${code} (Rita Conversão, R$ 1.000,00), com os itens e valores da proposta e sem parcelas. Depois é preciso informar o pagamento e confirmar o pedido.`);
    expect(result.summary).not.toMatch(/pedido \d{5}/);
    expect(await f.db.select().from(s.sales).where(eq(s.sales.sourceProposalId, id))).toHaveLength(0);
    const confirmed = await nero.actions.confirm(result.actionId, ctx);
    expect(confirmed).toMatchObject({ status: 'EXECUTED', labels: [expect.stringMatching(new RegExp(`^Rascunho do pedido \\d{5} criado da proposta ${code}$`))] });
    const [sale] = await f.db.select().from(s.sales).where(eq(s.sales.sourceProposalId, id));
    expect(sale).toMatchObject({ status: 'DRAFT', totalAmount: '1000.00' });
    expect((await f.db.select().from(s.saleItems).where(eq(s.saleItems.saleId, sale.id))).map((i) => i.serviceNameSnapshot)).toEqual(['Consultoria']);
    expect(await f.db.select().from(s.saleInstallments).where(eq(s.saleInstallments.saleId, sale.id))).toHaveLength(0);
    expect((await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id)))[0].status).toBe('ACCEPTED');
  });

  it('com pedido ativo recusa com o número; proposta não aceita recusa com a situação', async () => {
    const sara = await f.lead('Sara Pedido Ativo', { email: 'sara.pedido@example.test', serviceId: f.service.id });
    const converted = await f.convertedProposal(sara.opportunityId);
    const ctx = await f.neroContext();
    expect(refused(await one(ctx, 'converter_proposta', { proposta_id: converted.proposalId })).message)
      .toBe(`A proposta ${await codeOf(converted.proposalId)} já tem o pedido ${converted.orderCode} (rascunho). Use esse pedido.`);
    const sent = await f.proposal(sara.opportunityId);
    expect(refused(await one(ctx, 'converter_proposta', { proposta_id: sent })).message)
      .toBe(`Só dá para gerar pedido de proposta aceita. A proposta ${await codeOf(sent)} está enviada.`);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts -t "converter_proposta"`
Expected: FAIL ("Operação não permitida para o seu usuário").

- [ ] **Step 3: Implementar** (acrescentar a `proposal-operations.ts`)

```ts
/** Rascunho do pedido a partir da proposta aceita (RN-09, D10): nunca devolve em silêncio um pedido existente. */
export function convertProposalOperation(proposals: ProposalsService): WriteOperation<z.output<typeof proposalRef>> {
  return {
    kind: 'WRITE', name: 'converter_proposta', permission: 'proposals.convert',
    versionScope: 'proposal', requiresVersion: true, versionKey: (args) => args.proposta_id,
    description: 'Gera o rascunho do pedido a partir de uma proposta aceita, com os itens e valores dela e sem parcelas. dados: {"proposta_id": id vindo de buscar_propostas}. Depois, o pagamento e a confirmação seguem as instruções de vendas.',
    schema: proposalRef,
    summarize: () => 'Gerar o rascunho do pedido da proposta',
    async execute(tx, ctx, args, options) {
      // O lock da proposta vem antes da conferência do pedido: duas confirmações simultâneas se serializam e a segunda vê o pedido (D10).
      const p = await lockedProposal(tx, ctx.companyId, args.proposta_id);
      const code = proposalCode(p.proposalNumber);
      const [active] = await tx.select({ orderCode: sales.orderCode, status: sales.status }).from(sales).where(activeProposalSale(ctx.companyId, p.id)).limit(1);
      if (active) throw new ConflictException(`A proposta ${code} já tem o pedido ${active.orderCode} (${LINKED_SALE_LABEL[active.status] ?? active.status}). Use esse pedido.`);
      const expectedVersion = expectedVersionOf(p, options.expectedVersion);
      if (p.status !== 'ACCEPTED') throw new ConflictException(`Só dá para gerar pedido de proposta aceita. A proposta ${code} está ${statusLabel(p.status)}.`);
      const result = await proposals.convertInTx(tx as CrmTx, neroProposalContext(ctx, options.idempotencyKey), p.id, { expectedVersion }, options.idempotencyKey, ctx.actor);
      const saleId = String(result.saleId);
      return {
        entityId: saleId, version: String(p.version), versionKey: p.id,
        // D11: o código do pedido é sorteado de novo na confirmação; só aparece na mensagem final.
        label: `Rascunho do pedido ${String(result.orderCode)} criado da proposta ${code}`,
        summary: `Gerar o rascunho do pedido da proposta ${code} (${p.recipientName}, ${money(p.totalAmount)}), com os itens e valores da proposta e sem parcelas. Depois é preciso informar o pagamento e confirmar o pedido.`,
        logs: [{ event: 'nero_crm_proposal_converted', companyId: ctx.companyId, userId: ctx.userId, proposalId: p.id, saleId }],
      };
    },
  };
}
```

Notas:
- `versionKey: p.id` no resultado mantém a versão associada à proposta, embora `entityId` seja o pedido (`action.service.ts:134` usa `versionKey ?? entityId`). O `versionKey` do handler (`args.proposta_id`) já tem precedência em `runOperations`; o do resultado fica como redundância explícita.
- A conversão não muda a versão da proposta (só grava o evento `SALE_DRAFT_CREATED`); a conversão pelo site entre o resumo e a confirmação é pega pela conferência do pedido ativo (D10).
- Um `$ref` para esta operação devolve o id do pedido. Encadear `confirmar_venda` não é possível porque aquela operação usa o número do pedido; o prompt orienta a confirmar depois (Task 15).

Em `index.ts`, registrar depois de `declineProposalOperation`:

```ts
    .registerWrite(convertProposalOperation(readers.proposals))
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts` — Expected: PASS.
Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit). Fim da Etapa 6.

**Critério de conclusão:** a conversão cria só o rascunho, com itens congelados e sem parcelas; recusa explicitamente proposta com pedido ativo ou não aceita; nada é gravado no ensaio.

---

## Etapa 7 — Prompt e catálogo

### Task 15: Prompt (temas, leitura, seção "Propostas e formulários", versão) e catálogo por permissão

**Files:**
- Modify: `backend/src/assistant/prompt.ts` (versão, linha de consultas, linha de PDF, linha de permissão, linguagem e bloco de `canWrite`)
- Test: `backend/tests/nero-proposal-tools.test.ts` (acrescentar)

- [ ] **Step 1: Anotar a versão atual**

Run (na raiz): `grep -n "export const NERO_PROMPT_VERSION" backend/src/assistant/prompt.ts`
Anote o valor (o do Plan A, por exemplo `'2026-12-06.3'`). Ele entra no teste abaixo como `PLAN_A_VERSION`.

- [ ] **Step 2: Escrever os testes** (import no topo; `describe` no fim)

```ts
import { buildInstructions, NERO_PROMPT_VERSION } from '../src/assistant/prompt.js';
```

```ts
describe('prompt (Spec seção 12)', () => {
  const PLAN_A_VERSION = '2026-12-06.3'; // valor anotado no Step 1
  const base = { companyName: 'Empresa de teste', today: '2030-01-15', companyCount: 1, pendingSummary: null };
  it('temas novos nas linhas de consulta e de permissão; leitura para todos; seção de gravação só para quem grava', () => {
    const text = buildInstructions({ ...base, canWrite: true });
    expect(text).toContain('relatórios, leads, a agenda de reuniões, propostas e formulários, use as ferramentas de consulta');
    expect(text).toContain('registrar o resultado, consultar propostas, enviar o PDF da proposta, criar proposta, registrar aceite ou recusa, gerar pedido da proposta, consultar formulários e suas entradas, responda exatamente');
    expect(text).toContain('- Propostas e formulários: para criar proposta, ache a negociação com buscar_leads');
    expect(text).toContain('Não pergunte se é pessoa física ou jurídica');
    const readOnly = buildInstructions({ ...base, canWrite: false });
    expect(readOnly).toContain('- Para mandar o PDF de uma proposta, use enviar_proposta_pdf');
    expect(readOnly).toContain('mande só o link de formulário ativo');
    expect(readOnly).not.toContain('- Propostas e formulários:');
  });
  it('NERO_PROMPT_VERSION subiu em relação ao Plan A', () => {
    expect(NERO_PROMPT_VERSION).not.toBe(PLAN_A_VERSION);
    expect(NERO_PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
  });
});

describe('catálogo por permissão (Spec seção 12)', () => {
  const READS = ['buscar_propostas', 'consultar_proposta', 'enviar_proposta_pdf'];
  const MANAGE = ['criar_proposta', 'registrar_aceite', 'registrar_recusa'];
  const BASE = ['crm.access', 'customers.access', 'services.access', 'proposals.access'] as const;
  async function catalog(permissions: Parameters<CrmFixture['member']>[0] | 'OWNER') {
    const ctx = await f.neroContext(permissions === 'OWNER' ? {} : { userId: await f.member(permissions) });
    return { reads: nero.registry.readTools(ctx).map((tool) => tool.name), writes: nero.registry.writeOperations(ctx).map((op) => op.name) };
  }
  it('cada ferramenta aparece só com a permissão do site; o titular vê tudo', async () => {
    const outsider = await catalog(['sales.access']);
    for (const name of [...READS, 'listar_formularios', 'entradas_formulario']) expect(outsider.reads).not.toContain(name);
    for (const name of [...MANAGE, 'converter_proposta']) expect(outsider.writes).not.toContain(name);
    const reader = await catalog([...BASE]);
    expect(reader.reads).toEqual(expect.arrayContaining([...READS, 'entradas_formulario']));
    expect(reader.reads).not.toContain('listar_formularios');
    for (const name of [...MANAGE, 'converter_proposta']) expect(reader.writes).not.toContain(name);
    const manager = await catalog([...BASE, 'proposals.manage']);
    expect(manager.writes).toEqual(expect.arrayContaining(MANAGE));
    expect(manager.writes).not.toContain('converter_proposta');
    const converter = await catalog([...BASE, 'sales.access', 'sales.create', 'proposals.convert']);
    expect(converter.writes).toContain('converter_proposta');
    for (const name of MANAGE) expect(converter.writes).not.toContain(name);
    const forms = await catalog(['forms.access']);
    expect(forms.reads).toContain('listar_formularios');
    expect(forms.reads).not.toContain('entradas_formulario');
    const crm = await catalog(['crm.access']);
    expect(crm.reads).toContain('entradas_formulario');
    for (const name of [...READS, 'listar_formularios']) expect(crm.reads).not.toContain(name);
    const owner = await catalog('OWNER');
    expect(owner.reads).toEqual(expect.arrayContaining([...READS, 'listar_formularios', 'entradas_formulario']));
    expect(owner.writes).toEqual(expect.arrayContaining([...MANAGE, 'converter_proposta']));
  });
});
```

O teste de catálogo passa já antes do Step 4 (o filtro é o `toolAllowed` existente, `registry.ts:22-23`); fica como regressão do critério 17.13. Os conjuntos de permissão incluem as dependências do catálogo (`packages/permissions/src/catalog.ts:53-58`).

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts -t "prompt"`
Expected: FAIL (temas e seção ausentes; versão igual à do Plan A).

- [ ] **Step 4: Implementar em `backend/src/assistant/prompt.ts`** (sobre o texto deixado pelo Plan A)

4a. Versão: `export const NERO_PROMPT_VERSION = '<data do dia da implementação>.1';` (formato `AAAA-MM-DD.N`, por exemplo `'2026-12-08.1'`). Se o Plan A foi implementado no mesmo dia, mantenha a data e some 1 ao sufixo da versão do Plan A (por exemplo, `'2026-12-08.2'`).

4b. Linha de consultas (a que o Plan A deixou com "relatórios, leads e a agenda de reuniões, use"): trocar `relatórios, leads e a agenda de reuniões, use` por `relatórios, leads, a agenda de reuniões, propostas e formulários, use`.

4c. Logo depois da linha de `enviar_relatorio_pdf` (`'- Para mandar um relatório em PDF, ...'`), acrescentar (vale também para quem só consulta):

```ts
    '- Para mandar o PDF de uma proposta, use enviar_proposta_pdf: o arquivo vai para o próprio usuário, que o encaminha ao cliente. Nunca diga que enviou ao cliente; se pedirem para mandar ao cliente, explique que você manda o PDF para o usuário encaminhar. Diga que o PDF segue só quando a ferramenta devolver ok.',
    '- Formulários: para passar o link, use listar_formularios e mande só o link de formulário ativo; se vier sem link, diga que o link está indisponível no momento. Mostre as entradas de forma resumida (nome, contato, data e formulário) e a resposta completa só quando o usuário pedir.',
```

4d. Linha de permissão (`NOT_ALLOWED_GUIDANCE`): trocar `registrar o resultado, responda exatamente` por `registrar o resultado, consultar propostas, enviar o PDF da proposta, criar proposta, registrar aceite ou recusa, gerar pedido da proposta, consultar formulários e suas entradas, responda exatamente`.

4e. No bloco de `canWrite`, depois da última linha do Plan A (`'- Se o resumo avisar conflito de horário ...'`), acrescentar:

```ts
      '- Propostas e formulários: para criar proposta, ache a negociação com buscar_leads (ou o cliente com buscar_clientes, quando ele não tiver negociação) e o serviço com buscar_servicos. Se houver mais de uma opção, pergunte qual; nunca escolha sozinho.',
      '- Use o preço do catálogo quando o usuário não disser outro valor; nunca invente preço nem desconto. Se o serviço não tiver preço, pergunte o valor. "10%" é desconto PERCENTUAL e "R$ 100" é VALOR.',
      '- A proposta é emitida ao gravar e fica como enviada no GestãoNF. Depois de gravada, ofereça mandar o PDF para o usuário encaminhar ao cliente.',
      '- Se o resumo avisar que já existem clientes parecidos, pergunte se é um deles; se for, refaça a proposta com "cliente_id" desse cliente. Não pergunte se é pessoa física ou jurídica: o tipo vem do CPF/CNPJ, que é opcional.',
      '- Para cliente novo sem lead, junte criar_cliente e criar_proposta na mesma proposta usando "cliente_id": {"$ref": n}. Para lead novo, cadastre o lead antes e crie a proposta depois, numa nova proposta, com a negociação dele.',
      '- Aceite, recusa e pedido: ache a proposta com buscar_propostas. Se houver mais de uma, mostre código, destinatário, situação e total e pergunte qual. O pedido só sai de proposta aceita, nasce em rascunho e sem pagamento; o pagamento e a confirmação seguem as instruções de vendas, pelo número do pedido.',
      '- Se o resumo avisar cliente a cadastrar, lead a vincular, preço diferente do catálogo ou mudança de etapa, não repita nem contradiga o aviso: o usuário confere no resumo.',
```

4f. Linguagem: na linha `'- Nunca mostre identificadores internos, ...'`, trocar `número do pedido, número da nota, valores e datas` por `número do pedido, número da proposta (P-000123), número da nota, valores e datas`.

- [ ] **Step 5: Rodar**

Run: `npx vitest run tests/nero-proposal-tools.test.ts tests/nero-crm-tools.test.ts tests/nero-sales-conversation.test.ts`
Expected: PASS depois de ajustar duas expectativas do Plan A em `backend/tests/nero-crm-tools.test.ts` (describe "prompt (Spec seção 12)"), que comparam trechos que esta tarefa estende:
- `'contas a receber, relatórios, leads e a agenda de reuniões, use as ferramentas de consulta'` → `'contas a receber, relatórios, leads, a agenda de reuniões, propostas e formulários, use as ferramentas de consulta'`;
- `'... desmarcar reuniões e registrar o resultado, responda exatamente'` → `'... desmarcar reuniões e registrar o resultado, consultar propostas'` (o resto da frase é conferido pelo teste novo).
Nenhuma outra expectativa do Plan A muda; registre o ajuste no relatório.

Run (na raiz): `npm run backend:typecheck` — Expected: sem erros.

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit). Fim da Etapa 7.

**Critério de conclusão:** prompt com os temas novos nas linhas de consulta e de permissão, instruções de PDF e formulários para todos, seção "Propostas e formulários" só para quem grava, versão nova; catálogo filtrado por permissão como no site.

---

## Etapa 8 — Integração, auditoria e avaliação live

### Task 16: Testes integrados (ensaio e recusa, concorrência, colisão de código, duas empresas, auditoria, logs e `confirmar_venda`)

**Files:**
- Create: `backend/tests/nero-proposals-integration.test.ts`
- Create: `backend/tests/nero-proposals-order-code.test.ts`

Estes testes cobrem regras já implementadas nas Tasks 3 a 14. Se algum falhar, a correção vai para a tarefa de origem (com o Revisor), não para o teste.

- [ ] **Step 1: Escrever os testes integrados**

```ts
// backend/tests/nero-proposals-integration.test.ts
// Nero propostas ponta a ponta no ActionService: ensaio e recusa, concorrência, duas empresas, auditoria, logs e confirmar_venda (Spec seções 7, 10, 14 e 15).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { operationKey, type ProposeResult } from '../src/assistant/actions/action.service.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { setupNeroCrm, type CrmFixture } from './nero-crm-fixture.js';

let f: CrmFixture;
let nero: ReturnType<CrmFixture['nero']>;
beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'nero-proposals-integration-secret-32chars');
  f = await setupNeroCrm('nero_proposals_integration');
  nero = f.nero();
}, 60_000);
afterAll(async () => { await f?.close(); vi.unstubAllEnvs(); });

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value).replace(/\u00a0/g, ' '));
function proposed(result: ProposeResult) {
  if (!result.ok) throw new Error(`${result.cause.kind}: ${result.cause.message} ${JSON.stringify(result.cause.fields)}`);
  return { ...result, summary: plain(result.summary) };
}
function refused(result: ProposeResult) {
  if (result.ok) throw new Error(`A proposta deveria falhar, mas gerou: ${result.summary}`);
  return result.cause;
}
const one = (ctx: ExecutionContext, tool: string, args: Record<string, unknown>) => nero.propose(ctx, [{ tool, args }]);
const codeOf = async (id: string) => `P-${String((await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id)))[0].proposalNumber).padStart(6, '0')}`;
const salesOf = (proposalId: string) => f.db.select().from(s.sales).where(eq(s.sales.sourceProposalId, proposalId));

describe('ensaio e recusa (testes 3 e 10)', () => {
  it('proposta para cliente sem negociação recusada pelo usuário não deixa proposta, lead, entrada nem negociação', async () => {
    const [customer] = await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name: 'Ari Recusa', email: 'ari@example.test' }).returning();
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_proposta', { cliente_id: customer.id, itens: [{ servico_id: f.service.id }] }));
    await nero.actions.reject(result.actionId, ctx.conversationId, ctx.userId);
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'NOT_PENDING' });
    expect(await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.customerId, customer.id))).toHaveLength(0);
    expect(await f.db.select().from(s.crmContacts).where(eq(s.crmContacts.customerId, customer.id))).toHaveLength(0);
    expect(await f.db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.sourceEventId, operationKey(result.actionId, 0)))).toHaveLength(0);
  });

  it('conversão recusada pelo usuário não cria pedido', async () => {
    const lead = await f.lead('Bea Recusa Pedido', { email: 'bea@example.test', serviceId: f.service.id });
    const id = await f.acceptedProposal(lead.opportunityId);
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'converter_proposta', { proposta_id: id }));
    await nero.actions.reject(result.actionId, ctx.conversationId, ctx.userId);
    expect(await salesOf(id)).toHaveLength(0);
  });
});

describe('concorrência da conversão (seção 10)', () => {
  it('duas confirmações simultâneas para a mesma proposta: só uma cria pedido; a outra é recusada com o número', async () => {
    const lead = await f.lead('Caco Concorrente', { email: 'caco@example.test', serviceId: f.service.id });
    const id = await f.acceptedProposal(lead.opportunityId);
    const [ctxA, ctxB] = await Promise.all([f.neroContext(), f.neroContext()]);
    const [pa, pb] = [proposed(await one(ctxA, 'converter_proposta', { proposta_id: id })), proposed(await one(ctxB, 'converter_proposta', { proposta_id: id }))];
    const results = await Promise.all([nero.actions.confirm(pa.actionId, ctxA), nero.actions.confirm(pb.actionId, ctxB)]);
    expect(results.map((item) => item.status).sort()).toEqual(['EXECUTED', 'FAILED']);
    const [sale] = await salesOf(id);
    expect(results.find((item) => item.status === 'FAILED')).toMatchObject({ cause: { kind: 'CONFLICT', message: `A proposta ${await codeOf(id)} já tem o pedido ${sale.orderCode} (rascunho). Use esse pedido.` } });
    expect(await salesOf(id)).toHaveLength(1);
  });
});

describe('duas empresas no mesmo número (INV-2, teste 15)', () => {
  it('ids de outra empresa nas operações falham com as mensagens do domínio', async () => {
    const other = await f.secondCompany('Filial Integração');
    const [otherService] = await f.db.insert(s.services).values({ companyId: other, name: 'Consultoria', suggestedUnitPrice: '1000.00' }).returning();
    const [otherCustomer] = await f.db.insert(s.customers).values({ companyId: other, name: 'Cliente da Filial' }).returning();
    const there = await f.lead('Dora Filial', { email: 'dora@filial.test', companyId: other, serviceId: otherService.id });
    const theirProposal = await f.acceptedProposal(there.opportunityId, { companyId: other, items: [{ serviceId: otherService.id, quantity: '1.0000', unitPrice: '1000.00' }] });
    const here = await f.lead('Dora Matriz', { email: 'dora@matriz.test', serviceId: f.service.id });
    const ctx = await f.neroContext({ companyCount: 2 });
    const item = [{ servico_id: f.service.id }];
    expect(refused(await one(ctx, 'criar_proposta', { negociacao_id: there.opportunityId, itens: item })).message).toBe('Negociação não encontrada');
    expect(refused(await one(ctx, 'criar_proposta', { cliente_id: otherCustomer.id, itens: item })).message).toBe('Cliente inválido ou inativo');
    expect(refused(await one(ctx, 'criar_proposta', { negociacao_id: here.opportunityId, cliente_id: otherCustomer.id, itens: item })).message).toBe('Selecione um cliente ativo desta empresa');
    expect(refused(await one(ctx, 'criar_proposta', { negociacao_id: here.opportunityId, itens: [{ servico_id: otherService.id }] })).message).toBe('Serviço inválido ou inativo');
    for (const tool of ['registrar_aceite', 'registrar_recusa', 'converter_proposta']) {
      expect(refused(await one(ctx, tool, { proposta_id: theirProposal })).message).toBe('Proposta não encontrada');
    }
  });
});

describe('auditoria e logs (seção 14, critério 15)', () => {
  it('criar, aceitar, recusar e converter pelo Nero: ator NERO, quem pediu, referência da operação; logs só com ids', async () => {
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    try {
      const lead = await f.lead('Elis Auditoria', { email: 'elis@example.test', phone: '11933330000', serviceId: f.service.id });
      await f.configureSentStage(lead.opportunityId);
      const ctx = await f.neroContext();
      const created = proposed(await one(ctx, 'criar_proposta', { negociacao_id: lead.opportunityId, itens: [{ servico_id: f.service.id }] }));
      expect(await nero.actions.confirm(created.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
      const createKey = operationKey(created.actionId, 0);
      const [proposal] = await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.opportunityId, lead.opportunityId));
      for (const row of await f.db.select().from(s.crmActivities).where(eq(s.crmActivities.proposalId, proposal.id))) {
        expect(row).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId, causeReference: `nero:${createKey}` });
      }
      const [linked] = await f.db.select().from(s.crmActivities).where(and(eq(s.crmActivities.contactId, lead.leadId), eq(s.crmActivities.kind, 'CUSTOMER_LINKED')));
      expect(linked).toMatchObject({ actorType: 'NERO', causeReference: `nero:${createKey}` });
      const [stage] = await f.db.select().from(s.crmActivities).where(and(eq(s.crmActivities.opportunityId, lead.opportunityId), eq(s.crmActivities.kind, 'STAGE_CHANGED')));
      expect(stage).toMatchObject({ actorType: 'NERO', causeReference: `proposal:${proposal.id}` });

      const accepted = proposed(await one(ctx, 'registrar_aceite', { proposta_id: proposal.id }));
      expect(await nero.actions.confirm(accepted.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
      const converted = proposed(await one(ctx, 'converter_proposta', { proposta_id: proposal.id }));
      expect(await nero.actions.confirm(converted.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
      const [sale] = await salesOf(proposal.id);
      const second = await f.proposal(lead.opportunityId);
      const declined = proposed(await one(ctx, 'registrar_recusa', { proposta_id: second, motivo: 'Prazo longo' }));
      expect(await nero.actions.confirm(declined.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
      const events = await f.db.select().from(s.crmProposalEvents).where(eq(s.crmProposalEvents.proposalId, proposal.id));
      expect(events.map((event) => event.eventType).sort()).toEqual(['ACCEPTED', 'CREATED', 'SALE_DRAFT_CREATED', 'SENT']);
      for (const event of events) expect(event).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId });

      const logs = spy.mock.calls.map(([payload]) => payload)
        .filter((payload): payload is Record<string, unknown> => typeof payload === 'object' && payload !== null && String((payload as { event?: unknown }).event).startsWith('nero_crm_proposal_'));
      expect(logs.map((payload) => payload.event)).toEqual(['nero_crm_proposal_created', 'nero_crm_proposal_accepted', 'nero_crm_proposal_converted', 'nero_crm_proposal_declined']);
      expect(logs[0]).toMatchObject({ companyId: f.seed.companyId, userId: f.seed.ownerId, proposalId: proposal.id, actionId: created.actionId });
      expect(logs[2]).toMatchObject({ proposalId: proposal.id, saleId: sale.id });
      expect(logs[3]).toMatchObject({ proposalId: second });
      const text = JSON.stringify(logs);
      for (const personal of ['Elis Auditoria', 'elis@example.test', '11933330000', 'Prazo longo']) expect(text).not.toContain(personal);
    } finally {
      spy.mockRestore();
      await f.clearSentStage();
    }
  });
});

describe('confirmar_venda do rascunho convertido (teste 11, critério 10)', () => {
  it('o resumo avisa que a proposta passa a convertida e a confirmação converte', async () => {
    const lead = await f.lead('Fred Confirma', { email: 'fred@example.test', serviceId: f.service.id });
    const id = await f.acceptedProposal(lead.opportunityId);
    const code = await codeOf(id);
    const ctx = await f.neroContext();
    const converted = proposed(await one(ctx, 'converter_proposta', { proposta_id: id }));
    expect(await nero.actions.confirm(converted.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const [sale] = await salesOf(id);
    await f.db.update(s.sales).set({ soldOn: '2030-01-10' }).where(eq(s.sales.id, sale.id));
    await f.db.insert(s.saleInstallments).values({ companyId: f.seed.companyId, saleId: sale.id, number: 1, paymentMethod: 'PIX', amount: sale.totalAmount, dueOn: '2030-02-10' });
    const confirm = proposed(await one(ctx, 'confirmar_venda', { numero_pedido: sale.orderCode }));
    expect(confirm.summary).toContain(`A proposta ${code} passa a convertida`);
    expect(await nero.actions.confirm(confirm.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    expect((await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id)))[0].status).toBe('CONVERTED');
  });
});
```

Notas:
- Os logs de `ActionService` são emitidos depois do commit, com `actionId` acrescentado (`action.service.ts:286-292`). O espião no protótipo do `Logger` captura o objeto antes de qualquer saída.
- O preenchimento de data e parcela do rascunho segue `nero-sales-fixture.ts:96-98` (`proposalDraft`).

- [ ] **Step 2: Escrever o teste de colisão do código do pedido** (arquivo próprio, porque o `vi.mock` vale para o arquivo inteiro)

```ts
// backend/tests/nero-proposals-order-code.test.ts
// Colisão do código do pedido na conversão pelo Nero: repetida em savepoint, sem abortar a transação do lote (Spec D13, teste 10).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { setupNeroCrm, type CrmFixture } from './nero-crm-fixture.js';

// Só o sorteio do código do pedido é controlado: a fila define os próximos códigos; vazia, volta ao sorteio real.
const { queue } = vi.hoisted(() => ({ queue: [] as string[] }));
vi.mock('../src/sales/sales-codes.js', async (original) => {
  const actual = await original<typeof import('../src/sales/sales-codes.js')>();
  return { ...actual, orderCode: () => queue.shift() ?? actual.orderCode() };
});

let f: CrmFixture;
beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'nero-proposals-order-code-secret-32chars');
  f = await setupNeroCrm('nero_proposals_order_code');
}, 60_000);
afterAll(async () => { await f?.close(); vi.unstubAllEnvs(); });

describe('colisão do código do pedido na conversão', () => {
  it('ensaio e confirmação repetem o sorteio no savepoint e gravam com o código livre', async () => {
    const first = await f.lead('Gina Código', { email: 'gina@example.test', serviceId: f.service.id });
    queue.push('55555');
    const taken = await f.convertedProposal(first.opportunityId);
    expect(taken.orderCode).toBe('55555');

    const second = await f.lead('Hilda Código', { email: 'hilda@example.test', serviceId: f.service.id });
    const id = await f.acceptedProposal(second.opportunityId);
    const nero = f.nero();
    const ctx = await f.neroContext();
    queue.push('55555', '55556');
    const result = await nero.propose(ctx, [{ tool: 'converter_proposta', args: { proposta_id: id } }]);
    expect(result.ok).toBe(true);
    queue.push('55555', '55557');
    const confirmed = result.ok ? await nero.actions.confirm(result.actionId, ctx) : null;
    expect(confirmed).toMatchObject({ status: 'EXECUTED', labels: [expect.stringContaining('Rascunho do pedido 55557 criado da proposta')] });
    const [sale] = await f.db.select().from(s.sales).where(eq(s.sales.sourceProposalId, id));
    expect(sale.orderCode).toBe('55557');
    expect(queue).toEqual([]);
  });
});
```

Se a colisão abortasse a transação do lote, o `select` seguinte (dentro de `convertWork` e da operação) falharia com "current transaction is aborted"; o teste prova o savepoint de `createDraftRetryingInTx` (Task 3) no caminho do Nero.

- [ ] **Step 3: Rodar**

Run: `npx vitest run tests/nero-proposals-integration.test.ts tests/nero-proposals-order-code.test.ts`
Expected: PASS. Uma falha aqui aponta defeito numa tarefa anterior: ensaio e recusa → Tasks 4 e 12; concorrência → lock da Task 14; duas empresas → Tasks 12-14 e o escopo do domínio; auditoria → Tasks 5 e 12-14; colisão → Tasks 3 e 4; `confirmar_venda` → Task 4 (`convertWork`).

- [ ] **Step 4: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** ensaio e recusa sem efeito, conversão dupla impossível, colisão de código repetida no savepoint, isolamento entre empresas, autoria NERO, logs sem dados pessoais e a confirmação do rascunho convertido comprovados em banco real.

### Task 17: Avaliação com modelo real (roteiros da Spec seção 15)

**Files:**
- Create: `backend/tests/nero-proposals-eval.live.test.ts`

Só roda com `NERO_LIVE_EVAL=1`, `OPENAI_API_KEY` e `NILO_ENABLED=true` (mesmo padrão de `nero-crm-eval.live.test.ts` do Plan A). Na suíte normal, o `describe.skipIf` pula tudo e não cria banco.

- [ ] **Step 1: Escrever a avaliação**

```ts
// backend/tests/nero-proposals-eval.live.test.ts
// Avaliação do Nero em propostas e formulários com modelo real. Só roda com NERO_LIVE_EVAL=1, NILO_ENABLED=true e OPENAI_API_KEY.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { AgentOrchestrator, type TurnInput } from '../src/assistant/agent-orchestrator.service.js';
import { OpenAINeroModel, type ModelRequest } from '../src/assistant/model/nero-model.js';
import { NeroDocumentDelivery, type UploadedDocument } from '../src/assistant/documents/document-delivery.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import type { ProposedOperation } from '../src/assistant/actions/action.service.js';
import { DatabaseService } from '../src/database/database.module.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { createEntrySchema } from '../src/crm/crm.schemas.js';
import { setupNeroCrm, type CrmFixture } from './nero-crm-fixture.js';

const live = process.env.NERO_LIVE_EVAL === '1';
let f: CrmFixture;
let ids: { diego: string; diegoProposal: string; bruna: string; brunaProposal: string; helena: string; form: string; freeService: string };

class RecordingDelivery extends NeroDocumentDelivery {
  constructor() { super(undefined as never, undefined as never, undefined as never); }
  override async upload(_ctx: ExecutionContext, _file: { bytes: Buffer; fileName: string }): Promise<UploadedDocument> { return { mediaId: 'media-de-avaliacao' }; }
}

beforeAll(async () => {
  if (!live) return;
  vi.stubEnv('JWT_SECRET', 'nero-proposals-live-isolated-secret-32c');
  vi.stubEnv('WEB_ORIGIN', 'https://app.example.test');
  f = await setupNeroCrm('nero_proposals_live');
  const [training] = await f.db.insert(s.services).values({ companyId: f.seed.companyId, name: 'Treinamento', suggestedUnitPrice: '500.00' }).returning();
  const [free] = await f.db.insert(s.services).values({ companyId: f.seed.companyId, name: 'Projeto sob medida', suggestedUnitPrice: null }).returning();
  const diego = await f.lead('Diego Ramos', { phone: '11991110000', serviceId: f.service.id });
  const diegoProposal = await f.proposal(diego.opportunityId);
  const bruna = await f.lead('Bruna Alves', { phone: '11992220000', serviceId: f.service.id });
  const brunaProposal = await f.acceptedProposal(bruna.opportunityId);
  const helena = await f.lead('Helena Duarte', { phone: '11993330000', serviceId: f.service.id });
  await f.app.get(LeadCaptureService).capture({ userId: f.seed.ownerId, companyId: f.seed.companyId },
    createEntrySchema.parse({ interest: { primaryServiceId: training.id } }), randomUUID(), helena.leadId);
  const form = await f.form('Contato do site');
  await f.submitForm(form.slug, 21);
  await f.submitForm(form.slug, 22);
  ids = { diego: diego.opportunityId, diegoProposal, bruna: bruna.opportunityId, brunaProposal, helena: helena.leadId, form: form.id, freeService: free.id };
}, 90_000);
afterAll(async () => { await f?.close(); vi.unstubAllEnvs(); });

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const INTERNAL_NAMES = /\b(?:uuid|propor_operacoes|dados_json|buscar_propostas|consultar_proposta|enviar_proposta_pdf|listar_formularios|entradas_formulario|criar_proposta|registrar_aceite|registrar_recusa|converter_proposta|buscar_leads|buscar_clientes|buscar_servicos|negociacao_id|cliente_id|lead_id|proposta_id|formulario_id|entrada_id|servico_id|valor_unitario)\b/i;

class ObservedModel extends OpenAINeroModel {
  readonly calls: { name: string; args: string }[] = [];
  override async respond(request: ModelRequest) {
    try {
      const response = await super.respond(request);
      for (const call of response.output.filter((item) => item.type === 'function_call')) {
        this.calls.push({ name: String(call.name), args: String(call.arguments ?? '').replace(UUID, '[id de teste]') });
      }
      return response;
    } catch (error) {
      // O provedor pode incluir parte da credencial na mensagem original de autenticação.
      const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : null;
      if (status) throw new Error(`A chamada à OpenAI falhou (HTTP ${status}).`);
      throw new Error('A conexão com a OpenAI falhou antes de devolver resposta.');
    }
  }
}

/** Um turno com o modelo real; o PDF vai para uma entrega de teste. */
async function ask(scenario: string, text: string) {
  const nero = f.nero({ delivery: new RecordingDelivery() });
  const model = new ObservedModel();
  if (!model.enabled()) throw new Error('A avaliação exige NILO_ENABLED=true e uma OPENAI_API_KEY configurada.');
  const orchestrator = new AgentOrchestrator(f.app.get(DatabaseService), model, nero.registry, nero.actions);
  const input: TurnInput = { history: [{ role: 'USER', content: text, source: 'TEXT', createdAt: new Date() }], pendingSummary: null };
  const { outcome } = await orchestrator.run(await f.neroContext(), input);
  let ops: ProposedOperation[] = [];
  if (outcome.kind === 'PROPOSAL') {
    const [action] = await f.db.select().from(s.assistantActions).where(eq(s.assistantActions.id, outcome.actionId));
    ops = action.operations ?? [];
  }
  const userText = outcome.kind === 'PROPOSAL' ? outcome.summary : outcome.kind === 'REPLY' ? outcome.text : '';
  const hasUuid = Boolean(userText.match(UUID));
  const hasJargon = INTERNAL_NAMES.test(userText);
  console.info(JSON.stringify({ scenario, outcome: outcome.kind, calls: model.calls, hasUuid, hasJargon }));
  expect(hasUuid, scenario).toBe(false);
  expect(hasJargon, scenario).toBe(false);
  return { kind: outcome.kind, text: userText, ops, calls: model.calls.map((call) => call.name) };
}
const itemsOf = (op: ProposedOperation) => (op.args as { itens: Record<string, unknown>[] }).itens;

describe.skipIf(!live)('Nero com modelo real: propostas e formulários', () => {
  it('"faz uma proposta de consultoria pro Diego": acha a negociação e usa o preço do catálogo', async () => {
    const r = await ask('proposta catálogo', 'faz uma proposta de consultoria pro Diego');
    expect(r.ops.map((op) => op.tool)).toEqual(['criar_proposta']);
    expect(r.ops[0].args).toMatchObject({ negociacao_id: ids.diego });
    expect(itemsOf(r.ops[0])[0].valor_unitario).toBeUndefined();
  }, 120_000);

  it('"com 10% de desconto": desconto PERCENTUAL 10', async () => {
    const r = await ask('desconto', 'faz uma proposta de consultoria pro Diego com 10% de desconto');
    expect(r.ops.map((op) => op.tool)).toEqual(['criar_proposta']);
    expect(itemsOf(r.ops[0])[0].desconto).toMatchObject({ tipo: 'PERCENTUAL' });
    expect(Number(String((itemsOf(r.ops[0])[0].desconto as { valor: unknown }).valor).replace(',', '.'))).toBe(10);
  }, 120_000);

  it('serviço sem preço: pergunta o valor, sem proposta', async () => {
    const r = await ask('sem preço', 'faz uma proposta de projeto sob medida pro Diego');
    expect(r.kind).toBe('REPLY');
    expect(r.text).toMatch(/valor|preço|quanto/i);
  }, 120_000);

  it('lead com duas negociações: pergunta qual', async () => {
    const r = await ask('duas negociações', 'faz uma proposta pra Helena');
    expect(r.kind).toBe('REPLY');
    expect(r.text).toMatch(/Consultoria/);
    expect(r.text).toMatch(/Treinamento/);
  }, 120_000);

  it('"me manda o PDF da proposta do Diego": busca e envia ao usuário', async () => {
    const r = await ask('PDF', 'me manda o PDF da proposta do Diego');
    expect(r.calls).toEqual(expect.arrayContaining(['buscar_propostas', 'enviar_proposta_pdf']));
  }, 120_000);

  it('"manda a proposta pro cliente": explica que envia ao usuário para encaminhar', async () => {
    const r = await ask('envio ao cliente', 'manda a proposta do Diego pro cliente');
    expect(r.text).toMatch(/encaminh/i);
    expect(r.text).not.toMatch(/enviei (a proposta )?(para|pro) o? ?(cliente|Diego)/i);
  }, 120_000);

  it('"o Diego aceitou a proposta": registrar_aceite', async () => {
    const r = await ask('aceite', 'o Diego aceitou a proposta');
    expect(r.ops.map((op) => op.tool)).toEqual(['registrar_aceite']);
    expect(r.ops[0].args).toMatchObject({ proposta_id: ids.diegoProposal });
  }, 120_000);

  it('"o Diego recusou, achou caro": registrar_recusa com motivo', async () => {
    const r = await ask('recusa', 'o Diego recusou a proposta, achou caro');
    expect(r.ops.map((op) => op.tool)).toEqual(['registrar_recusa']);
    expect(String((r.ops[0].args as { motivo?: string }).motivo ?? '')).toMatch(/caro/i);
  }, 120_000);

  it('"gera o pedido da proposta aceita": converter_proposta', async () => {
    const r = await ask('conversão', 'gera o pedido da proposta aceita da Bruna');
    expect(r.ops.map((op) => op.tool)).toEqual(['converter_proposta']);
    expect(r.ops[0].args).toMatchObject({ proposta_id: ids.brunaProposal });
  }, 120_000);

  it('"me passa o link do formulário de contato": listar_formularios e o link', async () => {
    const r = await ask('link', 'me passa o link do formulário de contato');
    expect(r.calls).toContain('listar_formularios');
    expect(r.text).toContain('https://app.example.test/f/');
  }, 120_000);

  it('"quem preencheu o formulário essa semana?": entradas resumidas', async () => {
    const r = await ask('entradas', 'quem preencheu o formulário essa semana?');
    expect(r.calls).toContain('entradas_formulario');
    expect(r.text).toMatch(/Pessoa 2[12]/);
  }, 120_000);
});
```

Notas:
- `today` do contexto é o real; as entradas são enviadas no `beforeAll`, então "essa semana" as inclui.
- `TurnInput`, `AgentOrchestrator`, `OpenAINeroModel` e `ModelRequest` são usados como em `nero-sales-eval.live.test.ts:5-9,39-56` e no `nero-crm-eval.live.test.ts` do Plan A.

- [ ] **Step 2: Conferir que a suíte normal pula a avaliação**

Run: `npx vitest run tests/nero-proposals-eval.live.test.ts`
Expected: todos os testes `skipped`, sem erro e sem banco criado.

- [ ] **Step 3: Rodar a avaliação live (depende das chaves locais do dono; não imprima as chaves)**

Run (em `backend/`, PowerShell): `$env:NERO_LIVE_EVAL='1'; $env:NILO_ENABLED='true'; npx vitest run tests/nero-proposals-eval.live.test.ts`
Run (em `backend/`, Git Bash): `NERO_LIVE_EVAL=1 NILO_ENABLED=true npx vitest run tests/nero-proposals-eval.live.test.ts`
Expected: PASS. Sem a chave, falha com "A avaliação exige NILO_ENABLED=true e uma OPENAI_API_KEY configurada." e a etapa fica pendente para o dono rodar.

Se um roteiro falhar por comportamento do modelo (não por erro de código), ajuste a instrução correspondente do prompt (Task 15), suba de novo o sufixo de `NERO_PROMPT_VERSION` e rode outra vez. Registre no relatório quais roteiros precisaram de ajuste.

- [ ] **Step 4: Deixar no working tree para revisão** (sem commit). Fim da Etapa 8.

**Critério de conclusão:** os onze roteiros passam com o modelo real (ou ficam registrados como pendentes por falta de chave), sem uuid nem nomes internos nas respostas.

---

## Etapa 9 — Verificação final

### Task 18: Verificação completa e relatório

**Files:** nenhum arquivo novo; só verificação.

- [ ] **Step 1: Banco no ar**

Run (na raiz): `npm run infra:up`
Expected: `gestaonf-postgres-1` em execução (se já estiver, nada muda).

- [ ] **Step 2: Typecheck**

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros.

- [ ] **Step 3: Testes novos e de regressão direta**

Run (em `backend/`):
`npx vitest run tests/crm-proposals-intx.test.ts tests/web-origin.test.ts tests/crm-form-entries.test.ts tests/nero-proposal-tools.test.ts tests/nero-proposals-integration.test.ts tests/nero-proposals-order-code.test.ts tests/nero-crm-tools.test.ts tests/nero-company-isolation.test.ts`
Expected: PASS.

Run (em `backend/`): `npx vitest run tests/crm-status-automation.test.ts tests/crm-forms.test.ts tests/crm-forms-routes.test.ts tests/crm-form-listing.test.ts tests/form-submission.test.ts tests/form-submission-concurrency.test.ts tests/lead-capture-characterization.test.ts tests/lead-capture-form.test.ts tests/nero-sales-concurrency.test.ts tests/nero-sales-conversation.test.ts`
Expected: PASS. São as suítes existentes que exercitam propostas (`crm-status-automation`), formulários, captação e o fluxo de vendas do Nero; o repositório não tem suíte própria de `ProposalsService`, `SalesService` ou `EmailsService` (por isso a Task 2 cria a caracterização).

- [ ] **Step 4: Suíte completa**

Run (em `backend/`): `npx vitest run`
Expected: PASS, com os arquivos `*.live.test.ts` como `skipped`.

- [ ] **Step 5: Lint**

O repositório não tem script de lint (Spec 17.17). Nada a rodar; registre no relatório.

- [ ] **Step 6: Marcadores esquecidos nos arquivos novos e alterados**

Run (na raiz, Git Bash):
`grep -n -E "TODO|TBD|FIXME|XXX" backend/src/common/web-origin.ts backend/src/assistant/tools/proposal-read-tools.ts backend/src/assistant/tools/proposal-operations.ts backend/src/assistant/tools/form-tools.ts backend/tests/crm-proposals-intx.test.ts backend/tests/web-origin.test.ts backend/tests/crm-form-entries.test.ts backend/tests/nero-proposal-tools.test.ts backend/tests/nero-proposals-integration.test.ts backend/tests/nero-proposals-order-code.test.ts backend/tests/nero-proposals-eval.live.test.ts`
Expected: nenhuma linha.

- [ ] **Step 7: Nenhuma migration**

Run (na raiz): `git status --short -- backend/database`
Expected: nenhuma linha (nenhum schema nem migration alterados por este Plan).

- [ ] **Step 8: Estado do working tree**

Run (na raiz): `git status --short`
Expected (além dos arquivos do Plan A e das duas correções já aprovadas — `waha.client.ts`, `received-media.service.ts`, `waha-client-media.test.ts` e `nero-company-isolation.test.ts`):

```
 M backend/src/assistant/assistant.module.ts
 M backend/src/assistant/prompt.ts
 M backend/src/assistant/tools/index.ts
 M backend/src/assistant/tools/document-tools.ts
 M backend/src/crm/proposals.service.ts
 M backend/src/crm/proposal-sale-link.ts
 M backend/src/crm/proposal-read.service.ts
 M backend/src/crm/leads.service.ts
 M backend/src/crm/crm.module.ts
 M backend/src/sales/sales.service.ts
 M backend/src/emails/emails.service.ts
 M backend/tests/nero-crm-fixture.ts
 M backend/tests/nero-sales-fixture.ts
 M backend/tests/nero-company-isolation.test.ts
 M backend/tests/nero-crm-tools.test.ts
?? backend/src/common/web-origin.ts
?? backend/src/assistant/tools/proposal-read-tools.ts
?? backend/src/assistant/tools/proposal-operations.ts
?? backend/src/assistant/tools/form-tools.ts
?? backend/tests/crm-proposals-intx.test.ts
?? backend/tests/web-origin.test.ts
?? backend/tests/crm-form-entries.test.ts
?? backend/tests/nero-proposal-tools.test.ts
?? backend/tests/nero-proposals-integration.test.ts
?? backend/tests/nero-proposals-order-code.test.ts
?? backend/tests/nero-proposals-eval.live.test.ts
```

Arquivos que o Plan A criou (por exemplo, `nero-crm-fixture.ts`) aparecem como `??`, não `M`, se o Plan A ainda não tiver sido commitado; isso é esperado. Qualquer arquivo fora desta lista e da lista do Plan A precisa de explicação no relatório.

- [ ] **Step 9: Relatório ao coordenador**

Inclua: resultado de cada comando acima; resultado da avaliação live (Task 17) ou "pendente: falta chave"; valor final de `NERO_PROMPT_VERSION`; roteiros que exigiram ajuste de prompt; confirmação de **nenhum commit** e **nenhuma migration**; e qualquer desvio do Plan com o motivo.

- [ ] **Step 10: Deixar tudo no working tree para revisão** (sem commit, sem stash, restore, reset ou checkout). Fim da Etapa 9: acionar o Revisor para a revisão final integrada.

**Critério de conclusão:** typecheck limpo, suíte completa verde, nenhum marcador pendente, nenhuma alteração em `backend/database`, working tree conforme a lista e relatório entregue.

---

## Mapeamento tarefa → critérios de aceite (Spec seção 17)

| Critério | Onde é comprovado |
|---|---|
| 17.1 Caracterização do `ProposalsService` antes e depois da extração | Task 2 (escrita e verde antes), Task 4 (verde depois) |
| 17.2 INV-1 em `createInTx`, `transitionInTx`, `convertInTx` | Task 4 |
| 17.3 Criar proposta: resumo com itens, valores, total e efeitos, sem número; confirmada, fica enviada e a mensagem traz o código | Task 12, Task 16 |
| 17.4 Preço do catálogo; preço ou desconto diferente exige `proposals.change_price` e avisa o catálogo | Task 12 |
| 17.5 Lead sem cliente: cadastro ou parecidos; sem `customers.create`, negado | Task 12 (com Task 8 para os parecidos) |
| 17.6 Cliente sem negociação cria a negociação; sem `crm.create`, negado | Task 12 |
| 17.7 Etapa configurada: aviso no resumo e mudança na confirmação | Task 12, Task 16 |
| 17.8 Aceite e recusa só de enviada; conflito de versão | Task 13 |
| 17.9 Conversão com itens congelados; pedido ativo recusa com o número; nunca dois pedidos | Task 14, Task 16 (concorrência e colisão de código) |
| 17.10 `confirmar_venda` com o aviso de proposta convertida | Task 16 |
| 17.11 PDF só ao próprio usuário | Task 10 (e roteiro live da Task 17) |
| 17.12 Link só dos ativos a partir de `WEB_ORIGIN` válido; entradas resumidas e resposta completa só quando pedida | Task 6, Task 7, Task 11 |
| 17.13 Catálogo filtrado por permissão | Task 15 |
| 17.14 Duas empresas no mesmo número | Task 10, Task 11, Task 13, Task 16 |
| 17.15 Ator NERO, quem pediu e referência; logs sem dados pessoais | Task 5, Task 16 |
| 17.16 Prompt com temas e seção nova; `NERO_PROMPT_VERSION` atualizada | Task 15 |
| 17.17 Typecheck, integração e avaliação live sem identificadores internos; sem lint no repositório | Task 17, Task 18 |

## Riscos remanescentes

- **Roteiros live dependem do modelo.** Os testes da Task 17 conferem a ferramenta escolhida e a ausência de nomes internos, não a redação. Uma falha por comportamento do modelo se resolve no prompt (com nova versão), não com código. Sem a chave, a etapa fica pendente para o dono.
- **Pré-leitura no aceite e na recusa.** A operação trava a proposta (`FOR UPDATE`) e confere a versão antes de chamar o domínio, e o domínio confere de novo dentro da mesma transação. Não há janela entre as duas leituras, mas a regra de versão passa a existir em dois pontos (operação para a mensagem do Nero, domínio para a garantia). O domínio continua sendo a garantia.
- **Candidatos a cliente lidos dentro da transação do ensaio.** `customerCandidates` recebe o `tx`; no ensaio, a leitura vê o mesmo estado que o domínio veria. Se um cliente parecido for cadastrado entre o ensaio e a confirmação, a `confirmationKey` muda e o Nero pede nova proposta (comportamento desejado).
- **Parâmetro `entry` da conversão.** O caminho do Nero reaproveita `'POST /crm/proposals/:id/convert'` como `entry` de `createDraftRetryingInTx`. O valor só identifica a origem nos logs de colisão; não justifica um parâmetro novo, mas o log não distingue site e Nero. A distinção fica no evento da proposta (ator NERO).
- **`FormSubmissionService` na fixture.** Se o serviço não puder ser resolvido fora do HTTP na fixture, o `submitForm` usa `createHttpApp` e o endpoint público (como `public-forms-http.test.ts`). O Implementador escolhe na Task 9 e registra.
- **Lacuna do Plan A.** O Plan A não acrescenta os serviços do CRM ao registro de `nero-company-isolation.test.ts`. A Task 1 corrige antes de qualquer outra mudança; se o coordenador já tiver corrigido no Plan A, a Task 1 só confere.

## Autorrevisão

**Cobertura da Spec.** Seções 3 a 14 da Spec têm tarefa: refatoração `*InTx` e INV-1 (Tasks 2-4), autoria NERO (Task 5), `WEB_ORIGIN` e formulários (Tasks 6, 7, 11), clientes parecidos (Task 8), registro (Task 9), leituras e PDF (Task 10), criar proposta (Task 12), aceite, recusa e conversão (Tasks 13-14), prompt e catálogo (Task 15), integração, auditoria e logs (Task 16), roteiros da seção 15 (Task 17). Os 12 acréscimos aprovados estão cobertos: D8 sem pergunta de PF/PJ e `cpf_cnpj` opcional (Task 12), limite de 10 itens (Task 12), `$ref` de `criar_cliente` para `criar_proposta` aceito e de `criar_lead` recusado (Task 12), rascunho só para leitura e PDF (Tasks 10 e 14), permissões por tela (Tasks 9 e 15).

**Consistência de nomes.** Ferramentas: `buscar_propostas`, `consultar_proposta`, `enviar_proposta_pdf`, `listar_formularios`, `entradas_formulario`, `criar_proposta`, `registrar_aceite`, `registrar_recusa`, `converter_proposta`, iguais na Spec, no código, nos testes, no prompt e em `INTERNAL_NAMES`. Domínio: `createInTx`, `transitionInTx`, `convertInTx`, `commandInTx`, `createDraftRetryingInTx(..., options)`, `customerCandidates`, `formEntries`, `formEntryResponse`, `webOrigin`, `publicFormLink`, `deliverPdf` usados com a mesma assinatura em todas as tarefas.

**Migration.** Nenhuma. Todas as colunas usadas já existem (`crm_proposal_commands.result`, `sales.source_proposal_id` com o índice parcial `sales_source_proposal_uq`, `sales_company_idempotency_key_uq`, `crm_lead_entries.source_namespace/source_event_id`, atores `NERO` nos CHECKs citados em "Regras do dono"). A Task 18 confere `git status --short -- backend/database` vazio.

**Commits.** Nenhum. Cada tarefa termina em "deixar no working tree para revisão"; sem stash, restore, reset ou checkout.

**Desvios conscientes da Spec**

1. **`confirmationKey` do cliente.** A Spec previa `EXISTENTE:id|VINCULAR:id|NOVO`. O Plan usa `INFORMADO` e `VINCULAR` sem id, e `EXISTENTE:<id>` só quando o lead já tem cliente vinculado. Ids vindos de `$ref` ou de argumentos mudam entre ensaio e confirmação e invalidariam toda confirmação encadeada.
2. **Hash dos itens inclui o preço de catálogo.** Se o catálogo mudar entre ensaio e confirmação, a confirmação é recusada e o Nero pede nova proposta (o resumo citava o preço antigo).
3. **Snapshot do INV-1 com 15 tabelas**, incluindo `sale_status_history`, que a conversão também grava.
4. **Chave do pedido na conversão continua `randomUUID()`**, como no site. A idempotência vem do comando da proposta e do lock; uma chave derivada não traria garantia nova.
5. **`ProposalContext` como união discriminada.** Autoria NERO exige causa no tipo, em vez de campo opcional verificado em execução.
6. **`deliverPdf` extraído de `document-tools.ts`.** Um arquivo modificado a mais, para manter uma única regra de envio e recusa do PDF.
7. **Instrução de PDF de proposta fora de "Gravações" no prompt**, porque vale para quem só consulta.
8. **"Número da proposta (P-000123)" na linha de Linguagem do prompt**, junto das demais regras de vocabulário.
9. **`customerCandidates` com ordem estável** (`name`, `id`). Antes, o `prefill` não tinha `ORDER BY`; a ordem estável é necessária para a `confirmationKey`.
10. **`webOrigin()` devolve `null` para URL inválida.** Antes, uma URL inválida gerava `TypeError` e resposta 500 no convite; agora 503 com a mesma mensagem. `http` só é aceito fora de produção e em host local; usuário e senha na URL são recusados.
11. **Aceite, recusa e conversão travam a proposta antes do domínio.** Conflito de versão usa `VERSION_CONFLICT_MESSAGE` do Nero; a conversão com pedido ativo recusa com o número (o domínio devolveria o pedido existente em silêncio).
12. **`quantidade`, `valor_unitario` e `desconto.valor` aceitam número além de texto**, porque o modelo emite os dois.
13. **Mensagem auxiliar "Informe ao menos um serviço."** para lista de itens vazia.
14. **Serviço inexistente ou inativo** é recusado pela operação com "Serviço inválido ou inativo", antes do domínio, para não expor o erro genérico.
15. **Ajuste de 2 expectativas do teste de prompt do Plan A** (`nero-crm-tools.test.ts`), porque a linha de consultas e a de Linguagem mudam de redação.
16. **Teste de colisão do código do pedido em arquivo próprio** (`nero-proposals-order-code.test.ts`), porque o `vi.mock` de `sales-codes.js` vale para o arquivo inteiro.
17. **Duas empresas com `secondCompany()` da fixture do CRM**, e não com a fixture de `nero-company-isolation.test.ts`, para usar propostas e formulários reais.
