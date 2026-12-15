# Conta Passos - Publicação v2 e Migração dos Dados - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Regras deste projeto que prevalecem sobre a skill:** não há passos de commit nem de staging (Pedro commita). Nada roda em produção: os comandos `:production` aparecem só no Roteiro do Pedro (fim do documento). Ignorar o "GSD Workflow Enforcement" do CLAUDE.md do projeto. Nunca usar `prisma db push`.

**Spec aprovada (10/12/2026):** `Ferramentas de desenvolvimento\Specs e Planos\Conta Passos - Publicação v2 e Migração dos Dados - Spec.md`. As referências "Spec D-Px", "Spec 6.x", "critério n" apontam para ela.

**Goal:** publicar a v2 na main com todas as inscrições existentes encaixadas no banco novo: a meia da RUN SUS vira legada D11 dentro da conversão, o hash das legadas para de acusar falsas alterações, a meia do regime antigo ganha marca explícita, legadas não voltam a ocupar vaga, o rótulo de kits antigos passa a ser por id, e dois scripts somente leitura (pré-checagem e verificador) rodam contra produção.

**Architecture:** as correções de dados ficam nas próprias migrations `20261210100000` (expand) e `20261210101000` (converter), que ainda não rodaram em produção, para serem atômicas com a conversão. As regras de runtime ficam nos pontos únicos que já existem (serviço de kit/modalidade, rota de confirmar, serviço de pagamento tardio, `tipo-inscricao.ts`). As migrations são testadas por um harness que cria bancos descartáveis no estado da main e aplica as migrations reais com o CLI do Prisma.

**Tech Stack:** Fastify + TypeScript + Prisma 5.22 + PostgreSQL 17 (Neon em produção), Vitest (unitário e integração em Docker), Next.js 14 no frontend.

---

## Convenções de execução (valem para todas as tarefas)

Diretório: `C:\Users\pedro\Documents\GitHub\ContaPassos`. Os `npm run` do backend rodam em `BackEnd/`; os `docker compose` de teste já estão encapsulados nos scripts.

- **Unitário (backend):** `cd BackEnd && npx vitest run <arquivo>`.
- **Integração, um arquivo** (no container, com `TEST_DATABASE_URL` e `TEST_OWNER_DATABASE_URL`):
  ```bash
  cd BackEnd && docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test \
    npx vitest run --config vitest.integration.config.ts <arquivo>
  ```
  Chamado abaixo de **INTEGRACAO `<arquivo>`**. Pré-requisito: `npm run test:docker:up` (uma vez por sessão).
- **Integração, suíte inteira:** `cd BackEnd && npm run test:docker:integration`.
- **Recriar o banco de testes** (é tmpfs; obrigatório depois de alterar migration já aplicada, ver Tarefa 5): `cd BackEnd && npm run test:docker:down && npm run test:docker:up && npm run test:docker:migrate`.
- **Typecheck:** `cd BackEnd && npx tsc --noEmit`; `cd frontEnd && npx tsc --noEmit && npm run lint`.
- Testes de integração que dependem do harness usam `harnessSuite` (pula sem `TEST_OWNER_DATABASE_URL`). Fora do Docker eles aparecem como *skipped*: isso não conta como aprovação.
- Se uma migration **fora das que a tarefa altera** falhar sobre uma semente do harness, ajuste a semente para espelhar produção (por exemplo, preencher `eventos.limite_vendas`). Nunca altere outra migration para acomodar a semente.

## Etapas (ciclo Implementador → Revisor)

### Retomada em 11/12/2026

- E1 (tarefas 1–4) aprovada pelo Revisor em 11/12: após corrigir o falso positivo da contração, rerun independente com 53/53 testes Docker em 29,34 s, contração efetivamente executada e backend typecheck 0. O harness exige o alvo solicitado; sem a pasta gitignorada, somente o caso da contração fica explicitamente pulado.
- E2, diagnóstico executado: `db:migrate:status` → 0, `Database schema is up to date!`; `db:deploy` → 0, `No pending migrations to apply.`; coluna `meia_regime_antigo` → 0. Nenhum aviso de checksum foi emitido, embora os checksums gravados das duas migrations sejam diferentes dos arquivos atuais. O deploy não reaplica a alteração; a recriação continua necessária.
- E2, cópia da main local: kit/evento/inscrições da RUN SUS → `1|1|0`. Após a pergunta específica sobre a remoção somente na cópia local, Pedro respondeu "continue" em 11/12; execução retomada com remoção limitada à cópia restaurada da v2 (porta 55433), preservando a main local e produção. Revalidar zero inscrições/pedidos/vínculos financeiros antes da exclusão. Não alterar as guardas da migration.
- Baseline frontend antes das alterações desta retomada: typecheck passou; lint global já falhava com 34 erros e 45 avisos. Aceite exige ausência de erros novos nos arquivos desta funcionalidade; preservar as mudanças paralelas de interface e autenticação.

**Adendo técnico do Arquiteto, confirmado em 11/12:**

- Nos deploys isolados da Fase 1 (E2 e E8), copiar `schema.prisma`, `migration_lock.toml` e somente as pastas de migration com prefixo de 14 dígitos até `20261214102000`. Usar `--schema` dessa cópia também no status e conferir o alvo e os dez nomes pendentes antes de aplicar. Para a Fase 2 do ensaio, acrescentar exatamente `20261218100000_tipos_inscricao_contract` a uma segunda cópia. Não mover nem alterar as pastas originais.
- O checkout agora contém seis migrations posteriores (exclusão de conta, avatar e novidades). Elas ficam fora do ensaio isolado de 10 + 1. Depois de registrar as evidências da Fase 1 na E2, devolver a compatibilidade ao runtime local com uma terceira cópia que inclua essas migrations e exclua a contração; verificar as seis pendências antes do deploy. A suíte Docker geral continua usando as migrations atuais do checkout.
- Validação suplementar da E8, aprovada tecnicamente pelo Arquiteto: clonar `ensaio_antes` em `ensaio_runtime`, aplicar o conjunto de 16 migrations sem a contração, verificar os nomes aplicados, verificador 0 e leituras Prisma de `Usuario` e `Sessao` com a role da aplicação (sem `select`, sem imprimir dados). Depois, acrescentar a contração como única pendência e repetir as verificações (16 + 1). Essa validação é local, preserva o ensaio oficial de 10 + 1 e não equivale à homologação das funcionalidades posteriores nem ao login/refresh do artefato implantado.
- Na E8, critério 6, medir a mutação de `tipo_preco_kit` na mesma transação que suspende os gatilhos de usuário e remove temporariamente o CHECK `inscricoes_tipo_obrigatorio_fora_legado`, comparando o hash com `BASE_LEGADA`, e terminar com `ROLLBACK`, como no harness. Um CLI em outra conexão não enxerga essa mutação não confirmada.
- Incluir `.gitignore` no mapa da E6 e liberar `!BackEnd/src/scripts/publicacao/`; esses scripts estavam abrangidos pela regra que ignora scripts pontuais. Conferir com `git check-ignore` e `git status`, sem staging.
- E8, critério 11: a RN10 de terceiros sem conta já aprovada mudou o filtro de "minhas inscrições" além da exibição. Comparar três conjuntos na mesma amostra: main/antes, v2/antes e v2/depois. Nenhum id de main/antes pode desaparecer; v2/antes deve ser igual a v2/depois. Toda adição à main deve corresponder à RN10 (pedido do próprio comprador, sem transferência, fora de RESERVA_EXPIRADA, participante sem conta ou status antes excluído), preservando as exclusões de carrinho. Esta é adaptação explícita do critério literal; a evidência é SQL, não execução dos endpoints.


| Etapa | Tarefas | Risco | Comandos de aceite da etapa |
|---|---|---|---|
| E1 Migrations e harness | 1 a 4 | Alto (migração irreversível em produção) | INTEGRACAO `src/modules/tipos-inscricao/__tests__/migracao-fase1.integration.test.ts`; INTEGRACAO `src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts`; `npx tsc --noEmit` |
| E2 Bancos locais | 5 | Médio | comandos da Tarefa 5 |
| E3 G3 serviço e frontend | 6, 7 | Médio | INTEGRACAO `src/modules/tipos-inscricao/__tests__/meia-regime-antigo.integration.test.ts`; unitário `src/services/__tests__/inscricao-kit-modalidade.service.test.ts`; typecheck do frontend |
| E4 Reativação de legada | 8, 9 | Alto (dinheiro) | INTEGRACAO `src/modules/inscricoes/__tests__/confirmar-legada.integration.test.ts`; INTEGRACAO `src/modules/tipos-inscricao/__tests__/pagamento-tardio-legada.integration.test.ts` |
| E5 Rótulo por id | 10 | Baixo | unitário `src/modules/tipos-inscricao/__tests__/tipo-inscricao.test.ts`; INTEGRACAO `src/modules/inscricoes/__tests__/listagem-tipo.integration.test.ts`; `npx tsc --noEmit` |
| E6 Scripts | 11 a 13 | Alto (rodam em produção) | INTEGRACAO `src/scripts/publicacao/__tests__/pre-publicacao.integration.test.ts`; INTEGRACAO `src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts`; unitário `src/scripts/publicacao/__tests__/isolamento.test.ts` |
| E7 Regressão | 14 | - | suíte inteira + typecheck |
| E8 Ensaio de aceite | 15 | Alto | **executado pela sessão principal**, não pelo Implementador |

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `BackEnd/prisma/migrations/20261210100000_tipos_inscricao_expand/migration.sql` | Modificar | Coluna `meia_regime_antigo`; ramo 3 do `a0_` grava a coluna; `impedir_itens_economica` recusa meia do regime antigo |
| `BackEnd/prisma/migrations/20261210101000_tipos_inscricao_converter/migration.sql` | Modificar | Ajuste da RUN SUS (função temporária entre marcadores); hash novo; flag no passo 1 |
| `BackEnd/prisma/schema.prisma` | Modificar | `Inscricao.meiaRegimeAntigo` |
| `BackEnd/src/modules/tipos-inscricao/__tests__/migracao-harness.ts` | Criar | Bancos descartáveis (criar, clonar de template, apagar) e `prisma migrate deploy` até uma migration |
| `BackEnd/src/modules/tipos-inscricao/__tests__/migracao-sementes.ts` | Criar | Sementes SQL no estado da main (RUN SUS, evento aberto) e as mutações que devem abortar o ajuste |
| `BackEnd/src/modules/tipos-inscricao/__tests__/migracao-fase1.integration.test.ts` | Criar | Ajuste da RUN SUS, atomicidade, hash, `meia_regime_antigo` na conversão, ramo 3, contração |
| `BackEnd/src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts` | Modificar | Teste do hash alinhado à lista explícita; soma de cotas PULADA |
| `BackEnd/src/services/inscricao-kit-modalidade.service.ts` | Modificar | 409 `MEIA_REGIME_ANTIGO_SEM_ITENS` |
| `BackEnd/src/services/__tests__/inscricao-kit-modalidade.service.test.ts` | Modificar | Casos unitários da regra |
| `BackEnd/src/modules/tipos-inscricao/__tests__/meia-regime-antigo.integration.test.ts` | Criar | Serviço + gatilho no banco de testes |
| `frontEnd/src/app/admin/eventos/[id]/inscritos/_components/ModalEditarKit.tsx` | Modificar | Só modalidade para meia do regime antigo sem itens |
| `BackEnd/src/modules/inscricoes/inscricoes.routes.ts` | Modificar | Guarda D-P8 em `PUT /:id/confirmar`; filtro `LEGADO_KIT` por id |
| `BackEnd/src/modules/inscricoes/__tests__/confirmar-legada.integration.test.ts` | Criar | D-P8 |
| `BackEnd/src/services/payment-confirmation.service.ts` | Modificar | D-P10 |
| `BackEnd/src/modules/tipos-inscricao/__tests__/pagamento-tardio-legada.integration.test.ts` | Criar | D-P10 |
| `BackEnd/src/modules/tipos-inscricao/tipo-inscricao.ts` | Modificar | D-P9: listas de ids, `tipoExibicao` por `kitId`, filtros por id |
| `BackEnd/src/services/admin-metrics.service.ts` | Modificar | `classificarTipoInscricaoPrestacao` passa `kitId` |
| `BackEnd/src/services/__tests__/admin-metrics.service.test.ts` | Modificar | Prestação usa os ids históricos, sem classificação pelo nome |
| `BackEnd/src/modules/eventos/prestacao-de-contas.routes.ts` | Modificar | Ajustar consumidor do seletor que passou a fornecer `kitId` |
| `BackEnd/src/services/resumo-pedido.service.ts` | Modificar | Selecionar `kit.nome` explicitamente quando necessário no resumo |
| `BackEnd/src/services/inscricoes-cache.service.ts` | Modificar | Adendo E5: namespaces de payload v7, preservando a versão compartilhada de invalidação |
| `BackEnd/src/modules/colaboradores-pdv/colaboradores-pdv.routes.ts` | Modificar | Preservar `kit.nome` no JSON do PDV com seleção explícita |
| `BackEnd/src/modules/colaboradores-pdv/__tests__/pdv-itens-kit.integration.test.ts` | Modificar | Regressão do contrato `kit.nome` no PDV |
| `BackEnd/src/modules/tipos-inscricao/__tests__/tipo-inscricao.test.ts` | Modificar | Casos por id |
| `BackEnd/src/modules/inscricoes/__tests__/listagem-tipo.integration.test.ts` | Modificar | Casos por id; renomear não muda; "Idoso" fora da lista é Inteira |
| `BackEnd/src/scripts/publicacao/transacao-leitura.ts` | Criar | Transação RepeatableRead + READ ONLY + statement_timeout (usada pelos dois scripts) |
| `BackEnd/src/scripts/publicacao/pre-publicacao.verificacoes.ts` | Criar | P0 a P9, puras (recebem `tx`) |
| `BackEnd/src/scripts/publicacao/pre-publicacao.ts` | Criar | CLI: URL, transação, impressão só de ids e contagens, código de saída |
| `BackEnd/src/scripts/tipos-inscricao/verificar-conversao.ts` | Reescrever | Padrão de produção (sem `src/config`) |
| `BackEnd/src/scripts/tipos-inscricao/verificacoes.ts` | Modificar | Soma de cotas PULADA para kit editado depois da base |
| `BackEnd/src/scripts/publicacao/__tests__/pre-publicacao.integration.test.ts` | Criar | P0 a P9, códigos de saída, READ ONLY, sem dados pessoais, concordância P8 × migration |
| `BackEnd/src/scripts/publicacao/__tests__/isolamento.test.ts` | Criar | Nenhum dos scripts importa `src/config` |
| `BackEnd/package.json` | Modificar | `db:verificar-tipos:production`, `db:pre-publicacao`, `db:pre-publicacao:production` |
| `.gitignore` | Modificar | Adendo E6: permitir os scripts e testes de `BackEnd/src/scripts/publicacao/` |

**Desvio declarado da Spec 8:** a Spec fala em recriar as funções da migration "pelos marcadores" (padrão de `20261210102000`). O Plan testa a **migration real**, aplicada pelo `prisma migrate deploy` num banco descartável no estado da main. É mais forte (cobre ordem, gatilhos ativos, atomicidade do arquivo) e o padrão citado não é usado por nenhum teste hoje. Os marcadores BEGIN/END continuam no SQL como documentação.

---

## E1. Migrations e harness

### Tarefa 1: Harness de migração e sementes

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/__tests__/migracao-harness.ts`
- Create: `BackEnd/src/modules/tipos-inscricao/__tests__/migracao-sementes.ts`
- Create: `BackEnd/src/modules/tipos-inscricao/__tests__/migracao-fase1.integration.test.ts`

Fatos que o harness usa: o container `integration-test` já expõe `TEST_OWNER_DATABASE_URL` (role `contapassos_owner`, CREATEDB, BYPASSRLS, `docker-compose.yml:190-191`); a imagem faz `COPY prisma` e tem o CLI em `node_modules/prisma/build/index.js`; a role `contapassos_app` é do cluster (criada por `20261114120000`), então serve a bancos novos. Os ids são `@default(cuid())` (lado da aplicação): todo INSERT em SQL informa `id`.

- [x] **Passo 1: criar o harness**

```ts
// BackEnd/src/modules/tipos-inscricao/__tests__/migracao-harness.ts
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { describe } from 'vitest';

// Bancos descartáveis no mesmo cluster do banco de testes, criados pelo owner (CREATEDB). As migrations reais são
// aplicadas pelo CLI do Prisma numa cópia da pasta prisma com só as migrations até `ate` (timestamp de 14 dígitos).
const OWNER_URL = process.env.TEST_OWNER_DATABASE_URL;
export const harnessSuite = OWNER_URL ? describe : describe.skip;

export const MAIN = '20261203103000';
export const EXPAND = '20261210100000';
export const FASE_1 = '20261214102000';
export const CONTRACAO = '20261218100000';

const PRISMA_DIR = resolve(process.cwd(), 'prisma');
const PRISMA_CLI = resolve(process.cwd(), 'node_modules/prisma/build/index.js');
const NOME_SEGURO = /^cp_mig_[a-z0-9_]+$/;

export function urlDoBanco(nome: string): string {
  const url = new URL(OWNER_URL!);
  url.pathname = `/${nome}`;
  return url.toString();
}

function nomeSeguro(nome: string): string {
  if (!NOME_SEGURO.test(nome)) throw new Error(`nome de banco inesperado: ${nome}`);
  return nome;
}

async function comAdmin<T>(fn: (db: PrismaClient) => Promise<T>): Promise<T> {
  const db = new PrismaClient({ datasourceUrl: OWNER_URL!, log: [] });
  try { return await fn(db); } finally { await db.$disconnect(); }
}

/** Banco vazio, ou cópia de `template` (o template não pode ter conexões abertas). */
export async function criarBanco(template?: string): Promise<string> {
  const nome = `cp_mig_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  await comAdmin((db) => db.$executeRawUnsafe(
    template ? `CREATE DATABASE "${nome}" TEMPLATE "${nomeSeguro(template)}"` : `CREATE DATABASE "${nome}"`,
  ));
  return nome;
}

export async function apagarBanco(nome: string): Promise<void> {
  await comAdmin((db) => db.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${nomeSeguro(nome)}" WITH (FORCE)`));
}

export function conectar(nome: string): PrismaClient {
  return new PrismaClient({ datasourceUrl: urlDoBanco(nome), log: [] });
}

export type ResultadoMigrate = { ok: true; saida: string } | { ok: false; saida: string };

/** `prisma migrate deploy` com as migrations até `ate` (inclusive). Falha da migration volta como `ok: false` com a saída. */
export function aplicarMigrationsAte(nome: string, ate: string): ResultadoMigrate {
  const pasta = mkdtempSync(join(tmpdir(), 'cp-mig-'));
  try {
    mkdirSync(join(pasta, 'migrations'), { recursive: true });
    cpSync(join(PRISMA_DIR, 'schema.prisma'), join(pasta, 'schema.prisma'));
    cpSync(join(PRISMA_DIR, 'migrations', 'migration_lock.toml'), join(pasta, 'migrations', 'migration_lock.toml'));
    for (const dir of readdirSync(join(PRISMA_DIR, 'migrations'))) {
      if (/^\d{14}_/.test(dir) && dir.slice(0, 14) <= ate) {
        cpSync(join(PRISMA_DIR, 'migrations', dir), join(pasta, 'migrations', dir), { recursive: true });
      }
    }
    const url = urlDoBanco(nomeSeguro(nome));
    const saida = execFileSync(process.execPath, [PRISMA_CLI, 'migrate', 'deploy', '--schema', join(pasta, 'schema.prisma')], {
      env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url }, encoding: 'utf8', stdio: 'pipe',
    });
    return { ok: true, saida };
  } catch (erro) {
    const e = erro as { stdout?: string; stderr?: string; message: string };
    return { ok: false, saida: `${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message}` };
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

/** Um comando por chamada (o PrismaClient da v2 não conhece as colunas antigas, então tudo é SQL). */
export async function executar(db: PrismaClient, comandos: string[]): Promise<void> {
  for (const sql of comandos) await db.$executeRawUnsafe(sql);
}

/** Executa com os gatilhos de usuário de `inscricoes` desligados: semear e mutar fixtures sem depender das regras da main. */
export async function semGatilhosDeInscricao(db: PrismaClient, comandos: string[]): Promise<void> {
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('ALTER TABLE "inscricoes" DISABLE TRIGGER USER');
    for (const sql of comandos) await tx.$executeRawUnsafe(sql);
    await tx.$executeRawUnsafe('ALTER TABLE "inscricoes" ENABLE TRIGGER USER');
  });
}
```

- [x] **Passo 2: criar as sementes**

```ts
// BackEnd/src/modules/tipos-inscricao/__tests__/migracao-sementes.ts
import type { PrismaClient } from '@prisma/client';
import { executar, semGatilhosDeInscricao } from './migracao-harness.js';

// Ids reais de produção (Spec 6.1). A migration chama o ajuste com estes mesmos valores.
export const KIT_RUN_SUS = 'cmolz7bcs0001a5x6rlmp79ji';
export const EVENTO_RUN_SUS = 'cmokb4muq000cq2ksl2e9f3ee';
export const EVENTO_ABERTO = 'h-evt-aberto';
export const KIT_GERAL = 'h-kit-geral';
export const KIT_ATLETA_IDOSO_OUTRO = 'h-kit-atleta-idoso';
export const ADMIN = 'h-admin';

const evento = (id: string, status: string) => `INSERT INTO "eventos" ("id","titulo","slug","descricao","data_evento","local_nome",
  "endereco","cidade","estado","regulamento","criado_por_id","atualizado_em","status","possui_kit")
  VALUES ('${id}','Evento ${id}','slug-${id}','x', now() - interval '90 days','x','x','Brasilia','DF','x','${ADMIN}', now(),'${status}', TRUE)`;
const categoria = (id: string, eventoId: string) =>
  `INSERT INTO "categorias" ("id","evento_id","nome","distancia") VALUES ('${id}','${eventoId}','5 km','5km')`;
const inscricao = (id: string, eventoId: string, categoriaId: string, kitId: string, campos: { status: string; tipoPrecoKit: string; categoriaEspecial: string | null; valor: number; cpf: string }) =>
  `INSERT INTO "inscricoes" ("id","evento_id","categoria_id","kit_id","nome_atleta","cpf","email","telefone","data_nascimento","sexo",
    "valor_inscricao","valor_final","status","tipo_vaga","tipo_preco_kit","categoria_especial_kit","atualizado_em")
   VALUES ('${id}','${eventoId}','${categoriaId}','${kitId}','Atleta ${id}','${campos.cpf}','${id}@example.test','61999999999',
    DATE '1960-01-01','NAO_INFORMAR',${campos.valor},${campos.valor},'${campos.status}','VENDA','${campos.tipoPrecoKit}',
    ${campos.categoriaEspecial === null ? 'NULL' : `'${campos.categoriaEspecial}'`}, now())`;

export async function semearAdmin(db: PrismaClient): Promise<void> {
  await executar(db, [`INSERT INTO "usuarios" ("id","email","nome","atualizado_em") VALUES ('${ADMIN}','h-admin@example.test','Admin', now())
    ON CONFLICT DO NOTHING`]);
}

