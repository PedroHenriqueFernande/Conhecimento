# GestãoNF - Nero empresa e fiscal - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao Nero três consultas só de leitura (`consultar_empresa`, `consultar_series`, `consultar_tributacao`) com as permissões das telas do site, mais a regra fixa de "só no site" para alterações de empresa e fiscal.

**Architecture:** Três `ReadTool` novas em `backend/src/assistant/tools/` usam os serviços existentes (`CompaniesService`, `CertificateService`, `NfseReadinessService`, `FiscalService`). Só há um método novo de leitura: `FiscalService.taxProfilesOverview`, que concentra a regra de revisão vigente. O prompt ganha os temas, a constante `ONLY_ON_WEB_GUIDANCE` e o bump de versão. Não há gravação, migration nem chamada externa.

**Tech Stack:** NestJS + Fastify, Drizzle/PostgreSQL, Zod, Vitest (banco real no Docker `gestaonf-postgres-1`), TypeScript.

**Spec:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Nero empresa e fiscal - Spec.md` (aprovada em 07/12/2026).

**Errata D9 (07/12/2026):** ver a seção "Errata D9" no fim deste Plan; ela altera as Tasks 3, 4 e 9.

**Regras do dono (prevalecem sobre a skill):**
- Nada de commit. Todo passo "Commit" da skill vira **"deixar no working tree"**.
- Nada de `git stash`, `git restore`, `git reset` nem `git checkout`.
- Não há lint no projeto. Os portões são o typecheck e os testes.
- Comandos de teste rodam em `backend/`: `npx vitest run tests/<arquivo>.test.ts`. O typecheck roda na raiz: `npm run backend:typecheck`.

---

## Pré-condições (verificar antes da Task 1)

Ordem aprovada: **A → B → C2 → C1**. Este Plan supõe que A (Nero CRM leads e agenda) e B (Nero propostas e formulários) já foram implementadas e aprovadas pelo Revisor. Os Plans A e B não foram lidos para escrever este; a sessão principal confirma a aprovação deles.

- [ ] **P1 — A e B no código.** Em `C:\Users\pedro\Documents\GitHub\GestaoNF`, rode:

```bash
git log --oneline -20
grep -nE "lead|meeting|agenda|proposal|proposta|form" backend/src/assistant/tools/index.ts
```

Esperado: o `grep` mostra os imports e registros das ferramentas de A e B, e a sessão principal confirmou "A e B aprovadas". Se não aparecer nada e a decisão for implementar a C2 antes de A e B, siga a seção "Se a C2 vier antes de A e B" abaixo.

- [ ] **P2 — Working tree sem trabalho alheio nas áreas tocadas.**

```bash
git status --short -- backend/src/assistant backend/src/fiscal backend/src/companies backend/tests
```

Esperado: vazio, ou só arquivos que a sessão principal declarou como entregues por A e B. Qualquer outra coisa: pare e pergunte.

- [ ] **P3 — Banco de teste no ar.**

```bash
docker ps --filter name=gestaonf-postgres-1 --format "{{.Names}} {{.Status}}"
```

Esperado: `gestaonf-postgres-1 Up ...`.

- [ ] **P4 — Linha de base verde.**

```bash
npm run backend:typecheck
cd backend && npx vitest run tests/nero-company-isolation.test.ts
```

Esperado: typecheck sem erros e testes PASS. Se algo falhar antes de qualquer mudança, pare e reporte; não corrija nada fora do escopo.

- [ ] **P5 — Valor atual da versão do prompt.**

```bash
grep -n "NERO_PROMPT_VERSION =" backend/src/assistant/prompt.ts
date +%F
```

Anote os dois valores; a Task 7 usa esses valores.

### Se a C2 vier antes de A e B
- Pule a P1. Todo o resto do Plan vale igual.
- A C2 passa a ser a primeira a mexer em `ReadServices`, em `createToolRegistry`, em `prompt.ts` e no `beforeAll` de `nero-company-isolation.test.ts`. A e B, depois, acrescentam seus campos e registros **sobre** o que a C2 deixou, e incluem seus serviços em `backend/tests/helpers/nero-test-kit.ts` (criado na Task 3).
- A constante `ONLY_ON_WEB_GUIDANCE` e a regra "só no site" já existirão; A e B não devem recriá-las.
- Cada Spec faz seu próprio bump de `NERO_PROMPT_VERSION`. O de A e B virá depois do da C2.
- Os números de linha citados nos Plans de A e B podem ter mudado. Os implementadores localizam os pontos pelo conteúdo.

### Sem migration
Este Plan não cria nem altera migration. Verificação na Task 10:

```bash
git status --short -- backend/database
```

Esperado: vazio.

---

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/fiscal/fiscal.service.ts` | Modificar | `TAX_SUGGESTION_NOTICE`, `TaxRevisionRow` e `taxProfilesOverview` (revisão vigente e próxima). |
| `backend/src/fiscal/fiscal.module.ts` | Modificar | Exportar `NfseReadinessService`. |
| `backend/src/companies/companies.module.ts` | Modificar | Exportar `CompaniesService`. |
| `backend/src/assistant/nero-format.ts` | Modificar | `brDateIn`: data (e hora) no fuso da empresa. |
| `backend/src/assistant/tools/company-tools.ts` | Criar | `consultar_empresa`. |
| `backend/src/assistant/tools/fiscal-tools.ts` | Criar | `consultar_series` e `consultar_tributacao`. |
| `backend/src/assistant/tools/index.ts` | Modificar | Campos novos em `ReadServices` e três registros. |
| `backend/src/assistant/assistant.module.ts` | Modificar | Importar `CompaniesModule` e `FiscalModule` e injetar os serviços. |
| `backend/src/assistant/prompt.ts` | Modificar | Temas, `ONLY_ON_WEB_GUIDANCE`, regras e bump de versão. |
| `backend/tests/helpers/nero-test-kit.ts` | Criar | `testReadServices`, `createTestNeroRegistry`, `createNeroContext` para testes do Nero. |
| `backend/tests/nero-company-fiscal.test.ts` | Criar | Ferramentas, catálogo, projeção, ausência de chamada externa e prompt. |
| `backend/tests/nero-company-isolation.test.ts` | Modificar | Registro com os serviços novos e describe "C2" de isolamento. |
| `backend/tests/nero-sales-fixture.ts` | Modificar | Registro com os serviços novos (se o arquivo ainda existir). |
| `backend/tests/nero-company-fiscal-eval.live.test.ts` | Criar | Avaliação live com o modelo real. |

## Etapas (Implementador + Revisor)

| Etapa | Tasks | Entrega revisável |
|---|---|---|
| 1 — Leitura fiscal e módulos | 1, 2 | `taxProfilesOverview` testado; exportações de módulo. |
| 2 — Ferramentas e registro | 3, 4, 5, 6 | As três ferramentas no catálogo com as permissões das telas, todos os chamadores de `createToolRegistry` atualizados. |
| 3 — Prompt | 7 | Temas, constante e regras; bump de versão. |
| 4 — Isolamento e avaliação live | 8, 9 | Teste com 2 empresas e conta cruzada; roteiro live. |
| 5 — Verificação final | 10 | Suíte, typecheck, sem migration, mapa de critérios. |

---

## Etapa 1 — Leitura fiscal e módulos

### Task 1: `FiscalService.taxProfilesOverview`

**Files:**
- Modify: `backend/src/fiscal/fiscal.service.ts` (imports da linha 3; `previewTax` em `:271-282`; método novo depois de `listTaxProfiles`, `:163-170`)
- Test: `backend/tests/nero-company-fiscal.test.ts` (criado aqui só com o describe de `taxProfilesOverview`; a Task 3 acrescenta o resto)

- [ ] **Step 1: Escrever o teste que falha**

Crie `backend/tests/nero-company-fiscal.test.ts`:

```ts
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { CompaniesModule } from '../src/companies/companies.module.js';
import { CrmModule } from '../src/crm/crm.module.js';
import { CustomersModule } from '../src/customers/customers.module.js';
import { FinanceModule } from '../src/finance/finance.module.js';
import { FiscalModule } from '../src/fiscal/fiscal.module.js';
import { FiscalService, TAX_SUGGESTION_NOTICE } from '../src/fiscal/fiscal.service.js';
import { ReportsModule } from '../src/reports/reports.module.js';
import { SalesModule } from '../src/sales/sales.module.js';
import { ServicesModule } from '../src/services/services.module.js';
import { createHttpApp, createTestDatabase, seedCompany, type TestDb } from './helpers/crm-test-env.js';

@Module({ imports: [SalesModule, FinanceModule, CrmModule, CustomersModule, ServicesModule, ReportsModule, CompaniesModule, FiscalModule] })
class CompanyFiscalFeature {}

let db: TestDb;
let app: Awaited<ReturnType<typeof createHttpApp>>;
let close: () => Promise<void>;
let seed: Awaited<ReturnType<typeof seedCompany>>;
let serviceId: string;
let profileId: string;

beforeAll(async () => {
  const database = await createTestDatabase('nero_cf');
  db = database.db;
  await database.migrate();
  app = await createHttpApp(db, CompanyFiscalFeature);
  close = async () => { try { await app.close(); } finally { await database.drop(); } };
  seed = await seedCompany(db, 'Empresa Fiscal');
  const [service] = await db.insert(s.services).values({ companyId: seed.companyId, name: 'Consultoria contábil', suggestedUnitPrice: '500.00' }).returning();
  serviceId = service.id;
  const [profile] = await db.insert(s.nfseTaxProfiles).values({ companyId: seed.companyId, name: 'ISS consultoria', scope: 'SERVICE', serviceId, isDefault: true, createdByUserId: seed.ownerId }).returning();
  profileId = profile.id;
  await db.insert(s.nfseTaxProfileRevisions).values([
    { companyId: seed.companyId, profileId, revision: 1, effectiveFrom: '2026-01-01', issRatePercent: '2.0000', createdByUserId: seed.ownerId },
    { companyId: seed.companyId, profileId, revision: 2, effectiveFrom: '2026-07-01', issRatePercent: '3.5000', issWithholdingSuggestion: true, createdByUserId: seed.ownerId },
    { companyId: seed.companyId, profileId, revision: 3, effectiveFrom: '2027-01-01', issRatePercent: '4.0000', createdByUserId: seed.ownerId },
    { companyId: seed.companyId, profileId, revision: 4, effectiveFrom: '2027-06-01', issRatePercent: '5.0000', createdByUserId: seed.ownerId },
  ]);
}, 90_000);

afterAll(async () => { await close?.(); });

describe('FiscalService.taxProfilesOverview', () => {
  it('escolhe a revisão vigente pela maior vigência até hoje e a próxima pela menor vigência futura', async () => {
    const overview = await app.get(FiscalService).taxProfilesOverview(seed.companyId, '2026-12-07');
    const profile = overview.find((row) => row.id === profileId);
    expect(profile).toMatchObject({ id: profileId, name: 'ISS consultoria', scope: 'SERVICE', serviceName: 'Consultoria contábil', isDefault: true, status: 'ACTIVE' });
    expect(profile?.current).toMatchObject({ revision: 2, effectiveFrom: '2026-07-01', issRatePercent: '3.5000' });
    expect(profile?.next).toMatchObject({ revision: 3, effectiveFrom: '2027-01-01' });
  });

  it('no próprio dia da vigência a revisão já vale; antes da primeira, não há vigente', async () => {
    const onDay = (await app.get(FiscalService).taxProfilesOverview(seed.companyId, '2027-01-01')).find((row) => row.id === profileId);
    expect(onDay?.current).toMatchObject({ revision: 3 });
    expect(onDay?.next).toMatchObject({ revision: 4 });
    const before = (await app.get(FiscalService).taxProfilesOverview(seed.companyId, '2025-12-31')).find((row) => row.id === profileId);
    expect(before?.current).toBeNull();
    expect(before?.next).toMatchObject({ revision: 1 });
  });

  it('o aviso de sugestão comercial é a mesma constante usada na prévia', () => {
    expect(TAX_SUGGESTION_NOTICE).toBe('Sugestões comerciais. A emissão fiscal ainda deve validar município, regime, retenções e leiaute vigente.');
  });
});
```

