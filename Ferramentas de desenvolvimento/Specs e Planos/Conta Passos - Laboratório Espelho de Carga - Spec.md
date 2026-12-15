# Conta Passos - Laboratório Espelho de Carga - Spec

Status: aprovada pelo Pedro em 15/12/2026.
Data: 15/12/2026.
Origem: brainstorming de 15/12/2026, com o desenho da abordagem A (espelho 1:1 em compose próprio) aprovado pelo Pedro. O inventário de produção foi lido na Railway e na Neon em 15/12/2026, somente leitura.
Escopo: infraestrutura de desenvolvimento e backend. Envolve Docker Compose, Node.js/TypeScript (Fastify), Prisma 5.22 com `@prisma/extension-read-replicas`, BullMQ, Redis, PostgreSQL 17, PgBouncer, HAProxy, k6, InfluxDB 1.8, Grafana e Telegraf. Repositório `C:\Users\pedro\Documents\GitHub\ContaPassos`, branch `main`; os caminhos abaixo são relativos a ele.
Implementação: depende de pedido próprio do Pedro. O Plan vem depois da aprovação desta Spec. Os commits ficam a critério do Pedro.

Relacionado: [[Conta Passos]], [[Conta Passos - Integrações e Infraestrutura]], [[Kairós - Laboratório de Carga Local]].

## Decisões do Pedro (15/12/2026)

- **D1. Fronteira do sistema testado.** O sistema testado começa na borda da Railway, e a Vercel fica fora. O k6 emula o que o `/api` da Vercel envia: `x-cp-client-ip` com o segredo do proxy e um IP distinto por VU.
- **D2. Cenário de escrita.** O cenário termina na geração do PIX (QR disponível), sem confirmação de pagamento. O WhatsApp Worker e o WAHA ficam fora; o Pedro religa o WhatsApp depois. O enfileiramento de e-mail no `redis-geral` continua no caminho medido.
- **D3. Pool de conexões.** As URLs de produção só têm `sslmode` e `channel_binding`. O `max_connections` do primário é 450. Com pouco tráfego, há 8 conexões `cp_api_v1`, 5 `cp_workers_v1` e 1 `cp_whatsapp_v1`, todas ociosas. O número de CPUs do host da Railway é desconhecido (sem chave SSH cadastrada, por decisão do Pedro). Por isso, o `connection_limit` é uma **variável do laboratório**, e vários tamanhos serão testados (ex.: 9 e 65) para achar onde as 450 conexões se esgotam.
- **D4. Recursos do Docker.** 13 GB e 12 CPUs (decisão do Pedro em 15/12/2026: o host não comporta 22 GB). Os limites de produção de todos os containers ficam iguais; a soma dos limites (cerca de 20 GB do espelho, mais a medição) passa da VM, e esse overcommit é aceito conscientemente, porque limite é teto, não reserva. A validade (4.12) invalida a rodada com OOM kill ou com a memória da VM acima de 90%. Nesta máquina, o Docker Desktop usa o backend Hyper-V (verificado em 15/12/2026), e o ajuste é feito em Docker Desktop → Settings → Resources (opção A, escolhida pelo Pedro em 15/12/2026). O `.wslconfig` só valeria se o backend fosse migrado para WSL2. Aplicar reinicia o Docker Desktop e derruba todos os containers, incluindo Postgres e Redis do GestãoNF; antes, é preciso avisar o Pedro e ter a confirmação dele.
- **D5. Build.** O laboratório usa o build de produção: Railpack, `npx prisma generate && npm run build`, `npm start`, sem preDeploy, sem healthcheck, restart ON_FAILURE. Roda com `NODE_ENV=test`. O `PASSWORD_HASH_ROUNDS` fica igual ao de produção. A trava do gateway não é afrouxada.
- **D6. Sem simulação de latência de rede (netem) e sem mock do Resend por enquanto.** A rede do espelho não tem saída para a internet. Todo relatório declara que os números absolutos são otimistas.
- **D7. InfluxDB e Grafana ficam dentro do compose do laboratório**, como grupo de medição, com coletor de métricas e dashboards provisionados. As portas não podem colidir com 3001/4001 (stack do curso) nem com 55432 (banco de desenvolvimento).
- **D8. Flags do Backend espelhadas:**
  - `ASYNC_CARD_ENABLED=true`
  - `CARD_INSTALLMENTS_ENABLED=true`
  - `CARD_PAYMENT_CONCURRENCY=50`
  - `DISABLE_WORKERS=true`
  - `MERCADOPAGO_ORDERS_ENABLED=false`
  - `META_CAPI_CONCURRENCY=3`
  - `META_INTEGRATION_ENABLED=true`
  - `RATE_LIMIT_MODE=enforce`
  - `TRUST_PROXY_HOPS=1`
  - `WHATSAPP_SUPERVISOR_ENABLED=true`
  - `WHATSAPP_WORKER_ENABLED=false`
  - `RATE_LIMIT_REDIS_TIMEOUT_MS=200`

  Flags do Workers espelhadas: `ASYNC_CARD_ENABLED=true`, `CARD_INSTALLMENTS_ENABLED=true`, `CARD_PAYMENT_CONCURRENCY=50`, `MERCADOPAGO_ORDERS_ENABLED=false`, `NOTIFICATIONS_CONCURRENCY=3`, `RATE_LIMIT_MODE=enforce`, `TRUST_PROXY_HOPS=1`, `RATE_LIMIT_REDIS_TIMEOUT_MS=200`.

  Tudo que alcançaria um serviço externo real é neutralizado sem inventar peças (seção 4.7). A rede sem saída é a última barreira.
- **D9. Dados.** Só seed sintético, nunca cópia de produção. A massa de fundo tem volume fixo derivado do tamanho lógico de produção (~1 GB). A contagem agregada por tabela em produção é um passo opcional que exige autorização (P1).
- **D10. Manifesto de produção.** Fica versionado, sem segredos, com o inventário de 15/12/2026 e uma verificação de conformidade do compose. O verificador de drift contra Railway e Neon fica para a fase 2.
- **D11. Travas.**
  - Estender `BackEnd/k6/alvo-local.js` e `BackEnd/k6/banco-local.ts`.
  - Env só inline e fictício, sem `env_file`.
  - Criar `.dockerignore` que exclui `.env*`.
  - Preflight no `lab:up`: recusa variáveis e hosts de produção e confere a memória do Docker.
- **D12. O profile `load` atual fica intacto.** Aposentá-lo é tarefa posterior.
- **D13. Fora do escopo, registrados como recomendações:** seção 9.
- **D14. Workers no espelho (antiga DP1, opção A).** O checkout PIX não gera o PIX: ele cria o `Pagamento` PENDENTE, enfileira `pix-geracao` e responde 202 (`BackEnd/src/modules/pedidos/pedidos.routes.ts:1160-1190`). O QR é gerado pelo `src/workers/pix-gerador.worker.ts`, que chama `paymentGateway.criarPagamentoPix` (linha 107) com `concurrency: 3` fixo (linha 269), no serviço Workers. Por isso o Workers entra no espelho (1 vCPU / 1 GB, `npm run start:worker`, role `cp_workers_v1`, mesma topologia de banco), e o cenário de escrita segue o fluxo real até o QR ficar disponível na consulta. A concorrência 3 do gerador é candidata forte a gargalo da abertura.
- **D15. Latência configurável no mock do Mercado Pago (antiga DP2).** O mock (`BackEnd/test-support/mercadopago-mock/server.mjs`) ganha o parâmetro `MOCK_LATENCIA_MS`, com padrão 0, para os testes atuais não mudarem. No laboratório, o valor é escolhido por rodada (`LAB_MOCK_LATENCIA_MS`, ex.: 300, 500, 1000 ms) e registrado em cada relatório. É um ajuste no substituto que já existe, não um componente novo e não é netem. O valor de referência virá do tempo real de geração em produção, medido depois nos logs, somente leitura e com autorização do Pedro.

