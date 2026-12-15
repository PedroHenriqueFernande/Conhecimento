# GestãoNF - RLS 06 - E-mail e suporte - Spec

- **Lote:** 3
- **Depende de:** lotes 1 e 2 em produção (0082 a 0092). A ordem é 03 (0088 e 0089), 04 (0090 e 0091) e 05 (0092).
  - Dependências de domínio:
    - **01:** R25 (checagens avulsas do despacho), R4a e R15 (contextos do titular, ampliados aqui).
    - **02:** R8 (`invitationState` no contexto da contratação) e a `app_account_ids_required()` (0087).
    - **05:** `accountant_xml_deliveries.email_message_id` passa a ter FK composta. O envio ao contador grava e-mail com anexo.
- **Spec mestra:** [[GestãoNF - RLS - Spec Mestra]] (§6, linha 06; §7, mapa)
- **Status:** aguardando aprovação do Pedro. O desenho foi aprovado em 14/12/2026 com as respostas 1 a 3.

## 0. Objetivo

Proteger com RLS as 5 tabelas de e-mail e suporte: `email_messages`, `email_attachments`, `support_conversations`, `support_messages` e `support_actions`.

Antes de ligar o RLS, corrigir os seis caminhos que quebrariam com ele:
- despacho;
- webhook;
- e-mails de conta;
- convites no contexto da contratação;
- reenvio de convite pelo Nero;
- FKs simples.

O que cruza empresas no worker e no webhook vai para o pool `system`. O que grava linha sem empresa passa por funções DEFINER de propósito único.

Nenhuma regra de negócio muda. Hoje não há usuários em produção.

## 1. Inventário

### 1.1 Tabelas (5)

| Tabela | `schema.ts` | Particularidade |
|---|---|---|
| `email_messages` | :46 | `company_id` **anulável**: nulo só nas 5 finalidades de conta (`account_purpose_chk`, :94), com `account_author_chk` (sem empresa = sem autor). **Não existe `account_id`.** O convite (`USER_INVITATION`) tem empresa. FK composta `(company_id, created_by_user_id)` para `company_users`. FK simples `invitation_id` para `user_invitations` (02). Unicidades: `company_request_uq (company_id, request_key)`, `provider_uq (provider_email_id)` global e `account_request_uq (request_key) WHERE company_id IS NULL`. Não existe único `(company_id, id)` |
| `email_attachments` | :102 | **Sem `company_id`.** FK simples `email_message_id`. Único `(email_message_id, filename)`. `content bytea` de até 10 MB |
| `support_conversations` | :2503 | `company_id` e `user_id`. FK composta para `company_users`. `active_uq (company_id, user_id) WHERE ACTIVE` |
| `support_messages` | :2525 | `company_id`. **FK simples `conversation_id`**. Tem UPDATE (`finishAssistantMessage`, bloco de ação) |
| `support_actions` | :2550 | `company_id` e `user_id`. **FKs simples `conversation_id` e `message_id`**. `pending_uq (conversation_id) WHERE PENDING` |

- **Triggers:** nenhum.
- **FK de fora:** `accountant_xml_deliveries.email_message_id` (:1140, tabela da 05) é simples.

**ON CONFLICT:**
- `email_events` (webhook): roda no `system` (R2).
- `support_conversations.activeOrCreate`: usa DO NOTHING em `active_uq`. O conflito é sempre da mesma empresa, portanto visível. Seguro.

**Unicidade global sem revelação:**
- `provider_uq` e `account_request_uq` só são gravadas pelo `system` e pela DEFINER (R1 e R4).

### 1.2 Pontos de entrada que já herdam contexto

- **HTTP de e-mail** (`send`, `test`, `list`, `get`): contexto da empresa (`CompanyGuard`).
- **`enqueueInTx`:** idempotência, supressão e cota diária por empresa (`emails.service.ts:86-111`), no contexto da empresa.
- **Contador (05):** enfileira no contexto de job da empresa.
- **Despacho:** as checagens de autorização (`usableCompanies` e `authorMembership`, R25 da 01; `invitationState`, R8 da 02) já são consultas avulsas com contexto (`email-dispatch.service.ts:48-85`).
- **Suporte:** todo pelo HTTP com `CompanyGuard`. As ferramentas leem e gravam tabelas da 00 e da 03 no mesmo contexto. A chamada à IA fica fora de transação.
  - Nenhuma rota recebe id de conversa. Ela é derivada de `(empresa, usuário)`.
  - Confirmar e cancelar ação filtram empresa e usuário (`support-actions.service.ts:151-153`).
