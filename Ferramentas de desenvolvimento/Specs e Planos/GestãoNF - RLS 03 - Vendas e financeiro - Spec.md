# GestãoNF - RLS 03 - Vendas e financeiro - Spec

- **Lote:** 2
- **Depende de:** Lote 1 em produção (Specs 00, 01 e 02; migrations 0082 a 0087 aplicadas no Neon us-east-1)
- **Spec mestra:** [[GestãoNF - RLS - Spec Mestra]] (§6, linha 03; §7, mapa)
- **Status:** aprovada pelo Pedro em 14/12/2026, com o Plan

## 0. Objetivo

Proteger com RLS as 14 tabelas de vendas, recebíveis, financeiro manual, anexos e configurações da empresa. Antes, corrigir três caminhos que acessam `stored_files` sem contexto ou com I/O externo dentro de transação:
1. a mídia recebida pelo Nero, **quebrada em produção desde a 0083**;
2. a limpeza de arquivos;
3. a conclusão do upload.

Nenhuma regra de negócio muda.

## 1. Inventário

### 1.1 Tabelas (14, todas com `company_id NOT NULL`)
`stored_files`, `sale_order_codes`, `sales`, `sale_items`, `sale_installments`, `receivables`, `receivable_movements`, `finance_manual_entries`, `finance_manual_installments`, `finance_manual_movements`, `finance_manual_commands`, `sale_status_history`, `sale_reference_history`, `company_settings`.

- O código só insere em `receivable_movements`, `finance_manual_movements` e `finance_manual_commands`. Não há UPDATE nem DELETE nessas três.
- Os históricos de venda, `sales`, `sale_items`, `sale_installments` e `receivables` têm DELETE (descarte de rascunho).
- `company_settings` tem PK `company_id` e não tem coluna `id`.
- `sale_order_codes` e `finance_manual_commands` têm PK composta que começa por `company_id`.
- As FKs entre essas tabelas são compostas e incluem `company_id`.
- A única FK simples de entrada é `whatsapp_inbox_events.stored_file_id`, que pertence à 07b.
- `stored_files.staging_key` e `object_key` têm unicidade global. Os valores contêm UUIDs aleatórios.
- ON CONFLICT: `finance-manual.service.ts:69` tem alvo com `company_id`, e `company-settings.service.ts:28` usa a PK `company_id`. Os dois são seguros.
- Nenhum trigger lê essas tabelas. A 0051 só redefine `crm_proposal_freeze_header`, que lê NEW/OLD de `crm_proposals`.

### 1.2 Pontos de entrada que já herdam contexto (00 e 01)
- HTTP: interceptor do `CompanyGuard` e do `CompanyScopeGuard`, inclusive nas rotas multiempresa:
  - `sales-overview` e `finance-overview` (`listForCompanies(request.companyIds)`);
  - `reports-overview` (`request.companyActors`);
  - CSV em `repeatable read` (`reports-read.service.ts:339-354`) e PDF.
- Ferramentas e ações do Nero (`registry.ts:17`, `action.service.ts:124,329`). Suporte (HTTP).
- `nfse-worker`: `inCompany` nas linhas 81, 109 e 117 cobre os 4 tópicos, inclusive `nfse.sale_cancel` → `saleCancellation.apply` (contexto job, R25 da 01).
- `accountant-xml` (varredura no `system` em `accountant-xml-candidates.ts`, que lê `company_settings`; processamento por empresa em contexto job), lembretes, `email-dispatch` e `whatsapp-document-access`. O `nfse-followup` **não** está coberto (§1.3b).

### 1.3 Achado: mídia do Nero sem contexto (origem da E1)
`nilo.service.ts:527-541` (`storeMedia`, `hasStoredMedia`) chama `ReceivedMediaService.storePending` e `hasStored` sem nenhum `runWithContext` na pilha.

