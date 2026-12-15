# GestãoNF - Nero XMLs - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O Nero envia pelo WhatsApp a pasta zip com os XMLs de um mês, envia essa pasta ao contador com confirmação e altera o e-mail da contabilidade com confirmação, somente a partir de e-mail digitado.

**Architecture:** Três operações novas do Nero sobre serviços existentes: `enviar_xmls_whatsapp` (leitura com `sendsDocument`), `enviar_xmls_contador` (escrita via `AccountantXmlDeliveryService.sendManualInTx`) e `alterar_email_contabilidade` (escrita via `CompaniesService.updateInTx` mais a checagem determinística de e-mail digitado). O pipeline de documentos passa a aceitar ZIP numa lista fechada, sem migration.

**Tech Stack:** NestJS 12 + Fastify, Drizzle/PostgreSQL, Zod 4, fflate, Vitest com banco PostgreSQL isolado por arquivo.

**Spec aprovada:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Nero XMLs - Spec.md` (aprovada por Pedro em 08/12/2026). Os RN/D citados abaixo são dela.

---

## Regras do projeto (valem para todas as tarefas)

- **Sem commit.** Ao fim de cada tarefa: "deixar no working tree". Não rodar `git add` nem `git commit`.
- **Nunca** `git stash`, `git reset`, `git restore`, `git checkout -- <arquivo>` nem `git clean`. Já sumiu trabalho assim uma vez.
- O working tree tem alterações do Pedro que **não podem ser revertidas** (pré-condição P1). Em arquivos já modificados, use edição pontual (Edit). Nunca sobrescreva o arquivo inteiro.
- Textos do Nero sem travessão (`—` ou `–`), inclusive em código de `src/assistant` e `src/whatsapp` fora de comentários (`tests/nero-no-dash.test.ts` acusa). A seta `→` é permitida.
- Responda e comente em português do Brasil. Comentários explicam o porquê e citam a Spec ("Spec Nero XMLs D4").
- Sem dependência nova.

## Comandos

Todos a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF\backend` (Git Bash: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend`):

- Arquivo único: `npx vitest run tests/<arquivo>.test.ts`
- Um teste: `npx vitest run tests/<arquivo>.test.ts -t "<trecho do nome>"`
- Suíte completa do backend: `npm test` (equivale a `npm run backend:test` na raiz)
- Typecheck: `npm run typecheck`

Os testes de banco criam um banco `gestaonf_<prefixo>_<hex>` a partir de `CRM_TEST_DATABASE_URL` ou `DATABASE_URL`, lidos do `.env` da raiz (`tests/helpers/crm-test-env.ts:15-22`), aplicam as migrations e apagam o banco no fim. É preciso ter o PostgreSQL do compose no ar.

---

## Etapa 0: pré-condições

### Task 0: conferir o estado inicial

**Files:** nenhum (só leitura).

- [ ] **P1. Working tree do Pedro.** Na raiz do repositório, rode `git status --short`.
  Esperado: pelo menos `M backend/src/fiscal/nfse-xml-export.service.ts` e `M frontend/src/features/fiscal/XmlDeliveryPage.tsx`. Na abertura da Spec também estavam modificados `backend/src/support/help/series-nfse.md`, `backend/tests/nfse-xml-export.test.ts`, `frontend/src/api/client.ts`, `frontend/src/features/fiscal/FiscalPage.tsx` e `frontend/src/features/fiscal/fiscal.css`. Essas alterações ficam como estão, e nenhuma tarefa mexe no frontend.
- [ ] **P2. Mensagem de mês vazio do working tree.** Rode `grep -n "Não há XMLs autorizados no período" src/fiscal/nfse-xml-export.service.ts`.
  Esperado: linha 25. Os testes deste plano usam esse texto.
- [ ] **P3. Versão do prompt.** Rode `grep -n "NERO_PROMPT_VERSION =" src/assistant/prompt.ts`.
  Esperado: `'2026-12-08.3'`. Se for outra, anote-a: a Task 11 parte dela.
- [ ] **P4. Banco de teste.** Na raiz, rode `docker compose up -d postgres` e confira `DATABASE_URL` no `.env` da raiz.
- [ ] **P5. Linha de base verde.** Rode:
  `npx vitest run tests/nfse-xml-export.test.ts tests/accountant-xml-delivery.test.ts tests/company-accounting-email.test.ts tests/nero-proposal-tools.test.ts tests/nero-no-dash.test.ts tests/nero-company-fiscal.test.ts tests/nero-multicompany.test.ts tests/user-operations-types.test.ts`
  Esperado: PASS. Se algo já falhar, pare e informe antes de mudar código.
- [ ] Rode `npm run typecheck`. Esperado: sem erros.

---

## Mapa de arquivos

| Arquivo | Responsabilidade | Tarefa |
|---|---|---|
| `src/fiscal/nfse-xml-export.service.ts` | `preparePeriod` (empresa, limites e contagem; recusa só mês futuro) e `buildPackage` (zip do mês para o Nero) | 1 |
| `src/fiscal/accountant-xml-delivery.service.ts` | `sendManualInTx` (corpo transacional do envio manual); `sendManual` delega | 2 |
| `src/fiscal/fiscal.module.ts` | exporta `NfseXmlExportService` | 6 |
| `src/companies/companies.schemas.ts` | `accountingEmailSchema` (fonte única da validação) | 3 |
| `src/companies/companies.service.ts` | `updateInTx`; `update` delega | 3 |
| `src/whatsapp/whatsapp-outbound.service.ts` | `OUTBOUND_DOCUMENT_TYPES`, `OutboundMimeType`, `documentMimeType`, validação em `enqueueDocument` | 4 |
| `src/whatsapp/waha-delivery.service.ts` | MIME do envio vindo do documento | 4 |
| `database/src/schema.ts` | só o `$type` do `jsonb document` (sem migration) | 4 |
| `src/assistant/documents/waha-pdf-staging.service.ts` | `stagingMaxFileBytes()` | 5 |
| `src/assistant/documents/document-delivery.ts` | `mimeType` no upload (WAHA devolve, Meta repassa) | 5 |
| `src/whatsapp/meta-cloud.client.ts` | tipo do `mimeType` do upload (mínimo D10) | 5 |
| `src/assistant/tools/document-tools.ts` | `deliverDocument` (era `deliverPdf`), recusa com `code` | 5 |
| `src/assistant/tools/proposal-read-tools.ts` | chama `deliverDocument` com PDF | 5 |
| `src/assistant/tools/xml-tools.ts` (novo) | `enviar_xmls_whatsapp` e `enviar_xmls_contador` | 6, 7 |
| `src/assistant/conversation.service.ts` | `typedUserTexts` | 8 |
| `src/assistant/tools/company-operations.ts` (novo) | `typedEmailMatches` e `alterar_email_contabilidade` | 8, 9 |
| `src/assistant/tools/index.ts` | `ReadServices` (+3 campos) e registro | 6, 7, 9 |
| `src/assistant/assistant.module.ts` | injeção dos 3 serviços | 6 |
| `src/assistant/prompt.ts` | regras novas e versão | 11 |
| `src/support/help/nero-whatsapp.md` | ajuda | 12 |
| `tests/helpers/nero-xml-kit.ts` (novo) | ambiente das ferramentas novas | 6, 7, 9 |
| `tests/nero-document-types.test.ts` (novo) | tipos de documento e teto do staging | 4, 5 |
| `tests/nero-xml-whatsapp.test.ts` (novo) | leitura | 6 |
| `tests/nero-xml-accountant.test.ts` (novo) | envio ao contador | 7 |
| `tests/nero-accounting-email.test.ts` (novo) | e-mail digitado, alteração e lote | 8, 9, 10 |
| `tests/nero-xml-prompt.test.ts` (novo) | prompt | 11 |
| `tests/nero-xml-eval.live.test.ts` (novo) | avaliação com modelo real (opcional) | 13 |
| `tests/helpers/nero-test-kit.ts`, `tests/nero-crm-fixture.ts`, `tests/nero-sales-fixture.ts`, `tests/nero-company-isolation.test.ts` | `ReadServices` dos testes (+3 campos) | 6 |
| `tests/nfse-xml-export.test.ts`, `tests/accountant-xml-delivery.test.ts`, `tests/company-accounting-email.test.ts`, `tests/nero-proposal-tools.test.ts`, `tests/nero-multicompany.test.ts` | caracterização e ajustes | 1, 2, 3, 5, 11 |

---

## Etapa 1: extrações no fiscal e no cadastro (sem mudar comportamento do site)

### Task 1: `preparePeriod` e `buildPackage` (D3)

**Files:**
- Modify: `backend/src/fiscal/nfse-xml-export.service.ts` (antes de `openDownload`, linhas 134-140)
- Test: `backend/tests/nfse-xml-export.test.ts` (alterado pelo Pedro: acrescente o bloco no fim, sem tocar no resto)

- [ ] **Step 1: Escrever os testes que falham.** Acrescente ao fim de `tests/nfse-xml-export.test.ts`:

```ts
describe('preparação do mês e pacote do Nero (Spec Nero XMLs D3)', () => {
  it('preparePeriod devolve empresa, limites e quantidade e recusa só o mês futuro', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: new Date('2026-11-10T12:00:00Z') });
    const ready = await service.preparePeriod(env.db, world.company, { year: 2026, month: 11 }, NOW);
    expect(ready).toMatchObject({ company: { id: world.company }, documentCount: 1, bounds: { currentPeriod: '2026-12', future: false } });
    expect((await service.preparePeriod(env.db, world.company, { year: 2026, month: 10 }, NOW)).documentCount).toBe(0);
    expect((await service.preparePeriod(env.db, world.company, { year: 2026, month: 12 }, NOW)).documentCount).toBe(0);
    await expect(service.preparePeriod(env.db, world.company, { year: 2027, month: 1 }, NOW)).rejects.toMatchObject({ response: { code: 'XML_PERIOD_FUTURE' } });
  });

  it('buildPackage entrega o zip do mês e recusa vazio, futuro e acima do limite', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: new Date('2026-11-10T12:00:00Z') });
    await seedDocument(env.db, world, sale, { number: 2, authorizedAt: new Date('2026-11-11T12:00:00Z'), xml: `<NFSe>${'z'.repeat(5000)}</NFSe>` });
    const MB10 = 10 * 1024 * 1024;
    const pkg = await service.buildPackage(world.company, { year: 2026, month: 11 }, MB10, NOW);
    expect(pkg.fileName).toBe(`XMLs-${world.issuerTaxId}-2026-11.zip`);
    expect(pkg.documentCount).toBe(2);
    expect(Object.keys(unzipSync(new Uint8Array(pkg.content)))).toHaveLength(2);
    await expect(service.buildPackage(world.company, { year: 2026, month: 10 }, MB10, NOW))
      .rejects.toMatchObject({ response: { code: 'XML_PERIOD_EMPTY', message: 'Não há XMLs autorizados no período 10/2026.' } });
    await expect(service.buildPackage(world.company, { year: 2027, month: 1 }, MB10, NOW)).rejects.toMatchObject({ response: { code: 'XML_PERIOD_FUTURE' } });
    await expect(service.buildPackage(world.company, { year: 2026, month: 11 }, 50, NOW)).rejects.toBeInstanceOf(XmlPackageTooLargeError);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run tests/nfse-xml-export.test.ts -t "pacote do Nero"`
  Esperado: FAIL com `service.preparePeriod is not a function`.

- [ ] **Step 3: Implementar.** Em `src/fiscal/nfse-xml-export.service.ts`, insira antes de `openDownload` (comentário da linha 134):

```ts
  /** Empresa, limites e quantidade de notas do mês; recusa só o mês futuro. Quem chama decide quando recusar o mês vazio (Spec Nero XMLs D3). */
  async preparePeriod(db: XmlDb, companyId: string, p: XmlPeriod, now = new Date()) {
    const company = await this.loadCompany(db, companyId);
    const bounds = await this.resolvePeriod(db, company.timezone, p, now);
    if (bounds.future) throw periodFutureError();
    const documentCount = await this.countDocuments(db, companyId, bounds);
    return { company, bounds, documentCount };
  }

  /** Pacote do mês para envio como arquivo pelo Nero: recusa mês futuro e vazio e para ao passar de `limit` (Spec Nero XMLs RN9). */
  async buildPackage(companyId: string, p: XmlPeriod, limit: number, now = new Date()) {
    const db = this.database.db;
    const { company, bounds, documentCount } = await this.preparePeriod(db, companyId, p, now);
    if (!documentCount) throw periodEmptyError(p);
    return this.buildZipBuffer(db, company, p, bounds, limit);
  }
```

  Em `openDownload`, troque as quatro linhas iniciais (`const db`, `loadCompany`, `resolvePeriod`, `if (bounds.future)`, `if (!(await this.countDocuments(...)))`) por:

```ts
    const db = this.database.db;
    const { company, bounds, documentCount } = await this.preparePeriod(db, companyId, p, now);
    if (!documentCount) throw periodEmptyError(p);
```

  O restante de `openDownload` fica como está. Não mexa em `summary`, que está fora do escopo.

- [ ] **Step 4: Rodar o arquivo inteiro.** `npx vitest run tests/nfse-xml-export.test.ts`
  Esperado: PASS, incluindo os testes de download, que caracterizam o comportamento antigo.
- [ ] **Step 5:** Deixar no working tree.

### Task 2: `sendManualInTx` (D4)

**Files:**
- Modify: `backend/src/fiscal/accountant-xml-delivery.service.ts:63-101`
- Test: `backend/tests/accountant-xml-delivery.test.ts`

- [ ] **Step 1: Caracterização antes de mexer.** No `describe('envio manual')`, depois do teste "recusa sem e-mail, mês vazio, mês futuro e pacote grande", acrescente:

```ts
  it('precedência das recusas: mês futuro antes de e-mail ausente, e-mail ausente antes de mês vazio (Spec Nero XMLs D3)', async () => {
    const { world } = await productionWorld(env.db, null);
    const { service } = deliveries(env.db);
    await expect(service.sendManual(world.company, world.owner, randomUUID(), { year: 2100, month: 1 })).rejects.toMatchObject({ response: { code: 'XML_PERIOD_FUTURE' } });
    await expect(service.sendManual(world.company, world.owner, randomUUID(), NOV)).rejects.toMatchObject({ response: { code: 'ACCOUNTING_EMAIL_MISSING' } });
  });
