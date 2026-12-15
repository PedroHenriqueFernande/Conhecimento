# GestãoNF - RLS 05 - Fiscal - Spec

- **Lote:** 2
- **Depende de:** Lote 1 em produção (0082 a 0087), Spec 03 (0088 e 0089) e Spec 04 (0090 e 0091) implantadas antes.
  - Dependências de domínio com a 03: FKs de `nfse_dps` e `nfse_previews` para `sales`, o cancelamento fiscal (`nfse.sale_cancel`) e a R1b do acompanhamento de NFS-e do Nero.
  - Com a 04: só a numeração das migrations e o `PENDING_LIMIT`.
- **Spec mestra:** [[GestãoNF - RLS - Spec Mestra]] (§6, linha 05; §7, mapa)
- **Status:** aprovada pelo Pedro em 14/12/2026 (inclusive B3: confirmar aviso de empresa sem acesso dá 404)

## 0. Objetivo

Proteger com RLS as 14 tabelas fiscais: certificados, séries, perfis tributários, NFS-e e envio de XML ao contador. Antes de ligar o RLS, corrigir três caminhos que quebrariam com ele e levar ao pool `system` o que cruza empresas no worker de NFS-e:
1. o claim e as transições de estado do outbox `nfse.*`;
2. a varredura de alertas.

Nenhuma regra de negócio muda. Hoje não há usuários em produção.

## 1. Inventário

### 1.1 Tabelas (14, todas com `company_id NOT NULL`, nenhuma filha sem `company_id`)

| Tabela | `schema.ts` | Particularidade |
|---|---|---|
| `company_fiscal_certificates` | :328 | `encrypted_payload` (AES-256-GCM, AAD `companyId:id:keyId`); único parcial `one_active_uq` (empresa, ACTIVE) |
| `company_fiscal_certificate_events` | :351 | Só INSERT; FKs `restrict` |
| `nfse_series` | :817 | **Unicidade global** `nfse_series_identity_uq` (provedor, ambiente, CNPJ, município, série); `default_uq` parcial por empresa; DELETE em `fiscal.service.ts:104` |
| `nfse_series_adjustments` | :846 | Só INSERT; FK composta `restrict` para a série |
| `nfse_tax_profiles` | :860 | Únicos parciais por empresa |
| `nfse_tax_profile_revisions` | :884 | Só INSERT; FK composta `restrict` para o perfil |
| `nfse_dps` | :906 | **Unicidades globais** `nfse_dps_identity_uq` e `environment_identifier_uq`; `request_key_uq` por empresa; FKs compostas para emissão, certificado, série e `sales` (03); índice parcial `nfse_dps_company_pending_idx` (0069) |
| `nfse_previews` | :950 | FK composta para `sales` (03); DELETE em `sales.service.ts:649` |
| `nfse_emission_requests` | :968 | `request_key_uq` por empresa; índice por autor `nfse_emissions_open_notice_idx` |
| `nfse_documents` | :997 | **Unicidade global** `key_uq` (ambiente, chave de acesso); `dps_uq` por empresa |
| `nfse_document_events` | :1035 | `active_uq` parcial; **unicidade global parcial** `identifier_uq`; índice parcial `nfse_document_events_company_pending_idx` (0069); índice por autor `nfse_document_events_open_notice_idx` |
| `nfse_transmission_attempts` | :1089 | UPDATE em `nfse-processor.service.ts:193,196` e `nfse-event-processor.service.ts:129,132` |
| `nfse_events` | :1111 | Só INSERT; FKs compostas `restrict` |
| `accountant_xml_deliveries` | :1127 | Único parcial `auto_uq` (empresa, período) WHERE AUTOMATIC; `request_key_uq` por empresa; FK para `email_messages` (06) |

