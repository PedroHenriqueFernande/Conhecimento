# GestãoNF - Configurações - Spec

- **Status:** pontos da seção 18 decididos; aguardando aprovação final do Pedro
- **Data:** 08/12/2026
- **Projeto:** [[GestãoNF]]
- **Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`, branch `main` (base `7bfeb8d`, com o trabalho do Nero XMLs em andamento no working tree)
- **Escopo:** backend (NestJS + Drizzle) e frontend (React + Vite)
- **Criticidade:** alta. O recurso mexe em dinheiro (estorno), cancela vendas, roda em worker com concorrência e altera o banco com migração.

## 1. Objetivo

Criar a tela `/config`, uma por empresa, com três chaves de liga/desliga:

1. **Cancelar nota cancela venda.** Quando a SEFIN confirma o cancelamento da última NFS-e ativa de uma venda, a venda é cancelada (o mesmo efeito do "Excluir venda") e todos os recebimentos dela são estornados.
2. **Envio automático de XML ao contador.** Liga ou desliga a automação mensal que já existe.
3. **Automação dos status do CRM.** Uma chave única que liga ou desliga as três automações de situação comercial.

As regras valem para qualquer origem: site, Nero e worker. Os padrões mantêm o comportamento atual: a chave 1 começa desligada e as chaves 2 e 3 começam ligadas.

## 2. Contexto do sistema existente

**Cancelamento de NFS-e**
- O pedido é feito em `NfseDocumentActionsService.requestCancellation` (`backend/src/fiscal/nfse-document-actions.service.ts:33-58`). Ele cria `nfse_document_events` e grava `nfse.event` no outbox.
- O worker (`backend/src/jobs/nfse-worker.service.ts:86-112`) chama `NfseEventProcessorService.process`.
- O único ponto que confirma o cancelamento é `register()` (`backend/src/fiscal/nfse-event-processor.service.ts:138-151`). Ele roda tanto no envio (`:84`) quanto na reconsulta (`:56`).
- Hoje a venda não muda quando a nota é cancelada.
- O Nero não cancela nota.

**Estado fiscal da venda**
- `saleFiscalState` (`backend/src/fiscal/sale-fiscal-state.ts:33-60`) é a regra única para saber se há processo em andamento, quais notas estão ativas e se a venda pode ser cancelada.
- Uma venda pode ter várias notas, uma por grupo fiscal.

**Cancelar venda**
- `SalesService.cancelInTx` (`backend/src/sales/sales.service.ts:594-612`):
  - trava a proposta e depois a venda (`lockSaleAndProposalInTx`, `:578-586`);
  - recusa se houver nota ativa ou valor recebido;
  - grava `CANCELED` e `sale_status_history`;
  - chama `revertProposalConversionInTx`.
- A rota `POST /sales/:id/cancel` exige `sales.delete`. No front é o diálogo "Excluir venda".
- As contas a receber de venda `CANCELED` somem do Financeiro, porque ele filtra `status='CONFIRMED'` (`finance/finance-read.service.ts:168`, `finance-sale-balances.ts:10`).

**Estorno de recebimento**
- `SalesPaymentsService.reverseInTx` (`backend/src/sales/sales-payments.service.ts:38-55`):
  - trava a venda;
  - exige que a venda esteja `CONFIRMED`;
  - insere em `receivable_movements` uma linha com `kind='REVERSAL'`, `amount` igual ao valor original, `effective_on` igual a hoje no fuso da empresa, `reference` igual ao motivo (até 100 caracteres) e `reverses_movement_id`.
- O banco impede estornar duas vezes o mesmo recebimento (`receivable_movements_one_reversal_uq`, `backend/database/src/schema.ts:1175`).
- O relatório de recebimentos mostra o estorno como "Estorno" com `saleStatus` (`reports/reports-read.service.ts:110-122`).
- A permissão é `finance.reverse` ("Cancelar baixa").

**Automações do CRM**
- As flags `crm_settings.qualify_opportunity_on_meeting` e `win_opportunity_on_proposal_conversion` (`schema.ts:2107-2121`) são lidas em `crm/meetings.service.ts:122` e `crm/proposal-sale-link.ts:67-70`.
- A reversão para QUALIFIED (`proposal-sale-link.ts:117-144`) não tem flag.
- Hoje as flags são editadas pelas rotas `PATCH /crm/meeting-settings` e `PATCH /crm/proposal-settings`, e na interface em `AgendaPage.tsx:231-235`, `ProposalsPage.tsx:118-123/205` e `MeetingDialog.tsx:139`.

**XML ao contador**
- Worker de hora em hora (`jobs/accountant-xml-worker.service.ts`).
- Candidatas: empresas com `accounting_email`, entre os dias 1 e 5, a partir das 06h no fuso da empresa (`fiscal/accountant-xml-delivery.service.ts:124-146`).
- Usa trava por empresa e mês (`:149-154`).

**Telas e permissões**
- `SCREENS` em `packages/permissions/src/screens.ts` é a tabela única de telas.
- As permissões são da conta inteira (`account_members.permissions`). O dono recebe todas (`backend/src/permissions/permission-resolver.ts:30-33`).
- `PERMISSION_DENIED_MESSAGE` fica em `packages/permissions/src/catalog.ts:2`.

**Migrações:** a última é `0072_accountant_xml_delivery`. Nenhum worktree tem a 0073.

## 3. Decisões

- **D1. Granularidade por empresa.** A empresa vem do `X-Company-Id`, e a tela `/config` usa `useCompanyFilter(..., 'single')`, como `XmlDeliveryPage.tsx:29`.
- **D2. Uma tabela `company_settings`, com linha opcional.**
  - Uma linha por empresa, criada só no primeiro PATCH (upsert). Sem linha, vale o padrão.
  - Não há backfill obrigatório. A única exceção é a migração do CRM (D4).
- **D3. A chave do CRM fica em `company_settings.crm_status_automation`, e não em `crm_settings`.** Motivos:
  - a tela `/config` passa a ter uma única fonte e uma única `version`, então o PATCH não precisa controlar duas versões;
  - as preferências que continuam nas telas de Agenda e Propostas (lembrete, conflito, etapa) não disputam a mesma versão com a tela de configurações.
  - **Rejeitada:** uma coluna em `crm_settings`, porque o PATCH de `/company-settings` teria que gravar duas tabelas com duas versões.
- **D4. Migração das duas flags antigas: regra E.**
  - `crm_status_automation = qualify_opportunity_on_meeting AND win_opportunity_on_proposal_conversion`.
  - Se a empresa tinha desligado qualquer uma das duas, a automação inteira fica desligada. Uma automação recusada nunca volta sozinha.
  - Para quem não mexeu (as duas ligadas, ou sem linha), nada muda.
  - As colunas antigas são removidas na mesma migração. Já há precedente nas migrações 0047, 0048 e 0071.
- **D5. O que a chave do CRM desliga.**
  - Desliga as três automações: reunião leva para QUALIFIED, confirmação do pedido da proposta leva para WON e cancelamento do pedido reverte para QUALIFIED.
  - Não desliga a mudança de **situação da proposta** (CONVERTED e ACCEPTED), que é o ciclo de vida da proposta. Também não desliga a etapa automática da proposta enviada (`proposalSentStageId`), que continua em Propostas.
  - A chave é lida no momento de cada ação, sem retrato.
- **D6. Destino das rotas do CRM.**
  - `PATCH /crm/meeting-settings` e `PATCH /crm/proposal-settings` **continuam existindo**, sem os campos de automação: `qualifyOpportunityOnMeeting` e `winOpportunityOnProposalConversion` saem dos esquemas strict.
  - Os dois `GET` deixam de devolver esses campos.
- **D7. Envio de XML.** A janela atual não muda (mês fechado, dias 1 a 5, a partir das 06h). Só entra a chave `accountantXmlAutoSend`, com padrão ligado. A chave vale apenas para o envio automático; o envio manual (site e Nero) não muda.
- **D8. Cancelar nota cancela venda.** Padrão desligado. Detalhes:
  - Vale para homologação e para produção.
  - A venda é cancelada (soft `CANCELED`) **mesmo com valor recebido**, depois de estornar todos os recebimentos que ainda não foram estornados.
  - O efeito só acontece depois de `REGISTERED`. Recusa ou resultado `UNKNOWN` não mexem na venda.
- **D9. Retrato da chave no pedido de cancelamento.**
  - O pedido envia `cancelSale`, que é o que o usuário viu na tela.
  - O servidor compara com a configuração atual. Se forem diferentes, devolve 409 e não cria o evento. Se forem iguais, grava `nfse_document_events.cancel_sale`.
  - O resultado do evento usa sempre o valor gravado, mesmo que a configuração mude depois.
- **D10. Abordagem A: outbox.**
  - `register()` grava `nfse.sale_cancel` no outbox na mesma transação em que registra o cancelamento.
  - O worker de NFS-e processa esse tópico numa transação própria. A ordem de travas é proposta, depois venda, depois contas a receber, depois negociação, depois o evento.
  - **Rejeitada:** fazer o efeito dentro de `register()`. Isso inverteria a ordem de travas usada pela emissão e pela substituição (empresa → venda → documento, em `nfse-document-actions.service.ts:137-141`), com risco de deadlock. E uma falha na venda desfaria o registro fiscal.
- **D11. Marcador de resultado no evento.**
  - Campos `nfse_document_events.sale_effect` e `sale_effect_at`.
  - O marcador garante a idempotência, fica para auditoria e é o dono do estado pendente.
- **D12. Efeito pendente conta como processo em andamento.**
  - Um evento `REGISTERED` com `cancel_sale` e sem `sale_effect` faz `saleFiscalState.inProgress` ser verdadeiro. Isso bloqueia edição, emissão e cancelamento da venda até o efeito terminar, e mantém a interface consultando o estado.
  - O job ignora o próprio evento nessa conta.
- **D13. Várias notas.**
  - A emissão sempre inclui todos os serviços da venda. Não existe seleção de itens. Uma venda só tem mais de uma nota quando os serviços caem em grupos fiscais diferentes (chave do grupo em `nfse-preview.service.ts:96`).
  - Cada nota é tratada sozinha: cancelar ou substituir uma nota não mexe nas outras.
  - Cancelar uma nota que **não** é a última ativa mantém a venda (`KEPT_ACTIVE_NOTES`) e **não estorna nada**. Recebimentos nunca são estornados parcialmente: ou a venda inteira é cancelada com todos os estornos, ou nada acontece.
  - A venda inteira só é cancelada quando não sobra nenhuma nota ativa e não há outro processo fiscal em andamento. Se ainda houver nota ativa ou processo em andamento, a venda é mantida e esse resultado é definitivo para aquele evento ("um processo fiscal por vez").
  - Serviços sem nota ativa só existem num caso raro: a nota de um grupo foi cancelada antes e não foi emitida de novo (`emitMode 'ISSUE'` em `nfse-issuance.service.ts:117`). Nesse caso, quando a última nota ativa é cancelada, a venda também é cancelada.
  - O aviso que o diálogo mostra (última nota ou não) é só informativo. Quem decide é o job (RF1.4), sob a trava da venda.
- **D14. Permissões por campo.** Reaproveitam as permissões que já existem, sem chave nova:

  | Campo | Permissões exigidas |
  |---|---|
  | `cancelSaleOnNfseCancel` | `sales.nfse_cancel`, `sales.delete` e `finance.reverse` |
  | `accountantXmlAutoSend` | `fiscal.xml_export` |
  | `crmStatusAutomation` | `agenda.settings` e `proposals.settings` |

  A tela `/config` é `ANY_MEMBER`: todos os membros veem as chaves, e quem não tem permissão as vê desabilitadas.
- **D15. Quem aparece como autor e quando a permissão é conferida.**
  - A permissão para cancelar a venda e estornar é conferida uma única vez, no pedido de cancelamento da NFS-e (D17). Esse pedido é o retrato da decisão.
  - No momento do efeito, **as permissões não são conferidas de novo**. A conferência que já existe antes do envio à SEFIN (`assertRequesterStillAllowed`, `nfse-event-processor.service.ts:60,120-123`) continua igual e confere só `sales.nfse_cancel`.
  - No histórico da venda, nos estornos e no CRM, o autor é quem pediu o cancelamento (`nfse_document_events.created_by_user_id`), porque `actor_user_id` é NOT NULL em `sale_status_history` e em `receivable_movements`. O motivo indica que foi automático.
- **D16. Estorno.** Usa o mecanismo que já existe (`SalesPaymentsService.reverseInTx`), com o motivo `NFS-e {número} cancelada`. A data do estorno é o dia em que o efeito é aplicado (ver P3).
- **D17. Permissão para cancelar a nota com a chave ligada.**
  - **Chave ligada.** Quem pede o cancelamento da NFS-e precisa de `sales.nfse_cancel` **e** de `sales.delete` **e** de `finance.reverse`.
  - **Vale para qualquer nota da venda**, mesmo que não seja a última ativa. Os motivos são dois:
    - a regra fica simples e previsível;
    - cancelamentos podem correr em paralelo: uma nota que não era a última pode virar a última quando o efeito for aplicado.
  - **Sem as permissões:**
    - o diálogo mostra o aviso e deixa o botão de envio desabilitado;
    - a API responde 403 `NFSE_CANCEL_SALE_PERMISSION_REQUIRED` e não grava nada.
  - **Chave desligada.** Basta `sales.nfse_cancel`, como hoje.
  - **Catálogo de permissões.** Não muda: `sales.nfse_cancel` não passa a depender de `sales.delete`. A exigência é condicional e fica num único ponto do serviço (`NfseDocumentActionsService.requestCancellation`).
  - **Mensagem (exceção aprovada pelo Pedro).** Este caso não usa `PERMISSION_DENIED_MESSAGE`. O texto fica numa constante única, `NFSE_CANCEL_SALE_PERMISSION_MESSAGE`, em `packages/permissions/src/catalog.ts`, exportada em `index.ts` e usada pelo backend e pelo frontend:
    `Você não tem permissão para excluir vendas. Com a opção "Cancelar nota cancela venda" ligada, cancelar esta nota também exclui a venda. Para cancelar só a nota, a opção precisa ser desmarcada em Configurações.`
  - **De onde o front tira as permissões.** Das permissões efetivas da sessão (`permissionView(companies.data, companyId).can`), seguindo o padrão do código. O servidor continua sendo quem decide.

## 4. Requisitos funcionais

### 4.1 Cancelar nota cancela venda (`cancelSaleOnNfseCancel`)

- **RF1.1.** Com a chave desligada, ou com `cancel_sale=false` no evento, o comportamento é o de hoje: a venda e o financeiro não mudam.
- **RF1.2.** O pedido de cancelamento da NFS-e passa a exigir `cancelSale: boolean` no corpo. Dentro da transação, depois de travar empresa, venda e documento, as verificações seguem esta ordem:
  1. Se `cancelSale` for diferente da configuração atual: 409 `SALE_CANCEL_SETTING_CHANGED`, nada é gravado.
  2. Se a configuração estiver ligada e quem pede não tiver `sales.delete` e `finance.reverse` (resolvidos com `resolveActor` na mesma transação): 403 `NFSE_CANCEL_SALE_PERMISSION_REQUIRED` com `NFSE_CANCEL_SALE_PERMISSION_MESSAGE`, nada é gravado. Vale para qualquer nota, seja ou não a última ativa (D17).
  3. Caso contrário, o evento é gravado com `cancel_sale = cancelSale`.

  `cancelSale` entra no `requestHash`. Uma repetição com a mesma chave devolve o evento já gravado, sem refazer essas verificações, porque ele foi autorizado quando foi criado.
- **RF1.3.** Quando o evento chega a `REGISTERED` (no envio ou na reconsulta) e `cancel_sale=true`, entra no outbox exatamente um job `nfse.sale_cancel` (`aggregateId` igual ao id do evento, payload `{ companyId, eventId }`).
- **RF1.4.** O job decide, sob a trava da venda, nesta ordem:
  1. O marcador `sale_effect` já está preenchido: termina sem fazer nada.
  2. Venda `CANCELED`: `SALE_ALREADY_CANCELED`.
  3. Venda diferente de `CONFIRMED`: `KEPT_NOT_CONFIRMED`.
  4. Outro processo fiscal em andamento, sem contar o próprio evento: `KEPT_IN_PROGRESS`.
  5. Ainda há nota ativa: `KEPT_ACTIVE_NOTES`. A venda e os recebimentos não mudam e nenhum estorno é feito (D13).
  6. Nenhum dos casos acima: estorna todos os recebimentos (`kind='RECEIPT'`) que ainda não têm estorno, cancela a venda e grava `SALE_CANCELED`.
- **RF1.5.** Cada estorno tem:
  - `reference` = `NFS-e {número} cancelada`;
  - `amount` igual ao do recebimento;
  - `effective_on` igual a hoje no fuso da empresa;
  - `created_by_user_id` igual a quem pediu o cancelamento;
  - `idempotency_key` aleatória.
- **RF1.6.** O cancelamento da venda grava:
  - `status='CANCELED'`, `canceled_at`, `version+1`;
  - `sale_status_history.reason` = `Cancelamento automático: NFS-e {número} cancelada.`;
  - a proposta de origem volta a `ACCEPTED`, com o mesmo motivo;
  - a negociação volta a QUALIFIED só se a automação do CRM estiver ligada e as regras atuais permitirem.
- **RF1.7.** Todo resultado grava `sale_effect` e `sale_effect_at`. Quando há `emission_id`, também grava `nfse_events`:
  - `SALE_AUTO_CANCELED`: `Venda #{pedido} cancelada automaticamente após o cancelamento da NFS-e {número}. {n} recebimento(s) estornado(s).` Com n=0, a segunda frase é `Nenhum recebimento a estornar.`
  - `SALE_AUTO_CANCEL_SKIPPED`, com uma destas mensagens:
    - `Venda #{pedido} mantida: ainda há NFS-e autorizada para ela.`
    - `Venda #{pedido} mantida: há outra solicitação fiscal em andamento para ela.`
    - `Venda #{pedido} mantida: ela não está confirmada.`
    - `Venda #{pedido} já estava cancelada.`