O efeito em produção depois da 0083: `storePending` → `storeOne` → `FilesService.storeReceivedFile` → `access()` faz SELECT em `company_users` como `gestaonf_app` sem contexto. Sem linhas ou com erro, a consulta lança uma exceção que não é `FileRejected`, `storeOne` cai em `reject('FAILED')`, e o evento fica `FAILED` com recusa ao usuário. **Nenhum arquivo enviado ao Nero é guardado desde 13/12.**

Os testes não pegaram porque `nero-multicompany-kit.ts:115` (`FakeFiles`) sobrescreve `storeReceivedFile` e `nero-test-kit.ts` usa `OfflineMedia`, que falha antes no download. Com a 0088, `hasStored` (que junta `stored_files`) também passaria a falhar com `rls_context_missing`.

### 1.3b Achado: acompanhamento de NFS-e do Nero lê `sales` sem contexto
`NeroNfseFollowupService.facts()` (`assistant/fiscal/nfse-followup.service.ts:124-146`) junta `sales` (`:131` e `:137`) pelo `gestaonf_app`, na cadeia `sweep` → `process` → `facts`, sem `runWithContext`. Os contextos do arquivo são outros: `access()` (`:167`, só `companies`) e `loadExecutionContext` (fuso).

Com a 0088:
- `facts` lança `rls_context_missing`;
- o `sweep` conta a falha e, na quinta, encerra o acompanhamento `CANCELED/FAILED` sem aviso ao usuário (log `nero_nfse_followup_failed`).

`tests/nero-nfse-followup.test.ts` roda o varredor como app, mas só pegaria o problema depois da 0088. Nenhum outro leitor das 14 tabelas fora de HTTP e Nero está sem contexto: os workers de `jobs/` foram conferidos.

### 1.4 I/O externo dentro de transação em `stored_files`
- `FilesService.complete` (`files.service.ts:229-260`) faz `head`, `read` e `put` no R2 dentro da transação, com a linha travada.
- `FilesService.cleanup` (`:349-380`) seleciona candidatos sem contexto (cruza empresas) e chama `storage.remove` dentro da transação por candidato.
- Com a 0088, `cleanup` falharia com `rls_context_missing`. `complete` continuaria a funcionar no HTTP, mas viola a I7.

### 1.5 O que não muda
FKs, ON CONFLICT, triggers, índices (conferidos na Tarefa 0 do Plan), numeração (`sales.service.ts:194-196`), cancelamento fiscal, overviews, relatórios, a limpeza de logo e de avatar (outras tabelas) e as tabelas de cobrança (Spec 10).

## 2. Decisões (desenho aprovado pelo Pedro em 14/12/2026)

- **B1:** a policy de `stored_files` é homogênea (`company_id`), sem regra por criador. O escopo de "upload só de quem enviou" (P6) continua no serviço (`scope()`, I9).
- **A1:** overviews e relatórios ficam sem mecanismo próprio. O contexto do guard já limita a empresa, e T-V1 e T-V2 provam.
- **C1:** a numeração fica sem mecanismo. A PK `(company_id, order_code)` faz a colisão ser por empresa, a RLS não muda o comportamento, e T-V6 prova.
- **D1:** o cancelamento fiscal herda a R25 da 01 (`inCompany` no worker). T-V5 prova.
- **E1:**
  - a limpeza de arquivos vai para o pool `system`, com reivindicação atômica, R2 fora de transação e finalização condicionada ao lease;
  - `complete()` ganha lease, com o I/O fora da transação, como `storeReceivedFile`;
  - descartado: contexto job por item, como na limpeza de logo. A seleção cruza empresas de qualquer forma, e com o I/O fora da transação o job por item só envolveria dois UPDATEs por id, sem ganho de isolamento.
- **Lease único por arquivo:** as colunas `put_lease_token` e `put_lease_until` passam a valer como lease de operação no objeto. Envio do Nero, conclusão do upload e limpeza se excluem por elas.
  - Sem coluna nova, então a E1 não tem migration.
  - Descartado: colunas de lease separadas para a limpeza. Exigiriam migration na E1 e deixariam dois leases para coordenar no mesmo objeto.
