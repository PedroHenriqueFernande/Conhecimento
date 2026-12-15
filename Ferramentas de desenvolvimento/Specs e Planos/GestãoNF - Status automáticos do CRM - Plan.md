# GestãoNF - Status automáticos do CRM - Plan

> **Para agentes:** sub-skill obrigatória: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar tarefa por tarefa. Os passos usam checkbox (`- [ ]`). **Regra do projeto:** não há commits, `git stash`, `git restore` nem `git reset`. Tudo fica no working tree.

**Goal:** a reunião qualifica negociações NEW, CONTACTING, LOST e DISQUALIFIED, sem reabrir WON. O cancelamento de um pedido de proposta desfaz só o WON automático, e só quando não resta outro pedido de proposta confirmado na mesma negociação, voltando para QUALIFIED.

**Architecture:**
- Mudança localizada nos dois pontos de verdade: `MeetingsService.create` e `revertProposalConversionInTx`.
- Tudo dentro das transações e da ordem de locks que já existem.
- Sem migração, sem mudança de contrato de API, sem outbox.

**Tech Stack:** NestJS 11 + Fastify, Drizzle ORM e PostgreSQL 17, vitest 5 no backend; React + TanStack Query + TypeScript no frontend.

**Spec:** [[GestãoNF - Status automáticos do CRM - Spec]] (`C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Status automáticos do CRM - Spec.md`), aprovada em 2026-11-29.

**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`

> **Nota:** as contagens de testes "esperadas" (por exemplo "2 failed | 18 passed") são previsões do Arquiteto, não saídas observadas. O Plan não foi executado.

---

## Preparação do ambiente (antes da Tarefa 1)

1. Subir o PostgreSQL do projeto. Na raiz do repositório:
   ```
   docker compose up -d postgres
   docker compose ps postgres
   ```
   Esperado: o serviço `postgres` aparece com `(healthy)`.
2. O `.env` da raiz precisa ter `DATABASE_URL`. O exemplo é `postgresql://gestaonf:gestaonf_local_only@127.0.0.1:5173/gestaonf`. O usuário do compose é superusuário, então pode criar e apagar o banco temporário do teste. Para usar outro servidor, defina `CRM_TEST_DATABASE_URL`.
3. Comandos usados ao longo do Plan:
   - Testes da funcionalidade: `npm test --prefix backend -- tests/crm-status-automation.test.ts`
   - Typecheck de todos os workspaces, inclusive `backend/tests`: `npm run typecheck`
   - Build do frontend: `npm run build --prefix frontend`

## Mapa de arquivos

| Arquivo | Responsabilidade | Tarefa |
|---|---|---|
| `backend/tests/crm-status-automation.test.ts` (criar) | Integração com PostgreSQL real das automações de status e do entorno | 1–4 |
| `backend/src/crm/meetings.service.ts` (modificar `:14-17`, `:113-128`) | Regra da reunião (RN-3 a RN-7) | 3 |
| `backend/src/crm/meetings.controller.ts` (modificar `:26`) | Resumo Swagger de `POST /crm/meetings` | 3 |
| `backend/src/crm/proposal-sale-link.ts` (modificar `:3-5`, `:84-116`) | Reversão do ganho (RN-11 a RN-14) | 4 |
| `frontend/src/features/crm/MeetingDialog.tsx` (modificar `:47`, `:123`, `:197-203`) | Aviso de reabertura | 5 |
| `frontend/src/features/crm/AgendaPage.tsx` (modificar `:148`) | Texto do toggle | 5 |
| `backend/src/support/help/crm.md`, `agenda.md`, `propostas.md` | Ajuda ao usuário | 6 |
| `backend/src/crm/MEETINGS-ARCHITECTURE.md`, `MEETINGS-IMPLEMENTATION.md`, `PROPOSALS-ARCHITECTURE.md`, `PROPOSALS-IMPLEMENTATION.md`, `README.md` | Documentação técnica | 6 |

## Etapas para o ciclo Implementador → Revisor

- **Etapa 1 (Tarefas 1–2):** harness de teste e caracterização do comportamento que não muda. Tudo verde, sem tocar no código de produção.
- **Etapa 2 (Tarefa 3):** regra da reunião. TDD: os casos LOST e DISQUALIFIED falham antes.
- **Etapa 3 (Tarefa 4):** reversão do ganho. TDD: 3 casos falham antes. Maior risco: concorrência.
- **Etapa 4 (Tarefas 5–6):** interface e documentação.
- **Revisão final integrada (Tarefa 7).**

---

### Tarefa 1: harness de teste e invariante do lead novo (RN-1)

**Files:**
- Create: `backend/tests/crm-status-automation.test.ts`

- [ ] **Passo 1: criar o arquivo com setup, helpers e o primeiro teste**

Conteúdo completo inicial. Todos os helpers usados nas tarefas seguintes ficam definidos aqui.

