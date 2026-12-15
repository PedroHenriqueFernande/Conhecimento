# GestãoNF - NFS-e Produção - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** [[GestãoNF - NFS-e Produção - Spec]] (aprovada em 07/12/2026) · **Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF` (branch `main`, working tree atual)

**Goal:** habilitar a emissão de NFS-e real (`tpAmb` = 1) com competência até 12/2026. O ambiente vem do Tipo de emissão da empresa, e o que já está em andamento usa o ambiente gravado no registro. Entram também a trava por empresa, a titularidade no E0014, a classificação de transporte com descarte automático, o DANFSe da NT 008, o alerta em log e a tela simplificada (D12).

**Architecture:** um registro único de ambientes (`nfse-environments.ts`) concentra contrato, pasta do XSD, host permitido, variáveis e `tpAmb`. Prévia, emissão, worker, eventos e prontidão deixam de ter HOMOLOGATION fixo e passam a usar `environmentConfig(env)`. A invariante "uma emissão pendente por empresa" é garantida por `FOR NO KEY UPDATE` na linha da empresa somado à checagem na mesma transação. Nenhuma chamada HTTP acontece dentro de transação.

**Tech Stack:** NestJS e Fastify, Drizzle e PostgreSQL, Vitest (banco isolado por teste), `xmllint-wasm`, `xml-crypto`, `pdfkit`, `pdf-lib` e `qrcode` (novo no backend). Frontend em React e Vite.

**Regras de execução (valem para todas as tasks):**
- **Sem commit, stash, reset ou restore.** Cada task termina deixando tudo no working tree, sem commit.
- O diff não commitado atual faz parte da base do trabalho e não pode ser revertido: `companies.nfse_environment`, a migração 0068, `companies.schemas.ts`, a prévia e a prontidão.
- Pré-requisitos dos testes: Postgres rodando (`npm run infra:up`) e `DATABASE_URL` no `.env` da raiz. Não copiar valores do `.env`.
- Comandos, sempre a partir da raiz do repositório:
  - Suíte: `npm run test -w backend -- nfse-production`
  - Typecheck: `npm run typecheck -w backend` (e `npm run typecheck -w frontend` na E8)
  - **Não existe script de lint** no repositório (conferido no `package.json` da raiz, do backend e do frontend). A verificação estática é o typecheck.
- Testes permanentes: `backend/tests/nfse-production.test.ts` e o suporte `backend/tests/nfse-fixtures.ts`. Teste auxiliar criado fora deles é temporário e precisa ser removido na E9.

## Mapa de arquivos

**Criar**

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/fiscal/nfse-environments.ts` | Registro dos ambientes e `environmentConfig(env)` / `asNfseEnvironment` |
| `backend/src/fiscal/nfse-messages.ts` | Textos fixos da seção 7 da Spec (fonte única) |
| `backend/src/fiscal/company-fiscal-lock.ts` | Regra D8: pendência fiscal da empresa e erro "Nota travada, aguarde." (E3). **Desvio declarado da Spec §5:** a regra é usada por prévia, emissão, ações de documento e estado, e precisa de um único lugar de verdade |
| `backend/src/fiscal/danfse-layout.ts` | Tabela de coordenadas da NT 008, item 2.4.5 (E6) |
| `backend/src/fiscal/assets/fonts/LiberationSans-Regular.ttf`, `LiberationSans-Bold.ttf`, `LICENSE-OFL.txt` | Fonte do DANFSe (E6) |
| `backend/database/drizzle/0069_nfse_production.sql`, mais `meta/0069_snapshot.json` e a entrada no `_journal.json` | Migração 0069 (E5) |
| `backend/tests/nfse-fixtures.ts` | Fixtures recuperadas e adaptadas (permanente) |
| `backend/tests/nfse-production.test.ts` | Suíte permanente (Spec §11) |
| `docs/operations/nfse-producao.md` | Ativação e chave dos certificados (E7) |
| `frontend/src/features/fiscal/nfse-helpers.ts` | Auxiliares que saem de `NfseSaleActions.tsx` (E8) |

**Modificar**
- E1/E2: `nfse-contract.ts`, `nfse-event-contract.ts`, `nfse-national.client.ts`, `nfse-preview.service.ts`, `nfse-issuance.service.ts`, `nfse-processor.service.ts`, `nfse-event-processor.service.ts`, `nfse-document-actions.service.ts`, `nfse-readiness.service.ts` (todos em `backend/src/fiscal/`).
- E3: `nfse-issuance.service.ts` (trava e `companyLocked`), `nfse-document-actions.service.ts` (`lockDocument`), `nfse-preview.service.ts`.
- E4: `nfse-national.client.ts`, `nfse-processor.service.ts`, `nfse-event-processor.service.ts`, `nfse-readiness.service.ts`, `backend/src/jobs/nfse-worker.service.ts`.
- E5: `backend/src/sales/sales.service.ts`, `backend/src/fiscal/fiscal.service.ts`, `backend/database/src/schema.ts`.
- E6: `backend/src/fiscal/nfse-pdf.ts`, `backend/package.json` e `package-lock.json` (`qrcode` e `@types/qrcode`).
- E7: `backend/src/jobs/nfse-worker.service.ts`.
- E8:
  - `frontend/src/api/client.ts`
  - `frontend/src/features/fiscal/NfseRowAction.tsx`
  - `frontend/src/features/sales/SaleActionsMenu.tsx`, `SaleEditor.tsx`, `SaleDetailPanel.tsx` e `SalesPage.tsx` (imports)
  - `frontend/src/features/companies/CompanyPage.tsx`
  - qualquer ocorrência de "DANFSe v2.0" na prévia

**Remover (E8)**
- `frontend/src/features/fiscal/NfseSaleActions.tsx`
- `NfseEmissionHistory.tsx`
- `NfseDocumentActions.tsx`

Antes de remover, confirmar com `grep` que não resta nenhum uso.

---

## Etapa E1: registro de ambientes, mensagens, cliente e contrato por ambiente

**Critérios de aceite:**
- O registro e as mensagens existem.
- `NationalNfseClient.configuration(env)` / `call(env, …)` e `validateFiscalXml(xml, kind, env)` recebem o ambiente.
- O teste 7 (host) passa.
- O typecheck fica limpo.
- O fluxo de homologação não muda: as travas de produção só caem na E2.

**Risco:** a troca de assinaturas em 6 arquivos pode causar regressão na homologação. Mitigação: as mudanças nos pontos de chamada são mecânicas, os guardas atuais ficam até a E2 e o typecheck cobre todos os pontos de chamada.

### Task 1: Recuperar e adaptar as fixtures e criar a suíte

**Files:**
- Create: `backend/tests/nfse-fixtures.ts` (a partir de `d9431df^`)
- Create: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Recuperar o arquivo.** Rodar `git show d9431df^:backend/tests/nfse-fixtures.ts > backend/tests/nfse-fixtures.ts`. Não recuperar `account-fixture.ts` nem `permission-fixtures.ts`: o conteúdo necessário entra inline abaixo.
- [ ] **Step 2: Ajustar imports e banco.**
  - Remover os imports de `./account-fixture.js`, `./permission-fixtures.js`, `postgres`, `readMigrationFiles` e `fileURLToPath`, e o tipo local `TestDb`.
  - Adicionar:
    ```ts
    import { ALL_PERMISSIONS } from '@gestaonf/permissions';
    import { createTestDatabase, type TestDb } from './helpers/crm-test-env.js';
    export type { TestDb };
    ```
  - Substituir `createIsolatedDatabase` por:
    ```ts
    /** Banco isolado com todas as migrações (reusa o helper que carrega o .env da raiz). */
    export async function createIsolatedDatabase(prefix: string) {
      const database = await createTestDatabase(prefix);
      try { await database.migrate(); } catch (error) { await database.drop(); throw error; }
      return { db: database.db, client: database.client, drop: database.drop };
    }
    ```
- [ ] **Step 3: Ajustar `createWorld`, `createConfirmedSale` e os seeds.**
  - Assinatura: `export async function createWorld(db: TestDb, environment: 'HOMOLOGATION' | 'PRODUCTION' = 'HOMOLOGATION')`.
  - Trocar `const accountId = await testAccount(db, owner);` por:
    ```ts
    const [account] = await db.insert(s.accounts).values({ ownerUserId: owner, name: 'Conta de teste', status: 'ACTIVE', requestKey: randomUUID(), requestHash: '0'.repeat(64) }).returning();
    await db.insert(s.accountSubscriptions).values({ accountId: account.id, status: 'ACTIVE', source: 'LEGACY_DEV' });
    const accountId = account.id;
    ```
  - Na primeira empresa do insert de `companies`, acrescentar `nfseEnvironment: environment`.
  - Trocar `await grantLegacyMembers(db);` por `await db.insert(s.accountMembers).values({ accountId, userId: other, roleLabel: 'OWNER', permissions: [...ALL_PERMISSIONS] });`.
  - No insert da série, usar `environment` no lugar de `'HOMOLOGATION'`.
  - Trocar `export const yesterday = …` por:
    ```ts
    /** Competência fixa de 2026: a suíte é permanente e não pode quebrar com a regra de 2027 (D1). */
    export const COMPETENCE = '2026-12-01';
    ```
    Em `createConfirmedSale`, usar `soldOn: COMPETENCE`.
  - Depois de `type Sale = …`, acrescentar:
    ```ts
    type Series = typeof s.nfseSeries.$inferSelect;
    export async function addSeries(db: TestDb, world: World, environment: 'HOMOLOGATION' | 'PRODUCTION', seriesNumber = 2) {
      const [series] = await db.insert(s.nfseSeries).values({ companyId: world.company, environment, issuerTaxIdSnapshot: world.issuerTaxId, municipalityIbgeCode: CITY, seriesNumber, initialNumber: 1n, nextNumber: 1n, isDefault: true, createdByUserId: world.owner }).returning();
      return series;
    }
    export async function setCompanyEnvironment(db: TestDb, world: World, environment: 'HOMOLOGATION' | 'PRODUCTION') {
      await db.update(s.companies).set({ nfseEnvironment: environment }).where(eq(s.companies.id, world.company));
    }
    ```
  - `seedEmission`:
    - acrescentar `series?: Series` em `opts`;
    - primeira linha do corpo: `const series = opts.series ?? world.series;`;
    - em todos os pontos, `world.series.id` vira `series.id`;
    - as três ocorrências de `environment: 'HOMOLOGATION'` (solicitação, DPS e documento) viram `environment: series.environment`;
    - na DPS, `seriesNumber: 1` vira `seriesNumber: series.seriesNumber`;
    - o identifier passa a ser `` `DPS${CITY}2${world.issuerTaxId}${String(series.seriesNumber).padStart(5, '0')}${String(opts.number).padStart(15, '0')}` ``.
  - `seedCancellationEvent`: `environment: 'HOMOLOGATION'` vira `environment: document.environment`.
  - `enableHomologation`: trocar a URL por `HOMOLOGATION_BASE_URL` e exportar `export const HOMOLOGATION_BASE_URL = 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional';`.
- [ ] **Step 4: Escrever o teste de fumaça (falha enquanto as fixtures não compilam).** Criar `backend/tests/nfse-production.test.ts`:
  ```ts
  import { randomUUID } from 'node:crypto';
  import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
  import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
  import { eq } from 'drizzle-orm';
  import * as s from '@gestaonf/database/schema';
  import { COMPETENCE, addSeries, createConfirmedSale, createIsolatedDatabase, createWorld, fiscalServices, setCompanyEnvironment, type TestDb } from './nfse-fixtures.js';

  let database: Awaited<ReturnType<typeof createIsolatedDatabase>>;
  let db: TestDb;
  beforeAll(async () => { database = await createIsolatedDatabase('nfse_production'); db = database.db; });
  afterAll(async () => { await database?.drop(); });

  describe('fixtures fiscais', () => {
    it('cria empresa, série do ambiente pedido e venda confirmada', async () => {
      const world = await createWorld(db, 'PRODUCTION');
      const sale = await createConfirmedSale(db, world);
      expect(world.series.environment).toBe('PRODUCTION');
      expect(sale.status).toBe('CONFIRMED');
      const [company] = await db.select().from(s.companies).where(eq(s.companies.id, world.company));
      expect(company.nfseEnvironment).toBe('PRODUCTION');
    });
  });
  ```
  Imports ainda sem uso (`randomUUID`, as exceções, `addSeries` etc.) serão usados nas próximas tasks. Se o typecheck acusar import sem uso (`noUnusedLocals`), deixar só os que estão em uso e acrescentar os outros quando cada task precisar.
- [ ] **Step 5: Rodar.** `npm run test -w backend -- nfse-production`. Esperado: PASS (1 teste). Se falhar por fixture, corrigir a fixture, nunca o código de produção.
- [ ] **Step 6: Typecheck.** `npm run typecheck -w backend`. Esperado: sem erros.
- [ ] **Step 7:** deixar no working tree (sem commit).

### Task 2: Mensagens fixas

**Files:**
- Create: `backend/src/fiscal/nfse-messages.ts`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste que falha.** Este teste compara com o texto literal para proteger D5 contra mudanças acidentais:
  ```ts
  import { NFSE_MESSAGES, withSefinDetail } from '../src/fiscal/nfse-messages.js';
  describe('mensagens fixas (D5)', () => {
    it('mantém os textos exatos da Spec', () => {
      expect(NFSE_MESSAGES).toEqual({
        SERIES_NOT_FOUND: 'Série não encontrada',
        DPS_NUMBER_TAKEN: 'Essa numeração já está preenchida, busque a sequência correta para emitir a nota',
        SEFIN_CONNECTION: 'Não foi possível conectar à SEFIN Nacional. Nada foi emitido. Tente novamente em alguns minutos.',
        SEFIN_CERTIFICATE: 'A SEFIN Nacional recusou o certificado da empresa. Nada foi emitido. Confira se o certificado A1 é o e-CNPJ da empresa e está válido.',
        CANCEL_DEADLINE: 'O prazo definido pelo município para cancelar esta nota terminou. Solicite a análise fiscal do cancelamento no Portal Nacional da NFS-e.',
        SUBSTITUTION_DEADLINE: 'O prazo definido pelo município para substituir esta nota terminou. Solicite a análise fiscal do cancelamento no Portal Nacional da NFS-e.',
        COMPETENCE_2027_UNSUPPORTED: 'Notas com competência a partir de 01/01/2027 ainda não podem ser emitidas: o GestãoNF está se adequando ao IBS/CBS do Simples Nacional.',
        NFSE_COMPANY_LOCKED: 'Nota travada, aguarde.',
        PRODUCTION_UNAVAILABLE: 'Emissão de nota real indisponível no momento. Contate o suporte.',
      });
      expect(withSefinDetail('SEFIN_CONNECTION', 'HTTP 503')).toBe(`${NFSE_MESSAGES.SEFIN_CONNECTION}\nHTTP 503`);
      expect(withSefinDetail('SEFIN_CONNECTION', null)).toBe(NFSE_MESSAGES.SEFIN_CONNECTION);
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado: FAIL, porque o módulo não existe.
- [ ] **Step 3: Implementar** `nfse-messages.ts`:
  ```ts
  /** Textos fixos da NFS-e (Spec, seção 7). Fonte única para os serviços e os testes. */
  export const NFSE_MESSAGES = {
    SERIES_NOT_FOUND: 'Série não encontrada',
    DPS_NUMBER_TAKEN: 'Essa numeração já está preenchida, busque a sequência correta para emitir a nota',
    SEFIN_CONNECTION: 'Não foi possível conectar à SEFIN Nacional. Nada foi emitido. Tente novamente em alguns minutos.',
    SEFIN_CERTIFICATE: 'A SEFIN Nacional recusou o certificado da empresa. Nada foi emitido. Confira se o certificado A1 é o e-CNPJ da empresa e está válido.',
    CANCEL_DEADLINE: 'O prazo definido pelo município para cancelar esta nota terminou. Solicite a análise fiscal do cancelamento no Portal Nacional da NFS-e.',
    SUBSTITUTION_DEADLINE: 'O prazo definido pelo município para substituir esta nota terminou. Solicite a análise fiscal do cancelamento no Portal Nacional da NFS-e.',
    COMPETENCE_2027_UNSUPPORTED: 'Notas com competência a partir de 01/01/2027 ainda não podem ser emitidas: o GestãoNF está se adequando ao IBS/CBS do Simples Nacional.',
    NFSE_COMPANY_LOCKED: 'Nota travada, aguarde.',
    PRODUCTION_UNAVAILABLE: 'Emissão de nota real indisponível no momento. Contate o suporte.',
  } as const;
  export type NfseMessageCode = keyof typeof NFSE_MESSAGES;

  /** Texto fixo na primeira linha; a resposta crua da SEFIN, quando houver, nas linhas seguintes. */
  export const withSefinDetail = (code: NfseMessageCode, detail?: string | null) => detail ? `${NFSE_MESSAGES[code]}\n${detail}` : NFSE_MESSAGES[code];
  ```
- [ ] **Step 4: Rodar.** Esperado: PASS.
- [ ] **Step 5:** deixar no working tree (sem commit).

### Task 3: Registro de ambientes (teste 7, parte 1)

**Files:**
- Create: `backend/src/fiscal/nfse-environments.ts`
- Modify: `backend/tests/nfse-fixtures.ts`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Auxiliares de produção nas fixtures.** Acrescentar ao fim de `nfse-fixtures.ts`:
  ```ts
  import { NFSE_ENVIRONMENTS } from '../src/fiscal/nfse-environments.js'; // mover para o topo, junto dos outros imports
  export const TEST_PRODUCTION_HOST = 'sefin.nfse.gov.br';
  export const PRODUCTION_BASE_URL = `https://${TEST_PRODUCTION_HOST}/SefinNacional`;
  const registeredProduction = { ...NFSE_ENVIRONMENTS.PRODUCTION };
  const FISCAL_ENV_KEYS = ['NFSE_HOMOLOGATION_ENABLED', 'NFSE_SEFIN_HOMOLOGATION_URL', 'NFSE_PRODUCTION_ENABLED', 'NFSE_SEFIN_PRODUCTION_URL', 'NFSE_CONTRACT_CONFIRMED', 'NFSE_SIGNATURE_PROFILE'] as const;
  /** Guarda as variáveis fiscais e devolve a função que as restaura. */
  export function preserveFiscalEnv() {
    const saved = Object.fromEntries(FISCAL_ENV_KEYS.map(key => [key, process.env[key]]));
    return () => { for (const key of FISCAL_ENV_KEYS) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } };
  }
  /**
   * Nota real habilitada para teste. Até a ativação (Spec §12) a entrada PRODUCTION do registro é nula; o teste usa o pacote de
   * homologação, cujo XSD aceita tpAmb 1, e um host próprio. Depois da ativação continua igual, para não depender do pacote real.
   */
  export function enableProduction() {
    Object.assign(NFSE_ENVIRONMENTS.PRODUCTION, { contractId: 'test-production', schemaDir: 'homologation-20261124', allowedHost: TEST_PRODUCTION_HOST });
    Object.assign(process.env, { NFSE_PRODUCTION_ENABLED: 'true', NFSE_SEFIN_PRODUCTION_URL: PRODUCTION_BASE_URL });
  }
  /** Produção sem pacote registrado, como antes da ativação, independentemente do conteúdo real do registro. */
  export function withoutProductionPackage() {
    Object.assign(NFSE_ENVIRONMENTS.PRODUCTION, { contractId: null, schemaDir: null, allowedHost: null });
  }
  export function restoreProduction() { Object.assign(NFSE_ENVIRONMENTS.PRODUCTION, registeredProduction); }
  ```
  No arquivo de teste, acrescentar no topo, fora de qualquer `describe`, para valer em todos os testes:
  ```ts
  let restoreEnv: () => void;
  beforeEach(() => { restoreEnv = preserveFiscalEnv(); });
  afterEach(() => { restoreProduction(); restoreEnv(); });
  ```
- [ ] **Step 2: Teste que falha.**
  ```ts
  import { NFSE_ENVIRONMENTS, asNfseEnvironment, environmentConfig } from '../src/fiscal/nfse-environments.js';
  describe('host por ambiente (teste 7)', () => {
    it('homologação aceita só o host de Produção Restrita', () => {
      process.env.NFSE_HOMOLOGATION_ENABLED = 'true';
      process.env.NFSE_SEFIN_HOMOLOGATION_URL = `${HOMOLOGATION_BASE_URL}/`;
      expect(environmentConfig('HOMOLOGATION')).toMatchObject({ available: true, reason: null, tpAmb: '2', baseUrl: HOMOLOGATION_BASE_URL });
      process.env.NFSE_SEFIN_HOMOLOGATION_URL = PRODUCTION_BASE_URL;
      expect(environmentConfig('HOMOLOGATION')).toMatchObject({ available: false, reason: 'URL_INVALID', baseUrl: null });
    });
    it('produção sem pacote registrado fica indisponível', () => {
      withoutProductionPackage();
      Object.assign(process.env, { NFSE_PRODUCTION_ENABLED: 'true', NFSE_SEFIN_PRODUCTION_URL: PRODUCTION_BASE_URL });
      expect(environmentConfig('PRODUCTION')).toMatchObject({ available: false, reason: 'PACKAGE_MISSING' });
    });
    it('produção aceita só o host registrado, na porta 443, e exige a flag', () => {
      enableProduction();
      expect(environmentConfig('PRODUCTION')).toMatchObject({ available: true, tpAmb: '1', baseUrl: PRODUCTION_BASE_URL });
      process.env.NFSE_SEFIN_PRODUCTION_URL = HOMOLOGATION_BASE_URL;
      expect(environmentConfig('PRODUCTION').reason).toBe('URL_INVALID');
      process.env.NFSE_SEFIN_PRODUCTION_URL = `https://${TEST_PRODUCTION_HOST}:8443/SefinNacional`;
      expect(environmentConfig('PRODUCTION').reason).toBe('URL_INVALID');
      process.env.NFSE_SEFIN_PRODUCTION_URL = PRODUCTION_BASE_URL;
      process.env.NFSE_PRODUCTION_ENABLED = 'false';
      expect(environmentConfig('PRODUCTION').reason).toBe('DISABLED');
    });
    it('recusa ambiente desconhecido', () => {
      expect(asNfseEnvironment('PRODUCTION')).toBe('PRODUCTION');
      expect(() => asNfseEnvironment('DEV')).toThrow('Ambiente fiscal desconhecido.');
      expect(NFSE_ENVIRONMENTS.HOMOLOGATION.allowedHost).toBe('sefin.producaorestrita.nfse.gov.br');
    });
  });
  ```
  Importar das fixtures: `HOMOLOGATION_BASE_URL`, `PRODUCTION_BASE_URL`, `TEST_PRODUCTION_HOST`, `enableProduction`, `withoutProductionPackage`, `restoreProduction`, `preserveFiscalEnv`.
- [ ] **Step 3: Rodar.** Esperado: FAIL, porque o módulo não existe.
- [ ] **Step 4: Implementar** `nfse-environments.ts`:
  ```ts
  /**
   * Registro dos ambientes da NFS-e nacional: fonte única de contrato, pasta dos XSD, host permitido, variáveis e tpAmb.
   * PRODUCTION fica sem pacote até a ativação (docs/operations/nfse-producao.md); sem ele, a nota real fica indisponível.
   */
  export type NfseEnvironment = 'HOMOLOGATION' | 'PRODUCTION';
  export type EnvironmentDefinition = {
    label: string;
    tpAmb: '1' | '2';
    contractId: string | null;
    /** Pasta em ./contracts com o pacote XSD oficial, copiado sem alterações. */
    schemaDir: string | null;
    allowedHost: string | null;
    urlVariable: string;
    enabledVariable: string;
  };

  // Só os testes alteram este objeto (tests/nfse-fixtures.ts). O código da aplicação apenas lê.
  export const NFSE_ENVIRONMENTS: Record<NfseEnvironment, EnvironmentDefinition> = {
    HOMOLOGATION: { label: 'homologação', tpAmb: '2', contractId: 'national-homologation-20261124', schemaDir: 'homologation-20261124', allowedHost: 'sefin.producaorestrita.nfse.gov.br', urlVariable: 'NFSE_SEFIN_HOMOLOGATION_URL', enabledVariable: 'NFSE_HOMOLOGATION_ENABLED' },
    PRODUCTION: { label: 'produção', tpAmb: '1', contractId: null, schemaDir: null, allowedHost: null, urlVariable: 'NFSE_SEFIN_PRODUCTION_URL', enabledVariable: 'NFSE_PRODUCTION_ENABLED' },
  };

  export function asNfseEnvironment(value: string | null | undefined): NfseEnvironment {
    if (value === 'HOMOLOGATION' || value === 'PRODUCTION') return value;
    throw new Error('Ambiente fiscal desconhecido.');
  }

  export type EnvironmentUnavailableReason = 'PACKAGE_MISSING' | 'DISABLED' | 'URL_INVALID';

  /** Disponível só com pacote registrado, flag ligada e URL https no host oficial do ambiente. */
  export function environmentConfig(environment: NfseEnvironment) {
    const definition = NFSE_ENVIRONMENTS[environment];
    const baseUrl = officialBaseUrl(definition);
    const reason: EnvironmentUnavailableReason | null = !definition.contractId || !definition.schemaDir || !definition.allowedHost ? 'PACKAGE_MISSING'
      : process.env[definition.enabledVariable] !== 'true' ? 'DISABLED'
      : !baseUrl ? 'URL_INVALID' : null;
    return { environment, ...definition, baseUrl, available: reason === null, reason };
  }

  function officialBaseUrl(definition: EnvironmentDefinition): string | null {
    const raw = process.env[definition.urlVariable];
    if (!raw || !definition.allowedHost) return null;
    try {
      const url = new URL(raw);
      if (url.protocol !== 'https:' || url.hostname !== definition.allowedHost || url.username || url.password || url.search || url.hash || (url.port && url.port !== '443')) return null;
      return url.href.replace(/\/$/, '');
    } catch { return null; }
  }
  ```
- [ ] **Step 5: Rodar.** Esperado: PASS. Depois, `npm run typecheck -w backend`, que deve ficar limpo.
- [ ] **Step 6:** deixar no working tree (sem commit).

### Task 4: Cliente nacional por ambiente (teste 7, parte 2)

**Files:**
- Modify: `backend/src/fiscal/nfse-national.client.ts`
- Modify, nos pontos de chamada (mecânico):
  - `nfse-processor.service.ts`
  - `nfse-event-processor.service.ts`
  - `nfse-issuance.service.ts:41`
  - `nfse-readiness.service.ts:72`
- Modify: `backend/tests/nfse-fixtures.ts` (stub)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste que falha.**
  ```ts
  import { NationalNfseClient } from '../src/fiscal/nfse-national.client.js';
  describe('cliente por ambiente (teste 7)', () => {
    it('monta a URL do ambiente e recusa host de outro ambiente', () => {
      enableProduction();
      const client = new NationalNfseClient();
      expect(client.configuration('PRODUCTION')).toBe(PRODUCTION_BASE_URL);
      process.env.NFSE_SEFIN_PRODUCTION_URL = HOMOLOGATION_BASE_URL;
      expect(() => client.configuration('PRODUCTION')).toThrow(NFSE_MESSAGES.PRODUCTION_UNAVAILABLE);
    });
    it('envio sem probe exige o ambiente disponível', async () => {
      withoutProductionPackage();
      process.env.NFSE_CONTRACT_CONFIRMED = 'true';
      const credential = { pfx: Buffer.alloc(0), passphrase: '' };
      await expect(new NationalNfseClient().call('PRODUCTION', 'POST', '/nfse', credential, '<DPS/>')).rejects.toThrow(NFSE_MESSAGES.PRODUCTION_UNAVAILABLE);
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado: FAIL, porque `configuration` ainda não recebe o ambiente (erro de tipo ou de comportamento).
- [ ] **Step 3: Implementar no cliente.** Importar `environmentConfig, type NfseEnvironment` de `./nfse-environments.js` e `NFSE_MESSAGES` de `./nfse-messages.js`, e substituir `configuration()` e o início de `call()`:
  ```ts
  configuration(environment: NfseEnvironment) {
    const { baseUrl } = environmentConfig(environment);
    if (!baseUrl) throw new Error(environment === 'PRODUCTION' ? NFSE_MESSAGES.PRODUCTION_UNAVAILABLE : 'URL de homologação inválida. Somente o host oficial de Produção Restrita é permitido.');
    return baseUrl;
  }

  async call(environment: NfseEnvironment, method: 'GET' | 'POST', path: string, credential: { pfx: Buffer; passphrase: string }, xml?: string, bodyField = 'dpsXmlGZipB64', probe = false): Promise<{ status: number; body: Record<string, unknown> }> {
    // A read-only probe is how the URL and certificate get verified in the first place, so it does not require the environment to be enabled.
    if (!probe && (!environmentConfig(environment).available || process.env.NFSE_CONTRACT_CONFIRMED !== 'true')) throw new Error(environment === 'PRODUCTION' ? NFSE_MESSAGES.PRODUCTION_UNAVAILABLE : 'O envio em homologação precisa estar configurado e habilitado.');
    const url = new URL(`${this.configuration(environment)}${path}`);
    // ...resto do corpo inalterado
  ```
- [ ] **Step 4: Pontos de chamada (mecânico, sem mudar o comportamento).**
  - `nfse-processor.service.ts`:
    - importar `asNfseEnvironment` de `./nfse-environments.js`;
    - primeira linha dentro do `try` de `process`, antes do guarda atual da linha 40, que **permanece até a Task 8**: `const environment = asNfseEnvironment(dps.environment);`;
    - linhas 43, 45 e 75: `this.client.call(environment, 'GET' | 'POST', …)`;
    - linha 70: `this.client.configuration(environment);`.
  - `nfse-event-processor.service.ts`:
    - primeira linha dentro do `try`: `const environment = asNfseEnvironment(event.environment);`;
    - linhas 51 e 74: `this.client.call(environment, …)`;
    - linha 69: `this.client.configuration(environment);`.
  - `nfse-issuance.service.ts:41`: `this.national.configuration('HOMOLOGATION')`. É temporário: a linha 38 garante HOMOLOGATION, e a Task 7 substitui este trecho.
  - `nfse-readiness.service.ts:72`: `this.client.call('HOMOLOGATION', 'GET', probe, credential, undefined, undefined, true)`. A Task 10 troca pelo ambiente da empresa.
- [ ] **Step 5: Stub das fixtures.** Em `nfse-fixtures.ts`, trocar o tipo `NationalCall` e o `national` de `fiscalServices`:
  ```ts
  import type { NfseEnvironment } from '../src/fiscal/nfse-environments.js';
  export type SefinRequest = { environment: NfseEnvironment; method: 'GET' | 'POST'; path: string; url: string; xml?: string; field?: string };
  export type NationalCall = (request: SefinRequest) => Promise<{ status: number; body: Record<string, unknown> }>;
  ```
  Em `fiscalServices`, o stub usa o `configuration(env)` real, de modo que a regra de host é exercitada também nos testes de fluxo:
  ```ts
  const national = new NationalNfseClient();
  Object.assign(national, { call: async (environment: NfseEnvironment, method: 'GET' | 'POST', path: string, _credential: unknown, xml?: string, field?: string) =>
    call({ environment, method, path, url: `${national.configuration(environment)}${path}`, xml, field }) });
  ```
  Acrescentar também o roteador padrão do governo simulado:
  ```ts
  /** Governo simulado: autoriza a DPS e registra o evento; qualquer outra chamada falha o teste. Registra cada requisição em `calls`. */
  export function sefinStub(calls: SefinRequest[], nfse: (xml: string) => ReturnType<typeof officialNfseResponse> = xml => officialNfseResponse(xml)): NationalCall {
    return async request => {
      calls.push(request);
      if (request.method === 'POST' && request.path === '/nfse') return nfse(request.xml!);
      if (request.method === 'POST' && request.path.endsWith('/eventos')) return governmentEventResponse(request.xml!);
      throw new Error(`Chamada fiscal inesperada: ${request.method} ${request.path}`);
    };
  }
  ```
  `sefinStub` precisa ficar depois de `officialNfseResponse` e `governmentEventResponse` (são `async function`, então o hoisting já resolve; manter no fim do arquivo por legibilidade).
- [ ] **Step 6: Rodar.** Executar `npm run test -w backend -- nfse-production` (esperado: PASS) e `npm run typecheck -w backend` (esperado: limpo).
- [ ] **Step 4.1 (complemento, achado da revisão da E1): teste que só passa com a trava de `call()`.**
  - O teste `envio sem probe exige o ambiente disponível` usa `withoutProductionPackage()`. Nesse caso, `configuration()` já lança o erro sozinha, e o teste continuaria verde sem a trava.
  - Acrescentar ao `describe('cliente por ambiente (teste 7)')`:
  ```ts
  it('com pacote e URL válidos, só a trava de call() barra o envio (flag desligada ou contrato não confirmado)', async () => {
    enableProduction();
    const client = new NationalNfseClient();
    const credential = { pfx: Buffer.alloc(0), passphrase: '' };
    expect(client.configuration('PRODUCTION')).toBe(PRODUCTION_BASE_URL);
    process.env.NFSE_CONTRACT_CONFIRMED = 'true';
    process.env.NFSE_PRODUCTION_ENABLED = 'false';
    expect(client.configuration('PRODUCTION')).toBe(PRODUCTION_BASE_URL); // a URL não depende da flag
    await expect(client.call('PRODUCTION', 'POST', '/nfse', credential, '<DPS/>')).rejects.toThrow(NFSE_MESSAGES.PRODUCTION_UNAVAILABLE);
    await expect(client.call('PRODUCTION', 'GET', '/dps/1', credential)).rejects.toThrow(NFSE_MESSAGES.PRODUCTION_UNAVAILABLE);
    process.env.NFSE_PRODUCTION_ENABLED = 'true';
    process.env.NFSE_CONTRACT_CONFIRMED = 'false';
    await expect(client.call('PRODUCTION', 'POST', '/nfse', credential, '<DPS/>')).rejects.toThrow(NFSE_MESSAGES.PRODUCTION_UNAVAILABLE);
    process.env.NFSE_CONTRACT_CONFIRMED = 'true';
    process.env.NFSE_HOMOLOGATION_ENABLED = 'false';
    await expect(client.call('HOMOLOGATION', 'POST', '/nfse', credential, '<DPS/>')).rejects.toThrow('O envio em homologação precisa estar configurado e habilitado.');
  });
  ```
- [ ] **Step 4.2: prova de mutação (manual, sem manter alteração).**
  - Comentar temporariamente a condição `if (!probe && …)` de `call()` e rodar `npm run test -w @gestaonf/api -- nfse-production`. Esperado: o teste novo FALHA.
  - Restaurar a linha, rodar de novo e esperar PASS.
  - Registrar o resultado na entrega da etapa.
- [ ] **Step 7:** deixar no working tree (sem commit).

### Task 5: Contrato por ambiente (XSD por pasta, `tpAmb` pelo registro e competência de 2026)

**Files:**
- Modify: `backend/src/fiscal/nfse-contract.ts`
- Modify: `backend/src/fiscal/nfse-event-contract.ts`
- Modify, nos pontos de chamada:
  - `nfse-preview.service.ts:137`
  - `nfse-processor.service.ts:65,125`
  - `nfse-event-processor.service.ts:64,62,128,129`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste que falha.**
  ```ts
  import { SUPPORTED_COMPETENCE_UNTIL, competenceSupported, validateFiscalXml } from '../src/fiscal/nfse-contract.js';
  import { buildCancellationRequest } from '../src/fiscal/nfse-event-contract.js';
  // e importar das fixtures: CITY, accessKey, newCnpj
  describe('contrato por ambiente', () => {
    it('valida no XSD do pacote do ambiente e recusa ambiente sem pacote', async () => {
      withoutProductionPackage();
      await expect(validateFiscalXml('<DPS/>', 'DPS', 'PRODUCTION')).rejects.toThrow('Pacote fiscal do ambiente não registrado.');
      enableProduction();
      expect((await validateFiscalXml('<DPS xmlns="http://www.sped.fazenda.gov.br/nfse"/>', 'DPS', 'PRODUCTION')).valid).toBe(false);
      expect((await validateFiscalXml('<DPS xmlns="http://www.sped.fazenda.gov.br/nfse"/>', 'DPS', 'HOMOLOGATION')).valid).toBe(false);
    });
    it('competência suportada até 2026-12-31 (D1)', () => {
      expect(SUPPORTED_COMPETENCE_UNTIL).toBe('2026-12-31');
      expect(competenceSupported('2026-12-31')).toBe(true);
      expect(competenceSupported('2027-01-01')).toBe(false);
    });
    it('pedido de evento leva tpAmb do ambiente (teste 3)', () => {
      const taxId = newCnpj();
      for (const [environment, tpAmb] of [['PRODUCTION', '1'], ['HOMOLOGATION', '2']] as const) {
        const xml = buildCancellationRequest({ accessKey: accessKey(taxId, 1), authorTaxId: taxId, reasonCode: '1', reasonText: 'Erro de digitação no valor', environment, at: new Date('2026-12-07T12:00:00Z') });
        expect(xml).toContain(`<tpAmb>${tpAmb}</tpAmb>`);
      }
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado: FAIL (`competenceSupported` não existe e a assinatura não bate).
- [ ] **Step 3: Implementar em `nfse-contract.ts`.**
  - Mudar o import para `import { readFile, readdir } from 'node:fs/promises';` e acrescentar `import { NFSE_ENVIRONMENTS, type NfseEnvironment } from './nfse-environments.js';`.
  - Remover `schemaNames` e `let schemas`. **Manter `NFSE_CONTRACT` por enquanto:** a Task 6 o remove junto com o último uso.
  - Acrescentar:
    ```ts
    /** Última competência atendida: a partir de 2027 o Simples precisa do IBS/CBS, ainda não implementado (D1). */
    export const SUPPORTED_COMPETENCE_UNTIL = '2026-12-31';
    export const competenceSupported = (competence: string) => competence <= SUPPORTED_COMPETENCE_UNTIL;

    const schemaCache = new Map<string, Promise<Array<{ fileName: string; contents: string }>>>();
    /** Todos os XSD da pasta do pacote, lidos uma vez por pasta. O pacote oficial é copiado sem alterações, então os nomes não são fixados aqui. */
    function packageSchemas(dir: string) {
      let cached = schemaCache.get(dir);
      if (!cached) {
        const folder = new URL(`./contracts/${dir}/`, import.meta.url);
        cached = readdir(folder).then(names => Promise.all(names.filter(name => name.endsWith('.xsd')).map(async fileName => ({ fileName, contents: await readFile(new URL(fileName, folder), 'utf8') }))));
        cached.catch(() => schemaCache.delete(dir));
        schemaCache.set(dir, cached);
      }
      return cached;
    }
    ```
  - Substituir `validateFiscalXml`:
    ```ts
    export async function validateFiscalXml(xml: string, kind: FiscalXmlKind, environment: NfseEnvironment) {
      if (Buffer.byteLength(xml) > 2 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('XML fiscal inválido ou acima do limite.');
      const dir = NFSE_ENVIRONMENTS[environment].schemaDir;
      if (!dir) throw new Error('Pacote fiscal do ambiente não registrado.');
      const all = await packageSchemas(dir);
      const main = all.filter(schema => new RegExp(`^${kind}_v\\d+\\.\\d+\\.xsd$`).test(schema.fileName));
      if (main.length !== 1) throw new Error(`Esquema ${kind} não encontrado no pacote fiscal do ambiente.`);
      const result = await validateXML({ xml: [{ fileName: `${kind}.xml`, contents: xml }], schema: [main[0]], preload: all, maxMemoryPages: 1024 });
      return { valid: result.valid, errors: result.errors.slice(0, 8).map(e => e.message.slice(0, 700)) };
    }
    ```
  - Em `buildDps`:
    - acrescentar `!snapshot.environment ||` no começo da condição do primeiro `throw` ("Dados insuficientes para gerar a DPS.");
    - trocar `tag('tpAmb', snapshot.environment === 'HOMOLOGATION' ? '2' : '1')` por `tag('tpAmb', NFSE_ENVIRONMENTS[snapshot.environment].tpAmb)`.
- [ ] **Step 4: Implementar em `nfse-event-contract.ts`.**
  - Importar `NFSE_ENVIRONMENTS, type NfseEnvironment` de `./nfse-environments.js`.
  - Nas linhas 18 e 36, o tipo `environment` passa a ser `NfseEnvironment`.
  - Linha 24: `tag('tpAmb', NFSE_ENVIRONMENTS[input.environment].tpAmb)`.
  - Linha 42: `value('tpAmb') !== NFSE_ENVIRONMENTS[expected.environment].tpAmb`.
  - `validateEventXml(xml, kind, environment: NfseEnvironment)` passa a chamar `validateFiscalXml(xml, kind, environment)`.
- [ ] **Step 5: Pontos de chamada.**
  - `nfse-preview.service.ts:137`: `validateFiscalXml(xml, 'DPS', 'HOMOLOGATION')`. O ramo continua restrito a HOMOLOGATION, e a Task 6 generaliza.
  - `nfse-processor.service.ts:65`: `validateFiscalXml(signed, 'DPS', environment)`.
  - `nfse-processor.service.ts:125` (em `authorize`): primeira linha `const environment = asNfseEnvironment(dps.environment);` e depois `validateFiscalXml(xml, 'NFSe', environment)`.
  - `nfse-event-processor.service.ts:64`: `validateEventXml(signed, 'pedRegEvento', environment)`.
  - `nfse-event-processor.service.ts:62`: **ainda não mudar** o `environment: 'HOMOLOGATION'` de `buildCancellationRequest`. Isso é feito na Task 9, junto com o teste.
  - `register` (linha 128): primeira linha `const environment = asNfseEnvironment(event.environment);` e depois `validateEventXml(xml, 'evento', environment)`. A linha 129 continua com `'HOMOLOGATION'` até a Task 9.
- [ ] **Step 6: Rodar.** Executar `npm run test -w backend -- nfse-production` (esperado: PASS em todos os testes) e `npm run typecheck -w backend` (esperado: limpo).
- [ ] **Step 7: Conferir a regressão da homologação.** Rodar `npm run test -w backend -- nfse-national-paths` (teste já existente). Esperado: PASS.
- [ ] **Step 5.1 (complemento, achado da revisão da E1): pacote alternativo para provar o cache por pasta.**
  - `enableProduction()` aponta o `schemaDir` de PRODUCTION para o mesmo pacote de homologação. Assim, um cache global também passaria.
  - Criar `backend/tests/fixtures/xsd-alt/DPS_v9.99.xsd`, suporte permanente da suíte D9, como `nfse-fixtures.ts`:
  ```xml
  <?xml version="1.0" encoding="UTF-8"?>
  <!-- Pacote mínimo só para testes: aceita <DPS/> vazio no namespace da NFS-e. Prova que cada ambiente valida no próprio pacote. -->
  <xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" targetNamespace="http://www.sped.fazenda.gov.br/nfse" xmlns="http://www.sped.fazenda.gov.br/nfse" elementFormDefault="qualified">
    <xs:element name="DPS"><xs:complexType/></xs:element>
  </xs:schema>
  ```
  - Em `backend/tests/nfse-fixtures.ts`:
  ```ts
  /** Pacote XSD alternativo (tests/fixtures/xsd-alt), relativo a src/fiscal/contracts. Só os testes apontam um ambiente para fora de contracts/. */
  export const ALT_SCHEMA_DIR = '../../../tests/fixtures/xsd-alt';
  ```
- [ ] **Step 5.2: teste que falha com cache global.** No `describe('contrato por ambiente')`:
  ```ts
  it('cada ambiente valida no próprio pacote, alternando, sem misturar o cache', async () => {
    enableProduction();
    NFSE_ENVIRONMENTS.PRODUCTION.schemaDir = ALT_SCHEMA_DIR; // restaurado pelo afterEach (restoreProduction)
    const xml = '<DPS xmlns="http://www.sped.fazenda.gov.br/nfse"/>';
    expect((await validateFiscalXml(xml, 'DPS', 'PRODUCTION')).valid).toBe(true);
    expect((await validateFiscalXml(xml, 'DPS', 'HOMOLOGATION')).valid).toBe(false);
    expect((await validateFiscalXml(xml, 'DPS', 'PRODUCTION')).valid).toBe(true);
  });
  ```
  - A sequência produção, homologação, produção falha com qualquer cache que ignore a pasta, seja qual for o ambiente carregado primeiro.
- [ ] **Step 5.3: prova de mutação (manual, sem manter alteração).**
  - Trocar temporariamente a chave do `schemaCache` por uma constante, por exemplo `schemaCache.get('x')` e `schemaCache.set('x', …)`. Rodar a suíte e esperar FAIL no teste novo.
  - Restaurar, rodar de novo e esperar PASS.
  - Registrar o resultado na entrega da etapa.
- [ ] **Step 8:** deixar no working tree (sem commit).

### Decisões de plano da E1 (para o Revisor)
1. **Produção nos testes:** as fixtures preenchem a entrada PRODUCTION do registro com `Object.assign` (`enableProduction`, `withoutProductionPackage`, `restoreProduction`). O código da aplicação não tem nenhum desvio por `NODE_ENV`. Para os testes, a entrada é preenchida com o pacote de homologação e o host `sefin.nfse.gov.br`.
2. **Arquivo principal do XSD:** é localizado por `^<kind>_v\d+.\d+.xsd$`, e o preload carrega todos os `.xsd` da pasta. Assim o pacote 1.02 oficial pode ser copiado sem alterações (Spec §12, passo 3).
3. **Competência fixa nas fixtures:** `COMPETENCE = '2026-12-01'`, para que a suíte permanente não quebre depois de 01/01/2027.
4. **`company-fiscal-lock.ts`:** arquivo novo que não está na Spec. É um desvio declarado, para que a regra D8 tenha um único lugar de verdade (E3).
5. **`account-fixture` / `permission-fixtures`:** não são recuperados. O conteúdo necessário entra inline em `nfse-fixtures.ts`.

**Suposições:**
- O `account_members.role_label` aceita `'OWNER'`. É o mesmo valor que `grantLegacyMembers` usava.
- A API não remove `nfse_series` com `isDefault` em ambientes diferentes; isso não foi verificado como constraint.

---

## Etapa E2: prévia, emissão, worker, eventos e prontidão sem HOMOLOGATION fixo; `tpAmb` e regra de 2027

**Critérios de aceite:**
- Os testes 1, 2, 3, 4 e 6 da Spec passam, e também RF-01, RF-02, RF-03, RF-04, RF-06, RF-08 e RF-12.
- `grep -n "'HOMOLOGATION'"` não encontra nada em `nfse-issuance.service.ts`, `nfse-processor.service.ts`, `nfse-event-processor.service.ts` e `nfse-document-actions.service.ts`.
- `NFSE_CONTRACT` não existe mais.
- O typecheck fica limpo.

**Risco:** registros já em andamento são enviados ao ambiente errado, ou o comportamento da homologação muda.

**Mitigação:**
- Todo processamento lê o ambiente gravado (`dps.environment`, `event.environment`, `document.environment`), nunca o da empresa.
- O teste 2 cobre a nota de homologação com a empresa em produção.
- Prévias antigas, com `environment` nulo, já têm `canEmit=false` por falta de série. O usuário só precisa gerar outra.

### Task 6: Prévia por ambiente (RF-01, RF-06, RF-08, RF-12)

**Files:**
- Modify: `backend/src/fiscal/nfse-preview.service.ts`
- Modify: `backend/src/fiscal/nfse-contract.ts` (remover `NFSE_CONTRACT`)
- Modify: `backend/tests/nfse-fixtures.ts` (`readiness` fica para a Task 10; nada muda aqui)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes que falham.** Importar das fixtures `seedEmission`, `addSeries`, `setCompanyEnvironment`, `COMPETENCE`, `enableProduction` e `withoutProductionPackage`, e de `nfse-messages` o `NFSE_MESSAGES`.
  ```ts
  describe('prévia por ambiente', () => {
    it('produção sem série: "Série não encontrada", sem reserva (teste 4)', async () => {
      enableProduction();
      const world = await createWorld(db);
      await setCompanyEnvironment(db, world, 'PRODUCTION');
      const sale = await createConfirmedSale(db, world);
      const services = fiscalServices(db, world);
      const preview = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
      expect(preview.environment).toBe('PRODUCTION');
      expect(preview.issues).toContainEqual(expect.objectContaining({ code: 'SERIES_NOT_FOUND', message: NFSE_MESSAGES.SERIES_NOT_FOUND }));
      await expect(services.issuance.emit(world.company, world.owner, sale.id, preview.id, randomUUID())).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(await db.select().from(s.nfseDps).where(eq(s.nfseDps.companyId, world.company))).toHaveLength(0);
      const [series] = await db.select().from(s.nfseSeries).where(eq(s.nfseSeries.id, world.series.id));
      expect(series.nextNumber).toBe(1n);
    });

    it('competência de 2027 bloqueia a prévia nos dois ambientes (teste 6)', async () => {
      for (const environment of ['HOMOLOGATION', 'PRODUCTION'] as const) {
        enableProduction();
        const world = await createWorld(db, environment);
        const sale = await createConfirmedSale(db, world);
        const services = fiscalServices(db, world);
        const blocked = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), { competence: '2027-01-01' });
        expect(blocked.issues.filter(i => i.code === 'COMPETENCE_2027_UNSUPPORTED')).toEqual([expect.objectContaining({ message: NFSE_MESSAGES.COMPETENCE_2027_UNSUPPORTED })]);
        expect(blocked.canEmit).toBe(false);
        const allowed = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), { competence: COMPETENCE });
        expect(allowed.issues.map(i => i.code)).not.toContain('COMPETENCE_2027_UNSUPPORTED');
        expect(allowed.canEmit).toBe(true);
      }
    });

    it('produção sem pacote registrado: "Emissão de nota real indisponível" (RF-12)', async () => {
      withoutProductionPackage();
      const world = await createWorld(db, 'PRODUCTION');
      const sale = await createConfirmedSale(db, world);
      const preview = await fiscalServices(db, world).previews.create(world.company, world.owner, sale.id, randomUUID(), {});
      expect(preview.emissionIssues).toContainEqual(expect.objectContaining({ code: 'PRODUCTION_UNAVAILABLE', message: NFSE_MESSAGES.PRODUCTION_UNAVAILABLE }));
      expect(preview.canEmit).toBe(false);
    });

    it('substituição usa o ambiente e a série da nota original (RF-01)', async () => {
      enableProduction();
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      await seedEmission(db, world, sale, { dpsStatus: 'AUTHORIZED', number: 1, substitutionOpen: { reasonCode: '01', reasonText: null, saleVersion: sale.version } });
      await addSeries(db, world, 'PRODUCTION');
      await setCompanyEnvironment(db, world, 'PRODUCTION');
      const preview = await fiscalServices(db, world).previews.create(world.company, world.owner, sale.id, randomUUID(), {});
      expect(preview.substitution).toBeTruthy();
      expect(preview.environment).toBe('HOMOLOGATION');
      expect(preview.series?.id).toBe(world.series.id);
    });
  });
  ```
- [ ] **Step 2: Rodar.** `npm run test -w backend -- nfse-production`. Esperado: FAIL nos 4 testes novos. Hoje a prévia em produção gera PRODUCTION_DISABLED e a de substituição usa o ambiente da empresa.
- [ ] **Step 3: Imports da prévia.**
  - De `./nfse-contract.js`, tirar `NFSE_CONTRACT` e acrescentar `competenceSupported`.
  - Acrescentar `import { NFSE_ENVIRONMENTS, asNfseEnvironment, environmentConfig } from './nfse-environments.js';` e `import { NFSE_MESSAGES } from './nfse-messages.js';`.
- [ ] **Step 4: Resolver o ambiente antes de escolher a série.** O ambiente da substituição depende do estado fiscal da venda.
  - Mover as linhas `const today = …`, `const fiscal = await saleFiscalState(db, companyId, saleId);` e `const substitution = fiscal.substitution;` para antes do comentário "O Tipo de emissão da empresa escolhe o ambiente".
  - Substituir o bloco que vai desse comentário até a linha `if (!selected) add('SERIES_REQUIRED', …)`, inclusive, por:
    ```ts
    // Ambiente: o Tipo de emissão da empresa; na substituição, o da nota substituída (chSubstda só existe no ambiente dela).
    const [substituted] = substitution ? await db.select({ environment: nfseDocuments.environment }).from(nfseDocuments)
      .where(and(eq(nfseDocuments.companyId, companyId), eq(nfseDocuments.id, substitution.documentId))).limit(1) : [];
    const environment = asNfseEnvironment(substituted?.environment ?? company.nfseEnvironment);
    const definition = NFSE_ENVIRONMENTS[environment];
    const compatible = seriesRows.filter(s => s.environment === environment && s.issuerTaxIdSnapshot === company.taxId && s.municipalityIbgeCode === company.cityIbgeCode);
    const defaults = compatible.filter(s => s.isDefault);
    const selected = defaults.length === 1 ? defaults[0] : defaults.length === 0 && compatible.length === 1 ? compatible[0] : null;
    if (!selected) {
      if (environment === 'PRODUCTION' && !compatible.length) add('SERIES_NOT_FOUND', NFSE_MESSAGES.SERIES_NOT_FOUND, 'series', 'series');
      else add('SERIES_REQUIRED', compatible.length ? `Defina uma única série padrão de ${definition.label} para a empresa em Fiscal → Séries e numeração.` : `Cadastre uma série de ${definition.label} compatível com o CNPJ e município da empresa.`, 'series', 'series');
    }
    ```
    Com isso some a linha do PRODUCTION_DISABLED e a variável `environmentName`. A linha do `SERIES_EXHAUSTED` fica como está.
- [ ] **Step 5: Regra de 2027 no laço dos grupos.** Logo depois da linha `FUTURE_COMPETENCE`:
  ```ts
  if (!competenceSupported(competence) && !issues.some(i => i.code === 'COMPETENCE_2027_UNSUPPORTED')) add('COMPETENCE_2027_UNSUPPORTED', NFSE_MESSAGES.COMPETENCE_2027_UNSUPPORTED, 'competence', 'sale');
  ```
- [ ] **Step 6: Snapshot e XSD.**
  - No literal do snapshot:
    - `contractVersion: NFSE_CONTRACT` vira `contractVersion: definition.contractId ?? ''`. O vazio só ocorre em produção sem pacote, que já está bloqueada por PRODUCTION_UNAVAILABLE.
    - `environment: selected?.environment as NfseSnapshot['environment'] ?? null` vira `environment`.
  - Trocar a condição `if (!issues.some(i => i.severity === 'ERROR') && selected?.environment === 'HOMOLOGATION')` por `if (!issues.some(i => i.severity === 'ERROR') && selected && definition.schemaDir)`.
  - Dentro do bloco, `validateFiscalXml(xml, 'DPS', 'HOMOLOGATION')` vira `validateFiscalXml(xml, 'DPS', environment)`.
- [ ] **Step 7: `emissionIssues`.** Substituir as linhas do PRODUCTION_DISABLED, do HOMOLOGATION_DISABLED e o `try/catch` do SEFIN_URL_PENDING por:
  ```ts
  // Prévias anteriores a esta versão podem ter environment nulo (sem série); elas já trazem erro de série.
  const environment = asNfseEnvironment(snapshot.environment ?? 'HOMOLOGATION');
  const config = environmentConfig(environment);
  if (environment === 'PRODUCTION' && !config.available) add('PRODUCTION_UNAVAILABLE', NFSE_MESSAGES.PRODUCTION_UNAVAILABLE);
  if (environment === 'HOMOLOGATION' && process.env.NFSE_HOMOLOGATION_ENABLED !== 'true') add('HOMOLOGATION_DISABLED', 'O envio em homologação ainda não está habilitado no servidor.');
  ```
  Em seguida fica a linha do `CONTRACT_PENDING`, sem mudança. Depois dela:
  ```ts
  if (environment === 'HOMOLOGATION' && !config.baseUrl) add('SEFIN_URL_PENDING', 'Configure a URL oficial da SEFIN de homologação no servidor.');
  ```
  O bloco do certificado não muda. Os textos de homologação continuam os atuais, como pede a Spec §7.
- [ ] **Step 8: Remover `NFSE_CONTRACT`.** Apagar a exportação em `nfse-contract.ts:9` e conferir com `grep -rn "NFSE_CONTRACT\b" backend/src backend/tests`: o esperado é não haver nenhum resultado. `NFSE_CONTRACT_CONFIRMED` é outra variável e continua.
- [ ] **Step 9: Rodar.** Executar `npm run test -w backend -- nfse-production` (esperado: PASS) e `npm run typecheck -w backend` (esperado: limpo).
- [ ] **Step 10:** deixar no working tree (sem commit).

### Task 7: Emissão grava o ambiente do snapshot (RF-02)

**Files:**
- Modify: `backend/src/fiscal/nfse-issuance.service.ts`
- Modify: `backend/tests/nfse-fixtures.ts` (construtor)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes.** Importar `previewAndEmit` das fixtures e `ConflictException`.
  ```ts
  describe('emissão por ambiente (teste 1)', () => {
    it('empresa em produção: solicitação e DPS gravadas em PRODUCTION', async () => {
      enableProduction();
      const world = await createWorld(db, 'PRODUCTION');
      const sale = await createConfirmedSale(db, world);
      const emission = await previewAndEmit(fiscalServices(db, world), world, sale.id);
      expect(emission.environment).toBe('PRODUCTION');
      const [dps] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id));
      expect(dps).toMatchObject({ environment: 'PRODUCTION', seriesId: world.series.id, status: 'RESERVED' });
    });
    it('troca do Tipo de emissão entre prévia e emissão: 409 sem reserva', async () => {
      enableProduction();
      const world = await createWorld(db);
      await addSeries(db, world, 'PRODUCTION');
      const sale = await createConfirmedSale(db, world);
      const services = fiscalServices(db, world);
      const preview = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
      expect(preview.canEmit).toBe(true);
      await setCompanyEnvironment(db, world, 'PRODUCTION');
      await expect(services.issuance.emit(world.company, world.owner, sale.id, preview.id, randomUUID())).rejects.toBeInstanceOf(ConflictException);
      expect(await db.select().from(s.nfseDps).where(eq(s.nfseDps.companyId, world.company))).toHaveLength(0);
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado:
  - o 1º teste falha com UnprocessableEntity, por causa da linha 38;
  - o 2º já passa depois da Task 6, porque o hash do snapshot muda. Ele fica como caracterização do RF-02.
- [ ] **Step 3: Implementar.**
  - Imports:
    - acrescentar `import { NFSE_ENVIRONMENTS, asNfseEnvironment, environmentConfig } from './nfse-environments.js';` e `import { NFSE_MESSAGES } from './nfse-messages.js';`;
    - remover o import de `NationalNfseClient`.
  - Construtor: tirar o parâmetro `national`, deixando `constructor(@Inject(DatabaseService) private readonly database: DatabaseService, @Inject(NfsePreviewService) private readonly previews: NfsePreviewService) {}`.
  - Apagar a linha 38 (`if (preview.environment !== 'HOMOLOGATION') …`).
  - Trocar a linha 41 (`try { this.national.configuration('HOMOLOGATION') … }`) por:
    ```ts
    // canEmit acima garante série selecionada, logo ambiente preenchido.
    const environment = asNfseEnvironment(preview.environment);
    if (!environmentConfig(environment).available) throw new ServiceUnavailableException(environment === 'PRODUCTION' ? { code: 'PRODUCTION_UNAVAILABLE', message: NFSE_MESSAGES.PRODUCTION_UNAVAILABLE } : 'Configure o endereço oficial da SEFIN de homologação no servidor.');
    ```
  - Linha 56 (`latest`): tirar `eq(nfseEmissionRequests.environment, 'HOMOLOGATION')` do `and(...)`. Pela D4, a cadeia de correção da venda não separa ambientes.
  - Linha 60: `series.environment !== 'HOMOLOGATION'` vira `series.environment !== environment`.
  - Linhas 66 e 69: `environment: 'HOMOLOGATION'` vira `environment`.
  - Linha 72: a mensagem passa a ser `` `DPS ${series.seriesNumber}/${number} reservada em ${NFSE_ENVIRONMENTS[environment].label}.` ``.
- [ ] **Step 4: Construções manuais.**
  - Rodar `grep -rn "new NfseIssuanceService" backend/src backend/tests`.
  - Em `nfse-fixtures.ts`, `new NfseIssuanceService(database, previews, national)` vira `new NfseIssuanceService(database, previews)`.
  - Se aparecer outro ponto, ajustar da mesma forma. O módulo Nest injeta pelo construtor e não precisa de mudança.
- [ ] **Step 5: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step C1 (complemento, achado da revisão da E2): teste 9 da §11 (D4) e encadeamento entre ambientes.**
  - Contrato fixado pelo Arquiteto: a Spec diz "→ `NFSE_ALREADY_AUTHORIZED`"; o código devolve a prévia com `canEmit=false` e o issue `NFSE_ALREADY_AUTHORIZED`, e a emissão 422 `NFSE_NOT_READY` com o mesmo issue. O motivo do bloqueio é o mesmo, só muda o envelope HTTP, que já existia (`nfse-issuance.service.ts:40`); o 409 `NFSE_ALREADY_AUTHORIZED` continua como segunda barreira.
  - Em `nfse-production.test.ts`, acrescentar `and` ao import de `drizzle-orm`.
  - No `describe('emissão por ambiente (teste 1)')`:
  ```ts
  it('teste 9 (D4): nota de homologação trava a venda em produção; após o cancelamento, emite em produção encadeada', async () => {
    enableProduction();
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const calls: SefinRequest[] = [];
    const services = fiscalServices(db, world, sefinStub(calls));
    const { document, emission: homologation } = await emitAndAuthorize(services, world, sale.id);
    expect(document!.environment).toBe('HOMOLOGATION');
    const production = await addSeries(db, world, 'PRODUCTION');
    await setCompanyEnvironment(db, world, 'PRODUCTION');

    // Bloqueio: a cobertura dos itens não separa ambientes (D4).
    const blocked = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    expect(blocked.canEmit).toBe(false);
    expect([...blocked.issues, ...blocked.emissionIssues]).toContainEqual(expect.objectContaining({ code: 'NFSE_ALREADY_AUTHORIZED' }));
    const error = await services.issuance.emit(world.company, world.owner, sale.id, blocked.id, randomUUID()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect((error as UnprocessableEntityException).getResponse()).toMatchObject({ code: 'NFSE_NOT_READY', issues: expect.arrayContaining([expect.objectContaining({ code: 'NFSE_ALREADY_AUTHORIZED' })]) });
    expect(await db.select().from(s.nfseDps).where(and(eq(s.nfseDps.companyId, world.company), eq(s.nfseDps.environment, 'PRODUCTION')))).toHaveLength(0);
    expect((await db.select().from(s.nfseSeries).where(eq(s.nfseSeries.id, production.id)))[0].nextNumber).toBe(1n);

    // Cancelamento registrado no ambiente do documento libera a venda.
    const event = await services.actions.requestCancellation(world.company, world.owner, document!.id, randomUUID(), { reasonCode: '1', reasonText: 'Erro de digitação no valor' });
    expect(await services.events.process(world.company, event.id)).toBe('DONE');
    expect(calls.at(-1)).toMatchObject({ environment: 'HOMOLOGATION' });

    const { emission, dps, document: real, outcome } = await emitAndAuthorize(services, world, sale.id);
    expect(outcome).toBe('DONE');
    expect(emission.environment).toBe('PRODUCTION');
    expect(dps).toMatchObject({ environment: 'PRODUCTION', seriesId: production.id });
    expect(real).toMatchObject({ environment: 'PRODUCTION', status: 'AUTHORIZED' });
    expect(calls.at(-1)).toMatchObject({ environment: 'PRODUCTION', url: `${PRODUCTION_BASE_URL}/nfse` });
    expect(calls.at(-1)!.xml).toContain('<tpAmb>1</tpAmb>');
    // Decisão 6 da E2: a nova tentativa encadeia na emissão anterior, mesmo em outro ambiente.
    const [request] = await db.select().from(s.nfseEmissionRequests).where(eq(s.nfseEmissionRequests.id, emission.id));
    expect(request.previousEmissionId).toBe(homologation.id);
  });
  ```
- [ ] **Step C2: substituição de nota de homologação com a empresa em produção (RF-01, RF-03).** No mesmo `describe`. O teste da Task 6 (`substituição usa o ambiente e a série da nota original`) continua como está, cobrindo a prévia.
  ```ts
  it('substituição de nota de homologação com a empresa em produção: emite e processa em homologação', async () => {
    enableProduction();
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const calls: SefinRequest[] = [];
    const services = fiscalServices(db, world, sefinStub(calls));
    const { document } = await emitAndAuthorize(services, world, sale.id);
    const production = await addSeries(db, world, 'PRODUCTION');
    await setCompanyEnvironment(db, world, 'PRODUCTION');
    await services.actions.openSubstitution(world.company, world.owner, document!.id, { reasonCode: '01', reasonText: 'Correção de dados do tomador' });

    const { emission, dps, document: substitute, outcome } = await emitAndAuthorize(services, world, sale.id);
    expect(outcome).toBe('DONE');
    expect(emission.environment).toBe('HOMOLOGATION');
    expect(dps).toMatchObject({ environment: 'HOMOLOGATION', seriesId: world.series.id });
    expect(calls.at(-1)).toMatchObject({ environment: 'HOMOLOGATION', url: `${HOMOLOGATION_BASE_URL}/nfse` });
    expect(calls.at(-1)!.xml).toContain('<tpAmb>2</tpAmb>');
    expect(calls.at(-1)!.xml).toContain(`<chSubstda>${document!.accessKey}</chSubstda>`);
    expect(substitute).toMatchObject({ environment: 'HOMOLOGATION', status: 'AUTHORIZED' });
    const [original] = await db.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.id, document!.id));
    expect(original.status).toBe('SUBSTITUTED');
    const [series] = await db.select().from(s.nfseSeries).where(eq(s.nfseSeries.id, production.id));
    expect(series.nextNumber).toBe(1n); // a série de produção não é tocada
  });
  ```
- [ ] **Step C3: rodar** `npm run test -w @gestaonf/api -- nfse-production` e `npm run typecheck -w @gestaonf/api`. Esperado: PASS e limpo.
- [ ] **Step C4: prova de mutação (manual, desfeita em seguida; registrar o resultado na entrega da etapa).**
  1. Em `saleFiscalState` (`sale-fiscal-state.ts`), devolver `coveredItemIds` vazio. Esperado: o teste C1 FALHA.
  2. Na emissão, gravar `previousEmissionId: null`. Esperado: o teste C1 FALHA na última asserção.
  3. Na emissão, trocar o ambiente do snapshot pelo `nfse_environment` atual da empresa. Esperado: o teste C2 FALHA.

  Restaurar o código e rodar de novo, esperando PASS.
- [ ] **Step 6:** deixar no working tree (sem commit).

### Task 8: Worker de emissão usa o ambiente da DPS (RF-03 e RF-04)

**Files:**
- Modify: `backend/src/fiscal/nfse-processor.service.ts`
- Modify: `backend/tests/nfse-fixtures.ts` (`officialNfseResponse` com a opção `tpAmb`)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Fixture.** Em `officialNfseResponse`:
  - o tipo de `opts` ganha `tpAmb?: '1' | '2'`;
  - logo depois de `let dps = …`, acrescentar ``if (opts.tpAmb) dps = dps.replace(/<tpAmb>[12]<\/tpAmb>/, `<tpAmb>${opts.tpAmb}</tpAmb>`);``.

  A troca só altera o texto da DPS embutida. O `SignatureValue` continua igual, então o teste isola a checagem de `tpAmb`.
- [ ] **Step 2: Testes.** Importar `sefinStub`, `emitAndAuthorize`, `officialNfseResponse`, `PRODUCTION_BASE_URL` e `type SefinRequest`.
  ```ts
  describe('worker por ambiente (testes 1 e 3)', () => {
    it('envia ao endpoint de produção com tpAmb 1 e grava o documento em PRODUCTION', async () => {
      enableProduction();
      const world = await createWorld(db, 'PRODUCTION');
      const sale = await createConfirmedSale(db, world);
      const calls: SefinRequest[] = [];
      const { document, outcome } = await emitAndAuthorize(fiscalServices(db, world, sefinStub(calls)), world, sale.id);
      expect(outcome).toBe('DONE');
      expect(calls).toEqual([expect.objectContaining({ environment: 'PRODUCTION', method: 'POST', url: `${PRODUCTION_BASE_URL}/nfse` })]);
      expect(calls[0].xml).toContain('<tpAmb>1</tpAmb>');
      expect(document).toMatchObject({ environment: 'PRODUCTION', status: 'AUTHORIZED' });
    });
    it('retorno com tpAmb divergente não grava documento', async () => {
      enableProduction();
      const world = await createWorld(db, 'PRODUCTION');
      const sale = await createConfirmedSale(db, world);
      const calls: SefinRequest[] = [];
      const { dps, document } = await emitAndAuthorize(fiscalServices(db, world, sefinStub(calls, xml => officialNfseResponse(xml, { tpAmb: '2' }))), world, sale.id);
      expect(document).toBeUndefined();
      const [current] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.id, dps.id));
      expect(current.status).toBe('UNKNOWN');
      expect(current.lastError).toContain('ambiente');
    });
  });
  ```
- [ ] **Step 3: Rodar.** Esperado: FAIL. O 1º teste para em "Emissão em produção ainda não está implementada."
- [ ] **Step 4: Implementar.** Importar `NFSE_ENVIRONMENTS` e `environmentConfig` (junto com o `asNfseEnvironment` que já está importado) e `NFSE_MESSAGES`.
  - Apagar a linha `if (dps.environment !== 'HOMOLOGATION') throw new Error('Emissão em produção ainda não está implementada.');`. A constante `environment` já existe desde a Task 4.
  - Linha 61: a mensagem passa a ser `'Confirme o contrato e configure o perfil de assinatura do ambiente nacional.'`.
  - Trocar as linhas 70 e 71 (`this.client.configuration(environment);` e o `if` do `NFSE_HOMOLOGATION_ENABLED`) por:
    ```ts
    if (!environmentConfig(environment).available || process.env.NFSE_CONTRACT_CONFIRMED !== 'true') throw new Error(environment === 'PRODUCTION' ? NFSE_MESSAGES.PRODUCTION_UNAVAILABLE : 'Envio em homologação desabilitado no servidor.');
    ```
  - Evento SENDING: `` `Envio iniciado ao ambiente nacional de ${NFSE_ENVIRONMENTS[environment].label}.` ``.
  - Em `authorize` (a constante `environment` existe desde a Task 5):
    - linha 136: `value('tpAmb') !== '2'` vira `value('tpAmb') !== NFSE_ENVIRONMENTS[environment].tpAmb`;
    - linha 154: `environment: 'HOMOLOGATION'` vira `environment`;
    - linha 156: a mensagem passa a ser `` `NFS-e ${number} autorizada em ${NFSE_ENVIRONMENTS[environment].label}.` ``.
- [ ] **Step 5: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step 6:** deixar no working tree (sem commit).

### Task 9: Eventos e ações de documento usam o ambiente da nota (teste 2, teste 3 nos eventos e RF-10)

**Files:**
- Modify: `backend/src/fiscal/nfse-event-processor.service.ts`
- Modify: `backend/src/fiscal/nfse-document-actions.service.ts`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes.** Importar `HOMOLOGATION_BASE_URL`.
  ```ts
  describe('eventos por ambiente (testes 2 e 3)', () => {
    it('nota de homologação: cancelamento segue em homologação com a empresa em produção', async () => {
      enableProduction();
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const calls: SefinRequest[] = [];
      const services = fiscalServices(db, world, sefinStub(calls));
      const { document } = await emitAndAuthorize(services, world, sale.id);
      await addSeries(db, world, 'PRODUCTION');
      await setCompanyEnvironment(db, world, 'PRODUCTION');
      const event = await services.actions.requestCancellation(world.company, world.owner, document.id, randomUUID(), { reasonCode: '1', reasonText: 'Erro de digitação no valor' });
      expect(await services.events.process(world.company, event.id)).toBe('DONE');
      const sent = calls.at(-1)!;
      expect(sent).toMatchObject({ environment: 'HOMOLOGATION', method: 'POST', url: `${HOMOLOGATION_BASE_URL}/nfse/${document.accessKey}/eventos` });
      expect(sent.xml).toContain('<tpAmb>2</tpAmb>');
      const [cancelled] = await db.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.id, document.id));
      expect(cancelled.status).toBe('CANCELLED');
    });
    it('nota real: substituição liberada e cancelamento com tpAmb 1 no endpoint de produção (RF-10)', async () => {
      enableProduction();
      const world = await createWorld(db, 'PRODUCTION');
      const sale = await createConfirmedSale(db, world);
      const calls: SefinRequest[] = [];
      const services = fiscalServices(db, world, sefinStub(calls));
      const { document } = await emitAndAuthorize(services, world, sale.id);
      expect((await services.actions.openSubstitution(world.company, world.owner, document.id, { reasonCode: '01', reasonText: 'Correção de dados do tomador' })).documentId).toBe(document.id);
      await services.actions.discardSubstitution(world.company, world.owner, document.id);
      const event = await services.actions.requestCancellation(world.company, world.owner, document.id, randomUUID(), { reasonCode: '1', reasonText: 'Erro de digitação no valor' });
      expect(await services.events.process(world.company, event.id)).toBe('DONE');
      expect(calls.at(-1)).toMatchObject({ environment: 'PRODUCTION', url: `${PRODUCTION_BASE_URL}/nfse/${document.accessKey}/eventos` });
      expect(calls.at(-1)!.xml).toContain('<tpAmb>1</tpAmb>');
    });
  });
  ```
  O teste 2 da Spec, na parte de substituição, já está coberto pela Task 6 (prévia no ambiente original).
- [ ] **Step 2: Rodar.** Esperado: FAIL. O 1º teste falha em `requestCancellation` ou no processamento do evento por causa das checagens fixas; o 2º falha com "Substituição em produção ainda não está disponível."
- [ ] **Step 3: Processador de eventos.** Importar `NFSE_ENVIRONMENTS` e `environmentConfig` (junto com o `asNfseEnvironment` já importado) e `NFSE_MESSAGES`.
  - Linha 48: trocar o guarda de produção por `if (event.environment !== document.environment) throw new Error('O ambiente do pedido de cancelamento diverge do documento fiscal.');`.
  - Linha 61: `'Confirme o contrato e configure o perfil de assinatura do ambiente nacional.'`.
  - Linha 62: em `buildCancellationRequest`, `environment: 'HOMOLOGATION'` vira `environment`.
  - Trocar as linhas 69 e 70 por:
    ```ts
    if (!environmentConfig(environment).available || process.env.NFSE_CONTRACT_CONFIRMED !== 'true') throw new Error(environment === 'PRODUCTION' ? NFSE_MESSAGES.PRODUCTION_UNAVAILABLE : 'Envio em homologação desabilitado no servidor.');
    ```
  - Auditoria CANCEL_SENDING: `` `Pedido de cancelamento enviado ao ambiente nacional de ${NFSE_ENVIRONMENTS[environment].label}.` ``.
  - Em `register`:
    - linha 129: `environment: 'HOMOLOGATION'` vira `environment`;
    - linha 136: a mensagem passa a ser `` `NFS-e ${document.number} cancelada em ${NFSE_ENVIRONMENTS[environment].label}.` ``.
- [ ] **Step 4: Ações de documento.**
  - Apagar a linha 46 (`if (context.document.environment !== 'HOMOLOGATION') throw … 'Cancelamento em produção …'`) e a linha 66 (`… 'Substituição em produção …'`).
  - O evento já herda `environment: context.document.environment` (linha 52), sem mudança.
  - `UnprocessableEntityException` continua sendo usado nas linhas 70 e 72 e não sai do import.
- [ ] **Step 5: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step 6:** deixar no working tree (sem commit).

### Task 10: Prontidão e teste de conexão no ambiente da empresa (RF-01, RF-06 e RF-12)

**Files:**
- Modify: `backend/src/fiscal/nfse-readiness.service.ts`
- Modify: `backend/tests/nfse-fixtures.ts` (`readiness` em `fiscalServices`)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Fixture.**
  - Importar `NfseReadinessService` de `../src/fiscal/nfse-readiness.service.js`.
  - Em `fiscalServices`, acrescentar `const readiness = new NfseReadinessService(database, certificates as never, national);` e incluir `readiness` no objeto retornado.
- [ ] **Step 2: Testes.**
  ```ts
  describe('prontidão por ambiente (teste 4 e RF-12)', () => {
    it('produção sem série: "Série não encontrada" na prontidão e no teste de conexão', async () => {
      enableProduction();
      const world = await createWorld(db);
      await setCompanyEnvironment(db, world, 'PRODUCTION');
      const services = fiscalServices(db, world);
      const result = await services.readiness.check(world.company, world.owner);
      expect(result.environment).toBe('PRODUCTION');
      expect(result.checks).toContainEqual(expect.objectContaining({ code: 'SERIES', status: 'ERROR', message: NFSE_MESSAGES.SERIES_NOT_FOUND }));
      expect(result.checks).toContainEqual(expect.objectContaining({ code: 'ENVIRONMENT', label: 'Nota real habilitada', status: 'OK' }));
      const error = await services.readiness.connection(world.company, world.owner).catch((e: UnprocessableEntityException) => e);
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect((error as UnprocessableEntityException).getResponse()).toMatchObject({ code: 'SERIES_NOT_FOUND', message: NFSE_MESSAGES.SERIES_NOT_FOUND });
    });
    it('nota real indisponível aparece na prontidão', async () => {
      withoutProductionPackage();
      const world = await createWorld(db, 'PRODUCTION');
      const result = await fiscalServices(db, world).readiness.check(world.company, world.owner);
      expect(result.checks).toContainEqual(expect.objectContaining({ code: 'ENVIRONMENT', label: 'Nota real habilitada', status: 'ERROR', message: NFSE_MESSAGES.PRODUCTION_UNAVAILABLE }));
      expect(result.ready).toBe(false);
    });
    it('teste de conexão consulta o endpoint do ambiente da empresa', async () => {
      enableProduction();
      const world = await createWorld(db, 'PRODUCTION');
      const calls: SefinRequest[] = [];
      const services = fiscalServices(db, world, async request => { calls.push(request); return { status: 200, body: {} }; });
      expect((await services.readiness.connection(world.company, world.owner)).outcome).toBe('ACCEPTED');
      expect(calls[0]).toMatchObject({ environment: 'PRODUCTION', method: 'GET' });
      expect(calls[0].url.startsWith(`${PRODUCTION_BASE_URL}/dps/`)).toBe(true);
    });
  });
  ```
- [ ] **Step 3: Rodar.** Esperado: FAIL. Hoje a prontidão marca ENVIRONMENT=ERROR fixo e `connection` usa HOMOLOGATION.
- [ ] **Step 4: Implementar `check()`.** Importar `NFSE_ENVIRONMENTS`, `asNfseEnvironment` e `environmentConfig`, mais `NFSE_MESSAGES`. Substituir o bloco que começa no comentário "O Tipo de emissão da empresa define o ambiente conferido" e vai até a linha do `add('SERIES', …)`, inclusive:
  ```ts
  // O Tipo de emissão da empresa define o ambiente conferido.
  const environment = asNfseEnvironment(company.nfseEnvironment);
  const environmentName = NFSE_ENVIRONMENTS[environment].label;
  if (environment === 'PRODUCTION') {
    environmentConfig('PRODUCTION').available
      ? add('ENVIRONMENT', 'Nota real habilitada', 'OK', 'A emissão de nota real está habilitada no servidor.')
      : add('ENVIRONMENT', 'Nota real habilitada', 'ERROR', NFSE_MESSAGES.PRODUCTION_UNAVAILABLE);
  }
  const compatible = await this.compatibleSeries(companyId, company.taxId, company.cityIbgeCode, environment);
  const selected = this.selectSeries(compatible);
  selected ? add('SERIES', `Série de ${environmentName}`, 'OK', `Série ${selected.seriesNumber}, próximo número ${selected.nextNumber}.`)
    : add('SERIES', `Série de ${environmentName}`, 'ERROR', environment === 'PRODUCTION' && !compatible.length ? NFSE_MESSAGES.SERIES_NOT_FOUND
      : compatible.length ? `Defina uma única série padrão de ${environmentName} em Fiscal → Séries e numeração.` : `Cadastre uma série de ${environmentName} compatível com o CNPJ e o município da empresa (número de 1 a 49999).`);
  ```
  O tipo do parâmetro `environment` em `compatibleSeries` passa a ser `NfseEnvironment`, importando o tipo.
- [ ] **Step 5: Implementar `connection()`.** Trocar as linhas do `select` da empresa até o `throw` do `SERIES_REQUIRED`, e a chamada da linha 72:
  ```ts
  const [company] = await this.database.db.select({ taxId: companies.taxId, city: companies.cityIbgeCode, environment: companies.nfseEnvironment }).from(companies).where(eq(companies.id, companyId)).limit(1);
  const environment = asNfseEnvironment(company.environment);
  const compatible = await this.compatibleSeries(companyId, company.taxId, company.city, environment);
  const series = this.selectSeries(compatible);
  if (!series) throw new UnprocessableEntityException(environment === 'PRODUCTION' && !compatible.length
    ? { code: 'SERIES_NOT_FOUND', message: NFSE_MESSAGES.SERIES_NOT_FOUND }
    : { code: 'SERIES_REQUIRED', message: `Configure uma série padrão de ${NFSE_ENVIRONMENTS[environment].label} para fazer o teste de conexão.` });
  ```
  Na chamada: `this.client.call(environment, 'GET', probe, credential, undefined, undefined, true)`.
  - As mensagens REFUSED e 404 de `connection()` passam a usar os textos fixos na E4 (Task de transporte). Nesta task não mudam.
  - Sem pacote de produção, `configuration(env)` lança PRODUCTION_UNAVAILABLE, que cai no `catch`, e o resultado é `UNREACHABLE` com esse texto.
- [ ] **Step 6: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step 7: Conferir a etapa.** Rodar `grep -n "'HOMOLOGATION'" backend/src/fiscal/nfse-issuance.service.ts backend/src/fiscal/nfse-processor.service.ts backend/src/fiscal/nfse-event-processor.service.ts backend/src/fiscal/nfse-document-actions.service.ts`. Esperado: nenhum resultado.
- [ ] **Step 8:** deixar no working tree (sem commit).

### Decisões de plano da E2 (para o Revisor)
1. **Ambiente da substituição:** é resolvido na prévia a partir de `nfse_documents.environment` da nota substituída. `sale-fiscal-state.ts` não muda (D4), e o ambiente sai de uma consulta própria na prévia.
2. **`SERIES_NOT_FOUND`:** só com o ambiente PRODUCTION **e** nenhuma série compatível. Com várias séries compatíveis e sem uma padrão única, fica a mensagem atual de "Defina uma única série padrão…", conforme a Spec §7 ("sem série ativa e compatível").
3. **`PRODUCTION_UNAVAILABLE`:** fica em `emissionIssues` (configuração do servidor) e não nas `issues` do snapshot. Assim a regra fica num lugar só, e a prévia, a emissão (`canEmit`) e o worker a reconhecem. A prontidão usa o mesmo `environmentConfig`.
4. **Troca de ambiente entre prévia e emissão:** não ganhou checagem nova. O hash do snapshot (que inclui ambiente, série e `contractVersion`) já devolve 409 "Os dados fiscais ou a série mudaram. Gere outra prévia." O teste só caracteriza o comportamento.
5. **`NationalNfseClient` sai da emissão:** era usado só para o `configuration()`, agora substituído por `environmentConfig`. Mantê-lo deixaria uma dependência morta.
6. **`previousEmissionId`:** deixa de filtrar por ambiente, coerente com a D4 (a cadeia da venda não separa ambientes).
7. **Prévias antigas com `environment` nulo:** são tratadas como HOMOLOGATION só para calcular `emissionIssues`. Elas já não podem ser emitidas por erro de série.

---

## Etapa E3: trava da empresa (D8) e `companyLocked`

**Critérios de aceite:**
- O teste 8 da Spec passa por inteiro:
  - uma DPS ou um cancelamento pendente em outra venda bloqueia emissão, abertura de substituição e emissão da substituta;
  - a pendência só em homologação bloqueia a produção;
  - com `Promise.all`, exatamente uma reserva;
  - uma emissão com 2 grupos processa as duas DPS;
  - o cancelamento é aceito mesmo com pendência;
  - a trava é liberada depois de AUTHORIZED ou REJECTED.
- A prévia mostra "Nota travada, aguarde." (RF-09).
- `GET /sales/:id/nfse/state` devolve `companyLocked`.
- O typecheck fica limpo.

**Risco:** concorrência, com duas reservas simultâneas na mesma empresa ou deadlock entre emissão e ações de documento.

**Mitigação:**
- Ordem única de locks: empresa → venda → série/documento.
- `FOR NO KEY UPDATE` na emissão e `FOR SHARE` nas ações de documento. Os dois são compatíveis com o `KEY SHARE` que as FKs tomam ao inserir.
- Checagem de pendência na mesma transação.
- Teste com `Promise.all`.
- Conferido por grep que nenhum outro fluxo trava `companies` antes de `sales`: só `nfse-issuance.service.ts:45` trava a empresa.

### Task 11: Regra única da pendência fiscal da empresa

**Files:**
- Create: `backend/src/fiscal/company-fiscal-lock.ts`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste que falha.** Importar `seedCancellationEvent` das fixtures.
  ```ts
  import { companyHasPendingFiscalWork } from '../src/fiscal/company-fiscal-lock.js';
  describe('pendência fiscal da empresa (D8)', () => {
    it('conta DPS e evento sem destino em qualquer ambiente; destino decidido não conta', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      expect(await companyHasPendingFiscalWork(db, world.company)).toBe(false);
      const { document } = await seedEmission(db, world, sale, { dpsStatus: 'AUTHORIZED', number: 1 });
      expect(await companyHasPendingFiscalWork(db, world.company)).toBe(false);
      const event = await seedCancellationEvent(db, world, document!.id, 'PENDING');
      expect(await companyHasPendingFiscalWork(db, world.company)).toBe(true);
      await db.update(s.nfseDocumentEvents).set({ status: 'REJECTED' }).where(eq(s.nfseDocumentEvents.id, event.id));
      expect(await companyHasPendingFiscalWork(db, world.company)).toBe(false);
      const production = await addSeries(db, world, 'PRODUCTION');
      const other = await createConfirmedSale(db, world);
      const pending = await seedEmission(db, world, other, { dpsStatus: 'UNKNOWN', number: 1, series: production });
      expect(await companyHasPendingFiscalWork(db, world.company)).toBe(true);
      expect(await companyHasPendingFiscalWork(db, world.otherCompany)).toBe(false);
      await db.update(s.nfseDps).set({ status: 'REJECTED' }).where(eq(s.nfseDps.id, pending.dps.id));
      expect(await companyHasPendingFiscalWork(db, world.company)).toBe(false);
    });
  });
  ```
- [ ] **Step 2: Rodar.** `npm run test -w backend -- nfse-production`. Esperado: FAIL, porque o módulo não existe.
- [ ] **Step 3: Implementar** `company-fiscal-lock.ts`. Os conjuntos de status são os mesmos de `sale-fiscal-state.ts`, que é importado e não muda:
  ```ts
  import { ConflictException } from '@nestjs/common';
  import { and, eq, inArray } from 'drizzle-orm';
  import { nfseDocumentEvents, nfseDps } from '@gestaonf/database/schema';
  import type { DatabaseService } from '../database/database.module.js';
  import { NFSE_MESSAGES } from './nfse-messages.js';
  import { DPS_IN_PROGRESS, EVENT_IN_PROGRESS } from './sale-fiscal-state.js';

  type Db = DatabaseService['db'] | Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

  /**
   * D8: a empresa tem DPS ou evento fiscal sem destino decidido, em qualquer ambiente. Enquanto houver, nova emissão e substituição
   * esperam. Só decide dentro da transação que travou a linha da empresa (nfse-issuance / nfse-document-actions); fora dela é indicativo.
   */
  export async function companyHasPendingFiscalWork(db: Db, companyId: string) {
    const [dps] = await db.select({ id: nfseDps.id }).from(nfseDps).where(and(eq(nfseDps.companyId, companyId), inArray(nfseDps.status, [...DPS_IN_PROGRESS]))).limit(1);
    if (dps) return true;
    const [event] = await db.select({ id: nfseDocumentEvents.id }).from(nfseDocumentEvents).where(and(eq(nfseDocumentEvents.companyId, companyId), inArray(nfseDocumentEvents.status, [...EVENT_IN_PROGRESS]))).limit(1);
    return !!event;
  }

  export const companyLockedError = () => new ConflictException({ code: 'NFSE_COMPANY_LOCKED', message: NFSE_MESSAGES.NFSE_COMPANY_LOCKED });

  export async function assertCompanyUnlocked(db: Db, companyId: string) {
    if (await companyHasPendingFiscalWork(db, companyId)) throw companyLockedError();
  }
  ```
- [ ] **Step 4: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step 5:** deixar no working tree (sem commit).

### Task 12: Emissão serializada por empresa (RF-09)

**Files:**
- Modify: `backend/src/fiscal/nfse-issuance.service.ts`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes.**
  ```ts
  const lockedResponse = (error: unknown) => (error as ConflictException).getResponse();
  describe('trava da empresa na emissão (teste 8)', () => {
    it('DPS pendente na venda A bloqueia a emissão da venda B, também entre ambientes', async () => {
      enableProduction();
      const world = await createWorld(db, 'PRODUCTION');
      const homologation = await addSeries(db, world, 'HOMOLOGATION');
      const saleA = await createConfirmedSale(db, world);
      const saleB = await createConfirmedSale(db, world);
      await seedEmission(db, world, saleA, { dpsStatus: 'UNKNOWN', number: 1, series: homologation });
      const error = await previewAndEmit(fiscalServices(db, world), world, saleB.id).catch(e => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(lockedResponse(error)).toMatchObject({ code: 'NFSE_COMPANY_LOCKED', message: NFSE_MESSAGES.NFSE_COMPANY_LOCKED });
      expect(await db.select().from(s.nfseDps).where(eq(s.nfseDps.sourceSaleId, saleB.id))).toHaveLength(0);
    });
    it('cancelamento pendente em outra venda também bloqueia', async () => {
      const world = await createWorld(db);
      const saleA = await createConfirmedSale(db, world);
      const saleB = await createConfirmedSale(db, world);
      const { document } = await seedEmission(db, world, saleA, { dpsStatus: 'AUTHORIZED', number: 1 });
      await seedCancellationEvent(db, world, document!.id, 'READY');
      const error = await previewAndEmit(fiscalServices(db, world), world, saleB.id).catch(e => e);
      expect(lockedResponse(error)).toMatchObject({ code: 'NFSE_COMPANY_LOCKED' });
    });
    it('duas emissões simultâneas em vendas diferentes: exatamente uma reserva', async () => {
      const world = await createWorld(db);
      const sales = [await createConfirmedSale(db, world), await createConfirmedSale(db, world)];
      const services = fiscalServices(db, world);
      const previews = await Promise.all(sales.map(sale => services.previews.create(world.company, world.owner, sale.id, randomUUID(), {})));
      expect(previews.every(preview => preview.canEmit)).toBe(true);
      const results = await Promise.allSettled(previews.map((preview, i) => services.issuance.emit(world.company, world.owner, sales[i].id, preview.id, randomUUID())));
      expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')!;
      expect(lockedResponse(rejected.reason)).toMatchObject({ code: 'NFSE_COMPANY_LOCKED' });
      expect(await db.select().from(s.nfseDps).where(eq(s.nfseDps.companyId, world.company))).toHaveLength(1);
    });
    it('solicitação com 2 grupos processa as 2 DPS (o worker não passa pela trava)', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world, [{ serviceId: world.service.id, amount: '100.00' }, { serviceId: world.secondService.id, amount: '50.00' }]);
      const calls: SefinRequest[] = [];
      const services = fiscalServices(db, world, sefinStub(calls));
      const emission = await previewAndEmit(services, world, sale.id);
      const rows = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id)).orderBy(s.nfseDps.dpsNumber);
      expect(rows).toHaveLength(2);
      for (const row of rows) expect(await services.processor.process(world.company, row.id)).toBe('DONE');
      expect(await db.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.companyId, world.company))).toHaveLength(2);
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado:
  - FAIL nos três primeiros. Sem a trava, a venda B emite, e na concorrência o perdedor cai em "A série mudou" sem o código `NFSE_COMPANY_LOCKED`.
  - O quarto deve passar, como caracterização.
- [ ] **Step 3: Implementar.**
  - Importar `assertCompanyUnlocked, companyHasPendingFiscalWork, companyLockedError` de `./company-fiscal-lock.js`.
  - Em `emit`, logo depois de `assertCanEmit(await saleFiscalState(this.database.db, companyId, saleId), preview.groups);`, acrescentar:
    ```ts
    // Indicativo, antes do trabalho caro; quem decide é a checagem dentro da transação abaixo.
    await assertCompanyUnlocked(this.database.db, companyId);
    ```
  - Na transação, substituir as linhas do lock da empresa (`.for('share')`) e do comentário seguinte, e mover o bloco `sameKey` para antes do lock da venda:
    ```ts
    // D8: trava exclusiva da empresa. Serializa as emissões da empresa; quem chega depois enxerga a pendência criada pela primeira.
    // Ordem dos locks: empresa → venda → série. Nenhum HTTP ou assinatura roda nesta transação.
    await tx.select({ id: companies.id }).from(companies).where(eq(companies.id, companyId)).for('no key update');
    const [sameKey] = await tx.select().from(nfseEmissionRequests).where(and(eq(nfseEmissionRequests.companyId, companyId), eq(nfseEmissionRequests.requestKey, key))).limit(1);
    if (sameKey) {
      if (sameKey.requestHash !== requestHash) throw new ConflictException('Chave idempotente incompatível.');
      return sameKey.id;
    }
    if (await companyHasPendingFiscalWork(tx, companyId)) throw companyLockedError();
    const [sale] = await tx.select().from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, saleId))).for('update').limit(1);
    if (!sale || sale.version !== preview.saleVersion || sale.status !== 'CONFIRMED') throw new ConflictException('A venda mudou. Gere outra prévia.');
    ```
    Apagar o bloco `sameKey` original, que ficava depois do lock da venda. O resto da transação não muda.
- [ ] **Step 4: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step C1 (complemento, achado da revisão da E3): concorrência entre séries diferentes da mesma empresa (D8, teste 8).**
  - O teste de série única não prova a D8: o `FOR UPDATE` e a versão da série já impedem a segunda reserva. Com duas séries que não disputam linha nenhuma, só o lock exclusivo da empresa (`nfse-issuance.service.ts:52`, `for('no key update')`) serializa as emissões.
  - No `describe` da trava da empresa, depois de `duas emissões simultâneas em vendas diferentes: exatamente uma reserva`:
  ```ts
  it('séries diferentes (substituta em homologação × nova emissão em produção) em paralelo: só a trava da empresa garante uma reserva', async () => {
    enableProduction();
    // Repetido: a disputa depende da intercalação; com o lock da empresa enfraquecido, cada rodada tende a reservar duas.
    for (let round = 0; round < 3; round++) {
      const world = await createWorld(db);
      const [saleA, saleB] = [await createConfirmedSale(db, world), await createConfirmedSale(db, world)];
      const services = fiscalServices(db, world, sefinStub([]));
      const { document } = await emitAndAuthorize(services, world, saleA.id);
      await services.actions.openSubstitution(world.company, world.owner, document!.id, { reasonCode: '01', reasonText: 'Correção de dados do tomador' });
      await addSeries(db, world, 'PRODUCTION');
      await setCompanyEnvironment(db, world, 'PRODUCTION');
      const previewA = await services.previews.create(world.company, world.owner, saleA.id, randomUUID(), {});
      const previewB = await services.previews.create(world.company, world.owner, saleB.id, randomUUID(), {});
      // Pré-condição: as duas emissões são possíveis e usam séries (e ambientes) diferentes.
      expect([previewA.environment, previewB.environment, previewA.canEmit, previewB.canEmit]).toEqual(['HOMOLOGATION', 'PRODUCTION', true, true]);
      expect(previewA.series?.id).not.toBe(previewB.series?.id);
      const results = await Promise.allSettled([
        services.issuance.emit(world.company, world.owner, saleA.id, previewA.id, randomUUID()),
        services.issuance.emit(world.company, world.owner, saleB.id, previewB.id, randomUUID()),
      ]);
      expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')!;
      expect(lockedResponse(rejected.reason)).toMatchObject({ code: 'NFSE_COMPANY_LOCKED', message: NFSE_MESSAGES.NFSE_COMPANY_LOCKED });
      const reserved = await db.select().from(s.nfseDps).where(and(eq(s.nfseDps.companyId, world.company), eq(s.nfseDps.status, 'RESERVED')));
      expect(reserved).toHaveLength(1);
    }
  });
  ```
  - Se `and` ainda não estiver no import de `drizzle-orm`, acrescentá-lo. A Task 7, Step C1, já o inclui.
- [ ] **Step C2:** rodar `npm run test -w @gestaonf/api -- nfse-production` e `npm run typecheck -w @gestaonf/api`. Esperado: PASS e saída limpa.
- [ ] **Step C3: prova de mutação.** É manual e deve ser desfeita em seguida. Registrar o resultado na entrega da etapa.
  1. Em `nfse-issuance.service.ts:52`, trocar `.for('no key update')` por `.for('share')`.
  2. Rodar a suíte. Esperado: o teste C1 FALHA, com duas emissões aceitas ou duas DPS `RESERVED`. O teste antigo, de série única, pode continuar verde.
  3. Restaurar `.for('no key update')` e rodar de novo. Esperado: PASS.
- [ ] **Step 5:** deixar no working tree (sem commit).

### Task 13: Ações de documento entram na ordem de locks; substituição respeita a trava

**Files:**
- Modify: `backend/src/fiscal/nfse-document-actions.service.ts`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes.**
  ```ts
  describe('trava da empresa nas ações de documento (teste 8)', () => {
    it('pendência em outra venda bloqueia a emissão da substituta e a abertura de substituição', async () => {
      const world = await createWorld(db);
      const saleA = await createConfirmedSale(db, world);
      const saleB = await createConfirmedSale(db, world);
      const { document } = await seedEmission(db, world, saleB, { dpsStatus: 'AUTHORIZED', number: 1 });
      const services = fiscalServices(db, world);
      await services.actions.openSubstitution(world.company, world.owner, document!.id, { reasonCode: '01', reasonText: 'Correção de dados do tomador' });
      await seedEmission(db, world, saleA, { dpsStatus: 'RESERVED', number: 2 });
      expect(lockedResponse(await previewAndEmit(services, world, saleB.id).catch(e => e))).toMatchObject({ code: 'NFSE_COMPANY_LOCKED' });
      await services.actions.discardSubstitution(world.company, world.owner, document!.id); // desistir não é bloqueado
      const error = await services.actions.openSubstitution(world.company, world.owner, document!.id, { reasonCode: '01', reasonText: 'Correção de dados do tomador' }).catch(e => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(lockedResponse(error)).toMatchObject({ code: 'NFSE_COMPANY_LOCKED', message: NFSE_MESSAGES.NFSE_COMPANY_LOCKED });
    });
    it('pedido de cancelamento é aceito com pendência em outra venda (D8)', async () => {
      const world = await createWorld(db);
      const saleA = await createConfirmedSale(db, world);
      const saleB = await createConfirmedSale(db, world);
      const { document } = await seedEmission(db, world, saleB, { dpsStatus: 'AUTHORIZED', number: 1 });
      await seedEmission(db, world, saleA, { dpsStatus: 'RESERVED', number: 2 });
      const event = await fiscalServices(db, world).actions.requestCancellation(world.company, world.owner, document!.id, randomUUID(), { reasonCode: '1', reasonText: 'Erro de digitação no valor' });
      expect(event.status).toBe('PENDING');
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado:
  - FAIL no 1º teste, na abertura da substituição, que hoje não consulta a trava. A emissão da substituta já é bloqueada pela Task 12.
  - O 2º deve passar, como caracterização da D8 (cancelamento não bloqueado).
- [ ] **Step 3: Implementar.**
  - Importar `companies` de `@gestaonf/database/schema` e `companyHasPendingFiscalWork, companyLockedError` de `./company-fiscal-lock.js`.
  - Em `lockDocument`, antes do `select` da venda com `.for('update')`, acrescentar:
    ```ts
    // Ordem dos locks: empresa → venda → documento. FOR SHARE não bloqueia outras ações de documento, mas se serializa com a emissão
    // (FOR NO KEY UPDATE): um cancelamento recém-criado sempre é visto pela checagem de pendência da emissão.
    await tx.select({ id: companies.id }).from(companies).where(eq(companies.id, companyId)).for('share');
    ```
  - Em `openSubstitution`, logo depois de `const context = await this.lockDocument(tx, companyId, documentId);`:
    ```ts
    if (await companyHasPendingFiscalWork(tx, companyId)) throw companyLockedError();
    ```
  - `requestCancellation` e `discardSubstitution` não ganham checagem: a D8 não bloqueia cancelamento nem desistência. A regra da mesma venda (D13, linha 48) continua igual.
- [ ] **Step 4: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step 5:** deixar no working tree (sem commit).

### Task 14: Indicação da trava na prévia e no estado da venda (RF-09)

**Files:**
- Modify: `backend/src/fiscal/nfse-preview.service.ts` (`emissionIssues`)
- Modify: `backend/src/fiscal/nfse-issuance.service.ts` (`state`)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste.**
  ```ts
  describe('indicação da trava (teste 8)', () => {
    it('mostra "Nota travada, aguarde." enquanto houver pendência e libera quando ela se resolve', async () => {
      const world = await createWorld(db);
      const saleA = await createConfirmedSale(db, world);
      const saleB = await createConfirmedSale(db, world);
      const services = fiscalServices(db, world);
      const { dps } = await seedEmission(db, world, saleA, { dpsStatus: 'READY', number: 1 });
      const locked = await services.previews.create(world.company, world.owner, saleB.id, randomUUID(), {});
      expect(locked.emissionIssues).toContainEqual(expect.objectContaining({ code: 'NFSE_COMPANY_LOCKED', message: NFSE_MESSAGES.NFSE_COMPANY_LOCKED }));
      expect(locked.canEmit).toBe(false);
      expect((await services.issuance.state(world.company, saleB.id)).companyLocked).toBe(true);
      for (const status of ['AUTHORIZED', 'REJECTED'] as const) {
        await db.update(s.nfseDps).set({ status }).where(eq(s.nfseDps.id, dps.id));
        expect((await services.issuance.state(world.company, saleB.id)).companyLocked).toBe(false);
      }
      const emission = await previewAndEmit(services, world, saleB.id);
      expect(emission.status).toBe('PROCESSING');
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado: FAIL, porque não há o issue nem o campo `companyLocked`.
- [ ] **Step 3: Prévia.**
  - Importar `companyHasPendingFiscalWork` de `./company-fiscal-lock.js`.
  - Em `emissionIssues`, depois do bloco de URL e antes do bloco do certificado:
    ```ts
    // Calculada a cada leitura da prévia (não fica no snapshot): a trava some assim que a pendência se resolve.
    if (await companyHasPendingFiscalWork(this.database.db, companyId)) add('NFSE_COMPANY_LOCKED', NFSE_MESSAGES.NFSE_COMPANY_LOCKED);
    ```
    `add` grava `severity: 'ERROR'` e `target: 'integration'`. Com isso `canEmit` fica falso enquanto houver pendência.
  - Não incluir o mesmo check em `build()`: o resultado de `build` é usado na comparação de hash da emissão e em `discardSubstitution`, e a trava não é dado fiscal.
- [ ] **Step 4: Estado da venda.** Em `NfseIssuanceService.state`, acrescentar ao objeto retornado `companyLocked: await companyHasPendingFiscalWork(this.database.db, companyId),`, logo depois de `inProgress`. A ordem da `emit` continua: a pré-checagem 409 da Task 12 vem antes da checagem de `canEmit`, então quem tenta emitir com a trava ativa recebe 409 `NFSE_COMPANY_LOCKED`, e não 422.
- [ ] **Step 5: Rodar.** Executar a suíte (esperado: PASS, incluindo as Tasks 12 e 13) e o typecheck (esperado: limpo).
- [ ] **Step 6:** deixar no working tree (sem commit).

### Decisões de plano da E3 (para o Revisor)
1. **Status da pendência:** `company-fiscal-lock.ts` reusa `DPS_IN_PROGRESS` e `EVENT_IN_PROGRESS` de `sale-fiscal-state.ts`, sem alterar esse arquivo (D4). Assim a definição de "em andamento" fica num lugar só.
2. **A trava da prévia fica em `emissionIssues`, não no snapshot.** Ela é calculada a cada leitura, some na hora em que a pendência se resolve, não entra no hash e não interfere em `discardSubstitution`. Continua satisfazendo o RF-09: a prévia mostra o texto como erro.
3. **Ordem na transação de emissão:** empresa → `sameKey` → pendência → venda → série. O `sameKey` vem antes da pendência para preservar a idempotência, porque a repetição da mesma chave não pode virar "Nota travada". A sequência empresa → pendência → venda da Spec §6.1 é mantida.
4. **Pré-checagem fora da transação (409) antes de `canEmit`:** garante 409 `NFSE_COMPANY_LOCKED`, e não 422, quando a trava está ativa. A decisão final é sempre a checagem dentro da transação.
5. **Sem teste de tempo para o `FOR SHARE` em `lockDocument`.** O cancelamento concorrente com uma emissão em outra venda pode terminar dos dois jeitos, ambos legítimos. A garantia está na ordem dos locks e na visibilidade depois do commit. O teste com `Promise.all` cobre a invariante crítica, que é uma reserva só por empresa.
6. **Índices parciais da 0069 (E5):** atendem exatamente os predicados de `companyHasPendingFiscalWork` (`company_id` + `status IN (...)`). A E3 funciona sem eles; os índices só trazem desempenho.

---

## Etapa E4: transporte e RETRY, descarte automático (D14), titularidade no E0014, prazos E0822 e E0050

**Critérios de aceite:**
- Os testes 5 e 11 da Spec passam, junto com os testes de transporte.
- RF-07, RF-10 (textos de prazo), RF-11 e RF-17 atendidos.
- Nenhuma DPS com indício de envio é descartada.
- Tentativas marcadas com `notSent` não impedem o descarte.
- O typecheck fica limpo.

**Risco (alta criticidade):** nota real perdida ou duplicada. Isso acontece se o descarte pegar uma DPS que chegou à SEFIN, ou se uma nota alheia for gravada como nossa.

**Mitigações:**
- O descarte acontece só numa transação com `FOR UPDATE` e pré-condições rígidas: status RESERVED/READY, `sent_at` nulo e nenhuma tentativa SEND em STARTED/UNCERTAIN.
- A transição para SENDING é condicionada ao lease, então o descarte concorrente faz o envio falhar com segurança.
- A titularidade é conferida pelo `SignatureValue` antes de autorizar.
- A classificação de transporte é uma função pura testada, mais dois testes de rede locais.
- A recusa TLS 1.3 por certificado do cliente fica [I]. Ela é confirmada no ensaio de ativação (passo 7, registrado em `docs/operations/nfse-producao.md` na E7).

### Task 15: Classificação de transporte e códigos de erro no cliente (Spec §7.2)

**Files:**
- Modify: `backend/src/fiscal/nfse-national.client.ts`
- Modify: `backend/tests/nfse-fixtures.ts` (`testPfx`)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Fixture.** Acrescentar em `nfse-fixtures.ts`, depois de `testCredential`:
  ```ts
  /** PFX do certificado de teste, no mesmo formato usado em tests/certificate-pfx.test.ts. */
  export function testPfx() {
    const { key, cert } = testCredential();
    const asn1 = forge.pkcs12.toPkcs12Asn1(forge.pki.privateKeyFromPem(key), [forge.pki.certificateFromPem(cert)], 'teste', { algorithm: 'aes256' });
    return { pfx: Buffer.from(forge.asn1.toDer(asn1).getBytes(), 'binary'), passphrase: 'teste' };
  }
  ```
- [ ] **Step 2: Testes que falham.**
  ```ts
  import { createServer } from 'node:https';
  import { createServer as createTcpServer } from 'node:net';
  import { NationalTransportError, classifyTransportFailure, nationalErrorCodes, transmit } from '../src/fiscal/nfse-national.client.js';
  describe('classificação de transporte (Spec §7.2)', () => {
    it('antes do secureConnect nada foi enviado; depois, só o alerta de certificado sem resposta', () => {
      const before = { secureConnected: false, responseStarted: false };
      const after = { secureConnected: true, responseStarted: false };
      expect(classifyTransportFailure('ECONNREFUSED', before)).toEqual({ kind: 'CONNECTION', notSent: true });
      expect(classifyTransportFailure('ERR_SSL_SSLV3_ALERT_BAD_CERTIFICATE', before)).toEqual({ kind: 'CERTIFICATE', notSent: true });
      expect(classifyTransportFailure('ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED', after)).toEqual({ kind: 'CERTIFICATE', notSent: true });
      expect(classifyTransportFailure('ERR_SSL_SSLV3_ALERT_CERTIFICATE_UNKNOWN', { secureConnected: true, responseStarted: true })).toEqual({ kind: 'UNCERTAIN', notSent: false });
      expect(classifyTransportFailure('ECONNRESET', after)).toEqual({ kind: 'UNCERTAIN', notSent: false });
      expect(classifyTransportFailure(undefined, before)).toEqual({ kind: 'CONNECTION', notSent: true });
    });
    it('porta fechada: CONNECTION sem envio, com o texto fixo', async () => {
      const probe = createTcpServer();
      await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
      const { port } = probe.address() as { port: number };
      await new Promise<void>(resolve => probe.close(() => resolve()));
      const error = await transmit(new URL(`https://127.0.0.1:${port}/nfse`), 'GET', testPfx()).catch(e => e);
      expect(error).toBeInstanceOf(NationalTransportError);
      expect(error).toMatchObject({ kind: 'CONNECTION', notSent: true, message: NFSE_MESSAGES.SEFIN_CONNECTION });
    });
    it('certificado do servidor não confiável: CONNECTION sem envio', async () => {
      const { key, cert } = testCredential();
      const server = createServer({ key, cert }, (_req, res) => res.end('{}'));
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
      try {
        const { port } = server.address() as { port: number };
        const error = await transmit(new URL(`https://127.0.0.1:${port}/nfse`), 'GET', testPfx()).catch(e => e);
        expect(error).toMatchObject({ kind: 'CONNECTION', notSent: true });
      } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
    });
    it('extrai os códigos de rejeição da SEFIN', () => {
      expect(nationalErrorCodes({ erros: [{ codigo: 'E0014', descricao: 'DPS já existe' }] })).toEqual(['E0014']);
      expect(nationalErrorCodes({ Erro: { Codigo: 'e0822' } })).toEqual(['E0822']);
      expect(nationalErrorCodes({ erros: ['E0050 - prazo de substituição'] })).toEqual(['E0050']);
      expect(nationalErrorCodes({})).toEqual([]);
    });
  });
  ```
  Importar `testPfx` e `testCredential` das fixtures.
- [ ] **Step 3: Rodar.** `npm run test -w backend -- nfse-production`. Esperado: FAIL, porque as exportações não existem.
- [ ] **Step 4: Implementar o erro e o classificador.** Trocar `export class NationalTransportError extends Error {}` por:
  ```ts
  export type TransportFailureKind = 'CONNECTION' | 'CERTIFICATE' | 'UNCERTAIN';
  export class NationalTransportError extends Error {
    constructor(message: string, readonly kind: TransportFailureKind = 'UNCERTAIN', readonly notSent = false) { super(message); }
  }

  // Alertas TLS com que o servidor recusa o certificado do cliente (Spec §7.2).
  const CLIENT_CERTIFICATE_ALERTS = new Set(['ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED', 'ERR_SSL_SSLV3_ALERT_BAD_CERTIFICATE', 'ERR_SSL_SSLV3_ALERT_CERTIFICATE_UNKNOWN']);

  /**
   * Antes do secureConnect nada saiu do processo. Depois dele, só o alerta de certificado do cliente sem nenhum byte de resposta prova
   * que a SEFIN não processou (no TLS 1.3 a verificação do certificado do cliente acontece após o handshake). O resto é incerto.
   */
  export function classifyTransportFailure(code: string | undefined, phase: { secureConnected: boolean; responseStarted: boolean }): { kind: TransportFailureKind; notSent: boolean } {
    const certificate = !!code && CLIENT_CERTIFICATE_ALERTS.has(code);
    if (!phase.secureConnected) return { kind: certificate ? 'CERTIFICATE' : 'CONNECTION', notSent: true };
    if (certificate && !phase.responseStarted) return { kind: 'CERTIFICATE', notSent: true };
    return { kind: 'UNCERTAIN', notSent: false };
  }
  ```
- [ ] **Step 5: Extrair `transmit` de `call`.** O corpo atual da `Promise` dentro de `call` vira a função de módulo `transmit`, exportada para os testes de rede. `call` passa a validar o ambiente e delegar:
  ```ts
  /** Uma requisição HTTPS mTLS à URL já validada. Toda falha sai como NationalTransportError classificada (Spec §7.2). */
  export function transmit(url: URL, method: 'GET' | 'POST', credential: { pfx: Buffer; passphrase: string }, xml?: string, bodyField = 'dpsXmlGZipB64'): Promise<{ status: number; body: Record<string, unknown> }> {
    const body = xml ? Buffer.from(JSON.stringify({ [bodyField]: gzipSync(Buffer.from(xml, 'utf8')).toString('base64') })) : undefined;
    const phase = { secureConnected: false, responseStarted: false };
    return new Promise((resolve, reject) => {
      const req = request(url, { method, pfx: credential.pfx, passphrase: credential.passphrase, minVersion: 'TLSv1.2', rejectUnauthorized: true, agent: false,
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json', 'Content-Length': body.length } : {}) } }, response => {
        phase.responseStarted = true;
        // ...o handler de resposta atual, sem mudanças (limite de 3 MB, aborted, error, end com JSON.parse)
      });
      req.on('socket', socket => socket.once('secureConnect', () => { phase.secureConnected = true; }));
      const timer = setTimeout(() => req.destroy(new NationalTransportError('A comunicação fiscal excedeu o prazo. O resultado será consultado.')), 45000);
      req.setTimeout(10000, () => req.destroy(new NationalTransportError('A conexão fiscal excedeu o prazo.')));
      req.on('error', error => {
        clearTimeout(timer);
        const { kind, notSent } = classifyTransportFailure((error as NodeJS.ErrnoException).code, phase);
        const message = kind === 'CERTIFICATE' ? NFSE_MESSAGES.SEFIN_CERTIFICATE : kind === 'CONNECTION' ? NFSE_MESSAGES.SEFIN_CONNECTION
          : error instanceof NationalTransportError ? error.message : 'Falha na conexão com o ambiente nacional.';
        reject(new NationalTransportError(message, kind, notSent));
      });
      if (body) req.write(body);
      req.end();
    });
  }
  ```
  - No handler de `end`, o `reject` de JSON inválido continua `new NationalTransportError('O ambiente nacional retornou uma resposta…')`. Os valores padrão (`UNCERTAIN`, `false`) estão corretos ali, porque a resposta já começou.
  - Em `call`, depois da checagem de ambiente da Task 4: `` return transmit(new URL(`${this.configuration(environment)}${path}`), method, credential, xml, bodyField); ``. Apagar de `call` a montagem de `body` e a `Promise`, que agora estão em `transmit`.
- [ ] **Step 6: `nationalErrorCodes`.** Acrescentar depois de `nationalErrors`:
  ```ts
  /** Códigos das rejeições (ex.: E0014), em maiúsculas, para decidir o fluxo; o texto mostrado continua vindo de nationalErrors. */
  export function nationalErrorCodes(body: Record<string, unknown>): string[] {
    const raw = field(body, 'erros', 'erro', 'errors', 'error');
    const list = Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw];
    return list.flatMap(item => {
      if (typeof item === 'string') return /^\s*(E\d{4})\b/i.exec(item)?.[1].toUpperCase() ?? [];
      if (!item || typeof item !== 'object') return [];
      const code = text(field(item as Record<string, unknown>, 'codigo', 'code', 'cod'));
      return code ? [code.toUpperCase()] : [];
    });
  }
  ```
- [ ] **Step 7: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step 8:** deixar no working tree (sem commit).

### Task 16: `discardUnsentDps` e suas pré-condições (D14, teste 11)

**Files:**
- Modify: `backend/src/fiscal/nfse-processor.service.ts`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes que falham.**
  ```ts
  describe('descarte de DPS nunca enviada (D14, teste 11)', () => {
    it('descarta: REJECTED, evento DISCARDED, outbox encerrada, trava liberada e nova emissão com o número seguinte', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const services = fiscalServices(db, world);
      const emission = await previewAndEmit(services, world, sale.id);
      const [dps] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id));
      expect(await services.processor.discardUnsentDps(world.company, dps.id, 'Certificado ilegível.')).toBe(true);
      const [current] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.id, dps.id));
      expect(current).toMatchObject({ status: 'REJECTED', lastError: 'Certificado ilegível.' });
      expect(await db.select().from(s.nfseEvents).where(and(eq(s.nfseEvents.dpsId, dps.id), eq(s.nfseEvents.action, 'DISCARDED')))).toHaveLength(1);
      const [job] = await db.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.aggregateId, dps.id));
      expect(job.state).toBe('COMPLETED');
      expect(await companyHasPendingFiscalWork(db, world.company)).toBe(false);
      const next = await previewAndEmit(services, world, sale.id);
      const [again] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, next.id));
      expect(again.dpsNumber).toBe(dps.dpsNumber + 1n);
    });
    it('não descarta DPS com indício de envio; tentativa sem envio não impede', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const { processor } = fiscalServices(db, world);
      const seed = async (dpsStatus: 'READY' | 'SENDING' | 'UNKNOWN', number: number) => (await seedEmission(db, world, sale, { dpsStatus, number })).dps;
      const attempt = (dpsId: string, outcome: string) => db.insert(s.nfseTransmissionAttempts).values({ companyId: world.company, dpsId, operation: 'SEND', outcome });
      const sending = await seed('SENDING', 1);
      const unknown = await seed('UNKNOWN', 2);
      const sent = await seed('READY', 3);
      await db.update(s.nfseDps).set({ sentAt: new Date() }).where(eq(s.nfseDps.id, sent.id));
      const uncertain = await seed('READY', 4);
      await attempt(uncertain.id, 'UNCERTAIN');
      const started = await seed('READY', 5);
      await attempt(started.id, 'STARTED');
      for (const dps of [sending, unknown, sent, uncertain, started]) expect(await processor.discardUnsentDps(world.company, dps.id, 'x')).toBe(false);
      const notSent = await seed('READY', 6);
      await attempt(notSent.id, 'NOT_SENT');
      expect(await processor.discardUnsentDps(world.company, notSent.id, 'x')).toBe(true);
    });
  });
  ```
  Importar `and` de `drizzle-orm`.
- [ ] **Step 2: Rodar.** Esperado: FAIL, porque o método não existe.
- [ ] **Step 3: Implementar.** Em `NfseProcessorService`, logo depois de `process`:
  ```ts
  /**
   * D14: encerra como REJECTED uma DPS que comprovadamente nunca chegou à SEFIN, para não travar a empresa (D8). O número fica pulado.
   * Pré-condições na mesma transação, com a DPS travada: RESERVED/READY, sent_at nulo e nenhuma tentativa de envio incerta
   * (STARTED = interrompida no meio; UNCERTAIN = falha depois do secureConnect). Limpar o lease faz um processamento concorrente
   * falhar na transição para SENDING, que exige o próprio lease.
   */
  async discardUnsentDps(companyId: string, dpsId: string, reason: string): Promise<boolean> {
    return this.database.db.transaction(async tx => {
      const [dps] = await tx.select().from(nfseDps).where(and(eq(nfseDps.companyId, companyId), eq(nfseDps.id, dpsId))).for('update').limit(1);
      if (!dps || !['RESERVED', 'READY'].includes(dps.status) || dps.sentAt) return false;
      const [uncertain] = await tx.select({ id: nfseTransmissionAttempts.id }).from(nfseTransmissionAttempts)
        .where(and(eq(nfseTransmissionAttempts.companyId, companyId), eq(nfseTransmissionAttempts.dpsId, dpsId), eq(nfseTransmissionAttempts.operation, 'SEND'), inArray(nfseTransmissionAttempts.outcome, ['STARTED', 'UNCERTAIN']))).limit(1);
      if (uncertain) return false;
      await tx.update(nfseDps).set({ status: 'REJECTED', lastError: reason, leaseToken: null, leaseExpiresAt: null, nextActionAt: null, updatedAt: new Date() })
        .where(and(eq(nfseDps.companyId, companyId), eq(nfseDps.id, dpsId)));
      if (dps.emissionId) await tx.insert(nfseEvents).values({ companyId, emissionId: dps.emissionId, dpsId, action: 'DISCARDED', message: reason });
      await tx.update(integrationOutbox).set({ state: 'COMPLETED', completedAt: new Date() })
        .where(and(eq(integrationOutbox.topic, 'nfse.process'), eq(integrationOutbox.aggregateId, dpsId), inArray(integrationOutbox.state, ['PENDING', 'PUBLISHED', 'FAILED'])));
      return true;
    });
  }
  ```
  - O status da solicitação não precisa ser recalculado: `NfseIssuanceService.get` calcula o status a partir das DPS.
  - A cobertura dos itens também se atualiza sozinha, porque só documentos AUTHORIZED cobrem itens.
- [ ] **Step 4: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step 5:** deixar no working tree (sem commit).

### Task 17: Processor e worker com RETRY, recusa sem envio, descarte por preparação e textos fixos (RF-11 e RF-17)

**Files:**
- Modify: `backend/src/fiscal/nfse-processor.service.ts`
- Modify: `backend/src/jobs/nfse-worker.service.ts`
- Modify: `backend/src/fiscal/nfse-readiness.service.ts` (mensagens de `connection()`)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes do processor.**
  ```ts
  import { NfseWorkerService } from '../src/jobs/nfse-worker.service.js';
  const sendAttempts = (dpsId: string) => db.select().from(s.nfseTransmissionAttempts).where(and(eq(s.nfseTransmissionAttempts.dpsId, dpsId), eq(s.nfseTransmissionAttempts.operation, 'SEND')));
  const dpsRow = async (database: TestDb, id: string) => (await database.select().from(s.nfseDps).where(eq(s.nfseDps.id, id)))[0];
  describe('transporte no worker de emissão (RF-11, teste 11)', () => {
    it('certificado recusado sem envio: descartada com o texto fixo', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const services = fiscalServices(db, world, async () => { throw new NationalTransportError(NFSE_MESSAGES.SEFIN_CERTIFICATE, 'CERTIFICATE', true); });
      const { dps, outcome } = await emitAndAuthorize(services, world, sale.id);
      expect(outcome).toBe('DONE');
      expect(await dpsRow(db, dps.id)).toMatchObject({ status: 'REJECTED', lastError: NFSE_MESSAGES.SEFIN_CERTIFICATE, sentAt: null });
      expect((await sendAttempts(dps.id)).map(a => a.outcome)).toEqual(['NOT_SENT']);
    });
    it('HTTP 403 é recusa de certificado (descarta); HTTP 404 é falha de conexão (RETRY)', async () => {
      for (const [status, expected] of [[403, 'REJECTED'], [404, 'READY']] as const) {
        const world = await createWorld(db);
        const sale = await createConfirmedSale(db, world);
        const services = fiscalServices(db, world, async () => ({ status, body: { title: 'gateway' } }));
        const { dps, outcome } = await emitAndAuthorize(services, world, sale.id);
        expect(outcome).toBe(status === 404 ? 'RETRY' : 'DONE');
        const current = await dpsRow(db, dps.id);
        expect(current).toMatchObject({ status: expected, sentAt: null });
        expect(current.lastError!.split('\n')[0]).toBe(status === 404 ? NFSE_MESSAGES.SEFIN_CONNECTION : NFSE_MESSAGES.SEFIN_CERTIFICATE);
        expect(current.lastError).toContain('gateway');
      }
    });
    it('falha incerta depois do envio vai para UNKNOWN e não é descartada', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const services = fiscalServices(db, world, async () => { throw new NationalTransportError('Falha na conexão com o ambiente nacional.', 'UNCERTAIN', false); });
      const { dps, outcome } = await emitAndAuthorize(services, world, sale.id);
      expect(outcome).toBe('UNKNOWN');
      expect((await dpsRow(db, dps.id)).status).toBe('UNKNOWN');
      expect(await services.processor.discardUnsentDps(world.company, dps.id, 'x')).toBe(false);
    });
    it('falha de preparação descarta: nota real desligada depois do clique', async () => {
      enableProduction();
      const world = await createWorld(db, 'PRODUCTION');
      const sale = await createConfirmedSale(db, world);
      const services = fiscalServices(db, world, sefinStub([]));
      const emission = await previewAndEmit(services, world, sale.id);
      process.env.NFSE_PRODUCTION_ENABLED = 'false';
      const [dps] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id));
      expect(await services.processor.process(world.company, dps.id)).toBe('DONE');
      expect(await dpsRow(db, dps.id)).toMatchObject({ status: 'REJECTED', lastError: NFSE_MESSAGES.PRODUCTION_UNAVAILABLE });
      expect(await companyHasPendingFiscalWork(db, world.company)).toBe(false);
    });
  });
  ```
  O retorno `'RETRY'` em `emitAndAuthorize` vem de `processor.process`, cujo tipo é ampliado no Step 3.
- [ ] **Step 2: Teste do worker, em banco próprio.** O `dispatchOne` pega qualquer job pendente do banco, e o banco compartilhado da suíte tem jobs de outros testes.
  ```ts
  describe('worker: RETRY e esgotamento (teste 11)', () => {
    let isolated: Awaited<ReturnType<typeof createIsolatedDatabase>>;
    beforeAll(async () => { isolated = await createIsolatedDatabase('nfse_worker'); });
    afterAll(async () => { await isolated?.drop(); });
    it('conexão sem envio é reagendada e, esgotadas as tentativas, a DPS é descartada', async () => {
      const wdb = isolated.db;
      const world = await createWorld(wdb);
      const sale = await createConfirmedSale(wdb, world);
      const services = fiscalServices(wdb, world, async () => { throw new NationalTransportError(NFSE_MESSAGES.SEFIN_CONNECTION, 'CONNECTION', true); });
      await previewAndEmit(services, world, sale.id);
      const worker = new NfseWorkerService(services.database, services.processor, services.events);
      await worker.dispatchOne();
      const [job] = await wdb.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.topic, 'nfse.process'));
      expect(job).toMatchObject({ state: 'PENDING', attempts: 1 });
      expect(job.availableAt.getTime()).toBeGreaterThan(Date.now());
      expect(await dpsRow(wdb, job.aggregateId)).toMatchObject({ status: 'READY', sentAt: null });
      await wdb.update(s.integrationOutbox).set({ attempts: 7, availableAt: new Date(0) }).where(eq(s.integrationOutbox.id, job.id));
      await worker.dispatchOne();
      expect(await dpsRow(wdb, job.aggregateId)).toMatchObject({ status: 'REJECTED', lastError: NFSE_MESSAGES.SEFIN_CONNECTION });
      expect((await wdb.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.id, job.id)))[0].state).toBe('COMPLETED');
    });
  });
  ```
  O `aggregateId` do job `nfse.process` é o id da DPS (`nfse-issuance.service.ts`, insert da outbox).
- [ ] **Step 3: Rodar.** Esperado: FAIL. Hoje a falha de transporte vira UNKNOWN e a de preparação só grava `lastError`.
- [ ] **Step 4: Implementar no processor.**
  - Imports: `NationalTransportError` e `nationalErrorCodes` de `./nfse-national.client.js` (tirar `transportRefusal` deste arquivo); `withSefinDetail` de `./nfse-messages.js`; `type SQL` de `drizzle-orm`.
  - Assinatura: `async process(companyId: string, id: string): Promise<'DONE' | 'WAIT' | 'UNKNOWN' | 'RETRY'>`.
  - Em `attempt`, no `catch`: `outcome: error instanceof NationalTransportError && error.notSent ? 'NOT_SENT' : 'UNCERTAIN'`.
  - Trocar `const response = await this.attempt(dps, 'SEND', …);` por:
    ```ts
    let response: { status: number; body: Record<string, unknown> };
    try {
      response = await this.attempt(dps, 'SEND', () => this.client.call(environment, 'POST', '/nfse', credential, signed!));
    } catch (error) {
      // Spec §7.2: com certeza de que nada saiu, a mesma DPS pode ser retentada (conexão) ou descartada (certificado).
      if (error instanceof NationalTransportError && error.notSent) return this.notSent(dps, owns, error.kind === 'CERTIFICATE' ? 'CERTIFICATE' : 'CONNECTION', null);
      throw error;
    }
    ```
  - Trocar o bloco `if (verdict === 'NOT_PROCESSED') { … }` por:
    ```ts
    if (verdict === 'NOT_PROCESSED') return this.notSent(dps, owns, response.status === 404 ? 'CONNECTION' : 'CERTIFICATE', errors ?? rawBodySummary(response.status, response.body));
    ```
  - Novo método privado:
    ```ts
    /** Recusa sem processamento (gateway 401/403/404 ou transporte com notSent): volta a READY sem envio; conexão retenta, certificado descarta. */
    private async notSent(dps: Dps, owns: () => SQL | undefined, kind: 'CONNECTION' | 'CERTIFICATE', detail: string | null): Promise<'DONE' | 'RETRY'> {
      const reason = withSefinDetail(kind === 'CERTIFICATE' ? 'SEFIN_CERTIFICATE' : 'SEFIN_CONNECTION', detail);
      await this.database.db.update(nfseDps).set({ status: 'READY', sentAt: null, lastError: reason, updatedAt: new Date() }).where(owns());
      await this.event(dps, 'TRANSPORT_REFUSED', reason);
      if (kind === 'CONNECTION') return 'RETRY';
      await this.discardUnsentDps(dps.companyId, dps.id, reason);
      return 'DONE';
    }
    ```
  - No `catch` de `process`, trocar as três últimas linhas (update de `lastError`, evento e `return`) por:
    ```ts
    if (!uncertain) {
      // D14: falha antes de qualquer envio. Sem lease (current indefinido) outro fluxo já decidiu o destino da DPS.
      if (current) await this.discardUnsentDps(companyId, id, message);
      return 'DONE';
    }
    await this.database.db.update(nfseDps).set({ status: 'UNKNOWN', lastError: message, updatedAt: new Date() }).where(owns());
    await this.event(dps, 'UNKNOWN', message);
    return 'UNKNOWN';
    ```
- [ ] **Step 5: Implementar no worker.**
  - Importar `NFSE_MESSAGES` de `../fiscal/nfse-messages.js`.
  - Trocar as linhas `const retry = …` e o `update` da outbox no bloco `try` de `dispatchOne` por:
    ```ts
    const exhausted = job.attempts >= 8;
    const retry = result === 'WAIT' || (result === 'UNKNOWN' || result === 'RETRY') && !exhausted;
    const delay = result === 'WAIT' ? 5000 : Math.min(900000, 15000 * 2 ** Math.min(job.attempts, 6));
    // D14: conexão sem envio esgotada. A DPS é descartada; o evento de documento não é descartável e vai para FAILED (alerta, seção 9).
    if (result === 'RETRY' && exhausted && job.topic === 'nfse.process') await this.processor.discardUnsentDps(companyId, String(job.payload.dpsId ?? ''), NFSE_MESSAGES.SEFIN_CONNECTION);
    const failed = result === 'RETRY' && exhausted && job.topic === 'nfse.event';
    await this.database.db.update(integrationOutbox).set({ state: retry ? 'PENDING' : failed ? 'FAILED' : 'COMPLETED', availableAt: new Date(Date.now() + delay), completedAt: retry || failed ? null : new Date(),
      ...(failed ? { lastError: 'Pedido de evento sem conexão com a SEFIN depois das tentativas automáticas.' } : {}) }).where(eq(integrationOutbox.id, job.id));
    ```
    As duas linhas seguintes (`nextActionAt` em UNKNOWN) não mudam.
  - O tipo de retorno de `this.events.process` ganha `'RETRY'` na Task 19 da Parte 5. Até lá, a união continua compatível.
- [ ] **Step 6: Mensagens de `connection()` na prontidão.** Importar `NationalTransportError`.
  - A linha do 401/403 vira `return result('REFUSED', withSefinDetail('SEFIN_CERTIFICATE', errors));`.
  - A linha do 404 vira `return result('REFUSED', withSefinDetail('SEFIN_CONNECTION', errors));`.
  - No `catch`: `message: error instanceof NationalTransportError || error instanceof Error ? error.message.slice(0, 600) : NFSE_MESSAGES.SEFIN_CONNECTION`. O texto fixo já vem de `transmit`.
  - Acrescentar ao bloco da Task 10 o teste:
    ```ts
    it('teste de conexão com HTTP 403 mostra a recusa de certificado', async () => {
      enableProduction();
      const world = await createWorld(db, 'PRODUCTION');
      const result = await fiscalServices(db, world, async () => ({ status: 403, body: {} })).readiness.connection(world.company, world.owner);
      expect(result).toMatchObject({ outcome: 'REFUSED', message: NFSE_MESSAGES.SEFIN_CERTIFICATE });
    });
    ```
- [ ] **Step 7: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo). `transportRefusal` ainda é usado pelo processador de eventos até a Task 19.
- [ ] **Step 8:** deixar no working tree (sem commit).

### Decisões de plano das Tasks 15 a 17 (para o Revisor)
1. **`transmit` extraído e exportado.** O teste de rede real precisa chamar o transporte sem passar pela validação de host, que só aceita os domínios oficiais. `call` continua sendo o único caminho usado pela aplicação.
2. **401/403/404 do gateway contam como `notSent`.** É coerente com a classificação NOT_PROCESSED atual ("nada foi processado", `nfse-national.client.ts`) e com a Spec §7 (403 vira SEFIN_CERTIFICATE e 404 vira SEFIN_CONNECTION). Antes de decidir, a DPS volta a READY com `sent_at` nulo. A tentativa fica RECEIVED, que não bloqueia o descarte.
3. **Nova saída `NOT_SENT` em `nfse_transmission_attempts.outcome`.** A coluna não tem CHECK (`schema.ts:1006`), então não precisa de migração. "Envio incerto" passa a ser SEND em STARTED ou UNCERTAIN.
4. **O descarte não confere o lease.** Ele limpa o lease, e a transição para SENDING exige o lease, então o processamento concorrente nunca envia. Isso também permite que o próprio `process` descarte durante o seu lease.
5. **RETRY esgotado:**
   - DPS: o worker chama o descarte com `SEFIN_CONNECTION`. A resposta crua fica nas tentativas.
   - Evento de documento: o job vai para FAILED, porque o evento não é descartável. A varredura da E7 alerta o operador.
6. **Banco próprio para o teste do worker**, porque `dispatchOne` não filtra por empresa.
7. **Falha de preparação** passa a acionar o descarte, e o evento PREPARATION_FAILED dá lugar a DISCARDED. Exceção: sem o lease, outro fluxo já decidiu o destino da DPS, e nada é feito.

### Task 18: E0014 e titularidade da nota (Spec §7.1, teste 5, RF-07)

**Files:**
- Modify: `backend/src/fiscal/nfse-processor.service.ts`
- Modify: `backend/tests/nfse-fixtures.ts` (`officialNfseResponse` com `foreignSignature` e o novo `lookupStub`)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Fixtures.**
  - Em `officialNfseResponse`, o tipo de `opts` ganha `foreignSignature?: boolean`. Depois da linha do `tpAmb` (Task 8), acrescentar:
    ```ts
    // Nota emitida por outro sistema para a mesma identidade de DPS: outra assinatura na DPS embutida.
    if (opts.foreignSignature) dps = dps.replace(/<((?:\w+:)?SignatureValue)>[^<]*<\/\1>/, '<$1>T3V0cmEgYXNzaW5hdHVyYQ==</$1>');
    ```
  - Ao fim do arquivo, importando `NationalTransportError` de `../src/fiscal/nfse-national.client.js`:
    ```ts
    /** SEFIN que responde E0014 (ou some no envio) e depois, na consulta, devolve a nota registrada para a identidade da DPS. */
    export function lookupStub(calls: SefinRequest[], opts: { send: 'E0014' | 'TIMEOUT'; foreign: boolean }): NationalCall {
      let signed = '';
      return async request => {
        calls.push(request);
        if (request.method === 'POST' && request.path === '/nfse') {
          signed = request.xml!;
          if (opts.send === 'TIMEOUT') throw new NationalTransportError('A comunicação fiscal excedeu o prazo. O resultado será consultado.', 'UNCERTAIN', false);
          return { status: 400, body: { erros: [{ codigo: 'E0014', descricao: 'Conjunto de dados informados na DPS já existe para uma NFS-e emitida.' }] } };
        }
        const official = await officialNfseResponse(signed, { foreignSignature: opts.foreign });
        if (request.method === 'GET' && request.path.startsWith('/dps/')) return { status: 200, body: { chaveAcesso: official.body.chaveAcesso } };
        if (request.method === 'GET' && request.path.startsWith('/nfse/')) return official;
        throw new Error(`Chamada fiscal inesperada: ${request.method} ${request.path}`);
      };
    }
    ```
- [ ] **Step 2: Testes que falham.**
  ```ts
  describe('numeração preenchida e titularidade (teste 5)', () => {
    const run = async (opts: { send: 'E0014' | 'TIMEOUT'; foreign: boolean }) => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const calls: SefinRequest[] = [];
      const services = fiscalServices(db, world, lookupStub(calls, opts));
      const emission = await previewAndEmit(services, world, sale.id);
      const [dps] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id));
      let outcome = await services.processor.process(world.company, dps.id);
      if (outcome === 'UNKNOWN') outcome = await services.processor.process(world.company, dps.id); // timeout: a próxima rodada consulta
      const documents = await db.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.dpsId, dps.id));
      return { outcome, current: await dpsRow(db, dps.id), documents };
    };
    it('E0014 com nota alheia: REJECTED com o texto fixo, sem documento', async () => {
      const { current, documents } = await run({ send: 'E0014', foreign: true });
      expect(current.status).toBe('REJECTED');
      expect(current.lastError!.split('\n')[0]).toBe(NFSE_MESSAGES.DPS_NUMBER_TAKEN);
      expect(documents).toHaveLength(0);
    });
    it('timeout e consulta com nota alheia: REJECTED com o texto fixo, sem documento', async () => {
      const { current, documents } = await run({ send: 'TIMEOUT', foreign: true });
      expect(current.status).toBe('REJECTED');
      expect(current.lastError!.split('\n')[0]).toBe(NFSE_MESSAGES.DPS_NUMBER_TAKEN);
      expect(documents).toHaveLength(0);
    });
    it('E0014 com a nossa assinatura: AUTHORIZED', async () => {
      const { outcome, current, documents } = await run({ send: 'E0014', foreign: false });
      expect(outcome).toBe('DONE');
      expect(current.status).toBe('AUTHORIZED');
      expect(documents).toHaveLength(1);
    });
  });
  ```
- [ ] **Step 3: Rodar.** `npm run test -w backend -- nfse-production`. Esperado: FAIL. Hoje o E0014 vira REJECTED com o erro cru, e a nota alheia encontrada no timeout é autorizada.
- [ ] **Step 4: Implementar a função de titularidade.** Em `nfse-processor.service.ts`, no escopo do módulo, depois de `type Dps`:
  ```ts
  const DSIG = 'http://www.w3.org/2000/09/xmldsig#';
  const signatureValue = (root: { getElementsByTagNameNS(ns: string, name: string): ArrayLike<{ textContent: string | null }> } | null | undefined) =>
    root?.getElementsByTagNameNS(DSIG, 'SignatureValue')[0]?.textContent?.replace(/\s+/g, '') || null;

  /**
   * Spec §7.1: a NFS-e é nossa quando a DPS embutida tem a assinatura que geramos (SignatureValue igual, sem espaços), o nosso Id e o
   * tpAmb do ambiente. Outro sistema não reproduz a assinatura (dhEmi e verAplic diferem). A DPS não contém outras assinaturas.
   */
  function ownsNfse(nfseXml: string, signedDpsXml: string | null, identifier: string, tpAmb: string) {
    if (!signedDpsXml) return false;
    const ours = signatureValue(parseFiscalXml(signedDpsXml).documentElement);
    const embedded = parseFiscalXml(nfseXml).getElementsByTagNameNS(NS, 'DPS')[0];
    const info = embedded?.getElementsByTagNameNS(NS, 'infDPS')[0];
    return !!ours && signatureValue(embedded) === ours && info?.getAttribute('Id') === identifier
      && info.getElementsByTagNameNS(NS, 'tpAmb')[0]?.textContent?.trim() === tpAmb;
  }
  ```
  Se o tipo estrutural de `root` não casar com os tipos do `@xmldom/xmldom`, use `Element` importado de `@xmldom/xmldom` (`import type { Element } from '@xmldom/xmldom'`). Não use `any`.
- [ ] **Step 5: Extrair `reconcile` e aplicar no UNKNOWN e no E0014.**
  - Importar `NFSE_ENVIRONMENTS` (já importado), `type NfseEnvironment` e `nationalErrorCodes` (já importado).
  - Trocar todo o bloco `if (dps.status === 'UNKNOWN' || dps.sentAt) { … return 'UNKNOWN'; }` por `if (dps.status === 'UNKNOWN' || dps.sentAt) return await this.reconcile(dps, dps.signedXml, environment, credential, owns);`.
  - Novo método privado:
    ```ts
    /** Consulta a DPS na SEFIN (caminho UNKNOWN ou E0014). Nota nossa: autoriza. Alheia: numeração preenchida. Nada encontrado: segue UNKNOWN. */
    private async reconcile(dps: Dps, signedXml: string | null, environment: NfseEnvironment, credential: { pfx: Buffer; passphrase: string }, owns: () => SQL | undefined): Promise<'DONE' | 'UNKNOWN'> {
      const lookup = await this.attempt(dps, 'LOOKUP_DPS', () => this.client.call(environment, 'GET', dpsLookupPath(dps.identifier!), credential));
      if (lookup.status === 200 && typeof lookup.body.chaveAcesso === 'string') {
        const found = await this.attempt(dps, 'FETCH_NFSE', () => this.client.call(environment, 'GET', `/nfse/${encodeURIComponent(lookup.body.chaveAcesso as string)}`, credential));
        const xml = extractOfficialXml(found.body);
        if (found.status >= 200 && found.status < 300 && xml) {
          if (!ownsNfse(xml, signedXml, dps.identifier!, NFSE_ENVIRONMENTS[environment].tpAmb)) {
            // A identidade da DPS é única na SEFIN: se a nota registrada não é nossa, a nossa DPS não foi autorizada.
            const reason = withSefinDetail('DPS_NUMBER_TAKEN', `Chave de acesso encontrada na SEFIN: ${lookup.body.chaveAcesso}`);
            await this.database.db.update(nfseDps).set({ status: 'REJECTED', lastError: reason, nextActionAt: null, updatedAt: new Date() }).where(owns());
            await this.event(dps, 'REJECTED', reason);
            return 'DONE';
          }
          await this.authorize(dps, xml, found.body, signedXml);
          return 'DONE';
        }
      }
      await this.database.db.update(nfseDps).set({ status: 'UNKNOWN', lastError: 'O resultado ainda não foi confirmado. A mesma DPS será consultada; uma nova nota não será enviada automaticamente.', updatedAt: new Date() }).where(owns());
      return 'UNKNOWN';
    }
    ```
  - No caminho de envio, logo depois de `const verdict = classifyResponse(response.status);`, e antes do `if (verdict === 'REJECTED')`:
    ```ts
    const codes = nationalErrorCodes(response.body);
    if (verdict === 'REJECTED' && codes.includes('E0014')) {
      await this.event(dps, 'DUPLICATE_CHECK', 'A SEFIN informou DPS já existente (E0014). A nota registrada será conferida.');
      return await this.reconcile(dps, signed!, environment, credential, owns);
    }
    ```
    Se a consulta lançar erro, o `catch` atual leva a DPS a UNKNOWN, porque ela está em SENDING com `sentAt` (Spec §7.1, "consulta falha → UNKNOWN").
  - Em `authorize`:
    - a assinatura passa a ser `private async authorize(dps: Dps, xml: string, response: Record<string, unknown>, signedXml: string | null)`;
    - depois da checagem `Chave, ambiente ou prestador…`, acrescentar `if (!ownsNfse(xml, signedXml, dps.identifier!, NFSE_ENVIRONMENTS[environment].tpAmb)) throw new Error('A NFS-e retornada não contém a DPS assinada por este sistema neste ambiente.');`;
    - no envio direto (resposta 2xx), a chamada fica `this.authorize(dps, xml, response.body, signed!)`. O `dps.signedXml` do claim pode ser nulo quando a assinatura aconteceu nesta mesma rodada.
- [ ] **Step 6: Rodar.** Executar a suíte, conferindo também as Tasks 8 e 12, que autorizam pelo fluxo real (esperado: PASS), e o typecheck (esperado: limpo).
- [ ] **Step 7:** deixar no working tree (sem commit).

### Task 19: E0050, E0822 e transporte no processador de eventos (RF-10 e RF-11)

**Files:**
- Modify: `backend/src/fiscal/nfse-processor.service.ts` (E0050)
- Modify: `backend/src/fiscal/nfse-event-processor.service.ts`
- Modify: `backend/src/fiscal/nfse-national.client.ts` (remover `transportRefusal`)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes que falham.**
  ```ts
  describe('prazos municipais e transporte de eventos (RF-10, RF-11)', () => {
    const rejecting = (code: string): NationalCall => async () => ({ status: 400, body: { erros: [{ codigo: code, descricao: 'Prazo encerrado' }] } });
    it('E0050 na substituta: REJECTED com o texto fixo e a substituição continua aberta', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const { document } = await emitAndAuthorize(fiscalServices(db, world, sefinStub([])), world, sale.id);
      const services = fiscalServices(db, world, rejecting('E0050'));
      await services.actions.openSubstitution(world.company, world.owner, document.id, { reasonCode: '01', reasonText: 'Correção de dados do tomador' });
      const emission = await previewAndEmit(services, world, sale.id);
      const [dps] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id));
      expect(await services.processor.process(world.company, dps.id)).toBe('DONE');
      const current = await dpsRow(db, dps.id);
      expect(current.status).toBe('REJECTED');
      expect(current.lastError!.split('\n')[0]).toBe(NFSE_MESSAGES.SUBSTITUTION_DEADLINE);
      expect(current.lastError).toContain('E0050');
      const [original] = await db.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.id, document.id));
      expect(original).toMatchObject({ status: 'AUTHORIZED', substitutionReasonCode: '01' });
    });
    it('E0822 no cancelamento: REJECTED com o texto fixo', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const { document } = await emitAndAuthorize(fiscalServices(db, world, sefinStub([])), world, sale.id);
      const services = fiscalServices(db, world, rejecting('E0822'));
      const event = await services.actions.requestCancellation(world.company, world.owner, document.id, randomUUID(), { reasonCode: '1', reasonText: 'Erro de digitação no valor' });
      expect(await services.events.process(world.company, event.id)).toBe('DONE');
      const [current] = await db.select().from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.id, event.id));
      expect(current.status).toBe('REJECTED');
      expect(current.lastError!.split('\n')[0]).toBe(NFSE_MESSAGES.CANCEL_DEADLINE);
    });
    it('evento sem envio por falha de conexão volta a READY e é retentado', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const { document } = await emitAndAuthorize(fiscalServices(db, world, sefinStub([])), world, sale.id);
      const services = fiscalServices(db, world, async () => { throw new NationalTransportError(NFSE_MESSAGES.SEFIN_CONNECTION, 'CONNECTION', true); });
      const event = await services.actions.requestCancellation(world.company, world.owner, document.id, randomUUID(), { reasonCode: '1', reasonText: 'Erro de digitação no valor' });
      expect(await services.events.process(world.company, event.id)).toBe('RETRY');
      const [current] = await db.select().from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.id, event.id));
      expect(current).toMatchObject({ status: 'READY', sentAt: null, lastError: NFSE_MESSAGES.SEFIN_CONNECTION });
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado: FAIL nos três.
- [ ] **Step 3: E0050 no processor.** No bloco `if (verdict === 'REJECTED')`, trocar `const reason = errors ?? rawBodySummary(response.status, response.body);` por:
  ```ts
  const detail = errors ?? rawBodySummary(response.status, response.body);
  const reason = codes.includes('E0050') ? withSefinDetail('SUBSTITUTION_DEADLINE', detail) : detail;
  ```
  A substituição continua aberta porque `authorize` não roda e o documento original não é tocado. O usuário pode desfazê-la.
- [ ] **Step 4: Processador de eventos.**
  - Imports: tirar `transportRefusal`; acrescentar `NationalTransportError` e `nationalErrorCodes`; `withSefinDetail` de `./nfse-messages.js`; `type SQL` de `drizzle-orm`.
  - `type Outcome = 'DONE' | 'WAIT' | 'UNKNOWN' | 'RETRY';`.
  - Em `attempt`, no `catch`: `outcome: error instanceof NationalTransportError && error.notSent ? 'NOT_SENT' : 'UNCERTAIN'`.
  - Trocar `const response = await this.attempt(event, 'SEND_EVENT', …);` por:
    ```ts
    let response: { status: number; body: Record<string, unknown> };
    try {
      response = await this.attempt(event, 'SEND_EVENT', () => this.client.call(environment, 'POST', eventsPath(document.accessKey), credential, signed!, EVENT_REQUEST_FIELD));
    } catch (error) {
      if (error instanceof NationalTransportError && error.notSent) return this.notSent(dps, owns, error.kind === 'CERTIFICATE' ? 'CERTIFICATE' : 'CONNECTION', null);
      throw error;
    }
    ```
  - No bloco `REJECTED`:
    ```ts
    const detail = errors ?? rawBodySummary(response.status, response.body);
    const reason = nationalErrorCodes(response.body).includes('E0822') ? withSefinDetail('CANCEL_DEADLINE', detail) : detail;
    ```
  - Trocar o bloco `NOT_PROCESSED` por `if (verdict === 'NOT_PROCESSED') return this.notSent(dps, owns, response.status === 404 ? 'CONNECTION' : 'CERTIFICATE', errors ?? rawBodySummary(response.status, response.body));`.
  - Novo método privado. O evento nunca é descartado (D14 vale só para DPS):
    ```ts
    /** Pedido que comprovadamente não chegou à SEFIN: volta a READY sem envio e é tentado de novo (Spec §7.2). */
    private async notSent(dps: Dps, owns: () => SQL | undefined, kind: 'CONNECTION' | 'CERTIFICATE', detail: string | null): Promise<'RETRY'> {
      const reason = withSefinDetail(kind === 'CERTIFICATE' ? 'SEFIN_CERTIFICATE' : 'SEFIN_CONNECTION', detail);
      await this.database.db.update(nfseDocumentEvents).set({ status: 'READY', sentAt: null, lastError: reason, updatedAt: new Date() }).where(owns());
      await this.audit(dps, 'CANCEL_TRANSPORT_REFUSED', reason);
      return 'RETRY';
    }
    ```
    `dps` aqui é `loaded.dps`, já desestruturado dentro do `try`.
- [ ] **Step 5: Remover `transportRefusal`.** Apagar a exportação em `nfse-national.client.ts` e conferir com `grep -rn "transportRefusal" backend/src backend/tests`, que não deve retornar nada.
- [ ] **Step 6: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo). O worker já trata `RETRY` dos dois tópicos (Task 17).
- [ ] **Step 7:** deixar no working tree (sem commit).

### Task 20: Descarte concorrente com o processamento e erro de dados antes da reserva (teste 11)

**Files:**
- Modify: `backend/tests/nfse-fixtures.ts` (hook `beforeSigning`)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Fixture.**
  - Assinatura: `export function fiscalServices(db: TestDb, world: World, call: NationalCall = …, hooks: { beforeSigning?: () => Promise<void> } = {})`.
  - O stub de certificados passa a ser:
    ```ts
    const certificates = { withSigningCredential: async (_companyId: string, use: (credential: { certificateId: string; key: string; cert: string; pfx: Buffer; passphrase: string }) => Promise<unknown>) => {
      await hooks.beforeSigning?.(); // permite simular um descarte entre o claim da DPS e a assinatura
      return use({ certificateId: world.certificateId, ...testCredential(), pfx: Buffer.alloc(0), passphrase: '' });
    } };
    ```
- [ ] **Step 2: Testes.**
  ```ts
  describe('descarte: concorrência e prévia (teste 11)', () => {
    it('DPS descartada durante o processamento não é enviada', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const calls: SefinRequest[] = [];
      let dpsId = '';
      const services = fiscalServices(db, world, sefinStub(calls), {
        beforeSigning: async () => { expect(await services.processor.discardUnsentDps(world.company, dpsId, 'Descartada pela varredura.')).toBe(true); },
      });
      const emission = await previewAndEmit(services, world, sale.id);
      dpsId = (await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id)))[0].id;
      expect(await services.processor.process(world.company, dpsId)).toBe('DONE');
      expect(calls).toHaveLength(0);
      expect(await dpsRow(db, dpsId)).toMatchObject({ status: 'REJECTED', lastError: 'Descartada pela varredura.', sentAt: null });
    });
    it('erro de dados na prévia: nenhuma DPS criada e todas as pendências na mesma mensagem', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      await db.update(s.customers).set({ taxId: '12345678900', street: 'Rua A' }).where(eq(s.customers.id, world.customer.id));
      const error = await previewAndEmit(fiscalServices(db, world), world, sale.id).catch(e => e);
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      const response = (error as UnprocessableEntityException).getResponse() as { code: string; message: string; issues: Array<{ code: string; message: string }> };
      expect(response.code).toBe('NFSE_NOT_READY');
      const errors = response.issues.filter(i => ['CUSTOMER_TAX_ID', 'CUSTOMER_ADDRESS'].includes(i.code));
      expect(errors).toHaveLength(2);
      for (const issue of errors) expect(response.message.split('\n')).toContain(issue.message);
      expect(await db.select().from(s.nfseDps).where(eq(s.nfseDps.companyId, world.company))).toHaveLength(0);
    });
  });
  ```
  O CPF `12345678900` tem dígitos verificadores inválidos (o válido seria `12345678909`). O endereço só com logradouro gera `CUSTOMER_ADDRESS`.
- [ ] **Step 3: Rodar.** Esperado: PASS. Os dois testes caracterizam comportamento já entregue pelas Tasks 16 e 17 e pela prévia atual. Se o primeiro falhar com uma chamada registrada em `calls`, a transição para SENDING está aceitando DPS sem lease: corrigir o processor, não o teste.
- [ ] **Step 4:** deixar no working tree (sem commit).

### Decisões de plano das Tasks 18 a 20 (para o Revisor)
1. **Titularidade checada em dois pontos com a mesma função `ownsNfse`.** Em `reconcile`, uma nota alheia vira DPS_NUMBER_TAKEN (decisão de negócio). Em `authorize`, como defesa: se a resposta direta do envio vier com assinatura que não é nossa, o erro leva a DPS a UNKNOWN e nada é gravado.
2. **`authorize` recebe o `signedXml` explícito.** O registro do claim é anterior à assinatura feita na mesma rodada, então `dps.signedXml` ali pode ser nulo.
3. **O E0014 reaproveita o caminho de consulta (`reconcile`)** em vez de duplicar a lógica de lookup, fetch e autorização. Se a consulta não encontrar nada, a DPS vai para UNKNOWN, como pede a Spec §7.1.
4. **Eventos com `notSent` sempre voltam a READY com RETRY.** Isso vale também para a recusa de certificado, porque o evento não é descartável. Esgotadas as tentativas, o worker manda o job para FAILED e a varredura da E7 alerta.
5. **Task 20 é só caracterização.** O comportamento já foi entregue nas Tasks 16 e 17; o teste fixa a invariante "DPS descartada nunca é enviada", que é crítica.

---

## Etapa E5: venda sem série (D11) e migração 0069

**Critérios de aceite:**
- A venda aceita `fiscalSeriesId` e grava `null` (RF-15).
- Uma série referenciada só por vendas legadas não fica travada.
- A 0069 limpa `sales.fiscal_series_id` e cria os dois índices parciais.
- `npm run db:check -w backend/database` fica limpo.
- O typecheck fica limpo.

**Risco:** migração destrutiva e desvio entre o schema Drizzle e o SQL. Mitigações:
- O dado apagado é derivado e nunca foi usado na emissão (Spec §10).
- Teste de migração num banco parado na 0068.
- `db:check` e o snapshot são gerados pelo `drizzle-kit`, não escritos à mão.

### Task 21: Venda deixa de vincular série; série deixa de considerar vendas

**Files:**
- Modify: `backend/src/sales/sales.service.ts:102-146,363`
- Modify: `backend/src/fiscal/fiscal.service.ts:121`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes.** Importar `salesService` das fixtures, `FiscalService` de `../src/fiscal/fiscal.service.js` e `type DatabaseService` de `../src/database/database.module.js`.
  ```ts
  describe('venda sem série fiscal (D11, RF-15)', () => {
    it('aceita fiscalSeriesId e grava null, mesmo para id inexistente', async () => {
      const world = await createWorld(db, 'PRODUCTION');
      const sales = salesService(db);
      const base = { customerId: world.customer.id, soldOn: COMPETENCE, items: [{ serviceId: world.service.id, quantity: '1.0000', unitPrice: '100.00', discountAmount: '0.00' }], installments: [{ paymentMethod: 'PIX' as const, amount: '100.00', dueOn: '2027-12-05' }] };
      for (const fiscalSeriesId of [world.series.id, randomUUID()]) {
        const draft = await sales.create(world.actor, randomUUID(), { ...base, fiscalSeriesId }, 'test:nfse-series');
        const [row] = await db.select({ fiscalSeriesId: s.sales.fiscalSeriesId }).from(s.sales).where(eq(s.sales.id, draft.id));
        expect(row.fiscalSeriesId).toBeNull();
      }
    });
    it('série referenciada só por venda legada continua editável', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      await db.update(s.sales).set({ fiscalSeriesId: world.series.id }).where(eq(s.sales.id, sale.id));
      const series = await new FiscalService({ db } as unknown as DatabaseService).getSeries(world.company, world.series.id);
      expect(series.locked).toBe(false);
    });
  });
  ```
  Se o tipo de `paymentMethod` não for literal, ajustar para o tipo exportado por `sales.schemas.ts`, sem `any`.
- [ ] **Step 2: Rodar.** Esperado: FAIL nos dois. A série de produção ativa é vinculada à venda, o id inexistente gera 400 "Série fiscal inválida…" e a venda legada trava a série.
- [ ] **Step 3: `sales.service.ts`.**
  - Em `prepare`, apagar o `select` de `company` (linha 108, que só servia à série) e as linhas 109 a 116 (`seriesRows`, `series` e o `BadRequestException` da série).
  - No retorno, `fiscalSeriesId: series?.id ?? null` vira `fiscalSeriesId: null`, com o comentário `// D11: a venda não se vincula a série; a emissão escolhe a série do ambiente. Coluna removida em migração futura.`.
  - No tipo do parâmetro `existing`, remover `fiscalSeriesId?: string | null`. Na linha 363, remover `fiscalSeriesId: sale.fiscalSeriesId,` do objeto passado.
  - Rodar `grep -n "companies\|nfseSeries\|BadRequestException" backend/src/sales/sales.service.ts` e tirar do import só o que ficou sem uso.
  - `sales.schemas.ts:32` não muda: o campo continua aceito e é ignorado.
- [ ] **Step 4: `fiscal.service.ts:121`.** Remover a linha `exists(db.select({ id: sales.id }).from(sales)…)` de dentro do `or(...)`. Se `sales` ficar sem uso no import, removê-lo.
- [ ] **Step 5: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo). Também rodar `npm run test -w backend -- nero-sales`, porque o Nero monta vendas com `fiscalSeriesId` (`assistant/tools/sale-patch.ts:141`). Esperado: PASS. Se falhar por depender de `fiscalSeriesId` não nulo, isso é lacuna de planejamento: reportar e não ajustar o teste do Nero sem decisão.
- [ ] **Step 6:** deixar no working tree (sem commit).

### Task 22: Migração 0069 (limpeza e índices da trava)

**Files:**
- Modify: `backend/database/src/schema.ts` (índices em `nfseDps` e `nfseDocumentEvents`)
- Create (gerados): `backend/database/drizzle/0069_nfse_production.sql`, `backend/database/drizzle/meta/0069_snapshot.json` e a entrada no `meta/_journal.json`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste de migração que falha.**
  ```ts
  import { sql } from 'drizzle-orm';
  import { createTestDatabase } from './helpers/crm-test-env.js';
  describe('migração 0069 (Spec §10)', () => {
    it('limpa sales.fiscal_series_id e cria os índices parciais da trava', async () => {
      const t = await createTestDatabase('nfse_migration');
      try {
        await t.migrate(t.pending() - 1); // para na 0068
        const world = await createWorld(t.db);
        const sale = await createConfirmedSale(t.db, world);
        await t.db.update(s.sales).set({ fiscalSeriesId: world.series.id }).where(eq(s.sales.id, sale.id));
        await t.migrate();
        const [row] = await t.db.select({ fiscalSeriesId: s.sales.fiscalSeriesId }).from(s.sales).where(eq(s.sales.id, sale.id));
        expect(row.fiscalSeriesId).toBeNull();
        const indexes = await t.db.execute<{ indexname: string; indexdef: string }>(sql`SELECT indexname, indexdef FROM pg_indexes WHERE indexname IN ('nfse_dps_company_pending_idx', 'nfse_document_events_company_pending_idx') ORDER BY indexname`);
        expect(indexes.map(i => i.indexname)).toEqual(['nfse_document_events_company_pending_idx', 'nfse_dps_company_pending_idx']);
        expect(indexes.every(i => /WHERE/.test(i.indexdef))).toBe(true);
      } finally { await t.drop(); }
    });
  });
  ```
  O teste supõe que a 0069 é a última migração. Se outra migração entrar depois, troque `t.pending() - 1` pelo índice da 0069 lido do journal.
- [ ] **Step 2: Rodar.** Esperado: FAIL. Sem a 0069, `pending() - 1` para na 0067 e os índices não existem.
- [ ] **Step 3: Schema Drizzle.**
  - Em `backend/database/src/schema.ts`, no array de extras de `nfseDps`, depois da linha do `nfse_dps_request_hash_chk`:
    ```ts
    // Trava da empresa (D8) e varredura de alertas: só as DPS sem destino decidido.
    index('nfse_dps_company_pending_idx').on(t.companyId).where(sql`${t.status} IN ('RESERVED','READY','SENDING','UNKNOWN')`),
    ```
  - No array de `nfseDocumentEvents`, depois de `nfse_document_events_document_idx`:
    ```ts
    index('nfse_document_events_company_pending_idx').on(t.companyId).where(sql`${t.status} IN ('PENDING','READY','SENDING','UNKNOWN')`),
    ```
  - Não mexer no diff já existente do arquivo (`companies.nfseEnvironment`).
- [ ] **Step 4: Gerar a migração.** Rodar `npm run db:generate -w backend/database -- --name nfse_production`. Esperado:
  - criação de `0069_nfse_production.sql` com dois `CREATE INDEX … WHERE …`;
  - criação de `meta/0069_snapshot.json`;
  - nova entrada `idx: 69` no `_journal.json`.

  Se o `drizzle-kit` propuser qualquer outra alteração (diferença de schema não relacionada), **parar e reportar**, sem aceitar.
- [ ] **Step 5: Acrescentar a limpeza à migração gerada.** Inserir no **início** de `0069_nfse_production.sql`:
  ```sql
  -- D11: a venda deixou de se vincular a série; o dado era derivado e nunca foi usado na emissão. Sem reversão.
  UPDATE "sales" SET "fiscal_series_id" = NULL WHERE "fiscal_series_id" IS NOT NULL;--> statement-breakpoint
  ```
- [ ] **Step 6: Conferir.**
  - Rodar `npm run db:check -w backend/database`. Esperado: sem erros.
  - Rodar a suíte. Esperado: PASS. Todos os bancos isolados passam a aplicar a 0069.
  - Rodar o typecheck. Esperado: limpo.
  - **Não** rodar `db:migrate` no banco de desenvolvimento. A aplicação da migração fora dos testes é decisão do usuário (Spec §12, passo 5 da operação).
- [ ] **Step C1 (nota operacional da revisão da E3, sem código): os índices parciais da 0069 entram junto com a trava da empresa, nunca depois da ativação.**
  - A consulta de pendência (`companyHasPendingFiscalWork`) roda enquanto a linha da empresa está travada (`FOR NO KEY UPDATE`). Sem os índices, ela varre `nfse_dps` e `nfse_document_events` com o lock seguro, e isso alonga a fila das emissões da empresa.
  - Conferir que `0069_nfse_production.sql` foi aplicado (`npm run db:check -w backend/database`) antes do passo 5 da ativação em `docs/operations/nfse-producao.md`.
  - Acrescentar à seção "Ativação" do documento (Task 28), antes do passo 5, o item: "Confirmar que a migração 0069 (índices parciais de pendência fiscal) foi aplicada no banco de produção."
- [ ] **Step 7:** deixar no working tree (sem commit).

### Decisões de plano da E5 (para o Revisor)
1. **Migração gerada pelo `drizzle-kit`, com o `UPDATE` acrescentado à mão no SQL.** Mantém snapshot e journal consistentes. O `db:migrate` fora dos testes fica com o usuário.
2. **`existing.fiscalSeriesId` sai do `prepare`.** Mantê-lo seria código morto depois da D11.

---

## Etapa E6: DANFSe conforme a NT 008 v1.02 (D6, RF-13)

**Critérios de aceite:**
- Teste 10 passa:
  - uma página por nota, contada com `pdf-lib`;
  - URL do QR com a chave;
  - tarja só com `tpAmb` = 2;
  - sem número do pedido.
- Marcas d'água CANCELADA e SUBSTITUÍDA.
- Fonte Liberation Sans.
- Linha de Totais Aproximados sempre presente.
- A prévia passa a se chamar "Prévia da NFS-e".
- O typecheck fica limpo.

**Risco:** um DANFSe fora do modelo oficial. Isso é um problema fiscal visível ao cliente e não é crítico para os dados.

**Mitigação:**
- As coordenadas ficam num único arquivo, transcrito da tabela 2.4.5.
- O conteúdo é extraído por uma função pura testada.
- Conferência visual contra o Anexo I antes da ativação (passo 8 da Spec §12).

**Valores que não podem ser lidos no texto extraído da NT.** O Implementador deve conferir cada item no PDF oficial da NT 008 v1.02:
1. **Grafia dos rótulos dos campos.** O texto só traz a coluna NOME em caixa alta. O item 2.4.2 manda "primeira letra de cada palavra maiúscula", e o modelo visual está no **Anexo I** (imagem, última página do PDF). Os rótulos abaixo seguem o 2.4.2 e precisam ser comparados com o Anexo I.
2. **Linha "TIPO DE TRIBUTAÇÃO DO ISSQN".** A tabela informa Esq. 0,30 e Sup. 14,43, posição idêntica à do título do bloco "TRIBUTAÇÃO MUNICIPAL (ISSQN)". "MUNICÍPIO / SIGLA UF / PAÍS DA INCIDÊNCIA" aparece em Esq. 5,41 com largura 10,19. Isso contradiz o padrão de todos os outros blocos (título em 0,30 e campos a partir de 5,41). O plano usa **5,41 (tipo) e 10,51, largura 10,19 (incidência)**. Conferir no Anexo I.
3. **Descrições de `cStat`, `finNFSe` e `regApTribSN`.** Não constam do XSD local (`contracts/homologation-20261124`). Tirar do "Anexo I – Leiaute e Regras de Negócio da DPS/NFS-e" (documentação técnica em gov.br/nfse). Valores provisórios [I], a confirmar:
   - `cStat`: 100 "NFS-e Gerada", 101 "NFS-e de Substituição Gerada", 102 "NFS-e de Decisão Judicial ou Administrativa", 103 "NFS-e Avulsa";
   - `finNFSe`: 0 "NFS-e regular" (exemplo da própria NT);
   - `regApTribSN`: 1 "Regime de apuração dos tributos federais e municipal pelo Simples Nacional" (exemplo da própria NT); 2 e 3 a confirmar no Anexo I do leiaute. Sem fonte, exibir o código.
4. **Origem das coordenadas e margens.** As medidas da tabela são **absolutas, a partir da borda da folha**. Margens: o item 2.2.2 da NT 008 pede 0,15 a 0,20 cm, mas a tabela 2.4.5 posiciona os campos a partir de 0,30, com corpo de 20,40. A geometria da tabela fecha com 0,30 de cada lado (15,62 + 5,09 = 20,71). Prevalece a tabela, por ser mais específica. O desvio de 1 mm por lado é registrado na conferência da nota piloto. (Texto corrigido após a revisão da E6: o argumento anterior, de que somar a margem estouraria a lateral direita, estava errado.)

### Task 23: Fontes e dependência do QR Code

**Files:**
- Create: `backend/src/fiscal/assets/fonts/LiberationSans-Regular.ttf`, `LiberationSans-Bold.ttf` e `LICENSE-OFL.txt`
- Modify: `backend/package.json` e `package-lock.json`

- [ ] **Step 1: Fontes.**
  - Baixar o pacote oficial `liberation-fonts-ttf-2.1.5.tar.gz` da página de releases do projeto (github.com/liberationfonts/liberation-fonts, tag 2.1.5) para uma pasta vazia no scratchpad. Extrair ali.
  - Copiar **só** `LiberationSans-Regular.ttf`, `LiberationSans-Bold.ttf` e o arquivo `LICENSE` (renomeado para `LICENSE-OFL.txt`) para `backend/src/fiscal/assets/fonts/`.
  - Não copiar nenhum outro arquivo do pacote.
- [ ] **Step 2: Dependências.** Rodar `npm install qrcode@^1.5.4 -w backend` e `npm install -D @types/qrcode -w backend`. A versão é a mesma do frontend (`frontend/package.json`).
- [ ] **Step 3: Conferir.** `npm run typecheck -w backend`. Esperado: limpo.
- [ ] **Step 4:** deixar no working tree (sem commit).

### Task 24: Tabela de layout `danfse-layout.ts` (NT 008, item 2.4.5)

**Files:**
- Create: `backend/src/fiscal/danfse-layout.ts`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste que falha.**
  ```ts
  import { DANFSE, DANFSE_BLOCKS, DANFSE_HEADER } from '../src/fiscal/danfse-layout.js';
  describe('tabela da NT 008 (2.4.5)', () => {
    it('todas as caixas cabem no corpo A4 e as chaves são únicas', () => {
      const boxes = [...Object.values(DANFSE_HEADER), ...DANFSE_BLOCKS.flatMap(b => [b.box, ...b.fields.map(f => f.box)])];
      for (const [h, w, x, y] of boxes) {
        expect(x).toBeGreaterThanOrEqual(0.30);
        expect(x + w).toBeLessThanOrEqual(20.70 + 1e-9);
        expect(y + h).toBeLessThanOrEqual(29.40 + 1e-9);
      }
      const keys = DANFSE_BLOCKS.flatMap(b => b.fields.map(f => f.key));
      expect(new Set(keys).size).toBe(keys.length);
      expect(DANFSE.qrUrl).toBe('https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=');
    });
  });
  ```
- [ ] **Step 2: Rodar.** `npm run test -w backend -- nfse-production`. Esperado: FAIL, porque o módulo não existe.
- [ ] **Step 3: Implementar.** Valores transcritos da NT 008 v1.02 (itens 2.2, 2.4 e 2.4.5). A caixa é `[altura, largura, esquerda, topo]` em cm.
  ```ts
  /**
   * DANFSe da NT 008 v1.02 (itens 2.2, 2.4, 2.4.5 e Anexo I). Caixas: [altura, largura, esquerda, topo], em cm, a partir da borda
   * da folha A4. As alturas da NT são mínimas. Sem canhoto (opcional, nota 11): Informações Complementares vai até BODY_BOTTOM_CM.
   */
  export type Box = readonly [h: number, w: number, x: number, y: number];
  export type DanfseField = { key: string; label: string | null; box: Box; maxChars?: number; shaded?: boolean };
  export type DanfseBlock = { key: string; title: string | null; box: Box; fields: DanfseField[]; captionCaps?: boolean;
    /** Texto do item 2.3 quando o bloco não se aplica (altura mínima 0,32, largura 20,40). */ suppression?: 'NOT_IDENTIFIED' | 'NO_ISSQN' };

  export const DANFSE = {
    bodyLeftCm: 0.30, bodyTopCm: 0.30, bodyWidthCm: 20.40, bodyBottomCm: 29.40, suppressedHeightCm: 0.32,
    borderPt: 1, linePt: 0.5, shade: '#f2f2f2' /* cinza 5% */, watermarkColor: '#a6a6a6' /* K35 */, bannerColor: '#ff0000' /* M100/Y100 */,
    blockTitlePt: 7, fieldLabelPt: 6, identificationLabelPt: 7, contentPt: 7, headerTitlePt: 9, municipalityPt: 8, environmentPt: 6, qrNotePt: 6, watermarkPt: 54,
    qrUrl: 'https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=',
    headerTitle: 'DANFSe v2.0', headerSubtitle: 'Documento Auxiliar da NFS-e', banner: 'NFS-e SEM VALIDADE JURÍDICA',
    qrNote: 'A autenticidade desta NFS-e pode ser verificada pela leitura deste código QR ou pela consulta da chave de acesso no portal nacional da NFS-e',
    totalsPrefix: 'Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012:', complementaryMax: 2000,
  } as const;

  export const DANFSE_HEADER = {
    frame: [1.16, 20.40, 0.30, 0.30], logo: [0.85, 4.00, 0.49, 0.44], description: [1.16, 10.19, 5.41, 0.30],
    municipalityFrame: [1.16, 5.09, 15.62, 0.30], municipality: [0.64, 5.09, 15.62, 0.30], generator: [0.24, 5.09, 15.62, 0.97],
    environment: [0.24, 5.09, 15.62, 1.22], identification: [2.84, 20.40, 0.30, 1.48], qr: [1.52, 1.52, 17.48, 1.67], qrNote: [0.68, 4.72, 15.80, 3.36],
  } as const satisfies Record<string, Box>;
  export const MUNICIPALITY_MAX_CHARS = 37;

  const c1 = 0.30, c2 = 5.41, c3 = 10.51, c4 = 15.62, n = 5.09, wide = 10.19, full = 20.40;
  const f = (key: string, label: string | null, box: Box, extra: Partial<DanfseField> = {}): DanfseField => ({ key, label, box, ...extra });
  /** Rótulos conforme 2.4.2 (conferir grafia no Anexo I). Os da identificação (2.1.2) vão em caixa alta, 7 pt (captionCaps). */
  const party = (p: string, y1: number, y2: number, y3: number, opts: { im: boolean }): DanfseField[] => [
    f(`${p}.taxId`, 'CNPJ / CPF / NIF', [0.63, n, c2, y1]),
    ...(opts.im ? [f(`${p}.im`, 'Indicador Municipal', [0.63, n, c3, y1])] : []),
    f(`${p}.phone`, 'Telefone', [0.63, n, c4, y1]),
    f(`${p}.name`, 'Nome / Nome Empresarial', [0.63, wide, c1, y2], { maxChars: 77 }),
    f(`${p}.city`, 'Município / Sigla UF', [0.63, n, c3, y2]),
    f(`${p}.ibgeCep`, 'Código IBGE / CEP', [0.63, n, c4, y2]),
    f(`${p}.address`, 'Endereço', [0.63, wide, c1, y3], { maxChars: 77 }),
    f(`${p}.email`, 'E-mail', [0.63, wide, c3, y3]),
  ];

  export const DANFSE_BLOCKS: DanfseBlock[] = [
    { key: 'identification', title: null, box: DANFSE_HEADER.identification, captionCaps: true, fields: [
      f('accessKey', 'CHAVE DE ACESSO DA NFS-E', [0.77, 15.30, c1, 1.48]),
      f('number', 'NÚMERO DA NFS-E', [0.67, n, c1, 2.27]), f('competence', 'COMPETÊNCIA DA NFS-E', [0.67, n, c2, 2.27]),
      f('processedAt', 'DATA E HORA DA EMISSÃO DA NFS-E', [0.67, n, c3, 2.27]),
      f('dpsNumber', 'NÚMERO DA DPS', [0.67, n, c1, 2.96]), f('dpsSeries', 'SÉRIE DA DPS', [0.67, n, c2, 2.96]),
      f('dpsIssuedAt', 'DATA E HORA DA EMISSÃO DA DPS', [0.67, n, c3, 2.96]),
      f('issuerRole', 'EMITENTE DA NFS-E', [0.67, n, c1, 3.65], { shaded: true }), f('status', 'SITUAÇÃO DA NFS-E', [0.67, n, c2, 3.65], { maxChars: 37 }),
      f('purpose', 'FINALIDADE', [0.67, n, c3, 3.65], { maxChars: 37 }),
    ] },
    { key: 'provider', title: 'PRESTADOR / FORNECEDOR', box: [0.63, n, c1, 4.34], fields: [
      ...party('provider', 4.34, 4.98, 5.62, { im: true }),
      f('provider.simples', 'Simples Nacional na Data de Competência', [0.63, n, c1, 6.28], { maxChars: 37 }),
      f('provider.simplesRegime', 'Regime de Apuração Tributária pelo SN', [0.63, wide, c3, 6.28], { maxChars: 77 }),
    ] },
    { key: 'customer', title: 'TOMADOR / ADQUIRENTE', box: [0.63, n, c1, 6.92], suppression: 'NOT_IDENTIFIED', fields: party('customer', 6.92, 7.56, 8.22, { im: true }) },
    { key: 'recipient', title: 'DESTINATÁRIO DA OPERAÇÃO', box: [0.63, n, c1, 8.86], suppression: 'NOT_IDENTIFIED', fields: party('recipient', 8.86, 9.50, 10.16, { im: false }) },
    { key: 'intermediary', title: 'INTERMEDIÁRIO DA OPERAÇÃO', box: [0.63, n, c1, 10.80], suppression: 'NOT_IDENTIFIED', fields: party('intermediary', 10.80, 11.44, 12.09, { im: true }) },
    { key: 'service', title: 'SERVIÇO PRESTADO', box: [0.63, n, c1, 12.74], fields: [
      f('service.taxCode', 'Código de Tributação Nacional / Municipal', [0.63, n, c2, 12.74]),
      f('service.nbs', 'Código da NBS', [0.63, n, c3, 12.74]),
      f('service.place', 'Local da Prestação / Sigla UF / País', [0.63, n, c4, 12.74]),
      f('service.taxCodeDescription', null, [0.38, full, c1, 13.39], { maxChars: 170 }),
      f('service.description', 'Descrição do Serviço', [0.63, full, c1, 13.79], { maxChars: 1300 }),
    ] },
    { key: 'municipal', title: 'TRIBUTAÇÃO MUNICIPAL (ISSQN)', box: [0.63, n, c1, 14.43], suppression: 'NO_ISSQN', fields: [
      f('municipal.taxation', 'Tipo de Tributação do ISSQN', [0.63, n, c2, 14.43]), // NT: Esq. 0,30 (conflito, ver aviso 2)
      f('municipal.incidence', 'Município / Sigla UF / País da Incidência do ISSQN', [0.63, wide, c3, 14.43]), // NT: Esq. 5,41
      f('municipal.specialRegime', 'Regime Especial de Tributação do ISSQN', [0.63, n, c1, 15.08]),
      f('municipal.immunity', 'Tipo de Imunidade do ISSQN', [0.63, n, c2, 15.08], { maxChars: 37 }),
      f('municipal.suspension', 'Suspensão da Exigibilidade do ISSQN', [0.63, n, c3, 15.08], { maxChars: 37 }),
      f('municipal.suspensionProcess', 'Número Processo Suspensão', [0.63, n, c4, 15.08]),
      f('municipal.benefit', 'Benefício Municipal', [0.63, n, c1, 15.73]), f('municipal.benefitAmount', 'Cálculo do BM', [0.63, n, c2, 15.73]),
      f('municipal.deductions', 'Total Deduções/Reduções', [0.63, n, c3, 15.73]), f('municipal.unconditionalDiscount', 'Desconto Incondicionado', [0.63, n, c4, 15.73]),
      f('municipal.base', 'BC ISSQN', [0.63, n, c1, 16.37]), f('municipal.rate', 'Alíquota Aplicada', [0.63, n, c2, 16.37]),
      f('municipal.withholding', 'Retenção do ISSQN', [0.63, n, c3, 16.37]), f('municipal.amount', 'ISSQN Apurado', [0.63, n, c4, 16.37]),
    ] },
    { key: 'federal', title: 'TRIBUTAÇÃO FEDERAL (EXCETO CBS)', box: [0.63, n, c1, 17.02], fields: [
      f('federal.irrf', 'IRRF', [0.63, n, c2, 17.02]), f('federal.cp', 'Contribuição Previdenciária - Retida', [0.63, n, c3, 17.02]),
      f('federal.social', 'Contribuições Sociais - Retidas', [0.63, n, c4, 17.02]),
      // Nota 6: linha impressa para competência até 2026, que é todo o escopo atual (D1).
      f('federal.pis', 'PIS - Débito Apuração Própria', [0.63, n, c1, 17.67]), f('federal.cofins', 'COFINS - Débito Apuração Própria', [0.63, n, c2, 17.67]),
      f('federal.socialDescription', 'Descrição Contrib. Sociais - Retidas', [0.63, wide, c3, 17.67]),
    ] },
    { key: 'ibsCbs', title: 'TRIBUTAÇÃO IBS / CBS', box: [0.63, n, c1, 18.32], fields: [
      f('ibsCbs.cst', 'CST / cClassTrib', [0.63, n, c2, 18.32]),
      f('ibsCbs.operation', 'Indicador de Operação / Código IBGE Incidência / Município Incidência / Sigla UF', [0.63, wide, c3, 18.32]),
      f('ibsCbs.exclusions', 'Exclusões e Reduções da Base de Cálculo', [0.63, n, c1, 18.96]), f('ibsCbs.base', 'Base de Cálculo após Exclusões e Reduções', [0.63, n, c2, 18.96]),
      f('ibsCbs.rateReductions', 'Red. Alíquota IBS / Red. Alíquota CBS', [0.63, n, c3, 18.96]), f('ibsCbs.ibsRates', 'Alíquota - IBS UF / IBS Mun', [0.63, n, c4, 18.96]),
      f('ibsCbs.ibsMunEffective', 'Alíq. Efetiva Municipal - IBS', [0.63, n, c1, 19.61]), f('ibsCbs.ibsMunAmount', 'Valor Apurado Municipal - IBS', [0.63, n, c2, 19.61]),
      f('ibsCbs.ibsUfEffective', 'Alíq. Efetiva Estadual - IBS', [0.63, n, c3, 19.61]), f('ibsCbs.ibsUfAmount', 'Valor Apurado Estadual - IBS', [0.63, n, c4, 19.61]),
      f('ibsCbs.ibsTotal', 'Valor Total Apurado - IBS', [0.63, n, c1, 20.26]), f('ibsCbs.cbsRate', 'Alíquota - CBS', [0.63, n, c2, 20.26]),
      f('ibsCbs.cbsEffective', 'Alíquota Efetiva - CBS', [0.63, n, c3, 20.26]), f('ibsCbs.cbsAmount', 'Valor Total Apurado - CBS', [0.63, n, c4, 20.26]),
    ] },
    { key: 'totals', title: 'VALOR TOTAL DA NFS-E', box: [0.67, n, c1, 20.90], fields: [
      f('totals.service', 'Valor da Operação / Serviço', [0.67, n, c2, 20.90]), f('totals.unconditionalDiscount', 'Desconto Incondicionado', [0.67, n, c3, 20.90]),
      f('totals.conditionalDiscount', 'Desconto Condicionado', [0.67, n, c4, 20.90]),
      f('totals.withheld', 'Total das Retenções (ISSQN / Federais)', [0.67, n, c1, 21.59]), f('totals.net', 'Valor Líquido da NFS-e', [0.67, n, c2, 21.59]),
      f('totals.ibsCbs', 'Total do IBS/CBS', [0.67, n, c3, 21.59]), f('totals.netPlusIbsCbs', 'Valor Líquido da NFS-e + IBS/CBS', [0.67, n, c4, 21.59], { shaded: true }),
    ] },
    { key: 'complementary', title: 'INFORMAÇÕES COMPLEMENTARES', box: [0.39, full, c1, 22.27], fields: [
      // Altura mínima 0,39; sem canhoto, ocupa até bodyBottomCm (item 2.3.3).
      f('complementary', null, [29.40 - 22.68, full, c1, 22.68], { maxChars: 2000 }),
    ] },
  ];
  ```
- [ ] **Step 4: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step C1 (complemento, achado da revisão da E6): registrar a escolha das margens.** Decisão do Arquiteto: manter as coordenadas da tabela 2.4.5 (sem mudança de comportamento).
  - Em `backend/src/fiscal/danfse-layout.ts`, acrescentar ao JSDoc do topo do arquivo, depois da frase sobre o canhoto:
    ```ts
     * Margens: o item 2.2.2 pede 0,15–0,20 cm entre o corpo e a borda, mas a tabela 2.4.5 posiciona os campos a partir de 0,30
     * com corpo de 20,40 (15,62 + 5,09 = 20,71). Prevalece a tabela, mais específica: margem de 0,30 nas quatro laterais.
    ```
    Nenhuma constante muda.
  - Rodar `npm run test -w @gestaonf/api -- nfse-production` (esperado: PASS, sem diferença no PDF) e `npm run typecheck -w @gestaonf/api` (esperado: limpo).
- [ ] **Step 5:** deixar no working tree (sem commit).

### Task 25: Conteúdo e renderização do DANFSe (teste 10)

**Files:**
- Modify: `backend/src/fiscal/nfse-pdf.ts` (substituir `nfseDocumentPdf` e o código exclusivo dele)
- Modify: `backend/src/fiscal/nfse-issuance.service.ts` (`activeDocumentsForPdf` sem `orderCode` no documento)
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste que falha.**
  ```ts
  import { PDFDocument as PdfLib } from 'pdf-lib';
  import { danfseContent, nfseDocumentPdf } from '../src/fiscal/nfse-pdf.js';
  describe('DANFSe NT 008 (teste 10)', () => {
    it('uma página por nota, QR com a chave, tarja só em tpAmb 2, marcas de status e sem número do pedido', async () => {
      enableProduction();
      const documents: Array<{ officialXml: string; status: 'AUTHORIZED' }> = [];
      for (const environment of ['HOMOLOGATION', 'PRODUCTION'] as const) {
        const world = await createWorld(db, environment);
        const sale = await createConfirmedSale(db, world);
        const { document } = await emitAndAuthorize(fiscalServices(db, world, sefinStub([])), world, sale.id);
        const content = danfseContent({ officialXml: document.officialXml, status: 'AUTHORIZED' });
        expect(content.qrUrl).toBe(`https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${document.accessKey}`);
        expect(content.banner).toBe(environment === 'HOMOLOGATION' ? 'NFS-e SEM VALIDADE JURÍDICA' : null);
        expect(content.watermark).toBeNull();
        expect(content.complementary).toContain('Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012:');
        expect(JSON.stringify(content)).not.toMatch(/Pedido|orderCode/i);
        documents.push({ officialXml: document.officialXml, status: 'AUTHORIZED' });
      }
      expect(danfseContent({ ...documents[0], status: 'CANCELLED' }).watermark).toBe('CANCELADA');
      expect(danfseContent({ ...documents[0], status: 'SUBSTITUTED' }).watermark).toBe('SUBSTITUÍDA');
      const pdf = await PdfLib.load(await nfseDocumentPdf(documents));
      expect(pdf.getPageCount()).toBe(2);
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado: FAIL, porque `danfseContent` não existe.
- [ ] **Step 3: Extração pura (`danfseContent`).** Em `nfse-pdf.ts`:
  - Remover `export type AuthorizedNfse` e o corpo atual de `nfseDocumentPdf`, junto com as constantes e funções que só ele usa (`SIMPLES`, `ISS_RETENTION`, `ISS_TAXATION`, `timestamp`). `taxId`, `money` e `date` continuam se a prévia ainda os usar; confirmar com grep.
  - Acrescentar:
  ```ts
  import QRCode from 'qrcode';
  import { DANFSE, DANFSE_BLOCKS, DANFSE_HEADER, MUNICIPALITY_MAX_CHARS, type Box } from './danfse-layout.js';

  export type AuthorizedNfse = { officialXml: string; status: 'AUTHORIZED' | 'CANCELLED' | 'SUBSTITUTED' };
  export type DanfseContent = { accessKey: string; qrUrl: string; banner: string | null; watermark: 'CANCELADA' | 'SUBSTITUÍDA' | null;
    municipality: string; generator: string; environment: string; values: Record<string, string>; suppressed: Record<string, string>; complementary: string };

  const NS = 'http://www.sped.fazenda.gov.br/nfse';
  const DASH = '-'; // nota 12: campo sem informação no XML
  const OPTIONS = {
    tpEmit: { '1': 'Prestador', '2': 'Tomador', '3': 'Intermediário' },
    ambGer: { '1': 'Prefeitura', '2': 'Sistema Nacional da NFS-e' },
    tpAmb: { '1': 'Produção', '2': 'Homologação' },
    opSimpNac: { '1': 'Não Optante', '2': 'Optante - Microempreendedor Individual (MEI)', '3': 'Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)' },
    tribISSQN: { '1': 'Operação Tributável', '2': 'Imunidade', '3': 'Exportação de Serviço', '4': 'Não Incidência' },
    tpRetISSQN: { '1': 'Não Retido', '2': 'Retido pelo Tomador', '3': 'Retido pelo Intermediário' },
    regEspTrib: { '0': 'Nenhum', '1': 'Ato Cooperado (Cooperativa)', '2': 'Estimativa', '3': 'Microempresa Municipal', '4': 'Notário ou Registrador', '5': 'Profissional Autônomo', '6': 'Sociedade de Profissionais', '9': 'Outros' },
    // [I] Confirmar no Anexo I do leiaute (aviso 3 da etapa E6); sem descrição confirmada, exibe-se o código.
    cStat: { '100': 'NFS-e Gerada', '101': 'NFS-e de Substituição Gerada', '102': 'NFS-e de Decisão Judicial ou Administrativa', '103': 'NFS-e Avulsa' },
    finNFSe: { '0': 'NFS-e regular' },
    regApTribSN: { '1': 'Regime de apuração dos tributos federais e municipal pelo Simples Nacional' },
  } as const satisfies Record<string, Record<string, string>>;
  const describe = (table: keyof typeof OPTIONS, code: string | null) => code ? (OPTIONS[table] as Record<string, string>)[code] ?? code : null;

  const children = (scope: XmlElement | undefined) => scope ? Array.from({ length: scope.childNodes.length }, (_, i) => scope.childNodes.item(i))
    .filter((node): node is XmlElement => node.nodeType === 1 && (node as XmlElement).namespaceURI === NS) : [];
  /** Caminho por filhos diretos: evita confundir infNFSe/valores com infDPS/valores. */
  const at = (scope: XmlElement | undefined, ...names: string[]) => names.reduce<XmlElement | undefined>((node, name) => children(node).find(c => c.localName === name), scope);
  const read = (scope: XmlElement | undefined, ...names: string[]) => at(scope, ...names)?.textContent?.trim() || null;

  const fmt = {
    money: (v: string | null) => v ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v)) : null,
    percent: (v: string | null) => v ? `${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : null,
    date: (v: string | null) => v ? v.slice(0, 10).split('-').reverse().join('/') : null,
    dateTime: (v: string | null) => v ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(v)).replace(',', '') : null,
    taxId: (v: string | null) => !v ? null : v.length === 14 ? v.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5') : v.length === 11 ? v.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : v,
    cep: (v: string | null) => v ? v.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1.$2-$3') : null,
    taxCode: (v: string | null) => v ? v.replace(/^(\d{2})(\d{2})(\d{2})$/, '$1.$2.$3') : null,
    nbs: (v: string | null) => v ? v.replace(/^(\d)(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3.$4') : null,
  };
  const join = (parts: Array<string | null>, separator = ' / ') => parts.some(Boolean) ? parts.map(p => p ?? DASH).join(separator) : null;
  const truncate = (text: string, max?: number) => max && text.length > max ? `${text.slice(0, max - 3)}...` : text;

  export function danfseContent(document: AuthorizedNfse): DanfseContent {
    const root = parseFiscalXml(document.officialXml).documentElement as unknown as XmlElement;
    const inf = at(root, 'infNFSe');
    const dps = at(inf, 'DPS', 'infDPS');
    if (!inf || !dps) throw new Error('XML oficial da NFS-e sem infNFSe/infDPS.');
    const accessKey = (inf.getAttribute('Id') ?? '').replace(/^NFS/, '');
    const emit = at(inf, 'emit');
    const emitCity = read(emit, 'enderNac', 'cMun');
    const emitUf = read(emit, 'enderNac', 'UF');
    const cityOf = (party: XmlElement | undefined) => {
      const ext = read(party, 'end', 'endExt', 'xCidade');
      if (ext) return ext;
      // O XML só traz o nome do município do emitente (xLocEmi); para outro município não há nome no XML (nota 12).
      return read(party, 'end', 'endNac', 'cMun') && read(party, 'end', 'endNac', 'cMun') === emitCity ? join([read(inf, 'xLocEmi'), emitUf]) : null;
    };
    const party = (prefix: string, node: XmlElement | undefined, fallback?: XmlElement) => ({
      [`${prefix}.taxId`]: fmt.taxId(read(node, 'CNPJ') ?? read(node, 'CPF') ?? read(node, 'NIF') ?? read(fallback, 'CNPJ') ?? read(fallback, 'CPF')),
      [`${prefix}.im`]: read(node, 'IM') ?? read(fallback, 'IM'),
      [`${prefix}.phone`]: read(node, 'fone') ?? read(fallback, 'fone'),
      [`${prefix}.name`]: read(node, 'xNome') ?? read(fallback, 'xNome'),
      [`${prefix}.city`]: cityOf(node) ?? (fallback ? join([read(inf, 'xLocEmi'), emitUf]) : null),
      [`${prefix}.ibgeCep`]: join([read(node, 'end', 'endNac', 'cMun') ?? read(fallback, 'enderNac', 'cMun'), fmt.cep(read(node, 'end', 'endNac', 'CEP') ?? read(fallback, 'enderNac', 'CEP')) ?? read(node, 'end', 'endExt', 'cEndPost')]),
      [`${prefix}.address`]: [read(node, 'end', 'xLgr') ?? read(fallback, 'enderNac', 'xLgr'), read(node, 'end', 'nro') ?? read(fallback, 'enderNac', 'nro'), read(node, 'end', 'xCpl') ?? read(fallback, 'enderNac', 'xCpl'), read(node, 'end', 'xBairro') ?? read(fallback, 'enderNac', 'xBairro')].filter(Boolean).join(', ') || null,
      [`${prefix}.email`]: read(node, 'email') ?? read(fallback, 'email'),
    });
    const prest = at(dps, 'prest'), toma = at(dps, 'toma'), interm = at(dps, 'interm'), dest = at(dps, 'IBSCBS', 'dest');
    const serv = at(dps, 'serv'), dpsValues = at(dps, 'valores'), tribMun = at(dpsValues, 'trib', 'tribMun'), tribFed = at(dpsValues, 'trib', 'tribFed');
    const pisCofins = at(tribFed, 'piscofins'), totals = at(inf, 'valores'), ibs = at(inf, 'IBSCBS'), ibsValues = at(ibs, 'valores'), ibsTotals = at(ibs, 'totCIBS');
    const pisCofinsWithheld = read(pisCofins, 'tpRetPisCofins') === '1';
    const sum = (...v: Array<string | null>) => v.some(Boolean) ? v.reduce((t, x) => t + Number(x ?? 0), 0).toFixed(2) : null;
    const raw: Record<string, string | null> = {
      accessKey, number: read(inf, 'nNFSe'), competence: fmt.date(read(dps, 'dCompet')), processedAt: fmt.dateTime(read(inf, 'dhProc')),
      dpsNumber: read(dps, 'nDPS'), dpsSeries: read(dps, 'serie'), dpsIssuedAt: fmt.dateTime(read(dps, 'dhEmi')),
      issuerRole: describe('tpEmit', read(dps, 'tpEmit')), status: describe('cStat', read(inf, 'cStat')), purpose: describe('finNFSe', read(dps, 'IBSCBS', 'finNFSe')),
      ...party('provider', prest, emit),
      'provider.simples': describe('opSimpNac', read(prest, 'regTrib', 'opSimpNac')), 'provider.simplesRegime': describe('regApTribSN', read(prest, 'regTrib', 'regApTribSN')),
      ...party('customer', toma), ...party('recipient', dest), ...party('intermediary', interm),
      'service.taxCode': join([fmt.taxCode(read(serv, 'cServ', 'cTribNac')), read(serv, 'cServ', 'cTribMun')]),
      'service.nbs': fmt.nbs(read(serv, 'cServ', 'cNBS')),
      'service.place': join([read(inf, 'xLocPrestacao'), read(serv, 'locPrest', 'cPaisPrestacao')]),
      'service.taxCodeDescription': read(inf, 'xTribMun') ?? read(inf, 'xTribNac'),
      'service.description': read(serv, 'cServ', 'xDescServ'),
      'municipal.taxation': describe('tribISSQN', read(tribMun, 'tribISSQN')),
      'municipal.incidence': join([read(inf, 'xLocIncid'), read(tribMun, 'cPaisResult')]),
      'municipal.specialRegime': describe('regEspTrib', read(prest, 'regTrib', 'regEspTrib')),
      'municipal.immunity': read(tribMun, 'tpImunidade'), 'municipal.suspension': read(tribMun, 'exigSusp', 'tpSusp'),
      'municipal.suspensionProcess': read(tribMun, 'exigSusp', 'nProcesso'), 'municipal.benefit': read(totals, 'tpBM'),
      'municipal.benefitAmount': fmt.money(read(totals, 'vCalcBM') ?? read(tribMun, 'BM', 'vRedBCBM')),
      'municipal.deductions': fmt.money(read(dpsValues, 'vDedRed', 'vDR') ?? read(totals, 'vCalcDR')),
      'municipal.unconditionalDiscount': fmt.money(read(dpsValues, 'vDescCondIncond', 'vDescIncond')),
      'municipal.base': fmt.money(read(totals, 'vBC')), 'municipal.rate': fmt.percent(read(totals, 'pAliqAplic')),
      'municipal.withholding': describe('tpRetISSQN', read(tribMun, 'tpRetISSQN')), 'municipal.amount': fmt.money(read(totals, 'vISSQN')),
      'federal.irrf': fmt.money(read(tribFed, 'vRetIRRF')), 'federal.cp': fmt.money(read(tribFed, 'vRetCP')),
      'federal.social': fmt.money(pisCofinsWithheld ? sum(read(tribFed, 'vRetCSLL'), read(pisCofins, 'vPis'), read(pisCofins, 'vCofins')) : read(tribFed, 'vRetCSLL')),
      'federal.pis': fmt.money(pisCofinsWithheld ? '0' : read(pisCofins, 'vPis')), 'federal.cofins': fmt.money(pisCofinsWithheld ? '0' : read(pisCofins, 'vCofins')),
      'federal.socialDescription': read(pisCofins, 'tpRetPisCofins'),
      'ibsCbs.cst': join([read(dps, 'IBSCBS', 'valores', 'trib', 'gIBSCBS', 'CST'), read(dps, 'IBSCBS', 'valores', 'trib', 'gIBSCBS', 'cClassTrib')]),
      'ibsCbs.operation': join([read(dps, 'IBSCBS', 'cIndOp'), read(ibs, 'cLocalidadeIncid'), read(ibs, 'xLocalidadeIncid')]),
      'ibsCbs.exclusions': fmt.money(sum(read(dpsValues, 'vDescCondIncond', 'vDescIncond'), read(ibsValues, 'vCalcReeRepRes'), read(totals, 'vISSQN'), read(pisCofins, 'vPis'), read(pisCofins, 'vCofins'))),
      'ibsCbs.base': fmt.money(read(ibsValues, 'vBC')),
      'ibsCbs.rateReductions': join([fmt.percent(read(ibsValues, 'uf', 'pRedAliqUF')), fmt.percent(read(ibsValues, 'mun', 'pRedAliqMun')), fmt.percent(read(ibsValues, 'fed', 'pRedAliqCBS'))]),
      'ibsCbs.ibsRates': join([fmt.percent(read(ibsValues, 'uf', 'pIBSUF')), fmt.percent(read(ibsValues, 'mun', 'pIBSMun'))]),
      'ibsCbs.ibsMunEffective': fmt.percent(read(ibsValues, 'mun', 'pAliqEfetMun')), 'ibsCbs.ibsMunAmount': fmt.money(read(ibsTotals, 'gIBS', 'gIBSMunTot', 'vIBSMun')),
      'ibsCbs.ibsUfEffective': fmt.percent(read(ibsValues, 'uf', 'pAliqEfetUF')), 'ibsCbs.ibsUfAmount': fmt.money(read(ibsTotals, 'gIBS', 'gIBSUFTot', 'vIBSUF')),
      'ibsCbs.ibsTotal': fmt.money(read(ibsTotals, 'gIBS', 'vIBSTot')), 'ibsCbs.cbsRate': fmt.percent(read(ibsValues, 'fed', 'pCBS')),
      'ibsCbs.cbsEffective': fmt.percent(read(ibsValues, 'fed', 'pAliqEfetCBS')), 'ibsCbs.cbsAmount': fmt.money(read(ibsTotals, 'gCBS', 'vCBS')),
      'totals.service': fmt.money(read(dpsValues, 'vServPrest', 'vServ')), 'totals.unconditionalDiscount': fmt.money(read(dpsValues, 'vDescCondIncond', 'vDescIncond')),
      'totals.conditionalDiscount': fmt.money(read(dpsValues, 'vDescCondIncond', 'vDescCond')), 'totals.withheld': fmt.money(read(totals, 'vTotalRet')),
      'totals.net': fmt.money(read(totals, 'vLiq')), 'totals.ibsCbs': fmt.money(sum(read(ibsTotals, 'gIBS', 'vIBSTot'), read(ibsTotals, 'gCBS', 'vCBS'))),
      'totals.netPlusIbsCbs': fmt.money(read(ibsTotals, 'vTotNF')),
    };
    const fields = DANFSE_BLOCKS.flatMap(block => block.fields).filter(field => field.key !== 'complementary');
    const values = Object.fromEntries(fields.map(field => [field.key, truncate(raw[field.key] ?? DASH, field.maxChars)]));
    const notIdentified = (title: string) => `${title} NÃO IDENTIFICADO NA NFS-e`;
    const suppressed: Record<string, string> = {};
    if (!toma) suppressed.customer = notIdentified('TOMADOR/ADQUIRENTE DA OPERAÇÃO');
    if (!dest) suppressed.recipient = toma ? 'O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO' : notIdentified('DESTINATÁRIO DA OPERAÇÃO');
    if (!interm) suppressed.intermediary = notIdentified('INTERMEDIÁRIO DA OPERAÇÃO');
    if (!tribMun || read(tribMun, 'tribISSQN') === '4') suppressed.municipal = 'TRIBUTAÇÃO MUNICIPAL (ISSQN) - OPERAÇÃO NÃO SUJEITA AO ISSQN';
    const totTrib = at(dpsValues, 'trib', 'totTrib');
    const amount = (group: string, f: (v: string | null) => string | null) => (['Fed', 'Est', 'Mun'] as const).map((sphere, i) => `${['Federais', 'Estaduais', 'Municipais'][i]}: ${f(read(totTrib, group, `${group}${sphere}`)) ?? DASH}`).join(' ; ');
    const totalsLine = `${DANFSE.totalsPrefix} ${at(totTrib, 'vTotTrib') ? amount('vTotTrib', fmt.money) : at(totTrib, 'pTotTrib') ? amount('pTotTrib', fmt.percent)
      : read(totTrib, 'pTotTribSN') ? `Simples Nacional: ${fmt.percent(read(totTrib, 'pTotTribSN'))}` : 'Federais: - ; Estaduais: - ; Municipais: -'}`;
    const extras = ([['Inf. Cont.', read(serv, 'infoCompl', 'xInfComp')], ['NFS-e Subst.', read(dps, 'subst', 'chSubstda')], ['Doc. Ref.', read(serv, 'infoCompl', 'docRef')],
      ['Cod. Obra', read(serv, 'obra', 'cObra')], ['Insc. Imob.', read(dps, 'IBSCBS', 'imovel', 'inscImobFisc')], ['Cod. Evt.', read(serv, 'atvEvento', 'idAtvEvt')],
      ['Doc. Tec.', read(serv, 'infoCompl', 'idDocTec')], ['Núm. Ped.', read(serv, 'infoCompl', 'xPed')], ['Item Ped.', read(serv, 'infoCompl', 'gItemPed', 'xItemPed')],
      ['Inf. A. T. Mun.', read(inf, 'xOutInf')]] as const).flatMap(([label, value]) => value ? [`${label}: ${value}`] : []).join(' | ');
    // Até 2.000 caracteres sem sacrificar a linha de totais, que é fixa (nota 10).
    const room = DANFSE.complementaryMax - totalsLine.length - 3;
    const complementary = extras ? `${truncate(extras, room)} | ${totalsLine}` : totalsLine;
    const tpAmb = read(dps, 'tpAmb');
    return {
      accessKey, qrUrl: `${DANFSE.qrUrl}${accessKey}`, banner: tpAmb === '2' ? DANFSE.banner : null,
      watermark: document.status === 'CANCELLED' ? 'CANCELADA' : document.status === 'SUBSTITUTED' ? 'SUBSTITUÍDA' : null,
      municipality: truncate(`Município: ${join([read(inf, 'xLocEmi'), emitUf]) ?? DASH}`, MUNICIPALITY_MAX_CHARS + 'Município: '.length),
      generator: `Ambiente Gerador: ${describe('ambGer', read(inf, 'ambGer')) ?? DASH}`, environment: `Tipo de Ambiente: ${describe('tpAmb', tpAmb) ?? DASH}`,
      values, suppressed, complementary,
    };
  }
  ```
  Na NT, o campo MUNICÍPIO não é exibido quando o item do `cTribNac` é 99. Acrescentar, antes do `return`: `const hideMunicipality = read(serv, 'cServ', 'cTribNac')?.slice(2, 4) === '99';`, e no retorno usar `municipality: hideMunicipality ? '' : …`.
- [ ] **Step 4: Renderização.** Substituir `nfseDocumentPdf`:
  ```ts
  const CM = 72 / 2.54;
  const FONT_REGULAR = fileURLToPath(new URL('./assets/fonts/LiberationSans-Regular.ttf', import.meta.url));
  const FONT_BOLD = fileURLToPath(new URL('./assets/fonts/LiberationSans-Bold.ttf', import.meta.url));
  const PAD = 1.5; // pt

  /** Um DANFSe por nota, página única cada (NT 008, 2.2), desenhado só com dados do XML. */
  export async function nfseDocumentPdf(documents: AuthorizedNfse[]): Promise<Buffer> {
    const contents = documents.map(danfseContent);
    const qrs = await Promise.all(contents.map(c => QRCode.toBuffer(c.qrUrl, { errorCorrectionLevel: 'M', margin: 0, width: 240 })));
    const pdf = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false, info: { Title: 'DANFSe' } });
    pdf.registerFont('Sans', FONT_REGULAR);
    pdf.registerFont('Sans-Bold', FONT_BOLD);
    const chunks: Buffer[] = [];
    pdf.on('data', chunk => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve, reject) => { pdf.on('end', () => resolve(Buffer.concat(chunks))); pdf.on('error', reject); });
    contents.forEach((content, i) => drawDanfse(pdf, content, qrs[i]));
    pdf.end();
    return done;
  }

  function drawDanfse(pdf: Doc, content: DanfseContent, qr: Buffer) {
    pdf.addPage({ size: 'A4', margin: 0 });
    const rect = ([h, w, x, y]: Box, dy = 0) => ({ x: x * CM, y: (y - dy) * CM, w: w * CM, h: h * CM });
    const cell = (box: Box, dy = 0, shaded = false) => {
      const r = rect(box, dy);
      if (shaded) pdf.save().rect(r.x, r.y, r.w, r.h).fill(DANFSE.shade).restore();
      pdf.lineWidth(DANFSE.linePt).strokeColor('#000').rect(r.x, r.y, r.w, r.h).stroke();
      return r;
    };
    const write = (text: string, r: { x: number; y: number; w: number; h: number }, size: number, bold = false, opts: { color?: string; align?: 'left' | 'center' | 'right'; dy?: number } = {}) =>
      pdf.font(bold ? 'Sans-Bold' : 'Sans').fontSize(size).fillColor(opts.color ?? '#000')
        .text(text, r.x + PAD, r.y + PAD + (opts.dy ?? 0), { width: r.w - 2 * PAD, height: Math.max(size, r.h - 2 * PAD - (opts.dy ?? 0)), ellipsis: true, align: opts.align ?? 'left' });

    // Marca d'água antes do conteúdo (fica por baixo): diagonal, ≥ 50 pt, cinza K35 (2.5.1 e 2.5.2).
    if (content.watermark) pdf.save().rotate(-45, { origin: [10.5 * CM, 14.85 * CM] }).font('Sans').fontSize(DANFSE.watermarkPt).fillColor(DANFSE.watermarkColor)
      .text(content.watermark, 0, 14.85 * CM - DANFSE.watermarkPt / 2, { width: 21 * CM, align: 'center' }).restore();

    // Cabeçalho (2.4.3).
    const H = DANFSE_HEADER;
    cell(H.frame, 0, true);
    const logo = rect(H.logo);
    pdf.image(NFSE_LOGO, logo.x, logo.y, { fit: [logo.w, logo.h] });
    const description = rect(H.description);
    write(DANFSE.headerTitle, description, DANFSE.headerTitlePt, true, { align: 'center' });
    write(DANFSE.headerSubtitle, description, DANFSE.headerTitlePt, true, { align: 'center', dy: 11 });
    if (content.banner) write(content.banner, description, DANFSE.headerTitlePt, true, { align: 'center', dy: 22, color: DANFSE.bannerColor });
    if (content.municipality) write(content.municipality, rect(H.municipality), DANFSE.municipalityPt);
    write(content.generator, rect(H.generator), DANFSE.environmentPt);
    write(content.environment, rect(H.environment), DANFSE.environmentPt);
    const code = rect(H.qr);
    pdf.image(qr, code.x, code.y, { width: code.w, height: code.h });
    write(DANFSE.qrNote, rect(H.qrNote), DANFSE.qrNotePt, false, { align: 'center' });

    // Blocos: um bloco suprimido (2.3) vira uma linha de 0,32 cm e os seguintes sobem; Informações Complementares cresce.
    let lift = 0;
    for (const [index, block] of DANFSE_BLOCKS.entries()) {
      const next = DANFSE_BLOCKS[index + 1];
      const blockHeight = next ? next.box[3] - block.box[3] : 0;
      const message = content.suppressed[block.key];
      if (message) {
        const r = cell([DANFSE.suppressedHeightCm, DANFSE.bodyWidthCm, DANFSE.bodyLeftCm, block.box[3]], lift, true);
        write(message, r, DANFSE.blockTitlePt, true);
        lift += blockHeight - DANFSE.suppressedHeightCm;
        continue;
      }
      if (block.title) write(block.title, cell(block.box, lift, true), DANFSE.blockTitlePt, true);
      for (const field of block.fields) {
        const grows = field.key === 'complementary';
        const box: Box = grows ? [field.box[0] + lift, field.box[1], field.box[2], field.box[3]] : field.box;
        const r = cell(box, lift, field.shaded);
        const value = grows ? content.complementary : content.values[field.key];
        if (field.label) {
          write(field.label, r, block.captionCaps ? DANFSE.identificationLabelPt : DANFSE.fieldLabelPt, true);
          write(value, r, DANFSE.contentPt, false, { dy: (block.captionCaps ? DANFSE.identificationLabelPt : DANFSE.fieldLabelPt) + 1 });
        } else write(value, r, DANFSE.contentPt);
      }
    }
    // Borda da página: 1 pt em volta do corpo (2.2.3).
    pdf.lineWidth(DANFSE.borderPt).rect(DANFSE.bodyLeftCm * CM, DANFSE.bodyTopCm * CM, DANFSE.bodyWidthCm * CM, (DANFSE.bodyBottomCm - DANFSE.bodyTopCm) * CM).stroke();
  }
  ```
  - Importar `fileURLToPath` de `node:url`.
  - O tipo `Doc` e a constante `NFSE_LOGO` já existem no arquivo. O logo atual (`assets/nfse-logo.png`) deve ser o horizontal oficial da NFS-e (2.4.3). Conferir contra a URL da NT e substituir o arquivo se for outro.
  - `layout`, `stamp` e `render` continuam sendo usados pela prévia.
- [ ] **Step 5: `activeDocumentsForPdf`.** Em `nfse-issuance.service.ts`, o `return` passa a ser `return { orderCode: sale.orderCode, documents: rows.map(row => ({ officialXml: row.officialXml, status: row.status as 'AUTHORIZED' })) };`. O `orderCode` só serve ao nome do arquivo no controller (`nfse.controller.ts:66`), não ao conteúdo.
- [ ] **Step 6: Rodar.** Executar a suíte (esperado: PASS) e o typecheck (esperado: limpo).
- [ ] **Step 7: Conferência visual.** Ela não substitui o teste.
  - Gerar um PDF de homologação com um script **temporário no scratchpad**, nunca no repositório. O script chama `nfseDocumentPdf` com o `officialXml` de uma nota do banco local de desenvolvimento.
  - Comparar com o Anexo I (avisos 1 e 2 da etapa) e registrar as diferenças no relatório da etapa.
  - Apagar o script ao terminar.
- [ ] **Step 8:** deixar no working tree (sem commit).

### Task 26: Título da prévia (D6)

**Files:**
- Modify: `backend/src/fiscal/nfse-pdf.ts:136`

- [ ] **Step 1:** em `nfsePreviewPdf`, trocar o texto `'DANFSe v2.0'` por `'Prévia da NFS-e'`. O layout da prévia continua livre, sem QR e sem chave (Spec §8). Conferir com `grep -n "DANFSe v2.0" backend/src/fiscal/nfse-pdf.ts`: o único resultado esperado é o `headerTitle` usado pelo DANFSe oficial, que fica em `danfse-layout.ts`, então em `nfse-pdf.ts` não deve sobrar nenhuma ocorrência.
- [ ] **Step 2: Rodar.** Executar a suíte e o typecheck.
- [ ] **Step 3:** deixar no working tree (sem commit).

### Decisões de plano da E6 (para o Revisor)
1. **Layout separado do conteúdo.**
   - `danfse-layout.ts` contém só os dados da NT: caixas, rótulos e limites.
   - `danfseContent` é uma função pura que transforma o XML em valores, com teste.
   - `drawDanfse` faz o desenho.

   A separação permite testar QR, tarja, marca d'água e "sem pedido" sem extrair texto do PDF. A pdfkit grava os textos como glifos, então eles não aparecem como string no arquivo.
2. **Sem canhoto.** O bloco é opcional (nota 11), e Informações Complementares ocupa o espaço até 29,40 (item 2.3.3).
3. **Supressão com deslocamento.** Blocos não aplicáveis viram uma linha de 0,32 cm, e os seguintes sobem (notas 2, 3 e 4, item 2.3.1).
   - Destinatário ausente com tomador presente vira "O DESTINATÁRIO É O PRÓPRIO TOMADOR…". Em 2026 o grupo IBSCBS ainda não existe nas nossas DPS.
   - Os blocos IBS/CBS e Federal não são suprimidos e mostram "-" (nota 12).
4. **Prestador com dados de `emit` como reserva.** A DPS emitida pelo próprio prestador pode trazer só o CNPJ em `prest`, e `emit` faz parte do XML oficial. Isso respeita "somente dados do XML".
5. **Município de partes de outra cidade mostra "-".** O XML só traz o nome do município do emitente (`xLocEmi`), e o repositório não tem tabela do IBGE. Exibir o nome exigiria uma tabela nova, fora do escopo e sem pedido.
6. **Totais aproximados para o Simples:**
   - ME/EPP com `pTotTribSN`: "Simples Nacional: x%";
   - MEI (`indTotTrib` = 0): "Federais: - ; Estaduais: - ; Municipais: -".

   A NT só prevê os três valores (nota 10). É o desvio mínimo para que a linha obrigatória sempre exista. Em 07/12/2026 o usuário deixou o formato a critério do que for mais claro para quem lê a nota; fica "Simples Nacional: x%", sem cálculo de valor fora do XML.
7. **Marcas d'água sem rota nova.** O renderizador já trata CANCELADA e SUBSTITUÍDA, mas a rota atual (`GET /sales/:id/nfse/pdf`) só entrega notas vigentes. Não foi criada rota nova, porque a Spec veda outras mudanças de interface.

---

## Etapa E7: alerta ao operador e documentação de operação (D7, RF-14, Spec §9 e §12)

**Critérios de aceite:**
- A varredura registra `nfse_operator_alert` nas três condições:
  - (a) DPS em UNKNOWN com tentativas esgotadas;
  - (b) DPS ou evento pendente há mais de 30 minutos;
  - (c) outbox `nfse.*` em FAILED.
- O log leva só IDs, sai uma vez por ocorrência e volta a sair se a condição reaparecer depois de resolvida.
- Uma outbox `nfse.process` em FAILED aciona o descarte da DPS nunca enviada.
- `docs/operations/nfse-producao.md` cobre a ativação, a reversão, a chave dos certificados, os alertas e o ensaio do transporte.
- O typecheck fica limpo.

**Risco:** uma pendência sem dono trava a empresa sem ninguém saber, ou o log é inundado.

**Mitigação:**
- Varredura a cada 5 minutos.
- Deduplicação em memória por `condição:recurso:id`.
- Teto de 200 linhas por condição.
- Descarte automático só pelas pré-condições do `discardUnsentDps`.
- Limitação aceita (Spec §9): depois de reiniciar o worker, cada ocorrência ativa é registrada uma vez de novo.

### Task 27: Varredura de alertas no worker

**Files:**
- Modify: `backend/src/jobs/nfse-worker.service.ts`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes que falham.**
  ```ts
  import { Logger } from '@nestjs/common';
  import { vi } from 'vitest'; // acrescentar ao import existente de 'vitest'
  import type { OperatorAlert } from '../src/jobs/nfse-worker.service.js';
  describe('alerta ao operador (RF-14, Spec §9)', () => {
    const mine = (alerts: OperatorAlert[], companyId: string) => alerts.filter(alert => alert.companyId === companyId);
    it('registra cada ocorrência uma vez, só com IDs, e volta a registrar quando reaparece', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const old = new Date(Date.now() - 31 * 60_000);
      const { dps: stale } = await seedEmission(db, world, sale, { dpsStatus: 'READY', number: 1 });
      await db.update(s.nfseDps).set({ updatedAt: old }).where(eq(s.nfseDps.id, stale.id));
      const { dps: exhausted } = await seedEmission(db, world, sale, { dpsStatus: 'UNKNOWN', number: 2 });
      const { document } = await seedEmission(db, world, sale, { dpsStatus: 'AUTHORIZED', number: 3 });
      const event = await seedCancellationEvent(db, world, document!.id, 'PENDING');
      await db.update(s.nfseDocumentEvents).set({ updatedAt: old }).where(eq(s.nfseDocumentEvents.id, event.id));
      const services = fiscalServices(db, world);
      const worker = new NfseWorkerService(services.database, services.processor, services.events);
      const spy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      try {
        const base = { event: 'nfse_operator_alert', companyId: world.company } as const;
        const first = mine(await worker.scanAlerts(), world.company);
        expect(first).toEqual(expect.arrayContaining([
          { ...base, condition: 'DPS_STALE', resourceType: 'nfse_dps', resourceId: stale.id },
          { ...base, condition: 'DPS_UNKNOWN_EXHAUSTED', resourceType: 'nfse_dps', resourceId: exhausted.id },
          { ...base, condition: 'EVENT_STALE', resourceType: 'nfse_document_event', resourceId: event.id },
        ]));
        expect(spy).toHaveBeenCalledWith({ ...base, condition: 'DPS_STALE', resourceType: 'nfse_dps', resourceId: stale.id });
        expect(mine(await worker.scanAlerts(), world.company)).toEqual([]);
        await db.update(s.nfseDps).set({ status: 'REJECTED' }).where(eq(s.nfseDps.id, exhausted.id));
        await worker.scanAlerts();
        await db.update(s.nfseDps).set({ status: 'UNKNOWN', nextActionAt: null }).where(eq(s.nfseDps.id, exhausted.id));
        expect(mine(await worker.scanAlerts(), world.company)).toContainEqual(expect.objectContaining({ condition: 'DPS_UNKNOWN_EXHAUSTED', resourceId: exhausted.id }));
      } finally { spy.mockRestore(); }
    });
    it('outbox nfse.process em FAILED: alerta e descarta a DPS nunca enviada (D14)', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const services = fiscalServices(db, world);
      const emission = await previewAndEmit(services, world, sale.id);
      const [dps] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id));
      await db.update(s.integrationOutbox).set({ state: 'FAILED' }).where(and(eq(s.integrationOutbox.topic, 'nfse.process'), eq(s.integrationOutbox.aggregateId, dps.id)));
      const worker = new NfseWorkerService(services.database, services.processor, services.events);
      const spy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      try {
        expect(mine(await worker.scanAlerts(), world.company)).toContainEqual(expect.objectContaining({ condition: 'OUTBOX_FAILED', resourceType: 'integration_outbox' }));
      } finally { spy.mockRestore(); }
      expect((await dpsRow(db, dps.id)).status).toBe('REJECTED');
      const [job] = await db.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.aggregateId, dps.id));
      expect(job.state).toBe('COMPLETED');
    });
  });
  ```
  A varredura lê todas as empresas do banco compartilhado da suíte, por isso as asserções filtram por `companyId`.
- [ ] **Step 2: Rodar.** `npm run test -w backend -- nfse-production`. Esperado: FAIL, porque `scanAlerts` não existe.
- [ ] **Step 3: Implementar.** Em `nfse-worker.service.ts`:
  - imports:
    - acrescentar `isNull` e `like` ao import de `drizzle-orm`;
    - `DPS_IN_PROGRESS` e `EVENT_IN_PROGRESS` de `../fiscal/sale-fiscal-state.js`;
    - `NFSE_MESSAGES` já está importado desde a Task 17.
  - Depois dos imports:
    ```ts
    export type OperatorAlert = {
      event: 'nfse_operator_alert';
      condition: 'DPS_UNKNOWN_EXHAUSTED' | 'DPS_STALE' | 'EVENT_STALE' | 'OUTBOX_FAILED';
      resourceType: 'nfse_dps' | 'nfse_document_event' | 'integration_outbox';
      resourceId: string;
      companyId: string;
    };
    // Spec §9: varredura a cada 5 minutos; pendência parada há mais de 30 minutos. Teto por condição para não inundar o log.
    const ALERT_SCAN_INTERVAL_MS = 5 * 60_000;
    const ALERT_STALE_AFTER_MS = 30 * 60_000;
    const ALERT_SCAN_LIMIT = 200;
    const alertKey = (alert: OperatorAlert) => `${alert.condition}:${alert.resourceType}:${alert.resourceId}`;
    ```
  - Na classe, novos campos:
    ```ts
    /** Ocorrências já registradas. Um worker só (Spec §9): depois de reiniciar, cada ocorrência ativa é registrada uma vez de novo. */
    private readonly alerted = new Set<string>();
    private lastAlertScan = 0;
    ```
  - Em `tick`, trocar `this.dispatchOne()` por `this.cycle()`. Novo método:
    ```ts
    private async cycle() {
      await this.dispatchOne();
      if (Date.now() - this.lastAlertScan < ALERT_SCAN_INTERVAL_MS) return;
      this.lastAlertScan = Date.now();
      await this.scanAlerts();
    }
    ```
  - Novo método público, usado pelos testes:
    ```ts
    /** Registra `nfse_operator_alert` (só IDs) para cada ocorrência nova e descarta a DPS cujo `nfse.process` falhou sem envio (D14). */
    async scanAlerts(now = new Date()): Promise<OperatorAlert[]> {
      const db = this.database.db;
      const cutoff = new Date(now.getTime() - ALERT_STALE_AFTER_MS);
      const [exhausted, staleDps, staleEvents, failed] = await Promise.all([
        db.select({ id: nfseDps.id, companyId: nfseDps.companyId }).from(nfseDps).where(and(eq(nfseDps.status, 'UNKNOWN'), isNull(nfseDps.nextActionAt))).limit(ALERT_SCAN_LIMIT),
        db.select({ id: nfseDps.id, companyId: nfseDps.companyId }).from(nfseDps).where(and(inArray(nfseDps.status, [...DPS_IN_PROGRESS]), lt(nfseDps.updatedAt, cutoff))).limit(ALERT_SCAN_LIMIT),
        db.select({ id: nfseDocumentEvents.id, companyId: nfseDocumentEvents.companyId }).from(nfseDocumentEvents).where(and(inArray(nfseDocumentEvents.status, [...EVENT_IN_PROGRESS]), lt(nfseDocumentEvents.updatedAt, cutoff))).limit(ALERT_SCAN_LIMIT),
        db.select({ id: integrationOutbox.id, topic: integrationOutbox.topic, payload: integrationOutbox.payload }).from(integrationOutbox).where(and(like(integrationOutbox.topic, 'nfse.%'), eq(integrationOutbox.state, 'FAILED'))).limit(ALERT_SCAN_LIMIT),
      ]);
      for (const job of failed) {
        if (job.topic !== 'nfse.process') continue;
        const companyId = String(job.payload.companyId ?? ''), dpsId = String(job.payload.dpsId ?? '');
        const [dps] = await db.select({ lastError: nfseDps.lastError }).from(nfseDps).where(and(eq(nfseDps.companyId, companyId), eq(nfseDps.id, dpsId))).limit(1);
        // Pré-condições no próprio descarte: DPS com indício de envio continua pendente e segue no alerta para reconciliação.
        await this.processor.discardUnsentDps(companyId, dpsId, dps?.lastError ?? 'O processamento da nota foi interrompido antes do envio. Nada foi emitido.');
      }
      const alert = (condition: OperatorAlert['condition'], resourceType: OperatorAlert['resourceType']) => (row: { id: string; companyId: string }): OperatorAlert =>
        ({ event: 'nfse_operator_alert', condition, resourceType, resourceId: row.id, companyId: row.companyId });
      const found = [
        ...exhausted.map(alert('DPS_UNKNOWN_EXHAUSTED', 'nfse_dps')),
        ...staleDps.map(alert('DPS_STALE', 'nfse_dps')),
        ...staleEvents.map(alert('EVENT_STALE', 'nfse_document_event')),
        ...failed.map(job => alert('OUTBOX_FAILED', 'integration_outbox')({ id: job.id, companyId: String(job.payload.companyId ?? '') })),
      ];
      const fresh = found.filter(item => !this.alerted.has(alertKey(item)));
      // Só as ocorrências ainda ativas ficam no conjunto; uma condição que some e volta é registrada de novo.
      this.alerted.clear();
      for (const item of found) this.alerted.add(alertKey(item));
      for (const item of fresh) this.logger.error(item);
      return fresh;
    }
    ```
  - Os índices parciais da 0069 (Task 22) cobrem os predicados de status das três primeiras consultas.
  - Se o typecheck acusar o tipo de `payload` (jsonb), usar o mesmo acesso `job.payload.companyId` que `dispatchOne` já usa. Não usar `any`.
- [ ] **Step 4: Rodar.** Executar a suíte (esperado: PASS, inclusive o teste do worker da Task 17, que não passa pela varredura) e o typecheck (esperado: limpo).
- [ ] **Step C1 (complemento, achado da revisão da E7): teste da inanição e do encerramento.** No `describe('alerta ao operador (RF-14, Spec §9)')`:
  ```ts
  it('linhas FAILED antigas não escondem o gatilho de descarte, e as já resolvidas são encerradas', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    // Mais linhas FAILED do que o teto da varredura, todas MAIS NOVAS que o gatilho e sem recurso resolvido:
    // na ordem DESC do alerta elas ocupam o teto inteiro, e só a consulta própria de candidatos alcança o gatilho.
    const noise = await db.insert(s.integrationOutbox).values(Array.from({ length: 201 }, (_, i) => {
      const documentId = randomUUID();
      return { topic: 'nfse.archive', aggregateId: documentId, payload: { companyId: world.company, documentId }, state: 'FAILED', attempts: 8, createdAt: new Date(Date.now() - i * 1000) };
    })).returning({ id: s.integrationOutbox.id });
    try {
      // Gatilho do descarte: DPS RESERVED nunca enviada com nfse.process em FAILED.
      const emission = await previewAndEmit(services, world, sale.id);
      const [dps] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emission.id));
      // Gatilho antigo (1 dia), atrás das 201 FAILED mais novas: fora do teto do alerta.
      await db.update(s.integrationOutbox).set({ state: 'FAILED', createdAt: new Date(Date.now() - 86_400_000) }).where(and(eq(s.integrationOutbox.topic, 'nfse.process'), eq(s.integrationOutbox.aggregateId, dps.id)));
      // Linha FAILED já resolvida: DPS autorizada por outra tarefa (reconciliação).
      const { dps: resolved } = await seedEmission(db, world, await createConfirmedSale(db, world), { dpsStatus: 'AUTHORIZED', number: 50 });
      const [stale] = await db.insert(s.integrationOutbox).values({ topic: 'nfse.process', aggregateId: resolved.id, payload: { companyId: world.company, dpsId: resolved.id }, state: 'FAILED', attempts: 8, lastError: 'falhou antes' }).returning();
      const worker = new NfseWorkerService(services.database, services.processor, services.events);
      const spy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      try {
        const alerts = (await worker.scanAlerts()).filter(alert => alert.companyId === world.company);
        expect(alerts.map(alert => alert.resourceId)).not.toContain(stale.id);
      } finally { spy.mockRestore(); }
      expect((await dpsRow(db, dps.id)).status).toBe('REJECTED');
      const [closed] = await db.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.id, stale.id));
      expect(closed).toMatchObject({ state: 'COMPLETED', lastError: 'falhou antes' });
      expect(closed.completedAt).not.toBeNull();
      const [archive] = await db.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.id, noise[0].id));
      expect(archive.state).toBe('FAILED'); // recurso não resolvido: continua pendente e alertável
    } finally {
      await db.delete(s.integrationOutbox).where(inArray(s.integrationOutbox.id, noise.map(row => row.id)));
    }
  });
  ```
  - Se ainda não estiverem importados, acrescentar `inArray` (de `drizzle-orm`) e `randomUUID`.
  - O `finally` remove as 201 linhas, porque o banco da suíte é compartilhado.
- [ ] **Step C2: rodar** `npm run test -w @gestaonf/api -- nfse-production`. Esperado: FAIL na asserção `REJECTED`, porque a linha não é vista atrás do teto, e na asserção `COMPLETED`.
- [ ] **Step C3: implementar** em `backend/src/jobs/nfse-worker.service.ts`.
  - Imports: `desc` e `exists` de `drizzle-orm`; `nfseDocuments` de `@gestaonf/database/schema`.
  - No início de `scanAlerts`, antes do `Promise.all`:
    ```ts
    // Ciclo de vida da FAILED: a reconciliação cria tarefa nova; a antiga é encerrada quando o recurso chega ao destino final (last_error preservado).
    const aggregate = integrationOutbox.aggregateId;
    await db.update(integrationOutbox).set({ state: 'COMPLETED', completedAt: now }).where(and(eq(integrationOutbox.state, 'FAILED'), or(
      and(eq(integrationOutbox.topic, 'nfse.process'), exists(db.select({ id: nfseDps.id }).from(nfseDps).where(and(eq(nfseDps.id, aggregate), inArray(nfseDps.status, ['AUTHORIZED', 'REJECTED']))))),
      and(eq(integrationOutbox.topic, 'nfse.event'), exists(db.select({ id: nfseDocumentEvents.id }).from(nfseDocumentEvents).where(and(eq(nfseDocumentEvents.id, aggregate), inArray(nfseDocumentEvents.status, ['REGISTERED', 'REJECTED']))))),
      and(eq(integrationOutbox.topic, 'nfse.archive'), exists(db.select({ id: nfseDocuments.id }).from(nfseDocuments).where(and(eq(nfseDocuments.id, aggregate), eq(nfseDocuments.archiveStatus, 'ARCHIVED'))))),
    )));
    ```
  - No `Promise.all`:
    - acrescentar `.orderBy(desc(integrationOutbox.createdAt))` à consulta `failed`;
    - acrescentar uma quinta consulta, `discardable`:
      ```ts
      db.select({ dpsId: nfseDps.id, companyId: nfseDps.companyId, lastError: nfseDps.lastError }).from(integrationOutbox)
        .innerJoin(nfseDps, eq(nfseDps.id, integrationOutbox.aggregateId))
        .where(and(eq(integrationOutbox.topic, 'nfse.process'), eq(integrationOutbox.state, 'FAILED'), statusIn(nfseDps.status, ['RESERVED', 'READY']), isNull(nfseDps.sentAt)))
        .orderBy(asc(integrationOutbox.createdAt)).limit(ALERT_SCAN_LIMIT),
      ```
    - Se `statusIn` não aceitar a lista literal, usar `inArray`. As duas consultas novas não dependem dos índices parciais.
  - Trocar o laço `for (const job of failed) {…}` por:
    ```ts
    // D14 por outbox FAILED: candidatos próprios, sem disputar o teto do alerta. Pré-condições só no descarte (indício de envio = recusa).
    for (const row of discardable) await this.processor.discardUnsentDps(row.companyId, row.dpsId, row.lastError ?? 'O processamento da nota foi interrompido antes do envio. Nada foi emitido.');
    ```
    - Remover a constante `UUID` se ficar sem uso: o `companyId` agora vem da DPS.
    - O alerta `OUTBOX_FAILED` continua montado a partir de `failed`, lido antes do descarte. Assim a ocorrência é registrada uma vez, como na decisão 5 da E7.
- [ ] **Step C4: rodar** a suíte (esperado: PASS, inclusive os testes anteriores da Task 27) e `npm run typecheck -w @gestaonf/api` (esperado: limpo).
- [ ] **Step C5: prova de mutação.** É manual e deve ser desfeita em seguida; registrar o resultado na entrega.
  - (a) No descarte, voltar a iterar `failed` (a consulta do alerta, `DESC` com teto de 200) em vez de `discardable`. Esperado: FAIL em `expect((await dpsRow(db, dps.id)).status).toBe('REJECTED')`, com `expected 'RESERVED' to be 'REJECTED'`. O gatilho, de 1 dia atrás, fica atrás das 201 linhas mais novas e não entra no teto. (Ajustado após a revisão da E8: com o ruído mais antigo que o gatilho, essa mutação sobrevivia.)
  - (b) Remover o `update` de encerramento. Esperado: FAIL em `COMPLETED`.
  - Restaurar e esperar PASS.
- [ ] **Step C6 (complemento, achado da revisão da E8): aplicar o ajuste do C1 e provar a mutação (a).**
  1. Aplicar as duas substituições do Step C1 em `backend/tests/nfse-production.test.ts`: o ruído fica mais novo e o gatilho ganha `createdAt` de 1 dia atrás.
  2. Rodar `npm run test -w @gestaonf/api -- nfse-production`. Esperado: PASS.
  3. Mutação temporária em `backend/src/jobs/nfse-worker.service.ts`: o laço de descarte volta a iterar `failed`, como antes da correção, com o `companyId` e o `dpsId` do payload de cada `nfse.process`. Rodar de novo. Esperado: FAIL no teste "linhas FAILED antigas não escondem o gatilho de descarte…", com `expected 'RESERVED' to be 'REJECTED'`.
  4. Restaurar o laço sobre `discardable` e rodar de novo. Esperado: PASS.
  5. Registrar na entrega as duas saídas: FAIL com a mutação e PASS sem ela. Deixar no working tree, sem commit.
- [ ] **Step 5:** deixar no working tree (sem commit).

### Task 28: `docs/operations/nfse-producao.md`

**Files:**
- Create: `docs/operations/nfse-producao.md`

- [ ] **Step 1: Conferir os dados citados.**
  - Antes de escrever, confirmar no código:
    - o nome das variáveis de rotação da chave: `rg -n "FISCAL_CERTIFICATE_ENCRYPTION" backend/src/fiscal/certificate.service.ts` (Spec §9 cita `KEY_ID` e `PREVIOUS_KEYS`, linhas 141 e 161);
    - as rotas de reconciliação: `nfse.controller.ts`, `POST /fiscal/nfse/dps/:id/reconcile` e `POST /fiscal/nfse/document-events/:id/reconcile`.
  - Usar no documento os nomes exatos encontrados. **Nunca copiar valores do `.env`.**
- [ ] **Step 2: Escrever o documento** com as seções abaixo, nesta ordem. É texto operacional, sem repetir a Spec.
  ```markdown
  # NFS-e: nota real (produção)

  ## Quando usar
  Ativação da emissão real (tpAmb 1), reversão, chave dos certificados e resposta aos alertas `nfse_operator_alert`.
  Escopo: competências até 12/2026 (a partir de 01/01/2027 a emissão é bloqueada até a adequação ao IBS/CBS).

  ## Ativação
  1. Confirmar no Portal Nacional a publicação dos endpoints da SEFIN e do ADN para o leiaute 1.02 e do pacote XSD 1.02 de produção. Registrar URL, data e versão.
  2. Conferir no Swagger de produção: `POST /nfse`, `GET /dps/{id}`, `GET /nfse/{chave}`, `POST`/`GET` de eventos e os campos `dpsXmlGZipB64`, `nfseXmlGZipB64`, `pedidoRegistroEventoXmlGZipB64` e o formato da consulta de eventos. Divergência = ajuste em `backend/src/fiscal/nfse-national.client.ts` antes de seguir.
  3. Copiar o pacote oficial, sem alterações, para `backend/src/fiscal/contracts/production-<AAAAMMDD>/`.
  4. Preencher a entrada `PRODUCTION` de `backend/src/fiscal/nfse-environments.ts`: `contractId: 'national-production-<AAAAMMDD>'`, `schemaDir: 'production-<AAAAMMDD>'`, `allowedHost: '<host publicado>'`. As tabelas `services.json` e `nbs-codes.json` continuam únicas.
  5. No `.env` do servidor: `NFSE_SEFIN_PRODUCTION_URL=<base publicada>` e `NFSE_PRODUCTION_ENABLED=true`. Reiniciar API e worker.
  6. Rodar `npm run test -w backend -- nfse-production` e `npm run typecheck -w backend`.
  7. Empresa piloto: Tipo de emissão = Produção; criar a série de produção com o próximo número livre (perguntar se o CNPJ já emitiu por outro software); executar o teste de conexão.
  8. Emitir a nota piloto de baixo valor, competência 12/2026. Conferir no Portal Nacional, baixar XML e DANFSe, escanear o QR Code e comparar o DANFSe com o Anexo I da NT 008. Na comparação com o Anexo I, a margem impressa é de 0,30 cm, conforme as posições da tabela 2.4.5. O item 2.2.2 pede de 0,15 a 0,20 cm. Esse desvio é conhecido e aceito. Só reabrir se a SEFIN ou o município apontarem a margem.
  9. Cancelar uma nota piloto e conferir no Portal.

  ## Reversão
  `NFSE_PRODUCTION_ENABLED=false` e reiniciar API e worker. A emissão em produção passa a mostrar "Emissão de nota real indisponível no momento. Contate o suporte."
  Com a nota real desligada, **nenhuma chamada** é feita à SEFIN de produção, nem consulta:
  - DPS ainda não enviadas são descartadas automaticamente ao serem processadas.
  - DPS com resultado incerto e cancelamentos pendentes **ficam travados**: as tentativas automáticas se esgotam sem consultar e geram `DPS_UNKNOWN_EXHAUSTED` / `EVENT_STALE` (e `OUTBOX_FAILED`). As empresas afetadas mostram "Nota travada, aguarde." até a reconciliação.
  - As rotas de reconciliação também não consultam enquanto a nota real estiver desligada.

  Depois de religar (`NFSE_PRODUCTION_ENABLED=true` e reinício), reconciliar cada recurso dos alertas: `POST /fiscal/nfse/dps/:id/reconcile` e `POST /fiscal/nfse/document-events/:id/reconcile`.

  ## Ensaio do transporte (antes da ativação)
  A classificação de falhas de transporte (certificado recusado × falha de conexão × incerto) foi inferida do comportamento do TLS. Um servidor que recusa o certificado do cliente pode não enviar alerta TLS: em teste local, com TLS 1.3 o cliente vê o handshake concluído e depois `ECONNRESET`; com TLS 1.2 o `ECONNRESET` chega antes do handshake terminar.

  1. Registrar as versões de TLS aceitas pela SEFIN (homologação e, quando publicada, produção):
     `openssl s_client -connect <host>:443 -tls1_3 </dev/null` e o mesmo com `-tls1_2`. Anotar qual handshake conclui.
  2. Em homologação, com um certificado A1 de outro CNPJ (ou vencido) carregado numa empresa de teste e com a validação local da prontidão contornada só para o ensaio, executar o teste de conexão e uma emissão. Registrar: status HTTP (se houver), `code` do erro Node, versão TLS negociada e o estado final da DPS.
  3. Interpretar:
     | Observado | Comportamento do sistema | Ação |
     |---|---|---|
     | HTTP 401/403 | Certificado recusado; DPS descartada com o texto de certificado | Nenhuma |
     | Alerta TLS (`ERR_SSL_*ALERT*`) já listado | Idem | Nenhuma |
     | Alerta TLS não listado | Resultado incerto (consulta) | Acrescentar o código em `CLIENT_CERTIFICATE_ALERTS` e repetir o ensaio |
     | `ECONNRESET` antes do handshake (TLS 1.2) | Falha de conexão; novas tentativas e descarte com o texto de conexão | Aceito: seguro, só a mensagem é genérica |
     | `ECONNRESET` depois do handshake (TLS 1.3) | Resultado incerto: DPS em UNKNOWN, empresa com "Nota travada, aguarde." até esgotar as consultas e gerar `DPS_UNKNOWN_EXHAUSTED` | Aceito: não é possível provar que o pedido não foi lido; **não reclassificar**. Seguir o procedimento abaixo |
  4. Procedimento quando houver `DPS_UNKNOWN_EXHAUSTED` ou falhas de conexão repetidas numa empresa: executar o teste de conexão da empresa. Se ele falhar no transporte e outra empresa funcionar no mesmo ambiente, tratar como certificado recusado: pedir ao cliente um A1 válido, enviá-lo, repetir o teste de conexão e só então `POST /fiscal/nfse/dps/:id/reconcile` (a consulta com o certificado válido resolve a DPS como autorizada ou a mantém para análise no Portal Nacional).
  5. Registrar data, ambiente, versão TLS e o resultado de cada linha observada neste documento.

  ## Chave dos certificados
  - O que protege: `<variável confirmada no Step 1>` cifra os certificados A1 das empresas no banco.
  - Rotação: `<variáveis KEY_ID / PREVIOUS_KEYS confirmadas no Step 1>`; as chaves anteriores continuam válidas para leitura.
  - Onde guardar: cofre de senhas com cópia offline; nunca no repositório (`.env` está no `.gitignore`). Usar uma chave própria para o ambiente de nota real, diferente da de desenvolvimento.
  - Restauração: restaurar o dump e a chave num banco isolado e rodar a prontidão fiscal até o certificado ser lido.
  - Perda da chave: os clientes reenviam os certificados; XMLs e documentos não se perdem.

  ## Alertas `nfse_operator_alert`
  Registrados pelo worker a cada 5 minutos, uma vez por ocorrência, só com IDs (`condition`, `resourceType`, `resourceId`, `companyId`).
  | condition | Significado | Ação |
  |---|---|---|
  | DPS_UNKNOWN_EXHAUSTED | Resultado incerto e consultas automáticas esgotadas | Se a nota real estiver desligada, religar primeiro (sem ela nenhuma consulta é feita). Depois, `POST /fiscal/nfse/dps/:id/reconcile`; se persistir, consultar a DPS no Portal Nacional |
  | DPS_STALE | DPS pendente há mais de 30 min (a empresa fica com "Nota travada, aguarde.") | Verificar o worker e a outbox; depois, reconciliar |
  | EVENT_STALE | Cancelamento pendente há mais de 30 min | Se a nota real estiver desligada, religar primeiro. Depois, `POST /fiscal/nfse/document-events/:id/reconcile` |
  | OUTBOX_FAILED | Tarefa fiscal falhou nas tentativas automáticas | DPS nunca enviada é descartada automaticamente. Tarefa cujo recurso já chegou ao destino final é encerrada na varredura seguinte. Nos demais casos, reconciliar o recurso do payload (a reconciliação cria uma tarefa nova) |
  Limitação: depois de reiniciar o worker, cada ocorrência ainda ativa é registrada uma vez de novo.
  ```
  Substituir os dois marcadores `<… confirmada(s) no Step 1>` pelos nomes reais encontrados. Esses marcadores são instruções deste plano e não podem ficar no arquivo final.
- [ ] **Step 3: Conferir.** Rodar `rg -n "<variáve" docs/operations/nfse-producao.md`. Esperado: nenhum resultado.
- [ ] **Step 4:** deixar no working tree (sem commit).

### Decisões de plano da E7 (para o Revisor)
1. **A varredura roda no mesmo ciclo single-flight do worker** (`cycle`, depois de `dispatchOne`). Não há um segundo timer, e por isso não existe concorrência entre a varredura e o processamento no mesmo processo.
2. **`scanAlerts` devolve as ocorrências novas.** O teste confere o conteúdo pelo retorno e o log por spy no `Logger`. O formato é o objeto que vai para o log, só com IDs (D7).
3. **Deduplicação por substituição do conjunto.** A cada varredura, o `Set` passa a conter exatamente as ocorrências ativas. Isso cumpre "chaves que deixaram de ocorrer são removidas" sem uma etapa separada de limpeza.
4. **Motivo do descarte vindo da outbox FAILED:** usa o `lastError` atual da DPS, que normalmente é o último erro de preparação ou o texto fixo de conexão. Sem ele, usa um texto neutro. A Spec não fixa texto para esse gatilho.
5. **O alerta OUTBOX_FAILED é registrado mesmo quando o descarte resolve a DPS.** A ocorrência existiu, e na varredura seguinte ela some do conjunto, sem repetir.
6. **O documento de operação inclui o ensaio do transporte.** Isso fecha o [I] da Spec §7.2 e o risco "Classificação TLS" da §13 com um procedimento verificável antes da ativação.

---

## Etapa E8: frontend, situação atual da nota (D12, RF-09 na tela, RF-16)

**Critérios de aceite:**
- O editor de venda e o painel lateral não têm mais bloco fiscal.
- Estes arquivos foram apagados e nenhum import deles sobrou: `NfseSaleActions.tsx`, `NfseEmissionHistory.tsx`, `NfseDocumentActions.tsx`, `DanfsePreview.tsx`, `danfse-preview.css` e `assets/nfse-logo.png`.
- Botão da linha:
  - mostra **"Emitir substituta"** quando a venda está em SUBSTITUTION e o usuário tem `correct`;
  - mostra **"Nota travada, aguarde."**, desabilitado, quando `companyLocked` está ligado e existe emissão possível, e consulta o estado periodicamente;
  - o aviso de falha traz o motivo e não diz mais "Abra o pedido…".
- Menu ⋯:
  - **"Ver motivo da rejeição"** aparece enquanto a última emissão estiver rejeitada;
  - "Substituir" some enquanto a empresa estiver travada;
  - "Cancelar" não muda.
- O texto de ajuda do Tipo de emissão está atualizado.
- Typecheck limpo nos dois workspaces; suíte `nfse-production` verde.

**Risco:** o usuário perde uma capacidade que só existia no bloco removido, ou a lista dispara consultas demais.

**Mitigação:**
- O motivo da rejeição vem no estado da venda (Task 31). Assim, nenhuma requisição extra é feita por linha.
- A consulta periódica por trava só acontece nas linhas que oferecem emissão, a cada 10 s.
- As lacunas que a Spec não decidiu viraram as Tasks 35 e 36, aprovadas pelo usuário em 07/12/2026.

**Árvore e donos de estado:**
- `SalesPage` é dono do `toast` (`role="status"`).
- `NfseRowAction` tem `opening`, `sentAt` e a mutação `emit`.
- `SaleActionsMenu` tem `nfseAction` e o estado do dropdown.
- O estado fiscal é dado de servidor, na query `['nfse-state', companyId, saleId]`, compartilhada pelo botão da linha e pelo menu. Tudo o mais é derivado no render: `canEmit`, os rótulos, `rejection` e `substitutionAllowed`.
- Não entram efeitos novos. O efeito que já existe em `NfseRowAction` sincroniza o resultado do polling depois do envio e só fica mais simples.

**Renderização e animação:**
- Não há animação nova. O spinner já existente usa `transform`, que só custa composição, e já respeita `prefers-reduced-motion` em `nfse.css:124`.
- O custo de interação é baixo: a mudança de rótulo afeta só o botão da linha.

**Cliques repetidos:** enquanto `emit.isPending` ou `sentAt` estiverem ativos, o botão fica desabilitado. A garantia final é do servidor, com trava e transação: o teste 8 da Task 14 prova uma única reserva com `Promise.allSettled`.

**Testes de frontend:** o projeto não tem runner unitário de frontend, e os testes são temporários por regra. A verificação é o typecheck mais o roteiro manual da Task 38. O backend do novo campo é coberto pela suíte permanente (Task 31).

### Task 29: Extrair os auxiliares para `nfse-helpers.ts` (refatoração sem mudança de comportamento)

**Files:**
- Create: `frontend/src/features/fiscal/nfse-helpers.ts`
- Modify:
  - `frontend/src/features/fiscal/NfseSaleActions.tsx`
  - `frontend/src/features/fiscal/NfseRowAction.tsx:6`
  - `frontend/src/features/fiscal/NfseEmissionHistory.tsx:4`
  - `frontend/src/features/fiscal/NfseDocumentActions.tsx:5`
  - `frontend/src/features/sales/SaleActionsMenu.tsx:9`
  - `frontend/src/features/sales/SalesPage.tsx:16`
  - `frontend/src/features/sales/SaleDetailPanel.tsx:12`

- [ ] **Step 1: Criar `nfse-helpers.ts`.** Mover para ele, **sem alterar o código**, as linhas 13 a 46 de `NfseSaleActions.tsx`: `NfsePermissions`, `nfsePermissions`, `openPdfTab` (continua privada), `openNfsePreviewPdf`, `openNfseDocumentPdf` e `download`. Cabeçalho do arquivo:
  ```ts
  import { api } from '../../api/client';
  import type { PermissionView } from '../permissions/usePermissions';
  /** Auxiliares de NFS-e da lista de vendas (botão da linha e menu ⋯): permissões, PDFs em nova guia e download. */
  ```
- [ ] **Step 2: Atualizar os imports.**
  - Os quatro arquivos de `features/fiscal` importam de `./nfse-helpers`. `NfseSaleActions.tsx` importa `nfsePermissions`, `openNfsePreviewPdf`, `openNfseDocumentPdf`, `download` e `type NfsePermissions`. Esses imports são temporários, porque o arquivo sai na Task 30.
  - `SaleActionsMenu` e `SalesPage` importam de `../fiscal/nfse-helpers`.
  - `SaleDetailPanel` mantém a linha 12, temporariamente, como `import { NfseSaleActions } from '../fiscal/NfseSaleActions'; import { nfsePermissions } from '../fiscal/nfse-helpers';`.
- [ ] **Step 3: Rodar** `npm run typecheck -w frontend`. Esperado: limpo.
- [ ] **Step 4:** deixar no working tree (sem commit).

### Task 30: Remover o bloco fiscal do editor e do painel e apagar os componentes sem uso

**Files:**
- Modify:
  - `frontend/src/features/sales/SaleEditor.tsx` (linhas 13, 327-330 e 373)
  - `frontend/src/features/sales/SaleDetailPanel.tsx` (linhas 12 e 83)
  - `frontend/src/features/sales/sales.css` (linhas 54-58)
  - `frontend/src/features/fiscal/nfse.css`
- Delete:
  - `frontend/src/features/fiscal/NfseSaleActions.tsx`
  - `NfseEmissionHistory.tsx`
  - `NfseDocumentActions.tsx`
  - `DanfsePreview.tsx`
  - `danfse-preview.css`
  - `frontend/src/assets/nfse-logo.png`

- [ ] **Step 1: `SaleEditor.tsx`.**
  - Remover o import `NfseSaleActions` (linha 13).
  - Remover o JSX `{confirmedEdit && <div className="sale-editor-fiscal-actions">…</div>}` (linha 373).
  - Remover a constante `fiscalDirty` (linhas 327-330), que só servia a esse bloco. Com `noUnusedLocals`, o typecheck acusaria a sobra.
  - Manter:
    - `nfseState` (linha 114) e o `lockReason` (linha 335), que não fazem parte do bloco;
    - `ruleChanged`, que segue em uso na linha 130.
- [ ] **Step 2: `SaleDetailPanel.tsx`.** Remover o import de `NfseSaleActions` e a linha 83 (`{sale.data.status === 'CONFIRMED' && <NfseSaleActions … />}`). O `SaleActionsMenu` do cabeçalho continua recebendo `nfse`.
- [ ] **Step 3: Apagar os arquivos.** Remover os 3 componentes, mais `DanfsePreview.tsx` e `danfse-preview.css`, que eram usados só pelo `NfseDialog` dentro de `NfseSaleActions.tsx:9`.
  - Antes de apagar `frontend/src/assets/nfse-logo.png`, rodar `rg -n "nfse-logo" frontend/src`. Esperado: só o import de `DanfsePreview.tsx`, que também sai.
  - O backend tem uma cópia própria (`backend/src/fiscal/nfse-pdf.ts:12`) e não é afetado.
  - `NfseActionForm.tsx` **fica**: `NfseActionDialog` é usado por `SaleActionsMenu.tsx:8`.
- [ ] **Step 4: CSS sem uso.**
  - Remover de `sales.css` as linhas 54 a 58 (`.sale-editor-fiscal-actions…`).
  - Para `nfse.css`, listar as classes órfãs:
    ```bash
    for c in $(grep -o '\.nfse-[a-z0-9_-]*' frontend/src/features/fiscal/nfse.css | sort -u | sed 's/^\.//'); do rg -q --glob '*.tsx' --glob '*.ts' -- "$c" frontend/src || echo "$c"; done
    ```
  - Remover só as regras em que **todos** os seletores aparecem na lista.
  - Ficam obrigatoriamente: `.nfse-backdrop`, `.nfse-dialog*`, `.nfse-alert`, `.nfse-action-form`, `.nfse-row*` e `@keyframes nfse-row-spin`, além da regra de movimento reduzido.
- [ ] **Step 5: Rodar.**
  - `npm run typecheck -w frontend`. Esperado: limpo.
  - `rg -n "NfseSaleActions|NfseEmissionHistory|NfseDocumentActions|DanfsePreview|NfseDialog|sale-editor-fiscal-actions|nfse-sale-actions|DANFSe v2.0|Confirmar emissão em homologação" frontend/src`. Esperado: nenhum resultado.
- [ ] **Step 6:** deixar no working tree (sem commit).

### Task 31: `lastRejection` no estado fiscal da venda e os tipos do frontend

**Files:**
- Modify:
  - `backend/src/fiscal/nfse-issuance.service.ts` (`get`, linhas 80-96; `state`, linhas 99-113)
  - `frontend/src/api/nfse.types.ts:16-18`
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste que falha.**
  ```ts
  describe('estado fiscal da venda para a lista (RF-16)', () => {
    it('lastRejection traz o lastError só enquanto a última emissão estiver rejeitada', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const { issuance } = fiscalServices(db, world);
      expect((await issuance.state(world.company, sale.id)).lastRejection).toBeNull();
      const { dps } = await seedEmission(db, world, sale, { dpsStatus: 'REJECTED', number: 1 });
      await db.update(s.nfseDps).set({ lastError: 'Motivo da SEFIN' }).where(eq(s.nfseDps.id, dps.id));
      // Ordem determinística entre as duas solicitações.
      await db.update(s.nfseEmissionRequests).set({ createdAt: new Date(Date.now() - 60_000) }).where(eq(s.nfseEmissionRequests.id, dps.emissionId));
      expect((await issuance.state(world.company, sale.id)).lastRejection).toBe('Motivo da SEFIN');
      await seedEmission(db, world, sale, { dpsStatus: 'AUTHORIZED', number: 2 });
      expect((await issuance.state(world.company, sale.id)).lastRejection).toBeNull();
    });
  });
  ```
- [ ] **Step 2: Rodar** `npm run test -w backend -- nfse-production`. Esperado: FAIL (`lastRejection` é `undefined`).
- [ ] **Step 3: Implementar no backend.**
  - Em `nfse-issuance.service.ts`, no nível do módulo:
    ```ts
    /** Situação da solicitação a partir das suas DPS: uma regra para o histórico (`get`) e para o estado da venda (`state`). */
    const emissionStatus = (states: string[]) => states.every(s => s === 'AUTHORIZED') ? 'AUTHORIZED' : states.some(s => s === 'AUTHORIZED') ? 'PARTIAL'
      : states.every(s => s === 'REJECTED') ? 'REJECTED' : states.some(s => s === 'UNKNOWN') ? 'UNKNOWN' : 'PROCESSING';
    ```
  - Em `get`, trocar a expressão da linha 84 por `const status = emissionStatus(rows.map(r => r.dps.status));`.
  - Em `state`, antes do `return`:
    ```ts
    const [latest] = await this.database.db.select({ id: nfseEmissionRequests.id }).from(nfseEmissionRequests)
      .where(and(eq(nfseEmissionRequests.companyId, companyId), eq(nfseEmissionRequests.saleId, saleId))).orderBy(desc(nfseEmissionRequests.createdAt)).limit(1);
    const latestDps = latest ? await this.database.db.select({ status: nfseDps.status, lastError: nfseDps.lastError }).from(nfseDps)
      .where(and(eq(nfseDps.companyId, companyId), eq(nfseDps.emissionId, latest.id))).orderBy(asc(nfseDps.dpsNumber)) : [];
    /** Motivo da última emissão, só enquanto ela estiver rejeitada (menu ⋯ "Ver motivo da rejeição" e aviso da linha). */
    const lastRejection = latestDps.length && emissionStatus(latestDps.map(d => d.status)) === 'REJECTED' ? latestDps.find(d => d.lastError)?.lastError ?? null : null;
    ```
  - No objeto devolvido, acrescentar `lastRejection` ao lado de `companyLocked` (Task 13).
- [ ] **Step 4: Tipos do frontend.** Em `nfse.types.ts`, `NfseSaleState` ganha `companyLocked: boolean; lastRejection: string | null;`.
  - O tipo mora aqui, e `api/client.ts` só o importa. A Spec cita `client.ts`, mas a fonte única do contrato é este arquivo.
- [ ] **Step 5: Rodar** a suíte (esperado: PASS), `npm run typecheck -w backend` e `npm run typecheck -w frontend` (esperado: limpos).
- [ ] **Step 6:** deixar no working tree (sem commit).

### Task 32: Botão da linha: "Emitir substituta", "Nota travada, aguarde." e aviso com o motivo

**Files:**
- Modify:
  - `frontend/src/features/fiscal/nfse-helpers.ts`
  - `frontend/src/features/fiscal/NfseRowAction.tsx`
  - `frontend/src/features/fiscal/nfse.css` (linha 121)

- [ ] **Step 1: Auxiliar de texto.** Em `nfse-helpers.ts`:
  ```ts
  /** `lastError` traz o texto fixo na 1ª linha e o detalhe da SEFIN nas seguintes; o aviso mostra tudo numa linha. */
  export const oneLine = (text: string) => text.replace(/\s*\n\s*/g, '; ');
  ```
  Em `NfseRowAction.tsx`, as duas ocorrências de `.replace(/\s*\n\s*/g, '; ')` (linhas 34 e 51) passam a usar `oneLine(...)`.
- [ ] **Step 2: Consulta periódica.** Import de `nfsePermissions`, `oneLine`, `openNfseDocumentPdf` e `openNfsePreviewPdf` vindo de `./nfse-helpers`; `Lock` de `lucide-react`. Constantes do módulo:
  ```ts
  /** Andamento da própria venda (rápido) e trava por pendência em outra venda da empresa (D8; só nas linhas que oferecem emissão). */
  const IN_PROGRESS_POLL_MS = 4000;
  const COMPANY_LOCKED_POLL_MS = 10_000;
  ```
  No `useQuery`:
  ```ts
  refetchInterval: query => { const data = query.state.data; return data?.inProgress ? IN_PROGRESS_POLL_MS : data?.companyLocked && data.emitMode ? COMPANY_LOCKED_POLL_MS : false; }
  ```
- [ ] **Step 3: Aviso do resultado.** Substituir o corpo do efeito (linhas 37 a 46) pelo trecho abaixo. Sai a busca de `nfseEmissions` e sai o texto "Abra o pedido para ver o motivo".
  ```ts
  useEffect(() => {
    const data = state.data;
    if (sentAt === null || !data || state.dataUpdatedAt <= sentAt || data.inProgress) return;
    setSentAt(null);
    if (data.hasActiveDocuments && data.emitMode === null) { onNotice(`NFS-e do pedido #${orderCode} autorizada.`); return; }
    onNotice(data.lastRejection ? `A NFS-e do pedido #${orderCode} não foi autorizada: ${oneLine(data.lastRejection)}` : `A NFS-e do pedido #${orderCode} não foi autorizada.`);
  }, [sentAt, state.data, state.dataUpdatedAt, orderCode, onNotice]);
  ```
- [ ] **Step 4: Rótulos.** Trocar `canIssue` (linha 57) e a cadeia de botões (linhas 65 a 67) pelo trecho abaixo. `busy`, `canPreview` e o botão de andamento continuam como estão.
  ```ts
  const { emitMode, companyLocked } = state.data;
  /** Mesma regra de chave do servidor: emissão nova exige `issue`; a substituta, `correct` (D7). */
  const canEmit = emitMode === 'ISSUE' ? nfse.issue : emitMode === 'SUBSTITUTION' && nfse.correct;
  const substitute = emitMode === 'SUBSTITUTION';
  ```
  ```tsx
  else if (canEmit && companyLocked) button = <button type="button" className="nfse-row-action is-locked" disabled aria-label={`Nota travada, aguarde. ${label}`}><Lock size={13} aria-hidden="true" /> Nota travada, aguarde.</button>;
  else if (canEmit) button = <button type="button" className="nfse-row-action nfse-row-action--emit" onClick={() => emit.mutate()} aria-label={substitute ? `Emitir substituta da ${label}` : `Emitir ${label}`}><Send size={13} aria-hidden="true" /> {substitute ? 'Emitir substituta' : 'Emitir NFS-e'}</button>;
  else if (state.data.hasActiveDocuments) button = /* "Visualizar nota", sem alteração */;
  ```
  - A mutação `emit` (prévia em segundo plano seguida de emissão) serve aos dois modos. O servidor decide o tipo pelo estado da venda.
  - Atualizar o JSDoc do componente para citar a substituta e a trava.
- [ ] **Step 5: CSS.** Em `nfse.css:121`, trocar o seletor por `.nfse-row-action.is-busy, .nfse-row-action.is-locked` e acrescentar `.nfse-row-action.is-locked { cursor: not-allowed; }`.
  - O botão travado não pode herdar o `:hover` de `--emit`. Por isso ele não usa essa classe.
  - Custo: só repintura do botão.
- [ ] **Step 6: Rodar** `npm run typecheck -w frontend`. Esperado: limpo.
- [ ] **Step 7:** deixar no working tree (sem commit).

### Task 33: Menu ⋯: "Ver motivo da rejeição" e substituição respeitando a trava

**Files:**
- Modify: `frontend/src/features/sales/SaleActionsMenu.tsx`

- [ ] **Step 1: Valores derivados.**
  - Import: `download`, `oneLine` e `type NfsePermissions` de `../fiscal/nfse-helpers`.
  - Depois de `nfseIdle` (linha 75):
    ```ts
    const rejection = nfse?.confirmed ? nfseState.data?.lastRejection ?? null : null;
    /** Substituir obedece à trava da empresa (D8); cancelar não entra nela. */
    const substitutionAllowed = nfseIdle && !nfseState.data?.companyLocked;
    ```
  - Linha 76: acrescentar `&& !rejection` à condição de `return null`.
  - Linha 99: trocar `nfseIdle &&` por `substitutionAllowed &&`. A linha 100 (Cancelar) **não muda**.
- [ ] **Step 2: Item novo.** Depois do `documents.map(...)` (linha 101), dentro do painel:
  ```tsx
  {rejection && <>
    {(documents.length > 0 || actions.edit || actions.finance || actions.remove || actions.discard) && <div role="separator" className="dropdown-separator" />}
    <button type="button" role="menuitem" className="dropdown-item" onClick={() => choose(() => nfse?.onNotice(`Motivo da rejeição da NFS-e do pedido #${orderCode}: ${oneLine(rejection)}`))}>Ver motivo da rejeição</button>
  </>}
  ```
  - O aviso usa o `onNotice` que já existe:
    - na lista, o toast `role="status"` (`SalesPage.tsx:275`);
    - no painel lateral, `setError` (`role="alert"`).
  - O item é um `menuitem` nativo (`<button>`), como os vizinhos. O teclado segue o `useDropdown`, sem alteração.
- [ ] **Step 3: Rodar** `npm run typecheck -w frontend`. Esperado: limpo.
- [ ] **Step 4:** deixar no working tree (sem commit).

### Task 34: Texto de ajuda do Tipo de emissão

**Files:**
- Modify: `frontend/src/features/companies/CompanyPage.tsx:238`

- [ ] **Step 1:** trocar `'Emissão em produção ainda não disponível.'` por `'Notas reais, com validade jurídica.'`. O texto de homologação continua `'Notas de teste, sem validade jurídica.'`.
  - Quando a nota real está indisponível, quem informa é a prévia e a prontidão, com o texto fixo de `PRODUCTION_UNAVAILABLE` (D5). O cadastro não repete esse aviso.
- [ ] **Step 2: Rodar** `npm run typecheck -w frontend` e `rg -n "ainda não disponível" frontend/src/features/companies`. Esperado: limpo e nenhum resultado.
- [ ] **Step 3:** deixar no working tree (sem commit).

### Task 35 (aprovada pelo usuário em 07/12/2026): botão de NFS-e no cartão mobile

**Files:**
- Modify:
  - `frontend/src/features/sales/SalesPage.tsx:263`
  - `frontend/src/features/sales/sales.css` (perto da linha 176)

- [ ] **Step 1:** no `sales-mobile-card-wrap`, depois do `<button className="sales-mobile-card">`, inserir `<NfseRowAction sale={sale} access={accessFor(sale.companyId)} onNotice={setToast} />`.
- [ ] **Step 2:** acrescentar em `sales.css` a regra `.sales-mobile-card-wrap>.nfse-row{position:absolute;right:12px;bottom:12px}`.
  - O componente já devolve `null` quando não há ação.
  - O `stopPropagation` da raiz impede que o clique abra o cartão.
- [ ] **Step 3: Rodar** o typecheck do frontend. Conferir em 375 px de largura que o botão não cobre o valor.
- [ ] **Step 4:** deixar no working tree (sem commit).

### Task 36 (aprovada pelo usuário em 07/12/2026): "Desistir da substituição" no menu ⋯

**Files:**
- Modify: `frontend/src/features/sales/SaleActionsMenu.tsx`

- [ ] **Step 1:** adicionar ao componente:
  ```ts
  const queryClient = useQueryClient();
  const substitution = nfse?.confirmed ? nfseState.data?.substitution ?? null : null;
  const discardSubstitution = useMutation({ mutationFn: (documentId: string) => api.discardNfseSubstitution(companyId, documentId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['nfse-state', companyId, nfse?.saleId] }),
    onError: cause => nfse?.onNotice(cause instanceof Error && cause.message ? cause.message : 'Não foi possível desistir da substituição.') });
  ```
  O import vem de `@tanstack/react-query`.
- [ ] **Step 2:** junto ao item "Substituir" do documento cujo `id === substitution?.documentId`, com `nfseIdle && nfse?.permissions.correct`, adicionar o item `Desistir da substituição`, com `disabled={discardSubstitution.isPending}`, que chama `choose(() => discardSubstitution.mutate(substitution.documentId))`.
  - A desistência não passa pela trava da empresa: ela não cria pendência e só fecha uma substituição aberta.
- [ ] **Step 3: Rodar** o typecheck do frontend.
- [ ] **Step 4:** deixar no working tree (sem commit).

### Decisões de plano da E8 (para o Revisor)
1. **`lastRejection` no `GET /sales/:id/nfse/state` (desvio declarado da D12, "só frontend").**
   - Sem esse campo, o menu ⋯ não tem como saber, no render, que a última emissão foi rejeitada.
   - As alternativas eram piores:
     - buscar `nfse-emissions` para cada linha: N requisições na lista;
     - buscar ao abrir o menu: o item apareceria depois e o menu poderia abrir vazio.
   - O campo é aditivo, na mesma rota que a Spec já altera (`companyLocked`), e nenhuma rota muda.
   - A regra de situação da solicitação foi extraída para `emissionStatus` e serve ao `get` e ao `state`: uma regra, um lugar.
   - O efeito da linha também deixou de chamar `nfseEmissions`.
2. **Consulta periódica por trava a cada 10 s**, só nas linhas com `emitMode` (as que exibem o botão travado). O andamento próprio segue a cada 4 s. Isso limita a carga numa lista com muitas vendas da mesma empresa.
3. **"Substituir" oculto enquanto a empresa está travada**, e não desabilitado. É o padrão já usado com `nfseIdle`, e o motivo aparece no botão da linha.
4. **`DanfsePreview.tsx`, `danfse-preview.css` e `nfse-logo.png` do frontend apagados.** Eles só eram usados pelo `NfseDialog` removido. Isso cumpre "renomear DANFSe v2.0 da prévia" no frontend, e a renomeação no PDF do backend está na Task 26. As regras órfãs de `nfse.css` saem com uma verificação mecânica.
5. **O tipo fica em `api/nfse.types.ts`**, a fonte única de `NfseSaleState`, e não em `client.ts` como a Spec cita.
6. **Texto de ajuda de produção: "Notas reais, com validade jurídica."** A Spec não fixa o texto. Ele não é aviso de produção na prévia nem no botão (D5).
7. **Capacidades que somem junto com o bloco (D12):**
   - a competência manual e o "Total aproximado dos tributos do Simples (%)" da prévia: opcionais; a emissão da linha já funciona sem eles;
   - o download da prévia em PDF: continua como "Prévia NFS-e" na linha;
   - "Retomar" e "Consultar resultado": previstos na Spec;
   - **"Desistir da substituição"** e **a emissão no celular**: não foram decididos pela Spec e viraram as Tasks 35 e 36, aprovadas pelo usuário em 07/12/2026.
8. **Frontend sem teste automatizado.** Não há runner unitário e os testes são temporários por regra. A cobertura é o typecheck, o build e o roteiro manual. A parte de servidor do novo campo está na suíte permanente.
9. Base frontend carregada para esta parte: módulos 00, 01, 02, 04, 07, 08, 09, 11 e 12.

**Perguntas respondidas pelo usuário em 07/12/2026:**
1. Botão de NFS-e no cartão mobile: **sim** (Task 35).
2. "Desistir da substituição" no menu ⋯: **sim** (Task 36).

---

## Etapa E9: fechamento

**Critérios de aceite:**
- Restam só os testes permitidos.
- Nenhum resíduo dos textos e componentes removidos.
- Suíte, typecheck dos dois workspaces, build do frontend e `db:check` verdes.
- Roteiro manual de UI executado e registrado na entrega.

**Risco:** sobra um auxiliar temporário, ou uma regressão aparece fora da suíte, por exemplo em `nero-sales`.

### Task 37: Limpeza de temporários e varredura de resíduos

**Files:**
- Delete: apenas arquivos **criados na execução deste Plan** que não estejam na lista permitida.

- [ ] **Step 1:** rodar `git status --porcelain -- backend/tests frontend`.
  - Os únicos testes novos permitidos deste Plan são `backend/tests/nfse-production.test.ts`, `backend/tests/nfse-fixtures.ts` e `backend/tests/fixtures/xsd-alt/DPS_v9.99.xsd` (D9; o último entrou pelo Step 5.1, achado da revisão da E1).
  - **Não tocar** nos arquivos que já estavam fora do controle de versão antes deste Plan: `crm-meetings-intx.test.ts`, `nero-crm-fixture.ts`, `nero-crm-tools.test.ts` e `nero-local-time.test.ts`. Eles são de outras funcionalidades.
- [ ] **Step 2: Resíduos.**
  ```bash
  rg -n "NFSE_CONTRACT\b|transportRefusal|DANFSe v2.0|Abra o pedido para ver o motivo|ainda não disponível|ainda não está disponível" backend/src frontend/src
  rg -n "fiscalSeriesId" backend/src/sales
  ```
  Esperado:
  - primeiro comando: nenhum resultado;
  - segundo: só o schema da API, que aceita e ignora o campo (D11).
- [ ] **Step C1 (complemento, achado da E9): artigos de ajuda alinhados ao fluxo atual.**
  - A pasta `backend/src/support/help/` é consumida pela busca de ajuda e pelo assistente de suporte (`support/help-catalog.ts`, `support.controller.ts`, `support-chat.service.ts` e `support/tools/help.tool.ts`). Texto errado ali vira orientação errada ao usuário.
  - Substituir o conteúdo integral dos três arquivos abaixo pelo texto deste Plan.
  - `backend/src/support/help/emitir-nfse.md`:
    ```markdown
    ---
    id: emitir-nfse
    titulo: Como emitir uma NFS-e
    rota: portal_servicos
    palavras-chave: [nota, nfse, nfs-e, emitir, emissão, nota fiscal, nota real, produção, homologação, prévia, nota travada, rejeição, tipo de emissão]
    ---
    ## O que é
    A NFS-e é emitida a partir de um pedido confirmado no **Portal de Serviços**, pelo emissor nacional (SEFIN Nacional). O ambiente da nota segue o **Tipo de emissão** da empresa, em **Cadastros › Empresa**:
    - **Homologação**: notas de teste, sem validade jurídica. O PDF sai com a tarja "NFS-e SEM VALIDADE JURÍDICA".
    - **Produção**: notas reais, com validade jurídica.

    Trocar o Tipo de emissão vale para as próximas emissões. Uma nota já emitida continua no ambiente em que foi emitida, e o cancelamento e a substituição dela também.

    ## Antes de emitir
    - **Certificado digital** A1 ativo da empresa, cadastrado em **Cadastros › Empresa** (veja o artigo sobre certificado digital).
    - **Dados fiscais da empresa** completos: CNPJ válido, município com código IBGE e a **Opção pelo Simples Nacional** (MEI ou ME/EPP).
    - Uma **série da NFS-e** ativa do mesmo ambiente do Tipo de emissão, em **Fiscal › Séries e numeração**. Para a nota real, se o CNPJ já emitiu NFS-e por outro sistema, configure o **Próximo número da DPS** depois do último número usado.
    - O serviço vendido precisa ter o **Código de tributação nacional (cTribNac)** preenchido em **Cadastros › Serviços**.
    - O cliente (tomador) deve ter o cadastro completo, com documento e endereço quando a nota exigir.
    - A regra em **Fiscal › Controle de tributação** é opcional: ela só sugere os percentuais de impostos na venda.

    ## Passo a passo
    1. Abra o **Portal de Serviços** e localize o pedido na lista **Lançamentos**.
    2. Se o pedido estiver como **Rascunho**, abra-o e clique em **Confirmar pedido**. A nota só é emitida de pedido confirmado.
    3. Se quiser conferir antes, clique em **Prévia NFS-e**, na coluna **Ações** do pedido. A prévia abre em uma nova guia, não envia nada ao governo e não consome numeração.
    4. Clique em **Emitir NFS-e**, na mesma linha. No celular, o botão fica no cartão do pedido. É preciso ter a permissão **Emitir NFS-e**.
    5. O botão mostra **Emitindo…** enquanto a nota é processada. No fim aparece o aviso "NFS-e do pedido #… autorizada." ou o motivo da recusa.
    6. Depois de autorizada, o botão passa a se chamar **Visualizar nota** e abre o PDF da nota em uma nova guia. Para baixar o XML, use o menu **⋯** do pedido e clique em **Baixar XML da NFS-e**.

    ## Problemas comuns
    - "Nota travada, aguarde.": a empresa tem outra nota ou outro cancelamento em processamento. O botão volta a funcionar sozinho quando esse processamento termina. Nenhuma ação é necessária.
    - A emissão foi recusada antes do envio: o aviso lista todas as pendências de uma vez (empresa, cliente, serviço ou série). Corrija o que for indicado e clique em **Emitir NFS-e** de novo.
    - "Série não encontrada": cadastre ou ative, em **Fiscal › Séries e numeração**, uma série do mesmo ambiente do **Tipo de emissão** da empresa.
    - "Essa numeração já está preenchida, busque a sequência correta para emitir a nota": esse número de DPS já foi usado, normalmente por outro sistema. Em **Fiscal › Séries e numeração**, aumente o **Próximo número da DPS** e emita de novo.
    - Nota não autorizada: no menu **⋯** do pedido, clique em **Ver motivo da rejeição**. Corrija o que for indicado e clique em **Emitir NFS-e** de novo. Cada tentativa usa um número novo.
    - "Emissão de nota real indisponível no momento. Contate o suporte.": a emissão em produção está temporariamente desligada. Fale com o suporte. Nada foi emitido.
    - "Não foi possível conectar à SEFIN Nacional. Nada foi emitido. Tente novamente em alguns minutos.": falha de comunicação com o emissor nacional. Tente novamente mais tarde.
    - "A SEFIN Nacional recusou o certificado da empresa. Nada foi emitido. Confira se o certificado A1 é o e-CNPJ da empresa e está válido.": cadastre um certificado A1 válido da própria empresa em **Cadastros › Empresa**.
    - "Notas com competência a partir de 01/01/2027 ainda não podem ser emitidas: o GestãoNF está se adequando ao IBS/CBS do Simples Nacional.": por enquanto só é possível emitir notas com competência até 31/12/2026.
    - O pedido já tem uma nota de homologação e você quer a nota real: cancele a nota de homologação (veja o artigo sobre cancelar ou substituir), aguarde o cancelamento terminar, confira se o **Tipo de emissão** está como **Produção** e clique em **Emitir NFS-e**.
    - O botão **Emitir NFS-e** não aparece: seu usuário não tem a permissão **Emitir NFS-e**, ou o pedido não está confirmado.
    ```
  - `backend/src/support/help/cancelar-substituir-nfse.md`:
    ```markdown
    ---
    id: cancelar-substituir-nfse
    titulo: Como cancelar ou substituir uma NFS-e
    rota: portal_servicos
    palavras-chave: [cancelar nota, cancelamento, substituir nota, substituição, emitir substituta, desistir da substituição, nfse autorizada, nota errada, corrigir nota]
    ---
    ## O que é
    Depois que uma NFS-e é autorizada, você pode **cancelar** a nota ou **substituí-la** por outra corrigida. As ações ficam no menu **⋯** do pedido no **Portal de Serviços**. Cancelar exige a permissão **Cancelar NFS-e**, e substituir exige **Corrigir NFS-e (substituição)**. O cancelamento e a substituição usam sempre o ambiente em que a nota foi emitida (Homologação ou Produção).

    - **Cancelar**: a nota é cancelada no ambiente nacional e **não pode ser desfeita**. A venda continua confirmada e o financeiro não muda. Depois do cancelamento, você pode emitir outra nota, se precisar.
    - **Substituir**: a venda fica editável para você corrigir o que for preciso e emitir uma nota substituta. A nota atual só deixa de valer quando a nova for autorizada. Para MEI e ME/EPP, a competência, o tomador e o valor do serviço não podem mudar. Se o erro estiver em um deles, cancele a nota e emita outra.

    ## Passo a passo
    Para cancelar:
    1. No **Portal de Serviços**, abra o menu **⋯** do pedido e clique em **Cancelar NFS-e**.
    2. Escolha o **Motivo** (**Erro na emissão**, **Serviço não prestado** ou **Outros**).
    3. Escreva a **Justificativa**, com no mínimo 15 e no máximo 255 caracteres.
    4. Clique em **Confirmar cancelamento**. Enquanto o cancelamento estiver em andamento, o botão do pedido mostra **Processando…** e o menu **⋯** oferece apenas **Baixar XML da NFS-e**.

    Para substituir:
    1. No menu **⋯** do pedido, clique em **Substituir NFS-e**.
    2. Escolha o **Motivo** da substituição. Para "Correção de dados da nota (outros)", a **Justificativa** é obrigatória (15 a 255 caracteres). Nos demais motivos, ela é opcional.
    3. Clique em **Abrir substituição**.
    4. No menu **⋯**, clique em **Editar**, corrija a venda e salve. Se o erro estiver nos cadastros, corrija-os.
    5. Na linha do pedido, clique em **Emitir substituta**. Quando a substituta for autorizada, o botão volta a ser **Visualizar nota** e mostra a nova nota.
    6. Para desistir antes de emitir a substituta, abra o menu **⋯** e clique em **Desistir da substituição**.

    ## Problemas comuns
    - O menu não mostra **Cancelar NFS-e** ou **Substituir NFS-e**: seu usuário precisa da permissão correspondente, e a nota precisa estar autorizada, sem cancelamento ou emissão em andamento no pedido. A substituição só está disponível quando a venda tem exatamente uma nota ativa. Nos outros casos, cancele e emita de novo.
    - **Substituir NFS-e** sumiu do menu e o botão do pedido mostra "Nota travada, aguarde.": a empresa tem outra nota ou outro cancelamento em processamento. O cancelamento não fica bloqueado por isso, só a substituição. Aguarde.
    - "O prazo definido pelo município para cancelar esta nota terminou. Solicite a análise fiscal do cancelamento no Portal Nacional da NFS-e.": o cancelamento precisa ser pedido diretamente no Portal Nacional da NFS-e.
    - "O prazo definido pelo município para substituir esta nota terminou. Solicite a análise fiscal do cancelamento no Portal Nacional da NFS-e.": a substituição não é mais aceita. Peça a análise do cancelamento no Portal Nacional.
    - Depois do cancelamento, a nota continuou ativa e o menu voltou a oferecer **Cancelar NFS-e**: o ambiente nacional recusou o cancelamento, e a nota continua válida. Confira o motivo e a justificativa e tente novamente, ou procure o suporte.
    - A justificativa não é aceita: ela precisa ter pelo menos 15 caracteres. O contador mostra quantos você já digitou.
    ```
  - `backend/src/support/help/series-nfse.md`:
    ```markdown
    ---
    id: series-nfse
    titulo: Como configurar as séries da NFS-e
    rota: fiscal_series
    palavras-chave: [série, séries, numeração, dps, próximo número, série padrão, homologação, produção, nota real, editar série, série não encontrada]
    ---
    ## O que é
    A série e o próximo número identificam cada declaração (DPS) que o sistema envia ao emissor nacional. Cada série pertence a um ambiente: **Homologação** (teste) ou **Produção** (nota real). Na emissão, o sistema usa a série padrão do ambiente definido no **Tipo de emissão** da empresa (**Cadastros › Empresa**). Quando há apenas uma série compatível, ela é usada automaticamente. Use uma série exclusiva do GestãoNF para evitar repetir números usados em outro sistema.

    A tela fica em **Fiscal › Séries e numeração** e está disponível para quem tem a permissão **Séries e numeração**.

    ## Passo a passo
    1. No menu da esquerda, abra **Fiscal** e clique em **Séries e numeração**.
    2. Antes de tudo, confira se a empresa tem CPF/CNPJ e município preenchidos em **Cadastros › Empresa**. Sem isso, o botão de cadastrar série fica desativado.
    3. Em **Nova série**, escolha o **Ambiente**: o mesmo do **Tipo de emissão** da empresa (**Homologação** para testar, **Produção** para a nota real).
    4. Informe o número da **Série** (de 1 a 49999) e o **Próximo número da DPS** (o primeiro número que será usado). Para a nota real, se o CNPJ já emitiu NFS-e por outro sistema, use um número depois do último já usado.
    5. Clique em **Cadastrar série**. A numeração só é consumida quando você emite uma nota.
    6. Com duas ou mais séries compatíveis disponíveis, use **Usar esta série na emissão** para escolher outra. A série escolhida aparece como **Padrão**.
    7. Clique na série cadastrada para abrir **Editar série**. Você pode corrigir o número da série e o próximo número da DPS enquanto a série estiver sem histórico. Depois disso, só é permitido aumentar o próximo número da DPS, e a alteração aparece em **Histórico da numeração** no modal.
    8. Para remover uma série sem histórico, clique em **Excluir** e confirme. Séries com reservas de DPS ou avanços de numeração ficam no histórico.

    ## Problemas comuns
    - "Série não encontrada": não há série ativa do ambiente do **Tipo de emissão** da empresa. Cadastre uma série desse ambiente ou ative a existente. Se houver mais de uma, selecione a que deseja usar.
    - "Essa numeração já está preenchida, busque a sequência correta para emitir a nota": edite a série e aumente o **Próximo número da DPS** para depois do último número já usado. Depois, emita de novo.
    - O botão **Cadastrar série** está desativado: complete CPF/CNPJ e município em **Cadastros › Empresa**.
    ```
- [ ] **Step C2: verificar resíduos.** Rodar:
  ```bash
  rg -n "Confirmar emissão em homologação|Confirmar substituição em homologação|Ver NFS-e|Atualizar prévia|ainda não está disponível|apenas no ambiente de homologação|apenas para o ambiente de homologação|Consultar resultado do cancelamento|Configure uma série padrão para emitir|no alto da tela|vinculadas a vendas|define o ambiente da emissão|Pré-visualizar NFS-e" backend/src/support/help/emitir-nfse.md backend/src/support/help/cancelar-substituir-nfse.md backend/src/support/help/series-nfse.md
  ```
  Esperado: nenhum resultado. (Restrito aos 3 artigos de NFS-e: o termo "no alto da tela" aparece legitimamente em `permissoes-e-acesso.md` e `usuarios.md`.)
- [ ] **Step C3: verificar que o catálogo carrega.** Os artigos são lidos na inicialização da API, e um frontmatter inválido impede o boot. Não há teste da pasta. A partir de `backend/`, rodar:
  ```bash
  npx tsx --eval "import('./src/support/help-catalog.ts').then(({ SupportHelpCatalog }) => { const c = SupportHelpCatalog.load(); console.log(['emitir-nfse','cancelar-substituir-nfse','series-nfse'].map(id => c.get(id)?.titulo).join(' | ')); })"
  ```
  Esperado: `Como emitir uma NFS-e | Como cancelar ou substituir uma NFS-e | Como configurar as séries da NFS-e`, sem exceção.
- [ ] **Step C4:** no roteiro manual da Task 38, incluir o item 9, "Ajuda: buscar 'emitir nota' e abrir o artigo; os botões citados existem na tela".
- [ ] **Step 3:** deixar no working tree (sem commit).

### Task 38: Verificação final

- [ ] **Step 1:** com `npm run infra:up` ativo, rodar a partir da raiz:
  ```bash
  npm run test -w backend -- nfse-production
  npm run test -w backend -- nero-sales
  npm run typecheck -w backend
  npm run typecheck -w frontend
  npm run build -w frontend
  npm run db:check -w backend/database
  ```
  Esperado: tudo verde. O projeto não tem script de lint, o que diverge da §11 da Spec ("lint"). Registrar isso na entrega.
- [ ] **Step 2: Roteiro manual de UI** (homologação, empresa de teste, `/portal-de-servicos`). Registrar o resultado de cada item:
  1. Venda confirmada sem nota: "Emitir NFS-e" → "Emitindo…" → toast "autorizada".
  2. Abrir o editor e o painel lateral: não há bloco fiscal; o cabeçalho e o menu ⋯ continuam.
  3. Menu ⋯ → Substituir → motivo; a linha mostra "Emitir substituta"; emitir; toast "autorizada"; a nota anterior não aparece.
  4. Venda A em andamento: a venda B sem nota mostra "Nota travada, aguarde." desabilitado e libera sozinha em até cerca de 10 s depois da conclusão; em B, "Substituir" some do menu e "Cancelar" continua.
  5. Forçar uma rejeição (por exemplo, avançar a série para um número já usado): o toast traz o motivo; o menu ⋯ mostra "Ver motivo da rejeição", e o item some depois de uma emissão autorizada.
  6. Teclado: Tab até o botão da linha, Enter emite; no menu ⋯, setas, Enter e Escape funcionam como antes.
  7. Empresa → Tipo de emissão = Produção mostra "Notas reais, com validade jurídica."
  8. Em 375 px, o cartão mostra o botão; "Desistir da substituição" volta a venda para "Visualizar nota".
- [ ] **Step 3:** deixar no working tree (sem commit). A entrega consolidada traz as etapas, os comandos executados e os riscos remanescentes:
  - ensaio TLS, que fica para antes da ativação (doc da Task 28);
  - ativação dependente do pacote oficial (D10).

---

## Etapa E10: avisos de recusa (D15, RF-16, RF-18, RF-19)

> **Acrescentada em 08/12/2026** (decisão do usuário durante a E9, ver D15 na Spec). **Os "Ajustes finais da E10", ao fim desta etapa, prevalecem sobre o texto das Tasks 39, 40, 41 e 46:** não há janela de 30 dias, a coluna é `notice_closed_at` (não `rejection_acknowledged_at`), e a regra do desfecho atual fica em `latestSaleOutcomes`. O item "Ajuda" do roteiro (Task 37 Step C4) passa a ser o item 19 do roteiro.


**Critérios de aceite:**
- O modal aparece em qualquer rota só para o autor, e uma vez só, entre abas e sessões.
- O texto aparece na linha para todos, com a regra de quando some.
- O toast de recusa e o item do menu saíram.
- A suíte, os dois typechecks e o build passam.
- O roteiro manual foi executado.

**Riscos e mitigações:**
- O aviso pode vazar para quem não pediu ou não tem acesso. A mitigação são os filtros de autor e de vínculo, provados por mutação.
- O modal pode reaparecer ou disparar uma enxurrada na implantação. A mitigação é a confirmação persistente e a marcação das recusas antigas na 0070.
- O polling pode gerar carga. A mitigação é o `watch` com 10 s e 5 min, com índice por autor.

**Comandos** (raiz):
- `npm run test -w @gestaonf/api -- nfse-production`
- `npm run typecheck -w @gestaonf/api`
- `npm run typecheck -w @gestaonf/web`
- `npm run build -w @gestaonf/web`
- `npm run db:generate -w backend/database -- --name nfse_rejection_notices`
- `npm run db:check -w backend/database`

### Task 39: Migração 0070 (confirmação de leitura)

**Files:**
- Modify:
  - `backend/database/src/schema.ts` (`nfseEmissionRequests`, `nfseDocumentEvents`)
  - `backend/tests/nfse-production.test.ts` (teste da 0069)
- Create: `backend/database/drizzle/0070_nfse_rejection_notices.sql`, mais o snapshot e o journal gerados.
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Teste que falha.**
  - O teste da 0069 (`describe('migração 0069 (Spec §10)')`) passa a usar `await t.migrate(t.pending() - 2); // para na 0068`.
  - Acrescentar o teste abaixo. Ele valida o SQL de backfill da própria migração sobre dados atuais. Popular o banco antes da 0070 com os helpers não é possível, porque o `.returning()` lê a coluna nova.
  ```ts
  import { readFileSync } from 'node:fs';
  describe('migração 0070 (D15)', () => {
    it('marca como vistas só as recusas já finalizadas', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const { emission: rejected } = await seedEmission(db, world, sale, { dpsStatus: 'REJECTED', number: 1 });
      const { emission: pending } = await seedEmission(db, world, sale, { dpsStatus: 'RESERVED', number: 2 });
      const other = await createConfirmedSale(db, world);
      const { emission: authorized, document } = await seedEmission(db, world, other, { dpsStatus: 'AUTHORIZED', number: 3 });
      const refused = await seedCancellationEvent(db, world, document!.id, 'REJECTED');
      const file = new URL('../database/drizzle/0070_nfse_rejection_notices.sql', import.meta.url);
      for (const statement of readFileSync(file, 'utf8').split('--> statement-breakpoint').filter(part => part.includes('rejection_acknowledged_at" = now()')))
        await db.execute(sql.raw(statement));
      const acks = async (table: typeof s.nfseEmissionRequests | typeof s.nfseDocumentEvents, id: string) =>
        (await db.select({ ack: table.rejectionAcknowledgedAt }).from(table).where(eq(table.id, id)))[0].ack;
      expect(await acks(s.nfseEmissionRequests, rejected.id)).not.toBeNull();
      expect(await acks(s.nfseEmissionRequests, pending.id)).toBeNull();
      expect(await acks(s.nfseEmissionRequests, authorized.id)).toBeNull();
      expect(await acks(s.nfseDocumentEvents, refused.id)).not.toBeNull();
    });
  });
  ```
  Esse teste roda sobre o banco compartilhado. O backfill não filtra por empresa, mas os outros testes leem o reconhecimento só da própria empresa, então o efeito não os atinge.
- [ ] **Step 2: Rodar a suíte.** Esperado: FAIL, porque a coluna e o arquivo não existem.
- [ ] **Step 3: Schema.**
  - Nas duas tabelas, acrescentar `rejectionAcknowledgedAt: timestamp('rejection_acknowledged_at', { withTimezone: true }),`.
  - Índices: `index('nfse_emissions_creator_idx').on(t.createdByUserId, t.createdAt)` e `index('nfse_document_events_creator_idx').on(t.createdByUserId, t.createdAt)`.
  - Gerar a migração com `npm run db:generate -w backend/database -- --name nfse_rejection_notices`.
  - Acrescentar ao fim do SQL gerado, conferindo os nomes de colunas no snapshot:
  ```sql
  --> statement-breakpoint
  UPDATE "nfse_emission_requests" r SET "rejection_acknowledged_at" = now()
   WHERE EXISTS (SELECT 1 FROM "nfse_dps" d WHERE d."emission_id" = r."id" AND d."status" = 'REJECTED')
     AND NOT EXISTS (SELECT 1 FROM "nfse_dps" d WHERE d."emission_id" = r."id" AND d."status" NOT IN ('AUTHORIZED','REJECTED'));
  --> statement-breakpoint
  UPDATE "nfse_document_events" SET "rejection_acknowledged_at" = now() WHERE "status" = 'REJECTED';
  ```
- [ ] **Step 4: Verificar.**
  - Rodar a suíte. Esperado: PASS, inclusive o teste da 0069 com `pending() - 2`.
  - Rodar `npm run db:check -w backend/database` e o typecheck do backend. Esperado: limpos.
- [ ] **Step 5: Mutação.** Remover a cláusula `NOT EXISTS` e rodar. Esperado: FAIL em `pending.id`. Restaurar e rodar até PASS.
- [ ] **Step 6:** deixar no working tree (sem commit).

### Task 40: Regra de recusa num lugar só, e `fiscalNotice` no estado da venda

**Files:**
- Create: `backend/src/fiscal/nfse-rejections.ts`
- Modify: `backend/src/fiscal/nfse-issuance.service.ts` (`emissionStatus` e `state()`)
- Test: `backend/tests/nfse-production.test.ts`, substituindo o teste `lastRejection` da Task 31.

- [ ] **Step 1: Teste que falha.** Substituir o `describe('estado fiscal da venda para a lista (RF-16)')` por:
  ```ts
  describe('aviso fiscal da venda (RF-19)', () => {
    it('a recusa mais recente aparece até outra recusa, aprovação ou cancelamento registrado; andamento não apaga', async () => {
      const world = await createWorld(db);
      const sale = await createConfirmedSale(db, world);
      const { issuance } = fiscalServices(db, world);
      const notice = async () => (await issuance.state(world.company, sale.id)).fiscalNotice;
      const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000);
      const dated = (id: string, minutesAgo: number) => db.update(s.nfseEmissionRequests).set({ createdAt: at(minutesAgo) }).where(eq(s.nfseEmissionRequests.id, id));
      expect(await notice()).toBeNull();
      const first = await seedEmission(db, world, sale, { dpsStatus: 'REJECTED', number: 1 });
      await db.update(s.nfseDps).set({ lastError: 'Motivo A\nE0001 detalhe' }).where(eq(s.nfseDps.id, first.dps.id));
      await dated(first.emission.id, 50);
      expect(await notice()).toEqual({ kind: 'EMISSION', message: 'Motivo A\nE0001 detalhe' });
      const second = await seedEmission(db, world, sale, { dpsStatus: 'RESERVED', number: 2 });
      await dated(second.emission.id, 40);
      expect(await notice()).toEqual({ kind: 'EMISSION', message: 'Motivo A\nE0001 detalhe' }); // em andamento: mantém
      await db.update(s.nfseDps).set({ status: 'REJECTED', lastError: 'Motivo B' }).where(eq(s.nfseDps.id, second.dps.id));
      expect(await notice()).toEqual({ kind: 'EMISSION', message: 'Motivo B' }); // nova recusa substitui
      const third = await seedEmission(db, world, sale, { dpsStatus: 'AUTHORIZED', number: 3 });
      await dated(third.emission.id, 30);
      expect(await notice()).toBeNull(); // aprovada
      const refused = await seedCancellationEvent(db, world, third.document!.id, 'REJECTED');
      await db.update(s.nfseDocumentEvents).set({ createdAt: at(20), lastError: NFSE_MESSAGES.CANCEL_DEADLINE }).where(eq(s.nfseDocumentEvents.id, refused.id));
      expect(await notice()).toEqual({ kind: 'CANCELLATION', message: NFSE_MESSAGES.CANCEL_DEADLINE });
      const registered = await seedCancellationEvent(db, world, third.document!.id, 'REGISTERED');
      await db.update(s.nfseDocumentEvents).set({ createdAt: at(10) }).where(eq(s.nfseDocumentEvents.id, registered.id));
      expect(await notice()).toBeNull(); // cancelamento registrado
    });
  });
  ```
- [ ] **Step 2: Rodar.** Esperado: FAIL, porque `fiscalNotice` não existe.
- [ ] **Step 3: Criar `nfse-rejections.ts`.**
  - Mover `emissionStatus` de `nfse-issuance.service.ts` para este arquivo e exportá-la. A issuance passa a importá-la daqui.
  - O tipo `Db` é o mesmo usado em `company-fiscal-lock.ts`.
  ```ts
  /** Regra única de recusa (D15): usada pelo texto da venda e pelos avisos a quem pediu. */
  export const REJECTION_WITHOUT_REASON = 'Motivo não informado pela SEFIN Nacional.';
  export type FiscalNotice = { kind: 'EMISSION' | 'CANCELLATION'; message: string };
  type Outcome = { final: boolean; rejected: boolean; message: string | null };
  /** Solicitação recusada: todas as DPS com destino final e ao menos uma REJECTED (inclui a parcial). */
  export function emissionOutcome(dps: ReadonlyArray<{ status: string; lastError: string | null }>): Outcome {
    const final = dps.length > 0 && dps.every(d => d.status === 'AUTHORIZED' || d.status === 'REJECTED');
    const rejected = final && dps.some(d => d.status === 'REJECTED');
    return { final, rejected, message: rejected ? dps.find(d => d.status === 'REJECTED' && d.lastError)?.lastError ?? REJECTION_WITHOUT_REASON : null };
  }
  export const cancellationOutcome = (status: string, lastError: string | null): Outcome =>
    ({ final: status === 'REGISTERED' || status === 'REJECTED', rejected: status === 'REJECTED', message: status === 'REJECTED' ? lastError ?? REJECTION_WITHOUT_REASON : null });
  /** Pedidos da mesma venda são serializados (D8/D13): a ordem de criação é a ordem dos desfechos. */
  const NOTICE_LOOKBACK = 20;
  export async function saleFiscalNotice(db: Db, companyId: string, saleId: string): Promise<FiscalNotice | null> {
    const emissions = await db.select({ id: nfseEmissionRequests.id, createdAt: nfseEmissionRequests.createdAt }).from(nfseEmissionRequests)
      .where(and(eq(nfseEmissionRequests.companyId, companyId), eq(nfseEmissionRequests.saleId, saleId))).orderBy(desc(nfseEmissionRequests.createdAt)).limit(NOTICE_LOOKBACK);
    const dps = emissions.length ? await db.select({ emissionId: nfseDps.emissionId, status: nfseDps.status, lastError: nfseDps.lastError }).from(nfseDps)
      .where(and(eq(nfseDps.companyId, companyId), inArray(nfseDps.emissionId, emissions.map(e => e.id)))).orderBy(asc(nfseDps.dpsNumber)) : [];
    const events = await db.select({ status: nfseDocumentEvents.status, lastError: nfseDocumentEvents.lastError, createdAt: nfseDocumentEvents.createdAt }).from(nfseDocumentEvents)
      .innerJoin(nfseDocuments, and(eq(nfseDocuments.companyId, nfseDocumentEvents.companyId), eq(nfseDocuments.id, nfseDocumentEvents.documentId)))
      .innerJoin(nfseDps, and(eq(nfseDps.companyId, nfseDocuments.companyId), eq(nfseDps.id, nfseDocuments.dpsId)))
      .where(and(eq(nfseDocumentEvents.companyId, companyId), eq(nfseDps.sourceSaleId, saleId), eq(nfseDocumentEvents.eventType, CANCELLATION_EVENT)))
      .orderBy(desc(nfseDocumentEvents.createdAt)).limit(NOTICE_LOOKBACK);
    const outcomes = [
      ...emissions.map(e => ({ kind: 'EMISSION' as const, createdAt: e.createdAt, ...emissionOutcome(dps.filter(d => d.emissionId === e.id)) })),
      ...events.map(e => ({ kind: 'CANCELLATION' as const, createdAt: e.createdAt, ...cancellationOutcome(e.status, e.lastError) })),
    ].filter(o => o.final).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const latest = outcomes[0];
    return latest?.rejected && latest.message ? { kind: latest.kind, message: latest.message } : null;
  }
  ```
- [ ] **Step 4: `state()`.** Remover as consultas `latest` e `latestDps` e a constante `lastRejection` (Task 31). No retorno, trocar `lastRejection` por `fiscalNotice: await saleFiscalNotice(this.database.db, companyId, saleId)`.
- [ ] **Step 5: Rodar** a suíte e o typecheck do backend. Esperado: PASS e saída limpa.
- [ ] **Step 6: Mutação.** Tirar o `.filter(o => o.final)`. Esperado: FAIL em "em andamento: mantém". Restaurar e rodar até PASS.
- [ ] **Step 7:** deixar no working tree (sem commit).

### Task 41: Avisos para quem pediu (serviço e rotas)

**Files:**
- Create:
  - `backend/src/fiscal/nfse-rejections.service.ts`
  - `backend/src/fiscal/nfse-rejections.controller.ts`
- Modify: `backend/src/fiscal/fiscal.module.ts`, registrando o controller e o provider.
- Test: `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Testes que falham.**
  ```ts
  import { NotFoundException } from '@nestjs/common'; // acrescentar ao import existente
  import { NfseRejectionsService } from '../src/fiscal/nfse-rejections.service.js';
  describe('avisos de recusa para quem pediu (RF-18)', () => {
    const rejectedEmission = async (world: World, sale: Sale, number: number, error = 'Motivo') => {
      const seeded = await seedEmission(db, world, sale, { dpsStatus: 'REJECTED', number });
      await db.update(s.nfseDps).set({ lastError: error }).where(eq(s.nfseDps.id, seeded.dps.id));
      return seeded.emission;
    };
    it('só o autor, só empresas com acesso a vendas, só não vistas; watch com pedido em andamento', async () => {
      const world = await createWorld(db);
      const service = new NfseRejectionsService(fiscalServices(db, world).database);
      const mine = await rejectedEmission(world, await createConfirmedSale(db, world), 1);
      const foreign = await rejectedEmission(world, await createConfirmedSale(db, world), 2);
      await db.update(s.nfseEmissionRequests).set({ createdByUserId: world.other }).where(eq(s.nfseEmissionRequests.id, foreign.id));
      const { document } = await seedEmission(db, world, await createConfirmedSale(db, world), { dpsStatus: 'AUTHORIZED', number: 3 });
      const refused = await seedCancellationEvent(db, world, document!.id, 'REJECTED');
      const feed = await service.pending(world.owner);
      expect(feed.rejections.map(r => [r.kind, r.id])).toEqual([['EMISSION', mine.id], ['CANCELLATION', refused.id]]);
      expect(feed.rejections[0]).toMatchObject({ companyId: world.company, message: 'Motivo', documentNumber: null });
      expect(feed.rejections[1].documentNumber).toBe(document!.number);
      expect(feed.watch).toBe(false);
      expect((await service.pending(world.other)).rejections).toEqual([]); // autor do `foreign`, mas sem vínculo com a empresa
      await seedEmission(db, world, await createConfirmedSale(db, world), { dpsStatus: 'RESERVED', number: 4 });
      expect((await service.pending(world.owner)).watch).toBe(true);
      await db.update(s.companyUsers).set({ status: 'INACTIVE' }).where(and(eq(s.companyUsers.companyId, world.company), eq(s.companyUsers.userId, world.owner)));
      expect(await service.pending(world.owner)).toEqual({ rejections: [], watch: false });
    });
    it('confirmação idempotente, só do autor; janela de 30 dias', async () => {
      const world = await createWorld(db);
      const service = new NfseRejectionsService(fiscalServices(db, world).database);
      const seen = await rejectedEmission(world, await createConfirmedSale(db, world), 1);
      const old = await rejectedEmission(world, await createConfirmedSale(db, world), 2);
      await db.update(s.nfseEmissionRequests).set({ createdAt: new Date(Date.now() - 31 * 86_400_000) }).where(eq(s.nfseEmissionRequests.id, old.id));
      expect((await service.pending(world.owner)).rejections.map(r => r.id)).toEqual([seen.id]);
      await expect(service.acknowledge(world.other, 'EMISSION', seen.id)).rejects.toBeInstanceOf(NotFoundException);
      await service.acknowledge(world.owner, 'EMISSION', seen.id);
      await service.acknowledge(world.owner, 'EMISSION', seen.id); // segunda aba
      expect((await service.pending(world.owner)).rejections).toEqual([]);
      await expect(service.acknowledge(world.owner, 'CANCELLATION', randomUUID())).rejects.toBeInstanceOf(NotFoundException);
    });
  });
  ```
  - `World` e `Sale` são tipos exportados de `nfse-fixtures.ts`. Se não estiverem exportados, exportá-los.
  - A ordem por `createdAt` vem da inserção sequencial dos dados de teste.
- [ ] **Step 2: Rodar.** Esperado: FAIL, porque o módulo não existe.
- [ ] **Step 3: Serviço.**
  ```ts
  export type NfseRejectionKind = 'EMISSION' | 'CANCELLATION';
  export type NfseRejectionNotice = { kind: NfseRejectionKind; id: string; companyId: string; companyName: string; saleId: string; orderCode: string; documentNumber: string | null; message: string; createdAt: Date };
  /** Janela do aviso: recusas mais antigas não abrem modal (D15). */
  const NOTICE_WINDOW_MS = 30 * 86_400_000;
  const SALES_ACCESS: PermissionPolicy = { kind: 'all', keys: ['sales.access'] };
  @Injectable()
  export class NfseRejectionsService {
    constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
    /** Recusas não vistas pedidas pelo usuário, nas empresas ativas em que ele acessa vendas; `watch` = há pedido dele em andamento. */
    async pending(userId: string, now = new Date()): Promise<{ rejections: NfseRejectionNotice[]; watch: boolean }> {
      const db = this.database.db;
      const companyIds = (await resolveMemberships(db, userId, 'all')).filter(m => denialOf(m.actor, SALES_ACCESS) === null).map(m => m.actor.companyId);
      if (!companyIds.length) return { rejections: [], watch: false };
      const since = new Date(now.getTime() - NOTICE_WINDOW_MS);
      const emissions = await db.select({ id: nfseEmissionRequests.id, companyId: nfseEmissionRequests.companyId, companyName: companies.tradeName, saleId: sales.id, orderCode: sales.orderCode, createdAt: nfseEmissionRequests.createdAt })
        .from(nfseEmissionRequests).innerJoin(sales, and(eq(sales.companyId, nfseEmissionRequests.companyId), eq(sales.id, nfseEmissionRequests.saleId))).innerJoin(companies, eq(companies.id, nfseEmissionRequests.companyId))
        .where(and(eq(nfseEmissionRequests.createdByUserId, userId), inArray(nfseEmissionRequests.companyId, companyIds), gte(nfseEmissionRequests.createdAt, since), isNull(nfseEmissionRequests.rejectionAcknowledgedAt)));
      const dps = emissions.length ? await db.select({ emissionId: nfseDps.emissionId, status: nfseDps.status, lastError: nfseDps.lastError }).from(nfseDps)
        .where(inArray(nfseDps.emissionId, emissions.map(e => e.id))).orderBy(asc(nfseDps.dpsNumber)) : [];
      const events = await db.select({ id: nfseDocumentEvents.id, companyId: nfseDocumentEvents.companyId, companyName: companies.tradeName, saleId: sales.id, orderCode: sales.orderCode, documentNumber: nfseDocuments.number, status: nfseDocumentEvents.status, lastError: nfseDocumentEvents.lastError, createdAt: nfseDocumentEvents.createdAt })
        .from(nfseDocumentEvents)
        .innerJoin(nfseDocuments, and(eq(nfseDocuments.companyId, nfseDocumentEvents.companyId), eq(nfseDocuments.id, nfseDocumentEvents.documentId)))
        .innerJoin(nfseDps, and(eq(nfseDps.companyId, nfseDocuments.companyId), eq(nfseDps.id, nfseDocuments.dpsId)))
        .innerJoin(sales, and(eq(sales.companyId, nfseDps.companyId), eq(sales.id, nfseDps.sourceSaleId))).innerJoin(companies, eq(companies.id, nfseDocumentEvents.companyId))
        .where(and(eq(nfseDocumentEvents.createdByUserId, userId), inArray(nfseDocumentEvents.companyId, companyIds), gte(nfseDocumentEvents.createdAt, since), isNull(nfseDocumentEvents.rejectionAcknowledgedAt)));
      const rejections: NfseRejectionNotice[] = [];
      let watch = false;
      for (const e of emissions) {
        const outcome = emissionOutcome(dps.filter(d => d.emissionId === e.id));
        if (!outcome.final) watch = true; else if (outcome.rejected) rejections.push({ kind: 'EMISSION', ...e, documentNumber: null, message: outcome.message! });
      }
      for (const e of events) {
        const outcome = cancellationOutcome(e.status, e.lastError);
        if (!outcome.final) watch = true; else if (outcome.rejected) rejections.push({ kind: 'CANCELLATION', id: e.id, companyId: e.companyId, companyName: e.companyName, saleId: e.saleId, orderCode: e.orderCode, documentNumber: e.documentNumber, message: outcome.message!, createdAt: e.createdAt });
      }
      return { rejections: rejections.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()), watch };
    }
    /** Idempotente; só o autor confirma. Outro usuário ou id inexistente: 404, sem revelar o recurso. */
    async acknowledge(userId: string, kind: NfseRejectionKind, id: string) {
      const db = this.database.db;
      const now = new Date();
      const owned = kind === 'EMISSION'
        ? (await db.update(nfseEmissionRequests).set({ rejectionAcknowledgedAt: sql`coalesce(${nfseEmissionRequests.rejectionAcknowledgedAt}, ${now})` })
            .where(and(eq(nfseEmissionRequests.id, id), eq(nfseEmissionRequests.createdByUserId, userId))).returning({ id: nfseEmissionRequests.id })).length
        : (await db.update(nfseDocumentEvents).set({ rejectionAcknowledgedAt: sql`coalesce(${nfseDocumentEvents.rejectionAcknowledgedAt}, ${now})` })
            .where(and(eq(nfseDocumentEvents.id, id), eq(nfseDocumentEvents.createdByUserId, userId))).returning({ id: nfseDocumentEvents.id })).length;
      if (!owned) throw new NotFoundException('Aviso não encontrado.');
    }
  }
  ```
  - O `coalesce` faz a confirmação ser uma única instrução idempotente e preserva a data da primeira leitura.
  - Imports: `resolveMemberships` de `../permissions/permission-resolver.js`; `denialOf` e `type PermissionPolicy` de `../permissions/actor.js`; `emissionOutcome` e `cancellationOutcome` de `./nfse-rejections.js`.
  - Se o nome da coluna `tradeName` ou `orderCode` for diferente, usar o do schema.
- [ ] **Step 4: Controller.** Usar os mesmos imports de validação de `nfse.controller.ts`.
  ```ts
  const rejectionKindSchema = z.enum(['emissions', 'cancellations']).transform(kind => kind === 'emissions' ? 'EMISSION' as const : 'CANCELLATION' as const);
  /** Avisos do próprio usuário, em todas as empresas dele: sem X-Company-Id; o serviço filtra autor e vínculo (D15). */
  @UseGuards(AccessGuard)
  @Controller('fiscal/nfse/my-rejections')
  export class NfseRejectionsController {
    constructor(@Inject(NfseRejectionsService) private readonly rejections: NfseRejectionsService) {}
    @Get()
    pending(@Req() req: RequestContext) { return this.rejections.pending(req.userId!); }
    @Post(':kind/:id/acknowledge') @HttpCode(204)
    async acknowledge(@Req() req: RequestContext, @Param('kind') kind: string, @Param('id') id: string) {
      await this.rejections.acknowledge(req.userId!, parseInput(rejectionKindSchema, kind), parseInput(nfseIdSchema, id));
    }
  }
  ```
  Registrar em `fiscal.module.ts`: `controllers: [..., NfseRejectionsController]` e `providers: [..., NfseRejectionsService]`.
- [ ] **Step 5: Rodar** a suíte e o typecheck do backend. Esperado: PASS e saída limpa.
- [ ] **Step 6: Mutações.** Cada uma é desfeita antes da próxima.
  1. Tirar o filtro `createdByUserId` de `emissions`. Esperado: FAIL, porque `foreign` aparece para o owner.
  2. Trocar `companyIds` por todas as empresas, sem o filtro de vínculo. Esperado: FAIL, porque `other` vê `foreign`.
  3. Tirar `isNull(rejectionAcknowledgedAt)`. Esperado: FAIL depois da confirmação.
  4. Tirar `createdByUserId` do `acknowledge`. Esperado: FAIL, porque o `other` confirma sem receber 404.

  Restaurar e rodar até PASS.
- [ ] **Step 7:** deixar no working tree (sem commit).

**Decisões do frontend (Tasks 42 a 44):**
1. **Consulta só com usuário autenticado.**
   - `NfseRejectionNotices` só é montado dentro do `WorkspaceLayout`. Esse layout só existe com a sessão carregada (`main.tsx:59`, query `['me']`) e já esconde o `SupportWidget` no onboarding. O aviso segue a mesma regra.
   - Com 401, o `request` tenta renovar a sessão uma vez (`client.ts`). Se falhar, lança `ApiError(401)`.
   - Com 401 ou 403, a query não tenta de novo e o `refetchInterval` devolve `false`: o polling para e não há laço de requisições. O componente não mostra nada e não dispara toast, porque é um aviso de fundo.
   - A volta ao login continua com o fluxo de sessão que já existe.
   - A chave da query inclui o `userId`. Assim, uma troca de usuário na mesma aba não mistura avisos.
2. **Texto na linha.**
   - Formato: "Não autorizada: <motivo>" ou "Cancelamento recusado: <motivo>". O motivo passa por `oneLine` (as quebras viram "; ").
   - Fica limitado a 2 linhas por CSS (`line-clamp`), e o texto completo vai em `title`.
   - Não é focável nem clicável, e não tem `role` vivo, para não ser anunciado a cada atualização da lista. Leitores de tela leem o texto inteiro, porque o corte é só visual.
   - No toque, o `title` não aparece. Quem pediu vê o texto completo no modal; os demais veem 2 linhas. É uma limitação aceita.
3. **Modal com `<dialog>` nativo e `showModal()`**, como `SaleDiscardDialog`:
   - o foco vai para "Entendi" (`autoFocus`) e o resto da página fica inerte;
   - Esc dispara `cancel`, que é tratado como fechar e confirmar;
   - o navegador devolve o foco ao elemento anterior.
   - Mostra um aviso por vez, do mais antigo para o mais novo.
   - Quando o usuário fecha, o aviso some da aba na hora. A confirmação no servidor é idempotente e tenta de novo duas vezes.
   - Se a confirmação falhar, o aviso volta numa próxima montagem. Esse é o lado seguro: não perder o aviso.
4. **Animação.** Entrada por `opacity` e `transform` em 180 ms, só na composição, no mesmo padrão de `agenda.css:68`. Com movimento reduzido, fica sem animação. Cantos de 8 px, sem pílula.
5. **Verificação sem runner unitário:** typecheck, build, `rg` e dois scripts Playwright no scratchpad com HTML estático e o CSS real, no mesmo padrão de `revisor-nfse/e8/card.mjs`:
   - (a) sobreposição no cartão a 375 e a 320 px;
   - (b) comportamento nativo do `<dialog>` com a marcação e o CSS do componente: foco inicial, Esc, devolução de foco e movimento reduzido.
   - O fluxo real, com login, recusa e confirmação, fica no roteiro manual.

### Task 42: Tipos e API do frontend

**Files:**
- Modify:
  - `frontend/src/api/nfse.types.ts`
  - `frontend/src/api/client.ts` (objeto `api`)
  - `frontend/src/features/fiscal/nfse-helpers.ts`

- [ ] **Step 1: Tipos (`nfse.types.ts`).**
  - Em `NfseSaleState`, trocar `lastRejection: string | null` por `fiscalNotice: { kind: 'EMISSION' | 'CANCELLATION'; message: string } | null`.
  - Acrescentar:
  ```ts
  export type NfseRejectionNotice = { kind: 'EMISSION' | 'CANCELLATION'; id: string; companyId: string; companyName: string; saleId: string; orderCode: string; documentNumber: string | null; message: string; createdAt: string };
  export type NfseRejectionFeed = { rejections: NfseRejectionNotice[]; watch: boolean };
  ```
- [ ] **Step 2: API (`client.ts`).** Ao lado de `nfseState`:
  ```ts
  /** Recusas não vistas pedidas pelo próprio usuário, em todas as empresas dele (sem X-Company-Id). */
  nfseRejections: () => request<NfseRejectionFeed>('/fiscal/nfse/my-rejections'),
  acknowledgeNfseRejection: (kind: NfseRejectionNotice['kind'], id: string) =>
    request<void>(`/fiscal/nfse/my-rejections/${kind === 'EMISSION' ? 'emissions' : 'cancellations'}/${id}/acknowledge`, { method: 'POST' }),
  ```
  Importar os dois tipos de `./nfse.types`.
- [ ] **Step 3: Chave compartilhada (`nfse-helpers.ts`).**
  ```ts
  /** Prefixo da consulta dos avisos de recusa (D15); invalidado ao emitir ou pedir cancelamento para ativar o `watch`. */
  export const NFSE_REJECTIONS_KEY = ['nfse-rejections'] as const;
  ```
- [ ] **Step 4: Rodar** `npm run typecheck -w @gestaonf/web`. Esperado: FAIL só nos usos de `lastRejection` em `NfseRowAction.tsx` e `SaleActionsMenu.tsx`. A Task 43 resolve.
- [ ] **Step 5:** deixar no working tree (sem commit).

### Task 43: Texto na linha e no cartão; saída do toast de recusa e do item do menu

**Files:**
- Modify:
  - `frontend/src/features/fiscal/NfseRowAction.tsx`
  - `frontend/src/features/sales/SaleActionsMenu.tsx`
  - `frontend/src/features/fiscal/nfse.css`
  - `frontend/src/features/sales/sales.css` (regra do cartão mobile)

- [ ] **Step 1: Efeito pós-envio (`NfseRowAction`).** Trocar a última linha do efeito (o `onNotice(data.lastRejection ? …)`) por:
  ```ts
  // Recusa: quem pediu vê o modal global (D15) e todos veem o texto na linha; aqui só antecipa a consulta dos avisos.
  void queryClient.invalidateQueries({ queryKey: NFSE_REJECTIONS_KEY });
  ```
  - Acrescentar `queryClient` às dependências do efeito.
  - Em `emit.onSuccess`, acrescentar `void queryClient.invalidateQueries({ queryKey: NFSE_REJECTIONS_KEY });`, para que o `watch` ligue sem esperar 5 min.
  - O `onError` ("não emitida: …", erro antes do envio) **continua**.
- [ ] **Step 2: Texto.** Depois de `const label = …`:
  ```ts
  const notice = state.data.fiscalNotice;
  /** D15: visível a todos até a próxima recusa, a aprovação ou o cancelamento registrado; não clicável. */
  const noticeText = notice ? `${notice.kind === 'EMISSION' ? 'Não autorizada' : 'Cancelamento recusado'}: ${oneLine(notice.message)}` : null;
  ```
  Trocar o final do componente (do `if (!button && !canPreview) return null;` até o fim) por:
  ```tsx
  if (!button && !canPreview && !noticeText) return null;
  // stopPropagation: o clique no bloco não pode abrir a linha da tabela.
  return <div className="nfse-row-block" onClick={event => event.stopPropagation()}>
    {(button || canPreview) && <div className="nfse-row">
      {canPreview && /* botão "Prévia NFS-e", sem alteração */}
      {button}
    </div>}
    {noticeText && <p className="nfse-row-notice" title={noticeText}>{noticeText}</p>}
  </div>;
  ```
  - O texto aparece também para quem não tem permissão de NFS-e. A query de estado já roda para todo pedido confirmado, com `sales.access`.
  - Importar `NFSE_REJECTIONS_KEY` de `./nfse-helpers`.
  - Atualizar o JSDoc do componente.
- [ ] **Step 3: Menu (`SaleActionsMenu`).**
  - Remover a constante `rejection`, o `&& !rejection` do `return null` e o bloco `{rejection && <>…Ver motivo da rejeição…</>}`.
  - Remover `oneLine` do import, se ficar sem uso.
- [ ] **Step 4: CSS.**
  - Em `nfse.css`, depois de `.nfse-row`:
  ```css
  .nfse-row-block { display: grid; justify-items: end; gap: 4px; min-width: 0; }
  /* Recorte visual em 2 linhas; o texto inteiro fica no DOM (leitores de tela) e no title. */
  .nfse-row-notice { margin: 0; max-width: 240px; color: #9f2f29; font-size: 10px; line-height: 1.35; text-align: right; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  ```
  - Em `sales.css`, trocar a regra `.sales-mobile-card-wrap>.nfse-row{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:6px;padding:0 14px 14px;background:var(--surface)}` por:
  ```css
  .sales-mobile-card-wrap>.nfse-row-block{padding:0 14px 14px;background:var(--surface);justify-items:stretch}.sales-mobile-card-wrap>.nfse-row-block>.nfse-row{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:6px}.sales-mobile-card-wrap .nfse-row-notice{max-width:none;text-align:left}
  ```
- [ ] **Step 5: Rodar.**
  - `npm run typecheck -w @gestaonf/web` e `npm run build -w @gestaonf/web`. Esperado: limpos.
  - `rg -n "lastRejection|Ver motivo da rejeição" frontend/src backend/src backend/tests`. Esperado: nenhum resultado.
- [ ] **Step 6: Medição headless.**
  - Copiar `…\scratchpad\revisor-nfse\e8\card.mjs` para `…\scratchpad\e10\notice.mjs`, com estas mudanças:
    - cada cartão usa `<div class="nfse-row-block"><div class="nfse-row">…botões…</div><p class="nfse-row-notice" title="…">Não autorizada: Essa numeração já está preenchida, busque a sequência correta para emitir a nota; E0014 Conjunto de Série e Número da DPS já existente para o emitente</p></div>`;
    - acrescentar um cartão só com o texto e sem botões (usuário sem permissão);
    - medir o retângulo de `.nfse-row-notice` contra o texto do valor, o do criador e o `.sale-actions__trigger`;
    - rodar com viewport de 375 e de 320.
  - Esperado:
    - `cobreValor=false`, `cobreCriador=false` e `cobreMenu=false` em todos os cartões, nas duas larguras;
    - `notice.scrollHeight > notice.clientHeight` no texto longo, o que prova o corte;
    - capturas `notice375.png` e `notice320.png`.
  - Registrar a saída na entrega.
- [ ] **Step 7:** deixar no working tree (sem commit).

### Task 44: Modal global de recusas no `WorkspaceLayout`

**Files:**
- Create: `frontend/src/features/fiscal/NfseRejectionNotices.tsx`
- Modify:
  - `frontend/src/components/WorkspaceLayout.tsx` (perto da linha 237)
  - `frontend/src/features/fiscal/NfseActionForm.tsx` (`refresh`)
  - `frontend/src/features/fiscal/nfse.css`

- [ ] **Step 1: Componente.**
  ```tsx
  import { useEffect, useRef, useState } from 'react';
  import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
  import { api, ApiError } from '../../api/client';
  import type { NfseRejectionNotice } from '../../api/nfse.types';
  import { NFSE_REJECTIONS_KEY } from './nfse-helpers';
  import './nfse.css';

  /** Com pedido do usuário em andamento, a recusa chega em até 10 s; fora disso, a consulta lenta cobre pedidos feitos fora desta aba (Nero, outro aparelho). */
  const WATCH_POLL_MS = 10_000;
  const IDLE_POLL_MS = 5 * 60_000;
  const authFailure = (error: unknown) => error instanceof ApiError && (error.status === 401 || error.status === 403);
  const noticeKey = (notice: NfseRejectionNotice) => `${notice.kind}:${notice.id}`;

  /** D15: recusas de emissão e de cancelamento pedidas pelo usuário, em modal, em qualquer rota, uma por vez, até ele fechar. */
  export function NfseRejectionNotices({ userId }: { userId: string }) {
    const queryClient = useQueryClient();
    /** Fechadas nesta aba: somem na hora; a confirmação no servidor é idempotente (várias abas). */
    const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
    const feed = useQuery({ queryKey: [...NFSE_REJECTIONS_KEY, userId], queryFn: api.nfseRejections,
      // 401/403: sessão encerrada ou origem recusada; o polling para (sem laço) e o fluxo de sessão existente assume.
      refetchInterval: query => query.state.error ? false : query.state.data?.watch ? WATCH_POLL_MS : IDLE_POLL_MS,
      retry: (count, error) => !authFailure(error) && count < 2 });
    const acknowledge = useMutation({ mutationFn: (notice: NfseRejectionNotice) => api.acknowledgeNfseRejection(notice.kind, notice.id), retry: 2,
      onSettled: () => void queryClient.invalidateQueries({ queryKey: NFSE_REJECTIONS_KEY }) });
    const current = feed.data?.rejections.find(notice => !closed.has(noticeKey(notice)));
    if (!current) return null;
    const close = () => { setClosed(previous => new Set(previous).add(noticeKey(current))); acknowledge.mutate(current); };
    return <NfseRejectionDialog key={noticeKey(current)} notice={current} onClose={close} />;
  }

  function NfseRejectionDialog({ notice, onClose }: { notice: NfseRejectionNotice; onClose: () => void }) {
    const ref = useRef<HTMLDialogElement>(null);
    // showModal: foco preso, resto inerte; close() no desmonte devolve o foco ao elemento anterior.
    useEffect(() => { const dialog = ref.current; if (dialog && !dialog.open) dialog.showModal(); return () => dialog?.close(); }, []);
    const cancellation = notice.kind === 'CANCELLATION';
    const title = cancellation ? `Cancelamento da NFS-e nº ${notice.documentNumber ?? ''} recusado` : `NFS-e do pedido #${notice.orderCode} não autorizada`;
    const [first, ...detail] = notice.message.split('\n');
    return <dialog ref={ref} className="nfse-rejection-dialog" aria-labelledby="nfse-rejection-title" aria-describedby="nfse-rejection-text"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <h2 id="nfse-rejection-title">{title}</h2>
      <div id="nfse-rejection-text">
        <p className="nfse-rejection-dialog__context">{notice.companyName} · pedido #{notice.orderCode}{cancellation ? ' · a nota continua válida' : ''}</p>
        <p className="nfse-rejection-dialog__reason"><strong>{first}</strong>{detail.map((line, index) => <span key={index}>{line}</span>)}</p>
      </div>
      <footer><button type="button" className="button button--primary" autoFocus onClick={onClose}>Entendi</button></footer>
    </dialog>;
  }
  ```
- [ ] **Step 2: CSS.** Acrescentar ao fim de `nfse.css`:
  ```css
  .nfse-rejection-dialog { width: min(460px, calc(100vw - 20px)); max-height: calc(100dvh - 40px); overflow-y: auto; border: 1px solid var(--border); border-radius: 8px; padding: 22px; box-shadow: 0 24px 64px #104e6440; animation: nfse-rejection-in .18s ease-out; }
  .nfse-rejection-dialog::backdrop { background: #0c233a59; }
  .nfse-rejection-dialog h2 { margin: 0 0 6px; font: 650 17px var(--display-font); color: #23333e; }
  .nfse-rejection-dialog__context { margin: 0 0 12px; color: var(--muted); font-size: 11.5px; }
  .nfse-rejection-dialog__reason { display: grid; gap: 4px; margin: 0; padding: 10px 12px; border: 1px solid #f2d0ca; border-radius: 6px; background: #fff1ef; color: #9f2f29; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
  .nfse-rejection-dialog footer { display: flex; justify-content: flex-end; margin-top: 16px; }
  @keyframes nfse-rejection-in { from { opacity: 0; transform: translateY(6px) scale(.98); } }
  @media (prefers-reduced-motion: reduce) { .nfse-rejection-dialog { animation: none; } }
  ```
- [ ] **Step 3: Shell.** Em `WorkspaceLayout.tsx`, ao lado do `SupportWidget`:
  ```tsx
  {!onboarding && <NfseRejectionNotices key={user.id} userId={user.id} />}
  ```
  Import de `../features/fiscal/NfseRejectionNotices`.
- [ ] **Step 4: Invalidação no cancelamento.** Em `NfseActionForm.tsx`, no `refresh` (linha 27), acrescentar `void queryClient.invalidateQueries({ queryKey: NFSE_REJECTIONS_KEY });`. A emissão já foi coberta na Task 43, Step 1.
- [ ] **Step 5: Rodar** `npm run typecheck -w @gestaonf/web` e `npm run build -w @gestaonf/web`. Esperado: limpos.
- [ ] **Step 6: Verificação do `<dialog>` em headless.** Criar `…\scratchpad\e10\dialog.mjs` com o Playwright e `channel: 'chrome'` do `card.mjs`.
  - Montar um HTML estático com `styles.css` e `nfse.css`, um `<button id="before">` e a marcação do Step 1 renderizada (motivo com duas linhas). O script de página deve:
    1. focar `#before`;
    2. chamar `dialog.showModal()`;
    3. registrar `cancel` com `preventDefault()` e um contador.
  - Afirmar:
    - `document.activeElement` é o botão "Entendi", com `autofocus`;
    - Esc incrementa o contador e o diálogo continua aberto, porque o fechamento é do componente;
    - depois de `dialog.close()`, o `activeElement` é `#before`;
    - `getComputedStyle(dialog).borderRadius === '8px'`;
    - com `page.emulateMedia({ reducedMotion: 'reduce' })`, `animationName === 'none'`.
  - Registrar a saída. O fluxo do componente, com confirmação e o próximo aviso, fica no roteiro manual (Task 46).
- [ ] **Step 7:** deixar no working tree (sem commit).

### Task 45: Artigos de ajuda

**Files:**
- Modify:
  - `backend/src/support/help/emitir-nfse.md` (linhas 27 e 35)
  - `backend/src/support/help/cancelar-substituir-nfse.md` (linha 33)

- [ ] **Step 1: `emitir-nfse.md`, linha 27.**
  - Antes: `5. O botão mostra **Emitindo…** enquanto a nota é processada. No fim aparece o aviso "NFS-e do pedido #… autorizada." ou o motivo da recusa.`
  - Depois: `5. O botão mostra **Emitindo…** enquanto a nota é processada. Se ela for autorizada, aparece o aviso "NFS-e do pedido #… autorizada.". Se for recusada, abre uma janela com o motivo, em qualquer tela em que você estiver (ou na próxima vez que entrar no sistema), e o pedido passa a mostrar "Não autorizada: …" abaixo do botão.`
- [ ] **Step 2: `emitir-nfse.md`, linha 35.**
  - Antes: `- Nota não autorizada: no menu **⋯** do pedido, clique em **Ver motivo da rejeição**. Corrija o que for indicado e clique em **Emitir NFS-e** de novo. Cada tentativa usa um número novo.`
  - Depois: `- Nota não autorizada: quem pediu a emissão vê o motivo numa janela, e todos veem "Não autorizada: …" abaixo do botão do pedido. Depois de fechada em **Entendi**, a janela não volta. Corrija o que for indicado e clique em **Emitir NFS-e** de novo. Cada tentativa usa um número novo. O texto do pedido some quando a nota é autorizada.`
- [ ] **Step 3: `cancelar-substituir-nfse.md`, linha 33.**
  - Antes: `- Depois do cancelamento, a nota continuou ativa e o menu voltou a oferecer **Cancelar NFS-e**: o ambiente nacional recusou o cancelamento, e a nota continua válida. Confira o motivo e a justificativa e tente novamente, ou procure o suporte.`
  - Depois: `- Cancelamento recusado: quem pediu o cancelamento vê uma janela com o motivo, e todos veem "Cancelamento recusado: …" abaixo do botão do pedido. A nota continua válida. Confira o motivo e a justificativa e tente novamente, ou procure o suporte. O texto some quando um cancelamento for registrado.`
- [ ] **Step 4: Verificar.**
  - Rodar `rg -n "Ver motivo da rejeição|continuou ativa" backend/src/support/help/emitir-nfse.md backend/src/support/help/cancelar-substituir-nfse.md`. Esperado: nenhum resultado.
  - Rodar de novo o carregamento do catálogo da Task 37, Step C3. Esperado: os três títulos e nenhuma exceção.
- [ ] **Step 5:** deixar no working tree (sem commit).

### Task 46: Fechamento da E10

- [ ] **Step 1: Comandos** (a partir da raiz, com `npm run infra:up`):
  ```bash
  npm run test -w @gestaonf/api -- nfse-production
  npm run test -w @gestaonf/api -- nero-sales
  npm run typecheck -w @gestaonf/api
  npm run typecheck -w @gestaonf/web
  npm run build -w @gestaonf/web
  npm run db:check -w backend/database
  rg -n "lastRejection|Ver motivo da rejeição" backend/src backend/tests frontend/src
  ```
  Esperado: tudo verde, e o `rg` sem resultados.
- [ ] **Step 2: Itens novos do roteiro manual** (acrescentar à Task 38, Step 2, como 9 a 18):
  9. Usuário A provoca uma recusa, por exemplo com uma série cujo próximo número já foi usado, e vai para **Financeiro** antes do resultado. O modal abre lá, com empresa, pedido e motivo. Esc fecha. Ao recarregar, ele não volta.
  10. Usuário B, da mesma empresa, abre o Portal. Vê "Não autorizada: …" na linha (desktop e celular) e não vê o modal. O texto tem no máximo 2 linhas, e o texto completo aparece ao passar o mouse.
  11. A com duas abas: o modal aparece nas duas. Ao fechar numa, a outra fecha ao ganhar foco, ou fecha também sem erro.
  12. A sai do sistema antes do resultado. Ao entrar de novo, o modal aparece uma vez.
  13. Uma nova emissão autorizada faz o texto da linha sumir. Uma emissão em andamento mantém o texto.
  14. Cancelamento recusado, se houver como provocar em homologação: modal só para quem pediu e "Cancelamento recusado: …" na linha. Se não houver, registrar "coberto pelos testes do backend (Tasks 40 e 41)".
  15. Teclado: ao abrir, o foco está em **Entendi**; Tab não sai do modal; Enter ou Espaço fecham; o foco volta ao elemento anterior.
  16. Movimento reduzido no sistema: o modal abre sem animação.
  17. DevTools › Rede: `GET /fiscal/nfse/my-rejections` a cada 10 s só enquanto há pedido de A em andamento, e depois a cada 5 min.
  18. Sessão expirada (apagar os cookies e esperar uma consulta): nenhum laço de requisições a `my-rejections` e nenhum modal de erro.
- [ ] **Step 3:** deixar no working tree (sem commit). A entrega da E10 traz:
  - a saída dos comandos;
  - as provas de mutação das Tasks 39 a 41;
  - as medições de `notice.mjs` e `dialog.mjs`;
  - o roteiro de 9 a 18.

**Ajuste da matriz de cobertura:**

| Item | Cobertura |
|---|---|
| RF-16 | T29 a T33 e T43 (o item do menu saiu, D15) |
| RF-18 | T39, T41, T42 e T44 |
| RF-19 | T40 e T43 |
| D15 | T39 a T45 |
| §11.12 | T39 a T41 |

### Ajustes finais da E10 (prevalecem sobre as Tasks 39, 40, 41 e 46)

O delta da Spec abaixo já foi aplicado à Spec; fica aqui como referência.

#### Decisões (delta)

1. **Sem janela de tempo.** Um aviso só aparece enquanto a recusa for o **desfecho final mais recente da venda**.
   - A regra fica num só lugar, `latestSaleOutcomes` em `nfse-rejections.ts`. Ela serve ao texto da venda (`saleFiscalNotice`) e ao modal (`pending`).
   - A consulta é feita por lote de vendas, sem N+1.
2. **Para que a lista de candidatos não cresça sem limite, a coluna passa a significar "aviso encerrado".** O nome muda de `rejection_acknowledged_at` para `notice_closed_at`.
   - O `pending()` encerra de vez dois tipos de candidato do próprio usuário:
     - desfecho não recusado (autorizado, cancelamento registrado);
     - recusa **superada** por desfecho final mais novo. Isso é permanente: pedidos mais novos nunca ficam mais antigos.
   - A confirmação (`acknowledge`) também encerra.
   - Ficam abertos só os pedidos em andamento e as recusas ainda atuais. Por isso o índice passa a ser parcial, sobre `notice_closed_at IS NULL`.
   - O GET passa a escrever, mas só faz um encerramento idempotente (`WHERE notice_closed_at IS NULL`). É seguro entre abas, e a alternativa seria espalhar ganchos pelo processor, pelo worker e pela reconciliação.
   - Limitação aceita: pedidos de quem nunca usa a web (só o Nero) ficam abertos até essa pessoa entrar. O custo é só espaço no índice parcial.
3. **Teto de segurança: no máximo 20 avisos por resposta** (`MAX_NOTICES_PER_FEED`), do mais antigo para o mais novo. O modal mostra um por vez, e os seguintes chegam depois que os primeiros são fechados.
4. **Backfill da 0070:** encerra tudo o que já tem desfecho final, inclusive o autorizado. Pedidos em andamento ficam abertos e, se forem recusados depois da implantação, abrem modal. A resposta 1 do usuário continua atendida.

#### Spec (delta)

- **RF-18 (substituir):** "**RF-18:** quem pediu a emissão ou o cancelamento vê, em qualquer rota, um modal com a recusa (empresa, pedido, nº da nota no cancelamento e motivo completo), **somente enquanto ela for o desfecho final mais recente da venda**. Aprovação, cancelamento registrado ou recusa mais nova na venda fazem o aviso não abrir mais. Pedido em andamento não muda isso. Fechar com o botão ou com Esc encerra o aviso de forma persistente e idempotente. Outros usuários não veem o modal. Recusas de antes da implantação não abrem modal."
- **§9.2 (substituir os parágrafos de janela e de confirmação):** "Candidatos: emissões e cancelamentos pedidos pelo usuário, nas empresas ativas em que ele tem `sales.access`, com `notice_closed_at` nulo. Um candidato vira aviso quando é uma recusa e continua sendo o desfecho final mais recente da venda (regra única `latestSaleOutcomes`, a mesma do texto da venda). Desfechos não recusados e recusas superadas são encerrados na própria consulta, e a confirmação do usuário também encerra. No máximo 20 avisos por resposta. Não há limite de tempo."
- **D15:** não cita prazo e não muda.
- **§10, 0070:** "`notice_closed_at` em `nfse_emission_requests` e `nfse_document_events`; índices parciais `(created_by_user_id) WHERE notice_closed_at IS NULL`; pedidos e eventos com desfecho final já existentes são encerrados."
- **§11.12:** trocar "janela de 30 dias" por "recusa superada por aprovação não aparece e é encerrada; recusa com emissão em andamento continua aparecendo".

#### Task 39 (delta)

- **Step 1, teste da 0070:**
  - O filtro do split passa de `'rejection_acknowledged_at" = now()'` para `'notice_closed_at" = now()'`.
  - No helper `acks`, trocar `table.rejectionAcknowledgedAt` por `table.noticeClosedAt`.
  - As expectativas passam a ser:
  ```ts
  expect(await acks(s.nfseEmissionRequests, rejected.id)).not.toBeNull();
  expect(await acks(s.nfseEmissionRequests, pending.id)).toBeNull();
  expect(await acks(s.nfseEmissionRequests, authorized.id)).not.toBeNull(); // desfecho final: encerrado
  expect(await acks(s.nfseDocumentEvents, refused.id)).not.toBeNull();
  ```
  - O título do teste passa a ser `'encerra os avisos de tudo que já tem desfecho final'`.
- **Step 3, schema:**
  - **Antes:** `rejectionAcknowledgedAt: timestamp('rejection_acknowledged_at', { withTimezone: true }),` e os índices `nfse_emissions_creator_idx` e `nfse_document_events_creator_idx` em `(createdByUserId, createdAt)`.
  - **Depois:**
  ```ts
  /** Aviso de recusa encerrado (visto, não aplicável ou superado) — D15. */
  noticeClosedAt: timestamp('notice_closed_at', { withTimezone: true }),
  // índices:
  index('nfse_emissions_open_notice_idx').on(t.createdByUserId).where(sql`${t.noticeClosedAt} IS NULL`),
  index('nfse_document_events_open_notice_idx').on(t.createdByUserId).where(sql`${t.noticeClosedAt} IS NULL`),
  ```
- **Backfill:** trocar os dois `UPDATE` por:
  ```sql
  --> statement-breakpoint
  UPDATE "nfse_emission_requests" r SET "notice_closed_at" = now()
   WHERE EXISTS (SELECT 1 FROM "nfse_dps" d WHERE d."emission_id" = r."id")
     AND NOT EXISTS (SELECT 1 FROM "nfse_dps" d WHERE d."emission_id" = r."id" AND d."status" NOT IN ('AUTHORIZED','REJECTED'));
  --> statement-breakpoint
  UPDATE "nfse_document_events" SET "notice_closed_at" = now() WHERE "status" IN ('REGISTERED','REJECTED');
  ```
- **Se a 0070 já tiver sido gerada com o desenho anterior:** remover o `.sql`, o snapshot e a entrada do journal da 0070, e gerar de novo com o mesmo `--name`. Ela não foi aplicada em nenhum banco compartilhado.
- **Step 5, mutação:** fica como está, retirando a cláusula `NOT EXISTS`. Esperado: FAIL em `pending.id`.

#### Task 40 (delta)

Trocar `NOTICE_LOOKBACK` e o corpo de `saleFiscalNotice` por:

```ts
export type SaleOutcome = { kind: 'EMISSION' | 'CANCELLATION'; id: string; rejected: boolean; message: string | null };
/** Desfecho final mais recente de cada venda (emissão ou cancelamento); andamento não conta. Regra única do texto da venda e do modal (D15). */
export async function latestSaleOutcomes(db: Db, companyIds: readonly string[], saleIds: readonly string[]): Promise<Map<string, SaleOutcome>> {
  const latest = new Map<string, SaleOutcome & { createdAt: Date }>();
  if (!companyIds.length || !saleIds.length) return latest;
  const emissions = await db.select({ id: nfseEmissionRequests.id, saleId: nfseEmissionRequests.saleId, createdAt: nfseEmissionRequests.createdAt }).from(nfseEmissionRequests)
    .where(and(inArray(nfseEmissionRequests.companyId, [...companyIds]), inArray(nfseEmissionRequests.saleId, [...saleIds])));
  const dps = emissions.length ? await db.select({ emissionId: nfseDps.emissionId, status: nfseDps.status, lastError: nfseDps.lastError }).from(nfseDps)
    .where(and(inArray(nfseDps.companyId, [...companyIds]), inArray(nfseDps.emissionId, emissions.map(e => e.id)))).orderBy(asc(nfseDps.dpsNumber)) : [];
  const events = await db.select({ id: nfseDocumentEvents.id, saleId: nfseDps.sourceSaleId, status: nfseDocumentEvents.status, lastError: nfseDocumentEvents.lastError, createdAt: nfseDocumentEvents.createdAt })
    .from(nfseDocumentEvents)
    .innerJoin(nfseDocuments, and(eq(nfseDocuments.companyId, nfseDocumentEvents.companyId), eq(nfseDocuments.id, nfseDocumentEvents.documentId)))
    .innerJoin(nfseDps, and(eq(nfseDps.companyId, nfseDocuments.companyId), eq(nfseDps.id, nfseDocuments.dpsId)))
    .where(and(inArray(nfseDocumentEvents.companyId, [...companyIds]), inArray(nfseDps.sourceSaleId, [...saleIds]), eq(nfseDocumentEvents.eventType, CANCELLATION_EVENT)));
  // Pedidos da mesma venda são serializados (D8/D13): a ordem de criação é a ordem dos desfechos.
  const consider = (saleId: string | null, createdAt: Date, outcome: SaleOutcome & { final: boolean }) => {
    if (!saleId || !outcome.final) return;
    const current = latest.get(saleId);
    if (!current || createdAt > current.createdAt) latest.set(saleId, { kind: outcome.kind, id: outcome.id, rejected: outcome.rejected, message: outcome.message, createdAt });
  };
  for (const e of emissions) consider(e.saleId, e.createdAt, { kind: 'EMISSION', id: e.id, ...emissionOutcome(dps.filter(d => d.emissionId === e.id)) });
  for (const e of events) consider(e.saleId, e.createdAt, { kind: 'CANCELLATION', id: e.id, ...cancellationOutcome(e.status, e.lastError) });
  return latest;
}
export async function saleFiscalNotice(db: Db, companyId: string, saleId: string): Promise<FiscalNotice | null> {
  const latest = (await latestSaleOutcomes(db, [companyId], [saleId])).get(saleId);
  return latest?.rejected && latest.message ? { kind: latest.kind, message: latest.message } : null;
}
```

- O teste da Task 40 não muda.
- **Step 6, mutação:** passa a ser "em `consider`, tirar o `!outcome.final`". Esperado: FAIL em "em andamento: mantém".

#### Task 41 (delta)

- **Step 1, testes:**
  - No primeiro teste, nenhuma mudança de asserção: a venda do cancelamento recusado tem como desfecho mais recente o próprio cancelamento.
  - No segundo teste, **remover** as linhas de `old` (o `rejectedEmission` com 31 dias, o `update` de `createdAt` e o `toEqual([seen.id])`) e trocar por `expect((await service.pending(world.owner)).rejections.map(r => r.id)).toEqual([seen.id]);`.
  - **Acrescentar** o teste:
  ```ts
  it('só a recusa ainda atual da venda aparece: superada por aprovação some (e é encerrada); com emissão em andamento continua', async () => {
    const world = await createWorld(db);
    const service = new NfseRejectionsService(fiscalServices(db, world).database);
    const dated = (id: string, minutesAgo: number) => db.update(s.nfseEmissionRequests).set({ createdAt: new Date(Date.now() - minutesAgo * 60_000) }).where(eq(s.nfseEmissionRequests.id, id));
    const saleA = await createConfirmedSale(db, world);
    const superseded = await rejectedEmission(world, saleA, 1); await dated(superseded.id, 30);
    const approved = await seedEmission(db, world, saleA, { dpsStatus: 'AUTHORIZED', number: 2 }); await dated(approved.emission.id, 20);
    const saleB = await createConfirmedSale(db, world);
    const current = await rejectedEmission(world, saleB, 3); await dated(current.id, 30);
    const running = await seedEmission(db, world, saleB, { dpsStatus: 'RESERVED', number: 4 }); await dated(running.emission.id, 20);
    const feed = await service.pending(world.owner);
    expect(feed.rejections.map(r => r.id)).toEqual([current.id]);
    expect(feed.watch).toBe(true);
    const closed = async (id: string) => (await db.select({ at: s.nfseEmissionRequests.noticeClosedAt }).from(s.nfseEmissionRequests).where(eq(s.nfseEmissionRequests.id, id)))[0].at;
    expect(await closed(superseded.id)).not.toBeNull(); // superada: encerrada de vez
    expect(await closed(approved.emission.id)).not.toBeNull(); // desfecho não recusado: encerrado
    expect(await closed(current.id)).toBeNull();
    expect(await closed(running.emission.id)).toBeNull();
  });
  ```
- **Step 3, serviço:**
  - Remover `NOTICE_WINDOW_MS`, o `since` e os dois `gte(…createdAt, since)`.
  - Trocar `isNull(…rejectionAcknowledgedAt)` por `isNull(…noticeClosedAt)` nas duas consultas.
  - Acrescentar a constante `const MAX_NOTICES_PER_FEED = 20;`, com o comentário `/** Teto de segurança por resposta; o modal mostra um por vez. */`.
  - Trocar os dois laços `for` e o `return` por:
  ```ts
  const candidates: NfseRejectionNotice[] = [];
  const settled = { emissions: [] as string[], events: [] as string[] };
  let watch = false;
  for (const e of emissions) {
    const outcome = emissionOutcome(dps.filter(d => d.emissionId === e.id));
    if (!outcome.final) watch = true;
    else if (!outcome.rejected) settled.emissions.push(e.id);
    else candidates.push({ kind: 'EMISSION', ...e, documentNumber: null, message: outcome.message! });
  }
  for (const e of events) {
    const outcome = cancellationOutcome(e.status, e.lastError);
    if (!outcome.final) watch = true;
    else if (!outcome.rejected) settled.events.push(e.id);
    else candidates.push({ kind: 'CANCELLATION', id: e.id, companyId: e.companyId, companyName: e.companyName, saleId: e.saleId, orderCode: e.orderCode, documentNumber: e.documentNumber, message: outcome.message!, createdAt: e.createdAt });
  }
  // D15: só a recusa que ainda é o desfecho final mais recente da venda; a superada nunca volta a ser atual.
  const latest = await latestSaleOutcomes(db, companyIds, [...new Set(candidates.map(c => c.saleId))]);
  const rejections = candidates.filter(c => {
    const outcome = latest.get(c.saleId);
    const current = outcome?.kind === c.kind && outcome.id === c.id;
    if (!current) (c.kind === 'EMISSION' ? settled.emissions : settled.events).push(c.id);
    return current;
  });
  await this.close(userId, settled, now);
  return { rejections: rejections.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).slice(0, MAX_NOTICES_PER_FEED), watch };
  ```
  - Novo método privado:
  ```ts
  /** Encerramento idempotente (seguro entre abas): só do autor e só o que ainda está aberto. */
  private async close(userId: string, settled: { emissions: string[]; events: string[] }, now: Date) {
    const db = this.database.db;
    if (settled.emissions.length) await db.update(nfseEmissionRequests).set({ noticeClosedAt: now })
      .where(and(inArray(nfseEmissionRequests.id, settled.emissions), eq(nfseEmissionRequests.createdByUserId, userId), isNull(nfseEmissionRequests.noticeClosedAt)));
    if (settled.events.length) await db.update(nfseDocumentEvents).set({ noticeClosedAt: now })
      .where(and(inArray(nfseDocumentEvents.id, settled.events), eq(nfseDocumentEvents.createdByUserId, userId), isNull(nfseDocumentEvents.noticeClosedAt)));
  }
  ```
  - No `acknowledge`, trocar `rejectionAcknowledgedAt` por `noticeClosedAt` nos dois `coalesce`.
  - Atualizar o JSDoc de `pending`: "Recusas ainda atuais pedidas pelo usuário (…); encerra o que não é mais aviso; `watch` = há pedido dele em andamento."
  - Importar `latestSaleOutcomes`.
- **Step 6, mutações:**
  - O item 3 passa a ser: "tirar `isNull(noticeClosedAt)` da consulta de emissões. Esperado: FAIL depois da confirmação, porque `seen` reaparece."
  - Acrescentar o item 5: "trocar o `filter` de `rejections` por `candidates` sem a checagem `current`. Esperado: FAIL no teste novo, porque `superseded` aparece."

#### Task 46 (delta, roteiro)

- **Item 12 (substituir):** "A sai do sistema antes do resultado; a nota é recusada. Ao entrar de novo, o modal aparece uma vez."
- **Novo item 12b:** "A sai; a nota de A é recusada; B corrige e emite com sucesso a mesma venda. Quando A entra, **não** aparece modal, e a linha não mostra texto."
- **Novo item 12c:** "A sai; a nota de A é recusada; B inicia uma nova emissão, que fica em andamento. Quando A entra, o modal aparece, e a linha continua com "Não autorizada: …"."
- **Item 13:** não muda.

---

### Ajustes da revisão da E10 (prevalecem sobre as Tasks 37, 41, 44 e 46)

> Notas da coordenação: (1) no `acknowledge` abaixo, use `coalesce(<coluna>, now())` (relógio do banco) em vez de `${now}`: o driver não infere o tipo de um `Date` JS como parâmetro (já corrigido assim na implementação, e aceito pelo Revisor). (2) Numeração do roteiro: o item "Ajuda" (Task 37 C4) é o 19; o item novo de "parar a API por 10 s" deste bloco passa a ser o **20**.

#### 1. Polling só para com 401/403: confirmado

O código do Plan contrariava a minha própria decisão 1, e a correção do Implementador está certa. Depois de um erro, o React Query mantém o último `data`. Assim, com `watch` ativo o ritmo continua em 10 s, e sem nenhum dado o intervalo é de 5 min.

**Task 44, Step 1 (`NfseRejectionNotices`):**

Antes:
```ts
      // 401/403: sessão encerrada ou origem recusada; o polling para (sem laço) e o fluxo de sessão existente assume.
      refetchInterval: query => query.state.error ? false : query.state.data?.watch ? WATCH_POLL_MS : IDLE_POLL_MS,
```
Depois:
```ts
      // Só 401/403 encerram o polling (sessão encerrada ou origem recusada; o fluxo de sessão existente assume).
      // Rede ou 5xx: mantém o ritmo (o último `data` segue valendo), para a recusa chegar quando a API voltar.
      refetchInterval: query => authFailure(query.state.error) ? false : query.state.data?.watch ? WATCH_POLL_MS : IDLE_POLL_MS,
```

**Task 46, roteiro, item novo 19:** "Com A em **Financeiro** e um pedido de A em andamento, parar a API por 10 s e religar. O `GET /fiscal/nfse/my-rejections` volta a sair a cada 10 s sem trocar de aba, e a recusa, se vier, abre o modal."

#### 2. Teste permanente do filtro `sales.access`

Conferi o caso do Revisor nas fixtures reais. `createWorld` cria `company` e `accountId`, e o vínculo usa `companyUsers` e `accountMembers`, como em `nfse-fixtures.ts:58-59`.

**Task 41, acrescentar o Step 1.1 (complemento, achado da revisão da E10)** no `describe('avisos de recusa para quem pediu (RF-18)')`:
```ts
it('vínculo ativo sem sales.access: não vê a recusa nem a encerra', async () => {
  const world = await createWorld(db);
  const elsewhere = await createWorld(db);
  const service = new NfseRejectionsService(fiscalServices(db, world).database);
  // O titular de `world` entra em `elsewhere` como colaborador ativo só com emissão (sem sales.access).
  const [company] = await db.select({ accountId: s.companies.accountId }).from(s.companies).where(eq(s.companies.id, elsewhere.company));
  await db.insert(s.companyUsers).values({ companyId: elsewhere.company, userId: world.owner, role: 'COLLABORATOR' });
  await db.insert(s.accountMembers).values({ accountId: company.accountId, userId: world.owner, roleLabel: 'COLLABORATOR', permissions: ['sales.nfse_issue'] });
  const hidden = await rejectedEmission(elsewhere, await createConfirmedSale(db, elsewhere), 1, 'X');
  await db.update(s.nfseEmissionRequests).set({ createdByUserId: world.owner }).where(eq(s.nfseEmissionRequests.id, hidden.id));
  expect((await service.pending(world.owner)).rejections).toEqual([]);
  const [row] = await db.select({ at: s.nfseEmissionRequests.noticeClosedAt }).from(s.nfseEmissionRequests).where(eq(s.nfseEmissionRequests.id, hidden.id));
  expect(row.at).toBeNull(); // fora do escopo: nem aviso nem encerramento
});
```
- Se o tipo de `permissions` exigir, usar `['sales.nfse_issue'] satisfies PermissionKey[]`.
- **Mutação 6 (Step 6):** em `pending`, tirar o `.filter(m => denialOf(m.actor, SALES_ACCESS) === null)`. Esperado: FAIL nesse teste, com `expected [ { kind: 'EMISSION', … message: 'X' … } ] to deeply equal []`. Restaurar e rodar até PASS.

#### 3. Item 15 do roteiro: confirmado com ajuste

Antes: "15. Teclado: ao abrir, o foco está em **Entendi**; Tab não sai do modal; Enter ou Espaço fecham; o foco volta ao elemento anterior."

Depois: "15. Teclado: ao abrir, o foco está em **Entendi**. Tab e Shift+Tab não alcançam nenhum elemento da página por trás do modal; o foco pode ir para a interface do navegador, que é o comportamento nativo do `showModal()`. Enter ou Espaço em **Entendi** fecham, e Esc também. O foco volta ao elemento anterior."

#### 4. `rg` da Task 37, Step 2

O comando amplo dava dois falsos positivos:
- `'DANFSe v2.0'` em `danfse-layout.ts`, que é o título do DANFSe real (NT 008), exceção prevista na Task 26;
- "ainda não está disponível" em `features/files/SaleAttachments.tsx:74`, que não é fiscal.

Antes:
```bash
rg -n "NFSE_CONTRACT\b|transportRefusal|DANFSe v2.0|Abra o pedido para ver o motivo|ainda não disponível|ainda não está disponível" backend/src frontend/src
```
Depois:
```bash
rg -n "NFSE_CONTRACT\b|transportRefusal|Abra o pedido para ver o motivo" backend/src frontend/src
rg -n "ainda não disponível|ainda não está disponível" backend/src/fiscal frontend/src/features/fiscal frontend/src/features/sales frontend/src/features/companies backend/src/support/help/emitir-nfse.md backend/src/support/help/cancelar-substituir-nfse.md backend/src/support/help/series-nfse.md
rg -n "DANFSe v2.0" backend/src frontend/src
```
Esperado:
- primeiro e segundo comandos: nenhum resultado;
- terceiro: só `backend/src/fiscal/danfse-layout.ts` (`headerTitle`, título do DANFSe real da NT 008, exceção da Task 26). Ocorrência em `nfse-pdf.ts` (prévia) ou no frontend é falha.

#### 5. `acknowledge` de pedido em andamento: recomendo (a)

Encerrar antes do desfecho apaga um aviso que ainda não existe e anula a garantia da D15 para aquele pedido. A checagem usa a regra única (`emissionOutcome` e `cancellationOutcome`). Ler antes de atualizar não gera corrida, porque o desfecho final recusado é irreversível. Um pedido inelegível recebe 404 ("Aviso não encontrado."), a mesma resposta de "não é seu", sem revelar nada.

**Task 41, Step 3, `acknowledge` (substituir o método inteiro):**
```ts
/** Idempotente; só o autor e só recusa com desfecho final (irreversível, então ler e depois gravar não disputa). Fora disso: 404, sem revelar o recurso. */
async acknowledge(userId: string, kind: NfseRejectionKind, id: string) {
  const db = this.database.db;
  const now = new Date();
  const notFound = () => new NotFoundException('Aviso não encontrado.');
  if (kind === 'EMISSION') {
    const [owned] = await db.select({ id: nfseEmissionRequests.id }).from(nfseEmissionRequests)
      .where(and(eq(nfseEmissionRequests.id, id), eq(nfseEmissionRequests.createdByUserId, userId))).limit(1);
    const dps = owned ? await db.select({ status: nfseDps.status, lastError: nfseDps.lastError }).from(nfseDps).where(eq(nfseDps.emissionId, id)) : [];
    if (!emissionOutcome(dps).rejected) throw notFound();
    await db.update(nfseEmissionRequests).set({ noticeClosedAt: sql`coalesce(${nfseEmissionRequests.noticeClosedAt}, ${now})` })
      .where(and(eq(nfseEmissionRequests.id, id), eq(nfseEmissionRequests.createdByUserId, userId)));
    return;
  }
  const [event] = await db.select({ status: nfseDocumentEvents.status, lastError: nfseDocumentEvents.lastError }).from(nfseDocumentEvents)
    .where(and(eq(nfseDocumentEvents.id, id), eq(nfseDocumentEvents.createdByUserId, userId))).limit(1);
  if (!event || !cancellationOutcome(event.status, event.lastError).rejected) throw notFound();
  await db.update(nfseDocumentEvents).set({ noticeClosedAt: sql`coalesce(${nfseDocumentEvents.noticeClosedAt}, ${now})` })
    .where(and(eq(nfseDocumentEvents.id, id), eq(nfseDocumentEvents.createdByUserId, userId)));
}
```
- A confirmação de recusa já confirmada continua devolvendo 204, porque ela segue elegível.
- O caso de outro usuário continua devolvendo 404.

**Task 41, acrescentar o Step 1.2:**
```ts
it('confirmação de pedido em andamento é recusada (404) e não encerra; a recusa posterior aparece', async () => {
  const world = await createWorld(db);
  const service = new NfseRejectionsService(fiscalServices(db, world).database);
  const running = await seedEmission(db, world, await createConfirmedSale(db, world), { dpsStatus: 'RESERVED', number: 1 });
  await expect(service.acknowledge(world.owner, 'EMISSION', running.emission.id)).rejects.toBeInstanceOf(NotFoundException);
  const [open] = await db.select({ at: s.nfseEmissionRequests.noticeClosedAt }).from(s.nfseEmissionRequests).where(eq(s.nfseEmissionRequests.id, running.emission.id));
  expect(open.at).toBeNull();
  await db.update(s.nfseDps).set({ status: 'REJECTED', lastError: 'Motivo tardio' }).where(eq(s.nfseDps.id, running.dps.id));
  expect((await service.pending(world.owner)).rejections.map(r => r.message)).toEqual(['Motivo tardio']);
  const { document } = await seedEmission(db, world, await createConfirmedSale(db, world), { dpsStatus: 'AUTHORIZED', number: 2 });
  const pendingCancel = await seedCancellationEvent(db, world, document!.id, 'PENDING');
  await expect(service.acknowledge(world.owner, 'CANCELLATION', pendingCancel.id)).rejects.toBeInstanceOf(NotFoundException);
});
```
**Mutação 7 (Step 6):** tirar o `!emissionOutcome(dps).rejected` (deixando `if (!owned) throw notFound();`). Esperado: FAIL no Step 1.2, porque a promessa resolve e o teste esperava `NotFoundException`. Restaurar e rodar até PASS.

**Spec §9.2, acrescentar:** "A confirmação só vale para recusa com desfecho final do próprio usuário. Pedido em andamento ou recurso de outro usuário recebem 404."

---

## Autorrevisão de cobertura contra a Spec

*Requisitos funcionais:*

| RF | Coberto por |
|---|---|
| RF-01 | T6 (prévia, ambiente da empresa ou do documento substituído), T10 (prontidão e conexão) e T7 Step C2 (a substituição emite na série e no ambiente da nota original) |
| RF-02 | T7 (ambiente do snapshot; 409 na troca de ambiente) |
| RF-03 | T7 Step C2 (processamento, URL, `tpAmb` 2 e `chSubstda` no ambiente do documento; original SUBSTITUTED), T8 (processor e documento), T9 (eventos), T25 (PDF a partir do registro) |
| RF-04 | T5 (`tpAmb` no DPS e no evento), T8 (retorno divergente recusado), T18 (`ownsNfse` compara `tpAmb`) |
| RF-05 | T3 (`allowedHost` por ambiente) e T4 (cliente) |
| RF-06 | T6 e T10 (`SERIES_NOT_FOUND` sem reserva) |
| RF-07 | T18 (E0014 e timeout com nota alheia vão para `DPS_NUMBER_TAKEN`) |
| RF-08 | T5 (`competenceSupported`) e T6 |
| RF-09 | T11 a T14 (trava em transação, prévia e `companyLocked`) e T32 e T33 (tela) |
| RF-10 | T9 (sem travas de produção) e T19 (E0050 e E0822) |
| RF-11 | T15 (classificação), T17 (`notSent`, RETRY e descarte) e T19 (evento RETRY) |
| RF-12 | T3 (`reason`), T6 e T7 (`PRODUCTION_UNAVAILABLE`) |
| RF-13 | T23 a T25 |
| RF-14 | T27 |
| RF-15 | T21 e T22 |
| RF-16 | T29 a T33, T35 e T36 |
| RF-17 | T16, T17, T20 e T27 (outbox FAILED) |

*Decisões do usuário:*

| D | Coberta por |
|---|---|
| D1 | T5 e T6 |
| D2 | T6 a T10 e T34 |
| D3 | T3 |
| D4 | T7 (`latest` sem filtro de ambiente) e T7 Step C1 (teste 9, inclusive o encadeamento `previousEmissionId` entre ambientes, decisão 6 da E2) |
| D5 | T2 (textos literais) e T34 (sem aviso de produção) |
| D6 | T24 a T26 (texto "Simples Nacional: x%" confirmado em 07/12/2026) |
| D7 | T27 |
| D8 | T11 a T14 |
| D9 | T1 (suíte e fixtures permanentes) e T37 |
| D10 | T3 (`PACKAGE_MISSING`, sem XSD provisório) e T28 (ativação) |
| D11 | T21 e T22 |
| D12 | T29 a T33 |
| D13 | Mantida: T9 remove só as travas de produção e preserva a checagem da venda em `nfse-document-actions.service.ts:48` |
| D14 | T16, T17, T20 e T27 |

*Os 11 grupos de testes da §11:*

| Grupo | Task |
|---|---|
| 1. Ambiente na emissão | T7 |
| 2. Eventos | T9 |
| 3. `tpAmb` | T5 e T8 |
| 4. "Série não encontrada" | T6 |
| 5. Numeração preenchida | T18 |
| 6. 2027 | T6 |
| 7. Host | T3 |
| 8. Trava da empresa (incluindo `Promise.allSettled`, 2 grupos e cancelamento aceito) | T14 |
| 9. Nota de homologação trava a venda | T7 Step C1. A Spec diz "→ `NFSE_ALREADY_AUTHORIZED`"; o contrato fixado é a prévia com o issue `NFSE_ALREADY_AUTHORIZED` e `canEmit=false`, mais a emissão 422 `NFSE_NOT_READY` com o mesmo issue e sem DPS de produção |
| 10. DANFSe | T25 |
| 11. Descarte automático | T16, T17 e T20 (preparação, certificado, conexão esgotada, não descartáveis, concorrência, erro de dados na prévia), com T27 complementando pela outbox |

*Lacunas e divergências registradas:*
- O script de lint não existe (a §11 o cita).
- `lastRejection` é um desvio aditivo da D12 (decisão 1 da E8).
- O ensaio da classificação TLS fica como passo operacional antes da ativação (T28).

---

## Etapa E11: produção no leiaute 1.01 (D16)

> **Acrescentada em 08/12/2026.** Substitui a entrada provisória de PRODUCTION (`808410f`). Sem commit.

**Goal:** a produção emite e cancela no leiaute 1.01, validando no pacote oficial 20260209. A homologação continua em 1.02, e a troca futura fica só na configuração.

**Critérios de aceite:**
- DPS e pedido de cancelamento de produção saem em `versao="1.01"` e passam no pacote de produção; os de homologação continuam em 1.02 e passam no pacote dela.
- A nota real autorizada não gera `SCHEMA_WARNING`, inclusive com chave alfanumérica.
- `NFSE_LAYOUT_VERSION` não existe mais.
- Suíte e typecheck verdes; documento de operação atualizado.

**Comandos** (na raiz): `npm run test -w @gestaonf/api -- nfse-production` · `npm run typecheck -w @gestaonf/api`

### Task 47: Pacote oficial de produção 1.01

**Files:** Create `backend/src/fiscal/contracts/production-20260209/` (10 XSD) · Test `backend/tests/nfse-production.test.ts`

- [x] **Step 1: teste que falha.** Acrescentar `readdirSync` ao import de `node:fs`.
```ts
describe('pacote de produção 1.01 (D16)', () => {
  const contracts = new URL('../src/fiscal/contracts/', import.meta.url);
  const read = (dir: string, name: string) => readFileSync(new URL(`${dir}/${name}`, contracts), 'utf8');
  it('pacote oficial 20260209 só com as correções locais comentadas (série sem âncoras e chave alfanumérica)', () => {
    const names = readdirSync(new URL('production-20260209/', contracts)).sort();
    expect(names).toEqual(['CNC_v1.00.xsd', 'DPS_v1.01.xsd', 'NFSe_v1.01.xsd', 'evento_v1.01.xsd', 'pedRegEvento_v1.01.xsd', 'tiposCnc_v1.00.xsd', 'tiposComplexos_v1.01.xsd', 'tiposEventos_v1.01.xsd', 'tiposSimples_v1.01.xsd', 'xmldsig-core-schema.xsd']);
    // 1 (TSSerieDPS) + 4 (TSChaveNFSe, TSIdNFSe, TSIdPedRegEvt, TSIdEvento), todas datadas 08/12/2026
    expect(names.map(n => read('production-20260209', n)).join('\n').match(/GestaoNF \d{2}\/\d{2}\/\d{4}/g)).toEqual(Array(5).fill('GestaoNF 08/12/2026'));
    const simple = read('production-20260209', 'tiposSimples_v1.01.xsd');
    expect(simple).toContain('<xs:pattern value="1\\.00|1\\.01"/>'); // TVerNFSe oficial, sem o 1.02 da homologação
    expect(simple).toContain('<xs:pattern value="0{0,4}\\d{1,5}"/>');
  });
  it('nenhum pacote tem padrão com âncora ^ ou $ (o libxml2 lê como literal)', () => {
    for (const dir of readdirSync(contracts, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name))
      for (const name of readdirSync(new URL(`${dir}/`, contracts)).filter(n => n.endsWith('.xsd')))
        expect(read(dir, name), `${dir}/${name}`).not.toMatch(/<xs:pattern value="\^|\$"\s*\/>/);
  });
});
```
- [x] **Step 2:** rodar. Esperado: FAIL (a pasta não existe).
- [x] **Step 3: copiar o pacote.** Copiar sem alterações os 10 arquivos de `C:\Users\pedro\AppData\Local\Temp\claude\s\995606386484\scratchpad\xsd-prod\Schemas\1.01\`. **Não** usar `proto\xsd`, que já vem corrigido. Depois, em `tiposSimples_v1.01.xsd`:
  - TSSerieDPS:
    ```xml
          <!-- GestaoNF 08/12/2026: o pacote oficial usa ^ e $, que o libxml2 (xmllint-wasm) lê como literais e recusa qualquer série; mesma regra sem as âncoras. -->
          <xs:pattern value="0{0,4}\d{1,5}"/>
    ```
  - **Q1 (decidida pelo Pedro em 08/12/2026):** aplicar em TSChaveNFSe, TSIdNFSe, TSIdPedRegEvt e TSIdEvento as mesmas correções de chave alfanumérica já feitas em `homologation-20261124/tiposSimples_v1.01.xsd`. Lá, elas são as linhas comentadas "GestaoNF 07/12/2026", perto das linhas 211, 1569 e 1582; confira todas. Cada uma leva o próprio comentário "GestaoNF 08/12/2026: a SEFIN gera a chave com o código numérico final alfanumérico (ex.: ...00001BZXU5); validação local não pode ser mais rígida que a SEFIN." Se a contagem de tipos corrigidos na homologação não for 4, ajustar a expectativa do teste ao número real e registrar.
  - Não alterar `xmldsig-core-schema.xsd`, que tem DOCTYPE.
- [x] **Step 4:** rodar. Esperado: PASS. **Mutação:** recolocar as âncoras e confirmar que os dois testes falham. Depois, restaurar.

### Task 48: Leiaute por ambiente no registro e nos montadores

**Files:** Modify `backend/src/fiscal/nfse-environments.ts`, `backend/src/fiscal/nfse-contract.ts`, `backend/src/fiscal/nfse-event-contract.ts`, `backend/tests/nfse-fixtures.ts` · Test `backend/tests/nfse-production.test.ts`

- [x] **Step 1: testes que falham.** Importar `CITY` das fixtures e `signEvent`/`validateEventXml` de `nfse-event-contract.js`.
```ts
describe('leiaute por ambiente (D16)', () => {
  const nbs = (JSON.parse(readFileSync(new URL('../src/fiscal/contracts/homologation-20261124/nbs-codes.json', import.meta.url), 'utf8')) as string[])[0];
  async function fullMeEpp() {
    const world = await createWorld(db);
    await setMeEpp(db, world, '6.00');
    const sale = await createConfirmedSale(db, world);
    const base = await fiscalServices(db, world).previews.build(world.company, sale.id, {});
    const snapshot = { ...base, issuer: { ...base.issuer, municipalRegistration: '12345' },
      customer: { ...base.customer, cityIbgeCode: CITY, postalCode: '20000000', street: 'Rua A', number: '1', district: 'Centro', email: 'cliente@example.test' } };
    return { world, snapshot, group: { ...snapshot.groups[0], nbsCode: nbs, municipalTaxCode: '001', discountAmount: '10.00' } };
  }
  it('registro: produção 1.01 no pacote oficial; homologação 1.02', () => {
    expect(NFSE_ENVIRONMENTS.PRODUCTION).toMatchObject({ tpAmb: '1', layoutVersion: '1.01', contractId: 'national-production-20260209', schemaDir: 'production-20260209', allowedHost: TEST_PRODUCTION_HOST });
    expect(NFSE_ENVIRONMENTS.HOMOLOGATION).toMatchObject({ layoutVersion: '1.02', schemaDir: 'homologation-20261124' });
  });
  it('mesma DPS: produção em 1.01 (sem finNFSe/indDest, cNBS após xDescServ) e homologação em 1.02, cada uma válida no próprio pacote', async () => {
    const { world, snapshot, group } = await fullMeEpp();
    const subst = { documentId: randomUUID(), accessKey: accessKey(world.issuerTaxId, 1), reasonCode: '99', reasonText: 'Correção de dados do tomador' };
    for (const variant of [snapshot, { ...snapshot, substitution: subst }]) {
      const production = buildDps({ ...variant, environment: 'PRODUCTION' }, group, '1', variant.generatedAt).xml;
      const homologation = buildDps({ ...variant, environment: 'HOMOLOGATION' }, group, '1', variant.generatedAt).xml;
      expect(production).toContain('versao="1.01"');
      expect(production).not.toMatch(/<finNFSe>|<indDest>/);
      expect(production).toMatch(/<\/xDescServ><cNBS>/);
      expect(homologation).toContain('versao="1.02"');
      expect(homologation).toMatch(/<finNFSe>0<\/finNFSe>[\s\S]*<indDest>0<\/indDest>[\s\S]*<\/cNBS><xDescServ>/);
      expect(await validateFiscalXml(production, 'DPS', 'PRODUCTION')).toEqual({ valid: true, errors: [] });
      expect(await validateFiscalXml(homologation, 'DPS', 'HOMOLOGATION')).toEqual({ valid: true, errors: [] });
    }
  });
  it('pedido de cancelamento assinado leva a versão do ambiente e é válido no pacote dele (inclusive chave alfanumérica)', async () => {
    const taxId = newCnpj(); const { key, cert } = testCredential();
    for (const [environment, versao] of [['PRODUCTION', '1.01'], ['HOMOLOGATION', '1.02']] as const) {
      const signed = signEvent(buildCancellationRequest({ accessKey: accessKey(taxId, 1), authorTaxId: taxId, reasonCode: '1', reasonText: 'Erro de digitação no valor', environment, at: new Date('2026-12-08T12:00:00Z') }), key, cert, 'RSA_SHA256');
      expect(signed).toContain(`versao="${versao}"`);
      expect(await validateEventXml(signed, 'pedRegEvento', environment)).toEqual({ valid: true, errors: [] });
    }
    // acrescentar o mesmo caso com uma chave de 50 posições terminada em alfanuméricos (padrão ACCESS_KEY_PATTERN), em PRODUCTION
  });
  it('nota real 1.01: enviada em 1.01, autorizada sem aviso de esquema e com DANFSe', async () => {
    enableProduction();
    const world = await createWorld(db, 'PRODUCTION');
    const sale = await createConfirmedSale(db, world);
    const calls: SefinRequest[] = [];
    const { dps, document } = await emitAndAuthorize(fiscalServices(db, world, sefinStub(calls)), world, sale.id);
    expect(calls[0].xml).toContain('versao="1.01"');
    expect(document).toMatchObject({ environment: 'PRODUCTION', status: 'AUTHORIZED' });
    expect(await validateFiscalXml(document.officialXml, 'NFSe', 'PRODUCTION')).toEqual({ valid: true, errors: [] });
    expect(await db.select().from(s.nfseEvents).where(and(eq(s.nfseEvents.dpsId, dps.id), eq(s.nfseEvents.action, 'SCHEMA_WARNING')))).toEqual([]);
    expect(danfseContent({ officialXml: document.officialXml, status: 'AUTHORIZED' }).qrUrl).toContain(document.accessKey);
  });
});
```
  Os nomes de helpers e de colunas acima são indicativos. Ajustar aos que existem nas fixtures e no schema, sem mudar o que cada teste prova.
- [x] **Step 2:** rodar. Esperado: FAIL (`layoutVersion` não existe e a versão sai 1.02).
- [x] **Step 3: registro** (`nfse-environments.ts`):
  - Acrescentar `export type NfseLayoutVersion = '1.01' | '1.02';` e o campo `layoutVersion: NfseLayoutVersion`, com o doc "Versão do leiaute (atributo versao, TVerNFSe) aceita pelos endpoints do ambiente; o montador traduz a versão em campos (nfse-contract.ts)".
  - Comentário de `schemaDir`: "pacote oficial; correção local só comentada com `GestaoNF <data>`".
  - HOMOLOGATION: `layoutVersion: '1.02'`, levando para cá o comentário que hoje fica em `nfse-contract.ts:11-12` (a Produção Restrita só aceita 1.02).
  - PRODUCTION: trocar o comentário provisório por `// D16 (08/12/2026): produção no leiaute 1.01 (NT 004) até a SEFIN publicar os endpoints e o pacote 1.02. Troca: docs/operations/nfse-producao.md, "Troca do leiaute de produção".` e usar `layoutVersion: '1.01', contractId: 'national-production-20260209', schemaDir: 'production-20260209'` (host `sefin.nfse.gov.br`).
- [x] **Step 4: montador da DPS** (`nfse-contract.ts`). Remover `NFSE_LAYOUT_VERSION` e o comentário dela. Em `buildDps`:
```ts
  const layout = NFSE_ENVIRONMENTS[snapshot.environment].layoutVersion;
  // NT 009 (1.02): finNFSe e indDest obrigatórios e cNBS antes de xDescServ. No 1.01 (NT 004) os dois não existem e cNBS vem depois (D16).
  const nt009 = layout === '1.02';
  const serviceText = nt009 ? `${tag('cNBS', group.nbsCode)}${tag('xDescServ', group.description)}` : `${tag('xDescServ', group.description)}${tag('cNBS', group.nbsCode)}`;
```
  No template, usar `versao="${layout}"`, `${nt009 ? tag('finNFSe', '0') : ''}` e `${nt009 ? tag('indDest', '0') : ''}`, e trocar o par cNBS/xDescServ por `${serviceText}`.
- [x] **Step 5: pedido de evento** (`nfse-event-contract.ts`): tirar `NFSE_LAYOUT_VERSION` do import e usar `const { tpAmb, layoutVersion } = NFSE_ENVIRONMENTS[input.environment];` no `versao` e no `tpAmb`. Atualizar o comentário da linha 4 para "versão do leiaute pelo registro (D16)".
- [x] **Step 6: fixture** (`nfse-fixtures.ts`). Os testes de produção que já existem (worker, eventos, DANFSe) passam a validar no pacote 1.01 real:
```ts
/** Nota real habilitada para teste com o registro real de produção (pacote e leiaute, D16) e as variáveis do ambiente. */
export function enableProduction() {
  restoreProduction();
  Object.assign(process.env, { NFSE_PRODUCTION_ENABLED: 'true', NFSE_SEFIN_PRODUCTION_URL: PRODUCTION_BASE_URL });
}
```
  Se `TEST_PRODUCTION_HOST`/`PRODUCTION_BASE_URL` não forem o host real `sefin.nfse.gov.br`, alinhar as fixtures ao host real do registro.
- [x] **Step 7:** suíte e typecheck. Esperado: PASS. Depois, `rg -n "NFSE_LAYOUT_VERSION" backend frontend` deve vir vazio.
- [x] **Step 8: mutações.** Uma de cada vez, confirmar a falha e restaurar:
  - (a) `cNBS` antes de `xDescServ` no 1.01;
  - (b) `finNFSe` no 1.01;
  - (c) `versao="1.02"` fixo no evento;
  - (d) `layoutVersion: '1.02'` em PRODUCTION.

### Task 49: Documento de operação e fechamento

**Files:** Modify `docs/operations/nfse-producao.md`

- [x] **Step 1:** trocar a nota "Estado em 08/12/2026 (provisório)" por esta (mantendo a frase sobre TLS):
  > **Estado atual (D16, 08/12/2026):** produção no leiaute **1.01 (NT 004)**, com o pacote oficial `esquemas-xsd-v1.01-20260209` em `contracts/production-20260209/` (fonte: https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/esquemas-xsd-v1.01-20260209.zip). Correções locais comentadas: série sem âncoras e chave alfanumérica. A homologação segue em 1.02. Limitação: CNPJ alfanumérico não emite em produção até a troca.
- [x] **Step 2:** acrescentar a seção **"Troca do leiaute de produção (1.01 → 1.02)"**:
  1. Confirmar no Portal a publicação dos endpoints 1.02 de produção e do pacote XSD 1.02. Registrar URL, data e versão.
  2. Conferir que não há pendência assinada em produção. Esta consulta só lê; se houver pendência, reconciliar ou esperar antes da troca:
     `SELECT 'dps', id, status FROM nfse_dps WHERE environment='PRODUCTION' AND status IN ('RESERVED','READY','SENDING','UNKNOWN') UNION ALL SELECT 'evento', id, status FROM nfse_document_events WHERE environment='PRODUCTION' AND status IN ('PENDING','READY','SENDING','UNKNOWN');`
     Conferir os status reais no `schema.ts`.
  3. Copiar o pacote para `contracts/production-<AAAAMMDD>/`. Correção local só para âncoras `^`/`$` e chave alfanumérica, sempre comentada.
  4. Na entrada PRODUCTION: `layoutVersion: '1.02'`, `contractId: 'national-production-<AAAAMMDD>'`, `schemaDir` e, se mudar, `allowedHost`. Atualizar o teste "registro: produção 1.01…" e as expectativas `1.01` da E11. O montador não muda.
  5. Pôr a URL nova em `NFSE_SEFIN_PRODUCTION_URL` e reiniciar API e worker.
  6. Rodar suíte e typecheck. Emitir e cancelar uma nota piloto.
  7. Retirar `production-20260209/` só quando nenhuma pendência de produção depender dele.
- [x] **Step 3:** suíte `nfse-production` completa e typecheck. Registrar as falhas intermitentes conhecidas que aparecerem.
- [ ] **Step 4: roteiro manual do Pedro** (Claude não emite):
  1. Reiniciar API e worker e fazer o teste de conexão da empresa piloto.
  2. Emitir a piloto (a série está no número 2; o 1 ficou pulado pela recusa E1235).
  3. Conferir:
     - no Portal Nacional, a nota e o XML com `versao="1.01"`;
     - o DANFSe e o QR Code;
     - se há `SCHEMA_WARNING` para a DPS.
  4. Cancelar e conferir no Portal.
- [x] **Step 5:** deixar no working tree, sem commit.

### Decisões de plano da E11 (para o Revisor)
- O leiaute é um dado do registro. O significado de cada versão fica só em `buildDps`/`buildCancellationRequest`. Não há interface por versão: são três diferenças pequenas, e o 1.01 sai em semanas.
- O snapshot não grava o leiaute. A DPS é montada e validada na assinatura com o registro vigente, que é o leiaute aceito pelo endpoint. Uma DPS já assinada e pendente na troca é coberta pelo passo 2 do procedimento.
- A fixture passa a usar o registro real de produção. Os testes de produção que já existem viram testes de regressão do 1.01.

**Riscos:** CNPJ alfanumérico não emite em produção até a troca (limitação do leiaute). A Release 4, em 24/12, pode mudar regras também no 1.01. As rejeições aparecem com a resposta crua da SEFIN.

### Task 50: Chave alfanumérica nos dois pacotes, limitação do CNPJ e ajustes da revisão da E11

> Acrescentada em 08/12/2026, depois da revisão da E11, que foi aprovada com 4 achados Menores. Sem commit.

**Files:** Modify `backend/src/fiscal/contracts/homologation-20261124/tiposSimples_v1.01.xsd`, `backend/src/fiscal/contracts/production-20260209/tiposSimples_v1.01.xsd`, `backend/src/fiscal/nfse-contract.ts` (comentário da linha 22), `docs/operations/nfse-producao.md` · Test `backend/tests/nfse-production.test.ts`

- [x] **Step 1: testes que falham.** Ficam dentro de `describe('leiaute por ambiente (D16)')`. Importar `ACCESS_KEY_PATTERN` de `nfse-contract.js` e `enableHomologation` das fixtures.
```ts
const KEY = '[0-9]{8}(1[0-9]{14}|2[0-9A-Z]{14})[0-9]{17}[0-9A-Z]{10}';
const ALNUM_CNPJ = '12ABC34501DE35';
const alnumKey = `${CITY}22${ALNUM_CNPJ}${'0'.repeat(17)}00001BZXU5`;
it('os dois pacotes usam a mesma regra de chave nos 4 tipos', () => {
  const pattern = (dir: string, type: string) => new RegExp(`<xs:simpleType name="${type}">[\\s\\S]*?<xs:pattern value="([^"]+)"`)
    .exec(readFileSync(new URL(`../src/fiscal/contracts/${dir}/tiposSimples_v1.01.xsd`, import.meta.url), 'utf8'))?.[1];
  for (const dir of ['homologation-20261124', 'production-20260209'])
    expect({ chave: pattern(dir, 'TSChaveNFSe'), nfse: pattern(dir, 'TSIdNFSe'), pedido: pattern(dir, 'TSIdPedRegEvt'), evento: pattern(dir, 'TSIdEvento') }, dir)
      .toEqual({ chave: KEY, nfse: `NFS${KEY}`, pedido: `PRE${KEY}[0-9]{6}`, evento: `EVT${KEY}[0-9]{9}` });
  expect(ACCESS_KEY_PATTERN.test(alnumKey)).toBe(true);
});
it('homologação: chave com CNPJ e cauda alfanuméricos passa no cancelamento, na substituta e na NFS-e', async () => {
  const { key, cert } = testCredential();
  const signed = signEvent(buildCancellationRequest({ accessKey: alnumKey, authorTaxId: ALNUM_CNPJ, reasonCode: '1', reasonText: 'Erro de digitação no valor', environment: 'HOMOLOGATION', at: new Date('2026-12-08T12:00:00Z') }), key, cert, 'RSA_SHA256');
  expect(await validateEventXml(signed, 'pedRegEvento', 'HOMOLOGATION')).toEqual({ valid: true, errors: [] });
  const { snapshot, group } = await fullMeEpp();
  const substitute = buildDps({ ...snapshot, environment: 'HOMOLOGATION', substitution: { documentId: randomUUID(), accessKey: alnumKey, reasonCode: '01', reasonText: null } }, group, '1', snapshot.generatedAt).xml;
  expect(await validateFiscalXml(substitute, 'DPS', 'HOMOLOGATION')).toEqual({ valid: true, errors: [] });
  enableHomologation();
  const world = await createWorld(db);
  const { document } = await emitAndAuthorize(fiscalServices(db, world, sefinStub([])), world, (await createConfirmedSale(db, world)).id);
  const tail = `${document.accessKey.slice(0, 40)}00001BZXU5`;
  expect(await validateFiscalXml(document.officialXml.replaceAll(document.accessKey, tail), 'NFSe', 'HOMOLOGATION')).toEqual({ valid: true, errors: [] });
});
it('produção: tomador com CNPJ alfanumérico barra a prévia com XML_SCHEMA e não reserva número (D16 item 4)', async () => {
  enableProduction();
  const world = await createWorld(db, 'PRODUCTION');
  const services = fiscalServices(db, world);
  const numeric = await services.previews.create(world.company, world.owner, (await createConfirmedSale(db, world)).id, randomUUID(), {});
  expect(numeric.issues.map(i => i.code)).not.toContain('XML_SCHEMA'); // controle
  await db.update(s.customers).set({ kind: 'PJ', taxId: ALNUM_CNPJ }).where(eq(s.customers.id, world.customer.id));
  const sale = await createConfirmedSale(db, world);
  const preview = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
  expect(preview.issues.map(i => i.code)).toContain('XML_SCHEMA');
  await expect(services.issuance.emit(world.company, world.owner, sale.id, preview.id, randomUUID())).rejects.toBeInstanceOf(UnprocessableEntityException);
  expect(await db.select().from(s.nfseDps).where(eq(s.nfseDps.companyId, world.company))).toEqual([]);
  const [series] = await db.select().from(s.nfseSeries).where(eq(s.nfseSeries.id, world.series.id));
  expect(series.nextNumber).toBe(1n);
});
```
  Os nomes de helpers e colunas são indicativos: ajuste aos que existem sem enfraquecer a prova. Se o check de `customers` recusar CNPJ alfanumérico, ajuste o teste só por esse motivo e registre o ajuste.
- [x] **Step 2:** rodar `nfse-production`. Esperado: FAIL nos dois primeiros testes (posição do TSChaveNFSe nos dois pacotes e TSIdNFSe da homologação). O terceiro descreve o comportamento atual e deve passar; o controle numérico faz o papel de mutação.
- [x] **Step 3: corrigir os pacotes.**
  - **TSChaveNFSe, nos dois pacotes:** padrão `[0-9]{8}(1[0-9]{14}|2[0-9A-Z]{14})[0-9]{17}[0-9A-Z]{10}`, com o comentário `<!-- GestaoNF 08/12/2026: chave como a SEFIN gera: inscrição (posições 10-23) e código final (41-50) podem ter letras; mesma regra de ACCESS_KEY_PATTERN. -->`. Na homologação, esse comentário substitui o de 07/12. Na produção, troca só o texto e a data continua a mesma, para a contagem do teste do pacote seguir em 5.
  - **TSIdNFSe, só na homologação:** `NFS[0-9]{8}(1[0-9]{14}|2[0-9A-Z]{14})[0-9]{17}[0-9A-Z]{10}`, com `<!-- GestaoNF 08/12/2026: Id da NFS-e = "NFS" + chave alfanumérica da SEFIN. -->`.
  - Conferir que TSIdPedRegEvt e TSIdEvento dos dois pacotes já seguem `PRE${KEY}[0-9]{6}` e `EVT${KEY}[0-9]{9}`. Se algum divergir, alinhar com comentário datado.
- [x] **Step 4:** comentário em `nfse-contract.ts:22`: `/** Todos os XSD da pasta do pacote, lidos uma vez por pasta. O pacote oficial é copiado com correções locais comentadas ("GestaoNF <data>"); os nomes não são fixados aqui. */`
- [x] **Step 5:** suíte e typecheck. Esperado: PASS.
- [x] **Step 6: mutações.** Uma de cada vez, confirmar a falha e restaurar:
  - (a) TSChaveNFSe da homologação de volta a `[0-9]{6}([0-9A-Z]{14})[0-9]{20}[0-9A-Z]{10}`: falham os dois primeiros testes.
  - (b) TSIdNFSe da homologação de volta ao original: falham o primeiro teste e a validação da NFS-e.
  - (c) Alterar só o TSChaveNFSe da produção: falha o primeiro teste.
- [x] **Step 7:** no `docs/operations/nfse-producao.md`, seção "Troca do leiaute de produção":
  - Depois do passo 5, acrescentar:
    > 5a. Logo depois do reinício, repetir a consulta de pendências do passo 2. DPS ou evento assinado em 1.01 entre a consulta e o reinício vai para o endpoint 1.02. O esperado é a recusa E1235: DPS REJECTED e número pulado (D14), sem efeito fiscal; o evento recusado pode ser pedido de novo. Registrar os IDs e conferir o desfecho de cada um.
  - No passo 3, acrescentar: "Conferir no pacote novo os 4 tipos de chave (TSChaveNFSe, TSIdNFSe, TSIdPedRegEvt, TSIdEvento) com a regra da D16. O teste 'os dois pacotes usam a mesma regra de chave' só olha os pacotes listados nele: incluir a pasta nova."
- [x] **Step 8:** deixar no working tree, sem commit.

**Decisão de plano (para o Revisor):** a regra da chave fica em dois lugares: `ACCESS_KEY_PATTERN` no código e os 4 tipos nos XSD. O primeiro teste amarra os dois. Os XSD não são gerados a partir do código, porque seria complexidade sem ganho num pacote que é substituído na troca.
