# GestãoNF - Configurações - Plan

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans` para executar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

- **Spec aprovada:** [[GestãoNF - Configurações - Spec]] (fonte de verdade; os IDs D*, RF*, T* abaixo apontam para ela)
- **Data:** 08/12/2026
- **Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`, branch `main`

**Goal:** criar a tela `/config` por empresa com três chaves (cancelar nota cancela venda, envio automático de XML ao contador, automação dos status do CRM), com as regras valendo para site, Nero e worker.

**Architecture:** uma tabela `company_settings` (linha opcional, padrão quando ausente) lida por um único módulo (`company-settings.ts`). A chave do CRM substitui as duas flags de `crm_settings`. O efeito "cancelar venda" é um retrato gravado no pedido de cancelamento da NFS-e e aplicado por um job do outbox (`nfse.sale_cancel`) em transação própria, com marcador `sale_effect` no evento.

**Tech Stack:** NestJS 12 + Fastify, Drizzle ORM 0.45 + drizzle-kit, PostgreSQL, Zod, Vitest 5 (integração com banco real), React 19 + Vite + TanStack Query 5, pacote `@gestaonf/permissions`.

---

## Regras de execução (valem para todas as etapas)

1. **Não fazer commit.** Nenhum passo deste plano faz `git commit`. Tudo fica no working tree.
2. **Nunca usar** `git stash`, `git reset`, `git restore`, `git checkout -- <arquivo>` nem qualquer comando que descarte alterações.
3. **Trabalho alheio no working tree.** Há alterações não commitadas do Nero XMLs em `backend/database/src/schema.ts`, `backend/src/companies/companies.schemas.ts`, `backend/src/companies/companies.service.ts`, `backend/src/fiscal/accountant-xml-delivery.service.ts`, `backend/src/fiscal/nfse-xml-export.service.ts`, `frontend/src/features/fiscal/XmlDeliveryPage.tsx`, `frontend/src/features/fiscal/fiscal.css`, `frontend/src/api/client.ts` e testes. Antes de editar qualquer um deles, leia o conteúdo **atual** do arquivo (não o do último commit) e faça edições pontuais com a ferramenta de edição. Nunca reescreva o arquivo inteiro.
4. **Migração:** a próxima disponível. Hoje é `0073`. Antes de gerar, rode `Get-ChildItem backend\database\drizzle\*.sql | Select-Object -Last 3`. Se já existir `0073_*`, use o número seguinte e ajuste a contagem no teste de migração (Tarefa 1.2).
5. **Shell:** rode os testes no **PowerShell**, na raiz do repositório. No Git Bash o Vitest falha com "failed to find the current suite".
6. **Pré-requisito dos testes de backend:** Postgres no ar (`npm run infra:up`) e `DATABASE_URL` no `.env` da raiz. Cada suíte cria e apaga o próprio banco.
7. **Comandos de verificação do repositório:**
   - um arquivo de teste do backend: **dentro de `backend/`**, `npx vitest run tests/<arquivo>.test.ts` (para filtrar por nome, acrescente `-t "<trecho do describe ou do it>"`). Não use `npm test -w backend -- tests/...`: o script também dispara o workspace do banco e falha com "No test files found". **Onde este Plan escrever `npm test -w backend -- tests/X.test.ts [-t ...]`, execute `npx vitest run tests/X.test.ts [-t ...]` em `backend/`.**
   - backend inteiro: `npm run backend:test`
   - permissões: `npm run permissions:test` e `npm run permissions:typecheck`
   - banco: `npm run db:typecheck` e `npm run db:check`
   - tipos: `npm run backend:typecheck`, `npm run frontend:typecheck`, `npm run typecheck` (todos)
   - build do front: `npm run frontend:build`
   - Não existe script de lint no repositório; o critério 11 da Spec fica coberto por typecheck, testes e build.
8. **Checkpoint de etapa:** ao fim de cada etapa, rodar a verificação indicada e entregar ao Revisor. Não avançar sem aprovação.

## Etapas e esforço

| Etapa | Conteúdo | Esforço sugerido |
|---|---|---|
| 1 | Pacote de permissões, schema, migração 0073, leitura única e chave única do CRM no backend | **high** (migração destrutiva, mudança de comportamento do CRM) |
| 2 | API `GET/PATCH /company-settings` | medium |
| 3 | Chave do envio automático de XML | medium |
| 4 | Cancelamento da NFS-e: retrato, permissão condicional, outbox, job, estorno, `saleFiscalState`, alerta | **high** (dinheiro, concorrência, worker) |
| 5 | Frontend: cliente da API, switch compartilhado, `/config`, engrenagem | medium |
| 6 | Frontend: diálogo da NFS-e, `NfseRowAction`, Agenda, Propostas, `MeetingDialog`, XML e Empresa | medium |
| 7 | Textos e ajuda | medium |
| 8 | Verificação final integrada e roteiro manual | medium |

**Por que a chave do CRM está na Etapa 1:** a migração 0073 remove as colunas de `crm_settings`. Sem trocar os leitores na mesma etapa, o backend não compila. Entre o fim da Etapa 1 e a Etapa 6, as telas de Preferências da Agenda e de Configurações de Propostas enviam campos que a API passou a recusar (400). Não use essas telas nesse intervalo.

## Mapa de arquivos

**Criar**

| Arquivo | Responsabilidade |
|---|---|
| `packages/permissions/src/company-settings-permission.test.ts` | Garante a tela `/config`, a mensagem do D17 e que o catálogo não mudou |
| `backend/database/drizzle/0073_company_settings.sql` (+ `meta/`) | Migração |
| `backend/src/companies/company-settings.ts` | Padrões, leitura única, mapa de permissões por campo |
| `backend/src/companies/company-settings.schemas.ts` | Esquema Zod do PATCH |
| `backend/src/companies/company-settings.service.ts` | GET e PATCH |
| `backend/src/companies/company-settings.controller.ts` | Rotas `/company-settings` |
| `backend/src/sales/sale-nfse-cancellation.service.ts` | Aplica o efeito na venda após o cancelamento da NFS-e |
| `backend/tests/company-settings-migration.test.ts` | T5 |
| `backend/tests/company-settings.test.ts` | Leitura única, T1 a T4, T6 |
| `backend/tests/nfse-sale-auto-cancel.test.ts` | T9 a T19 |
| `frontend/src/components/switch.css` | Estilo único do switch |
| `frontend/src/features/settings/SettingsPage.tsx` e `settings.css` | Tela `/config` |
| `backend/src/support/help/configuracoes.md` | Ajuda da tela |

**Modificar:** listados em cada tarefa.

---

## Etapa 1: fundação de dados e chave única do CRM (esforço high)

### Tarefa 1.1: tela `/config` e mensagem do D17 no pacote de permissões

**Files:**
- Create: `packages/permissions/src/company-settings-permission.test.ts`
- Modify: `packages/permissions/src/screens.ts` (objeto `SCREENS`)
- Modify: `packages/permissions/src/catalog.ts:1-2`
- Modify: `packages/permissions/src/index.ts:1`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { NFSE_CANCEL_SALE_PERMISSION_MESSAGE, PERMISSIONS } from './index.js';
import { SCREENS, canOpenScreen } from './screens.js';

