# Conta Passos - Fluxo de Inscrição por Tipo - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** implementar a Spec aprovada `Conta Passos - Fluxo de Inscrição por Tipo - Spec.md`. Isso inclui cinco tipos de inscrição com cota e preço por lote, o fluxo Seleção → Vínculo com reserva atômica, lotes com virada só manual e a conversão dos dados no banco local `contapassosv2`.

**Architecture:**
- **Banco primeiro (expand):** tabelas `kit_tipos_inscricao` e `lote_kit_precos`, coluna `inscricoes.tipo_inscricao`, gatilhos que mantêm as colunas antigas coerentes durante a transição e a conversão dos dados.
- **Domínio novo** em `BackEnd/src/modules/tipos-inscricao/`, com a cota por tipo e o serviço de vínculo, mais os comandos de lote.
- **Migração dos consumidores**, depois o frontend, e por fim a contração das colunas que saem nesta branch.

**Tech Stack:** Fastify + TypeScript + Prisma 5/PostgreSQL 16 (migrations SQL), Vitest (unitário e integração), Next.js 16 App Router + React 19 + Tailwind 4.

---

## Convenções de execução

**Comandos (executar dentro de `BackEnd/` ou `frontEnd/`, conforme indicado):**

| Ação | Comando | Resultado esperado |
|---|---|---|
| Gerar o cliente Prisma | `cd BackEnd && npx prisma generate` | "Generated Prisma Client" |
| Typecheck do backend | `cd BackEnd && npx tsc --noEmit -p tsconfig.json` | sem saída, código 0 |
| Unitários do backend (um arquivo) | `cd BackEnd && npx vitest run <caminho>` | todos PASS |
| Unitários do backend (todos) | `cd BackEnd && npm test` | todos PASS |
| Subir a infra de teste | `cd BackEnd && npm run test:docker:up` | containers `postgres-test`, `redis-test` e `mercadopago-mock-test` healthy |
| Aplicar migrations no banco de teste | `cd BackEnd && npm run test:docker:migrate` | "All migrations have been successfully applied" |
| Integração (um arquivo) | `cd BackEnd && docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts <caminho>` | todos PASS (sem `TEST_DATABASE_URL` a suíte é pulada; o container já o define) |
| Integração (toda a suíte) | `cd BackEnd && npm run test:docker:integration` | todos PASS |
| Migrations no `contapassosv2` | `cd BackEnd && npm run db:deploy` | aplica as pendentes |
| Typecheck do frontend | `cd frontEnd && npx tsc --noEmit -p tsconfig.json` | código 0 |
| Lint do frontend | `cd frontEnd && npm run lint` | sem erros |
| Build do frontend | `cd frontEnd && npm run build` | build ok |
| Unitários do frontend (a partir da T6.1) | `cd frontEnd && npx vitest run <caminho>` | PASS |

**Regras:**
- **Ordem do usuário (08/12/2026): nenhum commit.** Os passos "commit" de todas as tarefas são ignorados; no lugar deles, registrar `git status --short` no relatório da tarefa. Sem push e sem deploy.
- Migrations sempre por arquivo em `BackEnd/prisma/migrations/<timestamp>_<nome>/migration.sql` + `npm run db:deploy`. **Nunca `prisma db push`.** Tabelas novas seguem o padrão de grants e RLS de `20261114120000_runtime_role_grants` e `20261114121000_rls_deny_by_default`; conferir com `npm run db:verify-privileges`.
- Sem `as any`, `@ts-ignore` ou `eslint-disable` nos pontos novos. Sem `console.log` nos caminhos novos: usar `request.log` ou o logger do serviço, com `pedidoId`/`kitId`/`loteId`/`tipo`, sem CPF e sem e-mail.
- **UI (Etapas 6 a 8), seguir as memórias do projeto:**
  - classes Tailwind só estáticas, com variação por lookup map, nunca `bg-${x}`;
  - padrões contra overflow horizontal em mobile (`min-w-0`, `flex-wrap`, nada de largura fixa maior que a viewport, tabelas viram cartões em telas pequenas);
  - nenhum travessão (em dash) em texto de interface, usar vírgula;
  - os tokens de identidade visual do painel do atleta valem para as telas do atleta, e o padrão admin vale para o admin.
- **Cada etapa termina com:** typecheck verde, testes da etapa verdes, `git status --short` no relatório (sem commit) e revisão do Revisor antes de seguir.
- **Correções de planejamento de 08/12/2026:** antes de executar qualquer tarefa, leia a seção "Adendo de planejamento (08/12/2026)" no fim deste Plan. Ela altera as Tasks 1.1, 1.3, 1.4, 1.5, 4.2, 5.1 (Step 0 novo), 9.1, 9.2 e 10.1, a revisão da Etapa 5, a verificação integrada e os riscos, e prevalece sobre o texto original dessas tarefas.

## Mapa de arquivos

**Backend, novos:**
- `BackEnd/prisma/migrations/20261210100000_tipos_inscricao_expand/migration.sql`: enum, tabelas, colunas, gatilhos de transição e de invariantes.
- `BackEnd/prisma/migrations/20261210101000_tipos_inscricao_converter/migration.sql`: funções de divisão e recontagem, conversão, CHECK das legadas, gatilho de capacidade.
- `BackEnd/prisma/migrations/20261210102000_lotes_virada_manual/migration.sql`: grava as viradas pendentes, converte para manual, índice de um lote ativo, gatilho de contagem sem virada.
- `BackEnd/prisma/migrations/20261218100000_tipos_inscricao_contract/migration.sql` (Etapa 9).
- `BackEnd/src/modules/tipos-inscricao/tipo-inscricao.ts`: enum público, `tipoIncluiItens`, `tipoExibicao`, rótulos, elegibilidade.
- `BackEnd/src/modules/tipos-inscricao/divisao-meia.ts`: algoritmo de divisão (oráculo TS da função SQL).
- `BackEnd/src/modules/tipos-inscricao/cota-tipo.service.ts`: reservar, liberar e confirmar a cota por tipo.
- `BackEnd/src/modules/tipos-inscricao/conflito-selecao.ts`: tipos e montagem dos conflitos.
- `BackEnd/src/modules/tipos-inscricao/disponibilidade.service.ts`: `DisponibilidadeKit`.
- `BackEnd/src/modules/tipos-inscricao/vinculo.service.ts`: transação do vínculo.
- `BackEnd/src/modules/tipos-inscricao/selecao.routes.ts`: `conferir-selecao` e `vincular`.
- `BackEnd/src/modules/tipos-inscricao/termos-inscricao.ts`: termos v3 e Solidária (reexporta a Econômica).
- `BackEnd/src/modules/kits/lotes.service.ts`: comandos de lote (criar, editar, excluir, finalizar) e status por fatos gravados.
- `BackEnd/src/scripts/tipos-inscricao/verificar-conversao.ts`: verificação somente leitura.
- Testes: `__tests__/` ao lado de cada módulo (nomes indicados nas tarefas).

**Frontend, novos:** `frontEnd/src/lib/tipo-inscricao.ts`; `inscricao/_components/{useSelecaoReducer.ts, SelecaoStep.tsx, VinculoStep.tsx, CarrinhoStep.tsx}`; `components/eventos/LotesKit.tsx`; `components/eventos/VagasPorTipo.tsx`.

**Raiz:** `docker-compose.contapassosv2.yml`, `docs/contapassosv2-banco-local.md`.

---

## Etapa 0: ambiente `contapassosv2`

### Task 0.1: compose e documentação do container

**Files:**
- Create: `docker-compose.contapassosv2.yml`
- Create: `docs/contapassosv2-banco-local.md`
- Modify: `.gitignore` (garantir `backups/*.dump`)

- [x] **Step 1: criar o compose**

```yaml
# Banco isolado da branch contapassosv2. Não altera os serviços da main.
services:
  postgres-v2:
    image: postgres:16-alpine
    container_name: contapassosv2
    environment: { POSTGRES_DB: contapassos, POSTGRES_USER: postgres, POSTGRES_PASSWORD: postgres123 }
    volumes:
      - contapassosv2_data:/var/lib/postgresql/data
      - ./database/init.sql:/docker-entrypoint-initdb.d/init.sql
    ports: ["127.0.0.1:${POSTGRES_V2_PORT:-55433}:5432"]
    healthcheck: { test: ["CMD-SHELL","pg_isready -U postgres -d contapassos"], interval: 5s, timeout: 5s, retries: 20 }
volumes:
  contapassosv2_data:
```

- [x] **Step 2: subir o container**

Run: `docker compose -f docker-compose.yml -f docker-compose.contapassosv2.yml up -d --wait postgres-v2`
Expected: `contapassosv2 Healthy`.

- [x] **Step 3: escrever `docs/contapassosv2-banco-local.md`** com os 7 passos da Spec 4.1 (subir, `pg_dump` do `conta-passos-db`, `docker cp`, `pg_restore --clean --if-exists --no-owner`, `.env` em `127.0.0.1:55433`, `db:roles:ensure:local` + `db:deploy` + `db:verify-privileges`, verificador). Acrescentar a seção "Recopiar do zero" (`docker compose ... down -v postgres-v2` e repetir).

- [x] **Step 4: conferir o `.gitignore`**

Run: `git check-ignore backups/main-local.dump`
Expected: imprime o caminho. Se não imprimir, acrescentar `backups/*.dump`.

- [ ] **Step 5: commit**

```bash
git add docker-compose.contapassosv2.yml docs/contapassosv2-banco-local.md .gitignore
git commit -m "Add: Container de banco local contapassosv2"
```

### Task 0.2: cópia do banco local da main e `.env` da branch

**Files:**
- Modify: `BackEnd/.env` (local, não versionado)

- [x] **Step 1: dump da main**

Run: `docker exec conta-passos-db pg_dump -U postgres -d contapassos -Fc -f /tmp/main.dump && docker cp conta-passos-db:/tmp/main.dump ./backups/main-local.dump`
Expected: o arquivo existe com tamanho > 0.

- [x] **Step 2: restaurar**

Run: `docker cp ./backups/main-local.dump contapassosv2:/tmp/main.dump && docker exec contapassosv2 pg_restore -U postgres -d contapassos --clean --if-exists --no-owner /tmp/main.dump`
Expected: termina sem `ERROR` fatal (avisos de `DROP` inexistente são normais).

- [x] **Step 3: `.env`.** Trocar a porta de `DATABASE_URL` e `DIRECT_URL` para `55433`, mantendo usuários e senhas do `.env` atual. Guardar uma cópia do `.env` anterior como `BackEnd/.env.main-local` (não versionado).

- [x] **Step 4: roles e status das migrations**

Run: `cd BackEnd && npm run db:roles:ensure:local && npm run db:status`
Expected: "Database schema is up to date!" (o mesmo estado da main).

- [x] **Step 5: linha de base da suíte**

Run: `cd BackEnd && npm test && npm run test:docker:up && npm run test:docker:migrate && npm run test:docker:integration`
Expected: tudo PASS. Anotar falhas preexistentes, se houver, no relatório da etapa.

- [x] **Step 6:** sem commit (só arquivos locais).

---

## Etapa 1: migrations de expansão e conversão + verificador

### Task 1.1: algoritmo de divisão da meia (oráculo TS)

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/divisao-meia.ts`
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/divisao-meia.test.ts`

- [x] **Step 1: teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { dividirCotaMeia } from '../divisao-meia.js';

const base = { legadas: 0, idosoHabilitado: true, pcdHabilitado: true };
describe('dividirCotaMeia', () => {
  it.each([
    [{ total: 100, idoso: 70, pcd: 10 }, { idoso: 70, pcd: 30, excesso: false }],
    [{ total: 101, idoso: 0, pcd: 0 }, { idoso: 51, pcd: 50, excesso: false }],
    [{ total: 101, idoso: 3, pcd: 5 }, { idoso: 50, pcd: 51, excesso: false }],
    [{ total: 100, idoso: 30, pcd: 30 }, { idoso: 50, pcd: 50, excesso: false }],
    [{ total: 100, idoso: 20, pcd: 60 }, { idoso: 40, pcd: 60, excesso: false }],
    [{ total: 100, idoso: 80, pcd: 40 }, { idoso: 80, pcd: 40, excesso: true }],
  ])('%o', (entrada, esperado) => {
    expect(dividirCotaMeia({ ...base, ...entrada })).toEqual(esperado);
  });
  it('desconta legadas antes de dividir', () => {
    expect(dividirCotaMeia({ ...base, total: 100, idoso: 0, pcd: 0, legadas: 10 })).toEqual({ idoso: 45, pcd: 45, excesso: false });
  });
  it('só PcD habilitado: idoso fica com a ocupação dele', () => {
    expect(dividirCotaMeia({ total: 60, idoso: 2, pcd: 10, legadas: 0, idosoHabilitado: false, pcdHabilitado: true }))
      .toEqual({ idoso: 2, pcd: 58, excesso: false });
  });
});
```

- [x] **Step 2: rodar e ver falhar**

Run: `cd BackEnd && npx vitest run src/modules/tipos-inscricao/__tests__/divisao-meia.test.ts`
Expected: FAIL, "Cannot find module '../divisao-meia.js'".

- [x] **Step 3: implementar**

```ts
export type EntradaDivisaoMeia = {
  total: number; idoso: number; pcd: number; legadas: number;
  idosoHabilitado: boolean; pcdHabilitado: boolean;
};
export type ResultadoDivisaoMeia = { idoso: number; pcd: number; excesso: boolean };

/** Regra única da Spec 4.4. A função SQL dividir_cota_meia replica esta lógica e é testada contra ela. */
export function dividirCotaMeia(e: EntradaDivisaoMeia): ResultadoDivisaoMeia {
  const disponivel = Math.max(0, e.total - e.legadas);
  if (e.idoso + e.pcd > disponivel) return { idoso: e.idoso, pcd: e.pcd, excesso: true };
  if (e.idosoHabilitado !== e.pcdHabilitado) {
    return e.idosoHabilitado
      ? { idoso: disponivel - e.pcd, pcd: e.pcd, excesso: false }
      : { idoso: e.idoso, pcd: disponivel - e.idoso, excesso: false };
  }
  const metade = Math.floor(disponivel / 2);
  const extra = disponivel % 2;
  let idoso = metade + (extra && e.idoso >= e.pcd ? 1 : 0);
  let pcd = metade + (extra && e.pcd > e.idoso ? 1 : 0);
  if (e.idoso > idoso) { idoso = e.idoso; pcd = disponivel - e.idoso; }
  else if (e.pcd > pcd) { pcd = e.pcd; idoso = disponivel - e.pcd; }
  return { idoso, pcd, excesso: false };
}
```

- [x] **Step 4: rodar e ver passar**

Run: o mesmo do Step 2. Expected: PASS (9 testes).

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/tipos-inscricao/divisao-meia.ts BackEnd/src/modules/tipos-inscricao/__tests__/divisao-meia.test.ts
git commit -m "Add: Regra de divisao da cota de meia legada"
```

### Task 1.2: migration de expansão

**Files:**
- Create: `BackEnd/prisma/migrations/20261210100000_tipos_inscricao_expand/migration.sql`
- Modify: `BackEnd/prisma/schema.prisma` (enum `TipoInscricao`, models `KitTipoInscricao` (`@@map("kit_tipos_inscricao")`, `@@id([kitId, tipo])`) e `LoteKitPreco` (`@@map("lote_kit_precos")`, `@@id([loteId, tipo])`); `Inscricao.tipoInscricao TipoInscricao? @map("tipo_inscricao")`, `vinculoIdempotencyKey String? @map("vinculo_idempotency_key")`; `LoteKit.criacaoIdempotencyKey String? @map("criacao_idempotency_key")`; relações `Kit.tipos`, `LoteKit.precos`)

- [x] **Step 1: escrever o SQL**

```sql
CREATE TYPE "TipoInscricao" AS ENUM ('INTEIRA','SOLIDARIA','MEIA_IDOSO','MEIA_PCD','ECONOMICA');

CREATE TABLE "kit_tipos_inscricao" (
  "kit_id" TEXT NOT NULL REFERENCES "kits"("id") ON DELETE CASCADE,
  "tipo" "TipoInscricao" NOT NULL,
  "quantidade" INTEGER NULL,
  "reservadas" INTEGER NOT NULL DEFAULT 0,
  "confirmadas" INTEGER NOT NULL DEFAULT 0,
  "atualizado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("kit_id","tipo"),
  CONSTRAINT "kit_tipos_quantidade_nao_negativa" CHECK ("quantidade" IS NULL OR "quantidade" >= 0),
  CONSTRAINT "kit_tipos_sem_limite_so_inteira" CHECK ("quantidade" IS NOT NULL OR "tipo" = 'INTEIRA'),
  CONSTRAINT "kit_tipos_contadores_nao_negativos" CHECK ("reservadas" >= 0 AND "confirmadas" >= 0),
  CONSTRAINT "kit_tipos_ocupacao_ate_cota" CHECK ("quantidade" IS NULL OR "reservadas"::BIGINT + "confirmadas" <= "quantidade")
);

CREATE TABLE "lote_kit_precos" (
  "lote_id" TEXT NOT NULL REFERENCES "lotes_kit"("id") ON DELETE CASCADE,
  "tipo" "TipoInscricao" NOT NULL,
  "valor" INTEGER NOT NULL,
  PRIMARY KEY ("lote_id","tipo"),
  CONSTRAINT "lote_precos_valor_nao_negativo" CHECK ("valor" >= 0),
  CONSTRAINT "lote_precos_economica_positiva" CHECK ("tipo" <> 'ECONOMICA' OR "valor" > 0)
);

ALTER TABLE "inscricoes"
  ADD COLUMN "tipo_inscricao" "TipoInscricao",
  ADD COLUMN "vinculo_idempotency_key" TEXT;
CREATE UNIQUE INDEX "inscricoes_pedido_vinculo_idem_key" ON "inscricoes"("pedido_id","vinculo_idempotency_key")
  WHERE "vinculo_idempotency_key" IS NOT NULL;
CREATE INDEX "inscricoes_kit_tipo_inscricao_status_idx" ON "inscricoes"("kit_id","tipo_inscricao","status");

ALTER TABLE "lotes_kit" ADD COLUMN "criacao_idempotency_key" TEXT;
CREATE UNIQUE INDEX "lotes_kit_criacao_idem_key" ON "lotes_kit"("kit_id","criacao_idempotency_key")
  WHERE "criacao_idempotency_key" IS NOT NULL;

-- Colunas antigas derivadas de tipo_inscricao (fonte da verdade).
-- TRANSIÇÃO (remover o ramo ELSIF na Etapa 9): escritores antigos ainda gravam só as colunas antigas.
CREATE OR REPLACE FUNCTION "sincronizar_colunas_tipo_inscricao"() RETURNS TRIGGER AS $$
BEGIN
  IF NEW."tipo_inscricao" IS NOT NULL THEN
    NEW."tipo_preco_kit" := (CASE NEW."tipo_inscricao"
      WHEN 'MEIA_IDOSO' THEN 'MEIA' WHEN 'MEIA_PCD' THEN 'MEIA'
      WHEN 'ECONOMICA' THEN 'ECONOMICA' ELSE 'INTEIRA' END)::"TipoPrecoKit";
    NEW."categoria_especial_kit" := CASE NEW."tipo_inscricao"
      WHEN 'MEIA_IDOSO' THEN 'idoso' WHEN 'MEIA_PCD' THEN 'pcd' ELSE NULL END;
  ELSIF TG_OP = 'INSERT'
     OR NEW."tipo_preco_kit" IS DISTINCT FROM OLD."tipo_preco_kit"
     OR NEW."categoria_especial_kit" IS DISTINCT FROM OLD."categoria_especial_kit" THEN
    NEW."tipo_inscricao" := (CASE
      WHEN NEW."tipo_vaga" = 'CORTESIA' THEN 'INTEIRA'
      WHEN NEW."tipo_preco_kit" = 'ECONOMICA' THEN 'ECONOMICA'
      WHEN NEW."tipo_preco_kit" = 'MEIA' AND NEW."categoria_especial_kit" = 'idoso' THEN 'MEIA_IDOSO'
      WHEN NEW."tipo_preco_kit" = 'MEIA' AND NEW."categoria_especial_kit" = 'pcd' THEN 'MEIA_PCD'
      WHEN NEW."tipo_preco_kit" = 'MEIA' THEN NULL
      ELSE 'INTEIRA' END)::"TipoInscricao";
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
-- O prefixo "a0_" faz este gatilho disparar antes de inscricoes_contabilizar_* e trg_enforce_* (ordem alfabética).
CREATE TRIGGER "a0_inscricoes_sincronizar_tipo_trigger"
BEFORE INSERT OR UPDATE ON "inscricoes"
FOR EACH ROW EXECUTE FUNCTION "sincronizar_colunas_tipo_inscricao"();

-- Todo kit tem os 5 tipos.
CREATE OR REPLACE FUNCTION "criar_tipos_inscricao_do_kit"() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO "kit_tipos_inscricao"("kit_id","tipo","quantidade")
  SELECT NEW."id", t, CASE WHEN t = 'INTEIRA' THEN NEW."quantidade" ELSE 0 END
  FROM unnest(enum_range(NULL::"TipoInscricao")) AS t
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "kits_criar_tipos_inscricao_trigger" AFTER INSERT ON "kits"
FOR EACH ROW EXECUTE FUNCTION "criar_tipos_inscricao_do_kit"();

-- TRANSIÇÃO (remover na Etapa 9): lote criado pelo código antigo recebe preços derivados.
CREATE OR REPLACE FUNCTION "precos_padrao_lote_legado"() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO "lote_kit_precos"("lote_id","tipo","valor") VALUES
    (NEW."id",'INTEIRA',NEW."valor"),
    (NEW."id",'SOLIDARIA',COALESCE(NULLIF(NEW."valor_meia",0),NEW."valor")),
    (NEW."id",'MEIA_IDOSO',COALESCE(NULLIF(NEW."valor_meia",0),NEW."valor")),
    (NEW."id",'MEIA_PCD',COALESCE(NULLIF(NEW."valor_meia",0),NEW."valor")),
    (NEW."id",'ECONOMICA',COALESCE(NEW."valor_economica",NULLIF(NEW."valor_meia",0),NULLIF(NEW."valor",0),1))
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "lotes_kit_precos_padrao_trigger" AFTER INSERT ON "lotes_kit"
FOR EACH ROW EXECUTE FUNCTION "precos_padrao_lote_legado"();

-- Exatamente 5 preços por lote, no commit.
CREATE OR REPLACE FUNCTION "exigir_cinco_precos_lote"() RETURNS TRIGGER AS $$
DECLARE v_lote TEXT; v_qtd INTEGER;
BEGIN
  v_lote := CASE WHEN TG_TABLE_NAME = 'lotes_kit' THEN NEW."id" ELSE COALESCE(NEW."lote_id", OLD."lote_id") END;
  IF NOT EXISTS (SELECT 1 FROM "lotes_kit" WHERE "id" = v_lote) THEN RETURN NULL; END IF;
  SELECT COUNT(*) INTO v_qtd FROM "lote_kit_precos" WHERE "lote_id" = v_lote;
  IF v_qtd <> 5 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'LOTE_PRECOS_INCOMPLETOS';
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "lotes_kit_cinco_precos" AFTER INSERT ON "lotes_kit"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "exigir_cinco_precos_lote"();
CREATE CONSTRAINT TRIGGER "lote_kit_precos_cinco_precos" AFTER INSERT OR UPDATE OR DELETE ON "lote_kit_precos"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "exigir_cinco_precos_lote"();

-- Econômica nunca tem itens.
CREATE OR REPLACE FUNCTION "impedir_itens_economica"() RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "inscricoes" WHERE "id" = NEW."inscricao_id" AND "tipo_inscricao" = 'ECONOMICA') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ITENS_NAO_PERMITIDOS_ECONOMICA';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "inscricao_item_kit_sem_economica" BEFORE INSERT ON "inscricao_item_kit"
FOR EACH ROW EXECUTE FUNCTION "impedir_itens_economica"();
```

Acrescentar ao final os `GRANT` e as políticas RLS das duas tabelas novas, copiando o padrão aplicado a `lotes_kit` em `20261114120000_runtime_role_grants` e `20261114121000_rls_deny_by_default`.

- [x] **Step 2: atualizar o `schema.prisma`** com os campos do bloco Files e rodar `npx prisma generate`.
Expected: Client gerado.

- [x] **Step 3: aplicar no banco de teste e no `contapassosv2`**

Run: `cd BackEnd && npm run test:docker:migrate && npm run db:deploy && npm run db:verify-privileges`
Expected: migrations aplicadas; verificação de privilégios OK.

- [x] **Step 4: typecheck e suíte**

Run: `cd BackEnd && npx tsc --noEmit -p tsconfig.json && npm test && npm run test:docker:integration`
Expected: PASS. Os escritores antigos continuam funcionando graças aos gatilhos de transição.

- [ ] **Step 5: commit**

```bash
git add BackEnd/prisma
git commit -m "Add: Tabelas de cota e preco por tipo de inscricao"
```

### Task 1.3: migration de conversão (tipos, cotas, preços, capacidade)

