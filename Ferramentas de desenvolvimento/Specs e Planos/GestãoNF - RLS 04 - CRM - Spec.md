# GestãoNF - RLS 04 - CRM - Spec

- **Lote:** 2
- **Depende de:** Lote 1 em produção (0082 a 0087) e Spec 03 implantada antes (0088 e 0089 planner_jit_off; commit a3c655e, em produção desde 14/12). Não há dependência de domínio com a 03, só de numeração e de `PENDING_LIMIT`.
- **Spec mestra:** [[GestãoNF - RLS - Spec Mestra]] (§6, linha 04; §7, mapa)
- **Status:** aprovada pelo Pedro em 14/12/2026

## 0. Objetivo

Proteger com RLS as 20 tabelas do CRM, das notificações e do logo da empresa. Antes de ligar o RLS, corrigir quatro caminhos que quebrariam ou mudariam de comportamento em silêncio:
1. a sugestão e a conferência de slug de formulário;
2. a varredura dos lembretes de reunião;
3. a limpeza do logo. A limpeza e o envio do logo também passam a usar o padrão de lease da Spec 03 (sem chamada ao R2 dentro de transação);
4. a resolução do slug no envio do formulário público (R1b).

Nenhuma regra de negócio muda.

## 1. Inventário

### 1.1 Tabelas (20, todas com `company_id NOT NULL` e FKs compostas por `company_id`)

| Tabela | `schema.ts` | Particularidade |
|---|---|---|
| `crm_contacts` | :2014 | |
| `crm_pipelines` | :2046 | |
| `crm_pipeline_stages` | :2061 | |
| `crm_forms` | :2080 | Slug com unicidade **global** (`crm_forms_slug_uq`); lido pelo DEFINER `app_resolve_public_form` (0083:47-53) |
| `crm_lead_entries` | :2118 | Só INSERT hoje; contém dado pessoal |
| `crm_opportunities` | :2167 | |
| `crm_settings` | :2205 | PK `company_id` |
| `crm_meetings` | :2232 | |
| `crm_meeting_participants` | :2277 | Tem DELETE |
| `crm_meeting_reminder_rules` | :2299 | |
| `crm_meeting_reminder_occurrences` | :2315 | |
| `user_notifications` | :2337 | Unicidade global em `occurrence_id`; índice `(company_id, recipient_user_id, created_at desc, id desc)` |
| `crm_meeting_events` | :2354 | Só INSERT |
| `crm_proposal_counters` | :2378 | PK `company_id` |
| `crm_proposals` | :2383 | |
| `crm_proposal_items` | :2423 | |
| `crm_proposal_events` | :2442 | Só INSERT; trigger de imutabilidade (0018:175-177) |
| `crm_proposal_commands` | :2454 | Só INSERT; PK `(company_id, namespace, idempotency_key)` |
| `crm_activities` | :2464 | Só INSERT (6 pontos) |
| `company_logo_files` | :424 | Unicidade global nas chaves do R2; índice único parcial do logo ativo; sem colunas de lease |

- **FKs que cruzam com a 03:** `sales.source_proposal_id → crm_proposals` (FK composta, 0018:123). A verificação de FK ignora o RLS. O CRM não referencia `stored_files`.
- **Triggers:** todos são SECURITY INVOKER.
  - 0051 (`crm_proposal_freeze_header`, `0051_sale_drafts.sql:24`) e 0053 (`crm_form_guard`) só usam NEW e OLD.
  - `crm_proposal_validate_items` (0018:125-147, constraint trigger `DEFERRABLE INITIALLY DEFERRED`) e `crm_proposal_freeze_items` (0018:148-160) leem `crm_proposals` e `crm_proposal_items` filtrando pela `company_id` da própria linha.
  - O trigger adiado roda no COMMIT, dentro da mesma transação, e o `SET LOCAL` ainda vale nesse momento.
- **ON CONFLICT:**
  - contador: `proposals.service.ts:167` e `:290`, DO UPDATE na chave `company_id`;
  - `crm_settings`: `meetings.service.ts:300` e `proposals.service.ts:331`, DO NOTHING na chave `company_id`;
  - ocorrências: `meeting-reminder.service.ts:33`, DO NOTHING, unicidade que inclui `company_id`;
  - notificações: `meeting-reminder.service.ts:56`, DO NOTHING em `occurrence_id` (UUID preso à empresa pela FK composta).

  Todos são seguros sob RLS: a linha em conflito é sempre da empresa do contexto.

