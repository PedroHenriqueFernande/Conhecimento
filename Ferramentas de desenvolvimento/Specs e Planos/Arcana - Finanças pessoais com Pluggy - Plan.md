# Finanças pessoais com Pluggy e RLS — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task, com o Implementador como executor e o Revisor para conformidade e qualidade na mesma passagem por etapa. Pedro autorizou esses agentes e a implementação em 13/11/2026. Correções retornam à mesma thread do executor e são verificadas pelo mesmo revisor, conforme [[Fluxo de Desenvolvimento]]. As regras do repositório sobre commits prevalecem.

**Goal:** Exibir na Arcana saldo e extrato pessoal das contas bancárias em BRL vinculadas pelo conector MeuPluggy (Inter como alvo; Nubank na validação real) e comprovar RLS sobre todas as tabelas existentes e financeiras.

**Architecture:** Monólito Fastify/PostgreSQL com papéis de administração, migração e execução separados. Um coletor Pluggy publica versões completas mediante troca atômica de referência, e a tela React consulta a versão publicada. RLS identifica o proprietário pelo papel autenticado do PostgreSQL.

**Tech Stack:** PostgreSQL 17, Postgres.js 3.4.9, Fastify 5.12.8, React 19.3, Vite 8.3, TypeScript e Zod existentes. SDK Pluggy 0.94.2, Decimal.js 10.6.0 e Got 11.8.6. Testes de backend com `node:test`/tsx e UI com Vitest/Testing Library/jsdom.

---

## Referência e autorização

Spec aprovada em 13/11/2026 por Pedro ao pedir a elaboração deste plano. Referência obrigatória de implementação: [[Arcana - Finanças pessoais com Pluggy - Spec]]. Repositório `C:\Users\pedro\Documents\GitHub\Arcana`.

Implementação autorizada em 13/11/2026. Checkboxes registram somente passos efetivamente concluídos. O banco pessoal recebe o corte depois das validações em ambiente descartável. Os exemplos de configuração contêm nomes de variáveis, e os segredos serão gerados e armazenados somente na pasta do projeto.

As alterações HTTPS anteriores estão no working tree. A implementação deve preservá-las. Agentes não fazem commits ou operações no índice Git. O Plan termina na entrega da documentação, conforme as instruções de Pedro.

## Dependências e etapas revisáveis

| Etapa | Tarefas | Resultado verificável                                                           |
| ----- | ------- | ------------------------------------------------------------------------------- |
| A     | 1–4     | Infraestrutura de testes, provisionamento, RLS legado e inicialização restrita. |
| B     | 5–7     | Estrutura financeira, contratos e cliente Pluggy com chamadas controladas.      |
| C     | 8–10    | Coleta, publicação, consulta consistente, API e agendador integrados.           |
| D     | 11–12   | Tela financeira e preservação da conversa do AgenteNF.                          |
| E     | 13–14   | Verificação integrada, corte do banco e validação real autorizada.              |

Fluxo de dependências: 1 → 2 → 3 → 4 → 5. A tarefa 6 depende de 1, a 7 depende de 6, a 8 depende de 5 e 7, a 9 depende de 6 e 8, a 10 depende de 8 e 9, a 11 depende de 6 e 10, a 12 depende de 11. As tarefas 13 e 14 consolidam o conjunto. A primeira etapa precisa estar aprovada na revisão antes de executar a migração sobre os dados pessoais.

## Decisões de implementação verificadas