- **RF1.8.** Se o job falhar, ele é tentado de novo com espera crescente, limitada a 15 minutos, e nunca vai para `FAILED`. O `scanAlerts` registra `nfse_operator_alert` com a condição `SALE_EFFECT_STUCK` para efeitos pendentes há mais de 30 minutos depois de `processed_at`.

### 4.2 Envio automático de XML (`accountantXmlAutoSend`)

- **RF2.1.** Com a chave desligada, a empresa não entra na lista de candidatas e nenhuma linha `accountant_xml_deliveries` é criada, nem `EMPTY`.
- **RF2.2.** A chave é conferida de novo dentro da transação da trava (`processAutomatic`). Se estiver desligada, o resultado é `SKIPPED`.
- **RF2.3.** Se a chave for religada dentro da janela (dias 1 a 5), o mês anterior é enviado no próximo ciclo. Fora da janela, o mês não é enviado automaticamente, mas o envio manual continua disponível.
- **RF2.4.** O envio manual não depende da chave.

### 4.3 Automação dos status do CRM (`crmStatusAutomation`)

- **RF3.1.** Com a chave desligada:
  - `MeetingsService.createInTx` não leva a negociação para QUALIFIED (`opportunityQualified=false`);
  - `markProposalSaleConfirmedInTx` não leva para WON (`opportunityWon=false`);
  - `revertProposalConversionInTx` reverte a proposta, mas não mexe na negociação (`opportunityReverted=false`), mesmo que o ganho tenha sido automático.