/**
 * RUN SUS como em produção em 10/12: "Kit Atleta 50%", 691 VENDA INTEIRA/NULL a 3495 (500 CONFIRMADA, 81 CANCELADA,
 * 1 REEMBOLSADA, 109 RESERVA_EXPIRADA). `total` diferente de 691 serve ao caso de aborto por total.
 */
export async function semearRunSus(db: PrismaClient, opcoes: { comKit?: boolean; comEvento?: boolean; total?: number } = {}): Promise<void> {
  const { comKit = true, comEvento = true, total = 691 } = opcoes;
  await semearAdmin(db);
  if (comEvento) await executar(db, [evento(EVENTO_RUN_SUS, 'FINALIZADO'), categoria('h-cat-runsus', EVENTO_RUN_SUS)]);
  if (!comKit) return;
  const eventoDoKit = comEvento ? EVENTO_RUN_SUS : EVENTO_ABERTO;
  await executar(db, [`INSERT INTO "kits" ("id","evento_id","nome","valor","quantidade","quantidade_meia","vagas_confirmadas",
      "vagas_reservadas_ativas","somente_60_mais","aceita_pcd","aceita_prof_saude","atualizado_em")
    VALUES ('${KIT_RUN_SUS}','${eventoDoKit}','Kit Atleta 50%',3495,500,0,500,0,TRUE,TRUE,TRUE, now() - interval '1 day')`]);
  if (!comEvento) return;
  await semGatilhosDeInscricao(db, [`INSERT INTO "inscricoes" ("id","evento_id","categoria_id","kit_id","nome_atleta","cpf","email",
      "telefone","data_nascimento","sexo","valor_inscricao","valor_final","status","tipo_vaga","tipo_preco_kit","atualizado_em")
    SELECT 'h-rs-' || g, '${EVENTO_RUN_SUS}', 'h-cat-runsus', '${KIT_RUN_SUS}', 'Atleta ' || g, lpad(g::text, 11, '0'),
      'rs' || g || '@example.test', '61999999999', DATE '1960-01-01', 'NAO_INFORMAR', 3495, 3495,
      (CASE WHEN g <= 500 THEN 'CONFIRMADA' WHEN g <= 581 THEN 'CANCELADA' WHEN g = 582 THEN 'REEMBOLSADA'
            ELSE 'RESERVA_EXPIRADA' END)::"StatusInscricao", 'VENDA', 'INTEIRA', now() - interval '1 day'
    FROM generate_series(1, ${total}) g`]);
}

/**
 * Evento aberto com o "Kit Geral" (meia ligada) e o "Kit Atleta Idoso" de outro id (caso (e): parecido, não é a RUN SUS).
 * Inscrições do Kit Geral: legada prof_saude, MEIA idoso sem itens, MEIA pcd com item, INTEIRA. Dois lotes no Kit Geral.
 */
export async function semearEventoAberto(db: PrismaClient): Promise<void> {
  await semearAdmin(db);
  await executar(db, [
    evento(EVENTO_ABERTO, 'INSCRICOES_ABERTAS'), categoria('h-cat-aberto', EVENTO_ABERTO), categoria('h-cat-aberto-10', EVENTO_ABERTO),
    `INSERT INTO "kits" ("id","evento_id","nome","valor","quantidade","quantidade_meia","vagas_confirmadas","vagas_meia_confirmadas",
       "somente_60_mais","aceita_pcd","aceita_prof_saude","atualizado_em")
     VALUES ('${KIT_GERAL}','${EVENTO_ABERTO}','Kit Geral',10000,10,10,1,3,TRUE,TRUE,TRUE, now() - interval '1 day')`,
    `INSERT INTO "kits" ("id","evento_id","nome","valor","quantidade","quantidade_meia","vagas_confirmadas",
       "somente_60_mais","aceita_pcd","aceita_prof_saude","atualizado_em")
     VALUES ('${KIT_ATLETA_IDOSO_OUTRO}','${EVENTO_ABERTO}','Kit Atleta Idoso',11990,100,0,2,TRUE,TRUE,TRUE, now() - interval '1 day')`,
    `INSERT INTO "lotes_kit" ("id","kit_id","numero","valor","inicio_em","atualizado_em") VALUES ('h-lote-1','${KIT_GERAL}',1,10000, now() - interval '2 days', now())`,
    `INSERT INTO "lotes_kit" ("id","kit_id","numero","valor","atualizado_em") VALUES ('h-lote-2','${KIT_GERAL}',2,12000, now())`,
    `INSERT INTO "itens_kit" ("id","kit_id","nome","atualizado_em") VALUES ('h-item-camiseta','${KIT_GERAL}','Camiseta', now())`,
  ]);
  await semGatilhosDeInscricao(db, [
    inscricao('h-leg-prof', EVENTO_ABERTO, 'h-cat-aberto', KIT_GERAL, { status: 'CONFIRMADA', tipoPrecoKit: 'MEIA', categoriaEspecial: 'prof_saude', valor: 5000, cpf: '90000000001' }),
    inscricao('h-meia-idoso', EVENTO_ABERTO, 'h-cat-aberto', KIT_GERAL, { status: 'CONFIRMADA', tipoPrecoKit: 'MEIA', categoriaEspecial: 'idoso', valor: 5000, cpf: '90000000002' }),
    inscricao('h-meia-pcd-itens', EVENTO_ABERTO, 'h-cat-aberto', KIT_GERAL, { status: 'CONFIRMADA', tipoPrecoKit: 'MEIA', categoriaEspecial: 'pcd', valor: 5000, cpf: '90000000003' }),
    inscricao('h-inteira', EVENTO_ABERTO, 'h-cat-aberto', KIT_GERAL, { status: 'CONFIRMADA', tipoPrecoKit: 'INTEIRA', categoriaEspecial: null, valor: 10000, cpf: '90000000004' }),
    inscricao('h-ai-1', EVENTO_ABERTO, 'h-cat-aberto', KIT_ATLETA_IDOSO_OUTRO, { status: 'CONFIRMADA', tipoPrecoKit: 'INTEIRA', categoriaEspecial: null, valor: 11990, cpf: '90000000005' }),
    inscricao('h-ai-2', EVENTO_ABERTO, 'h-cat-aberto', KIT_ATLETA_IDOSO_OUTRO, { status: 'CONFIRMADA', tipoPrecoKit: 'INTEIRA', categoriaEspecial: null, valor: 11990, cpf: '90000000006' }),
  ]);
  await executar(db, [`INSERT INTO "inscricao_item_kit" ("id","inscricao_id","item_kit_id","tamanho") VALUES ('h-iik-1','h-meia-pcd-itens','h-item-camiseta','M')`]);
}

/** Uma mutação por guarda da Spec 6.1. Cada uma, sozinha sobre a RUN SUS conferente, deve abortar o ajuste. */
export const MUTACOES_QUE_ABORTAM: Array<{ motivo: string; comandos: string[] }> = [
  { motivo: 'evento nao finalizado', comandos: [`UPDATE "eventos" SET "status" = 'REALIZADO' WHERE "id" = '${EVENTO_RUN_SUS}'`] },
  { motivo: 'valor do kit', comandos: [`UPDATE "kits" SET "valor" = 3500 WHERE "id" = '${KIT_RUN_SUS}'`] },
  { motivo: 'flags de meia', comandos: [`UPDATE "kits" SET "aceita_prof_saude" = FALSE WHERE "id" = '${KIT_RUN_SUS}'`] },
  { motivo: 'quantidade_meia', comandos: [`UPDATE "kits" SET "quantidade_meia" = 1 WHERE "id" = '${KIT_RUN_SUS}'`] },
  { motivo: 'total de inscricoes', comandos: [`DELETE FROM "inscricoes" WHERE "id" = 'h-rs-691'`] },
  { motivo: 'inscricao fora do padrao', comandos: [`UPDATE "inscricoes" SET "tipo_preco_kit" = 'MEIA' WHERE "id" = 'h-rs-600'`] },
  { motivo: 'inscricao em reserva', comandos: [`UPDATE "inscricoes" SET "status" = 'RESERVADA' WHERE "id" = 'h-rs-600'`] },
  { motivo: 'inscricao com comprovacao', comandos: [`INSERT INTO "comprovacoes_meia" ("id","inscricao_id","enviado_por_id","categoria","atualizado_em")
      VALUES ('h-comp-1','h-rs-600','${ADMIN}','PCD', now())`] },
  { motivo: 'inscricao com troca', comandos: [`INSERT INTO "inscricao_trocas_kit" ("id","inscricao_id","usuario_id","evento_id","kit_id",
      "idempotency_key","preco_inteira_atual","credito_meia","valor_complemento","expira_em","status","reserva_ativa","atualizado_em")
      VALUES ('h-troca-1','h-rs-600','${ADMIN}','${EVENTO_RUN_SUS}','${KIT_RUN_SUS}','h-idem-1',3495,0,0, now(),'CANCELADA',FALSE, now())`] },
  { motivo: 'kit de outro evento', comandos: [`UPDATE "kits" SET "evento_id" = '${EVENTO_ABERTO}' WHERE "id" = '${KIT_RUN_SUS}'`] },
];
```

Se uma coluna obrigatória da main faltar numa semente (erro `null value in column ... violates not-null`), acrescente-a com um valor neutro e registre na entrega. Os nomes de coluna foram tirados das migrations e do banco local da main.

- [x] **Passo 3: teste de fumaça do harness**

```ts
// BackEnd/src/modules/tipos-inscricao/__tests__/migracao-fase1.integration.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { MAIN, aplicarMigrationsAte, apagarBanco, conectar, criarBanco, harnessSuite } from './migracao-harness.js';
import { semearEventoAberto, semearRunSus } from './migracao-sementes.js';

const LONGO = 600_000;

