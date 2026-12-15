# GestãoNF - Envio de XML ao Contador - Plan

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** baixar e enviar ao contador o zip mensal com os XMLs das NFS-e de produção autorizadas, e enviá-lo automaticamente todo dia 1º.

**Arquitetura:** um único montador do zip (`nfse-xml-export.service.ts`) atende o download e os envios. Cada envio grava um registro em `accountant_xml_deliveries` e coloca o e-mail no outbox existente (`email_messages`) com o anexo congelado em `email_attachments`, tudo numa transação. O worker roda de hora em hora e cria o envio automático do mês anterior, protegido por índice único parcial.

**Tecnologias:** NestJS + Fastify, Drizzle (PostgreSQL), Resend (REST), `fflate` (zip, dependência nova), React 19 + TanStack Query, pacote `@gestaonf/permissions`.

**Spec aprovada:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Envio de XML ao Contador - Spec.md`

**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF` (branch main)

---

## Regras do projeto (prevalecem sobre a skill)

- **Não fazer `git commit`.** Todo o trabalho fica no working tree. Este plano não tem passos de commit.
- **Nunca usar `git stash`, `git reset` nem `git restore`** no working tree.
- Textos em PT-BR, sem travessão.
- Mensagem de permissão negada: `PERMISSION_DENIED_MESSAGE` de `@gestaonf/permissions`.

## Comandos

Pré-requisito dos testes de integração: Postgres local no ar (`npm run infra:up`) e `DATABASE_URL` no `.env` da raiz. Os testes criam um banco temporário por arquivo (`backend/tests/helpers/crm-test-env.ts`).

| Objetivo | Comando (na raiz do repositório) |
|---|---|
| Todos os testes da API | `npm run test -w @gestaonf/api` |
| Um arquivo de teste | `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts` |
| Um teste pelo nome | `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts -t "bordas do mês"` |
| Testes do pacote de permissões | `npm run test -w @gestaonf/permissions` |
| Typecheck da API | `npm run typecheck -w @gestaonf/api` |
| Typecheck do banco | `npm run typecheck -w @gestaonf/database` |
| Typecheck do frontend | `npm run typecheck -w @gestaonf/web` |
| Build do frontend | `npm run build -w @gestaonf/web` |
| Gerar a migration | `npm run db:generate -w @gestaonf/database -- --name accountant_xml_delivery` |
| Aplicar migrations no banco local | `npm run db:migrate -w @gestaonf/database` |
| Conferir migrations | `npm run db:check -w @gestaonf/database` |

A migration é **gerada** pelo drizzle-kit a partir de `backend/database/src/schema.ts`. Nunca escreva o SQL à mão, exceto para conferir o resultado. O número esperado é `0071` (a última existente é `0070_nfse_rejection_notices.sql`).

## Mapa de arquivos

**Criar**

| Arquivo | Responsabilidade |
|---|---|
| `backend/database/drizzle/0071_accountant_xml_delivery.sql` + `meta/0071_snapshot.json` | Migration gerada |
| `backend/src/fiscal/nfse-xml-export.service.ts` | Período no fuso da empresa, contagem, resumo, montador do zip (buffer limitado e streaming), nomes e máscara |
| `backend/src/fiscal/accountant-xml-delivery.service.ts` | Envio manual idempotente, histórico, status exibido, automação mensal |
| `backend/src/fiscal/nfse-xml-export.controller.ts` | As quatro rotas |
| `backend/src/jobs/accountant-xml-worker.service.ts` | Tick de hora em hora da automação |
| `backend/tests/accountant-xml-fixtures.ts` | Notas de produção semeadas e pilha de e-mail para testes |
| `backend/tests/accountant-xml-schema.test.ts` | Constraints novas e chave de permissão |
| `backend/tests/company-accounting-email.test.ts` | Campo da empresa |
| `backend/tests/email-attachments.test.ts` | Anexo na base de e-mail |
| `backend/tests/nfse-xml-export.test.ts` | Período, resumo, zip, rotas |
| `backend/tests/accountant-xml-delivery.test.ts` | Envio manual e histórico |
| `backend/tests/accountant-xml-automation.test.ts` | Automação mensal |
| `packages/permissions/src/xml-export-permission.test.ts` | Chave e tela novas |
| `frontend/src/features/fiscal/XmlDeliveryPage.tsx` | Tela `/envioxml` |
| `frontend/src/features/fiscal/XmlDeliveryHistoryDialog.tsx` | Modal de histórico |

**Modificar:** `packages/permissions/src/catalog.ts`, `packages/permissions/src/screens.ts`, `backend/database/src/schema.ts`, `backend/package.json`, `backend/src/companies/companies.schemas.ts`, `backend/src/emails/emails.service.ts`, `backend/src/emails/email-dispatch.service.ts`, `backend/src/emails/resend-provider.service.ts`, `backend/src/emails/ARCHITECTURE.md`, `backend/src/fiscal/nfse.schemas.ts`, `backend/src/fiscal/fiscal.module.ts`, `backend/src/jobs/worker.module.ts`, `frontend/src/api/client.ts`, `frontend/src/features/companies/CompanyPage.tsx`, `frontend/src/components/company-filter.ts`, `frontend/src/features/permissions/screens.ts`, `frontend/src/main.tsx`, `frontend/src/features/fiscal/fiscal.css`.

## Etapas (para o ciclo Implementador + Revisor)

| Etapa | Tarefas | Risco principal |
|---|---|---|
| 1. Dados e permissões | 1 a 3 | Migration e CHECKs de permissão |
| 2. Anexo na base de e-mail | 4 a 6 | Regressão do outbox e idempotência |
| 3. Exportação e download | 7 a 10 | Fuso, filtro de notas, isolamento |
| 4. Envio manual e histórico | 11 a 12 | Idempotência e transação |
| 5. Automação mensal | 13 a 14 | Concorrência, janela, adiamento |
| 6. Cadastro da empresa no frontend | 15 | Contrato do formulário |
| 7. Tela Envio de XML | 16 a 20 | Clique duplo, acessibilidade |
| Final | 21 | Verificação integrada e roteiro manual |

---

## Etapa 1: Dados e permissões

### Tarefa 1: chave `fiscal.xml_export` e tela `fiscal-xml`

**Arquivos**
- Criar: `packages/permissions/src/xml-export-permission.test.ts`
- Modificar: `packages/permissions/src/catalog.ts` (`PERMISSION_KEYS` e `PERMISSIONS`)
- Modificar: `packages/permissions/src/screens.ts` (`SCREENS`)
- Modificar: `frontend/src/features/permissions/screens.ts` (`SCREEN_ICONS`, exige entrada para todo `ScreenId`)

- [ ] **Passo 1: teste que falha**

```ts
// packages/permissions/src/xml-export-permission.test.ts
import { describe, expect, it } from 'vitest';
import { PERMISSIONS, topicKeys } from './catalog.js';
import { SCREENS, canOpenScreen } from './screens.js';

describe('Envio de XML ao contador', () => {
  it('tem chave própria no tópico Fiscal, sem dependências', () => {
    expect(PERMISSIONS['fiscal.xml_export']).toEqual({ label: 'Envio de XML ao contador', requires: [] });
    expect(topicKeys('fiscal')).toContain('fiscal.xml_export');
  });
  it('tem tela no grupo Fiscal em /envioxml', () => {
    expect(SCREENS['fiscal-xml']).toEqual({ path: '/envioxml', label: 'Envio de XML', group: 'fiscal', menu: true, requires: 'fiscal.xml_export' });
  });
  it('só abre com a chave', () => {
    expect(canOpenScreen({ accountOwner: false, permissions: new Set(['fiscal.xml_export']) }, 'fiscal-xml')).toBe(true);
    expect(canOpenScreen({ accountOwner: false, permissions: new Set(['fiscal.series']) }, 'fiscal-xml')).toBe(false);
  });
});
```

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/permissions -- src/xml-export-permission.test.ts`. Esperado: FAIL, chave e tela inexistentes.

- [ ] **Passo 3: implementar**

Em `catalog.ts`, trocar `'fiscal.series', 'fiscal.tax',` por `'fiscal.series', 'fiscal.tax', 'fiscal.xml_export',` em `PERMISSION_KEYS`. Em `PERMISSIONS`, depois de `'fiscal.tax'`:

```ts
  'fiscal.xml_export': { label: 'Envio de XML ao contador', requires: [] },
```

Em `screens.ts`, depois da linha `'fiscal-tax'`:

```ts
  'fiscal-xml': { path: '/envioxml', label: 'Envio de XML', group: 'fiscal', menu: true, requires: 'fiscal.xml_export' },
```

Em `frontend/src/features/permissions/screens.ts`, importar `FileArchive` de `lucide-react` e acrescentar `'fiscal-xml': FileArchive,` em `SCREEN_ICONS`, depois de `'fiscal-tax': Calculator,`.

- [ ] **Passo 4: confirmar**

Rodar `npm run test -w @gestaonf/permissions` (todos verdes) e `npm run typecheck -w @gestaonf/permissions`. Se algum teste existente do pacote contar chaves ou telas, atualizar a contagem nele.

### Tarefa 2: schema e migration 0071

**Arquivos**
- Modificar: `backend/database/src/schema.ts`
- Gerar: `backend/database/drizzle/0071_accountant_xml_delivery.sql` e `meta/`
- Criar: `backend/tests/accountant-xml-schema.test.ts`

- [ ] **Passo 1: teste que falha**

```ts
// backend/tests/accountant-xml-schema.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import * as s from '@gestaonf/database/schema';
import { createIsolatedDatabase, createWorld, type World } from './nfse-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let world: World;
beforeAll(async () => { env = await createIsolatedDatabase('xml_schema'); world = await createWorld(env.db, 'PRODUCTION'); });
afterAll(async () => { await env?.drop(); });

const base = () => ({ id: randomUUID(), companyId: world.company, period: '2026-11-01', recipient: 'contador@example.test', documentCount: 0 });

describe('migration 0071', () => {
  it('aceita a chave fiscal.xml_export nas permissões', async () => {
    const [user] = await env.db.insert(s.users).values({ name: 'Membro', email: `${randomUUID()}@example.test` }).returning();
    const [account] = await env.db.select().from(s.accounts).limit(1);
    await expect(env.db.insert(s.accountMembers).values({ accountId: account.id, userId: user.id, roleLabel: 'COLLABORATOR', permissions: ['fiscal.xml_export'] })).resolves.toBeDefined();
  });
  it('permite um único envio automático por empresa e mês', async () => {
    await env.db.insert(s.accountantXmlDeliveries).values({ ...base(), trigger: 'AUTOMATIC', status: 'EMPTY' });
    await expect(env.db.insert(s.accountantXmlDeliveries).values({ ...base(), trigger: 'AUTOMATIC', status: 'EMPTY' })).rejects.toThrow();
  });
  it('exige autor, chave e hash no envio manual', async () => {
    await expect(env.db.insert(s.accountantXmlDeliveries).values({ ...base(), period: '2026-10-01', trigger: 'MANUAL', status: 'EMPTY' })).rejects.toThrow();
  });
  it('recusa período fora do dia 1 e FAILED sem código', async () => {
    await expect(env.db.insert(s.accountantXmlDeliveries).values({ ...base(), period: '2026-09-02', trigger: 'AUTOMATIC', status: 'EMPTY' })).rejects.toThrow();
    await expect(env.db.insert(s.accountantXmlDeliveries).values({ ...base(), period: '2026-08-01', trigger: 'AUTOMATIC', status: 'FAILED' })).rejects.toThrow();
  });
  it('guarda o e-mail da contabilidade na empresa', async () => {
    const [row] = await env.db.update(s.companies).set({ accountingEmail: 'contador@example.test' }).where(eq(s.companies.id, world.company)).returning();
    expect(row.accountingEmail).toBe('contador@example.test');
  });
});
```

Acrescentar `import { eq } from 'drizzle-orm';` no topo.

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-schema.test.ts`. Esperado: FAIL de tipo ou de coluna (`accountantXmlDeliveries` e `accountingEmail` não existem).

- [ ] **Passo 3: alterar o schema**

Em `companies`, depois de `phone`:

```ts
    accountingEmail: varchar('accounting_email', { length: 254 }),
```

Em `nfseDocuments`, na lista de índices:

```ts
  index('nfse_documents_company_env_authorized_idx').on(t.companyId, t.environment, t.authorizedAt),
```

Depois de `emailMessages` (o `bytea` já existe na linha 29):

```ts
/** Anexos congelados de um e-mail. Ficam fora de email_messages porque o despachante lê aquela linha a cada segundo. */
export const emailAttachments = pgTable('email_attachments', {
  id: uuid('id').defaultRandom().primaryKey(),
  emailMessageId: uuid('email_message_id').notNull().references(() => emailMessages.id, { onDelete: 'restrict' }),
  filename: varchar('filename', { length: 180 }).notNull(),
  contentType: varchar('content_type', { length: 80 }).notNull(),
  content: bytea('content').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: char('sha256', { length: 64 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => [
  unique('email_attachments_message_filename_uq').on(t.emailMessageId, t.filename),
  check('email_attachments_size_chk', sql`${t.sizeBytes} BETWEEN 1 AND 10485760`),
  check('email_attachments_filename_chk', sql`length(btrim(${t.filename})) > 0`),
]);
```

Depois de `nfseEvents`:

```ts
/** Envios de XML ao contador (manuais e automáticos). Status exibido derivado em accountant-xml-delivery.service.ts. */
export const accountantXmlDeliveries = pgTable('accountant_xml_deliveries', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  period: date('period', { mode: 'string' }).notNull(),
  trigger: varchar('trigger', { length: 16 }).notNull(),
  requestedByUserId: uuid('requested_by_user_id').references(() => users.id, { onDelete: 'restrict' }),
  requestKey: uuid('request_key'),
  requestHash: char('request_hash', { length: 64 }),
  recipient: varchar('recipient', { length: 254 }).notNull(),
  documentCount: integer('document_count').notNull(),
  zipSizeBytes: integer('zip_size_bytes'),
  status: varchar('status', { length: 16 }).notNull(),
  failureCode: varchar('failure_code', { length: 40 }),
  emailMessageId: uuid('email_message_id').references(() => emailMessages.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => [
  uniqueIndex('accountant_xml_deliveries_auto_uq').on(t.companyId, t.period).where(sql`${t.trigger} = 'AUTOMATIC'`),
  unique('accountant_xml_deliveries_request_key_uq').on(t.companyId, t.requestKey),
  index('accountant_xml_deliveries_company_created_idx').on(t.companyId, t.createdAt.desc(), t.id.desc()),
  check('accountant_xml_deliveries_period_chk', sql`extract(day from ${t.period}) = 1`),
  check('accountant_xml_deliveries_trigger_chk', sql`${t.trigger} IN ('MANUAL','AUTOMATIC')`),
  check('accountant_xml_deliveries_manual_chk', sql`(${t.trigger} = 'MANUAL') = (${t.requestedByUserId} IS NOT NULL AND ${t.requestKey} IS NOT NULL AND ${t.requestHash} IS NOT NULL)`),
  check('accountant_xml_deliveries_status_chk', sql`${t.status} IN ('QUEUED','EMPTY','FAILED')`),
  check('accountant_xml_deliveries_queued_chk', sql`(${t.status} = 'QUEUED') = (${t.emailMessageId} IS NOT NULL)`),
  check('accountant_xml_deliveries_failed_chk', sql`(${t.status} = 'FAILED') = (${t.failureCode} IS NOT NULL)`),
  check('accountant_xml_deliveries_failure_code_chk', sql`${t.failureCode} IS NULL OR ${t.failureCode} IN ('TOO_LARGE','RECIPIENT_NOT_ALLOWED','RECIPIENT_SUPPRESSED','SENDER_UNAVAILABLE')`),
  check('accountant_xml_deliveries_count_chk', sql`${t.documentCount} >= 0 AND (${t.status} <> 'EMPTY' OR ${t.documentCount} = 0)`),
  check('accountant_xml_deliveries_manual_status_chk', sql`${t.trigger} = 'AUTOMATIC' OR ${t.status} = 'QUEUED'`),
]);
```

Conferir se `date`, `uniqueIndex`, `char` e `check` já estão importados no topo do schema (estão em uso em outras tabelas).

- [ ] **Passo 4: gerar e conferir a migration**