## 1. Contexto

### 1.1 Produção (inventário de 15/12/2026)

| Peça | Produção | Observação |
|---|---|---|
| Borda | Proxy de borda da Railway | Distribui entre as réplicas e sobrescreve `X-Real-Ip` (`BackEnd/src/services/client-ip.service.ts:29-34`) |
| Conta Passos Backend | us-east4, 2 réplicas, 4 vCPU / 4 GB cada | `DISABLE_WORKERS=true`, `WHATSAPP_WORKER_ENABLED=false`, start `npm start` |
| Conta Passos Workers | us-east4, 1 réplica, 1 vCPU / 1 GB | Start `npm run start:worker`. Entra no espelho (D14) |
| Conta Passos WhatsApp Worker | us-west2, 1 vCPU / 1 GB | Fora (D2) |
| Conta Passos WAHA | offline | Fora |
| Redis de rate limit | redis:8.2 na Railway (us-east4) | `RATE_LIMIT_REDIS_URL` |
| Redis geral | Upstash (externo) | `REDIS_URL`: cache (`src/config/redis.ts`) e BullMQ (`src/config/bullmq.ts:5`, usado quando `BULLMQ_REDIS_URL` está ausente) |
| Neon primário | Postgres 17, aws-us-east-1, 0,25–1 CU, scale-to-zero em 300 s | `max_connections=450` |
| Neon réplica de leitura | 0,25–1 CU, suspensão em 300 s | Acessada pelo pooler `-pooler` |
| Pooler Neon | PgBouncer: `pool_mode=transaction`, `default_pool_size=0,9×max_connections` por usuário/banco, `max_client_conn=10000`, `max_prepared_statements=1000`, `query_wait_timeout=120` | Documentação da Neon (connection pooling) |
| Mercado Pago, Resend, Meta, R2 | SaaS externos | No laboratório: mock ou neutralizados (4.7) |
| Vercel `/api` | Proxy do navegador para a Railway (`frontEnd/next.config.mjs`, `frontEnd/src/proxy.ts`, `frontEnd/src/lib/server-api.ts`) | Fora da fronteira (D1) |

Topologia de conexão em runtime (Backend e Workers):
- `DATABASE_URL`: primário **direto**, sem pooler.
- `DATABASE_REPLICA_URL`: **pooler da réplica**.
- `DIRECT_URL`: pooler do primário.

O Prisma Client usa só `DATABASE_URL` e `DATABASE_REPLICA_URL` (`BackEnd/src/config/database.ts:15-66`; `prisma/schema.prisma:5-9`). Leituras vão para a réplica, e escritas e `$transaction` vão para o primário.

### 1.2 Achados

- **Inversão DATABASE_URL/DIRECT_URL (apenas reportada).**
  - `DIRECT_URL` só é usada pelo Prisma CLI.
  - A migração de produção roda da máquina do operador, com `.env.main` e role `neondb_owner` (`BackEnd/scripts/assert-production-database.mjs`). Por isso, a inversão nas variáveis da Railway não tem efeito no runtime atual.
  - É uma armadilha latente: um pre-deploy de `prisma migrate deploy` na Railway passaria pelo PgBouncer em modo transação, onde o advisory lock de sessão do Migrate não é garantido.
  - Os nomes contrariam a convenção Prisma/Neon.
  - O laboratório espelha a topologia de runtime como está.
- **`RUNTIME_DATABASE_URL`, `RUNTIME_DIRECT_URL` e `RUNTIME_DATABASE_REPLICA_URL` não são lidas no código.** Busca sem ocorrências no BackEnd.
- **Pool do Prisma sem `connection_limit`.** Sem esse parâmetro, o tamanho do pool depende das CPUs que o motor do Prisma enxerga no host, um valor desconhecido na Railway e diferente no Docker local. Daí a D3.
- **Trava do gateway.** `PAYMENT_GATEWAY=mock` só é aceito com `NODE_ENV=test` ou com o perfil local (`src/services/gateway/index.ts:37-42, 64`). O perfil local escuta em `127.0.0.1` (`src/server.ts:113`) e não serve em container. Daí `NODE_ENV=test` (D5).
- **Resend.** Com `NODE_ENV=test`, o envio vai para a API real do Resend (`src/services/email.service.ts:54-58`). O SDK aceita `RESEND_BASE_URL` (`node_modules/resend/dist/index.cjs`).
- **Risco de vazar o `.env`.** `worker.ts` e o seed fazem `import 'dotenv/config'`, e não há `.dockerignore` em `BackEnd/`. Uma imagem montada com `COPY .` levaria o `.env` real.
- **Rate limit por IP.** Sem `PROXY_CLIENT_IP_SECRET`, as dimensões de IP do rate limit ficam só em observação (`src/services/http-rate-limit.service.ts:25-44`). Produção tem o segredo, então o laboratório também precisa ter um, fictício.
- **`write-test.js` quebrado.** Ele chama `POST /api/inscricoes`, que sempre responde 410 `USE_PEDIDOS_API` (`inscricoes.routes.ts:720-722`), e depois `POST /api/pagamentos/pix`, caminho que a página não usa mais. A página usa `POST /api/pedidos/conferir-selecao` (`frontEnd/src/app/eventos/[slug]/inscricao/page.tsx:648`), `POST /api/pedidos/vincular` (`_components/VinculoStep.tsx:327`), `POST /api/pedidos/:id/checkout` (`page.tsx:893`) e consulta periódica de `GET /api/pedidos/:id` enquanto o PIX é gerado (`page.tsx:497`). O script é reescrito para esse fluxo (4.10).
- **Guardas de host local.** As listas de hosts locais ficam em três lugares:
  - `BackEnd/k6/alvo-local.js`;
  - `BackEnd/k6/banco-local.ts`;
  - `BackEnd/scripts/local-environment.mjs:1`. Esta lista é usada por `db:migrate:deploy`, por `db:roles:ensure:local` e pela guarda de produção.
- **Estado do repositório.** `k6/alvo-local.js` e `k6/banco-local.ts` estão fora do controle de versão, e `seed-write-test.ts`, `cleanup-write-test.ts`, `stress-test.js` e `write-test.js` têm alterações locais não commitadas (15/12/2026). A implementação parte desse estado.
- **Divergência com o Obsidian.** A nota de infraestrutura fala em três URLs Redis; produção usa duas.

## 2. Objetivos, não objetivos e critérios de sucesso

