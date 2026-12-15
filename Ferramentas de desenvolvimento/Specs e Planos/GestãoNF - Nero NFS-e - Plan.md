# GestãoNF - Nero NFS-e - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec:** [[GestãoNF - Nero NFS-e - Spec]] (aprovada pelo Pedro em 08/12/2026).

**Goal:** O Nero, no WhatsApp, emite, corrige (por substituição) e cancela NFS-e com uma confirmação, avisa sozinho o desfecho da SEFIN (com o PDF na autorização) e envia sob pedido o PDF e o XML da nota de um pedido, reaproveitando os núcleos fiscais do site.

**Architecture:** Os serviços fiscais ganham núcleos `*InTx` (emissão, prévia, cancelamento e abertura da substituição) que rodam dentro da transação do lote do Nero; os métodos públicos do site passam a chamá-los sem mudar o comportamento. O Nero ganha três operações WRITE (`emitir_nfse`, `corrigir_nfse`, `cancelar_nfse`), uma leitura (`enviar_nota`), regras puras de composição do lote e da pergunta da proposta, e uma tabela de acompanhamento (`nero_nfse_followups`) gravada no commit da confirmação e lida por um varredor no worker, que monta o aviso com texto fixo e enfileira pela saída WhatsApp existente.

**Tech Stack:** NestJS + Fastify, Drizzle ORM (PostgreSQL), Vitest com banco real isolado, WAHA (WhatsApp), `fflate` (ZIP), gerador DANFSe existente (`nfse-pdf.ts`).

---

## Regras de execução (valem para todas as tasks)

- **Sem commit.** Onde a skill pede "Commit", este Plan diz "Não commitar": deixe tudo no working tree. Nunca use `git stash`, `git restore`, `git reset` ou `git checkout -- <arquivo>`.
- **Outra frente no working tree:** `backend/src/fiscal/nfse-environments.ts`, `nfse-contract.ts`, `nfse-event-contract.ts`, `backend/src/fiscal/contracts/**`, `docs/operations/nfse-producao.md`, `backend/tests/nfse-fixtures.ts` e `backend/tests/nfse-production.test.ts` já têm mudanças não commitadas da frente "NFS-e produção" (PRODUCTION provisório). Não reverta nada nesses arquivos. Nos dois arquivos de teste, só **acrescente** o que este Plan pede. Não edite os outros.
- **Testes do backend:** sempre a partir de `backend`, um arquivo por vez:
  `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/<arquivo>`
  (o `npm test -w @gestaonf/api` é instável nesta máquina). Para um caso só, acrescente `-t "<trecho do nome>"`.
- **Typecheck:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run typecheck -w @gestaonf/api`.
- **Migration:** gerar com `npm run db:generate -w @gestaonf/database -- --name nero_nfse_followups` e conferir com `npm run db:check -w @gestaonf/database`. **Não aplicar no banco de dev** (nem `npm run dev` no backend, cujo `predev` migra). Os testes usam bancos isolados.
- **Textos sem travessão** (nem U+2014 nem U+2013). Conferência: `LC_ALL=C.UTF-8 grep -nP "\x{2013}|\x{2014}" <arquivos>` deve voltar vazio.
- **Testes permanentes:** os do núcleo fiscal em `backend/tests/nfse-production.test.ts` (exceção D9 da Spec de Produção); os do Nero em `backend/tests/nero-nfse-*.test.ts`; o da migration em `backend/tests/nero-nfse-followups-migration.test.ts`.
- **Roteiro manual e live (L1 a L4):** executados pelo Pedro (Task 24). O Implementador não roda live.
- **RN33:** nenhum `logger`, `memory` ou `output` de ferramenta leva CPF/CNPJ, nome ou justificativa. O resumo da proposta mostra o tomador, como o site.

## Estado do código conferido em 08/12/2026 (o que mudou desde a Spec)

- **Configurações já está no núcleo** (commit 2d34534): `requestCancellation` (nfse-document-actions.service.ts:37-73) recebe `input.cancelSale`, confere o retrato da chave `cancelSaleOnNfseCancel` dentro da transação (`SALE_CANCEL_SETTING_CHANGED`) e, com a chave ligada, exige `sales.delete` e `finance.reverse` (`NFSE_CANCEL_SALE_PERMISSION_REQUIRED`). A RN13 e a 17.2 deixam de ser condicionais (Task 13 e "Ajustes de requisito" no fim).
- Linhas atuais: `requestCancellation` l.37, `openSubstitution` l.75, `discardSubstitution` l.100 (D30 na l.110-114), `lockDocument` l.149; `NfseIssuanceService.emit` l.28-86 (checagens l.29-50, transação l.51-85).
- `NERO_PROMPT_VERSION` já está em `'2026-12-08.6'` (não `.5`). A nova versão precisa ser maior que a vigente na implementação.
- A pasta `backend/src/assistant/fiscal/` não existe: a Task 21 a cria.
- Última migration: `0074_simples_total_tax.sql`. A nova é a 0075 (conferir de novo na Task 8).
- `ActionService.confirm` já devolve `{ status: 'EXECUTED', labels }` comparado com `toEqual` em 7 testes existentes; por isso `followups` só aparece quando verdadeiro (Task 14).
- **Confirmação por texto no WAHA (outra frente, não commitada):** `action-summary.ts`, `action.service.ts`, `waha-action-command.ts`, `execution-context.ts`, `nilo.service.ts`, `waha-delivery.service.ts`, `whatsapp-outbound.service.ts`, `waha-webhook.ts`, `decision-classifier.ts` (novo) e `tests/nero-text-confirmation.test.ts` (novo) trocam a enquete pela resposta escrita: `ConfirmationStyle = 'BUTTONS' | 'TEXT'`, `ctx.confirmation = 'TEXT'` no WAHA, o resumo abre com `Posso gravar na *Empresa*?` e fecha com `Responda *sim* para gravar ou me diga o que mudar.`; `WAHA_PROPOSAL_POLL`, `pollOptionVerb`, `enqueuePoll` e `byPoll` deixaram de existir e a entrega cancela saída POLL (`POLL_DISCONTINUED`). **Este Plan parte desse estado:** a pergunta da RN20 vira a primeira linha do resumo (Task 9), sem enquete, sem pergunta gravada na ação e sem mudança no `holdPending`. Nesses arquivos, altere só os trechos indicados. Se a outra frente for descartada antes da implementação, pare e acione o Arquiteto.

## Mapa de arquivos

**Fiscal**

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/common/derived-key.ts` (novo) | `derivedKey(seed)`: UUID determinístico (o método de `operationKey`), usado na chave da prévia |
| `backend/src/fiscal/nfse-fiscal-content.ts` (novo) | `canonicalJson` e `fiscalContent`: regra única do "conteúdo fiscal igual" |
| `backend/src/fiscal/nfse-preview.service.ts` | `createInTx`, `getInTx`; `emissionIssues` recebe o executor |
| `backend/src/fiscal/nfse-issuance.service.ts` | `assertPreviewEmittable`, `reserveInTx`, `emitInTx`; `emit` passa a usá-los |
| `backend/src/fiscal/nfse-document-actions.service.ts` | `requestCancellationInTx`, `openSubstitutionInTx`; usa `fiscalContent` do arquivo novo |
| `backend/src/fiscal/nfse-sale-notes.ts` (novo) | `saleNoteFiles` (RN29) e `emissionDocuments`: quais notas e XMLs entregar |
| `backend/src/fiscal/fiscal.module.ts` | Exporta `NfsePreviewService`, `NfseIssuanceService`, `NfseDocumentActionsService` |

**Nero**

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/assistant/nfse-texts.ts` (novo) | Textos M1 a M13d, rótulos de motivo e de ambiente, montagem dos avisos (puras) |
| `backend/src/assistant/tools/nfse-batch.ts` (novo) | RN15 a RN18 e `proposalQuestion` (RN20), puras |
| `backend/src/assistant/tools/nfse-operations.ts` (novo) | `emitir_nfse`, `corrigir_nfse`, `cancelar_nfse` |
| `backend/src/assistant/tools/nfse-tools.ts` (novo) | `enviar_nota` |
| `backend/src/assistant/fiscal/nfse-followup.service.ts` (novo) | Varredura, decisão, PDF, envio, histórico e encerramento |
| `backend/src/assistant/tools/types.ts` | `OperationResult.fiscal`, `OperationOptions.actionId`, `ReadTool.documentCost` |
| `backend/src/assistant/execution-context.ts` | `replyTo?: { inboxEventId }` |
| `backend/src/assistant/actions/action.service.ts` | Regras do lote, RN18, pergunta no resumo, `followups`, `actionId` nas opções |
| `backend/src/assistant/actions/action-summary.ts` | `PROPOSAL_QUESTIONS` e a pergunta na primeira linha do resumo (RN20) |
| `backend/src/assistant/nilo.service.ts` | `replyTo` na confirmação WAHA; linha extra da confirmação |
| `backend/src/assistant/agent-orchestrator.service.ts` | Limite de documentos por `documentCost` |
| `backend/src/assistant/tools/sales-tools.ts` | Bloco `notaFiscal` em `consultar_venda` |
| `backend/src/assistant/tools/index.ts` | `ReadServices` com os serviços fiscais; registro das 4 ferramentas |
| `backend/src/assistant/assistant.module.ts` | Injeta os serviços fiscais; provê e exporta `NeroNfseFollowupService` |
| `backend/src/assistant/nero-retention.service.ts` | Apaga acompanhamentos encerrados há mais de 30 dias |
| `backend/src/assistant/prompt.ts` | Bloco "Notas fiscais", ajustes 16.2, nova versão |
| `backend/src/support/help/nero-whatsapp.md` | Ajuda 16.3 |

**WhatsApp, worker e banco**

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/whatsapp/whatsapp-outbound.service.ts` | `application/xml` na lista fechada |
| `backend/src/jobs/nero-nfse-followup-worker.service.ts` (novo) | Tick de 5 s do varredor |
| `backend/src/jobs/worker.module.ts` | Registra o worker |
| `backend/database/src/schema.ts` | Tabela `neroNfseFollowups` |
| `backend/database/drizzle/0075_nero_nfse_followups.sql` (gerada) | Migration |

**Testes**

| Arquivo | Cobertura |
|---|---|
| `backend/tests/nfse-production.test.ts` (acrescentar) | T1, núcleos InTx, `nfse-sale-notes`, ajuste da migração 0069 |
| `backend/tests/nero-nfse-followups-migration.test.ts` (novo) | Constraints da 0075 |
| `backend/tests/helpers/nero-nfse-kit.ts` (novo) | Canal WAHA real, serviços fiscais reais, registro com as ferramentas do Plan |
| `backend/tests/nero-nfse-rules.test.ts` (novo) | Funções puras: chaves, lote, pergunta, textos, decisão do varredor |
| `backend/tests/nero-nfse-operations.test.ts` (novo) | T2, T3, T4, T5, T7, T11, T12 |
| `backend/tests/nero-nfse-confirmation.test.ts` (novo) | T6 (pergunta no resumo, `replyTo`) e linha extra da confirmação |
| `backend/tests/nero-nfse-files.test.ts` (novo) | T9, T10 e `documentCost` |
| `backend/tests/nero-nfse-followup.test.ts` (novo) | T8 e retenção |
| `backend/tests/nero-company-fiscal.test.ts` (ajuste) | Versão do prompt |

## Etapas (para o Implementador e o Revisor)

| Etapa | Tasks | Entrega verificável | Risco |
|---|---|---|---|
| 1. Núcleos fiscais | 1 a 7 | Site idêntico (T1 verde antes e depois), `emitInTx`, InTx de cancelamento e substituição, `nfse-sale-notes` | Alto: muda o caminho da emissão real |
| 2. Banco e contratos | 8 a 10 | Migration 0075, tipos, textos e regras puras | Médio |
| 3. Operações e lote | 10A e 11 a 16 | `emitir_nfse`, `corrigir_nfse`, `cancelar_nfse`, regras no `ActionService`, registro; T2 a T5, T7, T11, T12 | Alto: nota real e concorrência |
| 4. Saída e confirmação | 17 e 18 | XML na saída, `replyTo`, linha extra (T6) | Médio |
| 5. Arquivos sob pedido | 19 e 20 | `enviar_nota`, `documentCost`, bloco `notaFiscal` (T9, T10) | Médio |
| 6. Acompanhamento | 21, 21A e 22 | Varredor, worker, retenção (T8) | Alto: mensagens duplicadas ou fora de ordem |
| 7. Prompt e fechamento | 23 e 24 | Prompt, ajuda, versão, verificação final; roteiro e live pelo Pedro | Baixo |

O Revisor aprova cada etapa antes da seguinte. A Etapa 1 só fecha com a suíte fiscal inteira verde (Task 7).

---

# Etapa 1. Núcleos fiscais

### Task 1: Caracterização do site antes das extrações (T1)

Fixa o comportamento atual de `create` (prévia), `emit`, `requestCancellation`, `openSubstitution` e `discardSubstitution`. Os testes passam **antes** de qualquer mudança e continuam passando depois de cada task da Etapa 1.

**Files:**
- Modify (acrescentar no fim): `backend/tests/nfse-production.test.ts`

- [ ] **Step 1: Escrever os testes**

Acrescente no fim do arquivo. Confira os imports do topo (`createWorld`, `createConfirmedSale`, `fiscalServices`, `emitAndAuthorize`, `sefinStub`, `s`, `eq`, `sql`, `randomUUID`) e acrescente só os que faltarem.

```ts
describe('caracterização dos núcleos InTx (Spec Nero NFS-e T1)', () => {
  const refusal = (promise: Promise<unknown>) => promise.then(() => null, (error: { getStatus?: () => number; getResponse?: () => unknown }) =>
    ({ status: error.getStatus?.(), body: error.getResponse?.() }));

  it('create: mesma chave devolve a mesma prévia; outra entrada com a mesma chave é recusada', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    const key = randomUUID();
    const first = await services.previews.create(world.company, world.owner, sale.id, key, {});
    expect((await services.previews.create(world.company, world.owner, sale.id, key, {})).id).toBe(first.id);
    expect(first).toMatchObject({ canEmit: true, stale: false, environment: 'HOMOLOGATION' });
    expect(await refusal(services.previews.create(world.company, world.owner, sale.id, key, { competence: '2026-11-01' })))
      .toMatchObject({ status: 409, body: { message: 'Chave de prévia já usada com outros dados.' } });
  });

  it('emit: idempotente pela chave; chave com outra prévia; venda em andamento; prévia vencida', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    const preview = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    const key = randomUUID();
    const emission = await services.issuance.emit(world.company, world.owner, sale.id, preview.id, key);
    expect(emission).toMatchObject({ kind: 'ISSUE', environment: 'HOMOLOGATION', status: 'PROCESSING' });
    expect((await services.issuance.emit(world.company, world.owner, sale.id, preview.id, key)).id).toBe(emission.id);
    const other = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    expect(await refusal(services.issuance.emit(world.company, world.owner, sale.id, other.id, key)))
      .toMatchObject({ status: 409, body: { message: 'Esta chave de emissão foi usada com outros dados.' } });
    expect(await refusal(services.issuance.emit(world.company, world.owner, sale.id, other.id, randomUUID())))
      .toMatchObject({ status: 409, body: { code: 'NFSE_IN_PROGRESS' } });
    await db.update(s.nfseDps).set({ status: 'AUTHORIZED' }).where(eq(s.nfseDps.emissionId, emission.id));
    const second = await createConfirmedSale(db, world);
    const old = await services.previews.create(world.company, world.owner, second.id, randomUUID(), {});
    const past = new Date(Date.now() - 6 * 60000).toISOString();
    await db.execute(sql`UPDATE nfse_previews SET snapshot = jsonb_set(snapshot, '{generatedAt}', to_jsonb(${past}::text)) WHERE id = ${old.id}`);
    expect(await refusal(services.issuance.emit(world.company, world.owner, second.id, old.id, randomUUID())))
      .toMatchObject({ status: 409, body: { message: 'A prévia expirou. Atualize os dados antes de emitir.' } });
  });

  it('emit: pendência da prévia vira NFSE_NOT_READY com a mensagem do domínio', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    await db.update(s.customers).set({ taxId: null }).where(eq(s.customers.id, world.customer.id));
    const preview = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    expect(await refusal(services.issuance.emit(world.company, world.owner, sale.id, preview.id, randomUUID())))
      .toMatchObject({ status: 422, body: { code: 'NFSE_NOT_READY', message: expect.stringContaining('Informe CPF/CNPJ válido de um cliente brasileiro.') } });
  });

  it('requestCancellation: retrato da chave, idempotência, chave com outros dados e pedido em andamento', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world, sefinStub([]));
    const { document } = await emitAndAuthorize(services, world, sale.id);
    const key = randomUUID();
    const input = { reasonCode: '1' as const, reasonText: 'Erro de digitação no valor', cancelSale: false };
    expect(await refusal(services.actions.requestCancellation(world.company, world.owner, document.id, randomUUID(), { ...input, cancelSale: true })))
      .toMatchObject({ status: 409, body: { code: 'SALE_CANCEL_SETTING_CHANGED' } });
    const event = await services.actions.requestCancellation(world.company, world.owner, document.id, key, input);
    expect(event).toMatchObject({ status: 'PENDING', reasonCode: '1', cancelSale: false });
    expect((await services.actions.requestCancellation(world.company, world.owner, document.id, key, input)).id).toBe(event.id);
    expect(await refusal(services.actions.requestCancellation(world.company, world.owner, document.id, key, { ...input, reasonText: 'Outro texto de motivo' })))
      .toMatchObject({ status: 409, body: { message: 'Esta chave foi usada com outros dados de cancelamento.' } });
    expect(await refusal(services.actions.requestCancellation(world.company, world.owner, document.id, randomUUID(), input)))
      .toMatchObject({ status: 409, body: { code: 'NFSE_IN_PROGRESS' } });
  });

  it('openSubstitution e discardSubstitution: abre, recusa a segunda abertura, desiste e recusa desistir de novo', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world, sefinStub([]));
    const { document } = await emitAndAuthorize(services, world, sale.id);
    expect(await services.actions.openSubstitution(world.company, world.owner, document.id, { reasonCode: '99', reasonText: ' Descrição do serviço errada ' }))
      .toMatchObject({ documentId: document.id, reasonCode: '99', reasonText: 'Descrição do serviço errada' });
    expect(await refusal(services.actions.openSubstitution(world.company, world.owner, document.id, { reasonCode: '01' })))
      .toMatchObject({ status: 409, body: { code: 'SUBSTITUTION_ALREADY_OPEN' } });
    await services.actions.discardSubstitution(world.company, world.owner, document.id);
    const [row] = await db.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.id, document.id));
    expect(row.substitutionReasonCode).toBeNull();
    expect(await refusal(services.actions.discardSubstitution(world.company, world.owner, document.id)))
      .toMatchObject({ status: 409, body: { code: 'SUBSTITUTION_NOT_OPEN' } });
  });
});
```

- [ ] **Step 2: Rodar no código atual**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "caracterização dos núcleos InTx"`
Expected: PASS (5 testes). É caracterização: se algum falhar agora, a expectativa é que está errada. Ajuste o teste ao comportamento atual, sem mexer em código de produção, e registre o ajuste no relatório da etapa.

- [ ] **Step 3: Não commitar.**

### Task 2: `derivedKey` e `nfse-fiscal-content.ts`

**Files:**
- Create: `backend/src/common/derived-key.ts`
- Create: `backend/src/fiscal/nfse-fiscal-content.ts`
- Modify: `backend/src/assistant/actions/action.service.ts:39-43` (`operationKey`)
- Modify: `backend/src/fiscal/nfse-document-actions.service.ts:17-22` e `:110-114`
- Test: `backend/tests/nero-nfse-rules.test.ts` (novo)

- [ ] **Step 1: Teste que falha**

Crie `backend/tests/nero-nfse-rules.test.ts`:

```ts
// Regras puras do Nero NFS-e (Spec Nero NFS-e D14, D15, D22, RN15 a RN20 e seção 9).
import { describe, expect, it } from 'vitest';
import { operationKey } from '../src/assistant/actions/action.service.js';
import { derivedKey } from '../src/common/derived-key.js';
import { canonicalJson, fiscalContent } from '../src/fiscal/nfse-fiscal-content.js';
import type { NfseSnapshot } from '../src/fiscal/nfse.types.js';

describe('chaves determinísticas', () => {
  it('operationKey continua igual e derivedKey usa o mesmo método', () => {
    expect(operationKey('a1', 0)).toBe(derivedKey('a1:0'));
    expect(derivedKey('x')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(derivedKey('x')).toBe(derivedKey('x'));
    expect(derivedKey('x:preview')).not.toBe(derivedKey('x'));
  });
});

describe('conteúdo fiscal (D14, Spec Alíquota D30)', () => {
  const group = { key: 'k1', competence: '2026-12-01', totalAmount: '100.00', items: [{ id: 'i1', name: 'Consultoria', totalAmount: '100.00' }] };
  const snapshot = (over: Record<string, unknown> = {}) => ({ groups: [group], customer: { name: 'Cliente', taxId: '52998224725' }, issuer: { name: 'Empresa' },
    simplesOption: '2', specialTaxRegime: '0', ...over }) as unknown as NfseSnapshot;
  it('ignora a ordem das chaves, valores indefinidos, a chave técnica do grupo e o id dos itens', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 3, c: undefined }] })).toBe('{"a":[2,{"d":3}],"b":1}');
    expect(fiscalContent(snapshot({ groups: [{ ...group, key: 'k2', items: [{ ...group.items[0], id: 'i9' }] }] }))).toBe(fiscalContent(snapshot()));
  });
  it('muda quando muda o tomador', () => {
    expect(fiscalContent(snapshot({ customer: { name: 'Outro', taxId: '11144477735' } }))).not.toBe(fiscalContent(snapshot()));
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-rules.test.ts`
Expected: FAIL (módulos `derived-key` e `nfse-fiscal-content` inexistentes).

- [ ] **Step 3: Implementar**

`backend/src/common/derived-key.ts`:

```ts
import { createHash } from 'node:crypto';

/** UUID determinístico a partir de uma semente (sha256), no formato de `operationKey` do Nero. Chave idempotente derivada de outra. */
export function derivedKey(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
```

Em `action.service.ts`, `operationKey` passa a delegar (a saída é idêntica; `createHash` continua importado porque `summaryHash` usa):

```ts
import { derivedKey } from '../../common/derived-key.js';

/** UUID determinístico por ação e operação: chave de idempotência para os serviços de domínio. */
export function operationKey(actionId: string, index: number) {
  return derivedKey(`${actionId}:${index}`);
}
```

`backend/src/fiscal/nfse-fiscal-content.ts`:

```ts
import type { NfseSnapshot } from './nfse.types.js';

/** JSON with sorted keys: PostgreSQL's jsonb does not preserve key order, so stored and freshly built snapshots must be compared canonically. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

/**
 * Conteúdo que vai para a nota: regra única para decidir se duas versões são a mesma nota (Spec Alíquota D30; Spec Nero NFS-e D14).
 * Editar a venda recria os itens, então o id do item fica fora; `group.key` é hash técnico e também fica fora.
 */
export function fiscalContent(snapshot: NfseSnapshot): string {
  return canonicalJson([snapshot.groups.map(({ key: _key, ...group }) => ({ ...group, items: group.items.map(({ id: _id, ...item }) => item) })),
    snapshot.customer, snapshot.issuer, snapshot.simplesOption, snapshot.specialTaxRegime]);
}
```

Em `nfse-document-actions.service.ts`:
1. Apague a função `canonicalJson` (l.17-22) e acrescente `import { fiscalContent } from './nfse-fiscal-content.js';`.
2. Em `discardSubstitution`, troque as l.110-114 (os dois comentários, a `const fiscalContent = ...` e a `const same = ...`) por:

```ts
        // Editar a venda recria os itens e a 0074 mudou a forma de group.key: a regra única compara só o conteúdo fiscal (Spec Alíquota D30).
        const same = fiscalContent(current) === fiscalContent(original);
```

O import `NfseSnapshot` continua em uso (`lockDocument`).

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-rules.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "D30|caracterização"`
Expected: PASS.

- [ ] **Step 5: Não commitar.**

### Task 3: Prévia dentro da transação (`createInTx`, `getInTx`, `emissionIssues(db)`)

**Files:**
- Modify: `backend/src/fiscal/nfse-preview.service.ts:159-200`
- Test: `backend/tests/nfse-production.test.ts` (acrescentar)

- [ ] **Step 1: Teste que falha**

Acrescente no fim de `nfse-production.test.ts` (o `withRollback` é usado também nas Tasks 4 a 6; `seedEmission` já é exportado pela fixture):

```ts
/** Roda o trabalho numa transação que sempre é revertida e devolve o resultado (falhas de expectativa dentro dela sobem normalmente). */
class Rollback extends Error {}
async function withRollback<T>(work: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>): Promise<T> {
  let result!: T;
  await db.transaction(async tx => { result = await work(tx); throw new Rollback(); }).catch(error => { if (!(error instanceof Rollback)) throw error; });
  return result;
}

describe('prévia na transação do chamador (Spec Nero NFS-e D12)', () => {
  it('createInTx grava na transação, é idempotente pela chave e some no rollback', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    const key = randomUUID();
    const ids = await withRollback(async tx => {
      const preview = await services.previews.createInTx(tx, world.company, world.owner, sale.id, key, {});
      expect(preview).toMatchObject({ canEmit: true, saleId: sale.id, environment: 'HOMOLOGATION' });
      const again = await services.previews.createInTx(tx, world.company, world.owner, sale.id, key, {});
      return [preview.id, again.id];
    });
    expect(ids[1]).toBe(ids[0]);
    expect(await db.select().from(s.nfsePreviews).where(eq(s.nfsePreviews.requestKey, key))).toHaveLength(0);
  });

  it('emissionIssues lê a trava com o executor recebido', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    const preview = await services.previews.create(world.company, world.owner, sale.id, randomUUID(), {});
    const codes = await withRollback(async tx => {
      await seedEmission(tx as never, world, sale, { dpsStatus: 'UNKNOWN', number: 7 });
      return {
        inside: (await services.previews.emissionIssues(world.company, preview, tx)).map(issue => issue.code),
        outside: (await services.previews.emissionIssues(world.company, preview)).map(issue => issue.code),
      };
    });
    expect(codes.inside).toContain('NFSE_COMPANY_LOCKED');
    expect(codes.outside).not.toContain('NFSE_COMPANY_LOCKED');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "prévia na transação"`
Expected: FAIL (`createInTx is not a function`; o segundo teste falha porque `emissionIssues` ignora o terceiro argumento).

- [ ] **Step 3: Implementar**

Em `nfse-preview.service.ts`:

1. `emissionIssues` recebe o executor, com padrão no banco do serviço, e o usa na trava:

```ts
  async emissionIssues(companyId: string, snapshot: NfseSnapshot, db: Db = this.database.db): Promise<NfseIssue[]> {
```
e, no corpo, troque `companyHasPendingFiscalWork(this.database.db, companyId)` por `companyHasPendingFiscalWork(db, companyId)`. O resto não muda.

2. `get` delega para o novo `getInTx` (o corpo é o mesmo do `get` atual, com o executor no lugar de `this.database.db`):

```ts
  async get(companyId: string, id: string): Promise<NfsePreview> {
    return this.getInTx(this.database.db, companyId, id);
  }

  /** Prévia lida com o executor do chamador: dentro de uma transação, enxerga o que ela já gravou (venda do mesmo lote, pendências). */
  async getInTx(db: Db, companyId: string, id: string): Promise<NfsePreview> {
    const [row] = await db.select().from(nfsePreviews).where(and(eq(nfsePreviews.companyId, companyId), eq(nfsePreviews.id, id))).limit(1);
    if (!row) throw new NotFoundException('Prévia não encontrada.');
    const snapshot = row.snapshot as unknown as NfseSnapshot;
    const [sale] = await db.select({ version: sales.version }).from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, row.saleId))).limit(1);
    const emissionIssues = await this.emissionIssues(companyId, snapshot, db);
    const stale = sale?.version !== row.saleVersion;
    return { ...snapshot, id: row.id, hash: row.snapshotHash, stale, emissionIssues, canEmit: !stale && ![...snapshot.issues, ...emissionIssues].some(i => i.severity === 'ERROR') };
  }
```

3. Novo `createInTx`, logo depois de `create` (o `create` do site **não muda**):

```ts
  /**
   * Prévia gravada na transação do chamador (Nero, D12). Mesma regra de chave do `create`: mesma chave e mesma entrada devolvem a
   * prévia existente; outra entrada, conflito. Sem retentativa por conflito: quem chama já serializa a chave (a ação do Nero está travada).
   */
  async createInTx(tx: Db, companyId: string, userId: string, saleId: string, key: string, input: NfsePreviewInput): Promise<NfsePreview> {
    const requestHash = hash(JSON.stringify({ saleId, input }));
    const [existing] = await tx.select().from(nfsePreviews).where(and(eq(nfsePreviews.companyId, companyId), eq(nfsePreviews.requestKey, key))).limit(1);
    if (existing) {
      if (existing.requestHash !== requestHash) throw new ConflictException('Chave de prévia já usada com outros dados.');
      return this.getInTx(tx, companyId, existing.id);
    }
    const snapshot = await this.build(companyId, saleId, input, tx);
    const [row] = await tx.insert(nfsePreviews).values({ companyId, saleId, saleVersion: snapshot.saleVersion, requestKey: key, requestHash,
      snapshotHash: snapshotHash(snapshot), snapshot: snapshot as unknown as Record<string, unknown>, createdByUserId: userId }).returning({ id: nfsePreviews.id });
    return this.getInTx(tx, companyId, row.id);
  }
```

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "prévia|caracterização"`
Expected: PASS.

- [ ] **Step 5: Não commitar.**

### Task 4: Emissão dentro da transação (`assertPreviewEmittable`, `reserveInTx`, `emitInTx`)

**Files:**
- Modify: `backend/src/fiscal/nfse-issuance.service.ts:1-86`
- Test: `backend/tests/nfse-production.test.ts` (acrescentar)

- [ ] **Step 1: Teste que falha**

Acrescente em `nfse-production.test.ts` (inclua `seedMember` no import de `./helpers/crm-test-env.js` e `setMeEpp` no import de `./nfse-fixtures.js`, se faltarem):

```ts
describe('emissão na transação do chamador (Spec Nero NFS-e D12)', () => {
  const refusal = (promise: Promise<unknown>) => promise.then(() => null, (error: { getStatus?: () => number; getResponse?: () => unknown }) =>
    ({ status: error.getStatus?.(), body: error.getResponse?.() }));
  const counts = async (companyId: string) => ({
    previews: (await db.select().from(s.nfsePreviews).where(eq(s.nfsePreviews.companyId, companyId))).length,
    emissions: (await db.select().from(s.nfseEmissionRequests).where(eq(s.nfseEmissionRequests.companyId, companyId))).length,
    dps: (await db.select().from(s.nfseDps).where(eq(s.nfseDps.companyId, companyId))).length,
    nextNumber: (await db.select().from(s.nfseSeries).where(eq(s.nfseSeries.companyId, companyId)))[0].nextNumber,
  });

  it('reserva com a chave recebida e o usuário; o rollback não deixa prévia, solicitação, DPS nem série alterada', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    const before = await counts(world.company);
    const key = randomUUID();
    const seen = await withRollback(async tx => {
      const result = await services.issuance.emitInTx(tx, world.company, world.owner, sale.id, key);
      const [row] = await tx.select().from(s.nfseEmissionRequests).where(eq(s.nfseEmissionRequests.id, result.emissionId));
      return { result, row };
    });
    expect(seen.result).toMatchObject({ kind: 'ISSUE', environment: 'HOMOLOGATION', substitutesDocumentId: null });
    expect(seen.row).toMatchObject({ requestKey: key, createdByUserId: world.owner, saleId: sale.id, kind: 'ISSUE' });
    expect(await counts(world.company)).toEqual(before);
  });

  it('ME/EPP: sem alíquota no cadastro é NFSE_NOT_READY com a mensagem do site; com alíquota, reserva', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    await setMeEpp(db, world, null);
    expect(await withRollback(tx => refusal(services.issuance.emitInTx(tx, world.company, world.owner, sale.id, randomUUID()))))
      .toMatchObject({ status: 422, body: { code: 'NFSE_NOT_READY', message: expect.stringContaining('Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa') } });
    await setMeEpp(db, world, '6.0000');
    expect((await withRollback(tx => services.issuance.emitInTx(tx, world.company, world.owner, sale.id, randomUUID()))).kind).toBe('ISSUE');
  });

  it('trava da empresa vira NFSE_NOT_READY com "Nota travada, aguarde."', async () => {
    const world = await createWorld(db);
    const other = await createConfirmedSale(db, world);
    const sale = await createConfirmedSale(db, world);
    await seedEmission(db, world, other, { dpsStatus: 'RESERVED', number: 1 });
    const services = fiscalServices(db, world);
    expect(await withRollback(tx => refusal(services.issuance.emitInTx(tx, world.company, world.owner, sale.id, randomUUID()))))
      .toMatchObject({ status: 422, body: { code: 'NFSE_NOT_READY', message: expect.stringContaining('Nota travada, aguarde.') } });
  });

  it('o modo decide a permissão: com substituição aberta, quem só tem Emitir NFS-e é recusado', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world, sefinStub([]));
    const { document } = await emitAndAuthorize(services, world, sale.id);
    await services.actions.openSubstitution(world.company, world.owner, document.id, { reasonCode: '99', reasonText: 'Descrição do serviço errada' });
    const member = await seedMember(db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['sales.access', 'sales.nfse_issue']);
    expect(await withRollback(tx => refusal(services.issuance.emitInTx(tx, world.company, member, sale.id, randomUUID())))).toMatchObject({ status: 403 });
    expect(await withRollback(tx => services.issuance.emitInTx(tx, world.company, world.owner, sale.id, randomUUID())))
      .toMatchObject({ kind: 'SUBSTITUTION', substitutesDocumentId: document.id });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "emissão na transação"`
Expected: FAIL (`emitInTx is not a function`).

- [ ] **Step 3: Implementar**

Em `nfse-issuance.service.ts`:

1. Imports e tipos novos, junto dos existentes:

```ts
import { derivedKey } from '../common/derived-key.js';
import type { NfseEnvironment } from './nfse-environments.js';
import type { NfsePreview } from './nfse.types.js';

type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];
type ReserveInput = { companyId: string; userId: string; saleId: string; key: string; requestHash: string; preview: NfsePreview; environment: NfseEnvironment; current: NfseSnapshot };
/** Resultado da emissão feita na transação do chamador (Nero). */
export type InTxEmission = { emissionId: string; preview: NfsePreview; environment: NfseEnvironment; kind: 'ISSUE' | 'SUBSTITUTION'; substitutesDocumentId: string | null };
```

2. Função extraída das l.43-47 (mesmas mensagens, mesma ordem), logo depois de `assertCanEmit`:

```ts
/** Checagens da emissão sobre uma prévia já obtida (D12): prazo de 5 minutos, pendências e ambiente disponível. Devolve o ambiente. */
export function assertPreviewEmittable(preview: NfsePreview): NfseEnvironment {
  if (Date.now() - Date.parse(preview.generatedAt) > 5 * 60000) throw new ConflictException('A prévia expirou. Atualize os dados antes de emitir.');
  if (!preview.canEmit) throw new UnprocessableEntityException({ code: 'NFSE_NOT_READY', message: [...preview.issues, ...preview.emissionIssues].filter(i => i.severity === 'ERROR').map(i => i.message).join('\n'), issues: [...preview.issues, ...preview.emissionIssues] });
  // canEmit acima garante série selecionada, logo ambiente preenchido.
  const environment = asNfseEnvironment(preview.environment);
  if (!environmentConfig(environment).available) throw new ServiceUnavailableException(environment === 'PRODUCTION' ? { code: 'PRODUCTION_UNAVAILABLE', message: NFSE_MESSAGES.PRODUCTION_UNAVAILABLE } : 'Configure o endereço oficial da SEFIN de homologação no servidor.');
  return environment;
}
```

3. `emit` (site): as l.43-47 viram `const environment = assertPreviewEmittable(preview);` (depois de `assertCompanyUnlocked`, como hoje). As l.48-49 (`current` e a comparação de hash) ficam. A transação das l.51-85 vira:

```ts
    const id = await this.database.db.transaction(tx => this.reserveInTx(tx, { companyId, userId, saleId, key, requestHash, preview, environment, current }));
    return this.get(companyId, id);
```

4. `reserveInTx`: **mova sem alterar nenhuma linha** o corpo atual da callback da transação (do comentário `// D8: trava exclusiva da empresa...` até `return request.id;`) para o método abaixo. As variáveis que o corpo usa (`companyId`, `userId`, `saleId`, `key`, `requestHash`, `preview`, `environment`, `current`) vêm da desestruturação da primeira linha:

```ts
  /**
   * Reserva a emissão: trava empresa, venda e série (nessa ordem), confere a prévia contra o estado travado e grava solicitação, DPS e
   * outbox `nfse.process`. Corpo da transação do `emit` do site, também usado pelo Nero dentro da transação do lote (D12).
   */
  async reserveInTx(tx: Tx, input: ReserveInput): Promise<string> {
    const { companyId, userId, saleId, key, requestHash, preview, environment, current } = input;
    // (corpo movido das antigas l.52-84, sem mudança)
  }
```

5. `emitInTx` (Nero), depois de `emit`:

```ts
  /**
   * Emissão dentro da transação do chamador (Nero, D12): prévia com input vazio (RN4) gravada na mesma transação, as checagens do
   * site e a reserva. A chave da prévia deriva da chave da emissão. A ação do Nero é travada e executada uma vez; um rollback
   * (RETRYABLE) desfaz prévia e reserva juntas, e a nova tentativa usa as mesmas chaves.
   */
  async emitInTx(tx: Tx, companyId: string, userId: string, saleId: string, key: string): Promise<InTxEmission> {
    const preview = await this.previews.createInTx(tx, companyId, userId, saleId, derivedKey(`${key}:preview`), {});
    // Emissão que substitui exige "Corrigir NFS-e"; a normal, "Emitir NFS-e" (D7 da emissão; RN3 do Nero).
    await requireMembershipPermission(tx, userId, companyId, preview.substitution ? 'sales.nfse_edit' : 'sales.nfse_issue', 'nero:emitir_nfse');
    assertCanEmit(await saleFiscalState(tx, companyId, saleId), preview.groups);
    const environment = assertPreviewEmittable(preview);
    const { id: _id, hash: _hash, stale: _stale, emissionIssues: _issues, canEmit: _canEmit, ...current } = preview;
    const requestHash = hash(JSON.stringify({ saleId, previewId: preview.id }));
    const emissionId = await this.reserveInTx(tx, { companyId, userId, saleId, key, requestHash, preview, environment, current });
    return { emissionId, preview, environment, kind: preview.substitution ? 'SUBSTITUTION' : 'ISSUE', substitutesDocumentId: preview.substitution?.documentId ?? null };
  }
```

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts`
Expected: PASS (arquivo inteiro: caracterização, emissão na transação e todos os testes anteriores da emissão).

- [ ] **Step 5: Não commitar.**

### Task 5: Cancelamento e substituição dentro da transação

**Files:**
- Modify: `backend/src/fiscal/nfse-document-actions.service.ts:37-97`
- Test: `backend/tests/nfse-production.test.ts` (acrescentar)

- [ ] **Step 1: Teste que falha**

```ts
describe('cancelamento e substituição na transação do chamador (Spec Nero NFS-e D13)', () => {
  it('requestCancellationInTx grava evento e outbox só na transação, com a chave e o retrato recebidos', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world, sefinStub([]));
    const { document } = await emitAndAuthorize(services, world, sale.id);
    const key = randomUUID();
    const event = await withRollback(tx => services.actions.requestCancellationInTx(tx, world.company, world.owner, document.id, key,
      { reasonCode: '2', reasonText: '  Serviço não foi prestado  ', cancelSale: false }));
    expect(event).toMatchObject({ requestKey: key, reasonCode: '2', reasonText: 'Serviço não foi prestado', status: 'PENDING', cancelSale: false, createdByUserId: world.owner });
    expect(await db.select().from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.documentId, document.id))).toHaveLength(0);
  });

  it('openSubstitutionInTx abre só na transação', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world, sefinStub([]));
    const { document } = await emitAndAuthorize(services, world, sale.id);
    const inside = await withRollback(async tx => {
      await services.actions.openSubstitutionInTx(tx, world.company, world.owner, document.id, { reasonCode: '01', reasonText: 'Desenquadramento retroativo' });
      return (await tx.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.id, document.id)))[0].substitutionReasonCode;
    });
    expect(inside).toBe('01');
    expect((await db.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.id, document.id)))[0].substitutionReasonCode).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "cancelamento e substituição na transação"`
Expected: FAIL (`requestCancellationInTx is not a function`).

- [ ] **Step 3: Implementar**

Em `nfse-document-actions.service.ts`:

1. Hash do pedido em um só lugar (usado pelo público e pelo InTx):

```ts
const cancellationHash = (documentId: string, input: NfseCancelInput) =>
  hash(JSON.stringify({ documentId, reasonCode: input.reasonCode, reasonText: input.reasonText.trim(), cancelSale: input.cancelSale }));