- **Unicidades globais:** representam a identidade na SEFIN e continuam valendo com RLS, porque a constraint ignora a policy. Uma série duplicada entre tenants dá 23505, que vira 409 (`fiscal.service.ts:56-75`). Nenhuma pré-checagem lê outras empresas.
- **Triggers:** nenhum nas tabelas fiscais.
- **ON CONFLICT:** só `nfse-preview.service.ts:189`, INSERT em `nfse_previews` com `ON CONFLICT (company_id, request_key) DO NOTHING` (corrida de duas prévias com a mesma chave; quem perde relê pela chave em `:190`). Sob RLS vale só o WITH CHECK do INSERT, e o alvo inclui `company_id`, então outra empresa nunca conflita. Nenhum DO UPDATE nas 14 tabelas. Prova: T-N13.
- **DEFINER:** nenhuma função SECURITY DEFINER das migrations lê tabela fiscal. Portanto, nenhuma `_owner_definer`.
- **FKs para tabelas de outras Specs** (`sales`, `email_messages`): a verificação de FK ignora o RLS.
- **`integration_outbox`** (tabela da 09b, sem `company_id`): o fiscal grava `payload.companyId` em todos os INSERTs:
  - `nfse-issuance.service.ts:99,173`
  - `nfse-document-actions.service.ts:73,139`
  - `nfse-event-processor.service.ts:150`
  - `nfse-processor.service.ts:244`

  Há também um UPDATE do app dentro de uma transação fiscal (`nfse-processor.service.ts:60`).

### 1.2 Pontos de entrada que já herdam contexto
- **HTTP:** `fiscal.controller`, `nfse.controller`, `certificate.controller` e `nfse-xml-export.controller` (`AccessGuard` e `CompanyGuard`), mais `companies.service.ts:142`.
- **Nero:** `nfse-operations` e `saleFiscalState` dentro de `sales.service.ts:410,601,671`.
- **Worker de NFS-e, processamento e descarte por item:** `inCompany` (`nfse-worker.service.ts:27,81,109-112,117`), pela R25 da 01. Inclui `nfse.sale_cancel` → `saleCancellation.apply`.
- **Envio ao contador:** varredura no `system` (`accountant-xml-candidates.ts:17-40`) e processamento em job por empresa (`accountant-xml-delivery.service.ts:133`), pela 01.
- **Acompanhamento de NFS-e do Nero:** `readFacts` em job por item (`nfse-followup.service.ts:129`, R1b da 03).
- **Avisos de recusa, listagem:** `pending()` resolve os vínculos e roda em `runAsMember` (`nfse-rejections.service.ts:21-27`).

### 1.3 Caminhos que quebram com o RLS (origem da E1)
- **B1** (`nfse-worker.service.ts:121-122`): o UPDATE de `next_action_at` em `nfse_document_events` e `nfse_dps` roda fora do `inCompany`. Com o RLS:
  - dá `rls_context_missing`;
  - o `catch` (l.123-128) sobrescreve o estado do outbox para +60 s com "Processamento fiscal pendente";
  - o `next_action_at` não é gravado, então a DPS ou o evento em UNKNOWN perde o agendamento da reconciliação.
- **B2** (`scanAlerts`, l.55-97): roda sem contexto e cruza empresas, com um UPDATE (l.60-64) e seis SELECTs (l.66-79). Com o RLS, falha inteiro a cada 5 minutos: os alertas param e o descarte D14 também.
- **B3** (`nfse-rejections.service.ts`, `acknowledge`, l.73-91): a rota só tem `AccessGuard` (`nfse-rejections.controller.ts:14`), e o interceptor monta `companyIds: []` (`tenant-context.interceptor.ts:11`). Com o RLS, `app_company_ids()` levanta `rls_company_context_missing` (0081:25-27), e confirmar o aviso dá 500.
- **Claim do outbox** (`dispatchOne`, l.100-105 e l.119-128): roda no app sem contexto. Funciona hoje e continua funcionando com a 0092, porque o outbox não tem RLS. Mesmo assim cruza empresas por natureza (exceção 1).

Não há bug ativo em produção: as tabelas fiscais ainda não têm RLS.

### 1.4 O que não muda
- **I7:** já é cumprida.
  - O processor reivindica com lease de 180 s, chama a SEFIN fora da transação e decide a posse pelo token.
  - O processor de eventos reivindica em l.34, chama a SEFIN em l.52-78 e finaliza em l.143.
  - O `archive` grava no R2 fora da transação (l.248-255).
  - O readiness chama a SEFIN fora de transação.