### Objetivos
- **O1.** Subir e derrubar, com um comando, um espelho local da topologia de produção, peça por peça, com limites de CPU e RAM equivalentes.
- **O2.** Medir com k6 quantos usuários o sistema aguenta no fluxo de leitura e na abertura de inscrições, e identificar o gargalo com evidência por componente.
- **O3.** Comparar tamanhos (CU do banco, `connection_limit`, número de réplicas do Backend, latência do Mercado Pago) mudando só variáveis.
- **O4.** Garantir por construção que nada sai para a internet e que nenhuma credencial real entra.

### Não objetivos
- Reproduzir latências de rede, o armazenamento da Neon, o autoscaling ou o scale-to-zero.
- Testar o WhatsApp ou a confirmação de pagamento.
- Mudar código de produção para acomodar o laboratório.
- Medir produção.

### Critérios de sucesso
- `npm run lab:up` sobe o espelho e a medição com o preset escolhido.
- `npm run lab:run` executa um cenário e grava um relatório com veredito de validade.
- Uma rodada válida aponta qual componente saturou primeiro (CPU no teto, conexões esgotadas, fila, pool), com os painéis que o mostram.
- Duas rodadas com presets diferentes produzem relatórios comparáveis no mesmo formato.

## 3. Decisões técnicas

- **DT1. Compose próprio.** Arquivo `docker-compose.lab.yml` na raiz, com nome de projeto fixo `contapassos-lab` (`name:` no arquivo). Redes, volumes e containers ficam isolados dos perfis `test`, `load` e `local` de `docker-compose.yml`. Alternativa descartada: estender o profile `load`, que acopla o laboratório aos serviços da suíte de integração.
- **DT2. Uma imagem de laboratório.** `BackEnd/Dockerfile.lab` executa o mesmo `buildCommand` da Railway. Por padrão, a imagem não remove as dependências de desenvolvimento (prune), porque `node_modules` não muda o desempenho do runtime e a mesma imagem serve às ferramentas: migração e seed com `tsx`. A imagem base é glibc (`node:<versão>-bookworm-slim`), mais próxima do Railpack do que a alpine. A versão do Node vem do manifesto (pendência M1).
- **DT3. `NODE_ENV=test` com o artefato `dist`** (D5). Os efeitos estão listados nos desvios aceitos (5.2).
- **DT4. Borda com HAProxy.** É o equivalente da borda da Railway, peça existente em produção. Faz round-robin entre as réplicas via descoberta DNS (`server-template`), sem health check ativo (a Railway não tem healthcheck configurado), e define `X-Real-Ip` e `X-Forwarded-For`. Escolhido pelas estatísticas por servidor e pela fila, lidas pela medição.
- **DT5. Réplica real.** Streaming replication do PostgreSQL com slot, e PgBouncer ≥ 1.21 em modo transação com os parâmetros da Neon. O pooler do primário existe em produção, mas não participa do fluxo de runtime, e por isso fica fora.
- **DT6. Tamanho por preset.** Arquivos de preset declarativos, porque o Compose não faz contas, e um script que monta as variáveis (incluindo os parâmetros da URL) e valida as combinações.
- **DT7. Rede `espelho` com `internal: true`.** Sem saída para a internet. É a barreira mais forte contra chamadas reais.
- **DT8. Neutralização por destino `.invalid`** (RFC 2606) para os SDKs com URL configurável. A falha é determinística e imediata, sem depender só da rede.
- **DT9. Banco em volume nomeado (disco), com `fsync` e `synchronous_commit` ligados.** O tmpfs zeraria o custo de commit e consumiria a memória do próprio container.
- **DT10. Medição com Telegraf → InfluxDB 1.8 → Grafana**, com dashboards provisionados. O Telegraf foi escolhido no lugar do cAdvisor porque grava direto no InfluxDB 1.8 e tem coletores nativos para Docker, PostgreSQL, PgBouncer, Redis e HAProxy.
- **DT11. k6 em container na rede `medicao`, com `cpuset` dedicado.** Evita o encaminhamento de portas do Docker Desktop e separa as CPUs do gerador das do sistema testado.
- **DT12. Lógica dos comandos do laboratório em `BackEnd/src/scripts/lab/`**, executada com `tsx`, seguindo o padrão de `src/scripts/db/`. As funções puras ficam testáveis pelo vitest (`src/**/__tests__`).

## 4. Desenho

### 4.1 Inventário de componentes do laboratório

**Grupo espelho (rede `espelho`):**

| Serviço (host) | Equivale a | Imagem | Limite | Comando / papel |
|---|---|---|---|---|
| `lab-borda` | Borda da Railway | `haproxy` LTS fixada | 1 vCPU / 512 MB (suposição; deve ficar abaixo de 70% de CPU) | Também na rede `medicao`; publica `127.0.0.1:4100` |
| `lab-backend` (×`LAB_BACKEND_REPLICAS`, padrão 2) | Conta Passos Backend | `Dockerfile.lab` | 4 vCPU / 4 GB cada | `npm start`; `restart: on-failure`; role `cp_api_v1` |
| `lab-workers` | Conta Passos Workers | `Dockerfile.lab` | 1 vCPU / 1 GB | `npm run start:worker` (pendência M2); role `cp_workers_v1` |
| `lab-db-primario` | Neon primário | `postgres:17` (Debian) fixada | Preset | Acesso direto; volume `lab_db_primario` |
| `lab-db-replica` | Neon réplica | `postgres:17` | Preset da réplica | Hot standby por `pg_basebackup -R` com slot; volume `lab_db_replica` |
| `lab-pooler-replica` | Pooler Neon da réplica | PgBouncer ≥ 1.21 fixado por digest | 0,25 vCPU / 256 MB (suposição S2) | Parâmetros da seção 4.3 |
| `lab-redis-geral` | Upstash | `redis:8.2` | 1 vCPU / 1 GB (suposição; pendência M4) | `maxmemory-policy noeviction` (exigência do BullMQ) |
| `lab-redis-rate-limit` | Redis da Railway | `redis:8.2` | 1 vCPU / 1 GB (pendência M4) | — |
| `lab-mercadopago-mock` | Mercado Pago | `node:22-alpine` + `test-support/mercadopago-mock` | 0,5 vCPU / 256 MB | Já existente; latência por `MOCK_LATENCIA_MS` (D15) |

**Serviços pontuais, fora do caminho medido:**
- `lab-migracao`: `npm run db:migrate:deploy && npm run db:roles:ensure:local -- --password-env` como owner no primário, igual ao `migrate-test`.
- `lab-seed`: seção 4.9.
- `lab-limpeza`: reset do estado entre rodadas.

**Grupo de medição (rede `medicao`):**
- `lab-influxdb`: `influxdb:1.8`, em `127.0.0.1:4101`.
- `lab-grafana`: em `127.0.0.1:3101`.
- `lab-telegraf`: nas redes `medicao` e `espelho`, só para coleta; `docker.sock` somente leitura.
- `lab-k6`: `grafana/k6` fixado, `cpuset` dedicado.

Peças de produção que não entram, com motivo:
- WhatsApp Worker e WAHA (D2).
- Pooler do primário (fora do fluxo de runtime).
- Vercel (D1).

### 4.2 Topologia de conexões (env do Backend e do Workers)

