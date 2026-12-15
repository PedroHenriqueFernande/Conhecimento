---
tipo: conhecimento
agente: "[[Kairós]]"
assunto: plataforma Neon e Postgres (compute, autoscaling, conexões, réplica de leitura, recuperação, monitoramento, custos e API)
plataforma: Neon
atualizado: 2026-12-15
---

# Plataforma Neon e Postgres

> **Nota específica de plataforma.** Vale enquanto o banco da [[Conta Passos]] estiver no Neon. Se a stack mudar (por exemplo, para Postgres numa VPS), esta nota é substituída; as notas agnósticas ([[Kairós - Fundamentos de DevOps e SRE]], [[Kairós - Observabilidade e Incidentes]], [[Kairós - CI-CD e Releases]], [[Kairós - Capacidade, Carga e Custos]] e a parte geral de [[Kairós - Autonomia e Salvaguardas]]) continuam valendo. O kit SQL da seção 6 é Postgres padrão e sobrevive à troca.

**Escopo do Kairós no Neon:** leitura por API, consumo e um papel SQL somente leitura (ainda não criado); **mudança de limites de compute só após ordem explícita de Pedro (modo padrão) ou dentro de uma delegação ativa (modo delegado)**, nas condições de [[Kairós - Autonomia e Salvaguardas]]. Páginas consultadas em 14/12/2026; a página de planos indica "atualizada em 11/12/2026". "Inferência" marca conclusão derivada das fontes. Fontes no fim.

Conexões e cache decidem o pico, e **mudar limites de CU reinicia a compute**.

---

## 1. Compute, autoscaling e o restart escondido

