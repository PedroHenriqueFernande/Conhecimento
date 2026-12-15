# GestãoNF - Vendas em rascunho - Spec

- **Data:** 25/11/2026
- **Status:** Aguardando aprovação
- **Projeto:** [[GestãoNF]]. Contexto em [[GestãoNF - Portal de Serviços e Financeiro]] e [[GestãoNF - Negócio e Regras Operacionais]].
- **Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`
- **Escopo:** backend (NestJS/Drizzle/PostgreSQL, worker), frontend (React/TanStack Query), ajuda do produto.
- **Criticidade:** alta (dinheiro, concorrência, exclusão irreversível, migração de constraints).

## 1. Objetivo

1. Toda venda nova vira **rascunho** assim que tiver cliente e pelo menos um serviço salvo.
2. A partir daí, cada alteração é **salva automaticamente**, inclusive valores incompletos ou fora da regra.
3. As regras de negócio são exigidas apenas em **Confirmar pedido**.
4. Rascunhos **nunca** aparecem no Financeiro nem em nada que dependa de venda finalizada (contas a receber, baixas, relatórios financeiros, NFS-e).
5. O rascunho pode ser **descartado** (apagado de vez).

## 2. Contexto do sistema existente

**Ciclo atual**
- Status `DRAFT | CONFIRMED | CANCELED` (`backend/database/src/schema.ts`, `sales_status_chk`).
- Controle de versão `expectedVersion`, com os erros `VERSION_CONFLICT` e `SALE_LOCKED` (`backend/src/sales/sales.service.ts:33-38`).
- Criação idempotente por `Idempotency-Key` + hash do corpo (`sales.service.ts:116-144`).
- O PATCH do rascunho substitui itens e parcelas (`:276-307`).

**Financeiro**
- `receivables` e `receivable_movements` só nascem em `confirmInTx` (`sales.service.ts:454-459`) e em `updateConfirmed`.
- No rascunho, "Já recebida" grava só `initial_received_on` (`:111`).
- Todas as leituras do Financeiro filtram `CONFIRMED` (`backend/src/finance/finance-read.service.ts:58-72,187,222`; `finance-dates.service.ts:24`).
- Os relatórios de Recebimentos (a partir de movements) e de Serviços fechados (`CONFIRMED`) ficam no mesmo arquivo, `backend/src/reports/reports-read.service.ts`.
- NFS-e exige `CONFIRMED` (`fiscal/nfse-preview.service.ts:42`, `nfse-issuance.service.ts:48`).

**Constraints que hoje impedem salvar dado incompleto**
- `sale_items`: `quantity`, `unit_price`, `gross_amount` e `total_amount` são NOT NULL; `sale_items_amounts_chk` exige `quantity > 0` e `discount <= gross`.
- `sale_installments`: `amount` NOT NULL, `> 0`; `sale_installments_payment_date_chk` exige exatamente uma das datas.
- `sales.customer_id` NOT NULL (compatível com D04).

**Dependências de `sales` (todas ON DELETE RESTRICT)**
- `sale_items`, `sale_installments` (e, por ela, `receivables` → `receivable_movements`), `sale_status_history`, `sale_reference_history`, `stored_files`, `nfse_previews`, `nfse_emission_requests`, `nfse_dps`.
- A proposta convertida se liga por `sales.source_proposal_id`, com índice único parcial.

**Anexos**
- Remover um anexo marca `stored_files.status = 'DELETING'`. O worker `FileCleanupWorkerService` apaga o objeto no R2 depois (`backend/src/files/files.service.ts:149,152-178`; `backend/src/jobs/file-cleanup-worker.service.ts`).
- Esse é o padrão a reutilizar.

**Editor**
- Arquivo `frontend/src/features/sales/SaleEditor.tsx`.
- Venda nova: nada é gravado até "Registrar" (`:234-264`).
- A empresa trava só pela prop `draft` (`:287`).
- `SalesPage.tsx:64-75` abre o editor a partir de `?editar=&empresa=` e limpa o parâmetro.

**Nero**
- `criar_venda` cria venda já confirmada (`assistant/tools/sale-operations.ts:52`). Não existe ferramenta que edite ou descarte rascunho.
- `consultar_venda` mostra rascunhos.

**Proposta**
- `convert` cria rascunho sem parcelas e sem data e marca a proposta como `CONVERTED` (`backend/src/crm/proposals.service.ts:258-284`).
- Ordem de lock: proposta, depois venda.

**Divergência entre o vault e o código**
- O vault diz que "qualquer membro ativo cria, confirma, recebe, estorna e cancela".
- O código usa as permissões `sales.create/edit/delete` e `finance.receive/reverse` (`packages/permissions/src/catalog.ts:27-35`).

## 3. Decisões

### Do Pedro (vinculantes)

- **D01. Pagamento no rascunho sem efeito.** Forma, parcelas, vencimentos e "Já recebida" ficam guardados no rascunho. Contas a receber e baixas nascem só em Confirmar pedido.
- **D02. Salvamento automático só em rascunho.** A venda confirmada continua com "Cancelar" e "Salvar alterações" explícitos, sem mudança de comportamento.
- **D03. Descartar rascunho = exclusão física**, só para `DRAFT`, atômica e com lock.
  - Apaga a venda, os itens, as parcelas, os históricos e as prévias fiscais da venda.
  - Os anexos são desvinculados e o objeto no R2 é apagado pelo worker (D23).
  - Se o rascunho veio de proposta, a proposta volta a ser convertível.
  - O número do pedido **não** é reaproveitado (D22).
  - Texto de confirmação na interface: "O rascunho e os anexos serão apagados."
- **D04. Nascimento do rascunho.** O rascunho nasce quando há cliente **e** pelo menos um serviço salvo no modal "Salvar serviço", em qualquer ordem. Sem cliente, nada é gravado e o indicador mostra "Escolha o cliente para salvar o rascunho".
- **D05. Botões do rascunho.**
  - **Voltar:** descarrega a fila; se houver algo não salvo, pergunta antes de sair. Há aviso `beforeunload`.
  - **Descartar rascunho:** só aparece quando o rascunho existe.
  - **Confirmar pedido:** descarrega a fila e confirma com a versão atual.
  - Não há "Salvar alterações" nem "Cancelar" no rascunho. Antes do rascunho nascer: Voltar + Confirmar pedido.
- **D06. Portal.** A aba "Todos" continua listando e somando rascunhos, com o total provisório da D18. A aba "Rascunhos" mostra só rascunhos.
- **D07. Histórico de OS só a partir da confirmação.**
  - Salvar rascunho não grava `sale_reference_history`.
  - Na confirmação, se houver OS, grava uma linha (`null` → OS).
  - Linhas antigas de rascunhos permanecem até um eventual descarte.
- **D08. Sem migração de dados de negócio.** A migração de esquema (D17, D21, D22) só preenche colunas derivadas dos dados existentes.
- **D09. Campo inválido salva.**
  - O rascunho grava tudo o que foi preenchido, mesmo incompleto ou fora da regra: parcela sem valor ou data, valor zero, desconto maior que o preço, soma diferente do total, data da venda vazia, regra tributária que não se aplica, serviço ou cliente inativado.
  - No salvamento, a API valida apenas formato e tipo, tamanhos máximos e se os IDs pertencem à empresa (D20).
  - As regras de negócio ficam todas em Confirmar pedido (D19).
  - O que a tela já impede de digitar continua impedido.
- **D10. Indicador acessível** (`role="status"`, `aria-live="polite"`, sempre montado):
  - "Salvando…"
  - "Salvo às HH:MM"
  - "Não salvo: <motivo>" + botão "Tentar novamente"
  - "Escolha o cliente para salvar o rascunho"
- **D11. Conflitos.**

  | Situação | Comportamento |
  |---|---|
  | `VERSION_CONFLICT` | Primeiro faz GET. Se o servidor tem o mesmo conteúdo enviado (resposta perdida), adota a versão e segue. Se não, para e oferece "Recarregar", avisando que as alterações posteriores ao último salvamento serão perdidas. |
  | `SALE_LOCKED` | Abre o pedido confirmado. |
  | `403` | "Você não tem permissão para realizar essa ação." e pausa. |
  | `404` (descartado em outro lugar) | "Este rascunho foi descartado." e volta para a lista. |
  | Rede | "Não salvo" + "Tentar novamente", sem perder o estado local. |

- **D12. Remover anexo no rascunho pede confirmação**, porque o efeito passa a ser imediato.
- **D13. Serviço inativado.** O rascunho continua salvável; a confirmação exige serviço ativo (generalizado na D27).
- **D14. URL e empresa.**
  - Após o primeiro salvamento, a URL passa a `?editar=<id>&empresa=<companyId>` e permanece enquanto o editor estiver aberto. Recarregar a página retoma o rascunho.
  - A empresa trava quando o rascunho é criado.
- **D15. Abordagem de salvamento: formulário inteiro com debounce.**
  - Texto, número e data salvam após cerca de 800 ms sem digitação ou no blur.
  - Ações discretas salvam na hora: escolher cliente, salvar ou remover serviço, adicionar ou remover parcela, dropdowns, anexo concluído ou removido.
  - Uma requisição em voo por vez; só o último estado pendente é guardado; a versão vem encadeada da resposta.
  - O POST inicial usa chave fixa da sessão do editor; os salvamentos seguintes vão em PATCH.
  - A conversão do formulário para a API é a função pura `toDraftInput`.
- **D16. Ajuda do produto.** Atualizar `backend/src/support/help/portal-servicos.md`, `financeiro.md`, `permissoes-e-acesso.md`, `emitir-nfse.md` e qualquer outro texto que cite rascunho, "Registrar venda de serviço", "Salvar alterações" ou "Excluir" de rascunho.

### Técnicas (propostas pelo Arquiteto)

**D17. Regra completa garantida pelo banco fora do rascunho.**
- `sales` ganha `UNIQUE (company_id, id, status)`.
- `sale_items` e `sale_installments` ganham `sale_status varchar(16) NOT NULL`, com FK composta `(company_id, sale_id, sale_status)` → `sales (company_id, id, status)` `ON UPDATE CASCADE ON DELETE RESTRICT`.
- `receivables` ganha `sale_status`, com FK composta `(company_id, sale_id, sale_installment_id, sale_status)` → `sale_installments (company_id, sale_id, id, sale_status)` `ON UPDATE CASCADE`. Exige `UNIQUE` correspondente em `sale_installments`.
- Os CHECKs passam a ser condicionados à situação da própria linha:
  - `sale_items`:
    - quando `sale_status = 'DRAFT'`: quantidade, preço e desconto ≥ 0 quando preenchidos; bruto e total coerentes com a D18;
    - fora do rascunho: a regra completa atual, mais NOT NULL de quantidade, preço, bruto e total.
  - `sale_installments`:
    - quando `sale_status = 'DRAFT'`: `amount IS NULL OR amount >= 0`; `initially_received` implica `due_on IS NULL`, e o contrário implica `initial_received_on IS NULL`;
    - fora do rascunho: `amount > 0`, exatamente uma data, `initially_received = (initial_received_on IS NOT NULL)` e `paycode IS NOT NULL`.
  - `receivables`: `CHECK (sale_status <> 'DRAFT')`. Conta a receber de rascunho fica **impossível**.
  - `sales`: `status <> 'CONFIRMED' OR (sold_on IS NOT NULL AND total_amount > 0 AND confirmed_at IS NOT NULL)`.
- **Efeito:** confirmar faz `UPDATE sales SET status='CONFIRMED'`, que propaga para as filhas e reavalia os CHECKs. Um dado inválido aborta a transação mesmo que a validação em código falhe.
- A soma das parcelas igual ao total cruza linhas e não cabe em CHECK. Ela continua em código, em `confirmInTx` e `updateConfirmed`, coberta por teste.

**D18. Totais provisórios do rascunho.** Regra única em `sales-money.ts`:
- bruto do item = `round(quantidade × preço, 2)` quando ambos existem, senão `null`;
- total do item = `max(0, bruto − desconto)` quando o bruto existe, senão `null`;
- cabeçalho: subtotal = Σ bruto (nulo conta 0); desconto = Σ (bruto − total), ou seja, o desconto aplicado; total = subtotal − desconto.
- O desconto digitado fica gravado no item como foi digitado.
- `sales_amounts_chk` não muda.
- O editor já limita o total da linha em 0 (`lineTotalCents`, `SaleEditor.tsx:31`).

**D19. Confirmação é a única dona das regras de negócio.**
- `confirmInTx` chama uma função pura `confirmationIssues(...)` e responde **422 `SALE_NOT_READY`** com **todas** as pendências (lista em §6).
- O editor não duplica as regras: exibe as pendências do servidor e leva ao campo.
- Antes do rascunho nascer, vale só a mensagem da D04/D05.

**D20. Contrato de rascunho só de formato** (detalhe em §6).
- Valores vazios viram `null`; zero é aceito.
- Negativo, texto não numérico, casas ou dígitos além do limite e tamanhos acima do máximo são erros de formato: não são enviados, e o indicador mostra "Não salvo: valor inválido em <campo>". Ver P3.

**D21. Colunas novas que preservam o que foi digitado.**
- `sale_installments.initially_received boolean NOT NULL DEFAULT false` guarda "Já recebida" mesmo sem data. Preenchida a partir de `initial_received_on IS NOT NULL`.
- `sale_items.tax_profile_id uuid NULL` guarda a regra escolhida, mesmo que ela não se aplique. FK `(company_id, tax_profile_id)` → `nfse_tax_profiles (company_id, id)`, que já tem a unique `nfse_tax_profiles_company_id_id_uq`. Preenchida a partir de `tax_snapshot->>'profileId'`.
- O editor passa a ler `taxProfileId` em vez de `taxSnapshot.profileId`.

**D22. Registro permanente de números de pedido.**
- Tabela nova `sale_order_codes`, com PK `(company_id, order_code)` e as colunas `sale_id uuid NOT NULL` (sem FK), `source_proposal_id`, `created_at`, `discarded_at`, `discarded_by_user_id` (FK para `company_users`).
- `sales` ganha FK `(company_id, order_code)` → `sale_order_codes`.
- Criar uma venda insere primeiro no registro, na mesma transação. Uma colisão na PK repete o sorteio; os laços de `create` e `createConfirmedInTx` passam a reconhecer o nome da nova constraint.
- O descarte mantém a linha e preenche `discarded_at` e `discarded_by_user_id`.
- O registro serve também de **auditoria** do descarte, junto com o log estruturado `sale_draft_discarded` (companyId, saleId, orderCode, userId, sourceProposalId; sem dados pessoais).
- A migração preenche o registro a partir de `sales`.

**D23. Transação do descarte** (`POST /sales/:id/discard`).
1. Ler a venda sem lock para obter `source_proposal_id`.
2. Se houver proposta, dar `SELECT … FOR UPDATE` na proposta primeiro. É a mesma ordem da conversão (proposta, depois venda) e evita deadlock.
3. `SELECT … FOR UPDATE` na venda. Conferir `DRAFT`, a versão e a permissão (D25).
4. Recusar com 409 se existir `nfse_emission_requests` ou `nfse_dps` da venda. É uma defesa: não deveria existir em rascunho.
5. `stored_files` da venda: `sale_id = null`, `status = 'DELETING'`, `deleted_at = now()`, reutilizando o padrão de `files.service.ts:149`. O R2 é limpo depois pelo worker existente.
6. Apagar, nesta ordem: `nfse_previews`, `sale_status_history`, `sale_reference_history`, `sale_installments`, `sale_items` e `sales`. Não existe `receivables` de rascunho (D17).
7. Marcar o registro `sale_order_codes` como descartado.
8. Proposta de origem:
   - volta a `ACCEPTED`, com `converted_at = null` e versão + 1;
   - grava `crm_proposal_events` do tipo `CONVERSION_DISCARDED` com saleId e orderCode;
   - a negociação **não** muda (P2).
- **Falha no R2 não deixa a venda meio apagada.** O banco conclui sozinho, e o objeto fica pendente com dono (o worker), que repete até conseguir.
- A função que reverte a proposta fica em `crm` e depende só do schema, para não criar ciclo de injeção entre CRM e Vendas.

**D24. "Excluir" (cancelar com motivo) só para venda confirmada.**
- Rascunho usa Descartar.
- `cancelInTx` passa a exigir `CONFIRMED`. Um rascunho inválido levado a `CANCELED` violaria a D17.
- Rascunhos cancelados antigos continuam em "Excluídas".

**D25. Permissão para descartar (proposta, P1).**
- Rascunho criado por mim: `sales.create`.
- Rascunho de outra pessoa: `sales.delete`.
- Regra única no servidor, com espelho em `frontend/src/features/sales/sale-permissions.ts`.

**D26. Permissões no salvamento do rascunho.**
- PATCH e POST exigem `sales.create`, como hoje.
- `finance.receive` passa a ser exigida só quando uma parcela "Já recebida" é **incluída ou alterada** em relação ao que está gravado (mesma lógica de `updateConfirmed`, `sales.service.ts:314-316`). Sem isso, quem não tem a permissão não conseguiria salvar nenhum outro campo de um rascunho com parcela recebida.
- A confirmação com recebimentos continua exigindo `finance.receive` (`:430`).
- A política de preço (`sale-price-policy.ts`) continua valendo no rascunho: permissão é segurança, não regra de negócio. Preço vazio diferente da referência conta como alteração.
- O editor alinha `receiptBlocked` a essa regra.

**D27. Situação de cliente e serviço só na confirmação.**
- No rascunho basta pertencerem à empresa, ativos ou não.
- `confirmationIssues` exige cliente e serviços ativos (já existe em `:432,438`).
- Isso corrige `serviceIds: new Set()` (`sales.service.ts:286`).

**D28. Regra tributária que não se aplica.**
- No salvamento, a regra é resolvida quando se aplica. Quando não se aplica, grava `tax_profile_id` com revisão e snapshot nulos, sem erro.
- A confirmação gera a pendência `TAX_RULE_UNAVAILABLE`.

**D29. Remover `PATCH /sales/:id/work-order-number`.** Só funciona em rascunho, não é usado pelo frontend nem pelo Nero (verificado por grep) e contraria a D07. O salvamento automático cobre o caso.

**D30. Prévia de NFS-e de rascunho é recusada** (409 `SALE_NOT_CONFIRMED`) antes de montar o snapshot. Não grava `nfse_previews` e evita ler valores nulos.

**D31. Nero.**
- Continua sem editar nem descartar rascunhos.
- `criar_venda` continua validando com o schema completo e converte para o formato interno.
- `consultar_venda` e `consultar_vendas` passam a tolerar valores nulos ("a definir").
- `contas_a_receber` não muda (D17).

**D32. Proposta convertida.**
- `convert` continua criando o rascunho, agora no formato da D20.
- Esse rascunho segue todas as regras daqui.
- Uma retentativa com a mesma chave de conversão, depois de um descarte, devolve o resultado em cache da conversão anterior (R03).

## 4. Arquivos

### Backend

- `backend/database/src/schema.ts`: D17, D21 e D22 (colunas, FKs compostas em cascata, CHECKs condicionados, `sale_order_codes`).
- `backend/database/drizzle/0045_*.sql` (novo; gerado e completado à mão): DDL e preenchimento de `sale_status`, `initially_received`, `tax_profile_id` e `sale_order_codes`. Antes de criar os CHECKs, conferir que os dados atuais os satisfazem.
- `backend/src/sales/sales.schemas.ts`: schemas de rascunho (D20), `discardSaleSchema`, schema completo mantido para o Nero.
- `backend/src/sales/sales-money.ts`: `draftItemAmounts` e totais do cabeçalho (D18), única regra de arredondamento.
- `backend/src/sales/sale-price-policy.ts`: tolerar preço nulo (D26).
- `backend/src/sales/sale-confirmation-rules.ts` (novo): `confirmationIssues`, função pura com todas as regras da confirmação (D19).
- `backend/src/sales/sales.service.ts`:
  - `prepare` para rascunho (D09, D27, D28);
  - criação com registro de número (D22);
  - `update` sem histórico de OS (D07) e com `finance.receive` por diferença (D26);
  - `confirmInTx` em ordem compatível com a D17 (paycodes, depois a situação, depois contas a receber e baixas), com as pendências e o histórico de OS;
  - `discardDraft` (D23, D25);
  - `cancelInTx` só para confirmada (D24);
  - `get` tolerando valores nulos.
- `backend/src/sales/sales.controller.ts`: rota de descarte; remoção da rota de OS (D29).
- `backend/src/files/files.service.ts`: `releaseSaleFilesInTx`, que marca os arquivos da venda como `DELETING` (D23).
- `backend/src/crm/proposal-conversion-revert.ts` (novo): reverte a proposta na transação recebida (D23, D32).
- `backend/src/crm/proposals.service.ts`: entrada da conversão no novo formato.
- `backend/src/fiscal/nfse-preview.service.ts`: D30.
- `backend/src/assistant/tools/sales-tools.ts` e `sale-operations.ts`: D31.
- `backend/src/support/help/*.md`: D16.
- `backend/tests/sale-drafts.test.ts` (novo): §8.

### Frontend

- `frontend/src/api/client.ts`: tipos com valores nulos, `initiallyReceived`, `taxProfileId`, `discardSale`, pendências `SALE_NOT_READY`, opção `keepalive` no request.
- `frontend/src/features/sales/sale-draft.ts` (novo, puro):
  - `toDraftInput(form)` devolve a entrada ou o erro de formato com o campo;
  - `draftInputFromSale(detail)`;
  - comparação estável entre os dois.
- `frontend/src/features/sales/useSaleAutosave.ts` (novo): fila de uma requisição em voo, debounce, máquina de estados, `flush`, `retry` e tratamento da D11.
- `frontend/src/features/sales/SaleEditor.tsx`:
  - usa o hook;
  - indicador (D10);
  - botões (D05);
  - trava da empresa (D14);
  - lista de pendências com foco no campo;
  - remove a validação de negócio do caminho do rascunho; a do "Editar venda" fica inalterada.
- `frontend/src/features/sales/SaleDiscardDialog.tsx` (novo): `<dialog>` com o texto da D03 e proteção contra duplo clique (padrão de `SaleDeleteDialog.tsx:13`).
- `frontend/src/features/sales/SalesPage.tsx`: URL persistente (D14), `onDraftCreated`, descarte, saída com verificação.
- `frontend/src/features/sales/SaleActionsMenu.tsx`, `sale-permissions.ts` e `SaleDetailPanel.tsx`: "Descartar rascunho" no lugar de "Excluir" em rascunho; valores nulos como "A definir".
- `frontend/src/features/files/SaleAttachments.tsx`: confirmação antes de remover (D12).
- `frontend/e2e/sale-drafts.spec.ts` (novo): §8.

## 5. Fluxo lógico

**Editor → servidor**
1. A cada mudança, o editor calcula `toDraftInput(form)`.
   - Sem cliente, ou sem serviço antes de o rascunho existir: estado `needs-customer` ou ocioso; nada é enviado.
   - Com erro de formato: "Não salvo: …" e nada é enviado.
2. O hook compara com o último conteúdo salvo e agenda o envio (D15).
3. Se há requisição em voo, só guarda o último estado.
4. **Criação:** POST `/sales` com a chave da sessão. A retentativa reenvia o **mesmo corpo**. Na resposta, guarda id e versão, avisa a página (URL, trava da empresa) e envia o que mudou entretanto via PATCH.
5. **PATCH** `/sales/:id` com `expectedVersion`. No servidor:
   - lock FOR UPDATE e conferência de `DRAFT` e versão;
   - IDs da empresa, permissões (D26) e totais provisórios (D18);
   - substitui itens e parcelas com `sale_status='DRAFT'`;
   - versão + 1;
   - nenhum histórico de OS.
6. Os erros seguem a D11. Erro de rede mantém o formulário e oferece "Tentar novamente", que reenvia o último estado com a mesma versão.

**Confirmar pedido**
1. `flush()`. Se o estado final não for "salvo", não confirma e mostra o indicador.
2. POST `/sales/:id/confirm` com a versão atual e `initialReceipts` montados das parcelas salvas que estão "Já recebida" com valor e data.
3. No servidor:
   - lock; `confirmationIssues`; se houver pendência, responde 422 com a lista;
   - grava os paycodes;
   - `status='CONFIRMED'`, que propaga para as filhas e valida os CHECKs;
   - cria contas a receber e baixas;
   - grava o histórico de situação e o histórico de OS (D07).
4. O editor mostra as pendências como lista de botões; cada botão foca o campo. Após o sucesso, segue o fluxo atual: toast e invalidação de `sales`/`finance-*`.

**Voltar**
- Faz `flush()`. Se ficar algo não salvo (erro, conflito, permissão, cliente faltando com conteúdo), abre um `<dialog>` "Há alterações não salvas. Sair mesmo assim?".
- `beforeunload` fica ativo enquanto houver algo pendente ou não salvo.
- Se o editor for desmontado com algo pendente, o último estado é enviado com `keepalive`.
- A saída pelo menu lateral passa pela mesma verificação (R02).

**Descartar:** cancela o agendamento pendente, espera a requisição em voo, abre o diálogo (D03) e faz POST `/discard` com a versão. Sucesso ou 404 levam de volta à lista com o toast "Rascunho #NNNNN descartado.".

**Leituras:** Financeiro, relatórios, NFS-e e Nero `contas_a_receber` não mudam. O banco garante que não existe conta a receber nem baixa de rascunho.

## 6. Contratos

**Schemas de rascunho (formato)**

```ts
const draftQuantity = z.string().regex(/^(?:0|[1-9]\d{0,10})\.\d{4}$/).nullable();   // aceita 0.0000
const draftMoney = money.nullable();                                                  // money atual: >= 0, 2 casas
const draftItem = z.strictObject({
  serviceId: z.uuid(), taxProfileId: z.uuid().nullable().optional(),
  quantity: draftQuantity, unitPrice: draftMoney, discountAmount: money.default('0.00'),
  description: optionalText(2000), performedOn: date.nullable().optional(),
});
const draftInstallment = z.strictObject({
  paymentMethod: method, amount: draftMoney, initiallyReceived: z.boolean(),
  dueOn: date.nullable(), receivedOn: date.nullable(),
}).refine(p => p.initiallyReceived ? p.dueOn === null : p.receivedOn === null);
export const draftSaleSchema = z.strictObject({
  customerId: z.uuid(), fiscalSeriesId: z.uuid().nullable().optional(), soldOn: date.nullable(),
  workOrderNumber: optionalText(40), notes: optionalText(2000),
  attachmentIds: /* igual ao atual */.optional(),
  items: z.array(draftItem).max(100), installments: z.array(draftInstallment).max(100),
});
export const updateDraftSaleSchema = draftSaleSchema.extend({ expectedVersion: z.number().int().positive() });
export const discardSaleSchema = z.strictObject({ expectedVersion: z.number().int().positive() });
```

- `POST /sales` (com `Idempotency-Key`) usa `draftSaleSchema`. `PATCH /sales/:id` usa `updateDraftSaleSchema`.
- A mudança de contrato é incompatível, mas o único cliente HTTP é o frontend, publicado junto.
- O schema completo atual continua existindo para o Nero.
- `updateConfirmedSaleSchema` e `PATCH /sales/:id/confirmed` não mudam.

**`SaleDetail` para rascunho**
- Itens: `quantity`, `unitPrice`, `grossAmount` e `totalAmount` podem ser `null`; o item ganha `taxProfileId`.
- Parcelas: `amount` pode ser `null`; a parcela ganha `initiallyReceived`. Em rascunho, `paymentStatus` é `'DRAFT'`, `paidAmount` é `'0.00'` e `remainingAmount` é `amount`.

**Endpoints**
- `POST /sales/:id/discard`: permissão conforme D25; resposta `204`.
- `PATCH /sales/:id/work-order-number`: removido.

**Erros**

| Status | Código | Quando |
|---|---|---|
| 400 | `Dados inválidos` + `errors[path]` | Formato (padrão `parseInput`). |
| 403 | `PERMISSION_DENIED` | Falta de permissão. |
| 404 | — | "Pedido não encontrado" (inclui o descartado). |
| 409 | `VERSION_CONFLICT` | Versão divergente. |
| 409 | `SALE_LOCKED` | Venda não é rascunho (PATCH ou descarte de não rascunho). |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Mesma chave com corpo diferente. É código novo para a mensagem que já existe. |
| 409 | `SALE_HAS_FISCAL_RECORDS` | Defesa do descarte (D23, passo 4). |
| 409 | `SALE_NOT_CONFIRMED` | Prévia de NFS-e de rascunho (D30). |
| 422 | `SALE_NOT_READY` | Confirmação com pendências. |

Formato do 422:

```json
{ "code": "SALE_NOT_READY", "issues": [{ "code": "INSTALLMENT_AMOUNT_REQUIRED", "path": "installments.1.amount", "message": "Informe o valor do recebimento 2" }] }
```

Pendências da confirmação: `CUSTOMER_INACTIVE`, `SOLD_ON_REQUIRED`, `ITEMS_REQUIRED`, `SERVICE_INACTIVE`, `ITEM_QUANTITY_REQUIRED`, `ITEM_PRICE_REQUIRED`, `ITEM_DISCOUNT_EXCEEDS`, `TAX_RULE_UNAVAILABLE`, `TOTAL_NOT_POSITIVE`, `INSTALLMENTS_REQUIRED`, `INSTALLMENT_AMOUNT_REQUIRED`, `INSTALLMENT_DUE_ON_REQUIRED`, `INSTALLMENT_RECEIVED_ON_REQUIRED`, `INSTALLMENTS_SUM_MISMATCH`, `INITIAL_RECEIPT_MISMATCH`.

**Banco:** ver D17, D21 e D22.

**Estado do hook (frontend)**

```ts
type DraftSaveState =
  | { kind: 'needs-customer' } | { kind: 'idle' } | { kind: 'pending' } | { kind: 'saving' }
  | { kind: 'saved'; at: Date }
  | { kind: 'error'; reason: 'network' | 'format' | 'server'; message: string; path?: string }
  | { kind: 'denied' } | { kind: 'conflict' } | { kind: 'locked'; sale: SaleDetail } | { kind: 'gone' };
