# GestãoNF - Status automáticos do CRM - Spec

- **Situação:** aprovada por Pedro em 2026-11-29 (inclui a RN-14 como está)
- **Data:** 2026-11-29
- **Projeto:** [[GestãoNF]] · nota relacionada: [[GestãoNF - CRM]]
- **Base de código:** commit e6f64bf ("Feat: Serviços em rascunho")
- **Escopo:** backend (módulos `crm` e `sales`), com um ajuste pequeno de interface (modal de reunião e texto das preferências da Agenda) e a documentação.
- **Criticidade:** moderada. Envolve concorrência entre a confirmação e o cancelamento de pedidos e a integridade do status comercial. Não há migração de schema.

## 1. Objetivo

Definir as automações da situação comercial da negociação (`crm_opportunities.commercial_status`):
- todo lead novo entra como NEW;
- agendar uma reunião qualifica a negociação, inclusive reabrindo uma negociação perdida ou desqualificada, mas nunca uma ganha;
- a negociação passa a ganha somente quando o pedido originado de uma proposta é confirmado;
- cancelar esse pedido desfaz o ganho automático, voltando a negociação para Qualificado, somente quando nenhum outro pedido de proposta da mesma negociação continua confirmado.

## 2. Contexto do sistema existente

| Tema | Hoje (código em e6f64bf) | Depois desta Spec |
|---|---|---|
| Lead novo | Existe um único INSERT de negociação (`lead-capture.service.ts:88-92`), sem status, que usa o default `'NEW'` do banco (`schema.ts:1725`). Atividade `OPPORTUNITY_CREATED {status:'NEW'}` (`:94`). Todas as origens passam por `captureInTx`, inclusive a proposta para cliente sem lead (`proposals.service.ts:136-137`). | Sem mudança. Vira invariante RN-1. |
| CONTACTING | Não há automação. | Sem mudança (RN-2). |
| Reunião | Só no `create` (`meetings.service.ts:113-128`): NEW/CONTACTING → QUALIFIED quando `qualifyOpportunityOnMeeting` está ligado. O UPDATE grava só `commercialStatus`. A atividade grava só `commercialStatus`. | NEW, CONTACTING, LOST e DISQUALIFIED → QUALIFIED, limpando a data de encerramento e o motivo e registrando os valores anteriores. WON e QUALIFIED não mudam (RN-3 a RN-7). |
| Conversão de proposta | Só cria o pedido em rascunho. A proposta continua ACCEPTED. Atividade `PROPOSAL_SALE_DRAFT_CREATED` (`proposals.service.ts:280-302`). Não marca WON. | Sem mudança (RN-8). |
| Confirmação do pedido | `confirmInTx` (`sales.service.ts:463-511`) chama `markProposalSaleConfirmedInTx` (`proposal-sale-link.ts:58-82`): proposta ACCEPTED → CONVERTED e, com `winOpportunityOnProposalConversion` ligado, negociação → WON (se ainda não estiver), causa `sale:<saleId>`. | Sem mudança (RN-9 e RN-10). |
| Cancelamento do pedido | `cancelInTx` (`:530-547`) chama `revertProposalConversionInTx` (`proposal-sale-link.ts:87-116`): proposta → ACCEPTED. Se a negociação estiver WON e a **última** atividade `STATUS_CHANGED` tiver a causa `sale:<este pedido>` ou `proposal:<esta proposta>`, ela volta ao `before`. | A negociação volta sempre para **QUALIFIED**, com novo critério de origem do ganho e checagem de outro pedido confirmado (RN-11 a RN-14). |
| Status manual | `OpportunitiesService.status` (`opportunities.service.ts:74-85`), sem restrição de destino. | Sem mudança (RN-15). |
| Settings | `crm_settings.qualify_opportunity_on_meeting` e `win_opportunity_on_proposal_conversion`, os dois com padrão ligado (`schema.ts:1754-1768`). | Mesmas colunas e nomes, com a semântica documentada (RN-16). |