harnessSuite('migrations da Fase 1 sobre dados no estado da main', () => {
  let base: string;      // estado da main, sem dados
  let semeado: string;   // estado da main + RUN SUS + evento aberto
  const criados: string[] = [];
  const conexoes: PrismaClient[] = [];

  /** Clona o template e devolve o nome e a conexão (fechada no afterAll). */
  async function clonar(template: string): Promise<{ nome: string; db: PrismaClient }> {
    const nome = await criarBanco(template);
    criados.push(nome);
    const db = conectar(nome);
    conexoes.push(db);
    return { nome, db };
  }

  beforeAll(async () => {
    base = await criarBanco();
    const r = aplicarMigrationsAte(base, MAIN);
    if (!r.ok) throw new Error(r.saida);
    semeado = await criarBanco(base);
    const db = conectar(semeado);
    try { await semearRunSus(db); await semearEventoAberto(db); } finally { await db.$disconnect(); }
  }, LONGO);

  afterAll(async () => {
    for (const db of conexoes) await db.$disconnect();
    for (const nome of [...criados, semeado, base]) if (nome) await apagarBanco(nome);
  }, LONGO);

  it('o template está no estado da main: última migration 20261203103000 e sem tipo_inscricao', async () => {
    const { db } = await clonar(semeado);
    const [ultima] = await db.$queryRawUnsafe<Array<{ m: string }>>(
      `SELECT max(migration_name) AS m FROM _prisma_migrations WHERE finished_at IS NOT NULL`);
    expect(ultima.m.startsWith(MAIN)).toBe(true);
    const colunas = await db.$queryRawUnsafe<unknown[]>(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'inscricoes' AND column_name = 'tipo_inscricao'`);
    expect(colunas).toEqual([]);
    const [{ n }] = await db.$queryRawUnsafe<Array<{ n: bigint }>>(`SELECT COUNT(*) AS n FROM inscricoes WHERE kit_id = 'cmolz7bcs0001a5x6rlmp79ji'`);
    expect(Number(n)).toBe(691);
  }, LONGO);

  // (as tarefas 2 a 4 acrescentam describes aqui dentro, usando `base`, `semeado` e `clonar`)
});
```

- [x] **Passo 4: rodar e ver passar** (o harness é infraestrutura; o teste de fumaça deve passar já)

Run: INTEGRACAO `src/modules/tipos-inscricao/__tests__/migracao-fase1.integration.test.ts`
Expected: 1 passed. Se falhar na semente, corrigir a semente (não a migration). Registrar o tempo do `beforeAll` na entrega.

### Tarefa 2: Ajuste da RUN SUS dentro de `20261210101000` (D-P1 a D-P3, critério 13)

**Files:**
- Modify: `BackEnd/prisma/migrations/20261210101000_tipos_inscricao_converter/migration.sql` (entre a política RLS da `conversao_tipos_relatorio`, hoje :25, e o comentário do hash, hoje :27)
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/migracao-fase1.integration.test.ts`

- [x] **Passo 1: escrever os testes que falham.** Dentro do `harnessSuite`, depois do teste de fumaça. Acrescente aos imports: `FASE_1` de `./migracao-harness.js`, `semGatilhosDeInscricao`, e de `./migracao-sementes.js`: `KIT_RUN_SUS, EVENTO_RUN_SUS, KIT_ATLETA_IDOSO_OUTRO, MUTACOES_QUE_ABORTAM`; e `coletarDivergencias` de `../../../scripts/tipos-inscricao/verificacoes.js`.

```ts
  const um = async <T>(db: PrismaClient, sql: string): Promise<T> => (await db.$queryRawUnsafe<T[]>(sql))[0];
  const num = (v: unknown) => Number(v);

  describe('ajuste da RUN SUS (Spec D-P1 a D-P3)', () => {
    it('(a) conferente: as 691 viram MEIA/NULL sem tipo, o kit vira só de meia, cotas 0, BASE_KIT 500, relato e gatilho religado', async () => {
      const { nome, db } = await clonar(semeado);
      const r = aplicarMigrationsAte(nome, FASE_1);
      expect(r.ok, r.saida).toBe(true);

      const ins = await um<{ total: bigint; legadas: bigint }>(db, `SELECT COUNT(*) AS total,
        COUNT(*) FILTER (WHERE tipo_preco_kit = 'MEIA' AND categoria_especial_kit IS NULL AND tipo_inscricao IS NULL) AS legadas
        FROM inscricoes WHERE kit_id = '${KIT_RUN_SUS}'`);
      expect([num(ins.total), num(ins.legadas)]).toEqual([691, 691]);

      const cotas = await db.$queryRawUnsafe<Array<{ tipo: string; quantidade: number; reservadas: number; confirmadas: number }>>(
        `SELECT tipo::text, quantidade, reservadas, confirmadas FROM kit_tipos_inscricao WHERE kit_id = '${KIT_RUN_SUS}' ORDER BY tipo`);
      expect(cotas).toHaveLength(5);
      for (const c of cotas) expect([c.quantidade, c.reservadas, c.confirmadas], c.tipo).toEqual([0, 0, 0]);

      const relatos = await db.$queryRawUnsafe<Array<{ relato: string; detalhe: Record<string, unknown> }>>(
        `SELECT relato, detalhe FROM conversao_tipos_relatorio WHERE kit_id = '${KIT_RUN_SUS}' ORDER BY id`);
      expect(relatos.filter((x) => x.relato === 'AJUSTE_KIT_MEIA')).toHaveLength(1);
      expect(relatos.filter((x) => x.relato === 'EXCESSO_MEIA')).toHaveLength(0);
      expect(relatos.find((x) => x.relato === 'BASE_KIT')!.detalhe).toMatchObject({ capacidadeVenda: 500, legadas: 500 });
      expect(relatos.find((x) => x.relato === 'LEGADA_MANTIDA')!.detalhe).toMatchObject({ categoria: 'sem_categoria', quantidade: 691 });

      const gatilho = await um<{ tgenabled: string }>(db, `SELECT tgenabled FROM pg_trigger
        WHERE tgname = 'trg_enforce_event_registration_capacity' AND tgrelid = 'inscricoes'::regclass`);
      expect(gatilho.tgenabled).toBe('O');
      const cap = await um<{ c: number }>(db, `SELECT capacidade_venda_evento('${EVENTO_RUN_SUS}')::int AS c`);
      expect(cap.c).toBe(500);
      expect((await coletarDivergencias(db)).divergencias).toEqual([]);
    }, LONGO);

    it('(e) o "Kit Atleta Idoso" de outro id não é tocado: continua INTEIRA e com as mesmas quantidades', async () => {
      const { nome, db } = await clonar(semeado);
      expect(aplicarMigrationsAte(nome, FASE_1).ok).toBe(true);
      const tipos = await db.$queryRawUnsafe<Array<{ t: string }>>(`SELECT DISTINCT tipo_inscricao::text AS t FROM inscricoes WHERE kit_id = '${KIT_ATLETA_IDOSO_OUTRO}'`);
      expect(tipos).toEqual([{ t: 'INTEIRA' }]);
      const cota = await um<{ quantidade: number }>(db, `SELECT quantidade FROM kit_tipos_inscricao WHERE kit_id = '${KIT_ATLETA_IDOSO_OUTRO}' AND tipo = 'INTEIRA'`);
      expect(cota.quantidade).toBe(100);
      const ajustes = await um<{ n: bigint }>(db, `SELECT COUNT(*) AS n FROM conversao_tipos_relatorio WHERE relato LIKE 'AJUSTE_KIT_MEIA%' AND kit_id = '${KIT_ATLETA_IDOSO_OUTRO}'`);
      expect(num(ajustes.n)).toBe(0);
    }, LONGO);

    it('(c) kit e evento ausentes: relata AJUSTE_KIT_MEIA_AUSENTE e segue', async () => {
      const { nome, db } = await clonar(base);
      await semearEventoAberto(db);
      expect(aplicarMigrationsAte(nome, FASE_1).ok).toBe(true);
      const n = await um<{ n: bigint }>(db, `SELECT COUNT(*) AS n FROM conversao_tipos_relatorio WHERE relato = 'AJUSTE_KIT_MEIA_AUSENTE'`);
      expect(num(n.n)).toBe(1);
    }, LONGO);

    /** Depois de um aborto: a 20261210101000 falhou e não deixou nada (critério 13). */
    async function esperarAbortoSemAlteracao(nome: string, db: PrismaClient, motivo: string) {
      const r = aplicarMigrationsAte(nome, FASE_1);
      expect(r.ok).toBe(false);
      expect(r.saida).toContain(`CONVERSAO_ABORTADA: ajuste do kit meia nao confere (${motivo})`);
      expect(await um<{ t: string | null }>(db, `SELECT to_regclass('conversao_tipos_relatorio')::text AS t`)).toEqual({ t: null });
      const mig = await um<{ fim: Date | null }>(db, `SELECT finished_at AS fim FROM _prisma_migrations WHERE migration_name LIKE '20261210101000%'`);
      expect(mig.fim).toBeNull();
      const meia = await um<{ n: bigint }>(db, `SELECT COUNT(*) AS n FROM inscricoes WHERE tipo_preco_kit = 'MEIA' AND kit_id = '${KIT_RUN_SUS}'`);
      expect(num(meia.n)).toBeLessThanOrEqual(1); // só a própria mutação "fora do padrão" pode ter MEIA
      const gatilho = await um<{ tgenabled: string }>(db, `SELECT tgenabled FROM pg_trigger
        WHERE tgname = 'trg_enforce_event_registration_capacity' AND tgrelid = 'inscricoes'::regclass`);
      expect(gatilho.tgenabled).toBe('O');
    }

    it.each(MUTACOES_QUE_ABORTAM)('(b) aborta sem alteração quando: $motivo', async ({ motivo, comandos }) => {
      const { nome, db } = await clonar(semeado);
      await semGatilhosDeInscricao(db, comandos);
      await esperarAbortoSemAlteracao(nome, db, motivo);
      const kit = await um<{ quantidade: number }>(db, `SELECT quantidade FROM kits WHERE id = '${KIT_RUN_SUS}'`);
      expect(kit.quantidade).toBe(500);
    }, LONGO);

    it('(d) só o evento existe: aborta', async () => {
      const { nome, db } = await clonar(base);
      await semearRunSus(db, { comKit: false });
      await esperarAbortoSemAlteracao(nome, db, 'evento sem o kit');
    }, LONGO);

    it('(d) só o kit existe (em outro evento): aborta', async () => {
      const { nome, db } = await clonar(base);
      await semearEventoAberto(db);
      await semearRunSus(db, { comEvento: false });
      await esperarAbortoSemAlteracao(nome, db, 'kit sem o evento');
    }, LONGO);
  });
```

(O caso "total diferente" está em `MUTACOES_QUE_ABORTAM` como remoção de uma inscrição; `semearRunSus({ total })` continua disponível.)

- [x] **Passo 2: rodar e ver falhar.** INTEGRACAO `src/modules/tipos-inscricao/__tests__/migracao-fase1.integration.test.ts`. Expected: (a) falha (691 ficam INTEIRA; BASE_KIT 500 com `legadas` 0); (b) e (d) falham (a migration não aborta); (c) falha (sem relato).

- [x] **Passo 3: implementar o ajuste.** Inserir no `20261210101000`, logo depois de `CREATE POLICY contapassos_app_acesso ON "conversao_tipos_relatorio" ...;`:

```sql
-- BEGIN ajustar_kit_meia_antes_dos_tipos (Spec "Publicação v2 e Migração dos Dados", D-P1 a D-P3)
-- A meia da RUN SUS (FINALIZADO em 13/09/2026) foi vendida como kit separado, "Kit Atleta 50%", e gravada como INTEIRA.
-- Aqui o kit e as inscrições voltam ao que eram nas colunas antigas (kit só de meia), ANTES das linhas de base, para a
-- conversão genérica tratá-las como legadas D11 (tipo NULL), sem caso especial depois. Ids fixos de produção e guarda em
-- todos os atributos: qualquer divergência aborta a migration inteira (a pré-checagem P8 usa as mesmas regras).
-- Kit e evento ausentes (banco local ou de teste): relata e segue. Só um dos dois: aborta.
CREATE FUNCTION ajustar_kit_meia_antes_dos_tipos(p_kit_id TEXT, p_evento_id TEXT, p_valor INT, p_total INT) RETURNS VOID AS $$
DECLARE
  v_tem_kit BOOLEAN := EXISTS (SELECT 1 FROM "kits" WHERE "id" = p_kit_id);
  v_tem_evento BOOLEAN := EXISTS (SELECT 1 FROM "eventos" WHERE "id" = p_evento_id);
  k RECORD; v_status_evento TEXT; c RECORD; v_por_status JSONB; v_motivo TEXT;
BEGIN
  IF NOT v_tem_kit AND NOT v_tem_evento THEN
    INSERT INTO "conversao_tipos_relatorio"("relato","detalhe")
    VALUES ('AJUSTE_KIT_MEIA_AUSENTE', jsonb_build_object('kitId', p_kit_id, 'eventoId', p_evento_id));
    RETURN;
  END IF;
  IF v_tem_kit <> v_tem_evento THEN
    RAISE EXCEPTION 'CONVERSAO_ABORTADA: ajuste do kit meia nao confere (%)',
      CASE WHEN v_tem_kit THEN 'kit sem o evento' ELSE 'evento sem o kit' END;
  END IF;

  SELECT * INTO k FROM "kits" WHERE "id" = p_kit_id FOR UPDATE;
  SELECT "status"::TEXT INTO v_status_evento FROM "eventos" WHERE "id" = p_evento_id;
  SELECT COUNT(*) AS total,
    COUNT(*) FILTER (WHERE i."status" = 'CONFIRMADA') AS confirmadas,
    COUNT(*) FILTER (WHERE i."tipo_vaga" IS DISTINCT FROM 'VENDA' OR i."tipo_preco_kit" IS DISTINCT FROM 'INTEIRA'
                       OR i."categoria_especial_kit" IS NOT NULL OR i."valor_inscricao" IS DISTINCT FROM p_valor) AS fora_do_padrao,
    COUNT(*) FILTER (WHERE i."status" IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO')) AS em_reserva,
    COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM "comprovacoes_meia" m WHERE m."inscricao_id" = i."id")) AS com_comprovacao,
    COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM "inscricao_trocas_kit" t WHERE t."inscricao_id" = i."id")) AS com_troca
    INTO c FROM "inscricoes" i WHERE i."kit_id" = p_kit_id;

  v_motivo := CASE
    WHEN k."evento_id" IS DISTINCT FROM p_evento_id THEN 'kit de outro evento'
    WHEN v_status_evento IS DISTINCT FROM 'FINALIZADO' THEN 'evento nao finalizado'
    WHEN k."valor" IS DISTINCT FROM p_valor THEN 'valor do kit'
    WHEN k."somente_60_mais" IS NOT TRUE OR k."aceita_pcd" IS NOT TRUE OR k."aceita_prof_saude" IS NOT TRUE THEN 'flags de meia'
    WHEN k."quantidade_meia" IS DISTINCT FROM 0 THEN 'quantidade_meia'
    WHEN k."quantidade" IS NULL OR k."quantidade" < c.confirmadas THEN 'quantidade'
    WHEN k."vagas_troca_reservadas_ativas" IS DISTINCT FROM 0 THEN 'trocas reservadas no kit'
    WHEN c.total <> p_total THEN 'total de inscricoes'
    WHEN c.fora_do_padrao > 0 THEN 'inscricao fora do padrao'
    WHEN c.em_reserva > 0 THEN 'inscricao em reserva'
    WHEN c.com_comprovacao > 0 THEN 'inscricao com comprovacao'
    WHEN c.com_troca > 0 THEN 'inscricao com troca'
  END;
  IF v_motivo IS NOT NULL THEN
    RAISE EXCEPTION 'CONVERSAO_ABORTADA: ajuste do kit meia nao confere (%)', v_motivo;
  END IF;

  SELECT jsonb_object_agg(s.status, s.n) INTO v_por_status
    FROM (SELECT "status"::TEXT AS status, COUNT(*) AS n FROM "inscricoes" WHERE "kit_id" = p_kit_id GROUP BY 1) s;

  -- A versão da main do gatilho de capacidade recusaria a troca de tipo_preco_kit (KIT_CAPACIDADE_EXCEDIDA: quantidade_meia = 0;
  -- 20261203103000:41-46 e :75-108). Desligado só para este UPDATE, dentro da transação da migration, e religado em seguida.
  -- O gatilho a0_ (ramo 1) mantém tipo_inscricao NULL; trg_prevent_finalized_event_registration deixa passar (20260830170000:35-36).
  ALTER TABLE "inscricoes" DISABLE TRIGGER "trg_enforce_event_registration_capacity";
  UPDATE "inscricoes" SET "tipo_preco_kit" = 'MEIA' WHERE "kit_id" = p_kit_id;
  ALTER TABLE "inscricoes" ENABLE TRIGGER "trg_enforce_event_registration_capacity";

  UPDATE "kits" SET "quantidade_meia" = k."quantidade", "quantidade" = 0,
    "vagas_meia_confirmadas" = c.confirmadas, "vagas_meia_reservadas_ativas" = 0,
    "vagas_confirmadas" = 0, "vagas_reservadas_ativas" = 0
  WHERE "id" = p_kit_id;

  INSERT INTO "conversao_tipos_relatorio"("kit_id","relato","detalhe") VALUES (p_kit_id, 'AJUSTE_KIT_MEIA', jsonb_build_object(
    'eventoId', p_evento_id, 'total', c.total, 'porStatus', v_por_status,
    'antes', jsonb_build_object('quantidade', k."quantidade", 'quantidadeMeia', k."quantidade_meia",
      'vagasConfirmadas', k."vagas_confirmadas", 'vagasReservadasAtivas', k."vagas_reservadas_ativas",
      'vagasMeiaConfirmadas', k."vagas_meia_confirmadas"),
    'depois', jsonb_build_object('quantidade', 0, 'quantidadeMeia', k."quantidade",
      'vagasConfirmadas', 0, 'vagasMeiaConfirmadas', c.confirmadas)));
END $$ LANGUAGE plpgsql;
-- END ajustar_kit_meia_antes_dos_tipos
SELECT ajustar_kit_meia_antes_dos_tipos('cmolz7bcs0001a5x6rlmp79ji', 'cmokb4muq000cq2ksl2e9f3ee', 3495, 691);
DROP FUNCTION ajustar_kit_meia_antes_dos_tipos(TEXT, TEXT, INT, INT);
```

Armadilhas: `jsonb_object_agg` sobre zero linhas não acontece aqui (o total já conferiu 691). Não troque `IS DISTINCT FROM` por `<>` (colunas nuláveis fariam a guarda passar em silêncio).

- [x] **Passo 4: rodar e ver passar.** Mesmo comando. Expected: todos os casos de "ajuste da RUN SUS" passam. Se (a) acusar divergência em `coletarDivergencias`, leia o detalhe: divergência da semente (por exemplo, contador do Kit Geral) corrige-se na semente; divergência no kit da RUN SUS é defeito do ajuste.

### Tarefa 3: Hash das legadas por lista explícita (D-P4)

**Files:**
- Modify: `BackEnd/prisma/migrations/20261210101000_tipos_inscricao_converter/migration.sql` (função `hash_inscricao_legada`, hoje :27-31)
- Modify: `BackEnd/src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts` (teste do hash, hoje :154-163)
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/migracao-fase1.integration.test.ts`

- [x] **Passo 1: testes que falham** (dentro do `harnessSuite`; importe `ADMIN`, `KIT_ATLETA_IDOSO_OUTRO` das sementes):

```ts
  describe('hash das legadas (Spec D-P4)', () => {
    let db: PrismaClient;
    const LEGADA = 'h-leg-prof';
    class Desfazer extends Error {}

    beforeAll(async () => {
      const clone = await clonar(semeado);
      const r = aplicarMigrationsAte(clone.nome, FASE_1);
      if (!r.ok) throw new Error(r.saida);
      db = clone.db;
    }, LONGO);

    /** Aplica as mutações numa transação desfeita no fim; devolve o hash e quantas "legadas alteradas" o verificador acusa. */
    async function medir(comandos: string[]): Promise<{ hash: string; alteradas: number }> {
      let medida: { hash: string; alteradas: number } | undefined;
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('ALTER TABLE "inscricoes" DISABLE TRIGGER USER');
        // Só para medir o hash: o CHECK de tipo obrigatório recusaria tipo_preco_kit INTEIRA numa legada. Tudo é desfeito no fim.
        await tx.$executeRawUnsafe('ALTER TABLE "inscricoes" DROP CONSTRAINT "inscricoes_tipo_obrigatorio_fora_legado"');
        for (const sql of comandos) await tx.$executeRawUnsafe(sql);
        const [{ h }] = await tx.$queryRawUnsafe<Array<{ h: string }>>(`SELECT hash_inscricao_legada(i) AS h FROM inscricoes i WHERE i.id = '${LEGADA}'`);
        const alteradas = (await coletarDivergencias(tx)).divergencias
          .filter((d) => d.verificacao === 'legadas alteradas' && JSON.stringify(d.detalhe).includes(LEGADA)).length;
        medida = { hash: h, alteradas };
        throw new Desfazer();
      }).catch((e: unknown) => { if (!(e instanceof Desfazer)) throw e; });
      return medida!;
    }

    const upd = (set: string) => [`UPDATE "inscricoes" SET ${set} WHERE "id" = '${LEGADA}'`];
    const ESTAVEIS: Array<[string, string[]]> = [
      ['coluna nova em inscricoes', ['ALTER TABLE "inscricoes" ADD COLUMN "coluna_de_teste" TEXT DEFAULT \'x\'']],
      ['retirada de kit', upd(`"kit_retirado" = TRUE, "data_retirada_kit" = now(), "retirado_por" = 'balcao'`)],
      ['resultado', upd(`"tempo_oficial" = '00:30:00', "colocacao_geral" = 1, "colocacao_categoria" = 1`)],
      ['status', upd(`"status" = 'CANCELADA'`)],
      ['transferência', upd(`"nome_atleta" = 'Outra pessoa', "cpf" = '98765432100', "usuario_id" = '${ADMIN}'`)],
      ['modalidade', upd(`"categoria_id" = 'h-cat-aberto-10'`)],
      ['atualizado_em, equipe e autorização', upd(`"atualizado_em" = now() + interval '1 day', "equipe" = 'X', "autorizacao_terceiro_em" = now()`)],
    ];
    const MUDAM: Array<[string, string[]]> = [
      ['tipo_preco_kit', upd(`"tipo_preco_kit" = 'INTEIRA'`)],
      ['categoria_especial_kit', upd(`"categoria_especial_kit" = NULL`)],
      ['tipo_inscricao', upd(`"tipo_inscricao" = 'INTEIRA'`)],
      ['valor_final', upd(`"valor_final" = "valor_final" + 1`)],
      ['kit_id', upd(`"kit_id" = '${KIT_ATLETA_IDOSO_OUTRO}'`)],
      ['lote_kit_id', upd(`"lote_kit_id" = 'h-lote-2'`)],
    ];

    it('estável sem mutação e sem divergência', async () => {
      const a = await medir([]);
      expect(a).toEqual({ hash: (await medir([])).hash, alteradas: 0 });
    }, LONGO);
    it.each(ESTAVEIS)('não muda com %s, e o verificador não acusa', async (_n, comandos) => {
      const antes = await medir([]);
      expect(await medir(comandos)).toEqual({ hash: antes.hash, alteradas: 0 });
    }, LONGO);
    it.each(MUDAM)('muda com %s, e o verificador acusa a legada', async (_n, comandos) => {
      const antes = await medir([]);
      const depois = await medir(comandos);
      expect(depois.hash).not.toBe(antes.hash);
      expect(depois.alteradas).toBe(1);
    }, LONGO);
  });
```

- [x] **Passo 2: rodar e ver falhar.** INTEGRACAO do arquivo. Expected: os casos ESTAVEIS falham (o hash atual cobre a linha inteira).

- [x] **Passo 3: trocar a função** no `20261210101000` (substitui o comentário e o `CREATE OR REPLACE FUNCTION hash_inscricao_legada` atuais):

```sql
-- Hash de uma legada (Spec "Publicação v2", D-P4): só colunas de identidade e de negócio. Ficam de fora DE PROPÓSITO
-- status e datas de status, retirada de kit, resultados, atualizado_em, categoria_id (modalidade), dados pessoais e
-- usuario_id (transferência), observações, ocultar_relatorios, meia_regime_antigo e qualquer coluna futura: são operações
-- legítimas sobre uma legada. Mudança de tipo, preço, kit ou lote acusa "legadas alteradas".
CREATE OR REPLACE FUNCTION hash_inscricao_legada(i "inscricoes") RETURNS TEXT AS $$
  SELECT md5(jsonb_build_object(
    'id', i."id", 'eventoId', i."evento_id", 'kitId', i."kit_id", 'loteKitId', i."lote_kit_id", 'pedidoId', i."pedido_id",
    'tipoVaga', i."tipo_vaga", 'tipoPrecoKit', i."tipo_preco_kit", 'categoriaEspecialKit', i."categoria_especial_kit",
    'tipoInscricao', i."tipo_inscricao", 'valorInscricao', i."valor_inscricao", 'valorDesconto', i."valor_desconto",
    'valorExtras', i."valor_extras", 'valorFinal', i."valor_final", 'valorTaxaServico', i."valor_taxa_servico",
    'termoMeiaVersao', i."termo_meia_versao", 'termoMeiaHash', i."termo_meia_hash", 'criadoEm', i."criado_em")::text)
$$ LANGUAGE sql STABLE;
```

- [x] **Passo 4: alinhar o teste antigo** em `conversao.integration.test.ts` (o caso "hash_inscricao_legada é estável entre leituras e muda quando um campo da legada muda"): trocar o corpo depois de `expect(await ler()).toBe(primeiro);` por

```ts
    await db.inscricao.update({ where: { id: legada.id }, data: { equipe: 'Outra equipe' } });
    expect(await ler()).toBe(primeiro); // equipe não é coluna de negócio da legada (Spec D-P4)
    await db.inscricao.update({ where: { id: legada.id }, data: { valorFinal: 1 } });
    expect(await ler()).not.toBe(primeiro);
```
e renomear o caso para `'hash_inscricao_legada ignora colunas fora da lista e muda com valor_final'`.

- [x] **Passo 5: rodar e ver passar.** INTEGRACAO `migracao-fase1.integration.test.ts`. (O `conversao.integration.test.ts` roda contra o banco de testes, que só ganha a função nova depois da Tarefa 5; ele entra no aceite da etapa depois dela.)

### Tarefa 4: `meia_regime_antigo` (D-P5)

**Files:**
- Modify: `BackEnd/prisma/migrations/20261210100000_tipos_inscricao_expand/migration.sql` (:30-32 colunas; ramo 3 do `a0_`, :66-73; `impedir_itens_economica`, :158-166)
- Modify: `BackEnd/prisma/migrations/20261210101000_tipos_inscricao_converter/migration.sql` (passo 1)
- Modify: `BackEnd/prisma/schema.prisma` (model `Inscricao`)
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/migracao-fase1.integration.test.ts`

- [x] **Passo 1: testes que falham** (importe `CONTRACAO`, `KIT_GERAL`, `EVENTO_ABERTO`):

```ts
  describe('meia do regime antigo (Spec D-P5)', () => {
    const flag = async (db: PrismaClient, id: string) =>
      (await um<{ f: boolean; t: string | null }>(db, `SELECT meia_regime_antigo AS f, tipo_inscricao::text AS t FROM inscricoes WHERE id = '${id}'`));
    const inserirItem = (db: PrismaClient, id: string, inscricaoId: string, itemKitId: string) =>
      db.$executeRawUnsafe(`INSERT INTO inscricao_item_kit (id, inscricao_id, item_kit_id) VALUES ('${id}','${inscricaoId}','${itemKitId}')`);
    const inscricaoAntiga = (id: string, colunasTipo: string, valoresTipo: string) => `INSERT INTO inscricoes
      (id, evento_id, categoria_id, kit_id, nome_atleta, cpf, email, telefone, data_nascimento, sexo, valor_inscricao, valor_final,
       status, tipo_vaga, ${colunasTipo}, atualizado_em)
      VALUES ('${id}','${EVENTO_ABERTO}','h-cat-aberto','${KIT_GERAL}','Atleta ${id}','8${id.length}000000000','${id}@example.test',
       '61999999999', DATE '1950-01-01','NAO_INFORMAR',5000,5000,'CANCELADA','VENDA', ${valoresTipo}, now())`;

    it('a conversão marca só a MEIA_* sem itens; a com itens, a legada e a inteira ficam FALSE; o gatilho recusa itens na marcada', async () => {
      const { nome, db } = await clonar(semeado);
      expect(aplicarMigrationsAte(nome, FASE_1).ok).toBe(true);
      expect(await flag(db, 'h-meia-idoso')).toEqual({ f: true, t: 'MEIA_IDOSO' });
      expect(await flag(db, 'h-meia-pcd-itens')).toEqual({ f: false, t: 'MEIA_PCD' });
      expect(await flag(db, 'h-leg-prof')).toEqual({ f: false, t: null });
      expect(await flag(db, 'h-inteira')).toEqual({ f: false, t: 'INTEIRA' });
      const total = await um<{ n: bigint }>(db, `SELECT COUNT(*) AS n FROM inscricoes WHERE meia_regime_antigo`);
      expect(num(total.n)).toBe(1);
      await expect(inserirItem(db, 'h-iik-x', 'h-meia-idoso', 'h-item-camiseta')).rejects.toThrow(/ITENS_NAO_PERMITIDOS_MEIA_REGIME_ANTIGO/);
      await db.$executeRawUnsafe(`INSERT INTO itens_kit (id, kit_id, nome, atualizado_em) VALUES ('h-item-medalha','${KIT_GERAL}','Medalha', now())`);
      await expect(inserirItem(db, 'h-iik-y', 'h-meia-pcd-itens', 'h-item-medalha')).resolves.toBe(1);
    }, LONGO);

    it('ramo 3 do a0_: INSERT do escritor antigo (MEIA + idoso, sem tipo) sai MEIA_IDOSO e marcado; com tipo informado sai FALSE', async () => {
      const { nome, db } = await clonar(semeado);
      expect(aplicarMigrationsAte(nome, FASE_1).ok).toBe(true);
      await db.$executeRawUnsafe(inscricaoAntiga('h-antigo', 'tipo_preco_kit, categoria_especial_kit', `'MEIA', 'idoso'`));
      expect(await flag(db, 'h-antigo')).toEqual({ f: true, t: 'MEIA_IDOSO' });
      await db.$executeRawUnsafe(inscricaoAntiga('h-novo', 'tipo_inscricao', `'MEIA_PCD'`));
      expect(await flag(db, 'h-novo')).toEqual({ f: false, t: 'MEIA_PCD' });
    }, LONGO);

    it('a contração (Fase 2) mantém a coluna, a marca e a recusa de itens', async () => {
      const { nome, db } = await clonar(semeado);
      const r = aplicarMigrationsAte(nome, CONTRACAO);
      expect(r.ok, r.saida).toBe(true);
      expect(await flag(db, 'h-meia-idoso')).toEqual({ f: true, t: 'MEIA_IDOSO' });
      await expect(inserirItem(db, 'h-iik-z', 'h-meia-idoso', 'h-item-camiseta')).rejects.toThrow(/ITENS_NAO_PERMITIDOS_MEIA_REGIME_ANTIGO/);
    }, LONGO);
  });
```

Observação: os CPFs de `inscricaoAntiga` só precisam ser diferentes entre si (status CANCELADA não entra no índice único por evento); ajuste se colidirem.

- [x] **Passo 2: rodar e ver falhar.** Expected: `column "meia_regime_antigo" does not exist`.

- [x] **Passo 3: expand.** Em `20261210100000`:
  1. No `ALTER TABLE "inscricoes"` das colunas novas, acrescentar `ADD COLUMN "meia_regime_antigo" BOOLEAN NOT NULL DEFAULT FALSE` (com comentário acima: `-- Meia vendida no regime antigo, sem itens do kit (Spec Publicação v2, D-P5). Só a conversão e o ramo 3 do a0_ a marcam.`).
  2. No ramo 3 do `sincronizar_colunas_tipo_inscricao` (o `ELSIF TG_OP = 'INSERT' THEN`), depois do `NEW."tipo_inscricao" := (...)::"TipoInscricao";`, acrescentar:
     ```sql
     -- Escritor antigo vende meia sem itens: a marca impede que o admin acrescente itens depois (D-P5).
     NEW."meia_regime_antigo" := NEW."tipo_inscricao" IS NOT NULL AND NEW."tipo_inscricao" IN ('MEIA_IDOSO','MEIA_PCD');
     ```
     (o `IS NOT NULL` evita gravar NULL numa coluna NOT NULL quando o tipo derivado é a legada).
  3. Substituir a função `impedir_itens_economica` (o gatilho e o nome ficam):
     ```sql
     -- Econômica nunca tem itens; a meia do regime antigo (vendida sem itens, D-P5) também não passa a ter.
     CREATE OR REPLACE FUNCTION "impedir_itens_economica"() RETURNS TRIGGER AS $$
     DECLARE v_tipo "TipoInscricao"; v_regime_antigo BOOLEAN;
     BEGIN
       SELECT "tipo_inscricao", "meia_regime_antigo" INTO v_tipo, v_regime_antigo FROM "inscricoes" WHERE "id" = NEW."inscricao_id";
       IF v_tipo = 'ECONOMICA' THEN
         RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ITENS_NAO_PERMITIDOS_ECONOMICA';
       END IF;
       IF v_regime_antigo THEN
         RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ITENS_NAO_PERMITIDOS_MEIA_REGIME_ANTIGO';
       END IF;
       RETURN NEW;
     END $$ LANGUAGE plpgsql;
     ```

- [x] **Passo 4: converter.** Em `20261210101000`, logo depois do UPDATE do passo 1 e **antes** do `ALTER TABLE "inscricoes" ENABLE TRIGGER "a0_inscricoes_sincronizar_tipo_trigger";`:
  ```sql
  -- D-P5: meias convertidas sem itens são do regime antigo (a da decisão judicial, com itens, fica FALSE).
  UPDATE "inscricoes" SET "meia_regime_antigo" = TRUE
  WHERE "tipo_inscricao" IN ('MEIA_IDOSO','MEIA_PCD')
    AND NOT EXISTS (SELECT 1 FROM "inscricao_item_kit" x WHERE x."inscricao_id" = "inscricoes"."id");
  ```

- [x] **Passo 5: Prisma.** Em `model Inscricao`, logo abaixo de `tipoInscricao`:
  ```prisma
  /// Meia vendida no regime antigo, sem itens do kit (Spec Publicação v2, D-P5). Só a migration e o gatilho a0_ gravam.
  meiaRegimeAntigo       Boolean                  @default(false) @map("meia_regime_antigo")
  ```
  Run: `cd BackEnd && npx prisma generate && npx tsc --noEmit` → sem erros.

- [x] **Passo 6: rodar e ver passar.** INTEGRACAO `migracao-fase1.integration.test.ts` → todos passam (fumaça, ajuste, hash, regime antigo).

**Aceite da E1 (Revisor):** os comandos da tabela de etapas, com o `conversao.integration.test.ts` rodado depois da Tarefa 5. Conferir no diff que nenhuma outra migration mudou (`git diff --stat BackEnd/prisma/migrations`).

---

## E2. Bancos locais

### Tarefa 5: Observar o checksum e recriar os bancos locais

Por que: `20261210100000` e `20261210101000` já estão aplicadas nos bancos locais. Pela documentação do Prisma, o `migrate deploy` só **avisa** que uma migration aplicada foi alterada e não a reaplica; o `migrate dev` pede reset. O banco fica com o conteúdo antigo (sem `meia_regime_antigo`) e diverge em silêncio. Por isso os dois bancos são recriados. Não usar `migrate resolve` nem editar `_prisma_migrations.checksum`. Referências: [development and production](https://docs.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production), [migration histories](https://www.prisma.io/docs/orm/prisma-migrate/understanding-prisma-migrate/migration-histories), [issue 9154](https://github.com/prisma/prisma/issues/9154).

Todos os comandos locais; nenhum toca produção. No Git Bash, prefixe `docker exec`/`docker cp` com `MSYS_NO_PATHCONV=1`. Os comandos `docker` saem de `docs/contapassosv2-banco-local.md`.

- [x] **Passo 1: observar o comportamento** (o `BackEnd/.env` aponta para a porta 55433):
  ```bash
  cd BackEnd && npm run db:migrate:status; echo "status=$?"
  npm run db:deploy; echo "deploy=$?"
  MSYS_NO_PATHCONV=1 docker exec contapassosv2 psql -U postgres -d contapassos_dev -Atc \
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'inscricoes' AND column_name = 'meia_regime_antigo'"
  ```
  Expected: aviso de migration modificada depois de aplicada (registre o texto exato), nada aplicado, e `0` na consulta. Registre os três resultados na entrega: eles fecham o "não verificado" da Spec 7.

- [x] **Passo 2: checar a RUN SUS na cópia local da main** (decide se o ajuste vai abortar localmente, o que seria o comportamento correto da guarda):
  ```bash
  MSYS_NO_PATHCONV=1 docker exec conta-passos-db psql -U postgres -d contapassos_dev -Atc \
    "SELECT (SELECT COUNT(*) FROM kits WHERE id = 'cmolz7bcs0001a5x6rlmp79ji'), (SELECT COUNT(*) FROM eventos WHERE id = 'cmokb4muq000cq2ksl2e9f3ee'), (SELECT COUNT(*) FROM inscricoes WHERE kit_id = 'cmolz7bcs0001a5x6rlmp79ji')"
  ```
  - `0|0|0`: o deploy relata AJUSTE_KIT_MEIA_AUSENTE e segue.
  - kit e evento presentes com 691 inscrições conferentes: o ajuste roda.
  - qualquer outro resultado: o deploy do Passo 4 vai abortar com `CONVERSAO_ABORTADA`. **Pare e reporte** ao coordenador; não altere a migration. A saída prevista é remover a RUN SUS da cópia local (dado local, com aprovação do Pedro), mas a decisão não é do Implementador.

- [x] **Passo 3: recriar o `contapassosv2`** (raiz do repositório):
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.contapassosv2.yml down -v postgres-v2
  docker compose -f docker-compose.yml -f docker-compose.contapassosv2.yml up -d --wait postgres-v2
  MSYS_NO_PATHCONV=1 docker exec contapassosv2 psql -U postgres -c "CREATE DATABASE contapassos_dev"
  MSYS_NO_PATHCONV=1 docker exec contapassosv2 psql -U postgres -c "CREATE ROLE contapassos_app NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION"
  MSYS_NO_PATHCONV=1 docker exec conta-passos-db pg_dump -U postgres -d contapassos_dev -Fc -f /tmp/main.dump
  MSYS_NO_PATHCONV=1 docker cp conta-passos-db:/tmp/main.dump ./backups/main-local.dump
  MSYS_NO_PATHCONV=1 docker cp ./backups/main-local.dump contapassosv2:/tmp/main.dump
  MSYS_NO_PATHCONV=1 docker exec contapassosv2 pg_restore -U postgres -d contapassos_dev --clean --if-exists --no-owner /tmp/main.dump
  ```
  (`pg_restore` pode imprimir avisos de objetos inexistentes por causa do `--clean`; erros de verdade interrompem o passo.)

- [x] **Passo 4: migrar e verificar** (em `BackEnd/`, com `CP_API_V1_PASSWORD`, `CP_WORKERS_V1_PASSWORD` e `CP_WHATSAPP_V1_PASSWORD` no ambiente, as mesmas senhas das URLs do `.env`):
  ```bash
  npm run db:roles:ensure:local -- --password-env
  npm run db:deploy
  npm run db:verify-privileges -- --expect=schema
  npx prisma generate
  npm run db:verificar-tipos; echo "verificar=$?"
  MSYS_NO_PATHCONV=1 docker exec contapassosv2 psql -U postgres -d contapassos_dev -Atc \
    "SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'inscricoes' AND column_name = 'meia_regime_antigo'"
  ```
  Expected: deploy sem erro; privilégios OK; `verificar=0`; a consulta devolve `1`. Apague `backups/main-local.dump` e o `/tmp/main.dump` dos dois containers ao fim (`docker exec ... rm /tmp/main.dump`).

- [x] **Passo 5: recriar o banco de testes e rodar a regressão da conversão:**
  ```bash
  cd BackEnd && npm run test:docker:down && npm run test:docker:up && npm run test:docker:migrate
  ```
  INTEGRACAO `src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts` → passa (inclui o teste do hash ajustado na Tarefa 3).

**Evidência da retomada (11/12):** banco de testes recriado; implementador com 53 testes aprovados (34 + 19), sem skips, em 27,51 s (`logs/e1-corrigida-integration.log`), confirmados pelo Revisor em execução própria (29,34 s). Cópia local v2 restaurada, RUN SUS removida somente dela após guardas zeradas; Fase 1 com dez pendências e dez aplicadas, privilégios `ok:true`, generate 0, verificador 0 e coluna presente. Compatibilidade local restabelecida com seis migrations posteriores, sem contração. Revisor confirmou em consultas READ ONLY: main `1|1|0` e última `20261203103000`; v2 `0|0|0`, 10 + 6 migrations e nenhuma contração, checksums atuais, verificador 0 e privilégios `ok:true`. E2 aprovada. Logs: `logs/e2-local-restore.log` e `logs/e2-privileges-compat.log`. Dumps removidos; a revisão automática bloqueou somente a limpeza recursiva de `artifacts/e2-publicacao-local` (`blocked by policy`), que contém cópias de schema/migrations sem dados pessoais.

---

## E3. Meia do regime antigo no serviço e no admin (G3)

### Tarefa 6: Serviço de kit/modalidade

**Files:**
- Modify: `BackEnd/src/services/inscricao-kit-modalidade.service.ts` (select ~:150-160; regras :209-222)
- Modify: `BackEnd/src/services/__tests__/inscricao-kit-modalidade.service.test.ts`
- Create: `BackEnd/src/modules/tipos-inscricao/__tests__/meia-regime-antigo.integration.test.ts`

- [x] **Passo 1: testes unitários que falham** (novo `describe` no fim do arquivo, usando `inscricaoBase`, `mocks`, `categoria10` que já existem):

```ts
  describe('meia do regime antigo (Spec D-P5)', () => {
    const meiaAntiga = (overrides: Record<string, unknown> = {}) =>
      inscricaoBase({ tipoInscricao: 'MEIA_IDOSO', meiaRegimeAntigo: true, itensKit: [], ...overrides });

    it('recusa itens com 409 MEIA_REGIME_ANTIGO_SEM_ITENS', async () => {
      mocks.tx.inscricao.findUnique.mockResolvedValue(meiaAntiga());
      await expect(editarKitEModalidade({
        inscricaoId: 'inscricao-1', adminId: 'admin-1',
        itens: [{ itemKitId: 'item-camiseta', tamanho: 'M', presente: true }],
      })).rejects.toEqual(expect.objectContaining({ code: 'MEIA_REGIME_ANTIGO_SEM_ITENS', statusCode: 409 }));
      expect(mocks.tx.inscricaoItemKit.create).not.toHaveBeenCalled();
    });

    it('recusa troca de tamanho', async () => {
      mocks.tx.inscricao.findUnique.mockResolvedValue(meiaAntiga());
      await expect(editarKitEModalidade({ inscricaoId: 'inscricao-1', adminId: 'admin-1', itens: [], tamanhoKit: 'G' }))
        .rejects.toEqual(expect.objectContaining({ code: 'MEIA_REGIME_ANTIGO_SEM_ITENS' }));
    });

    it('não se aplica a meia com itens, a meia sem a marca, nem à mudança só de modalidade', async () => {
      const casos = [
        { inscricao: meiaAntiga({ itensKit: [{ id: 'iik-1', itemKitId: 'item-camiseta', tamanho: 'M' }] }), entrada: { itens: [] as never[], tamanhoKit: 'G' } },
        { inscricao: meiaAntiga({ meiaRegimeAntigo: false }), entrada: { itens: [] as never[], tamanhoKit: 'G' } },
        { inscricao: meiaAntiga(), entrada: { itens: [] as never[], categoriaId: categoria10.id } },
      ];
      for (const { inscricao, entrada } of casos) {
        mocks.tx.inscricao.findUnique.mockResolvedValue(inscricao);
        const erro = await editarKitEModalidade({ inscricaoId: 'inscricao-1', adminId: 'admin-1', ...entrada }).catch((e: unknown) => e);
        expect((erro as { code?: string } | undefined)?.code).not.toBe('MEIA_REGIME_ANTIGO_SEM_ITENS');
      }
    });
  });
```

Run: `cd BackEnd && npx vitest run src/services/__tests__/inscricao-kit-modalidade.service.test.ts` → os dois primeiros falham.

- [x] **Passo 2: teste de integração que falha** (banco de testes recriado na Tarefa 5):

```ts
// BackEnd/src/modules/tipos-inscricao/__tests__/meia-regime-antigo.integration.test.ts
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { disconnectDatabase } from '../../../config/database.js';
import { editarKitEModalidade } from '../../../services/inscricao-kit-modalidade.service.js';
import { db, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { cenarioKit, cpfValido } from './vinculo.fixtures.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
type Cenario = Awaited<ReturnType<typeof cenarioKit>>;

async function meiaIdoso(c: Cenario, meiaRegimeAntigo: boolean) {
  const n = randomUUID().slice(0, 8);
  const dados: Prisma.InscricaoUncheckedCreateInput = {
    eventoId: c.evento.id, categoriaId: c.evento.categoriaId, kitId: c.kit.id, nomeAtleta: `Atleta ${n}`, cpf: cpfValido(),
    email: `regime-${n}@example.test`, telefone: '61999999999', dataNascimento: new Date('1950-01-01'), sexo: 'NAO_INFORMAR',
    valorInscricao: 5000, valorFinal: 5000, status: 'CONFIRMADA', tipoVaga: 'VENDA', tipoInscricao: 'MEIA_IDOSO', meiaRegimeAntigo,
  };
  return db.inscricao.create({ data: dados });
}

suite('meia do regime antigo: serviço e gatilho (Spec D-P5)', () => {
  afterAll(async () => { await limparFixtures(); await disconnectDatabase(); });

  it('marcada e sem itens: itens dão 409, só a modalidade muda, e o banco recusa INSERT direto', async () => {
    const c = await cenarioKit();
    const inscricao = await meiaIdoso(c, true);
    const outra = await db.categoria.create({ data: { eventoId: c.evento.id, nome: '10 km', distancia: '10 km' } });
    const base = { inscricaoId: inscricao.id, adminId: c.admin.id };
    await expect(editarKitEModalidade({ ...base, itens: [{ itemKitId: c.itemCamiseta.id, tamanho: 'P', presente: true }] }))
      .rejects.toMatchObject({ code: 'MEIA_REGIME_ANTIGO_SEM_ITENS', statusCode: 409 });
    await editarKitEModalidade({ ...base, categoriaId: outra.id, itens: [] });
    expect(await db.inscricao.findUniqueOrThrow({ where: { id: inscricao.id }, include: { itensKit: true } }))
      .toMatchObject({ categoriaId: outra.id, itensKit: [] });
    await expect(db.inscricaoItemKit.create({ data: { inscricaoId: inscricao.id, itemKitId: c.itemCamiseta.id, tamanho: 'P' } }))
      .rejects.toThrow(/ITENS_NAO_PERMITIDOS_MEIA_REGIME_ANTIGO/);
  });

  it('meia nova (sem a marca) aceita itens', async () => {
    const c = await cenarioKit();
    const inscricao = await meiaIdoso(c, false);
    await editarKitEModalidade({ inscricaoId: inscricao.id, adminId: c.admin.id, itens: [{ itemKitId: c.itemCamiseta.id, tamanho: 'P', presente: true }] });
    expect(await db.inscricaoItemKit.count({ where: { inscricaoId: inscricao.id } })).toBe(1);
  });

  it('meia convertida com itens (como a da decisão judicial) fica sem a marca e troca a medida', async () => {
    const c = await cenarioKit({ medidas: [{ nome: 'P', total: 5, usada: 1 }, { nome: 'M', total: 5 }] });
    const inscricao = await meiaIdoso(c, false);
    await db.inscricaoItemKit.create({ data: { inscricaoId: inscricao.id, itemKitId: c.itemCamiseta.id, tamanho: 'P' } });
    await editarKitEModalidade({ inscricaoId: inscricao.id, adminId: c.admin.id, itens: [{ itemKitId: c.itemCamiseta.id, tamanho: 'M', presente: true }] });
    expect(await db.inscricaoItemKit.findFirstOrThrow({ where: { inscricaoId: inscricao.id } })).toMatchObject({ tamanho: 'M' });
  });
});
```

Run: INTEGRACAO `src/modules/tipos-inscricao/__tests__/meia-regime-antigo.integration.test.ts` → o primeiro falha (o serviço não recusa; o erro vem do gatilho como 500/erro de banco, não como `MEIA_REGIME_ANTIGO_SEM_ITENS`).

- [x] **Passo 3: implementar.** No `select` da inscrição em `editarKitEModalidade`, acrescentar `meiaRegimeAntigo: true,` ao lado de `tipoInscricao: true`. Depois do bloco `if (meiaEntrada && ...)` (hoje :217-222), acrescentar:

```ts
    // Meia do regime antigo (convertida sem itens, Spec D-P5): só a modalidade muda. O gatilho impedir_itens_economica garante o mesmo no banco.
    if (inscricao.meiaRegimeAntigo && inscricao.itensKit.length === 0 && (input.itens.length > 0 || input.tamanhoKit !== undefined)) {
      throw new InscricaoKitModalidadeError(
        'Esta meia-entrada foi vendida sem itens do kit; somente a modalidade pode ser alterada.',
        'MEIA_REGIME_ANTIGO_SEM_ITENS',
        409,
      );
    }
```
  Se `itensKit` não estiver no `select`, o `tsc` acusa: inclua `itensKit: { select: { id: true } }` mantendo o que já é selecionado.

- [x] **Passo 4: rodar e ver passar** os dois comandos acima e `npx tsc --noEmit`.
- [x] **Passo 5: conferir que ninguém mais grava a marca:** `grep -rn "meiaRegimeAntigo\|meia_regime_antigo" BackEnd/src --include=*.ts | grep -v __tests__` → só o serviço (leitura). Registre a saída na entrega.

### Tarefa 7: Modal de edição no admin

**Files:**
- Modify: `frontEnd/src/app/admin/eventos/[id]/inscritos/_components/ModalEditarKit.tsx` (:55-65 e :126-127)

A listagem admin usa `include` (`inscricoes.routes.ts` ~:1516), então `meiaRegimeAntigo` já vem na resposta depois do `prisma generate`.

- [x] **Passo 1:** em `interface InscricaoParaEdicao`, acrescentar `meiaRegimeAntigo?: boolean;`.
- [x] **Passo 2:** trocar as linhas :126-127 por:
```tsx
  // Sem itens de kit, só a modalidade muda: a Econômica, as inscrições sem tipo (meias antigas) e a meia do regime antigo
  // convertida sem itens (o servidor recusa itens nela com MEIA_REGIME_ANTIGO_SEM_ITENS).
  const meiaRegimeAntigoSemItens = inscricao.meiaRegimeAntigo === true && (inscricao.itensKit?.length ?? 0) === 0;
  const editaSomenteModalidade = ehEconomica(inscricao) || ehLegadaSemTipo(inscricao) || meiaRegimeAntigoSemItens;
```
- [x] **Passo 3:** `cd frontEnd && npx tsc --noEmit && npm run lint` → sem erros novos.

**Aceite da E3:** comandos da tabela de etapas; o Revisor confere que o texto do erro não tem travessão.

---

**Revisão independente E3 (11/12): aprovada.** 26/26 unitários e 3/3 integrações; frontend typecheck 0, lint do modal 0 e diff check 0. Revisor também executou GET/PATCH reais no Fastify: flag presente na listagem; itens em meia marcada retornam 409 com o código esperado e sem mudanças; só modalidade retorna 200; meia nova aceita itens. Teste do componente com happy-dom/Testing Library comprovou os campos visíveis e os payloads, inclusive edição de medida da meia com itens. Lint global permanece no baseline (34 erros/45 avisos). Fixture nova ganhou medidas P/M exigidas pelo serviço, sem alterar fixtures compartilhadas ou migrations.

## E4. Legada não volta a ocupar vaga

### Tarefa 8: `PUT /:id/confirmar` recusa legada fora da reserva (D-P8)

**Files:**
- Modify: `BackEnd/src/modules/inscricoes/inscricoes.routes.ts` (:1903-1909)
- Create: `BackEnd/src/modules/inscricoes/__tests__/confirmar-legada.integration.test.ts`

- [x] **Passo 1: testes que falham**

```ts
// BackEnd/src/modules/inscricoes/__tests__/confirmar-legada.integration.test.ts
import { randomUUID } from 'node:crypto';
import type { Prisma, StatusInscricao } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../../app.js';
import { disconnectDatabase } from '../../../config/database.js';
import { cenarioKit, cpfValido } from '../../tipos-inscricao/__tests__/vinculo.fixtures.js';
import { chamar, db, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
type Cenario = Awaited<ReturnType<typeof cenarioKit>>;
const EM_RESERVA: StatusInscricao[] = ['RESERVADA', 'PENDENTE_PAGAMENTO', 'AGUARDANDO_CONFIRMACAO'];

async function inscrever(c: Cenario, status: StatusInscricao, legada: boolean) {
  const n = randomUUID().slice(0, 8);
  const dados: Prisma.InscricaoUncheckedCreateInput = {
    eventoId: c.evento.id, categoriaId: c.evento.categoriaId, kitId: c.kit.id, nomeAtleta: `Atleta ${n}`, cpf: cpfValido(),
    email: `confirmar-${n}@example.test`, telefone: '61999999999', dataNascimento: new Date('1990-01-01'), sexo: 'NAO_INFORMAR',
    valorInscricao: 5000, valorFinal: 5000, status, tipoVaga: 'VENDA',
    ...(legada ? { tipoInscricao: null, tipoPrecoKit: 'MEIA' as const, categoriaEspecialKit: 'prof_saude' } : { tipoInscricao: 'INTEIRA' as const }),
    ...(EM_RESERVA.includes(status) ? { reservaExpiraEm: new Date(Date.now() + 15 * 60_000) } : {}),
  };
  return db.inscricao.create({ data: dados });
}

async function ocupacao(c: Cenario) {
  const cotas = await db.kitTipoInscricao.findMany({ where: { kitId: c.kit.id }, orderBy: { tipo: 'asc' }, select: { tipo: true, reservadas: true, confirmadas: true } });
  const [{ o }] = await db.$queryRaw<Array<{ o: number }>>`SELECT ocupacao_venda_evento(${c.evento.id})::int AS o`;
  return { cotas, evento: o };
}

suite.sequential('PUT /api/inscricoes/:id/confirmar com legada (Spec D-P8)', () => {
  beforeAll(async () => { await app.ready(); });
  afterAll(async () => { await limparFixtures(); await app.close(); await disconnectDatabase(); });

  it('legada RESERVA_EXPIRADA: 409 LEGADA_NAO_REATIVAVEL e nada muda', async () => {
    const c = await cenarioKit();
    const legada = await inscrever(c, 'RESERVA_EXPIRADA', true);
    const antes = await ocupacao(c);
    const resposta = await chamar('PUT', `/api/inscricoes/${legada.id}/confirmar`, { usuario: c.admin });
    expect(resposta.status, JSON.stringify(resposta.body)).toBe(409);
    expect(resposta.body.code).toBe('LEGADA_NAO_REATIVAVEL');
    expect((await db.inscricao.findUniqueOrThrow({ where: { id: legada.id } })).status).toBe('RESERVA_EXPIRADA');
    expect(await ocupacao(c)).toEqual(antes);
  });

  it('legada ainda em reserva (PENDENTE_PAGAMENTO) é confirmada como antes', async () => {
    const c = await cenarioKit();
    const legada = await inscrever(c, 'PENDENTE_PAGAMENTO', true);
    const resposta = await chamar('PUT', `/api/inscricoes/${legada.id}/confirmar`, { usuario: c.admin });
    expect(resposta.status, JSON.stringify(resposta.body)).toBe(200);
    expect((await db.inscricao.findUniqueOrThrow({ where: { id: legada.id } })).status).toBe('CONFIRMADA');
  });

  it('venda com tipo expirada mantém o comportamento atual: recaptura a cota e confirma', async () => {
    const c = await cenarioKit();
    const inteira = await inscrever(c, 'RESERVA_EXPIRADA', false);
    const resposta = await chamar('PUT', `/api/inscricoes/${inteira.id}/confirmar`, { usuario: c.admin });
    expect(resposta.status, JSON.stringify(resposta.body)).toBe(200);
    expect(await db.kitTipoInscricao.findUniqueOrThrow({ where: { kitId_tipo: { kitId: c.kit.id, tipo: 'INTEIRA' } }, select: { confirmadas: true } }))
      .toEqual({ confirmadas: 1 });
  });
});
```

Run: INTEGRACAO `src/modules/inscricoes/__tests__/confirmar-legada.integration.test.ts` → o primeiro falha (hoje confirma com 200).

- [x] **Passo 2: implementar.** Em `inscricoes.routes.ts`, logo depois de `const jaOcupavaReservaGeral = [...]...includes(estadoAtual.status);`:

```ts
        // Legada (meia antiga sem tipo, D11) não tem cota: fora da reserva ativa não volta a ocupar vaga (Spec D-P8).
        if (estadoAtual.tipoVaga === 'VENDA' && estadoAtual.tipoInscricao === null && !jaOcupavaReservaGeral) {
          throw new KitLoteError('Inscrição de meia antiga sem tipo não pode ser reativada.', 'LEGADA_NAO_REATIVAVEL', 409);
        }
```
  e trocar o comentário seguinte (`// So venda com tipo consome cota; legada e cortesia seguem sem reserva do tipo.`) por `// So venda com tipo consome cota; cortesia segue sem reserva do tipo.` O `catch` da rota já devolve `KitLoteError` com o `statusCode` e o `code`.

- [x] **Passo 3: rodar e ver passar.**

### Tarefa 9: Pagamento tardio de legada expirada é estornado (D-P10)

**Files:**
- Modify: `BackEnd/src/services/payment-confirmation.service.ts` (:94-116, :743-747, :939-943)
- Create: `BackEnd/src/modules/tipos-inscricao/__tests__/pagamento-tardio-legada.integration.test.ts`

- [x] **Passo 1: testes que falham** (mesmo padrão de `economica-liga-desliga.integration.test.ts:319-332`; o simulador de pagamento registra a cobrança, então o estorno é real)

```ts
// BackEnd/src/modules/tipos-inscricao/__tests__/pagamento-tardio-legada.integration.test.ts
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { disconnectDatabase } from '../../../config/database.js';
import { confirmarPagamentoAprovado } from '../../../services/payment-confirmation.service.js';
import { finalizarPedidoNaoPago } from '../../../services/unpaid-finalization.service.js';
import { criarPedido, criarUsuario, db, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { cenarioKit, cpfValido, criarPagamentoDoPedido } from './vinculo.fixtures.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
type Cenario = Awaited<ReturnType<typeof cenarioKit>>;

/** Pedido aguardando pagamento com uma inscrição em reserva (legada ou Inteira), no valor do pedido (10000). */
async function pedidoComInscricao(c: Cenario, legada: boolean) {
  const comprador = await criarUsuario('ATLETA');
  const pedidoId = await criarPedido({ eventoId: c.evento.id, compradorId: comprador.id });
  await db.pedido.update({ where: { id: pedidoId }, data: { status: 'AGUARDANDO_PAGAMENTO' } });
  const n = randomUUID().slice(0, 8);
  const dados: Prisma.InscricaoUncheckedCreateInput = {
    pedidoId, eventoId: c.evento.id, categoriaId: c.evento.categoriaId, kitId: c.kit.id, nomeAtleta: `Atleta ${n}`, cpf: cpfValido(),
    email: `tardio-${n}@example.test`, telefone: '61999999999', dataNascimento: new Date('1990-01-01'), sexo: 'NAO_INFORMAR',
    valorInscricao: 10000, valorFinal: 10000, status: 'PENDENTE_PAGAMENTO', tipoVaga: 'VENDA', reservaExpiraEm: new Date(Date.now() + 15 * 60_000),
    ...(legada ? { tipoInscricao: null, tipoPrecoKit: 'MEIA' as const, categoriaEspecialKit: 'prof_saude' } : { tipoInscricao: 'INTEIRA' as const }),
  };
  const inscricao = await db.inscricao.create({ data: dados });
  return { pedidoId, inscricao };
}

async function expirar(pedidoId: string) {
  await finalizarPedidoNaoPago({ pedidoId, motivo: 'RESERVA_EXPIRADA', skipGatewayPreflight: true });
  await db.pedido.update({ where: { id: pedidoId }, data: { expiraEm: new Date(Date.now() - 60_000) } });
}

async function ocupacao(c: Cenario) {
  const cotas = await db.kitTipoInscricao.findMany({ where: { kitId: c.kit.id }, orderBy: { tipo: 'asc' }, select: { tipo: true, reservadas: true, confirmadas: true } });
  const [{ o }] = await db.$queryRaw<Array<{ o: number }>>`SELECT ocupacao_venda_evento(${c.evento.id})::int AS o`;
  return { cotas, evento: o };
}

suite('pagamento tardio de legada (Spec D-P10)', () => {
  afterAll(async () => { await limparFixtures(); await disconnectDatabase(); });

  it('legada expirada: não reativa, não ocupa vaga e estorna uma única vez mesmo com o aviso repetido', async () => {
    const c = await cenarioKit();
    const { pedidoId, inscricao } = await pedidoComInscricao(c, true);
    await expirar(pedidoId);
    expect((await db.inscricao.findUniqueOrThrow({ where: { id: inscricao.id } })).status).toBe('RESERVA_EXPIRADA');
    const antes = await ocupacao(c);
    const pagamento = await criarPagamentoDoPedido(pedidoId);

    const primeiro = await confirmarPagamentoAprovado({ pagamentoId: pagamento.id, gatewayStatus: 'approved' });
    expect(primeiro).toMatchObject({ confirmado: false, motivo: 'PAGAMENTO_TARDIO_SEM_VAGA_REEMBOLSADO' });
    await confirmarPagamentoAprovado({ pagamentoId: pagamento.id, gatewayStatus: 'approved' }).catch(() => undefined);

    expect((await db.inscricao.findUniqueOrThrow({ where: { id: inscricao.id } })).status).toBe('RESERVA_EXPIRADA');
    expect(await ocupacao(c)).toEqual(antes);
    expect(await db.paymentOperation.count({ where: { pagamentoId: pagamento.id } })).toBe(1);
  });

  it('legada ainda em reserva é confirmada normalmente', async () => {
    const c = await cenarioKit();
    const { pedidoId, inscricao } = await pedidoComInscricao(c, true);
    const pagamento = await criarPagamentoDoPedido(pedidoId);
    await confirmarPagamentoAprovado({ pagamentoId: pagamento.id, gatewayStatus: 'approved' });
    expect((await db.inscricao.findUniqueOrThrow({ where: { id: inscricao.id } })).status).toBe('CONFIRMADA');
  });

  it('venda com tipo expirada mantém o comportamento atual (com cota livre, confirma)', async () => {
    const c = await cenarioKit();
    const { pedidoId, inscricao } = await pedidoComInscricao(c, false);
    await expirar(pedidoId);
    const pagamento = await criarPagamentoDoPedido(pedidoId);
    await confirmarPagamentoAprovado({ pagamentoId: pagamento.id, gatewayStatus: 'approved' });
    expect((await db.inscricao.findUniqueOrThrow({ where: { id: inscricao.id } })).status).toBe('CONFIRMADA');
  });
});
```

Run: INTEGRACAO `src/modules/tipos-inscricao/__tests__/pagamento-tardio-legada.integration.test.ts` → o primeiro falha (hoje a legada volta a CONFIRMADA). Se o terceiro falhar já antes da mudança, é comportamento atual diferente do suposto: pare e reporte (não ajuste o código para fazê-lo passar).

- [x] **Passo 2: implementar.**
  1. `isCapacidadeComercialError`: acrescentar `|| error.message.includes('LEGADA_NAO_REATIVAVEL')`.
  2. `prepararVagaGeralParaConfirmacaoTardia`: o parâmetro passa a ser `inscricao: { status: string; kitId: string | null; tipoVaga: TipoVaga; tipoInscricao: TipoInscricao | null }` (importar `TipoVaga` de `@prisma/client` se ainda não estiver). Logo depois do `if (!STATUS_REATIVAVEIS_APOS_APROVACAO...) return;`:
     ```ts
     // Legada (meia antiga sem tipo, D11) não tem cota e não volta a ocupar vaga: o pagamento tardio é estornado pelo
     // mesmo caminho do "sem vaga" (Spec D-P10). O throw desfaz a transação, então a inscrição continua expirada.
     if (inscricao.tipoVaga === 'VENDA' && inscricao.tipoInscricao === null) throw new Error('LEGADA_NAO_REATIVAVEL');
     ```
     e trocar o comentário seguinte para `// Inscrição sem kit não consome cota; a venda com tipo reserva de novo.`
  3. Nas duas chamadas (:743 e :939), acrescentar `tipoVaga: inscricao.tipoVaga` e `tipoVaga: pagamento.inscricao!.tipoVaga`, respectivamente. Se o `tsc` acusar que `tipoVaga` não está carregado em `pagamento.inscricao`, inclua-o no select/include correspondente.

- [x] **Passo 3: rodar e ver passar**, mais `npx tsc --noEmit`, mais a regressão do pagamento tardio existente: INTEGRACAO `src/modules/kits/__tests__/economica-liga-desliga.integration.test.ts`.

**Aceite da E4:** comandos da tabela de etapas. O Revisor confere que nenhum outro caminho reativa legada: `grep -n "STATUS_REATIVAVEIS_APOS_APROVACAO\|RESERVA_EXPIRADA" BackEnd/src/services/payment-confirmation.service.ts BackEnd/src/modules/inscricoes/inscricoes.routes.ts`.

**Achados da revisão de 11/12 (Implementação; corrigidos e revalidados):**
- Pagamento tardio, por pedido e avulso: a recusa da legada deve ocorrer sobre o estado lido sob lock **antes** da confirmação de identidade e do UPDATE provisório para CONFIRMADA. O revisor reproduziu `P2002` antes do estorno quando uma nova venda ativa já usa o mesmo CPF/evento. Acrescentar regressões desses dois caminhos, com estorno integral uma única vez, status e ocupação preservados.
- Confirmação administrativa: a leitura inicial e o UPDATE precisam impedir a reativação após uma expiração concorrente do pedido. O revisor reproduziu HTTP 200 com inscrição CONFIRMADA e pedido EXPIRADO. Acrescentar controle de estado/serialização e uma regressão determinística com dois clientes PostgreSQL; o resultado exigido é 409 e legada ainda RESERVA_EXPIRADA, sem pagamento processado.

---

**Revisão independente E4 (11/12): aprovada.** Regressões RED reproduziram duas falhas P2002 (pedido/avulsa com CPF já ativo) e HTTP 200 indevido na corrida de expiração. Implementador: 44/44 em 12,36 s; Revisor: 44/44 no PostgreSQL Docker em 14,04 s, sem skips, incluindo os três cenários novos. Backend typecheck e diff check 0. Guarda antecipada usa estado atual antes da identidade/UPDATE; confirmação administrativa condiciona a gravação à reserva ainda ativa, com 409 antes de efeitos do pagamento. Recaptura de cota das vendas com tipo manteve a ordem anterior. Logs: `logs/e4-cpf-red.log`, `logs/e4-corrida-red.log`, `logs/e4-corrigida-green.log`.

## E5. Rótulo de kit antigo por id (D-P9)

**Adendo de revisão de 11/12 — Arquiteto:** além da classificação por id, versionar os payloads de inscrições para `inscricoes:usuario:v7` e `inscricoes:evento:v7` em `BackEnd/src/services/inscricoes-cache.service.ts`. Preservar TTLs, parâmetros e a chave compartilhada `inscricoes:evento:<id>:version`, usada pela main e pela v2 na invalidação administrativa. As entradas v6 expiram normalmente; não limpar o Redis globalmente. Cobrir em integração, para admin e atleta: JSON v6 realista pré-existente permanece no Redis; primeira chamada v2 entrega rótulo correto e preenche v7; segunda chamada usa v7; invalidação normal força recomposição. O revisor comprovou que as chaves v6 anteriores devolviam HTTP 200 com rótulo ausente nas duas rotas. Restaurar também o `kit: { select: { nome: true } }` explícito na seleção do PDV para preservar o contrato existente dessa resposta. Incluir os arquivos e os testes correspondentes no escopo da Tarefa 10.

### Tarefa 10: Lista fixa de ids no lugar do nome do kit

**Files:**
- Modify: `BackEnd/src/modules/tipos-inscricao/tipo-inscricao.ts` (:21-52 e :74-93)
- Modify: `BackEnd/src/modules/inscricoes/inscricoes.routes.ts` (import :13; filtro :1485-1487)
- Modify: `BackEnd/src/services/admin-metrics.service.ts` (:313-314)
- Modify: `BackEnd/src/modules/tipos-inscricao/__tests__/tipo-inscricao.test.ts` (describe "kits antigos por nome", :22-74; literais sem `kitId`, :11-14)
- Modify: `BackEnd/src/modules/inscricoes/__tests__/listagem-tipo.integration.test.ts` (:97-105, :131-154, :156-203 e casos novos)

- [x] **Passo 1: testes unitários que falham.** Em `tipo-inscricao.test.ts`, importar também `filtroKitAntigoPorId, KITS_LEGADO_IDOSO, KITS_LEGADO_PCD`; nos literais de `tipoExibicao` do teste "tipo novo, legado prof_saude e legado sem categoria" acrescentar `kitId: null`. Substituir os casos do describe "kits antigos por nome" (mantendo "conta como meia..." e "a tabela da prestação...") por:

```ts
  describe('kits antigos por id (LEGADO_KIT_IDOSO, Spec D-P9)', () => {
    const [KIT_JINGLE, KIT_NUMBER] = KITS_LEGADO_IDOSO;
    const inteira = (kitId: string | null, tipoVaga: 'VENDA' | 'CORTESIA' = 'VENDA') => ({ tipoInscricao: 'INTEIRA' as const, tipoVaga, kitId });

    it('a lista é a de produção em 10/12: dois kits de idoso e nenhum de PcD', () => {
      expect([...KITS_LEGADO_IDOSO]).toEqual(['cmp4df16f0082hm46suzdk9cl', 'cmpe7sycr00dfpxpzuxr0evww']);
      expect([...KITS_LEGADO_PCD]).toEqual([]);
    });

    it('INTEIRA de venda num kit da lista vira Meia Idoso, qualquer que seja o nome', () => {
      expect(tipoExibicao(inteira(KIT_JINGLE))).toBe('LEGADO_KIT_IDOSO');
      expect(tipoExibicao(inteira(KIT_NUMBER))).toBe('LEGADO_KIT_IDOSO');
      expect(rotuloTipoInscricao('LEGADO_KIT_IDOSO', 'VENDA')).toBe('Meia Idoso');
      expect(rotuloTipoInscricao('LEGADO_KIT_PCD', 'VENDA')).toBe('Meia PcD');
    });

    it('kit fora da lista, cortesia, inscrição sem kit e outros tipos não são afetados', () => {
      expect(tipoExibicao(inteira('kit-novo-com-idoso-no-nome'))).toBe('INTEIRA');
      expect(tipoExibicao(inteira(null))).toBe('INTEIRA');
      expect(tipoExibicao(inteira(KIT_JINGLE, 'CORTESIA'))).toBe('INTEIRA');
      expect(rotuloTipoInscricao(tipoExibicao(inteira(KIT_JINGLE, 'CORTESIA')), 'CORTESIA')).toBe('Cortesia');
      expect(tipoExibicao({ tipoInscricao: 'MEIA_IDOSO', tipoVaga: 'VENDA', kitId: 'kit-geral' })).toBe('MEIA_IDOSO');
      expect(tipoExibicao({ tipoInscricao: 'SOLIDARIA', tipoVaga: 'VENDA', kitId: KIT_JINGLE })).toBe('SOLIDARIA');
    });

    it('os filtros do banco usam a mesma lista; o de Inteira não perde cortesia nem inscrição sem kit', () => {
      const todos = [...KITS_LEGADO_IDOSO, ...KITS_LEGADO_PCD];
      expect(filtroPorTipoExibicao('MEIA_IDOSO')).toEqual({ OR: [
        { tipoInscricao: 'MEIA_IDOSO' }, { tipoInscricao: 'INTEIRA', tipoVaga: 'VENDA', kitId: { in: [...KITS_LEGADO_IDOSO] } },
      ] });
      expect(filtroPorTipoExibicao('MEIA_PCD')).toEqual({ OR: [
        { tipoInscricao: 'MEIA_PCD' }, { tipoInscricao: 'INTEIRA', tipoVaga: 'VENDA', kitId: { in: [...KITS_LEGADO_PCD] } },
      ] });
      expect(filtroPorTipoExibicao('INTEIRA')).toEqual({ tipoInscricao: 'INTEIRA', OR: [
        { tipoVaga: 'CORTESIA' }, { kitId: null }, { kitId: { notIn: todos } },
      ] });
      expect(filtroKitAntigoPorId).toEqual({ tipoInscricao: 'INTEIRA', tipoVaga: 'VENDA', kitId: { in: todos } });
    });
  });
```

Run: `cd BackEnd && npx vitest run src/modules/tipos-inscricao/__tests__/tipo-inscricao.test.ts` → falha (imports inexistentes).

- [x] **Passo 2: implementar em `tipo-inscricao.ts`.**
  - `CamposTipoExibicao`: trocar `kit?: { nome: string } | null;` por `kitId: string | null;`.
  - `SELECT_TIPO_EXIBICAO`: trocar `kit: { select: { nome: true } }` por `kitId: true`.
  - Substituir o bloco de :33-41 (comentário, `KIT_LEGADO_IDOSO`, `KIT_LEGADO_PCD`, `nomeNormalizado`) por:
    ```ts
    // Kits especiais anteriores aos tipos (Spec Publicação v2, D-P9): o kit indicava a meia. Lista FIXA de ids de produção,
    // conferida em 10/12/2026, que nunca cresce: na v2 a meia é escolhida pelo tipo. Renomear um kit não muda o tipo exibido.
    // Essas inscrições são INTEIRA no banco (contam na cota da Inteira); só a exibição e a prestação as tratam como meia.
    // Fica de fora o kit inativo homônimo da Jingle Bells 2026 (cmp4dexkc007zhm46g53v7zwk, sem inscrições).
    export const KITS_LEGADO_IDOSO: readonly string[] = ['cmp4df16f0082hm46suzdk9cl', 'cmpe7sycr00dfpxpzuxr0evww'];
    export const KITS_LEGADO_PCD: readonly string[] = [];
    ```
  - Em `tipoExibicao`, o primeiro `if` passa a ser:
    ```ts
      if (i.tipoInscricao === 'INTEIRA' && i.tipoVaga === 'VENDA' && i.kitId) {
        if (KITS_LEGADO_IDOSO.includes(i.kitId)) return 'LEGADO_KIT_IDOSO';
        if (KITS_LEGADO_PCD.includes(i.kitId)) return 'LEGADO_KIT_PCD';
      }
    ```
    e o comentário da função vira `/** Único leitor autorizado das colunas antigas e da lista de kits antigos (Spec 3.2/D5, Publicação v2 D-P9). */`.
  - Substituir :74-93 por:
    ```ts
    // Espelho no banco da regra de `tipoExibicao` (mesma lista de ids). O filtro de Inteira trata kitId nulo à parte:
    // `kit_id NOT IN (...)` é NULL para inscrição sem kit e a esconderia.
    const inteiraDeVenda = { tipoInscricao: 'INTEIRA' as const, tipoVaga: 'VENDA' as const };
    const KITS_LEGADO = [...KITS_LEGADO_IDOSO, ...KITS_LEGADO_PCD];

    /** Inscrições Inteira de venda nos kits antigos de idoso ou PcD (histórico, antes da seleção por tipo). */
    export const filtroKitAntigoPorId = { ...inteiraDeVenda, kitId: { in: KITS_LEGADO } };

    /** Filtro do banco por tipo de exibição ("LEGADO" = toda inscrição sem tipo). Idoso e PcD incluem os kits antigos da lista. */
    export function filtroPorTipoExibicao(tipo: FiltroTipoInscricao) {
      if (tipo === 'LEGADO') return { tipoInscricao: null };
      if (tipo === 'LEGADO_PROF_SAUDE') return { tipoInscricao: null, categoriaEspecialKit: 'prof_saude' };
      if (tipo === 'LEGADO_MEIA') return { tipoInscricao: null, OR: [{ categoriaEspecialKit: null }, { categoriaEspecialKit: { not: 'prof_saude' } }] };
      if (tipo === 'MEIA_IDOSO') return { OR: [{ tipoInscricao: 'MEIA_IDOSO' as const }, { ...inteiraDeVenda, kitId: { in: [...KITS_LEGADO_IDOSO] } }] };
      if (tipo === 'MEIA_PCD') return { OR: [{ tipoInscricao: 'MEIA_PCD' as const }, { ...inteiraDeVenda, kitId: { in: [...KITS_LEGADO_PCD] } }] };
      if (tipo === 'INTEIRA') {
        return { tipoInscricao: 'INTEIRA' as const, OR: [{ tipoVaga: 'CORTESIA' as const }, { kitId: null }, { kitId: { notIn: KITS_LEGADO } }] };
      }
      return { tipoInscricao: tipo };
    }
    ```
  - `inscricoes.routes.ts`: renomear o import `filtroKitAntigoPorNome` → `filtroKitAntigoPorId`, e em :1486-1487 usar `where.AND = [filtroKitAntigoPorId];` com o comentário `// Histórico: Inteiras de venda nos kits antigos de idoso/PcD (lista fixa de ids, Spec Publicação v2 D-P9).`
  - `admin-metrics.service.ts:314`: `return tipoExibicao({ ...inscricao, tipoInscricao: inscricao.tipoInscricao ?? null, tipoVaga: inscricao.tipoVaga ?? 'VENDA', kitId: inscricao.kitId ?? null });`
  - Rodar `npx tsc --noEmit` e corrigir cada ponto apontado: consumidores que liam `kit.nome` vindo de `SELECT_TIPO_EXIBICAO` passam a selecionar `kit: { select: { nome: true } }` explicitamente; literais de `CamposTipoExibicao` em testes ganham `kitId`. Conferir que a prestação (`prestacao-de-contas.routes.ts:62`) usa `...SELECT_TIPO_EXIBICAO` (traz `kitId`).

- [x] **Passo 3: testes de integração.** Em `listagem-tipo.integration.test.ts`:
  - imports: `criarEvento, criarUsuario` de `../../pedidos/__tests__/pedido-acesso.fixtures.js`; `filtroPorTipoExibicao, KITS_LEGADO_IDOSO` de `../../tipos-inscricao/tipo-inscricao.js`.
  - helper, abaixo de `inscrever`:
    ```ts
    const [KIT_JINGLE, KIT_NUMBER] = KITS_LEGADO_IDOSO;
    /** Kit com id da lista fixa (D-P9). O id é único no banco: remove a sobra de um teste anterior antes de criar. */
    async function kitDaLista(c: Cenario, id: string, nome = 'Kit Atleta Idoso') {
      await db.inscricao.deleteMany({ where: { kitId: id } });
      await db.kit.deleteMany({ where: { id } });
      return db.kit.create({ data: { id, eventoId: c.evento.id, nome, valor: 10000, quantidadeCortesia: 5 } });
    }
    ```
  - Caso :97: renomear para `'LEGADO_KIT traz as Inteiras de venda dos kits da lista fixa'` e trocar a criação do kit por `const kitIdoso = await kitDaLista(c, KIT_NUMBER, 'Kit Idoso 60+');`.
  - Caso :131: trocar a criação do kit por `const kitIdoso = await kitDaLista(c, KIT_JINGLE, 'Kit Idoso 60+');` e o título por `'INTEIRA num kit da lista aparece como Meia Idoso na prestação, nas listagens e nos filtros, e continua na cota da Inteira'`.
  - Caso :156: `idoso` e `idosoEPcd` passam a `await kitDaLista(c, KIT_JINGLE, 'Kit Idoso')` e `await kitDaLista(c, KIT_NUMBER, 'Kit Idoso e PcD')`; `pcd` continua `novoKit('Kit PcD')` (fora da lista). Expectativas que mudam: `porId.get(emPcd.id)` → `{ tipoExibicao: 'INTEIRA', rotuloTipo: 'Inteira' }`; `idsDe('MEIA_PCD')` → `[meiaPcdNova.id]`; `idsDe('INTEIRA')` → `[emGeral.id, cortesiaIdoso.id, emPcd.id].sort()`; `idsDe('LEGADO_KIT')` → `[emIdoso.id, emIdosoEPcd.id].sort()`. Título: `'kits da lista, kit "PcD" fora da lista e "Geral" mais uma cortesia: cada inscrição cai só no filtro do próprio tipoExibicao e a soma dos filtros dá o total'`.
  - Casos novos:
    ```ts
  it('renomear o kit da lista não muda o rótulo; kit novo com "Idoso" no nome, fora da lista, é Inteira', async () => {
    const c = await cenarioKit();
    const kit = await kitDaLista(c, KIT_JINGLE);
    const antiga = await inscrever(c, { tipo: 'INTEIRA', valor: 10000, kitId: kit.id });
    const kitNovo = await db.kit.create({ data: { eventoId: c.evento.id, nome: 'Kit Idoso 60+', valor: 10000 } });
    const nova = await inscrever(c, { tipo: 'INTEIRA', valor: 10000, kitId: kitNovo.id });
    await db.kit.update({ where: { id: kit.id }, data: { nome: 'Kit Geral' } });

    const lista = (await chamar('GET', `/api/inscricoes/evento/${c.evento.id}?status=CONFIRMADA&limit=100`, { usuario: c.admin }))
      .body.inscricoes as Array<{ id: string; tipoExibicao: string; rotuloTipo: string }>;
    const porId = new Map(lista.map((i) => [i.id, i]));
    expect(porId.get(antiga.id)).toMatchObject({ tipoExibicao: 'LEGADO_KIT_IDOSO', rotuloTipo: 'Meia Idoso' });
    expect(porId.get(nova.id)).toMatchObject({ tipoExibicao: 'INTEIRA', rotuloTipo: 'Inteira' });

    const prestacao = await chamar('GET', `/api/eventos/${c.evento.id}/prestacao-de-contas`, { usuario: c.admin });
    expect(prestacao.body.kits.find((k: { id: string }) => k.id === kit.id)).toMatchObject({ vagasIdoso: 1, vagasInteiras: 0 });
    expect(prestacao.body.kits.find((k: { id: string }) => k.id === kitNovo.id)).toMatchObject({ vagasIdoso: 0, vagasInteiras: 1 });
  });

  it('INTEIRA sem kit continua no filtro Inteira (kitId nulo não some no NOT IN)', async () => {
    const admin = await criarUsuario('ADMIN');
    const evento = await criarEvento(admin.id);
    const n = randomUUID().slice(0, 8);
    const semKit = await db.inscricao.create({ data: {
      eventoId: evento.id, categoriaId: evento.categoriaId, nomeAtleta: `Atleta ${n}`, cpf: cpfValido(), email: `semkit-${n}@example.test`,
      telefone: '61999999999', dataNascimento: new Date('1990-01-01'), sexo: 'NAO_INFORMAR', valorInscricao: 5000, valorFinal: 5000,
      status: 'CONFIRMADA', tipoVaga: 'VENDA', tipoInscricao: 'INTEIRA',
    } });
    expect(await db.inscricao.count({ where: { id: semKit.id, AND: [filtroPorTipoExibicao('INTEIRA')] } })).toBe(1);
  });
    ```

- [x] **Passo 4: rodar e ver passar:** unitário de `tipo-inscricao.test.ts`, INTEGRACAO `src/modules/inscricoes/__tests__/listagem-tipo.integration.test.ts`, `npx tsc --noEmit`.
- [x] **Passo 5: nenhum uso do nome do kit para decidir tipo:**
  ```bash
  grep -rnE "contains: '(idos|pcd)'|/idos/|/pcd/|filtroKitAntigoPorNome|KIT_LEGADO_(IDOSO|PCD)\b" BackEnd/src frontEnd/src --include=*.ts --include=*.tsx
  ```
  Expected: nenhuma linha. Registrar na entrega.

---

**Revisão independente E5 (11/12): aprovada.** 25 unitários (10 de tipos e 15 de prestação) e 13 integrações (10 listagem/cache e 3 PDV), em execução própria do Revisor; integração 8,42 s, typecheck e diff check 0. Classificação por nome sem ocorrências. Rótulo e prestação são invariantes ao renomear; kit fora da lista e inscrição sem kit preservados. Achados corrigidos: cache v6 compartilhado com a main (Planejamento) e `kit.nome` retirado do PDV (Implementação). RED demonstrou três falhas; warm v6 agora recompõe v7, a segunda leitura usa v7 e a invalidação recompõe, preservando v6/TTLs/chave administrativa compartilhada. Consumidores do seletor ajustados em prestação e resumo de pedido. Logs: `logs/e5-*`.

## E6. Scripts somente leitura (pré-checagem e verificador)

### Tarefa 11: Transação de leitura, verificador no padrão de produção e soma de cotas PULADA

**Files:**
- Create: `BackEnd/src/scripts/publicacao/transacao-leitura.ts`
- Modify (reescrever): `BackEnd/src/scripts/tipos-inscricao/verificar-conversao.ts`
- Modify: `BackEnd/src/scripts/tipos-inscricao/verificacoes.ts` (:52-63)
- Modify: `BackEnd/src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts` (describe "verificador contra a linha de base")

- [x] **Passo 1: teste que falha** (no describe "verificador contra a linha de base"):

```ts
    it('soma de cotas: kit editado depois da BASE_KIT sai como PULADA; sem edição, a diferença continua divergência', async () => {
      const admin = await criarUsuario('ADMIN');
      const evento = await criarEvento(admin.id);
      const [editado, intacto] = [await criarKit(evento.id), await criarKit(evento.id)];
      kitsRelatados.push(editado.id, intacto.id);
      // Base de propósito errada (999): o kit "editado" mudou depois dela (criado agora, base de ontem); o "intacto" não (base de amanhã).
      await db.$executeRaw`INSERT INTO conversao_tipos_relatorio (kit_id, relato, detalhe, criado_em) VALUES
        (${editado.id}, 'BASE_KIT', '{"capacidadeVenda": 999, "legadas": 0}'::jsonb, now() - interval '1 day'),
        (${intacto.id}, 'BASE_KIT', '{"capacidadeVenda": 999, "legadas": 0}'::jsonb, now() + interval '1 day')`;
      const { divergencias, pulados } = await coletarDivergencias(db);
      expect(pulados).toContainEqual({ verificacao: 'soma de cotas', motivo: `kit ${editado.id} editado depois da linha de base` });
      const soma = JSON.stringify(divergencias.find((d) => d.verificacao === 'soma de cotas (fora dos relatados)')?.detalhe ?? []);
      expect(soma).toContain(intacto.id);
      expect(soma).not.toContain(editado.id);
    });
```

Run: INTEGRACAO `src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts` → falha (o kit editado aparece como divergência e não há PULADA).

- [x] **Passo 2: implementar a soma PULADA.** Em `verificacoes.ts`, substituir o comentário e o `checar('soma de cotas (fora dos relatados)', ...)` por:

```ts
  // Soma de cotas por kit contra o BASE_KIT mais recente (capacidade de venda antiga). Aplica D-E6 (Econômica desligada conta só a
  // ocupação) e exclui os relatados (EXCESSO_MEIA, ECONOMICA_DESLIGADA_SEM_PRECO). Kit editado depois da base (auditoria SALVAMENTO
  // ou kits.atualizado_em posterior) sai como PULADA: a cota mudou de propósito (Spec Publicação v2, D-P7).
  const editados = await db.$queryRaw<Array<{ kit_id: string }>>`
    WITH b AS (SELECT DISTINCT ON (kit_id) kit_id, criado_em FROM conversao_tipos_relatorio
               WHERE relato = 'BASE_KIT' AND kit_id IS NOT NULL ORDER BY kit_id, id DESC)
    SELECT b.kit_id FROM b JOIN kits k ON k.id = b.kit_id
    WHERE k.atualizado_em > b.criado_em
       OR EXISTS (SELECT 1 FROM auditoria_vagas_kit a WHERE a.kit_id = b.kit_id AND a.operacao = 'SALVAMENTO' AND a.alterado_em > b.criado_em)
    ORDER BY b.kit_id`;
  for (const e of editados) pulados.push({ verificacao: 'soma de cotas', motivo: `kit ${e.kit_id} editado depois da linha de base` });
  const kitsEditados = editados.map((e) => e.kit_id);
  await checar('soma de cotas (fora dos relatados)', db.$queryRaw<unknown[]>`
    SELECT b.kit_id, (b.detalhe->>'capacidadeVenda')::int AS capacidade_base, (b.detalhe->>'legadas')::int AS legadas, s.soma
    FROM (SELECT DISTINCT ON (kit_id) kit_id, detalhe FROM conversao_tipos_relatorio
           WHERE relato = 'BASE_KIT' AND kit_id IS NOT NULL ORDER BY kit_id, id DESC) b
    JOIN kits k ON k.id = b.kit_id
    JOIN LATERAL (SELECT COALESCE(SUM(CASE WHEN t.tipo = 'ECONOMICA' AND NOT k.economica_ligada THEN t.reservadas + t.confirmadas ELSE t.quantidade END), 0) AS soma
                  FROM kit_tipos_inscricao t WHERE t.kit_id = b.kit_id) s ON TRUE
    WHERE b.detalhe->>'capacidadeVenda' IS NOT NULL
      AND s.soma + (b.detalhe->>'legadas')::int <> (b.detalhe->>'capacidadeVenda')::int
      AND NOT (b.kit_id = ANY(${kitsEditados}::text[]))
      AND NOT EXISTS (SELECT 1 FROM conversao_tipos_relatorio r WHERE r.kit_id = b.kit_id AND r.relato IN ('EXCESSO_MEIA','ECONOMICA_DESLIGADA_SEM_PRECO'))`);
```

- [x] **Passo 3: transação de leitura** (dois usuários reais: os dois scripts):

```ts
// BackEnd/src/scripts/publicacao/transacao-leitura.ts
import { Prisma, type PrismaClient } from '@prisma/client';

// Usado pelos scripts que rodam contra produção. NÃO importa src/config: env.ts rejeita o perfil de produção
// (env do Neon + LOCAL_DEVELOPMENT do BackEnd/.env). Mesmo padrão de verificar-cpf-por-evento.ts.

/** DIRECT_URL (owner) ou DATABASE_URL. */
export function urlDoBancoDoAmbiente(): string | undefined {
  return process.env.DIRECT_URL || process.env.DATABASE_URL || undefined;
}

/** Foto consistente (RepeatableRead) e nenhuma escrita possível (READ ONLY), com statement_timeout de 60 s. */
export function emTransacaoDeLeitura<T>(db: PrismaClient, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '60000ms'");
    return fn(tx);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, maxWait: 10_000, timeout: 180_000 });
}
```

- [x] **Passo 4: reescrever `verificar-conversao.ts`:**

```ts
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { emTransacaoDeLeitura, urlDoBancoDoAmbiente } from '../publicacao/transacao-leitura.js';
import { coletarDivergencias, contagemAtualPorTipo, estoqueAtual } from './verificacoes.js';

// Somente leitura (Spec Publicação v2, D-P7): transação READ ONLY, RepeatableRead e statement_timeout. Imprime só ids e contagens.
// Saída: 0 sem divergência; 1 divergência ou falha; 2 sem URL do banco. Não importa src/config (ver transacao-leitura.ts).
const bigintComoNumero = (_chave: string, valor: unknown) => (typeof valor === 'bigint' ? Number(valor) : valor);

async function main(): Promise<number> {
  const url = urlDoBancoDoAmbiente();
  if (!url) {
    console.error('[verificar-conversao] DIRECT_URL ou DATABASE_URL nao configurada');
    return 2;
  }
  const db = new PrismaClient({ datasourceUrl: url, log: [] });
  try {
    const r = await emTransacaoDeLeitura(db, async (tx) => ({
      ...(await coletarDivergencias(tx)),
      relatorio: await tx.$queryRaw<Array<{ relato: string; total: bigint }>>`SELECT relato, COUNT(*) AS total FROM conversao_tipos_relatorio GROUP BY relato ORDER BY relato`,
      porTipo: await contagemAtualPorTipo(tx),
      estoque: await estoqueAtual(tx),
    }));
    console.table(r.relatorio.map((l) => ({ relato: l.relato, total: Number(l.total) })));
    console.table(Object.entries(r.porTipo).map(([tipo, total]) => ({ tipo, total })));
    console.table([r.estoque]);
    if (r.pulados.length > 0) {
      console.warn('[verificar-conversao] conferencias PULADAS:');
      console.table(r.pulados);
    }
    if (r.divergencias.length > 0) {
      console.error(JSON.stringify(r.divergencias, bigintComoNumero, 2));
      return 1;
    }
    console.log('[verificar-conversao] OK');
    return 0;
  } finally {
    await db.$disconnect();
  }
}

main()
  .then((codigo) => { process.exitCode = codigo; })
  .catch((erro: unknown) => {
    console.error(`[verificar-conversao] falha: ${erro instanceof Error ? erro.message.split('\n').filter(Boolean).pop() : String(erro)}`);
    process.exitCode = 1;
  });
```

- [x] **Passo 5: rodar e ver passar** INTEGRACAO `conversao.integration.test.ts` e INTEGRACAO `src/modules/kits/__tests__/economica-liga-desliga.integration.test.ts` (usa `coletarDivergencias`), mais `npx tsc --noEmit`.

### Tarefa 12: Pré-checagem da Fase 1 (D-P6, P0 a P9)

**Adendo de Planejamento P6 (11/12, Arquiteto):** substituir a consulta de lotes abertos atuais pela projeção somente leitura do estado após `20261210102000`, antes de `20261210103000` decidir ligar a Econômica. O revisor demonstrou falso OK quando um lote atual sem preço é finalizado por virada programada para outro com preço, ligando Econômica com cota menor que a ocupação. A consulta recursiva deve espelhar a ordem por kit/número, propagação de início, prioridade da data programada, quantidade acumulada, normalização de início/fim futuros e fechamento dos iniciados abertos anteriores ao maior número. Restringir a projeção aos kits candidatos cuja ocupação econômica já excede a cota, sem escrever nem alterar migrations. Arquiteto transmitiu o SQL exato ao implementador. Cobrir por clones e migrations reais: virada devida que liga e deve bloquear; kit que permanece desligado sem falso bloqueio; cadeia de viradas e critérios por data/quantidade. O snapshot usa o relógio da pré-checagem: executar imediatamente antes do deploy em janela sem virada econômica prevista no intervalo; o CHECK continua sendo a autoridade final.

**Files:**
- Create: `BackEnd/src/scripts/publicacao/pre-publicacao.verificacoes.ts`
- Create: `BackEnd/src/scripts/publicacao/pre-publicacao.ts`
- Create: `BackEnd/src/scripts/publicacao/__tests__/pre-publicacao.integration.test.ts`

As conferências leem as colunas **antigas** (estado da main). Com a v2 aplicada, P0 bloqueia e as demais saem PULADAS (as colunas podem não existir mais). Reuso: P4 chama `coletarConflitosCpfPorEvento` (`src/scripts/inscricoes/cpf-por-evento.verificacoes.ts`).

- [x] **Passo 1: testes que falham**

```ts
// BackEnd/src/scripts/publicacao/__tests__/pre-publicacao.integration.test.ts
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import type { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  FASE_1, MAIN, aplicarMigrationsAte, apagarBanco, conectar, criarBanco, harnessSuite, semGatilhosDeInscricao, urlDoBanco,
} from '../../../modules/tipos-inscricao/__tests__/migracao-harness.js';
import {
  EVENTO_ABERTO, KIT_GERAL, MUTACOES_QUE_ABORTAM, semearEventoAberto, semearRunSus,
} from '../../../modules/tipos-inscricao/__tests__/migracao-sementes.js';
import { emTransacaoDeLeitura } from '../transacao-leitura.js';
import {
  codigoDeSaida, conferirKitRunSus, executarPrePublicacao, linhasParaImpressao, type Conferencia,
} from '../pre-publicacao.verificacoes.js';

const LONGO = 600_000;
const TSX = createRequire(import.meta.url).resolve('tsx/cli');

harnessSuite('pré-checagem da Fase 1 (Spec D-P6, 6.4)', () => {
  let base: string;
  let semeado: string;
  const criados: string[] = [];

  async function clonar(template: string, comandos: string[] = []): Promise<string> {
    const nome = await criarBanco(template);
    criados.push(nome);
    if (comandos.length > 0) {
      const db = conectar(nome);
      try { await semGatilhosDeInscricao(db, comandos); } finally { await db.$disconnect(); }
    }
    return nome;
  }

  async function conferir(nome: string, producao = false): Promise<Conferencia[]> {
    const db: PrismaClient = conectar(nome);
    try { return await emTransacaoDeLeitura(db, (tx) => executarPrePublicacao(tx, { producao })); } finally { await db.$disconnect(); }
  }
  const situacao = (r: Conferencia[], codigo: string) => r.find((c) => c.codigo === codigo)!.situacao;

  function cli(script: string, url: string, args: string[] = []): number | null {
    return spawnSync(process.execPath, [TSX, script, ...args], {
      env: { ...process.env, DIRECT_URL: url, DATABASE_URL: url }, encoding: 'utf8',
    }).status;
  }

  beforeAll(async () => {
    base = await criarBanco();
    const r = aplicarMigrationsAte(base, MAIN);
    if (!r.ok) throw new Error(r.saida);
    semeado = await criarBanco(base);
    const db = conectar(semeado);
    try { await semearRunSus(db); await semearEventoAberto(db); } finally { await db.$disconnect(); }
  }, LONGO);

  afterAll(async () => {
    for (const nome of [...criados, semeado, base]) if (nome) await apagarBanco(nome);
  }, LONGO);

  it('dados conferentes: tudo OK e saída 0', async () => {
    const r = await conferir(await clonar(semeado), true);
    expect(r.filter((c) => c.situacao !== 'OK')).toEqual([]);
    expect(codigoDeSaida(r)).toBe(0);
  }, LONGO);

  const troca = (id: string, inscricaoId: string, status: string, reservaAtiva: boolean) => `INSERT INTO "inscricao_trocas_kit"
    ("id","inscricao_id","usuario_id","evento_id","kit_id","idempotency_key","preco_inteira_atual","credito_meia","valor_complemento",
     "expira_em","status","reserva_ativa","atualizado_em")
    VALUES ('${id}','${inscricaoId}','h-admin','${EVENTO_ABERTO}','${KIT_GERAL}','idem-${id}',10000,5000,5000, now(),'${status}',${reservaAtiva}, now())`;

  const CASOS: Array<[string, string[], 'BLOQUEIO' | 'AVISO', 1 | 3]> = [
    ['P1', [troca('h-troca-p1', 'h-meia-idoso', 'AGUARDANDO_PAGAMENTO', true)], 'BLOQUEIO', 1],
    ['P2', [`UPDATE "inscricoes" SET "status" = 'PENDENTE_PAGAMENTO' WHERE "id" = 'h-leg-prof'`], 'BLOQUEIO', 1],
    ['P3', [troca('h-troca-p3', 'h-meia-idoso', 'CANCELADA', false),
      `INSERT INTO "pagamentos" ("id","troca_kit_id","valor","valor_liquido","metodo_pagamento","status","atualizado_em")
       VALUES ('h-pag-p3','h-troca-p3',5000,5000,'PIX','PENDENTE', now())`], 'BLOQUEIO', 1],
    ['P4', [`UPDATE "inscricoes" SET "cpf" = '90000000004' WHERE "id" = 'h-meia-idoso'`], 'BLOQUEIO', 1],
    ['P4a', [`UPDATE "inscricoes" SET "cpf" = '900.000.000-04' WHERE "id" = 'h-meia-idoso'`], 'AVISO', 3],
    ['P5', [`UPDATE "kits" SET "quantidade" = 0 WHERE "id" = '${KIT_GERAL}'`], 'BLOQUEIO', 1],
    ['P6', [`UPDATE "kits" SET "aceita_economica" = TRUE, "quantidade_economica" = 0 WHERE "id" = '${KIT_GERAL}'`,
      `UPDATE "lotes_kit" SET "valor_economica" = 3500 WHERE "kit_id" = '${KIT_GERAL}'`,
      `UPDATE "inscricoes" SET "tipo_preco_kit" = 'ECONOMICA', "categoria_especial_kit" = NULL WHERE "id" = 'h-inteira'`], 'BLOQUEIO', 1],
    ['P7', [`UPDATE "lotes_kit" SET "finalizado_em" = now() WHERE "id" = 'h-lote-2'`], 'BLOQUEIO', 1],
    ['P8', MUTACOES_QUE_ABORTAM[1].comandos, 'BLOQUEIO', 1],
    ['P9', [`INSERT INTO "pedidos" ("id","evento_id","status","expira_em") VALUES ('h-ped-p9','${EVENTO_ABERTO}','AGUARDANDO_PAGAMENTO', now() + interval '1 hour')`], 'AVISO', 3],
  ];

  it.each(CASOS)('%s dispara com a fixture própria', async (codigo, comandos, esperada, saida) => {
    const r = await conferir(await clonar(semeado, comandos), true);
    expect(situacao(r, codigo)).toBe(esperada);
    expect(codigoDeSaida(r)).toBe(saida);
  }, LONGO);

  it('P0: migration da v2 com falha registrada bloqueia e as demais não rodam', async () => {
    const r = await conferir(await clonar(semeado, [`INSERT INTO "_prisma_migrations" ("id","checksum","migration_name","started_at","applied_steps_count")
      VALUES ('h-mig-falha','x','20261210100000_tipos_inscricao_expand', now(), 0)`]));
    expect(situacao(r, 'P0')).toBe('BLOQUEIO');
    expect(r.filter((c) => c.codigo !== 'P0').every((c) => c.situacao === 'PULADA')).toBe(true);
    expect(codigoDeSaida(r)).toBe(1);
  }, LONGO);

  it('P0: com a Fase 1 aplicada, bloqueia sem tentar ler colunas antigas', async () => {
    const nome = await clonar(semeado);
    expect(aplicarMigrationsAte(nome, FASE_1).ok).toBe(true);
    const r = await conferir(nome);
    expect(situacao(r, 'P0')).toBe('BLOQUEIO');
    expect(codigoDeSaida(r)).toBe(1);
  }, LONGO);

  it('P8: kit e evento ausentes são PULADA localmente e BLOQUEIO com --producao', async () => {
    const nome = await clonar(base);
    const db = conectar(nome);
    try { await semearEventoAberto(db); } finally { await db.$disconnect(); }
    expect(situacao(await conferir(nome, false), 'P8')).toBe('PULADA');
    const producao = await conferir(nome, true);
    expect(situacao(producao, 'P8')).toBe('BLOQUEIO');
    expect(codigoDeSaida(producao)).toBe(1);
  }, LONGO);

  it('a impressão não tem nome, CPF nem e-mail', async () => {
    const r = await conferir(await clonar(semeado, [`UPDATE "inscricoes" SET "cpf" = '90000000004' WHERE "id" = 'h-meia-idoso'`]));
    const impresso = JSON.stringify(linhasParaImpressao(r));
    for (const proibido of ['@example.test', 'Atleta ', '90000000004']) expect(impresso).not.toContain(proibido);
    expect(impresso).toContain('h-meia-idoso');
  }, LONGO);

  it('dentro da transação de leitura, qualquer escrita falha (READ ONLY)', async () => {
    const db = conectar(await clonar(semeado));
    try {
      await expect(emTransacaoDeLeitura(db, (tx) => tx.$executeRawUnsafe('CREATE TEMP TABLE h_escrita (a int)')))
        .rejects.toThrow(/read-only/i);
    } finally { await db.$disconnect(); }
  }, LONGO);

  it('concordância (Spec 8, 1f): P8 e a guarda da migration dão o mesmo veredito e o mesmo motivo', async () => {
    for (const caso of [{ motivo: null as string | null, comandos: [] as string[] }, ...MUTACOES_QUE_ABORTAM]) {
      const nome = await clonar(semeado, caso.comandos);
      const db = conectar(nome);
      let p8;
      try { p8 = await emTransacaoDeLeitura(db, (tx) => conferirKitRunSus(tx)); } finally { await db.$disconnect(); }
      expect(p8.motivo, String(caso.motivo)).toBe(caso.motivo);
      const migracao = aplicarMigrationsAte(nome, FASE_1);
      expect(migracao.ok, String(caso.motivo)).toBe(caso.motivo === null);
      if (caso.motivo) expect(migracao.saida).toContain(`(${caso.motivo})`);
    }
  }, LONGO);

  it('CLIs: códigos de saída 0, 1, 2 e 3 (pré-checagem) e 0, 1, 2 (verificador)', async () => {
    const PRE = 'src/scripts/publicacao/pre-publicacao.ts';
    const VER = 'src/scripts/tipos-inscricao/verificar-conversao.ts';
    expect(cli(PRE, urlDoBanco(await clonar(semeado)), ['--producao'])).toBe(0);
    expect(cli(PRE, urlDoBanco(await clonar(semeado, CASOS[0][1])))).toBe(1);
    expect(cli(PRE, urlDoBanco(await clonar(semeado, CASOS[9][1])))).toBe(3);
    expect(cli(PRE, '')).toBe(2);

    const convertido = await clonar(semeado);
    expect(aplicarMigrationsAte(convertido, FASE_1).ok).toBe(true);
    expect(cli(VER, urlDoBanco(convertido))).toBe(0);
    const db = conectar(convertido);
    try { await semGatilhosDeInscricao(db, [`UPDATE "inscricoes" SET "valor_final" = "valor_final" + 1 WHERE "id" = 'h-leg-prof'`]); }
    finally { await db.$disconnect(); }
    expect(cli(VER, urlDoBanco(convertido))).toBe(1);
    expect(cli(VER, '')).toBe(2);
  }, LONGO);
});
```

Observações: `CASOS[0]` é P1 e `CASOS[9]` é P9; o caso P8 usa a mutação "valor do kit". Se um INSERT de fixture acusar coluna obrigatória (por exemplo, em `pagamentos`), acrescente-a com valor neutro e registre. Se `tsx/cli` não resolver, use `resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs')`.

Run: INTEGRACAO `src/scripts/publicacao/__tests__/pre-publicacao.integration.test.ts` → falha (módulo inexistente).

- [x] **Passo 2: implementar as conferências**

```ts
// BackEnd/src/scripts/publicacao/pre-publicacao.verificacoes.ts
import { Prisma } from '@prisma/client';
import { coletarConflitosCpfPorEvento } from '../inscricoes/cpf-por-evento.verificacoes.js';

// Pré-checagem da Fase 1 (Spec Publicação v2, D-P6 e 6.4). Somente leitura; lê as colunas ANTIGAS (estado da main) e
// imprime só códigos, ids e contagens (nunca nome, CPF ou e-mail). Não importa src/config.
// RUN_SUS e as regras de P8 espelham a guarda de ajustar_kit_meia_antes_dos_tipos (20261210101000). Um teste garante que
// os dois concordam em veredito e motivo: mudou um, mude o outro.
export const RUN_SUS = { kitId: 'cmolz7bcs0001a5x6rlmp79ji', eventoId: 'cmokb4muq000cq2ksl2e9f3ee', valor: 3495, total: 691 } as const;
export const ULTIMA_DA_MAIN = '20261203103000_economica_price_only_on_lots';
const PRIMEIRA_DA_V2 = '20261210100000';
const LIMITE_IDS = 20;
const ATIVAS = Prisma.sql`('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA')`;
const EM_RESERVA = Prisma.sql`('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO')`;

export type Situacao = 'OK' | 'BLOQUEIO' | 'AVISO' | 'PULADA';
export type Conferencia = { codigo: string; descricao: string; situacao: Situacao; total: number; ids: string[] };
type DbRaw = { $queryRaw<T>(query: Prisma.Sql): Promise<T> };

const DESCRICOES: Array<[string, string]> = [
  ['P0', 'migrations: nenhuma da v2 aplicada ou com falha; ultima aplicada 20261203103000'],
  ['P1', 'trocas de kit com reserva ativa'],
  ['P2', 'legadas (e inscricoes da RUN SUS) em reserva'],
  ['P3', 'troca nao concluida com pagamento pendente, processando ou aprovado'],
  ['P4', 'CPF duplicado exato entre ativas do mesmo evento'],
  ['P4a', 'CPF duplicado so normalizado ou fora de 11 digitos (aviso)'],
  ['P5', 'ocupacao INTEIRA acima de kits.quantidade'],
  ['P6', 'Economica que sera ligada com quantidade_economica abaixo da ocupacao'],
  ['P7', 'lote finalizado sem inicio ou com inicio futuro'],
  ['P8', 'kit da RUN SUS confere com a guarda da migration'],
  ['P9', 'pedidos RASCUNHO/AGUARDANDO_PAGAMENTO com prazo vigente (aviso)'],
];
const descricao = (codigo: string) => DESCRICOES.find(([c]) => c === codigo)![1];

function conferencia(codigo: string, encontrados: string[], seHouver: 'BLOQUEIO' | 'AVISO'): Conferencia {
  return { codigo, descricao: descricao(codigo), situacao: encontrados.length > 0 ? seHouver : 'OK', total: encontrados.length, ids: encontrados.slice(0, LIMITE_IDS) };
}
async function ids(db: DbRaw, sql: Prisma.Sql): Promise<string[]> {
  return (await db.$queryRaw<Array<{ id: string }>>(sql)).map((l) => l.id);
}

async function p0(db: DbRaw): Promise<Conferencia> {
  const linhas = await db.$queryRaw<Array<{ nome: string; aplicada: boolean; desfeita: boolean }>>(Prisma.sql`
    SELECT migration_name AS nome, finished_at IS NOT NULL AS aplicada, rolled_back_at IS NOT NULL AS desfeita FROM _prisma_migrations`);
  const daV2 = linhas.filter((l) => l.nome >= PRIMEIRA_DA_V2 && !l.desfeita).map((l) => l.nome);
  const ultima = linhas.filter((l) => l.aplicada && !l.desfeita).map((l) => l.nome).sort().at(-1);
  return conferencia('P0', [...daV2, ...(ultima === ULTIMA_DA_MAIN ? [] : [`ultima aplicada: ${ultima ?? 'nenhuma'}`])], 'BLOQUEIO');
}

/** Mesmas guardas e mesmos motivos de ajustar_kit_meia_antes_dos_tipos. `motivo` null = confere (ou ausente, ver `existe`). */
export async function conferirKitRunSus(db: DbRaw): Promise<{ existe: 'AMBOS' | 'NENHUM' | 'SO_KIT' | 'SO_EVENTO'; motivo: string | null }> {
  const { kitId, eventoId, valor, total } = RUN_SUS;
  const [l] = await db.$queryRaw<Array<{ kits: number; eventos: number; motivo: string | null }>>(Prisma.sql`
    WITH k AS (SELECT * FROM kits WHERE id = ${kitId}),
         e AS (SELECT status::text AS status FROM eventos WHERE id = ${eventoId}),
         c AS (SELECT COUNT(*) AS total,
                 COUNT(*) FILTER (WHERE i.status = 'CONFIRMADA') AS confirmadas,
                 COUNT(*) FILTER (WHERE i.tipo_vaga IS DISTINCT FROM 'VENDA' OR i.tipo_preco_kit IS DISTINCT FROM 'INTEIRA'
                                    OR i.categoria_especial_kit IS NOT NULL OR i.valor_inscricao IS DISTINCT FROM ${valor}::int) AS fora_do_padrao,
                 COUNT(*) FILTER (WHERE i.status IN ${EM_RESERVA}) AS em_reserva,
                 COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM comprovacoes_meia m WHERE m.inscricao_id = i.id)) AS com_comprovacao,
                 COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM inscricao_trocas_kit t WHERE t.inscricao_id = i.id)) AS com_troca
               FROM inscricoes i WHERE i.kit_id = ${kitId})
    SELECT (SELECT COUNT(*) FROM k)::int AS kits, (SELECT COUNT(*) FROM e)::int AS eventos,
      CASE
        WHEN k.evento_id IS DISTINCT FROM ${eventoId} THEN 'kit de outro evento'
        WHEN e.status IS DISTINCT FROM 'FINALIZADO' THEN 'evento nao finalizado'
        WHEN k.valor IS DISTINCT FROM ${valor}::int THEN 'valor do kit'
        WHEN k.somente_60_mais IS NOT TRUE OR k.aceita_pcd IS NOT TRUE OR k.aceita_prof_saude IS NOT TRUE THEN 'flags de meia'
        WHEN k.quantidade_meia IS DISTINCT FROM 0 THEN 'quantidade_meia'
        WHEN k.quantidade IS NULL OR k.quantidade < c.confirmadas THEN 'quantidade'
        WHEN k.vagas_troca_reservadas_ativas IS DISTINCT FROM 0 THEN 'trocas reservadas no kit'
        WHEN c.total <> ${total}::int THEN 'total de inscricoes'
        WHEN c.fora_do_padrao > 0 THEN 'inscricao fora do padrao'
        WHEN c.em_reserva > 0 THEN 'inscricao em reserva'
        WHEN c.com_comprovacao > 0 THEN 'inscricao com comprovacao'
        WHEN c.com_troca > 0 THEN 'inscricao com troca'
      END AS motivo
    FROM c LEFT JOIN k ON TRUE LEFT JOIN e ON TRUE`);
  if (l.kits === 0 && l.eventos === 0) return { existe: 'NENHUM', motivo: null };
  if (l.kits === 0) return { existe: 'SO_EVENTO', motivo: 'evento sem o kit' };
  if (l.eventos === 0) return { existe: 'SO_KIT', motivo: 'kit sem o evento' };
  return { existe: 'AMBOS', motivo: l.motivo };
}

async function p8(db: DbRaw, producao: boolean): Promise<Conferencia> {
  const r = await conferirKitRunSus(db);
  if (r.existe === 'NENHUM') {
    // Em produção o kit tem de existir (D-P6); em banco local ou de teste a migration só relata a ausência.
    return producao ? conferencia('P8', ['kit e evento ausentes'], 'BLOQUEIO')
      : { codigo: 'P8', descricao: descricao('P8'), situacao: 'PULADA', total: 0, ids: [] };
  }
  return conferencia('P8', r.motivo ? [r.motivo] : [], 'BLOQUEIO');
}

export async function executarPrePublicacao(db: DbRaw, opcoes: { producao: boolean }): Promise<Conferencia[]> {
  const estado = await p0(db);
  if (estado.situacao === 'BLOQUEIO') {
    // Com a v2 aplicada, as colunas antigas podem não existir: as demais conferências não rodam.
    return [estado, ...DESCRICOES.slice(1).map(([codigo, desc]) => ({ codigo, descricao: desc, situacao: 'PULADA' as const, total: 0, ids: [] }))];
  }
  const cpf = await coletarConflitosCpfPorEvento(db);
  return [
    estado,
    conferencia('P1', await ids(db, Prisma.sql`SELECT id FROM inscricao_trocas_kit WHERE reserva_ativa ORDER BY id`), 'BLOQUEIO'),
    conferencia('P2', await ids(db, Prisma.sql`SELECT id FROM inscricoes WHERE status::text IN ${EM_RESERVA}
      AND ((tipo_preco_kit = 'MEIA' AND (categoria_especial_kit IS NULL OR categoria_especial_kit = 'prof_saude')) OR kit_id = ${RUN_SUS.kitId})
      ORDER BY id`), 'BLOQUEIO'),
    conferencia('P3', await ids(db, Prisma.sql`SELECT DISTINCT t.id FROM inscricao_trocas_kit t JOIN pagamentos p ON p.troca_kit_id = t.id
      WHERE t.status <> 'CONCLUIDA' AND p.status IN ('PENDENTE','PROCESSANDO','APROVADO') ORDER BY t.id`), 'BLOQUEIO'),
    conferencia('P4', cpf.filter((c) => c.tipo === 'DUPLICADO_EXATO').flatMap((c) => c.inscricaoIds), 'BLOQUEIO'),
    conferencia('P4a', cpf.filter((c) => c.tipo !== 'DUPLICADO_EXATO').flatMap((c) => c.inscricaoIds), 'AVISO'),
    // P5: a cota INTEIRA nasce de kits.quantidade e o CHECK kit_tipos_ocupacao_ate_cota recusaria ocupação maior.
    // Mapeamento da conversão: VENDA que não é Econômica, nem meia idoso/pcd, nem legada. A RUN SUS já conta como legada.
    conferencia('P5', await ids(db, Prisma.sql`SELECT k.id FROM kits k
      WHERE k.quantidade IS NOT NULL AND k.id <> ${RUN_SUS.kitId}
        AND k.quantidade < (SELECT COUNT(*) FROM inscricoes i WHERE i.kit_id = k.id AND i.tipo_vaga = 'VENDA'
          AND i.status::text IN ${ATIVAS} AND i.tipo_preco_kit <> 'ECONOMICA'
          AND NOT (i.tipo_preco_kit = 'MEIA' AND (i.categoria_especial_kit IS NULL OR i.categoria_especial_kit IN ('idoso','pcd','prof_saude'))))
      ORDER BY k.id`), 'BLOQUEIO'),
    // P6: mesmo critério de ligar de 20261210103000 (aceita_economica, lote aberto e todo lote aberto com valor_economica).
    conferencia('P6', await ids(db, Prisma.sql`SELECT k.id FROM kits k
      WHERE k.aceita_economica
        AND EXISTS (SELECT 1 FROM lotes_kit l WHERE l.kit_id = k.id AND l.finalizado_em IS NULL)
        AND NOT EXISTS (SELECT 1 FROM lotes_kit l WHERE l.kit_id = k.id AND l.finalizado_em IS NULL AND l.valor_economica IS NULL)
        AND k.quantidade_economica < (SELECT COUNT(*) FROM inscricoes i WHERE i.kit_id = k.id AND i.tipo_vaga = 'VENDA'
          AND i.tipo_preco_kit = 'ECONOMICA' AND i.status::text IN ${ATIVAS})
      ORDER BY k.id`), 'BLOQUEIO'),
    conferencia('P7', await ids(db, Prisma.sql`SELECT id FROM lotes_kit
      WHERE finalizado_em IS NOT NULL AND (inicio_em IS NULL OR inicio_em > now()) ORDER BY id`), 'BLOQUEIO'),
    await p8(db, opcoes.producao),
    conferencia('P9', await ids(db, Prisma.sql`SELECT id FROM pedidos
      WHERE status IN ('RASCUNHO','AGUARDANDO_PAGAMENTO') AND (expira_em IS NULL OR expira_em > now()) ORDER BY id`), 'AVISO'),
  ];
}

/** 1 se houver bloqueio; 3 se houver só avisos; 0 se tudo OK (PULADA não muda o código). */
export function codigoDeSaida(conferencias: Conferencia[]): 0 | 1 | 3 {
  if (conferencias.some((c) => c.situacao === 'BLOQUEIO')) return 1;
  return conferencias.some((c) => c.situacao === 'AVISO') ? 3 : 0;
}

/** Linhas impressas: só código, situação, contagem, ids e descrição. */
export function linhasParaImpressao(conferencias: Conferencia[]) {
  return conferencias.map((c) => ({ codigo: c.codigo, situacao: c.situacao, total: c.total, ids: c.ids.join(','), descricao: c.descricao }));
}
```

