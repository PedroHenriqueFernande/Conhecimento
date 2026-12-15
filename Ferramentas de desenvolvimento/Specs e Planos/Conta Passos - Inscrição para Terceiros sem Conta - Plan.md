# Conta Passos: Inscrição para Terceiros sem Conta, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O dono do pedido inscreve uma pessoa sem conta preenchendo os dados dela. A inscrição fica com os dados na própria `Inscricao`, sem criar conta, e passa a aparecer na conta da pessoa quando ela tiver conta ATIVA com e-mail verificado, mesmo e-mail e mesmo CPF.

**Spec:** [[Conta Passos - Inscrição para Terceiros sem Conta - Spec]] (aprovada). Os IDs D1 a D8 e RN1 a RN13 citados abaixo são os dela.

**Architecture:** Fastify + Prisma (PostgreSQL com RLS) no `BackEnd/`, Next.js 16 + React 19 + Tailwind 4 no `frontEnd/`. A regra de vínculo inscrição→conta mora num único serviço (`BackEnd/src/services/participante-conta.service.ts`), chamado depois do commit da confirmação e em toda emissão de sessão (exceto refresh), completar CPF e troca de e-mail. A unicidade "um CPF por evento" passa a ser garantida por índice único parcial no banco. Os efeitos pós-confirmação (vínculo, notificação, WhatsApp, e-mails) passam a ter um único ponto: `BackEnd/src/services/pos-confirmacao-inscricao.service.ts`.

**Tech Stack:** TypeScript, Fastify, Prisma, Zod, Vitest (unitário e integração em Docker), React Testing Library com happy-dom, Tailwind 4.

---

## Regras deste projeto (prevalecem sobre a skill)

- Branch `contapassosv2`. **Nenhum passo de commit nem de staging.** Pedro não quer commits; ao fim de cada tarefa, apenas pare.
- Migrations só locais: `npm run db:deploy` (banco local) e `npm run test:docker:migrate` (banco de teste). **Nunca** rodar em produção, **nunca** `prisma db push`.
- O script de verificação de CPF duplicado (T1) roda **antes** da M1. Em produção, quem roda o script e aplica as migrations é o Pedro.
- Frontend: Tailwind só com classes estáticas (lookup maps, nunca string montada), sem overflow horizontal no mobile (`min-w-0`, `grid-cols-1` no mobile, `break-words` em textos longos), sem travessão (—) em textos de UI e de e-mail.
- Sem `any` novo. Logs sem dados pessoais (sem CPF, e-mail, nome, telefone): só IDs e códigos.
- Ignorar o "GSD Workflow Enforcement" do CLAUDE.md do projeto (abandonado).

## Ajustes de implementação em relação à Spec

Não mudam requisito de negócio; registram como a Spec é atendida.

1. **Prefixo das migrations.** `20261213100000` já está ocupado por `20261213100000_auditoria_cotas_kit` (trabalho não commitado no working tree). As migrations desta funcionalidade usam `20261214100000` (M1), `20261214101000` (M3) e `20261214102000` (M2), todas antes de `20261218100000_tipos_inscricao_contract` (gitignorada até a Fase 2) e independentes dela.
2. **`autorizacaoTerceiro` (RN12).** Entra no Zod como `z.boolean().optional()` e é conferida no serviço, porque erro de Zod vira o 400 genérico "Dados invalidos" sem `code` (`BackEnd/src/app.ts:443-449`). Assim a resposta é `400 AUTORIZACAO_TERCEIRO_OBRIGATORIA`.
3. **Formulário controlado.** O estado `participante` fica no `VinculoStep` (é ele que monta o corpo da requisição e foca o primeiro erro). `FormularioParticipante` é apresentacional. Trocar o destino zera o estado explicitamente (sem `key`).
4. **Estado de envio.** Mantém o booleano `enviando` e o padrão de erro único com foco que o `VinculoStep` já usa, em vez de introduzir uma união discriminada só para este formulário.
5. **Extração de `Campo`.** `Campo`, `CLASSE_CAMPO` e `BORDA_CAMPO` saem do `VinculoStep` para `_components/CampoFormulario.tsx`, porque passam a ter dois usuários.
6. **Fragmento SQL único da regra D2.** A busca de candidatas e o `UPDATE` usam o mesmo `Prisma.sql` da regra, para permitir registrar o conflito sem duplicar a regra.
7. **Rotas além das citadas na Spec que criam inscrição** (`cortesia.routes.ts:702`, transferência em `inscricoes.routes.ts:1116-1400`) passam a mapear a violação do índice novo para `409 INSCRICAO_EVENTO_DUPLICADA` em vez de 500. **Identificação da violação:** no Prisma 5.22 (engine nativo, sem driver adapter), o P2002 de um índice que não está no schema chega com `meta.target: null` ("Unique constraint failed on the (not available)"), sem o nome do índice. A causa é confirmada pelo estado: o Postgres só acusa 23505 depois do commit da transação concorrente, então a inscrição conflitante está visível. A função `confirmarViolacaoCpfUnicoNoEvento` consulta se há inscrição ativa com aquele `(evento, CPF)`. No vínculo, todo P2002 é primeiro testado como repetição idempotente (o índice `inscricoes_pedido_vinculo_idem_key` também é criado por SQL bruto e chega sem `target`). *(Lacuna apontada pelo Revisor na E1 e decidida pelo Arquiteto em 10/12/2026.)*
8. **WhatsApp (D6).** A checagem `usuarioId` nulo em `agendarMensagemInscricaoConfirmada` vale para toda inscrição sem conta, inclusive as criadas pelo admin e pelo PDV. Hoje essas mensagens já dependem de consentimento ligado à conta; registrar no resumo final. **Decisão do Pedro (09/12/2026):** a regra fica implementada em todos os fluxos, mas o WhatsApp não está em uso hoje e o envio da confirmação fica **desligado**. O desligamento é operacional, pelo mecanismo que já existe (template `INSCRICAO_CONFIRMADA` inativo no admin do WhatsApp, que faz `agendarMensagemWhatsapp` retornar `template_inativo` sem criar linha), e não por código: nenhuma tarefa deste Plan remove ou comenta chamadas de `agendarMensagemInscricaoConfirmada`.

## Comandos

Backend (rodar dentro de `BackEnd/`):

```bash
# unitário, um arquivo
npx vitest run src/caminho/arquivo.test.ts
# unitário, tudo
npm test
# typecheck (não há lint configurado no BackEnd)
npx prisma generate && npx tsc --noEmit
# integração (Docker): subir, migrar o banco de teste, rodar um arquivo, rodar tudo, desligar
npm run test:docker:up
npm run test:docker:migrate
docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/caminho/arquivo.integration.test.ts
npm run test:docker:integration
npm run test:docker:down
# banco local
npm run local:up
npm run db:verificar-cpf-evento   # novo (T1), somente leitura
npm run db:deploy
npm run db:verify-privileges
```

No restante do Plan, `INT <arquivo>` abrevia o comando de integração de um arquivo acima.

Frontend (rodar dentro de `frontEnd/`):

```bash
npx vitest run src/caminho/arquivo.test.tsx
npm test
npm run lint
npx tsc --noEmit
```

## Estrutura de arquivos

**Criar (BackEnd)**
- `src/scripts/inscricoes/cpf-por-evento.verificacoes.ts`: coleta conflitos de CPF por evento (somente leitura).
- `src/scripts/inscricoes/verificar-cpf-por-evento.ts`: CLI que imprime os conflitos e sai com código 1 se houver.
- `src/scripts/inscricoes/__tests__/cpf-por-evento.integration.test.ts`
- `prisma/migrations/20261214100000_inscricao_cpf_unico_por_evento/migration.sql` (M1)
- `prisma/migrations/20261214101000_inscricao_autorizacao_terceiro/migration.sql` (M3)
- `prisma/migrations/20261214102000_email_job_pedido_resumo/migration.sql` (M2)
- `src/modules/inscricoes/__tests__/cpf-unico-evento.integration.test.ts`
- `src/services/participante-conta.service.ts`: regra única de vínculo (D2, D3, RN7, RN8).
- `src/services/__tests__/participante-conta.service.test.ts` e `src/services/__tests__/participante-conta.integration.test.ts`
- `src/services/pos-confirmacao-inscricao.service.ts`: efeitos pós-commit da confirmação (vínculo, notificação, WhatsApp, e-mail do participante, resumo do dono).
- `src/services/__tests__/confirmacao-terceiro-sem-conta.integration.test.ts`
- `src/services/__tests__/email-inscricao-terceiro.test.ts`
- `src/modules/auth/__tests__/session-reivindicacao.test.ts` e `src/modules/auth/__tests__/reivindicacao-login.integration.test.ts`
- `src/modules/inscricoes/__tests__/terceiro-sem-conta-acesso.integration.test.ts`
- `src/modules/whatsapp/__tests__/agendar-confirmada-sem-conta.test.ts`
- `src/utils/__tests__/cpf-mascara.test.ts`

**Modificar (BackEnd)**
- `package.json`: scripts `db:verificar-cpf-evento` e `db:verificar-cpf-evento:production`.
- `prisma/schema.prisma`: `Inscricao.autorizacaoTerceiroEm`, `EmailJobType.PEDIDO_CONFIRMADO_RESUMO`.
- `src/services/inscricao-duplicidade.service.ts`: identidade por CPF (sem e-mail), reconciliação por CPF, `confirmarViolacaoCpfUnicoNoEvento`.
- `src/services/unpaid-finalization.service.ts`: filtro `cpf` em `finalizarPedidosNaoPagosVencidos`.
- `src/modules/tipos-inscricao/selecao.schemas.ts`: `participanteOutroSchema`.
- `src/modules/tipos-inscricao/vinculo.service.ts`: `resolverBeneficiarioOutro` reescrito, sem pré-vínculo, gravação de `autorizacaoTerceiroEm`, mapeamento do índice.
- `src/utils/endereco.ts`: `UFS_BRASIL`. `src/utils/cpf.ts` (ou o módulo de CPF existente): `mascararCpf`.
- `src/services/participant-identity.service.ts`: fim da conta-sombra.
- `src/services/payment-confirmation.service.ts`, `src/services/checkout-cortesia.service.ts`: `usuarioId` nulo e pós-commit via serviço novo.
- `src/services/email.service.ts`, `src/workers/email.worker.ts`, `scripts/preview-emails.ts`: textos e e-mail de resumo.
- `src/services/registration-lifecycle-email.service.ts`: remover `criarJobInscricaoPreVinculada`.
- `src/modules/whatsapp/whatsapp.service.ts`: não agenda sem conta.
- `src/modules/auth/session.service.ts`, `auth.routes.ts`, `identity-policy.service.ts`, `email-change.service.ts`: reivindicação.
- `src/services/cortesia-manual.service.ts`: remover `vincularCortesiasManuaisAoUsuario` (as listas fixas ficam).
- `src/modules/inscricoes/inscricoes.routes.ts`, `src/modules/inscricoes/cortesia.routes.ts`: `/minhas`, acesso, mapeamento P2002.
- Testes e fixtures existentes listados em cada tarefa.

**Criar (frontEnd)**
- `src/app/eventos/[slug]/inscricao/_components/CampoFormulario.tsx`
- `src/app/eventos/[slug]/inscricao/_components/FormularioParticipante.tsx`
- `src/app/eventos/[slug]/inscricao/_components/__tests__/FormularioParticipante.test.tsx`
- `src/app/eventos/[slug]/inscricao/_components/__tests__/VinculoStep.test.tsx`
- `src/app/atleta/inscricoes/regrasInscricao.ts` e `src/app/atleta/inscricoes/__tests__/regrasInscricao.test.ts`

**Modificar (frontEnd)**
- `src/app/eventos/[slug]/inscricao/_components/vinculoRegras.ts` (+ teste existente)
- `src/app/eventos/[slug]/inscricao/_components/VinculoStep.tsx`
- `src/app/atleta/inscricoes/page.tsx`

## Etapas sugeridas para a execução

| Etapa | Tarefas | Esforço sugerido |
|---|---|---|
| E1. Banco | T1 a T4 | medium |
| E2. Unicidade por CPF e reserva OUTRO | T5, T6 | high |
| E3. Vínculo, confirmação e e-mails | T7 a T10 | high |
| E4. Login e conta | T11 | high |
| E5. Lista e acesso | T12 | medium |
| E6. Frontend | T13 a T16 | medium |
| E7. Verificação final | T17 | medium |

Ordem obrigatória: E1 antes de tudo (os testes de integração dependem das migrations); T7 antes de T10 e T11; T6 antes de T15 (contrato da API).

---
## E1. Banco

Fixtures reutilizadas em todo o Plan (assinaturas reais):
- `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.fixtures.ts`: `db`, `criarUsuario(tipo)`, `criarEvento(criadoPorId)`, `criarPedido({ eventoId, compradorId })` (retorna o id), `criarInscricao({ pedidoId, evento, usuarioId, cpf?, usuarioPreVinculadoId?, status?, kitId?, loteKitId?, reservaExpiraEm? })` (retorna o id), `criarPagamentoDoPedido`, `chamar(method, url, { usuario, payload })`, `limparFixtures()`.
- `BackEnd/src/modules/tipos-inscricao/__tests__/vinculo.fixtures.ts`: `cpfValido()`, `nascimentoComIdade(anos)`, `criarAtleta(nascimento)`, `outroPorCpf`, `cenarioKit`, `payloadVinculo`, `termoDoTipo`.
- Padrão das suítes de integração: `const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip`.

Helper local usado nos testes desta etapa:
```ts
async function cenarioBasico() {
  const dono = await criarUsuario('ATLETA');
  const evento = await criarEvento(dono.id);
  const pedidoId = await criarPedido({ eventoId: evento.id, compradorId: dono.id });
  return { dono, evento, pedidoId };
}
```

### Task 1: Script de verificação de CPF duplicado por evento

**Files:**
- Create: `BackEnd/src/scripts/inscricoes/cpf-por-evento.verificacoes.ts`
- Create: `BackEnd/src/scripts/inscricoes/verificar-cpf-por-evento.ts`
- Create: `BackEnd/src/scripts/inscricoes/__tests__/cpf-por-evento.integration.test.ts`
- Modify: `BackEnd/package.json` (scripts)

Padrão seguido: `src/scripts/tipos-inscricao/verificacoes.ts` + `verificar-conversao.ts` (somente leitura, `process.exitCode = 1` quando há divergência, `disconnectDatabase` no `finally`).

- [ ] **Step 1: Escrever o teste que falha**

Depois da M1 o banco de teste não aceita duplicata exata, então o teste cobre o que o índice não impede: CPF com máscara (duplicado normalizado) e CPF fora do formato.

```ts
const mascarar = (c: string) => `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`;

suite('coletarConflitosCpfPorEvento', () => {
  afterAll(limparFixtures);

  it('aponta duplicado normalizado e CPF fora do formato só entre status ativos do evento filtrado', async () => {
    const { evento, pedidoId } = await cenarioBasico();
    const cpf = cpfValido();
    await criarInscricao({ pedidoId, evento, usuarioId: null, cpf, status: 'CONFIRMADA' });
    const mascaradoId = await criarInscricao({ pedidoId, evento, usuarioId: null, cpf: mascarar(cpf), status: 'RESERVADA' });
    await criarInscricao({ pedidoId, evento, usuarioId: null, cpf: `${mascarar(cpf)} `, status: 'CANCELADA' });

    const conflitos = await coletarConflitosCpfPorEvento(db, [evento.id]);

    expect(conflitos).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: 'DUPLICADO_NORMALIZADO', eventoId: evento.id, total: 2 }),
      expect.objectContaining({ tipo: 'CPF_FORA_DO_FORMATO', eventoId: evento.id, inscricaoIds: [mascaradoId] }),
    ]));
    expect(conflitos).toHaveLength(2);
  });

  it('não aponta nada num evento limpo', async () => {
    const { evento } = await cenarioBasico();
    expect(await coletarConflitosCpfPorEvento(db, [evento.id])).toEqual([]);
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

`INT src/scripts/inscricoes/__tests__/cpf-por-evento.integration.test.ts` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar a coleta**

```ts
import { Prisma } from '@prisma/client';

export type TipoConflitoCpf = 'DUPLICADO_EXATO' | 'DUPLICADO_NORMALIZADO' | 'CPF_FORA_DO_FORMATO';
export type ConflitoCpfPorEvento = { tipo: TipoConflitoCpf; eventoId: string; total: number; inscricaoIds: string[] };

type DbRaw = { $queryRaw<T>(query: Prisma.Sql): Promise<T> };
type Linha = { evento_id: string; ids: string[] };
const ATIVOS = Prisma.sql`('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA')`;