```ts
import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Global, Module, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { and, asc, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { DatabaseService } from '../src/database/database.module.js';
import { CrmModule } from '../src/crm/crm.module.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { OpportunitiesService } from '../src/crm/opportunities.service.js';
import { MeetingsService } from '../src/crm/meetings.service.js';
import { ProposalsService } from '../src/crm/proposals.service.js';
import { SalesService } from '../src/sales/sales.service.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';
import type { Actor } from '../src/permissions/actor.js';
import { createEntrySchema, createLeadSchema, statusSchema } from '../src/crm/crm.schemas.js';
import { createMeetingSchema, meetingStatusSchema, rescheduleMeetingSchema, updateMeetingSchema } from '../src/crm/meeting.schemas.js';
import { createProposalSchema } from '../src/crm/proposal.schemas.js';

// Escopo: automações de status do CRM e o entorno (Spec "Status automáticos do CRM", seção 13).
config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_crm_status_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>;
let app: INestApplicationContext;
let leads: LeadCaptureService, cards: OpportunitiesService, meetings: MeetingsService, proposals: ProposalsService, sales: SalesService;
let owner: string, company: string, service: string, actor: Actor;

const STATUSES = ['NEW', 'CONTACTING', 'QUALIFIED', 'DISQUALIFIED', 'LOST', 'WON'] as const;
type Status = typeof STATUSES[number];
const REQUALIFIED: readonly Status[] = ['NEW', 'CONTACTING', 'LOST', 'DISQUALIFIED'];
const ctx = () => ({ userId: owner, companyId: company });

@Global()
@Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] })
class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, CrmModule] })
class TestAppModule {}

async function newLead() {
  return leads.create(ctx(), createLeadSchema.parse({ lead: { name: 'Maria' }, interest: { primaryServiceId: service } }), randomUUID());
}
async function opportunity(id: string) {
  const [row] = await db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, id));
  return row;
}
async function setStatus(id: string, status: Status) {
  const current = await opportunity(id);
  if (current.commercialStatus === status) return;
  const withReason = status === 'LOST' || status === 'DISQUALIFIED';
  await cards.status(ctx(), id, statusSchema.parse({
    expectedVersion: current.version, status, ...(withReason ? { reasonCode: 'PRICE', reasonText: 'Sem orçamento' } : {}),
  }));
}
async function statusChanges(opportunityId: string) {
  return db.select().from(s.crmActivities)
    .where(and(eq(s.crmActivities.opportunityId, opportunityId), eq(s.crmActivities.kind, 'STATUS_CHANGED')))
    .orderBy(asc(s.crmActivities.occurredAt), asc(s.crmActivities.recordedAt), asc(s.crmActivities.id));
}
async function lastStatusChange(opportunityId: string) {
  const list = await statusChanges(opportunityId);
  return list[list.length - 1];
}
function meetingInput(contactId: string, opportunityId: string | null) {
  return createMeetingSchema.parse({
    contactId, opportunityId, startsAt: '2030-01-15T14:00:00-03:00', endsAt: '2030-01-15T15:00:00-03:00',
    reminderMinutes: [], allowConflict: true,
  });
}
function schedule(contactId: string, opportunityId: string | null) {
  return meetings.create(ctx(), meetingInput(contactId, opportunityId), randomUUID());
}
const proposalItem = () => ({ serviceId: service, quantity: '1.0000', unitPrice: '1000.00' });
async function acceptedProposal(opportunityId: string) {
  const created = await proposals.create(ctx(), createProposalSchema.parse({ opportunityId, newCustomer: {}, items: [proposalItem()] }), randomUUID());
  const id = String(created.proposalId);
  // A criação já emite a proposta (SENT); falta só o aceite.
  await proposals.transition(ctx(), id, 'accept', { expectedVersion: created.version }, randomUUID());
  return id;
}
async function convertProposal(proposalId: string) {
  const [p] = await db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
  const converted = await proposals.convert(ctx(), proposalId, { expectedVersion: p.version }, randomUUID(), actor);
  return String(converted.saleId);
}
/** Completa o rascunho com data da venda e uma forma de pagamento que soma o total. */
async function readyDraft(saleId: string) {
  const [sale] = await db.update(s.sales).set({ soldOn: '2030-01-10' }).where(eq(s.sales.id, saleId)).returning();
  await db.insert(s.saleInstallments).values({ companyId: company, saleId, number: 1, paymentMethod: 'PIX', amount: sale.totalAmount, dueOn: '2030-02-10' });
}
async function saleVersion(saleId: string) {
  const [sale] = await db.select({ version: s.sales.version }).from(s.sales).where(eq(s.sales.id, saleId));
  return sale.version;
}
async function confirm(saleId: string) {
  return sales.confirm(actor, saleId, { expectedVersion: await saleVersion(saleId), initialReceipts: [] }, 'test:confirm');
}
async function cancel(saleId: string) {
  return sales.cancel(company, saleId, owner, await saleVersion(saleId), 'Cliente desistiu');
}
async function confirmedSale(proposalId: string) {
  const saleId = await convertProposal(proposalId);
  await readyDraft(saleId);
  await confirm(saleId);
  return saleId;
}

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Defina DATABASE_URL para o teste isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  const migrationsFolder = fileURLToPath(new URL('../database/drizzle', import.meta.url));
  for (const migration of readMigrationFiles({ migrationsFolder })) for (const statement of migration.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
  vi.stubEnv('JWT_SECRET', 'crm-status-isolated-test-secret-with-32-characters');
  app = await NestFactory.createApplicationContext(TestAppModule, { logger: false });
  leads = app.get(LeadCaptureService); cards = app.get(OpportunitiesService); meetings = app.get(MeetingsService);
  proposals = app.get(ProposalsService); sales = app.get(SalesService);
}, 60_000);

afterAll(async () => {
  if (app) await app.close();
  if (client) await client.end();
  if (admin) {
    if (!/^gestaonf_crm_status_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido');
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    await admin.end();
  }
  vi.unstubAllEnvs();
});

beforeEach(async () => {
  // Cada teste usa empresa nova: configurações do CRM e contadores começam do padrão.
  const [user] = await db.insert(s.users).values({ name: 'Gestora', email: `${randomUUID()}@example.test` }).returning();
  owner = user.id;
  const [account] = await db.insert(s.accounts).values({ ownerUserId: owner, name: 'Conta de teste', status: 'ACTIVE', requestKey: randomUUID(), requestHash: '0'.repeat(64) }).returning();
  await db.insert(s.accountSubscriptions).values({ accountId: account.id, status: 'ACTIVE', source: 'LEGACY_DEV' });
  const [created] = await db.insert(s.companies).values({ accountId: account.id, tradeName: 'Empresa de teste' }).returning();
  company = created.id;
  await db.insert(s.companyUsers).values({ companyId: company, userId: owner, role: 'OWNER' });
  const resolved = await resolveActor(db, owner, company);
  if (!resolved) throw new Error('Titular sem acesso à empresa de teste');
  actor = resolved;
  const [registered] = await db.insert(s.services).values({ companyId: company, name: 'Implantação', suggestedUnitPrice: '1000.00' }).returning();
  service = registered.id;
});

describe('lead novo entra como NEW (RN-1)', () => {
  it('captação de lead, nova entrada e proposta para cliente sem lead criam negociação NEW', async () => {
    const lead = await newLead();
    const entry = await leads.addEntry(ctx(), lead.leadId, createEntrySchema.parse({}), randomUUID());
    const [customer] = await db.insert(s.customers).values({ companyId: company, name: 'Cliente direto' }).returning();
    const created = await proposals.create(ctx(), createProposalSchema.parse({ customerId: customer.id, createOpportunity: true, items: [proposalItem()] }), randomUUID());
    const [proposal] = await db.select().from(s.crmProposals).where(eq(s.crmProposals.id, String(created.proposalId)));
    for (const id of [lead.opportunityId, entry.opportunityId, proposal.opportunityId]) {
      expect((await opportunity(id)).commercialStatus).toBe('NEW');
    }
  });
});
```