- **Endurecimento:** `receivable_movements`, `finance_manual_movements` e `finance_manual_commands` recebem só SELECT e INSERT para `gestaonf_app`. Imutabilidade garantida no banco, coerente com o uso atual.
- **Mídia do Nero:** o contexto entra no `ReceivedMediaService` (`storePending` e `hasStored`), não no `nilo.service.ts`.
  - Motivo: o serviço é o dono do acesso ao banco e da empresa da mídia, e cobre qualquer chamador futuro.
  - Descartado: envolver as duas chamadas no `nilo.service.ts`, que deixaria o serviço dependente da disciplina de cada chamador.
- **Volume:** sem número do Pedro, vale o critério F7 da 00. Mais trabalho com RLS (páginas lidas acima do limite da R11) nas listagens de vendas ou recebíveis volta ao Arquiteto com medição (gate da E3).
- **Etapas:** a E1 é implantável sozinha, antes da 0088, e corrige produção.

## 3. Requisitos

**R1. Mídia do Nero com contexto.**
- `ReceivedMediaService.storePending` e `hasStored` executam o corpo em `runWithContext(tenantContextOf(ctx), ...)`, ou seja, contexto `user` com `userId = ctx.userId` e `companyIds = [ctx.companyId]`.
- Origem (I5): a empresa vem de `soleCompany(eligible)`, resolvida pelos vínculos do usuário, e `canReceive` a confere de novo.
- Não mudam: `inspect`, `materialize`, `release`, `resolve` (as operações do Nero já os chamam com contexto) e `register(tx, ...)` (só grava `whatsapp_inbox_events`, da 07b).
- Recusas, mensagens e eventos de log ficam iguais.

**R1b. Acompanhamento de NFS-e do Nero com contexto.**
- `facts(row)` executa o corpo atual, renomeado para `readFacts`, em `runWithContext({ kind: 'job', userId: null, companyIds: [row.companyId] }, ...)`.
- Origem (I5): `row.companyId`, da linha lida, gravado pela ação do Nero confirmada no contexto do usuário. É o mesmo mecanismo do `inCompany` do `nfse-worker` (R25 da 01, D1).
- O contexto é `job`, não `user`, porque os fatos não agem pelo usuário. A autoridade dele continua conferida em `access()`, antes de qualquer envio.
- Não mudam: as consultas de `facts`, nem `sweep`, `recordFailure`, `origin`, `predecessor`, `access` e `close`, cujas tabelas `nero_*`, `whatsapp_*` e `assistant_actions` são de outras Specs.

**R2. Limpeza de arquivos no `system`.**
- Arquivo novo `backend/src/files/file-cleanup.ts` (`FileCleanupService.run(limit = 30)`) no pool `system`. Entra na allowlist F2 com o motivo "varredura de arquivos, Spec 03 R2".
- **Candidato** (critério "vencido"): lease livre E um dos seguintes:
  - staging não limpo com `expires_at` mais `CLEANUP_GRACE_MS` vencido;
  - `DELETING`;
  - `READY` sem venda com `unattached_expires_at` vencido;
  - `EXPIRED` com `object_deleted_at` nulo (reivindicado e não concluído).
- **Reivindicação:** um único UPDATE condicionado ao id e ao critério "vencido". Ele grava o lease (`token`, `agora + PUT_LEASE_MS`) e o estado de intenção:
  - `READY` sem venda vencido → `EXPIRED`;
  - `PENDING` → `EXPIRED`;
  - os demais estados ficam como estão.