/** Somente leitura. Mesmo conjunto de status do índice `inscricoes_evento_cpf_ativas_idx` (M1). */
export async function coletarConflitosCpfPorEvento(db: DbRaw, eventoIds?: string[]): Promise<ConflitoCpfPorEvento[]> {
  const filtro = eventoIds?.length ? Prisma.sql`AND evento_id IN (${Prisma.join(eventoIds)})` : Prisma.empty;
  const exatos = await db.$queryRaw<Linha[]>(Prisma.sql`
    SELECT evento_id, array_agg(id ORDER BY criado_em) AS ids FROM inscricoes
    WHERE status::text IN ${ATIVOS} ${filtro}
    GROUP BY evento_id, cpf HAVING COUNT(*) > 1`);
  const normalizados = await db.$queryRaw<Linha[]>(Prisma.sql`
    SELECT evento_id, array_agg(id ORDER BY criado_em) AS ids FROM inscricoes
    WHERE status::text IN ${ATIVOS} ${filtro}
    GROUP BY evento_id, regexp_replace(cpf, '[^0-9]', '', 'g')
    HAVING COUNT(*) > 1 AND COUNT(DISTINCT cpf) > 1`);
  const foraDoFormato = await db.$queryRaw<Linha[]>(Prisma.sql`
    SELECT evento_id, array_agg(id ORDER BY criado_em) AS ids FROM inscricoes
    WHERE status::text IN ${ATIVOS} ${filtro} AND cpf !~ '^[0-9]{11}$'
    GROUP BY evento_id`);
  const montar = (tipo: TipoConflitoCpf) => (l: Linha): ConflitoCpfPorEvento =>
    ({ tipo, eventoId: l.evento_id, total: l.ids.length, inscricaoIds: l.ids });
  return [
    ...exatos.map(montar('DUPLICADO_EXATO')),
    ...normalizados.map(montar('DUPLICADO_NORMALIZADO')),
    ...foraDoFormato.map(montar('CPF_FORA_DO_FORMATO')),
  ];
}
```
Não usar `\D` no template literal (o escape some); use `[^0-9]`.

- [ ] **Step 4: Implementar a CLI e os scripts npm**

`verificar-cpf-por-evento.ts`: `import 'dotenv/config'`, `dbPrimary()`, `coletarConflitosCpfPorEvento(db)`, `console.table` com `tipo`, `eventoId`, `total` e `inscricaoIds` (só IDs, nunca CPF), `process.exitCode = 1` se houver conflito, senão `console.log('[verificar-cpf-por-evento] OK')`; `.catch` com `exitCode = 1` e `.finally(disconnectDatabase)`.

`package.json`:
```json
"db:verificar-cpf-evento": "node scripts/assert-local-database.mjs && tsx src/scripts/inscricoes/verificar-cpf-por-evento.ts",
"db:verificar-cpf-evento:production": "node scripts/assert-production-database.mjs && tsx src/scripts/inscricoes/verificar-cpf-por-evento.ts",
```
O `:production` é para o Pedro; os agentes não o executam.

- [ ] **Step 5: Rodar e confirmar que passa**

`INT src/scripts/inscricoes/__tests__/cpf-por-evento.integration.test.ts` → PASS.

- [ ] **Step 6: Rodar no banco local, antes da M1**

`npm run local:up` e `npm run db:verificar-cpf-evento`. Se sair com código 1, **pare a etapa** e reporte a tabela à sessão principal (decisão do Pedro). Não corrija dados.

### Task 2: M1, índice único parcial `(evento_id, cpf)`

**Files:**
- Create: `BackEnd/prisma/migrations/20261214100000_inscricao_cpf_unico_por_evento/migration.sql`
- Create: `BackEnd/src/modules/inscricoes/__tests__/cpf-unico-evento.integration.test.ts`

- [ ] **Step 1: Escrever o teste que falha**

```ts
suite('índice inscricoes_evento_cpf_ativas_idx', () => {
  afterAll(limparFixtures);

  it('recusa a segunda inscrição ativa com o mesmo CPF no evento', async () => {
    const { evento, pedidoId } = await cenarioBasico();
    const cpf = cpfValido();
    await criarInscricao({ pedidoId, evento, usuarioId: null, cpf, status: 'RESERVADA' });
    const erro = await criarInscricao({ pedidoId, evento, usuarioId: null, cpf, status: 'CONFIRMADA' }).catch((e: unknown) => e);
    expect(erro).toMatchObject({ code: 'P2002' });
  });

  it('libera o CPF quando a anterior deixa de ser ativa e não bloqueia outro evento', async () => {
    const { evento, pedidoId } = await cenarioBasico();
    const cpf = cpfValido();
    const primeiraId = await criarInscricao({ pedidoId, evento, usuarioId: null, cpf, status: 'RESERVADA' });
    await db.inscricao.update({ where: { id: primeiraId }, data: { status: 'CANCELADA' } });
    await expect(criarInscricao({ pedidoId, evento, usuarioId: null, cpf, status: 'RESERVADA' })).resolves.toBeTruthy();
    const outro = await cenarioBasico();
    await expect(criarInscricao({ pedidoId: outro.pedidoId, evento: outro.evento, usuarioId: null, cpf, status: 'RESERVADA' })).resolves.toBeTruthy();
  });
});
```
A confirmação com `confirmarViolacaoCpfUnicoNoEvento` e a caracterização do erro real entram em T5, quando a função existir.

- [ ] **Step 2: Rodar e confirmar a falha**

`INT src/modules/inscricoes/__tests__/cpf-unico-evento.integration.test.ts` → FAIL no primeiro teste.

- [ ] **Step 3: Escrever a migration**

```sql
-- Um CPF por evento entre as inscrições ativas (Spec D5/RN6). Falha cedo se houver duplicata;
-- antes, rode o script verificar-cpf-por-evento (local) ou o equivalente de produção (Pedro).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "inscricoes"
    WHERE "status"::text IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA')
    GROUP BY "evento_id", "cpf" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Ha inscricoes ativas com o mesmo CPF no mesmo evento. Rode o script verificar-cpf-por-evento.';
  END IF;
END $$;

CREATE UNIQUE INDEX "inscricoes_evento_cpf_ativas_idx"
  ON "inscricoes" ("evento_id", "cpf")
  WHERE "status" IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA');
```
Copie do índice existente `inscricoes_evento_usuario_ativas_idx` (`20260505010000_finance_status_inventory_consistency/migration.sql:12`) a forma exata do `WHERE` com o enum. Não declare o índice no `schema.prisma` (parcial; o existente também não está lá).

- [ ] **Step 4: Aplicar localmente e no banco de teste**

`npm run db:deploy`, `npm run test:docker:migrate`.

- [ ] **Step 5: Rodar e confirmar que passa**

`INT src/modules/inscricoes/__tests__/cpf-unico-evento.integration.test.ts` → PASS.

### Task 3: M3, coluna `autorizacao_terceiro_em`

**Files:**
- Create: `BackEnd/prisma/migrations/20261214101000_inscricao_autorizacao_terceiro/migration.sql`
- Modify: `BackEnd/prisma/schema.prisma` (model `Inscricao`, ao lado de `termoMeiaAceitoEm`)

- [ ] **Step 1: Migration e schema**

```sql
-- Aceite do dono de que tem autorização para informar os dados do participante (Spec RN12). Nulo no fluxo "Eu".
ALTER TABLE "inscricoes" ADD COLUMN "autorizacao_terceiro_em" TIMESTAMP(3);
```
```prisma
  autorizacaoTerceiroEm  DateTime?                @map("autorizacao_terceiro_em")
```

- [ ] **Step 2: Aplicar e conferir privilégios**

`npm run db:deploy`, `npm run db:verify-privileges` (grants por tabela e políticas `FOR ALL` já cobrem a coluna; o comando deve sair limpo), `npm run test:docker:migrate`, `npx prisma generate && npx tsc --noEmit`. O comportamento da coluna é testado em T6.

### Task 4: M2, valor `PEDIDO_CONFIRMADO_RESUMO` em `EmailJobType`

**Files:**
- Create: `BackEnd/prisma/migrations/20261214102000_email_job_pedido_resumo/migration.sql`
- Modify: `BackEnd/prisma/schema.prisma` (`enum EmailJobType`)

- [ ] **Step 1: Migration e schema**

```sql
-- Migration própria: o valor novo do enum não pode ser usado na mesma transação em que é criado.
ALTER TYPE "EmailJobType" ADD VALUE IF NOT EXISTS 'PEDIDO_CONFIRMADO_RESUMO';
```
Adicionar `PEDIDO_CONFIRMADO_RESUMO` ao final do `enum EmailJobType`.

- [ ] **Step 2: Aplicar e checar tipos**

`npm run db:deploy`, `npm run test:docker:migrate`, `npx prisma generate && npx tsc --noEmit`. O uso é testado em T10.

---
## E2. Unicidade por CPF e reserva OUTRO

### Task 5: Duplicidade por CPF (sem e-mail) e identificação da violação do índice

**Files:**
- Modify: `BackEnd/src/services/inscricao-duplicidade.service.ts` (linhas 25-37, 69-126)
- Modify: `BackEnd/src/services/unpaid-finalization.service.ts` (`finalizarPedidosNaoPagosVencidos`, ~1085)
- Modify: `BackEnd/src/services/__tests__/inscricao-duplicidade.service.test.ts`
- Modify: `BackEnd/src/modules/inscricoes/__tests__/cpf-unico-evento.integration.test.ts`
- Modify (callers): `BackEnd/src/modules/inscricoes/inscricoes.routes.ts` (:1249 transferência, :2280 admin-create, :2857 PDV, try/catch da transferência 1121/~1398), `BackEnd/src/modules/inscricoes/cortesia.routes.ts` (create :702, catch ~816), `BackEnd/src/modules/tipos-inscricao/vinculo.service.ts` (:273 e :425; o catch muda em T6)

Por quê: com D5 o e-mail pode se repetir no evento (RN6 é por CPF). A reserva vencida de **outro** dono com o mesmo CPF precisa ser finalizada antes de acusar duplicidade. Qualquer rota que cria ou transfere inscrição pode agora receber P2002 do índice novo.

**Como identificar a violação da M1.** No Prisma 5.22 (engine nativo, sem driver adapter), o P2002 de índice fora do schema chega com `meta: { modelName: 'Inscricao', target: null }`, sem o nome do índice (verificado contra o banco de teste com a M1). Não dá para distinguir pelo erro. A causa é confirmada pelo estado: o Postgres só levanta 23505 depois que a transação concorrente faz commit (se ela abortar, o insert passa), então a inscrição conflitante já está visível quando o catch roda. Se `target` vier preenchido (versão futura do Prisma), ele é respeitado sem consulta.

- [ ] **Step 1: Testes unitários que falham** (`inscricao-duplicidade.service.test.ts`)

```ts
it('consulta só por CPF (e usuário, quando houver), nunca por e-mail', async () => {
  const findFirst = vi.fn().mockResolvedValue(null);
  await consultarInscricaoAtivaPorIdentidadeNoEvento({ inscricao: { findFirst } }, { eventoId: 'e1', cpf: '52998224725', usuarioId: 'u1' });
  const where = findFirst.mock.calls[0][0].where;
  expect(where.OR).toEqual([{ cpf: '52998224725' }, { usuarioId: 'u1' }]);
  expect(JSON.stringify(where)).not.toContain('email');
});

it('reconcilia pedidos vencidos pelo CPF, além dos usuários', async () => {
  await buscarInscricaoAtivaPorIdentidadeNoEvento({ inscricao: { findFirst: vi.fn().mockResolvedValue(null) } }, { eventoId: 'e1', cpf: '52998224725' });
  expect(finalizarPedidosNaoPagosVencidos).toHaveBeenCalledWith({ eventoId: 'e1', cpf: '52998224725', limit: 10 });
});