```

2. `requestCancellation` (site) fica com a permissão, a pré-checagem da chave fora da transação e a chamada ao núcleo:

```ts
  async requestCancellation(companyId: string, userId: string, documentId: string, key: string, input: NfseCancelInput) {
    await requireMembershipPermission(this.database.db, userId, companyId, 'sales.nfse_cancel', 'POST /fiscal/nfse/documents/:id/cancel');
    const requestHash = cancellationHash(documentId, input);
    const [previous] = await this.database.db.select().from(nfseDocumentEvents).where(and(eq(nfseDocumentEvents.companyId, companyId), eq(nfseDocumentEvents.requestKey, key))).limit(1);
    if (previous) {
      if (previous.requestHash !== requestHash) throw new ConflictException('Esta chave foi usada com outros dados de cancelamento.');
      return publicEvent(previous);
    }
    const event = await this.database.db.transaction(tx => this.requestCancellationInTx(tx, companyId, userId, documentId, key, input));
    return publicEvent(event);
  }
```

3. `requestCancellationInTx`: **mova sem alterar** o corpo atual da callback da transação (de `const context = await this.lockDocument(...)` até `return created;`), precedido das duas linhas que ele usa:

```ts
  /**
   * Corpo transacional do pedido de cancelamento (D13 do Nero), com a consulta pela chave, o retrato da chave "Cancelar nota cancela
   * venda" e a permissão extra quando ela está ligada. Não confere `sales.nfse_cancel`: quem chama já conferiu.
   */
  async requestCancellationInTx(tx: Tx, companyId: string, userId: string, documentId: string, key: string, input: NfseCancelInput) {
    const reasonText = input.reasonText.trim();
    const requestHash = cancellationHash(documentId, input);
    // (corpo movido, sem mudança)
  }
```

4. `openSubstitution` passa a delegar; `openSubstitutionInTx` recebe **sem alterar** o corpo atual da callback (de `const context = await this.lockDocument(...)` até o `return { documentId, ... }`):

```ts
  /** Opens a substitution: the sale becomes editable and the next emission replaces this note. */
  async openSubstitution(companyId: string, userId: string, documentId: string, input: NfseSubstitutionInput) {
    await requireMembershipPermission(this.database.db, userId, companyId, 'sales.nfse_edit', 'POST /fiscal/nfse/documents/:id/substitution');
    return this.database.db.transaction(tx => this.openSubstitutionInTx(tx, companyId, userId, documentId, input));
  }

  /** Corpo transacional da abertura da substituição (D13 do Nero). Não confere `sales.nfse_edit`: quem chama já conferiu. */
  async openSubstitutionInTx(tx: Tx, companyId: string, userId: string, documentId: string, input: NfseSubstitutionInput) {
    // (corpo movido, sem mudança)
  }
```

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nfse-sale-auto-cancel.test.ts`
Expected: PASS nos dois (o segundo cobre "Cancelar nota cancela venda" pelo caminho do site).

- [ ] **Step 5: Não commitar.**

### Task 6: `nfse-sale-notes.ts` (RN29 e notas de uma solicitação)

**Files:**
- Create: `backend/src/fiscal/nfse-sale-notes.ts`
- Test: `backend/tests/nfse-production.test.ts` (acrescentar)

- [ ] **Step 1: Teste que falha**

Acrescente (importe `saleNoteFiles` e `emissionDocuments` de `../src/fiscal/nfse-sale-notes.js`; `seedCancellationEvent` vem da fixture):

```ts
describe('notas e arquivos da venda (Spec Nero NFS-e RN29)', () => {
  const files = (world: Awaited<ReturnType<typeof createWorld>>, saleId: string) => saleNoteFiles(db, world.company, saleId);

  it('sem nota; emissão em andamento; vigente com cancelamento em andamento', async () => {
    const world = await createWorld(db);
    const none = await createConfirmedSale(db, world);
    expect(await files(world, none.id)).toMatchObject({ situation: 'SEM_NOTA', notes: [] });
    const running = await createConfirmedSale(db, world);
    await seedEmission(db, world, running, { dpsStatus: 'SENDING', number: 1 });
    expect(await files(world, running.id)).toMatchObject({ situation: 'AGUARDANDO_SEFIN', notes: [] });
    const active = await createConfirmedSale(db, world);
    const { document } = await seedEmission(db, world, active, { dpsStatus: 'AUTHORIZED', number: 2 });
    await seedCancellationEvent(db, world, document!.id, 'PENDING');
    expect(await files(world, active.id)).toMatchObject({ situation: 'AUTORIZADA', cancellationInProgress: true, cancellationRejected: null, notes: [{ id: document!.id, number: '2', status: 'AUTHORIZED' }] });
  });

  it('recusa como desfecho mais recente com a original vigente; cancelamento recusado; nota cancelada; notas da solicitação', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const original = await seedEmission(db, world, sale, { dpsStatus: 'AUTHORIZED', number: 1 });
    const rejected = await seedEmission(db, world, sale, { dpsStatus: 'REJECTED', number: 2, kind: 'SUBSTITUTION', substitutesDocumentId: original.document!.id });
    await db.update(s.nfseDps).set({ lastError: 'E0310 Recusa de teste.' }).where(eq(s.nfseDps.id, rejected.dps.id));
    expect(await files(world, sale.id)).toMatchObject({ situation: 'RECUSADA', rejection: 'E0310 Recusa de teste.', notes: [{ id: original.document!.id }] });

    const other = await createConfirmedSale(db, world);
    const authorized = await seedEmission(db, world, other, { dpsStatus: 'AUTHORIZED', number: 3 });
    const event = await seedCancellationEvent(db, world, authorized.document!.id, 'REJECTED');
    await db.update(s.nfseDocumentEvents).set({ lastError: 'E1235 Cancelamento recusado.' }).where(eq(s.nfseDocumentEvents.id, event.id));
    expect(await files(world, other.id)).toMatchObject({ situation: 'AUTORIZADA', cancellationRejected: 'E1235 Cancelamento recusado.' });

    const cancelled = await createConfirmedSale(db, world);
    const gone = await seedEmission(db, world, cancelled, { dpsStatus: 'AUTHORIZED', number: 4, documentStatus: 'CANCELLED' });
    expect(await files(world, cancelled.id)).toMatchObject({ situation: 'CANCELADA', notes: [{ id: gone.document!.id, status: 'CANCELLED' }] });
    expect((await emissionDocuments(db, world.company, gone.emission.id)).map(note => note.id)).toEqual([gone.document!.id]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "notas e arquivos da venda"`
Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implementar `backend/src/fiscal/nfse-sale-notes.ts`**

```ts
import { and, asc, eq, inArray, type SQL } from 'drizzle-orm';
import { nfseDocumentEvents, nfseDocuments, nfseDps } from '@gestaonf/database/schema';
import type { DatabaseService } from '../database/database.module.js';
import { CANCELLATION_EVENT } from './nfse-event-contract.js';
import { asNfseEnvironment, type NfseEnvironment } from './nfse-environments.js';
import { latestSaleOutcomes } from './nfse-rejections.js';
import { DPS_IN_PROGRESS, EVENT_IN_PROGRESS } from './sale-fiscal-state.js';

type Db = DatabaseService['db'] | Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];

export type SaleNote = { id: string; number: string; environment: NfseEnvironment; status: 'AUTHORIZED' | 'CANCELLED' | 'SUBSTITUTED'; officialXml: string; authorizedAt: Date; emissionId: string | null };
export type SaleNoteSituation = 'AUTORIZADA' | 'CANCELADA' | 'SUBSTITUIDA' | 'AGUARDANDO_SEFIN' | 'RECUSADA' | 'SEM_NOTA';
/** Quais notas entregar e o que dizer (RN29). `notes` vazio: sem arquivo. */
export type SaleNoteFiles = { situation: SaleNoteSituation; notes: SaleNote[]; rejection: string | null; cancellationInProgress: boolean; cancellationRejected: string | null };

async function notesWhere(db: Db, companyId: string, filter: SQL): Promise<SaleNote[]> {
  const rows = await db.select({ id: nfseDocuments.id, number: nfseDocuments.number, environment: nfseDocuments.environment, status: nfseDocuments.status,
    officialXml: nfseDocuments.officialXml, authorizedAt: nfseDocuments.authorizedAt, emissionId: nfseDps.emissionId })
    .from(nfseDocuments).innerJoin(nfseDps, and(eq(nfseDps.companyId, nfseDocuments.companyId), eq(nfseDps.id, nfseDocuments.dpsId)))
    .where(and(eq(nfseDocuments.companyId, companyId), filter)).orderBy(asc(nfseDocuments.authorizedAt), asc(nfseDps.dpsNumber));
  return rows.map(row => ({ ...row, environment: asNfseEnvironment(row.environment), status: row.status as SaleNote['status'] }));
}

/** Notas de uma solicitação de emissão, na ordem da numeração (aviso de autorização, RN25). */
export function emissionDocuments(db: Db, companyId: string, emissionId: string) {
  return notesWhere(db, companyId, eq(nfseDps.emissionId, emissionId));
}

/**
 * Precedência da RN29 (D10): emissão em andamento; recusa como desfecho mais recente (com as vigentes, se houver); vigentes;
 * a última nota (ou as da mesma solicitação), com a marca do gerador; nenhuma nota.
 */
export async function saleNoteFiles(db: Db, companyId: string, saleId: string): Promise<SaleNoteFiles> {
  const quiet = { rejection: null, cancellationInProgress: false, cancellationRejected: null };
  const [running] = await db.select({ id: nfseDps.id }).from(nfseDps)
    .where(and(eq(nfseDps.companyId, companyId), eq(nfseDps.sourceSaleId, saleId), inArray(nfseDps.status, [...DPS_IN_PROGRESS]))).limit(1);
  if (running) return { situation: 'AGUARDANDO_SEFIN', notes: [], ...quiet };
  const notes = await notesWhere(db, companyId, eq(nfseDps.sourceSaleId, saleId));
  const active = notes.filter(note => note.status === 'AUTHORIZED');
  const latest = (await latestSaleOutcomes(db, [companyId], [saleId])).get(saleId);
  if (latest?.kind === 'EMISSION' && latest.rejected) return { situation: 'RECUSADA', notes: active, ...quiet, rejection: latest.message };
  if (active.length) {
    const [pending] = await db.select({ id: nfseDocumentEvents.id }).from(nfseDocumentEvents).where(and(eq(nfseDocumentEvents.companyId, companyId),
      inArray(nfseDocumentEvents.documentId, active.map(note => note.id)), eq(nfseDocumentEvents.eventType, CANCELLATION_EVENT),
      inArray(nfseDocumentEvents.status, [...EVENT_IN_PROGRESS]))).limit(1);
    return { situation: 'AUTORIZADA', notes: active, rejection: null, cancellationInProgress: Boolean(pending),
      cancellationRejected: latest?.kind === 'CANCELLATION' && latest.rejected ? latest.message : null };
  }
  if (notes.length) {
    const last = notes[notes.length - 1];
    const sameRequest = last.emissionId ? notes.filter(note => note.emissionId === last.emissionId) : [last];
    return { situation: last.status === 'CANCELLED' ? 'CANCELADA' : 'SUBSTITUIDA', notes: sameRequest, ...quiet };
  }
  return { situation: 'SEM_NOTA', notes: [], ...quiet };
}
```

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "notas e arquivos da venda"`
Expected: PASS.

- [ ] **Step 5: Não commitar.**

### Task 7: Exportar os serviços fiscais e fechar a Etapa 1

**Files:**
- Modify: `backend/src/fiscal/fiscal.module.ts:23` (lista `exports`)

- [ ] **Step 1: Exportar**

Acrescente `NfsePreviewService, NfseIssuanceService, NfseDocumentActionsService` ao array `exports` do `@Module` (os três já estão em `providers` e importados no arquivo).

- [ ] **Step 2: Typecheck e suíte fiscal inteira**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run typecheck -w @gestaonf/api`
Expected: sem erros.

Run, um por vez, a partir de `backend`:
```
node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts
node ../node_modules/vitest/vitest.mjs run tests/nfse-sale-auto-cancel.test.ts
node ../node_modules/vitest/vitest.mjs run tests/nfse-xml-export.test.ts
node ../node_modules/vitest/vitest.mjs run tests/nfse-national-paths.test.ts
node ../node_modules/vitest/vitest.mjs run tests/company-settings.test.ts
node ../node_modules/vitest/vitest.mjs run tests/company-simples-total-tax.test.ts
node ../node_modules/vitest/vitest.mjs run tests/accountant-xml-delivery.test.ts
node ../node_modules/vitest/vitest.mjs run tests/nero-sales-concurrency.test.ts
node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-rules.test.ts
```
Expected: todos PASS. Critério 1 da Spec (site idêntico) depende deste passo.

- [ ] **Step 3: Não commitar.** Fim da Etapa 1: acionar o Revisor.

---

# Etapa 2. Banco e contratos

### Task 8: Tabela `nero_nfse_followups` e migration 0075

**Files:**
- Modify: `backend/database/src/schema.ts` (nova tabela logo depois de `assistantActions`, hoje na l.1880)
- Create (gerada): `backend/database/drizzle/0075_nero_nfse_followups.sql`, snapshot e journal em `backend/database/drizzle/meta/`
- Modify: `backend/tests/nfse-production.test.ts:836` (migração 0069)
- Test: `backend/tests/nero-nfse-followups-migration.test.ts` (novo)

- [ ] **Step 1: Conferir o número livre**

Run: `ls /c/Users/pedro/Documents/GitHub/GestaoNF/backend/database/drizzle | tail -3`
Expected: a última é `0074_simples_total_tax.sql`. Se houver outra depois, use o próximo número livre e ajuste o nome e o "- 7" do Step 6 (uma migration a mais na conta).

- [ ] **Step 2: Teste que falha**

Crie `backend/tests/nero-nfse-followups-migration.test.ts`:

```ts
// Tabela nero_nfse_followups (Spec Nero NFS-e 8.6): alvo coerente com o tipo, encerramento coerente com o status, unicidade e cascata.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import * as s from '@gestaonf/database/schema';
import { violatedConstraint } from '../src/common/validate.js';
import { createNeroContext } from './helpers/nero-test-kit.js';
import { createConfirmedSale, createIsolatedDatabase, createWorld, seedCancellationEvent, seedEmission } from './nfse-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
beforeAll(async () => { env = await createIsolatedDatabase('nero_nfse_fu'); });
afterAll(async () => { await env?.drop(); });
const failure = (query: Promise<unknown>) => query.then(() => null, (error: unknown) => violatedConstraint(error));

async function base() {
  const world = await createWorld(env.db);
  const sale = await createConfirmedSale(env.db, world);
  const { emission, document } = await seedEmission(env.db, world, sale, { dpsStatus: 'AUTHORIZED', number: 1 });
  const event = await seedCancellationEvent(env.db, world, document!.id, 'PENDING');
  const ctx = await createNeroContext(env.db, { userId: world.owner, companyId: world.company, companyName: 'Empresa Teste' });
  const [link] = await env.db.select().from(s.whatsappLinks).where(eq(s.whatsappLinks.id, ctx.linkId));
  const [inbox] = await env.db.insert(s.whatsappInboxEvents).values({ connectionId: link.connectionId, providerMessageId: randomUUID(), senderId: link.senderId, eventType: 'MESSAGE', messageType: 'text', messageText: 'sim', payload: {} }).returning();
  const [action] = await env.db.insert(s.assistantActions).values({ assistantRunId: ctx.runId, companyId: world.company, userId: world.owner, conversationId: ctx.conversationId,
    toolName: 'propor_operacoes', riskLevel: 'WRITE', status: 'EXECUTED', arguments: {} }).returning();
  const row = { companyId: world.company, userId: world.owner, assistantActionId: action.id, linkId: ctx.linkId, companyLinkId: ctx.companyLinkId,
    conversationId: ctx.conversationId, originInboxEventId: inbox.id };
  return { row, emissionId: emission.id, eventId: event.id, actionId: action.id };
}

describe('migração 0075: nero_nfse_followups', () => {
  it('aceita emissão e cancelamento coerentes; recusa alvo incoerente com o tipo', async () => {
    const { row, emissionId, eventId } = await base();
    await env.db.insert(s.neroNfseFollowups).values({ ...row, kind: 'ISSUE', emissionRequestId: emissionId });
    await env.db.insert(s.neroNfseFollowups).values({ ...row, kind: 'CANCELLATION', documentEventId: eventId });
    const other = await base();
    expect(await failure(env.db.insert(s.neroNfseFollowups).values({ ...other.row, kind: 'CANCELLATION', emissionRequestId: other.emissionId }))).toBe('nero_nfse_followups_target_chk');
    expect(await failure(env.db.insert(s.neroNfseFollowups).values({ ...other.row, kind: 'ISSUE', emissionRequestId: other.emissionId, documentEventId: other.eventId }))).toBe('nero_nfse_followups_target_chk');
    expect(await failure(env.db.insert(s.neroNfseFollowups).values({ ...other.row, kind: 'OTHER', emissionRequestId: other.emissionId }))).toBe('nero_nfse_followups_kind_chk');
  });

  it('status e encerramento andam juntos; outcome fora da lista é recusado', async () => {
    const { row, emissionId } = await base();
    expect(await failure(env.db.insert(s.neroNfseFollowups).values({ ...row, kind: 'ISSUE', emissionRequestId: emissionId, status: 'DONE' }))).toBe('nero_nfse_followups_closed_chk');
    expect(await failure(env.db.insert(s.neroNfseFollowups).values({ ...row, kind: 'ISSUE', emissionRequestId: emissionId, closedAt: new Date() }))).toBe('nero_nfse_followups_closed_chk');
    expect(await failure(env.db.insert(s.neroNfseFollowups).values({ ...row, kind: 'ISSUE', emissionRequestId: emissionId, outcome: 'MAYBE' }))).toBe('nero_nfse_followups_outcome_chk');
  });

  it('um acompanhamento por solicitação; apagar a ação apaga o acompanhamento', async () => {
    const { row, emissionId, actionId } = await base();
    await env.db.insert(s.neroNfseFollowups).values({ ...row, kind: 'ISSUE', emissionRequestId: emissionId });
    expect(await failure(env.db.insert(s.neroNfseFollowups).values({ ...row, kind: 'ISSUE', emissionRequestId: emissionId }))).toBe('nero_nfse_followups_emission_uq');
    await env.db.delete(s.assistantActions).where(eq(s.assistantActions.id, actionId));
    expect(await env.db.select().from(s.neroNfseFollowups).where(eq(s.neroNfseFollowups.emissionRequestId, emissionId))).toHaveLength(0);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followups-migration.test.ts`
Expected: FAIL (`s.neroNfseFollowups` inexistente).

- [ ] **Step 4: Tabela no schema**

Logo depois do fechamento de `assistantActions` em `backend/database/src/schema.ts`:

```ts
/**
 * Acompanhamento de uma operação fiscal confirmada pelo Nero (Spec Nero NFS-e D17). Gravado no commit da confirmação; o varredor do
 * worker lê o desfecho, avisa no WhatsApp e encerra. Sem telefone nem chat: o endereço vem da entrada de origem (D18).
 */
export const neroNfseFollowups = pgTable('nero_nfse_followups', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').notNull(),
  userId: uuid('user_id').notNull(),
  assistantActionId: uuid('assistant_action_id').notNull().references(() => assistantActions.id, { onDelete: 'cascade' }),
  linkId: uuid('link_id').notNull(),
  companyLinkId: uuid('company_link_id').notNull(),
  conversationId: uuid('conversation_id').notNull(),
  originInboxEventId: uuid('origin_inbox_event_id').notNull().references(() => whatsappInboxEvents.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 16 }).notNull(),
  emissionRequestId: uuid('emission_request_id'),
  documentEventId: uuid('document_event_id'),
  status: varchar('status', { length: 16 }).default('PENDING').notNull(),
  outcome: varchar('outcome', { length: 24 }),
  waitingNoticeAt: timestamp('waiting_notice_at', { withTimezone: true }),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  failures: smallint('failures').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  foreignKey({ name: 'nero_nfse_followups_emission_fk', columns: [t.companyId, t.emissionRequestId], foreignColumns: [nfseEmissionRequests.companyId, nfseEmissionRequests.id] }).onDelete('restrict'),
  foreignKey({ name: 'nero_nfse_followups_event_fk', columns: [t.companyId, t.documentEventId], foreignColumns: [nfseDocumentEvents.companyId, nfseDocumentEvents.id] }).onDelete('restrict'),
  unique('nero_nfse_followups_emission_uq').on(t.emissionRequestId),
  unique('nero_nfse_followups_event_uq').on(t.documentEventId),
  index('nero_nfse_followups_pending_idx').on(t.createdAt).where(sql`${t.status} = 'PENDING'`),
  check('nero_nfse_followups_kind_chk', sql`${t.kind} IN ('ISSUE', 'SUBSTITUTION', 'CANCELLATION')`),
  check('nero_nfse_followups_target_chk', sql`(${t.kind} = 'CANCELLATION' AND ${t.documentEventId} IS NOT NULL AND ${t.emissionRequestId} IS NULL) OR (${t.kind} IN ('ISSUE', 'SUBSTITUTION') AND ${t.emissionRequestId} IS NOT NULL AND ${t.documentEventId} IS NULL)`),
  check('nero_nfse_followups_status_chk', sql`${t.status} IN ('PENDING', 'DONE', 'EXPIRED', 'CANCELED')`),
  check('nero_nfse_followups_closed_chk', sql`(${t.status} = 'PENDING') = (${t.closedAt} IS NULL)`),
  check('nero_nfse_followups_outcome_chk', sql`${t.outcome} IS NULL OR ${t.outcome} IN ('AUTHORIZED', 'PARTIAL', 'REJECTED', 'CANCELLED', 'CANCEL_REJECTED', 'EXPIRED', 'ACCESS_REVOKED', 'FAILED')`),
  check('nero_nfse_followups_failures_chk', sql`${t.failures} >= 0`),
]);
```

Os helpers `pgTable`, `uuid`, `varchar`, `timestamp`, `foreignKey`, `unique`, `index`, `check` e `sql` já são importados no schema; confirme no topo.

- [ ] **Step 5: Gerar e conferir a migration**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run db:generate -w @gestaonf/database -- --name nero_nfse_followups && npm run db:check -w @gestaonf/database`
Expected: cria `backend/database/drizzle/0075_nero_nfse_followups.sql` com `CREATE TABLE "nero_nfse_followups"`, as 5 CHECKs, as 2 UNIQUE, o índice parcial e as 4 FKs; `db:check` sem erros. Leia o SQL gerado e confirme que não há `ALTER` em outras tabelas. **Não aplicar no dev.**

- [ ] **Step 6: Ajustar a migração 0069 em `nfse-production.test.ts:836`**

```ts
      await t.migrate(t.pending() - 7); // para na 0068 (pendentes: 0069 a 0075)
