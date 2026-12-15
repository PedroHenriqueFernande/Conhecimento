# GestãoNF - Alíquota efetiva do Simples - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que a ME/EPP emita NFS-e com a Alíquota do Simples Nacional guardada no cadastro da empresa, corrigir a validação do percentual e o contrato do XML, e remover de vez PIS, COFINS, CSLL e IR do GestãoNF.

**Architecture:** A regra do percentual (faixa, normalização, formatação e precedência) fica num único arquivo, `backend/src/fiscal/simples-regime.ts`, usado pelo cadastro da empresa, pela prévia, pelo contrato, pela prontidão e pelo Nero. A prévia resolve o percentual (input da API, depois nota original, depois cadastro) e o congela num campo novo do snapshot, que entra no hash. A migration 0074 é única: acrescenta a coluna da empresa, limpa o jsonb das vendas e remove as 4 colunas das revisões.

**Tech Stack:** NestJS + Fastify, Drizzle ORM 0.45.3 / drizzle-kit 0.31.11 (Postgres), Zod 4.6.5, Vitest 5, React + Vite + TanStack Query.

**Spec aprovada:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Alíquota efetiva do Simples - Spec.md` (aprovada pelo Pedro em 08/12/2026).

---

## Regras do projeto para este Plan

- **Não commitar.** Nenhum passo faz `git add`/`git commit`. Tudo fica no working tree. Nunca usar `git stash`, `git restore` ou `git reset`.
- **Working tree atual:** a Spec Configurações já está commitada (2d34534, com a 0073). O único arquivo modificado sem commit é `frontend/src/features/companies/CompanyPage.tsx` (linha 233: o campo "E-mail contabilidade" ficou sem hint). **Preserve essa mudança**; as linhas citadas abaixo são as do working tree atual.
- **Testes do backend:** sempre da raiz `C:/Users/pedro/Documents/GitHub/GestaoNF` (no Git Bash, `/c/Users/pedro/Documents/GitHub/GestaoNF`), com `npm test -w @gestaonf/api -- <arquivo> [-t "<nome>"]`. Cada arquivo de teste cria o próprio banco isolado no Postgres do `.env`; outra sessão pode estar usando o mesmo servidor, então não derrube bancos alheios.
- **Typecheck:** `npm run typecheck -w @gestaonf/api`, `npm run typecheck -w @gestaonf/database`, `npm run typecheck -w @gestaonf/web`.
- **Convenção de testes (definida aqui, com base nas entregas recentes já commitadas, como `company-settings.test.ts`, `company-settings-migration.test.ts` e `company-accounting-email.test.ts`):**
  - testes fiscais de prévia, emissão, contrato e prontidão: **permanentes** em `backend/tests/nfse-production.test.ts` (exceção D9 da Spec de Produção), com helpers em `backend/tests/nfse-fixtures.ts`;
  - demais testes: **permanentes**, num arquivo por assunto em `backend/tests/`: `company-simples-total-tax.test.ts` (regra e cadastro), `fiscal-tax-rates.test.ts` (Controle de tributação) e `simples-total-tax-migration.test.ts` (migration, no padrão `<assunto>-migration.test.ts`, que para o banco antes da 0074 com `env.migrate(N)` e aplica a 0074 com `env.migrate(1)`);
  - Nero: `backend/tests/nero-company-fiscal.test.ts` (já existente).
- **Banco de dev:** **não aplicar a 0074 no banco de dev** sem pedido do Pedro. Não rodar `npm run dev` no backend (o `predev` roda `db:migrate`). Os testes usam bancos isolados e podem rodar.
- **Textos sem travessão** (nem o longo nem o curto, U+2014 e U+2013), em código, testes, ajuda e mensagens. O teste `backend/tests/nero-no-dash.test.ts` cobre `backend/src/assistant` e `backend/src/whatsapp`.
- **Lacuna de planejamento:** se algo do Plan não fechar com o código (por exemplo, a DPS da ME/EPP reprovar no XSD), pare e reporte como achado de Planejamento, com a evidência, em vez de contornar.

## Mapa de arquivos

| Arquivo | Responsabilidade nesta entrega |
|---|---|
| `backend/src/fiscal/simples-regime.ts` | Fonte única da regra do percentual: constante, mensagem M3, schema, normalização, formatação e precedência (D15, D16) |
| `backend/src/companies/companies.schemas.ts` | Campo `simplesTotalTaxPercent` no cadastro |
| `backend/src/fiscal/nfse.schemas.ts` | Input da prévia usa o schema único (corrige o "0") |
| `backend/src/fiscal/nfse.types.ts` | `NfseSnapshot.simplesTotalTaxPercent` |
| `backend/src/fiscal/nfse-preview.service.ts` | Resolve e congela o percentual; M4; `FEDERAL_TAX_UNSUPPORTED` só com INSS |
| `backend/src/fiscal/nfse-contract.ts` | `totTrib` com regime explícito, fallback D17 e erro M8 |
| `backend/src/fiscal/nfse-pdf.ts` | PDF da prévia lê o valor resolvido |
| `backend/src/fiscal/nfse-readiness.service.ts` | Item `TOTAL_TAX` (M5, M6) |
| `backend/src/fiscal/nfse-document-actions.service.ts` | Desistir da substituição compara os grupos sem a chave técnica (Spec D30) |
| `backend/src/fiscal/fiscal.schemas.ts`, `fiscal.service.ts` | Controle de tributação sem PIS, COFINS, CSLL e IR |
| `backend/database/src/schema.ts` + `backend/database/drizzle/0074_simples_total_tax.sql` (+ meta) | Coluna e CHECK da empresa; remoção das 4 colunas; CHECK do INSS; tipo do `taxSnapshot`; limpeza do jsonb |
| `backend/src/assistant/tools/company-tools.ts`, `fiscal-tools.ts`, `prompt.ts` | Nero: `aliquotaSimples`, revisões sem os 4 campos, nova versão |
| `backend/src/support/help/*.md`, `docs/architecture/nfse-series-tax-control.md` | Ajuda e documentação |
| `frontend/src/api/client.ts`, `features/companies/CompanyPage.tsx`, `features/fiscal/FiscalPage.tsx` | Tipos, campo novo, tela de tributação |

## Etapas para Implementador + Revisor

| Etapa | Tasks | Revisão foca em |
|---|---|---|
| 1. Regra e remoção de PIS/COFINS/CSLL/IR | 1, 2, 3 | fonte única, migration destrutiva, compatibilidade, testes de migration |
| 2. Cadastro, prévia, contrato e prontidão | 4, 5, 6, 7, 7A | precedência D16, hash, fallback D17, contrato, mensagens exatas, desistência de substituição após a limpeza (D30) |
| 3. Nero, ajuda e documentação | 8, 9 | saída das ferramentas, versão do prompt, textos sem travessão |
| 4. Frontend | 10, 11, 12 | tipos, acessibilidade do campo, preservação do valor, roteiro T8 |
| 5. Verificação final e go-live | 13, 14 | suíte completa, typecheck, `db:check`; ensaio pendente do Pedro |

---

## Etapa 1: Regra e remoção de PIS, COFINS, CSLL e IR

### Task 1: Regra única do percentual em `simples-regime.ts`

**Files:**
- Modify: `backend/src/fiscal/simples-regime.ts` (arquivo inteiro tem 10 linhas; acrescentar ao final)
- Create: `backend/tests/company-simples-total-tax.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

Criar `backend/tests/company-simples-total-tax.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  SIMPLES_TOTAL_TAX_MAX, SIMPLES_TOTAL_TAX_MESSAGE, formatSimplesTotalTax, normalizeSimplesTotalTax,
  resolveSimplesTotalTax, simplesTotalTaxPercentSchema,
} from '../src/fiscal/simples-regime.js';

describe('simplesTotalTaxPercentSchema (Spec Alíquota D15, critério 3)', () => {
  it('a faixa vai até 33', () => {
    expect(SIMPLES_TOTAL_TAX_MAX).toBe(33);
  });
  it('aceita vírgula, ponto e número e normaliza para duas casas', () => {
    const cases: Array<[string | number, string]> = [['6', '6.00'], ['6,5', '6.50'], ['33', '33.00'], ['6.05', '6.05'], [' 12,3 ', '12.30'], [6.5, '6.50'], ['0,01', '0.01'], ['06', '6.00']];
    for (const [raw, expected] of cases) expect(simplesTotalTaxPercentSchema.parse(raw)).toBe(expected);
  });
  it('recusa zero, acima de 33, mais de duas casas e texto, sempre com a M3', () => {
    for (const raw of ['0', '0,00', '33,01', 'abc', '', '-1', '6,555', '100', true]) {
      const result = simplesTotalTaxPercentSchema.safeParse(raw);
      expect(result.success, String(raw)).toBe(false);
      expect(result.error?.issues[0].message).toBe(SIMPLES_TOTAL_TAX_MESSAGE);
    }
    expect(SIMPLES_TOTAL_TAX_MESSAGE).toBe('Informe a alíquota do Simples Nacional com até duas casas decimais, maior que zero e até 33,00%.');
  });
});

describe('normalização, formatação e precedência (D15, D16)', () => {
  it('normalizeSimplesTotalTax devolve null para ausente ou inválido', () => {
    expect(normalizeSimplesTotalTax(undefined)).toBeNull();
    expect(normalizeSimplesTotalTax(null)).toBeNull();
    expect(normalizeSimplesTotalTax('0')).toBeNull();
    expect(normalizeSimplesTotalTax('4.5')).toBe('4.50');
  });
  it('formatSimplesTotalTax usa vírgula e %', () => {
    expect(formatSimplesTotalTax('6.00')).toBe('6,00%');
    expect(formatSimplesTotalTax('12.5')).toBe('12,50%');
  });
  it('resolveSimplesTotalTax: primeiro candidato válido, só para ME/EPP', () => {
    expect(resolveSimplesTotalTax('3', ['7,5', '5.00', '6.00'])).toBe('7.50');
    expect(resolveSimplesTotalTax('3', [undefined, '5.00', '6.00'])).toBe('5.00');
    expect(resolveSimplesTotalTax('3', [undefined, null, '0', '6.00'])).toBe('6.00');
    expect(resolveSimplesTotalTax('3', [undefined, null])).toBeNull();
    for (const option of ['1', '2', '4', null]) expect(resolveSimplesTotalTax(option, ['6.00'])).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/company-simples-total-tax.test.ts`
Expected: FAIL (exports inexistentes em `simples-regime.js`).

- [ ] **Step 3: Implementar**

Em `backend/src/fiscal/simples-regime.ts`, acrescentar no topo `import { z } from 'zod';` e, ao final do arquivo:

```ts
/**
 * Alíquota do Simples Nacional (tributos aproximados, Lei 12.741/2012), só da ME/EPP (Spec Alíquota D1, D15).
 * Fonte única: cadastro da empresa, input da prévia, contrato, prontidão e Nero usam estas funções.
 * O CHECK companies_simples_total_tax_chk (backend/database/src/schema.ts) repete o limite 33.
 */
export const SIMPLES_TOTAL_TAX_MAX = 33;
export const SIMPLES_TOTAL_TAX_MESSAGE = 'Informe a alíquota do Simples Nacional com até duas casas decimais, maior que zero e até 33,00%.';
const SIMPLES_TOTAL_TAX_PATTERN = /^\d{1,2}(?:\.\d{1,2})?$/;