describe('confirmarViolacaoCpfUnicoNoEvento', () => {
  const p2002 = (target: unknown) => new Prisma.PrismaClientKnownRequestError(
    'Unique constraint failed on the (not available)',
    { code: 'P2002', clientVersion: '5.22.0', meta: { modelName: 'Inscricao', target } },
  );
  const alvo = { eventoId: 'e1', cpf: '52998224725', exceto: 'i9' };

  it('target nulo (formato real do Prisma 5 para o índice parcial) e inscrição ativa com o CPF: confirma', async () => {
    const findFirst = vi.fn().mockResolvedValue({ id: 'i1' });
    expect(await confirmarViolacaoCpfUnicoNoEvento({ inscricao: { findFirst } }, p2002(null), alvo)).toBe(true);
    expect(findFirst).toHaveBeenCalledWith({
      where: { eventoId: 'e1', cpf: '52998224725', status: { in: [...STATUS_INSCRICAO_BLOQUEIA_NOVA] }, id: { not: 'i9' } },
      select: { id: true },
    });
  });

  it('target nulo sem inscrição ativa com o CPF (ex.: chave de idempotência): não confirma', async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    expect(await confirmarViolacaoCpfUnicoNoEvento({ inscricao: { findFirst } }, p2002(null), alvo)).toBe(false);
  });

  it.each([
    ['inscricoes_evento_cpf_ativas_idx', true],
    [['evento_id', 'cpf'], true],
    [['pedido_id', 'vinculo_idempotency_key'], false],
    ['inscricoes_evento_usuario_ativas_idx', false],
  ])('target %j preenchido decide sem consultar o banco: %s', async (target, esperado) => {
    const findFirst = vi.fn();
    expect(await confirmarViolacaoCpfUnicoNoEvento({ inscricao: { findFirst } }, p2002(target), alvo)).toBe(esperado);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it.each([
    new Prisma.PrismaClientKnownRequestError('x', { code: 'P2025', clientVersion: '5.22.0' }),
    new Error('qualquer'),
  ])('erro que não é P2002 não confirma e não consulta', async (erro) => {
    const findFirst = vi.fn();
    expect(await confirmarViolacaoCpfUnicoNoEvento({ inscricao: { findFirst } }, erro, alvo)).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
  });
});
```
Ajuste os testes existentes do arquivo que montam `IdentidadeInscricao` com `email` (remover o campo). Inclua o mock de `finalizarPedidosNaoPagosVencidos` se ainda não existir (`vi.mock('../unpaid-finalization.service.js')`).

- [ ] **Step 2: Rodar e confirmar a falha**

`npx vitest run src/services/__tests__/inscricao-duplicidade.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

`inscricao-duplicidade.service.ts`:
```ts
type IdentidadeInscricao = {
  eventoId: string;
  cpf: string;
  usuarioId?: string | null;
  usuarioPreVinculadoId?: string | null;
};

async function reconciliarPedidosVencidosDaIdentidade(params: {
  eventoId: string; cpf?: string; usuarioIds: Array<string | null | undefined>;
}): Promise<void> {
  if (params.cpf) await finalizarPedidosNaoPagosVencidos({ eventoId: params.eventoId, cpf: params.cpf, limit: 10 });
  // ... laço atual por usuarioId, sem mudança
}
```
`buscarInscricaoAtivaPorIdentidadeNoEvento` repassa `cpf: params.cpf`. Em `consultarInscricaoAtivaPorIdentidadeNoEvento`, o `or` começa só com `{ cpf: params.cpf }` (remover a linha do e-mail).

```ts
type DbConsultaCpfAtivo = {
  inscricao: { findFirst(args: { where: Prisma.InscricaoWhereInput; select: { id: true } }): PromiseLike<{ id: string } | null> };
};

/**
 * P2002 do índice `inscricoes_evento_cpf_ativas_idx` (M1). No Prisma 5.22 o índice parcial, fora do schema, chega com
 * `meta.target: null`: a causa é confirmada pelo estado. O Postgres só acusa 23505 depois do commit da transação
 * concorrente, então a inscrição conflitante já está visível aqui. Chamar só depois do rollback da transação que falhou.
 */
export async function confirmarViolacaoCpfUnicoNoEvento(
  db: DbConsultaCpfAtivo,
  erro: unknown,
  alvo: { eventoId: string; cpf: string; exceto?: string },
): Promise<boolean> {
  if (!(erro instanceof Prisma.PrismaClientKnownRequestError) || erro.code !== 'P2002') return false;
  const target = erro.meta?.target;
  if (target != null) {
    const texto = JSON.stringify(target);
    return texto.includes('inscricoes_evento_cpf_ativas_idx') || (texto.includes('"evento_id"') && texto.includes('"cpf"'));
  }
  const ativa = await db.inscricao.findFirst({
    where: {
      eventoId: alvo.eventoId,
      cpf: alvo.cpf,
      status: { in: [...STATUS_INSCRICAO_BLOQUEIA_NOVA] },
      ...(alvo.exceto ? { id: { not: alvo.exceto } } : {}),
    },
    select: { id: true },
  });
  return ativa !== null;
}
```
(Trocar `import type { Prisma }` por `import { Prisma }`.)

`unpaid-finalization.service.ts`: `finalizarPedidosNaoPagosVencidos(params?: { eventoId?: string; usuarioId?: string; cpf?: string; limit?: number })`, com o filtro adicional
```ts
...(params?.cpf ? { inscricoes: { some: { cpf: params.cpf } } } : {}),
```
O serviço de duplicidade nunca passa `usuarioId` e `cpf` juntos. Se forem passados, os dois se aplicam (AND), o que é seguro.

Callers:
- Remover a propriedade `email` das chamadas em `inscricoes.routes.ts:1249`, `:2280`, `:2857` e `vinculo.service.ts:273`, `:425` (o compilador aponta todas).
- **Transferência** (`inscricoes.routes.ts`): `cpfDestino` é declarado dentro do `try` (1201) e não existe no catch (~1398). Antes do `try` (1121), declare `let alvoCpfUnico: { eventoId: string; cpf: string; exceto: string } | null = null;` e, logo depois de calcular `cpfDestino`, faça `alvoCpfUnico = { eventoId: inscricao.eventoId, cpf: cpfDestino, exceto: inscricao.id };`. No catch, antes do 500:
  ```ts
  if (alvoCpfUnico && await confirmarViolacaoCpfUnicoNoEvento(prisma, error, alvoCpfUnico)) {
    return reply.status(409).send(payloadInscricaoEventoDuplicada());
  }
  ```
- **Cortesia** (`cortesia.routes.ts`): mesmo padrão. Declare `alvoCpfUnico` antes do `try` do handler e atribua imediatamente antes do `tx.inscricao.create` (702): `{ eventoId: <id do evento do código, o mesmo usado no create>, cpf: usuario.cpf! }`. No catch (~816), antes do log e do 500, faça a mesma checagem. Use o client que o handler já usa fora da transação (`primary` ou `prisma`).
- **Admin-create** (`:2464`), **PDV** (`:3067`) e `selecao.routes.ts:58` já convertem qualquer P2002 em 409 `INSCRICAO_EVENTO_DUPLICADA`; não mudar.
- O catch do `vinculo.service` muda em T6.

- [ ] **Step 4: Completar o teste de integração de T2** (`cpf-unico-evento.integration.test.ts`)

No primeiro teste, depois de capturar `erro`:
```ts
// Caracterização do Prisma 5.22: o índice parcial, fora do schema, chega sem alvo. Se falhar após atualizar o Prisma,
// revise o ramo de `meta.target` de confirmarViolacaoCpfUnicoNoEvento.
expect(erro).toMatchObject({ code: 'P2002', meta: { target: null } });
expect(await confirmarViolacaoCpfUnicoNoEvento(db, erro, { eventoId: evento.id, cpf })).toBe(true);
```
Novo teste no mesmo arquivo (não confundir com o índice de idempotência):
```ts
it('P2002 da chave de idempotência do pedido não é confundido com CPF repetido', async () => {
  const { evento, pedidoId } = await cenarioBasico();
  const a = await criarInscricao({ pedidoId, evento, usuarioId: null, cpf: cpfValido(), status: 'RESERVADA' });
  const b = await criarInscricao({ pedidoId, evento, usuarioId: null, cpf: cpfValido(), status: 'RESERVADA' });
  await db.inscricao.update({ where: { id: a }, data: { vinculoIdempotencyKey: 'chave-repetida' } });
  const erro = await db.inscricao.update({ where: { id: b }, data: { vinculoIdempotencyKey: 'chave-repetida' } }).catch((e: unknown) => e);
  expect(erro).toMatchObject({ code: 'P2002' });
  const cpfB = (await db.inscricao.findUniqueOrThrow({ where: { id: b } })).cpf;
  expect(await confirmarViolacaoCpfUnicoNoEvento(db, erro, { eventoId: evento.id, cpf: cpfB, exceto: b })).toBe(false);
});
```

- [ ] **Step 5: Rodar e confirmar que passa**

`npx vitest run src/services/__tests__/inscricao-duplicidade.service.test.ts` → PASS.
`INT src/modules/inscricoes/__tests__/cpf-unico-evento.integration.test.ts` → PASS.
`npx tsc --noEmit` → sem erros.

**Riscos aceitos (Arquiteto):** se a inscrição concorrente for cancelada entre o rollback e a consulta, a confirmação dá falso e o erro é relançado (no vínculo vira 409 genérico pelo `selecao.routes`; na transferência e na cortesia, 500). Janela muito pequena; um reenvio resolve. Transferência e cortesia não têm teste de corrida, porque a pré-checagem já devolve 409 no caminho normal; o ramo do catch fica coberto pelo unitário da função e pelas integrações acima.

### Task 6: Reserva OUTRO com dados completos, sem conta e sem oráculo

**Files:**
- Modify: `BackEnd/src/modules/tipos-inscricao/selecao.schemas.ts` (26-29)
- Modify: `BackEnd/src/modules/tipos-inscricao/vinculo.service.ts` (`resolverBeneficiarioOutro` 189-235, `montarInscricao` 324-376, transação 400-478, catch 479-487, `EfeitosPosCommit` 384, `executarEfeitosPosCommit` 511-520)
- Modify: `BackEnd/src/utils/endereco.ts` (`UFS_BRASIL`)
- Modify: `BackEnd/src/services/registration-lifecycle-email.service.ts` (remover `criarJobInscricaoPreVinculada`) e o teste dela
- Modify: `BackEnd/src/modules/tipos-inscricao/__tests__/vinculo.fixtures.ts`
- Modify: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.fixtures.ts` (`criarInscricao` aceita `email?`)
- Modify: `BackEnd/src/modules/tipos-inscricao/__tests__/vincular.integration.test.ts` (testes OUTRO em ~78, 295, 300, 402-419, 570-602)
- Modify: `BackEnd/src/modules/pedidos/__tests__/inscricao-economica.integration.test.ts` (:62, :216-217), `BackEnd/src/modules/kits/__tests__/economica-liga-desliga.integration.test.ts` (:283), `BackEnd/src/modules/pedidos/__tests__/pedido-itens-kit.integration.test.ts` (:88, :106)

Contrato novo do ramo OUTRO em `POST /api/pedidos/vincular` (RN1, RN3, RN4, RN12):

```ts
export const participanteOutroSchema = z.object({
  destino: z.literal('OUTRO'),
  nome: z.string().trim().min(3, 'Nome deve ter pelo menos 3 caracteres').max(120),
  cpf: z.string().length(11, 'CPF deve ter 11 dígitos'),
  email: z.string().trim().max(254).email('Email inválido').transform(normalizeEmail),
  telefone: z.string().min(10, 'Telefone inválido').max(20),
  dataNascimento: dataNascimentoSchema,
  sexo: sexoPerfilSchema,
  cidade: z.string().trim().min(2).max(80),
  estado: z.string().trim().length(2).transform((uf) => uf.toUpperCase()).refine((uf) => UFS_BRASIL.includes(uf), 'UF inválida'),
  /** Conferida no serviço para responder AUTORIZACAO_TERCEIRO_OBRIGATORIA (erro de Zod não tem `code`). */
  autorizacaoTerceiro: z.boolean().optional(),
});

export const beneficiarioVinculoSchema = z.discriminatedUnion('destino', [
  beneficiarioSchema.extend({ destino: z.literal('EU') }),
  participanteOutroSchema,
]);
```
Atualize o comentário JSDoc acima de `beneficiarioVinculoSchema` (hoje diz que terceiro sem cadastro não é inscrito).

Ordem das checagens em `resolverBeneficiarioOutro` (a primeira que falhar responde):

| # | Checagem | Resposta |
|---|---|---|
| 1 | `autorizacaoTerceiro !== true` | 400 `AUTORIZACAO_TERCEIRO_OBRIGATORIA` |
| 2 | `isValidCpf` | 400 `CPF_INVALIDO` |
| 3 | `isCpfBanned` | 403 `CPF_BLOQUEADO` |
| 4 | CPF igual ao do perfil do dono | 400 `USE_PARA_MIM` |
| 5 | `emailValidationErrorPayload(await validateEmailAddress(email))` | 422 `EMAIL_*` (payload do serviço) |
| 6 | `normalizarTelefonePerfil(telefone)` nulo | 400 `TELEFONE_INVALIDO` |
| 7 | idade abaixo da mínima | 422 `IDADE_MINIMA_EVENTO` com `origem: 'informada'` |

Nenhuma consulta a `usuario` por CPF ou e-mail do participante (RN4): a resposta é idêntica exista ou não conta.

- [ ] **Step 1: Fixtures**

`vinculo.fixtures.ts`:
```ts
export type ParticipanteOutro = {
  destino: 'OUTRO'; nome: string; cpf: string; email: string; telefone: string;
  dataNascimento: string; sexo: string; cidade: string; estado: string; autorizacaoTerceiro?: boolean;
};

export function outraPessoa(extra: Partial<ParticipanteOutro> = {}): ParticipanteOutro {
  const cpf = extra.cpf ?? cpfValido();
  return {
    destino: 'OUTRO', nome: 'Pessoa Sem Conta', cpf, email: `participante-${cpf}@example.test`,
    telefone: '61988887777', dataNascimento: '1992-05-10', sexo: 'M', cidade: 'Brasília', estado: 'DF',
    autorizacaoTerceiro: true, ...extra,
  };
}

/** OUTRO com os dados de uma conta existente (mesmo CPF e e-mail), para os testes de vínculo. */
export function outroPorCpf(titular: Atleta): ParticipanteOutro {
  return outraPessoa({
    nome: titular.beneficiario.nome, cpf: titular.usuario.cpf, email: titular.beneficiario.email,
    dataNascimento: titular.beneficiario.dataNascimento,
  });
}
```
`criarAtleta`: incluir `emailVerificado: true` no `data` do `update` (as contas de teste passam a ser elegíveis por padrão; os testes de não elegibilidade desligam explicitamente).

`pedido-acesso.fixtures.ts`, `criarInscricao`: novo parâmetro opcional `email?: string`, usado no lugar do e-mail gerado quando informado.

- [ ] **Step 2: Reescrever/escrever os testes de integração (falham)**

Em `vincular.integration.test.ts`, substituir o teste "para outra pessoa (OUTRO): usa o perfil do titular e avisa o titular por e-mail" (402-419) e os demais usos de `{ destino: 'OUTRO', cpf }` por um `describe('OUTRO: participante sem conta')` com:

```ts
it('reserva para pessoa sem conta com os dados informados, sem criar conta nem e-mail de pré-vínculo', async () => {
  const c = await cenarioKit();
  const dono = await criarAtleta();
  const usuariosAntes = await db.usuario.count();
  const participante = outraPessoa();
  const resposta = await vincularComo(dono.usuario, payloadVinculo(c, dono, { beneficiario: participante }));
  expect(resposta.status).toBe(201);
  const inscricao = await db.inscricao.findUniqueOrThrow({ where: { id: resposta.body.inscricaoId } });
  expect(inscricao).toMatchObject({
    usuarioId: null, usuarioPreVinculadoId: null, nomeAtleta: participante.nome, cpf: participante.cpf,
    email: participante.email, telefone: participante.telefone, cidade: 'Brasília', estado: 'DF',
  });
  expect(inscricao.autorizacaoTerceiroEm).toBeInstanceOf(Date);
  expect(await db.emailJob.count({ where: { dedupeKey: `INSCRICAO_PRE_VINCULADA:${inscricao.id}` } })).toBe(0);
  expect(await db.usuario.count()).toBe(usuariosAntes);
});

it('sem autorização responde 400 AUTORIZACAO_TERCEIRO_OBRIGATORIA e não deixa rastro', async () => {
  const c = await cenarioKit();
  const dono = await criarAtleta();
  const resposta = await vincularComo(dono.usuario, payloadVinculo(c, dono, { beneficiario: outraPessoa({ autorizacaoTerceiro: undefined }) }));
  expect(resposta.status).toBe(400);
  expect(resposta.body.code).toBe('AUTORIZACAO_TERCEIRO_OBRIGATORIA');
  await semRastro(c, 'INTEIRA');
});

it.each(['nome', 'email', 'telefone', 'dataNascimento', 'sexo', 'cidade', 'estado'] as const)('sem %s responde 400', async (campo) => {
  const c = await cenarioKit();
  const dono = await criarAtleta();
  const { [campo]: _omitido, ...semCampo } = outraPessoa();
  expect((await vincularComo(dono.usuario, payloadVinculo(c, dono, { beneficiario: semCampo }))).status).toBe(400);
});

it.each([
  [{ cpf: '11111111111' }, 'CPF_INVALIDO'],
  [{ telefone: 'abcdefghij' }, 'TELEFONE_INVALIDO'],
])('dados inválidos %j respondem %s', async (extra, codigo) => { /* mesmo esqueleto, expect body.code */ });

it('responde igual exista ou não conta com aquele CPF e e-mail (sem oráculo)', async () => {
  const c = await cenarioKit();
  const dono = await criarAtleta();
  const comConta = await criarAtleta();
  const a = await vincularComo(dono.usuario, payloadVinculo(c, dono, { beneficiario: outroPorCpf(comConta) }));
  const b = await vincularComo(dono.usuario, payloadVinculo(c, dono, { pedidoId: a.body.pedido.id, beneficiario: outraPessoa() }));
  expect([a.status, b.status]).toEqual([201, 201]);
  expect(Object.keys(a.body).sort()).toEqual(Object.keys(b.body).sort());
  const ia = await db.inscricao.findUniqueOrThrow({ where: { id: a.body.inscricaoId } });
  expect(ia).toMatchObject({ usuarioId: null, usuarioPreVinculadoId: null });
});

it('CPF do próprio dono responde USE_PARA_MIM; e-mail do dono com outro CPF é aceito', async () => { /* RN3 */ });

it('mesmo CPF no evento responde 409; mesmo e-mail com CPFs diferentes passa nos dois', async () => { /* RN6, D5 */ });

it('cinco donos com o mesmo CPF ao mesmo tempo: uma reserva, quatro 409, cota reservada 1', async () => {
  const c = await cenarioKit();
  const donos = await Promise.all(Array.from({ length: 5 }, () => criarAtleta()));
  const participante = outraPessoa();
  const respostas = await Promise.all(donos.map((d) => vincularComo(d.usuario, payloadVinculo(c, d, { beneficiario: participante }))));
  expect(respostas.filter((r) => r.status === 201)).toHaveLength(1);
  expect(respostas.filter((r) => r.status === 409).every((r) => r.body.code === 'INSCRICAO_EVENTO_DUPLICADA')).toBe(true);
  expect((await cota(c.kit.id)).reservadas).toBe(1);
});

it('duas requisições simultâneas com a mesma idempotencyKey devolvem a mesma inscrição, sem 409', async () => {
  const c = await cenarioKit();
  const dono = await criarAtleta();
  const payload = payloadVinculo(c, dono, { beneficiario: outraPessoa() });
  const [r1, r2] = await Promise.all([vincularComo(dono.usuario, payload), vincularComo(dono.usuario, payload)]);
  expect([r1.status, r2.status].sort()).toEqual([200, 201]);
  expect(r1.body.inscricaoId).toBe(r2.body.inscricaoId);
  expect((await cota(c.kit.id)).reservadas).toBe(1);
});
// Se já existir teste equivalente de clique duplo neste arquivo, manter só um e ajustá-lo para o payload OUTRO; conferir no teste existente o status da repetição (200).

it('reserva vencida de outro dono com o mesmo CPF é finalizada e não bloqueia', async () => {
  // dono A reserva o participante; força pedido.expiraEm e inscricao.reservaExpiraEm no passado via db.update;
  // dono B reserva o mesmo CPF: 201; a inscrição de A fica RESERVA_EXPIRADA.
});

it('participante abaixo da idade mínima responde IDADE_MINIMA_EVENTO com origem informada', async () => {
  // outraPessoa({ dataNascimento: nascimentoComIdade(10) }) → 422, body.code IDADE_MINIMA_EVENTO, body.origem 'informada'
});
```
`cota(c.kit.id).reservadas` é o mesmo usado nos testes existentes (linha ~61); o formato do payload de idade mínima deve ser copiado dos testes existentes do mesmo arquivo. `semRastro` está declarado dentro de um `describe` (linha ~433); mova-o para o escopo do arquivo para reutilizar.

Reescrever também os testes 7 (MEIA_IDOSO, 570-586) e 8 (588-602), que usavam OUTRO por CPF: passam a usar `outraPessoa({ dataNascimento: nascimentoComIdade(65) })` e verificar a idade **informada**. Nos outros arquivos de integração (`inscricao-economica` :62/:216-217, `economica-liga-desliga` :283, `pedido-itens-kit` :88/:106), trocar `{ destino: 'OUTRO', cpf }` por `outraPessoa({ cpf })` ou `outroPorCpf(atleta)`, mantendo o que cada teste verifica; onde o teste esperava `usuarioPreVinculadoId` preenchido, esperar `null`.

- [ ] **Step 3: Rodar e confirmar a falha**

`INT src/modules/tipos-inscricao/__tests__/vincular.integration.test.ts` → FAIL (o ramo OUTRO ainda exige conta).

- [ ] **Step 4: Implementar**

`utils/endereco.ts`: `export const UFS_BRASIL: readonly string[] = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];` (se já houver lista equivalente no arquivo, reutilize).

`vinculo.service.ts`, `resolverBeneficiarioOutro` (substitui 189-235):
```ts
async function resolverBeneficiarioOutro(
  db: ReturnType<typeof dbPrimary>,
  entrada: VincularEntrada & { beneficiario: { destino: 'OUTRO' } },
  ctx: ContextoVinculo,
  idadeMinimaEvento: number,
): Promise<Beneficiario> {
  const p = entrada.beneficiario;
  if (p.autorizacaoTerceiro !== true) {
    throw erroVinculo('Confirme que você tem autorização desta pessoa para informar os dados dela.', 'AUTORIZACAO_TERCEIRO_OBRIGATORIA', 400);
  }
  const cpf = normalizeCpf(p.cpf);
  if (!isValidCpf(cpf)) throw erroVinculo('CPF inválido', 'CPF_INVALIDO', 400);
  if (await isCpfBanned(cpf)) throw erroVinculo('Não foi possível prosseguir com a inscrição.', 'CPF_BLOQUEADO', 403);

  const comprador = await db.usuario.findUnique({ where: { id: ctx.usuarioId }, select: { cpf: true } });
  if (comprador?.cpf && comprador.cpf === cpf) throw erroVinculo("Use 'Para mim' para se inscrever", 'USE_PARA_MIM', 400);

  // Os dados do participante vêm do formulário do dono; nenhuma conta é consultada aqui (Spec RN4, D1).
  const erroEmail = emailValidationErrorPayload(await validateEmailAddress(p.email));
  if (erroEmail) throw new VinculoError(erroEmail);
  const telefone = normalizarTelefonePerfil(p.telefone);
  if (!telefone) throw erroVinculo('Telefone invalido', 'TELEFONE_INVALIDO', 400);

  const idade = calcularIdadeDataNascimento(p.dataNascimento);
  if (idade < idadeMinimaEvento) {
    throw new VinculoError(payloadIdadeMinima({ dataNascimento: p.dataNascimento, idade, idadeMinima: idadeMinimaEvento, origem: 'informada' }));
  }
  return {
    destino: 'OUTRO', usuarioPreVinculadoId: null, nomeAtleta: p.nome, cpf, email: p.email, telefone,
    dataNascimento: p.dataNascimento, sexo: p.sexo, cidade: p.cidade, estado: p.estado, atualizacaoPerfil: null,
  };
}
```
Ajuste `type Beneficiario` (61-74) para `usuarioPreVinculadoId: string | null` se ainda for `string`. Remova imports que ficarem sem uso (`mesclarEnderecoDoUsuario`, `normalizarSexoSelecionavel` etc., se só eram usados aqui).

`montarInscricao`: incluir `autorizacaoTerceiroEm: beneficiario.destino === 'OUTRO' ? agora : null` (use o mesmo `agora` já usado para os termos; se não houver, `new Date()` capturado uma vez no início de `vincular`).

Transação: remover o bloco do job de pré-vínculo (461-468) e o campo `emailJobIds` de `EfeitosPosCommit` e de `executarEfeitosPosCommit`. Remover `criarJobInscricaoPreVinculada` de `registration-lifecycle-email.service.ts` e o teste correspondente; **manter** o ramo `INSCRICAO_PRE_VINCULADA` do worker (jobs antigos ainda podem estar na fila e ele já valida a inscrição antes de enviar).

Catch (479-487): o P2002 chega sem `target` tanto do índice de CPF quanto de `inscricoes_pedido_vinculo_idem_key` (os dois foram criados por SQL bruto e não estão no schema). Por isso o `isUniqueViolation(erro, 'vinculo_idempotency_key' | 'inscricoes_pedido_vinculo_idem_key')` atual nunca bate. Substituir o `if` da linha 482 por:
```ts
if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
  // 1º repetição idempotente (mesma chave já gravada); 2º CPF já ativo no evento (M1). Ver T5.
  const repetidaNoBanco = await buscarRepeticao(db, entrada, ctx.usuarioId);
  if (repetidaNoBanco) return registrarRepeticao(ctx, entrada, repetidaNoBanco);
  if (await confirmarViolacaoCpfUnicoNoEvento(db, erro, { eventoId: entrada.eventoId, cpf: pre.beneficiario.cpf })) {
    throw new VinculoError(payloadInscricaoEventoDuplicada());
  }
}
throw erro;
```
`pre` é calculado antes do `try` (`validarAntesDaTransacao`, linha ~395) e está em escopo no catch. Confira o nome do campo do CPF normalizado em `pre`. `payloadInscricaoEventoDuplicada()` já traz `code: 'INSCRICAO_EVENTO_DUPLICADA'` e `statusCode: 409`. Remova `isUniqueViolation` se ficar sem uso. Um P2002 não confirmado é relançado, e `selecao.routes.ts:58` o converte em 409, como hoje.

- [ ] **Step 5: Rodar e confirmar que passa**

`INT src/modules/tipos-inscricao/__tests__/vincular.integration.test.ts` → PASS.
`INT src/modules/pedidos/__tests__/inscricao-economica.integration.test.ts`, `INT src/modules/kits/__tests__/economica-liga-desliga.integration.test.ts`, `INT src/modules/pedidos/__tests__/pedido-itens-kit.integration.test.ts` → PASS.
`npm test` e `npx tsc --noEmit` → sem falhas.

---
## E3. Vínculo, confirmação e e-mails

### Task 7: `participante-conta.service.ts`, a regra única de vínculo

**Files:**
- Create: `BackEnd/src/services/participante-conta.service.ts`
- Create: `BackEnd/src/services/__tests__/participante-conta.integration.test.ts`
- Create: `BackEnd/src/services/__tests__/participante-conta.service.test.ts`

Regra (D2, D3): vincula quando **todas** valem: conta `status = ATIVO`, `emailVerificado = true`, `cpf` preenchido; inscrição `CONFIRMADA`, `usuario_id IS NULL`, `cpf` igual ao da conta e `lower(btrim(email))` igual ao da conta. Se a conta já tiver outra inscrição ativa no mesmo evento, não vincula e registra conflito (RN7). Nenhuma função exportada lança erro (RN8).

- [ ] **Step 1: Testes de integração que falham**

```ts
suite.sequential('participante-conta', () => {
  afterAll(limparFixtures);

  async function inscricaoSemConta(params: { cpf: string; email: string; status?: StatusInscricao }) {
    const { evento, pedidoId } = await cenarioBasico();
    const id = await criarInscricao({ pedidoId, evento, usuarioId: null, cpf: params.cpf, email: params.email, status: params.status ?? 'CONFIRMADA' });
    return { id, evento };
  }

  it('vincula com mesmo CPF e e-mail em caixa e espaços diferentes, de forma idempotente', async () => {
    const atleta = await criarAtleta();
    const { id } = await inscricaoSemConta({ cpf: atleta.usuario.cpf, email: `  ${atleta.beneficiario.email.toUpperCase()} ` });
    expect(await reivindicarInscricoesDoUsuario(atleta.usuario.id, 'LOGIN')).toEqual([id]);
    expect(await db.inscricao.findUniqueOrThrow({ where: { id } })).toMatchObject({ usuarioId: atleta.usuario.id, usuarioPreVinculadoId: null });
    expect(await reivindicarInscricoesDoUsuario(atleta.usuario.id, 'LOGIN')).toEqual([]);
  });

  it.each([
    ['e-mail não verificado', { emailVerificado: false }],
    ['conta BLOQUEADA', { status: 'BLOQUEADO' as const }],
    ['conta sem CPF', { cpf: null }],
  ])('não vincula com %s', async (_nome, dados) => {
    const atleta = await criarAtleta();
    const { id } = await inscricaoSemConta({ cpf: atleta.usuario.cpf, email: atleta.beneficiario.email });
    await db.usuario.update({ where: { id: atleta.usuario.id }, data: dados });
    expect(await reivindicarInscricoesDoUsuario(atleta.usuario.id, 'LOGIN')).toEqual([]);
    expect((await db.inscricao.findUniqueOrThrow({ where: { id } })).usuarioId).toBeNull();
  });

  it('não vincula CPF diferente, e-mail diferente, RESERVADA, REEMBOLSADA nem inscrição já vinculada', async () => {
    // uma inscrição por caso; todas continuam exatamente como estavam
  });

  it('com outra inscrição ativa da conta no evento: não vincula e loga o conflito sem dados pessoais', async () => {
    const atleta = await criarAtleta();
    const { id, evento } = await inscricaoSemConta({ cpf: atleta.usuario.cpf, email: atleta.beneficiario.email });
    const pedido2 = await criarPedido({ eventoId: evento.id, compradorId: atleta.usuario.id });
    await criarInscricao({ pedidoId: pedido2, evento, usuarioId: atleta.usuario.id, cpf: cpfValido(), status: 'CONFIRMADA' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await reivindicarInscricoesDoUsuario(atleta.usuario.id, 'LOGIN')).toEqual([]);
    expect(warn).toHaveBeenCalledWith('[ParticipanteConta] inscricao_reivindicacao_conflito',
      expect.objectContaining({ inscricaoId: id, usuarioId: atleta.usuario.id }));
    expect(JSON.stringify(warn.mock.calls)).not.toContain(atleta.usuario.cpf);
    warn.mockRestore();
  });

  it('dez reivindicações simultâneas vinculam uma vez', async () => {
    const atleta = await criarAtleta();
    const { id } = await inscricaoSemConta({ cpf: atleta.usuario.cpf, email: atleta.beneficiario.email });
    const r = await Promise.all(Array.from({ length: 10 }, () => reivindicarInscricoesDoUsuario(atleta.usuario.id, 'LOGIN')));
    expect(r.flat()).toEqual([id]);
  });

  it('reivindicarInscricaoConfirmada acha a conta pelo CPF', async () => {
    const atleta = await criarAtleta();
    const { id } = await inscricaoSemConta({ cpf: atleta.usuario.cpf, email: atleta.beneficiario.email });
    expect(await reivindicarInscricaoConfirmada(id, 'CONFIRMACAO')).toBe(atleta.usuario.id);
    const sem = await inscricaoSemConta({ cpf: cpfValido(), email: 'ninguem@example.test' });
    expect(await reivindicarInscricaoConfirmada(sem.id, 'CONFIRMACAO')).toBeNull();
  });

  it('vincula cortesia de evento da lista fixa (substitui vincularCortesiasManuaisAoUsuario)', async () => {
    // evento com slug de EVENTOS_CORTESIA_SEM_CONTA, inscrição tipoVaga CORTESIA CONFIRMADA sem conta → vinculada
  });
});
```
No caso da lista fixa, se o slug já existir no banco de teste, altere o slug do evento criado e restaure no `afterAll`.

Teste unitário (`participante-conta.service.test.ts`): `vi.mock('../../config/database.js')` com `dbPrimary()` devolvendo `usuario.findUnique` resolvido com conta elegível e `$queryRaw` rejeitando `new Error('db fora')`. Espera `reivindicarInscricoesDoUsuario('u1', 'LOGIN')` resolver `[]` e `console.error` com `'[ParticipanteConta] inscricao_reivindicacao_falhou'` e um objeto com `usuarioId`, `origem` e `erro`, sem CPF nem e-mail. Mesmo teste para `reivindicarInscricaoConfirmada` resolvendo `null`.

- [ ] **Step 2: Rodar e confirmar a falha**

`INT src/services/__tests__/participante-conta.integration.test.ts` e `npx vitest run src/services/__tests__/participante-conta.service.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

```ts
import { Prisma } from '@prisma/client';
import { dbPrimary } from '../config/database.js';
import { invalidarCacheInscricoesEvento, invalidarCacheInscricoesUsuarios } from './inscricoes-cache.service.js';

export type OrigemReivindicacao = 'CONFIRMACAO' | 'LOGIN' | 'CADASTRO' | 'COMPLETAR_CPF' | 'TROCA_EMAIL';
type ContaElegivel = { id: string; cpf: string; email: string };
type Vinculada = { id: string; evento_id: string; comprador_id: string | null };

const STATUS_ATIVOS = Prisma.sql`('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA')`;

/** Spec D2: único lugar da regra inscrição→conta. A busca e o UPDATE usam o mesmo fragmento. */
function regra(conta: ContaElegivel): Prisma.Sql {
  return Prisma.sql`i."usuario_id" IS NULL AND i."status" = 'CONFIRMADA'
    AND i."cpf" = ${conta.cpf} AND lower(btrim(i."email")) = lower(btrim(${conta.email}))`;
}
function semOutraAtivaDaConta(conta: ContaElegivel): Prisma.Sql {
  return Prisma.sql`NOT EXISTS (SELECT 1 FROM "inscricoes" o WHERE o."evento_id" = i."evento_id"
    AND o."usuario_id" = ${conta.id} AND o."status"::text IN ${STATUS_ATIVOS} AND o."id" <> i."id")`;
}

async function carregarContaElegivel(usuarioId: string): Promise<ContaElegivel | null> {
  const u = await dbPrimary().usuario.findUnique({
    where: { id: usuarioId }, select: { id: true, cpf: true, email: true, status: true, emailVerificado: true },
  });
  if (!u || u.status !== 'ATIVO' || !u.emailVerificado || !u.cpf) return null;
  return { id: u.id, cpf: u.cpf, email: u.email };
}

function ehConflitoDeUnicidade(erro: unknown): boolean {
  if (!(erro instanceof Prisma.PrismaClientKnownRequestError)) return false;
  return erro.code === 'P2002' || (erro.code === 'P2010' && (erro.meta as { code?: string } | undefined)?.code === '23505');
}

function registrarConflito(inscricaoId: string, usuarioId: string, origem: OrigemReivindicacao) {
  console.warn('[ParticipanteConta] inscricao_reivindicacao_conflito', { inscricaoId, usuarioId, origem });
}

function registrarFalha(contexto: Record<string, string>, erro: unknown) {
  console.error('[ParticipanteConta] inscricao_reivindicacao_falhou',
    { ...contexto, erro: erro instanceof Error ? erro.message : String(erro) });
}

async function vincular(conta: ContaElegivel, origem: OrigemReivindicacao, somenteIds?: string[]): Promise<string[]> {
  const db = dbPrimary();
  const filtroIds = somenteIds?.length ? Prisma.sql`AND i."id" IN (${Prisma.join(somenteIds)})` : Prisma.empty;
  const candidatas = await db.$queryRaw<Array<{ id: string; conflito: boolean }>>(Prisma.sql`
    SELECT i."id", NOT (${semOutraAtivaDaConta(conta)}) AS conflito
    FROM "inscricoes" i WHERE ${regra(conta)} ${filtroIds}`);
  const vinculadas: Vinculada[] = [];
  for (const c of candidatas) {
    if (c.conflito) { registrarConflito(c.id, conta.id, origem); continue; }
    try {
      // UPDATE por linha: um conflito de unicidade numa inscrição não impede as outras.
      vinculadas.push(...await db.$queryRaw<Vinculada[]>(Prisma.sql`
        UPDATE "inscricoes" AS i SET "usuario_id" = ${conta.id}, "usuario_pre_vinculado_id" = NULL, "atualizado_em" = now()
        WHERE i."id" = ${c.id} AND ${regra(conta)} AND ${semOutraAtivaDaConta(conta)}
        RETURNING i."id", i."evento_id", (SELECT p."comprador_id" FROM "pedidos" p WHERE p."id" = i."pedido_id") AS comprador_id`));
    } catch (erro) {
      if (!ehConflitoDeUnicidade(erro)) throw erro;
      registrarConflito(c.id, conta.id, origem);
    }
  }
  if (vinculadas.length) {
    await Promise.allSettled([
      invalidarCacheInscricoesUsuarios([conta.id, ...vinculadas.map((v) => v.comprador_id)]),
      ...[...new Set(vinculadas.map((v) => v.evento_id))].map((e) => invalidarCacheInscricoesEvento(e)),
    ]);
    for (const v of vinculadas) console.info('[ParticipanteConta] inscricao_reivindicada', { inscricaoId: v.id, usuarioId: conta.id, origem });
  }
  return vinculadas.map((v) => v.id);
}

/** Login, cadastro, Google, completar CPF, troca de e-mail. Nunca lança (Spec RN8). */
export async function reivindicarInscricoesDoUsuario(usuarioId: string, origem: OrigemReivindicacao): Promise<string[]> {
  try {
    const conta = await carregarContaElegivel(usuarioId);
    return conta ? await vincular(conta, origem) : [];
  } catch (erro) {
    registrarFalha({ usuarioId, origem }, erro);
    return [];
  }
}

/** Pós-commit da confirmação: devolve o id da conta vinculada ou null. Nunca lança (Spec RN8). */
export async function reivindicarInscricaoConfirmada(inscricaoId: string, origem: OrigemReivindicacao): Promise<string | null> {
  try {
    const db = dbPrimary();
    const inscricao = await db.inscricao.findUnique({ where: { id: inscricaoId }, select: { cpf: true, usuarioId: true, status: true } });
    if (!inscricao || inscricao.status !== 'CONFIRMADA') return null;
    if (inscricao.usuarioId) return inscricao.usuarioId;
    const candidato = await db.usuario.findUnique({ where: { cpf: inscricao.cpf }, select: { id: true } });
    const conta = candidato ? await carregarContaElegivel(candidato.id) : null;
    if (!conta) return null;
    return (await vincular(conta, origem, [inscricaoId])).length ? conta.id : null;
  } catch (erro) {
    registrarFalha({ inscricaoId, origem }, erro);
    return null;
  }
}
```
Nomes de tabela e coluna verificados no `schema.prisma`: `inscricoes`, `usuario_id`, `usuario_pre_vinculado_id`, `evento_id`, `pedido_id`, `atualizado_em`; `pedidos.comprador_id`.

- [ ] **Step 4: Rodar e confirmar que passa**

`INT src/services/__tests__/participante-conta.integration.test.ts` → PASS; `npx vitest run src/services/__tests__/participante-conta.service.test.ts` → PASS.

### Task 8: Confirmação sem conta-sombra

**Files:**
- Modify: `BackEnd/src/services/participant-identity.service.ts` (remover `criarOuEncontrarUsuarioNaConfirmacao` 279-332; `confirmarIdentidadeDaInscricao` 334-367)
- Modify: `BackEnd/src/services/payment-confirmation.service.ts` (751-799 e caminho legado 952-1000)
- Modify: `BackEnd/src/services/checkout-cortesia.service.ts` (335-347)
- Create: `BackEnd/src/services/__tests__/confirmacao-terceiro-sem-conta.integration.test.ts`
- Modify: `BackEnd/src/modules/pedidos/__tests__/inscricao-economica.integration.test.ts` (helper `outro`, ~linha 62)

Por quê: D4/RN13, nenhuma conta é criada automaticamente. Inscrição sem `usuarioId` e sem `usuarioPreVinculadoId` é confirmada com `usuarioId` nulo; o vínculo, se houver conta elegível, acontece depois do commit (T10). O ramo `usuarioPreVinculadoId` continua, para o fluxo "Eu" (RN5) e para reservas OUTRO antigas ainda em andamento.

- [ ] **Step 1: Teste de integração que falha**

```ts
suite.sequential('confirmação de inscrição de terceiro sem conta', () => {
  afterAll(limparFixtures);

  it('pagamento aprovado confirma sem criar conta e mantém usuarioId nulo', async () => {
    const c = await cenarioKit();
    const dono = await criarAtleta();
    const participante = outraPessoa();
    const r = await chamar('POST', '/api/pedidos/vincular', { usuario: dono.usuario, payload: payloadVinculo(c, dono, { beneficiario: participante }) });
    const usuariosAntes = await db.usuario.count();
    await aprovarPagamentoDoPedido(r.body.pedido.id); // helper local: cria o pagamento como em vincular.integration.test.ts e chama confirmarPagamentoAprovado({ pagamentoId, gatewayStatus: 'approved' })
    expect(await db.inscricao.findUniqueOrThrow({ where: { id: r.body.inscricaoId } })).toMatchObject({ status: 'CONFIRMADA', usuarioId: null });
    expect(await db.usuario.count()).toBe(usuariosAntes);
    expect(await db.usuario.findFirst({ where: { cpf: participante.cpf } })).toBeNull();
  });

  it('CPF de uma conta existente com e-mail diferente: confirma sem conta, sem conflito e sem tocar na conta', async () => {
    const c = await cenarioKit();
    const dono = await criarAtleta();
    const titular = await criarAtleta();
    const participante = outraPessoa({ cpf: titular.usuario.cpf }); // e-mail participante-<cpf>@example.test, diferente do da conta
    const r = await chamar('POST', '/api/pedidos/vincular', { usuario: dono.usuario, payload: payloadVinculo(c, dono, { beneficiario: participante }) });
    expect(r.status).toBe(201);
    const usuariosAntes = await db.usuario.count();
    const contaAntes = await db.usuario.findUniqueOrThrow({ where: { id: titular.usuario.id } });
    await aprovarPagamentoDoPedido(r.body.pedido.id); // antes da T8: aborta com CPF_DUPLICADO
    expect(await db.inscricao.findUniqueOrThrow({ where: { id: r.body.inscricaoId } }))
      .toMatchObject({ status: 'CONFIRMADA', usuarioId: null, usuarioPreVinculadoId: null, email: participante.email });
    expect(await db.usuario.count()).toBe(usuariosAntes);
    expect(await db.usuario.findUniqueOrThrow({ where: { id: titular.usuario.id } })).toEqual(contaAntes);
  });

  it('e-mail de uma conta existente (o do dono, RN3) com outro CPF: confirma sem conta e sem conflito', async () => {
    const c = await cenarioKit();
    const dono = await criarAtleta();
    const participante = outraPessoa({ email: dono.beneficiario.email });
    const r = await chamar('POST', '/api/pedidos/vincular', { usuario: dono.usuario, payload: payloadVinculo(c, dono, { beneficiario: participante }) });
    expect(r.status).toBe(201);
    const usuariosAntes = await db.usuario.count();
    await aprovarPagamentoDoPedido(r.body.pedido.id);
    expect(await db.inscricao.findUniqueOrThrow({ where: { id: r.body.inscricaoId } }))
      .toMatchObject({ status: 'CONFIRMADA', usuarioId: null, cpf: participante.cpf });
    expect(await db.usuario.count()).toBe(usuariosAntes);
  });

  it('checkout de cortesia confirma inscrição de terceiro sem conta; o código fica com o dono', async () => {
    // cenário de cortesia copiado dos testes existentes de checkout-cortesia; espera inscricao.usuarioId nulo
    // e cupomCodigo.usuarioId === dono.usuario.id
  });
});
```

Em `inscricao-economica.integration.test.ts`, o helper `outro` (linha ~62) volta a usar dados digitados, com o CPF e o nascimento da conta (a idosa continua com 60+) e um e-mail que não é o da conta:
```ts
/** OUTRO digitado pelo dono: CPF e nascimento de uma conta existente, e-mail diferente (sem vínculo, Spec D2). */
const outro = (atleta: Atleta) => outraPessoa({ cpf: atleta.usuario.cpf, dataNascimento: atleta.beneficiario.dataNascimento });
```
Exceção: o teste `permite ao beneficiário ler o ingresso de terceiro sem expor IP ou user agent do comprador` (~450) usa `outroPorCpf(terceiro)` explicitamente, porque depende de a inscrição ser vinculada à conta do beneficiário. O vínculo pós-confirmação só existe na T10. (O tipo `Atleta` é importado de `vinculo.fixtures.ts`; `Atleta.beneficiario.dataNascimento` é a string `YYYY-MM-DD` do perfil.)

*Lacuna apontada pelo Revisor na E2 e decidida pelo Arquiteto em 10/12/2026.*

- [ ] **Step 2: Rodar e confirmar a falha**

`INT src/services/__tests__/confirmacao-terceiro-sem-conta.integration.test.ts` → FAIL (conta-sombra criada; o caso de CPF de conta com e-mail diferente aborta com `CPF_DUPLICADO`).
`INT src/modules/pedidos/__tests__/inscricao-economica.integration.test.ts` → FAIL nos testes que confirmam pagamento com o novo `outro` (pedido misto, "distingue…", prestação de contas), pelo mesmo `CPF_DUPLICADO`.

- [ ] **Step 3: Implementar**

`participant-identity.service.ts`:
```ts
/** Spec D4/RN13: sem conta-sombra. Sem titular conhecido, a inscrição é confirmada sem conta. */
export async function confirmarIdentidadeDaInscricao(tx: DbClient, inscricao: InscricaoIdentidade): Promise<string | null> {
  if (inscricao.usuarioId) return inscricao.usuarioId;
  if (inscricao.usuarioPreVinculadoId) { /* bloco atual, sem mudança */ }
  return null;
}
```
Apagar `criarOuEncontrarUsuarioNaConfirmacao` e os helpers e imports que ficarem sem uso (o BackEnd não tem lint; confira cada símbolo com `grep` antes de apagar).

`payment-confirmation.service.ts`:
- 751-799: o `updateMany` já aceita `usuarioId: null`. No `cupomCodigo.update` (~789): `usuarioId: usuarioConfirmadoId ?? pagamento.pedido?.compradorId ?? null`. `confirmadasNaTransacao.push` mantém `usuarioId: usuarioConfirmadoId` (`InscricaoConfirmada.usuarioId` já é `string | null`).
- Caminho legado (952-1000): só o ajuste de tipo onde o retorno é usado.
- Onde o id do usuário alimenta `buildMetaPurchaseEvent` (`externalId`), passar `null` sem conta (a função já aceita).

`checkout-cortesia.service.ts`: `confirmadas: Array<{ id: string; usuarioId: string | null; email: string; nome: string }>`; no `cupomCodigo.update`, `usuarioId: usuarioConfirmadoId ?? params.usuarioId`. O pós-commit muda em T10.

- [ ] **Step 4: Rodar e confirmar que passa**

`INT src/services/__tests__/confirmacao-terceiro-sem-conta.integration.test.ts` → PASS. Rodar também os testes existentes de confirmação e de checkout de cortesia (`grep -rl "confirmarPagamentoAprovado\|checkout-cortesia" src --include=*.test.ts`). Casos que esperavam conta-sombra são reescritos para esperar `usuarioId` nulo e nenhuma conta nova. `npx tsc --noEmit`.
`INT src/modules/pedidos/__tests__/inscricao-economica.integration.test.ts` → PASS em todos os testes, **exceto** `permite ao beneficiário ler o ingresso de terceiro…`, que fica vermelho (403) até a T10: a T8 remove o vínculo antigo da confirmação e a T10 traz o vínculo pós-commit. Não altere esse teste nem o pule; registre a falha esperada no relatório da tarefa.

### Task 9: Templates de e-mail e máscara de CPF

**Files:**
- Modify: `BackEnd/src/utils/cpf.ts` (`mascararCpf`)
- Create: `BackEnd/src/utils/__tests__/cpf-mascara.test.ts`
- Modify: `BackEnd/src/services/email.service.ts` (`sendInscricaoConfirmadaEmail` 204-237; novo `sendPedidoConfirmadoResumoEmail`)
- Create: `BackEnd/src/services/__tests__/email-inscricao-terceiro.test.ts`
- Modify: `BackEnd/scripts/preview-emails.ts`

- [ ] **Step 1: Testes que falham**

```ts
// cpf-mascara.test.ts
it('mascara o CPF deixando só o miolo visível', () => {
  expect(mascararCpf('52998224725')).toBe('***.***.247-**');
  expect(mascararCpf('529.982.247-25')).toBe('***.***.247-**');
  expect(mascararCpf('123')).toBe('***.***.***-**');
});
```
```ts
// email-inscricao-terceiro.test.ts
const send = vi.fn().mockResolvedValue({ data: { id: 'msg-1' }, error: null });
vi.mock('resend', () => ({ Resend: vi.fn().mockImplementation(() => ({ emails: { send } })) }));

it('sem conta: convida a criar conta ou entrar, mostra o CPF mascarado e não fala em cortesia', async () => {
  await sendInscricaoConfirmadaEmail('p@example.test', 'Ana', 'Corrida X', 'https://site/cadastro?redirect=%2Fatleta%2Finscricoes',
    { requerCadastro: true, linkLogin: 'https://site/login?redirect=%2Fatleta%2Finscricoes', cpfMascarado: '***.***.247-**' }, 'job-1');
  const { html } = send.mock.calls[0][0];
  expect(html).toContain('***.***.247-**');
  expect(html).toContain('/login?redirect=');
  expect(html).not.toMatch(/cortesia/i);
  expect(html).not.toContain('—');
});

it('com conta: mantém o texto atual e não mostra CPF', async () => { /* sem requerCadastro: HTML sem '***.' */ });

it('resumo do pedido lista as inscrições, escapa nomes e mostra o total', async () => {
  await sendPedidoConfirmadoResumoEmail('dono@example.test', {
    nomeComprador: 'Dono', nomeEvento: 'Corrida X', valorPagoCentavos: 18500, linkInscricoes: 'https://site/atleta/inscricoes',
    inscricoes: [{ nomeAtleta: '<b>Ana</b>', tipo: 'Inteira', categoria: '5 km', kit: 'Kit Básico', paraOComprador: false }],
  }, 'job-2');
  const { html, subject } = send.mock.calls.at(-1)![0];
  expect(subject).toBe('Pedido confirmado - Corrida X');
  expect(html).toContain('&lt;b&gt;Ana&lt;/b&gt;');
  expect(html).toContain('R$');
  expect(html).not.toContain('—');
});
```
Ajuste a forma do mock ao que `enviar()` (45-63) lê do retorno do Resend e às variáveis de ambiente que `email.service.ts` exige na importação (copie de um teste de e-mail existente, se houver).

- [ ] **Step 2: Rodar e confirmar a falha**

`npx vitest run src/utils/__tests__/cpf-mascara.test.ts src/services/__tests__/email-inscricao-terceiro.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

`utils/cpf.ts`:
```ts
/** Só para o e-mail ao participante sem conta (decisão do Pedro); as telas continuam com o CPF completo. */
export function mascararCpf(cpf: string): string {
  const d = normalizeCpf(cpf);
  return d.length === 11 ? `***.***.${d.slice(6, 9)}-**` : '***.***.***-**';
}
```

`sendInscricaoConfirmadaEmail`: `options: { requerCadastro?: boolean; linkLogin?: string; cpfMascarado?: string } | undefined`. Com `requerCadastro`:
- texto: "A inscrição no evento <strong>{evento}</strong> foi confirmada. Para ver a inscrição e o ingresso, crie a sua conta ou entre usando este e-mail e o CPF {cpfMascarado}." (sem o trecho do CPF se `cpfMascarado` não vier, caso do admin-create e PDV);
- botão: "Criar conta e ver inscrição" (`linkAcesso`); abaixo, `paragrafo` com link "Já tem conta? Entrar" (`linkLogin`, via `url()`), só se `linkLogin` vier;
- nota: "A inscrição aparece na sua conta quando o e-mail e o CPF forem os mesmos informados na inscrição."
Sem `requerCadastro`, texto atual. Isso generaliza o texto também para admin-create e PDV (`inscricoes.routes.ts:2424`, `:3027`), que diziam "cortesia" mesmo quando não era.

Novo:
```ts
export type ResumoPedidoEmail = {
  nomeComprador: string;
  nomeEvento: string;
  valorPagoCentavos: number | null;
  linkInscricoes: string;
  inscricoes: Array<{ nomeAtleta: string; tipo: string; categoria: string; kit: string | null; paraOComprador: boolean }>;
};

/** Spec D7: resumo ao dono quando o pedido tem inscrição confirmada de outra pessoa. */
export async function sendPedidoConfirmadoResumoEmail(to: string, resumo: ResumoPedidoEmail, emailJobId: string): Promise<string | null>
```
Corpo: `layout(...)` com `rotulo('Pedido confirmado', CORES.verde)`, `saudacao(nomeComprador)`, um `bloco` por inscrição com `campos([['Participante', escapeHtml(nome) + (paraOComprador ? ' (você)' : '')], ['Tipo', ...], ['Modalidade', ...], ['Kit', ...]])` (omitir Kit quando nulo), `valorDestaque('Total pago', moeda(valorPagoCentavos), CORES.verde)` quando houver valor, `botao(url(linkInscricoes), 'Ver inscrições')` e a nota "Cada participante também recebe a confirmação no próprio e-mail." Assunto `Pedido confirmado - ${nomeEvento}` (hífen). Todo texto dinâmico passa por `escapeHtml`.

`scripts/preview-emails.ts`: acrescentar as duas variações (sem conta e resumo) no formato das entradas existentes.

- [ ] **Step 4: Rodar e confirmar que passa**

Os dois arquivos de teste → PASS. Gerar o preview como o próprio script indica e revisar os HTML (sem travessão, legível em 375 px).

### Task 10: Pós-confirmação única (`pos-confirmacao-inscricao.service.ts`)

**Files:**
- Create: `BackEnd/src/services/pos-confirmacao-inscricao.service.ts`
- Modify: `BackEnd/src/services/payment-confirmation.service.ts` (`posConfirmarInscricoes` 432-462, chamada em 1055, imports)
- Modify: `BackEnd/src/services/checkout-cortesia.service.ts` (pós-commit 365-382)
- Modify: `BackEnd/src/workers/email.worker.ts` (ramo `INSCRICAO_CONFIRMADA` repassa `linkLogin` e `cpfMascarado`; novo ramo `PEDIDO_CONFIRMADO_RESUMO`)
- Modify: `BackEnd/src/modules/whatsapp/whatsapp.service.ts` (263-300)
- Create: `BackEnd/src/modules/whatsapp/__tests__/agendar-confirmada-sem-conta.test.ts`
- Modify: `BackEnd/src/services/__tests__/confirmacao-terceiro-sem-conta.integration.test.ts`

Contrato: `comunicarInscricoesConfirmadas({ inscricaoIds, pedidoId, origem: 'PAGAMENTO' | 'CORTESIA' })`. Por inscrição, em ordem: (1) vínculo pós-commit (`reivindicarInscricaoConfirmada`, nunca lança); (2) notificação in-app (já ignora sem conta); (3) WhatsApp (passa a ignorar sem conta, D6); (4) e-mail ao participante. No fim, o resumo ao dono (D7). O vínculo vem antes do e-mail para que a pessoa com conta elegível receba o magic link. Cada efeito é isolado: falha num não impede os outros nem desfaz a confirmação (RN8).

- [ ] **Step 1: Testes que falham**

`agendar-confirmada-sem-conta.test.ts`: `vi.mock` do client Prisma importado por `whatsapp.service.ts` (`inscricao.findUnique` devolve inscrição `CONFIRMADA` com `usuarioId: null`) e de `./whatsapp-pilot.service.js`; espera que nenhuma mensagem seja agendada (o mock de persistência/fila usado por `agendarMensagemWhatsapp` não é chamado). Se existir teste do serviço em `src/modules/whatsapp/__tests__/`, copie a forma de mock dele.

Acrescentar em `confirmacao-terceiro-sem-conta.integration.test.ts`:
```ts
it('sem conta: e-mail ao participante com cadastro, login e CPF mascarado; resumo único ao dono', async () => {
  const { pedidoId, inscricaoId, participante } = await reservarOutroEPagar(outraPessoa());
  const job = await db.emailJob.findUniqueOrThrow({ where: { dedupeKey: `INSCRICAO_CONFIRMADA:${inscricaoId}` } });
  expect(job.to).toBe(participante.email);
  expect(job.payloadJson).toMatchObject({ requerCadastro: true, cpfMascarado: mascararCpf(participante.cpf) });
  expect((job.payloadJson as { linkAcesso: string }).linkAcesso).toContain('/cadastro?redirect=');
  await comunicarInscricoesConfirmadas({ inscricaoIds: [inscricaoId], pedidoId, origem: 'PAGAMENTO' }); // repetição
  expect(await db.emailJob.count({ where: { dedupeKey: `PEDIDO_CONFIRMADO_RESUMO:${pedidoId}` } })).toBe(1);
  expect(await db.emailJob.count({ where: { dedupeKey: `INSCRICAO_CONFIRMADA:${inscricaoId}` } })).toBe(1);
});

it('conta elegível: vincula na confirmação e envia magic link', async () => {
  const titular = await criarAtleta();
  const { inscricaoId } = await reservarOutroEPagar(outroPorCpf(titular));
  expect((await db.inscricao.findUniqueOrThrow({ where: { id: inscricaoId } })).usuarioId).toBe(titular.usuario.id);
  const job = await db.emailJob.findUniqueOrThrow({ where: { dedupeKey: `INSCRICAO_CONFIRMADA:${inscricaoId}` } });
  expect(job.payloadJson).not.toHaveProperty('requerCadastro');
  expect((job.payloadJson as { linkAcesso: string }).linkAcesso).toContain('/magic?token=');
});

it('conta com e-mail não verificado: não vincula e recebe o e-mail de quem não tem conta', async () => { /* usuarioId nulo, requerCadastro true */ });

it('pedido só com "Eu" não gera resumo', async () => { /* reserva EU + pagamento → 0 jobs PEDIDO_CONFIRMADO_RESUMO */ });

it('checkout de cortesia usa o mesmo pós-commit', async () => { /* cortesia OUTRO sem conta → job com requerCadastro e um resumo */ });
```
`reservarOutroEPagar(participante)` é helper local: cria cenário e dono, reserva via `/api/pedidos/vincular` e aprova o pagamento (helper de T8). Se a suíte puder verificar o WhatsApp contra o banco (tabela de mensagens usada por `agendarMensagemWhatsapp`), acrescente `count === 0` para a inscrição sem conta; caso contrário, o unitário acima cobre.

- [ ] **Step 2: Rodar e confirmar a falha**

`npx vitest run src/modules/whatsapp/__tests__/agendar-confirmada-sem-conta.test.ts` e `INT src/services/__tests__/confirmacao-terceiro-sem-conta.integration.test.ts` → FAIL.

- [ ] **Step 3: Implementar o serviço**

```ts
import { dbPrimary } from '../config/database.js';
import { env } from '../config/env.js';
import { enqueueEmailJob } from '../queues/email.queue.js';
import { criarTokenMagicLink } from '../modules/auth/magic-link.service.js';
import { notificarInscricaoConfirmada } from '../modules/notificacoes/notificacoes.service.js';
import { agendarMensagemInscricaoConfirmada } from '../modules/whatsapp/whatsapp.service.js';
import { SELECT_TIPO_EXIBICAO, rotuloTipoInscricao, tipoExibicao } from '../modules/tipos-inscricao/tipo-inscricao.js';
import { mascararCpf } from '../utils/cpf.js';
import type { ResumoPedidoEmail } from './email.service.js';
import { reivindicarInscricaoConfirmada } from './participante-conta.service.js';

const falhou = (etapa: string, id: string) => (erro: unknown) =>
  console.error(`[PosConfirmacao] ${etapa}_falhou`, { id, erro: erro instanceof Error ? erro.message : String(erro) });
const PAINEL = '/atleta/inscricoes';

export async function comunicarInscricoesConfirmadas(params: {
  inscricaoIds: string[]; pedidoId: string | null; origem: 'PAGAMENTO' | 'CORTESIA';
}): Promise<void> {
  for (const id of params.inscricaoIds) {
    await reivindicarInscricaoConfirmada(id, 'CONFIRMACAO');
    await Promise.allSettled([
      notificarInscricaoConfirmada(id).catch(falhou('notificacao', id)),
      agendarMensagemInscricaoConfirmada(id).catch(falhou('whatsapp', id)),
      enfileirarEmailInscricaoConfirmada(id).catch(falhou('email_inscricao', id)),
    ]);
  }
  if (params.pedidoId) await enfileirarResumoDoPedido(params.pedidoId).catch(falhou('email_resumo', params.pedidoId));
}

export async function enfileirarEmailInscricaoConfirmada(inscricaoId: string): Promise<void> {
  const db = dbPrimary();
  const dedupeKey = `INSCRICAO_CONFIRMADA:${inscricaoId}`;
  if (await db.emailJob.findUnique({ where: { dedupeKey }, select: { id: true } })) return;
  const i = await db.inscricao.findUnique({
    where: { id: inscricaoId },
    select: { id: true, status: true, email: true, cpf: true, nomeAtleta: true, usuarioId: true, evento: { select: { titulo: true } } },
  });
  if (!i || i.status !== 'CONFIRMADA') return;
  const base = { nome: i.nomeAtleta, nomeEvento: i.evento.titulo };
  const payloadJson = i.usuarioId
    ? { ...base, linkAcesso: await criarTokenMagicLink(i.usuarioId, `${PAINEL}/${i.id}`) }
    : {
        ...base,
        requerCadastro: true,
        linkAcesso: `${env.FRONTEND_URL}/cadastro?redirect=${encodeURIComponent(PAINEL)}`,
        linkLogin: `${env.FRONTEND_URL}/login?redirect=${encodeURIComponent(PAINEL)}`,
        cpfMascarado: mascararCpf(i.cpf),
      };
  await enqueueEmailJob({ type: 'INSCRICAO_CONFIRMADA', to: i.email, dedupeKey, payloadJson });
}

export async function montarResumoDoPedido(pedidoId: string): Promise<{ to: string; resumo: ResumoPedidoEmail } | null> {
  const db = dbPrimary();
  const pedido = await db.pedido.findUnique({
    where: { id: pedidoId },
    select: {
      compradorId: true, valorFinal: true, pagamentoConfirmadoId: true,
      comprador: { select: { nome: true, email: true } },
      evento: { select: { titulo: true } },
      inscricoes: {
        where: { status: 'CONFIRMADA' },
        orderBy: { criadoEm: 'asc' },
        select: { nomeAtleta: true, usuarioId: true, categoria: { select: { nome: true } }, ...SELECT_TIPO_EXIBICAO },
      },
    },
  });
  if (!pedido?.comprador || !pedido.compradorId) return null;
  if (!pedido.inscricoes.some((i) => i.usuarioId !== pedido.compradorId)) return null; // D7: só com terceiro
  const pagamento = pedido.pagamentoConfirmadoId
    ? await db.pagamento.findUnique({ where: { id: pedido.pagamentoConfirmadoId }, select: { valor: true } })
    : null;
  return {
    to: pedido.comprador.email,
    resumo: {
      nomeComprador: pedido.comprador.nome,
      nomeEvento: pedido.evento.titulo,
      valorPagoCentavos: pagamento?.valor ?? (pedido.valorFinal > 0 ? pedido.valorFinal : null),
      linkInscricoes: `${env.FRONTEND_URL}${PAINEL}`,
      inscricoes: pedido.inscricoes.map((i) => ({
        nomeAtleta: i.nomeAtleta,
        tipo: rotuloTipoInscricao(tipoExibicao(i), i.tipoVaga),
        categoria: i.categoria.nome,
        kit: i.kit?.nome ?? null,
        paraOComprador: i.usuarioId === pedido.compradorId,
      })),
    },
  };
}

export async function enfileirarResumoDoPedido(pedidoId: string): Promise<void> {
  const dedupeKey = `PEDIDO_CONFIRMADO_RESUMO:${pedidoId}`;
  if (await dbPrimary().emailJob.findUnique({ where: { dedupeKey }, select: { id: true } })) return;
  const montado = await montarResumoDoPedido(pedidoId);
  if (!montado) return;
  await enqueueEmailJob({ type: 'PEDIDO_CONFIRMADO_RESUMO', to: montado.to, dedupeKey, payloadJson: montado.resumo });
}
```
A conferir no código real: o campo de valor de `Pagamento` (`valor`, em centavos); se `enqueueEmailJob` exige `Prisma.InputJsonValue` no `payloadJson`; e se `SELECT_TIPO_EXIBICAO` já traz `tipoVaga` (traz; não repita a chave). O resumo usa o valor do pagamento confirmado porque, com parcelamento, o cobrado pode passar do `valorFinal`. `enqueueEmailJob` já trata P2002 da `dedupeKey`, então duas confirmações concorrentes geram um job só.

- [ ] **Step 4: Ligar chamadores, worker e WhatsApp**

`payment-confirmation.service.ts`:
```ts
async function posConfirmarInscricoes(inscricoes: InscricaoConfirmada[], pedidoId: string | null) {
  for (const eventoId of new Set(inscricoes.map((i) => i.eventoId))) invalidarCacheRelatorio(eventoId);
  await comunicarInscricoesConfirmadas({ inscricaoIds: inscricoes.map((i) => i.id), pedidoId, origem: 'PAGAMENTO' });
}
```
Na chamada (1055): `await posConfirmarInscricoes(inscricoesConfirmadas, pagamento.pedidoId ?? null)`. Remover imports que ficarem sem uso (`enqueueEmailJob`, `criarTokenMagicLink`, `notificarInscricaoConfirmada`, `agendarMensagemInscricaoConfirmada`), conferindo cada um com `grep` no arquivo.

`checkout-cortesia.service.ts`: o laço 371-382 vira `await comunicarInscricoesConfirmadas({ inscricaoIds: resultado.ids, pedidoId: resultado.pedidoId, origem: 'CORTESIA' })`, mantendo o `Promise.allSettled` de cache e contadores acima. Remover imports sem uso.

`email.worker.ts`: no ramo `INSCRICAO_CONFIRMADA`, payload com `linkLogin?: string; cpfMascarado?: string`, repassados em `options`. Novo ramo:
```ts
} else if (emailJob.type === 'PEDIDO_CONFIRMADO_RESUMO') {
  const p = emailJob.payloadJson as ResumoPedidoEmail;
  providerId = await comTimeout(sendPedidoConfirmadoResumoEmail(emailJob.to, p, emailJob.id), SEND_TIMEOUT_MS);
}
```

`whatsapp.service.ts`, logo após `if (!inscricao || inscricao.status !== 'CONFIRMADA') return;`:
```ts
// Spec D6: participante sem conta recebe só e-mail.
if (!inscricao.usuarioId) return;
```

- [ ] **Step 5: Rodar e confirmar que passa**

`npx vitest run src/modules/whatsapp/__tests__/agendar-confirmada-sem-conta.test.ts` → PASS.
`INT src/services/__tests__/confirmacao-terceiro-sem-conta.integration.test.ts` → PASS.
`INT src/modules/tipos-inscricao/__tests__/vincular.integration.test.ts` → PASS (o fluxo "Eu" continua com magic link, RN5).
`INT src/modules/pedidos/__tests__/inscricao-economica.integration.test.ts` → PASS inteiro, inclusive `permite ao beneficiário ler o ingresso de terceiro…` (o vínculo pós-confirmação liga a inscrição à conta do beneficiário, que tem e-mail verificado e o mesmo CPF e e-mail).
`npm test`, `npx tsc --noEmit`.

---
## E4. Login e conta

### Task 11: Reivindicação no login, cadastro, Google, completar CPF e troca de e-mail

**Files:**
- Modify: `BackEnd/src/modules/auth/session.service.ts` (`emitirSessao` 20-68)
- Modify: `BackEnd/src/modules/auth/auth.routes.ts` (cadastro 398 e 410; completar CPF 721-727 e após o commit ~735; refresh 1060; import 47)
- Modify: `BackEnd/src/modules/auth/identity-policy.service.ts` (134 e import 13)
- Modify: `BackEnd/src/modules/auth/email-change.service.ts` (`confirmEmailChange`, depois do commit)
- Modify: `BackEnd/src/services/cortesia-manual.service.ts` (apagar `vincularCortesiasManuaisAoUsuario` 34-68 e o tipo `CortesiaManualDbClient`; manter as listas e `permiteCortesia*`)
- Modify: `BackEnd/src/services/__tests__/cortesia-manual.service.test.ts` (remover os casos da função apagada)
- Modify: `BackEnd/src/modules/auth/__tests__/identity-flows.integration.test.ts` (mock da linha 22)
- Create: `BackEnd/src/modules/auth/__tests__/session-reivindicacao.test.ts`
- Create: `BackEnd/src/modules/auth/__tests__/reivindicacao-login.integration.test.ts`

Por quê: D3/RN11. `emitirSessao` é o ponto comum de login com senha (538), login com CPF (789), cadastro (410), reset de senha (1175), Google (`google.routes.ts:84`, `identity.routes.ts:51/59`) e magic link (`magic-link.service.ts:100`). O refresh (1060) não reivindica (seria a cada 15 min). Completar CPF e troca de e-mail não emitem sessão e chamam o serviço diretamente. Tudo depois do commit; falha não derruba o login (RN8).

- [ ] **Step 1: Testes que falham**

`session-reivindicacao.test.ts`:
```ts
const reivindicar = vi.fn().mockResolvedValue([]);
vi.mock('../../../services/participante-conta.service.js', () => ({ reivindicarInscricoesDoUsuario: reivindicar }));
vi.mock('../account-security.service.js', () => ({
  identityTransaction: (fn: (tx: unknown) => unknown) => fn({
    usuario: { findUnique: vi.fn().mockResolvedValue({ id: 'u1', authVersion: 0, status: 'ATIVO' }) },
    sessao: { create: vi.fn().mockResolvedValue({ id: 's1' }) },
  }),
  lockAccount: vi.fn(),
  assertAuthVersion: vi.fn(),
}));
const reply = () => ({ setCookie: vi.fn() });
const usuario = { id: 'u1', tipo: 'ATLETA', authVersion: 0 };

