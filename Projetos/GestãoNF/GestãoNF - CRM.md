---
projeto: "[[GestãoNF]]"
atualizado: 2026-11-29
---

# CRM

Cuida do período antes da venda: lead → negociação → reunião → proposta → pedido. Fontes: `backend/src/crm/README.md`, `MEETINGS-*.md`, `PROPOSALS-*.md`, `ArquivosMD/crm-00x-*.md` e `ArquivosMD/adr-008-crm-leads-captacao-oportunidades.md`.

## Telas

| Rota | Tela |
|---|---|
| `/crm` | Leads e oportunidades (lista e modais de lead e negociação) |
| `/agenda` | Agenda de reuniões |
| `/propostas` | Propostas comerciais |

## Conceitos e tabelas

| Conceito | Tabela | Observação |
|---|---|---|
| Contato (lead) | `crm_contacts` | Separado de Clientes; vínculo opcional e explícito com `customers` |
| Entrada/captação | `crm_lead_entries` | Cada manifestação de interesse, com origem e UTMs preservados. Tipos: `MANUAL`, `FORM`, `META_ADS`, `GOOGLE_ADS`, `IMPORT`, `NERO`, `API` (no schema; só a captação manual está ligada a uma interface) |
| Negociação (card) | `crm_opportunities` | Status próprio, coluna do funil, valor estimado, previsão de fechamento, responsável |
| Funil e colunas | `crm_pipelines`, `crm_pipeline_stages` | Ver "Funil" abaixo |
| Histórico | `crm_activities` | Notas e eventos (criação, atribuição, mudança de coluna/status, reuniões, propostas) |
| Configurações | `crm_settings` | Automações por empresa |

Status da negociação: `NEW`, `CONTACTING`, `QUALIFIED`, `DISQUALIFIED`, `LOST`, `WON`. Perda e desqualificação aceitam motivo; `WON`, `LOST` e `DISQUALIFIED` gravam data de encerramento.

## Captação de lead

- `POST /crm/leads` cria contato, entrada, card `NEW` na primeira coluna e histórico **na mesma transação**, com `Idempotency-Key`.
- Só o nome é obrigatório. Telefone incompleto é aceito; CPF/CNPJ informado é validado.
- Sugestão de duplicados por documento, e-mail ou telefone (`/crm/leads/duplicate-candidates`), sem mescla automática.
- Nova manifestação de um contato existente gera nova entrada e novo card.
- Arquivar contato exige tratar ou arquivar as negociações abertas. Não há exclusão física.

## Funil

- O funil padrão "Funil comercial" é criado na primeira captação, com **uma única coluna, "Novo lead"**.
- A API só lê funis (`GET /crm/pipelines`) e move cards entre colunas existentes. **Não há rotas para criar, renomear ou reordenar colunas ou funis.** O Kanban configurável do contexto mestre (Novo lead, Contato, Reunião, Proposta, Negociação, Ganho, Perdido) ainda não está implementado.
- Coluna e status são independentes: mover o card não muda o status.

## Agenda de reuniões

- Reunião ligada a um contato e, opcionalmente, a uma negociação. Presencial ou online, com local ou link, responsável, participantes (contato, usuário ou externo), fuso.
- Estados: `SCHEDULED`, `COMPLETED`, `CANCELED`, `NO_SHOW`; reabrir e reagendar com histórico (`crm_meeting_events`).
- Verificação de conflito de horário (`conflictPolicy`: `WARN` ou `ALLOW`).
- Lembretes **somente dentro do sistema** (canal `IN_APP`), gerados por worker a cada 15 s; padrão de 30 min antes.
- Automação: criar reunião em negociação `NEW`/`CONTACTING` muda para `QUALIFIED` (`qualifyOpportunityOnMeeting`, padrão ligado).
- Integração com Google Calendar ou envio de convite: não implementado.

## Propostas comerciais

- Numeração por empresa (`P-000001`), itens de serviço com desconto em valor ou percentual, condições de pagamento, validade, termos.
- Estados: `DRAFT` → `SENT` → `ACCEPTED`/`DECLINED` → `CONVERTED`. `EXPIRED` é calculado (enviada com validade vencida no fuso da empresa).
- Ao salvar a primeira proposta de um lead sem cliente, o **cliente é criado e vinculado na mesma transação**.
- "Enviar" congela o documento (snapshot + hash) e registra o envio feito pelo usuário. O sistema **não envia** a proposta por e-mail ou WhatsApp: o usuário baixa o PDF e compartilha.
- Renegociar = duplicar a proposta (a anterior fica preservada).
- Automação ao registrar envio: mover o card para a coluna configurada (`proposalSentStageId`), se a negociação não estiver encerrada.
- PDF gerado com PDFKit a partir do snapshot.

## Conversão em pedido (regra importante)

`POST /crm/proposals/:id/convert`, só para proposta `ACCEPTED`:

1. Cria **um pedido rascunho** no Portal de Serviços com os itens congelados da proposta (`SalesService.createDraftInTx`). Pedido único por proposta: repetir o comando devolve o mesmo pedido.
2. Marca a proposta como `CONVERTED`.
3. Se `winOpportunityOnProposalConversion` estiver ligada (padrão), muda a negociação para **`WON`** e registra no histórico com a causa `proposal:<id>`.
4. Devolve o link para revisar o pedido (`/portal-de-servicos?editar=<id>&empresa=<id>`), onde o usuário completa data, OS e pagamentos. Só a confirmação do pedido gera contas a receber.

A mudança automática **não impede** a alteração manual: quem tem acesso à negociação pode mudar o status depois. Aceitar ou recusar a proposta não altera o status da negociação. As configurações são alteradas só por gestores (OWNER, ADMIN, MANAGER).

## Permissões

- O acesso ao CRM vem das **permissões marcadas para cada usuário** (catálogo em `packages/permissions`), não do papel. O papel (OWNER, ADMIN, MANAGER, COLLABORATOR) é só uma classificação dentro do sistema; o titular recebe todas as permissões automaticamente.
- O escopo dos dados é a **empresa**: quem tem acesso ao CRM vê os contatos, negociações e reuniões da empresa inteira (`crm-policy.service.ts`, `contactScope`/`opportunityScope` filtram só por `companyId`). Não há restrição por responsável.

## Não implementado (planejado)

Tarefas (`crm_tasks` aparece só no planejamento), gestão de funis e colunas, formulários públicos de captação, importação de leads, Meta Lead Ads e Google Ads, envio automático de propostas, ferramentas de CRM no Nero, indicadores dedicados além dos relatórios.