- [ ] **Passo 2: rodar o teste**

Run: `npm test --prefix backend -- tests/crm-status-automation.test.ts`
Expected: `Test Files  1 passed (1)` e `Tests  1 passed (1)`. É uma caracterização: a RN-1 já vale.

- [ ] **Passo 3: typecheck**

Run: `npm run typecheck`
Expected: termina sem erros (exit 0).

- [ ] **Passo 4: se o bootstrap do Nest falhar**

Se o erro citar uma variável de ambiente ausente no construtor de algum provider de `SalesModule`, `FilesModule` ou `FiscalModule`, confira se o `.env` da raiz tem essa variável. O teste carrega esse arquivo. Não crie mocks de módulos: o teste usa os mesmos módulos que a API. Deixe as mudanças no working tree.

---

### Tarefa 2: caracterização do que não muda (RN-3, RN-6, RN-7, RN-9, RN-15)

**Files:**
- Modify: `backend/tests/crm-status-automation.test.ts` (acrescentar no fim)

- [ ] **Passo 1: acrescentar os testes**

```ts
describe('reunião: casos sem mudança de regra', () => {
  it.each(STATUSES)('status inicial %s com a automação desligada não muda', async (initial) => {
    await meetings.updateSettings(ctx(), { expectedVersion: 1, qualifyOpportunityOnMeeting: false });
    const lead = await newLead();
    await setStatus(lead.opportunityId, initial);
    const result = await schedule(lead.leadId, lead.opportunityId);
    expect(result.opportunityQualified).toBe(false);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe(initial);
    expect((await statusChanges(lead.opportunityId)).filter(a => a.causeReference?.startsWith('meeting:'))).toHaveLength(0);
  });

  it('repetir a criação com a mesma chave não qualifica de novo (RN-7)', async () => {
    const lead = await newLead();
    const key = randomUUID(), input = meetingInput(lead.leadId, lead.opportunityId);
    const first = await meetings.create(ctx(), input, key);
    expect(first.opportunityQualified).toBe(true);
    await setStatus(lead.opportunityId, 'CONTACTING');
    const replay = await meetings.create(ctx(), input, key);
    expect(replay).toEqual(first);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('CONTACTING');
    expect((await statusChanges(lead.opportunityId)).filter(a => a.causeReference?.startsWith('meeting:'))).toHaveLength(1);
  });

  it('reunião sem negociação vinculada não muda nenhuma situação (RN-6)', async () => {
    const lead = await newLead();
    await setStatus(lead.opportunityId, 'LOST');
    const result = await schedule(lead.leadId, null);
    expect(result.opportunityQualified).toBe(false);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('LOST');
  });

  it('cancelar, reabrir, editar, reagendar e concluir a reunião não mudam a negociação (RN-6)', async () => {
    const lead = await newLead();
    const id = String((await schedule(lead.leadId, lead.opportunityId)).meetingId);
    const version = async () => (await db.select({ version: s.crmMeetings.version }).from(s.crmMeetings).where(eq(s.crmMeetings.id, id)))[0].version;
    await meetings.status(ctx(), id, meetingStatusSchema.parse({ expectedVersion: await version(), status: 'CANCELED' }));
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('QUALIFIED');
    await meetings.reopen(ctx(), id, { expectedVersion: await version(), allowConflict: true });
    await setStatus(lead.opportunityId, 'LOST');
    await meetings.update(ctx(), id, updateMeetingSchema.parse({ expectedVersion: await version(), meetingUrl: 'https://example.test/sala', allowConflict: true }));
    await meetings.reschedule(ctx(), id, rescheduleMeetingSchema.parse({ expectedVersion: await version(), startsAt: '2030-01-16T14:00:00-03:00', endsAt: '2030-01-16T15:00:00-03:00', allowConflict: true }));
    await meetings.status(ctx(), id, meetingStatusSchema.parse({ expectedVersion: await version(), status: 'COMPLETED' }));
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('LOST');
    expect((await statusChanges(lead.opportunityId)).filter(a => a.causeReference?.startsWith('meeting:'))).toHaveLength(1);
  });
});

describe('ganho pela confirmação do pedido de proposta', () => {
  it('converter não muda a situação; confirmar marca WON com a causa do pedido (RN-8, RN-9)', async () => {
    const lead = await newLead();
    await setStatus(lead.opportunityId, 'CONTACTING');
    const saleId = await convertProposal(await acceptedProposal(lead.opportunityId));
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('CONTACTING');
    await readyDraft(saleId);
    await confirm(saleId);
    const won = await opportunity(lead.opportunityId);
    expect(won.commercialStatus).toBe('WON');
    expect(won.closedAt).not.toBeNull();
    expect(await lastStatusChange(lead.opportunityId)).toMatchObject({ causeReference: `sale:${saleId}`, changes: { before: 'CONTACTING', after: 'WON' } });
  });

  it('WON manual não é desfeito pelo cancelamento do pedido de proposta (RN-14, RN-15)', async () => {
    const lead = await newLead();
    const proposalId = await acceptedProposal(lead.opportunityId);
    await setStatus(lead.opportunityId, 'WON');
    const saleId = await confirmedSale(proposalId);
    expect((await statusChanges(lead.opportunityId)).some(a => a.causeReference === `sale:${saleId}`)).toBe(false);
    await cancel(saleId);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('WON');
  });

  it('WON automático seguido de LOST e WON manuais não é desfeito pelo cancelamento (RN-12)', async () => {
    const lead = await newLead();
    const saleId = await confirmedSale(await acceptedProposal(lead.opportunityId));
    await setStatus(lead.opportunityId, 'LOST');
    await setStatus(lead.opportunityId, 'WON');
    await cancel(saleId);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('WON');
  });
});
```

