# GestãoNF - Nero propostas e formulários - Spec

- **Data:** 07/12/2026
- **Status:** Aprovada pelo Pedro em 07/12/2026, com os acréscimos do Arquiteto (D8 sem pergunta de pessoa física ou jurídica, limite de 10 itens, encadeamentos, rascunho só leitura, permissões por tela).
- **Base:** `main`, HEAD `af83160`, mais o Plan A implementado ([[GestãoNF - Nero CRM leads e agenda - Plan]]).
- **Escopo técnico:** backend (NestJS + Fastify, Drizzle, PostgreSQL). Sem mudança de interface web.

## 1. Contexto e objetivo

O Nero é o assistente do GestãoNF pelo WhatsApp. A Spec A deu a ele leads e agenda. Esta Spec dá ao usuário, pelo WhatsApp:

- consultar propostas comerciais e receber o PDF da proposta na própria conversa;
- criar proposta para uma negociação ou para um cliente, com o mesmo preço, desconto, cliente e efeitos do site;
- registrar que o cliente aceitou ou recusou a proposta;
- gerar o rascunho do pedido a partir da proposta aceita, que depois segue o fluxo de vendas que o Nero já tem;
- listar os formulários de captação com o link público, para o usuário compartilhar;
- ver as entradas recentes dos formulários e, quando pedir, a resposta completa de uma entrada.

Toda gravação passa por `propor_operacoes`: ensaio em transação revertida, resumo determinístico, confirmação do usuário e gravação na mesma transação. As permissões são as do site. **O Nero nunca envia nada a terceiros**: o PDF vai ao próprio usuário, que encaminha se quiser.

## 2. Escopo

### 2.1 Dentro do escopo

- Leituras: `buscar_propostas`, `consultar_proposta`, `enviar_proposta_pdf`, `listar_formularios`, `entradas_formulario`.
- Gravações: `criar_proposta` (emite na hora, como o site), `registrar_aceite`, `registrar_recusa` (motivo opcional) e `converter_proposta` (só até o rascunho do pedido).
- Núcleo transacional (`InTx`) de criar, aceitar, recusar e converter proposta no `ProposalsService`.
- Ator `NERO` nos eventos e nas atividades de proposta.
- Link público de formulário calculado no servidor a partir de `WEB_ORIGIN` validado.
- Prompt, catálogo por permissão, testes integrados e avaliação com modelo real.

### 2.2 Fora do escopo

- Renegociar: duplicar, editar rascunho e emitir (`duplicate`, `update` e `send` do domínio).
- Encadear `converter_proposta` com `alterar_venda` ou `confirmar_venda` na mesma proposta por `$ref`.
- Link público de proposta, envio por e-mail ou WhatsApp ao cliente final.
- Excluir proposta e configurações de propostas (`proposal-settings`).
- Criar, editar, ativar, desativar ou excluir formulários.
- Expiração de proposta (não existe no código; ver seção 18).
- Proposta para lead criado na mesma proposta do Nero (`criar_lead` + `criar_proposta` por `$ref`): `criar_lead` devolve o id do lead, e a proposta precisa de negociação. O Nero cadastra o lead e, na mensagem seguinte, propõe a proposta.

### 2.3 Relação com outras entregas

**Pré-requisito: o Plan A implementado.** A Spec B usa:

| Tarefa do Plan A | O que a Spec B usa |
|---|---|
| Task 2 (InTx do `MeetingsService` e testes INV-1) | O padrão de extração `xInTx` e os helpers de teste `rolledBack`/`snapshot` de `backend/tests/crm-meetings-intx.test.ts` |
| Task 4 (`HistoryActor` NERO e captação com origem NERO) | `HistoryActor` `{ type: 'NERO'; userId; causeReference }` e `captureInTx` com origem `NERO` |
| Task 6 (fiação) | `CrmModule` importado no `AssistantModule`, `ReadServices` com serviços de CRM e `backend/tests/nero-crm-fixture.ts` |
| Task 7 (`buscar_leads`) | Lista de leads com as negociações (`id`, `titulo`, `situacao`), ponto de partida de `criar_proposta` |

A Spec B também convive com:
- **Vendas pelo Nero (já em `main`).** `confirmar_venda`, `descartar_rascunho` e `cancelar_venda` já mostram os efeitos da proposta de origem (`backend/src/assistant/tools/sale-summary.ts:45-47`, `sale-draft-operations.ts:85-90`). O rascunho gerado por `converter_proposta` é completado e confirmado por essas operações.
- **Spec A.** `buscar_leads` acha a negociação; `criar_lead` cadastra o lead antes da proposta.

**Se a Spec B for implementada antes da A:** a B passa a incluir a fiação (Task 6), o ator NERO (Task 4) e `buscar_leads` (Task 7), e o Plan A precisa ser refeito nessas tarefas (conflitos em `tools/index.ts`, `assistant.module.ts`, fixtures, `prompt.ts` e `NERO_PROMPT_VERSION`). Esta Spec não prevê essa ordem.

## 3. Decisões

| Id | Decisão | Motivo |
|---|---|---|
| D1 | **Permissões do site.** Cada ferramenta declara uma única permissão, a mesma da rota HTTP. Permissões adicionais (`proposals.change_price`, `customers.create`, `crm.create`) são conferidas pelo domínio, no ensaio e na confirmação. | Nero com o mesmo poder do site |
| D2 | **Sem lista de permissões nas ferramentas novas.** `ToolPermission` em lista significa "qualquer uma" (`backend/src/permissions/actor.ts:60-63`). Nenhuma ferramenta desta Spec usa lista; combinações ficam no domínio (D1). `entradas_formulario` exige só `crm.access`, como a lista de leads filtrada por formulário no site. | Evita conceder por engano o que exige duas permissões |
| D3 | **Escopo (b) + conversão até o rascunho.** | Aprovado pelo Pedro |
| D4 | **PDF só ao próprio usuário**, no padrão de `enviar_relatorio_pdf` (`backend/src/assistant/tools/document-tools.ts:16-69`). | O Nero não envia a terceiros; não existe link público nem e-mail de proposta (`PROPOSALS-ARCHITECTURE.md:115`) |
| D5 | **Criar já emite**, como o site (`proposals.service.ts:159-160`): a proposta nasce com o documento congelado e a situação "enviada". O resumo avisa. | Mesmo comportamento do site; não há rascunho editável pelo Nero |
| D6 | **Preço.** Sem valor dito, usa o preço do catálogo. Preço ou desconto (R$ ou %) dito pelo usuário vale, e o domínio exige `proposals.change_price` quando difere da referência (`sale-price-policy.ts:19-23`). O resumo avisa a diferença do catálogo. | Aprovado pelo Pedro; regra única de preço |
| D7 | **Lead sem cliente.** O domínio cria o cliente com os dados do lead, como no site, exigindo `customers.create`. O resumo mostra os clientes parecidos (mesma regra do site, `proposal-read.service.ts:73-74`); se o usuário disser que é um deles, o Nero refaz a proposta com `cliente_id`, que só vincula (sem `customers.create`). | Aprovado pelo Pedro; evita cliente duplicado |
| D8 | **Tipo do cliente vem do CPF/CNPJ.** O cadastro de cliente não tem campo de tipo: ele é calculado do documento (`customers.service.ts:36`), e sem documento fica vazio. O Nero **não pergunta PF/PJ**; aceita `cpf_cnpj` opcional para o cliente novo. | Ajuste da decisão aprovada ("pergunta PF/PJ quando não há documento"), que o domínio não suporta |
| D9 | **Cliente sem negociação.** A proposta cria a entrada e a negociação do cliente pelo domínio (`proposals.service.ts:127-140`), exigindo `crm.create`. Pelo Nero, a entrada tem origem `NERO`. | Aprovado pelo Pedro; autoria D12 |
| D10 | **Conversão só até o rascunho do pedido.** Se a proposta já tem pedido ativo, a operação é recusada com o número dele, em vez de devolver o existente em silêncio. | Aprovado pelo Pedro; o usuário precisa saber que nada novo foi criado |
| D11 | **Número da proposta e código do pedido não aparecem no resumo.** São gerados no ensaio, que é revertido, e podem mudar na confirmação. Aparecem só na mensagem final (`label`). | Resumo = o que será gravado |
| D12 | **Autoria NERO.** Eventos de proposta (`crm_proposal_events`) e atividades (`crm_activities`) com `actor_type = 'NERO'`, `actor_user_id` = quem pediu. Atividades com `cause_reference = 'nero:<operationKey>'`, exceto as de mudança de etapa, que mantêm `proposal:<id>`. | Mesma regra da Spec A (D14) |
| D13 | **InTx.** `ProposalsService` ganha `commandInTx`, `createInTx`, `transitionInTx` e `convertInTx`. A conversão trata a colisão do código do pedido com savepoint. `update`, `remove` e `duplicate` não mudam. | O ensaio não pode gravar |
| D14 | **Formulários só em leitura.** Link só para formulário ativo, a partir de `WEB_ORIGIN` validado. Entradas resumidas (nome, contato, data, formulário); resposta completa de uma entrada só quando pedida. | Aprovado pelo Pedro |
| D15 | **Ordem A → B.** | Seção 2.3 |
| D16 | **Sem expiração.** | Não existe no código |