**Defeito atual corrigido por esta Spec.** O critério "última atividade `STATUS_CHANGED` com a causa deste pedido" falha quando há mais de um pedido:
1. O pedido A é confirmado e a negociação vai para WON, com a causa `sale:A`.
2. O pedido B é confirmado. A negociação já está WON, então não há atividade.
3. Cancelar A reverte a negociação, mesmo com B confirmado.
4. Cancelar B depois não reverte, porque a causa registrada é A, não B.

**Divergências documentais.** Ficam resolvidas na seção 11:
- `PROPOSALS-ARCHITECTURE.md:94,121` (dizem que a conversão marca WON);
- `MEETINGS-ARCHITECTURE.md:52-53` e `MEETINGS-IMPLEMENTATION.md:11` (dizem que só NEW/CONTACTING são qualificadas e que "reunião nunca reabre");
- `propostas.md:22` ("excluído" em vez de "cancelado");
- a nota do Obsidian [[GestãoNF - CRM]] (diz que a conversão marca WON com a causa `proposal:<id>`).

## 3. Regras de negócio

**Entrada**
- **RN-1.** Toda negociação criada por qualquer origem de captação (manual, formulário, anúncios, importação, Nero, API ou proposta para cliente sem lead) nasce com o status NEW. O único ponto de criação é `LeadCaptureService.captureInTx`, e a garantia é o default do banco.
- **RN-2.** Não existe automação para CONTACTING.

**Reunião**
- **RN-3.** A automação roda somente ao **criar** uma reunião com negociação vinculada (`opportunityId` informado) e com `qualifyOpportunityOnMeeting` ligado na empresa. Sem linha em `crm_settings`, vale ligado.
- **RN-4.** Mudanças de status ao criar a reunião:
  - NEW, CONTACTING, LOST ou DISQUALIFIED → QUALIFIED.
  - WON → não muda e não gera atividade de status.
  - QUALIFIED → não muda e não gera atividade de status.
- **RN-5.** Ao passar a QUALIFIED, `closedAt`, `reasonCode` e `reasonText` ficam nulos. Os valores anteriores ficam gravados na atividade `STATUS_CHANGED`, com:
  - `actorType: 'SYSTEM'`;
  - `causeReference: meeting:<meetingId>`;
  - `changes` no formato de `changedFields`: `{ commercialStatus: {before, after}, closedAt?: {before, after:null}, reasonCode?: {...}, reasonText?: {...} }`, só com os campos que mudaram.
- **RN-6.** Sem efeito na negociação:
  - reunião sem negociação vinculada;
  - editar, reagendar, concluir, marcar não comparecimento, cancelar ou reabrir a reunião.

  Cancelar a reunião não desfaz o QUALIFIED. O vínculo com a negociação continua imutável depois da criação (`updateMeetingSchema`).
- **RN-7.** Repetir a criação com a mesma Idempotency-Key devolve o resultado original e não qualifica de novo (comportamento atual, `meetings.service.ts:103-108`).

**Ganho**
- **RN-8.** Converter a proposta (gerar o pedido em rascunho) não altera o status da negociação.
- **RN-9.** Confirmar um pedido com `source_proposal_id` e com `winOpportunityOnProposalConversion` ligado marca a negociação da proposta como WON, se ela ainda não estiver WON:
  - `closedAt` recebe o horário da instrução;
  - o motivo fica nulo;
  - é gravada uma atividade com a causa `sale:<saleId>`.

  Se a negociação já estiver WON, nada muda e nada é registrado. Confirmar outros pedidos de propostas da mesma negociação não muda o status.
- **RN-10.** Pedido sem proposta de origem (portal ou `criar_venda` do Nero) não afeta o CRM. O Nero não confirma rascunhos.

**Cancelamento**
- **RN-11.** Cancelar um pedido originado de proposta sempre reabre a proposta (CONVERTED → ACCEPTED), como hoje. A negociação só muda se as três condições abaixo valerem juntas:
  - a) a negociação está WON no momento, lida sob lock;
  - b) o WON atual veio da automação (RN-12);
  - c) não há outro pedido com status CONFIRMED, excluído o pedido sendo cancelado, cuja proposta de origem pertença à mesma negociação.