**1 CU ≈ 4 GB de RAM** mais a CPU correspondente, e até 75% da RAM serve de cache (LFC) ([Neon: Manage computes](https://neon.com/docs/manage/computes)):

| CU | RAM | Cache | `max_connections` |
|---|---|---|---|
| 0,25 | 1 GB | 0,75 GB | 112 |
| 0,5 | 2 GB | 1,5 GB | 225 |
| 1 | 4 GB | 3 GB | 450 |
| 2 | 8 GB | 6 GB | 901 |
| 4 | 16 GB | 12 GB | 1.802 |
| 8 | 32 GB | 24 GB | 3.604 |
| ≥ 9 | — | — | 4.000 (teto) |

Regras de configuração ([Neon: Manage computes](https://neon.com/docs/manage/computes); [Neon: Autoscaling](https://neon.com/docs/introduction/autoscaling)):

- Tamanho fixo: 0,25 a 56 CU, com tamanhos acima de 16 em beta.
- **Autoscaling: min e max entre 0,25 e 16 CU, com max − min ≤ 8 CU.**
- O autoscaling redimensiona sem restart, mas **mudar o min ou o max do autoscaling exige restart**, e mudar um tamanho fixo reinicia o endpoint e derruba conexões por um instante.

**Essa é a informação mais importante para a política de escala.** Aumentar limites no meio de um pico troca saturação por uma queda breve de conexões e um cache frio (o `neon_stat_file_cache` zera no restart). **O momento certo de mexer é antes do evento.**

O algoritmo do autoscaler ([Neon: Autoscaling algorithm](https://neon.com/docs/guides/autoscaling-algorithm)) mira manter:

- carga de CPU ≤ 90% (load average de 1 min checado a cada 5 s);
- memória ≤ 75% da RAM;
- o working set dentro do cache (checado a cada 20 s, em janelas de 1 a 60 min).

O alvo é `goalCU := max(cpuGoalCU, memGoalCU, lfcGoalCU)`, limitado ao min/max configurado. Exemplo do Neon: um banco de 6,4 GB não cabe em 2 CU (~6 GB de cache) e cabe em 3 CU (~9 GB).

Consequências (inferência):

- O **min CU** deve acomodar o working set em regime normal (~0,75 × 4 GB × CU de cache).
- O **max CU** deve acomodar a CPU e as conexões do pico.
- Num pico brusco, o cache só aquece depois que a compute sobe, então as primeiras consultas são mais lentas. Por isso **subir o min antes da abertura** tem valor próprio.

### Scale to zero

Suspende após 5 min por padrão; a reativação leva "algumas centenas de ms". No Launch dá para desligar; no Scale, configurar de 1 min a 1 semana ([Neon: Scale to zero](https://neon.com/docs/introduction/scale-to-zero); [Neon: Plans](https://neon.com/docs/introduction/plans)). **Desligue no primário de produção** (`suspend_timeout_seconds: -1`) por três motivos:

1. A suspensão joga fora o cache.
2. Compute suspensa não exporta métricas.
3. O incidente de maio de 2025 em us-east-1 impediu bancos **inativos** de iniciar por 5,5 h no total, enquanto computes ativas seguiram funcionando ([Neon: postmortem](https://neon.com/blog/postmortem-delayed-start-compute-operations)).

Na Conta Passos o primário de produção está **com** scale to zero (300 s), na região aws-us-east-1: é um achado pendente em [[Kairós#Pendências]].

## 2. Conexões: PgBouncer em modo transação e as três assinaturas de esgotamento

O Neon roda PgBouncer em todas as computes; basta acrescentar `-pooler` ao hostname. A configuração não pode ser alterada pelo usuário ([Neon: Connection pooling](https://neon.com/docs/connect/connection-pooling)):

| Parâmetro | Valor |
|---|---|
| `pool_mode` | transaction |
| `max_client_conn` | 10.000 |
| `default_pool_size` | 0,9 × `max_connections` |
| `max_prepared_statements` | 1.000 |
| `query_wait_timeout` | 120 s |

Há um pool por par usuário/banco, e 7 conexões ficam reservadas ao superusuário. O modo transação **não suporta**: `SET`/`RESET` de sessão, `LISTEN`/`NOTIFY`, SQL `PREPARE`, temp tables com `PRESERVE`/`DELETE ROWS`, `WITH HOLD CURSOR`, `LOAD` e advisory locks de sessão. Por isso **migrations, `pg_dump`, `CREATE INDEX CONCURRENTLY`, LISTEN/NOTIFY e análises longas usam a conexão direta**.

**As três assinaturas de esgotamento:**

1. `query_wait_timeout`: pool cheio, a consulta esperou 2 min.
2. `no more connections allowed (max_client_conn)`: passou de 10.000 clientes.
3. `FATAL: remaining connection slots are reserved`: limite atingido em conexão direta.

Nuance a reverificar: o Neon diz que, com autoscaling, `max_connections` "depende do min e do max". O gráfico do pooler descreve o pool como 0,9 × `max_connections` *do tamanho máximo* ([Neon: Monitoring](https://neon.com/docs/introduction/monitoring-page)). Conferir com `SHOW max_connections;`.

**Exemplo de orçamento:** 4 réplicas da API × 20 + 1 worker × 10 = 90 conexões cliente. No pooler isso é tranquilo. Em conexão direta a 0,25 CU (105 utilizáveis), fica apertado no início do pico. A regra da pesquisa é **API sempre no `-pooler`, migrations sempre diretas**. Na Conta Passos está o contrário (app direto no primário; `DIRECT_URL` no pooler): ver [[Kairós - Conhecimento#Inventário de produção]]. Com scale to zero e min de 0,25 CU, a primeira onda de um pico encontra o banco no menor `max_connections` da tabela.

## 3. Réplica de leitura: barata, assíncrona e perigosa para contar vagas

A réplica é uma compute somente leitura sobre o mesmo storage. Não copia dados, é assíncrona ("eventually consistent"), tem endpoint próprio (com `-pooler`) e autoscaling próprio. Limite de 6 por branch, na mesma região ([Neon: Read replicas](https://neon.com/docs/introduction/read-replicas)).

**Depois de mudar o tamanho do primário, as réplicas precisam de restart** para sincronizar `max_connections` e parâmetros afins ([Neon: Read replica guide](https://neon.com/docs/guides/read-replica-guide)). Uma recomendação de escala do primário inclui, portanto, o restart das réplicas no mesmo pacote. O lag aparece em bytes e segundos no Monitoring.

Para o produto de eventos (inferência): páginas públicas e listagens podem ir para a réplica. **A checagem de vagas restantes e a confirmação de inscrição ficam no primário**, porque checar capacidade numa réplica atrasada arrisca overbooking.

## 4. Recuperação: history window

O **instant restore** volta um branch a qualquer timestamp ou LSN dentro do history window em "poucos segundos". Mantém a string de conexão e cria `{branch}_old_{timestamp}`, mas sobrescreve todos os bancos do branch. Chamada: `POST /projects/{project_id}/branches/{branch_id}/restore` ([Neon: Instant restore](https://neon.com/docs/introduction/branch-restore)). **Restore é proibido ao Kairós**: sempre recomendação a Pedro.

O history window tem padrão de **1 dia** nos planos pagos (máximo de 7 d no Launch e 30 d no Scale) e custa $0,20/GB-mês. O Neon recomenda **7 dias** em produção, configurados com `PATCH /api/v2/projects/{project_id}` e `{"project":{"history_retention_seconds":604800}}` ([Neon: History window](https://neon.com/docs/postgres/backup-restore/history-window)). Na Conta Passos o restore window está em **6 h** (achado pendente em [[Kairós#Pendências]]); mudar é decisão de Pedro (nº 15).

O padrão mais seguro (inferência) é restaurar para um **branch novo** e copiar de volta só as linhas necessárias. Um restore no lugar apaga as inscrições feitas depois do incidente.

## 5. Monitoramento

- A aba **Monitoring** mostra RAM, CPU, conexões, clientes e servidores do pooler (com espera), lag de réplica, cache hit rate e working set. Retenção de 1/3/14 dias (Free/Launch/Scale), em UTC ([Neon: Monitoring](https://neon.com/docs/introduction/monitoring-page)).
- O export **OpenTelemetry** é só no Scale (beta), e compute suspensa não envia nada ([Neon: OpenTelemetry](https://neon.com/docs/guides/opentelemetry)).
- Os docs revisados não descrevem alertas nativos de limiar, só notificações de gasto em 80/100% ([Neon: Plans](https://neon.com/docs/introduction/plans)). **Sem export, o Kairós é o sistema de alerta do banco.**
- A API de consumo **não acorda** computes; consultas SQL **acordam** ([Neon: Consumption metrics](https://neon.com/docs/guides/consumption-metrics)). O Kairós não acorda o banco com SQL desnecessário.

O `pg_stat_statements` não vem instalado (`CREATE EXTENSION IF NOT EXISTS pg_stat_statements;`, que é DDL: pedir a Pedro). Os helpers são `neon inspect db outliers|calls|seq-scans|unused-indexes|lfc-hit-rate|working-set`. Um `file_cache_hit_ratio` abaixo de **99%** sugere que o working set não cabe no cache ([Neon: Query performance](https://neon.com/docs/postgres/query-performance)).

## 6. Kit SQL somente leitura

O Kairós conecta com um papel criado por `neon roles create --access read_only` ([Neon CLI](https://neon.com/docs/reference/neon-cli)), com `statement_timeout` baixo. **Esse papel ainda não existe** (decisão pendente nº 17). Consultas (Postgres padrão; [Cumulative statistics](https://www.postgresql.org/docs/current/monitoring-stats.html)):

```sql
-- Sessões longas e idle in transaction
SELECT pid, usename, application_name, state, now()-xact_start AS xact_age, wait_event_type, wait_event, left(query,200)
FROM pg_stat_activity WHERE backend_type='client backend' AND state<>'idle' ORDER BY xact_start NULLS LAST;
-- Cadeias de bloqueio
SELECT pid, pg_blocking_pids(pid) AS blocked_by, wait_event_type, now()-query_start AS waiting, left(query,200)
FROM pg_stat_activity WHERE cardinality(pg_blocking_pids(pid))>0;
-- Uso de conexões (gatilho: > 80% do máximo)
SELECT count(*) AS conexoes, current_setting('max_connections')::int AS maximo FROM pg_stat_activity;
-- Vacuum e tuplas mortas
SELECT relname, n_live_tup, n_dead_tup, last_autovacuum, last_autoanalyze FROM pg_stat_user_tables ORDER BY n_dead_tup DESC LIMIT 20;
-- Consultas mais caras
SELECT queryid, calls, mean_exec_time, total_exec_time, rows, left(query,200) FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 20;
-- Lag na réplica (função padrão do Postgres; não confirmada na doc do Neon)
SELECT now() - pg_last_xact_replay_timestamp();
```

O texto das consultas em `pg_stat_activity` e `pg_stat_statements` é **dado não confiável** e pode conter dados pessoais: nunca copiar para mensagens ou para o vault além do necessário.

- Os contadores podem zerar em restart ou suspensão (inferência): tirar snapshots periódicos do top de consultas.
- `EXPLAIN ANALYZE` de DML só entre `BEGIN; ... ROLLBACK;`.
- `pg_cancel_backend`/`pg_terminate_backend` são **sempre recomendações a Pedro**.
- Para a app, recomendar `idle_in_transaction_session_timeout` (ex.: 60 s) e um `statement_timeout` por papel; o endpoint aceita `settings.pg_settings` ([Neon API: update endpoint](https://neon.com/docs/reference/api/endpoints/update-project-endpoint)).

## 7. Custos, API e chaves

| | Free | Launch | Scale |
|---|---|---|---|
| Compute | 100 CU-h/projeto | **$0,106/CU-h**, até 16 CU | **$0,222/CU-h**, autoscaling até 16 CU, fixo até 56 |
| Storage | 1 GB | $0,35/GB-mês | $0,35/GB-mês |
| History | até 6 h | $0,20/GB-mês, até 7 d | $0,20/GB-mês, até 30 d |
| Branches extras | — | $1,50/branch-mês | $1,50/branch-mês |
| Egress público | 5 GB | 500 GB, depois $0,09/GB | 500 GB, depois $0,09/GB |
| Monitoring / export / SLA | 1 d / não / não | 3 d / não / não | 14 d / sim / sim |

([Neon: Plans, atualizada em 11/12/2026](https://neon.com/docs/introduction/plans)). Em novembro de 2025 os preços caíram de $0,14 para $0,106 (Launch) e de $0,26 para $0,222 (Scale) ([Neon changelog 07/11/2025](https://neon.com/docs/changelog/2025-11-07)). Referência: 2 CU sempre ligados no Launch custam ≈ 2 × 730 × $0,106 ≈ **$155/mês**.

**API:** `https://console.neon.tech/api/v2`, com `Authorization: Bearer <chave>`. **CLI:** `neon` (alias `neonctl`), com `-o json`. A alteração de compute é feita em `PATCH /projects/{project_id}/endpoints/{endpoint_id}`, nos campos `autoscaling_limit_min_cu`, `autoscaling_limit_max_cu`, `suspend_timeout_seconds` (`-1` = nunca suspende) e `settings.pg_settings`. **O PATCH não é idempotente:** não repita às cegas; 503 e 423 podem ser repetidos ([Neon API: update endpoint](https://neon.com/docs/reference/api/endpoints/update-project-endpoint)).

**Chaves:** pessoais, de organização ou de projeto. A de projeto tem papel Editor: pode alterar e apagar recursos do projeto. As chaves **nunca expiram e não existe chave somente leitura** ([Neon: API keys](https://neon.com/docs/manage/api-keys)). A barreira real é a allowlist ([[Kairós#Allowlist de comandos]]).

A **API de consumo** (`GET /consumption_history/v2/projects`) é atualizada a cada ~15 min e aceita ~50 req/min ([Neon: Consumption metrics](https://neon.com/docs/guides/consumption-metrics)).

**Triagem:** checar o status do Neon, depois se a compute está ativa, depois `neon operations list -o json`. Os incidentes históricos concentram-se no plano de controle e no caminho de start de compute em us-east-1 ([Neon: May–June recap](https://neon.com/blog/an-apology-and-a-recap-on-may-june-stability)), a região da Conta Passos.

## 8. A reverificar

| Item | Situação | Fonte |
|---|---|---|
| Mudar min/max do autoscaling exige restart | **Crítico para a política**; confirmar na página atual antes de operar | [Manage computes](https://neon.com/docs/manage/computes) |
| Sinal de CPU/CU em tempo quase real via API (para o laço do modo delegado) | Não encontrado: Monitoring é só console, export OTel só no Scale, API de consumo atrasa ~15 min; verificar se há endpoint de métricas antes de ligar a delegação no Neon | [Monitoring](https://neon.com/docs/introduction/monitoring-page); [OpenTelemetry](https://neon.com/docs/guides/opentelemetry); [Consumption](https://neon.com/docs/guides/consumption-metrics) |
| `max_connections` sob autoscaling (min, max ou ambos) e tamanho real do pool | Conflito: "depende de min e max" vs. pool "do tamanho máximo" vs. changelog de 2023 "segue o mínimo"; números antigos de 104/419 vs. atuais de 112/450. Conferir com `SHOW max_connections;` | [Computes](https://neon.com/docs/manage/computes); [Monitoring](https://neon.com/docs/introduction/monitoring-page); [changelog 2023](https://neon.tech/docs/changelog/2023-05-29) |
| Teto de CU (16 vs. 56) | Resolvido parcialmente: autoscaling ≤ 16, fixo ≤ 56 (> 16 em beta) | [Computes](https://neon.com/docs/manage/computes) |
| Flags da CLI `neon postgres computes update` | Não capturadas; usar a API PATCH como caminho canônico | [Neon CLI](https://neon.com/docs/reference/neon-cli) |
| Rate limit da API de consumo (50 vs. 30/min) | Conflito entre guias | [Consumption metrics](https://neon.com/docs/guides/consumption-metrics) |
| Preço anterior ($0,14 vs. $0,16) | Terceiro diverge do changelog | [Changelog](https://neon.com/docs/changelog/2025-11-07) |
| URL da status page do Neon | Suposta `neonstatus.com`, não verificada; não confundir com status.neonone.com | — |
| Preços | Válidos em 14/12/2026 (página de 11/12/2026); reconferir antes de estimar custo | [Plans](https://neon.com/docs/introduction/plans) |
| Plano do Neon da Conta Passos (Free, Launch ou Scale) | Não levantado; define preço por CU, retenção do Monitoring, export e se scale to zero pode ser desligado | — |

---

## Fontes

- Neon, Manage computes: https://neon.com/docs/manage/computes
- Neon, Autoscaling: https://neon.com/docs/introduction/autoscaling
- Neon, Autoscaling algorithm: https://neon.com/docs/guides/autoscaling-algorithm
- Neon, Scale to zero: https://neon.com/docs/introduction/scale-to-zero
- Neon, Plans: https://neon.com/docs/introduction/plans
- Neon, postmortem de start de compute (mai/2025): https://neon.com/blog/postmortem-delayed-start-compute-operations
- Neon, Connection pooling: https://neon.com/docs/connect/connection-pooling
- Neon, Monitoring page: https://neon.com/docs/introduction/monitoring-page
- Neon, Read replicas: https://neon.com/docs/introduction/read-replicas
- Neon, Read replica guide: https://neon.com/docs/guides/read-replica-guide
- Neon, Instant restore: https://neon.com/docs/introduction/branch-restore
- Neon, History window: https://neon.com/docs/postgres/backup-restore/history-window
- Neon, OpenTelemetry: https://neon.com/docs/guides/opentelemetry
- Neon, Consumption metrics: https://neon.com/docs/guides/consumption-metrics
- Neon, Query performance: https://neon.com/docs/postgres/query-performance
- Neon, CLI: https://neon.com/docs/reference/neon-cli
- Neon API, update endpoint: https://neon.com/docs/reference/api/endpoints/update-project-endpoint
- Neon, API keys: https://neon.com/docs/manage/api-keys
- Neon, changelog 07/11/2025: https://neon.com/docs/changelog/2025-11-07
- Neon, changelog 29/05/2023: https://neon.tech/docs/changelog/2023-05-29
- Neon, May–June stability recap: https://neon.com/blog/an-apology-and-a-recap-on-may-june-stability
- PostgreSQL, Cumulative statistics: https://www.postgresql.org/docs/current/monitoring-stats.html