```

- [ ] **Step 7: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followups-migration.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "migração 0069"`
Expected: PASS.

- [ ] **Step 8: Não commitar.**

### Task 9: Tipos e contratos do Nero

**Files:**
- Modify: `backend/src/assistant/tools/types.ts` (`OperationOptions`, `OperationResult`, `ReadTool`)
- Modify: `backend/src/assistant/execution-context.ts` (`ExecutionContext`)
- Modify: `backend/src/assistant/actions/action.service.ts:90` (`actionId` nas opções)
- Modify: `backend/src/assistant/actions/action-summary.ts` (lista fechada de perguntas e `buildSummary`)
- Test: `backend/tests/nero-nfse-rules.test.ts` (acrescentar)

- [ ] **Step 1: Teste que falha**

Acrescente em `nero-nfse-rules.test.ts`:

```ts
import { buildSummary, PROPOSAL_QUESTIONS } from '../src/assistant/actions/action-summary.js';

describe('pergunta da proposta (RN20, D16)', () => {
  it('lista fechada com as 11 perguntas; a pergunta abre o resumo; sem ela, o texto de hoje', () => {
    expect(PROPOSAL_QUESTIONS).toHaveLength(11);
    expect(buildSummary('Empresa Teste', ['Linha'], 10, 'TEXT')).toBe(['Posso gravar na *Empresa Teste*?', '', '1. Linha', '', 'Responda *sim* para gravar ou me diga o que mudar. Vale por 10 minutos.'].join('\n'));
    expect(buildSummary('Empresa Teste', ['Linha'], 10, 'TEXT', 'Emitir nota de homologação?').split('\n')[0]).toBe('Emitir nota de homologação na *Empresa Teste*?');
    expect(buildSummary('Empresa Teste', ['Linha'], 10, 'BUTTONS', 'Cancelar notas?').split('\n')[0]).toBe('Cancelar notas na *Empresa Teste*?');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-rules.test.ts -t "pergunta da proposta"`
Expected: FAIL (exports inexistentes).

- [ ] **Step 3: Implementar**

`action-summary.ts` (arquivo com mudanças da outra frente: altere só o que segue). Antes de `buildSummary`:

```ts
/**
 * Pergunta que abre o resumo (Spec Nero NFS-e RN20 e D16, adaptadas à confirmação por texto): lista fechada. Com operação fiscal no
 * lote ela diz o efeito irreversível ("Emitir nota de homologação?"); sem, fica a de hoje. O usuário responde a ela ("sim").
 */
export const PROPOSAL_QUESTIONS = [
  'Posso gravar?',
  'Emitir nota?', 'Emitir nota de homologação?', 'Emitir notas?', 'Emitir notas de homologação?',
  'Substituir nota?', 'Substituir nota de homologação?',
  'Cancelar nota?', 'Cancelar nota de homologação?', 'Cancelar notas?', 'Cancelar notas de homologação?',
] as const;
export type ProposalQuestion = typeof PROPOSAL_QUESTIONS[number];
```

e `buildSummary` ganha o quinto parâmetro, só na primeira linha:

```ts
export function buildSummary(companyName: string, lines: string[], ttlMinutes: number, style: ConfirmationStyle = 'BUTTONS', question: ProposalQuestion = 'Posso gravar?') {
  // ... closing sem mudança
  return [`${question.slice(0, -1)} na ${bold(companyName)}?`, '', ...lines.map((line, index) => `${index + 1}. ${line}`), '', closing].join('\n');
}
```

`execution-context.ts`, no tipo `ExecutionContext`, depois de `confirmation`:

```ts
  /** Só na confirmação WAHA (Spec Nero NFS-e D18): a entrada que confirmou. O aviso de desfecho responde no endereço dela. */
  replyTo?: { inboxEventId: string };
```

`types.ts`:

```ts
import type { NfseEnvironment } from '../../fiscal/nfse-environments.js';

export type OperationOptions = {
  idempotencyKey: string; dryRun: boolean; expectedVersion?: string;
  /** Ação do lote. No ensaio é um id provisório que não existe no banco: só use fora do ensaio. */
  actionId?: string;
};

/** Operação fiscal do resultado (Spec Nero NFS-e 8.7): regras do lote, pergunta do resumo e aviso de acompanhamento. */
export type FiscalOperation = { kind: 'ISSUE' | 'SUBSTITUTION' | 'CANCELLATION'; environment: NfseEnvironment; notes?: number };
```
e, em `OperationResult`, depois de `confirmationKey`:
```ts
  fiscal?: FiscalOperation;
```
e, em `WriteOperation`, depois de `permission`:
```ts
  /** D23: a operação trava a empresa para trabalho fiscal; o lote que a contém trava a empresa antes da primeira operação. */
  lockCompanyFirst?: true;
```
e, em `ReadTool`, depois de `sendsDocument`:
```ts
  /** Quantos documentos a chamada pode gerar (padrão 1). O orquestrador recusa antes de rodar se passar do limite do turno (D21). */
  documentCost?(args: unknown): number;
```

`action.service.ts`, em `runOperations`, a chamada passa a levar o id da ação:

```ts
        const result = await handler.execute(tx, ctx, args, { idempotencyKey: operationKey(actionId, index), dryRun, expectedVersion, actionId });
```

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-rules.test.ts && cd .. && npm run typecheck -w @gestaonf/api`
Expected: PASS e typecheck sem erros.

- [ ] **Step 5: Não commitar.**

### Task 10: Textos (`nfse-texts.ts`) e regras do lote (`nfse-batch.ts`)

**Files:**
- Create: `backend/src/assistant/nfse-texts.ts`
- Create: `backend/src/assistant/tools/nfse-batch.ts`
- Test: `backend/tests/nero-nfse-rules.test.ts` (acrescentar)

- [ ] **Step 1: Teste que falha**

```ts
import { environmentViolation, fiscalBatchViolation, proposalQuestion } from '../src/assistant/tools/nfse-batch.js';
import { cutText, finalNotice, joinNumbers, NFSE_TEXT, noticeText, waitingNotice, expiredNotice } from '../src/assistant/nfse-texts.js';
import type { OperationResult } from '../src/assistant/tools/types.js';

const op = (tool: string, numero_pedido: unknown = '12345') => ({ tool, args: { numero_pedido } });
const fiscal = (kind: 'ISSUE' | 'SUBSTITUTION' | 'CANCELLATION', environment: 'PRODUCTION' | 'HOMOLOGATION' = 'PRODUCTION', notes?: number): OperationResult =>
  ({ entityId: null, label: '', fiscal: { kind, environment, ...(notes ? { notes } : {}) } });
const plain: OperationResult = { entityId: null, label: '' };

describe('composição do lote (RN15 a RN18)', () => {
  it('aceita os lotes válidos', () => {
    expect(fiscalBatchViolation([op('criar_venda'), op('emitir_nfse', { $ref: 0 })])).toBeNull();
    expect(fiscalBatchViolation([op('corrigir_nfse'), op('alterar_venda'), op('emitir_nfse', 'pedido 12345')])).toBeNull();
    expect(fiscalBatchViolation([op('cancelar_nfse'), op('cancelar_nfse', '54321'), op('alterar_cliente')])).toBeNull();
  });
  it('M13a, M13b e M13c', () => {
    expect(fiscalBatchViolation([op('emitir_nfse'), op('emitir_nfse', '54321')])).toBe(NFSE_TEXT.oneEmission);
    expect(fiscalBatchViolation([op('corrigir_nfse'), op('alterar_venda')])).toBe(NFSE_TEXT.correctionNeedsEmission);
    expect(fiscalBatchViolation([op('emitir_nfse'), op('corrigir_nfse')])).toBe(NFSE_TEXT.correctionNeedsEmission);
    expect(fiscalBatchViolation([op('corrigir_nfse'), op('emitir_nfse', '54321')])).toBe(NFSE_TEXT.correctionNeedsEmission);
    expect(fiscalBatchViolation([op('cancelar_nfse'), op('emitir_nfse', '54321')])).toBe(NFSE_TEXT.cancelAlone);
    expect(fiscalBatchViolation([op('corrigir_nfse'), op('cancelar_nfse', '54321'), op('emitir_nfse')])).toBe(NFSE_TEXT.cancelAlone);
  });
  it('M13d depois do ensaio', () => {
    expect(environmentViolation([fiscal('CANCELLATION'), fiscal('CANCELLATION', 'HOMOLOGATION')])).toBe(NFSE_TEXT.oneEnvironment);
    expect(environmentViolation([plain, fiscal('ISSUE')])).toBeNull();
  });
});

describe('pergunta da proposta (RN20)', () => {
  it.each([
    [[fiscal('ISSUE', 'PRODUCTION', 1)], 'Emitir nota?'], [[fiscal('ISSUE', 'HOMOLOGATION', 1)], 'Emitir nota de homologação?'],
    [[plain, fiscal('ISSUE', 'PRODUCTION', 2)], 'Emitir notas?'], [[fiscal('ISSUE', 'HOMOLOGATION', 3)], 'Emitir notas de homologação?'],
    [[fiscal('SUBSTITUTION'), plain, fiscal('SUBSTITUTION', 'PRODUCTION', 1)], 'Substituir nota?'], [[fiscal('SUBSTITUTION', 'HOMOLOGATION', 1)], 'Substituir nota de homologação?'],
    [[fiscal('CANCELLATION')], 'Cancelar nota?'], [[fiscal('CANCELLATION', 'HOMOLOGATION')], 'Cancelar nota de homologação?'],
    [[fiscal('CANCELLATION'), fiscal('CANCELLATION')], 'Cancelar notas?'], [[fiscal('CANCELLATION', 'HOMOLOGATION'), fiscal('CANCELLATION', 'HOMOLOGATION')], 'Cancelar notas de homologação?'],
    [[plain], 'Posso gravar?'],
  ] as const)('%#: %s', (results, question) => {
    expect(proposalQuestion(results as unknown as OperationResult[])).toBe(question);
  });
});

