# Conta Passos - RLS e privilégios do banco - Spec

Status: aprovada pelo usuário em 14/11/2026
Data: 14/11/2026
Projeto: [[Conta Passos]]
Origem: auditoria de RLS e privilégios do Neon de 13/11/2026 (achado 1). O documento da auditoria foi removido do repositório pelo usuário; esta Spec é a referência.
Escopo: banco PostgreSQL (Neon em produção, Docker em dev/teste), configuração dos serviços e scripts de banco do BackEnd. Sem mudança de queries da aplicação.

## 1. Contexto e problema

- As 90 tabelas de `public` (89 modelos Prisma + `_prisma_migrations`) estão sem RLS e sem políticas, no primário e na réplica.
- API, Workers e WhatsApp Worker conectam como `neondb_owner`: dono das tabelas, `BYPASSRLS`, `CREATEROLE`, `CREATEDB`, membro de `neon_superuser`. A réplica usa a mesma role.
- Uma credencial vazada ou um SQL indevido tem alcance administrativo (DDL, criação de roles, todas as linhas). Não existe negação por padrão para outras roles, por exemplo as do Data API do Neon, se ativado.
- Estado do repositório (verificado):
  - Schema por Prisma Migrate, em `BackEnd/prisma/migrations` (93 migrations).
  - A produção é migrada manualmente com `npm run db:deploy:production` (`package.json:12`); o build não migra (`package.json:10`).
  - `schema.prisma:5-9` usa `url = DATABASE_URL` (client) e `directUrl = DIRECT_URL` (CLI). As variáveis estão em `env.ts:29-31`: `DATABASE_URL`, `DIRECT_URL`, `DATABASE_REPLICA_URL`.
  - Réplica via `readReplicas` (`database.ts:61`).
- A aplicação usa 117 transações interativas, `SELECT ... FOR UPDATE` (exige UPDATE) e `pg_advisory_xact_lock`.
- Há triggers plpgsql de capacidade sem `SECURITY DEFINER`. Eles rodam com a role do chamador; exemplo: `enforce_event_limit_not_below_occupancy` conta `inscricoes`.
- Não há DDL em runtime, extensões nem sequences (IDs cuid).
- Testes e dev local rodam como superuser `postgres` (`docker-compose.yml:94-96`), em PostgreSQL 16 (`docker-compose.yml:3,47`). A produção roda 17.12.

## 2. Objetivos e não objetivos

**Objetivos**
1. Separar a role de migração/administração (`neondb_owner`) das roles de execução.
2. Serviços sem ownership, `BYPASSRLS`, `CREATEROLE`, `CREATEDB` ou `SUPERUSER`, apenas com DML nas tabelas de negócio.
3. RLS deny-by-default em todas as tabelas de `public`, com política permissiva só para o grupo de runtime.
4. Mecanismo verificável (fitness function) que impeça tabela futura sem RLS, política ou grant.
5. Validar tudo no banco local antes de produção, com a aplicação e a suíte rodando com a role de runtime.
6. Rollout em produção sem downtime e com rollback em segundos.

**Não objetivos**
- RLS por usuário (contexto por transação com `set_config`). Critério de reavaliação em D9.
- Correção do cookie de pedido (achado 2), que tem Spec própria (seção 11).
- Role somente leitura (`contapassos_readonly`).
- Privilégios diferentes por serviço: os três herdam o mesmo grupo.
- Mudança de queries, modelos Prisma ou regras de negócio.
- `statement_timeout` por role, restrição de `CONNECT` no banco e IP Allow ficam como recomendações.

## 3. Decisões

- **D1.** `neondb_owner` continua dono do schema e das tabelas e é a única role que roda migrations. Não haverá `ALTER ... OWNER` nem `REASSIGN OWNED`.
- **D2.** Grupo `contapassos_app`: `NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION`. Todos os grants e políticas apontam para ele.
- **D3.** Uma role de login por serviço: `cp_api_v1` (Backend), `cp_workers_v1` (Workers), `cp_whatsapp_v1` (WhatsApp Worker).
  - Todas são membros `INHERIT` do grupo, sem atributos privilegiados, sem objetos próprios e fora de `neon_superuser`.
  - Ganhos: atribuição em `pg_stat_activity`, revogação independente e rotação sem downtime (cria `_v2`, troca a variável, remove `_v1`).
