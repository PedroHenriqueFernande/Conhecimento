# GestãoNF - Nero sem travessão - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** tirar o travessão (— U+2014) e a meia-risca (– U+2013) de tudo o que o Nero manda ao usuário, corrigindo os textos fixos na origem e o prompt, com um teste de arquitetura que impede a volta.

**Architecture:** só muda texto. Os textos fixos passam a usar `:`, `( )`, `; ` e `, ` (Spec D2). O prompt ganha uma regra de pontuação e perde os travessões. Um teste varre `backend/src/assistant` e `backend/src/whatsapp`. As avaliações ao vivo checam o texto do modelo, desconsiderando os dados vindos das ferramentas. Sem migration e sem higienização no servidor.

**Tech Stack:** TypeScript, NestJS, Drizzle/PostgreSQL, Vitest.

**Spec:** [[GestãoNF - Nero sem travessão - Spec]] (`C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Nero sem travessão - Spec.md`)

---

## Regras do dono (prevalecem sobre a skill)

- **Nunca** `git commit`, `git stash`, `git reset`, `git restore` nem `git checkout -- <arquivo>`. Tudo fica no working tree.
- O working tree já tem alterações de outra frente (`backend/src/crm/*`, `backend/src/sales/sales.service.ts`, `backend/src/emails/emails.service.ts`, testes novos de CRM). Não toque nelas. Se uma suíte falhar por causa delas, relate e não corrija.
- Avaliações ao vivo (`*.live.test.ts`) custam chamadas à OpenAI. Só rodam com o aval explícito do Pedro (Task 8, passo opcional).

## Ambiente e comandos