it('reivindica inscrições ao emitir sessão, com a origem informada', async () => {
  await emitirSessao(reply(), usuario, false, '1.1.1.1', 'ua');
  expect(reivindicar).toHaveBeenCalledWith('u1', 'LOGIN');
  await emitirSessao(reply(), usuario, false, '1.1.1.1', 'ua', { origemReivindicacao: 'CADASTRO' });
  expect(reivindicar).toHaveBeenLastCalledWith('u1', 'CADASTRO');
});

it('não reivindica no refresh', async () => {
  reivindicar.mockClear();
  await emitirSessao(reply(), usuario, false, '1.1.1.1', 'ua', { method: 'LEGACY', reivindicarInscricoes: false });
  expect(reivindicar).not.toHaveBeenCalled();
});

it('emite a sessão mesmo se a reivindicação rejeitar', async () => {
  reivindicar.mockRejectedValueOnce(new Error('x'));
  await expect(emitirSessao(reply(), usuario, false, '1.1.1.1', 'ua')).resolves.toEqual({ sessaoId: 's1' });
});
```
Use `vi.hoisted` para `reivindicar` se o Vitest reclamar da referência dentro do `vi.mock`. Mocke também `../../utils/jwt.js` se a geração de token exigir segredo de ambiente no teste.

`reivindicacao-login.integration.test.ts`: reaproveite o harness de `identity-flows.integration.test.ts` (app Fastify, `call(path, jar, body)`, limpeza). Cenário comum: conta com senha (`hashPassword`), `emailVerificado: true`, CPF, e uma inscrição `CONFIRMADA` sem conta com o mesmo CPF e e-mail (`criarInscricao({ ..., usuarioId: null, cpf, email })`).
```ts
it('login com senha vincula a inscrição', async () => {
  expect((await call('/login', {}, { email: conta.email, senha: 'SenhaTeste123' })).statusCode).toBe(200);
  expect((await db.inscricao.findUniqueOrThrow({ where: { id: inscricaoId } })).usuarioId).toBe(conta.id);
});
it('magic link consumido vincula (e verifica o e-mail)', async () => {
  // conta com emailVerificado: false; consumirMagicLink(token, { setCookie: vi.fn() } as never, 'ip', 'ua') → vinculada
});
it('completar CPF vincula a inscrição com aquele CPF', async () => {
  // conta sem CPF e com sessão; POST /api/auth/completar-cpf { cpf } → vinculada
});
it('troca de e-mail confirmada vincula a inscrição feita com o novo e-mail', async () => {
  // inscrição com o novo e-mail; cria EmailChangeRequest direto no banco (usuarioId, authVersion, previousEmail = conta.email,
  // novoEmail, proofId único, tokenHash = hashToken(token), expiresAt futuro); confirmEmailChange(token) → vinculada
});
it('refresh não vincula', async () => {
  // login antes de criar a inscrição; cria a inscrição; POST /refresh → continua sem usuarioId
});
```
Limpeza: apagar sessões, tokens de magic link, `emailChangeRequest` e jobs de e-mail criados, além de `limparFixtures()`.

- [ ] **Step 2: Rodar e confirmar a falha**

`npx vitest run src/modules/auth/__tests__/session-reivindicacao.test.ts` e `INT src/modules/auth/__tests__/reivindicacao-login.integration.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