- `DATABASE_URL=postgresql://<role>:<senha-ficticia>@lab-db-primario:5432/contapassos_lab?<LAB_DB_URL_PARAMS>`
- `DATABASE_REPLICA_URL=postgresql://<role>:<senha-ficticia>@lab-pooler-replica:6432/contapassos_lab?<LAB_DB_URL_PARAMS>`
- `DIRECT_URL=` (vazia). O pooler do primário não existe no laboratório, e o runtime não lê essa variável. Desvio documentado.
- `LAB_DB_URL_PARAMS`:
  - `sslmode=require`, como em produção.
  - `channel_binding=require` só se a verificação V2 mostrar suporte no Postgres direto, no PgBouncer e no Prisma; se não, é um desvio declarado.
  - `&connection_limit=<N>` quando `LAB_PRISMA_CONNECTION_LIMIT` estiver definido. O mesmo limite vale para os dois pools de cada processo. Sem a variável, o padrão do Prisma vale, e o relatório registra o efetivo medido.
- TLS do Postgres e do PgBouncer com certificado autoassinado gerado no `lab:up`, em um volume. Nunca vai para o repositório.
- `REDIS_URL=redis://lab-redis-geral:6379` e `RATE_LIMIT_REDIS_URL=redis://lab-redis-rate-limit:6379`. Sem TLS, diferente do Upstash; desvio documentado.

### 4.3 Presets e variáveis

Preset do banco: `LAB_PRESET_PRIMARIO` (padrão `neon-1cu`) e `LAB_PRESET_REPLICA` (padrão: igual ao do primário). Os arquivos ficam em `BackEnd/test-support/lab/presets/<nome>.env`.

Fórmulas da Neon:
- `max_connections = max(100, floor(CU_máx × 450,61))`, onde CU_máx é o topo da faixa de autoscaling.
- `default_pool_size = floor(0,9 × max_connections)`.
- `shared_buffers = max(128 MB, (1023 + (1 + max_connections + max_worker_processes) × 256) / 1024 MB)`.
- `maintenance_work_mem` vem do CU mínimo (0,25 CU → 64 MB).
- `effective_cache_size = 75%` da RAM do compute é uma suposição (S1).
- `work_mem` fica no padrão do PostgreSQL, 4 MB (suposição).

| Preset | Representa | CPU | RAM | max_connections | pool PgBouncer |
|---|---|---|---|---|---|
| `neon-piso` | Produção no piso da faixa 0,25–1 (antes de escalar) | 0,25 | 1 GB | 450 | 405 |
| `neon-1cu` (padrão) | Produção no topo da faixa 0,25–1 | 1 | 4 GB | 450 | 405 |
| `neon-2cu` | Faixa 0,25–2 no topo | 2 | 8 GB | 901 | 810 |

Outras variáveis:
- `LAB_BACKEND_REPLICAS` (padrão 2).
- `LAB_PRISMA_CONNECTION_LIMIT` (padrão vazio; valores de estudo: 9, 17, 33, 65).
- `LAB_CPUSET_ESPELHO` (padrão `0-9`) e `LAB_CPUSET_K6` (padrão `10-11`).
- `LAB_MOCK_LATENCIA_MS` (D15; padrão 0; valores de estudo: 300, 500, 1000).

Regras validadas pelo script, que recusa a subida se forem violadas:
- `max_connections` da réplica deve ser maior ou igual ao do primário. É exigência do hot standby do PostgreSQL; a Neon não tem essa restrição.
- Na descida de preset, o `lab:up` faz a réplica registrar os parâmetros novos do primário antes de recriá-la, pelo replay do registro de parâmetros e por um restartpoint. É exigência do pg_control da réplica no hot standby do PostgreSQL; a Neon não tem essa restrição.
- O preset precisa existir.
- `connection_limit` deve ser inteiro positivo.
- `LAB_MOCK_LATENCIA_MS` deve ser inteiro maior ou igual a 0.

Parâmetros fixos do PgBouncer: `pool_mode=transaction`, `max_client_conn=10000`, `max_prepared_statements=1000`, `query_wait_timeout=120`. A autenticação usa SCRAM com `auth_query` ou `userlist` gerado a partir das senhas fictícias.

Parâmetros fixos do primário:
- `wal_level=replica`, `max_wal_senders=5`;
- slot `lab_replica`;
- `fsync=on`, `synchronous_commit=on`;
- `pg_stat_statements` pré-carregado (suposição S3).

### 4.4 Redes

- **`espelho`** (`internal: true`): todos os serviços do espelho, os serviços pontuais e o `lab-telegraf` (só coleta).
- **`medicao`** (bridge comum): `lab-influxdb`, `lab-grafana`, `lab-telegraf`, `lab-k6` e `lab-borda`.
- **A borda é o único ponto de entrada no espelho.** Portas publicadas só em `127.0.0.1`: 4100 (borda), 3101 (Grafana) e 4101 (InfluxDB). Nenhuma porta de banco ou Redis vai para o host.
- Verificação V1: publicar porta em um container ligado ao mesmo tempo a uma rede `internal` e a uma rede comum funciona no Docker Desktop. Se não funcionar, o k6 só roda dentro da rede `medicao`, e a porta 4100 sai do desenho.

### 4.5 Build e imagem

- `BackEnd/Dockerfile.lab`:
  - copia só `package.json`, `package-lock.json`, `prisma/`, `tsconfig.json`, `scripts/`, `src/` e `k6/`;
  - executa `npm ci`, depois `npx prisma generate && npm run build`;
  - `CMD ["npm","start"]`.
- `BackEnd/.dockerignore` exclui `.env*`, `node_modules`, `dist`, `logs`, `test-results` e `*.log`. Não pode excluir nada que o `Dockerfile.test` copia.

### 4.6 Ambiente fictício (âncora inline no compose do laboratório)

**Base:**
- `NODE_ENV=test`;
- `PAYMENT_GATEWAY=mock`, `MERCADOPAGO_MOCK_URL=http://lab-mercadopago-mock:4010`;
- `MERCADOPAGO_MOCK_TIMEOUT_MS` no padrão do env (5000);
- `MERCADOPAGO_VALIDATE_CREDENTIALS_ON_BOOT=false`.

**Flags:** as flags da D8. `PASSWORD_HASH_ROUNDS` vem do manifesto (pendência M3; padrão 10).

**Segredos fictícios:**
- JWT;
- `RATE_LIMIT_KEY_SECRET`;
- `PROXY_CLIENT_IP_SECRET`;
- `PAYMENT_TOKEN_ENCRYPTION_KEYS`;
- `META_INTEGRATION_ENCRYPTION_KEY`;
- senhas das roles.

Todos com o prefixo `lab-ficticio-`, quando o formato permitir. Nenhum `env_file`. O `JWT_ACCESS_SECRET` do seed é o mesmo do Backend, definido na mesma âncora.

### 4.7 Neutralização de saídas externas

| Destino | Como | Participa do cenário? |
|---|---|---|
| Mercado Pago | Mock (`PAYMENT_GATEWAY=mock`), com latência `MOCK_LATENCIA_MS` (D15) | Sim (gerador de PIX no Workers) |
| Resend | `RESEND_API_KEY` fictícia + `RESEND_BASE_URL=http://resend.invalid` | Sim: falha imediata no worker de e-mail. Os jobs de e-mail ficam com falha e retentativa; é um desvio de carga no Workers, medido e declarado |
| Meta CAPI | `META_INTEGRATION_ENABLED=true` (espelho) sem nenhuma `MetaIntegration` no seed. O evento Meta só nasce na confirmação de pagamento (`services/payment-confirmation.service.ts`), fora do cenário. A URL `graph.facebook.com` é fixa no código (`meta-capi.service.ts:73`); a barreira é a rede | Não |
| WhatsApp (supervisor) | `WHATSAPP_PROVIDER` igual ao de produção (`waha`); `WAHA_BASE_URL=http://waha.invalid` e `EVOLUTION_BASE_URL=http://evolution.invalid`. Com `waha`, o supervisor falha como em produção, onde o WAHA está offline (`whatsapp-supervisor.service.ts:262-279`) | Não (ruído de fundo) |
| R2 e Google | Endpoints `.invalid` e chaves fictícias | Não |