- **`SupportHelpGeneralController`:** catálogo estático, sem banco.

### 1.3 Caminhos que quebram com o RLS (origem da E1)

- **Q1, webhook** (`emails.service.ts:185-196`): transação do app sem contexto. Dá 42501, o Resend repete, os status param e a supressão por rejeição ou spam deixa de funcionar.
- **Q2, despacho** (`email-dispatch.service.ts:89-164`): o claim, a leitura dos anexos (:141) e a finalização rodam no app sem contexto. Nada sai. Se a leitura dos anexos falhar depois do claim, a linha fica em SENDING e volta ao lease em laço.
- **Q3, e-mails de conta** (cadastro, redefinição e troca de senha, alerta de cobrança): o app não grava linha sem empresa.
  - **Falha silenciosa:** a cota de conta (`emails.service.ts:138`) passa a contar 0.
  - **Falha silenciosa:** o "já enfileirado" de `raiseBillingAlert` (`billing-alerts.ts:20`, SQL cru) sempre dá falso. Resultado: 23505 no savepoint e `billing_alert_email_failed` repetido.
- **Q4, convites:** os comandos rodam com `companyIds: []` (`users.service.ts:111`, `:288` e `:609`). Dão 42501 em:
  - `cancelEmails` (:152-155);
  - `inviteDetails` (:177);
  - enfileiramento (:207).

  Isso afeta criar, editar, reenviar, revogar, expirar, aceitar e listar.
- **Q5, Nero:** o reenvio e o cancelamento rodam com `companyIds: [ctx.companyId]` (`action.service.ts:116-119`). O e-mail vai para a primeira empresa de destino, que pode não estar no contexto.
- **Q6, FKs simples:** anexos, contador e as duas tabelas filhas do suporte.

Nada disso está quebrado hoje.

### 1.4 O que não muda

- Status HTTP, mensagens, cotas, supressão, prazos de retentativa, lease, logs e o envio ao Resend fora de transação (I7 já atendida).
- Os contextos das checagens R25 e R8 do despacho.
- O suporte não muda de código. Só ganha policies e FKs.

## 2. Decisões (desenho aprovado pelo Pedro em 14/12/2026)

- **Spec única, sem dividir.** O peso está no e-mail; o suporte é pequeno.
- **(a1) E-mails de conta por DEFINER de enfileiramento.**
  - Prevista na Mestra §3.6.
  - Atômica com a transação do fato (token, cadastro, cobrança).
  - As linhas sem empresa ficam invisíveis ao app.
  - Mais uma DEFINER de admissão para a cota de conta e para o "já enfileirado".
  - Descartadas: policy só de INSERT (o RETURNING exige a de SELECT) e pool `system` (perde a atomicidade).
- **(b1) Contexto do titular com as empresas da contratação.**
  - São as empresas com vínculo ativo, resolvidas pelo DEFINER `app_user_memberships` (I5).
  - Cancelar e consultar a entrega do convite passam por duas DEFINER validadas pela contratação do contexto. Isso serve ao aceite e à expiração, que não têm empresas.
  - Descartadas: policy extra por convite (OR fora do Index Cond, mais `_or_empty`) e convite sem empresa (muda cota, supressão e autor).
- **Resposta 1 do Pedro, empresa de registro do e-mail de convite:** é a primeira empresa de destino do convite (em ordem de `id`, como `selected`, `users.service.ts:115`) que está no contexto. A regra é a mesma na tela e no Nero, independentemente da conversa (R8).
- **(C) Outbox e eventos no `system`:**
  - `emails/email-outbox.ts`: claim, supressão, segredo de conta, anexos e finalização.
  - `emails/email-delivery-events.ts`: webhook e `applyEvents`.
  - A autorização continua no app (R25 e R8).
- **(D) Anexos com `company_id`:**
  - backfill a partir da mensagem;
  - FK composta;
  - único `(company_id, id)` em `email_messages`;
  - a FK do contador (05) vira composta.