`session.service.ts`:
```ts
import { reivindicarInscricoesDoUsuario, type OrigemReivindicacao } from '../../services/participante-conta.service.js';

export async function emitirSessao(
  reply: any,
  usuario: { id: string; tipo: string; authVersion: number },
  manterConectado: boolean,
  ip: string,
  userAgent: string,
  context: { method?: string; authenticatedAt?: Date; reivindicarInscricoes?: boolean; origemReivindicacao?: OrigemReivindicacao } = {},
) {
  // ... corpo atual até os cookies, sem mudança
  if (context.reivindicarInscricoes !== false) {
    // Spec D3/RN8: depois do commit da sessão; nunca derruba o login.
    await reivindicarInscricoesDoUsuario(usuario.id, context.origemReivindicacao ?? 'LOGIN').catch(() => []);
  }
  return { sessaoId: sessao.id };
}
```
`auth.routes.ts`:
- refresh (1060): `{ method: sessao.authMethod ?? 'LEGACY', authenticatedAt: ..., reivindicarInscricoes: false }`.
- cadastro: apagar o bloco 398-402 (dentro da transação) e passar `origemReivindicacao: 'CADASTRO'` no `emitirSessao` (410). O cadastro já grava `emailVerificado: true` (376), então a conta nova é elegível.
- completar CPF: apagar o bloco 721-727; depois de `invalidarCacheInscricoesUsuario(usuarioId)` (pós-commit), `await reivindicarInscricoesDoUsuario(usuarioId, 'COMPLETAR_CPF');`.
- remover o import de `vincularCortesiasManuaisAoUsuario` (47).

