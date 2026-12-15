---
projeto: "[[GestãoNF]]"
tipo: spec
data: 2026-11-30
status: aprovada
aprovado_em: 2026-11-30
---

# GestãoNF - Nero Vendas: rascunho, edição e datas - Spec

**Projeto:** [[GestãoNF]] · **Notas relacionadas:** [[GestãoNF - Nero]], [[GestãoNF - Vendas em rascunho - Spec]], [[GestãoNF - Permissões de Usuário - Spec]], [[GestãoNF - Status automáticos do CRM - Spec]], [[GestãoNF - Nero Fase 5 Documentos - Spec]]
**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF` · **Escopo:** backend (NestJS/Fastify, Drizzle/PostgreSQL, módulo `assistant`), pacote `packages/permissions` e textos de ajuda. Não há tela nova.
**Complementa:** `docs/superpowers/specs/2026-11-10-nero-agente-secretario-design.md` (o "spec geral"). Continuam valendo o fluxo do turno, a proposta com confirmação, as falhas, a linguagem e a memória definidos nele.
**Desenho aprovado em 30/11/2026.** Esta é a Spec A. O adendo da Fase 5 (documentos e retenção) é a Spec B, que vem depois.

## 1. Objetivo e escopo

Pelo WhatsApp, o Nero passa a:
1. **criar venda em rascunho**, quando o usuário pede ou aceita a oferta;
2. **alterar rascunho e venda confirmada** (cliente, data, OS, observações, itens e parcelas), com as mesmas travas do site;
3. **confirmar** um rascunho, inclusive o que veio de proposta, avisando o efeito no CRM;
4. **descartar** um rascunho;
5. **alterar a data da venda e o vencimento de parcelas** de venda confirmada, como o "Alterar datas" do Financeiro;
6. mostrar o **efeito no CRM** nos resumos de confirmar e cancelar.

### 1.1 Dentro do escopo

| Item | Tipo |
|---|---|
| `criar_rascunho`, `alterar_venda`, `confirmar_venda`, `descartar_rascunho`, `alterar_datas` | Operações WRITE em `propor_operacoes` |
| `consultar_venda` mostra o número de cada item e, para rascunho, o que falta para confirmar | Leitura alterada |
| `cancelar_venda` passa a citar o efeito no CRM no resumo | Operação alterada |
| Versões `*InTx` de editar rascunho, editar venda confirmada, descartar, confirmar rascunho e alterar datas | Domínio (refatoração sem mudar o comportamento HTTP) |
| Efeito no CRM devolvido pelas funções de `crm/proposal-sale-link.ts` | Domínio do CRM |
| `lockSaleForWrite` como regra única de lock (proposta e depois venda) das operações de venda do Nero | Assistente |
| `OperationResult.logs` emitidos depois do commit da confirmação | Infraestrutura do assistente |
| Descrição de `finance.edit_dates`, ajuda e prompt | Textos |

### 1.2 Fora do escopo

| Item | Destino |
|---|---|
| Emissão e consulta de NFS-e | Spec fiscal do Nero, depois dos testes de emissão |
| Alterar a data ou os dados de uma baixa já registrada | Fora. O Nero não edita baixas e não orienta estorno seguido de nova baixa para isso |
| Anexos, PDF de relatório e mídia recebida | Spec B (adendo da Fase 5) |
| Retenção de `assistant_actions`, eventos recebidos, respostas e mensagens enviadas (30 dias + trilha) | Spec B, Etapa 0 |
| Trocar o serviço de um item existente | Fora: remove-se o item e inclui-se outro |
| Escolher série fiscal, regra tributária ou data de execução do item pelo Nero | Fora: valem a série gravada e a regra padrão para itens novos |
| Autor `NERO` nos eventos do CRM (`actorType`) | Recomendação separada |
| Persistir a alteração de datas no histórico da venda | Recomendação já registrada na D17 |

## 2. Decisões

### 2.1 Do Pedro (30/11/2026, vinculantes)

- **D-P1. Datas:** o Nero altera **só o vencimento e a data da venda** de venda confirmada, como a tela do Financeiro. Não edita baixas.
- **D-P2. Permissão:**
  - mesma chave, `finance.edit_dates`. A descrição no catálogo passa a "Vale no Financeiro e no Nero.";
  - **revisão da D17** da Spec de Permissões: a exceção à trava da venda confirmada continua tendo um único ponto de gravação (`FinanceDatesService`), agora com dois pontos de entrada, a tela do Financeiro e a operação `alterar_datas`.
- **D-P3. Quando criar rascunho:**
  - só quando o usuário pede ("deixa em rascunho") ou aceita a oferta;
  - se ele pedir para lançar uma venda **sem mencionar a forma de pagamento**, o Nero pergunta se deve deixar em rascunho ou se ele vai informar a forma de pagamento.
- **D-P4. Mínimo do rascunho:** cliente e pelo menos um serviço, como a D04 do site.
- **D-P5. Rascunho vindo de proposta:**
  - o Nero pode confirmá-lo. O resumo avisa que a proposta passa a convertida e, quando for o caso, que a negociação será marcada como ganha;
  - **revisão da RN-10** da Spec de Status automáticos do CRM: "Pedido sem proposta de origem (portal, `criar_venda` ou `criar_rascunho` do Nero) não afeta o CRM. O Nero confirma rascunhos, inclusive os de proposta, com o mesmo efeito do Portal (RN-9), avisando no resumo."
- **D-P6. Efeito no CRM no resumo:** os resumos de confirmar e de cancelar mostram o efeito no CRM.
- **D-P7. Rascunhos de qualquer usuário:** o Nero edita, confirma e descarta rascunhos de qualquer usuário da empresa, como o site, respeitando as permissões. Descartar o rascunho de outra pessoa exige `sales.delete` (D25).
- **D-P8. Troca de cliente:** pode trocar o cliente enquanto a edição for permitida (rascunho, ou confirmada com `canEditSale`).
- **D-P9. Revisão da D31** da Spec de Vendas em rascunho: deixa de valer "o Nero continua sem editar nem descartar rascunhos". O Nero cria, altera, confirma e descarta rascunhos conforme esta Spec. `criar_venda` não muda.

### 2.2 Técnicas

- **D-N1. Operações próprias para o rascunho** (`criar_rascunho`, `confirmar_venda`, `descartar_rascunho`). Não é uma opção dentro de `criar_venda`.
  - Motivo: o schema do rascunho é diferente (data e parcelas opcionais, soma livre). Nomes separados correspondem à intenção do usuário, e `criar_venda` não muda.
  - Descartado: `criar_venda` com `confirmar:false` (schema condicional); `criar_venda` como rascunho mais confirmação (muda um comportamento existente).
- **D-N2. Edição por mudanças, numa só operação** (`alterar_venda`), para rascunho e venda confirmada. A ferramenta escolhe o caminho do domínio pela situação lida sob lock.
  - Motivo: os updates do domínio substituem o conjunto inteiro, e campo ausente não quer dizer "manter".
    - `workOrderNumber ?? null` e `notes ?? null` apagam a OS e as observações (`sales.service.ts:339-340`, `:450-451`).
    - `fiscalSeriesId` ausente escolhe a série padrão (`:92-98`).
    - `attachmentIds: []` apaga anexos (`files/files.service.ts:149`).
    - A política de preço só usa o item original quando ele vem com `id` (`:106-108`).
  - Enviar a lista completa faria o modelo reproduzir dados que não mudam e cobraria "Alterar preço e desconto" sem motivo.
  - Descartados: lista completa como em `criar_venda`; várias operações pequenas (incluir, alterar e remover item ou parcela), que multiplicam as substituições completas no mesmo lote.
- **D-N3. Conversor único** (`assistant/tools/sale-patch.ts`): é o **único lugar** que transforma as mudanças pedidas na entrada completa do domínio. Ele preserva:
  - ids dos itens e das parcelas na venda confirmada;
  - série fiscal, OS e observações não citadas;
  - anexos (`attachmentIds` sempre ausente);
  - regra tributária, descrição e data de execução dos itens mantidos.

  Ele espelha o que o editor do site envia (`frontend/src/features/sales/SaleEditor.tsx:88`): no rascunho, `taxProfileId = taxSnapshot.profileId ?? null`; na venda confirmada, `taxProfileId` ausente.
- **D-N4. Identificação:** pedido pelo número de 5 dígitos; item pela posição exibida em `consultar_venda` (`sale_items.position`); parcela pelo número (`sale_installments.number`).
  - `$ref` não é aceito nas operações sobre pedido existente: o número só existe depois de gravar.
- **D-N5. Regra transversal de lock:** toda operação do Nero que grava numa venda chama primeiro `lockSaleForWrite`, que trava a proposta de origem (se houver) e depois a venda. Essa é a ordem do domínio (`sales.service.ts:514-522`).
  - Hoje `lockSaleForPayment` (`assistant/tools/payment-operations.ts:22-26`) faz isso só para baixa e estorno; ele é movido para `sale-support.ts` e renomeado.
  - Sem ele, um lote "alterar e confirmar" travaria venda e depois proposta, com risco de deadlock contra conversão, cancelamento ou exclusão de proposta feitos no site.
  - Os caminhos HTTP de edição e de datas travam só a venda e não pegam a proposta depois, então não precisam mudar.
- **D-N6. Versão:** todas as operações sobre pedido existente usam `versionScope: 'sale'`, `versionKey: numero_pedido`, `requiresVersion: true` e a versão `String(sales.version)` lida sob lock.
  - É o padrão de `cancelar_venda` (`payment-operations.ts:89-108`).
  - Várias operações sobre o mesmo pedido no mesmo lote conferem a versão só na primeira, como já faz `ActionService.runOperations` (`actions/action.service.ts:76`).
- **D-N7. Domínio em `InTx`:** as operações chamam versões `*InTx` que recebem a transação do lote. Os métodos HTTP viram invólucros finos, com o mesmo comportamento.
  - Logs que dependem do commit não saem de dentro de um `InTx`, porque o ensaio do Nero roda numa transação que é revertida.
- **D-N8. Recebimento pela edição:**
  - em **rascunho**, a parcela pode alternar entre "vence em" e "recebida em", como no site;
  - em **venda confirmada**, `recebida_em` só é aceito em parcela **nova**. Para pagar uma parcela que já existe, o caminho é `baixar_recebimento`, para que o pagamento não tenha dois caminhos no Nero.
- **D-N9. Resumo por diferença** em `alterar_venda`, calculado das linhas gravadas antes e depois do domínio no ensaio, nunca dos argumentos do modelo.
- **D-N10. Compactação em vez de recusa** nos resumos de `criar_rascunho` e `confirmar_venda`. Confirmar não muda itens, então detalhá-los é opcional.
  - Em `alterar_venda`, a diferença **não** é compactada: acima do orçamento, a proposta é recusada.
- **D-N11. Efeito no CRM vem do domínio:** `markProposalSaleConfirmedInTx` e `revertProposalConversionInTx` devolvem o efeito aplicado. O resumo nunca recalcula as regras RN-9 e RN-11 a RN-13.
- **D-N12. Logs depois do commit:** `OperationResult.logs` carrega eventos estruturados montados pelo domínio. `ActionService.confirm` os emite só depois do commit, com `actionId`.
  - Assim, `sale_draft_discarded` e `sale_dates_changed` saem no Nero como saem no site.
- **D-N13. Pendências de confirmação numa só regra:** `SalesService.confirmationIssuesInTx` monta os fatos de `confirmationIssues` (`sales/sale-confirmation-rules.ts`). É usado por `confirmInTx` e por `consultar_venda`.
- **D-N14. Permissão de editar rascunho no domínio:** `updateDraftInTx` passa a chamar `requirePermission(actor, 'sales.create')`. Hoje essa checagem está só no decorator da rota (`sales/sales.controller.ts:38`). A regra depende do dado, então fica no domínio (Spec de Permissões, regra 2).
- **D-N15. Permissões declaradas** (filtram o catálogo e são conferidas de novo na confirmação):
  - `criar_rascunho`, `alterar_venda` e `confirmar_venda`: `sales.create`;
  - `descartar_rascunho`: `['sales.create','sales.delete']`;
  - `alterar_datas`: `finance.edit_dates`.

  O domínio aplica o restante: `sales.edit`, `sales.change_price`, `finance.receive` e D25.
- **D-N16. Mensagem de soma:** a mensagem de soma das parcelas de `updateConfirmed` (`sales.service.ts:369`) passa a usar o mesmo texto de `confirmationIssues` (`INSTALLMENTS_SUM_MISMATCH`, com os valores).
  - O texto fica numa função exportada por `sale-confirmation-rules.ts`.
  - Vale para o site também, que ganha a mensagem com valores.

## 3. Estado atual (código é a verdade)

**Domínio de vendas** (`backend/src/sales/sales.service.ts`)
- `assertDraft` (:39-44) devolve `SALE_LOCKED` e `VERSION_CONFLICT`.
- `prepare` (:85-138):
  - item com `id` usa o original para preço, nome, descrição e snapshot tributário (:106-123);
  - sem original, a descrição vem do serviço quando ausente (:114) e `performedOn` vira `null` (:122);
  - série: `null` não usa série; ausente usa a padrão; a série gravada é aceita mesmo inativa (:92-98).
- `createDraftInTx` (:170-194). `createConfirmedInTx` (:201-223), com o laço de savepoint (:207-213) e os recebimentos iniciais montados das parcelas (:215-216).
- `readDetail` é privado (:278-312).
- `update` (rascunho, :314-346): transação própria, lock só da venda, `assertDraft`, `finance.receive` pela diferença (:325) e itens mantidos para a política de preço (:326-331).
- `updateConfirmed` (:348-460):
  - lê `current` com `this.get` e roda `prepare` **fora** da transação (:352-366);
  - na transação: lock da venda, versão (:377), `canEditSale` (:378-379) e as regras das parcelas com baixa (:395-411);
  - `syncSaleInTx` com a lista recebida (:446);
  - histórico de OS (:454-457);
  - não mexe na proposta nem no CRM.
- `confirmInTx` (:463-511): `lockSaleAndProposalInTx`, `requireMembershipPermission('sales.create')`, `finance.receive`, `confirmationIssues` (422 `SALE_NOT_READY`) e `markProposalSaleConfirmedInTx` (:510).
- `cancelInTx` (:530-547): exige venda confirmada; `revertProposalConversionInTx` (:546).
- `discardDraft` (:555-593): transação própria, D25 (:560), recusa registros fiscais e contas a receber, `releaseSaleFilesInTx`, apaga as linhas, marca `sale_order_codes`, `recordSaleDraftDiscardedInTx`; log `sale_draft_discarded` depois do commit (:590).

**CRM** (`backend/src/crm/proposal-sale-link.ts`)
- `markProposalSaleConfirmedInTx` (:57-82): ACCEPTED → CONVERTED. Com `winOpportunityOnProposalConversion` (padrão `true`), a negociação vai para WON se ainda não estiver, com causa `sale:<id>`. Não devolve nada.
- `revertProposalConversionInTx` (:110-136): CONVERTED → ACCEPTED e reversão condicional para QUALIFIED. Não devolve nada.
- `proposalCode(n)` = `P-000123` (`crm/proposal-money.ts:18`).

**Datas** (`backend/src/finance/finance-dates.service.ts:18-63`)
- Transação própria; exige `finance.edit_dates` e venda confirmada; versão; trava venda, parcela e recebível.
- Muda `soldOn` e `dueOn`; parcela recebida na criação não tem vencimento.
- Log `sale_dates_changed` depois do commit.
- `FinanceModule` não exporta o serviço (`finance/finance.module.ts:7`).

**Permissões:** `finance.edit_dates` tem a descrição "Vale só na tela do Financeiro." (`packages/permissions/src/catalog.ts:40`), exibida pelo editor de permissões (`frontend/src/features/users/PermissionsDialog.tsx:80`).

**Assistente**
- `ActionService.runOperations` (`actions/action.service.ts:64-90`): política por ferramenta, `$ref`, versão por `versionScope:versionKey` e chave de idempotência por operação.
- `propose` recusa resumo acima de 1.024 caracteres (:107-110). `confirm` (:169-205).
- `criar_venda` (`tools/sale-operations.ts:20-37`, `:45-60`): normalização de dinheiro e quantidade, soma conferida na ferramenta, resumo em uma linha.
- `cancelar_venda` (`tools/payment-operations.ts:89-108`): o resumo não cita o CRM; a descrição manda descartar rascunho pelo Portal.
- `consultar_venda` (`tools/sales-tools.ts:66-88`): itens sem número (:83).
- Prompt (`prompt.ts`): versão `2026-11-23.2` (:4); lista de assuntos para a orientação de permissão (:15); regras de vendas (:28-31).

## 4. Domínio: contratos (Etapa 1)

Todos recebem `tx` e não abrem transação. Os invólucros HTTP mantêm assinatura, mensagens e comportamento atuais, salvo as mudanças declaradas (D-N14, D-N16 e a leitura de `updateConfirmed` dentro da transação).

**`crm/proposal-sale-link.ts`**
```ts
export type SaleConfirmedCrmEffect = { proposalCode: string; opportunityWon: boolean };
export type SaleCanceledCrmEffect = { proposalCode: string; opportunityReverted: boolean };
markProposalSaleConfirmedInTx(tx, actor, proposal, sale): Promise<SaleConfirmedCrmEffect | null>   // null: a proposta não estava ACCEPTED
revertProposalConversionInTx(tx, actor, proposal, sale, reason): Promise<SaleCanceledCrmEffect | null> // null: a proposta não estava CONVERTED
```
- `opportunityWon` é verdadeiro só quando esta chamada mudou a negociação para WON.
- `opportunityReverted` é verdadeiro só quando esta chamada mudou WON para QUALIFIED.

**`sales/sales.service.ts`**
```ts
getInTx(tx: SalesTx, companyId: string, id: string): Promise<SaleDetail>      // readDetail público
createDraftRetryingInTx(tx, actor, key, rawInput: CreateSaleInput, entry): Promise<Sale>
confirmInTx(tx, actor, id, input: ConfirmSaleInput, entry): Promise<{ crm: SaleConfirmedCrmEffect | null }>
confirmDraftInTx(tx, actor, id, expectedVersion: number, entry): Promise<{ crm: SaleConfirmedCrmEffect | null }>
confirmationIssuesInTx(tx, companyId, id): Promise<ConfirmationIssue[]>
updateDraftInTx(tx, actor, id, input: UpdateSaleInput, entry): Promise<SaleDetail>
updateConfirmedInTx(tx, actor, id, input: UpdateConfirmedSaleInput, entry): Promise<SaleDetail>
discardDraftInTx(tx, actor, id, expectedVersion, entry): Promise<{ log: SaleDraftDiscardedLog }>
cancelInTx(tx, companyId, id, userId, expectedVersion, reason): Promise<{ crm: SaleCanceledCrmEffect | null }>
```
- `SaleDetail` é o tipo de retorno de `readDetail`.
- **`createDraftRetryingInTx`:** `createSaleSchema.parse`, `requestHash` e o laço de savepoint, extraídos de `createConfirmedInTx`, que passa a chamá-lo.
- **`confirmDraftInTx`:**
  - monta `initialReceipts` das parcelas gravadas com `initialReceivedOn` (id, valor, forma e data gravados) e chama `confirmInTx`;
  - é usado por `createConfirmedInTx` e por `confirmar_venda`;
  - os fatos de `confirmationIssues` vêm de `confirmationIssuesInTx`, então a regra continua em um lugar.
- **`updateDraftInTx`:** corpo atual de `update` mais `requirePermission(actor,'sales.create',entry)` (D-N14). `update` = `transaction(updateDraftInTx)`.
- **`updateConfirmedInTx`:**
  - `requirePermission('sales.edit')` e `requireAttachmentChange` no início;
  - **lock da venda primeiro**, depois a leitura de `current` com `getInTx` e `prepare(..., tx)` dentro da transação;
  - o resto como hoje;
  - devolve `getInTx`;
  - `updateConfirmed` = `transaction(updateConfirmedInTx)`;
  - corrige a leitura antes do lock (:352-366) sem mudar regras.
- **`discardDraftInTx`:** corpo atual sem o log. Devolve o payload de `sale_draft_discarded` (`{ event, companyId, saleId, orderCode, userId, sourceProposalId }`). `discardDraft` = transação mais o log depois do commit.
- **Mensagem de soma:** `sale-confirmation-rules.ts` exporta `installmentsSumMismatchMessage(distributed: bigint, total: bigint)`, usada por `confirmationIssues` e por `updateConfirmedInTx` (D-N16).

**`finance/finance-dates.service.ts`**
```ts
updateInTx(tx, actor, saleId, installmentId, input: FinanceDateUpdateInput, entry): Promise<SaleDatesChangedLog | null>   // null = nada mudou
```
- Corpo atual. Devolve o payload de `sale_dates_changed` (`{ event, companyId, saleId, installmentId, userId, soldOnBefore, soldOnAfter, dueOnBefore, dueOnAfter, soldOnChanged, dueOnChanged }`).
- `update` = transação, log depois do commit e `finance.detail`.
- `FinanceModule` passa a exportar `FinanceDatesService`.

**`packages/permissions/src/catalog.ts`:** `finance.edit_dates.description = 'Vale no Financeiro e no Nero.'`

## 5. Assistente: infraestrutura comum (Etapa 1)

- **`tools/types.ts`**
  ```ts
  export type OperationLog = { event: string } & Record<string, unknown>;
  export type OperationResult = { entityId: string | null; label: string; summary?: string; version?: string; versionKey?: string; logs?: OperationLog[] };
  ```
- **`actions/action.service.ts`:** depois do commit de `confirm` com `EXECUTED`, emite `logger.log({ ...log, actionId })` para cada log das operações. Os logs do ensaio são ignorados. Falha ao logar nunca altera o resultado.
- **`tools/sale-support.ts`:** `lockSaleForWrite(tx, companyId, orderCode)`:
  1. `findSale` sem lock;
  2. `lockProposalInTx` se houver `sourceProposalId` (que é imutável);
  3. `findSale` com lock.

  `baixar_recebimento` e `estornar_recebimento` passam a usá-lo, no lugar de `lockSaleForPayment`.
- **`tools/sale-summary.ts` (novo), textos determinísticos de resumo de venda:**
  - `saleLine(detail, options)`, com compactação (seção 6.6);
  - `crmConfirmedLine(effect)` e `crmCanceledLine(effect)`;
  - `describeSaleChanges(before, after, map)` (seção 6.3).

  `criar_venda` passa a usar `saleLine`; o texto dele não muda enquanto couber no orçamento.
- **`tools/index.ts` / `assistant.module.ts`:** `ReadServices` ganha `financeDates: FinanceDatesService`. Registrar as cinco operações novas.

## 6. Operações

Convenções comuns:
- `dados_json` é validado por Zod estrito.
- Dinheiro passa por `toMoney`, quantidade por `toQuantity` e datas por `isoDate`, como em `criar_venda`.
- `entry` = `tool:<nome>`.
- Mensagens de erro em português, sem ids, repassadas pelo `translateError` existente.
- Conflito de versão usa `VERSION_CONFLICT_MESSAGE`.
- Pedido inexistente: "Pedido 12345 não encontrado" (`findSale`).

### 6.1 `criar_rascunho` (Etapa 3)

- **Permissão:** `sales.create`. Sem `versionScope`.
- **`dados`:**
  ```ts
  z.object({
    cliente_id: z.uuid(),                                   // de buscar_clientes ou {"$ref": n}
    data: isoDate.nullish(),                                // sem data: fica pendente para confirmar
    itens: z.array(itemCriacao).min(1).max(20),             // D-P4; mesmo item de criar_venda
    parcelas: z.array(parcelaCriacao).max(12).default([]),  // cada parcela completa: forma, valor e vencimento OU recebida_em
    os: text(40), observacoes: text(2000),
  }).strict()
  ```
  - `itemCriacao` e `parcelaCriacao` são os schemas de `criar_venda`, exportados de `sale-operations.ts`.
  - Não confere a soma.
  - A conversão para `CreateSaleInput` é a função de `criar_venda` com `{ requireBalanced: false }`. A checagem de soma passa a ser opcional nessa função.
- **Execução:**
  1. `createDraftRetryingInTx(tx, ctx.actor, options.idempotencyKey, input, entry)`;
  2. `getInTx`;
  3. `confirmationIssuesInTx` para a linha de pendências.

  O domínio exige `finance.receive` se houver parcela recebida, aplica a política de preço e exige cliente e serviços ativos da empresa (`prepare`).
- **Resumo:** `Rascunho para Cliente em dd/mm/aaaa (ou "sem data"): <itens> · Total R$ … · Parcelas: <parcelas ou "sem forma de pagamento">`, mais ` · Falta para confirmar: <mensagens das pendências>` quando houver. O número do pedido só aparece depois de gravar.
- **Rótulo:** `Rascunho 12345 — Cliente — R$ …`. `entityId = sale.id`.

### 6.2 `confirmar_venda` (Etapa 3)

- **Permissão:** `sales.create`. `versionScope:'sale'`, `versionKey: numero_pedido`, `requiresVersion: true`.
- **`dados`:** `z.object({ numero_pedido: orderNumber }).strict()`.
- **Execução:**
  1. `lockSaleForWrite`;
  2. `CONFIRMED` → "O pedido 12345 já está confirmado."; `CANCELED` → "O pedido 12345 está cancelado e não pode ser confirmado.";
  3. versão;
  4. `confirmDraftInTx(tx, actor, sale.id, sale.version, entry)`;
  5. `getInTx`.

  Erros do domínio:
  - 422 `SALE_NOT_READY` com as pendências juntas, por exemplo "Informe a data da venda. Adicione pelo menos uma forma de pagamento.";
  - permissão (`sales.create`; `finance.receive` com parcela recebida).
- **Resumo:** `Confirmar pedido 12345 — ` + `saleLine` da venda, mais a linha de CRM quando `crm` não é nulo:
  - `opportunityWon`: ` · A proposta P-000123 passa a convertida e a negociação será marcada como ganha.`
  - sem ganho: ` · A proposta P-000123 passa a convertida.`
- **Rótulo:** `Pedido 12345 confirmado — Cliente — R$ …`.
- **Lote comum:** `alterar_venda` mais `confirmar_venda` do mesmo pedido ("completa e confirma"). A segunda operação não confere a versão de novo (D-N6).

### 6.3 `alterar_venda` (Etapa 4)

- **Permissão:** `sales.create`. A venda confirmada exige `sales.edit` no domínio. `versionScope:'sale'`, `versionKey: numero_pedido`, `requiresVersion: true`.
- **`dados`** (campo ausente = não muda):
  ```ts
  const itemNovo = itemCriacao;                                    // servico_id, quantidade?, valor_unitario, desconto?, descricao?
  const itemMudanca = z.object({ item: z.number().int().positive(), quantidade: z.string().optional(), valor_unitario: z.string().optional(),
    desconto: z.string().optional(), descricao: z.string().trim().min(1).max(2000).optional() }).strict();
  const parcelaNova = parcelaCriacao;                              // forma, valor, vencimento OU recebida_em
  const parcelaMudanca = z.object({ parcela: z.number().int().positive(), forma: z.enum(PAYMENT_NAMES).optional(), valor: z.string().optional(),
    vencimento: isoDate.optional(), recebida_em: isoDate.optional() }).strict();   // no máximo uma das duas datas
  z.object({
    numero_pedido: orderNumber,
    cliente_id: z.uuid().optional(),
    data: isoDate.optional(),
    os: z.string().trim().min(1).max(40).nullable().optional(),             // null apaga
    observacoes: z.string().trim().min(1).max(2000).nullable().optional(),  // null apaga
    itens: z.object({ incluir: z.array(itemNovo).max(20).optional(), alterar: z.array(itemMudanca).max(20).optional(), remover: z.array(z.number().int().positive()).max(100).optional() }).strict().optional(),
    parcelas: z.object({ incluir: z.array(parcelaNova).max(12).optional(), alterar: z.array(parcelaMudanca).max(12).optional(), remover: z.array(z.number().int().positive()).max(100).optional() }).strict().optional(),
  }).strict()
  ```
- **Execução (ensaio e confirmação):**
  1. `lockSaleForWrite`; versão. `CANCELED` → "Pedido cancelado não pode ser alterado."
  2. `before = getInTx(...)`.
  3. `applySalePatch(before, args)` (conversor, seção 6.3.1) → `{ input, map }`, ou erro de validação.
  4. `DRAFT` → `updateDraftInTx(tx, actor, id, { ...input, expectedVersion: sale.version })`; `CONFIRMED` → `updateConfirmedInTx(...)`.
  5. `after` = retorno do domínio. `describeSaleChanges(before, after, map)` → resumo.
- **Travas aplicadas pelo domínio, sem duplicar:**
  - `sales.edit` (confirmada);
  - `canEditSale` (nota emitida ou em processamento);
  - `sales.change_price` (D6, com item original pelo id na venda confirmada e pela lista de itens mantidos no rascunho);
  - `finance.receive` (parcela recebida nova ou alterada);
  - parcela com baixa: não pode ser removida, o valor não fica abaixo do recebido e data, forma e valor do recebimento inicial são preservados;
  - soma igual ao total (confirmada, mensagem D-N16);
  - cliente e serviços ativos (salvo os já gravados).

  A edição de venda confirmada não tem efeito no CRM.

#### 6.3.1 Conversor `applySalePatch` (`assistant/tools/sale-patch.ts`, função pura)

Entrada: o detalhe gravado e os `dados`. Saída: `{ input: UpdateSaleInput | UpdateConfirmedSaleInput (sem expectedVersion); map: { items: Array<{ from: number | null; to: number }>; installments: Array<{ from: number | null; to: number }> } }`.

**Validações próprias:**
- nenhum campo de mudança → "Diga o que deve mudar no pedido 12345.";
- item ou parcela citada que não existe → "O pedido 12345 não tem o item 4." / "… não tem a parcela 3.";
- número repetido, ou em `alterar` e `remover` ao mesmo tempo → "O item 2 aparece mais de uma vez nas mudanças; diga só o que deve acontecer com ele.";
- `vencimento` e `recebida_em` na mesma parcela → "Na parcela 2, informe o vencimento ou a data em que foi recebida (só um dos dois).";
- venda confirmada com `recebida_em` em `parcelas.alterar` → "Para registrar o pagamento de uma parcela de pedido confirmado, use a baixa." (D-N8);
- venda confirmada que ficaria sem item ou sem parcela → "Um pedido confirmado precisa de pelo menos um serviço e uma parcela.".

**Cabeçalho:**
- `customerId = cliente_id ?? before.customerId`;
- `soldOn = data ?? before.soldOn`;
- `workOrderNumber` e `notes`: o valor dos `dados` quando a chave existe (inclusive `null`), senão o gravado;
- `fiscalSeriesId = before.fiscalSeriesId` (inclusive `null`);
- `attachmentIds` **ausente**.

**Itens mantidos,** na ordem de posição, com as mudanças aplicadas sobre os valores gravados (`quantity`, `unitPrice`, `discountAmount`, `description`):
- **confirmada:** `id`, `taxProfileId` ausente, `performedOn` ausente (o domínio mantém os do original);
- **rascunho:** sem `id`, `taxProfileId = taxSnapshot?.profileId ?? null`, `description = descriptionSnapshot`, `performedOn = performedOn` gravado (espelha `SaleEditor.tsx:88`).

**Itens novos** ao final: `serviceId`, quantidade, preço, desconto e descrição opcional.

**Parcelas mantidas,** na ordem do número, com as mudanças aplicadas:
- confirmada leva `id`;
- uma parcela com `dueOn` vira `{ dueOn }`, e uma com `initialReceivedOn` vira `{ receivedOn }`;
- mudar a data troca o tipo só no rascunho.

**Parcelas novas** ao final.

`map` liga a posição ou número antigo ao novo. `from: null` = incluído; os removidos ficam fora.

**Invariante testada:** mudança só de `observacoes` gera uma entrada que, aplicada pelo domínio, deixa itens, parcelas, série, OS, anexos e snapshots iguais, mudando só observações, versão e `updated_at`. No rascunho, os nomes dos serviços são atualizados pelo catálogo, como acontece no salvamento do site.

#### 6.3.2 Resumo de `alterar_venda`

Cabeçalho: `Alterar pedido 12345 (Cliente, rascunho|confirmado): `. As diferenças vêm de `before`/`after` pelo `map`, separadas por ` · `:
- `Cliente: A → B` · `Data: 01/11/2026 → 05/11/2026` (ou `(vazia) →`) · `OS: (vazio) → 123` · `Obs.: <novo texto até 60 caracteres>` ou `Obs.: apagadas`;
- `Item 2 (Serviço): quantidade 1 → 2; valor unitário R$ 100,00 → R$ 120,00; desconto R$ 0,00 → R$ 10,00; descrição alterada`;
- `+ Serviço X 1 × R$ 100,00` · `− item 3 (Serviço Y)`;
- `Parcela 1: vence 10/12/2026 → 15/12/2026; valor R$ 500,00 → R$ 400,00; Pix → boleto` · `+ parcela crédito R$ 100,00 vence 10/01/2027` · `− parcela 2 (boleto R$ 50,00)`;
- `Total: R$ 1.000,00 → R$ 1.200,00`, quando muda.

Sem diferença efetiva (por exemplo, o mesmo valor enviado) → "Nada muda no pedido 12345 com esses dados." e nada é proposto.

**Orçamento:** o texto de uma operação de venda tem até `SALE_LINE_BUDGET = 700` caracteres, o que deixa espaço ao cabeçalho, ao rodapé e a outras operações dentro dos 1.024 da Meta. `alterar_venda` acima do orçamento é recusada no ensaio: "Essa alteração tem mudanças demais para um resumo no WhatsApp. Divida em partes (por exemplo, itens primeiro e parcelas depois) ou faça pelo GestãoNF." A regra existente de 1.024 do `ActionService` continua sendo a garantia final.

**Rótulo:** `Pedido 12345 alterado — Cliente — R$ …`.

#### 6.3.3 Preservação de venda confirmada e troca de cliente homônimo

A mudança de descrição é opcional. Quando ausente em item confirmado mantido, enviar a descrição gravada, inclusive se for nula. Conservar as linhas dos itens se a lista preparada mantiver identidade, posição e valores. Conservar parcelas e contas a receber sem mudança efetiva. Na alteração pelo Nero, manter nome, tipo e documento fiscal gravados quando o cliente for mantido. A troca usa os dados do novo cadastro. O fluxo HTTP continua atualizando os snapshots cadastrais conforme o comportamento do site.

Detectar troca de cliente pelo identificador interno. Exibir “Cliente: A → B” com nomes diferentes. Quando os nomes forem iguais, exibir “Cliente: troca para outro cadastro de <nome> (mesmo nome)”. Usar os identificadores só para a comparação. A identificação de cadastros semelhantes continua sendo confirmada com o usuário durante a busca.

#### 6.3.4 Desconto ao alterar a quantidade

Quando o usuário sem sales.change_price alterar a quantidade de um item mantido e deixar o desconto ausente, calcular o valor como no Portal. O desconto fica limitado ao valor total anterior e ao valor proporcional à nova quantidade, arredondado para baixo em centavos. O resumo mostra o ajuste. Desconto informado explicitamente continua sujeito à validação de domínio. Quando uma mudança de permissão alterar o modo de cálculo exibido no ensaio, a confirmação devolve conflito e reverte o lote. O usuário confirma um novo resumo.

### 6.4 `descartar_rascunho` (Etapa 3)

- **Permissão:** `['sales.create','sales.delete']`. D25 no domínio: o próprio rascunho exige `sales.create`; o de outra pessoa, `sales.delete`. `versionScope:'sale'`, `versionKey: numero_pedido`, `requiresVersion: true`.
- **`dados`:** `z.object({ numero_pedido: orderNumber }).strict()`.
- **Execução:**
  1. `lockSaleForWrite`;
  2. `CONFIRMED` → "Só rascunhos podem ser descartados. O pedido 12345 está confirmado; para excluir, use o cancelamento com motivo."; `CANCELED` → "O pedido 12345 já está cancelado.";
  3. versão;
  4. `discardDraftInTx`, que recusa registros fiscais e contas a receber com as mensagens atuais;
  5. `logs: [log]`.
- **Resumo:** `Descartar o rascunho 12345 (Cliente, R$ …). O rascunho e os anexos serão apagados.` É o texto do site, sem contar anexos, para não revelar anexos a quem não tem `sales.attachments_view`.
  - Com proposta: ` A proposta P-000123 continua aceita e poderá gerar outro pedido.`
- **Rótulo:** `Rascunho 12345 descartado`.

### 6.5 `alterar_datas` (Etapa 2)

- **Permissão:** `finance.edit_dates`. `versionScope:'sale'`, `versionKey: numero_pedido`, `requiresVersion: true`.
- **`dados`:**
  ```ts
  z.object({ numero_pedido: orderNumber, parcela: z.number().int().positive().optional(), vencimento: isoDate.optional(), data_venda: isoDate.optional() })
    .strict().refine(a => a.vencimento || a.data_venda, 'informe o vencimento ou a data da venda')
  ```
- **Execução:**
  1. `lockSaleForWrite`;
  2. `DRAFT` → "O pedido 12345 é um rascunho. As datas de rascunho mudam junto com o rascunho."; `CANCELED` → "Pedido cancelado não pode ser alterado.";
  3. versão;
  4. `vencimento` sem `parcela` → "Diga em qual parcela o vencimento muda.";
  5. parcela alvo = `parcela`, ou a parcela 1 quando só a data da venda muda;
  6. `financeDates.updateInTx(tx, actor, sale.id, part.id, { expectedVersion: sale.version, soldOn: data_venda ?? sale.soldOn, dueOn: vencimento ?? part.dueOn }, entry)`;
  7. `null` → "As datas informadas já são as atuais.";
  8. `logs: [log]`.

  Erros do domínio repassados: "Recebimento já recebido na venda não possui vencimento" e "Informe o vencimento deste recebimento".
- **Resumo:** `Datas do pedido 12345 (Cliente): data da venda 01/11/2026 → 05/11/2026 (vale para todas as parcelas) · parcela 2: vencimento 10/12/2026 → 15/12/2026`, só com o que muda.
- **Rótulo:** `Datas do pedido 12345 alteradas`.
- Vários vencimentos viram várias operações `alterar_datas` na mesma proposta.

### 6.6 Compactação de `saleLine` (`criar_rascunho`, `confirmar_venda`, `criar_venda`)

Usa o primeiro nível que couber em `SALE_LINE_BUDGET`:
1. completo: itens como em `criar_venda` (`sale-operations.ts:53`), parcelas detalhadas, OS e observações (100 caracteres);
2. sem observações, itens como `N serviços`;
3. nível 2 com parcelas como `N parcelas somando R$ X (primeiro vencimento dd/mm/aaaa)`.

A linha de CRM e a de pendências nunca são cortadas. Se nem o nível 3 couber, vale a recusa existente de 1.024.

### 6.7 `cancelar_venda` (Etapa 5)

- Execução inalterada. `cancelInTx` devolve `crm`.
- Ao resumo atual acrescenta-se:
  - ` · A proposta P-000123 volta a ficar aceita e a negociação volta para Qualificado.` quando `opportunityReverted`;
  - ` · A proposta P-000123 volta a ficar aceita.` quando não.
- Descrição: a frase sobre rascunho passa a "Rascunho não é cancelado: use descartar_rascunho."

### 6.8 `consultar_venda` (Etapas 3 e 4)

- `itens[]` ganha `numero` (`position`).
- Para `DRAFT`, a saída ganha `pendencias: string[]` (mensagens de `confirmationIssuesInTx`, numa transação de leitura) e a memória ganha `Falta para confirmar: …`.
- O resto não muda (inclusive D18 de anexos).

## 7. Prompt (nova `NERO_PROMPT_VERSION` em cada etapa que o altera)

**Mudanças em "Gravações":**
- **Venda sem forma de pagamento** (D-P3): pergunte "Quer que eu deixe a venda em rascunho ou vai me informar a forma de pagamento?". Crie rascunho só se o usuário pedir ou aceitar. Para rascunho bastam cliente e pelo menos um serviço.
- **Rascunhos:** use `consultar_venda` para ver o que falta. Para completar e confirmar, proponha `alterar_venda` e `confirmar_venda` na mesma proposta. Para apagar um rascunho, `descartar_rascunho`.
- **Alterar pedido:**
  - use `alterar_venda` com o número do pedido e só o que muda;
  - itens e parcelas são citados pelo número que aparece em `consultar_venda`;
  - nunca reenvie dados que não mudam;
  - para registrar pagamento de pedido confirmado, use a baixa, não a alteração.
- **Datas de pedido confirmado:** para mudar só vencimento ou data da venda, prefira `alterar_datas`. Se ela não estiver disponível, use `alterar_venda`.
- **Proposta de origem:** se o resumo avisar que a negociação será marcada como ganha, não repita nem contradiga o aviso; o usuário confere no resumo.

**Lista de assuntos** da orientação de permissão (`prompt.ts:15`): acrescentar "alterar ou confirmar vendas, descartar rascunhos, alterar datas de vendas".

**Linguagem:** sem mudança. Não citar códigos internos de pagamento; quando o sistema devolver "pagamento NNNN", explique pela parcela.

## 8. Concorrência e locks

- **Ordem única:** proposta → venda → recebíveis e parcelas → (CRM) contato → negociação. `lockSaleForWrite` garante o início em toda operação de venda do Nero. Os `InTx` do domínio travam a venda de novo, o que não tem efeito na mesma transação.
- **Versão:** a confirmação compara `sales.version` com a lida no ensaio. Toda escrita do domínio na venda incrementa a versão, inclusive o salvamento automático do rascunho e o "Alterar datas" do Financeiro. Baixa e estorno não incrementam, como hoje.
- **Clique duplo:** `ActionService.confirm` trava a ação (`EXECUTED` → `ALREADY_EXECUTED`). `criar_rascunho` usa a chave de idempotência da operação como `sales.idempotency_key`.
- **Site aberto no mesmo rascunho:** o salvamento automático recebe `VERSION_CONFLICT` (alteração) ou `SALE_LOCKED` (confirmação) e segue a D11 da Spec de rascunho. Um descarte gera 404 `SALE_DRAFT_DISCARDED`.
- **Proposta e CRM:** confirmar e cancelar travam proposta e negociação pelas funções existentes. O efeito exibido no resumo é o do ensaio (risco aceito R2).

## 9. Falhas

| Momento | Tratamento |
|---|---|
| Ensaio recusa (validação, permissão, trava fiscal, pendências, orçamento do resumo) | Causa estruturada ao modelo, sem botões. O modelo explica e sugere a correção |
| Confirmação recusa (versão mudou, situação mudou, regra) | "⚠️ Nada foi gravado" mais o motivo (spec geral 6.3). O lote inteiro é revertido |
| Falha inesperada no banco | `RETRYABLE`, como hoje. Os logs não são emitidos |
| Falha ao emitir log depois do commit | Ignorada. A gravação vale, e a trilha durável continua em `assistant_actions`, `sale_order_codes` e no histórico da venda |
| Proposta expirada (10 min) ou substituída | Comportamento atual |

## 10. Segurança e LGPD

- **Autorização:** política declarada da ferramenta (catálogo e confirmação) mais as regras por dado no domínio (D-N14, D-N15). O `Actor` é recarregado em cada turno e na confirmação (`execution-context.ts`). Texto de negação: "Você não tem permissão para realizar essa ação." mais a orientação (D16).
- **Empresa:** toda busca filtra `companyId` da conversa (`findSale`, domínio). Nenhum id de outra empresa é aceito: `cliente_id` e `servico_id` passam por `prepare`.
- **Prompt injection:**
  - observações, descrições e nomes lidos de vendas são dados;
  - toda gravação passa por resumo determinístico, calculado das linhas gravadas, e pela confirmação do usuário;
  - o modelo não escolhe série, regra tributária nem anexos.
- **Logs:** só ids, datas e códigos (`sale_draft_discarded`, `sale_dates_changed`, mais `actionId`). Sem nome, CPF/CNPJ ou valores de texto livre.
- **LGPD:** as operações novas guardam argumentos em `assistant_actions`, como as existentes. O prazo de retenção (30 dias + trilha) é entregue na Spec B, Etapa 0.

## 11. Etapas

1. **Domínio e infraestrutura:** seção 4, mais `OperationResult.logs`, `lockSaleForWrite`, `sale-summary.ts` e os ajustes de `criar_venda`, `baixar_recebimento` e `estornar_recebimento` para os helpers. Comportamento HTTP preservado, salvo D-N14 e D-N16.
2. **Datas:** `alterar_datas`, catálogo, ajuda (`financeiro.md:21`, `permissoes-e-acesso.md:24`, `portal-servicos.md:27`), prompt.
3. **Rascunho:** `criar_rascunho`, `confirmar_venda` (com a linha de CRM, D-P5), `descartar_rascunho`, `consultar_venda` (pendências e número do item), prompt.
4. **Edição:** `sale-patch.ts`, `alterar_venda`, prompt.
5. **CRM em cancelar:** linha do resumo de `cancelar_venda`, descrição, avaliação com modelo real e documentação.

## 12. Estratégia de testes

Procedimento de `ArquivosMD/procedimento-padrao-testes.md`: os arquivos de caso são temporários e são apagados ao fim, com os resultados. A base é `backend/tests/helpers/crm-test-env.ts` (`createTestDatabase`, `seedCompany`, `seedMember`, `createContext`, `createHttpApp`), com PostgreSQL real.

Comandos (na raiz):
- `npm run test -w @gestaonf/api -- tests/<arquivo>.test.ts`
- `npm run backend:typecheck`, `npm run permissions:typecheck`, `npm run frontend:typecheck`
- `npm run backend:test`

**Caracterização (antes da Etapa 1, repetida depois):** pelas rotas HTTP:
- `PATCH /sales/:id` (rascunho), `PATCH /sales/:id/confirmed`, `POST /sales/:id/confirm` (com e sem proposta, com recebimento inicial), `POST /sales/:id/discard`, `POST /sales/:id/cancel` (com proposta e negociação WON automática) e `PATCH /finance/.../dates`;
- conferir linhas gravadas, versão, eventos e status do CRM, mensagens e códigos;
- únicas diferenças aceitas: D-N16 e `sales.create` exigida no domínio do rascunho.

**Conversor (puro):**
- mudança vazia recusada;
- mudança só de observações reproduz a entrada gravada nas duas situações: ids, `fiscalSeriesId` (inclusive `null` e série inativa), OS, `attachmentIds` ausente, regra de `taxProfileId` por situação, `performedOn`, descrições;
- mapeamento de posições com incluir, alterar e remover;
- todas as mensagens da seção 6.3.1.

**Domínio e operações (banco real):**
- **Preço:** item mantido com preço personalizado numa venda confirmada não exige `sales.change_price`; mudar o preço exige; no rascunho, o mesmo pela lista de itens mantidos.
- **Venda confirmada:** nota autorizada ou em processamento → recusa por `canEditSale`; remover parcela com baixa → recusa; valor abaixo do recebido → recusa; soma divergente → mensagem com valores; nova parcela recebida sem `finance.receive` → negação.
- **Mudança vazia no domínio:** só de observações → nada além de observações, versão e `updated_at` muda; anexos intactos.
- **Rascunho:** criar com cliente e um serviço sem data e sem parcelas; resumo com "Falta para confirmar"; `alterar_venda` mais `confirmar_venda` no mesmo lote grava e confirma; confirmar com pendência → 422 repassado; confirmar rascunho de proposta → proposta CONVERTED, negociação WON, linha no resumo; configuração de ganho desligada → linha sem ganho.
- **Descarte:** o próprio com `sales.create`; o de outra pessoa sem `sales.delete` → negação; confirmado → mensagem; proposta continua ACCEPTED com evento; log emitido só depois do commit e nunca no ensaio.
- **Datas:** vencimento e data da venda; parcela recebida na criação recusa vencimento; sem mudança → recusa; rascunho → mensagem; sem `finance.edit_dates` → ausente do catálogo e negada na confirmação se a permissão for retirada depois do resumo.
- **Cancelar:** linha de CRM com e sem reversão da negociação.
- **Resumo:** `confirmar_venda` de rascunho com 40 itens e 12 parcelas cabe por compactação; `alterar_venda` acima do orçamento é recusada; nenhum resumo contém UUID.
- **Versão:** venda alterada no site entre o resumo e a confirmação → conflito e nada gravado.

**Concorrência (`Promise.all`):**
- lote do Nero (`alterar_venda` + `confirmar_venda` de rascunho de proposta) × exclusão da proposta e × nova conversão pelo site: sem deadlock, um vence e o outro recebe conflito, e as invariantes do CRM se mantêm;
- `confirmar_venda` × descarte pelo site do mesmo rascunho: exatamente um efeito;
- `alterar_venda` × `PATCH /sales/:id/confirmed` com a mesma versão: um conflito;
- `alterar_datas` × `baixar_recebimento` da mesma parcela: os dois serializados, sem erro de lock;
- dois cliques em Confirmar: um `EXECUTED` e um `ALREADY_EXECUTED`.

**Roteiros com modelo simulado** (`NiloService` montado como nas fases anteriores):
- venda sem forma de pagamento → pergunta rascunho ou forma;
- "deixa em rascunho" → `criar_rascunho`;
- "completa o 12345 com Pix hoje e confirma" → uma proposta com duas operações;
- "muda a quantidade do item 2" → `alterar_venda` só com o item;
- "muda o vencimento da parcela 2 para dia 15" → `alterar_datas`;
- "descarta o rascunho 12345".

**Avaliação com modelo real:** só com `NERO_LIVE_EVAL=1`, em arquivo `*.live.test.ts`, com os mesmos cenários e mais o pedido de mudar a data de uma baixa (deve dizer que não faz pelo WhatsApp). Mede a ferramenta escolhida, os dados enviados (só as mudanças), as perguntas pelo que falta e a ausência de jargão.

**DI:** script temporário no scratchpad com `DatabaseModule` + `AssistantModule` (que agora injeta `FinanceDatesService`). Nunca subir o `WorkerModule` inteiro.

## 13. Critérios de aceite

1. Os testes de caracterização passam iguais antes e depois da Etapa 1, salvo D-N14 e D-N16.
2. As cinco operações aparecem no catálogo só para quem tem a permissão declarada e são negadas na confirmação se a permissão sair depois do resumo.
3. Mudança só de observações pelo Nero não altera itens, parcelas, série, OS, anexos nem snapshots de venda confirmada.
4. Item mantido com preço personalizado não exige "Alterar preço e desconto".
5. Rascunho criado pelo Nero tem cliente e pelo menos um serviço; o resumo lista o que falta para confirmar.
6. Confirmar rascunho de proposta avisa no resumo e aplica a RN-9; cancelar avisa a reabertura da proposta e, quando houver, a reversão da negociação.
7. Descarte segue a D25 e mantém a proposta ACCEPTED.
8. `alterar_datas` muda só `soldOn`, `dueOn` e a versão, com o log `sale_dates_changed` emitido depois do commit.
9. Nenhum resumo passa de 1.024 caracteres nem contém ids; edição acima do orçamento é recusada com orientação.
10. Os testes de concorrência terminam sem deadlock e com as invariantes preservadas.
11. A descrição de `finance.edit_dates` é "Vale no Financeiro e no Nero." no editor de permissões, e a ajuda cita o Nero.
12. `npm run backend:test`, `backend:typecheck`, `permissions:typecheck` e `frontend:typecheck` passam.

## 14. Riscos aceitos

- **R1.** No rascunho, editar pelo Nero atualiza os nomes dos serviços pelo catálogo, como o salvamento automático do site.
- **R2.** O efeito no CRM mostrado no resumo é o do ensaio. Se a negociação mudar no site antes do Confirmar, o resultado segue as regras RN-9 e RN-11 a RN-13 e pode diferir do texto. A proposta e a negociação não entram na versão do pedido.
- **R3.** Mensagens do domínio sobre parcelas com baixa citam o código do pagamento ("pagamento 1234"); o prompt orienta o modelo a explicar pela parcela.
- **R4.** Com o rascunho aberto no site, uma gravação do Nero faz o editor pedir "Recarregar", e as edições locais posteriores ao último salvamento se perdem (D11 da Spec de rascunho).
- **R5.** Itens novos incluídos pelo Nero usam a regra tributária padrão do serviço. Se ela não se aplicar, a gravação é recusada com a mensagem do domínio.

## 15. Atualizações de documentação após a implementação

- **No repositório:**
  - `docs/superpowers/specs/2026-11-10-nero-agente-secretario-design.md`, seção 10: nova linha "Vendas: rascunho, edição e datas" com as cinco operações;
  - `backend/src/support/help/financeiro.md`, `permissoes-e-acesso.md` e `portal-servicos.md`, na Etapa 2.
- **No Obsidian, só com autorização do Pedro:**
  - nota da revisão da D31 na Spec de Vendas em rascunho;
  - nota da revisão da RN-10 na Spec de Status automáticos do CRM;
  - nota da revisão da D17 e da linha de `finance.edit_dates` na Spec de Permissões;
  - nota `GestãoNF - Nero.md` (operações novas e remoção da menção a `nero-policy.ts`).

## Suposições

- A posição do item (`sale_items.position`) é contígua de 1 a N em toda venda, porque os dois updates regravam os itens em ordem. O mesmo vale para o número da parcela.
- `sourceProposalId` não muda depois da criação da venda, então ler sem lock antes de travar a proposta é seguro.
- `winOpportunityOnProposalConversion` ausente equivale a ligado, como no código atual (`proposal-sale-link.ts:64`).

## Perguntas em aberto

Nenhuma bloqueante.

## Recomendações separadas

- Autor `NERO` (`actorType`) nos eventos de proposta e de CRM disparados pelo Nero.
- Persistir no histórico da venda as alterações de datas (recomendação já existente da D17).
- Limite de 10 anexos dentro de `syncSaleInTx` (registrado na Fase 5).