- **RN-12. Origem automática do WON.** A atividade que estabeleceu o WON atual é a `STATUS_CHANGED` mais recente da negociação cuja situação resultante seja WON e diferente da anterior.
  - Ordenação: `occurred_at DESC, recorded_at DESC, id DESC`, a mesma dos relatórios.
  - "Situação resultante" e "anterior" são normalizadas nos dois formatos existentes: `changes.commercialStatus.after|before` ou `changes.after|before`. É o mesmo `coalesce` de `reports-read.service.ts:152-153`.
  - O WON é automático se o `causeReference` dessa atividade começar com `sale:` ou `proposal:`. O prefixo `proposal:` é o legado das conversões anteriores ao e6f64bf.
  - O prefixo `sale-cancel:` não conta como automático: a comparação é pelo prefixo exato `sale:`, com dois-pontos.
  - Sem atividade correspondente, o WON é tratado como manual e nada é desfeito.
- **RN-13.** Quando as três condições da RN-11 valem, a negociação vai para QUALIFIED:
  - `closedAt`, `reasonCode` e `reasonText` ficam nulos;
  - `version` é incrementada;
  - `updatedAt` e `lastActivityAt` são atualizados;
  - é gravada a atividade `STATUS_CHANGED` com `changes: { before: 'WON', after: 'QUALIFIED' }` e a causa `sale-cancel:<saleId>`.

  Ela nunca volta ao status anterior ao ganho.
- **RN-14.** WON manual nunca é desfeito pelo cancelamento: a última transição para WON tem causa nula, porque veio de `OpportunitiesService`. A reversão independe do valor atual de `winOpportunityOnProposalConversion`: ela desfaz o que a automação fez. Este ponto foi decidido pelo Arquiteto e mantém o comportamento atual.

**Manual e configuração**
- **RN-15.** A mudança manual de status continua livre, inclusive para WON, e as automações não a impedem.
- **RN-16.** Semântica dos settings, sem renomear colunas nem contratos:
  - `qualifyOpportunityOnMeeting`: "Ao agendar uma reunião vinculada, qualificar a negociação nova, em contato, perdida ou desqualificada; negociações ganhas não mudam."
  - `winOpportunityOnProposalConversion`: "Marcar a negociação como ganha quando o pedido originado da proposta for **confirmado**."

## 4. Solução e decisões

**Decisão.** Abordagem A: mudanças localizadas no ponto de verdade de cada automação, dentro da transação que já existe.
- A regra da reunião fica em `MeetingsService.create`.
- O ganho e a reversão ficam em `proposal-sale-link.ts`, chamados por `SalesService.confirmInTx` e `SalesService.cancelInTx`.

**Garantia da invariante.** Os CHECKs `crm_opportunities_closed_chk` e `crm_opportunities_reason_chk` (`schema.ts:1746-1747`) garantem que nenhum status não terminal fique com `closedAt` ou motivo, por qualquer caminho.

**Alternativas descartadas**
- **Evento de domínio ou outbox:** adiciona consistência eventual, worker e idempotência extra num monólito com um banco só, onde a atomicidade é desejada.
- **Trigger no banco:** esconde a regra de negócio fora do código e dos testes.
- **Coluna `won_source` em `crm_opportunities`:** exigiria migração e manutenção por todos os escritores de status. O histórico `crm_activities` já é gravado na mesma transação de toda mudança de status (`opportunities.service.ts:62`, `meetings.service.ts:125`, `proposal-sale-link.ts:74,111`) e já serve à reversão e aos relatórios.
- **Helper único de patch de status (abordagem B):** fica fora do escopo (seção 15).

## 5. Arquivos