### 1.2 Pontos de entrada que já herdam contexto (00 e 01)
- **HTTP do CRM:** `crm.controller`, `forms.controller`, `meetings.controller`, `proposals.controller`, `crm-overview.controller` (multiempresa), `company-logo.controller` e `company-settings`, pelo interceptor dos guards.
- **Nero:** `crm-read-tools`, `meeting-operations`, `proposal-operations`, `proposal-read-tools` e `sale-draft-operations`, pelo registry e pelas ações.
- **Automações de status:** `proposal-sale-link.ts`, chamado por `sales.service.ts:7` (HTTP e Nero) e pelo cancelamento fiscal (`nfse.sale_cancel`, job da R25 da 01). Rodam na transação do chamador.
- **Formulário público:** o DEFINER `app_resolve_public_form` resolve o slug na visualização e na miniatura (o envio, pela R1b), e o trabalho segue no contexto `public` com a empresa (`form-submission.service.ts:20,60,69,98,125`).
- **Logos do usuário:** `company-logo.service.ts:148`, `runAsMember`.
- **Prévia do logo:** `company-logo.service.ts:169`, chamada por `forms.service.ts:173` (HTTP).
- **Processamento por item dos lembretes** (`meeting-reminder.service.ts:42`) **e da limpeza do logo** (`company-logo.service.ts:211`): job por empresa (R25).
- **Relatórios do CRM:** `reports-read.service.ts:147-190` (`lead-entries`, `meetings`, `disqualification-rate`, `loss-rate`) lê com SQL cru `crm_lead_entries`, `crm_opportunities`, `crm_contacts`, `crm_meetings` e `crm_activities`, na transação do chamador: HTTP (`reports.controller`, `reports-overview.controller`) e Nero (`report-tools`, `document-tools`). O `report_scope` junta `companies` por linha (`:17,201`).
- **`users.service.ts:284`:** também usa `kind: 'public'`, no aceite de convite; é da 02 e não toca tabela da 04.

### 1.3 Caminhos que quebram ou mudam com o RLS (origem da E1)
- **Slug** (`forms.service.ts:37-48`, `freeSlug`, usado em `:53` e `:75`): lê os slugs de todas as empresas para sugerir um slug livre e conferir a disponibilidade. Com o RLS, veria só os da própria empresa. A conferência diria "disponível" para um slug ocupado e a criação daria 409 inesperado. **Mudança silenciosa.**
- **Lembretes** (`meeting-reminder.service.ts:37-38`): a seleção dos candidatos roda sem contexto e cruza empresas. Com o RLS, dá `rls_context_missing` e nenhum lembrete é entregue.
- **Limpeza do logo** (`company-logo.service.ts:196-206`): a seleção dos candidatos roda sem contexto. O `storage.remove` (l.218-222) fica dentro da transação, com a linha travada.
- **Envio do logo** (`complete`, `company-logo.service.ts:71-108`): `head`, `read` e dois `put` no R2 dentro da transação, com `FOR UPDATE`. Funciona sob RLS, mas viola a I7, como o `files.complete` da 03.

- **Envio público** (`form-submission.service.ts:114-116`, antes da 04): lê `crm_forms` pelo slug sem contexto, inclusive formulário excluído. Com o FORCE, dá `rls_context_missing` e 500 no POST. O `app_resolve_public_form` não serve: filtra `deleted_at`, e o replay idempotente de um envio aceito depois da exclusão passaria de 200 (`created: false`) para 404.

Não há bug ativo em produção: hoje as tabelas da 04 ainda não têm RLS.

### 1.4 O que não muda
FKs, triggers, ON CONFLICT, numeração de propostas, automações, overviews, o DEFINER do formulário público (só ganha a policy de dono), `app_company_ids()` e as tabelas da 03.

## 2. Decisões (desenho aprovado pelo Pedro em 14/12/2026)

- **Spec única, sem dividir** (20 tabelas, 2 acima do teto de cerca de 18). As tabelas compartilham transações: enviar uma proposta mexe em propostas, oportunidades, atividades e configurações; confirmar uma venda mexe em propostas e oportunidades. A policy é homogênea, e dividir duplicaria seed, checklist e janela.
  - Descartado: dividir em 04a (núcleo, formulários e logo) e 04b (reuniões, notificações e propostas).
- **Slug:** função DEFINER `app_form_slugs_taken(p_prefix text)` que devolve só os slugs, inclusive de formulários excluídos (a unicidade é global). O slug já é público (é a URL).
  - Descartados: repetir a tentativa ao receber 23505 (a conferência de disponibilidade continuaria mentindo) e usar o pool `system` no HTTP.
- **Contexto público (R-a):** nenhum mecanismo no banco. Duas proteções no código:
  - regra de código: `kind: 'public'` só em `form-submission.service.ts` e `users.service.ts`;
  - teste que grava as consultas do fluxo público e confere que as tabelas tocadas estão numa lista permitida.
  - Descartada a R-b (`app_company_ids()` negando o contexto `public`): mexeria na função central e na policy de `services` da 00, porque um erro dentro de uma policy permissiva aborta a consulta mesmo que outra policy permita. O ganho seria pequeno.