- **D4.** Roles são criadas exclusivamente por SQL. Painel, API e CLI do Neon atribuem `neon_superuser` e, com ele, `BYPASSRLS`.
- **D5.** O grupo é criado por migration (sem segredo e reprodutível). As roles de login são criadas por script de operador, com a senha informada pelo operador. Nenhum segredo vai para o git.
- **D6.** RLS habilitado, sem `FORCE`, em todas as tabelas de `public`.
  - Cada tabela de negócio recebe a política `FOR ALL TO contapassos_app USING (true) WITH CHECK (true)`.
  - `_prisma_migrations` fica com RLS habilitado, sem política e com `REVOKE ALL` para o grupo.
  - `FORCE` é desnecessário porque o owner tem `BYPASSRLS` de qualquer forma.
- **D7.** Duas migrations transacionais, ambas aplicadas antes do corte de credenciais e sem efeito para a conexão atual (owner):
  - M1: grants, sem locks pesados;
  - M2: RLS e políticas, com locks curtos e fortes.
- **D8.** Scripts operacionais (`BackEnd/scripts`, `BackEnd/src/scripts`) e `db:copy-events` continuam usando o owner pelo `.env.main` local (gitignored). Risco aceito (seção 8).
- **D9.** RLS por usuário fica fora. Motivos:
  - os triggers de capacidade contariam só as linhas visíveis, com risco de overbooking;
  - `$transaction` vai para o primário, o que anula a réplica;
  - workers e webhooks exigiriam uma política de "sistema";
  - a regra de autorização ficaria duplicada em SQL e em TypeScript;
  - não protege o checkout anônimo.

  Reavaliar quando ocorrer qualquer um destes casos:
  - um cliente além do backend passar a acessar o banco diretamente (Data API, frontend, ferramenta com acesso de usuário final);
  - surgir requisito de isolamento entre organizadores imposto no banco;
  - houver incidente causado por filtro de autorização ausente em query.
- **D10.** Registrar D1 a D9 em `docs/architecture/adr-017-roles-de-runtime-e-rls-deny-by-default.md`.

## 4. Desenho

### 4.1 Roles e grants

**Migration M1** (`<timestamp>_runtime_role_grants`), envolvida explicitamente em `BEGIN; ... COMMIT;`, porque o Prisma Migrate não envolve migrations em transação por padrão:
1. Cria `contapassos_app` se não existir, num bloco `DO` idempotente. Roles são globais no cluster local, compartilhadas entre `contapassos_dev`, shadow DB e testes.
2. `GRANT USAGE ON SCHEMA public TO contapassos_app;`
3. `REVOKE CREATE ON SCHEMA public FROM PUBLIC;`: idempotente; garante que o runtime não crie objetos.
4. `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO contapassos_app;`
5. `REVOKE ALL ON TABLE "_prisma_migrations" FROM contapassos_app;`
6. `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO contapassos_app;`: hoje não há sequences, mas vale para as futuras.
7. `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO contapassos_app;`
8. `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO contapassos_app;`

- Os itens 7 e 8 não usam `FOR ROLE` e valem para a role que executa a migration: `neondb_owner` em produção, owner de teste no teste, `postgres` em dev.
- Consequência: default privileges só cobrem objetos criados pela role que roda migrations. **Migrations só podem ser aplicadas pela role owner do ambiente.** Se outra role criar uma tabela, ela fica sem grant e o runtime recebe `42501`. A falha é ruidosa e o teste de catálogo a detecta.
- Não há grant de `TRUNCATE`, `REFERENCES`, `TRIGGER`, `TEMP` explícito nem `EXECUTE` adicional. Funções de trigger disparam sem `EXECUTE` do chamador e as FKs são verificadas com privilégios do owner.