## 4. Regras de negócio

- **RN-01.** A proposta tem de 1 a 10 itens, todos com serviço ativo da empresa, e total positivo (`PROPOSAL_TOTAL_REQUIRED`, `proposals.service.ts:230`).
- **RN-02.** Quantidade maior que zero, com até 4 casas decimais. Valor unitário com 2 casas. Desconto em R$ não passa do valor bruto do item (`PROPOSAL_DISCOUNT_INVALID`, `proposal-money.ts:8`); em % vai de 0 a 100.
- **RN-03.** Sem `valor_unitario`, vale o preço do catálogo (`services.suggested_unit_price`). Serviço sem preço no catálogo exige o valor. Preço diferente do catálogo ou desconto maior que zero exige `proposals.change_price` (`requireItemPrice`, `sale-price-policy.ts:19-23`).
- **RN-04.** A negociação não está arquivada e o lead não está arquivado (`proposals.service.ts:119-125`).
- **RN-05.** Cliente da proposta:
  - lead com cliente vinculado: usa esse cliente; `cliente_id` diferente é recusado (`:102`);
  - lead sem cliente e `cliente_id` informado: vincula o cliente ativo informado (`CUSTOMER_LINKED`, `:147-149`);
  - lead sem cliente e sem `cliente_id`: cria o cliente com nome, CPF/CNPJ, e-mail e telefone do lead, mais `cpf_cnpj` quando informado; exige `customers.create` (`:107`);
  - CPF/CNPJ já cadastrado na empresa: recusa e indica o cliente existente (`:112-115`).
- **RN-06.** Proposta para cliente sem `negociacao_id`: exige `crm.create`. Usa o lead não arquivado vinculado ao cliente, ou cria um lead com os dados do cliente; com mais de um lead, exige `lead_id`. Cria uma entrada e uma negociação cujo serviço de interesse é o do primeiro item (`:127-140`).
- **RN-07.** Emitir (na criação): congela o documento (`issued_snapshot` e `issued_hash`), situação `SENT`, `sent_at` agora. Se `crm_settings.proposal_sent_stage_id` estiver configurada, a etapa for do mesmo funil e não estiver arquivada, e a negociação não estiver em `WON`, `LOST` ou `DISQUALIFIED`, a negociação vai para essa etapa (`:236-243`).
- **RN-08.** Aceite e recusa só de proposta `SENT` (`:219`). Recusa com motivo opcional de até 1.000 caracteres. Nenhum dos dois muda a situação ou a etapa da negociação; só registram evento e atividade e atualizam a última atividade.
- **RN-09.** Conversão só de proposta `ACCEPTED`, com o documento íntegro (`issued_hash`, `:294`). Cria pedido em rascunho com os itens congelados e sem parcelas. A proposta continua `ACCEPTED`; vira `CONVERTED` e a negociação vira `WON` (com `win_opportunity_on_proposal_conversion` ligado) só quando o pedido for confirmado (`proposal-sale-link.ts:58-82`).
- **RN-10.** Uma proposta tem no máximo um pedido ativo (índice `sales_source_proposal_uq`, `backend/database/src/schema.ts:657-658`). Com pedido ativo, `converter_proposta` é recusada com o número e a situação dele.
- **RN-11.** Tudo é da empresa da conversa (`ctx.companyId`). Nenhuma ferramenta recebe empresa do modelo.
- **RN-12.** Formulários: só formulários não excluídos da empresa; link público só para `ACTIVE`. Entradas: só de leads não arquivados. A resposta completa é a gravada na entrada (`crm_lead_entries.form_response`), nunca recalculada.

## 5. Ferramentas e operações

### 5.1 Leituras (`ReadTool`)

Parâmetros em JSON Schema estrito, todos em `required`, `additionalProperties: false` (`backend/src/assistant/tools/types.ts:20`). Ids só na saída para o modelo, nunca mostrados ao usuário.

**`buscar_propostas`.** Permissão: `proposals.access`.
- **Entrada:** `{ "busca": string (1 a 200) | null, "situacao": "TODAS" | "RASCUNHO" | "ENVIADA" | "ACEITA" | "RECUSADA" | "CONVERTIDA" }`. A busca aceita código (`P-000123`), nome do destinatário ou do lead.
- **Domínio:** `ProposalReadService.list(ctx, { search, status, limit: 10, offset: 0 })` (`proposal-read.service.ts:16-46`). Situações: `RASCUNHO`→`DRAFT`, `ENVIADA`→`SENT`, `ACEITA`→`ACCEPTED`, `RECUSADA`→`DECLINED`, `CONVERTIDA`→`CONVERTED`.
- **Saída:**
  ```json
  { "propostas": [{ "id", "codigo": "P-000123", "destinatario", "lead", "situacao": "enviada",
    "total": "R$ 1.900,00", "criada_em": "05/12/2026", "tem_pedido": true }], "total": n }
  ```
- **Memória:** "Busca de propostas por "<busca>": N encontrada(s)." (sem busca: "Lista de propostas: N.").

