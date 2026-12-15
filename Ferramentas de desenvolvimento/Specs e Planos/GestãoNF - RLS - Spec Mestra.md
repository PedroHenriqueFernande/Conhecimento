# GestãoNF - RLS - Spec Mestra

**Status do documento:** aprovado pelo Pedro em 09/12/2026 (inclusive `integration_outbox` com `company_id` e pool `system` também na API). Esta Spec não tem Plan; cada Spec de domínio tem Spec e Plan próprios.
**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF` (monorepo: `backend/`, `backend/database/`, `frontend/`, `packages/permissions`).
**Leia primeiro:** a seção 8 (protocolo para um chat novo).

## 1. Objetivo e não-objetivos

### Objetivo
Pôr no PostgreSQL uma segunda barreira de isolamento entre empresas, com Row Level Security (RLS). Mesmo que a aplicação erre, uma consulta feita em nome de um usuário, de um job ou de um turno do Nero não pode ler nem alterar linhas de empresas fora do contexto autorizado.

Exemplos de erro que a barreira cobre: `company_id` esquecido no `WHERE`, ID de outra empresa vindo do cliente (IDOR), ferramenta do Nero apontando para a empresa errada.

### Não-objetivos
- Proteger contra SQL injection ou comprometimento do processo. Isso fica com a parametrização do Drizzle; o papel da aplicação consegue chamar `set_config`, então o contexto não é uma fronteira contra injeção. Contexto assinado está fora do escopo.
- Substituir as permissões granulares (`packages/permissions`, `resolveMemberships`; ex.: colaborador só vê o próprio CRM). Elas continuam nos serviços e guards. O RLS isola **empresas**, não permissões.
- Mudar o contrato da API ou o frontend.
- Otimizar desempenho além de manter os planos das consultas quentes (seção 4, F7).

## 2. Decisões fechadas (Pedro, 09/12/2026)

| # | Decisão | Por quê |
|---|---|---|
| D1 | **Ameaça:** erros de lógica da aplicação. Contexto via GUCs locais à transação (`SET LOCAL`), com escopo de transação. | É o risco real de um código grande (516 acessos ao banco em 79 arquivos) mantido com ajuda de IA. Anti-injeção custaria muito mais. |
| D2 | **Banco portável.** Papéis comuns `gestaonf_app` e `gestaonf_system`, criados por script de bootstrap idempotente. O `system` **não** tem `BYPASSRLS`: recebe policies explícitas `TO gestaonf_system USING (true)`. O dono das tabelas é o usuário fornecido pelo ambiente e só é usado nas migrations (`MIGRATION_DATABASE_URL`). Todas as tabelas protegidas têm `FORCE ROW LEVEL SECURITY`. API e worker recusam subir com papel superusuário, dono das tabelas ou com `BYPASSRLS`. | Produção hoje no Neon (Postgres gerenciado; o dono `neondb_owner` não é superusuário), com backend (API e worker) no Railway e frontend na Vercel; Docker local para desenvolvimento e testes; Contabo (Docker) no futuro, com 1 ou 2 clientes. Em banco gerenciado, `BYPASSRLS` e superusuário nem sempre existem para o dono, e atributos de papel não se herdam por associação. Hoje o runtime usa o dono (no Neon, o `neondb_owner`; no Docker local, um superusuário), e isso anula ou contorna qualquer policy. |
| D3 | **Tabelas de autenticação com RLS por usuário.** As buscas antes do login usam funções SECURITY DEFINER estreitas, de propósito único, com `search_path` fixo e teste negativo cada. `users` fica visível para o próprio usuário e para quem compartilha empresa ou contratação. Credenciais, sessões e tokens só para o próprio usuário. Tabelas técnicas sem dono ficam só para o `system`. | Dados sensíveis também ganham a barreira; as exceções ficam pequenas e auditáveis. |
| D4 | **Dois pools.** O `system` só varre e reserva (SKIP LOCKED, retenção, limpezas). O processamento roda no pool `app`, com o contexto da empresa da tarefa. O Nero roda inteiro no `app`. Um teste limita o uso do `system` a uma lista fixa de arquivos. | O Nero, onde a IA escolhe a empresa, é quem mais ganha com o RLS. Uma bifurcação explícita e testada impede o bypass acidental. |
| D5 | **Ativação gradual.** A Spec 0 já põe API e worker rodando como `gestaonf_app` e ativa o RLS nas tabelas piloto. Cada Spec ativa o seu domínio ao ser entregue. Tabelas ainda não migradas ficam liberadas ao `app` e registradas como "pendentes" no catálogo. Cada Spec deixa o sistema implantável e é revertível por `DISABLE ROW LEVEL SECURITY`, sem perda de dados. | Risco e revisão em pedaços pequenos, com proteção real em produção desde a Spec 0. O Pedro implementa em lotes de 3 Specs, em chats diferentes. |
| D6 | **Policies por empresa:** `company_id = ANY(app_company_ids())`. O contexto é um conjunto de empresas: até 50 escolhidas pelo cliente no `CompanyScopeGuard` (`companyIds=`) ou todas as autorizadas (`companies=all`), até 5 num turno do Nero; teto técnico do contexto: 1000. Sem contexto, a função dá **erro**, nunca lista vazia. | 66 tabelas já têm `company_id`, e a autorização é por empresa (o colaborador pode ter acesso só a algumas empresas da contratação). Erro alto torna a quebra visível. |
| D7 | **Contexto por unidade de trabalho:** AsyncLocalStorage mais `SET LOCAL` dos GUCs no início de cada transação. Consulta avulsa vira transação curta. Proibido `SET` de sessão, transação que dure a requisição inteira e I/O externo dentro de transação. | Não vaza contexto pelo pool e não segura conexão durante chamadas à OpenAI, ao SEFIN, ao R2 ou ao Resend (pool de 10). |

## 3. Arquitetura comum

### 3.1 Papéis, URLs e grants

| Papel | Quem cria | Uso | Atributos |
|---|---|---|---|
| Dono (do ambiente: `gestaonf` no Docker, `neondb_owner` no Neon) | ambiente | só migrations e bootstrap | dono das tabelas; no Docker é superusuário; no Neon não é superusuário, mas tem BYPASSRLS (conferido em 10/12/2026) e `CREATEROLE` pelo `neon_superuser` |
| `gestaonf_app` | bootstrap | API e worker (domínio, Nero) | LOGIN, NOSUPERUSER, NOBYPASSRLS, NOINHERIT; não é dono nem membro do dono |
| `gestaonf_system` | bootstrap | varreduras, reservas, integrações técnicas, scripts de operador | mesmos atributos do `app`; acesso total por policies `TO gestaonf_system` |

| Variável | Papel |
|---|---|
| `DATABASE_URL` | `gestaonf_app` (mantém o nome atual) |
| `SYSTEM_DATABASE_URL` | `gestaonf_system` |
| `MIGRATION_DATABASE_URL` | dono; usado por `drizzle.config.ts`, pelo bootstrap e por nada mais |

- **Bootstrap** (previsto `backend/scripts/db-bootstrap-roles.ts`):
  - roda com `MIGRATION_DATABASE_URL` e é idempotente;
  - lê os papéis de `DATABASE_URL` e `SYSTEM_DATABASE_URL`, que precisam usar exatamente os nomes `gestaonf_app` e `gestaonf_system`;
  - senha: em alvo local ou do compose, grava o verificador SCRAM-SHA-256 calculado no cliente a partir da senha da URL (a senha nunca chega ao servidor, ao log nem ao `pg_stat_statements`); em alvo remoto (Neon, que só aceita senha em texto puro e guarda o texto do comando no `pg_stat_statements`), cria o papel que faltar com uma senha temporária aleatória e descartada e nunca altera a senha de papel existente: a senha definitiva é gerada pelo console, CLI ou API do Neon *(fluxo de produção pendente de aprovação do Pedro)*;
  - cria os papéis com os atributos no `CREATE ROLE` e, quando já existem, reaplica só o que um dono sem superusuário pode alterar (`LOGIN`, `NOINHERIT`, `NOCREATEROLE` e, só em alvo local, o verificador da senha); depois confere os atributos em `pg_roles` e falha se algum estiver fora do exigido;
  - trata `duplicate_object` e `unique_violation` para não falhar em corrida;
  - obedece à trava de ambiente (abaixo).
- **Grants** (feitos numa migration, pelo dono):
  - `USAGE` no schema `public`;
  - `SELECT, INSERT, UPDATE, DELETE` em todas as tabelas, para os dois papéis;
  - `USAGE, SELECT` em todas as sequências (existem colunas serial/identity: 0026, 0031, 0035);
  - `EXECUTE` só nas funções de contexto e nas SECURITY DEFINER previstas;
  - nenhum acesso ao schema `drizzle` (journal das migrations).
- **Default privileges:** `ALTER DEFAULT PRIVILEGES FOR ROLE <dono> IN SCHEMA public` concede os mesmos grants em tabelas e sequências futuras. Tabela nova sem classificação é pega pelo teste de catálogo (F1).
- **Implantação:** as migrations saem do boot da API (hoje `backend/Dockerfile:13`). Nunca rodam em processo de longa duração nem com as variáveis de `api` e `worker`. Por ambiente:
  - **Docker** (desenvolvimento no perfil `full` e a futura Contabo): serviço único de execução `migrate` no `compose.yaml`, que roda o bootstrap e depois `db:migrate`; `api` e `worker` dependem dele com `service_completed_successfully`;
  - **Neon + Railway** (produção atual): o Pedro aplica bootstrap e migrations da máquina dele, com a trava de ambiente, numa janela com `api` e `worker` parados; não se usa pre-deploy command, que compartilha as variáveis do serviço;
  - **Desenvolvimento local:** `predev` contra o Postgres local.
- **Trava de ambiente:** bootstrap, `drizzle-kit` e setup dos testes recusam host fora de `127.0.0.1`, `localhost`, `::1` e `postgres` (rede do compose). Alvo remoto só com `GESTAONF_CONFIRM_REMOTE_DB=<host>/<banco>` exato, lido do ambiente do comando antes do `.env`. Testes nunca aceitam alvo remoto. Nenhum código lê as variáveis `PROD_*` do `.env` do Pedro.
- **Verificação no boot** (API e worker, para cada pool), com `current_user`:
  - é o papel esperado do pool;
  - `rolsuper = false` e `rolbypassrls = false`;
  - não é dono de nenhuma tabela de `public`;
  - `pg_has_role(current_user, <dono de cada tabela>, 'USAGE') = false` (pertencer ao papel dono equivale a ser dono para o RLS).

  Se qualquer item falhar: log estruturado `rls_boot_check_failed` e o processo encerra.

### 3.2 Contexto

**Contrato no banco** (três GUCs, sempre definidos juntos, sempre com `SET LOCAL`, num único comando; nunca `select set_config`, que tira snapshot e impede `SET TRANSACTION ISOLATION LEVEL`):

| GUC | Valores |
|---|---|
| `app.context` | `user`, `job` ou `public` |
| `app.user_id` | UUID ou `''` (job ou rota pública sem usuário) |
| `app.company_ids` | literal de array: `{uuid1,uuid2}`; `{}` = nenhuma empresa, explicitamente |

**Funções** (migration da Spec 0, `STABLE`, `SECURITY INVOKER`, `search_path` fixo):
- `app_company_ids() returns uuid[]` e `app_user_id() returns uuid`.
- Se `app.context` for `NULL` **ou `''`**, levantam `ERRCODE '42501'` com a mensagem `rls_context_missing`.
- Atenção: depois de um `SET LOCAL`, a conexão devolvida ao pool lê o GUC como `''`, não `NULL`. Por isso `''` conta como ausente, e "nenhuma empresa" é o literal `{}`.
- Nas policies, use `company_id = ANY ((SELECT public.app_company_ids())::uuid[])`: a subconsulta escalar gera InitPlan (função avaliada uma vez por consulta, usada como condição de índice). Sem o cast, `ANY ((SELECT ...))` é lido como subconsulta `ANY` e dá `42883`; sem a subconsulta, a função vira filtro por linha quando não há índice (medido: 1957 ms contra 30 ms em 300 mil linhas). Fixada na Spec 0.

**Contrato na aplicação:**
- `TenantContext = { kind: 'user' | 'job' | 'public'; userId: string | null; companyIds: readonly string[] }`, guardado num `AsyncLocalStorage` (biblioteca padrão do Node, sem dependência nova).
- A Spec 1 pode acrescentar o conjunto de contratações (`accountIds`) seguindo as mesmas regras.
- `runWithContext(ctx, fn)` abre ou substitui o contexto num trecho. Se `fn` devolver um thenable (query builder do Drizzle), o `then` é chamado dentro do contexto: a consulta usa exatamente esse contexto, mesmo aguardada fora dele ou dentro de outro.
- O helper de transação é a **única** porta para aplicar o contexto:
  - toda transação aberta por `DatabaseService` começa com um único comando de texto com três `SET LOCAL` (`app.context`, `app.user_id`, `app.company_ids`), enviado na mesma escrita da primeira consulta;
  - consulta avulsa com contexto vira transação curta;
  - savepoints (`tx.transaction`) herdam o contexto.
- Sem contexto, a consulta roda sem GUC: tabela pendente funciona como hoje; tabela protegida dá erro.

**Implementação:** a Spec 0 decide, por protótipo, entre:
- (a) interceptação central no `DatabaseService`, sem mexer nos 516 pontos de acesso (preferida, se o protótipo provar robustez com Drizzle 0.45 e postgres.js 3.4);
- (b) wrapper explícito aplicado por codemod.

Os critérios de aceite são os mesmos nos dois casos.

**Origem de `companyIds`** (invariante I5): só destas fontes.
- O resultado do `resolveMemberships` (`backend/src/permissions/permission-resolver.ts:17`).
- O retorno de uma função resolvedora SECURITY DEFINER.
- A empresa gravada na linha reservada pelo `system`.

Nunca direto de cabeçalho, corpo ou argumento de ferramenta de IA.

**Onde o contexto nasce:**
- **HTTP:** um hook do Fastify cria o store vazio por requisição.
  - `AccessGuard` define `kind: 'user'`, `userId` e `companyIds: []`.
  - `CompanyGuard` define `[actor.companyId]`.
  - `CompanyScopeGuard` define as empresas autorizadas (as escolhidas, até 50, ou todas em `companies=all`).
  - Rota pública: `kind: 'public'`, e a empresa só entra depois do resolvedor.
- **Worker:** o claim no `system` devolve a tarefa. O processamento roda em `runWithContext({ kind: 'job', userId: <da tarefa ou null>, companyIds: [<empresa da linha>] })` no pool `app`.
- **Nero:** contexto de usuário assim que o usuário é identificado. Cada execução de ferramenta roda com exatamente as empresas daquela chamada: uma, ou até 5 em "TODAS", validadas pelo `TurnScope`.

### 3.3 Pools

| Pool | Processo | Tamanho inicial | Quem pode usar |
|---|---|---|---|
| `app` (`DatabaseService`) | API e worker | 10 | todo o código de domínio |
| `system` (`SystemDatabaseService`) | API e worker | 3 (configurável) | só os arquivos da allowlist (F2) |

O que pode ir para a allowlist:
- claims com SKIP LOCKED (ex.: `backend/src/jobs/nfse-worker.service.ts:95`, `backend/src/emails/email-dispatch.service.ts:50`);
- varreduras de retenção e limpeza;
- alertas operacionais que cruzam empresas;
- webhooks técnicos (Resend, WAHA e Meta), na parte que só registra entrega ou recebimento;
- throttle de rotas públicas (`backend/src/common/request-throttle.service.ts`);
- scripts de operador.

O processamento de negócio que vem depois do claim **nunca** usa o `system`.

### 3.4 Padrão de policy por empresa (modelo homogêneo)

```sql
ALTER TABLE <t> ENABLE ROW LEVEL SECURITY;
ALTER TABLE <t> FORCE ROW LEVEL SECURITY;
CREATE POLICY <t>_app ON <t> FOR ALL TO gestaonf_app
  USING (company_id = ANY ((SELECT public.app_company_ids())::uuid[]))
  WITH CHECK (company_id = ANY ((SELECT public.app_company_ids())::uuid[]));