**Roles de login** (script de operador `db:roles:ensure`, nome final no Plan; não é migration):
- Para cada role pedida: se não existir, cria com `LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION INHERIT PASSWORD <entrada>` e executa `GRANT contapassos_app`.
- Se a role já existir, só confere atributos e associação. Nunca altera a senha silenciosamente.
- Senha:
  - em produção, lida sem eco do stdin;
  - em dev/teste, vem de variáveis de ambiente locais;
  - nunca é impressa, registrada em log ou gravada em arquivo versionado;
  - entropia mínima de 60 bits (regra do Neon); recomendação: 32+ caracteres aleatórios.
- Guardas:
  - produção: padrão de `assert-production-database.mjs` (`NODE_ENV=production` explícito);
  - dev/teste: `assertLocalDatabase`.
- Conecta pela `DIRECT_URL` do owner. Em PG16+, `neondb_owner` (com `CREATEROLE`) recebe automaticamente `ADMIN OPTION` sobre as roles que cria, o que permite os `GRANT`.

### 4.2 RLS e políticas

**Migration M2** (`<timestamp>_rls_deny_by_default`), em `BEGIN; ... COMMIT;`:
1. `SET LOCAL lock_timeout = '2s'; SET LOCAL statement_timeout = '30s';`
2. Para cada tabela de negócio de uma **lista explícita**, gerada do catálogo na autoria (89 tabelas) e revisável:
   - `ALTER TABLE "<t>" ENABLE ROW LEVEL SECURITY;`
   - `CREATE POLICY contapassos_app_acesso ON "<t>" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);`
3. `ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;`, sem política.

Comportamento esperado:
- **Owner:** ignora RLS (é owner e tem `BYPASSRLS`). Nada muda.
- **Grupo de runtime:** acesso a todas as linhas. Custo de plano desprezível, por ser uma política constante `true`; confirmar com `EXPLAIN` local.
- **Qualquer outra role, mesmo com grant** (por exemplo `authenticated` do Data API): 0 linhas em leitura e erro `42501` em escrita.
- **Triggers de capacidade:** rodam como runtime e enxergam todas as linhas pela política `true`. O comportamento fica idêntico, coberto por `lote-capacidade` (4.5).

**Tabela nova sem política.** Com RLS ligado e sem política, `SELECT` devolve **0 linhas, sem erro**, inclusive dentro de triggers: uma contagem de capacidade daria 0. Prevenção:
- Convenção obrigatória: toda migration que cria tabela inclui `ENABLE ROW LEVEL SECURITY` e a política, no padrão de M2. Documentar em `docs/operations/local-development.md` (seção Migrations) e no ADR-017.
- O teste de catálogo (4.5) falha se qualquer tabela de `public` estiver sem RLS, sem política para o grupo ou sem grants.
- `db:deploy:production` passa a rodar `verify-privileges --expect=post` depois de `migrate deploy` e falha de forma ruidosa.

### 4.3 Configuração e variáveis

**Railway (produção).** Só usuário e senha mudam. Host, porta, banco e parâmetros (inclusive de pooler) ficam como estão.

| Serviço | `DATABASE_URL` | `DATABASE_REPLICA_URL` (se existir) | `DIRECT_URL` |
|---|---|---|---|
| Conta Passos WhatsApp Worker | `cp_whatsapp_v1` | `cp_whatsapp_v1` | igual à `DATABASE_URL` |
| Conta Passos Workers | `cp_workers_v1` | `cp_workers_v1` | igual à `DATABASE_URL` |
| Conta Passos Backend | `cp_api_v1` | `cp_api_v1` | igual à `DATABASE_URL` |