### 4.8 Travas e preflight

**Listas de hosts.** Os hosts do laboratório entram por **nome exato**, nunca por prefixo:
- `alvo-local.js`: `lab-borda`.
- `banco-local.ts`: `lab-db-primario`.
- `local-environment.mjs` (`localHosts`): `lab-db-primario`, `lab-db-replica`, `lab-pooler-replica`, `lab-redis-geral`, `lab-redis-rate-limit` e `lab-mercadopago-mock`. Isso também reforça a guarda de produção, que passa a recusar esses nomes.

**Preflight do `lab:up`, executado antes de qualquer `up`.** Ele lê o resultado de `docker compose -f docker-compose.lab.yml config --format json` com as variáveis do preset e recusa a subida quando:
1. algum serviço tem `env_file`;
2. alguma variável `*_URL` aponta para host fora da lista do laboratório e que não termina em `.invalid`;
3. alguma chave da lista proibida tem valor (`MERCADOPAGO_ACCESS_TOKEN_PROD`, `MERCADOPAGO_ACCESS_TOKEN_TEST`, `MERCADOPAGO_PUBLIC_KEY_*`, `MERCADOPAGO_WEBHOOK_SECRET`, `ASAAS_API_KEY`, `GOOGLE_CLIENT_SECRET`); ou um segredo (nome com `SECRET`, `TOKEN`, `PASSWORD`, `KEY`, `HMAC` ou `BEARER`, exceto TTLs, versões de chave e `PASSWORD_HASH_ROUNDS`) não começa com `lab-ficticio-`; ou uma chave de criptografia em base64 difere do valor fictício fixo; ou uma URL traz senha sem `lab-ficticio-`;
4. `PAYMENT_GATEWAY` não é `mock` ou `NODE_ENV` não é `test`;
5. a rede `espelho` não é `internal`;
6. a memória do Docker (`docker info`) está abaixo de 12 GiB, ou há menos de 12 CPUs;
7. as portas 4100, 3101 ou 4101 estão ocupadas;
8. a combinação de presets é inválida (4.3);
9. a conformidade com o manifesto falha (4.14).

**Verificação pós-subida.** Dentro de `lab-backend` e de `lab-workers`, a resolução de um nome externo e um `fetch` para `https://api.resend.com` precisam falhar. Se não falharem, o `lab:up` derruba o laboratório e falha.

### 4.9 Dados (seed sintético)

- **Volume de fundo.**
  - Gerado uma vez por volume, com alvo `LAB_SEED_ALVO_MB=1024` de `pg_database_size`.
  - Proporções fixas e documentadas no script entre usuários, eventos encerrados, pedidos, inscrições, pagamentos e jobs. São uma suposição, sem cópia de produção.
  - Dados fictícios: CPFs válidos gerados, e-mails `@k6test.com.br`, nomes sintéticos.
  - O passo opcional **P1** (só com autorização explícita do Pedro) é uma leitura somente leitura de contagens agregadas por tabela e de `SHOW` de parâmetros na Neon, para calibrar as proporções e a S1. Nenhuma linha de dado pessoal.
- **Massa do cenário:**
  - evento com inscrições abertas, tipos de inscrição, categorias e vagas suficientes, sem integração Meta, recriado a cada rodada;
  - N usuários persistentes: criados uma vez por volume e nunca apagados pela limpeza. Apagar usuário varre pedidos por linha, porque pedidos.comprador_id não tem índice em produção, e o laboratório não cria índice. Os JWT, assinados pelo segredo fictício com validade de 24 h, são regerados a cada rodada;
  - saída em `BackEnd/k6/test-data.json`, que já está no `.gitignore`.
- **Execução.** Roda como `lab-seed` na rede `espelho`, com a role owner, a partir da imagem do laboratório. O seed passa pela trava `banco-local.ts`.
- **Estado inicial padronizado de cada rodada (`lab-limpeza`):**
  - remove os pedidos, inscrições, pagamentos e e-mails do cenário e o evento;
  - para a rodada (falha fechada) se ainda houver linha apontando para os usuários do cenário, em qualquer FK para usuarios;
  - recria o evento e garante os N usuários sem recriar os existentes. Restaura atualizado_em = criado_em neles, porque o vínculo grava o telefone no perfil a cada inscrição e o @updatedAt move a coluna mesmo sem mudança de valor;
  - `FLUSHALL` nos dois Redis;
  - `CHECKPOINT` e `ANALYZE` no primário;
  - aguarda o atraso da réplica voltar a 0.

### 4.10 Cenários k6

**Emulação da Vercel** (`BackEnd/k6/borda-vercel.js`, novo módulo compartilhado):
- adiciona `x-cp-client-ip`, com um IP determinístico por VU no bloco 198.18.0.0/15 (RFC 2544), e `x-cp-proxy-secret` vindo de `__ENV.LAB_PROXY_SECRET`;
- usado pelos dois cenários;
- `BASE_URL=http://lab-borda`, validado por `exigirAlvoLocal`.

**Leitura (`k6/stress-test.js`).** Fases f1 a f6 existentes (`/api/eventos` e `/api/eventos/:slug`), com os cabeçalhos da emulação.

**Abertura de inscrições** (`k6/write-test.js`, reescrito para o fluxo de pedidos):
1. `POST /api/pedidos/conferir-selecao`;
2. `POST /api/pedidos/vincular`;
3. `POST /api/pedidos/:id/checkout` com PIX;
4. consulta de `GET /api/pedidos/:id`, no mesmo intervalo da página, até o QR aparecer ou um teto de 120 s.

Os corpos seguem os schemas do servidor (`modules/tipos-inscricao/selecao.routes.ts`, `conferir-selecao.service.ts`) e o que a página envia. O Plan detalha.

Métricas por etapa:
- `cp_conferir_duration`, `cp_vincular_duration`, `cp_checkout_duration` e `cp_pix_pronto_duration`;
- erros por etapa e por código HTTP;
- `cp_pix_timeout`.

Fases: as fw1 a fw5 existentes, reaproveitadas, com a fw5 em chegada aberta. A matriz de estudo combina:
- presets `neon-piso`, `neon-1cu` e `neon-2cu`;
- `LAB_PRISMA_CONNECTION_LIMIT` vazio, 9, 17, 33 e 65;
- `LAB_MOCK_LATENCIA_MS` 0, 300, 500 e 1000;
- `LAB_BACKEND_REPLICAS` 2 (produção), com 1 e 3 só como estudo.

**Execução:** `npm run lab:run -- --cenario=leitura|abertura --fase=<nome>`. A execução aplica o estado inicial padronizado, executa o k6 em `lab-k6` com `--out influxdb=http://lab-influxdb:8086/k6_lab --tag execucao=<id>` e gera o relatório (4.13). Mudar preset, pool, latência do mock ou réplicas exige `lab:up` com os novos valores, que recria só os serviços afetados.