describe('Configurações (Spec Configurações)', () => {
  it('tem tela /config fora do menu, aberta a qualquer membro', () => {
    expect(SCREENS.settings).toEqual({ path: '/config', label: 'Configurações', group: null, menu: false, requires: 'ANY_MEMBER' });
    expect(canOpenScreen({ accountOwner: false, permissions: new Set() }, 'settings')).toBe(true);
  });
  it('mensagem própria do D17, exata', () => {
    expect(NFSE_CANCEL_SALE_PERMISSION_MESSAGE).toBe('Você não tem permissão para excluir vendas. Com a opção "Cancelar nota cancela venda" ligada, cancelar esta nota também exclui a venda. Para cancelar só a nota, a opção precisa ser desmarcada em Configurações.');
  });
  it('o catálogo não muda: sales.nfse_cancel continua dependendo só de sales.access (D17)', () => {
    expect(PERMISSIONS['sales.nfse_cancel']).toEqual({ label: 'Cancelar NFS-e', requires: ['sales.access'] });
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm run permissions:test`
Expected: FAIL (`SCREENS.settings` indefinido e `NFSE_CANCEL_SALE_PERMISSION_MESSAGE` não exportado).

- [ ] **Step 3: implementar**

Em `catalog.ts`, logo depois de `PERMISSION_DENIED_MESSAGE`:

```ts
/**
 * Exceção aprovada à mensagem única (Spec Configurações D17): cancelar NFS-e com "Cancelar nota cancela venda" ligada
 * exige Excluir venda e Cancelar baixa. Usada pela API e pelo diálogo da nota.
 */
export const NFSE_CANCEL_SALE_PERMISSION_MESSAGE = 'Você não tem permissão para excluir vendas. Com a opção "Cancelar nota cancela venda" ligada, cancelar esta nota também exclui a venda. Para cancelar só a nota, a opção precisa ser desmarcada em Configurações.';
```

Em `index.ts`, acrescentar `NFSE_CANCEL_SALE_PERMISSION_MESSAGE` à lista exportada de `./catalog.js`.

Em `screens.ts`, depois da entrada `profile`:

```ts
  settings: { path: '/config', label: 'Configurações', group: null, menu: false, requires: 'ANY_MEMBER' },
```

- [ ] **Step 4: rodar e ver passar**

Run: `npm run permissions:test` e `npm run permissions:typecheck`
Expected: PASS em todos os testes do pacote.

### Tarefa 1.2: schema e migração 0073

**Files:**
- Modify: `backend/database/src/schema.ts` (tabelas `nfseDocumentEvents` linhas ~981-1030, `crmSettings` ~2107-2121; nova `companySettings` logo depois de `crmSettings`)
- Create: `backend/database/drizzle/0073_company_settings.sql` e o snapshot em `backend/database/drizzle/meta/` (gerados)
- Test: `backend/tests/company-settings-migration.test.ts`

- [ ] **Step 1: escrever o teste de migração (T5)**

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

// O journal começa em 0: antes da 0073 existem 73 migrações (0000 a 0072).
const migrationsBefore = 73;
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let oneOff: string, bothOn: string, noRow: string, bothOff: string;

beforeAll(async () => {
  env = await createTestDatabase('company_settings_mig');
  await env.migrate(migrationsBefore);
  [oneOff, bothOn, noRow, bothOff] = (await Promise.all(['A', 'B', 'C', 'D'].map(name => seedCompany(env.db, name)))).map(seed => seed.companyId);
  // SQL explícito: o schema.ts atual não tem mais as colunas antigas.
  await env.db.execute(sql`INSERT INTO crm_settings (company_id, qualify_opportunity_on_meeting, win_opportunity_on_proposal_conversion) VALUES
    (${oneOff}, false, true), (${bothOn}, true, true), (${bothOff}, false, false)`);
  await env.migrate(1);
});
afterAll(async () => { await env?.drop(); });

describe('migração 0073: company_settings (Spec D4)', () => {
  it('regra E: qualquer flag antiga desligada desliga a automação; as outras empresas ficam sem linha', async () => {
    const rows = await env.db.execute<{ company_id: string; crm_status_automation: boolean }>(sql`SELECT company_id, crm_status_automation FROM company_settings ORDER BY company_id`);
    const byCompany = new Map(rows.map(row => [row.company_id, row.crm_status_automation]));
    expect(byCompany.get(oneOff)).toBe(false);
    expect(byCompany.get(bothOff)).toBe(false);
    expect(byCompany.has(bothOn)).toBe(false);
    expect(byCompany.has(noRow)).toBe(false);
  });
  it('remove as colunas antigas de crm_settings', async () => {
    const columns = await env.db.execute<{ column_name: string }>(sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'crm_settings'`);
    expect(columns.map(c => c.column_name)).not.toEqual(expect.arrayContaining(['qualify_opportunity_on_meeting']));
    expect(columns.map(c => c.column_name)).not.toEqual(expect.arrayContaining(['win_opportunity_on_proposal_conversion']));
  });
  it('eventos existentes ficam com cancel_sale = false e sem efeito', async () => {
    const columns = await env.db.execute<{ column_name: string; column_default: string | null; is_nullable: string }>(sql`SELECT column_name, column_default, is_nullable FROM information_schema.columns WHERE table_name = 'nfse_document_events' AND column_name IN ('cancel_sale','sale_effect','sale_effect_at') ORDER BY column_name`);
    expect(columns).toEqual([
      { column_name: 'cancel_sale', column_default: 'false', is_nullable: 'NO' },
      { column_name: 'sale_effect', column_default: null, is_nullable: 'YES' },
      { column_name: 'sale_effect_at', column_default: null, is_nullable: 'YES' },
    ]);
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm test -w backend -- tests/company-settings-migration.test.ts`
Expected: FAIL (`relation "company_settings" does not exist`).

- [ ] **Step 3: alterar o schema**

Em `nfseDocumentEvents`, acrescentar as colunas (depois de `nextActionAt`):

```ts
  // Retrato da chave "Cancelar nota cancela venda" no pedido e resultado do efeito na venda (Spec Configurações D9/D11).
  cancelSale: boolean('cancel_sale').default(false).notNull(),
  saleEffect: varchar('sale_effect', { length: 32 }),
  saleEffectAt: timestamp('sale_effect_at', { withTimezone: true }),
```

E, na lista de restrições da mesma tabela:

```ts
  check('nfse_document_events_sale_effect_chk', sql`${t.saleEffect} IS NULL OR ${t.saleEffect} IN ('SALE_CANCELED','SALE_ALREADY_CANCELED','KEPT_NOT_CONFIRMED','KEPT_IN_PROGRESS','KEPT_ACTIVE_NOTES')`),
  check('nfse_document_events_sale_effect_cancel_chk', sql`${t.saleEffect} IS NULL OR ${t.cancelSale}`),
  check('nfse_document_events_sale_effect_at_chk', sql`(${t.saleEffect} IS NULL) = (${t.saleEffectAt} IS NULL)`),
  index('nfse_document_events_sale_effect_pending_idx').on(t.companyId, t.processedAt).where(sql`${t.cancelSale} AND ${t.status} = 'REGISTERED' AND ${t.saleEffect} IS NULL`),
```

Em `crmSettings`, remover as linhas `qualifyOpportunityOnMeeting` e `winOpportunityOnProposalConversion`.

Depois de `crmSettings`:

```ts
/** Automações da empresa (Spec Configurações). Linha opcional: sem linha, valem os padrões das colunas. */
export const companySettings = pgTable('company_settings', {
  companyId: uuid('company_id').primaryKey().references(() => companies.id, { onDelete: 'restrict' }),
  cancelSaleOnNfseCancel: boolean('cancel_sale_on_nfse_cancel').default(false).notNull(),
  accountantXmlAutoSend: boolean('accountant_xml_auto_send').default(true).notNull(),
  crmStatusAutomation: boolean('crm_status_automation').default(true).notNull(),
  version: integer('version').default(1).notNull(),
  updatedByUserId: uuid('updated_by_user_id').references(() => users.id, { onDelete: 'restrict' }),
  ...timestamps,
}, (t) => [
  check('company_settings_version_chk', sql`${t.version} >= 1`),
]);
```

- [ ] **Step 4: gerar a migração**

Run: `npm run db:generate -w backend/database -- --name company_settings`
Se o drizzle-kit perguntar se `company_settings` é renomeação de outra tabela, escolha **create table**. Expected: `backend/database/drizzle/0073_company_settings.sql` criado e `meta/_journal.json` atualizado.

- [ ] **Step 5: acrescentar o passo de dados e ordenar o SQL**

Edite `0073_company_settings.sql` para que a ordem seja exatamente esta (mantenha os `--> statement-breakpoint` entre comandos):
1. `CREATE TABLE "company_settings" ...` e as FKs da tabela nova.
2. O backfill (novo):
   ```sql
   INSERT INTO "company_settings" ("company_id", "crm_status_automation")
   SELECT "company_id", false FROM "crm_settings"
   WHERE NOT ("qualify_opportunity_on_meeting" AND "win_opportunity_on_proposal_conversion");
   ```
3. Os `ALTER TABLE "nfse_document_events"` (colunas, checks e índice).
4. Por último, `ALTER TABLE "crm_settings" DROP COLUMN "qualify_opportunity_on_meeting";` e `ALTER TABLE "crm_settings" DROP COLUMN "win_opportunity_on_proposal_conversion";`.

- [ ] **Step 6: rodar e ver passar**

Run: `npm test -w backend -- tests/company-settings-migration.test.ts`, `npm run db:typecheck`, `npm run db:check`
Expected: PASS. O `backend:typecheck` ainda falha neste ponto (leitores do CRM); isso se resolve na Tarefa 1.4.

### Tarefa 1.3: leitura única das configurações

**Files:**
- Create: `backend/src/companies/company-settings.ts`
- Test: `backend/tests/company-settings.test.ts` (o arquivo cresce nas Tarefas 1.4 e 2.1)

- [ ] **Step 1: escrever o teste que falha**

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { COMPANY_SETTINGS_DEFAULTS, canEditSettings, readCompanySettings } from '../src/companies/company-settings.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';
import { seedMember } from './helpers/crm-test-env.js';
import { createIsolatedDatabase, createWorld, type World } from './nfse-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let world: World;
beforeAll(async () => { env = await createIsolatedDatabase('company_settings'); world = await createWorld(env.db); });
afterAll(async () => { await env?.drop(); });

describe('leitura única (Spec D2)', () => {
  it('sem linha devolve os padrões e versão 1', async () => {
    expect(await readCompanySettings(env.db, world.company)).toEqual({ ...COMPANY_SETTINGS_DEFAULTS, version: 1 });
  });
  it('os padrões do código são os mesmos das colunas do banco', async () => {
    await env.db.insert(s.companySettings).values({ companyId: world.otherCompany });
    const [row] = await env.db.select().from(s.companySettings).where(eq(s.companySettings.companyId, world.otherCompany));
    expect({ cancelSaleOnNfseCancel: row.cancelSaleOnNfseCancel, accountantXmlAutoSend: row.accountantXmlAutoSend, crmStatusAutomation: row.crmStatusAutomation }).toEqual(COMPANY_SETTINGS_DEFAULTS);
    expect(COMPANY_SETTINGS_DEFAULTS).toEqual({ cancelSaleOnNfseCancel: false, accountantXmlAutoSend: true, crmStatusAutomation: true });
  });
  it('canEdit por campo segue D14', async () => {
    const member = await seedMember(env.db, { accountId: world.actor.accountId, companyId: world.company }, 'MANAGER', ['sales.access', 'sales.nfse_cancel', 'sales.delete', 'fiscal.xml_export', 'agenda.access', 'agenda.settings']);
    const actor = (await resolveActor(env.db, member, world.company))!;
    expect(canEditSettings(actor)).toEqual({ cancelSaleOnNfseCancel: false, accountantXmlAutoSend: true, crmStatusAutomation: false });
    expect(canEditSettings(world.actor)).toEqual({ cancelSaleOnNfseCancel: true, accountantXmlAutoSend: true, crmStatusAutomation: true });
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm test -w backend -- tests/company-settings.test.ts`
Expected: FAIL (módulo `company-settings.js` não existe).

- [ ] **Step 3: implementar `backend/src/companies/company-settings.ts`**

```ts
import { eq } from 'drizzle-orm';
import { companySettings } from '@gestaonf/database/schema';
import type { PermissionKey } from '@gestaonf/permissions';
import type { DatabaseService } from '../database/database.module.js';
import { denialOf, type Actor } from '../permissions/actor.js';

type Db = DatabaseService['db'] | Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

export const SETTING_KEYS = ['cancelSaleOnNfseCancel', 'accountantXmlAutoSend', 'crmStatusAutomation'] as const;
export type SettingKey = typeof SETTING_KEYS[number];
export type CompanySettingsValues = Record<SettingKey, boolean>;

/** Iguais aos DEFAULT das colunas de company_settings (o teste confere). Preservam o comportamento anterior às chaves. */
export const COMPANY_SETTINGS_DEFAULTS: Readonly<CompanySettingsValues> = { cancelSaleOnNfseCancel: false, accountantXmlAutoSend: true, crmStatusAutomation: true };

/** Permissões exigidas para alterar cada chave (Spec D14). Fonte única do PATCH e do canEdit do GET. */
export const SETTING_PERMISSIONS: Readonly<Record<SettingKey, readonly PermissionKey[]>> = {
  cancelSaleOnNfseCancel: ['sales.nfse_cancel', 'sales.delete', 'finance.reverse'],
  accountantXmlAutoSend: ['fiscal.xml_export'],
  crmStatusAutomation: ['agenda.settings', 'proposals.settings'],
};

/** Leitura única das chaves. Sem linha, valem os padrões. Use dentro da transação de quem decide. */
export async function readCompanySettings(db: Db, companyId: string): Promise<CompanySettingsValues & { version: number }> {
  const [row] = await db.select().from(companySettings).where(eq(companySettings.companyId, companyId)).limit(1);
  if (!row) return { ...COMPANY_SETTINGS_DEFAULTS, version: 1 };
  return { cancelSaleOnNfseCancel: row.cancelSaleOnNfseCancel, accountantXmlAutoSend: row.accountantXmlAutoSend, crmStatusAutomation: row.crmStatusAutomation, version: row.version };
}

export function canEditSettings(actor: Actor): CompanySettingsValues {
  return Object.fromEntries(SETTING_KEYS.map(key => [key, denialOf(actor, { kind: 'all', keys: SETTING_PERMISSIONS[key] }) === null])) as CompanySettingsValues;
}
```

- [ ] **Step 4: rodar e ver passar**

Run: `npm test -w backend -- tests/company-settings.test.ts`
Expected: PASS.

### Tarefa 1.4: chave única do CRM nos serviços (RF3.1, D5, D6)

**Files:**
- Modify: `backend/src/crm/meetings.service.ts:33-36` (padrão sem `qualifyOpportunityOnMeeting`), `:122` (decisão), `:293` (assinatura de `updateSettings`)
- Modify: `backend/src/crm/meeting.schemas.ts:78-81`
- Modify: `backend/src/crm/proposal-sale-link.ts:61-88` (confirmação) e `:117-144` (reversão)
- Modify: `backend/src/crm/proposal.schemas.ts:36-38`
- Modify: `backend/tests/crm-status-automation.test.ts` (linhas ~172 e ~368-376)
- Modify: `backend/tests/nero-sales-concurrency.test.ts:46-64`
- Test: `backend/tests/company-settings.test.ts` (novo bloco T6)

- [ ] **Step 1: ajustar os testes existentes para a regra nova**

Em `crm-status-automation.test.ts`, acrescente o helper (perto de `setStatus`):

```ts
async function setCrmAutomation(value: boolean) {
  await db.insert(s.companySettings).values({ companyId: company, crmStatusAutomation: value })
    .onConflictDoUpdate({ target: s.companySettings.companyId, set: { crmStatusAutomation: value } });
}
```

- Troque `await meetings.updateSettings(ctx(), { expectedVersion: 1, qualifyOpportunityOnMeeting: false });` por `await setCrmAutomation(false);`.
- Reescreva o teste `'a reversão independe do toggle atual de ganho automático (RN-14)'`. A regra mudou (D5: a chave também desliga a reversão):

```ts
  it('com a automação desligada depois do ganho automático, o cancelamento não reverte a negociação (Spec Configurações D5)', async () => {
    const lead = await newLead();
    const saleId = await confirmedSale(await acceptedProposal(lead.opportunityId));
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('WON');
    await setCrmAutomation(false);
    await cancel(saleId);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('WON');
    const [proposal] = await db.select().from(s.crmProposals).where(eq(s.crmProposals.opportunityId, lead.opportunityId));
    expect(proposal.status).toBe('ACCEPTED');
  });
```

Confira se as suítes recriam a empresa a cada teste (`beforeEach`). Se a empresa for compartilhada, chame `await setCrmAutomation(true)` num `afterEach` do bloco que desliga a chave.

Em `nero-sales-concurrency.test.ts`, no teste `'reabre a proposta sem prometer reversão...'`, troque as duas chamadas `f.proposals.updateSettings(ownerCtx, { ... winOpportunityOnProposalConversion: ... })` (e as leituras `f.proposals.settings`) por um upsert direto em `s.companySettings` com `crmStatusAutomation: false` antes e `true` no `finally`, usando `f.db` e `f.seed.companyId`. O restante do teste continua igual.

- [ ] **Step 2: escrever o teste novo (T6, nível de serviço)**

No fim de `company-settings.test.ts`, um `describe('automação do CRM (T6)')` que usa `CrmModule` como em `crm-status-automation.test.ts:39-44` (módulo de teste com `DatabaseService`). Ele precisa cobrir:
- reunião com a chave desligada: `opportunityQualified === false` e situação inalterada;
- confirmação do pedido da proposta com a chave desligada: proposta `CONVERTED` e negociação sem `WON`;
- a proposta continua passando por `CONVERTED` e `ACCEPTED` com a chave desligada.

Para não duplicar a infraestrutura, a forma recomendada é colocar esses casos no próprio `crm-status-automation.test.ts`, num `describe('chave única desligada (Spec Configurações T6)')`, reaproveitando `newLead`, `schedule`, `acceptedProposal`, `confirmedSale` e `cancel`:

```ts
describe('chave única desligada (Spec Configurações T6)', () => {
  it('reunião não qualifica', async () => {
    await setCrmAutomation(false);
    const lead = await newLead();
    const result = await schedule(lead.leadId, lead.opportunityId);
    expect(result.opportunityQualified).toBe(false);
    expect((await opportunity(lead.opportunityId)).commercialStatus).toBe('NEW');
  });
  it('confirmação não leva para Ganho e a proposta vira CONVERTED', async () => {
    await setCrmAutomation(false);
    const lead = await newLead();
    const proposalId = await acceptedProposal(lead.opportunityId);
    await confirmedSale(proposalId);
    expect((await opportunity(lead.opportunityId)).commercialStatus).not.toBe('WON');
    const [proposal] = await db.select().from(s.crmProposals).where(eq(s.crmProposals.id, proposalId));
    expect(proposal.status).toBe('CONVERTED');
  });
});
```

(Se os nomes `schedule`, `acceptedProposal` e `confirmedSale` tiverem outra assinatura no arquivo, adapte as chamadas a eles, sem criar helpers novos.)

- [ ] **Step 3: rodar e ver falhar**

Run: `npm test -w backend -- tests/crm-status-automation.test.ts`
Expected: FAIL (a chave em `company_settings` ainda não é lida; a reunião continua qualificando).

- [ ] **Step 4: implementar**

`meetings.service.ts`:
- No padrão de `settings()` (linha ~35), remova `qualifyOpportunityOnMeeting: true` do objeto.
- Linha ~122: troque `settings.qualifyOpportunityOnMeeting` por uma leitura na mesma transação:

```ts
    const { crmStatusAutomation } = await readCompanySettings(tx, a.companyId);
    const qualified = !!(card && crmStatusAutomation && qualifiableOnMeeting.has(card.commercialStatus));
```
- Em `updateSettings`, retire `qualifyOpportunityOnMeeting?: boolean` do tipo do `input`.
- Import: `import { readCompanySettings } from '../companies/company-settings.js';`

`meeting.schemas.ts`: em `updateMeetingSettingsSchema`, remova `qualifyOpportunityOnMeeting: z.boolean().optional(),`.

`proposal.schemas.ts`: em `proposalSettingsSchema`, remova `winOpportunityOnProposalConversion: z.boolean().optional(),`.

`proposal-sale-link.ts`:
- Em `markProposalSaleConfirmedInTx`, substitua o `select` de `crmSettings` (linhas 67-70) por:

```ts
  let opportunityWon = false;
  if ((await readCompanySettings(tx, actor.companyId)).crmStatusAutomation) {
```
- Em `revertProposalConversionInTx`, logo depois de `if (opportunity.commercialStatus !== 'WON') return effect;`:

```ts
  // Chave única do CRM (Spec Configurações D5): desligada, a reversão da negociação também não acontece.
  if (!(await readCompanySettings(tx, actor.companyId)).crmStatusAutomation) return effect;
```
- Remova `crmSettings` do import se ficar sem uso. Import: `import { readCompanySettings } from '../companies/company-settings.js';`

- [ ] **Step 5: rodar e ver passar**

Run:
- `npm test -w backend -- tests/crm-status-automation.test.ts`
- `npm test -w backend -- tests/nero-sales-concurrency.test.ts`
- `npm test -w backend -- tests/company-settings.test.ts`
- `npm test -w backend -- tests/crm-meetings-intx.test.ts`
- `npm test -w backend -- tests/crm-proposals-intx.test.ts`
- `npm run backend:typecheck`

Expected: PASS em todos. Se algum outro teste usar `qualifyOpportunityOnMeeting` ou `winOpportunityOnProposalConversion`, encontre com `Select-String -Path backend\tests\*.ts,backend\src\**\*.ts -Pattern 'qualifyOpportunityOnMeeting|winOpportunityOnProposalConversion'` e troque pelo upsert em `companySettings`.

### Tarefa 1.5: tela `settings` no mapa de telas do frontend (já feita na Etapa 1)

> **Status: concluída pelo Implementador na Etapa 1 e confirmada pelo Revisor.** Registrada aqui porque `SCREENS.settings` (Tarefa 1.1) exige esses ajustes para o frontend compilar e para o redirecionamento inicial continuar correto.

**Files:**
- Modify: `frontend/src/features/permissions/screens.ts:2,7-11` (ícone) e `:40-43` (`landingPath`)

- [x] **Step 1: ícone da tela.** `SCREEN_ICONS` é `Record<ScreenId, LucideIcon>` e passa a exigir a entrada nova: `settings: Settings`, com `Settings` importado de `lucide-react`.
- [x] **Step 2: `landingPath` ignora `settings`**, como já ignorava `profile`:

```ts
export function landingPath(canOpen: (screen: ScreenId) => boolean): string {
  const id = SCREEN_IDS.find((screen) => screen !== 'profile' && screen !== 'settings' && canOpen(screen));
  return id ? SCREENS[id].path : NO_ACCESS_PATH;
}
```

Motivo: `settings` é `ANY_MEMBER`, então qualquer membro "pode abrir". Sem a exclusão, um membro sem nenhuma permissão cairia em `/config` em vez de `/sem-acesso`. Antes de a rota existir (Etapa 5), isso ainda geraria um laço de redirecionamento.

- [x] **Step 3: verificar.** `npm run frontend:typecheck`: PASS. Conferência no roteiro manual, item 11.

**Verificação da Etapa 1:** `npm run permissions:test`, `npm run db:typecheck`, `npm run db:check`, `npm run backend:typecheck` e os testes acima. Entregar ao Revisor.

---

## Etapa 2: API `GET/PATCH /company-settings` (esforço medium)

### Tarefa 2.1: esquema e serviço

**Files:**
- Create: `backend/src/companies/company-settings.schemas.ts`
- Create: `backend/src/companies/company-settings.service.ts`
- Test: `backend/tests/company-settings.test.ts` (novo bloco)

- [ ] **Step 1: escrever os testes que falham (T1 a T4)**

Acrescente ao `company-settings.test.ts`:

```ts
import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { DatabaseService } from '../src/database/database.module.js';
import { CompanySettingsService } from '../src/companies/company-settings.service.js';
import { PermissionDeniedException } from '../src/permissions/actor.js';
import { updateCompanySettingsSchema } from '../src/companies/company-settings.schemas.js';

const service = () => new CompanySettingsService({ db: env.db } as unknown as DatabaseService);

describe('GET/PATCH /company-settings (T1 a T4)', () => {
  it('T1: GET sem linha traz padrões, versão 1, canEdit e contexto', async () => {
    const fresh = await createWorld(env.db);
    const view = await service().get(fresh.company, fresh.owner);
    expect(view).toEqual({ companyId: fresh.company, version: 1, settings: { cancelSaleOnNfseCancel: false, accountantXmlAutoSend: true, crmStatusAutomation: true },
      canEdit: { cancelSaleOnNfseCancel: true, accountantXmlAutoSend: true, crmStatusAutomation: true }, context: { accountingEmailConfigured: false } });
    const reader = await seedMember(env.db, { accountId: fresh.actor.accountId, companyId: fresh.company }, 'COLLABORATOR', ['sales.access']);
    expect((await service().get(fresh.company, reader)).canEdit).toEqual({ cancelSaleOnNfseCancel: false, accountantXmlAutoSend: false, crmStatusAutomation: false });
  });

  it('T2: sem finance.reverse o campo é negado e nada é gravado; o titular grava com versão 2', async () => {
    const fresh = await createWorld(env.db);
    const member = await seedMember(env.db, { accountId: fresh.actor.accountId, companyId: fresh.company }, 'MANAGER', ['sales.access', 'sales.nfse_cancel', 'sales.delete', 'finance.access']);
    await expect(service().update(fresh.company, member, { expectedVersion: 1, cancelSaleOnNfseCancel: true })).rejects.toBeInstanceOf(PermissionDeniedException);
    expect(await env.db.select().from(s.companySettings).where(eq(s.companySettings.companyId, fresh.company))).toHaveLength(0);
    const saved = await service().update(fresh.company, fresh.owner, { expectedVersion: 1, cancelSaleOnNfseCancel: true });
    expect(saved).toMatchObject({ version: 2, settings: { cancelSaleOnNfseCancel: true, accountantXmlAutoSend: true, crmStatusAutomation: true } });
    const [row] = await env.db.select().from(s.companySettings).where(eq(s.companySettings.companyId, fresh.company));
    expect(row.updatedByUserId).toBe(fresh.owner);
  });

  it('T3: versão antiga dá 409; dois PATCH simultâneos com a mesma versão: um 200 e um 409', async () => {
    const fresh = await createWorld(env.db);
    const results = await Promise.allSettled([
      service().update(fresh.company, fresh.owner, { expectedVersion: 1, accountantXmlAutoSend: false }),
      service().update(fresh.company, fresh.owner, { expectedVersion: 1, crmStatusAutomation: false }),
    ]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find(r => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(ConflictException);
    expect((rejected.reason as ConflictException).getResponse()).toMatchObject({ code: 'COMPANY_SETTINGS_CHANGED' });
  });

  it('PATCH sem mudança devolve o atual sem subir a versão', async () => {
    const fresh = await createWorld(env.db);
    const first = await service().update(fresh.company, fresh.owner, { expectedVersion: 1, accountantXmlAutoSend: false });
    const same = await service().update(fresh.company, fresh.owner, { expectedVersion: first.version, accountantXmlAutoSend: false });
    expect(same.version).toBe(first.version);
  });

  it('T4: esquema strict recusa campo desconhecido e corpo sem chave', () => {
    expect(updateCompanySettingsSchema.safeParse({ expectedVersion: 1, outro: true }).success).toBe(false);
    expect(updateCompanySettingsSchema.safeParse({ expectedVersion: 1 }).success).toBe(false);
    expect(updateCompanySettingsSchema.safeParse({ expectedVersion: 0, crmStatusAutomation: true }).success).toBe(false);
    expect(updateCompanySettingsSchema.safeParse({ expectedVersion: 1, crmStatusAutomation: 'sim' }).success).toBe(false);
  });

  it('T4: usuário de outra conta não acessa', async () => {
    const outsider = await createWorld(env.db);
    await expect(service().get(world.company, outsider.owner)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
```

- [ ] **Step 2: rodar e ver falhar**

Run: `npm test -w backend -- tests/company-settings.test.ts`
Expected: FAIL (módulos do serviço e do esquema não existem).

- [ ] **Step 3: implementar o esquema**

```ts
import { z } from 'zod';

/** PATCH /company-settings (Spec Configurações §6): ao menos uma chave além da versão. */
export const updateCompanySettingsSchema = z.strictObject({
  expectedVersion: z.number().int().positive(),
  cancelSaleOnNfseCancel: z.boolean().optional(),
  accountantXmlAutoSend: z.boolean().optional(),
  crmStatusAutomation: z.boolean().optional(),
}).refine(value => Object.keys(value).some(key => key !== 'expectedVersion'), 'Informe ao menos uma configuração');
export type UpdateCompanySettingsInput = z.output<typeof updateCompanySettingsSchema>;
```

- [ ] **Step 4: implementar o serviço**

```ts
import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { companies, companySettings } from '@gestaonf/database/schema';
import { DatabaseService } from '../database/database.module.js';
import { assertPolicy } from '../permissions/actor.js';
import { requireMembershipPolicy } from '../permissions/permission-resolver.js';
import { SETTING_KEYS, SETTING_PERMISSIONS, canEditSettings, readCompanySettings, type CompanySettingsValues, type SettingKey } from './company-settings.js';
import type { UpdateCompanySettingsInput } from './company-settings.schemas.js';

type Db = DatabaseService['db'] | Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

@Injectable()
export class CompanySettingsService {
  private readonly logger = new Logger(CompanySettingsService.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async get(companyId: string, userId: string) {
    const { actor } = await requireMembershipPolicy(this.database.db, userId, companyId, { kind: 'member' }, 'GET /company-settings');
    return this.view(this.database.db, companyId, canEditSettings(actor));
  }

  async update(companyId: string, userId: string, input: UpdateCompanySettingsInput) {
    const { expectedVersion, ...patch } = input;
    const fields = SETTING_KEYS.filter(key => patch[key] !== undefined);
    const result = await this.database.db.transaction(async tx => {
      const { actor } = await requireMembershipPolicy(tx, userId, companyId, { kind: 'member' }, 'PATCH /company-settings');
      for (const key of fields) assertPolicy(actor, { kind: 'all', keys: SETTING_PERMISSIONS[key] }, 'PATCH /company-settings');
      await tx.insert(companySettings).values({ companyId }).onConflictDoNothing();
      const [old] = await tx.select().from(companySettings).where(eq(companySettings.companyId, companyId)).for('update').limit(1);
      if (old.version !== expectedVersion) throw new ConflictException({ code: 'COMPANY_SETTINGS_CHANGED', message: 'As configurações foram alteradas por outra pessoa. Recarregue e tente novamente.' });
      const changes = Object.fromEntries(fields.filter(key => old[key] !== patch[key]).map(key => [key, { before: old[key], after: patch[key] }])) as Partial<Record<SettingKey, { before: boolean; after: boolean }>>;
      if (Object.keys(changes).length) {
        const values = Object.fromEntries(Object.entries(changes).map(([key, change]) => [key, change!.after])) as Partial<CompanySettingsValues>;
        await tx.update(companySettings).set({ ...values, version: old.version + 1, updatedByUserId: userId, updatedAt: new Date() }).where(eq(companySettings.companyId, companyId));
      }
      return { view: await this.view(tx, companyId, canEditSettings(actor)), changes };
    });
    if (Object.keys(result.changes).length) this.logger.log({ event: 'company_settings_updated', companyId, userId, changes: result.changes });
    return result.view;
  }

  private async view(db: Db, companyId: string, canEdit: CompanySettingsValues) {
    const { version, ...settings } = await readCompanySettings(db, companyId);
    const [company] = await db.select({ accountingEmail: companies.accountingEmail }).from(companies).where(eq(companies.id, companyId)).limit(1);
    return { companyId, version, settings, canEdit, context: { accountingEmailConfigured: !!company?.accountingEmail } };
  }
}
```

Observação: `requireMembershipPolicy` já lança `ForbiddenException('Sem acesso à empresa')` para quem não é membro. Se o tipo `AccountDb` não aceitar `tx`, use o mesmo cast já usado em outros serviços que passam a transação para `requireMembershipPolicy` (procure com `Select-String -Path backend\src\**\*.ts -Pattern 'requireMembershipPolicy\(tx'`).

- [ ] **Step 5: rodar e ver passar**

Run: `npm test -w backend -- tests/company-settings.test.ts`
Expected: PASS.

### Tarefa 2.2: controller e módulo

**Files:**
- Create: `backend/src/companies/company-settings.controller.ts`
- Modify: `backend/src/companies/companies.module.ts:10` (acrescentar controller, provider e export)

- [ ] **Step 1: implementar o controller** (mesmo padrão de `companies.controller.ts:26-39`)

```ts
import { Body, Controller, Get, Inject, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AccessGuard, CompanyGuard, type RequestContext } from '../auth/access.guard.js';
import { AnyMember } from '../permissions/permission.decorators.js';
import { parseInput } from '../common/validate.js';
import { CompanySettingsService } from './company-settings.service.js';
import { updateCompanySettingsSchema } from './company-settings.schemas.js';

@ApiTags('Configurações')
@ApiBearerAuth()
@UseGuards(AccessGuard)
@Controller('company-settings')
export class CompanySettingsController {
  constructor(@Inject(CompanySettingsService) private readonly settings: CompanySettingsService) {}

  @Get()
  @AnyMember()
  @UseGuards(CompanyGuard)
  @ApiHeader({ name: 'X-Company-Id', required: true })
  get(@Req() request: RequestContext) { return this.settings.get(request.companyId!, request.userId!); }

  @Patch()
  @AnyMember()
  @UseGuards(CompanyGuard)
  @ApiHeader({ name: 'X-Company-Id', required: true })
  @ApiOperation({ summary: 'Altera as automações da empresa; a permissão é conferida por campo' })
  @ApiBody({ schema: z.toJSONSchema(updateCompanySettingsSchema, { io: 'input' }) as Record<string, unknown> })
  update(@Req() request: RequestContext, @Body() body: unknown) {
    return this.settings.update(request.companyId!, request.userId!, parseInput(updateCompanySettingsSchema, body));
  }
}
```

- [ ] **Step 2: registrar no módulo**

Em `companies.module.ts`: `controllers: [CompaniesController, CompanyLogoController, CompanySettingsController]`, `providers: [..., CompanySettingsService]` e `exports: [..., CompanySettingsService]`.

- [ ] **Step 3: verificar**

Run: `npm run backend:typecheck` e `npm test -w backend -- tests/company-settings.test.ts`
Expected: PASS. Se `z.toJSONSchema` reclamar do `.refine`, siga o mesmo padrão de `updateMeetingSettingsSchema` (`meetings.controller.ts:52`), que também usa `refine`.

### Tarefa 2.3: testes faltantes da Spec: Nero com a chave do CRM desligada (T6, critério 8) e campos antigos recusados (§6, critério 9)

**Files:**
- Test: `backend/tests/nero-crm-tools.test.ts` (novo `it` no `describe('criar_reuniao')`, depois da linha ~256)
- Test: `backend/tests/company-settings.test.ts` (novo `describe`)

Os dois blocos testam comportamento que as Tarefas 1.4 e 2.1 já implementaram, por isso devem passar logo de início. Para provar que o teste mede o que deve, desfaça a regra temporariamente e veja o teste falhar. Exemplo: na Tarefa 1.4, volte a ignorar a chave em `meetings.service.ts:122`. Depois restaure a regra, sem `git restore`, e veja o teste passar.

- [ ] **Step 1: Nero com a automação desligada** (em `nero-crm-tools.test.ts`)

```ts
  it('T6 (Nero): com a automação dos status do CRM desligada, o resumo não promete Qualificada e a chave de confirmação registra qualifica:n', async () => {
    const setAutomation = (value: boolean) => f.db.insert(s.companySettings).values({ companyId: f.seed.companyId, crmStatusAutomation: value })
      .onConflictDoUpdate({ target: s.companySettings.companyId, set: { crmStatusAutomation: value } });
    await setAutomation(false);
    try {
      const helena = await f.lead('Helena Duarte', { phone: '11955551111', serviceId: f.service.id });
      const ctx = await f.neroContext();
      const result = proposed(await one(ctx, 'criar_reuniao', { lead: helena.leadId, data: '2041-02-05', inicio: '10:00', duracao_minutos: 60 }));
      expect(result.summary).not.toContain('passará para Qualificada');
      const [action] = await f.db.select().from(s.assistantActions).where(eq(s.assistantActions.id, result.actionId));
      expect((action.arguments as { operationConfirmationKeys?: (string | null)[] }).operationConfirmationKeys?.[0]).toContain('|qualifica:n|');
      expect(await nero.actions.confirm(result.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
      const [deal] = await f.db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, String(helena.opportunityId)));
      expect(deal.commercialStatus).toBe('NEW');
    } finally {
      // A empresa é compartilhada pelo arquivo: os demais testes contam com a automação ligada (padrão).
      await setAutomation(true);
    }
  });
```

Se o `assistantActions.id` ou o `result.actionId` tiverem outro nome nesse arquivo, use os nomes que `nero.actions.confirm(result.actionId, ctx)` já usa (linha ~249). O formato da chave vem de `meeting-operations.ts:155` (`negociacao:...|qualifica:s|n|...`).

- [ ] **Step 2: campos antigos devolvem 400** (em `company-settings.test.ts`)

```ts
import { BadRequestException } from '@nestjs/common';
import { parseInput } from '../src/common/validate.js';
import { updateMeetingSettingsSchema } from '../src/crm/meeting.schemas.js';
import { proposalSettingsSchema } from '../src/crm/proposal.schemas.js';

describe('campos de automação removidos das preferências do CRM (Spec §6, D6, critério 9)', () => {
  it('Agenda: qualifyOpportunityOnMeeting é recusado; os campos restantes continuam aceitos', () => {
    expect(() => parseInput(updateMeetingSettingsSchema, { expectedVersion: 1, qualifyOpportunityOnMeeting: true })).toThrow(BadRequestException);
    expect(() => parseInput(updateMeetingSettingsSchema, { expectedVersion: 1, qualifyOpportunityOnMeeting: false, conflictPolicy: 'WARN' })).toThrow(BadRequestException);
    expect(parseInput(updateMeetingSettingsSchema, { expectedVersion: 1, conflictPolicy: 'ALLOW' })).toMatchObject({ conflictPolicy: 'ALLOW' });
  });
  it('Propostas: winOpportunityOnProposalConversion é recusado; proposalSentStageId continua aceito', () => {
    expect(() => parseInput(proposalSettingsSchema, { expectedVersion: 1, winOpportunityOnProposalConversion: true })).toThrow(BadRequestException);
    expect(parseInput(proposalSettingsSchema, { expectedVersion: 1, proposalSentStageId: null })).toMatchObject({ proposalSentStageId: null });
  });
});
```

`parseInput` (`backend/src/common/validate.js`) é a mesma função que os controllers usam (`meetings.controller.ts:53`). Por isso `BadRequestException` aqui é o 400 da API. Se `parseInput` lançar outra classe de 400, use a classe real que ele lança.

- [ ] **Step 3: rodar** (em `backend/`)

Run: `npx vitest run tests/nero-crm-tools.test.ts` e `npx vitest run tests/company-settings.test.ts`
Expected: PASS.

**Verificação da Etapa 2:** `npm run backend:typecheck` e, em `backend/`, `npx vitest run tests/company-settings.test.ts` e `npx vitest run tests/nero-crm-tools.test.ts`. Entregar ao Revisor.

---

## Etapa 3: chave do envio automático de XML (esforço medium)

### Tarefa 3.1: filtrar e reconferir a chave na automação (RF2.1 a RF2.4, T8)

**Files:**
- Modify: `backend/src/fiscal/accountant-xml-delivery.service.ts` (consulta de candidatas ~linha 129-136 e `processAutomatic` ~linha 168-171). **Arquivo com trabalho do Nero XMLs no working tree: edição pontual.**
- Modify: `backend/src/jobs/accountant-xml-worker.service.ts:4` (comentário)
- Test: `backend/tests/accountant-xml-automation.test.ts` (novo `describe`)

- [ ] **Step 1: escrever os testes que falham**

No fim de `accountant-xml-automation.test.ts`:

```ts
describe('chave do envio automático (Spec Configurações RF2, T8)', () => {
  const setAutoSend = (companyId: string, value: boolean) => env.db.insert(s.companySettings).values({ companyId, accountantXmlAutoSend: value })
    .onConflictDoUpdate({ target: s.companySettings.companyId, set: { accountantXmlAutoSend: value } });

  it('desligada: nenhuma linha, nem EMPTY; religada no dia 2, envia', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: NOV });
    await setAutoSend(world.company, false);
    await automation(env.db).runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, world.company)).toHaveLength(0);
    await setAutoSend(world.company, true);
    await automation(env.db).runMonthlyAutomation(DAY2);
    expect(await automatic(env.db, world.company)).toEqual([expect.objectContaining({ period: '2026-11-01', status: 'QUEUED' })]);
  });

  it('desligada entre a seleção e a trava: SKIPPED, sem linha', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: NOV });
    const service = automation(env.db);
    const target = service as unknown as { claimAutomatic: (...args: unknown[]) => Promise<boolean> };
    const original = target.claimAutomatic.bind(service);
    vi.spyOn(target, 'claimAutomatic').mockImplementation(async (...args) => { await setAutoSend(world.company, false); return original(...args); });
    await service.runMonthlyAutomation(DAY1_0600);
    expect(await automatic(env.db, world.company)).toHaveLength(0);
  });

  it('o envio manual não depende da chave', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: NOV });
    await setAutoSend(world.company, false);
    const view = await automation(env.db).sendManual(world.company, world.owner, randomUUID(), { year: 2026, month: 11 });
    expect(view.status).toBe('QUEUED');
  });
});
```

(Se `productionWorld` reaproveitar empresas entre testes, cada teste já cria uma nova com `productionWorld`; confira. Se `sendManual` exigir outras variáveis de e-mail, use `automation(env.db, PRODUCTION_EMAIL_ENV)` como os testes vizinhos.)

- [ ] **Step 2: rodar e ver falhar**

Run: `npm test -w backend -- tests/accountant-xml-automation.test.ts`
Expected: FAIL nos dois primeiros (a chave ainda não é considerada).

- [ ] **Step 3: implementar**

Na consulta de candidatas, depois de `where c.accounting_email is not null and ${companyAvailable(sql`c.id`)}`:

```ts
        and not exists (select 1 from company_settings s where s.company_id = c.id and not s.accountant_xml_auto_send)
```

Em `processAutomatic`, logo depois de `if (!(await this.claimAutomatic(tx, c))) return 'SKIPPED';`:

```ts
        // Chave desligada entre a seleção e a trava (Spec Configurações RF2.2).
        if (!(await readCompanySettings(tx, c.companyId)).accountantXmlAutoSend) return 'SKIPPED';
```

Import: `import { readCompanySettings } from '../companies/company-settings.js';`

No comentário de `accountant-xml-worker.service.ts:4`, acrescente: "Empresas com a chave `accountantXmlAutoSend` desligada ficam de fora."

- [ ] **Step 4: rodar e ver passar**

Run: `npm test -w backend -- tests/accountant-xml-automation.test.ts`, `npm test -w backend -- tests/accountant-xml-delivery.test.ts`, `npm run backend:typecheck`
Expected: PASS.

**Verificação da Etapa 3:** os três comandos acima. Entregar ao Revisor.

---

## Etapa 4: cancelamento da NFS-e cancela a venda (esforço high)

Toda a etapa usa um arquivo de teste novo, `backend/tests/nfse-sale-auto-cancel.test.ts`, criado na Tarefa 4.1 e ampliado nas seguintes. Os cenários sobem o fluxo real (emissão e cancelamento contra a SEFIN simulada por `sefinStub`) em homologação, que é o padrão de `createWorld` (T17).

**Lacuna da Spec resolvida neste Plan (informar ao Revisor):** `SalesService.cancelInTx` (`sales.service.ts:600-601`) chama `saleFiscalState` e recusa quando `canCancelSale` é falso. Com o D12, o próprio efeito pendente conta como `inProgress`, e o job seria barrado pela própria nota. Por isso `cancelInTx` ganha o parâmetro opcional `options: { ignoreSaleEffectOf?: string } = {}`, repassado a `saleFiscalState` (Tarefa 4.2). Os demais chamadores não mudam.

### Tarefa 4.1: retrato da chave e permissão condicional no pedido de cancelamento (RF1.1, RF1.2, D9, D17; T9, T19)

**Files:**
- Modify: `backend/src/fiscal/nfse.schemas.ts:11`
- Modify: `backend/src/fiscal/nfse-document-actions.service.ts:23-26` (`publicEvent`) e `:33-58` (`requestCancellation`)
- Modify: `backend/tests/nfse-production.test.ts:254,330,347,509` (acrescentar `cancelSale: false`)
- Modify: `backend/tests/nfse-fixtures.ts` (helpers `setCompanySetting` e `cancelNote`)
- Create: `backend/tests/nfse-sale-auto-cancel.test.ts`

- [ ] **Step 1: helpers de teste em `nfse-fixtures.ts`** (no fim do arquivo)

```ts
/** Liga ou desliga uma chave de `company_settings` sem passar pela API (Spec Configurações). */
export async function setCompanySetting(db: TestDb, companyId: string, values: Partial<{ cancelSaleOnNfseCancel: boolean; accountantXmlAutoSend: boolean; crmStatusAutomation: boolean }>) {
  await db.insert(s.companySettings).values({ companyId, ...values }).onConflictDoUpdate({ target: s.companySettings.companyId, set: values });
}

/** Pede o cancelamento com o retrato informado e processa o evento contra a SEFIN simulada. */
export async function cancelNote(services: ReturnType<typeof fiscalServices>, world: World, documentId: string, cancelSale: boolean, userId = world.owner) {
  const event = await services.actions.requestCancellation(world.company, userId, documentId, randomUUID(), { reasonCode: '1', reasonText: 'Erro de digitação no valor', cancelSale });
  const outcome = await services.events.process(world.company, event.id);
  if (outcome !== 'DONE') throw new Error(`Evento de cancelamento não registrado: ${outcome}`);
  return event;
}
```

- [ ] **Step 2: escrever os testes que falham**

```ts
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { NFSE_CANCEL_SALE_PERMISSION_MESSAGE } from '@gestaonf/permissions';
import { seedMember } from './helpers/crm-test-env.js';
import { cancelNote, createConfirmedSale, createIsolatedDatabase, createWorld, emitAndAuthorize, fiscalServices, preserveFiscalEnv, sefinStub, setCompanySetting, type SefinRequest, type TestDb, type World } from './nfse-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let db: TestDb;
let restoreEnv: () => void;
beforeAll(async () => { env = await createIsolatedDatabase('nfse_sale_cancel'); db = env.db; });
afterAll(async () => { await env?.drop(); });
beforeEach(() => { restoreEnv = preserveFiscalEnv(); });
afterEach(() => { restoreEnv(); vi.restoreAllMocks(); });

/** Empresa com uma venda confirmada e uma NFS-e autorizada em homologação. */
async function authorizedSale(options: { cancelSale: boolean; lines?: Array<{ serviceId: string; amount: string }> }) {
  const world = await createWorld(db);
  await setCompanySetting(db, world.company, { cancelSaleOnNfseCancel: options.cancelSale });
  const sale = await createConfirmedSale(db, world, options.lines);
  const calls: SefinRequest[] = [];
  const services = fiscalServices(db, world, sefinStub(calls));
  const { document } = await emitAndAuthorize(services, world, sale.id);
  return { world, sale, services, document: document! };
}
const cancelInput = (cancelSale: boolean) => ({ reasonCode: '1' as const, reasonText: 'Erro de digitação no valor', cancelSale });
const errorOf = (promise: Promise<unknown>) => promise.then(() => { throw new Error('esperava erro'); }, (error: unknown) => error);

describe('pedido de cancelamento: retrato e permissão (T9, T19)', () => {
  it('T9: retrato diferente da configuração dá 409 e nada é gravado; igual grava cancel_sale', async () => {
    const { world, services, document } = await authorizedSale({ cancelSale: true });
    const error = await errorOf(services.actions.requestCancellation(world.company, world.owner, document.id, randomUUID(), cancelInput(false)));
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({ code: 'SALE_CANCEL_SETTING_CHANGED', message: 'A opção "Cancelar nota cancela venda" foi alterada. Revise o aviso e confirme novamente.' });
    expect(await db.select().from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.documentId, document.id))).toHaveLength(0);
    const event = await services.actions.requestCancellation(world.company, world.owner, document.id, randomUUID(), cancelInput(true));
    expect(event).toMatchObject({ cancelSale: true, saleEffect: null, saleEffectAt: null });
  });

  it('T9: replay com a mesma chave devolve o evento mesmo se a chave mudou depois; outro retrato com a mesma chave é recusado', async () => {
    const { world, services, document } = await authorizedSale({ cancelSale: false });
    const key = randomUUID();
    const first = await services.actions.requestCancellation(world.company, world.owner, document.id, key, cancelInput(false));
    await setCompanySetting(db, world.company, { cancelSaleOnNfseCancel: true });
    expect((await services.actions.requestCancellation(world.company, world.owner, document.id, key, cancelInput(false))).id).toBe(first.id);
    expect(await errorOf(services.actions.requestCancellation(world.company, world.owner, document.id, key, cancelInput(true)))).toBeInstanceOf(ConflictException);
  });

  it('T19: chave ligada e membro sem sales.delete/finance.reverse: 403 com a mensagem do D17; o 409 do retrato vem antes', async () => {
    const { world, services, document } = await authorizedSale({ cancelSale: true });
    const member = await seedMember(db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['sales.access', 'sales.nfse_cancel']);
    const conflict = await errorOf(services.actions.requestCancellation(world.company, member, document.id, randomUUID(), cancelInput(false)));
    expect((conflict as ConflictException).getResponse()).toMatchObject({ code: 'SALE_CANCEL_SETTING_CHANGED' });
    const denied = await errorOf(services.actions.requestCancellation(world.company, member, document.id, randomUUID(), cancelInput(true)));
    expect(denied).toBeInstanceOf(ForbiddenException);
    expect((denied as ForbiddenException).getResponse()).toEqual({ statusCode: 403, code: 'NFSE_CANCEL_SALE_PERMISSION_REQUIRED', message: NFSE_CANCEL_SALE_PERMISSION_MESSAGE });
    expect(await db.select().from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.documentId, document.id))).toHaveLength(0);
  });

  it('T19: com a chave desligada, o mesmo membro cancela só a nota', async () => {
    const { world, services, document } = await authorizedSale({ cancelSale: false });
    const member = await seedMember(db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['sales.access', 'sales.nfse_cancel']);
    const event = await services.actions.requestCancellation(world.company, member, document.id, randomUUID(), cancelInput(false));
    expect(event.cancelSale).toBe(false);
  });
});
```

- [ ] **Step 3: rodar e ver falhar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts`
Expected: FAIL (`cancelSale` é recusado pelo esquema strict e não é gravado).

- [ ] **Step 4: implementar**

`nfse.schemas.ts:11`:

```ts
export const nfseCancelSchema = z.strictObject({ reasonCode: z.enum(['1', '2', '9']), reasonText: z.string().trim().min(15).max(255), cancelSale: z.boolean() });
```

`publicEvent` ganha os três campos:

```ts
  status: event.status, lastError: event.lastError, sequenceNumber: event.sequenceNumber, processedAt: event.processedAt, createdAt: event.createdAt,
  cancelSale: event.cancelSale, saleEffect: event.saleEffect, saleEffectAt: event.saleEffectAt,
```

Em `requestCancellation`:

```ts
    const requestHash = hash(JSON.stringify({ documentId, reasonCode: input.reasonCode, reasonText, cancelSale: input.cancelSale }));
```

Dentro da transação, logo depois do bloco `if (sameKey) {...}` e antes de conferir `context.document.status`:

```ts
      // Retrato da chave (Spec Configurações D9): o usuário confirmou o aviso que viu; se a chave mudou, ele revisa antes.
      const settings = await readCompanySettings(tx, companyId);
      if (settings.cancelSaleOnNfseCancel !== input.cancelSale) throw new ConflictException({ code: 'SALE_CANCEL_SETTING_CHANGED', message: 'A opção "Cancelar nota cancela venda" foi alterada. Revise o aviso e confirme novamente.' });
      // D17: com a chave ligada, cancelar a nota também exclui a venda e estorna os recebimentos.
      if (input.cancelSale) {
        const actor = await resolveActor(tx, userId, companyId);
        if (!actor || !can(actor, 'sales.delete') || !can(actor, 'finance.reverse')) {
          throw new ForbiddenException({ statusCode: 403, code: 'NFSE_CANCEL_SALE_PERMISSION_REQUIRED', message: NFSE_CANCEL_SALE_PERMISSION_MESSAGE });
        }
      }
```

No `insert` do evento, acrescente `cancelSale: input.cancelSale` aos valores. Imports novos: `ForbiddenException` de `@nestjs/common`, `NFSE_CANCEL_SALE_PERMISSION_MESSAGE` de `@gestaonf/permissions`, `readCompanySettings` de `../companies/company-settings.js`, `resolveActor` de `../permissions/permission-resolver.js` e `can` de `../permissions/actor.js`. Se `resolveActor` não aceitar `tx` no tipo `AccountDb`, use `tx as never`, como já é feito para `requireMembershipPolicy` em outros serviços.

Nas quatro chamadas de `requestCancellation` em `nfse-production.test.ts` (linhas ~254, ~330, ~347 e ~509), acrescente `cancelSale: false` ao objeto do motivo.

- [ ] **Step 5: rodar e ver passar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts` e `npm test -w backend -- tests/nfse-production.test.ts`
Expected: PASS.

### Tarefa 4.2: efeito pendente bloqueia a venda; o job ignora o próprio evento (D12; T16)

**Files:**
- Modify: `backend/src/fiscal/sale-fiscal-state.ts:33-39`
- Modify: `backend/src/sales/sales.service.ts:594-601` (`cancelInTx` repassa a opção) e `:578` (`lockSaleAndProposalInTx` deixa de ser `private`)
- Test: `backend/tests/nfse-sale-auto-cancel.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
import { saleFiscalState } from '../src/fiscal/sale-fiscal-state.js';

describe('efeito pendente (D12, T16)', () => {
  it('REGISTERED com cancel_sale e sem marcador conta como em andamento, exceto para o próprio job', async () => {
    const { world, sale, services, document } = await authorizedSale({ cancelSale: true });
    const event = await cancelNote(services, world, document.id, true);
    expect((await saleFiscalState(db, world.company, sale.id)).inProgress).toBe(true);
    expect((await saleFiscalState(db, world.company, sale.id, { ignoreSaleEffectOf: event.id })).inProgress).toBe(false);
    const blocked = await errorOf(salesService(db).cancel(world.company, sale.id, world.owner, sale.version, 'Teste manual'));
    expect(blocked).toBeInstanceOf(ConflictException);
    await db.update(s.nfseDocumentEvents).set({ saleEffect: 'KEPT_NOT_CONFIRMED', saleEffectAt: new Date() }).where(eq(s.nfseDocumentEvents.id, event.id));
    expect((await saleFiscalState(db, world.company, sale.id)).inProgress).toBe(false);
  });

  it('cancelamento com a chave desligada não deixa nada pendente', async () => {
    const { world, sale, services, document } = await authorizedSale({ cancelSale: false });
    await cancelNote(services, world, document.id, false);
    expect((await saleFiscalState(db, world.company, sale.id)).inProgress).toBe(false);
  });
});
```

Acrescente `salesService` ao import de `./nfse-fixtures.js`. Atenção: o primeiro teste ainda não tem o outbox nem o job (Tarefas 4.3 e 4.4); ele só lê o estado.

- [ ] **Step 2: rodar e ver falhar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts -t "efeito pendente"`
Expected: FAIL (`inProgress` é falso com o evento REGISTERED).

- [ ] **Step 3: implementar `saleFiscalState`**

```ts
export async function saleFiscalState(db: Db, companyId: string, saleId: string, options: { ignoreSaleEffectOf?: string } = {}): Promise<SaleFiscalState> {
```

e a consulta de eventos:

```ts
  // Em andamento: evento a caminho da SEFIN ou cancelamento registrado cujo efeito na venda ainda não foi aplicado (Spec Configurações D12).
  const pendingSaleEffect = and(eq(nfseDocumentEvents.status, 'REGISTERED'), eq(nfseDocumentEvents.cancelSale, true), isNull(nfseDocumentEvents.saleEffect),
    options.ignoreSaleEffectOf ? ne(nfseDocumentEvents.id, options.ignoreSaleEffectOf) : undefined);
  const events = documents.length ? await db.select({ id: nfseDocumentEvents.id }).from(nfseDocumentEvents)
    .where(and(eq(nfseDocumentEvents.companyId, companyId), inArray(nfseDocumentEvents.documentId, documents.map(d => d.id)),
      or(inArray(nfseDocumentEvents.status, [...EVENT_IN_PROGRESS]), pendingSaleEffect))) : [];
```

Imports do drizzle: `isNull`, `ne`, `or`. O `lockReason` existente para `inProgress` continua valendo (mesma mensagem de "solicitação fiscal em andamento").

- [ ] **Step 4: repassar a opção em `cancelInTx` e expor a trava**

```ts
  /** Fluxos que alteram proposta e venda sempre travam a proposta primeiro. */
  async lockSaleAndProposalInTx(tx: SalesTx, companyId: string, id: string) {
```

```ts
  async cancelInTx(tx: SalesTx, companyId: string, id: string, userId: string, expectedVersion: number, reason: string,
    options: { ignoreSaleEffectOf?: string } = {}): Promise<{ crm: SaleCanceledCrmEffect | null }> {
    ...
    const fiscalState = await saleFiscalState(tx, companyId, id, options);
```

- [ ] **Step 5: rodar e ver passar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts`, `npm test -w backend -- tests/nfse-production.test.ts` e `npm run backend:typecheck`
Expected: PASS.

### Tarefa 4.3: outbox `nfse.sale_cancel` no registro do cancelamento (D10; T10)

**Files:**
- Modify: `backend/src/fiscal/nfse-event-processor.service.ts:138-151` (`register`)
- Test: `backend/tests/nfse-sale-auto-cancel.test.ts`

- [ ] **Step 1: escrever o teste que falha**

```ts
const saleCancelJobs = (eventId: string) => db.select().from(s.integrationOutbox).where(and(eq(s.integrationOutbox.topic, 'nfse.sale_cancel'), eq(s.integrationOutbox.aggregateId, eventId)));

describe('outbox do efeito na venda (D10, T10)', () => {
  it('só nasce quando o cancelamento é registrado, uma única vez, mesmo com reprocessamento', async () => {
    const { world, services, document } = await authorizedSale({ cancelSale: true });
    const event = await services.actions.requestCancellation(world.company, world.owner, document.id, randomUUID(), cancelInput(true));
    expect(await saleCancelJobs(event.id)).toHaveLength(0);
    expect(await services.events.process(world.company, event.id)).toBe('DONE');
    expect(await services.events.process(world.company, event.id)).toBe('DONE');
    expect(await saleCancelJobs(event.id)).toEqual([expect.objectContaining({ state: 'PENDING', payload: { companyId: world.company, eventId: event.id } })]);
  });

  it('com o retrato desligado não há job', async () => {
    const { world, services, document } = await authorizedSale({ cancelSale: false });
    const event = await cancelNote(services, world, document.id, false);
    expect(await saleCancelJobs(event.id)).toHaveLength(0);
  });
});
```

(Se o segundo `process` de um evento já REGISTERED devolver outro resultado que não `'DONE'`, ajuste a asserção para o valor atual, sem mudar o processador: o que importa é a contagem de jobs.)

- [ ] **Step 2: rodar e ver falhar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts -t "outbox do efeito"`
Expected: FAIL (nenhum job criado).

- [ ] **Step 3: implementar** em `register()`, dentro da transação, depois do `update` de `nfseDocuments` e antes do `insert` em `nfseEvents`:

```ts
      // Efeito na venda em transação própria (Spec Configurações D10). O retorno antecipado acima evita job duplicado.
      if (event.cancelSale) await tx.insert(integrationOutbox).values({ topic: 'nfse.sale_cancel', aggregateId: event.id, payload: { companyId: event.companyId, eventId: event.id } });
```

Import: `integrationOutbox` de `@gestaonf/database/schema`, se ainda não estiver importado.

- [ ] **Step 4: rodar e ver passar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts`
Expected: PASS.

### Tarefa 4.4: serviço que aplica o efeito na venda (RF1.3 a RF1.7, D10, D11, D13, D15, D16; T11 a T15, T17)

**Files:**
- Create: `backend/src/sales/sale-nfse-cancellation.service.ts`
- Modify: `backend/src/sales/sales.module.ts:10` (provider e export)
- Modify: `backend/tests/nfse-fixtures.ts` (helpers `paymentsService` e `saleCancellationService`)
- Test: `backend/tests/nfse-sale-auto-cancel.test.ts`

- [ ] **Step 1: helpers em `nfse-fixtures.ts`**

```ts
import { SalesPaymentsService } from '../src/sales/sales-payments.service.js';
import { SaleNfseCancellationService } from '../src/sales/sale-nfse-cancellation.service.js';

export function paymentsService(db: TestDb) {
  return new SalesPaymentsService({ db } as unknown as DatabaseService, salesService(db));
}
export function saleCancellationService(db: TestDb) {
  return new SaleNfseCancellationService({ db } as unknown as DatabaseService, salesService(db), paymentsService(db));
}
```

- [ ] **Step 2: escrever os testes que falham** (apoio do bloco)

```ts
import { inArray, sql } from 'drizzle-orm';
import { COMPETENCE, paymentsService, previewAndEmit, saleCancellationService, seedEmission } from './nfse-fixtures.js';
import { SalesService } from '../src/sales/sales.service.js';

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const receivablesOf = async (saleId: string) => (await db.select({ id: s.receivables.id }).from(s.receivables).where(eq(s.receivables.saleId, saleId))).map(r => r.id);
const reversals = (receivableIds: string[]) => db.select().from(s.receivableMovements).where(and(inArray(s.receivableMovements.receivableId, receivableIds), eq(s.receivableMovements.kind, 'REVERSAL')));
const netReceived = async (saleId: string) => {
  const [row] = await db.execute<{ net: string }>(sql`select coalesce(sum(case when m.kind = 'RECEIPT' then m.amount else -m.amount end), 0)::text as net
    from receivable_movements m join receivables r on r.id = m.receivable_id where r.sale_id = ${saleId}`);
  return Number(row.net);
};
const eventRow = async (id: string) => (await db.select().from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.id, id)))[0];
const saleRow = async (id: string) => (await db.select().from(s.sales).where(eq(s.sales.id, id)))[0];
const effectLogs = (saleId: string) => db.select({ action: s.nfseEvents.action, message: s.nfseEvents.message }).from(s.nfseEvents)
  .innerJoin(s.nfseEmissionRequests, eq(s.nfseEmissionRequests.id, s.nfseEvents.emissionId))
  .where(and(eq(s.nfseEmissionRequests.saleId, saleId), inArray(s.nfseEvents.action, ['SALE_AUTO_CANCELED', 'SALE_AUTO_CANCEL_SKIPPED'])))
  .orderBy(s.nfseEvents.createdAt);

async function receive(world: World, saleId: string, installmentId: string, amount: string) {
  const key = randomUUID();
  await paymentsService(db).receipt(world.company, saleId, installmentId, world.owner, key, { amount, paymentMethod: 'PIX', receivedOn: COMPETENCE });
  return (await db.select().from(s.receivableMovements).where(eq(s.receivableMovements.idempotencyKey, key)))[0];
}

/** Venda confirmada em duas parcelas, com a nota autorizada. */
async function twoInstallmentSale() {
  const world = await createWorld(db);
  await setCompanySetting(db, world.company, { cancelSaleOnNfseCancel: true });
  const sales = salesService(db);
  const draft = await sales.create(world.actor, randomUUID(), { customerId: world.customer.id, soldOn: COMPETENCE,
    items: [{ serviceId: world.service.id, quantity: '1.0000', unitPrice: '100.00', discountAmount: '0.00' }],
    installments: [{ paymentMethod: 'PIX', amount: '50.00', dueOn: '2027-12-05' }, { paymentMethod: 'PIX', amount: '50.00', dueOn: '2028-01-05' }] }, 'test:two-installments');
  await sales.confirm(world.actor, draft.id, { expectedVersion: draft.version, initialReceipts: [] }, 'test:two-installments');
  const sale = await sales.get(world.company, draft.id);
  const services = fiscalServices(db, world, sefinStub([]));
  const { document } = await emitAndAuthorize(services, world, sale.id);
  return { world, sale, services, document: document! };
}
```

(Se `nfseEvents` não tiver `createdAt`, ordene pela coluna de data que a tabela tiver. Se as parcelas de `SalesService.get` (`sales.service.ts:288-336`) expuserem o id com outro nome, ajuste `sale.installments[n].id`.)

Testes do bloco:

```ts
describe('efeito na venda (T11 a T15, T17)', () => {
  it('T11/T17: estorna só os recebimentos sem estorno, cancela a venda e registra o efeito (homologação)', async () => {
    const { world, sale, services, document } = await twoInstallmentSale();
    const [first, second] = sale.installments;
    const r1 = await receive(world, sale.id, first.id, '20.00');
    const r2 = await receive(world, sale.id, second.id, '30.00');
    const r3 = await receive(world, sale.id, first.id, '10.00');
    await paymentsService(db).reverse(world.company, sale.id, r3.id, world.owner, randomUUID(), 'Estorno manual');
    const event = await cancelNote(services, world, document.id, true);
    expect(await saleCancellationService(db).apply(world.company, event.id)).toBe('DONE');

    const auto = (await reversals(await receivablesOf(sale.id))).filter(m => m.reference === `NFS-e ${document.number} cancelada`);
    expect(auto.map(m => [m.reversesMovementId, m.amount, m.effectiveOn, m.createdByUserId]).sort()).toEqual(
      [[r1.id, '20.00', today(), world.owner], [r2.id, '30.00', today(), world.owner]].sort());
    expect(await netReceived(sale.id)).toBe(0);
    expect(await saleRow(sale.id)).toMatchObject({ status: 'CANCELED', version: sale.version + 1 });
    const [history] = await db.select().from(s.saleStatusHistory).where(and(eq(s.saleStatusHistory.saleId, sale.id), eq(s.saleStatusHistory.toStatus, 'CANCELED')));
    expect(history).toMatchObject({ reason: `Cancelamento automático: NFS-e ${document.number} cancelada.`, actorUserId: world.owner });
    expect(await eventRow(event.id)).toMatchObject({ saleEffect: 'SALE_CANCELED', saleEffectAt: expect.any(Date) });
    expect(await effectLogs(sale.id)).toEqual([{ action: 'SALE_AUTO_CANCELED', message: `Venda #${sale.orderCode} cancelada automaticamente após o cancelamento da NFS-e ${document.number}. 2 recebimento(s) estornado(s).` }]);
  });

  it('T11: sem recebimentos, a mensagem diz que não havia o que estornar', async () => {
    const { world, sale, services, document } = await authorizedSale({ cancelSale: true });
    const event = await cancelNote(services, world, document.id, true);
    await saleCancellationService(db).apply(world.company, event.id);
    expect((await effectLogs(sale.id))[0].message).toBe(`Venda #${sale.orderCode} cancelada automaticamente após o cancelamento da NFS-e ${document.number}. Nenhum recebimento a estornar.`);
  });

  it('T12: duas notas; a primeira mantém a venda sem estorno, a última cancela e estorna tudo', async () => {
    const world = await createWorld(db);
    await setCompanySetting(db, world.company, { cancelSaleOnNfseCancel: true });
    const sale = await createConfirmedSale(db, world, [{ serviceId: world.service.id, amount: '60.00' }, { serviceId: world.secondService.id, amount: '40.00' }]);
    const services = fiscalServices(db, world, sefinStub([]));
    const emission = await previewAndEmit(services, world, sale.id);
    const dpsRows = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id));
    expect(dpsRows).toHaveLength(2);
    for (const dps of dpsRows) expect(await services.processor.process(world.company, dps.id)).toBe('DONE');
    const [noteA, noteB] = await db.select().from(s.nfseDocuments).where(inArray(s.nfseDocuments.dpsId, dpsRows.map(d => d.id)));
    const r1 = await receive(world, sale.id, sale.installments[0].id, '25.00');

    const first = await cancelNote(services, world, noteA.id, true);
    await saleCancellationService(db).apply(world.company, first.id);
    expect(await eventRow(first.id)).toMatchObject({ saleEffect: 'KEPT_ACTIVE_NOTES' });
    expect(await saleRow(sale.id)).toMatchObject({ status: 'CONFIRMED' });
    expect(await reversals(await receivablesOf(sale.id))).toHaveLength(0);
    expect((await effectLogs(sale.id)).at(-1)?.message).toBe(`Venda #${sale.orderCode} mantida: ainda há NFS-e autorizada para ela.`);

    const last = await cancelNote(services, world, noteB.id, true);
    await saleCancellationService(db).apply(world.company, last.id);
    expect(await eventRow(last.id)).toMatchObject({ saleEffect: 'SALE_CANCELED' });
    expect((await reversals(await receivablesOf(sale.id))).map(m => m.reversesMovementId)).toEqual([r1.id]);
  });

  it('T12: outro processo fiscal em andamento mantém a venda de forma definitiva', async () => {
    const { world, sale, services, document } = await authorizedSale({ cancelSale: true });
    const event = await cancelNote(services, world, document.id, true);
    await seedEmission(db, world, sale, { dpsStatus: 'READY', number: 90 });
    const cancellation = saleCancellationService(db);
    await cancellation.apply(world.company, event.id);
    expect(await eventRow(event.id)).toMatchObject({ saleEffect: 'KEPT_IN_PROGRESS' });
    expect((await effectLogs(sale.id)).at(-1)?.message).toBe(`Venda #${sale.orderCode} mantida: há outra solicitação fiscal em andamento para ela.`);
    await db.update(s.nfseDps).set({ status: 'REJECTED' }).where(and(eq(s.nfseDps.sourceSaleId, sale.id), eq(s.nfseDps.status, 'READY')));
    await cancellation.apply(world.company, event.id);
    expect(await saleRow(sale.id)).toMatchObject({ status: 'CONFIRMED' });
  });

  it('venda já cancelada ou não confirmada: efeito registrado sem mexer na venda', async () => {
    const canceled = await authorizedSale({ cancelSale: true });
    const e1 = await cancelNote(canceled.services, canceled.world, canceled.document.id, true);
    await db.update(s.sales).set({ status: 'CANCELED', canceledAt: new Date() }).where(eq(s.sales.id, canceled.sale.id));
    await saleCancellationService(db).apply(canceled.world.company, e1.id);
    expect(await eventRow(e1.id)).toMatchObject({ saleEffect: 'SALE_ALREADY_CANCELED' });
    expect((await effectLogs(canceled.sale.id)).at(-1)?.message).toBe(`Venda #${canceled.sale.orderCode} já estava cancelada.`);
    const draft = await authorizedSale({ cancelSale: true });
    const e2 = await cancelNote(draft.services, draft.world, draft.document.id, true);
    await db.update(s.sales).set({ status: 'DRAFT' }).where(eq(s.sales.id, draft.sale.id));
    await saleCancellationService(db).apply(draft.world.company, e2.id);
    expect(await eventRow(e2.id)).toMatchObject({ saleEffect: 'KEPT_NOT_CONFIRMED' });
    expect((await effectLogs(draft.sale.id)).at(-1)?.message).toBe(`Venda #${draft.sale.orderCode} mantida: ela não está confirmada.`);
  });

  it('T13: duas execuções, em sequência e em paralelo, geram um único conjunto de estornos e um único histórico', async () => {
    const { world, sale, services, document } = await authorizedSale({ cancelSale: true });
    await receive(world, sale.id, sale.installments[0].id, '40.00');
    const event = await cancelNote(services, world, document.id, true);
    await Promise.all([saleCancellationService(db).apply(world.company, event.id), saleCancellationService(db).apply(world.company, event.id)]);
    await saleCancellationService(db).apply(world.company, event.id);
    expect(await reversals(await receivablesOf(sale.id))).toHaveLength(1);
    expect(await db.select().from(s.saleStatusHistory).where(and(eq(s.saleStatusHistory.saleId, sale.id), eq(s.saleStatusHistory.toStatus, 'CANCELED')))).toHaveLength(1);
    expect(await effectLogs(sale.id)).toHaveLength(1);
  });

  it('T14: recebimento em paralelo com o job nunca deixa recebido líquido numa venda cancelada', async () => {
    const { world, sale, services, document } = await authorizedSale({ cancelSale: true });
    const event = await cancelNote(services, world, document.id, true);
    await Promise.allSettled([
      paymentsService(db).receipt(world.company, sale.id, sale.installments[0].id, world.owner, randomUUID(), { amount: '30.00', paymentMethod: 'PIX', receivedOn: COMPETENCE }),
      saleCancellationService(db).apply(world.company, event.id),
    ]);
    expect(await saleRow(sale.id)).toMatchObject({ status: 'CANCELED' });
    expect(await netReceived(sale.id)).toBe(0);
  });

  it('T15: o job cancela pela mesma rotina do cancelamento manual, que decide a reversão do CRM', async () => {
    const { world, sale, services, document } = await authorizedSale({ cancelSale: true });
    const event = await cancelNote(services, world, document.id, true);
    const spy = vi.spyOn(SalesService.prototype, 'cancelInTx');
    await saleCancellationService(db).apply(world.company, event.id);
    expect(spy).toHaveBeenCalledWith(expect.anything(), world.company, sale.id, world.owner, sale.version, `Cancelamento automático: NFS-e ${document.number} cancelada.`, { ignoreSaleEffectOf: event.id });
  });
});
```

Sobre T15: a reversão da negociação para QUALIFIED depende da chave do CRM e fica em `cancelInTx` → `revertProposalConversionInTx` (Tarefa 1.4, provada por T6 em `company-settings.test.ts` e pela suíte de `crm-status-automation`). Aqui se prova que o job usa a mesma rotina, sem duplicar a regra. A versão ponta a ponta (proposta → venda → nota → cancelamento) está no roteiro manual, item 7.

Sobre T11 "sai do Financeiro" e "o relatório mostra Estorno": a saída da venda CANCELED das contas a receber e as linhas de estorno do relatório são regras já existentes, alimentadas pelos mesmos dados que o teste confere (status da venda e movimentos REVERSAL). A conferência visual está no roteiro manual, item 6.

- [ ] **Step 3: rodar e ver falhar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts -t "efeito na venda"`
Expected: FAIL (o módulo `sale-nfse-cancellation.service.js` não existe).