- **Numeração:** `nfse_series FOR UPDATE`, com a ordem série → DPS (`nfse-issuance.service.ts:61-102`).
- **Trava fiscal da empresa:** `companyHasPendingFiscalWork`.
- **Regra "1 nota por venda"** (`nfse-preview.service.ts:110`, `saleFiscalState`/`assertCanEmit`).
- Certificado e chave de cifra, unicidades globais, FKs e o envio ao contador.

## 2. Decisões (desenho aprovado pelo Pedro em 14/12/2026)

- **Spec única, sem dividir:** 14 tabelas homogêneas, sem filhas sem chave e sem triggers.
- **Outbox `nfse.*` no `system` já na 05:** o claim, a reprogramação, FAILED e COMPLETED vão para `jobs/nfse-outbox.ts`. O processamento continua no app, por item (R25). A 09b fica só com o `company_id` e as policies do outbox, pelo contrato da §10.
  - Descartado: esperar a 09b, porque deixaria a exceção 1 dependente de outra Spec.
- **Alertas no `system`:** varredura em `fiscal/nfse-alert-candidates.ts` (exceção 6). O descarte D14 continua por item em `inCompany`.
- **B1 e B3** corrigidos na E1, que não tem migration.
- **Modo `movimento`** em `nfse_events`, `company_fiscal_certificate_events`, `nfse_series_adjustments` e `nfse_tax_profile_revisions`. A conferência por leitura não achou UPDATE nem DELETE no código nem em SQL cru, e as FKs que apontam para elas são `restrict`.
  - Regra de volta: se o Plan achar UPDATE ou DELETE em alguma delas, essa tabela volta para FOR ALL.
- **As outras 10 tabelas** ficam no padrão da 0082.
- **Certificado:** sem mecanismo novo. O RLS é homogêneo e a AAD (`certificate.service.ts:149,166`) é a segunda barreira. O teste usa o `CertificateService` real.
- **`nfse-fixtures`** convertido para app na E3 (a 03 e a 04 deixaram isso para a 05).
- **Uma migration**, com o próximo número livre depois da 04 (esperado 0092).
- **Volume:** sem número do Pedro, vale o critério F7 da 00, com gate nos índices parciais da 0069.

## 3. Requisitos

**R1. Outbox `nfse.*` no `system`.** Arquivo novo: `backend/src/jobs/nfse-outbox.ts` (`NfseOutbox`), no pool `system`. Entra no F2 com o motivo "outbox de NFS-e, Spec 05 R1".
- `claimNext(now)`: a mesma consulta e o mesmo UPDATE de `nfse-worker.service.ts:100-105`:
  - quatro tópicos;
  - PENDING com `available_at <= now`, ou PUBLISHED com `published_at` há mais de 240 s;
  - `FOR UPDATE SKIP LOCKED`, `LIMIT 1`;
  - grava PUBLISHED, `attempts + 1`, `published_at` e `last_error` nulo.
- `settle(id, change)`: grava o estado calculado pelo worker, com os mesmos valores de l.119-120 e l.126-128.
- `completeFinishedFailures(now)`: o UPDATE de l.60-64, igual.

A política de retentativa (prazos, oito tentativas, `nfse.sale_cancel` nunca vai para FAILED) continua no worker.

**R2. Alertas no `system`.** Arquivo novo: `backend/src/fiscal/nfse-alert-candidates.ts` (`NfseAlertCandidates.scan(now)`), no pool `system`. Entra no F2 com o motivo "alertas de NFS-e, Spec 05 R2".
- Faz as seis consultas de l.66-79 com os mesmos predicados (inclusive `statusIn`), limites, ordenação e formatos de retorno.

**R3. Worker.**
- `dispatchOne` usa `NfseOutbox.claimNext` e `settle`.
- O UPDATE de `next_action_at` (l.121-122) roda em `inCompany(companyId, ...)` (B1), na mesma ordem de hoje, com os mesmos filtros (empresa, id e UNKNOWN).
- `scanAlerts` usa `completeFinishedFailures` e `scan`. O laço do descarte D14 (l.81), o conjunto `alerted`, o log `nfse_operator_alert` e o retorno não mudam.
- O `catch` e o log `nfse_worker_failed` não mudam.