- **(E) Cotas:**
  - por empresa: sem mudança;
  - de conta e "já enfileirado": pela DEFINER de admissão;
  - limite de 1 envio por segundo: no `system`.
- **(F) Suporte, resposta 2 do Pedro:** protegido por empresa, com o filtro do usuário no serviço (I9). Entram as FKs compostas.
- **Duas migrations:** M1 aditiva (E1) e M2 de RLS (E2). Os números estão na §4.
- **Volume:** sem número do Pedro. Vale o critério F7 da 00.

## 3. Requisitos

**R1. Outbox de e-mail no `system`.**
- Arquivo novo: `src/emails/email-outbox.ts` (`EmailOutbox`), no pool `system`. Entra no F2 com o motivo "outbox de e-mail, Spec 06 R1".
- `claim(decide)`: numa transação do `system`, faz o que hoje está em `email-dispatch.service.ts:91-97`, igual:
  - `pg_try_advisory_xact_lock('resend-dispatch')`;
  - leitura do último `last_attempt_at`, com o limite de 1 por segundo;
  - SELECT da próxima linha devida com `FOR UPDATE SKIP LOCKED`.

  Depois chama `decide(row, ops)` com a linha travada. `ops` é ligado à mesma transação e oferece:
  - `cancel()`: o UPDATE de :99, igual;
  - `finish(code)`: o de :109;
  - `cancelReadOnly()`: o de :117;
  - `accountSecretUsable(ref)`: a função de :21, movida para cá;
  - `recipientSuppressed(companyId, to)`: o SELECT de :126;
  - `hasAttachment()`: o de :131;
  - `markSending(leaseMs)`: o UPDATE de :132, devolvendo a linha.
- `readAttachments(id)`: a consulta de :141-142, igual, ordenada por `filename`.
- `settle(id, leaseToken, outcome)`: a transação de :150-164, com a trava pela `lease_token`, ACCEPTED ou RETRYING, UNKNOWN ou FAILED com os mesmos cálculos. No ACCEPTED, chama `EmailDeliveryEvents.applyInTx` na mesma transação.

**R2. Eventos de entrega no `system`.**
- Arquivo novo: `src/emails/email-delivery-events.ts` (`EmailDeliveryEvents`), no pool `system`. Entra no F2 com o motivo "webhook do Resend, Spec 06 R2".
- `record({ providerEventId, providerEmailId, type, occurredAt })`: a transação de `emails.service.ts:190-195`, igual. INSERT em `email_events` com ON CONFLICT DO NOTHING, depois SELECT `FOR UPDATE` da mensagem por `provider_email_id` e `applyInTx`.
- `applyInTx(tx, row)`: o `applyEvents` de :198-204, igual.
- `EmailsService.webhook`: confere a assinatura e o tipo como hoje e, só depois, chama `record`. Nenhum acesso ao banco antes da assinatura válida.
- `EmailsService.applyEvents` deixa de existir.

**R3. Despacho orquestrado no app.**
- `EmailDispatchService.dispatchOne` usa `claim`, `readAttachments` e `settle`.
- A ordem das decisões, os códigos (`company_access_revoked`, `COMPANY_READ_ONLY`, `send_permission_revoked`, `configuration_changed`, `recipient_suppressed`, `idempotency_window_expired`, `attempts_exhausted`) e as checagens R25 e R8 (avulsas, com contexto) ficam iguais.
- A decifragem e a chamada ao Resend continuam fora de transação.
- **Nenhuma consulta do app sem contexto no ciclo.**

**R4. E-mails de conta pela DEFINER de enfileiramento.**
- `enqueueAccountEmailInTx` mantém as saídas antecipadas atuais (log do segredo em dev, desligado, modo teste), o hash e a cifra no app.
- A gravação passa a ser `app_enqueue_account_email(...)` (§10), na transação do chamador. A função faz, de forma atômica:
  - trava `emails-admission:account`;
  - idempotência pela chave: hash diferente dá `KEY_REUSED`, que o app converte em 409 `EMAIL_KEY_REUSED`;
  - cota de conta desde a meia-noite UTC: `LIMIT`, que o app converte no `accountEmailUnavailable()` atual;
  - INSERT com `company_id` e autor nulos.