`identity-policy.service.ts`: apagar a linha 134 e o import (13). O Google chega a `emitirSessao` em `identity.routes.ts:51/59`, que reivindica.

`email-change.service.ts`, `confirmEmailChange`, depois de `invalidarCachesSincronizacaoEmailAtleta(...)`:
```ts
await reivindicarInscricoesDoUsuario(result.usuarioId, 'TROCA_EMAIL');
```

`cortesia-manual.service.ts`: apagar `vincularCortesiasManuaisAoUsuario`, `CortesiaManualDbClient` e os imports `normalizeCpf`/`normalizeEmail` se ficarem sem uso. `identity-flows.integration.test.ts:22`: o mock do módulo deixa de declarar `vincularCortesiasManuaisAoUsuario` (mantenha as outras exportações que ele mocka).

- [ ] **Step 4: Rodar e confirmar que passa**

`npx vitest run src/modules/auth/__tests__/session-reivindicacao.test.ts src/services/__tests__/cortesia-manual.service.test.ts` → PASS.
`INT src/modules/auth/__tests__/reivindicacao-login.integration.test.ts` → PASS.
`INT src/modules/auth/__tests__/identity-flows.integration.test.ts` → PASS (regressão dos fluxos de identidade, inclusive a troca de e-mail concorrente).
`npm test`, `npx tsc --noEmit`.