- [ ] **Passo 2: rodar**

Run: `npm test --prefix backend -- tests/crm-status-automation.test.ts`
Expected: `Tests  13 passed (13)`. Todos já valem no código atual.

Se algum falhar, investigue antes de seguir: é divergência entre a Spec e o código atual. Não ajuste a asserção para passar. Leve o caso ao Revisor ou ao Arquiteto.

- [ ] **Passo 3: typecheck**

Run: `npm run typecheck`
Expected: exit 0.

**Fim da Etapa 1:** deixe no working tree e acione o Revisor.

---

### Tarefa 3: reunião qualifica NEW, CONTACTING, LOST e DISQUALIFIED (RN-3 a RN-5)

**Files:**
- Modify: `backend/src/crm/meetings.service.ts:14-17`, `:113-128`
- Modify: `backend/src/crm/meetings.controller.ts:26`
- Test: `backend/tests/crm-status-automation.test.ts`

- [ ] **Passo 1: acrescentar os testes que falham**

```ts
describe('reunião qualifica a negociação vinculada (RN-3 a RN-5)', () => {
  it.each(STATUSES)('status inicial %s com a automação ligada', async (initial) => {
    const lead = await newLead();
    await setStatus(lead.opportunityId, initial);
    const before = await opportunity(lead.opportunityId);
    const result = await schedule(lead.leadId, lead.opportunityId);
    const after = await opportunity(lead.opportunityId);
    const fromMeeting = (await statusChanges(lead.opportunityId)).filter(a => a.causeReference === `meeting:${result.meetingId}`);
    if (REQUALIFIED.includes(initial)) {
      expect(result.opportunityQualified).toBe(true);
      expect(after).toMatchObject({ commercialStatus: 'QUALIFIED', closedAt: null, reasonCode: null, reasonText: null });
      expect(fromMeeting).toHaveLength(1);
      expect(fromMeeting[0].actorType).toBe('SYSTEM');
      expect(fromMeeting[0].changes).toMatchObject({ commercialStatus: { before: initial, after: 'QUALIFIED' } });
      if (initial === 'LOST' || initial === 'DISQUALIFIED') {
        expect(fromMeeting[0].changes).toMatchObject({
          closedAt: { before: before.closedAt!.toISOString(), after: null },
          reasonCode: { before: 'PRICE', after: null },
          reasonText: { before: 'Sem orçamento', after: null },
        });
      } else {
        expect(fromMeeting[0].changes).not.toHaveProperty('closedAt');
      }
    } else {
      expect(result.opportunityQualified).toBe(false);
      expect(after.commercialStatus).toBe(initial);
      expect(after.closedAt?.toISOString() ?? null).toBe(before.closedAt?.toISOString() ?? null);
      expect(fromMeeting).toHaveLength(0);
    }
  });
});

describe('concorrência: confirmar o pedido × agendar a reunião', () => {
  it('sobre negociação LOST, as duas operações concluem e a negociação termina WON', async () => {
    const lead = await newLead();
    const saleId = await convertProposal(await acceptedProposal(lead.opportunityId));
    await readyDraft(saleId);
    await setStatus(lead.opportunityId, 'LOST');
    const version = await saleVersion(saleId);
    const results = await Promise.allSettled([
      sales.confirm(actor, saleId, { expectedVersion: version, initialReceipts: [] }, 'test:confirm'),
      schedule(lead.leadId, lead.opportunityId),
    ]);
    expect(results.map(r => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('WON');
  });
});
```

- [ ] **Passo 2: confirmar a falha**

Run: `npm test --prefix backend -- tests/crm-status-automation.test.ts`
Expected: `Tests  2 failed | 18 passed (20)`. Os que falham são "status inicial DISQUALIFIED com a automação ligada" e "status inicial LOST com a automação ligada", com `expected false to be true` em `opportunityQualified`.

- [ ] **Passo 3: implementar em `meetings.service.ts`**

Logo após a linha 16 (`type Access = ...`), acrescente:

```ts
/** Situações que a reunião leva a QUALIFIED. WON não é reaberto e QUALIFIED já está no destino. */
const qualifiableOnMeeting = new Set(['NEW', 'CONTACTING', 'LOST', 'DISQUALIFIED']);
```

Substitua a linha 114:

```ts
      const qualified = !!(card && settings.qualifyOpportunityOnMeeting && ['NEW', 'CONTACTING'].includes(card.commercialStatus));
```

por:

```ts
      const qualified = !!(card && settings.qualifyOpportunityOnMeeting && qualifiableOnMeeting.has(card.commercialStatus));
```

Substitua o bloco das linhas 123-128:

```ts
      if (qualified && card) {
        await tx.update(crmOpportunities).set({ commercialStatus: 'QUALIFIED' }).where(and(eq(crmOpportunities.companyId, a.companyId), eq(crmOpportunities.id, card.id)));
        await tx.insert(crmActivities).values({ companyId: a.companyId, contactId: meeting.contactId, opportunityId: card.id, meetingId: meeting.id,
          kind: 'STATUS_CHANGED', actorType: 'SYSTEM', ...statusChangeTimestamps(),
          changes: { commercialStatus: { before: card.commercialStatus, after: 'QUALIFIED' } }, causeReference: `meeting:${meeting.id}` });
      }
```