- A função não exige contexto, porque os fluxos antes do login e os workers de cobrança não têm empresa. Também não lê dado de tenant. Desvio declarado na §9.

**R5. Admissão de conta pela DEFINER.**
- `assertAccountEmailAvailable` usa `app_account_email_admission(null, accountDailyLimit).quota_available` no lugar do count (:137-139). As checagens de configuração ficam iguais.
- `raiseBillingAlert` usa `already_queued` no lugar do SQL cru (`billing-alerts.ts:20`). O resto da função não muda.

**R6. Contexto do titular na tela (amplia a R4a da 01).**
- `asOwner` (`users.service.ts:109-112`) roda com:
  - `companyIds`: as empresas da contratação em que o titular tem vínculo e empresa ativos (`userLinks`, `link_active && company_active && account_id = accountId`);
  - `accountIds: [accountId]`.
- Se passar de `MAX_CONTEXT_COMPANIES`, falha fechada. Isso não acontece hoje.

**R7. Contexto do Nero nas operações de contratação (amplia a R15 da 01).**
- `ActionService.contextFor` passa a ser assíncrono e resolve os vínculos fora da transação.
- Quando a ação tem operação `accountScope` e o ator é titular, `companyIds` é a união de `ctx.companyId` com as empresas da R6. Fora desse caso, nada muda.

**R8. Empresa de registro do e-mail de convite (resposta 1 do Pedro).**
- `send` (`users.service.ts:206-207`) escolhe a primeira empresa de `destinations` (ordem de `id`) presente em `companyIds` do contexto. O autor continua sendo `invite.createdByUserId`.
- **Pode faltar?** Pelas invariantes do código, não: o titular recebe vínculo OWNER em toda empresa que cria (`companies.service.ts:101`), esse vínculo não pode ser removido (`OWNER_PROTECTED`, `users.service.ts:419,432,540`), e `selected` só aceita empresas ACTIVE. Com R6 e R7, a primeira empresa de destino está sempre no contexto, na tela e no Nero, e o e-mail fica registrado nela, como hoje.
- **Se faltar** (dado alterado fora do código):
  - usa a próxima empresa de destino presente no contexto;
  - se nenhuma estiver, lança `INVITATION_EMAIL_COMPANY_UNAVAILABLE` antes de gravar o e-mail. A resposta é 409, com a mensagem "Não foi possível enviar o convite: o titular está sem acesso às empresas do convite.";
  - grava o log de erro `invitation_email_company_unavailable` com `invitationId` e `accountId`;
  - o comando inteiro é desfeito: convite sem nova versão, sem e-mail novo, o e-mail anterior não é cancelado, sem linha em `user_management_commands`;
  - o Nero mostra a mesma mensagem pelo `userCommandError`.

**R9. Convites por DEFINER.**
- `cancelEmails` passa a ser `app_cancel_invitation_emails(id)`. Os dois UPDATEs ficam iguais aos de :153-154.
- O `mail` de `inviteDetails` passa a ser `app_invitation_email_delivery(id)`. O mais recente fica igual ao de :177.
- As duas funções exigem que o convite seja da contratação do contexto (`app_account_ids_required()`). Se não for, dão 42501 (`rls_invitation_context_missing`).
- Servem a todos os pontos: :203, 221, 241, 260, 269, 271, 372, 395, 473, 505 e 589, e à expiração (:158 e :610).

**R10. Anexos com `company_id`.**
- O INSERT de `enqueueInTx` (:110) grava `companyId: ctx.companyId`.
- M1: coluna anulável e backfill.
- M2: backfill final, NOT NULL e FK composta `(company_id, email_message_id)` para `email_messages (company_id, id)`. A FK simples sai.

**R11. FKs compostas (M1).**
- Únicos novos:
  - `email_messages_company_id_id_uq (company_id, id)`;
  - `support_conversations_company_id_id_uq (company_id, id)`;
  - `support_messages_company_id_id_uq (company_id, id)`.
- FKs compostas, que substituem as simples com o mesmo `ON DELETE`:
  - `support_messages (company_id, conversation_id)`;
  - `support_actions (company_id, conversation_id)`;
  - `support_actions (company_id, message_id)`;
  - `accountant_xml_deliveries (company_id, email_message_id)`.