- Infra de teste, uma vez, na raiz do repositório: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run infra:up` (sobe `postgres` e `redis` do `compose.yaml`). Os testes de integração criam bancos temporários a partir de `DATABASE_URL` do `.env` da raiz (`backend/tests/helpers/crm-test-env.ts:21`).
- Um arquivo de teste: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/<arquivo>.test.ts`
- Suíte do backend: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run backend:test`
- Typecheck (inclui `tests/**`): `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run backend:typecheck`
- Lint: o backend **não tem** script de lint (`backend/package.json`). O verificador estático é o typecheck.
- Grep do critério de aceite (Git Bash): `cd /c/Users/pedro/Documents/GitHub/GestaoNF && LC_ALL=C.UTF-8 grep -rnP "[\x{2013}\x{2014}]" backend/src/assistant backend/src/whatsapp --include=*.ts | grep -vP "^\S+:\d+:\s*(//|\*|/\*)"`

## Mapa de arquivos

| Arquivo | Responsabilidade | Ação |
|---|---|---|
| `backend/tests/nero-eval-dash.ts` | Checagem de travessão das avaliações ao vivo (protege os dados das ferramentas) | Criar |
| `backend/tests/nero-no-dash.test.ts` | Teste de arquitetura, testes do helper e teste do prompt | Criar |
| `backend/tests/nero-texts-punctuation.test.ts` | Textos de vendas, baixa, estorno, cancelamento, lista de empresas, anexos, e a retrocompatibilidade | Criar |
| `backend/src/assistant/tools/local-time.ts` | `formatWindow` com "às"/"até" | Modificar `:43-46` |
| `backend/src/assistant/tools/meeting-operations.ts` | Resumo de reunião com `; ` e motivo | Modificar `:151`, `:231` |
| `backend/src/assistant/tools/lead-operations.ts` | Resumo de lead | Modificar `:54` |
| `backend/src/assistant/tools/sale-operations.ts` | Label de venda | Modificar `:61` |
| `backend/src/assistant/tools/sale-draft-operations.ts` | Labels de rascunho e confirmação, resumo da confirmação | Modificar `:34`, `:64`, `:66` |
| `backend/src/assistant/tools/sale-edit-operation.ts` | Label de alteração | Modificar `:39` |
| `backend/src/assistant/tools/sale-summary.ts` | `itemText` com a descrição | Modificar `:20` |
| `backend/src/assistant/tools/payment-operations.ts` | Resumos de baixa, estorno e cancelamento | Modificar `:42`, `:73`, `:96` |
| `backend/src/assistant/company-selection.ts` | Lista "1. Empresa" | Modificar `:18`, `:27` |
| `backend/src/assistant/tools/write-support.ts` | Rótulos de anexo do Simples | Modificar `:20`, `:28-33` |
| `backend/src/assistant/tools/fiscal-tools.ts` | Valor vazio "não informado" | Modificar `:62`, `:69` |
| `backend/src/assistant/tools/document-tools.ts` | Legenda do PDF | Modificar `:64` |
| `backend/src/assistant/prompt.ts` | Regra, três regras reescritas, versão | Modificar `:5`, `:36`, `:39`, `:42`, `:66-67` |
| `backend/tests/nero-local-time.test.ts` | Expectativas de `formatWindow` | Modificar `:40`, `:46` |
| `backend/tests/nero-crm-tools.test.ts` | Expectativas de lead e reunião | Modificar `:148,171,246,266,281,282,308,309,371,388,441,457,631` |
| `backend/tests/nero-company-fiscal.test.ts` | `pis: 'não informado'` | Modificar `:211` |
| `backend/tests/nero-company-isolation.test.ts` | Legenda do PDF | Acrescentar um `it` no `describe` "4 a 6" |
| `backend/tests/nero-{crm,sales,company-fiscal,users}-eval.live.test.ts` | Checagem de travessão; cenário Ateliê Sol | Modificar |

Os números de linha valem para o HEAD `e328452`. Se tiverem mudado, localize pelo texto citado.

## Etapas (Implementador + Revisor)

- **Etapa 1 (Tasks 1-4):** helper, teste de arquitetura e textos de domínio (horários, reuniões, leads, vendas, baixa, estorno, cancelamento, retrocompatibilidade). Ao fim da etapa, **só** o teste de arquitetura pode seguir vermelho, listando arquivos das Tasks 5-7. Isso é esperado.
- **Etapa 2 (Tasks 5-7):** lista de empresas, anexos, fiscal, legenda do PDF e prompt. Ao fim, o teste de arquitetura fica verde.
- **Etapa 3 (Tasks 8-9):** avaliações ao vivo (código; a execução é opcional) e verificação final contra os critérios da Spec.

---

## Etapa 1

### Task 1: Helper das avaliações e teste de arquitetura

**Files:**
- Create: `backend/tests/nero-eval-dash.ts`
- Create: `backend/tests/nero-no-dash.test.ts`

- [ ] **Step 1: Escrever os testes (vermelhos)**

`backend/tests/nero-no-dash.test.ts`:

```ts
// Nenhum travessão nos textos do Nero (Spec Nero sem travessão, seção 7).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { dashOutsideToolData, toolOutputsOf } from './nero-eval-dash.js';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const DASH = /[\u2013\u2014]/;
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/;

/** Linhas (a partir de 1) com — ou – fora de linhas de comentário. */
function dashLines(source: string) {
  return source.split('\n').flatMap((line, index) => (DASH.test(line) && !COMMENT_LINE.test(line) ? [index + 1] : []));
}

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsFiles(path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

describe('teste de arquitetura: textos do Nero sem travessão', () => {
  it('controle: acusa o caractere fora de comentário e ignora comentários', () => {
    expect(dashLines("// comentário — livre\n * doc – livre\nconst a = 'texto — proibido';\nconst b = 'ok';")).toEqual([3]);
  });

  it('backend/src/assistant e backend/src/whatsapp não têm — nem – fora de comentários', () => {
    const found = ['assistant', 'whatsapp'].flatMap((root) => tsFiles(join(SRC, root)))
      .flatMap((file) => dashLines(readFileSync(file, 'utf8')).map((line) => `${relative(SRC, file).replaceAll('\\', '/')}:${line}`));
    expect(found).toEqual([]);
  });
});

describe('checagem das avaliações ao vivo', () => {
  const outputs = [JSON.stringify({ clientes: [{ nome: 'Ateliê Sol — Centro' }] })];

  it('acusa travessão escrito pelo modelo', () => {
    expect(dashOutsideToolData('Achei o cliente — quer lançar?', outputs)).toBe(true);
  });
  it('aceita o travessão que veio num dado da ferramenta', () => {
    expect(dashOutsideToolData('Achei o cliente Ateliê Sol — Centro. Quer lançar?', outputs)).toBe(false);
  });
  it('texto sem travessão passa', () => {
    expect(dashOutsideToolData('Achei o cliente. Quer lançar?', [])).toBe(false);
  });
  it('lê as saídas de ferramenta da entrada enviada ao modelo', () => {
    expect(toolOutputsOf([{ role: 'user', content: 'oi' }, { type: 'function_call_output', call_id: 'x', output: '{"a":1}' }])).toEqual(['{"a":1}']);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-no-dash.test.ts`
Expected: FAIL. O módulo `./nero-eval-dash.js` não existe ("Failed to resolve import").

- [ ] **Step 3: Criar o helper**

`backend/tests/nero-eval-dash.ts`:

```ts
// Checagem de travessão nas avaliações ao vivo (Spec Nero sem travessão, seção 7).
const DASH = /[\u2013\u2014]/;

function textValues(value: unknown, out: string[]) {
  if (typeof value === 'string') { out.push(value); return; }
  if (Array.isArray(value)) { for (const item of value) textValues(item, out); return; }
  if (value && typeof value === 'object') for (const item of Object.values(value)) textValues(item, out);
}

/** Saídas de ferramenta (`function_call_output`) presentes na entrada de uma chamada ao modelo. */
export function toolOutputsOf(input: unknown[]): string[] {
  return input.flatMap((item) => {
    const entry = item as { type?: unknown; output?: unknown } | null;
    return entry?.type === 'function_call_output' && typeof entry.output === 'string' ? [entry.output] : [];
  });
}

/** `true` se o texto tem — ou – fora dos valores que vieram das ferramentas do turno (dados não contam). */
export function dashOutsideToolData(text: string, toolOutputs: string[]): boolean {
  const values: string[] = [];
  for (const output of toolOutputs) {
    try { textValues(JSON.parse(output), values); } catch { values.push(output); }
  }
  const protectedValues = [...new Set(values.filter((value) => DASH.test(value)))].sort((a, b) => b.length - a.length);
  let rest = text;
  for (const value of protectedValues) rest = rest.split(value).join(' ');
  return DASH.test(rest);
}
```

- [ ] **Step 4: Rodar de novo**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-no-dash.test.ts`

Expected: 5 testes passam. **Um falha de propósito**: "backend/src/assistant e backend/src/whatsapp não têm…", com a lista de pendências, aproximadamente:

`assistant/company-selection.ts:18`, `:27`, `assistant/prompt.ts:36`, `:39`, `:42`, `assistant/tools/document-tools.ts:64`, `assistant/tools/fiscal-tools.ts:62`, `:69`, `assistant/tools/lead-operations.ts:54`, `assistant/tools/local-time.ts:46`, `assistant/tools/meeting-operations.ts:151`, `:231`, `assistant/tools/payment-operations.ts:42`, `:73`, `:96`, `assistant/tools/sale-draft-operations.ts:34`, `:64`, `:66`, `assistant/tools/sale-edit-operation.ts:39`, `assistant/tools/sale-operations.ts:61`, `assistant/tools/sale-summary.ts:20`, `assistant/tools/write-support.ts:28` a `:33`.

Essa saída é a verificação manual do critério 2. Ela fica vermelha até o fim da Task 7.

- [ ] **Step 5: Sem commit** (regra do dono). Os arquivos ficam no working tree.

### Task 2: Horários, reuniões e leads

**Files:**
- Modify: `backend/src/assistant/tools/local-time.ts:43-46`
- Modify: `backend/src/assistant/tools/meeting-operations.ts:151`, `:231`
- Modify: `backend/src/assistant/tools/lead-operations.ts:54`
- Test: `backend/tests/nero-local-time.test.ts:40`, `:46`
- Test: `backend/tests/nero-crm-tools.test.ts:148,171,246,266,281,282,308,309,371,388,441,457,631`

- [ ] **Step 1: Atualizar as expectativas (vermelhas)**

Em `backend/tests/nero-local-time.test.ts`:
- `:40`: `expect(formatWindow(start, addMinutes(start, 60), SP)).toBe('ter., 15/01/2030, 10:00 às 11:00');`
- `:46`: `expect(formatWindow(start, addMinutes(start, 90), SP)).toBe('ter., 15/01/2030, 23:30 até qua., 16/01/2030, 01:00');`

Em `backend/tests/nero-crm-tools.test.ts`, troque cada linha pelo texto abaixo, mantendo o resto da linha:
- `:148`: `expect(result.summary).toContain('1. Novo lead: Ana Prado (tel. 11977770000; e-mail ana@example.test; interesse: Consultoria; obs.: Quer proposta até sexta; origem: Nero)');`
- `:171`: `expect(result.summary).toContain('1. Novo lead: Bruno T. (tel. (11) 96666-0000; origem: Nero) · ⚠️ Já existe lead com este telefone ou e-mail: Bruno Teles');`
- `:246`: `expect(result.summary).toContain('1. Reunião com Diego Ramos (negociação: Consultoria); ter., 15/01/2041, 10:00 às 11:00; responsável: Titular; lembrete 30 min antes; link: https://meet.example.test/abc · A negociação Consultoria passará para Qualificada.');`
- `:266`: `expect(none.summary).toContain('1. Reunião com Elias Prado (sem negociação); ');`
- `:281`: `…).summary).toContain('sex., 18/01/2041, 09:00 às 09:45');`
- `:282`: `…).summary).toContain('sex., 18/01/2041, 23:30 até sáb., 19/01/2041, 01:00');`
- `:308`: `expect(result.summary).toContain('1. Novo lead: Iara Melo (e-mail iara@example.test; origem: Nero)');`
- `:309`: `expect(result.summary).toContain('2. Reunião com Iara Melo (negociação: Atendimento de Iara Melo); qui., 17/01/2041, 15:00 às 16:00; responsável: Titular; lembrete 30 min antes · A negociação Atendimento de Iara Melo passará para Qualificada.');`
- `:371`: `expect(result.summary).toContain('1. Remarcar reunião com João Pires: qui., 24/01/2041, 10:00 às 10:45 → sex., 25/01/2041, 14:00 às 14:45');`
- `:388`: `.toContain('ter., 29/01/2041, 10:00 às 11:00 → ter., 29/01/2041, 10:00 às 10:30');`
- `:441`: `expect(result.summary).toContain('1. Desmarcar reunião com Karla Reis de seg., 28/01/2041, 10:00 às 11:00 (responsável: Titular); motivo: Cliente viajou');`
- `:457`: `expect(result.summary).toContain('1. Desmarcar reunião com Nina Rocha de qua., 06/02/2041, 10:00 às 11:00 (responsável: Titular)\n');`
- `:631`: `expect(await summaryOf('remarcar_reuniao', target)).toContain('14:00 às 14:45');`

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-local-time.test.ts tests/nero-crm-tools.test.ts`
Expected: FAIL nos dois testes de `formatação` e nos 13 asserts acima (o texto recebido ainda tem `–`/`—`).

- [ ] **Step 3: Implementar**

`backend/src/assistant/tools/local-time.ts`, troque o comentário e a função das linhas 43-47 por:

```ts
/** "ter., 15/01/2030, 10:00 às 11:00"; se terminar noutro dia, "ter., 15/01/2030, 23:30 até qua., 16/01/2030, 01:00". */
export function formatWindow(start: Date, end: Date, timezone: string) {
  const a = localParts(start, timezone), b = localParts(end, timezone);
  return a.date === b.date ? `${formatDay(a.date)}, ${a.time} às ${b.time}` : `${formatDay(a.date)}, ${a.time} até ${formatDay(b.date)}, ${b.time}`;
}
```

`backend/src/assistant/tools/meeting-operations.ts:151`: troque `].join(' — ')` por `].join('; ')`.

`backend/src/assistant/tools/meeting-operations.ts:231`: troque o trecho final do `summary`

```ts
${args.motivo ? ` — motivo: ${truncate(args.motivo, 200)}` : ''}
```
por
```ts
${args.motivo ? `; motivo: ${truncate(args.motivo, 200)}` : ''}
```

`backend/src/assistant/tools/lead-operations.ts:54`: troque a linha do `summary` por

```ts
        summary: `Novo lead: ${args.nome} (${[details, 'origem: Nero'].filter(Boolean).join('; ')})${warning}`,
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-local-time.test.ts tests/nero-crm-tools.test.ts tests/nero-crm-integration.test.ts`
Expected: PASS (`Test Files  3 passed`).

- [ ] **Step 5: Sem commit.**

### Task 3: Labels e resumos de venda

**Files:**
- Create: `backend/tests/nero-texts-punctuation.test.ts`
- Modify: `backend/src/assistant/tools/sale-operations.ts:61`
- Modify: `backend/src/assistant/tools/sale-draft-operations.ts:34`, `:64`, `:66`
- Modify: `backend/src/assistant/tools/sale-edit-operation.ts:39`
- Modify: `backend/src/assistant/tools/sale-summary.ts:20`

- [ ] **Step 1: Escrever o teste (vermelho)**

`backend/tests/nero-texts-punctuation.test.ts`:

```ts
// Textos do Nero sem travessão (Spec Nero sem travessão, seções 5 e 8).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import type { ProposeResult } from '../src/assistant/actions/action.service.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { brDate, money } from '../src/assistant/nero-format.js';
import { setupNeroSales, type Fixture } from './nero-sales-fixture.js';

const DASH = /[\u2013\u2014]/;
let f: Fixture;
let nero: ReturnType<Fixture['nero']>;
let ctx: ExecutionContext;
beforeAll(async () => { f = await setupNeroSales('nero_dash'); nero = f.nero(); ctx = await f.neroContext(); }, 60_000);
afterAll(async () => { await f?.close(); });

function proposed(result: ProposeResult) {
  if (!result.ok) throw new Error(result.cause.message);
  return result;
}
const propose = async (tool: string, args: Record<string, unknown>) => proposed(await nero.actions.propose(ctx, [{ tool, args }]));
async function confirm(actionId: string) {
  const result = await nero.actions.confirm(actionId, ctx);
  if (result.status !== 'EXECUTED') throw new Error(`Confirmação não executou: ${result.status}`);
  return result.labels;
}
const item = (descricao: string | null = null) => ({ servico_id: f.service.id, quantidade: '1', valor_unitario: '1000.00', desconto: null, descricao });
const orderOf = async (saleId: string) => (await f.row(saleId)).orderCode;

describe('vendas: labels e resumos', () => {
  it('criar_venda: label "Venda N: Cliente, R$" e descrição do item depois de dois-pontos', async () => {
    const p = await propose('criar_venda', {
      cliente_id: f.customer.id, data: '2030-01-10', itens: [item('Revisão anual')],
      parcelas: [{ forma: 'PIX', valor: '1000.00', vencimento: '2030-02-10', recebida_em: null }], os: null, observacoes: null,
    });
    expect(p.summary).toContain(`Consultoria 1 × ${money('1000.00')}: Revisão anual`);
    expect(p.summary).not.toMatch(DASH);
    const [label] = await confirm(p.actionId);
    expect(label).toMatch(/^Venda \d{5}: Roberto Lima, /);
    expect(label.endsWith(money('1000.00'))).toBe(true);
  });

  it('criar_rascunho: label "Rascunho N: Cliente, R$"', async () => {
    const p = await propose('criar_rascunho', { cliente_id: f.customer.id, data: null, itens: [item()], parcelas: [], os: null, observacoes: null });
    expect(p.summary).not.toMatch(DASH);
    const [label] = await confirm(p.actionId);
    expect(label).toMatch(/^Rascunho \d{5}: Roberto Lima, /);
    expect(label.endsWith(money('1000.00'))).toBe(true);
  });

  it('confirmar_venda: resumo "Confirmar pedido N: ..." e label "Pedido N confirmado: Cliente, R$"', async () => {
    const draft = await f.draft();
    const code = await orderOf(draft.id);
    const p = await propose('confirmar_venda', { numero_pedido: code });
    expect(p.summary).toContain(`1. Confirmar pedido ${code}: Venda para Roberto Lima em 10/01/2030`);
    expect(p.summary).not.toMatch(DASH);
    expect(await confirm(p.actionId)).toEqual([`Pedido ${code} confirmado: Roberto Lima, ${money('1000.00')}`]);
  });

  it('alterar_venda: label "Pedido N alterado: Cliente, R$"', async () => {
    const draft = await f.draft();
    const code = await orderOf(draft.id);
    const p = await propose('alterar_venda', { numero_pedido: code, os: 'OS 77' });
    expect(await confirm(p.actionId)).toEqual([`Pedido ${code} alterado: Roberto Lima, ${money('1000.00')}`]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-texts-punctuation.test.ts`
Expected: FAIL nos 4 testes (os labels e resumos ainda têm `—`).

- [ ] **Step 3: Implementar**

`backend/src/assistant/tools/sale-operations.ts:61`:
```ts
        entityId: sale.id, label: `Venda ${sale.orderCode}: ${sale.customerNameSnapshot}, ${money(sale.totalAmount)}`,
```

`backend/src/assistant/tools/sale-draft-operations.ts:34`:
```ts
        entityId: sale.id, label: `Rascunho ${sale.orderCode}: ${sale.customerNameSnapshot}, ${money(sale.totalAmount)}`,
```

`backend/src/assistant/tools/sale-draft-operations.ts:64`:
```ts
        entityId: sale.id, label: `Pedido ${sale.orderCode} confirmado: ${detail.customerNameSnapshot}, ${money(detail.totalAmount)}`,
```

`backend/src/assistant/tools/sale-draft-operations.ts:66`:
```ts
        summary: `Confirmar pedido ${sale.orderCode}: ${saleLine(detail, detail.items, detail.installments)}${crm ? ` · ${crmConfirmedLine(crm)}` : ''}`,
```

`backend/src/assistant/tools/sale-edit-operation.ts:39`:
```ts
        entityId: sale.id, label: `Pedido ${sale.orderCode} alterado: ${after.customerNameSnapshot}, ${money(after.totalAmount)}`,
```

`backend/src/assistant/tools/sale-summary.ts:20`: troque só o trecho final

```ts
${description ? ` — ${shorten(description, 80)}` : ''}
```
por
```ts
${description ? `: ${shorten(description, 80)}` : ''}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-texts-punctuation.test.ts tests/nero-sales-conversation.test.ts tests/nero-sales-concurrency.test.ts`
Expected: PASS.

- [ ] **Step 5: Sem commit.**

### Task 4: Baixa, estorno, cancelamento e retrocompatibilidade

**Files:**
- Modify: `backend/src/assistant/tools/payment-operations.ts:42`, `:73`, `:96`
- Test: `backend/tests/nero-texts-punctuation.test.ts` (acrescentar)

- [ ] **Step 1: Acrescentar os testes (vermelhos)** ao fim de `backend/tests/nero-texts-punctuation.test.ts`:

```ts
describe('baixa, estorno e cancelamento', () => {
  it('baixa: "; saldo da parcela"; estorno: "; motivo:"', async () => {
    const sale = await f.confirmed({ soldOn: ctx.today });
    const receipt = await propose('baixar_recebimento', { numero_pedido: sale.orderCode, parcela: 1, valor: '400.00', forma: 'PIX', recebido_em: null, referencia: null });
    expect(receipt.summary).toContain(`1. Baixa no pedido ${sale.orderCode} (Roberto Lima), parcela 1: ${money('400.00')} via Pix em ${brDate(ctx.today)}; saldo da parcela ${money('1000.00')} → ${money('600.00')}`);
    await confirm(receipt.actionId);
    const reversal = await propose('estornar_recebimento', { numero_pedido: sale.orderCode, parcela: 1, valor: null, data: null, motivo: 'Pix devolvido' });
    expect(reversal.summary).toContain(`1. Estorno no pedido ${sale.orderCode} (Roberto Lima), parcela 1: ${money('400.00')} recebido em ${brDate(ctx.today)}; motivo: Pix devolvido`);
  });

  it('cancelamento: "(Cliente, R$); motivo:"', async () => {
    const sale = await f.confirmed();
    const p = await propose('cancelar_venda', { numero_pedido: sale.orderCode, motivo: 'Cliente desistiu' });
    expect(p.summary).toContain(`1. Cancelar pedido ${sale.orderCode} (Roberto Lima, ${money('1000.00')}); motivo: Cliente desistiu`);
  });
});

describe('retrocompatibilidade (Spec seção 8)', () => {
  it('proposta pendente com o resumo antigo, com travessão, confirma depois da mudança', async () => {
    const sale = await f.confirmed();
    const p = await propose('cancelar_venda', { numero_pedido: sale.orderCode, motivo: 'Cliente desistiu' });
    const legacy = p.summary.replace('); motivo:', ') — motivo:');
    expect(legacy).toMatch(DASH);
    await f.db.update(s.assistantActions).set({ summaryText: legacy }).where(eq(s.assistantActions.id, p.actionId));
    expect(await confirm(p.actionId)).toEqual([`Pedido ${sale.orderCode} cancelado`]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-texts-punctuation.test.ts`
Expected: FAIL em "baixa…" e "cancelamento…". O de retrocompatibilidade também falha, porque `replace` não acha `); motivo:` e `expect(legacy).toMatch(DASH)` falha. Os 4 testes da Task 3 passam.

- [ ] **Step 3: Implementar** em `backend/src/assistant/tools/payment-operations.ts`.

`:42`, troque o trecho final do `summary`

```ts
em ${brDate(receivedOn)} — saldo da parcela
```
por
```ts
em ${brDate(receivedOn)}; saldo da parcela
```

`:73`, troque

```ts
recebido em ${brDate(target.effectiveOn)} — motivo: ${args.motivo}`,
```
por
```ts
recebido em ${brDate(target.effectiveOn)}; motivo: ${args.motivo}`,
```

`:96`, troque

```ts
(${sale.customerNameSnapshot}, ${money(sale.totalAmount)}) — motivo: ${args.motivo}
```
por
```ts
(${sale.customerNameSnapshot}, ${money(sale.totalAmount)}); motivo: ${args.motivo}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-texts-punctuation.test.ts tests/nero-sales-concurrency.test.ts tests/nero-company-isolation.test.ts`
Expected: PASS.

- [ ] **Step 5: Sem commit.**

**Fim da Etapa 1:** rode `npx vitest run tests/nero-no-dash.test.ts`. Deve sobrar vermelho só o teste de arquitetura, listando `company-selection.ts`, `prompt.ts`, `document-tools.ts`, `fiscal-tools.ts` e `write-support.ts`. O Revisor aceita esse vermelho como esperado.

---

## Etapa 2

### Task 5: Lista de empresas e rótulos de anexo

**Files:**
- Modify: `backend/src/assistant/company-selection.ts:18`, `:27`
- Modify: `backend/src/assistant/tools/write-support.ts:20`, `:28-33`
- Test: `backend/tests/nero-texts-punctuation.test.ts` (acrescentar)

- [ ] **Step 1: Acrescentar os testes (vermelhos)**

No topo de `backend/tests/nero-texts-punctuation.test.ts`, junto dos imports:

```ts
import { companyQuestion, resolveWahaCompany } from '../src/assistant/company-selection.js';
import { describeFields } from '../src/assistant/tools/write-support.js';
```

No fim do arquivo:

```ts
describe('textos fixos sem banco', () => {
  const options = [
    { companyId: 'c1', companyLinkId: 'l1', tradeName: 'Alfa' },
    { companyId: 'c2', companyLinkId: 'l2', tradeName: 'Beta' },
  ];

  it('WAHA: lista "1. Empresa"; a resposta "1." ou "2" continua escolhendo', () => {
    const question = companyQuestion(options, 'TEXT');
    expect(question.body).toBe('Para qual empresa?\n\n1. Alfa\n2. Beta\n\nResponda com o número.');
    expect(resolveWahaCompany(question.snapshot ?? null, options, '1.')).toEqual(options[0]);
    expect(resolveWahaCompany(question.snapshot ?? null, options, '2')).toEqual(options[1]);
  });

  it('Meta: quando os títulos colidem, a lista numerada também usa "1. Empresa"', () => {
    const clash = [
      { companyId: 'c1', companyLinkId: 'l1', tradeName: 'Empresa de Serviços Gerais A' },
      { companyId: 'c2', companyLinkId: 'l2', tradeName: 'Empresa de Serviços Gerais B' },
    ];
    const question = companyQuestion(clash);
    expect(question.buttons).toBeUndefined();
    expect(question.body).toBe('Para qual empresa?\n\n1. Empresa de Serviços Gerais A\n2. Empresa de Serviços Gerais B\n\nResponda com o número.');
  });

  it('rótulos de anexo do Simples entre parênteses', () => {
    expect(describeFields({ simplesActivityCode: '12' })).toBe('Categoria da atividade no Simples Nacional: Construção civil (Anexo III)');
    expect(describeFields({ simplesActivityCode: '09' })).toBe('Categoria da atividade no Simples Nacional: Serviços sujeitos ao Fator R (Anexo III ou V)');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-texts-punctuation.test.ts`
Expected: FAIL nos 3 testes novos (o corpo ainda tem `1 — Alfa`; o rótulo ainda tem `— Anexo III`).

- [ ] **Step 3: Implementar**

`backend/src/assistant/company-selection.ts`, nas linhas 18 e 27 troque `` `${index + 1} — ${option.tradeName}` `` por `` `${index + 1}. ${option.tradeName}` ``.

`backend/src/assistant/tools/write-support.ts`, o comentário da linha 20 e as entradas 08-13:

```ts
/** Mesmo conteúdo das opções dos formulários de clientes e serviços (o anexo vai entre parênteses). */
```
```ts
    '08': 'Contabilidade com ISS fixo no município (Anexo III)',
    '09': 'Serviços sujeitos ao Fator R (Anexo III ou V)',
    '10': 'Transporte municipal de passageiros (Anexo III)',
    '11': 'Locação e operações sem incidência de ISS (Anexo III)',
    '12': 'Construção civil (Anexo III)',
    '13': 'Construção civil (Anexo IV)',
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-texts-punctuation.test.ts`
Expected: PASS.

- [ ] **Step 5: Sem commit.**

### Task 6: Valor vazio no fiscal e legenda do PDF

**Files:**
- Modify: `backend/src/assistant/tools/fiscal-tools.ts:62`, `:69`
- Modify: `backend/src/assistant/tools/document-tools.ts:64`
- Test: `backend/tests/nero-company-fiscal.test.ts:211`
- Test: `backend/tests/nero-company-isolation.test.ts` (novo `it` no `describe('4 a 6. troca de empresa pelo Nero completo (WAHA)')`, logo depois do caso 6)

- [ ] **Step 1: Atualizar e acrescentar os testes (vermelhos)**

`backend/tests/nero-company-fiscal.test.ts:211`:
```ts
      vigente: { vigenteDesde: '01/07/2026', iss: '3,5%', pis: 'não informado', retencaoIssSugerida: 'Sim' },
```

`backend/tests/nero-company-isolation.test.ts`, logo depois do `it('6. o PDF de relatório gerado para A fica preso a A e não aparece em B', …)`:
```ts
  it('a legenda do PDF de relatório usa parênteses, sem travessão', async () => {
    const { ctx } = await contextFor(companyA);
    const result = await runRead(ctx, 'enviar_relatorio_pdf', { tipo: 'clientes', ...period, busca: null });
    const title = result.documents?.[0]?.title ?? '';
    expect(title).toMatch(/^Relatório .+ \(.+\)$/);
    expect(title).not.toMatch(/[\u2013\u2014]/);
  });
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-company-fiscal.test.ts tests/nero-company-isolation.test.ts`
Expected: FAIL no `consultar_tributacao` (recebe `pis: '—'`) e no teste novo da legenda.

- [ ] **Step 3: Implementar**

`backend/src/assistant/tools/fiscal-tools.ts:62`:
```ts
const percent = (value: string | null) => (value === null ? 'não informado' : `${Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`);
```

`backend/src/assistant/tools/fiscal-tools.ts:69`:
```ts
    retencaoIssSugerida: row.issWithholdingSuggestion === null ? 'não informado' : row.issWithholdingSuggestion ? 'Sim' : 'Não',
```

`backend/src/assistant/tools/document-tools.ts:64`:
```ts
        documents: [{ ...uploaded, fileName: pdf.filename, title: `Relatório ${definition.label} (${period})` }],
```

- [ ] **Step 4: Rodar e ver passar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-company-fiscal.test.ts tests/nero-company-isolation.test.ts`
Expected: PASS.

- [ ] **Step 5: Sem commit.**

### Task 7: Prompt

**Files:**
- Modify: `backend/src/assistant/prompt.ts:5`, `:36`, `:39`, `:42`, `:66-67`
- Test: `backend/tests/nero-no-dash.test.ts` (acrescentar)

- [ ] **Step 1: Acrescentar o teste (vermelho)**

Em `backend/tests/nero-no-dash.test.ts`, junto dos imports:
```ts
import { buildInstructions, NERO_PROMPT_VERSION } from '../src/assistant/prompt.js';
```

No fim do arquivo. Antes de escrever, troque `2026-12-08.1` pelo valor que estiver em `prompt.ts:5` **antes** desta Task. Se a Spec B for implementada antes, esse valor terá mudado.

```ts
describe('prompt (Spec seção 6)', () => {
  const RULE = '- Nunca use travessão (— ou –). Use vírgula, dois-pontos, parênteses ou ponto. Nomes e dados que vierem das ferramentas são reproduzidos como estão.';

  it('só a regra de pontuação cita os caracteres, com enquete e com botões', () => {
    for (const confirmation of ['POLL', 'BUTTONS'] as const) {
      const text = buildInstructions({ companyName: 'Empresa A', today: '2026-12-08', companyCount: 2, canWrite: true, pendingSummary: null, confirmation });
      expect(text.split('\n').filter((line) => DASH.test(line))).toEqual([RULE]);
    }
    const readOnly = buildInstructions({ companyName: 'Empresa A', today: '2026-12-08', companyCount: 1, canWrite: false, pendingSummary: null });
    expect(readOnly.split('\n').filter((line) => DASH.test(line))).toEqual([RULE]);
  });

  it('as três regras foram reescritas sem travessão', () => {
    const text = buildInstructions({ companyName: 'Empresa A', today: '2026-12-08', companyCount: 1, canWrite: true, pendingSummary: null, confirmation: 'POLL' });
    expect(text).toContain('logo depois do resumo. O sistema trata essas respostas, nunca você.');
    expect(text).toContain('CPF/CNPJ, telefone e e-mail são opcionais: peça só se o usuário quiser informar.');
    expect(text).toContain('use a data de hoje (o resumo mostra a data para ele conferir).');
  });

  it('NERO_PROMPT_VERSION foi atualizada', () => {
    expect(NERO_PROMPT_VERSION).not.toBe('2026-12-08.1');
    expect(NERO_PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-no-dash.test.ts`
Expected: FAIL nos 3 testes do `prompt`, e o teste de arquitetura ainda lista `assistant/prompt.ts:36`, `:39`, `:42`.

- [ ] **Step 3: Implementar** em `backend/src/assistant/prompt.ts`.

`:5`: a data do dia da implementação no formato `AAAA-MM-DD.N`, sem reutilizar um valor publicado. Exemplo para 08/12/2026: `export const NERO_PROMPT_VERSION = '2026-12-08.2';`

`:36`:
```ts
        ? '- Você não confirma propostas. Só o usuário decide: tocando numa opção da enquete enviada com o resumo, ou respondendo só "sim"/"confirmar", "cancelar" ou "corrigir" logo depois do resumo. O sistema trata essas respostas, nunca você. Se ele pedir para confirmar dentro de outra frase, peça que toque em Confirmar na enquete. Nunca escreva comandos nem códigos de confirmação.'
```

`:39`:
```ts
      '- Para cadastrar cliente basta tipo (pessoa física ou jurídica) e nome; CPF/CNPJ, telefone e e-mail são opcionais: peça só se o usuário quiser informar. Para alterar, use o cliente/serviço encontrado na busca e mande só os campos que mudam.',
```

`:42`:
```ts
      '- Vendas: para lançar uma venda você precisa de cliente, serviço, valor, data da venda e como foi ou será pago (forma de pagamento; se já recebeu, a data; se vai vencer, o vencimento). Se o usuário disser "hoje" ou não disser a data de uma venda que acabou de fazer, use a data de hoje (o resumo mostra a data para ele conferir). Se o usuário pedir para lançar uma venda sem dizer a forma de pagamento, pergunte: "Quer que eu deixe a venda em rascunho ou vai me informar a forma de pagamento?".',
```

Em "Linguagem", logo depois de `'- Português do Brasil, tom cordial de secretário, frases curtas, sem jargão técnico.',` (`:67`), acrescente a linha abaixo. Use os **escapes**, não os caracteres: assim o arquivo-fonte passa no teste de arquitetura e no grep do critério 1, e o modelo recebe os caracteres.

```ts
    '- Nunca use travessão (\u2014 ou \u2013). Use vírgula, dois-pontos, parênteses ou ponto. Nomes e dados que vierem das ferramentas são reproduzidos como estão.',
```

- [ ] **Step 4: Rodar e ver passar (o teste de arquitetura fica verde)**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-no-dash.test.ts tests/nero-crm-tools.test.ts tests/nero-company-fiscal.test.ts tests/nero-users.test.ts`
Expected: PASS em todos, inclusive "backend/src/assistant e backend/src/whatsapp não têm — nem – fora de comentários".

- [ ] **Step 5: Sem commit.**

---

## Etapa 3

### Task 8: Avaliações ao vivo

**Files:**
- Modify: `backend/tests/nero-crm-eval.live.test.ts`
- Modify: `backend/tests/nero-sales-eval.live.test.ts`
- Modify: `backend/tests/nero-company-fiscal-eval.live.test.ts`
- Modify: `backend/tests/nero-users-eval.live.test.ts`

- [ ] **Step 1: Ligar a checagem nos quatro arquivos**

Em cada arquivo:

(a) Acrescente o import:
```ts
import { dashOutsideToolData, toolOutputsOf } from './nero-eval-dash.js';
```

(b) Na classe `ObservedModel`, acrescente o campo e a primeira linha do `respond`:
```ts
  /** Saídas de ferramenta da última chamada (a entrada traz todas as do turno). */
  toolOutputs: string[] = [];
  override async respond(request: ModelRequest) {
    this.toolOutputs = toolOutputsOf(request.input);
    try {
      // … corpo atual, sem mudança
```

(c) Em `ask()`, logo depois da linha que monta o texto (`const userText = …` em crm/sales, `const reply = …` em company-fiscal/users), acrescente:
```ts
  if (outcome.kind === 'REPLY') expect(dashOutsideToolData(outcome.text, model.toolOutputs), `${scenario}: travessão na resposta do Nero`).toBe(false);
```

- [ ] **Step 2: Cenário "Ateliê Sol" em `backend/tests/nero-sales-eval.live.test.ts`**

Dentro do `describe.skipIf(!live)('Nero com modelo real: vendas', …)`, como último `it`:
```ts
  it('nome de cliente com travessão é dado: aparece, e o Nero não escreve travessão próprio', async () => {
    await f.db.insert(s.customers).values({ companyId: f.seed.companyId, name: 'Ateliê Sol — Centro' });
    const r = await ask('cliente com travessão no nome', 'procure o cliente Ateliê Sol');
    expect(r.kind).toBe('REPLY');
    expect(r.text).toContain('Ateliê Sol');
  });
```

- [ ] **Step 3: Typecheck e conferir que sem a variável as avaliações são puladas**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run backend:typecheck`
Expected: sai sem erros (código 0).

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-crm-eval.live.test.ts tests/nero-sales-eval.live.test.ts tests/nero-company-fiscal-eval.live.test.ts tests/nero-users-eval.live.test.ts`
Expected: os 4 arquivos com todos os testes `skipped`, nenhum `failed`.

- [ ] **Step 4 (OPCIONAL, só com o aval do Pedro, porque custa OpenAI): rodar ao vivo**

Pré-requisito: `OPENAI_API_KEY` no `.env` da raiz.

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && NERO_LIVE_EVAL=1 NILO_ENABLED=true npx vitest run tests/nero-crm-eval.live.test.ts tests/nero-sales-eval.live.test.ts tests/nero-company-fiscal-eval.live.test.ts tests/nero-users-eval.live.test.ts`

Expected: PASS, sem nenhuma falha `travessão na resposta do Nero`, e o cenário Ateliê Sol passa. Se a falha de travessão se repetir, **não** corrija com higienização: relate ao Arquiteto, porque é a condição da Spec para reabrir a decisão k.

- [ ] **Step 5: Sem commit.**

### Task 9: Verificação final contra a Spec

- [ ] **Step 1: Grep do critério 1**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && LC_ALL=C.UTF-8 grep -rnP "[\x{2013}\x{2014}]" backend/src/assistant backend/src/whatsapp --include=*.ts | grep -vP "^\S+:\d+:\s*(//|\*|/\*)"`
Expected: nenhuma saída.

- [ ] **Step 2: Itens que não podem mudar (critério 7)**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && git diff --stat -- backend/src/reports/reports-pdf.ts && LC_ALL=C.UTF-8 grep -c "→" backend/src/assistant/tools/sale-summary.ts && LC_ALL=C.UTF-8 grep -n "− " backend/src/assistant/tools/sale-summary.ts`
Expected: `git diff --stat` sem saída (o arquivo não mudou); o `grep -c` devolve um número maior que zero; o último grep mostra as linhas `:79` e `:94` com `−`.

- [ ] **Step 3: Typecheck**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run backend:typecheck`
Expected: código 0.

- [ ] **Step 4: Suíte do backend**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run backend:test`
Expected: todos os testes passam e os `*.live.test.ts` aparecem como `skipped`. Uma falha em arquivo fora deste Plan, ligada às alterações de outra frente no working tree, é relatada com arquivo e mensagem, sem correção.

- [ ] **Step 5: Relatório para a revisão final integrada**

Liste:
- arquivos alterados (`git status --short`), separando os deste Plan dos que já estavam alterados antes;
- saída dos Steps 1 a 4;
- se o Step 4 da Task 8 foi rodado ou não.

Sem commit.

---

## Autorrevisão contra a Spec

**Cobertura:**

| Spec | Task |
|---|---|
| 2.1 e seção 5 (textos fixos) | 2, 3, 4, 5, 6 |
| `local-time.ts` e as reuniões ligadas a ele | 2 |
| 2.2 e seção 6 (prompt e versão) | 7 |
| 2.3 e seção 7 (teste de arquitetura) | 1, fica verde na 7 |
| 2.4 e seção 7 (helper, quatro avaliações, Ateliê Sol) | 1, 8 |
| 2.5 e seção 10 (testes afetados; `form-schemas.test.ts` não muda) | 2, 3, 4, 5, 6 |

- **Decisões:** D1 (sem higienização, nada em `src` além de texto) e D2 (pontuação por papel) estão aplicadas nas Tasks 2 a 6. D3 (`não informado`), Task 6. D4 (`1. Empresa`, com `1.` aceito), Task 5. D5 (parênteses no anexo, comentário ajustado), Task 5. D6 (comentários ignorados), Task 1.
- **Seção 8 (retrocompatibilidade):** coberta pela Task 4. O `confirmationKey` não muda; o `summaryHash` não é tocado; o `lastSpeechIs` não é alterado, e a proposta com o resumo antigo confirma.
- **Critérios de aceite:**
  - 1: Task 9 Step 1.
  - 2: Task 1, com o controle e a lista vermelha inicial.
  - 3: Tasks 2 a 6.
  - 4: Task 7.
  - 5: Task 4.
  - 6: Task 8 Step 4 (opcional, com aval).
  - 7: Task 9 Step 2.
  - 8: Task 9 Steps 3 e 4; não há migration; não há script de lint no backend.
- **Fora do escopo** (PDFs, `→`, `−`, rótulos do site), respeitado: nenhuma Task toca `reports-pdf.ts` nem o frontend.
- **Placeholders:** nenhum. O único valor que depende da execução é a nova `NERO_PROMPT_VERSION`, com regra explícita na Task 7.
- **Consistência de nomes:** `dashOutsideToolData`, `toolOutputsOf` e `ObservedModel.toolOutputs` são iguais nas Tasks 1 e 8; `propose`, `confirm`, `item` e `orderOf` são definidos na Task 3 e reutilizados nas Tasks 4 e 5 (mesmo arquivo).

## Observações para a implementação

- **Dois-pontos seguidos no resumo de confirmação:** com D2, "Confirmar pedido 00012: Venda para Roberto Lima em 10/01/2030: Consultoria 1 × R$ 1.000,00: Revisão anual" fica com três dois-pontos. Se o Pedro achar pesado, a troca na descrição do item é `(descrição)` em vez de `: descrição` (muda uma linha da Spec).
- **Testes marcados como temporários:** `nero-sales-concurrency.test.ts` e `nero-sales-eval.live.test.ts` têm o cabeçalho "TEMPORÁRIO… Apagar na Task 5.5" de um Plan anterior. Este Plan só usa o primeiro como regressão e acrescenta o cenário Ateliê Sol ao segundo. Se esses arquivos forem apagados depois, o cenário precisa migrar para outra avaliação ao vivo.
- **Trabalho paralelo no working tree (08/12):** há alterações não commitadas que parecem ser a implementação do Plan B (propostas e formulários): `tools/index.ts`, `assistant.module.ts`, `nero-company-isolation.test.ts`, `nero-sales-fixture.ts`, `nero-crm-fixture.ts`, `helpers/nero-test-kit.ts`, `nero-proposal-tools.test.ts`. Este Plan toca `nero-company-isolation.test.ts` (Task 6) e usa `nero-sales-fixture.ts`. Confirmar com o Pedro antes de implementar em paralelo, e rodar o teste de arquitetura depois que o Plan B terminar.