Armadilhas: `status::text IN (...)` evita comparar enum com lista de literais montada por `Prisma.sql`; o P0 lê `_prisma_migrations`, que só o owner lê (por isso `DIRECT_URL` vem primeiro). Os motivos de P8 precisam ser **idênticos** aos da função da migration (o teste de concordância compara o texto).

- [x] **Passo 3: o CLI**

```ts
// BackEnd/src/scripts/publicacao/pre-publicacao.ts
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { codigoDeSaida, executarPrePublicacao, linhasParaImpressao } from './pre-publicacao.verificacoes.js';
import { emTransacaoDeLeitura, urlDoBancoDoAmbiente } from './transacao-leitura.js';

// Pré-checagem da Fase 1 (Spec Publicação v2, D-P6). Somente leitura. Saída: 0 ok; 1 bloqueio ou falha; 2 sem URL; 3 só avisos.
// `--producao`: kit da RUN SUS ausente é bloqueio (P8). Não importa src/config (ver transacao-leitura.ts).
async function main(): Promise<number> {
  const url = urlDoBancoDoAmbiente();
  if (!url) {
    console.error('[pre-publicacao] DIRECT_URL ou DATABASE_URL nao configurada');
    return 2;
  }
  const producao = process.argv.includes('--producao');
  const db = new PrismaClient({ datasourceUrl: url, log: [] });
  try {
    const conferencias = await emTransacaoDeLeitura(db, (tx) => executarPrePublicacao(tx, { producao }));
    console.table(linhasParaImpressao(conferencias));
    const codigo = codigoDeSaida(conferencias);
    console.log(`[pre-publicacao] ${codigo === 0 ? 'OK' : codigo === 3 ? 'SO AVISOS' : 'BLOQUEADO'} (saida ${codigo})`);
    return codigo;
  } finally {
    await db.$disconnect();
  }
}

main()
  .then((codigo) => { process.exitCode = codigo; })
  .catch((erro: unknown) => {
    console.error(`[pre-publicacao] falha: ${erro instanceof Error ? erro.message.split('\n').filter(Boolean).pop() : String(erro)}`);
    process.exitCode = 1;
  });
```