**R12. Policies (M2).**
- **Modo `company`** nas 5 tabelas: ENABLE, FORCE, `<t>_app FOR ALL TO gestaonf_app` (USING e WITH CHECK `company_id = ANY((SELECT public.app_company_ids())::uuid[])`) e `<t>_system USING (true)`.
- **Só em `email_messages`, policies do dono** (role resolvido por `format('%I')`, como na 0087):
  - `email_messages_owner_definer FOR SELECT USING (true)`;
  - `email_messages_owner_insert FOR INSERT WITH CHECK (company_id IS NULL AND created_by_user_id IS NULL)`;
  - `email_messages_owner_update FOR UPDATE USING (invitation_id IS NOT NULL) WITH CHECK (invitation_id IS NOT NULL)`.
- Linha sem empresa nunca aparece ao app. NULL = ANY dá nulo, portanto a linha fica de fora.

**R13. Suporte sem mudança de código.**
- O filtro do usuário continua no serviço: conversa por `(empresa, usuário)`, `claimable` com empresa e usuário.
- Se o Plan achar uma rota ou ferramenta que receba id de conversa, mensagem ou ação sem filtrar o usuário, isso é lacuna de planejamento e volta ao Arquiteto.

**R14. F7.** Planos nas consultas abaixo, com o volume do kit e com gate:
- lista de e-mails da empresa (`company_created_idx`);
- contagem diária por empresa;
- supressão (`recipient_idx`);
- histórico do suporte (`(conversation_id, seq)`);
- contagem diária do suporte (`(company_id, role, created_at)`).

**R15. Testes existentes como app.** Os testes de e-mail, suporte, cadastro, senha, convites e alertas de cobrança rodam como `gestaonf_app` com os helpers de contexto. A triagem segue a regra da 05: se aparecer um caminho sem contexto, volta ao Arquiteto.

**R16. Conferências antes da M1 (Tarefa 0 do Plan).**
1. Zero anexos de mensagem sem empresa.
2. Zero linhas que violem as FKs compostas da R11 e da R10.
3. O titular tem vínculo OWNER ACTIVE em todas as empresas das próprias contratações.
4. Os GRANTs do `gestaonf_system` em `email_messages`, `email_attachments`, `email_events`, `password_reset_tokens` e `signup_requests`.
5. O `ON DELETE` atual das FKs substituídas.
6. Os chamadores de `enqueueAccountEmailInTx` que usam o retorno.
7. O contexto de `raiseBillingAlert` em cada chamador.

Qualquer divergência volta ao Arquiteto.

**R17. A E1 é implantável sozinha.** R1 a R11 funcionam antes e depois da M2.

**R18. Nenhuma regra de negócio muda.** A única diferença observável é o R8 com dado inconsistente: 409 em vez de um e-mail registrado numa empresa em que o titular não tem vínculo. Isso não ocorre com dados íntegros.

## 4. Migrations

**Numeração:** no disco, 0089 é da 03 (`planner_jit_off`, commit a3c655e), e 0090 e 0091 são da 04. A 05 fica com 0092. A 06 deve ficar com **0093 (M1)** e **0094 (M2)**. A Tarefa 0 confirma.

**M1 (aditiva, E1):**
- coluna `email_attachments.company_id` e backfill;
- os 3 únicos e as 4 FKs compostas da R11, com remoção das simples;
- as 4 funções da §10, cada uma com `REVOKE ALL FROM PUBLIC` e `GRANT EXECUTE TO gestaonf_app`.

O código antigo continua compatível.

**M2 (RLS, E2):**
- backfill final, NOT NULL e FK composta dos anexos;
- 5 × (ENABLE, FORCE, `_app`, `_system`) = 20 comandos;
- as 3 policies do dono;
- o backfill roda antes do ENABLE, sem NO FORCE e FORCE.

As duas migrations são geradas com `--custom`, com `--> statement-breakpoint` e `when` crescente.

## 5. Arquivos

