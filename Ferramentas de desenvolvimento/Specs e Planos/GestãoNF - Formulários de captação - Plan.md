# GestãoNF - Formulários de captação - Plan

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans` para executar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`).
>
> **Regra do projeto:** nenhum passo faz commit. Todas as alterações ficam no working tree. Não use `git commit`, `git stash`, `git restore` nem `git reset`.

**Spec aprovada:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Formulários de captação - Spec.md` (29/11/2026). As referências `§n` e `Dn` apontam para ela.

**Goal:** permitir que a empresa crie formulários de captação com link público `/f/<slug>`, cujos envios viram entrada e card no CRM, com as respostas preservadas e filtráveis.

**Revisão de 30/11/2026.** Pedro confirmou acesso próprio a Formulários, com a área no tópico CRM. As permissões de leads e respostas continuam nas telas e APIs do CRM.

**Architecture:**
- Tudo fica dentro do módulo CRM do monólito NestJS/Fastify. Não há serviço, fila nem dependência nova.
- A definição do formulário fica em `crm_forms` (JSONB validado por Zod). As respostas ficam como snapshot em `crm_lead_entries.form_response`.
- O envio público roda numa transação única. Ele reaproveita a persistência do `LeadCaptureService`, depois de separar a resolução do ator (usuário ou formulário) da gravação.
- Concorrência: advisory locks em ordem fixa, `FOR SHARE`/`FOR UPDATE` e constraints.
- Frontend: tela `/formularios` (lista e construtor), página pública `/f/:slug` fora do `SessionGate` e um componente de renderização compartilhado entre o preview e a página pública.

**Tech Stack:**
- Backend: NestJS 12 + Fastify 5, Drizzle 0.45 + PostgreSQL 17, Zod 4, Vitest 5 com banco isolado.
- Frontend: React 19 + Vite, TanStack Query 5, react-router 7, CSS por funcionalidade.
- Permissões: pacote `@gestaonf/permissions`.

---

## Convenções de execução

**Pré-condição:** `npm run infra:up` (Postgres e Redis). O `.env` na raiz precisa ter `DATABASE_URL`, e os testes criam um banco isolado por arquivo.

**Comandos reais do repositório** (conferidos em `package.json`):

| Ação | Comando |
|---|---|
| Rodar um arquivo de teste do backend | `npm run test -w @gestaonf/api -- tests/<arquivo>.test.ts` |
| Rodar a suíte inteira do backend | `npm run backend:test` |
| Typecheck | `npm run backend:typecheck`, `npm run db:typecheck`, `npm run permissions:typecheck`, `npm run frontend:typecheck`; ou tudo com `npm run typecheck` |
| Testes do pacote de permissões | `npm run permissions:test` |
| Gerar migration | `npm run db:generate -w backend/database -- --name=<nome>`; para SQL manual, `npm run db:generate -w backend/database -- --custom --name=<nome>` |
| Conferir migrations | `npm run db:check` |
| Build do frontend | `npm run frontend:build` (`tsc -b && vite build`) |

O repositório não tem script de lint, então o lint não é critério de pronto.

**Testes:**
- `ArquivosMD/procedimento-padrao-testes.md` diz que os arquivos de teste são temporários. O precedente mais recente, o commit `607e1f6`, manteve `backend/tests/crm-status-automation.test.ts`.
- Este plano mantém os testes novos em `backend/tests/`. Se o Pedro preferir o procedimento, apague os arquivos de teste ao fim da revisão final integrada, mas mantenha `backend/tests/helpers/`.
- O frontend não tem infraestrutura de teste unitário. Ele é verificado por typecheck, build e o roteiro manual R1–R4 (Etapa 10).

**Pontos de risco alto, para o Revisor olhar com atenção:**
- Tarefas 1.2 e 1.3: migration de permissões e backfill, com CHECK do catálogo.
- Tarefa 2.2: refatoração da captação, que não pode mudar o comportamento manual nem o de propostas.
- Tarefas 4.3 a 4.5: match, ordem dos locks e concorrência.
- Tarefas 4.6 e 4.7: rota pública, throttle, honeypot, `bodyLimit` e `trustProxy`.

**Ordem dos locks no envio público:** comando → `crm_forms FOR SHARE` → advisory locks de match → funil (`destination`) → contato `FOR UPDATE`.
- É a mesma ordem relativa de funil → contato da captação manual (`lead-capture.service.ts`), o que evita deadlock com `addEntry`.
- **Não inverter.**

## Mapa de arquivos

**Backend: arquivos novos**

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/common/public-routes.ts` | Hook `onRoute` que aplica `bodyLimit` às rotas `POST /public/*` |
| `backend/src/common/trust-proxy.ts` | Leitura de `TRUST_PROXY` para o `FastifyAdapter` |
| `backend/src/common/request-throttle.service.ts` | Rate limit genérico com janela fixa no PostgreSQL |
| `backend/src/crm/form.schemas.ts` | Fonte única da definição de formulário, do slug, dos textos padrão e dos schemas de API |
| `backend/src/crm/form-answers.ts` | Validação das respostas do visitante contra a definição e montagem do snapshot |
| `backend/src/crm/forms.service.ts` | CRUD, slug, listagem, opções de filtro e contexto do preview |
| `backend/src/crm/forms.controller.ts` | Rotas autenticadas `/crm/forms` |
| `backend/src/crm/form-submission.service.ts` | Leitura pública, envio, match de contato e logs |
| `backend/src/crm/public-forms.controller.ts` | Rotas `/public/forms` |
| `backend/src/jobs/public-limits-cleanup-worker.service.ts` | Limpeza diária de `public_request_limits` |
| `backend/tests/helpers/crm-test-env.ts` | Banco isolado, seed de empresa e de membro, contexto Nest e app HTTP de teste |

**Backend: arquivos alterados**
- `backend/database/src/schema.ts`
- migrations `0052_crm_forms.sql` (gerada), `0053_crm_forms_guards.sql` e `0054_crm_forms_permissions_fix.sql` (manuais)
- `backend/src/main.ts`
- `backend/src/common/validate.ts`
- `backend/src/crm/lead-capture.service.ts`
- `backend/src/crm/crm-history.service.ts`
- `backend/src/crm/crm-query.ts`
- `backend/src/crm/crm.schemas.ts`
- `backend/src/crm/opportunities.service.ts`
- `backend/src/crm/crm-overview.controller.ts`
- `backend/src/crm/crm.module.ts`
- `backend/src/companies/company-logo.service.ts`
- `backend/src/jobs/worker.module.ts`

**Pacote de permissões:** `packages/permissions/src/catalog.ts`, `packages/permissions/src/screens.ts` e o novo `packages/permissions/src/forms-permissions.test.ts`.

**Frontend: arquivos novos**

| Arquivo | Responsabilidade |
|---|---|
| `frontend/src/features/crm/forms/FormsPage.tsx` | Listagem e roteamento interno (`?novo=1`, `?editar=<id>`) |
| `frontend/src/features/crm/forms/FormBuilder.tsx` | Tela dividida, salvar e confirmação |
| `frontend/src/features/crm/forms/form-builder-state.ts` | Reducer puro do rascunho |
| `frontend/src/features/crm/forms/FormFieldEditor.tsx` | Edição de um campo adicional |
| `frontend/src/features/crm/forms/PublicFormView.tsx` | Renderização compartilhada entre preview e página pública |
| `frontend/src/features/crm/forms/PublicFormPage.tsx` | Rota `/f/:slug` |
| `frontend/src/features/crm/forms/forms.css` | Estilos da funcionalidade |

**Frontend: arquivos alterados**
- `frontend/src/api/client.ts`
- `frontend/src/main.tsx`
- `frontend/src/features/permissions/screens.ts`
- `frontend/src/features/crm/crm-utils.ts`
- `frontend/src/features/crm/CrmPage.tsx`
- `frontend/src/features/crm/CrmOpportunityModal.tsx`

**Documentação**
- `ArquivosMD/adr-008-crm-leads-captacao-oportunidades.md`
- `ArquivosMD/crm-002-planejamento-funcional.md`
- `backend/src/crm/README.md`
- `backend/src/support/help/crm.md`
- `backend/src/support/help/formularios.md` (novo)

---

## Etapa 0: protótipo do `bodyLimit` e caracterização da captação

### Tarefa 0.1: helper de testes

**Files:**
- Create: `backend/tests/helpers/crm-test-env.ts`

O helper extrai o padrão de `backend/tests/crm-status-automation.test.ts` (banco isolado com migrations e `TestDatabaseModule`). O arquivo existente **não** é alterado.

- [ ] **Step 1: criar o helper**

```ts
import 'reflect-metadata';
import { Global, Module, type DynamicModule, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import * as s from '@gestaonf/database/schema';
import type { PermissionKey } from '@gestaonf/permissions';
import { DatabaseService } from '../../src/database/database.module.js';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
export type TestDb = ReturnType<typeof drizzle<typeof s>>;

export async function createTestDatabase(prefix: string) {
  const base = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!base) throw new Error('Defina DATABASE_URL para o teste isolado');
  const name = `gestaonf_${prefix}_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  if (!/^gestaonf_[a-z_]+_[a-f0-9]{12}$/.test(name)) throw new Error('Nome de banco isolado inválido');
  const admin = postgres(base, { max: 1, onnotice: () => {} });
  await admin.unsafe(`CREATE DATABASE "${name}"`);
  const url = new URL(base); url.pathname = `/${name}`;
  const client = postgres(url.toString(), { max: 20, onnotice: () => {} });
  const folder = fileURLToPath(new URL('../../database/drizzle', import.meta.url));
  const migrations = readMigrationFiles({ migrationsFolder: folder });
  const db = drizzle(client, { schema: s });
  let applied = 0;
  return {
    db, client,
    /** Aplica as migrations pendentes; com `count`, só as próximas `count`. */
    async migrate(count = migrations.length - applied) {
      for (const m of migrations.slice(applied, applied + count)) for (const st of m.sql) await client.unsafe(st);
      applied += count;
    },
    pending: () => migrations.length - applied,
    async drop() { await client.end(); await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`); await admin.end(); },
  };
}

export async function seedCompany(db: TestDb, tradeName = 'Empresa de teste') {
  const [user] = await db.insert(s.users).values({ name: 'Titular', email: `${randomUUID()}@example.test` }).returning();
  const [account] = await db.insert(s.accounts).values({ ownerUserId: user.id, name: 'Conta', status: 'ACTIVE', requestKey: randomUUID(), requestHash: '0'.repeat(64) }).returning();
  await db.insert(s.accountSubscriptions).values({ accountId: account.id, status: 'ACTIVE', source: 'LEGACY_DEV' });
  const [company] = await db.insert(s.companies).values({ accountId: account.id, tradeName }).returning();
  await db.insert(s.companyUsers).values({ companyId: company.id, userId: user.id, role: 'OWNER' });
  return { ownerId: user.id, accountId: account.id, companyId: company.id };
}

export async function seedMember(db: TestDb, seed: { accountId: string; companyId: string }, roleLabel: 'MANAGER' | 'COLLABORATOR', permissions: PermissionKey[]) {
  const [user] = await db.insert(s.users).values({ name: 'Membro', email: `${randomUUID()}@example.test` }).returning();
  await db.insert(s.companyUsers).values({ companyId: seed.companyId, userId: user.id, role: roleLabel });
  await db.insert(s.accountMembers).values({ accountId: seed.accountId, userId: user.id, roleLabel, permissions });
  return user.id;
}

function databaseModule(db: TestDb): DynamicModule {
  @Global() @Module({}) class TestDatabaseModule {}
  return { module: TestDatabaseModule, global: true, providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] };
}
export async function createContext(db: TestDb, feature: Type) {
  @Module({ imports: [databaseModule(db), feature] }) class TestApp {}
  return NestFactory.createApplicationContext(TestApp, { logger: false });
}
/** App HTTP real (Fastify). `prepare` roda antes de `init`, como em `main.ts`. */
export async function createHttpApp(db: TestDb, feature: Type, prepare?: (app: NestFastifyApplication) => void | Promise<void>) {
  @Module({ imports: [databaseModule(db), feature] }) class TestHttpApp {}
  const app = await NestFactory.create<NestFastifyApplication>(TestHttpApp, new FastifyAdapter({ trustProxy: true }), { logger: false });
  await prepare?.(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}
```

> Se a inserção em `seedMember` falhar por coluna obrigatória extra em `account_members` ou `company_users`, confira o schema (`backend/database/src/schema.ts`: `accountMembers` ~l.98, `companyUsers` ~l.440) e complete os valores no helper. Não altere o schema.

- [ ] **Step 2: typecheck**

Run: `npm run backend:typecheck`. Expected: sem erros.

**Pronto quando:** o helper compila.

### Tarefa 0.2: protótipo do `bodyLimit` por rota (risco alto)

**Files:**
- Create: `backend/src/common/public-routes.ts`
- Test: `backend/tests/public-route-limits.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Body, Controller, HttpCode, Module, Post } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createHttpApp, createTestDatabase } from './helpers/crm-test-env.js';
import { PUBLIC_BODY_LIMIT, registerPublicRouteLimits } from '../src/common/public-routes.js';

@Controller() class EchoController {
  @Post('public/echo') @HttpCode(200) pub(@Body() b: unknown) { return { ok: !!b }; }
  @Post('private/echo') @HttpCode(200) priv(@Body() b: unknown) { return { ok: !!b }; }
}
@Module({ controllers: [EchoController] }) class EchoModule {}

let env: Awaited<ReturnType<typeof createTestDatabase>>, app: NestFastifyApplication;
beforeAll(async () => {
  env = await createTestDatabase('public_routes');
  app = await createHttpApp(env.db, EchoModule, (a) => registerPublicRouteLimits(a.getHttpAdapter().getInstance()));
});
afterAll(async () => { await app?.close(); await env?.drop(); });

const post = (url: string, bytes: number) => app.inject({ method: 'POST', url, headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ t: 'x'.repeat(bytes) }) });
describe('bodyLimit por rota (Spec §11.3)', () => {
  it('recusa corpo acima do limite em POST /public/*', async () => { expect((await post('/public/echo', PUBLIC_BODY_LIMIT + 10)).statusCode).toBe(413); });
  it('aceita corpo dentro do limite', async () => { expect((await post('/public/echo', 1000)).statusCode).toBe(200); });
  it('não altera rotas privadas', async () => { expect((await post('/private/echo', PUBLIC_BODY_LIMIT + 10)).statusCode).toBe(200); });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/public-route-limits.test.ts`. Expected: FAIL por módulo inexistente (`public-routes.js`).

- [ ] **Step 3: implementar**

```ts
import type { FastifyInstance } from 'fastify';

/** Spec §9 e §11.3: corpo pequeno nas rotas públicas; as demais mantêm o padrão do Fastify (1 MiB). */
export const PUBLIC_BODY_LIMIT = 64 * 1024;

/** Chamar antes de `app.init()`/`listen()`: o hook só vale para rotas registradas depois dele. */
export function registerPublicRouteLimits(fastify: FastifyInstance) {
  fastify.addHook('onRoute', (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    if (route.url.startsWith('/public/') && methods.includes('POST')) route.bodyLimit = PUBLIC_BODY_LIMIT;
  });
}
```

- [ ] **Step 4: rodar e ver passar**

Mesmo comando. Expected: 3 PASS.

- [ ] **Step 5: decisão do protótipo**

Se "recusa corpo acima do limite" não passar (por exemplo, porque o Nest registra as rotas antes do hook), **pare a etapa** e devolva ao Arquiteto como lacuna de *Planejamento*, com a saída do teste. Não improvise outro mecanismo.

**Pronto quando:** os 3 testes passam. O `main.ts` só é alterado na Tarefa 4.7.

### Tarefa 0.3: caracterização da captação atual

**Files:**
- Test: `backend/tests/lead-capture-characterization.test.ts`

Estes testes fixam o comportamento **antes** da Etapa 2. Precisam passar já na primeira execução, porque são de caracterização (não há fase vermelha).

- [ ] **Step 1: escrever os testes**

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { CrmModule } from '../src/crm/crm.module.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { createEntrySchema, createLeadSchema } from '../src/crm/crm.schemas.js';
import { createContext, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>, app: INestApplicationContext, capture: LeadCaptureService;
let seed: Awaited<ReturnType<typeof seedCompany>>;
const ctx = () => ({ userId: seed.ownerId, companyId: seed.companyId });
beforeAll(async () => { env = await createTestDatabase('capture_char'); await env.migrate(); app = await createContext(env.db, CrmModule); capture = app.get(LeadCaptureService); });
afterAll(async () => { await app?.close(); await env?.drop(); });
beforeEach(async () => { seed = await seedCompany(env.db); });
async function first<T>(rows: Promise<T[]>) { const list = await rows; return list[0]; }

describe('captação manual (caracterização)', () => {
  it('cria contato, entrada MANUAL, card NEW e 3 atividades USER', async () => {
    const r = await capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'Ana', email: 'ANA@X.COM ', phone: '(11) 98888-7777' } }), randomUUID());
    expect(await first(env.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, r.leadId))))
      .toMatchObject({ email: 'ana@x.com', phoneKey: '5511988887777', assignedUserId: seed.ownerId, createdByUserId: seed.ownerId });
    expect(await first(env.db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.id, r.entryId))))
      .toMatchObject({ captureKind: 'MANUAL', actorUserId: seed.ownerId, commandNamespace: 'manual:lead:' + seed.ownerId });
    expect(await first(env.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, r.opportunityId))))
      .toMatchObject({ commercialStatus: 'NEW', title: 'Atendimento de Ana', assignedUserId: seed.ownerId });
    const acts = await env.db.select().from(s.crmActivities).where(eq(s.crmActivities.contactId, r.leadId));
    expect(acts.map(a => [a.kind, a.actorType, a.actorUserId].join('|')).sort())
      .toEqual(['CONTACT_CREATED', 'ENTRY_RECEIVED', 'OPPORTUNITY_CREATED'].map(k => [k, 'USER', seed.ownerId].join('|')));
  });
  it('mesma chave e mesmo corpo devolvem os mesmos IDs; corpo diferente dá 409', async () => {
    const key = randomUUID(), input = createLeadSchema.parse({ lead: { name: 'Bia' } });
    const [a, b] = await Promise.all([capture.create(ctx(), input, key), capture.create(ctx(), input, key)]);
    expect(b).toEqual(a);
    await expect(capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'Outra' } }), key)).rejects.toMatchObject({ status: 409 });
  });
  it('nova entrada em contato existente cria entrada e card, sem novo contato', async () => {
    const a = await capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'Caio' } }), randomUUID());
    const b = await capture.addEntry(ctx(), a.leadId, createEntrySchema.parse({}), randomUUID());
    expect(b.leadId).toBe(a.leadId);
    expect(b.opportunityId).not.toBe(a.opportunityId);
    expect(await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.companyId, seed.companyId))).toHaveLength(1);
  });
  it('captureInTx compõe na transação do chamador (caminho de propostas)', async () => {
    const r = await env.db.transaction(tx => capture.captureInTx(ctx(), createLeadSchema.parse({ lead: { name: 'Davi' } }), randomUUID(), tx));
    const card = await first(env.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, r.opportunityId)));
    expect(card.contactId).toBe(r.leadId);
  });
});
```

- [ ] **Step 2: rodar**

Run: `npm run test -w @gestaonf/api -- tests/lead-capture-characterization.test.ts`. Expected: 4 PASS.

Se algum falhar, ajuste o **teste** ao comportamento real (é caracterização) e registre o ajuste na entrega. Não altere código de produção nesta tarefa.

**Pronto quando:** os 4 testes passam contra o código atual.

---

## Etapa 1: permissões, schema e migrations

### Tarefa 1.1: chaves `forms.*` no catálogo

**Files:**
- Modify: `packages/permissions/src/catalog.ts` (`PERMISSION_KEYS`, `PERMISSIONS`, `PermissionAreaId`, `PERMISSION_TOPICS`)
- Test: `packages/permissions/src/forms-permissions.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { PERMISSION_KEYS, PERMISSION_TOPICS, PERMISSIONS } from './catalog.js';
import { closure } from './graph.js';