**R4. Confirmar o aviso de recusa com contexto (B3).**
- `acknowledge` resolve os vínculos como o `pending()`: `resolveMemberships(..., 'all')`, filtrado por `sales.access`.
- Sem vínculo, devolve 404 (mensagem atual).
- Com vínculo, roda em `runAsMember`, e as leituras e os UPDATEs filtram também `company_id IN` (empresas do usuário).
- O autor, a idempotência e o 404 sem revelar o recurso não mudam.

**R5. A E1 é implantável sozinha.** R1 a R4 funcionam antes e depois da migration.

**R6. Migration de RLS (próximo número livre depois da 04, esperado `0092_rls_fiscal`):**
- **10 tabelas no modo `company`:** `company_fiscal_certificates`, `nfse_series`, `nfse_tax_profiles`, `nfse_dps`, `nfse_previews`, `nfse_emission_requests`, `nfse_documents`, `nfse_document_events`, `nfse_transmission_attempts` e `accountant_xml_deliveries`.
  - Cada uma recebe ENABLE, FORCE, `<t>_app FOR ALL` com a expressão da 0082 e `<t>_system`.
- **4 tabelas no modo `movimento`:** `nfse_events`, `company_fiscal_certificate_events`, `nfse_series_adjustments` e `nfse_tax_profile_revisions`.
  - Cada uma recebe ENABLE, FORCE, `<t>_app FOR SELECT`, `<t>_app_insert FOR INSERT` e `<t>_system`.
  - Sem UPDATE e sem DELETE para o app.

**R7. A migration não tem mais nada:** sem índice, função, trigger, backfill ou `_owner_definer`. O comentário de reversão fica no topo.

**R8. Catálogo e F1.**
- `PROTECTED` ganha as 14 tabelas.
- `MOVIMENTO_POLICIES` ganha as 4.
- `PENDING_LIMIT = 39` (53 da 04 menos 14).
- `rls-catalog.test.ts` passa a listar 60 tabelas protegidas.
- `protectedCompanyTables('05')` cobre as 14.

**R9. Contrato do outbox com a 09b.** A §10 é normativa, e o T-N10 a prova.

**R10. Certificado, sem mecanismo novo.**
- A leitura só acontece em contexto de empresa:
  - `CertificateService.credential`, chamado pelo processor e pelo processor de eventos (job) e pela prévia e o readiness (HTTP);
  - `companies.service.ts:142` (HTTP).
- A chave fica só no ambiente da API e do worker. A AAD impede decifrar um payload copiado para outra linha ou empresa.

**R11. Sem mecanismo próprio, com prova por teste:**
- numeração e idempotência por `request_key`;
- unicidades globais;
- eventos e cancelamento (R25 e 03);
- envio ao contador (01);
- acompanhamento do Nero (03, R1b);
- I7.

**R12. F7 (critério final da 03 e da 04).**
- Seed de volume com a distribuição de produção (uma venda por emissão; documentos em PRODUÇÃO e AUTHORIZED no mês corrente) e `compareUnbounded` sem varredura acrescentada.
- Sem Seq Scan nas 14 tabelas.
- Índice que começa por `company_id`, com a policy no Index Cond. Isenções, só em Index Scan e Index Only Scan: `pointKeys` (PK de uma coluna `id`, R11 da 04) e `fkKeys` (índice cuja 1ª coluna é um uuid coberto por FK composta `(company_id, coluna)`: as linhas de um valor são de uma só empresa, e a policy como Filter não lê linha de outra empresa; por exemplo `nfse_dps_emission_group_uq` e `nfse_document_events_active_uq`).
- Relações iguais com e sem RLS e páginas lidas com RLS ≤ max(ceil(sem × 1,10), sem + 16).
- Snapshots em `plans/fiscal/`, só com as relações.
- Consultas cobertas:
  - **Pendências** (`pendingDpsQuery` e `companyHasPendingFiscalWork`, com os índices parciais da 0069): plano genérico por PREPARE e EXPLAIN EXECUTE, como em `tests/nfse-production.test.ts:895-897`;
  - estado fiscal da venda;
  - prévias e emissões da venda;
  - eventos do documento;
  - resumo e lista do XML (`nfse_documents_company_env_authorized_idx`);
  - entregas ao contador;
  - séries e perfis.