- **I/O:** o R2 é chamado fora de transação. O staging é removido se não estiver limpo e vencido. O objeto final é removido se `object_deleted_at` for nulo e o estado for `DELETING`, `REJECTED` ou `EXPIRED`.
- **Finalização:** UPDATE condicionado ao mesmo token. Grava `staging_cleaned_at` e `object_deleted_at` conforme o que foi removido, muda `DELETING` → `DELETED` e limpa o lease.
- **Falha no R2:** o lease é liberado (condicionado ao token) e o arquivo volta a ser candidato. A remoção no R2 é idempotente.
- `FilesService.cleanup` sai. `FileCleanupWorkerService` passa a chamar `FileCleanupService.run()`.
- Ficam iguais: o retorno `{ cleaned, failed }` e os eventos de log `files_cleanup`, `files_cleanup_failed` e `file_cleanup_failed`.

**R3. `complete()` com lease.**
1. Confere o acesso e o estado (READY válido → devolve o arquivo; não PENDING ou vencido → 410, com a mensagem atual).
2. Obtém o lease pelo mesmo mecanismo de `storeReceivedFile` (`acquirePutLease`, renomeado de `acquireReceivedPut`), com duração `COMPLETE_LEASE_MS = 2 × R2_PUT_TIMEOUT_MS + CLEANUP_GRACE_MS`, porque há leitura e gravação.
3. Faz `head`, `read`, validação e `put` fora de transação. O `put` tem timeout limitado pelo prazo do lease.
4. Finaliza com UPDATE condicionado a `status = 'PENDING'`, ao token e a `put_lease_until > agora + CLEANUP_GRACE_MS`.

Erros:
- `ObjectNotUploaded` → libera o lease e devolve 409, com a mensagem atual.
- `InvalidStoredContent` → `REJECTED` condicionado ao token e 400, com a mensagem atual.
- Outro erro ou lease perdido → libera o lease e devolve 503 (`unavailable('complete_upload', ...)`).

Uma chamada concorrente espera o lease, como hoje espera a trava da linha, e devolve o arquivo se ficar READY. Se a espera passar de `R2_PUT_TIMEOUT_MS`, devolve 503 com a mensagem atual de armazenamento indisponível.

**R4. E1 sem migration.** R1, R1b, R2 e R3 funcionam antes e depois da 0088 e são implantadas sozinhas (7.2, fase A).

**R5. Migration 0088 (`rls_sales_finance`), 11 tabelas no modo `company`:**
`stored_files`, `sale_order_codes`, `sales`, `sale_items`, `sale_installments`, `receivables`, `finance_manual_entries`, `finance_manual_installments`, `sale_status_history`, `sale_reference_history`, `company_settings`.

Cada uma recebe ENABLE, FORCE, `<t>_app FOR ALL TO gestaonf_app USING/WITH CHECK (company_id = ANY ((SELECT public.app_company_ids())::uuid[]))` e `<t>_system FOR ALL TO gestaonf_system USING (true) WITH CHECK (true)`, com o mesmo texto da 0082.

**R6. 3 tabelas no modo `movimento`:** `receivable_movements`, `finance_manual_movements` e `finance_manual_commands`.
- Cada uma recebe ENABLE, FORCE, `<t>_app FOR SELECT` (USING da R5), `<t>_app_insert FOR INSERT` (WITH CHECK da R5) e `<t>_system`.
- Sem policy de UPDATE nem DELETE para `gestaonf_app`. Esses comandos afetam 0 linhas, sem erro.

**R7. A 0088 não tem mais nada:** sem índice, função, trigger ou backfill. Comentário com a reversão no topo.

**R7b. JIT desligado no banco (migration 0089, `planner_jit_off`).**
- Conteúdo: só `ALTER DATABASE <banco atual> SET jit = off`, via `DO` com `current_database()`. Vale para as sessões novas de todos os papéis.
- Motivo: a policy `= ANY (InitPlan)` não tem estimativa e infla o custo dos planos (ledger: de 50.881 para 199.950). Com isso o JIT dispara em consultas curtas. Medido em 14/12 com volume: o ledger vai de 137 para 334 ms com JIT e fica em 143 ms sem JIT, com mesmos buffers.
- Reversão: `ALTER DATABASE <banco> RESET jit`, independente da 0088.