por:

```ts
      if (qualified && card) {
        // Reabrir perda ou desqualificação exige limpar encerramento e motivo (CHECKs da tabela); a atividade guarda os valores anteriores.
        const patch = { commercialStatus: 'QUALIFIED', closedAt: null, reasonCode: null, reasonText: null };
        await tx.update(crmOpportunities).set(patch).where(and(eq(crmOpportunities.companyId, a.companyId), eq(crmOpportunities.id, card.id)));
        await tx.insert(crmActivities).values({ companyId: a.companyId, contactId: meeting.contactId, opportunityId: card.id, meetingId: meeting.id,
          kind: 'STATUS_CHANGED', actorType: 'SYSTEM', ...statusChangeTimestamps(),
          changes: changedFields(card, patch), causeReference: `meeting:${meeting.id}` });
      }
```

`changedFields` já é importado na linha 5. O `card` vem de `links`, travado com `FOR UPDATE`, então o status lido é o atual.

- [ ] **Passo 4: ajustar o resumo Swagger em `meetings.controller.ts:26`**

Substituir:

```ts
  @ApiOperation({ summary: 'Agenda reunião e qualifica somente a oportunidade explícita autorizada' })
```

por:

```ts
  @ApiOperation({ summary: 'Agenda reunião; qualifica a negociação vinculada nova, em contato, perdida ou desqualificada (ganha não muda)' })
```

- [ ] **Passo 5: rodar**

Run: `npm test --prefix backend -- tests/crm-status-automation.test.ts`
Expected: `Tests  20 passed (20)`.

Run: `npm run typecheck`
Expected: exit 0.

**Fim da Etapa 2:** deixe no working tree e acione o Revisor.

---

### Tarefa 4: reversão do ganho só quando automática e sem outro pedido confirmado (RN-11 a RN-14)

**Files:**
- Modify: `backend/src/crm/proposal-sale-link.ts:3-5`, `:84-116`
- Test: `backend/tests/crm-status-automation.test.ts`

- [ ] **Passo 1: acrescentar os testes que falham**

```ts
describe('cancelamento do pedido de proposta (RN-11 a RN-14)', () => {
  it('cancelar o pedido que marcou WON volta a negociação para QUALIFIED e reabre a proposta', async () => {
    const lead = await newLead();
    await setStatus(lead.opportunityId, 'CONTACTING');
    const proposalId = await acceptedProposal(lead.opportunityId);
    const saleId = await confirmedSale(proposalId);
    await cancel(saleId);
    expect(await opportunity(lead.opportunityId)).toMatchObject({ commercialStatus: 'QUALIFIED', closedAt: null, reasonCode: null, reasonText: null });
    expect(await lastStatusChange(lead.opportunityId)).toMatchObject({ causeReference: `sale-cancel:${saleId}`, changes: { before: 'WON', after: 'QUALIFIED' } });
    const [proposal] = await db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
    expect(proposal.status).toBe('ACCEPTED');
  });

  it('com dois pedidos confirmados, cancelar um mantém WON e cancelar o último volta para QUALIFIED', async () => {
    const lead = await newLead();
    const first = await acceptedProposal(lead.opportunityId);
    const second = await acceptedProposal(lead.opportunityId);
    const saleA = await confirmedSale(first);
    const saleB = await confirmedSale(second);
    expect((await statusChanges(lead.opportunityId)).filter(a => a.causeReference?.startsWith('sale:'))).toHaveLength(1);
    await cancel(saleA);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('WON');
    await cancel(saleB);
    expect(await opportunity(lead.opportunityId)).toMatchObject({ commercialStatus: 'QUALIFIED', closedAt: null });
    expect(await lastStatusChange(lead.opportunityId)).toMatchObject({ causeReference: `sale-cancel:${saleB}` });
  });
});

describe('concorrência: dois cancelamentos simultâneos', () => {
  it('cancelar os dois pedidos ao mesmo tempo termina em QUALIFIED com uma única reversão', async () => {
    const lead = await newLead();
    const saleA = await confirmedSale(await acceptedProposal(lead.opportunityId));
    const saleB = await confirmedSale(await acceptedProposal(lead.opportunityId));
    const [versionA, versionB] = await Promise.all([saleVersion(saleA), saleVersion(saleB)]);
    const results = await Promise.allSettled([
      sales.cancel(company, saleA, owner, versionA, 'Cliente desistiu'),
      sales.cancel(company, saleB, owner, versionB, 'Cliente desistiu'),
    ]);
    expect(results.map(r => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('QUALIFIED');
    expect((await statusChanges(lead.opportunityId)).filter(a => a.causeReference?.startsWith('sale-cancel:'))).toHaveLength(1);
  });
});
```

- [ ] **Passo 2: confirmar a falha**

Run: `npm test --prefix backend -- tests/crm-status-automation.test.ts`
Expected: `Tests  3 failed | 20 passed (23)`. Os 3 novos falham porque o código atual volta para o `before` (CONTACTING ou NEW), e não para QUALIFIED, e reverte com o pedido B ainda confirmado.

- [ ] **Passo 3: imports em `proposal-sale-link.ts`**

Substituir as linhas 4-5:

```ts
import { statusChangeTimestamps, terminal, type CrmTx } from './crm-normalization.js';
import { statuses } from './crm.schemas.js';
```

por:

```ts
import { statusChangeTimestamps, type CrmTx } from './crm-normalization.js';
```

A linha 3 (`and, desc, eq, ne, sql, type SQLWrapper`) fica como está.

- [ ] **Passo 4: substituir as linhas 84-116 (`restorableStatuses` e `revertProposalConversionInTx`)**