- **Exceção declarada:** os avisos de recusa consultam pelo autor (`*_open_notice_idx`). A policy entra como filtro, não no Index Cond. Exige-se só a mesma estrutura com e sem RLS e nenhum Seq Scan.
- **Gate:** se o plano das pendências ou das listagens trocar, o trabalho para e volta ao Arquiteto com a medição.

**R13. `nfse-fixtures` como app (E3).**
- `tests/nfse-fixtures.ts:164-183`: `database` passa a `appDatabaseOf(db)`.
- `salesService` (l.48) e `SalesPaymentsService` (l.311) passam ao app.
- As chamadas dos testes ganham contexto (`asCompany`/`withCallerContext`).
- `workerDatabase` continua app. O `certificates` falso continua; o real é provado no T-N5.
- O comentário de `tests/helpers/crm-test-env.ts:159` é atualizado.
- **Triagem dos 24 arquivos que importam a fixture:**
  - teste sem contexto: corrige-se o teste;
  - caminho de produção sem contexto: para e volta ao Arquiteto.
- Os kits do Nero em admin (`adminContextDatabaseOf`) não são convertidos e ficam listados no Registro.

**R14. Nenhuma regra de negócio muda.** Status HTTP, mensagens, eventos, prazos de retentativa e logs ficam iguais. Única diferença observável: confirmar o aviso de uma empresa em que o usuário perdeu o vínculo ou o `sales.access`, ou de qualquer empresa quando o usuário está travado pela cobrança (nenhuma empresa operacional; `resolveMemberships` devolve `[]`, `permission-resolver.ts:93`), dá 404 (antes, 204), e o aviso continua aberto. Esse aviso já não aparece no `pending()` (D15; para o usuário travado, já antes da 05) e volta se o acesso voltar. Esclarecimento, fora de caminho real: `SaleNfseCancellationService.apply` com o contexto de uma empresa e o evento de outra (só em teste ou com payload inconsistente; o worker usa a mesma `payload.companyId` nos dois, R25) cai no ramo que já existia, `nfse_sale_auto_cancel_ignored` (`DONE`, sem ler nem alterar a outra empresa), e não mais no erro do RLS de `sales`. O T-V5 (03) e o T-R7 (04) passam a afirmar isso, com as mesmas asserções de estado.

## 4. Migration

- **E1:** sem migration.
- **Migration de RLS (E2):** a R6. As 10 tabelas do modo `company` têm 4 comandos cada; as 4 do modo `movimento`, 5 cada. São **60 comandos**.
- Gerada com `--custom`, com `--> statement-breakpoint` entre os comandos e o `when` crescente em relação à última da 04.

## 5. Arquivos

**Criar:**
- `src/jobs/nfse-outbox.ts` (R1)
- `src/fiscal/nfse-alert-candidates.ts` (R2)
- a migration
- os testes em `tests/rls/`:
  - `fiscal-seed.ts` (A, A2 e B nas 14 tabelas, mais o volume);
  - `fiscal-policies.test.ts` (kit nas 14 tabelas e T-N9);
  - `fiscal-entrypoints.test.ts` (T-N3 a T-N8, T-N11 e T-N12);
  - `nfse-worker-system.test.ts` (T-N1, T-N2 e T-N10);
  - `fiscal-plans.test.ts` (F7), com os snapshots em `plans/fiscal/`.

**Modificar:**
- `src/jobs/nfse-worker.service.ts`
- o módulo do worker e o `fiscal.module.ts` (provedores)
- `src/fiscal/nfse-rejections.service.ts`
- `tests/nfse-fixtures.ts` e os testes da triagem
- `tests/helpers/crm-test-env.ts` (comentário)
- `tests/rls/catalog.ts`, `catalog-check.ts`, `policy-kit.ts`, `rls-catalog.test.ts`, `source-rules.test.ts` (F2) e `links-entrypoints.test.ts` (se o caso da R25 do `nfse-worker` usar o claim antigo).

