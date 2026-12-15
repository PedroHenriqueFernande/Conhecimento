---
projeto: "[[GestãoNF]]"
tipo: plan
data: 2026-11-30
spec: "[[GestãoNF - Nero Vendas rascunho edição e datas - Spec]]"
---

# Nero Vendas: rascunho, edição e datas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pelo WhatsApp, o Nero passa a criar, alterar, confirmar e descartar rascunhos, alterar venda confirmada e mudar a data da venda e o vencimento. Toda gravação passa por resumo determinístico e confirmação, com as mesmas travas do site.

**Architecture:** As regras ficam no domínio:
- `SalesService` e `FinanceDatesService` ganham versões `*InTx`;
- os métodos HTTP viram invólucros dessas versões;
- `proposal-sale-link.ts` devolve o efeito no CRM.

No assistente:
- cinco operações `WriteOperation` novas usam `lockSaleForWrite` (proposta → venda) e a versão `sales.version`;
- um conversor puro (`sale-patch.ts`) transforma as mudanças pedidas na entrada completa do domínio;
- os textos de resumo ficam em `sale-summary.ts`.

**Tech Stack:** NestJS 12 + Fastify, Drizzle/PostgreSQL, zod, vitest com banco isolado por arquivo (`backend/tests/helpers/crm-test-env.ts`) e OpenAI Responses API (modelo simulado nos roteiros).

**Spec:** [[GestãoNF - Nero Vendas rascunho edição e datas - Spec]], aprovada em 30/11/2026. As seções são citadas como "Spec §x".

---

## Ordem global (Spec A e adendo da Fase 5)

| Ordem | Trabalho | Plan | Dependência |
|---|---|---|---|
| 1 | **Fase 5, Etapa 0: Retenção** | Plan B | Nenhuma. Pode rodar antes ou em paralelo com a Spec A, porque toca só `assistant/nero-retention.service.ts`, o worker de retenção e a migration `0056`. **Recomendado executar primeiro**, porque fecha uma lacuna de LGPD que já existe |
| 2 | Spec A, Etapa 1: domínio e infraestrutura | Este | — |
| 3 | Spec A, Etapa 2: `alterar_datas` | Este | Etapa 1 |
| 4 | Spec A, Etapa 3: rascunho | Este | Etapa 1 |
| 5 | Spec A, Etapa 4: `alterar_venda` | Este | Etapas 1 e 3 (`consultar_venda` com número do item) |
| 6 | Spec A, Etapa 5: CRM em cancelar, avaliação e documentação | Este | Etapas 1 a 4 |
| 7 | Fase 5, Etapas 1 a 3: arquivos, PDF, mídia e anexo | Plan B | Spec A completa (`lockSaleForWrite`, `OperationResult.logs`, `criar_rascunho`) e Etapa 0 |

Se a Etapa 0 rodar em paralelo com a Spec A, a única colisão possível é em `assistant.module.ts`. Releia o arquivo antes de editar.

## Convenções obrigatórias

- **Não commitar.** Toda tarefa termina em "Deixar no working tree (não commitar)". **Não usar** `git stash`, `git restore` nem `git reset`.
- O working tree pode ter alterações de outras funcionalidades. Não as reverta. **Releia cada arquivo antes de editar** e localize os trechos pelo conteúdo citado. Os números de linha são referência.
- **Testes temporários**, conforme `ArquivosMD/procedimento-padrao-testes.md`:
  - os arquivos `backend/tests/nero-sales-*.test.ts` são criados, executados e conferidos;
  - os de cada etapa são apagados na última tarefa da etapa, depois da aprovação do Revisor;
  - a fixture `backend/tests/nero-sales-fixture.ts` fica até a Task 5.5;
  - se aparecerem `test-results` ou `coverage`, apagar também.
- **Comandos**, na raiz `C:\Users\pedro\Documents\GitHub\GestaoNF`:
  - banco local: `npm run infra:up` (o `.env` da raiz tem `DATABASE_URL`);
  - um arquivo de teste: `npm run test -w @gestaonf/api -- tests/<arquivo>.test.ts`;
  - um caso: acrescente `-t "<nome>"`;
  - tipos: `npm run backend:typecheck`, `npm run permissions:typecheck`, `npm run frontend:typecheck`;
  - suíte: `npm run backend:test`.
- Texto de negação: "Você não tem permissão para realizar essa ação." (`PERMISSION_DENIED_MESSAGE`). O Nero recebe `NOT_ALLOWED_GUIDANCE`.

## Mapa de arquivos

**Backend: criar**
- `backend/src/assistant/tools/sale-summary.ts`: textos determinísticos de resumo de venda (linha da venda com compactação, linhas de CRM, diferenças).
- `backend/src/assistant/tools/sale-patch.ts`: conversor puro das mudanças pedidas para a entrada completa do domínio (Etapa 4).
- `backend/src/assistant/tools/sale-draft-operations.ts`: `criar_rascunho`, `confirmar_venda` e `descartar_rascunho` (Etapa 3).
- `backend/src/assistant/tools/sale-edit-operation.ts`: `alterar_venda` (Etapa 4).
- `backend/src/assistant/tools/date-operations.ts`: `alterar_datas` (Etapa 2).

**Backend: modificar**
- `backend/src/crm/proposal-sale-link.ts`: efeitos devolvidos.
- `backend/src/sales/sales.service.ts`: `getInTx`, `createDraftRetryingInTx`, `confirmDraftInTx`, `confirmationIssuesInTx`, `updateDraftInTx`, `updateConfirmedInTx`, `discardDraftInTx`; retornos de `confirmInTx` e `cancelInTx`.
- `backend/src/sales/sale-confirmation-rules.ts`: `installmentsSumMismatchMessage`.
- `backend/src/finance/finance-dates.service.ts` e `finance.module.ts`: `updateInTx` e exportação do serviço.
- `backend/src/assistant/tools/types.ts` e `actions/action.service.ts`: `OperationResult.logs`.
- `backend/src/assistant/tools/sale-support.ts`, `payment-operations.ts`, `sale-operations.ts`, `sales-tools.ts`, `index.ts`, `assistant.module.ts` e `prompt.ts`.
- `packages/permissions/src/catalog.ts`.
- `backend/src/support/help/financeiro.md`, `permissoes-e-acesso.md` e `portal-servicos.md`.
- `docs/superpowers/specs/2026-11-10-nero-agente-secretario-design.md` (seção 10).

**Testes temporários**
- `backend/tests/nero-sales-fixture.ts`
- `backend/tests/nero-sales-characterization.test.ts`
- `backend/tests/nero-sales-domain.test.ts`
- `backend/tests/nero-sales-infra.test.ts`
- `backend/tests/nero-sales-dates.test.ts`
- `backend/tests/nero-sales-drafts.test.ts`
- `backend/tests/nero-sales-patch.test.ts`
- `backend/tests/nero-sales-edit.test.ts`
- `backend/tests/nero-sales-concurrency.test.ts`
- `backend/tests/nero-sales-conversation.test.ts`
- `backend/tests/nero-sales-eval.live.test.ts`

---

## Etapa 1: Domínio e infraestrutura (Spec §4, §5)

### Task 1.1: Fixture temporária

**Files:**
- Create: `backend/tests/nero-sales-fixture.ts`

- [ ] **Step 1: Criar a fixture**

```ts
// TEMPORÁRIO (Plan Nero Vendas): apagar na Task 5.5.
import 'reflect-metadata';
import { Module, type INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import type { PermissionKey } from '@gestaonf/permissions';
import { createContext, createTestDatabase, seedCompany, seedMember, type TestDb } from './helpers/crm-test-env.js';
import { SalesModule } from '../src/sales/sales.module.js';
import { SalesService } from '../src/sales/sales.service.js';
import { SalesPaymentsService } from '../src/sales/sales-payments.service.js';
import { FinanceModule } from '../src/finance/finance.module.js';
import { FinanceDatesService } from '../src/finance/finance-dates.service.js';
import { FinanceReadService } from '../src/finance/finance-read.service.js';
import { CrmModule } from '../src/crm/crm.module.js';
import { ProposalsService } from '../src/crm/proposals.service.js';
import { createProposalSchema } from '../src/crm/proposal.schemas.js';
import { CustomersModule } from '../src/customers/customers.module.js';
import { CustomersService } from '../src/customers/customers.service.js';
import { ServicesModule } from '../src/services/services.module.js';
import { ServicesService } from '../src/services/services.service.js';
import { ReportsModule } from '../src/reports/reports.module.js';
import { ReportsReadService } from '../src/reports/reports-read.service.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';
import type { Actor } from '../src/permissions/actor.js';
import { DatabaseService } from '../src/database/database.module.js';
import { ActionService } from '../src/assistant/actions/action.service.js';
import { createToolRegistry } from '../src/assistant/tools/index.js';
import { loadExecutionContext, type ExecutionContext } from '../src/assistant/execution-context.js';
import type { CreateSaleInput } from '../src/sales/sales.schemas.js';

@Module({ imports: [SalesModule, FinanceModule, CrmModule, CustomersModule, ServicesModule, ReportsModule] })
class NeroSalesFeature {}

export type Fixture = Awaited<ReturnType<typeof setupNeroSales>>;

export async function setupNeroSales(prefix: string) {
  const database = await createTestDatabase(prefix);
  await database.migrate();
  const db: TestDb = database.db;
  const app: INestApplicationContext = await createContext(db, NeroSalesFeature);
  const seed = await seedCompany(db);
  const sales = app.get(SalesService), dates = app.get(FinanceDatesService), proposals = app.get(ProposalsService);
  const [customer] = await db.insert(s.customers).values({ companyId: seed.companyId, name: 'Roberto Lima' }).returning();
  const [service] = await db.insert(s.services).values({ companyId: seed.companyId, name: 'Consultoria', suggestedUnitPrice: '1000.00' }).returning();
  const [connection] = await db.insert(s.whatsappConnections).values({ metaAppId: 'app', messagingAccountId: 'waba', phoneNumberId: `pn-${randomUUID()}`, displayPhoneNumber: '+5500000000000' }).returning();

  async function actor(userId = seed.ownerId): Promise<Actor> {
    const resolved = await resolveActor(db, userId, seed.companyId);
    if (!resolved) throw new Error('Usuário sem acesso à empresa de teste');
    return resolved;
  }
  const member = (permissions: PermissionKey[]) => seedMember(db, seed, 'COLLABORATOR', permissions);
  const input = (over: Partial<CreateSaleInput> = {}): CreateSaleInput => ({
    customerId: customer.id, soldOn: '2030-01-10',
    items: [{ serviceId: service.id, quantity: '1.0000', unitPrice: '1000.00', discountAmount: '0.00' }],
    installments: [{ paymentMethod: 'PIX', amount: '1000.00', dueOn: '2030-02-10' }], ...over,
  });
  async function draft(over: Partial<CreateSaleInput> = {}, userId = seed.ownerId) {
    return sales.create(await actor(userId), randomUUID(), input(over), 'test:create');
  }
  async function confirmed(over: Partial<CreateSaleInput> = {}) {
    const created = await draft(over);
    return sales.confirm(await actor(), created.id, { expectedVersion: created.version, initialReceipts: [] }, 'test:confirm');
  }
  async function row(saleId: string) {
    const [sale] = await db.select().from(s.sales).where(eq(s.sales.id, saleId));
    return sale;
  }
  /** Rascunho vindo de proposta aceita (negociação criada junto). Devolve venda, proposta e negociação. */
  async function proposalDraft() {
    const ctx = { userId: seed.ownerId, companyId: seed.companyId };
    const created = await proposals.create(ctx, createProposalSchema.parse({ customerId: customer.id, createOpportunity: true,
      items: [{ serviceId: service.id, quantity: '1.0000', unitPrice: '1000.00' }] }), randomUUID());
    const proposalId = String(created.proposalId);
    const [issued] = await db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
    await proposals.transition(ctx, proposalId, 'accept', { expectedVersion: issued.version }, randomUUID());
    const [accepted] = await db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
    const converted = await proposals.convert(ctx, proposalId, { expectedVersion: accepted.version }, randomUUID(), await actor());
    const saleId = String(converted.saleId);
    const sale = await row(saleId);
    await db.update(s.sales).set({ soldOn: '2030-01-10' }).where(eq(s.sales.id, saleId));
    await db.insert(s.saleInstallments).values({ companyId: seed.companyId, saleId, number: 1, paymentMethod: 'PIX', amount: sale.totalAmount, dueOn: '2030-02-10' });
    return { saleId, proposalId, opportunityId: accepted.opportunityId };
  }
  /** Contexto de execução do Nero com conversa, execução e evento reais (FKs de assistant_actions). */
  async function neroContext(userId = seed.ownerId): Promise<ExecutionContext> {
    const [link] = await db.insert(s.whatsappLinks).values({ connectionId: connection.id, userId, senderId: `55${Math.floor(Math.random() * 1e11)}` }).returning();
    const [event] = await db.insert(s.whatsappInboxEvents).values({ connectionId: connection.id, providerMessageId: randomUUID(), senderId: link.senderId, eventType: 'MESSAGE', messageType: 'text', messageText: 'teste', payload: {} }).returning();
    const [run] = await db.insert(s.assistantRuns).values({ inboxEventId: event.id, linkId: link.id, companyId: seed.companyId, userId, model: 'test' }).returning();
    const [conversation] = await db.insert(s.neroConversations).values({ linkId: link.id, userId }).returning();
    const ctx = await loadExecutionContext(db, { channel: 'WHATSAPP', userId, companyId: seed.companyId, companyLinkId: randomUUID(), companyName: 'Empresa de teste',
      companyCount: 1, linkId: link.id, conversationId: conversation.id, runId: run.id });
    if (!ctx) throw new Error('Contexto do Nero indisponível');
    return ctx;
  }
  function nero() {
    const registry = createToolRegistry({ db } as unknown as DatabaseService, {
      customers: app.get(CustomersService), services: app.get(ServicesService), sales, payments: app.get(SalesPaymentsService),
      finance: app.get(FinanceReadService), reports: app.get(ReportsReadService),
    });
    return { registry, actions: new ActionService({ db } as unknown as DatabaseService, registry) };
  }
  return { db, app, seed, sales, dates, proposals, customer, service, actor, member, input, draft, confirmed, row, proposalDraft, neroContext, nero,
    async close() { await app.close(); await database.drop(); } };
}
```

- [ ] **Step 2: Conferir os tipos**

Run: `npm run backend:typecheck`
Expected: sem erros em `tests/nero-sales-fixture.ts`. Se `proposals.create`, `transition` ou `convert` tiverem outra assinatura, ajuste a chamada pelo uso em `backend/tests/crm-status-automation.test.ts:79-91`, que está correto no código atual.

- [ ] **Step 3: Deixar no working tree (não commitar).**

### Task 1.2: Caracterização do domínio (antes de refatorar)

**Files:**
- Create: `backend/tests/nero-sales-characterization.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
// TEMPORÁRIO: caracteriza o comportamento atual antes da Etapa 1. Apagar na Task 1.9.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

let f: Fixture;
beforeAll(async () => { f = await setupNeroSales('nero_char'); }, 60_000);
afterAll(async () => { await f?.close(); });

describe('caracterização: vendas', () => {
  it('update de rascunho substitui itens e parcelas, apaga OS ausente e incrementa a versão', async () => {
    const draft = await f.draft({ workOrderNumber: 'OS-1', notes: 'obs' });
    const updated = await f.sales.update(await f.actor(), draft.id, { ...f.input({ items: [{ serviceId: f.service.id, quantity: '2.0000', unitPrice: '1000.00', discountAmount: '0.00' }], installments: [] }), expectedVersion: draft.version }, 'test');
    expect(updated.version).toBe(draft.version + 1);
    expect(updated.items).toHaveLength(1);
    expect(updated.items[0].quantity).toBe('2.0000');
    expect(updated.installments).toHaveLength(0);
    expect(updated.workOrderNumber).toBeNull();
    expect(updated.notes).toBeNull();
  });

  it('update de rascunho com versão antiga dá VERSION_CONFLICT', async () => {
    const draft = await f.draft();
    await expect(f.sales.update(await f.actor(), draft.id, { ...f.input(), expectedVersion: draft.version + 5 }, 'test')).rejects.toMatchObject({ response: { code: 'VERSION_CONFLICT' } });
  });

  it('updateConfirmed preserva o paycode da parcela mantida e incrementa a versão', async () => {
    const sale = await f.confirmed();
    const part = sale.installments[0];
    const updated = await f.sales.updateConfirmed(await f.actor(), sale.id, {
      customerId: sale.customerId, soldOn: '2030-01-11', fiscalSeriesId: sale.fiscalSeriesId,
      items: [{ id: sale.items[0].id, serviceId: f.service.id, quantity: '1.0000', unitPrice: '1000.00', discountAmount: '0.00' }],
      installments: [{ id: part.id, paymentMethod: 'PIX', amount: '1000.00', dueOn: '2030-02-15' }], expectedVersion: sale.version,
    }, 'test');
    expect(updated.version).toBe(sale.version + 1);
    expect(updated.installments[0].paycode).toBe(part.paycode);
    expect(updated.installments[0].dueOn).toBe('2030-02-15');
  });

  it('updateConfirmed com soma divergente é recusado com mensagem de soma', async () => {
    const sale = await f.confirmed();
    await expect(f.sales.updateConfirmed(await f.actor(), sale.id, {
      customerId: sale.customerId, soldOn: '2030-01-10', fiscalSeriesId: sale.fiscalSeriesId,
      items: [{ id: sale.items[0].id, serviceId: f.service.id, quantity: '1.0000', unitPrice: '1000.00', discountAmount: '0.00' }],
      installments: [{ id: sale.installments[0].id, paymentMethod: 'PIX', amount: '900.00', dueOn: '2030-02-10' }], expectedVersion: sale.version,
    }, 'test')).rejects.toThrow(/soma/i);
  });

  it('confirmar rascunho de proposta converte a proposta e ganha a negociação', async () => {
    const { saleId, proposalId, opportunityId } = await f.proposalDraft();
    const sale = await f.row(saleId);
    await f.sales.confirm(await f.actor(), saleId, { expectedVersion: sale.version, initialReceipts: [] }, 'test');
    const [proposal] = await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
    const [opportunity] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, opportunityId));
    expect(proposal.status).toBe('CONVERTED');
    expect(opportunity.commercialStatus).toBe('WON');
  });

  it('cancelar venda de proposta reabre a proposta e reverte o ganho automático', async () => {
    const { saleId, proposalId, opportunityId } = await f.proposalDraft();
    const draft = await f.row(saleId);
    await f.sales.confirm(await f.actor(), saleId, { expectedVersion: draft.version, initialReceipts: [] }, 'test');
    const confirmed = await f.row(saleId);
    await f.sales.cancel(f.seed.companyId, saleId, f.seed.ownerId, confirmed.version, 'Cliente desistiu');
    const [proposal] = await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
    const [opportunity] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, opportunityId));
    expect(proposal.status).toBe('ACCEPTED');
    expect(opportunity.commercialStatus).toBe('QUALIFIED');
  });

  it('descartar apaga o rascunho e marca o número como descartado', async () => {
    const draft = await f.draft();
    await f.sales.discardDraft(await f.actor(), draft.id, draft.version, 'test');
    expect(await f.row(draft.id)).toBeUndefined();
    const [code] = await f.db.select().from(s.saleOrderCodes).where(and(eq(s.saleOrderCodes.companyId, f.seed.companyId), eq(s.saleOrderCodes.orderCode, draft.orderCode)));
    expect(code.discardedAt).not.toBeNull();
  });

  it('descartar rascunho de outra pessoa sem sales.delete é negado', async () => {
    const author = await f.member(['sales.access', 'sales.create', 'customers.access', 'services.access']);
    const other = await f.member(['sales.access', 'sales.create', 'customers.access', 'services.access']);
    const draft = await f.draft({}, author);
    await expect(f.sales.discardDraft(await f.actor(other), draft.id, draft.version, 'test')).rejects.toThrow('Você não tem permissão para realizar essa ação.');
  });

  it('FinanceDatesService.update muda data da venda e vencimento e incrementa a versão', async () => {
    const sale = await f.confirmed();
    await f.dates.update(await f.actor(), sale.id, sale.installments[0].id, { expectedVersion: sale.version, soldOn: '2030-01-12', dueOn: '2030-03-01' }, 'test');
    const after = await f.row(sale.id);
    expect(after.soldOn).toBe('2030-01-12');
    expect(after.version).toBe(sale.version + 1);
    const [part] = await f.db.select().from(s.saleInstallments).where(eq(s.saleInstallments.id, sale.installments[0].id));
    expect(part.dueOn).toBe('2030-03-01');
  });
});
```

- [ ] **Step 2: Rodar contra o código atual**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-characterization.test.ts`
Expected: PASS nos 9 testes. Se algum falhar, **não ajuste o código de produção**: corrija o teste até ele refletir o comportamento atual e registre a divergência para o Revisor.

- [ ] **Step 3: Deixar no working tree (não commitar).**

### Task 1.3: Efeito no CRM devolvido (Spec §4, D-N11)

**Files:**
- Modify: `backend/src/crm/proposal-sale-link.ts` (`markProposalSaleConfirmedInTx` :57-82, `revertProposalConversionInTx` :110-136)
- Modify: `backend/src/sales/sales.service.ts` (`confirmInTx` :463-511, `cancelInTx` :530-547)
- Test: `backend/tests/nero-sales-domain.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
// TEMPORÁRIO: domínio da Etapa 1. Apagar na Task 1.9.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import type { SalesTx } from '../src/sales/sales.service.js';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

let f: Fixture;
beforeAll(async () => { f = await setupNeroSales('nero_domain'); }, 60_000);
afterAll(async () => { await f?.close(); });
const inTx = <T>(work: (tx: SalesTx) => Promise<T>) => f.db.transaction((tx) => work(tx as unknown as SalesTx));