**R8. Catálogo e F1.**
- `PROTECTED` ganha as 14 tabelas (11 em `company`, 3 em `movimento`), e `RlsMode` ganha `'movimento'`.
- `catalog-check.ts` confere o modo `movimento` por `MOVIMENTO_POLICIES` (padrão de `CONTRATACAO_POLICIES`).
- `PENDING_LIMIT = 73` (87 − 14). O `rls-catalog.test.ts` passa a listar 26 protegidas.
- `protectedCompanyTables(spec?)` passa a filtrar pela Spec.

**R9. Sem mecanismo (A1, C1, D1).** Overviews, relatórios (CSV e PDF), numeração e cancelamento fiscal não ganham mecanismo de RLS e são provados por T-V1, T-V2, T-V5 e T-V6. A única mudança de código nesses caminhos é a consulta do ledger (R11b): desempenho, com o mesmo resultado.

**R10. Nenhuma regra de negócio muda.** Status HTTP, mensagens e eventos ficam iguais. A única diferença observável é a de R3: uma segunda conclusão concorrente que espera mais de 30 s recebe 503 em vez de esperar a trava.

**R11. F7 (critério da 00 E5).**
- Seed de volume, `compareUnbounded` (sem varredura sem limite acrescentada pela RLS) e snapshots em `plans/sales-finance/`.
- Consultas cobertas: listagem de vendas, listagem de recebíveis, ledger do overview financeiro, relatório de vendas e listagem de arquivos.
- **Regra do índice:** todo nó sobre índice das 14 tabelas usa índice iniciado por `company_id`, com a policy no Index Cond. A exceção é a busca pontual (`Index Scan` ou `Index Only Scan`) pela PK de uma coluna `id`, que lê no máximo uma linha por laço (decisão de 14/12).
- **Relações:** as tabelas da 03 acessadas pela consulta (plano com `enable_seqscan = off`) são as mesmas com e sem RLS. O tipo do nó e o nome do índice não entram: o planner troca Bitmap por Index Scan e desempata índices por empresa sem custo, inclusive sem RLS (medido em 14/12).
- **Gate (trabalho):** páginas lidas (`EXPLAIN (ANALYZE, BUFFERS)`, transação desfeita, configurações de produção) com RLS ≤ `max(ceil(sem × 1,10), sem + 16)`. Medido em 3 bancos novos: razão ≤ 1,02 e no máximo +5 páginas.
- Uma falha em qualquer consulta para o trabalho e volta ao Arquiteto com medição. Isso inclui páginas, relações, `addedByRls` ou a regra do índice, e vale com prioridade para as listagens de vendas e recebíveis.
- Os snapshots guardam só as relações ordenadas por consulta.

**R11b. Ledger: "hoje" por empresa num CTE materializado.**
- Em `finance-ledger.service.ts`, `candidates()` deixa de juntar `companies` a cada linha da projeção. O "hoje" de cada empresa (`(now AT TIME ZONE COALESCE(timezone, 'America/Sao_Paulo'))::date`) sai de `company_day AS MATERIALIZED (... FROM companies WHERE id IN (<empresas pedidas>))`, e a projeção junta com esse CTE.
- Motivo: com a policy de `companies` (InitPlan sem estimativa, 00 §10), o planner às vezes escolhia uma busca por PK por linha. Medido: 7.506 laços e +14,7 mil páginas (+36%) num ledger de 7,5 mil linhas, em 2 de 5 bancos. Com o CTE, `companies` é lida uma vez, qualquer que seja o tipo de junção.
- Mesmo resultado: `company_today`, `is_overdue`, filtros, ordenação e resumo não mudam. A policy de `companies` continua valendo dentro do CTE. Prova: T-V10, mais a igualdade byte a byte medida em 8 bancos.