Rodar `npm run db:generate -w @gestaonf/database -- --name accountant_xml_delivery`. Abrir o SQL gerado e conferir:
- `ALTER TABLE "companies" ADD COLUMN "accounting_email" varchar(254);`
- `CREATE TABLE "email_attachments"` e `CREATE TABLE "accountant_xml_deliveries"` com os CHECKs;
- `DROP` e `ADD` de `account_members_permissions_chk` e `user_invitations_permissions_chk` com `'fiscal.xml_export'`;
- `CREATE INDEX "nfse_documents_company_env_authorized_idx"`.

Nenhum `DROP` de coluna ou tabela. Depois rodar `npm run db:check -w @gestaonf/database` e `npm run db:migrate -w @gestaonf/database`.

- [ ] **Passo 5: confirmar**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-schema.test.ts` (PASS) e `npm run typecheck -w @gestaonf/database`.

### Tarefa 3: `accountingEmail` na API da empresa

**Arquivos**
- Modificar: `backend/src/companies/companies.schemas.ts` (objeto `fields`)
- Criar: `backend/tests/company-accounting-email.test.ts`

`updateCompanySchema` já é `.partial()` e o `update` faz `set({ ...input })`: um campo ausente não é gravado. `get` devolve todas as colunas, então `accountingEmail` sai no `GET /companies/current` sem mudança no presenter.

- [ ] **Passo 1: teste que falha**

```ts
// backend/tests/company-accounting-email.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CompaniesService } from '../src/companies/companies.service.js';
import { updateCompanySchema } from '../src/companies/companies.schemas.js';
import type { DatabaseService } from '../src/database/database.module.js';
import { createIsolatedDatabase, createWorld, type World } from './nfse-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let world: World;
let service: CompaniesService;
beforeAll(async () => {
  env = await createIsolatedDatabase('company_accounting');
  world = await createWorld(env.db, 'PRODUCTION');
  service = new CompaniesService({ db: env.db } as unknown as DatabaseService, undefined as never);
});
afterAll(async () => { await env?.drop(); });

describe('E-mail da contabilidade', () => {
  it('salva, preserva quando ausente e limpa com null', async () => {
    await service.update(world.company, world.owner, updateCompanySchema.parse({ accountingEmail: 'contador@escritorio.com.br' }));
    await service.update(world.company, world.owner, updateCompanySchema.parse({ phone: '(21) 99999-0000' }));
    expect((await service.get(world.company, world.owner)).accountingEmail).toBe('contador@escritorio.com.br');
    await service.update(world.company, world.owner, updateCompanySchema.parse({ accountingEmail: null }));
    expect((await service.get(world.company, world.owner)).accountingEmail).toBeNull();
  });
  it('recusa e-mail inválido', () => {
    expect(updateCompanySchema.safeParse({ accountingEmail: 'contador' }).success).toBe(false);
  });
});
```

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/company-accounting-email.test.ts`. Esperado: FAIL, chave desconhecida no `strictObject`.

- [ ] **Passo 3: implementar**

Em `fields`, depois de `email`:

```ts
  // E-mail da contabilidade: recebe os XMLs das notas (envio manual e automático do dia 1º).
  accountingEmail: z.email().max(254).nullable(),
```

- [ ] **Passo 4: confirmar a etapa**

Rodar `npm run test -w @gestaonf/api -- tests/company-accounting-email.test.ts tests/accountant-xml-schema.test.ts`, `npm run typecheck -w @gestaonf/api`, `npm run typecheck -w @gestaonf/web` e `npm run test -w @gestaonf/api`. Tudo verde.

---

## Etapa 2: Anexo na base de e-mail

### Tarefa 4: códigos de erro e anexo em `enqueueInTx`

**Arquivos**
- Criar: `backend/tests/accountant-xml-fixtures.ts` (pilha de e-mail para testes; recebe mais funções na Tarefa 7)
- Criar: `backend/tests/email-attachments.test.ts`
- Modificar: `backend/src/emails/emails.service.ts` (`member`, `enqueueInTx` e novas exportações)

O código de erro em cada recusa permite que a automação (Tarefa 13) classifique a falha sem comparar textos. As mensagens não mudam: o Nest usa `response.message` como `error.message`, então os `toThrow('...')` existentes continuam válidos.

- [ ] **Passo 1: pilha de e-mail para testes**

```ts
// backend/tests/accountant-xml-fixtures.ts
import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import type { DatabaseService } from '../src/database/database.module.js';
import { emailConfig } from '../src/emails/emails.config.js';
import { EmailsService } from '../src/emails/emails.service.js';
import { EmailDispatchService } from '../src/emails/email-dispatch.service.js';
import { EmailPayloadService } from '../src/emails/email-payload.service.js';
import type { EmailPayload, ResendProviderService } from '../src/emails/resend-provider.service.js';
import type { TestDb } from './nfse-fixtures.js';

export const ACCOUNTANT = 'contador@example.test';

/** Modo de teste do Resend com o contador como destinatário permitido; `env` sobrescreve (ex.: produção). */
export function emailStack(db: TestDb, env: Record<string, string | undefined> = {}) {
  const config = emailConfig({ RESEND_ENABLED: 'true', RESEND_API_KEY: 're_test_key', RESEND_TEST_MODE: 'true', RESEND_TEST_RECIPIENT: ACCOUNTANT, ...env });
  const send = vi.fn(async (_payload: EmailPayload, _idempotencyKey: string) => randomUUID());
  const provider = { config, send } as unknown as ResendProviderService;
  const payloads = new EmailPayloadService();
  const database = { db } as unknown as DatabaseService;
  const emails = new EmailsService(database, provider, payloads);
  const dispatcher = new EmailDispatchService(database, provider, emails, payloads);
  return { config, send, provider, emails, dispatcher };
}

export const PRODUCTION_EMAIL_ENV = { RESEND_TEST_MODE: 'false', RESEND_FROM: 'GestãoNF <no-reply@gestaonf.test>', RESEND_TEST_RECIPIENT: undefined };
```

- [ ] **Passo 2: teste que falha**

```ts
// backend/tests/email-attachments.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { emailErrorCode, EMAIL_ATTACHMENT_MAX_BYTES } from '../src/emails/emails.service.js';
import { createIsolatedDatabase, createWorld, type World } from './nfse-fixtures.js';
import { ACCOUNTANT, emailStack, PRODUCTION_EMAIL_ENV } from './accountant-xml-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let world: World;
beforeAll(async () => { env = await createIsolatedDatabase('email_attach'); world = await createWorld(env.db, 'PRODUCTION'); });
afterAll(async () => { await env?.drop(); });

const input = { to: ACCOUNTANT, subject: 'XMLs', message: 'Segue o arquivo.' };
const attachment = (text = 'zip') => ({ filename: 'XMLs.zip', contentType: 'application/zip', content: Buffer.from(text) });

describe('anexo na base de e-mail', () => {
  it('grava o anexo na mesma transação e inclui o anexo no hash', async () => {
    const { emails } = emailStack(env.db);
    const key = `test-attach/${randomUUID()}`;
    const email = await env.db.transaction(tx => emails.enqueueInTx(tx, { companyId: world.company, userId: world.owner }, input, key, 'ACCOUNTANT_XML', undefined, attachment()));
    const [row] = await env.db.select().from(s.emailAttachments).where(eq(s.emailAttachments.emailMessageId, email.id));
    expect(row).toMatchObject({ filename: 'XMLs.zip', contentType: 'application/zip', sizeBytes: 3, sha256: createHash('sha256').update('zip').digest('hex') });
    await expect(env.db.transaction(tx => emails.enqueueInTx(tx, { companyId: world.company, userId: world.owner }, input, key, 'ACCOUNTANT_XML', undefined, attachment('outro')))).rejects.toThrow('Chave de envio já usada');
  });
  it('mantém o hash antigo de mensagens sem anexo', async () => {
    const { emails } = emailStack(env.db);
    const email = await emails.enqueue({ companyId: world.company, userId: world.owner }, input, `plain/${randomUUID()}`, 'MESSAGE');
    const [row] = await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.id, email.id));
    expect(row.requestHash).toBe(createHash('sha256').update(JSON.stringify({ ...input, purpose: 'MESSAGE' })).digest('hex'));
  });
  it('recusa anexo acima do limite', async () => {
    const { emails } = emailStack(env.db);
    const big = { ...attachment(), content: Buffer.alloc(EMAIL_ATTACHMENT_MAX_BYTES + 1) };
    await expect(env.db.transaction(tx => emails.enqueueInTx(tx, { companyId: world.company, userId: world.owner }, input, `big/${randomUUID()}`, 'ACCOUNTANT_XML', undefined, big))).rejects.toThrow();
  });
  it('expõe códigos nas recusas', async () => {
    const test = emailStack(env.db);
    const refused = await test.emails.enqueue({ companyId: world.company, userId: world.owner }, { ...input, to: 'outro@example.test' }, `code/${randomUUID()}`, 'MESSAGE').catch(error => error);
    expect(emailErrorCode(refused)).toBe('EMAIL_RECIPIENT_NOT_ALLOWED');
    const production = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    await env.db.insert(s.emailMessages).values({ companyId: world.company, createdByUserId: world.owner, requestKey: `bounce/${randomUUID()}`, requestHash: '0'.repeat(64), purpose: 'MESSAGE', fromAddress: 'x@gestaonf.test', toAddress: 'rejeitado@example.test', subject: 'x', textBody: 'x', htmlBody: 'x', testMode: false, deliveryStatus: 'BOUNCED' });
    const suppressed = await production.emails.enqueue({ companyId: world.company, userId: world.owner }, { ...input, to: 'rejeitado@example.test' }, `code/${randomUUID()}`, 'MESSAGE').catch(error => error);
    expect(emailErrorCode(suppressed)).toBe('EMAIL_RECIPIENT_SUPPRESSED');
    const stranger = await test.emails.enqueue({ companyId: world.company, userId: world.other }, input, `code/${randomUUID()}`, 'MESSAGE').catch(error => error);
    expect(emailErrorCode(stranger)).toBe('EMAIL_SENDER_NOT_MEMBER');
  });
});
```

`world.other` é dono da outra empresa e não é membro de `world.company` (ver `createWorld`).