- [ ] **Step 4: implementar o serviço** (`backend/src/sales/sale-nfse-cancellation.service.ts`)

```ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, asc, eq, isNull, notExists } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { nfseDocumentEvents, nfseDocuments, nfseDps, nfseEvents, receivableMovements, receivables, sales } from '@gestaonf/database/schema';
import { DatabaseService } from '../database/database.module.js';
import { saleFiscalState } from '../fiscal/sale-fiscal-state.js';
import { SalesPaymentsService } from './sales-payments.service.js';
import { SalesService, type SalesTx } from './sales.service.js';

export type SaleEffect = 'SALE_CANCELED' | 'SALE_ALREADY_CANCELED' | 'KEPT_NOT_CONFIRMED' | 'KEPT_IN_PROGRESS' | 'KEPT_ACTIVE_NOTES';

/** Texto do histórico da emissão (Spec Configurações RF1.7). */
export function saleEffectMessage(effect: SaleEffect, orderCode: string, number: string, reversed: number) {
  switch (effect) {
    case 'SALE_CANCELED': return `Venda #${orderCode} cancelada automaticamente após o cancelamento da NFS-e ${number}. ${reversed ? `${reversed} recebimento(s) estornado(s).` : 'Nenhum recebimento a estornar.'}`;
    case 'KEPT_ACTIVE_NOTES': return `Venda #${orderCode} mantida: ainda há NFS-e autorizada para ela.`;
    case 'KEPT_IN_PROGRESS': return `Venda #${orderCode} mantida: há outra solicitação fiscal em andamento para ela.`;
    case 'KEPT_NOT_CONFIRMED': return `Venda #${orderCode} mantida: ela não está confirmada.`;
    case 'SALE_ALREADY_CANCELED': return `Venda #${orderCode} já estava cancelada.`;
  }
}

