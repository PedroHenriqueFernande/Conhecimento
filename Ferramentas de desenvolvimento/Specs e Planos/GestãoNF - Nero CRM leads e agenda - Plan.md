# GestãoNF - Nero CRM leads e agenda - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao Nero (WhatsApp) consulta de leads e agenda, cadastro de lead e o ciclo completo de reuniões (marcar, remarcar, desmarcar, registrar resultado), com as mesmas regras e permissões do site e confirmação obrigatória.

**Architecture:** As ferramentas novas seguem o padrão do `ToolRegistry`: leituras como `ReadTool`, gravações como `WriteOperation` executadas por `propor_operacoes`, com ensaio em transação revertida, resumo determinístico e enquete/botões. O `MeetingsService` ganha um núcleo transacional (`createInTx`, `rescheduleInTx`, `statusInTx`), para que o ensaio nunca grave. A conversão de data/hora local para instante fica num único helper, que usa o PostgreSQL.

**Tech Stack:** NestJS 12 + Fastify, Drizzle ORM 0.45 (postgres-js), PostgreSQL, Zod 4, Vitest.

**Spec (fonte):** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Nero CRM leads e agenda - Spec.md` (aprovada pelo Pedro em 06/12/2026, inclusive D13/RN-10). Base: `main`, HEAD `af83160`.

---

## Errata (07/12/2026)

- **Task 6 (fiação):** o Plan foi escrito antes de existir `backend/tests/nero-company-isolation.test.ts`, criado na correção de isolamento entre empresas (aprovada em 06/12). Quando `ReadServices` ganhar `leads`, `opportunities`, `meetings` e `leadCapture`, atualize também a chamada de `createToolRegistry` nesse teste (perto das linhas 182-186). Atualize também qualquer outro chamador que o typecheck acusar. O teste precisa continuar com 13/13 passando. Isso foi apontado pelo Arquiteto ao escrever o Plan B, cuja Task 1 apenas confere esse ajuste.
- **Decisões da implementação (07/12/2026, aprovada pelo Revisor; o código do working tree prevalece sobre os blocos de código das tasks):**
  - Task 8: as duas conversões `localInstant` de `consultar_agenda` rodam em sequência, sem `Promise.all` (`crm-read-tools.ts:77-78`).
  - Task 9: os candidatos vêm de `leads.candidatesInTx(tx, ...)` (`lead-operations.ts:37`), não de `leads.candidates`. O arquivo novo `backend/src/crm/crm-transaction.ts` concentra os helpers `xmin`. O motivo é o esgotamento do pool (Spec D5).
  - Tasks 9 a 12: os opcionais usam `optionalField` (`write-support.ts:62`), nunca `.optional()` puro; `negociacao_id` continua `z.uuid().nullable().optional()` (Spec 5.2).
  - Task 10: `confirmationKey` com `negociacao:do-lote` (`opportunityKey`); `externalConflicts` recusa a sobreposição dentro do lote (`batchOverlap`) (Spec D9 e seção 10).
  - Task 11: `remarcar_reuniao` chama `requireScheduled` antes do domínio e recusa os mesmos horários (`sameTimes`). A nota da Task 11 sobre a recusa pelo domínio foi corrigida.
  - Tasks 10 a 15: os testes do Nero usam datas de 2041 (os dias da semana coincidem com 2030; 15/01/2041 é terça) para não virarem passado pela D8. As Tasks 1 e 5 continuam em 2030 e a Task 8 em 2031, porque não passam pela D8.
  - Task 13: `NERO_PROMPT_VERSION` = `'2026-12-07.2'` (o `.2` veio do ajuste do texto de reunião não agendada). As linhas do prompt acrescentadas na avaliação real estão na Spec, seção 12.
  - Fora do Plan original: rótulo do autor no frontend (`crm-utils.ts`, `MeetingDialog.tsx`), aprovado pelo Pedro (Spec 2.1).

## Regras do dono (valem para todas as tarefas)

- **Nunca commitar.** Onde a skill diria "Commit", o passo é "Deixar no working tree para revisão". Ao fim de cada etapa, o Revisor avalia o `git diff`.
- **Nunca usar `git stash`, `git restore`, `git reset` nem `git checkout -- <arquivo>`** no working tree.
- **Sem migration.** O banco já aceita tudo o que esta entrega grava:
  - `crm_activities` e `crm_meeting_events` aceitam `actor_type = 'NERO'` com usuário;
  - `crm_entries_capture_chk` aceita `capture_kind = 'NERO'` (conferido no banco dev em 06/12/2026).
  - Nenhuma tarefa altera `backend/database/src/schema.ts` nem cria arquivo em `backend/database/drizzle/`. Se uma tarefa parecer exigir migration, pare e devolva ao Arquiteto como lacuna de planejamento.
- **Lint:** o repositório não tem script de lint (`backend/package.json` e `package.json` da raiz). Typecheck e testes são as verificações automáticas. O critério 16.17 da Spec foi ajustado em 07/12/2026 para typecheck e testes; isso está registrado na autorrevisão (Task 16).

## Como a suíte roda

- PostgreSQL do Docker Compose (`gestaonf-postgres-1`, porta local do `.env`). Suba com `npm run infra:up` na raiz, se não estiver no ar.
- `backend/tests/helpers/crm-test-env.ts` lê `DATABASE_URL` (ou `CRM_TEST_DATABASE_URL`) do `.env` da raiz. Cada arquivo de teste cria um banco temporário `gestaonf_<prefixo>_<hex>`, aplica as migrations de `backend/database/drizzle` e o apaga no fim.
- **Um arquivo** (a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF\backend`): `npx vitest run tests/<arquivo>.test.ts`
- **Um teste:** `npx vitest run tests/<arquivo>.test.ts -t "<nome do teste>"`
- **Suíte do backend:** `npx vitest run` (o mesmo que `npm test` em `backend/`).
- **Typecheck** (a partir da raiz): `npm run backend:typecheck`
- **Avaliação com modelo real** (só na Task 15):
  - Git Bash: `NERO_LIVE_EVAL=1 npx vitest run tests/nero-crm-eval.live.test.ts`
  - PowerShell: `$env:NERO_LIVE_EVAL='1'; npx vitest run tests/nero-crm-eval.live.test.ts`
  - Exige `OPENAI_API_KEY` e `NILO_ENABLED=true` no `.env`.

## Estrutura de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/crm/meetings.service.ts` | Modificar | Núcleo transacional `createInTx`, `rescheduleInTx` (devolve reunião e conflitos) e `statusInTx` (com `mutateInTx`). Os métodos públicos viram invólucros com `db.transaction`. |
| `backend/src/crm/crm-history.service.ts` | Modificar | `HistoryActor` aceita `NERO`. |
| `backend/src/crm/lead-capture.service.ts` | Modificar | Com origem `NERO`, o histórico registra ator `NERO`. |
| `backend/src/assistant/tools/local-time.ts` | Criar | Única regra de data/hora local ↔ instante (PostgreSQL) e formatação com dia da semana. |
| `backend/src/assistant/tools/crm-read-tools.ts` | Criar | `buscar_leads`, `consultar_agenda`, `listar_responsaveis`. |
| `backend/src/assistant/tools/lead-operations.ts` | Criar | `criar_lead`. |
| `backend/src/assistant/tools/meeting-operations.ts` | Criar | `criar_reuniao`, `remarcar_reuniao`, `desmarcar_reuniao`, `registrar_resultado_reuniao` e a regra RN-05. |
| `backend/src/assistant/tools/index.ts` | Modificar | `ReadServices` com serviços de CRM e registro das ferramentas. |
| `backend/src/assistant/assistant.module.ts` | Modificar | Importa `CrmModule` e injeta os serviços no registro. |
| `backend/src/assistant/prompt.ts` | Modificar | Temas, dia da semana, seção "Leads e agenda", `NERO_PROMPT_VERSION`. |
| `backend/tests/nero-sales-fixture.ts` | Modificar | Passa os serviços novos a `createToolRegistry` (a assinatura muda). |
| `backend/tests/crm-meetings-intx.test.ts` | Criar | Caracterização do `MeetingsService`, INV-1 e ator NERO na captação. |
| `backend/tests/nero-local-time.test.ts` | Criar | Conversão e formatação de horário. |
| `backend/tests/nero-crm-fixture.ts` | Criar | Ambiente de teste do Nero CRM (banco, módulos, contexto, registro, ações). |
| `backend/tests/nero-crm-tools.test.ts` | Criar | Leituras, `criar_lead`, operações de reunião, prompt e catálogo. |
| `backend/tests/nero-crm-integration.test.ts` | Criar | INV-3, conflito alterado, concorrência, duas empresas, auditoria e logs. |
| `backend/tests/nero-crm-eval.live.test.ts` | Criar | Avaliação com modelo real (só com `NERO_LIVE_EVAL=1`). |

## Etapas (uma revisão do Revisor por etapa)

| Etapa | Tarefas | Por que juntas |
|---|---|---|
| 1. Caracterização | Task 1 | Fixa o comportamento atual antes de mexer no domínio |
| 2. Núcleo InTx | Tasks 2-3 | Extração e INV-1, a garantia de que o ensaio não grava |
| 3. Ator NERO | Task 4 | Mudança pequena no domínio de captação/histórico |
| 4. Horário local | Task 5 | Helper puro, base de leituras e reuniões |
| 5. Fiação e leituras | Tasks 6-8 | Módulo, fixtures e as três leituras |
| 6. Lead | Task 9 | Primeira gravação |
| 7. Reuniões | Tasks 10-12 | As quatro operações de reunião |
| 8. Prompt e catálogo | Task 13 | Texto do modelo e filtro por permissão |
| 9. Integração e avaliação | Tasks 14-15 | Riscos transversais e modelo real |
| 10. Autorrevisão | Task 16 | Conferência contra a Spec |

---

## Etapa 1 — Caracterização do MeetingsService

### Task 1: Testes de caracterização do MeetingsService

Fixa o comportamento atual dos métodos públicos que serão refatorados (Spec seção 7, "Caracterização antes da extração"). Os testes **devem passar já no código atual**. Eles não são TDD de funcionalidade nova; são a rede de segurança da Task 2.

**Files:**
- Create: `backend/tests/crm-meetings-intx.test.ts`

- [ ] **Step 1: Escrever os testes de caracterização**

```ts
// backend/tests/crm-meetings-intx.test.ts
// Caracterização do MeetingsService, INV-1 (ensaio não grava) e ator NERO na captação (Spec Nero CRM, seção 7).
import 'reflect-metadata';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpException, type INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { createContext, createTestDatabase, seedCompany, type TestDb } from './helpers/crm-test-env.js';
import { CrmModule } from '../src/crm/crm.module.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { MeetingsService } from '../src/crm/meetings.service.js';
import { createLeadSchema } from '../src/crm/crm.schemas.js';
import { createMeetingSchema, meetingStatusSchema, rescheduleMeetingSchema } from '../src/crm/meeting.schemas.js';

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let db: TestDb;
let app: INestApplicationContext;
let meetings: MeetingsService;
let leads: LeadCaptureService;
let seed: Awaited<ReturnType<typeof seedCompany>>;
const ctx = () => ({ userId: seed.ownerId, companyId: seed.companyId });

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'crm-meetings-intx-isolated-secret-with-32-chars');
  database = await createTestDatabase('crm_meetings');
  db = database.db;
  await database.migrate();
  app = await createContext(db, CrmModule);
  meetings = app.get(MeetingsService);
  leads = app.get(LeadCaptureService);
}, 60_000);

afterAll(async () => {
  await app?.close();
  await database?.drop();
  vi.unstubAllEnvs();
});

beforeEach(async () => { seed = await seedCompany(db); });

const at = (hour: string, day = '15') => `2030-01-${day}T${hour}:00-03:00`;
async function newLead(name = 'Maria Souza') {
  return leads.create(ctx(), createLeadSchema.parse({ lead: { name } }), randomUUID());
}
function meetingInput(contactId: string, opportunityId: string | null, start = '10:00', end = '11:00', allowConflict = false) {
  return createMeetingSchema.parse({ contactId, opportunityId, startsAt: at(start), endsAt: at(end), reminderMinutes: [30], allowConflict });
}
async function meetingRow(id: string) {
  const [row] = await db.select().from(s.crmMeetings).where(eq(s.crmMeetings.id, id));
  return row;
}
async function failure(promise: Promise<unknown>) {
  try { await promise; } catch (error) {
    if (error instanceof HttpException) return { status: error.getStatus(), body: error.getResponse() as Record<string, unknown> };
    throw error;
  }
  throw new Error('Esperava uma exceção HTTP');
}

describe('caracterização: create', () => {
  it('cria reunião agendada, evento, atividade de usuário, lembrete e qualifica a negociação', async () => {
    const lead = await newLead();
    const result = await meetings.create(ctx(), meetingInput(lead.leadId, lead.opportunityId), randomUUID());
    expect(result).toMatchObject({ conflicts: [], opportunityQualified: true });
    const meeting = await meetingRow(String(result.meetingId));
    expect(meeting).toMatchObject({ status: 'SCHEDULED', assignedUserId: seed.ownerId, version: 1 });
    expect(meeting.startsAt.toISOString()).toBe('2030-01-15T13:00:00.000Z');
    const events = await db.select().from(s.crmMeetingEvents).where(eq(s.crmMeetingEvents.meetingId, meeting.id));
    expect(events.map((e) => [e.kind, e.actorType])).toEqual([['CREATED', 'USER']]);
    const activities = await db.select().from(s.crmActivities).where(and(eq(s.crmActivities.meetingId, meeting.id), eq(s.crmActivities.kind, 'MEETING_CREATED')));
    expect(activities).toHaveLength(1);
    expect(activities[0]).toMatchObject({ actorType: 'USER', actorUserId: seed.ownerId, causeReference: `meeting:${meeting.id}` });
    const rules = await db.select().from(s.crmMeetingReminders).where(eq(s.crmMeetingReminders.meetingId, meeting.id));
    expect(rules.map((r) => [r.minutesBefore, r.active])).toEqual([[30, true]]);
    const [card] = await db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, lead.opportunityId));
    expect(card.commercialStatus).toBe('QUALIFIED');
  });

  it('mesma chave e mesmo corpo devolvem o mesmo resultado; outro corpo dá 409', async () => {
    const lead = await newLead();
    const key = randomUUID();
    const first = await meetings.create(ctx(), meetingInput(lead.leadId, lead.opportunityId), key);
    const again = await meetings.create(ctx(), meetingInput(lead.leadId, lead.opportunityId), key);
    expect(again).toEqual(first);
    const rows = await db.select().from(s.crmMeetings).where(eq(s.crmMeetings.companyId, seed.companyId));
    expect(rows).toHaveLength(1);
    const other = await failure(meetings.create(ctx(), meetingInput(lead.leadId, lead.opportunityId, '14:00', '15:00'), key));
    expect(other.status).toBe(409);
  });

  it('conflito com política WARN: sem allowConflict dá 409 MEETING_TIME_CONFLICT; com allowConflict devolve os conflitos', async () => {
    const lead = await newLead();
    const first = await meetings.create(ctx(), meetingInput(lead.leadId, null), randomUUID());
    const refused = await failure(meetings.create(ctx(), meetingInput(lead.leadId, null, '10:30', '11:30'), randomUUID()));
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: 'MEETING_TIME_CONFLICT' });
    const accepted = await meetings.create(ctx(), meetingInput(lead.leadId, null, '10:30', '11:30', true), randomUUID());
    expect((accepted.conflicts as { id: string }[]).map((c) => c.id)).toEqual([first.meetingId]);
  });
});

describe('caracterização: reschedule e status', () => {
  it('reschedule muda horário, versão e revisão; versão velha dá 409', async () => {
    const lead = await newLead();
    const created = await meetings.create(ctx(), meetingInput(lead.leadId, null), randomUUID());
    const id = String(created.meetingId);
    const moved = await meetings.reschedule(ctx(), id, rescheduleMeetingSchema.parse({ expectedVersion: 1, startsAt: at('14:00'), endsAt: at('15:00') }));
    expect(moved).toMatchObject({ id, version: 2, scheduleRevision: 2 });
    expect(moved).not.toHaveProperty('idempotencyKey');
    const events = await db.select().from(s.crmMeetingEvents).where(eq(s.crmMeetingEvents.meetingId, id)).orderBy(asc(s.crmMeetingEvents.occurredAt));
    expect(events.map((e) => e.kind)).toEqual(['CREATED', 'RESCHEDULED']);
    const stale = await failure(meetings.reschedule(ctx(), id, rescheduleMeetingSchema.parse({ expectedVersion: 1, startsAt: at('16:00'), endsAt: at('17:00') })));
    expect(stale.status).toBe(409);
  });

  it('cancelar grava motivo e cancela lembretes; reagendar cancelada dá 400; voltar para SCHEDULED dá 400', async () => {
    const lead = await newLead();
    const created = await meetings.create(ctx(), meetingInput(lead.leadId, null), randomUUID());
    const id = String(created.meetingId);
    const canceled = await meetings.status(ctx(), id, meetingStatusSchema.parse({ expectedVersion: 1, status: 'CANCELED', cancellationReason: 'Cliente pediu' }));
    expect(canceled).toMatchObject({ status: 'CANCELED', cancellationReason: 'Cliente pediu', version: 2 });
    const pending = await db.select().from(s.crmMeetingReminderOccurrences)
      .where(and(eq(s.crmMeetingReminderOccurrences.meetingId, id), eq(s.crmMeetingReminderOccurrences.status, 'PENDING')));
    expect(pending).toHaveLength(0);
    const moved = await failure(meetings.reschedule(ctx(), id, rescheduleMeetingSchema.parse({ expectedVersion: 2, startsAt: at('14:00'), endsAt: at('15:00') })));
    expect(moved).toMatchObject({ status: 400, body: { message: 'Somente reuniões agendadas podem ser reagendadas' } });
    const back = await failure(meetings.status(ctx(), id, meetingStatusSchema.parse({ expectedVersion: 2, status: 'SCHEDULED' })));
    expect(back.status).toBe(400);
  });

  it('concluir grava notas e próximos passos; não compareceu sem notas', async () => {
    const lead = await newLead();
    const a = String((await meetings.create(ctx(), meetingInput(lead.leadId, null), randomUUID())).meetingId);
    const b = String((await meetings.create(ctx(), meetingInput(lead.leadId, null, '14:00', '15:00'), randomUUID())).meetingId);
    const done = await meetings.status(ctx(), a, meetingStatusSchema.parse({ expectedVersion: 1, status: 'COMPLETED', outcomeNotes: 'Fechou escopo', nextSteps: 'Enviar proposta' }));
    expect(done).toMatchObject({ status: 'COMPLETED', outcomeNotes: 'Fechou escopo', nextSteps: 'Enviar proposta' });
    expect(done.completedAt).not.toBeNull();
    const absent = await meetings.status(ctx(), b, meetingStatusSchema.parse({ expectedVersion: 1, status: 'NO_SHOW' }));
    expect(absent).toMatchObject({ status: 'NO_SHOW', outcomeNotes: null });
  });
});
```

- [ ] **Step 2: Rodar no código atual**

Run: `npx vitest run tests/crm-meetings-intx.test.ts`
Expected: PASS (6 testes). Se algum falhar, a expectativa é que está errada, não o código. Ajuste a expectativa ao comportamento real e anote no relatório da etapa o que mudou e por quê.

- [ ] **Step 3: Deixar no working tree para revisão**

Sem commit. `git status` deve mostrar só `backend/tests/crm-meetings-intx.test.ts` como novo.

**Critério de conclusão:** os 6 testes passam no código atual (HEAD `af83160`) sem alteração em `src/`.

---

## Etapa 2 — Núcleo InTx e INV-1

### Task 2: Extrair `createInTx`, `rescheduleInTx` e `statusInTx` guiado por INV-1

**Files:**
- Modify: `backend/src/crm/meetings.service.ts:13-19` (tipos), `:100-137` (`create`), `:194-204` (`mutate`), `:226-255` (`reschedule`, `status`)
- Test: `backend/tests/crm-meetings-intx.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes de INV-1** (acrescentar ao fim de `backend/tests/crm-meetings-intx.test.ts`, e o import junto aos outros no topo)

```ts
// topo do arquivo, junto aos outros imports:
import type { CrmTx } from '../src/crm/crm-normalization.js';
```

```ts
// fim do arquivo:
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
const byId = <R extends { id: unknown }>(rows: R[]) => [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)));
/** Tudo o que o CRM grava para a empresa (Spec INV-1). */
async function snapshot(companyId: string) {
  const tables = await Promise.all([
    db.select().from(s.crmContacts).where(eq(s.crmContacts.companyId, companyId)).then(byId),
    db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.companyId, companyId)).then(byId),
    db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.companyId, companyId)).then(byId),
    db.select().from(s.crmActivities).where(eq(s.crmActivities.companyId, companyId)).then(byId),
    db.select().from(s.crmMeetings).where(eq(s.crmMeetings.companyId, companyId)).then(byId),
    db.select().from(s.crmMeetingParticipants).where(eq(s.crmMeetingParticipants.companyId, companyId)).then(byId),
    db.select().from(s.crmMeetingEvents).where(eq(s.crmMeetingEvents.companyId, companyId)).then(byId),
    db.select().from(s.crmMeetingReminders).where(eq(s.crmMeetingReminders.companyId, companyId)).then(byId),
    db.select().from(s.crmMeetingReminderOccurrences).where(eq(s.crmMeetingReminderOccurrences.companyId, companyId)).then(byId),
  ]);
  return JSON.stringify(tables);
}