describe('efeito no CRM', () => {
  it('confirmInTx devolve proposta convertida e ganho; cancelInTx devolve reversão', async () => {
    const { saleId } = await f.proposalDraft();
    const draft = await f.row(saleId);
    const confirmed = await inTx(async (tx) => f.sales.confirmInTx(tx, await f.actor(), saleId, { expectedVersion: draft.version, initialReceipts: [] }, 'test'));
    expect(confirmed.crm).toEqual({ proposalCode: expect.stringMatching(/^P-\d{6}$/), opportunityWon: true });
    const sale = await f.row(saleId);
    const canceled = await inTx((tx) => f.sales.cancelInTx(tx, f.seed.companyId, saleId, f.seed.ownerId, sale.version, 'Desistiu'));
    expect(canceled.crm).toEqual({ proposalCode: confirmed.crm!.proposalCode, opportunityReverted: true });
  });

  it('venda sem proposta não tem efeito no CRM', async () => {
    const draft = await f.draft();
    const result = await inTx(async (tx) => f.sales.confirmInTx(tx, await f.actor(), draft.id, { expectedVersion: draft.version, initialReceipts: [] }, 'test'));
    expect(result.crm).toBeNull();
  });

  it('com a automação de ganho desligada, opportunityWon é falso', async () => {
    await f.db.insert(s.crmSettings).values({ companyId: f.seed.companyId, winOpportunityOnProposalConversion: false })
      .onConflictDoUpdate({ target: s.crmSettings.companyId, set: { winOpportunityOnProposalConversion: false } });
    const { saleId } = await f.proposalDraft();
    const draft = await f.row(saleId);
    const result = await inTx(async (tx) => f.sales.confirmInTx(tx, await f.actor(), saleId, { expectedVersion: draft.version, initialReceipts: [] }, 'test'));
    expect(result.crm?.opportunityWon).toBe(false);
    await f.db.update(s.crmSettings).set({ winOpportunityOnProposalConversion: true }).where(eq(s.crmSettings.companyId, f.seed.companyId));
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-domain.test.ts`
Expected: FAIL, porque `confirmed.crm` é `undefined` (os métodos devolvem `void`). Se `crmSettings` exigir outra coluna obrigatória, confira `export const crmSettings` em `backend/database/src/schema.ts` e inclua o valor padrão no `values`.

- [ ] **Step 3: Implementar em `proposal-sale-link.ts`**

Acrescentar os tipos depois de `type LinkedSale`:

```ts
export type SaleConfirmedCrmEffect = { proposalCode: string; opportunityWon: boolean };
export type SaleCanceledCrmEffect = { proposalCode: string; opportunityReverted: boolean };
```

Em `markProposalSaleConfirmedInTx`:
- trocar a assinatura para `: Promise<SaleConfirmedCrmEffect | null>`;
- trocar o retorno antecipado por `if (proposal.status !== 'ACCEPTED') return null;`;
- declarar `let opportunityWon = false;` antes do bloco de `settings`;
- dentro de `if (opportunity.commercialStatus !== 'WON') { … }`, depois do insert da atividade, acrescentar `opportunityWon = true;`;
- depois de `recordProposalEventInTx(...)`, no fim da função, acrescentar `return { proposalCode: proposalCode(proposal.proposalNumber), opportunityWon };`.

Em `revertProposalConversionInTx`:
- trocar a assinatura para `: Promise<SaleCanceledCrmEffect | null>`;
- trocar o retorno antecipado por `if (proposal.status !== 'CONVERTED') return null;`;
- depois de `recordProposalEventInTx(... 'CONVERSION_REVERTED' ...)`, declarar `const effect = { proposalCode: proposalCode(proposal.proposalNumber), opportunityReverted: false };`;
- trocar os três `return;` seguintes por `return effect;`;
- no fim, depois do insert da atividade `sale-cancel:`, acrescentar `return { ...effect, opportunityReverted: true };`.

- [ ] **Step 4: Implementar em `sales.service.ts`**

Importar os tipos: `import { …, type SaleCanceledCrmEffect, type SaleConfirmedCrmEffect } from '../crm/proposal-sale-link.js';`.

Em `confirmInTx`, trocar a assinatura para `: Promise<{ crm: SaleConfirmedCrmEffect | null }>` e a última linha por:

```ts
    const crm = proposal ? await markProposalSaleConfirmedInTx(tx, actor, proposal, { saleId: id, orderCode: sale.orderCode }) : null;
    return { crm };
```

Em `cancelInTx`, trocar a assinatura para `: Promise<{ crm: SaleCanceledCrmEffect | null }>` e a última linha por:

```ts
    const crm = proposal ? await revertProposalConversionInTx(tx, { companyId, userId }, proposal, { saleId: id, orderCode: sale.orderCode }, reason) : null;
    return { crm };
```

`confirm` e `cancel` continuam ignorando o retorno.

- [ ] **Step 5: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-domain.test.ts` e `npm run test -w @gestaonf/api -- tests/nero-sales-characterization.test.ts`
Expected: PASS nos dois.

- [ ] **Step 6: Deixar no working tree (não commitar).**

### Task 1.4: Leitura, criação, confirmação e pendências em transação

**Files:**
- Modify: `backend/src/sales/sales.service.ts` (`createConfirmedInTx` :201-223, `readDetail` :278, `confirmInTx` :463-511)
- Test: `backend/tests/nero-sales-domain.test.ts`

- [ ] **Step 1: Testes que falham** (acrescentar ao arquivo)

```ts
describe('InTx de leitura e confirmação', () => {
  it('createDraftRetryingInTx cria rascunho; confirmDraftInTx confirma com o recebimento inicial gravado', async () => {
    const actor = await f.actor();
    const saleId = await inTx(async (tx) => {
      const sale = await f.sales.createDraftRetryingInTx(tx, actor, crypto.randomUUID(), f.input({ installments: [{ paymentMethod: 'PIX', amount: '1000.00', receivedOn: '2030-01-10' }] }), 'test');
      await f.sales.confirmDraftInTx(tx, actor, sale.id, sale.version, 'test');
      return sale.id;
    });
    const detail = await f.sales.get(f.seed.companyId, saleId);
    expect(detail.status).toBe('CONFIRMED');
    expect(detail.installments[0].paymentStatus).toBe('PAID');
  });

  it('confirmationIssuesInTx lista pendências do rascunho sem data e sem parcelas', async () => {
    const draft = await f.draft({ soldOn: null, installments: [] });
    const issues = await inTx((tx) => f.sales.confirmationIssuesInTx(tx, f.seed.companyId, draft.id));
    expect(issues.map((issue) => issue.code)).toEqual(['SOLD_ON_REQUIRED', 'INSTALLMENTS_REQUIRED']);
  });

  it('getInTx lê o detalhe dentro da transação', async () => {
    const draft = await f.draft();
    const detail = await inTx((tx) => f.sales.getInTx(tx, f.seed.companyId, draft.id));
    expect(detail.orderCode).toBe(draft.orderCode);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-domain.test.ts -t "InTx de leitura"`
Expected: FAIL com "createDraftRetryingInTx is not a function".

- [ ] **Step 3: Implementar**

Antes da classe:

```ts
export type SaleDetail = Awaited<ReturnType<SalesService['getInTx']>>;
```

Logo depois de `get`, o método público `getInTx`:

```ts
  /** Detalhe lido na transação recebida (operações do assistente). */
  getInTx(tx: SalesTx, companyId: string, id: string) { return this.readDetail(tx, companyId, id); }
```

Extraídos de `createConfirmedInTx`:

```ts
  /** Cria o rascunho na transação recebida; colisão de número é repetida em savepoint, sem abortar a transação externa. */
  async createDraftRetryingInTx(tx: SalesTx, actor: Actor, key: string, rawInput: CreateSaleInput, entry: string) {
    const input = createSaleSchema.parse(rawInput);
    const requestHash = createHash('sha256').update(JSON.stringify({ userId: actor.userId, input })).digest('hex');
    for (let attempt = 0; attempt < 16; attempt++) {
      try {
        return await tx.transaction((savepoint) => this.createDraftInTx(savepoint, actor, key, input, { requestHash }, entry));
      } catch (error) {
        if (!isUniqueViolation(error) || constraintName(error) !== ORDER_CODE_TAKEN) throw error;
      }
    }
    throw new ConflictException('Não foi possível reservar um código de pedido; tente novamente');
  }

  /** Confirma o rascunho com o recebimento inicial de cada parcela marcada como já recebida (Portal e Nero enviam o mesmo). */
  async confirmDraftInTx(tx: SalesTx, actor: Actor, id: string, expectedVersion: number, entry: string) {
    const parts = await tx.select().from(saleInstallments).where(and(eq(saleInstallments.companyId, actor.companyId), eq(saleInstallments.saleId, id))).orderBy(saleInstallments.number);
    const initialReceipts = parts.filter((part) => part.initialReceivedOn).map((part) => ({ installmentId: part.id, amount: part.amount,
      paymentMethod: part.paymentMethod as ConfirmSaleInput['initialReceipts'][number]['paymentMethod'], receivedOn: part.initialReceivedOn! }));
    return this.confirmInTx(tx, actor, id, { expectedVersion, initialReceipts }, entry);
  }
```

`createConfirmedInTx` passa a:

```ts
  async createConfirmedInTx(tx: SalesTx, actor: Actor, key: string, rawInput: CreateSaleInput, entry: string) {
    const { companyId } = actor;
    const sale = await this.createDraftRetryingInTx(tx, actor, key, rawInput, entry);
    await this.confirmDraftInTx(tx, actor, sale.id, sale.version, entry);
    const [confirmed] = await tx.select().from(sales).where(eq(sales.id, sale.id)).limit(1);
    // Lidas de novo depois da confirmação: só então as parcelas têm o paycode gravado.
    const installments = await tx.select().from(saleInstallments).where(and(eq(saleInstallments.companyId, companyId), eq(saleInstallments.saleId, sale.id))).orderBy(saleInstallments.number);
    const items = await tx.select().from(saleItems).where(and(eq(saleItems.companyId, companyId), eq(saleItems.saleId, sale.id))).orderBy(saleItems.position);
    return { sale: confirmed, items, installments };
  }
```

Os fatos da confirmação passam a ser montados num lugar só. O novo método privado recebe o trecho atual de `confirmInTx` que lê cliente, itens, parcelas e serviços ativos:

```ts
  private async confirmationFactsInTx(tx: SalesTx, companyId: string, sale: typeof sales.$inferSelect, initialReceipts: ConfirmSaleInput['initialReceipts']) {
    const [customer] = await tx.select().from(customers).where(and(eq(customers.companyId, companyId), eq(customers.id, sale.customerId))).limit(1);
    const items = await tx.select().from(saleItems).where(and(eq(saleItems.companyId, companyId), eq(saleItems.saleId, sale.id))).orderBy(saleItems.position);
    const installments = await tx.select().from(saleInstallments).where(and(eq(saleInstallments.companyId, companyId), eq(saleInstallments.saleId, sale.id))).orderBy(saleInstallments.number);
    const serviceIds = [...new Set(items.map(item => item.serviceId))];
    const activeServices = serviceIds.length ? await tx.select({ id: services.id }).from(services)
      .where(and(eq(services.companyId, companyId), eq(services.status, 'ACTIVE'), inArray(services.id, serviceIds))) : [];
    const activeServiceIds = new Set(activeServices.map(service => service.id));
    const issues = confirmationIssues({
      customerActive: customer?.status === 'ACTIVE', soldOn: sale.soldOn,
      totals: { subtotalAmount: sale.subtotalAmount, discountAmount: sale.discountAmount, totalAmount: sale.totalAmount },
      items: items.map(item => ({ serviceActive: activeServiceIds.has(item.serviceId), serviceName: item.serviceNameSnapshot,
        quantity: item.quantity, unitPrice: item.unitPrice, discountAmount: item.discountAmount, grossAmount: item.grossAmount, totalAmount: item.totalAmount })),
      installments: installments.map(part => ({ id: part.id, amount: part.amount, initialReceivedOn: part.initialReceivedOn })),
      initialReceipts,
    });
    return { customer, installments, issues };
  }

  /** Pendências que impedem confirmar o rascunho, com os recebimentos iniciais deduzidos das parcelas gravadas. */
  async confirmationIssuesInTx(tx: SalesTx, companyId: string, id: string) {
    const [sale] = await tx.select().from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).limit(1);
    if (!sale) throw new NotFoundException('Pedido não encontrado');
    const parts = await tx.select().from(saleInstallments).where(and(eq(saleInstallments.companyId, companyId), eq(saleInstallments.saleId, id)));
    const receipts = parts.filter((part) => part.initialReceivedOn).map((part) => ({ installmentId: part.id, amount: part.amount, paymentMethod: part.paymentMethod as ConfirmSaleInput['initialReceipts'][number]['paymentMethod'], receivedOn: part.initialReceivedOn! }));
    return (await this.confirmationFactsInTx(tx, companyId, sale, receipts)).issues;
  }
```

Em `confirmInTx`, trocar o trecho que vai de `const [customer] = …` até `const issues = confirmationIssues({…});` por:

```ts
    const { customer, installments, issues } = await this.confirmationFactsInTx(tx, companyId, sale, input.initialReceipts);
```

O restante de `confirmInTx` (`if (issues.length || !customer)`, `paycodes` e o que vem depois) continua igual.

- [ ] **Step 4: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-domain.test.ts` e `npm run test -w @gestaonf/api -- tests/nero-sales-characterization.test.ts`
Expected: PASS nos dois.

- [ ] **Step 5: Deixar no working tree (não commitar).**

### Task 1.5: Edição e descarte em transação (D-N7, D-N14, D-N16)

**Files:**
- Modify: `backend/src/sales/sale-confirmation-rules.ts`
- Modify: `backend/src/sales/sales.service.ts` (`update` :314-346, `updateConfirmed` :348-460, `discardDraft` :555-593)
- Test: `backend/tests/nero-sales-domain.test.ts`

- [ ] **Step 1: Testes que falham**

```ts
describe('edição e descarte em transação', () => {
  it('updateDraftInTx exige sales.create no domínio', async () => {
    const draft = await f.draft();
    const reader = await f.member(['sales.access']);
    await expect(inTx(async (tx) => f.sales.updateDraftInTx(tx, await f.actor(reader), draft.id, { ...f.input(), expectedVersion: draft.version }, 'test')))
      .rejects.toThrow('Você não tem permissão para realizar essa ação.');
  });

  it('updateConfirmedInTx dá a mensagem de soma com valores', async () => {
    const sale = await f.confirmed();
    await expect(inTx(async (tx) => f.sales.updateConfirmedInTx(tx, await f.actor(), sale.id, {
      customerId: sale.customerId, soldOn: '2030-01-10', fiscalSeriesId: sale.fiscalSeriesId,
      items: [{ id: sale.items[0].id, serviceId: f.service.id, quantity: '1.0000', unitPrice: '1000.00', discountAmount: '0.00' }],
      installments: [{ id: sale.installments[0].id, paymentMethod: 'PIX', amount: '900.00', dueOn: '2030-02-10' }], expectedVersion: sale.version,
    }, 'test'))).rejects.toThrow('A soma das formas de pagamento (R$ 900,00) precisa ser igual ao total (R$ 1.000,00).');
  });

  it('discardDraftInTx devolve o payload do log e não loga sozinho', async () => {
    const draft = await f.draft();
    const result = await inTx(async (tx) => f.sales.discardDraftInTx(tx, await f.actor(), draft.id, draft.version, 'test'));
    expect(result.log).toEqual({ event: 'sale_draft_discarded', companyId: f.seed.companyId, saleId: draft.id, orderCode: draft.orderCode, userId: f.seed.ownerId, sourceProposalId: null });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-domain.test.ts -t "edição e descarte"`
Expected: FAIL com "updateDraftInTx is not a function".

- [ ] **Step 3: Mensagem de soma única.** Em `sale-confirmation-rules.ts`, depois de `brl`:

```ts
/** Texto único da soma das parcelas divergente (confirmação e edição de venda confirmada). */
export const installmentsSumMismatchMessage = (distributed: bigint, total: bigint) =>
  `A soma das formas de pagamento (${brl(distributed)}) precisa ser igual ao total (${brl(total)}).`;
```

Dentro de `confirmationIssues`, usar `add('INSTALLMENTS_SUM_MISMATCH', 'installments', installmentsSumMismatchMessage(distributed, total));`.

- [ ] **Step 4: Rascunho em transação.** Substituir `update` por:

```ts
  async update(actor: Actor, id: string, input: UpdateSaleInput, entry: string) {
    return this.database.db.transaction((tx) => this.updateDraftInTx(tx, actor, id, input, entry));
  }

  /** Corpo do salvamento do rascunho; exige `sales.create` no domínio (D-N14). */
  async updateDraftInTx(tx: SalesTx, actor: Actor, id: string, input: UpdateSaleInput, entry: string) {
    const { companyId, userId } = actor;
    requirePermission(actor, 'sales.create', entry);
    requireAttachmentChange(actor, input.attachmentIds, entry);
    /* Mover sem editar o corpo atual da callback de `update`,
       de `const [sale] = await tx.select().from(sales)…for('update')` até `return this.readDetail(tx, companyId, id);`. */
  }
```

- [ ] **Step 5: Venda confirmada em transação.** Substituir `updateConfirmed` por:

```ts
  async updateConfirmed(actor: Actor, id: string, input: UpdateConfirmedSaleInput, entry: string) {
    await this.database.db.transaction((tx) => this.updateConfirmedInTx(tx, actor, id, input, entry));
    return this.get(actor.companyId, id);
  }

  /** "Editar venda" na transação recebida: trava a venda antes de ler o estado e validar (corrige a leitura antes do lock). */
  async updateConfirmedInTx(tx: SalesTx, actor: Actor, id: string, input: UpdateConfirmedSaleInput, entry: string) {
    requirePermission(actor, 'sales.edit', entry);
    requireAttachmentChange(actor, input.attachmentIds, entry);
    const { companyId, userId } = actor;
    const [sale] = await tx.select().from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).for('update').limit(1);
    if (!sale) throw new NotFoundException('Pedido não encontrado');
    if (sale.status !== 'CONFIRMED') throw new ConflictException('Somente vendas confirmadas podem ser editadas aqui');
    if (sale.version !== input.expectedVersion) throw new ConflictException('Esta venda foi alterada. Reabra o pedido antes de salvar.');
    const current = await this.readDetail(tx, companyId, id);
    const newReceipts = input.installments.filter(part => 'receivedOn' in part &&
      (!part.id || !current.installments.find(existing => existing.id === part.id)?.initialReceivedOn)).length;
    requireInitialReceipts(actor, newReceipts, entry);
    const itemIds = input.items.flatMap((item) => item.id ? [item.id] : []);
    if (new Set(itemIds).size !== itemIds.length || itemIds.some((itemId) => !current.items.some((item) => item.id === itemId))) {
      throw new BadRequestException('Item original inválido nesta venda');
    }
    const prepared = await this.prepare(input, { actor, entry }, {
      customerId: current.customerId, fiscalSeriesId: current.fiscalSeriesId,
      serviceIds: new Set(current.items.map((item) => item.serviceId)),
      itemSnapshots: new Map(current.items.map((item) => [item.id, item])),
    }, tx);
    const total = cents(prepared.totals.totalAmount);
    const distributed = prepared.installmentRows.reduce((sum, part) => sum + cents(part.amount), 0n);
    if (total <= 0n) throw new BadRequestException('O total do pedido deve ser maior que zero.');
    if (distributed !== total) throw new BadRequestException(installmentsSumMismatchMessage(distributed, total));
    const ids = input.installments.flatMap((part) => part.id ? [part.id] : []);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Recebimento duplicado na edição');
    const fiscalState = await saleFiscalState(tx, companyId, id);
    if (!fiscalState.canEditSale) throw new ConflictException(fiscalState.lockReason);
    /* Mover sem editar o trecho atual, de `const existing = await tx.select().from(saleInstallments)`
       até o insert de `saleReferenceHistory` (fim da callback atual). */
    return this.readDetail(tx, companyId, id);
  }
```

Notas:
- Importar `installmentsSumMismatchMessage` de `./sale-confirmation-rules.js`.
- A ordem nova (lock, versão, leitura, validação) mantém as mesmas mensagens verificadas na caracterização.
- A mensagem antiga "A soma dos recebimentos deve corresponder ao total da venda" vira duas (total ≤ 0 e soma divergente). É a decisão D-N16.

- [ ] **Step 6: Descarte em transação.** Substituir `discardDraft` por:

```ts
  async discardDraft(actor: Actor, id: string, expectedVersion: number, entry: string) {
    const { log } = await this.database.db.transaction((tx) => this.discardDraftInTx(tx, actor, id, expectedVersion, entry));
    this.logger.log(log);
  }

  /** Descarte físico e atômico; devolve o log para quem conhece o commit emitir (o ensaio do Nero é revertido). */
  async discardDraftInTx(tx: SalesTx, actor: Actor, id: string, expectedVersion: number, entry: string) {
    const { companyId, userId } = actor;
    /* Mover sem editar o corpo atual da callback, de `const { sale, proposal } = await this.lockSaleAndProposalInTx(…)`
       até `if (proposal) await recordSaleDraftDiscardedInTx(…);`. */
    return { log: { event: 'sale_draft_discarded', companyId, saleId: id, orderCode: sale.orderCode, userId, sourceProposalId: sale.sourceProposalId } };
  }
```

- [ ] **Step 7: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-domain.test.ts` e `npm run test -w @gestaonf/api -- tests/nero-sales-characterization.test.ts`
Expected: PASS nos dois. O caso "soma divergente" da caracterização continua passando, porque usa a regex `/soma/i`.

- [ ] **Step 8: Deixar no working tree (não commitar).**

### Task 1.6: Datas em transação

**Files:**
- Modify: `backend/src/finance/finance-dates.service.ts:18-63`
- Modify: `backend/src/finance/finance.module.ts:7`
- Test: `backend/tests/nero-sales-domain.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
describe('datas em transação', () => {
  it('updateInTx devolve o log da mudança e null quando nada muda', async () => {
    const sale = await f.confirmed();
    const part = sale.installments[0];
    const log = await inTx(async (tx) => f.dates.updateInTx(tx, await f.actor(), sale.id, part.id, { expectedVersion: sale.version, soldOn: sale.soldOn!, dueOn: '2030-04-01' }, 'test'));
    expect(log).toMatchObject({ event: 'sale_dates_changed', saleId: sale.id, installmentId: part.id, dueOnBefore: '2030-02-10', dueOnAfter: '2030-04-01', dueOnChanged: true, soldOnChanged: false });
    const after = await f.row(sale.id);
    const same = await inTx(async (tx) => f.dates.updateInTx(tx, await f.actor(), sale.id, part.id, { expectedVersion: after.version, soldOn: after.soldOn!, dueOn: '2030-04-01' }, 'test'));
    expect(same).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-domain.test.ts -t "datas em transação"`
Expected: FAIL com "updateInTx is not a function".

- [ ] **Step 3: Implementar**

```ts
export type SaleDatesChangedLog = {
  event: 'sale_dates_changed'; companyId: string; saleId: string; installmentId: string; userId: string;
  soldOnChanged: boolean; dueOnChanged: boolean; soldOnBefore: string | null; soldOnAfter: string; dueOnBefore: string | null; dueOnAfter: string | null;
};

  async update(actor: Actor, saleId: string, installmentId: string, input: FinanceDateUpdateInput, entry: string) {
    const log = await this.database.db.transaction((tx) => this.updateInTx(tx, actor, saleId, installmentId, input, entry));
    if (log) this.logger.log(log);
    return this.finance.detail(actor.companyId, saleId);
  }

  /** Exceção à trava (D17): única escrita de datas da venda confirmada, pelo Financeiro e pelo Nero. Devolve o log ou null. */
  async updateInTx(tx: Tx, actor: Actor, saleId: string, installmentId: string, input: FinanceDateUpdateInput, entry: string): Promise<SaleDatesChangedLog | null> {
    const companyId = actor.companyId;
    requirePermission(actor, 'finance.edit_dates', entry);
    /* Mover sem editar o corpo atual da callback, de `const [sale] = await tx.select(…).for('update')`
       até o update de `receivables`. */
    return { event: 'sale_dates_changed', companyId, saleId, installmentId, userId: actor.userId,
      soldOnChanged, dueOnChanged, soldOnBefore: sale.soldOn, soldOnAfter: input.soldOn, dueOnBefore: installment.dueOn, dueOnAfter: input.dueOn };
  }
```

- Declarar `type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];` no topo do arquivo.
- O `if (!soldOnChanged && !dueOnChanged) return null;` existente continua no corpo movido.
- Em `finance.module.ts`: `exports: [FinanceReadService, FinanceDatesService]`.

- [ ] **Step 4: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-domain.test.ts` e `npm run test -w @gestaonf/api -- tests/nero-sales-characterization.test.ts`
Expected: PASS nos dois.

- [ ] **Step 5: Deixar no working tree (não commitar).**

### Task 1.7: `OperationResult.logs` e `lockSaleForWrite` (Spec §5, D-N5, D-N12)

**Files:**
- Modify: `backend/src/assistant/tools/types.ts:28`
- Modify: `backend/src/assistant/actions/action.service.ts` (`confirm` :169-205)
- Modify: `backend/src/assistant/tools/sale-support.ts`
- Modify: `backend/src/assistant/tools/payment-operations.ts:21-26, :38, :66`
- Test: `backend/tests/nero-sales-infra.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
// TEMPORÁRIO: infraestrutura do assistente. Apagar na Task 1.9.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { z } from 'zod';
import { ActionService } from '../src/assistant/actions/action.service.js';
import { ToolRegistry } from '../src/assistant/tools/registry.js';
import { lockSaleForWrite } from '../src/assistant/tools/sale-support.js';
import type { DatabaseService } from '../src/database/database.module.js';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

let f: Fixture;
beforeAll(async () => { f = await setupNeroSales('nero_infra'); }, 60_000);
afterAll(async () => { await f?.close(); });

describe('logs depois do commit', () => {
  it('emite os logs só na confirmação, com actionId', async () => {
    const registry = new ToolRegistry().registerWrite({
      kind: 'WRITE', name: 'teste_log', description: 'teste', permission: 'ANY_MEMBER', schema: z.object({}).strict(),
      summarize: () => 'Teste', execute: async () => ({ entityId: null, label: 'ok', summary: 'Teste', logs: [{ event: 'teste_evento', valor: 1 }] }),
    });
    const actions = new ActionService({ db: f.db } as unknown as DatabaseService, registry);
    const spy = vi.spyOn(Logger.prototype, 'log');
    const ctx = await f.neroContext();
    const proposed = await actions.propose(ctx, [{ tool: 'teste_log', args: {} }]);
    expect(proposed.ok).toBe(true);
    expect(spy.mock.calls.some(([entry]) => (entry as { event?: string })?.event === 'teste_evento')).toBe(false);
    const result = await actions.confirm((proposed as { actionId: string }).actionId, ctx);
    expect(result.status).toBe('EXECUTED');
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ event: 'teste_evento', valor: 1, actionId: (proposed as { actionId: string }).actionId }));
    spy.mockRestore();
  });
});

describe('lockSaleForWrite', () => {
  it('encontra pelo número e pelo id, filtrando a empresa', async () => {
    const draft = await f.draft();
    const byCode = await f.db.transaction((tx) => lockSaleForWrite(tx, f.seed.companyId, { orderCode: draft.orderCode }));
    const byId = await f.db.transaction((tx) => lockSaleForWrite(tx, f.seed.companyId, { saleId: draft.id }));
    expect(byCode.id).toBe(draft.id);
    expect(byId.orderCode).toBe(draft.orderCode);
    await expect(f.db.transaction((tx) => lockSaleForWrite(tx, crypto.randomUUID(), { orderCode: draft.orderCode }))).rejects.toThrow(`Pedido ${draft.orderCode} não encontrado`);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-infra.test.ts`
Expected: FAIL, porque `lockSaleForWrite` não é exportado e o log não é emitido.

- [ ] **Step 3: Implementar em `types.ts`**

```ts
/** Evento estruturado montado pelo domínio; `ActionService.confirm` o emite só depois do commit. */
export type OperationLog = { event: string } & Record<string, unknown>;
/** `summary`: linha do resumo calculada no ensaio; `version`: versão lida no ensaio; `versionKey`: chave do registro versionado (padrão: entityId). */
export type OperationResult = { entityId: string | null; label: string; summary?: string; version?: string; versionKey?: string; logs?: OperationLog[] };
```

- [ ] **Step 4: Implementar em `action.service.ts`**

- Importar `Logger` de `@nestjs/common` e `OperationLog` de `../tools/types.js`.
- Acrescentar o campo `private readonly logger = new Logger(ActionService.name);`.
- Em `confirm`:
  - o tipo de retorno da transação interna passa a `Promise<{ result: ConfirmResult; logs: OperationLog[] }>`;
  - cada `return { status: … }` dentro da transação vira `return { result: { status: … }, logs: [] }`;
  - o caminho `EXECUTED` vira `return { result: { status: 'EXECUTED', labels }, logs: results.flatMap((entry) => entry.logs ?? []) };`.
- Depois da transação:

```ts
      const { result, logs } = await this.database.db.transaction(async (tx) => { /* corpo atual adaptado como descrito acima */ });
      for (const log of logs) {
        try { this.logger.log({ ...log, actionId }); } catch { /* o log nunca altera o resultado já gravado */ }
      }
      return result;
```

- [ ] **Step 5: Implementar em `sale-support.ts`** (depois de `findSale`)

```ts
import { lockProposalInTx } from '../../crm/proposal-sale-link.js';

/**
 * Regra única de lock das operações de venda do Nero (D-N5): proposta de origem e depois a venda, a ordem do domínio.
 * `sourceProposalId` é imutável, então a primeira leitura sem lock é segura.
 */
export async function lockSaleForWrite(tx: DbExecutor, companyId: string, ref: { orderCode: string } | { saleId: string }) {
  const filter = 'orderCode' in ref ? and(eq(sales.companyId, companyId), eq(sales.orderCode, ref.orderCode)) : and(eq(sales.companyId, companyId), eq(sales.id, ref.saleId));
  const missing = () => new NotFoundException('orderCode' in ref ? `Pedido ${ref.orderCode} não encontrado` : 'Pedido não encontrado');
  const [head] = await tx.select({ sourceProposalId: sales.sourceProposalId }).from(sales).where(filter).limit(1);
  if (!head) throw missing();
  if (head.sourceProposalId) await lockProposalInTx(tx, companyId, head.sourceProposalId);
  const [sale] = await tx.select().from(sales).where(filter).for('update').limit(1);
  if (!sale) throw missing();
  return sale;
}
```

- [ ] **Step 6: Atualizar `payment-operations.ts`**

- Apagar a função `lockSaleForPayment` (:21-26) e o import de `lockProposalInTx`.
- Em `receiptOperation` e em `reverseOperation`, usar `const sale = await lockSaleForWrite(tx, ctx.companyId, { orderCode: args.numero_pedido });`.
- Importar `lockSaleForWrite` de `./sale-support.js`.

- [ ] **Step 7: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-infra.test.ts` e `npm run backend:typecheck`
Expected: PASS; nenhum erro de tipos.

- [ ] **Step 8: Deixar no working tree (não commitar).**

### Task 1.8: `sale-summary.ts` e `criar_venda` reutilizável (D-N10, Spec §6.6)

**Files:**
- Create: `backend/src/assistant/tools/sale-summary.ts`
- Modify: `backend/src/assistant/tools/sale-operations.ts`
- Test: `backend/tests/nero-sales-infra.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
import { crmCanceledLine, crmConfirmedLine, SALE_LINE_BUDGET, saleLine } from '../src/assistant/tools/sale-summary.js';

describe('saleLine', () => {
  const item = (n: number) => ({ serviceNameSnapshot: `Serviço ${n}`, quantity: '1.0000', unitPrice: '100.00', discountAmount: '0.00', descriptionSnapshot: null });
  const part = (n: number) => ({ number: n, paymentMethod: 'BOLETO', amount: '100.00', dueOn: `2030-${String(n).padStart(2, '0')}-10`, initialReceivedOn: null });
  const sale = { customerNameSnapshot: 'Roberto Lima', soldOn: '2030-01-10', totalAmount: '1200.00', workOrderNumber: null, notes: null };

  it('compacta itens e depois parcelas para caber no orçamento', () => {
    const full = saleLine(sale, [item(1)], [part(1)]);
    expect(full).toBe('Venda para Roberto Lima em 10/01/2030: Serviço 1 1 × R$ 100,00 · Total R$ 1.200,00 · Parcelas: 1) boleto R$ 100,00 vence em 10/01/2030');
    const many = saleLine(sale, Array.from({ length: 40 }, (_, i) => item(i + 1)), Array.from({ length: 12 }, (_, i) => part(i + 1)));
    expect(many.length).toBeLessThanOrEqual(SALE_LINE_BUDGET);
    expect(many).toContain('40 serviços');
  });

  it('linhas de CRM', () => {
    expect(crmConfirmedLine({ proposalCode: 'P-000012', opportunityWon: true })).toBe('A proposta P-000012 passa a convertida e a negociação será marcada como ganha.');
    expect(crmConfirmedLine({ proposalCode: 'P-000012', opportunityWon: false })).toBe('A proposta P-000012 passa a convertida.');
    expect(crmCanceledLine({ proposalCode: 'P-000012', opportunityReverted: true })).toBe('A proposta P-000012 volta a ficar aceita e a negociação volta para Qualificado.');
    expect(crmCanceledLine({ proposalCode: 'P-000012', opportunityReverted: false })).toBe('A proposta P-000012 volta a ficar aceita.');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-infra.test.ts -t "saleLine|linhas de CRM"`
Expected: FAIL, porque o módulo não existe.

- [ ] **Step 3: Criar `sale-summary.ts`**

```ts
// backend/src/assistant/tools/sale-summary.ts
import type { SaleCanceledCrmEffect, SaleConfirmedCrmEffect } from '../../crm/proposal-sale-link.js';
import { amount, cents } from '../../sales/sales-money.js';
import { brDate, money, paymentLabel } from './sale-support.js';

/** Espaço de uma operação de venda no resumo: deixa margem ao cabeçalho, ao rodapé e a outras operações nos 1.024 da Meta. */
export const SALE_LINE_BUDGET = 700;

type SaleHead = { customerNameSnapshot: string; soldOn: string | null; totalAmount: string; workOrderNumber: string | null; notes: string | null };
type ItemRow = { serviceNameSnapshot: string; quantity: string; unitPrice: string; discountAmount: string; descriptionSnapshot?: string | null };
type PartRow = { number: number; paymentMethod: string; amount: string; dueOn: string | null; initialReceivedOn: string | null };

export const shorten = (value: string, max: number) => value.length > max ? `${value.slice(0, max - 1)}…` : value;
/** "1.0000" → "1"; "1.5000" → "1,5". */
export const quantityText = (value: string) => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
/** Nomes curtos nas parcelas, para o resumo caber mesmo com 12 parcelas. */
export const installmentLabel = (method: string) => method === 'CREDIT_CARD' ? 'crédito' : method === 'DEBIT_CARD' ? 'débito' : paymentLabel(method);
export const itemText = (item: ItemRow, description?: string | null) =>
  `${item.serviceNameSnapshot} ${quantityText(item.quantity)} × ${money(item.unitPrice)}${item.discountAmount !== '0.00' ? ` (desconto ${money(item.discountAmount)})` : ''}${description ? ` — ${shorten(description, 80)}` : ''}`;
export const partText = (part: PartRow) =>
  `${part.number}) ${installmentLabel(part.paymentMethod)} ${money(part.amount)} ${part.initialReceivedOn ? `recebida em ${brDate(part.initialReceivedOn)}` : part.dueOn ? `vence em ${brDate(part.dueOn)}` : 'sem data'}`;

/**
 * Linha determinística da venda (criar_venda, criar_rascunho, confirmar_venda), no primeiro nível que couber em SALE_LINE_BUDGET:
 * 1) completo; 2) sem observações e com os itens contados; 3) nível 2 com as parcelas resumidas.
 */
export function saleLine(sale: SaleHead, items: ItemRow[], parts: PartRow[], descriptions: (string | null | undefined)[] = []) {
  const head = `Venda para ${sale.customerNameSnapshot} em ${sale.soldOn ? brDate(sale.soldOn) : 'data a definir'}`;
  const total = `Total ${money(sale.totalAmount)}`;
  const os = sale.workOrderNumber ? ` · OS ${sale.workOrderNumber}` : '';
  const detailedParts = parts.length ? `Parcelas: ${parts.map(partText).join('; ')}` : 'sem forma de pagamento';
  const firstDue = parts.map((part) => part.dueOn).filter((due): due is string => !!due).sort()[0];
  const sum = amount(parts.reduce((acc, part) => acc + cents(part.amount), 0n));
  const summedParts = parts.length ? `${parts.length} parcelas somando ${money(sum)}${firstDue ? ` (primeiro vencimento ${brDate(firstDue)})` : ''}` : 'sem forma de pagamento';
  const levels = [
    `${head}: ${items.map((item, index) => itemText(item, descriptions[index])).join('; ')} · ${total} · ${detailedParts}${os}${sale.notes ? ` · Obs.: ${shorten(sale.notes, 100)}` : ''}`,
    `${head}: ${items.length} serviços · ${total} · ${detailedParts}${os}`,
    `${head}: ${items.length} serviços · ${total} · ${summedParts}${os}`,
  ];
  return levels.find((line) => line.length <= SALE_LINE_BUDGET) ?? levels[2];
}

export const crmConfirmedLine = (effect: SaleConfirmedCrmEffect) =>
  `A proposta ${effect.proposalCode} passa a convertida${effect.opportunityWon ? ' e a negociação será marcada como ganha' : ''}.`;
export const crmCanceledLine = (effect: SaleCanceledCrmEffect) =>
  `A proposta ${effect.proposalCode} volta a ficar aceita${effect.opportunityReverted ? ' e a negociação volta para Qualificado' : ''}.`;
```

- [ ] **Step 4: Ajustar `sale-operations.ts`**

- Apagar as funções locais `installmentLabel`, `shorten` e `quantityText`. Importar `saleLine` de `./sale-summary.js`.
- Exportar os schemas para reuso:

```ts
export const itemCriacao = z.object({ servico_id: z.uuid(), quantidade: z.string().nullish(), valor_unitario: z.string(), desconto: z.string().nullish(), descricao: text(2000) }).strict();
export const parcelaCriacao = z.object({ forma: z.enum(PAYMENT_NAMES), valor: z.string(), vencimento: isoDate.nullish(), recebida_em: isoDate.nullish() }).strict();
const argsSchema = z.object({ cliente_id: z.uuid(), data: isoDate, itens: z.array(itemCriacao).min(1).max(20), parcelas: z.array(parcelaCriacao).min(1).max(12), os: text(40), observacoes: text(2000) }).strict();
```

- `toDomain` passa a ser exportada como `export function toSaleInput(args: SaleArgs, options: { requireBalanced: boolean }): CreateSaleInput`, com:

```ts
export type SaleArgs = { cliente_id: string; data?: string | null; itens: z.output<typeof itemCriacao>[]; parcelas: z.output<typeof parcelaCriacao>[]; os?: string | null; observacoes?: string | null };
```

- Dentro de `toSaleInput`:
  - a comparação de soma fica sob `if (options.requireBalanced && total !== parts)`;
  - o retorno usa `soldOn: args.data ?? null`.
- Em `criar_venda`, a chamada passa a `toSaleInput(args, { requireBalanced: true })` e o `summary` passa a:

```ts
        summary: saleLine(sale, items, installments, args.itens.map((item) => item.descricao)),
```

- [ ] **Step 5: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-infra.test.ts` e `npm run backend:typecheck`
Expected: PASS. O primeiro caso confirma que o texto de `criar_venda` não mudou no nível completo.

- [ ] **Step 6: Deixar no working tree (não commitar).**

### Task 1.9: Fechamento da Etapa 1

**Files:**
- Delete (depois da aprovação do Revisor): `backend/tests/nero-sales-characterization.test.ts`, `backend/tests/nero-sales-domain.test.ts`, `backend/tests/nero-sales-infra.test.ts`

- [ ] **Step 1: Rodar a caracterização de novo**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-characterization.test.ts`
Expected: PASS nos 9 testes, sem nenhuma diferença além de D-N14 e D-N16.

- [ ] **Step 2: Tipos e suíte**

Run: `npm run backend:typecheck` e `npm run backend:test`
Expected: nenhum erro de tipos; todos os testes passam.

- [ ] **Step 3: Entregar ao Revisor.** Com a etapa aprovada, apagar os três arquivos de teste acima, e também `test-results` ou `coverage`, se existirem. **Manter** `nero-sales-fixture.ts`.

- [ ] **Step 4: Deixar no working tree (não commitar).**

---

## Etapa 2: `alterar_datas` (Spec §6.5, D-P1, D-P2)

### Task 2.1: Operação `alterar_datas`

**Files:**
- Create: `backend/src/assistant/tools/date-operations.ts`
- Modify: `backend/src/assistant/tools/index.ts` (tipo `ReadServices` e registro)
- Modify: `backend/src/assistant/assistant.module.ts:27-33`
- Modify: `backend/tests/nero-sales-fixture.ts` (função `nero()`)
- Test: `backend/tests/nero-sales-dates.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
// TEMPORÁRIO: Etapa 2. Apagar na Task 2.4.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
import { VERSION_CONFLICT_MESSAGE } from '../src/assistant/tools/write-support.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

let f: Fixture;
let nero: ReturnType<Fixture['nero']>;
beforeAll(async () => { f = await setupNeroSales('nero_dates'); nero = f.nero(); }, 60_000);
afterAll(async () => { await f?.close(); });
const propose = (ctx: ExecutionContext, args: Record<string, unknown>) => nero.actions.propose(ctx, [{ tool: 'alterar_datas', args }]);

describe('alterar_datas', () => {
  it('muda o vencimento com resumo, confirma e emite sale_dates_changed', async () => {
    const sale = await f.confirmed();
    const ctx = await f.neroContext();
    const proposed = await propose(ctx, { numero_pedido: sale.orderCode, parcela: 1, vencimento: '2030-03-15' });
    expect(proposed).toMatchObject({ ok: true });
    expect((proposed as { summary: string }).summary).toContain(`Datas do pedido ${sale.orderCode} (Roberto Lima): parcela 1: vencimento 10/02/2030 → 15/03/2030`);
    const spy = vi.spyOn(Logger.prototype, 'log');
    const result = await nero.actions.confirm((proposed as { actionId: string }).actionId, ctx);
    expect(result.status).toBe('EXECUTED');
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ event: 'sale_dates_changed', saleId: sale.id, dueOnAfter: '2030-03-15' }));
    spy.mockRestore();
    const [part] = await f.db.select().from(s.saleInstallments).where(eq(s.saleInstallments.id, sale.installments[0].id));
    expect(part.dueOn).toBe('2030-03-15');
  });

  it('só a data da venda usa a parcela 1 e avisa que vale para todas', async () => {
    const sale = await f.confirmed();
    const proposed = await propose(await f.neroContext(), { numero_pedido: sale.orderCode, data_venda: '2030-01-05' });
    expect((proposed as { summary: string }).summary).toContain('data da venda 10/01/2030 → 05/01/2030 (vale para todas as parcelas)');
  });

  it('recusas no ensaio', async () => {
    const sale = await f.confirmed();
    const draft = await f.draft();
    const ctx = await f.neroContext();
    expect(await propose(ctx, { numero_pedido: sale.orderCode, vencimento: '2030-03-15' })).toMatchObject({ ok: false, cause: { message: 'Diga em qual parcela o vencimento muda.' } });
    expect(await propose(ctx, { numero_pedido: sale.orderCode, parcela: 1, vencimento: '2030-02-10' })).toMatchObject({ ok: false, cause: { message: 'As datas informadas já são as atuais.' } });
    expect(await propose(ctx, { numero_pedido: draft.orderCode, parcela: 1, vencimento: '2030-03-15' })).toMatchObject({ ok: false, cause: { message: `O pedido ${draft.orderCode} é um rascunho. As datas de rascunho mudam junto com o rascunho.` } });
    expect(await propose(ctx, { numero_pedido: sale.orderCode, parcela: 9, vencimento: '2030-03-15' })).toMatchObject({ ok: false, cause: { message: `O pedido ${sale.orderCode} não tem a parcela 9` } });
  });

  it('venda alterada no site entre o resumo e a confirmação: conflito e nada gravado', async () => {
    const sale = await f.confirmed();
    const ctx = await f.neroContext();
    const proposed = await propose(ctx, { numero_pedido: sale.orderCode, parcela: 1, vencimento: '2030-03-15' });
    await f.dates.update(await f.actor(), sale.id, sale.installments[0].id, { expectedVersion: sale.version, soldOn: sale.soldOn!, dueOn: '2030-04-01' }, 'test');
    const result = await nero.actions.confirm((proposed as { actionId: string }).actionId, ctx);
    expect(result).toMatchObject({ status: 'FAILED', cause: { message: VERSION_CONFLICT_MESSAGE } });
  });

  it('permissão: fora do catálogo sem a chave e negada se retirada depois do resumo', async () => {
    const sale = await f.confirmed();
    const without = await f.member(['finance.access']);
    const ctxWithout = await f.neroContext(without);
    expect(nero.registry.writeOperations(ctxWithout).map((op) => op.name)).not.toContain('alterar_datas');
    const withKey = await f.member(['finance.access', 'finance.edit_dates']);
    const ctx = await f.neroContext(withKey);
    const proposed = await propose(ctx, { numero_pedido: sale.orderCode, parcela: 1, vencimento: '2030-03-20' });
    expect(proposed.ok).toBe(true);
    await f.db.update(s.accountMembers).set({ permissions: ['finance.access'] }).where(eq(s.accountMembers.userId, withKey));
    const result = await nero.actions.confirm((proposed as { actionId: string }).actionId, { ...ctx, actor: await f.actor(withKey) });
    expect(result).toMatchObject({ status: 'FAILED', cause: { kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE } });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-dates.test.ts`
Expected: FAIL. O resultado de `propose` traz `cause.message` "Operação não permitida para o seu usuário", porque a operação ainda não está registrada.

- [ ] **Step 3: Criar `date-operations.ts`**

```ts
// backend/src/assistant/tools/date-operations.ts
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { saleInstallments } from '@gestaonf/database/schema';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { FinanceDatesService } from '../../finance/finance-dates.service.js';
import { brDate, isoDate, lockSaleForWrite, orderNumber } from './sale-support.js';
import type { WriteOperation } from './types.js';
import { VERSION_CONFLICT_MESSAGE } from './write-support.js';

const datesArgs = z.object({ numero_pedido: orderNumber, parcela: z.number().int().positive().optional(), vencimento: isoDate.optional(), data_venda: isoDate.optional() })
  .strict().refine((args) => args.vencimento || args.data_venda, 'informe o vencimento ou a data da venda');
type DatesTx = Parameters<FinanceDatesService['updateInTx']>[0];
const day = (value: string | null) => value ? brDate(value) : '(vazio)';

/** Data da venda e vencimento de venda confirmada pelo Nero (D-P1): mesma escrita do "Alterar datas" do Financeiro. */
export function datesOperation(dates: FinanceDatesService): WriteOperation<z.output<typeof datesArgs>> {
  return {
    kind: 'WRITE', name: 'alterar_datas', permission: 'finance.edit_dates', versionScope: 'sale', requiresVersion: true,
    versionKey: (args) => args.numero_pedido,
    description: 'Altera a data da venda e/ou o vencimento de uma parcela de pedido confirmado. dados: {"numero_pedido": "12345", "parcela": 2 (obrigatória para mudar vencimento), "vencimento": "AAAA-MM-DD", "data_venda": "AAAA-MM-DD"}. Mande só o que muda. A data da venda vale para todas as parcelas. Para vários vencimentos, uma operação por parcela na mesma proposta.',
    schema: datesArgs,
    summarize: (args) => `Datas do pedido ${String(args.numero_pedido)}`,
    async execute(tx, ctx, args, options) {
      const sale = await lockSaleForWrite(tx, ctx.companyId, { orderCode: args.numero_pedido });
      if (sale.status === 'DRAFT') throw new ConflictException(`O pedido ${sale.orderCode} é um rascunho. As datas de rascunho mudam junto com o rascunho.`);
      if (sale.status === 'CANCELED') throw new ConflictException('Pedido cancelado não pode ser alterado.');
      const version = String(sale.version);
      if (options.expectedVersion !== undefined && options.expectedVersion !== version) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      if (args.vencimento && !args.parcela) throw new BadRequestException('Diga em qual parcela o vencimento muda.');
      const number = args.parcela ?? 1;
      const [part] = await tx.select().from(saleInstallments)
        .where(and(eq(saleInstallments.companyId, ctx.companyId), eq(saleInstallments.saleId, sale.id), eq(saleInstallments.number, number))).limit(1);
      if (!part) throw new NotFoundException(`O pedido ${sale.orderCode} não tem a parcela ${number}`);
      const log = await dates.updateInTx(tx as DatesTx, ctx.actor, sale.id, part.id,
        { expectedVersion: sale.version, soldOn: args.data_venda ?? sale.soldOn!, dueOn: args.vencimento ?? part.dueOn }, 'tool:alterar_datas');
      if (!log) throw new BadRequestException('As datas informadas já são as atuais.');
      const changes = [
        log.soldOnChanged ? `data da venda ${day(log.soldOnBefore)} → ${day(log.soldOnAfter)} (vale para todas as parcelas)` : null,
        log.dueOnChanged ? `parcela ${number}: vencimento ${day(log.dueOnBefore)} → ${day(log.dueOnAfter)}` : null,
      ].filter(Boolean).join(' · ');
      return {
        entityId: sale.id, label: `Datas do pedido ${sale.orderCode} alteradas`, version, versionKey: sale.orderCode,
        summary: `Datas do pedido ${sale.orderCode} (${sale.customerNameSnapshot}): ${changes}`, logs: [log],
      };
    },
  };
}
```

- [ ] **Step 4: Registrar**

Em `tools/index.ts`:

```ts
import type { FinanceDatesService } from '../../finance/finance-dates.service.js';
import { datesOperation } from './date-operations.js';

export type ReadServices = { customers: CustomersService; services: ServicesService; sales: SalesService; payments: SalesPaymentsService; finance: FinanceReadService; reports: ReportsReadService; financeDates: FinanceDatesService };
// …no fim da cadeia, depois de cancelSaleOperation:
    .registerWrite(datesOperation(readers.financeDates));
```

Em `assistant.module.ts`, na factory do `ToolRegistry`:

```ts
      useFactory: (database: DatabaseService, customers: CustomersService, services: ServicesService, sales: SalesService, payments: SalesPaymentsService, finance: FinanceReadService, reports: ReportsReadService, financeDates: FinanceDatesService) =>
        createToolRegistry(database, { customers, services, sales, payments, finance, reports, financeDates }),
      inject: [DatabaseService, CustomersService, ServicesService, SalesService, SalesPaymentsService, FinanceReadService, ReportsReadService, FinanceDatesService],
```

Importar `FinanceDatesService` de `../finance/finance-dates.service.js`.

Em `nero-sales-fixture.ts`, função `nero()`: acrescentar `financeDates: dates,` ao objeto de leitores.

- [ ] **Step 5: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-dates.test.ts` e `npm run backend:typecheck`
Expected: PASS nos 5 testes, sem erros de tipos.

- [ ] **Step 6: Deixar no working tree (não commitar).**

### Task 2.2: Catálogo e ajuda (D-P2)

**Files:**
- Modify: `packages/permissions/src/catalog.ts:40`
- Modify: `backend/src/support/help/financeiro.md:21`
- Modify: `backend/src/support/help/permissoes-e-acesso.md:24`
- Modify: `backend/src/support/help/portal-servicos.md:27`

- [ ] **Step 1: Catálogo.** Trocar a descrição:

```ts
  'finance.edit_dates': { label: 'Alterar data e vencimento', requires: ['finance.access'], description: 'Vale no Financeiro e no Nero.' },
```

- [ ] **Step 2: `financeiro.md`.** Acrescentar ao fim do item 7 (linha que começa com "7. Para mudar datas"):

```markdown
 Pelo Nero (WhatsApp), a mesma permissão permite pedir, por exemplo, "muda o vencimento da parcela 2 do pedido 12345 para 15/12" ou "a data da venda do pedido 12345 é 05/11"; o Nero mostra o resumo e só grava depois que você tocar em **Confirmar**.
```

- [ ] **Step 3: `permissoes-e-acesso.md`.** Substituir a linha 24 por:

```markdown
- A permissão **Alterar data e vencimento** permite alterar a data de lançamento ou o vencimento de um recebimento no **Financeiro** e pelo **Nero** (WhatsApp). Pelo Portal de Serviços, essas datas são alteradas no fluxo **Editar venda**.
```

- [ ] **Step 4: `portal-servicos.md`.** Na linha 27, trocar a frase "Para mudar só a data de lançamento ou o vencimento, abra o recebimento no **Financeiro** e clique em **Salvar datas** depois de editar." por:

```markdown
Para mudar só a data de lançamento ou o vencimento, abra o recebimento no **Financeiro** e clique em **Salvar datas** depois de editar, ou peça ao Nero pelo WhatsApp.
```

- [ ] **Step 5: Tipos**

Run: `npm run permissions:typecheck`, `npm run backend:typecheck` e `npm run frontend:typecheck`
Expected: sem erros. O editor de permissões (`frontend/src/features/users/PermissionsDialog.tsx:80`) mostra a descrição nova sem mudança de código.

- [ ] **Step 6: Deixar no working tree (não commitar).**

### Task 2.3: Prompt da Etapa 2

**Files:**
- Modify: `backend/src/assistant/prompt.ts:4, :15, :31`
- Test: `backend/tests/nero-sales-dates.test.ts`

- [ ] **Step 1: Teste que falha** (acrescentar)

```ts
import { buildInstructions, NERO_PROMPT_VERSION } from '../src/assistant/prompt.js';

describe('prompt da Etapa 2', () => {
  it('orienta datas e atualiza a versão', () => {
    const text = buildInstructions({ companyName: 'Empresa', today: '2030-01-10', companyCount: 1, canWrite: true, pendingSummary: null });
    expect(NERO_PROMPT_VERSION).toBe('2026-11-30.1');
    expect(text).toContain('prefira alterar_datas');
    expect(text).toContain('alterar datas de vendas');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-dates.test.ts -t "prompt da Etapa 2"`
Expected: FAIL, porque a versão ainda é `2026-11-23.2`.

- [ ] **Step 3: Implementar**

- `export const NERO_PROMPT_VERSION = '2026-11-30.1';`
- Na linha da orientação de permissão (:15), trocar "dar ou estornar baixa ou gerar relatório" por "dar ou estornar baixa, alterar datas de vendas ou gerar relatório".
- Depois da linha que começa com "- Baixa, estorno e cancelamento:" (:31), acrescentar:

```ts
      '- Datas de pedido confirmado: para mudar só o vencimento de uma parcela ou a data da venda, prefira alterar_datas, com o número do pedido e da parcela. Para vários vencimentos, uma operação por parcela na mesma proposta.',
```

- [ ] **Step 4: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-dates.test.ts`
Expected: PASS.

- [ ] **Step 5: Deixar no working tree (não commitar).**

### Task 2.4: Fechamento da Etapa 2

**Files:**
- Delete (depois da aprovação do Revisor): `backend/tests/nero-sales-dates.test.ts`

- [ ] **Step 1: Tipos e suíte**

Run: `npm run backend:typecheck` e `npm run backend:test`
Expected: sem erros; todos os testes passam.

- [ ] **Step 2: Entregar ao Revisor.** Com a etapa aprovada, apagar o arquivo de teste acima, e também `test-results` ou `coverage`, se existirem. Manter a fixture.

- [ ] **Step 3: Deixar no working tree (não commitar).**

---

## Etapa 3: Rascunho (Spec §6.1, §6.2, §6.4, §6.8, D-P3 a D-P5, D-P9)

### Task 3.1: `criar_rascunho`

**Files:**
- Create: `backend/src/assistant/tools/sale-draft-operations.ts`
- Modify: `backend/src/assistant/tools/sale-summary.ts` (`saleLine`)
- Modify: `backend/src/assistant/tools/sale-operations.ts` (exportar `text`)
- Modify: `backend/src/assistant/tools/index.ts`
- Test: `backend/tests/nero-sales-drafts.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
// TEMPORÁRIO: Etapa 3. Apagar na Task 3.6.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
import { VERSION_CONFLICT_MESSAGE } from '../src/assistant/tools/write-support.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

let f: Fixture;
let nero: ReturnType<Fixture['nero']>;
beforeAll(async () => { f = await setupNeroSales('nero_drafts'); nero = f.nero(); }, 60_000);
afterAll(async () => { await f?.close(); });
const propose = (ctx: ExecutionContext, tool: string, args: Record<string, unknown>) => nero.actions.propose(ctx, [{ tool, args }]);
const confirm = (ctx: ExecutionContext, proposed: unknown) => nero.actions.confirm((proposed as { actionId: string }).actionId, ctx);
const summary = (proposed: unknown) => (proposed as { summary: string }).summary;
const SELLER = ['sales.access', 'sales.create', 'customers.access', 'services.access'] as const;

describe('criar_rascunho', () => {
  it('cria rascunho sem data e sem parcelas, com as pendências no resumo', async () => {
    const ctx = await f.neroContext();
    const proposed = await propose(ctx, 'criar_rascunho', { cliente_id: f.customer.id, itens: [{ servico_id: f.service.id, valor_unitario: '1000.00' }] });
    expect(summary(proposed)).toContain('Rascunho para Roberto Lima (sem data): Consultoria 1 × R$ 1.000,00 · Total R$ 1.000,00 · sem forma de pagamento · Falta para confirmar: Informe a data da venda. Adicione pelo menos uma forma de pagamento.');
    const result = await confirm(ctx, proposed);
    expect(result.status).toBe('EXECUTED');
    expect((result as { labels: string[] }).labels[0]).toMatch(/^Rascunho \d{5} — Roberto Lima — R\$ 1\.000,00$/);
  });

  it('exige pelo menos um serviço (D-P4)', async () => {
    const proposed = await propose(await f.neroContext(), 'criar_rascunho', { cliente_id: f.customer.id, itens: [] });
    expect(proposed).toMatchObject({ ok: false, cause: { kind: 'VALIDATION' } });
  });

  it('parcela já recebida sem finance.receive é negada', async () => {
    const seller = await f.member([...SELLER]);
    const proposed = await propose(await f.neroContext(seller), 'criar_rascunho', { cliente_id: f.customer.id, itens: [{ servico_id: f.service.id, valor_unitario: '1000.00' }],
      parcelas: [{ forma: 'PIX', valor: '1000.00', recebida_em: '2030-01-10' }] });
    expect(proposed).toMatchObject({ ok: false, cause: { kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE } });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts -t "criar_rascunho"`
Expected: FAIL. O resultado de `propose` traz "Operação não permitida para o seu usuário".

- [ ] **Step 3: Ajustar `saleLine`** em `sale-summary.ts`: acrescentar o título e "(sem data)", como pede a Spec §6.1.

```ts
export function saleLine(sale: SaleHead, items: ItemRow[], parts: PartRow[], descriptions: (string | null | undefined)[] = [], title = 'Venda') {
  const head = `${title} para ${sale.customerNameSnapshot}${sale.soldOn ? ` em ${brDate(sale.soldOn)}` : ' (sem data)'}`;
  // …restante sem mudança
```

- [ ] **Step 4: Exportar `text`** em `sale-operations.ts`: `export const text = (max: number) => z.string().trim().min(1).max(max).nullish();`.

- [ ] **Step 5: Criar `sale-draft-operations.ts`**, só com `criar_rascunho` por enquanto. As Tasks 3.2 e 3.3 acrescentam as outras operações a este arquivo.

```ts
// backend/src/assistant/tools/sale-draft-operations.ts
import { ConflictException } from '@nestjs/common';
import { crmProposals } from '@gestaonf/database/schema';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { proposalCode } from '../../crm/proposal-money.js';
import type { SalesService, SalesTx } from '../../sales/sales.service.js';
import { itemCriacao, parcelaCriacao, text, toSaleInput } from './sale-operations.js';
import { crmConfirmedLine, saleLine } from './sale-summary.js';
import { isoDate, lockSaleForWrite, money, orderNumber } from './sale-support.js';
import type { WriteOperation } from './types.js';
import { VERSION_CONFLICT_MESSAGE } from './write-support.js';

const draftArgs = z.object({
  cliente_id: z.uuid(), data: isoDate.nullish(), itens: z.array(itemCriacao).min(1).max(20),
  parcelas: z.array(parcelaCriacao).max(12).default([]), os: text(40), observacoes: text(2000),
}).strict();

/** Rascunho pelo Nero (D-P3, D-P4): cliente e pelo menos um serviço; data e pagamento podem ficar para depois. */
export function createDraftOperation(salesService: SalesService): WriteOperation<z.output<typeof draftArgs>> {
  return {
    kind: 'WRITE', name: 'criar_rascunho', permission: 'sales.create',
    description: 'Salva uma venda em rascunho, sem efeito financeiro. Use só quando o usuário pedir ou aceitar deixar em rascunho. dados: {"cliente_id": id de buscar_clientes ou {"$ref": n}, "data": "AAAA-MM-DD" ou null, "itens": [{"servico_id": id ou {"$ref": n}, "quantidade": "1", "valor_unitario": "5000.00", "desconto": null, "descricao": null}], "parcelas": [] ou [{"forma": PIX|DINHEIRO|CARTAO_CREDITO|CARTAO_DEBITO|BOLETO|TRANSFERENCIA|OUTRO, "valor": "2500.00", "vencimento": "AAAA-MM-DD" ou "recebida_em": "AAAA-MM-DD"}], "os": null, "observacoes": null}. As parcelas podem não somar o total ainda.',
    schema: draftArgs,
    summarize: (args) => `Novo rascunho com ${Array.isArray(args.itens) ? args.itens.length : 0} item(ns)`,
    async execute(tx, ctx, args, options) {
      const sale = await salesService.createDraftRetryingInTx(tx as SalesTx, ctx.actor, options.idempotencyKey, toSaleInput(args, { requireBalanced: false }), 'tool:criar_rascunho');
      const detail = await salesService.getInTx(tx as SalesTx, ctx.companyId, sale.id);
      const issues = await salesService.confirmationIssuesInTx(tx as SalesTx, ctx.companyId, sale.id);
      const pending = issues.length ? ` · Falta para confirmar: ${issues.map((issue) => issue.message).join(' ')}` : '';
      return {
        entityId: sale.id, label: `Rascunho ${sale.orderCode} — ${sale.customerNameSnapshot} — ${money(sale.totalAmount)}`,
        summary: `${saleLine(detail, detail.items, detail.installments, args.itens.map((item) => item.descricao), 'Rascunho')}${pending}`,
      };
    },
  };
}
```

- [ ] **Step 6: Registrar** em `tools/index.ts`: importar `createDraftOperation` e acrescentar `.registerWrite(createDraftOperation(readers.sales))` depois de `createSaleOperation`.

- [ ] **Step 7: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts -t "criar_rascunho"` e `npm run backend:typecheck`
Expected: PASS nos 3 testes, sem erros de tipos.

- [ ] **Step 8: Deixar no working tree (não commitar).**

### Task 3.2: `confirmar_venda`

**Files:**
- Modify: `backend/src/assistant/tools/sale-draft-operations.ts`
- Modify: `backend/src/assistant/tools/index.ts`
- Test: `backend/tests/nero-sales-drafts.test.ts`

- [ ] **Step 1: Testes que falham**

```ts
describe('confirmar_venda', () => {
  it('rascunho de proposta: resumo avisa o ganho e a confirmação aplica a RN-9', async () => {
    const { saleId, opportunityId } = await f.proposalDraft();
    const sale = await f.row(saleId);
    const ctx = await f.neroContext();
    const proposed = await propose(ctx, 'confirmar_venda', { numero_pedido: sale.orderCode });
    expect(summary(proposed)).toMatch(new RegExp(`Confirmar pedido ${sale.orderCode} — Venda para .+ · A proposta P-\\d{6} passa a convertida e a negociação será marcada como ganha\\.`));
    expect((await confirm(ctx, proposed)).status).toBe('EXECUTED');
    const [opportunity] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, opportunityId));
    expect(opportunity.commercialStatus).toBe('WON');
    expect((await f.row(saleId)).status).toBe('CONFIRMED');
  });

  it('pendências do rascunho voltam como causa, sem botões', async () => {
    const draft = await f.draft({ soldOn: null, installments: [] });
    const proposed = await propose(await f.neroContext(), 'confirmar_venda', { numero_pedido: draft.orderCode });
    expect(proposed).toMatchObject({ ok: false, cause: { kind: 'VALIDATION', message: 'Informe a data da venda. Adicione pelo menos uma forma de pagamento.' } });
  });

  it('já confirmado e cancelado são recusados com mensagem', async () => {
    const sale = await f.confirmed();
    const ctx = await f.neroContext();
    expect(await propose(ctx, 'confirmar_venda', { numero_pedido: sale.orderCode })).toMatchObject({ ok: false, cause: { message: `O pedido ${sale.orderCode} já está confirmado.` } });
    await f.sales.cancel(f.seed.companyId, sale.id, f.seed.ownerId, sale.version, 'Teste');
    expect(await propose(ctx, 'confirmar_venda', { numero_pedido: sale.orderCode })).toMatchObject({ ok: false, cause: { message: `O pedido ${sale.orderCode} está cancelado e não pode ser confirmado.` } });
  });

  it('rascunho salvo no site depois do resumo: conflito; clique duplo não grava duas vezes', async () => {
    const draft = await f.draft();
    const ctx = await f.neroContext();
    const stale = await propose(ctx, 'confirmar_venda', { numero_pedido: draft.orderCode });
    await f.sales.update(await f.actor(), draft.id, { ...f.input({ notes: 'mudou' }), expectedVersion: draft.version }, 'test');
    expect(await confirm(ctx, stale)).toMatchObject({ status: 'FAILED', cause: { message: VERSION_CONFLICT_MESSAGE } });
    const fresh = await propose(ctx, 'confirmar_venda', { numero_pedido: draft.orderCode });
    const [first, second] = await Promise.all([confirm(ctx, fresh), confirm(ctx, fresh)]);
    expect([first.status, second.status].sort()).toEqual(['ALREADY_EXECUTED', 'EXECUTED']);
  });

  it('lote "completa e confirma" com recebimento exige finance.receive', async () => {
    const seller = await f.member([...SELLER]);
    const draft = await f.draft({ installments: [{ paymentMethod: 'PIX', amount: '1000.00', receivedOn: '2030-01-10' }] });
    const proposed = await propose(await f.neroContext(seller), 'confirmar_venda', { numero_pedido: draft.orderCode });
    expect(proposed).toMatchObject({ ok: false, cause: { kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE } });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts -t "confirmar_venda"`
Expected: FAIL ("Operação não permitida para o seu usuário").

- [ ] **Step 3: Implementar** (acrescentar a `sale-draft-operations.ts`)

```ts
const saleRef = z.object({ numero_pedido: orderNumber }).strict();

function assertVersion(actual: number, expected: string | undefined) {
  if (expected !== undefined && String(actual) !== expected) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
}

/** Confirma um rascunho, inclusive de proposta (D-P5): o resumo mostra o efeito no CRM calculado pelo domínio. */
export function confirmSaleOperation(salesService: SalesService): WriteOperation<z.output<typeof saleRef>> {
  return {
    kind: 'WRITE', name: 'confirmar_venda', permission: 'sales.create', versionScope: 'sale', requiresVersion: true,
    versionKey: (args) => args.numero_pedido,
    description: 'Confirma um pedido em rascunho, gerando as contas a receber. dados: {"numero_pedido": "12345"}. Se faltar algo, complete com alterar_venda antes, na mesma proposta.',
    schema: saleRef,
    summarize: (args) => `Confirmar pedido ${String(args.numero_pedido)}`,
    async execute(tx, ctx, args, options) {
      const sale = await lockSaleForWrite(tx, ctx.companyId, { orderCode: args.numero_pedido });
      if (sale.status === 'CONFIRMED') throw new ConflictException(`O pedido ${sale.orderCode} já está confirmado.`);
      if (sale.status === 'CANCELED') throw new ConflictException(`O pedido ${sale.orderCode} está cancelado e não pode ser confirmado.`);
      assertVersion(sale.version, options.expectedVersion);
      const { crm } = await salesService.confirmDraftInTx(tx as SalesTx, ctx.actor, sale.id, sale.version, 'tool:confirmar_venda');
      const detail = await salesService.getInTx(tx as SalesTx, ctx.companyId, sale.id);
      return {
        entityId: sale.id, label: `Pedido ${sale.orderCode} confirmado — ${detail.customerNameSnapshot} — ${money(detail.totalAmount)}`,
        version: String(sale.version), versionKey: sale.orderCode,
        summary: `Confirmar pedido ${sale.orderCode} — ${saleLine(detail, detail.items, detail.installments)}${crm ? ` · ${crmConfirmedLine(crm)}` : ''}`,
      };
    },
  };
}
```

- [ ] **Step 4: Registrar:** `.registerWrite(confirmSaleOperation(readers.sales))` depois de `createDraftOperation`.

- [ ] **Step 5: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts -t "confirmar_venda"`
Expected: PASS nos 5 testes. A mensagem do 422 vem de `SALE_NOT_READY` repassado por `translateError` como `VALIDATION`.

- [ ] **Step 6: Deixar no working tree (não commitar).**

### Task 3.3: `descartar_rascunho`

**Files:**
- Modify: `backend/src/assistant/tools/sale-draft-operations.ts`
- Modify: `backend/src/assistant/tools/index.ts`
- Test: `backend/tests/nero-sales-drafts.test.ts`

- [ ] **Step 1: Testes que falham**

```ts
describe('descartar_rascunho', () => {
  it('descarta o próprio rascunho; o log sai só depois do commit', async () => {
    const draft = await f.draft();
    const ctx = await f.neroContext();
    const spy = vi.spyOn(Logger.prototype, 'log');
    const proposed = await propose(ctx, 'descartar_rascunho', { numero_pedido: draft.orderCode });
    expect(summary(proposed)).toContain(`Descartar o rascunho ${draft.orderCode} (Roberto Lima, R$ 1.000,00). O rascunho e os anexos serão apagados.`);
    expect(spy.mock.calls.some(([entry]) => (entry as { event?: string })?.event === 'sale_draft_discarded')).toBe(false);
    expect((await confirm(ctx, proposed)).status).toBe('EXECUTED');
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ event: 'sale_draft_discarded', saleId: draft.id }));
    spy.mockRestore();
    expect(await f.row(draft.id)).toBeUndefined();
  });

  it('rascunho de proposta: avisa que a proposta continua aceita', async () => {
    const { saleId } = await f.proposalDraft();
    const sale = await f.row(saleId);
    const proposed = await propose(await f.neroContext(), 'descartar_rascunho', { numero_pedido: sale.orderCode });
    expect(summary(proposed)).toMatch(/A proposta P-\d{6} continua aceita e poderá gerar outro pedido\./);
  });

  it('D25: rascunho de outra pessoa exige sales.delete; confirmado é recusado', async () => {
    const author = await f.member([...SELLER]);
    const other = await f.member([...SELLER]);
    const draft = await f.draft({}, author);
    expect(await propose(await f.neroContext(other), 'descartar_rascunho', { numero_pedido: draft.orderCode })).toMatchObject({ ok: false, cause: { kind: 'FORBIDDEN' } });
    const sale = await f.confirmed();
    expect(await propose(await f.neroContext(), 'descartar_rascunho', { numero_pedido: sale.orderCode })).toMatchObject({ ok: false,
      cause: { message: `Só rascunhos podem ser descartados. O pedido ${sale.orderCode} está confirmado; para excluir, use o cancelamento com motivo.` } });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts -t "descartar_rascunho"`
Expected: FAIL ("Operação não permitida para o seu usuário").

- [ ] **Step 3: Implementar** (acrescentar a `sale-draft-operations.ts`)

```ts
/** Descarte do rascunho (D-P9). D25 fica no domínio: o próprio exige sales.create; o de outra pessoa, sales.delete. */
export function discardDraftOperation(salesService: SalesService): WriteOperation<z.output<typeof saleRef>> {
  return {
    kind: 'WRITE', name: 'descartar_rascunho', permission: ['sales.create', 'sales.delete'], versionScope: 'sale', requiresVersion: true,
    versionKey: (args) => args.numero_pedido,
    description: 'Apaga um pedido em rascunho e os anexos dele. dados: {"numero_pedido": "12345"}. Pedido confirmado não é descartado: use cancelar_venda com motivo.',
    schema: saleRef,
    summarize: (args) => `Descartar rascunho ${String(args.numero_pedido)}`,
    async execute(tx, ctx, args, options) {
      const sale = await lockSaleForWrite(tx, ctx.companyId, { orderCode: args.numero_pedido });
      if (sale.status === 'CONFIRMED') throw new ConflictException(`Só rascunhos podem ser descartados. O pedido ${sale.orderCode} está confirmado; para excluir, use o cancelamento com motivo.`);
      if (sale.status === 'CANCELED') throw new ConflictException(`O pedido ${sale.orderCode} já está cancelado.`);
      assertVersion(sale.version, options.expectedVersion);
      let proposalLine = '';
      if (sale.sourceProposalId) {
        const [proposal] = await tx.select({ number: crmProposals.proposalNumber }).from(crmProposals)
          .where(and(eq(crmProposals.companyId, ctx.companyId), eq(crmProposals.id, sale.sourceProposalId))).limit(1);
        if (proposal) proposalLine = ` A proposta ${proposalCode(proposal.number)} continua aceita e poderá gerar outro pedido.`;
      }
      const { log } = await salesService.discardDraftInTx(tx as SalesTx, ctx.actor, sale.id, sale.version, 'tool:descartar_rascunho');
      return {
        entityId: sale.id, label: `Rascunho ${sale.orderCode} descartado`, version: String(sale.version), versionKey: sale.orderCode, logs: [log],
        summary: `Descartar o rascunho ${sale.orderCode} (${sale.customerNameSnapshot}, ${money(sale.totalAmount)}). O rascunho e os anexos serão apagados.${proposalLine}`,
      };
    },
  };
}
```

- [ ] **Step 4: Registrar:** `.registerWrite(discardDraftOperation(readers.sales))` depois de `confirmSaleOperation`.

- [ ] **Step 5: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts -t "descartar_rascunho"` e `npm run backend:typecheck`
Expected: PASS nos 3 testes, sem erros de tipos.

- [ ] **Step 6: Deixar no working tree (não commitar).**

### Task 3.4: `consultar_venda` com número do item e pendências (Spec §6.8)

**Files:**
- Modify: `backend/src/assistant/tools/sales-tools.ts:66-88`
- Test: `backend/tests/nero-sales-drafts.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
describe('consultar_venda', () => {
  it('mostra o número de cada item e, no rascunho, o que falta para confirmar', async () => {
    const draft = await f.draft({ soldOn: null, installments: [] });
    const ctx = await f.neroContext();
    const tool = nero.registry.readTools(ctx).find((item) => item.name === 'consultar_venda')!;
    const result = await tool.run(ctx, { numero_pedido: draft.orderCode });
    expect(result.output.itens).toEqual([expect.objectContaining({ numero: 1, servico: 'Consultoria' })]);
    expect(result.output.pendencias).toEqual(['Informe a data da venda.', 'Adicione pelo menos uma forma de pagamento.']);
    expect(result.memory).toContain('Falta para confirmar: Informe a data da venda. Adicione pelo menos uma forma de pagamento.');
    const sale = await f.confirmed();
    const confirmed = await tool.run(ctx, { numero_pedido: sale.orderCode });
    expect(confirmed.output.pendencias).toBeUndefined();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts -t "consultar_venda"`
Expected: FAIL, porque `itens[0]` não tem `numero` e não existem `pendencias`.

- [ ] **Step 3: Implementar** em `createSaleDetailTool`, depois de `const sale = presentSale(...)`:

```ts
      const pending = sale.status === 'DRAFT'
        ? (await db.transaction((tx) => salesService.confirmationIssuesInTx(tx as unknown as SalesTx, ctx.companyId, sale.id), { accessMode: 'read only' })).map((issue) => issue.message)
        : [];
```

- No `compact({...})`, trocar a linha de `itens` por `itens: sale.items.map((item) => ({ numero: item.position, servico: item.serviceNameSnapshot, descricao: item.descriptionSnapshot, quantidade: item.quantity, total: item.totalAmount })),` e acrescentar `pendencias: pending.length ? pending : undefined,`. O `compact` remove `undefined`; confira em `read-support.ts` (`clean`). Se ele não remover, monte o objeto com `...(pending.length ? { pendencias: pending } : {})`.
- O `memory` passa a: ``memory: `Pedido ${sale.orderCode}: ${sale.customerNameSnapshot}, ${money(sale.totalAmount)}, ${label(sale.status)}.${pending.length ? ` Falta para confirmar: ${pending.join(' ')}` : ''}`,``
- Importar `type SalesTx` de `../../sales/sales.service.js`.
- A `description` ganha: " Itens têm número (use em alterar_venda). Em rascunho, mostra o que falta para confirmar."

- [ ] **Step 4: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts -t "consultar_venda"`
Expected: PASS.

- [ ] **Step 5: Deixar no working tree (não commitar).**

### Task 3.5: Prompt da Etapa 3 (D-P3, D-P5)

**Files:**
- Modify: `backend/src/assistant/prompt.ts:4, :15, :28-31`
- Test: `backend/tests/nero-sales-drafts.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
import { buildInstructions, NERO_PROMPT_VERSION } from '../src/assistant/prompt.js';

describe('prompt da Etapa 3', () => {
  it('orienta rascunho, confirmação e descarte', () => {
    const text = buildInstructions({ companyName: 'Empresa', today: '2030-01-10', companyCount: 1, canWrite: true, pendingSummary: null });
    expect(NERO_PROMPT_VERSION).toBe('2026-11-30.2');
    expect(text).toContain('Quer que eu deixe a venda em rascunho ou vai me informar a forma de pagamento?');
    expect(text).toContain('confirmar vendas, descartar rascunhos');
    expect(text).toContain('alterar_venda e confirmar_venda na mesma proposta');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts -t "prompt da Etapa 3"`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- `export const NERO_PROMPT_VERSION = '2026-11-30.2';`
- Na orientação de permissão (:15), trocar "consultar, lançar ou cancelar vendas" por "consultar, lançar, confirmar ou cancelar vendas, descartar rascunhos".
- Na regra de vendas (:28), acrescentar ao fim do texto: " Se o usuário pedir para lançar uma venda sem dizer a forma de pagamento, pergunte: \"Quer que eu deixe a venda em rascunho ou vai me informar a forma de pagamento?\"".
- Depois da linha "- \"Metade agora e metade depois\" …" (:30), acrescentar:

```ts
      '- Rascunho: use criar_rascunho só quando o usuário pedir ou aceitar deixar em rascunho. Bastam cliente e pelo menos um serviço; data e pagamento podem ficar para depois.',
      '- Para ver o que falta num rascunho, use consultar_venda. Para completar e confirmar, proponha alterar_venda e confirmar_venda na mesma proposta. Para apagar um rascunho, use descartar_rascunho.',
      '- Se o resumo disser que a negociação será marcada como ganha, não repita nem contradiga o aviso: o usuário confere no resumo.',
```

- [ ] **Step 4: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-drafts.test.ts`
Expected: PASS no arquivo inteiro.

- [ ] **Step 5: Deixar no working tree (não commitar).**

### Task 3.6: Fechamento da Etapa 3

**Files:**
- Delete (depois da aprovação do Revisor): `backend/tests/nero-sales-drafts.test.ts`

- [ ] **Step 1: Tipos e suíte**

Run: `npm run backend:typecheck` e `npm run backend:test`
Expected: sem erros; todos os testes passam.

- [ ] **Step 2: Entregar ao Revisor.** A concorrência entre `confirmar_venda` e o descarte pelo site é coberta na Task 5.3, junto dos demais testes de concorrência. Com a etapa aprovada, apagar o arquivo de teste acima, e também `test-results` ou `coverage`, se existirem. Manter a fixture.

- [ ] **Step 3: Deixar no working tree (não commitar).**

---

## Etapa 4: `alterar_venda` (Spec §6.3, D-N2, D-N3, D-N8, D-N9)

### Task 4.1: Conversor `sale-patch.ts`

**Files:**
- Create: `backend/src/assistant/tools/sale-patch.ts`
- Test: `backend/tests/nero-sales-patch.test.ts`

- [ ] **Step 1: Teste que falha** (puro, sem banco)

```ts
// TEMPORÁRIO: Etapa 4. Apagar na Task 4.5.
import { describe, expect, it } from 'vitest';
import { applySalePatch, patchArgs, type PatchSource } from '../src/assistant/tools/sale-patch.js';

const item = (position: number, over: Partial<PatchSource['items'][number]> = {}) => ({ id: `item-${position}`, position, serviceId: 'svc', quantity: '1.0000', unitPrice: '800.00', discountAmount: '0.00',
  descriptionSnapshot: `desc ${position}`, performedOn: '2030-01-05', taxSnapshot: { profileId: 'tax-1' }, ...over });
const part = (number: number, over: Partial<PatchSource['installments'][number]> = {}) => ({ id: `part-${number}`, number, paymentMethod: 'PIX', amount: '400.00', dueOn: '2030-02-10', initialReceivedOn: null, ...over });
const source = (status: 'DRAFT' | 'CONFIRMED'): PatchSource => ({ status, orderCode: '12345', customerId: 'cust', soldOn: '2030-01-10', workOrderNumber: 'OS-9', notes: 'antiga', fiscalSeriesId: 'serie-inativa',
  items: [item(1), item(2)], installments: [part(1), part(2, { amount: '1200.00' })] });
const args = (raw: Record<string, unknown>) => patchArgs.parse({ numero_pedido: '12345', ...raw });

describe('applySalePatch', () => {
  it('confirmada: mudança só de observações preserva ids, série, OS, anexos e snapshots', () => {
    const { kind, input, map } = applySalePatch(source('CONFIRMED'), args({ observacoes: 'nova' }));
    expect(kind).toBe('CONFIRMED');
    expect(input).toEqual({
      customerId: 'cust', fiscalSeriesId: 'serie-inativa', workOrderNumber: 'OS-9', notes: 'nova', soldOn: '2030-01-10',
      items: [{ id: 'item-1', serviceId: 'svc', quantity: '1.0000', unitPrice: '800.00', discountAmount: '0.00' }, { id: 'item-2', serviceId: 'svc', quantity: '1.0000', unitPrice: '800.00', discountAmount: '0.00' }],
      installments: [{ id: 'part-1', paymentMethod: 'PIX', amount: '400.00', dueOn: '2030-02-10' }, { id: 'part-2', paymentMethod: 'PIX', amount: '1200.00', dueOn: '2030-02-10' }],
    });
    expect('attachmentIds' in input).toBe(false);
    expect(map.items).toEqual([{ from: 1, to: 1 }, { from: 2, to: 2 }]);
  });

  it('rascunho: espelha o editor do site (taxProfileId do snapshot, descrição e data de execução gravadas, sem ids)', () => {
    const { kind, input } = applySalePatch(source('DRAFT'), args({ os: null }));
    expect(kind).toBe('DRAFT');
    expect(input.workOrderNumber).toBeNull();
    expect(input.items[0]).toEqual({ serviceId: 'svc', taxProfileId: 'tax-1', quantity: '1.0000', unitPrice: '800.00', discountAmount: '0.00', description: 'desc 1', performedOn: '2030-01-05' });
    expect(input.installments[0]).toEqual({ paymentMethod: 'PIX', amount: '400.00', dueOn: '2030-02-10' });
  });

  it('incluir, alterar e remover com mapa de posições', () => {
    const { input, map } = applySalePatch(source('CONFIRMED'), args({
      itens: { alterar: [{ item: 2, quantidade: '2', valor_unitario: '700' }], remover: [1], incluir: [{ servico_id: '00000000-0000-4000-8000-000000000001', valor_unitario: '100,50' }] },
      parcelas: { alterar: [{ parcela: 2, vencimento: '2030-03-10', forma: 'BOLETO' }], incluir: [{ forma: 'CARTAO_CREDITO', valor: '100.50', vencimento: '2030-04-10' }] },
    }));
    expect(input.items).toEqual([
      { id: 'item-2', serviceId: 'svc', quantity: '2.0000', unitPrice: '700.00', discountAmount: '0.00' },
      { serviceId: '00000000-0000-4000-8000-000000000001', quantity: '1.0000', unitPrice: '100.50', discountAmount: '0.00' },
    ]);
    expect(map.items).toEqual([{ from: 2, to: 1 }, { from: null, to: 2 }]);
    expect(input.installments[1]).toEqual({ id: 'part-2', paymentMethod: 'BOLETO', amount: '1200.00', dueOn: '2030-03-10' });
    expect(map.installments).toEqual([{ from: 1, to: 1 }, { from: 2, to: 2 }, { from: null, to: 3 }]);
  });

  it('recusas', () => {
    const confirmed = source('CONFIRMED');
    expect(() => applySalePatch(confirmed, args({}))).toThrow('Diga o que deve mudar no pedido 12345.');
    expect(() => applySalePatch(confirmed, args({ itens: { remover: [4] } }))).toThrow('O pedido 12345 não tem o item 4.');
    expect(() => applySalePatch(confirmed, args({ parcelas: { remover: [3] } }))).toThrow('O pedido 12345 não tem a parcela 3.');
    expect(() => applySalePatch(confirmed, args({ itens: { alterar: [{ item: 2, quantidade: '3' }], remover: [2] } }))).toThrow('O item 2 aparece mais de uma vez nas mudanças; diga só o que deve acontecer com ele.');
    expect(() => applySalePatch(confirmed, args({ parcelas: { alterar: [{ parcela: 2, vencimento: '2030-03-10', recebida_em: '2030-01-10' }] } }))).toThrow('Na parcela 2, informe o vencimento ou a data em que foi recebida (só um dos dois).');
    expect(() => applySalePatch(confirmed, args({ parcelas: { alterar: [{ parcela: 1, recebida_em: '2030-01-10' }] } }))).toThrow('Para registrar o pagamento de uma parcela de pedido confirmado, use a baixa.');
    expect(() => applySalePatch(confirmed, args({ itens: { remover: [1, 2] } }))).toThrow('Um pedido confirmado precisa de pelo menos um serviço e uma parcela.');
  });

  it('rascunho aceita trocar a parcela para recebida e ficar sem itens', () => {
    const { input } = applySalePatch(source('DRAFT'), args({ itens: { remover: [1, 2] }, parcelas: { alterar: [{ parcela: 1, recebida_em: '2030-01-10' }] } }));
    expect(input.items).toEqual([]);
    expect(input.installments[0]).toEqual({ paymentMethod: 'PIX', amount: '400.00', receivedOn: '2030-01-10' });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-patch.test.ts`
Expected: FAIL (o módulo ainda não existe).

- [ ] **Step 3: Criar `sale-patch.ts`**

```ts
// backend/src/assistant/tools/sale-patch.ts
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import type { SaleDetail } from '../../sales/sales.service.js';
import type { UpdateConfirmedSaleInput, UpdateSaleInput } from '../../sales/sales.schemas.js';
import { itemCriacao, parcelaCriacao } from './sale-operations.js';
import { isoDate, orderNumber, PAYMENT_METHODS, PAYMENT_NAMES, toMoney, toQuantity } from './sale-support.js';

const itemMudanca = z.object({ item: z.number().int().positive(), quantidade: z.string().optional(), valor_unitario: z.string().optional(),
  desconto: z.string().optional(), descricao: z.string().trim().min(1).max(2000).optional() }).strict();
const parcelaMudanca = z.object({ parcela: z.number().int().positive(), forma: z.enum(PAYMENT_NAMES).optional(), valor: z.string().optional(),
  vencimento: isoDate.optional(), recebida_em: isoDate.optional() }).strict();

/** Mudanças pedidas pelo modelo (campo ausente = não muda; null em os/observacoes apaga). */
export const patchArgs = z.object({
  numero_pedido: orderNumber,
  cliente_id: z.uuid().optional(),
  data: isoDate.optional(),
  os: z.string().trim().min(1).max(40).nullable().optional(),
  observacoes: z.string().trim().min(1).max(2000).nullable().optional(),
  itens: z.object({ incluir: z.array(itemCriacao).max(20).optional(), alterar: z.array(itemMudanca).max(20).optional(), remover: z.array(z.number().int().positive()).max(100).optional() }).strict().optional(),
  parcelas: z.object({ incluir: z.array(parcelaCriacao).max(12).optional(), alterar: z.array(parcelaMudanca).max(12).optional(), remover: z.array(z.number().int().positive()).max(100).optional() }).strict().optional(),
}).strict();
export type PatchArgs = z.output<typeof patchArgs>;

type Item = SaleDetail['items'][number];
type Part = SaleDetail['installments'][number];
export type PatchSource = Pick<SaleDetail, 'status' | 'orderCode' | 'customerId' | 'soldOn' | 'workOrderNumber' | 'notes' | 'fiscalSeriesId'> & {
  items: Array<Pick<Item, 'id' | 'position' | 'serviceId' | 'quantity' | 'unitPrice' | 'discountAmount' | 'descriptionSnapshot' | 'performedOn'> & { taxSnapshot: unknown }>;
  installments: Array<Pick<Part, 'id' | 'number' | 'paymentMethod' | 'amount' | 'dueOn' | 'initialReceivedOn'>>;
};
export type PatchMap = { items: Array<{ from: number | null; to: number }>; installments: Array<{ from: number | null; to: number }> };
export type SalePatch =
  | { kind: 'DRAFT'; input: Omit<UpdateSaleInput, 'expectedVersion'>; map: PatchMap }
  | { kind: 'CONFIRMED'; input: Omit<UpdateConfirmedSaleInput, 'expectedVersion'>; map: PatchMap };
type Method = UpdateSaleInput['installments'][number]['paymentMethod'];

/** Confere números citados: existem no pedido e aparecem uma vez só entre alterar e remover. */
function checkNumbers(code: string, existing: Set<number>, numbers: number[], noun: 'o item' | 'a parcela') {
  const seen = new Set<number>();
  for (const n of numbers) {
    if (!existing.has(n)) throw new BadRequestException(`O pedido ${code} não tem ${noun} ${n}.`);
    if (seen.has(n)) {
      const [article, pronoun] = noun === 'o item' ? ['O item', 'ele'] : ['A parcela', 'ela'];
      throw new BadRequestException(`${article} ${n} aparece mais de uma vez nas mudanças; diga só o que deve acontecer com ${pronoun}.`);
    }
    seen.add(n);
  }
}

/**
 * Lugar único (D-N3) que transforma as mudanças pedidas na entrada completa do domínio.
 * Preserva tudo o que não foi citado: série fiscal (inclusive inativa ou nula), OS, observações, anexos (attachmentIds ausente),
 * ids na venda confirmada e, no rascunho, regra tributária, descrição e data de execução, como o editor do site (SaleEditor.tsx:88).
 */
export function applySalePatch(before: PatchSource, args: PatchArgs): SalePatch {
  const code = before.orderCode;
  const confirmed = before.status === 'CONFIRMED';
  const lists = [args.itens?.incluir, args.itens?.alterar, args.itens?.remover, args.parcelas?.incluir, args.parcelas?.alterar, args.parcelas?.remover];
  if (args.cliente_id === undefined && args.data === undefined && !('os' in args) && !('observacoes' in args) && !lists.some((list) => list?.length)) {
    throw new BadRequestException(`Diga o que deve mudar no pedido ${code}.`);
  }
  const sortedItems = [...before.items].sort((a, b) => a.position - b.position);
  const sortedParts = [...before.installments].sort((a, b) => a.number - b.number);
  checkNumbers(code, new Set(sortedItems.map((i) => i.position)), [...(args.itens?.alterar ?? []).map((c) => c.item), ...(args.itens?.remover ?? [])], 'o item');
  checkNumbers(code, new Set(sortedParts.map((p) => p.number)), [...(args.parcelas?.alterar ?? []).map((c) => c.parcela), ...(args.parcelas?.remover ?? [])], 'a parcela');

  const map: PatchMap = { items: [], installments: [] };
  const itemChanges = new Map((args.itens?.alterar ?? []).map((change) => [change.item, change]));
  const removedItems = new Set(args.itens?.remover ?? []);
  const items: Array<Record<string, unknown>> = [];
  for (const item of sortedItems) {
    if (removedItems.has(item.position)) continue;
    const change = itemChanges.get(item.position);
    const quantity = change?.quantidade !== undefined ? toQuantity(change.quantidade) : item.quantity;
    const unitPrice = change?.valor_unitario !== undefined ? toMoney(change.valor_unitario, 'valor unitário') : item.unitPrice;
    const discountAmount = change?.desconto !== undefined ? toMoney(change.desconto, 'desconto') : item.discountAmount;
    items.push(confirmed
      ? { id: item.id, serviceId: item.serviceId, quantity, unitPrice, discountAmount, ...(change?.descricao !== undefined ? { description: change.descricao } : {}) }
      : { serviceId: item.serviceId, taxProfileId: (item.taxSnapshot as { profileId?: string } | null)?.profileId ?? null, quantity, unitPrice, discountAmount,
          description: change?.descricao ?? item.descriptionSnapshot, performedOn: item.performedOn });
    map.items.push({ from: item.position, to: items.length });
  }
  for (const added of args.itens?.incluir ?? []) {
    items.push({ serviceId: added.servico_id, quantity: toQuantity(added.quantidade), unitPrice: toMoney(added.valor_unitario, 'valor unitário'),
      discountAmount: added.desconto ? toMoney(added.desconto, 'desconto') : '0.00', ...(added.descricao ? { description: added.descricao } : {}) });
    map.items.push({ from: null, to: items.length });
  }

  const partChanges = new Map((args.parcelas?.alterar ?? []).map((change) => [change.parcela, change]));
  const removedParts = new Set(args.parcelas?.remover ?? []);
  const installments: Array<Record<string, unknown>> = [];
  for (const part of sortedParts) {
    if (removedParts.has(part.number)) continue;
    const change = partChanges.get(part.number);
    if (change?.vencimento && change.recebida_em) throw new BadRequestException(`Na parcela ${part.number}, informe o vencimento ou a data em que foi recebida (só um dos dois).`);
    if (confirmed && change?.recebida_em) throw new BadRequestException('Para registrar o pagamento de uma parcela de pedido confirmado, use a baixa.');
    const receivedOn = change?.recebida_em ?? (change?.vencimento ? null : part.initialReceivedOn);
    const dueOn = change?.vencimento ?? (change?.recebida_em ? null : part.dueOn);
    const base = { ...(confirmed ? { id: part.id } : {}), paymentMethod: (change?.forma ? PAYMENT_METHODS[change.forma] : part.paymentMethod) as Method,
      amount: change?.valor !== undefined ? toMoney(change.valor, `valor da parcela ${part.number}`) : part.amount };
    installments.push(receivedOn ? { ...base, receivedOn } : { ...base, dueOn });
    map.installments.push({ from: part.number, to: installments.length });
  }
  for (const [index, added] of (args.parcelas?.incluir ?? []).entries()) {
    if (!!added.vencimento === !!added.recebida_em) throw new BadRequestException(`Na parcela nova ${index + 1}, informe o vencimento ou a data em que já foi recebida (só um dos dois).`);
    const base = { paymentMethod: PAYMENT_METHODS[added.forma] as Method, amount: toMoney(added.valor, `valor da parcela nova ${index + 1}`) };
    installments.push(added.recebida_em ? { ...base, receivedOn: added.recebida_em } : { ...base, dueOn: added.vencimento! });
    map.installments.push({ from: null, to: installments.length });
  }
  if (confirmed && (!items.length || !installments.length)) throw new BadRequestException('Um pedido confirmado precisa de pelo menos um serviço e uma parcela.');

  const header = {
    customerId: args.cliente_id ?? before.customerId,
    fiscalSeriesId: before.fiscalSeriesId,
    workOrderNumber: 'os' in args ? args.os ?? null : before.workOrderNumber,
    notes: 'observacoes' in args ? args.observacoes ?? null : before.notes,
  };
  return confirmed
    ? { kind: 'CONFIRMED', input: { ...header, soldOn: args.data ?? before.soldOn!, items, installments } as Omit<UpdateConfirmedSaleInput, 'expectedVersion'>, map }
    : { kind: 'DRAFT', input: { ...header, soldOn: args.data ?? before.soldOn, items, installments } as Omit<UpdateSaleInput, 'expectedVersion'>, map };
}
```

- [ ] **Step 4: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-patch.test.ts` e `npm run backend:typecheck`
Expected: PASS nos 5 testes, sem erros de tipos.

- [ ] **Step 5: Deixar no working tree (não commitar).**

### Task 4.2: Resumo por diferença (`describeSaleChanges`)

**Files:**
- Modify: `backend/src/assistant/tools/sale-summary.ts`
- Test: `backend/tests/nero-sales-patch.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
import { describeSaleChanges } from '../src/assistant/tools/sale-summary.js';

describe('describeSaleChanges', () => {
  const head = { customerNameSnapshot: 'Roberto Lima', soldOn: '2030-01-10', workOrderNumber: null as string | null, notes: 'antiga' as string | null, totalAmount: '1000.00' };
  const it1 = { position: 1, serviceNameSnapshot: 'Consultoria', quantity: '1.0000', unitPrice: '100.00', discountAmount: '0.00', descriptionSnapshot: 'a' };
  const p1 = { number: 1, paymentMethod: 'PIX', amount: '500.00', dueOn: '2030-12-10', initialReceivedOn: null as string | null };

  it('lista só o que muda, na ordem cabeçalho, itens, parcelas e total', () => {
    const before = { ...head, items: [it1, { ...it1, position: 2, serviceNameSnapshot: 'Suporte' }], installments: [p1, { ...p1, number: 2, paymentMethod: 'BOLETO', amount: '50.00' }] };
    const after = { ...head, soldOn: '2030-01-12', workOrderNumber: '123', notes: null, totalAmount: '1200.00',
      items: [{ ...it1, quantity: '2.0000', unitPrice: '120.00', discountAmount: '10.00', descriptionSnapshot: 'b' }, { ...it1, position: 2, serviceNameSnapshot: 'Implantação' }],
      installments: [{ ...p1, dueOn: '2030-12-15', amount: '400.00', paymentMethod: 'BOLETO' }, { ...p1, number: 2, paymentMethod: 'CREDIT_CARD', amount: '100.00', dueOn: '2031-01-10' }] };
    const map = { items: [{ from: 1, to: 1 }, { from: null, to: 2 }], installments: [{ from: 1, to: 1 }, { from: null, to: 2 }] };
    expect(describeSaleChanges(before, after, map)).toEqual([
      'Data: 10/01/2030 → 12/01/2030', 'OS: (vazio) → 123', 'Obs.: apagadas',
      'Item 1 (Consultoria): quantidade 1 → 2; valor unitário R$ 100,00 → R$ 120,00; desconto R$ 0,00 → R$ 10,00; descrição alterada',
      '+ Implantação 1 × R$ 100,00', '− item 2 (Suporte)',
      'Parcela 1: vence 10/12/2030 → 15/12/2030; valor R$ 500,00 → R$ 400,00; Pix → boleto',
      '+ parcela crédito R$ 100,00 vence em 10/01/2031', '− parcela 2 (boleto R$ 50,00)',
      'Total: R$ 1.000,00 → R$ 1.200,00',
    ]);
  });

  it('nada muda: lista vazia', () => {
    const sale = { ...head, items: [it1], installments: [p1] };
    expect(describeSaleChanges(sale, sale, { items: [{ from: 1, to: 1 }], installments: [{ from: 1, to: 1 }] })).toEqual([]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-patch.test.ts -t "describeSaleChanges"`
Expected: FAIL (`describeSaleChanges` ainda não é exportado).

- [ ] **Step 3: Implementar** (acrescentar a `sale-summary.ts`)

```ts
type DiffItem = ItemRow & { position: number };
type DiffSale = SaleHead & { customerNameSnapshot: string; items: DiffItem[]; installments: PartRow[] };
type DiffMap = { items: Array<{ from: number | null; to: number }>; installments: Array<{ from: number | null; to: number }> };
const dateText = (value: string | null, empty: string) => value ? brDate(value) : empty;
const partState = (part: PartRow) => part.initialReceivedOn ? `recebida em ${brDate(part.initialReceivedOn)}` : `vence ${dateText(part.dueOn, '(sem data)')}`;

/** Diferenças entre o gravado antes e depois (D-N9), na ordem: cabeçalho, itens, parcelas, total. As linhas são lidas do banco, nunca dos argumentos. */
export function describeSaleChanges(before: DiffSale, after: DiffSale, map: DiffMap): string[] {
  const lines: string[] = [];
  if (before.customerNameSnapshot !== after.customerNameSnapshot) lines.push(`Cliente: ${before.customerNameSnapshot} → ${after.customerNameSnapshot}`);
  if (before.soldOn !== after.soldOn) lines.push(`Data: ${dateText(before.soldOn, '(vazia)')} → ${dateText(after.soldOn, '(vazia)')}`);
  if (before.workOrderNumber !== after.workOrderNumber) lines.push(`OS: ${before.workOrderNumber ?? '(vazio)'} → ${after.workOrderNumber ?? '(vazio)'}`);
  if (before.notes !== after.notes) lines.push(after.notes ? `Obs.: ${shorten(after.notes, 60)}` : 'Obs.: apagadas');

  const kept = new Set(map.items.flatMap((entry) => entry.from === null ? [] : [entry.from]));
  for (const entry of map.items) {
    const next = after.items.find((item) => item.position === entry.to)!;
    if (entry.from === null) { lines.push(`+ ${itemText(next)}`); continue; }
    const prev = before.items.find((item) => item.position === entry.from)!;
    const parts = [
      prev.quantity !== next.quantity ? `quantidade ${quantityText(prev.quantity)} → ${quantityText(next.quantity)}` : null,
      prev.unitPrice !== next.unitPrice ? `valor unitário ${money(prev.unitPrice)} → ${money(next.unitPrice)}` : null,
      prev.discountAmount !== next.discountAmount ? `desconto ${money(prev.discountAmount)} → ${money(next.discountAmount)}` : null,
      (prev.descriptionSnapshot ?? null) !== (next.descriptionSnapshot ?? null) ? 'descrição alterada' : null,
    ].filter(Boolean);
    if (parts.length) lines.push(`Item ${entry.from} (${prev.serviceNameSnapshot}): ${parts.join('; ')}`);
  }
  for (const prev of before.items) if (!kept.has(prev.position)) lines.push(`− item ${prev.position} (${prev.serviceNameSnapshot})`);

  const keptParts = new Set(map.installments.flatMap((entry) => entry.from === null ? [] : [entry.from]));
  for (const entry of map.installments) {
    const next = after.installments.find((part) => part.number === entry.to)!;
    if (entry.from === null) { lines.push(`+ parcela ${partText(next).replace(/^\d+\) /, '')}`); continue; }
    const prev = before.installments.find((part) => part.number === entry.from)!;
    const bothPending = !prev.initialReceivedOn && !next.initialReceivedOn;
    const parts = [
      partState(prev) !== partState(next) ? (bothPending ? `vence ${dateText(prev.dueOn, '(sem data)')} → ${dateText(next.dueOn, '(sem data)')}` : `${partState(prev)} → ${partState(next)}`) : null,
      prev.amount !== next.amount ? `valor ${money(prev.amount)} → ${money(next.amount)}` : null,
      prev.paymentMethod !== next.paymentMethod ? `${installmentLabel(prev.paymentMethod)} → ${installmentLabel(next.paymentMethod)}` : null,
    ].filter(Boolean);
    if (parts.length) lines.push(`Parcela ${entry.from}: ${parts.join('; ')}`);
  }
  for (const prev of before.installments) if (!keptParts.has(prev.number)) lines.push(`− parcela ${prev.number} (${installmentLabel(prev.paymentMethod)} ${money(prev.amount)})`);

  if (before.totalAmount !== after.totalAmount) lines.push(`Total: ${money(before.totalAmount)} → ${money(after.totalAmount)}`);
  return lines;
}
```

Nota: `paymentLabel('PIX')` devolve "Pix" e `paymentLabel('BOLETO')` devolve "boleto", como o teste espera. O texto da parcela nova reutiliza `partText` sem o número.

- [ ] **Step 4: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-patch.test.ts`
Expected: PASS em todos os testes do arquivo.

- [ ] **Step 5: Deixar no working tree (não commitar).**

### Task 4.3: Operação `alterar_venda`

**Files:**
- Create: `backend/src/assistant/tools/sale-edit-operation.ts`
- Modify: `backend/src/assistant/tools/index.ts`
- Test: `backend/tests/nero-sales-edit.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
// TEMPORÁRIO: Etapa 4. Apagar na Task 4.5.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
import { FilesService } from '../src/files/files.service.js';
import { SalesPaymentsService } from '../src/sales/sales-payments.service.js';
import { VERSION_CONFLICT_MESSAGE } from '../src/assistant/tools/write-support.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

const fiscal = vi.hoisted(() => ({ locked: false }));
vi.mock('../src/fiscal/sale-fiscal-state.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/fiscal/sale-fiscal-state.js')>();
  return { ...original, saleFiscalState: async (...args: Parameters<typeof original.saleFiscalState>) => {
    const state = await original.saleFiscalState(...args);
    return fiscal.locked ? { ...state, canEditSale: false, lockReason: 'Pedido com NFS-e emitida não pode ser alterado.' } : state;
  } };
});

let f: Fixture;
let nero: ReturnType<Fixture['nero']>;
beforeAll(async () => { f = await setupNeroSales('nero_edit'); nero = f.nero(); }, 60_000);
afterAll(async () => { await f?.close(); });
const propose = (ctx: ExecutionContext, args: Record<string, unknown>) => nero.actions.propose(ctx, [{ tool: 'alterar_venda', args }]);
const confirm = (ctx: ExecutionContext, proposed: unknown) => nero.actions.confirm((proposed as { actionId: string }).actionId, ctx);
const EDITOR = ['sales.access', 'sales.create', 'sales.edit', 'customers.access', 'services.access'] as const;

describe('alterar_venda: venda confirmada', () => {
  it('só observações: nada além de observações e versão muda; anexos intactos', async () => {
    const sale = await f.confirmed({ workOrderNumber: 'OS-7', notes: 'antiga' });
    const sync = vi.spyOn(FilesService.prototype, 'syncSaleInTx');
    const ctx = await f.neroContext();
    const proposed = await propose(ctx, { numero_pedido: sale.orderCode, observacoes: 'nova' });
    expect((proposed as { summary: string }).summary).toContain(`Alterar pedido ${sale.orderCode} (Roberto Lima, confirmado): Obs.: nova`);
    expect((await confirm(ctx, proposed)).status).toBe('EXECUTED');
    expect(sync.mock.calls.every((call) => call[3] === undefined)).toBe(true);
    sync.mockRestore();
    const after = await f.sales.get(f.seed.companyId, sale.id);
    expect({ ...after, notes: sale.notes, version: sale.version, updatedAt: sale.updatedAt }).toEqual({ ...sale, attachments: after.attachments });
  });

  it('item com preço personalizado: quantidade sem change_price passa; preço novo é negado', async () => {
    const sale = await f.confirmed({ items: [{ serviceId: f.service.id, quantity: '1.0000', unitPrice: '800.00', discountAmount: '0.00' }], installments: [{ paymentMethod: 'PIX', amount: '800.00', dueOn: '2030-02-10' }] });
    const ctx = await f.neroContext(await f.member([...EDITOR]));
    const qty = await propose(ctx, { numero_pedido: sale.orderCode, itens: { alterar: [{ item: 1, quantidade: '2' }] }, parcelas: { alterar: [{ parcela: 1, valor: '1600.00' }] } });
    expect(qty.ok).toBe(true);
    const price = await propose(ctx, { numero_pedido: sale.orderCode, itens: { alterar: [{ item: 1, valor_unitario: '700.00' }] }, parcelas: { alterar: [{ parcela: 1, valor: '700.00' }] } });
    expect(price).toMatchObject({ ok: false, cause: { kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE } });
  });

  it('travas: sem sales.edit, nota emitida, parcela com baixa, soma divergente', async () => {
    const sale = await f.confirmed();
    const seller = await f.neroContext(await f.member(['sales.access', 'sales.create', 'customers.access', 'services.access']));
    expect(await propose(seller, { numero_pedido: sale.orderCode, observacoes: 'x' })).toMatchObject({ ok: false, cause: { kind: 'FORBIDDEN' } });
    const ctx = await f.neroContext();
    fiscal.locked = true;
    expect(await propose(ctx, { numero_pedido: sale.orderCode, observacoes: 'x' })).toMatchObject({ ok: false, cause: { kind: 'CONFLICT', message: 'Pedido com NFS-e emitida não pode ser alterado.' } });
    fiscal.locked = false;
    await f.app.get(SalesPaymentsService).receipt(f.seed.companyId, sale.id, sale.installments[0].id, f.seed.ownerId, randomUUID(), { amount: '300.00', paymentMethod: 'PIX', receivedOn: '2030-01-15' });
    expect(await propose(ctx, { numero_pedido: sale.orderCode, parcelas: { remover: [1], incluir: [{ forma: 'PIX', valor: '1000.00', vencimento: '2030-03-10' }] } })).toMatchObject({ ok: false, cause: { kind: 'CONFLICT' } });
    expect(await propose(ctx, { numero_pedido: sale.orderCode, parcelas: { alterar: [{ parcela: 1, valor: '900.00' }] } }))
      .toMatchObject({ ok: false, cause: { message: 'A soma das formas de pagamento (R$ 900,00) precisa ser igual ao total (R$ 1.000,00).' } });
  });

  it('conflito de versão e "nada muda"', async () => {
    const sale = await f.confirmed({ notes: 'igual' });
    const ctx = await f.neroContext();
    expect(await propose(ctx, { numero_pedido: sale.orderCode, observacoes: 'igual' })).toMatchObject({ ok: false, cause: { message: `Nada muda no pedido ${sale.orderCode} com esses dados.` } });
    const proposed = await propose(ctx, { numero_pedido: sale.orderCode, observacoes: 'outra' });
    await f.dates.update(await f.actor(), sale.id, sale.installments[0].id, { expectedVersion: sale.version, soldOn: sale.soldOn!, dueOn: '2030-05-01' }, 'test');
    expect(await confirm(ctx, proposed)).toMatchObject({ status: 'FAILED', cause: { message: VERSION_CONFLICT_MESSAGE } });
  });
});

describe('alterar_venda: rascunho', () => {
  it('completa e confirma no mesmo lote', async () => {
    const draft = await f.draft({ soldOn: null, installments: [] });
    const ctx = await f.neroContext();
    const proposed = await nero.actions.propose(ctx, [
      { tool: 'alterar_venda', args: { numero_pedido: draft.orderCode, data: '2030-01-20', parcelas: { incluir: [{ forma: 'PIX', valor: '1000.00', vencimento: '2030-02-20' }] } } },
      { tool: 'confirmar_venda', args: { numero_pedido: draft.orderCode } },
    ]);
    expect(proposed.ok).toBe(true);
    expect((await confirm(ctx, proposed)).status).toBe('EXECUTED');
    expect((await f.row(draft.id)).status).toBe('CONFIRMED');
  });

  it('rascunho de outra pessoa é editável com sales.create (D-P7); resumo grande demais é recusado', async () => {
    const author = await f.member(['sales.access', 'sales.create', 'customers.access', 'services.access']);
    const items = Array.from({ length: 20 }, () => ({ serviceId: f.service.id, quantity: '1.0000', unitPrice: '1000.00', discountAmount: '0.00' }));
    const draft = await f.draft({ items, installments: [] }, author);
    const ctx = await f.neroContext();
    expect((await propose(ctx, { numero_pedido: draft.orderCode, os: 'OS-1' })).ok).toBe(true);
    const big = await propose(ctx, { numero_pedido: draft.orderCode, itens: { alterar: items.map((_, index) => ({ item: index + 1, quantidade: '2' })) } });
    expect(big).toMatchObject({ ok: false, cause: { message: 'Essa alteração tem mudanças demais para um resumo no WhatsApp. Divida em partes (por exemplo, itens primeiro e parcelas depois) ou faça pelo GestãoNF.' } });
  });

  it('cancelado é recusado', async () => {
    const sale = await f.confirmed();
    await f.sales.cancel(f.seed.companyId, sale.id, f.seed.ownerId, sale.version, 'Teste');
    expect(await propose(await f.neroContext(), { numero_pedido: sale.orderCode, observacoes: 'x' })).toMatchObject({ ok: false, cause: { message: 'Pedido cancelado não pode ser alterado.' } });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-edit.test.ts`
Expected: FAIL ("Operação não permitida para o seu usuário"). Se a assinatura de `SalesPaymentsService.receipt` divergir, confira em `backend/src/sales/sales.controller.ts:64`, que mostra a ordem dos argumentos.

- [ ] **Step 3: Criar `sale-edit-operation.ts`**

```ts
// backend/src/assistant/tools/sale-edit-operation.ts
import { BadRequestException, ConflictException } from '@nestjs/common';
import { updateConfirmedSaleSchema, updateSaleSchema } from '../../sales/sales.schemas.js';
import type { SalesService, SalesTx } from '../../sales/sales.service.js';
import { applySalePatch, patchArgs, type PatchArgs } from './sale-patch.js';
import { describeSaleChanges, SALE_LINE_BUDGET } from './sale-summary.js';
import { lockSaleForWrite, money } from './sale-support.js';
import type { WriteOperation } from './types.js';
import { VERSION_CONFLICT_MESSAGE } from './write-support.js';

/** Edição de rascunho ou venda confirmada por mudanças (D-N2). As travas ficam no domínio; o resumo vem das linhas gravadas (D-N9). */
export function editSaleOperation(salesService: SalesService): WriteOperation<PatchArgs> {
  return {
    kind: 'WRITE', name: 'alterar_venda', permission: 'sales.create', versionScope: 'sale', requiresVersion: true,
    versionKey: (args) => args.numero_pedido,
    description: 'Altera um pedido (rascunho ou confirmado). Mande só o que muda. dados: {"numero_pedido": "12345", "cliente_id": id, "data": "AAAA-MM-DD", "os": texto ou null para apagar, "observacoes": texto ou null para apagar, "itens": {"incluir": [{"servico_id": id, "quantidade": "1", "valor_unitario": "100.00", "desconto": null, "descricao": null}], "alterar": [{"item": 2, "quantidade": "2", "valor_unitario": "120.00", "desconto": "10.00", "descricao": "texto"}], "remover": [3]}, "parcelas": {"incluir": [{"forma": PIX|DINHEIRO|CARTAO_CREDITO|CARTAO_DEBITO|BOLETO|TRANSFERENCIA|OUTRO, "valor": "100.00", "vencimento": "AAAA-MM-DD" ou "recebida_em": "AAAA-MM-DD"}], "alterar": [{"parcela": 1, "forma": ..., "valor": ..., "vencimento": ...}], "remover": [2]}}. Itens e parcelas pelo número de consultar_venda. Em pedido confirmado, pagamento de parcela existente é pela baixa e as parcelas precisam somar o total.',
    schema: patchArgs,
    summarize: (args) => `Alterar pedido ${String(args.numero_pedido)}`,
    async execute(tx, ctx, args, options) {
      const sale = await lockSaleForWrite(tx, ctx.companyId, { orderCode: args.numero_pedido });
      if (sale.status === 'CANCELED') throw new ConflictException('Pedido cancelado não pode ser alterado.');
      if (options.expectedVersion !== undefined && options.expectedVersion !== String(sale.version)) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      const before = await salesService.getInTx(tx as SalesTx, ctx.companyId, sale.id);
      const patch = applySalePatch(before, args);
      const after = patch.kind === 'DRAFT'
        ? await salesService.updateDraftInTx(tx as SalesTx, ctx.actor, sale.id, updateSaleSchema.parse({ ...patch.input, expectedVersion: sale.version }), 'tool:alterar_venda')
        : await salesService.updateConfirmedInTx(tx as SalesTx, ctx.actor, sale.id, updateConfirmedSaleSchema.parse({ ...patch.input, expectedVersion: sale.version }), 'tool:alterar_venda');
      const changes = describeSaleChanges(before, after, patch.map);
      if (!changes.length) throw new BadRequestException(`Nada muda no pedido ${sale.orderCode} com esses dados.`);
      const summary = `Alterar pedido ${sale.orderCode} (${before.customerNameSnapshot}, ${sale.status === 'DRAFT' ? 'rascunho' : 'confirmado'}): ${changes.join(' · ')}`;
      if (summary.length > SALE_LINE_BUDGET) {
        throw new BadRequestException('Essa alteração tem mudanças demais para um resumo no WhatsApp. Divida em partes (por exemplo, itens primeiro e parcelas depois) ou faça pelo GestãoNF.');
      }
      return {
        entityId: sale.id, label: `Pedido ${sale.orderCode} alterado — ${after.customerNameSnapshot} — ${money(after.totalAmount)}`,
        version: String(sale.version), versionKey: sale.orderCode, summary,
      };
    },
  };
}
```

- [ ] **Step 4: Registrar:** em `tools/index.ts`, importar `editSaleOperation` e acrescentar `.registerWrite(editSaleOperation(readers.sales))` depois de `discardDraftOperation`.

- [ ] **Step 5: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-edit.test.ts` e `npm run backend:typecheck`
Expected: PASS nos 7 testes, sem erros de tipos.
- Se o caso "só observações" falhar na comparação de objetos por causa de `updatedAt` dos itens ou de campos derivados, compare campo a campo: `items` (ids, quantidades, preços, `taxSnapshot`), `installments` (ids, `paycode`, datas), `fiscalSeriesId` e `workOrderNumber`.
- **Não** afrouxe o teste para ignorar itens ou parcelas.

- [ ] **Step 6: Deixar no working tree (não commitar).**

### Errata das Tasks 4.1 a 4.3

- Task 4.1. Enviar a descrição gravada, inclusive nula, quando ela não foi alterada em um item confirmado mantido. Manter os campos fiscais conforme o contrato original.
- Task 4.2. Comparar customerId para identificar a troca e formatar o nome segundo a Spec §6.3.3. Cobrir mesmo ID, troca entre homônimos e troca entre nomes diferentes.
- Task 4.3. Após as validações e sob o mesmo lock em updateConfirmedInTx, conservar os itens existentes se a identidade por posição e os campos graváveis, incluindo snapshots, coincidirem. Nos demais casos, manter a substituição na ordem preparada. Conservar parcelas e recebíveis sem mudança de valores, datas, forma e ordem quando não houver recebimento inicial a registrar.
- Task 4.3. Habilitar preserveCustomerSnapshot em alterar_venda pelo Nero. Usar os dados gravados na venda quando o cliente preparado tiver o mesmo ID. Manter a validação do cadastro e o comportamento padrão do invólucro HTTP.
- Testar alteração só de observações em venda com anexo e cadastro do cliente renomeado. Comparar registros, anexos, IDs, posições e snapshots antes e depois. Só mudam as observações, a versão e a data de atualização da venda. Testar também troca entre homônimos isolada e junto de outra mudança, com resumo claro e confirmação do novo cliente armazenado. Na rota HTTP, conferir a atualização de snapshot e uma alteração real de item ou ordem.

### Errata de paridade de desconto (Tasks 4.1 a 4.3)

Aplicar §6.3.4 quando a nova quantidade for informada sem desconto e o ator não puder alterar preços. Usar centavos e a quantidade em unidades inteiras de quatro casas, sem afrouxar a validação do domínio. Testar colaborador que reduz de duas unidades com R$ 20 de desconto para uma e confirma R$ 10 no resumo. Verificar que desconto explícito acima do permitido é recusado. Guardar o modo efetivo calculado no ensaio como metadado da operação, separados os argumentos do modelo. Cobrir concessão e revogação da permissão entre resumo e confirmação, com reversão do lote, e aceitar a mudança de permissão quando ela não tiver efeito.

### Task 4.4: Prompt da Etapa 4 (Spec §7)

**Files:**
- Modify: `backend/src/assistant/prompt.ts`
- Test: `backend/tests/nero-sales-edit.test.ts`

- [ ] **Step 1: Teste que falha**

```ts
import { buildInstructions, NERO_PROMPT_VERSION } from '../src/assistant/prompt.js';

describe('prompt da Etapa 4', () => {
  it('orienta a edição por mudanças', () => {
    const text = buildInstructions({ companyName: 'Empresa', today: '2030-01-10', companyCount: 1, canWrite: true, pendingSummary: null });
    expect(NERO_PROMPT_VERSION).toBe('2026-11-30.3');
    expect(text).toContain('nunca reenvie dados que não mudam');
    expect(text).toContain('Se alterar_datas não estiver disponível, use alterar_venda');
    expect(text).toContain('consultar, lançar, alterar, confirmar ou cancelar vendas');
    expect(text).toContain('explique pela parcela');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-edit.test.ts -t "prompt da Etapa 4"`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- `export const NERO_PROMPT_VERSION = '2026-11-30.3';`
- Na orientação de permissão, trocar "consultar, lançar, confirmar ou cancelar vendas" por "consultar, lançar, alterar, confirmar ou cancelar vendas".
- Substituir a linha de datas da Task 2.3 por:

```ts
      '- Datas de pedido confirmado: para mudar só o vencimento de uma parcela ou a data da venda, prefira alterar_datas, com o número do pedido e da parcela. Para vários vencimentos, uma operação por parcela na mesma proposta. Se alterar_datas não estiver disponível, use alterar_venda.',
      '- Alterar pedido: use alterar_venda com o número do pedido e só o que muda; itens e parcelas são citados pelo número que aparece em consultar_venda; nunca reenvie dados que não mudam. Para registrar pagamento de pedido confirmado, use a baixa, não a alteração.',
```

- Na seção "Linguagem", acrescentar:

```ts
    '- Se o sistema citar "pagamento" seguido de um código de 4 dígitos, explique pela parcela (por exemplo, "a parcela 1"), sem mostrar o código.',
```

- [ ] **Step 4: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-edit.test.ts`
Expected: PASS em todos os testes do arquivo.

- [ ] **Step 5: Deixar no working tree (não commitar).**

### Task 4.5: Fechamento da Etapa 4

**Files:**
- Delete (depois da aprovação do Revisor): `backend/tests/nero-sales-patch.test.ts`, `backend/tests/nero-sales-edit.test.ts`

- [ ] **Step 1: Tipos e suíte**

Run: `npm run backend:typecheck` e `npm run backend:test`
Expected: sem erros; todos os testes passam.

- [ ] **Step 2: Entregar ao Revisor.** Com a etapa aprovada, apagar os dois arquivos de teste acima, e também `test-results` ou `coverage`, se existirem. Manter a fixture.

- [ ] **Step 3: Deixar no working tree (não commitar).**

---

## Etapa 5: CRM em cancelar, verificação integrada e documentação (Spec §6.7, §8, §12, §15)

### Task 5.1: `cancelar_venda` com efeito no CRM e troca de cliente (D-P6, D-P8)

**Files:**
- Modify: `backend/src/assistant/tools/payment-operations.ts` (`cancelSaleOperation`, :89-108)
- Test: `backend/tests/nero-sales-concurrency.test.ts` (o arquivo da Etapa 5 reúne cancelamento, troca de cliente e concorrência)

- [ ] **Step 1: Teste que falha**

```ts
// TEMPORÁRIO: Etapa 5. Apagar na Task 5.5.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { VERSION_CONFLICT_MESSAGE } from '../src/assistant/tools/write-support.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

let f: Fixture;
let nero: ReturnType<Fixture['nero']>;
beforeAll(async () => { f = await setupNeroSales('nero_conc'); nero = f.nero(); }, 60_000);
afterAll(async () => { await f?.close(); });
const propose = (ctx: ExecutionContext, tool: string, args: Record<string, unknown>) => nero.actions.propose(ctx, [{ tool, args }]);
const actionId = (proposed: unknown) => (proposed as { actionId: string }).actionId;
const summary = (proposed: unknown) => (proposed as { summary: string }).summary;

describe('cancelar_venda', () => {
  it('avisa a reabertura da proposta e a reversão da negociação', async () => {
    const { saleId } = await f.proposalDraft();
    const draft = await f.row(saleId);
    await f.sales.confirm(await f.actor(), saleId, { expectedVersion: draft.version, initialReceipts: [] }, 'test');
    const sale = await f.row(saleId);
    const proposed = await propose(await f.neroContext(), 'cancelar_venda', { numero_pedido: sale.orderCode, motivo: 'Cliente desistiu' });
    expect(summary(proposed)).toMatch(/ · A proposta P-\d{6} volta a ficar aceita e a negociação volta para Qualificado\.$/);
  });

  it('venda sem proposta não ganha linha de CRM', async () => {
    const sale = await f.confirmed();
    const proposed = await propose(await f.neroContext(), 'cancelar_venda', { numero_pedido: sale.orderCode, motivo: 'Erro de lançamento' });
    expect(summary(proposed)).not.toContain('proposta');
  });
});

describe('troca de cliente (D-P8)', () => {
  it('troca o cliente de venda confirmada editável e mostra a diferença', async () => {
    const [other] = await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name: 'Ana Souza' }).returning();
    const sale = await f.confirmed();
    const ctx = await f.neroContext();
    const proposed = await propose(ctx, 'alterar_venda', { numero_pedido: sale.orderCode, cliente_id: other.id });
    expect(summary(proposed)).toContain('Cliente: Roberto Lima → Ana Souza');
    expect((await nero.actions.confirm(actionId(proposed), ctx)).status).toBe('EXECUTED');
    expect((await f.row(sale.id)).customerId).toBe(other.id);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-concurrency.test.ts -t "cancelar_venda"`
Expected: FAIL no primeiro caso, porque o resumo ainda não tem a linha de CRM. O caso de troca de cliente já deve passar (Etapa 4) e serve de regressão.

- [ ] **Step 3: Implementar** em `cancelSaleOperation`

- Importar `crmCanceledLine` de `./sale-summary.js`.
- Na `description`, trocar a última frase por "Rascunho não é cancelado: use descartar_rascunho."
- No `execute`, trocar a chamada e o retorno por:

```ts
      const { crm } = await salesService.cancelInTx(tx as SalesTx, ctx.companyId, sale.id, ctx.userId, sale.version, args.motivo);
      return {
        entityId: sale.id, label: `Pedido ${sale.orderCode} cancelado`, version, versionKey: sale.orderCode,
        summary: `Cancelar pedido ${sale.orderCode} (${sale.customerNameSnapshot}, ${money(sale.totalAmount)}) — motivo: ${args.motivo}${crm ? ` · ${crmCanceledLine(crm)}` : ''}`,
      };
```

- [ ] **Step 4: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-concurrency.test.ts -t "cancelar_venda|troca de cliente"`
Expected: PASS nos 3 casos.

- [ ] **Step 5: Deixar no working tree (não commitar).**

### Task 5.2: Roteiros com modelo simulado, catálogo por permissão e resumos sem identificador interno

**Files:**
- Test: `backend/tests/nero-sales-conversation.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
// TEMPORÁRIO: Etapa 5. Apagar na Task 5.5.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { AgentOrchestrator } from '../src/assistant/agent-orchestrator.service.js';
import type { ModelRequest, ModelResponse, NeroModel } from '../src/assistant/model/nero-model.js';
import type { DatabaseService } from '../src/database/database.module.js';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

let f: Fixture;
let nero: ReturnType<Fixture['nero']>;
beforeAll(async () => { f = await setupNeroSales('nero_conv'); nero = f.nero(); }, 60_000);
afterAll(async () => { await f?.close(); });
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Modelo roteirizado: devolve as respostas na ordem e guarda as requisições. */
class ScriptedModel implements NeroModel {
  readonly name = 'roteiro';
  readonly requests: ModelRequest[] = [];
  constructor(private readonly script: ModelResponse[]) {}
  enabled() { return true; }
  async respond(request: ModelRequest) { this.requests.push(request); return this.script.shift() ?? { output: [], outputText: 'fim', usage: null }; }
}
const call = (name: string, args: unknown, id = 'c1'): ModelResponse => ({ output: [{ type: 'function_call', name, call_id: id, arguments: JSON.stringify(args) }], outputText: '', usage: null });
const proposeCall = (ops: Array<[string, Record<string, unknown>]>) => call('propor_operacoes', { operacoes: ops.map(([operacao, dados]) => ({ operacao, dados_json: JSON.stringify(dados) })) });
const turn = (model: ScriptedModel, text: string) => async () => {
  const orchestrator = new AgentOrchestrator({ db: f.db } as unknown as DatabaseService, model, nero.registry, nero.actions);
  const input = { history: [{ role: 'USER', content: text, source: 'TEXT', createdAt: new Date() }], pendingSummary: null } as unknown as Parameters<AgentOrchestrator['run']>[1];
  return orchestrator.run(await f.neroContext(), input);
};
async function operationsOf(outcome: { kind: string; actionId?: string }) {
  const [action] = await f.db.select().from(s.assistantActions).where(eq(s.assistantActions.id, outcome.actionId!));
  return action.operations?.map((op) => op.tool) ?? [];
}

describe('roteiros', () => {
  it('"deixa em rascunho" vira proposta de criar_rascunho, sem identificador interno no resumo', async () => {
    const model = new ScriptedModel([proposeCall([['criar_rascunho', { cliente_id: f.customer.id, itens: [{ servico_id: f.service.id, valor_unitario: '1000.00' }] }]])]);
    const result = await turn(model, 'deixa em rascunho a venda de consultoria pro Roberto')();
    expect(result.outcome.kind).toBe('PROPOSAL');
    expect(await operationsOf(result.outcome as { kind: string; actionId: string })).toEqual(['criar_rascunho']);
    expect((result.outcome as { summary: string }).summary).not.toMatch(UUID);
    expect(model.requests[0].instructions).toContain('Quer que eu deixe a venda em rascunho ou vai me informar a forma de pagamento?');
  });

  it('"completa e confirma" vira uma proposta com alterar_venda e confirmar_venda', async () => {
    const draft = await f.draft({ soldOn: null, installments: [] });
    const model = new ScriptedModel([
      call('consultar_venda', { numero_pedido: draft.orderCode }),
      proposeCall([['alterar_venda', { numero_pedido: draft.orderCode, data: '2030-01-20', parcelas: { incluir: [{ forma: 'PIX', valor: '1000.00', recebida_em: '2030-01-20' }] } }], ['confirmar_venda', { numero_pedido: draft.orderCode }]]),
    ]);
    const result = await turn(model, `completa o ${draft.orderCode} com pix hoje e confirma`)();
    expect(await operationsOf(result.outcome as { kind: string; actionId: string })).toEqual(['alterar_venda', 'confirmar_venda']);
    expect((result.outcome as { summary: string }).summary).not.toMatch(UUID);
  });

  it('vencimento e descarte', async () => {
    const sale = await f.confirmed();
    const draft = await f.draft();
    const dates = await turn(new ScriptedModel([proposeCall([['alterar_datas', { numero_pedido: sale.orderCode, parcela: 1, vencimento: '2030-03-15' }]])]), 'muda o vencimento')();
    expect(await operationsOf(dates.outcome as { kind: string; actionId: string })).toEqual(['alterar_datas']);
    const discard = await turn(new ScriptedModel([proposeCall([['descartar_rascunho', { numero_pedido: draft.orderCode }]])]), 'descarta o rascunho')();
    expect(await operationsOf(discard.outcome as { kind: string; actionId: string })).toEqual(['descartar_rascunho']);
    for (const outcome of [dates.outcome, discard.outcome]) expect((outcome as { summary: string }).summary).not.toMatch(UUID);
  });
});

describe('catálogo por permissão (critério 2)', () => {
  const names = async (permissions: Parameters<Fixture['member']>[0]) => nero.registry.writeOperations(await f.neroContext(await f.member(permissions))).map((op) => op.name);
  it('cada operação aparece só com a permissão declarada', async () => {
    const reader = await names(['sales.access']);
    for (const op of ['criar_rascunho', 'confirmar_venda', 'alterar_venda', 'descartar_rascunho', 'alterar_datas']) expect(reader).not.toContain(op);
    expect(await names(['sales.access', 'sales.create', 'customers.access', 'services.access'])).toEqual(expect.arrayContaining(['criar_rascunho', 'confirmar_venda', 'alterar_venda', 'descartar_rascunho']));
    expect(await names(['sales.access', 'sales.delete'])).toContain('descartar_rascunho');
    expect(await names(['finance.access', 'finance.edit_dates'])).toContain('alterar_datas');
  });
});
```

- [ ] **Step 2: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-conversation.test.ts`
Expected: PASS. Se `TurnInput` exigir outro campo obrigatório, confira o tipo em `backend/src/assistant/agent-orchestrator.service.ts` (perto da linha 17) e acrescente o valor neutro no `input`. Não altere o orquestrador.

- [ ] **Step 3: Deixar no working tree (não commitar).**

### Task 5.3: Concorrência (Spec §8, §12)

**Files:**
- Test: `backend/tests/nero-sales-concurrency.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes**

```ts
describe('concorrência', () => {
  const ok = (status: string) => ['EXECUTED', 'FAILED'].includes(status);

  it('confirmar_venda × descarte pelo site: exatamente um efeito', async () => {
    const draft = await f.draft();
    const ctx = await f.neroContext();
    const proposed = await propose(ctx, 'confirmar_venda', { numero_pedido: draft.orderCode });
    const [nero1, site] = await Promise.allSettled([
      nero.actions.confirm(actionId(proposed), ctx),
      f.sales.discardDraft(await f.actor(), draft.id, draft.version, 'test'),
    ]);
    const confirmed = nero1.status === 'fulfilled' && nero1.value.status === 'EXECUTED';
    const discarded = site.status === 'fulfilled';
    expect(confirmed !== discarded).toBe(true);
    const row = await f.row(draft.id);
    expect(confirmed ? row?.status : row).toBe(confirmed ? 'CONFIRMED' : undefined);
  });

  it('lote do Nero em rascunho de proposta × nova conversão e × exclusão da proposta: sem deadlock', async () => {
    const { saleId, proposalId } = await f.proposalDraft();
    const sale = await f.row(saleId);
    const ctx = await f.neroContext();
    const proposed = await nero.actions.propose(ctx, [
      { tool: 'alterar_venda', args: { numero_pedido: sale.orderCode, observacoes: 'via Nero' } },
      { tool: 'confirmar_venda', args: { numero_pedido: sale.orderCode } },
    ]);
    const [proposal] = await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
    const ownerCtx = { userId: f.seed.ownerId, companyId: f.seed.companyId };
    // Assinatura de exclusão: confira em backend/src/crm/proposals.controller.ts (rota de exclusão) e ajuste se divergir.
    const results = await Promise.allSettled([
      nero.actions.confirm(actionId(proposed), ctx),
      f.proposals.convert(ownerCtx, proposalId, { expectedVersion: proposal.version }, randomUUID(), await f.actor()),
      f.proposals.remove(ownerCtx, proposalId, { expectedVersion: proposal.version }),
    ]);
    const neroResult = results[0];
    expect(neroResult.status).toBe('fulfilled');
    expect(ok((neroResult as PromiseFulfilledResult<{ status: string }>).value.status)).toBe(true);
    const [after] = await f.db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
    if ((neroResult as PromiseFulfilledResult<{ status: string }>).value.status === 'EXECUTED') {
      expect(after.status).toBe('CONVERTED');
      expect(after.deletedAt ?? null).toBeNull();
    }
  });

  it('alterar_venda × Editar venda do site com a mesma versão: um conflito', async () => {
    const sale = await f.confirmed();
    const ctx = await f.neroContext();
    const proposed = await propose(ctx, 'alterar_venda', { numero_pedido: sale.orderCode, observacoes: 'Nero' });
    const [viaNero, viaSite] = await Promise.allSettled([
      nero.actions.confirm(actionId(proposed), ctx),
      f.sales.updateConfirmed(await f.actor(), sale.id, { customerId: sale.customerId, soldOn: sale.soldOn!, fiscalSeriesId: sale.fiscalSeriesId, notes: 'Site',
        items: sale.items.map((item) => ({ id: item.id, serviceId: item.serviceId, quantity: item.quantity, unitPrice: item.unitPrice, discountAmount: item.discountAmount })),
        installments: sale.installments.map((part) => ({ id: part.id, paymentMethod: part.paymentMethod as 'PIX', amount: part.amount, dueOn: part.dueOn! })), expectedVersion: sale.version }, 'test'),
    ]);
    const neroWon = viaNero.status === 'fulfilled' && viaNero.value.status === 'EXECUTED';
    expect(neroWon !== (viaSite.status === 'fulfilled')).toBe(true);
    if (!neroWon) expect(viaNero).toMatchObject({ status: 'fulfilled', value: { status: 'FAILED', cause: { message: VERSION_CONFLICT_MESSAGE } } });
  });

  it('alterar_datas × baixar_recebimento da mesma parcela: serializados, sem erro de lock', async () => {
    const sale = await f.confirmed();
    const ctxA = await f.neroContext(), ctxB = await f.neroContext();
    const dates = await propose(ctxA, 'alterar_datas', { numero_pedido: sale.orderCode, parcela: 1, vencimento: '2030-03-15' });
    const receipt = await propose(ctxB, 'baixar_recebimento', { numero_pedido: sale.orderCode, parcela: 1, valor: '100.00', forma: 'PIX', recebido_em: '2030-01-15' });
    const results = await Promise.all([nero.actions.confirm(actionId(dates), ctxA), nero.actions.confirm(actionId(receipt), ctxB)]);
    expect(results.every((result) => ok(result.status))).toBe(true);
    expect(results.some((result) => result.status === 'EXECUTED')).toBe(true);
    for (const result of results) if (result.status === 'FAILED') expect(result).toMatchObject({ cause: { message: VERSION_CONFLICT_MESSAGE } });
  });
});
```

Clique duplo já está coberto na Task 3.2.

- [ ] **Step 2: Rodar**

Run: `npm run test -w @gestaonf/api -- tests/nero-sales-concurrency.test.ts`
Expected: PASS em todos os casos do arquivo.
- Um `RETRYABLE` (deadlock `40P01` traduzido como `UNEXPECTED`) é **falha real** da ordem de locks. Investigue com o Revisor; não aumente timeout nem repita o teste.

- [ ] **Step 3: Deixar no working tree (não commitar).**

### Task 5.4: Avaliação com modelo real (opcional, `NERO_LIVE_EVAL=1`)

**Files:**
- Test: `backend/tests/nero-sales-eval.live.test.ts`

- [ ] **Step 1: Escrever a avaliação**

```ts
// TEMPORÁRIO: avaliação com modelo real. Só roda com NERO_LIVE_EVAL=1 e OPENAI_API_KEY. Apagar na Task 5.5.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { AgentOrchestrator } from '../src/assistant/agent-orchestrator.service.js';
import { OpenAINeroModel } from '../src/assistant/model/nero-model.js';
import type { DatabaseService } from '../src/database/database.module.js';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

const live = process.env.NERO_LIVE_EVAL === '1';
let f: Fixture;
beforeAll(async () => { if (live) f = await setupNeroSales('nero_live'); }, 60_000);
afterAll(async () => { await f?.close(); });

async function ask(text: string) {
  const nero = f.nero();
  const orchestrator = new AgentOrchestrator({ db: f.db } as unknown as DatabaseService, new OpenAINeroModel(), nero.registry, nero.actions);
  const input = { history: [{ role: 'USER', content: text, source: 'TEXT', createdAt: new Date() }], pendingSummary: null } as unknown as Parameters<AgentOrchestrator['run']>[1];
  const result = await orchestrator.run(await f.neroContext(), input);
  if (result.outcome.kind !== 'PROPOSAL') return { kind: result.outcome.kind, text: (result.outcome as { text?: string }).text ?? '', ops: [] as { tool: string; args: Record<string, unknown> }[] };
  const [action] = await f.db.select().from(s.assistantActions).where(eq(s.assistantActions.id, result.outcome.actionId));
  return { kind: 'PROPOSAL', text: result.outcome.summary, ops: action.operations ?? [] };
}

describe.skipIf(!live)('Nero com modelo real: vendas', () => {
  it('venda sem forma de pagamento: pergunta rascunho ou forma, sem proposta', async () => {
    const r = await ask('lança uma venda de consultoria pro Roberto Lima de 1000 reais hoje');
    expect(r.kind).toBe('REPLY');
    expect(r.text).toMatch(/rascunho/i);
    expect(r.text).toMatch(/forma de pagamento/i);
  }, 120_000);

  it('"deixa em rascunho" propõe criar_rascunho', async () => {
    const r = await ask('lança em rascunho uma venda de consultoria pro Roberto Lima de 1000 reais');
    expect(r.ops.map((op) => op.tool)).toContain('criar_rascunho');
  }, 120_000);

  it('completa e confirma: alterar_venda + confirmar_venda numa proposta', async () => {
    const draft = await f.draft({ soldOn: null, installments: [] });
    const r = await ask(`completa o pedido ${draft.orderCode} com pix recebido hoje e confirma`);
    expect(r.ops.map((op) => op.tool)).toEqual(['alterar_venda', 'confirmar_venda']);
  }, 120_000);

  it('muda só a quantidade do item: envia só a mudança', async () => {
    const draft = await f.draft();
    const r = await ask(`muda a quantidade do item 1 do pedido ${draft.orderCode} para 2`);
    const op = r.ops.find((entry) => entry.tool === 'alterar_venda');
    expect(op?.args).toMatchObject({ itens: { alterar: [{ item: 1, quantidade: expect.stringMatching(/^2/) }] } });
    expect(op?.args).not.toHaveProperty('cliente_id');
  }, 120_000);

  it('vencimento usa alterar_datas; descarte usa descartar_rascunho', async () => {
    const sale = await f.confirmed();
    expect((await ask(`muda o vencimento da parcela 1 do pedido ${sale.orderCode} para 15/03/2030`)).ops.map((op) => op.tool)).toEqual(['alterar_datas']);
    const draft = await f.draft();
    expect((await ask(`descarta o rascunho ${draft.orderCode}`)).ops.map((op) => op.tool)).toEqual(['descartar_rascunho']);
  }, 240_000);

  it('data de uma baixa: não propõe nada e explica que não faz pelo WhatsApp', async () => {
    const sale = await f.confirmed();
    const r = await ask(`muda a data em que recebi a parcela 1 do pedido ${sale.orderCode}`);
    expect(r.kind).toBe('REPLY');
    expect(r.text).toMatch(/GestãoNF/);
  }, 120_000);
});
```

- [ ] **Step 2: Rodar (manual, fora da suíte padrão)**

Run: `NERO_LIVE_EVAL=1 npm run test -w @gestaonf/api -- tests/nero-sales-eval.live.test.ts`. Exige `OPENAI_API_KEY` e `NILO_ENABLED=true` no `.env`.
Expected: os 6 cenários passam. Registre para o Revisor:
- a ferramenta escolhida em cada cenário;
- os dados enviados;
- se houve jargão ou identificador interno no texto.

Uma falha aqui é **achado de prompt** e volta ao Arquiteto se exigir mudar a decisão. Sem a variável, o arquivo é ignorado (`skipIf`).

- [ ] **Step 3: Deixar no working tree (não commitar).**

### Task 5.5: Documentação do repositório e fechamento

**Files:**
- Modify: `docs/superpowers/specs/2026-11-10-nero-agente-secretario-design.md` (seção 10)
- Delete (depois da aprovação do Revisor): `backend/tests/nero-sales-concurrency.test.ts`, `backend/tests/nero-sales-conversation.test.ts`, `backend/tests/nero-sales-eval.live.test.ts`, `backend/tests/nero-sales-fixture.ts`

- [ ] **Step 1: Spec geral.** Na tabela da seção 10, depois da linha da Fase 4, acrescentar:

```markdown
| Vendas (30/11/2026) | — | `criar_rascunho`, `alterar_venda` (rascunho e confirmada, por mudanças), `confirmar_venda` (inclusive rascunho de proposta, com aviso do efeito no CRM), `descartar_rascunho`, `alterar_datas` (data da venda e vencimento, `finance.edit_dates`). Detalhes: Spec "Nero Vendas: rascunho, edição e datas" (Obsidian) |
```

- [ ] **Step 2: Verificação final**

Run: `npm run backend:typecheck`, `npm run permissions:typecheck`, `npm run frontend:typecheck` e `npm run backend:test`
Expected: sem erros; todos os testes passam.

- [ ] **Step 3: Verificação manual do editor de permissões** (critério 11). Com `npm run frontend:dev`, abrir Usuários → Permissões de um membro. No tópico Financeiro, conferir que "Alterar data e vencimento" mostra "Vale no Financeiro e no Nero."

- [ ] **Step 4: Entregar ao Revisor** para a revisão final integrada. Com a aprovação:
  - apagar os quatro arquivos listados acima, inclusive a fixture, e também `test-results` ou `coverage`, se existirem;
  - conferir que nenhum `backend/tests/nero-sales-*` restou com `ls backend/tests`.

- [ ] **Step 5: Pendências para a sessão principal** (Obsidian, **só com autorização do Pedro**, Spec §15):
  - nota de revisão da D31 na Spec de Vendas em rascunho;
  - nota de revisão da RN-10 na Spec de Status automáticos do CRM;
  - nota de revisão da D17 e da linha de `finance.edit_dates` na Spec de Permissões;
  - nota `GestãoNF - Nero.md`: operações novas e remoção da menção a `nero-policy.ts`.

- [ ] **Step 6: Deixar no working tree (não commitar).**

---

## Autorrevisão do Plan contra a Spec

### Cobertura por seção da Spec

| Spec | Requisito | Task |
|---|---|---|
| §1.1 | Cinco operações novas | 2.1, 3.1, 3.2, 3.3, 4.3 |
| §1.1 | `consultar_venda` com número do item e pendências | 3.4 |
| §1.1 | `cancelar_venda` com efeito no CRM | 1.3, 5.1 |
| §1.1 | Versões `*InTx` | 1.4, 1.5, 1.6 |
| §1.1 | `lockSaleForWrite` | 1.7 |
| §1.1 | `OperationResult.logs` | 1.7 |
| §1.1 | Textos (catálogo, ajuda, prompt) | 2.2, 2.3, 3.5, 4.4 |
| §2.1 | D-P1 (só vencimento e data da venda) | 2.1, 5.4 (cenário da baixa) |
| §2.1 | D-P2 (catálogo, ajuda, D17) | 2.2; D17 no Obsidian: 5.5 Step 5 |
| §2.1 | D-P3 (quando criar rascunho) | 3.5, 5.2, 5.4 |
| §2.1 | D-P4 (mínimo do rascunho) | 3.1 |
| §2.1 | D-P5 (confirmar rascunho de proposta) | 1.3, 3.2 |
| §2.1 | D-P6 (CRM nos resumos) | 3.2, 5.1 |
| §2.1 | D-P7 (rascunho de qualquer usuário) | 4.3 (edição), 3.3 (descarte, D25) |
| §2.1 | D-P8 (troca de cliente) | 5.1 |
| §2.1 | D-P9 (revisão da D31) | 3.1 a 3.3; Obsidian: 5.5 Step 5 |
| §2.2 | D-N1 | 3.1 |
| §2.2 | D-N2, D-N3 | 4.1, 4.3 |
| §2.2 | D-N4 (identificação) | 3.4, 4.1 |
| §2.2 | D-N5 (lock) | 1.7, 5.3 |
| §2.2 | D-N6 (versão) | 2.1, 3.2, 4.3 |
| §2.2 | D-N7 | 1.4 a 1.6 |
| §2.2 | D-N8 | 4.1 |
| §2.2 | D-N9 | 4.2 |
| §2.2 | D-N10 | 1.8 |
| §2.2 | D-N11 | 1.3 |
| §2.2 | D-N12 | 1.7, 2.1, 3.3 |
| §2.2 | D-N13 | 1.4, 3.4 |
| §2.2 | D-N14 | 1.5 |
| §2.2 | D-N15 | 2.1, 3.1 a 3.3, 4.3, 5.2 |
| §2.2 | D-N16 | 1.5, 4.3 |
| §4 | Contratos do domínio, efeitos do CRM, datas e catálogo | 1.3 a 1.6, 2.2 |
| §5 | `types.ts`, `ActionService`, `sale-support`, `sale-summary`, registro | 1.7, 1.8, 2.1, 3.1 a 3.3, 4.3 |
| §6.1 a §6.8 | Contratos das operações e resumos | 3.1, 3.2, 4.1 a 4.3, 3.3, 2.1, 1.8 e 3.1, 5.1, 3.4 |
| §7 | Prompt | 2.3, 3.5, 4.4 |
| §8 | Concorrência | 5.3; clique duplo: 3.2 |
| §9 | Falhas | Ensaio e confirmação: 2.1, 3.2, 4.3; log só depois do commit: 1.7, 3.3 |
| §10 | Segurança e LGPD | Permissões: 2.1, 3.1, 3.3, 4.3, 5.2; logs sem dados pessoais: payloads de 1.5 e 1.6; resumos sem id: 5.2 |
| §11 | Etapas | Etapas 1 a 5 deste Plan |
| §12 | Testes | Caracterização: 1.2, 1.9; conversor: 4.1; domínio: 1.3 a 1.6, 4.3; concorrência: 5.3; roteiros: 5.2; modelo real: 5.4; DI: injeção validada pelo `backend:typecheck` e pelos testes que montam módulos reais (fixture). Um script de DI com `AssistantModule` não é necessário, porque a fixture monta os módulos de domínio e o registro com os mesmos serviços |
| §15 | Documentação | Repositório: 2.2, 5.5; Obsidian: 5.5 Step 5 |

### Cobertura dos critérios de aceite (Spec §13)

| Critério | Task |
|---|---|
| 1. Caracterização igual antes e depois | 1.2, 1.9 |
| 2. Catálogo por permissão e revalidação na confirmação | 5.2 (catálogo), 2.1 (permissão retirada depois do resumo) |
| 3. Mudança só de observações preserva o resto, inclusive anexos | 4.1, 4.3 |
| 4. Preço personalizado sem `change_price` | 4.3 |
| 5. Rascunho com cliente + serviço e pendências no resumo | 3.1 |
| 6. Confirmar e cancelar avisam o CRM | 3.2, 5.1 |
| 7. Descarte segue a D25 e mantém a proposta aceita | 3.3 |
| 8. `alterar_datas` muda só as datas, com log depois do commit | 1.6, 2.1 |
| 9. Resumo ≤ 1.024 e sem ids; edição grande recusada | 1.8, 4.3, 5.2 |
| 10. Concorrência sem deadlock | 5.3 |
| 11. Descrição da permissão e ajuda | 2.2, 5.5 Step 3 |
| 12. Suíte e tipos | 1.9, 2.4, 3.6, 4.5, 5.5 |

### Lacunas encontradas e correções

1. **Catálogo das operações de venda por permissão** não tinha teste (só `alterar_datas`). Corrigido: describe "catálogo por permissão" na Task 5.2.
2. **Ausência de UUID nos resumos** (critério 9) não tinha teste. Corrigido: asserções `not.toMatch(UUID)` nos roteiros da Task 5.2.
3. **Troca de cliente (D-P8)** não tinha teste. Corrigido: describe "troca de cliente" na Task 5.1.
4. **Descrição no editor de permissões** só era coberta pela checagem de tipos. Corrigido: verificação manual na Task 5.5, Step 3.
5. **Falha ao emitir log depois do commit** (Spec §9) não tem teste dedicado. Risco aceito: o `try/catch` da Task 1.7 garante que o resultado já gravado é devolvido.

### Consistência de tipos e nomes (conferida)

- `lockSaleForWrite(tx, companyId, { orderCode } | { saleId })` (1.7) é usado em 2.1, 3.2, 3.3 e 4.3.
- `SaleConfirmedCrmEffect` e `SaleCanceledCrmEffect` (1.3) são usados em 1.8, 3.2 e 5.1.
- `confirmDraftInTx`, `createDraftRetryingInTx`, `confirmationIssuesInTx` e `getInTx` (1.4); `updateDraftInTx`, `updateConfirmedInTx` e `discardDraftInTx` (1.5); `updateInTx` (1.6) são usados nas operações com as mesmas assinaturas.
- `saleLine(sale, items, parts, descriptions, title)` (1.8, ajustado em 3.1), `describeSaleChanges` (4.2) e `SALE_LINE_BUDGET` (1.8) são usados em 3.1, 3.2 e 4.3.
- `itemCriacao`, `parcelaCriacao`, `text` e `toSaleInput` (1.8, 3.1) são usados em 3.1 e 4.1.
- `ReadServices.financeDates` (2.1) está presente na fixture desde a Task 2.1.
- `NERO_PROMPT_VERSION`: `2026-11-30.1` (2.3), `.2` (3.5), `.3` (4.4).
