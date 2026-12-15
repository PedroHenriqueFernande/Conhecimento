# GestãoNF - Visão Consolidada Multiempresa - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec aprovada:** [[GestãoNF - Visão Consolidada Multiempresa - Spec]] · **Depende de:** [[GestãoNF - Foto da Empresa - Plan]] (executar só depois dele) · **Projeto:** [[GestãoNF]] · Repositório `C:\Users\pedro\Documents\GitHub\GestaoNF`

**Goal:** no Portal de Serviços, listar e somar pedidos de várias empresas (todas ou selecionadas), identificando a empresa de cada linha, sem mudar as escritas nem as demais telas.

**Architecture:** rota de leitura `GET /sales/overview` com `CompanyScopeGuard`, que resolve e autoriza as empresas no servidor a cada requisição (falha fechada); `SalesService` passa a ter uma regra única de filtro usada por `list` e `overview`, com contagem e soma numa consulta agregada. No frontend, um store em `sessionStorage` (`useCompanyScope`) guarda a visão múltipla só do Portal; `CompanyPicker` ganha modo múltiplo; `SalesPage` escolhe entre a lista por empresa (atual) e a consolidada.

**Tech Stack:** NestJS 12 + Fastify, Drizzle 0.45 + PostgreSQL, Zod 4, React 19 + TanStack Query 5.104.1, Vitest, Playwright 1.63.

---

## Regras de execução

- **Sem commits.** Nenhum agente executa `git commit`/`git add`. Cada "checkpoint" é uma verificação; as alterações ficam no working tree.
- **Pré-condição:** o Plan 1 (foto da empresa) concluído e aprovado no working tree (Task 0). Não desfazer nada dele.
- Comandos na raiz do repositório (verificados nos `package.json`):
  - teste backend de um arquivo: `cd backend && npm run test -- tests/<arquivo>.test.ts` (requer `npm run infra:up` e `DATABASE_URL` no `.env`; cada arquivo cria e apaga um banco isolado);
  - suíte backend: `cd backend && npm run test`; typecheck: `npm run backend:typecheck`, `npm run frontend:typecheck`, `npm run typecheck`;
  - build: `npm run frontend:build`; migration: não se aplica nesta entrega (Task 5 dispensou índice);
  - E2E (com `npm run frontend:dev` rodando na porta 3001): `npm run test:e2e -w frontend -- e2e/<arquivo>.spec.ts`; todos: `npm run frontend:test:e2e`.
- Os E2E usam **rotas simuladas** (`page.route('**:4030/**')`), como os specs existentes de `frontend/e2e`.

## Pendências da Spec resolvidas aqui

1. **EXPLAIN ANALYZE e critério do índice** (Task 5, decidido em 2026-11-16 após a medição): sonda com 10 empresas × 20.000 pedidos (200 mil linhas, teto generoso para "até cerca de 10 empresas"), 20 execuções por consulta. **Decisão: sem índice novo e sem consulta alternativa; `overview` usa a mesma consulta de itens de `list` (Spec 6.2 e 6.4).**
   - **Critério:** aceito se a p95 de cada consulta for ≤ 100 ms no teto, com a configuração padrão do PostgreSQL local.
   - **`Seq Scan` + top-N `Sort` é esperado.** O agregado do `summary` lê todas as linhas do escopo de qualquer forma e define o piso do endpoint, já que itens e agregado rodam em paralelo.
   - **Descartado:** o índice `(company_id, created_at desc, id desc)` sozinho, que não muda o plano consolidado (p95 de 61,7 → 59,4 ms).
   - **Descartado:** índice + top-N por empresa com `LATERAL`. Fica em 3 ms na primeira página sem filtro, mas chega a 210 ms com busca seletiva (contra 67 ms da consulta atual). O custo cresce com `offset` × empresas, e seria uma segunda consulta de itens fora da regra única.
   - **Escalonamento:** se alguma p95 passar de 100 ms, parar e devolver ao Arquiteto.
2. **Checkboxes e setas no `CompanyPicker`:** os checkboxes **não** recebem `.dropdown-item`. As setas percorrem só os itens de ação ("Ver todas", nome de cada empresa, "Ver selecionadas", "Gerenciar empresas"), e cada checkbox é alcançado por Tab/Shift+Tab (fica logo antes do botão da sua empresa) e marcado com Space. **Ajuste no `useDropdown` (decidido na revisão da Etapa 2):** só inputs de texto reservam ArrowUp/Home/End para o cursor, e uma seta a partir de um elemento que não é item (checkbox, busca) vai para o item seguinte ou anterior na ordem do painel. Para `UserMenu`, as ações rápidas e o `CompanyPicker` em seleção única, o comportamento é idêntico ao anterior.

## Desvio consciente da Spec (para o Revisor validar)

- Spec 7.1 descrevia `useCompanyScope` com `selectSingle(id)` que grava `gestaonf.companyId`. No Plan, o hook cuida **só da visão** (`selectAll`, `selectMany`, `clear`); a empresa ativa continua no estado do `SalesPage` (que já grava `gestaonf.companyId`). A "seleção única" do Portal é `chooseSingle(id) = scope.clear() + changeCompany(id)`. Motivo: evita duas fontes para a empresa ativa no Portal. Comportamento observável idêntico ao da Spec.

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/auth/company-scope.guard.ts` | Criar | Schema do escopo, resolução e autorização das empresas, `request.companyIds` |
| `backend/src/auth/access.guard.ts:11` | Modificar | `RequestContext.companyIds?: string[]` |
| `backend/src/sales/sales.schemas.ts` | Modificar | `listSalesOverviewSchema` |
| `backend/src/sales/sales.service.ts:160-182` | Modificar | `listConditions`, `listItems`, `overview` |
| `backend/src/sales/sales-overview.controller.ts` | Criar | `GET /sales/overview` |
| `backend/src/sales/sales.module.ts` | Modificar | Registrar o controller |
| `backend/tests/sales-overview.test.ts` | Criar | Integração (PostgreSQL isolado) |
| `backend/tests/sales-overview.explain.test.ts` | Criar e **remover** | Sonda temporária de desempenho (Task 5) |
| `frontend/src/api/client.ts` | Modificar | `SalesOverview`, `CompanyScopeParam`, `api.salesOverview` |
| `frontend/src/components/company-scope.ts` | Criar | Store da visão e `useCompanyScope` |
| `frontend/src/components/CompanyPicker.tsx`, `workspace-header.css` | Modificar | Modo múltiplo (sobre o estado do Plan 1) |
| `frontend/src/components/WorkspaceLayout.tsx:67-71` e uso do `CompanyPicker` | Modificar | Repassar `allowMultiple` e `scope` |
| `frontend/src/features/sales/SalesPage.tsx`, `sales.css` | Modificar | Consulta por escopo, total, empresa por linha, abrir/editar pela empresa da linha, Nova venda |
| `frontend/e2e/sales-overview.spec.ts` | Criar | E2E com rotas simuladas |

## Etapas para o ciclo Implementador → Revisor

| Etapa | Tarefas | Foco da revisão |
|---|---|---|
| 0. Pré-condição | 0 | Estado final do Plan 1 confirmado |
| 1. Backend | 1–6 | Isolamento entre empresas, falha fechada, regra única de filtro, soma exata, medição |
| 2. Frontend | 6b, 7–11 | Estado da visão, seletor acessível, cache e invalidação, escritas por empresa, demais telas intactas |
| Final | 12 | Critérios de aceite da Spec |

---

## Etapa 0 — Pré-condição

### Task 0: Confirmar o estado final do Plan 1

- [ ] **Step 1: Arquivos e contratos do Plan 1 presentes**

Run: `git status --short` e confirme a presença (novos ou modificados) de: `frontend/src/components/CompanyLogo.tsx`, `frontend/src/features/companies/CompanyLogoField.tsx`, `backend/src/companies/company-logo.service.ts`, `backend/src/companies/company-logo.controller.ts`, `backend/src/files/image-normalize.ts`.
Run: `git grep -n "export function CompanyLogo\|export function useCompanyLogoUrl\|COMPANY_LOGOS_KEY" -- frontend/src/components/CompanyLogo.tsx` → Expected: as três exportações.
Run: `git grep -n "logos/access" -- backend/src/companies` → Expected: rota `@Get('logos/access')`.
Run: `git grep -n "CompanyLogo" -- frontend/src/components/CompanyPicker.tsx` → Expected: `CompanyLogo` no badge do gatilho e em cada opção.
Run: `git grep -n "logoId" -- frontend/src/api/client.ts` → Expected: `logoId: string | null` em `Company`.

- [ ] **Step 2: Suítes do Plan 1 verdes**

Run: `cd backend && npm run test -- tests/company-logo.test.ts` → Expected: PASS.
Run: `npm run typecheck` → Expected: sem erros.

- [ ] **Step 3: Checkpoint**: se algo faltar ou falhar, **parar** e informar a sessão principal (o Plan 1 não terminou). Não começar a Etapa 1.

---

## Etapa 1 — Backend

### Task 1: Harness de integração e caracterização de `GET /sales`

**Files:**
- Create: `backend/tests/sales-overview.test.ts`

- [ ] **Step 1: Criar o harness**

```ts
import 'reflect-metadata';
import { testAccount } from './account-fixture.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Global, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { SignJWT } from 'jose';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { DatabaseService } from '../src/database/database.module.js';
import { SalesModule } from '../src/sales/sales.module.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_overview_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const secret = 'sales-overview-isolated-test-secret-with-32-chars-min';
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>;
let app: NestFastifyApplication;
// U: membro ativo de A (conta 1) e B (conta 2); vínculo INATIVO em C; membro de E (conta suspensa); sem vínculo com D.
let user: string, companyA: string, companyB: string, companyC: string, companyD: string, companyE: string, customerA: string, customerB: string;
@Global() @Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] }) class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, SalesModule] }) class TestAppModule {}

