# Conta Passos - Laboratório Espelho de Carga - Plan

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans` para executar este Plan tarefa por tarefa. Os passos usam checkbox (`- [ ]`). Os commits ficam a critério do Pedro: onde a skill faria um commit, este Plan diz **"commit a critério do Pedro"**.

Status: aprovado pelo Pedro em 15/12/2026 (pedido de implementação).
Spec: [[Conta Passos - Laboratório Espelho de Carga - Spec]] (aprovada em 15/12/2026).

**Objetivo:** subir com um comando um espelho local da produção do Conta Passos, peça por peça e com limites equivalentes, para medir com k6 a capacidade da abertura de inscrições e localizar o gargalo.

**Arquitetura:**
- `docker-compose.lab.yml` próprio (projeto `contapassos-lab`) com dois grupos:
  - **espelho**, na rede `internal`: borda HAProxy, 2 réplicas do Backend, Workers, primário, réplica por streaming, PgBouncer, 2 Redis e o mock do Mercado Pago;
  - **medição**: InfluxDB 1.8, Grafana, Telegraf e k6.
- A lógica dos comandos fica em `BackEnd/src/scripts/lab/`, com funções puras testadas pelo vitest: presets e fórmulas da Neon, opções, preflight, conformidade com o manifesto de produção, validade da rodada e relatório. Uma CLI `lab.ts` executada com `tsx` orquestra o Docker.
- Os scripts k6 seguem o fluxo real de pedidos e emulam os cabeçalhos do `/api` da Vercel.

**Tecnologias:** Node 22, TypeScript, vitest 4, Prisma 5.22, Fastify 5, BullMQ, PostgreSQL 17 (Debian), PgBouncer ≥ 1.21, HAProxy 3.2, Redis 8.2, InfluxDB 1.8, Grafana 11.6, Telegraf 1.34, k6 1.6.1, Docker Compose v2 no Docker Desktop (WSL2).

**Fonte de verdade:** a Spec aprovada em 15/12/2026.

---

## Convenções

- **Repositório:** `C:\Users\pedro\Documents\GitHub\ContaPassos`. Os comandos rodam em `BackEnd/` (Git Bash), salvo indicação.
- **Testes unitários:** `npx vitest run <arquivo>`. A suíte inteira roda com `npm test`.
- Os módulos fora de `src/` (`k6/`, `scripts/`) entram nos testes por `import(pathToFileURL(...))`. Assim o `tsc` do build não tenta resolvê-los, já que `rootDir` é `src`.
- O código parte do estado atual da árvore, que tem alterações locais não commitadas em `BackEnd/k6/` (Spec 1.2). Não descarte essas alterações.
- **Nenhum comando aponta para produção.** Nenhum arquivo `.env*` é lido pelo laboratório.
- O k6 envia `Origin: https://contapassos.invalid` nas mutações, exigido pelo `strictOriginMiddleware` (`BackEnd/src/middlewares/origin.middleware.ts`), como o navegador faz através da Vercel. Não é desvio.
- `DIRECT_URL` fica **ausente** nos serviços de runtime (a Spec diz "vazia"; o efeito é o mesmo, porque o runtime não a lê).

## Etapas (cada uma é revisada antes da seguinte)

| Etapa | Tasks | Conteúdo | Verificações |
|---|---|---|---|
| 1 | 1–2 | Travas de host e `.dockerignore` | T5 |
| 2 | 3–9 | Núcleo puro: presets, opções, PgBouncer, preflight, manifesto e conformidade, validade | T1, T2, T3, T4 |
| 2b | 9b, 35 | Correções da revisão da Etapa 2 e VM de 13 GB; recursos do Docker Desktop (avisar o Pedro e esperar a confirmação) | T2, T3, T4 |
| 3 | 10–13 | Fixação de imagens, `Dockerfile.lab`, compose do espelho, borda | **V1** |
| 4 | 14–18 | Banco: certificados TLS, primário, réplica, PgBouncer, migração | **V2, V3** |
| 5 | 19 | Latência do mock do Mercado Pago | T7 |
| 6 | 20–23 | Medição: InfluxDB, Grafana, Telegraf, dashboards | **V4** |
| 6b | 23b | Autenticação no InfluxDB (correção da revisão da Etapa 6) | — |
| 7 | 24–27 | Seed de fundo, massa do cenário, limpeza | — |
| 8 | 28–30 | k6: `borda-vercel.js`, `stress-test.js`, `write-test.js` reescrito | T6 |
| 9 | 31–34 | CLI `lab:*`, rodada e relatório, `package.json` | — |
| 11 | 36–38 | Aceite CA1–CA15 e regressão | CA1–CA15 |

## Notas de execução (revisões das Etapas 1–3, 15/12/2026)

- **Imagens fixadas por tag exata e digest (Spec 4.1, "fixada").** Toda imagem no `docker-compose.lab.yml` e no `Dockerfile.lab` usa `<tag de patch>@sha256:<digest>`, com os digests baixados na Task 10: `node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070`, `node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498`, `postgres:17.12-bookworm@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7`, `redis:8.2.13@sha256:6958cfe3442d4b115602fcba225504639ce0044f8839dd7f0923220ce9acfc15`, `haproxy:3.2.28@sha256:1333a4043a1ede2a5573958dc4cd640248c14f67d046b4db25b7d089ab0dc30f`, `influxdb:1.8@sha256:299ebda2c7e308dbef42e26ac9b8fd1d9b3bcb8a0aee80c6509aa0219c1d0290`, `grafana/grafana:11.6.0@sha256:62d2b9d20a19714ebfe48d1bb405086081bc602aa053e28cf6d73c7537640dfb`, `telegraf:1.34@sha256:2173764352db5591bebe02d3f965cc64cdd357ff8439f57e45b6a1885eb50333`, `grafana/k6:1.6.1@sha256:a5ad6bc089a08d77c3ec49f3db8c6fa7a148e4073efcac44c675dbaf3568d8e1`. Onde um bloco do Plan mostra só a tag, aplique a forma fixada. Se a tag de patch exata não existir no registro, use a tag do Plan com o digest. O PgBouncer segue a Task 17 (digest próprio).
- **`npx tsx -e "import(...)"` nos passos de verificação.** O `BackEnd/package.json` não é `"type": "module"`; no `import()` a partir do eval os exports nomeados ficam em `default`. Nos comandos desse tipo, use `(c.default ?? c).funcao` em vez de `c.funcao`.
- **`conferirConformidade` tem 3 argumentos desde a Task 9b.** Em qualquer comando de verificação (Tasks 18, 34, 36), passe o `pgbouncer.ini` gerado: `conferirConformidade(compose, manifesto, fs.readFileSync('test-support/lab/gerado/pgbouncer.ini', 'utf8'))`, com o padrão `(c.default ?? c)` da nota acima.
- **Serviços pontuais também têm limites e `cpuset` (Spec, riscos: "limites em todos os containers").** `lab-certificados` (0,25 vCPU / 128 MB), `lab-migracao`, `lab-seed` e `lab-limpeza` (1 vCPU / 1 GB cada) usam `cpuset: ${LAB_CPUSET_ESPELHO:-0-9}`. Vale para os serviços que as Tasks 25 e 26 criam.
- **Primário só aceita TLS pela rede (a Neon recusa conexão sem TLS).** No `pg_hba.conf`, as linhas de rede (`all` e `replication`) usam `hostssl` em vez de `host`; `trust` continua só no socket e no loopback. Verificação: `sslmode=disable` com `cp_api_v1` no primário é recusado; a réplica volta a fazer streaming com `pg_stat_ssl.ssl = t` para o `walreceiver`.
- **Isolamento do k6 (Task 23, Passo 5): aceite `erro=1050` (timeout) ou `erro=1101` (DNS).** A rede `medicao` não é interna, e o DNS do Docker repassa nomes desconhecidos ao DNS externo; o NXDOMAIN chega em 2–4 s, depois do timeout de 3 s. A prova forte é por IP: de dentro do `lab-k6`, `nc -z <IP do primário na rede espelho> 5432` falha sem rota.
- **Task 23b, Passo 7: pré-condição.** Rode com o laboratório completo de pé (`docker compose -f docker-compose.lab.yml up -d --wait`); sem borda e Redis, o k6 falha no `/health` e o Telegraf registra `E!` de DNS.
- **Limitação aceita do InfluxDB 1.8:** `DROP RETENTION POLICY` exige só WRITE, então o `lab_escrita` consegue apagar o RP `autogen` (recriar exige admin). O risco é o mesmo do `DELETE` que a Task 30 usa de propósito; a credencial de escrita só existe no k6, no Telegraf e nos comandos do operador. Nenhum comando do lab usa `DROP RETENTION POLICY`.
- **`lab-limpeza` só roda por `compose run` (revisão da Etapa 7).** Sem profile, ele subia em todo `up`, em paralelo com o boot, e o FLUSHALL apagava os agendadores do BullMQ. O serviço ganha `profiles: ["pontual"]` (o `compose run lab-limpeza` ativa o profile do serviço nomeado). Todo `config` usado por preflight e conformidade (verificações e `renderizarCompose` da Task 34) passa `--profile k6 --profile pontual`, para os limites do `lab-limpeza` continuarem verificados. O `lab-seed` continua sem profile (está na cadeia de `depends_on`). Verificação: depois de `up -d --wait`, `ps -a` não lista `lab-limpeza`.
- **Agendadores do BullMQ: procure `bull:expiration:repeat:*`, não `bull:expiration:*`** (Task 27, Passo 6, e `aguardarAgendadores` da Task 34). O worker vivo recria `stalled-check` e `meta` sem o agendador; só as chaves `repeat` provam o `upsertJobScheduler` do boot.
- **`gracefulStop: '130s'` em todas as fases do `write-test.js` (revisão da Etapa 8, achado Importante).** O padrão do k6 (30 s) interrompia em silêncio as iterações que ainda esperavam o QR: no `constant-arrival-rate` da fw5 (60 s), uma chegada em t=50 s tinha só ~40 s em vez do teto de 120 s da Spec 4.10. Iteração interrompida não registra `cp_pix_pronto_duration`, `cp_pix_timeout` nem `cp_write_errors` e não conta como `dropped_iterations`, então a rodada sairia válida com p95 otimista. 130 s = teto de 120 s + 3 s da primeira espera + margem. Verificação: script mínimo no `lab-k6` com `sleep(40)` e `gracefulStop: '45s'` conta as iterações; no aceite (Task 37), a fw5 tem `iterations` = chegadas − `dropped_iterations`.
- **O laboratório não é versionado (decisão do Pedro, 15/12/2026).** Não há commit. Os arquivos novos ficam no `.gitignore` da raiz, numa seção "Laboratório de carga (só local, não versionado)". A exceção `!BackEnd/src/scripts/lab/` da Task 1, Passo 4a, foi retirada, e `BackEnd/src/scripts/*` passa a ignorar `lab/`. Os arquivos que já eram rastreados continuam aparecendo como modificados: `BackEnd/k6/{write-test.js, stress-test.js, seed-write-test.ts, cleanup-write-test.ts}`, `BackEnd/package.json`, `BackEnd/scripts/local-environment.mjs` e `BackEnd/test-support/mercadopago-mock/server.mjs`. O `.gitignore` não tem efeito sobre arquivo rastreado. Não restaure a exceção nem crie arquivos do laboratório fora dos caminhos ignorados sem acrescentá-los à seção.
- **A espera da subida fica com o `up -d --wait` do Compose (revisão da Etapa 9).** Ler o `ps -a` do projeto inteiro reprovava a subida por causa de containers parados por fora (SIGTERM devolve 1 no backend e nos workers e 137 no mock) e de avulsos de `run`. A função pura `argsDeSubida(servicos, { semDependencias?, removerOrfaos? })` de `comandos.ts` monta `up -d --wait --wait-timeout 900 [--remove-orphans] [--no-deps] <serviços>`. Saíram `aguardarSubida`, `situacaoDaSubida`, `lerPs`, `LinhaPs` e `TEMPO_MAXIMO_SUBIDA_MS`. Não volte ao `ps -a`.
- **`execucao.json` identifica o laboratório pela `impressaoDoLaboratorio` (revisão da Etapa 9).** O laboratório não é versionado, e o `gitSha` não o cobre. `alteracoesLocais` olha só o `BackEnd` fora de `CAMINHOS_DO_LABORATORIO` (`relatorio.ts`). Quem acrescentar arquivo do laboratório fora desses caminhos acrescenta também à lista, além do `.gitignore`. A saída das rodadas, `BackEnd/test-results/lab/`, fica no `.gitignore`, na seção do laboratório. Sem isso, toda rodada sairia com `alteracoesLocais=true`.
- **Build sem attestation (revisão da Etapa 9).** `lab:up` roda `compose build lab-backend` com `BUILDX_NO_DEFAULT_ATTESTATIONS=1`, pela opção `env` de `executar`/`compose`, que faz o merge com `process.env`. A attestation de proveniência mudava o id da imagem a cada build, e o 2º `lab:up` recriava os serviços, o que quebrava a idempotência do Passo 9. O efeito fica restrito a esse comando.
- **Id da execução com segundos (revisão da Etapa 9).** O id passa a `AAAA-MM-DD_HHMMSS_…`, e a pasta da rodada é criada sem `recursive`: se já existir, a execução falha.
- **O PgBouncer não tem `cl_idle` (revisão da Etapa 9).** No `SHOW POOLS`, o `cl_active` já inclui os clientes ociosos. `clientesPoolerApiPico` = `max` de `sum("cl_active")` por janela de 5 s, com `"user" = 'cp_api_v1'`.
- **Aquecimento automático (revisão da Etapa 9, achado Menor).** A 1ª fw1 depois de um `lab:up` mediu o vincular com mediana de cerca de 3 s, contra cerca de 0,5 s na rodada seguinte, mesmo com o app reiniciado a cada rodada. Logo, o que esfria é um serviço persistente do espelho. O `lab:run` compara `assinaturaDoAmbiente` (o início dos containers persistentes, fora `SERVICOS_REINICIADOS_POR_RODADA`) com `gerado/aquecimento.json`. Se mudou, roda antes o smoke do cenário, descartado e sem InfluxDB, e o relatório registra a linha `Aquecimento`. Não desligue o aquecimento para comparar presets: a troca de preset reinicia o primário, e sem aquecimento a rodada mediria frio.
- **Descida de preset com réplica (revisão da Etapa 11, CA3).** A réplica aborta na subida (`recovery aborted because of insufficient parameter settings`) quando sobe com `max_connections` menor que o valor do primário registrado no pg_control dela. Esse registro é atualizado no momento em que ela reproduz o `XLOG_PARAMETER_CHANGE` do primário, e reproduzir um registro antigo, anterior ao REDO dela, derruba a réplica de novo. Por isso o `lab:up` lê o pg_control da réplica (`pg_controldata` num avulso com o volume dela). Na descida ele:
  1. sobe a réplica com o valor registrado;
  2. faz CHECKPOINT no primário e espera o replay;
  3. faz CHECKPOINT na réplica (restartpoint);
  4. confere o pg_control;
  5. só então recria a réplica com o valor novo.

  Se o laboratório já estiver preso, a recuperação manual equivalente é: `lab:up --preset=<novo> --preset-replica=<antigo>`, CHECKPOINT no primário e na réplica, e depois `lab:up` com o padrão.
- **`limites()` da Task 36:** use `{{with index .State "Health"}}` (P50).
- **Vincular bimodal na fw1 (Etapa 11).** As medianas ficam em 0,5–1,1 s ou em ~3 s. O spread é o mesmo nos dois casos (~0,36 s), só deslocado em ~2,4 s, o que indica uma espera comum antes do trecho serializado. Não é estado frio: o aquecimento com o primário reiniciado deu 643 ms. O diagnóstico está no Passo 1c da Task 37.

## Estrutura de arquivos

**Criar:**

| Arquivo | Responsabilidade |
|---|---|
| `BackEnd/.dockerignore` | Impede `.env*` e artefatos de entrarem no contexto de build |
| `BackEnd/Dockerfile.lab` | Imagem de produção do laboratório (build da Railway) mais ferramentas |
| `docker-compose.lab.yml` | Espelho, grupo de medição e serviços pontuais |
| `BackEnd/test-support/lab/presets/neon-{piso,1cu,2cu}.env` | Tamanho do compute de cada preset |
| `BackEnd/test-support/lab/manifesto-producao.json` | Inventário de produção sem segredos, pendências e desvios aceitos |
| `BackEnd/test-support/lab/haproxy/haproxy.cfg` | Borda: round-robin, `X-Real-Ip`, estatísticas |
| `BackEnd/test-support/lab/postgres/primario-init/01-lab.sql` | Owner, replicador, monitor, slot, `pg_stat_statements` |
| `BackEnd/test-support/lab/postgres/pg_hba.conf` | Autenticação do primário e da réplica |
| `BackEnd/test-support/lab/postgres/replica-entrypoint.sh` | `pg_basebackup -R` com slot na primeira subida |
| `BackEnd/test-support/lab/postgres/certificados.sh` | Gera os certificados TLS autoassinados no volume |
| `BackEnd/test-support/lab/telegraf/telegraf.conf` | Coleta Docker, CPU, Postgres, PgBouncer, Redis e HAProxy |
| `BackEnd/test-support/lab/grafana/provisioning/datasources/influxdb.yml` | Fontes `k6_lab` e `telegraf_lab` |
| `BackEnd/test-support/lab/grafana/provisioning/dashboards/lab.yml` | Provedor de dashboards em arquivo |
| `BackEnd/test-support/lab/influxdb/01-bases.sh` | Cria as bases `k6_lab` e `telegraf_lab` e os usuários `lab_escrita` (WRITE) e `lab_leitura` (READ) |
| `BackEnd/test-support/lab/gerado/` (ignorado pelo git) | `pgbouncer.ini`, `userlist.txt`, `compose.env` e `dashboards/*.json` (os 7 dashboards gerados por `dashboards.ts`) da subida atual |
| `BackEnd/src/scripts/lab/erro-lab.ts` | Erro de configuração com mensagem para o operador |
| `BackEnd/src/scripts/lab/presets.ts` | Fórmulas da Neon e leitura dos presets |
| `BackEnd/src/scripts/lab/opcoes.ts` | Opções do `lab:up`, validação e variáveis do compose |
| `BackEnd/src/scripts/lab/pgbouncer.ts` | Gera `pgbouncer.ini` e `userlist.txt` |
| `BackEnd/src/scripts/lab/compose.ts` | Tipos do compose normalizado e leitura de limites |
| `BackEnd/src/scripts/lab/preflight.ts` | Travas do compose e dos recursos do Docker |
| `BackEnd/src/scripts/lab/conformidade.ts` | Compose contra manifesto |
| `BackEnd/src/scripts/lab/validade.ts` | Critérios de validade da rodada |
| `BackEnd/src/scripts/lab/relatorio.ts` | Nome da pasta, `execucao.json` e `RELATORIO.md` |
| `BackEnd/src/scripts/lab/dashboards.ts` | Gerador dos dashboards do Grafana |
| `BackEnd/src/scripts/lab/dados-sinteticos.ts` | CPF, nomes e proporções do seed |
| `BackEnd/src/scripts/lab/docker.ts` | Chamadas ao `docker` e ao `docker compose` |
| `BackEnd/src/scripts/lab/influx.ts` | Consultas InfluxQL da validade e da saturação |
| `BackEnd/src/scripts/lab/comandos.ts` | Partes puras e testáveis da CLI: leitura dos comandos, cenários e fases, env-file, limites, estado da subida |
| `BackEnd/src/scripts/lab/lab.ts` | CLI `up`, `down`, `reset`, `verificar`, `run`, `dashboards` |
| `BackEnd/src/scripts/lab/__tests__/*.test.ts` | T1–T7 |
| `BackEnd/k6/borda-vercel.js` | Cabeçalhos do `/api` da Vercel, com IP por VU |
| `BackEnd/k6/seed-fundo.ts` | Volume de fundo de ~1 GB (fica em `k6/` porque importa a trava `banco-local.ts`, fora do `rootDir` do `tsc`) |
| `BackEnd/k6/cenario-escrita.ts` | Massa do cenário, compartilhada pelo seed do cenário e pela limpeza |

**Modificar:**
- `BackEnd/scripts/local-environment.mjs:1`
- `BackEnd/k6/alvo-local.js`
- `BackEnd/k6/banco-local.ts`
- `BackEnd/test-support/mercadopago-mock/server.mjs`
- `BackEnd/k6/stress-test.js`
- `BackEnd/k6/write-test.js`
- `BackEnd/k6/seed-write-test.ts`
- `BackEnd/k6/cleanup-write-test.ts`
- `BackEnd/package.json` (scripts `lab:*`)
- `.gitignore` (raiz)

---

## Etapa 1: Travas e `.dockerignore`

### Task 1: Hosts do laboratório nas três travas (T5)

**Arquivos:**
- Modificar: `BackEnd/scripts/local-environment.mjs:1`
- Modificar: `BackEnd/k6/alvo-local.js` (constante `HOSTS_LOCAIS`)
- Modificar: `BackEnd/k6/banco-local.ts` (constante `HOSTS_LOCAIS`)
- Testar: `BackEnd/src/scripts/lab/__tests__/travas.test.ts`
- Modificar: `.gitignore` (raiz), exceção `!BackEnd/src/scripts/lab/` depois de `!BackEnd/src/scripts/bug-reports/`

- [x] **Passo 1: escrever o teste que falha**

```ts
// BackEnd/src/scripts/lab/__tests__/travas.test.ts
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/** Módulos fora de src/ (k6 e scripts) carregados pela URL: o tsc do build não os resolve. */
async function carregar<T>(relativoAoBackEnd: string): Promise<T> {
  return import(pathToFileURL(resolve(process.cwd(), relativoAoBackEnd)).href) as Promise<T>;
}

type AlvoLocal = { exigirAlvoLocal(baseUrl: string): void };
type BancoLocal = { exigirBancoLocal(): void };
type AmbienteLocal = {
  isLocalHost(host: string): boolean;
  assertLocalDatabase(env: Record<string, string | undefined>): void;
};

const urlOriginal = process.env.DATABASE_URL;
beforeAll(() => { (globalThis as { __ENV?: Record<string, string> }).__ENV = {}; });
afterEach(() => { process.env.DATABASE_URL = urlOriginal; });

describe('trava do alvo do k6 (k6/alvo-local.js)', () => {
  it('aceita a borda do laboratório', async () => {
    const { exigirAlvoLocal } = await carregar<AlvoLocal>('k6/alvo-local.js');
    expect(() => exigirAlvoLocal('http://lab-borda')).not.toThrow();
  });

  it('recusa host remoto e nome que só começa com lab-', async () => {
    const { exigirAlvoLocal } = await carregar<AlvoLocal>('k6/alvo-local.js');
    expect(() => exigirAlvoLocal('https://contapassos-backend.up.railway.app')).toThrow(/fora do laboratório local/);
    expect(() => exigirAlvoLocal('http://lab-borda.example.com')).toThrow(/fora do laboratório local/);
  });
});

describe('trava do seed (k6/banco-local.ts)', () => {
  it('aceita o primário do laboratório', async () => {
    const { exigirBancoLocal } = await carregar<BancoLocal>('k6/banco-local.ts');
    process.env.DATABASE_URL = 'postgresql://owner:x@lab-db-primario:5432/contapassos_lab';
    expect(() => exigirBancoLocal()).not.toThrow();
  });

  it('recusa a réplica e o Neon', async () => {
    const { exigirBancoLocal } = await carregar<BancoLocal>('k6/banco-local.ts');
    process.env.DATABASE_URL = 'postgresql://owner:x@lab-db-replica:5432/contapassos_lab';
    expect(() => exigirBancoLocal()).toThrow(/fora do laboratório local/);
    process.env.DATABASE_URL = 'postgresql://owner:x@ep-autumn-cake.us-east-1.aws.neon.tech/neondb';
    expect(() => exigirBancoLocal()).toThrow(/fora do laboratório local/);
  });
});

describe('hosts locais das operações de banco (scripts/local-environment.mjs)', () => {
  it.each(['lab-db-primario', 'lab-db-replica', 'lab-pooler-replica', 'lab-redis-geral', 'lab-redis-rate-limit', 'lab-mercadopago-mock'])(
    '%s é local (e a guarda de produção, que usa isLocalHost, o recusa)',
    async (host) => {
      const { isLocalHost } = await carregar<AmbienteLocal>('scripts/local-environment.mjs');
      expect(isLocalHost(host)).toBe(true);
    },
  );

  it('a migração do laboratório passa pela guarda local', async () => {
    const { assertLocalDatabase } = await carregar<AmbienteLocal>('scripts/local-environment.mjs');
    const url = 'postgresql://o:x@lab-db-primario:5432/contapassos_lab';
    expect(() => assertLocalDatabase({ NODE_ENV: 'test', DATABASE_URL: url, DIRECT_URL: url })).not.toThrow();
  });

  it('nome com prefixo lab- e domínio externo continua externo', async () => {
    const { isLocalHost } = await carregar<AmbienteLocal>('scripts/local-environment.mjs');
    expect(isLocalHost('lab-db-primario.neon.tech')).toBe(false);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando: `npx vitest run src/scripts/lab/__tests__/travas.test.ts`

Esperado: FAIL nos casos `aceita a borda do laboratório`, `aceita o primário do laboratório`, nos 6 casos de `%s é local` e em `a migração do laboratório passa pela guarda local`.

- [x] **Passo 3: implementar**

Em `BackEnd/scripts/local-environment.mjs`, substitua a linha 1 por:

```js
export const localHosts = new Set(['localhost', '127.0.0.1', '::1', 'postgres', 'postgres-test', 'redis', 'redis-test', 'bullmq', 'mercadopago-mock', 'payment-simulator',
  // Laboratório espelho de carga (docker-compose.lab.yml): nomes exatos, nunca prefixo.
  'lab-db-primario', 'lab-db-replica', 'lab-pooler-replica', 'lab-redis-geral', 'lab-redis-rate-limit', 'lab-mercadopago-mock']);
```

Em `BackEnd/k6/alvo-local.js`, substitua a constante `HOSTS_LOCAIS` por:

```js
const HOSTS_LOCAIS = [
  'localhost',
  '127.0.0.1',
  '[::1]',
  'host.docker.internal',
  'backend-load',
  'backend-test',
  'lab-borda', // borda do laboratório espelho (docker-compose.lab.yml)
];
```

Em `BackEnd/k6/banco-local.ts`, substitua a constante `HOSTS_LOCAIS` por:

```ts
const HOSTS_LOCAIS = new Set([
  'localhost', '127.0.0.1', '::1', 'postgres', 'postgres-test', 'host.docker.internal',
  'lab-db-primario', // primário do laboratório espelho; a réplica nunca recebe seed
]);
```

- [x] **Passo 4: rodar e ver passar**

Comando: `npx vitest run src/scripts/lab/__tests__/travas.test.ts`

Esperado: PASS, 12 testes.

- [x] **Passo 4a: tirar `src/scripts/lab/` do ignore**

O `.gitignore` da raiz ignora `BackEnd/src/scripts/*` (linha 76) e só abre exceções para `db/`, `tipos-inscricao/`, `inscricoes/`, `publicacao/`, `uploads/` e `bug-reports/`. Sem uma exceção para `lab/`, todo o código do laboratório fica fora do git.

Comando (na raiz), para provar o problema:

```bash
git check-ignore -v BackEnd/src/scripts/lab/__tests__/travas.test.ts; echo "rc=$?"
```

Esperado: `.gitignore:76:BackEnd/src/scripts/*	BackEnd/src/scripts/lab/__tests__/travas.test.ts` e `rc=0`.

No `.gitignore` da raiz, logo depois da linha `!BackEnd/src/scripts/bug-reports/`, acrescente:

```
!BackEnd/src/scripts/lab/
```

Comandos (na raiz):

```bash
git check-ignore -v BackEnd/src/scripts/lab/__tests__/travas.test.ts; echo "rc=$?"
git check-ignore -v BackEnd/src/scripts/_tmp_card_fails.ts; echo "rc=$?"
git status --short -- .gitignore BackEnd/src/scripts/
```

Esperado:
- sem saída e `rc=1` para `travas.test.ts`;
- `.gitignore:76:…` e `rc=0` para o `_tmp_card_fails.ts`: os scripts avulsos continuam ignorados;
- ` M .gitignore` e `?? BackEnd/src/scripts/lab/`, sem nenhum outro arquivo de `src/scripts/`.

A exceção fica junto das outras de `src/scripts/`. Não use `git add -f`: ele contornaria o ignore só para os arquivos já existentes, e cada arquivo novo do laboratório voltaria a sumir. (Lacuna achada pelo Revisor na Etapa 1; decisão do Arquiteto, 15/12/2026.)

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 2: `.dockerignore` sem `.env*`

**Arquivos:**
- Criar: `BackEnd/.dockerignore`

- [ ] **Passo 1: provar que hoje o `.env` entra no contexto**

Comando (em `BackEnd/`):

```bash
docker build --no-cache -f - . <<'EOF'
FROM busybox:1.36
COPY . /contexto
RUN if find /contexto -name '.env*' | grep -q .; then echo "VAZOU .env NO CONTEXTO"; exit 1; fi
EOF
```

Esperado: FAIL com `VAZOU .env NO CONTEXTO`. Existem `BackEnd/.env`, `.env.main` e outros.

- [x] **Passo 2: criar o arquivo**

```gitignore
# BackEnd/.dockerignore — nenhum segredo local entra em imagem (Spec D11).
.env
.env.*
**/.env
**/.env.*
node_modules
dist
logs
test-results
*.log
.local
.email-campaigns
```

> `.local/` e `.email-campaigns/` (cerca de 230 MB, possivelmente com dados pessoais) entraram depois da revisão da Etapa 1, como defesa em profundidade: o `Dockerfile.lab` copia diretórios explícitos, mas nenhum `COPY .` futuro deve levá-los.

- [x] **Passo 3: repetir o comando do Passo 1**

Esperado: o build termina com sucesso e não imprime `VAZOU`.

- [x] **Passo 4: conferir que a imagem de testes continua sendo construída**

Comando: `docker build -f Dockerfile.test -t contapassos-dockerignore-check . && docker image rm contapassos-dockerignore-check`

Esperado: build concluído (`naming to docker.io/library/contapassos-dockerignore-check`) e imagem removida.

- [ ] **Passo 5:** commit a critério do Pedro.

---

## Etapa 2: Núcleo puro (`BackEnd/src/scripts/lab/`)

### Task 3: Erro do laboratório, fórmulas da Neon e presets (T1)

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/erro-lab.ts`
- Criar: `BackEnd/src/scripts/lab/presets.ts`
- Criar: `BackEnd/test-support/lab/presets/neon-piso.env`
- Criar: `BackEnd/test-support/lab/presets/neon-1cu.env`
- Criar: `BackEnd/test-support/lab/presets/neon-2cu.env`
- Testar: `BackEnd/src/scripts/lab/__tests__/presets.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
// BackEnd/src/scripts/lab/__tests__/presets.test.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  effectiveCacheSizeMb, lerPreset, maintenanceWorkMemKbNeon, maxConnectionsNeon,
  parametrosPostgres, poolPadraoPgbouncer, sharedBuffersMbNeon,
} from '../presets.js';

const presetDoRepositorio = (nome: string) =>
  lerPreset(nome, readFileSync(resolve(process.cwd(), 'test-support/lab/presets', `${nome}.env`), 'utf8'));

const COMPLETO = 'LAB_PRESET_CPUS=1\nLAB_PRESET_MEMORIA_GB=4\nLAB_PRESET_CU_MIN_FAIXA=0.25\nLAB_PRESET_CU_MAX_FAIXA=1';

describe('fórmulas da Neon (T1)', () => {
  it.each([[0.25, 112], [0.5, 225], [1, 450], [2, 901]])('CU máximo %s dá max_connections %s', (cu, esperado) => {
    expect(maxConnectionsNeon(cu)).toBe(esperado);
  });

  it('o pool do PgBouncer é 90% de max_connections, arredondado para baixo', () => {
    expect(poolPadraoPgbouncer(112)).toBe(100);
    expect(poolPadraoPgbouncer(450)).toBe(405);
    expect(poolPadraoPgbouncer(901)).toBe(810);
  });

  it('shared_buffers vale 128 MB em 1 CU e 228 MB em 2 CU', () => {
    expect(sharedBuffersMbNeon(450)).toBe(128);
    expect(sharedBuffersMbNeon(901)).toBe(228);
  });

  it('maintenance_work_mem vem do CU mínimo (0,25 CU → 64 MB; 1 CU → ~67 MB)', () => {
    expect(maintenanceWorkMemKbNeon(0.25)).toBe(65_536);
    expect(maintenanceWorkMemKbNeon(1)).toBe(68_759);
  });

  it('effective_cache_size é 75% da RAM (suposição S1)', () => {
    expect(effectiveCacheSizeMb(4)).toBe(3072);
  });
});

describe('presets do repositório', () => {
  it('neon-piso e neon-1cu, faixa 0,25–1, dão 450 conexões', () => {
    expect(parametrosPostgres(presetDoRepositorio('neon-piso')).maxConnections).toBe(450);
    expect(parametrosPostgres(presetDoRepositorio('neon-1cu')).maxConnections).toBe(450);
  });

  it('neon-piso tem 0,25 CPU e 1 GB; neon-1cu tem 1 CPU e 4 GB', () => {
    expect(presetDoRepositorio('neon-piso')).toMatchObject({ cpus: 0.25, memoriaGb: 1 });
    expect(presetDoRepositorio('neon-1cu')).toMatchObject({ cpus: 1, memoriaGb: 4 });
  });

  it('neon-2cu dá 901 conexões, 2 CPU e 8 GB', () => {
    const preset = presetDoRepositorio('neon-2cu');
    expect(preset).toMatchObject({ cpus: 2, memoriaGb: 8 });
    expect(parametrosPostgres(preset).maxConnections).toBe(901);
  });

  it('recusa chave ausente, chave desconhecida e faixa invertida', () => {
    expect(() => lerPreset('x', 'LAB_PRESET_CPUS=1')).toThrow(/ausente/);
    expect(() => lerPreset('x', `${COMPLETO}\nOUTRA=1`)).toThrow(/desconhecida/);
    expect(() => lerPreset('x', COMPLETO.replace('MIN_FAIXA=0.25', 'MIN_FAIXA=2'))).toThrow(/mínimo maior/);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando: `npx vitest run src/scripts/lab/__tests__/presets.test.ts`

Esperado: FAIL com `Failed to resolve import "../presets.js"`.

- [x] **Passo 3: implementar**

```ts
// BackEnd/src/scripts/lab/erro-lab.ts
/** Erro de configuração ou de trava do laboratório: a mensagem vai direto para o operador. */
export class ErroLab extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroLab';
  }
}
```

```ts
// BackEnd/src/scripts/lab/presets.ts
import { ErroLab } from './erro-lab.js';

/** Tamanho simulado de um compute da Neon (Spec 4.3). */
export interface PresetBanco {
  nome: string;
  cpus: number;
  memoriaGb: number;
  cuMinFaixa: number;
  cuMaxFaixa: number;
}

export interface ParametrosPostgres {
  maxConnections: number;
  sharedBuffersMb: number;
  effectiveCacheSizeMb: number;
  maintenanceWorkMemKb: number;
}

/** Padrão do PostgreSQL 17, usado na fórmula de shared_buffers da Neon. */
export const MAX_WORKER_PROCESSES = 8;
const CONEXOES_POR_CU = 450.61;
const RAM_GIB_POR_CU = 4;
const BYTES_POR_GIB = 1024 ** 3;

/** Neon: max(100, floor(CU máximo da faixa × 450,61)). */
export function maxConnectionsNeon(cuMaxFaixa: number): number {
  return Math.max(100, Math.floor(cuMaxFaixa * CONEXOES_POR_CU));
}

/** Pooler da Neon: default_pool_size = 0,9 × max_connections, por usuário e banco. */
export function poolPadraoPgbouncer(maxConnections: number): number {
  return Math.floor(0.9 * maxConnections);
}

export function sharedBuffersMbNeon(maxConnections: number): number {
  const backends = 1 + maxConnections + MAX_WORKER_PROCESSES;
  return Math.max(128, Math.floor((1023 + backends * 256) / 1024));
}

/** Neon: max(RAM do CU mínimo em bytes × 1024 / 63.963.136, 65.536), em kB. */
export function maintenanceWorkMemKbNeon(cuMinFaixa: number): number {
  const ramBytes = cuMinFaixa * RAM_GIB_POR_CU * BYTES_POR_GIB;
  return Math.max(Math.floor((ramBytes * 1024) / 63_963_136), 65_536);
}

/** Suposição S1 da Spec: 75% da RAM do compute. */
export function effectiveCacheSizeMb(memoriaGb: number): number {
  return Math.floor(memoriaGb * 1024 * 0.75);
}

export function parametrosPostgres(preset: PresetBanco): ParametrosPostgres {
  const maxConnections = maxConnectionsNeon(preset.cuMaxFaixa);
  return {
    maxConnections,
    sharedBuffersMb: sharedBuffersMbNeon(maxConnections),
    effectiveCacheSizeMb: effectiveCacheSizeMb(preset.memoriaGb),
    maintenanceWorkMemKb: maintenanceWorkMemKbNeon(preset.cuMinFaixa),
  };
}

const CHAVES = {
  LAB_PRESET_CPUS: 'cpus',
  LAB_PRESET_MEMORIA_GB: 'memoriaGb',
  LAB_PRESET_CU_MIN_FAIXA: 'cuMinFaixa',
  LAB_PRESET_CU_MAX_FAIXA: 'cuMaxFaixa',
} as const;

/** Lê um arquivo `presets/<nome>.env` (CHAVE=valor, linhas # ignoradas). */
export function lerPreset(nome: string, conteudo: string): PresetBanco {
  const valores = new Map<string, string>();
  for (const linha of conteudo.split(/\r?\n/)) {
    const limpa = linha.trim();
    if (!limpa || limpa.startsWith('#')) continue;
    const igual = limpa.indexOf('=');
    if (igual <= 0) throw new ErroLab(`Preset ${nome}: linha inválida "${limpa}"`);
    valores.set(limpa.slice(0, igual).trim(), limpa.slice(igual + 1).trim());
  }
  for (const chave of valores.keys()) {
    if (!(chave in CHAVES)) throw new ErroLab(`Preset ${nome}: chave desconhecida ${chave}`);
  }
  const preset: PresetBanco = { nome, cpus: 0, memoriaGb: 0, cuMinFaixa: 0, cuMaxFaixa: 0 };
  for (const [chave, campo] of Object.entries(CHAVES)) {
    const bruto = valores.get(chave);
    const numero = Number(bruto);
    if (bruto === undefined || bruto === '' || !Number.isFinite(numero) || numero <= 0) {
      throw new ErroLab(`Preset ${nome}: ${chave} ausente ou não positivo`);
    }
    preset[campo] = numero;
  }
  if (preset.cuMinFaixa > preset.cuMaxFaixa) throw new ErroLab(`Preset ${nome}: CU mínimo maior que o máximo da faixa`);
  return preset;
}
```

```ini
# BackEnd/test-support/lab/presets/neon-piso.env
# Produção no piso da faixa 0,25–1 CU, antes de escalar (max_connections vem do topo da faixa).
LAB_PRESET_CPUS=0.25
LAB_PRESET_MEMORIA_GB=1
LAB_PRESET_CU_MIN_FAIXA=0.25
LAB_PRESET_CU_MAX_FAIXA=1
```

```ini
# BackEnd/test-support/lab/presets/neon-1cu.env
# Produção no topo da faixa 0,25–1 CU (padrão).
LAB_PRESET_CPUS=1
LAB_PRESET_MEMORIA_GB=4
LAB_PRESET_CU_MIN_FAIXA=0.25
LAB_PRESET_CU_MAX_FAIXA=1
```

```ini
# BackEnd/test-support/lab/presets/neon-2cu.env
# Faixa 0,25–2 CU no topo (estudo).
LAB_PRESET_CPUS=2
LAB_PRESET_MEMORIA_GB=8
LAB_PRESET_CU_MIN_FAIXA=0.25
LAB_PRESET_CU_MAX_FAIXA=2
```

- [x] **Passo 4: rodar e ver passar**

Comando: `npx vitest run src/scripts/lab/__tests__/presets.test.ts`

Esperado: PASS, 12 testes.

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 4: Opções do `lab:up` e variáveis do compose (parte da T3)

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/opcoes.ts`
- Testar: `BackEnd/src/scripts/lab/__tests__/opcoes.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
// BackEnd/src/scripts/lab/__tests__/opcoes.test.ts
import { describe, expect, it } from 'vitest';
import { lerOpcoes, montarConfiguracao, OPCOES_PADRAO, parametrosDaUrl, variaveisCompose } from '../opcoes.js';
import type { PresetBanco } from '../presets.js';

const PRESETS = new Map<string, PresetBanco>([
  ['neon-piso', { nome: 'neon-piso', cpus: 0.25, memoriaGb: 1, cuMinFaixa: 0.25, cuMaxFaixa: 1 }],
  ['neon-1cu', { nome: 'neon-1cu', cpus: 1, memoriaGb: 4, cuMinFaixa: 0.25, cuMaxFaixa: 1 }],
  ['neon-2cu', { nome: 'neon-2cu', cpus: 2, memoriaGb: 8, cuMinFaixa: 0.25, cuMaxFaixa: 2 }],
]);

describe('lerOpcoes', () => {
  it('sem argumentos usa o padrão de produção', () => {
    expect(lerOpcoes([])).toEqual(OPCOES_PADRAO);
  });

  it('lê todas as opções, e a réplica acompanha o primário quando não é informada', () => {
    expect(lerOpcoes(['--preset=neon-2cu', '--pool=9', '--replicas-backend=3', '--latencia-mp=500'])).toEqual({
      presetPrimario: 'neon-2cu', presetReplica: 'neon-2cu', pool: 9, replicasBackend: 3, latenciaMpMs: 500,
    });
    expect(lerOpcoes(['--preset=neon-1cu', '--preset-replica=neon-2cu']).presetReplica).toBe('neon-2cu');
  });

  it.each(['--pool=0', '--pool=abc', '--pool=9.5', '--replicas-backend=0', '--replicas-backend=9'])('recusa %s', (arg) => {
    expect(() => lerOpcoes([arg])).toThrow();
  });

  it.each(['--latencia-mp=-1', '--latencia-mp=1.5', '--latencia-mp=x'])('recusa latência do mock inválida: %s', (arg) => {
    expect(() => lerOpcoes([arg])).toThrow(/--latencia-mp/);
  });

  it('recusa opção desconhecida', () => {
    expect(() => lerOpcoes(['--cu=2'])).toThrow(/desconhecida/);
  });
});

describe('montarConfiguracao', () => {
  it('padrão: 450 conexões e pool do PgBouncer de 405', () => {
    const cfg = montarConfiguracao(OPCOES_PADRAO, PRESETS);
    expect(cfg.primario.parametros.maxConnections).toBe(450);
    expect(cfg.poolPgbouncer).toBe(405);
    expect(cfg.urlParams).toBe('sslmode=require');
  });

  it('réplica no piso com primário em 1 CU é válida (as duas têm 450)', () => {
    expect(() => montarConfiguracao({ ...OPCOES_PADRAO, presetReplica: 'neon-piso' }, PRESETS)).not.toThrow();
  });

  it('recusa réplica com max_connections menor que o primário', () => {
    expect(() => montarConfiguracao({ ...OPCOES_PADRAO, presetPrimario: 'neon-2cu', presetReplica: 'neon-1cu' }, PRESETS))
      .toThrow(/hot standby/);
  });

  it('recusa preset inexistente', () => {
    expect(() => montarConfiguracao({ ...OPCOES_PADRAO, presetPrimario: 'neon-9cu', presetReplica: 'neon-9cu' }, PRESETS))
      .toThrow(/Preset inexistente: neon-9cu/);
  });
});

describe('parâmetros da URL e variáveis do compose', () => {
  it('connection_limit só entra quando o pool é informado', () => {
    expect(parametrosDaUrl(null)).toBe('sslmode=require');
    expect(parametrosDaUrl(9)).toBe('sslmode=require&connection_limit=9');
  });

  it('gera as variáveis do preset 2 CU', () => {
    const vars = variaveisCompose(montarConfiguracao({ ...OPCOES_PADRAO, presetPrimario: 'neon-2cu', presetReplica: 'neon-2cu', pool: 65 }, PRESETS));
    expect(vars).toMatchObject({
      LAB_PRESET_PRIMARIO: 'neon-2cu',
      LAB_PRIMARIO_CPUS: '2',
      LAB_PRIMARIO_MEMORIA: '8192m',
      LAB_PRIMARIO_MAX_CONNECTIONS: '901',
      LAB_PRIMARIO_SHARED_BUFFERS: '228MB',
      LAB_PRIMARIO_EFFECTIVE_CACHE_SIZE: '6144MB',
      LAB_PRIMARIO_MAINTENANCE_WORK_MEM: '65536kB',
      LAB_REPLICA_MAX_CONNECTIONS: '901',
      LAB_DB_URL_PARAMS: 'sslmode=require&connection_limit=65',
      LAB_BACKEND_REPLICAS: '2',
      LAB_MOCK_LATENCIA_MS: '0',
      LAB_CPUSET_ESPELHO: '0-9',
      LAB_CPUSET_K6: '10-11',
    });
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando: `npx vitest run src/scripts/lab/__tests__/opcoes.test.ts`

Esperado: FAIL com `Failed to resolve import "../opcoes.js"`.

- [x] **Passo 3: implementar**

```ts
// BackEnd/src/scripts/lab/opcoes.ts
import { ErroLab } from './erro-lab.js';
import { parametrosPostgres, poolPadraoPgbouncer, type ParametrosPostgres, type PresetBanco } from './presets.js';

/** Variáveis de estudo do `lab:up` (Spec 4.3 e 4.15). */
export interface OpcoesLab {
  presetPrimario: string;
  presetReplica: string;
  pool: number | null;
  replicasBackend: number;
  latenciaMpMs: number;
}

/** Valores de produção: a conformidade com o manifesto é verificada com eles. */
export const OPCOES_PADRAO: Readonly<OpcoesLab> = {
  presetPrimario: 'neon-1cu', presetReplica: 'neon-1cu', pool: null, replicasBackend: 2, latenciaMpMs: 0,
};

/** Verificação V2 (Etapa 4): só vira true se Postgres, PgBouncer e Prisma aceitarem channel_binding=require. */
export const CHANNEL_BINDING_SUPORTADO = false;
/** Limite do server-template da borda (haproxy.cfg). */
export const MAX_REPLICAS_BACKEND = 8;
export const CPUSET_PADRAO = { espelho: '0-9', k6: '10-11' } as const;

function inteiro(nome: string, valor: string, minimo: number, maximo = Number.MAX_SAFE_INTEGER): number {
  if (!/^\d+$/.test(valor)) throw new ErroLab(`${nome} deve ser inteiro (recebido "${valor}")`);
  const numero = Number(valor);
  if (numero < minimo || numero > maximo) throw new ErroLab(`${nome} deve estar entre ${minimo} e ${maximo} (recebido ${numero})`);
  return numero;
}

export function lerOpcoes(argv: readonly string[]): OpcoesLab {
  const opcoes: OpcoesLab = { ...OPCOES_PADRAO };
  let replicaInformada = false;
  for (const argumento of argv) {
    const [chave, ...resto] = argumento.split('=');
    const valor = resto.join('=');
    switch (chave) {
      case '--preset': opcoes.presetPrimario = valor; break;
      case '--preset-replica': opcoes.presetReplica = valor; replicaInformada = true; break;
      case '--pool': opcoes.pool = inteiro('--pool', valor, 1); break;
      case '--replicas-backend': opcoes.replicasBackend = inteiro('--replicas-backend', valor, 1, MAX_REPLICAS_BACKEND); break;
      case '--latencia-mp': opcoes.latenciaMpMs = inteiro('--latencia-mp', valor, 0); break;
      default: throw new ErroLab(`Opção desconhecida: ${argumento}`);
    }
  }
  if (!replicaInformada) opcoes.presetReplica = opcoes.presetPrimario;
  return opcoes;
}

export interface BancoConfigurado {
  preset: PresetBanco;
  parametros: ParametrosPostgres;
}

export interface ConfiguracaoLab {
  opcoes: OpcoesLab;
  primario: BancoConfigurado;
  replica: BancoConfigurado;
  /** default_pool_size do pooler da réplica. */
  poolPgbouncer: number;
  urlParams: string;
}

function banco(nome: string, presets: ReadonlyMap<string, PresetBanco>): BancoConfigurado {
  const preset = presets.get(nome);
  if (!preset) throw new ErroLab(`Preset inexistente: ${nome}. Disponíveis: ${[...presets.keys()].sort().join(', ')}`);
  return { preset, parametros: parametrosPostgres(preset) };
}

/** Produção tem só sslmode e channel_binding (D3); connection_limit é variável de estudo. */
export function parametrosDaUrl(pool: number | null): string {
  const partes = ['sslmode=require'];
  if (CHANNEL_BINDING_SUPORTADO) partes.push('channel_binding=require');
  if (pool !== null) partes.push(`connection_limit=${pool}`);
  return partes.join('&');
}

export function montarConfiguracao(opcoes: OpcoesLab, presets: ReadonlyMap<string, PresetBanco>): ConfiguracaoLab {
  const primario = banco(opcoes.presetPrimario, presets);
  const replica = banco(opcoes.presetReplica, presets);
  if (replica.parametros.maxConnections < primario.parametros.maxConnections) {
    throw new ErroLab(
      `max_connections da réplica (${replica.parametros.maxConnections}) menor que o do primário `
      + `(${primario.parametros.maxConnections}): o hot standby do PostgreSQL não sobe assim.`,
    );
  }
  return {
    opcoes, primario, replica,
    poolPgbouncer: poolPadraoPgbouncer(replica.parametros.maxConnections),
    urlParams: parametrosDaUrl(opcoes.pool),
  };
}

function variaveisDoBanco(prefixo: string, b: BancoConfigurado): Record<string, string> {
  return {
    [`${prefixo}_CPUS`]: String(b.preset.cpus),
    [`${prefixo}_MEMORIA`]: `${Math.round(b.preset.memoriaGb * 1024)}m`,
    [`${prefixo}_MAX_CONNECTIONS`]: String(b.parametros.maxConnections),
    [`${prefixo}_SHARED_BUFFERS`]: `${b.parametros.sharedBuffersMb}MB`,
    [`${prefixo}_EFFECTIVE_CACHE_SIZE`]: `${b.parametros.effectiveCacheSizeMb}MB`,
    [`${prefixo}_MAINTENANCE_WORK_MEM`]: `${b.parametros.maintenanceWorkMemKb}kB`,
  };
}

/** Variáveis interpoladas no docker-compose.lab.yml (gravadas em test-support/lab/gerado/compose.env). */
export function variaveisCompose(
  cfg: ConfiguracaoLab,
  cpuset: { espelho: string; k6: string } = CPUSET_PADRAO,
): Record<string, string> {
  return {
    LAB_PRESET_PRIMARIO: cfg.primario.preset.nome,
    LAB_PRESET_REPLICA: cfg.replica.preset.nome,
    ...variaveisDoBanco('LAB_PRIMARIO', cfg.primario),
    ...variaveisDoBanco('LAB_REPLICA', cfg.replica),
    LAB_DB_URL_PARAMS: cfg.urlParams,
    LAB_BACKEND_REPLICAS: String(cfg.opcoes.replicasBackend),
    LAB_MOCK_LATENCIA_MS: String(cfg.opcoes.latenciaMpMs),
    LAB_CPUSET_ESPELHO: cpuset.espelho,
    LAB_CPUSET_K6: cpuset.k6,
  };
}
```

- [x] **Passo 4: rodar e ver passar**

Comando: `npx vitest run src/scripts/lab/__tests__/opcoes.test.ts`

Esperado: PASS, 17 testes.

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 5: `pgbouncer.ini` e `userlist.txt` com os parâmetros da Neon

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/pgbouncer.ts`
- Testar: `BackEnd/src/scripts/lab/__tests__/pgbouncer.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
// BackEnd/src/scripts/lab/__tests__/pgbouncer.test.ts
import { describe, expect, it } from 'vitest';
import { renderizarPgbouncerIni, renderizarUserlist } from '../pgbouncer.js';

describe('pgbouncer.ini do pooler da réplica', () => {
  const ini = renderizarPgbouncerIni(405);

  it.each([
    'pool_mode = transaction',
    'default_pool_size = 405',
    'max_client_conn = 10000',
    'max_prepared_statements = 1000',
    'query_wait_timeout = 120',
    'auth_type = scram-sha-256',
    'client_tls_sslmode = require',
    'stats_users = lab_monitor',
    'contapassos_lab = host=lab-db-replica port=5432 dbname=contapassos_lab',
  ])('contém "%s"', (linha) => {
    expect(ini.split('\n')).toContain(linha);
  });
});

describe('userlist.txt', () => {
  it('uma linha por usuário, entre aspas', () => {
    expect(renderizarUserlist([{ nome: 'cp_api_v1', senha: 'lab-ficticio-x' }, { nome: 'lab_monitor', senha: 'y' }]))
      .toBe('"cp_api_v1" "lab-ficticio-x"\n"lab_monitor" "y"\n');
  });

  it('recusa aspas e espaços, que quebrariam o formato', () => {
    expect(() => renderizarUserlist([{ nome: 'a', senha: 'com "aspas"' }])).toThrow(/inválid/);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando: `npx vitest run src/scripts/lab/__tests__/pgbouncer.test.ts`

Esperado: FAIL com `Failed to resolve import "../pgbouncer.js"`.

- [x] **Passo 3: implementar**

```ts
// BackEnd/src/scripts/lab/pgbouncer.ts
import { ErroLab } from './erro-lab.js';

export interface UsuarioPgbouncer {
  nome: string;
  senha: string;
}

/**
 * Pooler da réplica com os parâmetros fixos da Neon (Spec 4.3). O lab:up grava o resultado em
 * test-support/lab/gerado/pgbouncer.ini, montado somente leitura no container.
 */
export function renderizarPgbouncerIni(defaultPoolSize: number): string {
  return [
    '[databases]',
    'contapassos_lab = host=lab-db-replica port=5432 dbname=contapassos_lab',
    '',
    '[pgbouncer]',
    'listen_addr = 0.0.0.0',
    'listen_port = 6432',
    'auth_type = scram-sha-256',
    'auth_file = /etc/pgbouncer/userlist.txt',
    'pool_mode = transaction',
    `default_pool_size = ${defaultPoolSize}`,
    'max_client_conn = 10000',
    'max_prepared_statements = 1000',
    'query_wait_timeout = 120',
    'stats_users = lab_monitor',
    'ignore_startup_parameters = extra_float_digits',
    'client_tls_sslmode = require',
    'client_tls_cert_file = /etc/pgbouncer/tls/server.crt',
    'client_tls_key_file = /etc/pgbouncer/tls/server.key',
    'server_tls_sslmode = prefer',
    '',
  ].join('\n');
}

const VALOR_SEGURO = /^[A-Za-z0-9._~-]+$/;

export function renderizarUserlist(usuarios: readonly UsuarioPgbouncer[]): string {
  return usuarios.map(({ nome, senha }) => {
    if (!VALOR_SEGURO.test(nome) || !VALOR_SEGURO.test(senha)) throw new ErroLab(`Usuário ou senha inválidos para o userlist: ${nome}`);
    return `"${nome}" "${senha}"\n`;
  }).join('');
}
```

- [x] **Passo 4: rodar e ver passar**

Comando: `npx vitest run src/scripts/lab/__tests__/pgbouncer.test.ts`

Esperado: PASS, 11 testes.

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 6: Tipos do compose normalizado e leitura de limites

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/compose.ts`
- Testar: `BackEnd/src/scripts/lab/__tests__/compose.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
// BackEnd/src/scripts/lab/__tests__/compose.test.ts
import { describe, expect, it } from 'vitest';
import { argumentoDoComando, cpusDoServico, lerComposeJson, memoriaMbDoServico } from '../compose.js';

describe('leitura do compose normalizado (docker compose config --format json)', () => {
  it('lê CPU como número ou texto', () => {
    expect(cpusDoServico({ deploy: { resources: { limits: { cpus: 4 } } } })).toBe(4);
    expect(cpusDoServico({ deploy: { resources: { limits: { cpus: '0.25' } } } })).toBe(0.25);
    expect(cpusDoServico({})).toBeNull();
  });

  it.each([
    [4294967296, 4096],
    ['4294967296', 4096],
    ['4096m', 4096],
    ['4g', 4096],
    ['512MiB', 512],
  ])('memória %s vira %s MB', (valor, esperado) => {
    expect(memoriaMbDoServico({ deploy: { resources: { limits: { memory: valor } } } })).toBe(esperado);
  });

  it('memória ausente é null', () => {
    expect(memoriaMbDoServico({})).toBeNull();
  });

  it('acha o valor de um argumento -c do postgres', () => {
    const servico = { command: ['postgres', '-c', 'max_connections=450', '-c', 'fsync=on'] };
    expect(argumentoDoComando(servico, 'max_connections=')).toBe('450');
    expect(argumentoDoComando(servico, 'shared_buffers=')).toBeNull();
    expect(argumentoDoComando({}, 'max_connections=')).toBeNull();
  });

  it('recusa JSON sem services', () => {
    expect(() => lerComposeJson('{"name":"x"}')).toThrow(/services/);
    expect(lerComposeJson('{"services":{"a":{}}}').services.a).toEqual({});
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando: `npx vitest run src/scripts/lab/__tests__/compose.test.ts`

Esperado: FAIL com `Failed to resolve import "../compose.js"`.

- [x] **Passo 3: implementar**

```ts
// BackEnd/src/scripts/lab/compose.ts
import { ErroLab } from './erro-lab.js';

/** Subconjunto do `docker compose config --format json` usado pelo preflight e pela conformidade. */
export interface ServicoCompose {
  image?: string;
  command?: string[] | null;
  restart?: string;
  cpuset?: string;
  environment?: Record<string, string | null>;
  env_file?: unknown;
  networks?: Record<string, unknown>;
  deploy?: {
    replicas?: number;
    resources?: { limits?: { cpus?: number | string; memory?: number | string } };
  };
}

export interface ComposeNormalizado {
  name?: string;
  services: Record<string, ServicoCompose>;
  networks?: Record<string, { internal?: boolean } | null>;
}

export function lerComposeJson(texto: string): ComposeNormalizado {
  const dados = JSON.parse(texto) as Partial<ComposeNormalizado>;
  if (!dados.services || typeof dados.services !== 'object') throw new ErroLab('Compose normalizado sem "services"');
  return dados as ComposeNormalizado;
}

export function cpusDoServico(servico: ServicoCompose): number | null {
  const bruto = servico.deploy?.resources?.limits?.cpus;
  if (bruto === undefined || bruto === null || bruto === '') return null;
  const numero = Number(bruto);
  return Number.isFinite(numero) ? numero : null;
}

const MULTIPLICADORES: Record<string, number> = { k: 1024, m: 1024 ** 2, g: 1024 ** 3 };

/** Limite de memória em MB; o compose normaliza para bytes, mas aceita também "4096m", "4g", "512MiB". */
export function memoriaMbDoServico(servico: ServicoCompose): number | null {
  const bruto = servico.deploy?.resources?.limits?.memory;
  if (bruto === undefined || bruto === null || bruto === '') return null;
  if (typeof bruto === 'number') return bruto / 1024 ** 2;
  const texto = bruto.trim();
  if (/^\d+$/.test(texto)) return Number(texto) / 1024 ** 2;
  const partes = /^(\d+(?:\.\d+)?)\s*([kmg])i?b?$/i.exec(texto);
  if (!partes) return null;
  return (Number(partes[1]) * MULTIPLICADORES[partes[2].toLowerCase()]) / 1024 ** 2;
}

/** Valor de um parâmetro passado ao postgres como "-c nome=valor". */
export function argumentoDoComando(servico: ServicoCompose, prefixo: string): string | null {
  const argumento = (servico.command ?? []).find((parte) => parte.startsWith(prefixo));
  return argumento === undefined ? null : argumento.slice(prefixo.length);
}
```

- [x] **Passo 4: rodar e ver passar**

Comando: `npx vitest run src/scripts/lab/__tests__/compose.test.ts`

Esperado: PASS, 9 testes.

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 7: Preflight do compose e dos recursos (T3)

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/preflight.ts`
- Testar: `BackEnd/src/scripts/lab/__tests__/preflight.test.ts`

O que esta task não cobre, e onde está:
- A validação das opções (réplica com `max_connections` menor, latência negativa) está na Task 4.
- A verificação das portas 4100, 3101 e 4101 e a de conformidade são chamadas pela CLI na Task 31.

- [x] **Passo 1: escrever o teste que falha**

```ts
// BackEnd/src/scripts/lab/__tests__/preflight.test.ts
import { describe, expect, it } from 'vitest';
import type { ComposeNormalizado } from '../compose.js';
import { problemasDeEnvFile, problemasDeRecursos, problemasDoCompose } from '../preflight.js';

function composeValido(): ComposeNormalizado {
  return {
    name: 'contapassos-lab',
    services: {
      'lab-backend': {
        environment: {
          NODE_ENV: 'test',
          PAYMENT_GATEWAY: 'mock',
          DATABASE_URL: 'postgresql://cp_api_v1:x@lab-db-primario:5432/contapassos_lab?sslmode=require',
          DATABASE_REPLICA_URL: 'postgresql://cp_api_v1:x@lab-pooler-replica:6432/contapassos_lab?sslmode=require',
          REDIS_URL: 'redis://lab-redis-geral:6379',
          RESEND_API_KEY: 'lab-ficticio-resend',
          RESEND_BASE_URL: 'http://resend.invalid',
          R2_ENDPOINT: 'http://r2.invalid',
          FRONTEND_URL: 'https://contapassos.invalid',
          MERCADOPAGO_ACCESS_TOKEN_PROD: null,
        },
      },
      'lab-k6': { environment: { BASE_URL: 'http://lab-borda' } },
    },
    networks: { espelho: { internal: true }, medicao: {} },
  };
}

function comEnv(chave: string, valor: string): ComposeNormalizado {
  const compose = composeValido();
  compose.services['lab-backend'].environment![chave] = valor;
  return compose;
}

describe('problemasDoCompose (T3)', () => {
  it('compose do laboratório, com hosts do lab e destinos .invalid, passa', () => {
    expect(problemasDoCompose(composeValido())).toEqual([]);
  });


  it.each([
    ['DATABASE_URL', 'postgresql://neondb_owner:x@ep-autumn-cake.us-east-1.aws.neon.tech/neondb'],
    ['REDIS_URL', 'rediss://default:x@true-eft-65365.upstash.io:6379'],
    ['RESEND_BASE_URL', 'https://api.resend.com'],
    ['FRONTEND_URL', 'https://contapassos.com.br'],
  ])('recusa %s apontando para fora do laboratório', (chave, valor) => {
    expect(problemasDoCompose(comEnv(chave, valor))).toEqual([expect.stringMatching(new RegExp(`${chave} aponta para .* fora do laboratório`))]);
  });

  it('recusa credencial proibida com valor', () => {
    expect(problemasDoCompose(comEnv('MERCADOPAGO_ACCESS_TOKEN_PROD', 'APP_USR-123')))
      .toEqual([expect.stringMatching(/MERCADOPAGO_ACCESS_TOKEN_PROD definida/)]);
  });

  it('recusa chave que só pode ser fictícia sem o prefixo lab-ficticio-', () => {
    expect(problemasDoCompose(comEnv('RESEND_API_KEY', 're_123abc')))
      .toEqual([expect.stringMatching(/RESEND_API_KEY precisa começar com lab-ficticio-/)]);
  });

  it('recusa PAYMENT_GATEWAY diferente de mock e NODE_ENV diferente de test', () => {
    expect(problemasDoCompose(comEnv('PAYMENT_GATEWAY', 'mercadopago'))).toEqual([expect.stringMatching(/PAYMENT_GATEWAY/)]);
    expect(problemasDoCompose(comEnv('NODE_ENV', 'production'))).toEqual([expect.stringMatching(/NODE_ENV/)]);
  });

  it('recusa rede espelho sem internal', () => {
    const compose = composeValido();
    compose.networks = { espelho: {}, medicao: {} };
    expect(problemasDoCompose(compose)).toEqual([expect.stringMatching(/espelho.*internal/)]);
  });

  it('recusa BASE_URL do k6 fora do laboratório', () => {
    const compose = composeValido();
    compose.services['lab-k6'].environment!.BASE_URL = 'https://contapassos.com.br';
    expect(problemasDoCompose(compose)).toEqual([expect.stringMatching(/lab-k6: BASE_URL aponta/)]);
  });
});

describe('problemasDeEnvFile', () => {
  it('recusa env_file (lido do config --no-interpolate)', () => {
    expect(problemasDeEnvFile({ services: { 'lab-backend': { env_file: [{ path: 'x.env', required: true }] }, 'lab-borda': {} } }))
      .toEqual(['lab-backend: usa env_file; o laboratório só aceita env inline e fictício']);
  });
});

describe('problemasDeRecursos', () => {
  it('aceita 22 GiB e 12 CPUs', () => {
    expect(problemasDeRecursos({ memTotalBytes: 22 * 1024 ** 3, cpus: 12 })).toEqual([]);
  });

  it('recusa memória abaixo de 20 GiB e menos de 12 CPUs', () => {
    expect(problemasDeRecursos({ memTotalBytes: 1.92 * 1024 ** 3, cpus: 8 })).toEqual([
      expect.stringMatching(/memória do Docker/),
      expect.stringMatching(/CPUs do Docker/),
    ]);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando: `npx vitest run src/scripts/lab/__tests__/preflight.test.ts`

Esperado: FAIL com `Failed to resolve import "../preflight.js"`.

- [x] **Passo 3: implementar**

```ts
// BackEnd/src/scripts/lab/preflight.ts
import type { ComposeNormalizado } from './compose.js';

/** Hosts aceitos em variáveis de endereço (nome exato). Fora deles, só destinos `.invalid` (RFC 2606). */
export const HOSTS_DO_LAB: readonly string[] = [
  'lab-borda', 'lab-backend', 'lab-workers', 'lab-db-primario', 'lab-db-replica', 'lab-pooler-replica',
  'lab-redis-geral', 'lab-redis-rate-limit', 'lab-mercadopago-mock', 'lab-influxdb', 'lab-grafana',
];
export const PREFIXO_FICTICIO = 'lab-ficticio-';

/** Credenciais de produção: nunca podem ter valor no laboratório. */
const CHAVES_PROIBIDAS: readonly string[] = [
  'MERCADOPAGO_ACCESS_TOKEN_PROD', 'MERCADOPAGO_ACCESS_TOKEN_TEST', 'MERCADOPAGO_PUBLIC_KEY_PROD',
  'MERCADOPAGO_PUBLIC_KEY_TEST', 'MERCADOPAGO_WEBHOOK_SECRET', 'ASAAS_API_KEY', 'GOOGLE_CLIENT_SECRET',
];
/** Chaves que o env exige ou que os SDKs leem: aceitas só com valor fictício. */
const CHAVES_SO_FICTICIAS: readonly string[] = [
  'RESEND_API_KEY', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_PRIVATE_ACCESS_KEY_ID',
  'R2_PRIVATE_SECRET_ACCESS_KEY', 'EVOLUTION_API_KEY', 'WAHA_API_KEY',
];
const CHAVE_DE_ENDERECO = /(_URL|_ENDPOINT)$/;

export const MEMORIA_MINIMA_BYTES = 20 * 1024 ** 3;
export const CPUS_MINIMAS = 12;

function hostDe(valor: string): string | null {
  try {
    const host = new URL(valor).hostname.replace(/^\[|\]$/g, '').toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

function enderecoPermitido(host: string | null): boolean {
  return host !== null && (HOSTS_DO_LAB.includes(host) || host.endsWith('.invalid'));
}

/**
 * Item 1 do preflight (Spec 4.8). Recebe o compose de `config --no-interpolate`: com interpolação, o Compose
 * funde o env_file no environment e apaga a chave (verificado no v2.40.3-desktop.1).
 */
export function problemasDeEnvFile(compose: { services: Record<string, { env_file?: unknown }> }): string[] {
  return Object.entries(compose.services)
    .filter(([, s]) => s.env_file !== undefined)
    .map(([nome]) => `${nome}: usa env_file; o laboratório só aceita env inline e fictício`);
}

/** Itens 2 a 5 do preflight (Spec 4.8): cada problema vira uma linha da mensagem de recusa. */
export function problemasDoCompose(compose: ComposeNormalizado): string[] {
  const problemas: string[] = [];
  for (const [nome, servico] of Object.entries(compose.services)) {
    const env = servico.environment ?? {};
    for (const [chave, valor] of Object.entries(env)) {
      if (valor === null || valor === '') continue;
      if (CHAVES_PROIBIDAS.includes(chave)) {
        problemas.push(`${nome}: ${chave} definida; credencial de produção não entra no laboratório`);
      }
      if (CHAVES_SO_FICTICIAS.includes(chave) && !valor.startsWith(PREFIXO_FICTICIO)) {
        problemas.push(`${nome}: ${chave} precisa começar com ${PREFIXO_FICTICIO}`);
      }
      if (CHAVE_DE_ENDERECO.test(chave)) {
        const host = hostDe(valor);
        if (!enderecoPermitido(host)) problemas.push(`${nome}: ${chave} aponta para "${host ?? valor}", fora do laboratório`);
      }
    }
    if ('DATABASE_URL' in env) {
      if (env.NODE_ENV !== 'test') problemas.push(`${nome}: NODE_ENV precisa ser test (recebido ${env.NODE_ENV ?? 'ausente'})`);
      if (env.PAYMENT_GATEWAY !== 'mock') problemas.push(`${nome}: PAYMENT_GATEWAY precisa ser mock (recebido ${env.PAYMENT_GATEWAY ?? 'ausente'})`);
    }
  }
  if (compose.networks?.espelho?.internal !== true) {
    problemas.push('rede espelho precisa de internal: true (sem saída para a internet)');
  }
  return problemas;
}

/** Item 6 do preflight: a VM do Docker precisa dos recursos da D4 (Task 35). */
export function problemasDeRecursos(info: { memTotalBytes: number; cpus: number }): string[] {
  const problemas: string[] = [];
  if (info.memTotalBytes < MEMORIA_MINIMA_BYTES) {
    const gib = (info.memTotalBytes / 1024 ** 3).toFixed(2);
    problemas.push(`memória do Docker ${gib} GiB, abaixo de 20 GiB: ajuste os recursos do Docker Desktop (Task 35)`);
  }
  if (info.cpus < CPUS_MINIMAS) {
    problemas.push(`CPUs do Docker ${info.cpus}, abaixo de ${CPUS_MINIMAS}: ajuste os recursos do Docker Desktop (Task 35)`);
  }
  return problemas;
}
```

- [x] **Passo 4: rodar e ver passar**

Comando: `npx vitest run src/scripts/lab/__tests__/preflight.test.ts`

Esperado: PASS, 13 testes.

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 8: Manifesto de produção e conformidade (T2)

**Arquivos:**
- Criar: `BackEnd/test-support/lab/manifesto-producao.json`
- Criar: `BackEnd/src/scripts/lab/conformidade.ts`
- Testar: `BackEnd/src/scripts/lab/__tests__/conformidade.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
// BackEnd/src/scripts/lab/__tests__/conformidade.test.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ComposeNormalizado } from '../compose.js';
import { conferirConformidade, type Manifesto } from '../conformidade.js';

function manifesto(): Manifesto {
  return {
    inventariadoEm: '2026-12-15',
    servicos: {
      backend: {
        servicoLab: 'lab-backend', equivale: 'Conta Passos Backend', participaDoCenario: true,
        replicas: 2, cpus: 4, memoriaMb: 4096, comando: ['npm', 'start'], restart: 'on-failure',
        flags: { RATE_LIMIT_MODE: 'enforce' },
      },
      workers: {
        servicoLab: 'lab-workers', equivale: 'Conta Passos Workers', participaDoCenario: true,
        replicas: 1, cpus: 1, memoriaMb: 1024, comando: ['npm', 'run', 'start:worker'],
      },
      neonPrimario: { servicoLab: 'lab-db-primario', equivale: 'Neon primário', participaDoCenario: true, maxConnections: 450 },
      whatsappWorker: { servicoLab: null, equivale: 'Conta Passos WhatsApp Worker', participaDoCenario: false },
    },
    servicosAuxiliaresDoLab: ['lab-k6'],
    desviosAceitos: [],
  };
}

function compose(): ComposeNormalizado {
  return {
    services: {
      'lab-backend': {
        command: ['npm', 'start'], restart: 'on-failure',
        environment: { RATE_LIMIT_MODE: 'enforce', NODE_ENV: 'test' },
        deploy: { replicas: 2, resources: { limits: { cpus: 4, memory: 4294967296 } } },
      },
      'lab-workers': {
        command: ['npm', 'run', 'start:worker'],
        deploy: { resources: { limits: { cpus: 1, memory: '1073741824' } } },
      },
      'lab-db-primario': { command: ['postgres', '-c', 'max_connections=450'] },
      'lab-k6': {},
    },
  };
}

describe('conferirConformidade (T2)', () => {
  it('compose igual ao manifesto passa', () => {
    expect(conferirConformidade(compose(), manifesto())).toEqual([]);
  });

  it('limite de CPU divergente falha', () => {
    const c = compose();
    c.services['lab-backend'].deploy!.resources!.limits!.cpus = 2;
    expect(conferirConformidade(c, manifesto())).toEqual(['lab-backend.cpus: produção 4, laboratório 2']);
  });

  it('réplicas, flag e max_connections divergentes falham', () => {
    const c = compose();
    c.services['lab-backend'].deploy!.replicas = 3;
    c.services['lab-backend'].environment!.RATE_LIMIT_MODE = 'disabled';
    c.services['lab-db-primario'].command = ['postgres', '-c', 'max_connections=901'];
    expect(conferirConformidade(c, manifesto())).toEqual([
      'lab-backend.replicas: produção 2, laboratório 3',
      'lab-backend.env.RATE_LIMIT_MODE: produção enforce, laboratório disabled',
      'lab-db-primario.maxConnections: produção 450, laboratório 901',
    ]);
  });

  it('divergência listada em desviosAceitos passa', () => {
    const c = compose();
    c.services['lab-backend'].deploy!.resources!.limits!.cpus = 2;
    const m = manifesto();
    m.desviosAceitos.push({ chave: 'lab-backend.cpus', producao: '4', lab: '2', justificativa: 'teste' });
    expect(conferirConformidade(c, m)).toEqual([]);
  });

  it('serviço sem equivalente em produção falha', () => {
    const c = compose();
    c.services['lab-pgadmin'] = {};
    expect(conferirConformidade(c, manifesto())).toEqual([expect.stringMatching(/^lab-pgadmin: serviço sem equivalente em produção/)]);
  });

  it('serviço do cenário ausente falha', () => {
    const c = compose();
    delete c.services['lab-workers'];
    expect(conferirConformidade(c, manifesto())).toEqual([expect.stringMatching(/^lab-workers \(Conta Passos Workers\) participa do cenário e está ausente/)]);
  });
});

describe('manifesto-producao.json do repositório', () => {
  const real = JSON.parse(readFileSync(resolve(process.cwd(), 'test-support/lab/manifesto-producao.json'), 'utf8')) as Manifesto;

  it('é o inventário de 15/12/2026', () => {
    expect(real.inventariadoEm).toBe('2026-12-15');
  });

  it('todo serviço que participa do cenário tem servicoLab, e o WhatsApp Worker fica fora', () => {
    for (const servico of Object.values(real.servicos)) {
      if (servico.participaDoCenario) expect(servico.servicoLab).toMatch(/^lab-/);
    }
    expect(real.servicos.whatsappWorker).toMatchObject({ servicoLab: null, participaDoCenario: false });
  });

  it('traz as flags do Backend da D8', () => {
    expect(real.servicos.backend.flags).toMatchObject({
      ASYNC_CARD_ENABLED: 'true', CARD_INSTALLMENTS_ENABLED: 'true', CARD_PAYMENT_CONCURRENCY: '50',
      DISABLE_WORKERS: 'true', MERCADOPAGO_ORDERS_ENABLED: 'false', META_CAPI_CONCURRENCY: '3',
      META_INTEGRATION_ENABLED: 'true', RATE_LIMIT_MODE: 'enforce', TRUST_PROXY_HOPS: '1',
      WHATSAPP_SUPERVISOR_ENABLED: 'true', WHATSAPP_WORKER_ENABLED: 'false', RATE_LIMIT_REDIS_TIMEOUT_MS: '200',
    });
  });

  it('registra o desvio nº 9 (cache de domínio de e-mail)', () => {
    expect(real.desviosAceitos).toContainEqual(expect.objectContaining({
      chave: 'lab-redis-geral.email-domain:v1:k6test.com.br',
    }));
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando: `npx vitest run src/scripts/lab/__tests__/conformidade.test.ts`

Esperado: FAIL com `Failed to resolve import "../conformidade.js"`.

- [x] **Passo 3: criar o manifesto**

```json
{
  "$comentario": "Inventário de produção sem segredos (Spec D10). Fonte: Railway e Neon, leitura somente em 15/12/2026. Quando produção mudar, atualize este arquivo e rode npm run lab:verificar.",
  "inventariadoEm": "2026-12-15",
  "servicos": {
    "backend": {
      "servicoLab": "lab-backend",
      "equivale": "Conta Passos Backend (Railway)",
      "participaDoCenario": true,
      "regiao": "us-east4",
      "replicas": 2,
      "cpus": 4,
      "memoriaMb": 4096,
      "build": "npx prisma generate && npm run build",
      "comando": ["npm", "start"],
      "restart": "on-failure",
      "healthcheck": null,
      "flags": {
        "ASYNC_CARD_ENABLED": "true",
        "CARD_INSTALLMENTS_ENABLED": "true",
        "CARD_PAYMENT_CONCURRENCY": "50",
        "DISABLE_WORKERS": "true",
        "MERCADOPAGO_ORDERS_ENABLED": "false",
        "META_CAPI_CONCURRENCY": "3",
        "META_INTEGRATION_ENABLED": "true",
        "RATE_LIMIT_MODE": "enforce",
        "TRUST_PROXY_HOPS": "1",
        "WHATSAPP_SUPERVISOR_ENABLED": "true",
        "WHATSAPP_WORKER_ENABLED": "false",
        "RATE_LIMIT_REDIS_TIMEOUT_MS": "200",
        "WHATSAPP_PROVIDER": "waha",
        "PASSWORD_HASH_ROUNDS": "10"
      }
    },
    "workers": {
      "servicoLab": "lab-workers",
      "equivale": "Conta Passos Workers (Railway)",
      "participaDoCenario": true,
      "regiao": "us-east4",
      "replicas": 1,
      "cpus": 1,
      "memoriaMb": 1024,
      "build": "npx prisma generate && npm run build",
      "comando": ["npm", "run", "start:worker"],
      "restart": "on-failure",
      "healthcheck": null,
      "flags": {
        "ASYNC_CARD_ENABLED": "true",
        "CARD_INSTALLMENTS_ENABLED": "true",
        "CARD_PAYMENT_CONCURRENCY": "50",
        "MERCADOPAGO_ORDERS_ENABLED": "false",
        "NOTIFICATIONS_CONCURRENCY": "3",
        "RATE_LIMIT_MODE": "enforce",
        "TRUST_PROXY_HOPS": "1",
        "RATE_LIMIT_REDIS_TIMEOUT_MS": "200"
      }
    },
    "whatsappWorker": {
      "servicoLab": null,
      "equivale": "Conta Passos WhatsApp Worker (Railway)",
      "participaDoCenario": false,
      "regiao": "us-west2",
      "replicas": 1,
      "cpus": 1,
      "memoriaMb": 1024,
      "motivo": "Fora do cenário por decisão do Pedro (D2)"
    },
    "waha": {
      "servicoLab": null,
      "equivale": "Conta Passos WAHA (Railway)",
      "participaDoCenario": false,
      "estado": "offline"
    },
    "borda": {
      "servicoLab": "lab-borda",
      "equivale": "Borda da Railway",
      "participaDoCenario": true,
      "observacao": "Algoritmo de balanceamento não documentado; o laboratório supõe round-robin (S4)"
    },
    "redisRateLimit": {
      "servicoLab": "lab-redis-rate-limit",
      "equivale": "Redis-griO (Railway), RATE_LIMIT_REDIS_URL",
      "participaDoCenario": true,
      "imagem": "redis:8.2",
      "regiao": "us-east4",
      "cpus": 1,
      "memoriaMb": 1024
    },
    "redisGeral": {
      "servicoLab": "lab-redis-geral",
      "equivale": "Upstash, REDIS_URL (cache e BullMQ)",
      "participaDoCenario": true,
      "provedor": "Upstash",
      "cpus": 1,
      "memoriaMb": 1024
    },
    "neonPrimario": {
      "servicoLab": "lab-db-primario",
      "equivale": "Neon primário ep-autumn-cake",
      "participaDoCenario": true,
      "postgres": 17,
      "regiao": "aws-us-east-1",
      "cuMinFaixa": 0.25,
      "cuMaxFaixa": 1,
      "scaleToZeroSegundos": 300,
      "maxConnections": 450,
      "cpus": 1,
      "memoriaMb": 4096
    },
    "neonReplica": {
      "servicoLab": "lab-db-replica",
      "equivale": "Neon réplica de leitura ep-lively-grass",
      "participaDoCenario": true,
      "postgres": 17,
      "cuMinFaixa": 0.25,
      "cuMaxFaixa": 1,
      "suspensaoSegundos": 300,
      "maxConnections": 450,
      "cpus": 1,
      "memoriaMb": 4096
    },
    "poolerReplica": {
      "servicoLab": "lab-pooler-replica",
      "equivale": "Pooler Neon (PgBouncer) da réplica",
      "participaDoCenario": true,
      "poolMode": "transaction",
      "defaultPoolSize": 405,
      "maxClientConn": 10000,
      "maxPreparedStatements": 1000,
      "queryWaitTimeout": 120
    },
    "poolerPrimario": {
      "servicoLab": null,
      "equivale": "Pooler Neon do primário (DIRECT_URL)",
      "participaDoCenario": false,
      "motivo": "DIRECT_URL não é lida pelo runtime; só o Prisma CLI a usa"
    },
    "mercadoPago": {
      "servicoLab": "lab-mercadopago-mock",
      "equivale": "Mercado Pago (substituído pelo mock)",
      "participaDoCenario": true
    },
    "vercel": {
      "servicoLab": null,
      "equivale": "Proxy /api da Vercel",
      "participaDoCenario": false,
      "motivo": "Fora da fronteira (D1); o k6 emula os cabeçalhos"
    }
  },
  "servicosAuxiliaresDoLab": [
    "lab-certificados", "lab-migracao", "lab-seed", "lab-limpeza",
    "lab-influxdb", "lab-grafana", "lab-telegraf", "lab-k6"
  ],
  "neon": { "branch": "production", "tamanhoLogicoGb": 1, "historyRetentionHoras": 6 },
  "conexoes": {
    "DATABASE_URL": "primário direto, sem pooler",
    "DATABASE_REPLICA_URL": "pooler da réplica",
    "DIRECT_URL": "pooler do primário (não lida pelo runtime)",
    "REDIS_URL": "Upstash",
    "RATE_LIMIT_REDIS_URL": "Redis da Railway",
    "parametrosDasUrls": ["sslmode", "channel_binding"]
  },
  "pendencias": [
    "M1: versão do Node do Railpack (logs de build); padrão Node 22",
    "M3: PASSWORD_HASH_ROUNDS de produção; padrão 10",
    "M4: limites do Redis da Railway e plano do Upstash; padrão 1 vCPU / 1 GB cada",
    "M5: RATE_LIMIT_POLICY_OVERRIDES_JSON, RATE_LIMIT_MP_PIX_CREATE_PER_MINUTE, TEMPO_RESERVA_MINUTOS e demais flags do Workers; padrão do env.ts"
  ],
  "desviosAceitos": [
    { "chave": "lab-backend.env.NODE_ENV", "producao": "production", "lab": "test", "justificativa": "Trava do gateway mock (Spec D5, 5.2 item 1)" },
    { "chave": "lab-workers.env.NODE_ENV", "producao": "production", "lab": "test", "justificativa": "Trava do gateway mock (Spec D5, 5.2 item 1)" },
    { "chave": "lab-backend.env.DIRECT_URL", "producao": "pooler do primário", "lab": "ausente", "justificativa": "Pooler do primário fora do fluxo de runtime (5.2 item 2)" },
    { "chave": "lab-redis-geral.tls", "producao": "rediss (Upstash)", "lab": "sem TLS", "justificativa": "5.2 item 3" },
    { "chave": "lab-db-primario.channel_binding", "producao": "require", "lab": "conforme V2", "justificativa": "5.2 item 4; vale enquanto CHANNEL_BINDING_SUPORTADO=false" },
    { "chave": "lab-db-primario.pg_stat_statements", "producao": "suposto pré-carregado (S3)", "lab": "pré-carregado", "justificativa": "5.2 item 5" },
    { "chave": "lab-workers.env.RESEND_BASE_URL", "producao": "api.resend.com", "lab": "http://resend.invalid", "justificativa": "5.2 item 6" },
    { "chave": "*.healthcheck", "producao": "nenhum", "lab": "healthcheck do Docker só para orquestração", "justificativa": "5.2 item 7" },
    { "chave": "lab-mercadopago-mock.env.MOCK_LATENCIA_MS", "producao": "latência real do Mercado Pago", "lab": "simulada (D15)", "justificativa": "5.2 item 8" },
    { "chave": "lab-redis-geral.email-domain:v1:k6test.com.br", "producao": "cache de domínio preenchido por consulta DNS real (TTL de 24 h)", "lab": "chave gravada pela limpeza com {\"status\":\"valid\"} e TTL de 86400 s", "justificativa": "5.2 item 9: a rede espelho não tem DNS externo; ENOTFOUND viraria 422 EMAIL_DOMAIN_NOT_FOUND no vincular e no checkout PIX (email-validation.service.ts). Reproduz o cache quente de produção. Aprovado pelo Pedro em 15/12/2026" }
  ]
}
```

- [x] **Passo 4: implementar a conformidade**

```ts
// BackEnd/src/scripts/lab/conformidade.ts
import { argumentoDoComando, cpusDoServico, memoriaMbDoServico, type ComposeNormalizado } from './compose.js';

export interface ServicoManifesto {
  servicoLab: string | null;
  equivale: string;
  participaDoCenario: boolean;
  replicas?: number;
  cpus?: number;
  memoriaMb?: number;
  comando?: string[];
  restart?: string;
  maxConnections?: number;
  flags?: Record<string, string>;
  [informativo: string]: unknown;
}

export interface DesvioAceito {
  chave: string;
  producao: string;
  lab: string;
  justificativa: string;
}

export interface Manifesto {
  inventariadoEm: string;
  servicos: Record<string, ServicoManifesto>;
  servicosAuxiliaresDoLab: string[];
  desviosAceitos: DesvioAceito[];
  [informativo: string]: unknown;
}

/**
 * Compara o compose renderizado com os valores padrão (produção) contra o manifesto (Spec 4.14).
 * Cada divergência não listada em desviosAceitos vira um problema.
 */
export function conferirConformidade(compose: ComposeNormalizado, manifesto: Manifesto): string[] {
  const problemas: string[] = [];
  const mapeados = new Set<string>();
  const desvios = new Set(manifesto.desviosAceitos.map((d) => d.chave));

  for (const servico of Object.values(manifesto.servicos)) {
    if (!servico.servicoLab) continue;
    const nome = servico.servicoLab;
    mapeados.add(nome);
    const noCompose = compose.services[nome];
    if (!noCompose) {
      if (servico.participaDoCenario) problemas.push(`${nome} (${servico.equivale}) participa do cenário e está ausente do compose`);
      continue;
    }
    const conferir = (campo: string, esperado: unknown, real: unknown) => {
      if (esperado === undefined) return;
      if (String(esperado) === String(real ?? '')) return;
      const chave = `${nome}.${campo}`;
      if (desvios.has(chave)) return;
      problemas.push(`${chave}: produção ${String(esperado)}, laboratório ${real === null || real === undefined ? 'ausente' : String(real)}`);
    };
    const maxConnections = argumentoDoComando(noCompose, 'max_connections=');
    conferir('replicas', servico.replicas, noCompose.deploy?.replicas ?? 1);
    conferir('cpus', servico.cpus, cpusDoServico(noCompose));
    conferir('memoriaMb', servico.memoriaMb, memoriaMbDoServico(noCompose));
    conferir('comando', servico.comando?.join(' '), noCompose.command?.join(' ') ?? null);
    conferir('restart', servico.restart, noCompose.restart ?? null);
    conferir('maxConnections', servico.maxConnections, maxConnections === null ? null : Number(maxConnections));
    for (const [flag, valor] of Object.entries(servico.flags ?? {})) {
      conferir(`env.${flag}`, valor, noCompose.environment?.[flag] ?? null);
    }
  }

  for (const nome of Object.keys(compose.services)) {
    if (!mapeados.has(nome) && !manifesto.servicosAuxiliaresDoLab.includes(nome)) {
      problemas.push(`${nome}: serviço sem equivalente em produção (nada que não exista em produção entra no espelho)`);
    }
  }
  return problemas;
}
```

- [x] **Passo 5: rodar e ver passar**

Comando: `npx vitest run src/scripts/lab/__tests__/conformidade.test.ts`

Esperado: PASS, 10 testes.

- [ ] **Passo 6:** commit a critério do Pedro.

### Task 9: Validade da rodada (T4)

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/validade.ts`
- Testar: `BackEnd/src/scripts/lab/__tests__/validade.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
// BackEnd/src/scripts/lab/__tests__/validade.test.ts
import { describe, expect, it } from 'vitest';
import { avaliarValidade, type MedicoesRodada } from '../validade.js';

function saudavel(): MedicoesRodada {
  return {
    cpuVmP95Pct: 70,
    cpuK6P95PctDoCpuset: 50,
    faseDeChegadaAberta: true,
    droppedIterations: 0,
    containersComOomOuReinicio: [],
    cpuBordaP95PctDoLimite: 30,
    cpuPoolerP95PctDoLimite: 20,
    containersNoTetoDeCpu: [],
  };
}

describe('avaliarValidade (T4)', () => {
  it('rodada saudável é válida', () => {
    const r = avaliarValidade(saudavel());
    expect(r.valida).toBe(true);
    expect(r.motivos).toEqual([]);
  });

  it.each([
    ['cpuVmP95Pct', 85, /CPU da VM/],
    ['cpuK6P95PctDoCpuset', 80, /CPU do k6/],
    ['cpuBordaP95PctDoLimite', 70, /CPU da borda/],
    ['cpuPoolerP95PctDoLimite', 70, /CPU do pooler/],
  ] as const)('%s no limite (%s) invalida: o critério é "abaixo de"', (campo, valor, motivo) => {
    const r = avaliarValidade({ ...saudavel(), [campo]: valor });
    expect(r.valida).toBe(false);
    expect(r.motivos).toEqual([expect.stringMatching(motivo)]);
  });

  it('iteração descartada invalida a fase de chegada aberta', () => {
    expect(avaliarValidade({ ...saudavel(), droppedIterations: 1 }).valida).toBe(false);
  });

  it('dropped_iterations não se aplica a fase fechada', () => {
    const r = avaliarValidade({ ...saudavel(), faseDeChegadaAberta: false, droppedIterations: 3 });
    expect(r.valida).toBe(true);
    expect(r.criterios.find((c) => c.id === 'dropped_iterations')?.valor).toBe('n/a (fase fechada)');
  });

  it('OOM ou reinício invalida e nomeia o container', () => {
    const r = avaliarValidade({ ...saudavel(), containersComOomOuReinicio: ['contapassos-lab-lab-backend-1'] });
    expect(r.valida).toBe(false);
    expect(r.motivos).toEqual([expect.stringMatching(/contapassos-lab-lab-backend-1/)]);
  });

  it('throttling no próprio teto não invalida e aparece como evidência', () => {
    const r = avaliarValidade({ ...saudavel(), containersNoTetoDeCpu: ['contapassos-lab-lab-db-primario-1'] });
    expect(r.valida).toBe(true);
    expect(r.criterios.find((c) => c.id === 'teto_de_cpu')).toMatchObject({ ok: true, informativo: true, valor: 'contapassos-lab-lab-db-primario-1' });
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando: `npx vitest run src/scripts/lab/__tests__/validade.test.ts`

Esperado: FAIL com `Failed to resolve import "../validade.js"`.

- [x] **Passo 3: implementar**

```ts
// BackEnd/src/scripts/lab/validade.ts

/** Medições de uma rodada, extraídas do InfluxDB e do resumo do k6 (Spec 4.12). */
export interface MedicoesRodada {
  cpuVmP95Pct: number;
  cpuK6P95PctDoCpuset: number;
  faseDeChegadaAberta: boolean;
  droppedIterations: number;
  containersComOomOuReinicio: string[];
  cpuBordaP95PctDoLimite: number;
  cpuPoolerP95PctDoLimite: number;
  /** Containers com throttling no próprio limite: evidência de gargalo, não invalida. */
  containersNoTetoDeCpu: string[];
}

export interface CriterioValidade {
  id: string;
  descricao: string;
  valor: string;
  ok: boolean;
  informativo?: boolean;
}

export interface ResultadoValidade {
  valida: boolean;
  criterios: CriterioValidade[];
  motivos: string[];
}

export const LIMITES_VALIDADE = { cpuVmP95Pct: 85, cpuK6P95Pct: 80, cpuBordaP95Pct: 70, cpuPoolerP95Pct: 70 } as const;

const pct = (valor: number) => `${valor.toFixed(1)}%`;

export function avaliarValidade(m: MedicoesRodada): ResultadoValidade {
  const criterios: CriterioValidade[] = [
    { id: 'cpu_vm', descricao: `CPU da VM p95 abaixo de ${LIMITES_VALIDADE.cpuVmP95Pct}%`, valor: pct(m.cpuVmP95Pct), ok: m.cpuVmP95Pct < LIMITES_VALIDADE.cpuVmP95Pct },
    { id: 'cpu_k6', descricao: `CPU do k6 p95 abaixo de ${LIMITES_VALIDADE.cpuK6P95Pct}% do cpuset`, valor: pct(m.cpuK6P95PctDoCpuset), ok: m.cpuK6P95PctDoCpuset < LIMITES_VALIDADE.cpuK6P95Pct },
    m.faseDeChegadaAberta
      ? { id: 'dropped_iterations', descricao: 'dropped_iterations = 0 na chegada aberta', valor: String(m.droppedIterations), ok: m.droppedIterations === 0 }
      : { id: 'dropped_iterations', descricao: 'dropped_iterations = 0 na chegada aberta', valor: 'n/a (fase fechada)', ok: true },
    { id: 'oom_reinicio', descricao: 'Nenhum OOM ou reinício de container', valor: m.containersComOomOuReinicio.join(', ') || 'nenhum', ok: m.containersComOomOuReinicio.length === 0 },
    { id: 'cpu_borda', descricao: `CPU da borda p95 abaixo de ${LIMITES_VALIDADE.cpuBordaP95Pct}% do limite`, valor: pct(m.cpuBordaP95PctDoLimite), ok: m.cpuBordaP95PctDoLimite < LIMITES_VALIDADE.cpuBordaP95Pct },
    { id: 'cpu_pooler', descricao: `CPU do pooler p95 abaixo de ${LIMITES_VALIDADE.cpuPoolerP95Pct}% do limite`, valor: pct(m.cpuPoolerP95PctDoLimite), ok: m.cpuPoolerP95PctDoLimite < LIMITES_VALIDADE.cpuPoolerP95Pct },
    { id: 'teto_de_cpu', descricao: 'Containers no próprio teto de CPU (evidência de gargalo; não invalida)', valor: m.containersNoTetoDeCpu.join(', ') || 'nenhum', ok: true, informativo: true },
  ];
  const motivos = criterios.filter((c) => !c.ok).map((c) => `${c.descricao}: ${c.valor}`);
  return { valida: motivos.length === 0, criterios, motivos };
}
```

- [x] **Passo 4: rodar e ver passar**

Comando: `npx vitest run src/scripts/lab/__tests__/validade.test.ts`

Esperado: PASS, 9 testes.

- [x] **Passo 5: rodar a suíte do núcleo e a suíte unitária inteira**

Comandos:
- `npx vitest run src/scripts/lab`
- `npm test`

Esperado:
- primeiro comando: PASS em 8 arquivos (`travas`, `presets`, `opcoes`, `pgbouncer`, `compose`, `preflight`, `conformidade`, `validade`);
- segundo comando: PASS, sem regressão nas suítes existentes.

- [x] **Passo 6: conferir que o build de produção compila o núcleo**

Comando: `npm run build`

Esperado: `tsc` termina sem erro, e existe `dist/scripts/lab/opcoes.js`.

- [ ] **Passo 7:** commit a critério do Pedro.

---

## Fim da Etapa 2

A partir daqui, o revisor avalia a Etapa 2 completa (Tasks 3–9).

Antes da Etapa 3, execute a Etapa 2b (Tasks 9b e 35): correções da revisão da Etapa 2 e recursos do Docker; o espelho não sobe com os 3,82 GiB atuais.

---

## Etapa 2b: Recursos do Docker Desktop

### Task 9b: Correções da revisão da Etapa 2 e VM de 13 GB (código já existente)

**Arquivos:**
- Modificar: `BackEnd/src/scripts/lab/preflight.ts` e `__tests__/preflight.test.ts`
- Modificar: `BackEnd/src/scripts/lab/conformidade.ts` e `__tests__/conformidade.test.ts`
- Modificar: `BackEnd/src/scripts/lab/validade.ts` e `__tests__/validade.test.ts`

Três correções sobre código pronto:
1. o preflight passa a exigir `lab-ficticio-` em **todo** segredo (Spec 4.6 e 4.8, item 3), incluindo senhas em URL, e o mínimo de memória vira 12 GiB (D4: VM de 13 GB);
2. a conformidade passa a comparar o pooler, os parâmetros das URLs e a latência padrão do mock (Spec 4.14);
3. a validade ganha o critério de memória da VM (Spec 4.12).

- [x] **Passo 1: testes que falham**

Em `__tests__/preflight.test.ts`:
- Troque `import { describe, expect, it } from 'vitest';` por:
  ```ts
  import { readFileSync } from 'node:fs';
  import { resolve } from 'node:path';
  import { describe, expect, it } from 'vitest';
  ```
- Troque o import de `../preflight.js` por `import { NAO_SEGREDOS, PARECE_SEGREDO, problemasDeEnvFile, problemasDeRecursos, problemasDoCompose } from '../preflight.js';`.
- Em `composeValido()`, troque `cp_api_v1:x@` por `cp_api_v1:lab-ficticio-x@` nas duas URLs. Depois de `MERCADOPAGO_ACCESS_TOKEN_PROD: null,`, acrescente:
  ```ts
          JWT_ACCESS_SECRET: 'lab-ficticio-access',
          PASSWORD_HASH_ROUNDS: '10',
          PAYMENT_TOKEN_ENCRYPTION_KEYS: '{"v1":"BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc="}',
          META_INTEGRATION_ENCRYPTION_KEY: 'BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=',
  ```
- No `it.each` "recusa %s apontando para fora do laboratório", troque `.toEqual([expect.stringMatching(new RegExp(`${chave} aponta para .* fora do laboratório`))]);` por `.toContainEqual(expect.stringMatching(new RegExp(`${chave} aponta para .* fora do laboratório`)));`. As URLs reais de exemplo agora também acusam a senha.
- Antes de `it('recusa PAYMENT_GATEWAY diferente de mock`, insira:
  ```ts
    it.each([
      'APIBRASIL_BEARER_TOKEN', 'EVOLUTION_INSTANCE_TOKEN', 'ASAAS_WEBHOOK_TOKEN', 'WAHA_WEBHOOK_HMAC_KEY', 'WHATSAPP_WEBHOOK_SECRET',
      'JWT_SECRET', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'RATE_LIMIT_KEY_SECRET', 'PROXY_CLIENT_IP_SECRET',
      'POSTGRES_PASSWORD', 'GF_SECURITY_ADMIN_PASSWORD', 'CP_API_V1_PASSWORD', 'LAB_PROXY_SECRET',
    ])('recusa o segredo %s sem o prefixo lab-ficticio-', (chave) => {
      expect(problemasDoCompose(comEnv(chave, 'valor-real-colado-123')))
        .toEqual([expect.stringMatching(new RegExp(`${chave} precisa começar com lab-ficticio-`))]);
    });

    it.each([['PASSWORD_HASH_ROUNDS', '12'], ['PAYMENT_TOKEN_ENCRYPTION_ACTIVE_VERSION', 'v2'], ['ACCESS_TOKEN_TTL_MIN', '15']])(
      'aceita %s, que não é segredo', (chave, valor) => {
        expect(problemasDoCompose(comEnv(chave, valor))).toEqual([]);
      },
    );

    it('recusa chave de criptografia diferente do valor fictício fixo', () => {
      expect(problemasDoCompose(comEnv('PAYMENT_TOKEN_ENCRYPTION_KEYS', '{"v1":"c2VncmVkby1yZWFsLWRlLTMyLWJ5dGVzLWNvbGFkby1hcXU="}')))
        .toEqual([expect.stringMatching(/PAYMENT_TOKEN_ENCRYPTION_KEYS precisa ser o valor fictício fixo/)]);
      expect(problemasDoCompose(comEnv('META_INTEGRATION_ENCRYPTION_KEY', 'c2VncmVkby1yZWFsLWRlLTMyLWJ5dGVzLWNvbGFkby1hcXU=')))
        .toEqual([expect.stringMatching(/META_INTEGRATION_ENCRYPTION_KEY precisa ser o valor fictício fixo/)]);
    });

    it('recusa senha real dentro de uma URL do laboratório', () => {
      expect(problemasDoCompose(comEnv('DATABASE_URL', 'postgresql://cp_api_v1:SenhaReal123@lab-db-primario:5432/contapassos_lab?sslmode=require')))
        .toEqual([expect.stringMatching(/DATABASE_URL tem senha sem o prefixo lab-ficticio-/)]);
    });

    it('toda chave com cara de segredo do src/config/env.ts, com valor real, é recusada', () => {
      const texto = readFileSync(resolve(process.cwd(), 'src/config/env.ts'), 'utf8');
      const segredos = [...new Set([...texto.matchAll(/^\s+([A-Z][A-Z0-9_]+):/gm)].map((m) => m[1]))]
        .filter((chave) => PARECE_SEGREDO.test(chave) && !NAO_SEGREDOS.includes(chave));
      expect(segredos.length).toBeGreaterThanOrEqual(27);
      for (const chave of segredos) expect(problemasDoCompose(comEnv(chave, 'valor-real-colado-123')), chave).not.toEqual([]);
    });
  ```
- Troque `it('recusa memória abaixo de 20 GiB e menos de 12 CPUs', () => {` por:
  ```ts
    it('aceita os cerca de 12,4 GiB que o docker info mostra com a VM de 13 GB', () => {
      expect(problemasDeRecursos({ memTotalBytes: 13_323_000_000, cpus: 12 })).toEqual([]);
    });

    it('recusa 11,9 GiB com a mensagem do mínimo de 12 GiB', () => {
      expect(problemasDeRecursos({ memTotalBytes: 11.9 * 1024 ** 3, cpus: 12 }))
        .toEqual([expect.stringMatching(/memória do Docker 11\.90 GiB, abaixo de 12 GiB/)]);
    });

    it('recusa memória abaixo de 12 GiB e menos de 12 CPUs', () => {
  ```

Em `__tests__/conformidade.test.ts`:
- Depois de `import { conferirConformidade, type Manifesto } from '../conformidade.js';`, acrescente:
  ```ts
  import { montarConfiguracao, OPCOES_PADRAO } from '../opcoes.js';
  import { renderizarPgbouncerIni } from '../pgbouncer.js';
  import { lerPreset } from '../presets.js';

  const INI = renderizarPgbouncerIni(405);
  ```
- Em `manifesto()`, depois da linha `neonPrimario: {…},`, acrescente:
  ```ts
        poolerReplica: {
          servicoLab: 'lab-pooler-replica', equivale: 'Pooler da réplica', participaDoCenario: true,
          poolMode: 'transaction', defaultPoolSize: 405, maxClientConn: 10000, maxPreparedStatements: 1000, queryWaitTimeout: 120,
        },
        mercadoPago: { servicoLab: 'lab-mercadopago-mock', equivale: 'Mercado Pago', participaDoCenario: true },
  ```
- Troque `desviosAceitos: [],` por:
  ```ts
      conexoes: { parametrosDasUrls: ['sslmode', 'channel_binding'] },
      desviosAceitos: [{ chave: 'lab-db-primario.channel_binding', producao: 'require', lab: 'conforme V2', justificativa: 'V2' }],
  ```
- Em `compose()`, troque `environment: { RATE_LIMIT_MODE: 'enforce', NODE_ENV: 'test' },` por:
  ```ts
          environment: {
            RATE_LIMIT_MODE: 'enforce', NODE_ENV: 'test',
            DATABASE_URL: 'postgresql://cp_api_v1:lab-ficticio-x@lab-db-primario:5432/contapassos_lab?sslmode=require',
            DATABASE_REPLICA_URL: 'postgresql://cp_api_v1:lab-ficticio-x@lab-pooler-replica:6432/contapassos_lab?sslmode=require',
          },
  ```
- Depois de `'lab-db-primario': { command: […] },`, acrescente:
  ```ts
        'lab-pooler-replica': {},
        'lab-mercadopago-mock': { environment: { MOCK_LATENCIA_MS: '0' } },
  ```
- Em **todas** as chamadas existentes de `conferirConformidade(…)`, acrescente `, INI` como terceiro argumento (são 6).
- Antes do fechamento `});` do `describe('conferirConformidade (T2)'`, insira:
  ```ts
    it('pool do PgBouncer diferente de produção falha', () => {
      expect(conferirConformidade(compose(), manifesto(), renderizarPgbouncerIni(810)))
        .toEqual(['lab-pooler-replica.defaultPoolSize: produção 405, laboratório 810']);
    });

    it('connection_limit no padrão falha', () => {
      const c = compose();
      c.services['lab-backend'].environment!.DATABASE_URL += '&connection_limit=9';
      expect(conferirConformidade(c, manifesto(), INI))
        .toEqual(['lab-backend.env.DATABASE_URL: parâmetros de produção sslmode,channel_binding, laboratório connection_limit,sslmode']);
    });

    it('channel_binding ausente sem o desvio falha; presente (V2 aprovada) passa', () => {
      const m = manifesto();
      m.desviosAceitos = [];
      expect(conferirConformidade(compose(), m, INI)).toEqual([
        'lab-backend.env.DATABASE_URL: parâmetros de produção sslmode,channel_binding, laboratório sslmode',
        'lab-backend.env.DATABASE_REPLICA_URL: parâmetros de produção sslmode,channel_binding, laboratório sslmode',
      ]);
      const c = compose();
      for (const v of ['DATABASE_URL', 'DATABASE_REPLICA_URL']) c.services['lab-backend'].environment![v] += '&channel_binding=require';
      expect(conferirConformidade(c, m, INI)).toEqual([]);
    });

    it('latência do mock diferente de 0 no padrão falha, mesmo com o desvio da variável', () => {
      const c = compose();
      c.services['lab-mercadopago-mock'].environment!.MOCK_LATENCIA_MS = '500';
      const m = manifesto();
      m.desviosAceitos.push({ chave: 'lab-mercadopago-mock.env.MOCK_LATENCIA_MS', producao: 'real', lab: 'simulada', justificativa: 'D15' });
      expect(conferirConformidade(c, m, INI)).toEqual([expect.stringMatching(/^lab-mercadopago-mock\.env\.MOCK_LATENCIA_MS: padrão precisa ser 0/)]);
    });
  ```
- No `describe('manifesto-producao.json do repositório'`, antes de `it('registra o desvio nº 9`, insira:
  ```ts
    it('o padrão do lab:up gera o pool, os parâmetros de URL e a latência de produção', () => {
      const presets = new Map([['neon-1cu', lerPreset('neon-1cu', readFileSync(resolve(process.cwd(), 'test-support/lab/presets/neon-1cu.env'), 'utf8'))]]);
      const cfg = montarConfiguracao(OPCOES_PADRAO, presets);
      expect(cfg.poolPgbouncer).toBe(real.servicos.poolerReplica.defaultPoolSize);
      expect([...new URLSearchParams(cfg.urlParams).keys()].every((p) => real.conexoes.parametrosDasUrls.includes(p))).toBe(true);
      expect(cfg.opcoes.latenciaMpMs).toBe(0);
    });
  ```

Em `__tests__/validade.test.ts`:
- Em `saudavel()`, depois de `containersComOomOuReinicio: [],`, acrescente `memoriaVmPicoPct: 80,`.
- Antes de `it('throttling no próprio teto não invalida`, insira:
  ```ts
    it('memória da VM: 90% no pico ainda é válida; acima de 90% invalida', () => {
      expect(avaliarValidade({ ...saudavel(), memoriaVmPicoPct: 90 }).valida).toBe(true);
      const r = avaliarValidade({ ...saudavel(), memoriaVmPicoPct: 90.1 });
      expect(r.valida).toBe(false);
      expect(r.motivos).toEqual(['Memória usada da VM no pico até 90%: 90.1%']);
    });

    it('sem medição de memória da VM (NaN) a rodada é inválida', () => {
      expect(avaliarValidade({ ...saudavel(), memoriaVmPicoPct: Number.NaN }).valida).toBe(false);
    });
  ```

- [x] **Passo 2: rodar e ver falhar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/preflight.test.ts src/scripts/lab/__tests__/conformidade.test.ts src/scripts/lab/__tests__/validade.test.ts`

Esperado: FAIL, com 19 falhas no preflight (de 35), 4 na conformidade (de 15) e 2 na validade (de 11).

- [x] **Passo 3: implementar**

Em `preflight.ts`:
- Substitua o bloco que vai de `/** Chaves que o env exige ou que os SDKs leem: aceitas só com valor fictício. */` até o `];` de `CHAVES_SO_FICTICIAS` por:
  ```ts
  /**
   * Nomes com cara de segredo (Spec 4.6 e 4.8). Na dúvida, é segredo: um falso positivo recusa a subida na hora;
   * um falso negativo deixaria um segredo real colado no compose versionado passar calado.
   */
  export const PARECE_SEGREDO = /SECRET|TOKEN|PASSWORD|KEY|HMAC|BEARER/;
  /** Casam com PARECE_SEGREDO, mas não são segredos: TTL, versão ativa de chave e custo do hash. */
  export const NAO_SEGREDOS: readonly string[] = [
    'ACCESS_TOKEN_TTL_MIN', 'REFRESH_TOKEN_TTL_DAYS_PERSIST', 'REFRESH_TOKEN_TTL_DAYS_TEMP', 'RESET_TOKEN_TTL_MIN',
    'PAYMENT_TOKEN_ENCRYPTION_ACTIVE_VERSION', 'META_INTEGRATION_KEY_VERSION', 'PASSWORD_HASH_ROUNDS',
  ];
  /** 32 bytes 0x07 em base64: o formato das chaves de criptografia não admite o prefixo lab-ficticio-. */
  const CHAVE_FICTICIA_BASE64 = 'BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=';
  const VALORES_FICTICIOS_FIXOS: Readonly<Record<string, string>> = {
    PAYMENT_TOKEN_ENCRYPTION_KEYS: `{"v1":"${CHAVE_FICTICIA_BASE64}"}`,
    AUTH_FLOW_ENCRYPTION_KEYS: `{"v1":"${CHAVE_FICTICIA_BASE64}"}`,
    META_INTEGRATION_ENCRYPTION_KEY: CHAVE_FICTICIA_BASE64,
  };
  ```
- Troque `export const MEMORIA_MINIMA_BYTES = 20 * 1024 ** 3;` por:
  ```ts
  /** VM de 13 GB (D4): o docker info mede cerca de 12,4 GiB (razão 3,82/4 vista com 4 GB). */
  export const MEMORIA_MINIMA_BYTES = 12 * 1024 ** 3;
  ```
- Antes de `function enderecoPermitido`, acrescente:
  ```ts
  function senhaDe(valor: string): string {
    try {
      return decodeURIComponent(new URL(valor).password);
    } catch {
      return '';
    }
  }

  ```
- Em `problemasDoCompose`, substitua o trecho que vai de `}` (fim do `if (CHAVES_PROIBIDAS…)`) até o fim do `if (CHAVE_DE_ENDERECO.test(chave)) {…}` por:
  ```ts
        } else if (chave in VALORES_FICTICIOS_FIXOS) {
          if (valor !== VALORES_FICTICIOS_FIXOS[chave]) problemas.push(`${nome}: ${chave} precisa ser o valor fictício fixo do laboratório`);
        } else if (PARECE_SEGREDO.test(chave) && !NAO_SEGREDOS.includes(chave) && !valor.startsWith(PREFIXO_FICTICIO)) {
          problemas.push(`${nome}: ${chave} precisa começar com ${PREFIXO_FICTICIO}`);
        }
        if (CHAVE_DE_ENDERECO.test(chave)) {
          const host = hostDe(valor);
          if (!enderecoPermitido(host)) problemas.push(`${nome}: ${chave} aponta para "${host ?? valor}", fora do laboratório`);
          const senha = senhaDe(valor);
          if (senha && !senha.startsWith(PREFIXO_FICTICIO)) problemas.push(`${nome}: ${chave} tem senha sem o prefixo ${PREFIXO_FICTICIO}`);
        }
  ```
- Em `problemasDeRecursos`, troque `abaixo de 20 GiB:` por `abaixo de ${MEMORIA_MINIMA_BYTES / 1024 ** 3} GiB:`.

Em `conformidade.ts`:
- Em `interface Manifesto`, depois de `servicos: Record<string, ServicoManifesto>;`, acrescente `conexoes: { parametrosDasUrls: string[]; [informativo: string]: unknown };`.
- Antes do comentário `/**\n * Compara o compose renderizado`, acrescente:
  ```ts
  /** Campos do pooler no manifesto e a chave correspondente no pgbouncer.ini (Spec 4.3). */
  const PARAMETROS_DO_POOLER = {
    poolMode: 'pool_mode', defaultPoolSize: 'default_pool_size', maxClientConn: 'max_client_conn',
    maxPreparedStatements: 'max_prepared_statements', queryWaitTimeout: 'query_wait_timeout',
  } as const;
  const URLS_DO_BANCO = ['DATABASE_URL', 'DATABASE_REPLICA_URL'] as const;

  function valoresDoIni(ini: string): Map<string, string> {
    const valores = new Map<string, string>();
    for (const linha of ini.split(/\r?\n/)) {
      const par = /^([a-z_]+)\s*=\s*(.*?)\s*$/.exec(linha);
      if (par) valores.set(par[1], par[2]);
    }
    return valores;
  }

  function parametrosDaQuery(url: string): string[] {
    try {
      return [...new URL(url).searchParams.keys()].sort();
    } catch {
      return [];
    }
  }

  ```
- Troque a assinatura por `export function conferirConformidade(compose: ComposeNormalizado, manifesto: Manifesto, pgbouncerIni: string): string[] {`. Depois de `const desvios = new Set(…);`, acrescente:
  ```ts
    const ini = valoresDoIni(pgbouncerIni);
    // Parâmetro de produção ausente só é aceito com desvio do primário (ex.: channel_binding, verificação V2).
    const parametrosProducao = manifesto.conexoes.parametrosDasUrls;
    const parametrosExigidos = parametrosProducao.filter((p) => !desvios.has(`lab-db-primario.${p}`));
  ```
- Depois do `for` das `flags` e **dentro** do `for` dos serviços, acrescente:
  ```ts
      if (nome === 'lab-pooler-replica') {
        for (const [campo, chaveIni] of Object.entries(PARAMETROS_DO_POOLER)) conferir(campo, servico[campo], ini.get(chaveIni) ?? null);
      }
      for (const variavel of URLS_DO_BANCO) {
        const url = noCompose.environment?.[variavel];
        if (!url) continue;
        const reais = parametrosDaQuery(url);
        const sobrando = reais.filter((p) => !parametrosProducao.includes(p));
        const faltando = parametrosExigidos.filter((p) => !reais.includes(p));
        if (sobrando.length > 0 || faltando.length > 0) {
          problemas.push(`${nome}.env.${variavel}: parâmetros de produção ${parametrosProducao.join(',')}, laboratório ${reais.join(',') || 'nenhum'}`);
        }
      }
  ```
- Depois do fechamento desse `for` e antes do `for` de `Object.keys(compose.services)`, acrescente:
  ```ts
    // O desvio de MOCK_LATENCIA_MS legitima a variável, não um padrão diferente de zero: latência é variável de estudo (D15).
    const latencia = compose.services['lab-mercadopago-mock']?.environment?.MOCK_LATENCIA_MS;
    if (latencia !== undefined && latencia !== null && latencia !== '' && latencia !== '0') {
      problemas.push(`lab-mercadopago-mock.env.MOCK_LATENCIA_MS: padrão precisa ser 0 (latência é variável de estudo, D15), laboratório ${latencia}`);
    }

  ```

Em `validade.ts`:
- Depois de `containersComOomOuReinicio: string[];`, acrescente:
  ```ts
    /** Pico de mem.used_percent do Telegraf na fase medida: memória usada da VM do Docker (Spec 4.12). */
    memoriaVmPicoPct: number;
  ```
- Em `LIMITES_VALIDADE`, acrescente `memoriaVmPct: 90` (fica `{ cpuVmP95Pct: 85, cpuK6P95Pct: 80, cpuBordaP95Pct: 70, cpuPoolerP95Pct: 70, memoriaVmPct: 90 }`).
- Antes da linha `{ id: 'cpu_borda', …`, acrescente:
  ```ts
      // Os limites somam mais que a VM (overcommit aceito, D4): perto do teto, o kernel recupera memória e distorce a medição.
      { id: 'memoria_vm', descricao: `Memória usada da VM no pico até ${LIMITES_VALIDADE.memoriaVmPct}%`, valor: pct(m.memoriaVmPicoPct), ok: m.memoriaVmPicoPct <= LIMITES_VALIDADE.memoriaVmPct },
  ```

- [x] **Passo 4: rodar e ver passar**

Comandos (em `BackEnd`):
- o mesmo `npx vitest run` do Passo 2;
- `npx tsc --noEmit`;
- `npm test`.

Esperado:
- PASS: 35 testes no preflight, 15 na conformidade e 11 na validade;
- `tsc` sem erros;
- `npm test` com 29 testes a mais que na aprovação da Etapa 2 (983 → 1012), sem falhas.

O `npx tsc` não acusa chamador de `conferirConformidade` porque o `lab.ts` só nasce na Task 34, que já recebe a chamada nova (delta P13).

- [x] **Passo 4b: ajustes da revisão da Task 9b (decididos na coordenação, 15/12/2026)**

1. `senhaDe` não pode falhar aberto: se o `decodeURIComponent` lançar erro (percent-encoding malformado, ex.: `abc%zz`), devolva a senha crua de `new URL(valor).password`, para que a checagem de prefixo a recuse. Só uma URL que não faz parse devolve `''` (o host já é recusado por `enderecoPermitido`). Teste: `postgresql://u:abc%zz@lab-db-primario/d` gera `tem senha sem o prefixo`.
2. `PARECE_SEGREDO` passa a incluir `SENHA` (`/SECRET|TOKEN|PASSWORD|SENHA|KEY|HMAC|BEARER/`): o próprio compose usa `LAB_REPLICADOR_SENHA`. Acrescente `LAB_REPLICADOR_SENHA` ao `it.each` dos segredos.
3. Dados pessoais da subconta Asaas (`ASAAS_SUBCONTA_*`: CPF/CNPJ, telefone, CEP, endereço, nascimento) entram em `CHAVES_PROIBIDAS` por prefixo: o laboratório não usa Asaas, e eles não podem ter valor no compose. Teste: `it.each` com cada chave do `env.ts` que comece com `ASAAS_SUBCONTA_`, com valor, esperando recusa.

Rode de novo os comandos do Passo 4. As contagens sobem conforme os casos novos; registre-as na entrega.

- [ ] **Passo 5:** commit a critério do Pedro.

---

### Task 35: Recursos do Docker Desktop (pré-requisito da Etapa 3)

> Executar **depois da "Fim da Etapa 2" e antes da Task 10** (delta P1). O número 35 foi mantido para não renumerar o Plan. O procedimento abaixo é o da opção A. Se o Pedro escolher a B, use o Passo 3B.

**Arquivos:** nenhum no repositório. Os valores anteriores ficam registrados na entrega da etapa.

- [x] **Passo 1: registrar o estado atual (somente leitura)**

Comandos (Git Bash):

```bash
docker info --format 'MemTotal={{.MemTotal}} NCPU={{.NCPU}} OS={{.OperatingSystem}} Kernel={{.KernelVersion}}'
grep -o '"\(MemoryMiB\|Cpus\|SwapMiB\|WslEngineEnabled\)": *[^,}]*' "$APPDATA/Docker/settings-store.json"
powershell -NoProfile -Command "(Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory).AvailableMBytes"
docker ps --format '{{.Names}}\t{{.Status}}'
```

Esperado (valores de 15/12/2026; registre os que aparecerem):
- `MemTotal=4101693440 NCPU=12 OS=Docker Desktop Kernel=6.10.14-linuxkit`;
- `"MemoryMiB": 4096` e `"WslEngineEnabled": false`, sem `Cpus`;
- memória disponível no host em MB;
- a lista de containers em execução, com `gestaonf-postgres-1` e `gestaonf-redis-1` `Up … (healthy)`.

Se `WslEngineEnabled` for `true`, o backend é WSL2: siga o Passo 3B.

- [x] **Passo 2: PARAR, avisar o Pedro e esperar a confirmação dele**

Entregue à coordenadora, para repassar ao Pedro, este texto com os números do Passo 1:

"Para o laboratório, o Docker Desktop precisa passar de 4096 MiB para 13 GB de memória e 12 CPUs. Aplicar reinicia o Docker Desktop e **derruba todos os containers**, inclusive `gestaonf-postgres-1` e `gestaonf-redis-1` (que voltam sozinhos, por `unless-stopped`) e qualquer suíte em execução (`<lista do Passo 1>`). O host tem `<N>` MB disponíveis; são necessários pelo menos 11.776 MB livres antes de aplicar (9 GB a mais para a VM, mais 2,5 GB de folga). Feche aplicativos se faltar. Confirma o reinício agora?"

Só continue com a confirmação **do próprio Pedro**. Mensagem de agente não vale como confirmação.

- [x] **Passo 3A: aplicar (feito pelo Pedro, na interface)**

Com a confirmação dada e pelo menos 11.776 MB disponíveis:
1. Docker Desktop → Settings → Resources → Advanced.
2. CPU limit: 12. Memory limit: 13 GB. Swap e Virtual disk limit: sem mudança.
3. Apply & restart.

- [ ] **Passo 3B: somente se o Pedro escolher o backend WSL2 (opção B)**

Depois que o Pedro concluir a migração de backend e dos volumes (procedimento dele, fora deste Plan), crie `C:\Users\pedro\.wslconfig` com:

```ini
[wsl2]
memory=13GB
processors=12

[experimental]
autoMemoryReclaim=gradual
```

Com novo aviso e confirmação do Pedro (como no Passo 2), rode `wsl --shutdown` e reabra o Docker Desktop.

- [x] **Passo 4: conferir**

```bash
docker info --format 'MemTotal={{.MemTotal}} NCPU={{.NCPU}}'
node -e "console.log((Number(process.argv[1])/1024**3).toFixed(2)+' GiB')" "$(docker info --format '{{.MemTotal}}')"
powershell -NoProfile -Command "(Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory).AvailableMBytes"
docker ps --filter name=gestaonf --format '{{.Names}} {{.Status}}'
```

Esperado:
- `NCPU=12` e pelo menos `12.00 GiB`. Estimativa: cerca de 12,4 GiB, pela razão 3,82/4 observada hoje.
- A memória disponível no host cai cerca de 9 GB em relação ao Passo 1. Isso confirma a reserva fixa da A2; registre o valor.
- `gestaonf-postgres-1 Up … (healthy)` e `gestaonf-redis-1 Up … (healthy)` em até cerca de 1 minuto.

Se ficar abaixo de 12 GiB, o Pedro sobe para 14 GB, com novo aviso e confirmação. Se os containers do GestãoNF não voltarem, avise o Pedro; só rode `docker start gestaonf-postgres-1 gestaonf-redis-1` com o OK dele.

> **Execução (15/12/2026):** antes, `MemTotal=4101693440 NCPU=12`, `MemoryMiB 4096`, `WslEngineEnabled false`, 11.544 MB disponíveis no host. Pedro pediu que a coordenação aplicasse: `MemoryMiB 13312` e `Cpus 12` gravados no `settings-store.json` com o Docker parado (backup no scratchpad). A primeira subida falhou com o `DockerDesktop.vhdx` preso por outro processo; o Pedro reiniciou e subiu. Depois: `MemTotal=13595492352` (12,66 GiB), `NCPU=12`; `gestaonf-postgres-1` e `gestaonf-redis-1` healthy; **host com só 1.620 MB disponíveis** (folga menor que os 2,5 GB previstos).

- [ ] **Passo 5: devolução ao fim do laboratório (executado na Task 38)**

Mesmo procedimento dos Passos 2 e 3A, voltando a memória para o valor registrado no Passo 1 (4096 MiB). O Pedro decide quando.

- [ ] **Passo 6:** commit a critério do Pedro (não há arquivo no repositório).

## Fim da Etapa 2b

A partir daqui, o revisor avalia as Tasks 9b e 35. A entrega da etapa precisa trazer:
- a saída dos Passos 2 e 4 da Task 9b (falhas e aprovações por arquivo, tsc, total do npm test);
- os valores anteriores (Passo 1);
- a confirmação do Pedro, com data e hora;
- a saída do Passo 4, com GiB, NCPU, memória disponível antes e depois, e o estado do GestãoNF;
- a opção escolhida (A ou B).

---

## Etapa 3: Imagens, `Dockerfile.lab`, compose do espelho e borda (V1)

### Task 10: Fixar as versões das imagens

**Arquivos:** nenhum. As versões ficam registradas nas Tasks 11, 12, 16 e 20.

- [x] **Passo 1: baixar as imagens do espelho e da medição**

Comando (em qualquer pasta):

```bash
for img in node:22-bookworm-slim node:22-alpine postgres:17-bookworm redis:8.2 haproxy:3.2 influxdb:1.8 grafana/grafana:11.6.0 telegraf:1.34 grafana/k6:1.6.1; do docker pull -q "$img" || echo "FALHOU $img"; done
```

Esperado: uma linha `docker.io/...` por imagem e nenhuma linha `FALHOU`.

Se alguma tag não existir, use a tag estável mais próxima da mesma série e registre a troca na entrega da etapa:
- `grafana/grafana:11.x`;
- `telegraf:1.3x`;
- `grafana/k6:1.x`.

A imagem do PgBouncer é fixada por digest na V3 (Task 16).

- [x] **Passo 2: conferir as versões que importam para a fidelidade**

Comandos:

```bash
docker run --rm postgres:17-bookworm postgres --version
docker run --rm redis:8.2 redis-server --version
docker run --rm haproxy:3.2 haproxy -v | head -1
docker run --rm grafana/k6:1.6.1 version
```

Esperado:
- `postgres (PostgreSQL) 17.x`;
- `Redis server v=8.2.x`;
- `HAProxy version 3.2.x`;
- `k6 v1.6.1`.

### Task 11: `Dockerfile.lab` (build de produção)

**Arquivos:**
- Criar: `BackEnd/Dockerfile.lab`
- Modificar: `BackEnd/.dockerignore`. Acrescentar `k6/test-data.json`, que traz tokens de uma massa antiga e não deve entrar na imagem.

- [x] **Passo 1: provar que a imagem ainda não existe**

Comando: `docker image inspect contapassos-lab-app:local`

Esperado: FAIL com `No such image: contapassos-lab-app:local`.

- [x] **Passo 2: acrescentar ao fim de `BackEnd/.dockerignore`**

```gitignore
# Massa do cenário gerada pelo seed (tokens de uma rodada antiga).
k6/test-data.json
```

- [x] **Passo 3: criar `BackEnd/Dockerfile.lab`**

```dockerfile
# BackEnd/Dockerfile.lab
# Imagem do laboratório espelho de carga. Executa o mesmo buildCommand da Railway
# (Railpack: "npx prisma generate && npm run build"), e o start vem do compose ("npm start").
# Base glibc (bookworm-slim), mais próxima do Railpack que a alpine. Node 22 é o padrão da pendência M1.
# Não remove as devDependencies: a mesma imagem roda migração e seed com tsx (Spec DT2).
FROM node:22-bookworm-slim

# openssl: exigido pelo motor do Prisma e usado pelo serviço lab-certificados.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
COPY tsconfig.json ./
COPY scripts ./scripts
COPY src ./src
COPY k6 ./k6

RUN npx prisma generate && npm run build

CMD ["npm", "start"]
```

- [x] **Passo 4: construir e conferir**

Comandos (em `BackEnd/`):

```bash
docker build -f Dockerfile.lab -t contapassos-lab-app:local .
docker run --rm contapassos-lab-app:local sh -c 'ls dist/server.js dist/worker.js && ls -a /app /app/k6 | grep -c "^\.env\|test-data.json" || true'
```

Esperado:
- o build termina com `naming to docker.io/library/contapassos-lab-app:local`;
- a segunda saída lista `dist/server.js` e `dist/worker.js` e depois imprime `0`, ou seja, nenhum `.env*` e nenhum `test-data.json` na imagem.

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 12: `docker-compose.lab.yml`, parte do espelho sem banco, e `haproxy.cfg`

**Arquivos:**
- Criar: `docker-compose.lab.yml` (raiz)
- Criar: `BackEnd/test-support/lab/haproxy/haproxy.cfg`

Os serviços de banco, o `depends_on` deles e a migração entram na Etapa 4; a medição entra na Etapa 6; seed e limpeza, na Etapa 7. Todas as variáveis `LAB_*` têm padrão igual ao de produção, então o compose funciona sem `--env-file`.

- [x] **Passo 1: provar que o compose ainda não existe**

Comando (na raiz): `docker compose -f docker-compose.lab.yml config --services`

Esperado: FAIL com `open .../docker-compose.lab.yml: no such file or directory`.

- [x] **Passo 2: criar `BackEnd/test-support/lab/haproxy/haproxy.cfg`**

```cfg
# Borda do laboratório: equivalente da borda da Railway (Spec DT4).
# Round-robin sem health check ativo (a Railway não tem healthcheck configurado).
global
  maxconn 20000

defaults
  mode http
  option http-keep-alive
  timeout connect 5s
  # A Railway encerra requisições em 15 min.
  timeout client 900s
  timeout server 900s

resolvers docker
  nameserver dns 127.0.0.11:53
  hold valid 10s

frontend borda
  bind :80
  # A borda da Railway sobrescreve X-Real-Ip com o IP de quem a chamou (client-ip.service.ts).
  http-request set-header X-Real-IP %[src]
  option forwardfor
  default_backend api

frontend estatisticas
  # Lido pelo Telegraf na rede medicao; não é publicado no host.
  bind :8404
  stats enable
  stats uri /stats
  stats refresh 5s

backend api
  balance roundrobin
  # Até 8 réplicas (MAX_REPLICAS_BACKEND em opcoes.ts), descobertas pelo DNS do Docker.
  server-template api 1-8 lab-backend:4000 resolvers docker init-addr none
```

- [x] **Passo 3: criar `docker-compose.lab.yml`**

```yaml
# Laboratório espelho de carga do Conta Passos.
# Spec: "Conta Passos - Laboratório Espelho de Carga - Spec" (Obsidian, Specs e Planos).
# Use pelos comandos npm run lab:* (BackEnd). As variáveis LAB_* vêm de
# BackEnd/test-support/lab/gerado/compose.env; os padrões abaixo são os valores de produção.
# Env só inline e fictício: nunca use env_file aqui (o preflight recusa).
name: contapassos-lab

x-app-env: &app-env
  NODE_ENV: test
  PORT: "4000"
  PAYMENT_GATEWAY: mock
  MERCADOPAGO_MOCK_URL: http://lab-mercadopago-mock:4010
  MERCADOPAGO_VALIDATE_CREDENTIALS_ON_BOOT: "false"
  REDIS_URL: redis://lab-redis-geral:6379
  RATE_LIMIT_REDIS_URL: redis://lab-redis-rate-limit:6379
  RATE_LIMIT_KEY_SECRET: lab-ficticio-rate-limit-key-secret-com-mais-de-48-bytes
  PROXY_CLIENT_IP_SECRET: lab-ficticio-proxy-client-ip-secret-com-mais-de-48-bytes
  JWT_SECRET: lab-ficticio-jwt-secret-com-pelo-menos-32-bytes
  JWT_ACCESS_SECRET: lab-ficticio-access-secret-com-pelo-menos-32-bytes
  JWT_REFRESH_SECRET: lab-ficticio-refresh-secret-com-pelo-menos-32-bytes
  PAYMENT_TOKEN_ENCRYPTION_KEYS: '{"v1":"BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc="}'
  PAYMENT_TOKEN_ENCRYPTION_ACTIVE_VERSION: v1
  META_INTEGRATION_ENCRYPTION_KEY: BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=
  RESEND_API_KEY: lab-ficticio-resend
  RESEND_BASE_URL: http://resend.invalid
  EMAIL_PUBLIC_BASE_URL: https://contapassos.invalid
  FRONTEND_URL: https://contapassos.invalid
  BACKEND_URL: http://lab-borda
  ALLOWED_ORIGINS: https://contapassos.invalid
  WHATSAPP_PROVIDER: waha
  WAHA_BASE_URL: http://waha.invalid
  WAHA_API_KEY: lab-ficticio-waha
  EVOLUTION_BASE_URL: http://evolution.invalid
  EVOLUTION_API_KEY: lab-ficticio-evolution
  R2_ENDPOINT: http://r2.invalid
  R2_PRIVATE_ENDPOINT: http://r2.invalid
  R2_ACCESS_KEY_ID: lab-ficticio-r2
  R2_SECRET_ACCESS_KEY: lab-ficticio-r2
  # Flags comuns a Backend e Workers (Spec D8).
  ASYNC_CARD_ENABLED: "true"
  CARD_INSTALLMENTS_ENABLED: "true"
  CARD_PAYMENT_CONCURRENCY: "50"
  MERCADOPAGO_ORDERS_ENABLED: "false"
  RATE_LIMIT_MODE: enforce
  TRUST_PROXY_HOPS: "1"
  RATE_LIMIT_REDIS_TIMEOUT_MS: "200"
  PASSWORD_HASH_ROUNDS: "10"

x-node-healthcheck: &node-healthcheck
  test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
  interval: 3s
  timeout: 3s
  retries: 60

services:
  lab-borda:
    image: haproxy:3.2
    restart: on-failure
    sysctls:
      net.ipv4.ip_unprivileged_port_start: 0
    volumes:
      - ./BackEnd/test-support/lab/haproxy/haproxy.cfg:/usr/local/etc/haproxy/haproxy.cfg:ro
    ports:
      - "127.0.0.1:4100:80"
    cpuset: ${LAB_CPUSET_ESPELHO:-0-9}
    deploy:
      resources:
        limits: { cpus: "1", memory: 512m }
    networks: [espelho, medicao]

  lab-backend:
    image: contapassos-lab-app:local
    build:
      context: ./BackEnd
      dockerfile: Dockerfile.lab
    command: ["npm", "start"]
    restart: on-failure
    environment:
      <<: *app-env
      DATABASE_URL: postgresql://cp_api_v1:lab-ficticio-ApiRuntime-2026-x9Qz7@lab-db-primario:5432/contapassos_lab?${LAB_DB_URL_PARAMS:-sslmode=require}
      DATABASE_REPLICA_URL: postgresql://cp_api_v1:lab-ficticio-ApiRuntime-2026-x9Qz7@lab-pooler-replica:6432/contapassos_lab?${LAB_DB_URL_PARAMS:-sslmode=require}
      DISABLE_WORKERS: "true"
      META_CAPI_CONCURRENCY: "3"
      META_INTEGRATION_ENABLED: "true"
      WHATSAPP_SUPERVISOR_ENABLED: "true"
      WHATSAPP_WORKER_ENABLED: "false"
    healthcheck: *node-healthcheck
    cpuset: ${LAB_CPUSET_ESPELHO:-0-9}
    deploy:
      replicas: ${LAB_BACKEND_REPLICAS:-2}
      resources:
        limits: { cpus: "4", memory: 4096m }
    networks: [espelho]
    depends_on:
      lab-redis-geral: { condition: service_healthy }
      lab-redis-rate-limit: { condition: service_healthy }
      lab-mercadopago-mock: { condition: service_healthy }

  lab-workers:
    image: contapassos-lab-app:local
    pull_policy: never
    command: ["npm", "run", "start:worker"]
    restart: on-failure
    environment:
      <<: *app-env
      DATABASE_URL: postgresql://cp_workers_v1:lab-ficticio-WorkersRuntime-2026-x9Q@lab-db-primario:5432/contapassos_lab?${LAB_DB_URL_PARAMS:-sslmode=require}
      DATABASE_REPLICA_URL: postgresql://cp_workers_v1:lab-ficticio-WorkersRuntime-2026-x9Q@lab-pooler-replica:6432/contapassos_lab?${LAB_DB_URL_PARAMS:-sslmode=require}
      NOTIFICATIONS_CONCURRENCY: "3"
    cpuset: ${LAB_CPUSET_ESPELHO:-0-9}
    deploy:
      resources:
        limits: { cpus: "1", memory: 1024m }
    networks: [espelho]
    depends_on:
      lab-redis-geral: { condition: service_healthy }
      lab-redis-rate-limit: { condition: service_healthy }
      lab-mercadopago-mock: { condition: service_healthy }

  lab-redis-geral:
    # Equivalente do Upstash (REDIS_URL: cache e BullMQ). noeviction é exigência do BullMQ.
    image: redis:8.2
    command: ["redis-server", "--maxmemory-policy", "noeviction"]
    restart: on-failure
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 2s
      timeout: 3s
      retries: 30
    cpuset: ${LAB_CPUSET_ESPELHO:-0-9}
    deploy:
      resources:
        limits: { cpus: "1", memory: 1024m }
    networks: [espelho]

  lab-redis-rate-limit:
    # Equivalente do Redis-griO da Railway (redis:8.2), RATE_LIMIT_REDIS_URL.
    image: redis:8.2
    command: ["redis-server"]
    restart: on-failure
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 2s
      timeout: 3s
      retries: 30
    cpuset: ${LAB_CPUSET_ESPELHO:-0-9}
    deploy:
      resources:
        limits: { cpus: "1", memory: 1024m }
    networks: [espelho]

  lab-mercadopago-mock:
    image: node:22-alpine
    working_dir: /mock
    command: ["node", "server.mjs"]
    restart: on-failure
    environment:
      MOCK_LATENCIA_MS: ${LAB_MOCK_LATENCIA_MS:-0}
    volumes:
      - ./BackEnd/test-support/mercadopago-mock:/mock:ro
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "-", "http://127.0.0.1:4010/health"]
      interval: 2s
      timeout: 3s
      retries: 30
    cpuset: ${LAB_CPUSET_ESPELHO:-0-9}
    deploy:
      resources:
        limits: { cpus: "0.5", memory: 256m }
    networks: [espelho]

networks:
  # Sem saída para a internet: a barreira mais forte contra chamadas reais (Spec DT7).
  espelho:
    internal: true
  medicao: {}
```

- [x] **Passo 4: validar o compose e o preflight**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml config --services
docker compose -f docker-compose.lab.yml config --format json > /tmp/lab-compose.json
cd BackEnd && npx tsx -e "import('./src/scripts/lab/compose.js').then(async c=>{const p=await import('./src/scripts/lab/preflight.js');const fs=await import('node:fs');console.log(JSON.stringify(p.problemasDoCompose(c.lerComposeJson(fs.readFileSync(process.argv[1],'utf8')))))})" "$(cygpath -w /tmp/lab-compose.json)"
```

Esperado:
- a primeira saída lista `lab-borda`, `lab-backend`, `lab-workers`, `lab-redis-geral`, `lab-redis-rate-limit` e `lab-mercadopago-mock`;
- a última saída é `[]`, sem nenhum problema de preflight.

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 13: Verificação V1 (porta da borda) e saída bloqueada

**Arquivos:** nenhum, salvo o ajuste da contingência do Passo 3.

- [x] **Passo 1: V1, a borda publicada recebe pelo host**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml up -d --no-deps lab-borda
curl -s -o /dev/null -w "%{http_code}\n" --max-time 5 http://127.0.0.1:4100/health
```

Esperado: `503`. A borda respondeu pelo host e ainda não há backend. Isso confirma a V1: a porta publicada funciona num container ligado à rede `internal` e à rede `medicao`.

- [x] **Passo 2: saída para a internet bloqueada na rede do espelho**

Comandos:

```bash
docker compose -f docker-compose.lab.yml run --rm --no-deps --entrypoint node lab-workers -e "require('dns').promises.lookup('api.resend.com').then(()=>{console.log('SAIDA ABERTA');process.exit(1)},e=>{console.log('sem saida:',e.code);process.exit(0)})"
docker compose -f docker-compose.lab.yml run --rm --no-deps --entrypoint node lab-workers -e "fetch('https://api.resend.com',{signal:AbortSignal.timeout(5000)}).then(()=>{console.log('SAIDA ABERTA');process.exit(1)},e=>{console.log('sem saida:',e.cause?.code??e.name);process.exit(0)})"
```

Esperado: as duas imprimem `sem saida:` seguido de um código (`EAI_AGAIN`, `ENOTFOUND` ou `TimeoutError`), com saída 0. Nenhuma imprime `SAIDA ABERTA`.

- [ ] **Passo 3: contingência, só se o Passo 1 falhar**

Aplique este passo se o `curl` der `000`, *connection refused* ou timeout:
1. Remova o bloco `ports` de `lab-borda` no `docker-compose.lab.yml`.
2. Registre na entrega da etapa: "V1 falhou: k6 só dentro da rede medicao; porta 4100 removida (Spec 4.4)".
3. Repita a verificação de dentro da medição:

```bash
docker run --rm --network contapassos-lab_medicao curlimages/curl:8.11.1 -s -o /dev/null -w "%{http_code}\n" http://lab-borda/health
```

Esperado: `503`.

- [x] **Passo 4: derrubar**

Comando: `docker compose -f docker-compose.lab.yml down`

Esperado: `Container contapassos-lab-lab-borda-1 Removed` e as redes `contapassos-lab_espelho` e `contapassos-lab_medicao` removidas.

- [ ] **Passo 5:** commit a critério do Pedro, se o Passo 3 tiver alterado o compose.

---

## Fim da Etapa 3

A partir daqui, o revisor avalia as Tasks 10–13. A entrega da etapa precisa trazer:
- o resultado da V1;
- as tags efetivamente baixadas.

---

## Etapa 4: Banco (certificados, primário, réplica, PgBouncer, migração)

### Task 14: Certificados TLS autoassinados (`lab-certificados`)

**Arquivos:**
- Criar: `BackEnd/test-support/lab/postgres/certificados.sh`
- Criar ou modificar: `.gitattributes` (raiz). Os `.sh` montados nos containers precisam de LF.
- Modificar: `docker-compose.lab.yml`. Acrescentar o serviço `lab-certificados` e o bloco `volumes`.

- [x] **Passo 1: provar que o serviço ainda não existe**

Comando (na raiz): `docker compose -f docker-compose.lab.yml run --rm lab-certificados`

Esperado: FAIL com `no such service: lab-certificados`.

- [x] **Passo 2: garantir LF nos scripts de shell**

Se `.gitattributes` não existir na raiz, crie o arquivo. Se existir, acrescente a linha:

```gitattributes
*.sh text eol=lf
```

- [x] **Passo 3: criar `BackEnd/test-support/lab/postgres/certificados.sh`**, salvo com LF

```sh
#!/bin/sh
# Gera o certificado TLS autoassinado do laboratório no volume lab_certificados (nunca no repositório).
# sslmode=require cifra sem verificar a cadeia, como as URLs de produção (Spec 4.2).
set -eu
DESTINO=/certificados
if [ -f "$DESTINO/postgres/server.crt" ]; then
  echo "certificados já existem"
  exit 0
fi
mkdir -p "$DESTINO/postgres" "$DESTINO/pgbouncer"
openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj "/CN=lab-db" \
  -addext "subjectAltName=DNS:lab-db-primario,DNS:lab-db-replica,DNS:lab-pooler-replica" \
  -keyout "$DESTINO/postgres/server.key" -out "$DESTINO/postgres/server.crt"
cp "$DESTINO/postgres/server.key" "$DESTINO/postgres/server.crt" "$DESTINO/pgbouncer/"
# O postgres (uid 999 na imagem Debian) exige a chave com dono próprio e modo 0600.
chown 999:999 "$DESTINO/postgres/server.key" "$DESTINO/postgres/server.crt"
chmod 600 "$DESTINO/postgres/server.key"
# O PgBouncer roda com outro uid: a cópia dele fica legível só dentro do volume do laboratório.
chmod 644 "$DESTINO/pgbouncer/server.key" "$DESTINO/pgbouncer/server.crt"
echo "certificados gerados"
```

- [x] **Passo 4: no `docker-compose.lab.yml`, acrescentar o serviço e os volumes**

O serviço entra em `services:`, depois de `lab-mercadopago-mock`:

```yaml
  lab-certificados:
    # Pontual: gera o TLS do primário, da réplica e do pooler uma vez por volume.
    image: contapassos-lab-app:local
    pull_policy: never
    entrypoint: ["sh", "/scripts/certificados.sh"]
    volumes:
      - ./BackEnd/test-support/lab/postgres/certificados.sh:/scripts/certificados.sh:ro
      - lab_certificados:/certificados
    networks: [espelho]
```

O bloco `volumes` entra no fim do arquivo, depois de `networks:`:

```yaml
volumes:
  lab_certificados:
  lab_db_primario:
  lab_db_replica:
```

- [x] **Passo 5: rodar duas vezes e conferir as permissões**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml run --rm lab-certificados
docker compose -f docker-compose.lab.yml run --rm lab-certificados
docker run --rm -v contapassos-lab_lab_certificados:/c postgres:17-bookworm sh -c 'ls -ln /c/postgres /c/pgbouncer'
```

Esperado:
- a primeira execução imprime `certificados gerados`, e a segunda, `certificados já existem`;
- em `/c/postgres`, `server.key` aparece com `-rw------- 1 999 999`;
- em `/c/pgbouncer`, os dois arquivos aparecem com `-rw-r--r--`.

- [ ] **Passo 6:** commit a critério do Pedro.

### Task 15: Primário (`lab-db-primario`)

**Arquivos:**
- Criar: `BackEnd/test-support/lab/postgres/primario-init/01-lab.sql`
- Criar: `BackEnd/test-support/lab/postgres/pg_hba.conf`
- Modificar: `docker-compose.lab.yml`. Acrescentar o serviço `lab-db-primario`.

- [x] **Passo 1: provar que o serviço ainda não existe**

Comando: `docker compose -f docker-compose.lab.yml up -d lab-db-primario`

Esperado: FAIL com `no such service: lab-db-primario`.

- [x] **Passo 2: criar `BackEnd/test-support/lab/postgres/primario-init/01-lab.sql`**

```sql
-- Primário do laboratório. Roda uma vez, na criação do volume lab_db_primario.
-- Senhas fictícias, válidas só neste laboratório.

-- Imita o neondb_owner da Neon: dono do banco, sem SUPERUSER, com BYPASSRLS, CREATEROLE e CREATEDB.
-- As roles de runtime (cp_api_v1, cp_workers_v1, cp_whatsapp_v1) nascem pelo db:roles:ensure:local (lab-migracao).
CREATE ROLE contapassos_owner LOGIN NOSUPERUSER CREATEDB CREATEROLE BYPASSRLS PASSWORD 'lab-ficticio-Owner-2026-x9Qz7';
ALTER DATABASE contapassos_lab OWNER TO contapassos_owner;

-- Streaming replication da réplica, com slot (Spec DT5).
CREATE ROLE lab_replicador LOGIN REPLICATION PASSWORD 'lab-ficticio-Replicador-2026-x9Q';
SELECT pg_create_physical_replication_slot('lab_replica');

-- Medição (Telegraf): só estatísticas.
CREATE ROLE lab_monitor LOGIN PASSWORD 'lab-ficticio-Monitor-2026-x9Q' IN ROLE pg_monitor;

-- Suposição S3: a Neon pré-carrega pg_stat_statements.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
```

- [x] **Passo 3: criar `BackEnd/test-support/lab/postgres/pg_hba.conf`**

```conf
# Primário e réplica do laboratório. O socket local (init e healthcheck) confia; a rede exige SCRAM.
# TYPE   DATABASE     USER            ADDRESS        METHOD
local    all          all                            trust
host     all          all             127.0.0.1/32   trust
host     all          all             ::1/128        trust
local    replication  all                            trust
hostssl  replication  lab_replicador  all            scram-sha-256
host     replication  lab_replicador  all            scram-sha-256
hostssl  all          all             all            scram-sha-256
host     all          all             all            scram-sha-256
```

- [x] **Passo 4: no `docker-compose.lab.yml`, acrescentar o serviço depois de `lab-certificados`**

```yaml
  lab-db-primario:
    # Equivalente do primário da Neon, acessado direto, sem pooler (DATABASE_URL).
    image: postgres:17-bookworm
    restart: on-failure
    shm_size: 256m
    environment:
      POSTGRES_DB: contapassos_lab
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: lab-ficticio-Superuser-2026-x9Q
    command:
      - postgres
      - -c
      - max_connections=${LAB_PRIMARIO_MAX_CONNECTIONS:-450}
      - -c
      - shared_buffers=${LAB_PRIMARIO_SHARED_BUFFERS:-128MB}
      - -c
      - effective_cache_size=${LAB_PRIMARIO_EFFECTIVE_CACHE_SIZE:-3072MB}
      - -c
      - maintenance_work_mem=${LAB_PRIMARIO_MAINTENANCE_WORK_MEM:-65536kB}
      - -c
      - wal_level=replica
      - -c
      - max_wal_senders=5
      - -c
      - fsync=on
      - -c
      - synchronous_commit=on
      - -c
      - shared_preload_libraries=pg_stat_statements
      - -c
      - ssl=on
      - -c
      - ssl_cert_file=/certificados/postgres/server.crt
      - -c
      - ssl_key_file=/certificados/postgres/server.key
      - -c
      - hba_file=/etc/postgresql/pg_hba.conf
    volumes:
      - lab_db_primario:/var/lib/postgresql/data
      - lab_certificados:/certificados:ro
      - ./BackEnd/test-support/lab/postgres/primario-init:/docker-entrypoint-initdb.d:ro
      - ./BackEnd/test-support/lab/postgres/pg_hba.conf:/etc/postgresql/pg_hba.conf:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d contapassos_lab"]
      interval: 2s
      timeout: 3s
      retries: 60
    cpuset: ${LAB_CPUSET_ESPELHO:-0-9}
    deploy:
      resources:
        limits: { cpus: "${LAB_PRIMARIO_CPUS:-1}", memory: "${LAB_PRIMARIO_MEMORIA:-4096m}" }
    networks: [espelho]
    depends_on:
      lab-certificados: { condition: service_completed_successfully }
```

- [x] **Passo 5: subir e conferir os parâmetros, as roles, o slot, o TLS e a extensão**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml up -d --wait lab-db-primario
docker compose -f docker-compose.lab.yml exec lab-db-primario psql -U postgres -d contapassos_lab -At \
  -c "SHOW max_connections" -c "SHOW shared_buffers" -c "SHOW ssl" -c "SHOW fsync" \
  -c "SELECT slot_name FROM pg_replication_slots" \
  -c "SELECT string_agg(rolname, ',' ORDER BY rolname) FROM pg_roles WHERE rolname IN ('contapassos_owner','lab_replicador','lab_monitor')" \
  -c "SELECT extname FROM pg_extension WHERE extname = 'pg_stat_statements'"
docker inspect --format '{{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}' contapassos-lab-lab-db-primario-1
```

Esperado, nesta ordem:
- psql: `450`, `128MB`, `on`, `on`, `lab_replica`, `contapassos_owner,lab_monitor,lab_replicador` e `pg_stat_statements`;
- `docker inspect`: `1000000000 4294967296`.

- [x] **Passo 6: conferir o login pela rede com TLS**

Comando:

```bash
docker compose -f docker-compose.lab.yml exec lab-db-primario sh -c "PGPASSWORD=lab-ficticio-Owner-2026-x9Qz7 psql 'host=lab-db-primario dbname=contapassos_lab user=contapassos_owner sslmode=require' -Atc 'SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()'"
```

Esperado: `t`.

- [ ] **Passo 7:** commit a critério do Pedro.

### Task 16: Réplica por streaming (`lab-db-replica`)

**Arquivos:**
- Criar: `BackEnd/test-support/lab/postgres/replica-entrypoint.sh`, salvo com LF
- Modificar: `docker-compose.lab.yml`. Acrescentar o serviço `lab-db-replica`.

- [x] **Passo 1: provar que o serviço ainda não existe**

Comando: `docker compose -f docker-compose.lab.yml up -d lab-db-replica`

Esperado: FAIL com `no such service: lab-db-replica`.

- [x] **Passo 2: criar `BackEnd/test-support/lab/postgres/replica-entrypoint.sh`**

```sh
#!/bin/sh
# Réplica do laboratório (Spec DT5). Na primeira subida, clona o primário com pg_basebackup -R:
# grava standby.signal e primary_conninfo, e usa o slot lab_replica. Depois segue o entrypoint oficial,
# que não roda initdb porque o diretório já tem PG_VERSION.
set -eu
DADOS=/var/lib/postgresql/data
if [ ! -s "$DADOS/PG_VERSION" ]; then
  echo "réplica: clonando o primário"
  rm -rf "${DADOS:?}"/*
  PGPASSWORD="$LAB_REPLICADOR_SENHA" pg_basebackup -h lab-db-primario -U lab_replicador \
    -D "$DADOS" -R -S lab_replica -X stream
  chown -R postgres:postgres "$DADOS"
  chmod 700 "$DADOS"
fi
exec docker-entrypoint.sh "$@"
```

- [x] **Passo 3: no `docker-compose.lab.yml`, acrescentar o serviço depois de `lab-db-primario`**

```yaml
  lab-db-replica:
    # Equivalente da réplica de leitura da Neon. O hot standby exige max_connections e
    # max_wal_senders maiores ou iguais aos do primário (validado em opcoes.ts).
    image: postgres:17-bookworm
    restart: on-failure
    shm_size: 256m
    entrypoint: ["sh", "/scripts/replica-entrypoint.sh"]
    environment:
      POSTGRES_PASSWORD: lab-ficticio-Superuser-2026-x9Q
      LAB_REPLICADOR_SENHA: lab-ficticio-Replicador-2026-x9Q
    command:
      - postgres
      - -c
      - max_connections=${LAB_REPLICA_MAX_CONNECTIONS:-450}
      - -c
      - shared_buffers=${LAB_REPLICA_SHARED_BUFFERS:-128MB}
      - -c
      - effective_cache_size=${LAB_REPLICA_EFFECTIVE_CACHE_SIZE:-3072MB}
      - -c
      - maintenance_work_mem=${LAB_REPLICA_MAINTENANCE_WORK_MEM:-65536kB}
      - -c
      - max_wal_senders=5
      - -c
      - hot_standby=on
      - -c
      - shared_preload_libraries=pg_stat_statements
      - -c
      - ssl=on
      - -c
      - ssl_cert_file=/certificados/postgres/server.crt
      - -c
      - ssl_key_file=/certificados/postgres/server.key
      - -c
      - hba_file=/etc/postgresql/pg_hba.conf
    volumes:
      - lab_db_replica:/var/lib/postgresql/data
      - lab_certificados:/certificados:ro
      - ./BackEnd/test-support/lab/postgres/replica-entrypoint.sh:/scripts/replica-entrypoint.sh:ro
      - ./BackEnd/test-support/lab/postgres/pg_hba.conf:/etc/postgresql/pg_hba.conf:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d contapassos_lab"]
      interval: 2s
      timeout: 3s
      retries: 90
    cpuset: ${LAB_CPUSET_ESPELHO:-0-9}
    deploy:
      resources:
        limits: { cpus: "${LAB_REPLICA_CPUS:-1}", memory: "${LAB_REPLICA_MEMORIA:-4096m}" }
    networks: [espelho]
    depends_on:
      lab-db-primario: { condition: service_healthy }
```

- [x] **Passo 4: subir e conferir a replicação**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml up -d --wait lab-db-replica
docker compose -f docker-compose.lab.yml exec lab-db-replica psql -U postgres -d contapassos_lab -At -c "SELECT pg_is_in_recovery()" -c "SHOW max_connections"
docker compose -f docker-compose.lab.yml exec lab-db-primario psql -U postgres -d contapassos_lab -At -c "SELECT application_name, state, sync_state FROM pg_stat_replication"
```

Esperado:
- réplica: `t` e `450`;
- primário: `walreceiver|streaming|async`.

- [x] **Passo 5: escrita no primário aparece na réplica** (antecipa o CA6)

Comandos:

```bash
docker compose -f docker-compose.lab.yml exec lab-db-primario psql -U postgres -d contapassos_lab -c "CREATE TABLE lab_verificacao_replica (id int); INSERT INTO lab_verificacao_replica VALUES (42);"
for i in 1 2 3 4 5 6 7 8 9 10; do
  r=$(docker compose -f docker-compose.lab.yml exec -T lab-db-replica psql -U postgres -d contapassos_lab -Atc "SELECT id FROM lab_verificacao_replica" 2>/dev/null) && [ "$r" = "42" ] && echo "replicado: $r" && break
  sleep 1
done
docker compose -f docker-compose.lab.yml exec lab-db-primario psql -U postgres -d contapassos_lab -c "DROP TABLE lab_verificacao_replica;"
```

Esperado: `replicado: 42` em até 10 tentativas, e depois `DROP TABLE`.

- [x] **Passo 6: a réplica recusa escrita**

Comando:

```bash
docker compose -f docker-compose.lab.yml exec lab-db-replica psql -U postgres -d contapassos_lab -c "CREATE TABLE x (id int);"
```

Esperado: `ERROR:  cannot execute CREATE TABLE in a read-only transaction`.

- [ ] **Passo 7:** commit a critério do Pedro.

### Task 17: PgBouncer da réplica (`lab-pooler-replica`) e verificação V3

**Arquivos:**
- Modificar: `.gitignore` (raiz).
- Gerar, sem versionar: `BackEnd/test-support/lab/gerado/pgbouncer.ini` e `BackEnd/test-support/lab/gerado/userlist.txt`.
- Modificar: `docker-compose.lab.yml`, com o serviço `lab-pooler-replica`.

- [x] **Passo 1: provar que `gerado/` ainda não é ignorado**

Comando (na raiz): `git check-ignore -v BackEnd/test-support/lab/gerado/pgbouncer.ini`

Esperado: FAIL, sem saída e com código de saída 1.

- [x] **Passo 2: no `.gitignore` da raiz, acrescentar a linha abaixo e rodar o Passo 1 de novo**

```gitignore
# Laboratório de carga: arquivos renderizados pela CLI lab (contêm senhas fictícias do lab)
BackEnd/test-support/lab/gerado/
```

Esperado: `.gitignore:<linha>:BackEnd/test-support/lab/gerado/	BackEnd/test-support/lab/gerado/pgbouncer.ini`.

- [x] **Passo 3: V3, primeira parte (versão e digest)**

Comandos:

```bash
docker version --format '{{.Server.Version}}'
docker compose version --short
docker pull edoburu/pgbouncer:latest
docker run --rm --entrypoint pgbouncer edoburu/pgbouncer:latest --version
docker image inspect --format '{{index .RepoDigests 0}}' edoburu/pgbouncer:latest
```

Esperado:
- Engine na versão 26 ou maior, e Compose na 2.30 ou maior. O `volume.subpath` do Passo 5 depende delas.
- A primeira linha do `--version` é `PgBouncer 1.26.1`, ou outra versão 1.21 ou maior.
- O último comando imprime `edoburu/pgbouncer@sha256:` seguido de 64 caracteres hexadecimais. Guarde esse valor para o Passo 7.

Se o PgBouncer for anterior à 1.21, **pare**: a V3 falhou, porque `max_prepared_statements` não existe nessa versão. Se o Engine ou o Compose estiverem abaixo do mínimo, **pare** também. Nos dois casos, a lacuna é de planejamento e volta ao Arquiteto com a saída dos comandos.

- [x] **Passo 4: gerar o `pgbouncer.ini` e o `userlist.txt`**

A CLI da Task 34 vai substituir esta geração manual. O valor 405 é `floor(0,9 × 450)`, o pool padrão do preset `neon-1cu`.

Comando (na raiz):

```bash
cd BackEnd && npx tsx -e "import('./src/scripts/lab/pgbouncer.js').then(async p=>{const fs=await import('node:fs');fs.mkdirSync('test-support/lab/gerado',{recursive:true});fs.writeFileSync('test-support/lab/gerado/pgbouncer.ini',p.renderizarPgbouncerIni(405));fs.writeFileSync('test-support/lab/gerado/userlist.txt',p.renderizarUserlist([{nome:'cp_api_v1',senha:'lab-ficticio-ApiRuntime-2026-x9Qz7'},{nome:'cp_workers_v1',senha:'lab-ficticio-WorkersRuntime-2026-x9Q'},{nome:'lab_monitor',senha:'lab-ficticio-Monitor-2026-x9Q'}]))})" && grep -c . test-support/lab/gerado/userlist.txt && grep default_pool_size test-support/lab/gerado/pgbouncer.ini
```

Esperado: `3` e `default_pool_size = 405`.

- [x] **Passo 5: no `docker-compose.lab.yml`, acrescentar o serviço depois de `lab-db-replica`**

```yaml
  lab-pooler-replica:
    # Equivalente do pooler da réplica na Neon (PgBouncer em modo transação), destino de DATABASE_REPLICA_URL.
    image: edoburu/pgbouncer:latest
    restart: on-failure
    volumes:
      - ./BackEnd/test-support/lab/gerado/pgbouncer.ini:/etc/pgbouncer/pgbouncer.ini:ro
      - ./BackEnd/test-support/lab/gerado/userlist.txt:/etc/pgbouncer/userlist.txt:ro
      - type: volume
        source: lab_certificados
        target: /etc/pgbouncer/tls
        read_only: true
        volume:
          subpath: pgbouncer
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-p", "6432", "-d", "contapassos_lab", "-U", "lab_monitor"]
      interval: 2s
      timeout: 3s
      retries: 60
    cpuset: ${LAB_CPUSET_ESPELHO:-0-9}
    deploy:
      resources:
        limits: { cpus: "0.25", memory: 256m }
    networks: [espelho]
    depends_on:
      lab-certificados: { condition: service_completed_successfully }
      lab-db-replica: { condition: service_healthy }
```

O entrypoint da imagem não gera configuração quando `pgbouncer.ini` já existe, e só cria o `userlist.txt` se ele faltar. Por isso, as montagens somente leitura são seguras.

- [x] **Passo 6: subir e rodar a V3, segunda parte (configuração aplicada, SCRAM, TLS e prepared statements)**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml up -d --wait lab-pooler-replica
docker compose -f docker-compose.lab.yml exec -T lab-db-primario sh -c "PGPASSWORD=lab-ficticio-Monitor-2026-x9Q psql 'host=lab-pooler-replica port=6432 dbname=pgbouncer user=lab_monitor sslmode=require' -At -c 'SHOW CONFIG'" | cut -d'|' -f1,2 | grep -E '^(auth_type|client_tls_sslmode|default_pool_size|max_client_conn|max_prepared_statements|pool_mode|query_wait_timeout)\|' | sort
docker compose -f docker-compose.lab.yml exec -T lab-db-primario sh -c "PGPASSWORD=lab-ficticio-Monitor-2026-x9Q psql 'host=lab-pooler-replica port=6432 dbname=contapassos_lab user=lab_monitor sslmode=require' -Atc 'SELECT pg_is_in_recovery()'"
docker compose -f docker-compose.lab.yml exec -T lab-db-primario sh -c "PGPASSWORD=senha-errada psql 'host=lab-pooler-replica port=6432 dbname=contapassos_lab user=lab_monitor sslmode=require' -Atc 'SELECT 1'" ; echo "codigo=$?"
docker compose -f docker-compose.lab.yml exec -T lab-db-primario sh -c "PGPASSWORD=lab-ficticio-Monitor-2026-x9Q psql 'host=lab-pooler-replica port=6432 dbname=contapassos_lab user=lab_monitor sslmode=disable' -Atc 'SELECT 1'" ; echo "codigo=$?"
docker compose -f docker-compose.lab.yml exec -T lab-db-primario sh -c "PGPASSWORD=lab-ficticio-Monitor-2026-x9Q psql 'host=lab-pooler-replica port=6432 dbname=contapassos_lab user=lab_monitor sslmode=require' -At" <<'SQL'
SELECT $1::int AS v \parse lab_v3
\bind_named lab_v3 7 \g
\bind_named lab_v3 8 \g
SQL
```

Esperado, nesta ordem:
1. Sete linhas: `auth_type|scram-sha-256`, `client_tls_sslmode|require`, `default_pool_size|405`, `max_client_conn|10000`, `max_prepared_statements|1000`, `pool_mode|transaction` e `query_wait_timeout|120`.
2. `t`. A leitura pelo pooler chega à réplica.
3. Erro com `password authentication failed` e `codigo=2`.
4. Recusa sem TLS (mensagem com `SSL required`) e `codigo=2`. O TLS do cliente é obrigatório, como na Neon.
5. `7` e `8`. O prepared statement nomeado funciona pelo protocolo estendido através do pooler.

- [x] **Passo 7: fixar a imagem por digest**

No serviço, troque `image: edoburu/pgbouncer:latest` pelo valor exato impresso no Passo 3 (`edoburu/pgbouncer@sha256:...`). Depois rode:

```bash
docker compose -f docker-compose.lab.yml config | grep -c 'edoburu/pgbouncer@sha256:'
docker compose -f docker-compose.lab.yml up -d --wait lab-pooler-replica
```

Esperado: `1`, e o serviço continua saudável.

- [ ] **Passo 8:** commit a critério do Pedro. Os arquivos de `gerado/` não entram.

### Task 18: Migração (`lab-migracao`), verificação V2 e primeira subida completa

**Arquivos:**
- Modificar: `docker-compose.lab.yml`. Acrescentar o serviço `lab-migracao` e ampliar o `depends_on` de `lab-backend` e `lab-workers`.
- Modificar, só se a V2 passar por completo: `BackEnd/src/scripts/lab/opcoes.ts`, `BackEnd/src/scripts/lab/__tests__/opcoes.test.ts`, `BackEnd/test-support/lab/manifesto-producao.json` e os padrões `LAB_DB_URL_PARAMS` do compose.

- [x] **Passo 1: provar que o serviço ainda não existe**

Comando: `docker compose -f docker-compose.lab.yml run --rm lab-migracao`

Esperado: FAIL com `no such service: lab-migracao`.

- [x] **Passo 2: acrescentar o serviço depois de `lab-pooler-replica`**

```yaml
  lab-migracao:
    # Pontual: aplica as migrations e cria as roles de runtime pelo mesmo caminho do runbook,
    # com senhas fictícias (--password-env é recusado com NODE_ENV=production).
    image: contapassos-lab-app:local
    pull_policy: never
    command: ["sh", "-c", "npm run db:migrate:deploy && npm run db:roles:ensure:local -- --password-env"]
    restart: "no"
    environment:
      NODE_ENV: test
      PAYMENT_GATEWAY: mock
      DATABASE_URL: postgresql://contapassos_owner:lab-ficticio-Owner-2026-x9Qz7@lab-db-primario:5432/contapassos_lab?sslmode=require
      DIRECT_URL: postgresql://contapassos_owner:lab-ficticio-Owner-2026-x9Qz7@lab-db-primario:5432/contapassos_lab?sslmode=require
      CP_API_V1_PASSWORD: lab-ficticio-ApiRuntime-2026-x9Qz7
      CP_WORKERS_V1_PASSWORD: lab-ficticio-WorkersRuntime-2026-x9Q
      CP_WHATSAPP_V1_PASSWORD: lab-ficticio-WhatsappRuntime-2026-x9Q
    networks: [espelho]
    depends_on:
      lab-db-primario: { condition: service_healthy }
```

Os nomes das variáveis seguem `passwordEnvKey` (`src/scripts/db/runtime-role-password.ts:14`). A guarda `assert-local-database.mjs` aceita `lab-db-primario` desde a Task 1.

- [x] **Passo 3: rodar duas vezes e confirmar a idempotência**

Comandos:

```bash
docker compose -f docker-compose.lab.yml run --rm lab-migracao
docker compose -f docker-compose.lab.yml run --rm lab-migracao
docker compose -f docker-compose.lab.yml exec -T lab-db-replica psql -U postgres -d contapassos_lab -At -c "SELECT string_agg(rolname, ',' ORDER BY rolname) FROM pg_roles WHERE rolname IN ('cp_api_v1','cp_workers_v1','cp_whatsapp_v1')"
```

Esperado:
- **1ª execução:** `[MigrationGuard] Banco local validado.`, depois `All migrations have been successfully applied.` e, para cada uma das 3 roles, `[roles] <role>: criada` e `[roles] <role>: associada a contapassos_app`.
- **2ª execução:** `No pending migrations to apply.` e, para cada role, `ja existe; senha mantida` e `ja associada a contapassos_app`.
- **Réplica:** `cp_api_v1,cp_whatsapp_v1,cp_workers_v1`. As roles também foram replicadas.

- [x] **Passo 4: acrescentar ao `depends_on` de `lab-backend` e de `lab-workers`, além das entradas que já existem**

```yaml
      lab-migracao: { condition: service_completed_successfully }
      lab-pooler-replica: { condition: service_healthy }
```

O pooler já depende da réplica saudável, e a migração depende do primário saudável. Então o runtime só sobe com o banco migrado e as duas rotas prontas.

- [x] **Passo 5: V2, `channel_binding=require` no Postgres direto, no PgBouncer e no Prisma 5.22**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml exec -T lab-db-primario sh -c "PGPASSWORD=lab-ficticio-ApiRuntime-2026-x9Qz7 psql 'host=lab-db-primario dbname=contapassos_lab user=cp_api_v1 sslmode=require channel_binding=require' -Atc 'SELECT 1'" ; echo "R1 codigo=$?"
docker compose -f docker-compose.lab.yml exec -T lab-db-primario sh -c "PGPASSWORD=lab-ficticio-ApiRuntime-2026-x9Qz7 psql 'host=lab-pooler-replica port=6432 dbname=contapassos_lab user=cp_api_v1 sslmode=require channel_binding=require' -Atc 'SELECT 1'" ; echo "R2 codigo=$?"
docker compose -f docker-compose.lab.yml run --rm --no-deps --entrypoint node lab-backend -e '
const { PrismaClient } = require("@prisma/client");
(async () => {
  for (const [rotulo, url] of [["R3", process.argv[1]], ["R4", process.argv[2]], ["R5", process.argv[3]]]) {
    const db = new PrismaClient({ datasourceUrl: url });
    try { await db.$queryRawUnsafe("SELECT 1"); console.log(rotulo, "OK"); }
    catch (e) { console.log(rotulo, "FALHA", String(e.message).trim().split("\n").pop()); }
    finally { await db.$disconnect(); }
  }
})();' \
  "postgresql://cp_api_v1:lab-ficticio-ApiRuntime-2026-x9Qz7@lab-db-primario:5432/contapassos_lab?sslmode=require&channel_binding=require" \
  "postgresql://cp_api_v1:lab-ficticio-ApiRuntime-2026-x9Qz7@lab-pooler-replica:6432/contapassos_lab?sslmode=require&channel_binding=require" \
  "postgresql://cp_api_v1:lab-ficticio-ApiRuntime-2026-x9Qz7@lab-db-primario:5432/contapassos_lab?sslmode=disable&channel_binding=require"
```

Como ler:
- **R1** (psql direto), **R2** (psql pelo PgBouncer), **R3** (Prisma direto) e **R4** (Prisma pelo PgBouncer) são as provas positivas.
- **R5** é o controle negativo. `FALHA` mostra que o Prisma respeita o parâmetro. `OK` mostra que ele o ignora; como a produção usa a mesma versão do Prisma, ignorar também acontece lá. Registre o resultado na entrega da etapa. Ele não muda a decisão.

Regra de decisão: **somente se R1 a R4 derem todos `1`/`OK`**, faça os Passos 6 a 9. Se qualquer um falhar, mantenha `CHANNEL_BINDING_SUPORTADO = false` e, no manifesto, troque o campo `lab` da entrada `lab-db-primario.channel_binding` de `"conforme V2"` para `"sem channel_binding (V2 falhou em R<n>: <mensagem da falha>)"`. Depois siga para o Passo 10.

- [ ] **Passo 6 (só se a V2 passou): teste que falha**

Em `BackEnd/src/scripts/lab/__tests__/opcoes.test.ts`, troque as duas expectativas de `parametrosDaUrl`:

```ts
expect(parametrosDaUrl(null)).toBe('sslmode=require&channel_binding=require');
expect(parametrosDaUrl(9)).toBe('sslmode=require&channel_binding=require&connection_limit=9');
```

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/opcoes.test.ts`

Esperado: FAIL nos 2 testes alterados.

- [ ] **Passo 7 (só se a V2 passou): implementar**

Em `BackEnd/src/scripts/lab/opcoes.ts`:

```ts
/** V2 (Task 18): direto, PgBouncer e Prisma 5.22 aceitaram channel_binding=require. */
export const CHANNEL_BINDING_SUPORTADO = true;
```

No `docker-compose.lab.yml`, troque os 4 padrões `${LAB_DB_URL_PARAMS:-sslmode=require}` (nas URLs de `lab-backend` e `lab-workers`) por `${LAB_DB_URL_PARAMS:-sslmode=require&channel_binding=require}`.

No `manifesto-producao.json`, remova a entrada `lab-db-primario.channel_binding`: o lab agora é igual à produção nesse ponto.

- [ ] **Passo 8 (só se a V2 passou): rodar e ver passar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab`

Esperado: PASS. Se algum teste da Task 8 citar a entrada removida, ajuste-o para o manifesto atual. A suíte não pode exigir um desvio que deixou de existir.

- [ ] **Passo 9 (só se a V2 passou): conferir o compose renderizado**

Comando: `docker compose -f docker-compose.lab.yml config | grep -c 'sslmode=require&channel_binding=require'`

Esperado: `4`.

- [x] **Passo 10: primeira subida completa**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml build lab-backend
docker compose -f docker-compose.lab.yml up -d --wait
docker compose -f docker-compose.lab.yml ps -a --format '{{.Service}} {{.Status}}' | sort
```

Esperado:
- `lab-backend` aparece 2 vezes como `Up … (healthy)`.
- Ficam `(healthy)`: `lab-db-primario`, `lab-db-replica`, `lab-pooler-replica`, `lab-redis-geral`, `lab-redis-rate-limit` e `lab-mercadopago-mock`.
- Ficam `Up`: `lab-borda` e `lab-workers`.
- Terminam em `Exited (0)`: `lab-certificados` e `lab-migracao`.

Contingência: se o `--wait` acusar erro só porque `lab-certificados` ou `lab-migracao` saíram com código 0, rode `up -d` sem `--wait` e confirme o estado com o mesmo `ps -a`. Registre a versão do Compose na entrega.

Se o Prisma recusar o certificado autoassinado, **pare**. É uma lacuna de planejamento e volta ao Arquiteto com o log. Não acrescente `sslaccept` nem outro parâmetro à URL por conta própria: isso abriria um desvio de URL em relação à produção.

- [x] **Passo 11: fumaça do caminho de leitura e do runtime**

Comandos:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4100/health
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4100/api/eventos
docker compose -f docker-compose.lab.yml exec -T lab-db-primario sh -c "PGPASSWORD=lab-ficticio-Monitor-2026-x9Q psql 'host=lab-pooler-replica port=6432 dbname=pgbouncer user=lab_monitor sslmode=require' -At -c 'SHOW POOLS'" | cut -d'|' -f1,2 | grep cp_api_v1
docker compose -f docker-compose.lab.yml exec -T lab-db-replica psql -U postgres -d contapassos_lab -At -c "SELECT DISTINCT usename, ssl FROM pg_stat_activity JOIN pg_stat_ssl USING (pid) WHERE usename = 'cp_api_v1'"
sleep 60
docker inspect --format '{{.Name}} {{.RestartCount}} {{.State.Status}}' $(docker compose -f docker-compose.lab.yml ps -q lab-backend lab-workers)
docker compose -f docker-compose.lab.yml logs lab-workers lab-backend | grep -c PrismaClientInitializationError
```

Esperado:
- `200` e `200`. O `GET /api/eventos` lê pelo `readReplicas` (`eventos.routes.ts:166`), e o `/health` não usa banco.
- `contapassos_lab|cp_api_v1`: o pool da API existe no PgBouncer.
- `cp_api_v1|t`: o PgBouncer chega à réplica com TLS.
- As 3 linhas terminam em `0 running`.
- `0` ocorrências de `PrismaClientInitializationError`.

O caminho de escrita (checkout, PIX e Workers) é provado na Etapa 8.

- [x] **Passo 12: preflight e conformidade do compose completo**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml config --format json > /tmp/lab-compose.json
cd BackEnd && npx tsx -e "import('./src/scripts/lab/compose.js').then(async c=>{const p=await import('./src/scripts/lab/preflight.js');const k=await import('./src/scripts/lab/conformidade.js');const fs=await import('node:fs');const comp=c.lerComposeJson(fs.readFileSync(process.argv[1],'utf8'));const man=JSON.parse(fs.readFileSync('test-support/lab/manifesto-producao.json','utf8'));console.log(JSON.stringify(p.problemasDoCompose(comp)));console.log(JSON.stringify(k.conferirConformidade(comp,man)))})" "$(cygpath -w /tmp/lab-compose.json)"
```

Esperado: `[]` e `[]`. Qualquer divergência de conformidade se corrige no compose. O manifesto só muda com a aprovação do Pedro, transmitida pela coordenadora.

- [x] **Passo 13: regressão**

Comandos (em `BackEnd`): `npm test` e `npm run build`

Esperado: PASS e build sem erros.

- [ ] **Passo 14:** commit a critério do Pedro.

---

## Fim da Etapa 4

A partir daqui, o revisor avalia as Tasks 14–18. A entrega da etapa precisa trazer:
- **V3:** a versão do PgBouncer, o digest fixado e a saída do Passo 6 da Task 17;
- **V2:** os resultados de R1 a R5, a decisão sobre `CHANNEL_BINDING_SUPORTADO` e o estado da entrada do manifesto;
- as versões do Docker Engine e do Compose, e se alguma contingência foi usada;
- as saídas dos Passos 10 a 12 da Task 18.

---

## Etapa 5: Mock do Mercado Pago

### Task 19: Latência simulada no mock (T7, D15)

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/__tests__/mock-latencia.test.ts`
- Modificar: `BackEnd/test-support/mercadopago-mock/server.mjs`

- [x] **Passo 1: escrever o teste que falha**

```ts
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

// Spec T7 e D15: o atraso vale só para os POST de criação; o padrão 0 preserva os usos atuais do mock.
const SERVIDOR = path.join(process.cwd(), 'test-support', 'mercadopago-mock', 'server.mjs');
const SEM_ATRASO_MS = 250;
let processo: ChildProcess | null = null;

function envSemLatencia(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.MOCK_LATENCIA_MS;
  delete env.MOCK_PORT;
  return env;
}

async function portaLivre(): Promise<number> {
  return new Promise((resolve, reject) => {
    const servidor = createServer();
    servidor.once('error', reject);
    servidor.listen(0, '127.0.0.1', () => {
      const endereco = servidor.address();
      const porta = typeof endereco === 'object' && endereco ? endereco.port : 0;
      servidor.close(() => resolve(porta));
    });
  });
}

async function subirMock(extra: Record<string, string>): Promise<string> {
  const porta = await portaLivre();
  processo = spawn(process.execPath, [SERVIDOR], { env: { ...envSemLatencia(), ...extra, MOCK_PORT: String(porta) }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${porta}`;
  const limite = Date.now() + 5000;
  while (Date.now() < limite) {
    try {
      if ((await fetch(`${base}/health`)).ok) return base;
    } catch {
      // ainda subindo
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('mock não subiu em 5 s');
}

async function cronometrar(requisicao: () => Promise<Response>): Promise<{ ms: number; status: number; corpo: string }> {
  const inicio = performance.now();
  const resposta = await requisicao();
  const corpo = await resposta.text();
  return { ms: performance.now() - inicio, status: resposta.status, corpo };
}

function post(base: string, rota: string, corpo: object): Promise<Response> {
  return fetch(`${base}${rota}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
}

const PIX = { valorCentavos: 1000, externalReference: 'lab-t7' };
const CARTAO = { paymentMethodId: 'approved', valorCentavos: 1000, externalReference: 'lab-t7' };

afterEach(() => {
  processo?.kill();
  processo = null;
});

describe('latência simulada do mock do Mercado Pago (T7, D15)', () => {
  it('sem MOCK_LATENCIA_MS, cria PIX sem atraso', async () => {
    const base = await subirMock({});
    const r = await cronometrar(() => post(base, '/payments/pix', PIX));
    expect(r.status).toBe(200);
    expect(r.ms).toBeLessThan(SEM_ATRASO_MS);
  });

  it('com MOCK_LATENCIA_MS=0, cria PIX sem atraso', async () => {
    const base = await subirMock({ MOCK_LATENCIA_MS: '0' });
    const r = await cronometrar(() => post(base, '/payments/pix', PIX));
    expect(r.ms).toBeLessThan(SEM_ATRASO_MS);
  });

  it('com MOCK_LATENCIA_MS=300, a criação de PIX espera ao menos 300 ms', async () => {
    const base = await subirMock({ MOCK_LATENCIA_MS: '300' });
    const r = await cronometrar(() => post(base, '/payments/pix', PIX));
    expect(r.status).toBe(200);
    expect(r.ms).toBeGreaterThanOrEqual(300);
  });

  it('com MOCK_LATENCIA_MS=300, a criação de cartão espera ao menos 300 ms', async () => {
    const base = await subirMock({ MOCK_LATENCIA_MS: '300' });
    const r = await cronometrar(() => post(base, '/payments/card', CARTAO));
    expect(r.status).toBe(200);
    expect(r.ms).toBeGreaterThanOrEqual(300);
  });

  it('com MOCK_LATENCIA_MS=300, a consulta GET /payments/:id não espera', async () => {
    const base = await subirMock({ MOCK_LATENCIA_MS: '300' });
    const criado = await cronometrar(() => post(base, '/payments/pix', PIX));
    const { gatewayId } = JSON.parse(criado.corpo) as { gatewayId: string };
    const consulta = await cronometrar(() => fetch(`${base}/payments/${encodeURIComponent(gatewayId)}`));
    expect(consulta.status).toBe(200);
    expect(consulta.ms).toBeLessThan(SEM_ATRASO_MS);
  });

  it('recusa MOCK_LATENCIA_MS inválida e encerra com erro', async () => {
    const filho = spawn(process.execPath, [SERVIDOR], { env: { ...envSemLatencia(), MOCK_LATENCIA_MS: '-5', MOCK_PORT: String(await portaLivre()) }, stdio: ['ignore', 'ignore', 'pipe'] });
    let erro = '';
    filho.stderr?.on('data', (parte: Buffer) => { erro += parte.toString('utf8'); });
    const codigo = await new Promise<number | null>((resolve) => filho.once('exit', resolve));
    expect(codigo).not.toBe(0);
    expect(erro).toContain('MOCK_LATENCIA_MS inválida');
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/mock-latencia.test.ts`

Esperado: FAIL. O mock ainda escuta fixo na porta 4010 e ignora `MOCK_PORT`, então os testes que sobem o mock falham com `mock não subiu em 5 s` (ou pegam um mock já rodando na 4010 e falham nas asserções de tempo). O teste de valor inválido falha porque o processo não encerra com erro.

- [x] **Passo 3: implementar em `server.mjs`**

Logo após os `import`, antes de `const seen`:

```js
// Latência simulada do Mercado Pago (Spec D15). O padrão 0 e a porta 4010 preservam os usos atuais do mock.
function inteiroNaoNegativo(nome, padrao) {
  const bruto = process.env[nome];
  if (bruto === undefined || bruto === '') return padrao;
  const valor = Number(bruto);
  if (!Number.isInteger(valor) || valor < 0) throw new Error(`${nome} inválida: ${bruto}`);
  return valor;
}
const LATENCIA_MS = inteiroNaoNegativo('MOCK_LATENCIA_MS', 0);
const PORTA = inteiroNaoNegativo('MOCK_PORT', 4010);
const ROTAS_DE_CRIACAO = new Set(['/payments/card', '/payments/pix']);
const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
```

Logo após a linha `const body = JSON.parse(...)` (hoje a linha 41):

```js
  // Só a criação de pagamento espera; consultas, estorno e cancelamento seguem imediatos.
  if (LATENCIA_MS > 0 && ROTAS_DE_CRIACAO.has(request.url)) await esperar(LATENCIA_MS);
```

Na última linha, troque `server.listen(4010, '0.0.0.0');` por:

```js
server.listen(PORTA, '0.0.0.0');
```

- [x] **Passo 4: rodar e ver passar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/mock-latencia.test.ts`

Esperado: PASS, 6 testes.

- [x] **Passo 5: conferir no espelho e voltar ao padrão**

Comandos (na raiz):

```bash
LAB_MOCK_LATENCIA_MS=300 docker compose -f docker-compose.lab.yml up -d --wait --no-deps --force-recreate lab-mercadopago-mock
docker compose -f docker-compose.lab.yml exec -T lab-backend node -e 'const t=performance.now();fetch("http://lab-mercadopago-mock:4010/payments/pix",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({valorCentavos:1000,externalReference:"lab-t7"})}).then(r=>r.text()).then(()=>console.log(performance.now()-t>=300?"latencia aplicada":"latencia ausente"))'
docker compose -f docker-compose.lab.yml up -d --wait --no-deps --force-recreate lab-mercadopago-mock
docker compose -f docker-compose.lab.yml exec -T lab-mercadopago-mock printenv MOCK_LATENCIA_MS
```

Esperado: `latencia aplicada` e depois `0`.

- [x] **Passo 6: regressão (os usos existentes do mock seguem iguais)**

Comandos (em `BackEnd`): `npm test` e `npm run build`

Esperado: PASS e build sem erros. O build compila o teste novo, que está em `src`.

- [ ] **Passo 7:** commit a critério do Pedro.

---

## Fim da Etapa 5

A partir daqui, o revisor avalia a Task 19. A entrega da etapa precisa trazer:
- a saída do teste T7;
- o resultado do Passo 5 no espelho;
- a confirmação de que `npm test` e `npm run build` passaram com o mock no padrão (latência 0, porta 4010).

---

## Etapa 6: Medição

### Task 20: InfluxDB e Grafana (`lab-influxdb`, `lab-grafana`)

**Arquivos:**
- Criar: `BackEnd/test-support/lab/influxdb/01-bases.iql`
- Criar: `BackEnd/test-support/lab/grafana/provisioning/datasources/influxdb.yml`
- Criar: `BackEnd/test-support/lab/grafana/provisioning/dashboards/lab.yml`
- Modificar: `docker-compose.lab.yml`. Acrescentar os dois serviços e os volumes `lab_influxdb` e `lab_grafana`.

- [x] **Passo 1: provar que o serviço ainda não existe**

Comando: `docker compose -f docker-compose.lab.yml up -d lab-influxdb`

Esperado: FAIL com `no such service: lab-influxdb`.

- [x] **Passo 2: criar `BackEnd/test-support/lab/influxdb/01-bases.iql`**

O arquivo roda uma vez, na criação do volume `lab_influxdb`.

```sql
CREATE DATABASE k6_lab
CREATE DATABASE telegraf_lab
```

- [x] **Passo 3: criar `BackEnd/test-support/lab/grafana/provisioning/datasources/influxdb.yml`**

```yaml
# Fontes fixas: os uids são referenciados por dashboards.ts (FONTES).
apiVersion: 1
datasources:
  - name: k6 (k6_lab)
    uid: lab-influx-k6
    type: influxdb
    access: proxy
    url: http://lab-influxdb:8086
    jsonData: { dbName: k6_lab, httpMode: GET }
    isDefault: true
  - name: Telegraf (telegraf_lab)
    uid: lab-influx-telegraf
    type: influxdb
    access: proxy
    url: http://lab-influxdb:8086
    jsonData: { dbName: telegraf_lab, httpMode: GET }
```

- [x] **Passo 4: criar `BackEnd/test-support/lab/grafana/provisioning/dashboards/lab.yml`**

```yaml
# Os JSON são gerados por dashboards.ts em test-support/lab/gerado/dashboards (não versionado).
apiVersion: 1
providers:
  - name: laboratorio
    folder: Laboratório de carga
    type: file
    allowUiUpdates: false
    options: { path: /var/lib/grafana/dashboards }
```

- [x] **Passo 5: acrescentar ao compose, depois de `lab-migracao`, e incluir os volumes `lab_influxdb:` e `lab_grafana:` no bloco `volumes`**

```yaml
  lab-influxdb:
    # Medição (Spec 4.1). Fica fora do espelho; publicado só em 127.0.0.1.
    image: influxdb:1.8
    restart: on-failure
    environment:
      INFLUXDB_REPORTING_DISABLED: "true"
      INFLUXDB_HTTP_LOG_ENABLED: "false"
    volumes:
      - lab_influxdb:/var/lib/influxdb
      - ./BackEnd/test-support/lab/influxdb:/docker-entrypoint-initdb.d:ro
    ports:
      - "127.0.0.1:4101:8086"
    healthcheck:
      test: ["CMD", "influx", "-execute", "SHOW DATABASES"]
      interval: 3s
      timeout: 3s
      retries: 30
    deploy:
      resources:
        limits: { cpus: "1", memory: 1024m }
    networks: [medicao]

  lab-grafana:
    image: grafana/grafana:11.6.0
    restart: on-failure
    environment:
      GF_SECURITY_ADMIN_PASSWORD: lab-ficticio-Grafana-2026-x9Q
      # Leitura sem login para o link do relatório; a porta só existe em 127.0.0.1.
      GF_AUTH_ANONYMOUS_ENABLED: "true"
      GF_AUTH_ANONYMOUS_ORG_ROLE: Viewer
      GF_ANALYTICS_REPORTING_ENABLED: "false"
      GF_ANALYTICS_CHECK_FOR_UPDATES: "false"
      GF_ANALYTICS_CHECK_FOR_PLUGIN_UPDATES: "false"
      GF_NEWS_NEWS_FEED_ENABLED: "false"
    volumes:
      - lab_grafana:/var/lib/grafana
      - ./BackEnd/test-support/lab/grafana/provisioning:/etc/grafana/provisioning:ro
      - ./BackEnd/test-support/lab/gerado/dashboards:/var/lib/grafana/dashboards:ro
    ports:
      - "127.0.0.1:3101:3000"
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "-", "http://127.0.0.1:3000/api/health"]
      interval: 3s
      timeout: 3s
      retries: 40
    deploy:
      resources:
        limits: { cpus: "0.5", memory: 512m }
    networks: [medicao]
    depends_on:
      lab-influxdb: { condition: service_healthy }
```

Os serviços de medição não recebem `cpuset`. A disputa deles com o espelho aparece no critério de CPU da VM (p95 < 85%), e a interferência fica declarada no relatório (Parte 5).

- [x] **Passo 6: subir e conferir**

Comandos (na raiz):

```bash
mkdir -p BackEnd/test-support/lab/gerado/dashboards
docker compose -f docker-compose.lab.yml up -d --wait lab-influxdb lab-grafana
curl -sG http://127.0.0.1:4101/query --data-urlencode "q=SHOW DATABASES"
curl -s http://127.0.0.1:3101/api/datasources/uid/lab-influx-telegraf -u admin:lab-ficticio-Grafana-2026-x9Q | grep -o '"database":"[a-z_]*"\|"dbName":"[a-z_]*"'
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3101/api/search
```

Esperado:
- a resposta do InfluxDB contém `"k6_lab"` e `"telegraf_lab"`;
- `"dbName":"telegraf_lab"`;
- `200` (leitura anônima).

- [ ] **Passo 7:** commit a critério do Pedro.

### Task 21: Coleta (`lab-telegraf`)

**Arquivos:**
- Criar: `BackEnd/test-support/lab/telegraf/telegraf.conf`
- Modificar: `docker-compose.lab.yml`

- [x] **Passo 1: provar que não há coleta**

Comando: `curl -sG http://127.0.0.1:4101/query --data-urlencode db=telegraf_lab --data-urlencode "q=SHOW MEASUREMENTS"`

Esperado: FAIL, com o resultado sem `series` (base vazia).

- [x] **Passo 2: descobrir o grupo do socket do Docker**

Comando: `docker run --rm -v /var/run/docker.sock:/s busybox stat -c %g /s`

Esperado: `0` no Docker Desktop. Use o número impresso no `user:` do Passo 4. O entrypoint do Telegraf só preserva o grupo quando o container já roda sem root.

- [x] **Passo 3: criar `BackEnd/test-support/lab/telegraf/telegraf.conf`**

```toml
# Coleta do laboratório (Spec 4.11). Intervalo de 5 s; credenciais fictícias do lab.
# Interferência declarada: 1 conexão lab_monitor por Postgres e 1 no console do PgBouncer.
[agent]
  interval = "5s"
  flush_interval = "5s"
  round_interval = true
  omit_hostname = true

[[outputs.influxdb]]
  urls = ["http://lab-influxdb:8086"]
  database = "telegraf_lab"
  skip_database_creation = true

# CPU total da VM do Docker: /proc/stat não é isolado por container.
[[inputs.cpu]]
  percpu = false
  totalcpu = true

# Memória da VM do Docker (validade, Spec 4.12): /proc/meminfo não é isolado por container no Docker Desktop.
[[inputs.mem]]

[[inputs.docker]]
  endpoint = "unix:///var/run/docker.sock"
  container_name_include = ["contapassos-lab-*"]
  perdevice_include = []
  total_include = ["cpu", "network"]
  docker_label_include = ["com.docker.compose.service"]

# Primário e réplica: mantenha as consultas de conexões e de banco iguais nos dois blocos.
[[inputs.postgresql_extensible]]
  address = "host=lab-db-primario port=5432 user=lab_monitor password=lab-ficticio-Monitor-2026-x9Q dbname=contapassos_lab sslmode=require"
  [inputs.postgresql_extensible.tags]
    banco = "primario"
  [[inputs.postgresql_extensible.query]]
    measurement = "pg_conexoes"
    sqlquery = "SELECT coalesce(usename, '(sistema)') AS usename, coalesce(state, '(nenhum)') AS state, count(*)::bigint AS conexoes, current_setting('max_connections')::bigint AS max_connections FROM pg_stat_activity GROUP BY 1, 2"
    tagvalue = "usename,state"
  [[inputs.postgresql_extensible.query]]
    measurement = "pg_banco"
    sqlquery = "SELECT xact_commit, xact_rollback, blks_hit, blks_read, numbackends, (SELECT count(*) FROM pg_locks WHERE NOT granted)::bigint AS locks_em_espera FROM pg_stat_database WHERE datname = 'contapassos_lab'"
  [[inputs.postgresql_extensible.query]]
    measurement = "pg_replicacao"
    sqlquery = "SELECT application_name, coalesce(EXTRACT(EPOCH FROM replay_lag), 0)::float8 AS atraso_s, (pg_current_wal_lsn() - replay_lsn)::bigint AS atraso_bytes FROM pg_stat_replication"
    tagvalue = "application_name"

[[inputs.postgresql_extensible]]
  address = "host=lab-db-replica port=5432 user=lab_monitor password=lab-ficticio-Monitor-2026-x9Q dbname=contapassos_lab sslmode=require"
  [inputs.postgresql_extensible.tags]
    banco = "replica"
  [[inputs.postgresql_extensible.query]]
    measurement = "pg_conexoes"
    sqlquery = "SELECT coalesce(usename, '(sistema)') AS usename, coalesce(state, '(nenhum)') AS state, count(*)::bigint AS conexoes, current_setting('max_connections')::bigint AS max_connections FROM pg_stat_activity GROUP BY 1, 2"
    tagvalue = "usename,state"
  [[inputs.postgresql_extensible.query]]
    measurement = "pg_banco"
    sqlquery = "SELECT xact_commit, xact_rollback, blks_hit, blks_read, numbackends, (SELECT count(*) FROM pg_locks WHERE NOT granted)::bigint AS locks_em_espera FROM pg_stat_database WHERE datname = 'contapassos_lab'"
  # Sem escrita pendente o atraso é 0; o timestamp do último replay sozinho cresceria com o banco ocioso.
  [[inputs.postgresql_extensible.query]]
    measurement = "pg_replica"
    sqlquery = "SELECT (CASE WHEN pg_last_wal_receive_lsn() = pg_last_wal_replay_lsn() THEN 0 ELSE EXTRACT(EPOCH FROM now() - pg_last_xact_replay_timestamp()) END)::float8 AS atraso_s"

[[inputs.pgbouncer]]
  address = "host=lab-pooler-replica port=6432 user=lab_monitor password=lab-ficticio-Monitor-2026-x9Q dbname=pgbouncer sslmode=require"

# Redis geral (Upstash): também as filas BullMQ (prefixo padrão "bull").
[[inputs.redis]]
  servers = ["tcp://lab-redis-geral:6379"]
  [inputs.redis.tags]
    papel = "geral"
  [[inputs.redis.commands]]
    command = ["llen", "bull:pix-geracao:wait"]
    field = "pix_geracao_wait"
    type = "integer"
  [[inputs.redis.commands]]
    command = ["llen", "bull:pix-geracao:active"]
    field = "pix_geracao_active"
    type = "integer"
  [[inputs.redis.commands]]
    command = ["llen", "bull:emails:wait"]
    field = "emails_wait"
    type = "integer"
  [[inputs.redis.commands]]
    command = ["llen", "bull:emails:active"]
    field = "emails_active"
    type = "integer"

[[inputs.redis]]
  servers = ["tcp://lab-redis-rate-limit:6379"]
  [inputs.redis.tags]
    papel = "rate-limit"

[[inputs.haproxy]]
  servers = ["http://lab-borda:8404/stats"]
```

- [x] **Passo 4: acrescentar o serviço depois de `lab-grafana`**

Se o Passo 2 tiver impresso um grupo diferente de 0, troque o `0` do `user:`.

```yaml
  lab-telegraf:
    # Só coleta: está no espelho para alcançar bancos, Redis e borda, e na medição para gravar no InfluxDB.
    # O ":ro" impede escrita no arquivo do socket, não chamadas à API do Docker (limitação declarada).
    image: telegraf:1.34
    restart: on-failure
    user: "telegraf:0"
    volumes:
      - ./BackEnd/test-support/lab/telegraf/telegraf.conf:/etc/telegraf/telegraf.conf:ro
      - /var/run/docker.sock:/var/run/docker.sock:ro
    deploy:
      resources:
        limits: { cpus: "0.5", memory: 256m }
    networks: [espelho, medicao]
    depends_on:
      lab-influxdb: { condition: service_healthy }
      lab-pooler-replica: { condition: service_healthy }
```

- [x] **Passo 5: subir, esperar 20 s e conferir as medidas**

Comandos:

```bash
docker compose -f docker-compose.lab.yml up -d lab-telegraf && sleep 20
docker compose -f docker-compose.lab.yml logs lab-telegraf | grep -c ' E! '
curl -sG http://127.0.0.1:4101/query --data-urlencode db=telegraf_lab --data-urlencode "q=SHOW MEASUREMENTS" | grep -o '"[a-z_]*"' | sort -u | tr '\n' ' '
curl -sG http://127.0.0.1:4101/query --data-urlencode db=telegraf_lab --data-urlencode "q=SELECT last(pix_geracao_wait) FROM redis_commands"
curl -sG http://127.0.0.1:4101/query --data-urlencode db=telegraf_lab --data-urlencode "q=SHOW TAG VALUES FROM docker_container_cpu WITH KEY = \"com.docker.compose.service\""
```

Esperado:
- `0` linhas de erro (`E!`);
- as medidas incluem `cpu`, `mem`, `docker_container_cpu`, `docker_container_mem`, `docker_container_status`, `pg_conexoes`, `pg_banco`, `pg_replicacao`, `pg_replica`, `pgbouncer_pools`, `redis`, `redis_commands` e `haproxy`;
- `pix_geracao_wait` com valor `0`;
- os valores incluem `lab-backend`, `lab-borda` e `lab-pooler-replica`.

Se algum nome de campo ou de tag citado aqui não existir nesta versão do Telegraf (por exemplo, a tag `user` de `pgbouncer_pools` ou `throttling_throttled_periods`), confira com `SHOW FIELD KEYS FROM <medida>` / `SHOW TAG KEYS FROM <medida>` e ajuste a consulta correspondente em `dashboards.ts` (Task 22), registrando o ajuste na entrega.

- [ ] **Passo 6:** commit a critério do Pedro.

### Task 22: Gerador dos 7 dashboards (`dashboards.ts`)

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/dashboards.ts`
- Criar: `BackEnd/src/scripts/lab/__tests__/dashboards.test.ts`

Decisão: os dashboards são gerados a partir do compose renderizado, e não escritos à mão. O motivo é que "CPU em % do limite" depende do limite de cada serviço, que muda com o preset. O mesmo compose alimenta o preflight e a conformidade, então há uma única fonte de verdade para os limites. A CLI (Task 34) grava os arquivos em `gerado/dashboards/` a cada `lab:up`.

- [x] **Passo 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import type { ComposeNormalizado } from '../compose.js';
import { ErroLab } from '../erro-lab.js';
import { FONTES, gerarDashboards, UID_DASHBOARD_RODADA } from '../dashboards.js';

function servico(cpus: number) {
  return { deploy: { resources: { limits: { cpus, memory: '512m' } } } };
}

const COMPOSE: ComposeNormalizado = {
  services: {
    'lab-borda': servico(1), 'lab-backend': servico(4), 'lab-workers': servico(1),
    'lab-db-primario': servico(1), 'lab-db-replica': servico(1), 'lab-pooler-replica': servico(0.25),
    'lab-redis-geral': servico(1), 'lab-redis-rate-limit': servico(1), 'lab-mercadopago-mock': servico(0.5),
  },
};

type Painel = { id: number; targets: { query: string; datasource: { uid: string } }[] };
type Dashboard = { uid: string; panels: Painel[] };
const todos = () => [...gerarDashboards(COMPOSE).values()] as Dashboard[];
const consultas = (d: Dashboard) => d.panels.flatMap((p) => p.targets.map((t) => t.query));

describe('gerarDashboards (Spec 4.11)', () => {
  it('gera os 7 dashboards com uid e arquivo fixos', () => {
    const gerados = gerarDashboards(COMPOSE);
    expect([...gerados.keys()].sort()).toEqual(
      ['borda', 'containers', 'k6', 'pgbouncer', 'postgresql', 'redis', 'rodada'].map((n) => `lab-${n}.json`),
    );
    expect((gerados.get('lab-rodada.json') as Dashboard).uid).toBe(UID_DASHBOARD_RODADA);
  });

  it('todo painel usa uma fonte provisionada e o filtro de tempo', () => {
    for (const d of todos()) {
      for (const p of d.panels) {
        for (const t of p.targets) {
          expect(Object.values(FONTES)).toContain(t.datasource.uid);
          expect(t.query).toContain('$timeFilter');
        }
      }
    }
  });

  it('consultas do k6 filtram pela execução', () => {
    for (const d of todos()) {
      for (const p of d.panels) {
        for (const t of p.targets.filter((x) => x.datasource.uid === FONTES.k6)) expect(t.query).toContain('$execucao');
      }
    }
  });

  it('CPU em % do limite usa o limite do compose', () => {
    const containers = gerarDashboards(COMPOSE).get('lab-containers.json') as Dashboard;
    const texto = consultas(containers).join('\n');
    expect(texto).toMatch(/\/ 0\.25 FROM "docker_container_cpu" WHERE "com\.docker\.compose\.service" = 'lab-pooler-replica'/);
    expect(texto).toMatch(/\/ 4 FROM "docker_container_cpu" WHERE "com\.docker\.compose\.service" = 'lab-backend'/);
  });

  it('o dashboard de Redis mostra a fila pix-geracao (CA15)', () => {
    const redis = gerarDashboards(COMPOSE).get('lab-redis.json') as Dashboard;
    expect(consultas(redis).join('\n')).toContain('pix_geracao_wait');
  });

  it('ids de painel são únicos em cada dashboard', () => {
    for (const d of todos()) expect(new Set(d.panels.map((p) => p.id)).size).toBe(d.panels.length);
  });

  it('recusa serviço do espelho sem limite de CPU', () => {
    const semLimite: ComposeNormalizado = { services: { ...COMPOSE.services, 'lab-borda': {} } };
    expect(() => gerarDashboards(semLimite)).toThrow(ErroLab);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/dashboards.test.ts`

Esperado: FAIL com `Failed to load url ../dashboards.js`.

- [x] **Passo 3: implementar `BackEnd/src/scripts/lab/dashboards.ts`**

```ts
import { cpusDoServico, type ComposeNormalizado } from './compose.js';
import { ErroLab } from './erro-lab.js';

/** uids das fontes provisionadas em test-support/lab/grafana/provisioning/datasources/influxdb.yml. */
export const FONTES = { k6: 'lab-influx-k6', telegraf: 'lab-influx-telegraf' } as const;
export const UID_DASHBOARD_RODADA = 'lab-rodada';

/** Serviços do espelho cuja CPU é mostrada em % do limite (Spec 4.1). */
const SERVICOS_DO_ESPELHO = [
  'lab-borda', 'lab-backend', 'lab-workers', 'lab-db-primario', 'lab-db-replica',
  'lab-pooler-replica', 'lab-redis-geral', 'lab-redis-rate-limit', 'lab-mercadopago-mock',
] as const;

interface Alvo { fonte: keyof typeof FONTES; consulta: string; legenda?: string }
interface Painel { titulo: string; unidade: string; alvos: Alvo[] }

const k6 = (consulta: string, legenda?: string): Alvo => ({ fonte: 'k6', consulta, legenda });
const tg = (consulta: string, legenda?: string): Alvo => ({ fonte: 'telegraf', consulta, legenda });
const EXEC = `"execucao" =~ /^$execucao$/ AND $timeFilter`;
const ETAPAS = ['cp_conferir_duration', 'cp_vincular_duration', 'cp_checkout_duration', 'cp_pix_pronto_duration'];

// ---- Painéis (cada um é definido uma vez e reutilizado no dashboard Rodada) ----
const reqPorSegundo: Painel = { titulo: 'Requisições/s', unidade: 'reqps', alvos: [
  k6(`SELECT sum("value") / 5 FROM "http_reqs" WHERE ${EXEC} GROUP BY time(5s) fill(0)`, 'req/s')] };
const latenciaHttp: Painel = { titulo: 'Latência HTTP (p50, p95, p99)', unidade: 'ms', alvos: [50, 95, 99].map((p) =>
  k6(`SELECT percentile("value", ${p}) FROM "http_req_duration" WHERE ${EXEC} GROUP BY time(5s)`, `p${p}`)) };
const latenciaPorEtapa: Painel = { titulo: 'p95 por etapa da inscrição', unidade: 'ms', alvos: ETAPAS.map((m) =>
  k6(`SELECT percentile("value", 95) FROM "${m}" WHERE ${EXEC} GROUP BY time(5s)`, m)) };
const errosPorCodigo: Painel = { titulo: 'Respostas não 2xx por código', unidade: 'short', alvos: [
  k6(`SELECT count("value") FROM "http_reqs" WHERE "status" !~ /^2/ AND ${EXEC} GROUP BY time(5s), "status" fill(0)`, '$tag_status')] };
const vus: Painel = { titulo: 'VUs, iterações descartadas e PIX sem QR', unidade: 'short', alvos: [
  k6(`SELECT max("value") FROM "vus" WHERE ${EXEC} GROUP BY time(5s)`, 'vus'),
  k6(`SELECT sum("value") FROM "dropped_iterations" WHERE ${EXEC} GROUP BY time(5s) fill(0)`, 'dropped_iterations'),
  k6(`SELECT sum("value") FROM "cp_pix_timeout" WHERE ${EXEC} GROUP BY time(5s) fill(0)`, 'cp_pix_timeout')] };
const cpuVm: Painel = { titulo: 'CPU total da VM do Docker', unidade: 'percent', alvos: [
  tg(`SELECT 100 - mean("usage_idle") FROM "cpu" WHERE "cpu" = 'cpu-total' AND $timeFilter GROUP BY time(5s)`, 'VM')] };

function cpuPctDoLimite(limites: Map<string, number>, servicos: readonly string[]): Painel {
  return { titulo: 'CPU em % do limite', unidade: 'percent', alvos: servicos.map((s) => tg(
    `SELECT mean("usage_percent") / ${limites.get(s)} FROM "docker_container_cpu" WHERE "com.docker.compose.service" = '${s}' AND "cpu" = 'cpu-total' AND $timeFilter GROUP BY time(5s), "container_name"`,
    '$tag_container_name')) };
}
const throttling: Painel = { titulo: 'Períodos com throttling (/5 s)', unidade: 'short', alvos: [
  tg(`SELECT non_negative_difference(max("throttling_throttled_periods")) FROM "docker_container_cpu" WHERE "cpu" = 'cpu-total' AND $timeFilter GROUP BY time(5s), "container_name"`, '$tag_container_name')] };
const memoria: Painel = { titulo: 'Memória em % do limite', unidade: 'percent', alvos: [
  tg(`SELECT max("usage_percent") FROM "docker_container_mem" WHERE $timeFilter GROUP BY time(5s), "container_name"`, '$tag_container_name')] };
const reinicios: Painel = { titulo: 'Reinícios por container', unidade: 'short', alvos: [
  tg(`SELECT max("restart_count") FROM "docker_container_status" WHERE $timeFilter GROUP BY time(5s), "container_name"`, '$tag_container_name')] };
const conexoesPg: Painel = { titulo: 'Conexões por usuário e estado × max_connections', unidade: 'short', alvos: [
  tg(`SELECT last("conexoes") FROM "pg_conexoes" WHERE $timeFilter GROUP BY time(5s), "banco", "usename", "state"`, '$tag_banco $tag_usename $tag_state'),
  tg(`SELECT last("max_connections") FROM "pg_conexoes" WHERE $timeFilter GROUP BY time(5s), "banco"`, 'max_connections $tag_banco')] };
const tps: Painel = { titulo: 'TPS e locks em espera', unidade: 'short', alvos: [
  tg(`SELECT non_negative_derivative(last("xact_commit"), 1s) FROM "pg_banco" WHERE $timeFilter GROUP BY time(5s), "banco"`, 'TPS $tag_banco'),
  tg(`SELECT last("locks_em_espera") FROM "pg_banco" WHERE $timeFilter GROUP BY time(5s), "banco"`, 'locks $tag_banco')] };
const cacheHit: Painel = { titulo: 'Cache hit (%)', unidade: 'percent', alvos: [
  tg(`SELECT last("blks_hit") / (last("blks_hit") + last("blks_read")) * 100 FROM "pg_banco" WHERE $timeFilter GROUP BY time(5s), "banco"`, '$tag_banco')] };
const atrasoReplica: Painel = { titulo: 'Atraso da réplica (s)', unidade: 's', alvos: [
  tg(`SELECT last("atraso_s") FROM "pg_replica" WHERE $timeFilter GROUP BY time(5s)`, 'réplica (replay)'),
  tg(`SELECT last("atraso_s") FROM "pg_replicacao" WHERE $timeFilter GROUP BY time(5s)`, 'primário (replay_lag)')] };
const pgbouncer: Painel = { titulo: 'Pools do PgBouncer', unidade: 'short', alvos: ['cl_active', 'cl_waiting', 'sv_active', 'sv_idle', 'maxwait'].map((c) =>
  tg(`SELECT last("${c}") FROM "pgbouncer_pools" WHERE $timeFilter GROUP BY time(5s), "user"`, `${c} $tag_user`)) };
const clWaiting: Painel = { titulo: 'Clientes esperando no PgBouncer', unidade: 'short', alvos: [
  tg(`SELECT last("cl_waiting") FROM "pgbouncer_pools" WHERE $timeFilter GROUP BY time(5s), "user"`, '$tag_user')] };
const filas: Painel = { titulo: 'Filas BullMQ (wait/active)', unidade: 'short', alvos: ['pix_geracao_wait', 'pix_geracao_active', 'emails_wait', 'emails_active'].map((c) =>
  tg(`SELECT last("${c}") FROM "redis_commands" WHERE $timeFilter GROUP BY time(5s)`, c)) };
const redis: Painel = { titulo: 'Redis: ops/s, clientes e memória', unidade: 'short', alvos: [
  tg(`SELECT mean("instantaneous_ops_per_sec") FROM "redis" WHERE $timeFilter GROUP BY time(5s), "papel"`, 'ops/s $tag_papel'),
  tg(`SELECT last("connected_clients") FROM "redis" WHERE $timeFilter GROUP BY time(5s), "papel"`, 'clientes $tag_papel'),
  tg(`SELECT last("used_memory") / 1048576 FROM "redis" WHERE $timeFilter GROUP BY time(5s), "papel"`, 'MB $tag_papel')] };
const chavesRedis: Painel = { titulo: 'Chaves por Redis', unidade: 'short', alvos: [
  tg(`SELECT last("keys") FROM "redis_keyspace" WHERE $timeFilter GROUP BY time(5s), "papel"`, '$tag_papel')] };
const bordaPorReplica: Painel = { titulo: 'Requisições/s por réplica (borda)', unidade: 'reqps', alvos: [
  tg(`SELECT non_negative_derivative(last("stot"), 1s) FROM "haproxy" WHERE "proxy" = 'api' AND "sv" != 'BACKEND' AND $timeFilter GROUP BY time(5s), "sv"`, '$tag_sv')] };
const bordaFilaE5xx: Painel = { titulo: 'Borda: sessões, fila e 5xx', unidade: 'short', alvos: [
  tg(`SELECT last("scur") FROM "haproxy" WHERE "proxy" = 'api' AND "sv" = 'BACKEND' AND $timeFilter GROUP BY time(5s)`, 'sessões'),
  tg(`SELECT last("qcur") FROM "haproxy" WHERE "proxy" = 'api' AND "sv" = 'BACKEND' AND $timeFilter GROUP BY time(5s)`, 'fila'),
  tg(`SELECT non_negative_difference(last("http_response.5xx")) FROM "haproxy" WHERE "proxy" = 'api' AND "sv" = 'BACKEND' AND $timeFilter GROUP BY time(5s)`, '5xx')] };

// ---- Montagem do JSON do Grafana ----
const VARIAVEL_EXECUCAO = {
  name: 'execucao', label: 'Execução', type: 'query', refresh: 2, includeAll: true, allValue: '.*',
  datasource: { type: 'influxdb', uid: FONTES.k6 },
  query: 'SHOW TAG VALUES FROM "http_reqs" WITH KEY = "execucao"',
};

function dashboard(uid: string, titulo: string, paineis: Painel[]): object {
  return {
    uid, title: `Lab · ${titulo}`, schemaVersion: 39, editable: false, refresh: '5s',
    time: { from: 'now-30m', to: 'now' },
    templating: { list: [VARIAVEL_EXECUCAO] },
    panels: paineis.map((p, i) => ({
      id: i + 1, type: 'timeseries', title: p.titulo,
      gridPos: { x: (i % 2) * 12, y: Math.floor(i / 2) * 8, w: 12, h: 8 },
      fieldConfig: { defaults: { unit: p.unidade }, overrides: [] },
      targets: p.alvos.map((a, j) => ({
        refId: String.fromCharCode(65 + j), datasource: { type: 'influxdb', uid: FONTES[a.fonte] },
        query: a.consulta, rawQuery: true, resultFormat: 'time_series', alias: a.legenda ?? '',
      })),
    })),
  };
}

function limitesDeCpu(compose: ComposeNormalizado): Map<string, number> {
  const limites = new Map<string, number>();
  for (const nome of SERVICOS_DO_ESPELHO) {
    const servico = compose.services[nome];
    const cpus = servico ? cpusDoServico(servico) : null;
    if (cpus === null || cpus <= 0) throw new ErroLab(`${nome}: sem limite de CPU no compose; não há como mostrar CPU em % do limite`);
    limites.set(nome, cpus);
  }
  return limites;
}

/** Nome do arquivo → JSON do dashboard (Spec 4.11). Os limites vêm do compose renderizado com o preset atual. */
export function gerarDashboards(compose: ComposeNormalizado): Map<string, object> {
  const limites = limitesDeCpu(compose);
  const cpuEspelho = cpuPctDoLimite(limites, SERVICOS_DO_ESPELHO);
  const cpuGargalos = cpuPctDoLimite(limites, ['lab-backend', 'lab-borda', 'lab-pooler-replica', 'lab-db-primario']);
  return new Map<string, object>([
    ['lab-rodada.json', dashboard(UID_DASHBOARD_RODADA, 'Rodada', [reqPorSegundo, latenciaPorEtapa, errosPorCodigo, vus, cpuVm, cpuGargalos, conexoesPg, clWaiting, filas, atrasoReplica])],
    ['lab-k6.json', dashboard('lab-k6', 'k6', [reqPorSegundo, latenciaHttp, latenciaPorEtapa, errosPorCodigo, vus])],
    ['lab-containers.json', dashboard('lab-containers', 'Containers', [cpuVm, cpuEspelho, throttling, memoria, reinicios])],
    ['lab-postgresql.json', dashboard('lab-postgresql', 'PostgreSQL', [conexoesPg, tps, cacheHit, atrasoReplica])],
    ['lab-pgbouncer.json', dashboard('lab-pgbouncer', 'PgBouncer', [pgbouncer, clWaiting])],
    ['lab-redis.json', dashboard('lab-redis', 'Redis', [filas, redis, chavesRedis])],
    ['lab-borda.json', dashboard('lab-borda', 'Borda', [bordaPorReplica, bordaFilaE5xx])],
  ]);
}
```

- [x] **Passo 4: rodar e ver passar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/dashboards.test.ts`

Esperado: PASS, 7 testes.

- [x] **Passo 5: gerar os arquivos manualmente** (até a CLI existir) e conferir no Grafana

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml config --format json > /tmp/lab-compose.json
cd BackEnd && npx tsx -e "import('./src/scripts/lab/compose.js').then(async c=>{const d=await import('./src/scripts/lab/dashboards.js');const fs=await import('node:fs');fs.mkdirSync('test-support/lab/gerado/dashboards',{recursive:true});for(const [n,j] of d.gerarDashboards(c.lerComposeJson(fs.readFileSync(process.argv[1],'utf8'))))fs.writeFileSync('test-support/lab/gerado/dashboards/'+n,JSON.stringify(j,null,2))})" "$(cygpath -w /tmp/lab-compose.json)" && cd ..
docker compose -f docker-compose.lab.yml restart lab-grafana && sleep 10
curl -s "http://127.0.0.1:3101/api/search?type=dash-db" | grep -o '"uid":"lab-[a-z0-9]*"' | sort | tr '\n' ' '
```

Esperado: `"uid":"lab-borda" "uid":"lab-containers" "uid":"lab-k6" "uid":"lab-pgbouncer" "uid":"lab-postgresql" "uid":"lab-redis" "uid":"lab-rodada"`.

Depois, abra `http://127.0.0.1:3101/d/lab-containers`, `/d/lab-postgresql`, `/d/lab-pgbouncer`, `/d/lab-redis` e `/d/lab-borda`. Esperado: dados do Telegraf nos últimos minutos e nenhum painel com erro de consulta. O k6 e a Rodada só ganham dados na Task 23. Registre os painéis com erro, se houver, e corrija a consulta, conforme a orientação do Passo 5 da Task 21.

- [x] **Passo 6: regressão**

Comandos (em `BackEnd`): `npx vitest run src/scripts/lab` e `npm run build`

Esperado: PASS e build sem erros.

- [ ] **Passo 7:** commit a critério do Pedro.

### Task 23: Serviço `lab-k6` e verificação V4

**Arquivos:**
- Modificar: `docker-compose.lab.yml`

- [x] **Passo 1: provar que o serviço ainda não existe**

Comando: `docker compose -f docker-compose.lab.yml run --rm lab-k6 version`

Esperado: FAIL com `no such service: lab-k6`.

- [x] **Passo 2: acrescentar o serviço depois de `lab-telegraf`**

```yaml
  lab-k6:
    # Gerador de carga (Spec DT11): só na rede medicao, com cpuset próprio. Roda sob demanda (profile).
    image: grafana/k6:1.6.1
    profiles: ["k6"]
    working_dir: /scripts
    volumes:
      - ./BackEnd/k6:/scripts:ro
    cpuset: ${LAB_CPUSET_K6:-10-11}
    deploy:
      resources:
        limits: { cpus: "2", memory: 2048m }
    networks: [medicao]
```

O limite de 2 CPUs é igual ao tamanho do `cpuset`. O critério de validade "k6 abaixo de 80% do cpuset" (`validade.ts`) usa esse valor.

- [x] **Passo 3: V4, saída InfluxDB v1 no k6 1.6.1**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml run --rm -T lab-k6 version
docker compose -f docker-compose.lab.yml run --rm -T lab-k6 run --quiet --out influxdb=http://lab-influxdb:8086/k6_lab --tag execucao=v4 --iterations 5 - <<'JS'
import http from 'k6/http';
export default function () { http.get('http://lab-borda/health'); }
JS
curl -sG http://127.0.0.1:4101/query --data-urlencode db=k6_lab --data-urlencode "q=SELECT count(\"value\") FROM \"http_reqs\" WHERE \"execucao\" = 'v4'"
curl -sG http://127.0.0.1:4101/query --data-urlencode db=k6_lab --data-urlencode "q=SHOW TAG VALUES FROM \"http_reqs\" WITH KEY = \"status\""
```

Esperado:
- `k6 v1.6.1`;
- o `run` termina com código 0 e sem `invalid output type`;
- a contagem devolve `5`;
- o valor de `status` é `200`. A borda alcança o backend pela rede `medicao`.

Se a saída `influxdb` não existir na 1.6.1, **pare**. A V4 falhou: volte ao Arquiteto com a mensagem, sem trocar a imagem nem adicionar extensão por conta própria.

- [x] **Passo 4: a variável de execução e o dashboard k6 funcionam**

Abra `http://127.0.0.1:3101/d/lab-k6?var-execucao=v4&from=now-15m&to=now`.

Esperado: o painel "Requisições/s" mostra as 5 requisições, e "Latência HTTP" mostra as linhas p50, p95 e p99.

- [x] **Passo 5: o k6 fica fora do espelho**

Comando:

```bash
docker compose -f docker-compose.lab.yml run --rm -T lab-k6 run --quiet --iterations 1 - <<'JS'
import http from 'k6/http';
export default function () { const r = http.get('http://lab-db-primario:5432', { timeout: '3s' }); console.log('status=' + r.status + ' erro=' + r.error_code); }
JS
```

Esperado: `status=0` com `erro=` diferente de 0 (falha de DNS). Do grupo do espelho, o k6 só alcança a borda.

- [x] **Passo 6: limpar a medição de verificação**

Comando: `curl -s -XPOST http://127.0.0.1:4101/query --data-urlencode db=k6_lab --data-urlencode "q=DELETE FROM /.*/ WHERE \"execucao\" = 'v4'"`

Esperado: `{"results":[{"statement_id":0}]}`.

- [ ] **Passo 7:** commit a critério do Pedro.

---

## Fim da Etapa 6

A partir daqui, o revisor avalia as Tasks 20–23. A entrega da etapa precisa trazer:
- o resultado da **V4** (versão do k6, contagem `5` e status `200`);
- a lista de medidas do Telegraf;
- os dashboards abertos sem erro de consulta;
- o grupo do socket usado no `user:` do Telegraf;
- os ajustes de nome de campo ou tag, se houver.

**Suposições desta etapa**, não verificadas por execução:
- Os nomes de campos e tags do Telegraf 1.34 são `usage_percent`, `throttling_throttled_periods`, `restart_count`, tag `user` em `pgbouncer_pools` e `stot`/`scur`/`qcur`/`http_response.5xx` no `haproxy`. A Task 21 traz a orientação de conferência e ajuste.
- O InfluxDB não tem política de retenção: os dados brutos ficam no volume, como diz a Spec 4.13. O `lab:reset` remove o volume.

---

## Etapa 6b: Autenticação no InfluxDB

### Task 23b: Usuários de escrita e de leitura no InfluxDB (correção da revisão da Etapa 6)

**Arquivos:**
- Modificar: `docker-compose.lab.yml` (`lab-influxdb`, `lab-grafana`, `lab-telegraf`, `lab-k6`)
- Criar: `BackEnd/test-support/lab/influxdb/01-bases.sh`
- Remover: `BackEnd/test-support/lab/influxdb/01-bases.iql`
- Modificar: `BackEnd/test-support/lab/telegraf/telegraf.conf`
- Modificar: `BackEnd/test-support/lab/grafana/provisioning/datasources/influxdb.yml`

Hoje o InfluxDB não tem autenticação. O anônimo do Grafana (Viewer) repassa InfluxQL crua pelo `/api/ds/query`, inclusive `DROP DATABASE`, e a porta 4101 aceita POST de qualquer página aberta no host. Isso põe em risco os dados brutos, que são a fonte do relatório (Spec 4.13).

- [x] **Passo 1: provar o acesso anônimo (somente leitura; não rode DROP)**

Comandos (na raiz):

```bash
curl -s -o /dev/null -w "influx_anonimo=%{http_code}\n" -XPOST http://127.0.0.1:4101/query --data-urlencode "q=SHOW DATABASES"
curl -s -o /dev/null -w "grafana_anonimo=%{http_code}\n" -XPOST http://127.0.0.1:3101/api/ds/query -H 'Content-Type: application/json' -d '{"queries":[{"refId":"A","datasource":{"uid":"lab-influx-k6"},"query":"SHOW DATABASES","rawQuery":true,"resultFormat":"table"}],"from":"now-5m","to":"now"}'
```

Esperado (falha de segurança): `influx_anonimo=200` e `grafana_anonimo=200`.

- [x] **Passo 2: compose**

No `lab-influxdb`, troque o bloco `environment:` inteiro por:

```yaml
    environment:
      INFLUXDB_REPORTING_DISABLED: "true"
      INFLUXDB_HTTP_LOG_ENABLED: "false"
      # Sem autenticação, o anônimo do Grafana e qualquer página aberta no host apagavam a medição (revisão da Etapa 6).
      INFLUXDB_HTTP_AUTH_ENABLED: "true"
      INFLUXDB_ADMIN_USER: lab_admin
      INFLUXDB_ADMIN_PASSWORD: lab-ficticio-InfluxAdmin-2026-x9Q
      # Fonte única das senhas: o 01-bases.sh cria os usuários com elas; k6, Telegraf e Grafana as recebem por alias.
      LAB_INFLUX_WRITE_PASSWORD: &influx-escrita lab-ficticio-InfluxEscrita-2026-x9Q
      LAB_INFLUX_READ_PASSWORD: &influx-leitura lab-ficticio-InfluxLeitura-2026-x9Q
```

Ainda no `lab-influxdb`, troque `test: ["CMD", "influx", "-execute", "SHOW DATABASES"]` por `test: ["CMD", "curl", "-sf", "-o", "/dev/null", "http://127.0.0.1:8086/ping"]`. O `/ping` não exige autenticação; o `influx` sem usuário passaria a falhar.

No `lab-grafana`, depois de `GF_SECURITY_ADMIN_PASSWORD: lab-ficticio-Grafana-2026-x9Q`, acrescente:

```yaml
      # Senha do usuário só leitura das fontes InfluxDB (provisioning/datasources/influxdb.yml).
      LAB_INFLUX_READ_PASSWORD: *influx-leitura
```

No `lab-telegraf`, depois de `user: "telegraf:0"`, acrescente:

```yaml
    environment:
      LAB_INFLUX_WRITE_PASSWORD: *influx-escrita
```

No `lab-k6`, depois de `working_dir: /scripts`, acrescente:

```yaml
    environment:
      # Credencial de escrita da saída --out influxdb (k6 1.6.1), fora da URL para não aparecer em argumentos e logs.
      K6_INFLUXDB_USERNAME: lab_escrita
      K6_INFLUXDB_PASSWORD: *influx-escrita
```

- [x] **Passo 3: bases e usuários**

Remova `BackEnd/test-support/lab/influxdb/01-bases.iql` e crie `BackEnd/test-support/lab/influxdb/01-bases.sh`. Ele herda LF pelo `.gitattributes` (`*.sh text eol=lf`).

```sh
#!/bin/sh
# Bases e usuários do laboratório (Spec 4.11). Roda uma vez, com o volume vazio, pelo entrypoint do influxdb:1.8,
# que já define $INFLUX_CMD autenticado como admin. As senhas vêm do compose (âncoras), sem cópia aqui.
set -e
$INFLUX_CMD "CREATE DATABASE k6_lab"
$INFLUX_CMD "CREATE DATABASE telegraf_lab"
$INFLUX_CMD "CREATE USER lab_escrita WITH PASSWORD '$LAB_INFLUX_WRITE_PASSWORD'"
$INFLUX_CMD "GRANT WRITE ON k6_lab TO lab_escrita"
$INFLUX_CMD "GRANT WRITE ON telegraf_lab TO lab_escrita"
$INFLUX_CMD "CREATE USER lab_leitura WITH PASSWORD '$LAB_INFLUX_READ_PASSWORD'"
$INFLUX_CMD "GRANT READ ON k6_lab TO lab_leitura"
$INFLUX_CMD "GRANT READ ON telegraf_lab TO lab_leitura"
```

- [x] **Passo 4: Telegraf**

No `telegraf.conf`, dentro de `[[outputs.influxdb]]`, depois de `skip_database_creation = true`, acrescente:

```toml
  username = "lab_escrita"
  password = "${LAB_INFLUX_WRITE_PASSWORD}"
```

- [x] **Passo 5: fontes do Grafana**

No `influxdb.yml`, em **cada uma** das duas fontes, depois da linha `url: http://lab-influxdb:8086`, acrescente:

```yaml
    user: lab_leitura
    secureJsonData: { password: "${LAB_INFLUX_READ_PASSWORD}" }
```

- [x] **Passo 6: recriar a medição**

O script de inicialização só roda com o volume vazio. Os dados atuais da medição são apenas de verificação (V4 e T-execuções já apagadas).

```bash
docker compose -f docker-compose.lab.yml stop lab-telegraf lab-grafana lab-influxdb
docker compose -f docker-compose.lab.yml rm -f lab-influxdb
docker volume rm contapassos-lab_lab_influxdb
docker compose -f docker-compose.lab.yml up -d --wait lab-influxdb lab-grafana lab-telegraf
docker compose -f docker-compose.lab.yml logs lab-influxdb | grep -E '01-bases|rror'
```

Esperado: `running /docker-entrypoint-initdb.d/01-bases.sh` e nenhuma linha de erro.

- [x] **Passo 7: verificar (verde)**

```bash
I=http://127.0.0.1:4101; L=lab_leitura:lab-ficticio-InfluxLeitura-2026-x9Q; E=lab_escrita:lab-ficticio-InfluxEscrita-2026-x9Q
ADM="docker compose -f docker-compose.lab.yml exec -T lab-influxdb influx -username lab_admin -password lab-ficticio-InfluxAdmin-2026-x9Q -execute"
curl -s -o /dev/null -w "anonimo=%{http_code}\n" -XPOST $I/query --data-urlencode "q=SHOW DATABASES"
curl -s -o /dev/null -w "leitura_drop=%{http_code}\n" -XPOST -u $L $I/query --data-urlencode "q=DROP DATABASE k6_lab"
curl -s -o /dev/null -w "escrita_drop=%{http_code}\n" -XPOST -u $E $I/query --data-urlencode "q=DROP DATABASE k6_lab"
curl -sG -u $L $I/query --data-urlencode "q=SHOW DATABASES"
$ADM "CREATE DATABASE lab_canario"
curl -s -XPOST http://127.0.0.1:3101/api/ds/query -H 'Content-Type: application/json' -d '{"queries":[{"refId":"A","datasource":{"uid":"lab-influx-k6"},"query":"DROP DATABASE lab_canario","rawQuery":true,"resultFormat":"table"}],"from":"now-5m","to":"now"}' | grep -oE 'authorization failed|403' | head -1
$ADM "SHOW DATABASES" | grep -c '^lab_canario$'
$ADM "DROP DATABASE lab_canario"
sleep 20
curl -s -o /dev/null -w "grafana_leitura=%{http_code}\n" -XPOST http://127.0.0.1:3101/api/ds/query -H 'Content-Type: application/json' -d '{"queries":[{"refId":"A","datasource":{"uid":"lab-influx-telegraf"},"query":"SELECT last(\"used_percent\") FROM \"mem\"","rawQuery":true,"resultFormat":"table"}],"from":"now-5m","to":"now"}'
docker compose -f docker-compose.lab.yml logs --since 1m lab-telegraf | grep -c ' E! '
docker compose -f docker-compose.lab.yml run --rm -T lab-k6 run --quiet --out influxdb=http://lab-influxdb:8086/k6_lab --tag execucao=v4b --iterations 5 - <<'JS'
import http from 'k6/http';
export default function () { http.get('http://lab-borda/health'); }
JS
curl -sG -u $L $I/query --data-urlencode db=k6_lab --data-urlencode "q=SELECT count(\"value\") FROM \"http_reqs\" WHERE \"execucao\" = 'v4b'"
curl -s -XPOST -u $E $I/query --data-urlencode db=k6_lab --data-urlencode "q=DELETE FROM /.*/ WHERE \"execucao\" = 'v4b'"
```

Esperado, na ordem:
- `anonimo=401`, `leitura_drop=403` e `escrita_drop=403`;
- `k6_lab` e `telegraf_lab` na lista;
- `authorization failed` ou `403`: o Grafana anônimo não apaga;
- `1`: o canário sobreviveu ao DROP pelo Grafana;
- `grafana_leitura=200`: o anônimo continua lendo os dashboards;
- `0` erros no Telegraf;
- contagem `5` da `v4b` e `{"results":[{"statement_id":0}]}`.

Se o `grafana_leitura` vier diferente de 200, a fonte não recebeu a credencial. Confira o `user`/`secureJsonData` do Passo 5 e registre o ajuste.

- [x] **Passo 8: o preflight aceita os segredos novos (regra da Task 9b)**

```bash
docker compose -f docker-compose.lab.yml --profile k6 config --format json > /tmp/lab-compose.json
cd BackEnd && npx tsx -e "import('./src/scripts/lab/compose.js').then(async c=>{const p=await import('./src/scripts/lab/preflight.js');const fs=await import('node:fs');console.log(JSON.stringify(p.problemasDoCompose(c.lerComposeJson(fs.readFileSync(process.argv[1],'utf8')))))})" "$(cygpath -w /tmp/lab-compose.json)"
```

Esperado: `[]`.

- [ ] **Passo 9:** commit a critério do Pedro.

## Fim da Etapa 6b

A partir daqui, o revisor avalia a Task 23b. A entrega da etapa precisa trazer:
- as saídas dos Passos 1, 6, 7 e 8;
- o ajuste da fonte do Grafana, se houver.

---

## Etapa 7: Seed e limpeza

### Ajustes da Etapa 7 (lacunas da implementação, Arquiteto, 15/12/2026)

> **Estes ajustes prevalecem sobre os blocos das Tasks 26, 27 e 9b abaixo.** Os arquivos completos de `k6/cenario-escrita.ts`, `k6/seed-write-test.ts` e `k6/cleanup-write-test.ts` estão em `C:\Users\pedro\AppData\Local\Temp\claude\s\132739714862\scratchpad\etapa7\BackEnd\k6\` (P25, P27); depois de copiados para o repositório, o repositório é a referência.

#### Lacuna 1: remoção dos 5.000 usuários (opção (a), refinada)

**Decisão.** Os atletas do cenário passam a ser massa persistente. São criados uma vez por volume, com `createMany` + `skipDuplicates`, e nunca são apagados. Rodada por rodada saem só o evento e o que a rodada criou: alocações, pagamentos, inscrições, pedidos e os `email_jobs` do cenário. Os JWT e o `test-data.json` são regerados a cada rodada.

A persistência traz um risco de deriva, coberto por dois detectores:
1. **Referências soltas (falha fechada).** Depois da remoção, o código monta pelo catálogo (`pg_constraint`) todas as FKs para `usuarios` (hoje são 43, todas de uma coluna) e conta as linhas que apontam para os atletas. Se o resultado não vier vazio (`{}`), a limpeza **para** e não apaga nada. Isso evita que uma tabela ainda não coberta se acumule calada entre as rodadas.
2. **Impressão dos atletas.** O campo `usuariosHash` vai na linha `estado inicial`: são os 12 primeiros caracteres de `md5(string_agg(u::text, ',' ORDER BY email))`. Qualquer coluna que o fluxo altere, inclusive `atualizado_em`, quebra o `diff` do CA11.

Descartei:
- **(b) Timeout maior:** a limpeza continuaria levando cerca de 12 min por rodada.
- **Criar índice no laboratório:** viola a regra "nada que não exista em produção".

**Protótipo (no scratchpad, nada no repositório).** Rodei as consultas no primário do laboratório, só leitura:
- catálogo: 3,6 ms;
- contagem por FK em `pedidos`: 51 ms;
- hash dos 5.000 atletas: 200 ms.

Com os 3 arquivos novos, `tsc --strict` passou. Eles estão em `C:\Users\pedro\AppData\Local\Temp\claude\s\132739714862\scratchpad\etapa7\BackEnd\k6\`:
- `cenario-escrita.ts`: substitui o arquivo inteiro. API pública: `prepararCenario`, `impressaoDosUsuarios`, `gravarDadosDoCenario`, `CAMINHO_TEST_DATA`, `Remocao` (agora sem `usuarios`) e `Preparo`. Ficaram internas: `removerRodada`, `referenciasAosUsuarios`, `garantirUsuarios` e `criarEvento` (antes `criarCenario`, sem o `createMany` e com a checagem `usuarios.length !== n`, que lança erro).
- `seed-write-test.ts`: substitui o arquivo inteiro.
- `cleanup-write-test.ts`: são 5 trocas pontuais sobre o atual (comentário do item 1, import, `usuariosHash` no `Promise.all` e no retorno, e `prepararCenario` no `main`).

O laboratório estava fora do ar na minha última checagem (o container do primário não existe). Não subi nada.

##### Deltas do Plan

**P25. Task 26, Passos 2 e 3.** Troque os blocos de código pelo conteúdo dos dois arquivos do scratchpad e desmarque os passos com a nota "(revisado: lacuna 1 da Etapa 7)". Depois do bloco do Passo 2, acrescente:
> **Desvio registrado (Etapa 7, 15/12/2026):** o lote com `precos` aninhado falhava com `Unique constraint failed (lote_id,tipo)`, porque o gatilho `lotes_kit_precos_padrao_trigger` já grava os preços padrão. O lote é criado e os 5 preços entram por `upsert` na mesma `$transaction`, como em `lotes.service.ts`. **Lacuna 1:** apagar 5.000 usuários estourava o timeout de 120 s (cerca de 147 ms por usuário: `pedidos.comprador_id` não tem índice em produção, e o FK é `SET NULL`). Por isso os atletas passaram a ser persistentes (Spec 4.9).

**P26. Task 26, Passo 5.**
- No 2º comando `seed-write-test`, prefixe com `time`.
- Troque os dois itens "1ª/2ª execução" por:
> - **1ª execução:** `[cenario] removidos: {"pagamentos":0,"inscricoes":0,"pedidos":0,"emailJobs":0}` e `[cenario] criados: evento k6-write-stress-test, N usuários novos de 5000`. N é 5000 num volume novo e 0 se os atletas já existirem (caso atual).
> - **2ª execução:** os mesmos `removidos`, `0 usuários novos de 5000` e `real` abaixo de 60 s.
> - Se aparecer `referências aos atletas fora do evento do cenário`, **pare** e volte ao Arquiteto com a mensagem. Não apague à mão.

**P27. Task 27, Passo 2.** Aplique ao bloco de código as mesmas 5 trocas do `cleanup-write-test.ts` do scratchpad.

**P28. Task 27, Passo 3.** O esperado passa a ser `{"usuarios":5000,"usuariosHash":"<12 hex>","pedidos":0,"inscricoes":0,"pagamentos":0,"emailJobs":0,"redisGeralChaves":1,"redisRateLimitChaves":0,"ttlDominioAcimaDe86000":true}`.

**P29. Task 27, Passo 5.** No comando de sujeira, troque `await p.pedido.create({data:{eventoId:e.id,` por `const u=await p.usuario.findUniqueOrThrow({where:{email:'k6test00001@k6test.com.br'}});await p.pedido.create({data:{eventoId:e.id,compradorId:u.id,`. Acrescente ao esperado: "o `[limpeza] removidos:` da 2ª execução traz `"pedidos":1` e `"emailJobs":1`, e `usuariosHash` é igual nas duas linhas".

**P30. Task 27, novo Passo 5b (detectores de deriva).** `$DC` vale `docker compose -f docker-compose.lab.yml`, e `TSX` vale `$DC run --rm --no-deps lab-limpeza npx tsx -e`.
```bash
$TSX "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();(async()=>{const u=await p.usuario.findUniqueOrThrow({where:{email:'k6test00001@k6test.com.br'}});const o=await p.evento.findFirstOrThrow({where:{slug:{not:'k6-write-stress-test'}},select:{id:true}});await p.pedido.create({data:{eventoId:o.id,compradorId:u.id,status:'RASCUNHO',valorBruto:0,valorFinal:0}});await p.\$disconnect();console.log('pedido solto criado')})()"
$DC run --rm lab-limpeza; echo "codigo=$?"
$TSX "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();(async()=>{const u=await p.usuario.findUniqueOrThrow({where:{email:'k6test00001@k6test.com.br'}});const r=await p.pedido.deleteMany({where:{compradorId:u.id}});await p.\$executeRawUnsafe('UPDATE usuarios SET nome = \$1 WHERE id = \$2','K6 Atleta 00001 alterado',u.id);await p.\$disconnect();console.log('removidos',r.count,'atleta alterado')})()"
$DC run --rm lab-limpeza | grep 'estado inicial' > /tmp/ca11-c.txt; diff /tmp/ca11-a.txt /tmp/ca11-c.txt; echo "diferente=$?"
$TSX "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();(async()=>{await p.\$executeRawUnsafe('UPDATE usuarios SET nome = \$1 WHERE email = \$2','K6 Atleta 00001','k6test00001@k6test.com.br');await p.\$disconnect();console.log('atleta restaurado')})()"
$DC run --rm lab-limpeza | grep 'estado inicial' > /tmp/ca11-d.txt; diff /tmp/ca11-a.txt /tmp/ca11-d.txt && echo "deriva desfeita"
```
Esperado:
- `[limpeza] falha: referências aos atletas fora do evento do cenário: {"pedidos.comprador_id":1}…` e `codigo=1`;
- `removidos 1 atleta alterado`;
- um `diff` que difere **só** em `usuariosHash`, e `diferente=1`;
- `deriva desfeita`.

O `UPDATE` é SQL cru de propósito: o `@updatedAt` do Prisma mudaria `atualizado_em` e a restauração não desfaria a mudança. `usuarios` não tem gatilhos (conferido). Se o insert no evento do fundo for barrado por gatilho, use outro evento do fundo. Não desligue gatilhos.

**P31. "Fim da Etapa 7".**
- Na lista de entrega, acrescente: "as saídas do Passo 5b da Task 27 e o `real` do Passo 5 da Task 26".
- Em Suposições, acrescente: "Os atletas do cenário persistem entre rodadas. Se `usuariosDoCenario` mudar, as linhas existentes não são atualizadas (`skipDuplicates`): recrie o volume. Se o CA11 da Task 37 acusar deriva só em `usuariosHash`, o fluxo fw1 alterou um atleta. Leve o caso ao Arquiteto, que decide se a limpeza restaura a coluna."

**P32. Task 37, Passo 5.** O esperado passa a ser duas linhas `{"usuarios":5000,"usuariosHash":"<o mesmo nas duas>","pedidos":0,…}` seguidas de `iguais`.

##### Deltas da Spec

**S15. 4.9.**
- `- **Massa do cenário**, gerada a cada rodada:` passa a ser `- **Massa do cenário:**`.
- No item do evento, acrescente ao fim: `, recriado a cada rodada`.
- `  - N usuários com JWT assinado pelo segredo fictício, com validade de 24 h;` passa a ser: `  - N usuários persistentes: criados uma vez por volume e nunca apagados pela limpeza. Apagar usuário varre pedidos por linha, porque pedidos.comprador_id não tem índice em produção, e o laboratório não cria índice. Os JWT, assinados pelo segredo fictício com validade de 24 h, são regerados a cada rodada;`
- No estado inicial, `  - remove os pedidos, inscrições e pagamentos do cenário;` e `  - recria a massa do cenário;` passam a ser:
  `  - remove os pedidos, inscrições, pagamentos e e-mails do cenário e o evento;`
  `  - para a rodada (falha fechada) se ainda houver linha apontando para os usuários do cenário, em qualquer FK para usuarios;`
  `  - recria o evento e garante os N usuários, sem alterar os existentes;`

**S16. CA11.** `mesma contagem de linhas do cenário e Redis vazio.` passa a ser `mesma contagem de linhas do cenário, mesma impressão (hash) das linhas dos usuários do cenário e Redis vazio.`

**S17. Tabela de riscos.** Depois de `| Rodadas não comparáveis | … | CA11 |`, entra: `| Deriva dos usuários persistentes do cenário | Recusa de referências soltas e hash na linha do estado inicial | CA11 |`.

#### Achado de produção (para o Pedro, fora do escopo do laboratório)

`pedidos.comprador_id` não tem índice em nenhuma migration. A FK é `ON DELETE SET NULL` (`20260509170000_runtime_schema_prerequisite:834`). Pontos afetados:
- **Caminho quente da abertura:** `vinculo.service.ts:113` faz `findFirst {compradorId, eventoId, status}`. Hoje usa o índice de evento e filtra todos os pedidos do evento, então o custo cresce com as vendas durante a abertura.
- **Restauração do carrinho:** `pedidos.routes.ts:401-406`.
- **Minhas inscrições:** `GET /inscricoes/usuario/minhas` (`inscricoes.routes.ts:933/955`, também 879 e 1718). É provável que varra `pedidos` inteiro a cada chamada. Não confirmei com EXPLAIN, porque o laboratório caiu antes.
- **Outros usos:** `payment-risk-context.service.ts:73`, `cortesia.routes.ts:688`, `admin-access.routes.ts:100`.
- **Exclusão de conta:** `conta-exclusao.service.ts:38` e todo DELETE de usuário fazem uma varredura de `pedidos` por usuário.

Sugestão: um índice composto `pedidos (comprador_id, evento_id)`, que cobre todas essas consultas e a checagem da FK, numa migration própria criada `CONCURRENTLY`, conforme o processo do projeto.

A gravidade depende do volume real. O fundo do laboratório é sintético e pode exagerar; a contagem real exige o P1, que depende de autorização. Por ora o laboratório mede o custo tal como está em produção. Se o índice entrar por migration, as rodadas antes e depois ficam comparáveis.

Há outras FKs para `usuarios` sem índice, mas em tabelas pequenas (`notificacao_jobs.usuario_id` só pesa na exclusão de conta).

#### Lacuna 2: testes do preflight versus `env.ts`

**Causa.** O commit `a7216a9`, de outra sessão, tirou o Asaas do código e do `env.ts`. Nenhum arquivo do laboratório usa `gatewayId` nem Asaas (conferido por grep).

**Decisão.**
- `PREFIXOS_PROIBIDOS` e `ASAAS_API_KEY` ficam em `CHAVES_PROIBIDAS`. São uma linha de defesa: um `.env` antigo colado no compose ainda traria dado pessoal.
- Os testes deixam de depender do conteúdo variável do `env.ts`.

**P33. Plan, Task 9b, Passo 2.** No teste `toda chave com cara de segredo…`, a linha `expect(segredos.length).toBeGreaterThanOrEqual(27);` passa a ser:
```ts
      // Âncoras, não contagem: o env.ts muda em outras frentes. Isto só prova que a extração continua lendo o arquivo.
      expect(segredos).toEqual(expect.arrayContaining(['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'RESEND_API_KEY', 'MERCADOPAGO_ACCESS_TOKEN_PROD', 'PAYMENT_TOKEN_ENCRYPTION_KEYS', 'R2_SECRET_ACCESS_KEY']));
```
Todas as 6 âncoras estão entre as 25 chaves que a extração acha hoje (conferido).

**P34. Plan, Task 9b, Passo 4b, item 3.**
- A frase do teste passa a ser: "Teste: `it.each(['ASAAS_SUBCONTA_CPFCNPJ', 'ASAAS_SUBCONTA_QUALQUER'])('recusa %s com valor (prefixo de dado pessoal da subconta Asaas)', …)`, com o mesmo `toContainEqual(… definida)`. É sintético, porque o `env.ts` não tem mais o Asaas (`a7216a9`)."
- No teste, saem o `const subcontaAsaas`, o `it('o env.ts tem chaves ASAAS_SUBCONTA_*')` e o `it.each(subcontaAsaas)`.
- O comentário de `PREFIXOS_PROIBIDOS` em `preflight.ts:33` ganha, ao fim: `O Asaas saiu do código (a7216a9), mas um .env antigo colado no compose ainda traria esses dados.`
- O total do preflight cai 7 testes em relação à versão com as 8 chaves (−1 −8 +2). O Implementador registra os números reais do vitest.



### Ajustes da Etapa 8 sobre as Tasks 26, 27 e 37 (Arquiteto, 15/12/2026)

> Prevalecem sobre os blocos abaixo. Arquivos finais em `C:\Users\pedro\AppData\Local\Temp\claude\s\132739714862\scratchpad\etapa8\k6\` (diff em `etapa8\delta.diff`); depois de copiados, o repositório é a referência.

#### 1. Decisão: a limpeza restaura a coluna, e o hash continua cobrindo todas as colunas

Depois de garantir os atletas, a preparação roda um único `UPDATE usuarios SET atualizado_em = criado_em`, só nos atletas do cenário em que `atualizado_em IS DISTINCT FROM criado_em`. O número de linhas restauradas sai no log.

Por que restaurar em vez de tirar a coluna do hash:
- **Estado igual de fato.** O CA11 pede que as rodadas partam do mesmo estado. Restaurando, as linhas voltam a ser idênticas, e o hash segue sem lista de exceções para manter.
- **O detector continua valendo.** Restauro só `atualizado_em`. Se outra coluna mudar de valor (por exemplo, o telefone), o CA11 continua acusando.
- **Tirar do hash esconderia a diferença** em vez de eliminá-la, e cada exceção futura viraria uma regra a mais no hash.
- **Escolhi `criado_em`, e não um valor fixo, como referência.** Um atleta recém-criado já parte da referência sem depender de como o Prisma preenche `@default(now())`, e o significado fica claro: "nunca alterado desde a criação".

#### 2. Quem escreve nos usuários durante a fw1

Conferi todos os `usuario.update` do código, fora os testes.

**O único que escreve na fw1 é o vínculo (destino EU).**
- `vinculo.service.ts:177` monta sempre `atualizacaoPerfil = { telefone }`. A data de nascimento e o sexo só entram se faltarem no perfil (linhas 180–181).
- A linha 440 aplica o update sempre que `atualizacaoPerfil` existe, e ele sempre existe no destino EU.
- O k6 envia o mesmo telefone `61999999999` e o perfil já tem data de nascimento e sexo. Então nenhum valor muda: só o `@updatedAt` move `atualizado_em`. Isso confere com o que o Implementador relatou.

**Os outros pontos não escrevem nos atletas do cenário:**
- `pedidos.routes.ts:1067` e `pagamentos.routes.ts:596` só gravam o endereço se ele faltar, e o atleta tem o endereço completo (`ENDERECO` em `dados-sinteticos.ts:38`).
- `participant-identity.service.ts:270`, que roda na confirmação, só preenche campos faltantes. O CPF e os demais já existem.
- `ultimoAcesso` só muda no login, e o k6 usa JWT direto.

Ressalva: o vínculo grava o telefone **informado** no perfil, por regra do produto. Numa jornada com telefone diferente, o valor mudaria. No laboratório o telefone é fixo, e se isso mudar um dia o hash acusa.

#### 3. Arquivos (`tsc --strict` passou)

As versões finais estão em `C:\Users\pedro\AppData\Local\Temp\claude\s\132739714862\scratchpad\etapa8\k6\`. O diff sobre a versão que está no repositório é `C:\Users\pedro\AppData\Local\Temp\claude\s\132739714862\scratchpad\etapa8\delta.diff`, com 94 linhas.

As mudanças:
- **`cenario-escrita.ts`:**
  - a função interna `restaurarUsuarios`, com o `$executeRaw` acima, que devolve quantas linhas restaurou;
  - `Preparo` ganha o campo `usuariosRestaurados`;
  - `prepararCenario` chama `restaurarUsuarios` depois de `garantirUsuarios`;
  - o comentário do topo explica a causa.
- **`seed-write-test.ts` e `cleanup-write-test.ts`:** passam a desestruturar `usuariosRestaurados` e imprimem `[cenario] atletas restaurados: N` / `[limpeza] atletas restaurados: N` logo depois da linha `removidos`. A linha `estado inicial` não muda.

#### 4. Deltas do Plan

**P35. Tasks 26 e 27.** Os blocos de código passam a ser os 3 arquivos de `etapa8\k6\`. Acrescente à nota "Desvio registrado" da Task 26:
> **Etapa 8:** a fw1 move `atualizado_em` dos atletas, porque `vinculo.service.ts:440` grava `{ telefone }` sem mudar o valor. A preparação devolve `atualizado_em = criado_em`.

**P36. Task 27, novo Passo 5c (a restauração resolve a deriva causada pelo `@updatedAt`).**
```bash
$DC run --rm lab-limpeza | grep -E 'atletas restaurados|estado inicial' | tee /tmp/ca11-r.log
grep 'estado inicial' /tmp/ca11-r.log > /tmp/ca11-r.txt
$TSX "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();(async()=>{await p.usuario.update({where:{email:'k6test00001@k6test.com.br'},data:{telefone:'61999999999'}});await p.\$disconnect();console.log('atleta tocado como no vínculo')})()"
$DC run --rm lab-limpeza | grep -E 'atletas restaurados|estado inicial' | tee /tmp/ca11-s.log
grep 'estado inicial' /tmp/ca11-s.log > /tmp/ca11-s.txt; diff /tmp/ca11-r.txt /tmp/ca11-s.txt && echo "restauração ok"
```
Esperado:
- **1ª limpeza:** `atletas restaurados:` traz qualquer valor de 10 a 5000. Os 10 tocados pelo smoke entram com certeza, e os demais só se o `criado_em` deles for diferente do `atualizado_em` desde a criação. Ela grava a referência.
- `atleta tocado como no vínculo`.
- **2ª limpeza:** `atletas restaurados: 1`.
- `restauração ok`.

O `update` é feito pelo Prisma de propósito, porque reproduz o mesmo caminho do vínculo. O Passo 5b continua valendo: o `nome` é alterado por SQL cru, e o hash continua acusando a mudança.

**P37. Task 37, Passo 5.** Acrescente ao esperado:
> Na 2ª rodada, `[limpeza] atletas restaurados: N`, com N maior que 0: são os atletas que fizeram o vínculo na fw1 da 1ª rodada. As duas linhas `estado inicial` são iguais, inclusive o `usuariosHash`. Se só o `usuariosHash` diferir, alguma coluna mudou de **valor**. Pare e volte ao Arquiteto.

**P38. Fim da Etapa 7, Suposições.** Troque "Se o CA11 da Task 37 acusar deriva só em `usuariosHash`, o fluxo fw1 alterou um atleta…" por:
> A fw1 move só `atualizado_em`, porque o vínculo grava o mesmo telefone, e a preparação restaura essa coluna. Qualquer outra deriva em `usuariosHash` é uma mudança de valor e volta ao Arquiteto.


---

### Task 24: Dados sintéticos puros (`dados-sinteticos.ts`)

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/dados-sinteticos.ts`
- Criar: `BackEnd/src/scripts/lab/__tests__/dados-sinteticos.test.ts`

Proporções do fundo (suposição documentada no código, sem cópia de produção, Spec 4.9). Cada bloco tem:
- 1 evento encerrado e 1 categoria;
- 2.000 usuários, 2.000 pedidos `CONFIRMADO`, 2.000 inscrições `CONFIRMADA` e 2.000 pagamentos PIX `APROVADO`;
- 4.000 e-mails `SENT` (2 por inscrição).

Nada fica `PENDING`, porque o Workers reenfileira esses jobs no boot.

Faixas de índice de CPF, disjuntas entre si: cenário em [0, 100.000), admin em 999.999, fundo a partir de 1.000.000.

- [x] **Passo 1: escrever o teste que falha**

```ts
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isValidCpf } from '../../../utils/cpf.js';
import { ErroLab } from '../erro-lab.js';
import {
  blocoDeFundo, cpfSintetico, DOMINIO_SINTETICO, EMAILS_POR_INSCRICAO, FASES_ESCRITA, montarDadosDoCenario,
  N_USUARIOS_CENARIO, PREFIXO_USUARIO_CENARIO, PRECOS_CENARIO, REGULAMENTO_CENARIO, TAMANHO_BLOCO_FUNDO, usuariosDoCenario,
} from '../dados-sinteticos.js';

describe('cpfSintetico', () => {
  it('gera CPF válido, determinístico e distinto por índice', () => {
    const cpfs = [0, 1, 4999, 999_999, 1_000_000, 1_199_999].map(cpfSintetico);
    for (const cpf of cpfs) expect(isValidCpf(cpf)).toBe(true);
    expect(new Set(cpfs).size).toBe(cpfs.length);
    expect(cpfSintetico(42)).toBe(cpfSintetico(42));
  });

  it('recusa índice fora da faixa', () => {
    expect(() => cpfSintetico(-1)).toThrow(ErroLab);
    expect(() => cpfSintetico(900_000_000)).toThrow(ErroLab);
  });
});

describe('blocoDeFundo (Spec 4.9)', () => {
  const bloco = blocoDeFundo(3, 'admin-id', 50);

  it('mantém as proporções fixas', () => {
    expect(bloco.usuarios).toHaveLength(50);
    expect(bloco.pedidos).toHaveLength(50);
    expect(bloco.inscricoes).toHaveLength(50);
    expect(bloco.pagamentos).toHaveLength(50);
    expect(bloco.emailJobs).toHaveLength(50 * EMAILS_POR_INSCRICAO);
    expect(TAMANHO_BLOCO_FUNDO).toBe(2000);
  });

  it('só gera estados finais (nada que o Workers reprocessaria)', () => {
    expect(new Set(bloco.pedidos.map((p) => p.status))).toEqual(new Set(['CONFIRMADO']));
    expect(new Set(bloco.inscricoes.map((i) => i.status))).toEqual(new Set(['CONFIRMADA']));
    expect(new Set(bloco.pagamentos.map((p) => p.status))).toEqual(new Set(['APROVADO']));
    expect(new Set(bloco.emailJobs.map((e) => e.status))).toEqual(new Set(['SENT']));
  });

  it('insere com o evento aberto e numera as inscrições de 1 a N', () => {
    expect(bloco.evento.status).toBe('INSCRICOES_ABERTAS');
    expect(bloco.evento.possuiKit).toBe(false);
    expect(bloco.inscricoes.map((i) => i.numero)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
  });

  it('usa só dados sintéticos e não colide com o cenário nem com outro bloco', () => {
    const outro = blocoDeFundo(4, 'admin-id', 50);
    const cenario = usuariosDoCenario(50);
    for (const u of bloco.usuarios) {
      expect(u.email.endsWith(`@${DOMINIO_SINTETICO}`)).toBe(true);
      expect(u.email.startsWith(PREFIXO_USUARIO_CENARIO)).toBe(false);
      expect(isValidCpf(u.cpf ?? '')).toBe(true);
    }
    const cpfs = [...bloco.usuarios, ...outro.usuarios, ...cenario].map((u) => u.cpf);
    expect(new Set(cpfs).size).toBe(cpfs.length);
    const ids = [...bloco.inscricoes, ...outro.inscricoes].map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('é determinístico', () => {
    expect(blocoDeFundo(3, 'admin-id', 50).inscricoes[7]).toEqual(bloco.inscricoes[7]);
  });
});

describe('massa do cenário (Spec 4.9)', () => {
  it('usuários do cenário têm prefixo próprio e perfil completo', () => {
    const usuarios = usuariosDoCenario(N_USUARIOS_CENARIO);
    expect(usuarios).toHaveLength(5000);
    for (const u of usuarios.slice(0, 20)) {
      expect(u.email.startsWith(PREFIXO_USUARIO_CENARIO)).toBe(true);
      expect(u.email.endsWith(`@${DOMINIO_SINTETICO}`)).toBe(true);
      expect(u).toMatchObject({ emailVerificado: true, tipo: 'ATLETA', estado: 'DF' });
      expect(u.cep).toBeTruthy();
    }
  });

  it('as fases cabem na quantidade de usuários', () => {
    for (const fase of Object.values(FASES_ESCRITA)) expect(fase.offset + fase.count).toBeLessThanOrEqual(N_USUARIOS_CENARIO);
  });

  it('monta o test-data.json com regulamentoHash, preço, medidas alternadas e token', () => {
    const usuarios = usuariosDoCenario(4).map((u, i) => ({ ...u, id: `u${i}` }));
    const dados = montarDadosDoCenario(
      { eventoId: 'e1', slug: 's1', kitId: 'k1', categoriaId: 'c1', itemKitCamisetaId: 'ik1' },
      usuarios, (id) => `token-${id}`,
    );
    expect(dados.regulamentoHash).toBe(createHash('sha256').update(REGULAMENTO_CENARIO).digest('hex'));
    expect(dados).toMatchObject({ eventoId: 'e1', kitId: 'k1', categoriaId: 'c1', itemKitCamisetaId: 'ik1', tipo: 'INTEIRA', precoEsperado: PRECOS_CENARIO.INTEIRA });
    expect(dados.users.map((u) => u.tamanho)).toEqual(['P', 'M', 'G', 'GG']);
    expect(dados.users[1]).toMatchObject({ id: 'u1', token: 'token-u1', beneficiario: { destino: 'EU', cpf: usuarios[1].cpf, dataNascimento: '1990-06-15' } });
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/dados-sinteticos.test.ts`

Esperado: FAIL com `Failed to load url ../dados-sinteticos.js`.

- [x] **Passo 3: implementar `BackEnd/src/scripts/lab/dados-sinteticos.ts`**

```ts
import { createHash } from 'node:crypto';
import type { Prisma, TipoInscricao } from '@prisma/client';
import { ErroLab } from './erro-lab.js';

/**
 * Dados sintéticos do laboratório (Spec 4.9). Funções puras: os scripts de k6/ gravam o que daqui sai.
 * Nada é cópia de produção. Os tipos Prisma fazem o build acusar campo inexistente.
 */

/** Domínio de todos os e-mails sintéticos; a limpeza grava o cache de domínio dele (desvio nº 9). */
export const DOMINIO_SINTETICO = 'k6test.com.br';
export const EMAIL_ADMIN_LAB = `lab-admin@${DOMINIO_SINTETICO}`;
/** Só os usuários do cenário usam este prefixo; a limpeza remove apenas eles. */
export const PREFIXO_USUARIO_CENARIO = 'k6test';
export const SLUG_EVENTO_CENARIO = 'k6-write-stress-test';
export const PREFIXO_SLUG_FUNDO = 'lab-fundo-';
export const STATUS_FINAL_EVENTO_FUNDO = 'REALIZADO' as const;

// Faixas disjuntas de índice de CPF: cenário [0, 100 000), admin 999 999, fundo a partir de 1 000 000.
const INDICE_CPF_ADMIN = 999_999;
const BASE_CPF_FUNDO = 1_000_000;
const MAX_INDICE_CPF = 899_999_998;

/** CPF com dígitos verificadores válidos, determinístico pelo índice. */
export function cpfSintetico(indice: number): string {
  if (!Number.isInteger(indice) || indice < 0 || indice > MAX_INDICE_CPF) throw new ErroLab(`Índice de CPF fora da faixa: ${indice}`);
  const digitos = String(100_000_001 + indice).split('').map(Number);
  for (const tamanho of [9, 10]) {
    const soma = digitos.slice(0, tamanho).reduce((total, d, i) => total + d * (tamanho + 1 - i), 0);
    const resto = (soma * 10) % 11;
    digitos.push(resto === 10 ? 0 : resto);
  }
  return digitos.join('');
}

const TELEFONE = '61999999999';
const NASCIMENTO = '1990-06-15';
const ENDERECO = { cep: '70000000', logradouro: 'Rua Sintética', numero: '1', bairro: 'Centro', cidade: 'Brasília', estado: 'DF' };

export function dadosAdminLab(): Prisma.UsuarioCreateInput {
  return { email: EMAIL_ADMIN_LAB, nome: 'Admin Laboratório', cpf: cpfSintetico(INDICE_CPF_ADMIN), tipo: 'ADMIN', emailVerificado: true };
}

// ---------------- Volume de fundo ----------------

export const TAMANHO_BLOCO_FUNDO = 2000;
export const EMAILS_POR_INSCRICAO = 2;
const VALOR_FUNDO = 10000;

export interface BlocoDeFundo {
  evento: Prisma.EventoUncheckedCreateInput;
  categoria: Prisma.CategoriaUncheckedCreateInput;
  usuarios: Prisma.UsuarioCreateManyInput[];
  pedidos: Prisma.PedidoCreateManyInput[];
  inscricoes: Prisma.InscricaoCreateManyInput[];
  pagamentos: Prisma.PagamentoCreateManyInput[];
  emailJobs: Prisma.EmailJobCreateManyInput[];
}

/**
 * Um evento encerrado com suas vendas confirmadas. O evento nasce INSCRICOES_ABERTAS porque o gatilho
 * trg_prevent_finalized_event_registration recusa inscrição em evento encerrado; o seed muda o status no fim do bloco.
 */
export function blocoDeFundo(bloco: number, criadoPorId: string, tamanho = TAMANHO_BLOCO_FUNDO): BlocoDeFundo {
  const p = `lab_fundo_${bloco}`;
  const eventoId = `${p}_evt`;
  const categoriaId = `${p}_cat`;
  const dataEvento = new Date(Date.UTC(2025, 0, 1) + bloco * 86_400_000);
  const vendidoEm = new Date(dataEvento.getTime() - 30 * 86_400_000);
  const bruto: BlocoDeFundo = {
    evento: {
      id: eventoId, criadoPorId, slug: `${PREFIXO_SLUG_FUNDO}${bloco}`, titulo: `[LAB] Evento encerrado ${bloco}`,
      descricao: 'Evento sintético do volume de fundo do laboratório.', regulamento: 'Regulamento sintético.',
      dataEvento, localNome: 'Local sintético', endereco: 'Rua Sintética, 1', cidade: 'Brasília', estado: 'DF',
      status: 'INSCRICOES_ABERTAS', possuiKit: false,
    },
    categoria: { id: categoriaId, eventoId, nome: '5 km', distancia: '5 km' },
    usuarios: [], pedidos: [], inscricoes: [], pagamentos: [], emailJobs: [],
  };
  for (let i = 0; i < tamanho; i += 1) {
    const indice = BASE_CPF_FUNDO + bloco * tamanho + i;
    const cpf = cpfSintetico(indice);
    const nome = `Atleta Sintético ${indice}`;
    const email = `${PREFIXO_SLUG_FUNDO}${bloco}-${i}@${DOMINIO_SINTETICO}`;
    const sexo = i % 2 === 0 ? 'M' : 'F';
    const [usuarioId, pedidoId, inscricaoId, pagamentoId] = ['usr', 'ped', 'ins', 'pag'].map((t) => `${p}_${t}_${i}`);
    bruto.usuarios.push({ id: usuarioId, email, nome, cpf, telefone: TELEFONE, dataNascimento: new Date(NASCIMENTO), sexo, ...ENDERECO, emailVerificado: true, tipo: 'ATLETA' });
    bruto.pedidos.push({ id: pedidoId, eventoId, compradorId: usuarioId, status: 'CONFIRMADO', valorBruto: VALOR_FUNDO, valorFinal: VALOR_FUNDO, criadoEm: vendidoEm });
    bruto.inscricoes.push({
      id: inscricaoId, eventoId, categoriaId, pedidoId, usuarioId, nomeAtleta: nome, cpf, email, telefone: TELEFONE,
      dataNascimento: new Date(NASCIMENTO), sexo, valorInscricao: VALOR_FUNDO, valorFinal: VALOR_FUNDO,
      tipoInscricao: 'INTEIRA', status: 'CONFIRMADA', numero: i + 1, confirmadaEm: vendidoEm, criadoEm: vendidoEm,
    });
    bruto.pagamentos.push({ id: pagamentoId, pedidoId, valor: VALOR_FUNDO, valorLiquido: VALOR_FUNDO, metodoPagamento: 'PIX', status: 'APROVADO', criadoEm: vendidoEm });
    for (const type of ['PIX_GERADO', 'INSCRICAO_CONFIRMADA'] as const) {
      bruto.emailJobs.push({ type, to: email, payloadJson: { pedidoId, inscricaoId, eventoId, nome }, status: 'SENT', attempts: 1, sentAt: vendidoEm, scheduledAt: vendidoEm, createdAt: vendidoEm });
    }
  }
  return bruto;
}

// ---------------- Massa do cenário de abertura ----------------

export const N_USUARIOS_CENARIO = 5000;
/** Faixas de usuários por fase do write-test.js (as mesmas do seed anterior). */
export const FASES_ESCRITA = {
  fw1_smoke: { offset: 0, count: 10 },
  fw2_carga: { offset: 10, count: 100 },
  fw3_stress: { offset: 110, count: 500 },
  fw4_pico: { offset: 610, count: 1000 },
  fw5_abertura: { offset: 1610, count: 3000 },
} as const;
export const PRECOS_CENARIO = { INTEIRA: 10000, SOLIDARIA: 6000, MEIA_IDOSO: 5000, MEIA_PCD: 5000, ECONOMICA: 3500 } satisfies Record<TipoInscricao, number>;
/** Medidas alternadas por usuário: a disputa por estoque se espalha como numa abertura real, não numa linha só. */
export const MEDIDAS_CAMISETA = ['P', 'M', 'G', 'GG'] as const;
export const REGULAMENTO_CENARIO = 'Regulamento sintético do laboratório de carga. Sem valor legal.';

export function hashRegulamento(texto: string): string {
  return createHash('sha256').update(texto).digest('hex');
}

export function usuariosDoCenario(quantidade = N_USUARIOS_CENARIO): Prisma.UsuarioCreateManyInput[] {
  return Array.from({ length: quantidade }, (_, i) => {
    const n = String(i + 1).padStart(5, '0');
    return {
      email: `${PREFIXO_USUARIO_CENARIO}${n}@${DOMINIO_SINTETICO}`, nome: `K6 Atleta ${n}`, cpf: cpfSintetico(i),
      telefone: TELEFONE, dataNascimento: new Date(NASCIMENTO), sexo: i % 2 === 0 ? 'M' : 'F', ...ENDERECO,
      emailVerificado: true, tipo: 'ATLETA',
    };
  });
}

export interface IdsDoCenario { eventoId: string; slug: string; kitId: string; categoriaId: string; itemKitCamisetaId: string }
export interface AtletaDoTeste {
  id: string; token: string; tamanho: string;
  beneficiario: { destino: 'EU'; nome: string; email: string; cpf: string; telefone: string; dataNascimento: string; sexo: string };
}
export interface DadosDoCenario extends IdsDoCenario {
  _info: { geradoEm: string; totalUsuarios: number; fases: typeof FASES_ESCRITA };
  tipo: 'INTEIRA'; precoEsperado: number; regulamentoHash: string; users: AtletaDoTeste[];
}

/** Conteúdo do BackEnd/k6/test-data.json consumido pelo write-test.js. */
export function montarDadosDoCenario(
  ids: IdsDoCenario,
  usuarios: Array<Prisma.UsuarioCreateManyInput & { id: string }>,
  assinar: (usuarioId: string) => string,
): DadosDoCenario {
  return {
    _info: { geradoEm: new Date().toISOString(), totalUsuarios: usuarios.length, fases: FASES_ESCRITA },
    ...ids, tipo: 'INTEIRA', precoEsperado: PRECOS_CENARIO.INTEIRA, regulamentoHash: hashRegulamento(REGULAMENTO_CENARIO),
    users: usuarios.map((u, i) => ({
      id: u.id, token: assinar(u.id), tamanho: MEDIDAS_CAMISETA[i % MEDIDAS_CAMISETA.length],
      beneficiario: {
        destino: 'EU', nome: u.nome, email: u.email, cpf: u.cpf ?? '', telefone: u.telefone ?? TELEFONE,
        dataNascimento: NASCIMENTO, sexo: u.sexo ?? 'M',
      },
    })),
  };
}
```

- [x] **Passo 4: rodar e ver passar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/dados-sinteticos.test.ts`

Esperado: PASS, 10 testes.

- [x] **Passo 5: o build confere os campos contra o schema**

Comando (em `BackEnd`): `npm run build`

Esperado: build sem erros. Se o `tsc` acusar um campo inexistente ou um enum inválido num `*CreateManyInput`, o schema mudou: corrija o construtor pelo schema atual e registre a mudança na entrega.

- [ ] **Passo 6:** commit a critério do Pedro.

### Task 25: Seed de fundo (`k6/seed-fundo.ts` e serviço `lab-seed`)

**Arquivos:**
- Criar: `BackEnd/k6/seed-fundo.ts`
- Modificar: `docker-compose.lab.yml`. Acrescentar o serviço `lab-seed` e ampliar o `depends_on` de `lab-backend` e `lab-workers`.

- [x] **Passo 1: provar que o serviço ainda não existe**

Comando: `docker compose -f docker-compose.lab.yml run --rm lab-seed`

Esperado: FAIL com `no such service: lab-seed`.

- [x] **Passo 2: criar `BackEnd/k6/seed-fundo.ts`**

```ts
/**
 * Volume de fundo do laboratório (Spec 4.9): blocos de eventos encerrados até pg_database_size >= LAB_SEED_ALVO_MB.
 * Uma vez por volume: com o alvo atingido, só confere e sai. Retomável: cada bloco é uma transação,
 * e o próximo índice é o número de blocos completos.
 * Uso: serviço lab-seed (role owner no primário). Nunca contra banco remoto (trava banco-local.ts).
 */
import { PrismaClient } from '@prisma/client';
import { exigirBancoLocal } from './banco-local';
import {
  blocoDeFundo, dadosAdminLab, EMAIL_ADMIN_LAB, PREFIXO_SLUG_FUNDO, STATUS_FINAL_EVENTO_FUNDO,
} from '../src/scripts/lab/dados-sinteticos';

exigirBancoLocal();

const ALVO_MB = Number(process.env.LAB_SEED_ALVO_MB ?? '1024');
if (!Number.isInteger(ALVO_MB) || ALVO_MB <= 0) throw new Error(`LAB_SEED_ALVO_MB inválido: ${process.env.LAB_SEED_ALVO_MB}`);

const prisma = new PrismaClient();

async function tamanhoMb(): Promise<number> {
  const [linha] = await prisma.$queryRaw<{ bytes: bigint }[]>`SELECT pg_database_size(current_database()) AS bytes`;
  return Number(linha.bytes) / 1024 / 1024;
}

async function main(): Promise<void> {
  const admin = await prisma.usuario.upsert({ where: { email: EMAIL_ADMIN_LAB }, create: dadosAdminLab(), update: {}, select: { id: true } });
  let bloco = await prisma.evento.count({ where: { slug: { startsWith: PREFIXO_SLUG_FUNDO } } });
  let mb = await tamanhoMb();
  if (mb >= ALVO_MB) {
    console.log(`[seed-fundo] já no alvo: ${bloco} blocos, ${mb.toFixed(0)} MB`);
    return;
  }
  const inicio = Date.now();
  while (mb < ALVO_MB) {
    const b = blocoDeFundo(bloco, admin.id);
    await prisma.$transaction(async (tx) => {
      await tx.evento.create({ data: b.evento });
      await tx.categoria.create({ data: b.categoria });
      await tx.usuario.createMany({ data: b.usuarios });
      await tx.pedido.createMany({ data: b.pedidos });
      await tx.inscricao.createMany({ data: b.inscricoes });
      await tx.pagamento.createMany({ data: b.pagamentos });
      await tx.emailJob.createMany({ data: b.emailJobs });
      await tx.evento.update({ where: { id: b.evento.id }, data: { status: STATUS_FINAL_EVENTO_FUNDO } });
    }, { timeout: 120_000, maxWait: 10_000 });
    bloco += 1;
    mb = await tamanhoMb();
    if (bloco % 10 === 0) console.log(`[seed-fundo] ${bloco} blocos, ${mb.toFixed(0)} MB`);
  }
  console.log(`[seed-fundo] concluído: ${bloco} blocos, ${mb.toFixed(0)} MB em ${Math.round((Date.now() - inicio) / 1000)} s`);
}

main()
  .catch((erro: unknown) => {
    console.error(`[seed-fundo] falha: ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
```

- [x] **Passo 3: acrescentar o serviço depois de `lab-migracao`**

```yaml
  lab-seed:
    # Pontual, fora do caminho medido: volume de fundo sintético, uma vez por volume (Spec 4.9).
    image: contapassos-lab-app:local
    pull_policy: never
    command: ["npx", "tsx", "k6/seed-fundo.ts"]
    restart: "no"
    environment:
      NODE_ENV: test
      PAYMENT_GATEWAY: mock
      DATABASE_URL: postgresql://contapassos_owner:lab-ficticio-Owner-2026-x9Qz7@lab-db-primario:5432/contapassos_lab?sslmode=require
      LAB_SEED_ALVO_MB: ${LAB_SEED_ALVO_MB:-1024}
    networks: [espelho]
    depends_on:
      lab-migracao: { condition: service_completed_successfully }
```

No `depends_on` de `lab-backend` e de `lab-workers`, acrescente:

```yaml
      lab-seed: { condition: service_completed_successfully }
```

Assim a medição nunca começa com o fundo incompleto. Com o alvo já atingido, o seed só confere e sai em segundos (CA2).

- [x] **Passo 4: reconstruir a imagem e rodar com um alvo pequeno, para validar os gatilhos**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml build lab-backend
docker compose -f docker-compose.lab.yml exec -T lab-db-primario psql -U postgres -d contapassos_lab -Atc "SELECT pg_database_size('contapassos_lab') / 1048576"
```

Anote o valor como `B`. Depois rode com o alvo `B + 20` (por exemplo, `LAB_SEED_ALVO_MB=60` se `B` for 40):

```bash
LAB_SEED_ALVO_MB=<B+20> docker compose -f docker-compose.lab.yml run --rm lab-seed
docker compose -f docker-compose.lab.yml exec -T lab-db-primario psql -U postgres -d contapassos_lab -At \
  -c "SELECT count(*) FROM eventos WHERE slug LIKE 'lab-fundo-%' AND status <> 'REALIZADO'" \
  -c "SELECT string_agg(DISTINCT status::text, ',') FROM email_jobs" \
  -c "SELECT string_agg(DISTINCT status::text, ',') FROM pagamentos" \
  -c "SELECT (SELECT count(*) FROM inscricoes WHERE evento_id LIKE 'lab_fundo_%') = 2000 * (SELECT count(*) FROM eventos WHERE slug LIKE 'lab-fundo-%')"
```

Esperado:
- a saída do seed termina com `[seed-fundo] concluído: <n> blocos, <≥ B+20> MB em <s> s`;
- `0` eventos do fundo fora de `REALIZADO`;
- `SENT` como único status de `email_jobs`;
- `APROVADO` como único status de `pagamentos`;
- `t` na conferência das inscrições.

Se um gatilho ou uma constraint recusar a inserção (de inscrição, pagamento ou da mudança para `REALIZADO`), **pare** e volte ao Arquiteto com a mensagem. É uma lacuna de planejamento sobre o modelo de dados. Não desligue gatilhos nem troque para o superusuário.

- [x] **Passo 5: rodar com o alvo padrão e conferir a idempotência**

Comandos:

```bash
docker compose -f docker-compose.lab.yml run --rm lab-seed
docker compose -f docker-compose.lab.yml run --rm lab-seed
docker compose -f docker-compose.lab.yml exec -T lab-db-primario psql -U postgres -d contapassos_lab -Atc "SELECT pg_database_size('contapassos_lab') >= 1024::bigint * 1048576"
docker compose -f docker-compose.lab.yml exec -T lab-db-replica psql -U postgres -d contapassos_lab -Atc "SELECT count(*) FROM eventos WHERE slug LIKE 'lab-fundo-%'"
```

Esperado:
- **1ª execução:** retoma a partir dos blocos do Passo 4 e termina com `concluído: … MB` igual ou acima de 1024. Registre o tempo.
- **2ª execução:** `[seed-fundo] já no alvo: …` em poucos segundos.
- `t`.
- Na réplica, o mesmo número de blocos da 1ª execução: o fundo foi replicado.

- [x] **Passo 6: subida completa com o seed na cadeia**

Comandos:

```bash
docker compose -f docker-compose.lab.yml up -d --wait
docker compose -f docker-compose.lab.yml ps -a --format '{{.Service}} {{.Status}}' | grep -E 'lab-seed|lab-backend'
```

Esperado: `lab-seed` termina em `Exited (0)`, e as 2 linhas de `lab-backend` aparecem `(healthy)`.

- [x] **Passo 7: regressão**

Comandos (em `BackEnd`): `npm test` e `npm run build`

Esperado: PASS e build sem erros.

- [ ] **Passo 8:** commit a critério do Pedro.

**Suposições das Tasks 24–25**, não verificadas por execução:
- O Prisma divide sozinho os `createMany` de 2.000 linhas para respeitar o limite de parâmetros do PostgreSQL.
- A inserção direta de inscrições `CONFIRMADA` com `numero` e `confirmadaEm` passa pelos gatilhos, desde que o evento esteja aberto. O Passo 4 da Task 25 valida isso com um alvo pequeno antes do volume inteiro, e a orientação de parada está no próprio passo.
- O tempo do seed de 1 GB fica na ordem de minutos (cerca de 100 blocos). O valor real fica registrado na entrega.

### Task 26: Massa do cenário (`k6/cenario-escrita.ts`, `k6/seed-write-test.ts` reescrito e serviço `lab-limpeza`)

**Arquivos:**
- Criar: `BackEnd/k6/cenario-escrita.ts`
- Reescrever: `BackEnd/k6/seed-write-test.ts`
- Modificar: `docker-compose.lab.yml`, com o serviço `lab-limpeza`.

- [x] **Passo 1: provar que o serviço não existe e que o seed atual está quebrado**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml run --rm lab-limpeza npx tsx k6/seed-write-test.ts
grep -c "vagasTotal\|valor: cat.valor" BackEnd/k6/seed-write-test.ts
```

Esperado: FAIL com `no such service: lab-limpeza`, e `2` ou mais. O seed ainda usa `Categoria.valor` e `vagasTotal`, que não existem mais no schema.

- [x] **Passo 2: criar `BackEnd/k6/cenario-escrita.ts`**

```ts
/**
 * Massa do cenário de abertura (Spec 4.9): remoção e recriação. Usado por seed-write-test.ts e
 * cleanup-write-test.ts. Os dados vêm de src/scripts/lab/dados-sinteticos.ts (tipados e testados).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PrismaClient, TipoInscricao } from '@prisma/client';
import jwt from 'jsonwebtoken';
import {
  dadosAdminLab, DOMINIO_SINTETICO, EMAIL_ADMIN_LAB, MEDIDAS_CAMISETA, montarDadosDoCenario, N_USUARIOS_CENARIO,
  PRECOS_CENARIO, PREFIXO_USUARIO_CENARIO, REGULAMENTO_CENARIO, SLUG_EVENTO_CENARIO, usuariosDoCenario,
  type DadosDoCenario,
} from '../src/scripts/lab/dados-sinteticos';

/** Já no .gitignore; fora da imagem pelo .dockerignore. */
export const CAMINHO_TEST_DATA = join(process.cwd(), 'k6', 'test-data.json');
const DO_CENARIO = { startsWith: PREFIXO_USUARIO_CENARIO, endsWith: `@${DOMINIO_SINTETICO}` };

export interface Remocao { pagamentos: number; inscricoes: number; pedidos: number; emailJobs: number; usuarios: number }

/**
 * Remove tudo o que uma rodada cria no evento do cenário, e o próprio evento (a cascata leva categoria, kit,
 * itens e lotes). Ordem pelas FKs: payment_allocations é RESTRICT; inscrições e pedidos não têm cascata a partir do evento.
 * Os e-mails do cenário saem também: os PENDING seriam reenfileirados pelo Workers no boot da rodada seguinte.
 */
export async function removerCenario(prisma: PrismaClient): Promise<Remocao> {
  const evento = await prisma.evento.findUnique({ where: { slug: SLUG_EVENTO_CENARIO }, select: { id: true } });
  return prisma.$transaction(async (tx) => {
    const r: Remocao = { pagamentos: 0, inscricoes: 0, pedidos: 0, emailJobs: 0, usuarios: 0 };
    if (evento) {
      const doEvento = { OR: [{ pedido: { eventoId: evento.id } }, { inscricao: { eventoId: evento.id } }] };
      await tx.paymentAllocation.deleteMany({ where: { pagamento: doEvento } });
      r.pagamentos = (await tx.pagamento.deleteMany({ where: doEvento })).count;
      r.inscricoes = (await tx.inscricao.deleteMany({ where: { eventoId: evento.id } })).count;
      r.pedidos = (await tx.pedido.deleteMany({ where: { eventoId: evento.id } })).count;
      await tx.evento.delete({ where: { id: evento.id } });
    }
    r.emailJobs = (await tx.emailJob.deleteMany({ where: { to: DO_CENARIO } })).count;
    r.usuarios = (await tx.usuario.deleteMany({ where: { email: DO_CENARIO } })).count;
    return r;
  }, { timeout: 120_000, maxWait: 10_000 });
}

/** Evento aberto com kit (5 tipos, Camiseta em 4 medidas, lote ativo), N atletas com perfil completo e JWT de 24 h. */
export async function criarCenario(prisma: PrismaClient, segredoJwt: string): Promise<DadosDoCenario> {
  const n = N_USUARIOS_CENARIO;
  const admin = await prisma.usuario.upsert({ where: { email: EMAIL_ADMIN_LAB }, create: dadosAdminLab(), update: {}, select: { id: true } });
  // Mesma ordem das fixtures de vínculo: o evento nasce sem kit, ganha categoria, passa a exigir kit e só então recebe o kit.
  const evento = await prisma.evento.create({
    data: {
      criadoPorId: admin.id, slug: SLUG_EVENTO_CENARIO, titulo: '[K6] Abertura de inscrições',
      descricao: 'Evento sintético do laboratório de carga.', regulamento: REGULAMENTO_CENARIO,
      dataEvento: new Date(Date.now() + 180 * 86_400_000), localNome: 'Local sintético', endereco: 'Rua Sintética, 1',
      cidade: 'Brasília', estado: 'DF', status: 'INSCRICOES_ABERTAS', possuiKit: false,
    },
    select: { id: true, slug: true },
  });
  const categoria = await prisma.categoria.create({ data: { eventoId: evento.id, nome: '5 km', distancia: '5 km' }, select: { id: true } });
  await prisma.evento.update({ where: { id: evento.id }, data: { possuiKit: true } });
  const kit = await prisma.kit.create({ data: { eventoId: evento.id, nome: 'Kit abertura', valor: PRECOS_CENARIO.INTEIRA, economicaLigada: true }, select: { id: true } });
  // O gatilho de kits cria as 5 linhas de kit_tipos_inscricao; a cota de cada tipo cobre todos os atletas.
  await prisma.kitTipoInscricao.updateMany({ where: { kitId: kit.id }, data: { quantidade: n } });
  const camiseta = await prisma.itemEvento.create({
    data: {
      eventoId: evento.id, nome: 'Camiseta', temTamanhos: true,
      tamanhos: { create: MEDIDAS_CAMISETA.map((nome, ordem) => ({ nome, ordem, quantidadeTotal: n, quantidadeUsada: 0 })) },
    },
    select: { id: true },
  });
  const itemKit = await prisma.itemKit.create({ data: { kitId: kit.id, nome: 'Camiseta', temTamanhos: true, itemEventoId: camiseta.id, ordem: 0 }, select: { id: true } });
  await prisma.loteKit.create({
    data: {
      kitId: kit.id, numero: 1, valor: PRECOS_CENARIO.INTEIRA, inicioEm: new Date(Date.now() - 60_000),
      precos: { create: (Object.keys(PRECOS_CENARIO) as TipoInscricao[]).map((tipo) => ({ tipo, valor: PRECOS_CENARIO[tipo] })) },
    },
  });
  await prisma.usuario.createMany({ data: usuariosDoCenario(n) });
  const usuarios = await prisma.usuario.findMany({
    where: { email: DO_CENARIO }, orderBy: { email: 'asc' },
    select: { id: true, email: true, nome: true, cpf: true, telefone: true, sexo: true },
  });
  return montarDadosDoCenario(
    { eventoId: evento.id, slug: evento.slug, kitId: kit.id, categoriaId: categoria.id, itemKitCamisetaId: itemKit.id },
    usuarios,
    (sub) => jwt.sign({ sub, tipo: 'ATLETA' }, segredoJwt, { expiresIn: '24h' }),
  );
}

export function gravarDadosDoCenario(dados: DadosDoCenario): void {
  writeFileSync(CAMINHO_TEST_DATA, JSON.stringify(dados, null, 2));
}
```

- [x] **Passo 3: reescrever `BackEnd/k6/seed-write-test.ts`** (substitui o arquivo inteiro)

```ts
/**
 * Recria só a massa do cenário de abertura e grava BackEnd/k6/test-data.json (Spec 4.9).
 * No laboratório: docker compose -f docker-compose.lab.yml run --rm lab-limpeza npx tsx k6/seed-write-test.ts
 * O estado inicial completo de cada rodada (Redis, CHECKPOINT, réplica) é o cleanup-write-test.ts.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { exigirBancoLocal } from './banco-local';
import { CAMINHO_TEST_DATA, criarCenario, gravarDadosDoCenario, removerCenario } from './cenario-escrita';

exigirBancoLocal();

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const segredo = process.env.JWT_ACCESS_SECRET;
  if (!segredo) throw new Error('JWT_ACCESS_SECRET não definido (precisa ser o mesmo do backend testado)');
  const removidos = await removerCenario(prisma);
  const dados = await criarCenario(prisma, segredo);
  gravarDadosDoCenario(dados);
  console.log(`[cenario] removidos: ${JSON.stringify(removidos)}`);
  console.log(`[cenario] criados: evento ${dados.slug}, ${dados.users.length} usuários; dados em ${CAMINHO_TEST_DATA}`);
}

main()
  .catch((erro: unknown) => {
    console.error(`[cenario] falha: ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
```

- [x] **Passo 4: acrescentar o serviço depois de `lab-seed`**

```yaml
  lab-limpeza:
    # Pontual, fora do caminho medido: estado inicial padronizado de cada rodada e massa do cenário (Spec 4.9).
    # Herda o env fictício do app para usar o MESMO JWT_ACCESS_SECRET e os mesmos Redis do backend testado.
    image: contapassos-lab-app:local
    pull_policy: never
    command: ["npx", "tsx", "k6/cleanup-write-test.ts"]
    restart: "no"
    environment:
      <<: *app-env
      DATABASE_URL: postgresql://contapassos_owner:lab-ficticio-Owner-2026-x9Qz7@lab-db-primario:5432/contapassos_lab?sslmode=require
      DATABASE_REPLICA_URL: postgresql://contapassos_owner:lab-ficticio-Owner-2026-x9Qz7@lab-db-replica:5432/contapassos_lab?sslmode=require
      # Só para CHECKPOINT e ANALYZE: o owner não tem pg_checkpoint.
      LAB_SUPERUSUARIO_URL: postgresql://postgres:lab-ficticio-Superuser-2026-x9Q@lab-db-primario:5432/contapassos_lab?sslmode=require
    volumes:
      # O test-data.json gerado precisa chegar ao host, onde o lab-k6 o lê.
      - ./BackEnd/k6:/app/k6
    networks: [espelho]
    depends_on:
      lab-seed: { condition: service_completed_successfully }
```

- [x] **Passo 5: reconstruir a imagem e gerar o cenário duas vezes**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml build lab-backend
docker compose -f docker-compose.lab.yml run --rm lab-limpeza npx tsx k6/seed-write-test.ts
docker compose -f docker-compose.lab.yml run --rm lab-limpeza npx tsx k6/seed-write-test.ts
node -e "const d=require('./BackEnd/k6/test-data.json');console.log(d.users.length, /^[a-f0-9]{64}$/.test(d.regulamentoHash), d.tipo, d.precoEsperado, new Set(d.users.map(u=>u.tamanho)).size, d.users[0].beneficiario.email)"
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4100/api/eventos/k6-write-stress-test
```

Esperado:
- **1ª execução:** `[cenario] removidos: {"pagamentos":0,"inscricoes":0,"pedidos":0,"emailJobs":0,"usuarios":0}` e `[cenario] criados: evento k6-write-stress-test, 5000 usuários; …`.
- **2ª execução:** `"usuarios":5000` nos removidos, e de novo `5000 usuários` criados. Isso prova que a remoção e a recriação funcionam com o evento já existente.
- `5000 true INTEIRA 10000 4 k6test00001@k6test.com.br`.
- `200` na página do evento, pela borda.

Se a remoção falhar por FK ou por gatilho (por exemplo, `exigir_precos_lote` na cascata dos lotes), **pare** e volte ao Arquiteto com a mensagem. Não desligue gatilhos.

O fluxo completo de inscrição sobre esta massa (conferir, vincular, checkout e QR) é provado pela fase fw1 na Parte 5 (CA9).

- [ ] **Passo 6:** commit a critério do Pedro. O `test-data.json` não entra, porque já está no `.gitignore`.

### Task 27: Estado inicial padronizado (`k6/cleanup-write-test.ts` reescrito), desvio nº 9 e CA11

**Arquivos:**
- Reescrever: `BackEnd/k6/cleanup-write-test.ts`

- [x] **Passo 1: provar que a limpeza atual não serve**

Comando: `docker compose -f docker-compose.lab.yml run --rm lab-limpeza`

Esperado: FAIL. O script atual usa `categoria.deleteMany`, apaga o `test-data.json` e não mexe em Redis nem na réplica, então não imprime `[limpeza] estado inicial:`. Pode também falhar antes, pelo modelo antigo.

- [x] **Passo 2: reescrever `BackEnd/k6/cleanup-write-test.ts`** (substitui o arquivo inteiro)

```ts
/**
 * Estado inicial padronizado de cada rodada do laboratório (Spec 4.9, CA11):
 *   1. remove e recria a massa do cenário (e grava k6/test-data.json);
 *   2. FLUSHALL nos dois Redis e grava o cache do domínio sintético (desvio nº 9);
 *   3. CHECKPOINT e ANALYZE no primário;
 *   4. espera a réplica reproduzir todo o WAL até aqui.
 * Depois dele, reinicie lab-backend e lab-workers: o FLUSHALL apaga os agendadores do BullMQ registrados no boot.
 * Uso: serviço lab-limpeza (npm run lab:run faz tudo isso). Nunca contra banco ou Redis remotos.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { assertLocalUrl } from '../scripts/local-environment.mjs';
import { exigirBancoLocal } from './banco-local';
import { criarCenario, gravarDadosDoCenario, removerCenario } from './cenario-escrita';
import { DOMINIO_SINTETICO, PREFIXO_USUARIO_CENARIO, SLUG_EVENTO_CENARIO } from '../src/scripts/lab/dados-sinteticos';

exigirBancoLocal();
for (const chave of ['DATABASE_REPLICA_URL', 'LAB_SUPERUSUARIO_URL', 'REDIS_URL', 'RATE_LIMIT_REDIS_URL']) assertLocalUrl(chave, process.env[chave], true);

/**
 * Desvio nº 9 (Spec 5.2; manifesto: lab-redis-geral.email-domain:v1:k6test.com.br). A rede do espelho não tem DNS
 * externo; sem esta chave a validação MX do e-mail cairia em "unavailable" a cada inscrição. Mesmo formato e TTL
 * que email-validation.service.ts grava após uma consulta DNS válida.
 */
const CHAVE_DOMINIO = `email-domain:v1:${DOMINIO_SINTETICO}`;
const VALOR_DOMINIO = JSON.stringify({ status: 'valid' });
const TTL_DOMINIO_S = 86_400;
const ESPERA_REPLICA_MS = 60_000;

const primario = new PrismaClient();
const superusuario = new PrismaClient({ datasourceUrl: process.env.LAB_SUPERUSUARIO_URL });
const replica = new PrismaClient({ datasourceUrl: process.env.DATABASE_REPLICA_URL });

async function limparRedis(): Promise<{ geral: number; rateLimit: number; ttlDominio: number }> {
  const geral = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: 1 });
  const rateLimit = new Redis(process.env.RATE_LIMIT_REDIS_URL!, { maxRetriesPerRequest: 1 });
  try {
    await Promise.all([geral.flushall(), rateLimit.flushall()]);
    await geral.set(CHAVE_DOMINIO, VALOR_DOMINIO, 'EX', TTL_DOMINIO_S);
    return { geral: await geral.dbsize(), rateLimit: await rateLimit.dbsize(), ttlDominio: await geral.ttl(CHAVE_DOMINIO) };
  } finally {
    geral.disconnect();
    rateLimit.disconnect();
  }
}

async function esperarReplica(): Promise<number> {
  const [{ lsn }] = await primario.$queryRaw<{ lsn: string }[]>`SELECT pg_current_wal_lsn()::text AS lsn`;
  const inicio = Date.now();
  while (Date.now() - inicio < ESPERA_REPLICA_MS) {
    const [{ ok }] = await replica.$queryRaw<{ ok: boolean }[]>`SELECT pg_last_wal_replay_lsn() >= ${lsn}::pg_lsn AS ok`;
    if (ok) return Date.now() - inicio;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`réplica não alcançou ${lsn} em ${ESPERA_REPLICA_MS / 1000} s`);
}

async function contarCenario() {
  const evento = await primario.evento.findUniqueOrThrow({ where: { slug: SLUG_EVENTO_CENARIO }, select: { id: true } });
  const doCenario = { startsWith: PREFIXO_USUARIO_CENARIO, endsWith: `@${DOMINIO_SINTETICO}` };
  const [usuarios, pedidos, inscricoes, pagamentos, emailJobs] = await Promise.all([
    primario.usuario.count({ where: { email: doCenario } }),
    primario.pedido.count({ where: { eventoId: evento.id } }),
    primario.inscricao.count({ where: { eventoId: evento.id } }),
    primario.pagamento.count({ where: { OR: [{ pedido: { eventoId: evento.id } }, { inscricao: { eventoId: evento.id } }] } }),
    primario.emailJob.count({ where: { to: doCenario } }),
  ]);
  return { usuarios, pedidos, inscricoes, pagamentos, emailJobs };
}

async function main(): Promise<void> {
  const segredo = process.env.JWT_ACCESS_SECRET;
  if (!segredo) throw new Error('JWT_ACCESS_SECRET não definido');
  const removidos = await removerCenario(primario);
  gravarDadosDoCenario(await criarCenario(primario, segredo));
  const redis = await limparRedis();
  await superusuario.$executeRawUnsafe('CHECKPOINT');
  await superusuario.$executeRawUnsafe('ANALYZE');
  const esperaReplicaMs = await esperarReplica();
  // Linha única e estável: o CA11 e o lab:run comparam rodadas por ela.
  console.log(`[limpeza] removidos: ${JSON.stringify(removidos)}`);
  console.log(`[limpeza] estado inicial: ${JSON.stringify({ ...(await contarCenario()), redisGeralChaves: redis.geral, redisRateLimitChaves: redis.rateLimit, ttlDominioAcimaDe86000: redis.ttlDominio > 86_000 })}`);
  console.log(`[limpeza] réplica em dia após ${esperaReplicaMs} ms`);
}

main()
  .catch((erro: unknown) => {
    console.error(`[limpeza] falha: ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exitCode = 1;
  })
  .finally(() => Promise.all([primario.$disconnect(), superusuario.$disconnect(), replica.$disconnect()]));
```

- [x] **Passo 3: rodar e ver passar**

Comando: `docker compose -f docker-compose.lab.yml run --rm lab-limpeza`

Esperado:
- `[limpeza] estado inicial: {"usuarios":5000,"pedidos":0,"inscricoes":0,"pagamentos":0,"emailJobs":0,"redisGeralChaves":1,"redisRateLimitChaves":0,"ttlDominioAcimaDe86000":true}`;
- `[limpeza] réplica em dia após <n> ms`, com `n` abaixo de 60.000.

- [x] **Passo 4: conferir a chave do desvio nº 9 de fora do script**

Comandos:

```bash
docker compose -f docker-compose.lab.yml exec -T lab-redis-geral redis-cli GET email-domain:v1:k6test.com.br
docker compose -f docker-compose.lab.yml exec -T lab-redis-geral redis-cli TTL email-domain:v1:k6test.com.br
```

Esperado: `{"status":"valid"}` e um número maior que `86000`.

- [x] **Passo 5: CA11, duas rodadas partem do mesmo estado mesmo com sujeira entre elas**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml run --rm lab-limpeza | grep 'estado inicial' > /tmp/ca11-a.txt
docker compose -f docker-compose.lab.yml run --rm --no-deps lab-limpeza npx tsx -e "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();(async()=>{const e=await p.evento.findUniqueOrThrow({where:{slug:'k6-write-stress-test'}});await p.pedido.create({data:{eventoId:e.id,status:'RASCUNHO',valorBruto:0,valorFinal:0}});await p.emailJob.create({data:{type:'PIX_GERADO',to:'k6test00001@k6test.com.br',payloadJson:{},status:'PENDING'}});await p.\$disconnect();console.log('sujeira criada')})()"
docker compose -f docker-compose.lab.yml exec -T lab-redis-geral redis-cli SET sujeira 1
docker compose -f docker-compose.lab.yml exec -T lab-redis-rate-limit redis-cli SET sujeira 1
docker compose -f docker-compose.lab.yml run --rm lab-limpeza | grep 'estado inicial' > /tmp/ca11-b.txt
diff /tmp/ca11-a.txt /tmp/ca11-b.txt && echo "CA11 ok"
```

Esperado: `sujeira criada`, `OK`, `OK` e `CA11 ok`. As duas linhas `estado inicial` são idênticas, o que prova a mesma contagem do cenário, o Redis sem nada além da chave do desvio nº 9 e o TTL correto. Registre as duas linhas na entrega.

O CA11 completo, com duas rodadas reais da mesma fase do k6, é repetido no aceite (Parte 5).

- [x] **Passo 6: depois da limpeza, reiniciar o app recria os agendadores do BullMQ**

Comandos:

```bash
docker compose -f docker-compose.lab.yml exec -T lab-redis-geral redis-cli --scan --pattern 'bull:expiration:*' | wc -l
docker compose -f docker-compose.lab.yml restart lab-workers lab-backend
docker compose -f docker-compose.lab.yml up -d --wait lab-backend
sleep 15
docker compose -f docker-compose.lab.yml exec -T lab-redis-geral redis-cli --scan --pattern 'bull:expiration:*' | wc -l
docker compose -f docker-compose.lab.yml exec -T lab-redis-geral redis-cli EXISTS email-domain:v1:k6test.com.br
```

Esperado:
- `0` logo após a limpeza;
- depois do reinício, `1` ou mais, porque o Workers registrou de novo o agendador `expiration`;
- `1`: o reinício não apaga a chave do desvio.

Esse reinício faz parte do `lab:run` (Task 34).

- [x] **Passo 7: regressão e preflight**

Comandos (na raiz e em `BackEnd`):
- reexecutar o comando do Passo 12 da Task 18 (preflight e conformidade);
- `npm test`;
- `npm run build`.

Esperado: `[]` e `[]`, PASS e build sem erros. `lab-seed` e `lab-limpeza` são auxiliares no manifesto e não acusam divergência.

- [ ] **Passo 8:** commit a critério do Pedro.

---

## Fim da Etapa 7

A partir daqui, o revisor avalia as Tasks 24–27. A entrega da etapa precisa trazer:
- o tempo e o tamanho final do seed de fundo, com o número de blocos;
- as duas linhas `estado inicial` do CA11, além do `GET` e do `TTL` da chave do desvio nº 9;
- a contagem dos agendadores do BullMQ antes e depois do reinício;
- qualquer ajuste feito por mudança do schema em `dados-sinteticos.ts` (Passo 5 da Task 24).

**Suposições das Tasks 26–27**, não verificadas por execução:
- O filtro de relação `pagamento: { OR: [...] }` em `paymentAllocation.deleteMany` é aceito pelo Prisma 5.22 para relação obrigatória. Se não for, a forma equivalente é `pagamento: { is: { OR: [...] } }`.
- A cascata `eventos → kits → lotes_kit → lote_kit_precos` não é barrada pelo gatilho adiado `exigir_precos_lote`. O Passo 5 da Task 26 prova isso, com a orientação de parada se falhar.
- As linhas imutáveis de `auditoria_vagas_kit` geradas a cada recriação do kit se acumulam entre as rodadas: algumas linhas por rodada, sem efeito relevante no volume de cerca de 1 GB. Fica declarado.

---

## Etapa 8: Cenários k6

### Task 28: Emulação da Vercel (`k6/borda-vercel.js`, T6)

**Arquivos:**
- Criar: `BackEnd/k6/borda-vercel.js`
- Criar: `BackEnd/src/scripts/lab/__tests__/borda-vercel.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

// Módulo do k6 fora de src: importado como na Task 1 (alvo-local.js).
type Borda = {
  ORIGEM_LAB: string;
  ipDoVu: (vuId: number) => string;
  cabecalhosDaBorda: (opcoes: { vuId: number; segredo: string | undefined; ipFixo?: string }) => Record<string, string>;
};
let borda: Borda;

beforeAll(async () => {
  (globalThis as { __ENV?: Record<string, string> }).__ENV = {};
  borda = await import(pathToFileURL(path.join(process.cwd(), 'k6', 'borda-vercel.js')).href) as Borda;
});

function dentroDe198_18_0_0_15(ip: string): boolean {
  const partes = ip.split('.').map(Number);
  return partes.length === 4 && partes.every((p) => Number.isInteger(p) && p >= 0 && p <= 255)
    && partes[0] === 198 && (partes[1] === 18 || partes[1] === 19);
}

describe('borda-vercel (T6, Spec 4.10)', () => {
  it('dá um IP válido em 198.18.0.0/15, distinto por VU', () => {
    const ips = Array.from({ length: 5000 }, (_, i) => borda.ipDoVu(i + 1));
    for (const ip of ips) expect(dentroDe198_18_0_0_15(ip)).toBe(true);
    expect(new Set(ips).size).toBe(5000);
  });

  it('é determinístico e cobre o /15 inteiro', () => {
    expect(borda.ipDoVu(1)).toBe('198.18.0.1');
    expect(borda.ipDoVu(1)).toBe(borda.ipDoVu(1));
    expect(borda.ipDoVu(65_536)).toBe('198.19.0.0');
    expect(borda.ipDoVu(131_070)).toBe('198.19.255.254');
  });

  it('recusa VU fora da faixa', () => {
    expect(() => borda.ipDoVu(0)).toThrow();
    expect(() => borda.ipDoVu(131_071)).toThrow();
  });

  it('monta os cabeçalhos do /api da Vercel com o segredo e a Origin do laboratório', () => {
    expect(borda.cabecalhosDaBorda({ vuId: 7, segredo: 's' })).toEqual({
      'x-cp-client-ip': '198.18.0.7', 'x-cp-proxy-secret': 's', Origin: 'https://contapassos.invalid',
    });
    expect(borda.ORIGEM_LAB).toBe('https://contapassos.invalid');
  });

  it('aceita IP fixo (prova do rate limit por IP, CA12) e exige o segredo', () => {
    expect(borda.cabecalhosDaBorda({ vuId: 7, segredo: 's', ipFixo: '198.18.255.1' })['x-cp-client-ip']).toBe('198.18.255.1');
    expect(() => borda.cabecalhosDaBorda({ vuId: 7, segredo: undefined })).toThrow(/LAB_PROXY_SECRET/);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/borda-vercel.test.ts`

Esperado: FAIL ao carregar `k6/borda-vercel.js`, porque o arquivo não existe.

- [x] **Passo 3: implementar `BackEnd/k6/borda-vercel.js`**

```js
/**
 * Emulação do /api da Vercel no laboratório (Spec 4.10). Em produção, a Vercel repassa ao backend o IP do
 * navegador em x-cp-client-ip com o segredo compartilhado em x-cp-proxy-secret (client-ip.service.ts). Sem isso,
 * todos os VUs pareceriam um só IP e o rate limit por IP distorceria o teste.
 * IPs do bloco 198.18.0.0/15 (RFC 2544, reservado para testes), um por VU, determinísticos.
 */

export const ORIGEM_LAB = 'https://contapassos.invalid';
const TAMANHO_DO_BLOCO = 131_072; // 2^17 endereços em 198.18.0.0/15

/** VU 1 → 198.18.0.1; vai até 198.19.255.254 (sem o primeiro nem o último endereço do bloco). */
export function ipDoVu(vuId) {
  if (!Number.isInteger(vuId) || vuId < 1 || vuId > TAMANHO_DO_BLOCO - 2) {
    throw new Error(`vuId fora da faixa de 198.18.0.0/15: ${vuId}`);
  }
  return `198.${18 + (vuId >> 16)}.${(vuId >> 8) & 255}.${vuId & 255}`;
}

/** Cabeçalhos que a Vercel acrescenta; ipFixo serve só para provar o rate limit por IP (CA12). */
export function cabecalhosDaBorda({ vuId, segredo, ipFixo }) {
  if (!segredo) throw new Error('LAB_PROXY_SECRET ausente: sem ele o backend ignora o IP informado');
  return { 'x-cp-client-ip': ipFixo || ipDoVu(vuId), 'x-cp-proxy-secret': segredo, Origin: ORIGEM_LAB };
}
```

- [x] **Passo 4: rodar e ver passar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/borda-vercel.test.ts`

Esperado: PASS, 5 testes.

- [x] **Passo 5: o segredo do k6 é o mesmo do backend (fonte única no compose)**

No `docker-compose.lab.yml`:
- dentro de `x-app-env`, troque a linha `PROXY_CLIENT_IP_SECRET: lab-ficticio-proxy-client-ip-secret-com-mais-de-48-bytes` por `PROXY_CLIENT_IP_SECRET: &segredo-proxy lab-ficticio-proxy-client-ip-secret-com-mais-de-48-bytes`;
- no `environment` do serviço `lab-k6` (criado na Task 23b), acrescente as duas linhas abaixo:

```yaml
      BASE_URL: http://lab-borda
      LAB_PROXY_SECRET: *segredo-proxy
```

O k6 lê as variáveis de ambiente do container em `__ENV`.

Comando: `docker compose -f docker-compose.lab.yml config --format json | node -e "const c=JSON.parse(require('fs').readFileSync(0,'utf8')).services;console.log(c['lab-k6'].environment.LAB_PROXY_SECRET===c['lab-backend'].environment.PROXY_CLIENT_IP_SECRET)"`

Esperado: `true`.

- [ ] **Passo 6:** commit a critério do Pedro.

### Task 29: Leitura (`k6/stress-test.js`) com a emulação da borda

**Arquivos:**
- Modificar: `BackEnd/k6/stress-test.js`

- [x] **Passo 1: provar que o script atual não roda no k6 1.6.1 e não emula a Vercel**

Comando (na raiz): `docker compose -f docker-compose.lab.yml run --rm -T lab-k6 run --quiet --vus 1 --iterations 1 stress-test.js; echo "codigo=$?"`

Esperado: FAIL com erro de threshold (`cp_duplicata_duration` sem métrica) e `codigo` diferente de 0.

- [x] **Passo 2: alterar `BackEnd/k6/stress-test.js`**

1. Nos imports, depois de `import { exigirAlvoLocal } from './alvo-local.js';`, acrescente:

```js
import exec from 'k6/execution';
import { cabecalhosDaBorda } from './borda-vercel.js';
```

2. Depois de `const SCENARIO = __ENV.SCENARIO || 'f1_smoke';`, acrescente:

```js
// Emulação do /api da Vercel (Spec 4.10): um IP por VU e o segredo do proxy.
function cabecalhos() {
  return cabecalhosDaBorda({ vuId: exec.vu.idInTest, segredo: __ENV.LAB_PROXY_SECRET, ipFixo: __ENV.LAB_IP_FIXO });
}
```

3. Em `thresholds`, remova a linha `cp_duplicata_duration: ['p(95)<1500'],`. A métrica não existe no script, e o k6 1.x recusa threshold sobre métrica inexistente.

4. Nas duas chamadas `http.get`, inclua os cabeçalhos:

```js
    const r = http.get(`${BASE_URL}/api/eventos`, { headers: cabecalhos(), tags: { name: 'eventos_list' } });
```

```js
    const r = http.get(`${BASE_URL}/api/eventos/${slug}`, { headers: cabecalhos(), tags: { name: 'evento_detalhe' } });
```

5. No comentário de uso do topo, troque a linha "Para ver no Grafana local…" por:

```js
 *   No laboratório: npm run lab:run -- --cenario=leitura --fase=f1_smoke (BASE_URL=http://lab-borda, saída no InfluxDB do lab).
```

- [x] **Passo 3: rodar e ver passar**

Comando: `docker compose -f docker-compose.lab.yml run --rm -T lab-k6 run --quiet --vus 2 --iterations 4 stress-test.js; echo "codigo=$?"`

Esperado:
- no resumo, `checks` em 100% (`eventos 200`, `retornou eventos`, `detalhe 200`, `tem categorias`);
- `http_req_failed` em 0,00%;
- `codigo=0`.

- [x] **Passo 4: o backend usou o IP emulado**

Comando:

```bash
docker compose -f docker-compose.lab.yml logs --since 2m lab-backend | grep -c '198\.18\.'
```

Esperado: `1` ou mais. O IP do VU aparece nos logs de requisição, então a origem `proxy-vercel` foi aceita.

Se der `0`, confira o nome do campo de IP nos logs com `docker compose … logs --since 2m lab-backend | tail -5` e registre. Os 429 do CA12 vão provar o rate limit por IP no aceite.

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 30: Abertura de inscrições (`k6/write-test.js` reescrito no fluxo de pedidos)

**Arquivos:**
- Reescrever: `BackEnd/k6/write-test.js`

- [x] **Passo 1: provar que o script atual está quebrado**

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml run --rm lab-limpeza
docker compose -f docker-compose.lab.yml run --rm -T lab-k6 run --quiet -e SCENARIO=fw1_smoke write-test.js; echo "codigo=$?"
```

Esperado: FAIL. O script atual chama `POST /api/inscricoes`, que responde `410 USE_PEDIDOS_API` (`inscricoes.routes.ts:720-722`), e lê `testData.categorias`, que o novo `test-data.json` não tem. Saem erros, thresholds reprovados e `codigo` diferente de 0.

- [x] **Passo 2: reescrever `BackEnd/k6/write-test.js`** (substitui o arquivo inteiro)

```js
/**
 * k6 — Abertura de inscrições do Conta Passos, no fluxo de pedidos (Spec 4.10).
 *   1. POST /api/pedidos/conferir-selecao
 *   2. POST /api/pedidos/vincular
 *   3. POST /api/pedidos/:id/checkout (PIX)
 *   4. GET /api/pedidos/:id como a página: 1ª em 3 s, depois a cada 5 s, até o QR ou o teto de 120 s.
 *
 * Dados: k6/test-data.json, gerado pela limpeza do laboratório (lab-limpeza). Usuários por fase sem sobreposição
 * (FASES_ESCRITA em src/scripts/lab/dados-sinteticos.ts, copiadas para _info.fases).
 * Só contra o laboratório local (alvo-local.js). Uso: npm run lab:run -- --cenario=abertura --fase=fw1_smoke
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import { exigirAlvoLocal } from './alvo-local.js';
import { cabecalhosDaBorda } from './borda-vercel.js';

const BASE = __ENV.BASE_URL || 'http://lab-borda';
exigirAlvoLocal(BASE);
const API = `${BASE}/api`;
const SCENARIO = __ENV.SCENARIO || 'fw1_smoke';

const dados = JSON.parse(open('./test-data.json'));
const users = new SharedArray('users', () => dados.users);
const FASES = dados._info.fases;

// Igual à página de inscrição: primeira consulta em 3 s, depois a cada 5 s. Teto da Spec 4.10: 120 s.
const PRIMEIRA_CONSULTA_S = 3;
const INTERVALO_CONSULTA_S = 5;
const TETO_PIX_MS = 120_000;

// ─── Métricas por etapa (Spec 4.10) ──────────────────────────────────────────
const conferirDur = new Trend('cp_conferir_duration', true);
const vincularDur = new Trend('cp_vincular_duration', true);
const checkoutDur = new Trend('cp_checkout_duration', true);
const pixProntoDur = new Trend('cp_pix_pronto_duration', true);
const pixTimeout = new Counter('cp_pix_timeout');
const errosPorEtapa = new Counter('cp_erros');
const taxaErro = new Rate('cp_write_errors');

// ─── Fases fw1–fw5 (as mesmas do script anterior; fw5 em chegada aberta) ──────
const scenarios = {
  fw1_smoke: { executor: 'per-vu-iterations', vus: 10, iterations: 1, maxDuration: '5m' },
  fw2_carga: { executor: 'shared-iterations', vus: 100, iterations: 100, maxDuration: '6m' },
  fw3_stress: { executor: 'shared-iterations', vus: 500, iterations: 500, maxDuration: '8m' },
  fw4_pico: { executor: 'shared-iterations', vus: 1000, iterations: 1000, maxDuration: '10m' },
  // 3.000 iterações em 60 s; cada uma segura o VU até o QR. maxVUs = iterações: dropped_iterations só indica
  // saturação do gerador (critério de validade 4.12), nunca falta de VU.
  fw5_abertura: { executor: 'constant-arrival-rate', rate: 50, timeUnit: '1s', duration: '60s', preAllocatedVUs: 600, maxVUs: 3000 },
};
if (!scenarios[SCENARIO]) throw new Error(`SCENARIO desconhecido: ${SCENARIO}`);

export const options = {
  scenarios: { [SCENARIO]: scenarios[SCENARIO] },
  thresholds: {
    cp_write_errors: ['rate<0.05'],
    cp_pix_timeout: ['count==0'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

function registrar(etapa, resposta, esperados) {
  const ok = esperados.includes(resposta.status);
  taxaErro.add(!ok);
  if (!ok) errosPorEtapa.add(1, { etapa, status: String(resposta.status) });
  check(resposta, { [`${etapa} ${esperados.join('/')}`]: () => ok });
  return ok;
}

function corpo(resposta) {
  try { return JSON.parse(resposta.body); } catch { return null; }
}

function pixPronto(pagamento) {
  return Boolean(pagamento && (pagamento.pixQrCode || pagamento.pixCopiaECola));
}

export default function () {
  const fase = FASES[exec.scenario.name];
  const indice = (fase ? fase.offset : 0) + exec.scenario.iterationInTest;
  if (!fase || exec.scenario.iterationInTest >= fase.count || indice >= users.length) {
    console.error(`[AVISO] sem usuário para a iteração ${exec.scenario.iterationInTest} da fase ${exec.scenario.name}`);
    taxaErro.add(true);
    errosPorEtapa.add(1, { etapa: 'massa', status: '0' });
    return;
  }
  const user = users[indice];
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${user.token}`,
    ...cabecalhosDaBorda({ vuId: exec.vu.idInTest, segredo: __ENV.LAB_PROXY_SECRET }),
  };
  const selecao = {
    eventoId: dados.eventoId, kitId: dados.kitId, tipo: dados.tipo, categoriaId: dados.categoriaId,
    tamanhos: { [dados.itemKitCamisetaId]: user.tamanho }, precoEsperado: dados.precoEsperado,
  };

  // 1. Conferir a seleção
  const conferir = http.post(`${API}/pedidos/conferir-selecao`, JSON.stringify(selecao), { headers, tags: { name: 'conferir' } });
  conferirDur.add(conferir.timings.duration);
  if (!registrar('conferir', conferir, [200])) return;

  // 2. Vincular o atleta (cria o pedido e a reserva)
  const vincular = http.post(
    `${API}/pedidos/vincular`,
    JSON.stringify({ ...selecao, idempotencyKey: crypto.randomUUID(), beneficiario: user.beneficiario }),
    { headers, tags: { name: 'vincular' } },
  );
  vincularDur.add(vincular.timings.duration);
  if (!registrar('vincular', vincular, [200, 201])) return;
  const pedidoId = corpo(vincular)?.pedido?.id;
  if (!pedidoId) { taxaErro.add(true); errosPorEtapa.add(1, { etapa: 'vincular', status: 'sem_pedido' }); return; }

  // 3. Checkout PIX: 202 com a geração enfileirada (pix-geracao), ou o PIX já pronto
  const inicioCheckout = Date.now();
  const checkout = http.post(
    `${API}/pedidos/${pedidoId}/checkout`,
    JSON.stringify({ metodoPagamento: 'PIX', aceitaRegulamento: true, declaraAptidaoFisica: true, regulamentoHash: dados.regulamentoHash }),
    { headers, tags: { name: 'checkout' } },
  );
  checkoutDur.add(checkout.timings.duration);
  if (!registrar('checkout', checkout, [200, 202])) return;
  if (corpo(checkout)?.pix) { pixProntoDur.add(Date.now() - inicioCheckout); return; }

  // 4. Consulta como a página até o QR aparecer
  sleep(PRIMEIRA_CONSULTA_S);
  while (Date.now() - inicioCheckout < TETO_PIX_MS) {
    const consulta = http.get(`${API}/pedidos/${pedidoId}`, { headers, tags: { name: 'pedido_consulta' } });
    if (!registrar('consulta', consulta, [200])) return;
    const pagamento = corpo(consulta)?.pagamento;
    if (pixPronto(pagamento)) { pixProntoDur.add(Date.now() - inicioCheckout); return; }
    if (['RECUSADO', 'CANCELADO', 'EXPIRADO'].includes(pagamento?.status)) {
      taxaErro.add(true);
      errosPorEtapa.add(1, { etapa: 'pix', status: pagamento.status });
      return;
    }
    sleep(INTERVALO_CONSULTA_S);
  }
  pixTimeout.add(1);
  taxaErro.add(true);
  errosPorEtapa.add(1, { etapa: 'pix', status: 'timeout' });
}
```

- [x] **Passo 3: smoke da abertura (fw1) a partir do estado padronizado**

Esta é a sequência manual. A CLI da Task 34 vai automatizá-la.

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml run --rm lab-limpeza
docker compose -f docker-compose.lab.yml restart lab-workers lab-backend
docker compose -f docker-compose.lab.yml up -d --wait lab-backend
docker compose -f docker-compose.lab.yml run --rm -T lab-k6 run --quiet -e SCENARIO=fw1_smoke --out influxdb=http://lab-influxdb:8086/k6_lab --tag execucao=t30 write-test.js; echo "codigo=$?"
```

Esperado no resumo do k6:
- `checks` em 100%;
- `cp_write_errors` em 0,00%;
- `iterations` igual a 10;
- `cp_pix_pronto_duration` com `count` 10 (cerca de 3 s cada, com o mock em latência 0);
- `cp_pix_timeout` em 0;
- `codigo=0`.

Se algum passo devolver 4xx, rode de novo com `--http-debug=full` só na fw1, registre o corpo da resposta e corrija o payload contra o schema citado. **Não altere o servidor.**

Se o 4xx for 422 de e-mail (`DOMAIN_NOT_FOUND` ou `unavailable`), a chave do desvio nº 9 não estava presente: confira o Passo 4 da Task 27.

- [x] **Passo 4: o banco confirma o fluxo**

Comando:

```bash
docker compose -f docker-compose.lab.yml exec -T lab-db-primario psql -U postgres -d contapassos_lab -At -c "SELECT p.status, count(*), count(*) FILTER (WHERE pg.pix_copia_e_cola IS NOT NULL OR pg.pix_qr_code IS NOT NULL) FROM pedidos p JOIN eventos e ON e.id = p.evento_id LEFT JOIN pagamentos pg ON pg.pedido_id = p.id WHERE e.slug = 'k6-write-stress-test' GROUP BY 1"
```

Esperado: uma linha `AGUARDANDO_PAGAMENTO|10|10`.

Se as colunas de PIX tiverem outro nome no banco, confira com `\d pagamentos` e ajuste só esta consulta de verificação.

- [x] **Passo 5: as métricas por etapa chegam ao InfluxDB e ao dashboard**

Comando:

```bash
curl -sG -u lab_leitura:lab-ficticio-InfluxLeitura-2026-x9Q http://127.0.0.1:4101/query --data-urlencode db=k6_lab --data-urlencode "q=SELECT count(\"value\") FROM \"cp_conferir_duration\",\"cp_vincular_duration\",\"cp_checkout_duration\",\"cp_pix_pronto_duration\" WHERE \"execucao\" = 't30'"
```

Esperado: `10` em cada uma das 4 séries.

Depois, abra `http://127.0.0.1:3101/d/lab-rodada?var-execucao=t30&from=now-15m&to=now`. Esperado: o painel "p95 por etapa da inscrição" mostra as 4 linhas.

Por fim, apague a execução de verificação:

```bash
curl -s -XPOST -u lab_escrita:lab-ficticio-InfluxEscrita-2026-x9Q http://127.0.0.1:4101/query --data-urlencode db=k6_lab --data-urlencode "q=DELETE FROM /.*/ WHERE \"execucao\" = 't30'"
```

- [x] **Passo 6: regressão**

Comandos (em `BackEnd`): `npx vitest run src/scripts/lab`, `npm test` e `npm run build`

Esperado: PASS e build sem erros.

- [ ] **Passo 7:** commit a critério do Pedro.

---

## Fim da Etapa 8

A partir daqui, o revisor avalia as Tasks 28–30. A entrega da etapa precisa trazer:
- a saída do T6;
- os resumos do k6 da leitura (Task 29, Passo 3) e da fw1 (Task 30, Passo 3);
- a linha do banco do Passo 4 da Task 30;
- a contagem de IPs emulados nos logs;
- qualquer ajuste de payload, com o schema que o motivou.

**Nota para a 5b:** o k6 sai com o código `99` quando um threshold reprova. Para a CLI, isso é um resultado da rodada, e não uma falha do laboratório: o relatório é gerado do mesmo jeito.

**Suposições da Etapa 8**, não verificadas por execução:
- O `crypto.randomUUID()` global existe no k6 1.6.1 (WebCrypto global desde o k6 1.0). O Passo 3 da Task 30 mostra se não existir; nesse caso, a alternativa é `import { randomUUID } from 'k6/crypto'`, se disponível, registrada na entrega.
- A autenticação aceita `Authorization: Bearer`, como no `write-test.js` anterior.
- O log de requisição do backend contém o IP resolvido (Task 29, Passo 4), com orientação de conferência se não contiver.

---

## Etapa 9: CLI e relatório

### Ajustes da Etapa 9 (revisão de 15/12/2026, P39–P43)

As versões finais de `docker.ts`, `influx.ts`, `relatorio.ts`, `comandos.ts`, `lab.ts` e dos testes delas estão em `C:\Users\pedro\AppData\Local\Temp\claude\s\132739714862\scratchpad\etapa9\BackEnd\src\scripts\lab\`, e o diff está em `…\scratchpad\etapa9\delta-etapa9.diff` (7 arquivos, LF). Elas valem sobre os blocos de código das Tasks 31–34 abaixo. Contagem de testes: Task 31 +1 (o `env` extra chega ao filho sem perder o `PATH`), Task 33 +3 (impressão: ordem, conteúdo, caminho e conjunto; ignorados; pathspec), Task 34 −1 (os 2 testes de `ps` dão lugar a 1 teste de `argsDeSubida`). Saldo no `npm test`: +3.

**Pontos de uso de `argsDeSubida` em `lab.ts`:**
- primário: `argsDeSubida(['lab-db-primario'])`;
- laboratório: `argsDeSubida([], { removerOrfaos: true })`;
- pooler: `restart`, depois `argsDeSubida(['lab-pooler-replica'], { semDependencias: true })`;
- `run`: `restart lab-workers lab-backend`, depois `argsDeSubida(['lab-workers','lab-backend'], { semDependencias: true })`.

**P39. Task 34, Passo 9b novo: recuperação depois de containers parados (CA1).**
```bash
DC="docker compose -f ../docker-compose.lab.yml"
$DC stop lab-backend lab-workers lab-mercadopago-mock && $DC kill lab-borda
$DC run --no-deps lab-limpeza sh -c 'exit 3'; echo "avulso=$?"
npm run lab:up
$DC ps -a --format '{{.Name}} {{.State}} {{.ExitCode}}' | grep run-
docker rm $(docker ps -aq --filter label=com.docker.compose.project=contapassos-lab --filter label=com.docker.compose.oneoff=True)
```
Esperado:
- `avulso=3`;
- `lab:up` termina com `[lab] pronto`, sem `subida falhou`;
- o avulso `…lab-limpeza-run-…` não interfere. Na execução real de 15/12/2026, o `up --remove-orphans` já o removeu, então o `grep run-` sai vazio e o `docker rm` fica sem alvo. As duas coisas são aceitas.

Se o `--wait` acusar um pontual que saiu com código 0, **pare** e volte ao Arquiteto com a saída. Não volte ao `ps -a`.

**P40. Fim da Etapa 9, Suposições.** O item do `lerPs` passa a ser: "O `up -d --wait` do Compose 2.40 trata `lab-certificados`, `lab-migracao` e `lab-seed` como concluídos (`service_completed_successfully`), como já foi usado nas Etapas 4–8, e ignora avulsos de `run` (o Passo 9b prova isso)." A entrega também inclui a saída do Passo 9b.

**P41. Task 34, Passo 11, esperado:** onde está `AAAA-MM-DD_HHMM_`, leia `AAAA-MM-DD_HHMMSS_`.

**P42. Task 32, verificação do Telegraf:** troque `q=SELECT last(cl_idle) FROM pgbouncer_pools` por `q=SELECT last(cl_active) FROM pgbouncer_pools WHERE "user" = 'cp_api_v1'`. O esperado passa a ser um valor numérico, que confirma o campo `cl_active` e a tag `user` usados em `clientesPoolerApiPico`. O `SHOW POOLS` do PgBouncer não tem `cl_idle`.

**P43. Task 34, Passo 11, e Task 37, Passo 1:** se a única razão de `INVÁLIDA` for a CPU do k6 sem dado, **pare** e volte ao Arquiteto com o `execucao.json`. Não mude a validade nem as fases.

### Task 31: Fronteira com o Docker (`docker.ts`)

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/docker.ts`
- Criar: `BackEnd/src/scripts/lab/__tests__/docker.test.ts`

Este é o único módulo que chama o executável `docker`. As funções de leitura das saídas são puras e testadas. A execução em si é verificada pela CLI na Task 34.

- [x] **Passo 1: escrever o teste que falha**

```ts
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ErroLab } from '../erro-lab.js';
import {
  ARQUIVO_COMPOSE, ARQUIVO_COMPOSE_ENV, argsCompose, argsEventosDeOom, containersComOom, containersComProblema, lerDigests, lerInfoDocker, lerInspect,
} from '../docker.js';

const inspect = (nome: string, servico: string, reinicios: number, oom = false) => ({
  Name: `/${nome}`, RestartCount: reinicios, State: { OOMKilled: oom }, Config: { Labels: { 'com.docker.compose.service': servico } },
});

describe('docker.ts', () => {
  it('usa sempre o compose do laboratório e o compose.env gerado', () => {
    expect(argsCompose('ps')).toEqual(['compose', '-f', ARQUIVO_COMPOSE, '--env-file', ARQUIVO_COMPOSE_ENV, 'ps']);
    expect(path.basename(ARQUIVO_COMPOSE)).toBe('docker-compose.lab.yml');
    expect(ARQUIVO_COMPOSE_ENV.split(path.sep).slice(-4)).toEqual(['test-support', 'lab', 'gerado', 'compose.env']);
  });

  it('lê memória e CPUs do docker info', () => {
    expect(lerInfoDocker(JSON.stringify({ MemTotal: 23_000_000_000, NCPU: 12 }))).toEqual({ memTotalBytes: 23_000_000_000, cpus: 12 });
    expect(() => lerInfoDocker('{}')).toThrow(ErroLab);
  });

  it('lê reinícios do docker inspect', () => {
    const estados = lerInspect(JSON.stringify([inspect('contapassos-lab-lab-backend-1', 'lab-backend', 0, false)]));
    expect(estados).toEqual([{ nome: 'contapassos-lab-lab-backend-1', servico: 'lab-backend', reinicios: 0 }]);
  });

  it('aponta reinício novo e container que sumiu; OOMKilled do inspect é ignorado', () => {
    const antes = lerInspect(JSON.stringify([inspect('a', 'lab-backend', 0), inspect('b', 'lab-workers', 1), inspect('c', 'lab-borda', 0)]));
    const depois = lerInspect(JSON.stringify([inspect('a', 'lab-backend', 0, true), inspect('b', 'lab-workers', 2)]));
    expect(containersComProblema(antes, depois).sort()).toEqual(['b (reinício)', 'c (ausente)']);
    expect(containersComProblema(antes, antes)).toEqual([]);
  });

  it('monta a consulta de eventos oom da janela e lê os containers sem repetir', () => {
    expect(argsEventosDeOom(new Date('2026-12-20T10:00:00.500Z'), new Date('2026-12-20T10:05:00.200Z'))).toEqual([
      'events', '--since', '1797760800', '--until', '1797761101', '--filter', 'label=com.docker.compose.project=contapassos-lab',
      '--filter', 'event=oom', '--format', '{{.Actor.Attributes.name}}',
    ]);
    expect(containersComOom('contapassos-lab-lab-db-primario-1\ncontapassos-lab-lab-db-primario-1\ncontapassos-lab-lab-backend-2\n'))
      .toEqual(['contapassos-lab-lab-db-primario-1 (OOM)', 'contapassos-lab-lab-backend-2 (OOM)']);
    expect(containersComOom('')).toEqual([]);
  });

  it('lê digests e usa o id quando a imagem é local', () => {
    const json = JSON.stringify([
      { RepoTags: ['redis:8.2'], RepoDigests: ['redis@sha256:aaa'], Id: 'sha256:1' },
      { RepoTags: ['contapassos-lab-app:local'], RepoDigests: [], Id: 'sha256:2' },
    ]);
    expect(lerDigests(json)).toEqual({ 'redis:8.2': 'redis@sha256:aaa', 'contapassos-lab-app:local': 'sha256:2' });
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/docker.test.ts`

Esperado: FAIL com `Failed to load url ../docker.js`.

- [x] **Passo 3: implementar `BackEnd/src/scripts/lab/docker.ts`**

```ts
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ErroLab } from './erro-lab.js';

/** Os scripts lab:* rodam com cwd = BackEnd (npm run). */
export const RAIZ_DO_REPOSITORIO = path.resolve(process.cwd(), '..');
export const ARQUIVO_COMPOSE = path.join(RAIZ_DO_REPOSITORIO, 'docker-compose.lab.yml');
export const PASTA_GERADA = path.join(process.cwd(), 'test-support', 'lab', 'gerado');
/** --env-file explícito: o compose do laboratório nunca lê um .env do repositório. */
export const ARQUIVO_COMPOSE_ENV = path.join(PASTA_GERADA, 'compose.env');

export interface ResultadoComando { codigo: number; saida: string; erro: string }

/** Executa sem shell (sem interpolação de argumentos). Com `mostrar`, repassa a saída ao terminal enquanto coleta. */
export function executar(programa: string, args: readonly string[], opcoes: { mostrar?: boolean } = {}): Promise<ResultadoComando> {
  return new Promise((resolve, reject) => {
    const filho = spawn(programa, args, { cwd: RAIZ_DO_REPOSITORIO, stdio: ['ignore', 'pipe', 'pipe'] });
    let saida = '';
    let erro = '';
    filho.stdout.on('data', (parte: Buffer) => { saida += parte; if (opcoes.mostrar) process.stdout.write(parte); });
    filho.stderr.on('data', (parte: Buffer) => { erro += parte; if (opcoes.mostrar) process.stderr.write(parte); });
    filho.once('error', (falha) => reject(new ErroLab(`não foi possível executar ${programa}: ${falha.message}`)));
    filho.once('close', (codigo) => resolve({ codigo: codigo ?? 1, saida, erro }));
  });
}

export function exigirSucesso(resultado: ResultadoComando, oQue: string): ResultadoComando {
  if (resultado.codigo !== 0) throw new ErroLab(`${oQue} falhou (código ${resultado.codigo}): ${resultado.erro.trim().split('\n').slice(-5).join(' | ')}`);
  return resultado;
}

export function argsCompose(...args: string[]): string[] {
  return ['compose', '-f', ARQUIVO_COMPOSE, '--env-file', ARQUIVO_COMPOSE_ENV, ...args];
}

export function compose(args: readonly string[], opcoes: { mostrar?: boolean } = {}): Promise<ResultadoComando> {
  return executar('docker', argsCompose(...args), opcoes);
}

export function lerInfoDocker(json: string): { memTotalBytes: number; cpus: number } {
  const info = JSON.parse(json) as { MemTotal?: number; NCPU?: number };
  if (typeof info.MemTotal !== 'number' || typeof info.NCPU !== 'number') throw new ErroLab('docker info sem MemTotal/NCPU');
  return { memTotalBytes: info.MemTotal, cpus: info.NCPU };
}

export interface EstadoContainer { nome: string; servico: string; reinicios: number }

export function lerInspect(json: string): EstadoContainer[] {
  const itens = JSON.parse(json) as Array<{ Name: string; RestartCount: number; Config: { Labels: Record<string, string> } }>;
  return itens.map((c) => ({
    nome: c.Name.replace(/^\//, ''), servico: c.Config.Labels['com.docker.compose.service'] ?? '',
    reinicios: c.RestartCount,
  }));
}

/** Critério "nenhum reinício" (Spec 4.12): container que sumiu ou reiniciou na rodada. O OOM vem de containersComOom. */
export function containersComProblema(antes: readonly EstadoContainer[], depois: readonly EstadoContainer[]): string[] {
  const finais = new Map(depois.map((c) => [c.nome, c]));
  const problemas: string[] = [];
  for (const inicial of antes) {
    const final = finais.get(inicial.nome);
    if (!final) problemas.push(`${inicial.nome} (ausente)`);
    else if (final.reinicios > inicial.reinicios) problemas.push(`${inicial.nome} (reinício)`);
  }
  return problemas;
}

/**
 * Eventos `oom` do projeto na janela da fase medida (Spec 4.12). O State.OOMKilled do inspect não serve: fica true
 * para sempre depois do primeiro OOM, mesmo com o container vivo ou reiniciado (verificado em 15/12/2026).
 */
export function argsEventosDeOom(inicio: Date, fim: Date): string[] {
  return ['events', '--since', String(Math.floor(inicio.getTime() / 1000)), '--until', String(Math.ceil(fim.getTime() / 1000)),
    '--filter', 'label=com.docker.compose.project=contapassos-lab', '--filter', 'event=oom', '--format', '{{.Actor.Attributes.name}}'];
}

export function containersComOom(saidaDosEventos: string): string[] {
  return [...new Set(saidaDosEventos.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))].map((nome) => `${nome} (OOM)`);
}

/** Imagem → digest do registro; imagens construídas localmente não têm digest e entram pelo id. */
export function lerDigests(json: string): Record<string, string> {
  const itens = JSON.parse(json) as Array<{ RepoTags?: string[]; RepoDigests?: string[]; Id: string }>;
  return Object.fromEntries(itens.map((i) => [i.RepoTags?.[0] ?? i.Id, i.RepoDigests?.[0] ?? i.Id]));
}
```

- [x] **Passo 4: rodar e ver passar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/docker.test.ts`

Esperado: PASS, 6 testes.

- [ ] **Passo 5:** commit a critério do Pedro.

### Task 32: Leitura do InfluxDB para validade e saturação (`influx.ts`) e conexões por processo no Telegraf

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/influx.ts`
- Criar: `BackEnd/src/scripts/lab/__tests__/influx.test.ts`
- Modificar: `BackEnd/test-support/lab/telegraf/telegraf.conf`

- [x] **Passo 1: escrever o teste que falha**

```ts
import { describe, expect, it, vi } from 'vitest';
import { ErroLab } from '../erro-lab.js';
import { coletarDaRodada, consultaCpuServico, credencialDeLeitura, criarConsultaInflux, type Consulta, valoresPorTag, valorUnico } from '../influx.js';

const JANELA = { inicio: new Date('2026-12-20T10:00:00Z'), fim: new Date('2026-12-20T10:05:00Z') };
const LIMITES = new Map([['lab-borda', 1], ['lab-pooler-replica', 0.25], ['lab-backend', 4], ['lab-k6', 2], ['lab-db-primario', 1]]);
const serie = (valor: number, tags?: Record<string, string>) => ({ results: [{ series: [{ name: 'x', tags, columns: ['time', 'v'], values: [[0, valor]] }] }] });

describe('influx.ts', () => {
  it('lê valor único e valores por tag da resposta do InfluxDB', () => {
    expect(valorUnico(serie(42))).toBe(42);
    expect(valorUnico({ results: [{}] })).toBeNull();
    const resposta = { results: [{ series: [
      { name: 'h', tags: { status: '200' }, columns: ['time', 'count'], values: [[0, 10]] },
      { name: 'h', tags: { status: '429' }, columns: ['time', 'count'], values: [[0, 2]] },
    ] }] };
    expect(valoresPorTag(resposta, ['status'])).toEqual({ 200: 10, 429: 2 });
  });

  it('CPU de serviço vem em % do limite e restrita à janela', () => {
    const q = consultaCpuServico(JANELA, 'lab-pooler-replica', 0.25, 'p95');
    expect(q).toContain('/ 0.25');
    expect(q).toContain(`time >= '2026-12-20T10:00:00.000Z' AND time <= '2026-12-20T10:05:00.000Z'`);
    expect(q).toMatch(/^SELECT percentile\("uso", 95\)/);
  });

  it('compõe as medições de validade e a saturação', async () => {
    const respostas: Array<[RegExp, unknown]> = [
      [/FROM "cpu"/, serie(60)],
      [/'lab-k6'/, serie(40)],
      [/percentile.*'lab-borda'/, serie(30)],
      [/percentile.*'lab-pooler-replica'/, serie(96)],
      [/percentile.*'lab-backend'/, serie(97)],
      [/pg_conexoes_por_processo/, { results: [{ series: [
        { name: 'p', tags: { cliente: '172.20.0.5' }, columns: ['time', 'max'], values: [[0, 9]] },
        { name: 'p', tags: { cliente: '172.20.0.6' }, columns: ['time', 'max'], values: [[0, 8]] },
      ] }] }],
      [/http_reqs/, { results: [{ series: [{ name: 'h', tags: { status: '200' }, columns: ['time', 'count'], values: [[0, 100]] }] }] }],
      [/FROM "mem"/, serie(88)],
      [/./, serie(1)],
    ];
    const consultar: Consulta = async (_banco, q) => respostas.find(([padrao]) => padrao.test(q))![1];
    const c = await coletarDaRodada(consultar, JANELA, 'exec-1', LIMITES);
    expect(c.cpuVmP95Pct).toBe(60);
    expect(c.cpuK6P95PctDoCpuset).toBe(40);
    expect(c.cpuBordaP95PctDoLimite).toBe(30);
    expect(c.cpuPoolerP95PctDoLimite).toBe(96);
    expect(c.memoriaVmPicoPct).toBe(88);
    expect(c.containersNoTetoDeCpu.sort()).toEqual(['lab-backend', 'lab-pooler-replica']);
    expect(c.poolPorProcesso).toEqual({ '172.20.0.5': 9, '172.20.0.6': 8 });
    expect(c.respostasPorCodigo).toEqual({ 200: 100 });
  });

  it('consulta com o usuário só leitura, com a senha vinda do compose', async () => {
    const chamadas: Array<RequestInit | undefined> = [];
    vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
      chamadas.push(init);
      return new Response(JSON.stringify({ results: [{}] }));
    });
    try {
      const credencial = credencialDeLeitura({ services: { 'lab-influxdb': { environment: { LAB_INFLUX_READ_PASSWORD: 'lab-ficticio-l' } } } });
      await criarConsultaInflux(credencial)('k6_lab', 'SHOW MEASUREMENTS');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(chamadas[0]?.headers).toEqual({ Authorization: `Basic ${Buffer.from('lab_leitura:lab-ficticio-l').toString('base64')}` });
    expect(() => credencialDeLeitura({ services: {} })).toThrow(ErroLab);
  });

  it('sem dado vira NaN: a validade reprova em vez de aprovar no escuro', async () => {
    const c = await coletarDaRodada(async () => ({ results: [{}] }), JANELA, 'exec-1', LIMITES);
    expect(Number.isNaN(c.cpuVmP95Pct)).toBe(true);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/influx.test.ts`

Esperado: FAIL com `Failed to load url ../influx.js`.

- [x] **Passo 3: implementar `BackEnd/src/scripts/lab/influx.ts`**

```ts
import { ErroLab } from './erro-lab.js';
import type { ComposeNormalizado } from './compose.js';

export const URL_INFLUX = 'http://127.0.0.1:4101';
export type BancoInflux = 'k6_lab' | 'telegraf_lab';
export type Consulta = (banco: BancoInflux, consulta: string) => Promise<unknown>;
export interface Janela { inicio: Date; fim: Date }

/** Percentual a partir do qual um container conta como "no próprio teto" (informativo, Spec 4.12). */
export const TETO_DE_CPU_PCT = 95;

interface Resposta { results?: Array<{ error?: string; series?: Array<{ tags?: Record<string, string>; values?: unknown[][] }> }> }

export interface CredencialInflux { usuario: string; senha: string }

/** A CLI só lê (GRANT READ): a senha vem do compose renderizado (âncora &influx-leitura), fonte única do segredo fictício. */
export function credencialDeLeitura(compose: ComposeNormalizado): CredencialInflux {
  const senha = compose.services['lab-influxdb']?.environment?.LAB_INFLUX_READ_PASSWORD;
  if (!senha) throw new ErroLab('lab-influxdb sem LAB_INFLUX_READ_PASSWORD no compose');
  return { usuario: 'lab_leitura', senha };
}

export function criarConsultaInflux(credencial: CredencialInflux): Consulta {
  const autorizacao = `Basic ${Buffer.from(`${credencial.usuario}:${credencial.senha}`).toString('base64')}`;
  return async (banco, consulta) => {
    const url = `${URL_INFLUX}/query?${new URLSearchParams({ db: banco, q: consulta, epoch: 'ms' })}`;
    const resposta = await fetch(url, { headers: { Authorization: autorizacao } });
    if (!resposta.ok) throw new ErroLab(`InfluxDB respondeu ${resposta.status} para ${banco}`);
    const corpo = (await resposta.json()) as Resposta;
    const erro = corpo.results?.[0]?.error;
    if (erro) throw new ErroLab(`InfluxDB: ${erro}`);
    return corpo;
  };
}

export function valorUnico(resposta: unknown): number | null {
  const valor = (resposta as Resposta).results?.[0]?.series?.[0]?.values?.[0]?.[1];
  return typeof valor === 'number' ? valor : null;
}

export function valoresPorTag(resposta: unknown, tags: readonly string[]): Record<string, number> {
  const saida: Record<string, number> = {};
  for (const s of (resposta as Resposta).results?.[0]?.series ?? []) {
    const valor = s.values?.[0]?.[1];
    if (typeof valor === 'number') saida[tags.map((t) => s.tags?.[t] ?? '').join('|')] = valor;
  }
  return saida;
}

const tempo = (j: Janela) => `time >= '${j.inicio.toISOString()}' AND time <= '${j.fim.toISOString()}'`;
const agregado = (a: 'p95' | 'max') => (a === 'p95' ? 'percentile("uso", 95)' : 'max("uso")');

export function consultaCpuVm(j: Janela): string {
  return `SELECT percentile("uso", 95) FROM (SELECT 100 - mean("usage_idle") AS "uso" FROM "cpu" WHERE "cpu" = 'cpu-total' AND ${tempo(j)} GROUP BY time(5s))`;
}

/** usage_percent do Telegraf: 100 = 1 CPU; dividido pelo limite do serviço dá % do limite. */
export function consultaCpuServico(j: Janela, servico: string, cpus: number, a: 'p95' | 'max'): string {
  return `SELECT ${agregado(a)} FROM (SELECT mean("usage_percent") / ${cpus} AS "uso" FROM "docker_container_cpu" WHERE "com.docker.compose.service" = '${servico}' AND "cpu" = 'cpu-total' AND ${tempo(j)} GROUP BY time(5s), "container_name")`;
}

const maximo = (j: Janela, medida: string, campo: string, filtro = '') =>
  `SELECT max("${campo}") FROM "${medida}" WHERE ${filtro ? `${filtro} AND ` : ''}${tempo(j)}`;

export interface SaturacaoServico { servico: string; cpuPicoPctDoLimite: number; memoriaPicoPct: number }
export interface ColetaDaRodada {
  cpuVmP95Pct: number;
  cpuK6P95PctDoCpuset: number;
  cpuBordaP95PctDoLimite: number;
  cpuPoolerP95PctDoLimite: number;
  /** Pico de memória usada da VM (plugin mem do Telegraf), critério de validade. */
  memoriaVmPicoPct: number;
  containersNoTetoDeCpu: string[];
  saturacao: SaturacaoServico[];
  conexoesPico: { primario: number; replica: number };
  maxConnections: { primario: number; replica: number };
  clWaitingPico: number;
  filaPixPico: number;
  filaEmailsPico: number;
  atrasoReplicaPicoS: number;
  /** cliente (IP do processo) → pico de conexões cp_api_v1 no primário (CA8). */
  poolPorProcesso: Record<string, number>;
  /** Do lado da réplica o PgBouncer não separa por processo: total de clientes cp_api_v1 no pooler. */
  clientesPoolerApiPico: number;
  respostasPorCodigo: Record<string, number>;
  errosPorEtapa: Record<string, number>;
}

/** Sem dado vira NaN: o critério de validade correspondente reprova, em vez de aprovar no escuro. */
const ouNaN = (v: number | null) => (v === null ? Number.NaN : v);

/** Lê do InfluxDB tudo o que a validade (4.12) e o relatório (4.13) usam. `limites`: serviço → CPUs do compose. */
export async function coletarDaRodada(consultar: Consulta, j: Janela, execucao: string, limites: ReadonlyMap<string, number>): Promise<ColetaDaRodada> {
  const tg = async (q: string) => ouNaN(valorUnico(await consultar('telegraf_lab', q)));
  const limite = (s: string) => {
    const cpus = limites.get(s);
    if (!cpus) throw new ErroLab(`${s} sem limite de CPU no compose`);
    return cpus;
  };
  const saturacao: SaturacaoServico[] = [];
  const containersNoTetoDeCpu: string[] = [];
  for (const servico of [...limites.keys()].filter((s) => s !== 'lab-k6')) {
    const p95 = await tg(consultaCpuServico(j, servico, limite(servico), 'p95'));
    if (p95 >= TETO_DE_CPU_PCT) containersNoTetoDeCpu.push(servico);
    saturacao.push({
      servico,
      cpuPicoPctDoLimite: await tg(consultaCpuServico(j, servico, limite(servico), 'max')),
      memoriaPicoPct: await tg(maximo(j, 'docker_container_mem', 'usage_percent', `"com.docker.compose.service" = '${servico}'`)),
    });
  }
  const filtroK6 = `"execucao" = '${execucao}' AND ${tempo(j)}`;
  return {
    cpuVmP95Pct: await tg(consultaCpuVm(j)),
    cpuK6P95PctDoCpuset: await tg(consultaCpuServico(j, 'lab-k6', limite('lab-k6'), 'p95')),
    cpuBordaP95PctDoLimite: await tg(consultaCpuServico(j, 'lab-borda', limite('lab-borda'), 'p95')),
    cpuPoolerP95PctDoLimite: await tg(consultaCpuServico(j, 'lab-pooler-replica', limite('lab-pooler-replica'), 'p95')),
    memoriaVmPicoPct: await tg(maximo(j, 'mem', 'used_percent')),
    containersNoTetoDeCpu,
    saturacao,
    conexoesPico: {
      primario: await tg(`SELECT max("total") FROM (SELECT sum("conexoes") AS "total" FROM "pg_conexoes" WHERE "banco" = 'primario' AND ${tempo(j)} GROUP BY time(5s))`),
      replica: await tg(`SELECT max("total") FROM (SELECT sum("conexoes") AS "total" FROM "pg_conexoes" WHERE "banco" = 'replica' AND ${tempo(j)} GROUP BY time(5s))`),
    },
    maxConnections: {
      primario: await tg(maximo(j, 'pg_conexoes', 'max_connections', `"banco" = 'primario'`)),
      replica: await tg(maximo(j, 'pg_conexoes', 'max_connections', `"banco" = 'replica'`)),
    },
    clWaitingPico: await tg(maximo(j, 'pgbouncer_pools', 'cl_waiting')),
    filaPixPico: await tg(maximo(j, 'redis_commands', 'pix_geracao_wait')),
    filaEmailsPico: await tg(maximo(j, 'redis_commands', 'emails_wait')),
    atrasoReplicaPicoS: await tg(maximo(j, 'pg_replica', 'atraso_s')),
    poolPorProcesso: valoresPorTag(await consultar('telegraf_lab',
      `SELECT max("conexoes") FROM "pg_conexoes_por_processo" WHERE "usename" = 'cp_api_v1' AND ${tempo(j)} GROUP BY "cliente"`), ['cliente']),
    clientesPoolerApiPico: await tg(`SELECT max("c") FROM (SELECT last("cl_active") + last("cl_idle") AS "c" FROM "pgbouncer_pools" WHERE "user" = 'cp_api_v1' AND ${tempo(j)} GROUP BY time(5s))`),
    respostasPorCodigo: valoresPorTag(await consultar('k6_lab', `SELECT count("value") FROM "http_reqs" WHERE ${filtroK6} GROUP BY "status"`), ['status']),
    errosPorEtapa: valoresPorTag(await consultar('k6_lab', `SELECT sum("value") FROM "cp_erros" WHERE ${filtroK6} GROUP BY "etapa", "status"`), ['etapa', 'status']),
  };
}
```

- [x] **Passo 4: rodar e ver passar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/influx.test.ts`

Esperado: PASS, 5 testes.

- [x] **Passo 5: conexões por processo no Telegraf (CA8)**

Em `BackEnd/test-support/lab/telegraf/telegraf.conf`, no bloco do **primário** (logo depois da consulta `pg_replicacao`), acrescente:

```toml
  # Pool efetivo por processo (CA8): conexões diretas de cada backend/workers, pelo IP do container.
  [[inputs.postgresql_extensible.query]]
    measurement = "pg_conexoes_por_processo"
    sqlquery = "SELECT usename, host(client_addr) AS cliente, count(*)::bigint AS conexoes FROM pg_stat_activity WHERE usename IN ('cp_api_v1', 'cp_workers_v1') AND client_addr IS NOT NULL GROUP BY 1, 2"
    tagvalue = "usename,cliente"
```

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml restart lab-telegraf && sleep 20
curl -sG -u lab_leitura:lab-ficticio-InfluxLeitura-2026-x9Q http://127.0.0.1:4101/query --data-urlencode db=telegraf_lab --data-urlencode "q=SHOW TAG VALUES FROM pg_conexoes_por_processo WITH KEY = cliente"
curl -sG -u lab_leitura:lab-ficticio-InfluxLeitura-2026-x9Q http://127.0.0.1:4101/query --data-urlencode db=telegraf_lab --data-urlencode "q=SELECT last(cl_idle) FROM pgbouncer_pools"
```

Esperado:
- pelo menos um IP da rede `espelho`, do Workers ou de um backend que já usou o primário;
- um valor numérico, o que confirma o campo `cl_idle` usado em `clientesPoolerApiPico`.

Se o campo tiver outro nome nesta versão do Telegraf, ajuste a consulta e registre.

- [x] **Passo 6: conferir as consultas contra os dados reais**

Usa a execução de verificação da Task 30, refeita só para este passo.

Comandos (na raiz):

```bash
docker compose -f docker-compose.lab.yml run --rm lab-limpeza && docker compose -f docker-compose.lab.yml restart lab-workers lab-backend && docker compose -f docker-compose.lab.yml up -d --wait lab-backend
INICIO=$(date -u +%Y-%m-%dT%H:%M:%SZ)
docker compose -f docker-compose.lab.yml run --rm -T lab-k6 run --quiet -e SCENARIO=fw1_smoke --out influxdb=http://lab-influxdb:8086/k6_lab --tag execucao=t32 write-test.js
FIM=$(date -u +%Y-%m-%dT%H:%M:%SZ)
cd BackEnd && npx tsx -e "import('./src/scripts/lab/influx.js').then(async i=>{const c=await i.coletarDaRodada(i.criarConsultaInflux({usuario:'lab_leitura',senha:'lab-ficticio-InfluxLeitura-2026-x9Q'}),{inicio:new Date(process.argv[1]),fim:new Date(process.argv[2])},'t32',new Map([['lab-borda',1],['lab-backend',4],['lab-workers',1],['lab-db-primario',1],['lab-db-replica',1],['lab-pooler-replica',0.25],['lab-redis-geral',1],['lab-redis-rate-limit',1],['lab-mercadopago-mock',0.5],['lab-k6',2]]));console.log(JSON.stringify(c,null,1))})" "$INICIO" "$FIM" && cd ..
curl -s -XPOST -u lab_escrita:lab-ficticio-InfluxEscrita-2026-x9Q http://127.0.0.1:4101/query --data-urlencode db=k6_lab --data-urlencode "q=DELETE FROM /.*/ WHERE \"execucao\" = 't32'"
```

Esperado:
- um JSON sem `null` e sem `NaN` nos campos de CPU;
- `respostasPorCodigo` com `"200"` e `"202"`;
- `maxConnections.primario` igual a `450`;
- `errosPorEtapa` igual a `{}`.

Qualquer `NaN` aponta uma consulta sem dado. Corrija a consulta e registre na entrega.

- [ ] **Passo 7:** commit a critério do Pedro.

### Task 33: Relatório, nome da execução e `execucao.json` (`relatorio.ts`)

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/relatorio.ts`
- Criar: `BackEnd/src/scripts/lab/__tests__/relatorio.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import type { ColetaDaRodada } from '../influx.js';
import { OPCOES_PADRAO } from '../opcoes.js';
import { avaliarValidade } from '../validade.js';
import { AVISO_FIXO, idDaExecucao, lerResumoK6, linkGrafana, montarExecucaoJson, montarRelatorio, type DadosDaRodada } from '../relatorio.js';

const INICIO = new Date('2026-12-20T13:05:00Z'); // 10:05 em Brasília
const JANELA = { inicio: INICIO, fim: new Date('2026-12-20T13:07:00Z') };
const RESUMO = JSON.stringify({ metrics: {
  http_reqs: { count: 40, rate: 12.5 }, iterations: { count: 10 }, vus_max: { max: 10 },
  http_req_duration: { med: 50, 'p(95)': 120, 'p(99)': 200 },
  cp_checkout_duration: { med: 80, 'p(95)': 150, 'p(99)': 210 },
  cp_pix_pronto_duration: { med: 3100, 'p(95)': 3300, 'p(99)': 3400 },
} });
const COLETA: ColetaDaRodada = {
  cpuVmP95Pct: 40, cpuK6P95PctDoCpuset: 10, cpuBordaP95PctDoLimite: 5, cpuPoolerP95PctDoLimite: 3, memoriaVmPicoPct: 70, containersNoTetoDeCpu: [],
  saturacao: [{ servico: 'lab-backend', cpuPicoPctDoLimite: 30, memoriaPicoPct: 20 }], conexoesPico: { primario: 20, replica: 12 },
  maxConnections: { primario: 450, replica: 450 }, clWaitingPico: 0, filaPixPico: 2, filaEmailsPico: 1, atrasoReplicaPicoS: 0.2,
  poolPorProcesso: { '172.20.0.5': 9 }, clientesPoolerApiPico: 6, respostasPorCodigo: { 200: 30, 202: 10 }, errosPorEtapa: {},
};
const medicoes = { ...COLETA, faseDeChegadaAberta: false, droppedIterations: 0, containersComOomOuReinicio: [] as string[] };

function dados(extra: Partial<DadosDaRodada> = {}): DadosDaRodada {
  const id = idDaExecucao(INICIO, 'abertura', 'fw1_smoke', OPCOES_PADRAO);
  return { id, cenario: 'abertura', fase: 'fw1_smoke', opcoes: OPCOES_PADRAO, janela: JANELA, codigoK6: 0,
    k6: lerResumoK6(RESUMO), coleta: COLETA, validade: avaliarValidade(medicoes), ...extra };
}

describe('relatorio.ts (Spec 4.13)', () => {
  it('nomeia a execução no formato da Spec, no horário de Brasília', () => {
    expect(idDaExecucao(INICIO, 'abertura', 'fw1_smoke', OPCOES_PADRAO)).toBe('2026-12-20_1005_abertura-fw1_smoke_neon-1cu_poolpadrao_mp0_r2');
    expect(idDaExecucao(INICIO, 'leitura', 'f1_smoke', { ...OPCOES_PADRAO, pool: 9, latenciaMpMs: 500, replicasBackend: 3 }))
      .toBe('2026-12-20_1005_leitura-f1_smoke_neon-1cu_pool9_mp500_r3');
  });

  it('lê o resumo do k6 por etapa', () => {
    const k6 = lerResumoK6(RESUMO);
    expect(k6).toMatchObject({ reqPorSegundo: 12.5, iteracoes: 10, droppedIterations: 0, vusMax: 10 });
    expect(k6.etapas.map((e) => e.metrica)).toEqual(['http_req_duration', 'cp_checkout_duration', 'cp_pix_pronto_duration']);
    expect(k6.etapas[2]).toEqual({ metrica: 'cp_pix_pronto_duration', p50: 3100, p95: 3300, p99: 3400 });
  });

  it('o link do Grafana abre a Rodada filtrada pela execução e pela janela', () => {
    expect(linkGrafana('x', JANELA)).toBe(`http://127.0.0.1:3101/d/lab-rodada?var-execucao=x&from=${INICIO.getTime()}&to=${JANELA.fim.getTime()}`);
  });

  it('o RELATORIO.md tem o aviso fixo e as 7 seções', () => {
    const md = montarRelatorio(dados());
    expect(md.split('\n')[2]).toBe(`> ${AVISO_FIXO}`);
    for (const secao of ['## 1. Identificação', '## 2. Validade', '## 3. Resultados', '## 4. Saturação por componente', '## 5. Grafana', '## 6. Conclusão / gargalo']) {
      expect(md).toContain(secao);
    }
    expect(md).toContain('**VÁLIDA**');
    expect(md).toContain('cp_pix_pronto_duration');
    expect(md).toContain('172.20.0.5: 9');
  });

  it('marca INVÁLIDA com os motivos e registra thresholds reprovados (código 99) sem invalidar', () => {
    const invalida = avaliarValidade({ ...medicoes, cpuVmP95Pct: 90 });
    const md = montarRelatorio(dados({ validade: invalida, codigoK6: 99 }));
    expect(md).toContain('**INVÁLIDA**');
    expect(md).toContain(invalida.motivos[0]);
    expect(md).toContain('thresholds do k6 reprovados (código 99)');
  });

  it('execucao.json traz os campos da Spec 4.13', () => {
    const json = montarExecucaoJson(dados(), {
      gitSha: 'abc', alteracoesLocais: true, digests: { 'redis:8.2': 'redis@sha256:aaa' }, versaoK6: 'k6 v1.6.1',
      versaoNode: 'v22.12.0', memoriaVmBytes: 23e9, cpusVm: 12, tamanhoBancoBytes: 1.1e9,
    });
    expect(Object.keys(json).sort()).toEqual([
      'alteracoesLocais', 'cenario', 'cpusVm', 'digests', 'fase', 'fim', 'gitSha', 'id', 'inicio', 'latenciaMpMs', 'memoriaVmBytes',
      'pool', 'presetPrimario', 'presetReplica', 'replicasBackend', 'resultadoK6', 'tamanhoBancoBytes', 'validade', 'versaoK6', 'versaoNode',
    ]);
    expect(json.pool).toBe('padrao');
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/relatorio.test.ts`

Esperado: FAIL com `Failed to load url ../relatorio.js`.

- [x] **Passo 3: implementar `BackEnd/src/scripts/lab/relatorio.ts`**

Nota sobre as seções: a Spec 4.13 lista 7 itens. O item 1 (aviso fixo) é o cabeçalho do documento, e os itens 2 a 7 viram as seções numeradas de 1 a 6.

```ts
import { UID_DASHBOARD_RODADA } from './dashboards.js';
import type { ColetaDaRodada, Janela } from './influx.js';
import type { OpcoesLab } from './opcoes.js';
import type { ResultadoValidade } from './validade.js';

export const AVISO_FIXO = 'Números absolutos otimistas: sem latência de rede, armazenamento Neon, autoscaling, cold start nem limites do Upstash';
export const URL_GRAFANA = 'http://127.0.0.1:3101';
/** Código de saída do k6 quando um threshold reprova: resultado da rodada, não falha do laboratório. */
export const CODIGO_K6_THRESHOLD = 99;

const HORA_BRASILIA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** Pasta e tag da execução: AAAA-MM-DD_HHMM_<cenario>-<fase>_<preset>_pool<N|padrao>_mp<latencia>_r<replicas>. */
export function idDaExecucao(inicio: Date, cenario: string, fase: string, o: OpcoesLab): string {
  const p = Object.fromEntries(HORA_BRASILIA.formatToParts(inicio).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}_${p.hour}${p.minute}_${cenario}-${fase}_${o.presetPrimario}_pool${o.pool ?? 'padrao'}_mp${o.latenciaMpMs}_r${o.replicasBackend}`;
}

export function linkGrafana(id: string, j: Janela): string {
  return `${URL_GRAFANA}/d/${UID_DASHBOARD_RODADA}?var-execucao=${encodeURIComponent(id)}&from=${j.inicio.getTime()}&to=${j.fim.getTime()}`;
}

export interface EtapaK6 { metrica: string; p50: number; p95: number; p99: number }
export interface ResultadosK6 { reqPorSegundo: number; iteracoes: number; droppedIterations: number; vusMax: number; etapas: EtapaK6[] }

/** Lê o --summary-export do k6 (k6-resumo.json): http_req_duration e as Trends cp_*_duration presentes. */
export function lerResumoK6(json: string): ResultadosK6 {
  const m = (JSON.parse(json) as { metrics: Record<string, Record<string, number>> }).metrics;
  const etapas = Object.keys(m)
    .filter((nome) => nome === 'http_req_duration' || /^cp_.*_duration$/.test(nome))
    .map((nome) => ({ metrica: nome, p50: m[nome].med, p95: m[nome]['p(95)'], p99: m[nome]['p(99)'] }));
  return {
    reqPorSegundo: m.http_reqs?.rate ?? 0, iteracoes: m.iterations?.count ?? 0,
    droppedIterations: m.dropped_iterations?.count ?? 0, vusMax: m.vus_max?.max ?? m.vus_max?.value ?? 0, etapas,
  };
}

export interface DadosDaRodada {
  id: string; cenario: string; fase: string; opcoes: OpcoesLab; janela: Janela; codigoK6: number;
  k6: ResultadosK6; coleta: ColetaDaRodada; validade: ResultadoValidade;
}

const n = (v: number, casas = 1) => (Number.isFinite(v) ? v.toFixed(casas) : 'sem dado');
const lista = (r: Record<string, number>) => Object.entries(r).map(([k, v]) => `${k}: ${v}`).join(', ') || 'nenhum';

export function montarRelatorio(d: DadosDaRodada): string {
  const c = d.coleta;
  return [
    `# Rodada ${d.id}`,
    '',
    `> ${AVISO_FIXO}`,
    '',
    '## 1. Identificação',
    `- Cenário/fase: ${d.cenario} / ${d.fase}`,
    `- Primário: ${d.opcoes.presetPrimario}; réplica: ${d.opcoes.presetReplica}; pool Prisma: ${d.opcoes.pool ?? 'padrão do Prisma'}`,
    `- Latência do mock do Mercado Pago: ${d.opcoes.latenciaMpMs} ms; réplicas do backend: ${d.opcoes.replicasBackend}`,
    `- Janela: ${d.janela.inicio.toISOString()} → ${d.janela.fim.toISOString()}`,
    '',
    '## 2. Validade',
    `**${d.validade.valida ? 'VÁLIDA' : 'INVÁLIDA'}**`,
    '',
    '| Critério | Valor | Situação |',
    '|---|---|---|',
    ...d.validade.criterios.map((k) => `| ${k.descricao} | ${k.valor} | ${k.informativo ? 'informativo' : k.ok ? 'ok' : 'reprovado'} |`),
    ...(d.validade.motivos.length ? ['', `Motivos: ${d.validade.motivos.join('; ')}`] : []),
    '',
    '## 3. Resultados',
    `- Requisições/s: ${n(d.k6.reqPorSegundo)}; iterações: ${d.k6.iteracoes}; VUs máx.: ${d.k6.vusMax}; dropped_iterations: ${d.k6.droppedIterations}`,
    ...(d.codigoK6 === CODIGO_K6_THRESHOLD ? ['- Observação: thresholds do k6 reprovados (código 99). É resultado da rodada; não afeta a validade.'] : []),
    '',
    '| Etapa | p50 (ms) | p95 (ms) | p99 (ms) |',
    '|---|---|---|---|',
    ...d.k6.etapas.map((e) => `| ${e.metrica} | ${n(e.p50, 0)} | ${n(e.p95, 0)} | ${n(e.p99, 0)} |`),
    '',
    `- Respostas por código: ${lista(c.respostasPorCodigo)}`,
    `- Erros por etapa|código: ${lista(c.errosPorEtapa)}`,
    '',
    '## 4. Saturação por componente',
    '| Serviço | CPU pico (% do limite) | Memória pico (%) |',
    '|---|---|---|',
    ...c.saturacao.map((s) => `| ${s.servico} | ${n(s.cpuPicoPctDoLimite)} | ${n(s.memoriaPicoPct)} |`),
    '',
    `- Conexões pico: primário ${n(c.conexoesPico.primario, 0)}/${n(c.maxConnections.primario, 0)}; réplica ${n(c.conexoesPico.replica, 0)}/${n(c.maxConnections.replica, 0)}`,
    `- PgBouncer: cl_waiting pico ${n(c.clWaitingPico, 0)}; clientes cp_api_v1 pico ${n(c.clientesPoolerApiPico, 0)}`,
    `- Pool efetivo por processo (cp_api_v1 no primário): ${lista(c.poolPorProcesso)}`,
    `- Filas BullMQ (pico em espera): pix-geracao ${n(c.filaPixPico, 0)}; emails ${n(c.filaEmailsPico, 0)}`,
    `- Atraso da réplica (pico): ${n(c.atrasoReplicaPicoS, 2)} s`,
    `- No próprio teto de CPU: ${c.containersNoTetoDeCpu.join(', ') || 'nenhum'}`,
    '',
    '## 5. Grafana',
    linkGrafana(d.id, d.janela),
    '',
    '## 6. Conclusão / gargalo',
    '_A preencher por quem analisa a rodada._',
    '',
  ].join('\n');
}

export interface AmbienteDaRodada {
  gitSha: string; alteracoesLocais: boolean; digests: Record<string, string>; versaoK6: string; versaoNode: string;
  memoriaVmBytes: number; cpusVm: number; tamanhoBancoBytes: number;
}

export function montarExecucaoJson(d: DadosDaRodada, a: AmbienteDaRodada) {
  return {
    id: d.id, inicio: d.janela.inicio.toISOString(), fim: d.janela.fim.toISOString(),
    gitSha: a.gitSha, alteracoesLocais: a.alteracoesLocais,
    presetPrimario: d.opcoes.presetPrimario, presetReplica: d.opcoes.presetReplica, pool: d.opcoes.pool ?? 'padrao',
    replicasBackend: d.opcoes.replicasBackend, latenciaMpMs: d.opcoes.latenciaMpMs, cenario: d.cenario, fase: d.fase,
    digests: a.digests, versaoK6: a.versaoK6, versaoNode: a.versaoNode, memoriaVmBytes: a.memoriaVmBytes, cpusVm: a.cpusVm,
    tamanhoBancoBytes: a.tamanhoBancoBytes, resultadoK6: d.codigoK6, validade: d.validade,
  };
}
```

- [x] **Passo 4: rodar e ver passar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/relatorio.test.ts`

Esperado: PASS, 6 testes.

- [x] **Passo 5: regressão**

Comandos (em `BackEnd`): `npx vitest run src/scripts/lab`, `npm test` e `npm run build`

Esperado: PASS e build sem erros.

- [ ] **Passo 6:** commit a critério do Pedro.

**Suposições das Tasks 31–33**, não verificadas por execução:
- O `--summary-export` do k6 1.6.1 usa as chaves `med`, `p(95)`, `p(99)`, `rate`, `count` e `max`. A CLI (5b2) passa `--summary-trend-stats` com `p(99)`.
- As subconsultas InfluxQL (`SELECT … FROM (SELECT …)`) estão disponíveis no InfluxDB 1.8. O Passo 6 da Task 32 confere isso contra dados reais.

### Task 34: CLI do laboratório (`comandos.ts`, `lab.ts`) e scripts `lab:*`

**Arquivos:**
- Criar: `BackEnd/src/scripts/lab/comandos.ts`
- Criar: `BackEnd/src/scripts/lab/__tests__/comandos.test.ts`
- Criar: `BackEnd/src/scripts/lab/lab.ts`
- Modificar: `BackEnd/src/scripts/lab/dashboards.ts`, trocando `const SERVICOS_DO_ESPELHO` por `export const SERVICOS_DO_ESPELHO`
- Modificar: `BackEnd/package.json`

- [x] **Passo 1: escrever o teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import type { ComposeNormalizado } from '../compose.js';
import { ErroLab } from '../erro-lab.js';
import { arquivoEnv, faseDeChegadaAberta, lerComando, lerPs, limitesDoCompose, situacaoDaSubida } from '../comandos.js';

const comLimite = (cpus: number) => ({ deploy: { resources: { limits: { cpus } } } });

describe('comandos.ts', () => {
  it('lê os comandos e repassa as opções do up', () => {
    expect(lerComando(['up', '--preset=neon-2cu'])).toEqual({ comando: 'up', argsDeOpcoes: ['--preset=neon-2cu'] });
    expect(lerComando(['down'])).toEqual({ comando: 'down' });
    expect(lerComando(['run', '--cenario=abertura', '--fase=fw1_smoke'])).toEqual({ comando: 'run', cenario: 'abertura', fase: 'fw1_smoke' });
  });

  it('recusa comando, cenário e fase inválidos, e opções de estudo no run', () => {
    expect(() => lerComando(['subir'])).toThrow(ErroLab);
    expect(() => lerComando(['down', '-v'])).toThrow(ErroLab);
    expect(() => lerComando(['run', '--cenario=escrita', '--fase=fw1_smoke'])).toThrow(/leitura ou abertura/);
    expect(() => lerComando(['run', '--cenario=abertura', '--fase=f1_smoke'])).toThrow(/fw1_smoke/);
    expect(() => lerComando(['run', '--cenario=abertura', '--fase=fw1_smoke', '--pool=9'])).toThrow(/lab:up/);
  });

  it('identifica as fases de chegada aberta', () => {
    expect(faseDeChegadaAberta('abertura', 'fw5_abertura')).toBe(true);
    expect(faseDeChegadaAberta('leitura', 'f6_abertura')).toBe(true);
    expect(faseDeChegadaAberta('abertura', 'fw1_smoke')).toBe(false);
  });

  it('gera o compose.env ordenado e recusa valor que o env-file não representa', () => {
    expect(arquivoEnv({ B: '2', A: 'sslmode=require&connection_limit=9' })).toBe('A=sslmode=require&connection_limit=9\nB=2\n');
    expect(() => arquivoEnv({ A: 'com espaço' })).toThrow(ErroLab);
  });

  it('tira os limites de CPU do compose, inclusive do k6', () => {
    const servicos = Object.fromEntries(['lab-borda', 'lab-backend', 'lab-workers', 'lab-db-primario', 'lab-db-replica', 'lab-pooler-replica',
      'lab-redis-geral', 'lab-redis-rate-limit', 'lab-mercadopago-mock', 'lab-k6'].map((s) => [s, comLimite(s === 'lab-k6' ? 2 : 1)]));
    const limites = limitesDoCompose({ services: servicos } as ComposeNormalizado);
    expect(limites.get('lab-k6')).toBe(2);
    expect(limites.size).toBe(10);
    expect(() => limitesDoCompose({ services: { ...servicos, 'lab-k6': {} } } as ComposeNormalizado)).toThrow(ErroLab);
  });

  it('lê o ps em array ou em linhas JSON', () => {
    const linha = { Service: 'lab-borda', State: 'running', Health: '', ExitCode: 0 };
    expect(lerPs(JSON.stringify([linha]))).toEqual([linha]);
    expect(lerPs(`${JSON.stringify(linha)}\n${JSON.stringify({ ...linha, Service: 'lab-k6' })}\n`)).toHaveLength(2);
    expect(lerPs('')).toEqual([]);
  });

  it('decide se a subida terminou ou falhou', () => {
    const ok = [
      { Service: 'lab-backend', State: 'running', Health: 'healthy', ExitCode: 0 },
      { Service: 'lab-borda', State: 'running', Health: '', ExitCode: 0 },
      { Service: 'lab-seed', State: 'exited', Health: '', ExitCode: 0 },
    ];
    expect(situacaoDaSubida(ok)).toEqual({ pronto: true, falhas: [] });
    expect(situacaoDaSubida([...ok, { Service: 'lab-db-replica', State: 'running', Health: 'starting', ExitCode: 0 }]).pronto).toBe(false);
    expect(situacaoDaSubida([...ok, { Service: 'lab-migracao', State: 'exited', Health: '', ExitCode: 1 }]).falhas).toEqual(['lab-migracao saiu com código 1']);
    expect(situacaoDaSubida([...ok, { Service: 'lab-db-primario', State: 'running', Health: 'unhealthy', ExitCode: 0 }]).falhas).toEqual(['lab-db-primario unhealthy']);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/comandos.test.ts`

Esperado: FAIL com `Failed to load url ../comandos.js`.

- [x] **Passo 3: implementar `BackEnd/src/scripts/lab/comandos.ts`**

Antes, em `dashboards.ts`, troque `const SERVICOS_DO_ESPELHO = [` por `export const SERVICOS_DO_ESPELHO = [`.

```ts
import { cpusDoServico, type ComposeNormalizado } from './compose.js';
import { SERVICOS_DO_ESPELHO } from './dashboards.js';
import { ErroLab } from './erro-lab.js';

/** Cenários da Spec 4.10: script do k6, fases aceitas e fases de chegada aberta (critério dropped_iterations). */
export const CENARIOS = {
  leitura: { script: 'stress-test.js', fases: ['f1_smoke', 'f2_carga', 'f3_pressao', 'f4_stress', 'f5_pico', 'f6_abertura'], chegadaAberta: ['f6_abertura'] },
  abertura: { script: 'write-test.js', fases: ['fw1_smoke', 'fw2_carga', 'fw3_stress', 'fw4_pico', 'fw5_abertura'], chegadaAberta: ['fw5_abertura'] },
} as const;
export type Cenario = keyof typeof CENARIOS;

export type ComandoLab =
  | { comando: 'up'; argsDeOpcoes: string[] }
  | { comando: 'down' | 'reset' | 'verificar' | 'dashboards' }
  | { comando: 'run'; cenario: Cenario; fase: string };

export function lerComando(argv: readonly string[]): ComandoLab {
  const [comando, ...resto] = argv;
  switch (comando) {
    case 'up':
      return { comando, argsDeOpcoes: [...resto] };
    case 'down': case 'reset': case 'verificar': case 'dashboards':
      if (resto.length > 0) throw new ErroLab(`${comando} não aceita opções (recebido: ${resto.join(' ')})`);
      return { comando };
    case 'run': {
      const estranhos = resto.filter((a) => !a.startsWith('--cenario=') && !a.startsWith('--fase='));
      if (estranhos.length > 0) throw new ErroLab(`run aceita só --cenario e --fase; preset, pool, latência e réplicas mudam com lab:up (recebido: ${estranhos.join(' ')})`);
      const valor = (chave: string) => resto.find((a) => a.startsWith(`${chave}=`))?.slice(chave.length + 1);
      const cenario = valor('--cenario');
      if (cenario !== 'leitura' && cenario !== 'abertura') throw new ErroLab('--cenario deve ser leitura ou abertura');
      const fase = valor('--fase');
      const fases: readonly string[] = CENARIOS[cenario].fases;
      if (!fase || !fases.includes(fase)) throw new ErroLab(`--fase de ${cenario} deve ser uma de: ${fases.join(', ')}`);
      return { comando, cenario, fase };
    }
    default:
      throw new ErroLab(`Comando desconhecido: ${comando ?? '(nenhum)'}. Use up, down, reset, verificar, run ou dashboards.`);
  }
}

export function faseDeChegadaAberta(cenario: Cenario, fase: string): boolean {
  return (CENARIOS[cenario].chegadaAberta as readonly string[]).includes(fase);
}

/** Conteúdo do --env-file do compose. Valores com espaço, aspas, # ou barra invertida não são aceitos. */
export function arquivoEnv(variaveis: Record<string, string>): string {
  return Object.keys(variaveis).sort().map((chave) => {
    const valor = variaveis[chave];
    if (!/^[^\s"'#\\]*$/.test(valor)) throw new ErroLab(`Valor inválido para o env-file em ${chave}: ${valor}`);
    return `${chave}=${valor}\n`;
  }).join('');
}

/** Portas publicadas em 127.0.0.1 (Spec 4.4) e o serviço do laboratório que pode ocupá-las. */
export const PORTAS_DO_LAB: Readonly<Record<number, string>> = { 4100: 'lab-borda', 3101: 'lab-grafana', 4101: 'lab-influxdb' };

/** userlist do PgBouncer: senhas fictícias das roles (Tasks 15 e 18). */
export const USUARIOS_PGBOUNCER = [
  { nome: 'cp_api_v1', senha: 'lab-ficticio-ApiRuntime-2026-x9Qz7' },
  { nome: 'cp_workers_v1', senha: 'lab-ficticio-WorkersRuntime-2026-x9Q' },
  { nome: 'lab_monitor', senha: 'lab-ficticio-Monitor-2026-x9Q' },
] as const;

/** Serviço → CPUs do compose renderizado, para validade e saturação (inclui o lab-k6, medido contra o cpuset). */
export function limitesDoCompose(compose: ComposeNormalizado): Map<string, number> {
  const limites = new Map<string, number>();
  for (const servico of [...SERVICOS_DO_ESPELHO, 'lab-k6']) {
    const definicao = compose.services[servico];
    const cpus = definicao ? cpusDoServico(definicao) : null;
    if (cpus === null || cpus <= 0) throw new ErroLab(`${servico} sem limite de CPU no compose`);
    limites.set(servico, cpus);
  }
  return limites;
}

export interface LinhaPs { Service: string; State: string; Health?: string; ExitCode?: number }

/** `docker compose ps --format json`: array (versões antigas) ou uma linha JSON por container. */
export function lerPs(saida: string): LinhaPs[] {
  const texto = saida.trim();
  if (texto === '') return [];
  if (texto.startsWith('[')) return JSON.parse(texto) as LinhaPs[];
  return texto.split('\n').filter(Boolean).map((linha) => JSON.parse(linha) as LinhaPs);
}

/** Subida pronta: com healthcheck, healthy; sem, running; pontuais, terminados com 0. */
export function situacaoDaSubida(linhas: readonly LinhaPs[]): { pronto: boolean; falhas: string[] } {
  const falhas: string[] = [];
  for (const l of linhas) {
    if (l.State === 'exited' && (l.ExitCode ?? 0) !== 0) falhas.push(`${l.Service} saiu com código ${l.ExitCode}`);
    if (l.Health === 'unhealthy') falhas.push(`${l.Service} unhealthy`);
  }
  const pronto = falhas.length === 0 && linhas.every((l) =>
    (l.State === 'exited' && (l.ExitCode ?? 0) === 0) || (l.State === 'running' && (!l.Health || l.Health === 'healthy')));
  return { pronto, falhas };
}
```

- [x] **Passo 4: rodar e ver passar**

Comando (em `BackEnd`): `npx vitest run src/scripts/lab/__tests__/comandos.test.ts src/scripts/lab/__tests__/dashboards.test.ts`

Esperado: PASS, 7 + 7 testes.

- [x] **Passo 5: implementar `BackEnd/src/scripts/lab/lab.ts`**

```ts
/**
 * CLI do laboratório espelho de carga (Spec 4.15). Uso pelos scripts npm run lab:* (cwd = BackEnd).
 *   up [--preset= --preset-replica= --pool= --replicas-backend= --latencia-mp=] | down | reset | verificar
 *   run --cenario=leitura|abertura --fase=<fase> | dashboards
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { CENARIOS, arquivoEnv, faseDeChegadaAberta, lerComando, lerPs, limitesDoCompose, PORTAS_DO_LAB, situacaoDaSubida, USUARIOS_PGBOUNCER, type Cenario } from './comandos.js';
import { lerComposeJson, type ComposeNormalizado } from './compose.js';
import { conferirConformidade, type Manifesto } from './conformidade.js';
import { gerarDashboards } from './dashboards.js';
import { ARQUIVO_COMPOSE, ARQUIVO_COMPOSE_ENV, argsEventosDeOom, compose, containersComOom, containersComProblema, executar, exigirSucesso, lerDigests, lerInfoDocker, lerInspect, PASTA_GERADA, type EstadoContainer } from './docker.js';
import { ErroLab } from './erro-lab.js';
import { coletarDaRodada, credencialDeLeitura, criarConsultaInflux } from './influx.js';
import { lerOpcoes, montarConfiguracao, OPCOES_PADRAO, variaveisCompose, type OpcoesLab } from './opcoes.js';
import { renderizarPgbouncerIni, renderizarUserlist } from './pgbouncer.js';
import { problemasDeEnvFile, problemasDeRecursos, problemasDoCompose } from './preflight.js';
import { lerPreset, type PresetBanco } from './presets.js';
import { CODIGO_K6_THRESHOLD, idDaExecucao, lerResumoK6, montarExecucaoJson, montarRelatorio, type AmbienteDaRodada } from './relatorio.js';
import { avaliarValidade } from './validade.js';

const PASTA_LAB = path.join(process.cwd(), 'test-support', 'lab');
const ARQUIVO_MANIFESTO = path.join(PASTA_LAB, 'manifesto-producao.json');
const ARQUIVO_ENV_PADRAO = path.join(PASTA_GERADA, 'compose.padrao.env');
const ARQUIVO_OPCOES = path.join(PASTA_GERADA, 'opcoes.json');
const PASTA_RESULTADOS = path.join(process.cwd(), 'test-results', 'lab');
const IMAGEM_APP = 'contapassos-lab-app:local';
const TEMPO_MAXIMO_SUBIDA_MS = 15 * 60_000;
const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function carregarPresets(): Map<string, PresetBanco> {
  const pasta = path.join(PASTA_LAB, 'presets');
  return new Map(readdirSync(pasta).filter((a) => a.endsWith('.env')).map((a) => {
    const nome = a.slice(0, -'.env'.length);
    return [nome, lerPreset(nome, readFileSync(path.join(pasta, a), 'utf8'))] as const;
  }));
}

function gravarSeMudou(caminho: string, conteudo: string): boolean {
  if (existsSync(caminho) && readFileSync(caminho, 'utf8') === conteudo) return false;
  writeFileSync(caminho, conteudo);
  return true;
}

/** Grava compose.env, o env padrão (conformidade), o pgbouncer.ini e o userlist. Devolve se o pooler precisa reiniciar. */
function gerarArquivos(opcoes: OpcoesLab, presets: Map<string, PresetBanco>): boolean {
  mkdirSync(path.join(PASTA_GERADA, 'dashboards'), { recursive: true });
  const cfg = montarConfiguracao(opcoes, presets);
  writeFileSync(ARQUIVO_COMPOSE_ENV, arquivoEnv(variaveisCompose(cfg)));
  writeFileSync(ARQUIVO_ENV_PADRAO, arquivoEnv(variaveisCompose(montarConfiguracao(OPCOES_PADRAO, presets))));
  writeFileSync(ARQUIVO_OPCOES, JSON.stringify(opcoes, null, 2));
  const ini = gravarSeMudou(path.join(PASTA_GERADA, 'pgbouncer.ini'), renderizarPgbouncerIni(cfg.poolPgbouncer));
  const usuarios = gravarSeMudou(path.join(PASTA_GERADA, 'userlist.txt'), renderizarUserlist(USUARIOS_PGBOUNCER));
  return ini || usuarios;
}

async function renderizarCompose(arquivoEnvDoCompose = ARQUIVO_COMPOSE_ENV): Promise<ComposeNormalizado> {
  const args = ['compose', '-f', ARQUIVO_COMPOSE, '--env-file', arquivoEnvDoCompose, '--profile', 'k6', 'config', '--format', 'json'];
  return lerComposeJson(exigirSucesso(await executar('docker', args), 'docker compose config').saida);
}

/** Item 1 do preflight: só sem interpolação o compose mostra o env_file (ver problemasDeEnvFile). */
async function servicosSemInterpolacao(): Promise<{ services: Record<string, { env_file?: unknown }> }> {
  const args = ['compose', '-f', ARQUIVO_COMPOSE, '--env-file', ARQUIVO_COMPOSE_ENV, '--profile', 'k6', 'config', '--no-interpolate', '--format', 'json'];
  return JSON.parse(exigirSucesso(await executar('docker', args), 'docker compose config --no-interpolate').saida);
}

/** A conformidade só exige que o padrão seja igual a produção (Spec 4.14): renderiza com OPCOES_PADRAO. */
async function problemasDeConformidade(): Promise<string[]> {
  const manifesto = JSON.parse(readFileSync(ARQUIVO_MANIFESTO, 'utf8')) as Manifesto;
  const padrao = montarConfiguracao(OPCOES_PADRAO, carregarPresets());
  return conferirConformidade(await renderizarCompose(ARQUIVO_ENV_PADRAO), manifesto, renderizarPgbouncerIni(padrao.poolPgbouncer));
}

function portaLivre(porta: number): Promise<boolean> {
  return new Promise((resolve) => {
    const servidor = createServer();
    servidor.once('error', () => resolve(false));
    servidor.listen(porta, '127.0.0.1', () => servidor.close(() => resolve(true)));
  });
}

async function servicoRodando(servico: string): Promise<boolean> {
  const r = await compose(['ps', '--status', 'running', '-q', servico]);
  return r.codigo === 0 && r.saida.trim() !== '';
}

async function problemasDePortas(): Promise<string[]> {
  const problemas: string[] = [];
  for (const [porta, servico] of Object.entries(PORTAS_DO_LAB)) {
    if (!(await portaLivre(Number(porta))) && !(await servicoRodando(servico))) problemas.push(`porta ${porta} ocupada por outro processo (reservada para ${servico})`);
  }
  return problemas;
}

async function infoDocker() {
  return lerInfoDocker(exigirSucesso(await executar('docker', ['info', '--format', '{{json .}}']), 'docker info').saida);
}

async function aguardarSubida(): Promise<void> {
  const limite = Date.now() + TEMPO_MAXIMO_SUBIDA_MS;
  while (Date.now() < limite) {
    const { pronto, falhas } = situacaoDaSubida(lerPs(exigirSucesso(await compose(['ps', '-a', '--format', 'json']), 'docker compose ps').saida));
    if (falhas.length > 0) throw new ErroLab(`subida falhou: ${falhas.join('; ')} (veja docker compose logs)`);
    if (pronto) return;
    await esperar(3000);
  }
  throw new ErroLab(`laboratório não ficou pronto em ${TEMPO_MAXIMO_SUBIDA_MS / 60_000} min`);
}

/** Saída bloqueada (Spec 4.8, CA5). Código 3 = alcançou a internet. */
const SCRIPT_SAIDA = "require('dns').promises.lookup('api.resend.com').then(()=>process.exit(3),()=>fetch('https://api.resend.com',{signal:AbortSignal.timeout(5000)}).then(()=>process.exit(3),()=>process.exit(0)))";

async function exigirSaidaBloqueada(): Promise<void> {
  for (const servico of ['lab-backend', 'lab-workers']) {
    const r = await compose(['exec', '-T', servico, 'node', '-e', SCRIPT_SAIDA]);
    if (r.codigo === 3) {
      await compose(['--profile', 'k6', 'down'], { mostrar: true });
      throw new ErroLab(`${servico} alcançou a internet: laboratório derrubado`);
    }
    exigirSucesso(r, `verificação de saída em ${servico}`);
  }
}

async function gravarDashboards(c: ComposeNormalizado): Promise<void> {
  for (const [nome, json] of gerarDashboards(c)) writeFileSync(path.join(PASTA_GERADA, 'dashboards', nome), JSON.stringify(json, null, 2));
}

async function up(argsDeOpcoes: string[]): Promise<void> {
  const opcoes = lerOpcoes(argsDeOpcoes);
  const reiniciarPooler = gerarArquivos(opcoes, carregarPresets());
  const c = await renderizarCompose();
  const problemas = [...problemasDeRecursos(await infoDocker()), ...(await problemasDePortas()), ...problemasDeEnvFile(await servicosSemInterpolacao()), ...problemasDoCompose(c), ...(await problemasDeConformidade())];
  if (problemas.length > 0) throw new ErroLab(`preflight recusou a subida:\n- ${problemas.join('\n- ')}`);
  await gravarDashboards(c);
  exigirSucesso(await compose(['build', 'lab-backend'], { mostrar: true }), 'build da imagem');
  // Primário antes: o hot standby exige max_connections da réplica >= o do primário na troca de preset.
  exigirSucesso(await compose(['up', '-d', 'lab-db-primario'], { mostrar: true }), 'subida do primário');
  await aguardarSubida();
  exigirSucesso(await compose(['up', '-d', '--remove-orphans'], { mostrar: true }), 'subida do laboratório');
  await aguardarSubida();
  // O compose não percebe mudança de conteúdo em arquivo montado: troca de pool exige reiniciar o pooler (CA3).
  if (reiniciarPooler) {
    exigirSucesso(await compose(['restart', 'lab-pooler-replica'], { mostrar: true }), 'reinício do pooler');
    await aguardarSubida();
  }
  await exigirSaidaBloqueada();
  console.log(`[lab] pronto: ${JSON.stringify(opcoes)}; borda http://127.0.0.1:4100, Grafana http://127.0.0.1:3101`);
}

async function estadosDosContainers(): Promise<EstadoContainer[]> {
  const ids = exigirSucesso(await compose(['ps', '-q']), 'docker compose ps').saida.split('\n').filter(Boolean);
  return ids.length === 0 ? [] : lerInspect(exigirSucesso(await executar('docker', ['inspect', ...ids]), 'docker inspect').saida);
}

/** O FLUSHALL da limpeza apaga os agendadores do BullMQ; o Workers os recria no boot. */
async function aguardarAgendadores(): Promise<void> {
  const limite = Date.now() + 60_000;
  while (Date.now() < limite) {
    const r = await compose(['exec', '-T', 'lab-redis-geral', 'redis-cli', '--scan', '--pattern', 'bull:expiration:*']);
    if (r.codigo === 0 && r.saida.trim() !== '') return;
    await esperar(2000);
  }
  throw new ErroLab('o Workers não recriou o agendador expiration em 60 s');
}

async function ambiente(c: ComposeNormalizado): Promise<AmbienteDaRodada> {
  const git = async (...args: string[]) => exigirSucesso(await executar('git', args), `git ${args[0]}`).saida.trim();
  const imagens = [...new Set(Object.values(c.services).map((s) => s.image).filter((i): i is string => !!i))];
  const info = await infoDocker();
  const sql = 'SELECT pg_database_size(current_database())';
  return {
    gitSha: await git('rev-parse', 'HEAD'),
    alteracoesLocais: (await git('status', '--porcelain')) !== '',
    digests: lerDigests(exigirSucesso(await executar('docker', ['image', 'inspect', ...imagens]), 'docker image inspect').saida),
    versaoK6: exigirSucesso(await compose(['run', '--rm', '-T', 'lab-k6', 'version']), 'k6 version').saida.trim().split('\n')[0],
    versaoNode: exigirSucesso(await executar('docker', ['run', '--rm', IMAGEM_APP, 'node', '--version']), 'versão do Node').saida.trim(),
    memoriaVmBytes: info.memTotalBytes,
    cpusVm: info.cpus,
    tamanhoBancoBytes: Number(exigirSucesso(await compose(['exec', '-T', 'lab-db-primario', 'psql', '-U', 'postgres', '-d', 'contapassos_lab', '-Atc', sql]), 'tamanho do banco').saida.trim()),
  };
}

async function run(cenario: Cenario, fase: string): Promise<void> {
  if (!existsSync(ARQUIVO_OPCOES) || !(await servicoRodando('lab-borda'))) throw new ErroLab('laboratório fora do ar: rode npm run lab:up antes');
  const opcoes = JSON.parse(readFileSync(ARQUIVO_OPCOES, 'utf8')) as OpcoesLab;

  console.log('[lab] estado inicial padronizado');
  exigirSucesso(await compose(['run', '--rm', 'lab-limpeza'], { mostrar: true }), 'limpeza');
  exigirSucesso(await compose(['restart', 'lab-workers', 'lab-backend'], { mostrar: true }), 'reinício do app');
  await aguardarSubida();
  await aguardarAgendadores();

  const inicio = new Date();
  const id = idDaExecucao(inicio, cenario, fase, opcoes);
  const pasta = path.join(PASTA_RESULTADOS, id);
  mkdirSync(pasta, { recursive: true });
  const antes = await estadosDosContainers();
  console.log(`[lab] execução ${id}`);
  const k6 = await compose(['run', '--rm', '-T', '-v', `${pasta}:/resultado`, 'lab-k6', 'run', '-e', `SCENARIO=${fase}`,
    '--out', 'influxdb=http://lab-influxdb:8086/k6_lab', '--tag', `execucao=${id}`,
    '--summary-trend-stats', 'avg,min,med,max,p(90),p(95),p(99)', '--summary-export', '/resultado/k6-resumo.json',
    CENARIOS[cenario].script], { mostrar: true });
  const fim = new Date();
  // 0 e 99 (threshold reprovado) são resultados da rodada; outro código é falha do laboratório.
  if (k6.codigo !== 0 && k6.codigo !== CODIGO_K6_THRESHOLD) throw new ErroLab(`k6 terminou com código ${k6.codigo}: rodada sem relatório`);
  await esperar(12_000); // o Telegraf grava a cada 5 s: garante o último ponto da janela
  const oom = containersComOom(exigirSucesso(await executar('docker', argsEventosDeOom(inicio, fim)), 'docker events').saida);

  const depois = await estadosDosContainers();
  const c = await renderizarCompose();
  const janela = { inicio, fim };
  const coleta = await coletarDaRodada(criarConsultaInflux(credencialDeLeitura(c)), janela, id, limitesDoCompose(c));
  const resumo = lerResumoK6(readFileSync(path.join(pasta, 'k6-resumo.json'), 'utf8'));
  const validade = avaliarValidade({
    ...coleta, faseDeChegadaAberta: faseDeChegadaAberta(cenario, fase),
    droppedIterations: resumo.droppedIterations, containersComOomOuReinicio: [...containersComProblema(antes, depois), ...oom],
  });
  const dados = { id, cenario, fase, opcoes, janela, codigoK6: k6.codigo, k6: resumo, coleta, validade };
  writeFileSync(path.join(pasta, 'RELATORIO.md'), montarRelatorio(dados));
  writeFileSync(path.join(pasta, 'execucao.json'), JSON.stringify(montarExecucaoJson(dados, await ambiente(c)), null, 2));
  const observacao = k6.codigo === CODIGO_K6_THRESHOLD ? ' (thresholds do k6 reprovados)' : '';
  console.log(`[lab] rodada ${validade.valida ? 'VÁLIDA' : `INVÁLIDA: ${validade.motivos.join('; ')}`}${observacao}`);
  console.log(`[lab] relatório: ${path.join(pasta, 'RELATORIO.md')}`);
}

async function main(): Promise<void> {
  const comando = lerComando(process.argv.slice(2));
  switch (comando.comando) {
    case 'up': return up(comando.argsDeOpcoes);
    case 'down':
      exigirSucesso(await compose(['--profile', 'k6', 'down', '--remove-orphans'], { mostrar: true }), 'down');
      return;
    case 'reset':
      // Só o projeto contapassos-lab (name: no compose): volumes de banco, InfluxDB e Grafana do laboratório.
      exigirSucesso(await compose(['--profile', 'k6', 'down', '-v', '--remove-orphans'], { mostrar: true }), 'reset');
      return;
    case 'verificar': {
      gerarArquivos(OPCOES_PADRAO, carregarPresets());
      const problemas = await problemasDeConformidade();
      if (problemas.length > 0) throw new ErroLab(`conformidade com o manifesto falhou:\n- ${problemas.join('\n- ')}`);
      console.log('[lab] conformidade: ok');
      return;
    }
    case 'dashboards':
      await gravarDashboards(await renderizarCompose());
      console.log('[lab] dashboards gerados');
      return;
    case 'run': return run(comando.cenario, comando.fase);
  }
}

main().catch((erro: unknown) => {
  console.error(`[lab] ${erro instanceof ErroLab ? erro.message : erro instanceof Error ? erro.stack : String(erro)}`);
  process.exitCode = 1;
});
```

Nota sobre o `verificar`: ele chama `gerarArquivos(OPCOES_PADRAO)` para garantir que os arquivos gerados existam antes da primeira subida. Isso volta o `compose.env` ao padrão, e o `lab:up` seguinte grava de novo as opções dele, então não há efeito colateral entre rodadas.

- [x] **Passo 6: acrescentar os scripts ao `BackEnd/package.json`** (dentro de `"scripts"`, depois de `"db:migrate:status"`)

```json
    "lab:up": "tsx src/scripts/lab/lab.ts up",
    "lab:down": "tsx src/scripts/lab/lab.ts down",
    "lab:reset": "tsx src/scripts/lab/lab.ts reset",
    "lab:verificar": "tsx src/scripts/lab/lab.ts verificar",
    "lab:run": "tsx src/scripts/lab/lab.ts run",
    "lab:dashboards": "tsx src/scripts/lab/lab.ts dashboards",
```

- [x] **Passo 7: tipos e build**

Comandos (em `BackEnd`): `npx vitest run src/scripts/lab` e `npm run build`

Esperado: PASS e build sem erros. O `lab.ts` é compilado, mas nada o executa no `npm start`.

- [x] **Passo 8: `lab:verificar` aprova o padrão e acusa a divergência (CA13)**

Comandos (em `BackEnd`):

```bash
npm run lab:verificar
sed -i 's/limits: { cpus: "4", memory: 4096m }/limits: { cpus: "3", memory: 4096m }/' ../docker-compose.lab.yml
npm run lab:verificar; echo "codigo=$?"
sed -i 's/limits: { cpus: "3", memory: 4096m }/limits: { cpus: "4", memory: 4096m }/' ../docker-compose.lab.yml
grep -c 'cpus: "4", memory: 4096m' ../docker-compose.lab.yml
```

Esperado:
- `[lab] conformidade: ok`;
- falha listando `lab-backend.cpus` e `codigo=1`;
- `1`, com o compose restaurado.

Não use `git checkout` para restaurar: o compose pode ter alterações ainda não commitadas.

- [x] **Passo 9: `lab:up` padrão, idempotência e saída bloqueada**

Comandos (em `BackEnd`):

```bash
npm run lab:up
npm run lab:up
docker compose -f ../docker-compose.lab.yml logs lab-seed | tail -1
```

Esperado:
- as duas execuções terminam com `[lab] pronto: {"presetPrimario":"neon-1cu",…}`;
- a segunda é rápida e não recria serviços;
- o seed mostra `[seed-fundo] já no alvo: …`.

- [x] **Passo 10: o preflight recusa porta ocupada (CA4, parte)**

Comandos (em `BackEnd`):

```bash
npm run lab:down
node -e "require('net').createServer().listen(4101,'127.0.0.1',()=>console.log('ocupando 4101'))" &
OCUPANTE=$!
sleep 1; npm run lab:up; echo "codigo=$?"
kill $OCUPANTE
npm run lab:up
```

Esperado:
- `ocupando 4101`;
- `preflight recusou a subida` com `porta 4101 ocupada por outro processo (reservada para lab-influxdb)` e `codigo=1`;
- depois do `kill` (só do processo iniciado neste passo), a nova subida termina em `[lab] pronto`.

Os demais casos do CA4 ficam no aceite (Parte 5c).

- [x] **Passo 11: rodada de abertura e de leitura com relatório (CA9 e CA10, parte)**

Comandos (em `BackEnd`):

```bash
npm run lab:run -- --cenario=abertura --fase=fw1_smoke
npm run lab:run -- --cenario=leitura --fase=f1_smoke
ls test-results/lab
```

Esperado:
- cada execução termina com `[lab] rodada VÁLIDA` (máquina sem outra carga) e o caminho do `RELATORIO.md`;
- duas pastas no formato `AAAA-MM-DD_HHMM_abertura-fw1_smoke_neon-1cu_poolpadrao_mp0_r2` e `…_leitura-f1_smoke_…`, cada uma com `RELATORIO.md`, `execucao.json` e `k6-resumo.json`;
- no relatório de abertura, as linhas `cp_conferir_duration`, `cp_vincular_duration`, `cp_checkout_duration` e `cp_pix_pronto_duration`, e "Respostas por código" sem 4xx nem 5xx;
- o link da seção 5 abre a Rodada com os dados da execução.

Se uma rodada sair `INVÁLIDA`, o motivo vem impresso. Registre-o; **não altere os limites de validade**.

- [x] **Passo 12: `lab:down` preserva os volumes (CA2, parte)**

Comandos (em `BackEnd`):

```bash
npm run lab:down
docker volume ls --format '{{.Name}}' | grep -c '^contapassos-lab_'
npm run lab:up
docker compose -f ../docker-compose.lab.yml logs lab-seed | tail -1
```

Esperado:
- `5` volumes (`lab_certificados`, `lab_db_primario`, `lab_db_replica`, `lab_influxdb`, `lab_grafana`);
- `[lab] pronto`;
- `[seed-fundo] já no alvo: …`.

O `lab:reset` apaga os volumes e obriga a refazer o seed de cerca de 1 GB. Ele é exercitado só no aceite (Parte 5c).

- [x] **Passo 13: regressão**

Comandos (em `BackEnd`): `npm test` e `npm run build`

Esperado: PASS e build sem erros.

- [ ] **Passo 14:** commit a critério do Pedro.

---

## Fim da Etapa 9

A partir daqui, o revisor avalia as Tasks 31–34. A entrega da etapa precisa trazer:
- a saída do CA13 (aprovação e falha);
- as duas execuções do `lab:up`;
- a recusa por porta ocupada;
- os caminhos e as seções 2 e 3 dos dois `RELATORIO.md` do Passo 11;
- a contagem de volumes depois do `lab:down`.

**Suposições da Task 34**, não verificadas por execução:
- O `docker compose ps -a --format json` do Compose instalado traz `Service`, `State`, `Health` e `ExitCode`. O `lerPs` aceita os dois formatos de saída.
- O `-v C:\…\test-results\lab\<id>:/resultado` passado sem shell é aceito pelo Docker Desktop no Windows. O Passo 11 confirma pela presença do `k6-resumo.json`.
- Com `--profile k6`, o `docker compose config` inclui o `lab-k6`. Sem isso, `limitesDoCompose` acusa a falta do limite do k6 já no Passo 11.

---

## Etapa 11: Aceite e regressão

### Ajustes da Etapa 11 (revisão de 15/12/2026, P44–P48)

**P44. Código do aquecimento, antes do aceite.** As versões finais estão em `C:\Users\pedro\AppData\Local\Temp\claude\s\132739714862\scratchpad\etapa11\BackEnd\src\scripts\lab\` e o diff em `…\scratchpad\etapa11\delta-etapa11.diff`. Elas valem sobre os blocos de código das Tasks 31, 33 e 34.
- `docker.ts`: `EstadoContainer.iniciadoEm`, tirado de `State.StartedAt`.
- `comandos.ts`:
  - `CENARIOS[c].aquecimento` (`fw1_smoke`/`f1_smoke`);
  - `SERVICOS_REINICIADOS_POR_RODADA = ['lab-workers','lab-backend']`, fonte única também do `restart` do `run`;
  - `assinaturaDoAmbiente(estados)`;
  - `argsDoK6(cenario, fase, pasta, tag | null)`, em que `null` significa sem `--out`.
- `lab.ts`: `estadoInicialPadronizado()`, extraído sem mudar comportamento, e `aquecerSePreciso(cenario)`. O `run` passa a usar os dois.
- `relatorio.ts`: `aquecimento` em `DadosDaRodada`, a linha `- Aquecimento: …` na seção 1 e o campo `aquecimento: {feito, etapas?}` no `execucao.json`.

Testes:

| Onde | Variação |
|---|---|
| Task 34 (comandos) | +2 |
| Task 33 (relatorio) | +1 |
| Fixture de docker | ganha `StartedAt` |
| `npm test` | +3 |

**P46. Task 37, Passo 5 (CA11).** Nos dois `grep -h '\[limpeza\] estado inicial' …`, acrescente `| tail -1` em cada log, também dentro do `diff <(…)`. Esperado adicional: se a 1ª rodada aqueceu, o log dela tem duas linhas `estado inicial`, uma do aquecimento e outra da rodada. Compare a última linha de cada log.

**P47. Task 37, novo Passo 1b: aquecimento e diagnóstico (logo depois do Passo 1).** _(trava disparada: aquecimento 643 ms, medido 2978 ms; hipótese de serviço frio descartada; diagnóstico no Passo 1c)_
```bash
DC="docker compose -f ../docker-compose.lab.yml"
$DC restart lab-db-primario && $DC up -d --wait --no-deps lab-db-primario
for n in 1 2; do npm run lab:run -- --cenario=abertura --fase=fw1_smoke 2>&1 | tee /tmp/aq-$n.log; done
grep -c '\[lab\] aquecimento' /tmp/aq-1.log /tmp/aq-2.log
for n in 1 2; do R=$(grep -o '\[lab\] relatório: .*' /tmp/aq-$n.log | cut -d' ' -f3-); grep -E '^- Aquecimento|cp_vincular_duration' "$R"; done
```
Esperado:
- `aq-1` com `1` aquecimento e `aq-2` com `0`;
- relatório 1 com `Aquecimento: smoke descartado…` e o p50 do vincular no aquecimento;
- relatório 2 com `não necessário`;
- p50 medido do `cp_vincular_duration` na faixa aquecida e próximo entre os dois relatórios (referência: cerca de 0,5 s).

Leitura:
- p50 do aquecimento perto de 3 s: o frio é o primário. Registre nas Notas.
- p50 do aquecimento já baixo: o frio está em outro serviço persistente. Registre; a assinatura já cobre esse caso.
- **p50 medido acima de 2 s em qualquer das duas rodadas: o aquecimento não basta. Pare** e volte ao Arquiteto com os dois relatórios.

**P48. Coerência com a Etapa 9 e com o laboratório não versionado.**
- Task 36, Passo 2 (CA1): acrescente "A recuperação depois de `stop`/`kill` e com avulso de `run` foi provada na Task 34, Passo 9b".
- Task 36, Passo 5:
  - troque `git diff --stat -- ../docker-compose.lab.yml` por `cmp /tmp/compose-lab.bak ../docker-compose.lab.yml && echo "compose restaurado"`;
  - o esperado passa a ser `compose restaurado`, porque o compose não é versionado e o `git diff` não o enxerga.
- Task 36, Passo 8; Task 37, Passo 7; Task 38, Passo 3: "Commit a critério do Pedro" passa a ser "Sem commit: o laboratório não é versionado (Notas de execução)". Os `git` da Task 38, Passo 1, continuam, porque olham arquivos rastreados de produção.
- Fim da Etapa 11, entrega: acrescente "a saída do Passo 1b da Task 37 (as duas linhas `Aquecimento` e os p50 de `cp_vincular_duration`)".
- Conferido sem mudança:
  - os ids vêm de `[lab] execução`, que o aquecimento não imprime;
  - nenhum passo usa `gitSha`, `alteracoesLocais`, `cl_idle`, `lerPs` ou `aguardarSubida`;
  - o relatório continua com 6 seções;
  - o CA9 conta 10 por `execucao`, porque o aquecimento não grava no InfluxDB;
  - o CA12 lê o Redis depois da limpeza da rodada medida.

**P53. Task 37, Passo 1b:** marque "_(trava disparada: aquecimento 643 ms, medido 2978 ms; hipótese de serviço frio descartada; diagnóstico no Passo 1c)_".

**Task 37, novo Passo 1c: diagnóstico do vincular lento.** Rode em `BackEnd`, com as funções da Task 36 (`DC`, `psqlp`, `influx`). Grave tudo em `test-results/lab/diagnostico-vincular/`, com horários em UTC. Os Passos 2–6 da Task 37 e a Task 38 só rodam depois deste passo, para que nenhuma rodada interfira no diagnóstico.

Fase A, com os dados que já existem (sem rodada nova):
```bash
OUT=test-results/lab/diagnostico-vincular; mkdir -p $OUT
for d in test-results/lab/2026-12-15_*abertura-fw1_smoke*/; do node -e "const fs=require('fs');const d=process.argv[1];const e=JSON.parse(fs.readFileSync(d+'execucao.json'));const m=JSON.parse(fs.readFileSync(d+'k6-resumo.json')).metrics;console.log(JSON.stringify({id:e.id,inicio:e.inicio,fim:e.fim,aquecimento:e.aquecimento?.feito,etapas:Object.fromEntries(Object.entries(m).filter(([k])=>/^cp_.*_duration$|^http_req_duration$/.test(k)).map(([k,v])=>[k,[Math.round(v.med),Math.round(v['p(95)']),Math.round(v.max)]]))}))" "$d"; done > $OUT/a1-rodadas.jsonl
for id in $(node -e "require('fs').readFileSync('$OUT/a1-rodadas.jsonl','utf8').trim().split('\n').forEach(l=>console.log(JSON.parse(l).id))"); do echo "== $id"; influx k6_lab "SELECT \"value\" FROM \"http_req_duration\" WHERE \"execucao\" = '$id' GROUP BY \"name\""; echo; done > $OUT/a2-requisicoes.txt
psqlp "SELECT started_at, finished_at, duration_ms, items_processed, result FROM worker_logs WHERE job_name = 'expiration_worker' AND started_at > now() - interval '10 hours' ORDER BY started_at" > $OUT/a3-worker-logs.txt
psqlp "SELECT relname, last_autovacuum, last_autoanalyze, autovacuum_count, autoanalyze_count FROM pg_stat_user_tables WHERE greatest(last_autovacuum, last_autoanalyze) > now() - interval '10 hours' ORDER BY 1" > $OUT/a5-autovacuum.txt
$DC logs --timestamps --since 10h lab-workers > $OUT/a4-workers.log; $DC logs --timestamps --since 10h lab-backend > $OUT/a4-backend.log; $DC logs --timestamps --since 10h lab-db-primario > $OUT/a4-primario.log
```
Fase B, com rodadas instrumentadas. Uma sessão `psql` amostra o `pg_stat_activity` do primário a cada 0,2 s. Repita com `n` = 1, 2, … até ter uma rodada lenta (p50 do vincular > 2 s) e uma rápida (< 1,5 s), com no máximo 6 rodadas:
```bash
Q="SELECT clock_timestamp()::time(3), a.pid, a.usename, a.backend_type, coalesce(a.state,'-'), coalesce(a.wait_event_type,'-'), coalesce(a.wait_event,'-'), pg_blocking_pids(a.pid), round(extract(epoch FROM clock_timestamp()-a.backend_start)::numeric,1), round(extract(epoch FROM clock_timestamp()-a.xact_start)::numeric,2), left(regexp_replace(coalesce(a.query,''),'\s+',' ','g'),110) FROM pg_stat_activity a WHERE a.pid <> pg_backend_pid() AND a.state IS DISTINCT FROM 'idle' AND a.backend_type IN ('client backend','autovacuum worker')"
printf '%s\n\\watch interval=0.2 count=1200\n' "$Q" | $DC exec -T lab-db-primario psql -U postgres -d contapassos_lab -At -F '|' > $OUT/b$n-amostras.txt 2>&1 &
npm run lab:run -- --cenario=abertura --fase=fw1_smoke 2>&1 | tee $OUT/b$n-run.log
wait
R=$(grep -o '\[lab\] relatório: .*' $OUT/b$n-run.log | cut -d' ' -f3-); echo "b$n $(grep 'cp_vincular_duration' "$R")" | tee -a $OUT/b-resumo.txt
ID=$(grep -o '\[lab\] execução [^ ]*' $OUT/b$n-run.log | cut -d' ' -f3)
influx k6_lab "SELECT \"value\" FROM \"http_req_duration\" WHERE \"execucao\" = '$ID' GROUP BY \"name\"" > $OUT/b$n-requisicoes.json
$DC logs --timestamps --since 6m lab-workers lab-backend > $OUT/b$n-app.log
$DC exec -T lab-borda getent hosts lab-backend >> $OUT/b$n-app.log; docker inspect -f '{{.Name}} {{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' $($DC ps -q lab-backend) >> $OUT/b$n-app.log
```
O amostrador perturba pouco a rodada, mas perturba; registre isso. Esperado: os arquivos `a1`–`a5`, `b<n>-*` e `b-resumo.txt`, que voltam ao Arquiteto. Ele decide com base neles:
- **bloqueio no 1º ciclo dos workers após o boot:** artefato do laboratório; a espera pós-reinício passa a aguardar o 1º ciclo;
- **bloqueio no ciclo de 60 s:** comportamento de produção; vira achado de produção, sem mascarar no laboratório, e o Passo 1b passa a aceitar e registrar a variação. Isso vai ao Pedro;
- **autovacuum causado pela limpeza:** a limpeza passa a fazer `VACUUM (ANALYZE)`;
- **nenhuma espera no banco:** a espera está no pool ou na borda, e o laboratório é ajustado.

Se a causa não for estado frio, o aquecimento (P44, S22–S24) tende a ser removido.

### Task 34b: Descida de preset com réplica (lacuna do CA3, P49)

Execute antes de retomar a Task 36, Passo 7. As versões finais estão em `C:\Users\pedro\AppData\Local\Temp\claude\s\132739714862\scratchpad\etapa11b\BackEnd\src\scripts\lab\` (`hot-standby.ts`, `__tests__\hot-standby.test.ts`, `lab.ts`), e o diff em `…\scratchpad\etapa11b\delta-etapa11b.diff`.

- [x] **Passo 1:** crie `BackEnd/src/scripts/lab/__tests__/hot-standby.test.ts` com o conteúdo do scratchpad. Rode `npx vitest run src/scripts/lab/__tests__/hot-standby.test.ts`. Esperado: FAIL, porque o módulo não existe.
- [x] **Passo 2:** crie `BackEnd/src/scripts/lab/hot-standby.ts`, que é puro e contém `PARAMETROS_DO_HOT_STANDBY`, `lerPgControldata`, `pgControlAusente`, `parametrosDoServico` e `parametrosEmDescida`. Aplique o diff em `lab.ts`: os helpers `psql()`, `controleDaReplica()` e `prepararDescidaDaReplica()`. O `up()` passa a ler a descida antes do primário e a preparar a réplica entre o primário e o `up` completo.
- [x] **Passo 3:** rode o mesmo vitest (PASS, 4 testes), `npx tsc --noEmit` e `npm test`. Esperado: 189 testes no laboratório e 1085 no total, sem falhas.

Suposições a provar no Passo 7 da Task 36:
- o env do processo tem prioridade sobre o `--env-file` na interpolação do Compose (`LAB_REPLICA_MAX_CONNECTIONS`);
- o `pg_controldata` roda num avulso com o volume da réplica, que fica só em leitura.

**P50. Task 36, `limites()`:** troque `health={{if .State.Health}}{{.State.Health.Status}}{{else}}-{{end}}` por `health={{with index .State "Health"}}{{.Status}}{{else}}-{{end}}`.

**P51. Task 36, Passo 7:** a partir do segundo `npm run lab:up`, os comandos passam a ser:
```bash
npm run lab:up 2>&1 | tee /tmp/ca3-volta.log
grep -c '\[lab\] réplica desce max_connections de 901 para 450' /tmp/ca3-volta.log
psqlp "SHOW max_connections"; psqlr "SHOW max_connections"
$DC exec -T -u postgres lab-db-replica pg_controldata | grep '^max_connections setting'
psqlr "SELECT status FROM pg_stat_wal_receiver"
npm run lab:up 2>&1 | grep -c 'réplica desce'
```
Esperado na volta ao padrão:
- o 1º `grep -c` devolve `1` e a subida termina em `[lab] pronto`;
- `SHOW max_connections` dá `450` no primário e `450` na réplica;
- o `pg_controldata` mostra `max_connections setting: 450`;
- a réplica fica em `streaming`;
- no `lab:up` seguinte, o `grep -c` devolve `0`: não há descida, o comando é idempotente.

Se a volta falhar, **pare** e volte ao Arquiteto com `/tmp/ca3-volta.log` e o `logs lab-db-replica`. Não aplique a recuperação manual sem registrá-la. Quando passar, retire a marcação "FALHOU".

### Task 36: Aceite da infraestrutura (CA1–CA6, CA13)

**Arquivos:** nenhum. O `docker-compose.lab.yml` é alterado temporariamente e restaurado da cópia.

Comandos em `BackEnd`, na mesma sessão do Git Bash. Antes de tudo:

```bash
DC="docker compose -f ../docker-compose.lab.yml --env-file test-support/lab/gerado/compose.env"
psqlp() { $DC exec -T lab-db-primario psql -U postgres -d contapassos_lab -At -c "$1"; }
psqlr() { $DC exec -T lab-db-replica psql -U postgres -d contapassos_lab -At -c "$1"; }
influx() { curl -sG -u lab_leitura:lab-ficticio-InfluxLeitura-2026-x9Q http://127.0.0.1:4101/query --data-urlencode "db=$1" --data-urlencode "q=$2"; }
limites() { docker inspect $($DC ps -q) --format '{{.Name}} cpus={{.HostConfig.NanoCpus}} mem={{.HostConfig.Memory}} cpuset={{.HostConfig.CpusetCpus}} health={{with index .State "Health"}}{{.Status}}{{else}}-{{end}}' | sort; }
```

- [ ] **Passo 1: CA2, reset e subida do zero** _(não executado: exige lab:reset, que apaga o seed de 1 GB; aguardando consentimento do Pedro)_

```bash
docker volume ls -q | grep -vc '^contapassos-lab_'
npm run lab:reset
docker volume ls -q | grep -c '^contapassos-lab_'; docker volume ls -q | grep -vc '^contapassos-lab_'
npm run lab:up
$DC logs lab-seed | tail -1
```

Esperado:
- a primeira contagem (volumes de outros projetos) fica igual à terceira;
- `0` volumes `contapassos-lab_` depois do reset;
- `[lab] pronto: {"presetPrimario":"neon-1cu",…}`;
- `[seed-fundo] concluído: … MB em … s`, com MB de pelo menos 1024.

```bash
npm run lab:down
docker volume ls -q | grep -c '^contapassos-lab_'
npm run lab:up
$DC logs lab-seed | tail -1
```

Esperado: `5`, depois `[lab] pronto` e `[seed-fundo] já no alvo: …`.

- [x] **Passo 2: CA1, limites e max_connections**

```bash
limites
$DC ps -a --format '{{.Service}} {{.State}} {{.ExitCode}}' | sort
psqlp "SHOW max_connections"; psqlr "SHOW max_connections"
```

Esperado em `limites`, com `cpuset=0-9` em todos os serviços do espelho e `health` igual a `healthy` ou `-`, nunca `unhealthy` nem `starting`:

| Container | cpus | mem |
|---|---|---|
| lab-borda-1 | 1000000000 | 536870912 |
| lab-backend-1 e -2 | 4000000000 | 4294967296 |
| lab-workers-1 | 1000000000 | 1073741824 |
| lab-db-primario-1, lab-db-replica-1 | 1000000000 | 4294967296 |
| lab-pooler-replica-1 | 250000000 | 268435456 |
| lab-redis-geral-1, lab-redis-rate-limit-1 | 1000000000 | 1073741824 |
| lab-mercadopago-mock-1 | 500000000 | 268435456 |
| lab-influxdb-1 | 1000000000 | 1073741824 |
| lab-grafana-1 | 500000000 | 536870912 |
| lab-telegraf-1 | 500000000 | 268435456 |

No `ps -a`: `lab-certificados`, `lab-migracao` e `lab-seed` aparecem `exited 0`; os demais, `running`. Depois, `450` e `450`.

- [x] **Passo 3: CA5, saída bloqueada em cada processo**

```bash
SAIDA="require('dns').promises.lookup('api.resend.com').then(()=>{console.log('DNS RESOLVEU');process.exit(3)},e=>{console.log('dns bloqueado:',e.code);return fetch('https://api.resend.com',{signal:AbortSignal.timeout(5000)}).then(()=>{console.log('HTTPS PASSOU');process.exit(3)},e2=>console.log('https bloqueado:',e2.cause?.code??e2.name))})"
for i in 1 2; do $DC exec -T --index $i lab-backend node -e "$SAIDA"; echo "backend-$i codigo=$?"; done
$DC exec -T lab-workers node -e "$SAIDA"; echo "workers codigo=$?"
```

Esperado nos três: `dns bloqueado: EAI_AGAIN` (ou `ENOTFOUND`), `https bloqueado: …` e `codigo=0`. Qualquer `RESOLVEU`, `PASSOU` ou `codigo=3` reprova o CA5. Pare e devolva ao Arquiteto.

- [x] **Passo 4: CA6, replicação e PgBouncer**

```bash
psqlp "CREATE TABLE lab_ca6 (id int); INSERT INTO lab_ca6 VALUES (6);"
for t in $(seq 1 20); do r=$(psqlr "SELECT id FROM lab_ca6" 2>/dev/null) && [ "$r" = "6" ] && echo "replicado: $r" && break; sleep 0.5; done
psqlp "DROP TABLE lab_ca6;"
psqlp "SELECT application_name, state FROM pg_stat_replication"
$DC exec -T lab-db-primario sh -c "PGPASSWORD=lab-ficticio-Monitor-2026-x9Q psql 'host=lab-pooler-replica port=6432 dbname=pgbouncer user=lab_monitor sslmode=require' -At -c 'SHOW CONFIG'" | grep -E '^(pool_mode|default_pool_size|max_prepared_statements|max_client_conn|query_wait_timeout)\|'
```

Esperado:
- `replicado: 6`;
- uma linha `…|streaming`;
- `pool_mode|transaction|…`, `default_pool_size|405|…`, `max_prepared_statements|1000|…`, `max_client_conn|10000|…`, `query_wait_timeout|120|…`.

- [x] **Passo 5: CA4, o preflight recusa cada caso da seção 4.8**

Testes unitários (T3), que cobrem os itens 1 a 6 e 8, inclusive a latência negativa em `opcoes.test.ts`:

```bash
npx vitest run src/scripts/lab/__tests__/preflight.test.ts src/scripts/lab/__tests__/opcoes.test.ts
```

Esperado: PASS.

Casos de ponta a ponta. O `lab:up` recusa antes de tocar nos containers, então o laboratório pode continuar no ar:

```bash
cp ../docker-compose.lab.yml /tmp/compose-lab.bak
caso() { sed -i "$1" ../docker-compose.lab.yml; npm run lab:up 2>&1 | grep -E 'preflight recusou|^- '; echo "codigo=${PIPESTATUS[0]}"; cp /tmp/compose-lab.bak ../docker-compose.lab.yml; }
caso 's#  MERCADOPAGO_MOCK_URL: http://lab-mercadopago-mock:4010#  MERCADOPAGO_MOCK_URL: http://host-externo.example#'
caso 's#  RATE_LIMIT_MODE: enforce#  RATE_LIMIT_MODE: enforce\n  GOOGLE_CLIENT_SECRET: lab-ficticio-google#'
caso 's#  PAYMENT_GATEWAY: mock#  PAYMENT_GATEWAY: mercadopago#'
caso 's#  NODE_ENV: test#  NODE_ENV: production#'
caso 's#^    internal: true$#    internal: false#'
mkdir -p /tmp/lab-envfile && printf 'X_FICTICIO=1\n' > /tmp/lab-envfile/f.env
caso "s#^  lab-mercadopago-mock:\$#  lab-mercadopago-mock:\n    env_file: [$(cygpath -m /tmp/lab-envfile/f.env)]#"
npm run lab:up -- --preset=neon-2cu --preset-replica=neon-1cu; echo "codigo=$?"
npm run lab:up -- --preset=neon-9cu; echo "codigo=$?"
npm run lab:up -- --latencia-mp=-1; echo "codigo=$?"
git diff --stat -- ../docker-compose.lab.yml
```

Esperado, cada caso com `codigo=1`:
1. `lab-backend: MERCADOPAGO_MOCK_URL aponta para "host-externo.example", fora do laboratório` (e o mesmo para `lab-workers`);
2. `…: GOOGLE_CLIENT_SECRET definida; credencial de produção não entra no laboratório`;
3. `…: PAYMENT_GATEWAY precisa ser mock (recebido mercadopago)`;
4. `…: NODE_ENV precisa ser test (recebido production)`;
5. `rede espelho precisa de internal: true (sem saída para a internet)`;
6. `lab-mercadopago-mock: usa env_file; o laboratório só aceita env inline e fictício` (**depende dos deltas P3 e P4**; sem eles, este caso falha e confirma o A4);
7. `max_connections da réplica (450) menor que o do primário (901)…`;
8. mensagem citando `neon-9cu`;
9. mensagem citando `--latencia-mp`.

A conformidade também pode listar a divergência nos casos 1 a 5. Isso é esperado.

O `git diff --stat` precisa sair vazio em relação ao estado anterior ao passo. A porta ocupada (item 7) foi coberta na Task 34, Passo 10. Os recursos (item 6) estão no teste unitário e no registro da Task 35.

- [x] **Passo 6: CA13 (reconfirmação)**

`npm run lab:verificar` → `[lab] conformidade: ok`. O caso que falha foi provado na Task 34, Passo 8.

- [x] **Passo 7: CA3, preset neon-2cu e volta ao padrão**

```bash
npm run lab:up -- --preset=neon-2cu
limites | grep -E 'lab-db-(primario|replica)'
psqlp "SHOW max_connections"; psqlr "SHOW max_connections"
$DC exec -T lab-db-primario sh -c "PGPASSWORD=lab-ficticio-Monitor-2026-x9Q psql 'host=lab-pooler-replica port=6432 dbname=pgbouncer user=lab_monitor sslmode=require' -At -c 'SHOW CONFIG'" | grep '^default_pool_size|'
npm run lab:up
psqlp "SHOW max_connections"; psqlr "SHOW max_connections"
```

Esperado:
- primário e réplica com `cpus=2000000000 mem=8589934592`;
- `901`, `901` e `default_pool_size|810|…`;
- de volta ao padrão: `[lab] pronto` e `450`, `450`.

Os limites já somam mais que a VM de cerca de 12,4 GiB (overcommit aceito, D4), e no neon-2cu chegam a cerca de 32 GB. São tetos, não reservas: rodadas válidas dependem dos critérios de OOM e de memória da VM (90%).

- [ ] **Passo 8:** commit a critério do Pedro (não há alteração permanente).

---

### Task 37: Aceite das rodadas (CA7–CA12, CA15)

Mesma sessão e funções da Task 36, com o laboratório no padrão.

- [ ] **Passo 1: CA9 e CA10, smokes**

```bash
npm run lab:run -- --cenario=abertura --fase=fw1_smoke 2>&1 | tee /tmp/ca9-fw1.log
ID_FW1=$(grep -o '\[lab\] execução [^ ]*' /tmp/ca9-fw1.log | cut -d' ' -f3)
npm run lab:run -- --cenario=leitura --fase=f1_smoke 2>&1 | tee /tmp/ca9-f1.log
ID_F1=$(grep -o '\[lab\] execução [^ ]*' /tmp/ca9-f1.log | cut -d' ' -f3)
influx k6_lab "SELECT count(\"value\") FROM \"cp_pix_pronto_duration\" WHERE \"execucao\" = '$ID_FW1'"
influx k6_lab "SELECT count(\"value\") FROM \"http_reqs\" WHERE \"execucao\" = '$ID_FW1' GROUP BY \"status\""
for id in $ID_FW1 $ID_F1; do R=test-results/lab/$id/RELATORIO.md; grep -c '^> ' $R; grep -c '^## [1-6]\. ' $R; grep -c "http://127.0.0.1:3101/d/lab-rodada?var-execucao=$id" $R; grep -E '^\*\*(VÁLIDA|INVÁLIDA)\*\*' $R; done
curl -s "http://127.0.0.1:3101/api/search?type=dash-db" | grep -o '"uid":"lab-[a-z0-9]*"' | sort | tr '\n' ' '
influx telegraf_lab "SELECT count(\"usage_percent\") FROM \"docker_container_cpu\" WHERE time > now() - 15m"
```

Esperado:
- as duas rodadas terminam com `[lab] rodada VÁLIDA`;
- contagem de `cp_pix_pronto_duration` igual a 10;
- `http_reqs` só com status 2xx;
- por relatório: `1`, `6`, `1` e `**VÁLIDA**`;
- os 7 uids: `lab-borda lab-containers lab-k6 lab-pgbouncer lab-postgresql lab-redis lab-rodada`;
- contagem do Telegraf maior que 0.

No relatório da abertura, "Erros por etapa|código" fica vazio. Abra o link da seção 5 de cada relatório e os 7 dashboards: todos mostram séries na janela da execução. Esse é o CA10 visual; registre na entrega.

- [ ] **Passo 2: CA7, caminho das leituras, das escritas e da borda**

```bash
docker inspect $($DC ps -q lab-pooler-replica lab-backend lab-workers) --format '{{.Name}} {{(index .NetworkSettings.Networks "contapassos-lab_espelho").IPAddress}}'
psqlr "SELECT xact_commit FROM pg_stat_database WHERE datname='contapassos_lab'"
npm run lab:run -- --cenario=leitura --fase=f1_smoke > /tmp/ca7.log 2>&1 &
RUN=$!
until grep -q '\[lab\] execução' /tmp/ca7.log; do sleep 2; done; sleep 40
psqlr "SELECT usename, host(client_addr), count(*) FROM pg_stat_activity WHERE usename LIKE 'cp\_%' GROUP BY 1,2 ORDER BY 1,2"
psqlp "SELECT usename, host(client_addr), count(*) FROM pg_stat_activity WHERE usename LIKE 'cp\_%' GROUP BY 1,2 ORDER BY 1,2"
wait $RUN; tail -2 /tmp/ca7.log
psqlr "SELECT xact_commit FROM pg_stat_database WHERE datname='contapassos_lab'"
influx telegraf_lab "SELECT spread(\"stot\") FROM \"haproxy\" WHERE \"proxy\" = 'api' AND \"sv\" != 'BACKEND' AND time > now() - 6m GROUP BY \"sv\""
psqlp "SELECT tup_inserted FROM pg_stat_database WHERE datname='contapassos_lab'"
npm run lab:run -- --cenario=abertura --fase=fw1_smoke | tail -2
psqlp "SELECT tup_inserted FROM pg_stat_database WHERE datname='contapassos_lab'"
```

Esperado:
- na réplica, `cp_api_v1` só com o IP do `lab-pooler-replica`;
- no primário, `cp_api_v1` com os IPs dos dois `lab-backend` e `cp_workers_v1` com o IP do `lab-workers`;
- o `xact_commit` da réplica aumenta;
- o `wait $RUN` encerra só o processo iniciado neste passo;
- `stot` de cada `sv` entre 40% e 60% da soma dos dois;
- o `tup_inserted` do primário aumenta depois da fw1.

As escritas não podem ir para a réplica: o hot standby as recusa, como provado na Task 16. A fw1 com 0% de erro (Passo 1) fecha o critério.

Não verificado: quais consultas de leitura o código manda à réplica. Se a réplica não receber `cp_api_v1`, registre o fato como achado sobre o código. Não mude o laboratório.

- [ ] **Passo 3: CA15, latência do Mercado Pago (na fw2_carga; delta S5)**

```bash
npm run lab:run -- --cenario=abertura --fase=fw2_carga 2>&1 | tee /tmp/ca15-0.log
npm run lab:up -- --latencia-mp=500
npm run lab:run -- --cenario=abertura --fase=fw2_carga 2>&1 | tee /tmp/ca15-500.log
for f in /tmp/ca15-0.log /tmp/ca15-500.log; do R=$(grep -o '\[lab\] relatório: .*' $f | cut -d' ' -f3-); grep -E 'cp_pix_pronto_duration|Filas BullMQ' "$R"; done
```

Esperado:
- p95 de `cp_pix_pronto_duration` maior com 500 ms. Estimativa: 100 PIX ÷ 3 em paralelo × 0,5 s dá cerca de 17 s para esvaziar a fila, contra cerca de 3 s com 0 ms;
- pico de `pix-geracao` maior com 500 ms;
- o dashboard `lab-redis` mostra a fila `pix-geracao` na janela da rodada de 500 ms.

A rodada com 0 ms também serve como registro do pool efetivo sem `--pool` (CA8): a linha "Pool efetivo por processo" vem preenchida.

- [ ] **Passo 4: CA8, pool de 9**

```bash
npm run lab:up -- --pool=9
for i in 1 2; do $DC exec -T --index $i lab-backend printenv DATABASE_URL | grep -o 'connection_limit=[0-9]*'; done
npm run lab:run -- --cenario=abertura --fase=fw2_carga 2>&1 | tee /tmp/ca8.log
R=$(grep -o '\[lab\] relatório: .*' /tmp/ca8.log | cut -d' ' -f3-); grep -E 'Pool efetivo|clientes cp_api_v1' "$R"
```

Esperado:
- `connection_limit=9` duas vezes;
- cada valor de "Pool efetivo por processo" menor ou igual a 9;
- "clientes cp_api_v1 pico" menor ou igual a 18 (2 réplicas × 9).

Este `lab:up` também volta a latência para 0.

- [ ] **Passo 5: CA11, duas rodadas seguidas partem do mesmo estado**

```bash
npm run lab:up
for n in 1 2; do npm run lab:run -- --cenario=abertura --fase=fw1_smoke 2>&1 | tee /tmp/ca11-$n.log; done
grep -h '\[limpeza\] estado inicial' /tmp/ca11-1.log /tmp/ca11-2.log
diff <(grep -h '\[limpeza\] estado inicial' /tmp/ca11-1.log) <(grep -h '\[limpeza\] estado inicial' /tmp/ca11-2.log) && echo iguais
```

Esperado: duas linhas `{"usuarios":5000,"pedidos":0,"inscricoes":0,"pagamentos":0,"emailJobs":0,"redisGeralChaves":1,"redisRateLimitChaves":0,"ttlDominioAcimaDe86000":true}`, seguidas de `iguais`.

- [ ] **Passo 6: CA12, rate limit por IP (texto do delta S4)**

```bash
somar_ip() { $DC exec -T lab-redis-rate-limit sh -c 'for k in $(redis-cli --scan --pattern "cp:rl:metrics:*:dim:ip"); do redis-cli hget "$k" "$0"; done' "$1" | awk '{s+=$1} END {print s+0}'; }
npm run lab:run -- --cenario=leitura --fase=f6_abertura 2>&1 | tee /tmp/ca12-dist.log
sleep 15; echo "distintos: verificadas=$(somar_ip verificadas) bloqueariam=$(somar_ip bloqueariam) bloqueadas=$(somar_ip bloqueadas)"
ANTES=$(somar_ip bloqueariam)
$DC run --rm -T -e LAB_IP_FIXO=198.18.255.1 lab-k6 run -e SCENARIO=f6_abertura --out influxdb=http://lab-influxdb:8086/k6_lab --tag execucao=ca12-ip-fixo stress-test.js; echo "codigo=$?"
sleep 15; echo "ip fixo: bloqueariam=$(( $(somar_ip bloqueariam) - ANTES )) bloqueadas=$(somar_ip bloqueadas)"
influx k6_lab "SELECT count(\"value\") FROM \"http_reqs\" WHERE \"execucao\" = 'ca12-ip-fixo' GROUP BY \"status\""
grep 'Respostas por código' "$(grep -o '\[lab\] relatório: .*' /tmp/ca12-dist.log | cut -d' ' -f3-)"
```

Esperado com M5 no padrão (sem override):
- IPs distintos: `verificadas` maior que 0, `bloqueariam=0`, `bloqueadas=0` e nenhum 429;
- IP fixo: `bloqueariam` maior que 0, na ordem de dezenas de milhares (50 it/s × 2 GETs × 5 min contra 1200/min), `bloqueadas=0` e nenhum `429` no `http_reqs`;
- `codigo=0` ou `99`.

Se a M5 revelar em produção um override com `ip` em `enforce` para essas políticas, ele entra no manifesto e no `x-app-env`. Nesse caso, o IP fixo passa a mostrar `429` e `bloqueadas` maior que 0.

- [ ] **Passo 7:** `npm run lab:up` (volta ao padrão). Commit a critério do Pedro.

---

### Task 38: Regressão e convivência (CA14) e devolução dos recursos

- [ ] **Passo 1: suítes**

```bash
npm run lab:down
npm test
npm run build
npm run test:docker:up && npm run test:docker:migrate && npm run test:docker:integration; echo "codigo=$?"; npm run test:docker:down
git -C .. diff --stat -- docker-compose.yml BackEnd/Dockerfile.test BackEnd/test-support/k6/rate-limit.js
git -C .. status --porcelain -- docker-compose.yml
```

Esperado:
- PASS, build sem erros e `codigo=0`;
- os dois comandos do git saem vazios (D12, 4.17).

O `lab:down` antes evita disputa de memória com a suíte Docker. O build da integração valida o `.dockerignore` novo com o `Dockerfile.test`.

- [ ] **Passo 2: devolução dos recursos.** Task 35, Passo 5, quando o Pedro decidir (aviso e confirmação).

- [ ] **Passo 3:** commit a critério do Pedro.

## Fim da Etapa 11

A partir daqui, o revisor avalia as Tasks 36–38. A entrega da etapa precisa trazer:
- a saída de cada passo, identificada pelo CA;
- os IDs das execuções e os caminhos dos `RELATORIO.md` (CA7 a CA12 e CA15);
- as linhas de validade e de motivos de toda rodada `INVÁLIDA`, sem alterar os limites;
- o registro visual dos 7 dashboards;
- o resultado do CA12 com o ramo da M5 aplicado;
- a confirmação de que o compose foi restaurado (`git diff --stat` vazio);
- o estado dos recursos do Docker no fim.

**O fluxo termina aqui.** Implementar depende de um pedido próprio do Pedro.

---

## Auto-revisão do Plan contra a Spec

| Item da Spec | Onde |
|---|---|
| D1, D11, 4.8 | Tasks 1, 7, 13, 28, 34; CA4 e CA5 na 36 |
| D2, D14 | Tasks 12, 26, 27, 30 |
| D3, 4.3, DT6, T1 | Tasks 3–5, 17; CA3 e CA8 |
| D4, 4.16 | Task 35 (**diverge**: A1, deltas S1–S3) |
| D5, DT2, 4.5 | Tasks 10–11 |
| D6, desvio 6, DT8, 4.7 | Task 12; CA5 |
| D7, DT10, 4.11 | Tasks 20–22, 32; CA10 |
| D8, D10, 4.14, T2 | Tasks 8, 12; CA13 |
| D9, 4.9 | Tasks 24–27 |
| D12, 4.17 | Tasks 2, 38 |
| D15, T7 | Task 19; CA15 |
| DT1, DT3, DT4, DT7, 4.1, 4.2, 4.4, 4.6, V1 | Tasks 12–13 |
| DT5, DT9, V2, V3 | Tasks 14–18 |
| DT11, V4 | Task 23 |
| DT12, 4.13, 4.15 | Tasks 31–34 |
| 4.10, T6 | Tasks 28–30 |
| 4.12, T4 | Tasks 9, 32, 34 |
| T3, T5 | Tasks 7, 1 |
| CA1–CA15 | Tasks 34 e 36–38 |
| Desvios 1–9 | Task 8 (manifesto); o 9 nas Tasks 27 e 32 |

Lacunas encontradas: A3 (ordem), A4 (`env_file`), A5 (CA12) e A6 (CA15). Varredura de placeholders: nenhum "TBD" ou "a definir". Os valores com "esperado" são previsões; nada do Plan foi executado por mim, exceto o protótipo do A4 e as leituras do host. Nomes conferidos contra as partes salvas: `CENARIOS`, `lerComando`, `renderizarCompose`, `problemasDoCompose`, `linkGrafana`, `FASES_ESCRITA`, uids dos dashboards e `[limpeza] estado inicial`.

## Suposições da Parte 5
- O Docker Desktop reserva a memória fixa da VM no Hyper-V. Não verificado; a Task 35, Passo 4, mede.
- `docker compose exec --index` e `run -e` funcionam como documentado no Compose v2.40.
- A medição `docker_container_cpu.usage_percent` e as tags `proxy`/`sv` do `haproxy` são as padrão do Telegraf 1.34.

## Fora do escopo / recomendações separadas
- Ao fim do laboratório, avaliar a migração para WSL2, pela memória dinâmica. É uma decisão da máquina, não do laboratório.
- Registrar no manifesto o resultado da M5 (override do rate limit em produção), que decide o ramo do CA12.

---

## Decisões do Pedro sobre a auto-revisão (15/12/2026)

- **Recursos do Docker:** opção A. O backend Hyper-V é mantido, e a Task 35 segue os Passos 1 a 4 e o 3A; o Passo 3B não se aplica.
- **Spec:** S1 a S5 aprovados e aplicados (D4, 4.16, riscos da seção 7, CA12 e CA15).
- **Ordem:** a Task 35 roda entre a Etapa 2 e a Etapa 3 (Etapa 2b).