### 4.11 Medição e dashboards

**Acesso ao InfluxDB.** Autenticação ligada. `lab_admin` só cria bases e usuários na inicialização. `lab_escrita` (WRITE nas duas bases) é usado pelo k6 e pelo Telegraf. `lab_leitura` (READ nas duas bases) é usado pelas fontes do Grafana e pela CLI. As senhas são fictícias (`lab-ficticio-`) e definidas uma vez no compose. O anônimo do Grafana (Viewer) só lê. Sem credencial, a porta 4101 responde 401.

**Coleta do Telegraf** (base `telegraf_lab`), com intervalo de 5 s:
- **docker:** CPU em % do limite, `throttled_periods`, memória contra o limite, rede, reinícios por container.
- **cpu:** CPU total da VM do Docker.
- **postgresql** (primário e réplica):
  - conexões por `usename` e estado contra `max_connections`;
  - TPS, locks em espera, *cache hit*;
  - atraso de replicação, por `pg_stat_replication` e `pg_last_xact_replay_timestamp`.
- **pgbouncer:** `cl_active`, `cl_waiting`, `sv_active`, `sv_idle` e `maxwait` por pool.
- **redis ×2:** ops/s, clientes, memória e chaves. No `redis-geral`, também o tamanho das filas BullMQ (`pix-geracao`, `emails`; prefixo padrão `bull`), pela contagem das chaves `wait` e `active`.
- **haproxy:** requisições e sessões por réplica, fila e 5xx.
- O Telegraf usa a role `lab_monitor` (`pg_monitor`) e o usuário de estatísticas do PgBouncer. A interferência (1 ou 2 conexões por instância) é declarada.

**Dashboards provisionados:**
1. Rodada (visão geral filtrada por `execucao`);
2. k6;
3. Containers (CPU, *throttling*, memória);
4. PostgreSQL (primário e réplica);
5. PgBouncer;
6. Redis (geral e rate limit, incluindo as filas);
7. Borda.

### 4.12 Validade da rodada

A rodada é **válida** quando todas as condições abaixo valem:
- CPU total da VM com p95 abaixo de 85%;
- CPU do `lab-k6` com p95 abaixo de 80% do seu `cpuset`;
- `dropped_iterations = 0` nas fases de chegada aberta;
- nenhum OOM kill em container do laboratório (eventos `oom` do Docker na janela da fase medida) e nenhum reinício;
- memória usada da VM do Docker (`used_percent` do plugin `mem` do Telegraf) com pico de até 90% na fase medida;
- `lab-borda` e `lab-pooler-replica` com p95 de CPU abaixo de 70% do limite.

Se alguma falhar, o relatório recebe `INVÁLIDA` e o motivo. *Throttling* de um container no próprio teto é comportamento legítimo, não invalida a rodada, e vira evidência de gargalo.

### 4.13 Relatório e manifesto de execução

Pasta: `BackEnd/test-results/lab/AAAA-MM-DD_HHMMSS_<cenario>-<fase>_<preset>_pool<N|padrao>_mp<latencia>_r<replicas>/`. Uma pasta existente nunca é sobrescrita: se ela já existir, a execução falha. Arquivos:
- **`RELATORIO.md`:**
  1. aviso fixo: "Números absolutos otimistas: sem latência de rede, armazenamento Neon, autoscaling, cold start nem limites do Upstash";
  2. identificação, inclusive se houve aquecimento, com os p50 dele;
  3. validade (cada critério com seu valor);
  4. resultados: req/s, p50, p95 e p99 por etapa, erros por código e VUs;
  5. saturação por componente: pico de CPU em % do limite, memória, conexões contra o máximo, `cl_waiting`, filas BullMQ, atraso da réplica, pool efetivo por processo;
  6. link do Grafana com o intervalo da rodada;
  7. "Conclusão / gargalo", preenchida por quem analisa.
- **`execucao.json`:**
  - id; data e hora de início e fim;
  - git SHA e se há alterações locais no código testado (`BackEnd`, fora dos arquivos do laboratório);
  - `impressaoDoLaboratorio`: sha256 dos arquivos do laboratório, que não é versionado;
  - preset do primário e da réplica, `connection_limit`, réplicas, `LAB_MOCK_LATENCIA_MS`;
  - cenário e fase;
  - `aquecimento`: se foi feito ou não, com as etapas do smoke descartado;
  - digests das imagens, versões do k6 e do Node;
  - memória e CPUs da VM;
  - `pg_database_size`;
  - resultado de cada critério de validade.
- **`k6-resumo.json`:** `--summary-export`.

Os dados brutos ficam no InfluxDB (volume `lab_influxdb`) e não são gravados na pasta. O commit dos relatórios fica a critério do Pedro.

### 4.14 Manifesto de produção e conformidade

`BackEnd/test-support/lab/manifesto-producao.json`, sem segredos. Conteúdo:
- `inventariadoEm: "2026-12-15"`;
- serviços, com região, réplicas, CPU, memória, comando de start, build, política de restart, healthcheck e flags não secretas;
- Redis (provedor e versão);
- Neon (PG 17, faixas de CU, `max_connections`, pooler, scale-to-zero, retenção do histórico);
- topologia de conexão (qual URL vai para onde e os parâmetros presentes);
- `pendencias` (seção 10);
- `desviosAceitos`, cada um com justificativa (lista da seção 5.2).

A conformidade é uma função pura em `src/scripts/lab/conformidade.ts`, que compara o compose normalizado com o manifesto. Ela falha quando:
- um serviço do espelho não existe no manifesto ("nada que não exista em produção");
- um serviço do manifesto que participa do cenário está ausente;
- um limite ou flag diverge sem constar em `desviosAceitos`.

O CU, o pool, a latência do mock e as réplicas são variáveis de estudo: o manifesto registra o valor de produção, e a conformidade só exige que o padrão seja igual a ele. A conformidade roda no preflight e em `npm run lab:verificar`.

### 4.15 Comandos (`BackEnd/package.json`)

- `lab:up -- [--preset=<p>] [--preset-replica=<p>] [--pool=<N>] [--replicas-backend=<N>] [--latencia-mp=<ms>]`: preflight, build, subida com `--wait`, migração e seed de fundo se o volume for novo, e verificação de saída bloqueada.
- `lab:run -- --cenario=... --fase=...`: estado inicial padronizado, k6 e relatório. Antes da rodada, se algum serviço persistente do espelho (todos menos backend e workers) reiniciou desde o último aquecimento do cenário, roda o smoke do cenário (fw1 ou f1). Esse smoke é descartado e não grava no InfluxDB. Motivo: produção chega aquecida à abertura, e a 1ª rodada fria mediu o vincular com cerca de 6× a mediana.
- `lab:down`: para o laboratório e mantém os volumes.
- `lab:reset`: `down -v`, só do projeto `contapassos-lab`.
- `lab:verificar`: conformidade com o manifesto.

### 4.16 Host