- [ ] **Passo 3: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/email-attachments.test.ts`. Esperado: FAIL de import (`emailErrorCode` e `EMAIL_ATTACHMENT_MAX_BYTES` não existem).

- [ ] **Passo 4: implementar em `emails.service.ts`**

Importar `emailAttachments` de `@gestaonf/database/schema`. Acrescentar as exportações:

```ts
/** Limite do anexo congelado. 10 MB brutos ficam abaixo dos 40 MB do Resend depois do base64. */
export const EMAIL_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export type EmailAttachmentInput = { filename: string; contentType: string; content: Buffer };
/** Código estável das recusas desta base (`{ code, message }` no corpo do HttpException). */
export function emailErrorCode(error: unknown): string | undefined {
  if (!(error instanceof HttpException)) return undefined;
  const response = error.getResponse();
  return typeof response === 'object' && response !== null && 'code' in response && typeof response.code === 'string' ? response.code : undefined;
}
```

Trocar as recusas, mantendo as mensagens:

```ts
// member()
if (!membership) throw new ForbiddenException({ code: 'EMAIL_SENDER_NOT_MEMBER', message: 'Sem acesso à empresa' });
// enqueueInTx()
throw new ConflictException({ code: 'EMAIL_KEY_REUSED', message: 'Chave de envio já usada em outra solicitação' });
throw new ServiceUnavailableException({ code: 'EMAIL_DISABLED', message: 'Envio de e-mails ainda não ativado' });
throw new BadRequestException({ code: 'EMAIL_RECIPIENT_NOT_ALLOWED', message: 'Sem domínio próprio, envie ao e-mail da conta Resend ou aos destinatários de simulação' });
throw new ConflictException({ code: 'EMAIL_RECIPIENT_SUPPRESSED', message: 'Envio bloqueado: destinatário rejeitado ou marcado como spam' });
throw new HttpException({ code: 'EMAIL_DAILY_LIMIT', message: 'Limite diário de e-mails desta empresa atingido' }, 429);
```

Nova assinatura (parâmetro opcional no fim, sem mudar os chamadores atuais):

```ts
async enqueueInTx(tx: EmailTransaction, ctx: EmailContext, rawInput: z.output<typeof sendEmailSchema>, rawKey: string, rawPurpose: string, sensitive?: { id: string; version: number; html: string; text: string }, attachment?: EmailAttachmentInput) {
```

Logo depois de calcular `purpose`:

```ts
    if (attachment && (attachment.content.length < 1 || attachment.content.length > EMAIL_ATTACHMENT_MAX_BYTES)) throw new BadRequestException({ code: 'EMAIL_ATTACHMENT_SIZE', message: 'Anexo acima do limite de 10 MB.' });
    const attachmentSha256 = attachment ? createHash('sha256').update(attachment.content).digest('hex') : null;
```

O hash passa a ser (sem anexo, o JSON fica idêntico ao atual):

```ts
    const hash = createHash('sha256').update(JSON.stringify({ ...input, purpose, ...(sensitive ? { invitationId: sensitive.id, invitationVersion: sensitive.version } : {}), ...(attachment ? { attachment: { filename: attachment.filename, sha256: attachmentSha256 } } : {}) })).digest('hex');
```

Depois do `insert(emailMessages)...returning()`:

```ts
    if (attachment) await tx.insert(emailAttachments).values({ emailMessageId: row.id, filename: attachment.filename, contentType: attachment.contentType, content: attachment.content, sizeBytes: attachment.content.length, sha256: attachmentSha256! });
```

- [ ] **Passo 5: confirmar**

Rodar `npm run test -w @gestaonf/api -- tests/email-attachments.test.ts tests/web-origin.test.ts tests/users-service-characterization.test.ts tests/nero-users.test.ts`. Esperado: PASS.

### Tarefa 5: despachante e provedor enviando o anexo

**Arquivos**
- Modificar: `backend/src/emails/resend-provider.service.ts` (`EmailPayload` e timeout)
- Modificar: `backend/src/emails/email-dispatch.service.ts` (`dispatchOne`, depois de `const { row, previouslyUncertain } = claimed;`)
- Teste: `backend/tests/email-attachments.test.ts`

- [ ] **Passo 1: testes que falham** (acrescentar ao `describe` do arquivo)

```ts
  it('despacha o anexo em base64 e repete os mesmos bytes na retentativa', async () => {
    const stack = emailStack(env.db);
    const content = Buffer.from('conteudo-do-zip');
    const email = await env.db.transaction(tx => stack.emails.enqueueInTx(tx, { companyId: world.company, userId: world.owner }, input, `dispatch/${randomUUID()}`, 'ACCOUNTANT_XML', undefined, { filename: 'XMLs.zip', contentType: 'application/zip', content }));
    stack.send.mockRejectedValueOnce(new EmailProviderError('network_error', true, true));
    await stack.dispatcher.dispatchOne();
    await env.db.update(s.emailMessages).set({ availableAt: new Date(0), lastAttemptAt: new Date(0) }).where(eq(s.emailMessages.id, email.id));
    await stack.dispatcher.dispatchOne();
    const payloads = stack.send.mock.calls.map(call => call[0]);
    expect(payloads).toHaveLength(2);
    for (const payload of payloads) expect(payload.attachments).toEqual([{ filename: 'XMLs.zip', content: content.toString('base64') }]);
    expect(stack.send.mock.calls[0][1]).toBe(stack.send.mock.calls[1][1]);
  });
  it('não manda attachments em e-mail sem anexo', async () => {
    const stack = emailStack(env.db);
    await stack.emails.enqueue({ companyId: world.company, userId: world.owner }, input, `plain-dispatch/${randomUUID()}`, 'ACCOUNTANT_XML');
    await env.db.update(s.emailMessages).set({ lastAttemptAt: new Date(0) });
    await stack.dispatcher.dispatchOne();
    expect(stack.send.mock.calls.at(-1)?.[0]).not.toHaveProperty('attachments');
  });
```

Importar `EmailProviderError` de `../src/emails/resend-provider.service.js`. O despachante pega a mensagem pendente mais antiga. No início de cada `it` de despacho, antes de enfileirar, tirar da fila as mensagens dos testes anteriores: `await env.db.update(s.emailMessages).set({ sendStatus: 'CANCELED' }).where(inArray(s.emailMessages.sendStatus, ['QUEUED', 'RETRYING']));` (importar `inArray` de `drizzle-orm`).

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/email-attachments.test.ts -t "despacha"`. Esperado: FAIL, `payload.attachments` indefinido.

- [ ] **Passo 3: implementar no provedor**

```ts
export type EmailPayload = { from: string; to: string; subject: string; text: string; html: string; reply_to?: string; attachments?: { filename: string; content: string }[] };
```

No `fetch`, trocar o timeout fixo:

```ts
        method: 'POST', signal: AbortSignal.timeout(payload.attachments?.length ? 60_000 : 15_000),
```

- [ ] **Passo 4: implementar no despachante**

Importar `emailAttachments` de `@gestaonf/database/schema`. Antes do `try` que monta o conteúdo:

```ts
    // Bytes congelados no enfileiramento: a retentativa reenvia o mesmo anexo com a mesma Idempotency-Key.
    const attachments = await this.database.db.select({ filename: emailAttachments.filename, content: emailAttachments.content })
      .from(emailAttachments).where(eq(emailAttachments.emailMessageId, row.id)).orderBy(asc(emailAttachments.filename));
```

Na chamada `this.provider.send(...)`, acrescentar ao objeto:

```ts
...(attachments.length ? { attachments: attachments.map(item => ({ filename: item.filename, content: item.content.toString('base64') })) } : {}),
```

- [ ] **Passo 5: confirmar**

Rodar `npm run test -w @gestaonf/api -- tests/email-attachments.test.ts` (PASS) e `npm run typecheck -w @gestaonf/api`.

### Tarefa 6: documentar o anexo na base de e-mail

**Arquivo:** `backend/src/emails/ARCHITECTURE.md`

- [ ] **Passo 1:** na seção "Banco de dados", acrescentar a linha da tabela:

```md
| `email_attachments` | Anexos congelados por mensagem (bytea, tamanho, sha256). Separados de `email_messages` porque o despachante lê aquela linha a cada segundo |
```

- [ ] **Passo 2:** trocar o item "Anexos R2" de "Extensões previstas" por:

```md
- Anexos: `enqueueInTx` aceita um anexo opcional (até 10 MB brutos), gravado em `email_attachments` na mesma transação; filename e sha256 entram no hash da chave. O despachante envia em base64 e usa timeout de 60 s quando há anexo. Primeiro uso: XMLs das NFS-e ao contador (`ACCOUNTANT_XML`). As recusas têm `code` estável (`EMAIL_DISABLED`, `EMAIL_RECIPIENT_NOT_ALLOWED`, `EMAIL_RECIPIENT_SUPPRESSED`, `EMAIL_DAILY_LIMIT`, `EMAIL_KEY_REUSED`, `EMAIL_SENDER_NOT_MEMBER`, `EMAIL_ATTACHMENT_SIZE`).
```

- [ ] **Passo 3: confirmar a etapa**

Rodar `npm run test -w @gestaonf/api` e `npm run typecheck -w @gestaonf/api`. Esperado: tudo verde. Se algum teste existente comparar o corpo exato de uma recusa de e-mail (objeto em vez de string), ajustar o teste para o novo corpo `{ code, message }` sem mudar a mensagem.

---

## Etapa 3: Exportação e download

### Tarefa 7: período no fuso da empresa e resumo do mês

**Arquivos**
- Modificar: `backend/tests/accountant-xml-fixtures.ts` (semear notas)
- Criar: `backend/src/fiscal/nfse-xml-export.service.ts`
- Criar: `backend/tests/nfse-xml-export.test.ts`

- [ ] **Passo 1: helper de notas semeadas** (acrescentar ao fixtures)

```ts
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { addSeries, createConfirmedSale, seedEmission, type Sale, type World } from './nfse-fixtures.js';

/** Nota com data de autorização e XML controlados. `environment` HOMOLOGATION cria (uma vez) a série 2 de homologação. */
export async function seedDocument(db: TestDb, world: World, sale: Sale, opts: { number: number; authorizedAt: Date; status?: 'AUTHORIZED' | 'CANCELLED' | 'SUBSTITUTED'; environment?: 'PRODUCTION' | 'HOMOLOGATION'; xml?: string }) {
  const series = opts.environment === 'HOMOLOGATION' ? await homologationSeries(db, world) : world.series;
  const { document } = await seedEmission(db, world, sale, { dpsStatus: 'AUTHORIZED', number: opts.number, documentStatus: opts.status ?? 'AUTHORIZED', series });
  const xml = opts.xml ?? `<NFSe><nNFSe>${opts.number}</nNFSe></NFSe>`;
  const [row] = await db.update(s.nfseDocuments).set({ authorizedAt: opts.authorizedAt, officialXml: xml }).where(eq(s.nfseDocuments.id, document!.id)).returning();
  return row;
}
const homologation = new Map<string, Awaited<ReturnType<typeof addSeries>>>();
async function homologationSeries(db: TestDb, world: World) {
  const existing = homologation.get(world.company);
  if (existing) return existing;
  const series = await addSeries(db, world, 'HOMOLOGATION', 2);
  homologation.set(world.company, series);
  return series;
}
/** Mundo de produção com venda confirmada e e-mail da contabilidade preenchido. */
export async function productionWorld(db: TestDb, accountingEmail: string | null = ACCOUNTANT) {
  const world = await createWorld(db, 'PRODUCTION');
  await db.update(s.companies).set({ accountingEmail }).where(eq(s.companies.id, world.company));
  const sale = await createConfirmedSale(db, world);
  return { world, sale };
}
```

Acrescentar `createWorld` ao import de `./nfse-fixtures.js`. Conferir em `seedEmission` que `opts.series` é aceito (é: `const series = opts.series ?? world.series`).

- [ ] **Passo 2: teste que falha**

```ts
// backend/tests/nfse-xml-export.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import type { DatabaseService } from '../src/database/database.module.js';
import { maskEmail, NfseXmlExportService } from '../src/fiscal/nfse-xml-export.service.js';
import { createIsolatedDatabase } from './nfse-fixtures.js';
import { productionWorld, seedDocument } from './accountant-xml-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let service: NfseXmlExportService;
beforeAll(async () => { env = await createIsolatedDatabase('xml_export'); service = new NfseXmlExportService({ db: env.db } as unknown as DatabaseService); });
afterAll(async () => { await env?.drop(); });
const NOW = new Date('2026-12-08T15:00:00Z');

describe('período e resumo', () => {
  it('respeita as bordas do mês em America/Sao_Paulo', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: new Date('2026-11-01T02:59:59Z') }); // 31/10 23:59:59 local
    await seedDocument(env.db, world, sale, { number: 2, authorizedAt: new Date('2026-11-01T03:00:00Z') }); // 01/11 00:00 local
    await seedDocument(env.db, world, sale, { number: 3, authorizedAt: new Date('2026-12-01T02:59:59Z') }); // 30/11 23:59:59 local
    expect((await service.summary(world.company, { year: 2026, month: 11 }, NOW)).documentCount).toBe(2);
    expect((await service.summary(world.company, { year: 2026, month: 10 }, NOW)).documentCount).toBe(1);
  });
  it('usa o fuso da própria empresa', async () => {
    const { world, sale } = await productionWorld(env.db);
    await env.db.update(s.companies).set({ timezone: 'America/Manaus' }).where(eq(s.companies.id, world.company));
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: new Date('2026-11-01T03:30:00Z') }); // 31/10 23:30 em Manaus
    expect((await service.summary(world.company, { year: 2026, month: 10 }, NOW)).documentCount).toBe(1);
  });
  it('conta só produção autorizada da própria empresa', async () => {
    const { world, sale } = await productionWorld(env.db);
    const at = new Date('2026-11-10T12:00:00Z');
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    await seedDocument(env.db, world, sale, { number: 2, authorizedAt: at, status: 'CANCELLED' });
    await seedDocument(env.db, world, sale, { number: 3, authorizedAt: at, status: 'SUBSTITUTED' });
    await seedDocument(env.db, world, sale, { number: 4, authorizedAt: at, environment: 'HOMOLOGATION' });
    const other = await productionWorld(env.db);
    await seedDocument(env.db, other.world, other.sale, { number: 1, authorizedAt: at });
    expect((await service.summary(world.company, { year: 2026, month: 11 }, NOW)).documentCount).toBe(1);
  });
  it('devolve mês corrente, primeiro ano, nome do arquivo e destinatário mascarado', async () => {
    const { world, sale } = await productionWorld(env.db, 'contador@escritorio.com.br');
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: new Date('2026-11-10T12:00:00Z') });
    expect(await service.summary(world.company, { year: 2026, month: 11 }, NOW)).toEqual({
      period: '2026-11', currentPeriod: '2026-12', firstYear: 2026, documentCount: 1,
      fileName: `XMLs-${world.issuerTaxId}-2026-11.zip`, accountingEmail: { configured: true, masked: 'c***@escritorio.com.br' },
    });
  });
  it('sem notas e sem e-mail: primeiro ano nulo e "não cadastrado"', async () => {
    const { world } = await productionWorld(env.db, null);
    const result = await service.summary(world.company, { year: 2026, month: 11 }, NOW);
    expect(result).toMatchObject({ firstYear: null, documentCount: 0, accountingEmail: { configured: false, masked: null } });
  });
  it('recusa mês futuro e aceita o corrente', async () => {
    const { world } = await productionWorld(env.db);
    await expect(service.summary(world.company, { year: 2027, month: 1 }, NOW)).rejects.toMatchObject({ response: { code: 'XML_PERIOD_FUTURE' } });
    await expect(service.summary(world.company, { year: 2026, month: 12 }, NOW)).resolves.toMatchObject({ period: '2026-12' });
  });
  it('mascara o endereço', () => {
    expect(maskEmail('contador@escritorio.com.br')).toBe('c***@escritorio.com.br');
  });
});
```

- [ ] **Passo 3: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts`. Esperado: FAIL de import.

- [ ] **Passo 4: implementar a primeira parte do serviço**

```ts
// backend/src/fiscal/nfse-xml-export.service.ts
import { Inject, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { companies, nfseDocuments } from '@gestaonf/database/schema';
import { and, count, eq, gte, lt, sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.module.js';

export type XmlPeriod = { year: number; month: number };
export type XmlDb = DatabaseService['db'] | Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];
export type XmlCompany = { id: string; tradeName: string; legalName: string | null; taxId: string | null; timezone: string; accountingEmail: string | null };
export type PeriodBounds = { start: Date; end: Date; currentPeriod: string; future: boolean };

const pad = (value: number) => String(value).padStart(2, '0');
export const periodKey = (p: XmlPeriod) => `${p.year}-${pad(p.month)}`;
export const periodLabel = (p: XmlPeriod) => `${pad(p.month)}/${p.year}`;
/** RN15: primeiro caractere, *** e o domínio inteiro. */
export const maskEmail = (address: string) => `${address.slice(0, 1)}***@${address.slice(address.lastIndexOf('@') + 1)}`;
/** RN6 */
export const zipFileName = (taxId: string | null, p: XmlPeriod) => `XMLs-${taxId || 'empresa'}-${periodKey(p)}.zip`;
export const xmlEntryName = (p: XmlPeriod, number: string, accessKey: string) => `${periodKey(p)}/NFSe-${number.replace(/[^0-9A-Za-z-]/g, '')}-${accessKey}.xml`;

export const periodFutureError = () => new UnprocessableEntityException({ code: 'XML_PERIOD_FUTURE', message: 'Escolha um mês que já começou.' });
export const periodEmptyError = (p: XmlPeriod) => new UnprocessableEntityException({ code: 'XML_PERIOD_EMPTY', message: `Não há notas de produção autorizadas em ${periodLabel(p)}.` });

/** Único lugar que decide quais notas entram no pacote e em que mês (RN1, RN2, RN6). */
@Injectable()
export class NfseXmlExportService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async loadCompany(db: XmlDb, companyId: string): Promise<XmlCompany> {
    const [company] = await db.select({ id: companies.id, tradeName: companies.tradeName, legalName: companies.legalName, taxId: companies.taxId, timezone: companies.timezone, accountingEmail: companies.accountingEmail })
      .from(companies).where(eq(companies.id, companyId)).limit(1);
    if (!company) throw new NotFoundException('Empresa não encontrada');
    return company;
  }

  /** Limites do mês e mês corrente no fuso da empresa, calculados pelo PostgreSQL (RN2, RN4). */
  async resolvePeriod(db: XmlDb, timezone: string, p: XmlPeriod, now = new Date()): Promise<PeriodBounds> {
    const [row] = await db.execute<{ start: Date | string; end: Date | string; current: string }>(sql`select
      (make_date(${p.year}::int, ${p.month}::int, 1)::timestamp at time zone ${timezone}) as "start",
      ((make_date(${p.year}::int, ${p.month}::int, 1) + interval '1 month')::timestamp at time zone ${timezone}) as "end",
      to_char(${now.toISOString()}::timestamptz at time zone ${timezone}, 'YYYY-MM') as "current"`);
    return { start: new Date(row.start), end: new Date(row.end), currentPeriod: row.current, future: periodKey(p) > row.current };
  }

  eligible(companyId: string, bounds: PeriodBounds) {
    return and(eq(nfseDocuments.companyId, companyId), eq(nfseDocuments.environment, 'PRODUCTION'), eq(nfseDocuments.status, 'AUTHORIZED'),
      gte(nfseDocuments.authorizedAt, bounds.start), lt(nfseDocuments.authorizedAt, bounds.end));
  }

  async countDocuments(db: XmlDb, companyId: string, bounds: PeriodBounds) {
    const [row] = await db.select({ value: count() }).from(nfseDocuments).where(this.eligible(companyId, bounds));
    return row.value;
  }

  private async firstYear(db: XmlDb, company: XmlCompany): Promise<number | null> {
    const [row] = await db.execute<{ year: number | null }>(sql`select extract(year from (min(${nfseDocuments.authorizedAt}) at time zone ${company.timezone}))::int as "year"
      from ${nfseDocuments} where ${nfseDocuments.companyId} = ${company.id} and ${nfseDocuments.environment} = 'PRODUCTION' and ${nfseDocuments.status} = 'AUTHORIZED'`);
    return row?.year ?? null;
  }

  async summary(companyId: string, p: XmlPeriod, now = new Date()) {
    const db = this.database.db;
    const company = await this.loadCompany(db, companyId);
    const bounds = await this.resolvePeriod(db, company.timezone, p, now);
    if (bounds.future) throw periodFutureError();
    const [documentCount, firstYear] = await Promise.all([this.countDocuments(db, companyId, bounds), this.firstYear(db, company)]);
    return {
      period: periodKey(p), currentPeriod: bounds.currentPeriod, firstYear, documentCount, fileName: zipFileName(company.taxId, p),
      accountingEmail: company.accountingEmail ? { configured: true, masked: maskEmail(company.accountingEmail) } : { configured: false, masked: null },
    };
  }
}
```

- [ ] **Passo 5: confirmar**

Rodar `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts` (PASS) e `npm run typecheck -w @gestaonf/api`.

### Tarefa 8: montador do zip (buffer limitado)

**Arquivos**
- Modificar: `backend/package.json` (dependência `fflate`)
- Modificar: `backend/src/fiscal/nfse-xml-export.service.ts`
- Teste: `backend/tests/nfse-xml-export.test.ts`

- [ ] **Passo 1: instalar a dependência**

Rodar `npm install fflate -w @gestaonf/api`. Conferir que entrou em `dependencies` de `backend/package.json` e no `package-lock.json`. Justificativa (Spec, seção 5): sem dependências próprias, gera zip em streaming; `archiver` traz muitas dependências e escrever o formato à mão é risco sem ganho.

- [ ] **Passo 2: teste que falha** (novo `describe` no arquivo)

```ts
import { unzipSync, strFromU8 } from 'fflate';
import { XmlPackageTooLargeError } from '../src/fiscal/nfse-xml-export.service.js';

describe('zip do mês', () => {
  it('tem uma pasta AAAA-MM com um XML por nota, na ordem, com o conteúdo oficial', async () => {
    const { world, sale } = await productionWorld(env.db);
    const a = await seedDocument(env.db, world, sale, { number: 11, authorizedAt: new Date('2026-11-20T12:00:00Z'), xml: '<NFSe>onze</NFSe>' });
    const b = await seedDocument(env.db, world, sale, { number: 10, authorizedAt: new Date('2026-11-05T12:00:00Z'), xml: '<NFSe>dez</NFSe>' });
    await seedDocument(env.db, world, sale, { number: 12, authorizedAt: new Date('2026-11-06T12:00:00Z'), status: 'CANCELLED' });
    const company = await service.loadCompany(env.db, world.company);
    const bounds = await service.resolvePeriod(env.db, company.timezone, { year: 2026, month: 11 }, NOW);
    const pkg = await service.buildZipBuffer(env.db, company, { year: 2026, month: 11 }, bounds);
    expect(pkg.documentCount).toBe(2);
    expect(pkg.fileName).toBe(`XMLs-${world.issuerTaxId}-2026-11.zip`);
    const files = unzipSync(new Uint8Array(pkg.content));
    expect(Object.keys(files)).toEqual([`2026-11/NFSe-10-${b.accessKey}.xml`, `2026-11/NFSe-11-${a.accessKey}.xml`]);
    expect(strFromU8(files[`2026-11/NFSe-10-${b.accessKey}.xml`])).toBe('<NFSe>dez</NFSe>');
  });
  it('lê em lotes sem perder notas', async () => {
    const { world, sale } = await productionWorld(env.db);
    for (let n = 1; n <= 205; n += 1) await seedDocument(env.db, world, sale, { number: n, authorizedAt: new Date('2026-11-15T12:00:00Z') });
    const company = await service.loadCompany(env.db, world.company);
    const bounds = await service.resolvePeriod(env.db, company.timezone, { year: 2026, month: 11 }, NOW);
    const pkg = await service.buildZipBuffer(env.db, company, { year: 2026, month: 11 }, bounds);
    expect(Object.keys(unzipSync(new Uint8Array(pkg.content)))).toHaveLength(205);
  });
  it('para ao passar do limite', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: new Date('2026-11-15T12:00:00Z'), xml: `<NFSe>${'x'.repeat(5000)}</NFSe>` });
    const company = await service.loadCompany(env.db, world.company);
    const bounds = await service.resolvePeriod(env.db, company.timezone, { year: 2026, month: 11 }, NOW);
    await expect(service.buildZipBuffer(env.db, company, { year: 2026, month: 11 }, bounds, 50)).rejects.toBeInstanceOf(XmlPackageTooLargeError);
  });
});
```

O teste dos lotes semeia 205 notas com o mesmo `authorized_at`, o que também exercita o desempate da paginação.

- [ ] **Passo 3: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts -t "zip do mês"`. Esperado: FAIL, `buildZipBuffer` inexistente.