/** Aceita vírgula ou ponto (texto ou número) e devolve "N.NN". */
export const simplesTotalTaxPercentSchema = z.union([z.string(), z.number()], { error: SIMPLES_TOTAL_TAX_MESSAGE })
  .transform((value) => String(value).trim().replace(',', '.'))
  .refine((value) => SIMPLES_TOTAL_TAX_PATTERN.test(value) && Number(value) > 0 && Number(value) <= SIMPLES_TOTAL_TAX_MAX, SIMPLES_TOTAL_TAX_MESSAGE)
  .transform((value) => {
    const [integer, decimals = ''] = value.split('.');
    return `${Number(integer)}.${decimals.padEnd(2, '0')}`;
  });

/** Valor válido normalizado, ou null (ausente, zero, fora da faixa ou texto). */
export function normalizeSimplesTotalTax(value: unknown): string | null {
  const parsed = simplesTotalTaxPercentSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** "6.00" vira "6,00%" (textos da prontidão e do Nero). */
export function formatSimplesTotalTax(value: string): string {
  const [integer, decimals = ''] = value.split('.');
  return `${integer},${decimals.padEnd(2, '0')}%`;
}

/**
 * D16: o primeiro candidato válido, na ordem recebida (input da API, nota substituída, cadastro).
 * Só a ME/EPP (opção 3) informa pTotTribSN; nos demais regimes o resultado é null.
 */
export function resolveSimplesTotalTax(simplesNationalOption: string | null | undefined, candidates: unknown[]): string | null {
  if (simplesNationalOption !== '3') return null;
  for (const candidate of candidates) {
    const value = normalizeSimplesTotalTax(candidate);
    if (value) return value;
  }
  return null;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/company-simples-total-tax.test.ts`
Expected: PASS (6 testes).

- [ ] **Step 5: Não commitar.**

### Task 2: Controle de tributação sem PIS, COFINS, CSLL e IR (código)

Antes do banco (Task 3), o código deixa de ler e gravar os 4 campos. O typecheck só volta a ficar verde no fim da Task 3, quando o tipo do banco muda; os testes desta task não dependem disso (usam SQL explícito no jsonb).

**Files:**
- Modify: `backend/src/fiscal/fiscal.schemas.ts:7-16` (`taxFields`)
- Modify: `backend/src/fiscal/fiscal.service.ts:19-26` (`rateValues`) e `:289-294` (snapshot em `resolveTax`)
- Modify: `backend/src/fiscal/nfse-preview.service.ts:95` (`FEDERAL_TAX_UNSUPPORTED`)
- Modify: `backend/src/assistant/tools/fiscal-tools.ts:67-68` (`revisionView`)
- Modify: `backend/tests/nero-company-fiscal.test.ts:82` e `:211`
- Create: `backend/tests/fiscal-tax-rates.test.ts`
- Modify: `backend/tests/nfse-production.test.ts` (novo `describe` ao final)

- [ ] **Step 1: Testes que falham, Controle de tributação (T6)**

Criar `backend/tests/fiscal-tax-rates.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DatabaseService } from '../src/database/database.module.js';
import { addTaxRevisionSchema, createTaxProfileSchema } from '../src/fiscal/fiscal.schemas.js';
import { FiscalService } from '../src/fiscal/fiscal.service.js';
import { COMPETENCE, createIsolatedDatabase, createWorld, type World } from './nfse-fixtures.js';

const REMOVED = ['pisRatePercent', 'cofinsRatePercent', 'csllRatePercent', 'irRatePercent'] as const;
const revision = { effectiveFrom: '2026-01-01', issRatePercent: '2.0000', inssRatePercent: null, issWithholdingSuggestion: null, notes: null };
const profile = { name: 'Regra da empresa', scope: 'COMPANY', serviceId: null, municipalityIbgeCode: null, isDefault: true, revision };

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let world: World;
beforeAll(async () => { env = await createIsolatedDatabase('fiscal_tax_rates'); world = await createWorld(env.db); });
afterAll(async () => { await env?.drop(); });

describe('Controle de tributação: schemas (Spec Alíquota D10, D19, RN11)', () => {
  it('aceitam ISS, INSS, retenção do ISS e observações', () => {
    expect(createTaxProfileSchema.safeParse(profile).success).toBe(true);
    expect(addTaxRevisionSchema.safeParse({ ...revision, expectedVersion: 1 }).success).toBe(true);
  });
  it('recusam cada campo removido', () => {
    for (const key of REMOVED) {
      expect(createTaxProfileSchema.safeParse({ ...profile, revision: { ...revision, [key]: '0.6500' } }).success, key).toBe(false);
      expect(addTaxRevisionSchema.safeParse({ ...revision, expectedVersion: 1, [key]: null }).success, key).toBe(false);
    }
  });
  it('exigem ao menos ISS, INSS ou retenção', () => {
    const empty = { ...revision, issRatePercent: null, expectedVersion: 1 };
    expect(addTaxRevisionSchema.safeParse({ ...empty, notes: 'só observação' }).success).toBe(false);
    expect(addTaxRevisionSchema.safeParse({ ...empty, inssRatePercent: '11.0000' }).success).toBe(true);
    expect(addTaxRevisionSchema.safeParse({ ...empty, issWithholdingSuggestion: false }).success).toBe(true);
  });
});

describe('Controle de tributação: snapshot da venda (D20)', () => {
  it('resolveTax grava só profileId, profileName, effectiveFrom, ISS, INSS e retenção', async () => {
    const fiscal = new FiscalService({ db: env.db } as unknown as DatabaseService);
    const created = await fiscal.createTaxProfile(world.company, world.owner, createTaxProfileSchema.parse(profile));
    const resolved = await fiscal.resolveTax(world.company, world.service.id, COMPETENCE, null);
    expect(resolved?.snapshot).toEqual({ profileId: created.id, profileName: 'Regra da empresa', effectiveFrom: '2026-01-01',
      issRatePercent: '2.0000', inssRatePercent: null, issWithholdingSuggestion: null });
  });
});
```

- [ ] **Step 2: Testes que falham, emissão (T4)**

Ao final de `backend/tests/nfse-production.test.ts`:

```ts
describe('tributos federais na prévia (Spec Alíquota D18, T4)', () => {
  // SQL explícito: o tipo do snapshot muda na Task 3 e o caso do PIS simula dado antigo.
  const setItemsTax = (saleId: string, tax: Record<string, unknown>) =>
    db.execute(sql`UPDATE sale_items SET tax_snapshot = ${JSON.stringify(tax)}::jsonb WHERE sale_id = ${saleId}`);
  const base = { profileName: 'Regra', effectiveFrom: '2026-01-01', issRatePercent: null, inssRatePercent: null, issWithholdingSuggestion: null };

  it('INSS maior que zero barra com a mensagem atual', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    await setItemsTax(sale.id, { ...base, inssRatePercent: '11.0000' });
    const preview = await fiscalServices(db, world).previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    expect(preview.issues).toContainEqual(expect.objectContaining({ code: 'FEDERAL_TAX_UNSUPPORTED',
      message: 'Confira a regra de Consultoria: os tributos federais destacados precisam de um cenário específico.', target: 'service' }));
    expect(preview.canEmit).toBe(false);
  });

  it('PIS antigo no snapshot não barra mais', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    await setItemsTax(sale.id, { ...base, pisRatePercent: '0.6500', cofinsRatePercent: '3.0000', csllRatePercent: '1.0000', irRatePercent: '1.5000' });
    const preview = await fiscalServices(db, world).previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    expect(preview.issues.map(i => i.code)).not.toContain('FEDERAL_TAX_UNSUPPORTED');
  });
});
```

- [ ] **Step 3: Ajustar o teste do Nero (T7, parte da tributação)**

Em `backend/tests/nero-company-fiscal.test.ts`:
- linha 82: trocar `pisRatePercent: '0.6500'` por `issRatePercent: '1.0000'` (a regra inativa só precisa de uma revisão com alguma sugestão);
- linha 211: trocar `vigente: { vigenteDesde: '01/07/2026', iss: '3,5%', pis: 'não informado', retencaoIssSugerida: 'Sim' },` por `vigente: { vigenteDesde: '01/07/2026', iss: '3,5%', inss: 'não informado', retencaoIssSugerida: 'Sim' },`;
- logo depois do `expect(rules.find((rule) => rule.nome === 'ISS consultoria')).toMatchObject({...});` (linhas 209-213), acrescentar:

```ts
    expect(Object.keys(rules.find((rule) => rule.nome === 'ISS consultoria')?.vigente as object))
      .toEqual(['vigenteDesde', 'iss', 'inss', 'retencaoIssSugerida', 'observacoes']);
```

- [ ] **Step 4: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/fiscal-tax-rates.test.ts tests/nero-company-fiscal.test.ts && npm test -w @gestaonf/api -- tests/nfse-production.test.ts -t "tributos federais"`
Expected: FAIL em "recusam cada campo removido", "snapshot da venda", "PIS antigo no snapshot não barra mais" e na ordem das chaves de `consultar_tributacao`.

- [ ] **Step 5: Implementar**

`backend/src/fiscal/fiscal.schemas.ts`, substituir as linhas 7-16 por:

```ts
// PIS, COFINS, CSLL e IR não existem no GestãoNF (Spec Alíquota D10): no Simples vão no DAS e não vão na nota.
const taxFields = {
  issRatePercent: rate(5),
  inssRatePercent: rate(100),
  issWithholdingSuggestion: z.boolean().nullable(),
  notes: z.string().trim().max(2000).nullable(),
};
```

`backend/src/fiscal/fiscal.service.ts`, substituir `rateValues` (linhas 19-26) por:

```ts
function rateValues(input: Pick<AddTaxRevisionInput, 'issRatePercent' | 'inssRatePercent' | 'issWithholdingSuggestion' | 'notes'>) {
  return {
    issRatePercent: input.issRatePercent, inssRatePercent: input.inssRatePercent,
    issWithholdingSuggestion: input.issWithholdingSuggestion, notes: input.notes,
  };
}
```

e, em `resolveTax`, substituir o `return` (linhas 289-294) por:

```ts
    return { revisionId: revision.id, snapshot: { profileId: match.profile.id, profileName: match.profile.name,
      effectiveFrom: revision.effectiveFrom, issRatePercent: revision.issRatePercent,
      inssRatePercent: revision.inssRatePercent, issWithholdingSuggestion: revision.issWithholdingSuggestion } };
```

`backend/src/fiscal/nfse-preview.service.ts`, substituir a linha 95 por:

```ts
      // D18: só o INSS barra (retenção de 11% ainda sem fluxo). PIS, COFINS, CSLL e IR não existem mais.
      if (Number(tax?.inssRatePercent ?? 0) > 0) add('FEDERAL_TAX_UNSUPPORTED', `Confira a regra de ${item.serviceNameSnapshot}: os tributos federais destacados precisam de um cenário específico.`, item.serviceId, 'service');
```

`backend/src/assistant/tools/fiscal-tools.ts`, substituir as linhas 67-68 por:

```ts
    vigenteDesde: brDate(row.effectiveFrom), iss: percent(row.issRatePercent), inss: percent(row.inssRatePercent),
```

- [ ] **Step 6: Rodar e ver passar**

Run: o mesmo comando do Step 4.
Expected: PASS.

- [ ] **Step 7: Não commitar.**

### Task 3: Banco e migration 0074

**Files:**
- Modify: `backend/database/src/schema.ts` (companies: linhas 285 e 309; `saleItems.taxSnapshot`: linha 725; `nfseTaxProfileRevisions`: linhas 833-836 e 849)
- Create (gerado): `backend/database/drizzle/0074_simples_total_tax.sql`, `backend/database/drizzle/meta/0074_snapshot.json`; Modify (gerado): `backend/database/drizzle/meta/_journal.json`
- Create: `backend/tests/simples-total-tax-migration.test.ts`
- Modify: `backend/tests/nfse-production.test.ts:831-853` (teste da 0069) e novo `describe` da limpeza do jsonb
- Modify: `backend/tests/fiscal-tax-rates.test.ts` (asserção das leituras)