## 6. Testes

- **T-N1 (claim e alertas no `system`):** com A e B, com RLS simulado na E1 e com as policies reais depois da migration:
  - a varredura roda como `gestaonf_system` e acha as seis condições nas duas empresas: as cinco de alerta (`DPS_UNKNOWN_EXHAUSTED`, `DPS_STALE`, `EVENT_STALE`, `OUTBOX_FAILED` e `SALE_EFFECT_STUCK`) e a de descarte, que chama o descarte uma vez por empresa;
  - o descarte D14 altera só a DPS da própria empresa, em contexto job (com o processor real como app depois da conversão das fixtures, R13);
  - `completeFinishedFailures` encerra as FAILED cujo recurso chegou ao destino;
  - o claim pega trabalho de A e de B;
  - o ciclo (varredura e dois `dispatchOne`) roda com as tabelas fiscais protegidas, sem `42501`, e `recordAppQueries` mostra que o app não toca `integration_outbox`;
  - **falha antes da R2.**
- **T-N2 (UNKNOWN e I7):**
  - com o cliente SEFIN falso devolvendo UNKNOWN para DPS e para evento, `next_action_at` é gravado, o outbox fica PENDING com o prazo atual e sem "Processamento fiscal pendente";
  - durante a chamada à SEFIN falsa, uma sonda `FOR UPDATE NOWAIT` do admin na série e na DPS consegue a trava;
  - **falha antes da R3.**
- **T-N3 (numeração concorrente):**
  - duas emissões simultâneas pela rota, como app, na mesma série de A, recebem números distintos e consecutivos, sem buraco;
  - as séries de A e de B são independentes.
- **T-N4 (idempotência):**
  - repetir o `request_key` devolve a mesma emissão, com uma DPS só;
  - o mesmo `request_key` em A e em B dá emissões independentes.
- **T-N5 (certificado real):**
  - instalar pela rota em A;
  - `withSigningCredential` decifra em contexto job de A;
  - em contexto B, o certificado de A não aparece (o readiness de B fica sem certificado);
  - o payload de A copiado pelo admin para uma linha de B não decifra (AAD).
  - PFX de teste gerado como em `tests/certificate-pfx.test.ts`, com uma chave de cifra de teste, nunca a do ambiente.
- **T-N6 (rotas fiscais como app):**
  - prévia, emissão, cancelamento, substituição, XML e exportação na empresa A;
  - ids de B com contexto A devolvem 404.
- **T-N7 (contador):**
  - a varredura no `system` acha A e B;
  - o processamento de A só grava em A;
  - o envio manual pela rota funciona como app.
- **T-N8 (payload trocado, I5):** um job com `companyId` de A e recurso de B, nos quatro tópicos (`nfse.process`, `nfse.event`, `nfse.archive` e `nfse.sale_cancel`):
  - não altera nada de B;
  - o desfecho é o atual para recurso inexistente.
- **T-N9 (imutabilidade):**
  - como app em A, UPDATE e DELETE nas 4 tabelas de `movimento` afetam 0 linhas;
  - o INSERT funciona.
- **T-N10 (contrato do outbox):** nos fluxos de emissão, retomada, cancelamento, reconciliação, autorização e efeito na venda, todo INSERT do app em `integration_outbox` com tópico `nfse.*` tem `payload.companyId` igual à empresa do contexto.
- **T-N11 (identidade global):**
  - B cadastra uma série com a mesma identidade da de A e recebe 409, com a mensagem atual;
  - uma DPS com a identidade global repetida é recusada pelo banco.