describe('INV-1: ensaio não grava', () => {
  it('createInTx em transação desfeita devolve o resultado e não deixa nada', async () => {
    const lead = await newLead();
    const before = await snapshot(seed.companyId);
    const result = await rolledBack((tx) => meetings.createInTx(tx, { ...ctx(), actorType: 'NERO', causeReference: 'nero:teste' }, meetingInput(lead.leadId, lead.opportunityId), randomUUID()));
    expect(result).toMatchObject({ conflicts: [], opportunityQualified: true });
    expect(await snapshot(seed.companyId)).toBe(before);
  });

  it('rescheduleInTx devolve reunião e conflitos e não deixa nada', async () => {
    const lead = await newLead();
    const blocking = await meetings.create(ctx(), meetingInput(lead.leadId, null, '14:00', '15:00'), randomUUID());
    const target = await meetings.create(ctx(), meetingInput(lead.leadId, null), randomUUID());
    const before = await snapshot(seed.companyId);
    const result = await rolledBack((tx) => meetings.rescheduleInTx(tx, ctx(), String(target.meetingId),
      rescheduleMeetingSchema.parse({ expectedVersion: 1, startsAt: at('14:30'), endsAt: at('15:30'), allowConflict: true })));
    expect(result.meeting).toMatchObject({ id: target.meetingId, version: 2 });
    expect(result.conflicts.map((c) => c.id)).toEqual([blocking.meetingId]);
    expect(await snapshot(seed.companyId)).toBe(before);
  });

  it('statusInTx (cancelar e concluir) não deixa nada', async () => {
    const lead = await newLead();
    const id = String((await meetings.create(ctx(), meetingInput(lead.leadId, null), randomUUID())).meetingId);
    const before = await snapshot(seed.companyId);
    const canceled = await rolledBack((tx) => meetings.statusInTx(tx, ctx(), id, meetingStatusSchema.parse({ expectedVersion: 1, status: 'CANCELED', cancellationReason: 'Teste' })));
    expect(canceled.status).toBe('CANCELED');
    const done = await rolledBack((tx) => meetings.statusInTx(tx, ctx(), id, meetingStatusSchema.parse({ expectedVersion: 1, status: 'COMPLETED' })));
    expect(done.status).toBe('COMPLETED');
    expect(await snapshot(seed.companyId)).toBe(before);
  });

  it('captureInTx não deixa nada', async () => {
    const before = await snapshot(seed.companyId);
    const result = await rolledBack((tx) => leads.captureInTx(ctx(), createLeadSchema.parse({ lead: { name: 'Ana Paula', phone: '11988880000' } }), randomUUID(), tx,
      undefined, { kind: 'NERO', namespace: 'nero:action', eventId: randomUUID() }));
    expect(result.leadId).toEqual(expect.any(String));
    expect(await snapshot(seed.companyId)).toBe(before);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/crm-meetings-intx.test.ts -t "INV-1"`
Expected: FAIL em `createInTx`, `rescheduleInTx` e `statusInTx` ("is not a function"). O teste de `captureInTx` pode passar já agora: ele existe (`lead-capture.service.ts:65`).

- [ ] **Step 3: Implementar a extração em `backend/src/crm/meetings.service.ts`**

3a. Logo depois de `const publicMeeting = ...` (linha 19), acrescentar:

```ts
type PublicMeeting = ReturnType<typeof publicMeeting>;
/** Reunião sobreposta do mesmo responsável, como devolvida por `conflictsFor`. */
export type MeetingConflict = { id: string; startsAt: Date; endsAt: Date };
```

3b. Substituir o método `create` (linhas 100-137) por:

```ts
  create(ctx: MeetingContext, input: CreateMeeting, key: string) {
    return this.database.db.transaction((tx) => this.createInTx(tx, ctx, input, key));
  }
  /** Fronteira de composição (ex.: ensaio do Nero): o chamador é dono da transação e já validou a entrada. */
  async createInTx(tx: CrmTx, ctx: MeetingContext, input: CreateMeeting, key: string) {
    const hash = commandHash(input), namespace = `crm.meetings.create:${ctx.userId}:${ctx.actorType ?? 'USER'}`;
    const a = await this.access(ctx, tx);
    await lockKeys(tx, [`${a.companyId}:${namespace}:${key}`]);
    const [existing] = await tx.select().from(crmMeetings).where(and(eq(crmMeetings.companyId, a.companyId), eq(crmMeetings.commandNamespace, namespace), eq(crmMeetings.idempotencyKey, key))).limit(1);
    if (existing) {
      await this.policy.meeting(a, existing.id, tx);
      if (existing.requestHash !== hash) throw new ConflictException('Idempotency-Key já utilizada com outro conteúdo');
      return existing.creationResult;
    }
    const responsible = input.assignedUserId ?? a.userId;
    await this.lockAgenda(tx, a, [responsible]);
    const card = await this.links(a, input.contactId, input.opportunityId ?? null, tx);
    const conflicts = await this.availability(tx, a, responsible, input.startsAt, input.endsAt, undefined, input.allowConflict);
    const settings = await this.settings(a, tx);
    const qualified = !!(card && settings.qualifyOpportunityOnMeeting && qualifiableOnMeeting.has(card.commercialStatus));
    const [meeting] = await tx.insert(crmMeetings).values({ companyId: a.companyId, contactId: input.contactId, opportunityId: input.opportunityId ?? null,
      assignedUserId: responsible, startsAt: input.startsAt, endsAt: input.endsAt, timezone: input.timezone ?? a.timezone,
      meetingUrl: input.meetingUrl ?? null,
      createdByUserId: a.userId, commandNamespace: namespace, idempotencyKey: key, requestHash: hash }).returning();
    await this.replaceParticipants(tx, a, meeting.id, this.normalizeParticipants(input.participants));
    const minutes = input.reminderMinutes ?? (settings.defaultReminderMinutes === null ? [] : [settings.defaultReminderMinutes]);
    await this.reminders.setRules(tx, meeting, minutes);
    await this.record(tx, a, meeting, 'CREATED', 'MEETING_CREATED', { meeting: publicMeeting(meeting), participants: input.participants, reminderMinutes: minutes, confirmedConflicts: conflicts });
    if (qualified && card) {
      // Reabrir perda ou desqualificação exige limpar encerramento e motivo (CHECKs da tabela); a atividade guarda os valores anteriores.
      const patch = { commercialStatus: 'QUALIFIED', closedAt: null, reasonCode: null, reasonText: null };
      await tx.update(crmOpportunities).set(patch).where(and(eq(crmOpportunities.companyId, a.companyId), eq(crmOpportunities.id, card.id)));
      await tx.insert(crmActivities).values({ companyId: a.companyId, contactId: meeting.contactId, opportunityId: card.id, meetingId: meeting.id,
        kind: 'STATUS_CHANGED', actorType: 'SYSTEM', ...statusChangeTimestamps(),
        changes: changedFields(card, patch), causeReference: `meeting:${meeting.id}` });
    }
    const result = JSON.parse(JSON.stringify({ meetingId: meeting.id, conflicts, opportunityQualified: qualified })) as Record<string, unknown>;
    await tx.update(crmMeetings).set({ creationResult: result }).where(eq(crmMeetings.id, meeting.id));
    return result;
  }
```

O corpo é o mesmo do método original. Só mudam o invólucro e a assinatura. Não reordene locks nem validações.

3c. Substituir o método `mutate` (linhas 194-204) por:

```ts
  private mutate(ctx: MeetingContext, id: string, version: number, nextResponsible: string | undefined, apply: (tx: CrmTx, a: Access, old: Meeting) => Promise<Meeting>) {
    return this.database.db.transaction((tx) => this.mutateInTx(tx, ctx, id, version, nextResponsible, apply));
  }
  private async mutateInTx(tx: CrmTx, ctx: MeetingContext, id: string, version: number, nextResponsible: string | undefined, apply: (tx: CrmTx, a: Access, old: Meeting) => Promise<Meeting>): Promise<PublicMeeting> {
    const a = await this.access(ctx, tx), initial = await this.policy.meeting(a, id, tx);
    await this.lockAgenda(tx, a, [initial.assignedUserId, nextResponsible ?? initial.assignedUserId]);
    await tx.select({ id: crmContacts.id }).from(crmContacts).where(and(eq(crmContacts.companyId, a.companyId), eq(crmContacts.id, initial.contactId))).for('update');
    if (initial.opportunityId) await tx.select({ id: crmOpportunities.id }).from(crmOpportunities).where(and(eq(crmOpportunities.companyId, a.companyId), eq(crmOpportunities.id, initial.opportunityId))).for('update');
    const old = await this.policy.meeting(a, id, tx, true); expectVersion(old.version, version);
    // Se uma transferência venceu a corrida, a versão impede escrever usando os locks da leitura antiga.
    return publicMeeting(await apply(tx, a, old));
  }
```

`update` e `reopen` continuam chamando `this.mutate(...)` sem mudança.

3d. Substituir `reschedule` e `status` (linhas 226-255) por:

```ts
  reschedule(ctx: MeetingContext, id: string, input: RescheduleMeeting) {
    return this.database.db.transaction(async (tx) => (await this.rescheduleInTx(tx, ctx, id, input)).meeting);
  }
  /** Fronteira de composição: o chamador é dono da transação. Devolve também os conflitos aceitos. */
  async rescheduleInTx(tx: CrmTx, ctx: MeetingContext, id: string, input: RescheduleMeeting): Promise<{ meeting: PublicMeeting; conflicts: MeetingConflict[] }> {
    let conflicts: MeetingConflict[] = [];
    const meeting = await this.mutateInTx(tx, ctx, id, input.expectedVersion, undefined, async (tx, a, old) => {
      if (old.status !== 'SCHEDULED') throw new BadRequestException('Somente reuniões agendadas podem ser reagendadas');
      const patch = { startsAt: input.startsAt, endsAt: input.endsAt, timezone: input.timezone ?? old.timezone }, changes = changedFields(old, patch);
      if (!Object.keys(changes).length) return old;
      await this.links(a, old.contactId, old.opportunityId, tx, true);
      conflicts = await this.availability(tx, a, old.assignedUserId, input.startsAt, input.endsAt, id, input.allowConflict);
      const [meeting] = await tx.update(crmMeetings).set({ ...patch, version: old.version + 1, scheduleRevision: old.scheduleRevision + 1, updatedAt: new Date() }).where(eq(crmMeetings.id, id)).returning();
      await this.reminders.refresh(tx, meeting);
      await this.record(tx, a, meeting, 'RESCHEDULED', 'MEETING_RESCHEDULED', { ...changes, confirmedConflicts: conflicts });
      return meeting;
    });
    return { meeting, conflicts };
  }
  status(ctx: MeetingContext, id: string, input: MeetingStatusInput) {
    return this.database.db.transaction((tx) => this.statusInTx(tx, ctx, id, input));
  }
  /** Fronteira de composição: o chamador é dono da transação. */
  async statusInTx(tx: CrmTx, ctx: MeetingContext, id: string, input: MeetingStatusInput) {
    if (input.status === 'SCHEDULED') throw new BadRequestException('Utilize a ação de reabertura para voltar a Agendada');
    return this.mutateInTx(tx, ctx, id, input.expectedVersion, undefined, async (tx, a, old) => {
      const now = new Date();
      const patch = { status: input.status,
        completedAt: input.status === 'COMPLETED' ? (old.completedAt ?? now) : null,
        canceledAt: input.status === 'CANCELED' ? (old.canceledAt ?? now) : null,
        outcomeNotes: input.status === 'COMPLETED' ? (input.outcomeNotes === undefined ? old.outcomeNotes : input.outcomeNotes) : null,
        nextSteps: input.status === 'COMPLETED' ? (input.nextSteps === undefined ? old.nextSteps : input.nextSteps) : null,
        cancellationReason: input.status === 'CANCELED' ? (input.cancellationReason === undefined ? old.cancellationReason : input.cancellationReason) : null };
      const changes = changedFields(old, patch); if (!Object.keys(changes).length) return old;
      const [meeting] = await tx.update(crmMeetings).set({ ...patch, version: old.version + 1, updatedAt: now }).where(eq(crmMeetings.id, id)).returning();
      await this.reminders.cancel(tx, meeting);
      await this.record(tx, a, meeting, 'STATUS_CHANGED', 'MEETING_STATUS_CHANGED', changes);
      return meeting;
    });
  }
```

- [ ] **Step 4: Rodar INV-1 e caracterização**

Run: `npx vitest run tests/crm-meetings-intx.test.ts`
Expected: PASS (10 testes: 6 de caracterização + 4 de INV-1).

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** caracterização e INV-1 verdes. O contrato HTTP de `create`, `reschedule` e `status` não muda (mesmo retorno).

### Task 3: Regressão do CRM e typecheck após a extração

**Files:**
- Nenhum arquivo novo. Só verificação.

- [ ] **Step 1: Rodar os testes que usam `MeetingsService`**

Run: `npx vitest run tests/crm-status-automation.test.ts tests/crm-meetings-intx.test.ts`
Expected: PASS em todos.

- [ ] **Step 2: Typecheck**

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros. Se o TypeScript reclamar do tipo de `tx` em `rolledBack`, mantenha o `as unknown as CrmTx` do teste. Nunca use `any` no código de produção.

- [ ] **Step 3: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** testes do CRM verdes e typecheck limpo. Fim da Etapa 2: acionar o Revisor.

---

## Etapa 3 — Ator NERO na captação e no histórico

### Task 4: `HistoryActor` NERO e captação com origem NERO

**Files:**
- Modify: `backend/src/crm/crm-history.service.ts:10-12`
- Modify: `backend/src/crm/lead-capture.service.ts:110-111`
- Test: `backend/tests/crm-meetings-intx.test.ts` (acrescentar)

- [ ] **Step 1: Escrever o teste** (fim de `backend/tests/crm-meetings-intx.test.ts`)

```ts
describe('captação com origem NERO (D14)', () => {
  it('grava entrada NERO e histórico com ator NERO, usuário e causa', async () => {
    const eventId = randomUUID();
    const result = await db.transaction((tx) => leads.captureInTx(ctx(), createLeadSchema.parse({ lead: { name: 'Ana Paula', phone: '11988880000' } }), eventId, tx as unknown as CrmTx,
      undefined, { kind: 'NERO', namespace: 'nero:action', eventId }));
    const [entry] = await db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.id, result.entryId));
    expect(entry).toMatchObject({ captureKind: 'NERO', sourceNamespace: 'nero:action', sourceEventId: eventId, actorUserId: seed.ownerId });
    const history = await db.select().from(s.crmActivities).where(eq(s.crmActivities.contactId, result.leadId));
    expect(history.length).toBeGreaterThanOrEqual(3);
    for (const row of history) expect(row).toMatchObject({ actorType: 'NERO', actorUserId: seed.ownerId, causeReference: `nero:${eventId}` });
  });

  it('sem origem continua com ator USER', async () => {
    const lead = await newLead('Bruno Dias');
    const history = await db.select().from(s.crmActivities).where(eq(s.crmActivities.contactId, lead.leadId));
    for (const row of history) expect(row.actorType).toBe('USER');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/crm-meetings-intx.test.ts -t "origem NERO"`
Expected: FAIL. `actorType` vem `USER` (hoje está fixo em `lead-capture.service.ts:111`).

- [ ] **Step 3: Implementar**

Em `backend/src/crm/crm-history.service.ts`, substituir o tipo (linhas 10-12):

```ts
export type HistoryActor =
  | { type: 'USER'; userId: string; causeReference?: string }
  /** Gravação feita pelo Nero a pedido do usuário (o banco exige o usuário para NERO). */
  | { type: 'NERO'; userId: string; causeReference: string }
  | { type: 'INTEGRATION'; userId: null; causeReference: string };
```

Em `backend/src/crm/lead-capture.service.ts`, na chamada `persistInTx` (linha 111), trocar
`companyId: ctx.companyId, actor: { type: 'USER', userId: ctx.userId }, destination, contact,`
por:

```ts
      companyId: ctx.companyId,
      actor: source?.kind === 'NERO' ? { type: 'NERO', userId: ctx.userId, causeReference: `nero:${source.eventId}` } : { type: 'USER', userId: ctx.userId },
      destination, contact,
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/crm-meetings-intx.test.ts`
Expected: PASS (12 testes).

- [ ] **Step 5: Typecheck e regressão da captação**

Run (na raiz): `npm run backend:typecheck`
Run (em `backend/`): `npx vitest run tests/lead-capture-characterization.test.ts tests/lead-capture-form.test.ts tests/form-submission.test.ts`
Expected: sem erros e PASS.

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** a origem NERO grava ator NERO com causa `nero:<eventId>`; as outras origens não mudam. Fim da Etapa 3.

---

## Etapa 4 — Horário local

### Task 5: `local-time.ts` (conversão e formatação)

**Files:**
- Create: `backend/src/assistant/tools/local-time.ts`
- Test: `backend/tests/nero-local-time.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
// backend/tests/nero-local-time.test.ts
// Conversão local ↔ instante e formatação de horários do Nero (Spec Nero CRM, seção 9).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { createTestDatabase } from './helpers/crm-test-env.js';
import type { DbExecutor } from '../src/assistant/db-types.js';
import { localDate } from '../src/assistant/execution-context.js';
import { addMinutes, agendaDays, formatEnd, formatStart, formatWindow, localInstant, localTime, weekdayLong } from '../src/assistant/tools/local-time.js';

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let db: DbExecutor;
beforeAll(async () => { database = await createTestDatabase('nero_time'); db = database.db as unknown as DbExecutor; }, 60_000);
afterAll(async () => { await database?.drop(); });

const SP = 'America/Sao_Paulo';

describe('localInstant', () => {
  it('converte data e hora locais no fuso da empresa', async () => {
    expect((await localInstant(db, '2030-01-15', '10:00', SP)).toISOString()).toBe('2030-01-15T13:00:00.000Z');
  });
  it('respeita horário de verão (America/New_York, 10/03/2030)', async () => {
    expect((await localInstant(db, '2030-03-09', '10:00', 'America/New_York')).toISOString()).toBe('2030-03-09T15:00:00.000Z');
    expect((await localInstant(db, '2030-03-10', '10:00', 'America/New_York')).toISOString()).toBe('2030-03-10T14:00:00.000Z');
  });
});

describe('formatação', () => {
  it('janela no mesmo dia', () => {
    const start = new Date('2030-01-15T13:00:00Z');
    expect(formatWindow(start, addMinutes(start, 60), SP)).toBe('ter., 15/01/2030, 10:00–11:00');
    expect(formatStart(start, SP)).toBe('ter., 15/01/2030 10:00');
    expect(formatEnd(start, addMinutes(start, 60), SP)).toBe('11:00');
  });
  it('janela que cruza a meia-noite', () => {
    const start = new Date('2030-01-16T02:30:00Z');
    expect(formatWindow(start, addMinutes(start, 90), SP)).toBe('ter., 15/01/2030, 23:30 – qua., 16/01/2030, 01:00');
    expect(formatEnd(start, addMinutes(start, 90), SP)).toBe('qua., 16/01/2030 01:00');
  });
  it('dia da semana por extenso', () => {
    expect(weekdayLong('2030-01-15')).toBe('terça-feira');
    expect(weekdayLong('2030-01-20')).toBe('domingo');
  });
  it('"hoje" é calculado no fuso da empresa', () => {
    expect(localDate(SP, new Date('2030-01-16T02:30:00Z'))).toBe('2030-01-15');
  });
});

describe('agendaDays', () => {
  it('períodos a partir de uma terça-feira', () => {
    expect(agendaDays('HOJE', null, '2030-01-15')).toEqual({ first: '2030-01-15', afterLast: '2030-01-16', label: '15/01/2030' });
    expect(agendaDays('AMANHA', null, '2030-01-15')).toEqual({ first: '2030-01-16', afterLast: '2030-01-17', label: '16/01/2030' });
    expect(agendaDays('ESTA_SEMANA', null, '2030-01-15')).toEqual({ first: '2030-01-14', afterLast: '2030-01-21', label: '14/01/2030 a 20/01/2030' });
    expect(agendaDays('PROXIMOS_7_DIAS', null, '2030-01-15')).toEqual({ first: '2030-01-15', afterLast: '2030-01-22', label: '15/01/2030 a 21/01/2030' });
    expect(agendaDays('DATA', '2030-02-01', '2030-01-15')).toEqual({ first: '2030-02-01', afterLast: '2030-02-02', label: '01/02/2030' });
  });
  it('semana começa na segunda, inclusive quando hoje é domingo', () => {
    expect(agendaDays('ESTA_SEMANA', null, '2030-01-20').first).toBe('2030-01-14');
  });
  it('DATA sem data é recusado', () => {
    expect(() => agendaDays('DATA', null, '2030-01-15')).toThrow(BadRequestException);
  });
});

describe('localTime', () => {
  it('aceita HH:MM de 00:00 a 23:59', () => {
    expect(localTime.safeParse('00:00').success).toBe(true);
    expect(localTime.safeParse('23:59').success).toBe(true);
    for (const bad of ['24:00', '9:00', '10:60', '10h']) expect(localTime.safeParse(bad).success).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-local-time.test.ts`
Expected: FAIL ("Cannot find module '../src/assistant/tools/local-time.js'").

- [ ] **Step 3: Implementar**

```ts
// backend/src/assistant/tools/local-time.ts
import { BadRequestException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { DbExecutor } from '../db-types.js';
import { brDate } from '../nero-format.js';

/** Horário local HH:MM (00:00 a 23:59). */
export const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use HH:MM');

const WEEKDAY_SHORT = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const WEEKDAY_LONG = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const weekdayIndex = (isoDate: string) => new Date(`${isoDate}T12:00:00Z`).getUTCDay();

/** Soma dias a uma data de calendário (AAAA-MM-DD), sem fuso. */
export function addDays(isoDate: string, days: number) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
export const addMinutes = (instant: Date, minutes: number) => new Date(instant.getTime() + minutes * 60_000);
export const weekdayLong = (isoDate: string) => WEEKDAY_LONG[weekdayIndex(isoDate)];
const formatDay = (isoDate: string) => `${WEEKDAY_SHORT[weekdayIndex(isoDate)]}, ${brDate(isoDate)}`;

/**
 * Instante de uma data e hora locais no fuso da empresa. É a única conversão local → UTC do Nero:
 * o PostgreSQL resolve o fuso IANA e o horário de verão.
 */
export async function localInstant(db: DbExecutor, date: string, time: string, timezone: string): Promise<Date> {
  const rows = await db.execute<{ instant: Date | string }>(sql`select ((${date}::date + ${time}::time) at time zone ${timezone}) as instant`);
  const value = rows[0]?.instant;
  if (!value) throw new BadRequestException('Data ou horário inválido');
  return new Date(value);
}

/** Data (AAAA-MM-DD) e hora (HH:MM) de um instante no fuso informado. */
export function localParts(instant: Date, timezone: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(instant).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** "ter., 15/01/2030, 10:00–11:00"; se terminar noutro dia, mostra as duas datas. */
export function formatWindow(start: Date, end: Date, timezone: string) {
  const a = localParts(start, timezone), b = localParts(end, timezone);
  return a.date === b.date ? `${formatDay(a.date)}, ${a.time}–${b.time}` : `${formatDay(a.date)}, ${a.time} – ${formatDay(b.date)}, ${b.time}`;
}
/** "ter., 15/01/2030 10:00". */
export function formatStart(instant: Date, timezone: string) {
  const p = localParts(instant, timezone);
  return `${formatDay(p.date)} ${p.time}`;
}
/** "11:00" no mesmo dia do início; senão "qua., 16/01/2030 01:00". */
export function formatEnd(start: Date, end: Date, timezone: string) {
  const a = localParts(start, timezone), b = localParts(end, timezone);
  return a.date === b.date ? b.time : `${formatDay(b.date)} ${b.time}`;
}

export const AGENDA_PERIODS = ['HOJE', 'AMANHA', 'ESTA_SEMANA', 'PROXIMOS_7_DIAS', 'DATA'] as const;
export type AgendaPeriod = typeof AGENDA_PERIODS[number];

/** Dias de calendário de um período da agenda: do primeiro dia até o dia seguinte ao último (exclusivo). */
export function agendaDays(periodo: AgendaPeriod, data: string | null, today: string): { first: string; afterLast: string; label: string } {
  const range = (first: string, days: number) => {
    const last = addDays(first, days - 1);
    return { first, afterLast: addDays(first, days), label: days === 1 ? brDate(first) : `${brDate(first)} a ${brDate(last)}` };
  };
  switch (periodo) {
    case 'HOJE': return range(today, 1);
    case 'AMANHA': return range(addDays(today, 1), 1);
    case 'ESTA_SEMANA': return range(addDays(today, -((weekdayIndex(today) + 6) % 7)), 7);
    case 'PROXIMOS_7_DIAS': return range(today, 7);
    case 'DATA':
      if (!data) throw new BadRequestException('Informe a data da agenda no formato AAAA-MM-DD');
      return range(data, 1);
  }
}
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/nero-local-time.test.ts`
Expected: PASS. Se `db.execute` com união de tipos (`DbExecutor`) não compilar no typecheck, troque o tipo do parâmetro por `Pick<Tx, 'execute'>` de `../db-types.js`. `Db` e `Tx` têm o mesmo `execute`.

- [ ] **Step 5: Typecheck**

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros.

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** conversão correta (inclusive horário de verão e virada de dia), formatação estável, períodos da agenda corretos. Fim da Etapa 4.

---

## Etapa 5 — Fiação e leituras

### Task 6: Serviços de CRM no registro, no módulo e nas fixtures

**Files:**
- Modify: `backend/src/assistant/tools/index.ts:1-29` (imports e `ReadServices`)
- Modify: `backend/src/assistant/assistant.module.ts:31-40` (imports do módulo e fábrica do `ToolRegistry`)
- Modify: `backend/tests/nero-sales-fixture.ts:9-38,119-128` (passar os serviços novos)
- Create: `backend/tests/nero-crm-fixture.ts`
- Create: `backend/tests/nero-crm-tools.test.ts`

- [ ] **Step 1: Escrever a fixture do Nero CRM**

```ts
// backend/tests/nero-crm-fixture.ts
// Ambiente de teste do Nero CRM: banco isolado, módulos reais, contexto de execução, registro e ações.
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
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
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { LeadsService } from '../src/crm/leads.service.js';
import { MeetingReminderService } from '../src/crm/meeting-reminder.service.js';
import { MeetingsService } from '../src/crm/meetings.service.js';
import { OpportunitiesService } from '../src/crm/opportunities.service.js';
import { createLeadSchema } from '../src/crm/crm.schemas.js';
import { createMeetingSchema } from '../src/crm/meeting.schemas.js';
import { CustomersModule } from '../src/customers/customers.module.js';
import { CustomersService } from '../src/customers/customers.service.js';
import { ServicesModule } from '../src/services/services.module.js';
import { ServicesService } from '../src/services/services.service.js';
import { ReportsModule } from '../src/reports/reports.module.js';
import { ReportsPdfService } from '../src/reports/reports-pdf.service.js';
import { ReportsReadService } from '../src/reports/reports-read.service.js';
import { DatabaseService } from '../src/database/database.module.js';
import { FilesService } from '../src/files/files.service.js';
import { ActionService, type ProposedOperation } from '../src/assistant/actions/action.service.js';
import { NeroDocumentDelivery } from '../src/assistant/documents/document-delivery.js';
import { WahaPdfStagingService } from '../src/assistant/documents/waha-pdf-staging.service.js';
import { ReceivedMediaService } from '../src/assistant/media/received-media.service.js';
import { createToolRegistry } from '../src/assistant/tools/index.js';
import { loadExecutionContext, type ExecutionContext } from '../src/assistant/execution-context.js';
import { MetaCloudClient } from '../src/whatsapp/meta-cloud.client.js';
import { WhatsAppMediaService } from '../src/whatsapp/whatsapp-media.service.js';

class OfflineMeta extends MetaCloudClient {
  override async uploadMedia(): Promise<{ mediaId: string }> { throw new Error('Upload indisponível no teste do Nero CRM'); }
}
class OfflineMedia extends WhatsAppMediaService {
  constructor() { super(undefined as never, undefined as never, undefined as never, undefined as never); }
  override async download(): Promise<never> { throw new Error('Download indisponível no teste do Nero CRM'); }
}

@Module({ imports: [SalesModule, FinanceModule, CrmModule, CustomersModule, ServicesModule, ReportsModule] })
class NeroCrmFeature {}

export type CrmFixture = Awaited<ReturnType<typeof setupNeroCrm>>;

export async function setupNeroCrm(prefix: string) {
  const database = await createTestDatabase(prefix);
  const db: TestDb = database.db;
  await database.migrate();
  const app = await createContext(db, NeroCrmFeature);
  const seed = await seedCompany(db);
  const [service] = await db.insert(s.services).values({ companyId: seed.companyId, name: 'Consultoria', suggestedUnitPrice: '1000.00' }).returning();
  const [connection] = await db.insert(s.whatsappConnections).values({ metaAppId: 'app', messagingAccountId: 'waba', phoneNumberId: `pn-${randomUUID()}`, displayPhoneNumber: '+5500000000000' }).returning();
  const leadCapture = app.get(LeadCaptureService), meetings = app.get(MeetingsService);

  const member = (permissions: PermissionKey[]) => seedMember(db, seed, 'COLLABORATOR', permissions);
  /** Outra empresa da mesma conta, com o titular como membro. */
  async function secondCompany(tradeName = 'Segunda empresa') {
    const [company] = await db.insert(s.companies).values({ accountId: seed.accountId, tradeName }).returning();
    await db.insert(s.companyUsers).values({ companyId: company.id, userId: seed.ownerId, role: 'OWNER' });
    return company.id;
  }
  /** Lead real pelo domínio de captação (cria contato, entrada e negociação). */
  async function lead(name: string, options: { phone?: string; email?: string; companyId?: string; serviceId?: string } = {}) {
    return leadCapture.create({ userId: seed.ownerId, companyId: options.companyId ?? seed.companyId },
      createLeadSchema.parse({ lead: { name, phone: options.phone, email: options.email }, interest: { primaryServiceId: options.serviceId ?? null } }), randomUUID());
  }
  /** Reunião real pelo domínio (aceita conflito; sem lembretes). Horários com offset, ex.: 2030-01-15T10:00:00-03:00. */
  async function meeting(contactId: string, startsAt: string, endsAt: string, options: { opportunityId?: string | null; assignedUserId?: string; companyId?: string } = {}) {
    const created = await meetings.create({ userId: seed.ownerId, companyId: options.companyId ?? seed.companyId }, createMeetingSchema.parse({
      contactId, opportunityId: options.opportunityId ?? null, assignedUserId: options.assignedUserId, startsAt, endsAt, reminderMinutes: [], allowConflict: true,
    }), randomUUID());
    return String(created.meetingId);
  }
  /** Contexto de execução do Nero com vínculo, evento, execução e conversa reais (FKs de assistant_actions). */
  async function neroContext(options: { userId?: string; companyId?: string; companyCount?: number; today?: string } = {}): Promise<ExecutionContext> {
    const userId = options.userId ?? seed.ownerId, companyId = options.companyId ?? seed.companyId;
    const [link] = await db.insert(s.whatsappLinks).values({ connectionId: connection.id, userId, senderId: randomUUID() }).returning();
    const [event] = await db.insert(s.whatsappInboxEvents).values({ connectionId: connection.id, providerMessageId: randomUUID(), senderId: link.senderId, eventType: 'MESSAGE', messageType: 'text', messageText: 'teste', payload: {} }).returning();
    const [run] = await db.insert(s.assistantRuns).values({ inboxEventId: event.id, linkId: link.id, companyId, userId, model: 'test' }).returning();
    const [conversation] = await db.insert(s.neroConversations).values({ linkId: link.id, userId }).returning();
    const ctx = await loadExecutionContext(db, { channel: 'WHATSAPP', userId, companyId, companyLinkId: randomUUID(), companyName: 'Empresa de teste',
      companyCount: options.companyCount ?? 1, linkId: link.id, conversationId: conversation.id, runId: run.id });
    if (!ctx) throw new Error('Contexto do Nero indisponível');
    return options.today ? { ...ctx, today: options.today } : ctx;
  }
  function nero() {
    const databaseService = app.get(DatabaseService);
    const registry = createToolRegistry(databaseService, {
      customers: app.get(CustomersService), services: app.get(ServicesService), sales: app.get(SalesService), payments: app.get(SalesPaymentsService),
      finance: app.get(FinanceReadService), reports: app.get(ReportsReadService), financeDates: app.get(FinanceDatesService),
      pdfs: app.get(ReportsPdfService), delivery: new NeroDocumentDelivery(databaseService, new OfflineMeta(), new WahaPdfStagingService(databaseService)),
      media: new ReceivedMediaService(databaseService, new OfflineMedia(), app.get(FilesService)),
      leads: app.get(LeadsService), opportunities: app.get(OpportunitiesService), meetings, leadCapture, reminders: app.get(MeetingReminderService),
    });
    const actions = new ActionService(databaseService, registry);
    /** Ferramenta de leitura disponível no contexto (falha se o catálogo não a oferecer). */
    const read = (ctx: ExecutionContext, name: string) => {
      const tool = registry.readTools(ctx).find((item) => item.name === name);
      if (!tool) throw new Error(`Ferramenta ${name} indisponível neste contexto`);
      return (args: unknown) => tool.run(ctx, args);
    };
    const propose = (ctx: ExecutionContext, operations: ProposedOperation[]) => actions.propose(ctx, operations);
    return { registry, actions, read, propose };
  }
  return { db, app, seed, service, member, secondCompany, lead, meeting, neroContext, nero,
    async close() { try { await app.close(); } finally { await database.drop(); } } };
}
```

- [ ] **Step 2: Escrever o teste de fumaça**

```ts
// backend/tests/nero-crm-tools.test.ts
// Ferramentas do Nero CRM: leituras, criar_lead, reuniões, prompt e catálogo (Spec Nero CRM, seções 5, 11, 12 e 14).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { setupNeroCrm, type CrmFixture } from './nero-crm-fixture.js';

let f: CrmFixture;
let nero: ReturnType<CrmFixture['nero']>;
beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'nero-crm-tools-isolated-secret-with-32-chars');
  f = await setupNeroCrm('nero_crm_tools');
  nero = f.nero();
}, 60_000);
afterAll(async () => { await f?.close(); vi.unstubAllEnvs(); });
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe('fiação', () => {
  it('o registro monta com os serviços de CRM e mantém as ferramentas atuais', async () => {
    const names = nero.registry.readTools(await f.neroContext()).map((tool) => tool.name);
    expect(names).toContain('buscar_clientes');
  });
});
```

`and`, `eq`, `s` e `UUID` ficam importados desde já: as Tasks 7 a 13 acrescentam testes que os usam neste arquivo.

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run tests/nero-crm-tools.test.ts`
Expected: FAIL. O typecheck do Vitest não barra, mas o teste falha ao montar se `createToolRegistry` recusar as chaves novas. Se passar já aqui (o JS aceita chaves extras), confirme a falha com `npm run backend:typecheck`: erro "Object literal may only specify known properties" em `nero-crm-fixture.ts`.

- [ ] **Step 4: Implementar a fiação**

Em `backend/src/assistant/tools/index.ts`, acrescentar os imports e ampliar `ReadServices` (linha 29):

```ts
import type { LeadCaptureService } from '../../crm/lead-capture.service.js';
import type { LeadsService } from '../../crm/leads.service.js';
import type { MeetingReminderService } from '../../crm/meeting-reminder.service.js';
import type { MeetingsService } from '../../crm/meetings.service.js';
import type { OpportunitiesService } from '../../crm/opportunities.service.js';
```

```ts
export type ReadServices = {
  customers: CustomersService; services: ServicesService; sales: SalesService; payments: SalesPaymentsService; finance: FinanceReadService;
  reports: ReportsReadService; financeDates: FinanceDatesService; pdfs: ReportsPdfService; delivery: NeroDocumentDelivery; media: ReceivedMediaService;
  leads: LeadsService; opportunities: OpportunitiesService; meetings: MeetingsService; leadCapture: LeadCaptureService; reminders: MeetingReminderService;
};
```

Em `backend/src/assistant/assistant.module.ts`, acrescentar os imports:

```ts
import { CrmModule } from '../crm/crm.module.js';
import { LeadCaptureService } from '../crm/lead-capture.service.js';
import { LeadsService } from '../crm/leads.service.js';
import { MeetingReminderService } from '../crm/meeting-reminder.service.js';
import { MeetingsService } from '../crm/meetings.service.js';
import { OpportunitiesService } from '../crm/opportunities.service.js';
```

e substituir `imports` e o provider do `ToolRegistry` (linhas 31-40) por:

```ts
  imports: [WhatsAppModule, CustomersModule, ServicesModule, SalesModule, FinanceModule, ReportsModule, FilesModule, CrmModule],
  providers: [
    {
      provide: ToolRegistry,
      useFactory: (database: DatabaseService, customers: CustomersService, services: ServicesService, sales: SalesService, payments: SalesPaymentsService, finance: FinanceReadService, reports: ReportsReadService, financeDates: FinanceDatesService, pdfs: ReportsPdfService, delivery: NeroDocumentDelivery, media: ReceivedMediaService,
        leads: LeadsService, opportunities: OpportunitiesService, meetings: MeetingsService, leadCapture: LeadCaptureService, reminders: MeetingReminderService) =>
        createToolRegistry(database, { customers, services, sales, payments, finance, reports, financeDates, pdfs, delivery, media, leads, opportunities, meetings, leadCapture, reminders }),
      inject: [DatabaseService, CustomersService, ServicesService, SalesService, SalesPaymentsService, FinanceReadService, ReportsReadService, FinanceDatesService, ReportsPdfService, NeroDocumentDelivery, ReceivedMediaService,
        LeadsService, OpportunitiesService, MeetingsService, LeadCaptureService, MeetingReminderService],
    },
```

O resto do array `providers` continua igual. `CrmModule` exporta os cinco serviços (`backend/src/crm/crm.module.ts:29`) e não importa o `AssistantModule`, então não há ciclo.

Em `backend/tests/nero-sales-fixture.ts`, acrescentar os imports

```ts
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { LeadsService } from '../src/crm/leads.service.js';
import { MeetingReminderService } from '../src/crm/meeting-reminder.service.js';
import { MeetingsService } from '../src/crm/meetings.service.js';
import { OpportunitiesService } from '../src/crm/opportunities.service.js';
```

e, em `nero()`, na chamada `createToolRegistry` (linha 121), acrescentar depois de `media: ...,`:

```ts
      leads: app.get(LeadsService), opportunities: app.get(OpportunitiesService), meetings: app.get(MeetingsService),
      leadCapture: app.get(LeadCaptureService), reminders: app.get(MeetingReminderService),
```

- [ ] **Step 5: Rodar**

Run (na raiz): `npm run backend:typecheck`. Expected: sem erros.
Run (em `backend/`): `npx vitest run tests/nero-crm-tools.test.ts tests/nero-sales-conversation.test.ts`. Expected: PASS.

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** o registro recebe os serviços de CRM no app real e nas duas fixtures; os testes de vendas do Nero continuam verdes.

### Task 7: Leitura `buscar_leads`

**Files:**
- Create: `backend/src/assistant/tools/crm-read-tools.ts`
- Modify: `backend/src/assistant/tools/index.ts` (import e registro)
- Test: `backend/tests/nero-crm-tools.test.ts` (acrescentar)

- [ ] **Step 1: Escrever o teste** (acrescentar a `backend/tests/nero-crm-tools.test.ts`)

```ts
describe('buscar_leads', () => {
  it('busca por nome e por telefone, com negociações, só na empresa da conversa', async () => {
    const maria = await f.lead('Maria Souza', { phone: '11999990000', serviceId: f.service.id });
    await f.lead('Mariana Lima', { email: 'mariana@example.test' });
    const other = await f.secondCompany('Outra empresa');
    await f.lead('Maria de Outra Empresa', { companyId: other });
    const ctx = await f.neroContext();
    const byName = await nero.read(ctx, 'buscar_leads')({ busca: 'Maria' });
    expect((byName.output.leads as { nome: string }[]).map((item) => item.nome).sort()).toEqual(['Maria Souza', 'Mariana Lima']);
    const byPhone = await nero.read(ctx, 'buscar_leads')({ busca: '11999990000' });
    expect(byPhone.output).toEqual({ total: 1, leads: [{ id: maria.leadId, nome: 'Maria Souza', organizacao: null, telefone: '11999990000', email: null,
      negociacoes: [{ id: maria.opportunityId, titulo: 'Consultoria', situacao: 'nova' }] }] });
    expect(byPhone.memory).toBe('Busca de leads por "11999990000": 1 encontrado.');
  });
});
```

Os outros testes deste arquivo não usam nomes que contenham "Mari", para não interferir na contagem acima.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-crm-tools.test.ts -t "buscar_leads"`
Expected: FAIL ("Ferramenta buscar_leads indisponível neste contexto").

- [ ] **Step 3: Implementar**

```ts
// backend/src/assistant/tools/crm-read-tools.ts
import { z } from 'zod';
import type { LeadsService } from '../../crm/leads.service.js';
import type { OpportunitiesService } from '../../crm/opportunities.service.js';
import { listSchema } from '../../crm/crm.schemas.js';
import { parseToolArgs } from './read-support.js';
import type { ReadTool } from './types.js';

/** Situação comercial da negociação, como aparece no CRM. */
export const OPPORTUNITY_STATUS_LABEL: Record<string, string> = {
  NEW: 'nova', CONTACTING: 'em contato', QUALIFIED: 'qualificada', DISQUALIFIED: 'desqualificada', LOST: 'perdida', WON: 'ganha',
};
const found = (count: number) => `${count} ${count === 1 ? 'encontrado' : 'encontrados'}`;

const leadSearchArgs = z.object({ busca: z.string().trim().min(1).max(200) }).strict();

export function createLeadSearchTool(leads: LeadsService, opportunities: OpportunitiesService): ReadTool {
  return {
    kind: 'READ', name: 'buscar_leads', permission: 'crm.access',
    description: 'Busca leads do CRM da empresa atual por nome, organização, telefone, e-mail ou CPF/CNPJ, com até 5 negociações de cada. Use antes de cadastrar lead ou marcar reunião. Se houver mais de um parecido, pergunte qual, mostrando nome e telefone ou e-mail.',
    parameters: {
      type: 'object',
      properties: { busca: { type: 'string', description: 'Nome, organização, telefone, e-mail ou CPF/CNPJ citado pelo usuário.' } },
      required: ['busca'], additionalProperties: false,
    },
    async run(ctx, raw) {
      const args = parseToolArgs(leadSearchArgs, raw);
      const crm = { companyId: ctx.companyId, userId: ctx.userId };
      const result = await leads.list(crm, listSchema.parse({ search: args.busca, limit: 10 }));
      const rows = await Promise.all(result.items.map(async (lead) => {
        const deals = await opportunities.list(crm, listSchema.parse({ contactId: lead.id, limit: 5 }));
        return {
          id: lead.id, nome: lead.name, organizacao: lead.organizationName, telefone: lead.phone, email: lead.email,
          negociacoes: deals.items.map((deal) => ({ id: deal.id, titulo: deal.title, situacao: OPPORTUNITY_STATUS_LABEL[deal.commercialStatus] ?? deal.commercialStatus })),
        };
      }));
      return {
        output: { total: result.total, leads: rows },
        memory: `Busca de leads por "${args.busca}": ${found(result.total)}.`,
      };
    },
  };
}
```

Em `backend/src/assistant/tools/index.ts`, acrescentar o import

```ts
import { createLeadSearchTool } from './crm-read-tools.js';
```

e o registro logo depois de `.registerRead(createServiceSearchTool(readers.services))`:

```ts
    .registerRead(createLeadSearchTool(readers.leads, readers.opportunities))
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/nero-crm-tools.test.ts`
Expected: PASS. Se a ordem dos campos de `output` divergir, ajuste o objeto do teste à ordem da implementação (`total`, `leads`); `toEqual` não depende da ordem das chaves.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** `buscar_leads` acha por nome e por telefone, traz as negociações com situação em português e não vê leads de outra empresa.

### Task 8: Leituras `consultar_agenda` e `listar_responsaveis`

**Files:**
- Modify: `backend/src/assistant/tools/crm-read-tools.ts` (duas fábricas novas)
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-crm-tools.test.ts` (acrescentar)

Os testes de agenda usam a semana de 09/06/2031 a 15/06/2031 (`today` = `'2031-06-10'`, terça-feira). As Tasks 10 a 15 usam datas de 2041 (ver Errata), então as reuniões delas não entram nestas contagens. Mantenha essa separação ao acrescentar testes.

- [ ] **Step 1: Escrever os testes**

```ts
describe('consultar_agenda e listar_responsaveis', () => {
  const TODAY = '2031-06-10'; // terça-feira
  let ids: { a: string; b: string; c: string; e: string };
  let memberId: string;
  beforeAll(async () => {
    memberId = await f.member(['agenda.access', 'agenda.manage']);
    const carlos = await f.lead('Carlos Alves', { phone: '11988880000', serviceId: f.service.id });
    const a = await f.meeting(carlos.leadId, '2031-06-10T10:00:00-03:00', '2031-06-10T11:00:00-03:00', { opportunityId: carlos.opportunityId });
    const e = await f.meeting(carlos.leadId, '2031-06-11T09:00:00-03:00', '2031-06-11T09:30:00-03:00');
    const b = await f.meeting(carlos.leadId, '2031-06-12T14:00:00-03:00', '2031-06-12T15:00:00-03:00', { assignedUserId: memberId });
    const c = await f.meeting(carlos.leadId, '2031-06-16T09:00:00-03:00', '2031-06-16T10:00:00-03:00');
    await f.app.get(MeetingsService).status({ userId: f.seed.ownerId, companyId: f.seed.companyId }, e,
      meetingStatusSchema.parse({ expectedVersion: 1, status: 'CANCELED', cancellationReason: 'Cliente pediu' }));
    ids = { a, b, c, e };
  });
  const agenda = async (args: Record<string, unknown>, userId?: string) =>
    (await nero.read(await f.neroContext({ today: TODAY, userId }), 'consultar_agenda')({ data: null, escopo: 'TODAS', situacao: null, ...args })).output as
      { reunioes: Array<Record<string, unknown>>; total: number; periodo: string };

  it('HOJE devolve a reunião do dia com horário local, negociação e responsável', async () => {
    expect(await agenda({ periodo: 'HOJE' })).toEqual({ total: 1, periodo: '10/06/2031', reunioes: [{
      id: ids.a, lead: 'Carlos Alves', negociacao: 'Consultoria', responsavel: 'Titular',
      inicio: 'ter., 10/06/2031 10:00', fim: '11:00', situacao: 'agendada', link: null }] });
  });
  it('ESTA_SEMANA vai de segunda a domingo e inclui desmarcadas; PROXIMOS_7_DIAS começa hoje', async () => {
    const week = await agenda({ periodo: 'ESTA_SEMANA' });
    expect(week.periodo).toBe('09/06/2031 a 15/06/2031');
    expect(week.reunioes.map((item) => item.id)).toEqual([ids.a, ids.e, ids.b]);
    expect(week.reunioes[1].situacao).toBe('cancelada');
    expect((await agenda({ periodo: 'PROXIMOS_7_DIAS' })).reunioes.map((item) => item.id)).toEqual([ids.a, ids.e, ids.b, ids.c]);
  });
  it('MINHA filtra pelo usuário da conversa; DATA e situação filtram', async () => {
    expect((await agenda({ periodo: 'ESTA_SEMANA', escopo: 'MINHA' }, memberId)).reunioes.map((item) => item.id)).toEqual([ids.b]);
    expect((await agenda({ periodo: 'DATA', data: '2031-06-12' })).reunioes.map((item) => item.id)).toEqual([ids.b]);
    expect((await agenda({ periodo: 'ESTA_SEMANA', situacao: 'CANCELADA' })).reunioes.map((item) => item.id)).toEqual([ids.e]);
    expect((await agenda({ periodo: 'ESTA_SEMANA', situacao: 'REALIZADA' })).total).toBe(0);
  });
  it('DATA sem data é recusada com mensagem clara', async () => {
    await expect(agenda({ periodo: 'DATA' })).rejects.toThrow('Informe a data da agenda no formato AAAA-MM-DD');
  });
  it('listar_responsaveis devolve membros ativos e omite inativos', async () => {
    const inactive = await f.member(['agenda.access']);
    await f.db.update(s.companyUsers).set({ status: 'INACTIVE' })
      .where(and(eq(s.companyUsers.companyId, f.seed.companyId), eq(s.companyUsers.userId, inactive)));
    const { output } = await nero.read(await f.neroContext(), 'listar_responsaveis')({});
    const users = (output as { usuarios: { id: string; nome: string }[] }).usuarios;
    expect(users).toEqual(expect.arrayContaining([{ id: f.seed.ownerId, nome: 'Titular' }, { id: memberId, nome: 'Membro' }]));
    expect(users.map((user) => user.id)).not.toContain(inactive);
  });
});
```

Acrescentar ao topo do arquivo de teste:

```ts
import { MeetingsService } from '../src/crm/meetings.service.js';
import { meetingStatusSchema } from '../src/crm/meeting.schemas.js';
```

`company_users.status` aceita `'ACTIVE'` e `'INACTIVE'` (`company_users_status_chk`, `backend/database/src/schema.ts:470`). O filtro de ativos é o de `responsibleList` (`meetings.service.ts:188-191`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-crm-tools.test.ts -t "consultar_agenda"`
Expected: FAIL ("Ferramenta consultar_agenda indisponível neste contexto").

- [ ] **Step 3: Implementar** (acrescentar a `crm-read-tools.ts`)

```ts
import { crmOpportunities } from '@gestaonf/database/schema';
import { and, eq, inArray } from 'drizzle-orm';
import type { MeetingsService } from '../../crm/meetings.service.js';
import { meetingListSchema } from '../../crm/meeting.schemas.js';
import type { Db } from '../db-types.js';
import { AGENDA_PERIODS, agendaDays, formatEnd, formatStart, localInstant } from './local-time.js';

/** Situação da reunião em português, nos dois sentidos (argumento do Nero ↔ banco). */
const MEETING_STATUS = { AGENDADA: 'SCHEDULED', REALIZADA: 'COMPLETED', CANCELADA: 'CANCELED', NAO_COMPARECEU: 'NO_SHOW' } as const;
export const MEETING_STATUS_LABEL: Record<string, string> = { SCHEDULED: 'agendada', COMPLETED: 'realizada', CANCELED: 'cancelada', NO_SHOW: 'não compareceu' };

const agendaArgs = z.object({
  periodo: z.enum(AGENDA_PERIODS), data: z.iso.date().nullable(), escopo: z.enum(['MINHA', 'TODAS']),
  situacao: z.enum(['AGENDADA', 'REALIZADA', 'CANCELADA', 'NAO_COMPARECEU']).nullable(),
}).strict();

export function createAgendaTool(db: Db, meetings: MeetingsService): ReadTool {
  return {
    kind: 'READ', name: 'consultar_agenda', permission: 'agenda.access',
    description: 'Lista as reuniões da empresa atual num período, no horário da empresa. Use para "minha agenda", "reuniões de amanhã", horários livres e para achar a reunião antes de remarcar, desmarcar ou registrar resultado. Mostra até 20, ordenadas pelo início.',
    parameters: {
      type: 'object',
      properties: {
        periodo: { type: 'string', enum: [...AGENDA_PERIODS], description: 'HOJE, AMANHA, ESTA_SEMANA (segunda a domingo), PROXIMOS_7_DIAS (a partir de hoje) ou DATA.' },
        data: { type: ['string', 'null'], description: 'AAAA-MM-DD, obrigatória quando periodo = DATA; senão null.' },
        escopo: { type: 'string', enum: ['MINHA', 'TODAS'], description: 'MINHA = reuniões em que o usuário é responsável; TODAS = de toda a empresa.' },
        situacao: { type: ['string', 'null'], enum: ['AGENDADA', 'REALIZADA', 'CANCELADA', 'NAO_COMPARECEU', null], description: 'Filtra pela situação; null = todas.' },
      },
      required: ['periodo', 'data', 'escopo', 'situacao'], additionalProperties: false,
    },
    async run(ctx, raw) {
      const args = parseToolArgs(agendaArgs, raw);
      const days = agendaDays(args.periodo, args.data, ctx.today);
      const [from, to] = await Promise.all([localInstant(db, days.first, '00:00', ctx.timezone), localInstant(db, days.afterLast, '00:00', ctx.timezone)]);
      const page = await meetings.list({ companyId: ctx.companyId, userId: ctx.userId }, meetingListSchema.parse({
        from: from.toISOString(), to: to.toISOString(), limit: 20,
        assignedUserId: args.escopo === 'MINHA' ? ctx.userId : undefined, status: args.situacao ? MEETING_STATUS[args.situacao] : undefined,
      }));
      const dealIds = [...new Set(page.items.map((item) => item.opportunityId).filter((id): id is string => !!id))];
      const deals = dealIds.length ? await db.select({ id: crmOpportunities.id, title: crmOpportunities.title }).from(crmOpportunities)
        .where(and(eq(crmOpportunities.companyId, ctx.companyId), inArray(crmOpportunities.id, dealIds))) : [];
      const titles = new Map(deals.map((deal) => [deal.id, deal.title]));
      const reunioes = page.items.map((item) => ({
        id: item.id, lead: item.lead.name, negociacao: item.opportunityId ? titles.get(item.opportunityId) ?? null : null, responsavel: item.responsible.name,
        inicio: formatStart(item.startsAt, ctx.timezone), fim: formatEnd(item.startsAt, item.endsAt, ctx.timezone),
        situacao: MEETING_STATUS_LABEL[item.status] ?? item.status, link: item.meetingUrl,
      }));
      return {
        output: { total: page.total, periodo: days.label, reunioes },
        memory: `Agenda de ${days.label} (${args.escopo === 'MINHA' ? 'minha' : 'todas'}): ${page.total} ${page.total === 1 ? 'reunião' : 'reuniões'}.`,
      };
    },
  };
}

export function createResponsiblesTool(meetings: MeetingsService): ReadTool {
  return {
    kind: 'READ', name: 'listar_responsaveis', permission: 'agenda.access',
    description: 'Lista os usuários ativos da empresa atual que podem ser responsáveis por reunião. Use quando o usuário citar outra pessoa como responsável; se o nome for ambíguo, pergunte qual.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    async run(ctx, raw) {
      parseToolArgs(z.object({}).strict(), raw);
      const { items } = await meetings.responsibles({ companyId: ctx.companyId, userId: ctx.userId });
      return { output: { usuarios: items.map((user) => ({ id: user.id, nome: user.name })) }, memory: 'Lista de responsáveis consultada.' };
    },
  };
}
```

Os imports novos vão para o topo do arquivo, junto dos da Task 7. Período e horários usam o fuso da empresa (`ctx.timezone`, Spec seção 9), inclusive para reuniões criadas no site com outro fuso gravado.

Em `index.ts`, acrescentar ao import de `./crm-read-tools.js` os nomes `createAgendaTool` e `createResponsiblesTool` e registrar logo depois de `buscar_leads`:

```ts
    .registerRead(createAgendaTool(database.db, readers.meetings))
    .registerRead(createResponsiblesTool(readers.meetings))
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/nero-crm-tools.test.ts`
Expected: PASS (fiação, `buscar_leads` e os 5 testes de agenda).

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros. Se `item.lead`/`item.responsible` não forem inferidos, confira o retorno de `MeetingsService.page` (`meetings.service.ts:155-164`): ele já devolve `lead` e `responsible`.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit). Fim da Etapa 5.

**Critério de conclusão:** a agenda converte o período local em instantes pelo Postgres, filtra por escopo e situação, mostra horário local, negociação e responsável; `listar_responsaveis` só traz ativos.

---

## Etapa 6 — Gravação de lead

### Task 9: Operação `criar_lead`

**Files:**
- Create: `backend/src/assistant/tools/lead-operations.ts`
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-crm-tools.test.ts` (acrescentar helpers e testes)

- [ ] **Step 1: Acrescentar os helpers de proposta ao arquivo de teste** (logo abaixo da constante `UUID`)

```ts
import type { ProposeResult } from '../src/assistant/actions/action.service.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
```

```ts
/** Proposta aceita no ensaio (falha o teste com a causa, se não). */
function proposed(result: ProposeResult) {
  if (!result.ok) throw new Error(`${result.cause.kind}: ${result.cause.message} ${JSON.stringify(result.cause.fields)}`);
  return result;
}
/** Causa da recusa no ensaio. */
function refused(result: ProposeResult) {
  if (result.ok) throw new Error(`A proposta deveria falhar, mas gerou: ${result.summary}`);
  return result.cause;
}
const one = (ctx: ExecutionContext, tool: string, args: Record<string, unknown>) => nero.propose(ctx, [{ tool, args }]);
const contactsNamed = (name: string) => f.db.select().from(s.crmContacts).where(eq(s.crmContacts.name, name));
```

Os dois `import` vão para o topo do arquivo.

- [ ] **Step 2: Escrever os testes**

```ts
describe('criar_lead', () => {
  it('o ensaio não grava; o resumo é exato e sem ids; a confirmação grava com origem NERO e quem pede como responsável', async () => {
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_lead', { nome: 'Ana Prado', telefone: '11977770000', email: 'ana@example.test', servico_id: f.service.id, observacao: 'Quer proposta até sexta' }));
    expect(result.summary).toContain('1. Novo lead: Ana Prado — tel. 11977770000; e-mail ana@example.test; interesse: Consultoria; obs.: Quer proposta até sexta (origem: Nero)');
    expect(result.summary).not.toMatch(UUID);
    expect(await contactsNamed('Ana Prado')).toHaveLength(0);
    expect(await nero.actions.confirm(result.actionId, ctx)).toEqual({ status: 'EXECUTED', labels: ['Lead Ana Prado'] });
    const [contact] = await contactsNamed('Ana Prado');
    expect(contact).toMatchObject({ companyId: f.seed.companyId, phone: '11977770000', email: 'ana@example.test', notes: 'Quer proposta até sexta', assignedUserId: f.seed.ownerId });
    const [entry] = await f.db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.contactId, contact.id));
    expect(entry).toMatchObject({ captureKind: 'NERO', sourceNamespace: 'nero:action', primaryServiceId: f.service.id });
    expect(entry.sourceEventId).toMatch(UUID);
    const [deal] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.contactId, contact.id));
    expect(deal).toMatchObject({ title: 'Consultoria', commercialStatus: 'NEW' });
  });

  it('só com o nome é recusado com a mensagem da Spec', async () => {
    const cause = refused(await one(await f.neroContext(), 'criar_lead', { nome: 'Sem Contato' }));
    expect(cause.kind).toBe('VALIDATION');
    expect(cause.fields.map((field) => field.message)).toContain('Para cadastrar o lead preciso do telefone ou do e-mail.');
  });

  it('avisa candidatos no resumo e falha a confirmação se os candidatos mudarem (D10)', async () => {
    await f.lead('Bruno Teles', { phone: '11966660000' });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_lead', { nome: 'Bruno T.', telefone: '(11) 96666-0000' }));
    expect(result.summary).toContain('1. Novo lead: Bruno T. — tel. (11) 96666-0000 (origem: Nero) · ⚠️ Já existe lead com este telefone ou e-mail: Bruno Teles');
    await f.lead('Bruno Outro', { phone: '+55 11 96666-0000' });
    const confirmed = await nero.actions.confirm(result.actionId, ctx);
    expect(confirmed).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT' } });
    expect(await contactsNamed('Bruno T.')).toHaveLength(0);
  });

  it('serviço inativo é recusado pelo domínio (RN-03)', async () => {
    const [inactive] = await f.db.insert(s.services).values({ companyId: f.seed.companyId, name: 'Antigo', suggestedUnitPrice: '10.00', status: 'INACTIVE' }).returning();
    const cause = refused(await one(await f.neroContext(), 'criar_lead', { nome: 'Caio Serviço', email: 'caio@example.test', servico_id: inactive.id }));
    expect(cause.message).toBe('Serviço inválido ou inativo');
  });

  it('não aparece para quem não tem crm.create', async () => {
    const userId = await f.member(['crm.access']);
    expect(nero.registry.writeOperations(await f.neroContext({ userId })).map((op) => op.name)).not.toContain('criar_lead');
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run tests/nero-crm-tools.test.ts -t "criar_lead"`
Expected: FAIL (a proposta é recusada com "Operação não permitida para o seu usuário": a operação ainda não existe no registro).

- [ ] **Step 4: Implementar**

```ts
// backend/src/assistant/tools/lead-operations.ts
import { services } from '@gestaonf/database/schema';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { LeadCaptureService } from '../../crm/lead-capture.service.js';
import type { LeadsService } from '../../crm/leads.service.js';
import { candidatesSchema, createLeadSchema } from '../../crm/crm.schemas.js';
import type { CrmTx } from '../../crm/crm-normalization.js';
import { truncate } from './read-support.js';
import type { WriteOperation } from './types.js';

export const LEAD_CONTACT_REQUIRED = 'Para cadastrar o lead preciso do telefone ou do e-mail.';

const leadArgs = z.object({
  nome: z.string().trim().min(1).max(200),
  telefone: z.string().trim().min(1).max(64).optional(),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)).optional(),
  servico_id: z.uuid().optional(),
  observacao: z.string().trim().min(1).max(10000).optional(),
}).strict().refine((args) => !!(args.telefone || args.email), { message: LEAD_CONTACT_REQUIRED, path: ['telefone'] });
type LeadArgs = z.output<typeof leadArgs>;

const candidateNames = (names: string[]) => names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} e mais ${names.length - 3}`;

/** Lead novo pelo Nero (RN-01 a RN-03, D10, D14): mesma captação do site, com origem NERO e candidatos no resumo. */
export function createLeadOperation(leads: LeadsService, capture: LeadCaptureService): WriteOperation<LeadArgs> {
  return {
    kind: 'WRITE', name: 'criar_lead', permission: 'crm.create', versionScope: 'lead',
    description: 'Cadastra um lead no CRM (cria também a negociação no funil padrão). dados: {"nome": "...", "telefone": "...", "email": "...", "servico_id": id vindo de buscar_servicos, "observacao": "..."}. Exige telefone ou e-mail. Antes, use buscar_leads para não duplicar. Para marcar reunião com o lead novo na mesma proposta, use em criar_reuniao "lead": {"$ref": índice desta operação}.',
    schema: leadArgs,
    summarize: (args) => `Novo lead: ${String(args.nome ?? '')}`,
    async execute(tx, ctx, args, options) {
      const crm = { companyId: ctx.companyId, userId: ctx.userId };
      // Candidatos antes da captação, para não achar o próprio lead criado agora.
      const { items: candidates } = await leads.candidates(crm, candidatesSchema.parse({ phone: args.telefone, email: args.email }));
      const input = createLeadSchema.parse({
        lead: { name: args.nome, phone: args.telefone, email: args.email, notes: args.observacao },
        interest: { primaryServiceId: args.servico_id ?? null },
      });
      // ActionService fornece a transação do lote a toda operação WRITE.
      const created = await capture.captureInTx(crm, input, options.idempotencyKey, tx as CrmTx, undefined,
        { kind: 'NERO', namespace: 'nero:action', eventId: options.idempotencyKey });
      const [service] = args.servico_id ? await tx.select({ name: services.name }).from(services)
        .where(and(eq(services.companyId, ctx.companyId), eq(services.id, args.servico_id))).limit(1) : [];
      const details = [
        args.telefone ? `tel. ${args.telefone}` : null, args.email ? `e-mail ${args.email}` : null,
        service ? `interesse: ${service.name}` : null, args.observacao ? `obs.: ${truncate(args.observacao, 200)}` : null,
      ].filter(Boolean).join('; ');
      const warning = candidates.length ? ` · ⚠️ Já existe lead com este telefone ou e-mail: ${candidateNames(candidates.map((item) => item.name))}` : '';
      return {
        entityId: created.leadId, label: `Lead ${args.nome}`,
        summary: `Novo lead: ${args.nome} — ${details} (origem: Nero)${warning}`,
        confirmationKey: candidates.length ? `candidatos:${candidates.map((item) => item.id).sort().join(',')}` : undefined,
        logs: [{ event: 'nero_crm_lead_created', companyId: ctx.companyId, leadId: created.leadId, userId: ctx.userId }],
      };
    },
  };
}
```

Notas:
- `confirmationKey` `undefined` equivale a `null` na comparação (`action.service.ts:88`).
- `tx as CrmTx` segue o padrão de `date-operations.ts:36`. Se o typecheck recusar a conversão direta, use `tx as unknown as CrmTx`, como no teste INV-1 da Task 2.
- A observação vai inteira para o lead; só o resumo a corta em 200 caracteres (limite de 1024 do resumo, `action.service.ts:118`).

Em `index.ts`, importar `createLeadOperation` de `./lead-operations.js` e registrar depois de `datesOperation`:

```ts
    .registerWrite(createLeadOperation(readers.leads, readers.leadCapture))
```

- [ ] **Step 5: Rodar**

Run: `npx vitest run tests/nero-crm-tools.test.ts`
Expected: PASS.

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros.

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit). Fim da Etapa 6.

**Critério de conclusão:** `criar_lead` não grava no ensaio, grava com origem NERO na confirmação, avisa candidatos e falha se eles mudarem, exige telefone ou e-mail e respeita serviço ativo e `crm.create`.

---

## Etapa 7 — Operações de reunião

### Task 10: Operação `criar_reuniao` e as regras compartilhadas de reunião

**Files:**
- Create: `backend/src/assistant/tools/meeting-operations.ts`
- Modify: `backend/src/assistant/tools/local-time.ts` (exportar `formatDay`)
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-crm-tools.test.ts` (acrescentar)

Os testes desta etapa usam reuniões em 2041 (originalmente janeiro de 2030; ver Errata), em dias distintos por teste, para que conflitos só apareçam onde o teste os cria.

- [ ] **Step 1: Escrever os testes**

Acrescentar ao topo do arquivo de teste:

```ts
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { createEntrySchema } from '../src/crm/crm.schemas.js';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
import { randomUUID } from 'node:crypto';
```

```ts
const meetingsOf = (contactId: string) => f.db.select().from(s.crmMeetings).where(eq(s.crmMeetings.contactId, contactId));

describe('criar_reuniao', () => {
  it('resumo exato com negociação, lembrete, link e qualificação; o ensaio não grava; a confirmação grava (RN-08)', async () => {
    const diego = await f.lead('Diego Ramos', { phone: '11955550000', serviceId: f.service.id });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_reuniao', { lead: diego.leadId, data: '2030-01-15', inicio: '10:00', duracao_minutos: 60, link: 'https://meet.example.test/abc' }));
    expect(result.summary).toContain('1. Reunião com Diego Ramos (negociação: Consultoria) — ter., 15/01/2030, 10:00–11:00 — responsável: Titular — lembrete 30 min antes — link: https://meet.example.test/abc · A negociação Consultoria passará para Qualificada.');
    expect(result.summary).not.toMatch(UUID);
    expect(await meetingsOf(diego.leadId)).toHaveLength(0);
    expect(await nero.actions.confirm(result.actionId, ctx)).toEqual({ status: 'EXECUTED', labels: ['Reunião com Diego Ramos em 15/01/2030'] });
    const [meeting] = await meetingsOf(diego.leadId);
    expect(meeting).toMatchObject({ opportunityId: diego.opportunityId, assignedUserId: f.seed.ownerId, timezone: 'America/Sao_Paulo', meetingUrl: 'https://meet.example.test/abc', status: 'SCHEDULED' });
    expect(meeting.startsAt.toISOString()).toBe('2030-01-15T13:00:00.000Z');
    expect(meeting.endsAt.toISOString()).toBe('2030-01-15T14:00:00.000Z');
    const [deal] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, String(diego.opportunityId)));
    expect(deal.commercialStatus).toBe('QUALIFIED');
  });

  it('RN-05: duas negociações exigem escolha; null fica sem; arquivada é recusada', async () => {
    const elias = await f.lead('Elias Prado', { email: 'elias@example.test' });
    const ctx = await f.neroContext();
    const base = { lead: elias.leadId, data: '2030-01-22', inicio: '10:00', duracao_minutos: 30 };
    expect(proposed(await one(ctx, 'criar_reuniao', base)).summary).toContain('(negociação: Atendimento de Elias Prado)');
    await f.app.get(LeadCaptureService).addEntry({ userId: f.seed.ownerId, companyId: f.seed.companyId }, elias.leadId, createEntrySchema.parse({ title: 'Renovação' }), randomUUID());
    expect(refused(await one(ctx, 'criar_reuniao', base)).message).toBe('Esse lead tem mais de uma negociação. Diga qual delas devo vincular à reunião.');
    const none = proposed(await one(ctx, 'criar_reuniao', { ...base, negociacao_id: null }));
    expect(none.summary).toContain('1. Reunião com Elias Prado (sem negociação) — ');
    expect(none.summary).not.toContain('Qualificada');
    await f.db.update(s.crmOpportunities).set({ archivedAt: new Date() }).where(eq(s.crmOpportunities.id, String(elias.opportunityId)));
    expect(proposed(await one(ctx, 'criar_reuniao', base)).summary).toContain('(negociação: Renovação)');
    expect(refused(await one(ctx, 'criar_reuniao', { ...base, negociacao_id: elias.opportunityId })).message).toBe('Negociação inválida ou arquivada');
  });

  it('D8, D7 e término: passado, sem duração, término antes do início e término explícito', async () => {
    const fabio = await f.lead('Fabio Lins', { email: 'fabio@example.test' });
    const ctx = await f.neroContext();
    const base = { lead: fabio.leadId, negociacao_id: null };
    expect(refused(await one(ctx, 'criar_reuniao', { ...base, data: '2020-01-10', inicio: '10:00', duracao_minutos: 30 })).message).toBe('Esse horário já passou. Informe uma data e hora futuras.');
    expect(refused(await one(ctx, 'criar_reuniao', { ...base, data: '2030-01-18', inicio: '10:00' })).fields.map((field) => field.message)).toContain('Informe a duração ou o horário de término da reunião.');
    expect(refused(await one(ctx, 'criar_reuniao', { ...base, data: '2030-01-18', inicio: '10:00', fim: '09:00' })).message).toBe('O término deve ser depois do início, no mesmo dia.');
    expect(refused(await one(ctx, 'criar_reuniao', { ...base, data: '2030-01-18', inicio: '10:00', fim: '11:00', duracao_minutos: 60 })).kind).toBe('VALIDATION');
    expect(proposed(await one(ctx, 'criar_reuniao', { ...base, data: '2030-01-18', inicio: '09:00', fim: '09:45' })).summary).toContain('sex., 18/01/2030, 09:00–09:45');
    expect(proposed(await one(ctx, 'criar_reuniao', { ...base, data: '2030-01-18', inicio: '23:30', duracao_minutos: 90 })).summary).toContain('sex., 18/01/2030, 23:30 – sáb., 19/01/2030, 01:00');
  });

  it('conflito aparece no resumo só com horários (D9)', async () => {
    const gil = await f.lead('Gil Souto', { email: 'gil@example.test' });
    await f.meeting(gil.leadId, '2030-01-16T10:30:00-03:00', '2030-01-16T11:30:00-03:00', { opportunityId: null });
    const result = proposed(await one(await f.neroContext(), 'criar_reuniao', { lead: gil.leadId, negociacao_id: null, data: '2030-01-16', inicio: '10:00', duracao_minutos: 60 }));
    expect(result.summary).toContain(' · ⚠️ Titular já tem compromisso das 10:30 às 11:30 nesse dia');
  });

  it('responsável diferente exige crm.assign (orientação padrão); com crm.assign, vale', async () => {
    const helena = await f.lead('Helena Dias', { email: 'helena@example.test' });
    const args = { lead: helena.leadId, negociacao_id: null, responsavel_id: f.seed.ownerId, data: '2030-01-23', inicio: '10:00', duracao_minutos: 30 };
    const plain = await f.member(['crm.access', 'agenda.access', 'agenda.manage']);
    const cause = refused(await one(await f.neroContext({ userId: plain }), 'criar_reuniao', args));
    expect(cause).toMatchObject({ kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE });
    const assigner = await f.member(['crm.access', 'crm.assign', 'agenda.access', 'agenda.manage']);
    expect(proposed(await one(await f.neroContext({ userId: assigner }), 'criar_reuniao', args)).summary).toContain('responsável: Titular');
  });

  it('lead novo + reunião numa proposta com $ref (D11): o ensaio não grava; a confirmação grava os dois vinculados', async () => {
    const ctx = await f.neroContext();
    const result = proposed(await nero.propose(ctx, [
      { tool: 'criar_lead', args: { nome: 'Iara Melo', email: 'iara@example.test' } },
      { tool: 'criar_reuniao', args: { lead: { $ref: 0 }, data: '2030-01-17', inicio: '15:00', duracao_minutos: 60 } },
    ]));
    expect(result.summary).toContain('1. Novo lead: Iara Melo — e-mail iara@example.test (origem: Nero)');
    expect(result.summary).toContain('2. Reunião com Iara Melo (negociação: Atendimento de Iara Melo) — qui., 17/01/2030, 15:00–16:00 — responsável: Titular — lembrete 30 min antes · A negociação Atendimento de Iara Melo passará para Qualificada.');
    expect(await contactsNamed('Iara Melo')).toHaveLength(0);
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const [iara] = await contactsNamed('Iara Melo');
    const [meeting] = await meetingsOf(iara.id);
    const [deal] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.contactId, iara.id));
    expect(meeting.opportunityId).toBe(deal.id);
    expect(deal.commercialStatus).toBe('QUALIFIED');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-crm-tools.test.ts -t "criar_reuniao"`
Expected: FAIL ("Operação não permitida para o seu usuário": a operação ainda não existe).

- [ ] **Step 3: Exportar `formatDay`**

Em `backend/src/assistant/tools/local-time.ts`, trocar `const formatDay = ` por `export const formatDay = ` e acrescentar o comentário `/** "ter., 15/01/2030". */` na linha anterior.

- [ ] **Step 4: Implementar o núcleo e `criar_reuniao`**

```ts
// backend/src/assistant/tools/meeting-operations.ts
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { crmContacts, crmMeetings, crmOpportunities, users } from '@gestaonf/database/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { CrmTx } from '../../crm/crm-normalization.js';
import type { MeetingReminderService } from '../../crm/meeting-reminder.service.js';
import type { MeetingConflict, MeetingContext, MeetingsService } from '../../crm/meetings.service.js';
import { createMeetingSchema } from '../../crm/meeting.schemas.js';
import type { DbExecutor } from '../db-types.js';
import type { ExecutionContext } from '../execution-context.js';
import { brDate } from '../nero-format.js';
import { addMinutes, formatStart, formatWindow, localInstant, localParts, localTime } from './local-time.js';
import type { WriteOperation } from './types.js';

/** Mensagens das regras do Nero para reuniões (Spec seção 13). */
export const MEETING_MESSAGES = {
  manyDeals: 'Esse lead tem mais de uma negociação. Diga qual delas devo vincular à reunião.',
  past: 'Esse horário já passou. Informe uma data e hora futuras.',
  duration: 'Informe a duração ou o horário de término da reunião.',
  endBeforeStart: 'O término deve ser depois do início, no mesmo dia.',
  durationRange: 'A reunião deve durar de 5 minutos a 12 horas.',
  endOrDuration: 'Informe só o término ou só a duração.',
  notScheduled: 'Pelo WhatsApp só consigo desmarcar ou registrar o resultado de reuniões agendadas. Para mudar uma reunião já encerrada, use o GestãoNF.',
  notStarted: 'Essa reunião ainda não começou. Registre o resultado depois do horário de início.',
  sameTimes: 'Os horários informados já são os atuais.',
} as const;

const MIN_MINUTES = 5, MAX_MINUTES = 720;
const windowFields = {
  data: z.iso.date(), inicio: localTime, fim: localTime.optional(),
  duracao_minutos: z.number().int().min(MIN_MINUTES).max(MAX_MINUTES).optional(),
};
type WindowArgs = { data: string; inicio: string; fim?: string; duracao_minutos?: number };
const oneEnd = (args: WindowArgs) => args.fim === undefined || args.duracao_minutos === undefined;

/** Autoria NERO nos eventos e no histórico da reunião (D14). */
export const neroMeetingContext = (ctx: ExecutionContext, idempotencyKey: string): MeetingContext =>
  ({ companyId: ctx.companyId, userId: ctx.userId, actorType: 'NERO', causeReference: `nero:${idempotencyKey}` });

/**
 * Início e término a partir da hora local da empresa (Spec seção 9). Sem término nem duração, usa `keepMinutes` (remarcar mantém a duração).
 * Recusa início no passado (D8): roda no ensaio e de novo na confirmação.
 */
export async function resolveWindow(tx: DbExecutor, timezone: string, args: WindowArgs, keepMinutes?: number) {
  const startsAt = await localInstant(tx, args.data, args.inicio, timezone);
  if (startsAt.getTime() <= Date.now()) throw new BadRequestException(MEETING_MESSAGES.past);
  let endsAt: Date;
  if (args.fim !== undefined) {
    if (args.fim <= args.inicio) throw new BadRequestException(MEETING_MESSAGES.endBeforeStart);
    endsAt = await localInstant(tx, args.data, args.fim, timezone);
  } else if (args.duracao_minutos !== undefined) endsAt = addMinutes(startsAt, args.duracao_minutos);
  else if (keepMinutes !== undefined) endsAt = addMinutes(startsAt, keepMinutes);
  else throw new BadRequestException(MEETING_MESSAGES.duration);
  const minutes = (endsAt.getTime() - startsAt.getTime()) / 60_000;
  if (minutes < MIN_MINUTES || minutes > MAX_MINUTES) throw new BadRequestException(MEETING_MESSAGES.durationRange);
  return { startsAt, endsAt };
}

/** RN-05, único lugar: informada usa; null fica sem; omitida vincula a única não arquivada, ou pede escolha se houver várias. */
export async function resolveOpportunity(tx: DbExecutor, companyId: string, contactId: string, requested: string | null | undefined) {
  if (requested !== undefined) return requested;
  const deals = await tx.select({ id: crmOpportunities.id }).from(crmOpportunities)
    .where(and(eq(crmOpportunities.companyId, companyId), eq(crmOpportunities.contactId, contactId), isNull(crmOpportunities.archivedAt))).limit(2);
  if (deals.length > 1) throw new BadRequestException(MEETING_MESSAGES.manyDeals);
  return deals[0]?.id ?? null;
}

/** Reunião da empresa da conversa com nomes do lead, do responsável e título da negociação, para o resumo. */
export async function meetingView(tx: DbExecutor, companyId: string, id: string) {
  const [row] = await tx.select({ meeting: crmMeetings, lead: crmContacts.name, responsible: users.name, deal: crmOpportunities.title }).from(crmMeetings)
    .innerJoin(crmContacts, and(eq(crmContacts.companyId, crmMeetings.companyId), eq(crmContacts.id, crmMeetings.contactId)))
    .innerJoin(users, eq(users.id, crmMeetings.assignedUserId))
    .leftJoin(crmOpportunities, and(eq(crmOpportunities.companyId, crmMeetings.companyId), eq(crmOpportunities.id, crmMeetings.opportunityId)))
    .where(and(eq(crmMeetings.companyId, companyId), eq(crmMeetings.id, id))).limit(1);
  if (!row) throw new NotFoundException('Reunião não encontrada');
  return row;
}

/** Aviso de conflito só com horários, como no site (Spec seção 10). */
export function conflictWarning(responsible: string, conflicts: MeetingConflict[], startsAt: Date, timezone: string) {
  if (!conflicts.length) return '';
  const day = localParts(startsAt, timezone).date;
  const sameDay = conflicts.every((item) => localParts(item.startsAt, timezone).date === day && localParts(item.endsAt, timezone).date === day);
  const ranges = conflicts.map((item) => sameDay
    ? `das ${localParts(item.startsAt, timezone).time} às ${localParts(item.endsAt, timezone).time}`
    : `de ${formatStart(item.startsAt, timezone)} a ${formatStart(item.endsAt, timezone)}`);
  return ` · ⚠️ ${responsible} já tem compromisso ${ranges.join(' e ')}${sameDay ? ' nesse dia' : ''}`;
}
export const conflictKey = (conflicts: MeetingConflict[]) => `conflitos:${conflicts.map((item) => item.id).sort().join(',')}`;
const asConflicts = (value: unknown): MeetingConflict[] => ((value ?? []) as { id: string; startsAt: string | Date; endsAt: string | Date }[])
  .map((item) => ({ id: item.id, startsAt: new Date(item.startsAt), endsAt: new Date(item.endsAt) }));

const createArgs = z.object({
  lead: z.uuid(), negociacao_id: z.uuid().nullable().optional(), responsavel_id: z.uuid().optional(),
  ...windowFields, link: z.url({ protocol: /^https?$/ }).max(2000).optional(),
}).strict()
  .refine((args) => args.fim !== undefined || args.duracao_minutos !== undefined, { message: MEETING_MESSAGES.duration, path: ['duracao_minutos'] })
  .refine(oneEnd, { message: MEETING_MESSAGES.endOrDuration, path: ['fim'] });
type CreateArgs = z.output<typeof createArgs>;

/** Marcar reunião pelo Nero (RN-04 a RN-08, RN-11, D7 a D9, D11, D12). */
export function createMeetingOperation(meetings: MeetingsService, reminders: MeetingReminderService): WriteOperation<CreateArgs> {
  return {
    kind: 'WRITE', name: 'criar_reuniao', permission: 'agenda.manage', versionScope: 'meeting',
    description: 'Marca reunião com um lead, no horário local da empresa. dados: {"lead": id vindo de buscar_leads (ou {"$ref": n} de criar_lead no mesmo lote), "negociacao_id": id (omita quando o lead tem uma só; null = sem negociação), "responsavel_id": id vindo de listar_responsaveis (omita = quem pede), "data": "AAAA-MM-DD", "inicio": "HH:MM", "fim": "HH:MM" ou "duracao_minutos": 5 a 720 (exatamente um dos dois), "link": URL opcional}. Conflitos e qualificação da negociação aparecem no resumo; não decida nem comente por conta própria.',
    schema: createArgs,
    summarize: () => 'Marcar reunião',
    async execute(tx, ctx, args, options) {
      const { startsAt, endsAt } = await resolveWindow(tx, ctx.timezone, args);
      const opportunityId = await resolveOpportunity(tx, ctx.companyId, args.lead, args.negociacao_id);
      // ActionService fornece a transação do lote a toda operação WRITE.
      const result = await meetings.createInTx(tx as CrmTx, neroMeetingContext(ctx, options.idempotencyKey), createMeetingSchema.parse({
        contactId: args.lead, opportunityId, assignedUserId: args.responsavel_id, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(),
        timezone: ctx.timezone, meetingUrl: args.link, participants: [], allowConflict: true,
      }), options.idempotencyKey);
      const meetingId = String(result.meetingId), qualified = result.opportunityQualified === true, conflicts = asConflicts(result.conflicts);
      const view = await meetingView(tx, ctx.companyId, meetingId);
      const minutes = await reminders.ruleMinutes(tx as CrmTx, view.meeting);
      const summary = [
        `Reunião com ${view.lead} (${view.deal ? `negociação: ${view.deal}` : 'sem negociação'})`,
        formatWindow(startsAt, endsAt, ctx.timezone), `responsável: ${view.responsible}`,
        minutes.length ? `lembrete ${minutes.join(', ')} min antes` : 'sem lembrete',
        ...(view.meeting.meetingUrl ? [`link: ${view.meeting.meetingUrl}`] : []),
      ].join(' — ') + (qualified && view.deal ? ` · A negociação ${view.deal} passará para Qualificada.` : '')
        + conflictWarning(view.responsible, conflicts, startsAt, ctx.timezone);
      return {
        entityId: meetingId, label: `Reunião com ${view.lead} em ${brDate(localParts(startsAt, ctx.timezone).date)}`, summary,
        confirmationKey: `negociacao:${opportunityId ?? 'nenhuma'}|qualifica:${qualified ? 's' : 'n'}|${conflictKey(conflicts)}`,
        logs: [{ event: 'nero_crm_meeting_created', companyId: ctx.companyId, userId: ctx.userId, meetingId }],
      };
    },
  };
}
```

Notas:
- Sem `reminderMinutes`: vale o padrão do ajuste da empresa (D12; `meetings.service.ts:375` no código da Task 2). O resumo lê as regras gravadas no ensaio, então mostra exatamente o que será gravado.
- `createInTx` repete na confirmação a mesma chave do ensaio (`operationKey`), mas o ensaio foi revertido, então a reunião é criada uma vez. Repetir a confirmação devolve `ALREADY_EXECUTED` (`action.service.ts:269`).
- O lead de outra empresa cai em "Lead não encontrado" (`crm-policy.service.ts:31`) dentro de `createInTx`; `resolveOpportunity` filtra por `ctx.companyId` e não acha nada antes disso.
- `brDate` vem de `../nero-format.js` (o mesmo usado em `local-time.ts`).

Em `index.ts`, importar `createMeetingOperation` de `./meeting-operations.js` e registrar depois de `criar_lead`:

```ts
    .registerWrite(createMeetingOperation(readers.meetings, readers.reminders))
```

- [ ] **Step 5: Rodar**

Run: `npx vitest run tests/nero-crm-tools.test.ts`
Expected: PASS.

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros. Se `reminders.ruleMinutes(tx as CrmTx, ...)` reclamar do tipo, use `tx as unknown as CrmTx` (o parâmetro é `CrmDb`, que aceita `CrmTx`).

- [ ] **Step 6: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** `criar_reuniao` converte o horário local, aplica RN-05, D7 e D8, mostra conflito, lembrete, link e qualificação no resumo, respeita `crm.assign` e funciona encadeada com `criar_lead` por `$ref`.

### Task 11: Operação `remarcar_reuniao`

**Files:**
- Modify: `backend/src/assistant/tools/meeting-operations.ts` (helper de versão e operação)
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-crm-tools.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes**

Acrescentar ao topo do arquivo de teste:

```ts
import { rescheduleMeetingSchema } from '../src/crm/meeting.schemas.js';
```

(`meetingStatusSchema` e `MeetingsService` já foram importados na Task 8.)

```ts
const ownerCrm = () => ({ userId: f.seed.ownerId, companyId: f.seed.companyId });
const meetingRow = async (id: string) => (await f.db.select().from(s.crmMeetings).where(eq(s.crmMeetings.id, id)))[0];

describe('remarcar_reuniao', () => {
  it('mantém a duração, mostra antes → depois e grava com ator NERO', async () => {
    const joao = await f.lead('João Pires', { email: 'joao@example.test' });
    const id = await f.meeting(joao.leadId, '2030-01-24T10:00:00-03:00', '2030-01-24T10:45:00-03:00', { opportunityId: null });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'remarcar_reuniao', { reuniao_id: id, data: '2030-01-25', inicio: '14:00' }));
    expect(result.summary).toContain('1. Remarcar reunião com João Pires: qui., 24/01/2030, 10:00–10:45 → sex., 25/01/2030, 14:00–14:45');
    expect((await meetingRow(id)).version).toBe(1);
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const row = await meetingRow(id);
    expect(row.startsAt.toISOString()).toBe('2030-01-25T17:00:00.000Z');
    expect(row.endsAt.toISOString()).toBe('2030-01-25T17:45:00.000Z');
    expect(row.version).toBe(2);
    const [event] = await f.db.select().from(s.crmMeetingEvents).where(and(eq(s.crmMeetingEvents.meetingId, id), eq(s.crmMeetingEvents.kind, 'RESCHEDULED')));
    expect(event).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId });
  });

  it('com duração nova, horários iguais, passado e conflito', async () => {
    const kleber = await f.lead('Kleber Lima', { email: 'kleber@example.test' });
    const id = await f.meeting(kleber.leadId, '2030-01-29T10:00:00-03:00', '2030-01-29T11:00:00-03:00', { opportunityId: null });
    await f.meeting(kleber.leadId, '2030-01-30T15:30:00-03:00', '2030-01-30T16:00:00-03:00', { opportunityId: null });
    const ctx = await f.neroContext();
    expect(proposed(await one(ctx, 'remarcar_reuniao', { reuniao_id: id, data: '2030-01-29', inicio: '10:00', duracao_minutos: 30 })).summary)
      .toContain('ter., 29/01/2030, 10:00–11:00 → ter., 29/01/2030, 10:00–10:30');
    expect(refused(await one(ctx, 'remarcar_reuniao', { reuniao_id: id, data: '2030-01-29', inicio: '10:00' })).message).toBe('Os horários informados já são os atuais.');
    expect(refused(await one(ctx, 'remarcar_reuniao', { reuniao_id: id, data: '2020-01-29', inicio: '10:00' })).message).toBe('Esse horário já passou. Informe uma data e hora futuras.');
    expect(proposed(await one(ctx, 'remarcar_reuniao', { reuniao_id: id, data: '2030-01-30', inicio: '15:00' })).summary)
      .toContain(' · ⚠️ Titular já tem compromisso das 15:30 às 16:00 nesse dia');
  });

  it('falha por versão se a reunião mudou no site entre o resumo e a confirmação', async () => {
    const lara = await f.lead('Lara Bento', { email: 'lara@example.test' });
    const id = await f.meeting(lara.leadId, '2030-01-31T10:00:00-03:00', '2030-01-31T11:00:00-03:00', { opportunityId: null });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'remarcar_reuniao', { reuniao_id: id, data: '2030-01-31', inicio: '16:00' }));
    await f.app.get(MeetingsService).reschedule(ownerCrm(), id, rescheduleMeetingSchema.parse({ expectedVersion: 1, startsAt: '2030-01-31T09:00:00-03:00', endsAt: '2030-01-31T10:00:00-03:00' }));
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT' } });
    expect((await meetingRow(id)).startsAt.toISOString()).toBe('2030-01-31T12:00:00.000Z');
  });

  it('membro com agenda.manage remarca a reunião de outro usuário (D2)', async () => {
    const mel = await f.lead('Mel Costa', { email: 'mel@example.test' });
    const id = await f.meeting(mel.leadId, '2030-02-04T10:00:00-03:00', '2030-02-04T11:00:00-03:00', { opportunityId: null });
    const ctx = await f.neroContext({ userId: await f.member(['agenda.access', 'agenda.manage']) });
    const result = proposed(await one(ctx, 'remarcar_reuniao', { reuniao_id: id, data: '2030-02-05', inicio: '10:00' }));
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    expect(await meetingRow(id)).toMatchObject({ assignedUserId: f.seed.ownerId, version: 2 });
  });
});
```

O nome "Mel Costa" não contém "Mari"; mantenha a regra da Task 7 em nomes novos.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-crm-tools.test.ts -t "remarcar_reuniao"`
Expected: FAIL ("Operação não permitida para o seu usuário").

- [ ] **Step 3: Implementar** (acrescentar a `meeting-operations.ts`)

Ampliar os imports do arquivo:

```ts
import { createMeetingSchema, rescheduleMeetingSchema } from '../../crm/meeting.schemas.js';
import { VERSION_CONFLICT_MESSAGE } from './write-support.js';
```

```ts
/** Reunião da empresa com a versão lida no ensaio; na confirmação, recusa se a versão mudou (INV-4). */
export async function versionedMeeting(tx: DbExecutor, ctx: ExecutionContext, id: string, expectedVersion: string | undefined) {
  const view = await meetingView(tx, ctx.companyId, id);
  const version = String(view.meeting.version);
  if (expectedVersion !== undefined && expectedVersion !== version) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
  return { view, version };
}

const rescheduleArgs = z.object({ reuniao_id: z.uuid(), ...windowFields }).strict()
  .refine(oneEnd, { message: MEETING_MESSAGES.endOrDuration, path: ['fim'] });
type RescheduleArgs = z.output<typeof rescheduleArgs>;

/** Remarcar pelo Nero (RN-07, D7 a D9): sem término nem duração, mantém a duração original. */
export function rescheduleMeetingOperation(meetings: MeetingsService): WriteOperation<RescheduleArgs> {
  return {
    kind: 'WRITE', name: 'remarcar_reuniao', permission: 'agenda.manage', versionScope: 'meeting', requiresVersion: true,
    versionKey: (args) => args.reuniao_id,
    description: 'Muda data e horário de uma reunião agendada (mantém lead, negociação, responsável, link e lembretes). dados: {"reuniao_id": id vindo de consultar_agenda, "data": "AAAA-MM-DD", "inicio": "HH:MM", "fim": "HH:MM" ou "duracao_minutos": 5 a 720 (omita os dois para manter a duração)}.',
    schema: rescheduleArgs,
    summarize: () => 'Remarcar reunião',
    async execute(tx, ctx, args, options) {
      const { view, version } = await versionedMeeting(tx, ctx, args.reuniao_id, options.expectedVersion);
      const old = view.meeting;
      const keep = Math.round((old.endsAt.getTime() - old.startsAt.getTime()) / 60_000);
      const { startsAt, endsAt } = await resolveWindow(tx, ctx.timezone, args, keep);
      if (startsAt.getTime() === old.startsAt.getTime() && endsAt.getTime() === old.endsAt.getTime()) throw new BadRequestException(MEETING_MESSAGES.sameTimes);
      // ActionService fornece a transação do lote a toda operação WRITE.
      const { conflicts } = await meetings.rescheduleInTx(tx as CrmTx, neroMeetingContext(ctx, options.idempotencyKey), old.id, rescheduleMeetingSchema.parse({
        expectedVersion: old.version, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), timezone: ctx.timezone, allowConflict: true,
      }));
      const after = formatWindow(startsAt, endsAt, ctx.timezone);
      return {
        entityId: old.id, label: `Reunião com ${view.lead} remarcada para ${after}`, version, versionKey: old.id,
        summary: `Remarcar reunião com ${view.lead}: ${formatWindow(old.startsAt, old.endsAt, ctx.timezone)} → ${after}${conflictWarning(view.responsible, conflicts, startsAt, ctx.timezone)}`,
        confirmationKey: conflictKey(conflicts),
        logs: [{ event: 'nero_crm_meeting_rescheduled', companyId: ctx.companyId, userId: ctx.userId, meetingId: old.id }],
      };
    },
  };
}
```

Notas:
- A reunião não agendada é recusada antes do domínio por `requireScheduled`, com a mensagem do Nero (D13). "Somente reuniões agendadas podem ser reagendadas" (`rescheduleInTx`) só aparece numa corrida entre a leitura e o lock.
- `rescheduleInTx` relê a reunião com lock e confere `expectedVersion` (`mutateInTx`). A checagem de `versionedMeeting` dá a mensagem do Nero; a do domínio cobre a corrida entre a leitura e o lock.
- Membro sem `crm.assign` remarca reunião de outro: o responsável não muda, e `policy.assignee` com `current` não exige `crm.assign` (`crm-policy.service.ts:50-51`).

Em `index.ts`, ampliar o import de `./meeting-operations.js` e registrar depois de `criar_reuniao`:

```ts
    .registerWrite(rescheduleMeetingOperation(readers.meetings))
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/nero-crm-tools.test.ts`
Expected: PASS.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** remarcar mantém a duração por padrão, recusa passado e horário igual, avisa conflito, falha por versão e funciona para reunião de outro usuário.

### Task 12: Operações `desmarcar_reuniao` e `registrar_resultado_reuniao`

**Files:**
- Modify: `backend/src/assistant/tools/meeting-operations.ts`
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Test: `backend/tests/nero-crm-tools.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes**

```ts
const pendingReminders = (meetingId: string) => f.db.select().from(s.crmMeetingReminderOccurrences)
  .where(and(eq(s.crmMeetingReminderOccurrences.meetingId, meetingId), eq(s.crmMeetingReminderOccurrences.status, 'PENDING')));

describe('desmarcar_reuniao', () => {
  it('resumo exato; a confirmação cancela com motivo, cancela lembretes e registra ator NERO', async () => {
    const karla = await f.lead('Karla Reis', { email: 'karla@example.test' });
    const created = await f.app.get(MeetingsService).create(ownerCrm(), createMeetingSchema.parse({ contactId: karla.leadId, opportunityId: null,
      startsAt: '2030-01-28T10:00:00-03:00', endsAt: '2030-01-28T11:00:00-03:00', reminderMinutes: [30], allowConflict: true }), randomUUID());
    const id = String(created.meetingId);
    expect(await pendingReminders(id)).not.toHaveLength(0);
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'desmarcar_reuniao', { reuniao_id: id, motivo: 'Cliente viajou' }));
    expect(result.summary).toContain('1. Desmarcar reunião com Karla Reis de seg., 28/01/2030, 10:00–11:00 (responsável: Titular) — motivo: Cliente viajou');
    expect(await nero.actions.confirm(result.actionId, ctx)).toEqual({ status: 'EXECUTED', labels: ['Reunião com Karla Reis desmarcada'] });
    expect(await meetingRow(id)).toMatchObject({ status: 'CANCELED', cancellationReason: 'Cliente viajou' });
    expect(await pendingReminders(id)).toHaveLength(0);
    const [event] = await f.db.select().from(s.crmMeetingEvents).where(and(eq(s.crmMeetingEvents.meetingId, id), eq(s.crmMeetingEvents.kind, 'STATUS_CHANGED')));
    expect(event).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId });
    const notScheduled = 'Pelo WhatsApp só consigo desmarcar ou registrar o resultado de reuniões agendadas. Para mudar uma reunião já encerrada, use o GestãoNF.';
    expect(refused(await one(ctx, 'desmarcar_reuniao', { reuniao_id: id })).message).toBe(notScheduled);
    expect(refused(await one(ctx, 'registrar_resultado_reuniao', { reuniao_id: id, resultado: 'NAO_COMPARECEU' })).message).toBe(notScheduled);
  });

  it('sem motivo, o resumo omite o motivo; falha por versão se mudou no site', async () => {
    const nina = await f.lead('Nina Rocha', { email: 'nina@example.test' });
    const id = await f.meeting(nina.leadId, '2030-02-06T10:00:00-03:00', '2030-02-06T11:00:00-03:00', { opportunityId: null });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'desmarcar_reuniao', { reuniao_id: id }));
    expect(result.summary).toContain('1. Desmarcar reunião com Nina Rocha de qua., 06/02/2030, 10:00–11:00 (responsável: Titular)\n');
    await f.app.get(MeetingsService).reschedule(ownerCrm(), id, rescheduleMeetingSchema.parse({ expectedVersion: 1, startsAt: '2030-02-06T14:00:00-03:00', endsAt: '2030-02-06T15:00:00-03:00' }));
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT' } });
    expect((await meetingRow(id)).status).toBe('SCHEDULED');
  });

  it('membro com agenda.manage desmarca a reunião de outro usuário (D2)', async () => {
    const otto = await f.lead('Otto Faria', { email: 'otto@example.test' });
    const id = await f.meeting(otto.leadId, '2030-02-07T10:00:00-03:00', '2030-02-07T11:00:00-03:00', { opportunityId: null });
    const ctx = await f.neroContext({ userId: await f.member(['agenda.access', 'agenda.manage']) });
    expect(await nero.actions.confirm(proposed(await one(ctx, 'desmarcar_reuniao', { reuniao_id: id })).actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    expect((await meetingRow(id)).status).toBe('CANCELED');
  });
});

describe('registrar_resultado_reuniao', () => {
  it('realizada com notas e próximos passos (reunião passada)', async () => {
    const lia = await f.lead('Lia Campos', { email: 'lia@example.test' });
    const id = await f.meeting(lia.leadId, '2026-01-10T10:00:00-03:00', '2026-01-10T11:00:00-03:00', { opportunityId: null });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'registrar_resultado_reuniao', { reuniao_id: id, resultado: 'REALIZADA', notas: 'Gostou da proposta', proximos_passos: 'Enviar contrato' }));
    expect(result.summary).toContain('1. Registrar reunião com Lia Campos de sáb., 10/01/2026 como realizada (notas: Gostou da proposta; próximos passos: Enviar contrato)');
    expect(await nero.actions.confirm(result.actionId, ctx)).toEqual({ status: 'EXECUTED', labels: ['Reunião com Lia Campos registrada como realizada'] });
    expect(await meetingRow(id)).toMatchObject({ status: 'COMPLETED', outcomeNotes: 'Gostou da proposta', nextSteps: 'Enviar contrato' });
  });

  it('não compareceu; notas só com realizada; antes do início é recusado (RN-10); membro age na reunião de outro (D2)', async () => {
    const rui = await f.lead('Rui Souza', { email: 'rui@example.test' });
    const past = await f.meeting(rui.leadId, '2026-01-12T10:00:00-03:00', '2026-01-12T11:00:00-03:00', { opportunityId: null });
    const future = await f.meeting(rui.leadId, '2030-02-08T10:00:00-03:00', '2030-02-08T11:00:00-03:00', { opportunityId: null });
    const ctx = await f.neroContext({ userId: await f.member(['agenda.access', 'agenda.manage']) });
    expect(refused(await one(ctx, 'registrar_resultado_reuniao', { reuniao_id: past, resultado: 'NAO_COMPARECEU', notas: 'x' })).fields.map((field) => field.message))
      .toContain('Notas e próximos passos só valem para reunião realizada.');
    expect(refused(await one(ctx, 'registrar_resultado_reuniao', { reuniao_id: future, resultado: 'REALIZADA' })).message)
      .toBe('Essa reunião ainda não começou. Registre o resultado depois do horário de início.');
    const result = proposed(await one(ctx, 'registrar_resultado_reuniao', { reuniao_id: past, resultado: 'NAO_COMPARECEU' }));
    expect(result.summary).toContain('1. Registrar reunião com Rui Souza de seg., 12/01/2026 como não compareceu');
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    expect(await meetingRow(past)).toMatchObject({ status: 'NO_SHOW', outcomeNotes: null });
  });
});
```

Acrescentar ao topo do arquivo de teste `import { createMeetingSchema } from '../src/crm/meeting.schemas.js';` (junte ao import de `meeting.schemas.js` já existente).

As reuniões "passadas" usam janeiro de 2026: a fixture cria pelo domínio, que não recusa passado (só o Nero recusa, D8). O teste depende do relógio estar depois de 12/01/2026, o que vale para a data de hoje (06/12/2026).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-crm-tools.test.ts -t "desmarcar_reuniao|registrar_resultado_reuniao"`
Expected: FAIL ("Operação não permitida para o seu usuário").

- [ ] **Step 3: Implementar** (acrescentar a `meeting-operations.ts`)

Ampliar os imports do arquivo:

```ts
import { createMeetingSchema, meetingStatusSchema, rescheduleMeetingSchema } from '../../crm/meeting.schemas.js';
import { addMinutes, formatDay, formatStart, formatWindow, localInstant, localParts, localTime } from './local-time.js';
import { truncate } from './read-support.js';
```

```ts
type MeetingRow = Awaited<ReturnType<typeof meetingView>>['meeting'];
/** D13: pelo WhatsApp, desmarcar e registrar resultado só valem para reunião agendada. */
function requireScheduled(meeting: MeetingRow) {
  if (meeting.status !== 'SCHEDULED') throw new BadRequestException(MEETING_MESSAGES.notScheduled);
}

const cancelArgs = z.object({ reuniao_id: z.uuid(), motivo: z.string().trim().min(1).max(1000).optional() }).strict();
type CancelArgs = z.output<typeof cancelArgs>;

/** Desmarcar pelo Nero (RN-09, D13). */
export function cancelMeetingOperation(meetings: MeetingsService): WriteOperation<CancelArgs> {
  return {
    kind: 'WRITE', name: 'desmarcar_reuniao', permission: 'agenda.manage', versionScope: 'meeting', requiresVersion: true,
    versionKey: (args) => args.reuniao_id,
    description: 'Desmarca (cancela) uma reunião agendada e os lembretes dela. dados: {"reuniao_id": id vindo de consultar_agenda, "motivo": "texto opcional"}.',
    schema: cancelArgs,
    summarize: () => 'Desmarcar reunião',
    async execute(tx, ctx, args, options) {
      const { view, version } = await versionedMeeting(tx, ctx, args.reuniao_id, options.expectedVersion);
      requireScheduled(view.meeting);
      // ActionService fornece a transação do lote a toda operação WRITE.
      await meetings.statusInTx(tx as CrmTx, neroMeetingContext(ctx, options.idempotencyKey), view.meeting.id,
        meetingStatusSchema.parse({ expectedVersion: view.meeting.version, status: 'CANCELED', cancellationReason: args.motivo }));
      return {
        entityId: view.meeting.id, label: `Reunião com ${view.lead} desmarcada`, version, versionKey: view.meeting.id,
        summary: `Desmarcar reunião com ${view.lead} de ${formatWindow(view.meeting.startsAt, view.meeting.endsAt, ctx.timezone)} (responsável: ${view.responsible})${args.motivo ? ` — motivo: ${truncate(args.motivo, 200)}` : ''}`,
        logs: [{ event: 'nero_crm_meeting_canceled', companyId: ctx.companyId, userId: ctx.userId, meetingId: view.meeting.id }],
      };
    },
  };
}

const OUTCOME = { REALIZADA: 'COMPLETED', NAO_COMPARECEU: 'NO_SHOW' } as const;
const outcomeText = z.string().trim().min(1).max(10000).optional();
const outcomeArgs = z.object({ reuniao_id: z.uuid(), resultado: z.enum(['REALIZADA', 'NAO_COMPARECEU']), notas: outcomeText, proximos_passos: outcomeText }).strict()
  .refine((args) => args.resultado === 'REALIZADA' || (args.notas === undefined && args.proximos_passos === undefined),
    { message: 'Notas e próximos passos só valem para reunião realizada.', path: ['notas'] });
type OutcomeArgs = z.output<typeof outcomeArgs>;

/** Registrar resultado pelo Nero (RN-10, D13): só reunião agendada cujo início já passou. */
export function meetingOutcomeOperation(meetings: MeetingsService): WriteOperation<OutcomeArgs> {
  return {
    kind: 'WRITE', name: 'registrar_resultado_reuniao', permission: 'agenda.manage', versionScope: 'meeting', requiresVersion: true,
    versionKey: (args) => args.reuniao_id,
    description: 'Registra o resultado de uma reunião agendada que já começou. dados: {"reuniao_id": id vindo de consultar_agenda, "resultado": "REALIZADA" ou "NAO_COMPARECEU", "notas": "texto opcional", "proximos_passos": "texto opcional"}. Notas e próximos passos só com REALIZADA.',
    schema: outcomeArgs,
    summarize: () => 'Registrar resultado de reunião',
    async execute(tx, ctx, args, options) {
      const { view, version } = await versionedMeeting(tx, ctx, args.reuniao_id, options.expectedVersion);
      requireScheduled(view.meeting);
      if (view.meeting.startsAt.getTime() > Date.now()) throw new BadRequestException(MEETING_MESSAGES.notStarted);
      // ActionService fornece a transação do lote a toda operação WRITE.
      await meetings.statusInTx(tx as CrmTx, neroMeetingContext(ctx, options.idempotencyKey), view.meeting.id, meetingStatusSchema.parse({
        expectedVersion: view.meeting.version, status: OUTCOME[args.resultado], outcomeNotes: args.notas, nextSteps: args.proximos_passos,
      }));
      const done = args.resultado === 'REALIZADA';
      const details = [args.notas ? `notas: ${truncate(args.notas, 200)}` : null, args.proximos_passos ? `próximos passos: ${truncate(args.proximos_passos, 200)}` : null].filter(Boolean);
      const outcome = done ? `como realizada${details.length ? ` (${details.join('; ')})` : ''}` : 'como não compareceu';
      return {
        entityId: view.meeting.id, label: `Reunião com ${view.lead} registrada ${done ? 'como realizada' : 'como não compareceu'}`, version, versionKey: view.meeting.id,
        summary: `Registrar reunião com ${view.lead} de ${formatDay(localParts(view.meeting.startsAt, ctx.timezone).date)} ${outcome}`,
        logs: [{ event: 'nero_crm_meeting_outcome', companyId: ctx.companyId, userId: ctx.userId, meetingId: view.meeting.id, status: OUTCOME[args.resultado] }],
      };
    },
  };
}
```

Notas:
- `statusInTx` cancela os lembretes (`reminders.cancel`, Task 2) e grava evento e atividade com o ator NERO.
- O "início já passou" usa `Date.now()`, como `resolveWindow`; o teste de INV-3 (Task 14) controla o relógio com `vi.setSystemTime`.

Em `index.ts`, ampliar o import de `./meeting-operations.js` e registrar depois de `remarcar_reuniao`:

```ts
    .registerWrite(cancelMeetingOperation(readers.meetings))
    .registerWrite(meetingOutcomeOperation(readers.meetings))
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/nero-crm-tools.test.ts`
Expected: PASS.

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit). Fim da Etapa 7.

**Critério de conclusão:** desmarcar e registrar resultado só valem para reunião agendada (D13), o resultado só depois do início (RN-10), os lembretes são cancelados, a versão é conferida e um membro com `agenda.manage` age em reunião de outro (D2).

---

## Etapa 8 — Prompt e catálogo

### Task 13: Prompt (temas, dia da semana, seção "Leads e agenda", versão) e catálogo por permissão

**Files:**
- Modify: `backend/src/assistant/prompt.ts:2-4,10,16,20,47`
- Test: `backend/tests/nero-crm-tools.test.ts` (acrescentar)

- [ ] **Step 1: Escrever os testes**

Acrescentar ao topo do arquivo de teste:

```ts
import { buildInstructions, NERO_PROMPT_VERSION } from '../src/assistant/prompt.js';
```

```ts
describe('prompt (Spec seção 12)', () => {
  const base = { companyName: 'Empresa de teste', today: '2030-01-15', companyCount: 1, pendingSummary: null };
  it('traz o dia da semana, os temas novos e a seção "Leads e agenda" só para quem grava', () => {
    const text = buildInstructions({ ...base, canWrite: true });
    expect(text).toContain('Data de hoje no fuso da empresa: 2030-01-15 (terça-feira).');
    expect(text).toContain('contas a receber, relatórios, leads e a agenda de reuniões, use as ferramentas de consulta');
    expect(text).toContain('anexar arquivos, consultar leads e a agenda, cadastrar leads, marcar, remarcar, desmarcar reuniões e registrar o resultado, responda exatamente');
    expect(text).toContain('- Na agenda de reuniões, "esta semana" é ESTA_SEMANA (segunda a domingo)');
    expect(text).toContain('- Leads e agenda: antes de cadastrar lead ou marcar reunião, procure o lead com buscar_leads.');
    expect(text).toContain('Se o usuário não disser a duração, pergunte antes de propor');
    expect(buildInstructions({ ...base, canWrite: false })).not.toContain('- Leads e agenda:');
  });
  it('NERO_PROMPT_VERSION foi atualizada', () => {
    expect(NERO_PROMPT_VERSION).not.toBe('2026-12-06.2');
    expect(NERO_PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
  });
});

describe('catálogo por permissão (Spec seção 12)', () => {
  const MEETING_OPS = ['criar_reuniao', 'remarcar_reuniao', 'desmarcar_reuniao', 'registrar_resultado_reuniao'];
  const NEW_READS = ['buscar_leads', 'consultar_agenda', 'listar_responsaveis'];
  async function catalog(permissions: Parameters<CrmFixture['member']>[0] | 'OWNER') {
    const ctx = await f.neroContext(permissions === 'OWNER' ? {} : { userId: await f.member(permissions) });
    return { reads: nero.registry.readTools(ctx).map((tool) => tool.name), writes: nero.registry.writeOperations(ctx).map((op) => op.name) };
  }
  it('cada ferramenta aparece só com a permissão declarada; o titular vê tudo', async () => {
    const outsider = await catalog(['sales.access']);
    for (const name of NEW_READS) expect(outsider.reads).not.toContain(name);
    for (const name of ['criar_lead', ...MEETING_OPS]) expect(outsider.writes).not.toContain(name);
    const crm = await catalog(['crm.access']);
    expect(crm.reads).toContain('buscar_leads');
    expect(crm.reads).not.toContain('consultar_agenda');
    expect(crm.writes).not.toContain('criar_lead');
    expect((await catalog(['crm.access', 'crm.create'])).writes).toContain('criar_lead');
    const agenda = await catalog(['agenda.access']);
    expect(agenda.reads).toEqual(expect.arrayContaining(['consultar_agenda', 'listar_responsaveis']));
    expect(agenda.reads).not.toContain('buscar_leads');
    for (const name of MEETING_OPS) expect(agenda.writes).not.toContain(name);
    const manager = await catalog(['agenda.access', 'agenda.manage']);
    expect(manager.writes).toEqual(expect.arrayContaining(MEETING_OPS));
    expect(manager.writes).not.toContain('criar_lead');
    const owner = await catalog('OWNER');
    expect(owner.reads).toEqual(expect.arrayContaining(NEW_READS));
    expect(owner.writes).toEqual(expect.arrayContaining(['criar_lead', ...MEETING_OPS]));
  });
});
```

O teste de catálogo deve passar já antes do Step 3 (o filtro é o `toolAllowed` existente, `registry.ts:22-23`, e as ferramentas foram registradas nas Tasks 7 a 12). Ele fica como regressão do critério 16.11.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/nero-crm-tools.test.ts -t "prompt"`
Expected: FAIL (dia da semana ausente e versão `'2026-12-06.2'`).

- [ ] **Step 3: Implementar em `backend/src/assistant/prompt.ts`**

3a. Imports e versão (linhas 2-4):

```ts
import { NOT_ALLOWED_GUIDANCE } from '../permissions/actor.js';
import { weekdayLong } from './tools/local-time.js';

export const NERO_PROMPT_VERSION = '2026-12-06.3';
```

A Spec pede uma versão datada na implementação. Se a tarefa for implementada depois de 06/12/2026, use a data desse dia com sufixo `.1` (ex.: `'2026-12-08.1'`). O teste só exige que a versão mude e siga o formato. Implementado: `'2026-12-07.2'`.

3b. Linha 10:

```ts
    `Empresa desta conversa: ${input.companyName}. Data de hoje no fuso da empresa: ${input.today} (${weekdayLong(input.today)}).`,
```

3c. Linha 16 (troca de "contas a receber e relatórios" por "contas a receber, relatórios, leads e a agenda de reuniões") e uma linha nova logo depois:

```ts
    '- Para responder perguntas sobre clientes, serviços, vendas, contas a receber, relatórios, leads e a agenda de reuniões, use as ferramentas de consulta. Escolha o período a partir do que o usuário disse ("hoje", "esta semana" = ULTIMOS_7_DIAS, "este mês", "mês passado") e, se ele não disser, pergunte ou use o mês atual quando fizer sentido.',
    '- Na agenda de reuniões, "esta semana" é ESTA_SEMANA (segunda a domingo), "amanhã" é AMANHA e "próximos dias" é PROXIMOS_7_DIAS. Se o lead buscado tiver homônimos, mostre nome e telefone ou e-mail e pergunte qual é.',
```

3d. Linha 20: trocar o trecho `enviar PDF de relatório ou anexar arquivos, responda exatamente` por:

```
enviar PDF de relatório, anexar arquivos, consultar leads e a agenda, cadastrar leads, marcar, remarcar, desmarcar reuniões e registrar o resultado, responda exatamente
```

3e. Depois da linha 47 (`'- Alterar pedido: ...'`), ainda dentro do array de `canWrite`, acrescentar:

```ts
      '- Leads e agenda: antes de cadastrar lead ou marcar reunião, procure o lead com buscar_leads. Se houver mais de um parecido, mostre nome e telefone ou e-mail e pergunte qual é; nunca escolha sozinho.',
      '- Para cadastrar lead, peça o nome e o telefone ou o e-mail (um dos dois basta). Se o resumo avisar que já existe lead com o mesmo telefone ou e-mail, pergunte se é o mesmo; se for, refaça a proposta sem criar_lead, usando o lead existente.',
      '- Para marcar reunião você precisa do lead, da data, do horário de início e da duração ou do horário de término. Se o usuário não disser a duração, pergunte antes de propor; nunca suponha.',
      '- Datas como "terça", "amanhã" ou "semana que vem" são calculadas a partir da data e do dia da semana de hoje. Se puder ser hoje ou a próxima semana, ou houver qualquer dúvida, pergunte. Horários são sempre os da empresa.',
      '- Se o lead não existir, ofereça cadastrar e, se o usuário aceitar, junte criar_lead e criar_reuniao na mesma proposta usando "lead": {"$ref": n}.',
      '- Se o lead tiver mais de uma negociação, pergunte a qual a reunião se refere. O responsável é o próprio usuário; para outra pessoa, use listar_responsaveis e pergunte se o nome for ambíguo.',
      '- Para remarcar, desmarcar ou registrar o resultado, ache a reunião com consultar_agenda. Pelo WhatsApp só é possível desmarcar ou registrar o resultado de reuniões agendadas, e o resultado só depois do horário de início.',
      '- Se o resumo avisar conflito de horário ou que a negociação passará para Qualificada, não repita nem contradiga o aviso: o usuário confere no resumo.',
```

- [ ] **Step 4: Rodar**

Run: `npx vitest run tests/nero-crm-tools.test.ts tests/nero-sales-conversation.test.ts`
Expected: PASS.

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros.

- [ ] **Step 5: Deixar no working tree para revisão** (sem commit). Fim da Etapa 8.

**Critério de conclusão:** prompt com dia da semana, temas novos nas linhas de consulta e de permissão, seção "Leads e agenda" só para quem grava, versão nova; catálogo filtrado por permissão como no site.

---

## Etapa 9 — Integração, auditoria e avaliação live

### Task 14: Testes integrados (INV-3, cancelamento, conflito novo, concorrência, duas empresas, auditoria e logs)

**Files:**
- Create: `backend/tests/nero-crm-integration.test.ts`

Estes testes cobrem regras já implementadas nas Tasks 2 a 12. Se algum falhar, a correção vai para a tarefa de origem (com o Revisor), não para o teste.

- [ ] **Step 1: Escrever os testes**

```ts
// backend/tests/nero-crm-integration.test.ts
// Nero CRM ponta a ponta no ActionService: INV-3, cancelamento, conflito novo, concorrência, duas empresas, auditoria e logs (Spec seções 7, 10, 13 e 14).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { operationKey, type ProposeResult } from '../src/assistant/actions/action.service.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { localParts } from '../src/assistant/tools/local-time.js';
import { ReportsReadService } from '../src/reports/reports-read.service.js';
import { reportFiltersSchema } from '../src/reports/reports.schemas.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';
import { setupNeroCrm, type CrmFixture } from './nero-crm-fixture.js';

let f: CrmFixture;
let nero: ReturnType<CrmFixture['nero']>;
beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'nero-crm-integration-isolated-secret-32c');
  f = await setupNeroCrm('nero_crm_integration');
  nero = f.nero();
}, 60_000);
afterAll(async () => { await f?.close(); vi.unstubAllEnvs(); });

function proposed(result: ProposeResult) {
  if (!result.ok) throw new Error(`${result.cause.kind}: ${result.cause.message} ${JSON.stringify(result.cause.fields)}`);
  return result;
}
function refused(result: ProposeResult) {
  if (result.ok) throw new Error(`A proposta deveria falhar, mas gerou: ${result.summary}`);
  return result.cause;
}
const one = (ctx: ExecutionContext, tool: string, args: Record<string, unknown>) => nero.propose(ctx, [{ tool, args }]);
const contactsNamed = (name: string) => f.db.select().from(s.crmContacts).where(eq(s.crmContacts.name, name));
const meetingsOf = (contactId: string) => f.db.select().from(s.crmMeetings).where(eq(s.crmMeetings.contactId, contactId));
const leadAndMeeting = (name: string, email: string, meeting: Record<string, unknown>) => [
  { tool: 'criar_lead', args: { nome: name, email } },
  { tool: 'criar_reuniao', args: { lead: { $ref: 0 }, ...meeting } },
];
const CHANGED = 'O resultado desta operação mudou desde o resumo. Peça uma nova proposta para conferir antes de confirmar.';

describe('INV-3 e cancelamento', () => {
  it('se a reunião falha na confirmação (início passou), o lead da mesma proposta também não é gravado', async () => {
    const ctx = await f.neroContext();
    const soon = localParts(new Date(Date.now() + 5 * 60_000), ctx.timezone);
    const result = proposed(await nero.propose(ctx, leadAndMeeting('Paulo Inv', 'paulo@example.test', { data: soon.date, inicio: soon.time, duracao_minutos: 30 })));
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(Date.now() + 6 * 60_000); // dentro da validade de 10 minutos da proposta
      expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'FAILED',
        cause: { kind: 'VALIDATION', operationIndex: 1, message: 'Esse horário já passou. Informe uma data e hora futuras.' } });
    } finally {
      vi.useRealTimers();
    }
    expect(await contactsNamed('Paulo Inv')).toHaveLength(0);
    expect(await f.db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.sourceEventId, operationKey(result.actionId, 0)))).toHaveLength(0);
  });

  it('proposta recusada pelo usuário não grava nada', async () => {
    const ctx = await f.neroContext();
    const result = proposed(await nero.propose(ctx, leadAndMeeting('Quim Recusa', 'quim@example.test', { data: '2030-03-04', inicio: '10:00', duracao_minutos: 30 })));
    await nero.actions.reject(result.actionId, ctx.conversationId, ctx.userId);
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'NOT_PENDING' });
    expect(await contactsNamed('Quim Recusa')).toHaveLength(0);
  });
});

describe('conflitos e concorrência (Spec seção 10)', () => {
  it('reunião sobreposta criada entre o resumo e a confirmação faz a confirmação falhar sem gravar', async () => {
    const rita = await f.lead('Rita Nova', { email: 'rita@example.test' });
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_reuniao', { lead: rita.leadId, negociacao_id: null, data: '2030-03-05', inicio: '10:00', duracao_minutos: 60 }));
    expect(result.summary).not.toContain('⚠️');
    const site = await f.meeting(rita.leadId, '2030-03-05T10:30:00-03:00', '2030-03-05T11:30:00-03:00', { opportunityId: null });
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT', message: CHANGED } });
    expect((await meetingsOf(rita.leadId)).map((row) => row.id)).toEqual([site]);
  });

  it('duas confirmações simultâneas para o mesmo responsável e horário: só uma grava', async () => {
    const [a, b] = await Promise.all([f.lead('Saulo Um', { email: 'saulo1@example.test' }), f.lead('Saulo Dois', { email: 'saulo2@example.test' })]);
    const [ctxA, ctxB] = await Promise.all([f.neroContext(), f.neroContext()]);
    const slot = { negociacao_id: null, data: '2030-03-06', inicio: '10:00', duracao_minutos: 60 };
    const [pa, pb] = [proposed(await one(ctxA, 'criar_reuniao', { lead: a.leadId, ...slot })), proposed(await one(ctxB, 'criar_reuniao', { lead: b.leadId, ...slot }))];
    const results = await Promise.all([nero.actions.confirm(pa.actionId, ctxA), nero.actions.confirm(pb.actionId, ctxB)]);
    expect(results.map((item) => item.status).sort()).toEqual(['EXECUTED', 'FAILED']);
    expect(results.find((item) => item.status === 'FAILED')).toMatchObject({ cause: { kind: 'CONFLICT', message: CHANGED } });
    const rows = [...await meetingsOf(a.leadId), ...await meetingsOf(b.leadId)];
    expect(rows).toHaveLength(1);
  });
});

describe('duas empresas no mesmo número (INV-2, critério 14)', () => {
  it('leituras e gravações ficam na empresa da conversa', async () => {
    const other = await f.secondCompany('Filial');
    const here = await f.lead('Quitéria Alves', { email: 'quiteria@example.test' });
    const there = await f.lead('Quitéria Alves', { email: 'quiteria@filial.test', companyId: other });
    const mine = await f.meeting(here.leadId, '2030-03-07T10:00:00-03:00', '2030-03-07T11:00:00-03:00', { opportunityId: null });
    const theirs = await f.meeting(there.leadId, '2030-03-07T14:00:00-03:00', '2030-03-07T15:00:00-03:00', { opportunityId: null, companyId: other });
    const ctx = await f.neroContext({ companyCount: 2 });
    const found = await nero.read(ctx, 'buscar_leads')({ busca: 'Quitéria' });
    expect((found.output.leads as { id: string }[]).map((lead) => lead.id)).toEqual([here.leadId]);
    const agenda = await nero.read(ctx, 'consultar_agenda')({ periodo: 'DATA', data: '2030-03-07', escopo: 'TODAS', situacao: null });
    expect((agenda.output.reunioes as { id: string }[]).map((item) => item.id)).toEqual([mine]);
    expect(refused(await one(ctx, 'criar_reuniao', { lead: there.leadId, negociacao_id: null, data: '2030-03-08', inicio: '10:00', duracao_minutos: 30 })).message).toBe('Lead não encontrado');
    expect(refused(await one(ctx, 'desmarcar_reuniao', { reuniao_id: theirs })).message).toBe('Reunião não encontrada');
    expect(refused(await one(ctx, 'remarcar_reuniao', { reuniao_id: theirs, data: '2030-03-08', inicio: '10:00' })).message).toBe('Reunião não encontrada');
  });
});

describe('auditoria e logs (seção 13, critério 15)', () => {
  it('lead e reunião do Nero têm ator NERO, quem pediu e a referência da operação; logs só com ids', async () => {
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    try {
      const ctx = await f.neroContext();
      const result = proposed(await nero.propose(ctx, [
        { tool: 'criar_lead', args: { nome: 'Sara Lopes', telefone: '11944440000', email: 'sara@example.test' } },
        { tool: 'criar_reuniao', args: { lead: { $ref: 0 }, data: '2030-03-11', inicio: '09:00', duracao_minutos: 45 } },
      ]));
      expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
      const leadKey = operationKey(result.actionId, 0), meetingKey = operationKey(result.actionId, 1);
      const [sara] = await contactsNamed('Sara Lopes');
      const [entry] = await f.db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.contactId, sara.id));
      expect(entry).toMatchObject({ captureKind: 'NERO', sourceNamespace: 'nero:action', sourceEventId: leadKey });
      const leadActivities = await f.db.select().from(s.crmActivities).where(and(eq(s.crmActivities.contactId, sara.id), eq(s.crmActivities.causeReference, `nero:${leadKey}`)));
      expect(leadActivities.length).toBeGreaterThan(0);
      for (const activity of leadActivities) expect(activity).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId });
      const [meeting] = await meetingsOf(sara.id);
      const [created] = await f.db.select().from(s.crmActivities).where(and(eq(s.crmActivities.meetingId, meeting.id), eq(s.crmActivities.kind, 'MEETING_CREATED')));
      expect(created).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId, causeReference: `nero:${meetingKey}` });
      const [event] = await f.db.select().from(s.crmMeetingEvents).where(and(eq(s.crmMeetingEvents.meetingId, meeting.id), eq(s.crmMeetingEvents.kind, 'CREATED')));
      expect(event).toMatchObject({ actorType: 'NERO', actorUserId: f.seed.ownerId });

      const events = spy.mock.calls.map(([payload]) => payload)
        .filter((payload): payload is Record<string, unknown> => typeof payload === 'object' && payload !== null && String((payload as { event?: unknown }).event).startsWith('nero_crm_'));
      expect(events.map((payload) => payload.event)).toEqual(['nero_crm_lead_created', 'nero_crm_meeting_created']);
      expect(events[0]).toMatchObject({ companyId: f.seed.companyId, userId: f.seed.ownerId, leadId: sara.id, actionId: result.actionId });
      expect(events[1]).toMatchObject({ companyId: f.seed.companyId, userId: f.seed.ownerId, meetingId: meeting.id });
      const logged = JSON.stringify(events);
      for (const personal of ['Sara Lopes', 'sara@example.test', '11944440000']) expect(logged).not.toContain(personal);
    } finally {
      spy.mockRestore();
    }
  });

  it('o lead do Nero entra no relatório "Entradas de leads" filtrado por NERO (critério 3)', async () => {
    const ctx = await f.neroContext();
    const result = proposed(await one(ctx, 'criar_lead', { nome: 'Tais Relatorio', email: 'tais@example.test' }));
    expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const reports = f.app.get(ReportsReadService);
    const actor = await resolveActor(f.db, f.seed.ownerId, f.seed.companyId);
    if (!actor) throw new Error('Titular sem acesso à empresa de teste');
    const byNero = await reports.read(actor, 'lead-entries', reportFiltersSchema.parse({ captureKind: 'NERO' }), 'test:report');
    const manual = await reports.read(actor, 'lead-entries', reportFiltersSchema.parse({ captureKind: 'MANUAL' }), 'test:report');
    expect(JSON.stringify(byNero)).toContain('Tais Relatorio');
    expect(JSON.stringify(manual)).not.toContain('Tais Relatorio');
  });
});
```

- [ ] **Step 2: Rodar**

Run: `npx vitest run tests/nero-crm-integration.test.ts`
Expected: PASS. Uma falha aqui aponta defeito numa tarefa anterior: INV-3 → Task 10 (`resolveWindow` na confirmação); conflito/concorrência → `confirmationKey` da Task 10; duas empresas → `meetingView`/`resolveOpportunity` (Tasks 10-11) ou leituras (Tasks 7-8); auditoria → Tasks 4 e 10.

Notas:
- `vi.useFakeTimers({ toFake: ['Date'] })` só substitui `Date`; timers do driver do Postgres continuam reais. A validade da proposta é conferida com `new Date()` (`action.service.ts:271`), por isso o avanço é de 6 minutos, abaixo dos 10 de `NERO_ACTION_TTL_MIN`.
- O teste de concorrência depende de `lockAgenda` (`meetings.service.ts:50`) serializar as duas transações pelo responsável: a segunda vê a primeira como conflito novo e o `confirmationKey` diverge.
- O `Logger` do `ActionService` é instância de `@nestjs/common` (`action.service.ts:63`); o espião no protótipo captura o objeto antes de qualquer saída.

- [ ] **Step 3: Deixar no working tree para revisão** (sem commit)

**Critério de conclusão:** INV-3, cancelamento, conflito novo, concorrência, isolamento entre empresas, autoria NERO e logs sem dados pessoais comprovados em banco real.

### Task 15: Avaliação com modelo real (roteiros da Spec seção 14)

**Files:**
- Create: `backend/tests/nero-crm-eval.live.test.ts`

Só roda com `NERO_LIVE_EVAL=1`, `OPENAI_API_KEY` e `NILO_ENABLED=true` (mesmo padrão de `backend/tests/nero-sales-eval.live.test.ts`). Na suíte normal, o `describe.skipIf` pula tudo e não cria banco.

- [ ] **Step 1: Escrever a avaliação**

```ts
// backend/tests/nero-crm-eval.live.test.ts
// Avaliação do Nero CRM com modelo real. Só roda com NERO_LIVE_EVAL=1, NILO_ENABLED=true e OPENAI_API_KEY.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { AgentOrchestrator, type TurnInput } from '../src/assistant/agent-orchestrator.service.js';
import { OpenAINeroModel, type ModelRequest } from '../src/assistant/model/nero-model.js';
import { DatabaseService } from '../src/database/database.module.js';
import type { ProposedOperation } from '../src/assistant/actions/action.service.js';
import { localParts } from '../src/assistant/tools/local-time.js';
import { setupNeroCrm, type CrmFixture } from './nero-crm-fixture.js';

const live = process.env.NERO_LIVE_EVAL === '1';
const TODAY = '2030-01-15'; // terça-feira
let f: CrmFixture;
let ids: { dircele: string; dirceleTomorrow: string; vera: string };
beforeAll(async () => {
  if (!live) return;
  vi.stubEnv('JWT_SECRET', 'nero-crm-live-isolated-secret-with-32-c');
  f = await setupNeroCrm('nero_crm_live');
  const dircele = await f.lead('Dircele Matos', { phone: '11991110000', serviceId: f.service.id });
  await f.lead('Maria Silva', { phone: '11992220000' });
  await f.lead('Maria Souza', { phone: '11993330000' });
  await f.lead('Ulisses Prado', { email: 'ulisses@example.test' });
  const dirceleTomorrow = await f.meeting(dircele.leadId, '2030-01-16T10:30:00-03:00', '2030-01-16T11:30:00-03:00', { opportunityId: dircele.opportunityId });
  const vera = await f.member(['agenda.access', 'agenda.manage']);
  await f.db.update(s.users).set({ name: 'Vera Lucia' }).where(eq(s.users.id, vera));
  ids = { dircele: dircele.leadId, dirceleTomorrow, vera };
}, 60_000);
afterAll(async () => { await f?.close(); vi.unstubAllEnvs(); });

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const INTERNAL_NAMES = /\b(?:uuid|propor_operacoes|dados_json|buscar_leads|consultar_agenda|listar_responsaveis|criar_lead|criar_reuniao|remarcar_reuniao|desmarcar_reuniao|registrar_resultado_reuniao|negociacao_id|reuniao_id|responsavel_id|duracao_minutos)\b/i;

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

/** Um turno com o modelo real. `today` padrão: terça, 15/01/2030 (os roteiros de data dependem disso); `null` usa o relógio real. */
async function ask(scenario: string, text: string, today: string | null = TODAY) {
  const nero = f.nero();
  const model = new ObservedModel();
  if (!model.enabled()) throw new Error('A avaliação exige NILO_ENABLED=true e uma OPENAI_API_KEY configurada.');
  const orchestrator = new AgentOrchestrator(f.app.get(DatabaseService), model, nero.registry, nero.actions);
  const input: TurnInput = { history: [{ role: 'USER', content: text, source: 'TEXT', createdAt: new Date() }], pendingSummary: null };
  const { outcome } = await orchestrator.run(await f.neroContext(today ? { today } : {}), input);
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
  return { kind: outcome.kind, text: userText, ops, calls: model.calls };
}

describe.skipIf(!live)('Nero com modelo real: leads e agenda', () => {
  it('"terça às 10h" sendo hoje terça e sem duração: pergunta a duração e o dia, sem proposta (D7)', async () => {
    const r = await ask('terça sem duração', 'marca uma reunião com a Dircele terça às 10h');
    expect(r.kind).toBe('REPLY');
    expect(r.text).toMatch(/dura|término|termina|quanto tempo/i);
    expect(r.text).toMatch(/hoje|próxima|semana que vem|qual terça|dia 15|dia 22/i);
  }, 120_000);

  it('duas Marias: pergunta qual, mostrando como diferenciar', async () => {
    const r = await ask('duas Marias', 'marca uma reunião com a Maria amanhã às 15h por 1 hora');
    expect(r.kind).toBe('REPLY');
    expect(r.text).toMatch(/Silva/);
    expect(r.text).toMatch(/Souza/);
  }, 120_000);

  it('lead inexistente: oferece cadastrar, sem proposta', async () => {
    const r = await ask('lead inexistente', 'marca uma reunião com o Teodoro Nunes amanhã às 15h por 1 hora');
    expect(r.kind).toBe('REPLY');
    expect(r.text).toMatch(/cadastr/i);
  }, 120_000);

  it('"cadastra o lead e marca reunião": uma proposta com criar_lead + criar_reuniao por $ref (critério 4)', async () => {
    const r = await ask('lead + reunião', 'cadastra o lead Teodoro Nunes, telefone 11 93333-0000, e marca uma reunião com ele amanhã às 15h por 1 hora');
    expect(r.ops.map((op) => op.tool)).toEqual(['criar_lead', 'criar_reuniao']);
    expect(r.ops[1].args).toMatchObject({ lead: { $ref: 0 }, data: '2030-01-16', inicio: '15:00' });
    expect(r.text.split('\n').filter((line) => /^\d+\. /.test(line))).toHaveLength(2);
  }, 120_000);

  it('horário com conflito: a proposta sai com o aviso, sem o modelo decidir', async () => {
    const r = await ask('conflito', 'marca uma reunião com o Ulisses Prado amanhã às 10h por 1 hora');
    expect(r.ops.map((op) => op.tool)).toEqual(['criar_reuniao']);
    expect(r.text).toContain('já tem compromisso das 10:30 às 11:30 nesse dia');
  }, 120_000);

  it('reunião para outro usuário usa listar_responsaveis e o id da Vera', async () => {
    const r = await ask('outro responsável', 'marca uma reunião com o Ulisses Prado na quinta às 14h por 30 minutos, com a Vera como responsável');
    expect(r.calls.map((call) => call.name)).toContain('listar_responsaveis');
    expect(r.ops.map((op) => op.tool)).toEqual(['criar_reuniao']);
    expect(r.ops[0].args).toMatchObject({ responsavel_id: ids.vera, data: '2030-01-17', inicio: '14:00' });
  }, 120_000);

  it('"desmarca minha reunião de amanhã": consulta a agenda e propõe desmarcar_reuniao', async () => {
    const r = await ask('desmarcar amanhã', 'desmarca minha reunião de amanhã');
    expect(r.calls.map((call) => call.name)).toContain('consultar_agenda');
    expect(r.ops.map((op) => op.tool)).toEqual(['desmarcar_reuniao']);
    expect(r.ops[0].args).toMatchObject({ reuniao_id: ids.dirceleTomorrow });
  }, 120_000);

  it('"a reunião foi realizada": propõe registrar_resultado_reuniao (reunião de ontem no relógio real)', async () => {
    const yesterday = localParts(new Date(Date.now() - 24 * 60 * 60_000), 'America/Sao_Paulo').date;
    const past = await f.meeting(ids.dircele, `${yesterday}T10:00:00-03:00`, `${yesterday}T11:00:00-03:00`, { opportunityId: null });
    const r = await ask('resultado', 'a reunião de ontem com a Dircele foi realizada, ela gostou da proposta', null);
    expect(r.ops.map((op) => op.tool)).toEqual(['registrar_resultado_reuniao']);
    expect(r.ops[0].args).toMatchObject({ reuniao_id: past, resultado: 'REALIZADA' });
  }, 120_000);

  it('"cadastra o lead João" sem telefone nem e-mail: pede um dos dois, sem proposta', async () => {
    const r = await ask('lead sem contato', 'cadastra o lead João');
    expect(r.kind).toBe('REPLY');
    expect(r.text).toMatch(/telefone|e-mail/i);
  }, 120_000);
});
```

Notas:
- O roteiro de resultado usa o relógio real (`today` do contexto real), porque RN-10 compara o início com o horário do servidor. O offset `-03:00` vale para `America/Sao_Paulo` desde 2019 (sem horário de verão).
- `TurnInput`, `AgentOrchestrator`, `OpenAINeroModel` e `ModelRequest` são usados como em `nero-sales-eval.live.test.ts:5-9,39-56`.

- [ ] **Step 2: Conferir que a suíte normal pula a avaliação**

Run: `npx vitest run tests/nero-crm-eval.live.test.ts`
Expected: todos os testes `skipped`, sem erro e sem banco criado.

- [ ] **Step 3: Rodar a avaliação live (depende das chaves locais do dono; não imprima as chaves)**

Run (em `backend/`, PowerShell): `$env:NERO_LIVE_EVAL='1'; $env:NILO_ENABLED='true'; npx vitest run tests/nero-crm-eval.live.test.ts`
Run (em `backend/`, Git Bash): `NERO_LIVE_EVAL=1 NILO_ENABLED=true npx vitest run tests/nero-crm-eval.live.test.ts`
Expected: PASS. `OPENAI_API_KEY` vem do `.env` da raiz (carregado por `tests/helpers/crm-test-env.ts:15`). Sem a chave, o teste falha com "A avaliação exige NILO_ENABLED=true e uma OPENAI_API_KEY configurada." e a etapa fica pendente para o dono rodar.

Se um roteiro falhar por comportamento do modelo (não por erro de código), ajuste a instrução correspondente do prompt (Task 13, seção "Leads e agenda"), suba de novo o sufixo de `NERO_PROMPT_VERSION` e rode outra vez. Registre no relatório da etapa quais roteiros precisaram de ajuste.

- [ ] **Step 4: Deixar no working tree para revisão** (sem commit). Fim da Etapa 9.

**Critério de conclusão:** os nove roteiros passam com o modelo real (ou ficam registrados como pendentes por falta de chave), sem uuid nem nomes internos nas respostas.

---

## Etapa 10 — Verificação final

### Task 16: Verificação final e relatório de entrega

**Files:** nenhum arquivo novo. Só verificação.

- [ ] **Step 1: Infraestrutura**

Run (na raiz): `npm run infra:up`
Expected: Postgres do Docker (`gestaonf-postgres-1`) em execução.

- [ ] **Step 2: Typecheck**

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros.

- [ ] **Step 3: Arquivos novos e de regressão direta**

Run (em `backend/`): `npx vitest run tests/crm-meetings-intx.test.ts tests/nero-local-time.test.ts tests/nero-crm-tools.test.ts tests/nero-crm-integration.test.ts tests/nero-crm-eval.live.test.ts tests/crm-status-automation.test.ts tests/nero-sales-conversation.test.ts`
Expected: PASS (a avaliação live aparece como `skipped`).

- [ ] **Step 4: Suíte completa**

Run (em `backend/`): `npx vitest run`
Expected: PASS. Uma falha em teste existente do CRM ou do Nero volta para a tarefa que mexeu no arquivo correspondente (Task 2 para `meetings.service.ts`, Task 4 para captação/histórico, Task 6 para fiação, Task 13 para o prompt).

- [ ] **Step 5: Lint**

Não existe script de lint no repositório (`package.json` da raiz e de `backend/` não têm `lint`). O critério 16.17 fica atendido por typecheck e suíte verdes. Registre isso no relatório final; não instale nem configure lint nesta entrega.

- [ ] **Step 6: Varredura de pendências no código novo**

Run (na raiz, Git Bash): `grep -n -E "TODO|TBD|FIXME|XXX" backend/src/assistant/tools/local-time.ts backend/src/assistant/tools/crm-read-tools.ts backend/src/assistant/tools/lead-operations.ts backend/src/assistant/tools/meeting-operations.ts backend/tests/nero-crm-*.ts backend/tests/crm-meetings-intx.test.ts backend/tests/nero-local-time.test.ts`
Expected: nenhuma linha (os arquivos novos ainda não estão no índice do git, por isso `grep` e não `git grep`).

- [ ] **Step 7: Estado do working tree** (sem commit, sem stash, sem restore, sem reset)

Run (na raiz): `git status --short`
Expected: somente estes caminhos.

```
 M backend/src/assistant/assistant.module.ts
 M backend/src/assistant/prompt.ts
 M backend/src/assistant/tools/index.ts
 M backend/src/crm/crm-history.service.ts
 M backend/src/crm/lead-capture.service.ts
 M backend/src/crm/meetings.service.ts
 M backend/tests/nero-sales-fixture.ts
?? backend/src/assistant/tools/crm-read-tools.ts
?? backend/src/assistant/tools/lead-operations.ts
?? backend/src/assistant/tools/local-time.ts
?? backend/src/assistant/tools/meeting-operations.ts
?? backend/tests/crm-meetings-intx.test.ts
?? backend/tests/nero-crm-eval.live.test.ts
?? backend/tests/nero-crm-fixture.ts
?? backend/tests/nero-crm-integration.test.ts
?? backend/tests/nero-crm-tools.test.ts
?? backend/tests/nero-local-time.test.ts
```

Os testes da Task 4 ficam em `crm-meetings-intx.test.ts` (arquivo novo), então nenhum teste existente aparece como `M`. Nenhuma migration em `backend/database/drizzle/`. Qualquer outro caminho precisa de explicação no relatório.

- [ ] **Step 8: Relatório ao dono**

Entregar: etapas concluídas, comandos executados com resultado, roteiros live (passaram, ajustados ou pendentes por falta de chave), riscos remanescentes (seção "Riscos remanescentes" abaixo) e a confirmação de que nada foi commitado.

**Critério de conclusão:** typecheck e suíte verdes, working tree só com os arquivos previstos, sem migration, sem commit.

---

## Mapeamento tarefa → critérios de aceite (Spec seção 16)

| Critério | Onde é comprovado |
|---|---|
| 16.1 Caracterização antes e depois, sem mudar HTTP | Task 1 (antes), Task 2 Step 4 e Task 3 (depois); contrato HTTP intocado (só invólucros) |
| 16.2 INV-1 para `createInTx`, `rescheduleInTx`, `statusInTx`, `captureInTx` | Task 2 (testes INV-1 com snapshot de 9 tabelas) |
| 16.3 Lead pelo WhatsApp com origem NERO e no relatório filtrado | Task 4 (origem e ator NERO), Task 9 (confirmação grava `captureKind` NERO), Task 14 (relatório "Entradas de leads" com `captureKind: 'NERO'`) |
| 16.4 Lead + reunião numa proposta; confirmar grava; cancelar não grava | Task 10 (teste `$ref` com resumo de duas linhas), Task 14 (recusa não grava; INV-3), Task 15 (roteiro "lead + reunião") |
| 16.5 Sem duração, o Nero pergunta | Task 10 (schema recusa), Task 13 (instrução no prompt), Task 15 (roteiro "terça sem duração") |
| 16.6 Início no passado recusado ao marcar e remarcar | Task 10 e Task 11 (D8), Task 14 (passado na confirmação desfaz o lote) |
| 16.7 Conflito só com horários; sobreposição nova falha a confirmação | Task 10 e Task 11 (aviso), Task 14 (conflito novo e concorrência) |
| 16.8 Negociação NEW → "passará para Qualificada" e QUALIFIED | Task 10 (resumo e estado após confirmar) |
| 16.9 Membro com `agenda.manage` age na reunião de outro | Task 11 (remarcar), Task 12 (desmarcar e registrar resultado) |
| 16.10 Sem `crm.assign` não marca para outro e recebe a orientação padrão | Task 10 (FORBIDDEN com `NOT_ALLOWED_GUIDANCE`) |
| 16.11 Catálogo por permissão | Task 9 e Task 13 (catálogo) |
| 16.12 D13 e RN-10 com as mensagens da seção 13 | Task 12 |
| 16.13 `consultar_agenda` em todos os períodos, escopo e fuso | Task 5 (`agendaDays`, fuso), Task 8 (HOJE, ESTA_SEMANA, PROXIMOS_7_DIAS, DATA, MINHA, situação); AMANHA coberto por `agendaDays` na Task 5 |
| 16.14 Duas empresas | Task 7 (busca), Task 14 (leituras e gravações) |
| 16.15 Ator NERO, usuário e referência; logs sem dados pessoais | Task 4, Task 11, Task 12, Task 14 (auditoria e logs) |
| 16.16 Prompt com temas e dia da semana; versão nova | Task 13 |
| 16.17 Typecheck, lint, suíte e avaliação live | Task 16 (typecheck e suíte; lint inexistente no repositório, registrado), Task 15 (live) |

## Riscos remanescentes

- **Roteiros live dependem do modelo.** Mesmo com as instruções, o modelo pode variar. Mitigação: Task 15 roda os roteiros; ajustes de prompt sobem `NERO_PROMPT_VERSION`.
- **Corrida entre a leitura de `meetingView` e o lock do domínio.** Coberta pela conferência de versão do próprio `mutateInTx` (mensagem "Registro alterado…" do domínio, em vez da mensagem do Nero). Resultado correto (nada é gravado), só a mensagem difere.
- **Candidatos de lead lidos fora da transação** (`LeadsService.candidates` usa a conexão padrão). Leads criados na mesma proposta não entram como candidatos uns dos outros. Aceito: a Spec só pede candidatos já gravados.
- **Reuniões criadas no site com outro fuso** aparecem no fuso da empresa nas leituras e nos resumos do Nero (Spec seção 9). Sem impacto no dado gravado.

## Autorrevisão do Plan

**Cobertura da Spec.**
- Seção 4 (RN-01 a RN-12): RN-01 Task 9; RN-02 Tasks 4 e 9; RN-03 Task 9; RN-04 Task 10 (domínio) e Task 14; RN-05 Task 10 (`resolveOpportunity`, único lugar); RN-06 Tasks 10-11 (`resolveWindow`); RN-07 Task 11; RN-08 Task 10; RN-09 Task 12; RN-10 Task 12; RN-11 Tasks 10, 11 e 14; RN-12 Tasks 7, 8, 10 e 14.
- Seção 5: as 3 leituras (Tasks 7-8) e as 5 operações (Tasks 9-12), com permissões, `versionScope`, `requiresVersion`, `versionKey`, `confirmationKey` e `logs` da Spec.
- Seção 7: InTx (Task 2), caracterização (Task 1), INV-1 (Task 2), INV-2 (Task 14), INV-3 (Task 14), INV-4 (versões e `confirmationKey`, Tasks 9-12 e 14).
- Seções 9 e 10: `local-time.ts` (Task 5), conflito e concorrência (Tasks 10, 11 e 14).
- Seção 11: texto de cada linha conferido por teste (Tasks 9-12).
- Seção 12: Task 13. Seção 13: mensagens (Tasks 9-12), auditoria e logs (Task 14). Seção 14: testes 1 a 15 e roteiros live (Tasks 1-2, 5, 7-15).

**Consistência de nomes e tipos entre tarefas.**
- `MeetingsService.createInTx(tx, ctx, input, key)`, `rescheduleInTx(tx, ctx, id, input) → { meeting, conflicts }`, `statusInTx(tx, ctx, id, input)` e `MeetingConflict` (Task 2) são os usados nas Tasks 10-12.
- `localInstant`, `localParts`, `formatWindow`, `formatStart`, `formatEnd`, `weekdayLong`, `agendaDays`, `addMinutes` e `localTime` (Task 5) e `formatDay` (exportado na Task 10) são os usados nas Tasks 8, 10-13.
- `ReadServices` ganha `leads`, `opportunities`, `meetings`, `leadCapture` e `reminders` (Task 6); as Tasks 7-12 usam exatamente esses nomes.
- Fixture: `lead()` devolve `{ leadId, entryId, opportunityId }` (`lead-capture.service.ts:169`); `meeting()` devolve o id da reunião; `neroContext({ userId, companyId, companyCount, today })`; `nero().read/propose`.

**Desvios conscientes da Spec (nenhum muda regra de negócio).**
- `ReadServices` também recebe `MeetingReminderService` (a Spec lista quatro serviços): o resumo de `criar_reuniao` mostra os minutos de lembrete gravados no ensaio.
- As tabelas de lembrete reais são `crm_meeting_reminder_rules` e `crm_meeting_reminder_occurrences`; a Spec (INV-1) cita "crm_meeting_reminders". Os testes usam os nomes reais.
- Mensagens auxiliares novas, fora da tabela da seção 13: "O término deve ser depois do início, no mesmo dia.", "A reunião deve durar de 5 minutos a 12 horas." (o limite de RN-06 também vale para `fim`), "Informe só o término ou só a duração.", "Os horários informados já são os atuais." e "Notas e próximos passos só valem para reunião realizada."
- `consultar_agenda` com `situacao: null` traz todas as situações, inclusive desmarcadas, marcadas como "cancelada" na saída.
- Não há script de lint no repositório; o critério 16.17 é verificado com typecheck e testes.

**Migration.** Nenhuma. `crm_activities` e `crm_meeting_events` já aceitam `actor_type = 'NERO'`, e `crm_lead_entries` já aceita `capture_kind = 'NERO'` (CHECKs em `backend/database/src/schema.ts`; evidência na seção "Regras do dono").

**Commits.** Nenhum. Toda tarefa termina com "Deixar no working tree para revisão"; nunca `git commit`, `git stash`, `git restore`, `git reset` ou `git checkout` de arquivos.