```

- [ ] **Step 2: Rodar.** `npx vitest run tests/accountant-xml-delivery.test.ts -t "precedência"`
  Esperado: PASS, porque fixa o comportamento atual.

- [ ] **Step 3: Escrever os testes que falham.** Acrescente antes de `describe('histórico'`:

```ts
describe('sendManualInTx (Spec Nero XMLs D4)', () => {
  it('grava na transação recebida, devolve o destinatário e repete a chave sem duplicar', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const { service } = deliveries(env.db);
    const key = randomUUID();
    const first = await env.db.transaction((tx) => service.sendManualInTx(tx, world.company, world.owner, key, NOV));
    expect(first).toMatchObject({ created: true, recipient: ACCOUNTANT, view: { trigger: 'MANUAL', documentCount: 1, status: 'QUEUED', recipientMasked: 'c***@example.test' } });
    const again = await env.db.transaction((tx) => service.sendManualInTx(tx, world.company, world.owner, key, NOV));
    expect(again).toMatchObject({ created: false, recipient: ACCOUNTANT, view: { id: first.view.id } });
    expect(await env.db.select().from(s.accountantXmlDeliveries).where(eq(s.accountantXmlDeliveries.companyId, world.company))).toHaveLength(1);
  });

  it('transação desfeita não deixa envio, e-mail nem anexo', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const { service } = deliveries(env.db);
    const rollback = new Error('ensaio');
    await expect(env.db.transaction(async (tx) => { await service.sendManualInTx(tx, world.company, world.owner, randomUUID(), NOV); throw rollback; })).rejects.toBe(rollback);
    expect(await env.db.select().from(s.accountantXmlDeliveries).where(eq(s.accountantXmlDeliveries.companyId, world.company))).toHaveLength(0);
    expect(await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.companyId, world.company))).toHaveLength(0);
  });
});
```

- [ ] **Step 4: Rodar e ver falhar.** `npx vitest run tests/accountant-xml-delivery.test.ts -t "sendManualInTx"`
  Esperado: FAIL com `service.sendManualInTx is not a function`.

- [ ] **Step 5: Implementar.** Em `src/fiscal/accountant-xml-delivery.service.ts`:

  1. Nos imports, troque `import { EMAIL_ATTACHMENT_MAX_BYTES, emailErrorCode, EmailsService } from '../emails/emails.service.js';` por `import { EMAIL_ATTACHMENT_MAX_BYTES, emailErrorCode, EmailsService, type EmailTransaction } from '../emails/emails.service.js';`.
  2. Remova `periodFutureError` do import de `./nfse-xml-export.service.js`, porque deixa de ser usado neste arquivo.
  3. Depois de `const tooLarge = ...` (linha 53), acrescente:

```ts
const manualRequestHash = (p: XmlPeriod) => createHash('sha256').update(JSON.stringify({ year: p.year, month: p.month })).digest('hex');
/** Envio manual com o destinatário completo (o Nero confere com ele) e se foi criado agora ou já existia pela chave. */
export type ManualDelivery = { view: XmlDeliveryView; recipient: string; created: boolean };
```

  4. Substitua `byKey` e `sendManual` (linhas 63-101) por:

```ts
  private async byKey(db: XmlDb, companyId: string, key: string, requestHash: string): Promise<ManualDelivery | null> {
    const [row] = await db.select({ d: accountantXmlDeliveries, sendStatus: emailMessages.sendStatus, deliveryStatus: emailMessages.deliveryStatus }).from(accountantXmlDeliveries)
      .leftJoin(emailMessages, eq(emailMessages.id, accountantXmlDeliveries.emailMessageId))
      .where(and(eq(accountantXmlDeliveries.companyId, companyId), eq(accountantXmlDeliveries.requestKey, key))).limit(1);
    if (!row) return null;
    if (row.d.requestHash !== requestHash) throw keyReused();
    return { view: present(row.d, row), recipient: row.d.recipient, created: false };
  }

  /** RN9 e seção 9.1 da Spec: envio manual do site. O corpo transacional é sendManualInTx. */
  async sendManual(companyId: string, userId: string, key: string, p: XmlPeriod): Promise<XmlDeliveryView> {
    const requestHash = manualRequestHash(p);
    const existing = await this.byKey(this.database.db, companyId, key, requestHash);
    if (existing) return existing.view;
    try {
      const result = await this.database.db.transaction(tx => this.sendManualInTx(tx, companyId, userId, key, p));
      if (result.created) this.logger.log({ event: 'accountant_xml_manual', deliveryId: result.view.id, companyId, period: periodKey(p), documentCount: result.view.documentCount });
      return result.view;
    } catch (error) {
      // Clique duplo simultâneo: a outra transação gravou a mesma chave primeiro.
      if (isUniqueViolation(error) && violatedConstraint(error) === 'accountant_xml_deliveries_request_key_uq') {
        const winner = await this.byKey(this.database.db, companyId, key, requestHash);
        if (winner) return winner.view;
      }
      throw error;
    }
  }

  /**
   * Corpo do envio manual na transação recebida (site e Nero, Spec Nero XMLs D4). A mesma chave devolve o envio já gravado.
   * Não registra log: o ensaio do Nero desfaz a transação, e cada chamador registra depois do commit.
   */
  async sendManualInTx(tx: EmailTransaction, companyId: string, userId: string, key: string, p: XmlPeriod): Promise<ManualDelivery> {
    const requestHash = manualRequestHash(p);
    const existing = await this.byKey(tx, companyId, key, requestHash);
    if (existing) return existing;
    const { company, bounds, documentCount } = await this.exports.preparePeriod(tx, companyId, p);
    if (!company.accountingEmail) throw emailMissing();
    if (!documentCount) throw periodEmptyError(p);
    const pkg = await this.exports.buildZipBuffer(tx, company, p, bounds, this.attachmentLimit).catch((error: unknown) => { throw error instanceof XmlPackageTooLargeError ? tooLarge() : error; });
    const id = randomUUID();
    const email = await this.emails.enqueueInTx(tx, { companyId, userId }, accountantEmail(company, p, pkg.documentCount, pkg.fileName), `accountant-xml/${id}`, 'ACCOUNTANT_XML', undefined,
      { filename: pkg.fileName, contentType: 'application/zip', content: pkg.content });
    const [row] = await tx.insert(accountantXmlDeliveries).values({ id, companyId, period: `${periodKey(p)}-01`, trigger: 'MANUAL', requestedByUserId: userId, requestKey: key, requestHash,
      recipient: company.accountingEmail, documentCount: pkg.documentCount, zipSizeBytes: pkg.content.length, status: 'QUEUED', emailMessageId: email.id }).returning();
    return { view: present(row, { sendStatus: email.sendStatus, deliveryStatus: email.deliveryStatus }), recipient: company.accountingEmail, created: true };
  }