Recursos do Docker Desktop (D4): 13 GB de memória e 12 CPUs, em Settings → Resources (backend Hyper-V). Aplicar reinicia o Docker Desktop e derruba todos os containers; antes disso é preciso avisar o Pedro e ter a confirmação dele. No Hyper-V a memória da VM fica reservada enquanto o Docker Desktop está aberto, então aplicar exige cerca de 9 GB a mais livres no host, mais 2,5 GB de folga. A memória anterior (4096 MiB) é registrada e restaurada ao fim do trabalho com o laboratório. O preflight bloqueia a subida com menos de 12 GiB medidos pelo `docker info`.

### 4.17 Convivência com o que já existe

- `docker-compose.yml` e os profiles `test`, `load` e `local` não mudam (D12).
- `test:docker:*` continua igual.
- O `.dockerignore` novo precisa ser compatível com o `Dockerfile.test`.
- O `test-support/k6/rate-limit.js` continua no profile `load`.
- O mock do Mercado Pago com `MOCK_LATENCIA_MS` ausente ou 0 se comporta exatamente como hoje.

## 5. Limitações

### 5.1 O que o laboratório não reproduz

- Latência Railway↔Neon e Railway↔Upstash (D6).
- Commit com quórum de safekeepers da Neon, e o armazenamento remoto com cache de arquivos local.
- Autoscaling: o preset fixa o compute.
- Cold start do scale-to-zero.
- Limites do plano Upstash (comandos/s e conexões) e o TLS do Upstash.
- Borda da Vercel.
- O algoritmo exato de balanceamento da borda da Railway: o laboratório supõe round-robin (S4).
- Mecanismo da réplica: a Neon lê do pageserver, o laboratório usa streaming replication. O atraso e o comportamento sob carga diferem.
- Se o PgBouncer da Neon divide CPU com o compute (S2).
- Latência real do Mercado Pago (aproximada pela D15) e do Resend.
- Imagem do Railpack contra `bookworm-slim`.
- O k6 divide a máquina física com o sistema testado.

### 5.2 Desvios aceitos (também listados no manifesto)

1. **`NODE_ENV=test`.**
   - A rota `/api/test-support/rate-limit` existe (`app.ts:142`).
   - `x-test-actor` é aceito; os scripts não o enviam (`http-rate-limit.service.ts:81`).
   - O piso de hash de produção não se aplica; ele é compensado por `PASSWORD_HASH_ROUNDS` igual ao de produção (`utils/hash.ts:7`).
   - Os cookies ficam sem `__Host-`.
   - `verificarServidorHttp` não roda.
   - O singleton do Prisma fica em `globalThis`.
   - O logger é igual (`false`).
2. `DIRECT_URL` vazia, porque o pooler do primário ficou fora.
3. Redis sem TLS.
4. `channel_binding`, se a verificação V2 falhar.
5. `pg_stat_statements` pré-carregado (S3).
6. Resend apontado para `.invalid`.
7. Healthcheck do Docker só para orquestração, sem efeito na borda.
8. Latência do Mercado Pago simulada pelo mock (D15).
9. Cache de domínio de e-mail aquecido pela limpeza: `email-domain:v1:k6test.com.br = {"status":"valid"}` no `lab-redis-geral`, com TTL de 86400 s. Motivo: a rede sem saída não resolve DNS externo, e o `vincular` e o checkout PIX recusariam o e-mail com 422 (aprovado pelo Pedro em 15/12/2026).

## 6. Estratégia de testes

**Unitários (vitest, `src/scripts/lab/__tests__/`):**
- **T1. Fórmulas dos presets.** 0,25 → 112; 0,5 → 225; 1 → 450; 2 → 901. O pool vale `floor(0,9×)`, e `shared_buffers` vale 128 MB em 1 CU. A faixa 0,25–1 dá 450.
- **T2. Conformidade.**
  - Igual: passa.
  - Limite divergente: falha.
  - Divergência listada em `desviosAceitos`: passa.
  - Serviço extra: falha.
  - Serviço do cenário ausente: falha.
- **T3. Preflight.**
  - `env_file`, host remoto, chave proibida com valor, `PAYMENT_GATEWAY≠mock`, `NODE_ENV≠test` e rede não interna: cada um falha.
  - Host `.invalid` e host do laboratório: passam.
  - Réplica com `max_connections` menor que o primário: falha.
  - Latência do mock negativa ou não inteira: falha.
- **T4. Avaliador de validade.** Os limites de cada critério, inclusive a memória da VM (90% válida, acima de 90% inválida, sem medição inválida); o *throttling* no teto não invalida.
- **T5. Guardas.**
  - `exigirAlvoLocal('http://lab-borda')` aceita, e um host remoto falha.
  - `exigirBancoLocal` aceita `lab-db-primario`.
  - `isLocalHost('lab-db-primario')` é verdadeiro, e a guarda de produção recusa esse host.
  - Se a configuração do vitest não alcançar `k6/`, os módulos testáveis vão para `src/scripts/lab/`, e o k6 os importa. O Plan decide.
- **T6.** `borda-vercel.js`: IP distinto por VU, válido, dentro de 198.18.0.0/15 e determinístico.
- **T7. Latência do mock.** Com `MOCK_LATENCIA_MS` ausente ou 0, a criação de PIX responde sem atraso adicional; com 300, responde com atraso ≥ 300 ms.

**Aceitação (manual, com evidência registrada no Plan):** critérios da seção 8.

**Regressão:** `npm test` e a suíte de integração em Docker (`test:docker:*`) continuam verdes. A imagem do `Dockerfile.test` continua sendo construída com o `.dockerignore` novo.

## 7. Riscos

| Risco | Mitigação | Teste |
|---|---|---|
| Rodada medida com o ambiente frio (a 1ª depois de um reinício) | Aquecimento automático por assinatura dos containers persistentes | CA11 |
| Credencial real entrar no laboratório | `.dockerignore`, env só inline, preflight com lista proibida, rede `internal` | T3, CA4, CA5 |
| Chamada a serviço externo real | Mock, destinos `.invalid` e rede sem saída | CA5 |
| Docker travar por falta de recursos (precedente no `REPORT.md` de 31/07/2026) | Recursos do Docker Desktop, preflight de memória, limites em todos os containers, `cpuset` do k6 | CA1, CA9 |
| Reinício do Docker Desktop derrubar containers de outros projetos | Aviso e confirmação do Pedro antes | Procedimento no Plan |
| Host sem memória livre para a VM de 13 GB | Conferir antes pelo menos 11.776 MB disponíveis; fechar aplicativos; devolver os 4 GB ao fim | Task 35 do Plan |
| Overcommit de memória (limites somam mais que a VM) distorcer ou derrubar a rodada | Validade: OOM kill e memória da VM acima de 90% invalidam | T4, CA9 |
| Dados brutos da medição apagados por consulta anônima (Grafana) ou por página aberta no host (POST na 4101) | Autenticação no InfluxDB; fontes do Grafana com usuário só leitura | Task 23b do Plan |
| Resultado distorcido por disputa de CPU | Critérios de validade (4.12) | T4, CA9 |
| Laboratório divergir de produção com o tempo | Manifesto datado, conformidade no preflight, drift checker na fase 2 | T2 |
| Conclusões absolutas otimistas demais | Aviso fixo no relatório; usar para comparação relativa e para localizar o gargalo | CA10 |
| Rodadas não comparáveis | Estado inicial padronizado e manifesto de execução | CA11 |
| Deriva dos usuários persistentes do cenário | Recusa de referências soltas e hash na linha do estado inicial | CA11 |
| Atraso da réplica gerar erro de leitura após escrita | Atraso medido no dashboard. Se ocorrer, é um achado sobre o código, não uma falha do laboratório | CA6 |
| Falha do Resend gerar carga extra no Workers | Medida e declarada; o mock do Resend fica como decisão futura | Relatório |
| Latência do mock diferente da real | Valor registrado por rodada; referência medida em produção depois, com autorização | Relatório |
| Imagem ou versão diferente da Railway | Versão do Node e digests registrados; pendência M1 | `execucao.json` |
| Conflito de portas | 4100, 3101 e 4101 checadas no preflight | T3 |