async function http(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, companyId?: string, userId = user) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime('5m').sign(new TextEncoder().encode(secret));
  return app.inject({ method, url, headers: { authorization: `Bearer ${token}`, ...(companyId ? { 'x-company-id': companyId } : {}) } });
}
type SeedStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELED';
async function seedSale(companyId: string, customerId: string, values: { orderCode: string; status?: SeedStatus; total?: string; createdAt?: Date; customerName?: string; workOrderNumber?: string }) {
  const status = values.status ?? 'CONFIRMED', total = values.total ?? '100.00', at = values.createdAt ?? new Date();
  const [row] = await db.insert(s.sales).values({ companyId, customerId, orderCode: values.orderCode, customerKindSnapshot: 'PF', customerNameSnapshot: values.customerName ?? 'Cliente',
    status, soldOn: '2026-11-10', subtotalAmount: total, discountAmount: '0.00', totalAmount: total, createdByUserId: user, idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64),
    workOrderNumber: values.workOrderNumber ?? null, confirmedAt: status === 'CONFIRMED' ? at : null, canceledAt: status === 'CANCELED' ? at : null, createdAt: at, updatedAt: at }).returning();
  return row;
}
const codes = (body: { items: { orderCode: string }[] }) => body.items.map(i => i.orderCode);

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  for (const migration of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of migration.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
  vi.stubEnv('JWT_SECRET', secret); vi.stubEnv('R2_ENABLED', 'false');
  app = await NestFactory.create<NestFastifyApplication>(TestAppModule, new FastifyAdapter(), { logger: false });
  await app.register(cookie); await app.init(); await app.getHttpAdapter().getInstance().ready();
}, 60_000);
beforeEach(async () => {
  const users = await db.insert(s.users).values(['Usuário', 'Dono B', 'Outro', 'Dono E'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning();
  const [u, x, o, y] = users.map(row => row.id); user = u;
  const [accU, accX, accO, accY] = [await testAccount(db, u), await testAccount(db, x), await testAccount(db, o), await testAccount(db, y)];
  [companyA, companyC, companyB, companyD, companyE] = (await db.insert(s.companies).values([
    { accountId: accU, name: 'Alfa' }, { accountId: accU, name: 'Cinza' }, { accountId: accX, name: 'Beta' }, { accountId: accO, name: 'Delta' }, { accountId: accY, name: 'Épsilon' },
  ]).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([
    { companyId: companyA, userId: u, role: 'OWNER' }, { companyId: companyC, userId: u, role: 'COLLABORATOR', status: 'INACTIVE' },
    { companyId: companyB, userId: x, role: 'OWNER' }, { companyId: companyB, userId: u, role: 'COLLABORATOR' },
    { companyId: companyD, userId: o, role: 'OWNER' }, { companyId: companyE, userId: y, role: 'OWNER' }, { companyId: companyE, userId: u, role: 'COLLABORATOR' },
  ]);
  await db.update(s.accounts).set({ status: 'SUSPENDED' }).where(eq(s.accounts.id, accY));
  [customerA, customerB] = (await db.insert(s.customers).values([{ companyId: companyA, kind: 'PF', name: 'Cliente A' }, { companyId: companyB, kind: 'PF', name: 'Cliente B' }]).returning()).map(c => c.id);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (app) await app.close(); if (client) await client.end();
  if (admin) { if (!/^gestaonf_overview_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido'); await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin.end(); }
  vi.unstubAllEnvs();
});
```

Se o boot do `SalesModule` exigir outras variáveis (por exemplo, do `FiscalModule`), copie-as do `beforeAll` de `backend/tests/files.test.ts`, que já sobe o mesmo módulo. Se `accounts.status` não aceitar `'SUSPENDED'`, use outro status inativo aceito pelo CHECK da tabela e registre.

- [ ] **Step 2: Testes de caracterização da listagem atual**

```ts
describe('GET /sales (caracterização antes da extração)', () => {
  it('filtra por status e busca, pagina e ordena por created_at desc', async () => {
    const base = Date.parse('2026-11-01T12:00:00Z');
    for (let i = 0; i < 5; i++) await seedSale(companyA, customerA, { orderCode: `1000${i}`, createdAt: new Date(base + i * 60_000),
      status: i === 4 ? 'CANCELED' : i === 3 ? 'DRAFT' : 'CONFIRMED', customerName: i === 1 ? 'Maria Souza' : 'Cliente', workOrderNumber: i === 2 ? 'OS-77' : undefined });
    const all = (await http('GET', '/sales?limit=10', companyA)).json();
    expect(all.total).toBe(5);
    expect(codes(all)).toEqual(['10004', '10003', '10002', '10001', '10000']);
    expect(all.items[0]).toHaveProperty('createdByUserName', 'Usuário');
    expect(all.items[0]).toHaveProperty('companyId', companyA);
    for (const field of ['idempotencyKey', 'requestHash']) expect(all.items[0]).not.toHaveProperty(field);
    const page = (await http('GET', '/sales?limit=2&offset=2', companyA)).json();
    expect([codes(page), page.total, page.limit, page.offset]).toEqual([['10002', '10001'], 5, 2, 2]);
    expect((await http('GET', '/sales?status=CONFIRMED', companyA)).json().total).toBe(3);
    expect(codes((await http('GET', '/sales?status=DRAFT', companyA)).json())).toEqual(['10003']);
    expect(codes((await http('GET', '/sales?search=10001', companyA)).json())).toEqual(['10001']);
    expect(codes((await http('GET', '/sales?search=OS-7', companyA)).json())).toEqual(['10002']);
    expect(codes((await http('GET', '/sales?search=maria', companyA)).json())).toEqual(['10001']);
  });
  it('desempata created_at igual pelo id desc', async () => {
    const at = new Date('2026-11-02T12:00:00Z');
    const rows = [await seedSale(companyA, customerA, { orderCode: '20001', createdAt: at }), await seedSale(companyA, customerA, { orderCode: '20002', createdAt: at }), await seedSale(companyA, customerA, { orderCode: '20003', createdAt: at })];
    const expected = rows.map(r => r.id).sort().reverse();
    expect((await http('GET', '/sales', companyA)).json().items.map((i: { id: string }) => i.id)).toEqual(expected);
  });
});
```

- [ ] **Step 3: Rodar (caracterização: deve passar contra o código atual)**

Run: `cd backend && npm run test -- tests/sales-overview.test.ts`
Expected: 2 PASS. Se falhar, ajuste o **teste** para descrever o comportamento atual (nunca o serviço) e registre o motivo.

- [ ] **Step 4: Checkpoint**: só o novo arquivo de teste foi criado.

### Task 2: Extrair a regra única de filtro (refatoração sem mudança de comportamento)

**Files:**
- Modify: `backend/src/sales/sales.service.ts:160-182`

- [ ] **Step 1: Substituir `list` por `listConditions` + `listItems` + `list`**

```ts
  /** Regra única de filtro da listagem de pedidos (por empresa e consolidada). */
  private listConditions(companyIds: string[], input: { status: ListSalesInput['status']; search?: string; customerId?: string; from?: string; to?: string }, options?: { createdByUserId?: string }) {
    const conditions: SQL[] = [companyIds.length === 1 ? eq(sales.companyId, companyIds[0]) : inArray(sales.companyId, companyIds)];
    if (options?.createdByUserId) conditions.push(eq(sales.createdByUserId, options.createdByUserId));
    if (input.status !== 'ALL') conditions.push(eq(sales.status, input.status));
    if (input.customerId) conditions.push(eq(sales.customerId, input.customerId));
    if (input.from) conditions.push(gte(sales.soldOn, input.from));
    if (input.to) conditions.push(lte(sales.soldOn, input.to));
    if (input.search) {
      const escaped = input.search.replace(/[\%_]/g, '\$&');
      conditions.push(or(eq(sales.orderCode, input.search), ilike(sales.workOrderNumber, `%${escaped}%`), ilike(sales.customerNameSnapshot, `%${escaped}%`))!);
    }
    return and(...conditions)!;
  }

  private async listItems(where: SQL, limit: number, offset: number) {
    const rows = await this.database.db.select({ sale: sales, createdByUserName: users.name }).from(sales)
      .innerJoin(users, eq(sales.createdByUserId, users.id))
      .where(where).orderBy(desc(sales.createdAt), desc(sales.id)).limit(limit).offset(offset);
    return rows.map(({ sale, createdByUserName }) => {
      const { idempotencyKey: _key, requestHash: _hash, ...publicSale } = sale;
      return { ...publicSale, createdByUserName };
    });
  }

  async list(companyId: string, input: ListSalesInput, options?: { createdByUserId?: string }) {
    const where = this.listConditions([companyId], input, options);
    const [items, [total]] = await Promise.all([this.listItems(where, input.limit, input.offset), this.database.db.select({ count: count() }).from(sales).where(where)]);
    return { items, total: total.count, limit: input.limit, offset: input.offset };
  }
```

Acrescente `inArray` ao import de `drizzle-orm` se ainda não estiver.

- [ ] **Step 2: Rodar**

Run: `cd backend && npm run test -- tests/sales-overview.test.ts` → Expected: 2 PASS (sem mudança).
Run: `cd backend && npm run test -- tests/files.test.ts` → Expected: PASS (usa vendas).
Run: `npm run backend:typecheck` → Expected: sem erros.

- [ ] **Step 3: Checkpoint**: `git diff backend/src/sales/sales.service.ts` mostra só a extração.

### Task 3: `CompanyScopeGuard` e `GET /sales/overview` (itens e autorização)

**Files:**
- Create: `backend/src/auth/company-scope.guard.ts`
- Modify: `backend/src/auth/access.guard.ts:11`
- Modify: `backend/src/sales/sales.schemas.ts` (após `listSalesSchema`)
- Modify: `backend/src/sales/sales.service.ts` (novo método `overview`)
- Create: `backend/src/sales/sales-overview.controller.ts`
- Modify: `backend/src/sales/sales.module.ts`
- Modify: `backend/tests/sales-overview.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
describe('GET /sales/overview: escopo e isolamento', () => {
  beforeEach(async () => {
    await seedSale(companyA, customerA, { orderCode: '14872', createdAt: new Date('2026-11-03T10:00:00Z') });
    await seedSale(companyB, customerB, { orderCode: '14872', createdAt: new Date('2026-11-03T11:00:00Z') });
  });
  it('all devolve só empresas com vínculo ativo e contratação disponível', async () => {
    const res = await http('GET', '/sales/overview?companies=all');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    const body = res.json();
    expect(body.companyIds).toEqual([companyA, companyB].sort());
    expect(body.items.map((i: { companyId: string }) => i.companyId)).toEqual([companyB, companyA]);
    expect(body.total).toBe(2);
    for (const field of ['idempotencyKey', 'requestHash']) expect(body.items[0]).not.toHaveProperty(field);
  });
  it('companyIds com empresa não autorizada dá 403 sem dados', async () => {
    for (const ids of [[companyA, companyD], [companyA, companyC], [companyA, companyE]]) {
      const res = await http('GET', `/sales/overview?companyIds=${ids.join(',')}`);
      expect(res.statusCode).toBe(403);
      expect(res.json()).not.toHaveProperty('items');
    }
    expect((await http('GET', `/sales/overview?companyIds=${companyA},${companyB}`)).statusCode).toBe(200);
  });
  it('revalida a cada requisição', async () => {
    await db.update(s.companyUsers).set({ status: 'INACTIVE' }).where(and(eq(s.companyUsers.companyId, companyB), eq(s.companyUsers.userId, user)));
    expect((await http('GET', '/sales/overview?companies=all')).json().companyIds).toEqual([companyA]);
    expect((await http('GET', `/sales/overview?companyIds=${companyA},${companyB}`)).statusCode).toBe(403);
  });
  it('usuário sem empresas disponíveis recebe 403 em all', async () => {
    const [lonely] = await db.insert(s.users).values({ name: 'Sem empresa', email: `${randomUUID()}@example.test` }).returning();
    expect((await http('GET', '/sales/overview?companies=all', undefined, lonely.id)).statusCode).toBe(403);
  });
  it('recusa entrada inválida com 400', async () => {
    const ids51 = Array.from({ length: 51 }, () => randomUUID()).join(',');
    for (const query of ['', `companies=all&companyIds=${companyA}`, 'companies=some', 'companyIds=x', `companyIds=${companyA},${companyA}`, `companyIds=${ids51}`, 'companies=all&customerId=' + randomUUID(), 'companies=all&foo=1', 'companies=all&limit=101'])
      expect((await http('GET', `/sales/overview?${query}`)).statusCode, query).toBe(400);
  });
  it('all acima de 50 empresas dá 400', async () => {
    const [extraOwner] = await db.insert(s.users).values({ name: 'Dono extra', email: `${randomUUID()}@example.test` }).returning();
    const accountId = await testAccount(db, extraOwner.id);
    const many = await db.insert(s.companies).values(Array.from({ length: 49 }, (_, i) => ({ accountId, name: `Extra ${i}` }))).returning();
    await db.insert(s.companyUsers).values(many.map(c => ({ companyId: c.id, userId: user, role: 'OWNER' })));
    expect((await http('GET', '/sales/overview?companies=all')).statusCode).toBe(400);
  });
  it('é somente leitura e não conflita com GET /sales/:id', async () => {
    expect([404, 405]).toContain((await http('POST', '/sales/overview?companies=all')).statusCode);
    expect([404, 405]).toContain((await http('DELETE', '/sales/overview?companies=all')).statusCode);
    expect((await app.inject({ method: 'GET', url: '/sales/overview?companies=all' })).statusCode).toBe(401);
  });
  it('mesmo nº em empresas diferentes aparece duas vezes na busca', async () => {
    expect(codes((await http('GET', '/sales/overview?companies=all&search=14872')).json())).toEqual(['14872', '14872']);
  });
  it('com uma empresa, traz os mesmos itens de GET /sales', async () => {
    const single = (await http('GET', '/sales?limit=10', companyA)).json();
    const overview = (await http('GET', `/sales/overview?companyIds=${companyA}&limit=10`)).json();
    expect(overview.items).toEqual(single.items);
    expect(overview.total).toBe(single.total);
  });
});
```

O teste "acima de 50" cria 49 empresas extras: com A, B e as 49, `all` resolve 51 (E e C ficam fora).

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npm run test -- tests/sales-overview.test.ts`
Expected: os 2 testes da Task 1 PASS; os novos FAIL (a rota cai em `GET /sales/:id` e responde 403 por falta de `X-Company-Id`, ou 404).

- [ ] **Step 3: `RequestContext`**

Em `backend/src/auth/access.guard.ts:11`:

```ts
export type RequestContext = FastifyRequest & { userId?: string; companyId?: string; companyIds?: string[] };
```

- [ ] **Step 4: Criar `backend/src/auth/company-scope.guard.ts`**

```ts
import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { companies, companyUsers } from '@gestaonf/database/schema';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { companyAvailable } from '../accounts/account-policy.js';
import { parseInput } from '../common/validate.js';
import { DatabaseService } from '../database/database.module.js';
import type { RequestContext } from './access.guard.js';

export const MAX_SCOPE_COMPANIES = 50;
const companyIdsSchema = z.string().transform(value => value.split(','))
  .pipe(z.array(z.uuid()).min(1).max(MAX_SCOPE_COMPANIES, `Selecione até ${MAX_SCOPE_COMPANIES} empresas`))
  .refine(ids => new Set(ids).size === ids.length, 'Empresas repetidas');
/** Escopo de leitura consolidada: exatamente um entre `companies=all` e `companyIds=a,b`. */
export const companyScopeSchema = z.union([z.strictObject({ companies: z.literal('all') }), z.strictObject({ companyIds: companyIdsSchema })]);

/**
 * Resolve e autoriza no servidor, a cada requisição, as empresas de uma leitura consolidada.
 * Falha fechada: qualquer empresa pedida sem vínculo ativo e contratação disponível gera 403.
 * Somente para rotas GET; escritas continuam com CompanyGuard (uma empresa por requisição).
 */
@Injectable()
export class CompanyScopeGuard implements CanActivate {
  private readonly logger = new Logger(CompanyScopeGuard.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<RequestContext>();
    const query = (request.query ?? {}) as Record<string, unknown>;
    const scope = parseInput(companyScopeSchema, Object.fromEntries(['companies', 'companyIds'].filter(key => key in query).map(key => [key, query[key]])));
    const requested = 'companyIds' in scope ? scope.companyIds : null;
    const rows = await this.database.db.select({ companyId: companyUsers.companyId }).from(companyUsers)
      .innerJoin(companies, eq(companies.id, companyUsers.companyId))
      .where(and(eq(companyUsers.userId, request.userId!), eq(companyUsers.status, 'ACTIVE'), eq(companies.status, 'ACTIVE'), companyAvailable(companies.id),
        ...(requested ? [inArray(companyUsers.companyId, requested)] : [])));
    const ids = rows.map(row => row.companyId).sort();
    if (requested ? ids.length !== requested.length : ids.length === 0) {
      this.logger.warn({ event: 'sales_overview_scope_denied', userId: request.userId, mode: requested ? 'ids' : 'all', requested: requested?.length ?? null, authorized: ids.length });
      throw new ForbiddenException('Sem acesso a uma ou mais empresas selecionadas');
    }
    if (ids.length > MAX_SCOPE_COMPANIES) {
      this.logger.warn({ event: 'sales_overview_scope_too_large', userId: request.userId, authorized: ids.length });
      throw new BadRequestException(`Selecione até ${MAX_SCOPE_COMPANIES} empresas`);
    }
    request.companyIds = ids;
    return true;
  }
}
```

O evento `sales_overview_scope_*` usa o nome da primeira rota consumidora; quando o Financeiro (fase 2) reutilizar o guard, renomear para `company_scope_*` na Spec da fase 2.

- [ ] **Step 5: Schema da rota**, em `backend/src/sales/sales.schemas.ts` após `listSalesSchema`:

```ts
// A validação do escopo (companies/companyIds) é do CompanyScopeGuard; aqui só se aceitam as chaves.
export const listSalesOverviewSchema = z.strictObject({
  companies: z.string().optional(),
  companyIds: z.string().optional(),
  limit: listSalesSchema.shape.limit,
  offset: listSalesSchema.shape.offset,
  status: listSalesSchema.shape.status,
  search: listSalesSchema.shape.search,
});
export type ListSalesOverviewInput = z.output<typeof listSalesOverviewSchema>;
```

- [ ] **Step 6: Método `overview`** em `sales.service.ts` (após `list`):

```ts
  async overview(companyIds: string[], input: ListSalesOverviewInput) {
    const where = this.listConditions(companyIds, input);
    const [items, [total]] = await Promise.all([this.listItems(where, input.limit, input.offset), this.database.db.select({ count: count() }).from(sales).where(where)]);
    return { items, total: total.count, limit: input.limit, offset: input.offset, companyIds };
  }
```

(Importe `ListSalesOverviewInput` de `./sales.schemas.js`.)

- [ ] **Step 7: Criar `backend/src/sales/sales-overview.controller.ts`**

```ts
import { Controller, Get, Inject, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { AccessGuard, type RequestContext } from '../auth/access.guard.js';
import { CompanyScopeGuard } from '../auth/company-scope.guard.js';
import { parseInput } from '../common/validate.js';
import { listSalesOverviewSchema } from './sales.schemas.js';
import { SalesService } from './sales.service.js';

@ApiTags('Portal de Serviços') @ApiBearerAuth()
@UseGuards(AccessGuard, CompanyScopeGuard)
@Controller('sales/overview')
export class SalesOverviewController {
  constructor(@Inject(SalesService) private readonly service: SalesService) {}
  @Get()
  @ApiOperation({ summary: 'Lista consolidada (somente leitura) de pedidos de várias empresas, com total somado' })
  @ApiQuery({ name: 'companies', required: false, enum: ['all'] })
  @ApiQuery({ name: 'companyIds', required: false, description: 'UUIDs separados por vírgula (até 50)' })
  list(@Req() request: RequestContext, @Query() query: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header('Cache-Control', 'private, no-store');
    return this.service.overview(request.companyIds!, parseInput(listSalesOverviewSchema, query ?? {}));
  }
}
```

- [ ] **Step 8: Registrar** em `backend/src/sales/sales.module.ts`: `controllers: [SalesOverviewController, SalesController]` (com o import). A rota estática `sales/overview` tem precedência sobre `sales/:id` no roteador do Fastify; o teste "não conflita" confirma.

- [ ] **Step 9: Rodar**

Run: `cd backend && npm run test -- tests/sales-overview.test.ts` → Expected: 11 PASS.
Run: `npm run backend:typecheck` → Expected: sem erros.

- [ ] **Step 10: Checkpoint**: o serviço não lê `companies`/`companyIds` da query; só `request.companyIds`.

### Task 4: Total somado e ordenação entre empresas

**Files:**
- Modify: `backend/src/sales/sales.service.ts` (`overview`)
- Modify: `backend/tests/sales-overview.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
describe('GET /sales/overview: total e paginação', () => {
  const sum = async (query: string) => (await http('GET', `/sales/overview?companies=all${query}`)).json();
  it('soma exata em centavos, sem cancelados em Todos', async () => {
    await seedSale(companyA, customerA, { orderCode: '30001', total: '0.10' });
    await seedSale(companyB, customerB, { orderCode: '30002', total: '0.20' });
    await seedSale(companyA, customerA, { orderCode: '30003', total: '1234.56' });
    await seedSale(companyB, customerB, { orderCode: '30004', total: '999.00', status: 'CANCELED' });
    await seedSale(companyA, customerA, { orderCode: '30005', total: '50.00', status: 'DRAFT', customerName: 'Rascunho Ltda' });
    expect((await sum('')).summary).toEqual({ amount: '1284.86', excludesCanceled: true });
    expect((await sum('')).total).toBe(5);
    expect((await sum('&status=CONFIRMED')).summary).toEqual({ amount: '1234.86', excludesCanceled: false });
    expect((await sum('&status=CANCELED')).summary.amount).toBe('999.00');
    expect((await sum('&status=DRAFT')).summary.amount).toBe('50.00');
    expect((await sum('&search=rascunho')).summary.amount).toBe('50.00');
    expect((await sum('&search=nada-encontrado')).summary).toEqual({ amount: '0.00', excludesCanceled: true });
  });
  it('ordem estável entre empresas e total igual em todas as páginas', async () => {
    const at = new Date('2026-11-04T12:00:00Z');
    const rows = [];
    for (let i = 0; i < 6; i++) rows.push(await seedSale(i % 2 ? companyB : companyA, i % 2 ? customerB : customerA, { orderCode: `4000${i}`, createdAt: at, total: '10.00' }));
    const expected = rows.map(r => r.id).sort().reverse();
    const pages = await Promise.all([0, 2, 4].map(offset => sum(`&limit=2&offset=${offset}`)));
    expect(pages.flatMap(p => p.items.map((i: { id: string }) => i.id))).toEqual(expected);
    for (const p of pages) { expect(p.total).toBe(6); expect(p.summary.amount).toBe('60.00'); }
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npm run test -- tests/sales-overview.test.ts`
Expected: FAIL em `summary` (`undefined`).

- [ ] **Step 3: Implementar o agregado** (substitui o corpo de `overview`):

```ts
  async overview(companyIds: string[], input: ListSalesOverviewInput) {
    const where = this.listConditions(companyIds, input);
    const includeCanceled = input.status !== 'ALL';
    // Soma em numeric (exata): todas as parcelas têm escala 2; o texto volta como "1234.56", igual aos demais valores da API.
    const [items, [aggregate]] = await Promise.all([
      this.listItems(where, input.limit, input.offset),
      this.database.db.select({
        total: sql<number>`count(*)::int`,
        amount: sql<string>`coalesce(sum(${sales.totalAmount}) filter (where ${includeCanceled}::boolean or ${sales.status} <> 'CANCELED'), 0)::numeric(17,2)::text`,
      }).from(sales).where(where),
    ]);
    return { items, total: aggregate.total, limit: input.limit, offset: input.offset, summary: { amount: aggregate.amount, excludesCanceled: !includeCanceled }, companyIds };
  }
```

(Acrescente `sql` ao import de `drizzle-orm` se faltar.)

- [ ] **Step 4: Rodar**

Run: `cd backend && npm run test -- tests/sales-overview.test.ts` → Expected: 13 PASS.

- [ ] **Step 5: Checkpoint**: `GET /sales` (por empresa) não ganhou `summary` (contrato inalterado: teste de caracterização verde).

### Task 5: Medição com EXPLAIN ANALYZE e decisão do índice

**Files:**
- Create (temporário): `backend/tests/sales-overview.explain.test.ts`; **remover ao final da task**
- Sem mudança em `backend/database/src/schema.ts` e sem migration (decisão no Step 3)

- [ ] **Step 1: Criar a sonda** (reutiliza o arranjo de banco isolado; não sobe o Nest)

```ts
import { afterAll, beforeAll, expect, it } from 'vitest';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { readMigrationFiles } from 'drizzle-orm/migrator';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_explain_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>;
const COMPANIES = 10, PER_COMPANY = 20_000, RUNS = 20;

beforeAll(async () => {
  const databaseUrl = process.env.DATABASE_URL!;
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 2, onnotice: () => {} });
  for (const migration of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of migration.sql) await client.unsafe(statement);
  await client.unsafe(`
    insert into users (id, name, email) values ('00000000-0000-4000-8000-000000000001', 'Sonda', 'sonda@example.test');
    insert into accounts (id, owner_user_id, name, status, request_key, request_hash) values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Conta', 'ACTIVE', gen_random_uuid()::text, repeat('0', 64));
    insert into account_subscriptions (account_id, status, source) values ('00000000-0000-4000-8000-000000000002', 'ACTIVE', 'LEGACY_DEV');
    insert into companies (id, account_id, name) select ('00000000-0000-4000-8001-' || lpad(g::text, 12, '0'))::uuid, '00000000-0000-4000-8000-000000000002', 'Empresa ' || g from generate_series(1, ${COMPANIES}) g;
    insert into company_users (company_id, user_id, role) select id, '00000000-0000-4000-8000-000000000001', 'OWNER' from companies;
    insert into customers (id, company_id, kind, name) select gen_random_uuid(), id, 'PF', 'Cliente' from companies;
    insert into sales (company_id, customer_id, order_code, customer_kind_snapshot, customer_name_snapshot, status, sold_on, subtotal_amount, discount_amount, total_amount,
      created_by_user_id, idempotency_key, request_hash, confirmed_at, canceled_at, created_at, updated_at)
    select c.id, cu.id, lpad(g::text, 5, '0'), 'PF', 'Cliente ' || (g % 500),
      case when g % 10 = 0 then 'CANCELED' when g % 7 = 0 then 'DRAFT' else 'CONFIRMED' end, date '2026-01-01' + (g % 300), 100.00, 0, 100.00,
      '00000000-0000-4000-8000-000000000001', gen_random_uuid(), repeat('a', 64),
      case when g % 10 <> 0 and g % 7 <> 0 then now() end, case when g % 10 = 0 then now() end, now() - (g || ' minutes')::interval, now()
    from companies c join customers cu on cu.company_id = c.id cross join generate_series(1, ${PER_COMPANY}) g;
    analyze sales;`);
}, 600_000);
afterAll(async () => { await client?.end(); await admin?.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin?.end(); });

const ids = () => client.unsafe(`select array_agg(id order by id) as ids from companies`).then(r => r[0].ids as string[]);
async function measure(label: string, text: string, params: unknown[]) {
  const plan = await client.unsafe(`explain (analyze, buffers) ${text}`, params as never[]);
  const times: number[] = [];
  for (let i = 0; i < RUNS; i++) { const t = performance.now(); await client.unsafe(text, params as never[]); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  console.info(['', `=== ${label} | p50 ${times[RUNS / 2].toFixed(1)} ms | p95 ${times[Math.floor(RUNS * 0.95)].toFixed(1)} ms`, ...plan.map(r => r['QUERY PLAN'])].join(String.fromCharCode(10)));
}

it('mede itens e agregado (todas as empresas, uma empresa, com busca)', async () => {
  const all = await ids();
  console.info('INDEXES', (await client.unsafe(`select indexname from pg_indexes where tablename = 'sales'`)).map(r => r.indexname).join(', '));
  const items = `select s.*, u.name from sales s join users u on u.id = s.created_by_user_id where s.company_id = any($1::uuid[]) %F order by s.created_at desc, s.id desc limit 20 offset 0`;
  const agg = `select count(*)::int, coalesce(sum(total_amount) filter (where status <> 'CANCELED'), 0)::numeric(17,2)::text from sales s where s.company_id = any($1::uuid[]) %F`;
  const search = `and (s.order_code = $2 or s.work_order_number ilike $3 or s.customer_name_snapshot ilike $3)`;
  await measure('itens, todas, Todos', items.replace('%F', ''), [all]);
  await measure('agregado, todas, Todos', agg.replace('%F', ''), [all]);
  await measure('itens, todas, busca', items.replace('%F', search), [all, '00042', '%cliente 42%']);
  await measure('agregado, todas, busca', agg.replace('%F', search), [all, '00042', '%cliente 42%']);
  await measure('itens, uma empresa (GET /sales)', items.replace('%F', ''), [[all[0]]]);
  expect(all).toHaveLength(COMPANIES);
}, 600_000);
```

O SQL da sonda reproduz o que o Drizzle gera em `listConditions`/`listItems`/`overview`. Com 20 execuções, a "p95" é o maior tempo. Se as colunas obrigatórias de `accounts` ou `customers` divergirem, ajuste o seed pelo `account-fixture.ts` e pelo schema, sem mudar as consultas medidas.

- [ ] **Step 2: Rodar e registrar**

Run: `cd backend && npm run test -- tests/sales-overview.explain.test.ts`
Expected: PASS; `INDEXES` sem `sales_company_created_id_idx`; 5 blocos (p50, p95 e plano). Copie os 5 blocos para a entrega ao Revisor.

Resultado registrado em 2026-11-16 (PostgreSQL local, paralelismo padrão). Reexecute só se `listConditions`, `listItems` ou `overview` mudarem.

| Consulta | p50 | p95 | Plano |
|---|---|---|---|
| itens, todas, Todos | 48,5 | 61,7 | Parallel Seq Scan + top-N heapsort |
| agregado, todas, Todos | 20,2 | 23,6 | Parallel Seq Scan |
| itens, todas, busca | 37,4 | 49,7 | Parallel Seq Scan + top-N heapsort |
| agregado, todas, busca | 39,0 | 50,1 | Parallel Seq Scan |
| itens, uma empresa | 16,7 | 18,4 | Bitmap Heap Scan + top-N heapsort |

Informativo, com paralelismo desligado (simula uma instância de 1 vCPU): itens Todos p95 164; agregado Todos 54; itens busca 196; agregado busca 102 (ms).

- [ ] **Step 3: Aplicar o critério**
- **Aceito sem índice** se a p95 de cada uma das 5 consultas for ≤ 100 ms. O `Seq Scan` com top-N `Sort` é esperado: o agregado do `summary` lê todas as linhas do escopo de qualquer forma e é o piso do endpoint. Itens e agregado rodam em paralelo, e nenhum índice reduz o agregado. Resultado de 2026-11-16: **aceito, índice dispensado** (maior p95: 61,7 ms).
- **Não criar** índice nem consulta `LATERAL` por conta própria. O índice `(company_id, created_at desc, id desc)` sozinho não muda o plano consolidado. Com o índice, o `LATERAL` sobe para p95 de 210 ms numa busca seletiva, contra 67 ms da consulta atual, e cresce com `offset` × empresas.
- **Escalonar:** se alguma p95 passar de 100 ms, **pare** e devolva ao Arquiteto (lacuna de planejamento) com os planos medidos.

- [ ] **Step 4: Remover a sonda e conferir**

Run: `git status --short backend/tests backend/database`
Expected: não lista `sales-overview.explain.test.ts`, `backend/database/src/schema.ts` nem migration nova em `backend/database/drizzle`.
Run: `cd backend && npm run test -- tests/sales-overview.test.ts` → Expected: todos PASS (13 após a Task 4; 14 com a Task 6).

### Task 6: Contrato no Swagger e verificação da Etapa 1

**Files:**
- Modify: `backend/tests/sales-overview.test.ts` (acrescentar `import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';`)

- [ ] **Step 1: Teste**

```ts
describe('GET /sales/overview: contrato', () => {
  it('aparece no Swagger com os parâmetros de escopo', () => {
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().addBearerAuth().build());
    const names = (document.paths['/sales/overview'].get?.parameters ?? []).map(p => ('name' in p ? p.name : ''));
    expect(names).toEqual(expect.arrayContaining(['companies', 'companyIds']));
  });
});
```

- [ ] **Step 2: Suítes**

Run: `cd backend && npm run test -- tests/sales-overview.test.ts` → Expected: 14 PASS.
Run: `cd backend && npm run test` → Expected: todos PASS (inclui `files.test.ts` e `company-logo.test.ts`).
Run: `npm run typecheck` → Expected: sem erros.

- [ ] **Step 3: Checkpoint da Etapa 1**: enviar ao Revisor com os blocos do EXPLAIN e a decisão do índice. Foco: falha fechada, `request.companyIds` como única fonte, regra única de filtro, soma exata.

---

### Task 6b: Ajustes da revisão da Etapa 1 (escopo fora do input, escrita sem efeito, indisponibilidades)

**Files:**
- Modify: `backend/src/sales/sales.schemas.ts` (`listSalesOverviewSchema`)
- Modify: `backend/tests/sales-overview.test.ts`

- [ ] **Step 1: Testes** (no `describe('GET /sales/overview: escopo e isolamento')`; acrescente `listSalesOverviewSchema` ao import de `../src/sales/sales.schemas.js`)

Substitua o teste `'é somente leitura e não conflita com GET /sales/:id'` por:

```ts
  it('é somente leitura: escrita em /sales/overview não tem rota própria e não altera nada', async () => {
    const before = await db.select().from(s.sales).orderBy(s.sales.id);
    for (const method of ['POST', 'DELETE'] as const) expect([404, 405]).toContain((await http(method, '/sales/overview?companies=all')).statusCode);
    // PATCH cai em PATCH /sales/:id (SalesController) e é recusado antes de qualquer escrita.
    expect((await http('PATCH', '/sales/overview?companies=all')).statusCode).toBe(403);
    expect((await http('PATCH', '/sales/overview', companyA)).statusCode).toBe(400);
    expect(await db.select().from(s.sales).orderBy(s.sales.id)).toEqual(before);
    expect((await app.inject({ method: 'GET', url: '/sales/overview?companies=all' })).statusCode).toBe(401);
  });
```

Acrescente:

```ts
  it('contratação vencida (BILLING) e empresa inativa ficam fora de all e dão 403 em companyIds', async () => {
    const [ownerF] = await db.insert(s.users).values({ name: 'Dono F', email: `${randomUUID()}@example.test` }).returning();
    const accountF = await testAccount(db, ownerF.id);
    await db.update(s.accountSubscriptions).set({ source: 'BILLING', currentPeriodEndsAt: new Date(Date.now() - 60_000) }).where(eq(s.accountSubscriptions.accountId, accountF));
    const [{ accountId: accountU }] = await db.select({ accountId: s.companies.accountId }).from(s.companies).where(eq(s.companies.id, companyA));
    const [companyF, companyG] = (await db.insert(s.companies).values([{ accountId: accountF, name: 'Fóton' }, { accountId: accountU, name: 'Gama', status: 'INACTIVE' }]).returning()).map(c => c.id);
    await db.insert(s.companyUsers).values([
      { companyId: companyF, userId: ownerF.id, role: 'OWNER' }, { companyId: companyF, userId: user, role: 'COLLABORATOR' }, { companyId: companyG, userId: user, role: 'OWNER' },
    ]);
    expect((await http('GET', '/sales/overview?companies=all')).json().companyIds).toEqual([companyA, companyB].sort());
    for (const id of [companyF, companyG]) {
      const res = await http('GET', `/sales/overview?companyIds=${companyA},${id}`);
      expect(res.statusCode, id).toBe(403);
      expect(res.json()).not.toHaveProperty('items');
    }
  });
  it('o input de overview não carrega o escopo cru da query', () => {
    const input = listSalesOverviewSchema.parse({ companyIds: randomUUID(), status: 'ALL' });
    expect(input).not.toHaveProperty('companyIds');
    expect(input).not.toHaveProperty('companies');
  });
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npm run test -- tests/sales-overview.test.ts`
Expected: FAIL só em "o input de overview não carrega o escopo cru da query". O teste de F e G e o de escrita já passam, porque fixam o comportamento atual.

- [ ] **Step 3: Implementar** (substitui `listSalesOverviewSchema` em `sales.schemas.ts:76-84`)

```ts
// A validação do escopo (companies/companyIds) é do CompanyScopeGuard; aqui só se aceitam as chaves
// e elas são descartadas, para que o serviço só receba o escopo autorizado (request.companyIds).
export const listSalesOverviewSchema = z.strictObject({
  companies: z.string().optional(),
  companyIds: z.string().optional(),
  limit: listSalesSchema.shape.limit,
  offset: listSalesSchema.shape.offset,
  status: listSalesSchema.shape.status,
  search: listSalesSchema.shape.search,
}).transform(({ companies: _companies, companyIds: _companyIds, ...filters }) => filters);
```

`ListSalesOverviewInput` (`z.output`), o controller e `overview(companyIds, input)` não mudam.

- [ ] **Step 4: Rodar**

Run: `cd backend && npm run test -- tests/sales-overview.test.ts` → Expected: todos PASS (2 testes a mais que antes).
Run: `cd backend && npm run typecheck` → Expected: sem erros.
Run: `cd backend && npm run test` → Expected: todos PASS.

- [ ] **Step 5: Checkpoint**: enviar ao Revisor junto com a Etapa 2. Foco: o tipo de `overview` não expõe `companies`/`companyIds`, PATCH sem efeito e F/G fora do escopo.

---

## Etapa 2 — Frontend

### Task 7: Cliente da API e store da visão

**Files:**
- Modify: `frontend/src/api/client.ts` (tipos após `SaleList`, linha ~128; operação após `sales`, linha ~442)
- Create: `frontend/src/components/company-scope.ts`

- [ ] **Step 1: Tipos e operação**

```ts
export type SalesOverview = SaleList & { summary: { amount: string; excludesCanceled: boolean }; companyIds: string[] };
export type CompanyScopeParam = { companies: 'all' } | { companyIds: string };
```

```ts
  salesOverview: (scope: CompanyScopeParam, params: { search: string; status: SaleStatus | 'ALL'; page: number; limit: number }) => {
    const query = new URLSearchParams({ ...scope, status: params.status, offset: String(params.page * params.limit), limit: String(params.limit) });
    if (params.search) query.set('search', params.search);
    return request<SalesOverview>(`/sales/overview?${query}`);
  },
```

- [ ] **Step 2: Criar `frontend/src/components/company-scope.ts`**

```ts
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { Company, CompanyScopeParam, User } from '../api/client';

/** Visão múltipla do Portal de Serviços, por aba. A empresa ativa (gestaonf.companyId) continua com cada página. */
const VIEW_KEY = 'gestaonf.companyView';
type StoredView = { userId: string; mode: 'all' } | { userId: string; mode: 'selected'; ids: string[] };
export type MultipleView = { mode: 'all' | 'selected'; ids: string[]; param: CompanyScopeParam; scopeKey: string };
export type CompanyScope = { multiple: MultipleView | null; selectAll: () => void; selectMany: (ids: string[]) => void; clear: () => void };

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const readRaw = () => sessionStorage.getItem(VIEW_KEY);
function write(view: StoredView | null) {
  if (view) sessionStorage.setItem(VIEW_KEY, JSON.stringify(view)); else sessionStorage.removeItem(VIEW_KEY);
  listeners.forEach(listener => listener());
}
function parse(raw: string | null): StoredView | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredView> & { ids?: unknown };
    if (typeof value.userId !== 'string') return null;
    if (value.mode === 'all') return { userId: value.userId, mode: 'all' };
    if (value.mode === 'selected' && Array.isArray(value.ids) && value.ids.every(id => typeof id === 'string')) return { userId: value.userId, mode: 'selected', ids: value.ids };
  } catch { /* JSON inválido conta como visão ausente */ }
  return null;
}

export function useCompanyScope(user: User, companies: Company[] | undefined): CompanyScope {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const multiple = useMemo<MultipleView | null>(() => {
    const stored = parse(raw);
    // Visão de outro usuário na mesma aba (logout/login) é ignorada.
    if (!stored || stored.userId !== user.id || !companies) return null;
    const available = new Set(companies.map(c => c.id));
    const ids = (stored.mode === 'all' ? [...available] : stored.ids.filter(id => available.has(id))).sort();
    if (ids.length < 2) return null;
    return stored.mode === 'all'
      ? { mode: 'all', ids, param: { companies: 'all' }, scopeKey: 'all' }
      : { mode: 'selected', ids, param: { companyIds: ids.join(',') }, scopeKey: ids.join(',') };
  }, [raw, user.id, companies]);
  const selectAll = useCallback(() => write({ userId: user.id, mode: 'all' }), [user.id]);
  const selectMany = useCallback((ids: string[]) => { if (ids.length >= 2) write({ userId: user.id, mode: 'selected', ids: [...new Set(ids)].sort() }); }, [user.id]);
  const clear = useCallback(() => write(null), []);
  return { multiple, selectAll, selectMany, clear };
}
```

`selectMany` com 1 ID não grava nada: quem chama trata 1 ID como seleção única (Task 8). A empresa ativa não é alterada por `selectAll`/`selectMany` (Spec 7.1).

- [ ] **Step 3: Verificar**

Run: `npm run frontend:typecheck` → Expected: sem erros.

- [ ] **Step 4: Checkpoint**: nenhuma página além das tarefas seguintes importa `company-scope.ts`.

### Task 8: Seletor com modo múltiplo (só no Portal)

**Files:**
- Modify: `frontend/src/components/CompanyPicker.tsx` (estado deixado pelo Plan 1)
- Modify: `frontend/src/components/useDropdown.ts:41-52` (Step 3b, decidido na revisão da Etapa 2)
- Modify: `frontend/src/components/workspace-header.css` (acrescentar no fim)
- Modify: `frontend/src/components/WorkspaceLayout.tsx:67-71` (props) e o uso de `<CompanyPicker>`
- Modify: `frontend/src/features/sales/SalesPage.tsx` (só a ligação do escopo; a lista muda na Task 9)
- Create: `frontend/e2e/sales-overview.spec.ts`

- [ ] **Step 1: Criar o E2E com a simulação de API (base das Tasks 8–11)**

```ts
import { expect, test, type Page } from '@playwright/test';
import { localWebOrigin } from './origin';

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', C = '33333333-3333-4333-8333-333333333333';
const companies = [
  { id: A, name: 'Alfa Serviços', role: 'OWNER', accountId: 'acc1', logoId: null },
  { id: B, name: 'Beta Consultoria', role: 'OWNER', accountId: 'acc2', logoId: null },
  { id: C, name: 'Cinza Obras', role: 'ADMIN', accountId: 'acc1', logoId: null },
];
const saleId = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`;
const sale = (n: number, companyId: string, status = 'CONFIRMED') => ({ id: saleId(n), companyId, orderCode: '14872', workOrderNumber: null, customerId: 'cust', customerNameSnapshot: `Cliente ${n}`,
  customerKindSnapshot: 'PF', customerTaxIdSnapshot: null, status, soldOn: '2026-11-10', subtotalAmount: '100.00', discountAmount: '0.00', totalAmount: '100.00', notes: null, version: 1,
  createdAt: '2026-11-10T12:00:00Z', confirmedAt: status === 'CONFIRMED' ? '2026-11-10T12:00:00Z' : null, canceledAt: status === 'CANCELED' ? '2026-11-10T13:00:00Z' : null, createdByUserName: 'Pedro' });
type Calls = { overview: URLSearchParams[]; single: (string | undefined)[]; details: { path: string; companyId: string | undefined }[]; finance: (string | undefined)[]; posts: number; overviewStatus: number };
const newCalls = (): Calls => ({ overview: [], single: [], details: [], finance: [], posts: 0, overviewStatus: 200 });
const view = (page: Page) => page.evaluate(() => ({ view: sessionStorage.getItem('gestaonf.companyView'), active: sessionStorage.getItem('gestaonf.companyId') }));

async function mockApi(page: Page, calls: Calls) {
  await page.addInitScript(id => { if (!sessionStorage.getItem('gestaonf.companyId')) sessionStorage.setItem('gestaonf.companyId', id); }, A);
  const cors = { 'access-control-allow-origin': localWebOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'Content-Type, X-Company-Id, Idempotency-Key', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, OPTIONS' };
  await page.route('**:4030/**', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method(), companyId = request.headers()['x-company-id'];
    const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
    if (method === 'OPTIONS') return reply({});
    if (url.pathname === '/auth/me') return reply({ id: 'user', name: 'Pedro', email: 'pedro@example.test', avatarId: null, profileVersion: 1 });
    if (url.pathname === '/companies') return reply(companies);
    if (url.pathname === '/companies/logos/access') return reply({ items: [] });
    if (url.pathname === '/sales/overview') {
      calls.overview.push(url.searchParams);
      if (calls.overviewStatus !== 200) return reply({ message: 'Sem acesso a uma ou mais empresas selecionadas' }, calls.overviewStatus);
      const status = url.searchParams.get('status') ?? 'ALL';
      return reply({ items: [sale(1, A, 'CANCELED'), sale(2, B, 'CANCELED')], total: 2, limit: 20, offset: 0, summary: { amount: '1284.86', excludesCanceled: status === 'ALL' }, companyIds: [A, B] });
    }
    if (url.pathname === '/sales' && method === 'GET') { calls.single.push(companyId); return reply({ items: [sale(9, companyId ?? A)], total: 1, limit: 20, offset: 0 }); }
    if (url.pathname === '/sales' && method === 'POST') { calls.posts++; return reply({ message: 'não esperado' }, 500); }
    if (url.pathname.startsWith('/sales/')) {
      calls.details.push({ path: url.pathname, companyId });
      const n = Number(url.pathname.slice(-1));
      return reply({ ...sale(n, companyId!, 'CANCELED'), items: [], installments: [], attachments: [], receivables: [] });
    }
    if (url.pathname.startsWith('/finance')) { calls.finance.push(companyId); return reply({ items: [], total: 0 }); }
    return reply({ items: [], total: 0 });
  });
}
```

Se o `SaleDetailPanel` exigir campos adicionais de `SaleDetail` para renderizar, complete o objeto do detalhe conforme o tipo em `frontend/src/api/client.ts` (sem alterar as asserções).

Testes do seletor:

```ts
test('seletor: Ver todas, rascunho descartado com Esc, selecionadas e volta para uma empresa', async ({ page }) => {
  await mockApi(page, newCalls());
  await page.goto('/portal-de-servicos');
  const menu = page.locator('#workspace-company-menu');
  await page.getByRole('button', { name: /Empresa ativa: Alfa Serviços/ }).click();
  await menu.getByRole('button', { name: 'Ver todas as empresas' }).click();
  const allTrigger = page.getByRole('button', { name: 'Visão: todas as empresas (3). Trocar empresas' });
  await expect(allTrigger).toBeVisible();
  await expect(allTrigger).toContainText('Todas as empresas');
  await expect(page.locator('.header-company__stack .header-company__badge')).toHaveCount(3);
  expect(await view(page)).toEqual({ view: expect.stringContaining('"mode":"all"'), active: A });
  await allTrigger.click();
  const cinza = menu.getByRole('checkbox', { name: 'Incluir Cinza Obras na visão' });
  await expect(cinza).toBeChecked();
  await cinza.uncheck();
  await page.keyboard.press('Escape');
  await expect(allTrigger).toBeFocused();
  await allTrigger.click();
  await expect(cinza).toBeChecked(); // rascunho descartado
  await cinza.uncheck();
  await menu.getByRole('button', { name: 'Ver selecionadas (2)' }).click();
  const twoTrigger = page.getByRole('button', { name: 'Visão: 2 empresas selecionadas. Trocar empresas' });
  await expect(twoTrigger).toContainText('2 empresas');
  await twoTrigger.click();
  await menu.getByRole('button', { name: /Beta Consultoria/ }).click();
  await expect(page.getByRole('button', { name: /Empresa ativa: Beta Consultoria/ })).toBeVisible();
  expect(await view(page)).toEqual({ view: null, active: B });
});

test('seletor: setas nos itens, Tab e Space nos checkboxes, Enter aplica', async ({ page }) => {
  await mockApi(page, newCalls());
  await page.goto('/portal-de-servicos');
  const menu = page.locator('#workspace-company-menu');
  await page.getByRole('button', { name: /Empresa ativa: Alfa Serviços/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('button', { name: 'Ver todas as empresas' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('button', { name: /^Alfa Serviços/ })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(menu.getByRole('checkbox', { name: 'Incluir Alfa Serviços na visão' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const beta = menu.getByRole('checkbox', { name: 'Incluir Beta Consultoria na visão' });
  await expect(beta).toBeFocused();
  await page.keyboard.press('Space');
  await expect(beta).toBeChecked();
  await menu.getByRole('button', { name: 'Ver selecionadas (2)' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Visão: 2 empresas selecionadas. Trocar empresas' })).toBeFocused();
});

test('seletor fora do Portal: seleção única, empresa ativa e visão preservada', async ({ page }) => {
  const calls = newCalls();
  await mockApi(page, calls);
  await page.goto('/portal-de-servicos');
  await page.getByRole('button', { name: /Empresa ativa/ }).click();
  await page.locator('#workspace-company-menu').getByRole('button', { name: 'Ver todas as empresas' }).click();
  await page.goto('/financeiro');
  const trigger = page.getByRole('button', { name: /Empresa ativa: Alfa Serviços/ });
  await expect(trigger).toBeVisible();
  await expect.poll(() => calls.finance.length).toBeGreaterThan(0);
  expect(new Set(calls.finance)).toEqual(new Set([A]));
  await trigger.click();
  const menu = page.locator('#workspace-company-menu');
  await expect(menu.getByRole('checkbox')).toHaveCount(0);
  await expect(menu.getByRole('button', { name: 'Ver todas as empresas' })).toHaveCount(0);
  await menu.getByRole('button', { name: /Beta Consultoria/ }).click();
  await expect(page.getByRole('button', { name: /Empresa ativa: Beta Consultoria/ })).toBeVisible();
  expect(await view(page)).toEqual({ view: expect.stringContaining('"mode":"all"'), active: B });
  await page.goto('/portal-de-servicos');
  await expect(page.getByRole('button', { name: 'Visão: todas as empresas (3). Trocar empresas' })).toBeVisible();
});
```

O nome acessível do botão de cada empresa começa pelo nome (seguido do papel), por isso `/^Alfa Serviços/` não casa com "Ver todas as empresas".

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test:e2e -w frontend -- e2e/sales-overview.spec.ts`
Expected: FAIL ("Ver todas as empresas" inexistente).

- [ ] **Step 3: `CompanyPicker.tsx`**

Partindo do estado do Plan 1 (gatilho e opções já com `CompanyLogo`), aplique as mudanças abaixo. O resultado esperado do componente inteiro é:

```tsx
import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { Check, ChevronDown, Layers, Search, Settings2 } from 'lucide-react';
import type { Company } from '../api/client';
import { companyRoleLabel } from '../utils/format';
import { CompanyLogo } from './CompanyLogo';
import type { CompanyScope } from './company-scope';
import { useDropdown } from './useDropdown';

const SEARCH_THRESHOLD = 6;
const STACK_LIMIT = 3;
const stagger = (index: number) => ({ '--stagger': `${Math.min(index, 8) * 30}ms` }) as CSSProperties;

export function CompanyPicker({ companies, companyId, onCompanyChange, allowMultiple = false, scope }: {
  companies?: Company[];
  companyId: string;
  onCompanyChange: (id: string) => void;
  /** Só o Portal de Serviços: "Ver todas", checkboxes e "Ver selecionadas". */
  allowMultiple?: boolean;
  scope?: CompanyScope;
}) {
  const dropdown = useDropdown();
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<string[]>([]);
  const multiple = allowMultiple ? scope?.multiple ?? null : null;
  const activeCompany = companies?.find((item) => item.id === companyId);
  const searchable = (companies?.length ?? 0) > SEARCH_THRESHOLD;
  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('pt-BR');
    return term ? companies?.filter((item) => item.name.toLocaleLowerCase('pt-BR').includes(term)) ?? [] : companies ?? [];
  }, [companies, query]);
  const stacked = multiple ? multiple.ids.map((id) => companies?.find((item) => item.id === id)).filter((item): item is Company => !!item).slice(0, STACK_LIMIT) : [];

  useEffect(() => { if (!dropdown.open) setQuery(''); }, [dropdown.open]);
  // Rascunho dos checkboxes: recriado a cada abertura; Esc ou clique fora o descartam.
  useEffect(() => { if (dropdown.open) setDraft(multiple?.ids ?? (companyId ? [companyId] : [])); }, [dropdown.open]); // eslint-disable-line react-hooks/exhaustive-deps

  function choose(id: string) {
    dropdown.close(true);
    if (id !== companyId || multiple) onCompanyChange(id);
  }
  function toggleDraft(id: string) { setDraft((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]); }
  function applyDraft() {
    dropdown.close(true);
    if (draft.length === 1) onCompanyChange(draft[0]); else scope?.selectMany(draft);
  }

  const label = multiple
    ? multiple.mode === 'all' ? `Visão: todas as empresas (${multiple.ids.length}). Trocar empresas` : `Visão: ${multiple.ids.length} empresas selecionadas. Trocar empresas`
    : `Empresa ativa: ${activeCompany?.name ?? 'nenhuma selecionada'}. Trocar empresa`;
  const title = multiple ? (multiple.mode === 'all' ? 'Todas as empresas' : `${multiple.ids.length} empresas`) : activeCompany?.name ?? 'Selecionar empresa';
  let index = 0;

  return <div ref={dropdown.rootRef} className="dropdown header-company">
    <button ref={dropdown.triggerRef} type="button" className="header-trigger header-trigger--surface" aria-label={label} aria-expanded={dropdown.open} aria-controls="workspace-company-menu" disabled={!companies?.length} onClick={dropdown.toggle} onKeyDown={dropdown.onTriggerKeyDown}>
      {multiple
        ? <span className="header-company__stack" aria-hidden="true">
            {stacked.map((item) => <CompanyLogo key={item.id} company={item} className="header-company__badge header-company__badge--stacked" />)}
            {multiple.ids.length > STACK_LIMIT && <span className="header-company__more">+{multiple.ids.length - STACK_LIMIT}</span>}
          </span>
        : <CompanyLogo company={activeCompany} className="header-company__badge" />}
      <span className="header-trigger__title header-company__name" title={title}>{title}</span>
      <ChevronDown className="dropdown-chevron" size={17} strokeWidth={2.2} aria-hidden="true" />
    </button>

    <div id="workspace-company-menu" ref={dropdown.panelRef} className={`dropdown-panel dropdown-panel--center header-company__panel${dropdown.open ? ' is-open' : ''}`} inert={!dropdown.open}>
      <div className="dropdown-heading"><span>Suas empresas</span><span className="dropdown-count">{companies?.length ?? 0}</span></div>
      {allowMultiple && <button type="button" className={`dropdown-item header-company__all${multiple?.mode === 'all' ? ' is-selected' : ''}`} style={stagger(index++)} aria-pressed={multiple?.mode === 'all'} onClick={() => { dropdown.close(true); scope?.selectAll(); }}>
        <Layers size={17} aria-hidden="true" />Ver todas as empresas
      </button>}
      {searchable && <label className="header-company__search">
        <Search size={16} aria-hidden="true" />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar empresa" aria-label="Buscar empresa" />
      </label>}
      <div className="header-company__list">
        {visible.map((item) => {
          const selected = !multiple && item.id === companyId;
          // O checkbox fica fora de .dropdown-item: Tab o alcança; as setas a partir dele seguem a ordem do painel (useDropdown).
          return <div key={item.id} className="header-company__row">
            {allowMultiple && <input type="checkbox" className="header-company__check" checked={draft.includes(item.id)} onChange={() => toggleDraft(item.id)} aria-label={`Incluir ${item.name} na visão`} />}
            <button type="button" className={`dropdown-item header-company__option${selected ? ' is-selected' : ''}`} style={stagger(index++)} aria-pressed={selected} onClick={() => choose(item.id)}>
              <CompanyLogo company={item} className="header-company__initials" />
              <span className="header-company__option-text">
                <strong title={item.name}>{item.name}</strong>
                <small>{companyRoleLabel(item.role)}</small>
              </span>
              {selected && <Check size={17} strokeWidth={2.4} aria-label="Empresa ativa" />}
            </button>
          </div>;
        })}
        {!visible.length && <p className="dropdown-empty">Nenhuma empresa encontrada.</p>}
      </div>
      {allowMultiple && <button type="button" className="dropdown-item header-company__apply" style={stagger(index++)} disabled={!draft.length} onClick={applyDraft}>Ver selecionadas ({draft.length})</button>}
      <div className="dropdown-separator" />
      <Link to="/empresa" className="dropdown-item" style={stagger(index)} onClick={() => dropdown.close()}><Settings2 size={17} aria-hidden="true" />Gerenciar empresas</Link>
    </div>
  </div>;
}
```

Sem `allowMultiple`, o markup e o comportamento são os do Plan 1 (as linhas `div.header-company__row` só envolvem o botão). Se o projeto não tiver a regra `react-hooks/exhaustive-deps`, remova o comentário de eslint. Preserve qualquer outra diferença que o Plan 1 tenha deixado no componente.

- [ ] **Step 3b: `useDropdown.ts` (decidido na revisão da Etapa 2)**: substitui `useDropdown.ts:41-52`:

```ts
      if (!rootRef.current?.contains(document.activeElement)) return;
      const active = document.activeElement as HTMLElement;
      // Campo de texto (busca) usa ArrowUp/Home/End no cursor; só ArrowDown desce para a lista.
      const textField = active instanceof HTMLInputElement && active.type !== 'checkbox' && active.type !== 'radio';
      if (textField && event.key !== 'ArrowDown') return;
      const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? []);
      if (!items.length) return;
      event.preventDefault();
      // Foco fora dos itens (busca, checkbox, gatilho): a seta parte da posição do elemento no painel.
      const index = items.indexOf(active);
      const after = index >= 0 ? index + 1 : items.findIndex((item) => active.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING);
      const before = index >= 0 ? index - 1 : (after === -1 ? items.length : after) - 1;
      const next = event.key === 'Home' ? 0
        : event.key === 'End' ? items.length - 1
          : event.key === 'ArrowDown' ? (after === -1 || after >= items.length ? 0 : after)
            : before < 0 ? items.length - 1 : before;
      items[next].focus();
```

No E2E "seletor: setas nos itens, Tab e Space nos checkboxes, Enter aplica", troque o trecho do `Shift+Tab` até o `toBeFocused` do checkbox Alfa por:

```ts
  await page.keyboard.press('Shift+Tab');
  const alfaCheck = menu.getByRole('checkbox', { name: 'Incluir Alfa Serviços na visão' });
  await expect(alfaCheck).toBeFocused();
  // Seta a partir do checkbox segue a ordem do painel.
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('button', { name: /^Alfa Serviços/ })).toBeFocused();
  await alfaCheck.focus();
  await page.keyboard.press('ArrowUp');
  await expect(menu.getByRole('button', { name: 'Ver todas as empresas' })).toBeFocused();
  await alfaCheck.focus();
```

As linhas seguintes (`Tab`, `Tab`, checkbox Beta…) continuam iguais.

- [ ] **Step 4: CSS**, acrescentado no fim de `workspace-header.css`:

```css
/* Visão múltipla (Portal): fotos sobrepostas no gatilho, checkbox por empresa e ações do painel. */
.header-company__stack { display: flex; flex: none; align-items: center; }
.header-company__badge--stacked { border: 2px solid #fff; box-sizing: content-box; }
.header-company__badge--stacked + .header-company__badge--stacked { margin-left: -12px; }
.header-company__more { display: grid; place-items: center; height: 32px; margin-left: -8px; padding: 0 6px; border: 2px solid #fff; border-radius: 6px; background: #eef2f4; color: #4a5761; font-size: 11px; font-weight: 700; }
.header-company__row { display: flex; align-items: center; }
.header-company__row > .header-company__option { flex: 1; min-width: 0; }
.header-company__check { flex: none; width: 16px; height: 16px; margin: 0 2px 0 12px; accent-color: var(--primary); cursor: pointer; }
.header-company__check:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.header-company__all.is-selected { color: var(--primary); font-weight: 650; }
.header-company__apply { justify-content: center; margin-top: 4px; font-weight: 650; }
```

Custo: só layout estático do painel (sem animação nova); o `stagger` existente continua valendo para os itens.

- [ ] **Step 5: `WorkspaceLayout.tsx`**: acrescente às props `allowMultiple?: boolean; scope?: CompanyScope` (import de tipo de `./company-scope`) e repasse ao `<CompanyPicker … allowMultiple={allowMultiple} scope={scope} />`. Nada mais muda no layout.

- [ ] **Step 6: Ligação mínima no `SalesPage.tsx`** (a lista consolidada vem na Task 9):

```tsx
import { useCompanyScope } from '../../components/company-scope';
```

```tsx
  const scope = useCompanyScope(user, companies.data);
  const multiple = scope.multiple;
  /** Seleção única no Portal: encerra a visão múltipla e usa a empresa escolhida. */
  function chooseSingle(next: string) { scope.clear(); changeCompany(next); }
```

No `<WorkspaceLayout …>`, troque `onCompanyChange={changeCompany}` por `onCompanyChange={chooseSingle}` e acrescente `allowMultiple scope={scope}`. Coloque a declaração de `scope` logo depois da consulta `companies`.

- [ ] **Step 7: Rodar**

Run: `npm run frontend:typecheck` → Expected: sem erros.
Run: `npm run test:e2e -w frontend -- e2e/sales-overview.spec.ts` → Expected: 3 PASS.
Run: `npm run test:e2e -w frontend -- e2e/company-logo.spec.ts` → Expected: PASS (header do Plan 1 sem regressão).

- [ ] **Step 8: Checkpoint**: `git diff frontend/src/components/useDropdown.ts` mostra só a troca de `inField` por `textField` e o cálculo de `after`/`before`; `UserMenu` e as ações rápidas não mudaram.

### Task 9: Lista consolidada, empresa por linha e total

**Files:**
- Modify: `frontend/src/features/sales/SalesPage.tsx` (consulta `list` ~linha 61; cabeçalho dos Lançamentos ~linha 91; linhas da tabela e cards móveis ~linhas 95-96)
- Modify: `frontend/src/features/sales/sales.css` (acrescentar no fim)
- Modify: `frontend/e2e/sales-overview.spec.ts`

- [ ] **Step 1: Testes**

```ts
const openPicker = (page: Page) => page.getByRole('button', { name: /^(Empresa ativa|Visão):/ }).click();
const menuOf = (page: Page) => page.locator('#workspace-company-menu');

test('lista consolidada: empresa por linha, total por aba e volta à lista por empresa', async ({ page }) => {
  const calls = newCalls();
  await mockApi(page, calls);
  await page.goto('/portal-de-servicos');
  await expect(page.locator('.sales-table tbody tr')).toHaveCount(1);
  await expect(page.locator('.sales-company')).toHaveCount(0);
  await expect(page.locator('.sales-ledger__sum')).toHaveCount(0);
  await openPicker(page);
  await menuOf(page).getByRole('button', { name: 'Ver todas as empresas' }).click();
  await expect.poll(() => calls.overview.length).toBeGreaterThan(0);
  expect(calls.overview.at(-1)!.get('companies')).toBe('all');
  expect(calls.overview.at(-1)!.get('companyIds')).toBeNull();
  const rows = page.locator('.sales-table tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('.sales-company')).toHaveAttribute('title', 'Alfa Serviços');
  await expect(rows.nth(1).locator('.sales-company__name')).toHaveText('Beta Consultoria');
  await expect(rows.nth(0).getByRole('button', { name: 'Abrir pedido 14872 de Alfa Serviços' })).toBeVisible();
  await expect(page.locator('.sales-ledger__sum')).toHaveText(/Total sem cancelados: R\$\s1\.284,86/);
  await page.getByRole('button', { name: 'Cancelados', exact: true }).click();
  await expect(page.locator('.sales-ledger__sum')).toHaveText(/Total cancelado: R\$\s1\.284,86/);
  expect(calls.overview.at(-1)!.get('status')).toBe('CANCELED');
  await openPicker(page);
  await menuOf(page).getByRole('checkbox', { name: 'Incluir Cinza Obras na visão' }).uncheck();
  await menuOf(page).getByRole('button', { name: 'Ver selecionadas (2)' }).click();
  await expect.poll(() => calls.overview.at(-1)!.get('companyIds')).toBe([A, B].sort().join(','));
  await openPicker(page);
  await menuOf(page).getByRole('button', { name: /^Alfa Serviços/ }).click();
  await expect(page.locator('.sales-company')).toHaveCount(0);
  await expect(page.locator('.sales-ledger__sum')).toHaveCount(0);
  expect(calls.single.at(-1)).toBe(A);
});

test('lista consolidada no celular: foto e nome no card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page, newCalls());
  await page.goto('/portal-de-servicos');
  await openPicker(page);
  await menuOf(page).getByRole('button', { name: 'Ver todas as empresas' }).click();
  const cards = page.locator('.sales-mobile-card');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(1).locator('.sales-company__logo')).toBeVisible();
  await expect(cards.nth(1).locator('.sales-mobile-card__company')).toHaveText('Beta Consultoria');
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test:e2e -w frontend -- e2e/sales-overview.spec.ts` → Expected: os 3 da Task 8 PASS; os 2 novos FAIL.

- [ ] **Step 3: Consulta por escopo** (substitui a declaração de `list`):

```tsx
  const list = useQuery({
    queryKey: multiple ? ['sales', 'overview', multiple.scopeKey, status, search, page] : ['sales', companyId, status, search, page],
    queryFn: () => multiple ? api.salesOverview(multiple.param, { status, search, page, limit: PAGE_SIZE }) : api.sales(companyId, { status, search, page, limit: PAGE_SIZE }),
    enabled: multiple ? true : !!companyId,
  });
  const companyById = useMemo(() => new Map((companies.data ?? []).map((company) => [company.id, company])), [companies.data]);
  const summary = list.data && 'summary' in list.data ? list.data.summary : null;
```

(`useMemo` entra no import de `react`.)

- [ ] **Step 4: Total, empresa por linha e card** — no nível do módulo (fora de `SalesPage`), após `statusLabel`:

```tsx
const sumLabel: Record<SaleStatus | 'ALL', string> = { ALL: 'Total sem cancelados', CONFIRMED: 'Total confirmado', DRAFT: 'Total em rascunho', CANCELED: 'Total cancelado' };

/** Identifica a empresa do pedido na visão consolidada: foto ou iniciais (decorativas) + nome para leitor de tela. */
function SaleCompany({ company }: { company: Company | undefined }) {
  const name = company?.name ?? 'Empresa';
  return <span className="sales-company" title={name}><CompanyLogo company={company} className="sales-company__logo" /><span className="sales-company__name">{name}</span></span>;
}
```

Imports: `CompanyLogo` de `../../components/CompanyLogo` e o tipo `Company` de `../../api/client`.

No cabeçalho dos Lançamentos, logo após `<span className="sales-ledger__count">…</span>`:

```tsx
{multiple && <span className="sales-ledger__sum">{sumLabel[status]}: {summary ? currency(summary.amount) : '—'}</span>}
```

Na tabela, dentro do `<td>` do pedido, após o botão `#{sale.orderCode}`:

```tsx
{multiple && <SaleCompany company={companyById.get(sale.companyId)} />}
```

e o `aria-label` do botão `sales-row-open` passa a ser:

```tsx
aria-label={multiple ? `Abrir pedido ${sale.orderCode} de ${companyById.get(sale.companyId)?.name ?? 'Empresa'}` : `Abrir pedido ${sale.orderCode}`}
```

No card móvel, após `<strong>#{sale.orderCode}</strong>`, acrescente `{multiple && <SaleCompany company={companyById.get(sale.companyId)} />}` e, após `<h3>{sale.customerNameSnapshot}</h3>`, `{multiple && <small className="sales-mobile-card__company">{companyById.get(sale.companyId)?.name ?? 'Empresa'}</small>}`.

As linhas já usam `key={sale.id}`; mantenha (o nº pode repetir entre empresas).

- [ ] **Step 5: CSS** (fim de `sales.css`):

```css
/* Visão consolidada: empresa do pedido após o nº e total somado. */
.sales-company { display: inline-flex; align-items: center; margin-left: 8px; vertical-align: middle; }
.sales-company__logo { display: grid; place-items: center; width: 24px; height: 24px; overflow: hidden; border-radius: 5px; background: #eef2f4; color: #4a5761; font-size: 9.5px; font-weight: 700; }
.sales-company__logo.is-image { background: #fff; box-shadow: inset 0 0 0 1px rgba(16, 78, 100, .14); }
.sales-company__logo img { display: block; width: 100%; height: 100%; object-fit: cover; }
.sales-company__name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
.sales-mobile-card .sales-company__logo { width: 20px; height: 20px; }
.sales-mobile-card__company { display: block; color: var(--muted); font-size: 11px; }
.sales-ledger__sum { margin-left: 12px; color: var(--text); font-size: 12px; font-weight: 650; font-variant-numeric: tabular-nums; }
```

- [ ] **Step 6: Rodar**

Run: `npm run frontend:typecheck` → Expected: sem erros.
Run: `npm run test:e2e -w frontend -- e2e/sales-overview.spec.ts` → Expected: 5 PASS.

- [ ] **Step 7: Checkpoint**: com uma só empresa, a tela é idêntica à atual (sem total, sem `.sales-company`).

### Task 10: Abrir/editar pela empresa da linha, Nova venda, link direto, invalidação e 403

**Files:**
- Modify: `frontend/src/features/sales/SalesPage.tsx`
- Modify: `frontend/e2e/sales-overview.spec.ts`

- [ ] **Step 1: Testes**

```ts
const applyAll = async (page: Page) => { await openPicker(page); await menuOf(page).getByRole('button', { name: 'Ver todas as empresas' }).click(); };

test('abrir pedido usa a empresa da linha e não troca a visão', async ({ page }) => {
  const calls = newCalls();
  await mockApi(page, calls);
  await page.goto('/portal-de-servicos');
  await applyAll(page);
  await page.getByRole('button', { name: 'Abrir pedido 14872 de Beta Consultoria' }).click();
  await expect.poll(() => calls.details.find(d => d.path === `/sales/${saleId(2)}`)?.companyId).toBe(B);
  expect(await view(page)).toEqual({ view: expect.stringContaining('"mode":"all"'), active: A });
  await expect(page.getByRole('button', { name: /^Visão: todas as empresas/ })).toBeVisible();
});

test('link direto para pedido de empresa da visão abre sem trocar a visão', async ({ page }) => {
  const calls = newCalls();
  await mockApi(page, calls);
  await page.goto('/portal-de-servicos');
  await applyAll(page);
  await page.goto(`/portal-de-servicos?editar=${saleId(2)}&empresa=${B}`);
  await expect.poll(() => calls.details.find(d => d.path === `/sales/${saleId(2)}`)?.companyId).toBe(B);
  expect(await view(page)).toEqual({ view: expect.stringContaining('"mode":"all"'), active: A });
});

test('Nova venda: empresa vazia e obrigatória com várias; preenchida com uma', async ({ page }) => {
  const calls = newCalls();
  await mockApi(page, calls);
  await page.goto('/portal-de-servicos');
  await applyAll(page);
  await page.getByRole('button', { name: 'Nova venda de serviço' }).first().click();
  const companyField = page.locator('.sale-field', { hasText: 'Empresa' });
  await expect(companyField).not.toContainText('Alfa Serviços');
  await page.getByRole('button', { name: 'Registrar venda de serviço' }).click();
  await expect(page.getByText('Selecione a empresa e o cliente e adicione ao menos um serviço.')).toBeVisible();
  expect(calls.posts).toBe(0);
  await expect(page.getByRole('button', { name: /^Visão: todas as empresas/ })).toBeVisible();
  await page.getByRole('button', { name: 'Portal de Serviços' }).first().click();
  await openPicker(page);
  await menuOf(page).getByRole('button', { name: /^Alfa Serviços/ }).click();
  await page.getByRole('button', { name: 'Nova venda de serviço' }).first().click();
  await expect(companyField).toContainText('Alfa Serviços');
});

test('403 do overview volta para uma empresa com aviso', async ({ page }) => {
  const calls = newCalls(); calls.overviewStatus = 403;
  await mockApi(page, calls);
  await page.goto('/portal-de-servicos');
  await applyAll(page);
  await expect(page.getByRole('status')).toContainText('Algumas empresas não estão mais disponíveis');
  await expect(page.getByRole('button', { name: /^Empresa ativa: Alfa Serviços/ })).toBeVisible();
  expect((await view(page)).view).toBeNull();
});
```

O botão "voltar" do editor tem o texto "Portal de Serviços" (`SaleEditor.tsx:254`); se o seletor `first()` pegar o item do menu lateral, use `page.locator('.sale-back')`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test:e2e -w frontend -- e2e/sales-overview.spec.ts` → Expected: os 4 novos FAIL (o detalhe usa a empresa ativa; o editor vem preenchido; 403 sem tratamento).

- [ ] **Step 3: Estado e auxiliares** — em `SalesPage`, troque `const [selectedId, setSelectedId] = useState<string | null>(null);` por:

```tsx
  const [selected, setSelected] = useState<{ id: string; companyId: string } | null>(null);
  const [editorCompanyId, setEditorCompanyId] = useState('');
```

e acrescente, junto das funções existentes:

```tsx
  /** Editor sempre ligado a UMA empresa: a do pedido; na Nova venda, vazia com várias empresas ou a ativa com uma. */
  function openEditor(draft: SaleDetail | null) {
    setEditingDraft(draft);
    setEditorCompanyId(draft ? draft.companyId : multiple ? '' : companyId);
    setSelected(null);
    setEditing(true);
  }
  function openDetail(id: string, saleCompanyId: string) { setSelected({ id, companyId: saleCompanyId }); }
  function changeEditorCompany(next: string) {
    setEditorCompanyId(next);
    if (multiple) return; // com várias empresas, a escolha do editor não muda a visão nem a empresa ativa
    setCompanyId(next); setPage(0); setSearch(''); setSearchInput(''); setToast('');
  }
  function changed(message: string, saleCompanyId: string) {
    setToast(message);
    void queryClient.invalidateQueries({ queryKey: ['sales'] }); // lista por empresa e consolidada
    for (const key of ['sale-detail', 'finance-receivables', 'finance-summary', 'finance-detail']) void queryClient.invalidateQueries({ queryKey: [key, saleCompanyId] });
  }
```

(Remova as versões antigas de `changeEditorCompany` e `changed`.)

- [ ] **Step 4: Trocar os usos**
- Todo `setSelectedId(null)` vira `setSelected(null)`.
- Efeito `?novo=1`: `if (!editing) openEditor(null);` no lugar de `setEditingDraft(null); setSelectedId(null); setEditing(true);`.
- Efeito `?editar=&empresa=`: troque `if (companyId !== requestedCompany) { setCompanyId(requestedCompany); return; }` por
  ```tsx
      const inView = multiple?.ids.includes(requestedCompany) ?? false;
      if (!inView) { if (multiple) scope.clear(); if (companyId !== requestedCompany) { setCompanyId(requestedCompany); return; } } // Spec 7.3: empresa fora da visão = seleção única, mesmo que já seja a ativa
  ```
  e, no `then`, `if (detail.status === 'CANCELED') openDetail(detail.id, requestedCompany); else openEditor(detail);`. Acrescente `multiple` e `scope.clear` às dependências do efeito.
- `openSale(sale)`: `if (sale.status === 'CANCELED') { openDetail(sale.id, sale.companyId); return; }` e `const detail = await api.sale(sale.companyId, sale.id); openEditor(detail);`.
- `resume(draft)`: `openEditor(draft);`.
- `created(sale)`: `changed(…, sale.companyId)` e `if (!existing) openDetail(sale.id, sale.companyId);`.
- Botões "Nova venda de serviço" (cabeçalho e estado vazio): `onClick={() => openEditor(null)}`; o do cabeçalho com `disabled={!multiple && !companyId}`.
- `<SaleEditor companyId={editorCompanyId} … onCompanyChange={changeEditorCompany} onDetails={editingDraft ? () => { setEditing(false); setEditingDraft(null); openDetail(editingDraft.id, editingDraft.companyId); } : undefined} />`.
- `{selected && <SaleDetailPanel companyId={selected.companyId} saleId={selected.id} onClose={() => setSelected(null)} onChanged={(message) => changed(message, selected.companyId)} onResume={resume} />}`.

- [ ] **Step 5: 403 da visão consolidada**

```tsx
  useEffect(() => {
    // Seleção desatualizada (vínculo ou contratação perdidos): volta para uma empresa, sem novas tentativas.
    if (multiple && list.error instanceof ApiError && list.error.status === 403) {
      scope.clear();
      setToast('Algumas empresas não estão mais disponíveis. Mostrando uma empresa.');
    }
  }, [list.error, multiple, scope.clear]);
```

(`ApiError` no import de `../../api/client`.)

- [ ] **Step 6: Rodar**

Run: `npm run frontend:typecheck` → Expected: sem erros (o compilador aponta qualquer `selectedId` esquecido).
Run: `npm run test:e2e -w frontend -- e2e/sales-overview.spec.ts` → Expected: 9 PASS.
Run: `npm run test:e2e -w frontend -- e2e/sale-attachments.spec.ts` → Expected: PASS (fluxo de empresa única, incluindo `?editar=`).

- [ ] **Step 7: Checkpoint**: `git grep -n "selectedId" -- frontend/src/features/sales/SalesPage.tsx` sem ocorrências; todas as escritas continuam passando `companyId` de uma empresa (`editorCompanyId` ou `selected.companyId`).

### Task 11: Verificação da Etapa 2

- [ ] **Step 1: Suítes e build**

Run: `npm run frontend:typecheck` e `npm run frontend:build` → Expected: sem erros.
Run: `npm run frontend:test:e2e` → Expected: todos PASS (`sales-overview`, `company-logo`, `sale-attachments`, `proposals`, `proposal-sale-review`, `users`).

- [ ] **Step 2: Verificação manual (frontend real + backend local)**
- Com `npm run backend:dev` e `npm run frontend:dev`, num usuário com 2 ou mais empresas: "Ver todas" lista pedidos das empresas com foto ou iniciais após o nº; o total confere com a soma manual dos pedidos não cancelados da primeira página quando há só uma página.
- Abrir um pedido de cada empresa na visão consolidada; editar e salvar um deles; a lista consolidada e o total se atualizam (invalidação do prefixo `['sales']`).
- Ir ao Financeiro: abre com a empresa ativa, seletor sem checkboxes; voltar ao Portal: visão consolidada preservada.
- Teclado: setas percorrem "Ver todas", empresas, "Ver selecionadas" e "Gerenciar"; Tab/Shift+Tab alcançam os checkboxes; Space marca; Escape fecha e devolve o foco ao gatilho.
- Leitor de tela (NVDA ou Narrador): a linha anuncia o nome da empresa; o botão de abrir anuncia "Abrir pedido N de Empresa".
- DevTools > Network: trocar de aba ou página na visão consolidada gera **uma** chamada a `/sales/overview` por mudança e nenhuma a `/sales` (sem N+1); as fotos vêm da consulta em lote do Plan 1.

- [ ] **Step 3: Checkpoint da Etapa 2**: enviar ao Revisor.

---

## Etapa final

### Task 12: Revisão integrada e critérios de aceite

- [ ] **Step 1: Suítes completas**

Run: `npm run typecheck`, `npm run db:check`, `cd backend && npm run test`, `npm run frontend:build`, `npm run frontend:test:e2e` → Expected: tudo verde.

- [ ] **Step 2: Matriz dos critérios de aceite (Spec, seção 12)**

| Critério | Evidência |
|---|---|
| 1 "Ver todas" lista as empresas ativas (qualquer conta), do mais recente, com empresa por linha | `sales-overview.test.ts` (all, ordem estável); E2E "lista consolidada…" |
| 2 Checkboxes, "Ver selecionadas", Esc descarta, nome volta para uma empresa | E2E "seletor: Ver todas…" e "lista consolidada…" |
| 3 Total por aba e busca, sem cancelados em Todos, exato em centavos | Teste "soma exata em centavos…"; E2E do total |
| 4 Nº repetido entre empresas abre cada pedido com sua empresa, sem trocar a visão | Teste "mesmo nº…"; E2E "abrir pedido usa a empresa da linha…" |
| 5 Nova venda: vazia com várias, preenchida com uma | E2E "Nova venda…" |
| 6 Nenhum dado de empresa sem vínculo ativo e contratação disponível; 403 sem dados | Testes de escopo (D, C, E, revalidação) |
| 7 Escritas só nos endpoints atuais; rota consolidada sem escrita | Teste "é somente leitura…"; Task 10 Step 7 |
| 8 > 50 empresas, parâmetros inválidos ou desconhecidos: 400 | Testes "recusa entrada inválida" e "all acima de 50" |
| 9 Demais telas: sem aviso, empresa ativa, seleção única; visão do Portal preservada | E2E "seletor fora do Portal…" |
| 10 Seleção por aba e não vaza para outro usuário na mesma aba | `useCompanyScope` ignora visão de outro `userId` (Task 7); verificação manual: logout e login com outro usuário na mesma aba volta à empresa única |
| 11 Empresa única e páginas atuais sem mudança | Caracterização de `GET /sales`; E2E existentes |
| 12 Teclado e leitor de tela | E2E de teclado; Task 11 Step 2 |

- [ ] **Step 3: Entrega ao usuário**: relatório consolidado com etapas, achados do Revisor e correções, testes executados, resultado do EXPLAIN e decisão do índice, e riscos remanescentes da Spec. **Sem commit.**

---

## Autorrevisão do Plan contra a Spec

- **Cobertura:** contratos 4.1–4.2 (Tasks 3, 4, 6); autorização e ameaças (Task 3); regra única de filtro e paginação (Tasks 1–3); agregação do total (Task 4); desempenho (Task 5); estado 7.1 (Task 7); seletor 7.2 (Task 8); Portal 7.3 (Tasks 9, 10); demais telas 7.4 (Task 8, teste "fora do Portal", sem mudar outras páginas); acessibilidade 7.5 (Tasks 8, 11); cache 7.6 (Tasks 9, 10); observabilidade (Task 3: `sales_overview_scope_denied`, `sales_overview_scope_too_large`); testes da seção 10; critérios da seção 12 (Task 12).
- **Desvio consciente:** `useCompanyScope` sem `selectSingle` (a empresa ativa fica no `SalesPage`); seleção única no Portal = `scope.clear()` + `changeCompany`. Comportamento idêntico ao da Spec.
- **Nomes consistentes:** `CompanyScopeGuard`, `companyScopeSchema`, `MAX_SCOPE_COMPANIES`, `listConditions`, `listItems`, `overview`, `listSalesOverviewSchema`, `SalesOverviewController`, `SalesOverview`, `CompanyScopeParam`, `useCompanyScope`, `CompanyScope`, `MultipleView`, `api.salesOverview`, `SaleCompany`, `openEditor`, `openDetail`, `changeEditorCompany`, `changed(message, saleCompanyId)`.