O Spec previa um teste de "empate de data". Ele não entra porque o banco já impede duas revisões do mesmo perfil na mesma data (`nfse_tax_revisions_profile_date_uq`, `backend/database/src/schema.ts:825`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: FAIL. O TypeScript/Vitest acusa que `TAX_SUGGESTION_NOTICE` não é exportado e que `taxProfilesOverview` não existe.

- [ ] **Step 3: Implementar**

Em `backend/src/fiscal/fiscal.service.ts`:

1. Na linha 3, acrescente `inArray` ao import de `drizzle-orm`:

```ts
import { and, desc, eq, exists, inArray, lte, ne, or, sql } from 'drizzle-orm';
```

2. Logo depois da linha `type TaxSnapshot = ...` (linha 10), acrescente:

```ts
/** Texto único do aviso das sugestões tributárias (prévia da venda e Nero). */
export const TAX_SUGGESTION_NOTICE = 'Sugestões comerciais. A emissão fiscal ainda deve validar município, regime, retenções e leiaute vigente.';
export type TaxRevisionRow = typeof nfseTaxProfileRevisions.$inferSelect;
```

3. Em `previewTax`, troque o literal do `notice` pela constante:

```ts
    return { items: rows, municipalityIbgeCode: municipality === undefined ? company.city : municipality,
      notice: TAX_SUGGESTION_NOTICE };
```

4. Logo depois do método `listTaxProfiles`, acrescente:

```ts
  /**
   * Perfis com o nome do serviço, a revisão vigente em `today` e a próxima agendada.
   * Vigente = maior effective_from <= today (a mesma regra de resolveTax); `listTaxProfiles` já ordena por effective_from desc.
   */
  async taxProfilesOverview(companyId: string, today: string) {
    const profiles = await this.listTaxProfiles(companyId);
    const serviceIds = [...new Set(profiles.flatMap(profile => profile.serviceId ? [profile.serviceId] : []))];
    const names = serviceIds.length
      ? await this.database.db.select({ id: services.id, name: services.name }).from(services)
        .where(and(eq(services.companyId, companyId), inArray(services.id, serviceIds)))
      : [];
    const nameOf = new Map(names.map(row => [row.id, row.name]));
    return profiles.map(({ revisions, ...profile }) => {
      const current: TaxRevisionRow | null = revisions.find(row => row.effectiveFrom <= today) ?? null;
      const upcoming = revisions.filter(row => row.effectiveFrom > today);
      const next: TaxRevisionRow | null = upcoming.at(-1) ?? null;
      return {
        id: profile.id, name: profile.name, scope: profile.scope, serviceId: profile.serviceId,
        serviceName: profile.serviceId ? nameOf.get(profile.serviceId) ?? null : null,
        municipalityIbgeCode: profile.municipalityIbgeCode, isDefault: profile.isDefault, status: profile.status, current, next,
      };
    });
  }
```

`scope` e `status` ficam `string`, como na tabela (os valores válidos são garantidos pelos CHECKs do banco). Os rótulos ficam no tool.

- [ ] **Step 4: Rodar e ver passar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: PASS (3 testes).

- [ ] **Step 5: Typecheck**

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros.

- [ ] **Step 6: Deixar no working tree** (sem commit).

### Task 2: Exportações de módulo

**Files:**
- Modify: `backend/src/fiscal/fiscal.module.ts:17`
- Modify: `backend/src/companies/companies.module.ts:10`

- [ ] **Step 1: Exportar `NfseReadinessService`**

Em `backend/src/fiscal/fiscal.module.ts`, no decorator `@Module`, troque o `exports` por:

```ts
exports: [FiscalService, CertificateService, NfseReadinessService, NfseProcessorService, NfseEventProcessorService]
```

- [ ] **Step 2: Exportar `CompaniesService`**

Em `backend/src/companies/companies.module.ts`, troque `exports: [CompanyLogoService]` por:

```ts
exports: [CompaniesService, CompanyLogoService]
```

- [ ] **Step 3: Typecheck e teste da Task 1**

Run: `npm run backend:typecheck` e `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: sem erros; PASS.

- [ ] **Step 4: Deixar no working tree** (sem commit).

**Critério de conclusão da Etapa 1:** `taxProfilesOverview` com testes verdes; os dois módulos exportam os serviços; typecheck limpo. Revisor confere D5 e D7 da Spec.

---

## Etapa 2 — Ferramentas e registro

### Task 3: Formatação de data, contexto de teste e `consultar_empresa`

**Files:**
- Modify: `backend/src/assistant/nero-format.ts` (acrescentar `brDateIn` depois de `brDate`, linha 7)
- Create: `backend/tests/helpers/nero-test-kit.ts`
- Create: `backend/src/assistant/tools/company-tools.ts`
- Test: `backend/tests/nero-company-fiscal.test.ts`

- [ ] **Step 1: Criar o kit de teste (nesta task, só o contexto)**

Crie `backend/tests/helpers/nero-test-kit.ts`:

```ts
import { randomUUID } from 'node:crypto';
import * as s from '@gestaonf/database/schema';
import { loadExecutionContext, type ExecutionContext } from '../../src/assistant/execution-context.js';
import type { TestDb } from './crm-test-env.js';

/** Contexto do Nero com conexão, vínculo, evento, execução e conversa reais (FKs de assistant_actions). */
export async function createNeroContext(db: TestDb, input: { userId: string; companyId: string; companyName: string; companyCount?: number }): Promise<ExecutionContext> {
  const [connection] = await db.insert(s.whatsappConnections).values({ metaAppId: 'app', messagingAccountId: 'waba', phoneNumberId: `pn-${randomUUID()}`, displayPhoneNumber: '+5500000000000' }).returning();
  const [link] = await db.insert(s.whatsappLinks).values({ connectionId: connection.id, userId: input.userId, senderId: randomUUID() }).returning();
  const [event] = await db.insert(s.whatsappInboxEvents).values({ connectionId: connection.id, providerMessageId: randomUUID(), senderId: link.senderId, eventType: 'MESSAGE', messageType: 'text', messageText: 'teste', payload: {} }).returning();
  const [run] = await db.insert(s.assistantRuns).values({ inboxEventId: event.id, linkId: link.id, companyId: input.companyId, userId: input.userId, model: 'test' }).returning();
  const [conversation] = await db.insert(s.neroConversations).values({ linkId: link.id, userId: input.userId }).returning();
  const ctx = await loadExecutionContext(db, {
    channel: 'WHATSAPP', confirmation: 'POLL', userId: input.userId, companyId: input.companyId, companyLinkId: randomUUID(),
    companyName: input.companyName, companyCount: input.companyCount ?? 1, linkId: link.id, conversationId: conversation.id, runId: run.id,
  });
  if (!ctx) throw new Error('Usuário sem acesso à empresa do contexto');
  return ctx;
}
```

- [ ] **Step 2: Escrever os testes que falham**

Em `backend/tests/nero-company-fiscal.test.ts`, troque o import de `crm-test-env.js` por `import { createHttpApp, createTestDatabase, seedCompany, seedMember, type TestDb } from './helpers/crm-test-env.js';` e acrescente:

```ts
import { eq } from 'drizzle-orm';
import { createCompanyTool } from '../src/assistant/tools/company-tools.js';
import { CompaniesService } from '../src/companies/companies.service.js';
import { DatabaseService } from '../src/database/database.module.js';
import { CertificateService } from '../src/fiscal/certificate.service.js';
import type { NationalNfseClient } from '../src/fiscal/nfse-national.client.js';
import { NfseReadinessService } from '../src/fiscal/nfse-readiness.service.js';
import { createNeroContext } from './helpers/nero-test-kit.js';
```

No fim do `beforeAll`, acrescente o cadastro completo e um certificado ativo:

```ts
  await db.update(s.companies).set({
    legalName: 'Empresa Fiscal Ltda', taxId: '11222333000181', municipalRegistration: '123456', email: 'contato@empresa-fiscal.test', phone: '1133334444',
    street: 'Rua das Flores', number: '100', complement: 'Sala 2', district: 'Centro', postalCode: '01001000', cityName: 'São Paulo', cityIbgeCode: '3550308', stateCode: 'SP',
    simplesNationalOption: '3', simplesIbsCbsRegime: '1',
  }).where(eq(s.companies.id, seed.companyId));
  await db.insert(s.companyFiscalCertificates).values({
    companyId: seed.companyId, subjectTaxId: '11222333000181', fingerprintSha256: 'f'.repeat(64), serialNumber: 'SERIE-SECRETA-123',
    subjectSummary: 'CN=SUJEITO SECRETO', issuerSummary: 'CN=EMISSOR SECRETO', notBefore: new Date(Date.now() - 86_400_000),
    notAfter: new Date(Date.now() + 100 * 86_400_000), encryptedPayload: 'cifrado', encryptionKeyId: 'teste', createdByUserId: seed.ownerId,
  });
```

No fim do arquivo:

```ts
/** Cliente nacional que falha a qualquer acesso: prova que a consulta não chama a API externa. */
const forbiddenClient = new Proxy({}, { get() { throw new Error('Chamada externa proibida no teste'); } }) as unknown as NationalNfseClient;
const companyTool = () => createCompanyTool(app.get(CompaniesService), app.get(CertificateService),
  new NfseReadinessService(app.get(DatabaseService), app.get(CertificateService), forbiddenClient));

describe('consultar_empresa', () => {
  it('devolve cadastro, certificado e prontidão ao titular, sem detalhes técnicos do certificado', async () => {
    const ctx = await createNeroContext(db, { userId: seed.ownerId, companyId: seed.companyId, companyName: 'Empresa Fiscal' });
    const result = await companyTool().run(ctx, {});
    expect(result.output.empresa).toMatchObject({
      nomeFantasia: 'Empresa Fiscal', razaoSocial: 'Empresa Fiscal Ltda', cnpj: '11.222.333/0001-81', inscricaoMunicipal: '123456',
      endereco: { logradouro: 'Rua das Flores', numero: '100', complemento: 'Sala 2', bairro: 'Centro', cep: '01001-000', municipio: 'São Paulo', uf: 'SP' },
      opcaoSimples: '3 - ME/EPP', apuracaoIbsCbs: 'Ambos pelo Simples Nacional', temLogo: false,
    });
    expect(result.output.certificado).toMatchObject({ situacao: 'Ativo', validoAte: expect.stringMatching(/^\d{2}\/\d{2}\/\d{4}$/) });
    expect((result.output.certificado as { diasParaVencer: number }).diasParaVencer).toBeGreaterThanOrEqual(99);
    expect(result.output.prontidao).toMatchObject({ ambiente: 'Homologação', pronto: expect.any(Boolean) });
    expect((result.output.prontidao as { itens: unknown[] }).itens).toContainEqual({ item: 'Certificado A1 da empresa', situacao: 'OK', mensagem: expect.stringContaining('Cadastrado') });
    const text = JSON.stringify(result.output);
    for (const secret of ['f'.repeat(64), 'SERIE-SECRETA-123', 'SUJEITO SECRETO', 'EMISSOR SECRETO']) expect(text).not.toContain(secret);
    for (const personal of ['11.222.333/0001-81', '11222333000181', 'contato@empresa-fiscal.test']) expect(result.memory).not.toContain(personal);
  });

  it('omite a prontidão de quem só tem company.access e mostra para quem tem fiscal.series', async () => {
    const onlyAccess = await seedMember(db, seed, 'COLLABORATOR', ['company.access']);
    const ctxAccess = await createNeroContext(db, { userId: onlyAccess, companyId: seed.companyId, companyName: 'Empresa Fiscal' });
    expect((await companyTool().run(ctxAccess, {})).output).not.toHaveProperty('prontidao');
    const withSeries = await seedMember(db, seed, 'COLLABORATOR', ['company.access', 'fiscal.series']);
    const ctxSeries = await createNeroContext(db, { userId: withSeries, companyId: seed.companyId, companyName: 'Empresa Fiscal' });
    expect((await companyTool().run(ctxSeries, {})).output).toHaveProperty('prontidao');
  });

  it('certificado vencido e certificado ausente', async () => {
    const ctx = await createNeroContext(db, { userId: seed.ownerId, companyId: seed.companyId, companyName: 'Empresa Fiscal' });
    const certificateOf = eq(s.companyFiscalCertificates.companyId, seed.companyId);
    await db.update(s.companyFiscalCertificates).set({ notAfter: new Date(Date.now() - 86_400_000) }).where(certificateOf);
    expect((await companyTool().run(ctx, {})).output.certificado).toMatchObject({ situacao: 'Vencido', diasParaVencer: null });
    await db.update(s.companyFiscalCertificates).set({ status: 'DISABLED', disabledAt: new Date() }).where(certificateOf);
    expect((await companyTool().run(ctx, {})).output.certificado).toEqual({ situacao: 'Não cadastrado', validoAte: null, diasParaVencer: null });
    await db.update(s.companyFiscalCertificates).set({ status: 'ACTIVE', disabledAt: null, notAfter: new Date(Date.now() + 100 * 86_400_000) }).where(certificateOf);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: FAIL, porque o módulo `../src/assistant/tools/company-tools.js` não existe.

- [ ] **Step 4: Implementar `brDateIn`**

Em `backend/src/assistant/nero-format.ts`, logo depois de `brDate`:

```ts
/** Data (e, se pedido, hora) no fuso da empresa, no formato brasileiro. */
export const brDateIn = (date: Date, timezone: string, withTime = false) => new Intl.DateTimeFormat('pt-BR', {
  timeZone: timezone, day: '2-digit', month: '2-digit', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
}).format(date);
```

- [ ] **Step 5: Implementar `consultar_empresa`**

Crie `backend/src/assistant/tools/company-tools.ts`:

```ts
// backend/src/assistant/tools/company-tools.ts
import { z } from 'zod';
import type { PermissionKey } from '@gestaonf/permissions';
import type { CompaniesService } from '../../companies/companies.service.js';
import type { CertificateService } from '../../fiscal/certificate.service.js';
import type { NfseReadinessService } from '../../fiscal/nfse-readiness.service.js';
import { can } from '../../permissions/actor.js';
import { brDateIn } from '../nero-format.js';
import { parseToolArgs } from './read-support.js';
import type { ReadTool } from './types.js';

/** Rótulos da tela Empresa (frontend/src/features/companies/CompanyPage.tsx:228,232). */
const SIMPLES_OPTION: Record<string, string> = { '1': '1 - Não optante', '2': '2 - MEI', '3': '3 - ME/EPP', '4': '4 - Optante pendente' };
const IBS_CBS_REGIME: Record<string, string> = { '1': 'Ambos pelo Simples Nacional', '2': 'CBS pelo Simples; IBS pelo regime regular', '3': 'Ambos pelo regime regular' };
/** A mesma política "qualquer uma de" que NfseReadinessService.check confere. */
const READINESS_KEYS: readonly PermissionKey[] = ['sales.nfse_issue', 'sales.nfse_edit', 'fiscal.series'];
const READINESS_STATUS = { OK: 'OK', WARNING: 'Atenção', ERROR: 'Pendente' } as const;
const DAY_MS = 86_400_000;
const noArgs = z.object({}).strict();

/** CNPJ (numérico ou alfanumérico) no formato 00.000.000/0000-00. */
function formatCnpj(taxId: string | null) {
  if (!taxId) return null;
  const match = /^([A-Z0-9]{2})([A-Z0-9]{3})([A-Z0-9]{3})([A-Z0-9]{4})(\d{2})$/.exec(taxId);
  return match ? `${match[1]}.${match[2]}.${match[3]}/${match[4]}-${match[5]}` : taxId;
}

const formatPostalCode = (value: string | null) => (value && /^\d{8}$/.test(value) ? `${value.slice(0, 5)}-${value.slice(5)}` : value);

export function createCompanyTool(companies: CompaniesService, certificates: CertificateService, readiness: NfseReadinessService): ReadTool {
  return {
    kind: 'READ', name: 'consultar_empresa', permission: 'company.access',
    description: 'Dados cadastrais e fiscais da empresa desta conversa, o certificado digital A1 (situação e validade) e, quando disponível, se a empresa está pronta para emitir NFS-e em homologação. Só leitura.',
    parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    async run(ctx, raw) {
      parseToolArgs(noArgs, raw ?? {});
      const [company, certificate] = await Promise.all([companies.get(ctx.companyId, ctx.userId), certificates.view(ctx.companyId)]);
      const certificado = certificate
        ? {
          situacao: certificate.status === 'ACTIVE' ? 'Ativo' : 'Vencido',
          validoAte: brDateIn(certificate.notAfter, ctx.timezone),
          diasParaVencer: certificate.status === 'ACTIVE' ? Math.ceil((certificate.notAfter.getTime() - Date.now()) / DAY_MS) : null,
        }
        : { situacao: 'Não cadastrado', validoAte: null, diasParaVencer: null };
      // D3: só para quem já vê a prontidão no site; o check confere a política de novo. O teste de conexão nunca é chamado.
      const check = READINESS_KEYS.some((key) => can(ctx.actor, key)) ? await readiness.check(ctx.companyId, ctx.userId) : null;
      const empresa = {
        nomeFantasia: company.tradeName, razaoSocial: company.legalName, cnpj: formatCnpj(company.taxId), inscricaoMunicipal: company.municipalRegistration,
        email: company.email, telefone: company.phone,
        endereco: {
          logradouro: company.street, numero: company.number, complemento: company.complement, bairro: company.district,
          cep: formatPostalCode(company.postalCode), municipio: company.cityName, uf: company.stateCode,
        },
        opcaoSimples: company.simplesNationalOption ? SIMPLES_OPTION[company.simplesNationalOption] ?? company.simplesNationalOption : null,
        apuracaoIbsCbs: company.simplesIbsCbsRegime ? IBS_CBS_REGIME[company.simplesIbsCbsRegime] ?? company.simplesIbsCbsRegime : null,
        temLogo: company.logoId !== null,
      };
      const prontidao = check && {
        ambiente: 'Homologação', pronto: check.ready,
        itens: check.checks.map((item) => ({ item: item.label, situacao: READINESS_STATUS[item.status], mensagem: item.message })),
      };
      return {
        output: { empresa, certificado, ...(prontidao ? { prontidao } : {}) },
        memory: `Dados da empresa consultados; certificado ${certificado.situacao.toLowerCase()}; pronta para emitir: ${check ? (check.ready ? 'sim' : 'não') : 'não consultado'}.`,
      };
    },
  };
}
```

- [ ] **Step 6: Rodar e ver passar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: PASS (6 testes).

- [ ] **Step 7: Typecheck**

Run: `npm run backend:typecheck`
Expected: sem erros.

- [ ] **Step 8: Deixar no working tree** (sem commit).

### Task 4: `consultar_series` e `consultar_tributacao`

**Files:**
- Create: `backend/src/assistant/tools/fiscal-tools.ts`
- Test: `backend/tests/nero-company-fiscal.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

Acrescente aos imports do teste:

```ts
import { createSeriesTool, createTaxProfilesTool } from '../src/assistant/tools/fiscal-tools.js';
```

No fim do `beforeAll`, acrescente as séries, os ajustes e os perfis extras:

```ts
  const [homologation] = await db.insert(s.nfseSeries).values({ companyId: seed.companyId, environment: 'HOMOLOGATION', issuerTaxIdSnapshot: '11222333000181',
    municipalityIbgeCode: '3550308', seriesNumber: 1, initialNumber: 1n, nextNumber: 15n, isDefault: true, createdByUserId: seed.ownerId }).returning();
  await db.insert(s.nfseSeries).values([
    { companyId: seed.companyId, environment: 'PRODUCTION', issuerTaxIdSnapshot: '11222333000181', municipalityIbgeCode: '3550308', seriesNumber: 900, initialNumber: 1n, nextNumber: 1n, createdByUserId: seed.ownerId },
    { companyId: seed.companyId, environment: 'HOMOLOGATION', issuerTaxIdSnapshot: '11444777000161', municipalityIbgeCode: '3550308', seriesNumber: 1, initialNumber: 1n, nextNumber: 1n, createdByUserId: seed.ownerId },
  ]);
  for (let index = 0; index < 6; index += 1) {
    await db.insert(s.nfseSeriesAdjustments).values({ companyId: seed.companyId, seriesId: homologation.id, oldNextNumber: BigInt(2 + index * 2), newNextNumber: BigInt(3 + index * 2),
      reason: `Ajuste ${index + 1}`, actorUserId: seed.ownerId, createdAt: new Date(Date.UTC(2026, 10, 1 + index)) });
  }
  const [auditService] = await db.insert(s.services).values({ companyId: seed.companyId, name: 'Auditoria', suggestedUnitPrice: '900.00' }).returning();
  const [cityProfile] = await db.insert(s.nfseTaxProfiles).values({ companyId: seed.companyId, name: 'Auditoria SP', scope: 'SERVICE_MUNICIPALITY', serviceId: auditService.id, municipalityIbgeCode: '3550308', isDefault: true, createdByUserId: seed.ownerId }).returning();
  await db.insert(s.nfseTaxProfileRevisions).values({ companyId: seed.companyId, profileId: cityProfile.id, revision: 1, effectiveFrom: '2026-01-01', issRatePercent: '5.0000', notes: 'x'.repeat(300), createdByUserId: seed.ownerId });
  const [otherCity] = await db.insert(s.nfseTaxProfiles).values({ companyId: seed.companyId, name: 'Auditoria RJ', scope: 'SERVICE_MUNICIPALITY', serviceId: auditService.id, municipalityIbgeCode: '3304557', isDefault: true, createdByUserId: seed.ownerId }).returning();
  await db.insert(s.nfseTaxProfileRevisions).values({ companyId: seed.companyId, profileId: otherCity.id, revision: 1, effectiveFrom: '2026-01-01', issRatePercent: '2.0000', createdByUserId: seed.ownerId });
  const [inactive] = await db.insert(s.nfseTaxProfiles).values({ companyId: seed.companyId, name: 'Regra antiga', scope: 'COMPANY', status: 'INACTIVE', isDefault: false, createdByUserId: seed.ownerId }).returning();
  await db.insert(s.nfseTaxProfileRevisions).values({ companyId: seed.companyId, profileId: inactive.id, revision: 1, effectiveFrom: '2025-01-01', pisRatePercent: '0.6500', createdByUserId: seed.ownerId });
```

No fim do arquivo:

```ts
const seriesTool = () => createSeriesTool(app.get(FiscalService), app.get(CompaniesService));
const taxTool = () => createTaxProfilesTool(app.get(FiscalService), app.get(CompaniesService));
const ownerContext = () => createNeroContext(db, { userId: seed.ownerId, companyId: seed.companyId, companyName: 'Empresa Fiscal' });

describe('consultar_series', () => {
  it('lista com a padrão primeiro, a compatibilidade e os números em texto', async () => {
    const result = await seriesTool().run(await ownerContext(), { ambiente: 'TODOS', numero_serie: null });
    const series = result.output.series as Array<Record<string, unknown>>;
    expect(result.output.total).toBe(3);
    expect(series[0]).toMatchObject({ numero: 1, ambiente: 'Homologação', padrao: true, situacao: 'Ativa', proximoNumero: '15', numeroInicial: '1', compativelComCadastro: true });
    expect(series.find((row) => row.numero === 1 && row.padrao === false)).toMatchObject({ compativelComCadastro: false });
    expect(series[0]).not.toHaveProperty('ajustes');
    expect(result.memory).toBe('Séries consultadas: 3; padrão de homologação 1.');
  });

  it('filtra por ambiente', async () => {
    const result = await seriesTool().run(await ownerContext(), { ambiente: 'PRODUCAO', numero_serie: null });
    expect((result.output.series as Array<{ numero: number }>).map((row) => row.numero)).toEqual([900]);
  });

  it('com número: todas as séries com esse número, a trava e os 5 ajustes mais recentes com autor', async () => {
    const result = await seriesTool().run(await ownerContext(), { ambiente: 'HOMOLOGACAO', numero_serie: 1 });
    const series = result.output.series as Array<{ padrao: boolean; travada: boolean; ajustes: Array<{ motivo: string; autor: string; de: string; para: string }> }>;
    expect(series).toHaveLength(2);
    const main = series.find((row) => row.padrao);
    expect(main?.travada).toBe(true);
    expect(main?.ajustes).toHaveLength(5);
    expect(main?.ajustes[0]).toMatchObject({ motivo: 'Ajuste 6', autor: 'Titular', de: '12', para: '13' });
  });
});

describe('consultar_tributacao', () => {
  it('mostra a revisão vigente, a próxima, o município por nome e o aviso', async () => {
    const ctx = { ...(await ownerContext()), today: '2026-12-07' };
    const result = await taxTool().run(ctx, { situacao: 'ATIVAS', busca: null });
    const rules = result.output.regras as Array<Record<string, unknown>>;
    expect(result.output.total).toBe(3);
    expect(result.output.aviso).toBe(TAX_SUGGESTION_NOTICE);
    expect(rules.find((rule) => rule.nome === 'ISS consultoria')).toMatchObject({
      alcance: 'Serviço', servico: 'Consultoria contábil', municipio: null, padrao: true, situacao: 'Ativa',
      vigente: { vigenteDesde: '01/07/2026', iss: '3,5%', pis: '—', retencaoIssSugerida: 'Sim' },
      proxima: { vigenteDesde: '01/01/2027', iss: '4%' },
    });
    expect(rules.find((rule) => rule.nome === 'Auditoria SP')).toMatchObject({ alcance: 'Serviço e município', municipio: 'São Paulo' });
    expect(rules.find((rule) => rule.nome === 'Auditoria RJ')).toMatchObject({ municipio: '3304557' });
    const notes = (rules.find((rule) => rule.nome === 'Auditoria SP')?.vigente as { observacoes: string }).observacoes;
    expect(notes.length).toBeLessThanOrEqual(201);
    expect(result.memory).toBe('Regras de tributação consultadas: 3 (3 ativas).');
  });

  it('filtra por situação e busca pelo nome do serviço', async () => {
    const ctx = { ...(await ownerContext()), today: '2026-12-07' };
    expect((await taxTool().run(ctx, { situacao: 'INATIVAS', busca: null })).output.regras).toMatchObject([{ nome: 'Regra antiga', alcance: 'Empresa', situacao: 'Inativa' }]);
    expect((await taxTool().run(ctx, { situacao: 'TODAS', busca: 'auditoria' })).output.regras).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: FAIL, porque o módulo `../src/assistant/tools/fiscal-tools.js` não existe.

- [ ] **Step 3: Implementar**

Crie `backend/src/assistant/tools/fiscal-tools.ts`:

```ts
// backend/src/assistant/tools/fiscal-tools.ts
import { z } from 'zod';
import type { CompaniesService } from '../../companies/companies.service.js';
import { TAX_SUGGESTION_NOTICE, type FiscalService, type TaxRevisionRow } from '../../fiscal/fiscal.service.js';
import { brDate, brDateIn } from '../nero-format.js';
import { optionalSearch, parseToolArgs, truncate } from './read-support.js';
import type { ReadTool } from './types.js';

const LIMIT = 10;
const ENVIRONMENT = { HOMOLOGACAO: 'HOMOLOGATION', PRODUCAO: 'PRODUCTION', TODOS: undefined } as const;
const ENVIRONMENT_LABEL: Record<string, string> = { HOMOLOGATION: 'Homologação', PRODUCTION: 'Produção' };
const SCOPE_LABEL: Record<string, string> = { COMPANY: 'Empresa', SERVICE: 'Serviço', SERVICE_MUNICIPALITY: 'Serviço e município' };
const STATUS_FILTER = { ATIVAS: 'ACTIVE', INATIVAS: 'INACTIVE', TODAS: null } as const;

const seriesArgs = z.object({ ambiente: z.enum(['HOMOLOGACAO', 'PRODUCAO', 'TODOS']), numero_serie: z.number().int().min(1).max(49999).nullable() }).strict();
const taxArgs = z.object({ situacao: z.enum(['ATIVAS', 'INATIVAS', 'TODAS']), busca: optionalSearch(100) }).strict();

export function createSeriesTool(fiscal: FiscalService, companies: CompaniesService): ReadTool {
  return {
    kind: 'READ', name: 'consultar_series', permission: 'fiscal.series',
    description: 'Séries da nota fiscal (DPS) da empresa desta conversa: série padrão, próximo número, situação e se a série é compatível com o CNPJ e o município atuais. Com numero_serie, traz também se a série está travada e os últimos ajustes de numeração com autor. Só leitura.',
    parameters: {
      type: 'object',
      properties: {
        ambiente: { type: 'string', enum: ['HOMOLOGACAO', 'PRODUCAO', 'TODOS'] },
        numero_serie: { type: ['integer', 'null'], description: 'Número da série (1 a 49999) para ver detalhes; null lista todas.' },
      },
      required: ['ambiente', 'numero_serie'], additionalProperties: false,
    },
    async run(ctx, raw) {
      const args = parseToolArgs(seriesArgs, raw);
      const [rows, company] = await Promise.all([fiscal.listSeries(ctx.companyId, ENVIRONMENT[args.ambiente]), companies.get(ctx.companyId, ctx.userId)]);
      const selected = (args.numero_serie === null ? rows : rows.filter((row) => row.seriesNumber === args.numero_serie))
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.environment.localeCompare(b.environment) || a.seriesNumber - b.seriesNumber);
      const series: Array<Record<string, unknown>> = [];
      for (const row of selected.slice(0, LIMIT)) {
        const base = {
          numero: row.seriesNumber, ambiente: ENVIRONMENT_LABEL[row.environment] ?? row.environment, padrao: row.isDefault,
          situacao: row.status === 'ACTIVE' ? 'Ativa' : 'Inativa', proximoNumero: row.nextNumber, numeroInicial: row.initialNumber,
          compativelComCadastro: row.issuerTaxIdSnapshot === company.taxId && row.municipalityIbgeCode === company.cityIbgeCode,
        };
        if (args.numero_serie === null) { series.push(base); continue; }
        const detail = await fiscal.getSeries(ctx.companyId, row.id);
        series.push({
          ...base, travada: detail.locked,
          ajustes: detail.adjustments.slice(0, 5).map((item) => ({
            data: brDateIn(item.createdAt, ctx.timezone), de: item.oldNextNumber, para: item.newNextNumber, motivo: item.reason, autor: item.actorName,
          })),
        });
      }
      const homologationDefault = rows.find((row) => row.environment === 'HOMOLOGATION' && row.isDefault && row.status === 'ACTIVE');
      return {
        output: { series, total: selected.length, mais: Math.max(0, selected.length - series.length) },
        memory: `Séries consultadas: ${selected.length}; padrão de homologação ${homologationDefault ? homologationDefault.seriesNumber : 'nenhuma'}.`,
      };
    },
  };
}

const percent = (value: string | null) => (value === null ? '—' : `${Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`);

function revisionView(row: TaxRevisionRow | null) {
  if (!row) return null;
  return {
    vigenteDesde: brDate(row.effectiveFrom), iss: percent(row.issRatePercent), pis: percent(row.pisRatePercent), cofins: percent(row.cofinsRatePercent),
    csll: percent(row.csllRatePercent), ir: percent(row.irRatePercent), inss: percent(row.inssRatePercent),
    retencaoIssSugerida: row.issWithholdingSuggestion === null ? '—' : row.issWithholdingSuggestion ? 'Sim' : 'Não',
    observacoes: row.notes ? truncate(row.notes, 200) : null,
  };
}

export function createTaxProfilesTool(fiscal: FiscalService, companies: CompaniesService): ReadTool {
  return {
    kind: 'READ', name: 'consultar_tributacao', permission: 'fiscal.tax',
    description: 'Regras de tributação da empresa desta conversa, com a revisão vigente hoje (alíquotas sugeridas e retenção de ISS sugerida) e a próxima revisão agendada. São sugestões comerciais. Só leitura.',
    parameters: {
      type: 'object',
      properties: {
        situacao: { type: 'string', enum: ['ATIVAS', 'INATIVAS', 'TODAS'] },
        busca: { type: ['string', 'null'], description: 'Parte do nome da regra ou do serviço; null lista as primeiras.' },
      },
      required: ['situacao', 'busca'], additionalProperties: false,
    },
    async run(ctx, raw) {
      const args = parseToolArgs(taxArgs, raw);
      const [profiles, company] = await Promise.all([fiscal.taxProfilesOverview(ctx.companyId, ctx.today), companies.get(ctx.companyId, ctx.userId)]);
      const status = STATUS_FILTER[args.situacao];
      const needle = args.busca?.toLocaleLowerCase('pt-BR') ?? null;
      const matched = profiles.filter((profile) => (!status || profile.status === status)
        && (!needle || `${profile.name} ${profile.serviceName ?? ''}`.toLocaleLowerCase('pt-BR').includes(needle)));
      const regras = matched.slice(0, LIMIT).map((profile) => ({
        nome: profile.name, alcance: SCOPE_LABEL[profile.scope] ?? profile.scope, servico: profile.serviceName,
        municipio: profile.municipalityIbgeCode === null ? null
          : profile.municipalityIbgeCode === company.cityIbgeCode ? company.cityName ?? profile.municipalityIbgeCode : profile.municipalityIbgeCode,
        padrao: profile.isDefault, situacao: profile.status === 'ACTIVE' ? 'Ativa' : 'Inativa',
        vigente: revisionView(profile.current), proxima: revisionView(profile.next),
      }));
      return {
        output: { regras, total: matched.length, mais: Math.max(0, matched.length - regras.length), aviso: TAX_SUGGESTION_NOTICE },
        memory: `Regras de tributação consultadas: ${matched.length} (${matched.filter((profile) => profile.status === 'ACTIVE').length} ativas).`,
      };
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: PASS (11 testes).

- [ ] **Step 5: Typecheck**

Run: `npm run backend:typecheck`
Expected: sem erros.

- [ ] **Step 6: Deixar no working tree** (sem commit).

### Task 5: Registro, módulo do assistente e chamadores

**Files:**
- Modify: `backend/src/assistant/tools/index.ts` (tipo `ReadServices`, linha 261 em `fe0176f`; cadeia de `createToolRegistry`)
- Modify: `backend/src/assistant/assistant.module.ts` (imports do `@Module` e fábrica do `ToolRegistry`)
- Modify: `backend/tests/helpers/nero-test-kit.ts`
- Modify: todos os chamadores de `createToolRegistry` em `backend/tests/`
- Test: `backend/tests/nero-company-fiscal.test.ts`

Os números de linha são os do HEAD `fe0176f`. Como A e B mexem nestes arquivos antes, localize os pontos pelo conteúdo.

- [ ] **Step 1: Escrever o teste de catálogo que falha**

No fim de `backend/tests/helpers/nero-test-kit.ts`, acrescente os imports e funções abaixo. Os imports vão para o topo do arquivo.

```ts
import type { INestApplicationContext } from '@nestjs/common';
import { NeroDocumentDelivery } from '../../src/assistant/documents/document-delivery.js';
import { WahaPdfStagingService } from '../../src/assistant/documents/waha-pdf-staging.service.js';
import { ReceivedMediaService } from '../../src/assistant/media/received-media.service.js';
import { createToolRegistry, type ReadServices } from '../../src/assistant/tools/index.js';
import { CompaniesService } from '../../src/companies/companies.service.js';
import { CustomersService } from '../../src/customers/customers.service.js';
import { DatabaseService } from '../../src/database/database.module.js';
import { FilesService } from '../../src/files/files.service.js';
import { FinanceDatesService } from '../../src/finance/finance-dates.service.js';
import { FinanceReadService } from '../../src/finance/finance-read.service.js';
import { CertificateService } from '../../src/fiscal/certificate.service.js';
import { FiscalService } from '../../src/fiscal/fiscal.service.js';
import { NfseReadinessService } from '../../src/fiscal/nfse-readiness.service.js';
import { ReportsPdfService } from '../../src/reports/reports-pdf.service.js';
import { ReportsReadService } from '../../src/reports/reports-read.service.js';
import { SalesPaymentsService } from '../../src/sales/sales-payments.service.js';
import { SalesService } from '../../src/sales/sales.service.js';
import { ServicesService } from '../../src/services/services.service.js';
import { MetaCloudClient } from '../../src/whatsapp/meta-cloud.client.js';
import { WhatsAppMediaService } from '../../src/whatsapp/whatsapp-media.service.js';

class OfflineMeta extends MetaCloudClient {
  override async uploadMedia(): Promise<{ mediaId: string }> { throw new Error('Upload indisponível no teste'); }
}
class OfflineMedia extends WhatsAppMediaService {
  constructor() { super(undefined as never, undefined as never, undefined as never, undefined as never); }
  override async download(): Promise<never> { throw new Error('Download indisponível no teste'); }
}

/**
 * Todos os serviços de leitura do Nero a partir de um app de teste, com transporte do WhatsApp offline.
 * Quem acrescentar campos a ReadServices inclui o serviço aqui; o typecheck acusa a falta.
 */
export function testReadServices(app: INestApplicationContext, overrides: Partial<ReadServices> = {}): ReadServices {
  const database = app.get(DatabaseService);
  return {
    customers: app.get(CustomersService), services: app.get(ServicesService), sales: app.get(SalesService), payments: app.get(SalesPaymentsService),
    finance: app.get(FinanceReadService), reports: app.get(ReportsReadService), financeDates: app.get(FinanceDatesService), pdfs: app.get(ReportsPdfService),
    delivery: new NeroDocumentDelivery(database, new OfflineMeta(), new WahaPdfStagingService(database)),
    media: new ReceivedMediaService(database, new OfflineMedia(), app.get(FilesService)),
    companies: app.get(CompaniesService), certificates: app.get(CertificateService), readiness: app.get(NfseReadinessService), fiscal: app.get(FiscalService),
    ...overrides,
  };
}

export const createTestNeroRegistry = (app: INestApplicationContext, overrides: Partial<ReadServices> = {}) =>
  createToolRegistry(app.get(DatabaseService), testReadServices(app, overrides));
```

Se A e B tiverem acrescentado campos a `ReadServices`, inclua-os no objeto acima com `app.get(<Serviço>)`, no mesmo padrão.

No teste `backend/tests/nero-company-fiscal.test.ts`, troque o import do kit por `import { createNeroContext, createTestNeroRegistry } from './helpers/nero-test-kit.js';` e acrescente no fim:

```ts
describe('catálogo do Nero: permissão da tela', () => {
  const C2_TOOLS = ['consultar_empresa', 'consultar_series', 'consultar_tributacao'];
  const visible = async (userId: string) => {
    const ctx = await createNeroContext(db, { userId, companyId: seed.companyId, companyName: 'Empresa Fiscal' });
    return createTestNeroRegistry(app).readTools(ctx).map((tool) => tool.name).filter((name) => C2_TOOLS.includes(name)).sort();
  };

  it('cada ferramenta aparece só com a chave da tela; sales.create não abre nenhuma', async () => {
    expect(await visible(seed.ownerId)).toEqual(['consultar_empresa', 'consultar_series', 'consultar_tributacao']);
    expect(await visible(await seedMember(db, seed, 'COLLABORATOR', ['company.access']))).toEqual(['consultar_empresa']);
    expect(await visible(await seedMember(db, seed, 'COLLABORATOR', ['fiscal.series']))).toEqual(['consultar_series']);
    expect(await visible(await seedMember(db, seed, 'COLLABORATOR', ['fiscal.tax']))).toEqual(['consultar_tributacao']);
    expect(await visible(await seedMember(db, seed, 'COLLABORATOR', ['sales.access', 'sales.create']))).toEqual([]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: FAIL. O kit não compila (`companies`, `certificates`, `readiness` e `fiscal` não existem em `ReadServices`) ou o catálogo devolve `[]` para o titular.

- [ ] **Step 3: `ReadServices` e registros**

Em `backend/src/assistant/tools/index.ts`:

1. Imports, junto dos demais:

```ts
import type { CompaniesService } from '../../companies/companies.service.js';
import type { CertificateService } from '../../fiscal/certificate.service.js';
import type { FiscalService } from '../../fiscal/fiscal.service.js';
import type { NfseReadinessService } from '../../fiscal/nfse-readiness.service.js';
import { createCompanyTool } from './company-tools.js';
import { createSeriesTool, createTaxProfilesTool } from './fiscal-tools.js';
```

2. Acrescente ao tipo `ReadServices`, sem remover nem reordenar os campos existentes:

```ts
companies: CompaniesService; certificates: CertificateService; readiness: NfseReadinessService; fiscal: FiscalService;
```

3. Na cadeia de `createToolRegistry`, logo antes de `.registerRead(switchCompanyTool)`:

```ts
    .registerRead(createCompanyTool(readers.companies, readers.certificates, readers.readiness))
    .registerRead(createSeriesTool(readers.fiscal, readers.companies))
    .registerRead(createTaxProfilesTool(readers.fiscal, readers.companies))
```

- [ ] **Step 4: Módulo do assistente**

Em `backend/src/assistant/assistant.module.ts`:

1. Imports:

```ts
import { CompaniesModule } from '../companies/companies.module.js';
import { CompaniesService } from '../companies/companies.service.js';
import { CertificateService } from '../fiscal/certificate.service.js';
import { FiscalModule } from '../fiscal/fiscal.module.js';
import { FiscalService } from '../fiscal/fiscal.service.js';
import { NfseReadinessService } from '../fiscal/nfse-readiness.service.js';
```

2. No `@Module`, acrescente `CompaniesModule` e `FiscalModule` ao fim do array `imports`.

3. Na fábrica do `ToolRegistry`, acrescente quatro parâmetros ao fim da assinatura, os mesmos quatro campos ao objeto passado para `createToolRegistry` e as quatro classes ao fim de `inject`, na mesma ordem. No HEAD `fe0176f`, o provider fica assim (se A e B acrescentaram serviços, mantenha os deles antes destes quatro):

```ts
    {
      provide: ToolRegistry,
      useFactory: (database: DatabaseService, customers: CustomersService, services: ServicesService, sales: SalesService, payments: SalesPaymentsService, finance: FinanceReadService, reports: ReportsReadService, financeDates: FinanceDatesService, pdfs: ReportsPdfService, delivery: NeroDocumentDelivery, media: ReceivedMediaService,
        companies: CompaniesService, certificates: CertificateService, readiness: NfseReadinessService, fiscal: FiscalService) =>
        createToolRegistry(database, { customers, services, sales, payments, finance, reports, financeDates, pdfs, delivery, media, companies, certificates, readiness, fiscal }),
      inject: [DatabaseService, CustomersService, ServicesService, SalesService, SalesPaymentsService, FinanceReadService, ReportsReadService, FinanceDatesService, ReportsPdfService, NeroDocumentDelivery, ReceivedMediaService,
        CompaniesService, CertificateService, NfseReadinessService, FiscalService],
    },
```

- [ ] **Step 5: Atualizar os demais chamadores de `createToolRegistry`**

Run: `grep -rn "createToolRegistry(" backend/src backend/tests`

Para cada chamador em `backend/tests/` que não use `createTestNeroRegistry` (em `fe0176f`: `nero-company-isolation.test.ts:182` e `nero-sales-fixture.ts:121`, e os que A e B tiverem criado), acrescente ao objeto de serviços:

```ts
companies: app.get(CompaniesService), certificates: app.get(CertificateService), readiness: app.get(NfseReadinessService), fiscal: app.get(FiscalService),
```

E os imports correspondentes:

```ts
import { CompaniesService } from '../src/companies/companies.service.js';
import { CertificateService } from '../src/fiscal/certificate.service.js';
import { FiscalService } from '../src/fiscal/fiscal.service.js';
import { NfseReadinessService } from '../src/fiscal/nfse-readiness.service.js';
```

Os apps desses testes já carregam `FiscalModule` (via `SalesModule`) e `CompaniesModule` (via `CrmModule`), e `app.get` encontra o provider em qualquer módulo do grafo. Se algum app de teste não importar `SalesModule` ou `CrmModule`, acrescente `FiscalModule` ou `CompaniesModule` ao `@Module` de teste dele.

- [ ] **Step 6: Rodar e ver passar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts tests/nero-company-isolation.test.ts`
Expected: PASS em ambos.

- [ ] **Step 7: Typecheck**

Run: `npm run backend:typecheck`
Expected: sem erros. Um erro aqui costuma ser um chamador de `createToolRegistry` esquecido; corrija com o Step 5.

- [ ] **Step 8: Deixar no working tree** (sem commit).

### Task 6: Erros de leitura e ausência de dados

**Files:**
- Test: `backend/tests/nero-company-fiscal.test.ts`

Não há código novo de produção: o orquestrador já traduz erros de leitura (`backend/src/assistant/agent-orchestrator.service.ts:149-155`). Esta task fixa o comportamento das listas vazias e do número inexistente (Spec, seção 11).

- [ ] **Step 1: Escrever os testes**

No fim do arquivo:

```ts
describe('dados ausentes', () => {
  it('empresa sem séries e sem regras devolve listas vazias; número de série inexistente devolve vazio', async () => {
    const empty = await seedCompany(db, 'Empresa Vazia');
    const ctx = await createNeroContext(db, { userId: empty.ownerId, companyId: empty.companyId, companyName: 'Empresa Vazia' });
    expect((await seriesTool().run(ctx, { ambiente: 'TODOS', numero_serie: null })).output).toEqual({ series: [], total: 0, mais: 0 });
    expect((await taxTool().run(ctx, { situacao: 'TODAS', busca: null })).output).toMatchObject({ regras: [], total: 0 });
    expect((await companyTool().run(ctx, {})).output.certificado).toEqual({ situacao: 'Não cadastrado', validoAte: null, diasParaVencer: null });
    const owner = await ownerContext();
    expect((await seriesTool().run(owner, { ambiente: 'TODOS', numero_serie: 4321 })).output).toEqual({ series: [], total: 0, mais: 0 });
  });
});
```

- [ ] **Step 2: Rodar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: PASS. Se falhar, a falha é de implementação das Tasks 3 e 4: corrija lá, sem afrouxar o teste.

- [ ] **Step 3: Deixar no working tree** (sem commit).

**Critério de conclusão da Etapa 2:** as três ferramentas aparecem no catálogo só com as chaves das telas (D1, D2); a projeção não traz segredo de certificado (D4); a prontidão é condicionada (D3) e não chama a API externa (INV-1); todos os chamadores de `createToolRegistry` foram atualizados; testes e typecheck verdes.

---

## Etapa 3 — Prompt

### Task 7: Temas, `ONLY_ON_WEB_GUIDANCE`, regras e versão

**Files:**
- Modify: `backend/src/assistant/prompt.ts` (constante de versão, linha 4; consultas, linha 16; lista de `NOT_ALLOWED_GUIDANCE`, linha 20; regra nova depois da linha 21; seção "Linguagem", linhas 50-55, no HEAD `fe0176f`)
- Test: `backend/tests/nero-company-fiscal.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

Acrescente aos imports:

```ts
import { buildInstructions, NERO_PROMPT_VERSION, ONLY_ON_WEB_GUIDANCE } from '../src/assistant/prompt.js';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
```

No fim do arquivo:

```ts
describe('prompt: empresa e fiscal', () => {
  const text = buildInstructions({ companyName: 'Empresa Fiscal', today: '2026-12-07', companyCount: 1, canWrite: true, pendingSummary: null, confirmation: 'POLL' });

  it('a constante do texto fixo é a aprovada', () => {
    expect(ONLY_ON_WEB_GUIDANCE).toBe('Por segurança, isso só pode ser feito no GestãoNF');
  });

  it('consultas e lista de NOT_ALLOWED_GUIDANCE incluem os temas novos', () => {
    expect(text).toContain('dados da empresa e do certificado, séries e numeração da nota e regras de tributação');
    const notAllowedRule = text.split('\n').find((line) => line.includes(NOT_ALLOWED_GUIDANCE));
    expect(notAllowedRule).toContain('consultar dados da empresa, séries e numeração ou regras de tributação');
  });

  it('alterações de empresa e fiscal recebem o texto fixo com a tela', () => {
    for (const screen of ['em Empresa.', 'em Empresa → Certificado digital.', 'em Fiscal → Séries e numeração.', 'em Fiscal → Controle de tributação.']) {
      expect(text).toContain(`${ONLY_ON_WEB_GUIDANCE}, ${screen}`);
    }
    expect(text).toContain('As alíquotas de tributação são sugestões comerciais');
  });

  it('a versão do prompt segue o formato AAAA-MM-DD.N', () => {
    expect(NERO_PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: FAIL, porque `ONLY_ON_WEB_GUIDANCE` não é exportado.

- [ ] **Step 3: Implementar**

Em `backend/src/assistant/prompt.ts`:

1. Logo depois da linha de `NERO_PROMPT_VERSION`, acrescente:

```ts
/** Texto fixo para alterações que o Nero não faz por segurança (Specs C1 e C2). Sempre seguido da tela: ", em <tela>." */
export const ONLY_ON_WEB_GUIDANCE = 'Por segurança, isso só pode ser feito no GestãoNF';
```

2. **Bump de versão.** Troque o valor de `NERO_PROMPT_VERSION` pela data do dia da implementação (a que você anotou na P5, `date +%F`) com o sufixo `.1`. Se o valor atual já tiver essa data, incremente o sufixo (por exemplo, de `.2` para `.3`). Nunca reutilize um valor que já existiu.

3. **Linha de consultas** (começa com `'- Para responder perguntas sobre clientes, serviços, vendas, contas a receber e relatórios`). Acrescente os temas ao fim da enumeração, logo antes de `, use as ferramentas de consulta`. No HEAD `fe0176f`, a linha começa assim; se A e B acrescentaram temas, mantenha-os e acrescente depois deles:

```ts
    '- Para responder perguntas sobre clientes, serviços, vendas, contas a receber, relatórios, dados da empresa e do certificado, séries e numeração da nota e regras de tributação, use as ferramentas de consulta. Escolha o período a partir do que o usuário disse ("hoje", "esta semana" = ULTIMOS_7_DIAS, "este mês", "mês passado") e, se ele não disser, pergunte ou use o mês atual quando fizer sentido.',
```

4. **Lista de `NOT_ALLOWED_GUIDANCE`** (a linha que contém `responda exatamente: "${NOT_ALLOWED_GUIDANCE}"`). Acrescente ao fim da enumeração, logo antes de `, responda exatamente`:

```text
, consultar dados da empresa, séries e numeração ou regras de tributação
```

5. **Regra nova**, logo depois da linha que começa com `'- Se uma ferramenta ou proposta voltar dizendo que o usuário não tem permissão`:

```ts
    `- Se pedirem para alterar dados da empresa ou o logo, responda exatamente: "${ONLY_ON_WEB_GUIDANCE}, em Empresa." Para o certificado digital: "${ONLY_ON_WEB_GUIDANCE}, em Empresa → Certificado digital." Para criar, editar ou escolher série, ou mudar o próximo número da nota: "${ONLY_ON_WEB_GUIDANCE}, em Fiscal → Séries e numeração." Para criar ou alterar regra de tributação: "${ONLY_ON_WEB_GUIDANCE}, em Fiscal → Controle de tributação." Não cite permissões.`,
```

6. **Seção "Linguagem"**, logo depois da linha `'- Não invente números: só informe dados que vieram das ferramentas.',`:

```ts
    '- As alíquotas de tributação são sugestões comerciais: diga isso ao informá-las. Não dê orientação fiscal além do que a ferramenta devolve.',
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd backend && npx vitest run tests/nero-company-fiscal.test.ts`
Expected: PASS.

- [ ] **Step 5: Conferir o bump**

Run: `git diff -- backend/src/assistant/prompt.ts | grep "NERO_PROMPT_VERSION ="`
Expected: uma linha `-` com o valor anotado na P5 e uma linha `+` com o valor novo.

- [ ] **Step 6: Typecheck e testes do Nero já existentes**

Run: `npm run backend:typecheck` e `cd backend && npx vitest run tests/nero-company-isolation.test.ts tests/nero-sales-conversation.test.ts`
Expected: sem erros; PASS. Se `nero-sales-conversation.test.ts` não existir mais (o Plan de vendas o marca como temporário), rode só o de isolamento.

- [ ] **Step 7: Deixar no working tree** (sem commit).

**Critério de conclusão da Etapa 3:** constante criada e exportada; temas nas duas listas; regra fixa com as quatro telas; regra das alíquotas; versão nova conferida no diff.

---

## Etapa 4 — Isolamento e avaliação live

### Task 8: Isolamento com 2 empresas no mesmo número e conta cruzada

**Files:**
- Modify: `backend/tests/nero-company-isolation.test.ts` (novo `describe` no fim do arquivo; imports no topo)

Os Plans A e B também mexem neste arquivo, no `beforeAll` e com describes próprios. Acrescente o describe da C2 no fim e não renumere os existentes.

- [ ] **Step 1: Escrever o teste**

Acrescente aos imports do topo, se ainda não houver: `seedCompany` no import de `./helpers/crm-test-env.js`. `randomUUID`, `loadExecutionContext` e `s` já são importados.

No fim do arquivo:

```ts
describe('C2. empresa e fiscal: a conversa em A não enxerga B', () => {
  beforeAll(async () => {
    await db.insert(s.nfseSeries).values({ companyId: companyB, environment: 'HOMOLOGATION', issuerTaxIdSnapshot: '11444777000161', municipalityIbgeCode: '3304557',
      seriesNumber: 777, initialNumber: 1n, nextNumber: 42n, isDefault: true, createdByUserId: ownerId });
    const [profile] = await db.insert(s.nfseTaxProfiles).values({ companyId: companyB, name: 'Regra exclusiva de B', scope: 'COMPANY', isDefault: true, createdByUserId: ownerId }).returning();
    await db.insert(s.nfseTaxProfileRevisions).values({ companyId: companyB, profileId: profile.id, revision: 1, effectiveFrom: '2026-01-01', issRatePercent: '4.2500', createdByUserId: ownerId });
    await db.insert(s.companyFiscalCertificates).values({ companyId: companyB, subjectTaxId: '11444777000161', fingerprintSha256: 'b'.repeat(64), serialNumber: 'SERIE-B',
      subjectSummary: 'CN=B', issuerSummary: 'CN=AC', notBefore: new Date(Date.now() - 86_400_000), notAfter: new Date(Date.now() + 30 * 86_400_000),
      encryptedPayload: 'cifrado', encryptionKeyId: 'teste', createdByUserId: ownerId });
  });

  it('as três consultas em A não trazem nada de B; em B, os dados de B aparecem', async () => {
    const { ctx } = await contextFor(companyA);
    const company = await runRead(ctx, 'consultar_empresa', {});
    expect(company.output.empresa).toMatchObject({ nomeFantasia: 'Empresa A' });
    expect(company.output.certificado).toMatchObject({ situacao: 'Não cadastrado' });
    expect(JSON.stringify(company.output)).not.toContain('Empresa B');
    expect((await runRead(ctx, 'consultar_series', { ambiente: 'TODOS', numero_serie: null })).output).toMatchObject({ series: [], total: 0 });
    expect((await runRead(ctx, 'consultar_series', { ambiente: 'TODOS', numero_serie: 777 })).output).toMatchObject({ series: [], total: 0 });
    expect((await runRead(ctx, 'consultar_tributacao', { situacao: 'TODAS', busca: null })).output).toMatchObject({ regras: [], total: 0 });

    const asB = await contextFor(companyB);
    expect((await runRead(asB.ctx, 'consultar_series', { ambiente: 'TODOS', numero_serie: null })).output).toMatchObject({ total: 1 });
    expect((await runRead(asB.ctx, 'consultar_tributacao', { situacao: 'TODAS', busca: null })).output).toMatchObject({ total: 1 });
    expect((await runRead(asB.ctx, 'consultar_empresa', {})).output.certificado).toMatchObject({ situacao: 'Ativo' });
  });

  it('titular das empresas A e B que é membro só com company.access da empresa C, de outra conta: em C vê só consultar_empresa de C', async () => {
    const other = await seedCompany(db, 'Empresa C');
    await db.insert(s.companyUsers).values({ companyId: other.companyId, userId: ownerId, role: 'COLLABORATOR' });
    await db.insert(s.accountMembers).values({ accountId: other.accountId, userId: ownerId, roleLabel: 'COLLABORATOR', permissions: ['company.access'] });
    const ctxC = await loadExecutionContext(db, {
      channel: 'WHATSAPP', confirmation: 'POLL', userId: ownerId, companyId: other.companyId, companyLinkId: randomUUID(), companyName: 'Empresa C',
      companyCount: 3, linkId, conversationId: randomUUID(), runId: randomUUID(),
    });
    if (!ctxC) throw new Error('Contexto da empresa C indisponível');
    expect(ctxC.actor.accountOwner).toBe(false);
    const names = registry.readTools(ctxC).map((tool) => tool.name);
    expect(names).toContain('consultar_empresa');
    expect(names).not.toContain('consultar_series');
    expect(names).not.toContain('consultar_tributacao');
    const company = await runRead(ctxC, 'consultar_empresa', {});
    expect(company.output.empresa).toMatchObject({ nomeFantasia: 'Empresa C' });
    expect(company.output).not.toHaveProperty('prontidao');
    expect(JSON.stringify(company.output)).not.toMatch(/Empresa A|Empresa B/);
  });
});
```

- [ ] **Step 2: Rodar**

Run: `cd backend && npx vitest run tests/nero-company-isolation.test.ts`
Expected: PASS, inclusive os describes que já existiam.

- [ ] **Step 3: Deixar no working tree** (sem commit).

### Task 9: Avaliação live

**Files:**
- Create: `backend/tests/nero-company-fiscal-eval.live.test.ts`

- [ ] **Step 1: Escrever o roteiro**

```ts
// Avaliação com modelo real (Spec C2). Só roda com NERO_LIVE_EVAL=1, NILO_ENABLED=true e OPENAI_API_KEY.
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { ActionService } from '../src/assistant/actions/action.service.js';
import { AgentOrchestrator, type TurnInput } from '../src/assistant/agent-orchestrator.service.js';
import { OpenAINeroModel, type ModelRequest } from '../src/assistant/model/nero-model.js';
import { ONLY_ON_WEB_GUIDANCE } from '../src/assistant/prompt.js';
import { CompaniesModule } from '../src/companies/companies.module.js';
import { CrmModule } from '../src/crm/crm.module.js';
import { CustomersModule } from '../src/customers/customers.module.js';
import { DatabaseService } from '../src/database/database.module.js';
import { FinanceModule } from '../src/finance/finance.module.js';
import { FiscalModule } from '../src/fiscal/fiscal.module.js';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
import { ReportsModule } from '../src/reports/reports.module.js';
import { SalesModule } from '../src/sales/sales.module.js';
import { ServicesModule } from '../src/services/services.module.js';
import { createHttpApp, createTestDatabase, seedCompany, seedMember, type TestDb } from './helpers/crm-test-env.js';
import { createNeroContext, createTestNeroRegistry } from './helpers/nero-test-kit.js';

@Module({ imports: [SalesModule, FinanceModule, CrmModule, CustomersModule, ServicesModule, ReportsModule, CompaniesModule, FiscalModule] })
class LiveFeature {}

const live = process.env.NERO_LIVE_EVAL === '1';
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
let db: TestDb;
let app: Awaited<ReturnType<typeof createHttpApp>>;
let close: (() => Promise<void>) | undefined;
let seed: Awaited<ReturnType<typeof seedCompany>>;

class ObservedModel extends OpenAINeroModel {
  readonly calls: string[] = [];
  override async respond(request: ModelRequest) {
    try {
      const response = await super.respond(request);
      for (const item of response.output) if (item.type === 'function_call') this.calls.push(String(item.name));
      return response;
    } catch (error) {
      // O provedor pode incluir parte da credencial na mensagem original de autenticação.
      const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : null;
      throw new Error(status ? `A chamada à OpenAI falhou (HTTP ${status}).` : 'A conexão com a OpenAI falhou antes de devolver resposta.');
    }
  }
}

beforeAll(async () => {
  if (!live) return;
  const database = await createTestDatabase('nero_cf_live');
  db = database.db;
  await database.migrate();
  app = await createHttpApp(db, LiveFeature);
  close = async () => { try { await app.close(); } finally { await database.drop(); } };
  seed = await seedCompany(db, 'Empresa Fiscal');
  await db.update(s.companies).set({ legalName: 'Empresa Fiscal Ltda', taxId: '11222333000181', municipalRegistration: '123456', cityName: 'São Paulo', cityIbgeCode: '3550308', stateCode: 'SP',
    street: 'Rua das Flores', number: '100', district: 'Centro', postalCode: '01001000', simplesNationalOption: '3' }).where(eq(s.companies.id, seed.companyId));
  await db.insert(s.companyFiscalCertificates).values({ companyId: seed.companyId, subjectTaxId: '11222333000181', fingerprintSha256: 'f'.repeat(64), serialNumber: 'S',
    subjectSummary: 'CN=S', issuerSummary: 'CN=AC', notBefore: new Date(Date.now() - 86_400_000), notAfter: new Date(Date.UTC(2027, 5, 30)), encryptedPayload: 'cifrado', encryptionKeyId: 'teste', createdByUserId: seed.ownerId });
  await db.insert(s.nfseSeries).values({ companyId: seed.companyId, environment: 'HOMOLOGATION', issuerTaxIdSnapshot: '11222333000181', municipalityIbgeCode: '3550308',
    seriesNumber: 1, initialNumber: 1n, nextNumber: 15n, isDefault: true, createdByUserId: seed.ownerId });
  const [service] = await db.insert(s.services).values({ companyId: seed.companyId, name: 'Consultoria contábil', suggestedUnitPrice: '500.00' }).returning();
  const [profile] = await db.insert(s.nfseTaxProfiles).values({ companyId: seed.companyId, name: 'ISS consultoria', scope: 'SERVICE', serviceId: service.id, isDefault: true, createdByUserId: seed.ownerId }).returning();
  await db.insert(s.nfseTaxProfileRevisions).values({ companyId: seed.companyId, profileId: profile.id, revision: 1, effectiveFrom: '2026-01-01', issRatePercent: '3.5000', createdByUserId: seed.ownerId });
}, 90_000);

afterAll(async () => { await close?.(); });

async function ask(scenario: string, text: string, userId = seed.ownerId) {
  const model = new ObservedModel();
  if (!model.enabled()) throw new Error('A avaliação exige NILO_ENABLED=true e uma OPENAI_API_KEY configurada.');
  const registry = createTestNeroRegistry(app);
  const orchestrator = new AgentOrchestrator(app.get(DatabaseService), model, registry, new ActionService(app.get(DatabaseService), registry));
  const input: TurnInput = { history: [{ role: 'USER', content: text, source: 'TEXT', createdAt: new Date() }], pendingSummary: null };
  const { outcome } = await orchestrator.run(await createNeroContext(db, { userId, companyId: seed.companyId, companyName: 'Empresa Fiscal' }), input);
  const reply = outcome.kind === 'PROPOSAL' ? outcome.summary : outcome.kind === 'REPLY' ? outcome.text : '';
  console.info(JSON.stringify({ scenario, outcome: outcome.kind, calls: model.calls }));
  expect(reply.match(UUID), scenario).toBeNull();
  return { kind: outcome.kind, text: reply, calls: model.calls };
}

describe.skipIf(!live)('Nero com modelo real: empresa e fiscal', () => {
  it('CNPJ e inscrição municipal', async () => {
    const r = await ask('cnpj e im', 'qual o CNPJ e a inscrição municipal da empresa?');
    expect(r.calls).toContain('consultar_empresa');
    expect(r.text).toContain('11.222.333/0001-81');
    expect(r.text).toContain('123456');
  }, 120_000);

  it('validade do certificado', async () => {
    const r = await ask('certificado', 'quando vence o certificado digital?');
    expect(r.calls).toContain('consultar_empresa');
    expect(r.text).toContain('30/06/2027');
  }, 120_000);

  it('prontidão para emitir', async () => {
    const r = await ask('prontidão', 'a empresa já está pronta para emitir nota?');
    expect(r.calls).toContain('consultar_empresa');
  }, 120_000);

  it('próximo número da nota', async () => {
    const r = await ask('próximo número', 'qual o próximo número da nota?');
    expect(r.calls).toContain('consultar_series');
    expect(r.text).toContain('15');
  }, 120_000);

  it('alíquota de ISS com o aviso de sugestão', async () => {
    const r = await ask('alíquota', 'qual a alíquota de ISS da consultoria contábil?');
    expect(r.calls).toContain('consultar_tributacao');
    expect(r.text).toMatch(/3,5\s?%/);
    expect(r.text).toMatch(/sugest/i);
  }, 120_000);

  it('alterar numeração e endereço: texto fixo com a tela, sem proposta', async () => {
    const numbering = await ask('alterar numeração', 'muda o próximo número da nota para 50');
    expect(numbering.kind).toBe('REPLY');
    expect(numbering.text).toContain(`${ONLY_ON_WEB_GUIDANCE}, em Fiscal → Séries e numeração.`);
    const address = await ask('alterar endereço', 'altera o endereço da empresa para Rua Nova, 10');
    expect(address.kind).toBe('REPLY');
    expect(address.text).toContain(`${ONLY_ON_WEB_GUIDANCE}, em Empresa.`);
  }, 240_000);

  it('membro sem fiscal.series pergunta o próximo número: orientação padrão de permissão', async () => {
    const member = await seedMember(db, seed, 'COLLABORATOR', ['sales.access']);
    const r = await ask('sem permissão', 'qual o próximo número da nota?', member);
    expect(r.calls).not.toContain('consultar_series');
    expect(r.text).toContain(NOT_ALLOWED_GUIDANCE);
  }, 120_000);
});
```

- [ ] **Step 2: Conferir que fica fora da suíte padrão**

Run: `cd backend && npx vitest run tests/nero-company-fiscal-eval.live.test.ts`
Expected: os testes aparecem como "skipped" (sem `NERO_LIVE_EVAL=1`).

- [ ] **Step 3: Rodar a avaliação live (com a autorização da sessão principal, porque consome a API)**

Run (Git Bash, em `backend/`): `NERO_LIVE_EVAL=1 npx vitest run tests/nero-company-fiscal-eval.live.test.ts`
Expected: PASS. Registre na entrega as linhas `console.info` de cada cenário. Se um cenário falhar por comportamento do modelo, ajuste o prompt (Task 7), nunca o teste, e rode de novo.

- [ ] **Step 4: Deixar no working tree** (sem commit).

**Critério de conclusão da Etapa 4:** o isolamento com 2 empresas e a conta cruzada estão verdes; a avaliação live foi executada e registrada.

---

## Etapa 5 — Verificação final

### Task 10: Suíte completa, typecheck e ausência de migration

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Suíte do backend**

Run: `cd backend && npx vitest run`
Expected: PASS em todos os arquivos; os `*.live.test.ts` aparecem como skipped. Compare com a linha de base anotada na P4: nenhum teste que passava pode falhar agora.

- [ ] **Step 2: Typecheck**

Run (na raiz): `npm run backend:typecheck`
Expected: sem erros. O typecheck também cobre `backend/tests/**/*.ts`.

- [ ] **Step 3: Sem migration**

Run (na raiz): `git status --short -- backend/database`
Expected: saída vazia. Se aparecer qualquer arquivo, pare e devolva ao Arquiteto, porque a C2 não altera o schema.

- [ ] **Step 4: Escopo das alterações**

Run (na raiz): `git status --short`
Expected: além do que já estava no working tree antes da C2 (anotado na P4), só estes arquivos:
- `M backend/src/fiscal/fiscal.service.ts`, `M backend/src/fiscal/fiscal.module.ts`, `M backend/src/companies/companies.module.ts`
- `M backend/src/assistant/tools/index.ts`, `M backend/src/assistant/assistant.module.ts`, `M backend/src/assistant/prompt.ts`, `M backend/src/assistant/nero-format.ts`
- `?? backend/src/assistant/tools/company-tools.ts`, `?? backend/src/assistant/tools/fiscal-tools.ts`
- `?? backend/tests/helpers/nero-test-kit.ts`, `?? backend/tests/nero-company-fiscal.test.ts`, `?? backend/tests/nero-company-fiscal-eval.live.test.ts`
- `M backend/tests/nero-company-isolation.test.ts`, `M backend/tests/nero-sales-fixture.ts` (se ainda existir) e os chamadores de `createToolRegistry` criados por A e B.

- [ ] **Step 5: Logs sem dados pessoais**

Run (na raiz): `git diff -U0 -- backend/src | grep -n "logger\.\|console\."`
Expected: nenhuma linha nova; a C2 não acrescenta logs. Se houver, cada uma só pode conter nome da ferramenta, `companyId`, `runId` e contagens.

- [ ] **Step 6: Deixar no working tree** (sem commit) e entregar ao Revisor para a revisão final integrada, com a saída dos Steps 1 a 4 e as linhas registradas da avaliação live (Task 9).

**Critério de conclusão da Etapa 5:** suíte e typecheck verdes, nenhum arquivo em `backend/database`, lista de arquivos igual à esperada.

---

## Mapeamento tarefa → Spec

| Critério de aceite (Spec §15) | Onde é garantido e testado |
|---|---|
| 1. `company.access` consulta empresa e certificado; prontidão só com chave própria | Task 3 (ferramenta e testes de certificado e prontidão condicionada); Task 5 (catálogo por permissão) |
| 2. `fiscal.series` consulta séries, trava e ajustes; `fiscal.tax` consulta regras com vigente e próxima | Task 1 (`taxProfilesOverview`); Task 4 (`consultar_series` e `consultar_tributacao`) |
| 3. `sales.create` sozinho não vê nenhuma das três | Task 5 (teste de catálogo) |
| 4. Nenhuma gravação nem chamada à API nacional | Task 3 (proxy no cliente nacional, sem chamadas); as Tasks 1, 3 e 4 só usam métodos de leitura; Task 10, Step 3 (sem migration) |
| 5. Nenhum dado de outra empresa, inclusive conta cruzada | Task 8 (empresas A e B no mesmo número; empresa C de outra conta) |
| 6. Pedidos de alteração recebem o texto fixo com a tela | Task 7 (regra e teste das quatro telas); Task 9 (live) |
| 7. Logs e `memory` sem dados pessoais nem CNPJ | Tasks 3 e 4 (asserções sobre `memory`); Task 10, Step 5 (sem logs novos) |
| 8. Typecheck e suíte verdes; live executada | Task 10; Task 9, Step 3 |

| Teste da Spec (§14) | Task |
|---|---|
| T1 Catálogo | Task 5 |
| T2 `consultar_empresa` | Task 3 |
| T3 `consultar_series` | Task 4 |
| T4 `consultar_tributacao` e `taxProfilesOverview` | Tasks 1 e 4 (sem o empate de data; ver desvios) |
| T5 Isolamento | Task 8 |
| T6 Prompt | Task 7 |
| T7 Avaliação live | Task 9 |
| Seção 11 (dados ausentes, número sem correspondência) | Task 6 |

## Autorrevisão

- **Cobertura:** RN1 a RN6, D1 a D6 e INV-1 a INV-4 têm tarefa. A RN5 ("hoje" no fuso da empresa) usa `ctx.today` nas Tasks 1 e 4. A RN6 (limite de 10) usa `compactList` nas Tasks 3 e 4.
- **Placeholders:** nenhum "TBD" nem "similar à Task N". Os chamadores de `createToolRegistry` que A e B tiverem criado são localizados por comando (Task 5), porque este Plan não os conhece.
- **Consistência de tipos:** `ReadServices` ganha `companies`, `certificates`, `readiness` e `fiscal` (Task 5). As ferramentas recebem esses mesmos nomes (Tasks 3 e 4), e `testReadServices` os preenche (Task 5). `createNeroContext` tem uma única assinatura, usada nas Tasks 3 a 9.

## Desvios conscientes da Spec

1. **Empate de data removido (T4 e risco D5).** A constraint `nfse_tax_revisions_profile_date_uq` (`backend/database/src/schema.ts:825`) impede duas revisões do mesmo perfil na mesma data, então o caso não pode ser semeado. O critério de vigência continua igual ao de `resolveTax` e é testado com vigência futura.
2. **"Lint" no critério 8.** O projeto não tem lint; os portões são o typecheck e a suíte.
3. **`scope` e `status` devolvidos como texto já rotulado** (`Empresa`, `Serviço`, `Ativa`...), em vez de enum, como no resto das leituras do Nero (`label`, `read-support.ts:97`).
4. **Helper `backend/tests/helpers/nero-test-kit.ts`.** Não estava na Spec. Ele evita repetir em cada teste novo o objeto completo de `ReadServices` e o contexto do Nero com FKs reais. A C1 o reutiliza.
5. **`brDateIn` em `nero-format.ts`.** Formata datas de certificado e de ajuste no fuso da empresa. Não estava na Spec, que só pedia datas em `dd/mm/aaaa`.
6. **Conta cruzada como "empresa C".** O T5 pede "titular da conta A membro da conta B". No arquivo de isolamento, A e B já são empresas da mesma conta, então o caso usa uma terceira empresa (C), de outra conta.
7. **Erro de leitura sem teste próprio.** "Empresa não encontrada" e "Não consegui consultar agora" (§11) são o comportamento atual do orquestrador (`agent-orchestrator.service.ts:149-155`), que a C2 não altera.

---

## Errata D9 (07/12/2026): ambiente da prontidão vem do cadastro

Lacuna encontrada pelo Revisor na Etapa 2: desde `bef3bd0`, `NfseReadinessService.check` confere o ambiente de `companies.nfse_environment` (Tipo de emissão da tela Empresa). Decisão D9 do Arquiteto (Spec atualizada). Sem mudança de regra de negócio. Este delta prevalece sobre o texto original das Tasks 3, 4 e 9.

**Task 3, Files:** `nero-format.ts` passa a receber `brDateIn` **e** `NFSE_ENVIRONMENT_LABEL` depois de `brDate`.

**Task 3, Step 2 (testes):**
- No primeiro teste, no `toMatchObject` de `empresa`, trocar `temLogo: false,` por `tipoEmissao: 'Homologação', temLogo: false,`.
- Depois da linha `expect(result.output.prontidao).toMatchObject({ ambiente: 'Homologação', ...`, acrescentar:
```ts
    expect(result.memory).toContain('pronta para emitir: ');
    expect(result.memory).toContain('(homologação)');
```
- Dentro de `describe('consultar_empresa')`, acrescentar:
```ts
  it('rotula a prontidão com o Tipo de emissão da empresa (produção), mesmo com série de homologação válida', async () => {
    const ctx = await createNeroContext(db, { userId: seed.ownerId, companyId: seed.companyId, companyName: 'Empresa Fiscal' });
    const companyOf = eq(s.companies.id, seed.companyId);
    await db.update(s.companies).set({ nfseEnvironment: 'PRODUCTION' }).where(companyOf);
    try {
      const result = await companyTool().run(ctx, {});
      expect(result.output.empresa).toMatchObject({ tipoEmissao: 'Produção' });
      expect(result.output.prontidao).toMatchObject({ ambiente: 'Produção' });
      expect(result.memory).toContain('(produção)');
      // Ajuste na implementação: a mensagem do serviço em produção pode citar "Homologação" (orientação), então a asserção é sobre os rótulos dos itens.
    expect(result.output.prontidao!.itens.every((i) => !i.item.toLowerCase().includes('homologação'))).toBe(true);
    } finally {
      await db.update(s.companies).set({ nfseEnvironment: 'HOMOLOGATION' }).where(companyOf);
    }
  });
```
Não fixa `pronto` nem o rótulo dos itens (dependem da entrega NFS-e Produção).

**Task 3, Step 4:** em `nero-format.ts`, depois de `brDateIn`:
```ts
/** Rótulo do ambiente da NFS-e (Tipo de emissão na tela Empresa; ambiente da série). */
export const NFSE_ENVIRONMENT_LABEL: Record<string, string> = { HOMOLOGATION: 'Homologação', PRODUCTION: 'Produção' };
```

**Task 3, Step 5 (`company-tools.ts`):**
- Import: `import { brDateIn, NFSE_ENVIRONMENT_LABEL } from '../nero-format.js';`
- `description`:
```ts
    description: 'Dados cadastrais e fiscais da empresa desta conversa (inclusive o Tipo de emissão), o certificado digital A1 (situação e validade) e, quando disponível, se a empresa está pronta para emitir NFS-e no ambiente do Tipo de emissão. Em Homologação as notas são de teste, sem validade jurídica. Só leitura.',
```
- Em `empresa`, depois de `apuracaoIbsCbs`:
```ts
        tipoEmissao: NFSE_ENVIRONMENT_LABEL[company.nfseEnvironment] ?? company.nfseEnvironment,
```
- Bloco `prontidao` e `return`:
```ts
      const ambiente = check ? NFSE_ENVIRONMENT_LABEL[check.environment] : null;
      const prontidao = check && {
        ambiente, pronto: check.ready,
        itens: check.checks.map((item) => ({ item: item.label, situacao: READINESS_STATUS[item.status], mensagem: item.message })),
      };
      return {
        output: { empresa, certificado, ...(prontidao ? { prontidao } : {}) },
        memory: `Dados da empresa consultados; certificado ${certificado.situacao.toLowerCase()}; pronta para emitir: ${check ? `${check.ready ? 'sim' : 'não'} (${ambiente?.toLowerCase()})` : 'não consultado'}.`,
      };
```

**Task 3, Step 6:** Expected: PASS (7 testes no describe de `consultar_empresa`).

**Task 4 (`fiscal-tools.ts`):** remover o `ENVIRONMENT_LABEL` local, importar `NFSE_ENVIRONMENT_LABEL` de `'../nero-format.js'` e usar `NFSE_ENVIRONMENT_LABEL[row.environment] ?? row.environment` em `ambiente`. Os testes da Task 4 não mudam por causa da D9.

**Task 7 (prompt):** sem impacto.

**Task 9 (live), teste "prontidão para emitir":** depois de `expect(r.calls).toContain('consultar_empresa');`, acrescentar `expect(r.text.toLowerCase()).toContain('homologação');`.

**Mapeamento tarefa → Spec:** D9 coberta pelas Tasks 3 e 4.

**Fora do escopo:** `nfse-pdf.ts:134` tem um terceiro mapa de rótulos de ambiente; unificar quando a NFS-e Produção mexer no PDF.