| Arquivo | Responsabilidade | Mudança |
|---|---|---|
| `backend/src/crm/meetings.service.ts` | Comandos de reunião | No `create`: aplicar RN-3 a RN-5 (estados de origem, patch com `closedAt` e motivo nulos, atividade via `changedFields`). |
| `backend/src/crm/proposal-sale-link.ts` | Efeitos do pedido de proposta no CRM | Em `revertProposalConversionInTx`: aplicar RN-11 a RN-13 (critério RN-12, checagem RN-11c, destino fixo QUALIFIED). Remover `restorableStatuses` e os imports que ficarem sem uso. `markProposalSaleConfirmedInTx` não muda. |
| `frontend/src/features/crm/MeetingDialog.tsx` | Modal de reunião | Aviso de reabertura (seção 10). |
| `frontend/src/features/crm/AgendaPage.tsx` | Preferências da Agenda | Texto de ajuda sob o toggle, com a semântica da RN-16. |
| `backend/src/crm/meetings.controller.ts:26` | Contrato Swagger | Ajustar o `summary` à RN-4. |
| `backend/tests/crm-status-automation.test.ts` (novo) | Testes de integração | Seção 13. |
| Documentação | Seção 11 | Textos. |

Nenhum arquivo de schema ou migração é alterado.

## 6. Fluxos

**Criar reunião**
1. A transação começa, com o lock consultivo de agenda.
2. `links` trava o contato e depois a negociação (`FOR UPDATE`), conferindo vínculo e arquivamento.
3. A reunião é inserida, com participantes, lembretes, a atividade `MEETING_CREATED` e o incremento de `version`/`lastActivityAt` da negociação.
4. Se valerem RN-3 e RN-4 sobre o `card` lido sob lock:
   - UPDATE da negociação com `{commercialStatus:'QUALIFIED', closedAt:null, reasonCode:null, reasonText:null}`;
   - INSERT da atividade da RN-5, com `statusChangeTimestamps()`.
5. `creationResult.opportunityQualified` é `true` só quando houve mudança.
6. Commit.

**Confirmar pedido.** Inalterado: lock da proposta, depois do pedido, validações, recebíveis, CONFIRMED e, por fim, `markProposalSaleConfirmedInTx` (lock do contato em `key share`, depois da negociação; WON se aplicável).

**Cancelar pedido**
1. Lock da proposta, depois do pedido; validações fiscais e financeiras.
2. O pedido passa a CANCELED, com histórico.
3. `revertProposalConversionInTx`:
   - lock do contato em `key share`, depois da negociação;
   - proposta → ACCEPTED, com o evento `CONVERSION_REVERTED`;
   - se a negociação não estiver WON, encerra;
   - busca a atividade da RN-12; se não for automática, encerra;
   - busca outro pedido CONFIRMED da mesma negociação (RN-11c), excluindo o id atual explicitamente; se existir, encerra;
   - aplica a RN-13.
4. Commit.

As duas consultas de decisão rodam **depois** do lock da negociação.

## 7. Contratos e dados

- **Sem migração de schema.** As colunas, os CHECKs e os índices atuais bastam. Os kinds de atividade usados já estão permitidos (`STATUS_CHANGED`, `PROPOSAL_*`; migração 0051).
- **API sem mudança de contrato.**
  - `POST /crm/meetings` mantém `{ meetingId, conflicts, opportunityQualified }`.
  - Os endpoints de confirmação e cancelamento do pedido mantêm suas respostas.
  - `GET/PATCH /crm/meeting-settings` e `/crm/proposal-settings` não mudam.
- **Histórico (`crm_activities`)**:
  - a reunião passa a gravar os campos extras da RN-5 no formato aninhado, já usado pelas mudanças manuais;
  - a reversão mantém o formato plano `{before, after}`;
  - os relatórios já normalizam os dois formatos (`reports-read.service.ts:152-153`) e leem o motivo de `changes.reasonText.after`, que não se aplica a QUALIFIED.
- **Consulta da RN-11c (semântica):** existe pedido `s` com `s.company_id = :company`, `s.status = 'CONFIRMED'`, `s.id <> :saleId`, ligado por `(company_id, source_proposal_id)` a uma proposta `p` com `p.opportunity_id = :opportunity`. Propostas com pedido ativo não podem ser excluídas logicamente (`proposals.service.ts` `remove`), então `deleted_at` não interfere.
- **Sem dados para migrar.** Os legados ficam fora do escopo (seção 15).