**Criar:**
- `src/emails/email-outbox.ts` (R1)
- `src/emails/email-delivery-events.ts` (R2)
- as duas migrations
- os testes em `tests/rls/`:
  - `email-support-seed.ts`: A, A2 (mesma contratação de A) e B, linhas de conta e volume;
  - `email-support-policies.test.ts`: kit, T-M7 e T-S3;
  - `email-dispatch-system.test.ts`: T-M1 e T-M2;
  - `email-entrypoints.test.ts`: T-M3 a T-M6;
  - `support-entrypoints.test.ts`: T-S1 e T-S2;
  - `email-support-plans.test.ts`, com os snapshots em `plans/email-support/`.

**Modificar:**
- `src/emails/email-dispatch.service.ts`
- `src/emails/emails.service.ts`
- os módulos de e-mail e do worker (provedores)
- `src/billing/billing-alerts.ts`
- `src/users/users.service.ts`
- `src/assistant/actions/action.service.ts` e `tools/user-operations.ts` (mapeamento do erro da R8)
- `database/src/schema.ts`
- `tests/rls/catalog.ts`, `catalog-check.ts` (policies do dono), `rls-catalog.test.ts`, `source-rules.test.ts` (F2) e `links-entrypoints.test.ts` (contextos da R4a e da R15)
- os testes da R15

## 6. Testes

- **T-M1 (webhook no `system`):**
  - eventos de uma mensagem de A, de B e de uma de conta atualizam o `delivery_status`;
  - evento repetido não altera nada;
  - um BOUNCED em A faz o próximo envio de A para esse endereço dar `EMAIL_RECIPIENT_SUPPRESSED`, e o de B não;
  - `recordAppQueries` sem consulta do app sem contexto;
  - **falha antes da R2.**
- **T-M2 (despacho):** com linhas devidas de A, de B, de conta, de convite e uma com anexo, o Resend falso recebe todas:
  - os bytes do anexo são os enfileirados;
  - ACCEPTED, RETRYING e o reclaim por lease vencido funcionam como hoje;
  - o limite de 1 por segundo vale entre empresas;
  - convite revogado e autor sem vínculo terminam como hoje;
  - durante a chamada ao Resend, uma sonda `FOR UPDATE NOWAIT` na linha consegue a trava;
  - nenhuma consulta do app sem contexto;
  - **falha antes da R1 e da R3.**
- **T-M3 (e-mails de conta):** cadastro, redefinição e troca de senha, e alerta de cobrança:
  - a linha sem empresa nasce na transação do fato, e o rollback a desfaz;
  - a mesma chave devolve a existente; hash diferente dá 409;
  - com a cota de conta atingida, a pré-checagem e o enfileiramento dão o 503 atual;
  - o segundo alerta com o mesmo dedupe não registra o log de novo nem `billing_alert_email_failed`;
  - o app não lê nem grava linha sem empresa (0 linhas e 42501);
  - `app_enqueue_account_email` recusa finalidade de empresa;
  - **falha antes da R4 e da R5.**
- **T-M4 (convites pela tela):** criar, editar, reenviar, revogar, aceitar (usuário novo e existente), expirar pelo job e listar:
  - nenhum 42501;
  - o e-mail fica registrado na empresa de destino de menor `id`;
  - revogar cancela o QUEUED e apaga o payload em todas as linhas do convite;
  - as DEFINER da R9 com convite de outra contratação, ou sem `accountIds`, dão 42501.
- **T-M5 (Nero, resposta 1 do Pedro):** convite para A e A2 (`id` de A menor), conversa em A2.
  - (a) O reenvio pelo Nero registra o e-mail em **A**: conta na cota de A e aparece na lista de A, não na de A2.
  - (b) Com o vínculo do titular em A inativado pelo admin, registra em A2.
  - (c) Com os dois inativados, dá `INVITATION_EMAIL_COMPANY_UNAVAILABLE`, com o rollback da R8 conferido (versão, e-mails e comandos).
  - (b) e (c) também pela tela.
- **T-M6 (cota e supressão por empresa):** a cota de A cheia não afeta B; a supressão de A não afeta B.
- **T-M7 (anexos e FKs compostas):**
  - o anexo herda a empresa da mensagem;
  - o admin não consegue gravar anexo de B apontando para mensagem de A (23503);
  - a entrega ao contador com empresa diferente da do e-mail é recusada;
  - o backfill da M2 bate.
- **T-S1 (isolamento do suporte):**
  - no contexto de B, a conversa, as mensagens e as ações de A não aparecem;
  - confirmar ou cancelar a ação de A dá 404.