- **RF3.2.** O Nero passa pelos mesmos serviços. O resumo da reunião ("passará para Qualificada") e o efeito do cancelamento seguem o resultado do serviço.
- **RF3.3.** As telas de Agenda e Propostas perdem o controle da automação e passam a ter o texto com link descrito em 11.3.

## 5. Modelo de dados e migração `0073_company_settings`

**Tabela `company_settings`**, em `backend/database/src/schema.ts`, ao lado de `crmSettings`:

| Coluna | Tipo |
|---|---|
| `company_id` | uuid, PK, FK `companies(id)` com ON DELETE RESTRICT |
| `cancel_sale_on_nfse_cancel` | boolean, NOT NULL, DEFAULT false |
| `accountant_xml_auto_send` | boolean, NOT NULL, DEFAULT true |
| `crm_status_automation` | boolean, NOT NULL, DEFAULT true |
| `version` | integer, NOT NULL, DEFAULT 1, `CHECK (version >= 1)` |
| `updated_by_user_id` | uuid, nulo permitido, FK `users(id)` com ON DELETE RESTRICT |
| `created_at`, `updated_at` | helper `timestamps` |

**Colunas novas em `nfse_document_events`:**
- `cancel_sale` boolean NOT NULL DEFAULT false;
- `sale_effect` varchar(32), nulo permitido;
- `sale_effect_at` timestamptz, nulo permitido;
- `CHECK (sale_effect IS NULL OR sale_effect IN ('SALE_CANCELED','SALE_ALREADY_CANCELED','KEPT_NOT_CONFIRMED','KEPT_IN_PROGRESS','KEPT_ACTIVE_NOTES'))`;
- `CHECK (sale_effect IS NULL OR cancel_sale)`;
- `CHECK ((sale_effect IS NULL) = (sale_effect_at IS NULL))`;
- índice parcial `nfse_document_events_sale_effect_pending_idx (company_id, processed_at) WHERE cancel_sale AND status='REGISTERED' AND sale_effect IS NULL`.

**Mudanças em `crm_settings`:** remove `qualify_opportunity_on_meeting` e `win_opportunity_on_proposal_conversion`.