## 8. Concorrência e locks

A ordem de locks se mantém em todos os fluxos que tocam a negociação: contato antes de negociação. Os fluxos de pedido travam proposta, depois pedido, depois contato (`key share`), depois negociação. A reunião trava a agenda (consultivo), depois o contato (`FOR UPDATE`), depois a negociação. `FOR UPDATE` no contato conflita com `KEY SHARE` na mesma ordem, então não há ciclo de espera.

| Corrida | Resultado esperado |
|---|---|
| Confirmar pedido × agendar reunião, negociação LOST | Final WON em qualquer ordem. Se a reunião vier primeiro: QUALIFIED, depois WON. Se a confirmação vier primeiro: WON, e a reunião não muda nada (RN-4). Sem violação de CHECK nem deadlock. |
| Cancelar A × cancelar B (os dois confirmados, WON automático) | Em Read Committed, quem pega primeiro o lock da negociação vê o outro pedido ainda CONFIRMED (o cancelamento dele não foi commitado) e não reverte. O segundo vê o primeiro commitado e reverte. Final QUALIFIED, com exatamente uma atividade `sale-cancel:`. |
| Confirmar B × cancelar A, com toggle ligado | Se o cancelamento vier primeiro, reverte para QUALIFIED e a confirmação marca WON. Se a confirmação vier primeiro, a negociação já está WON e o cancelamento vê B confirmado e não reverte. Final WON. |
| Confirmar B × cancelar A, com toggle desligado | A confirmação não trava a negociação. O cancelamento pode não ver B (ainda não commitado) e reverter para QUALIFIED. Aceito: com o toggle desligado não há automação de ganho, e o estado final é válido. |
| Mudança manual × reunião | As duas operações travam a negociação. A reunião incrementa `version`, e a edição manual desatualizada recebe 409 (comportamento atual). |

## 9. Erros e falhas

- Não há códigos de erro novos. As regras são efeitos colaterais em transações que já existem: qualquer falha desfaz a reunião, a confirmação ou o cancelamento inteiros, sem estado parcial.
- Uma violação de CHECK indicaria defeito de implementação (500). Os testes da RN-5 e da RN-13 cobrem o caso.
- Observabilidade: as atividades `STATUS_CHANGED` com `causeReference` (`meeting:`, `sale:`, `sale-cancel:`) são a trilha de auditoria. Não há log novo.

## 10. Interface

**`MeetingDialog.tsx`, somente no modo de criação (`!meetingId`)**
- **Dados do servidor:** `useQuery(['meeting-settings', companyId], api.meetingSettings)`, a mesma chave de `AgendaPage.tsx:82`, para compartilhar o cache. Quem cria reunião (`agenda.manage`) já tem `agenda.access` (`catalog.ts:46`).
- **Estado derivado:** nenhum estado novo. No render, `selected = opportunities.data?.items.find(o => o.id === form.opportunityId)` e `showReopenHint = settings.data?.qualifyOpportunityOnMeeting === true && (selected?.commercialStatus === 'LOST' || selected?.commercialStatus === 'DISQUALIFIED')`.
- **Texto:** "Agendar vai reabrir esta negociação como Qualificado." Não aparece para WON nem para as demais situações.
- **Casos sem aviso:** configuração carregando ou com erro, ou negociação do preset ausente da lista. O aviso é informativo e a regra é decidida no servidor.
- **Marcação:** `<p id=… className="field-hint">` logo abaixo do `<select>` "Negociação vinculada", ligado por `aria-describedby`, como o campo de responsável (`:209`). Sem `aria-live`: o texto é lido no foco do campo. Não muda o fluxo de teclado.
- **Interações repetidas:** sem efeito novo. O botão de salvar continua usando a mutação e a chave de idempotência existentes.
- **Custo:** um GET em cache e um parágrafo condicional, que só gera layout ao trocar a seleção. Não há animação, nem movimento reduzido a tratar, nem medição de performance necessária.
- A mensagem de sucesso existente ("Reunião agendada e negociação qualificada.") continua.