```ts
/** Situação resultante e anterior de uma atividade STATUS_CHANGED, nos dois formatos gravados (aninhado e plano). */
const statusAfter = sql`coalesce(${crmActivities.changes}->'commercialStatus'->>'after', ${crmActivities.changes}->>'after')`;
const statusBefore = sql`coalesce(${crmActivities.changes}->'commercialStatus'->>'before', ${crmActivities.changes}->>'before')`;
/** Causas gravadas pela automação de ganho. `proposal:` é o formato da conversão anterior ao e6f64bf; `sale-cancel:` não casa. */
const automaticWinCause = /^(?:sale|proposal):/;

/** O WON atual veio da automação quando a última transição para WON tem causa de pedido ou de proposta. */
async function currentWinIsAutomatic(tx: CrmTx, companyId: string, opportunityId: string) {
  const [win] = await tx.select({ causeReference: crmActivities.causeReference }).from(crmActivities)
    .where(and(
      eq(crmActivities.companyId, companyId), eq(crmActivities.opportunityId, opportunityId), eq(crmActivities.kind, 'STATUS_CHANGED'),
      sql`${statusAfter} = 'WON'`, sql`${statusBefore} IS DISTINCT FROM 'WON'`,
    ))
    .orderBy(desc(crmActivities.occurredAt), desc(crmActivities.recordedAt), desc(crmActivities.id)).limit(1);
  return automaticWinCause.test(win?.causeReference ?? '');
}

/** Outro pedido confirmado de proposta da mesma negociação mantém o ganho. */
async function hasOtherConfirmedProposalSale(tx: CrmTx, companyId: string, opportunityId: string, saleId: string) {
  const [other] = await tx.select({ id: sales.id }).from(sales)
    .innerJoin(crmProposals, and(eq(crmProposals.companyId, sales.companyId), eq(crmProposals.id, sales.sourceProposalId)))
    .where(and(eq(sales.companyId, companyId), eq(crmProposals.opportunityId, opportunityId), eq(sales.status, 'CONFIRMED'), ne(sales.id, saleId)))
    .limit(1);
  return !!other;
}

/** Reabre a proposta e desfaz o ganho automático quando nenhum outro pedido de proposta da negociação continua confirmado. */
export async function revertProposalConversionInTx(
  tx: CrmTx, actor: LinkActor, proposal: Proposal, sale: LinkedSale, reason: string,
) {
  if (proposal.status !== 'CONVERTED') return;
  const opportunity = await lockOpportunityInTx(tx, proposal);
  const now = new Date();
  const [updated] = await tx.update(crmProposals)
    .set({ status: 'ACCEPTED', convertedAt: null, version: proposal.version + 1, updatedAt: now })
    .where(eq(crmProposals.id, proposal.id)).returning();
  await recordProposalEventInTx(tx, actor, updated, 'CONVERSION_REVERTED', { status: 'CONVERTED', ...sale }, { status: 'ACCEPTED' }, reason);

  if (opportunity.commercialStatus !== 'WON') return;
  // As leituras abaixo rodam depois do lock da negociação: um cancelamento concorrente já commitado fica visível.
  if (!(await currentWinIsAutomatic(tx, actor.companyId, opportunity.id))) return;
  if (await hasOtherConfirmedProposalSale(tx, actor.companyId, opportunity.id, sale.saleId)) return;

  await tx.update(crmOpportunities).set({
    commercialStatus: 'QUALIFIED', closedAt: null, reasonCode: null, reasonText: null,
    version: opportunity.version + 1, updatedAt: now, lastActivityAt: now,
  }).where(eq(crmOpportunities.id, opportunity.id));
  await tx.insert(crmActivities).values({
    companyId: actor.companyId, contactId: proposal.contactId, opportunityId: opportunity.id,
    kind: 'STATUS_CHANGED', actorType: 'USER', actorUserId: actor.userId, ...statusChangeTimestamps(),
    changes: { before: 'WON', after: 'QUALIFIED' }, causeReference: `sale-cancel:${sale.saleId}`,
  });
}
```

Armadilhas:
- `cancelInTx` (`sales.service.ts:544-546`) grava CANCELED antes de chamar a reversão. Mesmo assim, o `ne(sales.id, saleId)` é a garantia explícita: não remova.
- Não mova as duas consultas para antes de `lockOpportunityInTx`. Em Read Committed, isso quebra o caso de concorrência.
- A reversão não consulta `winOpportunityOnProposalConversion`, porque a RN-14 aprovada torna a reversão independente do toggle.

- [ ] **Passo 5: rodar**

Run: `npm test --prefix backend -- tests/crm-status-automation.test.ts`
Expected: `Tests  23 passed (23)`.

Run: `npm run typecheck`
Expected: exit 0. Se aparecer `'terminal'` ou `'statuses'` não usado, confira o Passo 3.

- [ ] **Passo 6: confirmar a estabilidade da concorrência**

Rode o comando do Passo 5 mais 2 vezes.
Expected: `23 passed` nas duas, sem deadlock (`40P01`) nem timeout.

**Fim da Etapa 3:** deixe no working tree e acione o Revisor.

---

### Tarefa 5: interface (aviso no modal e texto do toggle)

**Files:**
- Modify: `frontend/src/features/crm/MeetingDialog.tsx:47`, `:123`, `:197-203`
- Modify: `frontend/src/features/crm/AgendaPage.tsx:148`

- [ ] **Passo 1: consulta da configuração no modal**

Em `MeetingDialog.tsx`, logo após a linha 47 (`const opportunities = useQuery(...)`):

```tsx
  // Mesma chave da tela da Agenda: o cache é compartilhado. Quem agenda (agenda.manage) tem agenda.access.
  const meetingSettings = useQuery({ queryKey: ['meeting-settings', companyId], queryFn: () => api.meetingSettings(companyId), enabled: !!companyId && !meetingId });
```

- [ ] **Passo 2: estado derivado**