```

## 7. Riscos e mitigação

- **R01. Implantação.** A migração e o código precisam subir juntos: o código antigo insere linhas filhas sem `sale_status`. Mitigação: implantação única (pré-MVP) e migração testada contra dados existentes (rascunho com parcelas, rascunho cancelado, confirmada).
- **R02. Saída pelo menu lateral.** `BrowserRouter` não oferece `useBlocker`. Mitigação: verificação de saída exposta pelo editor e consultada pelos links do `WorkspaceLayout`, mais envio com `keepalive` ao desmontar. O mecanismo exato será definido no Plan.
- **R03. Conversão em cache.** Uma retentativa da conversão com a mesma chave, depois do descarte, devolve a venda apagada; o editor mostra 404 "Este rascunho foi descartado.". Risco aceito: o frontend gera uma chave por clique.
- **R04. Resposta perdida.** Tratada pela comparação após GET (D11). Depende de `draftInputFromSale` e `toDraftInput` normalizarem igual; tem teste próprio.
- **R05. Carga.** Cada salvamento resolve a tributação item a item (até 100). Mitigação: debounce e um só envio em voo; medir no teste de digitação.
- **R06. Referências textuais à venda descartada sem FK** (ações do Nero, mensagens, eventos da proposta). Permanecem como histórico textual; aceito.
- **R07. Totais provisórios no "Todos" do Portal** (D06) incluem rascunhos com valores parciais. Decisão do Pedro.
- **R08. Concorrência** (descarte × confirmação × salvamento, duas abas, dois usuários). O lock da venda serializa; a versão decide; a ordem de lock é proposta → venda. Coberto em T07 e T09.
- **R09. Dinheiro.** Nada inválido chega a contas a receber, NFS-e ou relatórios: CHECKs da D17, mais `confirmationIssues`, mais o filtro `CONFIRMED` existente.

## 8. Estratégia de testes

**Backend:** `backend/tests/sale-drafts.test.ts`, com banco isolado e migrações, no padrão de `tests/sales-overview.test.ts`; comando `npm run backend:test`. Para a migração, `npm run db:test`.

- **T01** Rascunho aceita os valores da D09, devolve o que foi gravado e calcula os totais provisórios (D18).
- **T02** Erros de formato dão 400: negativo, texto, tamanho, ID de outra empresa.
- **T03** Confirmar com pendências dá 422 com todas as pendências; versão, linhas e contas a receber não mudam.
- **T04** Confirmar válido gera contas a receber e baixas, propaga `sale_status` e grava o histórico de OS.
- **T05** Garantias do banco, por SQL direto:
  - conta a receber para parcela de rascunho falha;
  - `status → CONFIRMED` com filha inválida falha;
  - `CANCELED` a partir de rascunho inválido falha.
- **T06** Rascunho com "Já recebida" fica ausente de `/finance/*` (lista, resumo, detalhe), dos relatórios de Recebimentos e Serviços fechados e do Nero (`contas_a_receber` e totais de `consultar_vendas`).
- **T07** Concorrência:
  - N PATCH simultâneos na mesma versão dão 1 sucesso;
  - N POST com a mesma chave dão 1 venda;
  - mesma chave com corpo diferente dá `IDEMPOTENCY_KEY_REUSED`.
- **T08** Descarte:
  - todas as linhas somem e os arquivos ficam `DELETING` com `sale_id` nulo;
  - o registro de número fica marcado e o número não volta a ser sorteado (sorteio forçado colidindo);
  - a proposta volta a `ACCEPTED` com evento e pode ser convertida de novo.
- **T09** Descarte e confirmação simultâneos: um vence, e o estado final é íntegro.
- **T10** Permissões: descarte próprio × alheio (D25); `finance.receive` por diferença (D26); política de preço no rascunho.
- **T11** Serviço ou cliente inativado: o rascunho salva e a confirmação aponta a pendência. Regra que não se aplica gera `TAX_RULE_UNAVAILABLE`.
- **T12** `cancel` de rascunho dá 409. Prévia de NFS-e de rascunho dá 409 sem gravar linha.
- **T13** O worker de limpeza remove os objetos dos anexos descartados (storage simulado, padrão de `tests/files.test.ts`).
- **T14** Migração com os dados legados listados em R01.

**Playwright:** `frontend/e2e/sale-drafts.spec.ts`; comando `npm run frontend:test:e2e`.

- **E01** Sem cliente: indicador correto e nenhuma requisição. Cliente + serviço: 1 POST, URL `editar`, empresa travada.
- **E02** Ordem inversa (serviço primeiro, depois cliente).
- **E03** Digitação rápida gera poucos PATCH e o último valor persiste após recarregar.
- **E04** Valores incompletos persistem após recarregar.
- **E05** Pendências: a lista foca o campo; depois de corrigir, confirma e o pedido aparece no Financeiro.
- **E06** Confirmar durante um salvamento usa a versão final.
- **E07** Falha de rede mostra "Não salvo" e "Tentar novamente" sem perder o estado. Resposta perdida: adota a versão.
- **E08** Duas abas: conflito e "Recarregar".
- **E09** Confirmado em outra aba: abre a venda confirmada.
- **E10** 403 pausa o salvamento com o texto padrão.
- **E11** Voltar com pendência descarrega a fila; com erro, abre o diálogo.
- **E12** Descartar: diálogo, lista atualizada; rascunho de proposta volta a ser convertível.
- **E13** Remover anexo pede confirmação.
- **E14** Indicador anunciado e todos os botões operáveis por teclado. Duplo clique em Confirmar ou Descartar envia uma vez.
- **E15** "Editar venda" de confirmada fica inalterado.

## 9. Critérios de aceitação

- **CA01** Nenhuma parcela de rascunho aparece no Financeiro, nos relatórios financeiros, na NFS-e ou em `contas_a_receber`. O banco recusa conta a receber de rascunho.
- **CA02** O rascunho nasce com cliente e um serviço, em qualquer ordem, uma única vez por sessão do editor.
- **CA03** Cada alteração é salva conforme a D15. Recarregar a página mostra o último estado salvo.
- **CA04** Valores incompletos ou fora da regra são salvos. Só erro de formato impede o envio, e o indicador diz qual campo.
- **CA05** Confirmar lista todas as pendências do servidor e leva a cada campo. Confirmação válida gera contas a receber e baixas como hoje.
- **CA06** As situações da D11 se comportam como descrito, sem perder o estado local.
- **CA07** Descartar apaga tudo, preserva o número no registro, devolve a proposta a `ACCEPTED` e agenda a limpeza dos anexos no R2.
- **CA08** Venda confirmada sem salvamento automático e com o fluxo atual.
- **CA09** Rascunho não grava histórico de OS; a confirmação grava.
- **CA10** A ajuda do produto descreve o novo fluxo (D16).
- **CA11** Indicador, diálogos e pendências passam no teste por teclado e anunciam o status.

## 10. ADRs sugeridos

**ADR-1: Validação por situação com a situação copiada nas filhas**
- **Contexto:** a D09 exige gravar dado inválido em rascunho, sem que ele chegue ao dinheiro nem à NFS-e.
- **Decisão:** D17.
- **Alternativas:**
  - documento JSON do rascunho, com tabelas normalizadas só na confirmação: isola bem, mas duplica a representação e todas as leituras (lista, detalhe, Nero, proposta) e contraria a D08;
  - afrouxar as constraints e validar só em código: garantia mais fraca, só por convenção.
- **Consequências:** coluna redundante mantida pelo banco; confirmar propaga a situação para até 200 linhas; ordem obrigatória em `confirmInTx`.

**ADR-2: Exclusão física com registro de números**
- **Contexto:** a D03 apaga a venda, e o número não pode ser reaproveitado.
- **Decisão:** D22 e D23.
- **Alternativas:**
  - apagar sem registro: o número volta a ser sorteável;
  - tabela de números descartados, conferida antes do sorteio: conferir e depois agir em duas tabelas, sem garantia atômica.
- **Consequências:** uma tabela nova que só cresce; a auditoria do descarte fica nela.

## Suposições

- "Serviço salvo" = clicar em "Salvar serviço" no modal (`SaleEditor.tsx:217-222`).
- "Finalizada" = `CONFIRMED`.
- Todas as parcelas exibidas são gravadas, inclusive a linha padrão vazia (fica com valor nulo).
- Desconto vazio é gravado como `0.00`, que é o comportamento atual do editor.
- Implantação única, sem janela de convivência (pré-MVP).

## Perguntas em aberto para o Pedro

- **P1. Quem pode descartar?** Recomendo: o próprio rascunho com **Criar vendas**; o rascunho de outra pessoa com **Excluir venda**. Alternativas: sempre **Excluir venda**, ou sempre **Criar vendas**.
- **P2. Negociação marcada "Ganha" automaticamente pela conversão, quando o rascunho é descartado.** Recomendo **manter "Ganha"**: a mudança fica manual e registrada no CRM. Alternativa: voltar à situação anterior.
- **P3. Valor negativo digitado** (o campo numérico aceita "-"). Recomendo tratar como erro de formato: não é salvo e o indicador aponta o campo. Alternativa: salvar e virar pendência na confirmação, o que exige afrouxar mais os CHECKs.

## Fora do escopo / recomendações separadas

- `backend/package.json`: o script `test:e2e` aponta para `tests/api.e2e.test.ts`, que não existe.
- Esgotamento dos números de 5 dígitos (100 mil por empresa; o registro só cresce).
- Data "hoje" do editor no fuso do navegador, enquanto o servidor usa o fuso da empresa (`SaleEditor.tsx:21`).
- Atualizar o vault (permissões granulares; ciclo com descarte e salvamento automático) depois da implementação.
- Dockerfile de produção do frontend (pendência já registrada).