**R12. Triagem da suíte como app (padrão da 02, Tarefa 9):**
- chamada direta ou preparo: corrige só o teste;
- erro de RLS em `app.inject`, no Nero, em worker ou em job: é caminho de produção, para e reporta;
- comportamento diferente sem erro de RLS: para.

Fixtures em admin (`adminContextDatabaseOf`, `{ db } as unknown`) não são convertidas nesta Spec. Ficam listadas no Registro.

## 4. Migration 0088
- Gerada com `npm run db:generate -w backend/database -- --custom --name=rls_sales_finance`, com `--> statement-breakpoint` entre os comandos.
- O `when` deve ser maior que 1797181975235 (0087).
- Ordem: as 11 da R5, depois as 3 da R6.
- Reversão no topo: NO FORCE e DISABLE nas 14 tabelas; as policies podem ficar.
- **0089 (`planner_jit_off`):** gerada com `--custom --name=planner_jit_off`, com `when` maior que o da 0088. Só a R7b.

## 5. Arquivos

**Criar:**
- `backend/src/files/file-cleanup.ts`: limpeza no `system` (R2);
- `backend/database/drizzle/0088_rls_sales_finance.sql`: R5 a R7;
- `backend/database/drizzle/0089_planner_jit_off.sql`: R7b;
- `backend/tests/rls/nero-media-context.test.ts`: T-V4;
- `backend/tests/rls/file-cleanup-system.test.ts`: T-V3;
- `backend/tests/rls/files-complete-lease.test.ts`: T-V8;
- `backend/tests/rls/sales-finance-seed.ts`: A e B nas 14 tabelas, mais o volume;
- `backend/tests/rls/sales-finance-policies.test.ts`: kit nas 14 tabelas e T-V7;
- `backend/tests/rls/sales-finance-entrypoints.test.ts`: T-V1, T-V2, T-V5 e T-V6;
- `backend/tests/rls/sales-finance-plans.test.ts`, com `plans/sales-finance/*.json`: F7.

**Modificar:**
- `assistant/media/received-media.service.ts` (R1);
- `assistant/fiscal/nfse-followup.service.ts` (R1b);
- `tests/nero-nfse-followup.test.ts` (T-V9; simulação temporária da R5 em `sales` até a 0088);
- `files/files.service.ts` (R3; sai `cleanup`; exporta `databaseNow`, `PUT_LEASE_MS` e `putLeaseAvailable`);
- `files/files.module.ts`;
- `jobs/file-cleanup-worker.service.ts`;
- `finance/finance-ledger.service.ts` (R11b);
- `tests/helpers/nero-multicompany-kit.ts` (modo `storage: 'real'`);
- `tests/rls/catalog.ts`, `catalog-check.ts`, `policy-kit.ts`, `rls-catalog.test.ts`, `rls-pilot-policies.test.ts` e `source-rules.test.ts`;
- `tests/rls/migrations-owner.test.ts` (R7b no F8).

## 6. Testes
- **T-V1 (overviews):** com contexto da empresa A, `listForCompanies([A, B])` (vendas e financeiro) devolve só A. Pela rota, um usuário de A e B vê as duas, e um usuário só de A com `companyIds=A,B` continua recebendo a resposta atual do guard.
- **T-V2 (relatórios):** CSV e PDF pela rota, para um usuário de A, não contêm dados de B. O serviço chamado com contexto A pedindo B devolve vazio ou o erro atual.
- **T-V3 (limpeza):**
  - roda como `gestaonf_system` e limpa A e B;
  - durante cada `remove`, a linha não está travada (sonda `FOR UPDATE NOWAIT` do admin) e não há contexto;
  - duas execuções concorrentes removem cada objeto uma vez;
  - lease ativo e READY com venda não são tocados;
  - falha no R2 libera o lease e a execução seguinte conclui.