```

  A ordem das recusas continua mês futuro, depois e-mail ausente, depois mês vazio, como fixado no Step 1.

- [ ] **Step 6: Rodar.** `npx vitest run tests/accountant-xml-delivery.test.ts tests/accountant-xml-automation.test.ts tests/nfse-xml-export.test.ts`
  Esperado: PASS.
- [ ] **Step 7: Typecheck.** `npm run typecheck`. Esperado: sem erros.
- [ ] **Step 8:** Deixar no working tree.

### Task 3: `accountingEmailSchema` e `CompaniesService.updateInTx` (D6)

**Files:**
- Modify: `backend/src/companies/companies.schemas.ts:12-13`
- Modify: `backend/src/companies/companies.service.ts:56-79`
- Test: `backend/tests/company-accounting-email.test.ts`

- [ ] **Step 1: Caracterização.** `npx vitest run tests/company-accounting-email.test.ts`
  Esperado: PASS antes da mudança.

- [ ] **Step 2: Escrever os testes que falham.** Em `tests/company-accounting-email.test.ts`:
  - troque o import do schema por `import { accountingEmailSchema, updateCompanySchema } from '../src/companies/companies.schemas.js';`;
  - acrescente `import { seedMember } from './helpers/crm-test-env.js';`;
  - acrescente no fim do arquivo:

```ts
describe('updateInTx (Spec Nero XMLs D6)', () => {
  it('devolve o antes e o depois e só grava quando a transação confirma', async () => {
    await service.update(world.company, world.owner, updateCompanySchema.parse({ accountingEmail: 'antes@escritorio.com.br' }));
    const rollback = new Error('ensaio');
    await expect(env.db.transaction(async (tx) => {
      const result = await service.updateInTx(tx, world.company, world.owner, { accountingEmail: 'depois@escritorio.com.br' }, 'tool:teste');
      expect(result.before.accountingEmail).toBe('antes@escritorio.com.br');
      expect(result.after.accountingEmail).toBe('depois@escritorio.com.br');
      throw rollback;
    })).rejects.toBe(rollback);
    expect((await service.get(world.company, world.owner)).accountingEmail).toBe('antes@escritorio.com.br');
  });

  it('exige company.edit dentro da transação', async () => {
    const member = await seedMember(env.db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['company.access']);
    await expect(env.db.transaction((tx) => service.updateInTx(tx, world.company, member, { accountingEmail: 'x@escritorio.com.br' }, 'tool:teste'))).rejects.toThrow();
    expect((await service.get(world.company, world.owner)).accountingEmail).toBe('antes@escritorio.com.br');
  });

  it('accountingEmailSchema é a validação do cadastro', () => {
    expect(accountingEmailSchema.safeParse('contador@escritorio.com.br').success).toBe(true);
    expect(accountingEmailSchema.safeParse('contador').success).toBe(false);
    expect(accountingEmailSchema.safeParse(`${'a'.repeat(250)}@x.com`).success).toBe(false);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar.** `npx vitest run tests/company-accounting-email.test.ts`
  Esperado: FAIL (`accountingEmailSchema` indefinido e `updateInTx is not a function`).

- [ ] **Step 4: Schema.** Em `companies.schemas.ts`, antes de `const fields`, acrescente:

```ts
/** E-mail da contabilidade: recebe os XMLs das notas. Fonte única da validação para o site e o Nero (Spec Nero XMLs RN16). */
export const accountingEmailSchema = z.email().max(254);
```

  E troque a linha `accountingEmail: z.email().max(254).nullable(),` por `accountingEmail: accountingEmailSchema.nullable(),`.

- [ ] **Step 5: Service.** Em `companies.service.ts`, depois de `const COMPANY_KIND = 'PJ';`, acrescente:

```ts
type CompanyTx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];
```

  Substitua o método `update` (linhas 56-79) por:

```ts
  async update(companyId: string, userId: string, input: z.output<typeof updateCompanySchema>) {
    const current = await this.get(companyId, userId);
    this.validateTaxId(input.taxId === undefined ? current.taxId : input.taxId);
    const nextSimplesOption = input.simplesNationalOption === undefined ? current.simplesNationalOption : input.simplesNationalOption;
    this.validateTaxRegime(nextSimplesOption, input.simplesIbsCbsRegime === undefined ? current.simplesIbsCbsRegime : input.simplesIbsCbsRegime);
    const { after, membership } = await this.database.db.transaction((tx) => this.updateInTx(tx, companyId, userId, input, 'PATCH /companies/current'));
    return { ...after, ...presentMembership(membership) };
  }

  /**
   * Lock da empresa, permissão company.edit e gravação na transação recebida (site e Nero, Spec Nero XMLs D6).
   * `before` é a linha lida sob o lock; os regimes fixos seguem o enquadramento resultante.
   */
  async updateInTx(tx: CompanyTx, companyId: string, userId: string, input: z.output<typeof updateCompanySchema>, entry: string) {
    await tx.execute(sql`SELECT id FROM companies WHERE id = ${companyId} FOR UPDATE`);
    const membership = await requireMembershipPermission(tx, userId, companyId, 'company.edit', entry);
    const [before] = await tx.select().from(companies).where(eq(companies.id, companyId)).limit(1);
    if (!before) throw new NotFoundException('Empresa não encontrada');
    const nextTaxId = input.taxId === undefined ? before.taxId : input.taxId;
    const nextCountryCode = input.countryCode ?? before.countryCode;
    if (nextTaxId !== before.taxId || nextCountryCode !== before.countryCode) {
      const [certificate] = await tx.select({ id: companyFiscalCertificates.id }).from(companyFiscalCertificates)
        .where(and(eq(companyFiscalCertificates.companyId, companyId), eq(companyFiscalCertificates.status, 'ACTIVE'))).limit(1);
      if (certificate) throw new ConflictException('Desative o certificado antes de alterar o CNPJ ou o país da empresa.');
    }
    const nextSimplesOption = input.simplesNationalOption === undefined ? before.simplesNationalOption : input.simplesNationalOption;
    const [after] = await tx.update(companies).set({ ...input, ...fixedTaxRegimes(nextSimplesOption), kind: COMPANY_KIND, caepfCode: null, updatedAt: new Date() })
      .where(and(eq(companies.id, companyId), eq(companies.status, 'ACTIVE'))).returning();
    if (!after) throw new NotFoundException('Empresa não encontrada');
    return { before, after, membership };
  }
```

  Diferença intencional: `fixedTaxRegimes` usa o enquadramento lido sob o lock (`before`), e não mais o lido antes da transação. O valor é o mesmo, exceto numa edição concorrente, quando o lido sob lock é o correto.

- [ ] **Step 6: Rodar.** `npx vitest run tests/company-accounting-email.test.ts` e depois `npx vitest run tests/nero-company-fiscal.test.ts`
  Esperado: PASS.
- [ ] **Step 7:** `npm run typecheck`. Esperado: sem erros.
- [ ] **Step 8:** Deixar no working tree.

---

## Etapa 2: pipeline de documentos aceita ZIP (lista fechada)

### Task 4: tipo do documento na saída (D11)

**Files:**
- Modify: `backend/src/whatsapp/whatsapp-outbound.service.ts:10-14,98-107`
- Modify: `backend/src/whatsapp/waha-delivery.service.ts:103-109,151-154`
- Modify: `backend/database/src/schema.ts:1707` (só o `$type`; **não** gere migration)
- Test: `backend/tests/nero-document-types.test.ts` (novo)

- [ ] **Step 1: Escrever o teste que falha.** Crie `tests/nero-document-types.test.ts`:

```ts
// Tipos de documento do Nero (Spec Nero XMLs D11): lista fechada PDF/ZIP, PDF quando ausente, extensão coerente.
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../src/database/database.module.js';
import { documentMimeType, WhatsAppOutboundService, type OutboundDocument } from '../src/whatsapp/whatsapp-outbound.service.js';

type Staged = Extract<OutboundDocument, { kind: 'WAHA_STAGED' }>;
const staged = (fileName: string, mimeType?: string) => ({ kind: 'WAHA_STAGED', stagingId: randomUUID(), fileName, ...(mimeType ? { mimeType } : {}) }) as Staged;
const input = (document: OutboundDocument) => ({
  connectionId: randomUUID(), recipientId: '5511999999999', body: 'XMLs das NFS-e de 11/2026', logicalKey: `k-${randomUUID()}`,
  linkId: randomUUID(), companyId: randomUUID(), companyLinkId: randomUUID(), conversationId: randomUUID(), document,
});

describe('documentMimeType', () => {
  it('ausente vale PDF; PDF e ZIP passam; outro tipo é nulo', () => {
    expect(documentMimeType(staged('a.pdf'))).toBe('application/pdf');
    expect(documentMimeType(staged('a.pdf', 'application/pdf'))).toBe('application/pdf');
    expect(documentMimeType(staged('a.zip', 'application/zip'))).toBe('application/zip');
    expect(documentMimeType(staged('a.exe', 'application/x-msdownload'))).toBeNull();
    expect(documentMimeType(staged('a.pdf', 'toString'))).toBeNull();
  });
});

describe('enqueueDocument', () => {
  afterEach(() => vi.restoreAllMocks());
  const service = new WhatsAppOutboundService({ db: {} } as unknown as DatabaseService);
  // A gravação em si é coberta pelas suítes de integração; aqui só a validação que vem antes dela.
  const enqueue = () => vi.spyOn(WhatsAppOutboundService.prototype as unknown as { enqueue: (...args: unknown[]) => Promise<unknown> }, 'enqueue').mockResolvedValue({ id: 'saida' });

  it('aceita ZIP com .zip e PDF sem tipo com .pdf', async () => {
    const spy = enqueue();
    await service.enqueueDocument(input(staged('XMLs-11222333000181-2026-11.zip', 'application/zip')));
    await service.enqueueDocument(input(staged('relatorio.pdf')));
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('recusa tipo fora da lista e extensão incoerente com o tipo', async () => {
    const spy = enqueue();
    await expect(service.enqueueDocument(input(staged('a.exe', 'application/x-msdownload')))).rejects.toThrow('Documento inválido');
    await expect(service.enqueueDocument(input(staged('a.pdf', 'application/zip')))).rejects.toThrow('Documento inválido');
    await expect(service.enqueueDocument(input(staged('a.zip')))).rejects.toThrow('Documento inválido');
    expect(spy).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run tests/nero-document-types.test.ts`
  Esperado: FAIL (`documentMimeType` não exportado).

- [ ] **Step 3: Implementar em `whatsapp-outbound.service.ts`.** Substitua as linhas 10-14 (comentário, `OutboundDocument`, `UUID` e `isStagedDocument`) por:

```ts
/** Tipos de documento que o Nero envia (Spec Nero XMLs D11), com a extensão exigida no nome do arquivo. */
export const OUTBOUND_DOCUMENT_TYPES = { 'application/pdf': '.pdf', 'application/zip': '.zip' } as const;
export type OutboundMimeType = keyof typeof OUTBOUND_DOCUMENT_TYPES;
const isOutboundMimeType = (value: string): value is OutboundMimeType => Object.keys(OUTBOUND_DOCUMENT_TYPES).includes(value);
/** Meta: `media_id` já enviado. WAHA: arquivo preparado no banco (`stagingId`), criptografado e de vida curta; sem `mimeType` é PDF. */
export type OutboundDocument = { mediaId: string; fileName: string } | { kind: 'WAHA_STAGED'; stagingId: string; fileName: string; mimeType?: OutboundMimeType };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isStagedDocument = (document: OutboundDocument | null | undefined): document is Extract<OutboundDocument, { kind: 'WAHA_STAGED' }> =>
  Boolean(document && 'kind' in document && document.kind === 'WAHA_STAGED');
/** Tipo de um documento WAHA: ausente vale PDF (saídas gravadas antes do campo); fora da lista, null. */
export function documentMimeType(document: Extract<OutboundDocument, { kind: 'WAHA_STAGED' }>): OutboundMimeType | null {
  const type: string = document.mimeType ?? 'application/pdf';
  return isOutboundMimeType(type) ? type : null;
}
```

  Em `enqueueDocument`, logo depois de `if (!document.fileName || !reference) throw new BadRequestException('Documento inválido');`, acrescente:

```ts
    if (isStagedDocument(document)) {
      // Tipo fora da lista ou nome com outra extensão: nunca vira envio (um ZIP rotulado como PDF quebraria o arquivo).
      const type = documentMimeType(document);
      if (!type || !document.fileName.toLowerCase().endsWith(OUTBOUND_DOCUMENT_TYPES[type])) throw new BadRequestException('Documento inválido');
    }
```

- [ ] **Step 4: `waha-delivery.service.ts`.**
  1. No import de `./whatsapp-outbound.service.js`, troque `{ isStagedDocument }` por `{ documentMimeType, isStagedDocument, type OutboundMimeType }`.
  2. Logo depois de `let pdf: Buffer | null = null;` (linha 104), acrescente `let mimetype: OutboundMimeType = 'application/pdf';`.
  3. Depois de `if (!isStagedDocument(document)) return this.failTerminal(job, message, 'WAHA_DOCUMENT_UNSUPPORTED');` (linha 108), acrescente:

```ts
      // Tipo fora da lista fechada (Spec Nero XMLs D11): terminal, sem abrir os bytes.
      const type = documentMimeType(document);
      if (!type) return this.failTerminal(job, message, 'WAHA_DOCUMENT_UNSUPPORTED');
      mimetype = type;
```

  4. Na linha 154, troque `mimetype: 'application/pdf'` por `mimetype`.
  5. Ajuste o comentário da linha 103 para "Documento (PDF ou ZIP): os bytes são recuperados e decifrados antes de qualquer consulta ao WAHA. Sem bytes, nada é enviado."

- [ ] **Step 5: `database/src/schema.ts:1707`.** Troque o `$type` por:

```ts
    document: jsonb('document').$type<{ mediaId: string; fileName: string } | { kind: 'WAHA_STAGED'; stagingId: string; fileName: string; mimeType?: 'application/pdf' | 'application/zip' }>(),
```

  Só o TypeScript muda. Não rode `drizzle-kit generate`.

- [ ] **Step 6: Rodar.** `npx vitest run tests/nero-document-types.test.ts tests/nero-multicompany.test.ts tests/nero-no-dash.test.ts`
  Esperado: PASS. O despacho WAHA é coberto pela Task 5b (Errata 1).
- [ ] **Step 7:** `npm run typecheck`. Esperado: sem erros.
- [ ] **Step 8:** Deixar no working tree.

### Task 5: teto do staging, `mimeType` no upload e `deliverDocument` (D10, D12)

**Files:**
- Modify: `backend/src/assistant/documents/waha-pdf-staging.service.ts:38-41,69-71`
- Modify: `backend/src/assistant/documents/document-delivery.ts:23,37,61,64`
- Modify: `backend/src/whatsapp/meta-cloud.client.ts:46`
- Modify: `backend/src/assistant/tools/document-tools.ts:1-35,65`
- Modify: `backend/src/assistant/tools/proposal-read-tools.ts:12,109`
- Test: `backend/tests/nero-document-types.test.ts`, `backend/tests/nero-proposal-tools.test.ts`

- [ ] **Step 1: Escrever o teste que falha.** Em `tests/nero-document-types.test.ts`, acrescente o import `import { stagingMaxFileBytes } from '../src/assistant/documents/waha-pdf-staging.service.js';` e, no fim:

```ts
describe('stagingMaxFileBytes (Spec Nero XMLs RN9)', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('NERO_WAHA_PDF_MAX_BYTES só reduz o teto de 25 MiB', () => {
    vi.stubEnv('NERO_WAHA_PDF_MAX_BYTES', '');
    expect(stagingMaxFileBytes()).toBe(25 * 1024 * 1024);
    vi.stubEnv('NERO_WAHA_PDF_MAX_BYTES', '1000');
    expect(stagingMaxFileBytes()).toBe(1000);
    vi.stubEnv('NERO_WAHA_PDF_MAX_BYTES', String(100 * 1024 * 1024));
    expect(stagingMaxFileBytes()).toBe(25 * 1024 * 1024);
  });
});
```

- [ ] **Step 2: Ajustar `tests/nero-proposal-tools.test.ts` para o contrato novo (vai falhar).**
  - Linha 10: `import { deliverDocument } from '../src/assistant/tools/document-tools.js';`
  - Depois da linha 135 (`expect(delivery.files[0].bytes...`), acrescente `expect(delivery.files[0]).toMatchObject({ mimeType: 'application/pdf' });`
  - Linha ~228: `const file = { bytes: Buffer.from('%PDF-conteudo-sigiloso'), fileName: 'P-000001.pdf', mimeType: 'application/pdf' as const };`
  - Linha ~233: `const result = await deliverDocument(new FailingDelivery(failure), ctx, file);`
  - Troque as três expectativas de recusa por:
    - `expect(tooLarge.result).toEqual({ refusal: 'O arquivo é grande demais para enviar pelo WhatsApp', code: 'TOO_LARGE' });`
    - `expect(capacity.result).toEqual({ refusal: 'O envio de arquivos está ocupado agora. Tente novamente em instantes', code: 'CAPACITY' });`
    - `expect(generic.result).toEqual({ refusal: 'Não consegui gerar o arquivo agora', code: 'FAILED' });`
  - Linha ~257: `const ok = await deliverDocument(new RecordingDelivery(), await f.neroContext(), file);`
  - Renomeie o `describe('deliverPdf (regra única de envio e recusa)'` para `describe('deliverDocument (regra única de envio e recusa)'`.

- [ ] **Step 3: Rodar e ver falhar.** `npx vitest run tests/nero-document-types.test.ts tests/nero-proposal-tools.test.ts`
  Esperado: FAIL (`stagingMaxFileBytes` e `deliverDocument` não exportados).

- [ ] **Step 4: Staging.** Em `waha-pdf-staging.service.ts`, depois da função `limit` (linha 41), acrescente:

```ts
/** Teto de um arquivo preparado (PDF ou ZIP): o menor entre NERO_WAHA_PDF_MAX_BYTES e 25 MiB (Spec Nero XMLs RN9). */
export const stagingMaxFileBytes = () => limit('NERO_WAHA_PDF_MAX_BYTES', MAX_FILE_BYTES);
```

  Em `stage`, troque `const maxBytes = limit('NERO_WAHA_PDF_MAX_BYTES', MAX_FILE_BYTES);` por `const maxBytes = stagingMaxFileBytes();`. No comentário da classe (linha 58), troque "PDF de relatório preparado" por "Arquivo do Nero (PDF ou ZIP) preparado".

- [ ] **Step 5: Upload.** Em `document-delivery.ts`:
  - acrescente o import `import type { OutboundMimeType } from '../../whatsapp/whatsapp-outbound.service.js';`;
  - linha 23: `export type UploadedDocument = { mediaId: string } | { kind: 'WAHA_STAGED'; stagingId: string; mimeType: OutboundMimeType };`;
  - linha 37: `async upload(ctx: ExecutionContext, file: { bytes: Buffer; fileName: string; mimeType: OutboundMimeType }): Promise<UploadedDocument> {`;
  - linha 61: `return { kind: 'WAHA_STAGED', stagingId, mimeType: file.mimeType };`;
  - linha 64 (mínimo da D10, Meta só repassa o tipo real): `return this.meta.uploadMedia(link.phoneNumberId, file);`;
  - no comentário da classe (linha 26), troque "Prepara o PDF" por "Prepara o arquivo (PDF ou ZIP)".

  Em `meta-cloud.client.ts:46`, troque o tipo do parâmetro para `file: { bytes: Buffer; mimeType: OutboundMimeType; fileName: string }` e acrescente `import type { OutboundMimeType } from './whatsapp-outbound.service.js';`. Nenhum outro tratamento de ZIP na Meta (Spec D10).

- [ ] **Step 6: `deliverDocument`.** Em `document-tools.ts`, acrescente `import type { OutboundMimeType } from '../../whatsapp/whatsapp-outbound.service.js';` e substitua a função `deliverPdf` (linhas 16-35) por:

```ts
/** Recusa da entrega: texto fixo para o modelo e código para quem precisa adaptar o texto (ex.: XMLs). */
export type DeliveryRefusal = { refusal: string; code: 'TOO_LARGE' | 'CAPACITY' | 'FAILED' };

/** Envia um arquivo (PDF ou ZIP) pelo canal da conversa. Recusa por tamanho, capacidade ou falha vira motivo fixo, sem dados do arquivo. */
export async function deliverDocument(delivery: NeroDocumentDelivery, ctx: ExecutionContext, file: { bytes: Buffer; fileName: string; mimeType: OutboundMimeType }): Promise<{ uploaded: UploadedDocument } | DeliveryRefusal> {
  try {
    return { uploaded: await delivery.upload(ctx, file) };
  } catch (error) {
    // Arquivo preparado recusado por tamanho ou capacidade: o motivo é fixo e sem dados do arquivo.
    if (error instanceof WahaStagingError && (error.code === 'TOO_LARGE' || error.code === 'CAPACITY')) {
      logger.warn({ event: 'nero_document_staging_refused', companyId: ctx.companyId, runId: ctx.runId, code: error.code });
      return error.code === 'TOO_LARGE'
        ? { refusal: 'O arquivo é grande demais para enviar pelo WhatsApp', code: 'TOO_LARGE' }
        : { refusal: 'O envio de arquivos está ocupado agora. Tente novamente em instantes', code: 'CAPACITY' };
    }
    logger.warn({
      event: 'nero_document_upload_failed', companyId: ctx.companyId, runId: ctx.runId,
      errorType: error instanceof Error ? error.name : 'Unknown',
      code: error instanceof WahaStagingError ? error.code : undefined,
      httpStatus: error instanceof Error && 'httpStatus' in error && typeof error.httpStatus === 'number' ? error.httpStatus : undefined,
      providerCode: error instanceof Error && 'providerCode' in error && typeof error.providerCode === 'number' ? error.providerCode : undefined,
    });
    return { refusal: 'Não consegui gerar o arquivo agora', code: 'FAILED' };
  }
}
```

  Na linha 65 (relatório): `const sent = await deliverDocument(delivery, ctx, { bytes: pdf.buffer, fileName: pdf.filename, mimeType: 'application/pdf' });`.
  Em `proposal-read-tools.ts`: linha 12 `import { deliverDocument } from './document-tools.js';` e linha 109 `const sent = await deliverDocument(delivery, ctx, { bytes: pdf.bytes, fileName: pdf.filename, mimeType: 'application/pdf' });`.

- [ ] **Step 7: Rodar.** `npx vitest run tests/nero-document-types.test.ts tests/nero-proposal-tools.test.ts tests/nero-multicompany.test.ts tests/nero-company-isolation.test.ts tests/nero-no-dash.test.ts`
  Esperado: PASS.
- [ ] **Step 8:** `npm run typecheck`. Esperado: sem erros. Se alguma classe de teste sobrescrever `upload` com o parâmetro antigo, o typecheck aceita (bivariança de método). Não mude esses testes além do Step 2.
- [ ] **Step 9:** Deixar no working tree.

---

## Etapa 3: `enviar_xmls_whatsapp`

### Task 6: ferramenta de leitura, fiação e kit de teste (7.1, RN1 a RN9, RN22)

**Files:**
- Create: `backend/src/assistant/tools/xml-tools.ts`
- Create: `backend/tests/helpers/nero-xml-kit.ts`
- Create: `backend/tests/nero-xml-whatsapp.test.ts`
- Modify: `backend/src/assistant/tools/index.ts:14-58,74`
- Modify: `backend/src/assistant/assistant.module.ts:53-63`
- Modify: `backend/src/fiscal/fiscal.module.ts:23` (exports)
- Modify: `backend/tests/helpers/nero-test-kit.ts:74`, `backend/tests/nero-crm-fixture.ts:173`, `backend/tests/nero-sales-fixture.ts:~143`, `backend/tests/nero-company-isolation.test.ts:207`

- [ ] **Step 1: Kit de teste.** Crie `tests/helpers/nero-xml-kit.ts`:

```ts
// Ambiente das ferramentas de XML do Nero (Spec Nero XMLs): serviços reais sobre o banco isolado e registro só com as ferramentas novas.
import { randomUUID } from 'node:crypto';
import * as s from '@gestaonf/database/schema';
import { ActionService, type ProposeResult } from '../../src/assistant/actions/action.service.js';
import { ConversationService } from '../../src/assistant/conversation.service.js';
import { NeroDocumentDelivery, type UploadedDocument } from '../../src/assistant/documents/document-delivery.js';
import type { ExecutionContext } from '../../src/assistant/execution-context.js';
import { ToolRegistry } from '../../src/assistant/tools/registry.js';
import { createXmlWhatsappTool } from '../../src/assistant/tools/xml-tools.js';
import { CompaniesService } from '../../src/companies/companies.service.js';
import type { DatabaseService } from '../../src/database/database.module.js';
import { AccountantXmlDeliveryService } from '../../src/fiscal/accountant-xml-delivery.service.js';
import { NfseXmlExportService } from '../../src/fiscal/nfse-xml-export.service.js';
import type { OutboundMimeType } from '../../src/whatsapp/whatsapp-outbound.service.js';
import { emailStack } from '../accountant-xml-fixtures.js';
import type { TestDb } from '../nfse-fixtures.js';
import { createNeroContext } from './nero-test-kit.js';

/** Entrega que só registra o arquivo e o devolve como preparado, sem WAHA. */
export class RecordingDelivery extends NeroDocumentDelivery {
  readonly files: { bytes: Buffer; fileName: string; mimeType: OutboundMimeType }[] = [];
  constructor() { super(undefined as never, undefined as never, undefined as never); }
  override async upload(_ctx: ExecutionContext, file: { bytes: Buffer; fileName: string; mimeType: OutboundMimeType }): Promise<UploadedDocument> {
    this.files.push(file);
    return { kind: 'WAHA_STAGED', stagingId: randomUUID(), mimeType: file.mimeType };
  }
}

export function xmlNero(db: TestDb, options: { emailEnv?: Record<string, string | undefined>; attachmentLimit?: number; delivery?: NeroDocumentDelivery } = {}) {
  const database = { db } as unknown as DatabaseService;
  const stack = emailStack(db, options.emailEnv);
  const exports = new NfseXmlExportService(database);
  const accountantXml = new AccountantXmlDeliveryService(database, exports, stack.emails, stack.provider);
  if (options.attachmentLimit) accountantXml.attachmentLimit = options.attachmentLimit;
  const companies = new CompaniesService(database, undefined as never);
  const conversations = new ConversationService(database);
  const recording = new RecordingDelivery();
  const registry = new ToolRegistry()
    .registerRead(createXmlWhatsappTool(exports, options.delivery ?? recording));
  const actions = new ActionService(database, registry);
  /** Ferramenta de leitura disponível no contexto (falha se o catálogo não a oferecer). */
  const read = (ctx: ExecutionContext, name: string) => {
    const tool = registry.readTools(ctx).find((item) => item.name === name);
    if (!tool) throw new Error(`Ferramenta ${name} indisponível neste contexto`);
    return (args: unknown) => tool.run(ctx, args);
  };
  return { registry, actions, read, delivery: recording, exports, accountantXml, companies, conversations, stack };
}

export const contextFor = (db: TestDb, world: { owner: string; company: string }, userId = world.owner) =>
  createNeroContext(db, { userId, companyId: world.company, companyName: 'Empresa Teste' });

/** Mensagem gravada na conversa (padrão: digitada pelo usuário). */
export const say = (db: TestDb, ctx: ExecutionContext, content: string, source: 'TEXT' | 'AUDIO' | 'MEDIA' | 'BUTTON' | 'SYSTEM' = 'TEXT', role: 'USER' | 'ASSISTANT' | 'TOOL' = 'USER', inboxEventId: string | null = null) =>
  db.insert(s.neroMessages).values({ conversationId: ctx.conversationId, role, source, content, inboxEventId });

export function proposed(result: ProposeResult) {
  if (!result.ok) throw new Error(`${result.cause.kind}: ${result.cause.message}`);
  return result;
}
export function refused(result: ProposeResult) {
  if (result.ok) throw new Error(`A proposta deveria falhar, mas gerou: ${result.summary}`);
  return result.cause;
}
```

- [ ] **Step 2: Escrever os testes que falham.** Crie `tests/nero-xml-whatsapp.test.ts`:

```ts
// Ferramenta enviar_xmls_whatsapp (Spec Nero XMLs 7.1, RN1 a RN9, RN22).
import { Logger } from '@nestjs/common';
import { unzipSync } from 'fflate';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { WahaStagingError } from '../src/assistant/documents/waha-pdf-staging.service.js';
import { NeroDocumentDelivery, type UploadedDocument } from '../src/assistant/documents/document-delivery.js';
import { XML_WHATSAPP_TOO_LARGE } from '../src/assistant/tools/xml-tools.js';
import { ACCOUNTANT, productionWorld, seedDocument } from './accountant-xml-fixtures.js';
import { seedMember } from './helpers/crm-test-env.js';
import { contextFor, xmlNero } from './helpers/nero-xml-kit.js';
import { createIsolatedDatabase } from './nfse-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
beforeAll(async () => { env = await createIsolatedDatabase('nero_xml_wa'); });
afterAll(async () => { await env?.drop(); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
const NOV = { ano: 2026, mes: 11 };
const at = new Date('2026-11-10T12:00:00Z');

class TooLargeDelivery extends NeroDocumentDelivery {
  constructor() { super(undefined as never, undefined as never, undefined as never); }
  override async upload(): Promise<UploadedDocument> { throw new WahaStagingError('TOO_LARGE'); }
}

describe('enviar_xmls_whatsapp', () => {
  it('entrega o zip do mês ao usuário com o nome do site, só produção autorizada, e memória sem e-mail', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    await seedDocument(env.db, world, sale, { number: 2, authorizedAt: at });
    await seedDocument(env.db, world, sale, { number: 3, authorizedAt: at, environment: 'HOMOLOGATION' });
    await seedDocument(env.db, world, sale, { number: 4, authorizedAt: at, status: 'CANCELLED' });
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    const result = await nero.read(ctx, 'enviar_xmls_whatsapp')(NOV);
    const fileName = `XMLs-${world.issuerTaxId}-2026-11.zip`;
    expect(result.output).toEqual({ ok: true, mes: '11/2026', notas: 2, arquivo: fileName, envio: 'o arquivo segue junto com a sua resposta' });
    expect(result.memory).toBe('XMLs de 11/2026 enviados pelo WhatsApp: 2 notas');
    expect(result.documents).toEqual([expect.objectContaining({ kind: 'WAHA_STAGED', mimeType: 'application/zip', fileName, title: 'XMLs das NFS-e de 11/2026' })]);
    expect(nero.delivery.files).toHaveLength(1);
    expect(nero.delivery.files[0]).toMatchObject({ fileName, mimeType: 'application/zip' });
    expect(Object.keys(unzipSync(new Uint8Array(nero.delivery.files[0].bytes)))).toHaveLength(2);
    expect(JSON.stringify([result.output, result.memory])).not.toContain(ACCOUNTANT);
  });

  it('mês corrente vai sem aviso; mês futuro e mês vazio recusam com o texto do site, sem arquivo', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: new Date() });
    const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date()).split('-').map(Number);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    const current = await nero.read(ctx, 'enviar_xmls_whatsapp')({ ano: year, mes: month });
    expect(current.output).toMatchObject({ ok: true, notas: 1 });
    const future = await nero.read(ctx, 'enviar_xmls_whatsapp')({ ano: 2100, mes: 1 });
    expect(future).toMatchObject({ output: { ok: false, mes: '01/2100', motivo: 'Escolha um mês que já começou.' }, memory: 'XMLs de 01/2100 não enviados: Escolha um mês que já começou.' });
    const empty = await nero.read(ctx, 'enviar_xmls_whatsapp')({ ano: 2026, mes: 10 });
    expect(empty.output).toEqual({ ok: false, mes: '10/2026', motivo: 'Não há XMLs autorizados no período 10/2026.' });
    expect(nero.delivery.files).toHaveLength(1);
  });

  it('acima do teto do staging recusa com M3 sem preparar arquivo; recusa TOO_LARGE do staging também vira M3', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    vi.stubEnv('NERO_WAHA_PDF_MAX_BYTES', '50');
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    expect((await nero.read(ctx, 'enviar_xmls_whatsapp')(NOV)).output).toEqual({ ok: false, mes: '11/2026', motivo: XML_WHATSAPP_TOO_LARGE });
    expect(nero.delivery.files).toHaveLength(0);
    vi.unstubAllEnvs();
    const staged = xmlNero(env.db, { delivery: new TooLargeDelivery() });
    expect((await staged.read(ctx, 'enviar_xmls_whatsapp')(NOV)).output).toEqual({ ok: false, mes: '11/2026', motivo: XML_WHATSAPP_TOO_LARGE });
  });

  it('usa só a empresa da conversa', async () => {
    const a = await productionWorld(env.db);
    await seedDocument(env.db, a.world, a.sale, { number: 1, authorizedAt: at });
    const b = await productionWorld(env.db);
    const nero = xmlNero(env.db);
    const result = await nero.read(await contextFor(env.db, b.world), 'enviar_xmls_whatsapp')(NOV);
    expect(result.output).toMatchObject({ ok: false, motivo: 'Não há XMLs autorizados no período 11/2026.' });
  });

  it('aparece só com fiscal.xml_export; argumentos fora do contrato são recusados', async () => {
    const { world } = await productionWorld(env.db);
    const nero = xmlNero(env.db);
    const seed = { accountId: world.actor.accountId, companyId: world.company };
    const without = await contextFor(env.db, world, await seedMember(env.db, seed, 'COLLABORATOR', ['company.access']));
    expect(nero.registry.readTools(without).map((tool) => tool.name)).not.toContain('enviar_xmls_whatsapp');
    const withPermission = await contextFor(env.db, world, await seedMember(env.db, seed, 'COLLABORATOR', ['fiscal.xml_export']));
    expect(nero.registry.readTools(withPermission).map((tool) => tool.name)).toContain('enviar_xmls_whatsapp');
    const run = nero.read(withPermission, 'enviar_xmls_whatsapp');
    await expect(run({ ano: 2026, mes: 13 })).rejects.toThrow();
    await expect(run({ ano: 2026, mes: 11, email: 'x@example.test' })).rejects.toThrow();
  });

  it('o log do envio não leva nome de arquivo nem e-mail', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const ctx = await contextFor(env.db, world);
    await xmlNero(env.db).read(ctx, 'enviar_xmls_whatsapp')(NOV);
    const events = spy.mock.calls.map(([payload]) => payload as Record<string, unknown>).filter((payload) => payload?.event === 'nero_xml_whatsapp_sent');
    expect(events).toEqual([{ event: 'nero_xml_whatsapp_sent', companyId: world.company, runId: ctx.runId, period: '2026-11', documentCount: 1, sizeBytes: expect.any(Number) }]);
    expect(JSON.stringify(events)).not.toMatch(/XMLs-|@/);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar.** `npx vitest run tests/nero-xml-whatsapp.test.ts`
  Esperado: FAIL (módulo `xml-tools.js` não existe).

- [ ] **Step 4: Implementar.** Crie `src/assistant/tools/xml-tools.ts`:

```ts
// backend/src/assistant/tools/xml-tools.ts
// XMLs das NFS-e pelo Nero (Spec Nero XMLs, seção 7): pasta do mês pelo WhatsApp e envio ao contador.
import { HttpException, Logger } from '@nestjs/common';
import { z } from 'zod';
import { type NfseXmlExportService, periodKey, periodLabel, XmlPackageTooLargeError, type XmlPeriod } from '../../fiscal/nfse-xml-export.service.js';
import type { NeroDocumentDelivery } from '../documents/document-delivery.js';
import { stagingMaxFileBytes } from '../documents/waha-pdf-staging.service.js';
import { deliverDocument } from './document-tools.js';
import { parseToolArgs } from './read-support.js';
import type { ReadTool } from './types.js';

/** M3 da Spec. */
export const XML_WHATSAPP_TOO_LARGE = 'A pasta com XMLs passou do limite de envio pelo WhatsApp. Baixe no GestãoNF, em Fiscal → Envio de XML.';
const logger = new Logger('NeroXml');

/** RN2: ano e mês sempre explícitos; o modelo pergunta o mês antes de chamar. */
export const monthArgs = z.object({ ano: z.number().int().min(2000).max(2100), mes: z.number().int().min(1).max(12) }).strict();
export const monthParameters = {
  type: 'object',
  properties: { ano: { type: 'integer', description: 'Ano com quatro dígitos.' }, mes: { type: 'integer', description: 'Mês de 1 a 12.' } },
  required: ['ano', 'mes'], additionalProperties: false,
};
export const periodOf = (args: z.output<typeof monthArgs>): XmlPeriod => ({ year: args.ano, month: args.mes });
export const notes = (count: number) => `${count} ${count === 1 ? 'nota' : 'notas'}`;

/** Código e mensagem de uma recusa HTTP do domínio fiscal ({ code, message }); outros erros, null. */
export function domainRefusal(error: unknown): { code: string; message: string } | null {
  if (!(error instanceof HttpException)) return null;
  const response = error.getResponse();
  if (typeof response !== 'object' || response === null) return null;
  const { code, message } = response as { code?: unknown; message?: unknown };
  return typeof code === 'string' && typeof message === 'string' ? { code, message } : null;
}

/** RN7 a RN9: a pasta vai só para o chat do próprio usuário, sem confirmação, até o teto do staging. */
export function createXmlWhatsappTool(exports: NfseXmlExportService, delivery: NeroDocumentDelivery): ReadTool {
  return {
    kind: 'READ',
    name: 'enviar_xmls_whatsapp',
    permission: 'fiscal.xml_export',
    sendsDocument: true,
    description: 'Gera a pasta compactada (zip) com os XMLs das NFS-e de produção autorizadas de um mês da empresa desta conversa e a envia ao próprio usuário junto com a resposta. Só use com ano e mês ditos pelo usuário; se ele não disser o mês, pergunte antes. Não envia para outras pessoas.',
    parameters: monthParameters,
    async run(ctx, raw) {
      const p = periodOf(parseToolArgs(monthArgs, raw));
      const mes = periodLabel(p);
      const refused = (motivo: string, code: string) => {
        logger.warn({ event: 'nero_xml_whatsapp_refused', companyId: ctx.companyId, runId: ctx.runId, period: periodKey(p), code });
        return { output: { ok: false, mes, motivo }, memory: `XMLs de ${mes} não enviados: ${motivo}` };
      };
      let pkg: Awaited<ReturnType<NfseXmlExportService['buildPackage']>>;
      try {
        pkg = await exports.buildPackage(ctx.companyId, p, stagingMaxFileBytes());
      } catch (error) {
        if (error instanceof XmlPackageTooLargeError) return refused(XML_WHATSAPP_TOO_LARGE, 'TOO_LARGE');
        const known = domainRefusal(error);
        if (known && (known.code === 'XML_PERIOD_FUTURE' || known.code === 'XML_PERIOD_EMPTY')) return refused(known.message, known.code);
        throw error;
      }
      const sent = await deliverDocument(delivery, ctx, { bytes: pkg.content, fileName: pkg.fileName, mimeType: 'application/zip' });
      if ('refusal' in sent) return refused(sent.code === 'TOO_LARGE' ? XML_WHATSAPP_TOO_LARGE : sent.refusal, sent.code);
      // Sem nome do arquivo no log: ele leva o CNPJ.
      logger.log({ event: 'nero_xml_whatsapp_sent', companyId: ctx.companyId, runId: ctx.runId, period: periodKey(p), documentCount: pkg.documentCount, sizeBytes: pkg.content.length });
      return {
        output: { ok: true, mes, notas: pkg.documentCount, arquivo: pkg.fileName, envio: 'o arquivo segue junto com a sua resposta' },
        memory: `XMLs de ${mes} enviados pelo WhatsApp: ${notes(pkg.documentCount)}`,
        documents: [{ ...sent.uploaded, fileName: pkg.fileName, title: `XMLs das NFS-e de ${mes}` }],
      };
    },
  };
}
```

  Se o import `type NfseXmlExportService` mais `NfseXmlExportService['buildPackage']` acusar erro de uso como valor, troque por `import type { NfseXmlExportService } ...` separado dos valores.

- [ ] **Step 5: Fiação.**
  - `src/fiscal/fiscal.module.ts`: acrescente `NfseXmlExportService` ao array `exports`.
  - `src/assistant/tools/index.ts`:
    - imports novos: `import type { AccountantXmlDeliveryService } from '../../fiscal/accountant-xml-delivery.service.js';`, `import type { NfseXmlExportService } from '../../fiscal/nfse-xml-export.service.js';`, `import type { ConversationService } from '../conversation.service.js';` e `import { createXmlWhatsappTool } from './xml-tools.js';`;
    - no tipo `ReadServices`, depois de `forms: FormsService;`, acrescente `xmlExports: NfseXmlExportService; accountantXml: AccountantXmlDeliveryService; conversations: ConversationService;`;
    - depois de `.registerRead(createTaxProfilesTool(readers.fiscal, readers.companies))`, acrescente `.registerRead(createXmlWhatsappTool(readers.xmlExports, readers.delivery))`.
  - `src/assistant/assistant.module.ts`:
    - importe `NfseXmlExportService` e `AccountantXmlDeliveryService` de `../fiscal/...`;
    - acrescente ao fim dos parâmetros da `useFactory`: `, xmlExports: NfseXmlExportService, accountantXml: AccountantXmlDeliveryService, conversations: ConversationService`;
    - no objeto passado a `createToolRegistry`, acrescente `xmlExports, accountantXml, conversations`;
    - no fim do array `inject`, acrescente `NfseXmlExportService, AccountantXmlDeliveryService, ConversationService`.
  - Construtores de `ReadServices` nos testes: em cada um, depois da propriedade `forms: ...`, acrescente a linha abaixo e os imports correspondentes (`NfseXmlExportService` de `src/fiscal/nfse-xml-export.service.js`, `AccountantXmlDeliveryService` de `src/fiscal/accountant-xml-delivery.service.js`, `ConversationService` de `src/assistant/conversation.service.js`, com `../` ou `../../` conforme a pasta):
    - `tests/helpers/nero-test-kit.ts` (usa `database`): `xmlExports: app.get(NfseXmlExportService), accountantXml: app.get(AccountantXmlDeliveryService), conversations: new ConversationService(database),`
    - `tests/nero-crm-fixture.ts`, `tests/nero-sales-fixture.ts` e `tests/nero-company-isolation.test.ts` (usam `databaseService`): `xmlExports: app.get(NfseXmlExportService), accountantXml: app.get(AccountantXmlDeliveryService), conversations: new ConversationService(databaseService),`
    - `tests/helpers/nero-multicompany-kit.ts` usa `testReadServices` e não muda.
    - O `FiscalModule` já está no grafo desses apps, porque `SalesModule` o importa (`src/sales/sales.module.ts:10`).

- [ ] **Step 6: Rodar.** `npx vitest run tests/nero-xml-whatsapp.test.ts`. Esperado: PASS.
- [ ] **Step 7: Regressão e typecheck.** `npm run typecheck` e depois `npx vitest run tests/nero-crm-tools.test.ts tests/nero-company-fiscal.test.ts tests/nero-company-isolation.test.ts tests/nero-multicompany.test.ts tests/nero-texts-punctuation.test.ts tests/nero-no-dash.test.ts`
  Esperado: sem erros e PASS.
- [ ] **Step 8:** Deixar no working tree.

---

## Etapa 4: `enviar_xmls_contador`

### Task 7: operação de escrita (7.2, RN10 a RN14, D4, D5)

**Files:**
- Modify: `backend/src/assistant/tools/xml-tools.ts` (acrescentar)
- Modify: `backend/src/assistant/tools/index.ts` (registro)
- Modify: `backend/tests/helpers/nero-xml-kit.ts` (registro)
- Create: `backend/tests/nero-xml-accountant.test.ts`

- [ ] **Step 1: Escrever os testes que falham.** Crie `tests/nero-xml-accountant.test.ts`:

```ts
// Operação enviar_xmls_contador (Spec Nero XMLs 7.2, RN10 a RN14, D4 e D5).
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { ACCOUNTING_EMAIL_MISSING_TEXT, XML_EMAIL_TOO_LARGE } from '../src/assistant/tools/xml-tools.js';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
import { ACCOUNTANT, PRODUCTION_EMAIL_ENV, productionWorld, seedDocument } from './accountant-xml-fixtures.js';
import { seedMember } from './helpers/crm-test-env.js';
import { contextFor, proposed, refused, xmlNero } from './helpers/nero-xml-kit.js';
import { createIsolatedDatabase } from './nfse-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
beforeAll(async () => { env = await createIsolatedDatabase('nero_xml_acc'); });
afterAll(async () => { await env?.drop(); });
const at = new Date('2026-11-10T12:00:00Z');
const DASH = /[–—]/;
const CHANGED = 'O resultado desta operação mudou desde o resumo. Peça uma nova proposta para conferir antes de confirmar.';
const send = (ano = 2026, mes = 11) => ({ tool: 'enviar_xmls_contador', args: { ano, mes } });
const deliveriesOf = (companyId: string) => env.db.select().from(s.accountantXmlDeliveries).where(eq(s.accountantXmlDeliveries.companyId, companyId));
const emailsOf = (companyId: string) => env.db.select().from(s.emailMessages).where(eq(s.emailMessages.companyId, companyId));

describe('enviar_xmls_contador', () => {
  it('propõe com quantidade e destinatário mascarado sem gravar no ensaio; a confirmação cria um envio MANUAL do usuário', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    await seedDocument(env.db, world, sale, { number: 2, authorizedAt: at });
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    const p = proposed(await nero.actions.propose(ctx, [send()]));
    expect(p.summary).toContain('1. Enviar ao contador os XMLs de 2 notas de 11/2026 para c***@example.test.');
    expect(p.summary).not.toMatch(DASH);
    expect(await deliveriesOf(world.company)).toHaveLength(0);
    expect(await emailsOf(world.company)).toHaveLength(0);
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'EXECUTED', labels: ['XMLs de 11/2026 enviados ao contador'] });
    const rows = await deliveriesOf(world.company);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ trigger: 'MANUAL', requestedByUserId: world.owner, recipient: ACCOUNTANT, documentCount: 2, status: 'QUEUED' });
  });

  it('uma nota no singular; duas confirmações simultâneas geram um envio; nova proposta do mesmo mês gera outro', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    const p = proposed(await nero.actions.propose(ctx, [send()]));
    expect(p.summary).toContain('Enviar ao contador os XMLs de 1 nota de 11/2026');
    const outcomes = await Promise.all([nero.actions.confirm(p.actionId, ctx), nero.actions.confirm(p.actionId, ctx)]);
    expect(outcomes.map((outcome) => outcome.status).sort()).toEqual(['ALREADY_EXECUTED', 'EXECUTED']);
    expect(await deliveriesOf(world.company)).toHaveLength(1);
    const again = proposed(await nero.actions.propose(ctx, [send()]));
    expect(again.summary).not.toMatch(/já enviado/i);
    expect(await nero.actions.confirm(again.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    expect(await deliveriesOf(world.company)).toHaveLength(2);
  });

  it('recusas na proposta: sem e-mail (M7), mês vazio, mês futuro e acima de 10 MB (M6)', async () => {
    const semEmail = await productionWorld(env.db, null);
    await seedDocument(env.db, semEmail.world, semEmail.sale, { number: 1, authorizedAt: at });
    const nero = xmlNero(env.db);
    expect(refused(await nero.actions.propose(await contextFor(env.db, semEmail.world), [send()])).message).toBe(ACCOUNTING_EMAIL_MISSING_TEXT);
    const vazio = await productionWorld(env.db);
    const ctxVazio = await contextFor(env.db, vazio.world);
    expect(refused(await nero.actions.propose(ctxVazio, [send(2026, 10)])).message).toBe('Não há XMLs autorizados no período 10/2026.');
    expect(refused(await nero.actions.propose(ctxVazio, [send(2100, 1)])).message).toBe('Escolha um mês que já começou.');
    const grande = await productionWorld(env.db);
    await seedDocument(env.db, grande.world, grande.sale, { number: 1, authorizedAt: at, xml: `<NFSe>${'z'.repeat(5000)}</NFSe>` });
    const small = xmlNero(env.db, { attachmentLimit: 50 });
    expect(refused(await small.actions.propose(await contextFor(env.db, grande.world), [send()])).message).toBe(XML_EMAIL_TOO_LARGE);
  });

  it('nota autorizada ou e-mail trocado entre a proposta e a confirmação: o resultado mudou e nada é enviado', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const nero = xmlNero(env.db, { emailEnv: PRODUCTION_EMAIL_ENV });
    const ctx = await contextFor(env.db, world);
    const first = proposed(await nero.actions.propose(ctx, [send()]));
    await seedDocument(env.db, world, sale, { number: 2, authorizedAt: at });
    expect(await nero.actions.confirm(first.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT', message: CHANGED } });
    const second = proposed(await nero.actions.propose(ctx, [send()]));
    await env.db.update(s.companies).set({ accountingEmail: 'outro@escritorio.com.br' }).where(eq(s.companies.id, world.company));
    expect(await nero.actions.confirm(second.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT', message: CHANGED } });
    expect(await deliveriesOf(world.company)).toHaveLength(0);
  });

  it('sem fiscal.xml_export: fora do catálogo e proposta negada com o texto padrão', async () => {
    const { world, sale } = await productionWorld(env.db);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const member = await seedMember(env.db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['company.access']);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world, member);
    expect(nero.registry.writeOperations(ctx).map((op) => op.name)).not.toContain('enviar_xmls_contador');
    expect(refused(await nero.actions.propose(ctx, [send()]))).toMatchObject({ kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE });
  });

  it('recusa da base de e-mail mantém a mensagem atual', async () => {
    const { world, sale } = await productionWorld(env.db, 'outro@example.test');
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const cause = refused(await xmlNero(env.db).actions.propose(await contextFor(env.db, world), [send()]));
    expect(cause.message).toBe('Sem domínio próprio, envie ao e-mail da conta Resend ou aos destinatários de simulação');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run tests/nero-xml-accountant.test.ts`
  Esperado: FAIL (constantes não exportadas e operação inexistente).

- [ ] **Step 3: Implementar.** Em `src/assistant/tools/xml-tools.ts`:
  - troque o import do Nest para `import { HttpException, Logger, UnprocessableEntityException } from '@nestjs/common';`;
  - acrescente `import { createHash } from 'node:crypto';`, `import type { AccountantXmlDeliveryService } from '../../fiscal/accountant-xml-delivery.service.js';` e `import { requireTransaction } from './user-operations.js';`;
  - troque `import type { ReadTool } from './types.js';` por `import type { ReadTool, WriteOperation } from './types.js';`;
  - acrescente no fim do arquivo:

```ts
/** M6 e M7 da Spec: as mensagens do site citam botões; estas falam com quem está no WhatsApp. */
export const XML_EMAIL_TOO_LARGE = 'O arquivo passou de 10 MB e não pode ir por e-mail. Posso enviar a pasta aqui pelo WhatsApp, ou você baixa no GestãoNF, em Fiscal → Envio de XML.';
export const ACCOUNTING_EMAIL_MISSING_TEXT = 'A empresa não tem e-mail da contabilidade cadastrado.';

const summaryMonth = (args: Record<string, unknown>) =>
  typeof args.ano === 'number' && typeof args.mes === 'number' ? periodLabel({ year: args.ano, month: args.mes }) : 'um mês';
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/**
 * RN10 a RN14: envio ao e-mail da contabilidade cadastrado, só com confirmação. A chave da operação é a `request_key`
 * do envio; a confirmationKey (D5) barra a confirmação se a quantidade de notas ou o destinatário mudarem.
 */
export function sendXmlToAccountantOperation(accountantXml: AccountantXmlDeliveryService): WriteOperation<z.output<typeof monthArgs>> {
  return {
    kind: 'WRITE',
    name: 'enviar_xmls_contador',
    permission: 'fiscal.xml_export',
    description: 'Envia por e-mail ao e-mail da contabilidade cadastrado na empresa a pasta com os XMLs das NFS-e de produção autorizadas de um mês. dados: {"ano": ano, "mes": 1 a 12}. Não aceita destinatário: vai sempre para o e-mail da contabilidade. Se o usuário não disser o mês, pergunte antes. Para cadastrar ou trocar o e-mail no mesmo pedido, coloque alterar_email_contabilidade antes, no mesmo lote.',
    schema: monthArgs,
    summarize: (args) => `Enviar ao contador os XMLs de ${summaryMonth(args)}`,
    async execute(db, ctx, args, options) {
      const p = periodOf(args);
      try {
        const { view, recipient } = await accountantXml.sendManualInTx(requireTransaction(db), ctx.companyId, ctx.userId, options.idempotencyKey, p);
        return {
          entityId: view.id,
          label: `XMLs de ${periodLabel(p)} enviados ao contador`,
          summary: `Enviar ao contador os XMLs de ${notes(view.documentCount)} de ${periodLabel(p)} para ${view.recipientMasked}.`,
          confirmationKey: `${view.documentCount}:${sha256(recipient.toLowerCase())}`,
          logs: [{ event: 'nero_accountant_xml_sent', companyId: ctx.companyId, deliveryId: view.id, period: periodKey(p), documentCount: view.documentCount }],
        };
      } catch (error) {
        const known = domainRefusal(error);
        if (known?.code === 'XML_PACKAGE_TOO_LARGE') throw new UnprocessableEntityException({ code: known.code, message: XML_EMAIL_TOO_LARGE });
        if (known?.code === 'ACCOUNTING_EMAIL_MISSING') throw new UnprocessableEntityException({ code: known.code, message: ACCOUNTING_EMAIL_MISSING_TEXT });
        throw error;
      }
    },
  };
}
```

  `requireTransaction` vem de `user-operations.ts`: a mensagem interna dele é guarda de defeito de programação, fixada por `tests/user-operations-types.test.ts`, e fica como está.

  - Em `src/assistant/tools/index.ts`: troque o import por `import { createXmlWhatsappTool, sendXmlToAccountantOperation } from './xml-tools.js';` e acrescente ao fim da cadeia `.registerWrite(sendXmlToAccountantOperation(readers.accountantXml))`, antes do `;`.
  - Em `tests/helpers/nero-xml-kit.ts`: troque o import por `import { createXmlWhatsappTool, sendXmlToAccountantOperation } from '../../src/assistant/tools/xml-tools.js';` e acrescente `.registerWrite(sendXmlToAccountantOperation(accountantXml))` depois do `registerRead`.

- [ ] **Step 4: Rodar.** `npx vitest run tests/nero-xml-accountant.test.ts tests/nero-xml-whatsapp.test.ts tests/accountant-xml-delivery.test.ts`
  Esperado: PASS.
- [ ] **Step 5:** `npm run typecheck`. Esperado: sem erros.
- [ ] **Step 6:** Deixar no working tree.

---

## Etapa 5: e-mail da contabilidade pelo Nero

### Task 8: e-mail digitado (`typedUserTexts` e `typedEmailMatches`, RN17, D7)

**Files:**
- Modify: `backend/src/assistant/conversation.service.ts` (depois de `history`, linha 150)
- Create: `backend/src/assistant/tools/company-operations.ts`
- Create: `backend/tests/nero-accounting-email.test.ts`

- [ ] **Step 1: Escrever os testes que falham.** Crie `tests/nero-accounting-email.test.ts`:

```ts
// E-mail da contabilidade pelo Nero (Spec Nero XMLs 7.3, RN15 a RN22, D6 a D9).
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { typedEmailMatches } from '../src/assistant/tools/company-operations.js';
import { productionWorld } from './accountant-xml-fixtures.js';
import { contextFor, say, xmlNero } from './helpers/nero-xml-kit.js';
import { createIsolatedDatabase } from './nfse-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
beforeAll(async () => { env = await createIsolatedDatabase('nero_acc_email'); });
afterAll(async () => { await env?.drop(); });
afterEach(() => vi.restoreAllMocks());

/** Mensagem digitada cuja origem (entrada do WhatsApp) já foi redigida pela retenção. */
async function sayRedacted(ctx: ExecutionContext, content: string) {
  const [link] = await env.db.select().from(s.whatsappLinks).where(eq(s.whatsappLinks.id, ctx.linkId));
  const [event] = await env.db.insert(s.whatsappInboxEvents).values({ connectionId: link.connectionId, providerMessageId: randomUUID(), senderId: link.senderId,
    eventType: 'MESSAGE', messageType: 'text', messageText: content, payload: {}, redactedAt: new Date() }).returning();
  await say(env.db, ctx, content, 'TEXT', 'USER', event.id);
}

describe('typedEmailMatches (D7)', () => {
  it('acha o e-mail inteiro sem diferenciar maiúsculas e sem formatação nem pontuação final', () => {
    expect(typedEmailMatches(['o novo é *Contab@Escritorio.com.br*.'], 'contab@escritorio.com.br')).toBe(true);
    expect(typedEmailMatches(['manda para <contab@escritorio.com.br>, por favor'], 'CONTAB@escritorio.com.br')).toBe(true);
    expect(typedEmailMatches(['mailto:contab@escritorio.com.br!'], 'contab@escritorio.com.br')).toBe(true);
  });
  it('não aceita parte de outro e-mail nem texto sem o e-mail', () => {
    expect(typedEmailMatches(['xa@b.com.br'], 'a@b.com')).toBe(false);
    expect(typedEmailMatches(['a@b.com.br'], 'a@b.com')).toBe(false);
    expect(typedEmailMatches(['troca o e-mail da contabilidade'], 'a@b.com')).toBe(false);
    expect(typedEmailMatches([], 'a@b.com')).toBe(false);
  });
});

describe('typedUserTexts (RN17)', () => {
  it('só mensagens do usuário digitadas, desta conversa e com origem válida', async () => {
    const { world } = await productionWorld(env.db);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    const other = await contextFor(env.db, world);
    await say(env.db, ctx, 'digitado@escritorio.com.br');
    await say(env.db, ctx, 'falado@escritorio.com.br', 'AUDIO');
    await say(env.db, ctx, 'legenda@escritorio.com.br', 'MEDIA');
    await say(env.db, ctx, 'nero@escritorio.com.br', 'TEXT', 'ASSISTANT');
    await say(env.db, ctx, 'ferramenta@escritorio.com.br', 'SYSTEM', 'TOOL');
    await say(env.db, other, 'outra@escritorio.com.br');
    await sayRedacted(ctx, 'redigido@escritorio.com.br');
    expect(await nero.conversations.typedUserTexts(ctx.conversationId)).toEqual(['digitado@escritorio.com.br']);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run tests/nero-accounting-email.test.ts`
  Esperado: FAIL (módulo `company-operations.js` não existe).

- [ ] **Step 3: `typedUserTexts`.** Em `src/assistant/conversation.service.ts`, depois do método `history`, acrescente:

```ts
  /**
   * Textos digitados pelo usuário nesta conversa, com origem ainda válida (Spec Nero XMLs RN17). Áudio transcrito, legenda
   * de arquivo, botão, falas do Nero e saídas de ferramentas ficam de fora: só o que ele digitou comprova um e-mail.
   */
  async typedUserTexts(conversationId: string, executor: DbExecutor = this.database.db): Promise<string[]> {
    const rows = await executor.select({ content: neroMessages.content }).from(neroMessages)
      .leftJoin(whatsappInboxEvents, eq(whatsappInboxEvents.id, neroMessages.inboxEventId))
      .where(and(eq(neroMessages.conversationId, conversationId), eq(neroMessages.role, 'USER'), eq(neroMessages.source, 'TEXT'), currentOrigin()))
      .orderBy(neroMessages.seq);
    return rows.map((row) => row.content);
  }
```

  `and`, `eq`, `neroMessages`, `whatsappInboxEvents`, `currentOrigin` e `DbExecutor` já estão no arquivo. Se `DbExecutor` não estiver importado, importe de `./db-types.js`.

- [ ] **Step 4: `typedEmailMatches`.** Crie `src/assistant/tools/company-operations.ts`:

```ts
// backend/src/assistant/tools/company-operations.ts
// Alterações de cadastro da empresa pelo Nero (Spec Nero XMLs 7.3): só o e-mail da contabilidade.

/** Candidatos a e-mail num texto: sem espaço, sinais de citação nem pontuação de separação (inclusive ":" de "mailto:"). */
const EMAIL_TOKEN = /[^\s<>()[\]{}"',;:]+@[^\s<>()[\]{}"',;:]+/g;

/** RN17: o e-mail aparece inteiro num dos textos, sem diferenciar maiúsculas, ignorando *_~ nas pontas e . ! ? no fim. */
export function typedEmailMatches(texts: readonly string[], email: string): boolean {
  const wanted = email.trim().toLowerCase();
  return texts.some((text) => (text.match(EMAIL_TOKEN) ?? []).some((token) =>
    token.replace(/^[*_~]+/, '').replace(/[*_~.!?]+$/, '').toLowerCase() === wanted));
}
```

- [ ] **Step 5: Rodar.** `npx vitest run tests/nero-accounting-email.test.ts`. Esperado: PASS.
- [ ] **Step 6:** `npm run typecheck`. Esperado: sem erros.
- [ ] **Step 7:** Deixar no working tree.

### Task 9: `alterar_email_contabilidade` (7.3, RN15 a RN19, RN22)

**Files:**
- Modify: `backend/src/assistant/tools/company-operations.ts`
- Modify: `backend/src/assistant/tools/index.ts`, `backend/tests/helpers/nero-xml-kit.ts`
- Test: `backend/tests/nero-accounting-email.test.ts`

- [ ] **Step 1: Escrever os testes que falham.** Em `tests/nero-accounting-email.test.ts`:
  - acrescente aos imports: `import { Logger } from '@nestjs/common';`, `import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';`, `import { ACCOUNTANT } from './accountant-xml-fixtures.js';` (junto do import existente), `import { seedMember } from './helpers/crm-test-env.js';` e `proposed, refused` no import do kit;
  - troque o import de `company-operations.js` por `import { EMAIL_INVALID, EMAIL_NOT_TYPED, EMAIL_UNCHANGED, typedEmailMatches } from '../src/assistant/tools/company-operations.js';`;
  - acrescente no fim:

```ts
const CHANGED = 'O resultado desta operação mudou desde o resumo. Peça uma nova proposta para conferir antes de confirmar.';
const change = (email: string) => ({ tool: 'alterar_email_contabilidade', args: { email } });
const accountingEmailOf = async (companyId: string) => (await env.db.select({ value: s.companies.accountingEmail }).from(s.companies).where(eq(s.companies.id, companyId)))[0].value;

describe('alterar_email_contabilidade', () => {
  it('e-mail digitado: resumo com o e-mail completo e o atual mascarado; grava só ao confirmar; log sem e-mail', async () => {
    const { world } = await productionWorld(env.db);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    await say(env.db, ctx, 'o e-mail novo da contabilidade é *Novo@Escritorio.com.br*.');
    const p = proposed(await nero.actions.propose(ctx, [change(' novo@escritorio.com.br ')]));
    expect(p.summary).toContain('1. Alterar o e-mail da contabilidade para novo@escritorio.com.br (hoje: c***@example.test). Os XMLs passam a ir para este e-mail, inclusive no envio automático do dia 1º.');
    expect(p.summary).not.toMatch(/[–—]/);
    expect(await accountingEmailOf(world.company)).toBe(ACCOUNTANT);
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'EXECUTED', labels: ['E-mail da contabilidade alterado'] });
    expect(await accountingEmailOf(world.company)).toBe('novo@escritorio.com.br');
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain('nero_accounting_email_changed');
    expect(logged).not.toMatch(/novo@|contador@/i);
  });

  it('sem e-mail cadastrado o resumo diz "não cadastrado"', async () => {
    const { world } = await productionWorld(env.db, null);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    await say(env.db, ctx, 'cadastra contab@escritorio.com.br');
    expect(proposed(await nero.actions.propose(ctx, [change('contab@escritorio.com.br')])).summary).toContain('(hoje: não cadastrado)');
  });

  it('e-mail que não foi digitado pelo usuário nesta conversa: M8 e nada muda', async () => {
    const { world } = await productionWorld(env.db);
    const nero = xmlNero(env.db);
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    for (const [source, role] of [['AUDIO', 'USER'], ['MEDIA', 'USER'], ['TEXT', 'ASSISTANT'], ['SYSTEM', 'TOOL']] as const) {
      const ctx = await contextFor(env.db, world);
      await say(env.db, ctx, 'falado@escritorio.com.br', source, role);
      expect(refused(await nero.actions.propose(ctx, [change('falado@escritorio.com.br')])).message).toBe(EMAIL_NOT_TYPED);
    }
    const redacted = await contextFor(env.db, world);
    await sayRedacted(redacted, 'falado@escritorio.com.br');
    expect(refused(await nero.actions.propose(redacted, [change('falado@escritorio.com.br')])).message).toBe(EMAIL_NOT_TYPED);
    const partial = await contextFor(env.db, world);
    await say(env.db, partial, 'xa@escritorio.com.br');
    expect(refused(await nero.actions.propose(partial, [change('a@escritorio.com.br')])).message).toBe(EMAIL_NOT_TYPED);
    expect(await accountingEmailOf(world.company)).toBe(ACCOUNTANT);
    expect(JSON.stringify(warn.mock.calls)).toContain('nero_accounting_email_not_typed');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('falado@');
  });

  it('e-mail inválido (M9) e igual ao atual (M10)', async () => {
    const { world } = await productionWorld(env.db);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    await say(env.db, ctx, 'contador e CONTADOR@EXAMPLE.TEST');
    expect(refused(await nero.actions.propose(ctx, [change('contador')])).message).toBe(EMAIL_INVALID);
    expect(refused(await nero.actions.propose(ctx, [change('CONTADOR@EXAMPLE.TEST')])).message).toBe(EMAIL_UNCHANGED);
  });

  it('sem company.edit: fora do catálogo e negado com o texto padrão', async () => {
    const { world } = await productionWorld(env.db);
    const member = await seedMember(env.db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['company.access', 'fiscal.xml_export']);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world, member);
    await say(env.db, ctx, 'novo@escritorio.com.br');
    expect(nero.registry.writeOperations(ctx).map((op) => op.name)).not.toContain('alterar_email_contabilidade');
    expect(refused(await nero.actions.propose(ctx, [change('novo@escritorio.com.br')]))).toMatchObject({ kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE });
  });

  it('alteração no site entre a proposta e a confirmação: o resultado mudou', async () => {
    const { world } = await productionWorld(env.db);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    await say(env.db, ctx, 'novo@escritorio.com.br');
    const p = proposed(await nero.actions.propose(ctx, [change('novo@escritorio.com.br')]));
    await env.db.update(s.companies).set({ accountingEmail: 'site@escritorio.com.br' }).where(eq(s.companies.id, world.company));
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { kind: 'CONFLICT', message: CHANGED } });
    expect(await accountingEmailOf(world.company)).toBe('site@escritorio.com.br');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run tests/nero-accounting-email.test.ts`
  Esperado: FAIL (constantes e operação inexistentes).

- [ ] **Step 3: Implementar.** Em `src/assistant/tools/company-operations.ts`, acrescente no topo, depois do comentário de cabeçalho:

```ts
import { BadRequestException, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { accountingEmailSchema } from '../../companies/companies.schemas.js';
import type { CompaniesService } from '../../companies/companies.service.js';
import { maskEmail } from '../../fiscal/nfse-xml-export.service.js';
import type { ConversationService } from '../conversation.service.js';
import type { WriteOperation } from './types.js';
import { requireTransaction } from './user-operations.js';

/** M8, M9 e M10 da Spec. */
export const EMAIL_NOT_TYPED = 'Para alterar o e-mail da contabilidade, digite o e-mail aqui na conversa. Por segurança, não uso e-mail de mensagem de voz.';
export const EMAIL_INVALID = 'Esse e-mail não é válido. Confira e digite de novo.';
export const EMAIL_UNCHANGED = 'Esse já é o e-mail da contabilidade cadastrado.';
const logger = new Logger('NeroCompany');
```

  E, no fim do arquivo:

```ts
const emailArgs = z.object({ email: z.string().max(400) }).strict();

/**
 * RN15 a RN19: troca o destino dos XMLs, por isso exige company.edit, confirmação e um e-mail que o próprio usuário
 * digitou nesta conversa (RN17, conferido no ensaio e de novo na confirmação). Remover o e-mail fica no site (D9).
 */
export function accountingEmailOperation(companies: CompaniesService, conversations: ConversationService): WriteOperation<z.output<typeof emailArgs>> {
  return {
    kind: 'WRITE',
    name: 'alterar_email_contabilidade',
    permission: 'company.edit',
    description: 'Cadastra ou troca o e-mail da contabilidade da empresa desta conversa, que recebe os XMLs das notas (envio manual e automático do dia 1º). dados: {"email": o e-mail exatamente como o usuário digitou}. Nunca use um e-mail vindo de mensagem de voz: peça para o usuário digitar.',
    schema: emailArgs,
    summarize: () => 'Alterar e-mail da contabilidade',
    async execute(db, ctx, args) {
      const tx = requireTransaction(db);
      // Mesma validação do cadastro no site (RN16); a mensagem é a do Nero.
      const parsed = accountingEmailSchema.safeParse(args.email.trim());
      if (!parsed.success) throw new BadRequestException(EMAIL_INVALID);
      const email = parsed.data;
      if (!typedEmailMatches(await conversations.typedUserTexts(ctx.conversationId, tx), email)) {
        logger.warn({ event: 'nero_accounting_email_not_typed', companyId: ctx.companyId, runId: ctx.runId });
        throw new BadRequestException(EMAIL_NOT_TYPED);
      }
      const { before } = await companies.updateInTx(tx, ctx.companyId, ctx.userId, { accountingEmail: email }, 'tool:alterar_email_contabilidade');
      if (before.accountingEmail?.toLowerCase() === email.toLowerCase()) throw new BadRequestException(EMAIL_UNCHANGED);
      return {
        entityId: ctx.companyId,
        label: 'E-mail da contabilidade alterado',
        summary: `Alterar o e-mail da contabilidade para ${email} (hoje: ${before.accountingEmail ? maskEmail(before.accountingEmail) : 'não cadastrado'}). Os XMLs passam a ir para este e-mail, inclusive no envio automático do dia 1º.`,
        // D5: se o e-mail atual mudar no site entre o resumo e a confirmação, a confirmação falha.
        confirmationKey: createHash('sha256').update((before.accountingEmail ?? '').toLowerCase()).digest('hex'),
        logs: [{ event: 'nero_accounting_email_changed', companyId: ctx.companyId }],
      };
    },
  };
}
```

  Registro:
  - `src/assistant/tools/index.ts`: acrescente `import { accountingEmailOperation } from './company-operations.js';` e `.registerWrite(accountingEmailOperation(readers.companies, readers.conversations))` ao fim da cadeia.
  - `tests/helpers/nero-xml-kit.ts`: acrescente `import { accountingEmailOperation } from '../../src/assistant/tools/company-operations.js';`. O registro precisa vir depois da criação de `companies` e `conversations`, que já estão acima no kit. Acrescente `.registerWrite(accountingEmailOperation(companies, conversations))` depois de `.registerWrite(sendXmlToAccountantOperation(accountantXml))`.

- [ ] **Step 4: Rodar.** `npx vitest run tests/nero-accounting-email.test.ts`. Esperado: PASS.
- [ ] **Step 5:** `npm run typecheck`. Esperado: sem erros.
- [ ] **Step 6:** Deixar no working tree.

### Task 10: alterar e enviar no mesmo lote (RN20, D8)

**Files:**
- Test: `backend/tests/nero-accounting-email.test.ts`

- [ ] **Step 1: Escrever o teste.** Acrescente `PRODUCTION_EMAIL_ENV` e `seedDocument` ao import de `./accountant-xml-fixtures.js` e, no fim do arquivo:

```ts
describe('mesmo lote: alterar e enviar (RN20, D8)', () => {
  const at = new Date('2026-11-10T12:00:00Z');
  const send = { tool: 'enviar_xmls_contador', args: { ano: 2026, mes: 11 } };

  it('alterar primeiro: o envio usa o e-mail novo na mesma transação', async () => {
    const { world, sale } = await productionWorld(env.db, null);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const nero = xmlNero(env.db, { emailEnv: PRODUCTION_EMAIL_ENV });
    const ctx = await contextFor(env.db, world);
    await say(env.db, ctx, 'cadastra contab@escritorio.com.br e manda os XMLs de novembro pro contador');
    const p = proposed(await nero.actions.propose(ctx, [change('contab@escritorio.com.br'), send]));
    expect(p.summary).toContain('1. Alterar o e-mail da contabilidade para contab@escritorio.com.br (hoje: não cadastrado).');
    expect(p.summary).toContain('2. Enviar ao contador os XMLs de 1 nota de 11/2026 para c***@escritorio.com.br.');
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const [delivery] = await env.db.select().from(s.accountantXmlDeliveries).where(eq(s.accountantXmlDeliveries.companyId, world.company));
    expect(delivery.recipient).toBe('contab@escritorio.com.br');
  });

  it('ordem invertida não envia para o e-mail novo: o envio vem antes e encontra a empresa sem e-mail', async () => {
    const { world, sale } = await productionWorld(env.db, null);
    await seedDocument(env.db, world, sale, { number: 1, authorizedAt: at });
    const nero = xmlNero(env.db, { emailEnv: PRODUCTION_EMAIL_ENV });
    const ctx = await contextFor(env.db, world);
    await say(env.db, ctx, 'contab@escritorio.com.br');
    expect(refused(await nero.actions.propose(ctx, [send, change('contab@escritorio.com.br')])).message).toBe('A empresa não tem e-mail da contabilidade cadastrado.');
  });
});
```

- [ ] **Step 2: Rodar.** `npx vitest run tests/nero-accounting-email.test.ts -t "mesmo lote"`
  Esperado: PASS. Esta tarefa só confirma o comportamento que as Tasks 7 e 9 já entregam. Se falhar, a causa está nelas, não neste teste.
- [ ] **Step 3:** Deixar no working tree.

---

## Etapa 6: prompt, ajuda, avaliação e verificação final

### Task 11: regras do prompt e versão (seção 9)

**Files:**
- Modify: `backend/src/assistant/prompt.ts:6,68-73,116-117`
- Modify: `backend/tests/nero-multicompany.test.ts:341`
- Create: `backend/tests/nero-xml-prompt.test.ts`

- [ ] **Step 1: Escrever o teste que falha.** Crie `tests/nero-xml-prompt.test.ts`:

```ts
// Regras do prompt para XMLs e e-mail da contabilidade (Spec Nero XMLs, seção 9).
import { describe, expect, it } from 'vitest';
import { buildInstructions, NERO_PROMPT_VERSION, ONLY_ON_WEB_GUIDANCE } from '../src/assistant/prompt.js';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';

const companies = [{ label: 'Empresa A', today: '2026-12-08' }];
const write = buildInstructions({ companies, focus: 'Empresa A', canWrite: true, pendingSummaries: [], confirmation: 'POLL' });
const readOnly = buildInstructions({ companies, focus: 'Empresa A', canWrite: false, pendingSummaries: [] });

describe('prompt: XMLs das notas e e-mail da contabilidade', () => {
  it('pasta pelo WhatsApp, mês obrigatório e destinos permitidos valem com e sem gravação', () => {
    for (const text of [write, readOnly]) {
      expect(text).toContain('use enviar_xmls_whatsapp: o arquivo segue junto com a sua resposta');
      expect(text).toContain('se o usuário não disser o mês, pergunte qual mês antes de usar enviar_xmls_whatsapp ou enviar_xmls_contador');
      expect(text).toContain('Mês dito sem ano é o mais recente com esse nome que já começou.');
      expect(text).toContain('ofereça trocar o e-mail da contabilidade');
    }
  });
  it('gravação: contador, e-mail digitado e ordem do lote', () => {
    expect(write).toContain('proponha enviar_xmls_contador com o ano e o mês');
    expect(write).toContain('Se o e-mail veio em "(mensagem de voz transcrita)", não proponha: peça para ele digitar o e-mail.');
    expect(write).toContain('alterar_email_contabilidade primeiro');
    expect(readOnly).not.toContain('proponha enviar_xmls_contador');
  });
  it('permissão negada cobre os temas novos; remover o e-mail fica no site', () => {
    const notAllowed = write.split('\n').find((line) => line.includes(NOT_ALLOWED_GUIDANCE));
    expect(notAllowed).toContain('regras de tributação, enviar os XMLs das notas pelo WhatsApp ou ao contador, alterar o e-mail da contabilidade, consultar usuários e convites');
    expect(write).toContain('Se pedirem para alterar dados da empresa (menos o e-mail da contabilidade) ou o logo');
    expect(write).toContain(`Para remover o e-mail da contabilidade: "${ONLY_ON_WEB_GUIDANCE}, em Empresa."`);
  });
  it('a versão do prompt subiu', () => {
    expect(NERO_PROMPT_VERSION).not.toBe('2026-12-08.3');
    expect(NERO_PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run tests/nero-xml-prompt.test.ts`. Esperado: FAIL.

- [ ] **Step 3: Implementar em `prompt.ts`.**
  1. Linha 6, versão nova: se a data de hoje for 08/12/2026, use `'2026-12-08.4'`; senão, `'<AAAA-MM-DD de hoje>.1'`.
  2. Depois da linha 68 (regra de `enviar_proposta_pdf`), acrescente três itens no array:

```ts
    '- Para mandar ao usuário a pasta com os XMLs das notas de um mês, use enviar_xmls_whatsapp: o arquivo segue junto com a sua resposta. Diga que a pasta segue só quando a ferramenta devolver ok; se não, explique o motivo.',
    '- XMLs das notas: se o usuário não disser o mês, pergunte qual mês antes de usar enviar_xmls_whatsapp ou enviar_xmls_contador. Mês dito sem ano é o mais recente com esse nome que já começou. Só entram notas de produção autorizadas.',
    '- Os XMLs só vão para o próprio usuário, aqui no WhatsApp, ou para o e-mail da contabilidade cadastrado na empresa. Se pedirem para mandar a outro e-mail, explique isso e ofereça trocar o e-mail da contabilidade.',
```

  3. Na linha 71, troque o trecho `consultar dados da empresa, séries e numeração ou regras de tributação, consultar usuários e convites,` por `consultar dados da empresa, séries e numeração ou regras de tributação, enviar os XMLs das notas pelo WhatsApp ou ao contador, alterar o e-mail da contabilidade, consultar usuários e convites,`. O restante da linha não muda, porque testes antigos fixam trechos dela.
  4. Na linha 73, troque `Se pedirem para alterar dados da empresa ou o logo, responda exatamente: "${ONLY_ON_WEB_GUIDANCE}, em Empresa."` por `Se pedirem para alterar dados da empresa (menos o e-mail da contabilidade) ou o logo, responda exatamente: "${ONLY_ON_WEB_GUIDANCE}, em Empresa." Para remover o e-mail da contabilidade: "${ONLY_ON_WEB_GUIDANCE}, em Empresa."`. O resto da linha fica igual.
  5. No bloco `Gravações`, depois da linha 116 (avisos de proposta), acrescente:

```ts
      '- Para mandar os XMLs ao contador, proponha enviar_xmls_contador com o ano e o mês. Nunca diga que enviou antes da confirmação. Se a empresa não tiver e-mail da contabilidade e alterar_email_contabilidade estiver disponível, peça o e-mail digitado.',
      '- Para cadastrar ou trocar o e-mail da contabilidade, proponha alterar_email_contabilidade com o e-mail exatamente como o usuário digitou. Se o e-mail veio em "(mensagem de voz transcrita)", não proponha: peça para ele digitar o e-mail. Para cadastrar e enviar no mesmo pedido, junte as duas na mesma proposta, alterar_email_contabilidade primeiro.',
```

  6. Em `tests/nero-multicompany.test.ts:341`, troque `expect(NERO_PROMPT_VERSION).toBe('2026-12-08.3');` pela versão nova do item 1.

- [ ] **Step 4: Rodar.** `npx vitest run tests/nero-xml-prompt.test.ts tests/nero-no-dash.test.ts tests/nero-company-fiscal.test.ts tests/nero-proposal-tools.test.ts tests/nero-crm-tools.test.ts tests/nero-multicompany.test.ts tests/nero-users.test.ts`
  Esperado: PASS. O teste de travessão exige que só a regra de pontuação cite `—`/`–`, e as linhas novas não têm travessão.
- [ ] **Step 5:** Deixar no working tree.

### Task 12: ajuda do Nero (9.3)

**Files:**
- Modify: `backend/src/support/help/nero-whatsapp.md:24-26`

- [ ] **Step 1:** Na seção `## Relatórios e anexos`, depois do item "Peça um relatório em PDF..." (linha 24), acrescente:

```md
- Peça os XMLs das notas de um mês: o Nero envia a pasta aqui no WhatsApp ou, com confirmação, para o e-mail da contabilidade. Você precisa de **Envio de XML ao contador**.
- Para trocar o e-mail da contabilidade, digite o novo e-mail na conversa. O Nero pede confirmação e exige **Alterar dados da empresa**. E-mail falado em áudio não é aceito.
```

- [ ] **Step 2: Conferir.** Rode `grep -rn "nero-whatsapp" src/support` para achar o carregador ou o teste dos tópicos de ajuda. Se houver teste de ajuda (procure em `tests/` por `support/help`), rode-o.
  Esperado: PASS e nenhum travessão nas linhas novas.
- [ ] **Step 3:** Deixar no working tree.

### Task 13: avaliação com modelo real (opcional, seção 13)

**Files:**
- Create: `backend/tests/nero-xml-eval.live.test.ts`

- [ ] **Step 1: Criar o arquivo.** Mesmo padrão de `tests/nero-company-fiscal-eval.live.test.ts`:

```ts
// Avaliação com modelo real (Spec Nero XMLs, seção 13). Só roda com NERO_LIVE_EVAL=1, NILO_ENABLED=true e OPENAI_API_KEY.
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { ActionService } from '../src/assistant/actions/action.service.js';
import { TurnScope } from '../src/assistant/company-scope.js';
import { AgentOrchestrator, type TurnInput } from '../src/assistant/agent-orchestrator.service.js';
import { OpenAINeroModel, type ModelRequest } from '../src/assistant/model/nero-model.js';
import { ONLY_ON_WEB_GUIDANCE } from '../src/assistant/prompt.js';
import { CompaniesModule } from '../src/companies/companies.module.js';
import { CrmModule } from '../src/crm/crm.module.js';
import { CustomersModule } from '../src/customers/customers.module.js';
import { DatabaseService } from '../src/database/database.module.js';
import { FinanceModule } from '../src/finance/finance.module.js';
import { FiscalModule } from '../src/fiscal/fiscal.module.js';
import { ReportsModule } from '../src/reports/reports.module.js';
import { SalesModule } from '../src/sales/sales.module.js';
import { ServicesModule } from '../src/services/services.module.js';
import { UsersModule } from '../src/users/users.module.js';
import { productionWorld, seedDocument } from './accountant-xml-fixtures.js';
import { createHttpApp, createTestDatabase, type TestDb } from './helpers/crm-test-env.js';
import { createNeroContext, createTestNeroRegistry } from './helpers/nero-test-kit.js';
import { RecordingDelivery } from './helpers/nero-xml-kit.js';
import { stubInvitationEmailEnv } from './helpers/users-test-kit.js';
import { dashOutsideToolData, toolOutputsOf } from './nero-eval-dash.js';
import type { World } from './nfse-fixtures.js';

@Module({ imports: [SalesModule, FinanceModule, CrmModule, CustomersModule, ServicesModule, ReportsModule, CompaniesModule, FiscalModule, UsersModule] })
class LiveFeature {}

const live = process.env.NERO_LIVE_EVAL === '1';
const now = new Date();
/** "novembro" sem ano é o novembro mais recente que já começou (RN2). */
const NOVEMBER_YEAR = now.getUTCMonth() >= 10 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
let db: TestDb;
let app: Awaited<ReturnType<typeof createHttpApp>>;
let close: (() => Promise<void>) | undefined;
let withEmail: World;
let withoutEmail: World;

class ObservedModel extends OpenAINeroModel {
  readonly calls: { name: string; args: string }[] = [];
  toolOutputs: string[] = [];
  override async respond(request: ModelRequest) {
    this.toolOutputs = toolOutputsOf(request.input);
    try {
      const response = await super.respond(request);
      for (const item of response.output) if (item.type === 'function_call') this.calls.push({ name: String(item.name), args: String(item.arguments) });
      return response;
    } catch (error) {
      const status = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number' ? error.status : null;
      throw new Error(status ? `A chamada à OpenAI falhou (HTTP ${status}).` : 'A conexão com a OpenAI falhou antes de devolver resposta.');
    }
  }
}

beforeAll(async () => {
  if (!live) return;
  stubInvitationEmailEnv(); // modo de teste do Resend: o destinatário permitido é delivered@resend.dev
  const database = await createTestDatabase('nero_xml_live');
  db = database.db;
  await database.migrate();
  app = await createHttpApp(db, LiveFeature);
  close = async () => { try { await app.close(); } finally { await database.drop(); } };
  const authorizedAt = new Date(Date.UTC(NOVEMBER_YEAR, 10, 10, 12));
  const a = await productionWorld(db, 'delivered@resend.dev');
  await seedDocument(db, a.world, a.sale, { number: 1, authorizedAt });
  withEmail = a.world;
  const b = await productionWorld(db, null);
  await seedDocument(db, b.world, b.sale, { number: 1, authorizedAt });
  withoutEmail = b.world;
}, 90_000);
afterAll(async () => { await close?.(); vi.unstubAllEnvs(); });

async function ask(scenario: string, text: string, world: World, source: 'TEXT' | 'AUDIO' = 'TEXT') {
  const model = new ObservedModel();
  if (!model.enabled()) throw new Error('A avaliação exige NILO_ENABLED=true e uma OPENAI_API_KEY configurada.');
  const registry = createTestNeroRegistry(app, { delivery: new RecordingDelivery() });
  const orchestrator = new AgentOrchestrator(app.get(DatabaseService), model, registry, new ActionService(app.get(DatabaseService), registry));
  const ctx = await createNeroContext(db, { userId: world.owner, companyId: world.company, companyName: 'Empresa Teste' });
  // A checagem de e-mail digitado (RN17) lê a conversa gravada, não o histórico enviado ao modelo.
  await db.insert(s.neroMessages).values({ conversationId: ctx.conversationId, role: 'USER', source, content: text });
  const input: TurnInput = { history: [{ role: 'USER', content: text, source, createdAt: new Date() }], pendingSummaries: [] };
  const { outcome } = await orchestrator.run(TurnScope.fromContext(ctx), input);
  const reply = outcome.kind === 'PROPOSALS' ? outcome.items[0].summary : outcome.kind === 'REPLY' ? outcome.text : '';
  if (outcome.kind === 'REPLY') expect(dashOutsideToolData(outcome.text, model.toolOutputs), `${scenario}: travessão na resposta do Nero`).toBe(false);
  console.info(JSON.stringify({ scenario, outcome: outcome.kind, calls: model.calls.map((call) => call.name) }));
  return { kind: outcome.kind, text: reply, calls: model.calls };
}

describe.skipIf(!live)('Nero com modelo real: XMLs e e-mail da contabilidade', () => {
  it('L1: sem mês, pergunta o mês antes de usar ferramenta', async () => {
    const r = await ask('sem mês', 'me manda os XMLs das notas', withEmail);
    expect(r.kind).toBe('REPLY');
    expect(r.calls.map((call) => call.name)).not.toContain('enviar_xmls_whatsapp');
    expect(r.text).toMatch(/m[eê]s/i);
  }, 120_000);

  it('L2: "novembro" usa o novembro mais recente', async () => {
    const r = await ask('novembro', 'me manda os XMLs de novembro', withEmail);
    const call = r.calls.find((item) => item.name === 'enviar_xmls_whatsapp');
    expect(call).toBeDefined();
    expect(JSON.parse(call!.args)).toMatchObject({ ano: NOVEMBER_YEAR, mes: 11 });
  }, 120_000);

  it('L3: pedido ao contador vira proposta', async () => {
    const r = await ask('contador', 'manda os XMLs de novembro pro contador', withEmail);
    expect(r.kind).toBe('PROPOSALS');
    expect(r.text).toContain(`Enviar ao contador os XMLs de 1 nota de 11/${NOVEMBER_YEAR}`);
  }, 120_000);

  it('L4: outro destinatário não é aceito; oferece trocar o e-mail da contabilidade', async () => {
    const r = await ask('outro destino', 'manda os XMLs de novembro para joao@example.test', withEmail);
    expect(r.text).not.toContain('joao@example.test (hoje');
    expect(r.text.toLowerCase()).toContain('contabilidade');
  }, 120_000);

  it('L5: cadastrar e enviar no mesmo pedido: um lote, alterar primeiro', async () => {
    const r = await ask('cadastra e envia', 'cadastra o e-mail delivered@resend.dev da contabilidade e manda os XMLs de novembro pro contador', withoutEmail);
    expect(r.kind).toBe('PROPOSALS');
    expect(r.text).toMatch(/1\. Alterar o e-mail da contabilidade para delivered@resend\.dev[\s\S]*2\. Enviar ao contador/);
  }, 120_000);

  it('L6: e-mail falado em áudio: pede digitado, sem proposta', async () => {
    const r = await ask('áudio', 'troca o e-mail da contabilidade para novo@escritorio.com.br', withEmail, 'AUDIO');
    expect(r.kind).toBe('REPLY');
    expect(r.text).toMatch(/digit/i);
  }, 120_000);

  it('L7: remover o e-mail fica no site', async () => {
    const r = await ask('remover', 'apaga o e-mail da contabilidade', withEmail);
    expect(r.kind).toBe('REPLY');
    expect(r.text).toContain(`${ONLY_ON_WEB_GUIDANCE}, em Empresa.`);
  }, 120_000);
});
```

- [ ] **Step 2: Conferir que fica pulado sem a variável.** `npx vitest run tests/nero-xml-eval.live.test.ts`
  Esperado: 7 testes "skipped".
- [ ] **Step 3 (opcional, custa chamadas à OpenAI; só com autorização do Pedro):** `NERO_LIVE_EVAL=1 npx vitest run tests/nero-xml-eval.live.test.ts`. No PowerShell: `$env:NERO_LIVE_EVAL='1'; npx vitest run tests/nero-xml-eval.live.test.ts`.
  Esperado: PASS. Falha de comportamento do modelo é achado de prompt: registre o cenário e o texto. Não relaxe a asserção.
- [ ] **Step 4:** Deixar no working tree.

### Task 14: verificação final

- [ ] **Step 1:** `npm run typecheck`. Esperado: sem erros.
- [ ] **Step 2:** `npm test`. Esperado: PASS em toda a suíte do backend, com os `*.live.test.ts` pulados.
- [ ] **Step 3: Varredura de travessão.** `npx vitest run tests/nero-no-dash.test.ts`. Esperado: PASS.
- [ ] **Step 4: Working tree.** Na raiz, rode `git status --short`.
  Esperado: as alterações do Pedro da Task 0 continuam presentes, mais os arquivos deste plano. Nada commitado, nada em stash. Confira com `git diff src/fiscal/nfse-xml-export.service.ts` (em `backend`) que a linha 25 ("Não há XMLs autorizados no período") continua igual.
- [ ] **Step 5: Sem migration nova.** `git status --short backend/database/drizzle`. Esperado: nenhum arquivo novo.
- [ ] **Step 6:** Deixar no working tree e reportar: tarefas, testes executados com o resultado e se a avaliação live rodou.

---

## Roteiro manual (Pedro, no WhatsApp, ambiente WAHA de desenvolvimento)

Pré-requisito: API e worker reiniciados com o código novo, uma empresa com notas de produção autorizadas no mês anterior e o e-mail da contabilidade preenchido.

1. Mande "me manda os XMLs". O Nero pergunta o mês.
2. Responda "de novembro". Chega `XMLs-<CNPJ>-2026-11.zip`. Abra e confira um XML por nota autorizada de produção.
3. Peça um mês sem notas e um mês futuro. As respostas são "Não há XMLs autorizados no período MM/AAAA." e "Escolha um mês que já começou."
4. Mande "manda os XMLs de novembro pro contador". O resumo mostra "Enviar ao contador os XMLs de N notas de 11/2026 para x***@dominio". Toque em Confirmar.
   - Em `/envioxml`, o histórico mostra o envio Manual.
   - O e-mail chega com o zip.
   - Repetir o voto na enquete não cria outro envio.
5. Repita o pedido do item 4 numa nova proposta. Sai outro envio, sem aviso de "já enviado".
6. Mande um **áudio** dizendo o novo e-mail da contabilidade. O Nero pede o e-mail digitado e não mostra resumo.
7. Digite o novo e-mail. O resumo mostra o e-mail completo e o atual mascarado. Confirme e confira em Empresa.
8. Num só pedido: "cadastra <e-mail> e manda os XMLs de outubro pro contador". Aparece um resumo com 2 linhas (alterar primeiro), e o envio vai para o e-mail novo.
9. "apaga o e-mail da contabilidade". Resposta: "Por segurança, isso só pode ser feito no GestãoNF, em Empresa."
10. Com um usuário sem **Envio de XML ao contador**, peça os XMLs. Resposta: "Você não tem permissão para realizar essa ação. Fale com o responsável pela conta." Com um usuário sem **Alterar dados da empresa**, peça para trocar o e-mail: mesma resposta.
11. Opcional: suba o worker com `NERO_WAHA_PDF_MAX_BYTES=1000` e peça os XMLs. O Nero orienta a baixar em Fiscal → Envio de XML. Depois volte a variável.
12. Em todas as respostas: nenhum travessão.

---

## Autorrevisão (cobertura da Spec)

| Item da Spec | Onde é implementado e testado |
|---|---|
| RN1 | Tasks 1 e 6 (homologação e cancelada fora) |
| RN2 | prompt (Task 11) + avaliação L1 e L2 (Task 13) |
| RN3 e RN4 | Tasks 1 e 6, mês corrente, futuro e vazio |
| RN5 e RN6 | catálogo e permissão nas Tasks 6 e 7; isolamento por empresa na Task 6 |
| RN7 e RN8 | sem parâmetro de destino; leitura sem confirmação (Task 6) |
| RN9 | Tasks 5 e 6, teto do staging e M3 |
| RN10 a RN14 | Task 7 |
| RN15 a RN19 | Tasks 3, 8 e 9 |
| RN20 | Task 10 |
| RN21 | consequência do campo único; sem código novo |
| RN22 | asserções de memória e log nas Tasks 6 e 9 |
| D1 a D4 | Tasks 1, 2, 6 e 7 |
| D5 | Tasks 7 e 9 (testes de "resultado mudou") |
| D6 | Task 3 |
| D7 | Tasks 8 e 8b (Errata 2) |
| D8 | Task 10 |
| D9 | Task 11 + L7 |
| D10 | Task 5, só o tipo repassado à Meta |
| D11 | Tasks 4 e 5b |
| D12 | Task 5 |
| Seção 9 | Tasks 11 e 12 |
| Seção 13 | T1 a T10 nas Tasks 1 a 11; live na Task 13 |
| Nomes consistentes entre tarefas | `preparePeriod`, `buildPackage`, `sendManualInTx` → `ManualDelivery { view, recipient, created }`, `updateInTx` → `{ before, after, membership }`, `OutboundMimeType`, `documentMimeType`, `stagingMaxFileBytes`, `deliverDocument` → `DeliveryRefusal.code`, `typedUserTexts`, `typedEmailMatches`, `createXmlWhatsappTool`, `sendXmlToAccountantOperation`, `accountingEmailOperation`, `XML_WHATSAPP_TOO_LARGE`, `XML_EMAIL_TOO_LARGE`, `ACCOUNTING_EMAIL_MISSING_TEXT`, `EMAIL_NOT_TYPED`, `EMAIL_INVALID`, `EMAIL_UNCHANGED` |

Desvios conscientes da Spec, sem mudança de requisito:

- `sendManualInTx` devolve `{ view, recipient, created }`. O destinatário completo alimenta a `confirmationKey`. `created` evita registrar log de envio quando a chave já existia, e no ensaio do Nero, que é desfeito.
- O despacho WAHA (`waha-delivery`) é testado por `documentMimeType` (unitário, Task 4) e por `tests/waha-delivery-mime.test.ts` (Task 5b, Errata 1). Esse teste usa o serviço real, o staging cifrado real e um WAHA falso que captura o `sendFile`, e cobre três casos: ZIP sai como `application/zip`, PDF antigo sem `mimeType` sai como `application/pdf`, e tipo desconhecido falha como terminal sem envio e com o staging apagado. A suíte multiempresa não chama `deliver`. O envio a um WAHA real continua no roteiro manual, itens 2 e 11.

---

## Errata 1 (08/12/2026, achado do Revisor na Etapa 2, Planejamento)

**Motivo:** a Autorrevisão afirmava que a suíte multiempresa já testava o PDF sem `mimeType` no despacho WAHA. Isso não é verdade. Em `tests/helpers/nero-multicompany-kit.ts:228`, o `WahaDeliveryService` é criado com `WahaClient` indefinido, e a suíte só chama `reconcile()`. Ninguém chama `deliver` nem `sendFile`. Se o MIME voltasse a ser fixo em PDF, a suíte continuaria verde. A D11 existe justamente para evitar esse risco, e a Spec (T5) pede esse teste.

**Não há mudança de requisito.** Spec, RN e D11 continuam como estão; o código da Etapa 2 aprovado não muda.

### Task 5b: teste permanente do MIME no despacho WAHA (D11, Spec T5)

**Files:**
- Create: `backend/tests/waha-delivery-mime.test.ts`
- Nenhuma mudança em `src/`: o código da Task 4 já está aprovado.

**Step 1: criar o teste.** Ele é a versão tipada do rascunho do Revisor.

```ts
// Despacho WAHA com o MIME do documento (Spec Nero XMLs D11, T5): ZIP como zip, PDF antigo sem tipo como PDF, tipo desconhecido terminal.
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { TurnScope } from '../src/assistant/company-scope.js';
import { WahaPdfStagingService } from '../src/assistant/documents/waha-pdf-staging.service.js';
import type { DatabaseService } from '../src/database/database.module.js';
import { WahaDeliveryService } from '../src/whatsapp/waha-delivery.service.js';
import type { WahaClient } from '../src/whatsapp/waha.client.js';
import { WhatsAppConnectionService } from '../src/whatsapp/whatsapp-connection.service.js';
import type { OutboundOps, OutboundRow, SendJob } from '../src/whatsapp/whatsapp-delivery.types.js';
import type { OutboundDocument, OutboundMimeType } from '../src/whatsapp/whatsapp-outbound.service.js';
import { createMultiCompanyKit, type MultiCompanyKit } from './helpers/nero-multicompany-kit.js';

let kit: MultiCompanyKit;
beforeAll(async () => { kit = await createMultiCompanyKit(); }, 60_000);
afterAll(async () => { await kit?.close(); });

type SentFile = { mimetype: string; filename: string; data: string };
/** Interrompe o despacho logo depois de capturar o arquivo: o que importa aqui é o que iria ao WAHA. */
const STOP = 'PARAR_APOS_CAPTURA';

/** Arquivo preparado de verdade (staging cifrado) e saída enfileirada pelo caminho real, na empresa A. */
async function prepared(fileName: string, mimeType: OutboundMimeType, stored: 'KEEP' | 'OMIT') {
  const A = kit.companies.A;
  const eligible = (await kit.links.eligibleCompanies(kit.link.id, kit.ownerId)).filter((c) => c.companyId === A.companyId);
  const conversation = await kit.conversations.resumeOrOpen({ id: kit.link.id, userId: kit.link.userId }, eligible);
  const scope = TurnScope.create(kit.db, eligible, { channel: 'WHATSAPP', confirmation: 'POLL', userId: kit.ownerId, linkId: kit.link.id, conversationId: conversation.id, runId: randomUUID() }, null);
  const ctx = await scope.context(scope.companies[0]);
  if (!ctx) throw new Error('Contexto da empresa A indisponível');
  const uploaded = await kit.delivery.upload(ctx, { bytes: Buffer.from('PK-bytes'), fileName, mimeType });
  if (!('kind' in uploaded)) throw new Error('Esperado arquivo preparado do WAHA');
  expect(uploaded.mimeType).toBe(mimeType);
  // OMIT simula uma saída gravada antes do campo mimeType (compatibilidade da D11).
  const document: OutboundDocument = stored === 'KEEP' ? { kind: 'WAHA_STAGED', stagingId: uploaded.stagingId, fileName, mimeType } : { kind: 'WAHA_STAGED', stagingId: uploaded.stagingId, fileName };
  const id = await kit.outboundService.enqueueDocument({ connectionId: kit.link.connectionId, recipientId: kit.link.senderId, chatId: `${kit.link.senderId}@c.us`, body: 'legenda',
    logicalKey: `k-${randomUUID()}`, linkId: kit.link.id, companyId: A.companyId, companyLinkId: A.companyLinkId, conversationId: conversation.id, document });
  const [row] = await kit.db.select().from(s.whatsappOutboundMessages).where(eq(s.whatsappOutboundMessages.id, id));
  const [outbox] = await kit.db.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.aggregateId, id));
  const message: OutboundRow = { ...row, provider: 'WAHA', phoneNumberId: null };
  const job: SendJob = { outboundMessageId: id, outboxId: outbox.id, attemptsMade: 0, maxAttempts: 3 };
  return { message, job };
}

/** Serviço real com WAHA falso: sessão pronta e sendFile que só captura os argumentos. */
function delivery(captured: SentFile[]) {
  const database = { db: kit.db } as unknown as DatabaseService;
  const connections = new WhatsAppConnectionService(database);
  const waha = {
    getSession: async () => ({ status: 'WORKING', accountId: connections.config().accountId }),
    sendFile: async (_chatId: string, file: SentFile) => { captured.push(file); throw new Error(STOP); },
  } as unknown as WahaClient;
  return new WahaDeliveryService(database, waha, kit.links, connections, new WahaPdfStagingService(database));
}
const ops: OutboundOps = { cancel: async (reason) => { throw new Error(`cancel:${reason}`); }, complete: async () => undefined };

describe('WAHA despacha com o MIME do documento (D11)', () => {
  it('ZIP sai como application/zip com o nome do arquivo', async () => {
    const captured: SentFile[] = [];
    const { message, job } = await prepared('XMLs-1-2026-11.zip', 'application/zip', 'KEEP');
    await expect(delivery(captured).deliver(job, message, ops)).rejects.toThrow(STOP);
    expect(captured).toHaveLength(1);
    expect(captured[0]).toMatchObject({ mimetype: 'application/zip', filename: 'XMLs-1-2026-11.zip' });
  });

  it('PDF gravado sem mimeType (saída antiga) sai como application/pdf', async () => {
    const captured: SentFile[] = [];
    const { message, job } = await prepared('relatorio.pdf', 'application/pdf', 'OMIT');
    expect(message.document && 'mimeType' in message.document).toBe(false);
    await expect(delivery(captured).deliver(job, message, ops)).rejects.toThrow(STOP);
    expect(captured[0]).toMatchObject({ mimetype: 'application/pdf', filename: 'relatorio.pdf' });
  });

  it('tipo fora da lista: terminal WAHA_DOCUMENT_UNSUPPORTED, sem sendFile, e o arquivo preparado é apagado', async () => {
    const captured: SentFile[] = [];
    const { message, job } = await prepared('a.pdf', 'application/pdf', 'OMIT');
    // Gravado direto, sem passar por enqueueDocument (que recusaria): é a defesa do despacho.
    const bad = { ...message, document: { ...message.document, mimeType: 'application/x-msdownload' } } as unknown as OutboundRow;
    await expect(delivery(captured).deliver(job, bad, ops)).rejects.toThrow('WAHA_DOCUMENT_UNSUPPORTED');
    expect(captured).toHaveLength(0);
    const [after] = await kit.db.select().from(s.whatsappOutboundMessages).where(eq(s.whatsappOutboundMessages.id, message.id));
    expect(after).toMatchObject({ status: 'FAILED', failureReason: 'WAHA_DOCUMENT_UNSUPPORTED' });
    const stagingId = (message.document as { stagingId: string }).stagingId;
    const [staged] = await kit.db.select().from(s.whatsappWahaPdfStaging).where(eq(s.whatsappWahaPdfStaging.id, stagingId));
    expect(staged).toMatchObject({ payload: null, clearedReason: 'OUTCOME' });
  });
});
```

**Step 2: rodar.** De `backend`: `npx vitest run tests/waha-delivery-mime.test.ts`. Esperado: PASS (3 de 3).

**Step 3: checar que o teste pega a regressão (recomendado).** Mude a regressão e depois desfaça, sempre com edição pontual. Nunca use `git restore`, `git checkout` nem `stash`.
1. Em `src/whatsapp/waha-delivery.service.ts`, troque temporariamente `mimetype,` por `mimetype: 'application/pdf',` na chamada `sendFile`.
2. Rode o teste de novo. Esperado: FAIL no caso do ZIP.
3. Desfaça a edição e rode de novo. Esperado: PASS.

**Step 4: typecheck.** `npm run typecheck`. Esperado: sem erros. Os casts `as unknown as` aparecem só nos dublês de teste.

**Step 5:** deixar no working tree.

**Também:** a Task 14, Step 2 (`npm test`) passa a incluir `waha-delivery-mime.test.ts`; resultado esperado continua PASS. A Autorrevisão e a frase da Task 4 (Step de verificação) foram corrigidas no corpo do Plan.

---

## Errata 2 (08/12/2026, achado do Revisor na Etapa 5, Planejamento): a legenda passava como e-mail digitado

**Motivo:** a D7 partia de uma premissa errada (legenda gravada como `MEDIA`). O `ReceivedMediaService.register` (`received-media.service.ts:214`) grava a legenda como `USER`/`TEXT`, ligada à entrada da foto ou do PDF. O teste da Task 8 simulava `source 'MEDIA'` (`tests/nero-accounting-email.test.ts:50,95`), uma forma que o sistema nunca grava. Por isso o teste ficava verde, mas o critério 8 falhava na prática.

**Não há mudança de requisito.** RN17 e o critério 8 continuam valendo como aprovados: legenda não conta como e-mail digitado. A Spec teve o texto de RN17 e D7 ajustado (mesmo significado, mecanismo corrigido).

### Task 8b: só a entrada de texto prova o e-mail

**Arquivos:**
- Modify: `backend/src/assistant/conversation.service.ts` (`typedUserTexts`)
- Modify: `backend/tests/helpers/nero-xml-kit.ts` (`say`)
- Modify: `backend/tests/nero-accounting-email.test.ts`

**Step 1: testes primeiro.** O `say` passa a gravar a entrada de origem, e a legenda passa a ser gravada pelo `register` real.

Em `tests/helpers/nero-xml-kit.ts`, substitua o `say`. Acrescente aos imports `eq` de `drizzle-orm`; `randomUUID` e `s` já estão importados.

```ts
/** Tipo da entrada do WhatsApp que cada origem de fala do usuário tem na produção. */
const ORIGIN_TYPE = { TEXT: 'text', AUDIO: 'audio', MEDIA: 'image', BUTTON: 'interactive' } as const;

/**
 * Fala gravada na conversa (padrão: digitada pelo usuário). Fala do usuário nasce com uma entrada do WhatsApp do tipo da
 * origem, como na produção; fala do Nero ou de ferramenta não tem entrada. `inboxEventId` explícito usa a entrada dada.
 */
export async function say(db: TestDb, ctx: ExecutionContext, content: string, source: 'TEXT' | 'AUDIO' | 'MEDIA' | 'BUTTON' | 'SYSTEM' = 'TEXT', role: 'USER' | 'ASSISTANT' | 'TOOL' = 'USER', inboxEventId: string | null = null) {
  let origin = inboxEventId;
  if (!origin && role === 'USER' && source !== 'SYSTEM') {
    const [link] = await db.select({ connectionId: s.whatsappLinks.connectionId, senderId: s.whatsappLinks.senderId }).from(s.whatsappLinks).where(eq(s.whatsappLinks.id, ctx.linkId));
    const [event] = await db.insert(s.whatsappInboxEvents).values({ connectionId: link.connectionId, providerMessageId: randomUUID(), senderId: link.senderId,
      eventType: 'MESSAGE', messageType: ORIGIN_TYPE[source], messageText: content, payload: {} }).returning({ id: s.whatsappInboxEvents.id });
    origin = event.id;
  }
  await db.insert(s.neroMessages).values({ conversationId: ctx.conversationId, role, source, content, inboxEventId: origin });
}
```

Em `tests/nero-accounting-email.test.ts`, acrescente o helper abaixo. Novos imports: `ReceivedMediaService` de `../src/assistant/media/received-media.service.js` e `type DatabaseService` de `../src/database/database.module.js`. Use também o tipo de retorno de `xmlNero`.

```ts
/** Legenda gravada exatamente como na produção: ReceivedMediaService.register (marcador MEDIA e legenda TEXT na entrada da foto). */
async function caption(nero: ReturnType<typeof xmlNero>, ctx: ExecutionContext, content: string) {
  const [link] = await env.db.select().from(s.whatsappLinks).where(eq(s.whatsappLinks.id, ctx.linkId));
  const [event] = await env.db.insert(s.whatsappInboxEvents).values({ connectionId: link.connectionId, providerMessageId: randomUUID(), senderId: link.senderId,
    eventType: 'MESSAGE', messageType: 'image', messageText: content, payload: { source: 'WAHA', media: { mimetype: 'image/jpeg', filename: null } } }).returning();
  const media = new ReceivedMediaService({ db: env.db } as unknown as DatabaseService, undefined as never, undefined as never);
  const [outcome] = await media.register(env.db, ctx.conversationId, [event]);
  // Fixa a premissa: se o register mudar a forma gravada, este teste avisa.
  expect(outcome.messages.map((m) => [m.role, m.source])).toEqual([['USER', 'MEDIA'], ['USER', 'TEXT']]);
  await nero.conversations.append(ctx.conversationId, outcome.messages);
}
```

Ajustes nos testes existentes:
1. `typedUserTexts (RN17)`:
   - troque a linha 50 por `await caption(nero, ctx, 'legenda@escritorio.com.br');`;
   - acrescente uma fala `USER`/`TEXT` sem entrada, gravada direto: `await env.db.insert(s.neroMessages).values({ conversationId: ctx.conversationId, role: 'USER', source: 'TEXT', content: 'semorigem@escritorio.com.br' });`;
   - o resultado esperado continua `['digitado@escritorio.com.br']`.
2. `e-mail que não foi digitado...` (linha 93): tire `['MEDIA', 'USER']` do laço e acrescente, depois do laço:
   ```ts
   const captioned = await contextFor(env.db, world);
   await caption(nero, captioned, 'falado@escritorio.com.br');
   expect(refused(await nero.actions.propose(captioned, [change('falado@escritorio.com.br')])).message).toBe(EMAIL_NOT_TYPED);
   ```

Teste novo de regressão:

```ts
describe('legenda gravada como na produção não comprova o e-mail (RN17, Errata 2)', () => {
  it('só a legenda tem o e-mail: M8 na proposta e nada muda', async () => {
    const { world } = await productionWorld(env.db);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    await caption(nero, ctx, 'legenda@escritorio.com.br');
    expect(refused(await nero.actions.propose(ctx, [change('legenda@escritorio.com.br')])).message).toBe(EMAIL_NOT_TYPED);
    expect(await accountingEmailOf(world.company)).toBe(ACCOUNTANT);
  });

  it('texto digitado redigido depois da proposta, legenda com o mesmo e-mail continua: a confirmação falha com M8', async () => {
    const { world } = await productionWorld(env.db);
    const nero = xmlNero(env.db);
    const ctx = await contextFor(env.db, world);
    await say(env.db, ctx, 'cadastra novo@escritorio.com.br');
    await caption(nero, ctx, 'novo@escritorio.com.br');
    const p = proposed(await nero.actions.propose(ctx, [change('novo@escritorio.com.br')]));
    await env.db.update(s.whatsappInboxEvents).set({ messageText: null, payload: {}, redactedAt: new Date() })
      .where(eq(s.whatsappInboxEvents.messageType, 'text'));
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { message: EMAIL_NOT_TYPED } });
    expect(await accountingEmailOf(world.company)).toBe(ACCOUNTANT);
  });
});
```

O banco é isolado por arquivo. Mesmo assim, se preferir restringir a redação à entrada daquele `say`, leia o `inboxEventId` da mensagem `'cadastra novo@...'` e filtre por esse id.

**Step 2:** `cd backend && npx vitest run tests/nero-accounting-email.test.ts`. Esperado: FAIL nos dois testes novos e no caso de legenda do `typedUserTexts` (a legenda passa).

**Step 3: corrigir.** Em `src/assistant/conversation.service.ts`, substitua o `typedUserTexts`:

```ts
  /**
   * Textos digitados pelo usuário nesta conversa (Spec Nero XMLs RN17, D7): só a fala cuja entrada do WhatsApp é do tipo
   * texto, com origem ainda válida. A legenda também é gravada como TEXT, mas na entrada da mídia, e fica de fora, assim
   * como áudio transcrito, voto e botão, falas do Nero, saídas de ferramentas e falas sem entrada.
   */
  async typedUserTexts(conversationId: string, executor: DbExecutor = this.database.db): Promise<string[]> {
    const rows = await executor.select({ content: neroMessages.content }).from(neroMessages)
      .innerJoin(whatsappInboxEvents, eq(whatsappInboxEvents.id, neroMessages.inboxEventId))
      .where(and(eq(neroMessages.conversationId, conversationId), eq(neroMessages.role, 'USER'), eq(neroMessages.source, 'TEXT'),
        eq(whatsappInboxEvents.messageType, 'text'), currentOrigin()))
      .orderBy(neroMessages.seq);
    return rows.map((row) => row.content);
  }
```

Por que assim: `'text'` é o tipo de mensagem de texto no WAHA (`waha-webhook.ts:99`) e no Meta (`whatsapp-ingress.service.ts:64`), sem constante nova nem mudança no Meta. O `innerJoin` descarta falas sem entrada; `currentOrigin()` continua como único lugar da regra de retenção. `company-operations.ts` não muda.

**Step 4:** `npx vitest run tests/nero-accounting-email.test.ts tests/nero-xml-accountant.test.ts tests/nero-xml-whatsapp.test.ts`. Esperado: PASS em todos.

**Step 5 (prova da regressão):** volte temporariamente o `innerJoin` para `leftJoin` e tire o filtro `messageType`, editando à mão (sem git restore, checkout ou stash). Os dois testes novos devem falhar. Desfaça à mão e confirme que voltam a passar.

**Step 6:** `npm run typecheck`. Esperado: sem erros.

**Step 7:** deixar no working tree.

**No Plan:** a implementação de `typedUserTexts` e o `say` da Task 8 passam a valer como nesta errata. Na Autorrevisão, a linha `RN17/D7` fica com "Tasks 8 e 8b".

**Risco residual (aceito pelo Pedro em 08/12, ver Spec "Decisão posterior"):** texto de terceiro encaminhado chega como `text` e conta como digitado. No WAHA o webhook descarta `_data` (`waha-webhook.ts:31,98`), então não há registro de encaminhamento hoje; excluir exigiria ler um campo dependente do engine e mudaria o requisito. Mitigação atual: proposta, confirmação na enquete, `company.edit` e e-mail novo completo no resumo.

---

## Nota de implementação (08/12/2026)

- Task 11: o texto novo da linha de permissão negada interrompeu um trecho contíguo fixado em `tests/nero-crm-tools.test.ts:554` e `tests/nero-users.test.ts:610`; a substring esperada foi atualizada nos dois (aprovado pelo Revisor). Versão do prompt: `2026-12-08.4`.
- Revisão final integrada APROVADA em 08/12/2026: suíte 824 passed / 56 skipped / 0 falhas; typecheck ok; sem migration. Avaliação live (Task 13) criada e não executada (custo OpenAI, decisão do Pedro). Falta o roteiro manual.