- **T-N13 (ON CONFLICT da prévia):** como app em A, um INSERT em `nfse_previews` que repete o `(company_id, request_key)` de uma prévia de A, com `ON CONFLICT (company_id, request_key) DO NOTHING`, afeta 0 linhas, sem `42501`, e a contagem de A não muda.
- **T-N12 (confirmar aviso):**
  - como app, confirmar o próprio aviso devolve 204 e encerra o aviso;
  - o aviso de uma empresa sem `sales.access`, ou sem vínculo, devolve 404 e nunca 500, com `notice_closed_at` nulo, inclusive quando o autor mantém vendas noutra empresa (o 404 vem do filtro por empresa) e quando o usuário está travado pela cobrança;
  - **falha antes da R4.**
- **Kit:** `assertCompanyIsolation` nas 14 tabelas. Mais **F1**, **F2** (os dois arquivos novos) e **F7** (R12).

## 7. Implantação

### 7.1 Local
1. `npm run infra:up`.
2. E1: os testes (sem migration).
3. E2: `npm run db:migrate` e os testes.
4. E3: suíte completa, `backend:typecheck` e `db:check`.
5. Smoke com `backend:dev`:
   - séries, perfis, prévia e avisos de recusa;
   - worker rodando 10 minutos, com logs sem `42501`, sem `rls_` e sem `nfse_worker_failed`.

### 7.2 Neon e Railway (us-east-1)
- **Alvo:** projeto `twilight-wave-71434519`, branch `production`, banco `neondb`.
- **URL de migração:** digitada pelo Pedro em `MIGRATION_DATABASE_URL`, com `GESTAONF_CONFIRM_REMOTE_DB`, na sequência do Plan.
- `PROD_US_DATABASE_URL` e as variáveis `PROD_*` não são lidas pelos agentes.
- Hoje não há usuários em produção. Não há janela de horário nem nota piloto obrigatória.

**Fase A (E1, sem migration):**
1. Pré-condição: nenhuma de banco. Pode ir antes ou depois da 04.
2. Commit e push da E1 pelo Pedro.
3. Verificação, por 15 minutos de logs:
   - sem `nfse_worker_failed`;
   - a varredura de alertas roda sem erro;
   - smoke opcional: abrir e confirmar um aviso de recusa.

**Fase B (E2 e E3, migration de RLS):**
1. Pré-condição: a 04 em produção e a fase A publicada. A contagem dá **N = 92**, com `ultima` igual ao `when` da 0091 (preenchido no Plan).
2. Backup no branch `antes-rls-05`.
3. O Pedro aplica a migration no momento em que publicar. Parar `api` e `worker` é opcional, porque não há usuários.
4. Conferência:
   - 93 migrations;
   - as 14 tabelas com ENABLE e FORCE;
   - policies: 2 em cada uma das 10 do modo `company` e 3 em cada uma das 4 do modo `movimento`.
5. Deploy. A E3 não tem código de produção.
6. Verificação:
   - 15 minutos de logs sem `42501`, sem `rls_` e sem `nfse_worker_failed`;
   - smoke opcional: emissão em homologação ou nota piloto de até R$ 5.

### 7.3 Docker
O serviço `migrate` aplica a migration de RLS.

### 7.4 Reversão
- **Nível A:** NO FORCE e DISABLE nas 14 tabelas, por SQL do dono. As policies podem ficar.
- **Nível B:** restaurar `production` a partir do branch `antes-rls-05`.
- **Fase A:** reverter o código da E1. Não há migration a reverter.

## 8. Critérios de aceite
1. T-N1 a T-N12, o kit nas 14 tabelas, F1, F2 e F7 verdes, com a suíte completa verde.
2. F1 sem desvios, com `PENDING_LIMIT` 39.
3. Nenhuma consulta do app sem contexto no `nfse-worker`. O claim, o estado do outbox e os alertas estão no `system` e na allowlist.
4. `nfse-fixtures` como app, com a triagem registrada.
5. Fase A publicada e com logs verificados.
6. Fase B com as 14 tabelas protegidas e 15 minutos de logs limpos.

## 9. Desvios da Spec mestra