**SQL:** gerado com `npm run db:generate -- --name company_settings` e acrescido do passo de dados, nesta ordem:
1. `CREATE TABLE company_settings`.
2. `INSERT INTO company_settings (company_id, crm_status_automation) SELECT company_id, false FROM crm_settings WHERE NOT (qualify_opportunity_on_meeting AND win_opportunity_on_proposal_conversion);`
3. `ALTER TABLE nfse_document_events` com as colunas, os checks e o índice.
4. `ALTER TABLE crm_settings DROP COLUMN qualify_opportunity_on_meeting, DROP COLUMN win_opportunity_on_proposal_conversion;`

**Compatibilidade:** os eventos que já existem ficam com `cancel_sale=false`, ou seja, os cancelamentos em andamento no deploy não cancelam venda. A API e o worker precisam subir juntos depois da migração.

**Reversão manual:** recriar as duas colunas de `crm_settings` com o valor de `company_settings.crm_status_automation` (com perda da distinção entre as duas flags), remover as colunas do evento e remover a tabela.

**Leitura única:** `backend/src/companies/company-settings.ts` exporta `COMPANY_SETTINGS_DEFAULTS` e `readCompanySettings(db, companyId)`, que devolve os padrões quando a linha não existe.
- O SQL do worker de XML usa `NOT EXISTS (SELECT 1 FROM company_settings s WHERE s.company_id = c.id AND NOT s.accountant_xml_auto_send)`. Com isso, linha ausente equivale ao padrão sem repetir o valor.
- **Se o trabalho do Nero XMLs criar uma migração antes, esta vira a próxima disponível.**

## 6. Contratos de API

A empresa vem do `X-Company-Id`, validado pelo guard atual.

### `GET /company-settings` (`@AnyMember`)

Resposta 200:
```json
{
  "companyId": "uuid",
  "version": 1,
  "settings": { "cancelSaleOnNfseCancel": false, "accountantXmlAutoSend": true, "crmStatusAutomation": true },
  "canEdit": { "cancelSaleOnNfseCancel": true, "accountantXmlAutoSend": true, "crmStatusAutomation": true },
  "context": { "accountingEmailConfigured": true }
}
```
- Sem linha no banco, a resposta traz `version: 1` e os padrões.
- `canEdit` é calculado pelo mesmo mapa de permissões usado no PATCH (`SETTING_PERMISSIONS`, em `company-settings.ts`).

### `PATCH /company-settings` (`@AnyMember`; permissão conferida por campo no serviço)

Corpo (Zod `strictObject`):
```json
{ "expectedVersion": 1, "cancelSaleOnNfseCancel": true }
```
- `expectedVersion`: inteiro maior que zero, obrigatório.
- Os três booleanos são opcionais, mas pelo menos um precisa vir.

Resposta 200: o mesmo corpo do GET, com os valores e a versão novos.

| Status | Código | Quando |
|---|---|---|
| 400 | `Dados inválidos` (formato do `parseInput`) | campo desconhecido, tipo errado ou nenhum campo |
| 403 | `PERMISSION_DENIED`, com `PERMISSION_DENIED_MESSAGE` | falta alguma permissão de algum campo enviado; nada é gravado |
| 409 | `COMPANY_SETTINGS_CHANGED` ("As configurações foram alteradas por outra pessoa. Recarregue e tente novamente.") | `expectedVersion` diferente da versão atual |

**Transação:**
1. `assertPolicy` com `{ kind: 'all', keys }` para cada campo enviado.
2. `INSERT ... ON CONFLICT DO NOTHING`.
3. `SELECT ... FOR UPDATE`.
4. Compara a versão.
5. Se nada mudou, devolve o valor atual sem incrementar a versão.
6. Grava os campos, `version+1`, `updated_by_user_id` e `updated_at`.

Depois do commit, registra o log `{ event: 'company_settings_updated', companyId, userId, changes: { campo: { before, after } } }`.

### `POST /fiscal/nfse/documents/:id/cancel` (contrato alterado)

- Corpo: `{ reasonCode, reasonText, cancelSale: boolean }`, com `cancelSale` obrigatório.
- Erros novos, na ordem de verificação:

  | Status | Código | Mensagem | Quando |
  |---|---|---|---|
  | 409 | `SALE_CANCEL_SETTING_CHANGED` | `A opção "Cancelar nota cancela venda" foi alterada. Revise o aviso e confirme novamente.` | `cancelSale` difere da configuração atual |
  | 403 | `NFSE_CANCEL_SALE_PERMISSION_REQUIRED` | `NFSE_CANCEL_SALE_PERMISSION_MESSAGE` (D17) | configuração ligada e falta `sales.delete` ou `finance.reverse`, para qualquer nota |

- O 403 sem `sales.nfse_cancel` continua sendo `PERMISSION_DENIED`, como hoje.
- A resposta (`publicEvent`) passa a incluir `cancelSale`, `saleEffect` e `saleEffectAt`.
- O único cliente é o frontend (`NfseActionForm.tsx:33`); o Nero não cancela nota.

### Rotas do CRM

- `PATCH /crm/meeting-settings` continua aceitando `{ expectedVersion, defaultReminderMinutes?, conflictPolicy? }`.
- `PATCH /crm/proposal-settings` continua aceitando `{ expectedVersion, proposalSentStageId? }`.
- Enviar um campo removido devolve 400.

## 7. Fluxos

**Cancelamento com efeito na venda**
1. O usuário abre "Cancelar NFS-e". O front lê:
   - `GET /company-settings`;
   - o estado fiscal da venda (`['nfse-state', companyId, saleId]`), para saber se esta é a última nota ativa;
   - as permissões da sessão (`permissionView`).

   Com isso, mostra o aviso de 11.2. Com a chave ligada e sem `sales.delete` ou `finance.reverse`, mostra o aviso de D17 e mantém o envio bloqueado.
2. `POST .../cancel` com `cancelSale`. A transação atual:
   - trava empresa → venda → documento;
   - lê `readCompanySettings` e compara com `cancelSale` (409 se forem diferentes);
   - com a chave ligada, confere `sales.delete` e `finance.reverse` de quem pede (403 `NFSE_CANCEL_SALE_PERMISSION_REQUIRED`);
   - cria o evento com `cancel_sale` e o outbox `nfse.event`.
3. O worker envia para a SEFIN. Em caso de recusa ou `UNKNOWN`, o fluxo para aqui, sem efeito na venda.
4. Em `register()`, na transação que já existe, o evento vira `REGISTERED` e o documento vira `CANCELLED`. Se `event.cancelSale` for verdadeiro, entra o outbox `nfse.sale_cancel`. Um `register()` repetido termina antes (`:145`) e não duplica nada.
5. O worker pega `nfse.sale_cancel` e chama `SaleNfseCancellationService.apply(companyId, eventId)`, que numa transação:
   1. carrega evento, documento e DPS da empresa, e confere `cancel_sale`, `REGISTERED` e `CANCELLED`. Se algo estiver fora do esperado, registra um aviso no log e termina;
   2. chama `salesService.lockSaleAndProposalInTx(tx, companyId, saleId)` (torna-se público), que trava proposta e venda;
   3. relê `sale_effect`. Se já estiver preenchido, termina;
   4. decide conforme RF1.4, usando `saleFiscalState(tx, companyId, saleId, { ignoreSaleEffectOf: eventId })`;
   5. para `SALE_CANCELED`: para cada recebimento sem estorno, ordenado por `recorded_at`, chama `paymentsService.reverseInTx(...)`. Depois chama `salesService.cancelInTx(tx, companyId, saleId, requesterId, sale.version, motivo)`, que agora encontra recebido igual a zero;
   6. faz `UPDATE nfse_document_events SET sale_effect, sale_effect_at WHERE id = ? AND sale_effect IS NULL RETURNING`. Se nenhuma linha voltar, lança erro e a transação inteira é desfeita;
   7. grava `nfse_events` conforme RF1.7.

   Depois do commit, registra o log `{ event: 'nfse_sale_auto_cancel', companyId, eventId, saleId, effect, reversedCount }`.