- [x] **Passo 4: rodar e ver passar.** INTEGRACAO `src/scripts/publicacao/__tests__/pre-publicacao.integration.test.ts` e `npx tsc --noEmit`.

### Tarefa 13: Scripts npm e isolamento de `src/config`

**Files:**
- Modify: `BackEnd/package.json` (bloco de scripts, junto de `db:verificar-tipos`, :37)
- Create: `BackEnd/src/scripts/publicacao/__tests__/isolamento.test.ts`

- [x] **Passo 1: teste que falha**

```ts
// BackEnd/src/scripts/publicacao/__tests__/isolamento.test.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Estes scripts rodam contra produção com o env do Neon: src/config/env.ts rejeita esse perfil (LOCAL_DEVELOPMENT do
// BackEnd/.env, DATABASE_URL externa). Nenhum deles pode importar src/config. Os testes rodam a partir de BackEnd/.
const raiz = resolve(process.cwd(), 'src/scripts');
const fonte = (arquivo: string) => readFileSync(resolve(raiz, arquivo), 'utf8');
const importacoes = (codigo: string) => [...codigo.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]/gm)]
  .map((m) => m[1] ?? m[2]);
const ARQUIVOS = [
  'publicacao/pre-publicacao.ts', 'publicacao/pre-publicacao.verificacoes.ts', 'publicacao/transacao-leitura.ts',
  'tipos-inscricao/verificar-conversao.ts', 'tipos-inscricao/verificacoes.ts',
];
const package_ = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as { scripts: Record<string, string> };

describe.each(ARQUIVOS)('%s', (arquivo) => {
  it('não importa nada de src/config', () => {
    const modulos = importacoes(fonte(arquivo));
    expect(modulos.length).toBeGreaterThan(0);
    expect(modulos.filter((m) => /(^|\/)config\//.test(m))).toEqual([]);
  });
});

describe('CLIs de produção', () => {
  it.each(['publicacao/pre-publicacao.ts', 'tipos-inscricao/verificar-conversao.ts'])('%s abre o próprio PrismaClient e lê numa transação de leitura', (arquivo) => {
    const codigo = fonte(arquivo);
    expect(codigo).toMatch(/new PrismaClient\(\s*\{\s*datasourceUrl:/);
    expect(codigo).toMatch(/emTransacaoDeLeitura\(/);
  });
  it('a transação é READ ONLY, RepeatableRead e com statement_timeout de 60 s', () => {
    const codigo = fonte('publicacao/transacao-leitura.ts');
    expect(codigo).toMatch(/SET TRANSACTION READ ONLY/);
    expect(codigo).toMatch(/RepeatableRead/);
    expect(codigo).toMatch(/statement_timeout = '60000ms'/);
    expect(codigo).toMatch(/process\.env\.DIRECT_URL\s*\|\|\s*process\.env\.DATABASE_URL/);
  });
  it('scripts npm com a guarda certa', () => {
    expect(package_.scripts['db:verificar-tipos']).toBe('node scripts/assert-local-database.mjs && tsx src/scripts/tipos-inscricao/verificar-conversao.ts');
    expect(package_.scripts['db:verificar-tipos:production']).toBe('node scripts/assert-production-database.mjs && tsx src/scripts/tipos-inscricao/verificar-conversao.ts');
    expect(package_.scripts['db:pre-publicacao']).toBe('node scripts/assert-local-database.mjs && tsx src/scripts/publicacao/pre-publicacao.ts');
    expect(package_.scripts['db:pre-publicacao:production']).toBe('node scripts/assert-production-database.mjs && tsx src/scripts/publicacao/pre-publicacao.ts --producao');
  });
});
```