- **Exceção 1 (worker):** confirmada e ampliada. O claim e todas as transições de estado do outbox `nfse.*` vão para o `system` já na 05 (`jobs/nfse-outbox.ts`). A SEFIN fora da transação já era atendida.
- **Exceção 2 (contador):** sem mecanismo novo. Herdada da 01.
- **Exceção 3 (outbox em transações fiscais):** vira contrato com a 09b (§10). A 05 não altera a tabela.
- **Exceção 4 (numeração):** sem mecanismo. Travas por empresa e unicidades globais.
- **Exceção 5 (eventos e cancelamento):** sem mecanismo. R25 da 01 e 03.
- **Exceção 6 (alertas):** confirmada, em `fiscal/nfse-alert-candidates.ts`.
- **Entram também:**
  - B1 (`next_action_at` em contexto) e B3 (aviso de recusa com contexto, com 404 para empresa sem acesso);
  - o modo `movimento` em 4 tabelas;
  - a conversão do `nfse-fixtures` para app;
  - a exceção do F7 nos avisos por autor;
  - uma só migration (a E1 não tem).

## 10. Contratos

- `NfseOutbox.claimNext(now?: Date): Promise<IntegrationOutboxRow | null>`.
- `NfseOutbox.settle(id: string, change: { state: 'PENDING' | 'FAILED' | 'COMPLETED'; availableAt?: Date; completedAt?: Date | null; lastError?: string | null }): Promise<void>`.
- `NfseOutbox.completeFinishedFailures(now: Date): Promise<void>`.
- `NfseAlertCandidates.scan(now: Date)`: devolve `{ exhausted, staleDps, staleEvents, failed, discardable, stuckSaleEffects }`, nos formatos atuais.
- `NfseWorkerService.scanAlerts` e `dispatchOne`: mesmas assinaturas e retornos.
- `NfseRejectionsService.acknowledge`: mesma assinatura, com o 404 da R14.
- **Contrato do outbox com a 09b:**
  1. todo INSERT do app com tópico `nfse.*` roda em contexto de empresa, com `payload.companyId` igual à empresa do contexto (os 6 pontos da §1.1);
  2. o UPDATE do app em `nfse-processor.service.ts:60` roda em contexto de empresa, sobre o outbox da DPS dessa empresa. A policy da 09b precisa permitir isso;
  3. as demais transições de `nfse.*` passam por `NfseOutbox`, no `system`;
  4. a 09b acrescenta `company_id`, preenchido a partir de `payload->>'companyId'` nos tópicos `nfse.*`.
- Nenhuma mudança de API HTTP, de evento ou de schema na 05.

## 11. Riscos

| Risco | Mitigação |
|---|---|
| Regressão na emissão ao ligar o RLS (sem usuários hoje) | E1 publicada antes; T-N2, T-N3, T-N6 e T-N8 como app; logs por 15 min; smoke opcional; reversão de nível A |
| Alertas e descarte D14 parando em silêncio | R2 na fase A; T-N1 |
| UNKNOWN sem reagendamento (B1) | R3; T-N2 |
| Aviso de recusa com 500 (B3) | R4; T-N12 |
| Job com empresa trocada no payload (I5) | Processamento sob RLS da empresa do payload; T-N8 e T-N10 |
| Certificado lido por outra empresa | RLS mais AAD; T-N5 com o serviço real |
| Plano trocado nos índices parciais da 0069 | F7 com plano genérico e gate |
| Fixtures em admin escondendo caminho sem contexto | Conversão do `nfse-fixtures` (R13); triagem com volta ao Arquiteto |
| 09b quebrar o UPDATE do app em `nfse-processor.service.ts:60` | Contrato da §10; o T-N10 continua valendo na 09b |
| UPDATE ou DELETE futuro nas tabelas de `movimento` | Regra de volta para FOR ALL; T-N9 |

## 12. Fora do escopo

- **Constraint de "1 nota por venda"** (recomendação separada): avaliar um índice parcial único em `nfse_emission_requests` por venda para emissões ativas, compatível com a substituição.
- Schema e policies de `integration_outbox` (09b).
- Persistência dos alertas (hoje só em memória).
- Kits do Nero em admin.
- Scripts de operador (09b).
- Índices novos sem evidência do F7.
- Modo leitura/escrita da cobrança: só `accountant-xml-candidates.ts` usa `companyOperational`; registro, sem ação.
- Tópicos do WhatsApp no outbox (07a, 07b e 09b).