- O ambiente observado usa Node 24.11.0. `pluggy-sdk@0.94.2` exige `^22.23.4 || >=24.22.1`. O plano adota Node 24.22.1 ou superior e ajusta o engine do projeto. A atualização é uma dependência técnica do SDK selecionado. [Manifest oficial do SDK](https://github.com/pluggyai/pluggy-node/blob/3005f6a5c12701731edc8824a6316bf183b47dc0/package.json)
- A versão publicada possui `fetchItem`, `fetchAccounts` e `fetchTransactionsCursor`. O retorno do cursor é uma query string, da qual se extrai `after`. A listagem de contas retorna todas as contas do item. A implementação verifica o envelope de completude. [Contas](https://docs.pluggy.ai/en/reference/account/accounts-list), [transações](https://docs.pluggy.ai/en/reference/transaction/transactions-list-by-cursor)
- O SDK usa Got e mantém `serviceInstance` e `getApiKey` como membros protegidos. O adaptador usa uma subclasse pequena para fornecer transporte cancelável e autenticação compartilhada. Got será dependência direta porque é usado diretamente nesse adaptador. [Código do SDK](https://github.com/pluggyai/pluggy-node/blob/3005f6a5c12701731edc8824a6316bf183b47dc0/src/baseApi.ts)
- Testes de RLS usam conexões autenticadas como dois papéis restritos. O acesso administrativo é reservado ao provisionamento das fixtures. [RLS no PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)

## Mapa de arquivos e responsabilidade

| Criar | Responsabilidade |
|---|---|
| `scripts/test-db.mjs` | Subir e encerrar exclusivamente o PostgreSQL descartável de testes. |
| `backend/tests/compose.test.yaml` | PostgreSQL 17 de testes em 127.0.0.1:55435, sem volume pessoal. |
| `backend/tests/apoio/banco.ts` | Criar banco por fixture e conexões administrativas e restritas. |
| `backend/tests/apoio/fixtures.ts` | Dados sintéticos do legado e da integração financeira. |
| `backend/tests/run.mjs` | Descobrir os arquivos `*.test.ts` e executar Node/tsx sequencialmente. |
| `backend/tests/rls.test.ts` | Isolamento, grants, FKs, unicidades e migração do legado. |
| `backend/tests/inicializacao.test.ts` | Atributos do papel, esquema esperado e trava de migração. |
| `backend/tests/normalizacao.test.ts` | Dinheiro, datas, schemas e cursor local. |
| `backend/tests/pluggy.test.ts` | Contrato do SDK, paginação, autenticação, cancelamento e retentativas. |
| `backend/tests/dados-financeiros.test.ts` | Versões, publicação, limpeza e leitura consistente. |
| `backend/tests/sincronizacao.test.ts` | Exclusão mútua, estados, reinício e falhas do coletor. |
| `backend/tests/http-financas.test.ts` | Rotas, guarda local, contratos e cache. |
| `backend/tests/legado.test.ts` | Criação, lotes, cancelamento, reconciliação, custos e CSV com papel restrito. |
| `backend/scripts/preparar-banco.mjs` | Provisionamento administrativo e transferência de propriedade. |
| `backend/src/db/seguranca.ts` | Verificar papel, esquema, privilégios e cobertura RLS. |
| `backend/migracoes/0003_rls_existente.sql` | Adaptar o legado e aplicar RLS. |
| `backend/migracoes/0004_financas_pluggy.sql` | Criar quatro tabelas financeiras com RLS. |
| `backend/src/financas/contratos.ts` | Schemas e DTOs financeiros compartilhados com o frontend. |
| `backend/src/financas/normalizacao.ts` | Valores decimais, datas e classificação de completude. |
| `backend/src/financas/pluggy.ts` | SDK, transporte, chave temporária e paginação. |
| `backend/src/financas/dados.ts` | Persistência de versões, publicação, consultas e limpeza. |
| `backend/src/financas/sincronizacao.ts` | Coletor, recuperação e agendamento horário. |
| `backend/src/financas/rotas.ts` | API financeira local. |
| `frontend/vitest.config.ts` | Testes React independentes da configuração HTTPS de desenvolvimento. |
| `frontend/src/financas/api.ts` | Cliente HTTP validado com cancelamento. |
| `frontend/src/financas/Financas.tsx` | Página, filtros, seleção e estado das consultas. |
| `frontend/src/financas/Extrato.tsx` | Tabela e paginação acessíveis. |
| `frontend/src/financas/formatacao.ts` | Apresentação monetária de strings decimais. |
| `frontend/src/financas/Financas.test.tsx` | Interações e respostas assíncronas fora de ordem. |
| `frontend/src/App.test.tsx` | Navegação e preservação do estado do chat. |

Modificar `package.json`, `package-lock.json`, `backend/package.json`, `frontend/package.json`, `backend/src/config.ts`, `backend/src/db/conexao.ts`, `backend/src/db/migrar.ts`, `backend/src/db/migrar-cli.ts`, `backend/src/main.ts`, `backend/src/servidor.ts`, `frontend/src/App.tsx`, `frontend/src/estilos.css`, `.gitignore`, `backend/.env.example` e `CLAUDE.md`. Criar `backend/.env.migracoes.example` e `backend/.env.admin.example` apenas com instruções e variáveis vazias.

## Tarefa 1 — Ferramentas e banco descartável

**Arquivos:** manifests, `scripts/test-db.mjs`, `backend/tests/compose.test.yaml`, `backend/tests/run.mjs`, `backend/tests/apoio/banco.ts`, `frontend/vitest.config.ts`.

- [x] Antes da primeira edição de implementação, guardar a versão inicial dos arquivos de código em `.local/backups/`, usando a lista de caminhos de `git ls-files --cached --others --exclude-standard -z`. A cópia local preserva as alterações HTTPS já existentes e permite recuperar o código compatível com o banco anterior. Registrar a lista de caminhos no relatório da implementação. Os arquivos privados de ambiente são preservados separadamente na tarefa 14.
- [ ] Verificar `node --version` e atualizar o ambiente de implementação para a faixa exigida pelo SDK. Definir no manifest raiz `"engines": { "node": ">=24.22.1" }`. O resultado esperado é uma versão compatível antes de instalar as dependências.
- [ ] Instalar as dependências com versões exatas e revisar o lockfile.

```powershell
npm install -w backend --save-exact pluggy-sdk@0.94.2 decimal.js@10.6.0 got@11.8.6
npm install -w frontend --save-dev --save-exact vitest@5.1.0 jsdom@31.0.1 @testing-library/react@16.3.3 @testing-library/user-event@14.6.10 @testing-library/dom@10.4.1
```

- [ ] Criar o Compose de testes com este conteúdo. O script `test-db.mjs up` gera uma senha aleatória com `randomBytes(32).toString('hex')`, salva os parâmetros em `.local/test-db.json`, e transmite a senha ao Compose somente pelo ambiente do processo filho. Reaproveita a configuração existente quando o container estiver saudável. Nunca escreve a senha na saída.

```yaml
services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: arcana_test_admin
      POSTGRES_PASSWORD: ${ARCANA_TEST_DB_PASSWORD:?defina pelo script de testes}
      POSTGRES_DB: arcana_test
    ports:
      - "127.0.0.1:55435:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U arcana_test_admin -d arcana_test"]
      interval: 2s
      timeout: 3s
      retries: 30
```

- [ ] Fixar os argumentos do script para `docker compose -p arcana-rls-tests -f backend/tests/compose.test.yaml up -d --wait` e `down`, com `cwd` na raiz. A subrotina de encerramento utiliza somente esse projeto e arquivo. O JSON local armazena senha do administrador de testes e senhas aleatórias dos papéis de fixture. O diretório `.local/` já está ignorado.
- [ ] Definir os scripts raiz `test:db:up = node scripts/test-db.mjs up`, `test:db:down = node scripts/test-db.mjs down`, `test = npm run test -w backend && npm run test -w frontend`. Definir o script backend `test = node tests/run.mjs`.
- [ ] Criar o runner backend completo.

```javascript
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const pasta = fileURLToPath(new URL('./', import.meta.url));
const arquivos = readdirSync(pasta)
  .filter(nome => nome.endsWith('.test.ts'))
  .sort()
  .map(nome => fileURLToPath(new URL(nome, import.meta.url)));
if (!arquivos.length) throw new Error('Nenhum teste de backend encontrado.');
const resultado = spawnSync(process.execPath,
  ['--import', 'tsx', '--test', '--test-concurrency=1', ...arquivos],
  { stdio: 'inherit' });
if (resultado.error) throw resultado.error;
process.exitCode = resultado.status ?? 1;
```

- [ ] Criar a configuração de teste frontend independente do Vite de desenvolvimento.

```typescript
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    restoreMocks: true,
  },
});
```

- [ ] Definir `frontend/package.json` com `test = vitest run --config vitest.config.ts`. Incluir `vitest.config.ts` no `frontend/tsconfig.json`.
- [ ] Incluir `tests` no `include` do `backend/tsconfig.json`, junto com `src`, para que o typecheck cubra as fixtures e os testes TypeScript.
- [ ] Em `apoio/banco.ts`, exportar `criarBancoTeste({ legado?: boolean })`, retornando `admin`, `migrador`, `app`, `outro`, `urlAdmin`, `nome` e `encerrar`. Ler exclusivamente `.local/test-db.json`, exigir host `127.0.0.1`, porta `55435`, e gerar banco `arcana_test_<uuid_sem_hifens>`. Criar banco usando identificador escapado e conexões de login separadas. `encerrar` fecha primeiro os clientes da fixture, depois remove exclusivamente esse banco validado. Senhas não são impressas.
- [ ] O modo `legado` aplica apenas `0001` e `0002` com o administrador, registra esses dois nomes em `schema_migracoes` e cria fixtures antigas. O modo normal executa provisionamento e todas as migrações com o migrador. Preparar um segundo papel `arcana_outro` com as mesmas permissões DML de `arcana_app`, sem participação em papéis administrativos.
- [ ] Executar `npm run test:db:up`. O resultado esperado é um PostgreSQL saudável na porta 55435, com a instância pessoal da porta 5435 independente.

## Tarefa 2 — Provisionamento e separação das credenciais

**Arquivos:** `backend/scripts/preparar-banco.mjs`, `backend/tests/inicializacao.test.ts`, `.gitignore`, exemplos de ambiente e manifests.

- [ ] Adicionar testes que falham antes do provisionamento, verificando proprietário de tabelas, atributos dos papéis e ausência de `CREATE`/`TEMP` para o runtime. Reexecutar o provisionamento na mesma fixture e exigir resultado idempotente.
- [ ] Exportar `prepararBanco({ urlAdmin, senhaApp, senhaMigrador })` do script. A execução CLI lê `ADMIN_DATABASE_URL`, `ARCANA_APP_PASSWORD` e `ARCANA_MIGRADOR_PASSWORD` de `backend/.env.admin`. Sua importação por teste não executa o CLI.
- [ ] Abrir a transação administrativa e tentar a trava `pg_try_advisory_xact_lock(491874)` antes de alterar papéis ou objetos. Falhar com mensagem sanitizada se existir servidor ativo. Transferir exclusivamente as tabelas enumeradas no mapa e as futuras tabelas financeiras que já existirem. Usar `to_regclass` para tolerar banco vazio. Fixar o esquema `public` em cada identificador.
- [ ] Aplicar os atributos e privilégios abaixo. Cada papel novo é criado apenas quando ausente. Nunca conceder participação administrativa ao runtime.

```sql
ALTER ROLE arcana_app WITH LOGIN NOSUPERUSER NOBYPASSRLS
  NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER ROLE arcana_migrador WITH LOGIN NOSUPERUSER NOBYPASSRLS
  NOCREATEDB NOCREATEROLE NOREPLICATION;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM arcana_app;
GRANT USAGE ON SCHEMA public TO arcana_app;
GRANT USAGE, CREATE ON SCHEMA public TO arcana_migrador;
ALTER ROLE arcana_app SET search_path = pg_catalog, public, pg_temp;
```

- [ ] Revogar `CREATE` e `TEMPORARY` públicos sobre o banco corrente e conceder `CONNECT` aos dois papéis. O identificador do banco vem de `SELECT current_database()` e é formatado com `%I` pelo PostgreSQL. A mesma operação é exercitada na fixture de banco vazio e na fixture antiga.
- [ ] Definir senhas dentro da transação por `set_config` local parametrizado, seguido de `DO` estático com `EXECUTE format('ALTER ROLE %I PASSWORD %L', papel, current_setting(...))`. As duas variáveis locais são distintas. O tratamento de erro do script descarta SQL, parâmetros e causas que contenham segredos.
- [ ] Preservar as demais variáveis de `backend/.env` ao substituir `DATABASE_URL`. Salvar em `backend/.env.migracoes` a variável `MIGRATION_DATABASE_URL`. Essas escritas são do provisionamento CLI sobre a pasta do projeto, usando gravação temporária e renomeação no mesmo diretório. A função importada pelos testes não escreve arquivos de configuração.
- [ ] Ignorar explicitamente `.env.admin` e `.env.migracoes`. Criar os exemplos com nomes vazios e explicação dos papéis. Adicionar `db:prepare` ao backend e à raiz. O comando backend será `node --env-file-if-exists=.env.admin scripts/preparar-banco.mjs`.
- [ ] Executar `npm run test -w backend` com os testes dessa etapa. Exigir provisionamento repetido sem perda de dados e falha antes de qualquer alteração quando a trava estiver ocupada.

## Tarefa 3 — RLS sobre o legado

**Arquivos:** `0003_rls_existente.sql`, `backend/tests/rls.test.ts`, `backend/tests/legado.test.ts`, `backend/tests/apoio/fixtures.ts`.

- [ ] Criar a fixture antiga com pesquisa, lead, contatos, entrega e duas chamadas de IA, uma delas com pesquisa nula. Guardar valores e contagens antes da migração. Criar pesquisas usando o esquema real de `PlanoSchema.parse`, com três termos, semântica de serviço e local válido.
- [ ] Começar o teste de isolamento com `ia_chamadas`, que permite um exemplo mínimo completo.

```typescript
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { criarBancoTeste } from './apoio/banco.js';

test('RLS impede leitura e alteração da chamada de outro papel', async () => {
  const b = await criarBancoTeste();
  try {
    const id = randomUUID();
    await b.app`INSERT INTO ia_chamadas
      (id, finalidade, modelo, estado)
      VALUES (${id}, 'interpretar', 'modelo-teste', 'iniciada')`;
    assert.equal((await b.outro`SELECT id FROM ia_chamadas`).length, 0);
    assert.equal((await b.outro`UPDATE ia_chamadas SET modelo = 'outro'
      WHERE id = ${id} RETURNING id`).length, 0);
    await assert.rejects(b.outro`INSERT INTO ia_chamadas
      (id, proprietario_banco, finalidade, modelo, estado)
      VALUES (${randomUUID()}, 'arcana_app', 'interpretar', 'teste', 'iniciada')`,
      erro => erro instanceof Error && 'code' in erro && erro.code === '42501');
    assert.equal((await b.app`SELECT id FROM ia_chamadas`).length, 1);
  } finally {
    await b.encerrar();
  }
});
```

- [ ] Aplicar a migração com este bloco para as cinco tabelas de negócio. O backfill precede o valor padrão e a obrigatoriedade.

```sql
DO $rls$
DECLARE tabela text;
BEGIN
  FOREACH tabela IN ARRAY ARRAY[
    'agentenf_pesquisas', 'agentenf_leads', 'agentenf_contatos',
    'agentenf_entregas', 'ia_chamadas'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN proprietario_banco name', tabela);
    EXECUTE format('UPDATE public.%I SET proprietario_banco = %L', tabela, 'arcana_app');
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN proprietario_banco SET DEFAULT CURRENT_USER', tabela);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN proprietario_banco SET NOT NULL', tabela);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tabela);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tabela);
    EXECUTE format('CREATE POLICY proprietario ON public.%I FOR ALL TO PUBLIC
      USING (proprietario_banco = CURRENT_USER)
      WITH CHECK (proprietario_banco = CURRENT_USER)', tabela);
    EXECUTE format('CREATE POLICY migrador ON public.%I FOR ALL TO arcana_migrador
      USING (true) WITH CHECK (true)', tabela);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', tabela);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO arcana_app', tabela);
  END LOOP;
END;
$rls$;

ALTER TABLE public.schema_migracoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schema_migracoes FORCE ROW LEVEL SECURITY;
CREATE POLICY migrador ON public.schema_migracoes TO arcana_migrador
  USING (true) WITH CHECK (true);
CREATE POLICY leitura_runtime ON public.schema_migracoes
  FOR SELECT TO arcana_app USING (true);
REVOKE ALL ON public.schema_migracoes FROM PUBLIC, arcana_app;
GRANT SELECT ON public.schema_migracoes TO arcana_app;
```

- [ ] Ajustar as chaves e unicidades com o SQL a seguir. Os nomes usados pelo tratamento de conflitos existente são preservados.

```sql
ALTER TABLE agentenf_pesquisas
  ADD CONSTRAINT pesquisas_proprietario_id_uq UNIQUE (proprietario_banco, id),
  DROP CONSTRAINT agentenf_pesquisas_chave_uq,
  ADD CONSTRAINT agentenf_pesquisas_chave_uq UNIQUE (proprietario_banco, chave_solicitacao),
  DROP CONSTRAINT agentenf_pesquisas_pesquisa_anterior_id_fkey,
  ADD CONSTRAINT pesquisas_anterior_fk FOREIGN KEY (proprietario_banco, pesquisa_anterior_id)
    REFERENCES agentenf_pesquisas (proprietario_banco, id);
DROP INDEX agentenf_uma_pesquisa_em_execucao;
CREATE UNIQUE INDEX agentenf_uma_pesquisa_em_execucao
  ON agentenf_pesquisas (proprietario_banco) WHERE estado = 'executando';

ALTER TABLE agentenf_leads
  ADD CONSTRAINT leads_proprietario_id_uq UNIQUE (proprietario_banco, id),
  DROP CONSTRAINT agentenf_leads_chave_nome_uq,
  ADD CONSTRAINT agentenf_leads_chave_nome_uq UNIQUE (proprietario_banco, chave_nome),
  DROP CONSTRAINT agentenf_leads_pesquisa_origem_id_fkey,
  ADD CONSTRAINT leads_pesquisa_fk FOREIGN KEY (proprietario_banco, pesquisa_origem_id)
    REFERENCES agentenf_pesquisas (proprietario_banco, id);
DROP INDEX agentenf_leads_cnpj;
CREATE UNIQUE INDEX agentenf_leads_cnpj
  ON agentenf_leads (proprietario_banco, cnpj) WHERE cnpj IS NOT NULL;

ALTER TABLE agentenf_contatos
  DROP CONSTRAINT agentenf_contatos_valor_uq,
  ADD CONSTRAINT agentenf_contatos_valor_uq UNIQUE (proprietario_banco, tipo, valor),
  DROP CONSTRAINT agentenf_contatos_lead_id_fkey,
  ADD CONSTRAINT contatos_lead_fk FOREIGN KEY (proprietario_banco, lead_id)
    REFERENCES agentenf_leads (proprietario_banco, id) ON DELETE CASCADE;

ALTER TABLE agentenf_entregas
  DROP CONSTRAINT agentenf_entregas_pesquisa_id_fkey,
  DROP CONSTRAINT agentenf_entregas_lead_id_fkey,
  DROP CONSTRAINT agentenf_entregas_pkey,
  ADD PRIMARY KEY (proprietario_banco, pesquisa_id, lead_id),
  ADD CONSTRAINT entregas_pesquisa_fk FOREIGN KEY (proprietario_banco, pesquisa_id)
    REFERENCES agentenf_pesquisas (proprietario_banco, id),
  ADD CONSTRAINT entregas_lead_fk FOREIGN KEY (proprietario_banco, lead_id)
    REFERENCES agentenf_leads (proprietario_banco, id);

ALTER TABLE ia_chamadas
  DROP CONSTRAINT ia_chamadas_pesquisa_id_fkey,
  ADD CONSTRAINT chamadas_pesquisa_fk FOREIGN KEY (proprietario_banco, pesquisa_id)
    REFERENCES agentenf_pesquisas (proprietario_banco, id);
```

- [ ] Adicionar índices com proprietário para contatos por lead, entregas por lead, chamadas por pesquisa, pesquisas recentes e leads por segmento/local. Acrescentar índices de propriedade nas relações que forem usadas pela verificação referencial. Inspecionar os nomes automáticos das constraints contra a fixture criada por `0001`, antes de aceitar a migração.
- [ ] Exercitar SELECT, INSERT, UPDATE e DELETE dos dois proprietários nas cinco tabelas. Demonstrar `23503` para referências cruzadas e `42501` para propriedade forjada. Verificar que a mesma chave de solicitação, CNPJ e contato pode pertencer a papéis diferentes. Verificar também os conflitos esperados dentro do mesmo proprietário.
- [ ] Confirmar que `criarPesquisa` continua reconhecendo `agentenf_pesquisas_chave_uq` e `agentenf_uma_pesquisa_em_execucao`. As inserções existentes omitem proprietário e recebem o padrão correto. `ON CONFLICT DO NOTHING` das entregas continua funcionando com a nova chave.
- [ ] Executar testes de lote com `fecharLote`, contato repetido, cancelamento, chamada de IA sem pesquisa, vínculo posterior e `linhasDoCsv`. Os testes com OpenAI usam função de envio sintética. Exigir igualdade dos valores antigos e contagens depois da migração, incluindo ordem dos contatos.

**Verificação:** `npm run test -w backend`. A etapa passa com as duas credenciais restritas e os casos do legado. Consultas administrativas isoladamente não comprovam RLS.

## Tarefa 4 — Runtime restrito, migrações e inicialização

**Arquivos:** `db/conexao.ts`, `db/migrar.ts`, `db/migrar-cli.ts`, `db/seguranca.ts`, `config.ts`, `main.ts`, scripts e testes de inicialização.

- [ ] Remover `URL_BANCO_PADRAO`. Tornar `DATABASE_URL` obrigatório em `lerConfig`. O CLI de migração lê exclusivamente `MIGRATION_DATABASE_URL` do ambiente específico. Exigir `CURRENT_USER = 'arcana_migrador'` nesse processo.
- [ ] Dentro da transação existente de `migrar`, adquirir a trava de migrações e verificar a de instância antes do primeiro DDL.

```typescript
await tx`SELECT pg_advisory_xact_lock(491873)`;
const [trava] = await tx<{ ok: boolean }[]>`
  SELECT pg_try_advisory_xact_lock(491874) AS ok`;
if (!trava?.ok) throw new Error('Encerre a instância da Arcana antes de migrar o banco.');
```

- [ ] Retirar a chamada `migrar(sql)` do processo servidor. A conexão reservada continua mantendo a trava de instância, seguida de `verificarSeguranca(sql)` e da reconciliação. Uma falha no startup fecha a conexão reservada e o pool em `finally` antes de propagar o erro sanitizado.
- [ ] Implementar `verificarSeguranca(sql): Promise<void>` por consultas de catálogo. A primeira consulta exige `current_user = session_user = 'arcana_app'`, `rolcanlogin=true`, e todos os privilégios administrativos abaixo falsos.

```sql
SELECT current_user AS papel, session_user AS login,
       rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolreplication,
       pg_has_role(current_user, 'arcana_migrador', 'MEMBER') AS membro_migrador,
       has_schema_privilege(current_user, 'public', 'CREATE') AS cria_objetos,
       has_database_privilege(current_user, current_database(), 'TEMP') AS cria_temporarias
FROM pg_roles WHERE rolname = current_user;
```

- [ ] Enumerar explicitamente as dez tabelas da Spec. Exigir `relrowsecurity`, `relforcerowsecurity`, owner `arcana_migrador`, grants necessários, ausência de `TRUNCATE` e ausência de associação transitiva com papéis privilegiados. Conferir as duas migrações novas em `schema_migracoes`. Verificar expressões `USING`/`WITH CHECK` e destinatários das políticas pelo catálogo, incluindo a política técnica da tabela de histórico. Toda divergência falha antes de iniciar jobs.
- [ ] Corrigir testes que removem deliberadamente FORCE, owner ou políticas usando o administrador da fixture. Cada alteração deve provocar falha no guard. Restaurar a fixture entre casos. Testar migração concorrente com uma conexão reservada segurando `491874`.
- [ ] Definir `db:migrate` no backend como `node --env-file-if-exists=.env.migracoes --import tsx src/db/migrar-cli.ts`. Definir o `predev` raiz como `npm run https:setup && npm run db:migrate`. O processo de migração é filho separado, com ambiente de migração carregado pelo próprio Node.
- [ ] Executar `npm run test -w backend`, `npm run typecheck` e `npm run build -w frontend`. O guard começa exigindo as seis tabelas existentes e, na tarefa 5, recebe as quatro financeiras. Evitar uma etapa intermediária de desenvolvimento que exija tabelas que ainda não foram criadas.

## Tarefa 5 — Versões financeiras e integridade no banco

**Arquivos:** `0004_financas_pluggy.sql`, `dados.ts`, `dados-financeiros.test.ts`, `seguranca.ts`.

- [ ] Acrescentar testes de tentativa ativa única, FKs de proprietário, referência de publicação da própria conexão e contas de versões distintas. Os testes devem falhar antes da nova migração.
- [ ] Criar as tabelas usando o SQL abaixo. Datas de calendário e instantes têm colunas próprias. O extrato usa `ordem_em` para paginação e `dia_lancamento` para filtro de período.

```sql
CREATE TABLE financas_conexoes (
  id uuid PRIMARY KEY,
  proprietario_banco name NOT NULL DEFAULT CURRENT_USER,
  item_id uuid NOT NULL,
  ativa boolean NOT NULL DEFAULT false,
  estado text NOT NULL DEFAULT 'aguardando_primeira_importacao'
    CHECK (estado IN ('aguardando_primeira_importacao', 'pronto', 'sincronizando',
      'autorizacao_necessaria', 'dados_incompletos', 'falha_temporaria')),
  ultima_verificacao_em timestamptz,
  coleta_em timestamptz,
  consentimento_expira_em timestamptz,
  ultimo_erro_codigo text,
  publicacao_id uuid,
  publicacao_anterior_id uuid,
  criada_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (proprietario_banco, id),
  UNIQUE (proprietario_banco, item_id)
);
CREATE UNIQUE INDEX financas_uma_conexao_ativa
  ON financas_conexoes (proprietario_banco) WHERE ativa;

CREATE TABLE financas_importacoes (
  id uuid PRIMARY KEY,
  proprietario_banco name NOT NULL DEFAULT CURRENT_USER,
  conexao_id uuid NOT NULL,
  origem text NOT NULL CHECK (origem IN ('manual', 'agendada', 'inicializacao')),
  estado text NOT NULL DEFAULT 'executando'
    CHECK (estado IN ('executando', 'concluida', 'sem_alteracao',
      'falhou', 'interrompida', 'descartada')),
  coleta_em timestamptz,
  marcador jsonb,
  contas integer NOT NULL DEFAULT 0 CHECK (contas >= 0),
  transacoes integer NOT NULL DEFAULT 0 CHECK (transacoes >= 0),
  codigo_erro text,
  iniciada_em timestamptz NOT NULL DEFAULT now(),
  concluida_em timestamptz,
  UNIQUE (proprietario_banco, id),
  UNIQUE (proprietario_banco, conexao_id, id),
  FOREIGN KEY (proprietario_banco, conexao_id)
    REFERENCES financas_conexoes (proprietario_banco, id),
  CHECK ((estado = 'executando') = (concluida_em IS NULL))
);
CREATE UNIQUE INDEX financas_uma_importacao_ativa
  ON financas_importacoes (proprietario_banco, conexao_id)
  WHERE estado = 'executando';

ALTER TABLE financas_conexoes
  ADD CONSTRAINT financas_publicacao_fk
    FOREIGN KEY (proprietario_banco, id, publicacao_id)
    REFERENCES financas_importacoes (proprietario_banco, conexao_id, id),
  ADD CONSTRAINT financas_publicacao_anterior_fk
    FOREIGN KEY (proprietario_banco, id, publicacao_anterior_id)
    REFERENCES financas_importacoes (proprietario_banco, conexao_id, id);

CREATE TABLE financas_contas (
  proprietario_banco name NOT NULL DEFAULT CURRENT_USER,
  importacao_id uuid NOT NULL,
  conta_id uuid NOT NULL,
  nome text NOT NULL,
  numero_mascarado text NOT NULL,
  tipo text NOT NULL CHECK (tipo = 'BANK'),
  moeda char(3) NOT NULL CHECK (moeda = 'BRL'),
  saldo numeric(20,2) NOT NULL,
  PRIMARY KEY (proprietario_banco, importacao_id, conta_id),
  FOREIGN KEY (proprietario_banco, importacao_id)
    REFERENCES financas_importacoes (proprietario_banco, id) ON DELETE CASCADE
);

CREATE TABLE financas_transacoes (
  proprietario_banco name NOT NULL DEFAULT CURRENT_USER,
  importacao_id uuid NOT NULL,
  conta_id uuid NOT NULL,
  transacao_id uuid NOT NULL,
  provider_id text,
  dia_lancamento date NOT NULL,
  instante_lancamento timestamptz,
  ordem_em timestamptz NOT NULL,
  descricao text NOT NULL,
  direcao text NOT NULL CHECK (direcao IN ('CREDIT', 'DEBIT')),
  estado text NOT NULL CHECK (estado IN ('PENDING', 'POSTED')),
  moeda char(3) NOT NULL CHECK (moeda = 'BRL'),
  valor numeric(20,2) NOT NULL CHECK (valor >= 0),
  PRIMARY KEY (proprietario_banco, importacao_id, conta_id, transacao_id),
  FOREIGN KEY (proprietario_banco, importacao_id, conta_id)
    REFERENCES financas_contas (proprietario_banco, importacao_id, conta_id)
    ON DELETE CASCADE
);
CREATE INDEX financas_transacoes_extrato ON financas_transacoes
  (proprietario_banco, importacao_id, conta_id, ordem_em DESC, transacao_id DESC);
CREATE INDEX financas_transacoes_periodo ON financas_transacoes
  (proprietario_banco, importacao_id, conta_id, dia_lancamento);
CREATE INDEX financas_importacoes_conexao ON financas_importacoes
  (proprietario_banco, conexao_id, iniciada_em DESC);
```

- [ ] Aplicar às quatro tabelas um bloco `DO` com array literal dos seus nomes, `ENABLE` e `FORCE ROW LEVEL SECURITY`, política `proprietario` com `USING` e `WITH CHECK`, política `migrador`, revogação pública e grant DML para `arcana_app`. Usar exatamente as expressões da tarefa 3. A política do runtime é idêntica em todas as nove tabelas de negócio.
- [ ] Atualizar a enumeração de tabelas do guard para dez e exigir `0004_financas_pluggy.sql` no histórico.
- [ ] Testar as políticas financeiras também com `arcana_outro`. O migrador da fixture concede a esse papel os mesmos grants de tabela de `arcana_app` e cria uma política de leitura técnica para o histórico apenas no ambiente de testes.
- [ ] Validar que a referência publicada não pode apontar a uma importação de outro proprietário ou de outra conexão. Testar rollback depois da inserção de contas e antes da atualização de referência.

**Verificação:** `npm run test -w backend`. Resultado esperado de catálogo: dez tabelas com RLS e FORCE, todas pertencentes ao migrador.

## Tarefa 6 — Contratos, dinheiro, datas e cursor

**Arquivos:** `financas/contratos.ts`, `financas/normalizacao.ts`, `financas/dados.ts`, `normalizacao.test.ts`, `config.ts`, `.env.example`.

- [ ] Definir schemas Zod compartilhados para as formas abaixo. Os DTOs de resposta são schemas reais e seus tipos vêm de `z.infer`. Campos externos não usados são descartados na fronteira Pluggy.

```typescript
export interface EstadoFinancas {
  estado: 'nao_configurado' | 'aguardando_primeira_importacao' | 'pronto'
    | 'sincronizando' | 'autorizacao_necessaria' | 'dados_incompletos' | 'falha_temporaria';
  dadosDisponiveis: boolean;
  coletaEm: string | null;
  importacaoEm: string | null;
  ultimaVerificacaoEm: string | null;
  tentativaId: string | null;
  importacaoId: string | null;
  codigoErro: string | null;
  periodoPadrao: { de: string; ate: string };
}
export interface ContaResumo {
  id: string;
  nome: string;
  numeroMascarado: string;
  moeda: 'BRL';
}
export interface Movimento {
  id: string;
  dia: string;
  descricao: string;
  direcao: 'CREDIT' | 'DEBIT';
  estado: 'PENDING' | 'POSTED';
  valor: string;
}
export interface ExtratoResposta {
  importacaoId: string;
  conta: ContaResumo;
  saldoDisponivel: string;
  coletaEm: string | null;
  importacaoEm: string;
  periodo: { de: string; ate: string };
  cobertura: { primeiroDia: string | null; ultimoDia: string | null };
  totais: { entradas: string; saidas: string; pendentes: string };
  transacoes: Movimento[];
  proximoCursor: string | null;
}
```

- [ ] Usar `z.strictObject` nas consultas e no corpo POST. O schema da consulta contém `contaId` UUID, `de`, `ate` como datas reais, e `cursor` opcional. Rejeitar `de > ate`, datas inexistentes e qualquer proprietário enviado pelo cliente. Limitar o cursor a 2048 caracteres e validar seu conteúdo novamente depois da decodificação base64url.
- [ ] A resposta de contas contém `{ importacaoId: string | null, contas: ContaResumo[] }`. A resposta do POST contém `{ tentativaId: string }`. A resposta de erro financeiro contém `{ erro: string }`, com códigos estáveis enumerados nas rotas.
- [ ] Implementar a conversão monetária e seus testes com precisão decimal.

```typescript
import Decimal from 'decimal.js';

export function valorBrl(valor: number): string {
  if (!Number.isFinite(valor)) throw new Error('valor_financeiro_invalido');
  const decimal = new Decimal(valor.toString());
  const centavos = decimal.times(100);
  if (!centavos.isInteger() || centavos.abs().greaterThan(Number.MAX_SAFE_INTEGER)) {
    throw new Error('valor_financeiro_invalido');
  }
  return decimal.isZero() ? '0.00' : decimal.toFixed(2);
}

export function magnitudeBrl(valor: number): string {
  return new Decimal(valorBrl(valor)).abs().toFixed(2);
}
```

```typescript
test('normaliza valores sem somar em ponto flutuante', () => {
  assert.equal(valorBrl(0.1), '0.10');
  assert.equal(valorBrl(-30.25), '-30.25');
  assert.equal(magnitudeBrl(-30.25), '30.25');
  assert.equal(valorBrl(-0), '0.00');
  assert.throws(() => valorBrl(1.005));
  assert.throws(() => valorBrl(Number.NaN));
  assert.throws(() => valorBrl(Number.MAX_SAFE_INTEGER));
});
```

- [ ] Implementar `normalizarData` com retorno `{ dia: string, instante: string | null }`. Uma string `YYYY-MM-DD` validada mantém seu dia e produz `instante=null`. Um ISO com offset ou `Date` válido produz ISO UTC e dia obtido por `Intl.DateTimeFormat` com `timeZone: 'America/Sao_Paulo'` e `formatToParts`. Rejeitar timestamp sem fuso, data impossível e `Date` inválido. Inserir `ordem_em` como `COALESCE(instante, dia::timestamp AT TIME ZONE 'America/Sao_Paulo')`.
- [ ] Testar `2026-11-01T01:30:00Z` como dia brasileiro `2026-10-31`, a data isolada `2026-11-01` como o próprio dia, fevereiro inválido e último dia de mês. Calcular `periodoPadrao` no servidor pelo mesmo fuso.
- [ ] Definir o cursor interno `{ importacaoId, contaId, de, ate, ordemEm, transacaoId }`. `codificarCursor` serializa com JSON e base64url. `decodificarCursor` valida o JSON com Zod e exige igualdade de conta e período com a consulta. Cursor alterado não concede acesso porque a versão continua sendo verificada sob RLS.
- [ ] Configurar `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET` e `PLUGGY_ITEM_ID`. Os três ausentes ou incompletos retornam configuração financeira indisponível, sem falhar a configuração geral do AgenteNF. Validar `itemId` UUID quando todos estiverem preenchidos.
- [ ] Definir defaults configuráveis `FINANCAS_INTERVALO_MS=3600000`, `FINANCAS_TIMEOUT_MS=30000`, `FINANCAS_PRAZO_IMPORTACAO_MS=600000` e `FINANCAS_MAX_TENTATIVAS=3`. Validar intervalo entre 60000 e 86400000 ms, timeout entre 1000 e 120000 ms, prazo entre 30000 e 1800000 ms e tentativas entre 1 e 3. O prazo precisa comportar o timeout. Validar o bloco financeiro independentemente e nunca expor valores de segredos no estado HTTP.

**Verificação:** executar os testes de normalização, `npm run typecheck` e o build frontend, confirmando que os contratos compartilhados não importam APIs Node ou o SDK.

## Tarefa 7 — Cliente Pluggy, autenticação e transporte

**Arquivos:** `financas/pluggy.ts`, `pluggy.test.ts`, `apoio/fixtures.ts`.

- [ ] Exportar a interface abaixo. Todos os tipos normalizados vêm de schemas deste módulo. O `ClientePluggy` é a fronteira substituída pelos testes do sincronizador.

```typescript
export interface ItemLeitura {
  id: string;
  status: string;
  executionStatus: string;
  lastUpdatedAt: string | null;
  consentExpiresAt: string | null;
  contasCompletas: boolean;
  transacoesCompletas: boolean;
  codigoErro: string | null;
}
export interface ContaLeitura {
  id: string;
  nome: string;
  numeroMascarado: string;
  saldo: string;
  moeda: 'BRL';
}
export interface TransacaoLeitura {
  id: string;
  contaId: string;
  providerId: string | null;
  dia: string;
  instante: string | null;
  descricao: string;
  direcao: 'CREDIT' | 'DEBIT';
  estado: 'PENDING' | 'POSTED';
  valor: string;
}
export interface ClientePluggy {
  lerItem(itemId: string, signal: AbortSignal): Promise<ItemLeitura>;
  lerContas(itemId: string, signal: AbortSignal): Promise<ContaLeitura[]>;
  paginasTransacoes(contaId: string, signal: AbortSignal): AsyncIterable<TransacaoLeitura[]>;
}
```

- [ ] Criar servidor HTTP sintético em porta aleatória apenas nos testes do transporte. Sua fixture expõe `/auth`, `/items/:id`, `/accounts` e `/v2/transactions`, com contadores, atrasos canceláveis e respostas programáveis. O endereço de produção é fixo em `https://api.pluggy.ai`. O endereço alternativo é argumento da factory de testes, validado como loopback e independente do ambiente de produção.
- [ ] Implementar `criarClientePluggy(config)` com cache de chave em memória por processo. A obtenção usa `POST /auth` com `clientId` e `clientSecret`, valida `{apiKey}`, reutiliza a chave por 115 minutos e deduplica uma renovação em andamento. Usa timeout, sinal e até três tentativas para falhas temporárias. `401` de credenciais encerra a obtenção. A API key nunca é devolvida pelo contrato público.
- [ ] Usar uma subclasse do SDK para fornecer o transporte a cada operação. O núcleo a implementar é este. As funções `obterChave` e `invalidarChave` são closures do cache descrito neste passo.

```typescript
import got from 'got';
import { PluggyClient } from 'pluggy-sdk';

type ParametrosSdk = Record<string, string | number | boolean | string[] | number[]>;

class SdkLeitura extends PluggyClient {
  constructor(
    credenciais: { clientId: string; clientSecret: string },
    private readonly origem: string,
    private readonly sinal: AbortSignal,
    private readonly obterChave: () => Promise<string>,
    invalidarChave: () => void,
    timeoutMs: number,
  ) {
    super({ ...credenciais, baseUrl: origem });
    let renovacoes = 0;
    this.serviceInstance = got.extend({
      signal: sinal,
      responseType: 'json',
      timeout: { request: timeoutMs },
      retry: {
        limit: 2,
        methods: ['GET'],
        statusCodes: [401, 429, 500, 502, 503, 504],
        calculateDelay: ({ error, computedValue }) => {
          if (computedValue === 0) return 0;
          if (error.response?.statusCode === 401) return renovacoes === 0 ? 1 : 0;
          return computedValue;
        },
      },
      hooks: {
        beforeRetry: [async (opcoes, erro) => {
          if (erro.response?.statusCode === 401) {
            renovacoes++;
            invalidarChave();
            opcoes.headers['x-api-key'] = await obterChave();
          }
        }],
        beforeRedirect: [opcoes => {
          if (opcoes.url.origin !== new URL(origem).origin) {
            throw new Error('redirecionamento_pluggy_invalido');
          }
        }],
      },
    });
  }

  protected override async createGetRequest<T>(
    endpoint: string,
    parametros: ParametrosSdk = {},
  ): Promise<T> {
    this.sinal.throwIfAborted();
    const url = new URL(endpoint, `${this.origem}/`);
    if (url.origin !== new URL(this.origem).origin) {
      throw new Error('endpoint_pluggy_invalido');
    }
    for (const [nome, valor] of Object.entries(parametros)) {
      if (valor !== undefined && valor !== null) {
        url.searchParams.set(nome, Array.isArray(valor) ? valor.join(',') : String(valor));
      }
    }
    const apiKey = await this.obterChave();
    this.sinal.throwIfAborted();
    const resposta = await this.serviceInstance.get<T>(url, {
      headers: { 'X-API-KEY': apiKey },
    });
    return resposta.body;
  }
}
```

- [ ] A subclasse preserva os métodos públicos do SDK e permite validar o erro original do transporte na factory, antes de retornar um erro sanitizado. O código acima fixa o limite padrão de três tentativas. Propagar o valor configurado para `retry.limit = maxTentativas - 1` na implementação e manter uma renovação `401` por chamada.
- [ ] `lerItem` valida ID e campos usados, converte datas e deriva completude. `UPDATED` com execução bem-sucedida e produtos sem advertência de incompletude pode publicar. `UPDATING`, `MERGING`, estados de autorização, produtos `isUpdated=false`, códigos desconhecidos ou formato inválido preservam a versão anterior. O parser aceita campos adicionais e rejeita alterações incompatíveis nos campos necessários.
- [ ] `lerContas` chama `fetchAccounts(itemId, 'BANK')`, verifica `totalPages`, `total` e IDs únicos, e normaliza contas BRL. O endpoint atual retorna todas as contas. Se o envelope indicar dados faltantes, retornar `dados_incompletos`, preservando a versão anterior. Um tipo `CREDIT` não entra nas contas bancárias desta versão.
- [ ] `paginasTransacoes` chama `fetchTransactionsCursor(contaId, { after })`. Validar no máximo 500 resultados por página, UUIDs, conta correspondente, estados, moeda e valores. Extrair o cursor de `new URL(next, origem + '/v2/transactions')`, exigir origem correta, caminho `/v2/transactions`, `accountId` correspondente e `after` não vazio. Esse endereço base preserva o caminho quando `next` começa por `?`. Guardar os cursores já vistos para detectar repetição. Gerar páginas até `next=null`.
- [ ] Usar o transporte com `AbortSignal.any([signalGlobal, signalDaTentativa])`. `429` utiliza os limites e o `Retry-After` do Got, respeitando o prazo global. Nenhum método de atualização bancária é exposto pelo adaptador.
- [ ] Demonstrar com respostas sintéticas o seguinte conjunto. Duas páginas com 500 e 1 registros resultam em 501. Falha na segunda página lança erro. Cursor relativo com `?` é aceito. Cursor repetido, origem externa, `accountId` alterado e JSON incompatível são rejeitados. Chamadas sucessivas reutilizam a chave. Um `401` renova uma vez e preserva o orçamento total de três leituras, mesmo após erros anteriores. `429` respeita a espera com relógio controlado. Abortar fecha o request pendente. O teste captura a saída e exige ausência de segredos e payload financeiro.
- [ ] Traduzir todo erro externo para um código de domínio permitido antes de sair do adaptador, descartando corpo HTTP, headers, parâmetros e `cause` originais. A lista cobre `credenciais_invalidas`, `autorizacao_necessaria`, `limite_temporario`, `timeout`, `cancelada`, `dados_incompletos` e `fornecedor_indisponivel`. O log usa apenas esse código e a etapa.

**Verificação:** `npm run test -w backend` e `npm run typecheck`. Conferir os tipos contra a versão instalada do SDK, incluindo envelope e campos opcionais, antes de integrar o coletor.

## Tarefa 8 — Persistência, exclusão mútua e publicação

**Arquivos:** `financas/dados.ts`, `dados-financeiros.test.ts`, `apoio/fixtures.ts`.

- [ ] Exportar as funções abaixo. Tipos de entrada usam os tipos normalizados da tarefa 7, e `Sql`/`TransacaoSql` vêm do módulo existente de conexão.

| Função | Contrato e resultado |
|---|---|
| `obterOuCriarConexao(sql, itemId)` | Cria conexão inativa ou retorna a existente pelo proprietário e item. Retorna ID, publicação, estado e metadados. |
| `adquirirImportacao(sql, conexaoId, origem)` | Retorna `{ id, iniciada }`, reutilizando tentativa ativa. |
| `gravarContas(sql, importacaoId, contas)` | Grava contas normalizadas sob a versão ainda privada. |
| `gravarTransacoes(sql, importacaoId, contaId, transacoes)` | Grava uma página normalizada e sua ordem temporal. |
| `finalizarSemAlteracao(sql, importacaoId, item)` | Termina tentativa sem modificar a referência publicada. |
| `publicarImportacao(sql, entrada)` | Publica versão validada, marca conclusão e ativa sua conexão numa transação. |
| `falharImportacao(sql, id, estado, codigo)` | Encerra somente tentativa ainda em execução. Estado é `falhou`, `interrompida` ou `descartada`. |
| `reconciliarFinancas(sql)` | Marca tentativas antigas em execução como interrompidas após a trava de instância. |
| `limparVersoes(sql)` | Remove conteúdo de versões elegíveis e metadados terminais antigos, preservando referências. |

`origem` pertence a `manual`, `agendada` ou `inicializacao`. A entrada de publicação contém `importacaoId`, `conexaoId`, `itemId`, `coletaEm`, `consentimentoExpiraEm`, `marcador`, `contasEsperadas` e `transacoesEsperadas`. O `marcador` é `{ lastUpdatedAt, status, executionStatus, contasCompletas, transacoesCompletas }`, com valores já validados.

- [ ] Implementar a aquisição com lock da linha de conexão. Este corpo define a garantia de concorrência.

```typescript
export async function adquirirImportacao(
  sql: Sql,
  conexaoId: string,
  origem: 'manual' | 'agendada' | 'inicializacao',
): Promise<{ id: string; iniciada: boolean }> {
  return sql.begin(async tx => {
    const [conexao] = await tx`SELECT id FROM financas_conexoes
      WHERE id = ${conexaoId} FOR UPDATE`;
    if (!conexao) throw new Error('conexao_nao_encontrada');
    const [ativa] = await tx<{ id: string }[]>`SELECT id FROM financas_importacoes
      WHERE conexao_id = ${conexaoId} AND estado = 'executando'`;
    if (ativa) return { id: ativa.id, iniciada: false };
    const id = randomUUID();
    await tx`INSERT INTO financas_importacoes (id, conexao_id, origem)
      VALUES (${id}, ${conexaoId}, ${origem})`;
    return { id, iniciada: true };
  });
}
```

- [ ] Escrever o teste concorrente usando uma conexão da fixture e o `origem` literal.

```typescript
const resultados = await Promise.all(Array.from({ length: 12 }, () =>
  adquirirImportacao(b.app, conexaoId, 'manual')));
assert.equal(new Set(resultados.map(resultado => resultado.id)).size, 1);
assert.equal(resultados.filter(resultado => resultado.iniciada).length, 1);
```

- [ ] `gravarContas` e `gravarTransacoes` validam que a importação pertence ao runtime e está em execução, com lock compartilhado da tentativa durante a escrita. Inserem lotes em transações curtas. IDs repetidos na mesma versão invalidam a coleta. Os registros são mapeados explicitamente para colunas, sem persistir o payload completo da API.
- [ ] Na publicação, adquirir `pg_advisory_xact_lock(hashtextextended(CURRENT_USER::text, 491875))`. Essa trava por proprietário serializa troca de conexão ativa e limpeza. Em seguida bloquear a conexão e a tentativa por ID e conferir o `itemId` esperado, estado, proprietário e contagens persistidas. Uma tentativa já concluída e já apontada pela conexão retorna sucesso idempotente.
- [ ] Executar o trecho de troca de referência dentro dessa mesma transação, após as verificações. Valores de entrada vêm da assinatura de publicação descrita acima.

```sql
UPDATE financas_conexoes
SET ativa = false
WHERE ativa AND id <> $1;

UPDATE financas_importacoes
SET estado = 'concluida', coleta_em = $3,
    contas = $4, transacoes = $5, marcador = $6::jsonb,
    concluida_em = now(), codigo_erro = NULL
WHERE id = $2 AND conexao_id = $1 AND estado = 'executando';

UPDATE financas_conexoes
SET publicacao_anterior_id = publicacao_id,
    publicacao_id = $2, coleta_em = $3,
    consentimento_expira_em = $7,
    ultima_verificacao_em = now(), estado = 'pronto',
    ultimo_erro_codigo = NULL, ativa = true
WHERE id = $1;
```

No código, executar três tagged templates parametrizados, com o mesmo `tx`, e verificar a cardinalidade do UPDATE da tentativa. `$1` representa conexão, `$2` importação, `$3` coleta, `$4` contas, `$5` transações, `$6` marcador e `$7` expiração. Uma contagem incompatível ou tentativa encerrada provoca rollback de toda a publicação.

- [ ] `falharImportacao` altera somente `estado='executando'`. Atualiza o estado diagnosticável da conexão sem alterar as referências publicadas. Se a tentativa já concluiu, uma falha de limpeza ou cancelamento posterior não regride sua conclusão.
- [ ] `limparVersoes` usa a mesma trava por proprietário. Mantém conteúdo das versões `publicacao_id` e `publicacao_anterior_id` de cada conexão e das tentativas em execução. Elimina contas/transações das demais tentativas terminais. Mantém metadados terminais por trinta dias e remove os mais antigos sem referência. Leitores em transação REPEATABLE READ continuam vendo seus registros pelo MVCC do PostgreSQL.
- [ ] Criar três versões sintéticas. Publicar a primeira, falhar a segunda depois de uma página e publicar a terceira com uma transação corrigida e outra excluída. Exigir primeira versão até a terceira publicação, substituição inteira após o commit, e nenhuma duplicata. Exigir primeira versão como anterior depois da terceira publicação.
- [ ] Simular falha SQL entre os três UPDATEs e repetir a publicação concluída. Conferir rollback no primeiro caso e ausência de mudança da versão anterior no segundo. Testar limpeza concorrente com uma leitura aberta.

**Verificação:** `npm run test -w backend`. Aceitar a tarefa quando as invariantes persistidas forem demonstradas com PostgreSQL real.

## Tarefa 9 — Consultas locais de saldo e extrato

**Arquivos:** `financas/dados.ts`, `contratos.ts`, `dados-financeiros.test.ts`.

- [ ] Exportar `lerEstado(sql, configuracao)`, `listarContas(sql)` e `lerExtrato(sql, consulta)`. Os retornos são os schemas de resposta da tarefa 6. A configuração informa apenas disponibilidade, item esperado e códigos de configuração, sem segredos.
- [ ] `lerEstado` combina estado da conexão desejada com a existência da última conexão publicada. Uma tentativa em execução produz `sincronizando` e seu ID, inclusive quando o estado persistido anterior era `pronto`. Uma reconexão em validação mantém o dado anterior acompanhado do estado da nova tentativa. Uma configuração financeira ausente pode coexistir com histórico local. Retornar o período padrão no fuso brasileiro.
- [ ] `listarContas` retorna contas da única conexão ativa e da sua publicação. A ausência de publicação retorna lista vazia com `importacaoId=null`.
- [ ] Implementar `lerExtrato` em `sql.begin('isolation level repeatable read read only', ...)`. Dentro da mesma transação, selecionar conexão ativa, versão publicada, conta, totais, cobertura e página. Uma conta indisponível ao proprietário retorna `404` na fronteira HTTP. O cursor precisa apontar para a publicação atual, caso contrário produzir `extrato_atualizado`.
- [ ] Usar o núcleo SQL abaixo. `versao`, `conta`, `de` e `ate` são valores validados da consulta e da conexão. A coluna `date` é retornada como texto explícito.

```sql
SELECT
  COALESCE(sum(valor) FILTER (WHERE estado = 'POSTED' AND direcao = 'CREDIT'), 0)::numeric(20,2)::text AS entradas,
  COALESCE(sum(valor) FILTER (WHERE estado = 'POSTED' AND direcao = 'DEBIT'), 0)::numeric(20,2)::text AS saidas,
  COALESCE(sum(valor) FILTER (WHERE estado = 'PENDING'), 0)::numeric(20,2)::text AS pendentes
FROM financas_transacoes
WHERE importacao_id = $1 AND conta_id = $2
  AND dia_lancamento BETWEEN $3::date AND $4::date;

SELECT transacao_id AS id, dia_lancamento::text AS dia,
       ordem_em, descricao, direcao, estado, valor::text AS valor
FROM financas_transacoes
WHERE importacao_id = $1 AND conta_id = $2
  AND dia_lancamento BETWEEN $3::date AND $4::date
  AND ($5::timestamptz IS NULL OR
       (ordem_em, transacao_id) < ($5::timestamptz, $6::uuid))
ORDER BY ordem_em DESC, transacao_id DESC
LIMIT 51;
```

- [ ] Enviar cinquenta registros, usando o registro extra para decidir a próxima página. O próximo cursor é gerado com a última transação enviada. Saldo é lido da conta dessa versão e permanece independente do filtro temporal. Cobertura usa mínimo e máximo de `dia_lancamento` de todos os movimentos da conta nessa versão.
- [ ] Testar entradas `0.10 + 0.20 = '0.30'`, débito negativo normalizado, pendentes excluídos dos totais efetivados, saldo negativo e saldo zero. A soma de pendências é volume pendente, sem compor o saldo.
- [ ] Testar 101 transações com horário repetido, três páginas sem lacunas, filtro em limites de dia, conta de outro proprietário e publicação entre páginas. O cursor antigo deve produzir `extrato_atualizado` mesmo que a versão anterior ainda esteja retida.
- [ ] Abrir uma transação de leitura, iniciar outra publicação e obter saldo e totais ainda coerentes com o snapshot da leitura. Confirmar que a ausência de linhas gera zeros decimais e `cobertura` nula.

**Verificação:** testes de dados financeiros e `npm run typecheck`.

## Tarefa 10 — Coletor, API e ciclo de vida

**Arquivos:** `sincronizacao.ts`, `rotas.ts`, `servidor.ts`, `main.ts`, `sincronizacao.test.ts`, `http-financas.test.ts`.

- [ ] Exportar `criarSincronizador({ sql, config, pluggy, agora?, registrarErro? })`. O retorno contém `solicitar(origem): Promise<{ tentativaId: string }>`, `iniciar(): void` e `encerrar(): Promise<void>`. A origem segue os três literais já definidos. O relógio injetado serve aos testes dos intervalos e prazos.
- [ ] `solicitar` valida configuração, obtém a conexão pelo item e adquire a tentativa no banco. Somente o resultado `iniciada=true` dispara o trabalho. Registrar a Promise em mapa por tentativa e observar sua rejeição. A resposta HTTP retorna após a aquisição, e a coleta segue em segundo plano.
- [ ] Implementar a coleta na seguinte ordem operacional. Cada passo abaixo deve ter uma asserção correspondente nos testes de sincronização.

1. Criar AbortController da tentativa e prazo global. Combinar com o sinal de encerramento do módulo.
2. Ler item, registrar verificação e expiração, e classificar autorização e completude dos produtos necessários.
3. Quando a origem for agendada ou inicialização e a publicação já tiver o mesmo marcador válido, finalizar como `sem_alteracao`. A origem manual realiza a leitura disponível.
4. Ler e gravar todas as contas BRL, e para cada conta percorrer e gravar todas as páginas de transações. Contabilizar registros válidos.
5. Ler novamente o item e comparar os marcadores normalizados. Expiração, erro de produto ou alteração incompatível impedem a publicação.
6. Publicar por `publicarImportacao` após `signal.throwIfAborted()` e as verificações de consistência.
7. Realizar limpeza elegível e finalizar o controle local. Uma falha de limpeza após o commit é registrada como falha de manutenção, mantendo a publicação concluída.

- [ ] Em mudança de marcador durante a coleta, encerrar a tentativa como `descartada` e permitir uma nova tentativa por ciclo. Cada tentativa tem seu prazo configurado. Uma segunda inconsistência termina com `dados_incompletos` e aguarda a próxima verificação. Todo sinal e timer da tentativa é liberado em `finally`.
- [ ] Tratar vazio inesperado comparando com a última versão. Exigir consentimento válido, coleta mais nova e produtos necessários completos, além de uma segunda leitura completa concordante. Persistir essa segunda leitura sob uma nova tentativa, encerrando a primeira como descartada. Se não houver evidência suficiente, encerrar em `dados_incompletos` e preservar a referência anterior. Primeira coleta vazia válida tem estado próprio na tela.
- [ ] `iniciar` chama `solicitar('inicializacao')` após a reconciliação e agenda verificações com `setTimeout` recursivo baseado no relógio. O próximo ciclo é agendado depois da conclusão da verificação anterior, evitando sobreposição. O intervalo padrão é uma hora. Com configuração indisponível, o módulo apresenta seu estado e mantém o timer externo inativo.
- [ ] Falha confirmada de credenciais da aplicação pausa a coleta externa até a configuração ser corrigida e recarregada. Expiração da autorização bancária mantém apenas a verificação horária do item para detectar a renovação, com consultas de contas e transações suspensas enquanto a autorização exigir ação.
- [ ] `encerrar` impede novas solicitações, limpa o timer, aborta os trabalhos e aguarda todas as Promises. Só então o processo libera a trava de instância e fecha o pool. O shutdown do AgenteNF e do financeiro pertence ao mesmo ciclo de encerramento do `main.ts`.
- [ ] Definir a fronteira HTTP com o seguinte registro de rotas, substituindo os quatro handlers pelos contratos de dados e sincronização definidos no Plan. Cada handler deve fazer `safeParse`, mapear o erro conhecido e devolver o DTO validado.

```typescript
export function registrarRotasFinancas(app: FastifyInstance, deps: DependenciasFinancas) {
  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('Cache-Control', 'no-store');
    return payload;
  });
  app.get('/estado', deps.estado);
  app.get('/contas', deps.contas);
  app.get('/extrato', deps.extrato);
  app.post('/sincronizacoes', deps.sincronizar);
}
```

`DependenciasFinancas` é o conjunto de handlers tipados com `RouteHandlerMethod`, criado no mesmo módulo a partir de `sql`, configuração e sincronizador. Registrar o módulo com `app.register(plugin, { prefix: '/api/financas' })`, em escopo encapsulado. O hook de cache fica nesse plugin e o hook de guarda local existente se aplica às novas rotas.

- [ ] Mapear `400 entrada_invalida`, `404 nao_encontrado`, `409 financas_nao_configuradas`, `409 extrato_atualizado` e `500 erro_interno`. O POST válido devolve `202`. Erros de importação assíncrona aparecem em `/estado`, enquanto a resposta da aquisição continua vinculada à tentativa criada.
- [ ] Ajustar o error handler global para retornar o erro sanitizado das rotas financeiras sem convertê-lo acidentalmente no erro genérico antes da resposta explícita. Usar respostas explícitas para erros de domínio conhecidos.
- [ ] No `main.ts`, criar o cliente Pluggy apenas com configuração completa. Executar `reconciliarFinancas` após a verificação RLS e antes de iniciar o sincronizador. Iniciar o job depois de `app.listen` ter sucesso. A inicialização sem finanças mantém as rotas de estado disponíveis.
- [ ] Exercitar com `app.inject` origem local, host externo, POST sem `X-Arcana`, corpo inesperado, ausência de configuração, tentativa simultânea e todos os códigos acima. Verificar `Cache-Control: no-store` inclusive nas respostas de erro financeiro.
- [ ] Testar com relógio controlado uma hora, o prazo de dez minutos, cancelamento durante uma página, reconciliação no reinício, autenticação expirada e publicação seguida de erro de limpeza. Confirmar uma única importação no banco para cliques simultâneos.

**Verificação:** `npm run test -w backend` e `npm run typecheck`. Os testes de HTTP substituem a Pluggy por fixture sintética e usam o banco descartável.

## Tarefa 11 — Cliente frontend e tela financeira

**Arquivos:** `frontend/src/financas/api.ts`, `formatacao.ts`, `Financas.tsx`, `Extrato.tsx`, `Financas.test.tsx`, `estilos.css`.

- [ ] Implementar `obterEstado(signal)`, `obterContas(signal)`, `obterExtrato(consulta, signal)` e `solicitarSincronizacao(signal)` com URLs relativas. Cada resposta é validada pelo schema compartilhado correspondente. O POST envia `Content-Type: application/json`, `X-Arcana: 1` e corpo `{}`. Definir `ErroFinancas` com `status` e `codigo` extraídos de resposta de erro validada.
- [ ] Acrescentar o formatter completo abaixo e os testes para zero, negativo, centavos e valores grandes. O formatter recebe strings já validadas.

```typescript
export function formatarBrl(valor: string): string {
  if (!/^-?\d+\.\d{2}$/.test(valor)) throw new Error('Valor monetário inválido.');
  const negativo = valor.startsWith('-');
  const texto = negativo ? valor.slice(1) : valor;
  const [inteira = '0', centavos = '00'] = texto.split('.');
  const agrupada = inteira.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negativo ? '-' : ''}R$ ${agrupada},${centavos}`;
}
```

- [ ] Criar `Financas` com estado de conta selecionada, período, cursor, estado da conexão, resultado da consulta e erro visível. O período inicial vem de `periodoPadrao` no primeiro estado recebido. O polling posterior mantém o filtro escolhido pelo usuário.
- [ ] A consulta guarda uma chave composta por conta, período, cursor e versão. Renderizar o resultado somente quando sua chave corresponder à seleção atual. O efeito cancela a requisição anterior com AbortController e só aceita resposta da geração atual.

```typescript
useEffect(() => {
  if (!contaId || !periodo) return;
  const controle = new AbortController();
  const chaveAtual = JSON.stringify({ contaId, periodo, cursor, importacaoId });
  setConsulta({ estado: 'carregando', chave: chaveAtual });
  void obterExtrato({ contaId, ...periodo, cursor }, controle.signal)
    .then(dados => {
      if (!controle.signal.aborted) {
        setConsulta({ estado: 'pronto', chave: chaveAtual, dados });
      }
    })
    .catch(erro => {
      if (controle.signal.aborted) return;
      if (erro instanceof ErroFinancas && erro.codigo === 'extrato_atualizado') {
        setCursor(null);
        void atualizarEstado();
        return;
      }
      setConsulta({ estado: 'erro', chave: chaveAtual,
        mensagem: 'Não consegui carregar o extrato. Tente novamente.' });
    });
  return () => controle.abort();
}, [contaId, periodo, cursor, importacaoId, atualizarEstado]);
```

As variáveis do efeito são o estado local descrito nesta tarefa. `atualizarEstado` é um callback estável que consulta `/estado`, substitui apenas a geração mais recente e dispara a atualização de contas quando muda `importacaoId`. `Consulta` é uma união discriminada com estados `carregando`, `pronto` e `erro`, chave em todos os casos e dados/mensagem apenas no estado correspondente. Antes da primeira seleção, usar `null`.

- [ ] O efeito de estado local agenda sua próxima leitura após a resposta, com cinco segundos durante `sincronizando` e trinta segundos em repouso. Mantém AbortController e contador de geração. Uma atualização manual invalida a consulta de estado anterior para impedir que uma resposta atrasada esconda a tentativa nova. A desmontagem cancela o request e limpa o timer.
- [ ] O botão de sincronização usa um ref atualizado sincronicamente para impedir envio duplicado antes do render e um estado visível para desabilitar o botão. Após receber `202`, atualizar o estado imediatamente. O backend continua responsável pela idempotência. A operação mostra sua evolução por `/estado`.
- [ ] Criar `Extrato` com props `{ dados: ExtratoResposta, carregando: boolean, aoProximaPagina: (cursor: string) => void, aoPrimeiraPagina: () => void }`. A tabela tem cabeçalhos Data, Descrição, Movimento, Situação e Valor. O movimento apresenta Entrada ou Saída e o estado apresenta Efetivado ou Pendente. Valores vêm de `formatarBrl` e datas de calendário são exibidas sem conversão adicional de fuso.
- [ ] Implementar o formulário com `select` de conta e inputs de data rotulados. Aplicar o filtro pelo evento de submit e reiniciar o cursor quando conta ou período mudar. Mostrar saldo com data de coleta, totais do período, cobertura, erro, vazio e primeira importação conforme seus estados. A conta sem movimentos mantém seu saldo, e a ausência de conta ainda importada não é apresentada como saldo zero.
- [ ] Adicionar CSS ao arquivo existente para grade de filtros, resumo e tabela responsiva. Usar `overflow-x: auto` no contêiner da tabela, foco visível e `aria-live="polite"` no estado. Preservar a tipografia existente. A página renderiza até cinquenta movimentos por vez.
- [ ] Nos testes React, usar `vi.mock('./api')` com respostas dos schemas da tarefa 6 e Promises controláveis. Exigir os comportamentos da tabela abaixo.

| Cenário | Asserção observável |
|---|---|
| Saldo disponível zero | Exibe `R$ 0,00` e data de coleta. |
| Sem configuração | Exibe orientação de conexão e ação de sincronização indisponível. |
| Conta sem movimentos | Mantém saldo e informa ausência de movimentos no período. |
| Requisição A lenta, seguida de B | A resposta de A não altera o extrato selecionado em B. |
| Troca de conta | O saldo da conta anterior desaparece antes de apresentar o resultado novo. |
| Clique duplo | Uma chamada POST e botão desabilitado durante o envio. |
| Cursor antigo | Recarrega estado, contas e primeira página após `extrato_atualizado`. |
| Atualização automática | Filtros escolhidos continuam selecionados. |
| Saída da tela | Sinais abortados e ausência de novos polls. |
| Autorização expirada com histórico | Mostra os últimos dados com aviso e data. |

- [ ] Executar `npm run test -w frontend`, `npm run typecheck` e `npm run build -w frontend`. A resposta sintética deve ser validada pelo mesmo schema usado no cliente, para evitar mocks com formatos diferentes do contrato real.

## Tarefa 12 — Navegação e conversa do AgenteNF

**Arquivos:** `frontend/src/App.tsx`, `App.test.tsx`, `estilos.css`.

- [ ] Usar `#/agentenf` e `#/financas` como endereços locais. A navegação é de links nativos e observa `hashchange`. O estado de conversa fica no componente `Chat`, mantido montado no contêiner oculto.
- [ ] Implementar o corpo de navegação abaixo. A escuta tem cleanup, e a tela financeira é desmontada ao sair para interromper suas consultas.

```tsx
import { useEffect, useState } from 'react';
import { Chat } from './chat/Chat';
import { Financas } from './financas/Financas';

export function App() {
  const [tela, setTela] = useState(() => window.location.hash);
  useEffect(() => {
    const atualizar = () => setTela(window.location.hash);
    window.addEventListener('hashchange', atualizar);
    return () => window.removeEventListener('hashchange', atualizar);
  }, []);
  const emFinancas = tela === '#/financas';
  return <>
    <nav className="navegacao" aria-label="Arcana">
      <a href="#/agentenf" aria-current={!emFinancas ? 'page' : undefined}>AgenteNF</a>
      <a href="#/financas" aria-current={emFinancas ? 'page' : undefined}>Finanças</a>
    </nav>
    <div hidden={emFinancas}><Chat /></div>
    {emFinancas && <Financas />}
  </>;
}
```

- [ ] Testar o componente real do chat com `listarPesquisas` substituído por retorno vazio. Digitar uma mensagem, abrir Finanças e voltar, e exigir o texto ainda presente. Simular uma resposta de envio em andamento durante a alternância e exigir a resposta ao retornar. Usar envios sintéticos, sem chamadas de IA.
- [ ] Verificar links por teclado, histórico do navegador, `aria-current`, foco e invisibilidade do chat para tecnologias assistivas quando o contêiner estiver oculto. Carregar diretamente `https://localhost:3050/#/financas`.
- [ ] Executar a suíte frontend, typecheck e build. A seleção de navegação pertence a `App`, e os estados financeiros pertencem a `Financas`.

## Tarefa 13 — Verificação integrada e documentação operacional

**Arquivos:** testes existentes nesta funcionalidade, `CLAUDE.md`, exemplos de ambiente, scripts raiz e manifests.

- [ ] Completar a fixture antiga de regressão com os métodos reais `criarPesquisa`, `fecharLote`, `cancelarPesquisa`, `reconciliar`, `iniciarChamada`, `ligarChamada`, `consumoDaPesquisa` e `linhasDoCsv`. Usar inputs validados pelos schemas existentes. As funções são importadas dos arquivos atuais e mantêm suas assinaturas.
- [ ] Executar o conjunto abaixo em ambiente descartável já provisionado. Registrar resultados no relatório da implementação dentro da pasta do projeto, com somente contagens e estados.

```powershell
npm run test:db:up
npm run test -w backend
npm run test -w frontend
npm run typecheck
npm run build -w frontend
git diff --check
```

- [ ] Confirmar que `npm run dev` prepara HTTPS, executa o migrador em processo próprio e inicia os serviços com credencial restrita. Fazer essa verificação com configuração de teste controlada, preservando os arquivos pessoais. O backend deve rejeitar URL de superusuário antes de reconciliar dados ou iniciar pesquisa.
- [ ] Abrir o frontend em HTTPS e executar o roteiro de tela com fixtures de dados. Fazer troca rápida de conta/período, alternância com chat, teclado, rede lenta, CPU 4× e movimento reduzido. Registrar o comportamento observado, especialmente coerência entre conta, saldo, totais e versão. Corrigir falhas encontradas antes do corte pessoal.
- [ ] Documentar em `CLAUDE.md` o provisionamento explícito, os três ambientes privados, a separação dos papéis, os comandos de teste, o vínculo Meu Pluggy e a renovação da autorização. Documentar o comportamento de primeira coleta, polling horário, dados desatualizados e recuperação de tentativas interrompidas.
- [ ] Adicionar instruções do teste de backup e restauração, com o projeto Docker descartável e caminhos dentro de `.local/`. Exemplos de configuração versionados usam variáveis vazias. Atualizar o mapa da funcionalidade e os links para a Spec e o Plan, sem incluir dados bancários.
- [ ] Revisar cada linha de `git diff` e os novos arquivos. Exigir preservação das mudanças HTTPS anteriores, ausência de credenciais, consistência do lockfile e cobertura dos critérios da matriz abaixo.

**Saída da etapa:** validações executadas com sucesso e roteiro operacional revisável. Se a execução futura usar nossos agentes por autorização própria, os achados de implementação voltam ao implementador e os de planejamento atualizam Spec/Plan antes do avanço.

## Tarefa 14 — Corte do banco pessoal e leitura real pelo MeuPluggy

**Pré-condição:** implementação das etapas A–D verificada na etapa E e pedido explícito de execução já concedido. Esta tarefa descreve o procedimento futuro.

- [ ] Confirmar o banco pessoal e a instância Docker por `docker compose ps`. Consultar somente contagens de pesquisas `executando` e chamadas `iniciada`. Esperar as operações de trabalho terminarem e encerrar o controlador de desenvolvimento. Confirmar liberação das portas e da trava `491874` antes do provisionamento.
- [ ] Gerar backup completo do banco e dos papéis em `.local/backups/` usando stream binário, sem redirecionamento textual do PowerShell. O núcleo do script de backup é o seguinte.

```javascript
import { mkdirSync, openSync, closeSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

mkdirSync('.local/backups', { recursive: true });
const marca = new Date().toISOString().replace(/[:.]/g, '-');
for (const [sufixo, comando] of [
  ['banco.dump', ['pg_dump', '-U', 'arcana', '-d', 'arcana', '-Fc']],
  ['papeis.sql', ['pg_dumpall', '-U', 'arcana', '--roles-only']],
]) {
  const caminho = join('.local/backups', `${marca}-${sufixo}`);
  const arquivo = openSync(caminho, 'wx');
  try {
    const resultado = spawnSync('docker',
      ['compose', 'exec', '-T', 'postgres', ...comando],
      { stdio: ['ignore', arquivo, 'inherit'] });
    if (resultado.error || resultado.status !== 0) throw new Error('Backup não concluído.');
  } finally {
    closeSync(arquivo);
  }
}
```

Executar esse trecho a partir da raiz do projeto, em um script local da implementação. Guardar também os arquivos privados de configuração na mesma pasta protegida. O dump de papéis contém material sensível e permanece apenas no diretório privado do projeto. A implementação gera o script local e valida seus caminhos antes de executar.

- [ ] Restaurar o dump num banco com nome aleatório na instância descartável da porta 55435. A entrada de `pg_restore` recebe o arquivo como stream binário ou por cópia explícita ao container de testes. Criar o banco de restauração com proprietário `arcana_migrador` e usar `pg_restore --no-owner --role=arcana_migrador`. A conexão administrativa de teste permite a execução desse papel. Conferir contagens das seis tabelas e os relacionamentos. O banco de restauração fica isolado das fixtures sintéticas e seus dados não aparecem nos relatórios.
- [ ] Com backup validado, executar `npm run db:prepare` com o ambiente administrativo local. Conferir que o script configurou URLs privadas de runtime e migração. Executar `npm run db:migrate`. Conferir as duas migrações novas no histórico e os atributos de `arcana_app`.
- [ ] Consultar os dados antigos com `arcana_app`, conferir contagens e CSV de uma pesquisa anterior e exigir as dez tabelas protegidas. O guard de startup precisa passar com esse papel. Iniciar `npm run dev` e verificar o AgenteNF e a tela financeira em HTTPS.
- [ ] Conectar a instituição no Meu Pluggy (Nubank em 14/11/2026; Inter quando o conector voltar), concluir a autorização no banco e, no Dashboard, autorizar a aplicação pelo conector MeuPluggy. Guardar o `itemId` da aplicação e configurar as três variáveis Pluggy somente no ambiente privado. Confirmar pelo Meu Pluggy que a conexão escolhida é a conta da instituição desejada, pois o nome do conector proxy identifica MeuPluggy.
- [ ] Reiniciar a aplicação e executar “Buscar dados disponíveis”. Comparar saldo, identificação mascarada e uma pequena amostra de lançamentos com a mesma coleta no Meu Pluggy. A comparação com o aplicativo do banco considera o horário da coleta diária e a cobertura exposta pela Pluggy. Lançamentos ausentes na Pluggy são registrados como limitação da fonte, não como falha da coleta. Registrar apenas se os valores corresponderam e as datas verificadas.
- [ ] Acionar duas solicitações manuais simultâneas e confirmar uma tentativa compartilhada. Desconectar a rede durante uma nova coleta e comprovar permanência do último saldo e extrato válidos com o aviso de atualização. Recuperar a conexão e conferir nova tentativa bem-sucedida.
- [ ] Pendência (Inter): quando a Pluggy reabilitar o conector do Inter, vincular o Inter no Meu Pluggy e repetir os passos de configuração e comparação acima. Um novo `itemId` segue o fluxo de reconexão da Spec §5.3: é validado antes da ativação, e a versão anterior fica preservada. Esta pendência não bloqueia as condições de conclusão.
- [ ] Se houver falha no corte de RLS, encerrar o processo novo e usar o backup validado para recuperar banco, papéis, configurações e a versão de código compatível capturada na tarefa 1. Comparar os arquivos antes da recuperação e preservar alterações alheias posteriores. A restauração administrativa é limitada ao alvo pessoal verificado e segue o roteiro previamente ensaiado no banco descartável. O retorno do serviço exige typecheck, verificações do banco e consulta ao legado.
- [ ] Encerrar o PostgreSQL de testes pelo comando `npm run test:db:down` quando não houver verificação em andamento. Preservar as evidências e o backup privado conforme a continuidade da implementação.

## Matriz de cobertura e aceite final

| Critério da Spec | Tarefas e evidência esperada |
|---|---|
| Saldo e extrato de conta BRL do item MeuPluggy, com data de coleta | 6, 9, 11 e 14. DTO validado, tela e comparação real (Nubank em 14/11/2026; Inter pendente). |
| Mesma versão para saldo, totais e transações | 5, 8 e 9. Publicação atômica e REPEATABLE READ. |
| Totais decimais e pendências | 6 e 9. Testes de valores, sinais e estados. |
| Todas as páginas e ausência de duplicatas | 7 e 8. Coleta de 501 registros e versões completas. |
| Falha intermediária preserva último dado | 8, 10 e 14. Falha de página e perda de rede. |
| Verificação horária e ação manual | 10 e 11. Relógio controlado e POST concorrente. |
| Autorização e configuração indisponíveis | 6, 7, 10 e 11. Estados de UI e erros de domínio. |
| Runtime restrito | 2 e 4. Conexão real e catálogo de atributos. |
| RLS e FORCE nas dez tabelas | 3, 4 e 5. Catálogo e operações com dois papéis. |
| Integridade e preservação do legado | 3 e 13. FKs, unicidades, lotes, custos e CSV. |
| Segregação das credenciais | 2, 4 e 13. Processos e arquivos privados distintos. |
| Recuperação do corte | 13 e 14. Backup binário e restauração ensaiada. |
| Navegação e acessibilidade | 11, 12 e 13. Testes React e roteiro de teclado. |

## Condições de conclusão da implementação

- [x] As validações da tarefa 13 passaram e seus resultados estão registrados na pasta do projeto.
- [x] RLS foi exercitado com credenciais restritas e o legado foi conferido após a migração.
- [x] O vínculo real pelo conector MeuPluggy foi configurado e o saldo e o extrato de uma conta bancária em BRL foram comparados à coleta correspondente no Meu Pluggy. Instituição desta validação: Nubank. A comparação com o Inter é a pendência da Tarefa 14 e não faz parte desta condição.
- [x] Todos os achados que bloqueiam a entrega foram corrigidos e verificados novamente.
- [x] A entrega descreve as datas de coleta, a cobertura de histórico e qualquer limitação observada, com as evidências de execução.

## Estado desta entrega de planejamento

Plano elaborado em 13/11/2026 a partir da Spec aprovada. Implementação autorizada na mesma data, com executor e revisor independentes. Branch `feat/financas-pluggy-rls`, base de 46 arquivos preservada em `.local/backups/codigo-antes-financas.json` e Node atualizado de 24.11.0 para 26.13.1. A etapa A foi aprovada pelo Revisor independente em 13/11/2026 após 16 testes backend, typecheck, build e correção de associação privilegiada de papéis. A etapa B (tarefas 5–7) foi aprovada pelo Revisor independente após 35 testes backend, typecheck, build e verificações próprias de redirecionamento e duplicatas. A etapa C (tarefas 8–10) foi aprovada pelo Revisor independente após 59 testes backend, typecheck, build e reproduções próprias de prazo, pool, retenção e leitura consistente. A etapa D (tarefas 11–12) foi aprovada pelo Revisor independente em 14/11/2026 após 41 testes frontend, 59 testes backend, typecheck, build, reproduções próprias de falha transitória, respostas fora de ordem, foco e mutações dos testes de clique duplo e geração do estado. A etapa E (tarefas 13–14) está em execução; em 14/11/2026 Pedro confirmou a execução da tarefa 14 sobre o banco pessoal. Como o conector do Inter está temporariamente desabilitado pela Pluggy, Pedro decidiu validar a leitura real com o item do Nubank já configurado no ambiente privado; a comparação com o Inter fica pendente até o conector voltar. As etapas da tarefa 14 que tocam o banco pessoal ou chamam a Pluggy real são executadas pela sessão principal. A tarefa 14 foi concluída em 14/11/2026: corte de RLS no banco pessoal, leitura real pelo MeuPluggy (Nubank) e verificação final de Pedro na tela ("tudo funcionando corretamente"). A revisão final integrada aprovou o código; o achado de Planejamento foi resolvido com a atualização da Spec e deste Plan. Pendência: repetir a validação com o Inter quando a Pluggy reabilitar o conector. Credenciais pessoais ficam apenas em `backend/.env` ignorado pelo Git; o item temporário do Nubank foi autenticado e sua conta BRL com saldo foi lida via API, sem registrar valores. Evidências técnicas ficam em `.local/implementacao-financas.md` no projeto.