Run: `cd BackEnd && npx vitest run src/scripts/publicacao/__tests__/isolamento.test.ts` → falha só em "scripts npm".

- [x] **Passo 2:** em `BackEnd/package.json`, logo abaixo de `"db:verificar-tipos"`:
```json
    "db:verificar-tipos:production": "node scripts/assert-production-database.mjs && tsx src/scripts/tipos-inscricao/verificar-conversao.ts",
    "db:pre-publicacao": "node scripts/assert-local-database.mjs && tsx src/scripts/publicacao/pre-publicacao.ts",
    "db:pre-publicacao:production": "node scripts/assert-production-database.mjs && tsx src/scripts/publicacao/pre-publicacao.ts --producao",
```
- [x] **Passo 3: rodar e ver passar** o unitário. Conferência local (não toca produção): com o `.env` apontando para o `contapassosv2` (já na v2), `npm run db:pre-publicacao; echo $?` → `1` com P0 em BLOQUEIO e as demais PULADAS; `npm run db:verificar-tipos; echo $?` → `0`.

**Aceite da E6:** comandos da tabela de etapas. O Revisor confere que nenhuma saída imprime coluna pessoal (só `id`, códigos e contagens).

---

**Revisão independente E6 (11/12): aprovada após correção P6.** 79/79 integrações (25 pré-checagem, 20 conversão, 34 Econômica), 40,77 s na execução do Revisor; isolamento 10/10, typecheck e diff check 0. Clones com migrations reais provam as viradas por data/quantidade/cadeia e o caso que permanece desligado, sem escrita na foto dos lotes. CLIs locais: pré 1/P0 bloqueado/demais puladas, verificador 0. Harness remove bancos livres sem FORCE para evitar exigir sinalização de sessões de outra role; nenhum banco órfão. Logs `logs/e6-*`. Ensaio está sendo repetido com P6 final, substituindo o aceite parcial da pré-checagem anterior.