describe('permissões de Formulários (Spec §8)', () => {
  it('existem as quatro chaves com as dependências da Spec', () => {
    expect(PERMISSION_KEYS).toEqual(expect.arrayContaining(['forms.access', 'forms.create', 'forms.edit', 'forms.delete']));
    expect(PERMISSIONS['forms.access'].requires).toEqual([]);
    for (const k of ['forms.create', 'forms.edit', 'forms.delete'] as const) expect(PERMISSIONS[k].requires).toEqual(['forms.access']);
    expect([...closure(['forms.delete'])].sort()).toEqual(['forms.access', 'forms.delete']);
  });
  it('aparecem como área Formulários do tópico CRM, depois de Propostas', () => {
    const crm = PERMISSION_TOPICS.find(t => t.id === 'crm')!;
    expect(crm.areas.map(a => a.id)).toEqual(['crm', 'agenda', 'proposals', 'forms']);
    expect(crm.areas[3]).toMatchObject({ label: 'Formulários', keys: ['forms.access', 'forms.create', 'forms.edit', 'forms.delete'] });
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run permissions:test`. Expected: FAIL (`forms.access` ausente).

- [ ] **Step 3: implementar**

Em `PERMISSION_KEYS`, logo depois da linha das chaves `proposals.*`, acrescente:

```ts
  'forms.access', 'forms.create', 'forms.edit', 'forms.delete',
```

Em `PERMISSIONS`, depois de `proposals.settings`:

```ts
  'forms.access': { label: 'Acessar Formulários', requires: [] },
  'forms.create': { label: 'Criar formulários', requires: ['forms.access'] },
  'forms.edit': { label: 'Alterar formulários', requires: ['forms.access'], description: 'Inclui ativar e desativar' },
  'forms.delete': { label: 'Excluir formulários', requires: ['forms.access'] },
```

`PermissionAreaId` passa a ser `PermissionTopicId | 'agenda' | 'proposals' | 'forms'`. No tópico CRM, depois da área `proposals`, acrescente:

```ts
    { id: 'forms', label: 'Formulários', keys: byPrefix('forms') },
```

- [ ] **Step 4: rodar e ver passar**

Run: `npm run permissions:test && npm run permissions:typecheck`. Expected: PASS e sem erros de tipo.

- [ ] **Step 5: conferir os consumidores**

Run: `npm run typecheck`. Expected: sem erros.

Se algum `Record` indexado por área ou chave no frontend reclamar, complete a entrada `forms` seguindo o padrão das vizinhas. Essa é a única alteração de frontend admitida nesta tarefa.

**Pronto quando:** os testes e o typecheck de todos os workspaces passam.

### Tarefa 1.2: schema Drizzle e migration gerada `0052_crm_forms`

**Files:**
- Modify: `backend/database/src/schema.ts`. Insira `crmForms` **antes** de `crmLeadEntries` (depois de `crmPipelineStages`, ~l.1672), acrescente colunas e constraints em `crmLeadEntries` (~l.1673-1714) e insira `publicRequestLimits` logo após `invitationRequestLimits` (~l.111).
- Create (gerado): `backend/database/drizzle/0052_crm_forms.sql` e o snapshot em `meta/`.

- [ ] **Step 1: tabela `crm_forms`**

```ts
export const crmForms = pgTable('crm_forms', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  name: varchar('name', { length: 200 }).notNull(),
  slug: varchar('slug', { length: 60 }).notNull(),
  publicTitle: varchar('public_title', { length: 200 }),
  description: varchar('description', { length: 1000 }),
  fields: jsonb('fields').$type<Record<string, unknown>[]>().notNull(),
  thankYouMessage: varchar('thank_you_message', { length: 500 }),
  privacyPolicyUrl: varchar('privacy_policy_url', { length: 500 }),
  status: varchar('status', { length: 10 }).default('ACTIVE').notNull(),
  createdByUserId: uuid('created_by_user_id'),
  updatedByUserId: uuid('updated_by_user_id'),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  deletedByUserId: uuid('deleted_by_user_id'),
  commandNamespace: varchar('command_namespace', { length: 160 }).notNull(),
  idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  ...timestamps,
  version: integer('version').default(1).notNull(),
}, (t) => [
  unique('crm_forms_company_id_uq').on(t.companyId, t.id),
  unique('crm_forms_slug_uq').on(t.slug),
  unique('crm_forms_command_uq').on(t.companyId, t.commandNamespace, t.idempotencyKey),
  foreignKey({ name: 'crm_forms_creator_fk', columns: [t.companyId, t.createdByUserId], foreignColumns: [companyUsers.companyId, companyUsers.userId] }).onDelete('restrict'),
  foreignKey({ name: 'crm_forms_updater_fk', columns: [t.companyId, t.updatedByUserId], foreignColumns: [companyUsers.companyId, companyUsers.userId] }).onDelete('restrict'),
  foreignKey({ name: 'crm_forms_deleter_fk', columns: [t.companyId, t.deletedByUserId], foreignColumns: [companyUsers.companyId, companyUsers.userId] }).onDelete('restrict'),
  check('crm_forms_name_chk', sql`length(btrim(${t.name})) > 0`),
  check('crm_forms_slug_chk', sql`${t.slug} ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'`),
  check('crm_forms_fields_chk', sql`jsonb_typeof(${t.fields}) = 'array'`),
  check('crm_forms_status_chk', sql`${t.status} IN ('ACTIVE','INACTIVE')`),
  check('crm_forms_privacy_url_chk', sql`${t.privacyPolicyUrl} IS NULL OR ${t.privacyPolicyUrl} LIKE 'https://%'`),
  check('crm_forms_deleted_chk', sql`(${t.deletedAt} IS NULL) = (${t.deletedByUserId} IS NULL)`),
  check('crm_forms_version_chk', sql`${t.version} >= 1`),
  check('crm_forms_key_chk', sql`length(btrim(${t.idempotencyKey})) > 0 AND ${t.requestHash} ~ '^[a-f0-9]{64}$'`),
  index('crm_forms_list_idx').on(t.companyId, t.updatedAt.desc(), t.id.desc()).where(sql`${t.deletedAt} IS NULL`),
]);
```

- [ ] **Step 2: colunas em `crmLeadEntries`**

Acrescente depois de `requestHash`:

```ts
  formId: uuid('form_id'),
  formResponse: jsonb('form_response').$type<Record<string, unknown>>(),
```

E no array de constraints:

```ts
  foreignKey({ name: 'crm_entries_form_fk', columns: [t.companyId, t.formId], foreignColumns: [crmForms.companyId, crmForms.id] }).onDelete('restrict'),
  check('crm_entries_form_kind_chk', sql`${t.formId} IS NULL OR ${t.captureKind} = 'FORM'`),
  check('crm_entries_form_response_chk', sql`(${t.formId} IS NULL) = (${t.formResponse} IS NULL) AND (${t.formResponse} IS NULL OR jsonb_typeof(${t.formResponse}) = 'object')`),
  index('crm_entries_form_idx').on(t.companyId, t.formId, t.receivedAt.desc(), t.id.desc()).where(sql`${t.formId} IS NOT NULL`),
```

- [ ] **Step 3: tabela `public_request_limits`**

```ts
export const publicRequestLimits = pgTable('public_request_limits', {
  key: char('key', { length: 64 }).primaryKey(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  count: integer('count').notNull(),
}, t => [index('public_request_limits_started_idx').on(t.startedAt)]);
```

- [ ] **Step 4: gerar a migration**

Run: `npm run db:generate -w backend/database -- --name=crm_forms`

Expected: cria `backend/database/drizzle/0052_crm_forms.sql` com:
- a criação de `crm_forms` e `public_request_limits`;
- as colunas novas de `crm_lead_entries`;
- **o DROP e o ADD de `account_members_permissions_chk` e `user_invitations_permissions_chk` com as chaves `forms.*`**, porque o catálogo mudou na Tarefa 1.1.

Abra o arquivo e confira. Se os CHECKs de permissões não aparecerem, a Tarefa 1.1 não foi aplicada: pare.

- [ ] **Step 5: conferir**

Run: `npm run db:check && npm run db:typecheck && npm run backend:typecheck`. Expected: sem erros.

**Pronto quando:** a migration foi gerada, revisada e o typecheck está verde. O teste fica na Tarefa 1.3.

### Tarefa 1.3: migration manual `0053_crm_forms_guards` (trigger e backfill; risco alto)

**Files:**
- Create: `backend/database/drizzle/0053_crm_forms_guards.sql`, via `npm run db:generate -w backend/database -- --custom --name=crm_forms_guards`, que cria o arquivo vazio e a entrada no journal.
- Test: `backend/tests/crm-forms-schema.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { createTestDatabase, seedCompany, seedMember } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let seed: Awaited<ReturnType<typeof seedCompany>>, manager: string, collaborator: string;
const FORMS = ['forms.access', 'forms.create', 'forms.edit', 'forms.delete'];
const formRow = (companyId: string, slug: string) => ({ companyId, name: 'Campanha', slug, fields: [], commandNamespace: 't', idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64) });
const pgCode = (e: unknown) => (e as { code?: string; cause?: { code?: string } }).code ?? (e as { cause?: { code?: string } }).cause?.code;

beforeAll(async () => {
  env = await createTestDatabase('forms_schema');
  await env.migrate(env.pending() - 1);              // tudo antes da 0053
  seed = await seedCompany(env.db);
  manager = await seedMember(env.db, seed, 'MANAGER', ['crm.access']);
  collaborator = await seedMember(env.db, seed, 'COLLABORATOR', ['crm.access']);
  await env.migrate();                                 // aplica a 0053
});
afterAll(async () => { await env?.drop(); });

describe('backfill de permissões (D23)', () => {
  it('MANAGER recebe forms.* e tem a versão incrementada; COLLABORATOR não recebe', async () => {
    const [m] = await env.db.select().from(s.accountMembers).where(eq(s.accountMembers.userId, manager));
    const [c] = await env.db.select().from(s.accountMembers).where(eq(s.accountMembers.userId, collaborator));
    expect(m.permissions).toEqual(['crm.access', ...FORMS]);
    expect(m.version).toBe(2);
    expect(c.permissions).toEqual(['crm.access']);
    expect(c.version).toBe(1);
  });
});
describe('crm_forms: integridade (Spec §5.1)', () => {
  it('slug é único global, entre empresas', async () => {
    const other = await seedCompany(env.db, 'Outra');
    await env.db.insert(s.crmForms).values(formRow(seed.companyId, 'orcamento'));
    await expect(env.db.insert(s.crmForms).values(formRow(other.companyId, 'orcamento'))).rejects.toSatisfy((e) => pgCode(e) === '23505');
  });
  it('trigger recusa mudança de slug', async () => {
    const [f] = await env.db.insert(s.crmForms).values(formRow(seed.companyId, 'imutavel')).returning();
    await expect(env.db.update(s.crmForms).set({ slug: 'novo-slug' }).where(eq(s.crmForms.id, f.id))).rejects.toSatisfy((e) => pgCode(e) === '23514');
  });
  it('linha excluída é imutável', async () => {
    const [f] = await env.db.insert(s.crmForms).values(formRow(seed.companyId, 'excluido')).returning();
    await env.db.update(s.crmForms).set({ deletedAt: new Date(), deletedByUserId: seed.ownerId }).where(eq(s.crmForms.id, f.id));
    await expect(env.db.update(s.crmForms).set({ name: 'X' }).where(eq(s.crmForms.id, f.id))).rejects.toSatisfy((e) => pgCode(e) === '23514');
  });
  it('slug fora do padrão é recusado pelo CHECK', async () => {
    await expect(env.db.insert(s.crmForms).values(formRow(seed.companyId, 'Ab'))).rejects.toSatisfy((e) => pgCode(e) === '23514');
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/crm-forms-schema.test.ts`. Expected: FAIL no backfill e nos testes do trigger.

- [ ] **Step 3: implementar a migration**

Conteúdo de `0053_crm_forms_guards.sql`, no mesmo estilo de `0050_crm_proposal_soft_delete_trigger.sql`:

```sql
-- Spec Formulários de captação §5.1: slug imutável e formulário excluído imutável.
CREATE OR REPLACE FUNCTION crm_form_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Deleted form is immutable' USING ERRCODE = '23514';
  END IF;
  IF NEW.slug IS DISTINCT FROM OLD.slug THEN
    RAISE EXCEPTION 'Form slug is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER crm_forms_guard BEFORE UPDATE ON crm_forms FOR EACH ROW EXECUTE FUNCTION crm_form_guard();
--> statement-breakpoint
-- D23: ADMIN legado já foi mapeado para MANAGER na 0041. O titular recebe tudo pelo resolvedor.
UPDATE account_members
SET permissions = permissions || ARRAY(
      SELECT k FROM unnest(ARRAY['forms.access','forms.create','forms.edit','forms.delete']::text[]) AS k
      WHERE NOT (k = ANY(permissions))),
    version = version + 1,
    updated_at = now()
WHERE role_label IN ('OWNER','MANAGER')
  AND NOT (permissions @> ARRAY['forms.access','forms.create','forms.edit','forms.delete']::text[]);
```

- [ ] **Step 4: rodar e ver passar**

Mesmo comando. Expected: 5 PASS. Depois, `npm run db:check`. Expected: sem erros.

- [ ] **Step 5: aplicar no banco local**

Run: `npm run db:migrate`. Expected: aplica 0052 e 0053 sem erro.

- [ ] **Step 6: corrigir a elegibilidade da concessão inicial**

Preserve as migrations 0052 e 0053, que já foram aplicadas localmente. Gere a 0054 com `npm run db:generate -w backend/database -- --custom --name=crm_forms_permissions_fix`. Retire somente as quatro chaves de Formulários concedidas pela 0053 a linhas com rótulo OWNER ou ao titular real com rótulo MANAGER. O titular já tem acesso integral pelo resolvedor. Preserve as demais chaves em ordem e os convites. Incremente versão e data das linhas efetivamente corrigidas. Gestores não titulares conservam as quatro chaves mesmo sem `crm.access`.

Valide a cadeia com MANAGER com e sem CRM, colaborador, OWNER por rótulo, titular e convites. Confira a resolução de permissões e o ciclo GET → PUT de acesso. Nas tarefas 3.3 e 5.1, teste na API que `forms.access` e `forms.create` permitem listar definições e criar. As rotas de leads, negociações, opções de filtro e detalhes seguem `crm.access`. Teste também o caso inverso com CRM e sem Formulários.

Aplique a cadeia antes de disponibilizar o catálogo e com os processos de escrita parados no ambiente de implantação. No banco local que já recebeu a 0053, confirme zero candidatos. Compare permissões, versões e datas de membros e convites antes e depois de `npm run db:migrate`.

**Pronto quando:** os testes passam, `db:check` está limpo e a cadeia até 0054 foi aplicada e verificada localmente.

**Revisor:**
- O backfill é idempotente, pelo `NOT (permissions @> …)`.
- Os pendentes de `user_invitations` não são alterados.
- O CHECK do catálogo aceita as chaves novas antes do backfill, porque a 0052 roda antes da 0053.

---

## Etapa 2: histórico com ator e refatoração da captação (risco alto)

### Tarefa 2.1: `CrmHistoryService.recordAs`

**Files:**
- Modify: `backend/src/crm/crm-history.service.ts:13-16`

- [ ] **Step 1: implementar**

O comportamento de `record` é preservado; quem garante isso é a caracterização da 0.3.

```ts
export type HistoryActor = { type: 'USER'; userId: string; causeReference?: string } | { type: 'INTEGRATION'; userId: null; causeReference: string };

  record(tx: CrmTx, a: CrmAccess, data: Omit<typeof crmActivities.$inferInsert, 'companyId' | 'actorType' | 'actorUserId'>) {
    return this.recordAs(tx, a.companyId, { type: 'USER', userId: a.userId }, data);
  }
  /** Atividade de um ator sem sessão (formulário público): `INTEGRATION`, sem usuário, com a causa rastreável. */
  recordAs(tx: CrmTx, companyId: string, actor: HistoryActor, data: Omit<typeof crmActivities.$inferInsert, 'companyId' | 'actorType' | 'actorUserId'>) {
    const timestamps = data.kind === 'STATUS_CHANGED' ? statusChangeTimestamps(data) : {};
    return tx.insert(crmActivities).values({ ...data, ...timestamps, companyId, actorType: actor.type, actorUserId: actor.userId,
      causeReference: data.causeReference ?? actor.causeReference ?? null }).returning();
  }
```

- [ ] **Step 2: rodar a caracterização**

Run: `npm run test -w @gestaonf/api -- tests/lead-capture-characterization.test.ts tests/crm-status-automation.test.ts`. Expected: PASS.

**Pronto quando:** os dois arquivos passam sem alteração nos testes.

### Tarefa 2.2: separar a resolução do ator da persistência e criar `captureFormInTx`

**Files:**
- Modify: `backend/src/crm/lead-capture.service.ts` (`captureInTx` e `destination`)
- Test: `backend/tests/lead-capture-form.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { CrmModule } from '../src/crm/crm.module.js';
import { LeadCaptureService, type FormCapture } from '../src/crm/lead-capture.service.js';
import { createLeadSchema } from '../src/crm/crm.schemas.js';
import { createContext, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>, app: INestApplicationContext, capture: LeadCaptureService;
let seed: Awaited<ReturnType<typeof seedCompany>>, formId: string;
beforeAll(async () => { env = await createTestDatabase('capture_form'); await env.migrate(); app = await createContext(env.db, CrmModule); capture = app.get(LeadCaptureService); });
afterAll(async () => { await app?.close(); await env?.drop(); });
beforeEach(async () => {
  seed = await seedCompany(env.db);
  const [f] = await env.db.insert(s.crmForms).values({ companyId: seed.companyId, name: 'Campanha Black Friday', slug: 'bf-' + randomUUID().slice(0, 8), fields: [], commandNamespace: 't', idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64) }).returning();
  formId = f.id;
});
const input = (over: Partial<FormCapture> = {}): FormCapture => ({
  companyId: seed.companyId, formId, formName: 'Campanha Black Friday',
  profile: { name: 'Lia', email: 'lia@x.com', phone: '11 98888-1111', phoneKey: '5511988881111' },
  utm: { utmSource: 'instagram' }, formResponse: { formVersion: 1, answers: [], consent: { text: 't', acceptedAt: new Date().toISOString(), privacyPolicyUrl: null } },
  key: randomUUID(), hash: 'b'.repeat(64), ...over,
});

describe('captureFormInTx (Spec §7.2)', () => {
  it('contato novo sem responsável; entrada FORM; card com título do formulário; histórico INTEGRATION', async () => {
    const r = await env.db.transaction(tx => capture.captureFormInTx(tx, input()));
    expect(r.contactReused).toBe(false);
    const [c] = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, r.leadId));
    const [e] = await env.db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.id, r.entryId));
    const [o] = await env.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, r.opportunityId));
    expect(c).toMatchObject({ name: 'Lia', email: 'lia@x.com', phoneKey: '5511988881111', assignedUserId: null, createdByUserId: null });
    expect(e).toMatchObject({ captureKind: 'FORM', formId, actorUserId: null, commandNamespace: 'form:' + formId, utmSource: 'instagram', sourceLabel: null });
    expect(e.submittedContact).toEqual({ name: 'Lia', email: 'lia@x.com', phone: '11 98888-1111' });
    expect(o).toMatchObject({ title: 'Campanha Black Friday', commercialStatus: 'NEW', assignedUserId: null, primaryServiceId: null, createdByUserId: null });
    const acts = await env.db.select().from(s.crmActivities).where(eq(s.crmActivities.contactId, r.leadId));
    expect(acts.map(a => a.kind).sort()).toEqual(['CONTACT_CREATED', 'ENTRY_RECEIVED', 'OPPORTUNITY_CREATED']);
    for (const a of acts) expect(a).toMatchObject({ actorType: 'INTEGRATION', actorUserId: null, causeReference: 'form:' + formId });
  });
  it('candidato ativo é reaproveitado sem alterar o contato', async () => {
    const m = await capture.create({ userId: seed.ownerId, companyId: seed.companyId }, createLeadSchema.parse({ lead: { name: 'Lia Original', email: 'outra@x.com' } }), randomUUID());
    const [before] = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, m.leadId));
    const r = await env.db.transaction(tx => capture.captureFormInTx(tx, input({ candidateContactId: m.leadId })));
    expect(r).toMatchObject({ leadId: m.leadId, contactReused: true });
    const [after] = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, m.leadId));
    expect(after).toEqual(before);
    const kinds = (await env.db.select().from(s.crmActivities).where(eq(s.crmActivities.entryId, r.entryId))).map(a => a.kind).sort();
    expect(kinds).toEqual(['ENTRY_RECEIVED', 'OPPORTUNITY_CREATED']);
  });
  it('candidato arquivado não é reaproveitado: cria contato novo', async () => {
    const m = await capture.create({ userId: seed.ownerId, companyId: seed.companyId }, createLeadSchema.parse({ lead: { name: 'Arquivada' } }), randomUUID());
    await env.db.update(s.crmContacts).set({ archivedAt: new Date() }).where(eq(s.crmContacts.id, m.leadId));
    const r = await env.db.transaction(tx => capture.captureFormInTx(tx, input({ candidateContactId: m.leadId })));
    expect(r.contactReused).toBe(false);
    expect(r.leadId).not.toBe(m.leadId);
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/lead-capture-form.test.ts`. Expected: FAIL (`captureFormInTx` não existe).

- [ ] **Step 3: implementar a refatoração**

Em `lead-capture.service.ts`:

1. Mude `destination(tx, a, requestedId)` para `destination(tx, companyId: string, createdByUserId: string | null, requestedId?: string)`. Substitua `a.companyId` por `companyId` e `a.userId` por `createdByUserId`; o corpo continua igual. Atualize a chamada em `captureInTx` para `this.destination(tx, ctx.companyId, ctx.userId, input.pipelineId)`.
2. Acrescente os tipos e o núcleo compartilhado:

```ts
import type { HistoryActor } from './crm-history.service.js';
type Contact = typeof crmContacts.$inferSelect;
type PersistCapture = {
  companyId: string; actor: HistoryActor; destination: { pipelineId: string; stageId: string };
  contact: { existing: Contact } | { create: Omit<typeof crmContacts.$inferInsert, 'companyId'> };
  entry: Omit<typeof crmLeadEntries.$inferInsert, 'companyId' | 'contactId' | 'actorUserId'>;
  card: { title: string; primaryServiceId: string | null; assignedUserId: string | null };
};
export type FormCapture = {
  companyId: string; formId: string; formName: string;
  /** Resultado do match (Spec §7.2 passo 5). É travado e revalidado aqui, DEPOIS do lock do funil. */
  candidateContactId?: string;
  profile: { name: string; email: string; phone: string; phoneKey: string };
  utm: Partial<Record<'utmSource' | 'utmMedium' | 'utmCampaign' | 'utmContent' | 'utmTerm', string | null>>;
  formResponse: Record<string, unknown>;
  key: string; hash: string;
};
```

3. Implemente a persistência única: é o único lugar que grava contato, entrada, card e histórico de uma captação.

```ts
  private async persistInTx(tx: CrmTx, p: PersistCapture) {
    let contact: Contact;
    if ('existing' in p.contact) contact = p.contact.existing;
    else {
      [contact] = await tx.insert(crmContacts).values({ ...p.contact.create, companyId: p.companyId }).returning();
      await this.history.recordAs(tx, p.companyId, p.actor, { contactId: contact.id, kind: 'CONTACT_CREATED', changes: { name: contact.name } });
    }
    const [entry] = await tx.insert(crmLeadEntries).values({ ...p.entry, companyId: p.companyId, contactId: contact.id, actorUserId: p.actor.userId }).returning();
    const [card] = await tx.insert(crmOpportunities).values({
      companyId: p.companyId, contactId: contact.id, originEntryId: entry.id, ...p.destination,
      title: p.card.title.slice(0, 200), primaryServiceId: p.card.primaryServiceId, assignedUserId: p.card.assignedUserId, createdByUserId: p.actor.userId,
    }).returning();
    const ids = { contactId: contact.id, entryId: entry.id, opportunityId: card.id };
    await this.history.recordAs(tx, p.companyId, p.actor, { ...ids, kind: 'ENTRY_RECEIVED', changes: { captureKind: entry.captureKind, ...(entry.formId ? { formId: entry.formId } : {}) } });
    await this.history.recordAs(tx, p.companyId, p.actor, { ...ids, kind: 'OPPORTUNITY_CREATED', changes: { status: 'NEW', stageId: card.stageId } });
    return { leadId: contact.id, entryId: entry.id, opportunityId: card.id };
  }
```

4. Em `captureInTx`, mantenha todas as validações e a ordem atual (acesso → lock do comando → entrada anterior → `destination` → responsável → serviço → contato com lock). Troque só as gravações por:

```ts
      return this.persistInTx(tx, {
        companyId: ctx.companyId, actor: { type: 'USER', userId: ctx.userId }, destination,
        contact: contactId ? { existing: contact } : { create: {
          name: profile.name, organizationName: profile.organizationName ?? null, email: profile.email ?? null, phone: profile.phone ?? null,
          phoneKey: phoneKey(profile.phone), taxId: profile.taxId ?? null, taxIdKind: profile.taxIdKind ?? null, notes: profile.notes ?? null,
          assignedUserId: assignee, createdByUserId: ctx.userId } },
        entry: { captureKind: source?.kind ?? 'MANUAL', ...input.capture, sourceNamespace: source?.namespace ?? null, sourceEventId: source?.eventId ?? null,
          sourceFormReference: source?.formReference ?? null, externalCampaignId: source?.externalCampaignId ?? null, externalAdId: source?.externalAdId ?? null,
          primaryServiceId: input.interest.primaryServiceId ?? null, submittedContact: snapshot, commandNamespace: namespace, idempotencyKey: key, requestHash: hash },
        card: { title: input.title ?? service?.name ?? 'Atendimento de ' + (contactId ? contact.name : profile.name), primaryServiceId: input.interest.primaryServiceId ?? null, assignedUserId: cardAssignee },
      });
```

   Para isso, reorganize as variáveis locais: `profile` e `assignee` são resolvidos antes, no ramo sem `contactId`. Faça a validação (`validateDocument`, `policy.assignee`) antes de `persistInTx`. A validação do contato existente (`policy.contact` com lock e `activeContact`) continua antes, como hoje.

5. Implemente a captação de formulário:

```ts
  /** Spec §7.2: chamado por FormSubmissionService dentro da sua transação, depois do lock do comando, da leitura do formulário e dos locks de match. */
  async captureFormInTx(tx: CrmTx, c: FormCapture) {
    const destination = await this.destination(tx, c.companyId, null);        // lock do funil ANTES do lock do contato
    let existing: Contact | undefined;
    if (c.candidateContactId) {
      const [row] = await tx.select().from(crmContacts).where(and(eq(crmContacts.companyId, c.companyId), eq(crmContacts.id, c.candidateContactId))).for('update').limit(1);
      if (row && !row.archivedAt && (row.phoneKey === c.profile.phoneKey || row.email === c.profile.email)) {
        existing = row;
      }
    }
    const actor: HistoryActor = { type: 'INTEGRATION', userId: null, causeReference: 'form:' + c.formId };
    const result = await this.persistInTx(tx, {
      companyId: c.companyId, actor, destination,
      contact: existing ? { existing } : { create: { name: c.profile.name, email: c.profile.email, phone: c.profile.phone, phoneKey: c.profile.phoneKey, assignedUserId: null, createdByUserId: null } },
      entry: { captureKind: 'FORM', ...c.utm, formId: c.formId, formResponse: c.formResponse, submittedContact: { name: c.profile.name, email: c.profile.email, phone: c.profile.phone },
        commandNamespace: 'form:' + c.formId, idempotencyKey: c.key, requestHash: c.hash },
      card: { title: c.formName, primaryServiceId: null, assignedUserId: null },
    });
    return { ...result, contactReused: !!existing };
  }
```

- [ ] **Step 4: rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/lead-capture-form.test.ts tests/lead-capture-characterization.test.ts tests/crm-status-automation.test.ts`

Expected: tudo PASS. A caracterização e a automação de status provam que a captação manual e o caminho de propostas não mudaram.

- [ ] **Step 5: typecheck**

Run: `npm run backend:typecheck`. Expected: sem erros.

**Pronto quando:** os três arquivos passam e o typecheck está verde.

**Revisor:**
- A ordem dos locks no manual continua comando → funil → contato.
- `captureFormInTx` trava o funil antes do contato.
- Nenhuma gravação de captação ficou fora de `persistInTx`.

---

## Etapa 3: definição do formulário, slug e CRUD autenticado

### Tarefa 3.1: `form.schemas.ts`, a fonte única da definição, do slug e dos textos

**Files:**
- Create: `backend/src/crm/form.schemas.ts`
- Test: `backend/tests/form-schemas.test.ts` (unitário, sem banco)

- [ ] **Step 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { RESERVED_FORM_SLUGS, consentText, createFormSchema, defaultThankYou, formFieldsSchema, slugify, updateFormSchema, withSuffix } from '../src/crm/form.schemas.js';

const fixed = [{ id: 'name', system: true, label: 'Nome' }, { id: 'phone', system: true, label: 'Telefone/WhatsApp' }, { id: 'email', system: true, label: 'E-mail' }];
const custom = (over: object = {}) => ({ id: randomUUID(), kind: 'SHORT_TEXT', label: 'Empresa', required: false, ...over });
const opts = (n: number) => Array.from({ length: n }, (_, i) => ({ id: randomUUID(), label: 'Opção ' + i }));

describe('slug (Spec §6.1)', () => {
  it('normaliza acentos, símbolos e hífens', () => { expect(slugify('  Orçamento — Black Friday!! 2026 ')).toBe('orcamento-black-friday-2026'); });
  it('resultado curto vira "formulario"', () => { expect(slugify('Ó')).toBe('formulario'); expect(slugify('🙂')).toBe('formulario'); });
  it('corta em 60 sem hífen final', () => { const s = slugify('a'.repeat(59) + ' b'); expect(s.length).toBeLessThanOrEqual(60); expect(s.endsWith('-')).toBe(false); });
  it('sufixo cabe em 60', () => { expect(withSuffix('x'.repeat(60), 2)).toBe('x'.repeat(58) + '-2'); expect(withSuffix('orcamento', 3)).toBe('orcamento-3'); });
  it('reservados incluem f e formularios', () => { expect(RESERVED_FORM_SLUGS.has('f')).toBe(true); expect(RESERVED_FORM_SLUGS.has('formularios')).toBe(true); });
});
describe('definição dos campos (Spec §5.2, D6, D7, D25, D27)', () => {
  it('aceita os três fixos no topo e campos adicionais válidos', () => {
    expect(formFieldsSchema.safeParse([...fixed, custom(), custom({ kind: 'SELECT', options: opts(2) })]).success).toBe(true);
  });
  it('recusa fixos ausentes, fora de ordem ou removidos', () => {
    expect(formFieldsSchema.safeParse([fixed[1], fixed[0], fixed[2]]).success).toBe(false);
    expect(formFieldsSchema.safeParse(fixed.slice(0, 2)).success).toBe(false);
  });
  it('recusa mais de 30 adicionais e mais de 50 opções', () => {
    expect(formFieldsSchema.safeParse([...fixed, ...Array.from({ length: 31 }, () => custom())]).success).toBe(false);
    expect(formFieldsSchema.safeParse([...fixed, custom({ kind: 'MULTI_SELECT', options: opts(51) })]).success).toBe(false);
  });
  it('escolha sem opções, opções fora de escolha e rótulos repetidos são recusados', () => {
    expect(formFieldsSchema.safeParse([...fixed, custom({ kind: 'SELECT' })]).success).toBe(false);
    expect(formFieldsSchema.safeParse([...fixed, custom({ options: opts(1) })]).success).toBe(false);
    expect(formFieldsSchema.safeParse([...fixed, custom({ kind: 'SELECT', options: [{ id: randomUUID(), label: 'Sim' }, { id: randomUUID(), label: 'sim' }] })]).success).toBe(false);
  });
  it('ids repetidos são recusados', () => { const f = custom(); expect(formFieldsSchema.safeParse([...fixed, f, { ...f }]).success).toBe(false); });
});
describe('schemas de API', () => {
  it('só o nome é obrigatório; slug é opcional', () => { expect(createFormSchema.safeParse({ name: 'Campanha', fields: fixed }).success).toBe(true); });
  it('privacy URL só https', () => { expect(createFormSchema.safeParse({ name: 'C', fields: fixed, privacyPolicyUrl: 'http://x.com' }).success).toBe(false); });
  it('PATCH recusa slug', () => { expect(updateFormSchema.safeParse({ expectedVersion: 1, slug: 'novo' }).success).toBe(false); });
});
describe('textos padrão (D15, D17)', () => {
  it('usam o nome fantasia', () => {
    expect(consentText('Acme')).toBe('Concordo que a Acme use meus dados para entrar em contato sobre este pedido.');
    expect(defaultThankYou('Acme')).toBe('Recebemos seus dados! Em breve a Acme entrará em contato.');
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/form-schemas.test.ts`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: implementar**

```ts
import { z } from 'zod';
import { pageFields } from './crm.schemas.js';

export const FIELD_KINDS = ['SHORT_TEXT', 'LONG_TEXT', 'EMAIL', 'PHONE', 'NUMBER', 'DATE', 'SELECT', 'MULTI_SELECT'] as const;
export const SYSTEM_FIELD_IDS = ['name', 'phone', 'email'] as const;
export const MAX_CUSTOM_FIELDS = 30;
export const MAX_OPTIONS = 50;
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;
export const RESERVED_FORM_SLUGS: ReadonlySet<string> = new Set(['f', 'api', 'app', 'admin', 'www', 'static', 'assets', 'public', 'gestaonf',
  'formulario', 'formularios', 'novo', 'nova', 'editar', 'login', 'entrar', 'cadastro', 'suporte', 'ajuda', 'termos', 'privacidade']);

/** Regra única de geração do slug (Spec §6.1). O frontend não replica: consulta /crm/forms/slug-suggestion. */
export function slugify(source: string) {
  const s = source.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
  return s.length >= 3 ? s : 'formulario';
}
export function withSuffix(base: string, n: number) {
  const suffix = '-' + n;
  return base.slice(0, 60 - suffix.length).replace(/-+$/g, '') + suffix;
}
export const consentText = (tradeName: string) => `Concordo que a ${tradeName} use meus dados para entrar em contato sobre este pedido.`;
export const defaultThankYou = (tradeName: string) => `Recebemos seus dados! Em breve a ${tradeName} entrará em contato.`;

const label = z.string().trim().min(1, 'Informe o título do campo.').max(200);
const help = z.string().trim().max(500).transform((v) => v || null).nullable().default(null);
const optionalText = (max: number) => z.string().trim().max(max).transform((v) => v || null).nullable().optional();
const systemField = <T extends typeof SYSTEM_FIELD_IDS[number]>(id: T) => z.strictObject({ id: z.literal(id), system: z.literal(true), label, help });
const option = z.strictObject({ id: z.uuid(), label: z.string().trim().min(1, 'Informe a opção.').max(120) });
export const customFieldSchema = z.strictObject({
  id: z.uuid(), kind: z.enum(FIELD_KINDS), label, help, required: z.boolean(),
  options: z.array(option).min(1, 'Adicione ao menos uma opção.').max(MAX_OPTIONS, `Até ${MAX_OPTIONS} opções.`).optional(),
}).superRefine((f, ctx) => {
  const choice = f.kind === 'SELECT' || f.kind === 'MULTI_SELECT';
  if (choice && !f.options) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Adicione ao menos uma opção.' });
  if (!choice && f.options) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Opções só valem para lista suspensa ou múltipla escolha.' });
  const labels = (f.options ?? []).map((o) => o.label.toLocaleLowerCase('pt-BR'));
  if (new Set(labels).size !== labels.length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Há opções repetidas.' });
  if (new Set((f.options ?? []).map((o) => o.id)).size !== (f.options ?? []).length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Opções com identificador repetido.' });
});
/** D6/D25: Nome, Telefone e E-mail sempre no topo, nesta ordem; D27: até 30 adicionais. */
export const formFieldsSchema = z.tuple([systemField('name'), systemField('phone'), systemField('email')], customFieldSchema)
  .refine((f) => f.length <= SYSTEM_FIELD_IDS.length + MAX_CUSTOM_FIELDS, `Até ${MAX_CUSTOM_FIELDS} campos adicionais.`)
  .refine((f) => new Set(f.map((x) => x.id)).size === f.length, 'Campos com identificador repetido.');
export type FormFields = z.output<typeof formFieldsSchema>;
export type FormField = FormFields[number];
export type CustomFormField = z.output<typeof customFieldSchema>;

const slugSchema = z.string().trim().toLowerCase().regex(SLUG_PATTERN, 'Use de 3 a 60 caracteres: letras minúsculas, números e hífen.');
const privacyUrl = z.string().trim().max(500)
  .refine((v) => v === '' || /^https:\/\/\S+$/.test(v), 'Use um endereço que comece com https://')
  .transform((v) => v || null).nullable().optional();
const content = {
  name: z.string().trim().min(1, 'Informe o nome do formulário.').max(200),
  publicTitle: optionalText(200), description: optionalText(1000), fields: formFieldsSchema,
  thankYouMessage: optionalText(500), privacyPolicyUrl: privacyUrl,
};
const version = z.number().int().min(1);
export const createFormSchema = z.strictObject({ ...content, slug: slugSchema.optional() });
export const updateFormSchema = z.strictObject({ expectedVersion: version, ...z.object(content).partial().shape, status: z.enum(['ACTIVE', 'INACTIVE']).optional() })
  .refine((v) => Object.keys(v).some((k) => k !== 'expectedVersion'), 'Informe ao menos um campo');
export const formVersionSchema = z.strictObject({ expectedVersion: version });
export const formListSchema = z.strictObject({ ...pageFields, search: z.string().trim().min(1).max(200).optional(), status: z.enum(['ACTIVE', 'INACTIVE', 'ALL']).default('ALL') });
export const slugSuggestionSchema = z.strictObject({ source: z.string().trim().min(1).max(200) });
export type CreateForm = z.output<typeof createFormSchema>;
export type UpdateForm = z.output<typeof updateFormSchema>;
export type FormListInput = z.output<typeof formListSchema>;
```

- [ ] **Step 4: rodar e ver passar**

Mesmo comando. Expected: todos PASS. Em seguida, `npm run backend:typecheck`.

**Pronto quando:** os testes unitários passam e o typecheck está verde.

### Tarefa 3.2: `FormsService` (CRUD, slug, listagem, opções e contexto do preview)

**Files:**
- Create: `backend/src/crm/forms.service.ts`
- Modify: `backend/src/common/validate.ts`, acrescentando `violatedConstraint`
- Modify: `backend/src/companies/company-logo.service.ts`, acrescentando `previewLogoUrl` para o contexto autenticado
- Modify: `backend/src/crm/crm.module.ts`: importar `CompaniesModule` e registrar `FormsService`
- Test: `backend/tests/crm-forms.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { CrmModule } from '../src/crm/crm.module.js';
import { FormsService } from '../src/crm/forms.service.js';
import { createFormSchema, formListSchema, updateFormSchema } from '../src/crm/form.schemas.js';
import { createContext, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>, app: INestApplicationContext, forms: FormsService;
let seed: Awaited<ReturnType<typeof seedCompany>>;
const ctx = () => ({ userId: seed.ownerId, companyId: seed.companyId });
const fixed = [{ id: 'name', system: true, label: 'Nome' }, { id: 'phone', system: true, label: 'Telefone/WhatsApp' }, { id: 'email', system: true, label: 'E-mail' }];
const create = (name: string, slug?: string, key = randomUUID()) => forms.create(ctx(), createFormSchema.parse({ name, fields: fixed, ...(slug ? { slug } : {}) }), key);
beforeAll(async () => { env = await createTestDatabase('crm_forms'); await env.migrate(); app = await createContext(env.db, CrmModule); forms = app.get(FormsService); });
afterAll(async () => { await app?.close(); await env?.drop(); });
beforeEach(async () => { seed = await seedCompany(env.db, 'Acme'); });

describe('criação e slug (D4, D5)', () => {
  it('gera o slug pelo nome, nasce ATIVO e sem campos internos na resposta', async () => {
    const f = await create('Orçamento Rápido ' + seed.companyId.slice(0, 6));
    expect(f.slug).toBe(('orcamento-rapido-' + seed.companyId.slice(0, 6)).toLowerCase());
    expect(f).toMatchObject({ status: 'ACTIVE', version: 1 });
    expect(f).not.toHaveProperty('idempotencyKey');
  });
  it('slug automático em uso ganha -2; explícito em uso dá SLUG_TAKEN com sugestão', async () => {
    const base = 'promo-' + randomUUID().slice(0, 8);
    await create('X', base);
    expect((await create(base)).slug).toBe(base + '-2');
    await expect(create('Y', base)).rejects.toMatchObject({ status: 409, response: { code: 'SLUG_TAKEN', suggestion: base + '-3' } });
  });
  it('reservado dá SLUG_TAKEN', async () => { await expect(create('Z', 'formularios')).rejects.toMatchObject({ response: { code: 'SLUG_TAKEN' } }); });
  it('slug de formulário excluído continua reservado', async () => {
    const slug = 'del-' + randomUUID().slice(0, 8), f = await create('D', slug);
    await forms.remove(ctx(), f.id, f.version);
    await expect(create('E', slug)).rejects.toMatchObject({ response: { code: 'SLUG_TAKEN' } });
  });
  it('clique duplo (mesma chave) cria um só formulário', async () => {
    const key = randomUUID(), name = 'Dup ' + randomUUID().slice(0, 6);
    const [a, b] = await Promise.all([create(name, undefined, key), create(name, undefined, key)]);
    expect(b.id).toBe(a.id);
  });
  it('sugestão informa disponibilidade', async () => {
    const slug = 'sug-' + randomUUID().slice(0, 8);
    expect(await forms.suggestSlug(ctx(), slug)).toEqual({ slug, available: true, suggestion: null });
    await create('S', slug);
    expect(await forms.suggestSlug(ctx(), slug)).toEqual({ slug, available: false, suggestion: slug + '-2' });
  });
});
describe('edição, status e exclusão (D8, D9)', () => {
  it('PATCH incrementa a versão; versão antiga dá 409', async () => {
    const f = await create('V');
    const u = await forms.update(ctx(), f.id, updateFormSchema.parse({ expectedVersion: 1, status: 'INACTIVE' }));
    expect(u).toMatchObject({ status: 'INACTIVE', version: 2, slug: f.slug });
    await expect(forms.update(ctx(), f.id, updateFormSchema.parse({ expectedVersion: 1, name: 'W' }))).rejects.toMatchObject({ status: 409 });
  });
  it('excluído some da lista e do detalhe; continua nas opções com deleted=true', async () => {
    const f = await create('Some');
    await forms.remove(ctx(), f.id, f.version);
    expect((await forms.list(ctx(), formListSchema.parse({}))).items.map(i => i.id)).not.toContain(f.id);
    await expect(forms.get(ctx(), f.id)).rejects.toMatchObject({ status: 404 });
    expect((await forms.options([seed.companyId])).items).toContainEqual(expect.objectContaining({ id: f.id, deleted: true }));
  });
  it('isolamento: outra empresa não lê nem edita', async () => {
    const f = await create('Iso'), other = await seedCompany(env.db, 'Outra');
    await expect(forms.get({ userId: other.ownerId, companyId: other.companyId }, f.id)).rejects.toMatchObject({ status: 404 });
    await expect(forms.update({ userId: other.ownerId, companyId: other.companyId }, f.id, updateFormSchema.parse({ expectedVersion: 1, name: 'X' }))).rejects.toMatchObject({ status: 404 });
  });
  it('listagem traz entryCount e lastEntryAt', async () => {
    const f = await create('Cont');
    const [row] = (await forms.list(ctx(), formListSchema.parse({ search: 'Cont' }))).items.filter(i => i.id === f.id);
    expect(row).toMatchObject({ entryCount: 0, lastEntryAt: null });
  });
  it('contexto do preview usa o nome fantasia', async () => {
    expect(await forms.previewContext(ctx())).toMatchObject({ company: { tradeName: 'Acme', logoUrl: null }, consentText: expect.stringContaining('a Acme use'), defaultThankYouMessage: expect.stringContaining('a Acme entrará') });
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/crm-forms.test.ts`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: helper de constraint**

Em `common/validate.ts`:

```ts
/** Nome da constraint violada (postgres-js expõe `constraint_name`, às vezes em `cause`). */
export function violatedConstraint(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('constraint_name' in error && typeof error.constraint_name === 'string') return error.constraint_name;
  return 'cause' in error ? violatedConstraint(error.cause) : undefined;
}
```

- [ ] **Step 4: URL pública do logo**

Em `company-logo.service.ts`, reaproveite a consulta de `access()` sem o filtro por usuário:

```ts
const PUBLIC_LOGO_TTL_SECONDS = 3600;
  /** Miniatura assinada para a pré-visualização autenticada. Falha de armazenamento devolve null, e o preview mostra o nome. */
  async previewLogoUrl(companyId: string): Promise<string | null> {
    const [row] = await this.database.db.select({ bucket: companyLogoFiles.bucket, key: companyLogoFiles.thumbObjectKey })
      .from(companies).innerJoin(companyLogoFiles, and(eq(companyLogoFiles.id, companies.logoId), eq(companyLogoFiles.companyId, companies.id)))
      .where(and(eq(companies.id, companyId), eq(companyLogoFiles.status, 'ACTIVE'), isNull(companyLogoFiles.objectDeletedAt))).limit(1);
    if (!row) return null;
    try { return await this.storage.signDownload(row.bucket, row.key, 'logo-128.webp', 'image/webp', false, PUBLIC_LOGO_TTL_SECONDS); }
    catch (error) { this.logger.warn({ event: 'company_logo_public_url_failed', companyId, errorType: error instanceof Error ? error.name : 'Unknown' }); return null; }
  }
```

Se o service não tiver `logger`, use o existente (`private readonly logger = new Logger(CompanyLogoService.name)`). Confira o nome do campo antes.

- [ ] **Step 5: implementar o `FormsService`**

```ts
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { companies, crmForms, crmLeadEntries } from '@gestaonf/database/schema';
import { and, count, desc, eq, ilike, inArray, isNotNull, isNull, like, max, or, sql, asc } from 'drizzle-orm';
import { DatabaseService } from '../database/database.module.js';
import { CompanyLogoService } from '../companies/company-logo.service.js';
import { violatedConstraint } from '../common/validate.js';
import { CrmPolicyService } from './crm-policy.service.js';
import { commandHash, escapeLike, expectVersion, lockKeys, type CrmDb } from './crm-normalization.js';
import type { CrmContext } from './crm.schemas.js';
import { RESERVED_FORM_SLUGS, SLUG_PATTERN, consentText, defaultThankYou, slugify, withSuffix, type CreateForm, type FormListInput, type UpdateForm } from './form.schemas.js';

type FormRow = typeof crmForms.$inferSelect;
export function presentForm(row: FormRow) {
  const { commandNamespace: _n, idempotencyKey: _k, requestHash: _h, deletedByUserId: _d, ...form } = row;
  return form;
}
const notFound = () => new NotFoundException({ statusCode: 404, code: 'FORM_NOT_FOUND', message: 'Formulário não encontrado.' });
const slugTaken = (suggestion: string, message = 'Este link já está em uso.') => new ConflictException({ statusCode: 409, code: 'SLUG_TAKEN', message, suggestion });

@Injectable()
export class FormsService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(CrmPolicyService) private readonly policy: CrmPolicyService,
    @Inject(CompanyLogoService) private readonly logos: CompanyLogoService) {}

  /** Primeiro slug livre a partir de `base`: base, base-2, base-3… Reservados nunca são livres (D5). */
  async freeSlug(db: CrmDb, base: string) {
    const rows = await db.select({ slug: crmForms.slug }).from(crmForms).where(or(eq(crmForms.slug, base), like(crmForms.slug, base.slice(0, 50) + '-%')));
    const taken = new Set(rows.map((r) => r.slug));
    const free = (s: string) => !taken.has(s) && !RESERVED_FORM_SLUGS.has(s);
    if (free(base)) return base;
    for (let n = 2; ; n++) if (free(withSuffix(base, n))) return withSuffix(base, n);
  }
  async suggestSlug(ctx: CrmContext, source: string) {
    await this.policy.access(ctx);
    const slug = SLUG_PATTERN.test(source) ? source : slugify(source);
    const suggestion = await this.freeSlug(this.database.db, slug);
    return { slug, available: suggestion === slug, suggestion: suggestion === slug ? null : suggestion };
  }
  async create(ctx: CrmContext, input: CreateForm, key: string) {
    const namespace = 'crm.forms.create:' + ctx.userId, hash = commandHash(input);
    const attempt = (slug: string) => this.database.db.transaction(async (tx) => {
      const a = await this.policy.access(ctx, tx);
      await lockKeys(tx, ['crm:command:' + a.companyId + ':' + namespace + ':' + key]);
      const [previous] = await tx.select().from(crmForms).where(and(eq(crmForms.companyId, a.companyId), eq(crmForms.commandNamespace, namespace), eq(crmForms.idempotencyKey, key))).limit(1);
      if (previous) {
        if (previous.requestHash !== hash) throw new ConflictException({ statusCode: 409, code: 'IDEMPOTENCY_CONFLICT', message: 'Chave reutilizada com dados diferentes' });
        return presentForm(previous);
      }
      if (RESERVED_FORM_SLUGS.has(slug)) throw slugTaken(await this.freeSlug(tx, slug), 'Este link não está disponível.');
      const { slug: _ignored, ...content } = input;
      const [row] = await tx.insert(crmForms).values({ ...content, companyId: a.companyId, slug, status: 'ACTIVE',
        createdByUserId: ctx.userId, updatedByUserId: ctx.userId, commandNamespace: namespace, idempotencyKey: key, requestHash: hash }).returning();
      return presentForm(row);
    });
    const slug = input.slug ?? await this.freeSlug(this.database.db, slugify(input.name));
    try { return await attempt(slug); } catch (error) {
      if (violatedConstraint(error) === 'crm_forms_command_uq') return attempt(slug);                  // corrida de clique duplo
      if (violatedConstraint(error) !== 'crm_forms_slug_uq') throw error;
      if (!input.slug) return attempt(await this.freeSlug(this.database.db, slug));                     // corrida no slug automático
      throw slugTaken(await this.freeSlug(this.database.db, slug));
    }
  }
```

Continuação da mesma classe:

```ts
  async get(ctx: CrmContext, id: string) {
    const a = await this.policy.access(ctx);
    const [row] = await this.database.db.select().from(crmForms).where(and(eq(crmForms.companyId, a.companyId), eq(crmForms.id, id), isNull(crmForms.deletedAt))).limit(1);
    if (!row) throw notFound();
    return presentForm(row);
  }
  async list(ctx: CrmContext, input: FormListInput) {
    const a = await this.policy.access(ctx), db = this.database.db;
    const stats = db.select({ formId: crmLeadEntries.formId, entryCount: count().as('entry_count'), lastEntryAt: max(crmLeadEntries.receivedAt).as('last_entry_at') })
      .from(crmLeadEntries).where(and(eq(crmLeadEntries.companyId, a.companyId), isNotNull(crmLeadEntries.formId))).groupBy(crmLeadEntries.formId).as('form_stats');
    const filter = and(eq(crmForms.companyId, a.companyId), isNull(crmForms.deletedAt),
      input.status === 'ALL' ? undefined : eq(crmForms.status, input.status),
      input.search ? or(ilike(crmForms.name, escapeLike(input.search)), ilike(crmForms.slug, escapeLike(input.search))) : undefined);
    const [rows, [total]] = await Promise.all([
      db.select({ form: crmForms, entryCount: sql<number>`coalesce(${stats.entryCount}, 0)::int`, lastEntryAt: stats.lastEntryAt })
        .from(crmForms).leftJoin(stats, eq(stats.formId, crmForms.id)).where(filter)
        .orderBy(desc(crmForms.updatedAt), desc(crmForms.id)).limit(input.limit).offset(input.offset),
      db.select({ value: count() }).from(crmForms).where(filter),
    ]);
    return { items: rows.map((r) => ({ ...presentForm(r.form), entryCount: r.entryCount, lastEntryAt: r.lastEntryAt })), total: total.value, limit: input.limit, offset: input.offset };
  }
  private mutate(ctx: CrmContext, id: string, expectedVersion: number, patch: (old: FormRow) => Partial<typeof crmForms.$inferInsert>) {
    return this.database.db.transaction(async (tx) => {
      const a = await this.policy.access(ctx, tx);
      const [old] = await tx.select().from(crmForms).where(and(eq(crmForms.companyId, a.companyId), eq(crmForms.id, id), isNull(crmForms.deletedAt))).for('update').limit(1);
      if (!old) throw notFound();
      expectVersion(old.version, expectedVersion);
      const [row] = await tx.update(crmForms).set({ ...patch(old), version: old.version + 1, updatedAt: new Date(), updatedByUserId: ctx.userId })
        .where(and(eq(crmForms.companyId, a.companyId), eq(crmForms.id, id))).returning();
      return presentForm(row);
    });
  }
  update(ctx: CrmContext, id: string, input: UpdateForm) {
    const { expectedVersion, ...patch } = input;
    return this.mutate(ctx, id, expectedVersion, () => patch);
  }
  async remove(ctx: CrmContext, id: string, expectedVersion: number) {
    await this.mutate(ctx, id, expectedVersion, () => ({ deletedAt: new Date(), deletedByUserId: ctx.userId }));
  }
  /** Opções do filtro em /crm (D14): inclui os excluídos. A permissão é verificada pelo guard de quem chama. */
  async options(companyIds: readonly string[]) {
    const items = await this.database.db.select({ id: crmForms.id, companyId: crmForms.companyId, name: crmForms.name, slug: crmForms.slug, deleted: sql<boolean>`${crmForms.deletedAt} IS NOT NULL` })
      .from(crmForms).where(inArray(crmForms.companyId, [...companyIds])).orderBy(asc(crmForms.name), asc(crmForms.slug));
    return { items };
  }
  async previewContext(ctx: CrmContext) {
    const a = await this.policy.access(ctx);
    const [company] = await this.database.db.select({ tradeName: companies.tradeName }).from(companies).where(eq(companies.id, a.companyId)).limit(1);
    return { company: { tradeName: company.tradeName, logoUrl: await this.logos.previewLogoUrl(a.companyId) },
      consentText: consentText(company.tradeName), defaultThankYouMessage: defaultThankYou(company.tradeName) };
  }
}
```

No `CrmModule`, acrescente `CompaniesModule` em `imports` e `FormsService` em `providers`. Se houver dependência circular (CompaniesModule → … → CrmModule), use `forwardRef` **apenas** se o erro aparecer, e registre isso na entrega.

- [ ] **Step 6: rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/crm-forms.test.ts`. Expected: todos PASS. Depois, `npm run backend:typecheck`.

**Pronto quando:** os testes de CRUD, slug, isolamento e preview passam.

### Tarefa 3.3: `FormsController` e as opções de filtro (simples e consolidada)

**Files:**
- Create: `backend/src/crm/forms.controller.ts`
- Modify: `backend/src/crm/crm-overview.controller.ts`, com a rota `GET /crm/overview/forms`
- Modify: `backend/src/crm/crm.module.ts`, registrando o controller
- Test: `backend/tests/crm-forms-routes.test.ts`

- [ ] **Step 1: escrever o teste que falha**

O teste confere as políticas declaradas, que o `CompanyGuard` aplica (`permissions/permission.decorators.ts`).

```ts
import { describe, expect, it } from 'vitest';
import { policyOf } from '../src/permissions/permission.decorators.js';
import { FormsController } from '../src/crm/forms.controller.js';
import { CrmOverviewController } from '../src/crm/crm-overview.controller.js';

const p = FormsController.prototype;
describe('políticas das rotas de formulários (Spec §8)', () => {
  it.each([
    ['list', 'forms.access'], ['get', 'forms.access'], ['previewContext', 'forms.access'], ['suggestSlug', 'forms.create'],
    ['create', 'forms.create'], ['update', 'forms.edit'], ['remove', 'forms.delete'], ['options', 'crm.access'],
  ] as const)('%s exige %s', (handler, key) => { expect(policyOf(p[handler])).toEqual({ kind: 'all', keys: [key] }); });
  it('overview de formulários exige crm.access', () => { expect(policyOf(CrmOverviewController.prototype.listForms)).toEqual({ kind: 'all', keys: ['crm.access'] }); });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/crm-forms-routes.test.ts`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: implementar**

```ts
import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiHeader, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AccessGuard, CompanyGuard, type RequestContext } from '../auth/access.guard.js';
import { RequirePermission } from '../permissions/permission.decorators.js';
import { parseInput } from '../common/validate.js';
import { idSchema, keySchema } from './crm.schemas.js';
import { createFormSchema, formListSchema, formVersionSchema, slugSuggestionSchema, updateFormSchema } from './form.schemas.js';
import { FormsService } from './forms.service.js';

const bodyDoc = (schema: z.ZodType) => ApiBody({ schema: z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown> });
const ctx = (r: RequestContext) => ({ companyId: r.companyId!, userId: r.userId! });

@ApiTags('Formulários') @ApiBearerAuth() @ApiHeader({ name: 'X-Company-Id', required: true })
@UseGuards(AccessGuard, CompanyGuard)
@Controller('crm/forms')
export class FormsController {
  constructor(@Inject(FormsService) private readonly forms: FormsService) {}
  @Get() @RequirePermission('forms.access')
  list(@Req() r: RequestContext, @Query() q: unknown) { return this.forms.list(ctx(r), parseInput(formListSchema, q ?? {})); }
  @Get('slug-suggestion') @RequirePermission('forms.create')
  suggestSlug(@Req() r: RequestContext, @Query() q: unknown) { return this.forms.suggestSlug(ctx(r), parseInput(slugSuggestionSchema, q ?? {}).source); }
  @Get('preview-context') @RequirePermission('forms.access')
  previewContext(@Req() r: RequestContext) { return this.forms.previewContext(ctx(r)); }
  @Get('options') @RequirePermission('crm.access')
  options(@Req() r: RequestContext) { return this.forms.options([r.companyId!]); }
  @Get(':id') @RequirePermission('forms.access')
  get(@Req() r: RequestContext, @Param('id') id: string) { return this.forms.get(ctx(r), parseInput(idSchema, id)); }
  @Post() @RequirePermission('forms.create') @ApiHeader({ name: 'Idempotency-Key', required: true }) @bodyDoc(createFormSchema)
  create(@Req() r: RequestContext, @Body() body: unknown, @Headers('idempotency-key') key: unknown) { return this.forms.create(ctx(r), parseInput(createFormSchema, body), parseInput(keySchema, key)); }
  @Patch(':id') @RequirePermission('forms.edit') @bodyDoc(updateFormSchema)
  update(@Req() r: RequestContext, @Param('id') id: string, @Body() body: unknown) { return this.forms.update(ctx(r), parseInput(idSchema, id), parseInput(updateFormSchema, body)); }
  @Delete(':id') @HttpCode(204) @RequirePermission('forms.delete') @bodyDoc(formVersionSchema)
  remove(@Req() r: RequestContext, @Param('id') id: string, @Body() body: unknown) { return this.forms.remove(ctx(r), parseInput(idSchema, id), parseInput(formVersionSchema, body).expectedVersion); }
}
```

No `CrmOverviewController`, injete `FormsService` e acrescente:

```ts
  @Get('forms') @RequirePermission('crm.access') @scopeDoc()
  @ApiOperation({ summary: 'Formulários de várias empresas para o filtro do CRM, incluindo excluídos' })
  listForms(@Req() request: RequestContext, @Query() query: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    parseInput(scopeOnlySchema, query ?? {});
    const companyIds = request.companyIds!;
    return consolidated(reply, companyIds, this.forms.options(companyIds));
  }
```

Registre `FormsController` em `controllers` do `CrmModule`.

- [ ] **Step 4: rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/crm-forms-routes.test.ts && npm run backend:typecheck`. Expected: PASS e sem erros.

**Pronto quando:** as políticas estão corretas e o typecheck está verde.

---

## Etapa 4: endpoint público, throttle, match e concorrência (risco alto)

### Tarefa 4.1: `RequestThrottleService`

**Files:**
- Create: `backend/src/common/request-throttle.service.ts`
- Modify: `backend/src/crm/crm.module.ts`, registrando o service em `providers`
- Test: `backend/tests/request-throttle.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplicationContext } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { CrmModule } from '../src/crm/crm.module.js';
import { RequestThrottleService } from '../src/common/request-throttle.service.js';
import { createContext, createTestDatabase } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>, app: INestApplicationContext, throttle: RequestThrottleService;
beforeAll(async () => { env = await createTestDatabase('throttle'); await env.migrate(); app = await createContext(env.db, CrmModule); throttle = app.get(RequestThrottleService); });
afterAll(async () => { await app?.close(); await env?.drop(); });

describe('rate limit em janela fixa (D24)', () => {
  it('permite até o máximo e depois dá 429 RATE_LIMITED', async () => {
    const scope = 'test:' + randomUUID();
    await throttle.check(scope, 2, 900, 'test'); await throttle.check(scope, 2, 900, 'test');
    await expect(throttle.check(scope, 2, 900, 'test')).rejects.toMatchObject({ status: 429, response: { code: 'RATE_LIMITED' } });
  });
  it('escopos são independentes', async () => {
    await throttle.check('test:' + randomUUID(), 1, 900, 'test');
    await expect(throttle.check('test:' + randomUUID(), 1, 900, 'test')).resolves.toBeUndefined();
  });
  it('janela vencida reinicia a contagem', async () => {
    const scope = 'test:' + randomUUID(), key = createHash('sha256').update(scope).digest('hex');
    await throttle.check(scope, 1, 900, 'test');
    await env.db.execute(sql`update public_request_limits set started_at = now() - interval '16 minutes' where key = ${key}`);
    await expect(throttle.check(scope, 1, 900, 'test')).resolves.toBeUndefined();
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/request-throttle.test.ts`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: implementar**

O padrão é o de `users/invitation-throttle.service.ts`, generalizado com janela e máximo por chamada.

```ts
import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.module.js';

@Injectable()
export class RequestThrottleService {
  private readonly logger = new Logger(RequestThrottleService.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
  /** Janela fixa por escopo. O escopo pode conter IP: só o sha256 é gravado, e o log usa `label` (sem dados pessoais). */
  async check(scope: string, maximum: number, windowSeconds: number, label: string): Promise<void> {
    const key = createHash('sha256').update(scope).digest('hex');
    const expired = sql`public_request_limits.started_at < now() - make_interval(secs => ${windowSeconds}::double precision)`;
    const rows = await this.database.db.execute(sql`insert into public_request_limits (key, started_at, count) values (${key}, now(), 1)
      on conflict (key) do update set
        count = case when ${expired} then 1 else public_request_limits.count + 1 end,
        started_at = case when ${expired} then now() else public_request_limits.started_at end
      where ${expired} or public_request_limits.count < ${maximum}
      returning count`);
    if (!rows.length) {
      this.logger.warn({ event: 'public_rate_limited', scope: label });
      throw new HttpException({ statusCode: 429, code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }, 429);
    }
  }
}
```

- [ ] **Step 4: rodar e ver passar**

Mesmo comando. Expected: 3 PASS.

**Pronto quando:** os testes passam.

### Tarefa 4.2: envelope público e validação das respostas (`form-answers.ts`)

**Files:**
- Create: `backend/src/crm/form-answers.ts`. Responsabilidade: a fronteira do envio público, isto é, o envelope, a validação das respostas contra a definição e o snapshot.
- Test: `backend/tests/form-answers.test.ts` (unitário)

- [ ] **Step 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { buildFormResponse, parsePublic, publicSubmissionSchema } from '../src/crm/form-answers.js';
import { formFieldsSchema } from '../src/crm/form.schemas.js';

const opt = [{ id: randomUUID(), label: 'Sim' }, { id: randomUUID(), label: 'Talvez' }];
const ids = { text: randomUUID(), long: randomUUID(), num: randomUUID(), date: randomUUID(), tel: randomUUID(), sel: randomUUID(), multi: randomUUID() };
const fields = formFieldsSchema.parse([
  { id: 'name', system: true, label: 'Nome' }, { id: 'phone', system: true, label: 'Telefone' }, { id: 'email', system: true, label: 'E-mail' },
  { id: ids.text, kind: 'SHORT_TEXT', label: 'Empresa', required: false }, { id: ids.long, kind: 'LONG_TEXT', label: 'Mensagem', required: false },
  { id: ids.num, kind: 'NUMBER', label: 'Funcionarios', required: false }, { id: ids.date, kind: 'DATE', label: 'Data', required: false },
  { id: ids.tel, kind: 'PHONE', label: 'Fixo', required: false },
  { id: ids.sel, kind: 'SELECT', label: 'Plano', required: true, options: opt },
  { id: ids.multi, kind: 'MULTI_SELECT', label: 'Interesses', required: false, options: opt },
]);
const base = { name: ' Lia ', phone: '(11) 98888-1111', email: ' LIA@X.COM ', [ids.sel]: opt[0].id };
type Issue = { path: string; message: string };
function issues(fn: () => unknown): Issue[] {
  try { fn(); return []; } catch (e) { return (e as { response: { errors: Issue[] } }).response.errors; }
}

describe('buildFormResponse (Spec §6.2)', () => {
  it('normaliza o perfil e monta o snapshot na ordem do formulário', () => {
    const r = buildFormResponse(fields, { ...base, [ids.num]: '1234,5', [ids.multi]: [opt[1].id] });
    expect(r.profile).toEqual({ name: 'Lia', email: 'lia@x.com', phone: '(11) 98888-1111', phoneKey: '5511988881111' });
    expect(r.answers.map(a => a.fieldId)).toEqual(fields.map(f => f.id));
    const v = (id: string) => r.answers.find(a => a.fieldId === id)?.value;
    expect(v(ids.sel)).toEqual({ optionId: opt[0].id, label: 'Sim' });
    expect(v(ids.multi)).toEqual([{ optionId: opt[1].id, label: 'Talvez' }]);
    expect(v(ids.num)).toBe('1234.5');
    expect(v(ids.text)).toBeNull();
  });
  it.each([
    ['telefone sem DDD', { phone: '98888-1111' }, 'answers.phone', 'Informe o telefone com DDD.'],
    ['e-mail inválido', { email: 'x@' }, 'answers.email', 'Informe um e-mail válido.'],
    ['obrigatório vazio', { [ids.sel]: '' }, 'answers.' + ids.sel, 'Preencha este campo.'],
    ['nome vazio', { name: '  ' }, 'answers.name', 'Preencha este campo.'],
    ['número inválido', { [ids.num]: '12a' }, 'answers.' + ids.num, 'Informe um número válido.'],
    ['data inválida', { [ids.date]: '2026-02-30' }, 'answers.' + ids.date, 'Informe uma data válida.'],
    ['opção inexistente', { [ids.sel]: randomUUID() }, 'answers.' + ids.sel, 'Escolha uma opção válida.'],
    ['múltipla repetida', { [ids.multi]: [opt[0].id, opt[0].id] }, 'answers.' + ids.multi, 'Escolha uma opção válida.'],
    ['texto curto acima de 300', { [ids.text]: 'x'.repeat(301) }, 'answers.' + ids.text, 'Texto muito longo.'],
    ['texto longo acima de 3000', { [ids.long]: 'x'.repeat(3001) }, 'answers.' + ids.long, 'Texto muito longo.'],
    ['telefone extra sem DDD', { [ids.tel]: '3333-4444' }, 'answers.' + ids.tel, 'Informe o telefone com DDD.'],
  ])('%s', (_name, patch, path, message) => {
    expect(issues(() => buildFormResponse(fields, { ...base, ...patch }))).toContainEqual({ path, message });
  });
  it('campo desconhecido é recusado', () => {
    expect(issues(() => buildFormResponse(fields, { ...base, [randomUUID()]: 'x' }))[0].message).toBe('Campo desconhecido.');
  });
});
describe('envelope público', () => {
  it('consentimento ausente gera erro em consent com code VALIDATION', () => {
    expect(issues(() => parsePublic(publicSubmissionSchema, { formVersion: 1, answers: {} }))).toContainEqual({ path: 'consent', message: 'Marque a caixa para enviar.' });
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/form-answers.test.ts`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: implementar**

```ts
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { phoneKey } from './crm-normalization.js';
import { dateSchema } from './crm.schemas.js';
import type { CustomFormField, FormFields } from './form.schemas.js';

type Issue = { path: string; message: string };
const invalid = (errors: Issue[]) => new BadRequestException({ statusCode: 400, code: 'VALIDATION', message: 'Dados inválidos', errors });
/** Como `parseInput`, mas com `code: 'VALIDATION'`, que a página pública usa para mapear erros por campo. */
export function parsePublic<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw invalid(r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  return r.data;
}
const utm = z.string().trim().max(200).transform((v) => v || null).nullable().optional();
export const publicSubmissionSchema = z.strictObject({
  formVersion: z.number().int().min(1),
  answers: z.record(z.string().max(64), z.union([z.string().max(10_000), z.array(z.string().max(64)).max(50), z.null()])),
  consent: z.literal(true, { error: 'Marque a caixa para enviar.' }),
  utm: z.strictObject({ source: utm, medium: utm, campaign: utm, content: utm, term: utm }).default({}),
  website: z.string().max(10_000).optional(),                       // honeypot
});
export type PublicSubmission = z.output<typeof publicSubmissionSchema>;
export type AnswerValue = string | { optionId: string; label: string } | { optionId: string; label: string }[] | null;
export type SnapshotAnswer = { fieldId: string; label: string; kind: string; value: AnswerValue };
export type SubmittedProfile = { name: string; email: string; phone: string; phoneKey: string };

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const NUMBER = /^-?\d{1,15}([.,]\d{1,6})?$/;
const MAX_TEXT = { NAME: 200, SHORT_TEXT: 300, LONG_TEXT: 3000 } as const;

function parseValue(kind: string, field: Pick<CustomFormField, 'options'>, raw: unknown): { value: AnswerValue; phoneKey?: string } | { error: string } {
  const text = typeof raw === 'string' ? raw.trim() : null;
  switch (kind) {
    case 'NAME': case 'SHORT_TEXT': case 'LONG_TEXT':
      if (text === null) return { error: 'Resposta inválida.' };
      return text.length > MAX_TEXT[kind] ? { error: 'Texto muito longo.' } : { value: text };
    case 'EMAIL': { const r = email.safeParse(raw); return r.success ? { value: r.data } : { error: 'Informe um e-mail válido.' }; }
    case 'PHONE': {
      const key = text && text.length <= 64 ? phoneKey(text) : null;
      const valid = key && (!key.startsWith('55') || /^55[1-9][0-9]{9,10}$/.test(key));
      return valid ? { value: text!, phoneKey: key } : { error: 'Informe o telefone com DDD.' };
    }
    case 'NUMBER': return text && NUMBER.test(text) ? { value: text.replace(',', '.') } : { error: 'Informe um número válido.' };
    case 'DATE': return dateSchema.safeParse(text).success ? { value: text! } : { error: 'Informe uma data válida.' };
    case 'SELECT': { const o = field.options?.find((x) => x.id === raw); return o ? { value: { optionId: o.id, label: o.label } } : { error: 'Escolha uma opção válida.' }; }
    case 'MULTI_SELECT': {
      if (!Array.isArray(raw) || new Set(raw).size !== raw.length) return { error: 'Escolha uma opção válida.' };
      const chosen = raw.map((id) => field.options?.find((x) => x.id === id));
      return chosen.every(Boolean) ? { value: chosen.map((o) => ({ optionId: o!.id, label: o!.label })) } : { error: 'Escolha uma opção válida.' };
    }
    default: return { error: 'Resposta inválida.' };
  }
}

/** Spec §6.2: valida contra a definição vigente e devolve o perfil (3 fixos) e o snapshot na ordem do formulário. */
export function buildFormResponse(fields: FormFields, raw: Record<string, unknown>) {
  const errors: Issue[] = [];
  const known = new Set<string>(fields.map((f) => f.id));
  for (const id of Object.keys(raw)) if (!known.has(id)) errors.push({ path: 'answers.' + id, message: 'Campo desconhecido.' });
  const answers: SnapshotAnswer[] = [];
  const profile: SubmittedProfile = { name: '', email: '', phone: '', phoneKey: '' };
  for (const field of fields) {
    const kind = 'system' in field ? field.id.toUpperCase() : field.kind;          // NAME | PHONE | EMAIL
    const required = 'system' in field ? true : field.required;
    const value = raw[field.id], path = 'answers.' + field.id;
    const empty = value === undefined || value === null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && value.length === 0);
    if (empty) { if (required) errors.push({ path, message: 'Preencha este campo.' }); answers.push({ fieldId: field.id, label: field.label, kind, value: null }); continue; }
    const parsed = parseValue(kind, 'system' in field ? {} : field, value);
    if ('error' in parsed) { errors.push({ path, message: parsed.error }); continue; }
    answers.push({ fieldId: field.id, label: field.label, kind, value: parsed.value });
    if (field.id === 'name') profile.name = parsed.value as string;
    if (field.id === 'email') profile.email = parsed.value as string;
    if (field.id === 'phone') { profile.phone = parsed.value as string; profile.phoneKey = parsed.phoneKey!; }
  }
  if (errors.length) throw invalid(errors);
  return { profile, answers };
}
```

- [ ] **Step 4: rodar e ver passar**

Mesmo comando. Expected: todos PASS. Em seguida, `npm run backend:typecheck`.

Cubra o telefone fixo e o campo adicional PHONE com `+55 98888-1111` e telefone local sem DDD. Ambos devem apontar o campo. Aceite telefone nacional completo com e sem +55, fixo, celular e números internacionais com DDI explícito. Essa validação fica em `form-answers.ts`.

**Pronto quando:** os testes de cada tipo, dos fixos e do envelope passam.

### Tarefa 4.3: `FormSubmissionService`, com leitura pública, envio e match

**Files:**
- Create: `backend/src/crm/form-submission.service.ts`
- Modify: `backend/src/crm/crm.module.ts`, registrando o service
- Test: `backend/tests/form-submission.test.ts`

- [ ] **Step 1: escrever o teste que falha (parte 1: preparação e leitura)**

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { CrmModule } from '../src/crm/crm.module.js';
import { FormsService } from '../src/crm/forms.service.js';
import { FormSubmissionService } from '../src/crm/form-submission.service.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { createFormSchema, updateFormSchema } from '../src/crm/form.schemas.js';
import { createLeadSchema } from '../src/crm/crm.schemas.js';
import { createContext, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>, app: INestApplicationContext;
let forms: FormsService, subs: FormSubmissionService, capture: LeadCaptureService;
let seed: Awaited<ReturnType<typeof seedCompany>>, form: Awaited<ReturnType<FormsService['create']>>;
const ctx = () => ({ userId: seed.ownerId, companyId: seed.companyId });
const fixed = [{ id: 'name', system: true, label: 'Nome' }, { id: 'phone', system: true, label: 'Telefone/WhatsApp' }, { id: 'email', system: true, label: 'E-mail' }];
const extra = randomUUID();
const ip = () => '198.51.100.' + Math.floor(Math.random() * 250);
const body = (answers: Record<string, unknown> = {}, over: object = {}) => ({ formVersion: form.version, consent: true,
  answers: { name: 'Lia', phone: '(11) 98888-1111', email: 'lia@x.com', ...answers }, utm: { source: 'instagram', campaign: 'bf' }, ...over });
const send = (b: object, key = randomUUID()) => subs.submit(form.slug, b, key, ip());
const entries = () => env.db.select().from(s.crmLeadEntries).where(and(eq(s.crmLeadEntries.companyId, seed.companyId), eq(s.crmLeadEntries.formId, form.id)));
const manual = (lead: object) => capture.create(ctx(), createLeadSchema.parse({ lead }), randomUUID());

beforeAll(async () => {
  env = await createTestDatabase('form_submission'); await env.migrate();
  app = await createContext(env.db, CrmModule);
  forms = app.get(FormsService); subs = app.get(FormSubmissionService); capture = app.get(LeadCaptureService);
});
afterAll(async () => { await app?.close(); await env?.drop(); });
beforeEach(async () => {
  seed = await seedCompany(env.db, 'Acme');
  form = await forms.create(ctx(), createFormSchema.parse({ name: 'Campanha interna', fields: [...fixed, { id: extra, kind: 'SHORT_TEXT', label: 'Empresa', required: false }] }), randomUUID());
});

describe('leitura pública (Spec §6.2)', () => {
  it('ativo: sem nome interno, título cai no nome fantasia, fixos obrigatórios', async () => {
    const v = await subs.view(form.slug);
    expect(v).toMatchObject({ status: 'ACTIVE', title: 'Acme', version: 1, company: { tradeName: 'Acme', logoUrl: null } });
    expect(JSON.stringify(v)).not.toContain('Campanha interna');
    expect(JSON.stringify(v)).not.toContain(seed.companyId);
    expect(v.status === 'ACTIVE' && v.fields.slice(0, 3).every(f => f.required)).toBe(true);
  });
  it('inativo e empresa indisponível mostram INACTIVE; excluído e inexistente dão 404', async () => {
    await forms.update(ctx(), form.id, updateFormSchema.parse({ expectedVersion: 1, status: 'INACTIVE' }));
    expect((await subs.view(form.slug)).status).toBe('INACTIVE');
    const other = await forms.create(ctx(), createFormSchema.parse({ name: 'Outro', fields: fixed }), randomUUID());
    await env.db.update(s.companies).set({ status: 'INACTIVE' }).where(eq(s.companies.id, seed.companyId));
    expect((await subs.view(other.slug)).status).toBe('INACTIVE');
    await env.db.update(s.companies).set({ status: 'ACTIVE' }).where(eq(s.companies.id, seed.companyId));
    await forms.remove(ctx(), other.id, other.version);
    await expect(subs.view(other.slug)).rejects.toMatchObject({ status: 404 });
    await expect(subs.view('nao-existe-' + randomUUID().slice(0, 6))).rejects.toMatchObject({ status: 404 });
  });
});

Parte 2 do mesmo arquivo: envio e match.

```ts
describe('envio (Spec §7)', () => {
  it('grava entrada FORM com snapshot, consentimento e UTMs; card sem responsável', async () => {
    expect(await send(body({ [extra]: 'Acme Ltda' }))).toMatchObject({ created: true, contactReused: false });
    const [e] = await entries();
    expect(e).toMatchObject({ captureKind: 'FORM', utmSource: 'instagram', utmCampaign: 'bf', actorUserId: null });
    const resp = e.formResponse as { formVersion: number; answers: { fieldId: string; label: string; value: unknown }[]; consent: { text: string; acceptedAt: string } };
    expect(resp.formVersion).toBe(1);
    expect(resp.answers.find(a => a.fieldId === extra)).toMatchObject({ label: 'Empresa', value: 'Acme Ltda' });
    expect(resp.consent.text).toBe('Concordo que a Acme use meus dados para entrar em contato sobre este pedido.');
    expect(Number.isNaN(Date.parse(resp.consent.acceptedAt))).toBe(false);
    const [card] = await env.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.originEntryId, e.id));
    expect(card).toMatchObject({ title: 'Campanha interna', assignedUserId: null, primaryServiceId: null, commercialStatus: 'NEW' });
    expect(await env.db.select().from(s.customers).where(eq(s.customers.companyId, seed.companyId))).toHaveLength(0);
  });
  it('mesma chave e mesmo corpo: uma entrada; corpo diferente: IDEMPOTENCY_CONFLICT', async () => {
    const key = randomUUID();
    expect((await send(body(), key)).created).toBe(true);
    expect((await send(body(), key)).created).toBe(false);
    expect(await entries()).toHaveLength(1);
    await expect(send(body({ name: 'Outra' }), key)).rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_CONFLICT' } });
  });
  it('honeypot preenchido não grava nada', async () => {
    expect((await send(body({}, { website: 'http://spam' }))).created).toBe(false);
    expect(await entries()).toHaveLength(0);
  });
  it('versão diferente dá FORM_CHANGED; inativo dá FORM_INACTIVE; excluído dá 404', async () => {
    await expect(send(body({}, { formVersion: 99 }))).rejects.toMatchObject({ response: { code: 'FORM_CHANGED' } });
    const u = await forms.update(ctx(), form.id, updateFormSchema.parse({ expectedVersion: 1, status: 'INACTIVE' }));
    await expect(send(body({}, { formVersion: u.version }))).rejects.toMatchObject({ response: { code: 'FORM_INACTIVE' } });
    await forms.remove(ctx(), form.id, u.version);
    await expect(send(body({}, { formVersion: u.version }))).rejects.toMatchObject({ status: 404 });
  });
  it('snapshot não muda depois de editar o formulário', async () => {
    await send(body({ [extra]: 'X' }));
    await forms.update(ctx(), form.id, updateFormSchema.parse({ expectedVersion: 1, fields: [...fixed, { id: extra, kind: 'SHORT_TEXT', label: 'Razão social', required: false }] }));
    const [e] = await entries();
    expect((e.formResponse as { answers: { fieldId: string; label: string }[] }).answers.find(a => a.fieldId === extra)?.label).toBe('Empresa');
  });
});

describe('match de contato (D12, D28)', () => {
  it('telefone em formato diferente reaproveita o contato e não o altera', async () => {
    const m = await manual({ name: 'Lia Antiga', phone: '+55 11 98888-1111', email: 'antiga@x.com' });
    const [before] = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, m.leadId));
    expect(await send(body())).toMatchObject({ contactReused: true });
    const [after] = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, m.leadId));
    expect(after).toEqual(before);
  });
  it('e-mail com caixa e espaços diferentes reaproveita', async () => {
    await manual({ name: 'Lia', email: 'lia@x.com' });
    expect(await send(body({ email: '  LIA@X.com ', phone: '(21) 97777-0000' }))).toMatchObject({ contactReused: true });
  });
  it('telefone em um contato e e-mail em outro: contato novo', async () => {
    await manual({ name: 'A', phone: '11988881111' }); await manual({ name: 'B', email: 'lia@x.com' });
    expect(await send(body())).toMatchObject({ contactReused: false });
  });
  it('dois contatos com o mesmo telefone: contato novo', async () => {
    await manual({ name: 'A', phone: '11988881111' }); await manual({ name: 'B', phone: '(11) 98888-1111' });
    expect(await send(body({ email: 'nova@x.com' }))).toMatchObject({ contactReused: false });
  });
  it('contato arquivado é ignorado', async () => {
    const m = await manual({ name: 'Arq', phone: '11988881111' });
    await env.db.update(s.crmContacts).set({ archivedAt: new Date() }).where(eq(s.crmContacts.id, m.leadId));
    expect(await send(body())).toMatchObject({ contactReused: false });
  });
  it('cliente com o mesmo e-mail não é consultado nem alterado', async () => {
    const [c] = await env.db.insert(s.customers).values({ companyId: seed.companyId, name: 'Cliente Lia', kind: 'PF', email: 'lia@x.com' }).returning();
    expect(await send(body())).toMatchObject({ contactReused: false });
    const [after] = await env.db.select().from(s.customers).where(eq(s.customers.id, c.id));
    expect(after).toEqual(c);
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/form-submission.test.ts`. Expected: FAIL (módulo inexistente).

> Se a inserção em `customers` exigir mais colunas obrigatórias, complete-as conforme `schema.ts` (`customers`, ~l.462). Os testes de match não dependem desses valores.

- [ ] **Step 3: implementar**

```ts
import { ConflictException, HttpException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { companies, crmContacts, crmForms, crmLeadEntries } from '@gestaonf/database/schema';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { DatabaseService } from '../database/database.module.js';
import { companyAvailable } from '../accounts/account-policy.js';
import { CompanyLogoService } from '../companies/company-logo.service.js';
import { RequestThrottleService } from '../common/request-throttle.service.js';
import { isUniqueViolation } from '../common/validate.js';
import { LeadCaptureService } from './lead-capture.service.js';
import { commandHash, lockKeys, type CrmTx } from './crm-normalization.js';
import { SLUG_PATTERN, consentText, defaultThankYou, formFieldsSchema } from './form.schemas.js';
import { buildFormResponse, parsePublic, publicSubmissionSchema, type PublicSubmission, type SubmittedProfile } from './form-answers.js';

const formNotFound = () => new NotFoundException({ statusCode: 404, code: 'FORM_NOT_FOUND', message: 'Formulário não encontrado.' });
const formInactive = () => new ConflictException({ statusCode: 409, code: 'FORM_INACTIVE', message: 'Este formulário não está mais recebendo respostas.' });
const formChanged = () => new ConflictException({ statusCode: 409, code: 'FORM_CHANGED', message: 'Este formulário foi atualizado. Revise suas respostas e envie novamente.' });
type FormRef = { id: string; companyId: string };
export type SubmitResult = { created: false } | { created: true; contactReused: boolean };

@Injectable()
export class FormSubmissionService {
  private readonly logger = new Logger(FormSubmissionService.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(LeadCaptureService) private readonly capture: LeadCaptureService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService,
    @Inject(CompanyLogoService) private readonly logos: CompanyLogoService) {}

  private selectForm(db: CrmTx | DatabaseService['db']) {
    return db.select({ form: crmForms, tradeName: companies.tradeName, available: sql<boolean>`${companyAvailable(companies.id)}` })
      .from(crmForms).innerJoin(companies, eq(companies.id, crmForms.companyId));
  }
  /** GET /public/forms/:slug. Nunca expõe nome interno nem IDs da empresa (Spec §6.2). */
  async view(slug: string) {
    if (!SLUG_PATTERN.test(slug)) throw formNotFound();
    const [row] = await this.selectForm(this.database.db).where(eq(crmForms.slug, slug)).limit(1);
    if (!row || row.form.deletedAt) throw formNotFound();
    const title = row.form.publicTitle ?? row.tradeName;                                   // D21
    const company = { tradeName: row.tradeName, logoUrl: row.hasLogo ? `/public/forms/${row.form.slug}/logo` : null };
    if (row.form.status !== 'ACTIVE' || !row.available) return { status: 'INACTIVE' as const, title, company };
    const fields = formFieldsSchema.parse(row.form.fields).map((f) => ('system' in f ? { ...f, required: true } : f));
    return { status: 'ACTIVE' as const, version: row.form.version, title, description: row.form.description, fields,
      consentText: consentText(row.tradeName), privacyPolicyUrl: row.form.privacyPolicyUrl,
      thankYouMessage: row.form.thankYouMessage ?? defaultThankYou(row.tradeName), company };
  }

```ts
  /** POST /public/forms/:slug/submissions (Spec §7). `ip` vem de `request.ip`, que depende do `trustProxy` (§11.2). */
  async submit(slug: string, body: unknown, rawKey: unknown, ip: string): Promise<SubmitResult> {
    const input = parsePublic(publicSubmissionSchema, body);
    const key = parsePublic(z.uuid({ error: 'Idempotency-Key inválida' }), rawKey);
    await this.throttle.check('form-submit:ip:' + ip, 30, 900, 'form-submit:ip');
    const [ref] = SLUG_PATTERN.test(slug) ? await this.database.db.select({ id: crmForms.id, companyId: crmForms.companyId }).from(crmForms).where(eq(crmForms.slug, slug)).limit(1) : [];
    if (!ref) throw formNotFound();
    await this.throttle.check('form-submit:ip:' + ip + ':form:' + ref.id, 10, 900, 'form-submit:ip-form');
    await this.throttle.check('form-submit:form:' + ref.id, 500, 3600, 'form-submit:form');
    if (input.website?.trim()) { this.logger.warn({ event: 'form_submission_honeypot', formId: ref.id }); return { created: false }; }
    const { website: _honeypot, ...hashed } = input;
    const hash = commandHash({ formId: ref.id, ...hashed });           // envelope já normalizado pelo schema
    const work = () => this.database.db.transaction((tx) => this.submitInTx(tx, ref, input, key, hash));
    try {
      const result = await (async () => { try { return await work(); } catch (e) { if (isUniqueViolation(e)) return work(); throw e; } })();
      if (result.created) this.logger.log({ event: 'form_submission_received', companyId: ref.companyId, formId: ref.id, contactReused: result.contactReused });
      return result;
    } catch (error) {
      if (error instanceof HttpException) this.logger.log({ event: 'form_submission_rejected', formId: ref.id, reason: (error.getResponse() as { code?: string }).code ?? error.getStatus() });
      throw error;
    }
  }

  /** Ordem fixa de locks: comando → formulário (FOR SHARE) → match → funil → contato. Ver lead-capture.service.ts. */
  private async submitInTx(tx: CrmTx, ref: FormRef, input: PublicSubmission, key: string, hash: string): Promise<SubmitResult> {
    const namespace = 'form:' + ref.id;
    await lockKeys(tx, ['crm:command:' + ref.companyId + ':' + namespace + ':' + key]);
    const [previous] = await tx.select({ requestHash: crmLeadEntries.requestHash }).from(crmLeadEntries)
      .where(and(eq(crmLeadEntries.companyId, ref.companyId), eq(crmLeadEntries.commandNamespace, namespace), eq(crmLeadEntries.idempotencyKey, key))).limit(1);
    if (previous) {
      if (previous.requestHash !== hash) throw new ConflictException({ statusCode: 409, code: 'IDEMPOTENCY_CONFLICT', message: 'Envio repetido com dados diferentes.' });
      return { created: false };
    }
    const [row] = await this.selectForm(tx).where(eq(crmForms.id, ref.id)).for('share', { of: crmForms }).limit(1);
    if (!row || row.form.deletedAt) throw formNotFound();
    if (row.form.status !== 'ACTIVE' || !row.available) throw formInactive();
    if (row.form.version !== input.formVersion) throw formChanged();
    const { profile, answers } = buildFormResponse(formFieldsSchema.parse(row.form.fields), input.answers);
    const candidateContactId = await this.matchContact(tx, ref.companyId, profile);
    const result = await this.capture.captureFormInTx(tx, {
      companyId: ref.companyId, formId: ref.id, formName: row.form.name, candidateContactId, profile,
      utm: { utmSource: input.utm.source ?? null, utmMedium: input.utm.medium ?? null, utmCampaign: input.utm.campaign ?? null, utmContent: input.utm.content ?? null, utmTerm: input.utm.term ?? null },
      formResponse: { formVersion: row.form.version, answers,
        consent: { text: consentText(row.tradeName), acceptedAt: new Date().toISOString(), privacyPolicyUrl: row.form.privacyPolicyUrl } },
      key, hash,
    });
    return { created: true, contactReused: result.contactReused };
  }

  /**
   * D12/D28: só `crm_contacts` ativos, nunca `customers`. Reaproveita só com exatamente um contato distinto
   * (telefone, e-mail ou ambos). Os locks por chave serializam dois envios simultâneos da mesma pessoa:
   * o segundo espera o commit do primeiro e, em Read Committed, enxerga o contato criado por ele.
   */
  private async matchContact(tx: CrmTx, companyId: string, p: SubmittedProfile) {
    await lockKeys(tx, ['crm:contact-match:' + companyId + ':phone:' + p.phoneKey, 'crm:contact-match:' + companyId + ':email:' + p.email]);
    const rows = await tx.select({ id: crmContacts.id }).from(crmContacts)
      .where(and(eq(crmContacts.companyId, companyId), isNull(crmContacts.archivedAt), or(eq(crmContacts.phoneKey, p.phoneKey), eq(crmContacts.email, p.email)))).limit(2);
    return rows.length === 1 ? rows[0].id : undefined;
  }
}
```

Registre `FormSubmissionService` em `providers` do `CrmModule`.

- [ ] **Step 4: rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/form-submission.test.ts`. Expected: todos PASS. Em seguida, `npm run backend:typecheck`.

**Pronto quando:** a leitura pública, o envio e todos os casos de match passam.

Na leitura pública, projete a presença da miniatura atual da empresa. Exponha o caminho pelo slug ou `null`. A URL assinada é exclusiva do preview autenticado, pois a chave do objeto contém IDs internos. Acrescente à Tarefa 4.5 `GET /public/forms/:slug/logo` com resolução do formulário não excluído e da imagem atual da empresa. Reuse o leitor interno de `R2StorageService` para objetos finais por meio de `readFinalObject`, com uma leitura sem HEAD, limite pelo tamanho registrado (até 128 KiB), tipo `image/webp` e prazo curto de até 2 s. Preserve a leitura condicional por ETag dos uploads pendentes. Responda bytes WebP com `Cache-Control: no-store`, MIME fixo e `X-Content-Type-Options: nosniff`. Use 404 para logo ausente ou indisponível e formulário inexistente ou excluído. Preserve o logo nos estados inativos. Os logs de erro usam campos fixos. Teste a resposta pública completa e a rota de imagem com armazenamento simulado. Verifique ausência de IDs, caminho interno, URL assinada e redirecionamento, e cubra logo ativo, ausência de imagem e exclusão.

### Tarefa 4.4: testes de concorrência do envio (risco alto)

**Files:**
- Test: `backend/tests/form-submission-concurrency.test.ts`

Use a mesma preparação da Tarefa 4.3: copie o bloco de imports, `beforeAll`, `afterAll`, `beforeEach`, `fixed`, `body` e `entries`, e troque o prefixo do banco por `'form_concurrency'`. Acrescente `LeadsService` e `versionSchema` aos imports.

- [ ] **Step 1: escrever os testes**

```ts
// imports e preparação: iguais aos da Tarefa 4.3, mais:
import { LeadsService } from '../src/crm/leads.service.js';
import { createLeadSchema } from '../src/crm/crm.schemas.js';
// em beforeAll: leads = app.get(LeadsService);

const N = 8;
const sendFrom = (i: number, b: object, key = randomUUID()) => subs.submit(form.slug, b, key, '192.0.2.' + (i + 1));   // IPs distintos: o teste não esbarra no limite por IP

describe('concorrência (Spec §7.3)', () => {
  it('N envios simultâneos da mesma pessoa nova: 1 contato e N cards', async () => {
    const results = await Promise.all(Array.from({ length: N }, (_, i) => sendFrom(i, body())));
    expect(results.filter(r => r.created)).toHaveLength(N);
    const contacts = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.companyId, seed.companyId));
    expect(contacts).toHaveLength(1);
    const cards = await env.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.contactId, contacts[0].id));
    expect(cards).toHaveLength(N);
  });
  it('N envios simultâneos com a mesma chave: 1 entrada', async () => {
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: N }, (_, i) => sendFrom(i, body(), key)));
    expect(results.filter(r => r.created)).toHaveLength(1);
    expect(await entries()).toHaveLength(1);
  });
  it('envio x arquivamento do contato: nunca sobra contato arquivado com card aberto do formulário', async () => {
    const m = await capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'Lia', phone: '11988881111' } }), randomUUID());
    const [card] = await env.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.contactId, m.leadId));
    await env.db.update(s.crmOpportunities).set({ archivedAt: new Date() }).where(eq(s.crmOpportunities.id, card.id));  // libera o arquivamento
    const [c] = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, m.leadId));
    await Promise.allSettled([sendFrom(0, body()), leads.archive(ctx(), m.leadId, c.version)]);
    const [after] = await env.db.select().from(s.crmContacts).where(eq(s.crmContacts.id, m.leadId));
    const open = await env.db.select().from(s.crmOpportunities).where(and(eq(s.crmOpportunities.contactId, m.leadId), isNull(s.crmOpportunities.archivedAt)));
    if (after.archivedAt) expect(open).toHaveLength(0);       // o arquivamento venceu: o envio criou contato novo
    else expect(open).toHaveLength(1);                         // o envio venceu: o arquivamento foi recusado
  });
  it('envio x desativação: o envio é aceito com a definição antiga ou recusado com FORM_INACTIVE ou FORM_CHANGED', async () => {
    const [sent, updated] = await Promise.allSettled([sendFrom(0, body()), forms.update(ctx(), form.id, updateFormSchema.parse({ expectedVersion: 1, status: 'INACTIVE' }))]);
    expect(updated.status).toBe('fulfilled');
    if (sent.status === 'rejected') expect(['FORM_INACTIVE', 'FORM_CHANGED']).toContain((sent.reason as { response: { code: string } }).response.code);
    else expect(await entries()).toHaveLength(1);
  });
  it('envio x exclusão: o envio é aceito antes ou recebe 404/FORM_CHANGED depois', async () => {
    const [sent] = await Promise.allSettled([sendFrom(0, body()), forms.remove(ctx(), form.id, 1)]);
    if (sent.status === 'rejected') expect([404, 409]).toContain((sent.reason as { status: number }).status);
  });
  it('envio x addEntry manual no mesmo contato não entra em deadlock', async () => {
    const m = await capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'Lia', phone: '11988881111' } }), randomUUID());
    const ops = Array.from({ length: N }, (_, i) => i % 2 ? sendFrom(i, body()) : capture.addEntry(ctx(), m.leadId, createEntrySchema.parse({}), randomUUID()));
    const results = await Promise.allSettled(ops);
    expect(results.every(r => r.status === 'fulfilled')).toBe(true);
  });
});
```

Inclua `isNull` no import de `drizzle-orm` e `createEntrySchema` no import de `crm.schemas.js`.

- [ ] **Step 2: rodar**

Run: `npm run test -w @gestaonf/api -- tests/form-submission-concurrency.test.ts`

Expected: todos PASS. Rode **3 vezes** seguidas para dar chance às intercalações.

- [ ] **Step 3: se falhar**

Uma falha intermitente é defeito de ordem de locks ou de revalidação. **Não** acrescente retry nem sleep. Confira a ordem comando → formulário → match → funil → contato. Se a causa for de desenho, devolva ao Arquiteto como *Planejamento*.

Inclua a alteração concorrente de identificadores. Em uma transação separada, segure o advisory lock do funil enquanto o envio identifica o contato. Aguarde a evidência de que o envio está esperando no banco. Faça o PATCH real de ambos os identificadores e solte o lock do funil após o commit. O envio cria outro contato. Se só um identificador mudar e o outro continuar a corresponder, o envio reaproveita o contato sem sobrescrever o PATCH.

**Pronto quando:** os testes de concorrência passam em três execuções consecutivas.

**Revisor:** confira que nenhum teste usa `setTimeout`, que os testes dependem de invariantes (e não de ordem de chegada) e que o teste de deadlock cobre a ordem funil → contato.

### Tarefa 4.5: `PublicFormsController` e testes HTTP (risco alto)

**Files:**
- Create: `backend/src/crm/public-forms.controller.ts`
- Modify: `backend/src/crm/crm.module.ts`, em `controllers`
- Test: `backend/tests/public-forms-http.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createHash, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { CrmModule } from '../src/crm/crm.module.js';
import { FormsService } from '../src/crm/forms.service.js';
import { createFormSchema } from '../src/crm/form.schemas.js';
import { PUBLIC_BODY_LIMIT, registerPublicRouteLimits } from '../src/common/public-routes.js';
import { createHttpApp, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>, app: NestFastifyApplication, forms: FormsService;
let seed: Awaited<ReturnType<typeof seedCompany>>, form: Awaited<ReturnType<FormsService['create']>>;
const fixed = [{ id: 'name', system: true, label: 'Nome' }, { id: 'phone', system: true, label: 'Telefone' }, { id: 'email', system: true, label: 'E-mail' }];
const payload = (over: object = {}) => ({ formVersion: 1, consent: true, answers: { name: 'Lia', phone: '11988881111', email: 'lia@x.com' }, ...over });
const post = (ip: string, body: object = payload(), key = randomUUID()) => app.inject({ method: 'POST', url: '/public/forms/' + form.slug + '/submissions',
  headers: { 'content-type': 'application/json', 'idempotency-key': key, 'x-forwarded-for': ip }, payload: JSON.stringify(body) });

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'public-forms-isolated-test-secret-with-32-chars');
  env = await createTestDatabase('public_forms_http'); await env.migrate();
  app = await createHttpApp(env.db, CrmModule, (a) => registerPublicRouteLimits(a.getHttpAdapter().getInstance()));
  forms = app.get(FormsService);
});
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });
beforeEach(async () => {
  seed = await seedCompany(env.db, 'Acme');
  form = await forms.create({ userId: seed.ownerId, companyId: seed.companyId }, createFormSchema.parse({ name: 'Interna', fields: fixed }), randomUUID());
});

describe('rotas públicas (Spec §6.2, §9)', () => {
  it('GET sem login, com no-store e sem nome interno', async () => {
    const r = await app.inject({ method: 'GET', url: '/public/forms/' + form.slug });
    expect(r.statusCode).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).not.toContain('Interna');
  });
  it('POST 201 e repetição 200, sempre { status: RECEIVED } sem IDs', async () => {
    const key = randomUUID();
    const a = await post('203.0.113.1', payload(), key), b = await post('203.0.113.1', payload(), key);
    expect([a.statusCode, b.statusCode]).toEqual([201, 200]);
    expect(a.json()).toEqual({ status: 'RECEIVED' });
    expect(b.json()).toEqual({ status: 'RECEIVED' });
  });
  it('honeypot: 200 sem gravar', async () => {
    expect((await post('203.0.113.2', payload({ website: 'x' }))).statusCode).toBe(200);
    expect(await env.db.select().from(s.crmLeadEntries).where(eq(s.crmLeadEntries.formId, form.id))).toHaveLength(0);
  });
  it('11º envio do mesmo IP no mesmo formulário: 429 RATE_LIMITED', async () => {
    for (let i = 0; i < 10; i++) expect((await post('203.0.113.3')).statusCode).toBe(201);
    const r = await post('203.0.113.3');
    expect(r.statusCode).toBe(429);
    expect(r.json()).toMatchObject({ code: 'RATE_LIMITED' });
  });
  it('limite por formulário (500/h) e global por IP (30/15 min)', async () => {
    const formKey = createHash('sha256').update('form-submit:form:' + form.id).digest('hex');
    await env.db.insert(s.publicRequestLimits).values({ key: formKey, startedAt: new Date(), count: 500 });
    expect((await post('203.0.113.4')).statusCode).toBe(429);
    const ipKey = createHash('sha256').update('form-submit:ip:203.0.113.5').digest('hex');
    await env.db.insert(s.publicRequestLimits).values({ key: ipKey, startedAt: new Date(), count: 30 });
    expect((await post('203.0.113.5')).statusCode).toBe(429);
  });
  it('corpo acima de 64 KB: 413', async () => {
    expect((await post('203.0.113.6', payload({ answers: { name: 'x'.repeat(PUBLIC_BODY_LIMIT) } }))).statusCode).toBe(413);
  });
  it('Idempotency-Key ausente ou inválida: 400', async () => {
    const r = await app.inject({ method: 'POST', url: '/public/forms/' + form.slug + '/submissions', headers: { 'content-type': 'application/json' }, payload: JSON.stringify(payload()) });
    expect(r.statusCode).toBe(400);
  });
  it('erro de validação devolve code VALIDATION e errors por campo', async () => {
    const r = await post('203.0.113.7', payload({ answers: { name: 'Lia', phone: '98888', email: 'lia@x.com' } }));
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ code: 'VALIDATION', errors: [{ path: 'answers.phone', message: 'Informe o telefone com DDD.' }] });
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/public-forms-http.test.ts`. Expected: FAIL (404 nas rotas).

- [ ] **Step 3: implementar**

O projeto não tem guard global (não há `APP_GUARD` em `app.module.ts`). Esta classe **não** usa `@UseGuards`, de propósito.

```ts
import { Body, Controller, Get, Header, Headers, Inject, Param, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { FormSubmissionService } from './form-submission.service.js';

/** Rotas sem autenticação (Spec §6.2). A empresa vem só do formulário. O corpo é limitado por `registerPublicRouteLimits`. */
@ApiTags('Formulários públicos')
@Controller('public/forms')
export class PublicFormsController {
  constructor(@Inject(FormSubmissionService) private readonly submissions: FormSubmissionService) {}
  @Get(':slug') @Header('Cache-Control', 'no-store')
  view(@Param('slug') slug: string) { return this.submissions.view(slug); }
  @Post(':slug/submissions') @Header('Cache-Control', 'no-store')
  async submit(@Param('slug') slug: string, @Body() body: unknown, @Headers('idempotency-key') key: unknown,
    @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const result = await this.submissions.submit(slug, body, key, request.ip);
    reply.status(result.created ? 201 : 200);
    return { status: 'RECEIVED' as const };
  }
}
```

- [ ] **Step 4: rodar e ver passar**

Mesmo comando. Expected: 8 PASS.

**Pronto quando:** as rotas públicas se comportam como na Spec, sem autenticação e sem expor IDs.

### Tarefa 4.6: `trustProxy` e `bodyLimit` no `main.ts`

**Files:**
- Create: `backend/src/common/trust-proxy.ts`
- Modify: `backend/src/main.ts:20` (FastifyAdapter) e a linha logo após `NestFactory.create`
- Modify: `.env.example`, com a variável `TRUST_PROXY`
- Test: `backend/tests/trust-proxy.test.ts` (unitário)

- [ ] **Step 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { trustProxySetting } from '../src/common/trust-proxy.js';

describe('TRUST_PROXY (Spec §11.2)', () => {
  it('vazio ou false desliga', () => { expect(trustProxySetting(undefined)).toBe(false); expect(trustProxySetting('')).toBe(false); expect(trustProxySetting('false')).toBe(false); });
  it('recusa quantidade de saltos sem identificar o proxy', () => { expect(() => trustProxySetting('1')).toThrow(/TRUST_PROXY/); });
  it('lista de IPs ou CIDRs', () => { expect(trustProxySetting('10.0.0.0/8, 172.16.0.1')).toEqual(['10.0.0.0/8', '172.16.0.1']); });
  it('true é recusado (permitiria falsificar X-Forwarded-For)', () => { expect(() => trustProxySetting('true')).toThrow(/TRUST_PROXY/); });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/trust-proxy.test.ts`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: implementar**

```ts
import { isIP } from 'node:net';

export function trustProxySetting(value = process.env.TRUST_PROXY): false | string[] {
  const setting = value?.trim().toLowerCase();
  if (!setting || setting === 'false') return false;
  const addresses = setting.split(',').map((entry) => entry.trim());
  if (addresses.every(validProxyAddress)) return addresses;
  throw new Error('TRUST_PROXY deve conter IPs ou CIDRs explícitos, separados por vírgula, ou ficar vazio.');
}

function validProxyAddress(entry: string): boolean {
  const [address, bits, ...extra] = entry.split('/');
  const version = isIP(address);
  if (version === 0 || address.includes('%') || extra.length) return false;
  return bits === undefined || (/^\d+$/.test(bits) && Number(bits) > 0 && Number(bits) <= (version === 4 ? 32 : 128));
}
```

Em `main.ts`:

```ts
import { registerPublicRouteLimits } from './common/public-routes.js';
import { trustProxySetting } from './common/trust-proxy.js';
// ...
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter({ logger: true, trustProxy: trustProxySetting(), ...(https ? { https } : {}) }));
  registerPublicRouteLimits(app.getHttpAdapter().getInstance());   // antes de qualquer registro de rotas (listen)
```

Em `.env.example`, acrescente:

```
# IPs ou CIDRs explícitos dos proxies reversos, separados por vírgula. Vazio = sem proxy.
TRUST_PROXY=
```

- [ ] **Step 4: rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/trust-proxy.test.ts && npm run backend:typecheck`. Expected: PASS e sem erros.

- [ ] **Step 5: verificação manual local**

1. Rode `npm run backend:dev`.
2. Execute `curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:4030/public/forms/inexistente-x/submissions -H "content-type: application/json" -H "idempotency-key: 6f1c2c1e-0000-4000-8000-000000000000" -d "{\"formVersion\":1,\"consent\":true,\"answers\":{}}"`. Expected: `404`.
3. Se o HTTPS local estiver ligado, use `https://` e `-k`.

- [ ] **Step 6: proteger os dados pessoais nos logs públicos (Spec §9)**

O Fastify registra o IP e a URL no log padrão, inclusive nas requisições que terminam no parser. O Nest registra exceções inesperadas, e erros do Drizzle podem conter parâmetros do banco.

- Configure `LogController` no adaptador para suprimir o log padrão somente nas rotas públicas. Identifique o prefixo `/public` pela rota registrada ou pelo caminho efetivo, cobrindo CORS e 404. Considere a forma absoluta da URL e a codificação do primeiro segmento. Preserve `request.ip` para o rate limit.
- Em `onResponse`, registre `public_request_completed` com ID gerado pelo servidor, método, template cadastrado ou `/public/*`, status e duração. Use esses campos fixos. Preserve os eventos de negócio especificados.
- Registre um filtro Nest baseado em `BaseExceptionFilter` antes da inicialização. Delegue as respostas HTTP esperadas e os erros privados ao tratamento padrão. Para exceção inesperada ou 5xx público, registre `public_request_failed` com ID e template e devolva o 500 genérico. Preserve o 413 do parser. Aplique `Cache-Control: no-store` também nas respostas de erro das rotas públicas de formulário.
- Verifique status e logs com Fastify e Nest reais. Cubra POST válido, 413, 500 com parâmetros fictícios do banco, GET, 404, preflight e uma rota privada. Os logs públicos devem conter os eventos esperados e excluir IP direto ou encaminhado, query, slug, respostas e exceção. Na rota privada, confirme os logs padrão.

Verifique também, com HTTP real, que um peer fora da lista ignora `X-Forwarded-For` e que o proxy autorizado distingue dois IPs de visitantes. O Fastify instalado rejeita a configuração apenas por saltos em runtime, pois ela não valida o peer imediato.

**Pronto quando:** a API sobe com o limite de corpo, a lista de proxies explícitos e os logs públicos validados.

### Tarefa 4.7: limpeza diária de `public_request_limits`

**Files:**
- Create: `backend/src/jobs/public-limits-cleanup-worker.service.ts`
- Modify: `backend/src/jobs/worker.module.ts`, em `providers`

Segue o padrão de `invitation-expiry-worker.service.ts`.

- [ ] **Step 1: implementar**

```ts
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.module.js';

/** Spec §5.4/§9: as linhas de rate limit (hash do IP) não ficam mais de 1 dia. */
@Injectable()
export class PublicLimitsCleanupWorkerService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | null = null;
  private stopping = false;
  private readonly logger = new Logger(PublicLimitsCleanupWorkerService.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
  onApplicationBootstrap() { this.tick(); this.timer = setInterval(() => this.tick(), 60 * 60_000); }
  private tick() {
    if (this.running || this.stopping) return;
    this.running = this.database.db.execute(sql`delete from public_request_limits where started_at < now() - interval '1 day'`)
      .then(() => undefined).catch(() => { this.logger.error({ event: 'public_limits_cleanup_failed' }); }).finally(() => { this.running = null; });
  }
  async onModuleDestroy() { this.stopping = true; if (this.timer) clearInterval(this.timer); await this.running; }
}
```

- [ ] **Step 2: typecheck e suíte completa do backend**

Run: `npm run backend:typecheck && npm run backend:test`. Expected: sem erros, todos PASS.

**Pronto quando:** o worker está registrado e a suíte inteira está verde.

**Fim da Etapa 4:** revisão do Revisor com foco em concorrência, rota pública e throttle.

---

## Etapa 5: integração no CRM (filtro, origem e respostas no detalhe)

### Tarefa 5.1: filtro `formId`, `origin.formName`/`formDeleted` e `formResponse` só no detalhe

**Files:**
- Modify: `backend/src/crm/crm.schemas.ts` (`listFields`: `formId: idSchema.optional()`)
- Modify: `backend/src/crm/crm-query.ts` (`negotiationFilters`, `needsNegotiation`, `publicEntry`, novo `formJoin`)
- Modify: `backend/src/crm/opportunities.service.ts` (`page` e `get`)
- Test: `backend/tests/crm-form-listing.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CrmModule } from '../src/crm/crm.module.js';
import { FormsService } from '../src/crm/forms.service.js';
import { FormSubmissionService } from '../src/crm/form-submission.service.js';
import { OpportunitiesService } from '../src/crm/opportunities.service.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { createFormSchema } from '../src/crm/form.schemas.js';
import { createLeadSchema, listSchema } from '../src/crm/crm.schemas.js';
import { createContext, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>, app: INestApplicationContext;
let forms: FormsService, subs: FormSubmissionService, opps: OpportunitiesService, capture: LeadCaptureService;
let seed: Awaited<ReturnType<typeof seedCompany>>;
const ctx = () => ({ userId: seed.ownerId, companyId: seed.companyId });
const fixed = [{ id: 'name', system: true, label: 'Nome' }, { id: 'phone', system: true, label: 'Telefone' }, { id: 'email', system: true, label: 'E-mail' }];
const newForm = (name: string) => forms.create(ctx(), createFormSchema.parse({ name, fields: fixed }), randomUUID());
const submit = (f: { slug: string; version: number }, n: number) => subs.submit(f.slug, { formVersion: f.version, consent: true,
  answers: { name: 'P' + n, phone: '119' + String(80000000 + n), email: 'p' + n + '@x.com' } }, randomUUID(), '192.0.2.' + n);
beforeAll(async () => {
  env = await createTestDatabase('crm_form_listing'); await env.migrate(); app = await createContext(env.db, CrmModule);
  forms = app.get(FormsService); subs = app.get(FormSubmissionService); opps = app.get(OpportunitiesService); capture = app.get(LeadCaptureService);
});
afterAll(async () => { await app?.close(); await env?.drop(); });
beforeEach(async () => { seed = await seedCompany(env.db, 'Acme'); });

describe('CRM x formulários (D13, D14)', () => {
  it('filtra por formId, inclusive excluído, e expõe formName/formDeleted sem formResponse na lista', async () => {
    const a = await newForm('Form A'), b = await newForm('Form B');
    await submit(a, 1); await submit(a, 2); await submit(b, 3);
    await capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'Manual' } }), randomUUID());
    await forms.remove(ctx(), a.id, a.version);
    const list = await opps.list(ctx(), listSchema.parse({ formId: a.id }));
    expect(list.total).toBe(2);
    for (const item of list.items) {
      expect(item.origin).toMatchObject({ formId: a.id, formName: 'Form A', formDeleted: true });
      expect(item.origin).not.toHaveProperty('formResponse');
    }
    expect((await opps.overview([seed.companyId], listSchema.parse({ formId: b.id }), [])).total).toBe(1);
  });
  it('detalhe traz formResponse; manual traz formId null', async () => {
    const f = await newForm('Detalhe');
    await submit(f, 4);
    const [item] = (await opps.list(ctx(), listSchema.parse({ formId: f.id }))).items;
    const detail = await opps.get(ctx(), item.id);
    expect(detail.origin).toMatchObject({ formId: f.id, formName: 'Detalhe', formDeleted: false });
    expect(detail.origin.formResponse).toMatchObject({ formVersion: 1 });
    const m = await capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'Manual' } }), randomUUID());
    expect((await opps.get(ctx(), m.opportunityId)).origin).toMatchObject({ formId: null, formName: null, formResponse: null });
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/crm-form-listing.test.ts`. Expected: FAIL (`formId` recusado pelo schema estrito).

- [ ] **Step 3: implementar**

`crm.schemas.ts`: em `listFields`, acrescente `formId: idSchema.optional(),`. O `listOverviewSchema` herda o campo automaticamente.

`crm-query.ts`:

```ts
import { crmForms } from '@gestaonf/database/schema';
// negotiationFilters, depois do filtro de sourceFormReference:
  if (input.formId) filters.push(eq(crmLeadEntries.formId, input.formId));
// needsNegotiation: acrescente `|| input.formId` à expressão.

export const formJoin = and(eq(crmForms.companyId, crmLeadEntries.companyId), eq(crmForms.id, crmLeadEntries.formId));
type EntryForm = { name: string; deletedAt: Date | null } | null;
/** Entrada sem os campos técnicos e sem `formResponse` (listagens). */
export function publicEntry(entry: typeof crmLeadEntries.$inferSelect, form: EntryForm = null) {
  const { commandNamespace: _namespace, idempotencyKey: _key, requestHash: _hash, formResponse: _response, ...data } = entry;
  return { ...data, formName: form?.name ?? null, formDeleted: form ? form.deletedAt !== null : false };
}
/** Spec §6.1: `formResponse` só no detalhe da negociação. */
export function detailEntry(entry: typeof crmLeadEntries.$inferSelect, form: EntryForm = null) {
  return { ...publicEntry(entry, form), formResponse: entry.formResponse ?? null };
}
```

`opportunities.service.ts`:
- Em `page()`, acrescente ao `select` o campo `form: { name: crmForms.name, deletedAt: crmForms.deletedAt }` e `.leftJoin(crmForms, formJoin)` depois do `innerJoin(crmLeadEntries, entryJoin)`. No `map`, use `origin: publicEntry(r.entry, r.form)`. A consulta de total não muda.
- Em `get()`, troque a busca da entrada por:

```ts
      db.select({ entry: crmLeadEntries, form: { name: crmForms.name, deletedAt: crmForms.deletedAt } }).from(crmLeadEntries).leftJoin(crmForms, formJoin)
        .where(and(eq(crmLeadEntries.companyId, a.companyId), eq(crmLeadEntries.id, card.originEntryId))).limit(1),
```

  e devolva `origin: detailEntry(entryRow.entry, entryRow.form)`, renomeando a variável desestruturada para `[entryRow]`.

Os demais usos de `publicEntry` (`leads.service.ts`) continuam com `form = null`. É aceitável: essas telas não exibem dados do formulário.

- [ ] **Step 4: rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/crm-form-listing.test.ts && npm run backend:typecheck`. Expected: PASS e sem erros.

- [ ] **Step 5: suíte completa do backend**

Run: `npm run backend:test`. Expected: todos PASS.

**Pronto quando:** o filtro, a origem e o detalhe estão corretos, e a suíte está verde.

**Fim da Etapa 5:** revisão.

---

## Etapa 6: frontend `/formularios` e o construtor

> O frontend não tem testes unitários. Cada tarefa termina com `npm run frontend:typecheck` e, no fim da etapa, com `npm run frontend:build` e o roteiro manual R1 (Etapa 10). A estilização é em CSS puro, com os tokens de `frontend/src/styles.css` e a direção visual aprovada (sidebar estilo Asaas, cantos moderados, sem pílula). Não use Tailwind.

### Tarefa 6.1: tela no catálogo, rota, ícone e contratos do cliente HTTP

**Files:**
- Modify: `packages/permissions/src/screens.ts`. Depois de `proposals`:
  `forms: { path: '/formularios', label: 'Formulários', group: 'crm', menu: true, requires: 'forms.access' },`
- Modify: `frontend/src/features/permissions/screens.ts`, com `forms: FileInput` em `SCREEN_ICONS` (import de `lucide-react`)
- Modify: `frontend/src/main.tsx`: lazy `FormsPage` e `PublicFormPage`; título `'Formulários'` no `SessionGate`; `page === 'forms' ? <FormsPage user={session.data} />`; rota `/formularios`; e `<Route path="/f/:slug" …>` **fora** do `SessionGate`, antes de `*`, no mesmo formato de `/aceitar-convite`
- Modify: `frontend/src/api/client.ts`

- [ ] **Step 1: tipos em `client.ts`**

Espelham os contratos da Spec §6. São a única fonte de tipos do frontend.

```ts
export type FormFieldKind = 'SHORT_TEXT' | 'LONG_TEXT' | 'EMAIL' | 'PHONE' | 'NUMBER' | 'DATE' | 'SELECT' | 'MULTI_SELECT';
export type FormOption = { id: string; label: string };
export type SystemFormField = { id: 'name' | 'phone' | 'email'; system: true; label: string; help: string | null; required?: true };
export type CustomFormField = { id: string; kind: FormFieldKind; label: string; help: string | null; required: boolean; options?: FormOption[] };
export type FormFieldDef = SystemFormField | CustomFormField;
export type CrmForm = {
  id: string; companyId: string; name: string; slug: string; publicTitle: string | null; description: string | null;
  fields: FormFieldDef[]; thankYouMessage: string | null; privacyPolicyUrl: string | null; status: 'ACTIVE' | 'INACTIVE';
  version: number; createdAt: string; updatedAt: string; deletedAt: string | null;
};
export type CrmFormListItem = CrmForm & { entryCount: number; lastEntryAt: string | null };
export type CrmFormInput = Pick<CrmForm, 'name' | 'publicTitle' | 'description' | 'fields' | 'thankYouMessage' | 'privacyPolicyUrl'> & { slug?: string };
export type FormPreviewContext = { company: { tradeName: string; logoUrl: string | null }; consentText: string; defaultThankYouMessage: string };
export type FormFilterOption = { id: string; companyId: string; name: string; slug: string; deleted: boolean };
export type PublicFormDefinition =
  | { status: 'ACTIVE'; version: number; title: string; description: string | null; fields: FormFieldDef[]; consentText: string; privacyPolicyUrl: string | null; thankYouMessage: string; company: FormPreviewContext['company'] }
  | { status: 'INACTIVE'; title: string; company: FormPreviewContext['company'] };
export type FormAnswerInput = string | string[] | null;
export type FormSnapshotValue = string | { optionId: string; label: string } | { optionId: string; label: string }[] | null;
export type FormResponse = { formVersion: number; answers: { fieldId: string; label: string; kind: string; value: FormSnapshotValue }[]; consent: { text: string; acceptedAt: string; privacyPolicyUrl: string | null } };
```

Altere também:
- `CrmEntry`: acrescente `formId: string | null; formName: string | null; formDeleted: boolean;`
- `CrmOpportunityDetail`: passa a ser `Omit<CrmOpportunity, 'lead' | 'origin'> & { lead: CrmLead; origin: CrmEntry & { formResponse: FormResponse | null }; stageName: string | null; serviceName: string | null }`
- `CrmFilters`: acrescente `formId?: string;`
- `CrmActivity`: acrescente `causeReference: string | null;`

- [ ] **Step 2: métodos autenticados em `api`**

```ts
  crmForms: (companyId: string, p: { search?: string; status: 'ACTIVE' | 'INACTIVE' | 'ALL'; page: number; limit: number }) => {
    const q = new URLSearchParams({ status: p.status, offset: String(p.page * p.limit), limit: String(p.limit), ...(p.search ? { search: p.search } : {}) });
    return request<{ items: CrmFormListItem[]; total: number; limit: number; offset: number }>(`/crm/forms?${q}`, {}, { companyId });
  },
  crmForm: (companyId: string, id: string) => request<CrmForm>(`/crm/forms/${id}`, {}, { companyId }),
  crmFormSlugSuggestion: (companyId: string, source: string, signal?: AbortSignal) =>
    request<{ slug: string; available: boolean; suggestion: string | null }>(`/crm/forms/slug-suggestion?source=${encodeURIComponent(source)}`, { signal }, { companyId }),
  crmFormPreviewContext: (companyId: string) => request<FormPreviewContext>('/crm/forms/preview-context', {}, { companyId }),
  createCrmForm: (companyId: string, input: CrmFormInput, key: string) =>
    request<CrmForm>('/crm/forms', { method: 'POST', headers: { 'Idempotency-Key': key }, body: json(input) }, { companyId }),
  updateCrmForm: (companyId: string, id: string, input: Partial<Omit<CrmFormInput, 'slug'>> & { expectedVersion: number; status?: CrmForm['status'] }) =>
    request<CrmForm>(`/crm/forms/${id}`, { method: 'PATCH', body: json(input) }, { companyId }),
  deleteCrmForm: (companyId: string, id: string, expectedVersion: number) =>
    request<void>(`/crm/forms/${id}`, { method: 'DELETE', body: json({ expectedVersion }) }, { companyId }),
  crmFormOptions: (companyId: string) => request<{ items: FormFilterOption[] }>('/crm/forms/options', {}, { companyId }),
  crmOverviewFormOptions: (scope: CompanyScopeParam) => request<{ items: FormFilterOption[] }>(`/crm/overview/forms?${new URLSearchParams(scope)}`),
```

- [ ] **Step 3: cliente público, sem credenciais e sem refresh**

```ts
async function publicRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  let response: Response;
  try { response = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: 'omit' }); }
  catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'Não foi possível enviar. Tente novamente.');
  }
  if (!response.ok) throw await readError(response);
  return response.json() as Promise<T>;
}
/** Página pública /f/:slug (Spec §4.4). Nunca envia cookies nem X-Company-Id. */
export const publicApi = {
  form: (slug: string, signal?: AbortSignal) => publicRequest<PublicFormDefinition>(`/public/forms/${encodeURIComponent(slug)}`, { signal }),
  submit: (slug: string, body: { formVersion: number; answers: Record<string, FormAnswerInput>; consent: true; utm: Record<string, string>; website?: string }, key: string) =>
    publicRequest<{ status: 'RECEIVED' }>(`/public/forms/${encodeURIComponent(slug)}/submissions`, { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(body) }),
};
```

- [ ] **Step 4: typecheck**

Crie arquivos provisórios exportando `FormsPage` e `PublicFormPage`, que retornam `null`. Eles serão preenchidos nas Tarefas 6.5 e 7.1 e só existem para o lazy import compilar.

Run: `npm run permissions:test && npm run typecheck`. Expected: sem erros.

**Pronto quando:** o menu mostra "Formulários" no grupo CRM para quem tem `forms.access`, `/formularios` abre a tela provisória e `/f/x` abre sem login.

### Tarefa 6.2: estado do construtor (`form-builder-state.ts`)

**Files:**
- Create: `frontend/src/features/crm/forms/form-builder-state.ts`

É o único dono do rascunho. O reducer é puro: os IDs são gerados no handler (`crypto.randomUUID()`) e chegam pela ação. Os limites são só a dica de interface (desabilitar "Adicionar"); o servidor é a autoridade.

- [ ] **Step 1: implementar**

```ts
import type { CrmForm, CrmFormInput, CustomFormField, FormFieldDef, FormFieldKind } from '../../../api/client';

export const MAX_CUSTOM_FIELDS = 30;
export const MAX_OPTIONS = 50;
export const isChoice = (k: FormFieldKind) => k === 'SELECT' || k === 'MULTI_SELECT';
export const KIND_LABELS: Record<FormFieldKind, string> = { SHORT_TEXT: 'Texto curto', LONG_TEXT: 'Texto longo', EMAIL: 'E-mail', PHONE: 'Telefone/WhatsApp', NUMBER: 'Número', DATE: 'Data', SELECT: 'Lista suspensa', MULTI_SELECT: 'Múltipla escolha' };
const SYSTEM: FormFieldDef[] = [
  { id: 'name', system: true, label: 'Nome', help: null }, { id: 'phone', system: true, label: 'Telefone/WhatsApp', help: null }, { id: 'email', system: true, label: 'E-mail', help: null },
];
export type Draft = { name: string; slug: string; slugTouched: boolean; publicTitle: string; description: string; thankYouMessage: string; privacyPolicyUrl: string; fields: FormFieldDef[] };
type TextKey = 'name' | 'publicTitle' | 'description' | 'thankYouMessage' | 'privacyPolicyUrl';
export type DraftAction =
  | { type: 'text'; key: TextKey; value: string }
  | { type: 'slug'; value: string }                                   // '' volta à geração automática (D4)
  | { type: 'fieldText'; id: string; key: 'label' | 'help'; value: string }
  | { type: 'required'; id: string; value: boolean }
  | { type: 'kind'; id: string; kind: FormFieldKind; optionId: string }
  | { type: 'add'; kind: FormFieldKind; id: string; optionId: string }
  | { type: 'remove'; id: string }
  | { type: 'move'; id: string; delta: -1 | 1 }
  | { type: 'addOption'; fieldId: string; id: string }
  | { type: 'optionLabel'; fieldId: string; id: string; value: string }
  | { type: 'removeOption'; fieldId: string; id: string }
  | { type: 'moveOption'; fieldId: string; id: string; delta: -1 | 1 };

export function initialDraft(form?: CrmForm): Draft {
  return form
    ? { name: form.name, slug: form.slug, slugTouched: true, publicTitle: form.publicTitle ?? '', description: form.description ?? '', thankYouMessage: form.thankYouMessage ?? '', privacyPolicyUrl: form.privacyPolicyUrl ?? '', fields: form.fields }
    : { name: '', slug: '', slugTouched: false, publicTitle: '', description: '', thankYouMessage: '', privacyPolicyUrl: '', fields: SYSTEM };
}
const swap = <T,>(list: T[], i: number, j: number) => { if (j < 0 || j >= list.length) return list; const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; return next; };
const mapCustom = (fields: FormFieldDef[], id: string, fn: (f: CustomFormField) => CustomFormField) => fields.map((f) => (f.id === id && !('system' in f) ? fn(f) : f));

```ts
export function draftReducer(state: Draft, action: DraftAction): Draft {
  switch (action.type) {
    case 'text': return { ...state, [action.key]: action.value };
    case 'slug': return { ...state, slug: action.value.toLowerCase(), slugTouched: action.value !== '' };
    case 'fieldText': return { ...state, fields: state.fields.map((f) => (f.id === action.id ? { ...f, [action.key]: action.key === 'help' ? (action.value || null) : action.value } : f)) };
    case 'required': return { ...state, fields: mapCustom(state.fields, action.id, (f) => ({ ...f, required: action.value })) };
    case 'kind': return { ...state, fields: mapCustom(state.fields, action.id, (f) => ({ ...f, kind: action.kind,
      options: isChoice(action.kind) ? (f.options?.length ? f.options : [{ id: action.optionId, label: 'Opção 1' }]) : undefined })) };
    case 'add': {
      if (state.fields.length - 3 >= MAX_CUSTOM_FIELDS) return state;
      const field: CustomFormField = { id: action.id, kind: action.kind, label: KIND_LABELS[action.kind], help: null, required: false,
        ...(isChoice(action.kind) ? { options: [{ id: action.optionId, label: 'Opção 1' }] } : {}) };
      return { ...state, fields: [...state.fields, field] };
    }
    case 'remove': return { ...state, fields: state.fields.filter((f) => 'system' in f || f.id !== action.id) };
    case 'move': {                                                        // D25: fixos nunca se movem nem são ultrapassados
      const i = state.fields.findIndex((f) => f.id === action.id), j = i + action.delta;
      if (i < 3 || j < 3) return state;
      return { ...state, fields: swap(state.fields, i, j) };
    }
    case 'addOption': return { ...state, fields: mapCustom(state.fields, action.fieldId, (f) => (f.options && f.options.length < MAX_OPTIONS
      ? { ...f, options: [...f.options, { id: action.id, label: 'Opção ' + (f.options.length + 1) }] } : f)) };
    case 'optionLabel': return { ...state, fields: mapCustom(state.fields, action.fieldId, (f) => ({ ...f, options: f.options?.map((o) => (o.id === action.id ? { ...o, label: action.value } : o)) })) };
    case 'removeOption': return { ...state, fields: mapCustom(state.fields, action.fieldId, (f) => (f.options && f.options.length > 1 ? { ...f, options: f.options.filter((o) => o.id !== action.id) } : f)) };
    case 'moveOption': return { ...state, fields: mapCustom(state.fields, action.fieldId, (f) => {
      const i = f.options?.findIndex((o) => o.id === action.id) ?? -1;
      return i < 0 ? f : { ...f, options: swap(f.options!, i, i + action.delta) };
    }) };
  }
}

const orNull = (v: string) => v.trim() || null;
/** Corpo para POST/PATCH. Depois do primeiro salvamento o slug não é enviado (D5). */
export function toInput(d: Draft, displayedSlug: string, saved: boolean): CrmFormInput {
  return { name: d.name.trim(), publicTitle: orNull(d.publicTitle), description: orNull(d.description), thankYouMessage: orNull(d.thankYouMessage),
    privacyPolicyUrl: orNull(d.privacyPolicyUrl), fields: d.fields, ...(saved ? {} : { slug: displayedSlug }) };
}
/** Bloqueios locais óbvios antes do envio; o servidor continua sendo a autoridade. */
export function draftProblems(d: Draft): string[] {
  const problems: string[] = [];
  if (!d.name.trim()) problems.push('Informe o nome do formulário.');
  d.fields.forEach((f, i) => {
    if (!f.label.trim()) problems.push(`Informe o título do campo ${i + 1}.`);
    if (!('system' in f) && f.options?.some((o) => !o.label.trim())) problems.push(`Preencha as opções de "${f.label || 'campo ' + (i + 1)}".`);
  });
  return problems;
}
```

- [ ] **Step 2: typecheck**

Run: `npm run frontend:typecheck`. Expected: sem erros.

**Pronto quando:** o reducer compila. Ele é exercitado no roteiro R1.

### Tarefa 6.3: `PublicFormView`, o renderizador compartilhado (D3)

**Files:**
- Create: `frontend/src/features/crm/forms/PublicFormView.tsx`
- Create: `frontend/src/features/crm/forms/forms.css` (importado por `PublicFormView`)

É um componente **controlado e sem estado próprio**: o dono dos valores é quem o usa (a pré-visualização do construtor ou a página pública). O mesmo componente garante que o preview e o formulário publicado não divergem.

- [ ] **Step 1: implementar**

```tsx
import { useEffect, type FormEvent } from 'react';
import type { FormFieldDef } from '../../../api/client';
import './forms.css';

export type FormValues = Record<string, string | string[]>;
type Props = {
  mode: 'preview' | 'live';
  title: string; description: string | null; fields: FormFieldDef[];
  consentText: string; privacyPolicyUrl: string | null; company: { tradeName: string; logoUrl: string | null };
  values: FormValues; onChange: (id: string, value: string | string[]) => void;
  consent: boolean; onConsentChange: (value: boolean) => void;
  errors?: Record<string, string>;         // por fieldId e 'consent'
  errorFocusToken?: number;                // incrementado pelo dono quando chegam erros do servidor
  honeypot?: { value: string; onChange: (v: string) => void };
  submitting?: boolean; onSubmit?: () => void; status?: string | null;
};
const AUTOCOMPLETE: Record<string, string> = { name: 'name', phone: 'tel', email: 'email' };

export function PublicFormView(p: Props) {
  const errors = p.errors ?? {};
  // Sincroniza o foco do DOM com os erros recebidos (Spec §4.4); depende só do token, não de cada render.
  useEffect(() => {
    if (!p.errorFocusToken) return;
    const first = [...p.fields.map((f) => f.id), 'consent'].find((id) => errors[id]);
    if (first) document.getElementById('pf-' + first)?.focus();
  }, [p.errorFocusToken]); // dependência intencional só no token: foco a cada novo lote de erros, não a cada digitação
  const submit = (e: FormEvent) => { e.preventDefault(); if (p.mode === 'live') p.onSubmit?.(); };
  const describedBy = (id: string, help: string | null) => [help ? `pf-${id}-help` : '', errors[id] ? `pf-${id}-error` : ''].filter(Boolean).join(' ') || undefined;
  return <form className="public-form" onSubmit={submit} aria-labelledby="pf-title">
    <header className="public-form__header">
      {p.company.logoUrl ? <img src={p.company.logoUrl} alt={p.company.tradeName} className="public-form__logo" width={64} height={64} /> : <strong className="public-form__company">{p.company.tradeName}</strong>}
      <h1 id="pf-title">{p.title}</h1>
      {p.description && <p className="public-form__description">{p.description}</p>}
    </header>
    {p.fields.map((f) => {
      const kind = 'system' in f ? f.id : f.kind, required = 'system' in f ? true : f.required;
      const common = { id: 'pf-' + f.id, required, 'aria-invalid': !!errors[f.id] || undefined, 'aria-describedby': describedBy(f.id, f.help) };
      const text = typeof p.values[f.id] === 'string' ? (p.values[f.id] as string) : '';
      const extras = <>{f.help && <small id={`pf-${f.id}-help`}>{f.help}</small>}{errors[f.id] && <span id={`pf-${f.id}-error`} className="public-form__error">{errors[f.id]}</span>}</>;
      if (kind === 'MULTI_SELECT' && !('system' in f)) {
        const chosen = Array.isArray(p.values[f.id]) ? (p.values[f.id] as string[]) : [];
        return <fieldset key={f.id} className="public-form__field" aria-describedby={describedBy(f.id, f.help)} aria-invalid={!!errors[f.id] || undefined}>
          <legend>{f.label}{required && <span aria-hidden="true"> *</span>}</legend>
          {f.options?.map((o, i) => <label key={o.id} className="public-form__check"><input id={i === 0 ? 'pf-' + f.id : undefined} type="checkbox" checked={chosen.includes(o.id)}
            onChange={(e) => p.onChange(f.id, e.target.checked ? [...chosen, o.id] : chosen.filter((x) => x !== o.id))} /> {o.label}</label>)}
          {extras}
        </fieldset>;
      }
      const control = kind === 'LONG_TEXT' ? <textarea {...common} rows={4} maxLength={3000} value={text} onChange={(e) => p.onChange(f.id, e.target.value)} />
        : kind === 'SELECT' && !('system' in f) ? <select {...common} value={text} onChange={(e) => p.onChange(f.id, e.target.value)}><option value="">Selecione</option>{f.options?.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
        : <input {...common} value={text} onChange={(e) => p.onChange(f.id, e.target.value)}
            type={kind === 'email' || kind === 'EMAIL' ? 'email' : kind === 'phone' || kind === 'PHONE' ? 'tel' : kind === 'DATE' ? 'date' : 'text'}
            inputMode={kind === 'NUMBER' ? 'decimal' : undefined} autoComplete={AUTOCOMPLETE[kind]}
            maxLength={kind === 'name' ? 200 : kind === 'SHORT_TEXT' ? 300 : kind === 'phone' || kind === 'PHONE' ? 64 : undefined} />;
      return <div key={f.id} className="public-form__field"><label htmlFor={'pf-' + f.id}>{f.label}{required && <span aria-hidden="true"> *</span>}</label>{control}{extras}</div>;
    })}
    {p.honeypot && <div className="public-form__trap" aria-hidden="true">
      <label>Website<input name="website" tabIndex={-1} autoComplete="off" value={p.honeypot.value} onChange={(e) => p.honeypot!.onChange(e.target.value)} /></label>
    </div>}
    <div className="public-form__field">
      <label className="public-form__check" htmlFor="pf-consent">
        <input id="pf-consent" type="checkbox" required checked={p.consent} onChange={(e) => p.onConsentChange(e.target.checked)}
          aria-invalid={!!errors.consent || undefined} aria-describedby={errors.consent ? 'pf-consent-error' : undefined} />
        {' '}{p.consentText}
      </label>
      {p.privacyPolicyUrl && <a href={p.privacyPolicyUrl} target="_blank" rel="noopener noreferrer">Política de privacidade</a>}
      {errors.consent && <span id="pf-consent-error" className="public-form__error">{errors.consent}</span>}
    </div>
    <p className="public-form__status" aria-live="polite">{p.status ?? ''}</p>
    <button type="submit" className="button button--primary" disabled={p.mode === 'preview' || p.submitting}>
      {p.mode === 'preview' ? 'Enviar (pré-visualização)' : p.submitting ? 'Enviando...' : 'Enviar'}
    </button>
    <footer className="public-form__footer">Criado com GestãoNF</footer>
  </form>;
}
```

`forms.css`:
- coluna única com largura máxima de ~560px e espaçamento entre campos pelos tokens existentes;
- foco visível com `:focus-visible`;
- `.public-form__trap { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }`;
- erros na cor de erro do projeto;
- **nenhuma** animação.

- [ ] **Step 2: typecheck**

Run: `npm run frontend:typecheck`. Expected: sem erros.

**Pronto quando:** o componente compila e não guarda estado próprio.

**Custo de renderização:** cada tecla re-renderiza só o formulário (até 33 campos). Não há layout caro nem animação. A medição fica na Tarefa 10.1 (R4).

### Tarefa 6.4: `FormFieldEditor`

**Files:**
- Create: `frontend/src/features/crm/forms/FormFieldEditor.tsx`

- [ ] **Step 1: implementar**

Assinatura:

```tsx
type Props = { field: FormFieldDef; index: number; total: number; dispatch: (a: DraftAction) => void; readOnly: boolean };
export function FormFieldEditor({ field, index, total, dispatch, readOnly }: Props)
```

Comportamento obrigatório:
- Um `<fieldset>` por campo, com `<legend>` "Campo N · <tipo>" (campos fixos: "Campo fixo").
- Título (`input`, `maxLength=200`, obrigatório), com `label` associado. As ações são `fieldText`.
- Campos fixos (`'system' in field`): só título. Sem tipo, sem obrigatório (sempre sim, exibido como texto "Obrigatório") e sem mover ou remover (D6, D25).
- Campos adicionais:
  - `<select>` de tipo com `KIND_LABELS`, que dispara `kind` com `optionId: crypto.randomUUID()`;
  - checkbox "Obrigatório", que dispara `required`;
  - botões `<button type="button">` "Subir" e "Descer" com `aria-label="Subir campo <título>"`. Ficam desabilitados em `index === 3` (Subir) e em `index === total - 1` (Descer);
  - "Remover", que dispara `remove`.
- Tipos de escolha (`isChoice`): uma lista de opções, cada uma com `input` (`maxLength=120`), "Subir", "Descer" e "Remover" (desabilitado com 1 opção). Mais "Adicionar opção", desabilitado em 50 (`MAX_OPTIONS`), que dispara `addOption` com `crypto.randomUUID()`.
- `readOnly` (usuário sem permissão de salvar): todos os controles `disabled`.
- Nunca use `key={index}`: use `field.id` e `option.id`.

- [ ] **Step 2: typecheck**

Run: `npm run frontend:typecheck`. Expected: sem erros.

**Pronto quando:** o componente compila.

### Tarefa 6.5: `FormBuilder` (tela dividida, slug, salvar e confirmação)

**Files:**
- Create: `frontend/src/features/crm/forms/FormBuilder.tsx`
- Modify: `frontend/src/api/client.ts`. `ApiError` ganha `details?: Record<string, unknown>` e `readError` preserva o corpo; a sugestão de `SLUG_TAKEN` vem em `details.suggestion`.

**Árvore e donos de estado:**
- `FormBuilder` é dono do `draft` (`useReducer(draftReducer, form, initialDraft)`), da aba no celular (`'edit' | 'preview'`), dos valores do preview (`useState<FormValues>({})`) e do consentimento do preview.
- O slug exibido é **derivado**, não armazenado.
- `FormsPage` monta o builder com `key={form?.id ?? 'new'}`, para que um registro diferente reinicie o estado.

- [ ] **Step 1: implementar o núcleo**

```tsx
export function FormBuilder({ companyId, form, canSave, onSaved, onClose }: {
  companyId: string; form?: CrmForm; canSave: boolean; onSaved: (saved: CrmForm, created: boolean) => void; onClose: () => void;
}) {
  const [draft, dispatch] = useReducer(draftReducer, form, initialDraft);
  const context = useQuery({ queryKey: ['crm-form-preview', companyId], queryFn: () => api.crmFormPreviewContext(companyId) });
  // A regra do slug fica no servidor (form.schemas.ts): debounce de 300 ms e cancelamento pelo signal do TanStack.
  const source = useDebouncedValue(form ? '' : (draft.slugTouched ? draft.slug : draft.name).trim(), 300);
  const suggestion = useQuery({ queryKey: ['crm-form-slug', companyId, source], enabled: !form && !!source,
    queryFn: ({ signal }) => api.crmFormSlugSuggestion(companyId, source, signal), staleTime: 5_000 });
  const displayedSlug = form ? form.slug : draft.slugTouched ? draft.slug : (suggestion.data?.suggestion ?? suggestion.data?.slug ?? '');
  const saveKey = useRef<string | null>(null);                 // uma chave por tentativa de publicação (clique duplo e retry)
  const [confirming, setConfirming] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const baseline = useMemo(() => JSON.stringify(initialDraft(form)), [form]);
  const dirty = JSON.stringify(draft) !== baseline;
  useEffect(() => (dirty ? setLeaveGuard(() => window.confirm('Descartar as alterações deste formulário?')) : undefined), [dirty]);
  useEffect(() => {                                            // sincroniza o <dialog> nativo com o estado
    const d = dialogRef.current; if (!d) return;
    if (confirming && !d.open) d.showModal(); else if (!confirming && d.open) d.close();
  }, [confirming]);
  const save = useMutation({
    mutationFn: () => form
      ? api.updateCrmForm(companyId, form.id, { ...toInput(draft, displayedSlug, true), expectedVersion: form.version })
      : api.createCrmForm(companyId, toInput(draft, displayedSlug, false), saveKey.current ??= crypto.randomUUID()),
    onSuccess: (saved) => { saveKey.current = null; setConfirming(false); onSaved(saved, !form); },
  });
  // ... layout descrito no Step 2
}
```

`useDebouncedValue(value, ms)` é um hook local no mesmo arquivo: `useState` + `useEffect` com `setTimeout` e `clearTimeout` no cleanup. O temporizador é legítimo: é debounce de rede, não espera de render.

- [ ] **Step 2: implementar o layout e os fluxos**

- **Layout:** `<div className="form-builder">`, com `<section aria-label="Construtor">` à **esquerda** e `<section aria-label="Pré-visualização">` à **direita** (D3). Em telas estreitas (media query no `forms.css`, por exemplo `max-width: 900px`), mostre a barra "Editar/Visualizar" com dois `<button type="button" aria-pressed>` e o atributo `hidden` no painel inativo.
- **Pré-visualização:** `PublicFormView` com `mode="preview"`, alimentado só pelo rascunho:
  - `title = draft.publicTitle.trim() || context.data?.company.tradeName` (D21);
  - `description`, `fields` e `privacyPolicyUrl` do `draft`;
  - `consentText` e `company` de `context.data`.
  - Abaixo, a caixa "Mensagem após o envio" com `draft.thankYouMessage || context.data?.defaultThankYouMessage`.
  - Título, descrição e agradecimento são editados só no painel, sem edição inline.
- **Construtor:**
  - Configurações: Nome (obrigatório) e URL. A URL mostra `${window.location.origin}/f/` e um `input` com `displayedSlug`, que dispara a ação `slug`. O input é só leitura quando `form` existe, com a nota "O link não pode ser alterado".
  - Seguem Título público, Descrição, Mensagem de agradecimento (placeholder com o texto padrão) e Link da política de privacidade (`type="url"`).
  - Depois vêm os `FormFieldEditor` de cada campo e o botão "Adicionar campo +", que abre a escolha do tipo (tipo → ação `add` com dois `crypto.randomUUID()`). Ele fica desabilitado com 30 campos extras e mostra "Limite de 30 campos".
  - Por fim, o consentimento só leitura.
- **Avisos de slug** (apenas para formulário novo):
  - slug digitado indisponível (`draft.slugTouched && suggestion.data?.available === false`): "Este link já está em uso. Sugestão: /f/<s>", com o botão "Usar sugestão" (dispara `slug`);
  - slug fora do padrão (`/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/` falha): "Use de 3 a 60 caracteres: letras minúsculas, números e hífen.".
- **Salvar:**
  - Desabilitado se `!canSave`, `save.isPending`, `!displayedSlug` ou `draftProblems(draft).length > 0`. Nesse caso, liste os problemas numa região `aria-live="polite"`.
  - Formulário novo: `setConfirming(true)` abre o `<dialog>` "Publicar formulário?", com a URL completa e o texto "Depois de salvo, este link não poderá ser alterado.". Os botões são "Cancelar" e "Publicar"; "Publicar" chama `save.mutate()` e fica desabilitado enquanto pendente. O `onCancel` do dialog volta `confirming` para `false`.
  - Edição: chama `save.mutate()` direto.
- **Erros do salvamento:**
  - `SLUG_TAKEN`: a mensagem mais "Usar sugestão" com `error.details?.suggestion`, que fecha o dialog e preenche o slug;
  - 409 de versão: a mensagem do servidor;
  - 400: as `issues` listadas.
- **Voltar:** chama `onClose`. O `FormsPage` usa `confirmLeave()` antes de trocar a URL.

- [ ] **Step 3: typecheck**

Run: `npm run frontend:typecheck`. Expected: sem erros.

**Pronto quando:** o builder compila, o preview reflete o rascunho a cada alteração e o slug só é editável antes do primeiro salvamento.

### Tarefa 6.6: `FormsPage` (listagem e roteamento interno)

**Files:**
- Modify: `frontend/src/features/crm/forms/FormsPage.tsx` (substitui o provisório)

- [ ] **Step 1: implementar**

- **Estrutura:** a mesma de `features/services/ServicesPage.tsx`: `WorkspaceLayout`, empresa em `sessionStorage('gestaonf.companyId')`, `usePermissions(companyId)` e toast.
- **Rotas internas** por `useSearchParams`:
  - `?novo=1` abre `<FormBuilder key="new" … />`;
  - `?editar=<id>` carrega `api.crmForm` (query `['crm-form', companyId, id]`) e abre `<FormBuilder key={id} form={…} />`;
  - sem parâmetro, mostra a listagem.
  - Ao sair, `if (confirmLeave()) setSearchParams({})`.
- **Listagem:**
  - query `['crm-forms', companyId, search, status, page]`, com `PAGE_SIZE = 10`;
  - busca e filtro segmentado Ativos/Inativos/Todos (`aria-pressed`);
  - botão "Criar formulário" (só com `forms.create`);
  - tabela `customers-table` dentro de `table-scroll`, com as colunas FORMULÁRIO, LINK, SITUAÇÃO, LEADS, ÚLTIMA ENTRADA, ATUALIZADO EM e AÇÕES;
  - versão mobile em cartões (padrão `mobile-customer-list`);
  - paginação igual à de Serviços.
- **Linha:**
  - `onClick` no `<tr>` abre a edição;
  - a primeira célula tem um `<button type="button">` com o nome, para o acesso por teclado;
  - os botões de ação chamam `event.stopPropagation()`.
- **Ações por linha:**

  | Ação | Permissão | Comportamento |
  |---|---|---|
  | "Copiar link" | — | `navigator.clipboard.writeText(origin + '/f/' + slug)`, com toast |
  | "Ver leads" | `crm.access` na empresa do formulário | `<Link>` para `/crm?formulario=<id>&empresa=<id>` |
  | "Desativar"/"Ativar" | `forms.edit` | `updateCrmForm` com `status` e `expectedVersion` |
  | "Excluir" | `forms.delete` | Diálogo de confirmação: "Excluir formulário? O link deixará de funcionar. Os leads e as respostas continuam no CRM." |

  As mutações invalidam `['crm-forms', companyId]` e ficam desabilitadas enquanto pendentes.
- **Depois de salvar:** um formulário novo mostra o toast "Formulário publicado" com o link e vai para `?editar=<id>`. A edição mostra "Alterações salvas".
- **`canSave`:** `form ? access.can('forms.edit') : access.can('forms.create')`.
- **Estados:** vazio ("Crie seu primeiro formulário de captação"), carregando e erro, no padrão existente.

- [ ] **Step 2: verificação**

Run: `npm run frontend:typecheck && npm run frontend:build`. Expected: sem erros; `build` gera `frontend/dist`.

**Pronto quando:** o build passa. A verificação funcional é o roteiro R1 (Etapa 10).

**Fim da Etapa 6:** revisão.

---

## Etapa 7: página pública `/f/:slug`

### Tarefa 7.1: `PublicFormPage`

**Files:**
- Modify: `frontend/src/features/crm/forms/PublicFormPage.tsx` (substitui o provisório)

- [ ] **Step 1: implementar**

```tsx
const UTM_KEYS = ['source', 'medium', 'campaign', 'content', 'term'] as const;
function readUtm(search: string) {
  const params = new URLSearchParams(search), utm: Record<string, string> = {};
  for (const k of UTM_KEYS) { const v = params.get('utm_' + k)?.trim(); if (v) utm[k] = v.slice(0, 200); }
  return utm;
}
const NOTICE: Record<number, string> = { 413: 'Respostas muito longas. Reduza o texto e tente novamente.', 429: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' };

export function PublicFormPage() {
  const { slug = '' } = useParams();
  const view = useQuery({ queryKey: ['public-form', slug], queryFn: ({ signal }) => publicApi.form(slug, signal), retry: false, staleTime: Infinity });
  const [values, setValues] = useState<FormValues>({});                 // preservados por fieldId ao recarregar a definição
  const [consent, setConsent] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [errorFocusToken, setErrorFocusToken] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const keyRef = useRef<string | null>(null);                           // o ajuste de reenvio abaixo define o ciclo de corpo e chave
  const utm = useMemo(() => readUtm(window.location.search), []);
  useEffect(() => { if (view.data) document.title = view.data.title; }, [view.data]);
  const submit = useMutation({
    mutationFn: (def: Extract<PublicFormDefinition, { status: 'ACTIVE' }>) => publicApi.submit(slug, {
      formVersion: def.version, consent: true, utm, ...(honeypot ? { website: honeypot } : {}),
      answers: Object.fromEntries(def.fields.map((f) => [f.id, values[f.id] ?? null])),   // só os campos da definição atual
    }, keyRef.current ??= crypto.randomUUID()),
    onMutate: () => { setErrors({}); setNotice(null); },
    onSuccess: () => { keyRef.current = null; },
    onError: (error) => {
      if (!(error instanceof ApiError)) { setNotice('Não foi possível enviar. Tente novamente.'); return; }
      if (error.code === 'VALIDATION') {
        setErrors(Object.fromEntries(error.issues.map((i) => [i.path.replace(/^answers\./, ''), i.message])));
        setErrorFocusToken((n) => n + 1); return;
      }
      if (error.code === 'FORM_CHANGED') { setNotice(error.message); void view.refetch(); return; }
      if (error.code === 'FORM_INACTIVE' || error.status === 404) { void view.refetch(); return; }
      setNotice(NOTICE[error.status] ?? 'Não foi possível enviar. Tente novamente.');
    },
  });
  // Renderização:
  // - pending: indicador de carregamento;
  // - erro 404: "Formulário não encontrado.";
  // - outro erro: mensagem com o botão "Tentar novamente" (view.refetch).
  // - status INACTIVE: logo/nome, título e "Este formulário não está mais recebendo respostas.".
  // - submit.isSuccess: <section role="status"> com def.thankYouMessage e o rodapé "Criado com GestãoNF".
  // - caso contrário: <main className="public-form-page"><PublicFormView mode="live" …def values={values}
  //     onChange={(id, v) => setValues((c) => ({ ...c, [id]: v }))} consent={consent} onConsentChange={setConsent}
  //     errors={errors} errorFocusToken={errorFocusToken} honeypot={{ value: honeypot, onChange: setHoneypot }}
  //     submitting={submit.isPending} status={submit.isPending ? 'Enviando...' : notice}
  //     onSubmit={() => { if (!submit.isPending) submit.mutate(def); }} /></main>
}
```

Detalhes:
- Clique duplo: o botão fica desabilitado em `isPending` e a mesma chave é reaproveitada.
- `FORM_CHANGED`: a página recarrega a definição, preserva os valores por `fieldId` e mostra o aviso.
- A página não usa `WorkspaceLayout`, `SessionGate` nem `api.*` autenticado.
- Carregue o logo sem bloquear o formulário. Construa o caminho fixo na API a partir do slug e faça a busca com `credentials: 'omit'`, `redirect: 'error'` e `AbortSignal`. A presença de `logoUrl` só habilita a busca pelo caminho fixo. Converta o blob para uma URL do browser e revogue-a ao trocar de logo ou desmontar a página. Quando a imagem estiver ausente ou falhar, mostre o nome da empresa.
- A rota já está registrada fora do `SessionGate` (Tarefa 6.1).

- [ ] **Step 2: verificação**

Run: `npm run frontend:typecheck && npm run frontend:build`. Expected: sem erros.

**Pronto quando:** o build passa. A verificação funcional é o roteiro R2.

**Fim da Etapa 7:** revisão, com foco em acessibilidade, clique duplo e ausência de credenciais.

---

## Etapa 8: aba no modal, filtro e origem em `/crm`

### Tarefa 8.1: rótulo de origem e ator num lugar só

**Files:**
- Modify: `frontend/src/features/crm/crm-utils.ts`
- Modify: `frontend/src/features/crm/CrmPage.tsx:19-21` (remover o `originLabel` local)
- Modify: `frontend/src/features/crm/CrmOpportunityModal.tsx:82` e `:142`

Hoje a regra de origem está duplicada em `CrmPage.tsx` e em `CrmOpportunityModal.tsx`. Como as duas mudam juntas por causa desta funcionalidade, a regra passa a ter um único lugar.

- [ ] **Step 1: implementar**

```ts
import type { CrmActivity, CrmEntry } from '../../api/client';
/** Spec §4.5: "Formulário: <nome>" só como exibição, quando não há campanha, origem nem UTM source. */
export function originLabel(origin: CrmEntry) {
  return origin.utmCampaign || origin.sourceLabel || origin.utmSource || (origin.formName ? 'Formulário: ' + origin.formName : 'Origem não informada');
}
export function actorLabel(item: Pick<CrmActivity, 'actorType' | 'causeReference'>) {
  if (item.actorType === 'USER') return 'Usuário';
  if (item.causeReference?.startsWith('form:')) return 'Formulário';
  return item.actorType;
}
```

- `CrmPage`: `originLabel(opportunity.origin)`.
- `CrmOpportunityModal`: `originLabel(current.origin)` em `campaign` e `actorLabel(item)` na linha do histórico.

- [ ] **Step 2: typecheck**

Run: `npm run frontend:typecheck`. Expected: sem erros.

### Tarefa 8.2: aba "Respostas do formulário" (D13)

**Files:**
- Modify: `frontend/src/features/crm/CrmOpportunityModal.tsx`. Os tabs ficam na linha ~89 (`tab: 'DETAIL' | 'HISTORY'`).

- [ ] **Step 1: implementar**

- O tipo da aba passa a ser `'DETAIL' | 'HISTORY' | 'FORM'`.
- O botão `role="tab"` "Respostas do formulário" fica depois de "Histórico" e só existe se `current?.origin.formId`.
- Painel `tab === 'FORM'`, em `<section aria-label="Respostas do formulário">`:
  - cabeçalho com `origin.formName`, mais " (excluído)" se `origin.formDeleted`, e a data de `origin.receivedAt` (`shortDateTime`);
  - `<dl>` com cada `formResponse.answers[i]`: `<dt>{label}</dt><dd>{texto}</dd>`, onde o texto é:
    - `null` vira "Não respondido";
    - texto ou número aparece como está;
    - `DATE` é formatado `dd/mm/aaaa`;
    - objeto de opção mostra o `label`;
    - lista de opções vira os `label` unidos por ", ";
  - as UTMs recebidas (`utmSource`, `utmMedium`, `utmCampaign`, `utmContent`, `utmTerm`), mostrando só as preenchidas;
  - "Consentimento": `consent.text`, `shortDateTime(consent.acceptedAt)` e o link da política, se houver.
- Se a negociação mudar para uma sem formulário enquanto a aba `FORM` está aberta, volte para `DETAIL`. Faça isso no handler que troca a negociação, ou derive com `const visibleTab = tab === 'FORM' && !current?.origin.formId ? 'DETAIL' : tab`. Prefira a derivação, sem Effect.

- [ ] **Step 2: typecheck**

Run: `npm run frontend:typecheck`. Expected: sem erros.

### Tarefa 8.3: filtro "Formulário" em `/crm` (D14)

**Files:**
- Modify: `frontend/src/features/crm/CrmPage.tsx` (estado `draft`/`applied`, `applyFilters` e formulário de filtros na linha ~136)

- [ ] **Step 1: implementar**

- Opções: `useQuery`.
  - Com uma empresa: `['crm-form-options', companyId]` com `api.crmFormOptions(companyId)`.
  - Com várias (`multiple`): `['crm', 'overview', 'form-options', multiple.scopeKey]` com `api.crmOverviewFormOptions(multiple.param)`.
  - `enabled: canList`.
- Um `<label className="crm-filter-field"><span>Formulário</span>` com `<select>`:
  - a opção "Todos";
  - as opções com o texto `name + (deleted ? ' (excluído)' : '')` e, se `multiple`, ` · <tradeName>` (de `companyById`).
  - Ligue o select a `changeDraft('formId', …)`.
- `applyFilters`: inclua `...(draft.formId ? { formId: draft.formId } : {})`.
- **Deep link:** `const [params] = useSearchParams()`. O valor inicial de `draft` e `applied` passa a ser `() => ({ ...emptyFilters(), ...(params.get('formulario') ? { formId: params.get('formulario')! } : {}) })`. Use o inicializador do `useState`, sem Effect.
- `crmOpportunities` e `crmOverviewOpportunities` já serializam qualquer filtro, então `formId` segue sem mudança no client.

- [ ] **Step 2: verificação**

Run: `npm run frontend:typecheck && npm run frontend:build`. Expected: sem erros.

**Pronto quando:** o build passa. A verificação funcional é o roteiro R3.

**Fim da Etapa 8:** revisão.

---

### Ajustes da segunda revisão de 30/11/2026 (prevalecem sobre os trechos de código acima)

Pedro pediu três mudanças depois de ver o construtor:

1. **Lados invertidos (D3).** Construtor à esquerda e pré-visualização à direita no desktop. No celular, as abas "Editar" e "Visualizar" continuam como estão. A pré-visualização segue fixa (`sticky`) ao rolar.
2. **Sem texto de ajuda nos campos (D6, D7, §5.2).** Remova `help` de ponta a ponta:
   - `form.schemas.ts`: os campos fixos e adicionais deixam de ter `help`. Os schemas são `strictObject`, então um `help` enviado passa a ser recusado (400).
   - Contratos do frontend (`client.ts`), reducer (`fieldText` só com `label`), `FormFieldEditor` (sem o input "Ajuda") e `PublicFormView` (sem `<small>` de ajuda e sem o id em `aria-describedby`).
   - **Banco:** `help` existe só como chave dentro do JSONB `crm_forms.fields`, sem coluna ou tabela própria. Uma migration manual `0055_crm_forms_drop_field_help` remove a chave `help` de todos os itens de `fields`, inclusive em formulários excluídos. O trigger `BEFORE UPDATE` recusa alterar linhas excluídas, então a migration precisa tratá-lo de forma explícita e segura, por exemplo desligando e religando o trigger na mesma migration. Não altere `version`, `updated_at` nem os snapshots de `crm_lead_entries.form_response`, que não guardam ajuda.
   - Ajuste os testes, a ajuda do suporte (`formularios.md`) e os scripts de validação que usam `help`.
3. **URL ao apagar.** Com o slug apagado por completo, o campo fica vazio enquanto estiver em foco, e o salvar continua bloqueado. No `blur` com o campo vazio, o slug volta a acompanhar o nome (`slugTouched = false`). Digitar continua marcando `slugTouched = true`. Nenhuma outra regra do slug muda.
### Ajustes das etapas 6–8 após revisão no navegador

- **Rascunho.** Use a tabela atual de rotas com `createBrowserRouter(createRoutesFromElements(...))` e `RouterProvider`. No construtor use `useBlocker` para navegação POP que sai ou troca a identidade do editor. Confirme uma vez e use `reset()` ou `proceed()`. Preserve o guard de links, Voltar interno e `beforeunload`. Em `WorkspaceLayout`, confira `confirmLeave()` também no redirecionamento de troca de empresa por falta de acesso. Teste Voltar/Avançar, cancelamento, confirmação e troca.
- **Reenvio.** Rede, resposta ilegível ou 5xx deixam o resultado inconclusivo. Mantenha corpo e chave originais, bloqueie a edição e ofereça "Tentar novamente" com a mesma tentativa. 429 ou 413 anterior à consulta de idempotência preserva uma tentativa inconclusiva. Rejeições definitivas liberam correção. Um conflito de idempotência recebe mensagem e não gera chave automaticamente. Teste resposta perdida depois de gravar e verifique uma única entrada após repetir.
- **Consentimento.** Vincule a marcação ao texto e à URL aceitos. Após `FORM_CHANGED`, preserve os valores e aguarde recarga válida antes de liberar envio. Teste a primeira recarga falhando, seguida por uma política diferente com a caixa desmarcada.
- **Filtro multiempresa.** Valide `formulario` + `empresa` em `SessionGate` e no CRM com `crm.access` na empresa. Scope temporário para consultas, contadores, opções, ações e seletor, preservando a visão persistida. Limpar o filtro ou escolher outra empresa ou visão encerra o escopo temporário. Teste A fora de B+C e autorização negada. Mantenha o link só com `formulario`.
- **Performance.** Lighthouse mobile inicial registrou LCP 2,80 s e CLS 0. O título foi o LCP e a cadeia de fontes do aplicativo foi o maior caminho observado. Use fonte de sistema na página pública, prévia e fallback público. Meça três rodadas frias no build. Se a meta continuar pendente, examine o carregamento da tela de autenticação antes de mudar a configuração do Vite.

### Validação do consentimento na revisão integrada

A definição pública ativa devolve `consentVersion`, resultado de `commandHash({ text, privacyPolicyUrl })`. O frontend inclui o valor na tentativa com corpo e chave congelados. Depois de consultar o replay, calcule e compare a versão dos termos lidos na transação. Ausência ou diferença em um novo envio resulta em `FORM_CHANGED`. Grave no snapshot o mesmo texto e URL usados nessa comparação. O hash do comando inclui o token quando informado e omite a chave do objeto quando ausente. Assim a tentativa antiga de uma entrada já gravada continua compatível. O contrato não exige migration.

Teste mudança do nome fantasia entre GET e POST, sem mudança na versão do formulário. O POST antigo deve ser recusado para uma entrada nova. Com a nova definição e a nova marcação, a entrada grava o texto correspondente. Confirme que a repetição exata de uma entrada já aceita mantém 200 após mudança de nome ou exclusão e que mudar o token reutilizando a chave resulta em conflito.

## Etapa 9: documentação e ajuda do suporte

### Tarefa 9.1: adendo ao ADR-008 e atualização do `crm-002`

**Files:**
- Modify: `ArquivosMD/adr-008-crm-leads-captacao-oportunidades.md`, com a nova seção "Adendo (29/11/2026): formulários próprios de captação"
- Modify: `ArquivosMD/crm-002-planejamento-funcional.md`, seções 9 e 10

- [ ] **Step 1: escrever o adendo**

O adendo registra, de forma curta:
1. Exceção **limitada ao formulário** à regra "vínculo a contato existente é explícito ou vem de associação confiável do canal": match inequívoco por `phone_key` ou e-mail (minúsculas, `trim`), só em `crm_contacts` não arquivados, com exatamente um contato distinto e sem sobrescrever dados. A captação manual não muda.
2. Identidade do envio: `command_namespace = 'form:<formId>'` + `Idempotency-Key` gerada pela página. Ator `INTEGRATION`, sem usuário, com `cause_reference = 'form:<formId>'`.
3. Concorrência: advisory locks por telefone e por e-mail e a ordem comando → formulário → match → funil → contato.
4. Controles de abuso: rate limit de 10/15 min por IP e formulário, 30/15 min por IP e 500/h por formulário; honeypot; `bodyLimit` de 64 KB; `trustProxy` obrigatório em produção.
5. Risco aceito: um card pode ser anexado a um contato alheio por quem conhece o telefone ou o e-mail dele. Não há vazamento nem sobrescrita.

- [ ] **Step 2: atualizar o `crm-002`**

- **Seção 9:** funil, responsável e serviço por formulário e a "aparência básica" ficam fora desta entrega (D11, D16). Os passos de criação passam a ser: nome, campos, título e descrição opcionais, publicar com confirmação do link. O recebimento cria o card sem responsável no funil padrão.
- **Seção 10:** o gerador de link fica fora (D19), as UTMs da URL são gravadas e há o filtro "Formulário" em `/crm`.

**Pronto quando:** os dois documentos refletem a Spec aprovada. Não copie a Spec inteira: referencie o caminho dela.

### Tarefa 9.2: README do CRM e ajuda do suporte

**Files:**
- Modify: `backend/src/crm/README.md`, com uma seção curta sobre formulários: tabelas, rotas públicas, regra de match e onde fica cada regra (`form.schemas.ts`, `form-answers.ts`, `form-submission.service.ts`)
- Modify: `backend/src/support/help/crm.md`, com o filtro "Formulário" e a aba "Respostas do formulário"
- Create: `backend/src/support/help/formularios.md`

- [ ] **Step 1: criar a ajuda**

```markdown
---
id: formularios
titulo: Como criar formulários de captação
rota: forms
palavras-chave: [formulário, formulários, captação, link, anúncio, campanha, leads, landing page, inscrição]
---
## O que é
...
```

O corpo segue o estilo de `propostas.md` ("O que é", "Passo a passo", "Dúvidas comuns") e cobre:
- criar (só o nome é obrigatório);
- o link `/f/...`, que não muda depois de salvo;
- os campos fixos e os adicionais;
- ativar e desativar;
- excluir (o link para, os leads ficam);
- onde ver as respostas;
- o filtro em CRM › Leads e oportunidades;
- o reaproveitamento de contato por telefone ou e-mail.

- [ ] **Step 2: verificação**

Run: `npm run backend:test`. Expected: PASS. O catálogo de ajuda valida o frontmatter, e um `rota` inválido falharia aqui ou no boot.

Run: `npm run backend:typecheck`. Expected: sem erros.

**Pronto quando:** a ajuda carrega e a suíte está verde.

> Nota do Obsidian ("GestãoNF - CRM"): **não** é alterada pelo Implementador. A sessão principal propõe a atualização ao Pedro, que precisa autorizar.

---

## Etapa 10: verificação manual, revisão final e go-live (fora do código)

### Tarefa 10.1: roteiro manual de frontend (R1–R4)

Pré-condição: `npm run infra:up`, `npm run backend:dev` e `npm run frontend:dev`, com um usuário titular e um membro sem `forms.*`. Registre o resultado de cada item (OK/falha, com evidência) na entrega. Apague capturas e traces ao final, conforme o procedimento de testes.

**R1. Construtor (`/formularios`)**
1. O membro sem `forms.access` não vê "Formulários" no menu, e `/formularios` redireciona.
   Um membro com `forms.access` e `forms.create`, sem `crm.access`, vê Formulários no grupo CRM e consegue criar. A lista omite "Ver leads". `/crm` redireciona para uma tela permitida.
2. "Criar formulário": digitar o nome preenche a URL (com acentos removidos) depois de ~300 ms. Editar a URL interrompe a geração automática; apagá-la deixa o campo vazio enquanto ele estiver em foco; ao sair do campo vazio, a URL volta a acompanhar o nome.
3. Usar um nome cujo slug já existe sugere `-2`. Digitar um slug em uso mostra "Usar sugestão".
4. Os três campos fixos estão no topo, sem Remover, Subir nem Descer. Adicionar os 8 tipos, reordenar os extras, adicionar, remover e reordenar opções. O 31º campo e a 51ª opção ficam desabilitados.
5. A pré-visualização à **direita** reflete cada alteração, inclusive título público vazio (mostra o nome fantasia), descrição e mensagem de agradecimento.
6. Salvar: o diálogo mostra a URL completa e o aviso. "Publicar" com clique duplo cria **um** formulário (conferir a listagem).
7. Depois de salvo, o slug fica só leitura. Editar um título e salvar incrementa a versão.
8. Sair com alterações pendentes pede confirmação.
9. Celular (DevTools, 390 px): as abas "Editar/Visualizar" funcionam e o painel oculto não recebe foco.
10. Listagem: as colunas, o clique na linha abre a edição, "Copiar link", "Ver leads", Ativar/Desativar e Excluir (com confirmação).

**R2. Página pública (`/f/<slug>`, janela anônima)**
1. Abre sem login e não envia cookies: no DevTools › Network, conferir que não há header `Cookie` na requisição à API.
2. Mostra o logo ou o nome, o título, a descrição, os campos, o consentimento com link e o rodapé "Criado com GestãoNF".
3. Teclado: Tab e Shift+Tab percorrem tudo na ordem e Space marca as checkboxes. O foco é sempre visível, e o honeypot não recebe foco.
4. Enviar com o telefone `98888-1111`: o erro aparece no campo, o foco vai para ele e o leitor de tela anuncia (`aria-invalid`/`aria-describedby`).
5. Envio válido com `?utm_source=instagram&utm_campaign=bf`: a mensagem de agradecimento aparece. Clique duplo rápido em "Enviar" gera **uma** entrada.
6. Com a página aberta, editar o formulário em outra aba e enviar: aparece o aviso de atualização, e os valores digitados se mantêm.
7. Formulário desativado mostra "Este formulário não está mais recebendo respostas." Excluído mostra "Formulário não encontrado."

**R3. CRM (`/crm`)**
1. O lead do R2 aparece em "Novo lead", sem responsável, com a origem "bf" (UTM) ou "Formulário: <nome>" sem UTM.
2. O filtro "Formulário" lista os formulários, inclusive o excluído como "(excluído)". `?formulario=<id>` já abre filtrado.
3. No modal, a aba "Respostas do formulário" mostra as perguntas e respostas, as UTMs e o consentimento. Ela não aparece numa negociação manual. O histórico mostra o autor "Formulário".

**R4. Performance** (build de produção: `npm run frontend:build` e `npx vite preview` em `frontend/`)
1. Lighthouse mobile em `/f/<slug>`: LCP ≤ 2,5 s e sem CLS relevante (≤ 0,1). Registre os números.
2. DevTools › Performance com CPU 4×: digitar num título do construtor com 30 campos, sem long tasks acima de 50 ms. React Profiler: só o builder e o preview re-renderizam.
3. Se a meta falhar, **não otimize às cegas**. Registre e devolva ao Arquiteto; a separação de entry do Vite só entra com medição.

### Tarefa 10.2: revisão final integrada

Run: `npm run typecheck && npm run backend:test && npm run permissions:test && npm run db:check && npm run frontend:build`. Expected: tudo verde.

Depois, o Revisor avalia a funcionalidade inteira contra a Spec (§13, critérios 1 a 13) e os pontos de risco alto listados no início.

### Tarefas G1–G3: pré-requisitos de go-live (bloqueiam links em anúncios reais; fora deste ciclo de código)

- **G1. Frontend de produção:** servir o resultado de `vite build` como arquivos estáticos, com fallback de SPA (`/f/*` e as demais rotas → `index.html`). Hoje o Dockerfile do frontend roda o Vite em modo dev, uma pendência conhecida. Exige decisão de infraestrutura (servidor estático ou proxy) e um pedido próprio.
- **G2. `TRUST_PROXY`** no ambiente de produção, com os IPs ou as faixas CIDR dos proxies confiáveis. Verifique que dois IPs atrás do proxy confiável geram escopos distintos em `public_request_limits` e que o cabeçalho de um cliente direto sem proxy confiável é ignorado.
- **G3. `bodyLimit`** comprovado em produção: um POST de 70 KB para `/public/forms/<slug>/submissions` devolve 413.

---

## Autorrevisão: cobertura da Spec

| Spec | Tarefas |
|---|---|
| §3 D1–D28 | D2/D10: 1.1, 6.1, 6.6 · D3/D21: 6.3, 6.5 · D4/D5: 1.2, 1.3, 3.1, 3.2, 6.5 · D6/D7/D25/D27: 3.1, 6.2, 6.4 · D8/D9: 3.2, 6.6 · D11/D22: 2.2 · D12/D28: 4.3, 4.4 · D13/D14: 5.1, 8.2, 8.3 · D15/D17: 3.1, 4.3, 7.1 · D16: 6.3 · D19: 4.3, 7.1 · D20/D24: 0.2, 4.1, 4.5, 4.6 · D23: 1.3 · D26: 4.2 · D18: sem tarefa (nenhuma notificação) |
| §5 modelo e migration | 1.2, 1.3, 4.7 |
| §6 contratos | 3.2, 3.3, 4.3, 4.5, 5.1, 6.1 |
| §7 fluxo, match e concorrência | 2.2, 4.3, 4.4 |
| §8 permissões | 1.1, 1.3, 3.3 |
| §9 segurança e LGPD | 4.1, 4.3, 4.5, 4.6, 4.7 |
| §10 mensagens | 3.2, 4.2, 4.3, 6.5, 7.1 |
| §11 pré-requisitos | 0.2, 4.6, G1–G3 |
| §12 testes | Etapas 0–5 (automatizados) e 10.1 (manual) |
| §14 documentação | 9.1, 9.2 |