- Nos serviços, `DIRECT_URL` fica igual à URL de runtime em vez de ser removida, porque o efeito da ausência no client não foi verificado. Assim nenhuma credencial de owner fica no Railway.
- Nenhuma variável é criada ou removida além da troca de conteúdo dessas três.
- O owner (`DIRECT_URL` com `neondb_owner`) só existe no `.env.main` local do operador. Ele é usado por:
  - `db:deploy:production`;
  - `db:roles:ensure`;
  - `verify-privileges`;
  - scripts operacionais e `db:copy-events`.

**Dev local** (`BackEnd/.env`/`.env.local`, gitignored):
- `DATABASE_URL` = `cp_api_v1` local.
- `DIRECT_URL` = `postgres` (owner local, usado pelo Prisma CLI).
- `scripts/setup-local-env.mjs:39-40` passa a gerar esse par e preserva a senha local de `cp_api_v1` como os demais segredos locais. Sem isso, `npm run local:env` reverteria a aplicação para superuser.

**Teste** (`docker-compose.yml`, perfis `test` e `load`):
- `postgres-test` passa a usar `postgres:17-alpine`.
- Um init SQL de teste cria `contapassos_owner` (`LOGIN NOSUPERUSER CREATEDB CREATEROLE BYPASSRLS`) e transfere a ele a propriedade de `contapassos_test`. No PG15+ o schema `public` segue o dono do banco. Isso imita o `neondb_owner`.
- `migrate-test` migra como `contapassos_owner` e depois roda `db:roles:ensure` com as senhas de teste do compose (padrão já usado no arquivo para credenciais de teste).
- `backend-test` e `backend-load` usam `cp_api_v1` em `DATABASE_URL`, `DIRECT_URL` e `TEST_DATABASE_URL`.
- O init de teste também cria `cp_teste_sem_politica`, que simula o Data API: `LOGIN`, `SELECT, INSERT` em todas as tabelas e fora do grupo. Existe só no teste, fora das migrations.

**Dev em PostgreSQL 16 (avaliação).**
- O container de dev (`conta-passos-db`, volume de dados 16) continua em 16, porque `local-development.md:95` proíbe atualizar o mesmo volume.
- A semântica de RLS, default privileges e `CREATEROLE` usada aqui é igual em 16 e 17.
- O portão obrigatório de fidelidade (versão 17 e owner não superuser) é o perfil de teste.
- Um container de dev novo em 17, com volume novo, é recomendação separada.

### 4.4 Migração (execução)

- Ordem em todo ambiente: M1 → M2 → `db:roles:ensure` → `verify-privileges --expect=post`.
- Falha em M1 ou M2:
  1. a transação desfaz tudo e o Prisma registra a migration como falha;
  2. corrigir a causa (lock, drift);
  3. rodar `prisma migrate resolve --rolled-back <nome>`, que não é destrutivo;
  4. reaplicar.
- **Comandos proibidos** em qualquer ambiente não local e no banco de dev com dados:
  - `prisma migrate reset`;
  - `prisma db push`, em especial com `--accept-data-loss` ou `--force-reset`;
  - `prisma migrate dev` fora do local;
  - `DROP TABLE`, `DROP SCHEMA`, `TRUNCATE`;
  - `DROP ROLE` de role em uso ou com sessões;
  - `REASSIGN OWNED` ou `DROP OWNED` do owner;
  - `ALTER ... OWNER`;
  - alterar atributos do `neondb_owner`;
  - criar roles pelo painel do Neon;
  - `FORCE ROW LEVEL SECURITY`.
- As guardas existentes continuam obrigatórias e não podem ser contornadas:
  - `assert-local-database.mjs`/`assertLocalDatabase` em dev/teste (só hosts locais);
  - `assert-production-database.mjs` (`NODE_ENV=production`).
- `db push` não faz parte do fluxo. Tabelas criadas por ele ficam sem política e são reprovadas pelo teste de catálogo.

### 4.5 Testes