## E7. Regressão

### Tarefa 14: Suíte inteira e typecheck

- [x] `cd BackEnd && npm run test:docker:down && npm run test:docker:up && npm test && npm run test:docker:integration` → tudo verde (inclui `conversao`, `economica-liga-desliga`, `estrutura-colunas-antigas`, os novos de harness e os de pagamento).
- [x] `cd BackEnd && npx tsc --noEmit` e `cd frontEnd && npx tsc --noEmit && npm run lint` → sem erros novos.
- [ ] `git diff --stat` e `git status --short`: só os arquivos do mapa; nenhum `.env`, dump ou artefato. Nada em staging.
- [x] Revisão final integrada do Revisor (funcionalidade inteira contra a Spec).

---

**Regressão final 11/12:** backend unitário 105 arquivos/622 testes aprovados (14,68 s); integração PostgreSQL Docker 53 arquivos/607 testes aprovados (206,01 s), `logs/e7-integration-full-retry.log`. Primeira execução 606/607 revelou teste preexistente com contrato antigo de ativação Econômica; somente o teste foi alinhado às APIs novas de cota/preço, preservando assertivas de preço 4000→4500; direcionado 6/6. Backend/frontend typecheck 0; lint global permanece exatamente na baseline (34 erros/45 avisos, sem delta nas 115 linhas de diagnóstico). Diff do escopo limpo; whitespace em globals.css é preexistente e preservado. Índice Git vazio. Item literal “nenhum artefato” fica com pendência de higiene: revisão automática bloqueou a remoção de `artifacts/e2-publicacao-local` (228 cópias schema/migrations, sem dados pessoais). Limpeza obrigatória dos dumps/containers E8 concluída e comprovada.