**Files:**
- Create: `BackEnd/prisma/migrations/20261210101000_tipos_inscricao_converter/migration.sql`
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts`

- [x] **Step 1: teste de integração que falha** (cria o cenário, executa as funções SQL e compara com o oráculo):

```ts
import { afterAll, describe, expect, it } from 'vitest';
import { db, criarUsuario, criarEvento, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { dividirCotaMeia } from '../divisao-meia.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite('conversao de tipos de inscricao', () => {
  afterAll(limparFixtures);
  it('dividir_cota_meia em SQL bate com o oráculo TS', async () => {
    const casos = [[100,70,10,0,true,true],[101,0,0,0,true,true],[100,20,60,0,true,true],[100,80,40,0,true,true],[100,0,0,10,true,true],[60,2,10,0,false,true]] as const;
    for (const [total, idoso, pcd, legadas, hi, hp] of casos) {
      const [linha] = await db.$queryRaw<Array<{ idoso: number; pcd: number; excesso: boolean }>>`
        SELECT * FROM dividir_cota_meia(${total}::int, ${idoso}::int, ${pcd}::int, ${legadas}::int, ${hi}, ${hp})`;
      expect(linha).toEqual(dividirCotaMeia({ total, idoso, pcd, legadas, idosoHabilitado: hi, pcdHabilitado: hp }));
    }
  });
  it('recalcular_contadores_tipo_inscricao reflete as inscricoes ativas', async () => {
    const admin = await criarUsuario('ADMIN');
    const evento = await criarEvento(admin.id);
    const kit = await db.kit.findFirstOrThrow({ where: { eventoId: evento.id } });
    await db.$executeRaw`SELECT recalcular_contadores_tipo_inscricao(${kit.id})`;
    const tipos = await db.kitTipoInscricao.findMany({ where: { kitId: kit.id } });
    expect(tipos).toHaveLength(5);
    const ativas = await db.inscricao.count({ where: { kitId: kit.id, tipoVaga: 'VENDA', tipoInscricao: 'INTEIRA', status: 'CONFIRMADA' } });
    expect(tipos.find((t) => t.tipo === 'INTEIRA')?.confirmadas).toBe(ativas);
  });
});
```

Se `criarEvento` não criar kit, acrescentar `db.kit.create` no próprio teste com `eventoId` e `quantidade: 10`; o gatilho da T1.2 cria os 5 tipos.

- [x] **Step 2: rodar e ver falhar**

Run: `docker compose ... integration-test npx vitest run --config vitest.integration.config.ts src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts` (comando completo na tabela de convenções)
Expected: FAIL, "function dividir_cota_meia does not exist".

- [x] **Step 3: escrever o SQL**

```sql
-- Pré-condições (Spec 4.2)
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "inscricao_trocas_kit" WHERE "reserva_ativa") THEN
    RAISE EXCEPTION 'CONVERSAO_ABORTADA: existem trocas de kit com reserva ativa';
  END IF;
  IF EXISTS (SELECT 1 FROM "inscricoes" WHERE "tipo_preco_kit" = 'MEIA'
       AND ("categoria_especial_kit" IS NULL OR "categoria_especial_kit" = 'prof_saude')
       AND "status" IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO')) THEN
    RAISE EXCEPTION 'CONVERSAO_ABORTADA: inscricoes legadas com reserva aberta';
  END IF;
END $$;

CREATE TABLE "conversao_tipos_relatorio" (
  "id" BIGSERIAL PRIMARY KEY, "kit_id" TEXT, "lote_id" TEXT,
  "relato" TEXT NOT NULL, "detalhe" JSONB NOT NULL DEFAULT '{}', "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- grants/RLS: SELECT para o papel de runtime, como nas demais tabelas (padrão de 20261114120000/20261114121000).

CREATE OR REPLACE FUNCTION dividir_cota_meia(p_total INT, p_idoso INT, p_pcd INT, p_legadas INT, p_hab_idoso BOOLEAN, p_hab_pcd BOOLEAN)
RETURNS TABLE(idoso INT, pcd INT, excesso BOOLEAN) AS $$
DECLARE v_disp INT := GREATEST(0, p_total - p_legadas); v_meio INT; v_extra INT; v_i INT; v_p INT;
BEGIN
  IF p_idoso + p_pcd > v_disp THEN RETURN QUERY SELECT p_idoso, p_pcd, TRUE; RETURN; END IF;
  IF p_hab_idoso <> p_hab_pcd THEN
    IF p_hab_idoso THEN RETURN QUERY SELECT v_disp - p_pcd, p_pcd, FALSE;
    ELSE RETURN QUERY SELECT p_idoso, v_disp - p_idoso, FALSE; END IF;
    RETURN;
  END IF;
  v_meio := v_disp / 2; v_extra := v_disp % 2;
  v_i := v_meio + CASE WHEN v_extra = 1 AND p_idoso >= p_pcd THEN 1 ELSE 0 END;
  v_p := v_meio + CASE WHEN v_extra = 1 AND p_pcd > p_idoso THEN 1 ELSE 0 END;
  IF p_idoso > v_i THEN v_i := p_idoso; v_p := v_disp - p_idoso;
  ELSIF p_pcd > v_p THEN v_p := p_pcd; v_i := v_disp - p_pcd; END IF;
  RETURN QUERY SELECT v_i, v_p, FALSE;
END $$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION recalcular_contadores_tipo_inscricao(p_kit_id TEXT DEFAULT NULL) RETURNS VOID AS $$
BEGIN
  UPDATE "kit_tipos_inscricao" kt SET
    "reservadas" = COALESCE(c.reservadas, 0), "confirmadas" = COALESCE(c.confirmadas, 0), "atualizado_em" = CURRENT_TIMESTAMP
  FROM (
    SELECT t."kit_id", t."tipo",
      COUNT(i."id") FILTER (WHERE i."status" IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO')) AS reservadas,
      COUNT(i."id") FILTER (WHERE i."status" = 'CONFIRMADA') AS confirmadas
    FROM "kit_tipos_inscricao" t
    LEFT JOIN "inscricoes" i ON i."kit_id" = t."kit_id" AND i."tipo_inscricao" = t."tipo" AND i."tipo_vaga" = 'VENDA'
    WHERE p_kit_id IS NULL OR t."kit_id" = p_kit_id
    GROUP BY t."kit_id", t."tipo"
  ) c
  WHERE kt."kit_id" = c."kit_id" AND kt."tipo" = c."tipo";
END $$ LANGUAGE plpgsql;

-- 1) tipo_inscricao das inscrições não legadas (as legadas não são tocadas)
UPDATE "inscricoes" SET "tipo_inscricao" = (CASE
    WHEN "tipo_vaga" = 'CORTESIA' THEN 'INTEIRA'
    WHEN "tipo_preco_kit" = 'ECONOMICA' THEN 'ECONOMICA'
    WHEN "tipo_preco_kit" = 'MEIA' AND "categoria_especial_kit" = 'idoso' THEN 'MEIA_IDOSO'
    WHEN "tipo_preco_kit" = 'MEIA' AND "categoria_especial_kit" = 'pcd' THEN 'MEIA_PCD'
    ELSE 'INTEIRA' END)::"TipoInscricao"
WHERE "tipo_inscricao" IS NULL
  AND NOT ("tipo_preco_kit" = 'MEIA' AND ("categoria_especial_kit" IS NULL OR "categoria_especial_kit" = 'prof_saude'));

INSERT INTO "conversao_tipos_relatorio"("kit_id","relato","detalhe")
SELECT "kit_id", 'LEGADA_MANTIDA', jsonb_build_object('categoria', COALESCE("categoria_especial_kit",'sem_categoria'), 'quantidade', COUNT(*))
FROM "inscricoes" WHERE "tipo_inscricao" IS NULL GROUP BY "kit_id", "categoria_especial_kit";

ALTER TABLE "inscricoes" ADD CONSTRAINT "inscricoes_tipo_obrigatorio_fora_legado" CHECK (
  "tipo_inscricao" IS NOT NULL OR ("tipo_preco_kit" = 'MEIA'
    AND ("categoria_especial_kit" IS NULL OR "categoria_especial_kit" = 'prof_saude')));

-- 2) linhas de tipo para kits existentes
INSERT INTO "kit_tipos_inscricao"("kit_id","tipo","quantidade")
SELECT k."id", t, 0 FROM "kits" k CROSS JOIN unnest(enum_range(NULL::"TipoInscricao")) t ON CONFLICT DO NOTHING;

-- 3) cotas
WITH ocup AS (
  SELECT "kit_id",
    COUNT(*) FILTER (WHERE "tipo_inscricao" = 'MEIA_IDOSO') AS idoso,
    COUNT(*) FILTER (WHERE "tipo_inscricao" = 'MEIA_PCD') AS pcd,
    COUNT(*) FILTER (WHERE "tipo_inscricao" IS NULL) AS legadas,
    COUNT(*) FILTER (WHERE "tipo_inscricao" = 'ECONOMICA') AS economica
  FROM "inscricoes"
  WHERE "tipo_vaga" = 'VENDA' AND "status" IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA')
  GROUP BY "kit_id"
), calc AS (
  SELECT k."id" AS kit_id, k."quantidade", k."aceita_economica", k."quantidade_economica",
         COALESCE(o.economica,0)::INT AS economica, d.idoso, d.pcd, d.excesso
  FROM "kits" k LEFT JOIN ocup o ON o."kit_id" = k."id"
  CROSS JOIN LATERAL dividir_cota_meia(k."quantidade_meia", COALESCE(o.idoso,0)::INT, COALESCE(o.pcd,0)::INT,
       COALESCE(o.legadas,0)::INT, k."somente_60_mais", k."aceita_pcd") d
)
UPDATE "kit_tipos_inscricao" kt SET "quantidade" = CASE kt."tipo"
    WHEN 'INTEIRA' THEN c."quantidade"
    WHEN 'ECONOMICA' THEN CASE WHEN c."aceita_economica" THEN c."quantidade_economica" ELSE c.economica END
    WHEN 'MEIA_IDOSO' THEN c.idoso WHEN 'MEIA_PCD' THEN c.pcd ELSE 0 END
FROM calc c WHERE kt."kit_id" = c.kit_id;

INSERT INTO "conversao_tipos_relatorio"("kit_id","relato","detalhe")
SELECT k."id", 'EXCESSO_MEIA', jsonb_build_object('quantidadeMeia', k."quantidade_meia")
FROM "kits" k JOIN "kit_tipos_inscricao" i ON i."kit_id" = k."id" AND i."tipo" = 'MEIA_IDOSO'
JOIN "kit_tipos_inscricao" p ON p."kit_id" = k."id" AND p."tipo" = 'MEIA_PCD'
WHERE i."quantidade" + p."quantidade" > k."quantidade_meia";

-- 4) contadores
SELECT recalcular_contadores_tipo_inscricao(NULL);

-- 5) preços por lote
INSERT INTO "lote_kit_precos"("lote_id","tipo","valor")
SELECT l."id", t, CASE t
  WHEN 'INTEIRA' THEN l."valor"
  WHEN 'ECONOMICA' THEN COALESCE(l."valor_economica", NULLIF(l."valor_meia",0), NULLIF(l."valor",0), 1)
  ELSE COALESCE(NULLIF(l."valor_meia",0), l."valor") END
FROM "lotes_kit" l CROSS JOIN unnest(enum_range(NULL::"TipoInscricao")) t
ON CONFLICT ("lote_id","tipo") DO NOTHING;
INSERT INTO "conversao_tipos_relatorio"("kit_id","lote_id","relato","detalhe")
SELECT l."kit_id", l."id", 'PRECO_ECONOMICA_DERIVADO', jsonb_build_object('valorMeia', l."valor_meia")
FROM "lotes_kit" l WHERE l."valor_economica" IS NULL;
```

Por fim, `CREATE OR REPLACE FUNCTION enforce_event_registration_capacity()`. Partir da versão de `20261203103000_economica_price_only_on_lots/migration.sql` e aplicar três trocas:
- (a) o `CASE NEW."tipo_preco_kit"` vira `SELECT "quantidade" INTO v_kit_quantidade FROM "kit_tipos_inscricao" WHERE "kit_id" = NEW."kit_id" AND "tipo" = NEW."tipo_inscricao"`, com `IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='TIPO_INSCRICAO_INVALIDO'`; a cota NULL (INTEIRA sem limite) continua liberada;
- (b) a contagem de ocupação do kit filtra `"tipo_inscricao" = NEW."tipo_inscricao"`, e `v_novo_consumo_kit` passa a comparar `OLD."tipo_inscricao" IS DISTINCT FROM NEW."tipo_inscricao"` no lugar de `tipo_preco_kit`;
- (c) o limite do evento vira `SUM(quantidade)` de `kit_tipos_inscricao` dos kits ativos com `participa_capacidade_venda` (NULL se alguma linha tiver `quantidade` NULL) + `COUNT` das inscrições legadas ativas (`tipo_inscricao IS NULL`) do evento.
- Linhas com `NEW."tipo_inscricao" IS NULL` (legadas) saem do bloco de consumo de kit.
- Remover o `PERFORM ... FOR UPDATE` condicionado à Econômica e travar o kit sempre que houver `kit_id`, antes do evento (mesma ordem de locks da Spec 10).

- [x] **Step 4: aplicar e rodar**

Run: `cd BackEnd && npm run test:docker:migrate && <integração do arquivo da conversão> && npm run test:docker:integration`
Expected: PASS, incluindo a suíte existente (os escritores antigos passam pela derivação de transição).

- [x] **Step 5: aplicar no `contapassosv2`**

Run: `cd BackEnd && npm run db:deploy`
Expected: aplicada. Se abortar numa pré-condição, resolver o dado no banco local (expirar a troca ou finalizar o pedido pelo worker) e repetir.

- [ ] **Step 6: commit**

```bash
git add BackEnd/prisma/migrations/20261210101000_tipos_inscricao_converter BackEnd/src/modules/tipos-inscricao/__tests__/conversao.integration.test.ts
git commit -m "Add: Conversao de inscricoes, cotas e precos para os cinco tipos"
```

### Task 1.4: lotes com virada só manual (banco)

**Files:**
- Create: `BackEnd/prisma/migrations/20261210102000_lotes_virada_manual/migration.sql`
- Test: `BackEnd/src/modules/kits/__tests__/lotes-virada-manual.integration.test.ts`

- [x] **Step 1: teste que falha**

```ts
import { afterAll, describe, expect, it } from 'vitest';
import { db, criarUsuario, criarEvento, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite('lotes: virada manual no banco', () => {
  afterAll(limparFixtures);
  it('impede dois lotes ativos no mesmo kit', async () => {
    const admin = await criarUsuario('ADMIN');
    const evento = await criarEvento(admin.id);
    const kit = await db.kit.create({ data: { eventoId: evento.id, nome: 'Kit teste', valor: 100, quantidade: 10 } });
    await db.loteKit.create({ data: { kitId: kit.id, numero: 1, valor: 100, inicioEm: new Date() } });
    await expect(db.loteKit.create({ data: { kitId: kit.id, numero: 2, valor: 200, inicioEm: new Date() } }))
      .rejects.toThrow(/lotes_kit_um_ativo_por_kit/);
  });
  it('atingir a quantidade não inicia o próximo lote', async () => {
    // cria kit com lote 1 ativo (inicio_quantidade nulo após a migration) e lote 2 aguardando,
    // insere inscrições VENDA CONFIRMADA com lote_kit_id = lote1 e verifica:
    // lote2.inicioEm continua null e lote1.vagasConsumidas == quantidade inserida.
  });
});
```

Completar o segundo caso com as inscrições criadas por `criarInscricao` (fixture existente, `pedido-acesso.fixtures.ts:74`) passando `loteKitId` e `status: 'CONFIRMADA'`. Se a fixture não aceitar `loteKitId`, estendê-la com esse parâmetro opcional.

- [x] **Step 2: rodar e ver falhar.** Expected: FAIL no primeiro caso (o índice ainda não existe).

- [x] **Step 3: escrever o SQL**

```sql
-- 1) Gravar as viradas devidas (lógica atual de planejarViradas, kit-lotes.service.ts:232-261, com relógio do banco)
DO $$
DECLARE r RECORD; prox RECORD; v_ocup INT; v_agora TIMESTAMP(3) := statement_timestamp(); v_virou BOOLEAN;
BEGIN
  FOR r IN SELECT DISTINCT "kit_id" FROM "lotes_kit" LOOP
    LOOP
      v_virou := FALSE;
      FOR prox IN
        SELECT a."id" AS atual_id, a."numero", a."inicio_quantidade", p."id" AS prox_id,
               COALESCE(p."inicio_programado_em", p."inicio_em") AS programado
        FROM "lotes_kit" a JOIN "lotes_kit" p ON p."kit_id" = a."kit_id" AND p."numero" = a."numero" + 1
        WHERE a."kit_id" = r."kit_id" AND a."inicio_em" <= v_agora AND (p."inicio_em" IS NULL OR p."inicio_em" > v_agora)
        ORDER BY a."numero"
      LOOP
        SELECT COALESCE(SUM("vagas_reservadas_ativas" + "vagas_consumidas"),0) INTO v_ocup
          FROM "lotes_kit" WHERE "kit_id" = r."kit_id" AND "numero" <= prox."numero";
        IF (prox.programado IS NOT NULL AND prox.programado <= v_agora)
           OR (prox."inicio_quantidade" IS NOT NULL AND v_ocup >= prox."inicio_quantidade") THEN
          UPDATE "lotes_kit" SET "inicio_em" = LEAST(COALESCE(prox.programado, v_agora), v_agora),
                 "iniciadoPor" = CASE WHEN prox.programado IS NOT NULL AND prox.programado <= v_agora THEN 'DATA' ELSE 'QUANTIDADE' END::"IniciadoPorLote"
           WHERE "id" = prox.prox_id;
          UPDATE "lotes_kit" SET "finalizado_em" = v_agora WHERE "id" = prox.atual_id AND ("finalizado_em" IS NULL OR "finalizado_em" > v_agora);
          INSERT INTO "conversao_tipos_relatorio"("kit_id","lote_id","relato") VALUES (r."kit_id", prox.prox_id, 'VIRADA_MATERIALIZADA');
          v_virou := TRUE;
          EXIT;
        END IF;
      END LOOP;
      EXIT WHEN NOT v_virou;
    END LOOP;
  END LOOP;
END $$;

-- 2) converter para manual
INSERT INTO "conversao_tipos_relatorio"("kit_id","lote_id","relato","detalhe")
SELECT "kit_id","id",'AGENDAMENTO_DESCARTADO', jsonb_build_object('inicioProgramadoEm',"inicio_programado_em",'inicioQuantidade',"inicio_quantidade")
FROM "lotes_kit" WHERE "inicio_programado_em" IS NOT NULL OR "inicio_quantidade" IS NOT NULL;
UPDATE "lotes_kit" SET
  "inicio_em" = CASE WHEN "inicio_em" > statement_timestamp() THEN NULL ELSE "inicio_em" END,
  "finalizado_em" = CASE WHEN "finalizado_em" > statement_timestamp() THEN NULL ELSE "finalizado_em" END,
  "inicio_programado_em" = NULL, "inicio_quantidade" = NULL, "escopo_quantidade" = NULL, "vagas_reposicao_reserva" = 0;

-- 3) um ativo por kit: finalizar os anteriores ao mais recente
WITH ativos AS (
  SELECT "id","kit_id", ROW_NUMBER() OVER (PARTITION BY "kit_id" ORDER BY "numero" DESC) AS ordem
  FROM "lotes_kit" WHERE "inicio_em" IS NOT NULL AND "finalizado_em" IS NULL
)
UPDATE "lotes_kit" l SET "finalizado_em" = statement_timestamp()
FROM ativos a WHERE l."id" = a."id" AND a.ordem > 1;
INSERT INTO "conversao_tipos_relatorio"("kit_id","relato")
SELECT k."id",'KIT_SEM_LOTE_ATIVO' FROM "kits" k
WHERE NOT EXISTS (SELECT 1 FROM "lotes_kit" l WHERE l."kit_id" = k."id" AND l."inicio_em" IS NOT NULL AND l."finalizado_em" IS NULL);

CREATE UNIQUE INDEX "lotes_kit_um_ativo_por_kit" ON "lotes_kit"("kit_id")
  WHERE "inicio_em" IS NOT NULL AND "finalizado_em" IS NULL;
ALTER TABLE "lotes_kit" ADD CONSTRAINT "lotes_kit_finalizado_exige_inicio" CHECK ("finalizado_em" IS NULL OR "inicio_em" IS NOT NULL);
```

Depois, `CREATE OR REPLACE FUNCTION "contabilizar_vaga_lote_inscricao"()`, partindo da versão de `20260727120000_lote_quantity_threshold_on_current_lot/migration.sql`:
- **manter** o carimbo de `lote_vaga_consumida_em`, a recusa `LOTE_HISTORICO_IMUTAVEL`, o lock dos kits, os decrementos e incrementos de `vagas_reservadas_ativas`/`vagas_consumidas` e a recusa `LOTE_CAPACIDADE_EXCEDIDA` para lote finalizado;
- **remover** os dois blocos que incrementam `vagas_reposicao_reserva`, o bloco que consome a reposição e recusa por limite (`IF v_delta > 0 AND v_limite IS NOT NULL ...`) e o bloco final que inicia o próximo lote, encerra `pedidos_kits_lotes` e atualiza `kits.valor` (`IF v_limite IS NOT NULL AND v_proximo_inicio IS NULL ...`);
- remover as variáveis que ficarem sem uso.

- [x] **Step 4: aplicar e rodar**

Run: `cd BackEnd && npm run test:docker:migrate && <integração de lotes-virada-manual> && npm run test:docker:integration`
Expected: o arquivo novo passa. Testes existentes que afirmam virada automática por data ou quantidade (procurar com `grep -rln "QUANTIDADE\|inicioProgramadoEm\|vagasReposicaoReserva" BackEnd/src --include=*.test.ts`) **falham por desenho**. Marcá-los com `it.skip` e o comentário `// Etapa 4 reescreve: virada so manual (Spec D13)`, e listá-los no relatório da etapa. Proibido apagar sem substituto.

- [x] **Step 5:** `npm run db:deploy` no `contapassosv2`.

- [ ] **Step 6: commit**

```bash
git add BackEnd/prisma/migrations/20261210102000_lotes_virada_manual BackEnd/src/modules/kits/__tests__ BackEnd/src
git commit -m "Add: Lotes com virada somente manual no banco"
```

### Task 1.5: script de verificação da conversão

**Files:**
- Create: `BackEnd/src/scripts/tipos-inscricao/verificar-conversao.ts`
- Modify: `BackEnd/package.json` (script `"db:verificar-tipos": "node scripts/assert-local-database.mjs && tsx src/scripts/tipos-inscricao/verificar-conversao.ts"`)

- [x] **Step 1: implementar** (somente leitura; código de saída ≠ 0 em divergência):