**T1. Teste de catálogo (fitness function).** Teste de integração executado como `cp_api_v1` (o catálogo é legível pelo runtime). A lógica fica num único módulo, compartilhado com `verify-privileges`. Verifica:
- a. O grupo existe, é `NOLOGIN` e não tem `SUPERUSER`/`BYPASSRLS`/`CREATEROLE`/`CREATEDB`/`REPLICATION`.
- b. As roles de login esperadas:
  - existem com `LOGIN` e sem esses atributos;
  - são membros do grupo e não de `neon_superuser`;
  - não possuem objetos.
- c. Toda tabela de `public` exceto `_prisma_migrations`:
  - tem `relrowsecurity`;
  - tem política para o grupo com `cmd = ALL`, `USING true` e `WITH CHECK true`;
  - concede SELECT/INSERT/UPDATE/DELETE ao grupo.
- d. `_prisma_migrations` tem RLS ligado, nenhuma política e nenhum privilégio do grupo.
- e. Sequences de `public`: o grupo tem USAGE e SELECT.
- f. `pg_default_acl` do owner do ambiente em `public` contém os grants de tabelas e sequences para o grupo.
- g. O grupo não tem `CREATE` em `public`.
- h. Lista de roles com privilégio em tabelas de `public` além do owner e do grupo. Deve ficar vazia, exceto a role de teste de T3.

**T2. Negativos de privilégio** (como `cp_api_v1`). Falham com `42501`:
- `CREATE TABLE`, `ALTER TABLE`;
- `DISABLE ROW LEVEL SECURITY`, `DROP POLICY`;
- `SELECT` em `_prisma_migrations`;
- `SET ROLE contapassos_owner`.

**T3. Deny-by-default.** Como `cp_teste_sem_politica`, em tabela com linha semeada: `SELECT` devolve 0 linhas e `INSERT` falha com violação de RLS (`42501`).

**T4. Suítes completas com runtime.** `npm test` e `npm run test:integration` rodam com `cp_api_v1` no PG17.
- O ponto central é `lote-capacidade.integration.test.ts`: comprova triggers de capacidade, `FOR UPDATE`, advisory locks e concorrência sob a role de runtime.
- Também `async-card-payment`, `identity-flows` e `presskit`.

**T5. Rollback R2 testado.** Aplicar M1/M2 e rodar o script R2. Confirmar que:
- a aplicação com runtime segue funcional;
- T1 reporta exatamente "RLS desligado";
- não houve perda de dados.

**T6. Transacionalidade.** Forçar falha no meio de M2 (por exemplo, tabela inexistente numa cópia descartável) e confirmar que nenhuma tabela ficou com RLS.

**`verify-privileges`** (script de operador, nome final no Plan):
- Transação `READ ONLY` com `statement_timeout`; não imprime valores de conexão.
- `--expect=pre`:
  - confere que o usuário é o owner;
  - mostra a lista ordenada de tabelas de `public`, com contagem e hash;
  - mostra o estado atual de grants e RLS.
- `--expect=post`: checagens a-h de T1.
- Saída JSON sem segredos e exit code diferente de zero se falhar.

## 5. Validação local

Pré-condição: nada vai para produção sem todos os itens abaixo aprovados.

1. **Perfil de teste (PG17, owner não superuser).**
   - Subir `test`. `migrate-test` aplica as 93 migrations + M1 + M2 como `contapassos_owner` e roda `db:roles:ensure`.
   - Executar T1 a T6 e as suítes completas com `cp_api_v1`.
   - Registrar a saída de `verify-privileges --expect=post`.
2. **Dev (`contapassos_dev`, PG16).**
   - `npm run local:up`;
   - `npm run db:deploy` (M1/M2 como `postgres`);
   - `db:roles:ensure` para as três roles locais;
   - `verify-privileges --expect=post`.
3. **Modo mock obrigatório.**
   - `npm run local:env -- --mock`: Mercado Pago simulado e `RESEND_API_KEY` desabilitada (`setup-local-env.mjs:48`).
   - Sem upload para R2 no smoke.
   - Sem conectar à sessão de WhatsApp publicada.