Logo após a linha 123 (`const canEdit = ...`):

```tsx
  const linkedStatus = opportunities.data?.items.find((item) => item.id === form.opportunityId)?.commercialStatus;
  const reopensOpportunity = !meetingId && meetingSettings.data?.qualifyOpportunityOnMeeting === true
    && (linkedStatus === 'LOST' || linkedStatus === 'DISQUALIFIED');
```

- [ ] **Passo 3: aviso no campo "Negociação vinculada" (linhas 197-203)**

Substituir:

```tsx
                      <select value={form.opportunityId} onChange={(event) => set('opportunityId', event.target.value)} disabled={!form.contactId}>
```

por:

```tsx
                      <select value={form.opportunityId} onChange={(event) => set('opportunityId', event.target.value)} disabled={!form.contactId} aria-describedby={reopensOpportunity ? 'agenda-opportunity-reopen-hint' : undefined}>
```

Logo após o `</select>` desse campo (linha 203), antes de `</label>`:

```tsx
                      {reopensOpportunity && <small id="agenda-opportunity-reopen-hint" className="field-hint">Agendar vai reabrir esta negociação como Qualificado.</small>}
```

Não é preciso estado novo, efeito nem animação. Quando a configuração estiver carregando ou com erro, ou quando a negociação do preset estiver fora da lista, o aviso simplesmente não aparece.

- [ ] **Passo 4: texto do toggle em `AgendaPage.tsx:148`**

Dentro da linha 148, substituir o trecho:

```tsx
<label><input type="checkbox" checked={qualify} onChange={(event) => setQualify(event.target.checked)} disabled={!canEdit || busy} /> Qualificar a negociação ao agendar</label>
```

por:

```tsx
<label><input type="checkbox" checked={qualify} onChange={(event) => setQualify(event.target.checked)} disabled={!canEdit || busy} aria-describedby="agenda-qualify-hint" /> Qualificar a negociação ao agendar</label><small id="agenda-qualify-hint" className="field-hint">Também reabre negociações perdidas ou desqualificadas. Negociações ganhas não mudam.</small>
```

- [ ] **Passo 5: typecheck e build**

Run: `npm run typecheck`
Expected: exit 0.

Run: `npm run build --prefix frontend`
Expected: termina com a mensagem `built in` do Vite e sem erros de `tsc -b`.

- [ ] **Passo 6: roteiro manual**

Suba o ambiente com `npm run dev --prefix backend` e `npm run dev --prefix frontend`.
1. Agenda > Nova reunião. Escolha um lead com negociação **Perdido**, com "Qualificar a negociação ao agendar" ligado nas Preferências. O aviso aparece sob "Negociação vinculada".
2. Troque para uma negociação **Ganho**, **Novo lead** ou "Sem negociação". O aviso some.
3. Desligue o toggle nas Preferências e repita o item 1. O aviso não aparece.
4. Com o teclado, dê Tab até o select. O leitor de tela lê o aviso como descrição.
5. Agende sobre a negociação Perdido com o toggle ligado. Aparece o toast "Reunião agendada e negociação qualificada.", e a negociação mostra **Qualificado**.
6. Em Preferências, o texto de ajuda aparece sob o toggle, sem quebrar o layout do formulário.

---

### Tarefa 6: documentação (Spec, seção 11)

**Files:**
- Modify: `backend/src/support/help/crm.md:12`, `:27`
- Modify: `backend/src/support/help/agenda.md:20`
- Modify: `backend/src/support/help/propostas.md:22`
- Modify: `backend/src/crm/MEETINGS-ARCHITECTURE.md:52-53`
- Modify: `backend/src/crm/MEETINGS-IMPLEMENTATION.md:11`
- Modify: `backend/src/crm/PROPOSALS-ARCHITECTURE.md:94`, `:121`
- Modify: `backend/src/crm/PROPOSALS-IMPLEMENTATION.md:42`
- Modify: `backend/src/crm/README.md` (após a linha 52)

- [ ] **Passo 1: `crm.md:12`**, substituir o parágrafo por:

```markdown
Com a opção das propostas ligada, a negociação passa a **Ganho** quando o pedido da proposta é confirmado no **Portal de Serviços**. Criar o pedido em rascunho não muda a situação. Se esse pedido for cancelado, a negociação volta para **Qualificado** quando o ganho veio da confirmação do pedido e nenhum outro pedido de proposta da mesma negociação continua confirmado. Um **Ganho** marcado manualmente não é desfeito.
```

- [ ] **Passo 2: `crm.md:27`**, substituir o item por:

```markdown
- Quando uma reunião é agendada para uma negociação **Novo lead**, **Em contato**, **Perdido** ou **Desqualificado**, ela passa automaticamente para **Qualificado**, conforme as **Preferências** da Agenda. Ao reabrir uma negociação perdida ou desqualificada, a data de encerramento e o motivo são limpos e ficam no histórico. Negociações **Ganho** não mudam. Editar, reagendar, concluir ou cancelar a reunião não muda a situação.
```

- [ ] **Passo 3: `agenda.md:20`**, substituir por:

```markdown
Em **Preferências** você define a **Antecedência padrão** dos lembretes, o **Conflito de horários** (**Pedir confirmação** ou **Permitir sobreposição**) e se a negociação é qualificada ao agendar. Com essa opção ligada, agendar uma reunião vinculada leva a negociação nova, em contato, perdida ou desqualificada para **Qualificado**. Negociações ganhas não mudam.
```

- [ ] **Passo 4: `propostas.md:22`**, substituir por (corrige "excluído" para "cancelado"):

```markdown
Se o rascunho do pedido for descartado, a proposta continua **Aceita** e pode gerar outro pedido. Se o pedido confirmado for cancelado, a proposta volta a **Aceita**. A negociação volta para **Qualificado** se o ganho veio da confirmação de um pedido de proposta e nenhum outro pedido de proposta da mesma negociação continuar confirmado. Um **Ganho** marcado manualmente não muda.
```