- **Notificações (N1):** policy por empresa. O filtro por destinatário continua no serviço (I9), como já faz `notifications()`.
  - Descartada a N2 (destinatário no RLS): transformaria permissão de usuário em regra do RLS para um conteúdo trivial.
- **Lembretes:** a varredura vai para o pool `system`, no padrão `invitation-expiry-candidates.ts`, e devolve só os IDs. O processamento por item continua em job (R25).
- **Logo (L2):** segue o padrão da 03.
  - Limpeza no `system`, com reivindicação atômica (estado de intenção mais lease), R2 fora da transação e finalização condicionada ao lease.
  - `complete()` com lease.
  - Colunas novas e anuláveis: `lease_token` e `lease_until`.
  - Descartado o L1 (só levar a seleção ao `system`), porque manteria travas de linha presas durante chamadas ao R2.
- **Endurecimento:** modo `movimento` (só SELECT e INSERT para o app) em `crm_activities`, `crm_meeting_events`, `crm_proposal_events` e `crm_proposal_commands`. `crm_lead_entries` fica homogênea, porque uma exclusão futura por LGPD não deve depender de trocar a policy.
- **Duas migrations:** a 0090 (aditiva) acompanha a E1 e é implantável sozinha. A 0091 liga o RLS. São os dois próximos livres depois da 03, que terminou na 0089 (`planner_jit_off`, R7b da 03); a Tarefa 0 confirmou em 14/12.
- **Volume:** sem número do Pedro, vale o critério F7 final da 03 (R14). Uma troca de plano no quadro de oportunidades ou nas listagens volta ao Arquiteto com medição.

## 3. Requisitos

**R1. Slug pela função.**
- `forms.service.ts` (`freeSlug`, `:37-48`) passa a obter os slugs ocupados de `app_form_slugs_taken(prefix)`, no lugar do SELECT em `crm_forms`.
- A sugestão, a conferência de disponibilidade (`:53`) e a criação (`:75`) mantêm o comportamento atual: status, mensagens e `RESERVED`.
- A unicidade global continua no banco, como última barreira (o 23505 segue tratado como hoje).

**R1b. Envio público pelo DEFINER.** `FormSubmissionService.submit` resolve o slug por `app_resolve_submission_form(slug)` (R2b), em contexto `public` sem empresa, no lugar do SELECT em `crm_forms`. Como hoje, o replay de um envio aceito continua 200 com `created: false` mesmo com o formulário excluído, e um envio novo para formulário excluído continua 404 (`FORM_NOT_FOUND`, no `submitInTx`). A visualização e a miniatura continuam no `app_resolve_public_form`.