- [ ] **Passo 4: implementar**

Imports novos no serviço: `import { Zip, ZipDeflate } from 'fflate';`, `asc` de `drizzle-orm` e `import { EMAIL_ATTACHMENT_MAX_BYTES } from '../emails/emails.service.js';`.

```ts
export class XmlPackageTooLargeError extends Error { constructor() { super('XML_PACKAGE_TOO_LARGE'); } }
const BATCH = 200;
```

Métodos novos na classe:

```ts
  /** Notas elegíveis em lotes, na ordem do RN6: authorized_at, número e id (desempate da paginação). */
  private async *documents(db: XmlDb, companyId: string, bounds: PeriodBounds) {
    let after: { at: Date; number: string; id: string } | null = null;
    for (;;) {
      const page = await db.select({ id: nfseDocuments.id, number: nfseDocuments.number, accessKey: nfseDocuments.accessKey, officialXml: nfseDocuments.officialXml, authorizedAt: nfseDocuments.authorizedAt })
        .from(nfseDocuments)
        .where(and(this.eligible(companyId, bounds), after ? sql`(${nfseDocuments.authorizedAt}, ${nfseDocuments.number}, ${nfseDocuments.id}) > (${after.at.toISOString()}::timestamptz, ${after.number}, ${after.id}::uuid)` : undefined))
        .orderBy(asc(nfseDocuments.authorizedAt), asc(nfseDocuments.number), asc(nfseDocuments.id)).limit(BATCH);
      yield* page;
      if (page.length < BATCH) return;
      const last = page[page.length - 1];
      after = { at: last.authorizedAt, number: last.number, id: last.id };
    }
  }

  /**
   * Único montador do zip. `onChunk` recebe os bytes em ordem; `stop` é consultado a cada nota.
   * ZipDeflate é síncrono: cada push entrega os bytes antes de voltar.
   */
  private async writeZip(db: XmlDb, companyId: string, p: XmlPeriod, bounds: PeriodBounds, onChunk: (chunk: Uint8Array) => void, stop: () => boolean = () => false) {
    let failure: Error | null = null;
    let finished = false;
    const zip = new Zip((error, chunk, final) => { if (error) { failure = error; return; } onChunk(chunk); if (final) finished = true; });
    let total = 0;
    for await (const document of this.documents(db, companyId, bounds)) {
      const entry = new ZipDeflate(xmlEntryName(p, document.number, document.accessKey), { level: 6 });
      entry.mtime = document.authorizedAt;
      zip.add(entry);
      entry.push(Buffer.from(document.officialXml, 'utf8'), true);
      if (failure) throw failure;
      if (stop()) throw new XmlPackageTooLargeError();
      total += 1;
    }
    zip.end();
    if (failure) throw failure;
    if (stop()) throw new XmlPackageTooLargeError();
    if (!finished) throw new Error('Zip não finalizado');
    return total;
  }

  /** Pacote para anexo (RN7): para assim que passar do limite. */
  async buildZipBuffer(db: XmlDb, company: XmlCompany, p: XmlPeriod, bounds: PeriodBounds, limit = EMAIL_ATTACHMENT_MAX_BYTES) {
    const chunks: Uint8Array[] = [];
    let size = 0;
    const documentCount = await this.writeZip(db, company.id, p, bounds, chunk => { chunks.push(chunk); size += chunk.length; }, () => size > limit);
    return { content: Buffer.concat(chunks), fileName: zipFileName(company.taxId, p), documentCount };
  }
```

Se a tipagem do `fflate` instalado não aceitar `entry.mtime`, usar o que ela expõe para a data do arquivo (a interface `ZipInputFile` tem `mtime`). Não remover a data: ela dá o mesmo conteúdo a cada geração.

- [ ] **Passo 5: confirmar**

Rodar `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts` (PASS) e `npm run typecheck -w @gestaonf/api`.

### Tarefa 9: download em streaming

**Arquivos**
- Modificar: `backend/src/fiscal/nfse-xml-export.service.ts`
- Teste: `backend/tests/nfse-xml-export.test.ts`

- [ ] **Passo 1: teste que falha**

```ts
describe('download', () => {
  async function read(stream: NodeJS.ReadableStream) { const parts: Buffer[] = []; for await (const chunk of stream) parts.push(Buffer.from(chunk as Uint8Array)); return Buffer.concat(parts); }
  it('entrega o mesmo zip, sem limite de tamanho', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: new Date('2026-11-15T12:00:00Z'), xml: `<NFSe>${'y'.repeat(5000)}</NFSe>` });
    const download = await service.openDownload(world.company, { year: 2026, month: 11 }, NOW);
    expect(download.fileName).toBe(`XMLs-${world.issuerTaxId}-2026-11.zip`);
    expect(Object.keys(unzipSync(new Uint8Array(await read(download.stream))))).toHaveLength(1);
  });
  it('recusa mês vazio e mês futuro', async () => {
    const { world } = await productionWorld(env.db);
    await expect(service.openDownload(world.company, { year: 2026, month: 11 }, NOW)).rejects.toMatchObject({ response: { code: 'XML_PERIOD_EMPTY' } });
    await expect(service.openDownload(world.company, { year: 2027, month: 1 }, NOW)).rejects.toMatchObject({ response: { code: 'XML_PERIOD_FUTURE' } });
  });
});
```

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts -t "download"`. Esperado: FAIL, `openDownload` inexistente.

- [ ] **Passo 3: implementar**

Importar `import { PassThrough, type Readable } from 'node:stream';`.

```ts
  /** Download (RN5, RN4): valida antes de começar a responder; depois escreve o zip direto no stream. */
  async openDownload(companyId: string, p: XmlPeriod, now = new Date()): Promise<{ fileName: string; stream: Readable }> {
    const db = this.database.db;
    const company = await this.loadCompany(db, companyId);
    const bounds = await this.resolvePeriod(db, company.timezone, p, now);
    if (bounds.future) throw periodFutureError();
    if (!(await this.countDocuments(db, companyId, bounds))) throw periodEmptyError(p);
    const stream = new PassThrough();
    // Sem controle de backpressure: o volume mensal do Simples é de poucos MB. Uma falha no meio interrompe o download.
    void this.writeZip(db, companyId, p, bounds, chunk => { stream.write(chunk); })
      .then(() => stream.end(), (error: unknown) => stream.destroy(error instanceof Error ? error : new Error(String(error))));
    return { fileName: zipFileName(company.taxId, p), stream };
  }
```

- [ ] **Passo 4: confirmar**

Rodar `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts` (PASS).

### Tarefa 10: rotas de resumo e download

**Arquivos**
- Modificar: `backend/src/fiscal/nfse.schemas.ts`
- Criar: `backend/src/fiscal/nfse-xml-export.controller.ts`
- Modificar: `backend/src/fiscal/fiscal.module.ts`
- Teste: `backend/tests/nfse-xml-export.test.ts`

- [ ] **Passo 1: teste que falha**

```ts
import { policyOf } from '../src/permissions/permission.decorators.js';
import { NfseXmlExportController } from '../src/fiscal/nfse-xml-export.controller.js';
import { xmlPeriodSchema } from '../src/fiscal/nfse.schemas.js';

describe('rotas', () => {
  it.each(['summary', 'download', 'send', 'list'] as const)('%s exige fiscal.xml_export', handler => {
    expect(policyOf(NfseXmlExportController.prototype[handler])).toEqual({ kind: 'all', keys: ['fiscal.xml_export'] });
  });
  it('valida ano e mês', () => {
    expect(xmlPeriodSchema.parse({ year: '2026', month: '11' })).toEqual({ year: 2026, month: 11 });
    expect(xmlPeriodSchema.safeParse({ year: 2026, month: 13 }).success).toBe(false);
    expect(xmlPeriodSchema.safeParse({ year: 1999, month: 1 }).success).toBe(false);
    expect(xmlPeriodSchema.safeParse({ year: 2026, month: 1, extra: 1 }).success).toBe(false);
  });
});
```

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts -t "rotas"`. Esperado: FAIL de import.

- [ ] **Passo 3: esquema**

Em `nfse.schemas.ts`:

```ts
/** Mês do pacote de XMLs (query e body). */
export const xmlPeriodSchema = z.strictObject({ year: z.coerce.number().int().min(2000).max(2100), month: z.coerce.number().int().min(1).max(12) });
```

- [ ] **Passo 4: controller com as quatro rotas**

As rotas de envio chamam `AccountantXmlDeliveryService`, criado na Tarefa 11. Nesta tarefa, criar o controller completo e, em `accountant-xml-delivery.service.ts`, só o esqueleto abaixo, que a Tarefa 11 substitui:

```ts
// backend/src/fiscal/accountant-xml-delivery.service.ts (esqueleto, substituído na Tarefa 11)
import { Injectable, NotImplementedException } from '@nestjs/common';
import type { XmlPeriod } from './nfse-xml-export.service.js';
@Injectable()
export class AccountantXmlDeliveryService {
  async sendManual(_companyId: string, _userId: string, _key: string, _period: XmlPeriod): Promise<unknown> { throw new NotImplementedException(); }
  async list(_companyId: string): Promise<unknown> { throw new NotImplementedException(); }
}
```

```ts
// backend/src/fiscal/nfse-xml-export.controller.ts
import { Body, Controller, Get, Headers, HttpCode, Inject, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { AccessGuard, CompanyGuard, type RequestContext } from '../auth/access.guard.js';
import { RequirePermission } from '../permissions/permission.decorators.js';
import { parseInput } from '../common/validate.js';
import { nfseIdSchema, xmlPeriodSchema } from './nfse.schemas.js';
import { NfseXmlExportService } from './nfse-xml-export.service.js';
import { AccountantXmlDeliveryService } from './accountant-xml-delivery.service.js';

@ApiTags('NFS-e nacional')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Company-Id', required: true })
@UseGuards(AccessGuard, CompanyGuard)
@Controller()
export class NfseXmlExportController {
  constructor(@Inject(NfseXmlExportService) private readonly exports: NfseXmlExportService,
    @Inject(AccountantXmlDeliveryService) private readonly deliveries: AccountantXmlDeliveryService) {}

  @Get('fiscal/nfse/xml-export/summary')
  @RequirePermission('fiscal.xml_export')
  summary(@Req() req: RequestContext, @Query() query: unknown) { return this.exports.summary(req.companyId!, parseInput(xmlPeriodSchema, query)); }

  @Get('fiscal/nfse/xml-export')
  @RequirePermission('fiscal.xml_export')
  async download(@Req() req: RequestContext, @Query() query: unknown, @Res() reply: FastifyReply) {
    const pkg = await this.exports.openDownload(req.companyId!, parseInput(xmlPeriodSchema, query));
    return reply.header('Content-Type', 'application/zip').header('Content-Disposition', `attachment; filename="${pkg.fileName}"`).header('Cache-Control', 'private, no-store').send(pkg.stream);
  }

  @Post('fiscal/nfse/xml-deliveries')
  @RequirePermission('fiscal.xml_export')
  @HttpCode(202)
  send(@Req() req: RequestContext, @Headers('idempotency-key') key: string, @Body() body: unknown) {
    return this.deliveries.sendManual(req.companyId!, req.userId!, parseInput(nfseIdSchema, key), parseInput(xmlPeriodSchema, body));
  }

  @Get('fiscal/nfse/xml-deliveries')
  @RequirePermission('fiscal.xml_export')
  list(@Req() req: RequestContext) { return this.deliveries.list(req.companyId!); }
}
```

- [ ] **Passo 5: módulo**

Em `fiscal.module.ts`: importar `EmailsModule` (`../emails/emails.module.js`), `NfseXmlExportController`, `NfseXmlExportService` e `AccountantXmlDeliveryService`. Acrescentar `EmailsModule` em `imports`, o controller em `controllers`, os dois serviços em `providers` e `AccountantXmlDeliveryService` em `exports` (o worker usa).

- [ ] **Passo 6: confirmar a etapa**

Rodar `npm run test -w @gestaonf/api -- tests/nfse-xml-export.test.ts`, `npm run typecheck -w @gestaonf/api` e `npm run test -w @gestaonf/api`. Tudo verde.

---

## Etapa 4: Envio manual e histórico

### Tarefa 11: envio manual idempotente

**Arquivos**
- Substituir: `backend/src/fiscal/accountant-xml-delivery.service.ts` (esqueleto da Tarefa 10)
- Criar: `backend/tests/accountant-xml-delivery.test.ts`

- [ ] **Passo 1: teste que falha**