/**
 * Aplica, em transação própria, o efeito de um cancelamento de NFS-e registrado com a opção "Cancelar nota cancela venda".
 * Travas: proposta → venda → contas a receber (reverseInTx) → negociação (cancelInTx) → evento (marcador, por último).
 * Idempotente pelo marcador `sale_effect`. O autor é quem pediu o cancelamento (D15); a permissão foi conferida no pedido.
 */
@Injectable()
export class SaleNfseCancellationService {
  private readonly logger = new Logger(SaleNfseCancellationService.name);
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SalesService) private readonly sales: SalesService,
    @Inject(SalesPaymentsService) private readonly payments: SalesPaymentsService,
  ) {}

  async apply(companyId: string, eventId: string): Promise<'DONE'> {
    const result = await this.database.db.transaction(tx => this.applyInTx(tx, companyId, eventId));
    if (result) this.logger.log({ event: 'nfse_sale_auto_cancel', companyId, eventId, ...result });
    return 'DONE';
  }

  private async applyInTx(tx: SalesTx, companyId: string, eventId: string) {
    const [row] = await tx.select({ event: nfseDocumentEvents, document: nfseDocuments, dps: nfseDps }).from(nfseDocumentEvents)
      .innerJoin(nfseDocuments, and(eq(nfseDocuments.companyId, companyId), eq(nfseDocuments.id, nfseDocumentEvents.documentId)))
      .innerJoin(nfseDps, and(eq(nfseDps.companyId, companyId), eq(nfseDps.id, nfseDocuments.dpsId)))
      .where(and(eq(nfseDocumentEvents.companyId, companyId), eq(nfseDocumentEvents.id, eventId))).limit(1);
    if (!row || !row.event.cancelSale || row.event.status !== 'REGISTERED' || row.document.status !== 'CANCELLED' || !row.dps.sourceSaleId) {
      this.logger.warn({ event: 'nfse_sale_auto_cancel_ignored', companyId, eventId });
      return null;
    }
    if (row.event.saleEffect) return null;
    const saleId = row.dps.sourceSaleId;
    const { sale } = await this.sales.lockSaleAndProposalInTx(tx, companyId, saleId);
    // Relido sob a trava da venda: duas execuções do mesmo evento se serializam aqui.
    const [current] = await tx.select({ saleEffect: nfseDocumentEvents.saleEffect }).from(nfseDocumentEvents).where(eq(nfseDocumentEvents.id, eventId)).limit(1);
    if (current.saleEffect) return null;

    const effect = await this.decide(tx, companyId, sale, eventId);
    const requesterId = row.event.createdByUserId;
    let reversed = 0;
    if (effect === 'SALE_CANCELED') {
      for (const movement of await this.unreversedReceipts(tx, companyId, saleId)) {
        await this.payments.reverseInTx(tx, companyId, saleId, movement.id, requesterId, randomUUID(), `NFS-e ${row.document.number} cancelada`);
        reversed += 1;
      }
      await this.sales.cancelInTx(tx, companyId, saleId, requesterId, sale.version, `Cancelamento automático: NFS-e ${row.document.number} cancelada.`, { ignoreSaleEffectOf: eventId });
    }
    const [marked] = await tx.update(nfseDocumentEvents).set({ saleEffect: effect, saleEffectAt: new Date(), updatedAt: new Date() })
      .where(and(eq(nfseDocumentEvents.id, eventId), isNull(nfseDocumentEvents.saleEffect))).returning({ id: nfseDocumentEvents.id });
    if (!marked) throw new Error('O efeito na venda já foi registrado por outra execução.');
    if (row.dps.emissionId) await tx.insert(nfseEvents).values({ companyId, emissionId: row.dps.emissionId, dpsId: row.dps.id, actorUserId: requesterId,
      action: effect === 'SALE_CANCELED' ? 'SALE_AUTO_CANCELED' : 'SALE_AUTO_CANCEL_SKIPPED', message: saleEffectMessage(effect, sale.orderCode, row.document.number, reversed) });
    return { saleId, effect, reversed };
  }

  /** Ordem do RF1.4. Cada nota é tratada sozinha; nunca há estorno parcial (D13). */
  private async decide(tx: SalesTx, companyId: string, sale: typeof sales.$inferSelect, eventId: string): Promise<SaleEffect> {
    if (sale.status === 'CANCELED') return 'SALE_ALREADY_CANCELED';
    if (sale.status !== 'CONFIRMED') return 'KEPT_NOT_CONFIRMED';
    const state = await saleFiscalState(tx, companyId, sale.id, { ignoreSaleEffectOf: eventId });
    if (state.inProgress) return 'KEPT_IN_PROGRESS';
    if (state.activeDocuments.length) return 'KEPT_ACTIVE_NOTES';
    return 'SALE_CANCELED';
  }

  private unreversedReceipts(tx: SalesTx, companyId: string, saleId: string) {
    const reversal = alias(receivableMovements, 'reversal');
    return tx.select({ id: receivableMovements.id }).from(receivableMovements)
      .innerJoin(receivables, and(eq(receivables.companyId, companyId), eq(receivables.id, receivableMovements.receivableId)))
      .where(and(eq(receivableMovements.companyId, companyId), eq(receivables.saleId, saleId), eq(receivableMovements.kind, 'RECEIPT'),
        notExists(tx.select({ id: reversal.id }).from(reversal).where(eq(reversal.reversesMovementId, receivableMovements.id)))))
      .orderBy(asc(receivableMovements.recordedAt), asc(receivableMovements.id));
  }
}
```

Pontos de atenção:
- A releitura do marcador **não** usa `FOR UPDATE`. A trava do evento vem por último, no `UPDATE ... WHERE sale_effect IS NULL`, para respeitar a ordem de travas da Spec. A trava da venda já serializa duas execuções do mesmo evento.
- `reverseInTx` exige a venda CONFIRMED; por isso os estornos vêm antes de `cancelInTx`. `reverseInTx` não muda a versão da venda, então `sale.version` continua válido.
- Não acrescente checagem de permissão aqui (D15).
- Se a versão do drizzle não aceitar o `select` com tabelas inteiras (`{ event: nfseDocumentEvents, ... }`), liste as colunas usadas.

- [ ] **Step 5: registrar no módulo**

`sales.module.ts`: `providers: [SalesService, SalesPaymentsService, SaleNfseCancellationService]` e `exports: [SalesService, SalesPaymentsService, SaleNfseCancellationService]`.

- [ ] **Step 6: rodar e ver passar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts` e `npm run backend:typecheck`
Expected: PASS.