## 8. Critérios de aceite

- **CA1.** `npm run lab:up` com o preset padrão sobe todos os serviços saudáveis. `docker inspect` mostra os limites da seção 4.1 e as `max_connections` do preset (`SHOW max_connections` = 450). A subida também se recupera de containers parados por `docker stop`/`kill` e ignora avulsos de `run`.
- **CA2.** `npm run lab:down` para o laboratório e preserva os volumes. Um novo `lab:up` não refaz o seed de fundo. `lab:reset` remove só os volumes do `contapassos-lab`.
- **CA3.** Com `--preset=neon-2cu`, o primário fica com 2 CPU, 8 GB e `max_connections=901`, e o PgBouncer com `default_pool_size=810`. De volta ao padrão (`lab:up` sem opções), primário e réplica ficam com `max_connections=450` e a réplica em streaming, sem intervenção manual.
- **CA4.** O preflight recusa cada caso da seção 4.8, com mensagem clara.
- **CA5.** Dentro de `lab-backend` e de `lab-workers`, a resolução de nome externo e o HTTPS para a internet falham.
- **CA6.** Uma escrita no primário aparece na réplica. `pg_stat_replication` mostra `streaming`. `SHOW CONFIG` do PgBouncer confirma o modo transação, o pool de 405 e `max_prepared_statements=1000`.
- **CA7.** Durante um smoke, `pg_stat_activity` mostra leituras de `cp_api_v1` chegando à réplica pelo pooler e escritas indo direto ao primário. A borda distribui entre 40% e 60% para cada réplica.
- **CA8.** Com `--pool=9`, nenhum processo passa de 9 conexões por pool. Sem `--pool`, o relatório registra o pool efetivo medido.
- **CA9.** As fases smoke dos dois cenários (f1 e fw1) terminam com 0% de erro. Na abertura, chegam ao QR disponível. O relatório sai com validade preenchida.
- **CA10.** O `RELATORIO.md` contém o aviso fixo, todas as seções da 4.13 e o link do Grafana. Os 7 dashboards abrem com dados da rodada.
- **CA11.** Duas rodadas seguidas da mesma fase partem do mesmo estado inicial: mesma contagem de linhas do cenário, mesma impressão (hash) das linhas dos usuários do cenário e Redis vazio.
- **CA12.** Com IPs distintos por VU, nenhum 429 e nenhum `bloqueariam` na dimensão `ip`. Com um IP fixo além do teto, a dimensão `ip` registra excesso: `bloqueariam` em `observe`, ou 429 se a produção tiver override em `enforce` (M5). O laboratório não liga `enforce` que não exista em produção.
- **CA13.** `npm run lab:verificar` passa. Alterar o limite de CPU de um backend no compose faz a verificação falhar.
- **CA14.** `npm test` e a suíte de integração em Docker continuam verdes, e o `docker-compose.yml` não muda.
- **CA15.** Com `--latencia-mp=500`, o `cp_pix_pronto_duration` da fase fw2_carga cresce em relação à rodada com 0, e o tamanho da fila `pix-geracao` aparece no dashboard de Redis.

## 9. Fora do escopo e recomendações separadas

- Corrigir a inversão `DATABASE_URL`/`DIRECT_URL` (seção 1.2).
- Fixar `connection_limit` em produção, com o valor apontado pelo laboratório.
- Revisar o scale-to-zero da Neon (ligado, 300 s) antes das aberturas, e a janela de histórico de 6 h.
- Configurar o healthcheck da Railway.
- Atualizar a nota de infraestrutura do Obsidian: dois Redis (Upstash para geral/BullMQ e Railway para rate limit) e o WhatsApp Worker em us-west2.
- Confirmar a finalidade das variáveis `RUNTIME_*`, que o código não lê.
- Verificador de drift somente leitura contra Railway e Neon (fase 2).
- Aposentar o `backend-load` e o `k6` do profile `load`.
- Religar o WhatsApp Worker e o cenário de confirmação de pagamento.
- Netem e mock do Resend (D6).
- Avaliar a concorrência fixa 3 do `pix-gerador.worker.ts`, se o laboratório confirmar que ela é o gargalo.
- Medir em produção o tempo real de geração do PIX (logs, somente leitura, com autorização) para calibrar a D15.

## 10. Pendências do manifesto (não bloqueiam; há padrão definido)

- **M1.** Versão do Node usada pelo Railpack (dos logs de build). Padrão: Node 22.
- **M2.** Start command do serviço Workers. Lido em 15/12/2026: `npm run start:worker`.
- **M3.** `PASSWORD_HASH_ROUNDS` de produção. Padrão: 10.
- **M4.** Limites do Redis da Railway e plano do Upstash. Padrão: 1 vCPU / 1 GB cada.
- **M5.** `RATE_LIMIT_POLICY_OVERRIDES_JSON` (se existe), `RATE_LIMIT_MP_PIX_CREATE_PER_MINUTE`, `TEMPO_RESERVA_MINUTOS` e demais flags do Workers. Padrão: valores padrão do `env.ts`.

## 11. ADR sugerido

**Contexto.** A capacidade de produção na abertura de inscrições é desconhecida e não pode ser medida em produção.

**Decisão.** Laboratório local que espelha produção peça por peça, com:
- manifesto de produção versionado e verificação de conformidade;
- `NODE_ENV=test` sobre o artefato de produção, para manter a trava do gateway;
- rede do espelho sem saída;
- medição fora do espelho.

**Alternativas.**
- Espelho proporcional: extrapolação não linear, descartada.
- Estender o profile `load`: acopla à suíte de integração.
- Teste em produção: proibido.

**Consequências.** Comparações relativas confiáveis e números absolutos otimistas. A fidelidade depende de manter o manifesto atualizado.

## Suposições

- **S1.** `effective_cache_size` = 75% da RAM do preset. Pode ser conferido pelo P1.
- **S2.** O PgBouncer da Neon roda na VM de compute. No laboratório, ele tem container e limite próprios.
- **S3.** A Neon pré-carrega `pg_stat_statements`.
- **S4.** A borda da Railway distribui em round-robin, sem afinidade.
- O volume de ~1 GB cabe no cache dos dois ambientes, então as proporções do seed pesam mais nos planos de consulta do que na E/S.

## Verificações de implementação

- **V1.** Porta publicada em container ligado a uma rede `internal` e a uma rede comum.
- **V2.** `channel_binding=require` no Postgres direto, no PgBouncer e no Prisma 5.22.
- **V3.** Imagem do PgBouncer ≥ 1.21 com SCRAM e `max_prepared_statements`.
- **V4.** Saída InfluxDB v1 na versão fixada do k6.