```ts
// backend/tests/accountant-xml-delivery.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { unzipSync } from 'fflate';
import * as s from '@gestaonf/database/schema';
import type { DatabaseService } from '../src/database/database.module.js';
import { NfseXmlExportService } from '../src/fiscal/nfse-xml-export.service.js';
import { AccountantXmlDeliveryService } from '../src/fiscal/accountant-xml-delivery.service.js';
import { createIsolatedDatabase, type TestDb } from './nfse-fixtures.js';
import { ACCOUNTANT, emailStack, productionWorld, seedDocument } from './accountant-xml-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
beforeAll(async () => { env = await createIsolatedDatabase('xml_delivery'); });
afterAll(async () => { await env?.drop(); });

function deliveries(db: TestDb, emailEnv: Record<string, string | undefined> = {}, limit?: number) {
  const stack = emailStack(db, emailEnv);
  const exports = new NfseXmlExportService({ db } as unknown as DatabaseService);
  const service = new AccountantXmlDeliveryService({ db } as unknown as DatabaseService, exports, stack.emails, stack.provider);
  if (limit) service.attachmentLimit = limit;
  return { service, stack };
}
const NOV = { year: 2026, month: 11 };
const at = new Date('2026-11-10T12:00:00Z');

describe('envio manual', () => {
  it('grava envio, e-mail e anexo numa transação', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const { service } = deliveries(env.db);
    const result = await service.sendManual(world.company, world.owner, randomUUID(), NOV);
    expect(result).toMatchObject({ period: '2026-11', trigger: 'MANUAL', documentCount: 1, status: 'QUEUED', recipientMasked: 'c***@example.test' });
    const [delivery] = await env.db.select().from(s.accountantXmlDeliveries).where(eq(s.accountantXmlDeliveries.id, result.id));
    const [email] = await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.id, delivery.emailMessageId!));
    expect(email).toMatchObject({ toAddress: ACCOUNTANT, purpose: 'ACCOUNTANT_XML', requestKey: `accountant-xml/${delivery.id}`, subject: 'XMLs das NFS-e de 11/2026 - Empresa Teste' });
    expect(email.textBody).toContain('Quantidade de notas: 1');
    expect(email.textBody).toContain('Este é um e-mail automático, não responda.');
    const [attachment] = await env.db.select().from(s.emailAttachments).where(eq(s.emailAttachments.emailMessageId, email.id));
    expect(attachment.filename).toBe(`XMLs-${world.issuerTaxId}-2026-11.zip`);
    expect(Object.keys(unzipSync(new Uint8Array(attachment.content)))).toHaveLength(1);
  });
  it('repete a mesma chave sem duplicar e recusa a chave com outro mês', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    await seedDocument(env.db, world, sale, { number: 2, authorizedAt: new Date('2026-10-10T12:00:00Z') });
    const { service } = deliveries(env.db);
    const key = randomUUID();
    const [first, second] = await Promise.all([service.sendManual(world.company, world.owner, key, NOV), service.sendManual(world.company, world.owner, key, NOV)]);
    expect(second.id).toBe(first.id);
    expect(await env.db.select().from(s.accountantXmlDeliveries).where(eq(s.accountantXmlDeliveries.companyId, world.company))).toHaveLength(1);
    await expect(service.sendManual(world.company, world.owner, key, { year: 2026, month: 10 })).rejects.toMatchObject({ response: { code: 'XML_DELIVERY_KEY_REUSED' } });
  });
  it('recusa sem e-mail, mês vazio, mês futuro e pacote grande', async () => {
    const semEmail = await productionWorld(env.db, null);
    await seedDocument(env.db, semEmail.world, semEmail.sale, { number: 1, authorizedAt: at });
    const { service } = deliveries(env.db);
    await expect(service.sendManual(semEmail.world.company, semEmail.world.owner, randomUUID(), NOV)).rejects.toMatchObject({ response: { code: 'ACCOUNTING_EMAIL_MISSING' } });
    const vazio = await productionWorld(env.db);
    await expect(service.sendManual(vazio.world.company, vazio.world.owner, randomUUID(), NOV)).rejects.toMatchObject({ response: { code: 'XML_PERIOD_EMPTY' } });
    await expect(service.sendManual(vazio.world.company, vazio.world.owner, randomUUID(), { year: 2100, month: 1 })).rejects.toMatchObject({ response: { code: 'XML_PERIOD_FUTURE' } });
    const grande = await productionWorld(env.db);
    await seedDocument(env.db, grande.world, grande.sale, { number: 1, authorizedAt: at, xml: `<NFSe>${'z'.repeat(5000)}</NFSe>` });
    await expect(deliveries(env.db, {}, 50).service.sendManual(grande.world.company, grande.world.owner, randomUUID(), NOV)).rejects.toMatchObject({ response: { code: 'XML_PACKAGE_TOO_LARGE' } });
  });
  it('desfaz tudo quando a base de e-mail recusa', async () => {
    const { world, sale } = await productionWorld(env.db, 'outro@example.test');
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const { service } = deliveries(env.db);
    await expect(service.sendManual(world.company, world.owner, randomUUID(), NOV)).rejects.toMatchObject({ response: { code: 'EMAIL_RECIPIENT_NOT_ALLOWED' } });
    expect(await env.db.select().from(s.accountantXmlDeliveries).where(eq(s.accountantXmlDeliveries.companyId, world.company))).toHaveLength(0);
    expect(await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.companyId, world.company))).toHaveLength(0);
  });
});
```

`productionWorld` grava `contador@example.test` (`ACCOUNTANT`), por isso a máscara esperada é `c***@example.test`. O nome fantasia de `createWorld` é `Empresa Teste`.

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-delivery.test.ts`. Esperado: FAIL (esqueleto lança `NotImplementedException`).

- [ ] **Passo 3: implementar o serviço** (substitui o esqueleto)

```ts
// backend/src/fiscal/accountant-xml-delivery.service.ts
import { ConflictException, Inject, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { accountantXmlDeliveries, emailMessages } from '@gestaonf/database/schema';
import { and, desc, eq } from 'drizzle-orm';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.module.js';
import { EMAIL_ATTACHMENT_MAX_BYTES, EmailsService } from '../emails/emails.service.js';
import { ResendProviderService } from '../emails/resend-provider.service.js';
import { isUniqueViolation, violatedConstraint } from '../common/validate.js';
import { maskEmail, NfseXmlExportService, periodEmptyError, periodFutureError, periodKey, periodLabel, XmlPackageTooLargeError, type XmlCompany, type XmlDb, type XmlPeriod } from './nfse-xml-export.service.js';

type DeliveryRow = typeof accountantXmlDeliveries.$inferSelect;
export type XmlDeliveryStatus = 'QUEUED' | 'SENT' | 'FAILED' | 'EMPTY';
export type XmlDeliveryView = { id: string; createdAt: Date; period: string; recipientMasked: string; trigger: 'MANUAL' | 'AUTOMATIC'; documentCount: number; status: XmlDeliveryStatus; failureCode: string | null };

const FAILED_SEND = ['FAILED', 'UNKNOWN', 'CANCELED'];
const FAILED_DELIVERY = ['FAILED', 'BOUNCED', 'COMPLAINED', 'SUPPRESSED'];
/** RN14: único lugar que traduz envio + e-mail no status exibido. */
export function deliveryDisplayStatus(status: string, email: { sendStatus: string | null; deliveryStatus: string | null }): XmlDeliveryStatus {
  if (status === 'EMPTY') return 'EMPTY';
  if (status === 'FAILED') return 'FAILED';
  if (email.sendStatus && FAILED_SEND.includes(email.sendStatus)) return 'FAILED';
  if (email.deliveryStatus && FAILED_DELIVERY.includes(email.deliveryStatus)) return 'FAILED';
  return email.sendStatus === 'ACCEPTED' ? 'SENT' : 'QUEUED';
}
const present = (row: DeliveryRow, email: { sendStatus: string | null; deliveryStatus: string | null }): XmlDeliveryView => ({
  id: row.id, createdAt: row.createdAt, period: row.period.slice(0, 7), recipientMasked: maskEmail(row.recipient), trigger: row.trigger as XmlDeliveryView['trigger'],
  documentCount: row.documentCount, status: deliveryDisplayStatus(row.status, email), failureCode: row.failureCode,
});
const formatCnpj = (taxId: string | null) => taxId && taxId.length === 14 ? `${taxId.slice(0, 2)}.${taxId.slice(2, 5)}.${taxId.slice(5, 8)}/${taxId.slice(8, 12)}-${taxId.slice(12)}` : (taxId ?? 'não informado');
/** Seção 10.0 da Spec. */
export function accountantEmail(company: XmlCompany, p: XmlPeriod, documentCount: number, fileName: string) {
  return {
    to: company.accountingEmail!,
    subject: `XMLs das NFS-e de ${periodLabel(p)} - ${company.tradeName}`.slice(0, 200),
    message: ['Olá,', '', `Segue em anexo o arquivo ${fileName} com os XMLs das NFS-e de produção autorizadas no mês.`, '',
      `Empresa: ${company.legalName || company.tradeName}`, `CNPJ: ${formatCnpj(company.taxId)}`, `Mês: ${periodLabel(p)}`, `Quantidade de notas: ${documentCount}`, '',
      'Este é um e-mail automático, não responda.'].join('\n'),
  };
}
const keyReused = () => new ConflictException({ code: 'XML_DELIVERY_KEY_REUSED', message: 'Esta solicitação já foi usada para outro envio.' });
const emailMissing = () => new UnprocessableEntityException({ code: 'ACCOUNTING_EMAIL_MISSING', message: 'Cadastre o e-mail da contabilidade no cadastro da empresa.' });
const tooLarge = () => new UnprocessableEntityException({ code: 'XML_PACKAGE_TOO_LARGE', message: 'O arquivo passou de 10 MB e não pode ir por e-mail. Use Baixar pasta com XMLs.' });

@Injectable()
export class AccountantXmlDeliveryService {
  private readonly logger = new Logger(AccountantXmlDeliveryService.name);
  /** Limite do anexo; os testes reduzem para exercitar o RN7. */
  attachmentLimit = EMAIL_ATTACHMENT_MAX_BYTES;
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService, @Inject(NfseXmlExportService) private readonly exports: NfseXmlExportService,
    @Inject(EmailsService) private readonly emails: EmailsService, @Inject(ResendProviderService) private readonly provider: ResendProviderService) {}

  private async byKey(db: XmlDb, companyId: string, key: string, requestHash: string) {
    const [row] = await db.select({ d: accountantXmlDeliveries, sendStatus: emailMessages.sendStatus, deliveryStatus: emailMessages.deliveryStatus }).from(accountantXmlDeliveries)
      .leftJoin(emailMessages, eq(emailMessages.id, accountantXmlDeliveries.emailMessageId))
      .where(and(eq(accountantXmlDeliveries.companyId, companyId), eq(accountantXmlDeliveries.requestKey, key))).limit(1);
    if (!row) return null;
    if (row.d.requestHash !== requestHash) throw keyReused();
    return present(row.d, row);
  }

  /** RN9 e seção 9.1 da Spec. */
  async sendManual(companyId: string, userId: string, key: string, p: XmlPeriod): Promise<XmlDeliveryView> {
    const requestHash = createHash('sha256').update(JSON.stringify({ year: p.year, month: p.month })).digest('hex');
    const existing = await this.byKey(this.database.db, companyId, key, requestHash);
    if (existing) return existing;
    try {
      return await this.database.db.transaction(async tx => {
        const company = await this.exports.loadCompany(tx, companyId);
        const bounds = await this.exports.resolvePeriod(tx, company.timezone, p);
        if (bounds.future) throw periodFutureError();
        if (!company.accountingEmail) throw emailMissing();
        if (!(await this.exports.countDocuments(tx, companyId, bounds))) throw periodEmptyError(p);
        const pkg = await this.exports.buildZipBuffer(tx, company, p, bounds, this.attachmentLimit).catch((error: unknown) => { throw error instanceof XmlPackageTooLargeError ? tooLarge() : error; });
        const id = randomUUID();
        const email = await this.emails.enqueueInTx(tx, { companyId, userId }, accountantEmail(company, p, pkg.documentCount, pkg.fileName), `accountant-xml/${id}`, 'ACCOUNTANT_XML', undefined,
          { filename: pkg.fileName, contentType: 'application/zip', content: pkg.content });
        const [row] = await tx.insert(accountantXmlDeliveries).values({ id, companyId, period: `${periodKey(p)}-01`, trigger: 'MANUAL', requestedByUserId: userId, requestKey: key, requestHash,
          recipient: company.accountingEmail, documentCount: pkg.documentCount, zipSizeBytes: pkg.content.length, status: 'QUEUED', emailMessageId: email.id }).returning();
        this.logger.log({ event: 'accountant_xml_manual', deliveryId: id, companyId, period: periodKey(p), documentCount: pkg.documentCount });
        return present(row, { sendStatus: email.sendStatus, deliveryStatus: email.deliveryStatus });
      });
    } catch (error) {
      // Clique duplo simultâneo: a outra transação gravou a mesma chave primeiro.
      if (isUniqueViolation(error) && violatedConstraint(error) === 'accountant_xml_deliveries_request_key_uq') {
        const winner = await this.byKey(this.database.db, companyId, key, requestHash);
        if (winner) return winner;
      }
      throw error;
    }
  }
}
```

`ResendProviderService` entra agora no construtor porque a automação (Tarefa 13) precisa de `provider.config.enabled`.

- [ ] **Passo 4: confirmar**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-delivery.test.ts` (PASS) e `npm run typecheck -w @gestaonf/api`.

### Tarefa 12: histórico com status derivado

**Arquivos**
- Modificar: `backend/src/fiscal/accountant-xml-delivery.service.ts`
- Teste: `backend/tests/accountant-xml-delivery.test.ts`

- [ ] **Passo 1: teste que falha**

```ts
import { deliveryDisplayStatus } from '../src/fiscal/accountant-xml-delivery.service.js';

describe('histórico', () => {
  it.each([
    ['EMPTY', null, null, 'EMPTY'], ['FAILED', null, null, 'FAILED'],
    ['QUEUED', 'QUEUED', 'PENDING', 'QUEUED'], ['QUEUED', 'SENDING', 'PENDING', 'QUEUED'], ['QUEUED', 'RETRYING', 'PENDING', 'QUEUED'],
    ['QUEUED', 'ACCEPTED', 'DELIVERED', 'SENT'], ['QUEUED', 'ACCEPTED', 'BOUNCED', 'FAILED'], ['QUEUED', 'UNKNOWN', 'PENDING', 'FAILED'], ['QUEUED', 'CANCELED', 'PENDING', 'FAILED'],
  ] as const)('%s + %s/%s = %s', (status, sendStatus, deliveryStatus, expected) => {
    expect(deliveryDisplayStatus(status, { sendStatus, deliveryStatus })).toBe(expected);
  });
  it('lista os 12 mais recentes da empresa', async () => {
    const { world } = await productionWorld(env.db);
    const other = await productionWorld(env.db);
    for (let month = 1; month <= 11; month += 1) await env.db.insert(s.accountantXmlDeliveries).values({ companyId: world.company, period: `2025-${String(month).padStart(2, '0')}-01`, trigger: 'AUTOMATIC', recipient: ACCOUNTANT, documentCount: 0, status: 'EMPTY', createdAt: new Date(Date.UTC(2025, month, 1)) });
    for (let month = 1; month <= 3; month += 1) await env.db.insert(s.accountantXmlDeliveries).values({ companyId: world.company, period: `2026-${String(month).padStart(2, '0')}-01`, trigger: 'AUTOMATIC', recipient: ACCOUNTANT, documentCount: 0, status: 'FAILED', failureCode: 'TOO_LARGE', createdAt: new Date(Date.UTC(2026, month, 1)) });
    await env.db.insert(s.accountantXmlDeliveries).values({ companyId: other.world.company, period: '2026-05-01', trigger: 'AUTOMATIC', recipient: ACCOUNTANT, documentCount: 0, status: 'EMPTY' });
    const { items } = await deliveries(env.db).service.list(world.company);
    expect(items).toHaveLength(12);
    expect(items[0]).toMatchObject({ period: '2026-03', status: 'FAILED', failureCode: 'TOO_LARGE', trigger: 'AUTOMATIC', recipientMasked: 'c***@example.test' });
    expect(items.every(item => item.period !== '2026-05')).toBe(true);
  });
});
```

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-delivery.test.ts -t "histórico"`. Esperado: FAIL, `list` inexistente.

- [ ] **Passo 3: implementar**

```ts
  /** RN14: 12 envios mais recentes da empresa. */
  async list(companyId: string) {
    const rows = await this.database.db.select({ d: accountantXmlDeliveries, sendStatus: emailMessages.sendStatus, deliveryStatus: emailMessages.deliveryStatus }).from(accountantXmlDeliveries)
      .leftJoin(emailMessages, eq(emailMessages.id, accountantXmlDeliveries.emailMessageId))
      .where(eq(accountantXmlDeliveries.companyId, companyId))
      .orderBy(desc(accountantXmlDeliveries.createdAt), desc(accountantXmlDeliveries.id)).limit(12);
    return { items: rows.map(row => present(row.d, row)) };
  }
```

- [ ] **Passo 4: confirmar a etapa**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-delivery.test.ts`, `npm run typecheck -w @gestaonf/api` e `npm run test -w @gestaonf/api`. Tudo verde.

---

## Etapa 5: Automação mensal

### Tarefa 13: `runMonthlyAutomation`

**Arquivos**
- Modificar: `backend/src/fiscal/accountant-xml-delivery.service.ts`
- Criar: `backend/tests/accountant-xml-automation.test.ts`

- [ ] **Passo 1: teste que falha**