### Tarefa 4.5: worker, retentativa sem FAILED e alerta (RF1.8; T18)

**Files:**
- Modify: `backend/src/jobs/nfse-worker.service.ts:13` (tipo `OperatorAlert`), `:32` (construtor), `:47-84` (`scanAlerts`), `:88` (tópicos), `:96-98` (despacho), `:109-111` (catch)
- Modify: `backend/src/jobs/worker.module.ts:27` (importar `SalesModule`)
- Modify: `backend/tests/nfse-production.test.ts` (as três construções de `NfseWorkerService`, ~linhas 670, 1008 e 1033)
- Test: `backend/tests/nfse-sale-auto-cancel.test.ts`

- [ ] **Step 1: escrever o teste que falha** (banco próprio, porque `dispatchOne` pega o job mais antigo de qualquer empresa)

```ts
import { NfseWorkerService } from '../src/jobs/nfse-worker.service.js';

describe('worker do efeito na venda (RF1.8, T18)', () => {
  let isolated: Awaited<ReturnType<typeof createIsolatedDatabase>>;
  beforeAll(async () => { isolated = await createIsolatedDatabase('nfse_sale_worker'); });
  afterAll(async () => { await isolated?.drop(); });

  it('erro vira nova tentativa sem FAILED; parado por 30 min gera SALE_EFFECT_STUCK; depois conclui', async () => {
    const wdb = isolated.db;
    const world = await createWorld(wdb);
    await setCompanySetting(wdb, world.company, { cancelSaleOnNfseCancel: true });
    const sale = await createConfirmedSale(wdb, world);
    const services = fiscalServices(wdb, world, sefinStub([]));
    const { document } = await emitAndAuthorize(services, world, sale.id);
    const event = await cancelNote(services, world, document!.id, true);
    await wdb.update(s.integrationOutbox).set({ state: 'COMPLETED', completedAt: new Date() }).where(inArray(s.integrationOutbox.topic, ['nfse.process', 'nfse.event', 'nfse.archive']));
    await wdb.update(s.integrationOutbox).set({ attempts: 8 }).where(eq(s.integrationOutbox.topic, 'nfse.sale_cancel'));
    const cancellation = saleCancellationService(wdb);
    const failing = vi.spyOn(cancellation, 'apply').mockRejectedValue(new Error('falha simulada'));
    const worker = new NfseWorkerService(services.database, services.processor, services.events, cancellation);

    await worker.dispatchOne();
    const [job] = await wdb.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.topic, 'nfse.sale_cancel'));
    expect(job).toMatchObject({ state: 'PENDING', attempts: 9, lastError: 'Efeito na venda pendente. Nova tentativa automática.' });
    expect(job.availableAt.getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);

    const [registered] = await wdb.select().from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.id, event.id));
    const alerts = await worker.scanAlerts(new Date(registered.processedAt!.getTime() + 31 * 60_000));
    expect(alerts).toContainEqual({ event: 'nfse_operator_alert', condition: 'SALE_EFFECT_STUCK', resourceType: 'nfse_document_event', resourceId: event.id, companyId: world.company });

    failing.mockRestore();
    await wdb.update(s.integrationOutbox).set({ availableAt: new Date(0) }).where(eq(s.integrationOutbox.id, job.id));
    await worker.dispatchOne();
    expect((await wdb.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.id, job.id)))[0].state).toBe('COMPLETED');
    expect((await wdb.select().from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.id, event.id)))[0].saleEffect).toBe('SALE_CANCELED');
  });
});
```