## E8. Ensaio de aceite (Spec 9), executado pela sessão principal

### Tarefa 15: Ensaio com dump novo de produção

Quem executa: **a sessão principal**, não o Implementador. O dump contém dados pessoais: tudo fica numa pasta própria do scratchpad e é apagado no fim. Nenhum comando escreve em produção (o `pg_dump` só lê). Chamaremos `ENSAIO=<scratchpad>/ensaio-aceite` e `URL_E=postgresql://postgres:ensaio_local_only@127.0.0.1:55441`.

- [x] **Passo 0: limpeza prévia.** O container `cp-ensaio-v2` (ensaio de 10/12, porta 55440, com dados de produção) ainda estava rodando em 10/12. Confirmar que não está em uso e removê-lo: `docker rm -f cp-ensaio-v2`.
- [x] **Passo 1: dump** (Pedro executa, ou autoriza explicitamente a sessão principal; a URL vem do `.env.main` e não é exibida):
  `docker run --rm -v "$ENSAIO:/out" postgres:17-alpine pg_dump -Fc --no-owner -d "<DIRECT_URL de produção>" -f /out/producao.dump`
- [x] **Passo 2: container e restauração**
  ```bash
  docker run -d --name cp-ensaio-aceite -e POSTGRES_PASSWORD=ensaio_local_only -p 127.0.0.1:55441:5432 postgres:17
  MSYS_NO_PATHCONV=1 docker run --rm -v "$ENSAIO:/w" postgres:17-alpine pg_restore -f /w/producao.sql /w/producao.dump
  grep -v 'SET (pg_attver=' "$ENSAIO/producao.sql" > "$ENSAIO/producao-limpo.sql"
  MSYS_NO_PATHCONV=1 docker exec cp-ensaio-aceite psql -U postgres -c "CREATE ROLE contapassos_app NOLOGIN; CREATE ROLE cp_api_v1 LOGIN; CREATE ROLE cp_workers_v1 LOGIN; CREATE ROLE cp_whatsapp_v1 LOGIN; CREATE ROLE neondb_owner LOGIN; CREATE ROLE neon_superuser NOLOGIN; CREATE ROLE cloud_admin NOLOGIN; CREATE ROLE token_roles NOLOGIN;"
  MSYS_NO_PATHCONV=1 docker exec cp-ensaio-aceite createdb -U postgres ensaio
  MSYS_NO_PATHCONV=1 docker cp "$ENSAIO/producao-limpo.sql" cp-ensaio-aceite:/tmp/producao.sql
  MSYS_NO_PATHCONV=1 docker exec cp-ensaio-aceite psql -U postgres -d ensaio -q -f /tmp/producao.sql
  MSYS_NO_PATHCONV=1 docker exec cp-ensaio-aceite sh -c 'rm /tmp/producao.sql && createdb -U postgres -T ensaio ensaio_antes && psql -U postgres -d ensaio -c "CREATE EXTENSION dblink"'
  ```
- [x] **Passo 3: critério 1.** `cd BackEnd && DIRECT_URL=$URL_E/ensaio npx tsx src/scripts/publicacao/pre-publicacao.ts --producao; echo $?` → `0`, ou `3` só com P9/P4a. Registrar a tabela.
- [x] **Passo 4: cópias das migrations.** Desvio declarado da Spec 9 (`git archive HEAD`): as mudanças não estão commitadas e a pasta da contração é gitignorada, então as cópias saem do disco. **Recorte confirmado no adendo de 11/12:** Fase 1 até `20261214102000`; Fase 2 acrescenta somente a contração; nenhuma migration posterior:
  ```bash
  # Destinos novos. Copiar somente o conjunto que esta etapa pretende testar.
  mkdir -p "$ENSAIO/fase1/migrations"
  cp BackEnd/prisma/schema.prisma "$ENSAIO/fase1/schema.prisma"
  cp BackEnd/prisma/migrations/migration_lock.toml "$ENSAIO/fase1/migrations/"
  for pasta in BackEnd/prisma/migrations/[0-9]*; do
    nome="${pasta##*/}"
    prefixo="${nome%%_*}"
    if [[ "$prefixo" < "20261214102001" ]]; then
      cp -r "$pasta" "$ENSAIO/fase1/migrations/"
    fi
  done
  cp -r "$ENSAIO/fase1" "$ENSAIO/fase2"
  cp -r BackEnd/prisma/migrations/20261218100000_tipos_inscricao_contract "$ENSAIO/fase2/migrations/"
  ```
- [x] **Passo 5: critério 13 (atomicidade)** antes da Fase 1 de verdade:
  ```bash
  MSYS_NO_PATHCONV=1 docker exec cp-ensaio-aceite sh -c 'createdb -U postgres -T ensaio_antes ensaio_atomico && psql -U postgres -d ensaio_atomico -c "UPDATE kits SET valor = 3496 WHERE id = '"'"'cmolz7bcs0001a5x6rlmp79ji'"'"'"'
  cd BackEnd && DATABASE_URL=$URL_E/ensaio_atomico DIRECT_URL=$URL_E/ensaio_atomico npx prisma migrate deploy --schema "$ENSAIO/fase1/schema.prisma"; echo $?
  ```
  Expected: saída ≠ 0 com `CONVERSAO_ABORTADA: ajuste do kit meia nao confere (valor do kit)`. Em `ensaio_atomico`: `SELECT to_regclass('conversao_tipos_relatorio')` → NULL; `SELECT COUNT(*) FROM inscricoes WHERE kit_id = 'cmolz7bcs0001a5x6rlmp79ji' AND tipo_preco_kit = 'INTEIRA'` → igual ao total do kit; `SELECT finished_at FROM _prisma_migrations WHERE migration_name LIKE '20261210101000%'` → NULL. Depois `dropdb ensaio_atomico`.
- [x] **Passo 6: Fase 1.** `DATABASE_URL=$URL_E/ensaio DIRECT_URL=$URL_E/ensaio npx prisma migrate deploy --schema "$ENSAIO/fase1/schema.prisma"` → 10 aplicadas. **Critério 7:** `DIRECT_URL=$URL_E/ensaio npx tsx src/scripts/tipos-inscricao/verificar-conversao.ts; echo $?` → `0` (registrar a tabela de relatos e as PULADAS).
- [x] **Passo 7: critérios 2 a 6, 8 a 11 e 14** em `ensaio`, comparando com `ensaio_antes` por dblink (`dblink('dbname=ensaio_antes user=postgres', ...)`). Consultas-modelo:
  - **2 (contagens):**
    ```sql
    WITH antes AS (SELECT * FROM dblink('dbname=ensaio_antes user=postgres',
           'SELECT evento_id, kit_id, status::text, tipo_vaga::text, COUNT(*) FROM inscricoes GROUP BY 1,2,3,4')
           AS t(evento_id text, kit_id text, status text, tipo_vaga text, n bigint)),
         depois AS (SELECT evento_id, kit_id, status::text, tipo_vaga::text, COUNT(*) AS n FROM inscricoes GROUP BY 1,2,3,4)
    (SELECT 'so_antes' AS lado, * FROM (SELECT * FROM antes EXCEPT SELECT * FROM depois) a)
    UNION ALL (SELECT 'so_depois', * FROM (SELECT * FROM depois EXCEPT SELECT * FROM antes) d);   -- 0 linhas
    ```
    Mesmo molde para: somas de `valor_inscricao, valor_desconto, valor_extras, valor_final, valor_taxa_servico` por `evento_id`; `valor, valor_liquido, valor_acrescimo_parcelamento` de `pagamentos` por `status`; `valor_final` de `pedidos` por `status`; `quantidade_usada` por id em `itens_evento` e `tamanhos_item_evento`; `COUNT(*)` de `inscricao_item_kit`.
  - **3 (mapeamento):**
    ```sql
    SELECT COUNT(*) FROM inscricoes d JOIN dblink('dbname=ensaio_antes user=postgres',
      'SELECT id, kit_id, tipo_vaga::text, tipo_preco_kit::text, categoria_especial_kit FROM inscricoes')
      AS a(id text, kit_id text, tipo_vaga text, tipo_preco_kit text, categoria text) ON a.id = d.id
    WHERE COALESCE(d.tipo_inscricao::text, 'LEGADO') <> CASE
      WHEN a.kit_id = 'cmolz7bcs0001a5x6rlmp79ji' THEN 'LEGADO'
      WHEN a.tipo_preco_kit = 'MEIA' AND (a.categoria IS NULL OR a.categoria = 'prof_saude') THEN 'LEGADO'
      WHEN a.tipo_vaga = 'CORTESIA' THEN 'INTEIRA'
      WHEN a.tipo_preco_kit = 'ECONOMICA' THEN 'ECONOMICA'
      WHEN a.tipo_preco_kit = 'MEIA' AND a.categoria = 'idoso' THEN 'MEIA_IDOSO'
      WHEN a.tipo_preco_kit = 'MEIA' AND a.categoria = 'pcd' THEN 'MEIA_PCD'
      ELSE 'INTEIRA' END;   -- 0
    ```
    As 691 sem outra mudança (compara só as chaves que já existiam antes):
    ```sql
    SELECT COUNT(*) FROM inscricoes d JOIN dblink('dbname=ensaio_antes user=postgres',
      'SELECT id, to_jsonb(i) - ''tipo_preco_kit'' FROM inscricoes i WHERE kit_id = ''cmolz7bcs0001a5x6rlmp79ji''') AS a(id text, j jsonb) ON a.id = d.id
    WHERE d.tipo_preco_kit <> 'MEIA' OR d.categoria_especial_kit IS NOT NULL OR d.tipo_inscricao IS NOT NULL
       OR (SELECT jsonb_object_agg(k, to_jsonb(d) -> k) FROM jsonb_object_keys(a.j) k) <> a.j;   -- 0
    ```
    BASE_CONTAGEM: `SELECT detalhe->'porTipo' FROM conversao_tipos_relatorio WHERE relato = 'BASE_CONTAGEM'` → LEGADO = 227 + 691 e INTEIRA reduzida em 691 em relação à base de 10/12; diferenças só por vendas novas, explicadas.
  - **4:** o verificador do Passo 6 (contadores × inscrições = 0) e `SELECT tipo, quantidade, reservadas, confirmadas FROM kit_tipos_inscricao WHERE kit_id = 'cmolz7bcs0001a5x6rlmp79ji'` → 5 linhas zeradas.
  - **5:** soma de cotas pelo verificador (fora das PULADAS); por evento, `capacidade_venda_evento(id) - ocupacao_venda_evento(id)` em `ensaio` contra `limite_vendas - ocupação` em `ensaio_antes`, com a ocupação calculada pela mesma regra de `event-capacity-sync.service.ts` da main (conferir a regra no código da main antes de comparar).
  - **6:** "legadas alteradas" = 0 no verificador. Numa cópia (`createdb -T ensaio ensaio_hash`): `UPDATE inscricoes SET kit_retirado = TRUE WHERE id = <uma legada>` → verificador continua sem "legadas alteradas"; `UPDATE inscricoes SET tipo_preco_kit = 'INTEIRA' WHERE id = <uma legada CANCELADA>` → acusa 1. `dropdb ensaio_hash`.
  - **8:** `SELECT COUNT(*) FILTER (WHERE meia_regime_antigo), COUNT(*) FILTER (WHERE tipo_inscricao IN ('MEIA_IDOSO','MEIA_PCD') AND NOT EXISTS (SELECT 1 FROM inscricao_item_kit x WHERE x.inscricao_id = inscricoes.id)) FROM inscricoes` → iguais (552 em 10/12); `SELECT meia_regime_antigo FROM inscricoes WHERE id = 'cmtuadqpi07jc1iq5y32tps6v'` → FALSE.
  - **9:** `SELECT relato, COUNT(*) FROM conversao_tipos_relatorio GROUP BY 1 ORDER BY 1` → os de 10/12 + AJUSTE_KIT_MEIA 1; LEGADA_MANTIDA 2 (227 prof_saude da Fórmula Run, 691 sem categoria da RUN SUS); nenhum EXCESSO_MEIA. Explicar qualquer outra diferença.
  - **10:** somas de `valor_*` das CONFIRMADA do kit da RUN SUS iguais às de `ensaio_antes`; `SELECT COUNT(*) FROM inscricoes WHERE kit_id = 'cmolz7bcs0001a5x6rlmp79ji' AND status = 'CONFIRMADA' AND tipo_inscricao IS NULL AND categoria_especial_kit IS NULL` → 500 (tipo de exibição LEGADO_MEIA, rótulo "Meia-entrada", coberto pelos testes de `tipo-inscricao`).
  - **11 (adaptação declarada):** subir dois backends contra o ensaio exige o ambiente completo (Redis, workers). Em vez disso, ler o `where` de `GET /usuario/minhas` na main (`git show main:BackEnd/src/modules/inscricoes/inscricoes.routes.ts`) e na branch, traduzir cada um para SQL e rodar em `ensaio_antes` (main) e `ensaio` (branch) para a amostra: um usuário da RUN SUS, um da Fórmula Run prof_saude, um comprador com terceiros e o dono da inscrição `cmtuadqpi07jc1iq5y32tps6v`. Os ids devolvidos devem ser iguais. Se os dois `where` diferirem além de colunas de exibição, reportar antes de concluir.
  - **14:** `SELECT kit_id, COUNT(*) FROM inscricoes WHERE kit_id IN ('cmp4df16f0082hm46suzdk9cl','cmpe7sycr00dfpxpzuxr0evww') AND tipo_vaga = 'VENDA' AND tipo_inscricao = 'INTEIRA' GROUP BY 1` → 81 e 10 vendas em 10/12. O segundo kit tem 19 inscrições totais, das quais 9 são cortesias (mantidas como Cortesia). Comparar antes/depois por kit_id e tipo_vaga: 81/0 e 10/9 vendas/cortesias na referência, explicando novas vendas; a invariância ao renomear está provada pelos testes da Tarefa 10.
- [x] **Passo 8: Fase 2.** `DATABASE_URL=$URL_E/ensaio DIRECT_URL=$URL_E/ensaio npx prisma migrate deploy --schema "$ENSAIO/fase2/schema.prisma"` → 1 aplicada; verificador → `0` e "legadas alteradas" = 0 (critérios 6 e 7).
- [x] **Passo 9: critério 12:** resultado da Tarefa 14.
- [x] **Passo 10: limpeza (obrigatória):** `docker rm -f cp-ensaio-aceite`; `rm -rf "$ENSAIO"`; `docker ps -a --format '{{.Names}}' | grep -i ensaio` → vazio. Apresentar ao Pedro o consolidado: critério, resultado, evidência.

**Ensaio final em execução (11/12, sessão principal):** autorização anterior confirmada pelo histórico fornecido por Pedro e reforçada com "ata entao pode". Dump por leitura concluído; restauração com `ON_ERROR_STOP=1` terminou sem erro após remover 12 linhas do parâmetro Neon. Snapshot `ensaio_antes` criado. Base: 46.571 inscrições, 8 eventos e 24 kits (94 inscrições a mais que o ensaio inicial de 10/12). Destino novo `cp-ensaio-aceite`, porta 55441, com cópias recortadas de 10 + 1 migrations. Nenhuma escrita em produção. Runner temporário e dados estão em `.codex/publicacao-v2/`, ignorados pelo Git; os dados e o container serão removidos ao concluir.

---

**Ensaio intermediário de 11/12:** resultados anteriores substituídos integralmente pelo ensaio definitivo abaixo, repetido após a correção final de P6.

**Ensaio definitivo após P6 final (11/12):** repetido integralmente em novo dump com 46.573 inscrições, 8 eventos e 24 kits. Pré-checagem final P0–P9 toda OK, código 0; atomicidade da conversão comprovada; Fase 1 (10) e Fase 2 (1) com verificador 0 e comparações sem divergência. Suplemento 16 + 1 também passou, inclusive leituras de Usuario/Sessao pela role da aplicação. Container e dados/dump removidos e ausência confirmada. Esta execução substitui a ressalva de P6 do ensaio anterior. Logs definitivos: `logs/e8-final-init.log`, `logs/e8-final-fase1.log`, `logs/e8-final-checks1.log`, `logs/e8-final-fase2.log`, `logs/e8-final-checks2.log`, `logs/e8-final-runtime.log`. Critério 12 concluído com 622 unitários e 607 integrações; revisão final integrada aprovada pelo Revisor em 11/12.

**Aprovação final integrada (11/12):** Revisor aprovou E1–E8 após conferir 607/607 integrações, executar independentemente 622 unitários, typechecks e o delta de capacidade 6/6, revisar os logs do ensaio definitivo e confirmar a limpeza. Nenhum bloqueio de código pendente. Ressalvas: C11 no dump é comparação SQL pelo adendo (endpoints exercitados em fixtures); homologação de login/refresh do artefato e gates de corte continuam com a publicação futura. A exclusão de presskit da suíte Docker é configuração preexistente. A pendência de higiene E2 permanece explicitamente aberta, sem dados pessoais. Sem commits, staging ou escrita em produção.

## Roteiro de produção (só para o Pedro; nenhum agente executa)

**Gates operacionais identificados na revisão de 11/12:** o ensaio de 10 + 1 valida somente o recorte desta funcionalidade. O checkout completo já depende das seis migrations posteriores para autenticação (incluindo `usuarios.excluido_em` e `usuarios.versao_novidades_exibida`). Não publicar esse artefato executando só as dez migrations: reconciliar e validar essas dependências no procedimento das funcionalidades correspondentes, com teste de login e renovação de sessão do artefato exato. Publicação não faz parte da execução dos agentes.

Antes da pré-checagem final, pausar a criação de trocas meia → inteira e a emissão de novos Pix dessas trocas, aguardar requisições em andamento e conciliar pagamentos em trânsito, preservando os webhooks. A main insere itens antes de mudar o tipo, o que o novo gatilho recusaria. Só migrar com P1/P3 zerados; manter a pausa até retirar as instâncias antigas e confirmar o comportamento da v2. Se não houver bloqueio seletivo, preparar janela de manutenção que preserve os avisos de pagamento ou adiar a publicação. Confirmar o mecanismo operacional antes de executar este roteiro.

Ativar as leituras da v2 após drenar os escritores antigos que invalidam o cache do atleta: eles removem somente v6, podendo deixar um payload v7 já aquecido desatualizado até o TTL durante a sobreposição. A chave compartilhada de versão administrativa é preservada pelo adendo da E5. Não é necessário flush global do Redis.

Na raiz de `BackEnd/`, na madrugada da publicação, com o código da v2 ainda **não** publicado e os gates acima resolvidos:

1. `NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run db:pre-publicacao:production` → `0` segue; `3` só com avisos (P9 pedidos abertos, P4a CPF normalizado): avaliar e seguir; `1` não publicar.
2. Preparar uma cópia do schema e das migrations recortada até `20261214102000`, como no adendo técnico, e definir `FASE1_SCHEMA` para seu `schema.prisma`. Conferir que ela não inclui a contração nem as seis migrations posteriores. Não mover pastas originais. O recorte só pode ser usado para publicação de um artefato compatível; as dependências do checkout completo são um gate separado acima.
3. `NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run db:status:production -- --schema "$FASE1_SCHEMA"` → exatamente **10** pendentes, de `20261210100000` a `20261214102000`. Conferir os nomes e o destino, não apenas o código de saída.
4. Aplicar o recorte com a guarda de produção e `prisma migrate deploy --schema "$FASE1_SCHEMA"`; conferir os dez registros concluídos em `_prisma_migrations`. Executar separadamente `db:verify-privileges:production -- --expect=schema` com o wrapper de produção do passo 1. Atenção: o script npm `db:deploy:production` encadeia outra verificação e não encaminha `--schema` ao deploy; não acrescentar o argumento ao final desse script composto.
5. `NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run db:verificar-tipos:production` → `0`.
6. Publicar o código da v2 na main.
7. Fase 2 (contração), em outra janela, conforme o roteiro da Spec "Fluxo de Inscrição por Tipo": `db:verificar-tipos:production` → `0` antes; usar uma segunda cópia do recorte acrescentando exatamente a pasta da contração, sem mover originais; status com esse `--schema` → somente a contração pendente; deploy guardado com o mesmo schema; `db:verify-privileges:production -- --expect=schema` separado; `db:verificar-tipos:production` → `0`. Eventual `db:resolve-rolled-back:production` também recebe o `--schema` do recorte correspondente.

Se o passo 4 falhar no meio: cada arquivo é atômico (critério 13). Não rodar o código novo; consultar `db:status:production`, analisar a falha e só então decidir por `db:resolve-rolled-back:production` e nova tentativa, conforme o procedimento de falha do roteiro da Spec "Fluxo de Inscrição por Tipo".

---

## Autorrevisão (cobertura da Spec)

| Spec | Onde |
|---|---|
| D-P1, D-P2, D-P3, 6.1, 5 (ordem e ajuste) | Tarefa 2 |
| D-P4, 6.2 | Tarefa 3 |
| D-P5, 6.3 (expand, ramo 3, gatilho, converter, Prisma, Fase 2 intacta) | Tarefa 4; serviço e admin nas Tarefas 6 e 7 |
| D-P6, 6.4 P0 a P9, saídas 0/1/2/3 | Tarefas 12 e 13 |
| D-P7, verificador em produção, soma PULADA | Tarefas 11 e 13 |
| D-P8 | Tarefa 8 |
| D-P9 | Tarefa 10 |
| D-P10 | Tarefa 9 |
| Seção 4 (arquivos) | Mapa de arquivos; `package.json` na Tarefa 13 |
| Seção 7 (riscos): ids não batem; gatilho desligado; checksums; falha no meio; pagamento tardio; nome de kit | P8 + aborto (T2, T12); teste do gatilho religado (T2); T5; critério 13 (T2 e T15); T9; T10 |
| Seção 8, testes 1(a) a 1(f) | T2 (a, b, c, d, e) e T12 (f) |
| Seção 8, testes 2 a 7 | T3; T4 e T6; T8; T9; T11 a T13; T14 |
| Seção 8, bancos locais | Tarefa 5 |
| Seção 9, critérios 1 a 14 | Tarefa 15 |

Desvios declarados: (1) testes de migration pelo `migrate deploy` real em vez de recriar funções pelos marcadores; (2) cópias de migration do disco em vez de `git archive HEAD` no ensaio; (3) critério 11 por SQL equivalente ao `where` de cada versão, não por dois backends no ar. Consistência de nomes conferida: `MEIA_REGIME_ANTIGO_SEM_ITENS`, `ITENS_NAO_PERMITIDOS_MEIA_REGIME_ANTIGO`, `LEGADA_NAO_REATIVAVEL`, `AJUSTE_KIT_MEIA`, `AJUSTE_KIT_MEIA_AUSENTE`, `filtroKitAntigoPorId`, `KITS_LEGADO_IDOSO`/`KITS_LEGADO_PCD`, `emTransacaoDeLeitura`, `conferirKitRunSus` e os motivos da guarda (idênticos no SQL da migration e em P8).