4. **Smoke com runtime.**
   - Processos:
     - API com `cp_api_v1`;
     - `npm run dev:worker` com `cp_workers_v1`;
     - `npm run dev:worker:whatsapp` com `cp_whatsapp_v1`: WAHA local se configurado; senão, boot + `ensureWhatsappSeed`.
   - Fluxos:
     - catálogo público e página de evento;
     - cadastro, login, refresh, logout;
     - checkout anônimo;
     - compra para terceiros;
     - transferência de inscrição;
     - troca de kit;
     - cortesia;
     - webhook do mock (aprovação e expiração);
     - painel admin (listagens, exportação de inscritos, financeiro);
     - PDV;
     - workers: expiração, e-mail (job criado), Pix, cartão assíncrono, notificações;
     - WhatsApp worker.
   - Critério:
     - nenhum `42501`, "permission denied" ou "row-level security" nos logs (`ErrorLog`, `WorkerLog`, console);
     - todos os fluxos concluídos.
5. **Health não basta.** `/health` faz `SELECT 1` (`app.ts:173`) e passa mesmo sem grants em tabelas. O smoke precisa tocar tabelas.
6. Guardar o hash da lista de tabelas do banco de teste, para comparar com produção na etapa pré.

## 6. Rollout em produção

**Pré-requisitos**
- Achado 2 não é pré-requisito (decisão do usuário em 14/11/2026, seção 11).
- Seção 5 aprovada.
- Verificações pendentes (seção 9) resolvidas.
- Janela em horário de baixo tráfego, depois de conferir os eventos com inscrições abertas. Evitar abertura de lote, véspera de encerramento e campanhas programadas.

**Passos**
1. **Ponto de restauração.**
   - Anotar data e hora (UTC) imediatamente antes de M1.
   - Confirmar que a retenção de histórico do Neon cobre a janela mais os 7 dias de observação.
2. **Verificação pré.**
   - Rodar `verify-privileges --expect=pre` em produção, como owner, `READ ONLY`.
   - O hash da lista de tabelas precisa ser igual ao do teste local.
   - `prisma migrate status` sem pendências nem falhas.
   - Se houver divergência, parar.
3. **Migrations.** `npm run db:deploy:production` (M1 + M2 + verificação). Sem efeito para os serviços, que ainda usam o owner.
4. **Roles de login.** `db:roles:ensure` com as três roles. As senhas são geradas pelo operador, digitadas sem eco e guardadas apenas nas variáveis do Railway e no cofre de senhas do usuário.
5. **Verificação pós.** `verify-privileges --expect=post` precisa passar.
6. **Teste de login.** Para cada role:
   - no **mesmo formato de host** usado pelo serviço (pooler ou direto);
   - no primário e na réplica;
   - com uma query que toque tabela (ex.: `SELECT count(*) FROM eventos`).
7. **Corte de credenciais, nesta ordem.** Observar no mínimo 30 min após cada serviço antes de passar ao próximo.
   - a. **WhatsApp Worker:** boot sem erro, fila processando, mensagem/supervisor ativo.
   - b. **Workers:** expiração executada; jobs de e-mail, webhook e Pix processados.
   - c. **Backend** (rolling, 2 instâncias): catálogo público, login, painel admin, tráfego real de inscrições e webhooks.

   Critério de cada etapa: zero `42501`/"permission denied"/"row-level security" e funcionamento normal. Em caso de falha, R1 no serviço afetado.
8. **Observação de 7 dias** após o corte do Backend. Ao fim, consultar `pg_stat_activity` (read-only, primário e réplica): nenhum serviço conectado como `neondb_owner`, só sessões do operador.
9. **Contract.**
   - Resetar a senha do `neondb_owner` pelo painel ou API do Neon. É permitido porque é a rotação do owner existente, não a criação de uma role.
   - Atualizar o `.env.main` local.
   - A partir daqui, R1 exige a nova senha.

## 7. Rollback