CREATE POLICY <t>_system ON <t> FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
```

- **Nomes:** `<tabela>_app`, `<tabela>_system` e, nos modos especiais, `<tabela>_app_<propósito>`.
- **Onde ficam:** em migrations SQL escritas à mão (`drizzle-kit generate --custom`, como já é feito para triggers em 0050/0053), e não em `pgPolicy` no `schema.ts`. Critério de aceite da Spec 0: `npm run db:generate` depois da migration de RLS não gera diferença.

**Outros modos** (definidos na Spec que os usa pela primeira vez):

| Modo | Regra |
|---|---|
| Por usuário | `user_id = (SELECT app_user_id())` |
| Por contratação | conjunto de contratações do contexto (Spec 1) |
| Só system | só a policy `_system`; o `app` não acessa nada |

### 3.5 Tabelas filhas sem `company_id`
- **Padrão:** ganhar `company_id NOT NULL`, FK composta `(company_id, parent_id)` para o pai e índice começando por `company_id`. É o padrão do repositório (83 FKs compostas) e mantém a policy homogênea e barata.
  - A migração preenche a coluna a partir do pai e aplica `NOT NULL` no mesmo deploy. Isso é aceitável porque a implantação para os serviços antes das migrations (serviço `migrate` no Docker; janela com `api` e `worker` parados no Neon + Railway); a Spec registra essa condição.
- **Exceção:** policy com `EXISTS` no pai, só se a tabela for acessada pelo `app` apenas fora de caminho quente **e** a Spec justificar.
- Tabela que só o `system` acessa não precisa de coluna.

### 3.6 Tenant anulável
- Linhas com `company_id IS NULL` **não** aparecem na policy por empresa.
- A Spec do domínio define o dono dessas linhas:
  - só system (padrão);
  - ou do usuário (`company_id IS NULL AND user_id = (SELECT app_user_id())`).
- Nunca "visível a todos".
- Se o `app` precisa **gravar** linha com tenant nulo (ex.: e-mails de sistema), use um arquivo da allowlist do `system` ou uma função SECURITY DEFINER de enfileiramento. A Spec escolhe e justifica.

### 3.7 SECURITY DEFINER (regras de escrita)
1. Propósito único, nome que diz o propósito (ex.: `app_resolve_public_form(slug)`).
2. Devolve só as colunas mínimas (de preferência só a chave do tenant e o ID).
3. `SET search_path = pg_catalog, public` na definição, com nomes qualificados.
4. Pertence ao dono. `REVOKE EXECUTE ... FROM PUBLIC` e `GRANT EXECUTE ... TO gestaonf_app`.
5. Prefira **resolver o tenant e agir no `app` com contexto**. Escrita dentro da função só quando for inevitável, justificada na Spec.
6. Cada função tem teste negativo:
   - entrada inválida ou inexistente devolve vazio;
   - não permite listar;
   - não devolve dado além do contrato.
7. Funções de contexto e triggers continuam SECURITY INVOKER.

### 3.8 ON CONFLICT, unicidade global e FKs
- **ON CONFLICT:** sob RLS, `DO UPDATE` numa linha em conflito que o contexto não vê dá erro. `DO NOTHING` não faz nada **em silêncio**, e uma leitura logo depois não acha a linha. Cada Spec audita os seus (são 27 ocorrências em 18 arquivos) e decide:
  - incluir `company_id` na chave;
  - ou mover o caminho para resolvedor ou `system`.
- **Unicidade global** (constraint sem `company_id`, ex.: `crm_forms_slug_uq`, `backend/database/src/schema.ts:2102`): a Spec decide se a revelação de existência é aceitável (slug público: sim) ou se a chave muda.
- **FKs:** a verificação de FK ignora o RLS. Uma FK simples (só `id`) de tabela por empresa para outra tabela por empresa deixa apontar para linha de outra empresa. Toda FK desse tipo vira composta `(company_id, x_id)`, ou a Spec justifica por que não.
- **Triggers** são SECURITY INVOKER e rodam sob o contexto de quem chamou. A Spec que protege as tabelas lidas por eles confere: 0018/0050 (propostas), 0051 (rascunhos de venda), 0053 (formulários).

### 3.9 Migrations, reversão e banco gerenciado
- Toda migration de ativação traz ENABLE, FORCE e as policies das tabelas da Spec. O código da Spec continua funcionando com o RLS desligado (o contexto é inofensivo).
- **Reversão:** uma migration nova com `ALTER TABLE ... DISABLE ROW LEVEL SECURITY` para as tabelas da Spec; as policies podem ficar. O SQL fica pronto na Spec.
- Migration que **altera dados** de tabela já protegida faz `ALTER TABLE ... NO FORCE ROW LEVEL SECURITY` no começo e `FORCE` no fim, na mesma transação. Sem isso, com um dono não superusuário (banco gerenciado), o `UPDATE` de backfill afeta 0 linhas em silêncio.

## 4. Invariantes e fitness functions

### Invariantes
- **I1** Nenhum processo de runtime conecta como superusuário, dono, membro do dono ou com `BYPASSRLS` (verificação no boot).
- **I2** Toda tabela de `public` está no catálogo. Protegida = ENABLE, FORCE e as policies esperadas. Pendente = RLS desligado.
- **I3** Sob `gestaonf_app`, tabela protegida não devolve nem altera linha fora do contexto. Sem contexto, dá erro.
- **I4** O contexto só é aplicado por `SET LOCAL`, dentro de transação, pelo helper único. Nada de `set_config` nem `SET` de sessão.
- **I5** `companyIds` só vêm das fontes da seção 3.2.
- **I6** O pool `system` só aparece nos arquivos da allowlist.
- **I7** Nenhum I/O externo dentro de transação.
- **I8** Toda função SECURITY DEFINER segue a seção 3.7 e tem teste negativo.
- **I9** As permissões granulares continuam nos serviços (o RLS não as substitui).

### Fitness functions (testes automáticos; local previsto `backend/tests/rls/`)

| ID | O que verifica |
|---|---|
| F1 | **Catálogo.** Lê `pg_class` e `pg_policies` e compara com o catálogo versionado: tabela → Spec, modo (`company`, `user`, `account`, `system-only`) e estado (`protegida`/`pendente`). Falha com tabela nova não classificada, protegida sem FORCE ou sem policy, ou pendente com RLS ligado. A lista de pendentes só diminui. |
| F2 | **Allowlist do `system`.** Varre `backend/src` e falha se `SystemDatabaseService` ou `SYSTEM_DATABASE_URL` aparecer fora da lista fixa, versionada no próprio teste. |
| F3 | **Sem SET de sessão.** Falha com `set_config` em qualquer lugar do código, `SET LOCAL app.` fora do helper, `SET app.`, `SET SESSION` ou `RESET`. Também há um teste em execução: com pool de 1 conexão, depois de uma transação com contexto, a consulta seguinte sem contexto numa tabela protegida dá `rls_context_missing`. |
| F4 | **Testes como `app`.** O harness confirma que o `DatabaseService` dos testes conecta como `gestaonf_app` e o `SystemDatabaseService` como `gestaonf_system`. |
| F5 | **Verificação no boot.** Testada com um papel superusuário, com o dono e com um papel `BYPASSRLS`: os três são recusados. |
| F6 | **Concorrência de contexto.** N requisições simultâneas (`Promise.all`) com empresas diferentes. Nenhuma vê dado da outra (prova o AsyncLocalStorage sob carga). |
| F7 | **EXPLAIN das consultas quentes.** A Spec 0 registra a lista de base e os planos (CRM overview, listagens de vendas, overviews de financeiro e relatórios; ver `docs/architecture/crm-overview-performance.md`). Cada Spec confere que os nós de índice continuam (compara estrutura, não custo). |
| F8 | **Migrations com dono não superusuário.** Ao menos um teste aplica todas as migrations com um dono não superusuário e roda o F1 (ensaio de banco gerenciado). |

## 5. Estratégia de testes comum

- **Papéis do cluster.** Papéis valem para o cluster inteiro, não por banco. O `globalSetup` do Vitest roda o bootstrap idempotente uma vez, com senhas locais de teste.
- **`createTestDatabase`** (`backend/tests/helpers/crm-test-env.ts:20`):
  - continua criando o banco e aplicando as migrations como administrador;
  - passa a devolver `db` (administrador, para seeds e asserções; mantém compatibilidade com os 52 arquivos que já o usam), `appDb` e `systemDb`.
- **Módulo Nest de teste:** fornece `DatabaseService` com `appDb` e `SystemDatabaseService` com `systemDb` (hoje é `useFactory: () => ({ db })`, linha 101). Testes que chamam serviços fora do HTTP usam `runWithContext`.
- **Kit de policy parametrizado pelo catálogo.** Para cada tabela protegida do modo `company`, com dados de duas empresas (A e B) criados pela fixture do domínio:
  1. com contexto A, `SELECT` não vê linha de B;
  2. `UPDATE` e `DELETE` em linhas de B afetam 0 linhas;
  3. `INSERT` com cópia genérica de uma linha de A trocando para `company_id = B` dá `42501` (`jsonb_populate_record`);
  4. sem contexto, dá `rls_context_missing`;
  5. como `system`, vê A e B.

  Os modos `user` e `account` ganham variantes na Spec que os cria.
- **Testes negativos por exceção:** cada caminho de exceção listado na Spec tem ao menos um teste que tenta o uso indevido (resolvedor com entrada alheia, job com empresa trocada, ferramenta do Nero com empresa fora do turno).
- **Suíte inteira verde rodando como `app`** é critério de aceite de toda Spec.
- **Comandos** (sempre a partir do caminho com a unidade em maiúscula, `C:\Users\pedro\Documents\GitHub\GestaoNF`): `npm run backend:test`, `npm run backend:typecheck`, `npm run db:test`, `npm run db:check`.

## 6. Classificação das 92 tabelas por Spec

Origem: `backend/database/src/schema.ts` (linhas indicadas, em 09/12/2026). O inventário de cada Spec confirma os detalhes contra o código do momento.

| Spec | Tabelas (modo) | Qtd |
|---|---|---|
| 00 | `customers`:553, `services`:613, `service_municipal_tax_codes`:654 (company) | 3 |
| 01 | `companies`:264, `company_users`:532, `accounts`:117, `account_members`:127, `account_subscriptions`:147 (account/company; definição na Spec) | 5 |
| 02 | `user_invitations`:158, `user_invitation_companies`:190, `user_management_commands`:195, `user_management_events`:202 (account; `company_id` anulável em events) | 4 |
| 03 | `stored_files`:218, `sale_order_codes`:676, `sales`:699, `sale_items`:769, `sale_installments`:1157, `receivables`:1192, `receivable_movements`:1217, `finance_manual_entries`:1265, `finance_manual_installments`:1287, `finance_manual_movements`:1303, `finance_manual_commands`:1329, `sale_status_history`:1341, `sale_reference_history`:1372, `company_settings`:2220 (company) | 14 |
| 04 | `crm_contacts`:2014, `crm_pipelines`:2046, `crm_pipeline_stages`:2061, `crm_forms`:2080, `crm_lead_entries`:2118, `crm_opportunities`:2167, `crm_settings`:2205, `crm_meetings`:2232, `crm_meeting_participants`:2277, `crm_meeting_reminder_rules`:2299, `crm_meeting_reminder_occurrences`:2315, `crm_meeting_events`:2354, `crm_proposal_counters`:2378, `crm_proposals`:2383, `crm_proposal_items`:2423, `crm_proposal_events`:2442, `crm_proposal_commands`:2454, `crm_activities`:2464, `user_notifications`:2337, `company_logo_files`:424 (company) | 20 |
| 05 | `company_fiscal_certificates`:328, `company_fiscal_certificate_events`:351, `nfse_series`:817, `nfse_series_adjustments`:846, `nfse_tax_profiles`:860, `nfse_tax_profile_revisions`:884, `nfse_dps`:906, `nfse_previews`:950, `nfse_emission_requests`:968, `nfse_documents`:997, `nfse_document_events`:1035, `nfse_transmission_attempts`:1089, `nfse_events`:1111, `accountant_xml_deliveries`:1127 (company) | 14 |
| 06 | `email_messages`:46 (company, anulável), `email_attachments`:102 (filha), `support_conversations`:2503, `support_messages`:2525, `support_actions`:2550 | 5 |
| 07a | `whatsapp_connections`:1401 (anulável), `whatsapp_links`:1442 (user), `whatsapp_identity_aliases`:1469 (user), `whatsapp_link_challenges`:1493, `whatsapp_link_companies`:1529, `whatsapp_sessions`:1550 (user), `whatsapp_consent_events`:1631 (filha) | 7 |
| 07b | `whatsapp_inbox_events`:1649 (sem tenant), `whatsapp_status_events`:1875 (sem tenant), `whatsapp_requests`:1708 (anulável), `whatsapp_outbound_messages`:1757 (anulável), `whatsapp_send_attempts`:1809 (filha), `whatsapp_waha_pdf_staging`:1842 | 6 |
| 08 | `nero_conversations`:1575 (anulável), `nero_messages`:1609 (filha), `assistant_runs`:1893 (anulável), `assistant_actions`:1934, `nero_nfse_followups`:1982 | 5 |
| 09a | `users`:360 (user e colegas), `user_credentials`:469, `auth_sessions`:476, `password_reset_tokens`:491, `signup_requests`:508, `user_avatar_files`:386 (user) | 6 |
| 09b | `public_request_limits`:141, `email_events`:209 (system-only), `integration_outbox`:1735 (ver exceção na 09b) | 3 |

**Total: 92.** A Spec 04 passa do teto homogêneo (20 tabelas) porque `company_logo_files` vai junto com o formulário público, que lê o logo (`backend/src/crm/form-submission.service.ts`). O Plan da 04 pode dividir a ativação em dois deploys, se o inventário pedir.

## 7. Mapa de Specs e lotes

**Regra de corte:** uma tabela só ganha RLS na Spec que adapta **todos** os caminhos que a tocam (HTTP, Nero, workers, scripts, SQL cru).

**Teto por Spec**, o que vier primeiro:
- cerca de 18 tabelas do modelo homogêneo;
- até 6 caminhos de exceção;
- cerca de 15 arquivos de serviço com mudança de código. Arquivos que só passam a rodar sob contexto não contam.

| Lote | Spec | Escopo | Depende de | Exceções (caminhos com mecanismo próprio) | Status | Arquivos |
|---|---|---|---|---|---|---|
| 1 | 00 Fundação + piloto | papéis, bootstrap, serviço `migrate`, grants e default privileges, verificação no boot, funções e GUCs de contexto, AsyncLocalStorage e helper de transação, os dois pools, catálogo e F1 a F8, harness de testes, EXPLAIN de base, piloto em 3 tabelas | nada | 1) contexto nos guards (uma empresa e multiempresa até 50); 2) contexto de turno e ferramenta do Nero no worker (ferramentas de clientes e serviços); 3) assistente de suporte (ferramentas no HTTP); 4) relatórios com SQL cru (`backend/src/reports/reports-read.service.ts`); 5) scripts de operador (`users-preflight.ts`, `whatsapp-cutover.ts`) passam a usar `SYSTEM_DATABASE_URL` | Em produção (10/12/2026; `bcc719d`, migrations 0081 e 0082) | `GestãoNF - RLS 00 - Fundação - Spec.md` / `- Plan.md` |
| 1 | 01 Vínculos e inicialização | contratações, empresas, vínculos e permissões; modo por contratação | 00 | 1) `resolveMemberships` só com contexto de usuário (guards, Nero, suporte, workers); 2) criar contratação (`backend/src/accounts/accounts.service.ts:24`) e empresa (empresa nova fora do contexto); 3) titular operando a contratação (`accounts/:accountId`, inclusive empresas inativas); 4) aceite de convite gravando vínculos; 5) lotação por contratação (`backend/src/users/users.service.ts:113`); 6) visibilidade de nomes de colegas (coordenada com a 09a) | Em produção (13/12/2026; `1d36483`, migration 0083) | `GestãoNF - RLS 01 - Vínculos - Spec.md` / `- Plan.md` |
| 1 | 02 Usuários e convites | convites e gestão de membros | 00, 01 | 1) prévia de convite (pública, por token: SECURITY DEFINER); 2) aceite novo (público, cria usuário) e aceite existente; 3) expiração de convites (varredura no `system`); 4) idempotência dos comandos (ON CONFLICT em `users.service.ts`); 5) eventos de nível de contratação com `company_id` nulo; 6) consentimentos do WhatsApp gravados por `users.service.ts` (tabela da 07a, ainda pendente) | Em produção (14/12/2026; `56a3c26`, migration 0087) | `GestãoNF - RLS 02 - Usuários e convites - Spec.md` / `- Plan.md` |
| 2 | 03 Vendas e financeiro | vendas, recebíveis, financeiro manual, anexos, configurações da empresa | Lote 1 | 1) overviews multiempresa (sem mecanismo: contexto do guard); 2) relatórios e PDF (sem mecanismo); 3) limpeza de arquivos (varredura no `system`, reivindicação atômica com lease único por arquivo, R2 fora da transação; `complete()` também com lease); 4) mídia recebida pelo Nero em `stored_files` (contexto `user` no `ReceivedMediaService`; corrige bug em produção desde a 0083); 5) efeito do cancelamento fiscal na venda (sem mecanismo: R25 da 01); 6) numeração (`sale_order_codes`, sem mecanismo: PK por empresa); a 0051 não lê tabela da 03 | Plan aprovado (14/12/2026) | `GestãoNF - RLS 03 - Vendas e financeiro - Spec.md` / `- Plan.md` |
| 2 | 04 CRM | CRM inteiro, notificações e logo da empresa | Lote 1 | 1) formulário público por slug, com o logo (DEFINER `app_resolve_public_form`, com a policy `crm_forms_owner_definer`; depois contexto `public` com a empresa); 2) lembretes de reunião (varredura no `system`, processamento por item em job); 3) automações de status (sem mecanismo: contexto do chamador); 4) triggers e contador de propostas (sem mecanismo: INVOKER, filtro pela empresa da linha); 5) slug global por DEFINER `app_form_slugs_taken`; ON CONFLICT sem mecanismo; 6) contexto `public` restrito por regra de código e teste de tabelas permitidas, sem mudança em `app_company_ids()`; logo no padrão da 03 (lease, limpeza no `system`, R2 fora da transação) | Spec aprovada (14/12/2026) | `GestãoNF - RLS 04 - CRM - Spec.md` / `- Plan.md` |
| 2 | 05 Fiscal | certificados, NFS-e, envio de XML ao contador | Lote 1 | 1) worker de NFS-e: claim e estado do outbox `nfse.*` no `system` (`jobs/nfse-outbox.ts`), processamento no `app` por item (R25), SEFIN fora da transação (já atendido); 2) envio mensal ao contador: varredura no `system` e processamento por empresa (herdado da 01); 3) `integration_outbox`: contrato com a 09b (INSERTs e o UPDATE de `nfse-processor.service.ts:60` no `app`, em contexto de empresa, com `payload.companyId` igual à empresa; a 05 não altera a tabela); 4) numeração de série: sem mecanismo (travas por empresa e unicidades globais); 5) eventos e cancelamento: sem mecanismo (R25 e 03); 6) alertas do worker no `system` (`fiscal/nfse-alert-candidates.ts`) | Spec aprovada (14/12/2026) | `GestãoNF - RLS 05 - Fiscal - Spec.md` / `- Plan.md` |
| 3 | 06 E-mail e suporte | e-mails de empresa e de sistema, suporte com IA | Lotes 1 e 2 | 1) e-mails de conta (`company_id` nulo) por DEFINER `app_enqueue_account_email` (atômica com o fato) e `app_account_email_admission` (cota e "já enfileirado"), invisíveis ao `app`, com policies do dono restritas; 2) webhook do Resend no `system` (`emails/email-delivery-events.ts`), depois da assinatura; 3) despacho: claim, anexos e finalização no `system` (`emails/email-outbox.ts`), autorização no `app` (R25 e R8 da 02), Resend fora da transação; 4) `email_attachments` ganha `company_id` com FK composta; FKs compostas no suporte e em `accountant_xml_deliveries` (05); 5) convites: contexto do titular (R4a e R15 da 01) ampliado com as empresas da contratação; e-mail registrado na primeira empresa de destino no contexto (também no Nero); DEFINER de cancelamento e de entrega do convite; 6) suporte por empresa, filtro do usuário no serviço. Migrations 0093 (aditiva) e 0094 (RLS) | Spec em escrita (14/12/2026; aguarda aprovação do Pedro) | `GestãoNF - RLS 06 - E-mail e suporte - Spec.md` / `- Plan.md` |
| 3 | 07a WhatsApp: vínculos e conexões | conexão, vínculo por telefone, sessões, consentimento | Lotes 1 e 2 | 1) conexão de plataforma com `company_id` nulo; 2) identificação por telefone antes de saber o usuário; 3) links, aliases e sessões por usuário; 4) desafio de vínculo e escolha de empresas; 5) consentimentos (filha); 6) script `whatsapp-cutover` | A fazer | `GestãoNF - RLS 07a - WhatsApp vínculos - Spec.md` / `- Plan.md` |
| 3 | 07b WhatsApp: pipeline de mensagens | entrada, status, pedidos, saída, tentativas, PDF temporário | 07a | 1) webhooks WAHA e Meta gravando entrada e status sem tenant (`system`); 2) dispatcher da outbox para a fila (`system`); 3) envio e tentativas (filha ganha `company_id`); 4) pedidos e saídas com `company_id` nulo; 5) PDF temporário (lock e capacidade globais, `backend/src/assistant/documents/waha-pdf-staging.service.ts:85-88`); 6) retenção | A fazer | `GestãoNF - RLS 07b - WhatsApp mensagens - Spec.md` / `- Plan.md` |
| 4 | 08 Execução do Nero | conversas, mensagens, execuções, ações, acompanhamento de NFS-e | Lote 3 | 1) turno multiempresa (até 5); 2) conversas com `company_id` nulo (do usuário); 3) `nero_messages` ganha `company_id` ou herda (critério da seção 3.5); 4) acompanhamento de NFS-e (varredura no `system`, processamento no `app`); 5) retenção e redação (`system`); 6) ações pendentes e confirmação escrita | A fazer | `GestãoNF - RLS 08 - Nero - Spec.md` / `- Plan.md` |
| 4 | 09a Autenticação | `users`, credenciais, sessões, tokens, cadastro, avatar | Lote 3 | 1) login por e-mail; 2) renovação de sessão por refresh token (sem access token); 3) recuperação de senha; 4) cadastro por código. Os quatro com SECURITY DEFINER. 5) `users` visível para colegas de empresa ou contratação; 6) varreduras (tokens, avatares) e leitura de tokens pelo despacho de e-mails (`system`) | A fazer | `GestãoNF - RLS 09a - Autenticação - Spec.md` / `- Plan.md` |
| 4 | 09b Plataforma e fechamento | tabelas técnicas, revisão dos scripts, catálogo sem pendentes, runbook, log de violações | 09a | 1) throttle de rotas públicas (`system`); 2) dedupe de eventos do Resend (`system`); 3) `integration_outbox`: hoje é gravada e concluída **dentro** de transações de domínio do `app` (`nfse-processor.service.ts:60`, `whatsapp-send.service.ts:92-139`, `nilo.service.ts:166`). Decidido (Pedro, 09/12/2026): ganha `company_id` (nulo em tópicos de plataforma); o `app` vê só a própria empresa; nulo só para o `system`. Exceção explícita ao "só system" da D3; 4) revisão final dos scripts de operador; 5) F1 sem pendentes; 6) log estruturado de `42501`/`rls_context_missing` e runbook de reversão | A fazer | `GestãoNF - RLS 09b - Plataforma e fechamento - Spec.md` / `- Plan.md` |

**Notas do mapa:**
- As Specs 01 e 02 compartilham caminhos (`users.service.ts`, aceite de convite). Se o inventário do Lote 1 mostrar que adaptar o mesmo caminho duas vezes é desperdício, as duas são ativadas no mesmo deploy, cada uma com a sua migration.
- O inventário da 07 confirma ou desfaz a divisão 07a/07b.
- Até a 09b, as tabelas pendentes que um caminho já adaptado toca continuam funcionando sem RLS. Isso é esperado e aparece no F1.
- **Planos e cobrança** entrou na `main` em 13/12/2026 (`6b7cbe2`, migrations 0084 a 0086, regeradas com `when` posterior à 0083, conforme o Plan 01, seção "Integração com a worktree de cobrança"). Suas 7 tabelas ficam classificadas como Spec `10` e pendentes; o código dela lê as tabelas da 01 com contexto (R25). A Spec 10 de RLS dessas tabelas ainda vai entrar no mapa. Requisito herdado da Spec 04 (§12): a policy de `company_plans` tem de deixar o contexto `public` com a empresa do formulário ler a linha dela, senão `companyOperational` dá falso em silêncio e o formulário público fica indisponível (409 `FORM_UNAVAILABLE`); o T-R1 da 04 detecta.

**Valores do Status:** A fazer · Spec em escrita · Spec aprovada · Plan aprovado · Em implementação · Aprovado pelo Revisor · Em produção.

### Modelo mínimo de cada Spec de domínio
1. **Inventário**, contra o código do momento:
   - tabelas e arquivos que as tocam (símbolo do schema e nome em SQL cru);
   - ON CONFLICT e unicidade global;
   - FKs simples entre tabelas por empresa;
   - triggers;
   - jobs e rotas públicas.
2. Modo de cada tabela e mecanismo de cada exceção.
3. Migration: colunas novas, ENABLE, FORCE, policies e o SQL de reversão.
4. Mudanças de código, com os pontos de entrada de contexto.
5. Testes: kit parametrizado, negativos por exceção, F1 a F7 verdes.
6. Critérios de aceite e o que o Pedro precisa fazer na implantação.

### Desvios desta Spec mestra
(Uma linha por desvio, com data e Spec de origem.)

- 09/12/2026, Spec 00 (aprovado pelo Pedro): refina M3.2. `app_company_ids()` dá erro `42501`/`rls_company_context_missing` quando o conjunto de empresas vem vazio (`{}`). O `{}` continua válido para contexto só de usuário (policies por usuário). Motivo: consulta de tabela por empresa sem empresa no contexto não pode devolver lista vazia em silêncio (D6).
- 09/12/2026, correção de premissa (confirmada pelo Pedro): a produção é Neon + Railway, não Docker. Mudam o motivo da D2 e, em M3.1, a linha do dono, o bootstrap (atributos compatíveis com dono sem superusuário) e a implantação (o `migrate` vale para Docker; no Neon, aplicação manual com trava). Entra a trava de ambiente.
- 09/12/2026, Spec 00, gate G1 (correção técnica, sem mudança de regra de negócio): (1) o contexto é aplicado por `SET LOCAL` num único comando, não por `select set_config(...)`, porque o SELECT tira snapshot e quebra `db.transaction(..., { isolationLevel })` (25001); mudam os textos de D1, D7, M3.2, I4 e F3, com o mesmo efeito. (2) Forma da policy: `company_id = ANY ((SELECT public.app_company_ids())::uuid[])`; a anterior não compila (42883). (3) `runWithContext` executa dentro do próprio contexto o thenable devolvido por `fn`.
- 09/12/2026, Spec 00, E2 (correção técnica de segurança; a parte do Neon aguarda aprovação do Pedro na implantação): o bootstrap nunca envia a senha dos papéis em texto puro quando dá para evitar. No alvo local ou do compose, grava o verificador SCRAM calculado no cliente. No Neon, que recusa verificador e registra o texto de `ALTER ROLE ... PASSWORD` no `pg_stat_statements`, cria o papel com uma senha temporária descartada, e o Pedro gera a senha definitiva pelo console do Neon. Muda o bootstrap em M3.1 e a implantação 7.2 da Spec 00.
- 09/12/2026, Spec 00, E4 (correção de premissa, sem mudança de regra de negócio): o `CompanyScopeGuard` em `companies=all` não tem teto de 50. O contexto passa a ter teto técnico de 1000 empresas (`MAX_CONTEXT_COMPANIES`), separado dos limites de entrada (50 no `companyIds=` do cliente, 5 no Nero). Muda o texto de D6 e M3.2. **Afeta a Spec 01 (R3):** onde ela diz "teto técnico de `companyIds` segue 50", passa a valer 1000 (`MAX_CONTEXT_COMPANIES`, Spec 00 R10), e o teste dela confere `MAX_COMPANIES_PER_USER <= MAX_CONTEXT_COMPANIES`.
- 10/12/2026, Spec 00, E5: F7 com seed de volume e critério estrutural (índice de `company_id`, policy no Index Cond, mesma estrutura sem comparar o índice); exceção aceita na listagem de clientes por nome por subestimativa (Spec 00, §10). Sem mudança de regra de negócio.
- 09/12/2026, Spec 01 (aprovado pelo Pedro): desvios D1 a D7 da seção 9 da Spec 01. Resumo: escopo ampliado aos pontos de entrada de workers, Nero e formulário público (cerca de 20 arquivos); `account_subscriptions` lida também no contexto de empresa; GUC `app.account_ids` (no máximo 1, origem restrita) e 4º `SET LOCAL`; funções `_or_empty` só nas 5 tabelas da 01; limite de negócio de 10 empresas por usuário nas inclusões (teto técnico de `companyIds` segue 50); policies separadas por comando nas tabelas de contratação; **correção da M3.7 para todas as Specs seguintes:** com FORCE, função SECURITY DEFINER do dono exige a policy `<t>_owner_definer FOR SELECT TO <dono> USING (true)` em cada tabela que ela lê.
- 09/12/2026, Spec 02 (aprovado pelo Pedro): desvios E1 a E3 da seção 9 da Spec 02. Resumo: função `app_account_ids_required()` (sem contratação no contexto, erro `rls_account_context_missing`) nas tabelas por contratação; origem R4g e R4e redefinida (corrige a seção 10 da 01: a R4e não sai da allowlist); exceções 4 e 5 sem mecanismo, 6 como contrato para a 07a/07b. Regra nova: convite com no máximo 10 empresas (409 `INVITATION_COMPANY_LIMIT`).
- 14/12/2026, Spec 03 (aprovado pelo Pedro): desvios da seção 9 da Spec 03. Resumo: exceções 1, 2, 5 e 6 sem mecanismo próprio (contexto do guard, R25 da 01, PK por empresa; a 0051 não lê tabela da 03); exceção 3 ampliada (lease único por arquivo em `put_lease_*`, também no `complete()`, sem I/O do R2 em transação); exceção 4 com contexto `user` no `ReceivedMediaService` (bug em produção desde 13/12, implantado antes da 0088); `receivable_movements`, `finance_manual_movements` e `finance_manual_commands` só com SELECT e INSERT para o app. Sem mudança de regra de negócio.
- 14/12/2026, Spec 04 (aprovado pelo Pedro): desvios da seção 9 da Spec 04. Resumo: 20 tabelas numa só Spec, acima do teto de cerca de 18, porque compartilham transações; exceções 3, 4 e a parte de ON CONFLICT da 5 sem mecanismo; slug global pelo DEFINER `app_form_slugs_taken` (sem ele, a sugestão de slug ficaria errada em silêncio com o RLS); contexto `public` restrito por regra de código e teste (R-a), sem mudar `app_company_ids()`; logo no padrão de lease da 03 (colunas `lease_token`/`lease_until`); modo `movimento` em `crm_activities`, `crm_meeting_events`, `crm_proposal_events` e `crm_proposal_commands`; duas migrations (aditiva, implantável antes, e RLS). Sem mudança de regra de negócio.
- 14/12/2026, Spec 05 (aprovado pelo Pedro): desvios da seção 9 da Spec 05. Resumo: claim e estado do outbox `nfse.*` no `system` já na 05 (`jobs/nfse-outbox.ts`), com contrato para a 09b (`payload.companyId` igual à empresa do contexto; a 05 não altera a tabela); alertas no `system` (`nfse-alert-candidates.ts`); exceções 2, 4 e 5 sem mecanismo; correções B1 (`next_action_at` em contexto) e B3 (aviso de recusa com contexto; 404 para empresa sem acesso); modo `movimento` em `nfse_events`, `company_fiscal_certificate_events`, `nfse_series_adjustments` e `nfse_tax_profile_revisions`; `nfse-fixtures` convertido para app; F7 com exceção declarada nos avisos por autor; uma só migration. Sem mudança de regra de negócio.

## 8. Protocolo para um chat novo

1. **Ler**, nesta ordem:
   - esta Spec mestra;
   - a Spec e o Plan do lote atual (se já existirem) em `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\`;
   - a nota `C:\Desenvolvimento\Projetos\GestãoNF\GestãoNF - Arquitetura e Tecnologias.md`, e `GestãoNF - Decisões Técnicas.md` se a decisão tocar o tema.

   Não ler Specs e Plans de outras funcionalidades.
2. **Conferir o código.** Rodar `git status` e `git log` e ler os arquivos envolvidos. O código vale mais que esta Spec. Divergência relevante vai para o Pedro antes de seguir.
3. **Fluxo:**
   - o Arquiteto escreve a Spec da vez, com o inventário (seção 7, modelo mínimo);
   - o Pedro aprova;
   - o Arquiteto escreve o Plan;
   - a implementação só começa com pedido explícito do Pedro, com Implementador e Revisor.
4. **Ao fim de cada Spec:**
   - atualizar a coluna Status da seção 7 (a sessão principal salva);
   - atualizar a lista de pendentes no catálogo F1;
   - registrar desvios desta Spec mestra numa linha, em "Desvios desta Spec mestra" (seção 7), com data.
5. **Regras do dono:**
   - não fazer commit sem pedido explícito;
   - nunca usar `git stash`, `git reset`, `git restore` nem checkout de arquivos no working tree;
   - rodar npm e Vitest a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`, com a unidade `C:\` em maiúscula;
   - no Obsidian, nada de comandos destrutivos; Specs e Plans só em `Ferramentas de desenvolvimento\Specs e Planos\`;
   - implantação em produção (hoje Neon + Railway: bootstrap de papéis e migrations com a trava de ambiente, senhas dos papéis geradas no console do Neon, variáveis novas no Railway) é passo do Pedro, descrito na Spec; nenhum agente aplica nada em produção.

## 9. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Runtime volta a ser superusuário, dono ou `BYPASSRLS` e o RLS passa a ser ignorado em silêncio | Verificação no boot (I1, F5); credenciais do dono só no serviço `migrate` (Docker) ou na sessão deliberada do Pedro (Neon), nunca nas variáveis de `api` e `worker` |
| Operação de dono (bootstrap, migrations, testes) atinge a produção por engano | Trava de ambiente (M3.1) com confirmação do alvo exato fora do `.env`; testes só em banco local; nenhum código lê `PROD_*` |
| Contexto ausente devolve lista vazia em silêncio | A função de contexto dá erro (D6); teste "sem contexto" no kit; log da 09b |
| Contexto vaza entre requisições pelo pool | Só `SET LOCAL` no helper (I4); F3 em execução; F6 sob concorrência |
| Pool esgota por transação longa | Transação por unidade de trabalho; sem I/O externo dentro (I7); pool `app` com 10, `system` com 3 |
| Pool `system` usado em código de domínio (bypass acidental) | F2 com allowlist fixa; o processamento depois do claim sempre no `app` |
| Ativar o RLS antes de adaptar um caminho quebra a produção | Regra de corte; suíte inteira como `app`; inventário com SQL cru e jobs; reversão por DISABLE pronta |
| ON CONFLICT ou unicidade global falham sob RLS (`DO NOTHING` silencioso) | Auditoria dos 27 pontos por Spec (seção 3.8) |
| FK simples permite referência a outra empresa | Auditoria e FK composta (seção 3.8) |
| Policies pioram planos (operadores não LEAKPROOF, ANY sem initPlan) | Forma com initPlan medida na Spec 0; F7 em cada Spec; a seletividade da policy se multiplica com a do filtro da aplicação e subestima linhas (Spec 00, R26 e §10): cada Spec mede o F7 com seed de volume. |
| Backfill em banco gerenciado afeta 0 linhas por causa do FORCE | NO FORCE/FORCE na mesma transação (seção 3.9); F8 |
| Rota pública com contexto de empresa enxerga todas as tabelas daquela empresa | Código público pequeno e testado; Spec 04 avalia restringir o contexto `public` |
| `companyIds` montados a partir de entrada do cliente ou da IA | I5; teste negativo de ferramenta do Nero com empresa fora do turno |
| Papéis do cluster com bancos de teste em paralelo | Bootstrap idempotente no `globalSetup` |

## 10. Glossário

- **Pool:** um conjunto de conexões abertas com o banco, reaproveitadas entre requisições. O GestãoNF terá dois: o da aplicação e o de sistema.
- **Papel (role):** o "usuário" com que o programa entra no banco. Define o que ele pode fazer. Aqui: dono (só para mudar a estrutura), `gestaonf_app` (o dia a dia) e `gestaonf_system` (tarefas de manutenção).
- **RLS (Row Level Security):** um filtro que o próprio banco aplica em toda consulta, linha a linha, mesmo que o código esqueça.
- **Policy:** a regra desse filtro numa tabela. Exemplo: "só mostre linhas cuja empresa está no contexto".
- **Contexto:** a informação "quem está pedindo e para quais empresas", entregue ao banco no começo de cada transação e apagada sozinha no fim dela.
- **Transação:** um bloco de comandos que vale inteiro ou não vale nada. O contexto vive só dentro dela.
- **FORCE:** faz o filtro valer também para o dono da tabela (que normalmente passaria por cima dele).
- **BYPASSRLS:** atributo que deixa um papel ignorar todos os filtros. Não usado aqui.
- **SECURITY DEFINER:** função que roda com os poderes do dono, para uma tarefa estreita que precisa enxergar além do contexto (ex.: achar o usuário pelo e-mail antes do login). Por isso cada uma é pequena e testada.
- **Pendente:** tabela ainda sem filtro, protegida só pelo código, como hoje.