---

## E5. Lista e acesso

### Task 12: `/minhas` e acesso do dono às inscrições do pedido

**Files:**
- Modify: `BackEnd/src/modules/inscricoes/inscricoes.routes.ts` (`resolverAcessoInscricao` 191-216; `/usuario/minhas` 942-956)
- Create: `BackEnd/src/modules/inscricoes/__tests__/terceiro-sem-conta-acesso.integration.test.ts`

Regras: RN9 e RN10. O dono vê em `/minhas` todas as inscrições dos pedidos dele, em qualquer status exceto `RESERVA_EXPIRADA`, menos as transferidas e as removidas do carrinho (o filtro `apenasInscricoesVisiveis` já trata as removidas). `GET /:id`: dono e participante vinculado veem a inscrição e o ingresso; só o dono vê o pagamento (`pedidoDeOutroComprador` já resolve). "Concluir" continua só com a conta vinculada (`findFirst({ id, usuarioId })`, 1826, sem mudança).

- [ ] **Step 1: Teste de integração que falha**

```ts
suite.sequential('inscrição de terceiro sem conta: lista e acesso', () => {
  afterAll(limparFixtures);

  it('/minhas do dono traz CONFIRMADA, RESERVADA e REEMBOLSADA sem conta; não traz transferida nem RESERVA_EXPIRADA', async () => {
    const dono = await criarUsuario('ATLETA');
    const evento = await criarEvento(dono.id);
    const pedidoId = await criarPedido({ eventoId: evento.id, compradorId: dono.id });
    const confirmada = await criarInscricao({ pedidoId, evento, usuarioId: null, status: 'CONFIRMADA' });
    const reservada = await criarInscricao({ pedidoId, evento, usuarioId: null, status: 'RESERVADA' });
    const reembolsada = await criarInscricao({ pedidoId, evento, usuarioId: null, status: 'REEMBOLSADA' });
    const expirada = await criarInscricao({ pedidoId, evento, usuarioId: null, status: 'RESERVA_EXPIRADA' });
    const transferida = await criarInscricao({ pedidoId, evento, usuarioId: null, status: 'CONFIRMADA' });
    await criarTransferencia(transferida); // helper local, no formato dos testes de transferência existentes
    const r = await chamar('GET', '/api/inscricoes/usuario/minhas', { usuario: dono });
    const ids = idsDaResposta(r.body); // copie de pedido-acesso.integration.test.ts:577 o formato da resposta
    expect(ids).toEqual(expect.arrayContaining([confirmada, reservada, reembolsada]));
    expect(ids).not.toContain(expirada);
    expect(ids).not.toContain(transferida);
  });

  it('GET /:id: dono 200 com pagamento; participante vinculado 200 sem pagamento; outra conta 403', async () => {
    // inscrição confirmada sem conta → GET pelo dono: 200, pedidoDeOutroComprador false
    // vincula ao participante (db.update usuarioId) → GET pelo participante: 200, pedidoDeOutroComprador true, sem dados de pagamento
    // terceiro qualquer: 403
  });

  it('GET /:id da inscrição do dono lista a do participante sem conta em ingressosVinculados', async () => {
    // pedido com inscrição do dono (usuarioId = dono) e de terceiro sem conta, ambas CONFIRMADA
  });

  it('concluir: dono não titular recebe 404; participante vinculado consegue', async () => {
    // PATCH /api/inscricoes/:id/concluir
  });
});
```
Se `criarInscricao` com `REEMBOLSADA` cair no filtro de removidas do carrinho, o teste mostra; `isInscricaoRemovidaCarrinhoAudit` só esconde CANCELADA sem pagamento, por isso o teste usa REEMBOLSADA.

- [ ] **Step 2: Rodar e confirmar a falha**

`INT src/modules/inscricoes/__tests__/terceiro-sem-conta-acesso.integration.test.ts` → FAIL (RESERVADA e REEMBOLSADA não aparecem; GET da RESERVADA pelo dono dá 403).

- [ ] **Step 3: Implementar**

`/usuario/minhas`, terceiro item do `OR`:
```ts
{
  pedido: { compradorId: usuarioId },
  status: { not: 'RESERVA_EXPIRADA' },
  transferencias: { none: {} },
  // `{ not: usuarioId }` sozinho exclui NULL no SQL; a inscrição sem conta precisa entrar.
  OR: [{ usuarioId: null }, { usuarioId: { not: usuarioId } }],
},
```
`resolverAcessoInscricao`, ramo do comprador:
```ts
if (
  inscricao.status !== 'RESERVA_EXPIRADA' &&
  inscricao.pedido?.compradorId === usuarioId &&
  !inscricaoJaFoiTransferida(inscricao)
) {
  return ACESSO_COMPRADOR_TERCEIRO;
}
```
Confira o consumidor de `ACESSO_COMPRADOR_TERCEIRO` (142-143, `anexarAcessoInscricao` 231-246) para garantir que a inscrição não confirmada continua sem ingresso/QR: se o ingresso for liberado só por status no frontend, nada muda; se o backend anexa dados do ingresso por acesso, condicione a `CONFIRMADA`.

- [ ] **Step 4: Rodar e confirmar que passa**

`INT src/modules/inscricoes/__tests__/terceiro-sem-conta-acesso.integration.test.ts` → PASS.
Regressão: `INT src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`, `INT` em `listagem-tipo.integration.test.ts` e `inscricao-economica.integration.test.ts` (caminhos via `grep -rl`). Algum teste que afirmava "dono não vê terceiro não confirmado" deve ser atualizado para RN10, citando a Spec no nome do teste.

---
## E6. Frontend

Base: `frontEnd/src/app/eventos/[slug]/inscricao/_components/`. Componentes de teste usam `// @vitest-environment happy-dom` e `@testing-library/react` (exemplo: `SelecaoStep.test.tsx`).

### Task 13: Regras puras do participante (`vinculoRegras.ts`)

**Files:**
- Modify: `vinculoRegras.ts`
- Modify: `__tests__/vinculoRegras.test.ts`

- [ ] **Step 1: Testes que falham**

```ts
const valido: DadosParticipante = {
  nome: "Ana Souza", cpf: "529.982.247-25", email: " Ana@Example.com ", telefone: "(61) 98888-7777",
  dataNascimento: "1992-05-10", sexo: "F", cidade: "Brasília", estado: "DF", autorizacao: true,
};

it("aceita dados completos e monta o corpo OUTRO normalizado", () => {
  expect(validarParticipante(valido)).toBeNull();
  expect(beneficiarioOutro(valido)).toEqual({
    destino: "OUTRO", nome: "Ana Souza", cpf: "52998224725", email: "ana@example.com", telefone: "61988887777",
    dataNascimento: "1992-05-10", sexo: "F", cidade: "Brasília", estado: "DF", autorizacaoTerceiro: true,
  });
});

it.each([
  [{ nome: "" }, "nomeOutro"],
  [{ cpf: "111.111.111-11" }, "cpfOutro"],
  [{ email: "ana@" }, "emailOutro"],
  [{ telefone: "6199" }, "telefoneOutro"],
  [{ dataNascimento: "" }, "nascimentoOutro"],
  [{ sexo: "" }, "sexoOutro"],
  [{ cidade: "B" }, "cidadeOutro"],
  [{ estado: "XX" }, "estadoOutro"],
  [{ autorizacao: false }, "autorizacaoOutro"],
] as const)("aponta %j no campo %s", (alteracao, campo) => {
  expect(validarParticipante({ ...valido, ...alteracao })?.campo).toBe(campo);
});

it("devolve o primeiro erro na ordem do formulário", () => {
  expect(validarParticipante({ ...PARTICIPANTE_VAZIO })?.campo).toBe("nomeOutro");
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

`npx vitest run "src/app/eventos/[slug]/inscricao/_components/__tests__/vinculoRegras.test.ts"` → FAIL.

- [ ] **Step 3: Implementar**

```ts
import { somenteDigitos } from "@/lib/cpf";
import { ESTADOS_BRASILEIROS } from "@/lib/endereco";
import { normalizarSexoSelecionavel, validarDataNascimentoPerfil } from "@/lib/perfil";
import { isCpfValido } from "@/hooks/useCpfLookup";

export type DadosParticipante = {
  nome: string; cpf: string; email: string; telefone: string; dataNascimento: string;
  sexo: string; cidade: string; estado: string; autorizacao: boolean;
};
export const PARTICIPANTE_VAZIO: DadosParticipante = {
  nome: "", cpf: "", email: "", telefone: "", dataNascimento: "", sexo: "", cidade: "", estado: "", autorizacao: false,
};
export type CampoParticipante =
  | "nomeOutro" | "cpfOutro" | "emailOutro" | "telefoneOutro" | "nascimentoOutro"
  | "sexoOutro" | "cidadeOutro" | "estadoOutro" | "autorizacaoOutro";
export type ErroParticipante = { campo: CampoParticipante; mensagem: string };

const EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UFS = new Set(ESTADOS_BRASILEIROS.map((uf) => uf.sigla));

/** Mesma ordem dos campos na tela: o foco vai para o primeiro problema. */
export function validarParticipante(d: DadosParticipante): ErroParticipante | null {
  if (d.nome.trim().length < 3) return { campo: "nomeOutro", mensagem: "Informe o nome completo do atleta." };
  const cpf = somenteDigitos(d.cpf);
  if (!cpf) return { campo: "cpfOutro", mensagem: "Informe o CPF do atleta." };
  if (!isCpfValido(cpf)) return { campo: "cpfOutro", mensagem: "CPF inválido." };
  if (!EMAIL_SIMPLES.test(d.email.trim())) return { campo: "emailOutro", mensagem: "Informe um e-mail válido." };
  if (somenteDigitos(d.telefone).length < 10) return { campo: "telefoneOutro", mensagem: "O telefone precisa ter ao menos 10 dígitos, com o DDD." };
  const erroNascimento = d.dataNascimento ? validarDataNascimentoPerfil(d.dataNascimento) : "Informe a data de nascimento.";
  if (erroNascimento) return { campo: "nascimentoOutro", mensagem: erroNascimento };
  if (!normalizarSexoSelecionavel(d.sexo)) return { campo: "sexoOutro", mensagem: "Selecione o sexo." };
  if (d.cidade.trim().length < 2) return { campo: "cidadeOutro", mensagem: "Informe a cidade." };
  if (!UFS.has(d.estado)) return { campo: "estadoOutro", mensagem: "Selecione o estado." };
  if (!d.autorizacao) return { campo: "autorizacaoOutro", mensagem: "Confirme que você tem autorização desta pessoa." };
  return null;
}

export function beneficiarioOutro(d: DadosParticipante) {
  return {
    destino: "OUTRO" as const, nome: d.nome.trim(), cpf: somenteDigitos(d.cpf), email: d.email.trim().toLowerCase(),
    telefone: somenteDigitos(d.telefone), dataNascimento: d.dataNascimento, sexo: d.sexo,
    cidade: d.cidade.trim(), estado: d.estado, autorizacaoTerceiro: true as const,
  };
}
```
Confirme que `validarDataNascimentoPerfil` devolve `string | null` (mensagem ou nulo; assinatura em `lib/perfil.ts:72`). Se `vinculoRegras.ts` hoje não importa nada, as importações acima não criam ciclo (são todas de `lib`/`hooks`).

- [ ] **Step 4: Rodar e confirmar que passa**

Mesmo comando → PASS.

### Task 14: `CampoFormulario.tsx` e `FormularioParticipante.tsx`

**Files:**
- Create: `CampoFormulario.tsx` (move `Campo`, `CLASSE_CAMPO`, `BORDA_CAMPO` de `VinculoStep.tsx:73-75, 95-105`, sem mudar markup)
- Create: `FormularioParticipante.tsx`
- Create: `__tests__/FormularioParticipante.test.tsx`

Componente apresentacional e controlado:
```ts
type Props = {
  dados: DadosParticipante;
  onAlterar: (alteracao: Partial<DadosParticipante>) => void;
  erroEm: (campo: CampoParticipante) => string | undefined;
  registrar: (campo: CampoParticipante) => (elemento: HTMLElement | null) => void;
  desabilitado: boolean;
};
```
Layout: `<div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">`; nome e e-mail ocupam a linha inteira (`sm:col-span-2`); cada campo dentro de `Campo` (que já usa `min-w-0` e `break-words`). Inputs nativos: nome (`autoComplete="off"`), CPF (`inputMode="numeric"`, `aplicarMascaraCpf`), e-mail (`type="email"`, `autoComplete="off"`), telefone (`type="tel"`, `mascaraTelefone` de `@/lib/telefone`), nascimento (`type="date"` com `min`/`max` de `limiteDataNascimentoMinima/Maxima`, como no ramo EU), sexo (`select` com as mesmas opções do ramo EU), cidade (`input`), UF (`select` com `ESTADOS_BRASILEIROS`, opção vazia "Selecione"). Ids `participante-nome`, `participante-cpf`, etc.; `aria-invalid` e `aria-describedby="<id>-erro"` quando houver erro, como no `Campo` existente; borda por lookup `BORDA_CAMPO[erro ? "invalida" : "normal"]` (classe estática).