```ts
// backend/tests/accountant-xml-automation.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import type { DatabaseService } from '../src/database/database.module.js';
import { NfseXmlExportService } from '../src/fiscal/nfse-xml-export.service.js';
import { AccountantXmlDeliveryService } from '../src/fiscal/accountant-xml-delivery.service.js';
import { addSeries, createIsolatedDatabase, seedCancellationEvent, seedEmission, type TestDb } from './nfse-fixtures.js';
import { emailStack, PRODUCTION_EMAIL_ENV, productionWorld, seedDocument } from './accountant-xml-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
beforeAll(async () => { env = await createIsolatedDatabase('xml_auto'); });
afterAll(async () => { await env?.drop(); });

function automation(db: TestDb, emailEnv: Record<string, string | undefined> = {}, limit?: number) {
  const stack = emailStack(db, emailEnv);
  const service = new AccountantXmlDeliveryService({ db } as unknown as DatabaseService, new NfseXmlExportService({ db } as unknown as DatabaseService), stack.emails, stack.provider);
  if (limit) service.attachmentLimit = limit;
  return service;
}
const automatic = (db: TestDb, companyId: string) => db.select().from(s.accountantXmlDeliveries).where(and(eq(s.accountantXmlDeliveries.companyId, companyId), eq(s.accountantXmlDeliveries.trigger, 'AUTOMATIC')));
const DAY1_0600 = new Date('2026-12-01T09:00:00Z'); // 01/12 06:00 em São Paulo
const DAY1_0559 = new Date('2026-12-01T08:59:00Z');
const DAY2 = new Date('2026-12-02T12:00:00Z');
const DAY5 = new Date('2026-12-05T12:00:00Z');
const DAY6 = new Date('2026-12-06T12:00:00Z');
const NOV = new Date('2026-11-10T12:00:00Z');

describe('envio automático do dia 1º', () => {
  it('respeita a janela: 05:59 não, 06:00 sim, dia 6 não', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: NOV });
    await automation(env.db).runMonthlyAutomation(DAY1_0559);
    expect(await automatic(env.db, world.company)).toHaveLength(0);
    await automation(env.db).runMonthlyAutomation(DAY6);
    expect(await automatic(env.db, world.company)).toHaveLength(0);
    await automation(env.db).runMonthlyAutomation(DAY1_0600);
    const [row] = await automatic(env.db, world.company);
    expect(row).toMatchObject({ period: '2026-11-01', status: 'QUEUED', documentCount: 1, recipient: 'contador@example.test', requestedByUserId: null });
    const [email] = await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.id, row.emailMessageId!));
    expect(email.createdByUserId).toBe(world.owner);
  });
  it('grava um único envio com execuções concorrentes', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: NOV });
    await Promise.all([automation(env.db).runMonthlyAutomation(DAY1_0600), automation(env.db).runMonthlyAutomation(DAY1_0600), automation(env.db).runMonthlyAutomation(DAY2)]);
    expect(await automatic(env.db, world.company)).toHaveLength(1);
  });
  it('mês sem notas grava EMPTY sem e-mail', async () => {
    const { world } = await productionWorld(env.db);
    await automation(env.db).runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, world.company)).toMatchObject([{ status: 'EMPTY', documentCount: 0, emailMessageId: null }]);
  });
  it('adia com DPS ou cancelamento pendente de produção e sai no dia 5', async () => {
    const dps = await productionWorld(env.db);
    await seedDocument(env.db, dps.world, dps.sale, { number: 1, authorizedAt: NOV });
    const pending = await seedEmission(env.db, dps.world, dps.sale, { dpsStatus: 'UNKNOWN', number: 2 });
    await env.db.update(s.nfseDps).set({ reservedAt: new Date('2026-11-30T12:00:00Z') }).where(eq(s.nfseDps.id, pending.dps.id));
    const event = await productionWorld(env.db);
    const doc = await seedDocument(env.db, event.world, event.sale, { number: 1, authorizedAt: NOV });
    await seedCancellationEvent(env.db, event.world, doc.id, 'PENDING');
    await automation(env.db).runMonthlyAutomation(DAY2);
    expect(await automatic(env.db, dps.world.company)).toHaveLength(0);
    expect(await automatic(env.db, event.world.company)).toHaveLength(0);
    await automation(env.db).runMonthlyAutomation(DAY5);
    expect(await automatic(env.db, dps.world.company)).toMatchObject([{ status: 'QUEUED' }]);
    expect(await automatic(env.db, event.world.company)).toMatchObject([{ status: 'QUEUED', documentCount: 1 }]);
  });
  it('pendência de homologação não adia', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: NOV });
    const series = await addSeries(env.db, world, 'HOMOLOGATION', 3);
    const pending = await seedEmission(env.db, world, sale, { dpsStatus: 'UNKNOWN', number: 9, series });
    await env.db.update(s.nfseDps).set({ reservedAt: new Date('2026-11-30T12:00:00Z') }).where(eq(s.nfseDps.id, pending.dps.id));
    await automation(env.db).runMonthlyAutomation(DAY2);
    expect(await automatic(env.db, world.company)).toMatchObject([{ status: 'QUEUED' }]);
  });
  it('registra as recusas definitivas como FAILED', async () => {
    const big = await productionWorld(env.db);
    await seedDocument(env.db, big.world, big.sale, { number: 1, authorizedAt: NOV, xml: `<NFSe>${'z'.repeat(5000)}</NFSe>` });
    await automation(env.db, {}, 50).runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, big.world.company)).toMatchObject([{ status: 'FAILED', failureCode: 'TOO_LARGE', documentCount: 1 }]);

    const notAllowed = await productionWorld(env.db, 'outro@example.test');
    await seedDocument(env.db, notAllowed.world, notAllowed.sale, { number: 1, authorizedAt: NOV });
    await automation(env.db).runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, notAllowed.world.company)).toMatchObject([{ status: 'FAILED', failureCode: 'RECIPIENT_NOT_ALLOWED' }]);

    const suppressed = await productionWorld(env.db, 'rejeitado@example.test');
    await seedDocument(env.db, suppressed.world, suppressed.sale, { number: 1, authorizedAt: NOV });
    await env.db.insert(s.emailMessages).values({ companyId: suppressed.world.company, createdByUserId: suppressed.world.owner, requestKey: `bounce/${randomUUID()}`, requestHash: '0'.repeat(64), purpose: 'MESSAGE', fromAddress: 'x@gestaonf.test', toAddress: 'rejeitado@example.test', subject: 'x', textBody: 'x', htmlBody: 'x', testMode: false, deliveryStatus: 'BOUNCED' });
    await automation(env.db, PRODUCTION_EMAIL_ENV).runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, suppressed.world.company)).toMatchObject([{ status: 'FAILED', failureCode: 'RECIPIENT_SUPPRESSED' }]);

    const ownerless = await productionWorld(env.db);
    await seedDocument(env.db, ownerless.world, ownerless.sale, { number: 1, authorizedAt: NOV });
    await env.db.update(s.companyUsers).set({ status: 'INACTIVE' }).where(and(eq(s.companyUsers.companyId, ownerless.world.company), eq(s.companyUsers.userId, ownerless.world.owner)));
    await automation(env.db).runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, ownerless.world.company)).toMatchObject([{ status: 'FAILED', failureCode: 'SENDER_UNAVAILABLE' }]);
  });
  it('limite diário não grava nada e tenta de novo depois', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: NOV });
    await env.db.insert(s.emailMessages).values({ companyId: world.company, createdByUserId: world.owner, requestKey: `today/${randomUUID()}`, requestHash: '0'.repeat(64), purpose: 'MESSAGE', fromAddress: 'x@gestaonf.test', toAddress: 'contador@example.test', subject: 'x', textBody: 'x', htmlBody: 'x', testMode: true });
    await automation(env.db, { EMAIL_COMPANY_DAILY_LIMIT: '1' }).runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, world.company)).toHaveLength(0);
    await automation(env.db).runMonthlyAutomation(DAY2);
    expect(await automatic(env.db, world.company)).toMatchObject([{ status: 'QUEUED' }]);
  });
  it('ignora empresa inativa, empresa sem e-mail e e-mail desativado', async () => {
    const inactive = await productionWorld(env.db);
    await env.db.update(s.companies).set({ status: 'INACTIVE' }).where(eq(s.companies.id, inactive.world.company));
    const noEmail = await productionWorld(env.db, null);
    const disabled = await productionWorld(env.db);
    await automation(env.db, { RESEND_ENABLED: 'false' }).runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, disabled.world.company)).toHaveLength(0);
    await automation(env.db).runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, inactive.world.company)).toHaveLength(0);
    expect(await automatic(env.db, noEmail.world.company)).toHaveLength(0);
  });
});
```

O limite diário da base de e-mail conta mensagens criadas no dia real (UTC), por isso o teste do limite insere uma mensagem com `created_at` padrão (agora).

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-automation.test.ts`. Esperado: FAIL, `runMonthlyAutomation` inexistente.

- [ ] **Passo 3: implementar** (acrescentar ao serviço)

Imports novos: `nfseDocumentEvents`, `nfseDps` de `@gestaonf/database/schema`; `lt`, `sql` de `drizzle-orm`; `emailErrorCode` de `../emails/emails.service.js`; `companyAvailable` de `../accounts/account-policy.js`; `statusIn` de `./company-fiscal-lock.js`; `DPS_IN_PROGRESS`, `EVENT_IN_PROGRESS` de `./sale-fiscal-state.js`.

Fora da classe:

```ts
type Candidate = { companyId: string; ownerUserId: string; period: string; localDay: number };
type AutomaticResult = 'QUEUED' | 'EMPTY' | 'FAILED' | 'DEFERRED' | 'RETRY' | 'SKIPPED';
/** Recusas definitivas da base de e-mail no envio automático. Limite diário e e-mail desativado tentam de novo no próximo tick. */
const AUTOMATIC_FAILURES: Record<string, string> = { EMAIL_RECIPIENT_NOT_ALLOWED: 'RECIPIENT_NOT_ALLOWED', EMAIL_RECIPIENT_SUPPRESSED: 'RECIPIENT_SUPPRESSED', EMAIL_SENDER_NOT_MEMBER: 'SENDER_UNAVAILABLE' };
```

Métodos da classe:

```ts
  /** RN10 a RN12 (seção 9.2 da Spec). Uma empresa com erro não interrompe as outras. */
  async runMonthlyAutomation(now = new Date()) {
    const report = { queued: 0, empty: 0, failed: 0, deferred: 0, retry: 0 };
    if (!this.provider.config.enabled) return report;
    const at = now.toISOString();
    const local = sql`(${at}::timestamptz at time zone c.timezone)`;
    const candidates = await this.database.db.execute<Candidate>(sql`select c.id as "companyId", a.owner_user_id as "ownerUserId",
        to_char(date_trunc('month', ${local}) - interval '1 month', 'YYYY-MM-DD') as "period", extract(day from ${local})::int as "localDay"
      from companies c join accounts a on a.id = c.account_id
      where c.accounting_email is not null and ${companyAvailable(sql`c.id`)}
        and extract(day from ${local}) between 1 and 5 and extract(hour from ${local}) >= 6
        and not exists (select 1 from accountant_xml_deliveries d where d.company_id = c.id and d.trigger = 'AUTOMATIC'
          and d.period = (date_trunc('month', ${local}) - interval '1 month')::date)
      order by c.id`);
    for (const candidate of candidates) {
      const result = await this.processAutomatic(candidate, now);
      if (result !== 'SKIPPED') report[result.toLowerCase() as keyof typeof report] += 1;
    }
    return report;
  }

  /** Lock por empresa e mês e reconferência: dois workers ou dois ticks nunca gravam duas vezes (o índice único é a garantia final). */
  private async claimAutomatic(tx: XmlDb, c: Candidate) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`accountant-xml:${c.companyId}:${c.period}`}, 0))`);
    const [existing] = await tx.select({ id: accountantXmlDeliveries.id }).from(accountantXmlDeliveries)
      .where(and(eq(accountantXmlDeliveries.companyId, c.companyId), eq(accountantXmlDeliveries.trigger, 'AUTOMATIC'), eq(accountantXmlDeliveries.period, c.period))).limit(1);
    return !existing;
  }

  /** RN11: DPS de produção em andamento reservada antes do fim do período, ou cancelamento de produção em andamento. */
  private async hasPendingProduction(tx: XmlDb, companyId: string, end: Date) {
    const [dps] = await tx.select({ id: nfseDps.id }).from(nfseDps).where(and(eq(nfseDps.companyId, companyId), eq(nfseDps.environment, 'PRODUCTION'), statusIn(nfseDps.status, DPS_IN_PROGRESS), lt(nfseDps.reservedAt, end))).limit(1);
    if (dps) return true;
    const [event] = await tx.select({ id: nfseDocumentEvents.id }).from(nfseDocumentEvents).where(and(eq(nfseDocumentEvents.companyId, companyId), eq(nfseDocumentEvents.environment, 'PRODUCTION'), statusIn(nfseDocumentEvents.status, EVENT_IN_PROGRESS))).limit(1);
    return !!event;
  }

  private async processAutomatic(c: Candidate, now: Date): Promise<AutomaticResult> {
    const p = { year: Number(c.period.slice(0, 4)), month: Number(c.period.slice(5, 7)) };
    const context = { companyId: c.companyId, period: periodKey(p) };
    try {
      return await this.database.db.transaction(async (tx): Promise<AutomaticResult> => {
        if (!(await this.claimAutomatic(tx, c))) return 'SKIPPED';
        const company = await this.exports.loadCompany(tx, c.companyId);
        if (!company.accountingEmail) return 'SKIPPED';
        const bounds = await this.exports.resolvePeriod(tx, company.timezone, p, now);
        if (await this.hasPendingProduction(tx, c.companyId, bounds.end)) {
          if (c.localDay < 5) { this.logger.log({ event: 'accountant_xml_deferred', ...context }); return 'DEFERRED'; }
          this.logger.warn({ event: 'accountant_xml_deferral_expired', ...context });
        }
        const base = { companyId: c.companyId, period: c.period, trigger: 'AUTOMATIC', recipient: company.accountingEmail };
        const documentCount = await this.exports.countDocuments(tx, c.companyId, bounds);
        if (!documentCount) {
          await tx.insert(accountantXmlDeliveries).values({ ...base, documentCount: 0, status: 'EMPTY' });
          this.logger.log({ event: 'accountant_xml_automatic', ...context, result: 'EMPTY' });
          return 'EMPTY';
        }
        let pkg: Awaited<ReturnType<NfseXmlExportService['buildZipBuffer']>>;
        try { pkg = await this.exports.buildZipBuffer(tx, company, p, bounds, this.attachmentLimit); }
        catch (error) {
          if (!(error instanceof XmlPackageTooLargeError)) throw error;
          await tx.insert(accountantXmlDeliveries).values({ ...base, documentCount, status: 'FAILED', failureCode: 'TOO_LARGE' });
          this.logger.warn({ event: 'accountant_xml_automatic', ...context, result: 'TOO_LARGE' });
          return 'FAILED';
        }
        const id = randomUUID();
        const email = await this.emails.enqueueInTx(tx, { companyId: c.companyId, userId: c.ownerUserId }, accountantEmail(company, p, pkg.documentCount, pkg.fileName), `accountant-xml/${id}`, 'ACCOUNTANT_XML', undefined,
          { filename: pkg.fileName, contentType: 'application/zip', content: pkg.content });
        await tx.insert(accountantXmlDeliveries).values({ ...base, id, documentCount: pkg.documentCount, zipSizeBytes: pkg.content.length, status: 'QUEUED', emailMessageId: email.id });
        this.logger.log({ event: 'accountant_xml_automatic', ...context, deliveryId: id, documentCount: pkg.documentCount, result: 'QUEUED' });
        return 'QUEUED';
      });
    } catch (error) {
      if (isUniqueViolation(error) && violatedConstraint(error) === 'accountant_xml_deliveries_auto_uq') return 'SKIPPED';
      const failureCode = AUTOMATIC_FAILURES[emailErrorCode(error) ?? ''];
      if (!failureCode) {
        this.logger.error({ event: 'accountant_xml_automation_failed', ...context, errorType: error instanceof Error ? error.name : 'Unknown', code: emailErrorCode(error) ?? null });
        return 'RETRY';
      }
      // A transação anterior foi desfeita; o registro da falha vai numa transação nova, com a mesma reconferência.
      return this.database.db.transaction(async (tx): Promise<AutomaticResult> => {
        if (!(await this.claimAutomatic(tx, c))) return 'SKIPPED';
        const company = await this.exports.loadCompany(tx, c.companyId);
        if (!company.accountingEmail) return 'SKIPPED';
        const bounds = await this.exports.resolvePeriod(tx, company.timezone, p, now);
        const documentCount = await this.exports.countDocuments(tx, c.companyId, bounds);
        await tx.insert(accountantXmlDeliveries).values({ companyId: c.companyId, period: c.period, trigger: 'AUTOMATIC', recipient: company.accountingEmail, documentCount, status: 'FAILED', failureCode });
        this.logger.warn({ event: 'accountant_xml_automatic', ...context, result: failureCode });
        return 'FAILED';
      });
    }
  }
```