- **R1 (padrão, segundos).**
  - Voltar `DATABASE_URL`, `DATABASE_REPLICA_URL` e `DIRECT_URL` do serviço afetado para o owner.
  - Funciona porque o owner ignora RLS e a senha dele só muda no passo 6.9.
  - Não mexe no banco.
- **R2 (problema de política sem correção rápida).**
  - Script versionado e testado (T5) que, para cada tabela, executa `DROP POLICY IF EXISTS contapassos_app_acesso` e `DISABLE ROW LEVEL SECURITY`.
  - Mantém roles e grants, não apaga dados e roda como owner.
  - Depois, reconciliar com uma migration à frente e reabrir a validação local.
- **R3 (último recurso).** Restore do Neon para o ponto do passo 6.1. Perde as escritas posteriores e exige decisão explícita do usuário.
- `DROP ROLE` de roles de login só é permitido sem sessões abertas e sem objetos próprios, e nunca como rollback emergencial.

## 8. Riscos e riscos aceitos

| Risco | Mitigação |
|---|---|
| Tabela futura sem política: 0 linhas silenciosas, inclusive em triggers | Convenção de migration, T1 e verificação pós-deploy em `db:deploy:production` |
| Migration aplicada por role diferente do owner: tabela sem grant | Regra "só o owner migra"; `42501` ruidoso; T1.f |
| Lock de M2 bloqueia tráfego ou causa deadlock | Transação única, `lock_timeout` de 2s, janela de baixo tráfego, reexecução após `migrate resolve` |
| Drift entre produção e a lista explícita de M2 | Hash da etapa pré; falha transacional se a tabela não existir |
| Diferenças Neon x local sem ensaio em branch (`neon_superuser`, pooler, política de senha, volume real) | Owner não superuser no teste; passos 6.2, 6.5 e 6.6 antes de qualquer corte; corte gradual com R1 |
| Regressão de privilégio num fluxo raro | T4, smoke amplo, corte por serviço, observação de 7 dias, R1 |
| Health check passa sem grants | Verificações pós-corte tocam tabelas |
| Exposição de senha | Entrada sem eco, nunca no git nem em log; uma role por serviço permite revogação isolada |

**Riscos aceitos**
- O owner continua no `.env.main` local do operador para scripts operacionais, `db:copy-events` e migrations (D8).
- A política `USING (true)` não isola linhas: a autorização por recurso continua só na API.
- Os três serviços têm privilégios idênticos. Comprometer o WhatsApp Worker alcança todas as tabelas de negócio, mas sem DDL nem criação de roles.
- Não há ensaio em branch do Neon: o tempo de lock de M2 no volume real não é medido antes.
- O dev local continua em PostgreSQL 16.
- Não há CI: T1 depende de rodar `test:integration` antes de `db:deploy:production`, o que a verificação pós-deploy compensa.

## 9. Verificações pendentes

| Verificação | Onde | Se sim / Se não |
|---|---|---|
| ~~Worker Python (`workers/notifications`) roda em produção?~~ **Resolvido em 14/11/2026: não.** As notificações são processadas pelo worker Node (`src/workers/notificacoes.worker.ts`, iniciado em `src/worker.ts:132`). O worker Python teve um único commit (`49d0a2e`, 18/05/2026) e não está entre os 3 serviços do Railway da auditoria. | Repositório | Registrar no ADR-017 que não há quarto consumidor. Não criar `cp_notifications_v1`. |
| As URLs usam o pooler do Neon (`-pooler`)? | Railway (só o formato do host) | Nos dois casos: manter o formato atual e testar o login das roles nesse formato (6.6). A abordagem não usa estado de sessão, então o pooler não altera o desenho. |
| O start command dos 3 serviços roda `migrate`? | Railway | Sim: remover antes do corte, porque falharia como runtime. Não: nada a fazer. |
| O Backend usa `DISABLE_WORKERS=true`? | Railway | Informativo: indica quais workers aparecem sob `cp_api_v1`. |
| O Data API está ativo em algum branch? | Painel do Neon | Ativo e sem uso: o usuário desliga no painel após M2 (com M2, já fica deny-by-default). Inativo: registrar. |
| IP Allow ativo? | Painel do Neon | Registrar o estado; adoção fica como recomendação separada. |
| Outras roles com privilégio em `public` | `verify-privileges --expect=pre` | Investigar cada uma antes de M1. |
| A retenção de histórico do Neon cobre a janela + 7 dias? | Painel do Neon | Não: ajustar antes do 6.1 ou aceitar R3 limitado. |