6. A interface (`NfseRowAction`) continua consultando enquanto `inProgress` for verdadeiro (D12). Quando o processo termina, invalida as consultas da venda e da lista de vendas.

**XML:** o tick seleciona as candidatas já filtradas pela chave. `processAutomatic` trava, confere a chave de novo e segue o fluxo atual.

**CRM:** cada serviço chama `readCompanySettings(tx, companyId)` dentro da transação que já tem e decide pela chave.

## 8. Concorrência e idempotência

| Situação | Garantia |
|---|---|
| A chave muda entre abrir o diálogo e confirmar o cancelamento | Eco de `cancelSale` com 409 (D9) |
| `register()` roda duas vezes (envio e reconsulta) | Evento travado e retorno antecipado quando já está `REGISTERED`; um só outbox |
| Job repetido ou republicado depois de 240 s | Marcador relido sob a trava da venda; `UPDATE ... WHERE sale_effect IS NULL`; `receivable_movements_one_reversal_uq` |
| Recebimento manual ao mesmo tempo que o job | `receiptInTx` trava a venda. Se o recebimento entrar antes, o job também o estorna. Se o job entrar antes, o recebimento é recusado ("Somente pedidos confirmados aceitam recebimentos") |
| Edição, emissão ou cancelamento manual enquanto o efeito está pendente | `inProgress` verdadeiro (D12) bloqueia com o `lockReason` atual |
| Duas notas da mesma venda canceladas ao mesmo tempo | Serializadas pela trava da venda. A primeira encontra a outra nota ativa ou em andamento e mantém a venda; a segunda cancela (se o retrato dela estiver ligado) |
| Dois PATCH ao mesmo tempo | `FOR UPDATE` mais `version`: um responde 200 e o outro 409 |
| Chave do XML desligada durante o tick | Conferida de novo dentro da trava (RF2.2) |

**Ordem de travas do job:** proposta → venda → contas a receber → negociação → evento. É compatível com `cancelInTx` (proposta → venda) e `reverseInTx` (venda → contas a receber).

## 9. Permissões

- **Tela:** `SCREENS.settings = { path: '/config', label: 'Configurações', group: null, menu: false, requires: 'ANY_MEMBER' }`. Também entra `configuracoes: 'settings'` em `destinations` (`support/support-blocks.ts:8-12`).
- **Campos:** conforme D14. O titular da conta tem tudo.
- **Pedido de cancelamento da NFS-e:**
  - com a chave desligada, exige só `sales.nfse_cancel`;
  - com a chave ligada, exige também `sales.delete` e `finance.reverse` para qualquer nota, seja ou não a última ativa (D17), conferidos só no pedido (D15);
  - o catálogo de permissões não muda.

## 10. Frontend

**Rota:** em `frontend/src/main.tsx`:
- `<Route path="/config" element={<SessionGate page="settings" />} />`;
- título `Configurações` (`:59`);
- render com `SettingsPage` carregado sob demanda (`lazy`).

**Sidebar** (`frontend/src/components/WorkspaceLayout.tsx:213-218` e `workspace-sidebar.css`):
- O rodapé vira flex em linha: `[Link do perfil, flex 1, min-width 0][Link da engrenagem]`.
- A engrenagem é um `<Link to="/config" className="workspace-settings-link" aria-label="Configurações" title="Configurações" aria-current={section === 'settings' ? 'page' : undefined} onClick={closeNavigation}>`, com o ícone `Settings` do lucide (18 px, `aria-hidden`).
- **Medidas e estados:** 36×36 px, raio de 6 px, cor `var(--muted)`. Hover: fundo `#f4f7f9` e cor `#176B87`. `aria-current`: cor `#176B87`. `:focus-visible`: contorno de 2 px em `#176B87`.
- **Menu recolhido:** o rodapé vira coluna e a engrenagem fica embaixo do avatar.
- **Onboarding (sem empresa):** a engrenagem não aparece.
- **Movimento:** só a mudança de cor no hover (paint pequeno), sem animação.

**Página** `frontend/src/features/settings/SettingsPage.tsx` e `settings.css`:
- `SettingsPage({ user })`: `WorkspaceLayout`, `useCompanyFilter(user.id, 'settings', companies.data, 'single')` e `<CompanyFilter mode="single">`. Renderiza `<SettingsForm key={companyId} companyId={companyId} />`.
- `SettingsForm`:
  - consulta `['company-settings', companyId]`;
  - uma única mutação para os três switches, e enquanto ela está pendente **todos ficam desabilitados**;
  - no sucesso, chama `setQueryData` com a resposta e mostra a notificação de sucesso no padrão de notificações do projeto (o mesmo da `XmlDeliveryPage`);
  - no 409, invalida a consulta e mostra o aviso;
  - os demais erros aparecem num `<p role="alert">`.
- `SettingSwitch` (componente local): `<label>` com `<input type="checkbox" role="switch">`, título e descrição ligados por `aria-describedby`. Quando não há permissão, o switch fica desabilitado e mostra `PERMISSION_DENIED_MESSAGE` abaixo.
- **Estado:**
  - dados do servidor só via TanStack Query;
  - o switch é controlado pelo valor do cache;
  - não há atualização otimista: o switch muda só depois da resposta, e o "salvando" aparece no próprio switch;
  - o estado da mutação vem de `isPending`.
- **Layout:** três cards (`<section aria-labelledby>`) com raio de 10 px e controles com raio de 6 px. Nada de botões em forma de pílula; o switch é arredondado como switch.
- **Switch compartilhado:** o estilo do controle sai de `customer-form.css:12-63` para `frontend/src/components/switch.css` (classe `.switch`). Os dois usos atuais (`CustomerForm.tsx:193`, `FinanceManualEntryDialog.tsx:42`) migram para ela, porque esta tela é a terceira ocorrência. O botão do switch anda com `transform: translateX`, com transição de 120 ms apenas dentro de `@media (prefers-reduced-motion: no-preference)`.
- **API** (`frontend/src/api/client.ts`):
  - tipo `CompanySettings`;
  - `api.companySettings(companyId)` e `api.updateCompanySettings(companyId, input)`;
  - `NfseCancelInput` (`api/nfse.types.ts:19`) ganha `cancelSale: boolean`;
  - `MeetingSettings` e `ProposalSettings` perdem os campos removidos.