Aviso acima dos campos (mesmo estilo do aviso atual da linha ~560): "Vamos enviar a inscrição para este e-mail. Se a pessoa criar uma conta com este e-mail e CPF, a inscrição também aparece na conta dela."

Checkbox de autorização (desmarcado por padrão, RN12), dentro de `label` clicável:
"Declaro que tenho autorização desta pessoa para informar os dados dela nesta inscrição." Erro abaixo com o mesmo padrão de `aria-describedby`.

- [ ] **Step 1: Teste que falha**

```tsx
// @vitest-environment happy-dom
it("renderiza todos os campos com rótulo, checkbox desmarcado e propaga alterações", () => {
  const onAlterar = vi.fn();
  render(<FormularioParticipante dados={PARTICIPANTE_VAZIO} onAlterar={onAlterar} erroEm={() => undefined} registrar={() => () => {}} desabilitado={false} />);
  for (const rotulo of [/nome/i, /cpf/i, /e-mail/i, /telefone/i, /nascimento/i, /sexo/i, /cidade/i, /estado/i]) {
    expect(screen.getByLabelText(rotulo)).toBeTruthy();
  }
  const autorizacao = screen.getByRole("checkbox", { name: /autorização desta pessoa/i }) as HTMLInputElement;
  expect(autorizacao.checked).toBe(false);
  fireEvent.click(autorizacao);
  expect(onAlterar).toHaveBeenCalledWith({ autorizacao: true });
});

it("marca o campo com erro com aria-invalid e descreve a mensagem", () => {
  render(<FormularioParticipante dados={PARTICIPANTE_VAZIO} onAlterar={() => {}} erroEm={(c) => (c === "emailOutro" ? "Informe um e-mail válido." : undefined)} registrar={() => () => {}} desabilitado={false} />);
  const email = screen.getByLabelText(/e-mail/i);
  expect(email.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(email.getAttribute("aria-describedby")!)?.textContent).toBe("Informe um e-mail válido.");
});

it("não usa travessão nos textos", () => {
  const { container } = render(<FormularioParticipante dados={PARTICIPANTE_VAZIO} onAlterar={() => {}} erroEm={() => undefined} registrar={() => () => {}} desabilitado={false} />);
  expect(container.textContent).not.toContain("—");
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

`npx vitest run "src/app/eventos/[slug]/inscricao/_components/__tests__/FormularioParticipante.test.tsx"` → FAIL.

- [ ] **Step 3: Implementar** os dois arquivos conforme acima; no `VinculoStep.tsx`, importar `Campo`, `CLASSE_CAMPO` e `BORDA_CAMPO` de `./CampoFormulario` e apagar as definições locais.

- [ ] **Step 4: Rodar e confirmar que passa**

Mesmo comando → PASS; `npx tsc --noEmit`.

### Task 15: Integração no `VinculoStep`

**Files:**
- Modify: `VinculoStep.tsx`
- Create: `__tests__/VinculoStep.test.tsx`

Mudanças:
- Estado: `const [participante, setParticipante] = useState<DadosParticipante>(PARTICIPANTE_VAZIO)` no lugar de `cpfOutro`; `alterarParticipante = useCallback((a: Partial<DadosParticipante>) => { setParticipante((p) => ({ ...p, ...a })); setErro(null); }, [])` (limpa o erro como os campos atuais fazem). Apagar `cpfOutroInvalido` (a validação passa a ser no envio, por `validarParticipante`).
- `type CampoErro = "cpfEu" | "dataNascimento" | "telefone" | "sexo" | "termo" | "comprovante" | "geral" | CampoParticipante` (o `"cpfOutro"` vem de `CampoParticipante`).
- `escolherDestino(novo)`: se `novo !== destino`, também `setParticipante(PARTICIPANTE_VAZIO)` (trocar EU→OUTRO ou OUTRO→EU nunca reaproveita dados). O botão "Trocar atleta" (~707) troca `setCpfOutro("")` por `setParticipante(PARTICIPANTE_VAZIO)`.
- `montarEntrada`, ramo OUTRO (241-245):
  ```ts
  const erroParticipante = validarParticipante(participante);
  if (erroParticipante) return { ok: false, erro: erroParticipante };
  beneficiario = beneficiarioOutro(participante);
  ```
  A assinatura usada para reaproveitar a `idempotencyKey` já deriva do corpo; dados diferentes geram chave nova, como hoje.
- Erros do servidor no ramo OUTRO, substituindo o `if` das linhas ~366-369:
  ```ts
  const CAMPO_POR_CODIGO_OUTRO: Partial<Record<string, CampoParticipante>> = {
    CPF_INVALIDO: "cpfOutro", CPF_BLOQUEADO: "cpfOutro", INSCRICAO_EVENTO_DUPLICADA: "cpfOutro",
    TELEFONE_INVALIDO: "telefoneOutro", IDADE_MINIMA_EVENTO: "nascimentoOutro",
    AUTORIZACAO_TERCEIRO_OBRIGATORIA: "autorizacaoOutro",
  };
  // ...
  if (destino === "OUTRO" && codigo) {
    const campo = CAMPO_POR_CODIGO_OUTRO[codigo] ?? (codigo.startsWith("EMAIL_") ? "emailOutro" : undefined);
    if (campo) { setErro({ campo, mensagem: mensagemPorCodigo(codigo, mensagem) }); return; }
  }
  ```
  Antes de mapear `INSCRICAO_EVENTO_DUPLICADA` para o campo, confira se o `VinculoStep` (ou o pai) já trata esse código de forma geral; se tratar, mantenha o tratamento atual e não o duplique. `EMAIL_DOMAIN_SUGGESTION` usa a mensagem do servidor (que já traz a sugestão). Mantenha os ramos `USE_PARA_MIM`, `IDADE_MINIMA_MEIA_IDOSO` e `BENEFICIARIO_EU_OUTRA_PESSOA` como estão.
- `mensagemPorCodigo`: remover `CPF_LOOKUP_FAILED` e `PERFIL_TITULAR_INCOMPLETO`. Remover `AVISO_OUTRA_PESSOA`.
- Rádio OUTRO: `descricao="Preencher os dados do atleta"`.
- Bloco OUTRO (559-584) vira `<FormularioParticipante dados={participante} onAlterar={alterarParticipante} erroEm={erroEm} registrar={registrar} desabilitado={enviando} />` (os tipos de `erroEm`/`registrar` aceitam `CampoParticipante` porque `CampoErro` o inclui).
- Perfil de admin/dev/colaborador (`bloquearParaMim`) continua só com OUTRO e passa a preencher o formulário completo.

- [ ] **Step 1: Teste que falha**

```tsx
// @vitest-environment happy-dom
const apiFetch = vi.fn();
vi.mock("@/lib/api", () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));

const resposta = (status: number, corpo: unknown) => ({ ok: status < 300, status, json: async () => corpo });
const selecao = /* SelecaoConfirmada de tipo INTEIRA (sem termo), montada conforme ./tipos */;
const usuario = /* UsuarioLogado ATLETA com perfil completo */;

function preencher(dados: Partial<DadosParticipante> = {}) {
  const d = { nome: "Ana Souza", cpf: "52998224725", email: "ana@example.com", telefone: "61988887777",
    dataNascimento: "1992-05-10", sexo: "F", cidade: "Brasília", estado: "DF", ...dados };
  fireEvent.change(screen.getByLabelText(/nome/i), { target: { value: d.nome } });
  // ... demais campos pelos rótulos; checkbox de autorização clicado só se `autorizar` for verdadeiro
}

it("envia o corpo OUTRO completo com autorizacaoTerceiro e só uma vez no clique duplo", async () => {
  apiFetch.mockResolvedValue(resposta(201, { inscricaoId: "i1", pedido: { id: "p1" } }));
  render(<VinculoStep {...props} />);
  fireEvent.click(screen.getByRole("radio", { name: /outra pessoa/i }));
  preencher();
  fireEvent.click(screen.getByRole("checkbox", { name: /autorização desta pessoa/i }));
  const botao = screen.getByRole("button", { name: /continuar|confirmar/i });
  fireEvent.click(botao); fireEvent.click(botao);
  await waitFor(() => expect(props.onVinculado).toHaveBeenCalled());
  expect(apiFetch).toHaveBeenCalledTimes(1);
  const corpo = JSON.parse(apiFetch.mock.calls[0][1].body);
  expect(corpo.beneficiario).toMatchObject({ destino: "OUTRO", cpf: "52998224725", autorizacaoTerceiro: true, estado: "DF" });
});

it("sem autorização não chama a API e foca o checkbox", async () => {
  // preencher tudo sem marcar o checkbox; clicar → apiFetch não chamado; document.activeElement é o checkbox
});

it("EU e depois OUTRO mostra o formulário vazio", async () => {
  // OUTRO, digitar nome; trocar para EU; voltar para OUTRO → campo nome vazio
});

it("TELEFONE_INVALIDO do servidor marca o campo telefone", async () => {
  apiFetch.mockResolvedValue(resposta(400, { code: "TELEFONE_INVALIDO", error: "Telefone invalido" }));
  // enviar válido → screen.getByLabelText(/telefone/i) com aria-invalid="true"
});
```
Copie a forma de `props` (nomes e tipos de `onVinculado`, `onConflitos`, `onExpirado`, `onVoltar`, `onVoltarEscolherTipo`) de `VinculoStepProps`, e o texto real do botão de envio do JSX. Se o componente chamar outros endpoints na montagem (termos), eles não ocorrem com `INTEIRA`.

- [ ] **Step 2: Rodar e confirmar a falha**

`npx vitest run "src/app/eventos/[slug]/inscricao/_components/__tests__/VinculoStep.test.tsx"` → FAIL.

- [ ] **Step 3: Implementar** as mudanças listadas.

- [ ] **Step 4: Rodar e confirmar que passa**

Mesmo comando → PASS. `npx vitest run "src/app/eventos/[slug]/inscricao"` (regressão de `SelecaoStep`, `useSelecaoReducer`, `vinculoRegras`), `npm run lint`, `npx tsc --noEmit`.

### Task 16: Reembolso oculto para inscrições de terceiros

**Files:**
- Create: `frontEnd/src/app/atleta/inscricoes/regrasInscricao.ts`
- Create: `frontEnd/src/app/atleta/inscricoes/__tests__/regrasInscricao.test.ts`
- Modify: `frontEnd/src/app/atleta/inscricoes/page.tsx` (~521)

Decisão do Pedro: "Solicitar reembolso" continua oculto para o dono nas inscrições de terceiros. Com RN10 o dono passa a ver também RESERVADA/REEMBOLSADA de terceiros; a regra fica num só lugar e também cobre o participante vinculado em pedido de outro comprador (o dinheiro é do dono; reembolso é do admin, RN9).

- [ ] **Step 1: Teste que falha**

```ts
it.each([
  [{ status: "CONFIRMADA" }, true],
  [{ status: "CONFIRMADA", isInscricaoDeTerceiro: true }, false],
  [{ status: "CONFIRMADA", pedidoDeOutroComprador: true }, false],
  [{ status: "RESERVADA" }, false],
])("podeSolicitarReembolso(%j) = %s", (inscricao, esperado) => {
  expect(podeSolicitarReembolso(inscricao)).toBe(esperado);
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

`npx vitest run src/app/atleta/inscricoes/__tests__/regrasInscricao.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

```ts
type InscricaoParaReembolso = { status: string; isInscricaoDeTerceiro?: boolean; pedidoDeOutroComprador?: boolean };

/** Reembolso é pedido só pelo titular que pagou; inscrição de terceiro nunca mostra a opção. */
export function podeSolicitarReembolso(i: InscricaoParaReembolso): boolean {
  return i.status === "CONFIRMADA" && !i.isInscricaoDeTerceiro && !i.pedidoDeOutroComprador;
}
```
`page.tsx:521`: `{podeSolicitarReembolso(inscricao) && (`. Confira que o aviso de terceiro (483-487) continua aparecendo para inscrições não confirmadas de terceiro sem quebrar o layout em 375 px.

- [ ] **Step 4: Rodar e confirmar que passa**

Mesmo comando → PASS; `npm run lint`, `npx tsc --noEmit`.

---

## E7. Verificação final

### Task 17: Verificação integrada

- [ ] **Step 1: Banco local**

`cd BackEnd && npm run local:up && npm run db:verificar-cpf-evento && npm run db:deploy && npm run db:verify-privileges`. Se o script acusar conflito, pare e reporte (não corrija dados).

- [ ] **Step 2: Backend**

`npm test`; `npx prisma generate && npx tsc --noEmit`; `npm run test:docker:up && npm run test:docker:migrate && npm run test:docker:integration`; `npm run test:docker:down`.

- [ ] **Step 3: Frontend**

`cd frontEnd && npm test && npm run lint && npx tsc --noEmit`.

- [ ] **Step 4: Varreduras**

```bash
# sem travessão nos textos alterados (UI e e-mail)
grep -n "—" "frontEnd/src/app/eventos/[slug]/inscricao/_components/FormularioParticipante.tsx" "frontEnd/src/app/eventos/[slug]/inscricao/_components/VinculoStep.tsx" BackEnd/src/services/email.service.ts
# nenhum uso restante do que foi removido
grep -rn "vincularCortesiasManuaisAoUsuario\|criarJobInscricaoPreVinculada\|criarOuEncontrarUsuarioNaConfirmacao\|CPF_LOOKUP_FAILED\|PERFIL_TITULAR_INCOMPLETO" BackEnd/src frontEnd/src
```
O `grep` de travessão no `email.service.ts` pode achar ocorrências antigas fora dos templates alterados; só os trechos tocados por esta funcionalidade precisam estar limpos.

- [ ] **Step 5: Conferência manual (dev local)**

Com `npm run dev` nos dois lados: inscrever "Outra pessoa" sem conta em 375 px (sem rolagem horizontal, foco vai ao primeiro erro, checkbox desmarcado); confirmar com o simulador de pagamento; ver o e-mail no preview/log; ver a inscrição em `/atleta/inscricoes` do dono; criar a conta do participante com o mesmo e-mail e CPF e ver a inscrição aparecer nela.

- [ ] **Step 6: Relatório à sessão principal**

Testes executados e resultados, arquivos alterados, e riscos remanescentes (ver abaixo). Nenhum commit.

---

## Riscos remanescentes a reportar no fim

- **Produção (Pedro):** rodar `db:verificar-cpf-evento:production` antes da M1; se houver duplicata, decidir caso a caso antes de aplicar as migrations.
- **Reservas em andamento no deploy:** reservas OUTRO antigas com `usuarioPreVinculadoId` continuam confirmando pelo caminho antigo (vínculo direto); jobs `INSCRICAO_PRE_VINCULADA` já enfileirados continuam válidos (o worker revalida).
- **WhatsApp (D6):** inscrições sem conta criadas pelo admin e pelo PDV também deixam de receber WhatsApp de confirmação.
- **Importador legado de cortesias** (`cortesias-legado-import.runner.ts:546`): passa a receber P2002 se tentar criar CPF repetido ativo no evento; é script operacional, o erro aparece no log dele.
- **Resumo ao dono** é enviado uma vez por pedido (dedupe); uma confirmação tardia de outra inscrição do mesmo pedido não gera novo resumo.
- **Login um pouco mais lento:** uma consulta e, se houver candidata, um `UPDATE` por inscrição, sempre depois do commit da sessão.

## Auto-revisão de cobertura (Spec → tarefas)

| Spec | Onde |
|---|---|
| D1 dados na `Inscricao` | T6 |
| D2 regra única de vínculo | T7 (fragmento `regra`) |
| D3 momentos do vínculo | T10 (confirmação), T11 (login, cadastro, Google, magic link, completar CPF, troca de e-mail) |
| D4/RN13 sem conta-sombra | T8 |
| D5/RN6 CPF único por evento, e-mail pode repetir | T1, T2, T5, T6 |
| D6 só e-mail para quem não tem conta | T10 (WhatsApp), notificação já ignorava |
| D7 resumo ao dono | T4, T9, T10 |
| D8 cortesias sem conta | T7 (teste lista fixa), T11 (remoção da função antiga) |
| RN1 campos obrigatórios | T6 (schema), T13 (front) |
| RN3 `USE_PARA_MIM`, e-mail do dono permitido | T6 |
| RN4 sem oráculo | T6 (teste de resposta idêntica) |
| RN5 fluxo "Eu" inalterado | T6/T10 (regressão de `vincular.integration`) |
| RN7 idempotência e log de conflito | T7 |
| RN8 falha não derruba nada | T7 (unitário), T10, T11 |
| RN9 permissões | T12, T16 |
| RN10 `/minhas` do dono | T12 |
| RN11 correção no banco e vínculo no login | T11 |
| RN12 autorização | T3, T6, T13-T15 |
| CPF mascarado só no e-mail | T9, T10 |
| Reembolso oculto ao dono | T16 |