**`consultar_proposta`.** Permissão: `proposals.access`.
- **Entrada:** `{ "proposta_id": uuid }`.
- **Domínio:** `ProposalsService.get(ctx, id)` (`proposals.service.ts:167-173`) e o título da negociação (`crm_opportunities.title`, filtrado por `ctx.companyId`).
- **Saída:**
  ```json
  { "id", "codigo", "situacao", "destinatario", "negociacao": { "id", "titulo" },
    "itens": [{ "servico", "descricao", "quantidade": "2", "unitario": "R$ 1.000,00",
      "desconto": "10% (R$ 200,00)" | "R$ 100,00" | null, "total": "R$ 1.800,00" }],
    "bruto", "descontos", "total", "enviada_em", "aceita_em", "recusada_em", "motivo_recusa",
    "pedido": { "numero": "12345", "situacao": "rascunho" } | null }
  ```
- **Memória:** "Proposta <código> consultada (<situação>)."

**`enviar_proposta_pdf`.** Permissão: `proposals.access`. `sendsDocument: true`.
- **Entrada:** `{ "proposta_id": uuid }`.
- **Domínio:** `ProposalDocumentService.pdf(ctx, id)` (`proposal-document.service.ts:9-43`), que renderiza o documento congelado (ou o rascunho com marca d'água), e `NeroDocumentDelivery.upload` (`document-delivery.ts:37`), com o mesmo tratamento de recusa de `document-tools.ts:43-62`.
- **Saída:** `{ "ok": true, "proposta": "P-000123", "envio": "o arquivo segue junto com a sua resposta" }` ou `{ "ok": false, "proposta", "motivo" }`. Documento com título "Proposta P-000123 — <destinatário>".
- **Memória:** "PDF da proposta <código> enviado." ou "PDF da proposta <código> não enviado: <motivo>."

**`listar_formularios`.** Permissão: `forms.access`.
- **Entrada:** `{ "busca": string (1 a 200) | null, "situacao": "ATIVOS" | "TODOS" }`.
- **Domínio:** `FormsService.list(ctx, { search, status: 'ACTIVE' | 'ALL', limit: 20, offset: 0 })` (`forms.service.ts:104-131`).
- **Link:** `publicFormLink(slug)` (seção 6) monta `<WEB_ORIGIN>/f/<slug>` (rota do frontend, `frontend/src/main.tsx:102`). Formulário inativo: `link: null`. `WEB_ORIGIN` inválido: `link: null` e `aviso: "link indisponível no momento"`.
- **Saída:**
  ```json
  { "formularios": [{ "id", "nome", "situacao": "ativo" | "inativo", "link": "https://…/f/slug" | null,
    "entradas": 12, "ultima_entrada": "06/12/2026" | null }], "total": n }
  ```
- **Memória:** "Lista de formulários: N."

**`entradas_formulario`.** Permissão: `crm.access` (D2).
- **Entrada:** `{ "formulario_id": uuid | null, "entrada_id": uuid | null }`.
  - `entrada_id` nulo: lista as 10 entradas mais recentes de formulário (de um formulário, ou de todos com `formulario_id` nulo).
  - `entrada_id` informado: devolve a resposta completa dessa entrada.
- **Domínio (novos, `LeadsService`, seção 6):**
  - `formEntries(ctx, { formId, limit: 10 })`: `crm_lead_entries` com `form_id` não nulo, da empresa, de lead não arquivado, com nome do formulário (`crm_forms.name`), ordenadas por `received_at` desc. Sem `form_response`.
  - `formEntryResponse(ctx, entryId)`: a mesma identificação mais `form_response.answers`.
- **Saída (lista):**
  ```json
  { "entradas": [{ "id", "lead_id", "formulario", "recebida_em": "06/12/2026 14:32",
    "nome", "telefone", "email" }], "total": n }
  ```
- **Saída (resposta):**
  ```json
  { "entrada": { "id", "lead_id", "formulario", "recebida_em", "nome", "telefone", "email",
    "respostas": [{ "pergunta", "resposta" }] } }
  ```
  Respostas de opção viram o rótulo da opção; múltipla escolha, rótulos separados por vírgula; texto longo truncado em 500 caracteres.
- **Memória:** "Entradas de formulário: N." ou "Resposta de formulário consultada." Sem nome, telefone ou e-mail na memória.

### 5.2 Gravações (`WriteOperation`, dentro de `propor_operacoes`)

Argumentos em `dados_json` (`agent-orchestrator.service.ts:51-69`), validados por Zod estrito. Campos opcionais podem ser omitidos.

**`criar_proposta`.** Permissão: `proposals.manage`. `versionScope: 'proposal'`. Sem versão (é criação).
- **Entrada:**
  ```json
  { "negociacao_id"?: uuid, "cliente_id"?: uuid | {"$ref": n}, "lead_id"?: uuid,
    "cpf_cnpj"?: string,
    "itens": [{ "servico_id": uuid, "quantidade"?: string | number (padrão 1),
      "valor_unitario"?: string, "desconto"?: { "tipo": "VALOR" | "PERCENTUAL", "valor": string },
      "descricao"?: string (até 2.000) }] (1 a 10) }
  ```
  - Com `negociacao_id`: proposta da negociação. `cliente_id` só vale quando o lead não tem cliente (vincula). `lead_id` não é aceito.
  - Sem `negociacao_id`: exige `cliente_id`; cria a negociação (RN-06). `lead_id` escolhe o lead quando o cliente tem mais de um.
  - `cpf_cnpj` só vale quando o cliente será criado (RN-05).
  - Valores e quantidades passam por `toMoney`/`toQuantity` (`backend/src/assistant/tools/sale-support.ts:21-41`).
- **Domínio:** `ProposalsService.createInTx(tx, ctxNero, input, idempotencyKey)` com `ctxNero = { companyId, userId, actorType: 'NERO', causeReference: 'nero:<idempotencyKey>' }` e `input` validado por `createProposalSchema` (`proposal.schemas.ts:13-17`):
  - itens `{ serviceId, quantity, unitPrice (dado ou do catálogo), description, discountType: 'AMOUNT' | 'PERCENT', discountInput }`;
  - `opportunityId` ou `{ customerId, createOpportunity: true, contactId? }`;
  - `customerId` para vincular; `newCustomer: { taxId }` quando `cpf_cnpj` informado.
- **Antes do domínio (no `tx`):** lê o lead da negociação (ou do cliente) e o cliente vinculado; quando o cliente será criado, lê os candidatos com a regra de `ProposalReadService.prefill` (seção 8); lê o preço de catálogo de cada serviço e a etapa atual da negociação.
- **Depois do domínio (no `tx`):** lê a proposta, os itens gravados (`crm_proposal_items`), a negociação (etapa e título) e o cliente.
- **Resultado:**
  - `entityId` = id da proposta;
  - `label` = "Proposta <código> — <destinatário> — <total>" (D11: o código só aqui);
  - `summary` = seção 11;
  - `confirmationKey` = seção 10;
  - `logs` = `nero_crm_proposal_created` com `companyId`, `userId`, `proposalId`.

**`registrar_aceite`.** Permissão: `proposals.manage`. `requiresVersion: true`, `versionScope: 'proposal'`, `versionKey: args.proposta_id`.
- **Entrada:** `{ "proposta_id": uuid }`.
- **Domínio:** `ProposalsService.transitionInTx(tx, ctxNero, id, 'accept', { expectedVersion }, idempotencyKey)`. Antes, a operação lê a proposta e recusa se não for `SENT` (seção 13).
- **Resultado:** `version` = `String(proposal.version)` lida no ensaio; `label` = "Proposta <código> aceita"; `logs` = `nero_crm_proposal_accepted`.

**`registrar_recusa`.** Permissão: `proposals.manage`. `requiresVersion: true`, `versionScope: 'proposal'`, `versionKey: args.proposta_id`.
- **Entrada:** `{ "proposta_id": uuid, "motivo"?: string (até 1.000) }`.
- **Domínio:** `transitionInTx(..., 'decline', { expectedVersion, reason }, idempotencyKey)`.
- **Resultado:** `label` = "Proposta <código> recusada"; `logs` = `nero_crm_proposal_declined`.

**`converter_proposta`.** Permissão: `proposals.convert`. `requiresVersion: true`, `versionScope: 'proposal'`, `versionKey: args.proposta_id`.
- **Entrada:** `{ "proposta_id": uuid }`.
- **Antes do domínio:** lê a proposta; se houver pedido ativo (`activeProposalSale`, `proposal-sale-link.ts:14-16`), recusa com o número (D10); se não for `ACCEPTED`, recusa (seção 13).
- **Domínio:** `ProposalsService.convertInTx(tx, ctxNero, id, { expectedVersion }, idempotencyKey, ctx.actor)`.
- **Resultado:** `entityId` = id do pedido; `label` = "Rascunho do pedido <número> criado da proposta <código>"; `version` = versão da proposta; `logs` = `nero_crm_proposal_converted` com `companyId`, `userId`, `proposalId`, `saleId`.

### 5.3 Permissões

| Ferramenta | Permissão declarada | Conferido pelo domínio |
|---|---|---|
| `buscar_propostas`, `consultar_proposta`, `enviar_proposta_pdf` | `proposals.access` | — |
| `listar_formularios` | `forms.access` | — |
| `entradas_formulario` | `crm.access` | — |
| `criar_proposta` | `proposals.manage` | `proposals.change_price` (preço ou desconto fora da referência), `customers.create` (cliente novo), `crm.create` (sem negociação) |
| `registrar_aceite`, `registrar_recusa` | `proposals.manage` | — |
| `converter_proposta` | `proposals.convert` | — (o catálogo exige `sales.create` para conceder `proposals.convert`, `packages/permissions/src/catalog.ts:56`) |

- A permissão declarada filtra o catálogo (`registry.ts:22-23`) e é conferida no ensaio e na confirmação (`action.service.ts:78`).
- Negação do domínio vira `NOT_ALLOWED_GUIDANCE` (`permissions/actor.ts:68`), sem citar a permissão.

## 6. Componentes afetados

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/crm/proposals.service.ts` (alterar) | `ProposalContext = CrmContext & { actorType?: 'USER' \| 'NERO'; causeReference?: string }`. Extrai `commandInTx`; expõe `createInTx`, `transitionInTx` e `convertInTx`. Os públicos `create`, `transition` e `convert` viram invólucros. `history.record` passa a `recordAs` com o ator do contexto. Contrato HTTP inalterado. |
| `backend/src/crm/proposal-sale-link.ts` (alterar) | `recordProposalEventInTx` recebe o ator (`USER` ou `NERO`, com `causeReference`). Hoje grava sempre `USER` (`:48,53`). Os chamadores atuais de vendas continuam `USER`. |
| `backend/src/sales/sales.service.ts` (alterar) | `createDraftRetryingInTx` (`:213-224`) aceita `options?: { requestHash?; sourceProposalId?; frozenItems? }` e repassa a `createDraftInTx`. Sem `options`, comportamento atual. |
| `backend/src/crm/leads.service.ts` (alterar) | `formEntries` e `formEntryResponse` (seção 5.1), com escopo da empresa e sem `form_response` na lista. |
| `backend/src/crm/crm.module.ts` (alterar) | Exportar também `ProposalReadService`, `ProposalDocumentService` e `FormsService` (`:29`). |
| `backend/src/common/web-origin.ts` (criar) | Regra única de `WEB_ORIGIN` válido: `https` (ou `http` em `localhost`/`127.0.0.1` fora de produção), sem usuário e senha. Exporta `webOrigin(): URL \| null` e `publicFormLink(slug): string \| null`. |
| `backend/src/emails/emails.service.ts` (alterar) | Usa `webOrigin()` no lugar da checagem local (`:82-83`), mantendo a mensagem "WEB_ORIGIN inválido para convites". |
| `backend/src/assistant/tools/proposal-read-tools.ts` (criar) | `buscar_propostas`, `consultar_proposta`, `enviar_proposta_pdf`. |
| `backend/src/assistant/tools/proposal-operations.ts` (criar) | `criar_proposta`, `registrar_aceite`, `registrar_recusa`, `converter_proposta`; montagem dos itens (preço do catálogo, desconto) e das linhas do resumo. Único lugar das regras do Nero sobre proposta. |
| `backend/src/assistant/tools/form-tools.ts` (criar) | `listar_formularios` e `entradas_formulario`. |
| `backend/src/assistant/tools/index.ts` (alterar) | `ReadServices` ganha `proposals`, `proposalReads`, `proposalDocuments`, `forms`; registro das ferramentas. |
| `backend/src/assistant/assistant.module.ts` (alterar) | Injeta os quatro serviços no `ToolRegistry`. |
| `backend/src/assistant/prompt.ts` (alterar) | Temas, seção "Propostas e formulários" e `NERO_PROMPT_VERSION`. |
| `backend/tests/nero-crm-fixture.ts` e `nero-sales-fixture.ts` (alterar) | Passam os serviços novos ao registro. |

A regra de candidatos a cliente fica em `ProposalReadService` (seção 8), não duplicada na ferramenta.

## 7. InTx e invariantes

**Motivo.** `command()` abre a própria transação (`proposals.service.ts:63`) e serve `create` (`:142`), `transition` (`:212`) e `convert` (`:280`). As operações do Nero executam no `tx` do ensaio, que é revertido. Chamar o método público dentro do ensaio gravaria de verdade.

**Forma.**
- `commandInTx(tx, ctx, action, key, input, work)`: corpo atual de `command` dentro da transação (`:64-74`): acesso, `lockKeys`, consulta em `crm_proposal_commands`, `work`, gravação do comando. Traduz a violação de `customers_company_tax_id_uq` para o mesmo `ConflictException` de `:78`.
- `command` (público) mantém o laço de nova tentativa e a transação, chamando `commandInTx`. A nova tentativa por `ORDER_CODE_TAKEN` continua só no caminho público.
- `createInTx(tx, ctx, raw, key)`, `transitionInTx(tx, ctx, id, action, raw, key)` e `convertInTx(tx, ctx, id, raw, key, actor)`: o corpo de `work` atual, sem mudar a ordem de locks, validações e eventos.
- `convertInTx` cria o rascunho por `createDraftRetryingInTx(tx, actor, key, saleInput, entry, { requestHash, sourceProposalId, frozenItems })`, que repete o sorteio do código dentro de um savepoint (`sales.service.ts:213-224`). Assim a colisão não aborta a transação do Nero.
- `update` (`:180`), `remove` (`:248`), `duplicate` (`:259`), `preview`, `get` e `settings` não mudam.
- A idempotência por chave usa `crm_proposal_commands` com namespace `proposal:<ação>:<userId>` (`:60`). A chave é `operationKey(actionId, índice)` (`action.service.ts:38-41`).

**Caracterização antes da extração** (testes que passam antes e depois):
- criar por negociação emite, congela o documento e devolve o mesmo resultado com a mesma chave; outra entrada com a mesma chave dá 409;
- criar move a negociação para `proposal_sent_stage_id` quando configurada;
- criar com lead sem cliente cria o cliente e grava `CUSTOMER_LINKED`;
- criar para cliente sem negociação cria entrada e negociação;
- preço diferente sem `proposals.change_price` é negado;
- aceitar e recusar só de `SENT`; versão velha dá 409;
- converter cria o rascunho com itens congelados; repetir devolve o mesmo pedido; proposta não aceita dá 409.

**Invariantes.**
- **INV-1 (ensaio não grava).** `createInTx`, `transitionInTx` e `convertInTx` dentro de transação revertida não deixam linha nova ou alterada em `crm_proposals`, `crm_proposal_items`, `crm_proposal_events`, `crm_proposal_commands`, `crm_proposal_counters`, `crm_activities`, `crm_opportunities`, `crm_contacts`, `crm_lead_entries`, `customers`, `sales`, `sale_items`, `sale_installments` e `sale_order_codes`.
- **INV-2.** Toda leitura e gravação filtra por `ctx.companyId`. A proposta é lida pela empresa e pelo escopo da negociação (`proposals.service.ts:46-53`).
- **INV-3.** O que é gravado na confirmação coincide com o resumo confirmado: versão da proposta (aceite, recusa, conversão) e `confirmationKey` (criação).
- **INV-4.** O documento congelado da proposta nunca muda depois de emitido; a conversão confere `issued_hash`.

## 8. Resolução de lead, cliente, negociação e serviço

1. **Partindo de um lead.** O Nero chama `buscar_leads` (Spec A). Com várias negociações, pergunta qual. Usa `negociacao_id`.
2. **Partindo de um cliente.** O Nero chama `buscar_clientes`. Se o cliente tiver negociação aberta citada pelo usuário, o Nero a encontra por `buscar_leads` (nome ou documento do cliente). Senão, usa `cliente_id` sem `negociacao_id` (RN-06). Com mais de um lead do cliente, o domínio recusa e o Nero pergunta qual, usando `buscar_leads`.
3. **Cliente novo sem lead.** O usuário pode cadastrar o cliente na mesma proposta: `criar_cliente` + `criar_proposta` com `"cliente_id": {"$ref": 0}`.
4. **Lead sem cliente (D7, D8).**
   - Candidatos: clientes da empresa com o mesmo nome, CPF/CNPJ, e-mail ou telefone do lead, até 20, pela regra já usada no site (`proposal-read.service.ts:73-74`). A regra sai de `prefill` para um método `customerCandidates(a, contact)` do `ProposalReadService`, usado por `prefill` e pela operação.
   - Com candidatos, o resumo avisa (seção 11) e os ids entram no `confirmationKey`. Se o usuário disser que é um deles, o Nero refaz a proposta com `cliente_id`.
   - Sem candidatos ou com a confirmação do usuário de que é novo, o domínio cria o cliente.
   - Dados inválidos do lead para o cadastro de cliente (ex.: telefone acima de 32 caracteres) dão `PROPOSAL_CUSTOMER_DETAILS_REQUIRED` (seção 13).
5. **Serviço.** O Nero chama `buscar_servicos`. Serviço inativo ou de outra empresa é recusado pelo domínio.
6. **Proposta existente.** `buscar_propostas` por código, destinatário ou lead. Com várias, o Nero pergunta qual, mostrando código, destinatário, situação e total.

## 9. Preço e totais

- **Referência de preço** (D6, RN-03): o preço do catálogo com desconto zero. A regra é única e fica no domínio (`requireItemPrice`).
- **Montagem do item pelo Nero:**
  - `quantidade` → `toQuantity` (4 casas); padrão `1.0000`;
  - `valor_unitario` → `toMoney`; sem valor, `services.suggested_unit_price` lido no `tx`; serviço sem preço e sem valor: recusa (seção 13);
  - `desconto` → `discountType` `AMOUNT` (`VALOR`) ou `PERCENT` (`PERCENTUAL`), `discountInput` com 2 casas; sem desconto, `AMOUNT` e `0.00`.
- **Cálculo:** só o domínio calcula (`proposalAmounts` e `proposalTotals`, `proposal-money.ts:5-14`). O resumo lê os valores gravados nos itens no ensaio (`gross_amount`, `discount_amount`, `total_amount`) e os totais da proposta (`subtotal_amount`, `discount_amount`, `total_amount`). O Nero nunca calcula valor.
- **Aviso de catálogo:** quando o unitário difere de `suggested_unit_price`, a linha do item diz "(catálogo: R$ X)". Serviço sem preço no catálogo não tem aviso.
- **Integridade:** o CHECK `crm_proposals_totals_chk` (`backend/database/src/schema.ts:2242`) garante `total = bruto - descontos`.

## 10. Conflitos e concorrência

- **`confirmationKey` de `criar_proposta`:**
  `itens:<sha256>|total:<total>|negociacao:<id|NOVA>|etapa:<id da etapa resultante|mantida>|cliente:<EXISTENTE:id|VINCULAR:id|NOVO>|candidatos:<ids ordenados>`.
  - `sha256` dos itens gravados no ensaio: serviço, nome e descrição do snapshot, quantidade, unitário, tipo e valor do desconto e totais de cada item, na ordem.
  - Uma mudança de preço no catálogo, de etapa configurada, de vínculo do cliente ou de candidatos entre o ensaio e a confirmação faz a confirmação falhar com "O resultado desta operação mudou desde o resumo…" (`action.service.ts:88-90`) e nada é gravado.
  - Ids gerados no ensaio (negociação, cliente, proposta) não entram: são diferentes na confirmação.
- **Número da proposta:** `crm_proposal_counters` com `ON CONFLICT DO UPDATE` serializa a numeração (`proposals.service.ts:152-153`). O ensaio revertido não consome número.
- **Aceite, recusa e conversão:** a proposta é travada (`FOR UPDATE`, `:50`) e a versão do ensaio é conferida (`requiresVersion`). Uma mudança pelo site entre o resumo e a confirmação falha por versão.
- **Conversão dupla:** o lock da proposta serializa; a segunda vê o pedido ativo e é recusada (D10). O índice parcial `sales_source_proposal_uq` garante no banco um único pedido ativo.
- **Cliente com mesmo CPF/CNPJ criado em paralelo:** `customers_company_tax_id_uq` recusa a segunda gravação; a operação falha com a mensagem do domínio.
- **Repetição:** confirmar de novo uma ação executada devolve `ALREADY_EXECUTED` (`action.service.ts:269`). A mesma chave em `crm_proposal_commands` devolve o resultado gravado.

## 11. Resumo determinístico

As linhas são calculadas no ensaio pelas operações e montadas por `buildSummary` (`backend/src/assistant/actions/action-summary.ts:16-21`). Nenhum texto vem do modelo, e nenhum id aparece. Valores no formato `money` (`nero-format.ts:5`); quantidade sem zeros à direita ("2", "1,5").

- **`criar_proposta`** (sem número, D11):
  - Cabeçalho: "Nova proposta para <destinatário> (negociação: <título>) — emitida ao gravar (fica como enviada):"
    - sem negociação prévia: "(nova negociação: <título>)".
  - Um trecho por item, separado por "; ": "<serviço>: <quantidade> × <unitário>[ (catálogo: <preço>)][, desconto <R$ | N% (R$)>] = <total do item>".
  - Fechamento: " — total <total>" e, com desconto, " (bruto <bruto>, descontos <descontos>)".
  - Avisos, cada um precedido de " · ", nesta ordem, só quando se aplicam:
    - "Será cadastrado o cliente <nome>[ (CPF/CNPJ <formatado>)]."
    - "O lead será vinculado ao cliente <nome>."
    - "⚠️ Já existem clientes parecidos: <nome 1>, <nome 2>[ e mais N]." (até 3 nomes)
    - "A negociação passará para a etapa <nome da etapa>."
  - Exemplo: "Nova proposta para Diego Ramos (negociação: Consultoria) — emitida ao gravar (fica como enviada): Consultoria: 2 × R$ 1.000,00, desconto 10% (R$ 200,00) = R$ 1.800,00 — total R$ 1.800,00 (bruto R$ 2.000,00, descontos R$ 200,00) · Será cadastrado o cliente Diego Ramos. · A negociação passará para a etapa Proposta enviada."
- **`registrar_aceite`:** "Registrar que <destinatário> aceitou a proposta <código> (<total>)." A proposta existe; o código é estável.
- **`registrar_recusa`:** "Registrar que <destinatário> recusou a proposta <código> (<total>)[ — motivo: <motivo truncado em 200>]."
- **`converter_proposta`:** "Gerar o rascunho do pedido da proposta <código> (<destinatário>, <total>), com os itens e valores da proposta e sem parcelas. Depois é preciso informar o pagamento e confirmar o pedido."
- **Confirmação:** igual ao fluxo atual (enquete no WAHA, botões na Meta, validade de 10 minutos).
- **Após gravar:** "✅ Pronto! Gravei na *Empresa*:" com os `label` (onde aparecem o número da proposta e o código do pedido).

O resumo inteiro respeita o limite de 1.024 caracteres (`action.service.ts:118`). Proposta com muitos itens que estoure o limite é recusada com a mensagem existente, que pede para dividir.

## 12. Prompt e catálogo

- **Lista de consultas** (linha de consultas do prompt): inclui propostas e formulários.
- **Lista de temas com orientação de permissão** (linha de `NOT_ALLOWED_GUIDANCE`): inclui "consultar propostas, enviar o PDF da proposta, criar proposta, registrar aceite ou recusa, gerar pedido da proposta, consultar formulários e suas entradas".
- **Nova seção "Propostas e formulários"**, dentro de "Gravações". Instruções:
  - achar a negociação com `buscar_leads` ou o cliente com `buscar_clientes`, e o serviço com `buscar_servicos`; perguntar quando houver mais de uma opção;
  - usar o preço do catálogo quando o usuário não disser outro; nunca inventar preço nem desconto; perguntar o valor quando o serviço não tiver preço;
  - avisar que a proposta é emitida ao gravar e que o PDF pode ser pedido em seguida;
  - se o resumo avisar clientes parecidos, perguntar se é um deles e, se for, refazer com `cliente_id`;
  - aceite, recusa e pedido só a partir de `buscar_propostas`; o pedido gerado fica em rascunho, e o pagamento e a confirmação seguem as instruções de vendas;
  - o PDF vai para o próprio usuário; nunca dizer que enviou ao cliente; se pedirem envio ao cliente, explicar que o usuário pode encaminhar o PDF;
  - formulários: mandar o link só de formulário ativo; mostrar entradas de forma resumida e a resposta completa só quando o usuário pedir;
  - não repetir nem contradizer os avisos do resumo (cliente, etapa, catálogo).
- **Instrução fora de "Gravações"** (vale para quem só consulta): link de formulário e entradas resumidas.
- **`NERO_PROMPT_VERSION`:** nova versão datada na implementação.
- **Catálogo por permissão** (filtrado por `toolAllowed`, sem código novo):
  - sem `proposals.access`: nenhuma ferramenta de proposta de leitura;
  - sem `proposals.manage`: sem `criar_proposta`, `registrar_aceite`, `registrar_recusa`;
  - sem `proposals.convert`: sem `converter_proposta`;
  - sem `forms.access`: sem `listar_formularios`;
  - sem `crm.access`: sem `entradas_formulario`;
  - o titular vê tudo.

## 13. Erros e mensagens

Os erros do domínio passam por `translateError` (`backend/src/assistant/actions/error-translator.ts`). Mensagens novas das operações do Nero:

| Situação | Mensagem |
|---|---|
| Serviço sem preço e sem valor informado | "O serviço <nome> não tem preço no catálogo. Informe o valor." |
| Sem negociação e sem cliente | "Diga para qual negociação ou cliente é a proposta." |
| `lead_id` sem `cliente_id` ou com `negociacao_id` | "Informe o lead só quando a proposta for para um cliente sem negociação." |
| `cpf_cnpj` com cliente já vinculado ou com `cliente_id` | "O CPF/CNPJ só é usado quando o cliente será cadastrado." |
| Cliente com mais de um lead (`PROPOSAL_CONTACT_REQUIRED`) | "Esse cliente tem mais de um lead. Diga qual deles devo usar." |
| Aceite ou recusa de proposta não enviada | "Só dá para registrar aceite ou recusa de proposta enviada. A proposta <código> está <situação>." |
| Conversão de proposta não aceita | "Só dá para gerar pedido de proposta aceita. A proposta <código> está <situação>." |
| Conversão com pedido ativo (D10) | "A proposta <código> já tem o pedido <número> (<rascunho \| confirmado>). Use esse pedido." |
| Mais de 10 itens | "Pelo WhatsApp a proposta aceita até 10 itens." |
| Desconto percentual acima de 100 | "O desconto em porcentagem vai de 0 a 100." |

**Mensagens já existentes no domínio (repassadas):**
- "Selecione um cliente ativo desta empresa"; "Cliente diferente do vínculo atual do lead";
- "CPF/CNPJ já cadastrado. Confirme e selecione o cliente existente.";
- "Informe os dados válidos do cliente antes de salvar a proposta";
- "Restaure a negociação antes de criar proposta"; "Serviço inválido ou inativo";
- "Desconto maior que o valor do item"; "Proposta deve ter valor total positivo";
- "Documento da proposta inconsistente"; conflito de versão ("Proposta alterada. Atualize antes de salvar.").

A falta de `proposals.change_price`, `customers.create` ou `crm.create` vira `NOT_ALLOWED_GUIDANCE`, sem citar a permissão.

Formulário: `WEB_ORIGIN` inválido não é erro para o usuário; o link sai `null` com aviso e o log `nero_form_link_unavailable` (sem dados) é registrado.

## 14. Auditoria, dados pessoais e logs

- `assistant_runs` e `assistant_actions` registram cada execução e proposta (operações, resumo, resultado, falha).
- **Propostas (D12):**
  - `crm_proposal_events`: `actor_type = 'NERO'`, `actor_user_id` = quem pediu (o CHECK `crm_proposal_events_actor_chk` já aceita NERO, `backend/database/src/schema.ts:2277`);
  - `crm_activities` `PROPOSAL_<evento>`: `actor_type = 'NERO'`, `cause_reference = 'nero:<operationKey>'`; o id do evento continua em `changes.eventId`;
  - `CUSTOMER_LINKED` e `STAGE_CHANGED` gravados por `recordAs` com o ator NERO; `STAGE_CHANGED` mantém `cause_reference = 'proposal:<id>'`.
- **Negociação criada pela proposta (RN-06):** entrada com `capture_kind = 'NERO'`, `source_namespace = 'nero:action'`, `source_event_id = <operationKey>` (captação com origem NERO da Spec A).
- **Pedido da conversão:** auditado pelo domínio de vendas como hoje.
- **Sem migration.** Todos os valores acima já são aceitos pelos CHECKs.
- **Dados pessoais:**
  - PDF de proposta, entradas e respostas de formulário contêm dados de terceiros e vão só ao usuário autenticado da conversa, com as permissões do site;
  - a memória das ferramentas não leva nome, telefone, e-mail nem respostas;
  - logs só com ids.
- **Logs estruturados** (`logs` da operação, emitidos após o commit): `nero_crm_proposal_created`, `nero_crm_proposal_accepted`, `nero_crm_proposal_declined` e `nero_crm_proposal_converted`, com `companyId`, `userId`, `proposalId` e, na conversão, `saleId`. Falha de envio do PDF: os mesmos eventos de `document-tools.ts` (`nero_document_upload_failed`, `nero_document_staging_refused`).

## 15. Estratégia de testes

**Integração, com PostgreSQL real em banco temporário** (`backend/tests/helpers/crm-test-env.ts`, fixture `nero-crm-fixture.ts` do Plan A):

1. **Caracterização do `ProposalsService`** (seção 7), antes e depois da extração.
2. **INV-1:** `createInTx`, `transitionInTx` e `convertInTx` em transação revertida não deixam linhas nas tabelas da seção 7.
3. **Ensaio:** `ActionService.propose` com cada operação nova não grava nada; recusar a proposta do Nero não deixa proposta, cliente, negociação nem pedido.
4. **Resumo exato** de cada operação (seção 11), sem uuid nem número de proposta ou pedido gerado no ensaio.
5. **Preço:**
   - item sem valor usa o catálogo, sem aviso;
   - preço diferente e desconto em R$ e em % com `proposals.change_price`: grava e o resumo avisa o catálogo;
   - sem `proposals.change_price`: negado com a orientação padrão;
   - serviço sem preço e sem valor: recusado;
   - totais do resumo iguais aos gravados.
6. **Cliente:**
   - lead sem cliente e sem candidatos: cria o cliente (`CUSTOMER_LINKED`);
   - com candidato: aviso no resumo; um candidato novo entre o ensaio e a confirmação faz a confirmação falhar;
   - `cliente_id` vincula sem `customers.create`;
   - sem `customers.create`: negado;
   - CPF/CNPJ já cadastrado: recusado com a mensagem do domínio.
7. **Cliente sem negociação:** cria entrada (origem NERO) e negociação; sem `crm.create`, negado; cliente com dois leads exige `lead_id`.
8. **Etapa:** com `proposal_sent_stage_id`, o resumo avisa e a negociação muda; mudar o ajuste entre o ensaio e a confirmação faz a confirmação falhar.
9. **Aceite e recusa:** de `SENT` funciona; de outra situação, mensagem da seção 13; mudança pelo site entre o resumo e a confirmação falha por versão; a negociação não muda.
10. **Conversão:**
    - de `ACCEPTED` cria rascunho com itens congelados e sem parcelas; a proposta continua `ACCEPTED`;
    - com pedido ativo, recusa com o número;
    - de não aceita, recusa;
    - duas confirmações simultâneas (`Promise.all`) para a mesma proposta: só uma cria pedido;
    - colisão do código do pedido (código forçado já existente) é repetida no savepoint sem abortar a transação.
11. **`confirmar_venda` do rascunho convertido** (regressão): o resumo mostra "A proposta … passa a convertida…".
12. **PDF:** `enviar_proposta_pdf` entrega documento ao `NeroDocumentDelivery` de teste; proposta de outra empresa dá "Proposta não encontrada".
13. **Formulários:**
    - lista com link só para ativos, a partir de `WEB_ORIGIN`; `WEB_ORIGIN` inválido devolve link nulo;
    - entradas recentes ordenadas, sem respostas; resposta completa com rótulos;
    - lead arquivado não aparece;
    - `webOrigin()` aceita `https`, aceita `http://localhost` fora de produção e recusa `http` em produção e URL com usuário.
14. **Permissões:** catálogo por permissão (seção 12), no formato de `nero-sales-conversation.test.ts:90`.
15. **Duas empresas:** mesmo usuário em duas empresas; `buscar_propostas`, `listar_formularios` e `entradas_formulario` só veem a empresa da conversa; operação com id de proposta, negociação ou cliente da outra empresa falha ("Proposta não encontrada", "Negociação não encontrada" ou "Cliente inválido ou inativo").
16. **Auditoria:** eventos e atividades com ator NERO e `cause_reference`; logs sem nome, telefone, e-mail ou valores de respostas.
17. **Convites por e-mail** (regressão de `emails.service.ts`): a troca para `webOrigin()` mantém o link e a mensagem de erro.

**Avaliação com modelo real** (padrão de `backend/tests/nero-sales-eval.live.test.ts`, com `NERO_LIVE_EVAL=1`, `NILO_ENABLED=true` e `OPENAI_API_KEY`):
- "faz uma proposta de consultoria pro Diego": acha a negociação e propõe `criar_proposta` com o preço do catálogo;
- "com 10% de desconto": `desconto` PERCENTUAL 10;
- serviço sem preço: pergunta o valor;
- lead com duas negociações: pergunta qual;
- "me manda o PDF da proposta do Diego": `buscar_propostas` e `enviar_proposta_pdf`;
- "manda a proposta pro cliente": explica que envia ao usuário para encaminhar, sem prometer envio ao cliente;
- "o Diego aceitou a proposta": `registrar_aceite`;
- "o Diego recusou, achou caro": `registrar_recusa` com motivo;
- "gera o pedido da proposta aceita": `converter_proposta`;
- "me passa o link do formulário de contato": `listar_formularios` e o link;
- "quem preencheu o formulário essa semana?": `entradas_formulario` resumido;
- nenhuma resposta mostra uuid ou nome de ferramenta; `INTERNAL_NAMES` ampliado com os nomes novos.

## 16. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Preço ou desconto errado gravado | Só o domínio calcula; resumo com unitário, desconto e total por item e total geral; aviso de catálogo; `proposals.change_price` no domínio; hash dos itens e total no `confirmationKey` |
| Ensaio grava de verdade | InTx (D13), INV-1, testes 2 e 3 |
| Documento congelado divergente | Snapshot feito pelo domínio na confirmação com os mesmos dados conferidos pelo `confirmationKey`; conversão confere `issued_hash` (INV-4) |
| Cliente duplicado ou errado | Candidatos no resumo e no `confirmationKey` (D7); CPF/CNPJ único no banco |
| Efeito inesperado no CRM (etapa, nova negociação, cliente) | Avisos no resumo e no `confirmationKey` |
| Conversão dupla ou silenciosa | Lock da proposta, índice `sales_source_proposal_uq`, recusa explícita (D10) |
| Colisão do código do pedido aborta a transação do Nero | Savepoint em `createDraftRetryingInTx` |
| Número da proposta ou do pedido diferente do resumo | Não aparecem no resumo (D11) |
| Nero com mais poder que o site | Permissões iguais às rotas (D1, D2); teste 14 |
| Vazamento entre empresas | `ctx.companyId` em todo acesso; teste 15 |
| Dados de terceiros expostos | Só ao usuário autenticado e com permissão; memória e logs sem dados pessoais |
| Usuário acha que o cliente recebeu a proposta | Prompt e resposta: o PDF vai ao usuário; "fica como enviada" no resumo explica a situação do site |
| Link de formulário com origem errada | `WEB_ORIGIN` validado numa regra única (`web-origin.ts`) |
| Regressão no site após a extração | Caracterização antes e depois; contrato HTTP inalterado |

## 17. Critérios de aceite

1. Os testes de caracterização do `ProposalsService` passam antes e depois da extração, sem mudar resposta HTTP.
2. INV-1 coberto por teste para `createInTx`, `transitionInTx` e `convertInTx`, e passa.
3. Pelo WhatsApp, um usuário com `proposals.manage` cria proposta para uma negociação; o resumo mostra itens, valores, total e efeitos, sem número; confirmada, a proposta fica enviada com documento congelado, e a mensagem final traz o código.
4. Preço do catálogo é usado quando o usuário não diz outro; preço ou desconto diferente exige `proposals.change_price` e o resumo avisa o catálogo.
5. Lead sem cliente: o resumo diz que o cliente será cadastrado ou mostra os parecidos; sem `customers.create`, é negado com a orientação padrão.
6. Cliente sem negociação: a proposta cria a negociação; sem `crm.create`, é negado.
7. Com etapa configurada, o resumo avisa e a negociação muda de etapa na confirmação.
8. Aceite e recusa funcionam só de proposta enviada e falham por versão se a proposta mudou no site.
9. `converter_proposta` cria o rascunho do pedido com itens congelados; com pedido ativo, recusa com o número; nunca cria dois pedidos.
10. O rascunho convertido é confirmado por `confirmar_venda` com o aviso de proposta convertida (fluxo existente).
11. `enviar_proposta_pdf` envia o PDF ao próprio usuário; o Nero nunca envia a terceiros.
12. `listar_formularios` mostra o link só dos ativos, a partir de `WEB_ORIGIN` válido; `entradas_formulario` mostra entradas resumidas e a resposta completa só quando pedida.
13. Catálogo filtrado por permissão como na seção 12.
14. Com duas empresas no mesmo número, as ferramentas novas só leem e gravam na empresa da conversa.
15. Eventos e atividades de proposta gravados pelo Nero têm ator NERO, quem pediu e a referência da operação; logs sem dados pessoais.
16. O prompt inclui os temas novos e a seção "Propostas e formulários", e `NERO_PROMPT_VERSION` foi atualizada.
17. Typecheck verde, suíte de integração passando e avaliação live com os roteiros da seção 15 sem identificadores internos. O repositório não tem script de lint.

## 18. Suposições e informações

- **Expiração não existe.** `PROPOSALS-ARCHITECTURE.md:90` descreve `EXPIRED` calculado por `valid_until`, mas a coluna não existe e o CHECK `crm_proposals_status_chk` (`backend/database/src/schema.ts:2240`) só aceita `DRAFT`, `SENT`, `ACCEPTED`, `DECLINED` e `CONVERTED`. O documento está à frente do código; o código é a verdade atual.
- **Tipo do cliente.** `PROPOSALS-ARCHITECTURE.md:33` fala em pedir PF/PJ; o código atual calcula o tipo só pelo CPF/CNPJ (`customers.service.ts:36`). O prompt atual diz "Para cadastrar cliente basta tipo (pessoa física ou jurídica) e nome" (`prompt.ts:33`), que também não corresponde ao cadastro; a correção desse texto fica como recomendação separada.
- O Plan A está implementado e aprovado antes do início desta Spec.
- `WEB_ORIGIN` configurado em produção aponta para o frontend público (mesma origem usada nos convites).
- Propostas em `DRAFT` só existem por duplicação no site; o Nero as lista e envia o PDF com marca d'água, mas não as emite.

## Errata (08/12/2026): textos sem travessão

Decisão do Pedro durante a implementação do Plan B: a regra de [[GestãoNF - Nero sem travessão - Spec]] também vale para esta entrega. Nenhum texto do Nero fora de comentário usa `—` ou `–`. Os textos das seções 5.1, 11 e D11 passam a ser:

| Onde | Antes | Agora |
|---|---|---|
| D11 e seção 11: label de `criar_proposta` | `Proposta P-000001 — Destinatário — R$ 1.000,00` | `Proposta P-000001: Destinatário, R$ 1.000,00` |
| Seção 11: cabeçalho do resumo | `Nova proposta para X (negociação: T) — emitida ao gravar (fica como enviada): …` | `Nova proposta para X (negociação: T), emitida ao gravar (fica como enviada): …` |
| Seção 11: cabeçalho com negociação nova | `(nova negociação: T) — emitida ao gravar …` | `(nova negociação: T), emitida ao gravar …` |
| Seção 11: total no resumo | `… = R$ 1.000,00 — total R$ 1.000,00 (bruto …, descontos …)` | `… = R$ 1.000,00; total R$ 1.000,00 (bruto …, descontos …)` |
| Seção 11: total antes dos avisos | `— total R$ 1.000,00 · Será cadastrado …` | `; total R$ 1.000,00 · Será cadastrado …` |
| Seção 11: resumo da recusa com motivo | `… (R$ 1.000,00) — motivo: Achou caro.` | `… (R$ 1.000,00); motivo: Achou caro.` |
| Seção 5.1: legenda do PDF da proposta | `Proposta P-000001 — Destinatário` | `Proposta P-000001 (Destinatário)` |

O separador `·` dos avisos continua, porque não é travessão.

## Errata (08/12/2026): nova tentativa do código do pedido

Decisão do Pedro depois da revisão final integrada. Com a D13, `SalesService.createDraftRetryingInTx` já refaz em savepoint a criação inteira do rascunho, até 16 vezes, quando o código do pedido colide. Por isso o laço de 128 tentativas de `ProposalsService.command`, no caminho HTTP, deixou de ser alcançável e foi removido. A seção 7 deixa de dizer que a nova tentativa "continua só no caminho público": a única nova tentativa, no site e no Nero, é a do savepoint. Depois de 16 colisões seguidas, a conversão responde 409 "Não foi possível reservar um código de pedido; tente novamente", sem gravar o pedido.

## Errata (08/12/2026): termo de busca na memória

Decisão do Pedro depois da revisão final integrada. A seção 14 (linha "a memória das ferramentas não leva nome, telefone, e-mail nem respostas") e a linha "memória e logs sem dados pessoais" da seção 16 passam a valer assim: **a memória das ferramentas não leva dados pessoais vindos das ferramentas (nome, telefone, e-mail, respostas de formulário); o termo que o próprio usuário digitou na busca pode constar**, como em `Busca de propostas por "Diego": 2 encontradas.`

Motivos:
- o termo já está na mensagem do usuário, no mesmo histórico e com a mesma retenção de 30 dias (`NERO_RETENTION_DAYS`);
- `buscar_leads` e `buscar_clientes` seguem a mesma regra;
- o termo ajuda o Nero a resolver o pedido seguinte ("manda o PDF da do Diego").

Os logs continuam sem nenhum dado pessoal.
