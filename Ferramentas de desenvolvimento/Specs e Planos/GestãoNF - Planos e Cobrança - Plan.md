# GestãoNF Planos e Cobrança Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** cobrar R$ 249 por mês por empresa via Pix (Pix Automático Jornada 3 no Asaas, com reserva em Pix comum). A régua de vencimento, atraso, bloqueio (só leitura) e cancelamento segue a Spec. Todas as empresas existentes começam como Liberado.

**Architecture:** o módulo novo `backend/src/billing/` é a fonte única de datas (`billing-calendar.ts`) e de situação (`billing-standing.ts`), com funções puras. O banco garante as invariantes com índices parciais únicos, CHECKs e `FOR UPDATE`. Webhook e efeitos no Asaas passam por inbox e outbox processadas por workers. O acesso por empresa (operacional, só leitura ou travado) é aplicado no `CompanyGuard`, nos predicados de `account-policy.ts`, no Nero e nos workers. O frontend só renderiza o que a API devolve.

**Tech Stack:** NestJS 12 + Fastify, Drizzle 0.45 + PostgreSQL, Zod, Vitest, React 19 + Vite + TanStack Query, Playwright, lib `qrcode` (front), Asaas API v3.

**Spec aprovada (10/12/2026):** [[GestãoNF - Planos e Cobrança - Spec]] (`C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Planos e Cobrança - Spec.md`). Cada tarefa cita as RNs ou seções que cobre.

## Regras do Pedro (prevalecem sobre a skill)

- **NUNCA incluir passos de git commit, stash, reset ou restore. As alterações ficam no working tree.** Onde a skill pede commit, este plano diz "deixar no working tree".
- **Testes** seguem `ArquivosMD/procedimento-padrao-testes.md`: o arquivo de teste é temporário. Depois de executar e conferir, exclua o arquivo e os resultados (`test-results`, `coverage`, traces), mesmo quando o teste falhar, e mantenha as configurações.
  - **Exceção aprovada (Q1):** os testes de concorrência, equivalência e enforcement ficam **PERMANENTES**. Cada tarefa indica `[TEMPORÁRIO]` ou `[PERMANENTE]`.
- Texto em português, sem travessão.
- Segredos:
  - nunca registrar em log `ASAAS_API_KEY` nem `ASAAS_WEBHOOK_TOKEN`;
  - a chave de produção fica só no Railway;
  - qualquer ação no Neon de produção exige pedido explícito do Pedro;
  - o `.env` local aponta para o Postgres do Docker.

## Convenções de execução

- **Pré-requisito dos testes de backend:** Postgres local no ar (`npm run infra:up` na raiz). O `globalSetup` do Vitest (`backend/tests/rls/global-setup.ts`) cria os papéis mesmo para testes puros.
- **Teste avulso:** `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/<arquivo>.test.ts`.
- **Verificações globais por etapa:**
  - `npm run backend:typecheck` (raiz), saída sem erros;
  - `npm run backend:test`, com todos os testes passando.
- **Revisão:** cada etapa termina com o Revisor (conformidade e qualidade numa passagem). A etapa só avança com ✅ Aprovado.

## Etapas, escopo e dependências

| Etapa | Escopo | Depende de | Pontos de revisão |
|---|---|---|---|
| 0. Validação Asaas | scripts no scratchpad (nenhum arquivo no repo) | nada | itens 1 a 5 confirmados ou reserva acionada; nenhum segredo impresso |
| 1. Calendário e standing | backend, funções puras | nada | fuso SP sem depender do fuso do servidor; ordem de avaliação da Spec 5; nenhuma dependência nova |
| 2. Migration e modelo | backend e banco | 1 | constraints = invariantes da Spec 7; backfill EXEMPT; funções SQL; catálogo de RLS; nada destrutivo |
| 3. Enforcement de acesso | backend (inclui `packages/permissions`) | 2 | toda rota de escrita e download coberta; equivalência SQL × `planStanding`; LEGACY_DEV removido; helpers de teste |
| 4. Asaas, checkout, webhook, inbox, effects | backend | 0 (critério de saída ou reserva), 2, 3 | idempotência, concorrência, resultado incerto, token do webhook, `applyPayment` |
| 5. Jobs e reconciliação | backend (worker) | 4 | reentrância, relógio injetado, perdão, cancelamento, alertas |
| 6. Nero e workers | backend | 3 | Nero só leitura e travado; automatismos pausados; NFS-e em curso termina |
| 7. Frontend | frontend | 3 e 4 (contratos) | SessionGate, avisos, acessibilidade dos modais, polling, sem regra duplicada |
| 8. Implantação e roteiro manual | operação | todas | migration 0083 aplicada à mão antes do código; `BILLING_ENABLED=false` no primeiro deploy; webhook; variáveis; piloto só com pedido do Pedro |

As Etapas 1 a 3 não dependem do resultado da Etapa 0 e podem começar em paralelo a ela. A Etapa 4 só começa com o critério de saída da Etapa 0 cumprido ou com a reserva decidida.

## Mapa de arquivos

**Backend, criar (`backend/src/billing/`):**

| Arquivo | Responsabilidade | Etapa |
|---|---|---|
| `billing-calendar.ts` | datas da cobrança no fuso de SP (funções puras) | 1 |
| `billing-standing.ts` | situação exibida, aviso e acesso de um plano (função pura) | 1 |
| `billing.config.ts` | leitura e validação Zod das variáveis `BILLING_*` e `ASAAS_*` | 4 |
| `asaas.client.ts` | fronteira HTTP com o Asaas (timeout, retentativa, resultado incerto) | 4 |
| `billing-clock.ts` | `applyPlanClock` (perdão e cancelamento efetivo sob `FOR UPDATE`) | 4 |
| `billing-payment.ts` | `applyPayment` (as cinco regras de quitação) | 4 |
| `billing-checkout.service.ts` | checkout, oferta e "Pagar agora" | 4 |
| `billing-plans.service.ts` | listagem, cancelamento e desfazer cancelamento | 4 |
| `billing-webhook.service.ts` | gravação na inbox e processamento de um evento | 4 |
| `billing-effects.service.ts` | execução dos efeitos no Asaas | 4 |
| `billing-views.ts` | montagem de `PlanView`, `ChargeView` e do bloco `billing` de `GET /companies` | 4 |
| `billing.schemas.ts` | Zod dos corpos da API | 4 |
| `billing.controller.ts` | rotas autenticadas e a oferta pública | 4 |
| `billing-webhook.controller.ts` | rota do webhook (token) | 4 |
| `billing.module.ts` | módulo Nest | 4 |
| `README.md` | regras e operação do módulo | 4 |

**Workers, criar (`backend/src/jobs/`, Etapa 5):** `billing-webhook-worker.service.ts`, `billing-effects-worker.service.ts`, `billing-scheduler-worker.service.ts`, `billing-reconciler-worker.service.ts`.

**Backend, modificar:**

| Arquivo | Mudança | Etapa |
|---|---|---|
| `backend/database/src/schema.ts` | tabelas novas e CHECKs de `account_subscriptions` | 2 |
| `backend/database/drizzle/0083_billing_plans.sql` e `meta/` | migration gerada mais o SQL manual | 2 |
| `backend/tests/rls/catalog.ts`, `rls-catalog.test.ts` | classificar as 6 tabelas | 2 |
| `account-policy.ts`, `permission-resolver.ts`, `actor.ts`, `auth/access.guard.ts`, `permission.decorators.ts`, `CompanyScopeGuard`, os controllers de download, `users.controller.ts`, os services da tabela da Spec 11, `tenant-context.interceptor.ts`, `accounts.service.ts`, `companies.service.ts`, `users/README.md`, `ARCHITECTURE.md` | enforcement | 3 |
| `jobs/worker.module.ts`, `app.module.ts` | registro dos módulos e workers | 4 e 5 |
| `assistant/tools/registry.ts`, `document-tools.ts`, `assistant/actions/action.service.ts` | Nero | 6 |

**Testes de backend:**
- `[TEMPORÁRIO]`: `tests/billing-calendar.test.ts`, `tests/billing-standing.test.ts`, `tests/billing-plans-migration.test.ts` e os testes de integração de fluxo das Etapas 4 e 5.
- `[PERMANENTE]`: `tests/billing-access-equivalence.test.ts`, `tests/billing-concurrency.test.ts`, `tests/billing-enforcement-routes.test.ts`, `tests/billing-enforcement-nero-workers.test.ts`.
- Helpers permanentes: `tests/helpers/billing-seed.ts` e `tests/helpers/fake-asaas.ts`.

**Frontend (Etapa 7):**
- criar `frontend/src/features/billing/` com `PlansPage`, `PaymentPage`, `PixChargePanel`, `MyPlansSection`, `BillingNotices`, `billing-notices.ts` e `ReadOnlyCompanyBar`;
- modificar `frontend/src/main.tsx`, `frontend/src/api/client.ts` e o `WorkspaceLayout`.

---

## Etapa 0: Validação do Asaas (Spec 18)

**Escopo:** scripts no scratchpad `C:\Users\pedro\AppData\Local\Temp\claude\s\613254379586\scratchpad\etapa0\`. Nenhum arquivo entra no repositório.

**Quem executa:** o Implementador roda os scripts. Os itens marcados com (Pedro) exigem ação no painel do Asaas ou contato com o suporte.

**Pontos de revisão:**
- nenhum script imprime a chave;
- os scripts recusam qualquer URL que não seja do sandbox;
- os achados citam a resposta real (status e campos).

### Tarefa 0.1: Script genérico de chamada (Spec 8, 18)

**Files:** Create `...\scratchpad\etapa0\asaas.mjs`

- [ ] **Passo 1: escrever o script**

```js
// Etapa 0 (Spec Planos e Cobrança 18): chamada genérica ao Asaas SANDBOX. Nunca imprime a chave.
import { readFileSync } from 'node:fs';

process.loadEnvFile('C:/Users/pedro/Documents/GitHub/GestaoNF/.env');
const base = process.env.ASAAS_BASE_URL;
const key = process.env.ASAAS_API_KEY;
if (base !== 'https://api-sandbox.asaas.com/v3') throw new Error('ASAAS_BASE_URL não é o sandbox; a Etapa 0 roda só no sandbox');
if (!key?.startsWith('$aact_hmlg_')) throw new Error('ASAAS_API_KEY não é chave de sandbox');

export async function asaas(method, path, body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { access_token: key, 'content-type': 'application/json', 'user-agent': 'gestaonf-etapa0' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await response.json().catch(() => null);
  console.log(`${method} ${path} -> ${response.status}`);
  console.log(JSON.stringify(json, null, 2));
  return { status: response.status, json };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const [method, path, bodyFile] = process.argv.slice(2);
  await asaas(method, path, bodyFile ? JSON.parse(readFileSync(bodyFile, 'utf8')) : undefined);
}
```

- [ ] **Passo 2: rodar a fumaça**

Run: `node "C:/Users/pedro/AppData/Local/Temp/claude/s/613254379586/scratchpad/etapa0/asaas.mjs" GET "/customers?limit=1"`

Expected: `GET /customers?limit=1 -> 200` seguido de JSON com `"object": "list"`. Com 401, a chave no `.env` está errada: pare e avise o coordenador. A chave não pode aparecer na saída.

### Tarefa 0.2: Jornada 3 no sandbox (itens 2, 4, 5 e 9)

**Files:** Create `...\scratchpad\etapa0\jornada3.mjs`

- [ ] **Passo 1: escrever o script**

```js
// Cria cliente de teste e autorização Jornada 3 com os campos da Spec 8. Uso: node jornada3.mjs [startDate AAAA-MM-DD]
import { randomUUID } from 'node:crypto';
import { asaas } from './asaas.mjs';

const startDate = process.argv[2] ?? new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
const customer = await asaas('POST', '/customers', {
  name: 'Empresa Teste Etapa 0', cpfCnpj: '11222333000181', email: 'etapa0@example.test',
  externalReference: randomUUID(), notificationDisabled: true,
});
if (customer.status !== 200) process.exit(1);
const contractId = randomUUID().replace(/-/g, '');
await asaas('POST', '/pix/automatic/authorizations', {
  customerId: customer.json.id, frequency: 'MONTHLY', contractId, startDate, value: 249.0,
  description: 'GestãoNF mensalidade (Etapa 0)',
  immediateQrCode: { originalValue: 249.0, expirationSeconds: 3600, description: 'GestãoNF · mensalidade' },
  retryPolicy: 'ALLOW_THREE_IN_SEVEN_DAYS', paymentCreationMode: 'MANUAL',
});
console.log({ customerId: customer.json.id, contractId, startDate });
```

- [ ] **Passo 2: rodar e registrar**

Run: `node "C:/Users/pedro/AppData/Local/Temp/claude/s/613254379586/scratchpad/etapa0/jornada3.mjs"`

Expected: dois `-> 200`, com a autorização contendo `id`, `status` (esperado `CREATED`) e o payload do QR imediato.
- Com 400 de campo, compare os nomes com a referência oficial (docs.asaas.com, "Pix Automático"), ajuste somente o script e registre a divergência. Os nomes de campo de `retryPolicy` e `paymentCreationMode` **não foram verificados** na referência.
- Com erro de elegibilidade no sandbox, vá ao caminho de reserva da Tarefa 0.5.

- [ ] **Passo 3: pagar o QR e correlacionar (itens 2 e 5)**

Pague o payload pelo endpoint de simulação do sandbox. A Spec cita `POST /pix/qrCodes/pay`; confira na documentação se ele aceita QR dinâmico. Use `asaas.mjs` com um arquivo JSON de corpo. Depois consulte:
- `GET /pix/automatic/authorizations/{id}`;
- `GET /pix/automatic/authorizations?customerId=<id>`, para saber se o filtro existe;
- `GET /payments?customer=<id>`.

Registre:
- o campo que liga o pagamento imediato à autorização;
- se `externalReference` aparece no pagamento;
- o formato e o fuso de `paymentDate` e `clientPaymentDate`;
- a sequência de status (`PAYMENT_CREATED`, `PAYMENT_RECEIVED`, `ACTIVATED`).

- [ ] **Passo 4: expiração (item 4)**

Rode o script de novo para gerar outra autorização e não pague o QR. Depois de 1 h:
- tente pagar e registre a resposta;
- consulte a autorização e registre se ela ficou `REFUSED` ou `EXPIRED`.

- [ ] **Passo 5: data de início (item 9)**

Crie uma instrução `POST /payments` (`billingType: PIX`, `value: 249.00`, `pixAutomaticAuthorizationId`, `externalReference` qualquer) com `dueDate` menor que o `startDate` e depois com `dueDate` igual a ele. Registre qual é aceita.

### Tarefa 0.3: Instrução, recusa, reintento, perdão e estorno (itens 2, 3, 6 e 8)

**Files:** nenhum arquivo novo. Use `asaas.mjs` com corpos JSON em `...\scratchpad\etapa0\corpos\`.

- [ ] **Passo 1: instrução e reintento (item 2)**

Com a autorização `ACTIVE` da Tarefa 0.2:
1. Crie a instrução para D (`POST /payments` com `pixAutomaticAuthorizationId`).
2. Simule a recusa pelos meios de teste do sandbox.
3. Peça um reintento: `POST /pix/automatic/paymentInstructions/{id}/retries` com `{ "dueDate": "D+1" }`. Repita com uma data no mesmo dia, para confirmar a regra "até 23:59 do dia anterior".

Registre `purpose`, `retryAttempt` e os erros.

- [ ] **Passo 2: perdão (item 3)**

Primeiro cenário:
1. Com uma instrução recusada e um reintento agendado, rode `DELETE /payments/{id}`.
2. Consulte a instrução e registre se o reintento foi cancelado.

Segundo cenário:
1. Em outra cobrança vencida, pague pelo `GET /payments/{id}/pixQrCode`.
2. Registre se os reintentos pendentes foram cancelados.

- [ ] **Passo 3: motivos de recusa (item 6)**

Copie da documentação ("Motivos de Recusa") os códigos que permitem reintento e os valores de `cancellationReason`.

- [ ] **Passo 4: estorno (item 8)**

Rode `POST /payments/{id}/refund` num pagamento recebido. Use os endpoints exclusivos do sandbox para confirmar e para falhar o estorno. Registre os eventos `PAYMENT_REFUND_*` e como aparece uma devolução MED.

### Tarefa 0.4: Webhook e elegibilidade (itens 1 e 7)

- [ ] **Passo 1 (Pedro): elegibilidade e tarifa (item 1)**

O Pedro confirma no painel ou com o suporte do Asaas:
- que a conta PJ de produção é elegível ao Pix Automático;
- que a tarifa é igual à do Pix comum.

O Implementador não age na conta de produção.

- [ ] **Passo 2 (Pedro): webhook no sandbox (item 7)**

1. Configurar o webhook do sandbox com envio não sequencial e os eventos da Spec 8.
2. Usar como URL um receptor temporário escolhido pelo Pedro (só há dados fictícios do sandbox) e um token descartável.
3. Rodar `GET /webhooks` e registrar os campos de fila interrompida.
4. Para observar a interrupção, apontar por alguns minutos para uma URL que responde erro, consultar de novo e depois remover o webhook.

### Tarefa 0.5: Critério de saída e reserva (Spec 18)

- [ ] **Passo 1: consolidar os achados**

Entregue ao coordenador, para o adendo da Spec, um quadro com os itens 1 a 9 em três colunas: confirmado, divergente e não suportado no sandbox. Cada linha traz a evidência (endpoint, status e campo).

- [ ] **Passo 2: decidir o caminho**

| Situação | Caminho |
|---|---|
| Itens 1 a 5 confirmados | critério de saída cumprido; a Etapa 4 usa a Jornada 3 |
| O sandbox não suporta o item 2 | o Pedro decide sobre o **piloto real de R$ 1 em produção** (autorização com `value: 1.00`, depois cancelada e estornada). Só com pedido explícito dele, executado por ele ou com a chave de produção fornecida para isso |
| Item 1 ou 2 falha em definitivo | **reserva:** `BILLING_PIX_AUTOMATIC_ENABLED=false` |

Na reserva, a Etapa 4 implementa as duas trilhas com a flag:
- cada pagamento vira uma cobrança Pix comum (`POST /payments` mais `pixQrCode`);
- a tela mostra "Válido até DD/MM/AAAA";
- a cobrança é reaproveitada até ser paga ou perdoada.

- [ ] **Passo 3: limpar**

Apague `...\scratchpad\etapa0\` ao fim da Etapa 0, depois que o quadro estiver com o coordenador.

---

## Etapa 1: Calendário e standing puros (Spec 5, RN-09 a RN-15, RN-17, RN-23, RN-24)

**Escopo:** backend, sem banco nem dependência nova.

**Pontos de revisão:**
- todo cálculo de data passa por `billing-calendar.ts`;
- nenhum uso de getters locais de `Date`;
- `planStanding` segue a ordem da Spec 5;
- o acesso operacional coincide com o predicado SQL que a Etapa 3 testa por equivalência.

**Decisão:** a conversão de fuso é implementada em `billing-calendar.ts` com `Intl`, a mesma técnica de `backend/src/assistant/execution-context.ts:33`, sem importar o módulo `assistant` (evita acoplar billing ao Nero). A Spec 5 autoriza criar a conversão "data local para instante" num único lugar.

### Tarefa 1.1: `billing-calendar.ts` (Spec 5, RN-09, RN-10, RN-13, RN-15, RN-17) `[TEMPORÁRIO]`

**Files:**
- Create: `backend/src/billing/billing-calendar.ts`
- Test: `backend/tests/billing-calendar.test.ts`

- [ ] **Passo 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import {
  accessUntil, addDays, anchorDayOf, autoCancelAt, cancelEndsAt, daysBetween, dueDate, instructionCreationDate,
  nextDueAfter, overdueFrom, retryDates, startOfDaySP, todayInSaoPaulo,
} from '../src/billing/billing-calendar.js';

describe('billing-calendar (Spec 5)', () => {
  it('dueDate usa o último dia do mês quando a âncora não existe (RN-09)', () => {
    expect(dueDate(31, 2027, 2)).toBe('2027-02-28');
    expect(dueDate(29, 2027, 2)).toBe('2027-02-28');
    expect(dueDate(30, 2028, 2)).toBe('2028-02-29');
    expect(dueDate(31, 2027, 4)).toBe('2027-04-30');
    expect(dueDate(28, 2027, 2)).toBe('2027-02-28');
    expect(() => dueDate(0, 2027, 1)).toThrow();
    expect(() => dueDate(32, 2027, 1)).toThrow();
  });
  it('nextDueAfter volta ao dia original depois de mês curto e vira o ano', () => {
    expect(nextDueAfter(31, '2027-01-31')).toBe('2027-02-28');
    expect(nextDueAfter(31, '2027-02-28')).toBe('2027-03-31');
    expect(nextDueAfter(31, '2028-01-31')).toBe('2028-02-29');
    expect(nextDueAfter(29, '2027-02-28')).toBe('2027-03-29');
    expect(nextDueAfter(31, '2027-04-30')).toBe('2027-05-31');
    expect(nextDueAfter(31, '2027-02-27')).toBe('2027-02-28');
    expect(nextDueAfter(15, '2026-12-15')).toBe('2027-01-15');
    expect(nextDueAfter(15, '2026-12-20')).toBe('2027-01-15');
  });
  it('todayInSaoPaulo: 23:30 e 00:30 de SP, independente do fuso do servidor', () => {
    expect(todayInSaoPaulo(new Date('2026-12-11T02:30:00Z'))).toBe('2026-12-10');
    expect(todayInSaoPaulo(new Date('2026-12-11T03:30:00Z'))).toBe('2026-12-11');
    expect(anchorDayOf(todayInSaoPaulo(new Date('2027-01-01T02:59:59Z')))).toBe(31);
  });
  it('instantes exatamente às 00:00 de SP', () => {
    expect(startOfDaySP('2026-12-10').toISOString()).toBe('2026-12-10T03:00:00.000Z');
    expect(overdueFrom('2026-12-10').toISOString()).toBe('2026-12-11T03:00:00.000Z');
    expect(cancelEndsAt('2026-12-10').toISOString()).toBe('2026-12-11T03:00:00.000Z');
    expect(accessUntil('2026-12-10').toISOString()).toBe('2026-12-16T03:00:00.000Z');
    expect(autoCancelAt('2027-01-10').toISOString()).toBe('2027-01-16T03:00:00.000Z');
  });
  it('reintentos, instrução e aritmética de datas (RN-15)', () => {
    expect(retryDates('2026-12-30')).toEqual(['2026-12-31', '2027-01-02', '2027-01-04']);
    expect(instructionCreationDate('2027-01-03')).toBe('2026-12-27');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(daysBetween('2026-12-30', '2027-01-04')).toBe(5);
    expect(daysBetween('2027-01-04', '2026-12-30')).toBe(-5);
    expect(() => addDays('2027-1-4', 1)).toThrow();
  });
});
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-calendar.test.ts`

Expected: FAIL, com "Failed to load url ../src/billing/billing-calendar.js" (arquivo inexistente).

- [ ] **Passo 3: implementar**

```ts
/**
 * Calendário da cobrança (Spec Planos e Cobrança, seção 5). Fonte única de datas do billing: funções puras no fuso
 * America/Sao_Paulo, sem getters locais de Date (o resultado não depende do fuso do servidor).
 */
export const BILLING_TIMEZONE = 'America/Sao_Paulo';
/** Data civil 'AAAA-MM-DD' em SP. Comparável como texto. */
export type LocalDate = string;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;
const spFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: BILLING_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function parse(date: LocalDate): [number, number, number] {
  const match = DATE_PATTERN.exec(date);
  if (!match) throw new Error(`Data inválida: ${date}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function format(year: number, month: number, day: number): LocalDate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function spParts(instant: Date) {
  const parts = Object.fromEntries(spFormat.formatToParts(instant).map(part => [part.type, part.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second) };
}

function lastDayOfMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function todayInSaoPaulo(now: Date): LocalDate {
  const parts = spParts(now);
  return format(parts.year, parts.month, parts.day);
}

export function anchorDayOf(date: LocalDate): number {
  return parse(date)[2];
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const [year, month, day] = parse(date);
  const moved = new Date(Date.UTC(year, month - 1, day + days));
  return format(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate());
}

/** Dias corridos de `from` até `to` (negativo se `to` é anterior). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  const [y1, m1, d1] = parse(from);
  const [y2, m2, d2] = parse(to);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY_MS);
}

/** RN-09: vencimento no dia âncora; em meses sem esse dia, o último dia do mês. */
export function dueDate(anchorDay: number, year: number, month: number): LocalDate {
  if (!Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31) throw new Error(`Dia âncora inválido: ${anchorDay}`);
  return format(year, month, Math.min(anchorDay, lastDayOfMonth(year, month)));
}

/** Primeiro vencimento estritamente posterior a `date`. */
export function nextDueAfter(anchorDay: number, date: LocalDate): LocalDate {
  const [year, month] = parse(date);
  const sameMonth = dueDate(anchorDay, year, month);
  if (sameMonth > date) return sameMonth;
  return month === 12 ? dueDate(anchorDay, year + 1, 1) : dueDate(anchorDay, year, month + 1);
}

/** Instante 00:00 de `date` em SP. Duas passadas acertam o deslocamento mesmo se SP voltar a ter horário de verão. */
export function startOfDaySP(date: LocalDate): Date {
  const [year, month, day] = parse(date);
  const wall = Date.UTC(year, month - 1, day);
  let instant = wall;
  for (let pass = 0; pass < 2; pass += 1) {
    const parts = spParts(new Date(instant));
    const offset = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - instant;
    instant = wall - offset;
  }
  return new Date(instant);
}

/** RN-10: só leitura a partir de D+6, 00:00. */
export const accessUntil = (paidThroughDate: LocalDate) => startOfDaySP(addDays(paidThroughDate, 6));
/** RN-10: atrasado a partir de D+1, 00:00. */
export const overdueFrom = (due: LocalDate) => startOfDaySP(addDays(due, 1));
/** RN-17: cancelamento pedido com o plano em dia vale até o fim de D. */
export const cancelEndsAt = (due: LocalDate) => startOfDaySP(addDays(due, 1));
/** RN-13: cancelamento automático em D2+6, 00:00. */
export const autoCancelAt = (secondDueDate: LocalDate) => startOfDaySP(addDays(secondDueDate, 6));
/** RN-15: reintentos em D+1, D+3 e D+5. */
export const retryDates = (due: LocalDate): [LocalDate, LocalDate, LocalDate] => [addDays(due, 1), addDays(due, 3), addDays(due, 5)];
/** RN-15: a instrução é criada 7 dias corridos antes de D. */
export const instructionCreationDate = (due: LocalDate) => addDays(due, -7);
```

- [ ] **Passo 4: rodar e ver passar, em dois fusos de servidor**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && TZ=UTC npx vitest run tests/billing-calendar.test.ts ` (Git Bash, o `TZ=UTC` funciona). Para o segundo fuso, use o PowerShell, porque o Git Bash não repassa `TZ=Asia/Tokyo` ao Node: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend; $env:TZ='Asia/Tokyo'; node -e "console.log(new Date().getTimezoneOffset())"; npx vitest run tests/billing-calendar.test.ts; Remove-Item Env:TZ`. O `node -e` precisa imprimir `-540`; outro valor indica que o fuso não chegou ao Node.

Expected: as duas execuções com `Tests  5 passed (5)`.

- [ ] **Passo 5: typecheck**

Run: `npm run backend:typecheck` (raiz).

Expected: sem erros.

- [ ] **Passo 6: limpar e deixar no working tree**

Exclua `backend/tests/billing-calendar.test.ts` e qualquer `coverage` ou `test-results` gerado. `billing-calendar.ts` fica no working tree.

### Tarefa 1.2: `billing-standing.ts` (Spec 5, RN-10, RN-12, RN-13, RN-17, RN-18, RN-20, RN-23, RN-24) `[TEMPORÁRIO]`

**Files:**
- Create: `backend/src/billing/billing-standing.ts`
- Test: `backend/tests/billing-standing.test.ts`

**Regra de acesso (fonte para a equivalência da Etapa 3):** um plano é operacional quando:
- `state = 'EXEMPT'`; ou
- `state = 'ACTIVE'`, `now < access_until` e (`ends_at IS NULL` ou `now < ends_at`).

A empresa é operacional se algum plano dela for operacional. Se ela tem planos, mas nenhum operacional, é só leitura. Sem plano, é inacessível (`null`).

- [ ] **Passo 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { accessUntil, autoCancelAt, cancelEndsAt, startOfDaySP } from '../src/billing/billing-calendar.js';
import { companyAccess, planStanding, type PlanSnapshot } from '../src/billing/billing-standing.js';

const at = (date: string, time = '12:00') => {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(startOfDaySP(date).getTime() + (hours * 60 + minutes) * 60_000);
};
const D = '2027-01-10';
const plan = (over: Partial<PlanSnapshot> = {}): PlanSnapshot => ({
  state: 'ACTIVE', debitMode: 'MANUAL', paidThroughDate: D, currentDueDate: D,
  accessUntil: accessUntil(D), endsAt: null, cancelRequestedAt: null, ...over,
});

describe('planStanding (Spec 5)', () => {
  it.each([
    ['2027-01-06', '12:00', 'PAID', 'OPERATIONAL', null, 4],
    ['2027-01-07', '12:00', 'PAID', 'OPERATIONAL', 'UPCOMING_MANUAL', 3],
    ['2027-01-09', '12:00', 'PAID', 'OPERATIONAL', 'UPCOMING_MANUAL', 1],
    ['2027-01-10', '00:00', 'PAID', 'OPERATIONAL', 'DUE_TODAY_MANUAL', 0],
    ['2027-01-10', '23:59', 'PAID', 'OPERATIONAL', 'DUE_TODAY_MANUAL', 0],
    ['2027-01-11', '00:00', 'OVERDUE', 'OPERATIONAL', 'OVERDUE', -1],
    ['2027-01-14', '12:00', 'OVERDUE', 'OPERATIONAL', 'OVERDUE', -4],
    ['2027-01-15', '12:00', 'OVERDUE', 'OPERATIONAL', 'OVERDUE_LAST_DAY', -5],
    ['2027-01-15', '23:59', 'OVERDUE', 'OPERATIONAL', 'OVERDUE_LAST_DAY', -5],
    ['2027-01-16', '00:00', 'BLOCKED', 'READ_ONLY', 'BLOCKED', -6],
    ['2027-01-17', '12:00', 'BLOCKED', 'READ_ONLY', 'BLOCKED', -7],
  ] as const)('Pix manual em %s %s: %s', (date, time, standing, access, noticeKind, daysUntilDue) => {
    expect(planStanding(plan(), at(date, time))).toMatchObject({ standing, access, noticeKind, dueDate: D, daysUntilDue });
  });

  it('débito automático: banner D-3 a D-1 e nenhum modal em D (RN-10, RN-24)', () => {
    const automatic = plan({ debitMode: 'AUTOMATIC' });
    expect(planStanding(automatic, at('2027-01-07')).noticeKind).toBe('UPCOMING_AUTO');
    expect(planStanding(automatic, at('2027-01-10')).noticeKind).toBeNull();
    expect(planStanding(automatic, at('2027-01-11')).noticeKind).toBe('OVERDUE');
  });

  it('perdão em D2 mantém bloqueado e cancela em D2+6 (RN-12, RN-13)', () => {
    const forgiven = plan({ currentDueDate: '2027-02-10', endsAt: autoCancelAt('2027-02-10') });
    expect(planStanding(forgiven, at('2027-02-12'))).toMatchObject({ standing: 'BLOCKED', access: 'READ_ONLY', noticeKind: 'BLOCKED', dueDate: '2027-02-10' });
    expect(planStanding(forgiven, at('2027-02-15', '23:59')).standing).toBe('BLOCKED');
    expect(planStanding(forgiven, at('2027-02-16', '00:00'))).toMatchObject({ standing: 'CANCELED', access: 'READ_ONLY', noticeKind: 'CANCELED_READONLY' });
    // ends_at futuro sem pedido do titular não antecipa o bloqueio (Spec 5 item 4 e 11.1).
    expect(planStanding(plan({ endsAt: autoCancelAt('2027-02-10') }), at('2027-01-12')).standing).toBe('OVERDUE');
    const refunded = plan({ paidThroughDate: '2027-02-10', currentDueDate: '2027-02-10', accessUntil: accessUntil('2027-02-10'), endsAt: autoCancelAt('2027-02-10') });
    expect(planStanding(refunded, at('2027-02-12')).standing).toBe('OVERDUE');
    expect(planStanding(refunded, at('2027-02-16', '00:00')).standing).toBe('CANCELED');
  });

  it('cancelamento pedido com o plano Pago vale até o fim de D (RN-17)', () => {
    const canceled = plan({ cancelRequestedAt: at('2027-01-05'), endsAt: cancelEndsAt(D) });
    expect(planStanding(canceled, at('2027-01-08'))).toMatchObject({ standing: 'CANCEL_SCHEDULED', access: 'OPERATIONAL', noticeKind: null, label: 'Cancelado · acesso até 10/01' });
    expect(planStanding(canceled, at('2027-01-10', '23:59')).access).toBe('OPERATIONAL');
    expect(planStanding(canceled, at('2027-01-11', '00:00'))).toMatchObject({ standing: 'CANCELED', access: 'READ_ONLY' });
  });

  it('cancelamento pedido com o plano Atrasado vale na hora; desfazer volta à régua (RN-17, RN-18)', () => {
    const now = at('2027-01-12');
    expect(planStanding(plan({ cancelRequestedAt: now, endsAt: now }), now).standing).toBe('CANCELED');
    expect(planStanding(plan(), now).standing).toBe('OVERDUE');
  });

  it('estados sem régua (RN-20, RN-23)', () => {
    const now = at('2027-01-12');
    expect(planStanding(plan({ state: 'EXEMPT' }), now)).toMatchObject({ standing: 'EXEMPT', access: 'OPERATIONAL', noticeKind: null, label: 'Liberado' });
    expect(planStanding(plan({ state: 'PENDING' }), now)).toMatchObject({ standing: 'PENDING', access: 'READ_ONLY', noticeKind: null, label: 'Aguardando pagamento' });
    expect(planStanding(plan({ state: 'CANCELED' }), now)).toMatchObject({ standing: 'CANCELED', access: 'READ_ONLY', noticeKind: 'CANCELED_READONLY', label: 'Cancelado' });
    expect(planStanding(plan({ state: 'EXPIRED' }), now).standing).toBe('CANCELED');
  });

  it('rótulos exibidos (Spec 9)', () => {
    expect(planStanding(plan(), at('2027-01-06')).label).toBe('Pago');
    expect(planStanding(plan(), at('2027-01-12')).label).toBe('Atrasado');
    expect(planStanding(plan(), at('2027-01-17')).label).toBe('Bloqueado');
  });
});

describe('companyAccess (RN-23)', () => {
  const now = at('2027-01-12');
  it('sem plano é inacessível; algum plano operacional vence; os demais são só leitura', () => {
    expect(companyAccess([], now)).toBeNull();
    expect(companyAccess([plan({ state: 'CANCELED' })], now)).toBe('READ_ONLY');
    expect(companyAccess([plan({ state: 'CANCELED' }), plan({ state: 'EXEMPT' })], now)).toBe('OPERATIONAL');
    expect(companyAccess([plan({ state: 'CANCELED' }), plan({ state: 'PENDING' })], now)).toBe('READ_ONLY');
    expect(companyAccess([plan({ state: 'EXPIRED' })], now)).toBeNull();
  });
});
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-standing.test.ts`

Expected: FAIL, porque `billing-standing.js` não existe.

- [ ] **Passo 3: implementar**

```ts
/**
 * Situação exibida de um plano (Spec Planos e Cobrança, seção 5). Função pura: o frontend só renderiza o resultado.
 * O acesso daqui é o mesmo do predicado SQL companyOperational (account-policy.ts), garantido pelo teste de equivalência.
 */
import { daysBetween, overdueFrom, todayInSaoPaulo, type LocalDate } from './billing-calendar.js';

export type PlanState = 'PENDING' | 'ACTIVE' | 'EXEMPT' | 'CANCELED' | 'EXPIRED';
export type DebitMode = 'AUTOMATIC' | 'MANUAL';
export type Standing = 'PENDING' | 'PAID' | 'OVERDUE' | 'BLOCKED' | 'CANCEL_SCHEDULED' | 'CANCELED' | 'EXEMPT';
export type CompanyAccess = 'OPERATIONAL' | 'READ_ONLY';
export type NoticeKind = 'UPCOMING_AUTO' | 'UPCOMING_MANUAL' | 'DUE_TODAY_MANUAL' | 'OVERDUE' | 'OVERDUE_LAST_DAY' | 'BLOCKED' | 'CANCELED_READONLY';

export type PlanSnapshot = {
  state: PlanState;
  debitMode: DebitMode;
  paidThroughDate: LocalDate | null;
  currentDueDate: LocalDate | null;
  accessUntil: Date | null;
  endsAt: Date | null;
  cancelRequestedAt: Date | null;
};

export type PlanStandingView = {
  standing: Standing;
  access: CompanyAccess;
  label: string;
  noticeKind: NoticeKind | null;
  dueDate: LocalDate | null;
  daysUntilDue: number | null;
};

const OPERATIONAL: ReadonlySet<Standing> = new Set(['PAID', 'OVERDUE', 'CANCEL_SCHEDULED', 'EXEMPT']);
const LABELS: Record<Exclude<Standing, 'CANCEL_SCHEDULED'>, string> = {
  PENDING: 'Aguardando pagamento', PAID: 'Pago', OVERDUE: 'Atrasado', BLOCKED: 'Bloqueado', CANCELED: 'Cancelado', EXEMPT: 'Liberado',
};

const ddmm = (date: LocalDate) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

function required<T>(value: T | null, field: string): T {
  if (value === null) throw new Error(`Plano ACTIVE sem ${field}`);
  return value;
}

export function planStanding(plan: PlanSnapshot, now: Date): PlanStandingView {
  const today = todayInSaoPaulo(now);
  const view = (standing: Standing, noticeKind: NoticeKind | null, due: LocalDate | null): PlanStandingView => ({
    standing,
    access: OPERATIONAL.has(standing) ? 'OPERATIONAL' : 'READ_ONLY',
    label: standing === 'CANCEL_SCHEDULED' ? `Cancelado · acesso até ${ddmm(required(due, 'current_due_date'))}` : LABELS[standing],
    noticeKind,
    dueDate: due,
    daysUntilDue: due === null ? null : daysBetween(today, due),
  });

  if (plan.state === 'EXEMPT') return view('EXEMPT', null, null);
  if (plan.state === 'PENDING') return view('PENDING', null, null);
  if (plan.state === 'CANCELED' || plan.state === 'EXPIRED') return view('CANCELED', 'CANCELED_READONLY', null);

  const due = required(plan.currentDueDate, 'current_due_date');
  const paidThrough = required(plan.paidThroughDate, 'paid_through_date');
  const accessEnd = required(plan.accessUntil, 'access_until');

  if (plan.endsAt && now >= plan.endsAt) return view('CANCELED', 'CANCELED_READONLY', due);
  // Spec 11.1 é a fonte do acesso: ends_at futuro só conta no pedido do titular; o resto sai das datas.
  if (plan.endsAt && plan.cancelRequestedAt && now < accessEnd) return view('CANCEL_SCHEDULED', null, due);
  if (now >= accessEnd) return view('BLOCKED', 'BLOCKED', due);
  if (now >= overdueFrom(paidThrough)) {
    return view('OVERDUE', daysBetween(paidThrough, today) >= 5 ? 'OVERDUE_LAST_DAY' : 'OVERDUE', due);
  }
  const daysLeft = daysBetween(today, due);
  const automatic = plan.debitMode === 'AUTOMATIC';
  if (daysLeft >= 1 && daysLeft <= 3) return view('PAID', automatic ? 'UPCOMING_AUTO' : 'UPCOMING_MANUAL', due);
  if (daysLeft === 0 && !automatic) return view('PAID', 'DUE_TODAY_MANUAL', due);
  return view('PAID', null, due);
}

/** RN-23: acesso da empresa pelos planos dela. Sem plano, a empresa é inacessível (null). */
export function companyAccess(plans: readonly PlanSnapshot[], now: Date): CompanyAccess | null {
  // Spec 11.1: plano EXPIRED não torna a empresa legível.
  const counted = plans.filter(plan => plan.state !== 'EXPIRED');
  if (counted.length === 0) return null;
  return counted.some(plan => planStanding(plan, now).access === 'OPERATIONAL') ? 'OPERATIONAL' : 'READ_ONLY';
}
```

- [ ] **Passo 4: rodar e ver passar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && TZ=UTC npx vitest run tests/billing-standing.test.ts`

Expected: PASS, com `Tests  18 passed (18)` (11 casos da tabela, 6 testes de regra e 1 de `companyAccess`).

- [ ] **Passo 5: typecheck**

Run: `npm run backend:typecheck` (raiz).

Expected: sem erros.

- [ ] **Passo 6: limpar e deixar no working tree**

Exclua `backend/tests/billing-standing.test.ts` e os resultados gerados. `billing-standing.ts` fica no working tree.

**Revisão da Etapa 1 (Revisor):**
- conferir a ordem de avaliação contra a Spec 5;
- conferir que `CANCEL_SCHEDULED` exige `now < access_until` (mantém a equivalência com o SQL da Etapa 3);
- conferir que nenhum `getDate`, `getMonth` ou `getHours` local foi usado.

---

## Etapa 2: Migration 0083 e modelo (Spec 7, 16, RN-06, RN-08, RN-20 a RN-22)

**Escopo:** backend e banco local. Nada roda no Neon.

**Pontos de revisão:**
- cada invariante da Spec 7 tem constraint ou índice no banco;
- o backfill cobre todas as empresas, ativas ou inativas;
- a migration não tem DROP de tabela ou coluna;
- a migration aplica com um dono não superusuário (teste F8, `tests/rls/migrations-owner.test.ts`);
- o catálogo de RLS fecha;
- as funções do suporte não podem ser executadas pelos papéis da aplicação.

**Achados que entram nesta etapa:**
- `account_subscriptions_source_chk` hoje já aceita `'BILLING'` (schema.ts:156). A Spec pede `'PLANS'`, que é acrescentado; `'BILLING'` continua aceito, por compatibilidade.
- O teste F8 aplica todas as migrations com um dono `NOSUPERUSER`. Por isso a migration não pode usar nada que exija superusuário. Trigger, função `SECURITY INVOKER` e `REVOKE` não exigem.

### Tarefa 2.1: Schema Drizzle (Spec 7, RN-06a)

**Files:**
- Modify: `backend/database/src/schema.ts`:
  - `accountSubscriptions`, linha 156: os dois CHECKs;
  - `emailMessages`, linha 94: o CHECK `email_messages_account_purpose_chk` (propósito `'BILLING_ALERT'`, usado pelos alertas da Tarefa 4.4);
  - fim do arquivo: as 6 tabelas.

- [ ] **Passo 1: ampliar os CHECKs de `account_subscriptions`**

Na linha 156, troque somente os dois CHECKs abaixo, mantendo os demais:

```ts
check('account_subscriptions_source_chk', sql`${t.source} IN ('PENDING','LEGACY_DEV','BILLING','MANUAL','PLANS')`),
check('account_subscriptions_period_chk', sql`${t.status} <> 'ACTIVE' OR ${t.source} IN ('LEGACY_DEV','PLANS') OR ${t.currentPeriodEndsAt} IS NOT NULL`),
```

- [ ] **Passo 2: acrescentar as tabelas no fim de `schema.ts`**

```ts
// Planos e Cobrança (Spec Planos e Cobrança seção 7). Sem RLS nesta entrega (11.6): acesso só pelo módulo billing.
// 24900 = PLAN_PRICE_CENTS (backend/src/billing); o SQL não importa o código.
export const companyPlans = pgTable('company_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'restrict' }),
  companyId: uuid('company_id'),
  taxId: varchar('tax_id', { length: 14 }),
  taxIdException: boolean('tax_id_exception').default(false).notNull(),
  requestedTradeName: varchar('requested_trade_name', { length: 200 }),
  state: varchar('state', { length: 16 }).notNull(),
  debitMode: varchar('debit_mode', { length: 16 }).notNull().default('MANUAL'),
  anchorDay: smallint('anchor_day'),
  paidThroughDate: date('paid_through_date'),
  currentDueDate: date('current_due_date'),
  accessUntil: timestamp('access_until', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  cancelRequestedAt: timestamp('cancel_requested_at', { withTimezone: true }),
  cancelRequestedBy: uuid('cancel_requested_by').references((): AnyPgColumn => users.id, { onDelete: 'restrict' }),
  canceledAt: timestamp('canceled_at', { withTimezone: true }),
  expiredAt: timestamp('expired_at', { withTimezone: true }),
  exemptReason: text('exempt_reason'),
  asaasCustomerId: varchar('asaas_customer_id', { length: 40 }),
  activeAuthorizationId: uuid('active_authorization_id').references((): AnyPgColumn => billingPixAuthorizations.id, { onDelete: 'restrict' }),
  createdByUserId: uuid('created_by_user_id').notNull().references((): AnyPgColumn => users.id, { onDelete: 'restrict' }),
  requestKey: varchar('request_key', { length: 200 }),
  requestHash: char('request_hash', { length: 64 }),
  version: integer('version').default(1).notNull(),
  ...timestamps,
}, t => [
  foreignKey({ name: 'company_plans_company_fk', columns: [t.accountId, t.companyId], foreignColumns: [companies.accountId, companies.id] }).onDelete('restrict'),
  unique('company_plans_asaas_customer_uq').on(t.asaasCustomerId),
  unique('company_plans_request_uq').on(t.createdByUserId, t.requestKey),
  uniqueIndex('company_plans_company_current_uq').on(t.companyId).where(sql`${t.state} IN ('PENDING','ACTIVE','EXEMPT')`),
  uniqueIndex('company_plans_tax_id_current_uq').on(t.taxId).where(sql`${t.state} IN ('PENDING','ACTIVE','EXEMPT') AND NOT ${t.taxIdException}`),
  index('company_plans_company_idx').on(t.companyId),
  index('company_plans_account_idx').on(t.accountId),
  index('company_plans_due_idx').on(t.state, t.currentDueDate),
  index('company_plans_ends_idx').on(t.state, t.endsAt),
  index('company_plans_created_idx').on(t.state, t.createdAt),
  check('company_plans_state_chk', sql`${t.state} IN ('PENDING','ACTIVE','EXEMPT','CANCELED','EXPIRED')`),
  check('company_plans_debit_mode_chk', sql`${t.debitMode} IN ('AUTOMATIC','MANUAL')`),
  check('company_plans_anchor_day_chk', sql`${t.anchorDay} IS NULL OR ${t.anchorDay} BETWEEN 1 AND 31`),
  // CNPJ ou CPF: o checkout só aceita CNPJ (validação na aplicação), mas o banco aceita CPF para exceções do Pedro via SQL.
  check('company_plans_tax_id_chk', sql`${t.taxId} IS NULL OR ${t.taxId} ~ '^[A-Z0-9]{12}[0-9]{2}$' OR ${t.taxId} ~ '^[0-9]{11}$'`),
  check('company_plans_tax_id_required_chk', sql`${t.taxId} IS NOT NULL OR ${t.state} = 'EXEMPT'`),
  // coalesce: sem ele, nome NULL tornaria o CHECK nulo, e CHECK nulo passa.
  check('company_plans_pending_name_chk', sql`${t.state} <> 'PENDING' OR ${t.companyId} IS NOT NULL OR coalesce(length(btrim(${t.requestedTradeName})), 0) > 0`),
  check('company_plans_active_chk', sql`${t.state} <> 'ACTIVE' OR (${t.anchorDay} IS NOT NULL AND ${t.paidThroughDate} IS NOT NULL AND ${t.currentDueDate} IS NOT NULL AND ${t.accessUntil} IS NOT NULL AND ${t.debitMode} IS NOT NULL)`),
  check('company_plans_canceled_chk', sql`${t.state} <> 'CANCELED' OR ${t.canceledAt} IS NOT NULL`),
  check('company_plans_due_chk', sql`${t.currentDueDate} >= ${t.paidThroughDate}`),
  check('company_plans_request_chk', sql`(${t.requestKey} IS NULL) = (${t.requestHash} IS NULL)`),
]);

export const billingCharges = pgTable('billing_charges', {
  id: uuid('id').defaultRandom().primaryKey(),
  planId: uuid('plan_id').notNull().references((): AnyPgColumn => companyPlans.id, { onDelete: 'restrict' }),
  periodDueDate: date('period_due_date').notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  status: varchar('status', { length: 24 }).notNull(),
  amountCents: integer('amount_cents').notNull(),
  asaasPaymentId: varchar('asaas_payment_id', { length: 40 }),
  asaasAuthorizationId: varchar('asaas_authorization_id', { length: 64 }),
  asaasInstructionId: varchar('asaas_instruction_id', { length: 64 }),
  retryCount: smallint('retry_count').default(0).notNull(),
  nextRetryDate: date('next_retry_date'),
  qrPayload: text('qr_payload'),
  qrExpiresAt: timestamp('qr_expires_at', { withTimezone: true }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  paymentDate: date('payment_date'),
  duplicateOfChargeId: uuid('duplicate_of_charge_id').references((): AnyPgColumn => billingCharges.id, { onDelete: 'restrict' }),
  requestKey: varchar('request_key', { length: 200 }),
  requestHash: char('request_hash', { length: 64 }),
  requestedByUserId: uuid('requested_by_user_id').references((): AnyPgColumn => users.id, { onDelete: 'restrict' }),
  lastError: text('last_error'),
  version: integer('version').default(1).notNull(),
  ...timestamps,
}, t => [
  unique('billing_charges_asaas_payment_uq').on(t.asaasPaymentId),
  uniqueIndex('billing_charges_open_period_uq').on(t.planId, t.periodDueDate).where(sql`${t.status} IN ('CREATING','UNKNOWN','AWAITING_PAYMENT')`),
  uniqueIndex('billing_charges_paid_period_uq').on(t.planId, t.periodDueDate).where(sql`${t.status} = 'PAID'`),
  uniqueIndex('billing_charges_request_uq').on(t.planId, t.requestKey).where(sql`${t.requestKey} IS NOT NULL`),
  index('billing_charges_status_updated_idx').on(t.status, t.updatedAt),
  index('billing_charges_status_retry_idx').on(t.status, t.nextRetryDate),
  check('billing_charges_kind_chk', sql`${t.kind} IN ('FIRST','MANUAL','AUTOMATIC','FALLBACK')`),
  check('billing_charges_status_chk', sql`${t.status} IN ('CREATING','UNKNOWN','AWAITING_PAYMENT','EXPIRED','FORGIVING','FORGIVEN','PAID','CANCELED','FAILED','DUPLICATE_REFUNDING','REFUNDED','REFUND_FAILED')`),
  check('billing_charges_amount_chk', sql`${t.amountCents} = 24900`),
  check('billing_charges_retry_chk', sql`${t.retryCount} BETWEEN 0 AND 3`),
  check('billing_charges_request_chk', sql`(${t.requestKey} IS NULL) = (${t.requestHash} IS NULL)`),
  check('billing_charges_paid_chk', sql`${t.status} <> 'PAID' OR (${t.paidAt} IS NOT NULL AND ${t.asaasPaymentId} IS NOT NULL)`),
]);

export const billingPixAuthorizations = pgTable('billing_pix_authorizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  planId: uuid('plan_id').notNull().references((): AnyPgColumn => companyPlans.id, { onDelete: 'restrict' }),
  chargeId: uuid('charge_id').notNull().references((): AnyPgColumn => billingCharges.id, { onDelete: 'restrict' }),
  asaasAuthorizationId: varchar('asaas_authorization_id', { length: 64 }),
  contractId: varchar('contract_id', { length: 35 }).notNull(),
  status: varchar('status', { length: 16 }).notNull(),
  startDate: date('start_date').notNull(),
  cancellationReason: varchar('cancellation_reason', { length: 80 }),
  activatedAt: timestamp('activated_at', { withTimezone: true }),
  endedAt: timestamp('ended_at', { withTimezone: true }),
  ...timestamps,
}, t => [
  unique('billing_pix_authorizations_asaas_uq').on(t.asaasAuthorizationId),
  unique('billing_pix_authorizations_contract_uq').on(t.contractId),
  uniqueIndex('billing_pix_authorizations_plan_active_uq').on(t.planId).where(sql`${t.status} = 'ACTIVE'`),
  index('billing_pix_authorizations_plan_idx').on(t.planId),
  check('billing_pix_authorizations_status_chk', sql`${t.status} IN ('CREATING','UNKNOWN','CREATED','ACTIVE','REFUSED','CANCELLED','EXPIRED')`),
]);

export const billingWebhookEvents = pgTable('billing_webhook_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerEventId: varchar('provider_event_id', { length: 80 }).notNull(),
  eventType: varchar('event_type', { length: 80 }).notNull(),
  resourceType: varchar('resource_type', { length: 16 }).notNull(),
  resourceId: varchar('resource_id', { length: 64 }),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  state: varchar('state', { length: 16 }).default('PENDING').notNull(),
  attempts: integer('attempts').default(0).notNull(),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).defaultNow().notNull(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  lastError: text('last_error'),
  receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
}, t => [
  unique('billing_webhook_events_provider_event_uq').on(t.providerEventId),
  index('billing_webhook_events_dispatch_idx').on(t.state, t.nextAttemptAt),
  index('billing_webhook_events_retention_idx').on(t.state, t.processedAt),
  check('billing_webhook_events_state_chk', sql`${t.state} IN ('PENDING','PROCESSED','IGNORED','FAILED')`),
  check('billing_webhook_events_resource_chk', sql`${t.resourceType} IN ('PAYMENT','AUTHORIZATION','INSTRUCTION','OTHER')`),
  check('billing_webhook_events_attempts_chk', sql`${t.attempts} >= 0`),
]);

export const billingEffects = pgTable('billing_effects', {
  id: uuid('id').defaultRandom().primaryKey(),
  planId: uuid('plan_id').notNull().references((): AnyPgColumn => companyPlans.id, { onDelete: 'restrict' }),
  chargeId: uuid('charge_id').references((): AnyPgColumn => billingCharges.id, { onDelete: 'restrict' }),
  authorizationId: uuid('authorization_id').references((): AnyPgColumn => billingPixAuthorizations.id, { onDelete: 'restrict' }),
  type: varchar('type', { length: 32 }).notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().default(sql`'{}'::jsonb`).notNull(),
  state: varchar('state', { length: 16 }).default('PENDING').notNull(),
  attempts: integer('attempts').default(0).notNull(),
  availableAt: timestamp('available_at', { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  lastError: text('last_error'),
  ...timestamps,
}, t => [
  uniqueIndex('billing_effects_pending_uq').on(t.type, t.chargeId).where(sql`${t.state} = 'PENDING'`),
  // CANCEL_AUTHORIZATION não tem cobrança: sem este índice, charge_id NULL nunca colide e o cancelamento duplica.
  uniqueIndex('billing_effects_pending_authorization_uq').on(t.type, t.authorizationId).where(sql`${t.state} = 'PENDING'`),
  check('billing_effects_target_chk', sql`(${t.type} = 'CANCEL_AUTHORIZATION' AND ${t.authorizationId} IS NOT NULL AND ${t.chargeId} IS NULL)
    OR (${t.type} <> 'CANCEL_AUTHORIZATION' AND ${t.chargeId} IS NOT NULL AND ${t.authorizationId} IS NULL)`),
  index('billing_effects_dispatch_idx').on(t.state, t.availableAt),
  check('billing_effects_type_chk', sql`${t.type} IN ('DELETE_PAYMENT','CANCEL_AUTHORIZATION','REFUND_PAYMENT','REQUEST_RETRY','CREATE_INSTRUCTION')`),
  check('billing_effects_state_chk', sql`${t.state} IN ('PENDING','DONE','FAILED')`),
  check('billing_effects_attempts_chk', sql`${t.attempts} >= 0`),
]);

/** Histórico imutável do plano: o trigger da 0083 recusa UPDATE e DELETE. */
export const billingPlanEvents = pgTable('billing_plan_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  planId: uuid('plan_id').notNull().references((): AnyPgColumn => companyPlans.id, { onDelete: 'restrict' }),
  chargeId: uuid('charge_id').references((): AnyPgColumn => billingCharges.id, { onDelete: 'restrict' }),
  eventType: varchar('event_type', { length: 60 }).notNull(),
  actor: varchar('actor', { length: 16 }).notNull(),
  actorUserId: uuid('actor_user_id').references((): AnyPgColumn => users.id, { onDelete: 'restrict' }),
  data: jsonb('data').$type<Record<string, unknown>>().default(sql`'{}'::jsonb`).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => [
  index('billing_plan_events_plan_idx').on(t.planId, t.createdAt),
  check('billing_plan_events_actor_chk', sql`${t.actor} IN ('USER','SYSTEM','WEBHOOK','SQL')`),
  check('billing_plan_events_actor_user_chk', sql`${t.actor} <> 'USER' OR ${t.actorUserId} IS NOT NULL`),
]);
```

- [ ] **Passo 2b: propósito de e-mail dos alertas**

Na linha 94, troque o CHECK `email_messages_account_purpose_chk` por:

```ts
check('email_messages_account_purpose_chk', sql`(${t.companyId} IS NULL) = (${t.purpose} IN ('SIGNUP_CODE','SIGNUP_EXISTING_ACCOUNT','PASSWORD_RESET','PASSWORD_CHANGED','BILLING_ALERT'))`),
```

O tipo `AccountEmailPurpose` (`backend/src/emails/emails.service.ts:36`) ganha `'BILLING_ALERT'` na Tarefa 4.4. Assim o CHECK entra na 0083 gerada pela Tarefa 2.2, sem migration extra.

- [ ] **Passo 3: typecheck**

Run: `npm run db:typecheck && npm run backend:typecheck` (raiz).

Expected: as duas sem erros.

### Tarefa 2.2: Gerar a migration (Spec 16 item 1)

**Files:**
- Create (gerados):
  - `backend/database/drizzle/0083_billing_plans.sql`;
  - `backend/database/drizzle/meta/0083_snapshot.json`.
- Modify (gerado): `backend/database/drizzle/meta/_journal.json`.

- [ ] **Passo 1: gerar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend/database && npx drizzle-kit generate --name billing_plans`

Expected:
- "Your SQL migration file ➜ drizzle\0083_billing_plans.sql";
- no `_journal.json`, uma entrada com `"idx": 83` e `"tag": "0083_billing_plans"`.

O `npm run db:generate -- --name` da raiz não serve, porque o `-w` não repassa o argumento.

- [ ] **Passo 2: conferir o SQL gerado**

O arquivo deve conter somente:
- 6 `CREATE TABLE`;
- `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` das FKs, inclusive `company_plans_company_fk` composta e a FK circular `active_authorization_id`;
- os `CREATE INDEX` e `CREATE UNIQUE INDEX` com os `WHERE` acima;
- em `account_subscriptions`, `DROP CONSTRAINT` e `ADD CONSTRAINT` só dos dois CHECKs.

Run: `grep -nE "DROP TABLE|DROP COLUMN|ALTER COLUMN" C:/Users/pedro/Documents/GitHub/GestaoNF/backend/database/drizzle/0083_billing_plans.sql`

Expected: nenhuma linha. Se houver, pare e devolva ao Arquiteto (seria um desvio de schema).

### Tarefa 2.3: Teste da migração (Spec 16, 17 "Migração") `[TEMPORÁRIO]`

**Files:**
- Test: `backend/tests/billing-plans-migration.test.ts`

- [ ] **Passo 1: escrever o teste que falha**

```ts
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { violatedConstraint } from '../src/common/validate.js';
import { accessUntil, todayInSaoPaulo } from '../src/billing/billing-calendar.js';
import { createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

// O journal começa em 0: antes da 0083 existem 83 migrações (0000 a 0082).
const migrationsBefore = 83;
const CNPJ = '11222333000181';
const OTHER_CNPJ = '11444777000161';
type Seed = Awaited<ReturnType<typeof seedCompany>>;
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let a: Seed; let b: Seed; let pf: Seed; let legacy: Seed;

beforeAll(async () => {
  env = await createTestDatabase('billing_mig');
  await env.migrate(migrationsBefore);
  a = await seedCompany(env.db, 'A');
  b = await seedCompany(env.db, 'B');
  pf = await seedCompany(env.db, 'PF');
  legacy = await seedCompany(env.db, 'Legada');
  await env.db.execute(sql`UPDATE companies SET tax_id = ${CNPJ} WHERE id IN (${a.companyId}, ${b.companyId})`);
  await env.db.execute(sql`UPDATE companies SET kind = 'PF', tax_id = '12345678909' WHERE id = ${pf.companyId}`);
  await env.migrate(1);
});
afterAll(async () => { await env?.drop(); });

const errorText = (error: unknown): string => error instanceof Error ? (error.cause ? errorText(error.cause) : error.message) : String(error);
const failure = (query: Promise<unknown>) => query.then(() => null, (error: unknown) => violatedConstraint(error) ?? errorText(error));
const planOf = async (companyId: string) => (await env.db.execute<{ id: string }>(sql`SELECT id FROM company_plans WHERE company_id = ${companyId}`))[0].id;

describe('migração 0083 (Spec Planos e Cobrança 16)', () => {
  it('toda empresa existente vira EXEMPT, com o titular e um evento MIGRATED_EXEMPT (RN-22)', async () => {
    const rows = await env.db.execute<{ company_id: string; state: string; created_by_user_id: string; exempt_reason: string }>(sql`SELECT company_id, state, created_by_user_id, exempt_reason FROM company_plans`);
    expect(rows).toHaveLength(4);
    for (const seed of [a, b, pf, legacy]) {
      expect(rows.find(row => row.company_id === seed.companyId)).toMatchObject({ state: 'EXEMPT', created_by_user_id: seed.ownerId, exempt_reason: 'Migração: empresa existente antes da cobrança' });
    }
    const [events] = await env.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM billing_plan_events WHERE event_type = 'MIGRATED_EXEMPT' AND actor = 'SQL'`);
    expect(events.n).toBe(4);
  });

  it('CNPJ repetido recebe exceção; PF leva o CPF para o plano; legada fica sem documento (RN-06)', async () => {
    const rows = await env.db.execute<{ company_id: string; tax_id: string | null; tax_id_exception: boolean }>(sql`SELECT company_id, tax_id, tax_id_exception FROM company_plans`);
    const of = (seed: Seed) => rows.find(row => row.company_id === seed.companyId);
    expect(of(a)).toMatchObject({ tax_id: CNPJ, tax_id_exception: true });
    expect(of(b)).toMatchObject({ tax_id: CNPJ, tax_id_exception: true });
    expect(of(pf)).toMatchObject({ tax_id: '12345678909', tax_id_exception: false });
    expect(of(legacy)).toMatchObject({ tax_id: null, tax_id_exception: false });
  });

  it('account_subscriptions aceita PLANS ativa sem período', async () => {
    expect(await failure(env.db.execute(sql`UPDATE account_subscriptions SET source = 'PLANS', current_period_ends_at = NULL WHERE account_id = ${a.accountId}`))).toBeNull();
    expect(await failure(env.db.execute(sql`UPDATE account_subscriptions SET source = 'OUTRA' WHERE account_id = ${a.accountId}`))).toBe('account_subscriptions_source_chk');
  });

  it('company_plans: vaga única por empresa, CNPJ único, pendente com CNPJ e nome, ativo com datas (RN-06, RN-08)', async () => {
    const pending = (taxId: string | null, name: string | null = 'Nova') => env.db.execute(sql`INSERT INTO company_plans (account_id, tax_id, requested_trade_name, state, created_by_user_id)
      VALUES (${a.accountId}, ${taxId}, ${name}, 'PENDING', ${a.ownerId})`);
    expect(await failure(pending(OTHER_CNPJ))).toBeNull();
    expect(await failure(pending(OTHER_CNPJ))).toBe('company_plans_tax_id_current_uq');
    expect(await failure(pending(null))).toBe('company_plans_tax_id_required_chk');
    expect(await failure(pending('11555888000199', '  '))).toBe('company_plans_pending_name_chk');
    expect(await failure(pending('11555888000199', null))).toBe('company_plans_pending_name_chk');
    expect(await failure(env.db.execute(sql`INSERT INTO company_plans (account_id, company_id, state, created_by_user_id)
      VALUES (${a.accountId}, ${a.companyId}, 'EXEMPT', ${a.ownerId})`))).toBe('company_plans_company_current_uq');
    expect(await failure(env.db.execute(sql`INSERT INTO company_plans (account_id, company_id, tax_id, state, canceled_at, created_by_user_id)
      VALUES (${b.accountId}, ${a.companyId}, '11666999000155', 'CANCELED', now(), ${b.ownerId})`))).toBe('company_plans_company_fk');
    expect(await failure(env.db.execute(sql`UPDATE company_plans SET state = 'ACTIVE', tax_id = '11777000000144' WHERE company_id = ${legacy.companyId}`))).toBe('company_plans_active_chk');
  });

  it('billing_charges: valor fixo, uma aberta e um PAID por período, pagamento nunca reaproveitado (RN-01, RN-27)', async () => {
    const planId = await planOf(pf.companyId);
    const charge = (status: string, amount = 24900, paymentId: string | null = null) => env.db.execute(sql`INSERT INTO billing_charges (plan_id, period_due_date, kind, status, amount_cents, asaas_payment_id, paid_at)
      VALUES (${planId}, '2027-01-10', 'MANUAL', ${status}, ${amount}, ${paymentId}, ${status === 'PAID' ? sql`now()` : sql`NULL`})`);
    expect(await failure(charge('AWAITING_PAYMENT', 100))).toBe('billing_charges_amount_chk');
    expect(await failure(charge('AWAITING_PAYMENT'))).toBeNull();
    expect(await failure(charge('CREATING'))).toBe('billing_charges_open_period_uq');
    expect(await failure(charge('PAID', 24900, 'pay_1'))).toBeNull();
    expect(await failure(charge('PAID', 24900, 'pay_2'))).toBe('billing_charges_paid_period_uq');
    expect(await failure(charge('DUPLICATE_REFUNDING', 24900, 'pay_1'))).toBe('billing_charges_asaas_payment_uq');
    expect(await failure(charge('PAID', 24900, null))).toBe('billing_charges_paid_chk');
  });

  it('billing_pix_authorizations: no máximo uma ACTIVE por plano (Spec 6)', async () => {
    const planId = await planOf(pf.companyId);
    const [{ id: chargeId }] = await env.db.execute<{ id: string }>(sql`SELECT id FROM billing_charges WHERE plan_id = ${planId} LIMIT 1`);
    const authorization = (status: string) => env.db.execute(sql`INSERT INTO billing_pix_authorizations (plan_id, charge_id, contract_id, status, start_date)
      VALUES (${planId}, ${chargeId}, ${randomUUID().replace(/-/g, '')}, ${status}, '2027-02-10')`);
    expect(await failure(authorization('ACTIVE'))).toBeNull();
    expect(await failure(authorization('ACTIVE'))).toBe('billing_pix_authorizations_plan_active_uq');
    expect(await failure(authorization('CREATED'))).toBeNull();
    expect(await failure(authorization('OUTRO'))).toBe('billing_pix_authorizations_status_chk');
  });

  it('inbox e fila de efeitos sem duplicidade (Spec 14)', async () => {
    const event = () => env.db.execute(sql`INSERT INTO billing_webhook_events (provider_event_id, event_type, resource_type, payload) VALUES ('evt_1', 'PAYMENT_RECEIVED', 'PAYMENT', '{}'::jsonb)`);
    expect(await failure(event())).toBeNull();
    expect(await failure(event())).toBe('billing_webhook_events_provider_event_uq');
    const planId = await planOf(pf.companyId);
    const [{ id: chargeId }] = await env.db.execute<{ id: string }>(sql`SELECT id FROM billing_charges WHERE plan_id = ${planId} LIMIT 1`);
    const effect = () => env.db.execute(sql`INSERT INTO billing_effects (plan_id, charge_id, type) VALUES (${planId}, ${chargeId}, 'DELETE_PAYMENT')`);
    expect(await failure(effect())).toBeNull();
    expect(await failure(effect())).toBe('billing_effects_pending_uq');
    // E10: alvo coerente com o tipo.
    expect(await failure(env.db.execute(sql`INSERT INTO billing_effects (plan_id, type) VALUES (${planId}, 'CANCEL_AUTHORIZATION')`))).toBe('billing_effects_target_chk');
    expect(await failure(env.db.execute(sql`INSERT INTO billing_effects (plan_id, type) VALUES (${planId}, 'DELETE_PAYMENT')`))).toBe('billing_effects_target_chk');
  });

  it('billing_plan_events é imutável', async () => {
    expect(await failure(env.db.execute(sql`UPDATE billing_plan_events SET event_type = 'X'`))).toMatch(/imutável/);
    expect(await failure(env.db.execute(sql`DELETE FROM billing_plan_events`))).toMatch(/imutável/);
  });

  it('funções do suporte: encerrar liberação, liberar e exceção de CNPJ (RN-20, RN-21, RN-06)', async () => {
    const planA = await planOf(a.companyId);
    await env.db.execute(sql`SELECT billing_end_exemption(${planA})`);
    const today = todayInSaoPaulo(new Date());
    const [ended] = await env.db.execute<{ state: string; debit_mode: string; anchor_day: number; paid: string; due: string; access_until: Date | string; version: number }>(sql`SELECT state, debit_mode, anchor_day,
      paid_through_date::text AS paid, current_due_date::text AS due, access_until, version FROM company_plans WHERE id = ${planA}`);
    expect(ended).toMatchObject({ state: 'ACTIVE', debit_mode: 'MANUAL', anchor_day: Number(today.slice(8)), paid: today, due: today, version: 2 });
    expect(new Date(ended.access_until).toISOString()).toBe(accessUntil(today).toISOString());

    await env.db.execute(sql`SELECT billing_set_exempt(${planA}, 'Cortesia')`);
    const [exempt] = await env.db.execute<{ state: string; exempt_reason: string; version: number }>(sql`SELECT state, exempt_reason, version FROM company_plans WHERE id = ${planA}`);
    expect(exempt).toEqual({ state: 'EXEMPT', exempt_reason: 'Cortesia', version: 3 });
    expect(await failure(env.db.execute(sql`SELECT billing_set_exempt(${planA}, ' ')`))).toMatch(/motivo/);
    expect(await failure(env.db.execute(sql`SELECT billing_end_exemption(${await planOf(legacy.companyId)})`))).toMatch(/sem CNPJ/);

    const [pendingPlan] = await env.db.execute<{ id: string }>(sql`SELECT id FROM company_plans WHERE state = 'PENDING' AND company_id IS NULL LIMIT 1`);
    expect(await failure(env.db.execute(sql`SELECT billing_set_exempt(${pendingPlan.id}, 'Cortesia')`))).toMatch(/sem empresa/);
    await env.db.execute(sql`SELECT billing_allow_tax_id_exception(${pendingPlan.id})`);
    const [exception] = await env.db.execute<{ tax_id_exception: boolean }>(sql`SELECT tax_id_exception FROM company_plans WHERE id = ${pendingPlan.id}`);
    expect(exception.tax_id_exception).toBe(true);

    const [events] = await env.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM billing_plan_events
      WHERE actor = 'SQL' AND event_type IN ('EXEMPTION_ENDED', 'EXEMPT_SET', 'TAX_ID_EXCEPTION_ALLOWED')`);
    expect(events.n).toBe(3);
  });

  it('o papel da aplicação não executa as funções do suporte', async () => {
    const planA = await planOf(a.companyId);
    await expect(env.appClient.unsafe(`SELECT billing_set_exempt('${planA}'::uuid, 'x')`)).rejects.toThrow(/permission denied/);
  });
});
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-plans-migration.test.ts`

Expected: FAIL. O primeiro teste dá `expected [] to have length 4`, porque ainda não há backfill. Os testes de funções e do trigger falham com "function billing_end_exemption(uuid) does not exist" ou equivalente. Os testes de constraint (3 a 7) já passam com o SQL gerado.

### Tarefa 2.4: SQL manual da 0083: backfill, trigger e funções (Spec 16 itens 2 a 5, RN-20 a RN-22, RN-06a)

**Files:**
- Modify: `backend/database/drizzle/0083_billing_plans.sql` (acrescentar no fim, depois do último statement gerado).

- [ ] **Passo 1: acrescentar ao fim do arquivo**

O primeiro `--> statement-breakpoint` fecha o último statement gerado. Se ele já terminar com breakpoint, não duplique.

```sql
--> statement-breakpoint
-- Spec Planos e Cobrança 16, itens 2 e 3: documento repetido vira exceção; empresa PF leva o CPF para o plano
-- (decisão do Pedro em 10/12/2026: só CNPJ no checkout, mas o banco aceita CPF para exceções). A lista sai no log do deploy.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tax_id, string_agg(id::text, ', ' ORDER BY id) AS ids FROM companies
           WHERE tax_id IS NOT NULL GROUP BY tax_id HAVING count(*) > 1 LOOP
    RAISE NOTICE 'billing 0083: documento % repetido nas empresas %; planos com tax_id_exception', r.tax_id, r.ids;
  END LOOP;
  FOR r IN SELECT id FROM companies WHERE kind = 'PF' LOOP
    RAISE NOTICE 'billing 0083: empresa PF % migrada com CPF no plano (exceção ao só CNPJ)', r.id;
  END LOOP;
END $$;
--> statement-breakpoint
-- RN-22: toda empresa existente, ativa ou inativa, começa Liberado; o titular da contratação é o criador.
INSERT INTO company_plans (account_id, company_id, tax_id, tax_id_exception, state, exempt_reason, created_by_user_id)
SELECT c.account_id, c.id,
       c.tax_id,
       c.tax_id IS NOT NULL AND count(*) OVER (PARTITION BY c.tax_id) > 1,
       'EXEMPT', 'Migração: empresa existente antes da cobrança', a.owner_user_id
FROM companies c JOIN accounts a ON a.id = c.account_id;
--> statement-breakpoint
INSERT INTO billing_plan_events (plan_id, event_type, actor, data)
SELECT id, 'MIGRATED_EXEMPT', 'SQL', '{}'::jsonb FROM company_plans;
--> statement-breakpoint
-- Histórico imutável (Spec 7): o catálogo de RLS exige DML para os papéis, então a guarda é o trigger.
CREATE OR REPLACE FUNCTION billing_plan_events_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'billing_plan_events é imutável' USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
CREATE TRIGGER billing_plan_events_immutable_trg BEFORE UPDATE OR DELETE ON billing_plan_events
  FOR EACH ROW EXECUTE FUNCTION billing_plan_events_immutable();
--> statement-breakpoint
-- RN-20: Liberado, definido pelo Pedro. O job cancela a autorização ativa no Asaas.
CREATE OR REPLACE FUNCTION billing_set_exempt(p_plan_id uuid, p_reason text) RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE v_plan company_plans%ROWTYPE;
BEGIN
  IF coalesce(btrim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'Informe o motivo da liberação' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_plan FROM company_plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plano % não encontrado', p_plan_id USING ERRCODE = 'P0002'; END IF;
  IF v_plan.state NOT IN ('ACTIVE', 'PENDING') THEN
    RAISE EXCEPTION 'Só plano ACTIVE ou PENDING pode ser liberado (estado atual: %)', v_plan.state USING ERRCODE = '22023';
  END IF;
  IF v_plan.company_id IS NULL THEN
    RAISE EXCEPTION 'Plano pendente sem empresa: aguarde o 1º pagamento antes de liberar' USING ERRCODE = '22023';
  END IF;
  UPDATE company_plans SET state = 'EXEMPT', exempt_reason = p_reason, ends_at = NULL, cancel_requested_at = NULL,
    cancel_requested_by = NULL, version = version + 1, updated_at = now() WHERE id = p_plan_id;
  INSERT INTO billing_plan_events (plan_id, event_type, actor, data)
  VALUES (p_plan_id, 'EXEMPT_SET', 'SQL', jsonb_build_object('reason', p_reason, 'previousState', v_plan.state));
END $$;
--> statement-breakpoint
-- RN-21: sai de Liberado com D = hoje (SP), Pix manual e âncora no dia de hoje.
CREATE OR REPLACE FUNCTION billing_end_exemption(p_plan_id uuid) RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE
  v_plan company_plans%ROWTYPE;
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  SELECT * INTO v_plan FROM company_plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plano % não encontrado', p_plan_id USING ERRCODE = 'P0002'; END IF;
  IF v_plan.state <> 'EXEMPT' THEN
    RAISE EXCEPTION 'Só plano EXEMPT pode sair da liberação (estado atual: %)', v_plan.state USING ERRCODE = '22023';
  END IF;
  IF v_plan.tax_id IS NULL THEN
    RAISE EXCEPTION 'Plano sem CNPJ: preencha o CNPJ da empresa antes de encerrar a liberação' USING ERRCODE = '22023';
  END IF;
  UPDATE company_plans SET state = 'ACTIVE', debit_mode = 'MANUAL', anchor_day = extract(day FROM v_today)::smallint,
    paid_through_date = v_today, current_due_date = v_today,
    access_until = (v_today + 6)::timestamp AT TIME ZONE 'America/Sao_Paulo',
    ends_at = NULL, exempt_reason = NULL, version = version + 1, updated_at = now() WHERE id = p_plan_id;
  INSERT INTO billing_plan_events (plan_id, event_type, actor, data)
  VALUES (p_plan_id, 'EXEMPTION_ENDED', 'SQL', jsonb_build_object('dueDate', v_today));
END $$;
--> statement-breakpoint
-- RN-06: exceção de CNPJ pelo suporte.
CREATE OR REPLACE FUNCTION billing_allow_tax_id_exception(p_plan_id uuid) RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
  UPDATE company_plans SET tax_id_exception = true, version = version + 1, updated_at = now() WHERE id = p_plan_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plano % não encontrado', p_plan_id USING ERRCODE = 'P0002'; END IF;
  INSERT INTO billing_plan_events (plan_id, event_type, actor, data) VALUES (p_plan_id, 'TAX_ID_EXCEPTION_ALLOWED', 'SQL', '{}'::jsonb);
END $$;
--> statement-breakpoint
-- Só o dono do banco (o Pedro) executa: os papéis da aplicação têm DML nas tabelas e não podem chegar a estas funções.
REVOKE EXECUTE ON FUNCTION billing_set_exempt(uuid, text), billing_end_exemption(uuid), billing_allow_tax_id_exception(uuid) FROM PUBLIC;
```

**Decisão do Pedro (10/12/2026):** só CNPJ no checkout, mas sem bloqueio no banco, porque ele pode abrir exceções. Por isso o CHECK de `tax_id` aceita CNPJ ou CPF, o backfill leva o CPF das empresas PF e `billing_end_exemption` funciona com CPF. A recusa de plano sem documento (empresa legada sem `tax_id`) e a recusa de liberar plano pendente sem empresa permanecem.

- [ ] **Passo 2: rodar e ver passar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-plans-migration.test.ts`

Expected: PASS, com `Tests  10 passed (10)`. Se a execução cruzar a meia-noite de SP, o teste de funções pode falhar na comparação de datas: rode de novo.

### Tarefa 2.5: Catálogo de RLS (Spec 2 e 11.6)

**Files:**
- Modify: `backend/tests/rls/catalog.ts`, linhas 26 e 35.
- Modify: `backend/tests/rls/rls-catalog.test.ts`, linhas 25 a 27.

- [ ] **Passo 1: rodar o F1 e ver falhar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/rls/rls-catalog.test.ts tests/rls/migrations-owner.test.ts`

Expected: FAIL. `catalogProblems` lista "fora do catálogo: company_plans" e as outras 5 tabelas.

- [ ] **Passo 2: classificar as tabelas**

Em `catalog.ts`, depois da linha 26 (`'09b'`):

```ts
  // Spec Planos e Cobrança 11.6: sem RLS nesta entrega; acesso só pelo módulo billing. Entram no plano de RLS em andamento.
  '10': ['company_plans', 'billing_charges', 'billing_pix_authorizations', 'billing_webhook_events', 'billing_effects', 'billing_plan_events'],
```

Na linha 35:

```ts
/** M4: a lista de pendentes só diminui. Cada Spec que protege tabelas baixa este número; subir exige justificativa na Spec.
 *  95 = 89 + 6 tabelas novas de billing (Spec Planos e Cobrança 2 e 11.6). */
export const PENDING_LIMIT = 95;
```

Em `rls-catalog.test.ts`, linhas 25 a 27, troque `92` por `98` no título e nos dois `toBe`/`toHaveLength`:

```ts
  it('as 98 tabelas estão classificadas e o banco confere com o catálogo', async () => {
    expect(RLS_CATALOG).toHaveLength(98);
    expect(new Set(RLS_CATALOG.map((entry) => entry.table)).size).toBe(98);
```

> **Atualização (E15, Tarefa 4.8):** a 0085 acrescenta `billing_checkout_requests` ao grupo `'10'`. Com ela, `PENDING_LIMIT = 96` (89 + 7) e as contagens passam a 99.

- [ ] **Passo 3: rodar e ver passar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/rls/`

Expected: PASS em `rls-catalog.test.ts`, `migrations-owner.test.ts` (aplica a 0083 com dono não superusuário e o catálogo fecha, o que confirma os grants por default privileges da 0081) e `source-rules.test.ts`.

### Tarefa 2.6: Verificação da etapa e banco local

- [ ] **Passo 1: drizzle check**

Run: `npm run db:check` (raiz).

Expected: "Everything's fine 🐶🔥".

- [ ] **Passo 2: typecheck e suíte completa**

Run: `npm run backend:typecheck && npm run backend:test` (raiz).

Expected: typecheck sem erros; Vitest com todos os testes passando.

Ainda não há leitura de `company_plans` no código, então nenhum teste existente muda de comportamento. Se algum teste de migração antiga falhar por causa da 0083, isso é defeito do SQL manual: devolva ao Arquiteto, sem ajustar o teste antigo.

- [ ] **Passo 3: aplicar no banco local de desenvolvimento**

Run: `npm run db:migrate` (raiz).

Expected: "migrations applied successfully". Confira no log os `NOTICE` da 0083 com os CNPJs repetidos e as empresas PF do banco local.

O `assertOwnerTarget` do `drizzle.config.ts` recusa alvo remoto sem confirmação. Não forneça confirmação remota: o Neon fica fora desta etapa.

- [ ] **Passo 4: limpar e deixar no working tree**

Exclua `backend/tests/billing-plans-migration.test.ts` e os resultados gerados. Ficam no working tree:
- `schema.ts`;
- `0083_billing_plans.sql`, o snapshot e o journal;
- `catalog.ts` e `rls-catalog.test.ts`, que são permanentes.

**Revisão da Etapa 2 (Revisor):**
- cada invariante da Spec 7 corresponde a uma constraint ou índice;
- o `coalesce` no `pending_name_chk`;
- a FK composta usa `companies_account_id_id_uq`;
- o backfill cobre empresas inativas;
- o `REVOKE ... FROM PUBLIC`;
- nenhum DROP;
- `PENDING_LIMIT` justificado.

---

### Tarefa 2.7: Alvo do efeito de autorização (errata E10, Spec 7 e 14)

**Files:** Modify `backend/database/src/schema.ts` (P1 e P2); Create `backend/database/drizzle/0084_billing_effects_authorization.sql` e `meta/` (gerados).

- [ ] **Passo 1:** aplique P1 e P2 no schema. A 0083 não é editada.
- [ ] **Passo 2:** `cd backend/database && npx drizzle-kit generate --name billing_effects_authorization`. Expected: só `ADD COLUMN authorization_id`, a FK, o índice parcial e o CHECK `billing_effects_target_chk`, sem SQL manual.
- [ ] **Passo 3:** `npm run db:migrate` no Postgres local do Docker e o teste da 2.3 (recriado, temporário) com os casos novos. Expected: PASS. Exclua o teste depois.

## Etapa 3: Enforcement de acesso (Spec 11, 14 "Consumo de vaga", 16 "Testes existentes", RN-02, RN-05, RN-07, RN-23, Q1)

**Escopo:** backend e `packages/permissions`. Nero e workers só recebem aqui a troca de predicado exigida pela compilação. O comportamento deles e os testes ficam na Etapa 6.

**Pontos de revisão:**
- a regra de acesso existe em um único lugar (`account-policy.ts`) e é equivalente a `planStanding`;
- todo ponto que chamava `companyAvailable` escolheu `readable` ou `operational`;
- o parâmetro `mode` é obrigatório (o compilador força a classificação);
- `CompanyGuard` e `CompanyScopeGuard` cobrem escrita, download e travado;
- POST /companies é atômico;
- RN-07 está aplicada em `updateInTx`;
- o LEGACY_DEV automático foi removido;
- os helpers de teste criam plano EXEMPT;
- testes de equivalência e enforcement ficam permanentes (Q1).

**Contexto:** o `TenantContextInterceptor` (`tenant-context.interceptor.ts:8-11`) já monta `app.company_ids` a partir do que os guards preenchem. Os guards passam a resolver só empresas legíveis, e o travado resolve vazio. Isso atende à Spec 11.6 sem mudar o interceptor. A Tarefa 3.6 tem um assert que comprova.


**Acesso dos workers ao banco (verificação F2):**
- `tests/rls/source-rules.test.ts:17-31` só permite `SystemDatabaseService` na definição do pool, no módulo, no boot e nos scripts de operador.
- Os workers atuais (exemplo: `jobs/invitation-expiry-worker.service.ts`, que chama `UsersService.expireDue`) usam o `DatabaseService` (papel `gestaonf_app`) **sem contexto de tenant**. Isso funciona porque só `customers`, `services` e `service_municipal_tax_codes` têm RLS (catalog.ts:30-32).
- **Decisão:** billing, webhook e workers seguem o mesmo caminho. Usam o `DatabaseService`, com a allowlist intocada. As tabelas de billing e `companies` estão pendentes no catálogo (sem RLS), conforme a Spec 11.6.
- Quando o plano de RLS proteger essas tabelas, a Spec dele decide o acesso dos workers. Registro isso no README do módulo (Parte 4).

### Tarefa 3.1: Exceções e `Actor.access` (Spec 11.2, 11.3, RN-05, RN-06, RN-07)

**Files:**
- Modify: `backend/src/permissions/actor.ts:5`
- Create: `backend/src/billing/billing-errors.ts`

- [ ] **Passo 1: `actor.ts`**

Troque a linha 5 e acrescente as exceções depois de `AccountOwnerRequiredException`:

```ts
import type { CompanyAccess } from '../billing/billing-standing.js';

/** Quem age, numa empresa. Sem rótulo: a classificação não autoriza nada (D2). `access` vem de companyOperational (Spec Planos 11.2). */
export type Actor = Readonly<{ userId: string; companyId: string; accountId: string; accountOwner: boolean; permissions: ReadonlySet<PermissionKey>; access: CompanyAccess }>;
```

```ts
/** Spec Planos 11.2: escrita, emissão, envio ou download em empresa só leitura. */
export class CompanyReadOnlyException extends ForbiddenException {
  constructor(companyName: string) {
    super({ statusCode: 403, code: 'COMPANY_READ_ONLY', message: `Atenção, o pagamento da empresa ${companyName} não foi reconhecido. A empresa está em modo somente leitura.` });
  }
}

/** RN-23: usuário sem nenhuma empresa operacional (travado). O frontend leva para /pagamento. */
export class BillingRequiredException extends ForbiddenException {
  constructor() {
    super({ statusCode: 403, code: 'BILLING_REQUIRED', message: 'Regularize o pagamento para continuar.' });
  }
}
```

- [ ] **Passo 2: `billing-errors.ts`**

```ts
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';

/** Erros com código estável do billing (Spec Planos 9). A Etapa 4 acrescenta os do checkout e dos planos. */
export class PlanRequiredException extends ForbiddenException {
  constructor() {
    super({ statusCode: 403, code: 'PLAN_REQUIRED', message: 'Você só tem autorização para cadastrar uma empresa. Caso queira cadastrar mais uma, contrate outro plano.' });
  }
}
export class TaxIdInUseException extends ConflictException {
  constructor() {
    super({ statusCode: 409, code: 'TAX_ID_IN_USE', message: 'Este CNPJ já está vinculado a um plano. Fale com o suporte.' });
  }
}
/** RN-07. */
export class TaxIdLockedException extends ConflictException {
  constructor() {
    super({ statusCode: 409, code: 'TAX_ID_LOCKED', message: 'O CNPJ está vinculado ao plano desta empresa. Para alterá-lo, fale com o suporte.' });
  }
}
/** Spec 9: com vaga, o CNPJ da empresa precisa ser o do plano. */
export class PlanTaxIdMismatchException extends BadRequestException {
  constructor() {
    super({ statusCode: 400, code: 'PLAN_TAX_ID_MISMATCH', message: 'O CNPJ precisa ser o mesmo do plano contratado.' });
  }
}
```

**Textos e códigos fora da Spec:** a mensagem de `BILLING_REQUIRED`, os códigos `TAX_ID_LOCKED` e `PLAN_TAX_ID_MISMATCH` e o texto de `PLAN_TAX_ID_MISMATCH`. Os textos da RN-07 e da RN-05 são os da Spec. Ver as perguntas no fim.

O typecheck só fecha depois da Tarefa 3.4, porque o `Actor` montado no resolvedor ainda não tem `access`.

### Tarefa 3.2: Predicados em `account-policy.ts` (Spec 11.1)

**Files:**
- Modify: `backend/src/accounts/account-policy.ts`. O arquivo inteiro passa a ser o código abaixo; `companyAvailable` e `assertCompanyUsable` saem. `assertCompanyUsable` não tem chamadas fora do próprio arquivo.

- [ ] **Passo 1: reescrever**

```ts
import { companies } from '@gestaonf/database/schema';
import { and, inArray, sql, type SQLWrapper } from 'drizzle-orm';
import type { DatabaseService } from '../database/database.module.js';
import { CompanyReadOnlyException } from '../permissions/actor.js';

export type AccountTx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];
export type AccountDb = DatabaseService['db'] | AccountTx;

/**
 * Fonte única do acesso por empresa (Spec Planos e Cobrança 11.1). A contratação (accounts) segue no gate;
 * account_subscriptions não, e fica só com a cota de usuários.
 * Legível: empresa e contratação ACTIVE e algum plano da empresa fora de EXPIRED.
 */
export function companyReadable(companyId: SQLWrapper) {
  return sql`exists (select 1 from companies ac join accounts aa on aa.id=ac.account_id join company_plans cp on cp.company_id=ac.id and cp.account_id=ac.account_id
    where ac.id=${companyId} and ac.status='ACTIVE' and aa.status='ACTIVE' and cp.state<>'EXPIRED')`;
}

/**
 * Operacional: plano Liberado, ou ativo antes de access_until e de ends_at. É a mesma regra de planStanding
 * (billing/billing-standing.ts), garantida por tests/billing-access-equivalence.test.ts. `at` só existe para esse teste.
 */
export function companyOperational(companyId: SQLWrapper, at: SQLWrapper = sql`now()`) {
  return sql`exists (select 1 from companies ac join accounts aa on aa.id=ac.account_id join company_plans cp on cp.company_id=ac.id and cp.account_id=ac.account_id
    where ac.id=${companyId} and ac.status='ACTIVE' and aa.status='ACTIVE'
      and (cp.state='EXEMPT' or (cp.state='ACTIVE' and ${at}<cp.access_until and (cp.ends_at is null or ${at}<cp.ends_at))))`;
}

/** RN-23: sem nenhuma empresa operacional entre todos os vínculos ativos, o usuário está travado. */
export function userHasOperationalCompany(userId: string) {
  return sql`exists (select 1 from company_users ou where ou.user_id=${userId} and ou.status='ACTIVE' and ${companyOperational(sql`ou.company_id`)})`;
}

/** Spec Planos 11.3: vincular usuário (convite ou gestão de acesso) só a empresas operacionais. */
export async function assertCompaniesOperational(db: AccountDb, companyIds: readonly string[]) {
  if (!companyIds.length) return;
  const [readOnly] = await db.select({ tradeName: companies.tradeName }).from(companies)
    .where(and(inArray(companies.id, [...companyIds]), sql`not ${companyOperational(companies.id)}`)).orderBy(companies.tradeName).limit(1);
  if (readOnly) throw new CompanyReadOnlyException(readOnly.tradeName);
}
```

### Tarefa 3.3: Teste de equivalência SQL × `planStanding` (Spec 11.1, 17 "Equivalência") `[PERMANENTE]`

**Files:**
- Test: `backend/tests/billing-access-equivalence.test.ts`
- Create: `backend/tests/helpers/billing-seed.ts` (permanente)

- [ ] **Passo 1: helper `billing-seed.ts`**

```ts
import { sql } from 'drizzle-orm';
import type { TestDb } from './crm-test-env.js';

/** Plano Liberado para empresas criadas direto por SQL nos testes (Spec Planos 16: sem plano, a empresa é inacessível). */
export async function seedExemptPlan(db: TestDb, seed: { accountId: string; companyId: string; ownerId: string }) {
  const [plan] = await db.execute<{ id: string }>(sql`INSERT INTO company_plans (account_id, company_id, state, exempt_reason, created_by_user_id)
    VALUES (${seed.accountId}, ${seed.companyId}, 'EXEMPT', 'Teste', ${seed.ownerId}) RETURNING id`);
  return plan.id;
}

/** Leva o plano da empresa a ACTIVE com o D informado (Pix manual), para cenários de régua. */
export async function setActivePlan(db: TestDb, companyId: string, columns: { due: string; accessUntil: Date; endsAt?: Date | null; cancelRequestedAt?: Date | null; paidThrough?: string }) {
  await db.execute(sql`UPDATE company_plans SET state = 'ACTIVE', tax_id = coalesce(tax_id, '11222333000181'), tax_id_exception = true, debit_mode = 'MANUAL',
    anchor_day = ${Number(columns.due.slice(8))}, paid_through_date = ${columns.paidThrough ?? columns.due}, current_due_date = ${columns.due},
    access_until = ${columns.accessUntil.toISOString()}, ends_at = ${columns.endsAt?.toISOString() ?? null}, cancel_requested_at = ${columns.cancelRequestedAt?.toISOString() ?? null}
    WHERE company_id = ${companyId} AND state IN ('PENDING','ACTIVE','EXEMPT')`);
}
```

`tax_id_exception = true` evita conflito no índice de CNPJ quando vários testes usam o CNPJ fixo.

- [ ] **Passo 2: escrever o teste**

```ts
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accessUntil, autoCancelAt, cancelEndsAt, startOfDaySP } from '../src/billing/billing-calendar.js';
import { companyAccess, type PlanSnapshot } from '../src/billing/billing-standing.js';
import { companyOperational, companyReadable } from '../src/accounts/account-policy.js';
import { createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

// Fitness function da regra única de acesso (Spec Planos 11.1 e 17). PERMANENTE (Q1).
const D = '2027-01-10';
const at = (date: string, time = '12:00') => {
  const [h, m] = time.split(':').map(Number);
  return new Date(startOfDaySP(date).getTime() + (h * 60 + m) * 60_000);
};
const base: PlanSnapshot = { state: 'ACTIVE', debitMode: 'MANUAL', paidThroughDate: D, currentDueDate: D, accessUntil: accessUntil(D), endsAt: null, cancelRequestedAt: null };
const scenarios: Array<[string, PlanSnapshot[]]> = [
  ['em dia', [base]],
  ['perdoado em D2', [{ ...base, currentDueDate: '2027-02-10', endsAt: autoCancelAt('2027-02-10') }]],
  ['estornado após perdão (RN-28)', [{ ...base, paidThroughDate: '2027-02-10', currentDueDate: '2027-02-10', accessUntil: accessUntil('2027-02-10'), endsAt: autoCancelAt('2027-02-10') }]],
  ['cancelamento pedido em dia', [{ ...base, cancelRequestedAt: at('2027-01-05'), endsAt: cancelEndsAt(D) }]],
  ['cancelamento pedido em atraso', [{ ...base, cancelRequestedAt: at('2027-01-12'), endsAt: at('2027-01-12') }]],
  ['liberado', [{ ...base, state: 'EXEMPT' }]],
  ['cancelado com reativação pendente', [{ ...base, state: 'CANCELED' }, { ...base, state: 'PENDING' }]],
  ['cancelado com reativação expirada', [{ ...base, state: 'CANCELED' }, { ...base, state: 'EXPIRED' }]],
];
const instants = ['2027-01-06', '2027-01-07', '2027-01-10', '2027-01-11', '2027-01-15', '2027-01-16', '2027-02-12', '2027-02-16', '2027-03-01']
  .flatMap(date => [at(date, '00:00'), at(date, '12:00'), at(date, '23:59')]);

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let seed: Awaited<ReturnType<typeof seedCompany>>;
beforeAll(async () => { env = await createTestDatabase('billing_equiv'); await env.migrate(); seed = await seedCompany(env.db, 'Equivalência'); });
afterAll(async () => { await env?.drop(); });

async function replacePlans(plans: PlanSnapshot[]) {
  await env.client.unsafe(`ALTER TABLE billing_plan_events DISABLE TRIGGER billing_plan_events_immutable_trg`);
  await env.db.execute(sql`DELETE FROM billing_plan_events WHERE plan_id IN (SELECT id FROM company_plans WHERE company_id = ${seed.companyId})`);
  await env.client.unsafe(`ALTER TABLE billing_plan_events ENABLE TRIGGER billing_plan_events_immutable_trg`);
  await env.db.execute(sql`DELETE FROM company_plans WHERE company_id = ${seed.companyId}`);
  for (const plan of plans) {
    const active = plan.state === 'ACTIVE';
    await env.db.execute(sql`INSERT INTO company_plans (account_id, company_id, tax_id, tax_id_exception, state, debit_mode, anchor_day, paid_through_date, current_due_date,
      access_until, ends_at, cancel_requested_at, canceled_at, created_by_user_id)
      VALUES (${seed.accountId}, ${seed.companyId}, '11222333000181', true, ${plan.state}, ${plan.debitMode}, ${active ? 10 : null},
        ${active ? plan.paidThroughDate : null}, ${active ? plan.currentDueDate : null}, ${active ? plan.accessUntil!.toISOString() : null},
        ${plan.endsAt?.toISOString() ?? null}, ${plan.cancelRequestedAt?.toISOString() ?? null}, ${plan.state === 'CANCELED' ? sql`now()` : sql`NULL`}, ${seed.ownerId})`);
  }
}

describe('equivalência: companyReadable/companyOperational × companyAccess (Spec Planos 11.1)', () => {
  it.each(scenarios)('%s', async (_name, plans) => {
    await replacePlans(plans);
    for (const instant of instants) {
      const [row] = await env.db.execute<{ readable: boolean; operational: boolean }>(sql`SELECT ${companyReadable(sql`${seed.companyId}::uuid`)} AS readable,
        ${companyOperational(sql`${seed.companyId}::uuid`, sql`${instant.toISOString()}::timestamptz`)} AS operational`);
      const expected = companyAccess(plans, instant);
      expect({ instant: instant.toISOString(), readable: row.readable, operational: row.operational })
        .toEqual({ instant: instant.toISOString(), readable: expected !== null, operational: expected === 'OPERATIONAL' });
    }
  });
});
```

O teste apaga eventos de plano e desliga o trigger só no banco descartável dele, como dono. A aplicação não tem esse caminho.

- [ ] **Passo 3: rodar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-access-equivalence.test.ts`

Expected:
- antes da Tarefa 3.4, FAIL de compilação ou de import, porque o `Actor` ainda não tem `access`;
- depois da 3.4, PASS com `Tests  8 passed (8)`.

Uma divergência indica regra duplicada: corrija a origem (Spec 11.1 ou 5) e não o teste.

### Tarefa 3.4: Resolvedor (Spec 11.2, RN-23)

**Files:**
- Modify: `backend/src/permissions/permission-resolver.ts`. As linhas 1 a 66 são substituídas pelo conteúdo abaixo; `resolveActor` não muda.
- Modify: `packages/permissions/src/screens.ts` (novo export) e `packages/permissions/src/index.ts:12`.

- [ ] **Passo 1: `SCREEN_PERMISSIONS`**

No fim de `screens.ts`:

```ts
/** Chaves que só abrem telas: em empresa só leitura, as permissões apresentadas se reduzem a elas (Spec Planos 11.2). Calculado de SCREENS. */
export const SCREEN_PERMISSIONS: ReadonlySet<PermissionKey> = new Set(
  Object.values(SCREENS).map(screen => screen.requires as ScreenRequirement).filter((key): key is PermissionKey => key !== 'ACCOUNT_OWNER' && key !== 'ANY_MEMBER'),
);
```

Em `index.ts:12`: `export { SCREENS, SCREEN_IDS, SCREEN_PERMISSIONS, canOpenScreen } from './screens.js';`

Run: `npm run permissions:typecheck && npm run permissions:test`

Expected: sem erros e os testes existentes passando.

- [ ] **Passo 2: novo resolvedor**

```ts
import { ForbiddenException, Logger } from '@nestjs/common';
import { accountMembers, accounts, companies, companyUsers } from '@gestaonf/database/schema';
import { ALL_PERMISSIONS, ROLE_LABELS, SCREEN_PERMISSIONS, isPermissionKey, sortByCatalog, type PermissionKey, type RoleLabel } from '@gestaonf/permissions';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { companyOperational, companyReadable, userHasOperationalCompany, type AccountDb } from '../accounts/account-policy.js';
import type { CompanyAccess } from '../billing/billing-standing.js';
import { assertPolicy, BillingRequiredException, CompanyReadOnlyException, type Actor, type PermissionPolicy } from './actor.js';

/** O rótulo e o nome ficam fora do Actor: servem para apresentação e para a mensagem de só leitura. */
export type ResolvedMembership = Readonly<{ actor: Actor; roleLabel: RoleLabel; companyName: string }>;
/** Classificação obrigatória de cada ponto que revalida o vínculo (Spec Planos 11.2). */
export type AccessMode = 'read' | 'write' | 'download';
const logger = new Logger('PermissionResolver');

function membershipRows(db: AccountDb, userId: string, scope: readonly string[] | 'all') {
  return db.select({
    companyId: companyUsers.companyId, accountId: companies.accountId, ownerUserId: accounts.ownerUserId, companyName: companies.tradeName,
    memberUserId: accountMembers.userId, roleLabel: accountMembers.roleLabel, permissions: accountMembers.permissions,
    operational: sql<boolean>`${companyOperational(companies.id)}`,
  }).from(companyUsers)
    .innerJoin(companies, eq(companies.id, companyUsers.companyId))
    .innerJoin(accounts, eq(accounts.id, companies.accountId))
    .leftJoin(accountMembers, and(eq(accountMembers.accountId, companies.accountId), eq(accountMembers.userId, companyUsers.userId)))
    .where(and(eq(companyUsers.userId, userId), eq(companyUsers.status, 'ACTIVE'), eq(companies.status, 'ACTIVE'), companyReadable(companies.id),
      ...(scope === 'all' ? [] : [inArray(companyUsers.companyId, [...scope])])))
    .orderBy(asc(companyUsers.companyId));
}
type MembershipRow = Awaited<ReturnType<typeof membershipRows>>[number];

function toMembership(row: MembershipRow, userId: string): ResolvedMembership {
  const accountOwner = row.ownerUserId === userId;
  if (!accountOwner && row.memberUserId === null) logger.warn({ event: 'permission_row_missing', userId, companyId: row.companyId });
  const permissions = accountOwner ? ALL_PERMISSIONS : (row.permissions ?? []).filter(isPermissionKey);
  const roleLabel: RoleLabel = accountOwner ? 'OWNER' : ROLE_LABELS.find(label => label === row.roleLabel) ?? 'COLLABORATOR';
  const access: CompanyAccess = row.operational ? 'OPERATIONAL' : 'READ_ONLY';
  return { roleLabel, companyName: row.companyName, actor: { userId, companyId: row.companyId, accountId: row.accountId, accountOwner, permissions: new Set(permissions), access } };
}

export async function hasOperationalCompany(db: AccountDb, userId: string): Promise<boolean> {
  const [row] = await db.execute<{ ok: boolean }>(sql`select ${userHasOperationalCompany(userId)} as ok`);
  return row?.ok === true;
}

/**
 * Única consulta de autorização (Spec 7.1 e Spec Planos 11.2): vínculo ativo, empresa legível, acesso por empresa,
 * titularidade e permissões efetivas. Usuário travado (nenhuma empresa operacional entre todos os vínculos) recebe lista vazia.
 */
export async function resolveMemberships(db: AccountDb, userId: string, scope: readonly string[] | 'all'): Promise<ResolvedMembership[]> {
  if (scope !== 'all' && scope.length === 0) return [];
  const rows = await membershipRows(db, userId, scope);
  if (!rows.length) return [];
  const locked = scope === 'all' ? !rows.some(row => row.operational) : !(await hasOperationalCompany(db, userId));
  return locked ? [] : rows.map(row => toMembership(row, userId));
}

/** Só para GET /companies e billing: as empresas legíveis mesmo com o usuário travado, todas LOCKED (Spec Planos 9). */
export async function resolveCompanyList(db: AccountDb, userId: string): Promise<Array<{ membership: ResolvedMembership; access: CompanyAccess | 'LOCKED' }>> {
  const rows = await membershipRows(db, userId, 'all');
  const locked = !rows.some(row => row.operational);
  return rows.map(row => {
    const membership = toMembership(row, userId);
    return { membership, access: locked ? 'LOCKED' : membership.actor.access };
  });
}

export async function resolveActor(db: AccountDb, userId: string, companyId: string): Promise<Actor | null> {
  const [membership] = await resolveMemberships(db, userId, [companyId]);
  return membership?.actor ?? null;
}

/** Forma pública das permissões efetivas (Spec 8.1). Em só leitura, só as chaves de tela (Spec Planos 11.2): os botões de escrita somem. */
export function presentMembership(membership: ResolvedMembership) {
  const visible = membership.actor.access === 'READ_ONLY'
    ? [...membership.actor.permissions].filter(key => SCREEN_PERMISSIONS.has(key))
    : membership.actor.permissions;
  return { roleLabel: membership.roleLabel, accountOwner: membership.actor.accountOwner, permissions: sortByCatalog(visible), role: membership.roleLabel };
}

/** Nega escrita e download em empresa só leitura. Único ponto que lança COMPANY_READ_ONLY para vínculos resolvidos. */
export function assertMembershipMode(membership: ResolvedMembership, mode: AccessMode, entry: string): void {
  if (mode === 'read' || membership.actor.access === 'OPERATIONAL') return;
  logger.warn({ event: 'company_read_only_denied', userId: membership.actor.userId, companyId: membership.actor.companyId, mode, entry });
  throw new CompanyReadOnlyException(membership.companyName);
}

/** Sem vínculo resolvido: travado recebe BILLING_REQUIRED; os demais, a negação de sempre. */
export async function missingMembershipError(db: AccountDb, userId: string) {
  return (await hasOperationalCompany(db, userId)) ? new ForbiddenException('Sem acesso à empresa') : new BillingRequiredException();
}

/**
 * Revalida, dentro da transação de escrita (ou do serviço), o vínculo ativo, uma política e o modo de acesso.
 * Fecha a janela entre o guard e a escrita, inclusive o bloqueio que acontece nesse intervalo.
 */
export async function requireMembershipPolicy(db: AccountDb, userId: string, companyId: string, policy: PermissionPolicy, entry: string, mode: AccessMode): Promise<ResolvedMembership> {
  const [membership] = await resolveMemberships(db, userId, [companyId]);
  if (!membership) throw await missingMembershipError(db, userId);
  assertPolicy(membership.actor, policy, entry);
  assertMembershipMode(membership, mode, entry);
  return membership;
}

export function requireMembershipPermission(db: AccountDb, userId: string, companyId: string, key: PermissionKey, entry: string, mode: AccessMode): Promise<ResolvedMembership> {
  return requireMembershipPolicy(db, userId, companyId, { kind: 'all', keys: [key] }, entry, mode);
}
```

- [ ] **Passo 3: classificar as chamadas (o compilador aponta todas)**

Run: `npm run backend:typecheck`

Expected: erros "Expected 6 arguments" nas chamadas abaixo. Acrescente o 6º argumento conforme a tabela.

| Chamada | `mode` |
|---|---|
| `companies/companies.service.ts:73` (`updateInTx`) | `'write'` |
| `companies/company-logo.service.ts:45, 75, 120` | `'write'` |
| `companies/company-settings.service.ts:18` (GET) | `'read'` |
| `companies/company-settings.service.ts:26` (PATCH) | `'write'` |
| `finance/finance-manual.service.ts:63` | `'write'` |
| `fiscal/certificate.service.ts:185, 193, 218` | `'write'` |
| `fiscal/fiscal.service.ts:54, 79, 102, 129, 211, 231, 251` | `'write'` |
| `fiscal/nfse-document-actions.service.ts:35, 80, 108` | `'write'` |
| `fiscal/nfse-document-actions.service.ts:135` (reconcile de evento) | `'read'` ⚠ |
| `fiscal/nfse-issuance.service.ts:44, 54, 116` | `'write'` |
| `fiscal/nfse-issuance.service.ts:166, 171` (reconcile de DPS) | `'read'` ⚠ |
| `fiscal/nfse-readiness.service.ts:23` (GET) | `'read'` |
| `fiscal/nfse-readiness.service.ts:77` (teste de conexão) | `'write'` |
| `sales/sales.service.ts:549` | `'write'` |

⚠ **Reconcile (RN-26, "a NFS-e já solicitada ou em transmissão termina e reconcilia normalmente"):**
- Leia as duas funções. Se só consultam o Sefin e atualizam o estado da emissão já pedida, use `'read'`, e a rota recebe `@ReadOnlySafe()` na Tarefa 3.7.
- Reenfileirar `nfse.process` de DPS ou evento já pedido (RESERVED, READY ou PENDING) é terminar o que foi pedido (RN-26), mesmo que faça o primeiro envio à SEFIN: use `'read'` e `@ReadOnlySafe()`. Use `'write'` só se a função puder criar DPS ou evento novo, ou mudar os dados da nota.
- Registre a escolha na entrega.

As outras falhas de compilação desta etapa:
- os construtores de `Actor` fora do resolvedor (o compilador aponta);
- os imports de `companyAvailable`, tratados na Tarefa 3.5.

- [ ] **Passo 4: usos diretos de `resolveMemberships` e `resolveActor`**

| Arquivo:linha | Ação |
|---|---|
| `companies/companies.service.ts:28` (`list`) | Tarefa 3.8 |
| `companies/companies.service.ts:40` (`get`) | sem mudança (legível) |
| `emails/emails.service.ts:60` | Leia o trecho. Se cria ou envia mensagem da empresa, acrescente `assertMembershipMode(membership, 'write', '<entrada>')` logo depois da resolução |
| `fiscal/nfse-requester.ts:11` | Troque `resolveMemberships` por `resolveRequesterMembership` (variante para workers, abaixo). Sem `assertMembershipMode`: o worker termina o que já foi pedido (RN-26), e a permissão fiscal continua conferida |
| `fiscal/nfse-rejections.service.ts:23`, `whatsapp/whatsapp-link.service.ts:43` | sem mudança (leitura) |
| `assistant/execution-context.ts:38`, `assistant/media/received-media.service.ts:159` | só compilação nesta etapa; o comportamento fica na Etapa 6 |

**Variante para workers (E11, RN-26)** em `permissions/permission-resolver.ts`, logo depois de `resolveCompanyList`:

```ts
/**
 * Só para workers que terminam operação já pedida (RN-26): vínculo ativo, empresa legível e permissões efetivas,
 * sem o corte de usuário travado. A regra de acesso continua em account-policy (companyReadable). Rotas HTTP e Nero não usam.
 */
export async function resolveRequesterMembership(db: AccountDb, userId: string, companyId: string): Promise<ResolvedMembership | null> {
  const [row] = await membershipRows(db, userId, [companyId]);
  return row ? toMembership(row, userId) : null;
}
```

Em `fiscal/nfse-requester.ts`: `const requester = await resolveRequesterMembership(db, userId, companyId);`, mantendo `if (!requester || !can(requester.actor, key)) throw ...`.

### Tarefa 3.5: Pontos de `companyAvailable` (Spec 11.4)

**Files:** os arquivos da tabela abaixo.

- [ ] **Passo 1: trocar o predicado em cada ponto**

| Arquivo:linha | Troca |
|---|---|
| `crm/crm-policy.service.ts:18` | `companyReadable`. `access(ctx, db)` passa a `access(ctx, mode: AccessMode, db = this.database.db)`. Depois de `resolveActor`, se `mode !== 'read'` e `actor.access === 'READ_ONLY'`, lance `CompanyReadOnlyException` com o nome da empresa (acrescente `tradeName: companies.tradeName` ao select da linha 16). Classifique as cerca de 54 chamadas pela mesma regra: serviço de GET ou ferramenta de leitura do Nero usa `'read'`; o PDF da proposta usa `'download'`; o restante usa `'write'`. O compilador aponta cada uma |
| `files/files.service.ts:80` | `companyReadable`. `access(ctx, mode, db)` com a mesma regra: listar usa `'read'`; o acesso ao arquivo (`:id/access`) usa `'download'`; upload e remoção usam `'write'`. O nome da empresa entra no select |
| `companies/company-logo.service.ts:153` | `companyReadable` |
| `crm/form-submission.service.ts:61, 142` | `companyOperational` (o fluxo existente já responde `formInactive()` quando não disponível) |
| `crm/meeting-reminder.service.ts:46` | `companyOperational` |
| `emails/email-dispatch.service.ts:58` | `companyOperational` |
| `emails/email-dispatch.service.ts:68` | o vínculo usa `companyReadable`. Acrescente `operational: sql<boolean>\`${companyOperational(companies.id)}\`` ao select. Com `operational = false`, a mensagem é cancelada com `lastErrorCode = 'COMPANY_READ_ONLY'`: use o mesmo caminho de `cancel()` da linha 59 se ele aceitar código; senão, grave `sendStatus = 'CANCELED'` (ou `'UNKNOWN'` quando `mayHaveSent`), como em `finish` (Q3) |
| `fiscal/accountant-xml-delivery.service.ts:133` | `companyOperational` |
| `whatsapp/whatsapp-link.service.ts:35` | `companyReadable` |
| `whatsapp/whatsapp-link.service.ts:82, 151` | `companyOperational` |

- [ ] **Passo 2: typecheck**

Run: `npm run backend:typecheck`

Expected: sem erros, e `grep -rn "companyAvailable" backend/src` sem resultado.

### Tarefa 3.6: Decoradores e guards (Spec 11.3)

**Files:**
- Modify: `backend/src/permissions/permission.decorators.ts` (acrescentar no fim);
- Modify: `backend/src/auth/access.guard.ts:36-55`;
- Modify: `backend/src/auth/company-scope.guard.ts:36-60`.

- [ ] **Passo 1: decoradores**

```ts
const DOWNLOAD_KEY = Symbol('gestaonf:download');
const READ_ONLY_SAFE_KEY = Symbol('gestaonf:read-only-safe');

function flag(key: symbol): MethodDecorator {
  return (_target, propertyKey, descriptor) => {
    if (typeof descriptor.value !== 'function') throw new Error(`${String(propertyKey)}: marcação exige um método`);
    Reflect.defineMetadata(key, true, descriptor.value);
  };
}
/** GET que entrega arquivo (PDF, XML, CSV, anexo): negado em empresa só leitura (Spec Planos 11.3). Comente o motivo no uso. */
export const Download = () => flag(DOWNLOAD_KEY);
/** Rota não-GET que só consulta e pode rodar em empresa só leitura. Comente o motivo no uso (Spec Planos 11.3). */
export const ReadOnlySafe = () => flag(READ_ONLY_SAFE_KEY);
export const downloadOf = (handler: unknown) => typeof handler === 'function' && Reflect.getOwnMetadata(DOWNLOAD_KEY, handler) === true;
export const readOnlySafeOf = (handler: unknown) => typeof handler === 'function' && Reflect.getOwnMetadata(READ_ONLY_SAFE_KEY, handler) === true;
```

- [ ] **Passo 2: `CompanyGuard`**

Substitua o corpo de `canActivate` (linhas 39 a 53):

```ts
    const request = context.switchToHttp().getRequest<RequestContext>();
    const companyId = request.headers['x-company-id'];
    if (!companyId || Array.isArray(companyId) || !z.uuid().safeParse(companyId).success) throw new ForbiddenException('Informe X-Company-Id válido');
    const [membership] = await resolveMemberships(this.database.db, request.userId!, [companyId]);
    if (!membership) throw await missingMembershipError(this.database.db, request.userId!);
    const entry = routeEntry(request);
    const handler = context.getHandler();
    const policy = policyOf(handler);
    if (!policy) {
      this.logger.error({ event: 'permission_policy_missing', entry });
      throw new ForbiddenException('Rota sem política de permissão');
    }
    assertPolicy(membership.actor, policy, entry);
    const mode: AccessMode = downloadOf(handler) ? 'download' : READ_METHODS.has(request.method) || readOnlySafeOf(handler) ? 'read' : 'write';
    assertMembershipMode(membership, mode, entry);
    request.companyId = membership.actor.companyId;
    request.actor = membership.actor;
    return true;
```

Acima da classe: `const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);`. Ajuste os imports: `resolveMemberships`, `missingMembershipError`, `assertMembershipMode` e `type AccessMode` de `permission-resolver.js`; `downloadOf` e `readOnlySafeOf` de `permission.decorators.js`. `resolveActor` deixa de ser importado aqui.

- [ ] **Passo 3: `CompanyScopeGuard`**

1. Logo depois de `const memberships = await resolveMemberships(...)`, insira:

```ts
    if (!memberships.length && !(await hasOperationalCompany(this.database.db, request.userId!))) throw new BillingRequiredException();
```

2. Depois do bloco `if (requested ? ... )` que lança "Sem acesso", insira:

```ts
    // Spec Planos 11.3: em download, `all` exclui as só leitura; companyIds com uma delas é negado.
    let usable = memberships;
    if (downloadOf(context.getHandler())) {
      const readOnly = memberships.find(m => m.actor.access === 'READ_ONLY');
      if (readOnly && (requested || memberships.every(m => m.actor.access === 'READ_ONLY'))) assertMembershipMode(readOnly, 'download', entry);
      usable = memberships.filter(m => m.actor.access === 'OPERATIONAL');
    }
```

3. Troque `memberships` por `usable` nas duas linhas seguintes (`allowed` e `denied`).

### Tarefa 3.7: Marcar rotas (Spec 11.3)

**Files:** os controllers abaixo. Confira as linhas lendo cada controller; a Spec mapeou as rotas.

- [ ] **Passo 1: `@Download()`**, com um comentário curto de motivo em cada uso. Exemplo: `@Download() // PDF da proposta (Spec Planos 11.3)`.
  - `crm/proposals.controller.ts:65`;
  - `fiscal/nfse.controller.ts:46, 66, 114`;
  - `fiscal/nfse-xml-export.controller.ts:27`;
  - `reports/reports-overview.controller.ts:42, 53`;
  - `reports/reports.controller.ts:22, 30, 37`;
  - `files/files.controller.ts:38`.

  O logo (`company-logo.controller.ts:18`) e o avatar não recebem a marcação.
- [ ] **Passo 2: `@ReadOnlySafe()`** nas rotas de reconcile, somente se a Tarefa 3.4 Passo 3 classificou a chamada como `'read'`. Comentário: `// RN-26: reconciliar NFS-e já pedida não emite nada`.

### Tarefa 3.8: Empresas: lista, vaga atômica e trava do CNPJ (RN-05, RN-07, Spec 9 e 14)

**Files:**
- Modify: `backend/src/companies/companies.service.ts:27-56, 71-88`;
- Modify: `backend/src/accounts/accounts.service.ts:14-18` (`owner`) e `32-39` (`companyAccount`).

- [ ] **Passo 1: `accounts.service.ts`**

1. Na linha 17, a condição de `requireActive` passa a aceitar `PLANS`, igual ao CHECK `account_subscriptions_period_chk`:

```ts
    if (requireActive && (row.account.status !== 'ACTIVE' || row.subscription.status !== 'ACTIVE' || (!['LEGACY_DEV', 'PLANS'].includes(row.subscription.source) && (!row.subscription.currentPeriodEndsAt || row.subscription.currentPeriodEndsAt <= new Date())))) throw new ForbiddenException('Contratação não habilitada');
```

2. Substitua `companyAccount` (linhas 32 a 39):

```ts
  /**
   * Contratação onde a vaga é procurada (Spec Planos 11.7 e Q5): a pedida, se do titular, ou a ACTIVE mais antiga dele.
   * Não cria contratação nem libera acesso: a vaga vem de company_plans.
   */
  async planSlotAccount(tx: AccountTx, userId: string, requestedId?: string) {
    if (requestedId) return (await this.owner(requestedId, userId, tx, true, true)).account.id;
    const [oldest] = await tx.select({ id: accounts.id }).from(accounts)
      .where(and(eq(accounts.ownerUserId, userId), eq(accounts.status, 'ACTIVE'))).orderBy(accounts.createdAt).limit(1);
    if (!oldest) throw new PlanRequiredException();
    return (await this.owner(oldest.id, userId, tx, true, true)).account.id;
  }
```

`localAccountActivationAllowed` e `createInTx` ficam como estão: deixam de dar acesso porque o gate não olha mais `account_subscriptions` (11.7). `applySubscription` não muda.

- [ ] **Passo 2: `companies.service.ts`, `list` (linhas 27 a 37)**

```ts
  async list(userId: string) {
    const entries = await resolveCompanyList(this.database.db, userId);
    if (!entries.length) return [];
    const rows = await this.database.db.select({ id: companies.id, tradeName: companies.tradeName, accountId: companies.accountId, logoId: companies.logoId })
      .from(companies).where(inArray(companies.id, entries.map(entry => entry.membership.actor.companyId)));
    const byId = new Map(rows.map(row => [row.id, row]));
    return entries.flatMap(({ membership, access }) => {
      const row = byId.get(membership.actor.companyId);
      return row ? [{ ...row, ...presentMembership(membership), access }] : [];
    });
  }
```

O campo `billing` entra na Etapa 4, por `billing-views.ts`.

- [ ] **Passo 3: `create` (linhas 46 a 56)**

```ts
  async create(userId: string, input: z.output<typeof createCompanySchema>) {
    this.validateTaxId(input.taxId);
    this.validateTaxRegime(input.simplesNationalOption, input.simplesIbsCbsRegime);
    const company = await this.database.db.transaction(async (tx) => {
      const accountId = await this.accounts.planSlotAccount(tx, userId, input.accountId);
      const [created] = await tx.insert(companies).values({ ...input, ...fixedTaxRegimes(input.simplesNationalOption), accountId, kind: COMPANY_KIND }).returning();
      // RN-05, Spec Planos 14: consumo atômico da vaga, na mesma transação do INSERT; SKIP LOCKED faz o concorrente cair em PLAN_REQUIRED.
      // A vaga do CNPJ informado (tax_id = NULL nunca casa); tax_id normalizado como em companies.schemas.
      const [slot] = await tx.execute<{ id: string }>(sql`UPDATE company_plans SET company_id = ${created.id}, version = version + 1, updated_at = now()
        WHERE id = (SELECT id FROM company_plans WHERE account_id = ${accountId} AND company_id IS NULL AND state = 'ACTIVE' AND now() < access_until
                    AND tax_id = ${input.taxId ?? null} ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
        RETURNING id`);
      if (!slot) {
        // Vaga livre de outro documento? SELECT sem trava: só escolhe a mensagem e não pode fazer um concorrente pular a própria vaga.
        const [other] = await tx.execute(sql`SELECT 1 FROM company_plans WHERE account_id = ${accountId} AND company_id IS NULL AND state = 'ACTIVE'
          AND now() < access_until LIMIT 1`);
        throw other ? new PlanTaxIdMismatchException() : new PlanRequiredException();
      }
      await tx.execute(sql`INSERT INTO billing_plan_events (plan_id, event_type, actor, actor_user_id, data)
        VALUES (${slot.id}, 'SLOT_CONSUMED', 'USER', ${userId}, ${JSON.stringify({ companyId: created.id })}::jsonb)`);
      await tx.insert(companyUsers).values({ companyId: created.id, userId, role: 'OWNER' });
      return created;
    });
    return { ...company, roleLabel: 'OWNER' as const, accountOwner: true, permissions: [...ALL_PERMISSIONS], role: 'OWNER' as const, access: 'OPERATIONAL' as const };
  }
```

- [ ] **Passo 4: `updateInTx` (RN-07)**

Depois de calcular `nextTaxId` (linha 76) e antes da checagem de certificado:

```ts
    if (nextTaxId !== before.taxId) {
      // RN-07: o CNPJ de empresa com plano só muda pelo suporte; a legada sem CNPJ preenche uma vez, se ele estiver livre.
      const [plan] = await tx.execute<{ id: string; tax_id: string | null }>(sql`SELECT id, tax_id FROM company_plans
        WHERE company_id = ${companyId} AND state IN ('PENDING','ACTIVE','EXEMPT') FOR UPDATE`);
      if (plan) {
        if (before.taxId !== null || plan.tax_id !== null || nextTaxId === null) throw new TaxIdLockedException();
        try {
          await tx.execute(sql`UPDATE company_plans SET tax_id = ${nextTaxId}, version = version + 1, updated_at = now() WHERE id = ${plan.id}`);
        } catch (error) {
          if (violatedConstraint(error) === 'company_plans_tax_id_current_uq') throw new TaxIdInUseException();
          throw error;
        }
      }
    }
```

Imports:
- `sql` (já existe);
- `violatedConstraint` de `../common/validate.js`;
- as exceções de `../billing/billing-errors.js`;
- `resolveCompanyList` de `permission-resolver.js`.

O Nero usa `updateInTx`, então fica coberto.

- [ ] **Passo 5: typecheck**

Run: `npm run backend:typecheck`

Expected: sem erros.

### Tarefa 3.9: Convites e gestão de acesso (Spec 11.3 ajustada)

**Files:**
- Modify: `backend/src/users/users.service.ts`:
  - criação de convite (perto da linha 170);
  - acesso do convite (perto das linhas 235 a 239);
  - `applyCompanies` (linhas 354 a 367);
  - `owner(..., true, true)` da linha 270, já coberto pela Tarefa 3.8 Passo 1.

- [ ] **Passo 1: aplicar o mesmo predicado nos três pontos**

| Ponto | Chamada |
|---|---|
| Criação de convite, depois de `selected(...)` | `await assertCompaniesOperational(tx, input.companyIds)` |
| Edição de acesso do convite, quando `companiesChanged` | `await assertCompaniesOperational(tx, input.companyIds.filter(id => !current.includes(id)))` (só as acrescentadas) |
| `applyCompanies` | `await assertCompaniesOperational(tx, companyIds.filter(id => !before.some(r => r.status === 'ACTIVE' && r.companyId === id)))` (só as acrescentadas) |

A aceitação do convite (`grant`) não muda. Ver "Fora do escopo".

### Tarefa 3.10: Helpers e fixtures de teste (Spec 16 "Testes existentes")

**Files:**
- Modify: `backend/tests/helpers/crm-test-env.ts:115-130` (`seedCompany`);
- Modify: os inserts diretos de empresa:
  - `tests/nfse-fixtures.ts:55-57`;
  - `tests/crm-status-automation.test.ts:125-126`;
  - `tests/helpers/nero-multicompany-kit.ts:172, 178`;
  - `tests/nero-company-isolation.test.ts:152`;
  - `tests/nero-crm-fixture.ts:92`;
  - `tests/nero-users-eval.live.test.ts:67`;
  - `tests/nero-users.test.ts:58`.

- [ ] **Passo 1: `seedCompany`**

Antes do `return`:

```ts
  // Spec Planos 16: sem plano a empresa é inacessível. Testes que param numa migration anterior à 0083 não têm a tabela.
  const [{ ready }] = await db.execute<{ ready: boolean }>(sql`SELECT to_regclass('public.company_plans') IS NOT NULL AS ready`);
  if (ready) await seedExemptPlan(db, { accountId: account.id, companyId: company.id, ownerId: user.id });
```

Com o import de `seedExemptPlan` de `./billing-seed.js`.

- [ ] **Passo 2: inserts diretos**

Em cada arquivo listado, depois do insert da empresa, chame `seedExemptPlan(db, { accountId, companyId, ownerId })` com as variáveis locais. O dono é o `owner_user_id` da conta.

Run: `grep -rn "INSERT INTO companies\|insert(s.companies)" backend/tests`

Expected: cada ocorrência fora das migrations antigas tem `seedExemptPlan` logo depois. Encontrar outra ocorrência é esperado; trate-a do mesmo modo e registre na entrega.

- [ ] **Passo 3: suíte completa**

Run: `npm run backend:test` (raiz).

Expected: todos os testes passando.

Classificação das falhas, para devolver ao Arquiteto, sem ajustar o teste antigo:
- teste que cria empresa por `POST /companies` agora recebe `PLAN_REQUIRED`. Isso é esperado (RN-05): ajuste o teste para semear um plano ACTIVE com vaga (`company_id` NULL) antes da chamada;
- qualquer outra falha é **defeito**.

### Tarefa 3.11: Testes de enforcement e concorrência (Spec 17 "Enforcement" e "Concorrência", Q1) `[PERMANENTE]`

**Files:**
- Test: `backend/tests/billing-enforcement.test.ts` (resolvedor, guard, convites e RN-07);
- Test: `backend/tests/billing-enforcement-routes.test.ts` (varredura de rotas e fitness);
- Test: `backend/tests/billing-concurrency.test.ts` (a vaga; a Etapa 4 acrescenta checkout e pagar).

- [ ] **Passo 1: `billing-enforcement.test.ts`**

Inclua o bloco `describe('solicitante de NFS-e travado (RN-26)')`, com o colaborador travado de B recebendo `sales.nfse_issue`:
- `assertRequesterAllowed(db, B, colaborador, 'sales.nfse_issue')` resolve sem erro;
- `resolveMemberships(db, colaborador, [B])` continua `[]` (o corte vale para HTTP);
- sem `sales.nfse_issue`, ou com o vínculo `INACTIVE`, lança "O solicitante não possui mais permissão fiscal…";
- B só com plano `EXPIRED` (não legível) também lança.

Cenário base:
- `seedCompany` A (EXEMPT, operacional) e B na mesma conta, criada por SQL com `company_users` OWNER, `seedExemptPlan` e depois `setActivePlan(db, B, { due: '2026-01-01', accessUntil: new Date('2026-01-07T03:00:00Z') })`, o que deixa B só leitura;
- um colaborador `seedMember` só em B, que fica travado.

Casos, cada um com `expect` explícito:
1. `resolveMemberships(titular, 'all')`: A com `access: 'OPERATIONAL'` e B com `'READ_ONLY'`.
2. `resolveMemberships(colaborador, 'all')` devolve `[]`, e `resolveCompanyList(colaborador)` devolve B com `access: 'LOCKED'`.
3. `presentMembership` de B devolve só chaves de `SCREEN_PERMISSIONS`: `permissions.every(k => SCREEN_PERMISSIONS.has(k))`, e não contém `sales.create`.
4. `requireMembershipPermission(..., 'company.edit', 'teste', 'write')` em B rejeita com `code: 'COMPANY_READ_ONLY'`; com `'read'`, resolve.
5. **Bloqueio entre o guard e a escrita:** resolva o vínculo de A, rode `setActivePlan` em A com `accessUntil` no passado e chame `requireMembershipPolicy(..., 'write')` dentro de `env.db.transaction`. Espera-se `COMPANY_READ_ONLY`, porque B continua legível e o titular ainda tem... **Atenção:** com A e B só leitura, o titular fica travado e o código esperado passa a ser `BILLING_REQUIRED`. Use uma terceira empresa C operacional para manter o titular destravado e espere `COMPANY_READ_ONLY`.
6. **HTTP** (`createHttpApp(env.db, CompaniesModule)`):
   - `PATCH /companies/current` com `x-company-id` B: 403 `COMPANY_READ_ONLY`;
   - `GET /companies/current` com B: 200;
   - com o colaborador: `GET /companies` responde 200 com `[{ access: 'LOCKED' }]`, e `GET /companies/current` com B responde 403 `BILLING_REQUIRED`.
7. **RN-07:** `PATCH /companies/current` em A trocando o CNPJ dá 409 `TAX_ID_LOCKED`. Numa empresa legada sem CNPJ e com plano EXEMPT sem `tax_id`, o primeiro preenchimento dá 200 e o plano recebe o CNPJ; o segundo dá 409. Com o CNPJ já usado por outro plano, sem exceção, a resposta é 409 `TAX_ID_IN_USE`.
8. **Convite** (`createHttpApp(env.db, UsersModule)`): `POST /user-invitations` com `companyIds: [B]` dá 403 `COMPANY_READ_ONLY`; com `[A]`, 202.
9. **RLS (11.6):** dentro de uma rota de leitura em B, `app.company_ids` contém B. Use `recordAppQueries` como nos testes de RLS existentes, ou consulte `current_setting('app.company_ids')` por um serviço. Para o colaborador travado, nenhuma rota de empresa chega a abrir contexto.

- [ ] **Passo 2: `billing-enforcement-routes.test.ts`**

```ts
import 'reflect-metadata';
import { Module, RequestMethod, type Type } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { featureModules } from '../src/app.module.js';
import { CompanyGuard } from '../src/auth/access.guard.js';
import { CompanyScopeGuard } from '../src/auth/company-scope.guard.js';
import { downloadOf, readOnlySafeOf } from '../src/permissions/permission.decorators.js';
import { issueTokensAtCurrentVersion } from './helpers/auth-test-kit.js';
import { seedExemptPlan, setActivePlan } from './helpers/billing-seed.js';
import { createHttpApp, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

// Spec Planos 11.3 e 17: varredura de todas as rotas de featureModules. PERMANENTE (Q1).
type Route = { id: string; method: string; path: string; handler: unknown; guards: unknown[] };

function controllersOf(entry: unknown, seen = new Set<unknown>()): Type[] {
  const resolved = typeof entry === 'object' && entry && 'forwardRef' in entry ? (entry as { forwardRef: () => unknown }).forwardRef() : entry;
  const target = typeof resolved === 'function' ? resolved : (resolved as { module?: unknown } | null)?.module;
  if (typeof target !== 'function' || seen.has(target)) return [];
  seen.add(target);
  const own = (Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, target) ?? []) as Type[];
  const imports = (Reflect.getMetadata(MODULE_METADATA.IMPORTS, target) ?? []) as unknown[];
  return [...own, ...imports.flatMap(child => controllersOf(child, seen))];
}

function routesOf(controller: Type): Route[] {
  const base = [Reflect.getMetadata(PATH_METADATA, controller)].flat()[0] ?? '';
  const classGuards = (Reflect.getMetadata(GUARDS_METADATA, controller) ?? []) as unknown[];
  return Object.getOwnPropertyNames(controller.prototype).flatMap(name => {
    const handler = controller.prototype[name];
    if (name === 'constructor' || typeof handler !== 'function' || Reflect.getMetadata(METHOD_METADATA, handler) === undefined) return [];
    const sub = [Reflect.getMetadata(PATH_METADATA, handler)].flat()[0] ?? '';
    const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number];
    const path = `/${[base, sub].filter(Boolean).join('/')}`.replace(/\/+/g, '/');
    return [{ id: `${controller.name}.${name}`, method, path, handler, guards: [...classGuards, ...((Reflect.getMetadata(GUARDS_METADATA, handler) ?? []) as unknown[])] }];
  });
}

const ROUTES = [...new Set(featureModules.flatMap(module => controllersOf(module)))].flatMap(routesOf);
const companyRoutes = ROUTES.filter(route => route.guards.includes(CompanyGuard));
const scopeRoutes = ROUTES.filter(route => route.guards.includes(CompanyScopeGuard));
const url = (path: string) => path.replace(/:[A-Za-z]+/g, () => randomUUID());

/** Nomes de arquivo que não são download, cada um com motivo (Spec Planos 11.3). */
const NOT_DOWNLOAD = new Map<string, string>([
  // Preencher pelo Passo 3: rota → motivo. Exemplo esperado: o logo da empresa, que é exibição e não download.
]);
/** Rotas com @ReadOnlySafe(), cada uma com motivo (Spec Planos 11.3 e 11.5). */
const READ_ONLY_SAFE = new Map<string, string>([
  ['NfseController.reconcile', 'RN-26: termina a DPS já pedida'],
  ['NfseController.reconcileEvent', 'RN-26: termina o evento já pedido'],
  // Etapa 6: ['SupportController.send', 'Spec 11.5: conversa; ferramentas filtradas por mode'],
  //          ['SupportController.reset', 'Spec 11.5: limpa só a conversa do usuário'],
]);
/** Rotas não-GET sem CompanyGuard, cada uma com motivo: auth, perfil, contratação, convites, públicas e webhooks. */
const NON_COMPANY_WRITES = new Map<string, string>([
  // Preencher pelo Passo 3: rota → motivo.
]);

describe('fitness de rotas (Spec Planos 11.3)', () => {
  it('GET com nome de arquivo tem @Download() ou exceção justificada', () => {
    const suspicious = [...companyRoutes, ...scopeRoutes].filter(route => route.method === 'GET' && /pdf|xml|csv|export|download|access/i.test(route.path));
    expect(suspicious.filter(route => !downloadOf(route.handler) && !NOT_DOWNLOAD.has(route.id)).map(route => route.id)).toEqual([]);
  });
  it('rota com @ReadOnlySafe() está na lista justificada', () => {
    expect(ROUTES.filter(route => readOnlySafeOf(route.handler)).map(route => route.id).sort()).toEqual([...READ_ONLY_SAFE.keys()].sort());
  });
  it('rota não-GET sem CompanyGuard está na lista justificada', () => {
    const writes = ROUTES.filter(route => !['GET', 'HEAD', 'OPTIONS'].includes(route.method) && !route.guards.includes(CompanyGuard));
    expect(writes.filter(route => !NON_COMPANY_WRITES.has(route.id)).map(route => `${route.id} ${route.method} ${route.path}`)).toEqual([]);
  });
});

describe('varredura HTTP com empresa só leitura e usuário travado (Spec Planos 17)', () => {
  let env: Awaited<ReturnType<typeof createTestDatabase>>;
  let app: NestFastifyApplication;
  let owner: { authorization: string };
  let locked: { authorization: string };
  let readOnlyCompany: string;

  beforeAll(async () => {
    env = await createTestDatabase('billing_routes');
    await env.migrate();
    const seed = await seedCompany(env.db, 'Operacional');
    const [{ id }] = await env.db.execute<{ id: string }>(sql`INSERT INTO companies (account_id, trade_name) VALUES (${seed.accountId}, 'Bloqueada') RETURNING id`);
    readOnlyCompany = id;
    await env.db.execute(sql`INSERT INTO company_users (company_id, user_id, role) VALUES (${id}, ${seed.ownerId}, 'OWNER')`);
    await seedExemptPlan(env.db, { accountId: seed.accountId, companyId: id, ownerId: seed.ownerId });
    await setActivePlan(env.db, id, { due: '2026-01-01', accessUntil: new Date('2026-01-07T03:00:00Z') });
    const lockedSeed = await seedCompany(env.db, 'Só desta pessoa');
    await setActivePlan(env.db, lockedSeed.companyId, { due: '2026-01-01', accessUntil: new Date('2026-01-07T03:00:00Z') });
    @Module({ imports: featureModules }) class AllFeatures {}
    app = await createHttpApp(env.db, AllFeatures);
    owner = { authorization: `Bearer ${(await issueTokensAtCurrentVersion(app, seed.ownerId)).accessToken}` };
    locked = { authorization: `Bearer ${(await issueTokensAtCurrentVersion(app, lockedSeed.ownerId)).accessToken}` };
  });
  afterAll(async () => { await app?.close(); await env?.drop(); });

  it('só leitura: escrita e download dão COMPANY_READ_ONLY; leitura não', async () => {
    const wrong: string[] = [];
    for (const route of companyRoutes) {
      const response = await app.inject({ method: route.method as 'GET', url: url(route.path), headers: { ...owner, 'x-company-id': readOnlyCompany }, payload: route.method === 'GET' ? undefined : {} });
      const code = response.statusCode === 403 ? response.json().code : null;
      const blocked = downloadOf(route.handler) || (!['GET', 'HEAD', 'OPTIONS'].includes(route.method) && !readOnlySafeOf(route.handler));
      if (blocked !== (code === 'COMPANY_READ_ONLY')) wrong.push(`${route.id} ${route.method} ${route.path} -> ${response.statusCode} ${code ?? ''}`);
    }
    expect(wrong).toEqual([]);
  });

  it('travado: toda rota de empresa dá BILLING_REQUIRED; /companies lista LOCKED', async () => {
    const wrong: string[] = [];
    for (const route of [...companyRoutes, ...scopeRoutes]) {
      const response = await app.inject({ method: route.method as 'GET', url: `${url(route.path)}${route.guards.includes(CompanyScopeGuard) ? '?companies=all' : ''}`, headers: { ...locked, 'x-company-id': randomUUID() }, payload: route.method === 'GET' ? undefined : {} });
      if (response.statusCode !== 403 || response.json().code !== 'BILLING_REQUIRED') wrong.push(`${route.id} -> ${response.statusCode}`);
    }
    expect(wrong).toEqual([]);
    const list = await app.inject({ method: 'GET', url: '/companies', headers: locked });
    expect(list.statusCode).toBe(200);
    expect(list.json().map((company: { access: string }) => company.access)).toEqual(['LOCKED']);
  });
});
```

- [ ] **Passo 3: preencher as duas listas justificadas**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-enforcement-routes.test.ts`

Expected na primeira execução: os dois testes de fitness listam rotas.
- Para cada rota listada em `NON_COMPANY_WRITES`, confirme lendo o controller que ela não opera dados de empresa: auth, perfil, contratação, convites (que passam pela 3.9), formulário público ou webhook. Inclua a rota com o motivo.
- Uma rota de empresa sem `CompanyGuard` é **defeito**: devolva ao Arquiteto.
- Em `NOT_DOWNLOAD`, inclua só o que não entrega arquivo (logo, avatar), com motivo.

A varredura HTTP pode exigir variáveis de ambiente de módulos (por exemplo R2). Defina-as no topo do teste com valores locais, como fazem os testes desses módulos. Não desligue módulos.

- [ ] **Passo 4: `billing-concurrency.test.ts`, caso da vaga**

```ts
import { sql } from 'drizzle-orm';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CompaniesModule } from '../src/companies/companies.module.js';
import { issueTokensAtCurrentVersion } from './helpers/auth-test-kit.js';
import { createHttpApp, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

// Spec Planos 17 "Concorrência". PERMANENTE (Q1). A Etapa 4 acrescenta checkout e "Pagar agora".
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let seed: Awaited<ReturnType<typeof seedCompany>>;
beforeAll(async () => {
  env = await createTestDatabase('billing_concurrency');
  await env.migrate();
  seed = await seedCompany(env.db, 'Existente');
  app = await createHttpApp(env.db, CompaniesModule);
});
afterAll(async () => { await app?.close(); await env?.drop(); });

describe('vaga de empresa (RN-05)', () => {
  it('10 POST /companies simultâneos com 1 vaga criam exatamente 1 empresa', async () => {
    await env.db.execute(sql`INSERT INTO company_plans (account_id, tax_id, requested_trade_name, state, debit_mode, anchor_day, paid_through_date, current_due_date, access_until, created_by_user_id)
      VALUES (${seed.accountId}, '11444777000161', 'Vaga', 'ACTIVE', 'MANUAL', 10, current_date + 20, current_date + 20, now() + interval '26 days', ${seed.ownerId})`);
    const { accessToken } = await issueTokensAtCurrentVersion(app, seed.ownerId);
    const responses = await Promise.all(Array.from({ length: 10 }, () => app.inject({ method: 'POST', url: '/companies',
      headers: { authorization: `Bearer ${accessToken}` }, payload: { tradeName: 'Nova', taxId: '11444777000161' } })));
    expect(responses.filter(r => r.statusCode === 201)).toHaveLength(1);
    expect(responses.filter(r => r.statusCode === 403).every(r => r.json().code === 'PLAN_REQUIRED')).toBe(true);
    const [{ n }] = await env.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM companies WHERE account_id = ${seed.accountId}`);
    expect(n).toBe(2);
  });
  it('sem vaga, PLAN_REQUIRED com o texto da RN-05', async () => {
    const { accessToken } = await issueTokensAtCurrentVersion(app, seed.ownerId);
    const response = await app.inject({ method: 'POST', url: '/companies', headers: { authorization: `Bearer ${accessToken}` }, payload: { tradeName: 'Outra', taxId: '11222333000181' } });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: 'PLAN_REQUIRED', message: 'Você só tem autorização para cadastrar uma empresa. Caso queira cadastrar mais uma, contrate outro plano.' });
  });
  it('a vaga consumida é a do CNPJ informado, não a mais antiga', async () => {
    const [x, y, z] = [makeCnpj(1), makeCnpj(2), makeCnpj(3)];
    for (const taxId of [x, y]) await env.db.execute(sql`INSERT INTO company_plans (account_id, tax_id, requested_trade_name, state, debit_mode, anchor_day, paid_through_date, current_due_date, access_until, created_by_user_id)
      VALUES (${seed.accountId}, ${taxId}, 'Vaga', 'ACTIVE', 'MANUAL', 10, current_date + 20, current_date + 20, now() + interval '26 days', ${seed.ownerId})`);
    const { accessToken } = await issueTokensAtCurrentVersion(app, seed.ownerId);
    const post = (taxId: string) => app.inject({ method: 'POST', url: '/companies', headers: { authorization: `Bearer ${accessToken}` }, payload: { tradeName: 'Vaga', taxId } });
    expect((await post(y)).statusCode).toBeLessThan(300);
    expect((await post(z)).json().code).toBe('PLAN_TAX_ID_MISMATCH');
    expect((await post(x)).statusCode).toBeLessThan(300);
  });
});
```

Confira o corpo mínimo de `createCompanySchema` em `companies.schemas.ts` e ajuste o `payload` se faltar campo obrigatório. O status de sucesso pode ser 200 ou 201, conforme o controller.

- [ ] **Passo 5: rodar os quatro arquivos permanentes**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-access-equivalence.test.ts tests/billing-enforcement.test.ts tests/billing-enforcement-routes.test.ts tests/billing-concurrency.test.ts`

Expected: todos PASS.

### Tarefa 3.12: Documentação e verificação da etapa (Spec 11.7)

**Files:**
- Modify: `backend/src/users/README.md` e `backend/src/users/ARCHITECTURE.md`. Nos trechos que citam `LEGACY_DEV`, `companyAvailable` ou `ACCOUNTS_ALLOW_LOCAL_ACTIVATION`, explique que:
  - o acesso vem de `company_plans` (`companyReadable`/`companyOperational`);
  - a ativação local não cria acesso;
  - em desenvolvimento, empresa nova vem pelo sandbox ou por `billing_set_exempt`.

- [ ] **Passo 1: verificação global**

Run: `npm run typecheck && npm run backend:test && npm run permissions:test` (raiz).

Expected: sem erros e todos os testes passando.

- [ ] **Passo 2:** deixar tudo no working tree. Não há teste temporário nesta etapa: os desta etapa são permanentes (Q1).

**Revisão da Etapa 3 (Revisor):**
- a regra de acesso existe só em `account-policy.ts`, e a equivalência passa;
- `grep companyAvailable` vazio;
- cada `mode` coerente com a rota, com atenção aos reconciles;
- `CompanyGuard` sem `resolveActor` e com `mode` calculado;
- a vaga está na mesma transação do INSERT;
- RN-07 cobre a legada;
- as listas `NON_COMPANY_WRITES` e `NOT_DOWNLOAD` têm motivo em cada linha;
- o interceptor de RLS recebe só empresas legíveis.

---

**Decisões desta etapa além do texto da Spec (confirmadas pelo Pedro ou a confirmar):**
1. Mensagem de `BILLING_REQUIRED`: "Regularize o pagamento para continuar." (a Spec não traz texto; o frontend redireciona para `/pagamento`).
2. Códigos novos `TAX_ID_LOCKED` (texto da RN-07) e `PLAN_TAX_ID_MISMATCH` ("O CNPJ precisa ser o mesmo do plano contratado."). A Spec 9 exige a igualdade, mas não dá código.
3. As rotas de reconcile de NFS-e ficam permitidas em só leitura (`@ReadOnlySafe`), condicionadas à leitura do código (RN-26).


---

## Etapa 4: Asaas, checkout, webhook, inbox e effects (Spec 6, 8, 9, 13, 14, 15, RN-01, RN-04, RN-06, RN-08, RN-11, RN-12, RN-14, RN-17, RN-18, RN-27, RN-28)

**Escopo:** backend.

**Depende de:**
- critério de saída da Etapa 0, ou da reserva `BILLING_PIX_AUTOMATIC_ENABLED=false`;
- Etapas 2 e 3.

**Pontos de revisão:**
- nenhuma chamada ao Asaas acontece dentro de uma transação;
- as linhas são gravadas antes da chamada (`CREATING`);
- resultado incerto vira `UNKNOWN` e nunca leva a uma recriação sem consulta;
- toda transição de plano passa por `FOR UPDATE` do plano (ordem plano → cobrança);
- valor fixo em 24900;
- token do webhook comparado em tempo constante;
- logs sem chave, sem token, sem CNPJ completo e sem payload Pix;
- os campos confirmados na Etapa 0 estão aplicados.

**Acesso ao banco:** `DatabaseService` sem contexto de tenant, como os workers atuais (verificação F2 da Parte 3). O README do módulo (4B) registra essa decisão.

**Propósito de e-mail dos alertas.** Os alertas usam a outbox de e-mail de conta (`enqueueAccountEmailInTx`). O CHECK `email_messages_account_purpose_chk` já aceita `'BILLING_ALERT'` pela Tarefa 2.1, Passo 2b. Se a Etapa 2 rodou antes dessa inclusão, gere uma 0084 só com esse CHECK (`npx drizzle-kit generate --name billing_alert_purpose`).

### Tarefa 4.1: Configuração (Spec 8 "Configuração", 13 "Segredos") `[TEMPORÁRIO]`

**Files:**
- Create: `backend/src/billing/billing.config.ts`
- Test: `backend/tests/billing-config.test.ts`

- [ ] **Passo 1: teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { readBillingConfig } from '../src/billing/billing.config.js';

const valid = { BILLING_ENABLED: 'true', BILLING_PIX_AUTOMATIC_ENABLED: 'true', ASAAS_API_KEY: '$aact_hmlg_x', ASAAS_WEBHOOK_TOKEN: 'a'.repeat(32),
  ASAAS_BASE_URL: 'https://api-sandbox.asaas.com/v3', BILLING_ALERT_EMAIL: 'alertas@example.test' };

describe('readBillingConfig (Spec 8)', () => {
  it('desligado não exige nada', () => expect(readBillingConfig({ BILLING_ENABLED: 'false' })).toBeNull());
  it('ligado valida tudo e falha fechado sem citar valores', () => {
    expect(readBillingConfig(valid)).toMatchObject({ pixAutomaticEnabled: true, baseUrl: 'https://api-sandbox.asaas.com/v3' });
    expect(() => readBillingConfig({ ...valid, ASAAS_WEBHOOK_TOKEN: 'curto' })).toThrow(/ASAAS_WEBHOOK_TOKEN/);
    expect(() => readBillingConfig({ ...valid, ASAAS_BASE_URL: 'https://evil.test/v3' })).toThrow(/ASAAS_BASE_URL/);
    expect(() => readBillingConfig({ ...valid, ASAAS_API_KEY: '' })).toThrow(/ASAAS_API_KEY/);
    try { readBillingConfig({ ...valid, ASAAS_WEBHOOK_TOKEN: 'curto' }); } catch (error) { expect(String(error)).not.toContain('$aact'); }
  });
  it('flag inválida é erro', () => expect(() => readBillingConfig({ BILLING_ENABLED: 'sim' })).toThrow(/BILLING_ENABLED/));
  it('Pix Automático desligado = reserva (Etapa 0)', () => expect(readBillingConfig({ ...valid, BILLING_PIX_AUTOMATIC_ENABLED: 'false' })?.pixAutomaticEnabled).toBe(false));
});
```

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-config.test.ts`

Expected: FAIL, porque o módulo ainda não existe.

- [ ] **Passo 2: implementar** (padrão de `files/files.config.ts`)

```ts
import { z } from 'zod';

/** RN-01: valor do plano, só no servidor. Também conferido pelo CHECK billing_charges_amount_chk. */
export const PLAN_PRICE_CENTS = 24900;
export const ASAAS_URLS = ['https://api-sandbox.asaas.com/v3', 'https://api.asaas.com/v3'] as const;

const schema = z.object({
  apiKey: z.string().min(1),
  webhookToken: z.string().min(32),
  baseUrl: z.enum(ASAAS_URLS),
  alertEmail: z.email(),
  pixAutomaticEnabled: z.boolean(),
});
export type BillingConfig = z.output<typeof schema>;
const NAMES: Record<keyof BillingConfig, string> = { apiKey: 'ASAAS_API_KEY', webhookToken: 'ASAAS_WEBHOOK_TOKEN', baseUrl: 'ASAAS_BASE_URL', alertEmail: 'BILLING_ALERT_EMAIL', pixAutomaticEnabled: 'BILLING_PIX_AUTOMATIC_ENABLED' };

function flag(env: NodeJS.ProcessEnv, name: string, fallback: boolean) {
  const value = env[name];
  if (value === undefined || value === '') return fallback;
  if (value !== 'true' && value !== 'false') throw new Error(`${name} deve ser true ou false`);
  return value === 'true';
}

/** Spec 8 e 13: null com BILLING_ENABLED desligado; ligado, falha fechado no boot, citando só os nomes das variáveis. */
export function readBillingConfig(env: NodeJS.ProcessEnv = process.env): BillingConfig | null {
  if (!flag(env, 'BILLING_ENABLED', false)) return null;
  const result = schema.safeParse({ apiKey: env.ASAAS_API_KEY, webhookToken: env.ASAAS_WEBHOOK_TOKEN, baseUrl: env.ASAAS_BASE_URL,
    alertEmail: env.BILLING_ALERT_EMAIL, pixAutomaticEnabled: flag(env, 'BILLING_PIX_AUTOMATIC_ENABLED', true) });
  if (!result.success) throw new Error(`Configuração de cobrança inválida. Confira: ${[...new Set(result.error.issues.map(issue => NAMES[issue.path[0] as keyof BillingConfig]))].join(', ')}.`);
  return result.data;
}
```

- [ ] **Passo 3:** rode o mesmo comando. Expected: PASS, com `Tests  4 passed (4)`.
- [ ] **Passo 4:** exclua o teste e os resultados gerados. O código fica no working tree.

### Tarefa 4.2: Cliente Asaas (Spec 8 "Cliente HTTP", 14 item 3) `[TEMPORÁRIO]`

**Files:**
- Create: `backend/src/billing/asaas.client.ts`
- Test: `backend/tests/asaas-client.test.ts`

**Decisões:**
- O cliente é uma classe com `fetch` injetável. É a fronteira de I/O, e o cliente falso da 4.3 a substitui.
- Os métodos espelham só as chamadas da tabela da Spec 8.
- O `cpfCnpj` aceita 11 ou 14 dígitos (decisão do Pedro).

- [ ] **Passo 1: teste que falha**

```ts
import { describe, expect, it, vi } from 'vitest';
import { AsaasClient, AsaasRejected, AsaasUncertain } from '../src/billing/asaas.client.js';

const config = { apiKey: '$aact_hmlg_k', baseUrl: 'https://api-sandbox.asaas.com/v3' as const };
const reply = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });

describe('AsaasClient (Spec 8)', () => {
  it('envia access_token e devolve o JSON', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(200, { id: 'pay_1' }));
    const client = new AsaasClient(config, fetchImpl, () => Promise.resolve());
    expect(await client.getPayment('pay_1')).toEqual({ id: 'pay_1' });
    expect(fetchImpl.mock.calls[0][1].headers.access_token).toBe('$aact_hmlg_k');
  });
  it('429 e 5xx repetem até 3 tentativas; 4xx não repete', async () => {
    const retry = vi.fn().mockResolvedValueOnce(reply(503)).mockResolvedValueOnce(reply(429, {}, { 'RateLimit-Reset': '1' })).mockResolvedValue(reply(200, { id: 'x' }));
    expect(await new AsaasClient(config, retry, () => Promise.resolve()).getPayment('x')).toEqual({ id: 'x' });
    expect(retry).toHaveBeenCalledTimes(3);
    const bad = vi.fn().mockResolvedValue(reply(400, { errors: [{ code: 'invalid', description: 'x' }] }));
    await expect(new AsaasClient(config, bad, () => Promise.resolve()).getPayment('x')).rejects.toBeInstanceOf(AsaasRejected);
    expect(bad).toHaveBeenCalledTimes(1);
  });
  it('criação com timeout ou rede vira resultado incerto, sem repetir (Spec 14 item 3)', async () => {
    const network = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(new AsaasClient(config, network, () => Promise.resolve()).createPayment({ customer: 'c', dueDate: '2027-01-10', externalReference: 'r' }))
      .rejects.toBeInstanceOf(AsaasUncertain);
    expect(network).toHaveBeenCalledTimes(1);
  });
  it('erro nunca carrega a chave', async () => {
    const bad = vi.fn().mockResolvedValue(reply(401));
    const error = await new AsaasClient(config, bad, () => Promise.resolve()).getPayment('x').catch((e: unknown) => e);
    expect(String((error as Error).message)).not.toContain('$aact');
  });
});
```

Run: `npx vitest run tests/asaas-client.test.ts` (no diretório `backend`).

Expected: FAIL, porque o módulo ainda não existe.

- [ ] **Passo 2: implementar**

```ts
/** Fronteira HTTP com o Asaas (Spec 8). Timeout de 30 s; repete só leituras e cancelamentos em 429, 5xx e rede; criação incerta vira AsaasUncertain. */
import type { BillingConfig } from './billing.config.js';

export class AsaasRejected extends Error {
  constructor(readonly status: number, readonly codes: string[]) { super(`Asaas recusou (${status}): ${codes.join(', ') || 'sem código'}`); }
}
/** Timeout, rede ou 5xx depois das tentativas numa criação: o recurso pode existir. Consultar antes de recriar (Spec 14). */
export class AsaasUncertain extends Error {}

type Fetch = typeof fetch;
type Sleep = (ms: number) => Promise<void>;
const sleep: Sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const PIX_VALUE = 249.0;

export type AsaasPayment = { id: string; status: string; value: number; customer: string; dueDate: string; paymentDate?: string | null; deleted?: boolean; clientPaymentDate?: string | null;
  externalReference?: string | null; pixAutomaticAuthorizationId?: string | null; [field: string]: unknown };
export const normalizePayment = (p: AsaasPayment): AsaasPayment => (p.deleted === true ? { ...p, status: 'DELETED' } : p);
export type AsaasAuthorization = { id: string; status: string; contractId: string; customerId: string; cancellationReason?: string | null;
  immediateQrCode?: { payload: string; expirationDate: string; paymentId?: string } | null; [field: string]: unknown };

export class AsaasClient {
  constructor(private readonly config: Pick<BillingConfig, 'apiKey' | 'baseUrl'>, private readonly fetchImpl: Fetch = fetch, private readonly wait: Sleep = sleep) {}

  private async call<T>(method: string, path: string, body: unknown, repeatable: boolean): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      let response: Response;
      try {
        response = await this.fetchImpl(`${this.config.baseUrl}${path}`, { method, headers: { access_token: this.config.apiKey, 'content-type': 'application/json', 'user-agent': 'GestaoNF' },
          body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
      } catch {
        if (!repeatable) throw new AsaasUncertain(`Sem resposta do Asaas em ${method} ${path.split('?')[0]}`);
        if (attempt >= 3) throw new AsaasUncertain(`Sem resposta do Asaas em ${method} ${path.split('?')[0]}`);
        await this.wait(this.backoff(attempt)); continue;
      }
      if (response.ok) return (await response.json().catch(() => ({}))) as T;
      const retryable = response.status === 429 || response.status >= 500;
      if (retryable && repeatable && attempt < 3) {
        const reset = Number(response.headers.get('RateLimit-Reset'));
        await this.wait(response.status === 429 && reset > 0 ? reset * 1000 : this.backoff(attempt)); continue;
      }
      if (retryable) throw new AsaasUncertain(`Asaas indisponível (${response.status}) em ${method} ${path.split('?')[0]}`);
      const payload = await response.json().catch(() => ({})) as { errors?: Array<{ code?: string }> };
      throw new AsaasRejected(response.status, (payload.errors ?? []).map(error => error.code ?? '').filter(Boolean));
    }
  }
  private backoff(attempt: number) { return 2 ** attempt * 500 + Math.floor(Math.random() * 250); }

  // Cliente (um por plano; cpfCnpj de 11 ou 14 dígitos: decisão do Pedro sobre PF)
  findCustomer(externalReference: string) { return this.call<{ data: Array<{ id: string }> }>('GET', `/customers?externalReference=${encodeURIComponent(externalReference)}`, undefined, true); }
  async createCustomer(input: { name: string; cpfCnpj: string; email: string; externalReference: string }) {
    if (!/^(?:\d{11}|[A-Z0-9]{12}\d{2})$/.test(input.cpfCnpj)) throw new AsaasRejected(400, ['invalid_cpfCnpj']);
    return this.call<{ id: string }>('POST', '/customers', { ...input, notificationDisabled: true }, false);
  }
  // Jornada 3 (Spec 8; nomes dos campos confirmados na Etapa 0)
  createAuthorization(input: { customerId: string; contractId: string; startDate: string }) {
    return this.call<AsaasAuthorization>('POST', '/pix/automatic/authorizations', { customerId: input.customerId, frequency: 'MONTHLY', contractId: input.contractId,
      startDate: input.startDate, value: PIX_VALUE, description: 'GestãoNF · mensalidade',
      immediateQrCode: { originalValue: PIX_VALUE, expirationSeconds: 3600, description: 'GestãoNF · mensalidade' },
      retryPolicy: 'ALLOW_THREE_IN_SEVEN_DAYS', paymentCreationMode: 'MANUAL' }, false);
  }
  getAuthorization(id: string) { return this.call<AsaasAuthorization>('GET', `/pix/automatic/authorizations/${encodeURIComponent(id)}`, undefined, true); }
  listAuthorizations(customerId: string) { return this.call<{ data: AsaasAuthorization[] }>('GET', `/pix/automatic/authorizations?customerId=${encodeURIComponent(customerId)}`, undefined, true); }
  cancelAuthorization(id: string) { return this.call<unknown>('DELETE', `/pix/automatic/authorizations/${encodeURIComponent(id)}`, undefined, true); }
  // Cobranças: instrução (com autorização) ou reserva/FALLBACK (sem)
  createPayment(input: { customer: string; dueDate: string; externalReference: string; pixAutomaticAuthorizationId?: string }) {
    return this.call<AsaasPayment>('POST', '/payments', { ...input, billingType: 'PIX', value: PIX_VALUE }, false);
  }
  /** Asaas: pagamento excluído mantém o status e ganha deleted:true (sandbox 12/12). Lugar único da tradução para 'DELETED'. A busca por externalReference não traz excluídos, e a adoção não precisa deles. */
  getPayment(id: string) { return this.call<AsaasPayment>('GET', `/payments/${encodeURIComponent(id)}`, undefined, true).then(normalizePayment); }
  findPayments(externalReference: string) { return this.call<{ data: AsaasPayment[] }>('GET', `/payments?externalReference=${encodeURIComponent(externalReference)}`, undefined, true).then(r => ({ data: r.data.map(normalizePayment) })); }
  pixQrCode(paymentId: string) { return this.call<{ payload: string; expirationDate: string }>('GET', `/payments/${encodeURIComponent(paymentId)}/pixQrCode`, undefined, true); }
  deletePayment(id: string) { return this.call<unknown>('DELETE', `/payments/${encodeURIComponent(id)}`, undefined, true); }
  refundPayment(id: string) { return this.call<unknown>('POST', `/payments/${encodeURIComponent(id)}/refund`, {}, false); }
  // Instruções e reintentos
  findInstructions(paymentId: string) { return this.call<{ data: Array<{ id: string; status: string; purpose: string; retryAttempt?: number }> }>('GET', `/pix/automatic/paymentInstructions?paymentId=${encodeURIComponent(paymentId)}`, undefined, true); }
  requestRetry(instructionId: string, dueDate: string) { return this.call<unknown>('POST', `/pix/automatic/paymentInstructions/${encodeURIComponent(instructionId)}/retries`, { dueDate }, false); }
  webhooks() { return this.call<{ data: Array<Record<string, unknown>> }>('GET', '/webhooks', undefined, true); }
}
```

**Regras de repetição:**
- DELETE e GET são idempotentes no Asaas e podem repetir.
- POST de criação, de estorno e de reintento não repetem dentro do cliente: o chamador grava `UNKNOWN` e o reconciliador consulta antes.

Se a Etapa 0 mostrar nomes de campo diferentes (correlação, `retryPolicy` ou `paymentCreationMode`), ajuste os tipos e o corpo deste arquivo **e** o adendo da Spec. Esse é o único lugar com os nomes do Asaas.

- [ ] **Passo 3:** rode o teste. Expected: PASS, com `Tests  4 passed (4)`.
- [ ] **Passo 4:** exclua o teste e os resultados gerados.

### Tarefa 4.3: Cliente falso para os testes (Spec 17 "Integração") `[PERMANENTE, helper]`

**Files:** Create `backend/tests/helpers/fake-asaas.ts` `[PERMANENTE, helper]`

```ts
import { randomUUID } from 'node:crypto';
import { AsaasClient, AsaasRejected, type AsaasAuthorization, type AsaasPayment } from '../../src/billing/asaas.client.js';

type Method = 'createCustomer' | 'createAuthorization' | 'createPayment' | 'pixQrCode' | 'deletePayment' | 'refundPayment' | 'cancelAuthorization' | 'requestRetry';

/** Asaas em memória para os testes (Spec 17). Não faz HTTP. Os campos de correlação seguem o adendo da Etapa 0. */
export class FakeAsaas extends AsaasClient {
  readonly payments = new Map<string, AsaasPayment>();
  readonly authorizations = new Map<string, AsaasAuthorization>();
  readonly customers = new Map<string, { id: string; externalReference: string }>();
  readonly calls: Partial<Record<Method, number>> = {};
  private readonly failures = new Map<Method, Error>();
  private sequence = 0;

  constructor() { super({ apiKey: 'fake', baseUrl: 'https://api-sandbox.asaas.com/v3' }, () => { throw new Error('FakeAsaas não faz HTTP'); }); }

  /** A próxima chamada de `method` lança `error` (AsaasUncertain ou AsaasRejected). */
  failNext(method: Method, error: Error) { this.failures.set(method, error); }
  private enter(method: Method) {
    this.calls[method] = (this.calls[method] ?? 0) + 1;
    const error = this.failures.get(method);
    if (error) { this.failures.delete(method); throw error; }
  }
  private next(prefix: string) { this.sequence += 1; return `${prefix}_${this.sequence}`; }

  /** Id do pagamento imediato criado junto com a autorização da Jornada 3. */
  immediatePaymentId(contractId: string) { return `pay_imm_${contractId}`; }

  /** Recebe o pagamento (data AAAA-MM-DD) e devolve o corpo do webhook PAYMENT_RECEIVED correspondente. */
  pay(paymentId: string, paymentDate: string) {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error(`Pagamento inexistente no falso: ${paymentId}`);
    this.payments.set(paymentId, { ...payment, status: 'RECEIVED', paymentDate, clientPaymentDate: paymentDate });
    return { id: `evt_${randomUUID()}`, event: 'PAYMENT_RECEIVED', payment: { id: paymentId } };
  }

  /** Segundo pagamento recebido do mesmo cliente e da mesma referência (duplicidade, RN-27). Devolve o corpo do webhook. */
  extraPayment(sourcePaymentId: string, paymentDate: string) {
    const source = this.payments.get(sourcePaymentId);
    if (!source) throw new Error(`Pagamento inexistente no falso: ${sourcePaymentId}`);
    const id = this.next('pay_extra');
    this.payments.set(id, { ...source, id, status: 'RECEIVED', paymentDate, clientPaymentDate: paymentDate, externalReference: source.externalReference ?? null });
    return { id: `evt_${randomUUID()}`, event: 'PAYMENT_RECEIVED', payment: { id } };
  }

  override async findCustomer(externalReference: string) { return { data: [...this.customers.values()].filter(c => c.externalReference === externalReference).map(c => ({ id: c.id })) }; }
  override async createCustomer(input: { name: string; cpfCnpj: string; email: string; externalReference: string }) {
    this.enter('createCustomer');
    const id = this.next('cus');
    this.customers.set(id, { id, externalReference: input.externalReference });
    return { id };
  }
  override async createAuthorization(input: { customerId: string; contractId: string; startDate: string }) {
    this.enter('createAuthorization');
    const id = this.next('auth');
    const paymentId = this.immediatePaymentId(input.contractId);
    const expirationDate = new Date(Date.now() + 3_600_000).toISOString();
    this.payments.set(paymentId, { id: paymentId, status: 'PENDING', value: 249, customer: input.customerId, dueDate: input.startDate, externalReference: null, pixAutomaticAuthorizationId: id });
    const authorization: AsaasAuthorization = { id, status: 'CREATED', contractId: input.contractId, customerId: input.customerId,
      immediateQrCode: { payload: `PIX-${input.contractId}`, expirationDate, paymentId } };
    this.authorizations.set(id, authorization);
    return authorization;
  }
  override async getAuthorization(id: string) { const a = this.authorizations.get(id); if (!a) throw new AsaasRejected(404, ['not_found']); return a; }
  override async listAuthorizations(customerId: string) { return { data: [...this.authorizations.values()].filter(a => a.customerId === customerId) }; }
  override async cancelAuthorization(id: string) { this.enter('cancelAuthorization'); const a = await this.getAuthorization(id); this.authorizations.set(id, { ...a, status: 'CANCELLED' }); return {}; }
  override async createPayment(input: { customer: string; dueDate: string; externalReference: string; pixAutomaticAuthorizationId?: string }) {
    this.enter('createPayment');
    const id = this.next('pay');
    const payment: AsaasPayment = { id, status: 'PENDING', value: 249, customer: input.customer, dueDate: input.dueDate, externalReference: input.externalReference,
      pixAutomaticAuthorizationId: input.pixAutomaticAuthorizationId ?? null };
    this.payments.set(id, payment);
    return payment;
  }
  override async getPayment(id: string) { const p = this.payments.get(id); if (!p) throw new AsaasRejected(404, ['not_found']); return normalizePayment(p); }
  override async findPayments(externalReference: string) { return { data: [...this.payments.values()].filter(p => p.externalReference === externalReference && !p.deleted).map(normalizePayment) }; }
  override async pixQrCode(paymentId: string) { this.enter('pixQrCode'); await this.getPayment(paymentId); return { payload: `PIX-${paymentId}`, expirationDate: new Date(Date.now() + 365 * 86_400_000).toISOString() }; }
  /** Fiel ao Asaas: mantém o status, marca deleted:true, é idempotente (200) e recusa pagamento recebido. Importe normalizePayment. */
  override async deletePayment(id: string) { this.enter('deletePayment'); const p = this.payments.get(id); if (!p) throw new AsaasRejected(404, ['not_found']);
    if (['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(p.status)) throw new AsaasRejected(400, ['invalid_action']); this.payments.set(id, { ...p, deleted: true }); return { deleted: true }; }
  override async refundPayment(id: string) { this.enter('refundPayment'); const p = await this.getPayment(id); this.payments.set(id, { ...p, status: 'REFUND_REQUESTED' }); return {}; }
  override async getInstruction(id: string) { return { id, status: 'SCHEDULED', purpose: 'SCHEDULE', paymentId: '', dueDate: '' }; }
  override async findInstructions() { return { data: [] }; }
  override async requestRetry() { this.enter('requestRetry'); return {}; }
  override async webhooks() { return { data: [] }; }
}
```

Acrescente também ao `backend/tests/helpers/billing-seed.ts` (criado na Tarefa 3.3) um gerador de CNPJ válido, porque os testes de checkout passam por `isValidCnpj`:

```ts
/** CNPJ numérico válido e distinto por semente, para testes que passam por isValidCnpj. */
export function makeCnpj(seed: number): string {
  const digit = (body: string) => {
    const weights = body.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const rest = [...body].reduce((sum, char, index) => sum + Number(char) * weights[index], 0) % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  const base = `${String(20_000_000 + seed).slice(-8)}0001`;
  const first = digit(base);
  return `${base}${first}${digit(`${base}${first}`)}`;
}
```

O `BillingModule` (4.12) expõe o token `ASAAS_CLIENT`; os testes trocam o cliente com `BillingModule.withClient(fake, config)`.

### Tarefa 4.4: Alertas (Spec 15 "Alertas")

**Files:**
- Create: `backend/src/billing/billing-alerts.ts`
- Modify: `backend/src/emails/emails.service.ts:36` (propósito `'BILLING_ALERT'`)

- [ ] **Passo 1: implementar**

```ts
import { Logger } from '@nestjs/common';
import type { EmailsService } from '../emails/emails.service.js';
import type { AccountTx } from '../accounts/account-policy.js';

export type BillingAlert = 'billing_webhook_queue_paused' | 'billing_unmatched_payment' | 'billing_amount_mismatch' | 'billing_effect_failed'
  | 'billing_refund_failed' | 'billing_inbox_stuck' | 'billing_refund_on_old_period' | 'billing_eligibility_changed';
const logger = new Logger('BillingAlerts');

/**
 * Spec 15: log level=error com ids, mais e-mail para BILLING_ALERT_EMAIL pela outbox, na mesma transação do fato.
 * `dedupeKey` evita um e-mail por repetição: o mesmo alerta do mesmo recurso vira uma única mensagem.
 */
export async function raiseBillingAlert(tx: AccountTx, emails: EmailsService, to: string, alert: BillingAlert, ids: Record<string, string | null>, dedupeKey: string) {
  logger.error({ event: alert, ...ids });
  const text = `Alerta de cobrança: ${alert}\n${Object.entries(ids).map(([key, value]) => `${key}: ${value ?? '-'}`).join('\n')}`;
  try {
    // Savepoint: falha da outbox (e-mail desligado, chave repetida) nunca desfaz a transição de cobrança. O log acima já registrou o alerta.
    await tx.transaction(inner => emails.enqueueAccountEmailInTx(inner, { purpose: 'BILLING_ALERT', to, key: `billing-alert/${alert}/${dedupeKey}`.slice(0, 200),
      subject: `[GestãoNF] ${alert}`, text, html: `<pre>${text.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]!)}</pre>` }));
  } catch {
    logger.error({ event: 'billing_alert_email_failed', alert, ...ids });
  }
}
```

O enfileiramento roda num savepoint (`tx.transaction` aninhado): `enqueueAccountEmailInTx` pode lançar erro (e-mail desligado, configuração, `EMAIL_KEY_REUSED`), e um alerta nunca desfaz a transição de cobrança. O `EmailTransaction` aceita a transação interna; se o tipo divergir, ajuste o tipo do parâmetro, sem `as any`. O worker de envio (`email-dispatch.service.ts:67-70`) já aceita o propósito novo sem mudança.

Os `ids` nunca levam CNPJ completo, QR ou token (Spec 13). Os chamadores passam só `planId`, `chargeId`, `asaasId` e `eventId`.

Run: `npm run backend:typecheck`

Expected: sem erros. Se `AccountEmailInput` exigir outros campos opcionais, como `devSecret`, deixe-os ausentes.

### Tarefa 4.5: `applyPlanClock` (Spec 6, RN-12, RN-13, RN-17) `[TEMPORÁRIO]`

**Files:**
- Create: `backend/src/billing/billing-clock.ts`
- Test: `backend/tests/billing-clock.test.ts`

- [ ] **Passo 1: teste que falha**

Use banco real (`createTestDatabase`), `seedCompany` e `setActivePlan` com D = `'2027-01-10'`. Em cada caso, rode `applyPlanClock(tx, planId, now)` dentro de `env.db.transaction`.

1. Em `now = at('2027-01-20')`, nada muda (`version` igual).
2. **Perdão.** Com uma cobrança `AWAITING_PAYMENT` do período `2027-01-10`, rode em `now = at('2027-02-10', '00:00')`. Espera-se:
   - a cobrança em `FORGIVING`;
   - `current_due_date = '2027-02-10'`;
   - `paid_through_date = '2027-01-10'`;
   - `ends_at = autoCancelAt('2027-02-10')`;
   - um efeito `DELETE_PAYMENT` `PENDING` para a cobrança;
   - um evento `FORGIVEN`.

   Rodar de novo no mesmo instante não muda nada (idempotente).
3. **Cancelamento efetivo.** Com `ends_at` no passado, rode em `now ≥ ends_at`. Espera-se:
   - `state = 'CANCELED'` e `canceled_at` preenchido;
   - as cobranças abertas em `CANCELED`, cada uma com um efeito `DELETE_PAYMENT`;
   - um efeito `CANCEL_AUTHORIZATION` se `active_authorization_id` estiver preenchido, e o plano fica com `debit_mode = 'MANUAL'` e `active_authorization_id = NULL`;
   - um evento `CANCELED`.
4. **Plano pago em dia, sem `ends_at`, depois de D+6.** Continua `ACTIVE`: o bloqueio sai das datas, e o relógio não muda estado.
5. **Dedupe de efeitos (E10).** Com uma autorização do plano inserida como na 2.3, dois `enqueueEffect(tx, planId, { authorizationId }, 'CANCEL_AUTHORIZATION')` deixam **um** PENDING; com outra autorização do mesmo plano, dois PENDING; depois de o primeiro ir a `DONE`, um novo enqueue cria outro PENDING. Dois `DELETE_PAYMENT` da mesma cobrança deixam um.

Run: `npx vitest run tests/billing-clock.test.ts`

Expected: FAIL, porque o módulo ainda não existe.

- [ ] **Passo 2: implementar**

```ts
/** Única função de transição por relógio (Spec 6): perdão (RN-12) e cancelamento efetivo (RN-13, RN-17). Efeitos externos vão para billing_effects (pós-commit). */
import { sql } from 'drizzle-orm';
import type { AccountTx } from '../accounts/account-policy.js';
import { autoCancelAt, nextDueAfter, todayInSaoPaulo } from './billing-calendar.js';

const OPEN = sql`('CREATING','UNKNOWN','AWAITING_PAYMENT','EXPIRED')`;
type LockedPlan = { id: string; state: string; anchor_day: number | null; current_due_date: string | null; ends_at: Date | null; active_authorization_id: string | null };

export async function lockPlan(tx: AccountTx, planId: string): Promise<LockedPlan | undefined> {
  const [plan] = await tx.execute<LockedPlan>(sql`SELECT id, state, anchor_day, current_due_date::text, ends_at, active_authorization_id FROM company_plans WHERE id = ${planId} FOR UPDATE`);
  return plan;
}

export async function applyPlanClock(tx: AccountTx, planId: string, now: Date): Promise<LockedPlan | undefined> {
  const plan = await lockPlan(tx, planId);
  if (!plan || plan.state !== 'ACTIVE') return plan;
  if (plan.ends_at && now >= new Date(plan.ends_at)) {
    const open = await tx.execute<{ id: string }>(sql`UPDATE billing_charges SET status = 'CANCELED', version = version + 1, updated_at = now()
      WHERE plan_id = ${planId} AND status IN ${OPEN} AND asaas_payment_id IS NOT NULL RETURNING id`);
    await tx.execute(sql`UPDATE billing_charges SET status = 'FAILED', last_error = 'plan_canceled', version = version + 1, updated_at = now()
      WHERE plan_id = ${planId} AND status IN ('CREATING','UNKNOWN') AND asaas_payment_id IS NULL`);
    for (const charge of open) await enqueueEffect(tx, planId, { chargeId: charge.id }, 'DELETE_PAYMENT');
    if (plan.active_authorization_id) await enqueueEffect(tx, planId, { authorizationId: plan.active_authorization_id }, 'CANCEL_AUTHORIZATION');
    await tx.execute(sql`UPDATE company_plans SET state = 'CANCELED', canceled_at = ${now.toISOString()}, debit_mode = 'MANUAL', active_authorization_id = NULL, version = version + 1, updated_at = now() WHERE id = ${planId}`);
    await planEvent(tx, planId, null, 'CANCELED', 'SYSTEM', { endsAt: plan.ends_at });
    return lockPlan(tx, planId);
  }
  const today = todayInSaoPaulo(now);
  const due = plan.current_due_date!;
  const next = nextDueAfter(plan.anchor_day!, due);
  if (today < next) return plan;
  // RN-12: chegou o vencimento seguinte sem pagamento. Uma única mensalidade aberta: a anterior é perdoada.
  const forgiven = await tx.execute<{ id: string }>(sql`UPDATE billing_charges SET status = 'FORGIVING', version = version + 1, updated_at = now()
    WHERE plan_id = ${planId} AND period_due_date = ${due} AND status IN ${OPEN} AND asaas_payment_id IS NOT NULL RETURNING id`);
  await tx.execute(sql`UPDATE billing_charges SET status = 'FAILED', last_error = 'forgiven_before_creation', version = version + 1, updated_at = now()
    WHERE plan_id = ${planId} AND period_due_date = ${due} AND status IN ('CREATING','UNKNOWN') AND asaas_payment_id IS NULL`);
  for (const charge of forgiven) await enqueueEffect(tx, planId, { chargeId: charge.id }, 'DELETE_PAYMENT');
  await tx.execute(sql`UPDATE company_plans SET current_due_date = ${next}, ends_at = coalesce(ends_at, ${autoCancelAt(next).toISOString()}),
    version = version + 1, updated_at = now() WHERE id = ${planId}`);
  await planEvent(tx, planId, null, 'FORGIVEN', 'SYSTEM', { forgivenDueDate: due, newDueDate: next });
  return applyPlanClock(tx, planId, now);
}

/** Alvo do efeito: cobrança, ou autorização no CANCEL_AUTHORIZATION (CHECK billing_effects_target_chk). */
export type EffectTarget = { chargeId: string } | { authorizationId: string };

/** Spec 14: um efeito PENDING por alvo. Sem alvo de conflito explícito, o DO NOTHING vale para os dois índices parciais. */
export async function enqueueEffect(tx: AccountTx, planId: string, target: EffectTarget, type: string, payload: Record<string, unknown> = {}) {
  const chargeId = 'chargeId' in target ? target.chargeId : null;
  const authorizationId = 'authorizationId' in target ? target.authorizationId : null;
  await tx.execute(sql`INSERT INTO billing_effects (plan_id, charge_id, authorization_id, type, payload)
    VALUES (${planId}, ${chargeId}, ${authorizationId}, ${type}, ${JSON.stringify(payload)}::jsonb)
    ON CONFLICT DO NOTHING`);
}

export async function planEvent(tx: AccountTx, planId: string, chargeId: string | null, eventType: string, actor: 'USER' | 'SYSTEM' | 'WEBHOOK', data: Record<string, unknown>, actorUserId: string | null = null) {
  await tx.execute(sql`INSERT INTO billing_plan_events (plan_id, charge_id, event_type, actor, actor_user_id, data)
    VALUES (${planId}, ${chargeId}, ${eventType}, ${actor}, ${actorUserId}, ${JSON.stringify(data)}::jsonb)`);
}
```

**Notas para o Implementador:**
- A chamada recursiva cobre um plano parado por vários meses: perdoa até o vencimento atual, e o primeiro `ends_at` gravado (D2+6) é preservado pelo `coalesce`. Quando `now ≥ ends_at`, a recursão entra no ramo de cancelamento e para.
- O ramo do perdão só roda se `current_due_date` ainda não foi pago. Depois de `applyPayment`, `current_due_date` avança e `today < next` volta a valer.
- Plano em dia: `paid_through_date = current_due_date` e o próximo vencimento ainda não chegou, então não há perdão. Confira esse caso no teste 1.
- Atenção a uma armadilha: `applyPlanClock` em plano **pago** cujo D já passou, mas com a mensalidade de D quitada. Isso não acontece, porque a quitação avança `current_due_date` para o vencimento seguinte.

- [ ] **Passo 3:** rode o teste. Expected: PASS, com `Tests  4 passed (4)`.
- [ ] **Passo 4:** exclua o teste e os resultados gerados.

### Tarefa 4.6: `applyPayment` (Spec 6 "Função única de quitação", RN-04, RN-09, RN-11, RN-27) `[TEMPORÁRIO]`

**Files:**
- Create: `backend/src/billing/billing-payment.ts`
- Modify: `backend/src/billing/billing-calendar.ts` (`creditedPeriod`, função pura da Spec 6 regra 2)
- Test: `backend/tests/billing-payment.test.ts`

- [ ] **Passo 1: teste que falha.** Um `it` por regra, com banco real:
  1. **FIRST em plano PENDING.**
     - Cenário: plano PENDING sem empresa (`tax_id` CNPJ, `requested_trade_name 'Nova'`) e cobrança FIRST `AWAITING_PAYMENT` com `asaas_payment_id 'pay_1'`.
     - Chamada: `applyPayment(tx, planId, chargeId, { id: 'pay_1', value: 249, paymentDate: '2027-01-31', status: 'RECEIVED' }, now)`.
     - Espera-se:
       - `state ACTIVE`, `anchor_day 31` e `debit_mode 'MANUAL'`;
       - `paid_through_date = current_due_date = '2027-02-28'` e `access_until = accessUntil('2027-02-28')`;
       - uma empresa criada com `trade_name 'Nova'`, `tax_id` do plano e o titular como `company_users OWNER`;
       - `plan.company_id` preenchido;
       - cobrança `PAID` com `payment_date`;
       - evento `PAYMENT_APPLIED`.
     - Repetir a chamada não cria outra empresa.
  2. **Reativação:** plano PENDING com `company_id` de empresa existente; não cria empresa.
  3. **Mensalidade aberta.** Num plano ACTIVE com D `'2027-01-10'` e cobrança MANUAL do período, um pagamento em `'2027-01-14'` (atraso) quita: `paid_through_date = '2027-02-10'` e o `ends_at` automático é limpo (RN-11).
  4. **Cobrança perdoada ou QR expirado:** a cobrança `EXPIRED` do período atual paga tarde quita a mensalidade aberta (regra 2).
  5. **Período já pago (S1).** D `'2027-01-10'`, QR X `EXPIRED` e QR Y `AWAITING_PAYMENT`, ambos do período `'2027-01-10'`. Pagar Y dá `APPLIED` e `paid_through '2027-02-10'`. Pagar X depois dá `DUPLICATE`: X em `DUPLICATE_REFUNDING` com `duplicate_of_charge_id = Y` e `REFUND_PAYMENT` `PENDING`, e `paid_through` continua `'2027-02-10'`.
  6. **Valor 100:** nada aplicado, alerta `billing_amount_mismatch` (regra 4). Com `EMAIL_ENABLED` desligado no teste, o alerta não desfaz nada e a função devolve `AMOUNT_MISMATCH`.
  7. **Plano EXPIRED** com CNPJ livre reativa como primeiro pagamento; com CNPJ ocupado, a cobrança vai a `DUPLICATE_REFUNDING` com estorno (regra 5).
  8. **Dois FIRST (S4, B2).** Duas FIRST abertas no plano PENDING. A 1ª paga dá `APPLIED`, e a 2ª fica `CANCELED` com `DELETE_PAYMENT`. A 2ª paga depois dá `DUPLICATE` (`FIRST_ALREADY_APPLIED`): uma única empresa, o `DELETE_PAYMENT` dela `DONE` e `REFUND_PAYMENT` `PENDING`.
  9. **Instrução cancelada mas debitada.** AUTOMATIC `CANCELED` com `DELETE_PAYMENT` `PENDING`, período já PAID por uma MANUAL. O pagamento da AUTOMATIC dá `DUPLICATE`, o `DELETE_PAYMENT` vira `DONE` e o `REFUND_PAYMENT` fica `PENDING`.
  10. **Pagamento depois do pedido de cancelamento (V2, B1).**
      - Cenário: plano AUTOMATIC em dia, D `'2027-01-10'`, cancelamento pedido em `at('2027-01-09','23:00')` (`ends_at = cancelEndsAt(D)`); pagamento da instrução com `paymentDate '2027-01-10'`.
      - Espera-se: `DUPLICATE` (`CANCEL_REQUESTED`), `REFUND_PAYMENT` e `ends_at` inalterado.
      - Depois, `applyPlanClock` em `at('2027-01-11')` deixa o plano `CANCELED`.
  11. **Pago antes do cancelamento automático, processado depois, sem job (S2, B3).**
      - Cenário: perdoado (`paid_through '2027-01-10'`, `current_due '2027-02-10'`, `ends_at = autoCancelAt('2027-02-10')`), cobrança do período `'2027-02-10'` aberta, `paymentDate '2027-02-15'` e `now = at('2027-02-16','00:05')`.
      - Espera-se: `APPLIED`, `ACTIVE`, `paid_through '2027-03-10'`, `ends_at NULL`, nenhum `REFUND_PAYMENT` e nenhum `DELETE_PAYMENT` `PENDING` na linha paga.
  12. **O mesmo, com o job antes (B3).**
      - `applyPlanClock` em `at('2027-02-16','00:01')` deixa o plano `CANCELED`.
      - O pagamento dá `APPLIED`, com evento `CANCEL_REVERSED`, `ACTIVE`, `debit_mode 'MANUAL'` e o `DELETE_PAYMENT` da linha `DONE`.
      - Variantes que dão `DUPLICATE` (`PLAN_CLOSED`) e deixam o plano `CANCELED`: `paymentDate '2027-02-16'`; ou outro plano PENDING da mesma empresa.
  13. **Perdão em corrida (B3).**
      - Cenário: cobrança X do período `'2027-01-10'`; `applyPlanClock` em `at('2027-02-10','00:01')` deixa X `FORGIVING`.
      - X paga com `paymentDate '2027-02-09'`: `APPLIED`, X `PAID` no período `'2027-01-10'`, `paid_through = current_due = '2027-02-10'`, `ends_at NULL` e o `DELETE_PAYMENT` de X `DONE`.
      - Com `paymentDate '2027-02-10'`: quita `'2027-02-10'`, e `paid_through` fica `'2027-03-10'`.
  14. **Idempotência.**
      - Reenviar o mesmo pagamento dá `ALREADY_APPLIED`, inclusive quando ele está na linha nova de duplicidade.
      - O mesmo `payment.id` gravado em outra linha aberta lança erro.
  15. **`creditedPeriod` (puro).** Âncora 10:
      - `('2027-01-10', '2027-01-14')` dá `'2027-01-10'`;
      - `('2027-01-10', '2027-02-09')` dá `'2027-01-10'`;
      - `('2027-01-10', '2027-02-10')` dá `'2027-02-10'`;
      - `('2027-01-10', '2027-02-12')` dá `'2027-02-10'`;
      - `('2027-02-10', '2027-02-08')` dá `'2027-02-10'` (pago antes de D);
      - com âncora 31, `('2027-01-31', '2027-02-28')` dá `'2027-02-28'`.
  16. **Ordem não muda o resultado (R1).**
      - Cenário: X do período `'2027-01-10'` pago em `'2027-02-09'` e perdoado (`applyPlanClock` em `at('2027-02-10','00:01')`); Y do período `'2027-02-10'` pago em `'2027-02-12'`.
      - Rode a ordem Y depois X e a ordem X depois Y, em bancos iguais.
      - Espera-se, nas duas: `paid_through = current_due = '2027-03-10'`, X `PAID` em `'2027-01-10'`, Y `PAID` em `'2027-02-10'`, `ends_at NULL` e nenhum `REFUND_PAYMENT`.
  17. **Mês antigo pago tarde não limpa um atraso posterior.**
      - Cenário: depois de Y (item 16, só Y), perdoe `'2027-03-10'` (`applyPlanClock` em `at('2027-04-10','00:01')`, que define `ends_at`). Então aplique X.
      - Espera-se: X `PAID` em `'2027-01-10'`, `paid_through '2027-03-10'` e `current_due '2027-04-10'` inalterados, e `ends_at` mantido.

- [ ] **Passo 2: implementar.** O arquivo exporta:

```ts
export type PaymentFacts = { id: string; value: number; paymentDate: string; status: string };
export type PaymentOutcome = 'APPLIED' | 'ALREADY_APPLIED' | 'DUPLICATE' | 'AMOUNT_MISMATCH';
/** Lugar único da conversão Asaas → fatos do pagamento (webhook, efeito DELETE_PAYMENT e reconciliador). Sem paymentDate, a validação do item 1 alerta. */
export const paymentFactsOf = (p: AsaasPayment): PaymentFacts => ({ id: p.id, value: p.value, paymentDate: p.paymentDate ?? '', status: p.status });
export async function applyPayment(tx: AccountTx, planId: string, chargeId: string, payment: PaymentFacts, now: Date, deps: { emails: AlertEmails; alertEmail: string; actor: 'WEBHOOK' | 'SYSTEM' }): Promise<PaymentOutcome>
```

Em `billing-calendar.ts` (Spec 6, regra 2):

```ts
/** Spec 6, regra 2: mês aberto na data do pagamento. Antes do vencimento seguinte ao da cobrança, é o período dela; depois, o vencimento mais recente até a data do pagamento. */
export function creditedPeriod(anchorDay: number, chargePeriod: LocalDate, paymentDate: LocalDate): LocalDate {
  let period = chargePeriod;
  for (let next = nextDueAfter(anchorDay, period); next <= paymentDate; next = nextDueAfter(anchorDay, period)) period = next;
  return period;
}
```

O webhook (4.11) passa `actor: 'WEBHOOK'`; o reconciliador (5.1) passa `actor: 'SYSTEM'`.

Algoritmo:
1. **Data e relógio.**
   - Valide `payment.paymentDate` com `/^\d{4}-\d{2}-\d{2}$/` e `anchorDayOf`. É data pura, já na data local do Asaas (Etapa 0). Nunca passe por `new Date()`.
   - Formato inesperado: alerta `billing_unexpected_payment_date` e erro, para a inbox retentar.
   - Rode `applyPlanClock(tx, planId, clockAt)`, com `clockAt = min(now, startOfDaySP(paymentDate))` (Spec 6, regra 7).
   - Trave a cobrança com `FOR UPDATE`, na ordem plano → cobrança.
   - Leia do plano também `paid_through_date`, `ends_at` e `canceled_at`.
2. **Idempotência.** Procure a linha que já tem `asaas_payment_id = payment.id`:
   - é esta cobrança, já quitada (`PAID`, `DUPLICATE_REFUNDING`, `REFUND_FAILED`, `REFUNDED`), ou outra linha já quitada: devolva `ALREADY_APPLIED`;
   - é outra linha ainda aberta: lance erro (estado incoerente; a inbox retenta e alerta).
3. **Valor.** Se `Math.round(payment.value * 100) !== PLAN_PRICE_CENTS`, chame `raiseBillingAlert(..., 'billing_amount_mismatch', ...)` e devolva `AMOUNT_MISMATCH`.
4. **Ramo** (lugar único: `chooseBranch`), avaliado nesta ordem:
   1. cobrança `PAID` com outro `asaas_payment_id`: duplicidade `SAME_PERIOD`;
   2. plano `PENDING`: primeiro pagamento;
   3. plano `EXPIRED`: primeiro pagamento se o CNPJ está livre; senão, duplicidade `TAX_ID_TAKEN`;
   4. plano `CANCELED`: com `cancel_requested_at` preenchido, duplicidade `PLAN_CLOSED`; senão, siga os ramos 7 e 8 e o item 8, que decide entre mês antigo, restauração (item 5) e duplicidade `PLAN_CLOSED`;
   5. plano `EXEMPT`: duplicidade `PLAN_CLOSED`;
   6. `cancel_requested_at` preenchido: duplicidade `CANCEL_REQUESTED` (RN-27);
   7. `kind = 'FIRST'`: duplicidade `FIRST_ALREADY_APPLIED`;
   8. já existe `PAID` no `period_due_date` da própria cobrança: duplicidade `SAME_PERIOD`;
   9. senão: mensalidade aberta.

   CNPJ livre: `SELECT 1 FROM company_plans WHERE tax_id = $1 AND state IN ('PENDING','ACTIVE','EXEMPT') AND NOT tax_id_exception AND id <> $plan`.
5. **Restauração** (Spec 6, regra 6).
   - Condições: `cancel_requested_at IS NULL`, `paymentDate < todayInSaoPaulo(ends_at)`, CNPJ livre e nenhum outro plano `PENDING`, `ACTIVE` ou `EXEMPT` com o mesmo `company_id`.
   - `UPDATE company_plans SET state = 'ACTIVE', canceled_at = NULL, version = version + 1`.
   - Evento `CANCEL_REVERSED` com `{ paymentId, endsAt }`.
   - O `debit_mode` continua `MANUAL`.
6. **Duplicidade.**
   - `settleCharge` grava `DUPLICATE_REFUNDING`. Usa a própria linha quando ela não está quitada e não aponta para outro pagamento; senão, cria uma linha nova com o mesmo `kind`.
   - Na linha: `period_due_date` da própria cobrança, `asaas_payment_id` do pagamento e `duplicate_of_charge_id`. Este é a `PAID` do mesmo período (o da cobrança, ou o período creditado no ramo 8); no `FIRST_ALREADY_APPLIED`, a `FIRST` `PAID` do plano; nos outros motivos, `null`.
   - `enqueueEffect(tx, planId, { chargeId: <linha> }, 'REFUND_PAYMENT', { paymentId })`.
   - Evento `DUPLICATE_PAYMENT` com `{ paymentId, duplicateOfChargeId, reason }` e o ator `deps.actor`.
   - Devolva `DUPLICATE`.
7. **Primeiro pagamento.**
   - `anchor = anchorDayOf(paymentDate)` e `paidThrough = nextDueAfter(anchor, paymentDate)`.
   - Se `company_id IS NULL`, crie `companies (account_id, trade_name = requested_trade_name, tax_id, kind)`. O `kind` é `'PF'` quando o `tax_id` tem 11 dígitos e `'PJ'` nos outros casos; o motivo é o `companies_tax_id_chk`, e o CPF só existe por exceção (RN-06a). Crie também `company_users` com `role 'OWNER'` para `created_by_user_id`, e grave o `company_id` no plano.
   - `UPDATE company_plans SET state = 'ACTIVE', anchor_day, paid_through_date = current_due_date = paidThrough, access_until = accessUntil(paidThrough), ends_at = NULL, expired_at = NULL`.
   - O `debit_mode` só vira `AUTOMATIC` pelo `ACTIVATED` da autorização.
8. **Mensalidade aberta** (Spec 6, regras 1 e 2).
   - `credit = creditedPeriod(anchor_day, charge.period_due_date, paymentDate)`. Nunca use `CD` ou `PT` para escolher o período.
   - `credit > current_due_date`: lance erro (estado incoerente).
   - Já existe `PAID` em `credit`: duplicidade `SAME_PERIOD`.
   - `credit < PT` (mês antigo, Spec 6 regra 9), em plano `ACTIVE` ou `CANCELED` com `cancel_requested_at IS NULL`: grave PAID em `credit` pelo item 9, sem nenhum `UPDATE` em `company_plans`, sem restaurar e sem conferir as condições do item 5. Depois siga para o item 10, com o `paidThrough` atual no evento.
   - `paidThrough = max(PT, nextDueAfter(anchor_day, credit))` e `currentDue = max(CD, paidThrough)`.
   - Grave `paid_through_date = paidThrough`, `current_due_date = currentDue` e `access_until = accessUntil(paidThrough)`.
   - `ends_at = NULL` só se `paidThrough >= CD`; senão, mantenha.
   - A restauração do item 5 acontece aqui, depois do cálculo, e só se `paidThrough >= CD`; senão, duplicidade `PLAN_CLOSED`.
9. **Quitação da linha.**
   - `settleCharge` grava `status 'PAID'`, `asaas_payment_id`, `paid_at = now`, `payment_date` e `period_due_date` (`credit`, ou o próprio período no primeiro pagamento). O índice `billing_charges_paid_period_uq` garante um PAID por período.
   - Em qualquer linha que `settleCharge` grave (PAID ou DUPLICATE_REFUNDING): `UPDATE billing_effects SET state = 'DONE', completed_at = now(), last_error = 'superseded_by_payment' WHERE charge_id = <linha> AND type = 'DELETE_PAYMENT' AND state = 'PENDING'`.
   - `supersedeOpenCharges`: as outras cobranças `CREATING`, `UNKNOWN` ou `AWAITING_PAYMENT` do plano com período até o quitado viram `CANCELED` com `DELETE_PAYMENT`, quando têm `asaas_payment_id`, ou `FAILED` `superseded_by_payment`, quando não têm. No primeiro pagamento, isso vale para todas as abertas, de qualquer período (RN-12).
10. Evento `PAYMENT_APPLIED` com `{ periodDueDate, paidThrough, paymentId }` e o ator `deps.actor`. Devolva `APPLIED`.

Toda escrita aqui é SQL na transação recebida. Não há chamada ao Asaas: o estorno é um efeito.

- [ ] **Passo 3:** rode o teste. Expected: PASS, com `Tests  17 passed (17)`.
- [ ] **Passo 4:** exclua o teste e os resultados gerados.

### Tarefa 4.7: Views (Spec 9 `ChargeView`, `PlanView` e `GET /companies`; RN-14 e RN-24) `[TEMPORÁRIO]`

**Files:**
- Modify: `backend/src/billing/billing-standing.ts`, para acrescentar `payNowAllowed`, que fica com a regra da RN-14 num lugar único;
- Create: `backend/src/billing/billing-views.ts`;
- Modify: `backend/src/companies/companies.service.ts` (`list` da Tarefa 3.8), para acrescentar `billing`;
- Test: `backend/tests/billing-views.test.ts`.

- [ ] **Passo 1: `payNowAllowed` em `billing-standing.ts`**

```ts
/** Spec 8: período em reserva (já teve AUTOMATIC ou FALLBACK e não tem instrução viva; Spec 6) é Pix manual para aviso e "Pagar agora". O acesso não depende disso. */
export const periodDebitMode = (debitMode: DebitMode, manualPeriod: boolean): DebitMode => (manualPeriod ? 'MANUAL' : debitMode);

/**
 * RN-14: no Pix manual, a partir de D-3 e em qualquer atraso; no débito automático, só depois de recusa.
 * Plano pendente pode gerar outro QR do 1º pagamento.
 */
export function payNowAllowed(view: PlanStandingView, debitMode: DebitMode, automaticRefused: boolean): boolean {
  if (view.standing === 'PENDING') return true;
  if (!['PAID', 'OVERDUE', 'BLOCKED'].includes(view.standing)) return false;
  if (debitMode === 'AUTOMATIC') return automaticRefused && view.daysUntilDue !== null && view.daysUntilDue < 0; // RN-14: Asaas bloqueia outro meio até o fim de D
  return view.standing !== 'PAID' || (view.daysUntilDue !== null && view.daysUntilDue <= 3);
}
```

- [ ] **Passo 2: teste que falha**

Os casos usam banco real, plano e cobranças inseridos por SQL e relógio injetado:
1. Mapeamento de status do `ChargeView`:

   | Status da cobrança | Status exibido |
   |---|---|
   | `CREATING`, `UNKNOWN` | `PROCESSING` |
   | `AWAITING_PAYMENT` | `AWAITING_PAYMENT` |
   | `EXPIRED`, `FORGIVING`, `FORGIVEN`, `CANCELED` | `EXPIRED` |
   | `FAILED` | `FAILED` |
   | `DUPLICATE_REFUNDING`, `REFUND_FAILED` | `REFUNDING` |
   | `REFUNDED` | `REFUNDED` |
   | `PAID` | `PAID`, com `companyId` preenchido |

2. `qr` só aparece em `AWAITING_PAYMENT`. `countdown` vale `true` com validade abaixo de 24 h e `false` com o QR de 12 meses.
3. `PlanView`:
   - plano pago em D-2 no Pix manual: `actions.pay = true`, `cancel = true`, `undoCancel = false`;
   - D-5: `pay = false`;
   - débito automático sem recusa: `pay = false`;
   - com a cobrança AUTOMATIC do período em `last_error = 'INSTRUCTION_REFUSED'`: `pay = true`;
   - débito automático com a AUTOMATIC do período `CANCELED` (recusa no agendamento) e uma `FALLBACK` `AWAITING_PAYMENT` do período (V1):
     - em D-2: `noticeKind 'UPCOMING_MANUAL'` e `pay = true`;
     - em D: `'DUE_TODAY_MANUAL'`;
     - em D+7: `standing 'BLOCKED'` e `pay = true`;
     - o `debitMode` continua `'AUTOMATIC'`;
     - o `access` é igual ao do mesmo plano sem FALLBACK. A equivalência da 3.3 continua verde, porque o acesso não lê o `debitMode`.
   - cancelamento pedido: `undoCancel = true` e `standingLabel = 'Cancelado · acesso até DD/MM'`.
4. `listPlans` não devolve plano `EXPIRED`; o `PENDING` vem com `openCharge`.
5. `debitDisabledByBank = true` quando a última autorização está `CANCELLED` com `cancellation_reason = 'REQUESTED_BY_PAYER_USER'`.
6. `companyBillingBlocks` devolve o bloco da Spec 9. `payableByMe` é `false` para o colaborador.

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-views.test.ts`

Expected: FAIL, porque o módulo ainda não existe.

- [ ] **Passo 3: implementar `billing-views.ts`**

```ts
/** Montagem das formas públicas do billing (Spec 9). Só lê; a regra de situação vem de planStanding e payNowAllowed. */
import { and, inArray, ne, sql } from 'drizzle-orm';
import { companyPlans } from '@gestaonf/database/schema';
import type { AccountDb } from '../accounts/account-policy.js';
import { planStanding, payNowAllowed, type DebitMode, type PlanSnapshot, type PlanState } from './billing-standing.js';
import { isValidCnpj } from '../customers/tax-id.js';

/** RN-06a: contratar pelo sistema (empresa nova ou reativação) exige CNPJ válido; CPF é exceção do Pedro por SQL. Lugar único da regra. */
export const selfServiceTaxId = (taxId: string | null): boolean => taxId !== null && isValidCnpj(taxId);

const CHARGE_STATUS: Record<string, 'PROCESSING' | 'AWAITING_PAYMENT' | 'PAID' | 'EXPIRED' | 'FAILED' | 'REFUNDING' | 'REFUNDED'> = {
  CREATING: 'PROCESSING', UNKNOWN: 'PROCESSING', AWAITING_PAYMENT: 'AWAITING_PAYMENT', PAID: 'PAID', EXPIRED: 'EXPIRED', FORGIVING: 'EXPIRED',
  FORGIVEN: 'EXPIRED', CANCELED: 'EXPIRED', FAILED: 'FAILED', DUPLICATE_REFUNDING: 'REFUNDING', REFUND_FAILED: 'REFUNDING', REFUNDED: 'REFUNDED',
};
const DAY_MS = 86_400_000;

type ChargeRow = { id: string; plan_id: string; kind: string; status: string; period_due_date: string; amount_cents: number; qr_payload: string | null; qr_expires_at: Date | null; company_id: string | null };
type PlanRow = { id: string; account_id: string; company_id: string | null; company_name: string | null; requested_trade_name: string | null; tax_id: string | null; state: PlanState;
  debit_mode: DebitMode; paid_through_date: string | null; current_due_date: string | null; access_until: Date | null; ends_at: Date | null;
  cancel_requested_at: Date | null; owner_user_id: string; automatic_refused: boolean; manual_period: boolean; payer_revoked: boolean; created_at: Date; version: number };

export function presentCharge(row: ChargeRow, now: Date) {
  const status = CHARGE_STATUS[row.status];
  const expiresAt = row.qr_expires_at ? new Date(row.qr_expires_at) : null;
  const qr = status === 'AWAITING_PAYMENT' && row.qr_payload && expiresAt
    ? { payload: row.qr_payload, expiresAt: expiresAt.toISOString(), countdown: expiresAt.getTime() - now.getTime() < DAY_MS } : null;
  return { id: row.id, planId: row.plan_id, kind: row.kind, status, periodDueDate: row.period_due_date, amountCents: row.amount_cents, qr, companyId: status === 'PAID' ? row.company_id : null };
}
export type ChargeView = ReturnType<typeof presentCharge>;

const chargeSelect = sql`SELECT bc.id, bc.plan_id, bc.kind, bc.status, bc.period_due_date::text, bc.amount_cents, bc.qr_payload, bc.qr_expires_at, cp.company_id
  FROM billing_charges bc JOIN company_plans cp ON cp.id = bc.plan_id`;

export async function chargeViewFor(db: AccountDb, chargeId: string, now: Date) {
  const [row] = await db.execute<ChargeRow>(sql`${chargeSelect} WHERE bc.id = ${chargeId}`);
  return row ? presentCharge(row, now) : null;
}

/** Cobrança aberta mais recente do plano (a que o titular paga). */
export async function openChargeFor(db: AccountDb, planId: string, now: Date) {
  const [row] = await db.execute<ChargeRow>(sql`${chargeSelect} WHERE bc.plan_id = ${planId} AND bc.status IN ('CREATING','UNKNOWN','AWAITING_PAYMENT') ORDER BY bc.created_at DESC LIMIT 1`);
  return row ? presentCharge(row, now) : null;
}

const planSelect = sql`SELECT cp.id, cp.account_id, cp.company_id, c.trade_name AS company_name, cp.requested_trade_name, cp.tax_id, cp.state, cp.debit_mode,
  cp.paid_through_date::text, cp.current_due_date::text, cp.access_until, cp.ends_at, cp.cancel_requested_at, a.owner_user_id, cp.created_at, cp.version,
  EXISTS (SELECT 1 FROM billing_charges r WHERE r.plan_id = cp.id AND r.kind = 'AUTOMATIC' AND r.period_due_date = cp.current_due_date
    AND r.status = 'AWAITING_PAYMENT' AND r.last_error = 'INSTRUCTION_REFUSED') AS automatic_refused,
  (EXISTS (SELECT 1 FROM billing_charges f WHERE f.plan_id = cp.id AND f.kind IN ('AUTOMATIC','FALLBACK') AND f.period_due_date = cp.current_due_date)
    AND NOT EXISTS (SELECT 1 FROM billing_charges l WHERE l.plan_id = cp.id AND l.kind = 'AUTOMATIC' AND l.period_due_date = cp.current_due_date
      AND l.status IN ('CREATING','UNKNOWN','AWAITING_PAYMENT'))) AS manual_period,
  coalesce((SELECT pa.cancellation_reason = 'REQUESTED_BY_PAYER_USER' FROM billing_pix_authorizations pa WHERE pa.plan_id = cp.id
    ORDER BY pa.created_at DESC LIMIT 1), false) AS payer_revoked
  FROM company_plans cp JOIN accounts a ON a.id = cp.account_id LEFT JOIN companies c ON c.id = cp.company_id`;

export const snapshotOf = (row: PlanRow): PlanSnapshot => ({ state: row.state, debitMode: periodDebitMode(row.debit_mode, row.manual_period), paidThroughDate: row.paid_through_date,
  currentDueDate: row.current_due_date, accessUntil: row.access_until && new Date(row.access_until), endsAt: row.ends_at && new Date(row.ends_at),
  cancelRequestedAt: row.cancel_requested_at && new Date(row.cancel_requested_at) });

function presentPlan(row: PlanRow, viewerId: string, now: Date, openCharge: ChargeView | null) {
  const view = planStanding(snapshotOf(row), now);
  const owner = row.owner_user_id === viewerId;
  const endsAt = row.ends_at ? new Date(row.ends_at) : null;
  const cancelRequested = row.cancel_requested_at !== null;
  return {
    id: row.id, version: row.version, companyId: row.company_id, companyName: row.company_name ?? row.requested_trade_name, taxId: row.tax_id,
    standing: view.standing, standingLabel: view.label, debitMode: row.debit_mode,
    debitModeLabel: row.debit_mode === 'AUTOMATIC' ? 'Débito automático' : 'Pix manual',
    dueDate: view.dueDate, accessUntilLabel: view.standing === 'CANCEL_SCHEDULED' ? view.label : null, endsAt: endsAt?.toISOString() ?? null,
    cancelRequested, debitDisabledByBank: row.debit_mode === 'MANUAL' && row.payer_revoked, openCharge: owner ? openCharge : null,
    noticeKind: view.noticeKind, daysUntilDue: view.daysUntilDue,
    actions: {
      pay: owner && payNowAllowed(view, periodDebitMode(row.debit_mode, row.manual_period), row.automatic_refused), // debitMode e debitModeLabel da view continuam com o valor gravado
      cancel: owner && row.state === 'ACTIVE' && !cancelRequested && (endsAt === null || now < endsAt),
      undoCancel: owner && cancelRequested && endsAt !== null && now < endsAt,
      reactivate: owner && row.state === 'CANCELED' && row.company_id !== null && selfServiceTaxId(row.tax_id),
    },
  };
}
export type PlanView = ReturnType<typeof presentPlan>;

/** GET /billing/plans: planos das contratações de que o usuário é titular; EXPIRED não aparece (Spec 9). */
export async function listPlans(db: AccountDb, ownerId: string, now: Date): Promise<PlanView[]> {
  const rows = await db.execute<PlanRow>(sql`${planSelect} WHERE a.owner_user_id = ${ownerId} AND cp.state <> 'EXPIRED' ORDER BY cp.created_at`);
  return Promise.all(rows.map(async row => presentPlan(row, ownerId, now, await openChargeFor(db, row.id, now))));
}

export async function planViewFor(db: AccountDb, planId: string, viewerId: string, now: Date) {
  const [row] = await db.execute<PlanRow>(sql`${planSelect} WHERE cp.id = ${planId}`);
  return row ? presentPlan(row, viewerId, now, await openChargeFor(db, row.id, now)) : null;
}

const billingBlock = (plan: PlanView) => ({ planId: plan.id, standing: plan.standing, standingLabel: plan.standingLabel, noticeKind: plan.noticeKind, dueDate: plan.dueDate,
  daysUntilDue: plan.daysUntilDue, endsAt: plan.endsAt, debitMode: plan.debitMode, payableByMe: plan.actions.pay });
export type BillingBlock = ReturnType<typeof billingBlock>;

/** Bloco `billing` de GET /companies (Spec 9): por empresa, o plano vigente; sem vigente, o mais recente não expirado. */
export async function companyBillingBlocks(db: AccountDb, companyIds: readonly string[], viewerId: string, now: Date): Promise<Map<string, BillingBlock>> {
  const blocks = new Map<string, BillingBlock>();
  if (!companyIds.length) return blocks;
  const candidates = db.select({ id: companyPlans.id }).from(companyPlans)
    .where(and(inArray(companyPlans.companyId, [...companyIds]), ne(companyPlans.state, 'EXPIRED')));
  const rows = await db.execute<PlanRow>(sql`${planSelect} WHERE cp.id IN (${candidates})
    ORDER BY (cp.state IN ('PENDING','ACTIVE','EXEMPT')) DESC, cp.created_at DESC`);
  for (const row of rows) if (row.company_id && !blocks.has(row.company_id)) blocks.set(row.company_id, billingBlock(presentPlan(row, viewerId, now, null)));
  return blocks;
}
```

Imports extras em `billing-views.ts`: `companyPlans` de `@gestaonf/database/schema` e `and`, `inArray` e `ne` de `drizzle-orm`. A lista de ids vai numa subconsulta do Drizzle (padrão `inArray` do repositório, sem `sql.raw`). A ordenação põe o plano vigente primeiro, e o `Map` fica com o primeiro plano de cada empresa.

- [ ] **Passo 4: `companies.service.ts` `list`**

Depois de `entries`, rode:

```ts
const blocks = await companyBillingBlocks(this.database.db, entries.map(e => e.membership.actor.companyId), userId, new Date());
```

E monte cada item com `billing: blocks.get(row.id) ?? null`. Uma empresa sem plano vigente legível não aparece, porque o resolvedor já a exclui.

- [ ] **Passo 5:** rode o teste. Expected: PASS, com `Tests  6 passed (6)`. Depois rode `npm run backend:typecheck`, sem erros.
- [ ] **Passo 6:** exclua o teste e os resultados gerados.

### Tarefa 4.8: Checkout (Spec 9 `POST /billing/checkout`, 14, RN-03, RN-04, RN-06, RN-06a, RN-08, RN-19, Q5) `[TEMPORÁRIO, mais casos permanentes na 4.12]`

**Files:**
- Create: `backend/src/billing/billing-checkout.service.ts`;
- Modify: `backend/src/billing/billing-errors.ts`, com mais exceções;
- Modify: `backend/src/accounts/accounts.service.ts`, com `defaultPlansAccount`;
- Test: `backend/tests/billing-checkout.test.ts`.
- Modify: `backend/database/src/schema.ts` e Create: `backend/database/drizzle/0085_billing_checkout_requests.sql` e `meta/`, gerados como a 0084 na Tarefa 2.7. A 0085 cria `billing_checkout_requests` (Spec 7). Em `company_plans`, remove `company_plans_request_uq`, `company_plans_request_chk`, `request_key` e `request_hash`.
- Modify: `backend/tests/rls/catalog.ts` (`billing_checkout_requests` no grupo `'10'`; `PENDING_LIMIT = 96`) e `backend/tests/rls/rls-catalog.test.ts` (99 tabelas).

- [ ] **Passo 1: erros novos em `billing-errors.ts`** (textos da Spec 9)

| Código | Status | Texto |
|---|---|---|
| `PENDING_LIMIT` | 409 | "Você já tem planos aguardando pagamento. Conclua ou aguarde o descarte em até 7 dias." |
| `COMPANY_HAS_PLAN` | 409 | "Esta empresa já tem um plano vigente." |
| `IDEMPOTENCY_CONFLICT` | 409 | "Esta solicitação já foi usada com outros dados." |
| `GATEWAY_UNAVAILABLE` | 503 | "Não foi possível gerar o Pix agora. Tente novamente em instantes." |
| `NOTHING_TO_PAY` | 409 | "Não há mensalidade para pagar agora." |
| `INVALID_TAX_ID` | 400 | "Informe um CNPJ válido." |
| `TAX_ID_SUPPORT_ONLY` | 409 | "Para contratar o plano desta empresa, fale com a GestãoNF." |

Use o mesmo formato `{ statusCode, code, message }` da Tarefa 3.1. Os textos de `COMPANY_HAS_PLAN`, `IDEMPOTENCY_CONFLICT` e `INVALID_TAX_ID` não estão na Spec; ver perguntas.

- [ ] **Passo 2: `defaultPlansAccount` em `accounts.service.ts`** (RN-03, Q5)

```ts
  /** RN-03 e Q5: a contratação ACTIVE mais antiga do titular; sem nenhuma, cria a padrão já ACTIVE/PLANS. */
  async defaultPlansAccount(tx: AccountTx, userId: string, name: string) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`account-create:${userId}`},0))`);
    const [oldest] = await tx.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.ownerUserId, userId), eq(accounts.status, 'ACTIVE'))).orderBy(accounts.createdAt).limit(1);
    if (oldest) return oldest.id;
    const [account] = await tx.insert(accounts).values({ ownerUserId: userId, name, requestKey: 'plans-default-account', requestHash: createHash('sha256').update(name).digest('hex'), status: 'ACTIVE' })
      .onConflictDoNothing().returning();
    const id = account?.id ?? (await tx.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.ownerUserId, userId), eq(accounts.requestKey, 'plans-default-account'))))[0].id;
    if (account) {
      await tx.insert(accountSubscriptions).values({ accountId: id, status: 'ACTIVE', source: 'PLANS' });
      await tx.insert(userManagementEvents).values({ accountId: id, actorUserId: userId, eventType: 'ACCOUNT_CREATED' });
    }
    return id;
  }
```

Confira se `ACCOUNT_CREATED` é aceito pelo CHECK de `user_management_events` (o mesmo valor já é usado em `createInTx:30`).

- [ ] **Passo 3: teste que falha**

O teste usa `FakeAsaas` (Tarefa 4.3) injetado no serviço e a flag de Pix Automático ligada, salvo o caso 7.
1. Checkout novo `{ taxId, tradeName }`:
   - cria um plano PENDING (com `request_key`), uma cobrança FIRST `AWAITING_PAYMENT` e uma autorização `CREATED` com `contract_id` = id da cobrança sem hífens;
   - devolve `ChargeView` com `qr.countdown = true`;
   - o cliente Asaas é criado uma vez, com `externalReference = plan.id`;
   - usuário sem contratação: é criada uma ACTIVE/PLANS (Q5).
2. Mesma chave e mesmo corpo devolvem o mesmo `ChargeView`, sem nova chamada ao Asaas. Mesma chave com outro corpo: 409 `IDEMPOTENCY_CONFLICT`.
3. CNPJ inválido: 400 `INVALID_TAX_ID`. Um CPF de 11 dígitos também dá 400 (checkout só CNPJ).
4. CNPJ de outro titular em plano vigente: 409 `TAX_ID_IN_USE`. CNPJ em PENDING do próprio titular: devolve esse plano e o QR aberto, sem criar outro.
5. O quarto PENDING na mesma contratação dá 409 `PENDING_LIMIT`.
6. Reativação `{ companyId }` de empresa com plano CANCELED: cria PENDING com `company_id`. Empresa com plano vigente: 409 `COMPANY_HAS_PLAN`. Empresa de outra contratação: 404. Empresa com CPF (ou sem documento) e plano CANCELED: 409 `TAX_ID_SUPPORT_ONLY`, sem plano criado, e o `PlanView` dela traz `actions.reactivate = false`; com CNPJ, `true`.
7. Reserva (`pixAutomaticEnabled: false`): `createPayment` sem autorização e depois `pixQrCode`; `qr.countdown = false`.
8. `failNext('createAuthorization', AsaasUncertain)`: cobrança e autorização `UNKNOWN`, resposta 201 com `status: 'PROCESSING'`. `failNext('createAuthorization', AsaasRejected)`: cobrança `FAILED` e 503 `GATEWAY_UNAVAILABLE`.
9. Chave reaproveitada: K com o CNPJ A reaproveita o PENDING do titular; K com o CNPJ B dá 409 `IDEMPOTENCY_CONFLICT` e não cria plano; K com o CNPJ A de novo devolve o mesmo plano.

Run: `npx vitest run tests/billing-checkout.test.ts`

Expected: FAIL, porque o módulo ainda não existe.

- [ ] **Passo 4: implementar `billing-checkout.service.ts`**

A classe Nest `BillingCheckoutService` recebe:
- `DatabaseService`;
- `ASAAS_CLIENT` (`AsaasClient`);
- `BILLING_CONFIG` (`BillingConfig`);
- `AccountsService`;
- `EmailsService`;
- `RequestThrottleService`.

Ela expõe `checkout(userId, input, key, now: Date)` e o método público `issueCharge(chargeId)` (sem rota), usado pela 4.9 (`pay`), pela 4.11 (FALLBACK na recusa de agendamento) e pela 5.1 (FALLBACK com menos de 4 dias). As datas da fase 1 vêm de `now`; o `issueCharge` usa só os dados gravados na cobrança.

**Reserva, lugar único.** `export async function insertFallback(tx: AccountTx, planId: string, period: LocalDate): Promise<string | null>` neste arquivo. Ele faz `INSERT ... (kind 'FALLBACK', status 'CREATING', amount_cents 24900) ON CONFLICT DO NOTHING RETURNING id` e grava o evento `FALLBACK_CREATED`. A chamada a `issueCharge(id, now)` fica com quem chamou, depois do commit. Usam esta função a agenda (5.1), a recusa no agendamento (4.11 webhook), a recusa do `CREATE_INSTRUCTION` (4.11 efeitos) e o reconciliador (5.1).

**Fase 1, transação de banco sem chamada externa.**
1. Rate limit: `this.throttle.consume(RATE_LIMITS.billingCheckoutUser, userId)`. A regra é criada na 4.12.
2. Advisory lock `billing-checkout:<userId>`, no padrão de `accounts.service.ts:24`.
3. `hash = sha256(JSON.stringify(input))`. Se existe `billing_checkout_requests (user_id, request_key)`:
   - hash diferente: `IdempotencyConflictException`;
   - hash igual: devolve `{ planId, chargeId }` da cobrança FIRST aberta mais recente, ou de nenhuma; nesse caso a fase 3 cria outra.
4. **Empresa nova:**
   - `taxId` em caixa alta, 14 caracteres e `isValidCnpj` (`customers/tax-id.ts`); senão `InvalidTaxIdException`;
   - se o próprio titular tem PENDING com esse `tax_id`, reutiliza o plano e a cobrança;
   - `accountId = defaultPlansAccount(tx, userId, tradeName)`;
   - `SELECT count(*) FROM company_plans WHERE account_id = $1 AND state = 'PENDING'`; com 3 ou mais, `PendingLimitException`;
   - `INSERT` do plano PENDING com `tax_id` e `requested_trade_name`. A violação de `company_plans_tax_id_current_uq` vira `TaxIdInUseException` (`violatedConstraint`).
5. **Reativação:**
   - `SELECT c.id, c.account_id, c.tax_id FROM companies c JOIN accounts a ON a.id = c.account_id WHERE c.id = $1 AND a.owner_user_id = $userId FOR UPDATE`; sem linha, 404 "Empresa não encontrada";
   - se `!selfServiceTaxId(c.tax_id)` (CPF ou sem documento): `TaxIdSupportOnlyException` (RN-06a), antes de olhar o plano vigente;
   - plano vigente da empresa: se é PENDING do próprio titular, reutiliza; senão `CompanyHasPlanException`;
   - `INSERT` PENDING com `company_id` e o `tax_id` da empresa. Aqui o `tax_id` é sempre um CNPJ válido (RN-06a).
6. Cobrança: `INSERT billing_charges (plan_id, period_due_date = todayInSaoPaulo(now), kind 'FIRST', status 'CREATING', amount_cents 24900)`.
7. Com Pix Automático: `INSERT billing_pix_authorizations (plan_id, charge_id, contract_id = chargeId sem hífens, status 'CREATING', start_date = nextDueAfter(anchorDayOf(today), today))`. Esse `start_date` vale salvo o que a Etapa 0, item 9, disser.
8. Evento `CHECKOUT_STARTED`, ator `USER`.
9. Toda saída da fase 1 que devolve um plano, criado ou reaproveitado nos itens 4 e 5, grava `INSERT INTO billing_checkout_requests (user_id, request_key, request_hash, plan_id)`. O advisory lock do item 2 serializa o titular.

**Fase 2: `issueCharge(chargeId)`, fora de transação.**
1. **Cliente Asaas:**
   - se `plan.asaas_customer_id` é nulo, `findCustomer(plan.id)` e, sem resultado, `createCustomer({ name, cpfCnpj: plan.tax_id, email do titular, externalReference: plan.id })`;
   - grava o id numa transação curta, com `UPDATE ... WHERE asaas_customer_id IS NULL`;
   - `AsaasUncertain` na criação do cliente marca a cobrança `UNKNOWN`. O reconciliador consulta por `externalReference` antes de recriar.
2. **Jornada 3:**
   - `createAuthorization({ customerId, contractId, startDate })`;
   - sucesso: numa transação, autorização `CREATED` com `asaas_authorization_id`, e cobrança `AWAITING_PAYMENT` com `asaas_authorization_id`, `qr_payload`, `qr_expires_at` e `asaas_payment_id` do pagamento imediato, se o Asaas informar (campo da Etapa 0, item 5);
   - `AsaasRejected`: cobrança `FAILED` com `last_error` (códigos) e autorização `REFUSED`, depois `GatewayUnavailableException`. Se a cobrança é `FALLBACK`, sai também `raiseBillingAlert('billing_fallback_failed', { planId, chargeId })`. Ninguém está olhando a tela nesse momento;
   - `AsaasUncertain`: as duas em `UNKNOWN`, e a resposta segue como `PROCESSING`.
3. **Reserva:**
   - `createPayment({ customer, dueDate: period_due_date, externalReference: chargeId })` e depois `pixQrCode(id)`;
   - grava `asaas_payment_id`, `qr_payload` e `qr_expires_at`;
   - se `pixQrCode` falhar depois do pagamento criado, repita uma vez após 2 s em `AsaasRejected`, porque na Etapa 0 a primeira chamada logo após o `createPayment` deu 400 e a repetição deu 200. Se falhar de novo, a cobrança fica `AWAITING_PAYMENT` sem QR, e `GET /billing/charges/:id` tenta de novo (Tarefa 4.12).
4. Toda atualização de status usa `WHERE status IN ('CREATING','UNKNOWN')`, para não sobrescrever um webhook que chegou antes.

**Fase 3:** devolve `chargeViewFor(db, chargeId, now)`, com 201.

**Logs:**
- `billing_checkout_started` com `planId` e `chargeId`;
- `billing_gateway_rejected` com os códigos.

Nunca registre CNPJ completo (só os 4 últimos dígitos), QR, chave ou token.

- [ ] **Passo 5:** rode o teste. Expected: PASS, com `Tests  9 passed (9)`.
- [ ] **Passo 6:** exclua o teste e os resultados gerados.

### Tarefa 4.9: "Pagar agora" (Spec 9 `POST /billing/plans/:id/pay`, RN-14, RN-16, 14) `[TEMPORÁRIO, mais casos permanentes na 4.12]`

**Files:**
- Modify: `backend/src/billing/billing-checkout.service.ts`, com o método `pay(userId, planId, key, now)`;
- Test: `backend/tests/billing-pay.test.ts`.

- [ ] **Passo 1: teste que falha**
1. Pix manual em D-2: cria uma cobrança MANUAL Jornada 3 do período `current_due_date`. Uma segunda chamada com outra chave, com o QR ainda válido por mais de 2 min, devolve **a mesma** cobrança.
2. QR com menos de 2 min de validade: a cobrança antiga vai a `EXPIRED` e outra é criada para o mesmo período.
3. D-5: 409 `NOTHING_TO_PAY`. Plano EXEMPT ou CANCELED: 409 `NOTHING_TO_PAY`.
4. Débito automático com a cobrança AUTOMATIC do período em `last_error = 'INSTRUCTION_REFUSED'`: devolve essa cobrança com o QR de `pixQrCode` (`countdown = false`), sem criar outra. Sem recusa, ou com recusa ainda no dia D: `NOTHING_TO_PAY`.
5. Cobrança FALLBACK aberta: sempre reaproveitada.
6. Plano PENDING com o QR do checkout expirado: cria outra FIRST.
7. Colaborador: 403 `ACCOUNT_OWNER_REQUIRED`. Plano de outro titular: 404.
8. Mesma chave: mesma resposta. Mesma chave em outro plano não conflita, porque o índice é `(plan_id, request_key)`.
9. Plano ACTIVE com CPF (`tax_id_exception`, criado por SQL) em D-2: "Pagar agora" cria a cobrança normalmente, e o cliente Asaas recebe o CPF de 11 dígitos (RN-06a).

Run: `npx vitest run tests/billing-pay.test.ts`

Expected: FAIL, porque o método ainda não existe.

- [ ] **Passo 2: implementar `pay`**
1. Rate limit `RATE_LIMITS.billingPayUser`.
2. **Transação:**
   - `const plan = await applyPlanClock(tx, planId, now)`, que já faz o `FOR UPDATE`;
   - plano inexistente, ou titular (`accounts.owner_user_id`) diferente de `userId`: 404 se o usuário não pertence à contratação, `AccountOwnerRequiredException` se é membro sem ser titular;
   - se existe cobrança com `(plan_id, request_key = key)`, devolve o id dela. O hash é `sha256(planId)`, porque o corpo é vazio; outro hash dá `IdempotencyConflictException`;
   - leia o `PlanRow` (o `planSelect` da 4.7 pode ser exportado) e calcule `planStanding(snapshotOf(row), now)` e `payNowAllowed(view, periodDebitMode(row.debit_mode, row.manual_period), row.automatic_refused)`. Falso dá `NothingToPayException`.
3. **Escolha da cobrança, nesta ordem:**
   1. débito automático com recusa: a cobrança AUTOMATIC do período, gravando `request_key` nela se estiver vazio;
   2. FALLBACK aberta do período;
   3. cobrança aberta (MANUAL ou FIRST) com `qr_expires_at > now + 2 min`, ou em `CREATING`/`UNKNOWN` (devolvida como `PROCESSING`);
   4. senão: `UPDATE ... SET status = 'EXPIRED' WHERE plan_id AND period_due_date AND status = 'AWAITING_PAYMENT'`, seguido de `INSERT` de cobrança nova com `kind = state === 'PENDING' ? 'FIRST' : debit_mode === 'AUTOMATIC' ? 'FALLBACK' : 'MANUAL'` (no AUTOMATIC só se chega aqui em período em reserva), período `current_due_date` (no PENDING, hoje), status `CREATING`, `request_key` e `request_hash`, mais a autorização `CREATING` se o Pix Automático estiver ligado e o `kind` for `FIRST` ou `MANUAL`.

   A violação de `billing_charges_open_period_uq` (concorrência) não deve acontecer com o plano travado. Se acontecer, releia a aberta e devolva-a.
4. **Fora da transação:**
   - cobrança nova: `issueCharge(chargeId)` (Tarefa 4.8);
   - cobrança AUTOMATIC ou FALLBACK sem QR: `pixQrCode(asaas_payment_id)` e gravação do QR.
5. Devolve `chargeViewFor`.

Evento `PAY_NOW_REQUESTED`, ator `USER`.

- [ ] **Passo 3:** rode o teste. Expected: PASS, com `Tests  9 passed (9)`.
- [ ] **Passo 4:** exclua o teste e os resultados gerados.

### Tarefa 4.10: Cancelar e desfazer (Spec 9, RN-17, RN-18) `[TEMPORÁRIO]`

**Files:**
- Create: `backend/src/billing/billing-plans.service.ts`
- Modify: `backend/src/billing/billing-standing.ts` (`titularCancelEndsAt`)
- Modify: `backend/src/billing/billing-errors.ts`
- Test: `backend/tests/billing-plans.test.ts`

- [ ] **Passo 1: erros**

| Código | Status | Texto |
|---|---|---|
| `VERSION_CONFLICT` | 409 | "O plano mudou. Atualize a página e tente de novo." |
| `CANNOT_UNDO` | 409 | "Não é mais possível desfazer o cancelamento." |
| `CANNOT_CANCEL` | 409 | "Este plano não pode ser cancelado." |

`CANNOT_CANCEL` não está na Spec. Ele cobre o plano que não está `ACTIVE` ou que já teve o cancelamento pedido. Os textos dos três códigos são propostas e vão junto com as perguntas.

- [ ] **Passo 2: teste que falha** (banco real, relógio injetado, plano com D `'2027-01-10'`)

| # | Cenário | Resultado esperado |
|---|---|---|
| 1 | Cancelar em dia: `now = at('2027-01-05')`, autorização ativa, uma cobrança AUTOMATIC do período em `AWAITING_PAYMENT` | `cancel_requested_at` e `cancel_requested_by` preenchidos, `ends_at = cancelEndsAt(D)`, `debit_mode 'MANUAL'`, `active_authorization_id NULL`, efeito `CANCEL_AUTHORIZATION` com `authorizationId`, cobrança `CANCELED` com efeito `DELETE_PAYMENT`, `version + 1`, `PlanView.standing 'CANCEL_SCHEDULED'`, evento `CANCEL_REQUESTED` |
| 2 | Cancelar em atraso, `now = at('2027-01-12')` | `ends_at = now`, plano `CANCELED` na mesma transação (via `applyPlanClock`), `PlanView.standing 'CANCELED'` (RN-17) |
| 3 | `expectedVersion` errado | 409 `VERSION_CONFLICT` |
| 4 | Cancelar duas vezes, ou cancelar plano EXEMPT | 409 `CANNOT_CANCEL` |
| 5 | Desfazer antes de `ends_at` | `ends_at`, `cancel_requested_at` e `cancel_requested_by` nulos, `debit_mode 'MANUAL'`, evento `CANCEL_UNDONE`, `PlanView.standing 'PAID'` (RN-18) |
| 6 | Desfazer depois de `ends_at`, ou desfazer o caso 2 | 409 `CANNOT_UNDO` |
| 7 | Colaborador | 403 `ACCOUNT_OWNER_REQUIRED` |

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-plans.test.ts`

Expected: FAIL, porque o módulo ainda não existe.

- [ ] **Passo 3: implementar** `BillingPlansService` com `list(userId, now)`, `cancel(userId, planId, expectedVersion, now)` e `undoCancel(...)`.

`list(userId, now)` devolve `listPlans(db, userId, now)`, da 4.7.

`cancel(userId, planId, expectedVersion, now)`, em uma transação:
1. `applyPlanClock(tx, planId, now)` (lock). Sem plano: 404. Depois, `assertPlanOwner(tx, planId, userId)`, uma função local que devolve 404 para não membro e `AccountOwnerRequiredException` para membro sem titularidade.
2. Releia `version`, `state`, `cancel_requested_at`, `current_due_date` e `active_authorization_id`. Com `version !== expectedVersion`, `VersionConflictException`. Com `state !== 'ACTIVE'` ou `cancel_requested_at` preenchido, `CannotCancelException`.
3. `endsAt = titularCancelEndsAt(snapshotOf(row), now)`, em `billing-standing.ts`. É o lugar único da RN-17 e também é usado pela RN-28 (4.11):
   ```ts
   /** RN-17: fim do acesso do cancelamento pedido pelo titular. Em dia, até o fim de D; em atraso ou bloqueado, na hora. */
   export function titularCancelEndsAt(plan: PlanSnapshot, now: Date): Date {
     const standing = planStanding({ ...plan, endsAt: null, cancelRequestedAt: null }, now).standing;
     return standing === 'PAID' ? cancelEndsAt(plan.currentDueDate!) : now;
   }
   ```
4. Rode as atualizações:
   - `UPDATE company_plans SET cancel_requested_at = now, cancel_requested_by = userId, ends_at = endsAt, debit_mode = 'MANUAL', active_authorization_id = NULL, version = version + 1`;
   - com autorização ativa, `enqueueEffect(tx, planId, { authorizationId }, 'CANCEL_AUTHORIZATION')`;
   - para as cobranças abertas do período atual (`CREATING`, `UNKNOWN`, `AWAITING_PAYMENT`), use `CANCELED` mais `DELETE_PAYMENT` quando há `asaas_payment_id`, e `FAILED` quando não há (mesmo padrão de `applyPlanClock`);
   - grave o evento `CANCEL_REQUESTED` com ator `USER`.
5. `applyPlanClock(tx, planId, now)` de novo. Quando `endsAt = now`, essa chamada efetiva o cancelamento.
6. Depois do commit, devolva `planViewFor(db, planId, userId, now)`.

`undoCancel(...)`, em uma transação:
1. Lock, titular e versão, como no `cancel`.
2. Sem `cancel_requested_at`, ou com `now >= ends_at`, ou com `state !== 'ACTIVE'`: `CannotUndoException`.
3. `UPDATE ... SET ends_at = NULL, cancel_requested_at = NULL, cancel_requested_by = NULL, debit_mode = 'MANUAL', version = version + 1`.
4. Evento `CANCEL_UNDONE`.

O próximo QR Jornada 3 reativa o débito automático (RN-18). Não há chamada ao Asaas.

- [ ] **Passo 4:** rode o teste. Expected: PASS, com `Tests  7 passed (7)`.
- [ ] **Passo 5:** exclua o teste e os resultados gerados.

### Tarefa 4.11: Webhook, inbox e efeitos (Spec 8, 9 "webhook", 13, 14 itens 4 e 5, 15, RN-15, RN-16, RN-27, RN-28) `[TEMPORÁRIO, mais casos permanentes na 4.12]`

**Files:**
- Modify: `backend/src/billing/billing.config.ts`, com `readWebhookToken`;
- Modify: `backend/src/billing/asaas.client.ts`, com `getInstruction`;
- Create: `backend/src/billing/billing-webhook.controller.ts`, `billing-webhook.service.ts` e `billing-effects.service.ts`;
- Test: `backend/tests/billing-webhook.test.ts` e `backend/tests/billing-effects.test.ts`.

**Decisão: a inbox recebe mesmo com `BILLING_ENABLED=false`.** O token é validado à parte do resto da configuração. Se o endpoint respondesse 503 durante a implantação (Spec 16: o webhook é configurado com o billing desligado), o Asaas pausaria a fila depois de 15 falhas. Com a inbox aberta, os eventos ficam `PENDING` até os workers ligarem. Sem `ASAAS_WEBHOOK_TOKEN` definido, a rota responde 503.

- [ ] **Passo 1: deltas de configuração e cliente**

```ts
// billing.config.ts
/** O webhook aceita eventos com o billing desligado (eles esperam na inbox); só exige o token. */
export function readWebhookToken(env: NodeJS.ProcessEnv = process.env): string | null {
  const token = env.ASAAS_WEBHOOK_TOKEN;
  if (!token) return null;
  if (token.length < 32) throw new Error('Configuração de cobrança inválida. Confira: ASAAS_WEBHOOK_TOKEN.');
  return token;
}
```

```ts
// asaas.client.ts, junto das instruções
  getInstruction(id: string) { return this.call<{ id: string; status: string; purpose: string; paymentId: string; dueDate: string; retryAttempt?: number; refusalReason?: string | null }>('GET', `/pix/automatic/paymentInstructions/${encodeURIComponent(id)}`, undefined, true); }
```

Os nomes `paymentId` e `refusalReason` dependem da Etapa 0 (itens 5 e 6).

- [ ] **Passo 2: controller**

```ts
import { BadRequestException, Body, Controller, HttpCode, Inject, Logger, Post, Req, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { BillingWebhookService } from './billing-webhook.service.js';
import { readWebhookToken } from './billing.config.js';

const eventSchema = z.object({ id: z.string().min(1).max(80), event: z.string().min(1).max(80) }).passthrough();
const digest = (value: string) => createHash('sha256').update(value).digest();

/** Spec 9: público, sem cookies e sem guard. Token em tempo constante; corpo só vai para a inbox (o GET do recurso é a verdade). */
@ApiExcludeController() @Controller('billing/asaas')
export class BillingWebhookController {
  private readonly logger = new Logger(BillingWebhookController.name);
  constructor(@Inject(BillingWebhookService) private readonly webhooks: BillingWebhookService) {}

  @Post('webhook') @HttpCode(200)
  async receive(@Req() request: FastifyRequest, @Body() body: unknown) {
    const token = readWebhookToken();
    if (!token) throw new ServiceUnavailableException();
    const header = request.headers['asaas-access-token'];
    if (typeof header !== 'string' || !timingSafeEqual(digest(header), digest(token))) {
      this.logger.warn({ event: 'billing_webhook_auth_failed' });
      throw new UnauthorizedException();
    }
    const parsed = eventSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Evento sem id ou event');
    await this.webhooks.receive(parsed.data);
    return { received: true };
  }
}
```

O SHA-256 dos dois lados deixa os buffers com o mesmo tamanho, condição do `timingSafeEqual`.

- [ ] **Passo 3: `BillingWebhookService.receive`**

Classifique o evento:

| Prefixo do evento | `resource_type` | `resource_id` |
|---|---|---|
| `PAYMENT_` | `PAYMENT` | `body.payment.id` |
| `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_` | `AUTHORIZATION` | id da autorização no corpo (campo confirmado na Etapa 0, item 7) |
| `PIX_AUTOMATIC_RECURRING_PAYMENT_INSTRUCTION_` | `INSTRUCTION` | id da instrução no corpo |
| qualquer outro | `OTHER` | nulo |

Grave com `INSERT INTO billing_webhook_events (provider_event_id, event_type, resource_type, resource_id, payload) ... ON CONFLICT (provider_event_id) DO NOTHING`. Nos logs, registre só `providerEventId` e `eventType`, sem payload.

- [ ] **Passo 4: `BillingWebhookService.process(eventId, now)`**

O worker da Etapa 5 chama este método depois de reservar o evento.

1. Leia o evento. Se não estiver `PENDING`, saia.
2. **GET do recurso, fora de transação:** `getPayment`, `getAuthorization` ou `getInstruction`.
3. **`PAYMENT`.** A correlação segue a ordem da Spec 8:
   1. `billing_charges.asaas_payment_id`;
   2. `externalReference`, que é o id da cobrança;
   3. autorização: o campo da Etapa 0 leva a `billing_pix_authorizations.asaas_authorization_id`, que leva a `charge_id`;
   4. `company_plans.asaas_customer_id = payment.customer`, mais a cobrança FIRST ou MANUAL aberta mais recente.

   Sem correlação: `raiseBillingAlert('billing_unmatched_payment', { eventId, asaasId })` e `IGNORED`.

   Com correlação, uma transação por status:

   | Status | Ação |
   |---|---|
   | `CONFIRMED`, `RECEIVED` | grava `asaas_payment_id` na cobrança, se vazio (conflito no índice significa que outra cobrança já tem esse pagamento: use a outra), e roda `applyPayment(tx, planId, chargeId, { id, value, paymentDate, status }, now, deps)` |
   | `DELETED` (evento `PAYMENT_DELETED`, ou pagamento com `deleted: true`, já normalizado pelo cliente) | cobrança em `FORGIVING` vai a `FORGIVEN`. Em `CANCELED` ou `FORGIVEN`, nada. Fora disso, alerta (Spec 8) |
   | `REFUNDED` | cobrança em `DUPLICATE_REFUNDING` vai a `REFUNDED`. Cobrança `PAID`: aplica a **RN-28**, descrita abaixo |
   | `REFUND_DENIED` | `DUPLICATE_REFUNDING` vai a `REFUND_FAILED`, com alerta `billing_refund_failed` |
   | `PARTIALLY_REFUNDED` | alerta `billing_refund_on_old_period`, com o motivo `partial` no evento do plano |
   | `CREATED`, `UPDATED`, `OVERDUE`, `RESTORED`, `REFUND_IN_PROGRESS` | se a cobrança está em `CREATING` ou `UNKNOWN` e o pagamento existe, adota: `AWAITING_PAYMENT` com `asaas_payment_id`. Senão, `IGNORED`. Atraso e bloqueio saem das datas |

   O `processPayment` usa o nome do evento para `PAYMENT_DELETED`, `PAYMENT_REFUND_DENIED` e `PAYMENT_PARTIALLY_REFUNDED`; para os demais, usa o status normalizado.

   **RN-28:**
   - Se `period_due_date` é o PAID mais recente do plano, a cobrança vai a `REFUNDED` e a quitação é desfeita: `paid_through_date = current_due_date = period_due_date` e `access_until = accessUntil(period_due_date)`. O `ends_at` é definido assim:
     - com `cancel_requested_at` preenchido: `titularCancelEndsAt(snapshot com as datas desfeitas, now)` (RN-17; lugar único em `billing-standing.ts`);
     - sem pedido, com cobrança `FORGIVING` ou `FORGIVEN` do vencimento imediatamente anterior: `autoCancelAt(period_due_date)` (RN-13);
     - sem pedido nos outros casos: `NULL`.
     Grave o evento `PAYMENT_REFUNDED` e rode `applyPlanClock(tx, planId, now)`, que efetiva o cancelamento quando `ends_at <= now`.
   - Se a cobrança é mais antiga, ela vai a `REFUNDED` e sai o alerta `billing_refund_on_old_period`.

4. **`AUTHORIZATION`.** Localize por `asaas_authorization_id` ou, se ele estiver vazio, por `contract_id`; com o `contract_id`, grave o `asaas_authorization_id`. Depois:
   - `applyPlanClock` para obter o lock;
   - **`ACTIVE`:**
     - se o plano está `EXEMPT`, `CANCELED` ou `EXPIRED`, ou tem `cancel_requested_at`: efeito `CANCEL_AUTHORIZATION`;
     - senão: outra autorização `ACTIVE` do plano vai a `CANCELLED` localmente, com efeito `CANCEL_AUTHORIZATION` para ela. Esta fica `ACTIVE` com `activated_at`, e o plano recebe `debit_mode = 'AUTOMATIC'` e `active_authorization_id`. Isso funciona com o plano ainda `PENDING` (`ACTIVATED` antes de `PAYMENT_RECEIVED`), porque `applyPayment` preserva `debit_mode` com `coalesce`;
   - **`REFUSED`, `CANCELLED`, `EXPIRED`:** grave `status`, `ended_at` e `cancellation_reason`. Se era a ativa do plano, o plano recebe `debit_mode = 'MANUAL'` e `active_authorization_id = NULL`, e o evento `AUTOMATIC_DEBIT_ENDED` guarda o motivo (RN-16). Nunca altere a cobrança aqui: uma autorização recusada depois do PAYMENT_RECEIVED deixa a mensalidade paga.
5. **`INSTRUCTION`.** Localize a cobrança AUTOMATIC por `asaas_payment_id = instruction.paymentId` e grave `asaas_instruction_id`.
   - **`REFUSED` com `today >= period_due_date`** (recusa no débito ou no reintento): a cobrança recebe `last_error = 'INSTRUCTION_REFUSED'`, o que libera o "Pagar agora" a partir de D+1 (RN-14). A próxima data é a primeira de `retryDates(D)` maior que `today` com `retry_count < 3`. Se ela existir, enfileire o efeito `REQUEST_RETRY` com `{ instructionId, dueDate }` e grave `next_retry_date` (RN-15).
   - **`REFUSED` com `today < period_due_date`** (recusa no agendamento): a cobrança AUTOMATIC vai a `CANCELED`, com efeito `DELETE_PAYMENT`. Insira uma cobrança `FALLBACK` `CREATING` no mesmo período. Depois do commit, `this.checkouts.issueCharge(fallbackId)` (o construtor do `BillingWebhookService` recebe também `@Inject(BillingCheckoutService) private readonly checkouts: BillingCheckoutService`; sem ciclo, porque o checkout não depende dele) emite a cobrança na trilha de reserva, sem autorização (Spec 8).
   - Demais status: `IGNORED`.
6. **`OTHER`**: `IGNORED`.
7. **Resultado:** `PROCESSED` ou `IGNORED`, com `processed_at`. Em caso de erro:
   - `attempts + 1`;
   - `next_attempt_at = now + min(2^attempts, 60)` minutos;
   - `last_error` com a classe e a mensagem, sem dados do corpo;
   - na 10ª tentativa, `FAILED` e alerta `billing_inbox_stuck`.

- [ ] **Passo 5: `BillingEffectsService.run(effectId, now)`**

Fora de transação, **com consulta antes de repetir**:

| Tipo | Consulta | Ação | Depois |
|---|---|---|---|
| `DELETE_PAYMENT` | 1º o estado local: cobrança fora de `FORGIVING` e `CANCELED` vira efeito `DONE` com `last_error 'obsolete'`, sem chamar o Asaas. Depois `getPayment`: `AsaasRejected` 404 ou `DELETED` significa já feito. `RECEIVED`, `CONFIRMED` ou `RECEIVED_IN_CASH`: numa transação curta, `applyPayment(tx, planId, chargeId, paymentFactsOf(p), now, { ...deps, actor: 'SYSTEM' })` e o efeito vai a `DONE` com `last_error 'paid_before_delete'`. Erro desfaz a transação e segue o backoff do efeito | `deletePayment` | `UPDATE ... SET status = 'FORGIVEN' WHERE id = $1 AND status = 'FORGIVING'` |
| `CANCEL_AUTHORIZATION` | autorização de `billing_effects.authorization_id` (não do payload); `getAuthorization`: `CANCELLED`, `EXPIRED` ou `REFUSED` significa já feito | `cancelAuthorization` | autorização `CANCELLED` com `ended_at` |
| `REFUND_PAYMENT` | `getPayment`: `REFUNDED`, `REFUND_REQUESTED` ou `REFUND_IN_PROGRESS` significa já feito | `refundPayment` | a cobrança continua `DUPLICATE_REFUNDING` até o webhook |
| `REQUEST_RETRY` | `findInstructions(paymentId)` com `purpose RETRY_AFTER_DUE_DATE` e o mesmo `dueDate` significa já feito | `requestRetry(instructionId, dueDate)` | `retry_count + 1` |
| `CREATE_INSTRUCTION` | `findPayments(externalReference = chargeId)` com resultado significa adotar | `createPayment({ customer, dueDate: D, externalReference, pixAutomaticAuthorizationId })` | `AWAITING_PAYMENT` com `asaas_payment_id` |

Todo efeito que a 4.11 e a 5.1 enfileiram usa a mesma forma: `{ chargeId }` para cobrança e `{ authorizationId }` (id local da autorização) para `CANCEL_AUTHORIZATION`.

Se o Asaas recusar o `CREATE_INSTRUCTION`, a cobrança vai a `FAILED` e entra uma `FALLBACK`, como no Passo 4, item 5.

**Erros:**
- `AsaasUncertain`: `attempts + 1`, com `available_at` em backoff exponencial limitado a 24 h acumuladas desde `created_at`. Depois disso, `FAILED` e alerta `billing_effect_failed`.
- `AsaasRejected` (4xx que não é 404 de "já feito"): `FAILED` e alerta na hora. Exceções do `REQUEST_RETRY`:
  - `PAYMENT_ALREADY_DONE` e `PAYMENT_ALREADY_SCHEDULED`: o efeito vai a `DONE`, sem alerta;
  - `OUT_OF_TIME_FRAME_FOR_RETRY`: `DONE`, e na mesma transação enfileira o próximo `retryDates(D)` maior que `today`, se houver e `retry_count < 3`;
  - `EXCEEDED_MAXIMUM_RETRY_ATTEMPTS`: `DONE`, sem novo pedido.
  Os dois últimos gravam o evento `RETRY_SKIPPED` com o código.
- `REFUND_PAYMENT` recusado com "Saldo insuficiente." segue a regra geral (`FAILED` e alerta): o Pedro repõe o saldo e estorna pelo painel.

**Sucesso:** `DONE` com `completed_at`.

- [ ] **Passo 6: testes que falham**

`billing-webhook.test.ts`, com `createHttpApp`, `FakeAsaas` e `BillingModule` da 4.12:
1. Token inválido ou ausente: 401, sem gravar nada. Sem `id`: 400.
2. O mesmo evento 5 vezes deixa 1 linha na inbox, e o `process` aplica uma vez.
3. Dois eventos distintos (`CONFIRMED` e `RECEIVED`) para o mesmo pagamento quitam uma vez (`ALREADY_APPLIED`).
4. Dois pagamentos no mesmo período: 1 `PAID` e 1 `DUPLICATE_REFUNDING`, com efeito `REFUND_PAYMENT`.
5. Fora de ordem (`ACTIVATED` antes de `PAYMENT_RECEIVED` no FIRST): o plano termina `ACTIVE` e `AUTOMATIC`.
6. Recusa da instrução em D: `REQUEST_RETRY` para D+1 e o "Pagar agora" liberado só a partir de D+1. Recusa antes de D: FALLBACK criada e AUTOMATIC `CANCELED`.
7. RN-28: o estorno do PAID mais recente desfaz a quitação; o de um período antigo só gera alerta. Estorno do pagamento de D2 com D1 perdoada: `ends_at = autoCancelAt(D2)`, e o plano fica Atrasado até D2+6, quando vira Cancelado.
8. Pagamento sem correlação: alerta e `IGNORED`.
9. PAYMENT_RECEIVED do FIRST e depois autorização REFUSED: plano `ACTIVE`, `MANUAL`, cobrança `PAID`.
10. Recusa em D+5 com `retry_count = 3`: nenhum `REQUEST_RETRY`, `debit_mode` continua `AUTOMATIC` e `active_authorization_id` preenchido.
11. `REQUEST_RETRY` recusado com `OUT_OF_TIME_FRAME_FOR_RETRY`: efeito `DONE` e o próximo reintento enfileirado.
12. `PAYMENT_DELETED` de cobrança `AWAITING_PAYMENT` (exclusão no painel; no falso, `deleted: true` com status `PENDING`): `PROCESSED` com alerta `billing_unexpected_deletion`, e não `IGNORED`. Para cobrança `FORGIVING`: vai a `FORGIVEN`, sem alerta.
13. RN-28 com cancelamento pedido, bloqueado: D `'2027-03-10'` pago em `'2027-02-08'`, cancelamento em `at('2027-02-20')` (`ends_at = cancelEndsAt('2027-03-10')`), estorno em `at('2027-02-22')`. Resultado: plano `CANCELED` na mesma transação, `debit_mode 'MANUAL'` e `PlanView.standing 'CANCELED'`.
14. RN-28 com cancelamento pedido, em dia: pagamento do período `'2027-03-10'` em `'2027-03-08'`, cancelamento e estorno em `at('2027-03-09')`. Resultado: `ends_at = cancelEndsAt('2027-03-10')`, `standing 'CANCEL_SCHEDULED'`, e `undoCancel` ainda permitido.

`billing-effects.test.ts`:
1. Efeito já feito no Asaas vira `DONE` sem chamar a ação; o contador do falso fica em 0.
2. `AsaasUncertain` reagenda.
3. Depois de 24 h, `FAILED` com alerta.
4. `DELETE_PAYMENT` leva `FORGIVING` a `FORGIVEN`.
5. `DELETE_PAYMENT` de cobrança já `PAID` localmente: `DONE` com `last_error 'obsolete'`, contador de `deletePayment` em 0 e sem alerta.
6. `DELETE_PAYMENT` de cobrança `FORGIVING` paga no falso (`RECEIVED`, `paymentDate` antes do perdão), sem webhook: o pagamento é aplicado (a cobrança `PAID` no período dela e o plano avançado), o efeito fica `DONE` `paid_before_delete`, sem `deletePayment` e com evento `PAYMENT_APPLIED` de ator `SYSTEM`.
7. `DELETE_PAYMENT` de cobrança `CANCELED` paga no falso, com o período já PAID: `DUPLICATE_REFUNDING` com `REFUND_PAYMENT`, e o efeito `DONE`.
8. `DELETE_PAYMENT` repetido depois de um `AsaasUncertain`: a 2ª execução vê `DELETED` (normalizado), não chama `deletePayment` de novo, e a cobrança `FORGIVING` vai a `FORGIVEN`.

Run: `npx vitest run tests/billing-webhook.test.ts tests/billing-effects.test.ts`

Expected: FAIL antes da implementação. Depois, PASS: `Tests  14 passed` e `Tests  8 passed`.

- [ ] **Passo 7:** exclua os dois testes e os resultados gerados. Os casos 2 a 4 do webhook voltam como permanentes na 4.12 (Spec 17, concorrência e webhook).

**Desvios aceitos na revisão da 4B (registro):**
- `billing.tokens.ts`: os tokens de injeção do módulo ficam num arquivo próprio, para evitar import circular.
- `awaitIssued`: checkout e "Pagar agora" esperam a emissão por no máximo 3 s. Passado esse tempo, devolvem `PROCESSING`, e o cliente faz polling.
- `dueDate` da cobrança de reserva = `max(período, hoje)`, porque o Asaas recusa vencimento passado.
- "Pagar agora" reaproveita a cobrança `AWAITING_PAYMENT` sem QR, buscando o QR por `pixQrCode` em vez de criar outra.
- `undoCancel` verifica `CANNOT_UNDO` antes de `VERSION_CONFLICT`: depois de `ends_at` não há o que tentar de novo.
- `CONFIRMED` sem `paymentDate` vira `IGNORED`; o `RECEIVED` seguinte aplica (T3).
- Alerta `billing_unexpected_deletion` na exclusão feita fora do sistema (Spec 8 e 15).
- `handleRetryRefusal` fecha o efeito atual antes de enfileirar o próximo `REQUEST_RETRY`; senão, o índice de um pendente por tipo e cobrança descartaria o próximo.

### Tarefa 4.12: Controllers, módulo, rate limit, registro e concorrência permanente (Spec 9, 13, 14, 17; Q1)

**Files:**
- Create:
  - `backend/src/billing/billing.schemas.ts`;
  - `backend/src/billing/billing.controller.ts`;
  - `backend/src/billing/billing.module.ts`;
  - `backend/src/billing/README.md`.
- Modify:
  - `backend/src/common/rate-limits.ts` (`RATE_LIMITS`);
  - `backend/src/billing/billing-checkout.service.ts`, com `getCharge` e o erro de billing desligado;
  - `backend/src/billing/billing-errors.ts`;
  - `backend/src/app.module.ts` (`featureModules`);
  - `backend/tests/billing-enforcement-routes.test.ts` (`NON_COMPANY_WRITES`).
- Test, todos `[PERMANENTE]` (Q1):
  - `backend/tests/billing-concurrency.test.ts`, que ganha os casos de checkout, "Pagar agora" e webhook;
  - `backend/tests/helpers/fake-asaas.ts`, que já existe.

**Decisão de injeção para testes.** O `createHttpApp` (crm-test-env.ts:175) não aceita override de provider. Por isso o `BillingModule` ganha `withClient(client, config)`, um `DynamicModule` que troca `BILLING_CONFIG` e `ASAAS_CLIENT`. Os testes o envolvem num `@Module` local e passam esse módulo ao `createHttpApp`. O código de produção usa o módulo estático.

- [ ] **Passo 1: regras de rate limit** (Spec 13, 10 por hora por usuário). Acrescente em `RATE_LIMITS`:

```ts
  /** Spec Planos e Cobrança 13: checkout e "Pagar agora", por usuário. Sujeito: userId. */
  billingCheckoutUser: rule('billing:checkout:user', 10, 3600),
  billingPayUser: rule('billing:pay:user', 10, 3600),
```

- [ ] **Passo 2: erro de billing desligado e `getCharge`**

Em `billing-errors.ts`:

```ts
/** Spec 16: com BILLING_ENABLED=false, só a oferta e o webhook respondem. */
export class BillingDisabledException extends ServiceUnavailableException {
  constructor() { super({ statusCode: 503, code: 'BILLING_DISABLED', message: 'Contratação indisponível no momento. Tente novamente mais tarde.' }); }
}
```

O código e o texto não estão na Spec; vão junto com as perguntas.

Em `BillingCheckoutService`, todo método público começa com `if (!this.config || !this.asaas) throw new BillingDisabledException();`. Acrescente:

```ts
  /** GET /billing/charges/:id (Spec 9): só o titular do plano. Cobrança aguardando sem QR (pixQrCode falhou) tenta de novo, sem bloquear a resposta. */
  async getCharge(userId: string, chargeId: string, now: Date) {
    if (!this.config || !this.asaas) throw new BillingDisabledException();
    const [row] = await this.database.db.execute<{ id: string; status: string; qr_payload: string | null; asaas_payment_id: string | null }>(sql`
      SELECT bc.id, bc.status, bc.qr_payload, bc.asaas_payment_id FROM billing_charges bc
      JOIN company_plans cp ON cp.id = bc.plan_id JOIN accounts a ON a.id = cp.account_id
      WHERE bc.id = ${chargeId} AND a.owner_user_id = ${userId}`);
    if (!row) throw new NotFoundException('Cobrança não encontrada');
    if (row.status === 'AWAITING_PAYMENT' && !row.qr_payload && row.asaas_payment_id) {
      try {
        const qr = await this.asaas.pixQrCode(row.asaas_payment_id);
        await this.database.db.execute(sql`UPDATE billing_charges SET qr_payload = ${qr.payload}, qr_expires_at = ${new Date(qr.expirationDate).toISOString()},
          version = version + 1, updated_at = now() WHERE id = ${chargeId} AND qr_payload IS NULL`);
      } catch {
        this.logger.warn({ event: 'billing_qr_retry_failed', chargeId });
      }
    }
    return chargeViewFor(this.database.db, chargeId, now);
  }
```

**Atenção ao `expirationDate`.** A Spec 8 descreve o `pixQrCode` da cobrança comum como "válido por 12 meses". A Etapa 0 mostrou `expirationDate` como "AAAA-MM-DD HH:mm:ss", hora local de SP sem fuso. Converta para `startOfDaySP(data) + (hh·3600 + mm·60 + ss) s`. Só data, sem hora: `startOfDaySP(addDays(data, 1))`. Outro formato: `qr_expires_at` nulo e alerta. Faça isso no mesmo lugar em que a 4.8 grava o QR da reserva, e com um único helper, `qrExpiryOf(expirationDate)`, em `billing-checkout.service.ts`.

`PlansService` (4.10) recebe a mesma guarda de billing desligado.

- [ ] **Passo 3: `billing.schemas.ts`**

```ts
import { z } from 'zod';

/** O formato do CNPJ é conferido no serviço (isValidCnpj), para responder INVALID_TAX_ID em vez de 400 genérico. */
export const checkoutSchema = z.union([
  z.strictObject({ taxId: z.string().trim().min(1).max(20), tradeName: z.string().trim().min(1).max(200) }),
  z.strictObject({ companyId: z.uuid() }),
]);
export const versionSchema = z.strictObject({ expectedVersion: z.number().int().min(1) });
```

- [ ] **Passo 4: `billing.controller.ts`**

```ts
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AccessGuard, type RequestContext } from '../auth/access.guard.js';
import { parseInput } from '../common/validate.js';
import { emailKeySchema } from '../emails/emails.schemas.js';
import { BillingCheckoutService } from './billing-checkout.service.js';
import { BillingPlansService } from './billing-plans.service.js';
import { checkoutSchema, versionSchema } from './billing.schemas.js';
import { PLAN_PRICE_CENTS } from './billing.config.js';

/** Spec 9: oferta pública. Os itens inclusos são texto do frontend. */
@ApiTags('Cobrança') @Controller('billing')
export class BillingOfferController {
  @Get('offer') offer() { return { priceCents: PLAN_PRICE_CENTS, priceLabel: 'R$ 249', interval: 'MONTHLY' as const }; }
}

/** Spec 9: rotas do titular. Sem CompanyGuard: o usuário travado precisa delas (RN-02); a titularidade é conferida por recurso nos serviços (Spec 13). */
@ApiTags('Cobrança') @ApiBearerAuth() @UseGuards(AccessGuard) @Controller('billing')
export class BillingController {
  constructor(@Inject(BillingCheckoutService) private readonly checkouts: BillingCheckoutService, @Inject(BillingPlansService) private readonly plans: BillingPlansService) {}

  @Post('checkout') @HttpCode(201) @ApiHeader({ name: 'Idempotency-Key', required: true })
  checkout(@Req() r: RequestContext, @Body() body: unknown) {
    return this.checkouts.checkout(r.userId!, parseInput(checkoutSchema, body), parseInput(emailKeySchema, r.headers['idempotency-key']), new Date());
  }
  @Get('charges/:id') charge(@Req() r: RequestContext, @Param('id') id: string) { return this.checkouts.getCharge(r.userId!, parseInput(z.uuid(), id), new Date()); }
  @Get('plans') list(@Req() r: RequestContext) { return this.plans.list(r.userId!, new Date()); }

  @Post('plans/:id/pay') @HttpCode(200) @ApiHeader({ name: 'Idempotency-Key', required: true })
  pay(@Req() r: RequestContext, @Param('id') id: string) {
    return this.checkouts.pay(r.userId!, parseInput(z.uuid(), id), parseInput(emailKeySchema, r.headers['idempotency-key']), new Date());
  }
  @Post('plans/:id/cancel') @HttpCode(200)
  cancel(@Req() r: RequestContext, @Param('id') id: string, @Body() body: unknown) {
    return this.plans.cancel(r.userId!, parseInput(z.uuid(), id), parseInput(versionSchema, body).expectedVersion, new Date());
  }
  @Post('plans/:id/undo-cancel') @HttpCode(200)
  undo(@Req() r: RequestContext, @Param('id') id: string, @Body() body: unknown) {
    return this.plans.undoCancel(r.userId!, parseInput(z.uuid(), id), parseInput(versionSchema, body).expectedVersion, new Date());
  }
}
```

Ajuste as assinaturas da 4.8 e da 4.9 para receber `now` como último argumento, como aqui. A CSRF fica coberta pelo `AccessGuard`, que exige `Origin` em escrita com cookie (`access.guard.ts:24-27`, Spec 13).

- [ ] **Passo 5: `billing.module.ts`**

```ts
import { Module, type DynamicModule } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { ThrottleModule } from '../common/throttle.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { AsaasClient } from './asaas.client.js';
import { BillingCheckoutService } from './billing-checkout.service.js';
import { BillingEffectsService } from './billing-effects.service.js';
import { BillingPlansService } from './billing-plans.service.js';
import { BillingReconcilerService } from './billing-reconciler.service.js';
import { BillingSchedulerService } from './billing-scheduler.service.js';
import { BillingWebhookController } from './billing-webhook.controller.js';
import { BillingWebhookService } from './billing-webhook.service.js';
import { BillingController, BillingOfferController } from './billing.controller.js';
import { readBillingConfig, type BillingConfig } from './billing.config.js';

export const BILLING_CONFIG = Symbol('BILLING_CONFIG');
export const ASAAS_CLIENT = Symbol('ASAAS_CLIENT');

/** Spec Planos e Cobrança 9 e 16. Com BILLING_ENABLED=false, config e cliente são null; só a oferta e o webhook (inbox) respondem. */
@Module({
  imports: [AccountsModule, EmailsModule, ThrottleModule],
  controllers: [BillingOfferController, BillingController, BillingWebhookController],
  providers: [
    { provide: BILLING_CONFIG, useFactory: () => readBillingConfig() },
    { provide: ASAAS_CLIENT, useFactory: (config: BillingConfig | null) => (config ? new AsaasClient(config) : null), inject: [BILLING_CONFIG] },
    BillingCheckoutService, BillingPlansService, BillingWebhookService, BillingEffectsService, BillingSchedulerService, BillingReconcilerService,
  ],
  exports: [BillingCheckoutService, BillingPlansService, BillingWebhookService, BillingEffectsService, BillingSchedulerService, BillingReconcilerService, BILLING_CONFIG, ASAAS_CLIENT],
})
export class BillingModule {
  /** Só para testes: cliente falso e configuração fixa no lugar do ambiente. */
  static withClient(client: AsaasClient, config: BillingConfig): DynamicModule {
    return { module: BillingModule, providers: [{ provide: BILLING_CONFIG, useValue: config }, { provide: ASAAS_CLIENT, useValue: client }] };
  }
}
```

Os services usam `@Inject(BILLING_CONFIG)` e `@Inject(ASAAS_CLIENT)`.

**Confira lendo os módulos:**
- `AccountsModule` exporta `AccountsService` e `EmailsModule` exporta `EmailsService`;
- o caminho e o nome real do `ThrottleModule` (`common/throttle.module.ts`).

**Confira por teste:** o provider do `DynamicModule` deve sobrescrever o estático de mesmo token. O caso 1 do Passo 8 falha se o cliente real for usado, porque o `fetch` do sandbox não está disponível no teste. Se o Nest não sobrescrever, transforme o módulo estático em `BillingModule.forRoot()`, que lê o ambiente, e use `forRoot()` em `featureModules`. Registre o ajuste.

- [ ] **Passo 6: registro**

Em `app.module.ts`, acrescente `BillingModule` ao fim de `featureModules`. O `CompaniesModule` não importa o `BillingModule`: `companyBillingBlocks` é uma função de módulo.

- [ ] **Passo 7: varredura de rotas (Tarefa 3.11)**

Em `NON_COMPANY_WRITES`, acrescente:

| Rota | Motivo |
|---|---|
| `BillingController.checkout` | titular sem empresa ou travado precisa contratar (RN-02); titularidade por recurso (Spec 13) |
| `BillingController.pay` | idem; o plano é conferido pelo titular da contratação |
| `BillingController.cancel` | idem |
| `BillingController.undo` | idem |
| `BillingWebhookController.receive` | público com token, sem dados de empresa na requisição (Spec 9) |

Acrescente também ao teste "travado" da 3.11:

```ts
    const offer = await app.inject({ method: 'GET', url: '/billing/offer' });
    expect(offer.statusCode).toBe(200);
    const plans = await app.inject({ method: 'GET', url: '/billing/plans', headers: locked });
    expect([200, 503]).toContain(plans.statusCode); // 503 BILLING_DISABLED sem configuração no ambiente do teste
    expect(plans.json().code).not.toBe('BILLING_REQUIRED');
```

- [ ] **Passo 8: casos permanentes em `billing-concurrency.test.ts`** (Spec 17, Q1)

No arquivo da Tarefa 3.11, acrescente um segundo `describe`, com app próprio:

```ts
import { Module } from '@nestjs/common';
import { BillingModule } from '../src/billing/billing.module.js';
import { FakeAsaas } from './helpers/fake-asaas.js';

const billingConfig = { apiKey: '$aact_hmlg_teste', webhookToken: 't'.repeat(32), baseUrl: 'https://api-sandbox.asaas.com/v3' as const,
  alertEmail: 'alertas@example.test', pixAutomaticEnabled: true };

describe('cobrança sob concorrência (Spec 14 e 17)', () => {
  let billingApp: NestFastifyApplication;
  let fake: FakeAsaas;
  beforeAll(async () => {
    fake = new FakeAsaas();
    process.env.ASAAS_WEBHOOK_TOKEN = billingConfig.webhookToken;
    @Module({ imports: [BillingModule.withClient(fake, billingConfig)] }) class BillingUnderTest {}
    billingApp = await createHttpApp(env.db, BillingUnderTest);
  });
  afterAll(async () => { await billingApp?.close(); delete process.env.ASAAS_WEBHOOK_TOKEN; });

  const auth = async (userId: string) => ({ authorization: `Bearer ${(await issueTokensAtCurrentVersion(billingApp, userId)).accessToken}` });
  const newUser = async () => (await env.db.execute<{ id: string }>(sql`INSERT INTO users (name, email, email_verified_at) VALUES ('Titular', ${`${randomUUID()}@example.test`}, now()) RETURNING id`))[0].id;

  it('10 checkouts simultâneos com o mesmo CNPJ (titulares diferentes) criam 1 plano', async () => {
    const users = await Promise.all(Array.from({ length: 10 }, newUser));
    const responses = await Promise.all(users.map(async userId => billingApp.inject({ method: 'POST', url: '/billing/checkout',
      headers: { ...(await auth(userId)), 'idempotency-key': randomUUID() }, payload: { taxId: '11444777000161', tradeName: 'Disputada' } })));
    expect(responses.filter(r => r.statusCode === 201)).toHaveLength(1);
    expect(responses.filter(r => r.statusCode === 409).every(r => r.json().code === 'TAX_ID_IN_USE')).toBe(true);
    const [{ n }] = await env.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM company_plans WHERE tax_id = '11444777000161' AND state = 'PENDING'`);
    expect(n).toBe(1);
  });

  it('mesmo titular e mesmo CNPJ com chaves diferentes: o mesmo plano e o mesmo QR', async () => {
    const userId = await newUser(); const headers = await auth(userId);
    const responses = await Promise.all(Array.from({ length: 5 }, () => billingApp.inject({ method: 'POST', url: '/billing/checkout',
      headers: { ...headers, 'idempotency-key': randomUUID() }, payload: { taxId: makeCnpj(2), tradeName: 'Minha' } })));
    expect(new Set(responses.map(r => r.json().planId)).size).toBe(1);
    expect(new Set(responses.map(r => r.json().qr?.payload)).size).toBe(1);
  });

  it('"Pagar agora" duplo, chaves iguais e diferentes: uma cobrança aberta e o mesmo QR', async () => {
    const userId = await newUser(); const headers = await auth(userId);
    const first = await billingApp.inject({ method: 'POST', url: '/billing/checkout', headers: { ...headers, 'idempotency-key': randomUUID() }, payload: { taxId: makeCnpj(1), tradeName: 'Paga' } });
    const planId = first.json().planId as string;
    const pay = (key: string) => billingApp.inject({ method: 'POST', url: `/billing/plans/${planId}/pay`, headers: { ...headers, 'idempotency-key': key } });
    const same = randomUUID();
    const responses = await Promise.all([pay(same), pay(same), pay(randomUUID()), pay(randomUUID())]);
    expect(responses.every(r => r.statusCode === 200)).toBe(true);
    expect(new Set(responses.map(r => r.json().id)).size).toBe(1);
    const [{ n }] = await env.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM billing_charges WHERE plan_id = ${planId} AND status IN ('CREATING','UNKNOWN','AWAITING_PAYMENT')`);
    expect(n).toBe(1);
  });

  it('webhook: o mesmo evento 5 vezes entra uma vez; dois pagamentos no período geram 1 PAID e 1 estorno', async () => {
    const userId = await newUser(); const headers = await auth(userId);
    const taxId = makeCnpj(3);
    const checkout = await billingApp.inject({ method: 'POST', url: '/billing/checkout', headers: { ...headers, 'idempotency-key': randomUUID() }, payload: { taxId, tradeName: 'Webhook' } });
    expect(checkout.statusCode).toBe(201);
    const { id: chargeId, planId } = checkout.json() as { id: string; planId: string };
    const paymentId = fake.immediatePaymentId(chargeId.replace(/-/g, ''));
    const today = todayInSaoPaulo(new Date());
    const send = (payload: object) => billingApp.inject({ method: 'POST', url: '/billing/asaas/webhook', headers: { 'asaas-access-token': billingConfig.webhookToken }, payload });
    const webhooks = billingApp.get(BillingWebhookService);
    const inboxIds = async (providerEventId: string) => (await env.db.execute<{ id: string }>(sql`SELECT id FROM billing_webhook_events WHERE provider_event_id = ${providerEventId}`)).map(row => row.id);

    const received = fake.pay(paymentId, today);
    const deliveries = await Promise.all(Array.from({ length: 5 }, () => send(received)));
    expect(deliveries.map(r => r.statusCode)).toEqual([200, 200, 200, 200, 200]);
    const [eventId, ...others] = await inboxIds(received.id);
    expect(others).toEqual([]);
    await Promise.all([webhooks.process(eventId, new Date()), webhooks.process(eventId, new Date())]);

    const [plan] = await env.db.execute<{ state: string; company_id: string | null }>(sql`SELECT state, company_id FROM company_plans WHERE id = ${planId}`);
    expect(plan.state).toBe('ACTIVE');
    expect(plan.company_id).not.toBeNull();
    const [{ n: companiesWithTaxId }] = await env.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM companies WHERE tax_id = ${taxId}`);
    expect(companiesWithTaxId).toBe(1);

    const duplicate = fake.extraPayment(paymentId, today);
    expect((await send(duplicate)).statusCode).toBe(200);
    const [duplicateEventId] = await inboxIds(duplicate.id);
    await webhooks.process(duplicateEventId, new Date());

    const statuses = (await env.db.execute<{ status: string }>(sql`SELECT status FROM billing_charges WHERE plan_id = ${planId} ORDER BY status`)).map(row => row.status);
    expect(statuses).toEqual(['DUPLICATE_REFUNDING', 'PAID']);
    const effects = (await env.db.execute<{ type: string }>(sql`SELECT type FROM billing_effects WHERE plan_id = ${planId} AND state = 'PENDING'`)).map(row => row.type);
    expect(effects).toContain('REFUND_PAYMENT');
  });
});
```

**Fora de exceção:** `env`, `sql`, `randomUUID`, `createHttpApp` e `issueTokensAtCurrentVersion` já estão importados no arquivo da 3.11. Acrescente os imports de `BillingWebhookService` (`../src/billing/billing-webhook.service.js`), `todayInSaoPaulo` (`../src/billing/billing-calendar.js`), `makeCnpj` (`./helpers/billing-seed.js`) e o `randomUUID` de `node:crypto`, se faltar.

**O que o último caso exige da implementação:** `process` idempotente com duas chamadas em paralelo para o mesmo evento; o checkout grava o `asaas_payment_id` do pagamento imediato (4.8, fase 2), por isso o primeiro pagamento correlaciona pelo id; o segundo pagamento tem `externalReference` nulo e correlaciona pela autorização (3º passo da ordem da 4.11).

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-concurrency.test.ts`

**Casos permanentes de independência de ordem (E13, R1 e R4)**, no mesmo `describe` (o temporário da 4.6 é excluído depois da aprovação da 4A, e só estes cobrem a regra de forma permanente):
- `it('mês perdoado e mês atual aplicados em qualquer ordem terminam iguais (R1)')`: cenário do teste 16 da 4.6 (X do período `'2027-01-10'` pago em `'2027-02-09'` e perdoado em `at('2027-02-10','00:01')`; Y do período `'2027-02-10'` pago em `'2027-02-12'`). Rode Y depois X e X depois Y, cada ordem num cenário limpo. Nas duas: `paid_through = current_due = '2027-03-10'`, X `PAID` em `'2027-01-10'`, Y `PAID` em `'2027-02-10'`, `ends_at NULL` e nenhum `REFUND_PAYMENT`.
- `it('pagamentos de meses diferentes aplicados em paralelo terminam sempre iguais (R4)')`: o mesmo cenário, 10 rodadas, cada uma com um cenário limpo e `Promise.all` de duas transações `applyPayment` (X e Y). Em todas: `paid_through_date '2027-03-10'`, X em `'2027-01-10'` e nenhum erro de unicidade.
- `it('mês antigo pago antes e processado depois do cancelamento automático não é estornado (M3)')`:
  - Cenário: X do período `'2027-01-10'` pago em `'2027-02-09'`; Y do período `'2027-02-10'` pago em `'2027-02-12'` e aplicado na hora; Z do período `'2027-03-10'` pago em `'2027-04-09'`; perdão em `at('2027-04-10','00:01')` e cancelamento em `at('2027-04-16','00:01')`. X e Z são aplicados em `at('2027-04-20')`.
  - Ordens X depois Z e Z depois X, cada uma num cenário limpo. Nas duas: plano `ACTIVE`, `paid_through = current_due = '2027-04-10'`, X `PAID` em `'2027-01-10'`, Z `PAID` em `'2027-03-10'`, um `CANCEL_REVERSED` e nenhum `REFUND_PAYMENT`.
  - Variante só com X: X `PAID` em `'2027-01-10'`; o plano continua `CANCELED`, com `paid_through '2027-03-10'`, `current_due '2027-04-10'` e `version` inalterados, sem `CANCEL_REVERSED` e sem `REFUND_PAYMENT`.

Expected: PASS em todos os casos (os 2 da vaga, os 4 da cobrança e os 3 de ordem).

- [ ] **Passo 9: `backend/src/billing/README.md`**

O README é curto e cobre:
- o mapa dos arquivos, com uma frase cada;
- onde está cada regra: datas em `billing-calendar`, situação em `billing-standing`, acesso em `accounts/account-policy`, quitação em `billing-payment` e relógio em `billing-clock`;
- as variáveis de ambiente;
- `BILLING_ENABLED=false`: oferta e inbox respondem, o resto responde 503;
- **acesso ao banco:** `DatabaseService` sem contexto de tenant, como os workers atuais. As tabelas de billing estão pendentes no catálogo de RLS (Spec 11.6), e a Spec de RLS que protegê-las decide o acesso dos workers;
- as funções SQL de Liberado, como o Pedro as usa;
- a reserva `BILLING_PIX_AUTOMATIC_ENABLED=false`;
- a regra de logs: sem chave, token, CNPJ completo ou payload Pix.

### Verificação da Etapa 4

- [ ] **Passo 1:** `npm run backend:typecheck`. Expected: sem erros.
- [ ] **Passo 2:** `npm run backend:test`. Expected: todos passando, inclusive os permanentes `billing-access-equivalence`, `billing-enforcement`, `billing-enforcement-routes` e `billing-concurrency`.
- [ ] **Passo 3: segredos e dados sensíveis fora do código e dos logs**

  Run: `grep -rnE "aact_|webhookToken\)|logger\.(log|warn|error)\(\{[^}]*(taxId|qr_payload|qrPayload|payload)" backend/src/billing`

  Expected: nenhuma linha, salvo o prefixo `$aact_hmlg_` em teste. Toda chamada de log do módulo usa só ids e códigos.
- [ ] **Passo 4:** confirme que não sobrou nenhum arquivo de teste temporário da Etapa 4 (config, client, clock, payment, views, checkout, pay, plans, webhook, effects) nem `coverage` ou `test-results`. Tudo fica no working tree, sem commit.

**Revisão da Etapa 4 (Revisor):**
- nenhuma chamada ao Asaas dentro de `transaction(...)`: procure `this.asaas.` dentro de callbacks de transação;
- `CREATING` gravado antes de toda criação;
- `AsaasUncertain` sempre leva a `UNKNOWN`, nunca a uma recriação;
- ordem plano → cobrança em todas as transições;
- `applyPayment` é o único que escreve `PAID`;
- token comparado em tempo constante;
- rate limit nas duas rotas;
- a titularidade conferida em `getCharge`, `pay`, `cancel` e `undo`;
- `withClient` usado só em testes;
- os nomes de campo do Asaas existem só em `asaas.client.ts` e batem com o adendo da Etapa 0;
- o README registra a decisão F2.

## Etapa 5: Jobs e reconciliação (Spec 10, 15, RN-08, RN-12, RN-13, RN-15, RN-20)

**Escopo:** backend (processo do worker).

**Pontos de revisão:**
- `tick` reentrante, no padrão de `jobs/invitation-expiry-worker.service.ts`;
- `SKIP LOCKED` com arrendamento (`next_attempt_at` / `available_at`);
- relógio injetável nos serviços;
- nenhum worker roda com `BILLING_ENABLED=false`;
- o acesso nunca depende do job (Spec 10, última frase);
- alertas sem dados sensíveis.

### Tarefa 5.1: Serviço de agenda e reconciliação (Spec 10, 15) `[TEMPORÁRIO]`

**Files:**
- Create: `backend/src/billing/billing-scheduler.service.ts`
- Create: `backend/src/billing/billing-reconciler.service.ts`
- Modify: `backend/src/billing/billing.module.ts` (aplicar a E6 se a 4.12 já foi implementada: os dois serviços em `providers` e `exports`)
- Test: `backend/tests/billing-scheduler.test.ts` e `backend/tests/billing-reconciler.test.ts`

- [ ] **Passo 1: testes que falham** (banco real, `FakeAsaas`, `now` injetado)

Agenda, `runOnce(now)`:
1. **Débito automático em D-7.** Plano `ACTIVE`, `AUTOMATIC`, com autorização `ACTIVE` e D `'2027-01-10'`, com `now = at('2027-01-03')`. Espera-se uma cobrança `AUTOMATIC` `CREATING` do período e um efeito `CREATE_INSTRUCTION`. Repetir não duplica nada.
2. **Menos de 4 dias.** Com `now = at('2027-01-08')` e sem cobrança `AUTOMATIC`, é criada uma `FALLBACK`, e `issueCharge` é chamado (`fake.calls.createPayment = 1`).
3. **Perdão** em `now = at('2027-02-10')`, via `applyPlanClock`, como no teste da 4.5.
4. **Cancelamento efetivo** com `ends_at` no passado: o plano vai a `CANCELED`.
5. **Expiração de pendente (RN-08).** Um `PENDING` criado há 8 dias vai a `EXPIRED` com `expired_at`. As cobranças abertas dele vão a `EXPIRED`, e entra `CANCEL_AUTHORIZATION` se houver autorização `CREATED` ou `ACTIVE`. O CNPJ fica livre: um novo PENDING com o mesmo CNPJ é aceito.
6. **Liberado com autorização ativa (RN-20).** Entra `CANCEL_AUTHORIZATION`, e o plano fica com `active_authorization_id NULL` e `debit_mode 'MANUAL'`.
7. **Reserva recusada (P1).**
   - Plano AUTOMATIC com D `'2027-01-10'`; `failNext('createPayment', new AsaasRejected(400, ['invalid']))`; `runOnce(at('2027-01-08'))`.
   - Resultado: FALLBACK `FAILED` e alerta `billing_fallback_failed`.
   - `runOnce(at('2027-01-08','02:00'))` não cria outra.
   - `PlanView` em `at('2027-01-08')`: `noticeKind 'UPCOMING_MANUAL'`, `pay = true`. Em `at('2027-01-12')`: `standing 'OVERDUE'`, `pay = true`.
   - `pay` cria uma cobrança `FALLBACK` com QR, sem `createAuthorization` (contador inalterado).
   - Controle da N2: o mesmo plano com uma AUTOMATIC `AWAITING_PAYMENT` viva dá `pay = false` em `at('2027-01-08')`.

Reconciliador, `runOnce(now)`:
1. **Cobrança em `UNKNOWN` há 3 min.**
   - Com o pagamento existente no falso (`findPayments` pela referência): a cobrança é adotada como `AWAITING_PAYMENT`, com QR, e nada é recriado (`fake.calls.createPayment` inalterado). Este é o caso de "resultado incerto" da Spec 17.
   - Sem pagamento e com 11 min: a cobrança vai a `FAILED`.
2. **Autorização `UNKNOWN`:** `listAuthorizations(customerId)` encontra o `contractId` e a autorização é adotada.
3. **Cobrança `AWAITING_PAYMENT` com o QR vencido há 5 min**, não paga no falso: vai a `EXPIRED`. Se estiver paga no falso, `applyPayment` é aplicado (webhook perdido). Uma cobrança `EXPIRED` há 2 h e paga no falso também é aplicada; uma `EXPIRED` há 25 h não é consultada.
4. **Efeito `FAILED`, ou cobrança em `DUPLICATE_REFUNDING` há mais de 24 h:** um alerta por recurso (deduplicado pela chave).
5. **Inbox:** `PENDING` há 16 min gera o alerta `billing_inbox_stuck`; um evento `PROCESSED` com 181 dias é apagado.
6. **`webhooks()` do falso devolvendo uma fila interrompida** (campo confirmado na Etapa 0, item 7): alerta `billing_webhook_queue_paused`.
7. **AUTOMATIC que falhou de vez (P2).**
   - AUTOMATIC `UNKNOWN` sem recurso no falso, com 11 min e sem `CREATE_INSTRUCTION` pendente: vai a `FAILED` (`not_found_at_asaas`), entra uma FALLBACK, que é emitida (`fake.calls.createPayment + 1`), e o período passa a `manual_period`.
   - Com `CREATE_INSTRUCTION` `PENDING`: a cobrança não muda.

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-scheduler.test.ts tests/billing-reconciler.test.ts`

Expected: FAIL, porque os módulos ainda não existem.

- [ ] **Passo 2: implementar `BillingSchedulerService.runOnce(now)`**

As consultas são em lotes de 100 por `id`, e cada plano roda na sua própria transação:
1. **Relógio:** para cada `company_plans` `ACTIVE`, rode `applyPlanClock(tx, id, now)`. Isso cobre o perdão (RN-12) e o cancelamento efetivo (RN-13 e RN-17).
2. **Instrução (RN-15).** Para os planos `ACTIVE` com `debit_mode = 'AUTOMATIC'`, `active_authorization_id` preenchido, `instructionCreationDate(current_due_date) <= today` e nenhuma cobrança `AUTOMATIC` ou `FALLBACK` do período, em qualquer status (as `FAILED` e `CANCELED` também contam: a agenda não recria, o período fica em reserva e o titular paga pelo "Pagar agora"):
   - se `daysBetween(today, current_due_date) >= 4`, insira `AUTOMATIC` `CREATING` e o efeito `CREATE_INSTRUCTION`;
   - senão, insira a `FALLBACK` com `insertFallback(tx, planId, current_due_date)` e, depois do commit, chame `this.checkouts.issueCharge(id)` (o construtor recebe `@Inject(BillingCheckoutService) private readonly checkouts: BillingCheckoutService`).
3. **Expiração:** `PENDING` com `created_at < now - 7 dias` vai a `EXPIRED` com `expired_at`, as cobranças abertas sem `asaas_payment_id` vão a `EXPIRED`; as com `asaas_payment_id` vão a `CANCELED` com efeito `DELETE_PAYMENT` cada uma; entra `CANCEL_AUTHORIZATION` para as autorizações `CREATED` ou `ACTIVE`. Evento `EXPIRED`. Um pagamento que chegue mesmo assim segue a Spec 6, item 5.
4. **Liberado com autorização ativa:** `CANCEL_AUTHORIZATION`, depois `active_authorization_id = NULL` e `debit_mode = 'MANUAL'`.

- [ ] **Passo 3: implementar `BillingReconcilerService.runOnce(now)`**

Siga a Spec 15, itens 1 a 7, nesta ordem e com os prazos de lá. No item 1, a `AUTOMATIC` com efeito `CREATE_INSTRUCTION` `PENDING` fica de fora. Quando uma `AUTOMATIC` vai a `FAILED`, a mesma transação chama `insertFallback`, e o `issueCharge` roda depois do commit. O construtor recebe `@Inject(BillingCheckoutService) private readonly checkouts: BillingCheckoutService` (sem ciclo). A aplicação de pagamento encontrado usa `paymentFactsOf` e `applyPayment` com `actor 'SYSTEM'`, numa transação curta. As consultas ao Asaas ficam fora de transação, e cada adoção roda numa transação curta que repete o `WHERE status IN (...)`. A retenção é `DELETE FROM billing_webhook_events WHERE state IN ('PROCESSED','IGNORED') AND processed_at < now - 180 dias`.

As chaves de deduplicação dos alertas são estas, para não mandar e-mail a cada 10 minutos:

| Alerta | Chave |
|---|---|
| `billing_effect_failed` | `effect:<id>` |
| `billing_refund_failed` | `refund:<chargeId>` |
| `billing_inbox_stuck` | `inbox:<eventId>` |
| `billing_webhook_queue_paused` | `queue:<AAAA-MM-DD>` |
| `billing_fallback_failed` | `fallback:<chargeId>` |

- [ ] **Passo 4:** rode os dois testes. Expected: PASS, com `Tests  7 passed` e `Tests  7 passed`.
- [ ] **Passo 5:** exclua os testes e os resultados gerados.

### Tarefa 5.2: Workers (Spec 10)

**Files:**
- Create em `backend/src/jobs/`:
  - `billing-webhook-worker.service.ts` (2 s);
  - `billing-effects-worker.service.ts` (5 s);
  - `billing-scheduler-worker.service.ts` (1 h);
  - `billing-reconciler-worker.service.ts` (10 min).
- Modify: `backend/src/jobs/worker.module.ts:29-30`, para importar `BillingModule` e registrar os 4 workers.

- [ ] **Passo 1: modelo dos quatro workers** (exemplo do webhook; os outros mudam o intervalo e o corpo de `work`)

```ts
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.module.js';
import { BILLING_CONFIG } from '../billing/billing.module.js';
import type { BillingConfig } from '../billing/billing.config.js';
import { BillingWebhookService } from '../billing/billing-webhook.service.js';

/** Spec Planos 10: processa a inbox a cada 2 s. Arrendamento por next_attempt_at; o process é idempotente. Desligado com BILLING_ENABLED=false. */
@Injectable()
export class BillingWebhookWorkerService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | null = null;
  private stopping = false;
  private readonly logger = new Logger(BillingWebhookWorkerService.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService, @Inject(BillingWebhookService) private readonly webhooks: BillingWebhookService,
    @Inject(BILLING_CONFIG) private readonly config: BillingConfig | null) {}
  onApplicationBootstrap() { if (!this.config) return; this.tick(); this.timer = setInterval(() => this.tick(), 2_000); }
  private tick() {
    if (this.running || this.stopping) return;
    this.running = this.work().catch(() => { this.logger.error({ event: 'billing_webhook_worker_failed' }); }).finally(() => { this.running = null; });
  }
  private async work() {
    const claimed = await this.database.db.execute<{ id: string }>(sql`UPDATE billing_webhook_events SET next_attempt_at = now() + interval '2 minutes'
      WHERE id IN (SELECT id FROM billing_webhook_events WHERE state = 'PENDING' AND next_attempt_at <= now() ORDER BY received_at FOR UPDATE SKIP LOCKED LIMIT 20)
      RETURNING id`);
    for (const { id } of claimed) await this.webhooks.process(id, new Date());
  }
  async onModuleDestroy() { this.stopping = true; if (this.timer) clearInterval(this.timer); await this.running; }
}
```

**Os outros três workers:**
- **Efeitos:** a mesma reserva com `billing_effects` (`state = 'PENDING' AND available_at <= now()`, arrendamento de 2 min em `available_at`) e `effects.run(id, new Date())`.
- **Agenda:** `scheduler.runOnce(new Date())` a cada 1 h. É idempotente.
- **Reconciliação:** `reconciler.runOnce(new Date())` a cada 10 min.

**Nota sobre o arrendamento:** o `process` (4.11) grava o `next_attempt_at` definitivo quando há erro. O arrendamento de 2 min só protege contra duas réplicas pegando o mesmo evento.

- [ ] **Passo 2: typecheck e suíte**

Run: `npm run backend:typecheck && npm run backend:test`

Expected: sem erros e todos os testes passando.

**Revisão da Etapa 5 (Revisor):**
- os 4 workers não fazem nada com o billing desligado;
- `SKIP LOCKED` em toda reserva de lote;
- a agenda e a reconciliação são idempotentes (rodar duas vezes não duplica efeitos, graças aos índices `billing_effects_pending_uq` e `billing_effects_pending_authorization_uq` e aos `WHERE` de estado);
- nenhum worker decide acesso;
- os prazos da Spec 15 estão exatos.

---

## Etapa 6: Nero e workers em só leitura (Spec 11.5, 17 "Enforcement" Nero/Workers, RN-25, RN-26, Q3)

**Escopo:** backend.

Os predicados dos workers já foram trocados na Tarefa 3.5. Esta etapa trata do comportamento do Nero e dos testes permanentes de Nero e workers (Q1).

**Pontos de revisão:**
- o catálogo de ferramentas do Nero vem filtrado pelo acesso da empresa;
- ação confirmada depois do bloqueio é recusada;
- usuário travado não chega ao modelo com ferramentas;
- os automatismos pausam;
- a NFS-e já pedida termina.

### Tarefa 6.1: Registro de ferramentas e ações do Nero (Spec 11.5, RN-25)

**Files:**
- Modify: `backend/src/assistant/tools/types.ts` (`ReadTool`);
- Modify: `backend/src/assistant/tools/registry.ts:24-25`;
- Modify: os arquivos de ferramentas que entregam arquivo: `document-tools.ts`, as ferramentas de `nfse-tools.ts` que enviam PDF/XML e as de `report-tools.ts` que geram arquivo. O Implementador confirma cada uma lendo o `run`;
- Modify: `backend/src/assistant/actions/action.service.ts:305-325`;
- Modify: `backend/src/assistant/execution-context.ts:38-45` e o ponto que monta o aviso do turno.
- Modify: `backend/src/assistant/fiscal/nfse-followup.service.ts` (Passo 5);
- Modify: `backend/src/whatsapp/waha-delivery.service.ts` e `backend/src/whatsapp/whatsapp-send.service.ts` (Passo 5);
- Modify: `backend/src/crm/form-submission.service.ts`, `frontend/src/api/client.ts` e `frontend/src/features/crm/forms/PublicFormPage.tsx` (Passo 6).

- [ ] **Passo 1: `ReadTool` ganha o campo**

```ts
  /** Entrega arquivo (PDF, XML, CSV): fora do catálogo em empresa só leitura (Spec Planos 11.5). */
  delivers?: 'file';
```

Marque `delivers: 'file'` em cada ferramenta que anexa ou envia arquivo.

- [ ] **Passo 2: filtro no registro**

```ts
  readTools(ctx: ExecutionContext) {
    return [...this.reads.values()].filter((tool) => toolAllowed(ctx.actor, tool.permission) && !(ctx.actor.access === 'READ_ONLY' && tool.delivers === 'file'));
  }
  /** Spec Planos 11.5: empresa só leitura não recebe nenhuma operação de escrita. */
  writeOperations(ctx: ExecutionContext) {
    if (ctx.actor.access === 'READ_ONLY') return [];
    return [...this.writes.values()].filter((operation) => toolAllowed(ctx.actor, operation.permission));
  }
```

- [ ] **Passo 3: revalidação na confirmação**

Em `confirmInTransaction`, depois da checagem de expiração e antes de `runOperations`:

```ts
        // Spec Planos 11.5: a empresa pode ter bloqueado entre a pergunta e a resposta.
        await requireMembershipPolicy(tx, ctx.userId, ctx.companyId, { kind: 'member' }, 'nero:confirm', 'write');
```

No `catch` externo do método, mapeie `CompanyReadOnlyException` para o resultado existente de recusa, sem executar. Use o mesmo caminho de `isPermissionDenial`; se não houver status próprio, acrescente `{ status: 'COMPANY_READ_ONLY', message }`. A resposta ao usuário é a mensagem da RN-25: "O pagamento da empresa X não foi reconhecido. Ela está em modo somente leitura."

- [ ] **Passo 4: aviso e usuário travado**

1. Quando `ctx.actor.access === 'READ_ONLY'`, o texto de contexto do turno, montado onde o orquestrador monta a data e a empresa, recebe a frase da RN-25. Assim o modelo avisa sem tentar agir.
2. Quando `loadExecutionContext` devolve `null`, quem chama confere `hasOperationalCompany(db, userId)`. Se for `false`, o usuário está travado, e a resposta é fixa, sem chamar o modelo:
   - para o titular: "O pagamento da sua conta não foi reconhecido. Regularize em gestaonf.com.br/pagamento.";
   - para o colaborador: "O pagamento da conta não foi reconhecido. Fale com o responsável pela conta.".

   O texto do titular não está na Spec; vai para o Pedro. O ponto de chamada é o orquestrador do WhatsApp (`whatsapp-link.service.ts:43` resolve as empresas do turno): encontre-o com `grep -rn "loadExecutionContext(" backend/src`.
3. O assistente do site (`support/`) segue a mesma regra (Spec 11.5):
   - `support/tools/tool-types.ts`: `ToolSpec` ganha o campo obrigatório `mode: 'read' | 'write' | 'download'`. Valores: `help`, `navigate` e `find-sale` são `read`; `report-pdf` é `download`; `customer-draft` e `service-draft` são `write`.
   - `support/tools/tool-registry.ts`: `definitions` e `run` excluem, com `ctx.actor.access === 'READ_ONLY'`, as ferramentas com `mode !== 'read'`. O `run` responde com `NOT_ALLOWED_GUIDANCE`.
   - `support/support.controller.ts`: `@ReadOnlySafe()` em `send` (`conversation/messages`) e `reset` (`conversation/reset`), com o comentário `// Spec Planos 11.5: conversa em só leitura; ferramentas filtradas por mode`. `actions/:id/confirm` continua sem a marca (`write`), com a revalidação do Passo 3 no serviço de ações (`support_actions`).
   - Teste em `billing-enforcement-nero-workers.test.ts`: em B só leitura, `POST /support/conversation/messages` responde 200 e as definições enviadas ao modelo falso não contêm `report-pdf`, `customer-draft` nem `service-draft`.
   - Descomente as duas entradas do `SupportController` em `READ_ONLY_SAFE` (3.11).

- [ ] **Passo 5: arquivos em só leitura (RN-23, RN-25)**

1. `nfse-followup.service.ts`, no `run`, logo depois de `const notice = ...`:
   ```ts
   // Spec Planos RN-25: em só leitura o aviso sai, sem arquivo e sem o convite para pedir PDF/XML.
   const readOnly = ctx.actor.access === 'READ_ONLY';
   ```
   - O bloco do PDF só roda com `!readOnly`.
   - O texto passa a ser:
     ```ts
     const base = notice ? (readOnly ? notice.text : noticeText(notice, Boolean(uploaded))) : decision === 'WAITING' ? waitingNotice(full) : expiredNotice(full);
     const text = readOnly ? `${base}\n\n${readOnlyNeroMessage(ctx.companyName)}` : base;
     ```
   - O fechamento (`DONE`, `EXPIRED` ou espera) não muda.
2. Envio de arquivo: conferência por tentativa.
   - Em `waha-delivery.service.ts`, no ramo `DOCUMENT`, antes de `this.staging.open`; e em `whatsapp-send.service.ts`, com `messageType === 'DOCUMENT'`, antes de `dispatch`:
     ```ts
     // Spec Planos RN-23: arquivo enfileirado antes do bloqueio não sai de empresa só leitura.
     if (!(await this.documentAllowed(message.companyId))) { await ops.cancel('COMPANY_READ_ONLY'); return; }
     ```
   - Use o `cancel` local de cada serviço.
   - `documentAllowed(companyId)` executa `SELECT ${companyOperational(companyId)}` com o `companyOperational` de `accounts/account-policy.ts`, e registra o log `whatsapp_document_read_only` com `outboundMessageId`.
   - DOCUMENT sem `companyId` segue a regra existente do ramo.

- [ ] **Passo 6: formulário de empresa sem pagamento (RN-26)**

1. `form-submission.service.ts`:
   - `const formUnavailable = () => new ConflictException({ statusCode: 409, code: 'FORM_UNAVAILABLE', message: 'Formulário indisponível no momento.' });`
   - acrescente `'FORM_UNAVAILABLE'` a `rejectedCodes`;
   - em cada ponto que hoje junta `status !== 'ACTIVE' || !available` (linhas 61, 69, 142 e 146), separe nesta ordem: `status !== 'ACTIVE'` continua `INACTIVE` / `formInactive()`; `!available` vira `{ status: 'UNAVAILABLE' as const, title, company }` no GET e `formUnavailable()` no POST.
2. `client.ts`: `PublicFormDefinition` ganha `| { status: 'UNAVAILABLE'; title: string; company: FormPreviewContext['company'] }`.
3. `PublicFormPage.tsx`:
   - `const unavailableMessage = 'Formulário indisponível no momento.';`
   - `validRefresh` aceita `form?.status === 'UNAVAILABLE'`;
   - a condição da linha 148 aceita também `error.code === 'FORM_UNAVAILABLE'`;
   - o render de `INACTIVE` passa a cobrir os dois estados, com `<p>{form.status === 'UNAVAILABLE' ? unavailableMessage : inactiveMessage}</p>`, na mesma marcação: `<section>` estática, sem novo componente e sem novo estado.
4. Ajuste os testes existentes em `form-submission.test.ts` que esperam `FORM_INACTIVE` para a empresa sem acesso: passam a esperar `FORM_UNAVAILABLE`.

### Tarefa 6.2: Testes permanentes de Nero e workers (Spec 17, Q1) `[PERMANENTE]`

**Files:**
- Test: `backend/tests/billing-enforcement-nero-workers.test.ts`

- [ ] **Passo 1: escrever**

O cenário reaproveita o da 3.11: empresa A operacional e empresa B só leitura (`setActivePlan` com `accessUntil` passado), com o mesmo titular.

1. **Registro.** Com o `ToolRegistry` real do `AssistantModule` (como os testes de Nero existentes o montam) e um `ExecutionContext` de B:
   - `writeOperations(ctx)` devolve `[]`;
   - `readTools(ctx)` não contém nenhuma ferramenta com `delivers === 'file'`;
   - com o contexto de A, as duas listas não ficam vazias.
2. **Confirmação depois do bloqueio.** Crie uma ação pendente em A pelo fluxo existente dos testes de ações do Nero, bloqueie A com `setActivePlan` (mantendo uma terceira empresa C operacional, para o titular não ficar travado) e confirme. O resultado é a recusa `COMPANY_READ_ONLY`, e nenhuma linha da operação é gravada.
3. **Travado:** o usuário cuja única empresa é B recebe a resposta fixa, e o cliente do modelo (falso, como nos testes de Nero) não é chamado.
4. **XML ao contador:** com `accounting_email` em B e notas no período, o ciclo do worker (`AccountantXmlDeliveryService`, pela mesma entrada dos testes existentes) não cria entrega para B e cria para A.
5. **Lembretes:** uma ocorrência de lembrete vencida em B não é enviada; a de A é.
6. **Formulário público:** o `GET` do formulário ativo de B devolve `status 'UNAVAILABLE'`, e o `POST` responde 409 `FORM_UNAVAILABLE` com "Formulário indisponível no momento.".
7. **E-mails na fila (Q3):** uma `email_messages` `QUEUED` de B, processada pelo `EmailDispatchService`, termina `CANCELED` (ou `UNKNOWN` se `mayHaveSent`) com `last_error_code = 'COMPANY_READ_ONLY'`.
8. **NFS-e já pedida (RN-26):** com o solicitante **travado** (única empresa B), uma DPS de B em `RESERVED` ou `READY` é enviada pelo worker e chega ao estado final, sem a mensagem de permissão e sem ser descartada pela D14; um evento de cancelamento `PENDING` de B também chega ao final; e uma emissão em transmissão é reconciliada pelo worker de NFS-e (`nfse-worker.service.ts`, pela entrada usada nos testes de NFS-e existentes) e chega ao estado final.
9. **Followup da NFS-e em só leitura.** Followup `PENDING` de emissão em B; bloqueie B com `setActivePlan`, mantendo C operacional; autorize a DPS e rode o followup. Espera-se:
   - followup `DONE` e nenhuma `whatsapp_outbound_messages` `DOCUMENT` para ele;
   - o texto termina com "O pagamento da empresa B não foi reconhecido. Ela está em modo somente leitura." e não contém "Se quiser o PDF ou o XML";
   - controle: o mesmo fluxo em A anexa o PDF.
10. **Arquivo na fila antes do bloqueio.** Enfileire um DOCUMENT de B pelo kit WAHA existente, bloqueie B e rode a entrega. Espera-se `CANCELED` com o motivo `COMPANY_READ_ONLY` e nenhuma chamada ao WAHA falso. Um TEXT de B na mesma fila é enviado.
11. **Formulário desativado continua com o texto antigo.** Um formulário `INACTIVE` de A (operacional): o `GET` devolve `status 'INACTIVE'`, e o `POST` responde 409 `FORM_INACTIVE` com "Este formulário não está mais recebendo respostas.".

Cada caso reaproveita os fixtures e kits dos testes existentes do respectivo módulo:
- `tests/helpers/nero-multicompany-kit.ts`;
- `tests/nfse-fixtures.ts`;
- os testes de formulários e de e-mail.

Não crie infraestrutura paralela.

- [ ] **Passo 2: rodar**

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/billing-enforcement-nero-workers.test.ts`

Expected: PASS nos 11 casos numerados (mais o caso do assistente do site da 6.1, Passo 4).

- [ ] **Passo 3: verificação da etapa**

Run: `npm run backend:typecheck && npm run backend:test`

Expected: sem erros e todos os testes passando. Tudo fica no working tree.

**Revisão da Etapa 6 (Revisor):**
- toda ferramenta que envia arquivo está marcada com `delivers`;
- a confirmação revalida dentro da mesma transação da escrita;
- o travado não chama o modelo;
- os 11 casos cobrem a RN-23, a RN-25, a RN-26 e a Q3;
- os testes reaproveitam os kits existentes.

## Etapa 7: Frontend de planos e cobrança

**Errata E4 (backend):** O `POST /billing/plans/:id/cancel` e o `undo-cancel` exigem `expectedVersion`, mas o `PlanView` da Tarefa 4.7 não expõe `version`. Além disso, a chave de dispensa da Spec 12.4 usa `planId`, que o `billingBlock` não devolve. Sem essa correção, o frontend não consegue cancelar nem dispensar avisos. A correção entra na Tarefa 7.1, Passo 1.

### Tarefa 7.1: Contratos no cliente e correções de base

**Arquivos:** modificar `backend/src/billing/billing-views.ts`, `frontend/src/api/client.ts` e `frontend/src/main.tsx:41-42`. Criar `frontend/src/features/billing/billing-dismissals.ts`.

- [ ] **Passo 1 (E4):** aplique a E4, já incorporada na 4.7 (`version` no `PlanRow`, no `planSelect` e no `PlanView`; `planId` no `billingBlock`). Se a 4.7 já foi implementada, aplique agora os mesmos quatro trechos. Rode `npm run test -w backend -- billing-enforcement`. Expected: PASS, com `version` e `planId` presentes.

- [ ] **Passo 2: tipos em `client.ts`** (logo após `Company`, linha 14):

```ts
export type NoticeKind = 'UPCOMING_AUTO' | 'UPCOMING_MANUAL' | 'DUE_TODAY_MANUAL' | 'OVERDUE' | 'OVERDUE_LAST_DAY' | 'BLOCKED' | 'CANCELED_READONLY';
export type PlanStanding = 'PENDING' | 'PAID' | 'OVERDUE' | 'BLOCKED' | 'CANCEL_SCHEDULED' | 'CANCELED' | 'EXEMPT';
export type DebitMode = 'AUTOMATIC' | 'MANUAL';
export type CompanyAccess = 'OPERATIONAL' | 'READ_ONLY' | 'LOCKED';
export type CompanyBilling = { planId: string; standing: PlanStanding; standingLabel: string; noticeKind: NoticeKind | null;
  dueDate: string | null; daysUntilDue: number | null; endsAt: string | null; debitMode: DebitMode; payableByMe: boolean };
export type ChargeStatus = 'PROCESSING' | 'AWAITING_PAYMENT' | 'PAID' | 'EXPIRED' | 'FAILED' | 'REFUNDING' | 'REFUNDED';
export type ChargeView = { id: string; planId: string; kind: string; status: ChargeStatus; periodDueDate: string | null; amountCents: number;
  qr: { payload: string; expiresAt: string; countdown: boolean } | null; companyId: string | null };
export type PlanView = { id: string; version: number; companyId: string | null; companyName: string | null; taxId: string | null; standing: PlanStanding;
  standingLabel: string; debitMode: DebitMode; debitModeLabel: string; dueDate: string | null; accessUntilLabel: string | null;
  endsAt: string | null; cancelRequested: boolean; debitDisabledByBank: boolean; openCharge: ChargeView | null;
  noticeKind: NoticeKind | null; daysUntilDue: number | null; actions: { pay: boolean; cancel: boolean; undoCancel: boolean; reactivate: boolean } };
export type CheckoutInput = { taxId: string; tradeName: string } | { companyId: string };
```

  Em `Company`, acrescente `access: CompanyAccess; billing: CompanyBilling | null;`.
- [ ] **Passo 3: métodos em `api`** (perto de `companies`, linha 561):

```ts
  billingPlans: () => request<PlanView[]>('/billing/plans'),
  billingCharge: (id: string) => request<ChargeView>(`/billing/charges/${id}`),
  billingCheckout: (input: CheckoutInput, key: string) => request<ChargeView>('/billing/checkout',
    { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(input) }),
  billingPay: (planId: string, key: string) => request<ChargeView>(`/billing/plans/${planId}/pay`,
    { method: 'POST', headers: { 'Idempotency-Key': key }, body: '{}' }),
  billingCancel: (planId: string, expectedVersion: number) => request<PlanView>(`/billing/plans/${planId}/cancel`,
    { method: 'POST', body: JSON.stringify({ expectedVersion }) }),
  billingUndoCancel: (planId: string, expectedVersion: number) => request<PlanView>(`/billing/plans/${planId}/undo-cancel`,
    { method: 'POST', body: JSON.stringify({ expectedVersion }) }),
```

- [ ] **Passo 4: `billing-dismissals.ts`.** As dispensas de aviso valem por sessão, com memória de reserva quando o storage está bloqueado:

```ts
const PREFIX = 'billing.';
const memory = new Set<string>();
export function isDismissed(key: string): boolean {
  if (memory.has(key)) return true;
  try { return sessionStorage.getItem(key) === '1'; } catch { return false; }
}
export function dismiss(key: string): void {
  memory.add(key);
  try { sessionStorage.setItem(key, '1'); } catch { /* storage bloqueado: a memória mantém a dispensa nesta aba */ }
}
/** Spec 12.4: o logout encerra a sessão de avisos. */
export function clearBillingDismissals(): void {
  memory.clear();
  try { for (const key of Object.keys(sessionStorage)) if (key.startsWith(PREFIX)) sessionStorage.removeItem(key); } catch { /* sem storage */ }
}
```

- [ ] **Passo 5: logout.** Em `client.ts:539`, troque por `logout: () => request<void>('/auth/logout', { method: 'POST', body: '{}' }, { retryAuth: false }).finally(clearBillingDismissals)`, importando de `../features/billing/billing-dismissals`. O motivo é ter um ponto único: as mais de 10 páginas que chamam `api.logout` continuam iguais.
- [ ] **Passo 6: `refreshAccess`.** Em `main.tsx:42`, acrescente `BILLING_REQUIRED` e `COMPANY_READ_ONLY` aos códigos que disparam `refreshCompanyAccess`. Assim, quando a situação muda no servidor, a lista de empresas é recarregada e o SessionGate redireciona.
- [ ] **Passo 7:** rode `npm run frontend:typecheck`. Expected: erros apenas nos usos de `Company` em mocks e fixtures que montam o objeto literal. Corrija cada um com `access: 'OPERATIONAL', billing: null`.

### Tarefa 7.2: Funções puras (validação, avisos e gate)

**Arquivos:** criar `frontend/src/utils/tax-id.ts`, `frontend/src/features/billing/billing-notices.ts` e `frontend/src/features/billing/billing-gate.ts`. O teste temporário fica em `frontend/src/features/billing/billing-pure.test.ts`.

- [ ] **Passo 1: `utils/tax-id.ts`.** Copie literalmente `isValidCnpj` de `backend/src/customers/tax-id.ts:12-25` e acrescente `export const normalizeTaxId = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '');`. A duplicação é só de UX: o servidor continua sendo a verdade (`INVALID_TAX_ID`). O comentário do arquivo deve citar a origem.
- [ ] **Passo 2: `billing-notices.ts`.** Só `import type` (sem import de runtime, para rodar no `node --test`):

```ts
import type { Company, CompanyBilling, NoticeKind } from '../../api/client';

/** Spec 12.2: prioridade única entre empresas. */
export const NOTICE_PRIORITY: readonly NoticeKind[] = ['BLOCKED', 'OVERDUE_LAST_DAY', 'OVERDUE', 'DUE_TODAY_MANUAL', 'UPCOMING_MANUAL', 'UPCOMING_AUTO'];
const MODAL_KINDS: ReadonlySet<NoticeKind> = new Set(['BLOCKED', 'OVERDUE_LAST_DAY', 'DUE_TODAY_MANUAL']);
export const CONTACT_OWNER = 'Fale com o responsável pela conta.';

export type BillingNotice = { surface: 'banner' | 'modal'; kind: NoticeKind; title: string; detail: string | null;
  tone: 'info' | 'warning' | 'danger'; payPlanId: string | null; contactOwner: boolean; dismissKey: string };
type Candidate = Company & { billing: CompanyBilling & { noticeKind: NoticeKind } };

export const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const subject = (list: Candidate[]) => list.length > 1 ? `${list[0].tradeName} e mais ${list.length - 1}` : list[0].tradeName;

function texts(kind: NoticeKind, list: Candidate[]): Pick<BillingNotice, 'title' | 'detail' | 'tone'> {
  const { dueDate, daysUntilDue } = list[0].billing;
  const due = dueDate ? dayMonth(dueDate) : '';
  switch (kind) {
    case 'UPCOMING_AUTO': return { title: `Sua mensalidade de ${due} será debitada automaticamente.`, detail: null, tone: 'info' };
    case 'UPCOMING_MANUAL': { const d = daysUntilDue ?? 1; return { title: `Seu plano vence em ${d} ${d === 1 ? 'dia' : 'dias'}. Pague via Pix.`, detail: null, tone: 'info' }; }
    case 'DUE_TODAY_MANUAL': return { title: 'Sua mensalidade vence hoje', detail: `Empresa ${subject(list)}.`, tone: 'warning' };
    case 'OVERDUE': return { title: `A mensalidade da empresa ${subject(list)} venceu em ${due}. Regularize para evitar o bloqueio.`, detail: null, tone: 'warning' };
    case 'OVERDUE_LAST_DAY': return { title: `Atenção, o pagamento da empresa ${subject(list)} não foi reconhecido`, detail: 'A empresa será bloqueada amanhã.', tone: 'danger' };
    default: return { title: `Atenção, o pagamento da empresa ${subject(list)} não foi reconhecido`, detail: null, tone: 'danger' };
  }
}

/** RN-24: um banner e um modal por vez; CANCELED_READONLY só tem a faixa (ReadOnlyCompanyBar); LOCKED vai para /pagamento. */
export function pickBillingNotices(companies: readonly Company[]): { banner: BillingNotice | null; modal: BillingNotice | null } {
  const candidates = companies
    .filter((c): c is Candidate => c.access !== 'LOCKED' && !!c.billing?.noticeKind && c.billing.noticeKind !== 'CANCELED_READONLY')
    .sort((a, b) => (a.billing.dueDate ?? '').localeCompare(b.billing.dueDate ?? '') || a.tradeName.localeCompare(b.tradeName, 'pt-BR'));
  const build = (surface: BillingNotice['surface']): BillingNotice | null => {
    for (const kind of NOTICE_PRIORITY) {
      if (MODAL_KINDS.has(kind) !== (surface === 'modal')) continue;
      const list = candidates.filter(c => c.billing.noticeKind === kind);
      if (!list.length) continue;
      const first = list[0];
      return { surface, kind, ...texts(kind, list), payPlanId: first.billing.payableByMe ? first.billing.planId : null,
        contactOwner: !first.accountOwner, dismissKey: `billing.${surface}.${first.billing.planId}.${first.billing.dueDate ?? '-'}.${kind}` };
    }
    return null;
  };
  return { banner: build('banner'), modal: build('modal') };
}
```

- [ ] **Passo 3: `billing-gate.ts`** (Spec 12.1):

```ts
import type { Company, PlanView } from '../../api/client';
export type GateTarget = '/planos' | '/pagamento' | '/empresa' | null;
const SLOT_STANDINGS = new Set(['PAID', 'OVERDUE', 'EXEMPT', 'CANCEL_SCHEDULED']);
/** `plans` só é consultado quando não há empresa; `undefined` = ainda carregando. */
export function billingGate(page: string, companies: readonly Company[], plans: readonly PlanView[] | undefined): GateTarget | 'loading' {
  if (page === 'profile' || page === 'plans' || page === 'payment') return null;
  if (companies.length === 0) {
    if (!plans) return 'loading';
    if (plans.some(p => p.standing === 'PENDING')) return '/pagamento';
    if (plans.some(p => p.companyId === null && SLOT_STANDINGS.has(p.standing))) return page === 'company' ? null : '/empresa';
    return '/planos';
  }
  return companies.every(c => c.access === 'LOCKED') ? '/pagamento' : null;
}
```

- [ ] **Passo 4: teste temporário `billing-pure.test.ts`.** Use `node:test` e `node:assert/strict`, importando `./billing-notices.ts`, `./billing-gate.ts` e `../../utils/tax-id.ts`. Casos:
  1. Prioridade: BLOCKED vence OVERDUE e DUE_TODAY_MANUAL vence UPCOMING_MANUAL; o banner sai com OVERDUE e o modal com BLOCKED.
  2. Duas empresas em OVERDUE: o texto traz "empresa Alfa e mais 1" e a chave usa o plano da que vence primeiro.
  3. `daysUntilDue = 1` vira "vence em 1 dia."; `3` vira "3 dias".
  4. CANCELED_READONLY, LOCKED e `noticeKind null` (Liberado) não geram aviso.
  5. Colaborador: `contactOwner = true` e `payPlanId = null`.
  6. Chave no formato `billing.modal.<planId>.<dueDate>.<kind>`.
  7. Gate:
     - lista vazia com PENDING vai para `/pagamento`;
     - vaga sem empresa vai para `/empresa` e retorna `null` quando `page = company`;
     - sem plano vai para `/planos`;
     - todas LOCKED vão para `/pagamento`;
     - uma READ_ONLY e uma LOCKED retornam `null`;
     - `profile` retorna sempre `null`.
  8. `isValidCnpj('11222333000181')` é verdadeiro e `'11222333000180'` é falso.

  Rode `node --test frontend/src/features/billing/billing-pure.test.ts`. Expected: todos PASS. **Exclua o arquivo** (o import com `.ts` quebraria o typecheck) e rode `npm run frontend:typecheck`. Expected: PASS.

### Tarefa 7.3: PixChargePanel e fluxo de pagamento

**Arquivos:** criar `frontend/src/features/billing/PixChargePanel.tsx` e `frontend/src/features/billing/PayPlanFlow.tsx`.

- [ ] **Passo 1: `PixChargePanel`.** Props: `{ chargeId: string; purpose: 'create' | 'pay'; onRenew: () => void; renewing: boolean }`. O pai grava a `ChargeView` inicial com `queryClient.setQueryData(['billing','charge',id], view)` antes de montar.
  - **Polling:** query `['billing','charge',chargeId]` com `queryFn: () => api.billingCharge(chargeId)` e `refetchInterval: q => (q.state.data?.status === 'PROCESSING' || q.state.data?.status === 'AWAITING_PAYMENT') ? 3000 : false`. O padrão `refetchIntervalInBackground: false` para o polling com a aba oculta (Spec 12.3).
  - **QR:** num `useEffect([payload])`, chame `QRCode.toDataURL(payload, { width: 240, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#102a37', light: '#ffffff' } })` com flag `alive` na limpeza, como em `NiloPage.tsx:39`. Renderize `<img alt="QR Code Pix para pagamento de R$ 249" width={240} height={240}>`. As dimensões fixas evitam deslocamento de layout.
  - **Copia e cola:** `<label htmlFor>Pix copia e cola</label>` com `<input readOnly value={payload}>` e o botão "Copiar código". O botão usa `navigator.clipboard.writeText` e, em caso de falha, `input.select()`. O feedback "Copiado" dura 2 s, com timer limpo no unmount.
  - **Prazo:** subcomponente `QrCountdown({ expiresAt, onElapsed })`, dono do único `setInterval` de 1 s (limpo no unmount). O texto visual "Expira em MM:SS" fica `aria-hidden`. Um `<span className="sr-only" aria-live="polite">` muda só quando o minuto muda ("Expira em N minutos"). Ao chegar a 0, chama `onElapsed`, que marca o QR como expirado localmente e faz `refetch()`. Quando `qr.countdown === false`, mostra "Válido até DD/MM/AAAA" com `Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' })`, sem intervalo.
  - **Estados**, numa região `<div aria-live="polite">`:
    - PROCESSING, ou AWAITING_PAYMENT ainda sem `qr`: "Gerando o Pix…" (o polling continua);
    - AWAITING_PAYMENT: "Escaneie o QR Code ou use o Pix copia e cola", o QR e "Aguardando pagamento…";
    - EXPIRED (ou expirado localmente): "O Pix expirou." e o botão "Gerar novo Pix" (`onRenew`, desabilitado com `renewing`);
    - FAILED: "Não foi possível gerar o Pix agora. Tente novamente em instantes." e "Gerar novo Pix";
    - REFUNDING ou REFUNDED: "Este pagamento foi estornado por duplicidade.";
    - PAID: `<h2 ref={doneRef} tabIndex={-1}>`, com "Empresa criada!" quando `purpose === 'create'` e o `companyId` não é nulo, ou "Pagamento confirmado!" nos outros casos. Num efeito disparado na transição para PAID: `doneRef.current?.focus()`, `invalidateQueries(['companies'])` e `invalidateQueries(['billing','plans'])`. No caso "Empresa criada!", o botão "Completar cadastro da empresa" é um `Link` para `/empresa?empresa=<companyId>`.
- [ ] **Passo 2: `PayPlanFlow({ planId })`.**
  - A chave fica em `useRef(crypto.randomUUID())`, criada uma vez por intenção.
  - A mutação `api.billingPay(planId, key.current)` é disparada uma vez no mount, protegida por `startedRef`. No duplo mount do StrictMode, o ref se mantém e o servidor é idempotente.
  - `onSuccess`: `setQueryData` e guarda o `chargeId`.
  - Erro: mostra `error.message` num `.notice notice--error` com "Tentar novamente" (mesma chave).
  - `onRenew`: troca a chave (`key.current = crypto.randomUUID()`) e chama `mutate` de novo.
  - Renderiza `<PixChargePanel purpose="pay" ...>`.
- [ ] **Passo 3:** rode `npm run frontend:typecheck`. Expected: PASS.

### Tarefa 7.4: Páginas `/planos` e `/pagamento`

**Arquivos:** criar `frontend/src/features/billing/PlansPage.tsx`, `PaymentPage.tsx` e `MyPlansSection.tsx`.

- [ ] **Passo 1: layout comum.** As duas páginas recebem `{ user: User; companies: Company[] }` e usam `WorkspaceLayout` com `onboarding={!companies.some(c => c.access !== 'LOCKED')}`. O logout segue o padrão existente: `useMutation({ mutationFn: api.logout, onSuccess: () => { queryClient.clear(); window.location.assign('/planos'); } })`.
- [ ] **Passo 2: `PlansPage`.** Um card `.billing-offer` com:
  - eyebrow "PLANO";
  - `<h1>Plano GestãoNF</h1>`;
  - preço "R$ 249/mês" e subtítulo "Tudo incluso, por empresa";
  - `<ul>` com os 7 itens da Spec 12.5 e ícone `Check` `aria-hidden`;
  - `<Link className="button button--primary" to="/pagamento">Contratar</Link>`.

  O preço é texto fixo do frontend, alinhado a `GET /billing/offer`. A página não consome a oferta, porque o valor é constante (RN-01) e o servidor é quem cobra.
- [ ] **Passo 3: `PaymentPage`.**
  - **Variante travada** (`companies.length > 0`, todas LOCKED e nenhuma com `accountOwner`): só o card com "O pagamento das empresas da sua conta não foi reconhecido. Fale com o responsável pela conta.", sem botões.
  - **Formulário** (React Hook Form + `zodResolver`):

```ts
const schema = z.object({
  taxId: z.string().transform(normalizeTaxId).refine(isValidCnpj, 'Informe um CNPJ válido.'),
  tradeName: z.string().trim().min(1, 'Informe o nome da empresa.').max(200, 'Use até 200 caracteres.'),
});
```

    - O campo CNPJ aplica `formatTaxId(value, 'PJ')` no `onChange` e usa `inputMode="text"` (o CNPJ pode ser alfanumérico). Os rótulos são "CNPJ" e "Nome da empresa", com o texto de ajuda da Spec 12.5 ligado por `aria-describedby`.
    - A chave é `keyRef = useRef(crypto.randomUUID())`, trocada só quando um valor do formulário muda (`watch` comparando o último corpo enviado) ou em "Gerar novo Pix".
    - A mutação `api.billingCheckout(body, keyRef.current)` mantém o botão "Gerar Pix" com `disabled={checkout.isPending}`. No sucesso: `setQueryData`, `setChargeId` e `invalidateQueries(['billing','plans'])`. No erro: mensagem do servidor no `.notice notice--error`, com `role="alert"`.
  - **Painel:** `chargeId` local, ou o `openCharge` do primeiro plano PENDING quando não há `chargeId`. Com ele, `<PixChargePanel purpose="create" onRenew={...}>`, em que `onRenew` gera nova chave e reenvia o checkout com o corpo do plano (`checkoutBodyFor`, abaixo).
  - **"Meus planos":** `<MyPlansSection />` quando `companies.length === 0 || companies.some(c => c.accountOwner)`.
- [ ] **Passo 4: `MyPlansSection`.**
  - **Dados:** query `['billing','plans']`.
  - **Tabela** com a classe existente `customers-table` dentro de `.table-scroll`, e colunas Empresa (`companyName ?? 'Empresa sem nome'` + `taxId ? formatTaxId(taxId) : 'Sem CNPJ'`), Situação (`standingLabel` num `.status-pill`), Vencimento (`dayMonth(dueDate)` ou "Sem vencimento") e Forma (`debitModeLabel`).
  - **Ações por linha:**
    - "Pagar agora" (`actions.pay`): abre um `RegistrationDialog` (eyebrow "PAGAMENTO", title "Pagar mensalidade", description com o nome da empresa, `initialFocus="[data-billing-focus]"`) contendo `<PayPlanFlow planId>`;
    - "Gerar novo Pix" (`standing === 'PENDING'` e `openCharge === null`): chama o checkout com `checkoutBodyFor(plan)` e uma chave nova. `checkoutBodyFor` devolve `CheckoutInput | null`: `plan.companyId ? { companyId } : plan.taxId && plan.companyName ? { taxId, tradeName: companyName } : null`; com `null`, a ação some;
    - "Cancelar plano" (`actions.cancel`): abre um `RegistrationDialog` de confirmação com o texto da Spec 12.5. A data é `dayMonth(plan.dueDate)`; com `standing` OVERDUE ou BLOCKED, entra a variante "imediatamente". Botões "Manter plano" (foco inicial) e "Cancelar plano" (`button--danger`) chamam `api.billingCancel(id, version)`;
    - "Desfazer cancelamento" (`actions.undoCancel`): `api.billingUndoCancel(id, version)`;
    - "Contratar novo plano" (`actions.reactivate`, que já exclui empresa com CPF, RN-06a): checkout com `{ companyId }` e chave nova; o painel aparece abaixo da tabela.
  - **Durante a ação:** `busyId` desabilita os botões da linha. Em `VERSION_CONFLICT`, mostra a mensagem e faz `invalidateQueries(['billing','plans'])`.
  - **`debitDisabledByBank`:** abaixo do nome, "Débito automático desligado pelo banco. O próximo Pix reativa a autorização."
- [ ] **Passo 5:** rode `npm run frontend:typecheck`. Expected: PASS.

### Tarefa 7.5: Gate, rotas, menu e `/empresa?empresa=`

**Arquivos:** modificar `frontend/src/main.tsx`, `frontend/src/components/UserMenu.tsx` e `frontend/src/features/companies/CompanyPage.tsx`.

- [ ] **Passo 1: `main.tsx`.**
  - `GatePage = ScreenId | 'no-access' | 'home' | 'plans' | 'payment'`; títulos "Planos" e "Pagamento".
  - Lazy de `PlansPage` e `PaymentPage` no padrão da linha 18.
  - A query `companies` ganha `refetchOnWindowFocus: true` e `refetchInterval: 15 * 60_000` (Spec 12.3). O SessionGate é o único dono desse ritmo.
  - Logo depois, ainda antes dos retornos antecipados: `const plans = useQuery({ queryKey: ['billing','plans'], queryFn: api.billingPlans, enabled: companies.isSuccess && companies.data.length === 0 });`.
  - Troque a linha 73 por:

```tsx
const target = billingGate(page, companies.data, plans.data);
if (target === 'loading') {
  if (plans.isError) return <div className="startup"><Brand /><p>Não foi possível carregar seus planos.</p><button className="button button--primary" onClick={() => plans.refetch()}><RefreshCw size={16} /> Tentar novamente</button></div>;
  return <div className="startup"><Brand /><div className="loading-line" /><p>Carregando seus planos...</p></div>;
}
if (target && location.pathname !== target) return <Navigate to={target} replace />;
if (page === 'plans' || page === 'payment') return <Suspense fallback={...}>{page === 'plans'
  ? <PlansPage user={session.data} companies={companies.data} /> : <PaymentPage user={session.data} companies={companies.data} />}</Suspense>;
```

    `location` vem de `useLocation()` no topo. O bloco `anyCompanyCanOpen` atual continua para a lista não vazia.
  - Rotas: `<Route path="/planos" element={<SessionGate page="plans" />} />` e `<Route path="/pagamento" element={<SessionGate page="payment" />} />`.
- [ ] **Passo 2: `UserMenu.tsx:35`.** Depois de "Meu perfil", acrescente `<Link to="/pagamento" className="dropdown-item" style={stagger(1)} onClick={() => dropdown.close()}><CreditCard size={17} aria-hidden="true" />Planos e pagamento</Link>` e passe o "Sair" para `stagger(2)`. É o caminho do titular até "Meus planos".
- [ ] **Passo 3: `CompanyPage.tsx`.** Com `useSearchParams`, um efeito em `[companies.data, searchParams]` faz o seguinte: se `empresa` existe, a empresa está na lista e `modal === null`, chama `openCompany(id, document.activeElement instanceof HTMLElement ? document.activeElement : document.body)` e remove o parâmetro (`setSearchParams(prev => { prev.delete('empresa'); return prev; }, { replace: true })`). Quando a empresa está em só leitura, o formulário do modal recebe `data-readonly` (Spec 12.2).
- [ ] **Passo 4:** rode `npm run frontend:typecheck`. Expected: PASS.

### Tarefa 7.6: Avisos, faixa de só leitura e esmaecimento

**Arquivos:** criar `frontend/src/features/billing/BillingNotices.tsx` e `ReadOnlyCompanyBar.tsx`. Modificar `frontend/src/components/WorkspaceLayout.tsx` e as linhas das listas consolidadas em `features/customers/CustomersPage.tsx`, `features/services/ServicesPage.tsx`, `features/sales/SalesPage.tsx`, `features/finance/FinancePage.tsx`, `features/crm/CrmPage.tsx`, `features/crm/ProposalsPage.tsx`, `features/crm/AgendaPage.tsx` e `features/crm/forms/FormsPage.tsx`. Esses arquivos foram localizados por `row.companyId`/`<tr key=`; o Implementador confirma a linha de cada lista.

- [ ] **Passo 1: `BillingNotices({ companies, slot }: { companies: Company[]; slot: HTMLElement | null })`.**
  - `const picked = useMemo(() => pickBillingNotices(companies), [companies])` e um estado `version` para re-render após a dispensa.
  - **Banner:** se `picked.banner` existe e `!isDismissed(key)`, um `createPortal` no `slot` (ou inline, sem slot) com `<div className="billing-banner billing-banner--{tone}" role="status">`. Ele contém:
    - o título;
    - o `CONTACT_OWNER` quando `contactOwner`;
    - "Pagar agora" (`button button--primary`) quando `payPlanId`, abrindo o diálogo de pagamento;
    - `<button aria-label="Fechar aviso" data-workspace-close>` com `X`, que faz `dismiss(key)` e incrementa `version`.
  - **Modal:**
    - estado `openModal: BillingNotice | null`. Um efeito em `picked.modal?.dismissKey` faz: se `!isDismissed`, `dismiss(key)` na abertura (uma vez por sessão, RN-24) e `setOpenModal`;
    - render com `RegistrationDialog` (eyebrow "MENSALIDADE", `title` do aviso, `description={detail ?? undefined}`, `panelClassName="billing-dialog"`, `initialFocus="[data-billing-focus]"`);
    - conteúdo: em DUE_TODAY_MANUAL com `payPlanId`, `<PayPlanFlow>` direto ("com o QR já gerado"); nos demais com `payPlanId`, o botão "Pagar agora" (`data-billing-focus`), que troca o conteúdo por `<PayPlanFlow>`; sem `payPlanId`, o texto `CONTACT_OWNER` (se aplicável) e o botão "Entendi" (`data-billing-focus`), que chama `requestClose`.
- [ ] **Passo 2: `ReadOnlyCompanyBar({ companies })`.**
  - Calcula `readOnly = companies.filter(c => c.access === 'READ_ONLY')` ordenadas por nome. Vazia: `null`.
  - Renderiza `<div className="billing-readonly-bar">` com "Atenção, o pagamento da empresa X não foi reconhecido" (com " e mais N" quando há várias) e, se alguma tem `accountOwner`, `<Link to="/pagamento">Regularizar</Link>`; senão, o `CONTACT_OWNER`.
  - É texto persistente, sem `role` vivo, para não repetir anúncios.
- [ ] **Passo 3: `WorkspaceLayout.tsx`.**
  - Depois do aviso de `contextRevoked` (linha ~234): `{!onboarding && companies && <ReadOnlyCompanyBar companies={companies} />}`.
  - Ao lado de `NfseRejectionNotices` (linha ~247): `{!onboarding && companies && <BillingNotices key={user.id} companies={companies} slot={noticeSlot} />}`. O slot vai por prop porque o componente fica fora do `HeaderNoticeSlot.Provider`.
- [ ] **Passo 4: esmaecimento.**
  - Crie `export const readOnlyIds = (companies?: readonly Company[]) => new Set((companies ?? []).filter(c => c.access === 'READ_ONLY').map(c => c.id));` em `billing-notices.ts`.
  - Em cada lista listada acima, compute `const readOnly = useMemo(() => readOnlyIds(companies.data), [companies.data])` e acrescente `className={readOnly.has(row.companyId) ? 'is-readonly' : undefined}`, concatenando com a classe existente, no elemento da linha.
  - Os botões de escrita já somem porque o servidor reduz `permissions` às chaves de tela (Spec 11).
- [ ] **Passo 5:** rode `npm run frontend:typecheck`. Expected: PASS.

### Tarefa 7.7: Estilos

**Arquivo:** criar `frontend/src/features/billing/billing.css`, importado em `PaymentPage`, `PlansPage`, `BillingNotices` e `ReadOnlyCompanyBar`.

- [ ] **Passo 1:** use só tokens existentes (`--primary`, `--primary-light`, `--border`, `--muted`, `--danger`, `--success`). Raio entre 5 e 7 px, como `.button`/`.records-panel` (sem pílula) e sombra `0 1px 2px #182a3708`.
  - `.billing-offer`: largura máxima de 440 px, centralizada.
  - `.billing-banner`: flex, `min-width: 0`, texto com `text-overflow: ellipsis` e `title` completo. Tons:
    - `--info`: fundo `var(--primary-light)`;
    - `--warning`: `#fff7e6` / `#8a5a00` / borda `#f3dfb5`;
    - `--danger`: as cores de `.notice--error`.
  - `.billing-readonly-bar`: faixa de largura total abaixo do header, com o tom `--danger`.
  - `.is-readonly, [data-readonly]`: `opacity: .55` (só composição, Spec 12.6).
  - `.billing-qr img`: 240x240.
  - `.billing-countdown`: `font-variant-numeric: tabular-nums`, para os dígitos não mudarem de largura.
  - Mobile (`max-width: 720px`): o banner quebra em duas linhas e o QR fica em 200 px.
- [ ] **Passo 2:** sem `@keyframes` novos. Modais e menu reaproveitam as animações existentes, que já tratam movimento reduzido (`dropdown.css:109` e `RegistrationDialog`/`modal-exit`). Sem animação nova, `prefers-reduced-motion` não precisa de regra própria.

### Tarefa 7.8: Verificação da Etapa 7 (E2E temporários e performance)

**Arquivo temporário:** `frontend/e2e/billing.spec.ts`, com mock no padrão de `e2e/refresh-tabs.spec.ts` (`page.route('**:4030/**')`, CORS, `/auth/me`) e o estado do servidor simulado em memória.

- [ ] **Passo 1: casos.**
  1. **Checkout:** sem empresa, `/` leva a `/planos`, e "Contratar" leva a `/pagamento`.
     - CNPJ inválido mostra "Informe um CNPJ válido." sem chamar a API.
     - Com `11.222.333/0001-81` e nome, um **duplo clique** em "Gerar Pix" gera uma só chave distinta entre os POSTs ao `/billing/checkout` (o mock registra as chaves).
     - O QR aparece com o `alt` correto. Após 2 polls AWAITING, o mock responde PAID: o heading "Empresa criada!" fica com foco (`toBeFocused`), e "Completar cadastro da empresa" navega para `/empresa?empresa=<id>`, que abre o modal da empresa.
  2. **Expirado:** `qr.expiresAt` em 2 s mostra "O Pix expirou."; "Gerar novo Pix" envia um checkout com **outra** chave.
  3. **Modal por teclado:** empresa OVERDUE_LAST_DAY com `payableByMe`.
     - O modal abre com o foco em "Pagar agora"; Tab não sai do `<dialog>`; Esc fecha e o foco volta.
     - `page.reload()` não reabre o modal. Um novo contexto (nova sessão) reabre.
  4. **Banner:** empresa OVERDUE.
     - `role=status` com o texto da RN-24; "Fechar aviso" some e continua fechado após o reload.
     - Depois de "Sair" (mock 204), `sessionStorage` não tem chaves `billing.`.
     - Colaborador (`accountOwner false`) vê "Fale com o responsável pela conta." e nenhum "Pagar agora".
  5. **Só leitura:** empresa READ_ONLY com `permissions: ['customers.view']`. Em `/Clientes`, a faixa aparece com o texto da RN-24, não há botão de novo cliente e a linha da empresa tem a classe `is-readonly`.
  6. **Travado:** colaborador com todas as empresas LOCKED. `/Clientes` leva a `/pagamento` com o texto da variante, sem botões e sem formulário.
  7. **Gate:** lista vazia com plano PENDING (QR aberto) leva a `/pagamento` com o painel já aberto.
- [ ] **Passo 2:** com o frontend local no ar, como exigem as specs existentes, rode `npm run test:e2e -w frontend -- billing.spec.ts`. Expected: 7 PASS.
- [ ] **Passo 3: performance (manual, React DevTools Profiler)** em `/pagamento` com o QR aguardando por 10 s:
  - a cada segundo, só o `QrCountdown` faz commit;
  - a cada 3 s, só o `PixChargePanel`;
  - `WorkspaceLayout` e a sidebar não aparecem nos commits.

  **Custo declarado:**
  - contagem: troca de texto (paint pequeno, sem layout, porque os dígitos são tabulares);
  - esmaecimento: `opacity` (composição);
  - QR: gerado uma vez por payload (data URL), sem re-render por tick.

  Registre o resultado como evidência.
- [ ] **Passo 4: limpeza (procedimento padrão).** Exclua `frontend/e2e/billing.spec.ts`, `frontend/test-results/` e `frontend/playwright-report/`, mesmo que algum caso tenha falhado. Mantenha `playwright.config.ts`.
- [ ] **Passo 5:** rode `npm run frontend:typecheck` e `npm run test -w backend -- billing`. Expected: PASS (os testes permanentes das etapas 3 a 6 continuam verdes depois da E4).

**Suposições a confirmar pelo Implementador:**
- `request()` mescla `headers` e define `Content-Type` JSON, como nas chamadas de NFS-e que já enviam `Idempotency-Key`.
- A rota `pay` aceita corpo `{}`.
- `listPlans` devolve lista vazia, sem 403, para quem não é titular de nada.

## Etapa 8: Implantação e roteiro manual

**Contexto (divergência entre a Spec e o código, corrigida na Spec pela E9).** A Spec 16, "Ordem de implantação", item 1, diz: "A migration roda na subida da API (`backend/Dockerfile`)". Isso é **falso**:
- `backend/Dockerfile:13` é `CMD ["npm", "run", "start"]`, e `backend/package.json:11` é `"start": "tsx src/main.ts"`;
- `backend/database/drizzle.config.ts:12` exige `MIGRATION_DATABASE_URL` (dono do banco).

A migration de produção é manual. Se o código novo subir antes da 0083, **toda empresa fica sem plano e inacessível**. Por isso, a Etapa 8 aplica a 0083 antes do deploy. A 0083 só acrescenta estrutura: o código antigo convive com ela, porque os CHECKs ampliados são compatíveis. A errata E9 corrige a Spec. As migrations 0081 e 0082 estão commitadas (`git ls-files`), mas não verifiquei se já foram aplicadas em produção.

**Regras desta etapa:**
- Nenhum passo de commit, stash, reset ou restore.
- Passos marcados **[PEDRO]** só rodam com pedido explícito do Pedro para aquela vez. Isso vale para qualquer ação no Neon, no Railway, na Vercel ou no painel do Asaas, inclusive consultas de leitura no Neon de produção.
- O commit e o push do código são do Pedro.
- Segredos nunca vão para log, terminal compartilhado ou arquivo do repositório.

### Tarefa 7.x (E18): pré-cobrança e cobrança desligada

**Backend.**
1. `billing.config.ts`: `export const billingEnabled = (env: NodeJS.ProcessEnv = process.env) => flag(env, 'BILLING_ENABLED', false);`. `readBillingConfig` passa a usá-lo, e essa é a única leitura da flag.
2. `billing-errors.ts`: `TaxIdRequiredException`, 400, `TAX_ID_REQUIRED`, "Informe o CNPJ da empresa." (confirmado pelo Pedro em 13/12).
3. `companies.service.ts`, em `create`, no `if (!slot)`, antes da consulta de vaga de outro documento:
   ```ts
   // Spec Planos 16 (E18): com a cobrança desligada, a empresa nasce Liberada em pré-cobrança e é cobrada na ativação (8.4).
   if (!billingEnabled()) {
     if (!input.taxId) throw new TaxIdRequiredException(); // billing_end_exemption recusa plano sem CNPJ
     const [plan] = await tx.execute<{ id: string }>(sql`INSERT INTO company_plans (account_id, company_id, tax_id, state, exempt_reason, created_by_user_id)
       VALUES (${accountId}, ${created.id}, ${input.taxId}, 'EXEMPT', ${PRE_BILLING_REASON}, ${userId}) RETURNING id`);
     await tx.execute(sql`INSERT INTO billing_plan_events (plan_id, event_type, actor, actor_user_id, data)
       VALUES (${plan.id}, 'PRE_BILLING_EXEMPT', 'USER', ${userId}, ${JSON.stringify({ companyId: created.id })}::jsonb)`);
   } else { /* vaga de outro documento: PLAN_TAX_ID_MISMATCH; senão PLAN_REQUIRED, como hoje */ }
   ```
   - `PRE_BILLING_REASON = 'Cadastro antes da ativação da cobrança'` fica exportado de `billing.config.ts`.
   - Copie as colunas obrigatórias do backfill da 0083.
   - A violação de `company_plans_tax_id_current_uq` vira `TaxIdInUseException` (`violatedConstraint`).
   - A exceção desfaz o INSERT da empresa (mesma transação).
4. Os testes existentes que esperam `PLAN_REQUIRED` ou `PLAN_TAX_ID_MISMATCH` passam a definir `BILLING_ENABLED=true` e a restaurar o valor no `afterAll`.

**Frontend.**
1. `features/billing/billing-gate.ts`:
   - `export const isBillingDisabled = (error: unknown) => error instanceof ApiError && error.status === 503 && error.code === 'BILLING_DISABLED';`
   - `billingGate` aceita `plans: readonly PlanView[] | undefined | 'BILLING_OFF'`. Com `'BILLING_OFF'` e sem empresas: `page === 'company' ? null : '/empresa'`.
2. `main.tsx`: `billingGate(page, companies.data, isBillingDisabled(plans.error) ? 'BILLING_OFF' : plans.data)`. O card de erro só aparece com `plans.isError && !isBillingDisabled(plans.error)`.
3. `PaymentPage.tsx`:
   - o card de erro exige também `!isBillingDisabled(plans.error)`;
   - com a cobrança desligada, renderiza o formulário e não renderiza `MyPlansSection`.

**Testes permanentes em `billing-enforcement.test.ts` (Q1):**
- T1. Flag desligada: `POST /companies` sem vaga e com CNPJ responde 201. A empresa é `OPERATIONAL`, o plano é `EXEMPT` com `exempt_reason = PRE_BILLING_REASON` e há o evento `PRE_BILLING_EXEMPT`. O bloco de billing da empresa tem `standing 'EXEMPT'`, rótulo "Liberado" e `noticeKind null`.
- T2. Flag desligada, sem CNPJ: 400 `TAX_ID_REQUIRED`, sem empresa nem plano criados.
- T3. Flag desligada, CNPJ em plano vigente: 409 `TAX_ID_IN_USE`, sem empresa criada.
- T4. Flag ligada: o mesmo `POST` responde 403 `PLAN_REQUIRED`.
- T5. Flag desligada: `GET /billing/plans` responde 503 `BILLING_DISABLED`.
- T6. Conversão na ativação.
  - Cenário: dois planos de pré-cobrança (T1), um `EXEMPT` do backfill (`'Migração: empresa existente antes da cobrança'`) e um `billing_set_exempt` manual. Rode o SQL do Passo 2b da 8.4 com a conexão de dono do banco de teste (a mesma dos testes das funções SQL da Etapa 2).
  - Com `hoje = (now() AT TIME ZONE 'America/Sao_Paulo')::date`, os dois de pré-cobrança ficam `ACTIVE`, `debit_mode 'MANUAL'`, `anchor_day = dia de hoje`, `paid_through_date = current_due_date = hoje`, `access_until = início do dia hoje+6 em SP` e com o evento `EXEMPTION_ENDED`.
  - Os outros dois não mudam (`version` igual).
  - Rodar de novo afeta 0 planos, e nenhuma `version` muda.
- T7. Depois da conversão, a régua.
  - `planStanding` em hoje: `noticeKind 'DUE_TODAY_MANUAL'` e `actions.pay = true`.
  - Em hoje+5: `OVERDUE_LAST_DAY`.
  - Em hoje+6: `companyOperational` falso (só leitura).
  - Desligar e religar a flag (`BILLING_ENABLED` alternado) e rodar a agenda não muda o `current_due_date`.

Run: `cd C:/Users/pedro/Documents/GitHub/GestaoNF-planos-cobranca/backend && npx vitest run tests/billing-enforcement.test.ts`. Expected: PASS, com os 7 casos novos somados aos existentes. Depois, `npm run frontend:typecheck`: PASS.

### Tarefa 7.y (E19): integração com o RLS 01 (vínculos)

Contexto: o main recebeu `1d36483` (RLS 01) depois da revisão final. A branch faz `git merge --no-commit main`; as migrations da cobrança já foram renumeradas para 0084, 0085 e 0086 (snapshot 0084 com `prevId` do 0083 do main; whens maiores que o da `0083_rls_links`). Decisões do Pedro em 13/12: B1 (a) checar o limite ao contratar e alertar acima dele no 1º pagamento; ordem com o limite antes da vaga.

**Achados que motivam:** A1 backfill da 0084 insere 0 planos na produção (dono sob FORCE sem policy em `accounts`); A2 fluxos sem transação/contexto lançam `rls_context_missing`; A3 contexto de usuário sem empresas zera nomes e confunde 403/404; A4 "travado" depende do contexto; A5 `lockedAudience` do Nero perde o travado; A6 usuário novo sem contratação recebe `PLAN_REQUIRED` com a cobrança desligada.

**1. Conflitos (bloco a bloco)**
- `companies.service.ts`: imports em união (os de billing + `assertCompanyLimit`; resolvedor com `presentMembership, requireMembershipPermission, resolveCompanyList, resolveMemberships, runAsMember`). `list`: `resolveCompanyList`, e leitura + `companyBillingBlocks` dentro de `runAsMember` (apagar o `companyBillingBlocks` solto). `create`: passo 1, antes de qualquer transação, `await precheckCompanyLimit(this.database.db, userId)` (contagem sem trava, E21) e depois a transação no contexto de usuário com `billingEnabled() || input.accountId ? planSlotAccount : defaultPlansAccount`; passo 2 em `runWithContext({ kind: 'user', userId, companyIds: [], accountIds: [accountId] })` com `owner(..., true, true)`, `assertCompanyLimit(tx, userId, 'create', [], 1)` e depois o corpo do HEAD (vaga/pré-cobrança). Fim: `}));` e o `return` com `access: 'OPERATIONAL'`.
- `company-logo.service.ts`: remover o import do HEAD; `where` do main.
- `email-dispatch.service.ts`: blocos do main; fora do conflito, `usableCompanies` com `companyOperational` e `authorMembership` com `operational` no select e filtro `companyReadable`.
- `accountant-xml-delivery.service.ts`: remover o import do HEAD; `this.candidates.due(now)`; em `accountant-xml-candidates.ts`, `companyAvailable` → `companyOperational`.
- `permission-resolver.ts`: imports do HEAD menos `userHasOperationalCompany`, mais `PgTransaction`, `DatabaseService`, `runWithContext`; ficam `MembershipLink`, `userLinks` e `runAsMember` do main e o `membershipRows` do HEAD, com o helper `inLinkContext(db, userId, scope, fn, empty)` (na transação, o contexto dela; fora, as empresas ativas de `userLinks` filtradas pelo escopo). `resolveMemberships`, `resolveCompanyList` e `resolveRequesterMembership` usam o helper; para `scope !== 'all'`, `locked = !rows.some(r => r.operational) && !(await hasOperationalCompany(db, userId))`. `hasOperationalCompany` roda `select ${userHasOperationalCompany(userId)}` na transação ou em `runWithContext({ kind: 'user', userId, companyIds: [] })`.
- `whatsapp-link.service.ts`: `linkedInContext` com `resolveCompanyList`, `runAsMember` e `memberships = list.filter(e => e.access !== 'LOCKED')`.
- Testes: `crm-forms-schema` fica o main; `nero-users` junta `seedExemptPlan` do HEAD com `created`/`lastAccount` do main; `nfse-production` junta os dois lados: a chamada do main `createWorld(t.db, 'HOMOLOGATION', { ownerActor: 'literal' })` mais o `CREATE TABLE company_plans` provisório do HEAD antes dela, e o `DROP TABLE company_plans` continua antes do `t.migrate()` (o `createWorld` chama `seedExemptPlan`, que precisa da tabela já no banco parado na 0068; corrigido pela E20); `nfse-fixtures` ganha `access: 'OPERATIONAL'` no ator literal; `rls/catalog.ts` com `PENDING_LIMIT = 91` ("84 do RLS 01 mais 7 tabelas de billing, Spec Planos 11.6").
- `SalesPage.tsx`: linhas do main mais `is-readonly` no `<tr>` e no `sales-mobile-card-wrap`; sem `sales-table--multi`.

**2. Migration 0084 (só acrescentar; a produção nunca a aplicou)**
- Antes de `-- RN-22: toda empresa existente...`: bloco `DO` que cria `accounts_owner_definer` (`FOR SELECT TO <dono> USING (true)`), seguido de `--> statement-breakpoint`.
- Depois do `INSERT ... 'MIGRATED_EXEMPT'`: conferência que aborta (`RAISE EXCEPTION 'billing 0084: backfill incompleto (% empresas, % planos)'` se planos ≠ empresas); função `public.app_user_has_operational_company(p_user_id uuid, p_at timestamptz DEFAULT now())` STABLE SECURITY DEFINER com `search_path = pg_catalog, public`, chamando `app_context_kind()` e espelhando `companyOperational` (vínculo e empresa e contratação ACTIVE; plano EXEMPT, ou ACTIVE com `p_at < access_until` e sem `ends_at` vencido); `REVOKE ALL ... FROM PUBLIC`; `GRANT EXECUTE ... TO gestaonf_app`.
- `RAISE NOTICE 'billing 0083:'` → `'billing 0084:'`; comentário de `tests/helpers/billing-seed.ts:6` de 0083 para 0084.
- Banco local que já tenha as migrations antigas da cobrança pula a `0083_rls_links` (o Drizzle aplica por `created_at`): recriar o banco local.

**3. Resolvedor e `account-policy`**
- `userHasOperationalCompany(userId)` passa a ser ``sql`public.app_user_has_operational_company(${userId}::uuid)` ``, documentado como espelho de `companyOperational`.

**4. `billing-context.ts` e fluxos**
- Novo `src/billing/billing-context.ts` (único arquivo do billing com `accountIds`): `runAsPlanJob(db, planId, fn)` e `runAsAccountOwner(userId, accountId, fn)`.
- `billing-owner.ts`: `assertPlanOwner` lê `company_plans`, confere o titular em `accounts`; não titular com vínculo à mesma contratação/empresa (via `app_user_memberships()`) → 403 `ACCOUNT_OWNER_REQUIRED`, sem vínculo → 404; devolve `accountId`. Nova `ownedAccountOfCompany(db, userId, companyId)` (404 "Empresa não encontrada").
- `billing-plans.service.ts`: `cancel`/`undoCancel` em `runAsAccountOwner`.
- `billing-views.ts`: `listPlans` com um `runAsAccountOwner` por contratação de que o usuário é titular, unido por `created_at`.
- `billing-checkout.service.ts`: checkout com `companyId` usa `ownedAccountOfCompany` + `runAsAccountOwner`; `pay` em `runAsAccountOwner`; `issueCharge` em `runAsPlanJob`; empresa nova chama `assertCompanyLimit(tx, userId, 'create', [], 1)` antes de `insertPlan`.
- `billing-webhook.service.ts` e `billing-effects.service.ts`: toda transação que conhece o plano em `runAsPlanJob` (obrigatório em `paymentReceived`, `paymentRefunded` e no efeito com `applyPayment`).
- `billing-payment.ts`: depois do `INSERT company_users`, se `app_user_company_count(created_by) > MAX_COMPANIES_PER_USER`, `raiseBillingAlert(..., 'billing_company_limit_exceeded', ...)`; tipo novo em `billing-alerts.ts`.
- `whatsapp-document-access.ts`: consulta em `runWithContext({ kind: 'job', userId: null, companyIds: [message.companyId] })`.
- `prompt.ts`: `NERO_PROMPT_VERSION = '2026-12-13.1'`.
- **E20/E21, limite antes da contratação, sem inverter as travas:**
  - Em `backend/src/permissions/company-limit.ts`:
    - extraia o erro para uma função única, `function companyLimitError(audience: CompanyLimitAudience, current: number, adding: number): ConflictException`, que devolve `new ConflictException({ message: companyLimitMessage(audience, current, adding), code: USER_COMPANY_LIMIT_CODE, limit: MAX_COMPANIES_PER_USER })`;
    - `assertCompanyLimit` passa a lançar `companyLimitError(...)`;
    - crie a função abaixo (`AccountDb` é um `import type` de `../accounts/account-policy.js`):

```ts
/**
 * Pré-checagem sem trava do cadastro de empresa (Spec Planos, E21): só antecipa o 409 para antes da contratação e da vaga.
 * Não trava nada: travar o limite antes da contratação inverte a ordem da R22 e causa deadlock (40P01).
 * A garantia é o assertCompanyLimit do passo 2, depois da trava da contratação.
 */
export async function precheckCompanyLimit(db: AccountDb, userId: string): Promise<void> {
  const [{ n: current }] = await db.execute<{ n: number }>(sql`select public.app_user_company_count(${userId}::uuid) as n`);
  if (current + 1 > MAX_COMPANIES_PER_USER) throw companyLimitError('create', current, 1);
}
```

  - Em `companies.service.ts`, `create`, passo 1:
    - desfaça o E20, e a transação volta a ser `this.database.db.transaction((tx) => billingEnabled() || input.accountId ? this.accounts.planSlotAccount(tx, userId, input.accountId) : this.accounts.defaultPlansAccount(tx, userId, input.tradeName))`;
    - logo antes dela, `await precheckCompanyLimit(this.database.db, userId);` com o comentário "pré-checagem sem trava: o limite vem antes da contratação e da vaga (decisão do Pedro); a garantia é o assertCompanyLimit do passo 2, depois da trava da contratação (R22). Não troque por assertCompanyLimit aqui: inverte as travas e dá deadlock";
    - a consulta usa o cliente raiz e roda no contexto de usuário do interceptor, porque o DEFINER `app_user_company_count` exige contexto;
    - o passo 2 não muda.

**5. Testes novos (PERMANENTES)**
- `tests/rls/billing-links.test.ts`, no papel do app (`createHttpApp`/`appDatabaseOf`; `beforeAll` confirma `current_user = gestaonf_app` e `rolbypassrls = false`), casos: (1) resolvedor com contexto `[B]` (read ok, write `COMPANY_READ_ONLY`; só B → `BILLING_REQUIRED`); (2) guard e `hasOperationalCompany` sem `rls_context_missing`; (3) `GET /companies` de travado com nome e bloco; (4) `GET /billing/plans` com `companyName`; (5) plano: membro 403, estranho 404, titular cancela; (6) checkout `companyId`: titular 201, membro 404; (7) worker de webhook cria empresa e OWNER, `issueCharge` pelo worker; (8) B1: 10 vínculos → checkout 409; FIRST acima do limite cria e alerta; (9) `POST /companies`: 10 vínculos sem vaga com cobrança ligada → 409; usuário novo, cobrança desligada, com CNPJ → 201 com `plans-default-account` e pré-cobrança; (9b, E20) usuário com 10 vínculos ativos só como colaborador (10 `seedMember` em empresas de outras contratações) e **nenhuma contratação própria**: com `BILLING_ENABLED=true`, `POST /companies` → 409 `USER_COMPANY_LIMIT_REACHED` (não 403 `PLAN_REQUIRED`); com `BILLING_ENABLED=false` e CNPJ válido → 409 e nenhuma linha em `accounts` com `owner_user_id` desse usuário (o `defaultPlansAccount` não rodou); (10) `documentAllowed` no worker; (11) `lockedAudience` de travado; (12) `email-dispatch` com empresa só leitura.
- `tests/rls/migrations-owner.test.ts`: novo `it` em que dono não superusuário aplica até a 0083, o administrador semeia 2 contratações e 3 empresas (uma INACTIVE), o dono aplica o resto; espera 3 planos EXEMPT com `created_by = owner_user_id`, 3 eventos e `accounts_owner_definer`.
- `billing-access-equivalence`: DEFINER com `p_at` = `userHasOperationalCompany` com contexto completo, na matriz de datas.
- `tests/rls/source-rules.test.ts`: T-L8 com `billing-context.ts`; T-L7d também procura `INSERT INTO company_users` (aceita `billing-payment.ts` com `billing_company_limit_exceeded`; `billing-checkout.service.ts` precisa de `assertCompanyLimit(`); allowlist das 7 tabelas de billing.
- `tests/rls/catalog-check.ts`: `accounts` ganha `ownerRead('accounts')`.
- `tests/billing-concurrency.test.ts` (E21):
  - todo cenário confere que nenhuma resposta é 5xx;
  - o cenário atual (1 vaga, 10 `POST /companies`, 3 rodadas) exige, por rodada, exatamente 1 resposta 201 e 9 respostas 403 `PLAN_REQUIRED`;
  - nova variante com `BILLING_ENABLED=true` e o mesmo `accountId` nos 10 POSTs concorrentes do mesmo titular: 1 resposta 201, 9 respostas 403 `PLAN_REQUIRED`, nenhuma 5xx;
  - nova variante com `BILLING_ENABLED=false`, mesmo titular com 1 vínculo, 10 POSTs concorrentes com `accountId` e CNPJs distintos: 9 respostas 201, 1 resposta 409 `USER_COMPANY_LIMIT_REACHED`, nenhuma 5xx, e no fim 10 vínculos `ACTIVE` do titular.

  Antes da correção, as duas variantes com trava da contratação reproduzem o 40P01 (sonda do Revisor: 12 de 16).

**6. Adaptar testes do main (citando a Spec Planos)**
- `links-paths`: "usuário sem contratação" espera `plans-default-account` e CNPJ; "assinatura suspensa" vira "plano EXPIRED devolve `[]`" e "assinatura suspensa não bloqueia" (11.1).
- `company-limit`: criações com CNPJ válido.
- `links-plans`: volume com `company_plans` EXEMPT por empresa; recapturar com `RLS_PLANS_UPDATE=1` e conferir que `compareUnbounded` segue sem varredura sem limite; rodar `links-guard.bench.test.ts`.

**7. Comandos (em `backend`)**
- `npm run typecheck`; `npx vitest run tests/rls tests/billing-*.test.ts tests/crm-forms-schema.test.ts tests/nero-users.test.ts tests/nfse-production.test.ts`; suíte completa; `npm run frontend:typecheck`.

### Tarefa 8.1: Portão de saída local

- [ ] **Passo 1:** rode `npm run backend:typecheck && npm run backend:test && npm run frontend:typecheck`. Expected: tudo verde, incluindo os permanentes `billing-enforcement*.test.ts`, `billing-concurrency.test.ts` e o teste de equivalência da 3.3.
- [ ] **Passo 2: varredura de segredos.** Rode `grep -rnE "ASAAS_API_KEY|asaas-access-token|ASAAS_WEBHOOK_TOKEN" backend/src | grep -iE "log|console"`. Expected: nenhuma linha.
- [ ] **Passo 3: limpeza.** `git status --short` não mostra arquivos temporários (`*.test.ts` marcados `[TEMPORÁRIO]`, `frontend/e2e/billing.spec.ts`, `test-results/`, `playwright-report/`, `coverage/`).
- [ ] **Passo 4: Etapa 0.** O adendo da Spec com os itens 1 a 5 confirmados existe. Se os itens 1 ou 2 falharam, a decisão registrada é `BILLING_PIX_AUTOMATIC_ENABLED=false`.

### Tarefa 8.2: Roteiro manual local (Docker local e Asaas sandbox)

**Ambiente:** `.env` local (o `DATABASE_URL` é o Docker), `BILLING_ENABLED=true`, a chave `$aact_hmlg_...`, API e worker locais.

Para o webhook local, use o caminho validado na Etapa 0, item 7. Sem túnel, injete o corpo devolvido por `GET /payments/{id}` com `curl --form-string`, usando o header `asaas-access-token` do `.env`.

**Viagem no tempo (SÓ no banco local).** Depois de `SELECT billing_end_exemption('<planId>')`, desloque o vencimento em N dias (N positivo = vencido há N dias; negativo = vence daqui a |N| dias):

```sql
-- LOCAL APENAS. Reproduz o efeito de billing_end_exemption em hoje_SP - N (Spec 16 item 4).
WITH d AS (SELECT ((now() AT TIME ZONE 'America/Sao_Paulo')::date - :n) AS due)
UPDATE company_plans p SET anchor_day = extract(day FROM d.due)::int, paid_through_date = d.due, current_due_date = d.due,
  access_until = ((d.due + 6)::timestamp AT TIME ZONE 'America/Sao_Paulo'), version = p.version + 1
FROM d WHERE p.id = :'plan';
```

É uma aproximação para a tela. A régua exata já é coberta pelos testes de equivalência e de calendário.

| # | Cenário | Resultado esperado | Aceite |
|---|---|---|---|
| M1 | Cadastro novo, sem empresa | Vai para `/planos`; `GET /customers` no DevTools responde 403 `BILLING_REQUIRED`; perfil e "Sair" funcionam | 1 |
| M2 | Contratar com CNPJ válido e pagar no sandbox | QR com "Expira em 59:xx"; ao pagar, "Empresa criada!" recebe o foco; a empresa existe com o titular OWNER; `current_due_date` = dia do pagamento em SP | 2 |
| M3 | Segundo "Nova empresa" em `/empresa` | Mensagem da RN-05 | 3 |
| M4 | N = -3 com Pix manual | Banner "Seu plano vence em 3 dias. Pague via Pix." com "Pagar agora"; fechar, recarregar (continua fechado), sair e entrar (volta) | 4 |
| M5 | N = 0 | Modal "Sua mensalidade vence hoje" com o QR já gerado; Esc fecha e o foco volta | 4 |
| M6 | N = 2, depois N = 5 | Banner de atraso; depois o modal com "A empresa será bloqueada amanhã." | 4 |
| M7 | N = 6, **com o worker parado** | Faixa, linhas esmaecidas, sem botões de escrita; PDF/XML/CSV recusados com `COMPANY_READ_ONLY`; listas abrem | 4, 7 |
| M8 | Em M6, pagar pelo "Pagar agora" | Acesso normal; a âncora não muda | 5 |
| M9 | Perdão: N = dias até o vencimento seguinte, worker ligado | A cobrança anterior some no sandbox; só uma mensalidade aberta | 5 |
| M10 | Cancelar plano pago, depois desfazer | "Cancelado · acesso até DD/MM"; desfazer volta para "Pix manual" | 8 |
| M11 | Reenviar o mesmo evento de pagamento; pagar duas vezes o mesmo período | Sem efeito duplo; o segundo pagamento é estornado no sandbox (`DUPLICATE_REFUNDING`) | 9 |
| M12 | Colaborador da empresa em M6 e M7 | Mesmo texto com "Fale com o responsável pela conta.", sem botão; com todas LOCKED, a variante de `/pagamento` sem formulário | 1, 7 |
| M13 | `billing_set_exempt` num plano vencido | Sem avisos, acesso normal; com autorização ativa, o job a cancela no sandbox | 10 |
| M14 | Débito automático (só se a Etapa 0 aprovou) | Instrução em D-7; recusa simulada gera reintentos em D+1, D+3 e D+5 | 6 |
| M15 | Teclado e leitor de tela em `/pagamento` (NVDA ou Narrador) e a 375 px | Ordem de foco lógica; "Aguardando pagamento…" anunciado; a contagem é anunciada só por minuto; sem rolagem horizontal | 12.6 |
| M16 | `BILLING_ENABLED=false`, usuário novo sem empresa | `/` leva para `/empresa`; cadastro com CNPJ funciona e a empresa abre Liberada, sem aviso; sem CNPJ aparece "Informe o CNPJ da empresa." | E18 |
| M17 | O mesmo usuário em `/pagamento` | Formulário visível, sem "Meus planos"; "Gerar Pix" mostra "Contratação indisponível no momento. Tente novamente mais tarde." | E18 |
| M18 | Ligar a flag e rodar o SQL do Passo 2b da 8.4 no banco local | A empresa passa a mostrar o modal "Sua mensalidade vence hoje" com o QR, e "Pagar agora" gera o Pix | E18 |

- [ ] **Passo final:** registre o resultado (OK ou falha, com evidência) de cada linha na nota do projeto, se o Pedro autorizar a escrita no vault. Restaure o plano local com `billing_set_exempt`, se quiser manter o ambiente limpo.

### Tarefa 8.3: Implantação com cobrança desligada [PEDRO]

- [ ] **Passo 1 [PEDRO], commit local do merge, sem push:** o Pedro conclui o merge com o main num commit local na worktree, depois da revisão final integrada aprovada. **Não faça push agora:** o push dispara o deploy no Railway, e o código novo consulta `company_plans` em toda rota protegida. Sem a migração, a API e o worker dão 500. O push é o Passo 7. Anote o SHA: `git -C C:\Users\pedro\Documents\GitHub\GestaoNF-planos-cobranca rev-parse HEAD`. Ele precisa ser um commit de merge, com dois pais (`git -C <worktree> log -1 --format="%H %P"`): um é `e2d24d4` e o outro é o topo do main que contém `1d36483`. O `NERO_PROMPT_VERSION` já foi resolvido na Tarefa 7.y.
- [ ] **Passo 2 [PEDRO], ponto de restauração:** no console do Neon, crie um branch da produção com "Current data", chamado `antes-cobranca`. Anote a hora em UTC.
- [ ] **Passo 3 [PEDRO], conferência antes de migrar (SQL Editor, leitura):**

```sql
select count(*) as migrations, max(created_at) as ultima from drizzle.__drizzle_migrations;
select count(*) as empresas from companies;
select relname, relforcerowsecurity from pg_class where relname in ('companies','company_users','accounts','account_members','account_subscriptions') order by 1;
select rolname from pg_roles where rolname in ('gestaonf_app','gestaonf_system');
```

  Esperado: `migrations = 84` e `ultima = 1797128004965` (`0083_rls_links`); `empresas = N` (3 em 13/12, anote o valor); as 5 tabelas com `true`; 2 papéis. Qualquer outro resultado: pare.
- [ ] **Passo 4 [PEDRO], migração a partir de um checkout limpo do commit do Passo 1** (nunca do working tree nem de `git archive`, que não leva o `package-lock.json`). Use uma janela nova do PowerShell e feche no fim:

```powershell
git -C C:\Users\pedro\Documents\GitHub\GestaoNF-planos-cobranca worktree add C:\Temp\gestaonf-migracao <SHA do Passo 1>
Set-Location C:\Temp\gestaonf-migracao
npm ci
node -e "const e=require('./backend/database/drizzle/meta/_journal.json').entries; console.log(e.length, e.slice(-4).map(x=>x.tag+' '+x.when).join(' | '))"
```

  - O `npm ci` roda **antes** de qualquer variável de banco no ambiente, na raiz do workspace, com o lockfile.
  - A saída do `node` precisa ser exatamente: `87 0083_rls_links 1797128004965 | 0084_billing_plans 1797128005965 | 0085_billing_effects_authorization 1797128006965 | 0086_billing_checkout_requests 1797128007965`. Se vier diferente, você está no commit errado (o `e2d24d4` tem `0083_billing_plans` com when `1796935083647`, menor que o da produção: o Drizzle não aplicaria nada e ainda diria "applied successfully"). Pare.
  - Esse checkout não tem `.env`, de propósito: a URL só existe no ambiente desta janela.

```powershell
$env:MIGRATION_DATABASE_URL = '<valor de PROD_US_DATABASE_URL: neondb_owner, conexão direta, us-east-1>'
npm run db:migrate
```

  - Esse primeiro comando **tem de ser recusado** pela trava, com `drizzle-kit recusado: <host>/neondb não é um banco local. Para aplicar de propósito, defina GESTAONF_CONFIRM_REMOTE_DB=<host>/neondb ...` (`backend/database/drizzle.config.ts:8-17`, `src/migration-target.ts:47-52`). Confira se o `<host>` é o do Neon us-east-1 e copie o valor `<host>/neondb` da própria mensagem (formato `host/banco`, sem porta e sem query). Só então rode:

```powershell
$env:GESTAONF_CONFIRM_REMOTE_DB = '<host>/neondb'
npm run db:migrate
Remove-Item Env:MIGRATION_DATABASE_URL, Env:GESTAONF_CONFIRM_REMOTE_DB
Set-Location C:\
git -C C:\Users\pedro\Documents\GitHub\GestaoNF-planos-cobranca worktree remove C:\Temp\gestaonf-migracao
exit
```

  - Guarde os `NOTICE` com os CNPJs duplicados que receberam `tax_id_exception`, para o Pedro decidir.
  - Se aparecer `billing 0084: backfill incompleto`, nada foi aplicado (0084 a 0086 rodam numa só transação). Pare e reporte.
  - Qualquer recusa além da primeira, que é esperada: confira os valores. Não contorne.
- [ ] **Passo 5 [PEDRO], conferência depois de migrar (SQL Editor, leitura):**

```sql
select count(*) as migrations, max(created_at) as ultima from drizzle.__drizzle_migrations;
select (select count(*) from companies) as empresas,
       (select count(*) from company_plans where state = 'EXEMPT' and exempt_reason = 'Migração: empresa existente antes da cobrança') as planos,
       (select count(*) from billing_plan_events where event_type = 'MIGRATED_EXEMPT') as eventos;
select tablename from pg_policies where policyname like '%\_owner\_definer' order by 1;
select count(*) from pg_proc where proname = 'app_user_has_operational_company';
```

  Esperado: `migrations = 87` e `ultima = 1797128007965`; `empresas = planos = eventos = N`; `accounts`, `companies` e `company_users`; função `1`. Se `migrations` continuar 84, a migração rodou no commit errado: pare, sem push.
- [ ] **Passo 6 [PEDRO], variáveis no Railway (API e worker, sempre nos dois):**
  - `BILLING_ENABLED=false`;
  - `ASAAS_WEBHOOK_TOKEN`: 32 caracteres ou mais, gerado localmente com `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` e sem eco em log;
  - confira só os nomes, sem ler os valores: `DATABASE_URL` (papel `gestaonf_app`) e `SYSTEM_DATABASE_URL` existem nos dois serviços.

  Grave por Node `spawnSync(..., { input })`, nunca por pipe do PowerShell 5.1 (BOM invisível). Se o Railway reimplantar o código atual ao salvar as variáveis, não há problema: o código antigo ignora essas variáveis e convive com a 0084.
- [ ] **Passo 7 [PEDRO], deploy (último passo que altera produção).** O código vai ao main como um commit único (squash) do merge do Passo 1, com árvore idêntica à que foi migrada. Rode no PowerShell, no repositório principal (`C:\Users\pedro\Documents\GitHub\GestaoNF`, branch `main`):

```powershell
$main = 'C:\Users\pedro\Documents\GitHub\GestaoNF'
$merge = '<SHA do Passo 1>'
git -C $main fetch origin
git -C $main rev-parse origin/main main "$merge^2"
git -C $main status --porcelain
```

  - As três linhas do `rev-parse` precisam ser iguais: `origin/main`, o `main` local e o pai main do merge (`1d36483…`). Se `origin/main` avançou, pare. O merge é refeito sobre o novo main e revisado de novo. A migração já aplicada só continua valendo se `git -C $main diff --quiet <merge antigo> <merge novo> -- backend/database/drizzle` sair com código 0. Se sair diferente, chame o Arquiteto.
  - O `status` só pode mostrar `?? backend/tests/nero-audit-eval.live.test.ts`. Qualquer outra linha: pare.

```powershell
git -C $main merge --squash $merge
git -C $main commit -m "Feat: Pagamentos"
git -C $main diff --quiet $merge HEAD; $LASTEXITCODE
git -C $main rev-parse "$merge^{tree}" "HEAD^{tree}"
git -C $main status --porcelain
```

  - Sem `git add -A` e sem `commit -a`: o `merge --squash` já coloca no stage exatamente a árvore do merge, e o arquivo não rastreado fica fora.
  - Esperado: `$LASTEXITCODE` = `0`, as duas árvores iguais, e o `status` de novo só com `?? backend/tests/nero-audit-eval.live.test.ts`. Se algo divergir, não faça o push: pare e reporte.

```powershell
git -C $main push origin main
```

  - O repositório não tem `railway.json`, `railway.toml` nem workflow, e o build é `backend/Dockerfile`, que não migra. Se o push não disparar o deploy, faça o redeploy da API e do worker pelo fluxo atual do Railway.
  - Assim que os dois subirem, rode a conferência da janela no SQL Editor **com o papel `neondb_owner`**. Num papel sem a `_owner_definer`, `companies` volta vazia sob FORCE, e a conferência passaria sem ter conferido nada.

```sql
select current_user;
select count(*) as empresas from companies;
select c.id, c.trade_name, c.created_at from companies c
where not exists (select 1 from company_plans p where p.company_id = c.id);
```

  Esperado: `current_user = neondb_owner`; `empresas` maior ou igual ao N do Passo 3 (nunca 0); e o número de linhas da última consulta igual a `empresas - N` (normalmente 0). Papel diferente, `empresas` menor que N ou contagem que não bate: pare.

  Se vierem linhas (empresas criadas pelo código antigo entre o Passo 4 e o deploy), rode como `neondb_owner`, no SQL Editor, o mesmo backfill da 0084 restrito às que faltam. Pela E18, essas empresas são anteriores ao deploy e ficam Liberadas:

```sql
BEGIN;
WITH faltantes AS (
  SELECT c.account_id, c.id AS company_id, c.tax_id, a.owner_user_id,
         c.tax_id IS NOT NULL AND (
           EXISTS (SELECT 1 FROM company_plans p WHERE p.tax_id = c.tax_id AND p.state IN ('PENDING','ACTIVE','EXEMPT') AND NOT p.tax_id_exception)
           OR count(*) OVER (PARTITION BY c.tax_id) > 1) AS excecao
  FROM companies c JOIN accounts a ON a.id = c.account_id
  WHERE NOT EXISTS (SELECT 1 FROM company_plans p WHERE p.company_id = c.id)
), novos AS (
  INSERT INTO company_plans (account_id, company_id, tax_id, tax_id_exception, state, exempt_reason, created_by_user_id)
  SELECT account_id, company_id, tax_id, excecao, 'EXEMPT', 'Migração: empresa existente antes da cobrança', owner_user_id FROM faltantes
  RETURNING id, company_id, tax_id_exception
), eventos AS (
  INSERT INTO billing_plan_events (plan_id, event_type, actor, data)
  SELECT id, 'MIGRATED_EXEMPT', 'SQL', '{}'::jsonb FROM novos RETURNING plan_id
)
SELECT n.company_id, n.tax_id_exception FROM novos n;
COMMIT;
```

  Repita a conferência da janela: o mesmo `empresas` e nenhuma linha na última consulta. Linhas com `tax_id_exception = true` vão para o Pedro decidir, como os `NOTICE` do Passo 4. Rodar de novo não altera nada (idempotente pelo `NOT EXISTS`).
- [ ] **Passo 8, smoke da API** (com o pedido do Pedro, porque usa produção):
  - `GET https://api.gestaonf.com.br/health` responde 200;
  - uma conta existente entra e as empresas abrem sem aviso;
  - `GET /billing/plans` responde 503 `BILLING_DISABLED` (não crie empresa de teste em produção);
  - `POST /billing/checkout` responde 503 `BILLING_DISABLED`;
  - `POST /billing/asaas/webhook` sem token responde 401;
  - nos logs aparece `billing_webhook_auth_failed` sem o token;
  - logs da API e do worker sem `42501`, `rls_*` nem `rls_boot_check_failed` por 15 minutos.
- [ ] **Passo 9 [PEDRO]:** deploy do frontend na Vercel. Smoke: com uma conta que tem empresa, `/planos` e `/pagamento` abrem (`/pagamento` com o formulário e sem o card de erro); "Gerar Pix" mostra "Contratação indisponível no momento. Tente novamente mais tarde."; o menu "Planos e pagamento" aparece; o QR (data URL) passa pela CSP do `vercel.json`.
- [ ] **Passo 10 [PEDRO], Asaas de produção:**
  - chave Pix cadastrada na conta e saldo mínimo mantido: estorno sem saldo é recusado ("Saldo insuficiente.") e cada Pix recebido desconta tarifa (R$ 0,99 no sandbox);
  - webhook com a URL `https://api.gestaonf.com.br/billing/asaas/webhook`, o mesmo token, envio não sequencial e os eventos da Spec 8;
  - evento de teste do painel. A conferência é de leitura: `SELECT count(*) FROM billing_webhook_events WHERE state = 'PENDING'` aumenta (o worker está inativo).

### Tarefa 8.4: Ativação e piloto [SÓ COM PEDIDO EXPLÍCITO DO PEDRO]

- [ ] **Passo 1 [PEDRO], variáveis na API e no worker:**
  - `ASAAS_BASE_URL=https://api.asaas.com/v3`;
  - `ASAAS_API_KEY` (chave de produção, só no Railway);
  - `BILLING_ALERT_EMAIL`;
  - `BILLING_PIX_AUTOMATIC_ENABLED` conforme a Etapa 0;
  - `BILLING_ENABLED=true`.

  Depois, redeploy dos dois. Expected: a inbox acumulada é processada (os eventos de teste viram `IGNORED`) e os 4 workers registram atividade.
- [ ] **Passo 2 [PEDRO], piloto:** o Pedro contrata pela tela com um CNPJ real. **O valor é R$ 249**, porque o preço é constante no servidor (RN-01). O piloto de R$ 1 da Etapa 0 é só por script.
  - Conferir: QR, pagamento, "Empresa criada!", vencimento, "Meus planos" e o e-mail de alerta (envio real pelo Resend ainda não testado em produção).
  - Depois da conferência (decisão do Pedro em 10/12): estorno manual do pagamento no Asaas. Pela RN-28, o estorno desfaz a quitação e o plano volta à régua pelas datas. Em seguida, o Pedro roda `SELECT billing_set_exempt('<planId>', 'Piloto de produção');`. Confira que o plano fica Liberado, sem avisos, e que a empresa continua operacional.
- [ ] **Passo 2b [PEDRO], cobrança das empresas da pré-cobrança** (no mesmo dia, só depois do piloto aprovado; com a `MIGRATION_DATABASE_URL`, porque só o dono executa a função):
  1. Leitura: `SELECT count(*) AS total, count(*) FILTER (WHERE tax_id IS NULL) AS sem_cnpj FROM company_plans WHERE state = 'EXEMPT' AND exempt_reason = 'Cadastro antes da ativação da cobrança';`. Expected: `sem_cnpj = 0`.
  2. Conversão, numa única transação: `SELECT billing_end_exemption(id) FROM company_plans WHERE state = 'EXEMPT' AND exempt_reason = 'Cadastro antes da ativação da cobrança' ORDER BY created_at;`. Cada plano vira `ACTIVE`, Pix manual, vencendo hoje, e segue a régua (aviso em D, bloqueio em D+6).
  3. Conferência: a leitura do item 1 devolve `total = 0`. Repetir o item 2 não altera nada (idempotente).
  Se a flag precisar ser desligada depois deste passo, siga a 8.5. Sugestão: avisar esses clientes por e-mail antes da conversão.
- [ ] **Passo 3 [PEDRO], débito automático** (se ativo): autorizar no app do banco; a autorização fica `ACTIVE` e a forma passa a "Débito automático".
- [ ] **Passo 4, 48 h de observação** (leituras com pedido do Pedro): `billing_webhook_events` e `billing_effects` em `FAILED` = 0; alertas recebidos e tratados.

### Tarefa 8.5: Reversão

- **Parar a cobrança:** `BILLING_ENABLED=false` na API e no worker. Os predicados de acesso continuam valendo, então quem já está Bloqueado continua só leitura. Os planos convertidos no Passo 2b da 8.4 continuam vencendo pela data, sem meio de pagar enquanto a flag estiver desligada. Para uma pausa de mais de 5 dias, o Pedro decide entre religar a tempo ou reaplicar `billing_set_exempt` nesses planos. Religar a flag nunca repete a conversão.
- **Voltar o código:** o Pedro reverte o commit e faz o redeploy. As tabelas novas ficam, e nada é destrutivo.
- **Desastre na migration:** restaurar o branch do Passo 2 da 8.3.

## Auto-revisão

### Cobertura das regras de negócio

| RN | Tarefas (implementação; teste) |
|---|---|
| 01 | 4.1, 4.8; 4.8 temporário, 7.4 (texto) |
| 02 | 3.4, 3.6, 7.2 (gate), 7.5; 3.11 permanente, 7.8 E2E |
| 03 | 3.8 (`planSlotAccount`), 4.8 (`defaultPlansAccount`); 4.8 |
| 04 | 4.6 (cria a empresa), 4.8, 7.3; 4.6, 4.11, 7.8 |
| 05 | 3.1, 3.8 (vaga atômica); 3.11 concorrência permanente |
| 06 | 2.1 (índice único), 2.4 (exceção e duplicados), 4.8 (`TAX_ID_IN_USE`); 2.3, 4.8 |
| **06a** | 2.1 (CHECK CNPJ ou CPF), 2.4 (backfill com CPF), 4.2 (cliente com 11 ou 14 dígitos), 4.7 (`selfServiceTaxId` e `actions.reactivate`), 4.8 (só CNPJ, inclusive na reativação: `TAX_ID_SUPPORT_ONLY`), 7.2 e 7.4 (validação e ação na tela); 2.3, 4.8, 4.9 (mensalidade com CPF) |
| 07 | 3.1, 3.8 (`updateInTx`); 3.11 |
| 08 | 4.8 (`PENDING_LIMIT`), 5.1 (expiração em 7 dias); 4.8, 5.1 |
| 09 | 1.1, 4.6; 1.1, 4.6 |
| 10 | 1.2, 3.2, 3.3, 7.2; 3.3 equivalência permanente, 8.2 M4 a M7 |
| 11 | 4.6; 4.6, 8.2 M8 |
| 12 | 1.1, 4.5, 5.1; 4.5, 5.1, 8.2 M9 |
| 13 | 1.1 (`autoCancelAt`), 4.5; 4.5 |
| 14 | 4.7 (`payNowAllowed`), 4.9, 7.4; 4.9, 4.12 |
| 15 | 1.1, 4.11 (REFUSED), 5.1; 4.11, 5.1, 8.2 M14 |
| 16 | 4.9, 4.11, 7.4 (`debitDisabledByBank`); 4.11 |
| 17 | 1.1, 4.10, 7.4; 4.10, 8.2 M10 |
| 18 | 4.10, 7.4; 4.10 |
| 19 | 4.8 (reativação), 7.4 ("Contratar novo plano"); 4.8 |
| 20 | 2.4, 5.1, 1.2; 2.3, 5.1, 8.2 M13 |
| 21 | 2.4 (`billing_end_exemption`); 2.3, 8.2 |
| 22 | 2.4 (backfill), 8.3 Passo 5; 2.3 |
| 23 | 1.2, 3.2 a 3.9, 7.6; 3.11 e 6.2 permanentes, 7.8 |
| 24 | 1.2 (`noticeKind`), 4.7 (`billingBlock`), 7.2, 7.6; 7.2, 7.8 |
| 25 | 6.1; 6.2 permanente |
| 26 | 3.5, 6.1; 6.2 permanente |
| 27 | 4.6 (E2), 4.11 (efeito de estorno); 4.6, 4.11, 8.2 M11 |
| 28 | 4.11 (REFUNDED); 4.11, 8.4 Passo 2 |

Rastreio: a RN-06a foi acrescentada aos títulos das Tarefas 2.1, 2.4 e 4.8.

### Varredura de placeholders

Nenhum TODO, TBD, "a definir" ou "igual à Tarefa N" no Plan. Quatro pontos dependem legitimamente da Etapa 0 e não são placeholders:
- 2785: fuso de `paymentDate`, item 5;
- 3065: `start_date`, item 9;
- 3275: id da autorização no webhook, item 7;
- 3750: campo de fila interrompida, item 7.

Há também um ponto condicional à leitura do código: a 1698 (reconcile da NFS-e). O Revisor confere os cinco.

### Consistência de nomes, tipos e assinaturas

| Item | Situação |
|---|---|
| `now` como último argumento | `pay`, `getCharge`, `cancel`, `undoCancel`, `list`, `process`, `run` e `runOnce`: OK. **`checkout`: divergente** (E5) |
| `issueCharge(chargeId)` | Chamado na 4.9, 4.11 e 5.1, mas a 4.8 o chama de "interno" e nem a 4.11 nem a 5.1 injetam `BillingCheckoutService` (E7) |
| Serviços da Etapa 5 no módulo | `BillingSchedulerService` e `BillingReconcilerService` não estão em `providers`/`exports` do `BillingModule` (linhas 3528-3530), mas os workers da 5.2 os injetam (E6) |
| `version` no `PlanView` | Ausente na 4.7 e exigido por cancel e undo-cancel (E4, já anunciada na 7.1; segue o trecho exato) |
| `PlanRow.tax_id` | É `string \| null` na 4.7, mas `PlanView.taxId` está como `string` no frontend (E8) |
| Erros, decoradores e predicados | `CompanyReadOnlyException`, `BillingRequiredException`, `@Download`, `@ReadOnlySafe`, `companyOperational`, `assertCompaniesOperational` e `requireMembershipPolicy(..., mode)`: mesmos nomes da Etapa 3 à 6. OK |
| Spec 16 | A migration não roda na subida (E9) |

### Erratas aplicadas

As erratas E4 a E8 da auto-revisão já estão incorporadas nas tarefas (4.7, 4.8, 4.11, 4.12, 5.1, 7.1 e 7.4). A E9 corrigiu a Spec 16, item 1: a migration é manual e vem antes do deploy.

## Decisões para o Pedro (lista consolidada, Partes 3 a 5B)

### Comportamento

1. Uma NFS-e já pedida continua consultando o resultado mesmo com a empresa em só leitura.
2. **Confirmado pelo Pedro em 10/12 (alterado):** contratar com CPF nunca acontece pelo sistema, nem na reativação. Planos com CPF são exceções combinadas pelo Pedro e criadas por SQL. A reativação dessas empresas é recusada, e "Contratar novo plano" não aparece para elas. A mensalidade de um plano com CPF já existente segue normal.
3. O endereço que recebe avisos do Asaas funciona mesmo com a cobrança desligada; os avisos esperam na fila até a ativação.
4. Com a cobrança desligada, contratar mostra "indisponível" em vez de um erro genérico.
5. Uma ação do Nero confirmada depois que a empresa ficou só leitura é recusada na confirmação.
6. **Confirmado pelo Pedro em 10/12 (alterado):** todo plano sempre tem uma forma de pagamento, Pix manual ou débito automático (cartão no futuro). Ao liberar um plano com débito automático, a autorização é cancelada e a forma volta a Pix manual. Plano cancelado fica sempre em Pix manual.
7. As tarefas automáticas reservam cada item por 2 minutos, para dois servidores não fazerem o mesmo trabalho.
8. **Confirmado pelo Pedro em 10/12.** As funções de Liberado recusam casos inconsistentes: liberar um plano que ainda não tem empresa e tirar de Liberado um plano sem CNPJ ou CPF.
9. Um convite aceito para uma empresa que ficou só leitura continua vinculando a pessoa (sem mudança).
10. **Confirmado pelo Pedro em 10/12.** Um plano aguardando pagamento só leva para `/pagamento` quem ainda não tem empresa. Quem já tem empresas vê esse plano em "Meus planos". Com todas as empresas bloqueadas, o usuário vai para `/pagamento`.
11. Os avisos são decididos por empresa: a mesma pessoa pode ser titular numa conta e colaboradora em outra.
12. O modal de cobrança conta como visto ao abrir. Sair da conta faz os avisos dispensados voltarem.
13. O CNPJ é validado também na tela, para o erro aparecer antes do envio.
14. Um plano aguardando pagamento com o Pix vencido ganha "Gerar novo Pix" em "Meus planos".
15. **Confirmado pelo Pedro em 10/12.** Novo item "Planos e pagamento" no menu do usuário, como caminho para "Meus planos". Na faixa de só leitura, o titular ganha o link "Regularizar".
16. Implantação: a migration é aplicada à mão antes do código (E9).
17. **Confirmado pelo Pedro em 10/12:** o piloto em produção paga R$ 249 pela tela e depois é estornado no Asaas. Pela RN-28, o plano volta à régua, e em seguida o Pedro roda `billing_set_exempt` (8.4, Passo 2).
- **Q1, confirmado pelo Pedro em 10/12:** os testes de concorrência, equivalência e enforcement ficam permanentes.

### Textos de UI e mensagens (propostas, aguardando o Pedro)

18. Erros da API:
    - sem pagamento: "Regularize o pagamento para continuar.";
    - CNPJ de empresa com plano: texto da RN-07;
    - CNPJ diferente do plano: "O CNPJ precisa ser o mesmo do plano contratado.";
    - "Esta empresa já tem um plano vigente.";
    - "Esta solicitação já foi usada com outros dados.";
    - "Informe um CNPJ válido.";
    - reativação de empresa com CPF: "Para contratar o plano desta empresa, fale com a GestãoNF.";
    - "O plano mudou. Atualize a página e tente de novo.";
    - "Não é mais possível desfazer o cancelamento.";
    - "Este plano não pode ser cancelado.";
    - "Contratação indisponível no momento. Tente novamente mais tarde."
19. Nero, usuário travado: "O pagamento da sua conta não foi reconhecido. Regularize em gestaonf.com.br/pagamento." Para o colaborador, a mesma frase termina com "Fale com o responsável pela conta."
20. Painel do Pix: "Gerando o Pix…", "Pagamento confirmado!" (mensalidade e reativação) e "Este pagamento foi estornado por duplicidade."
21. Avisos: "Seu plano vence em 1 dia. Pague via Pix." (singular) e "Empresa X." abaixo de "Sua mensalidade vence hoje".
22. "Meus planos":
    - "Débito automático desligado pelo banco. O próximo Pix reativa a autorização.";
    - "Empresa sem nome", "Sem CNPJ", "Sem vencimento";
    - botões "Manter plano" e "Entendi".
23. Carregamento: "Carregando seus planos..." e "Não foi possível carregar seus planos."