Os logs levam só IDs, período, contagem e resultado. Nunca o endereço de e-mail nem o XML.

- [ ] **Passo 4: confirmar**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-automation.test.ts` (PASS) e `npm run typecheck -w @gestaonf/api`.

### Tarefa 14: worker de hora em hora

**Arquivos**
- Criar: `backend/src/jobs/accountant-xml-worker.service.ts`
- Modificar: `backend/src/jobs/worker.module.ts` (`providers`; `FiscalModule` já está em `imports`)
- Teste: `backend/tests/accountant-xml-automation.test.ts`

- [ ] **Passo 1: teste que falha**

```ts
import { vi } from 'vitest';
import { AccountantXmlWorkerService } from '../src/jobs/accountant-xml-worker.service.js';

describe('worker', () => {
  it('roda no boot e de hora em hora, sem sobrepor execuções, e para ao desligar', async () => {
    vi.useFakeTimers();
    try {
      const runMonthlyAutomation = vi.fn(async () => ({ queued: 0, empty: 0, failed: 0, deferred: 0, retry: 0 }));
      const worker = new AccountantXmlWorkerService({ runMonthlyAutomation } as unknown as AccountantXmlDeliveryService);
      worker.onApplicationBootstrap();
      expect(runMonthlyAutomation).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(3_600_000);
      expect(runMonthlyAutomation).toHaveBeenCalledTimes(2);
      await worker.onModuleDestroy();
      await vi.advanceTimersByTimeAsync(3_600_000);
      expect(runMonthlyAutomation).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });
});
```

- [ ] **Passo 2: confirmar a falha**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-automation.test.ts -t "worker"`. Esperado: FAIL de import.

- [ ] **Passo 3: implementar** (mesmo padrão de `nero-retention-worker.service.ts`)

```ts
// backend/src/jobs/accountant-xml-worker.service.ts
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { AccountantXmlDeliveryService } from '../fiscal/accountant-xml-delivery.service.js';

/** Envio automático dos XMLs ao contador: tenta de hora em hora; a janela (dias 1 a 5, após 06h locais) é decidida no serviço. */
@Injectable()
export class AccountantXmlWorkerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AccountantXmlWorkerService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | null = null;
  private stopping = false;
  constructor(@Inject(AccountantXmlDeliveryService) private readonly deliveries: AccountantXmlDeliveryService) {}
  onApplicationBootstrap() { this.tick(); this.timer = setInterval(() => this.tick(), 3_600_000); }
  private tick() {
    if (this.running || this.stopping) return;
    this.running = this.deliveries.runMonthlyAutomation()
      .then((report) => { if (Object.values(report).some((value) => value > 0)) this.logger.log({ event: 'accountant_xml_automation', ...report }); })
      .catch((error: unknown) => this.logger.error({ event: 'accountant_xml_automation_failed', errorType: error instanceof Error ? error.name : 'Unknown' }))
      .finally(() => { this.running = null; });
  }
  async onModuleDestroy() { this.stopping = true; if (this.timer) clearInterval(this.timer); await this.running; }
}
```

Em `worker.module.ts`, importar o serviço e acrescentá-lo em `providers`.

- [ ] **Passo 4: confirmar a etapa**

Rodar `npm run test -w @gestaonf/api -- tests/accountant-xml-automation.test.ts`, `npm run typecheck -w @gestaonf/api` e `npm run test -w @gestaonf/api`. Tudo verde.

---

## Etapa 6: Cadastro da empresa no frontend

O frontend não tem testes unitários nem pasta `frontend/e2e` (o `playwright.config` aponta para ela, mas ela não existe). A verificação das tarefas de interface é typecheck, build e o roteiro manual do fim deste plano.

### Tarefa 15: campo "E-mail contabilidade"

**Arquivos**
- Modificar: `frontend/src/api/client.ts` (`CompanyProfile` e `CompanyInput`)
- Modificar: `frontend/src/features/companies/CompanyPage.tsx` (`emptyForm`, `toInput` e a grade, linhas 232-233)

- [ ] **Passo 1: tipos**

Em `CompanyProfile`, depois de `email: string | null;`, acrescentar `accountingEmail: string | null;`. Em `CompanyInput`, incluir `'accountingEmail'` na lista do `Pick`, depois de `'email'`.

- [ ] **Passo 2: confirmar a falha de tipo**

Rodar `npm run typecheck -w @gestaonf/web`. Esperado: erro em `emptyForm` (falta `accountingEmail`).

- [ ] **Passo 3: formulário**

Em `emptyForm`: `tradeName: '', legalName: '', taxId: '', email: '', accountingEmail: '', phone: '',`.

Em `toInput`, depois de `email: optional('email'),`: `accountingEmail: optional('accountingEmail'),`.

Trocar as linhas do E-mail e do Telefone por (o E-mail perde o `wide`; os três campos ficam com 1/3 da grade):

```tsx
            {field('email', 'E-mail', { type: 'email', placeholder: 'contato@empresa.com.br' })}
            {field('accountingEmail', 'E-mail contabilidade', { type: 'email', placeholder: 'contabilidade@escritorio.com.br', hint: 'Recebe os XMLs das notas todo dia 1º.' })}
            {field('phone', 'Telefone / WhatsApp', { placeholder: '(00) 00000-0000' })}
```

O campo herda o bloqueio sem `company.edit` e durante o salvamento, como os demais (`disabled={!editable || save.isPending}` em `field`).

- [ ] **Passo 4: confirmar**

Rodar `npm run typecheck -w @gestaonf/web` e `npm run build -w @gestaonf/web`. Esperado: sem erros.

---

## Etapa 7: Tela Envio de XML

### Tarefa 16: rota, título e filtro de empresa

**Arquivos**
- Modificar: `frontend/src/components/company-filter.ts` (`CompanyFilterScreen`)
- Modificar: `frontend/src/main.tsx`

- [ ] **Passo 1:** em `CompanyFilterScreen`, acrescentar `| 'fiscal-xml'` depois de `'fiscal-tax'`.

- [ ] **Passo 2:** em `main.tsx`:
  - lazy: `const XmlDeliveryPage = lazy(() => import('./features/fiscal/XmlDeliveryPage').then((module) => ({ default: module.XmlDeliveryPage })));`
  - título: no `document.title`, acrescentar `page === 'fiscal-xml' ? 'Envio de XML' :` antes de `page === 'services'`;
  - página: no encadeamento da linha 75, acrescentar `page === 'fiscal-xml' ? <XmlDeliveryPage user={session.data} /> :` depois do ramo de `FiscalPage`;
  - rota: `<Route path="/envioxml" element={<SessionGate page="fiscal-xml" />} />` depois de `/fiscal/tributacao`.

O typecheck só passa depois da Tarefa 18, que cria o arquivo da página. Executar as Tarefas 16 a 18 em sequência antes de verificar.

### Tarefa 17: chamadas da API

**Arquivo:** `frontend/src/api/client.ts`

- [ ] **Passo 1:** tipos (perto dos tipos fiscais):

```ts
export type XmlExportSummary = { period: string; currentPeriod: string; firstYear: number | null; documentCount: number; fileName: string; accountingEmail: { configured: boolean; masked: string | null } };
export type XmlDeliveryStatus = 'QUEUED' | 'SENT' | 'FAILED' | 'EMPTY';
export type XmlDelivery = { id: string; createdAt: string; period: string; recipientMasked: string; trigger: 'MANUAL' | 'AUTOMATIC'; documentCount: number; status: XmlDeliveryStatus; failureCode: string | null };
```

- [ ] **Passo 2:** no objeto `api`:

```ts
  xmlExportSummary: (companyId: string, year: number, month: number) => request<XmlExportSummary>(`/fiscal/nfse/xml-export/summary?year=${year}&month=${month}`, {}, { companyId }),
  xmlExport: (companyId: string, year: number, month: number) => requestBlob(`/fiscal/nfse/xml-export?year=${year}&month=${month}`, companyId),
  sendXmlToAccountant: (companyId: string, year: number, month: number, key: string) => request<XmlDelivery>('/fiscal/nfse/xml-deliveries', { method: 'POST', headers: { 'Idempotency-Key': key }, body: json({ year, month }) }, { companyId }),
  xmlDeliveries: (companyId: string) => request<{ items: XmlDelivery[] }>('/fiscal/nfse/xml-deliveries', {}, { companyId }),
```

### Tarefa 18: `XmlDeliveryPage`

**Arquivo:** criar `frontend/src/features/fiscal/XmlDeliveryPage.tsx`

Dono de cada estado (Spec 10.2):
- A página é dona da empresa (`useCompanyFilter`) e do aviso de sucesso.
- O formulário interno (`XmlDeliveryForm`, com `key={companyId}`) é dono de `period`, `confirmKey` e `historyOpen`. Trocar de empresa reinicia tudo.
- Lista de anos, meses futuros desabilitados e botões habilitados são derivados no render.

- [ ] **Passo 1: criar o arquivo**

```tsx
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Download, History, Send } from 'lucide-react';
import { canOpenScreen } from '@gestaonf/permissions';
import { api, ApiError, type User } from '../../api/client';
import { ActionToast, type ActionNotice } from '../../components/ActionToast';
import { CompanyFilter } from '../../components/CompanyFilter';
import { RegistrationDialog } from '../../components/RegistrationDialog';
import { useCompanyFilter } from '../../components/company-filter';
import { WorkspaceLayout } from '../../components/WorkspaceLayout';
import { permissionView } from '../permissions/usePermissions';
import { XmlDeliveryHistoryDialog } from './XmlDeliveryHistoryDialog';
import './fiscal.css';

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const pad = (value: number) => String(value).padStart(2, '0');
const label = (year: number, month: number) => `${pad(month)}/${year}`;
const notes = (count: number) => (count === 1 ? 'nota de produção autorizada' : 'notas de produção autorizadas');
function previousMonth() { const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - 1); return { year: date.getFullYear(), month: date.getMonth() + 1 }; }
const errorText = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

export function XmlDeliveryPage({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const companies = useQuery({ queryKey: ['companies'], queryFn: api.companies });
  // Uma empresa por vez, só as que abrem esta tela, sem a opção Todas.
  const eligible = companies.data?.filter(item => canOpenScreen(permissionView(companies.data, item.id).viewer, 'fiscal-xml'));
  const companyFilter = useCompanyFilter(user.id, 'fiscal-xml', eligible, 'single');
  const companyId = companyFilter.scope.kind === 'single' ? companyFilter.scope.companyId : '';
  const canOpenCompany = !!companyId && canOpenScreen(permissionView(companies.data, companyId).viewer, 'company');
  const [notice, setNotice] = useState<ActionNotice | null>(null);
  const logout = useMutation({ mutationFn: api.logout, onSuccess: () => { queryClient.clear(); window.location.assign('/Clientes'); } });

  return <WorkspaceLayout user={user} companies={companies.data} operationCompanyId={companyId} supportCompanyId={companyId || undefined}
    onLogout={() => logout.mutate()} loggingOut={logout.isPending} className="fiscal-workspace">
    <main id="workspace-main" className="fiscal-page" tabIndex={-1}>
      <h1 className="xml-delivery__title">Envio de XML</h1>
      {companyFilter.announcement && <p role="status">{companyFilter.announcement}</p>}
      {companies.isError && <p className="fiscal-alert fiscal-alert--error" role="alert"><AlertCircle size={17} />Não foi possível carregar as empresas. <button type="button" onClick={() => companies.refetch()}>Tentar novamente</button></p>}
      <div className="fiscal-company"><CompanyFilter mode="single" companies={eligible ?? []} value={companyFilter.filterSelection} onChange={companyFilter.setSelection} disabled={!eligible?.length} /></div>
      {companyFilter.revalidationBlocked && <p className="fiscal-alert fiscal-alert--error" role="alert"><AlertCircle size={17} />Não foi possível validar o acesso das empresas. <button type="button" onClick={companyFilter.retryScope}>Tentar novamente</button></p>}
      {companyId && <XmlDeliveryForm key={companyId} companyId={companyId} canOpenCompany={canOpenCompany} onAccessError={companyFilter.revokeSelection} onNotice={setNotice} />}
    </main>
    <ActionToast notice={notice} />
  </WorkspaceLayout>;
}

function XmlDeliveryForm({ companyId, canOpenCompany, onAccessError, onNotice }: {
  companyId: string; canOpenCompany: boolean; onAccessError: (error?: unknown) => void; onNotice: (notice: ActionNotice) => void;
}) {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState(previousMonth);
  /** Chave fixa por confirmação: Enter ou clique repetido reenviam a mesma solicitação. */
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const summary = useQuery({
    queryKey: ['xml-export-summary', companyId, period.year, period.month],
    queryFn: () => api.xmlExportSummary(companyId, period.year, period.month),
    placeholderData: keepPreviousData,
  });
  useEffect(() => { if (summary.error instanceof ApiError && summary.error.status === 403) onAccessError(summary.error); }, [summary.error, onAccessError]);

  const today = new Date();
  const [currentYear, currentMonth] = (summary.data?.currentPeriod ?? `${today.getFullYear()}-${pad(today.getMonth() + 1)}`).split('-').map(Number);
  const firstYear = Math.min(summary.data?.firstYear ?? currentYear, period.year, currentYear);
  const years = Array.from({ length: currentYear - firstYear + 1 }, (_, index) => currentYear - index);
  const isFuture = (year: number, month: number) => year > currentYear || (year === currentYear && month > currentMonth);
  const data = summary.isSuccess && !summary.isPlaceholderData ? summary.data : null;
  const count = data?.documentCount ?? 0;
  const periodText = label(period.year, period.month);

  const download = useMutation({
    mutationFn: (input: { year: number; month: number; fileName: string }) => api.xmlExport(companyId, input.year, input.month).then(blob => ({ blob, fileName: input.fileName })),
    onSuccess: ({ blob, fileName }) => {
      const url = URL.createObjectURL(blob), anchor = document.createElement('a');
      anchor.href = url; anchor.download = fileName; document.body.appendChild(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  const send = useMutation({
    mutationFn: (input: { year: number; month: number; key: string }) => api.sendXmlToAccountant(companyId, input.year, input.month, input.key),
    onSuccess: async () => {
      setConfirmKey(null);
      onNotice({ title: 'Envio de XML', message: 'Envio para o contador colocado na fila.', tone: 'success', duration: 5000 });
      await queryClient.invalidateQueries({ queryKey: ['xml-deliveries', companyId] });
    },
  });

  function changeYear(year: number) { setPeriod(current => ({ year, month: isFuture(year, current.month) ? currentMonth : current.month })); download.reset(); }
  function changeMonth(month: number) { setPeriod(current => ({ ...current, month })); download.reset(); }

  return <>
    <section className="fiscal-card xml-delivery" aria-labelledby="xml-delivery-heading">
      <div className="fiscal-card__head">
        <h2 id="xml-delivery-heading">XMLs das notas de produção</h2>
        <button type="button" className="button button--secondary" onClick={() => setHistoryOpen(true)}><History size={16} aria-hidden="true" /> Histórico</button>
      </div>
      <p>Entram as NFS-e de produção autorizadas no mês escolhido, pelo horário da empresa.</p>
      <div className="xml-delivery__period">
        <label className="field"><span>Ano</span><select value={period.year} onChange={event => changeYear(Number(event.target.value))}>
          {years.map(year => <option key={year} value={year}>{year}</option>)}
        </select></label>
        <label className="field"><span>Mês</span><select value={period.month} onChange={event => changeMonth(Number(event.target.value))}>
          {MONTHS.map((name, index) => <option key={name} value={index + 1} disabled={isFuture(period.year, index + 1)}>{name}</option>)}
        </select></label>
      </div>
      <div className="xml-delivery__summary" aria-live="polite">
        {!data && !summary.isError && <p>Consultando notas de {periodText}...</p>}
        {data && count > 0 && <p><strong>{count}</strong> {notes(count)} em {periodText}.</p>}
        {data && count === 0 && <p className="fiscal-alert">Não há notas de produção autorizadas em {periodText}.</p>}
        {data && data.accountingEmail.configured && <p>Destinatário: <strong>{data.accountingEmail.masked}</strong></p>}
        {data && !data.accountingEmail.configured && <p className="fiscal-alert">Cadastre o e-mail da contabilidade para enviar.{' '}
          {canOpenCompany ? <Link to="/empresa">Abrir cadastro da empresa</Link> : 'Peça a quem administra a empresa para cadastrar.'}</p>}
      </div>
      {summary.isError && !(summary.error instanceof ApiError && summary.error.status === 403) && <p className="fiscal-alert fiscal-alert--error" role="alert"><AlertCircle size={17} />{errorText(summary.error, 'Não foi possível consultar as notas.')} <button type="button" onClick={() => summary.refetch()}>Tentar novamente</button></p>}
      {download.isError && <p className="fiscal-alert fiscal-alert--error" role="alert"><AlertCircle size={17} />{errorText(download.error, 'Não foi possível gerar o arquivo.')}</p>}
      <div className="xml-delivery__actions">
        <button type="button" className="button button--secondary" disabled={!data || count === 0 || download.isPending}
          onClick={() => data && download.mutate({ ...period, fileName: data.fileName })}><Download size={16} aria-hidden="true" /> {download.isPending ? 'Gerando arquivo...' : 'Baixar pasta com XMLs'}</button>
        <button type="button" className="button button--primary" disabled={!data || count === 0 || !data.accountingEmail.configured || send.isPending}
          onClick={() => { send.reset(); setConfirmKey(crypto.randomUUID()); }}><Send size={16} aria-hidden="true" /> Enviar para o Contador</button>
      </div>
    </section>
    {confirmKey && data && <RegistrationDialog eyebrow="ENVIO DE XML" title="Enviar para o contador?" panelClassName="xml-dialog xml-dialog--confirm"
      initialFocus=".xml-dialog__confirm" dismissDisabled={send.isPending} onClose={() => setConfirmKey(null)}>
      {requestClose => <div className="xml-dialog__body">
        <p>Os XMLs de <strong>{count}</strong> {notes(count)} de {periodText} serão enviados para <strong>{data.accountingEmail.masked}</strong>.</p>
        {send.isError && <p className="fiscal-alert fiscal-alert--error" role="alert"><AlertCircle size={17} />{errorText(send.error, 'Não foi possível enviar.')}</p>}
        <div className="xml-dialog__actions">
          <button type="button" className="button button--secondary" onClick={requestClose} disabled={send.isPending}>Cancelar</button>
          <button type="button" className="button button--primary xml-dialog__confirm" disabled={send.isPending}
            onClick={() => send.mutate({ ...period, key: confirmKey })}>{send.isPending ? 'Enviando...' : 'Enviar'}</button>
        </div>
      </div>}
    </RegistrationDialog>}
    {historyOpen && <XmlDeliveryHistoryDialog companyId={companyId} onClose={() => setHistoryOpen(false)} />}
  </>;
}
```

Conferências antes de seguir:
- a assinatura de `CompanyFilter` (`onChange` recebe `CompanySelection`; `companyFilter.setSelection` tem o mesmo tipo);
- os campos de `ActionNotice` (`title`, `message`, `tone`, `duration`, como em `CompanyPage.tsx:254`);
- `permissionView(companies.data, id)` aceitar `undefined`, como em `FiscalPage.tsx:44`.

Não acrescentar `useMemo`/`useCallback`: os cálculos são triviais.

### Tarefa 19: `XmlDeliveryHistoryDialog`

**Arquivo:** criar `frontend/src/features/fiscal/XmlDeliveryHistoryDialog.tsx`

- [ ] **Passo 1: criar o arquivo**

```tsx
import { useQuery } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { api, type XmlDeliveryStatus } from '../../api/client';
import { RegistrationDialog } from '../../components/RegistrationDialog';

const STATUS_LABEL: Record<XmlDeliveryStatus, string> = { QUEUED: 'Na fila', SENT: 'Enviado', FAILED: 'Falhou', EMPTY: 'Sem notas' };
const FAILURE_LABEL: Record<string, string> = {
  TOO_LARGE: 'Arquivo acima de 10 MB', RECIPIENT_NOT_ALLOWED: 'Destinatário não permitido no envio de teste',
  RECIPIENT_SUPPRESSED: 'E-mail da contabilidade rejeitado', SENDER_UNAVAILABLE: 'Titular sem acesso à empresa',
};
const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Os 12 envios mais recentes (Spec RN14). A consulta só existe com o modal aberto. */
export function XmlDeliveryHistoryDialog({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const history = useQuery({ queryKey: ['xml-deliveries', companyId], queryFn: () => api.xmlDeliveries(companyId) });
  return <RegistrationDialog eyebrow="HISTÓRICO DE ENVIOS" title="Envios de XML ao contador" panelClassName="xml-dialog xml-dialog--history"
    initialFocus=".drawer__header .icon-button" onClose={onClose}>
    {() => <div className="xml-dialog__body" aria-live="polite">
      {history.isPending && <p>Carregando histórico...</p>}
      {history.isError && <p className="fiscal-alert fiscal-alert--error" role="alert"><AlertCircle size={17} />Não foi possível carregar o histórico. <button type="button" onClick={() => history.refetch()}>Tentar novamente</button></p>}
      {history.isSuccess && history.data.items.length === 0 && <p>Nenhum envio até agora.</p>}
      {history.isSuccess && history.data.items.length > 0 && <table className="xml-history">
        <caption className="sr-only">Últimos 12 envios de XML ao contador</caption>
        <thead><tr><th scope="col">Data</th><th scope="col">Mês</th><th scope="col">Destinatário</th><th scope="col">Origem</th><th scope="col">Status</th></tr></thead>
        <tbody>{history.data.items.map(item => <tr key={item.id}>
          <td>{dateTime.format(new Date(item.createdAt))}</td>
          <td>{item.period.slice(5)}/{item.period.slice(0, 4)}</td>
          <td>{item.recipientMasked}</td>
          <td>{item.trigger === 'AUTOMATIC' ? 'Automático' : 'Manual'}</td>
          <td><span className={`xml-status xml-status--${item.status.toLowerCase()}`}>{STATUS_LABEL[item.status]}</span>
            {item.failureCode && <small className="xml-status__detail">{FAILURE_LABEL[item.failureCode] ?? item.failureCode}</small>}</td>
        </tr>)}</tbody>
      </table>}
    </div>}
  </RegistrationDialog>;
}
```

`RegistrationDialog` usa `<dialog>` nativo com `showModal()`: o foco fica preso, o Escape fecha e o foco volta ao botão "Histórico". As classes `drawer` já desenham o modal centralizado com borda de 8 px (`styles.css:13-14`), no mesmo visual do modal da empresa. Conferir se a classe `sr-only` existe (`FiscalPage` a usa no `h1`).

### Tarefa 20: estilos

**Arquivo:** `frontend/src/features/fiscal/fiscal.css` (acrescentar ao fim)

- [ ] **Passo 1:**

```css
.xml-delivery__title{margin:0 0 16px;font-size:22px}
.xml-delivery__period{display:grid;grid-template-columns:repeat(2,minmax(0,200px));gap:12px;margin-bottom:14px}
.xml-delivery__summary{min-height:44px;font-size:13px}.xml-delivery__summary p{margin:0 0 8px}
.xml-delivery__actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:8px}
.xml-dialog--confirm{width:min(480px,100%)}.xml-dialog--history{width:min(860px,100%)}
.xml-dialog__body{padding:20px 28px 24px;overflow-y:auto;font-size:13px}
.xml-dialog__actions{display:flex;justify-content:flex-end;gap:9px;margin-top:18px}
.xml-history{width:100%;border-collapse:collapse;font-size:12px}
.xml-history th,.xml-history td{padding:9px 8px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top}
.xml-history th{color:var(--muted);font-weight:700}
.xml-status{display:inline-block;padding:2px 8px;border-radius:4px;font-weight:700}
.xml-status--queued{background:#eef4f8;color:#35556a}.xml-status--sent{background:#e8f6ed;color:#196d3a}
.xml-status--failed{background:#fff0ee;color:#a42d24}.xml-status--empty{background:#f3f4f5;color:#5c6b75}
.xml-status__detail{display:block;margin-top:3px;color:var(--muted)}
@media(max-width:740px){.xml-delivery__period{grid-template-columns:1fr 1fr}.xml-dialog__body{padding:16px 18px 20px}.xml-history{display:block;overflow-x:auto}}
```

Sem animação nova: os diálogos herdam a do `RegistrationDialog` e o tratamento de `prefers-reduced-motion` que já existe. Todas as mudanças de estilo ficam em `background`/`color` em elementos pequenos (custo de paint desprezível).

- [ ] **Passo 2: confirmar a etapa**

Rodar `npm run typecheck -w @gestaonf/web` e `npm run build -w @gestaonf/web`. Esperado: sem erros, com um chunk separado para `XmlDeliveryPage`.

---

## Final

### Tarefa 21: verificação integrada

- [ ] **Passo 1:** rodar em sequência e registrar o resultado:
  1. `npm run test -w @gestaonf/permissions`
  2. `npm run typecheck -w @gestaonf/database`
  3. `npm run db:check -w @gestaonf/database`
  4. `npm run typecheck -w @gestaonf/api`
  5. `npm run test -w @gestaonf/api`
  6. `npm run typecheck -w @gestaonf/web`
  7. `npm run build -w @gestaonf/web`

  Esperado: tudo verde.
- [ ] **Passo 2:** `git status` para listar os arquivos alterados e criados. Nada de commit. O arquivo `.env.example`, que já estava modificado antes deste trabalho, não deve ser tocado.
- [ ] **Passo 3:** executar o roteiro manual abaixo com API e worker rodando (`npm run dev -w @gestaonf/api`) e o frontend (`npm run dev -w @gestaonf/web`).

## Roteiro manual de UI

Preparação: `RESEND_ENABLED=true`, `RESEND_TEST_MODE=true` e `RESEND_TEST_RECIPIENT` com o e-mail do Pedro. A empresa de teste deve ter notas de produção autorizadas num mês passado; se não houver nota real, usar uma base local semeada.

1. **Cadastro da empresa:** abrir `/empresa` e o modal "Cadastro da empresa".
   - A linha mostra E-mail | E-mail contabilidade | Telefone / WhatsApp, com larguras iguais, e a dica "Recebe os XMLs das notas todo dia 1º."
   - Salvar com o e-mail do Pedro, reabrir e conferir que o valor ficou.
   - Limpar, salvar e reabrir: o campo fica vazio.
   - Digitar `contador` (inválido): o navegador bloqueia o envio.
2. **Menu e permissão:**
   - Com o titular, o item "Envio de XML" aparece dentro do grupo Fiscal.
   - Com um membro sem `fiscal.xml_export`, o item não aparece, e abrir `/envioxml` redireciona.
   - Liberar a chave para esse membro: o item aparece.
3. **Ano e mês:**
   - O padrão é o mês anterior.
   - Os meses depois do mês corrente aparecem desabilitados.
   - A lista de anos vai do ano da primeira nota de produção até o ano atual.
   - Trocar para o ano atual com um mês futuro selecionado ajusta para o mês corrente.
4. **Mês sem notas:** os dois botões ficam desabilitados e aparece "Não há notas de produção autorizadas em MM/AAAA."
5. **Sem e-mail da contabilidade:**
   - "Enviar para o Contador" fica desabilitado, com o aviso e o link "Abrir cadastro da empresa".
   - Com um membro sem acesso à tela Empresa, aparece o texto sem link.
6. **Download:**
   - "Baixar pasta com XMLs" mostra "Gerando arquivo..." e baixa `XMLs-<CNPJ>-AAAA-MM.zip`.
   - O zip tem a pasta `AAAA-MM/` com `NFSe-<número>-<chave>.xml`.
   - Uma nota cancelada no mês não aparece no zip.
7. **Envio manual:**
   - "Enviar para o Contador" abre a confirmação com o destinatário mascarado, o mês e a quantidade.
   - Escape fecha e o foco volta ao botão.
   - Confirmar com cliques e Enter repetidos rapidamente: só um envio aparece no histórico e chega um único e-mail.
   - O e-mail tem o assunto, o corpo (incluindo "Este é um e-mail automático, não responda.") e o zip anexado.
8. **Histórico:**
   - "Histórico" abre o modal com o mesmo visual do cadastro da empresa e as colunas Data, Mês, Destinatário, Origem e Status.
   - O envio aparece como "Na fila" e depois "Enviado" (reabrir o modal).
   - Navegar por Tab dentro do modal: o foco não sai dele. Escape fecha.
9. **Troca de empresa:** com outra empresa no seletor, o formulário volta ao mês anterior e os avisos somem.
10. **Teclado:** percorrer a tela só com Tab, Shift+Tab, Enter, Space e Escape. Todos os controles estão acessíveis, com foco visível.
11. **Automático (opcional, em base local):** chamar `runMonthlyAutomation(new Date('<dia 1 do mês seguinte>T09:00:00Z'))` num script de teste ou aguardar o dia 1º. O histórico mostra a linha "Automático".

## Critérios de aceite × tarefas

| Critério da Spec (seção 13) | Tarefas | Evidência |
|---|---|---|
| 1. Zip só com produção autorizada do mês, pasta e nomes do RN6, conteúdo idêntico | 7, 8, 9 | `nfse-xml-export.test.ts` (filtro, zip do mês, download) |
| 2. Bordas 23:59 e 00:00 no horário de Brasília | 7 | `nfse-xml-export.test.ts` "respeita as bordas do mês" |
| 3. Mês futuro e vazio recusados; tela desabilita | 7, 9, 11, 18 | testes de 422; roteiro 3 e 4 |
| 4. Envio manual atômico, chave repetida, 409 | 11 | `accountant-xml-delivery.test.ts` |
| 5. Sem e-mail da contabilidade: recusa e aviso | 11, 18 | teste `ACCOUNTING_EMAIL_MISSING`; roteiro 5 |
| 6. Acima de 10 MB: envio recusado, download funciona | 8, 9, 11 | testes de limite e de download; `EMAIL_ATTACHMENT_SIZE` |
| 7. Um automático por empresa e mês, concorrência, EMPTY | 13 | `accountant-xml-automation.test.ts` |
| 8. Adiamento nos dias 1 a 4, saída no dia 5 | 13 | teste "adia com DPS ou cancelamento pendente" |
| 9. Assunto, corpo, anexo e mesmos bytes na retentativa | 4, 5, 11 | `email-attachments.test.ts`; teste do envio manual |
| 10. Histórico com 12 itens e status do RN14 | 12, 19 | teste "histórico"; roteiro 8 |
| 11. Linha do cadastro e campo preservado quando ausente | 3, 15 | `company-accounting-email.test.ts`; roteiro 1 |
| 12. Menu e rotas por `fiscal.xml_export` | 1, 10, 16 | `xml-export-permission.test.ts`; teste `policyOf`; roteiro 2 |
| 13. E-mails sem anexo inalterados | 4, 5 | testes de hash antigo e "não manda attachments" |

## Pré-requisitos de go-live (Spec, seção 15)

1. Domínio próprio verificado no Resend. `RESEND_ENABLED=true`, `RESEND_TEST_MODE=false`, `RESEND_FROM` no domínio verificado e webhook configurado.
2. Migration 0071 aplicada antes de subir a API e o worker novos.
3. Worker (`worker-main.ts`) em execução.
4. Titular libera `fiscal.xml_export` aos membros que vão usar a tela.
5. Testes manuais em modo de teste com o e-mail do Pedro como e-mail da contabilidade.

## Fora deste plano

- Ações do Nero e o destino `envio_xml` do assistente de suporte (`backend/src/support/support-blocks.ts`): o Nero está fora do escopo, e o mapa de destinos não é exaustivo, então não quebra.
- Retenção de `email_attachments`, auditoria de alteração do e-mail da contabilidade, artigo de ajuda em `backend/src/support/help/` e atualização da nota "GestãoNF - Emissão Fiscal" do Obsidian (Spec, recomendações separadas). Se algum teste existente exigir artigo de ajuda para toda tela, criar o artigo na Tarefa 21 e registrar no relatório da etapa.