- **T-V4 (mídia do Nero):**
  - pelo `nilo.processInboxEvent` com `FilesService` real como `gestaonf_app`, o evento fica `STORED` e o arquivo `READY` na empresa;
  - o `put` ocorre no contexto `user` da empresa;
  - `hasStored` sem contexto do chamador devolve `true`;
  - **falha antes da R1**, e roda de novo depois da 0088.
- **T-V5 (cancelamento fiscal):** `saleCancellation.apply` em contexto job de A com uma venda de B não altera B.
- **T-V6 (numeração):** com B tendo o código `12345`, A grava `12345`. Em A, repetir o próprio código dá `23505`.
- **T-V7 (imutabilidade):** como app em A, UPDATE e DELETE nas 3 tabelas de movimento afetam 0 linhas, e o INSERT funciona.
- **T-V8 (`complete`):**
  - `head`, `read` e `put` sem a linha travada;
  - dupla conclusão concorrente devolve o mesmo arquivo READY, com um `put`;
  - conteúdo inválido dá `REJECTED` e 400;
  - objeto ausente dá 409, com o lease liberado;
  - lease perdido não deixa a linha READY.
- **T-V10 (ledger, "hoje" por empresa):** com A em `America/Sao_Paulo` e A2 em `Pacific/Kiritimati` (UTC+14), o ledger multiempresa devolve o `companyToday` de cada empresa no próprio fuso. Uma parcela em aberto vencida ontem (no fuso da empresa) é `isOverdue` e entra no `overdueAmount`. Uma que vence hoje não entra. **Verde antes e depois da R11b** (caracterização).
- **T-V9 (acompanhamento de NFS-e):** `tests/nero-nfse-followup.test.ts`, com o varredor como `gestaonf_app`, passa com `sales` sob a policy da R5 (simulada na base do teste até a 0088, real depois). **Falha antes da R1b.**
- **Kit:** `assertCompanyIsolation` nas 14 tabelas. **F1** (catálogo), **F2** (allowlist) e **F7** (R11).

## 7. Implantação

### 7.1 Local
- `npm run infra:up`.
- E1: testes.
- E2: `npm run db:migrate` (Docker local, `DATABASE_URL`) e testes.
- E3: suíte completa, `backend:typecheck` e `db:check`.

### 7.2 Neon + Railway (us-east-1)
**Fase A (E1, sem migration, antecipada):**
1. O Pedro faz o commit e o push da E1. O Railway publica `api` e `worker`.
2. Verificação:
   - um PDF enviado ao Nero fica guardado;
   - logs sem `nero_media_store_failed`, sem `nero_nfse_followup_failed` e sem `file_cleanup_failed` repetido por 15 minutos.

**Fase B (0088):**
- Alvo: projeto `twilight-wave-71434519`, branch `production`, banco `neondb`.
- Conferência: `drizzle.__drizzle_migrations` com **N = 88** e `ultima = 1797181975235`.
- Backup num branch `antes-rls-03`. A fase B aplica a 0088 e a 0089 (N final = 90).
- Janela com `api` e `worker` parados.
- `MIGRATION_DATABASE_URL` mais `GESTAONF_CONFIRM_REMOTE_DB`, na sequência do Plan.
- Conferência das 14 tabelas, deploy e 15 minutos de logs sem `42501`, `rls_*` e `nero_nfse_followup_failed`.

### 7.3 Docker
O serviço `migrate` aplica a 0088.

### 7.4 Reversão
- **Fase A:** reverter o commit da E1. O bug da mídia volta, então não é recomendado.
- **0088, nível A:** NO FORCE e DISABLE nas 14 tabelas, por SQL do dono.
- **Nível B:** restaurar o branch `antes-rls-03`.
- A E1 continua válida sem a 0088.
- **0089:** `ALTER DATABASE neondb RESET jit`. É independente da 0088 e não precisa de redeploy.