- [ ] **Passo 5: `MEETINGS-ARCHITECTURE.md:52-53`**, substituir as duas linhas por:

```markdown
- Estados próprios: Agendada, Realizada, Cancelada e Não compareceu. Reabertura é comando explícito; editar, reagendar, mudar a situação ou reabrir a reunião nunca altera a situação da negociação.
- Agendar qualifica somente a oportunidade explicitamente vinculada, quando a configuração da empresa permite: NEW, CONTACTING, LOST e DISQUALIFIED passam a QUALIFIED, limpando `closed_at` e o motivo e gravando os valores anteriores na atividade `STATUS_CHANGED` (causa `meeting:<id>`). WON e QUALIFIED não mudam. Não escolhe a oportunidade automaticamente com base no contato.
```

- [ ] **Passo 6: `MEETINGS-IMPLEMENTATION.md:11`**, substituir por:

```markdown
- Qualificar somente a oportunidade escolhida em NEW, CONTACTING, LOST ou DISQUALIFIED, quando a automação está ativa; WON não é reaberto. Cancelar a reunião não encerra a negociação nem desfaz a qualificação.
```

- [ ] **Passo 7: `PROPOSALS-ARCHITECTURE.md:94`**, substituir por:

```markdown
- Eventual automação de etapa “Proposta enviada” ocorre somente no comando enviar, se configurada. Automação de `WON` ocorre somente na confirmação do pedido originado da proposta e se configurada. O cancelamento desse pedido volta a oportunidade para `QUALIFIED` só quando o ganho atual veio dessa automação e nenhum outro pedido de proposta da oportunidade continua `CONFIRMED`. Ganho manual da oportunidade não cria pedido e não é desfeito pelo cancelamento.
```

- [ ] **Passo 8: `PROPOSALS-ARCHITECTURE.md:121`**, substituir por:

```markdown
3. Em **uma transação PostgreSQL**, criar pedido `DRAFT` usando o snapshot aceito, inserir `sale_items` e `sale_status_history`, preencher `sales.source_proposal_id` e registrar `crm_proposal_events`/`crm_activities` (`SALE_DRAFT_CREATED`). A proposta continua `ACCEPTED` e a oportunidade não muda; a confirmação do pedido marca a proposta `CONVERTED` e, se configurado, a oportunidade `WON`.
```

- [ ] **Passo 9: `PROPOSALS-IMPLEMENTATION.md:42`**, substituir a linha da tabela por:

```markdown
| `GET/PATCH /crm/proposal-settings` | Automação de ganho na confirmação do pedido da proposta (coluna `win_opportunity_on_proposal_conversion`) e etapa após envio; gestor altera com versão |
```

- [ ] **Passo 10: `README.md`**, acrescentar após a linha 52 (`- Mudar para WON não cria ...`):

```markdown
- Automações de situação: lead novo nasce NEW; agendar reunião vinculada leva NEW, CONTACTING, LOST e DISQUALIFIED a QUALIFIED (`qualify_opportunity_on_meeting`); a confirmação do pedido de proposta marca WON (`win_opportunity_on_proposal_conversion`); o cancelamento desfaz só o WON automático sem outro pedido de proposta confirmado, voltando a QUALIFIED. Não há automação para CONTACTING.
- Mudança manual de situação é sempre permitida, inclusive para WON.
```

- [ ] **Passo 11: conferência**

Run: `git -C C:/Users/pedro/Documents/GitHub/GestaoNF grep -n "NEW/CONTACTING\|pedido confirmado for excluído\|somente na conversão efetiva" -- backend/src`
Expected: nenhuma linha.

**Fim da Etapa 4:** deixe no working tree e acione o Revisor.

---

### Tarefa 7: verificação final integrada

- [ ] **Passo 1:** `npm test --prefix backend -- tests/crm-status-automation.test.ts`. Expected: `Tests  23 passed (23)`.
- [ ] **Passo 2:** `npm run typecheck`. Expected: exit 0.
- [ ] **Passo 3:** `npm run build --prefix frontend`. Expected: build concluído sem erros.
- [ ] **Passo 4:** `git -C C:/Users/pedro/Documents/GitHub/GestaoNF status --short`. Expected:
  - um único arquivo novo: `backend/tests/crm-status-automation.test.ts`;
  - modificados só os arquivos do mapa;
  - nada em `backend/database/` (CA-2: sem migração).
- [ ] **Passo 5:** `git -C C:/Users/pedro/Documents/GitHub/GestaoNF grep -n "restorableStatuses" -- backend/src`. Expected: nenhuma linha (CA-2: sem código morto).
- [ ] **Passo 6:** entregar ao usuário o consolidado: etapas, achados e correções, testes executados e riscos remanescentes (Spec, seção 12). Lembrar a tarefa da sessão principal: propor a Pedro a atualização da nota do Obsidian [[GestãoNF - CRM]]. Nenhum commit.

---

## Autorrevisão (cobertura da Spec)

| Requisito | Tarefa |
|---|---|
| RN-1 | 1 |
| RN-2 | 6 (README); sem código, por desenho |
| RN-3, RN-4, RN-5 | 3 (testes do caso 1 e implementação) |
| RN-6, RN-7 | 2 |
| RN-8, RN-9 | 2 |
| RN-10 | Sem mudança de código e fora da lista de casos da Spec (seção 13). Nenhuma tarefa nova. |
| RN-11 a RN-13 | 4 |
| RN-14, RN-15 | 2 (casos 10 e 11) e 4 (independência do toggle no código) |
| RN-16 | 5 e 6 |
| Seção 8 (concorrência) | 3 (confirmar × agendar) e 4 (cancelar × cancelar) |
| Seção 10 (interface) | 5 |
| Seção 11 (documentação) | 6 (a nota do Obsidian fica na Tarefa 7, Passo 6, como tarefa da sessão principal) |
| CA-1 a CA-5 | 7 |