**Outros ajustes no frontend**
- **`NfseActionForm.tsx:47-48`:**
  - **Consultas:**
    - `['company-settings', companyId]`;
    - `['nfse-state', companyId, saleId]`, a mesma consulta de `SaleActionsMenu.tsx:23` e `NfseRowAction.tsx:31`, refeita ao abrir o diálogo (`refetchOnMount: 'always'`);
    - `['companies']`, cache que já existe.
  - **Valores calculados no render:**
    - `isLastActive = activeDocuments.length === 1 && activeDocuments[0].id === document.id`;
    - `canCancelWithSale = access.can('sales.delete') && access.can('finance.reverse')`, com `permissionView(companies.data, companyId)`.
  - **Botão de envio desabilitado:**
    - enquanto as configurações ou o estado fiscal não chegam;
    - quando a chave está ligada e `canCancelWithSale` é falso, seja ou não a última nota. Nesse caso, o aviso de D17 aparece num `<p className="nfse-alert" role="alert">` ligado ao botão por `aria-describedby`.
  - **Texto informativo:** escolhido conforme 11.2. O resultado real é decidido pelo job.
  - **Envio:** manda `cancelSale`.
  - **409 `SALE_CANCEL_SETTING_CHANGED`:** refaz as consultas de configurações e de estado fiscal e mostra o erro no próprio diálogo, que continua aberto.
  - **403 `NFSE_CANCEL_SALE_PERMISSION_REQUIRED`:** mostra a mensagem recebida e invalida `['companies']`, para atualizar as permissões da sessão. O diálogo continua aberto.
- **`MeetingDialog.tsx:139`:** `reopensOpportunity` passa a usar `companySettings.data?.settings.crmStatusAutomation === true`.
- **`AgendaPage.tsx:231-235`:** remove o checkbox e o estado `qualify`.
- **`ProposalsPage.tsx:120-123/205`:** remove `winOnConvert`.
- **`XmlDeliveryPage.tsx`:** mostra a linha de status do envio automático (textos em 11.4).
- **`CompanyPage.tsx:233`:** nova dica (11.4).
- **`NfseRowAction.tsx:31-33`:** quando `inProgress` passa de verdadeiro para falso, invalida as consultas da venda e da lista de vendas.

**Performance:** a página tem três switches e é carregada sob demanda. Nada a medir além de um único render por resposta. O clique repetido é tratado pelo bloqueio durante o salvamento.

## 11. Textos e ajuda

### 11.1 Tela `/config`

- **Título:** `Configurações`
- **Subtítulo:** `Automações da empresa. Cada opção vale só para a empresa selecionada.`

**Card "Vendas e notas fiscais"**
- **Switch:** `Cancelar nota cancela venda`
- **Descrição:** `Quando a SEFIN confirmar o cancelamento da última NFS-e ativa de um pedido, o pedido é cancelado e os recebimentos dele são estornados com o motivo "NFS-e (número) cancelada". Vale para homologação e produção.`

**Card "Fiscal"**
- **Switch:** `Envio automático de XML ao contador`
- **Descrição:** `Todo mês, entre os dias 1 e 5, a partir das 6h, os XMLs das NFS-e de produção autorizadas no mês anterior são enviados ao e-mail da contabilidade. Mês sem notas não gera envio.`
- **Sem e-mail:** `Cadastre o e-mail da contabilidade em Empresa para o envio automático acontecer.`, com o link `Abrir Empresa` quando o usuário pode abrir a tela `company`.

**Card "CRM"**
- **Switch:** `Automação dos status do CRM`
- **Descrição:** `Agendar uma reunião leva a negociação Novo lead, Em contato, Perdido ou Desqualificado para Qualificado. Confirmar o pedido de uma proposta leva a negociação para Ganho. Se esse pedido for cancelado, a negociação volta para Qualificado quando o ganho foi automático.`

**Mensagens**
- **Sucesso:** `Configuração salva.`
- **Erro ao salvar:** `Não foi possível salvar a configuração. Tente novamente.`
- **409:** `As configurações foram alteradas por outra pessoa. Os valores atuais foram carregados.`
- **Erro ao carregar:** `Não foi possível carregar as configurações.`, com o botão `Tentar novamente`.
- **Carregando:** `Carregando configurações...`

### 11.2 Diálogo de cancelamento da NFS-e

O primeiro parágrafo é sempre a frase atual: `O cancelamento é enviado ao ambiente nacional e não pode ser desfeito.`

Depois dele:

- **Chave ligada e esta é a última nota ativa:** `Com a opção "Cancelar nota cancela venda" ligada, quando a SEFIN confirmar o cancelamento, a venda será cancelada e os recebimentos dela serão estornados.`
- **Chave ligada e ainda há outra nota ativa:** `A venda continua ativa porque ainda há outra NFS-e autorizada para ela. Ela só será cancelada quando a última nota for cancelada.`
- **Chave ligada e sem `sales.delete` ou `finance.reverse`, em qualquer um dos dois casos acima:** o texto do caso, mais o aviso com o botão desabilitado (D17): `Você não tem permissão para excluir vendas. Com a opção "Cancelar nota cancela venda" ligada, cancelar esta nota também exclui a venda. Para cancelar só a nota, a opção precisa ser desmarcada em Configurações.`
- **Chave desligada:** `A venda e o financeiro não são alterados.` (texto atual de `:48`).
- **Carregando configurações ou estado fiscal:** `Carregando...`, com o botão desabilitado.
- **Erro ao carregar:** `Não foi possível carregar as configurações da empresa.`, com o botão `Tentar novamente`.

### 11.3 Agenda (Preferências) e Propostas (Configurações)

- **Texto:** `A automação dos status do CRM é ajustada em Configurações.`
- **Link:** `Ajustar em Configurações` (para `/config`).

### 11.4 XML

- **Status com a chave ligada:** `Envio automático ligado: os XMLs do mês anterior são enviados entre os dias 1 e 5.`
- **Status com a chave desligada:** `Envio automático desligado.`
- Nos dois casos, link `Ajustar em Configurações`.
- **Dica de `CompanyPage.tsx:233`:** `Recebe os XMLs das notas. Com o envio automático ligado em Configurações, o mês anterior é enviado entre os dias 1 e 5.`
- **Comentário em `companies.schemas.ts`:** "envio manual e automático (dias 1 a 5)".

### 11.5 Ajuda (`backend/src/support/help/`)

- **`agenda.md:20`:** trocar "e se a negociação é qualificada ao agendar. Com essa opção ligada, agendar..." por "Com a **Automação dos status do CRM** ligada em **Configurações**, agendar...".
- **`crm.md:12`:** "Com a opção das propostas ligada" passa a "Com a **Automação dos status do CRM** ligada em **Configurações**".
- **`crm.md:28`:** "conforme as **Preferências** da Agenda" passa a "conforme a **Automação dos status do CRM**, em **Configurações**".
- **`propostas.md:22`:** "A negociação volta para **Qualificado** se" passa a "Com a **Automação dos status do CRM** ligada, a negociação volta para **Qualificado** se".
- **`cancelar-substituir-nfse.md:10`:** `- **Cancelar**: a nota é cancelada no ambiente nacional e **não pode ser desfeita**. Se a opção **Cancelar nota cancela venda** estiver ligada em **Configurações**, quando a última nota ativa do pedido for cancelada o pedido também é cancelado e os recebimentos dele são estornados. Com a opção desligada, a venda continua confirmada e o financeiro não muda. Depois do cancelamento, você pode emitir outra nota, se precisar.`
- **Novo `configuracoes.md`** (`id: configuracoes`, `titulo: Como ajustar as configurações da empresa`, `rota: configuracoes`, palavras-chave: configurações, automação, cancelar nota, cancelar venda, estorno, XML, contador, CRM). Seções:
  - **O que é:** "A tela **Configurações** fica na engrenagem ao lado do seu perfil, no canto inferior esquerdo. Cada opção vale para a empresa escolhida no filtro." Seguem os três itens, com as descrições de 11.1.
  - **Quem pode alterar:** as permissões de D14. Quem não tem permissão vê a opção desabilitada.