**R2. Função e policy de dono (migration 0090).**
- `app_form_slugs_taken(p_prefix text) RETURNS SETOF text`:
  - `LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public`, começando por `PERFORM public.app_context_kind()` (sem contexto falha com 42501, como `app_resolve_public_form`, 0083:51);
  - corpo: `SELECT slug FROM public.crm_forms WHERE slug LIKE p_prefix || '%'`, escapando `%`, `_` e `\` do prefixo;
  - `REVOKE ALL ... FROM PUBLIC` e `GRANT EXECUTE ... TO gestaonf_app`.
- `crm_forms_owner_definer FOR SELECT TO <dono> USING (true)`, criada no padrão do laço da 0083:70-78, **entra na 0091, junto com o FORCE** (não na 0090: o F1, `catalog-check.ts:96-97`, reprova tabela pendente com qualquer policy). Na fase A, sem FORCE, o dono já lê a tabela e o DEFINER funciona sem ela. Com o FORCE, sem ela o dono deixaria de ver as linhas e o DEFINER quebraria (correção da M3.7 feita na 01).

**R2b. Função do envio (0090).** `app_resolve_submission_form(p_slug text) RETURNS TABLE (form_id uuid, company_id uuid)`, no padrão de `app_resolve_public_form` (0083:47-53): plpgsql, STABLE, SECURITY DEFINER, `search_path = pg_catalog, public`, `PERFORM public.app_context_kind()` e `SELECT f.id, f.company_id FROM public.crm_forms f WHERE f.slug = p_slug LIMIT 1`, sem filtro de `deleted_at`. REVOKE de PUBLIC e EXECUTE só para `gestaonf_app`. Com o FORCE, lê pela `crm_forms_owner_definer` (R2).

**R3. Lembretes no `system`.**
- Arquivo novo: `backend/src/crm/meeting-reminder-candidates.ts`, com `dueOccurrences(now, limit)`.
  - Usa o pool `system` e devolve `{ id, meetingId, companyId }` das ocorrências `PENDING` com `remind_at <= now`, em ordem.
  - Entra na allowlist do F2 com o motivo "varredura de lembretes, Spec 04 R3".
- `MeetingReminderService.dispatchDue` usa essa função no lugar da consulta de `:37-38`. O resto (job por item, travas e estados) não muda.

**R4. Limpeza do logo no `system`.**
- Arquivo novo: `backend/src/companies/company-logo-cleanup.ts` (`CompanyLogoCleanupService.run(limit = 30)`), no pool `system`. Entra no F2 com o motivo "varredura do logo, Spec 04 R4".
- **Candidato:** lease livre e o critério atual de vencimento (`company-logo.service.ts:198-205`), que já inclui `EXPIRED` com `object_deleted_at` nulo.
- **Reivindicação:** um único UPDATE condicionado ao id e ao critério de vencimento. Antes de remover o objeto e a miniatura, a limpeza confere que o arquivo não é o `companies.logo_id` da empresa, como hoje (l.214); o staging vencido do logo em uso continua sendo limpo. O estado de intenção nunca muda um logo `ACTIVE`, e o `setLogo` só ativa arquivos `READY` (l.134), então não ativa um arquivo já reivindicado. A reivindicação grava:
  - o lease (`lease_token`, e `lease_until = agora + LOGO_LEASE_MS`);
  - o estado de intenção: `PENDING` vencido ou `READY` sem uso vencido passam a `EXPIRED`; os demais ficam como estão.
- **R2 fora de transação:**
  - remove o staging se não foi limpo e venceu há mais de 60 s;
  - remove a miniatura e o objeto se `object_deleted_at` é nulo e o estado é `REJECTED`, `EXPIRED` ou `DELETING`.
- **Finalização:** UPDATE condicionado ao token. Grava `staging_cleaned_at` e `object_deleted_at` conforme o que foi removido, muda `DELETING` para `DELETED` e limpa o lease.
- **Falha:** libera o lease (condicionado ao token) e conta em `failed`.
- `CompanyLogoService.cleanup` sai. `company-logo-cleanup-worker.service.ts` passa a chamar o serviço novo.
- O retorno `{ cleaned, failed }` e os logs ficam iguais.

**R5. `complete()` do logo com lease.**
1. Confere a permissão (`requireMembershipPermission`) e o estado, com as mesmas respostas de hoje: `READY` ou `ACTIVE` devolve o arquivo; `READY` vencido ou upload vencido devolve 410.
2. Obtém o lease (`lease_until = agora + LOGO_COMPLETE_LEASE_MS`) num UPDATE condicionado a `PENDING`, não vencido e lease livre. Uma chamada concorrente espera, como hoje espera a trava, e devolve o arquivo se ficar `READY`.
3. Faz `head`, `read`, a normalização e os dois `put` fora de transação, com prazo limitado pelo lease.
4. Finaliza com UPDATE condicionado a `PENDING`, ao token e a `lease_until > agora + margem`.

Erros:
- `ObjectNotUploaded`: libera o lease e devolve 409, com a mensagem atual.
- `InvalidStoredContent`: muda para `REJECTED` (condicionado ao token), registra `company_logo_rejected` e devolve 400, com a mensagem atual.
- Outro erro ou lease perdido: libera o lease e devolve 503 (`unavailable('company_logo_complete', ...)`).

**R6. Colunas de lease (migration 0090).** `company_logo_files.lease_token uuid NULL` e `lease_until timestamptz NULL`, sem default e sem backfill. Valem para o envio e para a limpeza: um ator por arquivo.

**R7. A E1 é implantável sozinha.** A 0090 é aditiva, e o código antigo a ignora. R1, R1b e R2 a R6 funcionam antes e depois da 0091.

**R8. Migration 0091 (RLS):**
- **16 tabelas no modo `company`:** `crm_contacts`, `crm_pipelines`, `crm_pipeline_stages`, `crm_forms`, `crm_lead_entries`, `crm_opportunities`, `crm_settings`, `crm_meetings`, `crm_meeting_participants`, `crm_meeting_reminder_rules`, `crm_meeting_reminder_occurrences`, `user_notifications`, `crm_proposal_counters`, `crm_proposals`, `crm_proposal_items` e `company_logo_files`.
  - Cada uma recebe ENABLE, FORCE, `<t>_app FOR ALL` com a expressão da 0082 e `<t>_system`.
  - `crm_forms` ganha também a `_owner_definer` (R2).
- **4 tabelas no modo `movimento`:** `crm_activities`, `crm_meeting_events`, `crm_proposal_events` e `crm_proposal_commands`.
  - Cada uma recebe ENABLE, FORCE, `<t>_app FOR SELECT`, `<t>_app_insert FOR INSERT` e `<t>_system`.
  - Sem UPDATE e sem DELETE para o app.

**R9. A 0091 não tem mais nada:** sem índice, função, trigger ou backfill. O comentário de reversão fica no topo.

**R10. Catálogo e F1.**
- `PROTECTED` ganha as 20 tabelas.
- `MOVIMENTO_POLICIES` (criado na 03) inclui as 4 tabelas de log.
- O F1 confere `crm_forms` com 3 policies (`_app`, `_system` e `_owner_definer`), num modo próprio ou numa exceção declarada no `catalog-check.ts`.
- `PENDING_LIMIT = 53` (73 da 03 menos 20).
- `rls-catalog.test.ts` passa a listar 46 tabelas protegidas.
- `protectedCompanyTables('04')` cobre as 20.

**R11. Contexto público (R-a).**
- Regra de código no `source-rules.test.ts`: `kind: 'public'` só pode aparecer em `src/crm/form-submission.service.ts` e `src/users/users.service.ts`.
- Teste de tabelas permitidas: grava as consultas (`recordAppQueries`) da visualização, da miniatura do logo e do envio do formulário público, e confere que as tabelas tocadas estão em `PUBLIC_FORM_TABLES`.
  - Lista esperada: `crm_forms`, `crm_contacts`, `crm_lead_entries`, `crm_opportunities`, `crm_pipelines`, `crm_pipeline_stages`, `crm_activities`, `crm_settings`, `company_logo_files`, `companies`, `company_users`, `services`, `accounts` e `company_plans`, mais as tabelas de limite público. `accounts` e `company_plans` são lidas por `companyOperational` (`account-policy.ts:23-27`), a disponibilidade da empresa (Spec Planos RN-26), na visualização e no envio; só leitura, anterior à 04 e confirmada na gravação da Tarefa 12.
  - A lista é confirmada pela gravação na Tarefa 0 do Plan. Incluir tabela nova exige motivo nesta Spec.

**R12. Notificações (N1).** Policy homogênea por empresa. `notifications()` e `read()` continuam filtrando por `recipient_user_id = ctx.userId`.

**R13. Sem mecanismo próprio, com prova por teste:** overview multiempresa do CRM, automações de status, triggers da 0018, 0051 e 0053, contador de propostas e os ON CONFLICT do item 1.1.

**R14. F7 (critério final da 03: R11, R11b e lacuna 3).**
- Seed de volume (UUIDs aleatórios). Por consulta: `compareUnbounded` sem varredura acrescentada; sem Seq Scan nas 20 tabelas; índice que começa por `company_id` com a policy no Index Cond (isenção `pointKeys`: busca pela PK de uma coluna `id`, só em Index Scan e Index Only Scan); as mesmas relações das 20 tabelas com e sem RLS; páginas lidas (`compareBuffers`) com RLS ≤ max(ceil(sem × 1,10), sem + 16); snapshots só com as relações, em `plans/crm/`. Sem comparação de forma do plano e sem `estimateFlip`.
- Consultas cobertas: quadro de oportunidades, listagem de contatos, captações, propostas, agenda de reuniões, caixa de notificações, `crm-overview-opportunities` e as duas com junção por linha com `companies` (risco da R11b da 03): o quadro com período (`inCompanyZone`, `crm-query.ts:13-14`) e o relatório `lead-entries` (`report_scope`).
- O caso `crm-overview-opportunities` sai do `REFERENCE` de `rls-plans.test.ts`. O bloco de referência e o diretório `plans/reference/` são removidos.
- JIT: desligado no banco desde a 0089, inclusive nos bancos de teste. O critério de páginas não depende dele, e a 0091 não mexe em `jit`.
- **Gate:** qualquer caso reprovado para o trabalho e volta ao Arquiteto com os planos e o `EXPLAIN (ANALYZE, BUFFERS)` com e sem RLS. Sem índice novo, sem afrouxar o critério e sem mudar consulta sem decisão (se a causa for a junção com `companies`, a candidata é a correção da R11b da 03).

**R15. Triagem da suíte como app,** no padrão da R12 da 03.
- As fixtures em admin não são convertidas (por exemplo `crm-forms-schema.test.ts` com `asAdmin: true` e `adminContextDatabaseOf` nos kits do Nero). Ficam listadas no Registro.

**R16. Nenhuma regra de negócio muda.** Status HTTP, mensagens e eventos ficam iguais. Diferenças observáveis:
- a sugestão de slug continua correta (era o comportamento de hoje; a R1 o preserva);
- uma segunda conclusão concorrente do logo que espere além do prazo recebe 503.

## 4. Migrations

- **0090 (aditiva, E1):**
  - `ALTER TABLE company_logo_files ADD COLUMN lease_token uuid, ADD COLUMN lease_until timestamptz`;
  - as funções `app_form_slugs_taken` e `app_resolve_submission_form` (R2b), cada uma com o REVOKE e o GRANT.
- **0091 (RLS, E2):** a R8. As 16 tabelas do modo `company` têm 4 comandos cada; as 4 do modo `movimento`, 5 cada (84 ao todo), mais a `crm_forms_owner_definer` (85).
- A 0090 sai do `db:generate` (colunas) com a função acrescentada; a 0091 sai do `--custom`. As duas com `--> statement-breakpoint` entre os comandos e com o `when` crescente em relação à 0089 (1797262741675).

## 5. Arquivos

**Criar:**
- `src/crm/meeting-reminder-candidates.ts` (R3)
- `src/companies/company-logo-cleanup.ts` (R4)
- as duas migrations
- os testes em `tests/rls/`:
  - `crm-seed.ts` (A, A2 e B nas 20 tabelas, mais o volume);
  - `crm-policies.test.ts` (kit nas 20 tabelas e T-R10);
  - `crm-entrypoints.test.ts` (T-R1 a T-R7);
  - `company-logo-system.test.ts` (T-R8 e T-R9);
  - `crm-plans.test.ts` (F7), com os snapshots em `plans/crm/`;
- `tests/rls/volume-kit.ts` (`cloneRows`, movido da 03 para os F7 da 03, da 04 e da 05)

**Modificar:**
- `src/crm/forms.service.ts` e `src/crm/form-submission.service.ts` (R1b)
- `src/crm/meeting-reminder.service.ts`
- `src/crm/crm.module.ts`
- `src/companies/company-logo.service.ts` (`complete` e sai `cleanup`)
- o módulo do logo
- `src/jobs/company-logo-cleanup-worker.service.ts`
- `database/src/schema.ts` (colunas de lease)
- `tests/rls/catalog.ts`, `catalog-check.ts`, `policy-kit.ts`, `rls-catalog.test.ts`, `source-rules.test.ts`, `rls-plans.test.ts` e `links-entrypoints.test.ts` (o teste da R25 de limpeza de logo passa para o serviço novo).
- `tests/rls/sales-finance-seed.ts` (só o import de `cloneRows`)

## 6. Testes

- **T-R1 (público):**
  - visualizar, ler a miniatura e enviar o formulário pela rota pública, como `gestaonf_app`;
  - a visualização devolve `status: 'ACTIVE'` (prova de que `companyOperational` enxerga `accounts` e `company_plans` no contexto `public`; um falso aqui seria silencioso, com 409 `FORM_UNAVAILABLE`);
  - a captação cai na empresa dona do slug;
  - as tabelas tocadas estão em `PUBLIC_FORM_TABLES`;
  - a regra de origem do `kind: 'public'` vale (R11).
- **T-R2 (slug):** com B dona de `contato-x`:
  - a conferência em A devolve `TAKEN`, com uma sugestão livre globalmente;
  - criar em A com `contato-x` devolve a resposta atual de slug ocupado;
  - **o teste roda depois da 0091.**
- **T-R3 (lembretes):**
  - a varredura roda como `gestaonf_system` e acha ocorrências de A e B;
  - cada notificação nasce na empresa certa, com o destinatário certo;
  - uma ocorrência cancelada continua `CANCELED`;
  - **o teste roda depois da 0091.**
- **T-R4 (triggers e contador):** como app, depois da 0091:
  - criar e enviar uma proposta com itens (o trigger adiado roda no COMMIT com o contexto);
  - duas propostas simultâneas na mesma empresa recebem números distintos;
  - a numeração de A e a de B são independentes;
  - mudar o cabeçalho congelado continua dando o erro atual.
- **T-R5 (ON CONFLICT):** sem `42501` em `crm_settings`, nas ocorrências repetidas, na notificação repetida e no contador.
- **T-R6 (notificações):**
  - com contexto A, a leitura não traz linhas de B;
  - `notifications()` não traz notificações de outro destinatário da mesma empresa;
  - `read()` da notificação de outro destinatário devolve 404.
- **T-R7 (automações):**
  - confirmar e cancelar venda pela rota afetam a proposta e a oportunidade da mesma empresa;
  - o cancelamento fiscal em job de A com evento de B não altera o CRM de B.
- **T-R8 (limpeza do logo):**
  - roda como `gestaonf_system` com A e B;
  - durante cada `remove`, uma sonda `FOR UPDATE NOWAIT` do admin consegue a trava e não há contexto;
  - o objeto e a miniatura do logo em uso não são removidos; o staging vencido dele é limpo;
  - duas execuções simultâneas removem cada objeto uma vez;
  - lease ativo não é tocado;
  - uma falha no R2 libera o lease, e a execução seguinte conclui.
- **T-R9 (`complete` do logo):**
  - `head`, `read` e `put` rodam sem a linha travada;
  - duas conclusões simultâneas devolvem o mesmo arquivo `READY`, com um `put` de cada variante;
  - conteúdo inválido dá `REJECTED` e 400;
  - objeto ausente dá 409, com o lease liberado;
  - lease perdido não deixa a linha `READY`.
- **T-R10 (imutabilidade):** como app em A, UPDATE e DELETE nas 4 tabelas de log afetam 0 linhas.
- **T-R11 (relatórios do CRM):** como app, depois da 0091, no padrão do T-V2 da 03: `lead-entries` (JSON e PDF) e `meetings` de A sem as marcas de B; o consolidado `/reports/overview/lead-entries?companyIds=A,A2` traz A e A2, e não B.
- **T-R12 (envio público, R1b):** como app, com `crm_forms` protegida: o envio cria a captação na empresa do slug; depois de excluir o formulário, o replay com a mesma chave devolve a resposta atual (200, `created: false`) e uma chave nova devolve 404 `FORM_NOT_FOUND`. Os testes existentes de replay depois da exclusão (`form-submission.test.ts` e 2 casos de `public-forms-http.test.ts`) ficam verdes sem alteração.
- **Kit:** `assertCompanyIsolation` nas 20 tabelas. Mais **F1**, **F2** (as duas varreduras novas) e **F7** (R14).

## 7. Implantação

### 7.1 Local
1. `npm run infra:up`.
2. E1: `npm run db:migrate` (0090) e os testes.
3. E2: `npm run db:migrate` (0091) e os testes.
4. E3: suíte completa, `backend:typecheck` e `db:check`.
5. Smoke com `backend:dev`:
   - CRM: quadro, contatos, propostas e reuniões;
   - formulário público, com logo;
   - envio de logo;
   - worker: lembretes e limpeza do logo;
   - logs sem `42501` e sem `rls_`.

### 7.2 Neon e Railway (us-east-1)
- **Alvo:** projeto `twilight-wave-71434519`, branch `production`, banco `neondb`.
- **URL de migração:** digitada pelo Pedro em `MIGRATION_DATABASE_URL`, com `GESTAONF_CONFIRM_REMOTE_DB`, na sequência do Plan.
- `PROD_US_DATABASE_URL` e as variáveis `PROD_*` não são lidas pelos agentes.

**Fase A (E1, 0090 aditiva):**
1. Pré-condição: a 03 em produção. A contagem confere com **N = 90** migrations e `ultima` = 1797262741675 (`when` da 0089 `planner_jit_off`).
2. Backup no branch `antes-rls-04-a`.
3. Aplicar a 0090. Não é obrigatório parar `api` e `worker`: a migration é aditiva e o código antigo a ignora.
4. Conferência:
   - 91 migrations;
   - as colunas de lease existem;
   - `app_form_slugs_taken` e `app_resolve_submission_form` existem, com EXECUTE só para `gestaonf_app`.
5. Commit e push da E1 pelo Pedro.
6. Verificação:
   - conferir um slug, criar um formulário e enviar um formulário público;
   - um lembrete entregue;
   - um logo enviado;
   - 15 minutos de logs sem `company_logo_cleanup_failed` repetido.

**Fase B (E2 e E3, 0091):**
1. Pré-condição: a fase A publicada e verificada. A contagem dá **N = 91**, com `ultima` igual ao `when` da 0090 (W90, anotado na fase A).
2. Backup no branch `antes-rls-04`.
3. Janela com `api` e `worker` parados. Aplicar a 0091.
4. Conferência:
   - 92 migrations;
   - as 20 tabelas com ENABLE e FORCE;
   - policies: 2 em cada uma das 15 tabelas do modo `company`, 3 em `crm_forms` e 3 em cada uma das 4 do modo `movimento`.
5. Deploy.
6. Verificação:
   - CRM, formulário público, propostas e notificações;
   - 15 minutos de logs sem `42501` e sem `rls_`.

### 7.3 Docker
O serviço `migrate` aplica a 0090 e a 0091.

### 7.4 Reversão
- **0091, nível A:** NO FORCE e DISABLE nas 20 tabelas. As policies, inclusive a `_owner_definer`, podem ficar.
- **Nível B:** restaurar `production` a partir do branch `antes-rls-04`.
- **Fase A:** reverter o código da E1. A 0090 pode ficar: é aditiva e inócua sem o RLS.

## 8. Critérios de aceite
1. T-R1 a T-R12, o kit nas 20 tabelas, F1, F2 e F7 verdes, com a suíte completa verde.
2. F1 sem desvios, com `PENDING_LIMIT` 53.
3. Nenhuma chamada ao R2 dentro de transação em `company-logo.service.ts` e em `company-logo-cleanup.ts`.
4. Nenhuma consulta sem contexto nas varreduras de lembretes e do logo. As duas estão no `system` e na allowlist.
5. Fase A em produção, com slug, lembrete e logo verificados.
6. Fase B com as 20 tabelas protegidas e 15 minutos de logs limpos.

## 9. Desvios da Spec mestra

- **Exceção 1 (público por slug, com o logo):** confirmada. O DEFINER ganha a policy `crm_forms_owner_definer`, e o envio ganha o DEFINER `app_resolve_submission_form` (R1b e R2b).
- **Exceção 2 (lembretes):** confirmada, com a varredura no `system` (R3).
- **Exceção 3 (automações):** sem mecanismo próprio. Herdam o contexto do chamador.
- **Exceção 4 (triggers e contador):** sem mecanismo próprio. São INVOKER e filtram pela empresa da linha, e o trigger adiado vê o contexto no COMMIT.
- **Exceção 5 (slug e ON CONFLICT):** o ON CONFLICT fica sem mecanismo. O slug ganha o DEFINER `app_form_slugs_taken`.
- **Exceção 6 (contexto público):** fica sem mecanismo no banco. Entram a regra de código e o teste de tabelas permitidas (R-a). `app_company_ids()` não muda.
- **Entram também:**
  - o logo no padrão da 03 (colunas de lease, limpeza no `system`, `complete()` com lease);
  - o modo `movimento` em 4 tabelas de log;
  - duas migrations (aditiva e RLS), com a fase A implantável sozinha;
  - 20 tabelas numa só Spec, acima do teto de cerca de 18, com justificativa na seção 2.

## 10. Contratos

- `app_form_slugs_taken(p_prefix text) RETURNS SETOF text`: DEFINER, EXECUTE só para `gestaonf_app`.
- `app_resolve_submission_form(p_slug text) RETURNS TABLE (form_id uuid, company_id uuid)`: DEFINER, inclusive formulário excluído, EXECUTE só para `gestaonf_app`.
- `MeetingReminderCandidates.dueOccurrences(now: Date, limit?: number): Promise<{ id: string; meetingId: string; companyId: string }[]>`.
- `CompanyLogoCleanupService.run(limit?: number): Promise<{ cleaned: number; failed: number }>`. `CompanyLogoService.cleanup` sai.
- `CompanyLogoService.complete`: mesma assinatura e mesmas respostas, mais o 503 da R16.
- `company_logo_files`: ganha `lease_token` e `lease_until`, anuláveis.
- Nenhuma mudança de API HTTP ou de evento.

## 11. Riscos

| Risco | Mitigação |
|---|---|
| Sugestão de slug errada em silêncio | R1 na fase A; T-R2 depois da 0091 |
| POST público com 500 sob FORCE; replay depois da exclusão virando 404 | R1b e R2b na fase A; T-R12 e testes de replay existentes |
| Lembretes e limpeza do logo parando | Varreduras no `system` na fase A; T-R3 e T-R8 |
| Trigger adiado sem contexto no COMMIT | T-R4 como app |
| Disputa entre limpeza e envio do logo | Lease único, finalização por token; T-R8 e T-R9 |
| Apagar o logo em uso | Conferência de `companies.logo_id` antes de remover o objeto; `ACTIVE` não muda na reivindicação; T-R8 |
| Subestimativa no quadro ou nas listagens | F7 com gate |
| Fixtures em admin escondendo caminho sem contexto | Testes novos como app; inventário no Registro |
| Contexto público mais largo que o necessário | R11 (regra de código e lista permitida) |
| Exclusão de lead por LGPD no futuro | `crm_lead_entries` sem endurecimento |
| Ordem de implantação (0090 antes do código da E1) | Fase A: migration, depois o push |

## 12. Fora do escopo

- Restringir o contexto `public` no banco (R-b).
- Destinatário no RLS das notificações (N2).
- Converter as fixtures em admin.
- Tabelas de cobrança (Spec 10), WhatsApp (07a e 07b), fiscal (05) e e-mail (06).
- Índices novos sem evidência do F7.
- Avatar do perfil (`profile-avatar-cleanup-worker`), que não é tabela da 04.
- `company_plans` (Spec 10): a policy tem de permitir que o contexto `public` com a empresa do formulário leia a linha dessa empresa. Sem isso, `companyOperational` dá falso sem erro e o formulário público fica indisponível (409 `FORM_UNAVAILABLE`). O T-R1 da 04 detecta essa regressão e deve rodar na implantação da Spec 10.