**`AgendaPage.tsx`, em `SettingsForm`.** Texto de ajuda `field-hint` sob "Qualificar a negociação ao agendar": "Também reabre negociações perdidas ou desqualificadas. Negociações ganhas não mudam."

O rótulo de `ProposalsPage.tsx:180` já está correto.

## 11. Documentação (faz parte da implementação)

- **`backend/src/support/help/crm.md`:**
  - `:12`: ganho na confirmação; o cancelamento volta a negociação para **Qualificado** quando o ganho foi automático e não resta outro pedido confirmado;
  - `:27`: reunião qualifica a partir de Novo, Em contato, Perdido ou Desqualificado; Ganho não muda; cancelar a reunião não desfaz.
- **`backend/src/support/help/agenda.md:20`:** semântica do toggle (RN-16).
- **`backend/src/support/help/propostas.md`:**
  - `:20`: mantém o texto;
  - `:22`: "excluído" → "cancelado"; a negociação volta para **Qualificado** nas condições da RN-11.
- **`backend/src/crm/MEETINGS-ARCHITECTURE.md:52-53`** e **`MEETINGS-IMPLEMENTATION.md:11`:** RN-3 a RN-7.
- **`backend/src/crm/PROPOSALS-ARCHITECTURE.md:94,121`:** a conversão cria o rascunho sem alterar o status; o WON vem da confirmação; a reversão segue a RN-11 a RN-14. Conferir também `PROPOSALS-IMPLEMENTATION.md:42`.
- **`backend/src/crm/README.md:50-52`:** resumo das automações e da RN-15.
- **Tarefa da sessão principal, fora da implementação:** propor a Pedro a atualização da nota do Obsidian [[GestãoNF - CRM]].

## 12. Riscos

| Risco | Mitigação |
|---|---|
| Violação dos CHECKs ao reabrir LOST/DISQUALIFIED | O patch da RN-5 limpa os três campos. Teste por status. |
| Critério de origem do ganho confundir `sale-cancel:` com `sale:` | Comparar pelo prefixo exato `sale:`. Teste com histórico que contenha `sale-cancel:`. |
| A consulta da RN-11c contar o próprio pedido | O id é excluído explicitamente, além do status CANCELED já gravado antes. Teste dedicado. |
| Decisão lida antes do lock (corrida) | As consultas da RN-11b e da RN-11c rodam depois de `lockOpportunityInTx`. Teste de concorrência. |
| Relatórios de taxa: uma negociação perdida e reaberta por reunião sai das "decisões" dos períodos que terminam depois da reabertura | Comportamento esperado da "última decisão". Documentado aqui. |
| Pedido confirmado sobre negociação arquivada marca WON | Comportamento atual, mantido. Fora do escopo. |

## 13. Estratégia de testes

**Onde e como**
- **Decisão de Pedro (29/11):** as suítes do commit d9431df foram excluídas de propósito e **não** são recuperadas. Os testes cobrem só esta atualização e as funcionalidades ao redor dela: captação de lead, criação e ciclo da reunião, conversão de proposta, confirmação e cancelamento do pedido e mudança manual de status. Não é objetivo recriar a infraestrutura geral de testes do projeto.
- Arquivo novo `backend/tests/crm-status-automation.test.ts` (vitest), com setup mínimo e autocontido no próprio arquivo, ou num helper pequeno ao lado dele se o arquivo ficar grande demais:
  - banco temporário criado a partir de `CRM_TEST_DATABASE_URL` ou `DATABASE_URL`;
  - migrações aplicadas com `readMigrationFiles`;
  - Nest com um `TestDatabaseModule` que fornece `DatabaseService`;
  - só os dados necessários (conta, empresa, usuário com papel de gestor, contato, negociação, serviço, proposta), sem fixtures genéricos de outras áreas;
  - chamadas diretas a `MeetingsService`, `ProposalsService`, `SalesService` e `OpportunitiesService`.