## 12. Arquivos

**Criar**
- `backend/src/companies/company-settings.ts`: padrões, leitura e mapa de permissões por campo.
- `backend/src/companies/company-settings.schemas.ts`: esquema Zod do PATCH.
- `backend/src/companies/company-settings.service.ts`: GET e PATCH.
- `backend/src/companies/company-settings.controller.ts`: as rotas.
- `backend/src/sales/sale-nfse-cancellation.service.ts`: aplica o efeito na venda.
- `backend/database/drizzle/0073_company_settings.sql`, com o meta.
- `backend/tests/company-settings.test.ts`.
- `backend/tests/nfse-sale-auto-cancel.test.ts`.
- `backend/src/support/help/configuracoes.md`.
- `frontend/src/features/settings/SettingsPage.tsx` e `settings.css`.
- `frontend/src/components/switch.css`.

**Modificar**
- **Banco:** `schema.ts`.
- **Companies:** `companies.module.ts` (controller e provider).
- **Sales:**
  - `sales.module.ts`: provider e export do serviço novo;
  - `sales.service.ts`: `lockSaleAndProposalInTx` passa a ser público; `cancelInTx` ganha o parâmetro opcional `options: { ignoreSaleEffectOf?: string } = {}`, repassado a `saleFiscalState`, para que o próprio job não seja barrado pelo efeito pendente do seu evento (D12). Os demais chamadores não mudam. (Lacuna encontrada ao escrever o Plan.)
- **Jobs:**
  - `worker.module.ts`: importa `SalesModule`;
  - `nfse-worker.service.ts`: tópico, despacho, espera com limite de 15 min e alerta `SALE_EFFECT_STUCK`.
- **Fiscal:**
  - `nfse.schemas.ts`;
  - `nfse-document-actions.service.ts`: eco de `cancelSale`, permissão condicional (D17), retrato e `publicEvent`;
  - `nfse-event-processor.service.ts`: outbox no `register()`;
  - `sale-fiscal-state.ts`: efeito pendente e a opção `ignoreSaleEffectOf`;
  - `accountant-xml-delivery.service.ts`: filtro e nova conferência.
- **CRM:** `crm/meetings.service.ts`, `meeting.schemas.ts`, `proposal-sale-link.ts`, `proposal.schemas.ts`.
- **Permissões e suporte:**
  - `packages/permissions/src/screens.ts`;
  - `packages/permissions/src/catalog.ts` e `index.ts`: a constante `NFSE_CANCEL_SALE_PERMISSION_MESSAGE`, sem mudar as dependências do catálogo;
  - `support/support-blocks.ts`.
- **Ajuda:** os arquivos listados em 11.5.
- **Frontend:** `main.tsx`, `WorkspaceLayout.tsx`, `workspace-sidebar.css`, `api/client.ts`, `api/nfse.types.ts`, `NfseActionForm.tsx`, `NfseRowAction.tsx`, `MeetingDialog.tsx`, `AgendaPage.tsx`, `ProposalsPage.tsx`, `XmlDeliveryPage.tsx` (está em trabalho no Nero XMLs; integrar com cuidado), `CompanyPage.tsx`, `CustomerForm.tsx`, `FinanceManualEntryDialog.tsx`, `customer-form.css`.
- **Testes existentes:**
  - `crm-status-automation.test.ts:172,372` e `nero-sales-concurrency.test.ts:49,63` passam a usar `CompanySettingsService`;
  - `accountant-xml-delivery.test.ts`;
  - `nfse-production.test.ts` e `nfse-fixtures.ts` passam a enviar `cancelSale`.

## 13. Riscos

| Risco | Mitigação |
|---|---|
| Estorno e cancelamento indevidos | Chave desligada por padrão, retrato com confirmação do que foi mostrado, efeito só depois de `REGISTERED`, marcador e testes de concorrência |
| Efeito pendente travando a venda | Retentativa sem `FAILED` e alerta `SALE_EFFECT_STUCK` |
| Deadlock | Transação própria com a ordem de travas atual (D10) |
| Mudança silenciosa no CRM de quem tinha desligado só uma das flags | Regra E (D4); confirmar em P2 |
| Estorno cair no mês atual do caixa | Comportamento atual do estorno; confirmar em P3 |
| Mês de XML perdido com a chave desligada durante a janela | Envio manual continua disponível; texto da tela deixa claro |
| Conflito com o trabalho do Nero XMLs (`XmlDeliveryPage`, `companies.*`, migração) | Arquivos novos separados; renumerar a migração se necessário |
| Permissões da sessão desatualizadas no front (o diálogo libera, a API recusa) | A API é quem decide (403 `NFSE_CANCEL_SALE_PERMISSION_REQUIRED`). O diálogo mostra a mensagem e invalida `['companies']` |
| O aviso de "última nota" fica desatualizado por um cancelamento ou emissão em paralelo | O aviso é informativo. O job decide sob a trava da venda (RF1.4), e a permissão é exigida para qualquer nota (D17) |

## 14. Testes (integração com banco real, ligados aos riscos)

**Configurações**
- **T1.** GET sem linha: padrões, `version 1` e `canEdit` corretos para o titular e para um membro sem permissões.
- **T2.** PATCH por campo: falta `finance.reverse` gera 403 sem gravar; com todas as permissões, responde 200, `version 2` e `updated_by`.
- **T3.** PATCH com versão antiga gera 409. Dois PATCH via `Promise.all` com a mesma versão: um 200 e um 409.
- **T4.** Campo desconhecido ou corpo vazio geram 400. `X-Company-Id` de outra conta gera 403.
- **T5.** Migração:
  - uma flag desligada → linha com `crm_status_automation=false`;
  - as duas ligadas → sem linha;
  - sem `crm_settings` → sem linha.

**CRM**
- **T6.** Com a chave desligada: reunião (site e Nero) não qualifica, confirmação não leva para WON e o cancelamento não reverte um ganho automático. A proposta continua passando por CONVERTED e ACCEPTED.
- **T7.** Com a chave ligada: a suíte atual de `crm-status-automation` continua passando.

**XML**
- **T8.** Chave desligada não gera linha. Religada no dia 3, o envio acontece. Desligada entre a seleção e a trava, o resultado é `SKIPPED`.

**Cancelamento da NFS-e e efeito na venda**
- **T9.** Pedido com `cancelSale` diferente gera 409 sem evento. Com valor igual, o evento grava o retrato. Repetir com a mesma chave devolve o mesmo evento.
- **T10.** `REGISTERED` com retrato ligado gera um único outbox, mesmo com reconsulta repetida. `REJECTED` e `UNKNOWN` não geram outbox nem mexem na venda.
- **T11.** Recebimentos parciais em duas parcelas, um deles já estornado:
  - só os que não tinham estorno são estornados, com `reference`, valor e `effective_on` corretos;
  - a venda fica `CANCELED`, com o histórico;
  - as contas a receber saem do Financeiro;
  - o relatório mostra as linhas de Estorno;
  - `nfse_events` registra o efeito e `sale_effect='SALE_CANCELED'`.