- [ ] **Step 1: Teste de migration que falha**

Criar `backend/tests/simples-total-tax-migration.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { violatedConstraint } from '../src/common/validate.js';
import { createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

// O journal começa em 0: antes da 0074 existem 74 migrações (0000 a 0073).
const migrationsBefore = 74;
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let seed: Awaited<ReturnType<typeof seedCompany>>;
let profileId: string;
let pisOnlyRevision: string;

beforeAll(async () => {
  env = await createTestDatabase('simples_tax_mig');
  await env.migrate(migrationsBefore);
  seed = await seedCompany(env.db, 'Empresa A');
  // SQL explícito: o schema.ts atual não tem mais as colunas de PIS, COFINS, CSLL e IR.
  [{ id: profileId }] = await env.db.execute<{ id: string }>(sql`INSERT INTO nfse_tax_profiles (company_id, name, scope, created_by_user_id)
    VALUES (${seed.companyId}, 'Regra antiga', 'COMPANY', ${seed.ownerId}) RETURNING id`);
  [{ id: pisOnlyRevision }] = await env.db.execute<{ id: string }>(sql`INSERT INTO nfse_tax_profile_revisions (company_id, profile_id, revision, effective_from, pis_rate_percent, created_by_user_id)
    VALUES (${seed.companyId}, ${profileId}, 1, '2025-01-01', 0.65, ${seed.ownerId}) RETURNING id`);
  await env.migrate(1);
});
afterAll(async () => { await env?.drop(); });

const failure = (query: Promise<unknown>) => query.then(() => null, (error: unknown) => violatedConstraint(error));

describe('migração 0074 (Spec Alíquota 8.1)', () => {
  it('remove as colunas de PIS, COFINS, CSLL e IR e mantém INSS', async () => {
    const columns = (await env.db.execute<{ column_name: string }>(sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'nfse_tax_profile_revisions'`)).map(c => c.column_name);
    for (const removed of ['pis_rate_percent', 'cofins_rate_percent', 'csll_rate_percent', 'ir_rate_percent']) expect(columns).not.toContain(removed);
    expect(columns).toEqual(expect.arrayContaining(['iss_rate_percent', 'inss_rate_percent', 'iss_withholding_suggestion']));
  });
  it('a revisão que só tinha PIS continua existindo, sem sugestão (D28)', async () => {
    const [row] = await env.db.execute<{ iss_rate_percent: string | null; inss_rate_percent: string | null }>(sql`SELECT iss_rate_percent, inss_rate_percent FROM nfse_tax_profile_revisions WHERE id = ${pisOnlyRevision}`);
    expect(row).toEqual({ iss_rate_percent: null, inss_rate_percent: null });
  });
  it('nfse_tax_revisions_inss_chk recusa INSS de 100,01 e aceita 100 (D27)', async () => {
    const insert = (revision: number, inss: string) => env.db.execute(sql`INSERT INTO nfse_tax_profile_revisions (company_id, profile_id, revision, effective_from, inss_rate_percent, created_by_user_id)
      VALUES (${seed.companyId}, ${profileId}, ${revision}, ${`2025-0${revision}-01`}, ${inss}::numeric, ${seed.ownerId})`);
    expect(await failure(insert(2, '100.01'))).toBe('nfse_tax_revisions_inss_chk');
    expect(await failure(insert(3, '100'))).toBeNull();
    const checks = (await env.db.execute<{ conname: string }>(sql`SELECT conname FROM pg_constraint WHERE conname LIKE 'nfse_tax_revisions_%_chk'`)).map(c => c.conname);
    expect(checks).not.toContain('nfse_tax_revisions_rates_chk');
  });
  it('companies.simples_total_tax_percent: numeric(4,2), nula, maior que 0 e até 33 (D3)', async () => {
    const set = (value: string | null) => env.db.execute(sql`UPDATE companies SET simples_total_tax_percent = ${value}::numeric WHERE id = ${seed.companyId}`);
    expect(await failure(set('0'))).toBe('companies_simples_total_tax_chk');
    expect(await failure(set('33.01'))).toBe('companies_simples_total_tax_chk');
    expect(await failure(set('33'))).toBeNull();
    expect(await failure(set(null))).toBeNull();
    const [column] = await env.db.execute<{ numeric_precision: number; numeric_scale: number; is_nullable: string }>(sql`SELECT numeric_precision, numeric_scale, is_nullable FROM information_schema.columns WHERE table_name = 'companies' AND column_name = 'simples_total_tax_percent'`);
    expect(column).toEqual({ numeric_precision: 4, numeric_scale: 2, is_nullable: 'YES' });
  });
});
```

- [ ] **Step 2: Teste da limpeza do jsonb que falha (D25, T4)**

Ao final de `backend/tests/nfse-production.test.ts`:

```ts
describe('migração 0074: limpeza do snapshot tributário (Spec Alíquota D25)', () => {
  it('chaves antigas partem a mesma regra em dois grupos; a limpeza junta de novo e preserva as demais chaves', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world, [{ serviceId: world.service.id, amount: '60.00' }, { serviceId: world.service.id, amount: '40.00' }]);
    const tax = { profileName: 'Regra', effectiveFrom: '2026-01-01', issRatePercent: '2.0000', inssRatePercent: null, issWithholdingSuggestion: false };
    await db.execute(sql`UPDATE sale_items SET tax_snapshot = ${JSON.stringify(tax)}::jsonb WHERE sale_id = ${sale.id}`);
    await db.execute(sql`UPDATE sale_items SET tax_snapshot = tax_snapshot || '{"pisRatePercent":"0.6500","cofinsRatePercent":null,"csllRatePercent":null,"irRatePercent":null}'::jsonb WHERE id = ${sale.items[0].id}`);
    const services = fiscalServices(db, world);
    expect((await services.previews.build(world.company, sale.id, {})).groups).toHaveLength(2);
    const file = new URL('../database/drizzle/0074_simples_total_tax.sql', import.meta.url);
    for (const statement of readFileSync(file, 'utf8').split('--> statement-breakpoint').filter(part => part.includes('UPDATE "sale_items"')))
      await db.execute(sql.raw(statement));
    const items = await db.select({ taxSnapshot: s.saleItems.taxSnapshot }).from(s.saleItems).where(eq(s.saleItems.saleId, sale.id));
    for (const item of items) expect(item.taxSnapshot).toEqual(tax);
    expect((await services.previews.build(world.company, sale.id, {})).groups).toHaveLength(1);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/simples-total-tax-migration.test.ts && npm test -w @gestaonf/api -- tests/nfse-production.test.ts -t "limpeza do snapshot"`
Expected: FAIL (a 0074 não existe: `migrate(1)` não aplica nada e o arquivo SQL não é encontrado).

- [ ] **Step 4: Alterar `schema.ts`**

Em `backend/database/src/schema.ts`:

1. `companies`, logo após `simplesIbsCbsRegime` (linha 285):

```ts
    // Alíquota do Simples Nacional (tributos aproximados, pTotTribSN), só usada pela ME/EPP (Spec Alíquota D1).
    simplesTotalTaxPercent: numeric('simples_total_tax_percent', { precision: 4, scale: 2 }),
```

2. `companies`, logo após `check('companies_simples_ibs_cbs_chk', ...)` (linha 309):

```ts
    // Limite = SIMPLES_TOTAL_TAX_MAX (backend/src/fiscal/simples-regime.ts); o SQL não importa o código.
    check('companies_simples_total_tax_chk', sql`${table.simplesTotalTaxPercent} IS NULL OR (${table.simplesTotalTaxPercent} > 0 AND ${table.simplesTotalTaxPercent} <= 33)`),
```

3. `saleItems.taxSnapshot` (linha 725), trocar o tipo por:

```ts
    taxSnapshot: jsonb('tax_snapshot').$type<{ profileId?: string; profileName: string; effectiveFrom: string; issRatePercent: string | null; inssRatePercent: string | null; issWithholdingSuggestion: boolean | null }>(),
```

4. `nfseTaxProfileRevisions`: apagar as linhas 833-836 (`pisRatePercent`, `cofinsRatePercent`, `csllRatePercent`, `irRatePercent`) e trocar o `check('nfse_tax_revisions_rates_chk', ...)` (linha 849) por:

```ts
  check('nfse_tax_revisions_inss_chk', sql`${t.inssRatePercent} IS NULL OR ${t.inssRatePercent} BETWEEN 0 AND 100`),
```

- [ ] **Step 5: Gerar a migration**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run db:generate -w @gestaonf/database -- --name simples_total_tax`
Expected: cria `backend/database/drizzle/0074_simples_total_tax.sql`, `meta/0074_snapshot.json` e uma entrada `idx: 74` em `meta/_journal.json`. O generate não conecta no banco. Se o drizzle-kit fizer pergunta interativa (renomear coluna ou constraint), responda que é criação/remoção, nunca rename; se não for possível responder, pare e reporte.

- [ ] **Step 6: Conferir e completar o SQL à mão**

Abrir `0074_simples_total_tax.sql` e garantir:
- `ALTER TABLE "nfse_tax_profile_revisions" DROP CONSTRAINT "nfse_tax_revisions_rates_chk"` vem **antes** dos `DROP COLUMN` (se não vier, mova a linha para cima);
- existem o `ADD COLUMN "simples_total_tax_percent" numeric(4, 2)`, o `ADD CONSTRAINT "companies_simples_total_tax_chk"`, o `ADD CONSTRAINT "nfse_tax_revisions_inss_chk"` e os 4 `DROP COLUMN`;
- nenhum outro objeto aparece. Diferença inesperada é lacuna: pare e reporte.

Acrescentar, imediatamente antes do `ADD CONSTRAINT "companies_simples_total_tax_chk"`, a linha de comentário:

```sql
-- Limite = SIMPLES_TOTAL_TAX_MAX (backend/src/fiscal/simples-regime.ts).
```

E acrescentar, logo depois da última instrução de `companies` (terminando com `--> statement-breakpoint`), o bloco:

```sql
-- Vendas: PIS, COFINS, CSLL e IR saem do snapshot tributário dos itens (Spec Alíquota D25).
-- Sem isso, itens antigos e novos da mesma regra formariam grupos (notas) diferentes.
UPDATE "sale_items"
  SET "tax_snapshot" = "tax_snapshot" - 'pisRatePercent' - 'cofinsRatePercent' - 'csllRatePercent' - 'irRatePercent'
  WHERE "tax_snapshot" IS NOT NULL
    AND ("tax_snapshot" - 'pisRatePercent' - 'cofinsRatePercent' - 'csllRatePercent' - 'irRatePercent') <> "tax_snapshot";--> statement-breakpoint
```

Conferir em `meta/_journal.json` que o `when` da entrada 74 é **maior** que `1796758676221` (o da 0073). O migrator do Drizzle só aplica migrations com `when` maior que o da última aplicada, e aplica todas as pendentes numa única transação (`node_modules/drizzle-orm/pg-core/dialect.js:60`), o que confirma a D26.

- [ ] **Step 7: Atualizar o teste da 0069**

Em `backend/tests/nfse-production.test.ts`, no `describe('migração 0069 (Spec §10)')`:
- linha 835: `await t.migrate(t.pending() - 6); // para na 0068 (pendentes: 0069 a 0074)`;
- logo após `ALTER TABLE companies ADD COLUMN accounting_email varchar(254)` (linha 838), acrescentar `await t.db.execute(sql\`ALTER TABLE companies ADD COLUMN simples_total_tax_percent numeric(4,2)\`);`;
- atualizar o comentário das linhas 836-837 para: `// createWorld usa o schema atual (colunas da 0072 e da 0074, permissão da 0072). Para semear no estado da 0068, cria as colunas e afrouxa o CHECK de permissões.` e `// As colunas saem antes de migrar e o CHECK é recriado pela 0072 com o nome original.`;
- logo após `ALTER TABLE companies DROP COLUMN accounting_email` (linha 844), acrescentar `await t.db.execute(sql\`ALTER TABLE companies DROP COLUMN simples_total_tax_percent\`);`.

- [ ] **Step 8: Asserção das leituras sem os 4 campos (8.4)**

Em `backend/tests/fiscal-tax-rates.test.ts`, no teste "resolveTax grava só...", logo após o `createTaxProfile`, acrescentar:

```ts
    for (const key of REMOVED) expect(created.revisions[0], key).not.toHaveProperty(key);
```

- [ ] **Step 9: Rodar e ver passar**

Run:
```bash
cd /c/Users/pedro/Documents/GitHub/GestaoNF
npm run typecheck -w @gestaonf/database && npm run typecheck -w @gestaonf/api
npm test -w @gestaonf/api -- tests/simples-total-tax-migration.test.ts tests/fiscal-tax-rates.test.ts tests/company-settings-migration.test.ts
npm test -w @gestaonf/api -- tests/nfse-production.test.ts -t "migração|limpeza do snapshot|tributos federais"
npm run db:check -w @gestaonf/database
```
Expected: typecheck sem erros; testes PASS; `db:check` sem conflito. Se o typecheck acusar outro consumidor dos 4 campos além dos já tratados, é lacuna: reporte (a Spec 8.4 lista os consumidores conhecidos).

- [ ] **Step 10: Não commitar. Não aplicar a 0074 no banco de dev.**

---

## Etapa 2: Cadastro, prévia, contrato e prontidão

### Task 4: Schemas da empresa e da prévia (T1, T2)

**Files:**
- Modify: `backend/src/companies/companies.schemas.ts:31` (depois de `simplesIbsCbsRegime`)
- Modify: `backend/src/fiscal/nfse.schemas.ts:8`
- Modify: `backend/tests/company-simples-total-tax.test.ts`

- [ ] **Step 1: Testes que falham**

Em `backend/tests/company-simples-total-tax.test.ts`, trocar o bloco de imports do topo por:

```ts
import { ForbiddenException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { violatedConstraint } from '../src/common/validate.js';
import { CompaniesService } from '../src/companies/companies.service.js';
import { createCompanySchema, updateCompanySchema } from '../src/companies/companies.schemas.js';
import type { DatabaseService } from '../src/database/database.module.js';
import { nfsePreviewSchema } from '../src/fiscal/nfse.schemas.js';
import {
  SIMPLES_TOTAL_TAX_MAX, SIMPLES_TOTAL_TAX_MESSAGE, formatSimplesTotalTax, normalizeSimplesTotalTax,
  resolveSimplesTotalTax, simplesTotalTaxPercentSchema,
} from '../src/fiscal/simples-regime.js';
import { seedMember } from './helpers/crm-test-env.js';
import { createIsolatedDatabase, createWorld, type World } from './nfse-fixtures.js';
```

e acrescentar ao final do arquivo:

```ts
describe('cadastro da empresa (Spec Alíquota T2)', () => {
  let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
  let world: World;
  let service: CompaniesService;
  beforeAll(async () => {
    env = await createIsolatedDatabase('company_simples_tax');
    world = await createWorld(env.db);
    service = new CompaniesService({ db: env.db } as unknown as DatabaseService, undefined as never);
  });
  afterAll(async () => { await env?.drop(); });
  const save = (input: unknown) => service.update(world.company, world.owner, updateCompanySchema.parse(input));
  const current = async () => (await service.get(world.company, world.owner)).simplesTotalTaxPercent;

  it('grava com vírgula, devolve normalizado, preserva quando ausente e limpa com null', async () => {
    await save({ simplesNationalOption: '3', simplesTotalTaxPercent: '6,5' });
    expect(await current()).toBe('6.50');
    await save({ phone: '(21) 99999-0000' });
    expect(await current()).toBe('6.50');
    await save({ simplesTotalTaxPercent: null });
    expect(await current()).toBeNull();
  });
  it('mantém o valor ao trocar de regime (D8, RN8)', async () => {
    await save({ simplesNationalOption: '3', simplesTotalTaxPercent: '6' });
    await save({ simplesNationalOption: '2' });
    expect(await current()).toBe('6.00');
    await save({ simplesNationalOption: '3' });
    expect(await current()).toBe('6.00');
  });
  it('recusa fora da faixa com a M3 no campo, no cadastro e na criação', () => {
    for (const schema of [updateCompanySchema, createCompanySchema]) {
      const result = schema.safeParse({ tradeName: 'X', simplesTotalTaxPercent: '0' });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]).toMatchObject({ path: ['simplesTotalTaxPercent'], message: SIMPLES_TOTAL_TAX_MESSAGE });
    }
  });
  it('exige company.edit (D6)', async () => {
    await save({ simplesTotalTaxPercent: '6.00' });
    const member = await seedMember(env.db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['company.access']);
    await expect(env.db.transaction((tx) => service.updateInTx(tx, world.company, member, { simplesTotalTaxPercent: '7.00' }, 'tool:teste'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(await current()).toBe('6.00');
  });
  it('o banco recusa 0 e 33,01 mesmo sem passar pela API (CHECK)', async () => {
    for (const value of ['0', '33.01']) {
      const error = await env.db.execute(sql`UPDATE companies SET simples_total_tax_percent = ${value}::numeric WHERE id = ${world.company}`).then(() => null, (e: unknown) => e);
      expect(violatedConstraint(error)).toBe('companies_simples_total_tax_chk');
    }
  });
});

describe('input da prévia e documentação das rotas (D3, D11)', () => {
  it('nfsePreviewSchema usa a mesma regra e corrige o "0"', () => {
    expect(nfsePreviewSchema.safeParse({ simplesTotalTaxPercent: '0' }).success).toBe(false);
    expect(nfsePreviewSchema.safeParse({ simplesTotalTaxPercent: '0.00' }).success).toBe(false);
    expect(nfsePreviewSchema.parse({ simplesTotalTaxPercent: '6,5' }).simplesTotalTaxPercent).toBe('6.50');
    expect(nfsePreviewSchema.parse({}).simplesTotalTaxPercent).toBeUndefined();
  });
  it('os JSON Schemas das rotas continuam geráveis', () => {
    for (const schema of [updateCompanySchema, createCompanySchema, nfsePreviewSchema]) expect(() => z.toJSONSchema(schema, { io: 'input' })).not.toThrow();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/company-simples-total-tax.test.ts`
Expected: FAIL (campo desconhecido no schema estrito da empresa; o "0" passa na prévia).

- [ ] **Step 3: Implementar**

`backend/src/companies/companies.schemas.ts`: acrescentar `import { simplesTotalTaxPercentSchema } from '../fiscal/simples-regime.js';` e, logo após `simplesIbsCbsRegime: z.enum(['1', '2', '3']).nullable(),` (linha 31):

```ts
  // Alíquota do Simples Nacional (tributos aproximados): só a ME/EPP usa; fica guardada se o regime mudar (Spec Alíquota D8).
  simplesTotalTaxPercent: simplesTotalTaxPercentSchema.nullable(),
```

`backend/src/fiscal/nfse.schemas.ts`: acrescentar `import { simplesTotalTaxPercentSchema } from './simples-regime.js';` e trocar a linha 8 por:

```ts
  // Override por nota, só pela API (Spec Alíquota D2). Mesma faixa do cadastro: maior que 0 e até 33.
  simplesTotalTaxPercent: simplesTotalTaxPercentSchema.optional(),
```

- [ ] **Step 4: Rodar e ver passar**

Run: o mesmo do Step 2, mais `npm run typecheck -w @gestaonf/api`.
Expected: PASS; typecheck sem erros.

- [ ] **Step 5: Não commitar.**

### Task 5: Prévia resolve e congela o percentual (D16, RN3 a RN7)

**Files:**
- Modify: `backend/src/fiscal/nfse.types.ts:14`
- Modify: `backend/src/fiscal/nfse-preview.service.ts:15`, `:112-128`, `:135`, `:139`
- Modify: `backend/src/fiscal/nfse-pdf.ts:159`
- Modify: `backend/tests/nfse-fixtures.ts` (helper `setMeEpp`, depois de `setCompanyEnvironment`, linha ~97)
- Modify: `backend/tests/nfse-production.test.ts` (imports e novo `describe`)

- [ ] **Step 1: Helper de fixture**

Em `backend/tests/nfse-fixtures.ts`, logo após `setCompanyEnvironment`:

```ts
/** ME/EPP (opção 3) com a Alíquota do Simples no cadastro (Spec Alíquota D1). */
export async function setMeEpp(db: TestDb, world: World, simplesTotalTaxPercent: string | null) {
  await db.update(s.companies).set({ simplesNationalOption: '3', simplesTaxationRegime: '1', simplesTotalTaxPercent }).where(eq(s.companies.id, world.company));
}
```

- [ ] **Step 2: Testes que falham (T3)**

Em `backend/tests/nfse-production.test.ts`:
- acrescentar `setMeEpp` à lista importada de `./nfse-fixtures.js`;
- trocar o import de `../src/fiscal/nfse-contract.js` por `import { SIMPLES_TOTAL_TAX_CONTRACT_ERROR, SUPPORTED_COMPETENCE_UNTIL, buildDps, competenceSupported, validateFiscalXml } from '../src/fiscal/nfse-contract.js';`;
- acrescentar `import { nfsePreviewSchema } from '../src/fiscal/nfse.schemas.js';`.

Acrescentar ao final do arquivo:

```ts
describe('alíquota do Simples na prévia (Spec Alíquota T3)', () => {
  const M4 = 'Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa. Ela é diferente da alíquota do ISS.';

  it('ME/EPP sem alíquota: TOTAL_TAX_REQUIRED aponta o cadastro (M4, RN5)', async () => {
    const world = await createWorld(db);
    await setMeEpp(db, world, null);
    const sale = await createConfirmedSale(db, world);
    const preview = await fiscalServices(db, world).previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    expect(preview.issues).toContainEqual({ code: 'TOTAL_TAX_REQUIRED', message: M4, field: 'simplesTotalTaxPercent', target: 'company', severity: 'ERROR' });
    expect(preview.simplesTotalTaxPercent).toBeNull();
    expect(preview.canEmit).toBe(false);
  });

  it('usa o cadastro, emite e o XML enviado leva pTotTribSN com 2 casas (RN3, critério 1)', async () => {
    const world = await createWorld(db);
    await setMeEpp(db, world, '6.00');
    const sale = await createConfirmedSale(db, world);
    const calls: SefinRequest[] = [];
    const services = fiscalServices(db, world, sefinStub(calls));
    const preview = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    expect(preview.issues.filter(i => i.severity === 'ERROR')).toEqual([]);
    expect(preview.simplesTotalTaxPercent).toBe('6.00');
    expect(preview.input).toEqual({});
    await emitAndAuthorize(services, world, sale.id);
    const sent = calls.find(c => c.method === 'POST' && c.path === '/nfse')?.xml ?? '';
    expect(sent).toContain('<totTrib><pTotTribSN>6.00</pTotTribSN></totTrib>');
  });

  it('o input da API vence o cadastro e chega normalizado (D2, RN3)', async () => {
    const world = await createWorld(db);
    await setMeEpp(db, world, '6.00');
    const sale = await createConfirmedSale(db, world);
    const preview = await fiscalServices(db, world).previews.create(world.company, world.owner, sale.id, randomUUID(), nfsePreviewSchema.parse({ simplesTotalTaxPercent: '7,5' }));
    expect(preview.simplesTotalTaxPercent).toBe('7.50');
    expect(preview.input).toEqual({ simplesTotalTaxPercent: '7.50' });
  });

  it('MEI: percentual resolvido nulo, mesmo com valor guardado, e XML com indTotTrib (RN1)', async () => {
    const world = await createWorld(db);
    await db.update(s.companies).set({ simplesTotalTaxPercent: '6.00' }).where(eq(s.companies.id, world.company));
    const sale = await createConfirmedSale(db, world);
    const preview = await fiscalServices(db, world).previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    expect(preview.simplesTotalTaxPercent).toBeNull();
    expect(buildDps(preview, preview.groups[0], '1', preview.generatedAt).xml).toContain('<totTrib><indTotTrib>0</indTotTrib></totTrib>');
  });

  it('mudar o cadastro entre a prévia e a emissão pede outra prévia, sem reserva (RN7, critério 6)', async () => {
    const world = await createWorld(db);
    await setMeEpp(db, world, '6.00');
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    const preview = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    expect(preview.canEmit).toBe(true);
    await db.update(s.companies).set({ simplesTotalTaxPercent: '7.00' }).where(eq(s.companies.id, world.company));
    await expect(services.issuance.emit(world.company, world.owner, sale.id, preview.id, randomUUID())).rejects.toThrow('Os dados fiscais ou a série mudaram. Gere outra prévia.');
    expect(await db.select().from(s.nfseDps).where(eq(s.nfseDps.companyId, world.company))).toHaveLength(0);
  });

  it('substituta: input, depois a nota original, depois o cadastro (D4, RN4, critério 5)', async () => {
    const substitutionPreview = async (original: Record<string, unknown>, input: Record<string, unknown> = {}) => {
      const world = await createWorld(db);
      await setMeEpp(db, world, '6.00');
      const sale = await createConfirmedSale(db, world);
      const { dps } = await seedEmission(db, world, sale, { dpsStatus: 'AUTHORIZED', number: 1, substitutionOpen: { reasonCode: '01', reasonText: null, saleVersion: sale.version } });
      await db.update(s.nfseDps).set({ snapshot: { ...(dps.snapshot as Record<string, unknown>), ...original } }).where(eq(s.nfseDps.id, dps.id));
      const preview = await fiscalServices(db, world).previews.create(world.company, world.owner, sale.id, randomUUID(), nfsePreviewSchema.parse(input));
      expect(preview.substitution).toBeTruthy();
      return preview.simplesTotalTaxPercent;
    };
    expect(await substitutionPreview({ simplesTotalTaxPercent: '5.00' })).toBe('5.00');
    expect(await substitutionPreview({ input: { simplesTotalTaxPercent: '4.5' } })).toBe('4.50');
    expect(await substitutionPreview({})).toBe('6.00');
    expect(await substitutionPreview({ simplesTotalTaxPercent: '5.00' }, { simplesTotalTaxPercent: '3' })).toBe('3.00');
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/nfse-production.test.ts -t "alíquota do Simples na prévia"`
Expected: FAIL (`simplesTotalTaxPercent` ausente na prévia; M4 antiga; `SIMPLES_TOTAL_TAX_CONTRACT_ERROR` ainda não exportado, o que pode falhar a importação: nesse caso o arquivo inteiro falha, o que também é o vermelho esperado; a Task 6 cria o export).

Observação: para esta task ficar verde isoladamente, faça o Step 4 da Task 6 (export da constante) junto, ou implemente as Tasks 5 e 6 em sequência antes de rodar o verde.

- [ ] **Step 4: Implementar o tipo**

`backend/src/fiscal/nfse.types.ts`, logo após a linha 14 (`simplesOption: ...; specialTaxRegime: string | null;`), acrescentar:

```ts
  /** Alíquota do Simples resolvida e congelada na prévia (Spec Alíquota D16). Ausente em snapshots anteriores (D17). */
  simplesTotalTaxPercent?: string | null;
```

- [ ] **Step 5: Implementar a resolução na prévia**

`backend/src/fiscal/nfse-preview.service.ts`:

1. Linha 15: `import { SPECIAL_TAX_REGIME, resolveSimplesTotalTax, simplesTaxationRegimeFor } from './simples-regime.js';`

2. Substituir o bloco das linhas 112-128 (`if (substitution && groups.size === 1) { ... }`) por (as linhas internas das travas, 120-126, ficam idênticas):

```ts
    // Nota substituída: travas E0061/E0063 e a alíquota do Simples da original (Spec Alíquota D4, D16), lida com qualquer número de grupos.
    const [original] = substitution ? await db.select({ snapshot: nfseDps.snapshot, groupKey: nfseDps.groupKey }).from(nfseDocuments)
      .innerJoin(nfseDps, and(eq(nfseDps.companyId, nfseDocuments.companyId), eq(nfseDps.id, nfseDocuments.dpsId)))
      .where(and(eq(nfseDocuments.companyId, companyId), eq(nfseDocuments.id, substitution.documentId))).limit(1) : [];
    const before = original?.snapshot as unknown as NfseSnapshot | undefined;
    if (substitution && groups.size === 1) {
      // National rules E0061/E0063: while the issuer stays MEI or ME/EPP, a substitute cannot change competence, recipient or service value.
      const beforeGroup = before?.groups.find(g => g.key === original?.groupKey);
      const now = [...groups.values()][0];
      if (before && beforeGroup && ['2', '3'].includes(before.simplesOption ?? '') && ['2', '3'].includes(company.simplesNationalOption ?? '')) {
        // linhas 121-126 atuais, sem mudança (hint, date, money e as três travas)
      }
    }
```

3. Substituir a linha 135 por:

```ts
    // D16: input da API > nota substituída (valor congelado ou, em DPS antiga, o input dela) > cadastro. Só ME/EPP.
    const simplesTotalTaxPercent = resolveSimplesTotalTax(company.simplesNationalOption,
      [input.simplesTotalTaxPercent, before?.simplesTotalTaxPercent, before?.input?.simplesTotalTaxPercent, company.simplesTotalTaxPercent]);
    if (company.simplesNationalOption === '3' && !simplesTotalTaxPercent) add('TOTAL_TAX_REQUIRED', 'Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa. Ela é diferente da alíquota do ISS.', 'simplesTotalTaxPercent', 'company');
```

4. Na montagem do snapshot (linha 139), logo após `specialTaxRegime: SPECIAL_TAX_REGIME,`, acrescentar `simplesTotalTaxPercent,`. O `input` (linha 141) continua cru, como está.

- [ ] **Step 6: PDF da prévia (D17)**

`backend/src/fiscal/nfse-pdf.ts`, linha 159: declarar antes da chamada `const totalTax = preview.simplesTotalTaxPercent ?? preview.input.simplesTotalTaxPercent;` (na linha anterior, no mesmo bloco) e trocar, dentro do `note(...)`, as duas ocorrências de `preview.input.simplesTotalTaxPercent` por `totalTax`. O texto fica igual ("Total aproximado de tributos informado: 6.00%.").

- [ ] **Step 7: Verde depois da Task 6** (ver a observação do Step 3). Não commitar.

### Task 6: Contrato com regime explícito (D11, D17, RN10)

**Files:**
- Modify: `backend/src/fiscal/nfse-contract.ts:85` (e imports no topo)
- Modify: `backend/tests/nfse-production.test.ts` (novo `describe`)

- [ ] **Step 1: Testes que falham**

Ao final de `backend/tests/nfse-production.test.ts`:

```ts
describe('alíquota do Simples no contrato (Spec Alíquota T3, RN10)', () => {
  const meEppSnapshot = async (percent = '6.00') => {
    const world = await createWorld(db);
    await setMeEpp(db, world, percent);
    const sale = await createConfirmedSale(db, world);
    return fiscalServices(db, world).previews.build(world.company, sale.id, {});
  };

  it('DPS antiga, sem o campo novo: buildDps usa o input dela, normalizado (D17, critério 7)', async () => {
    const snapshot = await meEppSnapshot();
    const { simplesTotalTaxPercent: _, ...legacy } = { ...snapshot, input: { simplesTotalTaxPercent: '4.5' } };
    expect(buildDps(legacy, legacy.groups[0], '1', legacy.generatedAt).xml).toContain('<pTotTribSN>4.50</pTotTribSN>');
  });

  it('recusa regime fora de 2 e 3 e ME/EPP sem percentual válido (M8)', async () => {
    const snapshot = await meEppSnapshot();
    const group = snapshot.groups[0];
    expect(SIMPLES_TOTAL_TAX_CONTRACT_ERROR).toBe('Regime do Simples incompatível com o total aproximado de tributos da nota.');
    for (const simplesOption of ['1', '4', null]) expect(() => buildDps({ ...snapshot, simplesOption }, group, '1', snapshot.generatedAt), String(simplesOption)).toThrow(SIMPLES_TOTAL_TAX_CONTRACT_ERROR);
    expect(() => buildDps({ ...snapshot, simplesTotalTaxPercent: null, input: {} }, group, '1', snapshot.generatedAt)).toThrow(SIMPLES_TOTAL_TAX_CONTRACT_ERROR);
    expect(() => buildDps({ ...snapshot, simplesTotalTaxPercent: '0.00', input: {} }, group, '1', snapshot.generatedAt)).toThrow(SIMPLES_TOTAL_TAX_CONTRACT_ERROR);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/nfse-production.test.ts -t "alíquota do Simples"`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`backend/src/fiscal/nfse-contract.ts`: acrescentar `import { normalizeSimplesTotalTax } from './simples-regime.js';` aos imports e, antes de `export function buildDps` (linha 72):

```ts
export const SIMPLES_TOTAL_TAX_CONTRACT_ERROR = 'Regime do Simples incompatível com o total aproximado de tributos da nota.';

/**
 * totTrib (xs:choice): MEI envia indTotTrib=0 (E0710); ME/EPP envia pTotTribSN (E0712). Outro regime nunca chega aqui
 * (a prévia barra com SIMPLES_REQUIRED); se chegar, a DPS não é montada (Spec Alíquota D11, RN10).
 * D17: DPS reservadas antes desta versão guardam o percentual só no input.
 */
function totalTaxTag(snapshot: NfseSnapshot) {
  if (snapshot.simplesOption === '2') return tag('indTotTrib', '0');
  const percent = snapshot.simplesOption === '3' ? normalizeSimplesTotalTax(snapshot.simplesTotalTaxPercent ?? snapshot.input.simplesTotalTaxPercent) : null;
  if (!percent) throw new Error(SIMPLES_TOTAL_TAX_CONTRACT_ERROR);
  return tag('pTotTribSN', percent);
}
```

e trocar a linha 85 por `  const totalTax = totalTaxTag(snapshot);`. Se `NfseSnapshot` ainda não estiver importado no arquivo, ele já é usado na assinatura de `buildDps`; não duplique o import.

- [ ] **Step 4: Rodar e ver passar (Tasks 5 e 6)**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/nfse-production.test.ts && npm run typecheck -w @gestaonf/api`
Expected: o arquivo inteiro PASS (inclui os testes antigos de MEI, DANFSe e hash). Se o teste "usa o cadastro, emite..." falhar com `XML_SCHEMA` (DPS de ME/EPP reprovada no XSD, cenário nunca testado antes), **pare e reporte como lacuna de Planejamento** com o erro de validação.

- [ ] **Step 5: Não commitar.**

### Task 7: Prontidão com o item TOTAL_TAX (D12, T5)

**Files:**
- Modify: `backend/src/fiscal/nfse-readiness.service.ts:47-50`
- Modify: `backend/tests/nfse-production.test.ts` (novo `describe`)

- [ ] **Step 1: Teste que falha**

```ts
describe('prontidão: alíquota do Simples (Spec Alíquota T5)', () => {
  const M5 = 'Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa.';
  it('ME/EPP: ERROR sem alíquota e OK com ela; MEI não tem o item', async () => {
    const world = await createWorld(db);
    await setMeEpp(db, world, null);
    const services = fiscalServices(db, world);
    let result = await services.readiness.check(world.company, world.owner);
    expect(result.checks).toContainEqual({ code: 'TOTAL_TAX', label: 'Alíquota do Simples Nacional', status: 'ERROR', message: M5 });
    expect(result.ready).toBe(false);
    await setMeEpp(db, world, '6.00');
    result = await services.readiness.check(world.company, world.owner);
    expect(result.checks).toContainEqual({ code: 'TOTAL_TAX', label: 'Alíquota do Simples Nacional', status: 'OK', message: 'Informada: 6,00%.' });
    const mei = await createWorld(db);
    expect((await fiscalServices(db, mei).readiness.check(mei.company, mei.owner)).checks.map(c => c.code)).not.toContain('TOTAL_TAX');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/nfse-production.test.ts -t "prontidão: alíquota"`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`backend/src/fiscal/nfse-readiness.service.ts`: acrescentar `import { formatSimplesTotalTax, normalizeSimplesTotalTax } from './simples-regime.js';` e, dentro do `if (company.simplesNationalOption === '3') { ... }` (linhas 47-50), depois do item `COMPANY_IM`:

```ts
      const totalTax = normalizeSimplesTotalTax(company.simplesTotalTaxPercent);
      totalTax ? add('TOTAL_TAX', 'Alíquota do Simples Nacional', 'OK', `Informada: ${formatSimplesTotalTax(totalTax)}.`)
        : add('TOTAL_TAX', 'Alíquota do Simples Nacional', 'ERROR', 'Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa.');
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/nfse-production.test.ts tests/company-simples-total-tax.test.ts`
Expected: PASS.

- [ ] **Step 5: Não commitar.**

### Task 7A: Desistir da substituição sem depender da chave do grupo (Spec D30)

Lacuna apontada pelo Revisor na Etapa 2: a limpeza da 0074 (D25) muda a chave recalculada dos grupos de vendas antigas, e `discardSubstitution` comparava essa chave com a gravada na DPS.

**Files:**
- Modify: `backend/src/fiscal/nfse-document-actions.service.ts:110-111`
- Modify: `backend/tests/nfse-production.test.ts` (novo `describe` ao final)

- [ ] **Step 1: Teste de regressão que falha**

Ao final de `backend/tests/nfse-production.test.ts`:

```ts
describe('desistir da substituição depois da limpeza da 0074 (Spec Alíquota D30)', () => {
  // Snapshot tributário como era gravado antes da 0074: as 4 chaves presentes, mesmo nulas.
  const OLD_TAX = { profileName: 'Regra', effectiveFrom: '2026-01-01', issRatePercent: '2.0000', pisRatePercent: null, cofinsRatePercent: null,
    csllRatePercent: null, irRatePercent: null, inssRatePercent: null, issWithholdingSuggestion: false };
  const cleanup = async () => {
    const file = new URL('../database/drizzle/0074_simples_total_tax.sql', import.meta.url);
    for (const statement of readFileSync(file, 'utf8').split('--> statement-breakpoint').filter(part => part.includes('UPDATE "sale_items"')))
      await db.execute(sql.raw(statement));
  };
  /** Nota autorizada com o snapshot antigo, substituição aberta, venda editada (versão sobe), limpeza aplicada; depois, `change` e a desistência. */
  const discardAfterCleanup = async (change: (saleId: string) => Promise<unknown>) => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    await db.execute(sql`UPDATE sale_items SET tax_snapshot = ${JSON.stringify(OLD_TAX)}::jsonb WHERE sale_id = ${sale.id}`);
    const services = fiscalServices(db, world, sefinStub([]));
    const { document } = await emitAndAuthorize(services, world, sale.id);
    await services.actions.openSubstitution(world.company, world.owner, document!.id, { reasonCode: '01', reasonText: 'Correção de dados do tomador' });
    await db.update(s.sales).set({ version: sql`${s.sales.version} + 1` }).where(eq(s.sales.id, sale.id));
    await cleanup();
    await change(sale.id);
    return services.actions.discardSubstitution(world.company, world.owner, document!.id)
      .then(() => 'OK', (error: ConflictException) => (error.getResponse() as { code?: string }).code);
  };

  it('nota emitida antes da limpeza: desistir funciona com a venda editada sem mudança fiscal', async () => {
    expect(await discardAfterCleanup(async () => undefined)).toBe('OK');
  });
  it('mudança fiscal visível continua bloqueando com SALE_CHANGED', async () => {
    expect(await discardAfterCleanup(saleId => db.execute(sql`UPDATE sale_items SET tax_snapshot = jsonb_set(tax_snapshot, '{issRatePercent}', '"3.0000"') WHERE sale_id = ${saleId}`))).toBe('SALE_CHANGED');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/nfse-production.test.ts -t "desistir da substituição depois da limpeza"`
Expected: o primeiro teste falha com `expected 'SALE_CHANGED' to be 'OK'`; o segundo passa.

- [ ] **Step 3: Implementar**

Em `backend/src/fiscal/nfse-document-actions.service.ts`, trocar o comentário e a linha 110-111:

```ts
        // Editing a sale recreates its items, so item ids are not part of the comparison; only the fiscal content is.
        const fiscalContent = (snapshot: NfseSnapshot) => canonicalJson([snapshot.groups.map(group => ({ ...group, items: group.items.map(({ id: _id, ...item }) => item) })), snapshot.customer, snapshot.issuer, snapshot.simplesOption, snapshot.specialTaxRegime]);
```

por:

```ts
        // Editing a sale recreates its items, so item ids are not part of the comparison; only the fiscal content is.
        // group.key é hash técnico (inclui o snapshot tributário dos itens) e muda quando esse snapshot muda de forma,
        // como na limpeza da 0074; o conteúdo do grupo que vai para a nota é comparado campo a campo (Spec Alíquota D30).
        const fiscalContent = (snapshot: NfseSnapshot) => canonicalJson([snapshot.groups.map(({ key: _key, ...group }) => ({ ...group, items: group.items.map(({ id: _id, ...item }) => item) })), snapshot.customer, snapshot.issuer, snapshot.simplesOption, snapshot.specialTaxRegime]);
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/nfse-production.test.ts && npm run typecheck -w @gestaonf/api`
Expected: o arquivo inteiro PASS, incluindo os testes de substituição e desistência que já existiam (linhas ~347 e ~499); typecheck sem erros.

- [ ] **Step 5: Não commitar.** O teste do Revisor no scratchpad (`revisor-aliquota\t\discard-after-cleanup.test.ts`) não vai para o repositório; o teste permanente acima o substitui.

---

## Etapa 3: Nero, ajuda e documentação

### Task 8: Nero mostra a alíquota e sobe a versão do prompt (D13, D24, T7)

**Files:**
- Modify: `backend/src/assistant/tools/company-tools.ts` (imports; `description` na linha 34; objeto `empresa`, linhas 46-58)
- Modify: `backend/src/assistant/prompt.ts:6`
- Modify: `backend/tests/nero-company-fiscal.test.ts` (novo `describe` e teste de versão)
- Modify: `backend/tests/nero-multicompany.test.ts:341`

- [ ] **Step 1: Testes que falham**

Em `backend/tests/nero-company-fiscal.test.ts`, depois do `describe('consultar_empresa', ...)` (termina por volta da linha 165), acrescentar:

```ts
describe('consultar_empresa: alíquota do Simples (Spec Alíquota D13)', () => {
  it('mostra a alíquota da ME/EPP, herda a pendência da prontidão e some fora da ME/EPP', async () => {
    const ctx = await createNeroContext(db, { userId: seed.ownerId, companyId: seed.companyId, companyName: 'Empresa Fiscal' });
    const companyOf = eq(s.companies.id, seed.companyId);
    const itens = (output: Record<string, unknown>) => (output.prontidao as { itens: unknown[] }).itens;
    let result = await companyTool().run(ctx, {});
    expect(result.output.empresa).toMatchObject({ aliquotaSimples: 'não informada' });
    expect(itens(result.output)).toContainEqual({ item: 'Alíquota do Simples Nacional', situacao: 'Pendente',
      mensagem: 'Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa.' });
    try {
      await db.update(s.companies).set({ simplesTotalTaxPercent: '6.00' }).where(companyOf);
      result = await companyTool().run(ctx, {});
      expect(result.output.empresa).toMatchObject({ aliquotaSimples: '6,00%' });
      expect(itens(result.output)).toContainEqual({ item: 'Alíquota do Simples Nacional', situacao: 'OK', mensagem: 'Informada: 6,00%.' });
      await db.update(s.companies).set({ simplesNationalOption: '2' }).where(companyOf);
      expect((await companyTool().run(ctx, {})).output.empresa).toMatchObject({ aliquotaSimples: null });
    } finally {
      await db.update(s.companies).set({ simplesTotalTaxPercent: null, simplesNationalOption: '3' }).where(companyOf);
    }
  });

  it('a descrição cita a alíquota da ME/EPP e a versão do prompt subiu (D24)', () => {
    expect(companyTool().description).toContain('para ME/EPP, a alíquota do Simples Nacional usada nos tributos aproximados da nota');
    expect(NERO_PROMPT_VERSION).not.toBe('2026-12-08.4');
  });
});
```

Em `backend/tests/nero-multicompany.test.ts`, linha 341: trocar `expect(NERO_PROMPT_VERSION).toBe('2026-12-08.4');` por `expect(NERO_PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);` (o valor exato deixa de ser o desta entrega).

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/nero-company-fiscal.test.ts`
Expected: FAIL nos dois testes novos.

- [ ] **Step 3: Implementar**

`backend/src/assistant/tools/company-tools.ts`:
- acrescentar `import { formatSimplesTotalTax, normalizeSimplesTotalTax } from '../../fiscal/simples-regime.js';`;
- trocar a `description` (linha 34) por:

```ts
    description: 'Dados cadastrais e fiscais da empresa desta conversa (inclusive o Tipo de emissão e, para ME/EPP, a alíquota do Simples Nacional usada nos tributos aproximados da nota), o certificado digital A1 (situação e validade) e, quando disponível, se a empresa está pronta para emitir NFS-e no ambiente do Tipo de emissão. Em Homologação as notas são de teste, sem validade jurídica. Só leitura.',
```

- antes de `const empresa = {` (linha 46), acrescentar `const totalTax = normalizeSimplesTotalTax(company.simplesTotalTaxPercent);`;
- no objeto `empresa`, logo após a linha `opcaoSimples: ...` (linha 54):

```ts
        // Spec Alíquota D13: só leitura (alterar continua só no site). Fora da ME/EPP o valor guardado é ignorado (D8).
        aliquotaSimples: company.simplesNationalOption === '3' ? (totalTax ? formatSimplesTotalTax(totalTax) : 'não informada') : null,
```

`backend/src/assistant/prompt.ts`, linha 6: `export const NERO_PROMPT_VERSION = '2026-12-08.5';`

- [ ] **Step 4: Rodar e ver passar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api -- tests/nero-company-fiscal.test.ts tests/nero-multicompany.test.ts tests/nero-no-dash.test.ts tests/nero-crm-tools.test.ts tests/nero-proposal-tools.test.ts tests/nero-users.test.ts`
Expected: PASS. As avaliações ao vivo (`*.live.test.ts`) não são rodadas nesta entrega.

- [ ] **Step 5: Não commitar.**

### Task 9: Ajuda do site e documentação de arquitetura (D14, seção 16)

**Files:**
- Modify: `backend/src/support/help/empresa.md:15` e `:24`
- Modify: `backend/src/support/help/emitir-nfse.md:16` e `:32`
- Modify: `backend/src/support/help/tributacao.md:5`, `:8`, `:18` e final
- Modify: `docs/architecture/nfse-series-tax-control.md:61`

- [ ] **Step 1: `empresa.md`**

Ao final do item 5 do Passo a passo (linha 15, depois de "Confirme o enquadramento com seu contador."), acrescentar na mesma linha: ` Se a empresa é **ME/EPP**, preencha a **Alíquota do Simples Nacional (tributos aproximados)**. Ela aparece na nota por exigência da Lei 12.741/2012 e não é a alíquota do ISS. Confirme com seu contador se ele usa a alíquota nominal ou a efetiva do último PGDAS-D. O MEI não preenche esse campo.`

Em Problemas comuns, depois do item "A emissão reclama de dados da empresa..." (linha 24), acrescentar:

```md
- A emissão pede a Alíquota do Simples Nacional: preencha o campo no cadastro da empresa (só aparece para ME/EPP).
```

(O restante do tópico, desatualizado em relação à tela, fica para a recomendação separada da Spec.)

- [ ] **Step 2: `emitir-nfse.md`**

Em "Antes de emitir", depois do item "**Dados fiscais da empresa** completos..." (linha 16):

```md
- Para ME/EPP, a **Alíquota do Simples Nacional (tributos aproximados)** preenchida em **Cadastros › Empresa**.
```

Em "Problemas comuns", depois do item "A emissão foi recusada antes do envio..." (linha 32):

```md
- "Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa. Ela é diferente da alíquota do ISS.": a empresa é ME/EPP e a alíquota está vazia. Preencha o campo em **Cadastros › Empresa** (ele aparece com a opção ME/EPP) e clique em **Emitir NFS-e** de novo.
```

- [ ] **Step 3: `tributacao.md`**

- Linha 5: `palavras-chave: [tributação, imposto, impostos, iss, inss, regra tributária, alíquota, retenção, simples]`
- Linha 8: trocar "(ISS, PIS, COFINS, CSLL, IRRF, INSS e retenção do ISS)" por "(ISS, INSS e retenção do ISS)". O resto do parágrafo fica igual.
- Linha 18: `6. Preencha os percentuais que quiser sugerir: **ISS (%)** e **INSS (%)**. Os campos em branco ficam como "Não sugerir". Em **Retenção do ISS**, escolha **Sugerir ISS retido** ou **Sugerir sem retenção**.`
- Ao final de "Problemas comuns":

```md
- Não encontro PIS, COFINS, CSLL e IRRF: no Simples Nacional esses tributos são pagos no DAS e não vão na nota, por isso não fazem parte das regras.
- A emissão avisa que os tributos federais destacados precisam de um cenário específico: a regra do serviço sugere INSS, que ainda não é emitido pelo GestãoNF. Ajuste a regra ou fale com seu contador.
```

- [ ] **Step 4: `docs/architecture/nfse-series-tax-control.md:61`**

Trocar o trecho `` `iss_rate_percent DECIMAL(7,4) NULL`, `pis_rate_percent`, `cofins_rate_percent`, `csll_rate_percent`, `ir_rate_percent`, `inss_rate_percent` (mesmo tipo e opcionais), `` por `` `iss_rate_percent DECIMAL(7,4) NULL`, `inss_rate_percent` (mesmo tipo e opcional; PIS, COFINS, CSLL e IR foram removidos pela migration 0074, Spec Alíquota D10), ``. O resto da linha fica igual.

- [ ] **Step 5: Verificar**

Run:
```bash
cd /c/Users/pedro/Documents/GitHub/GestaoNF
LC_ALL=C.UTF-8 grep -nP "\x{2013}|\x{2014}" backend/src/support/help/empresa.md backend/src/support/help/emitir-nfse.md backend/src/support/help/tributacao.md
npm test -w @gestaonf/api -- tests/nero-company-fiscal.test.ts
```
Expected: o grep não acusa linha nova com travessão (se acusar linha antiga, não mexa nela); testes PASS.

- [ ] **Step 6: Não commitar.**

---

## Etapa 4: Frontend

### Task 10: Tipos do client e tela do Controle de tributação

**Files:**
- Modify: `frontend/src/api/client.ts:36` (CompanyProfile), `:41` (CompanyInput), `:115-117` (TaxRates)
- Modify: `frontend/src/features/fiscal/FiscalPage.tsx:16-22` e `:136-139`

- [ ] **Step 1: `client.ts`**

- Em `CompanyProfile`, linha 36, depois de `simplesIbsCbsRegime: '1' | '2' | '3' | null;`, acrescentar `simplesTotalTaxPercent: string | null;`.
- Em `CompanyInput` (linha 41), trocar o final `& Partial<Pick<CompanyProfile, 'simplesIbsCbsRegime' | 'nfseEnvironment'>>;` por `& Partial<Pick<CompanyProfile, 'simplesIbsCbsRegime' | 'nfseEnvironment' | 'simplesTotalTaxPercent'>>;`.
- Trocar `TaxRates` (linhas 115-117) por:

```ts
export type TaxRates = { issRatePercent: string | null; inssRatePercent: string | null; issWithholdingSuggestion: boolean | null };
```

- [ ] **Step 2: `FiscalPage.tsx`**

Trocar as linhas 16-22 por:

```ts
const blankRevision = (): TaxRevisionInput => ({ effectiveFrom: today(), issRatePercent: null, inssRatePercent: null,
  issWithholdingSuggestion: null, notes: null });
// PIS, COFINS, CSLL e IR não existem no GestãoNF (Spec Alíquota D10).
const rateFields: Array<[keyof TaxRevisionInput, string]> = [['issRatePercent', 'ISS (%)'], ['inssRatePercent', 'INSS (%)']];
```

Na cópia da revisão vigente (linhas 136-139), trocar os argumentos de `setRevision` por:

```ts
    setRevision({ effectiveFrom: dayAfterCurrent.toISOString().slice(0, 10) > today() ? dayAfterCurrent.toISOString().slice(0, 10) : today(), issRatePercent: current.issRatePercent,
      inssRatePercent: current.inssRatePercent, issWithholdingSuggestion: current.issWithholdingSuggestion, notes: current.notes });
```

- [ ] **Step 3: Typecheck**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run typecheck -w @gestaonf/web`
Expected: erros só em `CompanyPage.tsx` (falta `simplesTotalTaxPercent` em `emptyForm`), resolvidos na Task 11. Qualquer outro erro: corrigir se for consequência direta dos tipos acima; senão, reportar.

- [ ] **Step 4: Não commitar.**

### Task 11: Campo no cadastro da empresa (D1, D8, D22, D23)

**Files:**
- Modify: `frontend/src/features/companies/CompanyPage.tsx` (linhas 6, 18-48, 163-167, 231-232, 249). Preserve a mudança sem commit da linha 233.

Decisão do Plan (detalhe de implementação da RN8, a validar pelo Revisor): o `toInput` envia a alíquota **só quando a opção é ME/EPP**. Fora dela o campo some e a chave não vai no PATCH parcial, então o valor guardado é preservado do mesmo jeito (RN8), e um valor inválido esquecido num campo oculto não gera erro 400 incompreensível. Na criação, sem a chave, a coluna nasce nula.

- [ ] **Step 1: Constante, estado do formulário e conversões**

- Linha 6: `import { ApiError, api, type Company, type CompanyInput, type CompanyProfile, type User } from '../../api/client';`
- Depois da linha 20 (`type Modal = ...`):

```ts
const SIMPLES_TOTAL_TAX_HINT = 'Aparece na nota por exigência da Lei 12.741/2012. Não é a alíquota do ISS. Confirme com seu contador se ele usa a alíquota nominal ou a efetiva do último PGDAS-D.';
```

- Em `emptyForm`, depois de `simplesIbsCbsRegime: '',`: `simplesTotalTaxPercent: '',`
- Trocar `toForm` (linhas 30-32) por:

```ts
function toForm(company: CompanyProfile): FormState {
  const form = Object.fromEntries(Object.keys(emptyForm).map((key) => [key, String(company[key as FormKey] ?? '')])) as FormState;
  // Exibe com vírgula (Spec Alíquota D23); o servidor aceita vírgula ou ponto e normaliza.
  return { ...form, simplesTotalTaxPercent: company.simplesTotalTaxPercent?.replace('.', ',') ?? '' };
}
```

- Em `toInput`, depois da linha `simplesIbsCbsRegime: optional('simplesIbsCbsRegime') as CompanyInput['simplesIbsCbsRegime'],`:

```ts
    // Só a ME/EPP envia a alíquota; fora dela o PATCH parcial preserva o valor guardado (Spec Alíquota D8, RN8).
    ...(form.simplesNationalOption === '3' ? { simplesTotalTaxPercent: optional('simplesTotalTaxPercent') } : {}),
```

- [ ] **Step 2: Hint ligada ao campo no helper `field` (D22)**

Trocar o helper `field` (linhas 163-167) por:

```tsx
  const field = (key: FormKey, label: string, options: { placeholder?: string; required?: boolean; type?: string; hint?: string; wide?: boolean; inputMode?: 'decimal' } = {}) => {
    const hint = key === 'postalCode' ? postalFeedback : options.hint;
    const hintId = `company-${key}-hint`;
    return <label className={`field${options.wide ? ' field--wide' : ''}`} key={key}><span>{label}{options.required && <b> *</b>}</span>
      <input value={form[key]} onChange={(event) => set(key, event.target.value)} onBlur={key === 'postalCode' ? () => { void resolvePostalCode(form); } : undefined} placeholder={options.placeholder} required={options.required} type={options.type ?? 'text'} inputMode={options.inputMode} aria-describedby={hint ? hintId : undefined} disabled={!editable || save.isPending} />
      {hint && <small id={hintId} className="field-hint">{hint}</small>}
    </label>;
  };
```

- [ ] **Step 3: Campo condicional e mensagem de erro do campo**

Logo após a linha do `select('simplesNationalOption', ...)` (linha 231):

```tsx
            {form.simplesNationalOption === '3' && field('simplesTotalTaxPercent', 'Alíquota do Simples Nacional (tributos aproximados)', { placeholder: '0,00', inputMode: 'decimal', hint: SIMPLES_TOTAL_TAX_HINT, wide: true })}
```

Antes do `return` do componente (perto da linha 188), acrescentar:

```tsx
  // A validação da alíquota é do servidor (fonte única); a tela mostra a mensagem do próprio campo (M3).
  const saveError = save.error instanceof ApiError
    ? save.error.issues.find((issue) => issue.path === 'simplesTotalTaxPercent')?.message ?? save.error.message
    : save.error instanceof Error ? save.error.message : 'Não foi possível salvar a empresa.';
```

e trocar o conteúdo da linha 249 por:

```tsx
        {save.isError && <div className="inline-error" role="alert">{saveError}</div>}
```

- [ ] **Step 4: Typecheck e build**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run typecheck -w @gestaonf/web && npm run build -w @gestaonf/web`
Expected: sem erros. Conferir com `git diff frontend/src/features/companies/CompanyPage.tsx` que a linha do "E-mail contabilidade" continua sem hint (mudança anterior preservada).

- [ ] **Step 5: Não commitar.**

### Task 12: Roteiro manual T8 (o Pedro executa; o Implementador só entrega o roteiro)

Pré-condição, decidida pelo Pedro: banco de dev com a 0074 aplicada (Task 14, passo 1) e backend e frontend rodando.

1. Cadastros › Empresa, empresa com opção **2 - MEI**: o campo "Alíquota do Simples Nacional (tributos aproximados)" **não** aparece.
2. Trocar para **3 - ME/EPP**: o campo aparece logo depois da opção, ocupando 2 colunas, com placeholder "0,00" e a hint exata da M2.
3. Digitar "6,5" e salvar: reabrir o cadastro mostra "6,50".
4. Digitar "0" e salvar: aparece, abaixo do formulário, "Informe a alíquota do Simples Nacional com até duas casas decimais, maior que zero e até 33,00%." Repetir com "33,01" e "abc".
5. Com "6,50" salvo, trocar para **2 - MEI** e salvar; voltar para **3 - ME/EPP**: o campo reaparece com "6,50".
6. Teclado: navegar com Tab até o campo; com leitor de tela (NVDA ou Narrador), a hint é lida junto com o rótulo. O erro do passo 4 é anunciado.
7. Usuário só com **Acessar cadastro da empresa**: o campo aparece desabilitado.
8. Celular (largura menor que 600 px): o campo e a hint não quebram o layout.
9. Fiscal › Controle de tributação: a regra mostra só **ISS (%)** e **INSS (%)** e a Retenção do ISS; "Nova revisão" copia só esses campos; uma regra antiga só com PIS aparece com "Não sugerir". A grade de percentuais fica com 2 campos (conferir a aparência; ajuste visual só se o Pedro pedir).
10. Portal de Serviços, empresa ME/EPP com alíquota: a **Prévia NFS-e** (PDF) mostra "Total aproximado de tributos informado: 6.50%". Sem alíquota: a emissão mostra a M4 e a prontidão fiscal (na API `GET /fiscal/nfse/readiness` e no Nero; o site não tem tela de prontidão desde o commit 49f8f09) mostra o item "Alíquota do Simples Nacional" pendente com a M5.
11. Nero (WhatsApp ou ambiente de teste do Pedro): "quais são os dados da empresa?" traz a alíquota; "quais são as regras de tributação?" não cita PIS, COFINS, CSLL nem IR.

---

## Etapa 5: Verificação final e go-live

### Task 13: Verificação integrada

- [ ] **Step 1: Nenhum resto dos campos removidos**

Run:
```bash
cd /c/Users/pedro/Documents/GitHub/GestaoNF
grep -rn "pisRatePercent\|cofinsRatePercent\|csllRatePercent\|irRatePercent\|pis_rate_percent\|cofins_rate_percent\|csll_rate_percent\|ir_rate_percent" backend/src backend/database/src frontend/src docs/architecture
```
Expected: nenhuma linha. Nos testes, só as ocorrências intencionais (dado antigo simulado em `nfse-production.test.ts`, `fiscal-tax-rates.test.ts` e `simples-total-tax-migration.test.ts`). As migrations antigas e os snapshots do drizzle ficam como estão.

- [ ] **Step 2: Typecheck, build e consistência das migrations**

Run:
```bash
cd /c/Users/pedro/Documents/GitHub/GestaoNF
npm run typecheck -w @gestaonf/database && npm run typecheck -w @gestaonf/api && npm run typecheck -w @gestaonf/web
npm run build -w @gestaonf/web
npm run db:check -w @gestaonf/database
```
Expected: tudo sem erro.

- [ ] **Step 3: Suíte completa do backend**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm test -w @gestaonf/api`
Expected: PASS em tudo (as avaliações `*.live.test.ts` se pulam sem a chave do modelo, como hoje). Atenção especial a `company-settings-migration.test.ts`, `crm-forms-*-migration.test.ts` e ao teste da 0069: todos param o banco numa migration antiga.

- [ ] **Step 4: Textos sem travessão nos arquivos tocados**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && git diff | LC_ALL=C.UTF-8 grep -nP '^\+.*(\x{2013}|\x{2014})'; LC_ALL=C.UTF-8 grep -nP '\x{2013}|\x{2014}' backend/tests/company-simples-total-tax.test.ts backend/tests/fiscal-tax-rates.test.ts backend/tests/simples-total-tax-migration.test.ts backend/database/drizzle/0074_simples_total_tax.sql`
Expected: nenhuma linha acrescentada com travessão.

- [ ] **Step 5: Não commitar.** Entregar ao Revisor o resumo: arquivos alterados, testes rodados, pendências da Task 14.

### Task 14: Go-live (PENDENTE DE DECISÃO DO PEDRO; o Implementador não executa)

Nada desta task roda sem pedido explícito do Pedro. O Implementador só confirma que o roteiro está pronto.

1. **Aplicar a 0074 no banco de dev** (decisão do Pedro): `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run db:migrate`. Antes, a consulta somente leitura abaixo mostra quantos itens têm as chaves antigas.
2. **Ensaio do jsonb numa cópia do banco** (D29, Spec seção 15 "Go-live"):
   - fazer dump do banco de origem e restaurar num banco descartável (por exemplo `gestaonf_ensaio_0074`);
   - na cópia, antes de migrar:
     ```sql
     SELECT count(*) FROM sale_items WHERE tax_snapshot ?| array['pisRatePercent','cofinsRatePercent','csllRatePercent','irRatePercent'];
     SELECT count(*) FROM nfse_tax_profile_revisions WHERE pis_rate_percent IS NOT NULL OR cofins_rate_percent IS NOT NULL OR csll_rate_percent IS NOT NULL OR ir_rate_percent IS NOT NULL;
     ```
   - aplicar as migrations na cópia, com `DATABASE_URL` apontando para ela: `npm run db:migrate`;
   - conferir: a primeira consulta dá **0**; as colunas não existem; o total de linhas de `sale_items` e de `nfse_tax_profile_revisions` é o mesmo de antes;
   - apagar a cópia.
3. **Produção** (Spec 8.1 e 17): backup (D29); parar `api` e `worker` do código antigo; subir a `api` nova (aplica a 0074 ao iniciar, `backend/Dockerfile:13`); subir `worker` e `web`; repetir a conferência de zero linhas.
4. **Nota real de ME/EPP:** valem as pré-condições da Spec de Produção (pacote 1.02 e nota piloto).
5. **Roteiro T8** (Task 12) pelo Pedro.

---

## Autorrevisão de cobertura (Spec x Plan)

**Decisões**

| Spec | Onde |
|---|---|
| D1 campo só ME/EPP, rótulo e hint | Task 11 (Steps 1 e 3); Task 12 itens 1-2 |
| D2 override só pela API | Task 4 (nfse.schemas); Task 5 teste "o input da API vence" |
| D3 faixa única 0 < x ≤ 33 | Task 1 (constante e schema); Task 3 (CHECK); Task 4 (schemas) |
| D4 substituta usa a original | Task 5 (resolução e teste da substituta) |
| D5 sem "Atualizado em" e sem coluna de data | Task 3 (só a coluna do percentual); nada na tela |
| D6 `company.edit` | Task 4 teste "exige company.edit"; Task 12 item 7 |
| D7 DPS em andamento com fallback | Task 6 (fallback D17 e teste) |
| D8 troca de regime não apaga | Task 4 teste; Task 11 (`toInput`); Task 8 (Nero nulo fora da ME/EPP) |
| D9 `simplesIbsCbsRegime` intacto | sem mudança (nenhuma task toca o campo) |
| D10 remoção de PIS, COFINS, CSLL e IR | Tasks 2, 3, 9, 10, 13 |
| D11 schema > 0 e contrato explícito | Tasks 1, 4 e 6 |
| D12 prontidão ERROR e M4 apontando o cadastro | Tasks 5 e 7 |
| D13 Nero mostra, só leitura | Task 8 |
| D14 ajuda | Task 9 |
| D15 fonte única | Task 1 (todas as demais tasks importam dela) |
| D16 resolução e campo no snapshot | Task 5 |
| D17 fallback em `buildDps` e no PDF | Task 6 e Task 5 Step 6 |
| D18 só INSS barra, mensagem atual | Task 2 |
| D19 API recusa os campos removidos | Task 2 (schemas estritos e teste) |
| D20 venda sem os 4 campos | Task 2 (`resolveTax`) e Task 3 (tipo) |
| D21 sem backfill | Task 3 (coluna nula, sem UPDATE em `companies`) |
| D22 posição, largura e `aria-describedby` | Task 11 Steps 2-3 |
| D23 exibição com vírgula | Task 11 Step 1 |
| D24 nova versão do prompt | Task 8 |
| D25 limpeza do jsonb | Task 3 (UPDATE e teste dos grupos) |
| D26 migration única e transação | Task 3 Step 6 (confirmado em `dialect.js:60`); Task 14 |
| D27 CHECK do INSS | Task 3 |
| D28 revisão vazia continua existindo | Task 3 (teste da migration); Task 12 item 9 |
| D29 backup | Task 14 |
| D30 desistência sem a chave do grupo | Task 7A |

**Regras de negócio**

| Spec | Onde |
|---|---|
| RN1 | Task 5 (MEI nulo e `indTotTrib`), Task 6 (erro fora de 2 e 3) |
| RN2 | Tasks 1 e 4 |
| RN3 | Task 5 |
| RN4 | Task 5 (substituta, quatro casos) |
| RN5 | Tasks 5 e 7 |
| RN6 | Task 5 (campo congelado no snapshot) e Task 6 (contrato lê o snapshot) |
| RN7 | Task 5 (teste da emissão com cadastro alterado) |
| RN8 | Task 4 e Task 11 |
| RN9 | Task 4 e Task 12 item 7 |
| RN10 | Task 6 |
| RN11 | Task 2 |
| RN12 | Tasks 2 (PIS não barra) e 3 (migration) |

**Critérios de aceite**

| Critério | Onde |
|---|---|
| 1 | Task 5 (XML enviado com `pTotTribSN` 6.00) |
| 2 | Tasks 5, 7 e 8 |
| 3 | Tasks 1 e 4 |
| 4 | Tasks 5 e 6 |
| 5 | Task 5 |
| 6 | Task 5 |
| 7 | Task 6 |
| 8 | Task 11 e Task 12 itens 1-5 |
| 9 | Tasks 2, 3, 9, 10, 13 e Task 12 item 9 |
| 10 | Task 8 |
| 11 | Task 7A |

**Testes da Spec:** T1 (Task 1 e 4), T2 (Task 4), T3 (Tasks 5 e 6), T4 (Tasks 2, 3 e 7A), T5 (Task 7), T6 (Tasks 2 e 3), T7 (Tasks 2 e 8), T8 (Task 12), Go-live (Task 14).

**Textos exatos:** M1 e M2 (Task 11), M3 (Task 1), M4 (Task 5), M5 e M6 (Task 7), M8 (Task 6); mensagem de `FEDERAL_TAX_UNSUPPORTED` inalterada (Task 2).

**Varredura de placeholders e consistência de nomes:** `simplesTotalTaxPercentSchema`, `normalizeSimplesTotalTax`, `formatSimplesTotalTax`, `resolveSimplesTotalTax`, `SIMPLES_TOTAL_TAX_MAX`, `SIMPLES_TOTAL_TAX_MESSAGE` (Task 1), `SIMPLES_TOTAL_TAX_CONTRACT_ERROR` (Task 6), `setMeEpp` (Task 5) e o arquivo `0074_simples_total_tax.sql` (Task 3) são usados com o mesmo nome em todas as tasks.