```ts
import { dbPrimary, disconnectDatabase } from '../../config/database.js';

type Divergencia = { verificacao: string; detalhe: unknown };
async function main() {
  const db = dbPrimary();
  const divergencias: Divergencia[] = [];
  const checar = async (verificacao: string, sql: Promise<unknown[]>) => {
    const linhas = await sql;
    if (linhas.length > 0) divergencias.push({ verificacao, detalhe: linhas.slice(0, 20) });
  };
  await checar('contadores x inscricoes', db.$queryRaw`
    SELECT kt.kit_id, kt.tipo, kt.reservadas, kt.confirmadas, c.res, c.conf FROM kit_tipos_inscricao kt
    LEFT JOIN LATERAL (SELECT
      COUNT(*) FILTER (WHERE i.status IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO')) AS res,
      COUNT(*) FILTER (WHERE i.status = 'CONFIRMADA') AS conf
      FROM inscricoes i WHERE i.kit_id = kt.kit_id AND i.tipo_inscricao = kt.tipo AND i.tipo_vaga = 'VENDA') c ON TRUE
    WHERE kt.reservadas <> c.res OR kt.confirmadas <> c.conf`);
  await checar('kits sem 5 tipos', db.$queryRaw`SELECT k.id FROM kits k LEFT JOIN kit_tipos_inscricao t ON t.kit_id = k.id GROUP BY k.id HAVING COUNT(t.tipo) <> 5`);
  await checar('lotes sem 5 precos', db.$queryRaw`SELECT l.id FROM lotes_kit l LEFT JOIN lote_kit_precos p ON p.lote_id = l.id GROUP BY l.id HAVING COUNT(p.tipo) <> 5`);
  await checar('tipo nulo fora do legado', db.$queryRaw`SELECT id FROM inscricoes WHERE tipo_inscricao IS NULL
    AND NOT (tipo_preco_kit = 'MEIA' AND (categoria_especial_kit IS NULL OR categoria_especial_kit = 'prof_saude'))`);
  await checar('mais de um lote ativo', db.$queryRaw`SELECT kit_id FROM lotes_kit WHERE inicio_em IS NOT NULL AND finalizado_em IS NULL GROUP BY kit_id HAVING COUNT(*) > 1`);
  await checar('soma de cotas (fora dos relatados)', db.$queryRaw`
    SELECT k.id FROM kits k JOIN LATERAL (SELECT SUM(quantidade) AS soma FROM kit_tipos_inscricao WHERE kit_id = k.id) s ON TRUE
    WHERE k.quantidade IS NOT NULL AND s.soma + (SELECT COUNT(*) FROM inscricoes i WHERE i.kit_id = k.id AND i.tipo_inscricao IS NULL
      AND i.tipo_vaga = 'VENDA' AND i.status IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA'))
      <> k.quantidade + k.quantidade_meia + CASE WHEN k.aceita_economica THEN k.quantidade_economica ELSE (SELECT quantidade FROM kit_tipos_inscricao WHERE kit_id = k.id AND tipo = 'ECONOMICA') END
      AND NOT EXISTS (SELECT 1 FROM conversao_tipos_relatorio r WHERE r.kit_id = k.id AND r.relato = 'EXCESSO_MEIA')`);
  const relatorio = await db.$queryRaw<Array<{ relato: string; total: bigint }>>`SELECT relato, COUNT(*) AS total FROM conversao_tipos_relatorio GROUP BY relato ORDER BY relato`;
  const porTipo = await db.$queryRaw`SELECT COALESCE(tipo_inscricao::text, 'LEGADO') AS tipo, COUNT(*) FROM inscricoes GROUP BY 1 ORDER BY 1`;
  console.table(relatorio.map((r) => ({ relato: r.relato, total: Number(r.total) })));
  console.table(porTipo);
  if (divergencias.length > 0) { console.error(JSON.stringify(divergencias, null, 2)); process.exitCode = 1; }
  else console.log('[verificar-conversao] OK');
}
main().finally(disconnectDatabase);
```

- [x] **Step 2: hash das legadas antes e depois (Spec 4.6.3).** Antes da T1.3 no `contapassosv2`, se já tiver sido aplicada, recopiar pela Task 0.2. Executar:
`docker exec contapassosv2 psql -U postgres -d contapassos -Atc "SELECT md5(string_agg(md5(row(i.*)::text), '' ORDER BY id)) FROM inscricoes i WHERE tipo_preco_kit='MEIA' AND (categoria_especial_kit IS NULL OR categoria_especial_kit='prof_saude')"`.
Guardar o hash em `backups/legadas-antes.md5`. Depois de `db:deploy`, rodar a mesma consulta excluindo as colunas novas (`row(i.id, i.status, i.tipo_preco_kit, i.categoria_especial_kit, i.valor_final, i.kit_id, i.lote_kit_id, i.atualizado_em)`) nos dois momentos. Expected: hashes iguais.

- [x] **Step 3: rodar o verificador**

Run: `cd BackEnd && npm run db:verificar-tipos`
Expected: tabelas de relatório + `[verificar-conversao] OK`.

- [ ] **Step 4: commit**

```bash
git add BackEnd/src/scripts/tipos-inscricao/verificar-conversao.ts BackEnd/package.json
git commit -m "Add: Verificador da conversao de tipos de inscricao"
```

**Revisão da Etapa 1:** migrations aplicadas nos dois bancos, suíte verde (com os skips listados), verificador OK, relatório anexado.

---

## Etapa 2: domínio `tipos-inscricao`

### Task 2.1: `tipo-inscricao.ts` (regras puras)

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/tipo-inscricao.ts`
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/tipo-inscricao.test.ts`

- [x] **Step 1: teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { idadeNoDiaDeNegocio, rotuloTipoInscricao, tipoExibicao, tipoIncluiItens, TIPOS_INSCRICAO } from '../tipo-inscricao.js';

describe('tipo-inscricao', () => {
  it('só a Econômica não inclui itens', () => {
    expect(TIPOS_INSCRICAO.filter(tipoIncluiItens)).toEqual(['INTEIRA', 'SOLIDARIA', 'MEIA_IDOSO', 'MEIA_PCD']);
  });
  it('tipoExibicao: tipo novo, legado prof_saude e legado sem categoria', () => {
    expect(tipoExibicao({ tipoInscricao: 'MEIA_PCD', tipoPrecoKit: 'MEIA', categoriaEspecialKit: 'pcd' })).toBe('MEIA_PCD');
    expect(tipoExibicao({ tipoInscricao: null, tipoPrecoKit: 'MEIA', categoriaEspecialKit: 'prof_saude' })).toBe('LEGADO_PROF_SAUDE');
    expect(tipoExibicao({ tipoInscricao: null, tipoPrecoKit: 'MEIA', categoriaEspecialKit: null })).toBe('LEGADO_MEIA');
  });
  it('rótulos', () => {
    expect(rotuloTipoInscricao('ECONOMICA', 'VENDA')).toBe('Kit econômico');
    expect(rotuloTipoInscricao('INTEIRA', 'CORTESIA')).toBe('Cortesia');
    expect(rotuloTipoInscricao('LEGADO_PROF_SAUDE', 'VENDA')).toBe('Meia profissional da saúde');
  });
  it('idade no fuso de São Paulo: aniversário no próprio dia conta', () => {
    const agora = new Date('2026-12-10T02:30:00Z'); // 09/12 23:30 em SP
    expect(idadeNoDiaDeNegocio(new Date('1966-12-09T00:00:00Z'), agora)).toBe(60);
    expect(idadeNoDiaDeNegocio(new Date('1966-12-10T00:00:00Z'), agora)).toBe(59);
  });
});
```

- [x] **Step 2: rodar.** Expected: FAIL (módulo inexistente).

- [x] **Step 3: implementar**

```ts
import type { TipoInscricao, TipoVaga } from '@prisma/client';

export const TIPOS_INSCRICAO = ['INTEIRA', 'SOLIDARIA', 'MEIA_IDOSO', 'MEIA_PCD', 'ECONOMICA'] as const satisfies readonly TipoInscricao[];
export type TipoExibicao = TipoInscricao | 'LEGADO_PROF_SAUDE' | 'LEGADO_MEIA';

/** Regra única: só a Econômica não leva itens do kit (Spec D2). */
export function tipoIncluiItens(tipo: TipoInscricao): boolean {
  return tipo !== 'ECONOMICA';
}

/** Único leitor autorizado das colunas antigas (Spec 3.2/D5). */
export function tipoExibicao(i: { tipoInscricao: TipoInscricao | null; tipoPrecoKit: string; categoriaEspecialKit: string | null }): TipoExibicao {
  if (i.tipoInscricao) return i.tipoInscricao;
  return i.categoriaEspecialKit === 'prof_saude' ? 'LEGADO_PROF_SAUDE' : 'LEGADO_MEIA';
}

const ROTULOS: Record<TipoExibicao, string> = {
  INTEIRA: 'Inteira', SOLIDARIA: 'Solidária', MEIA_IDOSO: 'Meia Idoso', MEIA_PCD: 'Meia PcD',
  ECONOMICA: 'Kit econômico', LEGADO_PROF_SAUDE: 'Meia profissional da saúde', LEGADO_MEIA: 'Meia-entrada',
};
export function rotuloTipoInscricao(tipo: TipoExibicao, tipoVaga: TipoVaga): string {
  return tipoVaga === 'CORTESIA' ? 'Cortesia' : ROTULOS[tipo];
}

/** Idade na data de negócio (America/Sao_Paulo). */
export function idadeNoDiaDeNegocio(nascimento: Date, agora: Date): number {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora).split('-').map(Number);
  const [ano, mes, dia] = [nascimento.getUTCFullYear(), nascimento.getUTCMonth() + 1, nascimento.getUTCDate()];
  let idade = hoje[0] - ano;
  if (hoje[1] < mes || (hoje[1] === mes && hoje[2] < dia)) idade -= 1;
  return idade;
}
export const IDADE_MINIMA_MEIA_IDOSO = 60;
```

Confirmar que "Meia-entrada" é o rótulo atual da meia sem categoria em `frontEnd/src/lib/inscricao-economica.ts:6-20` e ajustar a constante para o texto exato encontrado lá.

- [x] **Step 4: rodar.** Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/tipos-inscricao/tipo-inscricao.ts BackEnd/src/modules/tipos-inscricao/__tests__/tipo-inscricao.test.ts
git commit -m "Add: Regras do tipo de inscricao"
```

### Task 2.2: `cota-tipo.service.ts` com concorrência real

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/cota-tipo.service.ts`
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/cota-tipo.integration.test.ts`

- [x] **Step 1: teste que falha**

```ts
import { afterAll, describe, expect, it } from 'vitest';
import { db, criarUsuario, criarEvento, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { cotaTipo } from '../cota-tipo.service.js';
import { TIPOS_INSCRICAO } from '../tipo-inscricao.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
suite('cotaTipo', () => {
  afterAll(limparFixtures);
  it.each(TIPOS_INSCRICAO)('última vaga de %s: só 1 de 8 reserva', async (tipo) => {
    const admin = await criarUsuario('ADMIN');
    const evento = await criarEvento(admin.id);
    const kit = await db.kit.create({ data: { eventoId: evento.id, nome: `k-${tipo}`, valor: 100, quantidade: 1 } });
    await db.kitTipoInscricao.update({ where: { kitId_tipo: { kitId: kit.id, tipo } }, data: { quantidade: 1 } });
    const resultados = await Promise.all(Array.from({ length: 8 }, () =>
      db.$transaction((tx) => cotaTipo.reservar(tx, kit.id, tipo))));
    expect(resultados.filter(Boolean)).toHaveLength(1);
    const linha = await db.kitTipoInscricao.findUniqueOrThrow({ where: { kitId_tipo: { kitId: kit.id, tipo } } });
    expect(linha.reservadas).toBe(1);
  });
  it('confirmar move de reservadas para confirmadas; liberarConfirmada devolve', async () => {
    const admin = await criarUsuario('ADMIN');
    const evento = await criarEvento(admin.id);
    const kit = await db.kit.create({ data: { eventoId: evento.id, nome: 'k-ciclo', valor: 100, quantidade: 5 } });
    await db.$transaction(async (tx) => {
      expect(await cotaTipo.reservar(tx, kit.id, 'INTEIRA')).toBe(true);
      await cotaTipo.confirmar(tx, kit.id, 'INTEIRA');
      await cotaTipo.liberarConfirmada(tx, kit.id, 'INTEIRA');
    });
    const linha = await db.kitTipoInscricao.findUniqueOrThrow({ where: { kitId_tipo: { kitId: kit.id, tipo: 'INTEIRA' } } });
    expect([linha.reservadas, linha.confirmadas]).toEqual([0, 0]);
  });
  it('tipo nulo (legada) não altera nada', async () => {
    await db.$transaction(async (tx) => { await cotaTipo.liberarReserva(tx, 'kit-inexistente', null); });
  });
});
```

- [x] **Step 2: rodar a integração do arquivo.** Expected: FAIL (módulo inexistente).

- [x] **Step 3: implementar**

```ts
import type { Prisma, TipoInscricao } from '@prisma/client';

type Tx = Pick<Prisma.TransactionClient, '$executeRaw'>;

export class CotaTipoError extends Error {
  constructor(readonly code: 'COTA_INCONSISTENTE', message: string) { super(message); }
}

/** Cota por tipo (Spec D3). Cada operação é um único UPDATE condicional; tipo nulo (legada) não altera nada. */
export const cotaTipo = {
  async reservar(tx: Tx, kitId: string, tipo: TipoInscricao): Promise<boolean> {
    const linhas = await tx.$executeRaw`
      UPDATE kit_tipos_inscricao SET reservadas = reservadas + 1, atualizado_em = CURRENT_TIMESTAMP
       WHERE kit_id = ${kitId} AND tipo = ${tipo}::"TipoInscricao"
         AND (quantidade IS NULL OR reservadas + confirmadas < quantidade)
         AND EXISTS (SELECT 1 FROM kits k WHERE k.id = ${kitId} AND k.ativo AND k.participa_capacidade_venda
                     AND k.disponivel_para_inscricao AND NOT k.habilitado_para_pdv)`;
    return linhas === 1;
  },
  async liberarReserva(tx: Tx, kitId: string | null, tipo: TipoInscricao | null): Promise<void> {
    if (!kitId || !tipo) return;
    await tx.$executeRaw`UPDATE kit_tipos_inscricao SET reservadas = GREATEST(reservadas - 1, 0), atualizado_em = CURRENT_TIMESTAMP
      WHERE kit_id = ${kitId} AND tipo = ${tipo}::"TipoInscricao"`;
  },
  async confirmar(tx: Tx, kitId: string | null, tipo: TipoInscricao | null): Promise<void> {
    if (!kitId || !tipo) return;
    const linhas = await tx.$executeRaw`UPDATE kit_tipos_inscricao SET reservadas = reservadas - 1, confirmadas = confirmadas + 1,
      atualizado_em = CURRENT_TIMESTAMP WHERE kit_id = ${kitId} AND tipo = ${tipo}::"TipoInscricao" AND reservadas > 0`;
    if (linhas !== 1) throw new CotaTipoError('COTA_INCONSISTENTE', `Reserva do tipo ${tipo} não encontrada no kit ${kitId}`);
  },
  async liberarConfirmada(tx: Tx, kitId: string | null, tipo: TipoInscricao | null): Promise<void> {
    if (!kitId || !tipo) return;
    await tx.$executeRaw`UPDATE kit_tipos_inscricao SET confirmadas = GREATEST(confirmadas - 1, 0), atualizado_em = CURRENT_TIMESTAMP
      WHERE kit_id = ${kitId} AND tipo = ${tipo}::"TipoInscricao"`;
  },
};
```

- [x] **Step 4: rodar.** Expected: PASS (5 + 2 casos).

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/tipos-inscricao/cota-tipo.service.ts BackEnd/src/modules/tipos-inscricao/__tests__/cota-tipo.integration.test.ts
git commit -m "Add: Cota atomica por tipo de inscricao"
```

### Task 2.3: conflitos estruturados e `EstoqueItemError.toConflito`

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/conflito-selecao.ts`
- Modify: `BackEnd/src/services/estoque-item.service.ts:9-23, 35-117`
- Test: `BackEnd/src/services/__tests__/estoque-item-conflito.test.ts`

- [x] **Step 1: teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { EstoqueItemError } from '../estoque-item.service.js';

describe('EstoqueItemError.toConflito', () => {
  it('tamanho esgotado vira alvo TAMANHO', () => {
    const erro = new EstoqueItemError('O tamanho "M" acabou.', 'ESTOQUE_ESGOTADO', 409, { itemKitId: 'i1', tamanho: 'M' });
    expect(erro.toConflito()).toEqual({ alvo: 'TAMANHO', itemKitId: 'i1', tamanho: 'M', mensagem: 'Esse tamanho não está mais disponível.' });
  });
  it('item sem medida esgotado vira alvo ITEM', () => {
    const erro = new EstoqueItemError('Este item acabou.', 'ESTOQUE_ESGOTADO', 409, { itemKitId: 'i2', tamanho: null });
    expect(erro.toConflito()).toEqual({ alvo: 'ITEM', itemKitId: 'i2', mensagem: 'Esse item não está mais disponível.' });
  });
});
```

- [x] **Step 2: rodar.** Expected: FAIL (o construtor não aceita o 4º argumento).

- [x] **Step 3: implementar.** `conflito-selecao.ts`:

```ts
import type { TipoInscricao } from '@prisma/client';

export type ConflitoSelecao =
  | { alvo: 'TIPO'; tipo: TipoInscricao; motivo?: 'COTA' | 'SEM_LOTE' | 'ITEM_OBRIGATORIO_ESGOTADO'; mensagem: string }
  | { alvo: 'ITEM'; itemKitId: string; mensagem: string }
  | { alvo: 'TAMANHO'; itemKitId: string; tamanho: string; mensagem: string }
  | { alvo: 'PRECO'; precoAtual: number; mensagem: string }
  | { alvo: 'MODALIDADE'; categoriaId: string; mensagem: string };

export const MENSAGENS_CONFLITO = {
  TIPO: 'Esse tipo de inscrição esgotou.',
  SEM_LOTE: 'As vendas deste kit estão pausadas no momento.',
  ITEM: 'Esse item não está mais disponível.',
  TAMANHO: 'Esse tamanho não está mais disponível.',
  PRECO: 'O lote virou. Confira o novo valor.',
  MODALIDADE: 'Essa modalidade não está disponível para este kit.',
} as const;

export class SelecaoIndisponivelError extends Error {
  readonly code = 'SELECAO_INDISPONIVEL';
  constructor(readonly conflitos: ConflitoSelecao[]) { super('Seleção indisponível'); }
}
```

Em `estoque-item.service.ts`, o construtor ganha `readonly alvo: { itemKitId: string; tamanho: string | null } | null = null` e o método:

```ts
toConflito(): ConflitoSelecao | null {
  if (this.code !== 'ESTOQUE_ESGOTADO' || !this.alvo) return null;
  return this.alvo.tamanho
    ? { alvo: 'TAMANHO', itemKitId: this.alvo.itemKitId, tamanho: this.alvo.tamanho, mensagem: MENSAGENS_CONFLITO.TAMANHO }
    : { alvo: 'ITEM', itemKitId: this.alvo.itemKitId, mensagem: MENSAGENS_CONFLITO.ITEM };
}
```

Nos dois `throw ... 'ESTOQUE_ESGOTADO'` de `decrementarEstoqueItemEvento` (`:82-85`, `:113-116`), passar `409, { itemKitId, tamanho }` e `409, { itemKitId, tamanho: null }`. O `toPayload()` atual não muda.

- [x] **Step 4: rodar o teste + typecheck**

Run: `cd BackEnd && npx vitest run src/services/__tests__/estoque-item-conflito.test.ts && npx tsc --noEmit -p tsconfig.json`
Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/tipos-inscricao/conflito-selecao.ts BackEnd/src/services/estoque-item.service.ts BackEnd/src/services/__tests__/estoque-item-conflito.test.ts
git commit -m "Add: Conflitos estruturados de selecao e estoque"
```

**Revisão da Etapa 2:** unitários e integrações da etapa verdes, typecheck verde, nenhum consumidor alterado ainda.

---


## Etapa 3: disponibilidade, conferência, vínculo e remoção das rotas antigas

### Task 3.1: termos v3 e aviso da Solidária

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/termos-inscricao.ts`
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/termos-inscricao.test.ts`

- [x] **Step 1: teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { hashTermoInscricao, termoExigido, TERMOS_INSCRICAO } from '../termos-inscricao.js';

describe('termos de inscricao', () => {
  it('versões vigentes', () => {
    expect(termoExigido('MEIA_IDOSO')?.versao).toBe('meia-idoso-v3');
    expect(termoExigido('MEIA_PCD')?.versao).toBe('meia-pcd-v3');
    expect(termoExigido('SOLIDARIA')?.versao).toBe('solidaria-v1');
    expect(termoExigido('ECONOMICA')?.versao).toBe('economica-v3');
    expect(termoExigido('INTEIRA')).toBeNull();
  });
  it('termos das meias e da Solidária incluem a camiseta e não falam em retirada com documento', () => {
    for (const tipo of ['MEIA_IDOSO', 'MEIA_PCD', 'SOLIDARIA'] as const) {
      expect(TERMOS_INSCRICAO[tipo].conteudo).toContain('inclusive a camiseta');
      expect(TERMOS_INSCRICAO[tipo].conteudo).not.toMatch(/documento oficial com foto/);
      expect(TERMOS_INSCRICAO[tipo].conteudo).not.toContain('—');
    }
  });
  it('hash estável', () => {
    expect(hashTermoInscricao('MEIA_PCD')).toMatch(/^[a-f0-9]{64}$/);
  });
});
```

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: implementar.** Os textos são exatamente os da Spec 8.3. A Econômica reexporta `TERMO_ECONOMICA`/`HASH_TERMO_ECONOMICA` de `meia-entrada.constants.ts`.

```ts
import { createHash } from 'node:crypto';
import type { TipoInscricao } from '@prisma/client';
import { HASH_TERMO_ECONOMICA, TERMO_ECONOMICA } from '../meia-entrada/meia-entrada.constants.js';

type Termo = { versao: string; titulo: string; conteudo: string };
const KIT_COMPLETO = 'Esta inscrição inclui o kit completo do atleta, com os mesmos itens da inscrição inteira, inclusive a camiseta no tamanho escolhido, além de número de peito, chip de cronometragem, medalha e brindes pós-prova.';

export const TERMOS_INSCRICAO: Record<'MEIA_IDOSO' | 'MEIA_PCD' | 'SOLIDARIA', Termo> = {
  MEIA_IDOSO: {
    versao: 'meia-idoso-v3',
    titulo: 'Termo de Inscrição com Meia-Entrada para Pessoa Idosa',
    conteudo: [
      'Declaro que o atleta beneficiário desta inscrição possui 60 anos ou mais e que os dados informados são verdadeiros.',
      `Seguindo a Lei nº 10.741/2003 (Estatuto da Pessoa Idosa), a pessoa idosa tem desconto de 50% para acessar o evento. ${KIT_COMPLETO}`,
    ].join('\n\n'),
  },
  MEIA_PCD: {
    versao: 'meia-pcd-v3',
    titulo: 'Termo de Inscrição com Meia-Entrada para Pessoa com Deficiência',
    conteudo: [
      'Declaro que o atleta beneficiário desta inscrição é uma pessoa com deficiência e que as informações apresentadas são verdadeiras.',
      `Conforme a Lei nº 12.933/2013 e o Decreto nº 8.537/2015, a pessoa com deficiência tem direito ao pagamento de meia-entrada para acesso a eventos esportivos, mediante comprovação da sua condição. ${KIT_COMPLETO}`,
      'Comprometo-me a enviar um laudo ou documento comprobatório válido, em formato de imagem ou PDF, para análise da organização.',
      'Estou ciente de que, caso o documento não seja aprovado, minha inscrição será cancelada e, quando houver pagamento, o processo de estorno será iniciado.',
      'Estou ciente de que os documentos enviados serão utilizados exclusivamente para análise da elegibilidade à meia-entrada, conforme o aviso de privacidade da plataforma.',
    ].join('\n\n'),
  },
  SOLIDARIA: {
    versao: 'solidaria-v1',
    titulo: 'Aviso da Inscrição Solidária',
    conteudo: [
      'Declaro que vou doar 1 kg de alimento não perecível, a ser entregue na retirada do kit, em apoio à ação solidária do evento.',
      KIT_COMPLETO,
    ].join('\n\n'),
  },
};

export function termoExigido(tipo: TipoInscricao): Termo | null {
  if (tipo === 'ECONOMICA') return { versao: TERMO_ECONOMICA.versao, titulo: TERMO_ECONOMICA.titulo, conteudo: TERMO_ECONOMICA.conteudo };
  return tipo === 'INTEIRA' ? null : TERMOS_INSCRICAO[tipo];
}

export function hashTermoInscricao(tipo: TipoInscricao): string | null {
  if (tipo === 'ECONOMICA') return HASH_TERMO_ECONOMICA;
  const termo = termoExigido(tipo);
  return termo ? createHash('sha256').update(`${termo.versao}\n${termo.conteudo}`).digest('hex') : null;
}
```

Expor em `meia-entrada.routes.ts` (`GET /termos`, `:40`) os termos v3 e o da Solidária junto com os atuais: campo `termosInscricao` com `TERMOS_INSCRICAO`. Os campos existentes continuam, porque o frontend antigo só sai na Etapa 6.

- [x] **Step 4: rodar.** Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/tipos-inscricao/termos-inscricao.ts BackEnd/src/modules/tipos-inscricao/__tests__/termos-inscricao.test.ts BackEnd/src/modules/meia-entrada/meia-entrada.routes.ts
git commit -m "Add: Termos v3 das meias e aviso da inscricao solidaria"
```

### Task 3.2: lote ativo e preços por tipo (leitura)

**Files:**
- Create: `BackEnd/src/modules/kits/lotes.service.ts`
- Test: `BackEnd/src/modules/kits/__tests__/lotes-leitura.test.ts`

- [x] **Step 1: teste que falha (unitário do status por fatos gravados)**

```ts
import { describe, expect, it } from 'vitest';
import { statusLote } from '../lotes.service.js';

const agora = new Date('2026-12-10T12:00:00Z');
describe('statusLote (somente fatos gravados)', () => {
  it('AGUARDANDO sem início', () => expect(statusLote({ inicioEm: null, finalizadoEm: null })).toBe('AGUARDANDO'));
  it('ATIVO com início e sem fim', () => expect(statusLote({ inicioEm: agora, finalizadoEm: null })).toBe('ATIVO'));
  it('FINALIZADO com fim', () => expect(statusLote({ inicioEm: agora, finalizadoEm: agora })).toBe('FINALIZADO'));
});
```

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: implementar a leitura**

```ts
import type { Prisma, TipoInscricao } from '@prisma/client';

export type StatusLote = 'AGUARDANDO' | 'ATIVO' | 'FINALIZADO';
export function statusLote(l: { inicioEm: Date | null; finalizadoEm: Date | null }): StatusLote {
  if (l.finalizadoEm) return 'FINALIZADO';
  return l.inicioEm ? 'ATIVO' : 'AGUARDANDO';
}

type Db = Pick<Prisma.TransactionClient, 'loteKit'>;
export type LoteAtivo = { id: string; numero: number; precos: Record<TipoInscricao, number> };

/** Lote ativo do kit (no máximo um, pelo índice lotes_kit_um_ativo_por_kit) com os 5 preços. */
export async function obterLoteAtivo(db: Db, kitId: string): Promise<LoteAtivo | null> {
  const lote = await db.loteKit.findFirst({
    where: { kitId, inicioEm: { not: null }, finalizadoEm: null },
    select: { id: true, numero: true, precos: { select: { tipo: true, valor: true } } },
  });
  if (!lote) return null;
  const precos = Object.fromEntries(lote.precos.map((p) => [p.tipo, p.valor])) as Record<TipoInscricao, number>;
  return { id: lote.id, numero: lote.numero, precos };
}
```

- [x] **Step 4: rodar + typecheck.** Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/kits/lotes.service.ts BackEnd/src/modules/kits/__tests__/lotes-leitura.test.ts
git commit -m "Add: Leitura do lote ativo e precos por tipo"
```

### Task 3.3: disponibilidade por kit (`DisponibilidadeKit`)

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/disponibilidade.service.ts`
- Modify: `BackEnd/src/modules/kits/kits.routes.ts:311-` (o `GET /evento/:eventoId` completo anexa `disponibilidade` a cada kit; o `minimal` não muda)
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/disponibilidade.integration.test.ts`

- [x] **Step 1: teste que falha.** Cenário: kit com INTEIRA cota 1, SOLIDARIA cota 0, item obrigatório "Camiseta" com medidas P (total 1, usada 1) e M (total 1, usada 0), e lote ativo. Esperado:
  - `tipos` INTEIRA `esgotado: false`; SOLIDARIA `esgotado: true, motivoEsgotado: 'COTA'`;
  - medida P `esgotado: true`, M `false`;
  - depois de esgotar M (`UPDATE tamanhos_item_evento SET quantidade_usada = quantidade_total`), INTEIRA vira `esgotado: true, motivoEsgotado: 'ITEM_OBRIGATORIO_ESGOTADO'` e ECONOMICA não é afetada;
  - finalizando o lote sem próximo, os 5 tipos ficam `motivoEsgotado: 'SEM_LOTE'` e `preco: null`.

  Montar o cenário com `db.itemEvento.create` + `db.tamanhoItemEvento.create` + `db.itemKit.create({ data: { kitId, nome: 'Camiseta', temTamanhos: true, itemEventoId } })`, conforme os models em `schema.prisma:1147-1235`.

```ts
const disp = await obterDisponibilidadeKit(db, kit.id);
expect(disp.tipos.find((t) => t.tipo === 'SOLIDARIA')).toMatchObject({ esgotado: true, motivoEsgotado: 'COTA' });
expect(disp.itens[0].tamanhos).toEqual([{ nome: 'P', esgotado: true }, { nome: 'M', esgotado: false }]);
```

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: implementar**

```ts
import type { Prisma, TipoInscricao } from '@prisma/client';
import { obterLoteAtivo } from '../kits/lotes.service.js';
import { tipoIncluiItens, TIPOS_INSCRICAO } from './tipo-inscricao.js';

export type DisponibilidadeKit = {
  kitId: string; loteAtivoId: string | null;
  tipos: Array<{ tipo: TipoInscricao; preco: number | null; esgotado: boolean;
                 motivoEsgotado?: 'COTA' | 'ITEM_OBRIGATORIO_ESGOTADO' | 'SEM_LOTE' }>;
  itens: Array<{ itemKitId: string; nome: string; temTamanhos: boolean; esgotado: boolean;
                 tamanhos?: Array<{ nome: string; esgotado: boolean }> }>;
};

export async function obterDisponibilidadeKit(db: Prisma.TransactionClient, kitId: string): Promise<DisponibilidadeKit> {
  const [lote, cotas, itens] = await Promise.all([
    obterLoteAtivo(db, kitId),
    db.kitTipoInscricao.findMany({ where: { kitId } }),
    db.itemKit.findMany({
      where: { kitId, isOpcional: false }, orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
      select: { id: true, nome: true, temTamanhos: true,
        itemEvento: { select: { quantidadeTotal: true, quantidadeUsada: true,
          tamanhos: { orderBy: { ordem: 'asc' }, select: { nome: true, quantidadeTotal: true, quantidadeUsada: true } } } } },
    }),
  ]);
  const itensDisp = itens.map((item) => {
    const estoque = item.itemEvento;
    const tamanhos = item.temTamanhos
      ? (estoque?.tamanhos ?? []).map((t) => ({ nome: t.nome, esgotado: t.quantidadeUsada >= t.quantidadeTotal }))
      : undefined;
    const esgotado = item.temTamanhos
      ? (tamanhos ?? []).every((t) => t.esgotado)
      : estoque?.quantidadeTotal != null && estoque.quantidadeUsada >= estoque.quantidadeTotal;
    return { itemKitId: item.id, nome: item.nome, temTamanhos: item.temTamanhos, esgotado, ...(tamanhos ? { tamanhos } : {}) };
  });
  const itemObrigatorioEsgotado = itensDisp.some((i) => i.esgotado);
  const tipos = TIPOS_INSCRICAO.map((tipo) => {
    const cota = cotas.find((c) => c.tipo === tipo);
    const semCota = !cota || (cota.quantidade != null && cota.reservadas + cota.confirmadas >= cota.quantidade);
    const motivo = !lote ? 'SEM_LOTE' as const
      : semCota ? 'COTA' as const
      : tipoIncluiItens(tipo) && itemObrigatorioEsgotado ? 'ITEM_OBRIGATORIO_ESGOTADO' as const : undefined;
    return { tipo, preco: lote?.precos[tipo] ?? null, esgotado: Boolean(motivo), ...(motivo ? { motivoEsgotado: motivo } : {}) };
  });
  return { kitId, loteAtivoId: lote?.id ?? null, tipos, itens: itensDisp };
}
```

A rota usa `dbPrimary()` e mantém o `Cache-Control: no-store` existente (`kits.routes.ts:326-329`).

- [x] **Step 4: rodar a integração do arquivo + typecheck.** Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/tipos-inscricao/disponibilidade.service.ts BackEnd/src/modules/tipos-inscricao/__tests__/disponibilidade.integration.test.ts BackEnd/src/modules/kits/kits.routes.ts
git commit -m "Add: Disponibilidade por tipo, item e medida"
```

### Task 3.4: `POST /api/pedidos/conferir-selecao`

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/selecao.schemas.ts` (Zod de `conferir` e `vincular`; move para cá o `beneficiarioSchema` de `pedidos.routes.ts:~480-500`)
- Create: `BackEnd/src/modules/tipos-inscricao/conferir-selecao.service.ts`
- Create: `BackEnd/src/modules/tipos-inscricao/selecao.routes.ts`
- Modify: `BackEnd/src/app.ts` (registrar `selecaoRoutes` com o prefixo `/api/pedidos`, ao lado de `pedidosRoutes`)
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/conferir-selecao.integration.test.ts`

- [x] **Step 1: teste que falha** (com `chamar` das fixtures):
  - seleção válida → 200 `{ ok: true, preco, loteId }`;
  - medida esgotada → 409 com `conflitos: [{ alvo: 'TAMANHO', itemKitId, tamanho: 'P', mensagem: 'Esse tamanho não está mais disponível.' }]` e `disponibilidade.kitId`;
  - `precoEsperado` diferente → conflito `PRECO` com `precoAtual`;
  - Econômica com `tamanhos` não vazio → 400 `ITENS_NAO_PERMITIDOS_ECONOMICA`;
  - item obrigatório com medida sem `tamanhos[itemKitId]` → 400 `TAMANHO_OBRIGATORIO`;
  - sem sessão → 401.

- [x] **Step 2: rodar.** Expected: FAIL (404 na rota).

- [x] **Step 3: implementar.** Schemas:

```ts
import { z } from 'zod';
import { TIPOS_INSCRICAO } from './tipo-inscricao.js';

export const selecaoBaseSchema = z.object({
  eventoId: z.string().min(1), kitId: z.string().min(1), tipo: z.enum(TIPOS_INSCRICAO),
  categoriaId: z.string().min(1), tamanhos: z.record(z.string().min(1), z.string().min(1).max(40)).default({}),
  precoEsperado: z.number().int().min(0).max(2_147_483_647),
});
export const conferirSelecaoSchema = selecaoBaseSchema;
export const vincularSchema = selecaoBaseSchema.extend({
  pedidoId: z.string().min(1).optional(),
  idempotencyKey: z.string().uuid(),
  beneficiario: beneficiarioVinculoSchema,              // o beneficiarioSchema movido + destino 'EU' | 'OUTRO'
  termo: z.object({ versao: z.string().max(80), aceito: z.literal(true) }).optional(),
  comprovacaoMeiaId: z.string().uuid().optional(),
  vincularCpfAoCadastro: z.boolean().optional(),
});
```

`conferirSelecao(db, entrada)`:
1. Carrega a disponibilidade (T3.3), a categoria ativa e os vínculos `KitCategoria` (a regra de `inscricao-economica.service.ts:83-89` vale para todos os tipos).
2. Monta os `ConflitoSelecao`:
   - tipo esgotado → `TIPO` com o motivo;
   - para cada item obrigatório com medida, `tamanhos[item]` precisa existir na lista (senão 400 `TAMANHO_OBRIGATORIO`) e não estar esgotado (senão `TAMANHO`);
   - item sem medida esgotado → `ITEM`;
   - preço diferente do lote ativo → `PRECO`;
   - modalidade fora do kit → `MODALIDADE`.
3. Lança `SelecaoIndisponivelError` se houver conflito.

A rota converte esse erro em 409 `{ ok: false, code, conflitos, disponibilidade }`.

- [x] **Step 4: rodar.** Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/tipos-inscricao BackEnd/src/app.ts
git commit -m "Add: Conferencia da selecao de inscricao sem reserva"
```

### Task 3.5: serviço de vínculo (transação única)

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/vinculo.service.ts`
- Create: `BackEnd/src/modules/tipos-inscricao/elegibilidade.ts` (Idoso por idade; PcD com a validação de comprovante movida de `pedidos.routes.ts:584-617`)
- Modify: `BackEnd/src/modules/tipos-inscricao/selecao.routes.ts` (`POST /vincular`)
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/vincular.integration.test.ts`

- [x] **Step 1: testes que falham** (integração, banco real):
  1. **Primeiro vínculo cria o pedido:** `expiraEm` ≈ agora + 15 min; inscrição `RESERVADA` com `tipoInscricao`; `InscricaoItemKit` criado para cada item obrigatório; `kit_tipos_inscricao.reservadas = 1`; `tamanhos_item_evento.quantidade_usada` +1.
  2. **Segundo vínculo no mesmo pedido** não renova `expiraEm`.
  3. **Última unidade de uma medida:** 8 `vincular` simultâneos (usuários e CPFs distintos, `Promise.all`) → 1 sucesso, 7 respostas 409 com conflito `TAMANHO`; `quantidade_usada = total`; `kit_tipos_inscricao.reservadas = 1` (nenhuma cota presa).
  4. **Duplo clique com a mesma `idempotencyKey`** (`Promise.all` de 2) → mesma `inscricaoId`, 1 inscrição, 1 unidade de estoque.
  5. **Rollback completo:** kit com 2 itens obrigatórios, o 2º esgotado → 409 `TAMANHO`/`ITEM`; reservadas e `quantidade_usada` do 1º item inalteradas.
  6. **Econômica:** sem `InscricaoItemKit`, `lote_kit_id` NULL, `lote_preco_economica_id` = lote ativo; com `tamanhos` → 400.
  7. **MEIA_IDOSO com atleta de 59 anos** → 422 `IDADE_MINIMA_MEIA_IDOSO`; sem termo → 422 `TERMO_OBRIGATORIO`.
  8. **MEIA_PCD sem comprovante** → 422 `COMPROVANTE_MEIA_OBRIGATORIO`; com comprovante → `comprovacoes_meia.inscricao_id` vinculado.
  9. **Pedido expirado** → 409 `PEDIDO_EXPIRADO`.
  10. **Carrinho atravessando a virada:** atleta 1 no lote 1; finalizar o lote 1 direto no banco (`finalizado_em = now()` no 1, `inicio_em = now()` no 2); atleta 2 com `precoEsperado` do lote 2 → sucesso, e as duas inscrições com `valorInscricao` diferentes; `Pedido.valorFinal` = soma.
  11. **Sem lote ativo** → 409 com conflito `TIPO` e motivo `SEM_LOTE`.

  Usar o mock de `validateEmailAddress` do arquivo `inscricao-economica.integration.test.ts:14-22` e o gerador de CPF dele.

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: implementar** `vincular(entrada, ctx)`:

```ts
export async function vincular(entrada: VincularEntrada, ctx: { usuarioId: string; ip: string; userAgent: string | null; log: FastifyBaseLogger }) {
  const db = dbPrimary();
  if (entrada.pedidoId) {
    const existente = await buscarPorIdempotencia(db, entrada.pedidoId, entrada.idempotencyKey);
    if (existente) return { status: 200 as const, ...existente };
  }
  const pre = await validarAntesDaTransacao(db, entrada, ctx);
  // CPF, ban, e-mail, telefone, idade mínima do evento, modalidade, identidade (resolverIdentidadePendente)
  // e duplicidade (buscarInscricaoAtivaPorIdentidadeNoEvento), reaproveitando o código de pedidos.routes.ts:939-1045,
  // depois validarElegibilidade(entrada.tipo, ...).
  try {
    return await db.$transaction(async (tx) => {
      const pedido = await obterOuCriarPedido(tx, entrada, ctx.usuarioId);   // lock do pedido + RASCUNHO + expiraEm > agora_banco; não renova
      const repetida = await buscarPorIdempotencia(tx, pedido.id, entrada.idempotencyKey);
      if (repetida) return { status: 200 as const, ...repetida };
      await bloquearKit(tx, entrada.kitId);
      if (!await cotaTipo.reservar(tx, entrada.kitId, entrada.tipo)) {
        throw new SelecaoIndisponivelError([{ alvo: 'TIPO', tipo: entrada.tipo, motivo: 'COTA', mensagem: MENSAGENS_CONFLITO.TIPO }]);
      }
      const lote = await obterLoteAtivo(tx, entrada.kitId);
      if (!lote) throw new SelecaoIndisponivelError([{ alvo: 'TIPO', tipo: entrada.tipo, motivo: 'SEM_LOTE', mensagem: MENSAGENS_CONFLITO.SEM_LOTE }]);
      const preco = lote.precos[entrada.tipo];
      if (preco !== entrada.precoEsperado) {
        throw new SelecaoIndisponivelError([{ alvo: 'PRECO', precoAtual: preco, mensagem: MENSAGENS_CONFLITO.PRECO }]);
      }
      const itens = tipoIncluiItens(entrada.tipo) ? await reservarItensObrigatorios(tx, entrada.kitId, entrada.tamanhos) : [];
      const inscricao = await tx.inscricao.create({ data: montarInscricao(entrada, pre, pedido.id, lote, preco, ctx) });
      // montarInscricao: status RESERVADA, tipoInscricao, vinculoIdempotencyKey, loteKitId (exceto ECONOMICA),
      // lotePrecoEconomicaId (só ECONOMICA), valorInscricao = preco, valorFinal via calcularTotais, termo (versão, hash, aceitoEm, ip, ua)
      // nos campos termoMeia* (MEIA_*) ou termoEconomica* (ECONOMICA); a Solidária usa termoMeia* com a versão solidaria-v1.
      for (const item of itens) await tx.inscricaoItemKit.create({ data: { inscricaoId: inscricao.id, itemKitId: item.itemKitId, tamanho: item.tamanho } });
      if (pre.comprovacaoId) await vincularComprovacao(tx, pre.comprovacaoId, ctx.usuarioId, inscricao.id); // regra de pedidos.routes.ts:1241-1258
      await recalcularTotaisPedido(pedido.id, tx);
      return { status: 201 as const, pedidoId: pedido.id, inscricaoId: inscricao.id };
    });
  } catch (erro) {
    if (erro instanceof EstoqueItemError && erro.toConflito()) throw new SelecaoIndisponivelError([erro.toConflito()!]);
    if (isUniqueViolation(erro, 'inscricoes_pedido_vinculo_idem_key') && entrada.pedidoId) {
      const repetida = await buscarPorIdempotencia(db, entrada.pedidoId, entrada.idempotencyKey);
      if (repetida) return { status: 200 as const, ...repetida };
    }
    throw erro;
  }
}

async function reservarItensObrigatorios(tx: Prisma.TransactionClient, kitId: string, tamanhos: Record<string, string>) {
  const itens = await tx.itemKit.findMany({
    where: { kitId, isOpcional: false }, select: { id: true, temTamanhos: true, itemEventoId: true },
    orderBy: [{ itemEventoId: 'asc' }, { id: 'asc' }],    // ordem determinística de locks (Spec 10)
  });
  const reservados: Array<{ itemKitId: string; tamanho: string | null }> = [];
  for (const item of itens) {
    const tamanho = item.temTamanhos ? tamanhos[item.id] ?? null : null;
    await decrementarEstoqueItemEvento(item.id, tamanho, tx);
    reservados.push({ itemKitId: item.id, tamanho });
  }
  return reservados;
}
```

**Primeiro vínculo concorrente sem pedido:** quando `pedidoId` vem ausente, `obterOuCriarPedido` cria o pedido dentro da transação. Duas abas criam dois pedidos, e a duplicidade de identidade (verificada de novo dentro da transação, sob o lock do evento que o gatilho de capacidade adquire) barra o segundo atleta igual.

`isUniqueViolation` verifica `Prisma.PrismaClientKnownRequestError` com `code === 'P2002'` e o alvo do índice.

A rota converte:
- `SelecaoIndisponivelError` → 409 `{ ok: false, code, conflitos, disponibilidade: await obterDisponibilidadeKit(dbPrimary(), kitId) }`, lida depois do rollback;
- `ElegibilidadeError` → status e código;
- sucesso → `{ pedido: (await prepararRespostaPedido(...)).pedido, inscricaoId }`.

Depois do commit, `publicarEstadoAtualDoKit(kitId, undefined, lote.id).catch(...)`, como hoje (`pedidos.routes.ts:1361`), com log estruturado.

- [x] **Step 4: rodar a integração do arquivo.** Expected: PASS (11 casos).

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/tipos-inscricao
git commit -m "Add: Vinculo de atleta com reserva atomica de tipo, lote e estoque"
```

### Task 3.6: remover `/iniciar` e `adicionar-inscricao(-terceiro)`

**Files:**
- Modify: `BackEnd/src/modules/pedidos/pedidos.routes.ts` (remover as rotas `:686-726`, `:914-1380` e `:1382-1816`; remover `adicionarInscricaoSchema`, `adicionarInscricaoTerceiroSchema`, `validarRequisitosMeiaEntrada` e `MeiaEntradaValidationError`, se ficarem sem uso; remover os imports órfãos)
- Delete: `BackEnd/src/modules/pedidos/inscricao-economica.service.ts`
- Modify: `BackEnd/src/modules/pedidos/pedido-acesso.ts` (remover a ação `INCLUSAO_INSCRICAO` se ficar sem uso)
- Modify: testes que usam as rotas removidas (`grep -rln "adicionar-inscricao\|/pedidos/iniciar" BackEnd/src BackEnd/k6`), reescritos para `POST /api/pedidos/vincular`
- Modify: `BackEnd/k6/*` (os mesmos endpoints)

- [x] **Step 1: listar os usos**

Run: `grep -rn "adicionar-inscricao\|pedidos/iniciar\|reservarInscricaoEconomica\|INCLUSAO_INSCRICAO" BackEnd/src BackEnd/k6 frontEnd/src`
Expected: a lista que esta tarefa precisa zerar no backend. O frontend segue apontando para as rotas antigas até a Etapa 6, que remove esses usos; nesse intervalo o fluxo de inscrição do frontend fica quebrado no banco local, o que é aceitável porque não há deploy.

- [x] **Step 2: teste de rota removida.** Em `vincular.integration.test.ts`, acrescentar:

```ts
it.each(['/api/pedidos/iniciar', '/api/pedidos/x/adicionar-inscricao', '/api/pedidos/x/adicionar-inscricao-terceiro'])('%s foi removida', async (url) => {
  const resposta = await chamar('POST', url, usuario, {});
  expect(resposta.statusCode).toBe(404);
});
```

- [x] **Step 3: remover o código e reescrever os testes** (`inscricao-economica.integration.test.ts` passa a usar `vincular` com `tipo: 'ECONOMICA'`, mantendo as mesmas asserções de negócio).

- [x] **Step 4: verificar**

Run: `cd BackEnd && npx tsc --noEmit -p tsconfig.json && npm test && npm run test:docker:integration`
Expected: PASS, e o `grep` do Step 1 sem ocorrências no backend.

- [ ] **Step 5: commit**

```bash
git add -A BackEnd
git commit -m "Fix: Remove rotas antigas de inclusao de inscricao no pedido"
```

**Revisão da Etapa 3:** os 11 casos do vínculo, a conferência, a disponibilidade e as rotas removidas passam; a suíte toda está verde.

---

## Etapa 4: lotes por comandos e virada manual

### Task 4.1: comandos de lote no serviço

**Files:**
- Modify: `BackEnd/src/modules/kits/lotes.service.ts`
- Test: `BackEnd/src/modules/kits/__tests__/lotes-comandos.integration.test.ts`

- [x] **Step 1: testes que falham**
  1. `criarLote` com a mesma `idempotencyKey` duas vezes (`Promise.all`) → 1 lote; resposta com a lista completa.
  2. `criarLote` em kit com lote ativo → AGUARDANDO com o próximo número; em kit sem lote ativo → ATIVO com `iniciadoPor = 'MANUAL'` e `mensagem` "Este lote já está vendendo".
  3. `editarLote` em AGUARDANDO altera os 5 preços; em ATIVO → `LoteError('LOTE_VALOR_IMUTAVEL')`; em FINALIZADO → `LOTE_HISTORICO_IMUTAVEL`.
  4. `excluirLote` em AGUARDANDO sem inscrições → removido e os seguintes renumerados; com inscrição → `LOTE_HISTORICO_IMUTAVEL`.
  5. `finalizarLote` do ativo → `finalizadoEm` gravado; próximo AGUARDANDO vira ATIVO; `kits.valor` = INTEIRA do novo.
  6. **Virada concorrente:** dois `finalizarLote` do mesmo lote em `Promise.all` → um "virou", o outro devolve 200 com `mensagem` "Este lote já tinha sido finalizado. Lote ativo: 2"; exatamente um lote ativo.
  7. Último lote sem próximo → finalizado, nenhum ativo, `mensagem` "As vendas deste kit pararam até um novo lote ser criado"; a disponibilidade mostra `SEM_LOTE`.
  8. Finalizar um lote AGUARDANDO → `LOTE_NAO_ATIVO`.
  9. Preços: ECONOMICA 0 → `LOTE_PRECO_INVALIDO`; tipo faltando → erro de validação.

- [x] **Step 2: rodar.** Expected: FAIL.

- [ ] **Step 3: implementar** (todos com `bloquearKit` + `obterAgoraBanco` + `logAuditoria` + publicação depois do commit, feita pela rota):

```ts
export class LoteError extends Error {
  constructor(readonly code: 'LOTE_VALOR_IMUTAVEL' | 'LOTE_HISTORICO_IMUTAVEL' | 'LOTE_NAO_ATIVO' | 'LOTE_PRECO_INVALIDO' | 'LOTE_NAO_ENCONTRADO',
              message: string, readonly statusCode = 409) { super(message); }
}
export const precosLoteSchema = z.object(Object.fromEntries(TIPOS_INSCRICAO.map((t) => [t, z.number().int().min(t === 'ECONOMICA' ? 1 : 0).max(10_000_000)])) as Record<TipoInscricao, z.ZodNumber>);

export async function criarLote(tx: Tx, p: { kitId: string; idempotencyKey: string; precos: Record<TipoInscricao, number>; adminId: string }) {
  await bloquearKit(tx, p.kitId);
  const existente = await tx.loteKit.findFirst({ where: { kitId: p.kitId, criacaoIdempotencyKey: p.idempotencyKey } });
  if (existente) return listarLotes(tx, p.kitId);
  const agora = await obterAgoraBanco(tx);
  const ultimo = await tx.loteKit.findFirst({ where: { kitId: p.kitId }, orderBy: { numero: 'desc' }, select: { numero: true } });
  const temAtivo = Boolean(await obterLoteAtivo(tx, p.kitId));
  const lote = await tx.loteKit.create({ data: {
    kitId: p.kitId, numero: (ultimo?.numero ?? 0) + 1, valor: p.precos.INTEIRA, valorMeia: p.precos.MEIA_IDOSO,
    criacaoIdempotencyKey: p.idempotencyKey,
    ...(temAtivo ? {} : { inicioEm: agora, iniciadoPor: 'MANUAL' as const }),
  } });
  await gravarPrecos(tx, lote.id, p.precos);           // upsert dos 5 (sobrescreve os padrões do gatilho de transição)
  if (!temAtivo) await tx.kit.update({ where: { id: p.kitId }, data: { valor: p.precos.INTEIRA } });
  await auditar(tx, p.adminId, lote.id, 'CRIAR', `Criação do lote ${lote.numero}`);
  return { ...(await listarLotes(tx, p.kitId)), ...(temAtivo ? {} : { mensagem: 'Este lote já está vendendo.' }) };
}

export async function finalizarLote(tx: Tx, p: { kitId: string; loteId: string; adminId: string }) {
  await bloquearKit(tx, p.kitId);
  const lote = await tx.loteKit.findFirst({ where: { id: p.loteId, kitId: p.kitId } });
  if (!lote) throw new LoteError('LOTE_NAO_ENCONTRADO', 'Lote não encontrado.', 404);
  if (statusLote(lote) === 'FINALIZADO') {
    const ativo = await obterLoteAtivo(tx, p.kitId);
    return { ...(await listarLotes(tx, p.kitId)), virou: false,
      mensagem: ativo ? `Este lote já tinha sido finalizado. Lote ativo: ${ativo.numero}` : 'Este lote já tinha sido finalizado.' };
  }
  if (statusLote(lote) !== 'ATIVO') throw new LoteError('LOTE_NAO_ATIVO', 'Só o lote em andamento pode ser finalizado.');
  const agora = await obterAgoraBanco(tx);
  await tx.loteKit.update({ where: { id: lote.id }, data: { finalizadoEm: agora } });
  const proximo = await tx.loteKit.findFirst({ where: { kitId: p.kitId, numero: { gt: lote.numero }, inicioEm: null }, orderBy: { numero: 'asc' } });
  if (proximo) {
    await tx.loteKit.update({ where: { id: proximo.id }, data: { inicioEm: agora, iniciadoPor: 'MANUAL' } });
    await tx.kit.update({ where: { id: p.kitId }, data: { valor: proximo.valor } });
  }
  await auditar(tx, p.adminId, lote.id, 'EDITAR', `Virada manual do lote ${lote.numero}${proximo ? ` para o lote ${proximo.numero}` : ' sem próximo lote'}`);
  return { ...(await listarLotes(tx, p.kitId)), virou: true,
    ...(proximo ? {} : { mensagem: 'As vendas deste kit pararam até um novo lote ser criado.' }) };
}
```

`editarLote` e `excluirLote` seguem o mesmo esqueleto, com as regras da Spec 7.3. `listarLotes` devolve:

```ts
{ lotes: Array<{ id; numero; status: StatusLote; precos: Record<TipoInscricao, number>;
                 inicioEm; finalizadoEm; vagasReservadasAtivas; vagasConsumidas;
                 possuiInscricoes: boolean; editavel: boolean; removivel: boolean }>,
  loteAtivoId: string | null }
```

Os valores vêm do banco, com `_count` de `inscricoes` e `inscricoesPrecoEconomica`.

Em `kit-lotes.service.ts`, `finalizarLoteAgora`/`finalizarLoteNaTransacao` passam a delegar a `finalizarLote`.

- [x] **Step 4: rodar.** Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/kits
git commit -m "Add: Comandos de lote com virada manual idempotente"
```

### Task 4.2: rotas de lote, `PUT /kits/:id/tipos` e o PUT do kit sem lotes

**Files:**
- Modify: `BackEnd/src/modules/kits/kits.routes.ts` (`POST /:kitId/lotes`, `PATCH /:kitId/lotes/:loteId`, `DELETE /:kitId/lotes/:loteId`, `POST /:kitId/lotes/:loteId/finalizar` (substitui o corpo atual com `proximoLoteId`, `:880-`), `PUT /:id/tipos`; `PUT /:id` (`:664-`) recusa `lotes` com 400 `LOTES_POR_COMANDO_PROPRIO` e deixa de aceitar `quantidadeMeia`, `quantidadeEconomica`, `somente60Mais`, `aceitaPcd`, `aceitaProfSaude` e `aceitaEconomica`; `POST /` e `/evento/:eventoId/batch` exigem `precos` dos 5 tipos para o lote 1)
- Test: `BackEnd/src/modules/kits/__tests__/lotes-rotas.integration.test.ts`

- [x] **Step 1: testes que falham** (admin via fixtures):
  - cada rota com sucesso devolve `{ lotes, loteAtivoId }`;
  - não admin → 401/403;
  - `PUT /kits/:id` com `lotes` → 400;
  - `PUT /:id/tipos` abaixo da ocupação → 409 `COTA_ABAIXO_DA_OCUPACAO`;
  - `PUT /:id/tipos` com INTEIRA `null` → ok; com SOLIDARIA `null` → 400;
  - `POST /kits` cria o lote 1 ATIVO com os 5 preços e os 5 tipos com as cotas informadas.

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: implementar.**
  - Rotas com `adminMiddleware` + `strictOriginMiddleware`, como nas rotas admin de escrita existentes. Cada uma abre `dbPrimary().$transaction(...)` com o comando, invalida `invalidarCacheRelatorio(eventoId)` e publica `publicarEventoLote({ tipo: virou ? 'LOTE_VIRADO' : 'LOTE_ATUALIZADO', ... })` **depois do commit**.
  - `PUT /:id/tipos`:

```ts
const tiposSchema = z.object({ tipos: z.array(z.object({ tipo: z.enum(TIPOS_INSCRICAO), quantidade: z.number().int().min(0).nullable() }))
  .length(5).refine((l) => new Set(l.map((t) => t.tipo)).size === 5) });
// Em transação: bloquearKit; para cada tipo, UPDATE ... SET quantidade = $q WHERE kit_id AND tipo AND ($q IS NULL OR reservadas + confirmadas <= $q).
// 0 linhas → 409 COTA_ABAIXO_DA_OCUPACAO { tipo, ocupacao }. quantidade NULL só para INTEIRA (o CHECK do banco garante; responder 400 antes).
// Espelho de transição: kits.quantidade = INTEIRA (removido na Etapa 9).
```

- [x] **Step 4: rodar a integração + typecheck.** Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add BackEnd/src/modules/kits
git commit -m "Add: Rotas de lote e de cotas por tipo no admin"
```

### Task 4.3: retirar a virada automática e o `PedidoKitLote` do código

**Files:**
- Modify: `BackEnd/src/services/kit-lotes.service.ts`:
  - remover `sincronizarLotesDoKit`, `planejarViradas`, `materializarGatilhos`, `calcularCapacidadeLote` (gatilho), `ocupacaoDoGatilho`, `inicioProgramado`, `validarSequencia` e `erroPedidoEncerrado`;
  - `calcularStatusLote` vira um reexport de `statusLote`;
  - `resolverLoteVigente` vira `obterLoteAtivo` ou `KitLoteError('LOTE_NAO_DISPONIVEL')`, sem `pedidoId` nem `loteIdEsperado`;
  - `apresentarKitComLotes` e `publicarEstadoAtualDoKit` usam só fatos gravados;
  - sai `LOTE_REABERTO`.
- Modify: `BackEnd/src/services/lotes-events.service.ts` (tipos `LOTE_VIRADO` | `LOTE_ATUALIZADO` | `LOTE_LOTADO`)
- Modify: os chamadores encontrados por `grep -rn "resolverLoteVigente\|sincronizarLotesDoKit\|pedidoKitLote\|LOTE_REABERTO\|PEDIDO_LOTE_ENCERRADO" BackEnd/src`: `checkout-cortesia.service.ts:275`, `troca-kit.service.ts:131,291`, `unpaid-finalization.service.ts:675`, `inscricoes.routes.ts:1936`, `payment-confirmation.service.ts:1053`, `kits.routes.ts:240,813,1100`
- Modify: os testes marcados com `it.skip` na T1.4, reescritos para virada manual (mesmo cenário de negócio, com `finalizarLote`) ou removidos quando o comportamento deixou de existir (reposição, virada por data ou quantidade). Cada remoção entra no relatório da etapa.

- [x] **Step 1: listar os usos**

Run: `grep -rn "resolverLoteVigente\|sincronizarLotesDoKit\|pedidoKitLote\|LOTE_REABERTO\|PEDIDO_LOTE_ENCERRADO\|inicioProgramadoEm\|inicioQuantidade\|vagasReposicaoReserva" BackEnd/src --include=*.ts`
Expected: a lista de trabalho.

- [x] **Step 2: aplicar as trocas.** `checkout-cortesia` usa `obterLoteAtivo` para devolver a venda; `unpaid-finalization` remove a publicação `LOTE_REABERTO`.

- [x] **Step 3: verificar**

Run: `cd BackEnd && npx tsc --noEmit -p tsconfig.json && npm test && npm run test:docker:integration`
Expected: PASS, sem `it.skip` da T1.4 sobrando, e o `grep` do Step 1 só com as colunas que a Etapa 9 apaga, presentes apenas em `schema.prisma`.

- [ ] **Step 4: commit**

```bash
git add -A BackEnd
git commit -m "Fix: Remove virada automatica de lote e vinculo de pedido ao lote"
```

**Revisão da Etapa 4:** virada concorrente, último lote → `SEM_LOTE`, idempotência de criação e as rotas admin passam; nenhum caminho de código inicia lote sozinho.

---

## Etapa 5: consumidores do backend

Regra comum: ler o tipo por `tipoInscricao`; tratar legadas por `tipoExibicao`; nunca ler `tipoPrecoKit`/`categoriaEspecialKit` fora de `tipo-inscricao.ts`. O teste de estrutura que garante isso entra na T9.3; até lá, conferir com `grep`.

### Task 5.1: confirmação, expiração, remoção, reembolso e webhook

**Files:**
- Modify: `BackEnd/src/services/payment-confirmation.service.ts` (`reservationService.confirmarInscricao(kitId, tx, tipoPrecoKit)` → `cotaTipo.confirmar(tx, kitId, tipoInscricao)` para `tipoVaga = 'VENDA'`; incluir `tipoInscricao` nos `select`)
- Modify: `BackEnd/src/services/unpaid-finalization.service.ts:614-622` (`liberarVagaReservada` → `cotaTipo.liberarReserva`)
- Modify: `BackEnd/src/modules/pedidos/pedidos.routes.ts` (`DELETE /:pedidoId/inscricoes/:inscricaoId`, `:1818-1880`)
- Modify: `BackEnd/src/services/refund.service.ts:317,440` e `BackEnd/src/workers/webhook.worker.ts:410,543` (liberação de confirmada → `cotaTipo.liberarConfirmada`; de reservada → `liberarReserva`)
- Modify: `BackEnd/src/modules/inscricoes/inscricoes.routes.ts:1893-1918` (recaptura e reconfirmação → `cotaTipo.reservar` + `confirmar`)
- Modify: `BackEnd/src/services/reservation.service.ts` (remover `reservarVagaAtomica`, `liberarVagaReservada`, `confirmarInscricao` e `verificarDisponibilidade` de venda; manter cortesia)
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/ciclo-cota.integration.test.ts`

- [x] **Step 1: testes que falham.** Para cada tipo, `vincular` → `confirmarPagamentoAprovado` → reservadas 0 / confirmadas 1 → `refundInscricao` → confirmadas 0 e estoque devolvido. Mais:
  - `finalizarPedidoNaoPago` executado duas vezes → `reservadas` 0 e `quantidade_usada` devolvida uma única vez;
  - `DELETE` da inscrição no carrinho → idem;
  - **legada confirmada** (criada com `tipoPrecoKit: 'MEIA'` e `categoriaEspecialKit: 'prof_saude'` direto no banco) reembolsada → nenhuma linha de `kit_tipos_inscricao` muda.

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: aplicar as trocas.** `cotaTipo.confirmar` lança `COTA_INCONSISTENTE` quando não há reserva. O chamador loga com `kitId`, `tipo` e `inscricaoId` e repara chamando `recalcular_contadores_tipo_inscricao(kitId)` na mesma transação, em vez de engolir o erro.

- [x] **Step 4: verificar**

Run: `cd BackEnd && npx tsc --noEmit -p tsconfig.json && <integração do arquivo> && npm run test:docker:integration`
Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add -A BackEnd
git commit -m "Add: Ciclo de cota por tipo em confirmacao, expiracao e reembolso"
```

### Task 5.2: cortesia, capacidade do evento, métricas e inventário

**Files:**
- Modify: `BackEnd/src/services/checkout-cortesia.service.ts:120-124,275-276` (a conversão venda↔cortesia usa `cotaTipo` com o `tipoInscricao` da inscrição e `obterLoteAtivo`)
- Modify: `BackEnd/src/modules/inscricoes/cortesia.routes.ts:705`, `inscricoes.routes.ts:2350,2981`, `services/cortesias-legado-import.runner.ts:546` (gravar `tipoInscricao: 'INTEIRA'`)
- Modify: `BackEnd/src/services/event-capacity-sync.service.ts`, `event-capacity.service.ts` (capacidade e status do evento pela soma de `kit_tipos_inscricao` + legadas ativas; sair dos contadores `vagas_meia_*`/`vagas_economicas_*` do `Kit`)
- Modify: `BackEnd/src/services/kit-inventory.service.ts`, `kit-inventory-presentation.service.ts`, `admin-metrics.service.ts` (ocupação por tipo da tabela nova; legadas numa linha "Legado")
- Test: `BackEnd/src/services/__tests__/event-capacity-tipos.integration.test.ts`

- [x] **Step 1: testes que falham:**
  - evento com 2 kits e cotas por tipo → limite = soma; ao esgotar todas as cotas, o status vira `INSCRICOES_ESGOTADAS` (regra atual de `event_auto_sold_out`);
  - cortesia não consome `kit_tipos_inscricao`;
  - gatilho de capacidade recusa um INSERT com `tipo_inscricao` de um kit sem a linha do tipo (`TIPO_INSCRICAO_INVALIDO`).

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: aplicar as trocas.**

- [x] **Step 4: verificar.** Expected: PASS + suíte verde.

- [ ] **Step 5: commit**

```bash
git add -A BackEnd
git commit -m "Add: Capacidade, cortesia e metricas pelos cinco tipos"
```

### Task 5.3: listagens, filtros, transferência, prestação de contas e PDV (backend)

**Files:**
- Modify: `BackEnd/src/modules/inscricoes/inscricoes.routes.ts`:
  - filtro por tipo (`:1455-1482`) aceita `INTEIRA|SOLIDARIA|MEIA_IDOSO|MEIA_PCD|ECONOMICA|LEGADO` (`LEGADO` = `tipoInscricao: null`); o filtro antigo por nome de kit fica só em `LEGADO_KIT`, para histórico;
  - `formatarEntregaEconomica` (`:577`) → `!tipoIncluiItens(tipo)`;
  - transferência (`:1139`) → `tipo in ['MEIA_IDOSO','MEIA_PCD']` ou legada;
  - as respostas de listagem (`/usuario/minhas`, `:913-1060`; admin; PDV) incluem `tipoInscricao`, `tipoExibicao` e `rotuloTipo` (de `rotuloTipoInscricao`).
- Modify: `BackEnd/src/modules/eventos/prestacao-de-contas.routes.ts`, `services/prestacao-lotes.service.ts` (agrupar por `tipoExibicao`; preço por `lote_kit_precos`)
- Modify: `BackEnd/src/modules/pagamentos/pagamentos.routes.ts`, `services/payment-quote.service.ts` (`tipoInscricao === 'ECONOMICA'` na regra de cupom que zera o pedido, `pedidos.routes.ts:2347-2350`)
- Modify: `BackEnd/src/services/inscricao-duplicidade.service.ts` (remover a sugestão de troca meia→inteira de `payloadDuplicidadeOuTrocaKit`)
- Modify: `BackEnd/src/services/inscricao-kit-modalidade.service.ts` (troca de medida só quando `tipoInscricao && tipoIncluiItens` e a inscrição tem itens)
- Modify: `BackEnd/src/services/kit-selection-validation.service.ts` (remover `validarAusenciaDeItensNaMeia` e a validação de extras; o que restar sem uso também sai)
- Modify: `BackEnd/src/modules/dev/dev.routes.ts`, `BackEnd/scripts/copy-events-to-local.mjs` (copiar `kit_tipos_inscricao` e `lote_kit_precos`), `BackEnd/scripts/reconcile-kit-lotes.ts` (remover; o reconcile de viradas deixou de existir)
- Test: `BackEnd/src/modules/inscricoes/__tests__/listagem-tipo.integration.test.ts`

- [x] **Step 1: testes que falham:**
  - `/usuario/minhas` devolve `rotuloTipo` "Meia PcD" para MEIA_PCD e "Meia profissional da saúde" para a legada;
  - filtro admin `LEGADO` traz só as legadas;
  - a prestação de contas soma por tipo e mantém as legadas numa linha própria;
  - o CSV continua só com CONFIRMADA (o filtro é feito no frontend, `inscritos/page.tsx:1943-1962`; aqui, garantir que a listagem `?status=CONFIRMADA` traz `rotuloTipo`).

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: aplicar as trocas.**

- [x] **Step 4: verificar**

Run: `cd BackEnd && npx tsc --noEmit -p tsconfig.json && npm test && npm run test:docker:integration && grep -rn "tipoPrecoKit\|categoriaEspecialKit" BackEnd/src --include=*.ts | grep -v "__tests__\|tipo-inscricao.ts\|schema"`
Expected: PASS; o `grep` só mostra escritas de transição já cobertas pelo gatilho ou nenhuma ocorrência. Qualquer leitura restante é corrigida nesta tarefa.

- [ ] **Step 5: commit**

```bash
git add -A BackEnd
git commit -m "Add: Tipo de inscricao em listagens, filtros, prestacao de contas e PDV"
```

### Task 5.4: troca meia→inteira desativada

**Files:**
- Modify: `BackEnd/src/modules/inscricoes/trocas-kit.routes.ts` (criação de troca → 409 `TROCA_MEIA_DESATIVADA`, mensagem "A troca de meia para inteira foi desativada.")
- Modify: `BackEnd/src/services/troca-kit.service.ts` (a criação lança o mesmo erro; expiração, conclusão e cancelamento de trocas existentes ficam)
- Test: `BackEnd/src/modules/inscricoes/__tests__/troca-kit-desativada.integration.test.ts`

- [x] **Step 1: teste que falha:** `POST` de criação de troca para uma MEIA_IDOSO confirmada → 409 `TROCA_MEIA_DESATIVADA`; uma troca antiga `AGUARDANDO_PAGAMENTO` (criada direto no banco) ainda expira pelo worker.

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: implementar** (guarda no início da criação, antes de qualquer reserva).

- [x] **Step 4: rodar.** Expected: PASS + suíte verde.

- [ ] **Step 5: commit**

```bash
git add -A BackEnd
git commit -m "Fix: Desativa a troca de meia para inteira"
```

**Revisão da Etapa 5:**
- ciclo de cota completo (confirmação, expiração dupla, remoção, reembolso, webhook), com as legadas sem efeito nas cotas novas;
- capacidade do evento pela soma por tipo;
- listagens com `rotuloTipo`;
- troca desativada;
- `grep` de leitura das colunas antigas zerado fora de `tipo-inscricao.ts`;
- `npm test` + `npm run test:docker:integration` verdes;
- verificador da T1.5 ainda OK no `contapassosv2` (`npm run db:verificar-tipos`).

---

## Etapa 6: frontend do fluxo de inscrição

Regras de UI que valem em todas as tarefas desta etapa e das Etapas 7 e 8 (memórias do projeto):
- classes Tailwind estáticas; variações por lookup map, nunca por interpolação de classe;
- padrões contra overflow horizontal em mobile: `min-w-0` em filhos de flex/grid, `break-words` em textos longos, sem largura fixa maior que a tela;
- sem travessão (em dash) em texto de interface; usar vírgula;
- identidade visual do painel do atleta nas telas do atleta;
- `apiFetch` de `@/lib/api` para as chamadas autenticadas; sem `as any` e sem `@ts-ignore`.

### Task 6.1: test runner do frontend e `lib/tipo-inscricao.ts`

**Files:**
- Modify: `frontEnd/package.json` (devDependency `vitest`; script `"test": "vitest run"`)
- Create: `frontEnd/vitest.config.ts` (ambiente `node`, alias `@` para `src`)
- Create: `frontEnd/src/lib/tipo-inscricao.ts`
- Test: `frontEnd/src/lib/__tests__/tipo-inscricao.test.ts`

Justificativa da dependência: o reducer da seleção e os rótulos concentram regra que precisa de teste automatizado; o repositório não tem runner no frontend e o backend já usa `vitest`, então é a mesma ferramenta.

- [x] **Step 1: instalar.** Run: `cd frontEnd && npm install -D vitest`. Expected: `package-lock.json` atualizado.

- [x] **Step 2: teste que falha**

```ts
import { describe, expect, it } from 'vitest';
import { rotuloTipo, TIPOS_INSCRICAO, tipoIncluiItens } from '../tipo-inscricao';

describe('tipo-inscricao (frontend)', () => {
  it('cinco tipos na ordem de exibição', () =>
    expect(TIPOS_INSCRICAO).toEqual(['INTEIRA', 'SOLIDARIA', 'MEIA_IDOSO', 'MEIA_PCD', 'ECONOMICA']));
  it('só a Econômica não inclui itens', () => {
    expect(tipoIncluiItens('ECONOMICA')).toBe(false);
    expect(tipoIncluiItens('MEIA_PCD')).toBe(true);
  });
  it('rótulos sem travessão', () => {
    for (const t of TIPOS_INSCRICAO) expect(rotuloTipo(t)).not.toContain('—');
    expect(rotuloTipo('MEIA_IDOSO')).toBe('Meia Idoso');
  });
});
```

- [x] **Step 3: rodar.** Run: `cd frontEnd && npm test`. Expected: FAIL (módulo inexistente).

- [x] **Step 4: implementar.** Espelho mínimo do backend; o rótulo de listagens vem pronto do servidor (`rotuloTipo` da T5.3), este arquivo serve à tela de seleção.

```ts
export const TIPOS_INSCRICAO = ['INTEIRA', 'SOLIDARIA', 'MEIA_IDOSO', 'MEIA_PCD', 'ECONOMICA'] as const;
export type TipoInscricao = (typeof TIPOS_INSCRICAO)[number];
const ROTULOS: Record<TipoInscricao, string> = {
  INTEIRA: 'Inteira', SOLIDARIA: 'Solidária', MEIA_IDOSO: 'Meia Idoso', MEIA_PCD: 'Meia PcD', ECONOMICA: 'Econômica',
};
const DESCRICOES: Record<TipoInscricao, string> = {
  INTEIRA: 'Kit completo.',
  SOLIDARIA: 'Kit completo, com doação de 1 kg de alimento na retirada.',
  MEIA_IDOSO: 'Kit completo, para atletas com 60 anos ou mais.',
  MEIA_PCD: 'Kit completo, com envio de laudo para análise.',
  ECONOMICA: 'Sem itens de kit.',
};
export const rotuloTipo = (t: TipoInscricao) => ROTULOS[t];
export const descricaoTipo = (t: TipoInscricao) => DESCRICOES[t];
export const tipoIncluiItens = (t: TipoInscricao) => t !== 'ECONOMICA';
```

Os textos de `DESCRICOES` são os da Spec 8.1; se divergirem, prevalece a Spec.

- [x] **Step 5: rodar.** Expected: PASS. Run também `npx tsc --noEmit -p tsconfig.json`. Expected: sem erros.

- [ ] **Step 6: commit**

```bash
git add frontEnd/package.json frontEnd/package-lock.json frontEnd/vitest.config.ts frontEnd/src/lib/tipo-inscricao.ts frontEnd/src/lib/__tests__/tipo-inscricao.test.ts
git commit -m "Add: Tipos de inscricao no frontend com testes"
```

### Task 6.2: reducer da seleção

**Files:**
- Create: `frontEnd/src/app/eventos/[slug]/inscricao/_components/useSelecaoReducer.ts`
- Test: `frontEnd/src/app/eventos/[slug]/inscricao/_components/__tests__/useSelecaoReducer.test.ts`

O reducer é puro (exporta `selecaoReducer` e `estadoInicial`); o hook só envolve `useReducer`. O estado guarda apenas o que o usuário escolheu; preço, tipos visíveis e "pode avançar" são derivados da `DisponibilidadeKit` na renderização.

- [x] **Step 1: testes que falham**
  1. `ESCOLHER_KIT` limpa tipo, medidas e modalidade.
  2. `ESCOLHER_TIPO` para ECONOMICA limpa `tamanhos`.
  3. `APLICAR_CONFLITOS` com `[{ alvo: 'TAMANHO', itemKitId: 'i1', tamanho: 'P' }]` desmarca só `tamanhos.i1`; tipo, kit e modalidade ficam; `mensagens` recebe a mensagem.
  4. Conflito `TIPO` desmarca o tipo e as medidas; `PRECO` não desmarca nada e grava `precoAtual` para o aviso; `MODALIDADE` desmarca a modalidade.
  5. `REINICIAR` volta ao estado inicial (usado na expiração).
  6. `podeAvancar(estado, disponibilidade)`: falso sem medida de item obrigatório; verdadeiro para ECONOMICA sem medidas.

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: implementar**

```ts
import type { TipoInscricao } from '@/lib/tipo-inscricao';
export type Conflito =
  | { alvo: 'TIPO'; tipo: TipoInscricao; motivo: string; mensagem: string }
  | { alvo: 'ITEM'; itemKitId: string; mensagem: string }
  | { alvo: 'TAMANHO'; itemKitId: string; tamanho: string; mensagem: string }
  | { alvo: 'PRECO'; precoAtual: number; mensagem: string }
  | { alvo: 'MODALIDADE'; mensagem: string };
export type EstadoSelecao = {
  kitId: string | null; tipo: TipoInscricao | null; tamanhos: Record<string, string>;
  categoriaId: string | null; mensagens: string[];
};
export type AcaoSelecao =
  | { type: 'ESCOLHER_KIT'; kitId: string } | { type: 'ESCOLHER_TIPO'; tipo: TipoInscricao }
  | { type: 'ESCOLHER_TAMANHO'; itemKitId: string; tamanho: string } | { type: 'ESCOLHER_MODALIDADE'; categoriaId: string }
  | { type: 'APLICAR_CONFLITOS'; conflitos: Conflito[] } | { type: 'REINICIAR' };
```

`APLICAR_CONFLITOS` percorre os conflitos com `switch (c.alvo)` exaustivo (`const _never: never = c` no `default`).

- [x] **Step 4: rodar.** Expected: PASS.

- [ ] **Step 5: commit**

```bash
git add "frontEnd/src/app/eventos/[slug]/inscricao/_components/useSelecaoReducer.ts" "frontEnd/src/app/eventos/[slug]/inscricao/_components/__tests__"
git commit -m "Add: Reducer da selecao de inscricao com conflitos por alvo"
```

### Task 6.3: `SelecaoStep`

**Files:**
- Create: `frontEnd/src/app/eventos/[slug]/inscricao/_components/SelecaoStep.tsx`
- Reuse: `CategoriaPicker.tsx` (modalidade)

Props: `kits` (com `disponibilidade`), `estado`, `dispatch`, `onAvancar`, `conferindo: boolean`. Sem chamadas de rede.

- [x] **Step 1: implementar a ordem kit → tipo → medidas → modalidade.**
  - Kit: `fieldset` + `legend` + `input type="radio"` nativos.
  - Tipo: `fieldset` de 5 rádios com rótulo, descrição e preço; tipo esgotado fica `disabled` com o texto "SOLD OUT" visível (por `COTA`, `ITEM_OBRIGATORIO_ESGOTADO` ou `SEM_LOTE`), nunca escondido.
  - Medidas: um `fieldset` por item obrigatório com medida (rádios); medida esgotada `disabled` com "SOLD OUT". Oculto na Econômica, com a frase "Sem itens de kit".
  - Modalidade: `CategoriaPicker` existente.
  - Mensagens de conflito numa região `role="status" aria-live="polite"`; ao aplicar conflitos, o foco vai para o primeiro `fieldset` desmarcado.
  - Botão "Avançar" nativo, `disabled` enquanto `!podeAvancar` ou `conferindo`, com o texto "Conferindo..." durante a chamada.
- [x] **Step 2: verificar.** Run: `cd frontEnd && npx tsc --noEmit -p tsconfig.json && npm run lint`. Expected: sem erros.
- [ ] **Step 3: commit** `git commit -m "Add: Etapa de selecao de kit, tipo, medidas e modalidade"` (com `git add` do arquivo).

### Task 6.4: `VinculoStep`

**Files:**
- Create: `frontEnd/src/app/eventos/[slug]/inscricao/_components/VinculoStep.tsx`
- Reuse: `BeneficiarioStep.tsx` (dados do atleta, "Eu" ou "Outra pessoa"); upload do comprovante movido de `page.tsx:864`

- [x] **Step 1: implementar.**
  - Termo do tipo (vindo de `GET /meia-entrada/termos`, campo `termosInscricao` + termo da Econômica) com checkbox nativo obrigatório; Solidária mostra o aviso `solidaria-v1`; Inteira sem termo.
  - MEIA_PCD: envio do comprovante antes do vínculo (fluxo atual de `/comprovantes`), guardando `comprovacaoMeiaId`.
  - `idempotencyKey = crypto.randomUUID()` gerada uma vez por tentativa de vínculo e mantida nas repetições do mesmo envio; nova chave só depois de sucesso ou de mudança na seleção.
  - "Confirmar atleta" chama `POST /pedidos/vincular` com `AbortController` (aborta ao desmontar). Botão desabilitado durante o envio.
  - 409 com `conflitos`: devolve `conflitos` + `disponibilidade` ao orquestrador, que volta para a seleção com `APLICAR_CONFLITOS`.
  - 422 `IDADE_MINIMA_MEIA_IDOSO`: mensagem "Este atleta não tem 60 anos ou mais." com dois botões, "Trocar atleta" (permanece no vínculo) e "Voltar e escolher outro tipo" (seleção, desmarcando só o tipo).
  - 422 `TERMO_OBRIGATORIO`/`COMPROVANTE_MEIA_OBRIGATORIO`: mensagem no campo, foco nele.
  - 409 `PEDIDO_EXPIRADO`: aciona a expiração do orquestrador.
- [x] **Step 2: verificar** (typecheck + lint). Expected: sem erros.
- [ ] **Step 3: commit** `git commit -m "Add: Etapa de vinculo do atleta com termo e comprovante"`.

### Task 6.5: `CarrinhoStep`

**Files:**
- Create: `frontEnd/src/app/eventos/[slug]/inscricao/_components/CarrinhoStep.tsx`
- Modify: `OrderSummary.tsx`, `steps/ResumoStep.tsx` (rótulo pelo `rotuloTipo` do servidor; preço por inscrição; sem extras)

- [x] **Step 1: implementar.** Lista das inscrições do pedido com tipo, kit, medidas, modalidade e preço de cada uma (preços podem diferir depois de uma virada, D15); "Adicionar outro atleta" volta para a seleção mantendo o pedido; "Remover" chama o `DELETE` existente; "Ir para pagamento" segue o checkout atual. `Timer` existente no topo, com `expiraEm` do pedido.
- [x] **Step 2: verificar** (typecheck + lint). Expected: sem erros.
- [ ] **Step 3: commit** `git commit -m "Add: Carrinho com preco por inscricao"`.

### Task 6.6: `page.tsx` orquestrador, login e limpeza

**Files:**
- Modify: `frontEnd/src/app/eventos/[slug]/inscricao/page.tsx`
- Delete: `_components/AuthGate.tsx`, `_components/KitSelector.tsx`, `_components/kitAvailability.ts`, `_components/steps/KitStep.tsx`, `_components/steps/ModalidadeStep.tsx`
- Modify: `frontEnd/src/lib/inscricao-economica.ts` (`rotuloTipoInscricao` delega a `rotuloTipo`, ou é removido se ficar sem uso)

- [x] **Step 1: orquestrador.** Estado de fase como união discriminada:

```ts
type Fase =
  | { fase: 'selecao' } | { fase: 'vinculo' } | { fase: 'carrinho'; pedidoId: string }
  | { fase: 'pagamento'; pedidoId: string } | { fase: 'confirmado'; pedidoId: string };
```

  - Sem sessão: `router.replace('/login?redirect=' + encodeURIComponent('/eventos/' + slug + '/inscricao'))`; o `AuthGate` (`:1552-1557`) sai. Conferir que `login/page.tsx:58-67` e o Google (`google.routes.ts:15-28`) preservam o `redirect`; se o Google não preservar, ajustar no mesmo commit.
  - "Avançar": `POST /pedidos/conferir-selecao`; 200 → `vinculo`; 409 → `APLICAR_CONFLITOS` + troca a disponibilidade do kit pela devolvida.
  - Sucesso do vínculo → `carrinho`.
  - Expiração (fim do `Timer` ou `PEDIDO_EXPIRADO`): `dispatch({ type: 'REINICIAR' })`, fase `selecao`, recarrega os kits e mostra "Seu tempo de reserva acabou. Escolha de novo." em `aria-live`.
  - SSE (`page.tsx:521`): `LOTE_VIRADO`/`LOTE_ATUALIZADO`/`LOTE_LOTADO` recarregam `GET /kits/evento/:id` com `AbortController` (aborta a recarga anterior). A seleção não é apagada; se o preço mudou, a conferência do "Avançar" devolve `PRECO`.
  - Remover `iniciarPedido` (`:886-892`), extras pagos e o estado que só existia para eles.
- [x] **Step 2: verificar**

Run: `cd frontEnd && npx tsc --noEmit -p tsconfig.json && npm run lint && npm test && npm run build && grep -rn "adicionar-inscricao\|pedidos/iniciar\|AuthGate\|KitSelector\|kitAvailability" src`
Expected: tudo passa; o `grep` sem ocorrências.

- [x] **Step 3: roteiro manual** (backend e frontend locais apontando para o `contapassosv2`):
  1. sem login → login → volta à inscrição;
  2. Inteira com medida → vínculo → carrinho → pagamento Pix de teste;
  3. segundo atleta Econômica no mesmo pedido, sem medidas;
  4. Meia Idoso com atleta de 59 anos → as duas opções funcionam;
  5. esgotar uma medida em outra aba e clicar "Avançar" → só a medida desmarcada;
  6. finalizar o lote no admin com a tela aberta → preço novo aparece; atleta já no carrinho mantém o preço;
  7. deixar o prazo acabar → volta ao início;
  8. tudo só com teclado (Tab, setas nos rádios, Enter/Espaço);
  9. largura de 360 px sem rolagem horizontal.
- [ ] **Step 4: commit**

```bash
git add -A frontEnd
git commit -m "Add: Novo fluxo de inscricao por tipo com conferencia e vinculo"
```

**Revisão da Etapa 6:** typecheck, lint, testes e build verdes; roteiro manual completo; nenhum uso das rotas removidas.

---

## Etapa 7: admin de kit e lotes

### Task 7.1: `VagasPorTipo`

**Files:**
- Create: `frontEnd/src/components/eventos/VagasPorTipo.tsx`
- Modify: `frontEnd/src/components/eventos/GerenciadorKits.tsx` (renderiza `VagasPorTipo` por kit salvo)

- [x] **Step 1: implementar.** Tabela com os 5 tipos: cota (`input type="number"`, Inteira aceita vazio = sem limite), reservadas e confirmadas (somente leitura, do servidor). Um botão "Salvar vagas" chama `PUT /kits/:id/tipos`; estado `{ status: 'ocioso' | 'salvando' | 'salvo' | 'erro'; mensagem? }`; 409 `COTA_ABAIXO_DA_OCUPACAO` mostra "A cota de {rótulo} não pode ficar abaixo de {ocupação}." ao lado do campo. Nada é gravado no blur.
- [x] **Step 2: verificar** (typecheck + lint). Expected: sem erros.
- [ ] **Step 3: commit** `git commit -m "Add: Edicao de vagas por tipo no admin do kit"`.

### Task 7.2: `LotesKit`

**Files:**
- Create: `frontEnd/src/components/eventos/LotesKit.tsx`
- Modify: `GerenciadorKits.tsx` (substitui toda a UI de lotes)

- [x] **Step 1: implementar.** O componente recebe `kitId` e a lista inicial; o estado dos lotes só muda com a resposta `{ lotes, loteAtivoId }` do servidor.
  - Tabela: número, status (lookup map de classes por `AGUARDANDO | ATIVO | FINALIZADO`), os 5 preços, reservas e confirmadas.
  - "Novo lote" abre um formulário com os 5 preços pré-preenchidos com os do último lote; o contador "Lote N de M" não muda ao abrir. "Criar lote" chama `POST /kits/:kitId/lotes` com `idempotencyKey` gerada ao abrir o formulário; fica desabilitado durante o envio; "Cancelar" descarta.
  - Edição por linha (só AGUARDANDO): "Editar" → campos → "Salvar" (`PATCH`) ou "Cancelar".
  - "Excluir" só quando `removivel`, com confirmação nativa.
  - "Finalizar lote" no ATIVO abre `<dialog>` com os preços atuais, os preços do próximo lote e as reservas abertas; sem próximo lote, o aviso "Não há próximo lote. As vendas deste kit vão parar até você criar um novo lote." O botão de confirmar chama `POST .../finalizar`; a `mensagem` da resposta aparece em `aria-live`.
  - Todo `setLotes` usa updater funcional ou a resposta do servidor, nunca closure capturada (corrige o padrão de `GerenciadorKits.tsx:1604-1607`).
  - Formulário aberto com alteração não salva: `beforeunload` e confirmação ao trocar de kit.
- [x] **Step 2: remover** de `GerenciadorKits.tsx`: rascunho de lote, `valorPendente`, ids `lote-ui-`, carrossel, `definirModo` e os modos de virada (`:397-428`), data e quantidade de início (`:569-605`), checkboxes de meia, PcD, profissional da saúde, 60+ e Econômica, campos `valorEconomica`/`quantidadeEconomica`/`quantidadeMeia`, UI de opcional pago.
- [x] **Step 3: verificar** (typecheck + lint). Expected: sem erros.
- [ ] **Step 4: commit** `git commit -m "Add: Lotes do kit por comandos explicitos"`.

### Task 7.3: página de edição do evento sem lotes no autosave

**Files:**
- Modify: `frontEnd/src/app/admin/eventos/[id]/editar/page.tsx` (`montarKitPayload` sem `lotes` e sem os campos removidos; `mergeSavedKitIds` (`:579-584`) deixa de tratar lotes; `handleFinalizarLote` (`:1288-1318`) sai, porque `LotesKit` chama a rota; as desistências silenciosas do autosave (`:1184-1212`) passam a mostrar o motivo no banner (`:1681-1686`); o indicador "Salvo" (`:1508-1521`) passa a dizer "Dados do evento salvos", sem sugerir que lotes ou vagas foram salvos)

- [x] **Step 1: aplicar.** Criação de kit novo envia `precos` dos 5 tipos e as cotas (T4.2).
- [x] **Step 2: verificar**

Run: `cd frontEnd && npx tsc --noEmit -p tsconfig.json && npm run lint && npm run build`
Expected: verde.

- [x] **Step 3: roteiro manual:**
  1. criar evento com kit → lote 1 ativo com 5 preços;
  2. "Novo lote" e "Cancelar" → contador inalterado;
  3. "Criar lote" com duplo clique → um lote só;
  4. editar preço de lote AGUARDANDO; ATIVO sem edição;
  5. finalizar com próximo → preço muda na página pública;
  6. finalizar o último → kit esgotado por falta de lote; criar novo → volta a vender;
  7. cota abaixo da ocupação → mensagem no campo;
  8. 360 px sem rolagem horizontal; teclado no `<dialog>` (Esc fecha, foco volta ao botão).
- [ ] **Step 4: commit** `git commit -m "Fix: Autosave do evento sem lotes e com motivo visivel"`.

**Revisão da Etapa 7:** nenhum lote nem cota é gravado sem um botão explícito; o contador só muda com a resposta do servidor; build verde.

---

## Etapa 8: área do atleta, PDV, termos e admin de inscritos

### Task 8.1: área do atleta

**Files:**
- Modify: `frontEnd/src/app/atleta/inscricoes/page.tsx` (`:471`, `:503`; remove `TrocaKitModal`, `:11`, `:585`)
- Modify: `frontEnd/src/app/atleta/inscricoes/[id]/page.tsx` (remove `TrocaKitModal`, `:24`, `:195`, `:859`)
- Modify: `frontEnd/src/app/atleta/inscricoes/[id]/_components/IngressoView.tsx`, `frontEnd/src/lib/comprovante.ts`
- Delete: `frontEnd/src/components/atleta/TrocaKitModal.tsx`

- [x] **Step 1: aplicar.** Selo do tipo com `rotuloTipo` do servidor (lookup map de cor por `tipoInscricao`, `LEGADO` neutro); "Sem itens de kit" quando o tipo é ECONOMICA; ingresso e comprovante com o rótulo; menu sem a troca de meia.
- [x] **Step 2: verificar** (typecheck + lint + `grep -rn "TrocaKitModal" src` vazio).
- [ ] **Step 3: commit** `git commit -m "Add: Tipo de inscricao na area do atleta e remove troca de meia"`.

### Task 8.2: PDV e cortesia

**Files:**
- Modify: `frontEnd/src/app/atleta/pdv/[eventoId]/page.tsx` (`:103`, `:418`)
- Modify: `frontEnd/src/components/atleta/CourtesyRedeemModal.tsx`

- [x] **Step 1: aplicar.** PDV mostra o tipo e, na Econômica, "Sem itens de kit" no lugar da lista; Solidária sem conferência de alimento. Cortesia sem escolha de tipo (sempre Inteira).
- [x] **Step 2: verificar** (typecheck + lint).
- [ ] **Step 3: commit** `git commit -m "Add: Tipo de inscricao no PDV e na cortesia"`.

### Task 8.3: admin de inscritos e suporte

**Files:**
- Modify: `frontEnd/src/app/admin/eventos/[id]/inscritos/page.tsx` (filtro com os 5 tipos + "Legado"; coluna "Tipo"; CSV `:1893-1962` com a coluna "Tipo" e mantendo o filtro só CONFIRMADA)
- Modify: `frontEnd/src/app/admin/eventos/[id]/inscritos/_components/ModalEditarKit.tsx` (troca de medida só quando o tipo inclui itens; sem conversão para meia)
- Modify: `frontEnd/src/components/admin/suporte/InscricaoModal.tsx` (rótulo do tipo)
- Modify: tela de prestação de contas do admin (agrupamento por tipo vindo da T5.3; localizar com `grep -rln "prestacao" frontEnd/src/app/admin`)
- Modify/Delete: `frontEnd/src/lib/inscricao-economica.ts` (remover se o `grep` não achar mais usos)

- [x] **Step 1: aplicar.**
- [x] **Step 2: verificar**

Run: `cd frontEnd && npx tsc --noEmit -p tsconfig.json && npm run lint && npm test && npm run build && grep -rn "tipoPrecoKit\|categoriaEspecialKit\|prof_saude\|somente60Mais\|aceitaPcd\|aceitaEconomica" src`
Expected: verde; o `grep` sem ocorrências.

- [x] **Step 3: roteiro manual:** CSV de um evento com legadas e tipos novos (só CONFIRMADA, coluna Tipo correta); filtro "Legado"; PDV de uma Econômica e de uma Meia PcD; área do atleta em 360 px.
- [ ] **Step 4: commit** `git commit -m "Add: Tipo de inscricao no admin de inscritos, CSV e prestacao de contas"`.

**Revisão da Etapa 8:** nenhum texto de interface com travessão; nenhum resto das flags antigas no frontend; build verde.

---

## Etapa 9: contração e teste de estrutura

### Task 9.1: migration de contração

**Files:**
- Create: `BackEnd/prisma/migrations/20261218100000_tipos_inscricao_contract/migration.sql`
- Modify: `BackEnd/prisma/schema.prisma`

- [x] **Step 1: conferir que nada lê as colunas.**

Run: `grep -rnE "quantidadeMeia|vagasMeia|quantidadeEconomica|vagasEconomicas|vagasReservadasAtivas|vagasConfirmadas|vagasTrocaReservadasAtivas|somente60Mais|aceitaPcd|aceitaProfSaude|aceitaEconomica|valorEconomica|inicioProgramadoEm|inicioQuantidade|escopoQuantidade|vagasReposicaoReserva|pedidoKitLote|EscopoQuantidadeLote" BackEnd/src BackEnd/scripts frontEnd/src`
Expected: só os nomes que pertencem a outras entidades (por exemplo, `vagasReservadasAtivas` do lote, que fica). Cada ocorrência restante do Kit é removida antes do Step 2.

Observação: `kits.valor` e `lotes_kit.valor` ficam (espelho da Inteira usado por listagens e pela página pública); `lotes_kit.valor_meia` e `valor_economica` saem.

- [x] **Step 2: escrever a migration.**

```sql
-- Gatilho de derivação: só tipo_inscricao -> colunas antigas (remove o ramo ELSIF de transição).
CREATE OR REPLACE FUNCTION sincronizar_tipo_inscricao() RETURNS trigger AS $$ ... $$;  -- corpo da T1.2 sem o ELSIF
DROP TRIGGER IF EXISTS lotes_kit_precos_padrao_trigger ON lotes_kit;
DROP FUNCTION IF EXISTS criar_precos_padrao_lote();
DROP TABLE IF EXISTS pedidos_kits_lotes;
ALTER TABLE kits
  DROP COLUMN quantidade_meia, DROP COLUMN vagas_meia_reservadas_ativas, DROP COLUMN vagas_meia_confirmadas,
  DROP COLUMN quantidade_economica, DROP COLUMN vagas_economicas_reservadas_ativas, DROP COLUMN vagas_economicas_confirmadas,
  DROP COLUMN vagas_reservadas_ativas, DROP COLUMN vagas_confirmadas, DROP COLUMN vagas_troca_reservadas_ativas,
  DROP COLUMN somente_60_mais, DROP COLUMN aceita_pcd, DROP COLUMN aceita_prof_saude, DROP COLUMN aceita_economica,
  DROP COLUMN valor_economica, DROP COLUMN quantidade;
ALTER TABLE lotes_kit
  DROP COLUMN inicio_programado_em, DROP COLUMN inicio_quantidade, DROP COLUMN escopo_quantidade,
  DROP COLUMN vagas_reposicao_reserva, DROP COLUMN valor_meia, DROP COLUMN valor_economica;
DROP TYPE IF EXISTS "EscopoQuantidadeLote";
```

Antes de cada `DROP COLUMN`, conferir com `grep` nas migrations se alguma função ou gatilho ainda a referencia (`grep -rln "<coluna>" BackEnd/prisma/migrations`); a função que ainda referenciar é recriada nesta migration sem a coluna. Os nomes exatos das colunas são conferidos em `schema.prisma` (`@map`) antes de escrever. `tipo_preco_kit` e `categoria_especial_kit` das inscrições NÃO são apagadas.

- [x] **Step 3: atualizar `schema.prisma`** e gerar o client.

Run: `cd BackEnd && npx prisma generate && npx tsc --noEmit -p tsconfig.json`
Expected: sem erros.

- [x] **Step 4: aplicar no banco de teste e no `contapassosv2`.**

Run: `cd BackEnd && npm run test:docker:migrate && npm run db:deploy && npm run db:verify-privileges && npm run db:verificar-tipos`
Expected: migrations aplicadas; privilégios OK; verificador OK.

- [ ] **Step 5: commit**

```bash
git add BackEnd/prisma
git commit -m "Fix: Remove colunas e gatilhos de transicao dos tipos de inscricao"
```

### Task 9.2: limpar o verificador e os testes de transição

**Files:**
- Modify: `BackEnd/src/scripts/tipos-inscricao/verificar-conversao.ts` (retirar comparações com as colunas apagadas; manter legadas intactas, contadores = recontagem, 5 tipos por kit, 5 preços por lote, um ativo por kit)
- Modify: testes da T1.2 que cobriam o ramo ELSIF (passam a afirmar que gravar só `tipo_preco_kit` em inscrição nova é recusado pelo CHECK `inscricoes_tipo_obrigatorio_fora_legado`)

- [x] **Step 1: aplicar e rodar** `npm test && npm run test:docker:integration`. Expected: PASS.
- [ ] **Step 2: commit** `git commit -m "Fix: Verificador e testes sem colunas de transicao"`.

### Task 9.3: teste de estrutura das colunas antigas

**Files:**
- Create: `BackEnd/src/modules/tipos-inscricao/__tests__/estrutura-colunas-antigas.test.ts`

- [x] **Step 1: teste**

```ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = join(__dirname, '../../../..', 'src');
const PERMITIDO = /modules[\\/]tipos-inscricao[\\/]tipo-inscricao\.ts$|__tests__/;
function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('colunas antigas de tipo', () => {
  it('só tipo-inscricao.ts lê tipoPrecoKit/categoriaEspecialKit', () => {
    const violacoes = arquivos(RAIZ)
      .filter((p) => !PERMITIDO.test(p))
      .filter((p) => /\b(tipoPrecoKit|categoriaEspecialKit)\b/.test(readFileSync(p, 'utf8')))
      .map((p) => relative(RAIZ, p));
    expect(violacoes).toEqual([]);
  });
});
```

- [x] **Step 2: rodar** `npx vitest run src/modules/tipos-inscricao/__tests__/estrutura-colunas-antigas.test.ts`. Expected: PASS. Se falhar, mover a leitura para `tipoExibicao`, nunca ampliar `PERMITIDO`.
- [x] **Step 3: provar que o teste pega violação:** acrescentar temporariamente `const x = 'tipoPrecoKit'` num arquivo qualquer, rodar (Expected: FAIL), desfazer.
- [ ] **Step 4: commit** `git commit -m "Add: Teste de estrutura contra leitura das colunas antigas de tipo"`.

**Revisão da Etapa 9:** typecheck, `npm test` e `npm run test:docker:integration` verdes; `db:verificar-tipos` OK; frontend `npm run build` verde.

---

## Etapa 10: verificação final no banco copiado

### Task 10.1: recopiar, migrar e verificar

**Files:** nenhum arquivo de código. O procedimento é o de `docs/contapassosv2-banco-local.md` (T0.2).

- [x] **Step 1: recopiar o banco da main para o `contapassosv2`** pelo procedimento da T0.2. Expected: cópia restaurada; antes de migrar, gerar o hash das legadas:

```sql
SELECT md5(string_agg(id || ':' || coalesce(tipo_preco_kit::text,'') || ':' || coalesce(categoria_especial_kit,'') || ':' || status::text || ':' || valor_final::text, ',' ORDER BY id))
FROM inscricoes WHERE categoria_especial_kit = 'prof_saude' OR (tipo_preco_kit = 'MEIA' AND categoria_especial_kit IS NULL);
```

- [x] **Step 2: aplicar todas as migrations.** Run: `cd BackEnd && npm run db:deploy && npm run db:roles:ensure:local && npm run db:verify-privileges`. Expected: sem erro.
- [x] **Step 3: verificador.** Run: `npm run db:verificar-tipos`. Expected: todas as verificações OK; o hash das legadas (mesma consulta) igual ao do Step 1; `tipo_inscricao` NULL só nas legadas.
- [x] **Step 4: relatório.** `SELECT * FROM conversao_tipos_relatorio ORDER BY evento_id, kit_id;` exportado para a pasta do projeto (fora do git) e revisado por Pedro: excesso de meia (Q2), cotas zeradas (Q1), preços de Econômica por fallback, viradas materializadas que mudaram o lote vigente.
- [ ] **Step 5: suítes completas.**

Run: `cd BackEnd && npx tsc --noEmit -p tsconfig.json && npm test && npm run test:docker:integration` e `cd frontEnd && npx tsc --noEmit -p tsconfig.json && npm run lint && npm test && npm run build`
Expected: tudo verde.

- [x] **Step 6: ponta a ponta manual** no `contapassosv2`: uma inscrição de cada tipo num evento convertido, pagamento de teste, confirmação, área do atleta, PDV e CSV; uma legada aparece com o rótulo antigo e sem alteração.
- [x] **Step 7:** sem commit (nenhum arquivo versionado muda). Registrar no relatório final da implementação o resultado de cada step.

---

## Verificação integrada (revisão final do Revisor)

1. **Cobertura da Spec:** cada decisão D1 a D16 e cada critério de aceitação aponta para a tarefa e o teste que o cobrem; o Revisor lista qualquer item sem teste.
2. **Invariantes no banco:**
   - CHECK `reservadas + confirmadas <= quantidade` e `quantidade` NULL só na INTEIRA;
   - 5 linhas de tipo por kit e 5 preços por lote (constraint trigger diferido), Econômica > 0;
   - gatilho `inscricao_item_kit_sem_economica`;
   - índice `lotes_kit_um_ativo_por_kit` e CHECK `lotes_kit_finalizado_exige_inicio`;
   - CHECK `inscricoes_tipo_obrigatorio_fora_legado`;
   - únicos de idempotência (vínculo por pedido, criação de lote).
3. **Concorrência (banco real, `Promise.all`):** última medida; última vaga do tipo; duplo clique no vínculo e na criação de lote; virada concorrente; carrinho atravessando a virada; `SEM_LOTE`; expiração dupla sem devolução duplicada.
4. **Legadas intactas:** hash igual antes e depois; reembolso de legada sem efeito em `kit_tipos_inscricao`.
5. **Nenhuma leitura das colunas antigas:** teste de estrutura da T9.3 verde; `grep` do frontend da T8.3 vazio.
6. **Efeitos depois do commit:** SSE, e-mail e invalidação de cache fora das transações; erros de publicação logados, nunca engolidos.
7. **Rotas removidas** devolvem 404; troca meia→inteira devolve `TROCA_MEIA_DESATIVADA`.
8. **UI:** classes estáticas (sem template string em `className` com variação), sem travessão em texto de interface, 360 px sem rolagem horizontal, rádios e `<dialog>` nativos, `aria-live` nas mensagens, teclado completo, identidade do painel do atleta.
9. **Commits** no formato "Add:"/"Fix:", sem push e sem deploy, sem `.planning/`.
10. **Verificação final** da Etapa 10 registrada com os resultados.

## Riscos remanescentes

- **Estoque menor que as cotas:** a soma das cotas pode passar do estoque de camisetas; o tipo fica SOLD OUT por `ITEM_OBRIGATORIO_ESGOTADO`, o que é correto mas pode surpreender o organizador. Mitigação: mostrar o estoque ao lado das cotas no admin (fora do escopo).
- **Texto jurídico dos termos:** os textos v3 seguem a Spec; o ofício MPDFT 743/2026 pode exigir revisão jurídica antes da publicação.
- **Lote vigente muda na conversão:** a materialização das viradas devidas pode avançar o lote de algum kit; o relatório lista os casos para Pedro revisar antes de publicar.
- **Virada só manual:** se o organizador esquecer de finalizar, o preço fica no lote antigo; se finalizar o último, as vendas param até criar outro.
- **Preços mistos no mesmo pedido** depois de uma virada (D15): o carrinho mostra o preço de cada inscrição; suporte precisa saber disso.
- **Colunas antigas mantidas** nas inscrições até o próximo ano; protegidas pelo teste de estrutura.
- **Refatoração grande** do fluxo de inscrição e do admin de kits: o roteiro manual das Etapas 6 a 8 é obrigatório, não opcional.
- **Publicação conjunta:** com as rotas removidas, backend e frontend precisam subir juntos; o roteiro de publicação da Spec (madrugada, espera dos pedidos abertos) é pré-requisito.
- **Frontend quebrado no banco local entre as Etapas 3 e 6:** o fluxo de inscrição antigo deixa de funcionar quando as rotas saem; aceitável por não haver deploy, mas ninguém deve publicar a branch nesse intervalo.

---

# Adendo de planejamento (08/12/2026)

Correções do Arquiteto a partir da revisão das Etapas 0 e 1. Cada item indica o texto antigo e o novo; o novo prevalece sobre o texto original da tarefa. Os itens de "Convenções de execução" já foram aplicados no início do Plan.

## Convenções de execução

**Antigo (l. 37):** `- Commits no padrão do repo (\`Add: ...\`, \`Fix: ...\`), com os arquivos da tarefa. Sem push e sem deploy.`
**Novo:** `- **Ordem do usuário (08/12/2026): nenhum commit.** Os passos "commit" de todas as tarefas são ignorados; no lugar deles, registrar \`git status --short\` no relatório da tarefa. Sem push e sem deploy.`

**Antigo (l. 45):** `...typecheck verde, testes da etapa verdes, commit, e revisão do Revisor antes de seguir.`
**Novo:** `...typecheck verde, testes da etapa verdes, \`git status --short\` no relatório (sem commit) e revisão do Revisor antes de seguir.`

**Acrescentar a seção nova "Desvios aceitos na implementação"** logo depois das Convenções:
```
## Desvios aceitos na implementação (Revisor, Etapas 0 e 1)
- O banco local da main se chama `contapassos_dev` (não `contapassos`); os comandos da T0.2 usam esse nome.
- `npm run db:roles:ensure:local` exige `--password-env`.
- O compose do `contapassosv2` não monta `database/init.sql`.
- `exigir_cinco_precos_lote` usa IF/ELSIF.
- O gatilho de capacidade usa `UPDATE OF ... "tipo_inscricao"`.
- Relato `LOTE_ATIVO_EXCEDENTE_FINALIZADO` no passo 3 da T1.4.
- `conversao_tipos_relatorio` com DML completo e política `FOR ALL` (exigência de `privilege-checks.ts`).
- `npm run db:verify-privileges` exige `--expect=schema`.
- Gatilho de transição `kits_sincronizar_cotas_tipo_trigger` + `converter_cotas_kit(kit, p_relatar)`, em `20261210101000`. Ver a T1.3; morre na T4.2.
```

## Task 1.1, Step 1 (casos) e Step 3 (oráculo)

**Acrescentar aos casos do teste:**
```ts
  it('kit sem meia (nenhuma flag): cada categoria fica com a própria ocupação', () => {
    expect(dividirCotaMeia({ total: 98, idoso: 0, pcd: 0, legadas: 0, idosoHabilitado: false, pcdHabilitado: false }))
      .toEqual({ idoso: 0, pcd: 0, excesso: false });
    expect(dividirCotaMeia({ total: 98, idoso: 2, pcd: 1, legadas: 3, idosoHabilitado: false, pcdHabilitado: false }))
      .toEqual({ idoso: 2, pcd: 1, excesso: false });
  });
```
**No oráculo, primeira linha do corpo de `dividirCotaMeia`:**
```ts
  if (!e.idosoHabilitado && !e.pcdHabilitado) return { idoso: Math.max(0, e.idoso), pcd: Math.max(0, e.pcd), excesso: false };
```
Incluir `[98,2,1,3,false,false]` na lista `casos` do teste SQL × oráculo da T1.3.

## Task 1.3, acrescentar "Correção de planejamento (08/12)" ao Step 3

```
**Correção de planejamento (08/12).** Editar no próprio arquivo a migration `20261210101000`, que não tem commit nem produção, e recriar os bancos conforme a nota de reaplicação. Trocas:
```

(a) **`dividir_cota_meia`**, primeira instrução depois do `BEGIN`:
```sql
  -- Kit sem meia (Q1): cada categoria fica com a própria ocupação; quantidade_meia é descartada e relatada.
  IF NOT p_hab_idoso AND NOT p_hab_pcd THEN RETURN QUERY SELECT GREATEST(0, p_idoso), GREATEST(0, p_pcd), FALSE; RETURN; END IF;
```

(b) **`converter_cotas_kit`:** o bloco `IF p_relatar AND (d.excesso OR v_legadas > k."quantidade_meia") THEN ... END IF;` é substituído por:
```sql
  IF p_relatar THEN
    -- Linha de base do kit (Spec 4.6.1): capacidade de venda antiga, com a mesma regra de event-capacity-sync.service.ts:116-122.
    INSERT INTO "conversao_tipos_relatorio"("kit_id","relato","detalhe") VALUES (p_kit_id, 'BASE_KIT', jsonb_build_object(
      'capacidadeVenda', CASE WHEN k."quantidade" IS NULL THEN NULL ELSE k."quantidade"
        + CASE WHEN k."somente_60_mais" OR k."aceita_pcd" THEN k."quantidade_meia" ELSE v_idoso + v_pcd + v_legadas END
        + CASE WHEN k."aceita_economica" THEN k."quantidade_economica" ELSE v_economica END END,
      'legadas', v_legadas));
    IF NOT (k."somente_60_mais" OR k."aceita_pcd") THEN
      IF k."quantidade_meia" > 0 OR v_idoso + v_pcd > 0 THEN
        INSERT INTO "conversao_tipos_relatorio"("kit_id","relato","detalhe") VALUES (p_kit_id, 'MEIA_DESLIGADA', jsonb_build_object(
          'quantidadeMeiaDescartada', k."quantidade_meia", 'idoso', v_idoso, 'pcd', v_pcd, 'legadas', v_legadas));
      END IF;
    ELSIF d.excesso OR v_legadas > k."quantidade_meia" THEN
      INSERT INTO "conversao_tipos_relatorio"("kit_id","relato","detalhe") VALUES (p_kit_id, 'EXCESSO_MEIA', jsonb_build_object(
        'quantidadeMeia', k."quantidade_meia", 'idoso', v_idoso, 'pcd', v_pcd, 'legadas', v_legadas));
    END IF;
  END IF;
```

(c) **Linha de base global e aviso**, logo depois das políticas de `conversao_tipos_relatorio` e antes de qualquer `UPDATE`:
```sql
-- Hash de uma legada; exclui só as colunas criadas por 20261210100000. Toda coluna nova de inscricoes até a remoção das legadas entra nesta lista.
CREATE OR REPLACE FUNCTION hash_inscricao_legada(i "inscricoes") RETURNS TEXT AS $$
  SELECT md5((to_jsonb(i) - ARRAY['tipo_inscricao','vinculo_idempotency_key'])::text)
$$ LANGUAGE sql STABLE;

INSERT INTO "conversao_tipos_relatorio"("kit_id","relato","detalhe")
SELECT i."kit_id", 'BASE_LEGADA', jsonb_build_object('inscricaoId', i."id", 'hash', hash_inscricao_legada(i))
FROM "inscricoes" i
WHERE i."tipo_preco_kit" = 'MEIA' AND (i."categoria_especial_kit" IS NULL OR i."categoria_especial_kit" = 'prof_saude');

INSERT INTO "conversao_tipos_relatorio"("relato","detalhe")
SELECT 'BASE_CONTAGEM', jsonb_build_object(
  'porTipo', COALESCE((SELECT jsonb_object_agg(t.tipo, t.total) FROM (
     SELECT CASE
       WHEN "tipo_preco_kit" = 'MEIA' AND ("categoria_especial_kit" IS NULL OR "categoria_especial_kit" = 'prof_saude') THEN 'LEGADO'
       WHEN "tipo_vaga" = 'CORTESIA' THEN 'INTEIRA'
       WHEN "tipo_preco_kit" = 'ECONOMICA' THEN 'ECONOMICA'
       WHEN "tipo_preco_kit" = 'MEIA' AND "categoria_especial_kit" = 'idoso' THEN 'MEIA_IDOSO'
       WHEN "tipo_preco_kit" = 'MEIA' AND "categoria_especial_kit" = 'pcd' THEN 'MEIA_PCD'
       ELSE 'INTEIRA' END AS tipo, COUNT(*) AS total
     FROM "inscricoes" GROUP BY 1) t), '{}'::jsonb),
  'estoqueItens', (SELECT COALESCE(SUM("quantidade_usada"),0) FROM "itens_evento"),
  'estoqueTamanhos', (SELECT COALESCE(SUM("quantidade_usada"),0) FROM "tamanhos_item_evento"));

DO $$ DECLARE v_abertos INT; BEGIN
  SELECT COUNT(*) INTO v_abertos FROM "pedidos"
   WHERE "status" IN ('RASCUNHO','AGUARDANDO_PAGAMENTO') AND ("expira_em" IS NULL OR "expira_em" > statement_timestamp());
  IF v_abertos > 0 THEN
    INSERT INTO "conversao_tipos_relatorio"("relato","detalhe") VALUES ('AVISO_PEDIDOS_ABERTOS', jsonb_build_object('quantidade', v_abertos));
    RAISE NOTICE 'AVISO: % pedidos abertos serao convertidos normalmente', v_abertos;
  END IF;
END $$;
```

(d) **`inscricoes_tipo_economica_check` (Spec 3.4.1)**, logo depois de `ADD CONSTRAINT "inscricoes_tipo_obrigatorio_fora_legado"`:
```sql
ALTER TABLE "inscricoes" DROP CONSTRAINT "inscricoes_tipo_economica_check";
ALTER TABLE "inscricoes" ADD CONSTRAINT "inscricoes_tipo_economica_check" CHECK (
  "tipo_inscricao" IS DISTINCT FROM 'ECONOMICA'
  OR ("kit_id" IS NOT NULL AND "tipo_vaga" = 'VENDA' AND "lote_kit_id" IS NULL AND "valor_inscricao" >= 0));
```

(e) **Gatilho de transição (registro):** o texto atual de `kits_sincronizar_cotas_tipo_trigger` fica como está. O comentário passa a ser `-- TRANSIÇÃO (removido na Task 4.2): kit criado ou editado pelo código antigo mantém as cotas por tipo coerentes.` Limitação aceita até a T4.2: um recálculo que fira `kit_tipos_ocupacao_ate_cota` faz a edição antiga do kit falhar com erro visível, nunca em silêncio.

**Acrescentar ao Step 1 (testes) da T1.3:**
- **kit sem flags, com `quantidade_meia = 98` e sem meias:** `converter_cotas_kit(kit, TRUE)` resulta em MEIA_IDOSO = MEIA_PCD = 0, um relato `MEIA_DESLIGADA` `{quantidadeMeiaDescartada: 98, idoso: 0, pcd: 0, legadas: 0}` e `divergenciasDoKit` vazio. Uma INTEIRA além de `quantidade` falha com `EVENTO_CAPACIDADE_EXCEDIDA` ou `KIT_CAPACIDADE_EXCEDIDA`, provando que o limite do evento não subiu;
- **Econômica com `lote_kit_id`:** inserir uma ECONOMICA com `lote_kit_id` preenchido viola `inscricoes_tipo_economica_check`;
- **`hash_inscricao_legada`:** é estável entre duas leituras da mesma linha.

## Task 1.4, Step 3: substituir o bloco "1) Gravar as viradas devidas" e o "2) converter para manual"

**Novo (início do arquivo):**
```sql
-- 0) A finalização automática por quantidade (20260727133000) sai: reescrevia finalizado_em e lê vagas_reposicao_reserva.
DROP TRIGGER IF EXISTS "finalizar_lote_quantidade_sem_reservas_trigger" ON "inscricoes";
DROP FUNCTION IF EXISTS "finalizar_lote_quantidade_sem_reservas"();

-- 1) Gravar as viradas devidas (planejarViradas, kit-lotes.service.ts:232-261), com o relógio do banco.
DO $$
DECLARE r RECORD; v RECORD; v_agora TIMESTAMP(3) := statement_timestamp();
        v_ocup INT; v_inicio TIMESTAMP(3); v_por "IniciadoPorLote"; v_virou BOOLEAN;
BEGIN
  FOR r IN SELECT DISTINCT "kit_id" FROM "lotes_kit" LOOP
    LOOP
      v_virou := FALSE;
      FOR v IN
        SELECT s.* FROM (
          SELECT l."id" AS atual_id, l."numero", l."inicio_em" AS atual_inicio, l."inicio_quantidade",
                 l."vagas_reservadas_ativas" AS atual_reservas,
                 LEAD(l."id") OVER w AS prox_id, LEAD(l."inicio_em") OVER w AS prox_inicio,
                 LEAD(COALESCE(l."inicio_programado_em", l."inicio_em")) OVER w AS programado
          FROM "lotes_kit" l WHERE l."kit_id" = r."kit_id"
          WINDOW w AS (ORDER BY l."numero")
        ) s
        WHERE s.prox_id IS NOT NULL AND s.atual_inicio <= v_agora
          AND (s.prox_inicio IS NULL OR s.prox_inicio > v_agora)
        ORDER BY s."numero"
      LOOP
        IF v.programado IS NOT NULL AND v.programado <= v_agora THEN
          v_inicio := GREATEST(v.programado, v.atual_inicio); v_por := 'DATA';
        ELSE
          SELECT COALESCE(SUM(GREATEST("vagas_reservadas_ativas",0) + GREATEST("vagas_consumidas",0)),0) INTO v_ocup
            FROM "lotes_kit" WHERE "kit_id" = r."kit_id" AND "numero" <= v."numero";
          IF v."inicio_quantidade" IS NULL OR v_ocup < v."inicio_quantidade" THEN CONTINUE; END IF;
          v_inicio := v_agora; v_por := 'QUANTIDADE';
        END IF;
        UPDATE "lotes_kit" SET "inicio_em" = v_inicio, "iniciadoPor" = v_por WHERE "id" = v.prox_id;
        UPDATE "lotes_kit" SET "finalizado_em" = v_inicio
         WHERE "id" = v.atual_id AND ("finalizado_em" IS NULL OR "finalizado_em" > v_inicio);
        INSERT INTO "conversao_tipos_relatorio"("kit_id","lote_id","relato","detalhe")
        VALUES (r."kit_id", v.prox_id, 'VIRADA_MATERIALIZADA', jsonb_build_object(
          'loteAnteriorId', v.atual_id, 'iniciadoPor', v_por, 'inicioEm', v_inicio, 'reservasAbertasNoAnterior', v.atual_reservas));
        v_virou := TRUE;
        EXIT;
      END LOOP;
      EXIT WHEN NOT v_virou;
    END LOOP;
  END LOOP;
END $$;

-- 2) Converter para manual: relatar só o agendamento não cumprido.
INSERT INTO "conversao_tipos_relatorio"("kit_id","lote_id","relato","detalhe")
SELECT "kit_id","id",'AGENDAMENTO_DESCARTADO', jsonb_build_object(
  'inicioProgramadoEm', COALESCE("inicio_programado_em","inicio_em"), 'inicioQuantidade', "inicio_quantidade",
  'finalizadoEmProgramado', CASE WHEN "finalizado_em" > statement_timestamp() THEN "finalizado_em" END)
FROM "lotes_kit"
WHERE (("inicio_em" IS NULL OR "inicio_em" > statement_timestamp())
       AND ("inicio_programado_em" IS NOT NULL OR "inicio_em" > statement_timestamp()))
   OR ("inicio_quantidade" IS NOT NULL AND "finalizado_em" IS NULL)
   OR "finalizado_em" > statement_timestamp();
```
O `UPDATE ... SET "inicio_em" = CASE ...` do passo 2 e o passo 3 ficam como estão no arquivo.

**Acrescentar ao Step 1 (testes) da T1.4:** os testes chamam o bloco por meio de uma função de teste, ou montam o cenário antes de `test:docker:migrate` no banco recriado. Cenários:
1. lotes 1, 2 e 4 (lacuna), com a data do 2 atingida. Resultado: o 2 ativo com `inicio_em` = data programada; o 1 com `finalizado_em` = essa mesma data, sem sobreposição; o 4 AGUARDANDO; nenhum `AGENDAMENTO_DESCARTADO` para o 2;
2. virada por quantidade com reserva aberta no lote 1. Resultado: o 1 finalizado, relato com `reservasAbertasNoAnterior = 1`, e confirmar essa reserva ainda funciona (delta 0);
3. lote 1 finalizado manualmente em X e lote 2 `iniciadoPor = QUANTIDADE`. Depois de mudar o status de uma inscrição do lote 1, `finalizado_em` continua X.

Recomendação de execução: o bloco "1)" pode virar uma função temporária `materializar_viradas_conversao()`, criada, chamada e removida (`DROP FUNCTION`) na própria migration. Os testes a recriam a partir do mesmo SQL. Fica a critério do Implementador, sem alterar o comportamento.

## Task 1.5: substituir Step 1 e Step 2

**Novo Step 1:**
```
- [ ] **Step 1: implementar** `verificacoes.ts` (somente leitura; `coletarDivergencias` devolve `divergencias` e `pulados`). Checagens novas ou trocadas:
  - 'soma de cotas (fora dos relatados)': por kit, o `BASE_KIT` mais recente (`DISTINCT ON (kit_id) ... ORDER BY kit_id, id DESC`) com `capacidadeVenda` não nula. Diverge quando `SUM(kit_tipos_inscricao.quantidade) + (detalhe->>'legadas')::int <> (detalhe->>'capacidadeVenda')::int` e o kit não tem `EXCESSO_MEIA`. Não lê mais colunas do `Kit`.
  - 'legadas alteradas': `BASE_LEGADA` sem a inscrição, ou com `hash_inscricao_legada(i) <> detalhe->>'hash'`. Sempre conferida.
  - 'contagem por tipo' e 'estoque': comparam com `BASE_CONTAGEM` (por tipo, nos dois sentidos, via `jsonb_each_text`; somas de `quantidade_usada`). Se existir inscrição com `criado_em` maior que o `criado_em` do `BASE_CONTAGEM`, as duas vão para `pulados`, com o motivo, e não falham.
  - As demais (contadores, 5 tipos, 5 preços, tipo nulo, um ativo, cota menor que a ocupação) ficam.
  `verificar-conversao.ts` imprime o relatório agrupado, `divergencias` e `pulados`; código ≠ 0 só com divergência.
```
**Novo Step 2:** `- [ ] **Step 2:** sem passo manual de hash. A linha de base é gravada pela migration (T1.3 (b) e (c)). Teste de integração: alterar um campo de uma legada depois da conversão gera 'legadas alteradas'.`

## Task 4.2: acrescentar a Files, Step 1 e Step 3

**Files, acrescentar:** `- Create: BackEnd/prisma/migrations/20261212100000_kits_fim_sincronizacao_cotas/migration.sql`

**Step 1, acrescentar os testes:**
- `PUT /:id/tipos` com MEIA_PCD 70 e ECONOMICA 20, seguido do espelho `kits.quantidade = INTEIRA`, mantém as cotas gravadas (70 e 20);
- `UPDATE` direto de `kits.quantidade_meia` não altera `kit_tipos_inscricao`.

**Step 3, substituir o comentário do espelho:**
**Antigo:** `// Espelho de transição: kits.quantidade = INTEIRA (removido na Etapa 9).`
**Novo:**
```
// Espelho de transição: kits.quantidade = INTEIRA (consumidores antigos até a Etapa 5; coluna removida na Etapa 9).
// Só é seguro depois da migration 20261212100000, que remove o gatilho que recalculava as cotas a partir do Kit.
```
**Step 3, acrescentar antes das rotas:**
```
  - Migration `20261212100000_kits_fim_sincronizacao_cotas`:
    DROP TRIGGER IF EXISTS "kits_sincronizar_cotas_tipo_trigger" ON "kits";
    DROP FUNCTION IF EXISTS "sincronizar_cotas_tipo_do_kit"();
    `converter_cotas_kit` permanece só como artefato da conversão (sem chamada em runtime) até a T9.1.
  - Antes da migration: `grep -rnE "quantidadeMeia|quantidadeEconomica|aceitaEconomica|somente60Mais|aceitaPcd" BackEnd/src BackEnd/scripts | grep -v __tests__`.
    Toda escrita desses campos do Kit sai nesta tarefa (PUT /:id, POST /, batch, dev.routes); leituras ficam para a Etapa 5.
```

## Task 9.1, Step 2: acrescentar ao SQL

```sql
DROP FUNCTION IF EXISTS converter_cotas_kit(TEXT, BOOLEAN);   -- lê colunas do Kit apagadas aqui
DROP FUNCTION IF EXISTS dividir_cota_meia(INT, INT, INT, INT, BOOLEAN, BOOLEAN);
-- ficam: recalcular_contadores_tipo_inscricao (reparo da T5.1) e hash_inscricao_legada (verificador, Etapa 10)
```

## Task 9.2, Files e Step 1

**Antigo:** `- Modify: .../verificar-conversao.ts (retirar comparações com as colunas apagadas; manter ...)`
**Novo:**
```
- Modify: nenhum ajuste no verificador; ele já não lê colunas do Kit (T1.5).
- Delete: `BackEnd/src/modules/tipos-inscricao/divisao-meia.ts` e `__tests__/divisao-meia.test.ts`.
- Modify: `conversao.integration.test.ts`, removendo os casos que chamam `dividir_cota_meia`/`converter_cotas_kit`.
  A conversão foi validada na Etapa 1 e volta a ser validada pelo verificador na Etapa 10.
```

## Revisão da Etapa 5

**Antigo:** `- verificador da T1.5 ainda OK no \`contapassosv2\` (\`npm run db:verificar-tipos\`).`
**Novo:** `- verificador da T1.5 sem divergências no \`contapassosv2\`. Contagem e estoque podem aparecer como PULADOS se houve inscrição manual; a soma por kit diverge se alguma cota foi editada no admin, o que é esperado.`

## Task 10.1, Steps 1 e 3

**Step 1, antigo:** o texto "gerar o hash das legadas" e o bloco SQL `md5(string_agg(...))`.
**Step 1, novo:** `- [ ] **Step 1: recopiar o banco da main para o \`contapassosv2\`** pela T0.2 (banco \`contapassos_dev\`). A linha de base é gravada pela migration.`
**Step 3, novo:** `- [ ] **Step 3: verificador.** Run: \`npm run db:verificar-tipos\`. Expected: nenhuma divergência e nenhuma conferência PULADA (cópia recém-convertida); \`tipo_inscricao\` NULL só nas legadas.`
**Step 4, acrescentar à lista do relatório:** `MEIA_DESLIGADA` (meia descartada em kits sem meia), `AVISO_PEDIDOS_ABERTOS` e `VIRADA_MATERIALIZADA` com `reservasAbertasNoAnterior > 0`.

## Verificação integrada, item 4

**Antigo:** `4. **Legadas intactas:** hash igual antes e depois; ...`
**Novo:** `4. **Legadas intactas:** 'legadas alteradas' vazia contra \`BASE_LEGADA\`; reembolso de legada sem efeito em \`kit_tipos_inscricao\`; kits sem meia com cotas de meia iguais à ocupação.`

## Riscos remanescentes, acrescentar

- **Meia descartada em kits sem meia:** a organizadora pode ter configurado `quantidade_meia` esperando vender. O relato `MEIA_DESLIGADA` lista esses kits, para Pedro decidir caso a caso no admin novo.
- **Lote anterior finalizado com reservas abertas na conversão:** as reservas mantêm o preço do lote anterior. Aparece em `VIRADA_MATERIALIZADA`.

---

## Observações do Revisor para a Etapa 5 (08/12/2026)

- A conferência "legadas alteradas" do verificador acusa qualquer atualização legítima de legada feita depois da conversão (reembolso, cancelamento), porque o hash cobre a linha inteira. Na revisão da Etapa 5, essa divergência é esperada quando uma legada foi alterada de propósito; na Etapa 10 (cópia recém-convertida) ela precisa estar vazia.
- Durante a transição, a conversão cortesia→venda do código antigo (`checkout-cortesia.service.ts:292-296`) pode gerar MEIA sem categoria (tipo NULL, ou seja, uma legada nova). A T5.2 elimina isso ao reescrever o serviço com `tipo_inscricao`; incluir um teste que garanta que a conversão nunca cria inscrição com `tipo_inscricao` NULL.

## Task 5.1, Step 0 (antes do Step 1): API de cota por inscrição e liberação auditável

Lacunas do Revisor na Etapa 2 (`cota-tipo.service.ts:20-35`): a liberação com contador em 0 era silenciosa, e a regra da cortesia (D6) dependia de cada chamador.

**Files:**
- Modify: `BackEnd/src/modules/tipos-inscricao/cota-tipo.service.ts`
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/cota-tipo.integration.test.ts` (casos novos)

- [x] **Step 0.1: testes que falham**
  1. Cortesia (`tipoVaga: 'CORTESIA'`, `tipoInscricao: 'INTEIRA'`) em `confirmar`, `liberarReserva` e `liberarConfirmada` → `'NAO_APLICAVEL'`, sem erro; `kit_tipos_inscricao` da INTEIRA inalterado.
  2. Legada (`tipoInscricao: null`) e inscrição sem kit → `'NAO_APLICAVEL'`.
  3. `liberarReserva` com `reservadas = 0` → `'SEM_SALDO'`, contador continua 0 e `log.warn` chamado uma vez com `{ kitId, tipo, inscricaoId, operacao: 'liberarReserva' }` (logger falso `{ warn: vi.fn() }`). O mesmo para `liberarConfirmada` com `confirmadas = 0`.
  4. Expiração dupla (`liberarReserva` duas vezes na mesma inscrição) → `'LIBERADA'` e depois `'SEM_SALDO'`.

- [x] **Step 0.2: implementar**

```ts
import type { Prisma, TipoInscricao, TipoVaga } from '@prisma/client';
import type { FastifyBaseLogger } from 'fastify';

export type InscricaoCota = { id: string; kitId: string | null; tipoInscricao: TipoInscricao | null; tipoVaga: TipoVaga };
export type ResultadoLiberacao = 'LIBERADA' | 'SEM_SALDO' | 'NAO_APLICAVEL';
type Log = Pick<FastifyBaseLogger, 'warn'>;

/** D6 e D11 num lugar só: só venda com tipo e kit consome cota. */
function alvo(i: InscricaoCota): { kitId: string; tipo: TipoInscricao } | null {
  return i.tipoVaga === 'VENDA' && i.kitId && i.tipoInscricao ? { kitId: i.kitId, tipo: i.tipoInscricao } : null;
}
```

- `reservar(tx, kitId, tipo)`: sem mudança.
- `confirmar(tx, inscricao)`: `NAO_APLICAVEL` quando `alvo` for nulo; senão, como hoje, com `CotaTipoError('COTA_INCONSISTENTE')` se não houver reserva.
- `liberarReserva(tx, inscricao, log)` e `liberarConfirmada(tx, inscricao, log)`:
  - `UPDATE ... SET reservadas = reservadas - 1 ... WHERE kit_id AND tipo AND reservadas > 0` (ou `confirmadas`);
  - 1 linha → `'LIBERADA'`;
  - 0 linhas → `log.warn({ kitId, tipo, inscricaoId: inscricao.id, operacao }, 'cota_tipo_liberacao_sem_saldo')` e `'SEM_SALDO'`.

- [x] **Step 0.3: chamadores (Etapa 5).**
  - Todos passam a inscrição lida com `select: { id, kitId, tipoInscricao, tipoVaga }` e o logger disponível (`request.log` nas rotas; o logger do serviço ou worker nos demais).
  - Não filtram mais `tipoVaga` por conta própria.
  - Na conversão venda↔cortesia (`checkout-cortesia.service.ts`, T5.2), a liberação usa o estado **anterior** à troca de `tipoVaga`, e a reserva da venda nova usa `reservar`.
  - Nos Steps 3 de T5.1 e T5.2, onde se lê `cotaTipo.confirmar(tx, kitId, tipoInscricao)` "para `tipoVaga = 'VENDA'`", passa a valer `cotaTipo.confirmar(tx, inscricao)`; a regra da venda fica no serviço.

- [x] **Step 0.4: rodar** a integração do arquivo + `npx tsc --noEmit -p tsconfig.json`. Expected: PASS. Sem commit (ordem do usuário); registrar `git status --short`.

**Ajuste na Revisão da Etapa 5:** acrescentar o item: nenhum chamador de `cotaTipo` filtra `tipoVaga` ou tipo nulo por conta própria; liberação sem saldo aparece como `cota_tipo_liberacao_sem_saldo` no log.

# Adendo de planejamento (09/12/2026)

Origem: revisão da Etapa 3 (Revisor) e decisões do Arquiteto. Spec atualizada em 5.4 (contrato, ordem de locks, nova 5.4.1), 5.5, 5.6 e 5.7. Decisão: o 'EU' fica restrito à identidade do comprador; terceiro sem cadastro continua não suportado (regra que já existia em `cce9836`). Não muda regra de negócio.

## Task 3.5, correção (09/12): beneficiário 'EU' restrito ao comprador

**Files:** Modify `BackEnd/src/modules/tipos-inscricao/vinculo.service.ts` (`resolverBeneficiarioEu`, `:125-176`), `selecao.schemas.ts` (comentário do `'EU'`), testes do vínculo e a fixture `pessoaSemCadastro()`.

- [x] **Step 1: testes de regressão que falham** (`vincular.integration.test.ts`):
  1. Comprador de 65 anos e 'EU' com e-mail de uma pessoa nova (30 anos) em MEIA_IDOSO → 400 `BENEFICIARIO_EU_OUTRA_PESSOA`; nenhuma reserva, inscrição ou pedido criado.
  2. 'EU' com e-mail e CPF de outra conta existente → 400 `BENEFICIARIO_EU_OUTRA_PESSOA`; o telefone da outra conta fica inalterado.
  3. 'EU' com o e-mail do comprador e um CPF diferente do perfil → 400 `BENEFICIARIO_EU_OUTRA_PESSOA`.
  4. Comprador de 30 anos enviando `dataNascimento` de 70 anos em MEIA_IDOSO → 422 `IDADE_MINIMA_MEIA_IDOSO` (o perfil prevalece).
  5. Comprador de 65 anos enviando `dataNascimento` de 30 anos e outro sexo → 201; a inscrição grava a data e o sexo do perfil.
  6. Comprador sem CPF, data e sexo: 'EU' com CPF novo + `vincularCpfAoCadastro: true` → 201, e o perfil passa a ter data, sexo e telefone. Sem a flag → 409 `CPF_NAO_VINCULADO`. CPF de outra conta → 409 `CPF_DUPLICADO`.
  7. 'OUTRO' com titular de 70 anos e comprador de 30 anos em MEIA_IDOSO → 201. A inscrição tem data, sexo e telefone do titular, e o perfil dele não muda.
  8. 'OUTRO' sem conta → 404 `CPF_LOOKUP_FAILED`; titular com perfil incompleto → 422 `PERFIL_TITULAR_INCOMPLETO`.
- [x] **Step 2: implementar.**
  - Antes de `resolverIdentidadePendente`, comparar `normalizeEmail(b.email)` com o e-mail do comprador e, se o perfil tem CPF, o CPF.
  - Depois, afirmar `identidade.usuarioPreVinculadoId === ctx.usuarioId`.
  - Montar os dados pela tabela da Spec 5.4.1: data e sexo do perfil, ou os informados quando o perfil não os tem; `atualizacaoPerfil` só para o próprio comprador.
  - `resolverBeneficiarioOutro` não muda.
- [x] **Step 3: fixture.** `pessoaSemCadastro()` deixa de usar 'EU' para terceiros. Os testes que inscrevem outra pessoa criam a conta (`criarUsuario` com CPF, data, sexo, telefone e endereço) e usam `{ destino: 'OUTRO', cpf }`.
- [x] **Step 4: rodar** a integração do arquivo + typecheck. Expected: PASS. Sem commit; registrar `git status --short`.

## Task 5.1, acrescentar depois do Step 0 do adendo de 08/12

- [x] **Step 0.5: devolução de itens num lugar só.**
  - Criar `devolverItensDaInscricao(tx, inscricaoId)` em `BackEnd/src/services/estoque-item.service.ts`:
    - lê `InscricaoItemKit` com `itemKit.isOpcional`;
    - chama `incrementarEstoqueItemEvento` para cada item;
    - decrementa `itens_kit.quantidade_usada` (`WHERE quantidade_usada > 0`) só de item opcional.
  - Usar o helper no DELETE do carrinho (`pedidos.routes.ts`, por volta de `:592`), em `unpaid-finalization.service.ts:633-645` e no reembolso.
  - Nesses três caminhos, `kits.quantidade_usada` só é decrementado quando `tipoInscricao` é nulo (legada) ou a vaga é cortesia, como hoje.
  - No DELETE, sair também o bloco de `pedidoKitLote` (D15, já previsto na T4.3).
  - Testes em `ciclo-cota.integration.test.ts`:
    - `vincular` + `DELETE` → `kits.quantidade_usada` e `itens_kit.quantidade_usada` do item obrigatório inalterados; `tamanhos_item_evento.quantidade_usada` volta ao valor inicial;
    - `vincular` + expiração → idem;
    - inscrição antiga de carrinho com extra opcional (criada direto no banco com o contador incrementado) + `DELETE` → contador do opcional volta.
- [x] **Step 0.6: testes de confirmação.** Em `ciclo-cota.integration.test.ts`, trocar `marcarComoPaga` pela confirmação real (`confirmarPagamentoAprovado`) e implementar os 4 `it.todo` pendentes.
- [x] **Step 6 (depois da Revisão da T5.1): limpar o banco v2.** Rodar `SELECT recalcular_contadores_tipo_inscricao(NULL);` no `contapassosv2` para soltar a cota presa pelos testes manuais da transição (expiração e DELETE ainda liberavam pelos contadores antigos). Em seguida, `npm run db:verificar-tipos`. Expected: 'contadores x inscricoes' sem divergência.

## Task 6.4 (`VinculoStep`), acrescentar no início do Step 1

- Beneficiário, com a mesma regra da UI antiga (`BeneficiarioStep.tsx` em `cce9836`):
  - "Para mim" mostra os dados do perfil, somente leitura, e pede só o que falta (CPF, data de nascimento, sexo, telefone). Quando o CPF é pedido, envia `vincularCpfAoCadastro: true`. Fica oculto para usuário não ATLETA.
  - "Outra pessoa" pede só o CPF, com o aviso "Para inscrever outra pessoa, ela precisa ter cadastro na Conta Passos."
  - Mensagens no campo: 404 `CPF_LOOKUP_FAILED` → "Não encontramos uma conta com esse CPF."; 422 `PERFIL_TITULAR_INCOMPLETO` → "Essa pessoa precisa completar o próprio perfil antes."; 400 `USE_PARA_MIM` → muda para "Para mim".
  - Sem travessão nos textos.

## Recomendação fora do escopo (verificar antes de incluir)

Ler os poucos leitores restantes de `kits.quantidade_usada` e `itens_kit.quantidade_usada`; o frontend antigo (`KitSelector.tsx`) sai na Etapa 6. Se não sobrar nenhum, propor a remoção das duas colunas na T9.1.

## Etapa 4, correção (09/12)

Origem: revisão da Etapa 4. A capacidade do evento calculada pela aplicação (`event-capacity-sync.service.ts`) ainda lia as colunas antigas. Depois que a T4.2 removeu o gatilho de transição e abriu o `PUT /tipos`, o DELETE do carrinho passou a responder 409 e a expiração passou a falhar em silêncio. Decisão do Arquiteto: a regra fica num lugar só (duas funções SQL) e a liberação nunca falha por capacidade. Spec atualizada em 3.4 (item 3 e novo item 5), 5.4 (passo 9), 5.6 e 7.3.

### Task 4.4: capacidade do evento pelas cotas por tipo (antecipa a parte de capacidade da T5.2)

**Files:**
- Create: `BackEnd/prisma/migrations/20261212110000_capacidade_venda_evento/migration.sql`
- Modify: `BackEnd/src/services/event-capacity-sync.service.ts`
- Modify: `BackEnd/src/modules/kits/kits.routes.ts` (`PUT /:id/tipos` sincroniza; `PATCH /:id/quantidade` sem `quantidade`; idempotência da criação de lote)
- Modify: `BackEnd/src/modules/tipos-inscricao/vinculo.service.ts` (sincroniza o status depois do `inscricao.create`)
- Test: `BackEnd/src/services/__tests__/event-capacity-tipos.integration.test.ts`

- [x] **Step 1: testes que falham**
  1. Cenário do Revisor: `PUT /tipos` com INTEIRA 2, SOLIDARIA 5 e as demais 0. Dois vínculos INTEIRA e dois SOLIDARIA → 201; `eventos.limite_vendas = 7`, sem esgotar. `DELETE` de uma inscrição do carrinho → 200. Expirar o pedido (`finalizarPedidoNaoPago`) → as inscrições saem de RESERVADA para o status de expiração; nada fica preso.
  2. INTEIRA 1, sem outras cotas: um vínculo → `INSCRICOES_ESGOTADAS`. `PUT /tipos` com INTEIRA 2 → o evento volta ao status anterior.
  3. INTEIRA NULL num kit ativo → `capacidadeVenda` e `capacidade` NULL; o evento nunca esgota por venda.
  4. Cortesia: `quantidade_cortesia = 3` e 1 cortesia ativa → `capacidadeCortesia 3`, `ocupadasCortesia 1`; `capacidadeVenda` e `ocupadasVenda` não mudam.
  5. Legada ativa no evento → +1 em `capacidadeVenda` e +1 em `ocupadasVenda`.
  6. Equivalência: `obterResumoCapacidadeEvento` devolve exatamente `capacidade_venda_evento` e `ocupacao_venda_evento`. Um vínculo além dessa capacidade é recusado pelo gatilho.
  7. Liberação nunca falha: desativar um kit com ocupação (capacidade fica abaixo da ocupação) e então `DELETE` no carrinho de outro kit → 200, com aviso no log. `PUT /kits/:id` do mesmo evento → 409 `LIMITE_ABAIXO_DA_OCUPACAO`.
  8. `PATCH /kits/:id/quantidade` com `quantidade` → 400 `QUANTIDADE_POR_TIPO`; só com `quantidadeCortesia` → 200.
  9. Criar lote com a mesma chave e os mesmos preços → 201 e depois 200, um lote só. Mesma chave com preços diferentes → 409 `IDEMPOTENCY_KEY_REUTILIZADA`.

- [x] **Step 2: rodar.** Expected: FAIL.

- [x] **Step 3: migration**

```sql
CREATE OR REPLACE FUNCTION capacidade_venda_evento(p_evento_id TEXT) RETURNS INTEGER AS $$
  SELECT CASE WHEN COUNT(*) FILTER (WHERE t."quantidade" IS NULL) > 0 THEN NULL
    ELSE COALESCE(SUM(t."quantidade"), 0)::INTEGER
      + (SELECT COUNT(*)::INTEGER FROM "inscricoes" l
          WHERE l."evento_id" = p_evento_id AND l."tipo_vaga" = 'VENDA' AND l."tipo_inscricao" IS NULL
            AND l."status"::TEXT IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA')) END
  FROM "kits" k JOIN "kit_tipos_inscricao" t ON t."kit_id" = k."id"
  WHERE k."evento_id" = p_evento_id AND k."ativo" AND k."participa_capacidade_venda"
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION ocupacao_venda_evento(p_evento_id TEXT) RETURNS INTEGER AS $$
  SELECT COUNT(*)::INTEGER FROM "inscricoes"
  WHERE "evento_id" = p_evento_id AND "tipo_vaga" = 'VENDA'
    AND "status"::TEXT IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA')
$$ LANGUAGE sql STABLE;
```

  - Depois, `CREATE OR REPLACE FUNCTION enforce_event_registration_capacity()` a partir da versão de `20261210101000`. O bloco `IF v_possui_kit THEN SELECT ... INTO v_limite` passa a ser `v_limite := capacidade_venda_evento(NEW."evento_id");`, e a contagem de `v_ocupacao` passa a ser `v_ocupacao := ocupacao_venda_evento(NEW."evento_id");`.
  - Num gatilho BEFORE, a tabela ainda mostra a linha antiga, então a exclusão de `NEW.id` era redundante: só se chega à checagem quando a linha antiga não ocupava vaga nesse evento.
  - O resto do gatilho não muda.
  - Conferir com `npm run db:verify-privileges -- --expect=schema`.

- [x] **Step 4: `event-capacity-sync.service.ts`**
  - `buscarResumo` (eventos com kit):
    - `capacidadeVenda` e `ocupadasVenda` vêm de `SELECT capacidade_venda_evento($1), ocupacao_venda_evento($1)`;
    - `capacidadeCortesia` = soma de `quantidade_cortesia` dos kits ativos;
    - `ocupadasCortesia` = contagem de CORTESIA ativas;
    - `ocupadasEconomica` = contagem de VENDA ativa com `tipo_inscricao = 'ECONOMICA'`, só para exibição;
    - `kitsSemQuantidade` = kits ativos participantes com INTEIRA NULL;
    - `capacidade` = venda + cortesia, ou NULL.
  - Saem `capacidadeDosKits`, o tipo `KitOcupacao`, a leitura de `quantidade`/flags/`vagas_*` e todo `max(contadores, inscrições)`.
  - O ramo sem kit (`origemCapacidade: 'MANUAL'`) não muda; a ocupação vem da mesma contagem por inscrições.
  - `sincronizarCapacidadeEStatusEventoInterno`: os dois `throw EventCapacityError(...ABAIXO_DA_OCUPACAO)` só acontecem quando `motivo === 'ALTERACAO_KITS'`. Nos demais motivos, registrar `warn` estruturado (`eventoId`, `motivo`, `capacidadeVenda`, `ocupadasVenda`, `capacidade`, `ocupadas`) e seguir. As regras de esgotar e reabrir não mudam.

- [x] **Step 5: chamadores**
  - `PUT /:id/tipos` (`kits.routes.ts:800-830`): `await sincronizarCapacidadeEStatusEvento(kit.eventoId, 'ALTERACAO_KITS', tx)` dentro da transação, depois de `salvarCotasPorTipo`.
  - `vinculo.service.ts`: `await sincronizarCapacidadeEStatusEvento(entrada.eventoId, 'NOVA_RESERVA', tx)` depois de `recalcularTotaisPedido`, na mesma transação.
  - `PATCH /:id/quantidade`: schema `z.object({ quantidadeCortesia: z.number().int().min(0) }).strict()`; `quantidade` presente → 400 `QUANTIDADE_POR_TIPO`.
  - Criação de lote: se a chave já existe, comparar os 5 preços do lote dessa chave com os do corpo; iguais → 200 com `listarLotes`; diferentes → 409 `IDEMPOTENCY_KEY_REUTILIZADA`. A primeira chamada continua 201.
  - DELETE do carrinho (`pedidos.routes.ts:588`), expiração (`reservation.service.ts:101` via `unpaid-finalization.service.ts:617`), rotas de kit e checkout de cortesia não mudam; passam a usar o resumo novo.

- [x] **Step 6: rodar** a integração do arquivo, `npx tsc --noEmit -p tsconfig.json` e `npm run test:docker:integration`. Expected: PASS. Sem commit; registrar `git status --short`.

### Task 4.3, correção (09/12): script de reconciliação de lotes

- [x] Remover `BackEnd/scripts/reconcile-kit-lotes.ts` e o script `lotes:reconcile` do `BackEnd/package.json`. Ele grava `PedidoKitLote` e `iniciado_por` DATA/QUANTIDADE (`:214`, `:218`, `:278`).
- [x] O grep do Step 1 da T4.3 passa a incluir `BackEnd/scripts`:
  `grep -rn "resolverLoteVigente\|sincronizarLotesDoKit\|pedidoKitLote\|LOTE_REABERTO\|PEDIDO_LOTE_ENCERRADO\|inicioProgramadoEm\|inicioQuantidade\|vagasReposicaoReserva\|'DATA'\|'QUANTIDADE'" BackEnd/src BackEnd/scripts --include=*.ts`
  Expected: só leituras históricas do enum em exibição, sem nenhuma escrita.

### Task 5.2: ajustes

- **Files:** onde se lê `Modify: event-capacity-sync.service.ts, event-capacity.service.ts (capacidade e status do evento pela soma de kit_tipos_inscricao + legadas ativas; ...)`, passa a valer: `Modify: BackEnd/src/services/event-capacity.service.ts, só se ainda ler colunas antigas do Kit (conferir com grep). A capacidade e o status do evento já foram feitos na T4.4.`
- **Step 1, primeiro item:** passa a valer `(coberto pela T4.4) evento com 2 kits: limite_vendas = capacidade_venda_evento; a cortesia convertida em venda e vice-versa mantém ocupacao_venda_evento coerente (checkout-cortesia.service.ts:229, 291);`

### Task 5.1 (Step 0.3 do adendo de 08/12): acrescentar

- Quem troca `reservationService.liberarVagaReservada` por `cotaTipo.liberarReserva` (expiração, DELETE, reembolso) mantém a chamada de `sincronizarCapacidadeEStatusEvento` com o mesmo motivo; o `cotaTipo` não sincroniza.

### Task 9.1: ajustes

- **Step 1, acrescentar:** o grep também confirma que nenhum arquivo de `BackEnd/scripts` grava `pedidos_kits_lotes` (o `reconcile-kit-lotes.ts` saiu na T4.3).
- **Step 2, acrescentar antes de `ALTER TABLE kits`:** `-- capacidade_venda_evento e ocupacao_venda_evento não leem colunas do Kit apagadas aqui; nada a recriar.`

## Etapa 5, correção (09/12)

Origem: revisão da Etapa 5. O núcleo de dinheiro foi aprovado. Quatro lacunas entre a Spec e o Plan foram decididas pelo Arquiteto, aplicando decisões já registradas do Pedro: extras fora, legadas como estão e troca desativada. Spec atualizada em 4.2, 4.3, 5.6, 8.1 e 9.

### Task 5.5: extras fora das cortesias

**Files:**
- Modify: `BackEnd/src/modules/inscricoes/inscricoes.routes.ts` (admin-create `:2298-2311` e `:2399-2410`; colaborador-create `~:3010-3022`): remover o schema e o processamento de `extras`/`extrasComDetalhes`, a gravação de `extrasJson` e a baixa de estoque de extra.
- Modify: `BackEnd/src/modules/inscricoes/cortesia.routes.ts` (`:628`, `:732-747`): idem no resgate.
- Modify: `BackEnd/src/services/kit-selection-validation.service.ts` (`:73`): `validarSelecoesKit` valida só os obrigatórios (medida existente e não esgotada por `tipoIncluiItens`); sai o ramo de extras e o que ficar sem uso.
- Test: `BackEnd/src/modules/inscricoes/__tests__/cortesia-sem-extras.integration.test.ts`

- [x] **Step 1: testes que falham.** Nas três rotas:
  - `extras` com 1 item opcional → 400 `EXTRAS_REMOVIDOS`, sem inscrição e com `quantidade_usada` do item inalterada;
  - só os obrigatórios (com medida) → 201, `InscricaoItemKit` só dos obrigatórios, `extrasJson` NULL e `tipoInscricao = 'INTEIRA'`;
  - `extras: []` → 201.
- [x] **Step 2: rodar.** Expected: FAIL.
- [x] **Step 3: implementar.** Os schemas Zod aceitam `extras` só como `z.array(z.unknown()).max(0).optional()`; com itens, 400 `{ code: 'EXTRAS_REMOVIDOS', error: 'Itens extras não estão mais disponíveis.' }`. Registros antigos com `extrasJson` ficam intactos.
- [x] **Step 4: rodar** a integração do arquivo + typecheck + `npm run test:docker:integration`. Expected: PASS. Sem commit; registrar `git status --short`.

### Task 5.6: rótulo histórico por nome de kit

**Files:**
- Modify: `BackEnd/src/modules/tipos-inscricao/tipo-inscricao.ts`
- Modify: `BackEnd/src/services/admin-metrics.service.ts` (`classificarTipoInscricaoPrestacao` passa a derivar de `tipoExibicao`)
- Modify: os `select` que usam `SELECT_TIPO_EXIBICAO` (passam a trazer `kit.nome` e `tipoVaga`)
- Test: `BackEnd/src/modules/tipos-inscricao/__tests__/tipo-inscricao.test.ts` (unitário) e `BackEnd/src/modules/inscricoes/__tests__/listagem-tipo.integration.test.ts` (casos novos)

- [x] **Step 1: testes que falham**
  - Unitários: INTEIRA VENDA em "Kit Idoso 60+" → `LEGADO_KIT_IDOSO`, rótulo "Meia Idoso"; em "Kit PcD" → `LEGADO_KIT_PCD`, "Meia PcD"; em "Kit Idosa" (sem acento) → `LEGADO_KIT_IDOSO`; INTEIRA em "Kit Geral" → `INTEIRA`; CORTESIA em "Kit Idoso" → rótulo "Cortesia"; MEIA_IDOSO em kit qualquer → `MEIA_IDOSO`. Nenhum rótulo contém travessão.
  - Integração: inscrição INTEIRA CONFIRMADA em "Kit Idoso 60+".
    - A prestação de contas conta 1 em `vagasIdoso` e 0 em `vagasInteiras`.
    - `/usuario/minhas` devolve `rotuloTipo` "Meia Idoso".
    - O filtro admin `MEIA_IDOSO` a inclui e o filtro `INTEIRA` a exclui.
    - `kit_tipos_inscricao` da INTEIRA continua contando essa inscrição.
- [x] **Step 2: rodar.** Expected: FAIL.
- [x] **Step 3: implementar em `tipo-inscricao.ts`**

```ts
export type TipoExibicao = TipoInscricao | 'LEGADO_PROF_SAUDE' | 'LEGADO_MEIA' | 'LEGADO_KIT_IDOSO' | 'LEGADO_KIT_PCD';
export type CamposTipoExibicao = {
  tipoInscricao: TipoInscricao | null; tipoVaga: TipoVaga; tipoPrecoKit?: string; categoriaEspecialKit?: string | null;
  kit?: { nome: string } | null;
};
export const SELECT_TIPO_EXIBICAO = {
  tipoInscricao: true, tipoVaga: true, tipoPrecoKit: true, categoriaEspecialKit: true, kit: { select: { nome: true } },
} as const;

// Kits especiais anteriores aos tipos (cce9836: rotuloTipoInscricao, filtro por nome e classificarTipoInscricaoPrestacao).
const KIT_LEGADO_IDOSO = /idos[oa]/;
const KIT_LEGADO_PCD = /pcd/;
function nomeNormalizado(nome: string | undefined): string {
  return (nome ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function tipoExibicao(i: CamposTipoExibicao): TipoExibicao {
  if (i.tipoInscricao === 'INTEIRA' && i.tipoVaga === 'VENDA') {
    const nome = nomeNormalizado(i.kit?.nome);
    if (KIT_LEGADO_IDOSO.test(nome)) return 'LEGADO_KIT_IDOSO';
    if (KIT_LEGADO_PCD.test(nome)) return 'LEGADO_KIT_PCD';
  }
  if (i.tipoInscricao) return i.tipoInscricao;
  return i.categoriaEspecialKit === 'prof_saude' ? 'LEGADO_PROF_SAUDE' : 'LEGADO_MEIA';
}
```

  - `ROTULOS`: `LEGADO_KIT_IDOSO: 'Meia Idoso'`, `LEGADO_KIT_PCD: 'Meia PcD'`.
  - `tipoEhMeia`: inclui os dois.
  - `filtroPorTipoExibicao`:
    - `MEIA_IDOSO` → `{ OR: [{ tipoInscricao: 'MEIA_IDOSO' }, { tipoInscricao: 'INTEIRA', tipoVaga: 'VENDA', kit: { is: { nome: { contains: 'idos', mode: 'insensitive' } } } }] }`;
    - `MEIA_PCD`: o mesmo com `pcd`;
    - `INTEIRA` → `{ tipoInscricao: 'INTEIRA', NOT: { tipoVaga: 'VENDA', OR: [<kit idos>, <kit pcd>] } }`;
    - o `contains 'idos'` do banco é a aproximação do filtro antigo, e o rótulo segue a regex.
  - Uma tabela `CLASSIFICACAO_PRESTACAO: Record<TipoExibicao, 'INTEIRA' | 'SOLIDARIA' | 'IDOSO' | 'PCD' | 'PROF_SAUDE' | 'OUTRA_MEIA' | 'ECONOMICA'>` mora em `tipo-inscricao.ts`; `classificarTipoInscricaoPrestacao` só consulta essa tabela.
  - `tipoInscricao` gravado e cotas não mudam.
- [x] **Step 4: rodar** os unitários, a integração do arquivo, o typecheck e o teste de estrutura (`estrutura-colunas-antigas`, quando existir). Expected: PASS. Sem commit; registrar `git status --short`.

### Task 5.7: conclusão de troca antiga recusada + pré-condição da conversão

**Files:**
- Modify: `BackEnd/src/services/troca-kit.service.ts` (`aplicarTrocaTx` `:171-181`, `:216-226`; `recuperarReservaPagaNoPrazo` `:257-280`)
- Modify: `BackEnd/prisma/migrations/20261210101000_tipos_inscricao_converter/migration.sql` (pré-condição; edição no próprio arquivo, sem produção)
- Test: `BackEnd/src/modules/inscricoes/__tests__/troca-kit-desativada.integration.test.ts` (casos novos)

- [x] **Step 1: testes que falham**
  - Troca EXPIRADA de uma MEIA_IDOSO convertida, com pagamento aprovado dentro do prazo e avisado depois → `aplicarTrocaKitPaga` lança `TROCA_MEIA_DESATIVADA`. Inscrição, `kit_tipos_inscricao`, contadores do Kit, estoque e status da troca ficam inalterados.
  - O mesmo numa legada `prof_saude` → `TROCA_MEIA_DESATIVADA`, e o CHECK `inscricoes_tipo_obrigatorio_fora_legado` não é acionado.
- [x] **Step 2: rodar.** Expected: FAIL.
- [x] **Step 3: implementar.**
  - Primeira instrução de `recuperarReservaPagaNoPrazo` e de `aplicarTrocaTx`, depois do lock: `throw new TrocaKitError('A troca de meia para inteira foi desativada.', 'TROCA_MEIA_DESATIVADA')`.
  - No ponto de `confirmarPagamentoAprovado` que chama `aplicarTrocaKitPaga`, registrar `error` estruturado `{ trocaId, pagamentoId, inscricaoId, code }` e propagar, como hoje.
  - O corpo antigo de conversão de vaga (`vagas_meia_confirmadas`, `tipoPrecoKit 'INTEIRA'`) fica inalcançável e sai na T9.1.
  - Pré-condição, acrescentada ao `DO $$` da `20261210101000`:

```sql
  IF EXISTS (SELECT 1 FROM "inscricao_trocas_kit" t JOIN "pagamentos" p ON p."troca_kit_id" = t."id"
             WHERE t."status" <> 'CONCLUIDA' AND p."status" IN ('PENDENTE','PROCESSANDO','APROVADO')) THEN
    RAISE EXCEPTION 'CONVERSAO_ABORTADA: troca de kit nao concluida com pagamento pendente ou aprovado';
  END IF;
```

    Conferir os nomes `pagamentos.troca_kit_id` e os valores de status no `schema.prisma` antes de escrever.
  - Recriar o banco de teste (`... --profile test down -v`, `test:docker:up`, `test:docker:migrate`). O `contapassosv2` é recopiado na Etapa 10; se `db:deploy` reclamar da migration alterada antes disso, recopiar pela T0.2.
- [x] **Step 4: rodar** a integração do arquivo + `npm run test:docker:integration`. Expected: PASS. Sem commit; registrar `git status --short`.

### Task 5.8: controle de vagas do admin pelas cotas

**Files:**
- Modify: `BackEnd/src/services/prestacao-lotes.service.ts` (`resumirCotasDoKit(tipos, legadasAtivas = 0)`: capacidade = soma das cotas + legadas, NULL se alguma cota for NULL; ocupadas = reservadas + confirmadas + legadas)
- Modify: `BackEnd/src/modules/eventos/prestacao-de-contas.routes.ts:243` e `prestacao-lotes.service.ts:304` (passam as legadas ativas do kit)
- Modify: `BackEnd/src/modules/eventos/eventos.routes.ts:771-890` (`GET /eventos/admin/:id/vagas`)
- Test: `BackEnd/src/modules/eventos/__tests__/controle-vagas.integration.test.ts`

- [x] **Step 1: testes que falham**
  - INTEIRA 2, SOLIDARIA 5 e 4 vendidas (2 + 2) → kit com `quantidade 7`, `ocupados 4`, `restantes 3`, e `tipos` com as 5 cotas.
  - INTEIRA NULL → `quantidade` NULL e `restantes` NULL.
  - Uma legada ativa no kit → +1 em `quantidade` e em `ocupados`.
  - Cortesia ativa → fora de `ocupados` e dentro de `cortesiasConfirmadas`.
- [x] **Step 2: rodar.** Expected: FAIL.
- [x] **Step 3: implementar.** A rota carrega `tipos: { select: { tipo, quantidade, reservadas, confirmadas } }` e a contagem de legadas ativas por kit (`groupBy kitId` com `tipoInscricao: null`, `tipoVaga: 'VENDA'`, status que ocupa vaga). `quantidade`/`restantes` vêm de `resumirCotasDoKit`; `kit.quantidade` não é mais lido. O frontend não muda agora.
- [x] **Step 4: rodar** a integração do arquivo + typecheck. Expected: PASS. Sem commit; registrar `git status --short`.

### Ajustes em outras etapas (09/12)

- **T7.1 (`VagasPorTipo`), acrescentar ao Step 1:** opcional: `controle-de-vagas/page.tsx` mostra `tipos` da resposta (T5.8) num detalhe por kit, com classes estáticas e sem overflow em 360 px.
- **T8.1, acrescentar ao Step 1:** o selo usa `rotuloTipo` do servidor (inclui "Meia Idoso"/"Meia PcD" dos kits antigos, T5.6). Lookup map de cor por `tipoExibicao`: `LEGADO_KIT_IDOSO` com a mesma cor de MEIA_IDOSO, `LEGADO_KIT_PCD` com a de MEIA_PCD, e as demais legadas neutras.
- **T8.3, acrescentar ao Step 1:** filtro do admin de inscritos: MEIA_IDOSO/MEIA_PCD incluem os kits antigos por nome (T5.6). A coluna e o CSV usam `rotuloTipo` do servidor, só com CONFIRMADA.
- **T9.1, acrescentar ao Step 2:** remover de `troca-kit.service.ts` o corpo inalcançável de `aplicarTrocaTx`/`recuperarReservaPagaNoPrazo` que lê `vagas_meia_confirmadas`, `vagas_troca_reservadas_ativas` e `vagas_confirmadas` (colunas apagadas aqui). A guarda `TROCA_MEIA_DESATIVADA` fica.
- **T10.1 Step 4, acrescentar à lista do relatório:** inscrições em kits antigos por nome (LEGADO_KIT_IDOSO/PCD), contadas para conferir os números de Idoso e PcD com Pedro (ofício MPDFT).
- **Etapa 6 (desvios aceitos da Etapa 5):** o frontend novo não chama mais `GET /api/inscricoes/troca-kit/evento/:eventoId/meia-confirmada` (removida) nem lê `tipoPrecoKit` das respostas de pedido (substituído por `tipoInscricao`). O admin (Etapa 8) usa os filtros `LEGADO_*`.

### Etapa 5, correção 2 (09/12)

Origem: re-revisão da Etapa 5. A T5.5 fechou o caminho em que o admin e o PDV enviavam as medidas dos itens obrigatórios dentro de `extras`. Decisão do Arquiteto: um contrato único, `tamanhosObrigatorios`, em todas as cortesias. Spec atualizada em 4.3, 5.6 e 9.

#### Task 5.9: medidas dos itens obrigatórios nas cortesias (backend + payload do frontend)

**Files:**
- Modify: `BackEnd/src/modules/inscricoes/inscricoes.routes.ts`: schemas `:2206-2208` e `:2772-2774` ganham `tamanhosObrigatorios: z.record(z.string().min(1), z.string().min(1).max(40)).default({})`. O admin-create e o colaborador-create (`:2869`, `:2911`) passam `validarSelecoesKit({ db, kitId, tamanhosObrigatorios: body.tamanhosObrigatorios, tamanhoObrigatorioPadrao: body.tamanhoKit?.trim() || undefined })` e gravam `InscricaoItemKit` com `tamanhosObrigatorios[item.id]` validado. Sai a montagem manual com `tamanhoKitPdv`.
- Modify: `frontEnd/src/app/admin/eventos/[id]/inscritos/page.tsx:1806-1837`: monta `tamanhosObrigatorios` (itemKitId → medida) com os itens obrigatórios do kit e deixa de enviar `extras`.
- Modify: `frontEnd/src/app/atleta/pdv/[eventoId]/page.tsx:738-770`: idem.
- Modify: `frontEnd/src/components/atleta/CourtesyRedeemModal.tsx:289-304`: deixa de listar e enviar itens opcionais; mantém a escolha de medida dos obrigatórios.
- Test: `BackEnd/src/modules/inscricoes/__tests__/cortesia-sem-extras.integration.test.ts` (casos novos)

- [x] **Step 1: testes que falham** (admin-create e colaborador-create):
  1. Kit com "Camiseta" (medidas P e M) e "Viseira" (medidas U e G), com o payload `tamanhosObrigatorios: { camiseta: 'M', viseira: 'G' }` → 201; `InscricaoItemKit` com M e G; estoque de M e G baixado uma vez.
  2. Kit com só a Camiseta e o payload antigo `tamanhoKit: 'P'`, sem mapa → 201, com a medida P.
  3. Item obrigatório com medida sem mapa nem `tamanhoKit` → 400 `TAMANHO_OBRIGATORIO`.
  4. Medida inexistente ou esgotada → o 400 ou 409 atual de `validarSelecoesKit`.
  5. `extras` com item → 400 `EXTRAS_REMOVIDOS` (já coberto pela T5.5; mantido).
- [x] **Step 2: rodar.** Expected: FAIL nos casos 1 a 3.
- [x] **Step 3: implementar** o backend e o payload dos três pontos do frontend. Nenhuma mudança visual além de tirar os opcionais do modal. Classes estáticas, sem travessão.
- [x] **Step 4: verificar.** `cd BackEnd && <integração do arquivo> && npx tsc --noEmit -p tsconfig.json`; `cd frontEnd && npx tsc --noEmit -p tsconfig.json && npm run lint`. Expected: verde.
- [x] **Step 5: roteiro manual curto** no `contapassosv2`:
  - criar uma cortesia pelo admin (inscritos) num kit com item de medida;
  - criar outra pelo PDV;
  - resgatar uma cortesia pelo modal.

  Nas três: 201 e a medida certa no ingresso. Sem commit; registrar `git status --short`.

#### Task 5.6, correção: filtro e rótulo idênticos

- [x] Em `tipo-inscricao.ts`:
  - `nomeNormalizado` passa a só aplicar minúsculas, sem NFD;
  - `KIT_LEGADO_IDOSO = /idos/` e `KIT_LEGADO_PCD = /pcd/`;
  - Idoso tem precedência;
  - só vale com `tipoVaga === 'VENDA'` e `tipoInscricao === 'INTEIRA'`.
- [x] `filtroPorTipoExibicao`, com `kitIdos = { kit: { is: { nome: { contains: 'idos', mode: 'insensitive' } } } }` e `kitPcd` análogo:
  - MEIA_IDOSO = `OR [MEIA_IDOSO, { tipoInscricao: 'INTEIRA', tipoVaga: 'VENDA', ...kitIdos }]`;
  - MEIA_PCD = `OR [MEIA_PCD, { tipoInscricao: 'INTEIRA', tipoVaga: 'VENDA', ...kitPcd, NOT: kitIdos }]`;
  - INTEIRA = `{ tipoInscricao: 'INTEIRA', NOT: { tipoVaga: 'VENDA', OR: [kitIdos, kitPcd] } }`.
  - `LEGADO_KIT` (filtro histórico por nome) exige `tipoVaga: 'VENDA'` e procura `idos`.
- [x] Testes:
  - "Kit Idoso e PcD" → Idoso no rótulo e só no filtro MEIA_IDOSO;
  - cortesia em "Kit Idoso" → filtro INTEIRA e rótulo "Cortesia";
  - num evento com inscrições em "Kit Idoso", "Kit PcD", "Kit Idoso e PcD", "Kit Geral" e uma cortesia, a soma das contagens dos filtros dos 5 tipos + LEGADO é igual ao total de inscrições, e cada inscrição aparece no filtro do próprio `tipoExibicao`.

#### Task 5.7, correção: webhook de troca desativada

- [x] `BackEnd/src/workers/webhook.worker.ts:671`: `const falhou = novasAttempts >= MAX_ATTEMPTS || (err instanceof TrocaKitError && err.code === 'TROCA_MEIA_DESATIVADA');`. O `errorLog` desse caso leva `context: { jobId, externalId, source, code: err.code }`. Importar `TrocaKitError` de `troca-kit.service.ts`.
- [x] Teste: job de webhook de pagamento aprovado de troca expirada pós-conversão → depois de uma execução, `webhook_jobs.status = 'FAILED'`, `attempts = 1` e um registro em `error_logs`. Sem commit; registrar `git status --short`.

#### Ajustes na T8.2 e na T8.3

- **T8.2, acrescentar ao Step 1:** o payload do PDV e do modal de cortesia já usa `tamanhosObrigatorios`, e o modal não oferece opcionais (T5.9). Na tela do PDV (`pdv/[eventoId]/page.tsx`, `:584`, `:988`, `:1014-1029`), os botões de itens opcionais e o estado `extrasSelecao` ainda existem, sem efeito: saem aqui. Entram também o tipo e "Sem itens de kit" na exibição.
- **T8.3, acrescentar ao Step 1:** a criação de cortesia no admin de inscritos já envia `tamanhosObrigatorios` por item (T5.9): manter um seletor de medida por item obrigatório com medida, com rádios ou select nativos e um rótulo por item. Os botões de itens opcionais e o estado `extrasSelecao` (`inscritos/page.tsx`, `:1034`, `:3562`, `:3598-3611`) saem. No roteiro manual, conferir que nenhum item opcional aparece no admin nem no PDV.
- **T8.3, Step 3 (roteiro manual), acrescentar:** criar cortesia pelo admin e pelo PDV num kit com dois itens obrigatórios de medida, escolhendo medidas diferentes, e conferir no ingresso.

### Etapa 6, lacuna (09/12): medidas por item vindas do servidor

Achado Menor · Planejamento da revisão da Etapa 6: depois de recarregar ou retomar, o carrinho perdia as medidas por item. Entra como ajuste prévio da Etapa 8 (T8.0). Não muda regra de negócio.

#### Task 8.0: medidas por item no carrinho vindas do servidor

**Files:**
- Modify: `BackEnd/src/modules/pedidos/pedidos.routes.ts`:
  - criar `const SELECT_INSCRICAO_PEDIDO` com os campos atuais do primeiro select do `GET /:id` (`:~451`), mais `itensKit: { select: { itemKitId: true, tamanho: true, itemKit: { select: { nome: true, ordem: true } } }, orderBy: [{ itemKit: { ordem: 'asc' } }, { itemKitId: 'asc' }] }`;
  - usar esse select nos dois `findUnique` do `GET /:pedidoId` (`:~451` e `:~481`, que hoje não traz `tipoVaga` nem `origemCortesia`) e no `POST /retomar` (`:~406`);
  - criar `achatarItensKit(inscricao)`, que transforma em `[{ itemKitId, nome, tamanho }]`, aplicado antes de `prepararRespostaPedido`.
- Modify: `frontEnd/src/app/eventos/[slug]/inscricao/_components/CarrinhoStep.tsx` (`:38-41`) e `page.tsx` (`:206`):
  - remover o estado local de medidas por `inscricaoId`;
  - o tipo da inscrição do pedido ganha `itensKit: Array<{ itemKitId: string; nome: string; tamanho: string | null }>`;
  - renderização: itens com medida como "Nome: medida", separados por vírgula; Econômica, "Sem itens de kit"; `itensKit` vazio com `tamanhoKit`, "Tamanho X";
  - sem travessão, com `min-w-0`/`break-words` na linha.
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-itens-kit.integration.test.ts`

- [x] **Step 1: testes que falham**
  1. Kit com "Camiseta" (ordem 1, medidas P e M) e "Viseira" (ordem 2, medidas U e G). Depois de `vincular` com Camiseta M e Viseira G, o `GET /api/pedidos/:id` devolve, na inscrição, `itensKit` com `[{ nome: 'Camiseta', tamanho: 'M' }, { nome: 'Viseira', tamanho: 'G' }]`, nessa ordem.
  2. `POST /api/pedidos/retomar` do mesmo comprador devolve o mesmo `itensKit`.
  3. Inscrição Econômica no mesmo pedido → `itensKit: []`.
  4. Acesso: usuário sem relação com o pedido → a mesma recusa atual de `autorizarPedido`. Titular (atleta 'OUTRO') vê `itensKit` só da própria inscrição. Nenhum campo novo além de `itemKitId`, `nome` e `tamanho`.
  5. Ramo `CONFIRMADO_PELO_GATEWAY` (segundo `findUnique`): a resposta também traz `itensKit`, `tipoVaga` e `origemCortesia`, o que prova o select único.
- [x] **Step 2: rodar.** Expected: FAIL.
- [x] **Step 3: implementar** o backend e o frontend.
- [x] **Step 4: verificar.**
  - integração do arquivo novo e `npx tsc --noEmit` no backend;
  - `npx tsc --noEmit`, lint e `npm run build` no frontend;
  - roteiro manual: vincular num kit de 2 itens com medida, recarregar a página e retomar pelo link do pedido. O carrinho mostra "Camiseta: M, Viseira: G" nas duas situações.

  Sem commit; registrar `git status --short`.

**Revisão da Etapa 8, acrescentar:** carrinho, recarga e retomada mostram as medidas por item vindas do servidor (T8.0); nenhum estado local de medidas no frontend.

## Publicação em duas fases (09/12): verificação de compatibilidade e ensaio

> **Cancelado por Pedro em 09/12** ("não precisa de roteiro nem nada"). As Tasks 11.1 a 11.3 não serão executadas; ficam só como referência. Migrations são aplicadas apenas em banco local por Claude e pelos agentes; a publicação em produção é decisão e execução de Pedro.

Decisão de Pedro (opção b): Fase 1 = migrations até `20261212110000` + troca imediata de todo o código; Fase 2 = contração dias depois. Nenhum código de produção muda. As tarefas provam o roteiro da Spec antes da publicação. Sem commit; nunca produção. Executar depois da Etapa 10.

### Task 11.1: código novo sobre o schema sem contração

**Files:** nenhum no repositório. Cópia temporária em `<scratchpad>/prisma-fase1/`.

- [ ] **Step 1:** copiar `BackEnd/prisma/` para `<scratchpad>/prisma-fase1/prisma/`, sem a pasta `migrations/20261218100000_tipos_inscricao_contract`.
- [ ] **Step 2:** recriar o banco de teste (`docker compose -f ../docker-compose.yml -p contapassos-test --profile test down -v` e `npm run test:docker:up`) e aplicar `npx prisma migrate deploy --schema <scratchpad>/prisma-fase1/prisma/schema.prisma` com a `DATABASE_URL` do `postgres-test`. Expected: aplica até `20261212110000`.
- [ ] **Step 3:** rodar a suíte de integração contra esse banco, sem reaplicar migrations (container `integration-test` com `TEST_DATABASE_URL` apontando para ele, ou na máquina, com os serviços do `test:docker:up`). Expected: PASS, exceto os testes que afirmam efeitos da contração (por exemplo, o CHECK recusando inscrição nova só com `tipo_preco_kit`, da T9.2). Listar cada falha esperada com o motivo; qualquer outra falha é defeito.
- [ ] **Step 4:** consulta de verificação, esperando 0: `SELECT COUNT(*) FROM pedidos_kits_lotes p JOIN lotes_kit l ON l.id = p.lote_kit_id WHERE l.inicio_em IS NULL;`
- [ ] **Step 5:** recriar o banco de teste com todas as migrations (`test:docker:migrate`).

### Task 11.2: ensaio das duas fases no `contapassosv2`

- [ ] **Step 1:** recopiar o banco da main pela T0.2. Antes de aplicar, rodar `npx prisma migrate status --schema <scratchpad>/prisma-fase1/prisma/schema.prisma` e conferir que as pendentes são exatamente as 5 da Fase 1 (o mesmo controle que Pedro fará em produção). Aplicar até `20261212110000` com a cópia de `prisma-fase1` (`npx prisma migrate deploy --schema ...` com a URL do `contapassosv2`).
- [ ] **Step 2: janela.** Subir o backend **antigo** (worktree em `cce9836`, fora da pasta do projeto ativo, com o `.env` local) contra o `contapassosv2`. Fazer uma inscrição INTEIRA paga, uma MEIA_IDOSO reservada e uma expiração. Expected: todas funcionam; `kit_tipos_inscricao.reservadas/confirmadas` não mudam.
- [ ] **Step 3: troca.** Parar o backend antigo e subir o novo. Rodar `SELECT recalcular_contadores_tipo_inscricao(NULL);` e `npm run db:verificar-tipos`. Expected: contadores sem divergência; as consultas do passo 6 do roteiro listam as inscrições da janela.
- [ ] **Step 4:** com o código novo no ar, uma inscrição de ponta a ponta, uma expiração e um DELETE de carrinho. Expected: OK, sem `cota_tipo_liberacao_sem_saldo` depois do recalcular.
- [ ] **Step 5: Fase 2.** Antes, `npx prisma migrate status` no checkout completo deve listar só `20261218100000`. Aplicar `20261218100000` com `npm run db:deploy` (checkout completo), sem reiniciar o backend novo. Repetir uma inscrição. Expected: OK; `db:verificar-tipos` sem divergência.
- [ ] **Step 6:** registrar o resultado de cada passo, incluindo a duração da migration de conversão (estimativa da janela).

### Task 11.3: runbook no repositório

- [ ] Criar `docs/publicacao-tipos-inscricao.md` com o roteiro das duas fases (texto da Spec), incluindo: (1) build não migra e `db:deploy:production` aplica todas as pendentes da pasta; (2) a pasta da contração só entra num commit criado depois da Fase 1; (3) `npx prisma migrate status` antes de cada execução, com a lista esperada de cada fase; (4) a ordem da Fase 1: migrate primeiro, código depois; (5) as consultas SQL do passo 6, o recálculo dos contadores e as pré-condições da Fase 2. Sem commit nesta sessão.

**Riscos remanescentes, acrescentar:**
- **Janela da Fase 1:** o código antigo convive minutos com o schema novo. Os contadores defasam (corrigidos pelo recálculo), e podem surgir trocas e legadas novas (listadas e tratadas à mão). Edição de kit pelo admin nesse intervalo fica proibida por combinação, não por mecanismo.
- **Fase 2:** irreversível sem o dump.


## Etapa E: Econômica liga/desliga (09/12)

Spec: "## Econômica liga/desliga (09/12)". Executar agora, antes da revisão final. Sem commit; só bancos locais.

### E.1 Migrations e schema
- [x] `schema.prisma`, model `Kit`: `economicaLigada Boolean @default(false) @map("economica_ligada")`.
- [x] `20261210100000` (editar no lugar; nunca foi para produção):
  - `ADD COLUMN economica_ligada`;
  - `exigir_precos_lote()`: os 4 tipos (`tipo <> 'ECONOMICA'`) somam 4 e, quando `l.finalizado_em IS NULL AND k.economica_ligada`, a ECONOMICA é exigida. Renomear os triggers para `lotes_kit_precos_completos` e `lote_kit_precos_completos`;
  - nova função `exigir_precos_economica_kit()` + `CONSTRAINT TRIGGER kits_economica_ligada_exige_precos AFTER INSERT OR UPDATE OF economica_ligada ON kits DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.economica_ligada)`;
  - `precos_padrao_lote_legado` insere a ECONOMICA só `WHERE NEW.valor_economica IS NOT NULL`. As outras 4 derivações não mudam.
- [x] `20261210101000`:
  - em `converter_cotas_kit`, a cota ECONOMICA passa a ser sempre `v_economica` (o `BASE_KIT` mantém a capacidade antiga);
  - no passo 5, a ECONOMICA entra só onde `valor_economica IS NOT NULL`, sem fallback;
  - remover o relato `PRECO_ECONOMICA_DERIVADO`.
- [x] Nova `20261210103000_economica_liga_desliga`:
  - `UPDATE kits SET economica_ligada = TRUE` pelo critério D-E3, sobre `lotes_kit.finalizado_em IS NULL`;
  - nos kits ligados, ECONOMICA `quantidade = k.quantidade_economica` (se ficar abaixo da ocupação, falha alto);
  - relatos `ECONOMICA_DESLIGADA_SEM_PRECO`.
- [x] `20261212110000`: `SUM(CASE WHEN t.tipo = 'ECONOMICA' AND NOT k.economica_ligada THEN t.reservadas + t.confirmadas ELSE t.quantidade END)`.
- [x] `20261218100000`: a pré-condição de preços passa a ser D-E2. `criar_tipos_inscricao_do_kit` não muda.
- [x] Guarda: `grep -rn "COALESCE(.*valor_economica" BackEnd/prisma/migrations` não pode encontrar fallback.

### E.2 Recriar os bancos (só locais)
- [x] Banco de teste: `down -v`, `up` e `test:docker:migrate`. Isso também desfaz o `.down.sql` de RLS aplicado na Etapa 10.
- [x] `contapassosv2`: restaurar `backups/main-local.dump` pela T0.2 (`DROP DATABASE ... WITH (FORCE)`, `CREATE`, `pg_restore`), depois `npm run db:deploy`, `db:roles:ensure:local`, `db:verify-privileges`, `SELECT recalcular_contadores_tipo_inscricao(NULL);` e `db:verificar-tipos`.
- [x] Proibido: `migrate resolve`, `db push` e checksum editado à mão. Depende do Docker estar funcionando (reinício pelo Pedro).

### E.3 Lotes e cotas (backend)
- [x] `tipo-inscricao.ts`: `TIPOS_SEMPRE_OFERTADOS` (os 4) e `PrecosLote = Record<4 tipos, number> & { ECONOMICA?: number }`.
- [x] `lotes.service.ts`:
  - `precosLoteSchema` com a ECONOMICA opcional, mínimo 1;
  - `validarPrecos(precos, economicaLigada)`, com o botão lido sob a trava;
  - `gravarPrecos` só com as chaves informadas;
  - idempotência do `criarLote` comparando por tipo (undefined igual a undefined);
  - `obterLoteAtivo` e `apresentarLote` com preços parciais;
  - `listarLotes` devolve `economicaLigada`.
- [x] `cotas.service.ts`: 4 ou 5 entradas; ECONOMICA com o kit desligado dá 409 `ECONOMICA_DESLIGADA`; `cotasPadrao()` sem ECONOMICA.
- [x] `kits.routes.ts`: as respostas de kit, de `PUT /tipos` e de lotes incluem `economicaLigada`.

### E.4 Comando
- [x] Novo `BackEnd/src/modules/kits/economica.service.ts` (ligar e desligar a Econômica de um kit, D-E4) e a rota `PUT /:id/economica` com `adminMiddleware` + `strictOriginMiddleware`, no padrão de `PUT /:id/tipos`.

### E.5 Venda
- [x] `disponibilidade.service.ts` omite a ECONOMICA quando desligada.
- [x] `conferir-selecao.service.ts:97-99`: tipo ausente vira conflito `TIPO`.
- [x] `vinculo.service.ts:435`: preço `undefined` vira conflito `TIPO`.
- [x] `cota-tipo.service.ts:25`: condição do botão no `reservar`.
- [x] Troca de kit (`inscricoes.routes.ts:~1900`) para kit com a Econômica desligada é recusada.

### E.6 Verificador
- [x] `verificacoes.ts:40` e `:50-56`, conforme a Spec.

### E.7 Admin (frontend)
- [x] `lib/lotes-kit.ts`:
  - tipos parciais;
  - `validarPrecosForm(form, economicaLigada)`;
  - `validarCotasForm` e `cotasPadraoDeKitNovo` sem ECONOMICA;
  - `capacidadeDeVendaDasCotas(cotas, economicaLigada)`.
- [x] `VagasPorTipo`: oculta a linha ECONOMICA quando desligada.
- [x] `LotesKit`: campo ECONOMICA só quando ligada; na lista, o valor ou "-" (sem travessão).
- [x] `PrimeiroLoteKit`: sem campo ECONOMICA.
- [x] Novo `EconomicaKit.tsx`:
  - estado e `<button>` nativo;
  - ligar abre um formulário com a cota e o preço por lote não finalizado, pré-preenchido; lote ativo com venda Econômica aparece só para leitura;
  - 409 `LOTES_ALTERADOS` recarrega a lista;
  - desligar pede confirmação (`ConfirmDialog`);
  - o envio fica desabilitado enquanto pendente;
  - erros no campo com foco e `role=alert`;
  - classes estáticas, 360 px sem rolagem lateral.
- [x] `GerenciadorKits` é dono de `economicaLigada` e repassa a resposta para `VagasPorTipo` e `LotesKit`. Ajustar `KitsStep.tsx:53` e `editar/page.tsx`.

### E.8 Atleta (frontend)
- [x] `SelecaoStep.tsx:161`: iterar só os tipos presentes em `disponibilidade.tipos`. Hoje um tipo ausente aparece como "pausado" (`:38`).
- [x] O reducer limpa o tipo escolhido se ele sumir via SSE, com aviso.

### E.9 Relatório das meias (decisão de Pedro: só relatório)
- [x] Gerar `backups/etapa10/meias-preco-revisar.csv` no contapassosv2: lotes não finalizados com preço convertido de MEIA_IDOSO, MEIA_PCD ou SOLIDARIA ≥ INTEIRA, ou com `valor_meia = 0` na origem.
- [x] Atualizar `backups/etapa10/consultas-producao-preco-economica.sql`:
  - substituir a consulta A pela consulta dos kits que vendem Econômica com lote futuro sem preço (lista dos que vão começar desligados);
  - manter a B e a C;
  - acrescentar a consulta das meias.

### E.10 Testes e ensaio
- [x] **Conversão:** os casos de D-E3 e D-E2; nenhum preço ECONOMICA além dos `valor_economica` existentes; as 4 derivações iguais às de antes.
- [x] **Constraints:** ligar sem preço; apagar preço de lote aberto; lote finalizado sem preço passa.
- [x] **Comando:**
  - repetido;
  - `ECONOMICA_JA_LIGADA`;
  - `LOTES_ALTERADOS`;
  - lote ativo editável sem venda e imutável com venda;
  - desligar com reserva aberta e pagamento depois.
- [x] **Concorrência** (`Promise.all`, banco real): ligar × finalizar, ligar × criar lote, desligar × vínculo, ligar duplo.
- [x] **Capacidade** com a Econômica desligada; disponibilidade, conferência e vínculo; pagamento tardio.
- [x] **Verificador**, e testes de frontend (componentes e `lotes-kit.ts`).
- [x] **Suítes:**
  - backend: tsc, `npm test`, `test:docker:integration` (incluindo `kits-relatorio-cortesia`);
  - frontend: tsc, vitest, lint sem erro novo, build.
- [x] Refazer o ensaio da Etapa 10 e regerar os CSVs, trocando `precos_economica_por_lote.csv` pelo relatório da Econômica.
- [x] Roteiro manual no admin: ligar com preço, desligar, religar e ver o efeito na tela de inscrição.