- **T12.**
  - Venda com duas notas e recebimentos: cancelar a primeira gera `KEPT_ACTIVE_NOTES`, sem nenhum estorno e com a venda `CONFIRMED`.
  - Cancelar depois a segunda cancela a venda e estorna todos os recebimentos.
  - Outro processo em andamento gera `KEPT_IN_PROGRESS`.
- **T13.** O job rodado duas vezes, e duas vezes em paralelo: um único conjunto de estornos e uma única linha de histórico.
- **T14.** Recebimento e job em paralelo: nunca sobra recebido líquido maior que zero numa venda `CANCELED`.
- **T15.** Venda de proposta: com a automação do CRM ligada e ganho automático, volta para QUALIFIED; com a automação desligada, não volta.
- **T16.** Efeito pendente: edição, emissão e cancelamento manual são recusados por `inProgress`; o job ignora o próprio evento.
- **T17.** Evento de homologação tem o mesmo comportamento.
- **T18.** Erro no job gera retentativa sem `FAILED`, e o alerta `SALE_EFFECT_STUCK` aparece depois de 30 minutos.
- **T19.** Permissão condicional (D17):
  - Chave ligada, usuário com `sales.nfse_cancel` e sem `sales.delete`: 403 `NFSE_CANCEL_SALE_PERMISSION_REQUIRED` com a mensagem exata, sem evento e sem outbox. Vale tanto para a última nota quanto para uma nota que não é a última.
  - O mesmo sem `finance.reverse`: também 403.
  - Com as três permissões: 200.
  - Chave desligada e só `sales.nfse_cancel`: 200.
  - Ordem dos erros: com `cancelSale` diferente e sem permissão, a resposta é o 409.
  - Depois que o evento foi criado, retirar `sales.delete` de quem pediu não impede o efeito.
  - O teste do catálogo de permissões confirma que `sales.nfse_cancel` continua sem depender de `sales.delete`.

**Frontend** (Playwright, se a suíte e2e cobrir; caso contrário, roteiro manual mais typecheck)
- `/config` somente leitura para um colaborador.
- O switch salva e o valor se mantém depois de recarregar a página.
- Clique duplo envia uma única requisição.
- 409 recarrega os valores.
- Engrenagem: teclado, `aria-current` e menu recolhido.
- O diálogo da NFS-e muda o texto conforme a chave, e o 409 mantém o diálogo aberto.
- Agenda e Propostas mostram o link.
- Com `reducedMotion: 'reduce'`, o switch não anima.
- Com a chave ligada, o diálogo mostra o texto de "última nota" ou de "outra nota ativa" conforme `activeDocuments`.
- Sem `sales.delete` ou `finance.reverse`, o aviso de D17 aparece e o botão fica desabilitado nos dois casos.

## 15. Critérios de aceite

1. A engrenagem aparece ao lado do perfil e leva para `/config`, com `aria-label` e `aria-current` corretos. Com o menu recolhido, fica embaixo do avatar.
2. `/config` mostra as três chaves da empresa selecionada, cada uma salvando na hora. Quem não tem permissão as vê desabilitadas, com `Você não tem permissão para realizar essa ação.`
3. Sem nenhuma alteração, o sistema se comporta exatamente como hoje (T7, T8, T10).
4. Com "Cancelar nota cancela venda" ligada, a confirmação da SEFIN para a última nota ativa cancela a venda e estorna todos os recebimentos que ainda não tinham estorno. Isso vale para os dois ambientes e para todos os caminhos de registro.
5. Recusa ou `UNKNOWN` nunca alteram a venda.
6. O efeito é idempotente e seguro sob concorrência (T13, T14, T16).
7. Com a chave de XML desligada, nenhum envio automático acontece; o manual continua funcionando.
8. Com a automação do CRM desligada, nenhuma das três mudanças de situação acontece, inclusive via Nero.
9. As rotas do CRM aceitam só os campos que restaram. Agenda e Propostas exibem o link para Configurações.
10. Todos os textos e ajudas da seção 11 estão atualizados.
11. Typecheck, lint e as suítes de backend, permissões e banco passam.
12. Com "Cancelar nota cancela venda" ligada, quem não tem `sales.delete` e `finance.reverse` não consegue cancelar nenhuma NFS-e da empresa, seja ou não a última da venda. O diálogo mostra o aviso de D17 com o envio bloqueado, e a API responde 403 `NFSE_CANCEL_SALE_PERMISSION_REQUIRED` sem gravar nada. Com a chave desligada, `sales.nfse_cancel` continua bastando.
13. Cancelar uma nota que não é a última ativa nunca altera a venda nem estorna recebimentos. Com a chave ligada, o diálogo informa se a venda será cancelada (última nota) ou continuará ativa (há outra nota autorizada).

## 16. ADR sugerido

- **Contexto:** o cancelamento fiscal é assíncrono e irreversível, e o efeito na venda envolve dinheiro.
- **Decisão:**
  - retrato da chave no pedido, com eco obrigatório;
  - efeito aplicado por um job do outbox, em transação própria, com marcador no evento;
  - efeito pendente bloqueia a venda.
- **Alternativas:**
  - efeito dentro de `register()` (deadlock e acoplamento fiscal);
  - leitura da chave no registro (surpresa para quem pediu).
- **Consequências:** consistência eventual de alguns segundos; a venda fica bloqueada até o efeito terminar; é preciso um dono para efeitos pendentes (retentativa e alerta).

## 17. Suposições

- Os testes de backend usam Postgres real, como as suítes de concorrência atuais.
- O deploy sobe a API e o worker juntos, depois da migração.
- O `assertPolicy` com `{ kind: 'all' }` devolve o código `PERMISSION_DENIED` (o padrão atual).

## 18. Pontos decididos pelo Pedro

- **P1. Decidido (mudou a proposta).** Com a chave ligada, quem pede o cancelamento de **qualquer** NFS-e precisa também de `sales.delete` e `finance.reverse`, seja ou não a última nota (pela simplicidade e pelo risco de cancelamentos em paralelo). O front bloqueia e a API recusa com `NFSE_CANCEL_SALE_PERMISSION_REQUIRED` e mensagem própria, uma exceção aprovada a `PERMISSION_DENIED_MESSAGE` (D17). As permissões não são conferidas de novo no efeito (D15).
- **P2. Confirmado.** Regra E: a chave única desliga as duas automações juntas, sem distinção. A empresa que tinha qualquer uma das flags antigas desligada fica com a automação desligada (D4).
- **P3. Confirmado.** A data do estorno é o dia do efeito (D16).
- **P4. Confirmado.** Um processo fiscal por vez: venda com outro processo fiscal em andamento é mantida, de forma definitiva para aquele evento (D13, RF1.4).
- **P5. Confirmado.** Cada nota é tratada sozinha. A venda inteira é cancelada, com o estorno de todos os recebimentos, só quando não sobra nota ativa. Cancelar uma nota que não é a última mantém a venda sem nenhum estorno, e nunca há estorno parcial (D13).

Não há pontos pendentes.

## 19. Fora do escopo

- Ferramenta do Nero para ler ou alterar as configurações. As regras já valem para as ações do Nero e do worker.
- Botão "aplicar a todas as empresas".
- Interface de reprocessamento manual de efeito travado: hoje existe só o alerta ao operador.