## 8. Critérios de aceite
1. T-V1 a T-V10, o kit nas 14 tabelas, F1, F2 e F7 verdes, com a suíte completa verde.
2. T-V4 e T-V9 registrados vermelhos antes da R1 e da R1b.
3. F1 sem desvios, com `PENDING_LIMIT` 73.
4. Nenhuma chamada ao R2 dentro de transação em `files.service.ts` e `file-cleanup.ts`.
5. Fase A em produção com um PDF guardado pelo Nero.
6. Fase B com as 14 tabelas em ENABLE e FORCE e 15 minutos de logs limpos.
7. Banco com `jit=off` (`pg_db_role_setting`) local, no F8 e em produção. `show jit` do papel app dá `off`.

## 9. Desvios da Spec mestra
- **Exceções 1, 2, 5 e 6 da linha 03 sem mecanismo próprio:**
  - overviews e relatórios herdam o contexto do guard (A1);
  - o cancelamento fiscal herda a R25 da 01 (D1);
  - a numeração é por empresa pela PK (C1);
  - a 0051 não lê nenhuma tabela da 03.
- **Exceção 3:** confirmada e ampliada. A limpeza no `system` usa o lease único, e o `complete()` também ganha lease (I7).
- **Exceção 4:** o mecanismo é o contexto `user` no `ReceivedMediaService`, e corrige um bug em produção.
- **Entra o endurecimento:** só SELECT e INSERT nas 3 tabelas de movimento.
- **Configuração do planner:** a Spec mestra não previa a R7b. A subestimativa da 00, §10, ganhou custo real pelo JIT, que é desligado no banco.

## 10. Contratos
- `FileCleanupService.run(limit?: number): Promise<{ cleaned: number; failed: number }>`.
- `FilesService.cleanup` é removido.
- `FilesService.complete(ctx, id)`: mesma assinatura e mesmas respostas, mais o 503 da R10.
- `RlsMode` passa a `'company' | 'vinculos' | 'contratacao' | 'movimento'`.
- `protectedCompanyTables(spec?: string)`.
- Nenhuma mudança de API HTTP, evento ou tabela.

## 11. Riscos
| Risco | Mitigação |
|---|---|
| Mídia do Nero sem contexto em produção agora | Fase A antecipada; T-V4 vermelho → verde |
| Acompanhamento de NFS-e do Nero sem contexto (§1.3b) | R1b na fase A; T-V9 vermelho → verde; `nero_nfse_followup_failed` nos logs das fases A e B |
| Subestimativa do `= ANY` sobre InitPlan aumenta o trabalho das listagens | F7 com volume; gate da R11 por páginas lidas; relações iguais com e sem RLS |
| Custo inflado pela policy dispara o JIT (ledger 2,4x) | R7b (0089); `show jit` no F7 e `setconfig` no F8 |
| Junção com `companies` por linha no ledger (estimativa da policy da 01) | R11b (CTE materializado); gate de páginas da R11; T-V10 |
| Fixtures em admin escondem um caminho sem contexto (motivo da 00 E5) | T-V4, T-V5 e T-V8 como app; triagem R12; fixtures listadas no Registro |
| Limpeza e envio disputando o mesmo objeto | Lease único; finalização por token; T-V3 e T-V8 |
| `remove` do R2 passa do prazo do lease | Remoção idempotente; finalização por token; o perdedor conta como `failed` |
| CSV com `repeatable read` aberto durante o stream (I7) | Fora do escopo; recomendação separada |
| Tabelas de cobrança ainda pendentes | Spec 10 |
| FK simples `whatsapp_inbox_events.stored_file_id` | 07b |
| Eventos de mídia marcados FAILED desde 13/12 | O usuário reenvia; contagem opcional, só leitura, com autorização do Pedro |

## 12. Fora do escopo
- CSV do relatório fora de transação.
- Converter as fixtures admin da 05.
- Reprocessar eventos de mídia FAILED.
- Tabelas de cobrança (Spec 10), `whatsapp_*` (07a e 07b) e fiscal (05).
- Índices novos sem evidência do F7.