describe('avisos (9.3)', () => {
  const issue = { kind: 'ISSUE' as const, pedido: '12345', empresa: 'Empresa Teste', environment: 'PRODUCTION' as const, authorized: ['10'], rejected: false, reason: null, original: null };
  it('M1 a M6 com sufixos de homologação e de PDF', () => {
    expect(finalNotice(issue)).toMatchObject({ code: 'M1', outcome: 'AUTHORIZED', pdf: true, text: '✅ NFS-e 10 do pedido 12345 autorizada na Empresa Teste.' });
    expect(finalNotice({ ...issue, authorized: ['10', '11', '12'] }).text).toBe('✅ NFS-e 10, 11 e 12 do pedido 12345 autorizadas na Empresa Teste.');
    expect(finalNotice({ ...issue, kind: 'SUBSTITUTION', original: '9' }).text).toBe('✅ NFS-e substituta 10 do pedido 12345 autorizada na Empresa Teste. A nota 9 foi substituída.');
    expect(finalNotice({ ...issue, rejected: true, reason: 'E1 Erro.' })).toMatchObject({ code: 'M4', outcome: 'PARTIAL', text: '⚠️ Do pedido 12345, a NFS-e 10 foi autorizada, mas parte dos serviços não foi. Motivo: E1 Erro.' });
    expect(finalNotice({ ...issue, authorized: [], rejected: true, reason: 'E1 Erro.' })).toMatchObject({ code: 'M5', outcome: 'REJECTED', pdf: false, text: '⚠️ A NFS-e do pedido 12345 não foi autorizada na Empresa Teste. Motivo: E1 Erro.' });
    expect(finalNotice({ ...issue, kind: 'SUBSTITUTION', original: '9', authorized: [], rejected: true, reason: 'E1 Erro.' }).text).toBe('⚠️ A NFS-e substituta do pedido 12345 não foi autorizada. A nota 9 continua valendo. Motivo: E1 Erro.');
    const homolog = finalNotice({ ...issue, environment: 'HOMOLOGATION' });
    expect(noticeText(homolog, true)).toBe('✅ NFS-e 10 do pedido 12345 autorizada na Empresa Teste. Nota de homologação, sem valor fiscal.');
    expect(noticeText(homolog, false)).toBe('✅ NFS-e 10 do pedido 12345 autorizada na Empresa Teste. Nota de homologação, sem valor fiscal. Se quiser o PDF ou o XML, é só pedir.');
    expect(noticeText(finalNotice({ ...issue, authorized: [], rejected: true, reason: 'x' }), false)).not.toContain('Se quiser o PDF');
  });
  it('M7, M7b, M8, M9 e corte do motivo em 700', () => {
    const cancel = { kind: 'CANCELLATION' as const, pedido: '12345', empresa: 'Empresa Teste', environment: 'PRODUCTION' as const, number: '10', rejected: false, reason: null };
    expect(finalNotice(cancel)).toMatchObject({ code: 'M7', outcome: 'CANCELLED', pdf: false, text: '✅ NFS-e 10 do pedido 12345 cancelada na Empresa Teste.' });
    expect(finalNotice({ ...cancel, rejected: true, reason: 'E2 Prazo.' }).text).toBe('⚠️ O cancelamento da NFS-e 10 do pedido 12345 foi recusado. Motivo: E2 Prazo.');
    expect(waitingNotice(issue)).toBe('⏳ A SEFIN ainda não respondeu sobre a NFS-e do pedido 12345. Assim que sair o resultado, eu te aviso.');
    expect(waitingNotice(cancel)).toBe('⏳ A SEFIN ainda não respondeu sobre o cancelamento da NFS-e 10 do pedido 12345. Assim que sair o resultado, eu te aviso.');
    expect(expiredNotice(issue)).toBe('A SEFIN ainda não deu o resultado da NFS-e do pedido 12345. Acompanhe no GestãoNF, em Portal de Serviços.');
    expect(expiredNotice(cancel)).toBe('A SEFIN ainda não deu o resultado do cancelamento da NFS-e 10. Acompanhe no GestãoNF, em Portal de Serviços.');
    const long = finalNotice({ ...issue, authorized: [], rejected: true, reason: 'x'.repeat(900) }).text;
    expect(long.endsWith(`${'x'.repeat(697)}...`)).toBe(true);
    expect(joinNumbers(['1', '2'])).toBe('1 e 2');
    expect(cutText('abcdef', 5)).toBe('ab...');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-rules.test.ts`
Expected: FAIL (módulos inexistentes).

- [ ] **Step 3: Implementar `backend/src/assistant/nfse-texts.ts`**

```ts
// Textos fixos do Nero NFS-e (Spec Nero NFS-e, seção 9). Sem travessão.
import type { NfseEnvironment } from '../fiscal/nfse-environments.js';

export const ENVIRONMENT_TEXT: Record<NfseEnvironment, string> = {
  PRODUCTION: 'produção (nota real, com valor fiscal)',
  HOMOLOGATION: 'homologação (teste, sem valor fiscal)',
};

/** RN9: motivos da substituição; rótulos iguais aos do site (NfseActionForm.tsx). */
export const SUBSTITUTION_REASONS = {
  OUTROS: { code: '99', label: 'Correção de dados da nota (outros)' },
  DESENQUADRAMENTO_SIMPLES: { code: '01', label: 'Desenquadramento do Simples Nacional' },
  ENQUADRAMENTO_SIMPLES: { code: '02', label: 'Enquadramento no Simples Nacional' },
  INCLUSAO_IMUNIDADE: { code: '03', label: 'Inclusão retroativa de imunidade ou isenção' },
  EXCLUSAO_IMUNIDADE: { code: '04', label: 'Exclusão retroativa de imunidade ou isenção' },
  REJEICAO_TOMADOR: { code: '05', label: 'Rejeição pelo tomador ou intermediário' },
} as const;

/** RN11: motivos do cancelamento; rótulos iguais aos do site. */
export const CANCEL_REASONS = {
  ERRO_EMISSAO: { code: '1', label: 'Erro na emissão' },
  SERVICO_NAO_PRESTADO: { code: '2', label: 'Serviço não prestado' },
  OUTROS: { code: '9', label: 'Outros' },
} as const;

export const NFSE_TEXT = {
  manyNotes: (pedido: string) => `O pedido ${pedido} tem mais de uma nota. Diga o número da nota que quer cancelar.`, // M10
  notOfOrder: (numero: string, pedido: string) => `A NFS-e ${numero} não é do pedido ${pedido}.`, // M11
  noActive: (pedido: string, acao: 'cancelar' | 'corrigir') => `O pedido ${pedido} não tem NFS-e autorizada para ${acao}.`, // M12
  oneEmission: 'Só consigo emitir uma nota por confirmação. Vamos uma de cada vez.', // M13a
  correctionNeedsEmission: 'Para corrigir a nota, a emissão da substituta precisa ir junto, na mesma confirmação.', // M13b
  cancelAlone: 'Cancelamento de nota não pode ir junto com emissão ou correção. Faça em confirmações separadas.', // M13c
  oneEnvironment: 'Separe as notas de produção e de homologação em confirmações diferentes.', // M13d
  followupPromise: 'Assim que a SEFIN responder, eu te aviso aqui.', // 9.2
  homologationSuffix: ' Nota de homologação, sem valor fiscal.',
  noPdfSuffix: ' Se quiser o PDF ou o XML, é só pedir.',
  /** Venda com a chave "Cancelar nota cancela venda" ligada (RN13, mesmo texto do site). */
  saleWillBeCanceled: 'Com a opção "Cancelar nota cancela venda" ligada, quando a SEFIN confirmar o cancelamento, a venda será cancelada e os recebimentos dela serão estornados.',
  saleStaysActive: 'A venda continua ativa porque ainda há outra NFS-e autorizada para ela.',
} as const;

export const joinNumbers = (numbers: readonly string[]) => numbers.length <= 1 ? numbers.join('') : `${numbers.slice(0, -1).join(', ')} e ${numbers[numbers.length - 1]}`;
export const cutText = (text: string, max: number) => text.length <= max ? text : `${text.slice(0, max - 3).trimEnd()}...`;

/** Fatos do desfecho, montados pelo varredor (D17). Sem dado pessoal: pedido, números e o motivo da SEFIN. */
export type FollowupFacts =
  | { kind: 'ISSUE' | 'SUBSTITUTION'; pedido: string; empresa: string; environment: NfseEnvironment; authorized: string[]; rejected: boolean; reason: string | null; original: string | null }
  | { kind: 'CANCELLATION'; pedido: string; empresa: string; environment: NfseEnvironment; number: string; rejected: boolean; reason: string | null };
export type FinalNotice = { code: 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6' | 'M7' | 'M7b'; text: string; outcome: 'AUTHORIZED' | 'PARTIAL' | 'REJECTED' | 'CANCELLED' | 'CANCEL_REJECTED'; pdf: boolean };

/** Aviso final (M1 a M7b). `pdf`: há notas autorizadas desta solicitação para anexar (RN25). */
export function finalNotice(f: FollowupFacts): FinalNotice {
  const motivo = cutText(f.reason ?? '', 700);
  if (f.kind === 'CANCELLATION') {
    return f.rejected
      ? { code: 'M7b', outcome: 'CANCEL_REJECTED', pdf: false, text: `⚠️ O cancelamento da NFS-e ${f.number} do pedido ${f.pedido} foi recusado. Motivo: ${motivo}` }
      : { code: 'M7', outcome: 'CANCELLED', pdf: false, text: `✅ NFS-e ${f.number} do pedido ${f.pedido} cancelada na ${f.empresa}.` };
  }
  const homologation = f.environment === 'HOMOLOGATION' ? NFSE_TEXT.homologationSuffix : '';
  if (!f.authorized.length) {
    return f.kind === 'SUBSTITUTION'
      ? { code: 'M6', outcome: 'REJECTED', pdf: false, text: `⚠️ A NFS-e substituta do pedido ${f.pedido} não foi autorizada. A nota ${f.original} continua valendo. Motivo: ${motivo}` }
      : { code: 'M5', outcome: 'REJECTED', pdf: false, text: `⚠️ A NFS-e do pedido ${f.pedido} não foi autorizada na ${f.empresa}. Motivo: ${motivo}` };
  }
  const numbers = joinNumbers(f.authorized);
  if (f.rejected) return { code: 'M4', outcome: 'PARTIAL', pdf: true, text: `⚠️ Do pedido ${f.pedido}, a NFS-e ${numbers} foi autorizada, mas parte dos serviços não foi. Motivo: ${motivo}${homologation}` };
  if (f.kind === 'SUBSTITUTION') return { code: 'M3', outcome: 'AUTHORIZED', pdf: true, text: `✅ NFS-e substituta ${numbers} do pedido ${f.pedido} autorizada na ${f.empresa}. A nota ${f.original} foi substituída.${homologation}` };
  return f.authorized.length > 1
    ? { code: 'M2', outcome: 'AUTHORIZED', pdf: true, text: `✅ NFS-e ${numbers} do pedido ${f.pedido} autorizadas na ${f.empresa}.${homologation}` }
    : { code: 'M1', outcome: 'AUTHORIZED', pdf: true, text: `✅ NFS-e ${numbers} do pedido ${f.pedido} autorizada na ${f.empresa}.${homologation}` };
}

/** Texto final: sem o PDF anexado (D3, falha do staging ou capacidade), M1 a M4 convidam a pedir o arquivo. */
export const noticeText = (notice: FinalNotice, attached: boolean) => notice.pdf && !attached ? `${notice.text}${NFSE_TEXT.noPdfSuffix}` : notice.text;

/** M8. */
export const waitingNotice = (f: FollowupFacts) => f.kind === 'CANCELLATION'
  ? `⏳ A SEFIN ainda não respondeu sobre o cancelamento da NFS-e ${f.number} do pedido ${f.pedido}. Assim que sair o resultado, eu te aviso.`
  : `⏳ A SEFIN ainda não respondeu sobre a NFS-e do pedido ${f.pedido}. Assim que sair o resultado, eu te aviso.`;

/** M9. */
export const expiredNotice = (f: FollowupFacts) => f.kind === 'CANCELLATION'
  ? `A SEFIN ainda não deu o resultado do cancelamento da NFS-e ${f.number}. Acompanhe no GestãoNF, em Portal de Serviços.`
  : `A SEFIN ainda não deu o resultado da NFS-e do pedido ${f.pedido}. Acompanhe no GestãoNF, em Portal de Serviços.`;
```

- [ ] **Step 4: Implementar `backend/src/assistant/tools/nfse-batch.ts`**

```ts
// Regras de composição do lote fiscal e pergunta da proposta (Spec Nero NFS-e D15, RN15 a RN20). Funções puras.
import type { ProposalQuestion } from '../actions/action-summary.js';
import { NFSE_TEXT } from '../nfse-texts.js';
import type { OperationResult } from './types.js';

type Proposed = { tool: string; args: Record<string, unknown> };
/** Número do pedido como o schema aceita ("12345", "#12345", "pedido 12345"); `$ref` ou outro formato: null. */
const orderOf = (args: Record<string, unknown>) => {
  const raw = args.numero_pedido;
  return typeof raw === 'string' ? raw.trim().match(/^(?:pedido\s*)?#?\s*(\d{5})$/i)?.[1] ?? null : null;
};
const indexes = (operations: Proposed[], tool: string) => operations.flatMap((operation, index) => operation.tool === tool ? [index] : []);

/** RN15 a RN17: verificadas antes do ensaio e de novo na confirmação. Devolve o texto da violação (M13a a M13c) ou null. */
export function fiscalBatchViolation(operations: Proposed[]): string | null {
  const emits = indexes(operations, 'emitir_nfse');
  const corrections = indexes(operations, 'corrigir_nfse');
  const cancels = indexes(operations, 'cancelar_nfse');
  if (cancels.length && (emits.length || corrections.length)) return NFSE_TEXT.cancelAlone;
  if (emits.length > 1 || corrections.length > 1) return NFSE_TEXT.oneEmission;
  if (corrections.length) {
    const [correction] = corrections;
    const [emit] = emits;
    const order = orderOf(operations[correction].args);
    if (emit === undefined || emit < correction || !order || orderOf(operations[emit].args) !== order) return NFSE_TEXT.correctionNeedsEmission;
  }
  return null;
}

/** RN18: todas as operações fiscais do lote no mesmo ambiente, conferido depois do ensaio (M13d). */
export function environmentViolation(results: readonly OperationResult[]): string | null {
  return new Set(results.flatMap((result) => result.fiscal ? [result.fiscal.environment] : [])).size > 1 ? NFSE_TEXT.oneEnvironment : null;
}

/** RN20: a pergunta segue a operação fiscal do lote (efeito irreversível); sem ela, "Posso gravar?". */
export function proposalQuestion(results: readonly OperationResult[]): ProposalQuestion {
  const fiscal = results.flatMap((result) => result.fiscal ? [result.fiscal] : []);
  if (!fiscal.length) return 'Posso gravar?';
  const cancels = fiscal.filter((item) => item.kind === 'CANCELLATION').length;
  const base = cancels ? (cancels > 1 ? 'Cancelar notas' : 'Cancelar nota')
    : fiscal.some((item) => item.kind === 'SUBSTITUTION') ? 'Substituir nota'
    : (fiscal.find((item) => item.kind === 'ISSUE')?.notes ?? 1) > 1 ? 'Emitir notas' : 'Emitir nota';
  return `${base}${fiscal[0].environment === 'HOMOLOGATION' ? ' de homologação' : ''}?` as ProposalQuestion;
}
```

- [ ] **Step 5: Rodar e conferir travessão**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-rules.test.ts && LC_ALL=C.UTF-8 grep -nP "\x{2013}|\x{2014}" src/assistant/nfse-texts.ts src/assistant/tools/nfse-batch.ts`
Expected: PASS; o grep não imprime nada.

- [ ] **Step 6: Não commitar.** Fim da Etapa 2: acionar o Revisor.

---

# Etapa 3. Operações e lote

### Task 10A: Ordem única de locks na emissão do Nero (D23)

Lacuna apontada pelo Revisor na Etapa 1: a prévia (FK em `nfse_previews`) e o build travavam venda e cadastros antes da empresa, até no lote simples, e o deadlock podia cair no site (500).

**Files:**
- Modify: `backend/src/fiscal/company-fiscal-lock.ts` (nova função)
- Modify: `backend/src/fiscal/nfse-issuance.service.ts:73` e `:111-112`
- Modify: `backend/tests/nfse-fixtures.ts` (acrescentar 3 helpers ao fim)
- Test: `backend/tests/nfse-production.test.ts` (acrescentar)

- [ ] **Step 1: Helpers de teste** (ao fim de `nfse-fixtures.ts`; importe `sql` de `drizzle-orm` e `lockCompanyForFiscalWork` de `../src/fiscal/company-fiscal-lock.js`):

```ts
/** Segura a trava fiscal da empresa noutra conexão, como uma emissão do site no meio da transação (Spec Nero NFS-e D23). */
export async function holdCompanyLock(db: TestDb, companyId: string) {
  let open!: () => void;
  const gate = new Promise<void>((resolve) => { open = resolve; });
  let ready!: () => void;
  const locked = new Promise<void>((resolve) => { ready = resolve; });
  const done = db.transaction(async (tx) => { await lockCompanyForFiscalWork(tx as never, companyId); ready(); await gate; });
  await locked;
  return { release: async () => { open(); await done; } };
}

/** Espera alguma conexão deste banco ficar parada numa trava. Condição consultada no banco, com limite de 2 s; não é espera cega. */
export async function waitForLockWait(db: TestDb) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const rows = await db.execute<{ n: number }>(sql`select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`);
    if (rows[0].n > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('Nenhuma transação ficou esperando a trava');
}

/** A venda não tem trava de linha de outra transação: FOR UPDATE NOWAIT passa (55P03 = ocupada). */
export async function saleRowIsFree(db: TestDb, saleId: string) {
  try {
    await db.transaction(async (tx) => { await tx.execute(sql`select id from sales where id = ${saleId} for update nowait`); });
    return true;
  } catch (error) {
    const code = (error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code;
    if (code === '55P03') return false;
    throw error;
  }
}
```

- [ ] **Step 2: Teste que falha** (em `nfse-production.test.ts`, depois do describe `emissão na transação do chamador (Spec Nero NFS-e D12)`):

```ts
describe('ordem de locks da emissão do Nero (Spec Nero NFS-e D23)', () => {
  it('emitInTx trava a empresa antes de tocar na venda: com a empresa ocupada, a venda segue livre', async () => {
    const world = await createWorld(db);
    const sale = await createConfirmedSale(db, world);
    const services = fiscalServices(db, world);
    const site = await holdCompanyLock(db, world.company);
    const nero = db.transaction((tx) => services.issuance.emitInTx(tx, world.company, world.owner, sale.id, randomUUID()));
    await waitForLockWait(db);
    expect(await saleRowIsFree(db, sale.id)).toBe(true);
    await site.release();
    await expect(nero).resolves.toMatchObject({ kind: 'ISSUE' });
  });
});
```

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts -t "ordem de locks"`
Expected: FAIL (`saleRowIsFree` devolve false: a prévia já segura KEY SHARE na venda).

- [ ] **Step 3: Implementar.** Em `company-fiscal-lock.ts` (importe `companies` do schema):

```ts
/**
 * D8 e D23 do Nero: trava exclusiva da empresa para trabalho fiscal. NO KEY UPDATE não bloqueia inserts com FK para a empresa.
 * Ordem única em todo caminho fiscal: empresa → venda → série → cadastros. Reentrante na mesma transação.
 */
export async function lockCompanyForFiscalWork(db: Db, companyId: string) {
  await db.select({ id: companies.id }).from(companies).where(eq(companies.id, companyId)).for('no key update');
}
```

Em `nfse-issuance.service.ts`:
- a l.73 vira `await lockCompanyForFiscalWork(tx, companyId);`
- em `emitInTx`, antes de `createInTx`, entra:

```ts
    // D23: empresa primeiro, antes da prévia (cuja FK trava a venda) e dos cadastros lidos no build; mesma ordem do site.
    await lockCompanyForFiscalWork(tx, companyId);
```

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nfse-sale-auto-cancel.test.ts && npm run typecheck`
Expected: PASS (T1 sem mudança: o site já travava a empresa primeiro).

- [ ] **Step 5: Não commitar.** O teste do Revisor no scratchpad (`zz-revisor-deadlock.test.ts`) não vira permanente: ele chama `createInTx` fora de `emitInTx`, sequência que deixa de existir.

### Task 11: Kit de teste e `emitir_nfse` (T2 e T3)

**Files:**
- Create: `backend/tests/helpers/nero-nfse-kit.ts`
- Create: `backend/src/assistant/tools/nfse-operations.ts`
- Test: `backend/tests/nero-nfse-operations.test.ts` (novo)

- [ ] **Step 1: Kit de teste `backend/tests/helpers/nero-nfse-kit.ts`**

```ts
// Ambiente do Nero NFS-e: canal WAHA real (conexão, vínculo, empresa vinculada, conversa e entrada de origem), serviços fiscais reais
// sobre o banco isolado e registro só com as ferramentas usadas. O transporte não existe: as saídas ficam na fila.
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import * as s from '@gestaonf/database/schema';
import { ActionService } from '../../src/assistant/actions/action.service.js';
import { ConversationService } from '../../src/assistant/conversation.service.js';
import type { NeroDocumentDelivery } from '../../src/assistant/documents/document-delivery.js';
import { loadExecutionContext, type ExecutionContext } from '../../src/assistant/execution-context.js';
import { ToolRegistry } from '../../src/assistant/tools/registry.js';
import { createSaleOperation } from '../../src/assistant/tools/sale-operations.js';
import { editSaleOperation } from '../../src/assistant/tools/sale-edit-operation.js';
import { emitNfseOperation } from '../../src/assistant/tools/nfse-operations.js';
import { WhatsAppOutboundService } from '../../src/whatsapp/whatsapp-outbound.service.js';
import { fiscalServices, salesService, sefinStub, type NationalCall, type SefinRequest, type TestDb, type World } from '../nfse-fixtures.js';
import { RecordingDelivery } from './nero-xml-kit.js';

const digits = (size: number) => Array.from({ length: size }, () => Math.floor(Math.random() * 10)).join('');

/** Conexão WAHA ativa, vínculo do titular, empresa vinculada, conversa aberta com a empresa no escopo, entrada de origem e execução. */
export async function wahaChannel(db: TestDb, world: World) {
  const sender = `5511${digits(9)}`;
  const activationId = randomUUID();
  const [connection] = await db.insert(s.whatsappConnections).values({ provider: 'WAHA', wahaSession: `s${digits(8)}`, wahaAccountId: `55${digits(11)}@c.us`,
    displayPhoneNumber: `55${digits(11)}`, status: 'ACTIVE', graphApiVersion: null, activationId, activatedAt: new Date() }).returning();
  const [link] = await db.insert(s.whatsappLinks).values({ connectionId: connection.id, userId: world.owner, senderId: sender, phoneE164: `+${sender}` }).returning();
  const [challenge] = await db.insert(s.whatsappLinkChallenges).values({ connectionId: connection.id, userId: world.owner, companyId: world.company,
    tokenHash: randomUUID().replace(/-/g, '').padEnd(64, '0'), status: 'CONFIRMED', candidateSenderId: sender, expiresAt: new Date(Date.now() + 600_000), confirmedAt: new Date() }).returning();
  const [companyLink] = await db.insert(s.whatsappLinkCompanies).values({ linkId: link.id, connectionId: connection.id, userId: world.owner, companyId: world.company, challengeId: challenge.id }).returning();
  const [conversation] = await db.insert(s.neroConversations).values({ linkId: link.id, userId: world.owner, status: 'ACTIVE', companyScope: [companyLink.id], activationId }).returning();
  const [inbox] = await db.insert(s.whatsappInboxEvents).values({ connectionId: connection.id, providerMessageId: randomUUID(), senderId: sender, chatId: `${sender}@c.us`,
    activationId, eventType: 'MESSAGE', messageType: 'text', messageText: 'sim', payload: {} }).returning();
  const [run] = await db.insert(s.assistantRuns).values({ inboxEventId: inbox.id, linkId: link.id, companyId: world.company, userId: world.owner, model: 'test' }).returning();
  return { connectionId: connection.id, activationId, sender, chatId: `${sender}@c.us`, linkId: link.id, companyLinkId: companyLink.id, conversationId: conversation.id, inboxEventId: inbox.id, runId: run.id };
}
export type WahaChannel = Awaited<ReturnType<typeof wahaChannel>>;

export async function nfseNero(db: TestDb, world: World, options: { call?: NationalCall; delivery?: NeroDocumentDelivery } = {}) {
  const calls: SefinRequest[] = [];
  const fiscal = fiscalServices(db, world, options.call ?? sefinStub(calls));
  const sales = salesService(db);
  const delivery = options.delivery ?? new RecordingDelivery();
  const outbound = new WhatsAppOutboundService(fiscal.database);
  const conversations = new ConversationService(fiscal.database);
  const registry = new ToolRegistry()
    .registerWrite(createSaleOperation(sales))
    .registerWrite(editSaleOperation(sales))
    .registerWrite(emitNfseOperation(fiscal.issuance));
  const actions = new ActionService(fiscal.database, registry);
  const channel = await wahaChannel(db, world);
  /** Contexto da empresa; por padrão com `replyTo` (confirmação WAHA). */
  const context = async (userId = world.owner, opts: { replyTo?: boolean } = {}): Promise<ExecutionContext> => {
    const ctx = await loadExecutionContext(db, { channel: 'WHATSAPP', confirmation: 'TEXT', userId, companyId: world.company, companyLinkId: channel.companyLinkId,
      companyName: 'Empresa Teste', linkId: channel.linkId, conversationId: channel.conversationId, runId: channel.runId });
    if (!ctx) throw new Error('Usuário sem acesso à empresa do contexto');
    return opts.replyTo === false ? ctx : { ...ctx, replyTo: { inboxEventId: channel.inboxEventId } };
  };
  /** Processa as DPS da solicitação contra a SEFIN simulada (autoriza por padrão). */
  const authorize = async (emissionId: string) => {
    for (const dps of await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emissionId))) await fiscal.processor.process(world.company, dps.id);
  };
  const read = (ctx: ExecutionContext, name: string) => {
    const tool = registry.readTools(ctx).find((item) => item.name === name);
    if (!tool) throw new Error(`Ferramenta ${name} indisponível neste contexto`);
    return (args: unknown) => tool.run(ctx, args);
  };
  return { fiscal, sales, delivery, outbound, conversations, registry, actions, channel, context, authorize, read, calls };
}
export type NfseNero = Awaited<ReturnType<typeof nfseNero>>;
```

Se o insert de `whatsappConnections`, `whatsappLinks` ou `neroConversations` exigir outra coluna obrigatória, copie o valor usado em `tests/helpers/nero-multicompany-kit.ts:190-201` (mesmo padrão).

- [ ] **Step 2: Testes que falham (T2 e T3)**

Crie `backend/tests/nero-nfse-operations.test.ts`:

```ts
// Operações fiscais do Nero (Spec Nero NFS-e 8.1 a 8.3, T2 a T5, T7, T11, T12).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import * as s from '@gestaonf/database/schema';
import { operationKey } from '../src/assistant/actions/action.service.js';
import { money } from '../src/assistant/nero-format.js';
import { formatTaxId } from '../src/assistant/tools/write-support.js';
import { NFSE_MESSAGES } from '../src/fiscal/nfse-messages.js';
import { nfseNero, type NfseNero } from './helpers/nero-nfse-kit.js';
import { proposed, refused } from './helpers/nero-xml-kit.js';
import { addSeries, createConfirmedSale, createIsolatedDatabase, createWorld, CUSTOMER_TAX_ID, restoreProduction, seedEmission, setCompanyEnvironment, setMeEpp,
  withoutProductionPackage, type World } from './nfse-fixtures.js';

let env: Awaited<ReturnType<typeof createIsolatedDatabase>>;
beforeAll(async () => { env = await createIsolatedDatabase('nero_nfse_ops'); });
afterAll(async () => { await env?.drop(); });

const emit = (numero_pedido: unknown) => ({ tool: 'emitir_nfse', args: { numero_pedido } });
const DASH = /[\u2013\u2014]/;
const CHANGED = 'O resultado desta operação mudou desde o resumo. Peça uma nova proposta para conferir antes de confirmar.';
async function fiscalCounts(world: World) {
  const byCompany = <T extends { companyId: unknown }>(table: T) => env.db.select().from(table as never).where(eq((table as unknown as { companyId: typeof s.nfseDps.companyId }).companyId, world.company));
  return {
    previews: (await byCompany(s.nfsePreviews)).length, emissions: (await byCompany(s.nfseEmissionRequests)).length, dps: (await byCompany(s.nfseDps)).length,
    events: (await byCompany(s.nfseDocumentEvents)).length, followups: (await byCompany(s.neroNfseFollowups)).length,
    outbox: (await env.db.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.topic, 'nfse.process'))).length,
    nextNumber: (await byCompany(s.nfseSeries) as Array<{ nextNumber: bigint }>)[0].nextNumber,
  };
}
async function setup() {
  const world = await createWorld(env.db);
  const sale = await createConfirmedSale(env.db, world);
  const nero = await nfseNero(env.db, world);
  return { world, sale, nero, ctx: await nero.context() };
}

describe('emitir_nfse: ensaio (T2)', () => {
  it('propõe com o resumo determinístico e não grava nada', async () => {
    const { world, sale, nero, ctx } = await setup();
    const before = await fiscalCounts(world);
    const p = proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)]));
    expect(p.summary).toContain(`1. Emitir NFS-e do pedido ${sale.orderCode} para Cliente Teste (${formatTaxId(CUSTOMER_TAX_ID)}), ${money('100.00')}, competência 01/12/2026 (data da venda): Consultoria. Ambiente: homologação (teste, sem valor fiscal).`);
    expect(p.summary).not.toMatch(DASH);
    expect(await fiscalCounts(world)).toEqual(before);
  });

  it('ME/EPP sem alíquota: TOTAL_TAX_REQUIRED com a mensagem do site; com alíquota, passa', async () => {
    const { world, sale, nero, ctx } = await setup();
    await setMeEpp(env.db, world, null);
    expect(refused(await nero.actions.propose(ctx, [emit(sale.orderCode)]))).toMatchObject({ kind: 'VALIDATION', operation: 'emitir_nfse',
      message: expect.stringContaining('Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa.') });
    await setMeEpp(env.db, world, '6.0000');
    proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)]));
  });

  it('nota real indisponível, empresa travada, competência 2027 e serviços já autorizados', async () => {
    const { world, sale, nero, ctx } = await setup();
    await addSeries(env.db, world, 'PRODUCTION');
    await setCompanyEnvironment(env.db, world, 'PRODUCTION');
    withoutProductionPackage();
    try {
      expect(refused(await nero.actions.propose(ctx, [emit(sale.orderCode)])).message).toContain(NFSE_MESSAGES.PRODUCTION_UNAVAILABLE);
    } finally { restoreProduction(); }
    await setCompanyEnvironment(env.db, world, 'HOMOLOGATION');
    const other = await createConfirmedSale(env.db, world);
    const pending = await seedEmission(env.db, world, other, { dpsStatus: 'RESERVED', number: 50 });
    expect(refused(await nero.actions.propose(ctx, [emit(sale.orderCode)])).message).toContain('Nota travada, aguarde.');
    await env.db.update(s.nfseDps).set({ status: 'REJECTED' }).where(eq(s.nfseDps.id, pending.dps.id));
    await env.db.update(s.saleItems).set({ performedOn: '2027-01-04' }).where(eq(s.saleItems.saleId, sale.id));
    expect(refused(await nero.actions.propose(ctx, [emit(sale.orderCode)])).message).toContain(NFSE_MESSAGES.COMPETENCE_2027_UNSUPPORTED);
    const done = await createConfirmedSale(env.db, world);
    await seedEmission(env.db, world, done, { dpsStatus: 'AUTHORIZED', number: 51 });
    expect(refused(await nero.actions.propose(ctx, [emit(done.orderCode)])).message).toContain('já possuem NFS-e autorizada');
  });
});

describe('emitir_nfse: confirmação (T3)', () => {
  it('cria a solicitação com a chave da operação e o acompanhamento no mesmo commit', async () => {
    const { world, sale, nero, ctx } = await setup();
    const p = proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)]));
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'EXECUTED', labels: [`Emissão da NFS-e do pedido ${sale.orderCode} enviada à SEFIN`] });
    const [emission] = await env.db.select().from(s.nfseEmissionRequests).where(eq(s.nfseEmissionRequests.saleId, sale.id));
    expect(emission).toMatchObject({ requestKey: operationKey(p.actionId, 0), createdByUserId: world.owner, kind: 'ISSUE' });
    const followups = await env.db.select().from(s.neroNfseFollowups).where(eq(s.neroNfseFollowups.emissionRequestId, emission.id));
    expect(followups).toMatchObject([{ kind: 'ISSUE', status: 'PENDING', assistantActionId: p.actionId, originInboxEventId: nero.channel.inboxEventId, conversationId: nero.channel.conversationId }]);
  });

  it('sem replyTo (canal Meta) não cria acompanhamento', async () => {
    const { sale, nero } = await setup();
    const ctx = await nero.context(undefined, { replyTo: false });
    const p = proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)]));
    await nero.actions.confirm(p.actionId, ctx);
    expect(await env.db.select().from(s.neroNfseFollowups).where(eq(s.neroNfseFollowups.assistantActionId, p.actionId))).toHaveLength(0);
  });

  it('duas confirmações simultâneas geram uma emissão e um acompanhamento', async () => {
    const { world, sale, nero, ctx } = await setup();
    const p = proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)]));
    const outcomes = await Promise.all([nero.actions.confirm(p.actionId, ctx), nero.actions.confirm(p.actionId, ctx)]);
    expect(outcomes.map((outcome) => outcome.status).sort()).toEqual(['ALREADY_EXECUTED', 'EXECUTED']);
    expect((await fiscalCounts(world)).emissions).toBe(1);
    expect((await fiscalCounts(world)).followups).toBe(1);
  });

  it('RETRYABLE desfaz tudo; a nova confirmação usa as mesmas chaves e não duplica', async () => {
    const { world, sale, nero, ctx } = await setup();
    let failures = 1;
    nero.registry.registerWrite({ kind: 'WRITE', name: 'falha_uma_vez', permission: 'sales.access', description: 'teste', schema: z.object({}).strict(),
      summarize: () => 'Falha simulada', execute: async () => { if (failures-- > 0) throw new Error('falha simulada'); return { entityId: null, label: 'ok', summary: 'Passo de teste' }; } });
    const p = proposed(await nero.actions.propose(ctx, [emit(sale.orderCode), { tool: 'falha_uma_vez', args: {} }]));
    failures = 1;
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'RETRYABLE' });
    expect(await fiscalCounts(world)).toMatchObject({ emissions: 0, followups: 0, previews: 0 });
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    const emissions = await env.db.select().from(s.nfseEmissionRequests).where(and(eq(s.nfseEmissionRequests.companyId, world.company), eq(s.nfseEmissionRequests.saleId, sale.id)));
    expect(emissions).toMatchObject([{ requestKey: operationKey(p.actionId, 0) }]);
    expect((await fiscalCounts(world)).followups).toBe(1);
  });
});
```

O `failures` começa em 1, mas o ensaio da proposta já o consome; por isso o teste o recarrega antes da primeira confirmação. O `fiscalCounts` usa um cast para reaproveitar o filtro por empresa; se o typecheck reclamar, troque por consultas explícitas por tabela (mesma contagem).

- [ ] **Step 3: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts`
Expected: FAIL (módulo `nfse-operations` inexistente).

- [ ] **Step 4: Implementar `backend/src/assistant/tools/nfse-operations.ts` (parte comum e `emitir_nfse`)**

```ts
// Operações fiscais do Nero (Spec Nero NFS-e 8.1 a 8.3): emitir, corrigir (abrir a substituição) e cancelar NFS-e.
// O domínio decide modo, ambiente e regras; aqui ficam a identificação do pedido e da nota, o resumo, a confirmationKey e o acompanhamento.
import { NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { neroNfseFollowups, nfseDocuments, saleItems, sales } from '@gestaonf/database/schema';
import { canonicalJson, fiscalContent } from '../../fiscal/nfse-fiscal-content.js';
import type { NfseEnvironment } from '../../fiscal/nfse-environments.js';
import type { NfseIssuanceService } from '../../fiscal/nfse-issuance.service.js';
import type { NfsePreview } from '../../fiscal/nfse.types.js';
import { amount, cents } from '../../sales/sales-money.js';
import type { DbExecutor } from '../db-types.js';
import type { ExecutionContext } from '../execution-context.js';
import { brDate, money } from '../nero-format.js';
import { cutText, ENVIRONMENT_TEXT } from '../nfse-texts.js';
import { findSale, orderNumber } from './sale-support.js';
import type { OperationOptions, WriteOperation } from './types.js';
import { requireTransaction } from './user-operations.js';
import { formatTaxId } from './write-support.js';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const isUuid = (value: string) => z.uuid().safeParse(value).success;

/** Pedido pelo número ou, com `{"$ref": n}` resolvido pelo servidor, pelo id da venda criada no mesmo lote (RN1). */
async function saleOf(tx: DbExecutor, companyId: string, ref: string) {
  if (!isUuid(ref)) return { sale: await findSale(tx, companyId, ref), fromRef: false };
  const [sale] = await tx.select().from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, ref))).limit(1);
  if (!sale) throw new NotFoundException('Pedido não encontrado');
  return { sale, fromRef: true };
}

/**
 * Acompanhamento (D17), gravado no commit da confirmação. Só fora do ensaio e só com a entrada de origem (confirmação WAHA, D18).
 * A UNIQUE por alvo impede duplicata; o conflito não falha a confirmação.
 */
async function insertFollowup(tx: DbExecutor, ctx: ExecutionContext, options: OperationOptions,
  target: { kind: 'ISSUE' | 'SUBSTITUTION'; emissionRequestId: string } | { kind: 'CANCELLATION'; documentEventId: string }) {
  if (options.dryRun || !ctx.replyTo || !options.actionId) return;
  await tx.insert(neroNfseFollowups).values({ companyId: ctx.companyId, userId: ctx.userId, assistantActionId: options.actionId, linkId: ctx.linkId,
    companyLinkId: ctx.companyLinkId, conversationId: ctx.conversationId, originInboxEventId: ctx.replyTo.inboxEventId, ...target }).onConflictDoNothing();
}

const SERVICES_MAX = 120;
/** Linha do resumo da emissão (9.1): tomador, valor, competência, serviços e ambiente, tudo do snapshot que será emitido. */
async function emissionSummary(tx: DbExecutor, companyId: string, preview: NfsePreview, where: string, environment: NfseEnvironment, original: string | null) {
  const itemIds = preview.groups.flatMap((group) => group.items.map((item) => item.id));
  const [withoutDate] = itemIds.length ? await tx.select({ id: saleItems.id }).from(saleItems)
    .where(and(eq(saleItems.companyId, companyId), inArray(saleItems.id, itemIds), isNull(saleItems.performedOn))).limit(1) : [];
  const competence = [...new Set(preview.groups.map((group) => group.competence))].sort().map(brDate).join(' e ');
  const total = money(amount(preview.groups.reduce((sum, group) => sum + cents(group.totalAmount), 0n)));
  const services = cutText([...new Set(preview.groups.flatMap((group) => group.items.map((item) => item.name)))].join(', '), SERVICES_MAX);
  const customer = `${preview.customer.name} (${preview.customer.taxId ? formatTaxId(preview.customer.taxId) : 'sem CPF/CNPJ'})`;
  const ambiente = `Ambiente: ${ENVIRONMENT_TEXT[environment]}.`;
  if (preview.substitution) return `Emitir a NFS-e substituta da nota ${original} ${where} para ${customer}, ${total}, competência ${competence}: ${services}. ${ambiente}`;
  const what = preview.groups.length > 1 ? `Emitir ${preview.groups.length} NFS-e` : 'Emitir NFS-e';
  return `${what} ${where} para ${customer}, ${total}, competência ${competence}${withoutDate ? ' (data da venda)' : ''}: ${services}. ${ambiente}`;
}

const emitArgs = z.object({ numero_pedido: z.union([z.uuid(), orderNumber]) }).strict();

/** 8.1: o modo (normal ou substituta), o ambiente e a permissão do modo vêm do domínio (RN3, RN4); o modelo só indica o pedido. */
export function emitNfseOperation(issuance: NfseIssuanceService): WriteOperation<z.output<typeof emitArgs>> {
  return {
    kind: 'WRITE', name: 'emitir_nfse', permission: ['sales.nfse_issue', 'sales.nfse_edit'], lockCompanyFirst: true,
    description: 'Emite a NFS-e dos serviços de um pedido confirmado que ainda não têm nota. Se o pedido estiver com correção aberta, emite a substituta. Para lançar e emitir junto, use {"$ref": n} da criar_venda do mesmo lote. dados: {"numero_pedido": "12345"} ou {"numero_pedido": {"$ref": n}}.',
    schema: emitArgs,
    summarize: (args) => typeof args.numero_pedido === 'string' ? `Emitir NFS-e do pedido ${args.numero_pedido}` : 'Emitir NFS-e da venda acima',
    async execute(db, ctx, args, options) {
      const tx = requireTransaction(db);
      const { sale, fromRef } = await saleOf(tx, ctx.companyId, args.numero_pedido);
      const emission = await issuance.emitInTx(tx, ctx.companyId, ctx.userId, sale.id, options.idempotencyKey);
      const [original] = emission.substitutesDocumentId ? await tx.select({ number: nfseDocuments.number }).from(nfseDocuments)
        .where(and(eq(nfseDocuments.companyId, ctx.companyId), eq(nfseDocuments.id, emission.substitutesDocumentId))).limit(1) : [];
      await insertFollowup(tx, ctx, options, { kind: emission.kind, emissionRequestId: emission.emissionId });
      return {
        entityId: emission.emissionId,
        label: `Emissão da NFS-e do pedido ${sale.orderCode} enviada à SEFIN`,
        summary: await emissionSummary(tx, ctx.companyId, emission.preview, fromRef ? 'da venda acima' : `do pedido ${sale.orderCode}`, emission.environment, original?.number ?? null),
        // D14 (+ alíquota congelada): série e número ficam fora; tomador, valores, ambiente, modo e alíquota do Simples, dentro.
        confirmationKey: sha256(canonicalJson({ kind: emission.kind, environment: emission.environment, substitutesDocumentId: emission.substitutesDocumentId,
          simplesTotalTaxPercent: emission.preview.simplesTotalTaxPercent ?? null, content: fiscalContent(emission.preview) })),
        fiscal: { kind: emission.kind, environment: emission.environment, notes: emission.preview.groups.length },
        logs: [{ event: 'nero_nfse_emission_requested', companyId: ctx.companyId, emissionId: emission.emissionId, environment: emission.environment, kind: emission.kind }],
      };
    },
  };
}
```

- [ ] **Step 5: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts`
Expected: PASS (7 testes).

- [ ] **Step 6: Não commitar.**

### Task 12: `corrigir_nfse` e o lote da correção (F4, RN7 a RN9, D24)

**Files:**
- Modify: `backend/src/assistant/tools/nfse-operations.ts` (acrescentar)
- Modify: `backend/tests/helpers/nero-nfse-kit.ts` (registrar a operação)
- Test: `backend/tests/nero-nfse-operations.test.ts` (acrescentar)

- [ ] **Step 1: Testes que falham**

Acrescente em `nero-nfse-operations.test.ts` (importe `emitAndAuthorize` de `./nfse-fixtures.js`):

```ts
const correct = (numero_pedido: string, justificativa = 'Descrição do serviço saiu errada na nota', motivo = 'OUTROS') =>
  ({ tool: 'corrigir_nfse', args: { numero_pedido, motivo, justificativa } });

describe('corrigir_nfse (F4, RN7 a RN9)', () => {
  it('lote corrigir + alterar_venda + emitir: resumo, uma confirmação, substituta e acompanhamento', async () => {
    const { world, sale, nero, ctx } = await setup();
    const { document } = await emitAndAuthorize(nero.fiscal, world, sale.id);
    const p = proposed(await nero.actions.propose(ctx, [correct(sale.orderCode), { tool: 'alterar_venda', args: { numero_pedido: sale.orderCode, observacoes: 'Revisão anual do contrato' } }, emit(sale.orderCode)]));
    expect(p.summary).toContain(`1. Abrir a correção da NFS-e ${document.number} do pedido ${sale.orderCode}. Motivo: Correção de dados da nota (outros). Justificativa: "Descrição do serviço saiu errada na nota"`);
    expect(p.summary).toContain(`3. Emitir a NFS-e substituta da nota ${document.number} do pedido ${sale.orderCode} para Cliente Teste`);
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'EXECUTED', labels: [`Correção da NFS-e ${document.number} aberta`, expect.any(String), `Emissão da NFS-e do pedido ${sale.orderCode} enviada à SEFIN`] });
    const [substitute] = await env.db.select().from(s.nfseEmissionRequests).where(and(eq(s.nfseEmissionRequests.saleId, sale.id), eq(s.nfseEmissionRequests.kind, 'SUBSTITUTION')));
    expect(substitute.substitutesDocumentId).toBe(document.id);
    const [row] = await env.db.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.id, document.id));
    expect(row).toMatchObject({ substitutionReasonCode: '99', substitutionReasonText: 'Descrição do serviço saiu errada na nota' });
    expect(await env.db.select().from(s.neroNfseFollowups).where(eq(s.neroNfseFollowups.emissionRequestId, substitute.id))).toMatchObject([{ kind: 'SUBSTITUTION' }]);
  });

  it('trava do MEI aparece no ensaio, na emissão, e nada é gravado', async () => {
    const { world, sale, nero, ctx } = await setup();
    const { document } = await emitAndAuthorize(nero.fiscal, world, sale.id);
    const cause = refused(await nero.actions.propose(ctx, [correct(sale.orderCode), { tool: 'alterar_venda', args: { numero_pedido: sale.orderCode, data: '2026-11-20' } }, emit(sale.orderCode)]));
    expect(cause).toMatchObject({ kind: 'VALIDATION', operation: 'emitir_nfse', message: expect.stringContaining('A competência da nota substituta não pode mudar') });
    expect((await env.db.select().from(s.nfseDocuments).where(eq(s.nfseDocuments.id, document.id)))[0].substitutionReasonCode).toBeNull();
  });

  it('M12 sem nota vigente; justificativa normalizada e com limites; motivos mapeados', async () => {
    const { world, sale, nero, ctx } = await setup();
    expect(refused(await nero.actions.propose(ctx, [correct(sale.orderCode), emit(sale.orderCode)])).message).toBe(`O pedido ${sale.orderCode} não tem NFS-e autorizada para corrigir.`);
    await emitAndAuthorize(nero.fiscal, world, sale.id);
    expect(refused(await nero.actions.propose(ctx, [correct(sale.orderCode, 'curta'), emit(sale.orderCode)]))).toMatchObject({ kind: 'VALIDATION', fields: [expect.objectContaining({ path: 'justificativa' })] });
    expect(refused(await nero.actions.propose(ctx, [correct(sale.orderCode, 'x'.repeat(256)), emit(sale.orderCode)]))).toMatchObject({ kind: 'VALIDATION' });
    const p = proposed(await nero.actions.propose(ctx, [correct(sale.orderCode, 'Tomador rejeitou\n a nota emitida', 'REJEICAO_TOMADOR'), emit(sale.orderCode)]));
    expect(p.summary).toContain('Motivo: Rejeição pelo tomador ou intermediário. Justificativa: "Tomador rejeitou a nota emitida"');
  });
});
```

Se `alterar_venda` recusar a troca de `data` num pedido confirmado, troque o segundo teste para `cliente_id` de um segundo cliente (insira um `s.customers` PF com CPF `11144477735`) e espere `'O tomador da nota substituta não pode mudar'`. O que se prova é a trava do domínio no ensaio (RN8, F4).

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts -t "corrigir_nfse"`
Expected: FAIL (`corrigir_nfse` não registrada: `Operação não permitida para o seu usuário`).

- [ ] **Step 3: Implementar**

Em `nfse-operations.ts`, acrescente aos imports `BadRequestException` (de `@nestjs/common`), `NfseDocumentActionsService` (tipo), `asNfseEnvironment` (de `../../fiscal/nfse-environments.js`), `saleFiscalState` (de `../../fiscal/sale-fiscal-state.js`) e `NFSE_TEXT`, `SUBSTITUTION_REASONS` (de `../nfse-texts.js`). Depois:

```ts
/** RN14 e D24: uma frase de 15 a 255 caracteres depois do trim, com as quebras de linha trocadas por espaço. Sempre obrigatória no Nero. */
const justification = z.string().transform((value) => value.replace(/\s*[\r\n]+\s*/g, ' ').trim()).pipe(z.string().min(15).max(255));
const substitutionReason = z.enum(Object.keys(SUBSTITUTION_REASONS) as [keyof typeof SUBSTITUTION_REASONS, ...(keyof typeof SUBSTITUTION_REASONS)[]]);
const correctArgs = z.object({ numero_pedido: orderNumber, motivo: substitutionReason, justificativa: justification }).strict();

/** Documento da nota com o que o resumo e a confirmationKey usam. */
async function documentRow(tx: DbExecutor, companyId: string, documentId: string) {
  const [row] = await tx.select().from(nfseDocuments).where(and(eq(nfseDocuments.companyId, companyId), eq(nfseDocuments.id, documentId))).limit(1);
  if (!row) throw new NotFoundException('NFS-e não encontrada.');
  return row;
}

/**
 * 8.2: abre a substituição da nota vigente do pedido. O domínio confere uma nota só cobrindo todos os itens, a trava da empresa e a
 * venda confirmada (RN7). A emissão da substituta vem no mesmo lote (RN16), com as travas MEI e ME/EPP no ensaio (RN8).
 */
export function correctNfseOperation(actions: NfseDocumentActionsService): WriteOperation<z.output<typeof correctArgs>> {
  return {
    kind: 'WRITE', name: 'corrigir_nfse', permission: 'sales.nfse_edit', lockCompanyFirst: true,
    description: 'Abre a correção (substituição) da NFS-e autorizada de um pedido. Sempre no mesmo lote, nesta ordem: corrigir_nfse, as alterações (alterar_cliente, alterar_servico, alterar_venda) e emitir_nfse do mesmo pedido. dados: {"numero_pedido": "12345", "motivo": "OUTROS" | "DESENQUADRAMENTO_SIMPLES" | "ENQUADRAMENTO_SIMPLES" | "INCLUSAO_IMUNIDADE" | "EXCLUSAO_IMUNIDADE" | "REJEICAO_TOMADOR", "justificativa": uma frase de 15 a 255 caracteres escrita por você só com o que o usuário disse}.',
    schema: correctArgs,
    summarize: (args) => `Abrir a correção da NFS-e do pedido ${String(args.numero_pedido)}`,
    async execute(db, ctx, args) {
      const tx = requireTransaction(db);
      const sale = await findSale(tx, ctx.companyId, args.numero_pedido);
      const state = await saleFiscalState(tx, ctx.companyId, sale.id);
      if (!state.activeDocuments.length) throw new BadRequestException(NFSE_TEXT.noActive(sale.orderCode, 'corrigir'));
      // Com mais de uma nota vigente o domínio recusa (SUBSTITUTION_MULTIPLE_NOTES): a mensagem é a do site.
      const document = await documentRow(tx, ctx.companyId, state.activeDocuments[0].id);
      const reason = SUBSTITUTION_REASONS[args.motivo];
      await actions.openSubstitutionInTx(tx, ctx.companyId, ctx.userId, document.id, { reasonCode: reason.code, reasonText: args.justificativa });
      const environment = asNfseEnvironment(document.environment);
      return {
        entityId: document.id,
        label: `Correção da NFS-e ${document.number} aberta`,
        summary: `Abrir a correção da NFS-e ${document.number} do pedido ${sale.orderCode}. Motivo: ${reason.label}. Justificativa: "${args.justificativa}"`,
        confirmationKey: sha256(`${document.id}:${document.status}:${document.substitutionReasonCode ?? ''}`),
        fiscal: { kind: 'SUBSTITUTION', environment },
        logs: [{ event: 'nero_nfse_substitution_opened', companyId: ctx.companyId, documentId: document.id, documentNumber: document.number, environment, reasonCode: reason.code }],
      };
    },
  };
}
```

Em `tests/helpers/nero-nfse-kit.ts`, importe `correctNfseOperation` e acrescente `.registerWrite(correctNfseOperation(fiscal.actions))` depois do `emitNfseOperation`.

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts`
Expected: PASS.

- [ ] **Step 5: Não commitar.**

### Task 13: `cancelar_nfse` com a chave "Cancelar nota cancela venda" (T7, RN10 a RN13)

**Files:**
- Modify: `backend/src/assistant/tools/nfse-operations.ts` (acrescentar)
- Modify: `backend/tests/helpers/nero-nfse-kit.ts` (registrar a operação)
- Test: `backend/tests/nero-nfse-operations.test.ts` (acrescentar)

- [ ] **Step 1: Testes que falham**

Acrescente (importe `seedMember` de `./helpers/crm-test-env.js`, `setCompanySetting` de `./nfse-fixtures.js`, `NOT_ALLOWED_GUIDANCE` de `../src/permissions/actor.js` e `NFSE_CANCEL_SALE_PERMISSION_MESSAGE` de `@gestaonf/permissions`):

```ts
const cancel = (numero_pedido: string, numero_nota: string | null = null, motivo = 'SERVICO_NAO_PRESTADO', justificativa = 'O serviço não foi prestado ao cliente') =>
  ({ tool: 'cancelar_nfse', args: { numero_pedido, numero_nota, motivo, justificativa } });
const eventsOf = (documentId: string) => env.db.select().from(s.nfseDocumentEvents).where(eq(s.nfseDocumentEvents.documentId, documentId));

describe('cancelar_nfse (T7)', () => {
  it('resumo, motivo mapeado, justificativa normalizada, acompanhamento e idempotência', async () => {
    const { world, sale, nero, ctx } = await setup();
    const { document } = await emitAndAuthorize(nero.fiscal, world, sale.id);
    const p = proposed(await nero.actions.propose(ctx, [cancel(sale.orderCode, null, 'SERVICO_NAO_PRESTADO', 'O serviço não foi\n prestado ao cliente')]));
    expect(p.summary).toContain(`1. Cancelar a NFS-e ${document.number} do pedido ${sale.orderCode} (Cliente Teste, ${money('100.00')}). Motivo: Serviço não prestado. Justificativa: "O serviço não foi prestado ao cliente". Ambiente: homologação (teste, sem valor fiscal).`);
    expect(p.summary).not.toContain('Cancelar nota cancela venda');
    expect(await eventsOf(document.id)).toHaveLength(0);
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'EXECUTED', labels: [`Cancelamento da NFS-e ${document.number} enviado à SEFIN`] });
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'ALREADY_EXECUTED' });
    const events = await eventsOf(document.id);
    expect(events).toMatchObject([{ reasonCode: '2', reasonText: 'O serviço não foi prestado ao cliente', cancelSale: false, requestKey: operationKey(p.actionId, 0), createdByUserId: world.owner }]);
    expect(await env.db.select().from(s.neroNfseFollowups).where(eq(s.neroNfseFollowups.documentEventId, events[0].id))).toMatchObject([{ kind: 'CANCELLATION', status: 'PENDING' }]);
  });

  it('M10 com duas notas, M11 com nota de outro pedido, M12 sem nota; ERRO_EMISSAO e OUTROS', async () => {
    const world = await createWorld(env.db);
    const nero = await nfseNero(env.db, world);
    const ctx = await nero.context();
    const two = await createConfirmedSale(env.db, world, [{ serviceId: world.service.id, amount: '60.00' }, { serviceId: world.secondService.id, amount: '40.00' }]);
    await seedEmission(env.db, world, two, { dpsStatus: 'AUTHORIZED', number: 1, itemIds: [two.items[0].id] });
    await seedEmission(env.db, world, two, { dpsStatus: 'AUTHORIZED', number: 2, itemIds: [two.items[1].id] });
    expect(refused(await nero.actions.propose(ctx, [cancel(two.orderCode)])).message).toBe(`O pedido ${two.orderCode} tem mais de uma nota. Diga o número da nota que quer cancelar.`);
    expect(refused(await nero.actions.propose(ctx, [cancel(two.orderCode, '999')])).message).toBe(`A NFS-e 999 não é do pedido ${two.orderCode}.`);
    expect(proposed(await nero.actions.propose(ctx, [cancel(two.orderCode, '2', 'ERRO_EMISSAO')])).summary).toContain('Cancelar a NFS-e 2 do pedido');
    const none = await createConfirmedSale(env.db, world);
    expect(refused(await nero.actions.propose(ctx, [cancel(none.orderCode)])).message).toBe(`O pedido ${none.orderCode} não tem NFS-e autorizada para cancelar.`);
    expect(refused(await nero.actions.propose(ctx, [cancel(two.orderCode, '1', 'MOTIVO_NOVO')]))).toMatchObject({ kind: 'VALIDATION' });
    expect(proposed(await nero.actions.propose(ctx, [cancel(two.orderCode, '1', 'OUTROS')])).summary).toContain('Motivo: Outros.');
  });

  it('RN13: com a chave ligada o resumo avisa, o pedido leva o retrato e a troca da chave antes de confirmar dá conflito', async () => {
    const { world, sale, nero, ctx } = await setup();
    const { document } = await emitAndAuthorize(nero.fiscal, world, sale.id);
    await setCompanySetting(env.db, world.company, { cancelSaleOnNfseCancel: true });
    const p = proposed(await nero.actions.propose(ctx, [cancel(sale.orderCode)]));
    expect(p.summary).toContain('Com a opção "Cancelar nota cancela venda" ligada, quando a SEFIN confirmar o cancelamento, a venda será cancelada e os recebimentos dela serão estornados.');
    await setCompanySetting(env.db, world.company, { cancelSaleOnNfseCancel: false });
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { message: CHANGED } });
    await setCompanySetting(env.db, world.company, { cancelSaleOnNfseCancel: true });
    const again = proposed(await nero.actions.propose(ctx, [cancel(sale.orderCode)]));
    expect(await nero.actions.confirm(again.actionId, ctx)).toMatchObject({ status: 'EXECUTED' });
    expect(await eventsOf(document.id)).toMatchObject([{ cancelSale: true }]);
  });

  it('permissões: sem Cancelar NFS-e não há ferramenta; com a chave ligada, sem excluir vendas, a recusa é a do site', async () => {
    const { world, sale, nero } = await setup();
    await emitAndAuthorize(nero.fiscal, world, sale.id);
    const reader = await seedMember(env.db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['sales.access']);
    const readerCtx = await nero.context(reader);
    expect(nero.registry.writeOperations(readerCtx).map((operation) => operation.name)).not.toContain('cancelar_nfse');
    expect(refused(await nero.actions.propose(readerCtx, [cancel(sale.orderCode)]))).toMatchObject({ kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE });
    const canceller = await seedMember(env.db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['sales.access', 'sales.nfse_cancel']);
    await setCompanySetting(env.db, world.company, { cancelSaleOnNfseCancel: true });
    expect(refused(await nero.actions.propose(await nero.context(canceller), [cancel(sale.orderCode)]))).toMatchObject({ kind: 'FORBIDDEN', message: NFSE_CANCEL_SALE_PERMISSION_MESSAGE });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts -t "cancelar_nfse"`
Expected: FAIL (operação não registrada).

- [ ] **Step 3: Implementar**

Em `nfse-operations.ts`, acrescente aos imports `nfseDps` (schema), `readCompanySettings` (de `../../companies/company-settings.js`), o tipo `NfseSnapshot` (de `../../fiscal/nfse.types.js`) e `CANCEL_REASONS` (de `../nfse-texts.js`). Depois:

```ts
const cancelReason = z.enum(Object.keys(CANCEL_REASONS) as [keyof typeof CANCEL_REASONS, ...(keyof typeof CANCEL_REASONS)[]]);
const noteNumber = z.string().trim().transform((value) => value.replace(/^#/, '')).pipe(z.string().min(1).max(30));
const cancelArgs = z.object({ numero_pedido: orderNumber, numero_nota: noteNumber.nullish(), motivo: cancelReason, justificativa: justification }).strict();

/**
 * Nota alvo do cancelamento (RN10): pelo número, entre todas as notas do pedido (M11 se não for dele); sem número, a única vigente
 * (M12 sem nenhuma, M10 com mais de uma). Nota já cancelada ou substituída: a recusa é a do domínio (NFSE_NOT_ACTIVE).
 */
async function cancelTarget(tx: DbExecutor, companyId: string, sale: { id: string; orderCode: string }, numero: string | null) {
  if (numero !== null) {
    const [row] = await tx.select({ id: nfseDocuments.id }).from(nfseDocuments)
      .innerJoin(nfseDps, and(eq(nfseDps.companyId, nfseDocuments.companyId), eq(nfseDps.id, nfseDocuments.dpsId)))
      .where(and(eq(nfseDocuments.companyId, companyId), eq(nfseDps.sourceSaleId, sale.id), eq(nfseDocuments.number, numero))).limit(1);
    if (!row) throw new BadRequestException(NFSE_TEXT.notOfOrder(numero, sale.orderCode));
    return row.id;
  }
  const { activeDocuments } = await saleFiscalState(tx, companyId, sale.id);
  if (!activeDocuments.length) throw new BadRequestException(NFSE_TEXT.noActive(sale.orderCode, 'cancelar'));
  if (activeDocuments.length > 1) throw new BadRequestException(NFSE_TEXT.manyNotes(sale.orderCode));
  return activeDocuments[0].id;
}

/** Tomador e valor da nota, do snapshot da DPS que a gerou (grupo pela groupKey): é o que a nota diz, não a venda atual. */
async function noteParty(tx: DbExecutor, companyId: string, dpsId: string) {
  const [dps] = await tx.select({ snapshot: nfseDps.snapshot, groupKey: nfseDps.groupKey }).from(nfseDps)
    .where(and(eq(nfseDps.companyId, companyId), eq(nfseDps.id, dpsId))).limit(1);
  const snapshot = dps?.snapshot as unknown as NfseSnapshot | null;
  const group = snapshot?.groups.find((item) => item.key === dps?.groupKey);
  return { customer: snapshot?.customer.name ?? 'tomador não identificado', total: group ? money(group.totalAmount) : 'valor não identificado' };
}

/**
 * 8.3: pede o cancelamento de uma NFS-e autorizada. O retrato da chave "Cancelar nota cancela venda" (RN13) é lido aqui e vai ao
 * domínio, que confere de novo sob lock, exige excluir vendas e estornar recebimentos quando ela está ligada e grava o evento + outbox.
 */
export function cancelNfseOperation(actions: NfseDocumentActionsService): WriteOperation<z.output<typeof cancelArgs>> {
  return {
    kind: 'WRITE', name: 'cancelar_nfse', permission: 'sales.nfse_cancel', lockCompanyFirst: true,
    description: 'Pede à SEFIN o cancelamento de uma NFS-e autorizada de um pedido. Sozinha na confirmação (sem emitir_nfse nem corrigir_nfse no lote). Se o pedido tiver mais de uma nota, informe numero_nota. dados: {"numero_pedido": "12345", "numero_nota": "123" ou null, "motivo": "ERRO_EMISSAO" | "SERVICO_NAO_PRESTADO" | "OUTROS", "justificativa": uma frase de 15 a 255 caracteres escrita por você só com o que o usuário disse}.',
    schema: cancelArgs,
    summarize: (args) => `Cancelar a NFS-e${args.numero_nota ? ` ${args.numero_nota}` : ''} do pedido ${String(args.numero_pedido)}`,
    async execute(db, ctx, args, options) {
      const tx = requireTransaction(db);
      const sale = await findSale(tx, ctx.companyId, args.numero_pedido);
      const documentId = await cancelTarget(tx, ctx.companyId, sale, args.numero_nota ?? null);
      const { cancelSaleOnNfseCancel: cancelSale } = await readCompanySettings(tx, ctx.companyId);
      const reason = CANCEL_REASONS[args.motivo];
      // O domínio trava empresa, venda e nota (nessa ordem), confere a chave de novo e recusa nota não vigente ou com pedido em andamento.
      const event = await actions.requestCancellationInTx(tx, ctx.companyId, ctx.userId, documentId, options.idempotencyKey,
        { reasonCode: reason.code, reasonText: args.justificativa, cancelSale });
      const document = await documentRow(tx, ctx.companyId, documentId);
      const { activeDocuments } = await saleFiscalState(tx, ctx.companyId, sale.id);
      const lastActive = activeDocuments.every((active) => active.id === documentId);
      const environment = asNfseEnvironment(document.environment);
      const party = await noteParty(tx, ctx.companyId, document.dpsId);
      const effect = cancelSale ? ` ${lastActive ? NFSE_TEXT.saleWillBeCanceled : NFSE_TEXT.saleStaysActive}` : '';
      await insertFollowup(tx, ctx, options, { kind: 'CANCELLATION', documentEventId: event.id });
      return {
        entityId: event.id,
        label: `Cancelamento da NFS-e ${document.number} enviado à SEFIN`,
        summary: `Cancelar a NFS-e ${document.number} do pedido ${sale.orderCode} (${party.customer}, ${party.total}). Motivo: ${reason.label}. Justificativa: "${args.justificativa}". Ambiente: ${ENVIRONMENT_TEXT[environment]}.${effect}`,
        // D14 ajustada: a chave e o efeito na venda entram; com a chave desligada, "última nota" não muda nada e fica fora.
        confirmationKey: sha256(`${document.id}:${document.status}:${cancelSale}:${cancelSale && lastActive}`),
        fiscal: { kind: 'CANCELLATION', environment },
        logs: [{ event: 'nero_nfse_cancel_requested', companyId: ctx.companyId, documentId: document.id, documentNumber: document.number, environment, reasonCode: reason.code, cancelSale }],
      };
    },
  };
}
```

Notas para o Implementador:
- `document.status` é lido depois do insert do evento e continua `AUTHORIZED` (o status só muda quando a SEFIN registra); por isso entra na chave sem oscilar entre ensaio e confirmação.
- Se a chave mudar entre a leitura aqui e o lock do domínio, o domínio lança `SALE_CANCEL_SETTING_CHANGED` (409, CONFLICT). O caso comum (mudança entre proposta e confirmação) cai no CHANGED pela `confirmationKey`, que é o que o teste cobre.
- `Ambiente:` mantém o ponto final porque o texto do efeito, quando existe, vem depois. Sem a chave, a linha termina em `Ambiente: ... fiscal).`.

Em `tests/helpers/nero-nfse-kit.ts`, importe `cancelNfseOperation` e acrescente `.registerWrite(cancelNfseOperation(fiscal.actions))` depois do `correctNfseOperation`.

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts`
Expected: PASS. Se o `world` de `createWorld` não tiver `secondService`, crie o segundo serviço no teste com o mesmo insert usado em `createWorld` (outro nome); o que importa são duas notas vigentes no mesmo pedido.

- [ ] **Step 5: Não commitar.**

### Task 14: Regras do lote e pergunta da proposta no `ActionService` (RN15 a RN20, M13a a M13d)

**Files:**
- Modify: `backend/src/assistant/actions/action.service.ts`
- Test: `backend/tests/nero-nfse-operations.test.ts` (acrescentar)

- [ ] **Step 1: Testes que falham**

```ts
describe('lote fiscal no ActionService (RN15 a RN20)', () => {
  it('M13a a M13c antes do ensaio: nada é ensaiado nem gravado', async () => {
    const { world, sale, nero, ctx } = await setup();
    const other = await createConfirmedSale(env.db, world);
    expect(refused(await nero.actions.propose(ctx, [emit(sale.orderCode), emit(other.orderCode)]))).toMatchObject({ kind: 'VALIDATION', message: NFSE_TEXT.oneEmission });
    expect(refused(await nero.actions.propose(ctx, [correct(sale.orderCode)])).message).toBe(NFSE_TEXT.correctionNeedsEmission);
    expect(refused(await nero.actions.propose(ctx, [cancel(sale.orderCode), emit(other.orderCode)])).message).toBe(NFSE_TEXT.cancelAlone);
    expect(await fiscalCounts(world)).toMatchObject({ emissions: 0, previews: 0 });
  });

  it('M13d depois do ensaio: produção e homologação no mesmo lote', async () => {
    const { world, sale, nero, ctx } = await setup();
    const { document } = await emitAndAuthorize(nero.fiscal, world, sale.id);
    const second = await createConfirmedSale(env.db, world);
    const { document: other } = await emitAndAuthorize(nero.fiscal, world, second.id);
    await env.db.update(s.nfseDocuments).set({ environment: 'PRODUCTION' }).where(eq(s.nfseDocuments.id, other.id));
    expect(refused(await nero.actions.propose(ctx, [cancel(sale.orderCode), cancel(second.orderCode)])).message).toBe(NFSE_TEXT.oneEnvironment);
    expect(await eventsOf(document.id)).toHaveLength(0);
  });

  it('D23: lote com operação fiscal trava a empresa antes da primeira operação, no ensaio e na confirmação', async () => {
    // importe holdCompanyLock, waitForLockWait e saleRowIsFree de ./nfse-fixtures.js
    const { world, sale, nero, ctx } = await setup();
    const batch = [{ tool: 'alterar_venda', args: { numero_pedido: sale.orderCode, observacoes: 'Ordem de locks' } }, emit(sale.orderCode)];
    let site = await holdCompanyLock(env.db, world.company);
    const proposal = nero.actions.propose(ctx, batch);
    await waitForLockWait(env.db);
    expect(await saleRowIsFree(env.db, sale.id)).toBe(true);
    await site.release();
    const p = proposed(await proposal);
    site = await holdCompanyLock(env.db, world.company);
    const confirmation = nero.actions.confirm(p.actionId, ctx);
    await waitForLockWait(env.db);
    expect(await saleRowIsFree(env.db, sale.id)).toBe(true);
    await site.release();
    expect(await confirmation).toMatchObject({ status: 'EXECUTED' });
  });

  it('pergunta da proposta segue a operação fiscal e o ambiente e abre o resumo (RN20)', async () => {
    const { sale, nero, ctx } = await setup();
    const first = (summary: string) => summary.split('\n')[0];
    expect(first(proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)])).summary)).toBe('Emitir nota de homologação na *Empresa Teste*?');
    const plain = proposed(await nero.actions.propose(ctx, [{ tool: 'alterar_venda', args: { numero_pedido: sale.orderCode, observacoes: 'Sem nota' } }]));
    expect(first(plain.summary)).toBe('Posso gravar na *Empresa Teste*?');
  });

  it('confirmação recusa um lote gravado que viole RN15 a RN17 (defesa em profundidade)', async () => {
    const { world, sale, nero, ctx } = await setup();
    const other = await createConfirmedSale(env.db, world);
    const p = proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)]));
    const [row] = await env.db.select().from(s.assistantActions).where(eq(s.assistantActions.id, p.actionId));
    // A confirmação executa a coluna `operations` (action.service.ts:297); é ela que se adultera.
    await env.db.update(s.assistantActions).set({ operations: [...(row.operations ?? []), emit(other.orderCode)] }).where(eq(s.assistantActions.id, p.actionId));
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { message: NFSE_TEXT.oneEmission } });
    expect((await fiscalCounts(world)).emissions).toBe(0);
  });
});
```

A checagem do lote na confirmação roda antes de `runOperations`, então a conferência de versões não interfere.

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts -t "lote fiscal"`
Expected: FAIL.