(Se o `processedAt` do evento simulado estiver no futuro em relação ao relógio do teste, o `scanAlerts` continua correto porque usa `processedAt + 31 min`.)

- [ ] **Step 2: rodar e ver falhar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts -t "worker do efeito"`
Expected: FAIL (o tópico não é despachado e o alerta não existe).

- [ ] **Step 3: implementar o worker**

```ts
  condition: 'DPS_UNKNOWN_EXHAUSTED' | 'DPS_STALE' | 'EVENT_STALE' | 'OUTBOX_FAILED' | 'SALE_EFFECT_STUCK';
```

```ts
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService, @Inject(NfseProcessorService) private readonly processor: NfseProcessorService,
    @Inject(NfseEventProcessorService) private readonly events: NfseEventProcessorService,
    @Inject(SaleNfseCancellationService) private readonly saleCancellation: SaleNfseCancellationService) {}
```

Em `scanAlerts`, uma sexta consulta no `Promise.all`, com literais no predicado para usar o índice parcial `nfse_document_events_sale_effect_pending_idx` (mesmo motivo do comentário existente sobre `statusIn`):

```ts
      db.select({ id: nfseDocumentEvents.id, companyId: nfseDocumentEvents.companyId }).from(nfseDocumentEvents)
        .where(and(sql`${nfseDocumentEvents.cancelSale}`, statusIn(nfseDocumentEvents.status, ['REGISTERED']), isNull(nfseDocumentEvents.saleEffect), lt(nfseDocumentEvents.processedAt, cutoff)))
        .limit(ALERT_SCAN_LIMIT),
```

A desestruturação passa a ser `const [exhausted, staleDps, staleEvents, failed, discardable, stuckSaleEffects] = await Promise.all([...])` e `found` ganha:

```ts
      ...stuckSaleEffects.map(alert('SALE_EFFECT_STUCK', 'nfse_document_event')),
```

Em `dispatchOne`, os tópicos passam a ser `['nfse.process', 'nfse.archive', 'nfse.event', 'nfse.sale_cancel']`, e o despacho:

```ts
      const result = job.topic === 'nfse.sale_cancel' ? await this.saleCancellation.apply(companyId, String(job.payload.eventId ?? ''))
        : job.topic === 'nfse.archive' ? (await this.processor.archive(companyId, String(job.payload.documentId ?? '')), 'DONE')
        : job.topic === 'nfse.event' ? await this.events.process(companyId, String(job.payload.eventId ?? ''))
        : await this.processor.process(companyId, String(job.payload.dpsId ?? ''));
```

O `catch`:

```ts
    } catch {
      // O efeito na venda nunca vai para FAILED (RF1.8): espera crescente até 15 min; o alerta SALE_EFFECT_STUCK avisa o operador.
      const saleEffect = job.topic === 'nfse.sale_cancel';
      await this.database.db.update(integrationOutbox).set(saleEffect
        ? { state: 'PENDING', availableAt: new Date(Date.now() + Math.min(900000, 15000 * 2 ** Math.min(job.attempts, 6))), lastError: 'Efeito na venda pendente. Nova tentativa automática.' }
        : { state: job.attempts < 8 ? 'PENDING' : 'FAILED', availableAt: new Date(Date.now() + 60000), lastError: 'Processamento fiscal pendente. Consulte o recurso fiscal.' }).where(eq(integrationOutbox.id, job.id));
    }
```

Import: `SaleNfseCancellationService` de `../sales/sale-nfse-cancellation.service.js`. Em `worker.module.ts`, acrescente `SalesModule` (de `../sales/sales.module.js`) aos `imports`. O `CompaniesModule`, já importado, carrega o `AuthModule`; o `SalesModule` não traz dependência nova ao processo do worker.

Em `nfse-production.test.ts`, nas três construções: `new NfseWorkerService(services.database, services.processor, services.events, saleCancellationService(<banco do bloco>))`, usando a variável de banco do próprio bloco (`wdb` ou `db`). Acrescente `saleCancellationService` ao import de `./nfse-fixtures.js`.

- [ ] **Step 4: rodar e ver passar**

Run: `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts`, `npm test -w backend -- tests/nfse-production.test.ts` e `npm run backend:typecheck`
Expected: PASS.

**Verificação da Etapa 4:** `npm run backend:typecheck`, `npm test -w backend -- tests/nfse-sale-auto-cancel.test.ts`, `npm test -w backend -- tests/nfse-production.test.ts`, `npm test -w backend -- tests/crm-status-automation.test.ts` e `npm run backend:test` (a suíte inteira, porque `saleFiscalState` e `cancelInTx` são compartilhados). Entregar ao Revisor com `effort: high`.

---

## Etapa 5: frontend base: cliente da API, switch compartilhado, `/config` e engrenagem (esforço medium)

O frontend não tem testes automatizados de componente nem pasta `e2e` (o `playwright.config.ts` aponta para `./e2e`, que não existe). A verificação de cada tarefa é `npm run frontend:typecheck`, `npm run frontend:build` e os itens do roteiro manual indicados.

### Tarefa 5.1: tipos e métodos no cliente da API

**Files:**
- Modify: `frontend/src/api/client.ts` (tipos perto de `:306`; métodos no objeto `api`)
- Modify: `frontend/src/api/nfse.types.ts:10` (`NfseCancellation`) e `:19` (`NfseCancelInput`)

- [ ] **Step 1: tipos** (depois de `ProposalSettings`)

```ts
export type CompanySettingsValues = { cancelSaleOnNfseCancel: boolean; accountantXmlAutoSend: boolean; crmStatusAutomation: boolean };
/** GET/PATCH /company-settings (Spec Configurações §6). */
export type CompanySettings = { companyId: string; version: number; settings: CompanySettingsValues; canEdit: CompanySettingsValues; context: { accountingEmailConfigured: boolean } };
```

- [ ] **Step 2: métodos** (perto de `proposalSettings`)

```ts
  companySettings: (companyId: string) => request<CompanySettings>('/company-settings', {}, { companyId }),
  updateCompanySettings: (companyId: string, input: { expectedVersion: number } & Partial<CompanySettingsValues>) =>
    request<CompanySettings>('/company-settings', { method: 'PATCH', body: json(input) }, { companyId }),
```

- [ ] **Step 3: tipos da NFS-e**

Em `nfse.types.ts`, `NfseCancelInput` ganha `cancelSale: boolean`, e `NfseCancellation` ganha `cancelSale: boolean; saleEffect: string | null; saleEffectAt: string | null`.

- [ ] **Step 4: verificar**

Run: `npm run frontend:typecheck`
Expected: FAIL apenas em `NfseActionForm.tsx` (falta `cancelSale` no envio), corrigido na Tarefa 6.1. Se preferir manter o typecheck verde entre as tarefas, mande provisoriamente `cancelSale: false` em `NfseActionForm.tsx:33` e anote que a Tarefa 6.1 substitui. Nenhum outro erro é esperado.

### Tarefa 5.2: switch compartilhado (regra de três)

**Files:**
- Create: `frontend/src/components/switch.css`
- Modify: `frontend/src/features/customers/customer-form.css:12-63` (remover o estilo do `input`; manter o do `label`)
- Modify: `frontend/src/features/customers/CustomerForm.tsx:193`
- Modify: `frontend/src/features/finance/FinanceManualEntryDialog.tsx:42`

- [ ] **Step 1: criar `switch.css`**

```css
/* Switch nativo: <input type="checkbox" role="switch" className="switch">. Único estilo do projeto (Spec Configurações §10). */
.switch {
  appearance: none;
  display: inline-grid;
  align-items: center;
  flex: none;
  width: 32px;
  height: 18px;
  margin: 0;
  padding: 2px;
  border: 1px solid var(--muted);
  border-radius: 20px;
  background: var(--surface);
  cursor: pointer;
}
.switch::before {
  content: '';
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--muted);
}
.switch:checked { border-color: var(--primary); background: var(--primary); }
.switch:checked::before { transform: translateX(14px); background: var(--surface); }
.switch:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.switch:disabled { cursor: default; opacity: .6; }
/* Só transform (composite) e cores; sem animação para quem pede movimento reduzido. */
@media (prefers-reduced-motion: no-preference) {
  .switch, .switch::before { transition: transform 120ms cubic-bezier(.2, 0, 0, 1), background-color 120ms cubic-bezier(.2, 0, 0, 1), border-color 120ms cubic-bezier(.2, 0, 0, 1); }
}
```

(O deslocamento passa de `justify-self: end` para `translateX(14px)`: 32 − 2×2 de padding − 2×1 de borda − 12 do botão = 14 px. O visual final é o mesmo.)

- [ ] **Step 2: migrar os dois usos**

`CustomerForm.tsx:193`: `<input form="customer-form" type="checkbox" role="switch" className="switch" disabled={saving} {...form.register('isSupplier')} />` e `import '../../components/switch.css';`.

`FinanceManualEntryDialog.tsx:42`: `<input type="checkbox" role="switch" className="switch" checked={checked} ...` e `import '../../components/switch.css';`.

Em `customer-form.css`, apague os blocos `.customer-form__supplier-switch > input`, `> input::before`, `> input:checked`, `> input:checked::before`, `> input:focus-visible` e `> input:disabled` (linhas ~23-63). O bloco do `label` (`.customer-form__supplier-switch`) fica.

- [ ] **Step 3: verificar**

Run: `npm run frontend:typecheck` e `npm run frontend:build`
Expected: PASS. Conferência visual no roteiro manual, item 10.

### Tarefa 5.3: página `/config`

**Files:**
- Create: `frontend/src/features/settings/SettingsPage.tsx`
- Create: `frontend/src/features/settings/settings.css`
- Modify: `frontend/src/main.tsx:17-35` (lazy), `:59` (título), `:76` (render), `:82-105` (rota)

- [ ] **Step 1: escrever a página**

```tsx
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, LoaderCircle } from 'lucide-react';
import { canOpenScreen, PERMISSION_DENIED_MESSAGE } from '@gestaonf/permissions';
import { api, ApiError, type CompanySettingsValues, type User } from '../../api/client';
import { ActionToast, type ActionNotice } from '../../components/ActionToast';
import { CompanyFilter } from '../../components/CompanyFilter';
import { useCompanyFilter } from '../../components/company-filter';
import { WorkspaceLayout } from '../../components/WorkspaceLayout';
import { permissionView } from '../permissions/usePermissions';
import '../../components/switch.css';
import './settings.css';

type SettingKey = keyof CompanySettingsValues;

/** Textos da Spec Configurações §11.1. */
const SETTINGS: Array<{ key: SettingKey; card: string; label: string; description: string }> = [
  { key: 'cancelSaleOnNfseCancel', card: 'Vendas e notas fiscais', label: 'Cancelar nota cancela venda',
    description: 'Quando a SEFIN confirmar o cancelamento da última NFS-e ativa de um pedido, o pedido é cancelado e os recebimentos dele são estornados com o motivo "NFS-e (número) cancelada". Vale para homologação e produção.' },
  { key: 'accountantXmlAutoSend', card: 'Fiscal', label: 'Envio automático de XML ao contador',
    description: 'Todo mês, entre os dias 1 e 5, a partir das 6h, os XMLs das NFS-e de produção autorizadas no mês anterior são enviados ao e-mail da contabilidade. Mês sem notas não gera envio.' },
  { key: 'crmStatusAutomation', card: 'CRM', label: 'Automação dos status do CRM',
    description: 'Agendar uma reunião leva a negociação Novo lead, Em contato, Perdido ou Desqualificado para Qualificado. Confirmar o pedido de uma proposta leva a negociação para Ganho. Se esse pedido for cancelado, a negociação volta para Qualificado quando o ganho foi automático.' },
];

/** Tela /config: automações por empresa. Qualquer membro abre; cada opção exige a sua permissão (D14). */
export function SettingsPage({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const companies = useQuery({ queryKey: ['companies'], queryFn: api.companies });
  const companyFilter = useCompanyFilter(user.id, 'settings', companies.data, 'single');
  const companyId = companyFilter.scope.kind === 'single' ? companyFilter.scope.companyId : '';
  const canOpenCompany = !!companyId && canOpenScreen(permissionView(companies.data, companyId).viewer, 'company');
  const [notice, setNotice] = useState<ActionNotice | null>(null);
  const logout = useMutation({ mutationFn: api.logout, onSuccess: () => { queryClient.clear(); window.location.assign('/Clientes'); } });
  // Mesmo padrão da XmlDeliveryPage: o aviso sai sozinho depois da duração.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.duration ?? 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return <WorkspaceLayout user={user} companies={companies.data} operationCompanyId={companyId} supportCompanyId={companyId || undefined}
    onLogout={() => logout.mutate()} loggingOut={logout.isPending} className="settings-workspace">
    <main id="workspace-main" className="settings-page" tabIndex={-1}>
      <header className="settings-page__header">
        <div>
          <h1 className="settings-page__title">Configurações</h1>
          <p className="settings-page__lead">Automações da empresa. Cada opção vale só para a empresa selecionada.</p>
        </div>
        <div className="settings-page__company"><CompanyFilter mode="single" companies={companies.data ?? []} value={companyFilter.filterSelection} onChange={companyFilter.setSelection} disabled={!companies.data?.length} /></div>
      </header>
      {companyFilter.announcement && <p role="status">{companyFilter.announcement}</p>}
      {companies.isError && <p className="settings-alert" role="alert"><AlertCircle size={17} aria-hidden="true" />Não foi possível carregar as empresas. <button type="button" onClick={() => companies.refetch()}>Tentar novamente</button></p>}
      {companyFilter.revalidationBlocked && <p className="settings-alert" role="alert"><AlertCircle size={17} aria-hidden="true" />Não foi possível validar o acesso das empresas. <button type="button" onClick={companyFilter.retryScope}>Tentar novamente</button></p>}
      {companyId && <SettingsForm key={companyId} companyId={companyId} canOpenCompany={canOpenCompany} onNotice={setNotice} />}
    </main>
    <ActionToast notice={notice} />
  </WorkspaceLayout>;
}

/** Uma mutação para os três switches; sem atualização otimista: o switch muda quando a resposta chega. */
function SettingsForm({ companyId, canOpenCompany, onNotice }: { companyId: string; canOpenCompany: boolean; onNotice: (notice: ActionNotice) => void }) {
  const queryClient = useQueryClient();
  const queryKey = ['company-settings', companyId];
  const settings = useQuery({ queryKey, queryFn: () => api.companySettings(companyId) });
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: (change: Partial<CompanySettingsValues>) => api.updateCompanySettings(companyId, { expectedVersion: settings.data!.version, ...change }),
    onMutate: () => setError(''),
    onSuccess: data => { queryClient.setQueryData(queryKey, data); onNotice({ id: Date.now(), title: 'Configuração salva.', tone: 'success', duration: 4000 }); },
    onError: cause => {
      if (cause instanceof ApiError && cause.code === 'COMPANY_SETTINGS_CHANGED') {
        void queryClient.invalidateQueries({ queryKey });
        setError('As configurações foram alteradas por outra pessoa. Os valores atuais foram carregados.');
        return;
      }
      setError('Não foi possível salvar a configuração. Tente novamente.');
    },
  });

  if (settings.isPending) return <p className="settings-status" role="status">Carregando configurações...</p>;
  if (settings.isError) return <p className="settings-alert" role="alert"><AlertCircle size={17} aria-hidden="true" />Não foi possível carregar as configurações. <button type="button" onClick={() => settings.refetch()}>Tentar novamente</button></p>;
  const data = settings.data;
  return <div className="settings-cards">
    {error && <p className="settings-alert" role="alert"><AlertCircle size={17} aria-hidden="true" />{error}</p>}
    {SETTINGS.map(item => <section key={item.key} className="settings-card" aria-labelledby={`settings-${item.key}-card`}>
      <h2 id={`settings-${item.key}-card`}>{item.card}</h2>
      <SettingSwitch id={`settings-${item.key}`} label={item.label} description={item.description} checked={data.settings[item.key]} canEdit={data.canEdit[item.key]}
        busy={save.isPending} saving={save.isPending && save.variables?.[item.key] !== undefined} onChange={value => save.mutate({ [item.key]: value })} />
      {item.key === 'accountantXmlAutoSend' && !data.context.accountingEmailConfigured && <p className="settings-card__hint">
        Cadastre o e-mail da contabilidade em Empresa para o envio automático acontecer.{canOpenCompany && <> <Link to="/empresa">Abrir Empresa</Link></>}
      </p>}
    </section>)}
  </div>;
}