- PostgreSQL do `compose.yaml`. `vitest.config.ts` já define `hookTimeout` para isso.
- O padrão das suítes antigas (por exemplo `crm-meetings.test.ts` em d9431df^) pode ser consultado como referência de setup, sem restaurar os arquivos.
- Comandos: `npm test --prefix backend -- tests/crm-status-automation.test.ts`, `npm run typecheck` (raiz; workspaces) e `npm run build --prefix frontend`.

**Casos (todos com banco real)**
1. Reunião vinculada, toggle ligado, nos 6 status: NEW, CONTACTING, LOST e DISQUALIFIED vão para QUALIFIED, com `closedAt` e motivo nulos e a atividade com os valores anteriores e a causa `meeting:<id>`. QUALIFIED e WON não mudam e não geram atividade de status; `opportunityQualified` fica coerente.
2. Os mesmos 6 status com o toggle desligado: nada muda.
3. Repetição com a mesma Idempotency-Key, depois de o status ser alterado manualmente: não qualifica de novo.
4. Reunião sem negociação: nenhum status muda.
5. Reagendar, editar, cancelar, concluir e reabrir a reunião: nada muda; cancelar não desfaz o QUALIFIED.
6. Lead criado por POST de lead, por nova entrada e por proposta para cliente sem lead: a negociação nasce NEW.
7. Converter a proposta: a negociação mantém o status. Confirmar o pedido: WON, com a causa `sale:<id>`.
8. Cancelar esse pedido: QUALIFIED, `closedAt` nulo, atividade `sale-cancel:<id>`, proposta ACCEPTED.
9. Duas propostas e dois pedidos confirmados (A marca WON). Cancelar A: continua WON. Cancelar B depois: QUALIFIED.
10. WON manual e depois o pedido de proposta confirmado e cancelado: continua WON.
11. WON automático, depois LOST manual, depois WON manual; cancelar o pedido: continua WON.
12. Concorrência com `Promise.all`:
    - confirmar × agendar sobre LOST: final WON, sem erro;
    - cancelar A × cancelar B: final QUALIFIED, com exatamente uma atividade `sale-cancel:`.

**Interface.** Typecheck e roteiro manual:
- negociação LOST/DISQUALIFIED com o toggle ligado mostra o aviso;
- WON, outras situações ou toggle desligado não mostram;
- teclado: o aviso é lido no foco do select.

Não há infraestrutura de teste de componente; a pasta `frontend/e2e` está vazia.

## 14. Critérios de aceitação

- CA-1: todos os casos da seção 13 passam; o typecheck da raiz e o build do frontend passam.
- CA-2: não há migração nova, nem mudança de contrato de API, nem código morto (`restorableStatuses` removido).
- CA-3: a RN-4 tem um único ponto de verdade, `MeetingsService.create`; as RN-11 a RN-14 têm um único ponto de verdade, `revertProposalConversionInTx`.
- CA-4: os textos de ajuda e os documentos da seção 11 estão atualizados e coerentes com as RN.
- CA-5: o aviso do modal aparece só nas condições da seção 10.

## 15. Fora do escopo

- Dados legados (propostas CONVERTED com pedido DRAFT anterior ao e6f64bf): só existem em ambiente de desenvolvimento, sem migração.
- Helper único de patch de status (abordagem B) e unificação dos formatos de `changes`.
- Automação de CONTACTING; afetar negociações em reunião sem vínculo.
- Regras para negociação arquivada na confirmação do pedido.
- Atualização da nota do Obsidian (tarefa da sessão principal).

## Suposições

- "Finalizar o pedido" é a confirmação do rascunho (`confirmInTx`), feita no Portal de Serviços.
- A RN-14 (reversão independente do toggle atual) mantém o comportamento atual e foi decidida pelo Arquiteto. Se Pedro preferir condicionar ao toggle, muda só uma condição.

## Perguntas em aberto

- Nenhuma. A questão das suítes removidas em d9431df foi respondida por Pedro (seção 13).