- [ ] **Step 3: Implementar em `action.service.ts`** (arquivo com mudanças da outra frente: altere só os trechos abaixo)

Imports: `fiscalBatchViolation`, `environmentViolation`, `proposalQuestion` (de `../tools/nfse-batch.js`).

1. `ConfirmResult` (l.24 a 28):

```ts
export type ConfirmResult =
  /** `followups`: só presente quando verdadeiro; a confirmação WAHA criou acompanhamento fiscal e a resposta promete o aviso (9.2). */
  | { status: 'EXECUTED'; labels: string[]; followups?: true }
  | { status: 'ALREADY_EXECUTED'; labels: string[] }
  | { status: 'FAILED' | 'RETRYABLE'; cause: FailureCause; fixedReply?: true }
  | { status: 'NOT_PENDING'; current: string };

const batchFailure = (message: string): FailureCause => ({ kind: 'VALIDATION', operationIndex: null, operation: null, message, fields: [] });
```

2. `propose`: depois da checagem de `MAX_OPERATIONS` e antes do ensaio,

```ts
    // RN15 a RN17: composição do lote fiscal, antes de qualquer ensaio (nada é reservado nem travado).
    const batch = fiscalBatchViolation(operations);
    if (batch) return { ok: false, cause: batchFailure(batch) };
```

depois do bloco do ensaio (antes de `const labels`),

```ts
    // RN18: o ambiente de cada operação fiscal só é conhecido depois do ensaio.
    const environments = environmentViolation(dryResults);
    if (environments) return { ok: false, cause: batchFailure(environments) };
```

e a montagem do resumo passa a pergunta (RN20); como ela fica no próprio texto gravado em `summaryText`, nada mais é gravado:

```ts
    const summary = buildSummary(ctx.companyName, lines, ttlMinutes(), ctx.confirmation === 'TEXT' ? 'TEXT' : 'BUTTONS', proposalQuestion(dryResults));
```

2a. `runOperations`: importe `lockCompanyForFiscalWork` de `../../fiscal/company-fiscal-lock.js` e, antes do `for`, acrescente

```ts
    // D23: lote com operação fiscal trava a empresa antes da primeira operação (ensaio e confirmação), na ordem do site.
    if (operations.some((operation) => this.registry.write(operation.tool)?.lockCompanyFirst)) await lockCompanyForFiscalWork(tx, ctx.companyId);
```

3. `confirmInTransaction`: antes de `const storedVersions`,

```ts
        // Defesa em profundidade: o lote gravado passa de novo pelas regras RN15 a RN17.
        const batch = fiscalBatchViolation(action.operations ?? []);
        if (batch) throw new BadRequestException(batch);
```

depois de `runOperations`,

```ts
        const environments = environmentViolation(results);
        if (environments) throw new BadRequestException(environments);
        const followups = Boolean(ctx.replyTo) && results.some((result) => result.fiscal);
```

e o retorno do EXECUTED vira `{ result: { status: 'EXECUTED', labels, ...(followups ? { followups: true as const } : {}) }, logs: ... }`.

`holdPending`, `ProposeResult` e os argumentos gravados na ação não mudam.