function SettingSwitch({ id, label, description, checked, canEdit, busy, saving, onChange }: {
  id: string; label: string; description: string; checked: boolean; canEdit: boolean; busy: boolean; saving: boolean; onChange: (value: boolean) => void;
}) {
  const describedBy = canEdit ? `${id}-description` : `${id}-description ${id}-denied`;
  return <div className="setting-switch">
    <label className="setting-switch__label">
      <input type="checkbox" role="switch" className="switch" checked={checked} disabled={!canEdit || busy} aria-describedby={describedBy} aria-busy={saving || undefined} onChange={event => onChange(event.target.checked)} />
      <span>{label}</span>
      {saving && <LoaderCircle size={14} className="is-spinning" aria-hidden="true" />}
    </label>
    <p id={`${id}-description`} className="setting-switch__description">{description}</p>
    {!canEdit && <p id={`${id}-denied`} className="setting-switch__denied">{PERMISSION_DENIED_MESSAGE}</p>}
  </div>;
}
```

Observações: o filtro usa todas as empresas do usuário (a tela é `ANY_MEMBER`). Se `useCompanyFilter` exigir a lista filtrada por `canOpenScreen`, passe `companies.data?.filter(item => canOpenScreen(permissionView(companies.data, item.id).viewer, 'settings'))`, como a `XmlDeliveryPage` faz com `fiscal-xml`. O clique duplo é seguro: com a mutação pendente, todos os switches ficam desabilitados, e a versão esperada garante 409 em vez de sobrescrever.

- [ ] **Step 2: escrever `settings.css`**

```css
.settings-page { display: grid; gap: 20px; padding: 24px; }
.settings-page__header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; }
.settings-page__title { margin: 0; font-size: 22px; }
.settings-page__lead { margin: 4px 0 0; color: var(--muted); }
.settings-cards { display: grid; gap: 16px; max-width: 760px; }
.settings-card { display: grid; gap: 12px; padding: 18px 20px; border: 1px solid #e3e8ec; border-radius: 10px; background: var(--surface); }
.settings-card h2 { margin: 0; font-size: 15px; }
.settings-card__hint { margin: 0; color: var(--muted); font-size: 13px; }
.settings-card__hint a { color: #176B87; }
.setting-switch { display: grid; gap: 6px; }
.setting-switch__label { display: inline-flex; align-items: center; gap: 10px; font-weight: 620; cursor: pointer; }
.setting-switch__description { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.45; }
.setting-switch__denied { margin: 0; font-size: 12px; color: var(--muted); }
.settings-status { color: var(--muted); }
.settings-alert { display: flex; align-items: center; gap: 8px; margin: 0; padding: 10px 12px; border-radius: 6px; background: #fdecec; color: #8a1f1f; }
.settings-alert button { border-radius: 6px; }
@media (prefers-reduced-motion: no-preference) {
  .settings-page .is-spinning { animation: settings-spin .85s linear infinite; }
}
@keyframes settings-spin { to { transform: rotate(360deg); } }
```

(Confira as variáveis e cores com `fiscal.css`/`finance.css` e use os mesmos tokens que eles usam para cartões e alertas, se forem diferentes destes.)

- [ ] **Step 3: rota, título e render em `main.tsx`**

```tsx
const SettingsPage = lazy(() => import('./features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })));
```

No título (`:59`), acrescente `page === 'settings' ? 'Configurações' :` antes de `page === 'fiscal-series'`. No render (`:76`), acrescente `page === 'settings' ? <SettingsPage user={session.data} /> :` antes de `page === 'fiscal-series' || ...`. Nas rotas, depois de `/meu-perfil`:

```tsx
    <Route path="/config" element={<SessionGate page="settings" />} />
```

- [ ] **Step 4: verificar**

Run: `npm run frontend:typecheck` e `npm run frontend:build`
Expected: PASS. Conferência visual no roteiro manual, itens 2 a 4.

### Tarefa 5.4: engrenagem no rodapé da sidebar

**Files:**
- Modify: `frontend/src/components/WorkspaceLayout.tsx:4` (import do ícone) e `:213-218` (rodapé)
- Modify: `frontend/src/components/workspace-sidebar.css:256` (rodapé) e `:328-331` (menu recolhido)

- [ ] **Step 1: rodapé**

```tsx
        <div className="workspace-sidebar__footer">
          <Link to="/meu-perfil" className="workspace-profile" aria-current={section === 'profile' ? 'page' : undefined} aria-label={`Meu perfil - ${user.name}`} title={isCollapsed ? 'Meu perfil' : undefined} onClick={closeNavigation}>
            <UserAvatar user={user} className="header-avatar workspace-profile__avatar" />
            <span className="workspace-profile__text"><strong title={user.name}>{user.name}</strong><small>Meu perfil</small></span>
          </Link>
          {!onboarding && <Link to="/config" className="workspace-settings-link" aria-label="Configurações" title="Configurações" aria-current={section === 'settings' ? 'page' : undefined} onClick={closeNavigation}>
            <Settings size={18} aria-hidden="true" />
          </Link>}
        </div>
```

Import: `Settings` no `import { Bot, ChevronDown, ... } from 'lucide-react'`. Confira que `section` vem de `screenForPath` e reconhece `/config` (vem de `SCREENS.settings`, Tarefa 1.1).

- [ ] **Step 2: CSS**

Troque a regra do rodapé (`:256`) e acrescente a engrenagem:

```css
.workspace-sidebar__footer { display: flex; align-items: center; gap: 8px; padding: 12px 16px 16px; border-top: 1px solid #edf0f2; flex: none; }
.workspace-sidebar__footer .workspace-profile { flex: 1; min-width: 0; }
.workspace-settings-link { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 6px; color: var(--muted); transition: background-color .16s, color .16s; }
.workspace-settings-link:hover { background: #f4f7f9; color: #176B87; }
.workspace-settings-link[aria-current='page'] { color: #176B87; }
.workspace-settings-link:focus-visible { outline: 2px solid #176B87; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .workspace-settings-link { transition: none; } }
```

No bloco do menu recolhido (`:328-331`):

```css
  .workspace-layout--collapsed .workspace-sidebar__footer { flex-direction: column; padding: 12px 16px; }
```

(substitui a linha existente `.workspace-layout--collapsed .workspace-sidebar__footer { padding: 12px 16px; }`).

- [ ] **Step 3: verificar**

Run: `npm run frontend:typecheck` e `npm run frontend:build`
Expected: PASS. Conferência no roteiro manual, item 1.

**Verificação da Etapa 5:** `npm run frontend:typecheck` e `npm run frontend:build`. Entregar ao Revisor.

---

## Etapa 6: frontend: diálogo da NFS-e, lista de vendas, CRM, XML e Empresa (esforço medium)

### Tarefa 6.1: diálogo de cancelamento com o retrato e o bloqueio do D17 (§10, §11.2)

**Files:**
- Modify: `frontend/src/features/fiscal/NfseActionForm.tsx:1-59`

- [ ] **Step 1: consultas e valores calculados** (dentro de `NfseActionForm`, depois de `const key = useRef...`)

```tsx
  const isCancel = kind === 'cancel';
  const companies = useQuery({ queryKey: ['companies'], queryFn: api.companies, enabled: isCancel });
  const settings = useQuery({ queryKey: ['company-settings', companyId], queryFn: () => api.companySettings(companyId), enabled: isCancel });
  // Mesma chave de SaleActionsMenu e NfseRowAction; refeita ao abrir para o aviso refletir as notas ativas de agora.
  const fiscal = useQuery({ queryKey: ['nfse-state', companyId, saleId], queryFn: () => api.nfseState(companyId, saleId), enabled: isCancel, refetchOnMount: 'always' });
  const cancelSale = settings.data?.settings.cancelSaleOnNfseCancel === true;
  const access = permissionView(companies.data, companyId);
  const canCancelWithSale = access.can('sales.delete') && access.can('finance.reverse');
  // Generaliza o critério da Spec (uma nota ativa e é esta): também cobre a lista que já não traz esta nota.
  const isLastActive = fiscal.data?.activeDocuments.every(document => document.id === documentId) ?? false;
  const cancelLoading = isCancel && (settings.isPending || companies.isPending || !fiscal.isFetchedAfterMount);
  const cancelLoadError = isCancel && !cancelLoading && (settings.isError || fiscal.isError || companies.isError);
  const saleDenied = isCancel && !cancelLoading && !cancelLoadError && cancelSale && !canCancelWithSale;
  const reloadCancelContext = () => { void settings.refetch(); void fiscal.refetch(); void companies.refetch(); };
  const deniedId = `nfse-denied-${documentId}`;
```

Imports novos: `useQuery` (no import do TanStack), `ApiError` (de `../../api/client`), `NFSE_CANCEL_SALE_PERMISSION_MESSAGE` (de `@gestaonf/permissions`) e `permissionView` (de `../permissions/usePermissions`).

- [ ] **Step 2: mutação com o retrato e os dois erros novos**

```tsx
  const cancel = useMutation({ mutationFn: () => { key.current ??= crypto.randomUUID(); return api.cancelNfse(companyId, documentId, key.current, { reasonCode: cancelCode, reasonText: text.trim(), cancelSale }); },
    onSuccess: succeed,
    onError: cause => {
      // Nada foi gravado nesses dois casos: a próxima tentativa usa chave nova, com o retrato atualizado.
      if (cause instanceof ApiError && cause.code === 'SALE_CANCEL_SETTING_CHANGED') { key.current = null; void settings.refetch(); void fiscal.refetch(); }
      if (cause instanceof ApiError && cause.code === 'NFSE_CANCEL_SALE_PERMISSION_REQUIRED') { key.current = null; void queryClient.invalidateQueries({ queryKey: ['companies'] }); }
      fail(cause, 'Não foi possível solicitar o cancelamento.');
    } });
```

- [ ] **Step 3: textos (§11.2) e botão**

Troque o parágrafo de `:48` por:

```tsx
      <p>O cancelamento é enviado ao ambiente nacional e <strong>não pode ser desfeito</strong>.</p>
      {cancelLoading ? <p role="status">Carregando...</p>
        : cancelLoadError ? <p className="nfse-alert" role="alert">Não foi possível carregar as configurações da empresa. <button type="button" onClick={reloadCancelContext}>Tentar novamente</button></p>
        : !cancelSale ? <p>A venda e o financeiro não são alterados.</p>
        : <p>{isLastActive
          ? 'Com a opção "Cancelar nota cancela venda" ligada, quando a SEFIN confirmar o cancelamento, a venda será cancelada e os recebimentos dela serão estornados.'
          : 'A venda continua ativa porque ainda há outra NFS-e autorizada para ela. Ela só será cancelada quando a última nota for cancelada.'}</p>}
      {saleDenied && <p id={deniedId} className="nfse-alert" role="alert">{NFSE_CANCEL_SALE_PERMISSION_MESSAGE}</p>}
```

No botão de envio (`:58`):

```tsx
      <button type="submit" className={...} disabled={!textValid || busy || (isCancel && (cancelLoading || cancelLoadError || saleDenied))} aria-describedby={saleDenied ? deniedId : undefined}>
```

Mantenha o restante do botão (ícone e rótulo) como está. A substituição (`kind === 'substitute'`) não muda: as três consultas ficam desligadas por `enabled: isCancel`.

- [ ] **Step 4: verificar**

Run: `npm run frontend:typecheck` e `npm run frontend:build`
Expected: PASS. Conferência no roteiro manual, item 5.

### Tarefa 6.2: lista de vendas atualiza quando o efeito termina

**Files:**
- Modify: `frontend/src/features/fiscal/NfseRowAction.tsx:1` (import de `useRef`) e depois de `:33`

- [ ] **Step 1: implementar**

```tsx
  // Cancelamento com efeito na venda (Spec Configurações D12): o fim do "em andamento" pode ter cancelado a venda e estornado recebimentos.
  const wasInProgress = useRef(false);
  useEffect(() => {
    const inProgress = state.data?.inProgress === true;
    if (wasInProgress.current && !inProgress) {
      void queryClient.invalidateQueries({ queryKey: ['sale', companyId, saleId] });
      void queryClient.invalidateQueries({ queryKey: ['sales'] });
    }
    wasInProgress.current = inProgress;
  }, [state.data?.inProgress, companyId, saleId, queryClient]);
```

O efeito sincroniza o cache com uma mudança externa (o servidor terminou o processo); não copia estado para estado. A consulta já faz polling enquanto `inProgress` é verdadeiro (`refetchInterval` existente).

- [ ] **Step 2: verificar**

Run: `npm run frontend:typecheck`
Expected: PASS. Conferência no roteiro manual, item 6.

### Tarefa 6.3: Agenda, Propostas e `MeetingDialog` deixam de usar as flags antigas (§11.3)

**Files:**
- Modify: `frontend/src/api/client.ts:292` (`MeetingSettings`), `:306` (`ProposalSettings`), `:704` (`updateProposalSettings`), `:726` (`updateMeetingSettings`)
- Modify: `frontend/src/features/crm/AgendaPage.tsx:231-235`
- Modify: `frontend/src/features/crm/ProposalsPage.tsx:4` (import), `:120-123`, `:205`
- Modify: `frontend/src/features/crm/MeetingDialog.tsx:51` e `:139`

- [ ] **Step 1: tipos do cliente**

```ts
export type MeetingSettings = { companyId: string; defaultReminderMinutes: number | null; conflictPolicy: 'WARN' | 'ALLOW'; version: number };
export type ProposalSettings = { companyId: string; proposalSentStageId: string | null; version: number };
```

Em `updateProposalSettings`, o `input` passa a ser `{ expectedVersion: number; proposalSentStageId?: string | null }`; em `updateMeetingSettings`, `{ expectedVersion: number; defaultReminderMinutes?: number | null; conflictPolicy?: 'WARN' | 'ALLOW' }`.

- [ ] **Step 2: Agenda** (`SettingsForm`, `:231-235`)

Remova `const [qualify, setQualify] = ...`, o `<label>` do checkbox "Qualificar a negociação ao agendar" e o `<small id="agenda-qualify-hint">`. O `patch` fica `{ expectedVersion: current.version, defaultReminderMinutes: reminder === 'none' ? null : Number(reminder), conflictPolicy: policy }`. No lugar do checkbox, como primeiro filho do `<form>`:

```tsx
<p className="field-hint">A automação dos status do CRM é ajustada em Configurações. <Link to="/config">Ajustar em Configurações</Link></p>
```

(`Link` já é importado em `AgendaPage.tsx`; confirme.)

- [ ] **Step 3: Propostas**

Import: `import { Link, useSearchParams } from 'react-router';`. Remova o estado `winOnConvert` (`:120`) e o `setWinOnConvert(...)` do `useEffect` (`:122`), que fica `useEffect(() => { if (settings.data) setSentStageId(settings.data.proposalSentStageId ?? ''); }, [settings.data]);`. No diálogo (`:205`), troque o `<label className="proposal-toggle">...</label>` por:

```tsx
<p className="proposal-muted">A automação dos status do CRM é ajustada em Configurações. <Link to="/config">Ajustar em Configurações</Link></p>
```

e o `input` do `mutate` por `{ expectedVersion: settings.data.version, proposalSentStageId: sentStageId || null }`.

- [ ] **Step 4: `MeetingDialog`**

Depois da consulta `meetingSettings` (`:51`):

```tsx
  const companySettings = useQuery({ queryKey: ['company-settings', companyId], queryFn: () => api.companySettings(companyId), enabled: !!companyId && !meetingId });
```

e em `:139`:

```tsx
  const reopensOpportunity = !meetingId && companySettings.data?.settings.crmStatusAutomation === true
```

- [ ] **Step 5: verificar**

Run: `npm run frontend:typecheck` e `npm run frontend:build`
Expected: PASS. Busque resíduos no PowerShell com `Get-ChildItem frontend\src -Recurse -Include *.ts,*.tsx | Select-String -Pattern 'qualifyOpportunityOnMeeting|winOpportunityOnProposalConversion'`. Expected: nenhuma ocorrência. Conferência no roteiro manual, item 8.

### Tarefa 6.4: linha de status do envio automático na tela de XML (§11.4)

**Files:**
- Modify: `frontend/src/features/fiscal/XmlDeliveryPage.tsx` (`XmlDeliveryForm`, ~linhas 60-118). **Arquivo com trabalho do Nero XMLs no working tree: edite só os trechos abaixo e preserve o resto.**
- Modify: `frontend/src/features/fiscal/fiscal.css` (uma regra; o arquivo também está no working tree do Nero XMLs)

- [ ] **Step 1: consulta e linha de status**

Em `XmlDeliveryForm`, depois da consulta `summary`:

```tsx
  const companySettings = useQuery({ queryKey: ['company-settings', companyId], queryFn: () => api.companySettings(companyId) });
  const autoSend = companySettings.data?.settings.accountantXmlAutoSend;
```

Dentro de `.xml-delivery__head`, logo depois do `<p>Entram as NFS-e de produção...</p>`:

```tsx
          {autoSend !== undefined && <p className="xml-delivery__auto" role="status">
            {autoSend ? 'Envio automático ligado: os XMLs do mês anterior são enviados entre os dias 1 e 5.' : 'Envio automático desligado.'} <Link to="/config">Ajustar em Configurações</Link>
          </p>}
```

(`Link` já é importado no arquivo.) Enquanto a consulta carrega ou se ela falhar, a linha não aparece: é informativa e não bloqueia o envio manual (D7).

- [ ] **Step 2: CSS** (fim de `fiscal.css`)

```css
.xml-delivery__auto { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
.xml-delivery__auto a { color: #176B87; }
```

- [ ] **Step 3: verificar**

Run: `npm run frontend:typecheck` e `git diff --stat -- frontend/src/features/fiscal/XmlDeliveryPage.tsx frontend/src/features/fiscal/fiscal.css`
Expected: PASS, e o diff só cresce em poucas linhas em relação ao estado anterior à tarefa (as alterações do Nero XMLs continuam lá). Conferência no roteiro manual, item 9.

### Tarefa 6.5: dica do e-mail da contabilidade na Empresa (§11.4)

**Files:**
- Modify: `frontend/src/features/companies/CompanyPage.tsx:233`

- [ ] **Step 1: trocar a dica**

```tsx
            {field('accountingEmail', 'E-mail contabilidade', { type: 'email', placeholder: 'contabilidade@escritorio.com.br', hint: 'Recebe os XMLs das notas. Com o envio automático ligado em Configurações, o mês anterior é enviado entre os dias 1 e 5.' })}
```

- [ ] **Step 2: verificar**

Run: `npm run frontend:typecheck` e `npm run frontend:build`
Expected: PASS.

**Verificação da Etapa 6:** `npm run frontend:typecheck` e `npm run frontend:build`. Entregar ao Revisor.

---

## Etapa 7: textos, ajuda e comentários (esforço medium)

### Tarefa 7.1: destino `configuracoes` e artigo de ajuda novo (§11.5)

**Files:**
- Modify: `backend/src/support/support-blocks.ts:8-12`
- Create: `backend/src/support/help/configuracoes.md`

- [ ] **Step 1: destino**

Em `destinations`, acrescente `configuracoes: 'settings'` depois de `meu_perfil: 'profile'`. O tipo `satisfies Record<string, ScreenId>` passa a aceitar porque `settings` existe em `SCREENS` (Tarefa 1.1).

- [ ] **Step 2: artigo** (`configuracoes.md`)

```markdown
---
id: configuracoes
titulo: Como ajustar as configurações da empresa
rota: configuracoes
palavras-chave: [configurações, automação, cancelar nota, cancelar venda, estorno, XML, contador, CRM]
---
## O que é
A tela **Configurações** fica na engrenagem ao lado do seu perfil, no canto inferior esquerdo. Cada opção vale para a empresa escolhida no filtro.

- **Cancelar nota cancela venda**: quando a SEFIN confirmar o cancelamento da última NFS-e ativa de um pedido, o pedido é cancelado e os recebimentos dele são estornados com o motivo "NFS-e (número) cancelada". Vale para homologação e produção.
- **Envio automático de XML ao contador**: todo mês, entre os dias 1 e 5, a partir das 6h, os XMLs das NFS-e de produção autorizadas no mês anterior são enviados ao e-mail da contabilidade. Mês sem notas não gera envio.
- **Automação dos status do CRM**: agendar uma reunião leva a negociação Novo lead, Em contato, Perdido ou Desqualificado para Qualificado. Confirmar o pedido de uma proposta leva a negociação para Ganho. Se esse pedido for cancelado, a negociação volta para Qualificado quando o ganho foi automático.

## Quem pode alterar
- **Cancelar nota cancela venda**: quem tem as permissões **Cancelar NFS-e**, **Excluir venda** e **Cancelar baixa**.
- **Envio automático de XML ao contador**: quem tem a permissão de exportar XML.
- **Automação dos status do CRM**: quem pode ajustar as preferências da Agenda e as configurações de Propostas.

Quem não tem permissão vê a opção desabilitada.
```

Antes de gravar, confira os rótulos das permissões no catálogo (`packages/permissions/src/catalog.ts`, chaves `sales.nfse_cancel`, `sales.delete`, `finance.reverse`, `fiscal.xml_export`, `agenda.settings` e `proposals.settings`) e use os rótulos exatos que a tela de Usuários mostra.

- [ ] **Step 3: verificar**

Run: `npm run backend:typecheck` e `npm test -w backend -- tests/company-settings.test.ts`
Expected: PASS. O carregamento do catálogo de ajuda lança erro para rota desconhecida (`help-catalog.ts:23`); rode também um teste que carregue a ajuda (`Get-ChildItem backend\tests -Filter *.test.ts | Select-String -Pattern 'help-catalog|loadHelp' -List`) ou `npm run backend:test` no fim da etapa.

### Tarefa 7.2: textos das ajudas existentes e comentários (§11.4, §11.5)

**Files:**
- Modify: `backend/src/support/help/agenda.md:20`
- Modify: `backend/src/support/help/crm.md:12` e `:28`
- Modify: `backend/src/support/help/propostas.md:22`
- Modify: `backend/src/support/help/cancelar-substituir-nfse.md:10`
- Modify: `backend/src/companies/companies.schemas.ts:15` (comentário; **arquivo com trabalho do Nero XMLs**, edite só a linha)

- [ ] **Step 1: aplicar os textos**

`agenda.md:20` passa a:

```markdown
Em **Preferências** você define a **Antecedência padrão** dos lembretes e o **Conflito de horários** (**Pedir confirmação** ou **Permitir sobreposição**). Com a **Automação dos status do CRM** ligada em **Configurações**, agendar uma reunião vinculada leva a negociação nova, em contato, perdida ou desqualificada para **Qualificado**. Negociações ganhas não mudam.
```

`crm.md:12`: troque "Com a opção das propostas ligada" por "Com a **Automação dos status do CRM** ligada em **Configurações**".

`crm.md:28`: troque "conforme as **Preferências** da Agenda" por "conforme a **Automação dos status do CRM**, em **Configurações**".

`propostas.md:22`: troque "A negociação volta para **Qualificado** se" por "Com a **Automação dos status do CRM** ligada, a negociação volta para **Qualificado** se".

`cancelar-substituir-nfse.md:10` passa a:

```markdown
- **Cancelar**: a nota é cancelada no ambiente nacional e **não pode ser desfeita**. Se a opção **Cancelar nota cancela venda** estiver ligada em **Configurações**, quando a última nota ativa do pedido for cancelada o pedido também é cancelado e os recebimentos dele são estornados. Com a opção desligada, a venda continua confirmada e o financeiro não muda. Depois do cancelamento, você pode emitir outra nota, se precisar.
```

`companies.schemas.ts:15`:

```ts
  // E-mail da contabilidade: recebe os XMLs das notas (envio manual e automático, dias 1 a 5).
```

- [ ] **Step 2: verificar**

Run: `npm run backend:typecheck` e `Get-ChildItem backend\src\support\help -Filter *.md | Select-String -CaseSensitive -Pattern 'Preferências\*\* da Agenda|opção das propostas|A venda continua confirmada e o financeiro não muda\. Depois'`
Expected: PASS, e a busca não encontra nenhuma ocorrência.

### Tarefa 7.3: documentos técnicos do CRM apontam para a chave única (D5)

**Files:**
- Modify: `backend/src/crm/README.md:54`
- Modify: `backend/src/crm/PROPOSALS-IMPLEMENTATION.md:42`
- Modify: `backend/src/crm/MEETINGS-IMPLEMENTATION.md:11` e `:36`

- [ ] **Step 1: substituir as linhas**

`README.md:54`:

```markdown
- Automações de situação: lead novo nasce NEW. Com a chave única `company_settings.crm_status_automation` ligada (Spec Configurações D5; tela `/config`), agendar reunião vinculada leva NEW, CONTACTING, LOST e DISQUALIFIED a QUALIFIED, a confirmação do pedido de proposta marca WON e o cancelamento desfaz só o WON automático sem outro pedido de proposta confirmado, voltando a QUALIFIED. Com a chave desligada, nenhuma dessas três transições acontece; as transições da própria proposta (ACCEPTED, CONVERTED) e `proposalSentStageId` não dependem dela. A chave é lida no momento da ação. Não há automação para CONTACTING.
```

`PROPOSALS-IMPLEMENTATION.md:42`:

```markdown
| `GET/PATCH /crm/proposal-settings` | Etapa após envio (`proposalSentStageId`); gestor altera com versão. O ganho na confirmação do pedido segue `company_settings.crm_status_automation` (Spec Configurações D5); enviar `winOpportunityOnProposalConversion` devolve 400 |
```

`MEETINGS-IMPLEMENTATION.md:11`:

```markdown
- Qualificar somente a oportunidade escolhida em NEW, CONTACTING, LOST ou DISQUALIFIED, quando `company_settings.crm_status_automation` está ligada (Spec Configurações D5); WON não é reaberto. Cancelar a reunião não encerra a negociação nem desfaz a qualificação.
```

`MEETINGS-IMPLEMENTATION.md:36`:

```markdown
| GET/PATCH | `/crm/meeting-settings` | Antecedência padrão e política de conflito. A qualificação ao agendar segue `company_settings.crm_status_automation` (Spec Configurações D5); enviar `qualifyOpportunityOnMeeting` devolve 400 |
```

- [ ] **Step 2: verificar** (PowerShell, na raiz)

Run: `Get-ChildItem backend\src -Recurse -Include *.md | Select-String -Pattern 'qualify_opportunity_on_meeting|win_opportunity_on_proposal_conversion'`
Expected: nenhuma ocorrência. Os nomes em camelCase só aparecem nas duas linhas novas, que dizem que eles devolvem 400.

**Verificação da Etapa 7:** `npm run backend:typecheck` e `npm run backend:test`. Entregar ao Revisor.

---

## Etapa 8: verificação final integrada (esforço medium)

### Tarefa 8.1: suíte completa e conferência do working tree

- [ ] **Step 1: rodar tudo** (PowerShell, com o Postgres de testes no ar: `npm run infra:up`)

```powershell
npm run typecheck
npm run permissions:test
npm run db:check
npm run backend:test
npm run frontend:build
```

Expected: tudo PASS. `db:check` confirma que o snapshot do drizzle e a 0073 batem com `schema.ts`.

- [ ] **Step 2: conferir que nada do Nero XMLs se perdeu**

```powershell
git status --short
git diff --stat
```

Expected: continuam modificados todos os arquivos listados como trabalho do Nero XMLs no início (entre eles `XmlDeliveryPage.tsx`, `fiscal.css`, `companies.schemas.ts`, `companies.service.ts`, `accountant-xml-delivery.service.ts`, `client.ts`, `screens.ts`), e os arquivos novos do Nero XMLs (`xml-tools.ts`, `company-operations.ts`, testes `nero-xml-*`) continuam presentes. Nenhum commit foi feito.

- [ ] **Step 3: revisão final integrada**

Entregar ao Revisor a funcionalidade inteira (Spec e Plan, lista de arquivos, comandos acima) e, depois, apresentar ao Pedro o resultado consolidado com o roteiro manual abaixo.

---

## Roteiro manual de UI (para o Pedro, em homologação)

Pré-requisito: API, worker e frontend no ar com a 0073 aplicada; um usuário titular e um colaborador sem `sales.delete`/`finance.reverse`; uma empresa com série de homologação e certificado.

1. **Engrenagem.** Com o menu expandido, a engrenagem aparece à direita do perfil; com o menu recolhido, embaixo do avatar. Tab chega nela com contorno visível; Enter abre `/config`; o título da aba é "GestãoNF · Configurações". Na tela de cadastro da primeira empresa (onboarding), ela não aparece.
2. **`/config` como titular.** Os três cards aparecem com os textos da §11.1. Ligar e desligar cada switch mostra "Configuração salva." e o valor persiste ao recarregar. Sem e-mail da contabilidade, o card Fiscal mostra o aviso e o link "Abrir Empresa".
3. **`/config` como colaborador.** Os switches sem permissão aparecem desabilitados com a mensagem de permissão; nenhum clique muda nada.
4. **Clique duplo e conflito.** Clique duas vezes rápido num switch: todos ficam desabilitados até a resposta e só uma gravação acontece. Abra `/config` em duas abas, mude um switch na primeira e outro na segunda: a segunda mostra "As configurações foram alteradas por outra pessoa. Os valores atuais foram carregados." e recarrega os valores.
5. **Diálogo de cancelamento da NFS-e.** Com a chave desligada: aparece "A venda e o financeiro não são alterados.". Ligada, venda com uma nota: aparece o texto de cancelamento da venda. Ligada, venda com duas notas: aparece "A venda continua ativa...". Ligada, como colaborador sem permissão: aparece a mensagem do D17 e o botão fica desabilitado. Com o diálogo aberto, mude a chave em outra aba e confirme: o diálogo mostra "A opção "Cancelar nota cancela venda" foi alterada. Revise o aviso e confirme novamente." e o texto se atualiza.
6. **Efeito na venda.** Chave ligada, venda com dois recebimentos parciais: cancele a nota. Enquanto o efeito não roda, a venda mostra "em andamento" e não aceita edição. Depois: a venda aparece cancelada na lista sem recarregar a página; o Financeiro não mostra mais as contas a receber dela; o relatório de recebimentos mostra as linhas de Estorno com o motivo "NFS-e N cancelada"; o histórico da emissão mostra "Venda #X cancelada automaticamente...".
7. **Venda de proposta.** Com a automação do CRM ligada, uma venda de proposta que marcou a negociação como Ganho: cancelar a nota com a chave ligada cancela a venda e a negociação volta para Qualificado. Repita com a automação desligada: a negociação continua Ganho.
8. **Agenda e Propostas.** Em Preferências da Agenda e em Configurações de Propostas, o antigo checkbox sumiu; aparece "A automação dos status do CRM é ajustada em Configurações." com o link que abre `/config`. Salvar as preferências restantes funciona. Agendar reunião para negociação Perdida mostra o aviso de reabertura só com a automação ligada.
9. **XML.** A tela Envio de XML mostra "Envio automático ligado: ..." ou "Envio automático desligado." conforme a chave, com o link. O envio manual funciona com a chave desligada. A dica do e-mail em Empresa mostra o texto novo.
10. **Switches migrados e movimento reduzido.** O switch "Fornecedor" do cadastro de cliente e o "Baixar agora" do lançamento manual continuam com o mesmo visual. Com "Reduzir movimento" ligado no sistema, os switches mudam sem animação; sem ele, o botão desliza em ~120 ms.
11. **Membro sem nenhuma permissão.** Entre com um usuário vinculado à empresa e sem nenhuma permissão marcada. Ele vai para `/sem-acesso`, não para `/config`. A engrenagem continua visível, e `/config` abre com os três switches desabilitados e a mensagem de permissão.

---

## Go-live

1. **Backup** do banco de produção.
2. **Migração antes do código:** `npm run db:migrate` aplica a 0073. Ela remove as colunas antigas de `crm_settings`; por isso a API e o worker antigos não podem continuar rodando depois dela.
3. **Subir API e worker juntos**, logo em seguida, na mesma janela. O worker novo é quem processa `nfse.sale_cancel`; a API nova é quem grava o retrato.
4. **Conferir o backfill:** empresas que tinham `qualify_opportunity_on_meeting` ou `win_opportunity_on_proposal_conversion` desligado ficaram com `crm_status_automation = false` (regra E, D4):
   ```sql
   select company_id, crm_status_automation from company_settings where not crm_status_automation;
   ```
5. **Nenhuma chave nova ligada por padrão:** `cancel_sale_on_nfse_cancel` nasce desligada; o envio automático de XML continua como estava (padrão ligado).
6. **Monitorar** nos primeiros dias os logs `nfse_sale_auto_cancel`, `nfse_sale_auto_cancel_ignored`, `company_settings_updated` e o alerta `nfse_operator_alert` com `SALE_EFFECT_STUCK`.
7. **Reversão**, se necessária: Spec §5 ("Reversão manual"): recriar as duas colunas de `crm_settings` com o valor de `company_settings.crm_status_automation`, remover as colunas novas do evento e a tabela, e voltar API e worker para a versão anterior juntos.

---

## Auto-revisão: cobertura da Spec

| Requisito da Spec | Tarefa |
|---|---|
| D1, D2 (tabela, padrões, leitura única) | 1.2, 1.3 |
| D3, D4, D5, D6 (chave do CRM, migração E, 400 nos campos antigos) | 1.2, 1.4, 6.3 |
| D7, RF2 (XML) | 3.1, 6.4, 6.5 |
| D8, D9, D17 (retrato, 409, 403 condicional) | 4.1, 6.1 |
| D10, D11 (outbox, marcador) | 4.3, 4.4 |
| D12 (efeito pendente) | 4.2, 6.2 |
| D13, RF1.4 a RF1.7 (decisão por nota, mensagens) | 4.4 |
| D14 (permissões por campo, `canEdit`) | 1.3, 2.1, 5.3 |
| D15, D16 (autor, estorno) | 4.4 |
| RF1.8 (retentativa, alerta) | 4.5 |
| Contratos GET/PATCH | 2.1, 2.2, 5.1 |
| Tela `/config`, engrenagem, switch | 1.1, 5.2, 5.3, 5.4 |
| Textos §11.1 a §11.5 | 5.3, 6.1, 6.3, 6.4, 6.5, 7.1, 7.2 |
| T1 a T4 | 2.1 |
| T5 | 1.2 |
| T6, T7 | 1.4 (site e suíte `crm-status-automation`), 2.3 (Nero, critério 8) |
| §6/D6, critério 9 (campo removido → 400) | 2.3 |
| `/sem-acesso` para membro sem permissões (`landingPath`) | 1.5 (feita), roteiro item 11 |
| T8 | 3.1 |
| T9, T19 | 4.1 |
| T10 | 4.3 |
| T11 a T15, T17 | 4.4 (T15 por composição com T6; partes visuais de T11 no roteiro, item 6) |
| T16 | 4.2 |
| T18 | 4.5 |
| Critérios de aceite 1 a 13 | Etapa 8 + roteiro manual |

**Desvios e complementos registrados:**

- `frontend/src/features/permissions/screens.ts` não estava no Plan original: `SCREEN_ICONS` e `landingPath` precisaram acomodar `settings` (Tarefa 1.5, feita na Etapa 1).
- O comando de um arquivo de teste do backend é `npx vitest run tests/<arquivo>.test.ts` dentro de `backend/` (Regras de execução, item 7).
- Etapa 3: a reconferência da chave `accountantXmlAutoSend` também entrou em `recordAutomaticFailure` (simétrica à de `processAutomatic`), para não gravar FAILED automático quando a chave é desligada entre a transação que falhou e o registro. Aprovada pelo Revisor. O teste do envio manual usa `result.status` (o `view.status` do Plan não compila).
- Etapa 6: o diálogo de cancelamento usa `refetchOnMount: 'always'` também na consulta `['company-settings', companyId]` (Spec §7 passo 1), para não exibir o aviso do D17 com base em cache. A lista de vendas é invalidada com `['sales']` (prefixo real da lista). `MeetingDialog` deixou de consultar `meeting-settings`, que só servia à flag antiga. `CompanyFilterScreen` ganhou `'settings'` (Etapa 5).
- `cancelInTx` ganha `options.ignoreSaleEffectOf` (Tarefa 4.2). Sem isso, o próprio efeito pendente (D12) impediria o job de cancelar a venda. Complementa a Spec sem mudar regra de negócio.
- `isLastActive` usa `activeDocuments.every(d => d.id === documentId)`, generalização de `length === 1 && [0].id === documentId` que também cobre a lista já sem a nota.
- O teste RN-14 de `crm-status-automation.test.ts` ("a reversão independe do toggle") é reescrito na Tarefa 1.4, porque a regra mudou por decisão aprovada (D5).
- O repositório não tem lint nem testes e2e/de componente no frontend; a interface é verificada por typecheck, build e o roteiro manual.