- **T-S2 (usuário):** outro membro da mesma empresa não vê a conversa nem confirma ou cancela a ação de outro usuário (404).
- **T-S3 (FKs do suporte):** mensagem ou ação de B apontando para conversa ou mensagem de A é recusada (23503).
- **Kit:** `assertCompanyIsolation` nas 5 tabelas. Mais **F1** (com as policies do dono, `PENDING_LIMIT` 5 abaixo do valor deixado pela 05; esperado 34), **F2** (os dois arquivos novos) e **F7** (R14).

## 7. Implantação

### 7.1 Local
1. `npm run infra:up`.
2. E1: `db:migrate` (M1) e os testes.
3. E2: `db:migrate` (M2) e os testes.
4. E3: suíte completa, `backend:typecheck` e `db:check`.
5. Smoke com `backend:dev`:
   - convite;
   - redefinição de senha;
   - envio de teste;
   - suporte;
   - worker de e-mail por 10 minutos, com logs sem `42501` e sem `rls_`.

### 7.2 Neon e Railway (us-east-1)
- **Alvo e URL:** como na 05. As variáveis `PROD_*` não são lidas pelos agentes. Não há usuários em produção. **A migration entra quando o Pedro subir.**

**Fase A (E1 e M1):**
1. Pré-condição: a 05 em produção. A contagem dá N = 93.
2. Backup no branch `antes-rls-06a`.
3. O Pedro aplica a M1: 94 migrations, os 3 únicos, as 4 FKs e as 4 funções.
4. Deploy da E1.
5. 15 minutos de logs sem `email_dispatch` com falha nova e sem erro no webhook.

**Fase B (E2, M2 e E3):**
1. Pré-condição: a fase A publicada.
2. Backup no branch `antes-rls-06`.
3. O Pedro aplica a M2: 95 migrations, as 5 tabelas com ENABLE e FORCE, 2 policies em cada, mais as 3 do dono em `email_messages`.
4. A E3 não tem código de produção.
5. 15 minutos de logs sem `42501` e sem `rls_`.

### 7.3 Docker
O serviço `migrate` aplica a M1 e a M2.

### 7.4 Reversão
- **Nível A:** NO FORCE e DISABLE nas 5 tabelas.
- **Nível B:** restaurar a partir de `antes-rls-06` ou de `antes-rls-06a`.
- **Fase A:** o código antigo é compatível com a M1. Depois da M2, voltar o código exige também o nível A e DROP NOT NULL dos anexos.

## 8. Critérios de aceite
1. T-M1 a T-M7, T-S1 a T-S3, o kit, F1, F2 e F7 verdes, com a suíte completa verde.
2. Nenhuma consulta do app sem contexto no despacho e no webhook.
3. As fases A e B publicadas, com logs limpos.

## 9. Desvios da Spec mestra

- **Exceção 1 (tenant anulável):** as linhas de conta ficam só com o `system` e as DEFINER.
  - Ganha a DEFINER de enfileiramento, que grava (§3.7: inevitável, porque é atômica com o fato).
  - Ganha a DEFINER de admissão.
  - As duas dispensam contexto, porque não leem dado de tenant.
  - Policies do dono `owner_insert` e `owner_update`, restritas, além de `owner_definer`. O F1 é estendido.
- **Exceção 2 (webhook):** no `system` (`email-delivery-events.ts`), depois da assinatura.
- **Exceção 3 (despacho):** no `system` (`email-outbox.ts`). A autorização continua no app.
- **Exceção 4 (anexos):** `company_id` com FK composta (§3.5).
- **Exceção 5 (cotas):** por empresa, sem mudança. A de conta vai para a DEFINER. O limite de 1 por segundo fica no `system`.
- **Exceção 6 (suporte):** por empresa, com o usuário no serviço (I9). Não há papel de operador.
- **Entram também:**
  - ampliação da R4a e da R15 da 01: o contexto do titular passa a ter as empresas da contratação;
  - DEFINER de convite que escreve (cancelamento: apaga o segredo em todas as empresas);
  - a FK composta em tabela da 05;
  - duas migrations.

## 10. Contratos