- [ ] **Step 4: Rodar a suíte do Nero que toca o `ActionService`**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts tests/nero-crm-tools.test.ts tests/nero-sales-concurrency.test.ts tests/nero-multicompany.test.ts tests/nero-text-confirmation.test.ts tests/nero-users.test.ts`
Expected: PASS. Os `toEqual({ status: 'EXECUTED', labels })` existentes (ex.: `nero-crm-tools.test.ts:151`) continuam valendo porque `followups` só aparece quando verdadeiro; os resumos sem operação fiscal continuam começando com `Posso gravar na`. `nero-text-confirmation.test.ts` é da outra frente (não commitado): só leitura; se ele quebrar por esse literal, pare e reporte.

- [ ] **Step 5: Não commitar.**

### Task 15: Registro das ferramentas e catálogo por permissão (T12)

**Files:**
- Modify: `backend/src/assistant/tools/index.ts` (`ReadServices`, `createToolRegistry`)
- Modify: `backend/src/assistant/assistant.module.ts` (factory do `ToolRegistry`)
- Modify: `backend/tests/helpers/nero-test-kit.ts` (`testReadServices`)
- Test: `backend/tests/nero-nfse-operations.test.ts` (acrescentar) e `backend/tests/nero-company-fiscal.test.ts` (acrescentar ao fim)

- [ ] **Step 1: Testes que falham**

Em `nero-nfse-operations.test.ts` (o kit registra as operações com as mesmas fábricas, então a permissão declarada é a que vai para produção):

```ts
describe('catálogo por permissão (T12, RN31, RN32)', () => {
  const FISCAL = ['emitir_nfse', 'corrigir_nfse', 'cancelar_nfse', 'enviar_nota'];

  it('cada ferramenta aparece só para quem tem a permissão do site', async () => {
    const world = await createWorld(env.db);
    const nero = await nfseNero(env.db, world);
    const scope = { accountId: world.actor.accountId, companyId: world.company };
    const names = async (permissions: string[]) => {
      const ctx = await nero.context(await seedMember(env.db, scope, 'COLLABORATOR', permissions));
      return [...nero.registry.writeOperations(ctx), ...nero.registry.readTools(ctx)].map((tool) => tool.name).filter((name) => FISCAL.includes(name)).sort();
    };
    expect(await names(['sales.access'])).toEqual([]);
    expect(await names(['sales.access', 'sales.nfse_issue'])).toEqual(['emitir_nfse']);
    expect(await names(['sales.access', 'sales.edit', 'sales.nfse_edit'])).toEqual(['corrigir_nfse', 'emitir_nfse']);
    expect(await names(['sales.access', 'sales.nfse_cancel'])).toEqual(['cancelar_nfse']);
  });

  it('sem a permissão, a proposta vem com a orientação genérica, sem o nome da permissão', async () => {
    const { world, sale, nero } = await setup();
    const reader = await seedMember(env.db, { accountId: world.actor.accountId, companyId: world.company }, 'COLLABORATOR', ['sales.access']);
    const cause = refused(await nero.actions.propose(await nero.context(reader), [emit(sale.orderCode)]));
    expect(cause).toMatchObject({ kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE });
    expect(cause.message).not.toContain('nfse');
  });
});
```

Na Task 19, `enviar_nota` entra no kit e as quatro expectativas ganham `'enviar_nota'` (permissão `sales.access`).

Acrescente **ao fim** de `backend/tests/nero-company-fiscal.test.ts` (arquivo com mudanças da outra frente: só acrescentar, sem tocar no resto), usando o `app`, o `db` e o `seed` que ele já tem:

```ts
describe('catálogo do Nero: ferramentas fiscais no registro de produção (Nero NFS-e T12)', () => {
  it('createToolRegistry registra as operações fiscais', async () => {
    const ctx = await createNeroContext(db, { userId: seed.ownerId, companyId: seed.companyId, companyName: 'Empresa Fiscal' });
    const registry = createTestNeroRegistry(app);
    const names = [...registry.writeOperations(ctx), ...registry.readTools(ctx)].map((tool) => tool.name);
    expect(names).toEqual(expect.arrayContaining(['emitir_nfse', 'corrigir_nfse', 'cancelar_nfse']));
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-company-fiscal.test.ts -t "registro de produção"`
Expected: FAIL (operações não registradas). O teste do kit já passa (as operações vêm das Tasks 11 a 13); ele fica como regressão de permissão.

- [ ] **Step 3: Implementar**

`tools/index.ts`: em `ReadServices`, acrescente

```ts
  /** Serviços fiscais do núcleo (Spec Nero NFS-e D13): o Nero chama os mesmos núcleos que o site. */
  issuance: NfseIssuanceService;
  nfseActions: NfseDocumentActionsService;
```

e, em `createToolRegistry`, junto das demais operações de venda:

```ts
    .registerWrite(emitNfseOperation(readers.issuance))
    .registerWrite(correctNfseOperation(readers.nfseActions))
    .registerWrite(cancelNfseOperation(readers.nfseActions))
```

(`enviar_nota` entra na Task 19.) A prévia não entra no contrato: `emitInTx` já a cria por dentro.

`assistant.module.ts`: na factory do `ToolRegistry`, acrescente `NfseIssuanceService` e `NfseDocumentActionsService` ao `inject` e ao objeto de serviços, na mesma ordem. O `FiscalModule` já os exporta (Task 7) e o `AssistantModule` já o importa (`assistant.module.ts:53`).

`tests/helpers/nero-test-kit.ts` (arquivo com mudanças da outra frente: altere só o objeto de `testReadServices`): acrescente `issuance: app.get(NfseIssuanceService), nfseActions: app.get(NfseDocumentActionsService)`; o `app` dos testes já carrega o `FiscalModule` (`testReadServices` usa `app.get(FiscalService)`).

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts tests/nero-company-fiscal.test.ts && npm run typecheck`
Expected: PASS e typecheck limpo.

- [ ] **Step 5: Não commitar.**

### Task 16: Mudança entre proposta e confirmação, venda e nota no mesmo lote, concorrência com o site (T4, F2, T11)

**Files:**
- Test: `backend/tests/nero-nfse-operations.test.ts` (acrescentar)
- Modify (só se um teste revelar defeito): os arquivos das Tasks 11 a 14

Esta task não cria código de produção: ela prova, com o código das Tasks 2 a 14, três riscos altos da Spec. Se um teste falhar, corrija a causa na task de origem (e diga ao Revisor qual).

- [ ] **Step 1: Testes**

Importe `addSeries`, `setCompanyEnvironment`, `enableProduction`, `preserveFiscalEnv`, `restoreProduction`, `previewAndEmit` de `./nfse-fixtures.js` e `translateError` de `../src/assistant/actions/error-translator.js`. No topo do arquivo, se ainda não houver:

```ts
let restoreEnv: () => void;
beforeEach(() => { restoreEnv = preserveFiscalEnv(); });
afterEach(() => { restoreProduction(); restoreEnv(); });
```

```ts
describe('mudou entre a proposta e a confirmação (T4, D14)', () => {
  it('CPF do tomador trocado: CHANGED e nada emitido', async () => {
    const { world, sale, nero, ctx } = await setup();
    const p = proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)]));
    await env.db.update(s.customers).set({ taxId: '11144477735' }).where(eq(s.customers.id, world.customer.id));
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { message: CHANGED } });
    expect(await fiscalCounts(world)).toMatchObject({ emissions: 0, followups: 0 });
  });

  it('empresa passou para produção: CHANGED; a nova proposta avisa "nota real"', async () => {
    enableProduction();
    const { world, sale, nero, ctx } = await setup();
    const p = proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)]));
    await addSeries(env.db, world, 'PRODUCTION');
    await setCompanyEnvironment(env.db, world, 'PRODUCTION');
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'FAILED', cause: { message: CHANGED } });
    expect((await fiscalCounts(world)).emissions).toBe(0);
    const again = proposed(await nero.actions.propose(ctx, [emit(sale.orderCode)]));
    expect(again.summary).toContain('Ambiente: produção (nota real, com valor fiscal).');
    expect(again.summary.split('\n')[0]).toBe('Emitir nota na *Empresa Teste*?');
  });
});

describe('venda e nota na mesma confirmação (F2, RN1)', () => {
  it('criar_venda + emitir_nfse com $ref: resumo "da venda acima", uma confirmação, nota da venda criada', async () => {
    const { world, nero, ctx } = await setup();
    const p = proposed(await nero.actions.propose(ctx, [
      { tool: 'criar_venda', args: { cliente_id: world.customer.id, data: '2026-12-01', os: null, observacoes: null,
        itens: [{ servico_id: world.service.id, quantidade: '1', valor_unitario: '100.00', desconto: null, descricao: null }],
        parcelas: [{ forma: 'PIX', valor: '100.00', vencimento: '2027-12-05' }] } },
      { tool: 'emitir_nfse', args: { numero_pedido: { $ref: 0 } } },
    ]));
    expect(p.summary).toContain('2. Emitir NFS-e da venda acima para Cliente Teste');
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'EXECUTED', followups: true });
    const emissions = await env.db.select().from(s.nfseEmissionRequests).where(eq(s.nfseEmissionRequests.companyId, world.company));
    expect(emissions).toHaveLength(1);
    const [sale] = await env.db.select().from(s.sales).where(eq(s.sales.id, emissions[0].saleId));
    expect(sale.status).toBe('CONFIRMED');
  });
});

describe('concorrência com o site (T11, D23)', () => {
  it('emissão do site contra o lote [alterar_venda, emitir_nfse]: no máximo uma emissão, nenhum estado parcial e nenhum 40P01', async () => {
    const { world, sale, nero, ctx } = await setup();
    const p = proposed(await nero.actions.propose(ctx, [{ tool: 'alterar_venda', args: { numero_pedido: sale.orderCode, observacoes: 'Ajuste do Nero' } }, emit(sale.orderCode)]));
    const [site, neroResult] = await Promise.allSettled([previewAndEmit(nero.fiscal, world, sale.id), nero.actions.confirm(p.actionId, ctx)]);
    expect((await fiscalCounts(world)).emissions).toBeLessThanOrEqual(1);
    const [after] = await env.db.select().from(s.sales).where(eq(s.sales.id, sale.id));
    const neroDone = neroResult.status === 'fulfilled' && neroResult.value.status === 'EXECUTED';
    expect(after.notes === 'Ajuste do Nero').toBe(neroDone);
    if (neroDone) expect(site.status).toBe('rejected');
    // D23: com a ordem única, ninguém cai em deadlock; o Nero nunca vira RETRYABLE e o site nunca recebe 40P01.
    expect(neroResult.status === 'fulfilled' && neroResult.value.status).not.toBe('RETRYABLE');
    if (site.status === 'rejected') {
      const error = site.reason as { code?: string; cause?: { code?: string } };
      expect(error.code ?? error.cause?.code).not.toBe('40P01');
    }
  });

  it('deadlock do Postgres vira RETRYABLE (UNEXPECTED), nunca FAILED', () => {
    expect(translateError({ code: '40P01' }, 1, 'emitir_nfse')).toMatchObject({ kind: 'UNEXPECTED' });
    expect(translateError({ cause: { code: '40P01' } }, 1, 'emitir_nfse')).toMatchObject({ kind: 'UNEXPECTED' });
  });
});
```

Ajustes previstos:
- No F2, a venda criada é achada pela solicitação de emissão (a única da empresa).
- Se, no T4 de produção, o domínio recusar antes da chave (por exemplo, certificado ou série), espere a mensagem do domínio e registre: o que se prova é que nada é emitido em produção sem uma proposta que mostre "nota real".
- Este teste não é determinístico na ordem; ele prova a invariante em qualquer ordem e roda 10 vezes no Step 2. A ordem dos locks é provada de forma determinística na Task 10A (núcleo) e na Task 14 (lote).

- [ ] **Step 2: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts && for i in 1 2 3 4 5 6 7 8 9 10; do node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts -t "concorrência" || break; done`
Expected: PASS em todas as rodadas.

- [ ] **Step 3: Suíte fiscal e Nero da etapa**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts tests/nfse-sale-auto-cancel.test.ts tests/nero-nfse-rules.test.ts tests/nero-nfse-operations.test.ts tests/nero-crm-tools.test.ts tests/nero-sales-concurrency.test.ts tests/nero-company-fiscal.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Não commitar.** Fim da Etapa 3: acionar o Revisor (foco: transação única, chaves de confirmação, RN13 e concorrência).

---

# Etapa 4. Saída WhatsApp e confirmação

### Task 17: XML na lista fechada de documentos da saída (RN30, D20)

**Files:**
- Modify: `backend/src/whatsapp/whatsapp-outbound.service.ts:10` (arquivo com mudanças da outra frente: só esta linha)
- Modify: `backend/database/src/schema.ts:1715` (tipo do `document` em `whatsappOutboundMessages`; só tipo TypeScript, sem migration)
- Test: `backend/tests/nero-document-types.test.ts` (acrescentar)

Com a confirmação por texto (outra frente), não há enquete a ajustar: a pergunta da RN20 já vai no resumo (Tasks 9 e 14). Esta task só abre o XML único da `enviar_nota`.

- [ ] **Step 1: Teste que falha**

Acrescente em `nero-document-types.test.ts`:

```ts
describe('XML único (Spec Nero NFS-e RN30)', () => {
  afterEach(() => vi.restoreAllMocks());
  const service = new WhatsAppOutboundService({ db: {} } as unknown as DatabaseService);

  it('application/xml passa com .xml e é recusado com outra extensão', async () => {
    const spy = vi.spyOn(WhatsAppOutboundService.prototype as unknown as { enqueue: (...args: unknown[]) => Promise<unknown> }, 'enqueue').mockResolvedValue({ id: 'saida' });
    expect(documentMimeType(staged('nfse-123.xml', 'application/xml'))).toBe('application/xml');
    await service.enqueueDocument(input(staged('nfse-123.xml', 'application/xml')));
    await expect(service.enqueueDocument(input(staged('nfse-123.pdf', 'application/xml')))).rejects.toThrow('Documento inválido');
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-document-types.test.ts`
Expected: FAIL no caso novo.

- [ ] **Step 3: Implementar**

```ts
export const OUTBOUND_DOCUMENT_TYPES = { 'application/pdf': '.pdf', 'application/zip': '.zip', 'application/xml': '.xml' } as const;
```

Em `schema.ts:1715`, o literal do `mimeType` vira `'application/pdf' | 'application/zip' | 'application/xml'`. O `NeroDocumentDelivery.upload` e a entrega WAHA já usam `OutboundMimeType` e `documentMimeType`, então o tipo novo passa sem outra mudança; confirme com o typecheck.

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-document-types.test.ts && node ../node_modules/vitest/vitest.mjs run tests/waha-delivery-mime.test.ts && npm run typecheck`
Expected: PASS (o segundo arquivo é da outra frente: só rodar).

- [ ] **Step 5: Não commitar.**

### Task 18: Confirmação WAHA com `replyTo` e a promessa do aviso (D18, 9.2, T6)

**Files:**
- Modify: `backend/src/assistant/nilo.service.ts` (`confirmAction`, l.758 a 785; arquivo com mudanças da outra frente: só este método)
- Test: `backend/tests/nero-nfse-confirmation.test.ts` (novo)

- [ ] **Step 1: Teste que falha**

```ts
// Confirmação de proposta fiscal pelo NiloService completo (Spec Nero NFS-e D18, RN20, 9.2): pergunta no resumo, replyTo e promessa do aviso.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import * as s from '@gestaonf/database/schema';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { NFSE_TEXT } from '../src/assistant/nfse-texts.js';
import { createMultiCompanyKit, propose, say, type MultiCompanyKit } from './helpers/nero-multicompany-kit.js';

let kit: MultiCompanyKit;
const seen: Array<ExecutionContext['replyTo']> = [];
beforeAll(async () => {
  kit = await createMultiCompanyKit({ companies: ['A'] });
  // Operação fiscal falsa: o que se prova aqui é o caminho do Nilo, não o domínio (coberto em nero-nfse-operations).
  kit.registry.registerWrite({ kind: 'WRITE', name: 'nota_falsa', permission: 'sales.access', description: 'teste', schema: z.object({}).strict(),
    summarize: () => 'Nota falsa',
    execute: async (_tx, ctx, _args, options) => {
      if (!options.dryRun) seen.push(ctx.replyTo);
      return { entityId: null, label: 'Emissão da NFS-e do pedido 12345 enviada à SEFIN', summary: 'Emitir NFS-e do pedido 12345', fiscal: { kind: 'ISSUE', environment: 'HOMOLOGATION', notes: 1 } };
    } });
});
afterAll(async () => { await kit?.close(); });

const process = (id: string) => kit.nilo.processInboxEvent(id, kit.activationId);
async function sentRows(conversationId: string) {
  const rows = (await kit.outbound()).filter((row) => row.conversationId === conversationId);
  for (const [index, row] of rows.entries()) {
    if (row.status === 'SENT') continue;
    await kit.db.update(s.whatsappOutboundMessages).set({ status: 'SENT', sentAt: new Date(Date.now() - 5000), providerMessageId: `TEXT${index}${randomUUID().replace(/-/g, '').slice(0, 12)}` })
      .where(eq(s.whatsappOutboundMessages.id, row.id));
  }
  return (await kit.outbound()).filter((row) => row.conversationId === conversationId);
}

describe('confirmação fiscal no WAHA (T6)', () => {
  it('o resumo abre com a pergunta fiscal; o "sim" leva replyTo e a resposta promete o aviso', async () => {
    kit.model.script = [propose(['nota_falsa', {}]), say('ok')];
    await process(await kit.inbox('emite a nota do pedido 12345'));
    const conversation = (await kit.conversation())!;
    const rows = await sentRows(conversation.id);
    const summary = rows.find((row) => row.assistantActionId && row.messageType === 'TEXT')!;
    expect(summary.body.split('\n')[0]).toBe(`Emitir nota de homologação na *${kit.companies.A.tradeName}*?`);
    const yes = await kit.inbox('sim');
    await process(yes);
    expect(seen.at(-1)).toEqual({ inboxEventId: yes });
    const last = (await kit.outbound()).filter((row) => row.conversationId === conversation.id).at(-1)!;
    expect(last.body).toBe([`✅ Pronto! Gravei na *${kit.companies.A.tradeName}*:`, '• Emissão da NFS-e do pedido 12345 enviada à SEFIN', '', NFSE_TEXT.followupPromise].join('\n'));
  });

  it('Meta (botão): sem replyTo e sem a promessa', async () => {
    kit.model.script = [propose(['nota_falsa', {}]), say('ok')];
    await process(await kit.inbox('emite de novo', { chatId: null }));
    const conversation = (await kit.conversation())!;
    const [action] = await kit.db.select().from(s.assistantActions).where(and(eq(s.assistantActions.conversationId, conversation.id), eq(s.assistantActions.status, 'AWAITING_CONFIRMATION')));
    await process(await kit.inbox('', { chatId: null, messageType: 'interactive', messageText: null, payload: { source: 'META', interactive: { button_reply: { id: `nero:confirm:${action.id}` } } } }));
    expect(seen.at(-1)).toBeUndefined();
    const last = (await kit.outbound()).filter((row) => row.conversationId === conversation.id).at(-1)!;
    expect(last.body).not.toContain(NFSE_TEXT.followupPromise);
  });
});
```

Se a conversa Meta reaproveitar a conversa WAHA do primeiro teste (mesmo vínculo), troque o filtro por `assistantActionId === action.id` para achar a resposta. O padrão de entrada e de marcação como enviada é o de `nero-multicompany.test.ts:1046-1131`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-confirmation.test.ts`
Expected: FAIL (`replyTo` indefinido e sem a promessa). A primeira expectativa (pergunta) já passa desde a Task 14.

- [ ] **Step 3: Implementar em `confirmAction`**

Import: `NFSE_TEXT` de `./nfse-texts.js`. Troque a chamada e o ramo EXECUTED:

```ts
    // D18: só a confirmação WAHA leva a entrada de origem; é ela que permite o acompanhamento fiscal responder no mesmo endereço.
    const result = await this.actions.confirm(actionId, isWahaEvent(event) ? { ...ctx, replyTo: { inboxEventId: event.id } } : ctx);
    await this.database.db.update(assistantRuns).set({ status: 'COMPLETED', finishedAt: new Date() }).where(eq(assistantRuns.id, ctx.runId));
    if (result.status === 'EXECUTED') {
      await this.conversations.append(conversation.id, [{ role: 'TOOL', content: `Proposta confirmada e gravada: ${result.labels.join('; ')}.`, source: 'SYSTEM' }]);
      const lines = [`✅ Pronto! Gravei na ${bold(ctx.companyName)}:`, ...result.labels.map((label) => `• ${label}`), ...(result.followups ? ['', NFSE_TEXT.followupPromise] : [])];
      return this.say(event, link, conversation, lines.join('\n'), key, out);
    }
```

O `event.id` é a entrada que decidiu (o "sim" ou o comando com código); com a decisão em lote (`batchIds`), `event` já é a última entrada, a mesma usada em `key`.

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-confirmation.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nero-multicompany.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nero-text-confirmation.test.ts`
Expected: PASS nos três.

- [ ] **Step 5: Não commitar.** Fim da Etapa 4: acionar o Revisor.

---

# Etapa 5. Arquivos sob pedido

### Task 19: `enviar_nota` e o custo de documentos (8.4, RN29 a RN31, D19 a D21, T9)

**Files:**
- Create: `backend/src/assistant/tools/nfse-tools.ts`
- Modify: `backend/src/assistant/agent-orchestrator.service.ts:193` (limite por custo)
- Modify: `backend/src/assistant/tools/index.ts` (registro), `backend/tests/helpers/nero-nfse-kit.ts` (registro no kit)
- Test: `backend/tests/nero-nfse-files.test.ts` (novo); `backend/tests/nero-nfse-operations.test.ts` e `backend/tests/nero-company-fiscal.test.ts` (as expectativas de catálogo da Task 15 ganham `enviar_nota`)

- [ ] **Step 1: Testes que falham**

Crie `backend/tests/nero-nfse-files.test.ts`:

```ts
// enviar_nota (Spec Nero NFS-e 8.4, RN29 a RN31, D20, D21): situação e arquivos sob pedido, sem confirmação.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { unzipSync } from 'fflate';
import * as s from '@gestaonf/database/schema';
import { documentSlotsExceeded } from '../src/assistant/agent-orchestrator.service.js';
import { createNfseFileTool } from '../src/assistant/tools/nfse-tools.js';
import { createConfirmedSale, createIsolatedDatabase, createWorld, emitAndAuthorize, salesService, seedCancellationEvent, seedEmission, type TestDb } from './nfse-fixtures.js';
import { RecordingDelivery } from './helpers/nero-xml-kit.js';
import { nfseNero } from './helpers/nero-nfse-kit.js';

let database: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let db: TestDb;
beforeAll(async () => { database = await createIsolatedDatabase('nero_nfse_files'); db = database.db; });
afterAll(async () => { await database?.drop(); });

async function setup() {
  const world = await createWorld(db);
  const delivery = new RecordingDelivery();
  const nero = await nfseNero(db, world, { delivery });
  const ctx = await nero.context();
  const send = (numero_pedido: string, formato: 'PDF' | 'XML' | 'AMBOS' = 'PDF') => nero.read(ctx, 'enviar_nota')({ numero_pedido, formato });
  return { world, nero, delivery, send };
}

describe('enviar_nota: precedência da RN29 (T9)', () => {
  it('1. pedido inexistente e venda não confirmada', async () => {
    const { world, send } = await setup();
    expect((await send('99999')).output).toEqual({ ok: false, motivo: 'Pedido 99999 não encontrado' });
    const draft = await salesService(db).create(world.actor, randomUUID(), { customerId: world.customer.id, soldOn: '2026-12-01',
      items: [{ serviceId: world.service.id, quantity: '1.0000', unitPrice: '10.00', discountAmount: '0.00' }], installments: [{ paymentMethod: 'PIX', amount: '10.00', dueOn: '2027-12-05' }] }, 'test:draft');
    expect((await send(draft.orderCode)).output).toEqual({ ok: false, motivo: `O pedido ${draft.orderCode} não está confirmado` });
  });

  it('2. emissão em andamento: situação sem arquivo', async () => {
    const { world, send, delivery } = await setup();
    const sale = await createConfirmedSale(db, world);
    await seedEmission(db, world, sale, { dpsStatus: 'SENDING', number: 1 });
    expect((await send(sale.orderCode)).output).toMatchObject({ ok: true, situacao: 'AGUARDANDO_SEFIN', notas: [] });
    expect(delivery.files).toHaveLength(0);
  });

  it('3. recusa como desfecho mais recente: motivo e, se houver, as vigentes', async () => {
    const { world, send, delivery } = await setup();
    const sale = await createConfirmedSale(db, world);
    await seedEmission(db, world, sale, { dpsStatus: 'REJECTED', number: 1 });
    const result = await send(sale.orderCode);
    expect(result.output).toMatchObject({ ok: true, situacao: 'RECUSADA', notas: [] });
    expect((result.output as { motivoRecusa: string }).motivoRecusa).toBeTruthy();
    expect(delivery.files).toHaveLength(0);
  });

  it('4. vigentes: PDF com legenda de homologação; cancelamento em andamento avisado', async () => {
    const { world, nero, send, delivery } = await setup();
    const sale = await createConfirmedSale(db, world);
    const { document } = await emitAndAuthorize(nero.fiscal, world, sale.id);
    await seedCancellationEvent(db, world, document.id, 'PENDING');
    const result = await send(sale.orderCode);
    expect(result.output).toMatchObject({ ok: true, situacao: 'AUTORIZADA', cancelamentoEmAndamento: true, notas: [{ numero: document.number, ambiente: 'homologação', situacao: 'AUTORIZADA' }] });
    expect(delivery.files).toMatchObject([{ fileName: `nfse-pedido-${sale.orderCode}.pdf`, mimeType: 'application/pdf' }]);
    expect(result.documents).toMatchObject([{ title: `NFS-e ${document.number} do pedido ${sale.orderCode} (homologação, sem valor fiscal)` }]);
    expect(result.memory).not.toContain('Cliente Teste');
  });

  it('5. nenhuma vigente: a última, com a marca CANCELADA', async () => {
    const { world, nero, send, delivery } = await setup();
    const sale = await createConfirmedSale(db, world);
    const { document } = await emitAndAuthorize(nero.fiscal, world, sale.id);
    await db.update(s.nfseDocuments).set({ status: 'CANCELLED', cancelledAt: new Date() }).where(eq(s.nfseDocuments.id, document.id));
    const result = await send(sale.orderCode, 'AMBOS');
    expect(result.output).toMatchObject({ situacao: 'CANCELADA', notas: [{ situacao: 'CANCELADA' }] });
    expect(delivery.files.map((file) => file.fileName)).toEqual([`nfse-pedido-${sale.orderCode}.pdf`, `nfse-${document.number}.xml`]);
    expect(delivery.files[0].bytes.toString('latin1')).toContain('CANCELADA');
    expect(result.documents?.[0].title).toContain('(cancelada)');
  });

  it('6. nenhuma nota', async () => {
    const { world, send } = await setup();
    const sale = await createConfirmedSale(db, world);
    expect((await send(sale.orderCode)).output).toMatchObject({ ok: true, situacao: 'SEM_NOTA', notas: [], envio: `O pedido ${sale.orderCode} ainda não tem nota emitida.` });
  });
});

describe('enviar_nota: formatos (RN30, D20)', () => {
  it('XML único vai como .xml; duas notas vão em ZIP com um XML por nota', async () => {
    const { world, nero, send, delivery } = await setup();
    const one = await createConfirmedSale(db, world);
    const { document } = await emitAndAuthorize(nero.fiscal, world, one.id);
    await send(one.orderCode, 'XML');
    expect(delivery.files.at(-1)).toMatchObject({ fileName: `nfse-${document.number}.xml`, mimeType: 'application/xml' });
    const two = await createConfirmedSale(db, world, [{ serviceId: world.service.id, amount: '60.00' }, { serviceId: world.secondService.id, amount: '40.00' }]);
    await emitAndAuthorize(nero.fiscal, world, two.id);
    await send(two.orderCode, 'XML');
    const zip = delivery.files.at(-1)!;
    expect(zip).toMatchObject({ fileName: `nfse-pedido-${two.orderCode}-xml.zip`, mimeType: 'application/zip' });
    expect(Object.keys(unzipSync(new Uint8Array(zip.bytes)))).toHaveLength(2);
  });
});

describe('custo de documentos (D21)', () => {
  it('AMBOS custa 2; com 1 vaga, recusa antes de rodar', () => {
    const tool = createNfseFileTool({ db } as never, new RecordingDelivery());
    expect(tool.documentCost?.({ numero_pedido: '12345', formato: 'AMBOS' })).toBe(2);
    expect(tool.documentCost?.({ numero_pedido: '12345', formato: 'PDF' })).toBe(1);
    expect(documentSlotsExceeded(2, tool, { formato: 'AMBOS' }, 3)).toBe(true);
    expect(documentSlotsExceeded(2, tool, { formato: 'PDF' }, 3)).toBe(false);
    expect(documentSlotsExceeded(3, { ...tool, documentCost: undefined }, {}, 3)).toBe(true);
    expect(documentSlotsExceeded(9, { ...tool, sendsDocument: undefined }, {}, 3)).toBe(false);
  });
});
```

Se `emitAndAuthorize` de duas notas exigir o `call` com duas respostas, use o `sefinStub` padrão do kit (ele responde a cada DPS). Se o texto do PDF vier comprimido e a marca não aparecer em `latin1`, troque a última checagem por um spy em `nfseDocumentPdf` conferindo `status: 'CANCELLED'` na entrada.

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-files.test.ts`
Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implementar `backend/src/assistant/tools/nfse-tools.ts`**

```ts
// enviar_nota (Spec Nero NFS-e 8.4): situação fiscal do pedido e, quando há nota, o PDF e/ou o XML. Leitura, sem confirmação (RN31).
import { HttpException, Logger } from '@nestjs/common';
import { zipSync } from 'fflate';
import { z } from 'zod';
import type { DatabaseService } from '../../database/database.module.js';
import { nfseDocumentPdf } from '../../fiscal/nfse-pdf.js';
import { saleNoteFiles, type SaleNote, type SaleNoteFiles } from '../../fiscal/nfse-sale-notes.js';
import type { OutboundMimeType } from '../../whatsapp/whatsapp-outbound.service.js';
import type { NeroDocumentDelivery } from '../documents/document-delivery.js';
import { joinNumbers } from '../nfse-texts.js';
import { deliverDocument } from './document-tools.js';
import { parseToolArgs } from './read-support.js';
import { findSale, orderNumber } from './sale-support.js';
import type { OutgoingDocument, ReadTool } from './types.js';

const logger = new Logger('NeroNfseFiles');
const args = z.object({ numero_pedido: orderNumber, formato: z.enum(['PDF', 'XML', 'AMBOS']) }).strict();
const NOTE_SITUATION = { AUTHORIZED: 'AUTORIZADA', CANCELLED: 'CANCELADA', SUBSTITUTED: 'SUBSTITUIDA' } as const;
const AMBIENTE = { PRODUCTION: 'produção', HOMOLOGATION: 'homologação' } as const;

/** Legenda (8.4): números, pedido e os sufixos que couberem. Até 1024 caracteres pela saída; aqui fica bem abaixo. */
function caption(pedido: string, files: SaleNoteFiles) {
  const numbers = joinNumbers(files.notes.map((note) => note.number));
  const status = files.situation === 'CANCELADA' ? ' (cancelada)' : files.situation === 'SUBSTITUIDA' ? ' (substituída)' : '';
  const homologation = files.notes.some((note) => note.environment === 'HOMOLOGATION') ? ' (homologação, sem valor fiscal)' : '';
  return `NFS-e ${numbers} do pedido ${pedido}${status}${homologation}`;
}

/** RN30: PDF único com uma página por nota; XML de autorização, um arquivo com uma nota, ZIP com mais. */
async function buildFiles(pedido: string, notes: SaleNote[], formato: 'PDF' | 'XML' | 'AMBOS') {
  const files: { bytes: Buffer; fileName: string; mimeType: OutboundMimeType }[] = [];
  if (formato !== 'XML') files.push({ bytes: await nfseDocumentPdf(notes), fileName: `nfse-pedido-${pedido}.pdf`, mimeType: 'application/pdf' });
  if (formato !== 'PDF') {
    files.push(notes.length === 1
      ? { bytes: Buffer.from(notes[0].officialXml, 'utf8'), fileName: `nfse-${notes[0].number}.xml`, mimeType: 'application/xml' }
      : { bytes: Buffer.from(zipSync(Object.fromEntries(notes.map((note) => [`nfse-${note.number}.xml`, new TextEncoder().encode(note.officialXml)])))),
        fileName: `nfse-pedido-${pedido}-xml.zip`, mimeType: 'application/zip' });
  }
  return files;
}

export function createNfseFileTool(database: DatabaseService, delivery: NeroDocumentDelivery): ReadTool {
  return {
    kind: 'READ',
    name: 'enviar_nota',
    permission: 'sales.access',
    sendsDocument: true,
    documentCost: (raw) => (raw as { formato?: unknown } | null)?.formato === 'AMBOS' ? 2 : 1,
    description: 'Situação da NFS-e de um pedido e, quando há nota, o PDF (DANFSe), o XML ou os dois, enviados ao próprio usuário junto com a resposta. Use também quando perguntarem se a nota saiu (com PDF). formato: PDF, XML ou AMBOS.',
    parameters: {
      type: 'object',
      properties: { numero_pedido: { type: 'string', description: 'Número do pedido, 5 dígitos.' }, formato: { type: 'string', enum: ['PDF', 'XML', 'AMBOS'] } },
      required: ['numero_pedido', 'formato'], additionalProperties: false,
    },
    async run(ctx, raw) {
      const input = parseToolArgs(args, raw);
      let sale: Awaited<ReturnType<typeof findSale>>;
      try {
        sale = await findSale(database.db, ctx.companyId, input.numero_pedido);
      } catch (error) {
        if (error instanceof HttpException) return { output: { ok: false, motivo: error.message }, memory: `Nota do pedido ${input.numero_pedido}: pedido não encontrado` };
        throw error;
      }
      const pedido = sale.orderCode;
      if (sale.status !== 'CONFIRMED') return { output: { ok: false, motivo: `O pedido ${pedido} não está confirmado` }, memory: `Nota do pedido ${pedido}: venda não confirmada` };
      const files = await saleNoteFiles(database.db, ctx.companyId, sale.id);
      const base = {
        ok: true, pedido, situacao: files.situation,
        notas: files.notes.map((note) => ({ numero: note.number, ambiente: AMBIENTE[note.environment], situacao: NOTE_SITUATION[note.status] })),
        motivoRecusa: files.rejection, cancelamentoEmAndamento: files.cancellationInProgress, cancelamentoRecusado: files.cancellationRejected,
      };
      if (!files.notes.length) {
        const envio = files.situation === 'SEM_NOTA' ? `O pedido ${pedido} ainda não tem nota emitida.` : 'sem arquivo';
        return { output: { ...base, envio }, memory: `Nota do pedido ${pedido}: ${files.situation}, sem arquivo` };
      }
      const title = caption(pedido, files);
      const documents: OutgoingDocument[] = [];
      const refusals: string[] = [];
      for (const file of await buildFiles(pedido, files.notes, input.formato)) {
        const sent = await deliverDocument(delivery, ctx, file);
        if ('refusal' in sent) refusals.push(sent.refusal);
        else documents.push({ ...sent.uploaded, fileName: file.fileName, title });
      }
      // RN33: sem tomador, CPF/CNPJ ou nome de arquivo com documento no log e na memória.
      logger.log({ event: 'nero_nfse_files_sent', companyId: ctx.companyId, runId: ctx.runId, situation: files.situation, format: input.formato, documentCount: documents.length, refused: refusals.length });
      const envio = refusals.length ? `${documents.length ? 'parte dos arquivos segue junto com a sua resposta; ' : ''}${refusals.join('; ')}` : 'os arquivos seguem junto com a sua resposta';
      return { output: { ...base, envio }, memory: `Nota do pedido ${pedido}: ${files.situation}, ${documents.length} arquivo(s) enviado(s)`, ...(documents.length ? { documents } : {}) };
    },
  };
}
```

- [ ] **Step 4: Limite por custo no orquestrador**

Em `agent-orchestrator.service.ts`, exporte a regra (fora da classe) e use-a na l.193:

```ts
/** D21: a ferramenta que envia documentos só roda se couber no limite do turno, pelo custo declarado (padrão 1). */
export const documentSlotsExceeded = (used: number, tool: Pick<ReadTool, 'sendsDocument' | 'documentCost'>, args: unknown, max: number) =>
  Boolean(tool.sendsDocument) && used + (tool.documentCost?.(args) ?? 1) > max;
```

```ts
      if (documentSlotsExceeded(state.documents.length, tool, args, maxDocuments)) return out({ erro: `Posso enviar até ${maxDocuments} arquivos por mensagem. Peça os demais em seguida.` });
```

Com custo 1 a regra é a mesma de hoje (`length >= max`).

- [ ] **Step 5: Registro**

`tools/index.ts`, em `createToolRegistry`: `.registerRead(createNfseFileTool(database, readers.delivery))`. `tests/helpers/nero-nfse-kit.ts`: `.registerRead(createNfseFileTool(fiscal.database, delivery))`. Nas expectativas de catálogo da Task 15, acrescente `'enviar_nota'` às quatro listas do kit (todas têm `sales.access`) e ao `arrayContaining` de `nero-company-fiscal.test.ts`.

- [ ] **Step 6: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-files.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-operations.test.ts -t "catálogo" && node ../node_modules/vitest/vitest.mjs run tests/nero-company-fiscal.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nero-xml-whatsapp.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 7: Não commitar.**

### Task 20: Bloco `notaFiscal` em `consultar_venda` (8.5, T10)

**Files:**
- Modify: `backend/src/assistant/tools/sales-tools.ts` (`createSaleDetailTool` ganha `issuance`)
- Modify: `backend/src/assistant/tools/index.ts` (passa `readers.issuance`)
- Test: `backend/tests/nero-nfse-files.test.ts` (acrescentar)

- [ ] **Step 1: Teste que falha**

```ts
import { createSaleDetailTool } from '../src/assistant/tools/sales-tools.js';

describe('consultar_venda: bloco notaFiscal (T10)', () => {
  it('nota vigente, sem arquivo, com os campos da 8.5; venda sem nota traz SEM_NOTA', async () => {
    const { world, nero } = await setup();
    const ctx = await nero.context();
    const tool = createSaleDetailTool(db as never, nero.sales, nero.fiscal.issuance);
    const sale = await createConfirmedSale(db, world);
    const { document } = await emitAndAuthorize(nero.fiscal, world, sale.id);
    const result = await tool.run(ctx, { numero_pedido: sale.orderCode });
    expect((result.output as { notaFiscal: unknown }).notaFiscal).toEqual({
      situacao: 'AUTORIZADA', notas: [{ numero: document.number, ambiente: 'homologação', situacao: 'AUTORIZADA', autorizadaEm: expect.any(String) }],
      emAndamento: false, servicosSemNota: 0, substituicaoAberta: false, recusa: null, empresaTravada: false,
    });
    expect(result.documents).toBeUndefined();
    const none = await createConfirmedSale(db, world);
    expect(((await tool.run(ctx, { numero_pedido: none.orderCode })).output as { notaFiscal: { situacao: string; servicosSemNota: number } }).notaFiscal)
      .toMatchObject({ situacao: 'SEM_NOTA', servicosSemNota: 1 });
  });
});
```

`consultar_venda` recebe `numero_pedido` e hoje é `createSaleDetailTool(db: Db, salesService)` (sales-tools.ts:67); o terceiro parâmetro é o novo. `servicosSemNota` é a **quantidade** de itens sem nota: `state().uncoveredItems` é um número (nfse-issuance.service.ts:112-116), não uma lista; a Spec 8.5 não fixa o tipo.

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-files.test.ts -t "notaFiscal"`
Expected: FAIL (sem `notaFiscal`).

- [ ] **Step 3: Implementar**

Em `sales-tools.ts`, acrescente o helper e use-o no `run` de `createSaleDetailTool`, no objeto `output`, como `notaFiscal`:

```ts
/** 8.5: situação fiscal em texto, sem arquivo (D19). `state` é a mesma tela de emissão do site; `saleNoteFiles`, a precedência da RN29. */
async function fiscalBlock(db: Db, issuance: NfseIssuanceService, companyId: string, saleId: string) {
  const [state, files] = await Promise.all([issuance.state(companyId, saleId), saleNoteFiles(db, companyId, saleId)]);
  return {
    situacao: files.situation,
    notas: files.notes.map((note) => ({ numero: note.number, ambiente: note.environment === 'PRODUCTION' ? 'produção' : 'homologação',
      situacao: ({ AUTHORIZED: 'AUTORIZADA', CANCELLED: 'CANCELADA', SUBSTITUTED: 'SUBSTITUIDA' } as const)[note.status], autorizadaEm: note.authorizedAt.toISOString() })),
    emAndamento: state.inProgress,
    servicosSemNota: state.uncoveredItems,
    substituicaoAberta: Boolean(state.substitution),
    recusa: files.rejection,
    empresaTravada: state.companyLocked,
  };
}
```

`state(companyId, saleId)` devolve `inProgress`, `companyLocked`, `uncoveredItems` (número) e `substitution` (nfse-issuance.service.ts:107-117). Os rótulos de ambiente e situação repetem os da `enviar_nota`: mova `NOTE_SITUATION` e `AMBIENTE` de `nfse-tools.ts` para `nfse-texts.ts` e importe nos dois (um lugar só).

`createSaleDetailTool(db, salesService, issuance: NfseIssuanceService)`; em `tools/index.ts`, passe `readers.issuance`. O bloco só é montado para venda confirmada; rascunho leva `notaFiscal: null`.

- [ ] **Step 4: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-files.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nero-sales-conversation.test.ts && npm run typecheck`
Expected: PASS. Se um teste existente comparar a saída inteira de `consultar_venda` com `toEqual`, acrescente `notaFiscal` ao literal.

- [ ] **Step 5: Não commitar.** Fim da Etapa 5: acionar o Revisor.

---

# Etapa 6. Acompanhamento

### Task 21: Varredor de acompanhamento (`NeroNfseFollowupService`, RN21 a RN27, D3, D17, D18, D22, T8)

**Files:**
- Create: `backend/src/assistant/fiscal/nfse-followup.service.ts`
- Test: `backend/tests/nero-nfse-rules.test.ts` (decisão pura, acrescentar) e `backend/tests/nero-nfse-followup.test.ts` (novo)

- [ ] **Step 1: Teste da decisão pura (falha)**

Em `nero-nfse-rules.test.ts`:

```ts
import { followupDecision } from '../src/assistant/fiscal/nfse-followup.service.js';

describe('decisão do varredor (RN22 a RN24)', () => {
  const created = new Date('2026-12-08T12:00:00Z');
  const row = { createdAt: created, waitingNoticeAt: null as Date | null };
  const at = (seconds: number) => new Date(created.getTime() + seconds * 1000);
  it('final tem prioridade; espera única aos 60 s; vencido às 24 h', () => {
    expect(followupDecision(row, true, at(5))).toBe('FINAL');
    expect(followupDecision(row, false, at(59))).toBe('NONE');
    expect(followupDecision(row, false, at(60))).toBe('WAITING');
    expect(followupDecision({ ...row, waitingNoticeAt: at(60) }, false, at(3600))).toBe('NONE');
    expect(followupDecision({ ...row, waitingNoticeAt: at(60) }, false, at(86_400))).toBe('EXPIRED');
    expect(followupDecision(row, true, at(86_400))).toBe('FINAL');
  });
});
```

- [ ] **Step 2: Testes de integração (T8, falham)**

Crie `backend/tests/nero-nfse-followup.test.ts`:

```ts
// Varredor do acompanhamento fiscal do Nero (Spec Nero NFS-e 9.3 e 10, T8). Banco real; SEFIN simulada; tempo pelo parâmetro `now`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq, like } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { WahaStagingError } from '../src/assistant/documents/waha-pdf-staging.service.js';
import { NeroNfseFollowupService } from '../src/assistant/fiscal/nfse-followup.service.js';
import { NFSE_TEXT } from '../src/assistant/nfse-texts.js';
import { createConfirmedSale, createIsolatedDatabase, createWorld, emitAndAuthorize, type TestDb } from './nfse-fixtures.js';
import { RecordingDelivery, proposed } from './helpers/nero-xml-kit.js';
import { nfseNero } from './helpers/nero-nfse-kit.js';

let database: Awaited<ReturnType<typeof createIsolatedDatabase>>;
let db: TestDb;
beforeAll(async () => { database = await createIsolatedDatabase('nero_nfse_followup'); db = database.db; });
afterAll(async () => { await database?.drop(); });

const later = (seconds: number) => new Date(Date.now() + seconds * 1000);
class ClosedDelivery extends RecordingDelivery {
  override async upload(): Promise<never> { throw new WahaStagingError('UNAVAILABLE'); }
}

async function setup(delivery = new RecordingDelivery()) {
  const world = await createWorld(db);
  const nero = await nfseNero(db, world, { delivery });
  const ctx = await nero.context();
  const sweeper = new NeroNfseFollowupService(nero.fiscal.database, nero.outbound, nero.conversations, delivery);
  const confirm = async (tool: string, args: Record<string, unknown>) => {
    const p = proposed(await nero.actions.propose(ctx, [{ tool, args }]));
    expect(await nero.actions.confirm(p.actionId, ctx)).toMatchObject({ status: 'EXECUTED', followups: true });
    const [row] = await db.select().from(s.neroNfseFollowups).where(eq(s.neroNfseFollowups.assistantActionId, p.actionId));
    return { followup: row, actionId: p.actionId };
  };
  const emitted = async (sale: { orderCode: string }) => {
    const { followup, actionId } = await confirm('emitir_nfse', { numero_pedido: sale.orderCode });
    return { followup, actionId, emissionId: followup.emissionRequestId! };
  };
  const messages = (followupId: string) => db.select().from(s.whatsappOutboundMessages).where(like(s.whatsappOutboundMessages.logicalKey, `nero-nfse:${followupId}:%`));
  const state = async (followupId: string) => (await db.select().from(s.neroNfseFollowups).where(eq(s.neroNfseFollowups.id, followupId)))[0];
  const history = (conversationId: string) => db.select().from(s.neroMessages).where(and(eq(s.neroMessages.conversationId, conversationId), eq(s.neroMessages.role, 'ASSISTANT')));
  return { world, nero, ctx, sweeper, delivery, confirm, emitted, messages, state, history };
}

describe('aviso final (RN22, RN25, M1 a M7b)', () => {
  it('autorizada: PDF com a legenda M1 e sufixo de homologação; DONE/AUTHORIZED; histórico', async () => {
    const { world, nero, sweeper, delivery, emitted, messages, state, history } = await setup();
    const sale = await createConfirmedSale(db, world);
    const { followup, emissionId } = await emitted(sale);
    await nero.authorize(emissionId);
    await sweeper.sweep(later(61));
    const [message] = await messages(followup.id);
    const [document] = await db.select().from(s.nfseDocuments).innerJoin(s.nfseDps, eq(s.nfseDps.id, s.nfseDocuments.dpsId)).where(eq(s.nfseDps.emissionId, emissionId));
    expect(message).toMatchObject({ messageType: 'DOCUMENT', logicalKey: `nero-nfse:${followup.id}:final`, body: `✅ NFS-e ${document.nfse_documents.number} do pedido ${sale.orderCode} autorizada na Empresa Teste.${NFSE_TEXT.homologationSuffix}` });
    expect(delivery.files).toMatchObject([{ fileName: `nfse-pedido-${sale.orderCode}.pdf` }]);
    expect(await state(followup.id)).toMatchObject({ status: 'DONE', outcome: 'AUTHORIZED', closedAt: expect.any(Date) });
    expect((await history(followup.conversationId)).at(-1)?.content).toBe(message.body);
  });

  it('conversa fechada (D3): sem PDF, texto com o sufixo', async () => {
    const { world, nero, sweeper, emitted, messages } = await setup(new ClosedDelivery());
    const sale = await createConfirmedSale(db, world);
    const { followup, emissionId } = await emitted(sale);
    await nero.authorize(emissionId);
    await sweeper.sweep(later(61));
    const [closed] = await messages(followup.id);
    expect(closed.messageType).toBe('TEXT');
    expect(closed.body.endsWith(NFSE_TEXT.noPdfSuffix)).toBe(true);
  });

  it('parcial (M4) e recusada (M5)', async () => {
    const { world, nero, sweeper, emitted, messages, state } = await setup();
    const two = await createConfirmedSale(db, world, [{ serviceId: world.service.id, amount: '60.00' }, { serviceId: world.secondService.id, amount: '40.00' }]);
    const partial = await emitted(two);
    const dps = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, partial.emissionId)).orderBy(s.nfseDps.dpsNumber);
    await nero.fiscal.processor.process(world.company, dps[0].id);
    await db.update(s.nfseDps).set({ status: 'REJECTED', lastError: 'E0310 Código de tributação inválido' }).where(eq(s.nfseDps.id, dps[1].id));
    await sweeper.sweep(later(61));
    expect((await messages(partial.followup.id))[0].body).toContain('foi autorizada, mas parte dos serviços não foi. Motivo: E0310 Código de tributação inválido');
    expect(await state(partial.followup.id)).toMatchObject({ outcome: 'PARTIAL' });
    const one = await createConfirmedSale(db, world);
    const rejected = await emitted(one);
    await db.update(s.nfseDps).set({ status: 'REJECTED', lastError: 'E0001 Recusa de teste' }).where(eq(s.nfseDps.emissionId, rejected.emissionId));
    await sweeper.sweep(later(61));
    expect(await messages(rejected.followup.id)).toMatchObject([{ messageType: 'TEXT', body: `⚠️ A NFS-e do pedido ${one.orderCode} não foi autorizada na Empresa Teste. Motivo: E0001 Recusa de teste` }]);
    expect(await state(rejected.followup.id)).toMatchObject({ status: 'DONE', outcome: 'REJECTED' });
  });

  it('substituta (M3), cancelada (M7) e cancelamento recusado (M7b)', async () => {
    const { world, nero, sweeper, confirm, messages, state } = await setup();
    const sale = await createConfirmedSale(db, world);
    const { document } = await emitAndAuthorize(nero.fiscal, world, sale.id);
    const p = proposed(await nero.actions.propose(await nero.context(), [
      { tool: 'corrigir_nfse', args: { numero_pedido: sale.orderCode, motivo: 'OUTROS', justificativa: 'Descrição do serviço saiu errada' } },
      { tool: 'emitir_nfse', args: { numero_pedido: sale.orderCode } }]));
    await nero.actions.confirm(p.actionId, await nero.context());
    const [sub] = await db.select().from(s.neroNfseFollowups).where(eq(s.neroNfseFollowups.assistantActionId, p.actionId));
    await nero.authorize(sub.emissionRequestId!);
    await sweeper.sweep(later(61));
    expect((await messages(sub.id))[0].body).toContain(`do pedido ${sale.orderCode} autorizada na Empresa Teste. A nota ${document.number} foi substituída.`);
    const other = await createConfirmedSale(db, world);
    const { document: note } = await emitAndAuthorize(nero.fiscal, world, other.id);
    const cancel = await confirm('cancelar_nfse', { numero_pedido: other.orderCode, numero_nota: null, motivo: 'ERRO_EMISSAO', justificativa: 'Valor do serviço lançado errado' });
    await db.update(s.nfseDocumentEvents).set({ status: 'REGISTERED' }).where(eq(s.nfseDocumentEvents.id, cancel.followup.documentEventId!));
    await sweeper.sweep(later(61));
    expect(await messages(cancel.followup.id)).toMatchObject([{ messageType: 'TEXT', body: `✅ NFS-e ${note.number} do pedido ${other.orderCode} cancelada na Empresa Teste.` }]);
    expect(await state(cancel.followup.id)).toMatchObject({ outcome: 'CANCELLED' });
    const third = await createConfirmedSale(db, world);
    const { document: kept } = await emitAndAuthorize(nero.fiscal, world, third.id);
    const refused = await confirm('cancelar_nfse', { numero_pedido: third.orderCode, numero_nota: null, motivo: 'OUTROS', justificativa: 'Cliente desistiu do serviço' });
    await db.update(s.nfseDocumentEvents).set({ status: 'REJECTED', lastError: 'E1235 Prazo encerrado' }).where(eq(s.nfseDocumentEvents.id, refused.followup.documentEventId!));
    await sweeper.sweep(later(61));
    expect((await messages(refused.followup.id))[0].body).toBe(`⚠️ O cancelamento da NFS-e ${kept.number} do pedido ${third.orderCode} foi recusado. Motivo: E1235 Prazo encerrado`);
    expect(await state(refused.followup.id)).toMatchObject({ outcome: 'CANCEL_REJECTED' });
  });
});

describe('espera, prazo, acesso e concorrência (RN23, RN24, RN26, D22)', () => {
  it('M8 uma vez aos 60 s; M9 às 24 h encerra EXPIRED', async () => {
    const { world, sweeper, emitted, messages, state } = await setup();
    const sale = await createConfirmedSale(db, world);
    const { followup } = await emitted(sale);
    await sweeper.sweep(later(30));
    expect(await messages(followup.id)).toHaveLength(0);
    await sweeper.sweep(later(61));
    await sweeper.sweep(later(120));
    expect((await messages(followup.id)).map((m) => m.logicalKey)).toEqual([`nero-nfse:${followup.id}:waiting`]);
    await sweeper.sweep(later(86_401));
    expect((await messages(followup.id)).map((m) => m.logicalKey).sort()).toEqual([`nero-nfse:${followup.id}:expired`, `nero-nfse:${followup.id}:waiting`]);
    expect(await state(followup.id)).toMatchObject({ status: 'EXPIRED', outcome: 'EXPIRED' });
  });

  it('permissão revogada: encerra sem mensagem (ACCESS_REVOKED)', async () => {
    const { world, nero, sweeper, emitted, messages, state } = await setup();
    const sale = await createConfirmedSale(db, world);
    const { followup, emissionId } = await emitted(sale);
    await nero.authorize(emissionId);
    await db.update(s.whatsappLinkCompanies).set({ status: 'REVOKED', revokedAt: new Date() }).where(eq(s.whatsappLinkCompanies.id, followup.companyLinkId));
    await sweeper.sweep(later(61));
    expect(await messages(followup.id)).toHaveLength(0);
    expect(await state(followup.id)).toMatchObject({ status: 'CANCELED', outcome: 'ACCESS_REVOKED' });
  });

  it('dois varredores ao mesmo tempo: uma mensagem só', async () => {
    const { world, nero, sweeper, delivery, emitted, messages } = await setup();
    const other = new NeroNfseFollowupService(nero.fiscal.database, nero.outbound, nero.conversations, delivery);
    const sale = await createConfirmedSale(db, world);
    const { followup, emissionId } = await emitted(sale);
    await nero.authorize(emissionId);
    await Promise.all([sweeper.sweep(later(61)), other.sweep(later(61))]);
    expect(await messages(followup.id)).toHaveLength(1);
  });

  it('predecessor: a resposta da confirmação quando existe; sem ela, espera até 60 s', async () => {
    const { world, nero, sweeper, emitted, messages } = await setup();
    const sale = await createConfirmedSale(db, world);
    const { followup, actionId, emissionId } = await emitted(sale);
    await nero.authorize(emissionId);
    await sweeper.sweep(later(5));
    expect(await messages(followup.id)).toHaveLength(0);
    const replyKey = `nero-action:${actionId}:${followup.originInboxEventId}`;
    await nero.outbound.enqueueText({ connectionId: nero.channel.connectionId, recipientId: nero.channel.senderId, logicalKey: replyKey, body: 'Pronto' });
    await sweeper.sweep(later(5));
    const [message] = await messages(followup.id);
    const [outbox] = await db.select().from(s.integrationOutbox).where(eq(s.integrationOutbox.aggregateId, message.id));
    expect(outbox.payload).toMatchObject({ predecessorLogicalKey: replyKey });
  });
});
```

O `nero.channel` (Task 11) precisa expor `connectionId` e `senderId` além do que já tem; se não expuser, acrescente ao retorno de `wahaChannel` (é o mesmo insert). `proposed` vem de `nero-xml-kit` (como nas Tasks 11 a 13).

- [ ] **Step 3: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-rules.test.ts -t "decisão do varredor" && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followup.test.ts`
Expected: FAIL (módulo inexistente).

- [ ] **Step 4: Implementar `backend/src/assistant/fiscal/nfse-followup.service.ts`**

```ts
// Acompanhamento fiscal do Nero (Spec Nero NFS-e D17, 9.3 e 10): lê o desfecho da SEFIN e avisa no WhatsApp com texto fixo.
// O módulo fiscal não conhece o Nero: aqui só se leem as tabelas fiscais pelas funções de nfse-rejections e nfse-sale-notes.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { assistantActions, companies, neroConversations, neroNfseFollowups, nfseDocumentEvents, nfseDocuments, nfseDps, nfseEmissionRequests, sales,
  whatsappInboxEvents, whatsappLinkCompanies, whatsappLinks, whatsappOutboundMessages } from '@gestaonf/database/schema';
import { DatabaseService } from '../../database/database.module.js';
import { asNfseEnvironment } from '../../fiscal/nfse-environments.js';
import { nfseDocumentPdf } from '../../fiscal/nfse-pdf.js';
import { cancellationOutcome, emissionOutcome } from '../../fiscal/nfse-rejections.js';
import { emissionDocuments, type SaleNote } from '../../fiscal/nfse-sale-notes.js';
import { can } from '../../permissions/actor.js';
import { WhatsAppOutboundService } from '../../whatsapp/whatsapp-outbound.service.js';
import { ConversationService } from '../conversation.service.js';
import { NeroDocumentDelivery, type UploadedDocument } from '../documents/document-delivery.js';
import { loadExecutionContext, type ExecutionContext } from '../execution-context.js';
import { expiredNotice, finalNotice, joinNumbers, noticeText, waitingNotice, type FollowupFacts } from '../nfse-texts.js';
import { deliverDocument } from '../tools/document-tools.js';

type Followup = typeof neroNfseFollowups.$inferSelect;
export type FollowupDecision = 'FINAL' | 'WAITING' | 'EXPIRED' | 'NONE';
const WAIT_MS = 60_000;
const EXPIRE_MS = 24 * 3_600_000;
const BATCH = 20;
const CAPTION_MAX = 1024;

/** RN22 a RN24, pura: o desfecho vence; sem ele, vencido às 24 h; aviso de espera único a partir de 60 s. */
export function followupDecision(row: Pick<Followup, 'createdAt' | 'waitingNoticeAt'>, final: boolean, now: Date): FollowupDecision {
  if (final) return 'FINAL';
  const age = now.getTime() - row.createdAt.getTime();
  if (age >= EXPIRE_MS) return 'EXPIRED';
  return age >= WAIT_MS && !row.waitingNoticeAt ? 'WAITING' : 'NONE';
}

type Facts = { final: boolean; facts: FollowupFacts; notes: SaleNote[] };

@Injectable()
export class NeroNfseFollowupService {
  private readonly logger = new Logger(NeroNfseFollowupService.name);

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(WhatsAppOutboundService) private readonly outbound: WhatsAppOutboundService,
    @Inject(ConversationService) private readonly conversations: ConversationService,
    @Inject(NeroDocumentDelivery) private readonly delivery: NeroDocumentDelivery,
  ) {}

  /** Uma rodada: até 20 pendentes, do mais antigo ao mais novo, sem trava na leitura. Falha numa linha não para as outras. */
  async sweep(now = new Date()) {
    const rows = await this.database.db.select().from(neroNfseFollowups).where(eq(neroNfseFollowups.status, 'PENDING'))
      .orderBy(asc(neroNfseFollowups.createdAt)).limit(BATCH);
    let sent = 0;
    for (const row of rows) {
      try {
        if (await this.process(row, now)) sent++;
      } catch (error) {
        this.logger.warn({ event: 'nero_nfse_followup_failed', followupId: row.id, companyId: row.companyId, errorType: error instanceof Error ? error.name : 'Unknown' });
      }
    }
    return { scanned: rows.length, sent };
  }

  private async process(row: Followup, now: Date) {
    const { final, facts, notes } = await this.facts(row);
    const decision = followupDecision(row, final, now);
    if (decision === 'NONE') return false;
    const predecessor = await this.predecessor(row, decision, now);
    if (predecessor === 'WAIT') return false;
    const ctx = await this.access(row);
    if (!ctx) return this.close(row, now, { status: 'CANCELED', outcome: 'ACCESS_REVOKED' }, null);
    const full = { ...facts, empresa: ctx.companyName } as FollowupFacts;
    const notice = decision === 'FINAL' ? finalNotice(full) : null;
    // D3 e RN25: PDF só na autorização, só das notas desta solicitação; staging recusado (conversa fechada, empresa fora do escopo) vira sufixo.
    let uploaded: UploadedDocument | null = null;
    const fileName = `nfse-pedido-${full.pedido}.pdf`;
    if (notice?.pdf && notes.length) {
      const sent = await deliverDocument(this.delivery, ctx, { bytes: await nfseDocumentPdf(notes), fileName, mimeType: 'application/pdf' });
      uploaded = 'uploaded' in sent ? sent.uploaded : null;
    }
    const text = notice ? noticeText(notice, Boolean(uploaded)) : decision === 'WAITING' ? waitingNotice(full) : expiredNotice(full);
    const update = decision === 'WAITING' ? { waitingNoticeAt: now }
      : notice ? { status: 'DONE', outcome: notice.outcome, closedAt: now } : { status: 'EXPIRED', outcome: 'EXPIRED', closedAt: now };
    return this.close(row, now, update, { decision, text, uploaded, fileName, predecessor, caption: `NFS-e ${joinNumbers(notes.map((note) => note.number))} do pedido ${full.pedido}` });
  }

  /** Fatos do desfecho (RN22), sem dado pessoal; `empresa` entra depois da revalidação. */
  private async facts(row: Followup): Promise<Facts> {
    const db = this.database.db;
    if (row.kind === 'CANCELLATION') {
      const [event] = await db.select({ status: nfseDocumentEvents.status, lastError: nfseDocumentEvents.lastError, number: nfseDocuments.number, environment: nfseDocuments.environment, pedido: sales.orderCode })
        .from(nfseDocumentEvents)
        .innerJoin(nfseDocuments, and(eq(nfseDocuments.companyId, nfseDocumentEvents.companyId), eq(nfseDocuments.id, nfseDocumentEvents.documentId)))
        .innerJoin(nfseDps, and(eq(nfseDps.companyId, nfseDocuments.companyId), eq(nfseDps.id, nfseDocuments.dpsId)))
        .innerJoin(sales, and(eq(sales.companyId, nfseDps.companyId), eq(sales.id, nfseDps.sourceSaleId)))
        .where(and(eq(nfseDocumentEvents.companyId, row.companyId), eq(nfseDocumentEvents.id, row.documentEventId!))).limit(1);
      const outcome = cancellationOutcome(event.status, event.lastError);
      return { final: outcome.final, notes: [], facts: { kind: 'CANCELLATION', pedido: event.pedido, empresa: '', environment: asNfseEnvironment(event.environment), number: event.number, rejected: outcome.rejected, reason: outcome.message } };
    }
    const [emission] = await db.select({ pedido: sales.orderCode, environment: nfseEmissionRequests.environment, substitutesDocumentId: nfseEmissionRequests.substitutesDocumentId })
      .from(nfseEmissionRequests).innerJoin(sales, and(eq(sales.companyId, nfseEmissionRequests.companyId), eq(sales.id, nfseEmissionRequests.saleId)))
      .where(and(eq(nfseEmissionRequests.companyId, row.companyId), eq(nfseEmissionRequests.id, row.emissionRequestId!))).limit(1);
    const outcome = emissionOutcome(await db.select({ status: nfseDps.status, lastError: nfseDps.lastError }).from(nfseDps)
      .where(and(eq(nfseDps.companyId, row.companyId), eq(nfseDps.emissionId, row.emissionRequestId!))));
    const notes = outcome.final ? await emissionDocuments(db, row.companyId, row.emissionRequestId!) : [];
    const [original] = emission.substitutesDocumentId ? await db.select({ number: nfseDocuments.number }).from(nfseDocuments)
      .where(and(eq(nfseDocuments.companyId, row.companyId), eq(nfseDocuments.id, emission.substitutesDocumentId))).limit(1) : [];
    return { final: outcome.final, notes, facts: { kind: row.kind as 'ISSUE' | 'SUBSTITUTION', pedido: emission.pedido, empresa: '', environment: asNfseEnvironment(emission.environment),
      authorized: notes.map((note) => note.number), rejected: outcome.rejected, reason: outcome.message, original: original?.number ?? null } };
  }

  /** D22: depois do aviso de espera, ele; senão, a resposta da confirmação; sem ela, espera até 60 s da criação e segue sem predecessor. */
  private async predecessor(row: Followup, decision: FollowupDecision, now: Date): Promise<string | null | 'WAIT'> {
    const waiting = `nero-nfse:${row.id}:waiting`;
    const reply = `nero-action:${row.assistantActionId}:${row.originInboxEventId}`;
    const found = new Set((await this.database.db.select({ key: whatsappOutboundMessages.logicalKey }).from(whatsappOutboundMessages)
      .where(inArray(whatsappOutboundMessages.logicalKey, [waiting, reply]))).map((item) => item.key));
    if (decision !== 'WAITING' && found.has(waiting)) return waiting;
    if (found.has(reply)) return reply;
    return now.getTime() - row.createdAt.getTime() < WAIT_MS ? 'WAIT' : null;
  }

  /** RN26: vínculo ativo, empresa vinculada e `sales.access`, com a autoridade da execução da própria ação. */
  private async access(row: Followup): Promise<ExecutionContext | null> {
    const db = this.database.db;
    const [link] = await db.select({ id: whatsappLinks.id }).from(whatsappLinks)
      .where(and(eq(whatsappLinks.id, row.linkId), eq(whatsappLinks.userId, row.userId), eq(whatsappLinks.status, 'ACTIVE'))).limit(1);
    const [companyLink] = await db.select({ id: whatsappLinkCompanies.id }).from(whatsappLinkCompanies)
      .where(and(eq(whatsappLinkCompanies.id, row.companyLinkId), eq(whatsappLinkCompanies.linkId, row.linkId), eq(whatsappLinkCompanies.companyId, row.companyId), eq(whatsappLinkCompanies.status, 'ACTIVE'))).limit(1);
    const [company] = await db.select({ tradeName: companies.tradeName }).from(companies).where(eq(companies.id, row.companyId)).limit(1);
    const [action] = await db.select({ runId: assistantActions.assistantRunId }).from(assistantActions).where(eq(assistantActions.id, row.assistantActionId)).limit(1);
    if (!link || !companyLink || !company || !action?.runId) return null;
    const ctx = await loadExecutionContext(db, { channel: 'WHATSAPP', confirmation: 'TEXT', userId: row.userId, companyId: row.companyId, companyLinkId: row.companyLinkId,
      companyName: company.tradeName.trim(), linkId: row.linkId, conversationId: row.conversationId, runId: action.runId });
    return ctx && can(ctx.actor, 'sales.access') ? ctx : null;
  }

  /**
   * Trava a linha (SKIP LOCKED), confere PENDING, enfileira e grava o estado no mesmo commit (RN27 incluída). Outro varredor que chegue
   * junto não acha a linha; a logicalKey única é a última barreira. Staging órfão de quem perdeu a corrida: limpeza de staging existente.
   */
  private async close(row: Followup, now: Date, update: Partial<Followup>, message: { decision: FollowupDecision; text: string; uploaded: UploadedDocument | null; fileName: string; predecessor: string | null; caption: string } | null) {
    return this.database.db.transaction(async (tx) => {
      const [locked] = await tx.select().from(neroNfseFollowups).where(and(eq(neroNfseFollowups.id, row.id), eq(neroNfseFollowups.status, 'PENDING')))
        .limit(1).for('update', { skipLocked: true });
      if (!locked || (message?.decision === 'WAITING' && locked.waitingNoticeAt)) return false;
      let outboundId: string | null = null;
      if (message) {
        const [origin] = await tx.select({ connectionId: whatsappInboxEvents.connectionId, senderId: whatsappInboxEvents.senderId, chatId: whatsappInboxEvents.chatId })
          .from(whatsappInboxEvents).where(eq(whatsappInboxEvents.id, row.originInboxEventId)).limit(1);
        if (!origin?.senderId) return false;
        // Ativação vigente e prazo contado do enfileiramento (originAt nulo): o aviso não herda a idade da entrada de origem.
        const address = { connectionId: origin.connectionId, recipientId: origin.senderId, chatId: origin.chatId, originAt: null, linkId: row.linkId,
          companyId: row.companyId, companyLinkId: row.companyLinkId, conversationId: row.conversationId,
          ...(message.predecessor ? { predecessorLogicalKey: message.predecessor } : {}) };
        const key = `nero-nfse:${row.id}:${message.decision === 'FINAL' ? 'final' : message.decision === 'WAITING' ? 'waiting' : 'expired'}`;
        if (message.uploaded && message.text.length <= CAPTION_MAX) {
          outboundId = await this.outbound.enqueueDocument({ ...address, body: message.text, logicalKey: key, document: { ...message.uploaded, fileName: message.fileName } as never }, tx);
        } else {
          outboundId = await this.outbound.enqueueText({ ...address, body: message.text, logicalKey: key }, tx);
          if (message.uploaded) {
            await this.outbound.enqueueDocument({ ...address, predecessorLogicalKey: key, body: message.caption, logicalKey: `${key}:pdf`, document: { ...message.uploaded, fileName: message.fileName } as never }, tx);
          }
        }
      }
      await tx.update(neroNfseFollowups).set(update).where(and(eq(neroNfseFollowups.id, row.id), eq(neroNfseFollowups.status, 'PENDING')));
      if (message && outboundId) {
        const [conversation] = await tx.select({ status: neroConversations.status }).from(neroConversations).where(eq(neroConversations.id, row.conversationId)).limit(1);
        if (conversation && conversation.status !== 'CLOSED') {
          await this.conversations.append(row.conversationId, [{ role: 'ASSISTANT', content: message.text, source: 'SYSTEM', outboundMessageId: outboundId }], tx);
        }
      }
      this.logger.log({ event: 'nero_nfse_followup_closed', followupId: row.id, companyId: row.companyId, kind: row.kind, decision: message?.decision ?? 'ACCESS_REVOKED',
        outcome: update.outcome ?? null, attached: Boolean(message?.uploaded), sent: Boolean(outboundId) });
      return Boolean(outboundId);
    });
  }
}
```

Notas para o Implementador:
- O `as never` no `document` cobre a união `UploadedDocument` (Meta `{ mediaId }` ou WAHA staged); o acompanhamento só nasce de confirmação WAHA (D18), então na prática é sempre `WAHA_STAGED` com `mimeType`. Se o typecheck aceitar sem o cast, tire-o.
- O log sai de dentro da transação por simplicidade; se o padrão do repositório for logar depois do commit (como `ActionService`), mova-o para depois do `transaction`.
- `companies.tradeName` é o nome que aparece nas mensagens (M1, M2, M5, M7). Em conta com empresas de mesmo nome o `TurnScope` desambigua; aqui não há escopo de turno, e o nome fantasia basta para o aviso.

- [ ] **Step 5: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-rules.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followup.test.ts && npm run typecheck`
Expected: PASS. Rode o arquivo de integração 5 vezes seguidas (concorrência): `for i in 1 2 3 4 5; do node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followup.test.ts -t "dois varredores" || break; done`.

- [ ] **Step 6: Não commitar.**

### Task 21A: Falha permanente no varredor (RN25, RN26a)

Lacuna apontada pelo Revisor na Etapa 6: uma linha FINAL com falha permanente nunca expirava, e 20 delas travavam o lote. A 0075 ainda não foi aplicada em nenhum banco (conferido no dev em 09/12: 75 migrations, sem `nero_nfse_followups`), por isso é recriada.

**Files:**
- Modify: `backend/database/src/schema.ts` (`neroNfseFollowups`: coluna `failures`, `FAILED` no outcome, `_failures_chk`)
- Recreate: `backend/database/drizzle/0075_nero_nfse_followups.sql`, `meta/0075_snapshot.json`, entrada idx 75 de `meta/_journal.json`
- Modify: `backend/src/assistant/fiscal/nfse-followup.service.ts`
- Test: `backend/tests/nero-nfse-followups-migration.test.ts` e `backend/tests/nero-nfse-followup.test.ts` (acrescentar)

- [ ] **Step 1: Teste da migration (falha).** No `it('status e encerramento andam juntos; outcome fora da lista é recusado'`, acrescente:

```ts
    await env.db.insert(s.neroNfseFollowups).values({ ...row, kind: 'ISSUE', emissionRequestId: emissionId, status: 'CANCELED', outcome: 'FAILED', closedAt: new Date() });
```

e um `it` novo (use o `other` do primeiro teste, ou crie a solicitação do mesmo jeito):

```ts
  it('falhas não podem ser negativas', async () => {
    const other = await seededTarget();
    expect(await failure(env.db.insert(s.neroNfseFollowups).values({ ...other.row, kind: 'ISSUE', emissionRequestId: other.emissionId, failures: -1 }))).toBe('nero_nfse_followups_failures_chk');
  });
```

(`seededTarget` é o helper já usado no arquivo para montar `row`/`emissionId`; se tiver outro nome, use o existente.)

- [ ] **Step 2: Testes do varredor (falham).** Em `nero-nfse-followup.test.ts` (importe `seedEmission` de `./nfse-fixtures.js` e `randomUUID` de `node:crypto`):

```ts
describe('falha permanente (RN25, RN26a)', () => {
  it('PDF que não pode ser gerado: aviso em texto com o sufixo, DONE', async () => {
    const { world, sweeper, emitted, messages, state } = await setup();
    const { followup, emissionId } = await emitted(await createConfirmedSale(db, world));
    // XML oficial inválido (o mesmo da fixture seedEmission): a DPS fica autorizada, mas o DANFSe não pode ser gerado.
    const [dps] = await db.select().from(s.nfseDps).where(eq(s.nfseDps.emissionId, emissionId));
    await db.update(s.nfseDps).set({ status: 'AUTHORIZED' }).where(eq(s.nfseDps.id, dps.id));
    await db.insert(s.nfseDocuments).values({ companyId: world.company, dpsId: dps.id, environment: 'HOMOLOGATION', accessKey: `${randomUUID().replace(/-/g, '')}000000000000000000`.slice(0, 50),
      number: '777', officialXml: '<NFSe/>', xmlSha256: 'a'.repeat(64), authorizedAt: new Date() });
    await sweeper.sweep(later(61));
    const [message] = await messages(followup.id);
    expect(message.messageType).toBe('TEXT');
    expect(message.body.endsWith(NFSE_TEXT.noPdfSuffix)).toBe(true);
    expect(await state(followup.id)).toMatchObject({ status: 'DONE', outcome: 'AUTHORIZED' });
  });

  it('origem sem remetente: encerra FAILED sem mensagem e sem staging', async () => {
    const { world, nero, sweeper, delivery, emitted, messages, state } = await setup(new RecordingDelivery());
    const { followup, emissionId } = await emitted(await createConfirmedSale(db, world));
    await nero.authorize(emissionId);
    await db.update(s.whatsappInboxEvents).set({ senderId: null, senderResolution: 'UNRESOLVED' }).where(eq(s.whatsappInboxEvents.id, followup.originInboxEventId));
    await sweeper.sweep(later(61));
    expect(await messages(followup.id)).toHaveLength(0);
    expect((delivery as RecordingDelivery).files).toHaveLength(0);
    expect(await state(followup.id)).toMatchObject({ status: 'CANCELED', outcome: 'FAILED', closedAt: expect.any(Date) });
  });

  it('20 linhas com erro persistente encerram na quinta falha e deixam a mais nova seguir', async () => {
    const { world, sweeper, emitted, state } = await setup(new RecordingDelivery());
    const template = (await emitted(await createConfirmedSale(db, world))).followup;
    await db.update(s.nfseDps).set({ status: 'REJECTED', lastError: 'E0001 Recusa de teste' }).where(eq(s.nfseDps.emissionId, template.emissionRequestId!));
    const poison: string[] = [];
    for (let i = 0; i < 20; i++) {
      const sale = await createConfirmedSale(db, world);
      const { emission } = await seedEmission(db, world, sale, { dpsStatus: 'REJECTED', number: 900 + i });
      const { id: _id, createdAt: _created, ...base } = template;
      const [row] = await db.insert(s.neroNfseFollowups).values({ ...base, emissionRequestId: emission.id, createdAt: new Date(template.createdAt.getTime() - (20 - i) * 1000) }).returning();
      poison.push(row.id);
    }
    const original = (NeroNfseFollowupService.prototype as unknown as { facts: (row: { id: string }) => Promise<unknown> }).facts;
    const spy = vi.spyOn(NeroNfseFollowupService.prototype as never, 'facts').mockImplementation(function (this: unknown, row: { id: string }) {
      if (poison.includes(row.id)) throw new Error('falha persistente simulada');
      return original.call(this, row);
    } as never);
    try {
      for (let tick = 0; tick < 4; tick++) await sweeper.sweep(later(61));
      expect(await state(template.id)).toMatchObject({ status: 'PENDING' });
      expect(await state(poison[0])).toMatchObject({ status: 'PENDING', failures: 4 });
      await sweeper.sweep(later(61));
      for (const id of poison) expect(await state(id)).toMatchObject({ status: 'CANCELED', outcome: 'FAILED', failures: 5 });
      await sweeper.sweep(later(61));
      expect(await state(template.id)).toMatchObject({ status: 'DONE', outcome: 'REJECTED' });
    } finally { spy.mockRestore(); }
  });
});
```

Ajuste o retorno de `seedEmission` ao formato real (o id da solicitação). Se `nfseDocumentPdf` aceitar `<NFSe/>` sem lançar, troque o primeiro teste por um `vi.spyOn` no método que gera o PDF dentro do serviço (por exemplo, extraindo `private renderPdf(notes)`) e faça-o lançar: o que se prova é o fallback. Estes testes pesados levam timeout explícito (`30_000`), como os demais do arquivo.

- [ ] **Step 3: Rodar e ver falhar.**
Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followup.test.ts -t "falha permanente"`
Expected: FAIL.

- [ ] **Step 4: Schema e migration.** Aplique no `schema.ts` o delta da Task 8 (coluna `failures`, `FAILED`, `_failures_chk`). A 0075 não foi aplicada em nenhum banco: ela é **recriada**, não ganha uma 0076. Apague `backend/database/drizzle/0075_nero_nfse_followups.sql` e `backend/database/drizzle/meta/0075_snapshot.json`, e tire de `meta/_journal.json` só o objeto `"idx": 75` (e a vírgula que o precede). Depois:
Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run db:generate -w @gestaonf/database -- --name nero_nfse_followups && npm run db:check -w @gestaonf/database`
Expected: nova `0075_nero_nfse_followups.sql` com `"failures" smallint DEFAULT 0 NOT NULL`, o CHECK de outcome com `FAILED` e o `nero_nfse_followups_failures_chk`; `db:check` sem erros. Não aplicar no dev. Se a 0075 já estiver aplicada em algum banco, pare e acione o Arquiteto (o caminho vira uma 0076 com `ALTER TABLE`).

- [ ] **Step 5: Serviço.** Em `nfse-followup.service.ts`:

(a) Constante e contagem de falha (importe `sql` de `drizzle-orm`):

```ts
/** RN26a: na quinta falha inesperada, a linha encerra sem mensagem e deixa de ocupar o lote. */
const MAX_FAILURES = 5;
```

No `catch` de `sweep`, troque o corpo por:

```ts
        const closed = await this.recordFailure(row, now).catch(() => false);
        this.logger.warn({ event: 'nero_nfse_followup_failed', followupId: row.id, companyId: row.companyId, errorType: error instanceof Error ? error.name : 'Unknown', closed });
```

e acrescente à classe:

```ts
  /** Conta a falha e, na quinta, encerra no mesmo UPDATE. Só linha PENDING; com o banco fora, este UPDATE também falha e nada encerra por engano. */
  private async recordFailure(row: Followup, now: Date) {
    const t = neroNfseFollowups;
    const giveUp = sql`${t.failures} + 1 >= ${MAX_FAILURES}`;
    const [after] = await this.database.db.update(t).set({
      failures: sql`${t.failures} + 1`,
      status: sql`CASE WHEN ${giveUp} THEN 'CANCELED' ELSE ${t.status} END`,
      outcome: sql`CASE WHEN ${giveUp} THEN 'FAILED' ELSE ${t.outcome} END`,
      closedAt: sql`CASE WHEN ${giveUp} THEN ${now.toISOString()}::timestamptz ELSE ${t.closedAt} END`,
    }).where(and(eq(t.id, row.id), eq(t.status, 'PENDING'))).returning({ status: t.status });
    return after?.status === 'CANCELED';
  }
```

(b) Origem lida antes do staging. Novo método:

```ts
  /** Endereço de resposta da entrada de origem (D18). Sem remetente não há para onde responder (RN26a). */
  private async origin(row: Followup) {
    const [origin] = await this.database.db.select({ connectionId: whatsappInboxEvents.connectionId, senderId: whatsappInboxEvents.senderId, chatId: whatsappInboxEvents.chatId })
      .from(whatsappInboxEvents).where(eq(whatsappInboxEvents.id, row.originInboxEventId)).limit(1);
    return origin?.senderId ? { connectionId: origin.connectionId, senderId: origin.senderId, chatId: origin.chatId } : null;
  }
```

Em `process`, logo depois de `if (!ctx) return this.close(...)`:

```ts
    const origin = await this.origin(row);
    if (!origin) return this.close(row, now, { status: 'CANCELED', outcome: 'FAILED', closedAt: now }, null);
```

e o objeto `message` passado a `close` ganha `origin`. Em `close`, o tipo de `message` ganha `origin: { connectionId: string; senderId: string; chatId: string | null }`; saem a consulta a `whatsappInboxEvents` e o `if (!origin?.senderId) return false;`, e `address` passa a usar `message.origin.connectionId`, `message.origin.senderId` e `message.origin.chatId`. No log final de `close`, troque `decision: message?.decision ?? 'ACCESS_REVOKED'` por `decision: message?.decision ?? update.outcome`.

(c) PDF que não pode ser gerado (RN25):

```ts
    if (notice?.pdf && notes.length) {
      let bytes: Buffer | null = null;
      try {
        bytes = await nfseDocumentPdf(notes);
      } catch (error) {
        this.logger.warn({ event: 'nero_nfse_followup_pdf_failed', followupId: row.id, companyId: row.companyId, errorType: error instanceof Error ? error.name : 'Unknown' });
      }
      if (bytes) {
        const sent = await deliverDocument(this.delivery, ctx, { bytes, fileName, mimeType: 'application/pdf' });
        uploaded = 'uploaded' in sent ? sent.uploaded : null;
      }
    }
```

- [ ] **Step 6: Rodar.**
Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followups-migration.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followup.test.ts && node ../node_modules/vitest/vitest.mjs run tests/nfse-production.test.ts && npm run typecheck`
Expected: PASS. O `nfse-production.test.ts` continua com `pending() - 7` (a 0075 é a mesma migration, recriada).

- [ ] **Step 7: Não commitar.**

### Task 22: Worker de 5 s, injeção e retenção dos acompanhamentos

**Files:**
- Create: `backend/src/jobs/nero-nfse-followup-worker.service.ts`
- Modify: `backend/src/jobs/worker.module.ts:29` (provider)
- Modify: `backend/src/assistant/assistant.module.ts` (provider e export de `NeroNfseFollowupService`; arquivo da outra frente: só essas duas listas)
- Modify: `backend/src/assistant/nero-retention.service.ts` (`nfseFollowups` no relatório)
- Test: `backend/tests/nero-nfse-followup.test.ts` (acrescentar)

- [ ] **Step 1: Teste de retenção (falha)**

```ts
import { NeroRetentionService } from '../src/assistant/nero-retention.service.js';

describe('retenção dos acompanhamentos (30 dias)', () => {
  it('apaga só os encerrados há mais de 30 dias; pendentes e recentes ficam', async () => {
    const { world, nero, sweeper, emitted, state } = await setup();
    const old = await emitted(await createConfirmedSale(db, world));
    const recent = await emitted(await createConfirmedSale(db, world));
    const pending = await emitted(await createConfirmedSale(db, world));
    await nero.authorize(old.emissionId);
    await nero.authorize(recent.emissionId);
    await sweeper.sweep(later(61));
    await db.update(s.neroNfseFollowups).set({ closedAt: new Date(Date.now() - 31 * 86_400_000) }).where(eq(s.neroNfseFollowups.id, old.followup.id));
    const report = await new NeroRetentionService(nero.fiscal.database, nero.conversations).run();
    expect(report.nfseFollowups).toBe(1);
    expect(await state(old.followup.id)).toBeUndefined();
    expect(await state(recent.followup.id)).toMatchObject({ status: 'DONE' });
    expect(await state(pending.followup.id)).toMatchObject({ status: 'PENDING' });
  });
});
```

O `run()` também redige ações e entradas antigas do banco isolado deste arquivo; só o contador `nfseFollowups` é conferido. Se o construtor de `NeroRetentionService` tiver mais dependências, siga a assinatura atual (`nero-retention.service.ts:31-34`: `DatabaseService`, `ConversationService`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followup.test.ts -t "retenção"`
Expected: FAIL (`nfseFollowups` indefinido).

- [ ] **Step 3: Retenção**

Em `RetentionReport`, acrescente `nfseFollowups: number;`. Em `run`, antes do `return`:

```ts
    // Acompanhamentos fiscais encerrados (Spec Nero NFS-e 8.6): sem dado pessoal, mas sem uso depois do aviso. Pendentes nunca saem daqui.
    const nfseFollowups = await this.countUpdated(sql`
      DELETE FROM nero_nfse_followups
      WHERE id IN (
        SELECT id FROM nero_nfse_followups
        WHERE status <> 'PENDING' AND closed_at < ${cutoff}
        ORDER BY closed_at LIMIT ${BATCH} FOR UPDATE SKIP LOCKED
      )
      RETURNING id
    `, maxBatches);
```

e inclua `nfseFollowups` no objeto devolvido. O worker de retenção já loga o relatório inteiro quando algum contador é positivo.

- [ ] **Step 4: Worker**

`backend/src/jobs/nero-nfse-followup-worker.service.ts`, no molde de `accountant-xml-worker.service.ts`:

```ts
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { NeroNfseFollowupService } from '../assistant/fiscal/nfse-followup.service.js';

/** Avisos de desfecho da NFS-e pedida pelo Nero (Spec Nero NFS-e 9.3): uma rodada a cada 5 s, nunca duas ao mesmo tempo no processo. */
@Injectable()
export class NeroNfseFollowupWorkerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(NeroNfseFollowupWorkerService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | null = null;
  private stopping = false;
  constructor(@Inject(NeroNfseFollowupService) private readonly followups: NeroNfseFollowupService) {}
  onApplicationBootstrap() { this.tick(); this.timer = setInterval(() => this.tick(), 5_000); }
  private tick() {
    if (this.running || this.stopping) return;
    this.running = this.followups.sweep()
      .then(() => undefined)
      .catch((error: unknown) => this.logger.error({ event: 'nero_nfse_followup_sweep_failed', errorType: error instanceof Error ? error.name : 'Unknown' }))
      .finally(() => { this.running = null; });
  }
  async onModuleDestroy() { this.stopping = true; if (this.timer) clearInterval(this.timer); await this.running; }
}
```

Mais de um processo de worker é seguro: a trava `SKIP LOCKED` e a `logicalKey` única impedem mensagem duplicada (T8, "dois varredores").

`worker.module.ts`: acrescente `NeroNfseFollowupWorkerService` aos `providers` (o `AssistantModule` já está em `imports`). `assistant.module.ts`: acrescente `NeroNfseFollowupService` aos `providers` e aos `exports`. As quatro dependências (`DatabaseService`, `WhatsAppOutboundService`, `ConversationService`, `NeroDocumentDelivery`) já são resolvidas nesse módulo (`assistant.module.ts:57-74`).

- [ ] **Step 5: Rodar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-followup.test.ts && npm run typecheck`
Expected: PASS. Confira também que a aplicação do worker sobe a injeção sem erro rodando o teste que monta o `WorkerModule`, se existir (`grep -rln "WorkerModule" tests`); se não existir, o typecheck e o Revisor cobrem.

- [ ] **Step 6: Não commitar.** Fim da Etapa 6: acionar o Revisor (foco: ordem das mensagens, duplicidade, RN26 e PII nos logs).

---

# Etapa 7. Prompt e fechamento

### Task 23: Prompt, ajuda e versão (16.1 a 16.4)

**Files:**
- Modify: `backend/src/assistant/prompt.ts` (l.6, 73, 74, 76 e o bloco novo; arquivo da outra frente: só esses trechos)
- Modify: `backend/src/support/help/nero-whatsapp.md:28`
- Test: `backend/tests/nero-nfse-prompt.test.ts` (novo)

- [ ] **Step 1: Teste que falha**

```ts
// Regras do prompt para NFS-e (Spec Nero NFS-e 16.1 a 16.4).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildInstructions, NERO_PROMPT_VERSION, ONLY_ON_WEB_GUIDANCE } from '../src/assistant/prompt.js';

const companies = [{ label: 'Empresa A', today: '2026-12-08' }];
const write = buildInstructions({ companies, focus: 'Empresa A', canWrite: true, pendingSummaries: [], confirmation: 'TEXT' });
const readOnly = buildInstructions({ companies, focus: 'Empresa A', canWrite: false, pendingSummaries: [] });

describe('prompt: notas fiscais', () => {
  it('versão nova, maior que a vigente antes desta funcionalidade', () => {
    expect(NERO_PROMPT_VERSION > '2026-12-08.6').toBe(true);
    expect(NERO_PROMPT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.\d+$/);
  });
  it('arquivos e situação valem com e sem gravação; o aviso antigo de PDF sai', () => {
    for (const text of [write, readOnly]) {
      expect(text).toContain('use enviar_nota');
      expect(text).toContain('Quando perguntarem se a nota saiu, use enviar_nota com PDF.');
      expect(text).not.toContain('Ainda não envio o PDF da nota fiscal');
    }
  });
  it('gravação: lote, justificativa, nunca anunciar o resultado e alíquota no site', () => {
    expect(write).toContain('proponha criar_venda e emitir_nfse com {"$ref": n} no mesmo lote');
    expect(write).toContain('corrigir_nfse, as alterações e emitir_nfse, nessa ordem e no mesmo lote');
    expect(write).toContain('numa frase de 15 a 255 caracteres, só com o que o usuário disse');
    expect(write).toContain('Nunca diga que a nota foi emitida, corrigida ou cancelada.');
    expect(write).toContain('Cadastros › Empresa');
    expect(readOnly).not.toContain('use cancelar_nfse');
  });
  it('permissão negada cobre a nota; desistir da correção e reconsultar ficam no site', () => {
    expect(write).toContain('emitir, corrigir ou cancelar nota fiscal, enviar o PDF ou o XML da nota');
    expect(write).toContain(`desistir da correção de uma nota ou reconsultar uma nota sem resposta, responda exatamente: "${ONLY_ON_WEB_GUIDANCE}, em Portal de Serviços."`);
  });
  it('ajuda do WhatsApp sem a frase antiga e sem enquete', () => {
    const help = readFileSync(new URL('../src/support/help/nero-whatsapp.md', import.meta.url), 'utf8');
    expect(help).not.toContain('Para obter o PDF da nota fiscal, acesse o pedido no GestãoNF');
    expect(help).toContain('Peça para emitir, corrigir ou cancelar a nota de um pedido');
    expect(help).not.toContain('enquete');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-prompt.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`prompt.ts`:
- l.6: `export const NERO_PROMPT_VERSION = '2026-12-08.7';` (ou a próxima livre, maior que a vigente no dia da implementação; os testes de versão antigos usam `not.toBe` e continuam passando).
- l.73: remova a linha "Ainda não envio o PDF da nota fiscal...". No mesmo lugar (bloco que vale com e sem gravação), acrescente:

```ts
    '- Para o PDF, o XML ou a situação da nota de um pedido, use enviar_nota. Quando perguntarem se a nota saiu, use enviar_nota com PDF.',
```

- l.74: na lista do `NOT_ALLOWED_GUIDANCE`, depois de "enviar os XMLs das notas pelo WhatsApp ou ao contador,", acrescente "emitir, corrigir ou cancelar nota fiscal, enviar o PDF ou o XML da nota,".
- l.76: ao fim da linha, acrescente ` Para desistir da correção de uma nota ou reconsultar uma nota sem resposta, responda exatamente: "${ONLY_ON_WEB_GUIDANCE}, em Portal de Serviços."` (dentro do mesmo template).
- No bloco de gravação (o mesmo de `anexar_arquivo`, perto da l.99, só com `canWrite`), acrescente as linhas da 16.1:

```ts
      '- Notas fiscais: para emitir, use emitir_nfse com o número de um pedido confirmado. A nota cobre os serviços do pedido que ainda não têm nota. Não existe nota por parcela nem por parte do valor.',
      '- Para lançar a venda e emitir, proponha criar_venda e emitir_nfse com {"$ref": n} no mesmo lote.',
      '- Nota recusada: ajude a corrigir o cadastro ou o pedido e proponha emitir_nfse de novo, no mesmo lote das correções.',
      '- Nota autorizada com erro: proponha corrigir_nfse, as alterações e emitir_nfse, nessa ordem e no mesmo lote. Para MEI e ME/EPP, data da prestação, CPF/CNPJ do cliente e valor não mudam na correção: nesse caso, explique e ofereça cancelar e emitir de novo depois que o cancelamento for registrado.',
      '- Para cancelar, use cancelar_nfse. Se o motivo não ficou claro, pergunte.',
      '- Justificativa da correção ou do cancelamento: escreva você mesmo, numa frase de 15 a 255 caracteres, só com o que o usuário disse.',
      '- Nunca diga que a nota foi emitida, corrigida ou cancelada. Depois da confirmação, a SEFIN responde e o usuário recebe o aviso aqui automaticamente.',
      '- Se a emissão voltar pedindo a Alíquota do Simples Nacional, repasse a mensagem e oriente preencher em Cadastros › Empresa, no site. Não peça o percentual nem tente gravá-lo.',
```

`nero-whatsapp.md:28`: troque a segunda frase ("Para obter o PDF da nota fiscal, acesse o pedido no GestãoNF.") por:

"Peça para emitir, corrigir ou cancelar a nota de um pedido: o Nero mostra o resumo com a pergunta (com 'de homologação' quando for teste) e grava quando você responde *sim*. O resultado da SEFIN chega aqui sozinho, com o PDF quando a nota é autorizada. Peça o PDF ou o XML da nota de um pedido quando quiser. Você precisa de **Emitir NFS-e**, **Corrigir NFS-e** ou **Cancelar NFS-e**, conforme a ação."

(Texto da 16.3 ajustado à confirmação por texto: "pergunta na enquete" vira "resumo com a pergunta... responde *sim*". Confira na outra frente como a ajuda descreve a confirmação e use o mesmo verbo.)

- [ ] **Step 4: Rodar e conferir travessão**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && node ../node_modules/vitest/vitest.mjs run tests/nero-nfse-prompt.test.ts && for t in nero-xml-prompt nero-no-dash nero-company-fiscal nero-crm-tools nero-proposal-tools nero-texts-punctuation; do node ../node_modules/vitest/vitest.mjs run tests/$t.test.ts || break; done && LC_ALL=C.UTF-8 grep -nP "\x{2013}|\x{2014}" src/assistant/prompt.ts src/support/help/nero-whatsapp.md src/assistant/nfse-texts.ts src/assistant/tools/nfse-*.ts src/assistant/fiscal/nfse-followup.service.ts`
Expected: PASS em todos; o grep não imprime nada.

- [ ] **Step 5: Não commitar.**

### Task 24: Verificação final, roteiro manual e live (Pedro)

**Files:** nenhum novo.

- [ ] **Step 1: Typecheck e migration**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run typecheck -w @gestaonf/api && npm run db:check -w @gestaonf/database`
Expected: sem erros.

- [ ] **Step 2: Suítes, um arquivo por vez**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && for t in nfse-production nfse-sale-auto-cancel nero-nfse-rules nero-nfse-followups-migration nero-nfse-operations nero-nfse-confirmation nero-nfse-files nero-nfse-followup nero-nfse-prompt nero-document-types waha-delivery-mime nero-multicompany nero-text-confirmation nero-crm-tools nero-sales-concurrency nero-sales-conversation nero-company-fiscal nero-company-isolation nero-users nero-xml-whatsapp nero-xml-accountant nero-no-dash nero-texts-punctuation; do echo "== $t"; node ../node_modules/vitest/vitest.mjs run tests/$t.test.ts || break; done`
Expected: todos PASS. Falha num arquivo da outra frente que já falhava antes desta implementação: registre e reporte, sem corrigir.

- [ ] **Step 3: Travessão em tudo que esta funcionalidade tocou**

Run: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && git status --short | awk '{print $2}' | grep -E '\.(ts|md)$' | xargs LC_ALL=C.UTF-8 grep -nP "\x{2013}|\x{2014}"`
Expected: nenhuma linha nova desta funcionalidade (arquivos da outra frente com travessão pré-existente: reportar, não mexer).

- [ ] **Step 4: Roteiro manual (Pedro, homologação, banco de dev com a 0075 aplicada por ele)**

1. WhatsApp (WAHA): "emite a nota do pedido X". O resumo abre com "Emitir nota de homologação na *Empresa*?", mostra tomador, valor, competência, serviços e "Ambiente: homologação". Responder "sim": "Pronto! Gravei..." com "Assim que a SEFIN responder, eu te aviso aqui."; em seguida chega o aviso com o PDF.
2. Pedido com dois serviços de códigos diferentes: "Emitir notas de homologação na...?" e um aviso com as duas notas.
3. Correção: "a descrição saiu errada no pedido X": lote corrigir + alterar + emitir, uma confirmação, aviso da substituta.
4. Cancelamento com a chave "Cancelar nota cancela venda" desligada e ligada (Configurações): o resumo muda; com ela ligada e um usuário sem excluir vendas, a recusa é a do site.
5. "manda o PDF e o XML da nota do pedido X": dois arquivos; nota cancelada sai com a marca.
6. Usuário só com acesso a vendas: emitir, corrigir e cancelar respondem a orientação genérica; enviar_nota funciona.
7. Desconectar o WhatsApp da empresa antes do desfecho: nenhum aviso chega e o acompanhamento fica CANCELED/ACCESS_REVOKED.
8. Modal de recusa do site continua aparecendo para a nota recusada pelo Nero (RN28).

- [ ] **Step 5: Live em homologação (Pedro), Spec 15:** L1 = F1 com o PDF recebido no aviso; L2 = F4 (correção numa confirmação); L3 = F5 (cancelamento, com a chave desligada e ligada); L4 = F2 (lançar e emitir com `$ref`). Pelo WhatsApp de homologação, com o modelo real.

- [ ] **Step 6: Não commitar.** Revisão final integrada do Revisor; depois, o resumo consolidado ao Pedro.

---

## Ajustes de requisito em relação à Spec aprovada (validar com o Pedro)

| # | Spec | Plan | Motivo (evidência) |
|---|---|---|---|
| A1 | RN13 e 17.2: "cancelar a nota não cancela a venda", condicional à Spec Configurações | A chave **já vale** para o Nero. `cancelar_nfse` lê `cancelSaleOnNfseCancel` e passa `cancelSale` ao núcleo; com ela ligada, o resumo avisa (venda cancelada e recebimentos estornados, ou "a venda continua ativa" se houver outra nota) | Configurações commitada (2d34534); `requestCancellation` já recebe `cancelSale`, confere o retrato e a permissão extra (nfse-document-actions.service.ts:37-73) |
| A2 | RN32: sem permissão, sempre `NOT_ALLOWED_GUIDANCE` | Continua valendo para a permissão da ferramenta. Com a chave ligada e sem "Excluir venda" + "Estornar baixa", a recusa é a mensagem do site (`NFSE_CANCEL_SALE_PERMISSION_MESSAGE`), que explica a chave | É a mesma regra e o mesmo texto do site; esconder a causa deixaria o usuário sem saída |
| A3 | D14, cancelamento: `sha256(documentId:status)` | `sha256(documentId:status:cancelSale:(cancelSale && últimaVigente))` | Mudar a chave entre proposta e confirmação muda o efeito na venda; tem de dar "resultado mudou" |
| A4 | D14, emissão: `{kind, environment, substitutesDocumentId, content}` | Acrescenta `simplesTotalTaxPercent` (Spec Alíquota), sem mexer em `fiscalContent` | A alíquota congelada muda o valor do tributo; `fiscalContent` fica intacto para não quebrar a desistência de notas antigas (D30) |
| A5 | RN20, D5, D16, T6 e 16.3: pergunta como **nome da enquete**, gravada em `arguments.pollQuestion`, lista em `waha-action-command.ts` | A pergunta vira a **primeira linha do resumo** ("Emitir nota de homologação na *Empresa*?"), lista em `action-summary.ts`; nada gravado à parte; `holdPending`, entrega e `enqueuePoll` não mudam. A ajuda (16.3) troca "pergunta na enquete" por "responde *sim*" | O working tree tem a frente "confirmação por texto" (não commitada) que removeu a enquete do WAHA (`WAHA_PROPOSAL_POLL`, `enqueuePoll` e `byPoll` não existem mais; `ConfirmationStyle = 'BUTTONS' \| 'TEXT'`). Se essa frente for descartada, este ponto volta para o Arquiteto |
| A6 | 8.7: `ConfirmResult.followups: boolean` | `followups?: true`, presente só quando verdadeiro | 7 testes comparam `{ status: 'EXECUTED', labels }` com `toEqual` |
| A7 | 8.7: opções da operação | `OperationOptions.actionId?` | O acompanhamento referencia a ação no mesmo commit |
| A8 | D18: `replyTo` na confirmação | Só na confirmação WAHA; botão Meta não cria acompanhamento | Sem entrada WAHA de origem não há endereço de resposta (D18) |
| A9 | 8.5: `servicosSemNota` | Número (quantidade), não lista | `state().uncoveredItems` é um número (nfse-issuance.service.ts:112-116) |
| A10 | 16.4: versão maior que `2026-12-08.5` | Maior que `2026-12-08.6` (sugestão `.7`) | Versão vigente no código |
| A11 | Linhas citadas na Spec | `requestCancellation` na l.37 (não 33); `openSubstitution` l.75; `discardSubstitution` l.100 | Código de 08/12 |
| A12 | D23: inversão aceita no lote `[alterar_venda, emitir]`, com o Nero como vítima | Ordem única empresa → venda → série → cadastros: `emitInTx` trava a empresa antes da prévia, e o lote fiscal trava a empresa antes da primeira operação | Achado do Revisor na Etapa 1: a prévia (FK) e o build travavam venda e cadastros antes da empresa, até no lote simples, e o deadlock caía no site (500) |
| A13 | Spec sem estado terminal para falha permanente do varredor | RN26a: sem remetente na origem, ou na quinta falha inesperada, a linha encerra como `CANCELED`/`FAILED` (coluna `failures`, 0075 recriada); falha ao gerar o PDF vira texto com sufixo (RN25) | Achado do Revisor na Etapa 6: uma linha FINAL com falha permanente nunca expirava, e 20 delas travavam o lote |

## Autorrevisão de cobertura

**Decisões**

| ID | Tasks | ID | Tasks |
|---|---|---|---|
| D1 substituição numa confirmação | 12, 16 | D13 InTx de cancelamento e substituição | 5, 12, 13 |
| D2 aviso automático | 21, 22 | D14 confirmationKey | 2, 11, 12, 13, 16 (A3, A4) |
| D3 PDF só fora de conversa fechada | 21 | D15 regras do lote | 10, 14 |
| D4 produção com as travas do site | 4, 11, 16 | D16 pergunta | 9, 10, 14 (A5) |
| D5 uma confirmação, pergunta por ambiente | 9, 14, 18 (A5) | D17 acompanhamento no commit | 8, 11, 21 |
| D6 venda e nota no mesmo lote | 11, 16 | D18 replyTo | 9, 18 (A8) |
| D7 justificativa redigida e literal no resumo | 12, 13, 23 | D19 situação sob pedido | 6, 19, 20 |
| D8 modal do site intacto | 21 (não toca o modal), 24 | D20 ZIP de XMLs | 17, 19 |
| D9 espera e prazo | 21 | D21 custo de documentos | 9, 19 |
| D10 arquivos atuais ou última nota | 6, 19 | D22 ordem das mensagens | 21 |
| D11 ME/EPP com alíquota do cadastro | 4, 11 | D23 ordem única de locks | 10A, 14, 16 |
| D12 emissão na transação | 3, 4, 11 | D24 justificativa obrigatória | 12, 13 |

**Regras de negócio**

| RN | Tasks | RN | Tasks | RN | Tasks |
|---|---|---|---|---|---|
| RN1 | 11, 16 | RN12 | 13 (sem trava D8, domínio) | RN23 | 21 |
| RN2 | 4, 11, 16 | RN13 | 13 (A1) | RN24 | 21 |
| RN3 | 4, 11 | RN14 | 12, 13 | RN25 | 21 |
| RN4 | 4, 11 | RN15 | 10, 14 | RN26 e RN26a | 21, 21A |
| RN5 | 3, 4, 11 | RN16 | 10, 12, 14 | RN27 | 21 |
| RN6 | 10, 14 | RN17 | 10, 14 | RN28 | 21, 24 |
| RN7 | 5, 12 | RN18 | 10, 14 | RN29 | 6, 19 |
| RN8 | 12 | RN19 | 14, 16 | RN30 | 17, 19 |
| RN9 | 10, 12 | RN20 | 9, 10, 14, 18 (A5) | RN31 | 15, 19 |
| RN10 | 13 | RN21 | 11, 12, 13, 21 | RN32 | 15, 13 (A2) |
| RN11 | 10, 13 | RN22 | 6, 21 | RN33 | 11, 13, 19, 21 (logs e memory sem PII) |

**Critérios de aceite:** 1 → Tasks 1, 3 a 7, 24; 2 → 11 (T2); 3 → 11 (T3); 4 → 12, 14, 16; 5 → 9, 14, 18 (pergunta no resumo, A5); 6 → 21; 7 → 19; 8 → 15, 19; 9 → 13, 19, 21, 23 (revisão de logs e `memory`).

**Testes da Spec:** T1 → Task 1; T2, T3 → 11; T4 → 16; T5 → 12, 14, 16; T6 → 9, 10, 14, 18 (adaptado, A5); T7 → 13; T8 → 21, 22; T9 → 19; T10 → 20; T11 → 16; T12 → 15, 19; L1 a L4 → 24 (Pedro).

**Fora do Plan (Spec, seção 17 e notas):** go-live em produção (pacote 1.02, nota piloto do site, roteiro da Spec de Produção) e a atualização das notas do Obsidian `GestãoNF - Emissão Fiscal.md` e `GestãoNF - Nero.md` ficam com o Pedro; não são tasks de código.