## 10. Critérios de aceite

1. M1 e M2 existem como migrations transacionais (`BEGIN; ... COMMIT;`), sem senha e sem `FOR ROLE`, com lista explícita de 89 tabelas e `_prisma_migrations` tratada à parte.
2. `db:roles:ensure` cria as três roles com os atributos de D3, lê senhas sem eco em produção, não imprime segredos e é idempotente.
3. O perfil de teste roda em PG17 com owner não superuser, e `npm test` e `npm run test:integration` passam com `cp_api_v1`, incluindo `lote-capacidade`.
4. T1, T2, T3, T5 e T6 passam.
5. `setup-local-env.mjs` gera `DATABASE_URL` de runtime e `DIRECT_URL` de owner, e o dev local roda com `cp_api_v1`, `cp_workers_v1` e `cp_whatsapp_v1`.
6. O smoke local em modo mock foi concluído em todos os fluxos da seção 5, sem `42501`, sem cobrança e sem envio real.
7. `db:deploy:production` roda a verificação pós-migração e falha de forma ruidosa.
8. Em produção, `verify-privileges --expect=pre` tem o mesmo hash do teste e `--expect=post` passa.
9. Os três serviços usam as roles de D3 em todas as variáveis de banco, inclusive a da réplica, e nenhuma variável do Railway contém o owner.
10. Após 7 dias, `pg_stat_activity` não mostra nenhum serviço como `neondb_owner` e a senha do owner foi trocada.
11. O ADR-017 está registrado e a convenção de migration está documentada em `docs/operations/local-development.md`.
12. Nenhum segredo nos commits (conferido no diff).

## 11. Dependências e ordem

1. **Achado 2 (cookie `cp_pedido_{slug}`).** Tem Spec separada e fica fora do escopo desta Spec. Decisão do usuário em 14/11/2026: esta Spec pode ir para produção **antes** do achado 2, porque não há dependência técnica entre as duas. Consequências aceitas:
   - o risco do cookie continua aberto até a correção própria, e o RLS deny-by-default não o mitiga;
   - a migration do achado 2, se for posterior a M2 e criar tabela, precisa seguir a convenção da seção 4.2 (ENABLE + política na própria migration), validada pelo teste de catálogo (T1).
2. **Esta Spec,** nesta sequência:
   1. implementação;
   2. validação local completa (seção 5);
   3. rollout (seção 6);
   4. contract após 7 dias.
3. **Recomendações separadas** (fora do escopo):
   - `statement_timeout` e `idle_in_transaction_session_timeout` por role;
   - revogar `CONNECT` de `PUBLIC`;
   - IP Allow no Neon;
   - container de dev em PG17 com volume novo;
   - privilégio mínimo por serviço, começando pelo WhatsApp;
   - grants só de INSERT nas tabelas de auditoria;
   - role não owner para scripts operacionais.

## Suposições a confirmar na validação local

- As réplicas do Neon compartilham as roles do branch.
- O Prisma 5 não acusa drift por policies e grants.
- O client não depende de `DIRECT_URL` em runtime (por isso ela fica igual à URL de runtime).

## Fontes

- [Prisma: Improving Prisma Migrate DX with two new commands](https://www.prisma.io/blog/prisma-migrate-dx-primitives)
- [Neon: Manage roles](https://neon.com/docs/manage/roles)
- [Neon: Data API get started](https://neon.com/docs/data-api/get-started)
- [PostgreSQL: Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