**`app_enqueue_account_email`:**
```sql
app_enqueue_account_email(p_request_key text, p_request_hash text, p_purpose text, p_from text, p_to text,
  p_reply_to text, p_subject text, p_text text, p_html text, p_encrypted_payload text, p_encryption_key_id text,
  p_sensitive_ref text, p_test_mode boolean, p_daily_limit integer)
RETURNS TABLE (outcome text, id uuid, purpose text, to_address text, subject text, test_mode boolean,
  send_status text, delivery_status text, attempts integer, last_error_code text, created_at timestamptz, accepted_at timestamptz)
```
- VOLATILE, DEFINER, `search_path = pg_catalog, public`.
- `outcome` ∈ `CREATED`, `EXISTING`, `KEY_REUSED` e `LIMIT`. Só `CREATED` e `EXISTING` trazem a linha.

**`app_account_email_admission`:**
```sql
app_account_email_admission(p_request_key text, p_daily_limit integer)
RETURNS TABLE (already_queued boolean, quota_available boolean)
```
- STABLE. `p_request_key` nulo dá `already_queued` falso.

**`app_cancel_invitation_emails`:**
```sql
app_cancel_invitation_emails(p_invitation_id uuid) RETURNS integer
```
- VOLATILE. Devolve o número de linhas alteradas.

**`app_invitation_email_delivery`:**
```sql
app_invitation_email_delivery(p_invitation_id uuid) RETURNS TABLE (id uuid, send_status text)
```
- STABLE.

**TypeScript:**
- `EmailOutbox`:
  - `claim<T>(decide: (row: EmailRow, ops: EmailClaimOps) => Promise<T | null>): Promise<T | null>`
  - `readAttachments(id: string): Promise<{ filename: string; content: Buffer }[]>`
  - `settle(id: string, leaseToken: string, outcome: { providerId: string } | { failure: EmailProviderError; previouslyUncertain: boolean; attempts: number; firstAttemptAt: Date }): Promise<void>`
- `EmailDeliveryEvents`:
  - `record(event): Promise<void>`
  - `applyInTx(tx, row): Promise<void>`
- `EmailsService` e `UsersService`: as assinaturas públicas não mudam.
- `ActionService.contextFor`: passa a devolver `Promise<TenantContext>`.

**Com a 09b (`email_events`):** o webhook e o `applyEvents` ficam no `system`. A 09b precisa manter a leitura dos eventos no `get` do e-mail (`emails.service.ts:181`, contexto da empresa), por exemplo com uma policy pela mensagem visível ou uma DEFINER.

**Com a 09a (`users` e tokens):**
- `accountSecretUsable` roda no `system`, portanto a 09a mantém `_system` em `password_reset_tokens` e `signup_requests`;
- as DEFINER de conta não leem `users`.

**Com a 05:** a FK do contador vira composta. A 05 não muda de código.

## 11. Riscos

| Risco | Mitigação |
|---|---|
| Despacho, webhook e convites quebrarem juntos ao ligar o RLS | Fase A antes; T-M1 a T-M5 como app; reversão de nível A |
| Cota de conta e alerta de cobrança falhando em silêncio | R4 e R5; T-M3 |
| DEFINER que escreve sendo usada fora do propósito | Propósito único, policies do dono restritas, `app_account_ids_required()`; T-M3 e T-M4 |
| Contexto do titular mais largo (R6 e R7) | Só as empresas a que o titular já tem acesso, resolvidas pelo DEFINER (I5); as operações da empresa continuam filtrando no código (I9) |
| E-mail de convite sem empresa possível (dado inconsistente) | Falha fechada com rollback (R8); T-M5 |
| Dados violando as FKs compostas | R16; a M1 falha inteira, numa transação |
| Plano pior na lista de e-mails e no histórico | F7 com gate |
| A 09b quebrar a leitura de eventos no `get` | Contrato da §10 |

## 12. Fora do escopo

- **Retenção e LGPD** (resposta 3 do Pedro): corpos, endereços e anexos de e-mail, e mensagens de suporte com `llm_items`. Fica para uma Spec própria, implementada depois.
- RLS de `email_events` (09b) e de `users` e tokens (09a).
- Papel de operador da plataforma (não existe).
- Privacidade do suporte por usuário no banco (decidido: por empresa).
- Índices novos sem evidência do F7.
