# Vendas em rascunho Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Toda venda nova vira rascunho salvo automaticamente (cliente + 1 serviço); só a confirmação exige as regras completas e gera financeiro; o rascunho pode ser descartado; proposta e negociação do CRM passam a acompanhar a venda confirmada.

**Architecture:** O backend mantém o schema e as constraints atuais (o rascunho só aceita linhas válidas) e acrescenta: registro permanente de números (`sale_order_codes`), regras de confirmação numa função pura (`confirmationIssues`, 422), descarte transacional e um módulo de funções puras do CRM (`crm/proposal-sale-link.ts`) chamado de dentro das transações de venda, na ordem de lock proposta → venda → negociação. O frontend ganha um módulo puro de conversão do formulário (`sale-draft.ts`), um hook de salvamento com uma requisição em voo (`useSaleAutosave`) e um guarda de saída para o menu lateral.

**Tech Stack:** NestJS 12 + Fastify, Drizzle ORM/PostgreSQL, zod, vitest (banco isolado por arquivo de teste), React + Vite + TanStack Query, Playwright com API simulada.

**Spec:** [[GestãoNF - Vendas em rascunho - Spec]]. Os números D01–D32, T01–T14, E01–E15 e CA01–CA11 são os da Spec salva, exceto onde a seção seguinte os substitui.

---

## Decisões que substituem a Spec

Aprovadas pelo Pedro depois da Spec salva. Em conflito, vale esta seção.

1. **D09 revertida: o rascunho não salva dado inválido.**
   - Inválido (bloqueia o salvamento): cliente ausente depois de o rascunho existir; item com quantidade vazia ou ≤ 0, valor unitário vazio ou ≤ 0, desconto negativo ou maior que o bruto, desconto % fora de 0–100; parcela já tocada (ou vinda do servidor) com valor vazio ou ≤ 0, Pendente sem vencimento ou Já recebida sem data; regra tributária que não atende os serviços; "Já recebida" incluída ou alterada sem `finance.receive`.
   - Incompleto permitido (só a confirmação exige): data da venda vazia; nenhum serviço depois de o rascunho existir; nenhuma forma de pagamento; soma das parcelas diferente do total; total zero; cliente ou serviço inativado depois de gravado.
   - Frontend: com campo inválido o salvamento **pausa**; o indicador mostra "Não salvo: corrija <campo>" com botão que leva o foco ao campo; o estado local fica; Voltar, menu lateral e `beforeunload` avisam. Nunca há payload parcial (o PATCH substitui itens e parcelas); só se omite a parcela nunca tocada e sem `id`.
   - Servidor: `createSaleSchema`, `updateSaleSchema` e as constraints **não mudam**; o inválido continua 400 "Dados inválidos".
   - Saem da Spec por consequência: **D18** (totais provisórios), **D20** (contrato só de formato), **D28** (o servidor já recusa regra que não se aplica), **D30** (a prévia de NFS-e já acusa `SALE_NOT_CONFIRMED`), o item "consultar_* toleram nulos" da **D31**, os schemas de rascunho e o tipo de estado da §6, e T01, T05 e T14 como escritos.
2. **D17 e D21 removidas; D22 e D23 mantidas e reduzidas.**
   - Sem `sale_status`, FKs compostas, CHECKs condicionados, `initially_received` ou `tax_profile_id`. A garantia "nenhuma conta a receber de rascunho" fica na estrutura atual (`receivables` só nasce em `confirmInTx` e `updateConfirmed`) mais testes de regressão (Task 7).
   - D22 (`sale_order_codes`) entra como escrita.
   - D23 (descarte): o passo 4 também recusa `receivables` (409 `SALE_HAS_RECEIVABLES`); o passo 8 **não** mexe na proposta (já está ACCEPTED, item 5), só grava o evento informativo `SALE_DRAFT_DISCARDED`.
3. **P1 aprovada (D25):** descartar o próprio rascunho exige `sales.create`; o de outra pessoa, `sales.delete`.
4. **P3: só valores positivos.** Quantidade, valor unitário, desconto (R$ e %) e valor da parcela não aceitam "-", "+" nem "e"; colagem remove o sinal. Quantidade > 0, valor unitário > 0, parcela > 0, desconto ≥ 0. O servidor segue recusando negativo e a confirmação exige valor unitário > 0 (`ITEM_PRICE_REQUIRED`). Ver Q3.
5. **Proposta (substitui D32 e o passo 8 da D23).**
   - Converter cria só o rascunho: proposta **continua ACCEPTED**, evento `SALE_DRAFT_CREATED`, negociação inalterada. Com venda não cancelada da proposta, nova conversão devolve a mesma venda.
   - `sales_source_proposal_uq` vale só para venda não cancelada; `convert`, `get` da proposta e o vínculo exibido ignoram CANCELED.
   - Confirmar a venda: proposta ACCEPTED → CONVERTED (`converted_at`, versão + 1, evento `SALE_CONFIRMED`) dentro de `confirmInTx`. Legada já CONVERTED fica como está.
   - Descartar o rascunho: proposta inalterada, evento informativo `SALE_DRAFT_DISCARDED`.
   - Excluir a venda confirmada: proposta CONVERTED → ACCEPTED (`converted_at` nulo, versão + 1, evento `CONVERSION_REVERTED` com o motivo) na transação do cancelamento; volta a ser convertível.
   - Banco: o gatilho `crm_proposal_freeze_header` aceita CONVERTED → ACCEPTED; `crm_activities_kind_chk` ganha `PROPOSAL_SALE_DRAFT_CREATED`, `PROPOSAL_SALE_DRAFT_DISCARDED`, `PROPOSAL_SALE_CONFIRMED` e `PROPOSAL_CONVERSION_REVERTED`.
   - Tela: rascunho → "Pedido #NNNNN em rascunho, aguardando confirmação." + **Continuar pedido**; confirmada → "Pedido #NNNNN confirmado." + **Abrir pedido**; **Criar pedido** só sem venda vinculada. Configuração: "Marcar negociação como ganha quando o pedido da proposta for confirmado" (nome técnico mantido).
6. **Negociação (substitui P2).**
   - Ganha **só na confirmação**: com a configuração ligada e a negociação ≠ WON, vira WON (`closed_at`) e grava `STATUS_CHANGED { before, after: 'WON' }` com `causeReference = sale:<saleId>`.
   - Na exclusão da venda confirmada, só reverte se estiver WON **e** a última `STATUS_CHANGED` dela tiver `causeReference` `sale:<esta venda>` ou `proposal:<proposta de origem>` (vitória automática legada). Mudança manual depois da vitória: nada é revertido.
   - Destino: `changes.before` da vitória, se for situação válida ≠ WON; senão **QUALIFIED** (fallback). `closed_at` nulo, salvo destino terminal (LOST/DISQUALIFIED recebem `closed_at = now`). `stage_id` não muda. Grava `STATUS_CHANGED { before: 'WON', after }` com `causeReference = sale-cancel:<saleId>`.
   - Ordem de lock em todo fluxo: proposta → venda → negociação (descartar: proposta → venda). O Nero `cancelar_venda` deixa de travar a venda antes de `cancelInTx`.
7. **D24: Excluir só venda confirmada.** `cancelInTx` recusa rascunho com 409 `SALE_IS_DRAFT`; no menu ⋯ do rascunho, "Descartar rascunho" substitui "Excluir".
8. **422 da confirmação** usa a chave `errors` (padrão de `parseInput` e do `ApiError`), com itens `{ code, path, message }`, e a `message` junta as mensagens (o Nero a repassa). Pendências: `CUSTOMER_INACTIVE`, `SOLD_ON_REQUIRED`, `ITEMS_REQUIRED`, `SERVICE_INACTIVE`, `ITEM_PRICE_REQUIRED`, `ITEM_AMOUNT_INCONSISTENT`, `TOTALS_INCONSISTENT`, `TOTAL_NOT_POSITIVE`, `INSTALLMENTS_REQUIRED`, `INSTALLMENTS_SUM_MISMATCH`, `INITIAL_RECEIPT_INVALID`, `INITIAL_RECEIPT_MISSING`.
9. **Saída (R02):** guarda em `components/leave-guard.ts`, consultado por `onClickCapture` no `<aside>` do `WorkspaceLayout`, com `window.confirm("Há alterações não salvas. Sair mesmo assim?")`; o mesmo texto vale para Voltar. Remover anexo (D12) também usa `window.confirm`. Logout e seletor de empresa do cabeçalho não são guardados (aceito); ao desmontar, o editor envia o último estado válido com `keepalive`.
10. **Testes da Spec §8 remapeados:** cada tarefa abaixo lista os casos que cobre; a tabela de cobertura está no Self-review.

## Integração com o CRM atual

- **Task 2.** Partir do gatilho da migração 0050 e acrescentar a transição CONVERTED → ACCEPTED. Preservar o bloqueio para linhas excluídas, as exceções de `deleted_at` e `deleted_by_user_id` para a exclusão lógica e o evento `PROPOSAL_DELETED` no CHECK. Testar a exclusão lógica de proposta emitida e a imutabilidade depois dela.
- **Task 8.** Manter a proteção existente da exclusão de proposta com pedido. Sob o lock da proposta, `ProposalsService.remove` preserva 409 `PROPOSAL_CONVERTED` para convertidas e responde 409 `PROPOSAL_HAS_ACTIVE_SALE` quando existe venda não cancelada, com a mensagem “Esta proposta tem um pedido vinculado e não pode ser excluída.” Atualizar o Swagger da rota. Compartilhar o filtro de vínculo ativo entre `remove`, `get`, `convert` e as listagens da empresa e consolidada. Nessas listagens, `ProposalReadService.page` projeta `hasActiveSale: boolean` por `EXISTS` correlacionado por empresa e proposta na mesma consulta.
- **Tasks 8–10.** Em `convert`, devolver a venda existente sob o lock da proposta. Ao criar, conferir a negociação sem lock e revalidar o arquivamento sob lock depois de criar a venda e antes de gravar o evento. Se arquivada, reverter toda a transação, inclusive a reserva do número. Ao precisar de lock de contato e negociação, adquirir o de contato primeiro para respeitar os locks das FKs de atividade. Na conversão, estabilizar o vínculo do cliente com `FOR SHARE` no contato. Na confirmação e na reversão, obter `FOR KEY SHARE` no contato antes de travar a negociação. Preservar a consistência dessa ordem nos comandos de proposta que gravam atividade. O descarte também atualiza `lastActivityAt` no evento.
- **Task 9.** O Nero pode estornar e excluir um pedido no mesmo lote, em uma transação. Antes de travar a venda, as ferramentas que gravam ou estornam recebimentos respeitam o lock da proposta vinculada. Verificar o lote em concorrência com outra transição.
- **Task 10.** Preservar o resultado em cache da mesma chave de conversão (R03). Se `GET /sales/:id` não localizar a venda, consultar o registro de números pela empresa e `saleId` com `discardedAt` preenchido. Responder 404 `SALE_DRAFT_DISCARDED` quando houver descarte registrado e manter o 404 atual nos demais casos.
- **Task 17.** Para o link direto que recebe `SALE_DRAFT_DISCARDED`, exibir “Este rascunho foi descartado.” e limpar os parâmetros do editor. Após confirmação, exclusão de confirmada, descarte ou detecção de conclusão em outra aba, invalidar `proposal`, `proposal-history`, `proposals`, `crm-opportunities`, `crm-opportunity`, `crm-status-count` e `crm-history` por empresa, além de `['crm', 'overview']`. Os callbacks de recebimento mantêm a invalidação atual.
- **Task 18.** Consumir `hasActiveSale` no `ProposalRowMenu` para desabilitar “Excluir proposta” quando houver vínculo ou a situação for Convertida. Expor a razão a quem usa o teclado. Se a lista estiver desatualizada, exibir o 409 da API e invalidar as duas listagens. Acrescentar `proposal-history` e `crm-history` à atualização após conversão. No `CrmOpportunityModal`, exibir rótulos legíveis para os quatro eventos `PROPOSAL_*` novos.
- **Verificação adicional.** Cobrir exclusão da proposta × conversão, conversão × arquivamento, operações em propostas da mesma negociação, listagem com e sem vínculo e liberação do vínculo após descarte ou cancelamento. Cobrir o GET de rascunho descartado e o de ID desconhecido. No Playwright, conferir o menu de exclusão bloqueado, o 409 com lista desatualizada, os rótulos de histórico e o link direto para rascunho descartado.

## Contratos verificados na revisão

- **Tasks 3–4.** O POST inicial e o PATCH retornam o detalhe da versão gravada na própria transação. A resposta só sai após o commit. O replay da chave de POST preserva o retorno do estado atual. O GET de reconciliação lê cabeçalho e linhas no mesmo snapshot.
- **Tasks 5–6.** A validação de recebimento inicial verifica a parcela, o valor, a data e a duplicidade, como na API anterior. A baixa usa a forma informada no recebimento. Portal e Nero enviam a forma da parcela.
- **Tasks 8–9.** Os eventos de mudança de situação usam o horário da gravação sob o lock da negociação nas duas datas do histórico. Isso preserva a ordem usada por relatórios e pela reversão da última vitória. Verificar a disputa com uma mudança manual entre o começo da transação e o lock da negociação.
- **Tasks 12–13.** A reconciliação do autosave só adota a versão lida se reproduzir o estado enviado, incluindo anexos e escolhas explícitas de tributação. Campos derivados de entradas omitidas não entram nessa comparação. Ao receber um replay de POST com versão mais nova, o editor aplica a mesma verificação antes de retomar a fila. Se já estiver confirmado ou excluído, abre o detalhe. Se ainda for rascunho com edição alheia, preserva o formulário e oferece Recarregar. Uma resposta 404 do GET de reconciliação encerra a sessão do rascunho conforme D11.

## Pendências do Pedro (não bloqueiam as Etapas 1–7)

- **Q1. Dados legados do CRM** (propostas CONVERTED com venda em rascunho ou cancelada; negociações WON por essas conversões). Recomendação: correção única. A Task 19 só é executada com aprovação explícita.
- **Q3. Valor unitário > 0** conflita com propostas (aceitam 0,00 em `backend/src/crm/proposal.schemas.ts`) e com o catálogo (preço sugerido 0 em `backend/src/services/services.schemas.ts`): uma proposta convertida com linha 0,00 fica travada para quem não pode alterar preço. Recomendação: ≥ 0. O Plan implementa > 0; a troca é local, nos pontos marcados `Q3` das Tasks 5 e 12.
- **Q4 (nova). Testes apagados no commit `d9431df`** ("Add: Nova UX na criação de um crm"): ele removeu `backend/tests/*` (inclusive `account-fixture.ts`, `permission-fixtures.ts`, `crm-proposals.test.ts`, `sales-overview.test.ts`) e `frontend/e2e/*`. Este Plan **não restaura** nada: cria arquivos de teste autocontidos. Se o Pedro restaurar a suíte antiga, quatro casos de `crm-proposals.test.ts` contradizem a regra nova e precisam ser ajustados (conversão marca WON; eventos totais = 3; confirmação sem dados dá 400 em vez de 422; filtro por evento `CONVERTED` na colisão de código), e o antigo `frontend/e2e/proposal-sale-review.spec.ts` espera a URL limpa ao abrir o rascunho, o que contraria a D14.

## Antes de começar

- **Não commitar** e **não usar** `git stash`, `git restore` nem `git reset`. Cada tarefa termina em "Deixar no working tree (não commitar)".
- O working tree tem alterações de outras funcionalidades (CRM/agenda/relatórios: `backend/database/src/schema.ts`, `frontend/src/api/client.ts`, a migração não rastreada `0046_remove_crm_meeting_fields.sql` e outras). **Não as reverta nem as inclua no raciocínio.** Antes de editar qualquer arquivo, **releia-o** e localize os trechos **pelo conteúdo citado** (os números de linha são referência e podem ter mudado).
- Banco local: `npm run infra:up` (Postgres e Redis via Docker; `.env` na raiz com `DATABASE_URL`). Os testes de backend criam e apagam um banco `gestaonf_drafts_test_<hex>` por arquivo.
- Comandos (na raiz do repositório):
  - um arquivo de teste: `npm run test -w @gestaonf/api -- tests/<arquivo>.test.ts`
  - um caso: acrescente `-t "<nome do caso>"`
  - tipos: `npm run backend:typecheck`, `npm run db:typecheck`, `npm run frontend:typecheck`
  - migração: `npm run db:generate -w backend/database -- --name=sale_drafts` e `npm run db:check`
  - e2e: terminal 1 `npm run frontend:dev` (porta 3001); terminal 2 `npm run test:e2e -w frontend -- e2e/<arquivo>.spec.ts`
- O frontend não tem executor de testes unitários (só Playwright). Os módulos puros do frontend são verificados por `frontend:typecheck` e pelos e2e da Task 15; adicionar vitest ao frontend fica como recomendação separada.

## Mapa de arquivos

**Backend – criar**
- `backend/tests/sale-drafts-harness.ts`: banco isolado com migrações, app Nest, JWT, seed e permissões (substitui as fixtures apagadas, Q4).
- `backend/tests/sale-drafts-schema.test.ts`: migração (backfill do registro, FK).
- `backend/tests/sale-confirmation-rules.test.ts`: função pura `confirmationIssues`.
- `backend/tests/sale-drafts.test.ts`: criação, rascunho, confirmação, financeiro, descarte, cancelamento.
- `backend/tests/proposal-sale-link.test.ts`: proposta e negociação seguindo a venda.
- `backend/database/drizzle/00NN_sale_drafts.sql` (+ snapshot e journal gerados): próxima numeração livre (hoje 0051; confirme com `ls backend/database/drizzle`).
- `backend/src/sales/sale-confirmation-rules.ts`: `confirmationIssues` (dona das regras da confirmação).
- `backend/src/crm/proposal-sale-link.ts`: lock e evento da proposta, confirmar, descartar e reverter (funções que recebem a transação; sem injeção, para não criar ciclo CRM ↔ Vendas).

**Backend – modificar**
- `backend/database/src/schema.ts`: `saleOrderCodes`, FK de `sales`, índice parcial, `crm_activities_kind_chk`.
- `backend/src/sales/sales-codes.ts`: `ORDER_CODE_TAKEN`.
- `backend/src/sales/sales.service.ts`: criação com registro, `update` (OS, serviços gravados, `finance.receive` por diferença), `confirmInTx`, `cancelInTx`, `discardDraft`, remoção de `updateWorkOrder`.
- `backend/src/sales/sales.controller.ts` e `sales.schemas.ts`: rota de descarte, `discardSaleSchema`, remoção da rota e do schema de OS.
- `backend/src/files/files.service.ts`: `releaseSaleFilesInTx`.
- `backend/src/crm/proposals.service.ts`: conversão sem CONVERTED/WON, consultas ignorando CANCELED, `event` delegando ao módulo novo.
- `backend/src/assistant/tools/payment-operations.ts`: `cancelar_venda` sem lock prévio e com descrição nova.
- `backend/src/support/help/portal-servicos.md`, `financeiro.md`, `permissoes-e-acesso.md`, `emitir-nfse.md`, `propostas.md`, `crm.md`.

**Frontend – criar**
- `frontend/src/components/leave-guard.ts`: guarda de saída (um por vez).
- `frontend/src/features/sales/sale-draft.ts`: tipos das linhas, cálculos, validação de linha, `toDraftRequest`, `draftKey`, `sameDraft`, `serverFieldId`, bloqueio de sinal.
- `frontend/src/features/sales/useSaleAutosave.ts`: fila de uma requisição em voo e estados do indicador.
- `frontend/src/features/sales/SaleDiscardDialog.tsx`: confirmação do descarte.
- `frontend/e2e/sale-drafts.spec.ts` e `frontend/e2e/proposal-linked-sale.spec.ts`.

**Frontend – modificar**
- `frontend/src/api/client.ts`: `soldOn` nulo, `createdByUserId`, `ApiIssue.code`, `discardSale`, `keepalive`.
- `frontend/src/components/WorkspaceLayout.tsx`: `onClickCapture` no `<aside>`.
- `frontend/src/features/sales/sale-permissions.ts`, `SaleActionsMenu.tsx`, `SaleDetailPanel.tsx`, `SalesPage.tsx`, `SaleEditor.tsx`, `sales.css`.
- `frontend/src/features/files/SaleAttachments.tsx`: confirmação ao remover.
- `frontend/src/features/crm/ProposalEditor.tsx` e `ProposalsPage.tsx`.

## Etapas

| Etapa | Tasks | Risco |
|---|---|---|
| 1. Base de testes e banco | 1–2 | migração escrita à mão |
| 2. Venda: criação, rascunho e confirmação | 3–7 | dinheiro, concorrência |
| 3. CRM seguindo a venda | 8–9 | locks, regra comercial |
| 4. Descarte | 10 | exclusão irreversível |
| 5. Frontend: base | 11–14 | contrato com a API |
| 6. Frontend: editor e Portal | 15–17 | estado e acessibilidade |
| 7. CRM no frontend | 18 | texto e vínculo |
| 8. Correção de dados legados (condicional, Q1) | 19 | dados de produção |
| 9. Ajuda do produto | 20 | texto |
| 10. Verificação final | 21 | — |

---

## Etapa 1 – Base de testes e banco

### Task 1: Harness de testes de integração

**Files:**
- Create: `backend/tests/sale-drafts-harness.ts`
- Create: `backend/tests/sale-drafts-schema.test.ts`

Padrão reproduzido do antigo `backend/tests/sales-overview.test.ts` (ver `git show d9431df~1:backend/tests/sales-overview.test.ts`): banco criado por arquivo, migrações lidas de `backend/database/drizzle`, `DatabaseService` substituído, JWT HS256 assinado no teste.

- [x] **Step 1: Criar o harness**

```ts
// backend/tests/sale-drafts-harness.ts
import 'reflect-metadata';
import { Global, Module, type Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { SignJWT } from 'jose';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { sql } from 'drizzle-orm';
import { vi } from 'vitest';
import * as s from '@gestaonf/database/schema';
import { closure, type PermissionKey } from '@gestaonf/permissions';
import { DatabaseService } from '../src/database/database.module.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

export type TestDb = ReturnType<typeof drizzle<typeof s>>;
const SECRET = 'sale-drafts-isolated-test-secret-with-32-chars';
const NAME = /^gestaonf_drafts_test_[a-f0-9]{12}$/;

/** Banco isolado. `holdLast` deixa as N últimas migrações para o teste aplicar depois de semear dados legados. */
export async function createTestDatabase(options: { holdLast?: number } = {}) {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  const name = `gestaonf_drafts_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const admin = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  await admin.unsafe(`CREATE DATABASE "${name}"`);
  const url = new URL(databaseUrl); url.pathname = `/${name}`;
  const client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  const migrations = readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) });
  const held = migrations.splice(migrations.length - (options.holdLast ?? 0));
  for (const migration of migrations) for (const statement of migration.sql) await client.unsafe(statement);
  const db: TestDb = drizzle(client, { schema: s });
  return {
    db,
    applyHeldMigrations: async () => { for (const migration of held) for (const statement of migration.sql) await client.unsafe(statement); },
    drop: async () => {
      await client.end();
      if (!NAME.test(name)) throw new Error('Banco isolado inválido');
      await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    },
  };
}

export async function startApp(db: TestDb, modules: Type<unknown>[]) {
  @Global() @Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] }) class TestDatabaseModule {}
  @Module({ imports: [TestDatabaseModule, ...modules] }) class TestAppModule {}
  vi.stubEnv('JWT_SECRET', SECRET); vi.stubEnv('R2_ENABLED', 'false');
  const app = await NestFactory.create<NestFastifyApplication>(TestAppModule, new FastifyAdapter(), { logger: false });
  await app.register(cookie); await app.init(); await app.getHttpAdapter().getInstance().ready();
  return app;
}

/** Grava (ou sobrescreve) as permissões do membro na conta, já com as dependências do catálogo. */
export async function grant(db: TestDb, accountId: string, userId: string, keys: readonly PermissionKey[]) {
  const values = { roleLabel: 'COLLABORATOR' as const, permissions: [...closure([...keys])] };
  await db.insert(s.accountMembers).values({ accountId, userId, ...values })
    .onConflictDoUpdate({ target: [s.accountMembers.accountId, s.accountMembers.userId], set: { ...values, version: sql`${s.accountMembers.version} + 1`, updatedAt: new Date() } });
}

export type Seed = { account: string; company: string; owner: string; member: string; other: string; customer: string; service: string };

/** Conta ativa com uma empresa: dono (todas as permissões), `member` (só criar vendas) e `other` (todas as de vendas e financeiro). */
export async function seed(db: TestDb): Promise<Seed> {
  const [owner, member, other] = (await db.insert(s.users).values(['Dono', 'Membro', 'Outro'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
  const [account] = await db.insert(s.accounts).values({ ownerUserId: owner, name: 'Conta de teste', status: 'ACTIVE', requestKey: randomUUID(), requestHash: '0'.repeat(64) }).returning();
  await db.insert(s.accountSubscriptions).values({ accountId: account.id, status: 'ACTIVE', source: 'LEGACY_DEV' });
  const [company] = await db.insert(s.companies).values({ accountId: account.id, tradeName: 'Empresa A' }).returning();
  await db.insert(s.companyUsers).values([{ companyId: company.id, userId: owner, role: 'OWNER' }, { companyId: company.id, userId: member, role: 'COLLABORATOR' }, { companyId: company.id, userId: other, role: 'COLLABORATOR' }]);
  await grant(db, account.id, member, ['sales.access', 'sales.create']);
  await grant(db, account.id, other, ['sales.access', 'sales.create', 'sales.edit', 'sales.delete', 'finance.access', 'finance.receive']);
  const [customer] = await db.insert(s.customers).values({ companyId: company.id, name: 'Cliente A' }).returning();
  const [service] = await db.insert(s.services).values({ companyId: company.id, name: 'Consultoria', suggestedUnitPrice: '100.00' }).returning();
  return { account: account.id, company: company.id, owner, member, other, customer: customer.id, service: service.id };
}

```ts
// continuação de backend/tests/sale-drafts-harness.ts
type Method = 'GET' | 'POST' | 'PATCH';
/** Requisição autenticada pela API real (guards, permissões, parseInput). */
export async function call(app: NestFastifyApplication, as: { userId: string; companyId: string }, method: Method, url: string, body?: unknown, key?: string) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(as.userId).setIssuer('gestaonf').setAudience('gestaonf-api')
    .setIssuedAt().setExpirationTime('5m').sign(new TextEncoder().encode(SECRET));
  return app.inject({ method, url, headers: { authorization: `Bearer ${token}`, 'x-company-id': as.companyId,
    ...(key ? { 'idempotency-key': key } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    ...(body !== undefined ? { payload: JSON.stringify(body) } : {}) });
}
```

- [x] **Step 2: Escrever o teste de fumaça do harness**

```ts
// backend/tests/sale-drafts-schema.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { createTestDatabase, seed, type TestDb } from './sale-drafts-harness.js';

let database: Awaited<ReturnType<typeof createTestDatabase>>, db: TestDb;
beforeAll(async () => { database = await createTestDatabase({ holdLast: 1 }); db = database.db; }, 60_000);
afterAll(async () => { if (database) await database.drop(); });

describe('harness', () => {
  it('cria empresa, membros e catálogo isolados', async () => {
    const data = await seed(db);
    const [company] = await db.select().from(s.companies).where(eq(s.companies.id, data.company));
    expect(company.tradeName).toBe('Empresa A');
  });
});
```

- [x] **Step 3: Rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts-schema.test.ts`
Expected: PASS (1 teste). Se falhar com "DATABASE_URL requerida", rode `npm run infra:up` e confira o `.env` da raiz.

- [x] **Step 4: Deixar no working tree (não commitar)**

### Task 2: Registro de números, índice parcial, eventos e gatilho da proposta

**Files:**
- Modify: `backend/database/src/schema.ts` (antes de `export const sales = pgTable(`; dentro do bloco de `sales`; `crm_activities_kind_chk`)
- Create: `backend/database/drizzle/00NN_sale_drafts.sql` (gerado e completado à mão), snapshot e `_journal.json` gerados
- Test: `backend/tests/sale-drafts-schema.test.ts`

- [x] **Step 1: Escrever os testes que falham**

Acrescente em `backend/tests/sale-drafts-schema.test.ts` (ajuste os imports: `randomUUID` de `node:crypto`; `constraintName` de `../src/sales/sales.service.js`):

```ts
async function legacySale(data: Awaited<ReturnType<typeof seed>>, orderCode: string, status: 'DRAFT' | 'CONFIRMED' | 'CANCELED') {
  const at = new Date('2026-11-01T12:00:00Z');
  const [row] = await db.insert(s.sales).values({ companyId: data.company, customerId: data.customer, orderCode, customerKindSnapshot: 'PF', customerNameSnapshot: 'Cliente A',
    status, soldOn: '2026-11-01', subtotalAmount: '100.00', discountAmount: '0.00', totalAmount: '100.00', createdByUserId: data.owner, idempotencyKey: randomUUID(),
    requestHash: 'a'.repeat(64), confirmedAt: status === 'CONFIRMED' ? at : null, canceledAt: status === 'CANCELED' ? at : null, createdAt: at, updatedAt: at }).returning();
  return row;
}

describe('migração sale_drafts', () => {
  it('preenche o registro com todas as vendas existentes e passa a exigi-lo', async () => {
    const data = await seed(db);
    const rows = [await legacySale(data, '10001', 'DRAFT'), await legacySale(data, '10002', 'CONFIRMED'), await legacySale(data, '10003', 'CANCELED')];
    await database.applyHeldMigrations();
    const registry = await db.select().from(s.saleOrderCodes).where(eq(s.saleOrderCodes.companyId, data.company));
    expect(registry.map(r => [r.orderCode, r.saleId, r.discardedAt]).sort()).toEqual(rows.map(r => [r.orderCode, r.id, null]).sort());
    const failure = await legacySale(data, '10004', 'DRAFT').then(() => null, (error: unknown) => constraintName(error));
    expect(failure).toBe('sales_order_code_registry_fk');
  });
});
```

O teste de fumaça (Task 1) roda antes da migração final e continua válido: as tabelas que o `seed` usa não mudam.

- [x] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts-schema.test.ts`
Expected: FAIL na compilação/execução com `s.saleOrderCodes` indefinido (a tabela ainda não existe no schema).

- [x] **Step 3: Alterar o schema**

Em `backend/database/src/schema.ts`, imediatamente antes de `export const sales = pgTable(` (depois de `companyUsers`, que a FK usa):

```ts
/** Registro permanente dos números de pedido (D22): a venda pode ser apagada (descarte), o número nunca volta a ser sorteado. */
export const saleOrderCodes = pgTable(
  'sale_order_codes',
  {
    companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
    orderCode: char('order_code', { length: 5 }).notNull(),
    saleId: uuid('sale_id').notNull(),
    sourceProposalId: uuid('source_proposal_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    discardedAt: timestamp('discarded_at', { withTimezone: true }),
    discardedByUserId: uuid('discarded_by_user_id'),
  },
  (table) => [
    primaryKey({ name: 'sale_order_codes_pk', columns: [table.companyId, table.orderCode] }),
    foreignKey({ name: 'sale_order_codes_discarded_by_fk', columns: [table.companyId, table.discardedByUserId], foreignColumns: [companyUsers.companyId, companyUsers.userId] }).onDelete('restrict'),
    check('sale_order_codes_code_chk', sql`${table.orderCode} ~ '^[0-9]{5}$'`),
    check('sale_order_codes_discard_chk', sql`(${table.discardedAt} IS NULL) = (${table.discardedByUserId} IS NULL)`),
  ],
);
```

No bloco de restrições de `sales`, troque a linha de `sales_source_proposal_uq` e acrescente a FK do registro logo abaixo de `sales_company_order_code_uq`:

```ts
    unique('sales_company_order_code_uq').on(table.companyId, table.orderCode),
    foreignKey({ name: 'sales_order_code_registry_fk', columns: [table.companyId, table.orderCode], foreignColumns: [saleOrderCodes.companyId, saleOrderCodes.orderCode] }).onDelete('restrict'),
    unique('sales_company_idempotency_key_uq').on(table.companyId, table.idempotencyKey),
    uniqueIndex('sales_source_proposal_uq').on(table.companyId, table.sourceProposalId).where(sql`${table.sourceProposalId} IS NOT NULL AND ${table.status} <> 'CANCELED'`),
```

Em `crm_activities_kind_chk`, acrescente ao fim da lista, depois de `'PROPOSAL_CONVERTED'` (preserve o resto da lista como estiver no arquivo):

```ts
,'PROPOSAL_SALE_DRAFT_CREATED','PROPOSAL_SALE_DRAFT_DISCARDED','PROPOSAL_SALE_CONFIRMED','PROPOSAL_CONVERSION_REVERTED'
```

- [x] **Step 4: Gerar e completar a migração**

Run: `npm run db:generate -w backend/database -- --name=sale_drafts`
Expected: novo arquivo `backend/database/drizzle/00NN_sale_drafts.sql` com `CREATE TABLE "sale_order_codes"`, as FKs, o `DROP INDEX`/`CREATE UNIQUE INDEX "sales_source_proposal_uq"` e a troca de `crm_activities_kind_chk`. Se o arquivo gerado trouxer alterações de **outra** funcionalidade (schema do working tree ainda sem migração), pare e avise o coordenador: não misture.

Edite o SQL gerado:
1. Logo depois do `CREATE TABLE "sale_order_codes" (...)` e **antes** de `ALTER TABLE "sales" ADD CONSTRAINT "sales_order_code_registry_fk"`, insira o preenchimento:

```sql
INSERT INTO "sale_order_codes" ("company_id", "order_code", "sale_id", "source_proposal_id", "created_at")
SELECT "company_id", "order_code", "id", "source_proposal_id", "created_at" FROM "sales";--> statement-breakpoint
```

2. No fim do arquivo, substitua o gatilho da proposta (corpo de `0050_crm_proposal_soft_delete_trigger.sql`, com a transição nova):

```sql
--> statement-breakpoint
CREATE OR REPLACE FUNCTION crm_proposal_freeze_header() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Deleted proposal is immutable' USING ERRCODE = '23514';
  END IF;
  IF OLD.status <> 'DRAFT' AND
    (to_jsonb(NEW) - ARRAY['status','version','updated_at','accepted_at','declined_at','decline_reason','converted_at','deleted_at','deleted_by_user_id']) IS DISTINCT FROM
    (to_jsonb(OLD) - ARRAY['status','version','updated_at','accepted_at','declined_at','decline_reason','converted_at','deleted_at','deleted_by_user_id']) THEN
    RAISE EXCEPTION 'Issued proposal document is immutable' USING ERRCODE = '23514';
  END IF;
  IF NEW.status <> OLD.status AND NOT ((OLD.status = 'DRAFT' AND NEW.status = 'SENT') OR (OLD.status = 'SENT' AND NEW.status IN ('ACCEPTED','DECLINED')) OR (OLD.status = 'ACCEPTED' AND NEW.status = 'CONVERTED') OR (OLD.status = 'CONVERTED' AND NEW.status = 'ACCEPTED')) THEN
    RAISE EXCEPTION 'Invalid proposal transition' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
```

A migração precisa ser a **última** do `_journal.json` (o teste aplica a última depois de semear dados legados). Se outra funcionalidade gerar migração depois desta antes da execução do teste, ajuste o teste para localizar a migração pelo nome.

- [x] **Step 5: Rodar e ver passar**

Run: `npm run db:check` → Expected: sem divergências.
Run: `npm run db:typecheck` → Expected: sem erros.
Run: `npm run test -w @gestaonf/api -- tests/sale-drafts-schema.test.ts` → Expected: PASS (2 testes).

- [x] **Step 6: Deixar no working tree (não commitar)**

---

## Etapa 2 – Venda: criação, rascunho e confirmação

### Task 3: Criação com registro de número

**Files:**
- Modify: `backend/src/sales/sales-codes.ts`
- Modify: `backend/src/sales/sales.service.ts` (`create`, `createDraftInTx`, `createConfirmedInTx`)
- Modify: `backend/src/crm/proposals.service.ts` (`command`)
- Create/Test: `backend/tests/sale-drafts.test.ts`

- [x] **Step 1: Criar o arquivo de testes com a base e os casos da criação**

```ts
// backend/tests/sale-drafts.test.ts
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import { and, count, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { SalesModule } from '../src/sales/sales.module.js';
import { FinanceModule } from '../src/finance/finance.module.js';
import { ReportsModule } from '../src/reports/reports.module.js';
import * as codes from '../src/sales/sales-codes.js';
import { call, createTestDatabase, seed, startApp, type Seed, type TestDb } from './sale-drafts-harness.js';

type SaleJson = { id: string; orderCode: string; version: number; status: string; createdByUserId: string; soldOn: string | null; workOrderNumber: string | null;
  installments: Array<{ id: string; amount: string; paymentMethod: string; initialReceivedOn: string | null }> };
let database: Awaited<ReturnType<typeof createTestDatabase>>, db: TestDb, app: NestFastifyApplication, data: Seed;
beforeAll(async () => { database = await createTestDatabase(); db = database.db; app = await startApp(db, [SalesModule, FinanceModule, ReportsModule]); }, 60_000);
afterAll(async () => { if (app) await app.close(); if (database) await database.drop(); vi.unstubAllEnvs(); });
beforeEach(async () => { data = await seed(db); });
afterEach(() => vi.restoreAllMocks());

const as = (userId = data.owner) => ({ userId, companyId: data.company });
const item = (extra: Record<string, unknown> = {}) => ({ serviceId: data.service, quantity: '1.0000', unitPrice: '100.00', discountAmount: '0.00', ...extra });
const body = (extra: Record<string, unknown> = {}) => ({ customerId: data.customer, items: [item()], installments: [], ...extra });
const ready = { soldOn: '2026-11-20', installments: [{ paymentMethod: 'PIX', amount: '100.00', dueOn: '2026-12-20' }] };
async function createDraft(extra: Record<string, unknown> = {}, userId = data.owner, key = randomUUID()): Promise<SaleJson> {
  const res = await call(app, as(userId), 'POST', '/sales', body(extra), key);
  expect(res.statusCode).toBe(201);
  return res.json();
}
const patch = (id: string, version: number, extra: Record<string, unknown> = {}, userId = data.owner) =>
  call(app, as(userId), 'PATCH', `/sales/${id}`, { ...body(extra), expectedVersion: version });
const confirm = (id: string, version: number, initialReceipts: unknown[] = [], userId = data.owner) =>
  call(app, as(userId), 'POST', `/sales/${id}/confirm`, { expectedVersion: version, initialReceipts });
const salesCount = async () => (await db.select({ n: count() }).from(s.sales).where(eq(s.sales.companyId, data.company)))[0].n;

describe('criação do rascunho', () => {
  it('registra o número junto com a venda', async () => {
    const sale = await createDraft();
    const [row] = await db.select().from(s.saleOrderCodes).where(and(eq(s.saleOrderCodes.companyId, data.company), eq(s.saleOrderCodes.orderCode, sale.orderCode)));
    expect(row).toMatchObject({ saleId: sale.id, sourceProposalId: null, discardedAt: null });
  });
  it('número já registrado é sorteado de novo', async () => {
    const first = await createDraft();
    const free = first.orderCode === '99999' ? '99998' : '99999';
    vi.spyOn(codes, 'orderCode').mockReturnValueOnce(first.orderCode).mockReturnValueOnce(free);
    expect((await createDraft()).orderCode).toBe(free);
  });
  it('POSTs simultâneos com a mesma chave criam uma venda; corpo diferente dá 409', async () => {
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 4 }, () => call(app, as(), 'POST', '/sales', body(), key)));
    expect(new Set(results.map(r => r.json().id)).size).toBe(1);
    expect(await salesCount()).toBe(1);
    expect((await call(app, as(), 'POST', '/sales', body({ notes: 'outro' }), key)).statusCode).toBe(409);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts`
Expected: FAIL. `registra o número...` recebe 500 (a FK `sales_order_code_registry_fk` recusa a venda sem registro).

- [x] **Step 3: Implementar**

`backend/src/sales/sales-codes.ts`, acrescente:

```ts
/** PK de `sale_order_codes`: colisão no sorteio do número do pedido (o registro é inserido antes da venda). */
export const ORDER_CODE_TAKEN = 'sale_order_codes_pk';
```

`backend/src/sales/sales.service.ts`:
- imports: `import { createHash, randomUUID } from 'node:crypto';`; acrescente `saleOrderCodes` ao import de `@gestaonf/database/schema`; troque `import { orderCode, paycodes } from './sales-codes.js';` por `import { ORDER_CODE_TAKEN, orderCode, paycodes } from './sales-codes.js';`.
- em `create`, troque `if (constraintName(error) !== 'sales_company_order_code_uq') throw new ConflictException('Conflito ao registrar pedido');` por:

```ts
        if (constraintName(error) !== ORDER_CODE_TAKEN) throw new ConflictException('Conflito ao registrar pedido');
```

- em `createConfirmedInTx`, troque `constraintName(error) !== 'sales_company_order_code_uq'` por `constraintName(error) !== ORDER_CODE_TAKEN`.
- em `createDraftInTx`, troque o `const [sale] = await tx.insert(sales).values({ companyId, orderCode: orderCode(), ...` por (os demais campos do `values` ficam iguais):

```ts
    const saleId = randomUUID(), code = orderCode();
    // Registro antes da venda (D22): a colisão aparece na PK do registro e o chamador repete o sorteio.
    await tx.insert(saleOrderCodes).values({ companyId, orderCode: code, saleId, sourceProposalId: options.sourceProposalId ?? null });
    const [sale] = await tx.insert(sales).values({ id: saleId, companyId, orderCode: code, customerId: prepared.customer.id,
```

- ainda em `createDraftInTx`, **remova** a linha `if (input.workOrderNumber) await tx.insert(saleReferenceHistory).values({ ... })` (D07: histórico de OS só na confirmação, Task 6).

`backend/src/crm/proposals.service.ts`: no import de `../sales/sales.service.js` mantenha `constraintName`; acrescente `import { ORDER_CODE_TAKEN } from '../sales/sales-codes.js';` e, em `command`, troque `if (constraintName(e) === 'sales_company_order_code_uq') continue;` por:

```ts
        if (constraintName(e) === ORDER_CODE_TAKEN) continue;
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts` → Expected: PASS (3 testes).
Run: `npm run backend:typecheck` → Expected: sem erros (o import de `saleReferenceHistory` continua usado por `update`, `updateConfirmed` e `history`).

- [x] **Step 5: Deixar no working tree (não commitar)**

### Task 4: Salvamento do rascunho (OS, serviços gravados, `finance.receive` por diferença, rota de OS)

**Files:**
- Modify: `backend/src/sales/sales.service.ts` (`update`, `updateWorkOrder`)
- Modify: `backend/src/sales/sales.controller.ts` (rota `:id/work-order-number`)
- Modify: `backend/src/sales/sales.schemas.ts` (`workOrderSchema`)
- Test: `backend/tests/sale-drafts.test.ts`

- [x] **Step 1: Escrever os testes que falham**

```ts
describe('salvamento do rascunho', () => {
  it('aceita incompleto e recusa linha inválida ou negativa com 400', async () => {
    const sale = await createDraft();
    const empty = await patch(sale.id, 1, { items: [], installments: [], soldOn: null });
    expect(empty.statusCode).toBe(200);
    for (const invalid of [{ items: [item({ quantity: '0.0000' })] }, { items: [item({ unitPrice: '-1.00' })] }, { items: [item({ discountAmount: '150.00' })] },
      { installments: [{ paymentMethod: 'PIX', amount: '0.00', dueOn: '2026-12-01' }] }]) {
      expect((await patch(sale.id, 2, invalid)).statusCode).toBe(400);
    }
  });
  it('não grava histórico de OS no rascunho', async () => {
    const sale = await createDraft({ workOrderNumber: 'OS-1' });
    expect((await patch(sale.id, 1, { workOrderNumber: 'OS-2' })).statusCode).toBe(200);
    expect(await db.select().from(s.saleReferenceHistory).where(eq(s.saleReferenceHistory.saleId, sale.id))).toEqual([]);
  });
  it('serviço inativado depois de gravado continua salvável', async () => {
    const sale = await createDraft();
    await db.update(s.services).set({ status: 'INACTIVE' }).where(eq(s.services.id, data.service));
    expect((await patch(sale.id, 1, { notes: 'ok' })).statusCode).toBe(200);
  });
  it('finance.receive só para recebimento incluído ou alterado', async () => {
    const received = { installments: [{ paymentMethod: 'PIX', amount: '100.00', receivedOn: '2026-11-20' }] };
    const sale = await createDraft(received, data.other);
    expect((await patch(sale.id, 1, { ...received, notes: 'sem mexer no recebimento' }, data.member)).statusCode).toBe(200);
    const changed = await patch(sale.id, 2, { installments: [{ paymentMethod: 'PIX', amount: '100.00', receivedOn: '2026-11-21' }] }, data.member);
    expect([changed.statusCode, changed.json().permission]).toEqual([403, 'finance.receive']);
  });
  it('PATCHs simultâneos na mesma versão: um sucesso, o resto VERSION_CONFLICT', async () => {
    const sale = await createDraft();
    const results = await Promise.all(Array.from({ length: 4 }, (_, i) => patch(sale.id, 1, { notes: `n${i}` })));
    expect(results.filter(r => r.statusCode === 200)).toHaveLength(1);
    expect(results.filter(r => r.statusCode === 409).map(r => r.json().code)).toEqual(['VERSION_CONFLICT', 'VERSION_CONFLICT', 'VERSION_CONFLICT']);
  });
  it('a rota de OS foi removida', async () => {
    const sale = await createDraft();
    expect((await call(app, as(), 'PATCH', `/sales/${sale.id}/work-order-number`, { expectedVersion: 1, workOrderNumber: 'OS-9' })).statusCode).toBe(404);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts -t "salvamento do rascunho"`
Expected: FAIL em "não grava histórico de OS" (1 linha gravada), "serviço inativado" (400 "Selecione apenas serviços ativos desta empresa"), "finance.receive" (403 já no primeiro PATCH) e "rota de OS" (200).

- [x] **Step 3: Implementar**

`backend/src/sales/sales.service.ts`, abaixo de `const receivedCount = ...`:

```ts
/**
 * D26: no rascunho, `finance.receive` só vale para "Já recebida" incluída ou alterada (forma, valor ou data) em relação ao gravado.
 * Comparação por multiconjunto: reordenar parcelas não conta como alteração.
 */
function newReceiptCount(stored: ReadonlyArray<{ paymentMethod: string; amount: string; initialReceivedOn: string | null }>, next: CreateSaleInput['installments']) {
  const pool = stored.flatMap(part => part.initialReceivedOn ? [`${part.paymentMethod}|${part.amount}|${part.initialReceivedOn}`] : []);
  let added = 0;
  for (const part of next) {
    if (!('receivedOn' in part)) continue;
    const at = pool.indexOf(`${part.paymentMethod}|${part.amount}|${part.receivedOn}`);
    if (at >= 0) pool.splice(at, 1); else added++;
  }
  return added;
}
```

Em `update`, substitua o trecho do início até a chamada de `prepare` (inclusive) por:

```ts
  async update(actor: Actor, id: string, input: UpdateSaleInput, entry: string) {
    const { companyId, userId } = actor;
    requireAttachmentChange(actor, input.attachmentIds, entry);
    const [previous] = await this.database.db.select({ customerId: sales.customerId, fiscalSeriesId: sales.fiscalSeriesId, status: sales.status, version: sales.version })
      .from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).limit(1);
    if (!previous) throw new NotFoundException('Pedido não encontrado');
    assertDraft(previous, input.expectedVersion);
    // Lido fora do lock: se outra gravação acontecer antes do lock, a versão muda e a transação recusa com VERSION_CONFLICT.
    const stored = await this.database.db.select({ paymentMethod: saleInstallments.paymentMethod, amount: saleInstallments.amount, initialReceivedOn: saleInstallments.initialReceivedOn })
      .from(saleInstallments).where(and(eq(saleInstallments.companyId, companyId), eq(saleInstallments.saleId, id)));
    requireInitialReceipts(actor, newReceiptCount(stored, input.installments), entry);
    const keptItems = await this.database.db.select({ serviceId: saleItems.serviceId, quantity: saleItems.quantity, unitPrice: saleItems.unitPrice, discountAmount: saleItems.discountAmount })
      .from(saleItems).where(and(eq(saleItems.companyId, companyId), eq(saleItems.saleId, id)));
    // D13: serviço já gravado continua aceito mesmo inativado; a confirmação exige ativo.
    const prepared = await this.prepare(input, { actor, entry, keptItems }, { customerId: previous.customerId, fiscalSeriesId: previous.fiscalSeriesId, serviceIds: new Set(keptItems.map((item) => item.serviceId)) });
```

Ainda em `update`, dentro da transação, **remova** o bloco final `if (sale.workOrderNumber !== (input.workOrderNumber ?? null)) await tx.insert(saleReferenceHistory).values({ ... });` (D07).

**Remova** o método `updateWorkOrder` inteiro.

`backend/src/sales/sales.controller.ts`: remova o método `workOrder` com os decorators `@Patch(':id/work-order-number')`, `@RequirePermission('sales.create')` e `@ApiBody(...)`, e tire `workOrderSchema` do import.

`backend/src/sales/sales.schemas.ts`: remova a linha `export const workOrderSchema = ...`.

- [x] **Step 4: Rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts` → Expected: PASS (9 testes).
Run: `npm run backend:typecheck` → Expected: sem erros. Se `receivedCount` acusar não uso, ele continua usado por `createDraftInTx`; não o remova.

- [x] **Step 5: Deixar no working tree (não commitar)**

### Task 5: Regras da confirmação em função pura

**Files:**
- Create: `backend/src/sales/sale-confirmation-rules.ts`
- Create/Test: `backend/tests/sale-confirmation-rules.test.ts`

- [x] **Step 1: Escrever o teste que falha**

```ts
// backend/tests/sale-confirmation-rules.test.ts
import { describe, expect, it } from 'vitest';
import { confirmationIssues, type ConfirmationFacts } from '../src/sales/sale-confirmation-rules.js';

const item = (extra: Partial<ConfirmationFacts['items'][number]> = {}) => ({ serviceActive: true, serviceName: 'Consultoria', quantity: '2.0000', unitPrice: '50.00', discountAmount: '10.00', grossAmount: '100.00', totalAmount: '90.00', ...extra });
const facts = (extra: Partial<ConfirmationFacts> = {}): ConfirmationFacts => ({
  customerActive: true, soldOn: '2026-11-20', totals: { subtotalAmount: '100.00', discountAmount: '10.00', totalAmount: '90.00' },
  items: [item()], installments: [{ id: 'p1', amount: '90.00', initialReceivedOn: null }], initialReceipts: [], ...extra,
});
const codes = (value: ConfirmationFacts) => confirmationIssues(value).map(issue => issue.code);

describe('confirmationIssues', () => {
  it('pedido completo não tem pendências', () => { expect(confirmationIssues(facts())).toEqual([]); });
  it('lista todas as pendências de uma vez, com caminho do campo', () => {
    const issues = confirmationIssues(facts({ customerActive: false, soldOn: null, items: [item({ serviceActive: false, unitPrice: '0.00', grossAmount: '0.00', discountAmount: '0.00', totalAmount: '0.00' })],
      totals: { subtotalAmount: '0.00', discountAmount: '0.00', totalAmount: '0.00' }, installments: [] }));
    expect(issues.map(i => [i.code, i.path])).toEqual([
      ['CUSTOMER_INACTIVE', 'customerId'], ['SOLD_ON_REQUIRED', 'soldOn'], ['SERVICE_INACTIVE', 'items.0'], ['ITEM_PRICE_REQUIRED', 'items.0.unitPrice'],
      ['TOTAL_NOT_POSITIVE', 'items'], ['INSTALLMENTS_REQUIRED', 'installments'],
    ]);
  });
  it('sem serviços e soma diferente', () => {
    expect(codes(facts({ items: [], totals: { subtotalAmount: '0.00', discountAmount: '0.00', totalAmount: '0.00' } }))).toEqual(['ITEMS_REQUIRED', 'INSTALLMENTS_SUM_MISMATCH']);
    expect(codes(facts({ installments: [{ id: 'p1', amount: '80.00', initialReceivedOn: null }] }))).toEqual(['INSTALLMENTS_SUM_MISMATCH']);
  });
  it('valores gravados incoerentes', () => {
    expect(codes(facts({ items: [item({ totalAmount: '95.00' })] }))).toEqual(['ITEM_AMOUNT_INCONSISTENT']);
    expect(codes(facts({ totals: { subtotalAmount: '100.00', discountAmount: '10.00', totalAmount: '95.00' } }))).toEqual(['TOTALS_INCONSISTENT', 'INSTALLMENTS_SUM_MISMATCH']);
  });
  it('recebimento inicial precisa casar com a parcela "Já recebida"', () => {
    const paid = [{ id: 'p1', amount: '90.00', initialReceivedOn: '2026-11-20' }];
    expect(codes(facts({ installments: paid }))).toEqual(['INITIAL_RECEIPT_MISSING']);
    expect(codes(facts({ installments: paid, initialReceipts: [{ installmentId: 'p1', amount: '90.00', receivedOn: '2026-11-21' }] }))).toEqual(['INITIAL_RECEIPT_INVALID', 'INITIAL_RECEIPT_MISSING']);
    expect(codes(facts({ installments: paid, initialReceipts: [{ installmentId: 'p1', amount: '90.00', receivedOn: '2026-11-20' }] }))).toEqual([]);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/sale-confirmation-rules.test.ts`
Expected: FAIL com "Failed to load url ../src/sales/sale-confirmation-rules.js" (o arquivo não existe).

- [x] **Step 3: Implementar**

```ts
// backend/src/sales/sale-confirmation-rules.ts
import { amount, cents, itemAmounts } from './sales-money.js';

/** Pendência da confirmação (422 SALE_NOT_READY). `path` segue o formato de `parseInput` para o editor achar o campo. */
export type ConfirmationIssue = { code: string; path: string; message: string };
export type ConfirmationFacts = {
  customerActive: boolean;
  soldOn: string | null;
  totals: { subtotalAmount: string; discountAmount: string; totalAmount: string };
  items: Array<{ serviceActive: boolean; serviceName: string; quantity: string; unitPrice: string; discountAmount: string; grossAmount: string; totalAmount: string }>;
  installments: Array<{ id: string; amount: string; initialReceivedOn: string | null }>;
  initialReceipts: Array<{ installmentId: string; amount: string; receivedOn: string }>;
};

const brl = (value: bigint) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) / 100);
function recalculated(item: ConfirmationFacts['items'][number]) {
  try { return itemAmounts(item.quantity, item.unitPrice, item.discountAmount); } catch { return null; }
}

/** Dona das regras de negócio da confirmação (D19): devolve todas as pendências, na ordem do formulário. */
export function confirmationIssues(facts: ConfirmationFacts): ConfirmationIssue[] {
  const issues: ConfirmationIssue[] = [];
  const add = (code: string, path: string, message: string) => { issues.push({ code, path, message }); };
  if (!facts.customerActive) add('CUSTOMER_INACTIVE', 'customerId', 'Escolha um cliente ativo.');
  if (!facts.soldOn) add('SOLD_ON_REQUIRED', 'soldOn', 'Informe a data da venda.');
  if (!facts.items.length) add('ITEMS_REQUIRED', 'items', 'Adicione pelo menos um serviço.');
  let subtotal = 0n, discount = 0n;
  for (const [index, item] of facts.items.entries()) {
    if (!item.serviceActive) add('SERVICE_INACTIVE', `items.${index}`, `O serviço ${item.serviceName} está inativo.`);
    // Q3: para aceitar valor unitário zero, troque "<= 0n" por "< 0n" (e o ponto Q3 da Task 12).
    if (cents(item.unitPrice) <= 0n) add('ITEM_PRICE_REQUIRED', `items.${index}.unitPrice`, `Informe o valor unitário de ${item.serviceName}.`);
    const calculated = recalculated(item);
    if (!calculated || calculated.grossAmount !== item.grossAmount || calculated.totalAmount !== item.totalAmount) {
      add('ITEM_AMOUNT_INCONSISTENT', `items.${index}`, `Revise os valores de ${item.serviceName}.`);
    }
    subtotal += cents(item.grossAmount); discount += cents(item.discountAmount);
  }
  if (amount(subtotal) !== facts.totals.subtotalAmount || amount(discount) !== facts.totals.discountAmount || amount(subtotal - discount) !== facts.totals.totalAmount) {
    add('TOTALS_INCONSISTENT', 'items', 'Os totais do pedido estão inconsistentes. Altere um campo para salvar de novo.');
  }
  const total = cents(facts.totals.totalAmount);
  if (facts.items.length && total <= 0n) add('TOTAL_NOT_POSITIVE', 'items', 'O total do pedido deve ser maior que zero.');
  if (!facts.installments.length) add('INSTALLMENTS_REQUIRED', 'installments', 'Adicione pelo menos uma forma de pagamento.');
  else {
    const distributed = facts.installments.reduce((sum, part) => sum + cents(part.amount), 0n);
    if (distributed !== total) add('INSTALLMENTS_SUM_MISMATCH', 'installments', `A soma das formas de pagamento (${brl(distributed)}) precisa ser igual ao total (${brl(total)}).`);
  }
  const matched = new Set<string>();
  for (const receipt of facts.initialReceipts) {
    const index = facts.installments.findIndex(part => part.id === receipt.installmentId);
    const part = facts.installments[index];
    if (!part || matched.has(part.id) || receipt.amount !== part.amount || !part.initialReceivedOn || receipt.receivedOn !== part.initialReceivedOn) {
      add('INITIAL_RECEIPT_INVALID', index >= 0 ? `installments.${index}` : 'installments', 'Um recebimento informado não corresponde à forma de pagamento salva. Recarregue o pedido.');
      continue;
    }
    matched.add(part.id);
  }
  for (const [index, part] of facts.installments.entries()) {
    if (part.initialReceivedOn && !matched.has(part.id)) add('INITIAL_RECEIPT_MISSING', `installments.${index}`, `Confirme o recebimento ${index + 1}, marcado como já recebido.`);
  }
  return issues;
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/sale-confirmation-rules.test.ts` → Expected: PASS (5 testes).

- [x] **Step 5: Deixar no working tree (não commitar)**

### Task 6: Confirmação com 422, histórico de OS e códigos de conflito

**Files:**
- Modify: `backend/src/sales/sales.service.ts` (`confirmInTx`, imports)
- Test: `backend/tests/sale-drafts.test.ts`

- [x] **Step 1: Escrever os testes que falham**

```ts
describe('confirmação', () => {
  it('pendências: 422 com todas, sem alterar nada', async () => {
    const sale = await createDraft();
    await db.update(s.customers).set({ status: 'INACTIVE' }).where(eq(s.customers.id, data.customer));
    const res = await confirm(sale.id, 1);
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('SALE_NOT_READY');
    expect(res.json().errors.map((issue: { code: string }) => issue.code)).toEqual(['CUSTOMER_INACTIVE', 'SOLD_ON_REQUIRED', 'INSTALLMENTS_REQUIRED']);
    const [row] = await db.select().from(s.sales).where(eq(s.sales.id, sale.id));
    expect([row.status, row.version]).toEqual(['DRAFT', 1]);
    expect(await db.select().from(s.receivables).where(eq(s.receivables.saleId, sale.id))).toEqual([]);
  });
  it('confirmação válida gera contas a receber, baixa e uma linha de histórico de OS', async () => {
    const sale = await createDraft({ soldOn: '2026-11-20', workOrderNumber: 'OS-7', installments: [{ paymentMethod: 'PIX', amount: '100.00', receivedOn: '2026-11-20' }] });
    const part = sale.installments[0];
    const res = await confirm(sale.id, 1, [{ installmentId: part.id, amount: part.amount, paymentMethod: part.paymentMethod, receivedOn: part.initialReceivedOn }]);
    expect([res.statusCode, res.json().status]).toEqual([201, 'CONFIRMED']);
    expect(await db.select().from(s.receivables).where(eq(s.receivables.saleId, sale.id))).toHaveLength(1);
    const history = await db.select().from(s.saleReferenceHistory).where(eq(s.saleReferenceHistory.saleId, sale.id));
    expect(history.map(h => [h.oldWorkOrderNumber, h.newWorkOrderNumber])).toEqual([[null, 'OS-7']]);
  });
  it('versão antiga dá VERSION_CONFLICT e venda confirmada dá SALE_LOCKED', async () => {
    const sale = await createDraft(ready);
    expect((await confirm(sale.id, 9)).json().code).toBe('VERSION_CONFLICT');
    expect((await confirm(sale.id, 1)).statusCode).toBe(201);
    expect((await confirm(sale.id, 2)).json().code).toBe('SALE_LOCKED');
    expect((await patch(sale.id, 2, ready)).json().code).toBe('SALE_LOCKED');
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts -t "confirmação"`
Expected: FAIL. "pendências" recebe 400 ("Informe data, serviços e parcelas para confirmar"); "confirmação válida" encontra 0 linhas de histórico; "versão antiga" recebe `code` indefinido.

- [x] **Step 3: Implementar**

Imports de `backend/src/sales/sales.service.ts`: acrescente `UnprocessableEntityException` ao import de `@nestjs/common` e `import { confirmationIssues } from './sale-confirmation-rules.js';`.

Substitua `confirmInTx` inteiro por:

```ts
  /** Corpo de `confirm`, dentro da transação recebida. As regras de negócio ficam em `confirmationIssues` (D19). */
  async confirmInTx(tx: SalesTx, actor: Actor, id: string, input: ConfirmSaleInput, entry: string) {
    const { companyId, userId } = actor;
    const [sale] = await tx.select().from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).for('update').limit(1);
    if (!sale) throw new NotFoundException('Pedido não encontrado');
    assertDraft(sale, input.expectedVersion);
    await requireMembershipPermission(tx, userId, companyId, 'sales.create', entry);
    requireInitialReceipts(actor, input.initialReceipts.length, entry);
    const [customer] = await tx.select().from(customers).where(and(eq(customers.companyId, companyId), eq(customers.id, sale.customerId))).limit(1);
    const items = await tx.select().from(saleItems).where(and(eq(saleItems.companyId, companyId), eq(saleItems.saleId, id))).orderBy(saleItems.position);
    const installments = await tx.select().from(saleInstallments).where(and(eq(saleInstallments.companyId, companyId), eq(saleInstallments.saleId, id))).orderBy(saleInstallments.number);
    const serviceIds = [...new Set(items.map((item) => item.serviceId))];
    const catalog = serviceIds.length ? await tx.select({ id: services.id, status: services.status }).from(services)
      .where(and(eq(services.companyId, companyId), inArray(services.id, serviceIds))) : [];
    const issues = confirmationIssues({
      customerActive: customer?.status === 'ACTIVE',
      soldOn: sale.soldOn,
      totals: { subtotalAmount: sale.subtotalAmount, discountAmount: sale.discountAmount, totalAmount: sale.totalAmount },
      items: items.map((item) => ({ serviceActive: catalog.some((entry) => entry.id === item.serviceId && entry.status === 'ACTIVE'), serviceName: item.serviceNameSnapshot,
        quantity: item.quantity, unitPrice: item.unitPrice, discountAmount: item.discountAmount, grossAmount: item.grossAmount, totalAmount: item.totalAmount })),
      installments: installments.map((part) => ({ id: part.id, amount: part.amount, initialReceivedOn: part.initialReceivedOn })),
      initialReceipts: input.initialReceipts,
    });
    if (issues.length || !customer) {
      throw new UnprocessableEntityException({ statusCode: 422, code: 'SALE_NOT_READY', message: issues.map((issue) => issue.message).join(' '), errors: issues });
    }
    const codes = paycodes(installments.length);
    for (const [index, part] of installments.entries()) {
      await tx.update(saleInstallments).set({ paycode: codes[index], updatedAt: new Date() }).where(eq(saleInstallments.id, part.id));
      const [receivable] = await tx.insert(receivables).values({ companyId, saleId: id, saleInstallmentId: part.id, originalAmount: part.amount, dueOn: part.dueOn }).returning({ id: receivables.id });
      const initial = input.initialReceipts.find((entry) => entry.installmentId === part.id);
      if (initial) await tx.insert(receivableMovements).values({ companyId, receivableId: receivable.id, kind: 'RECEIPT', amount: initial.amount, paymentMethod: initial.paymentMethod, effectiveOn: initial.receivedOn, createdByUserId: userId });
    }
    await tx.update(sales).set({ status: 'CONFIRMED', customerKindSnapshot: customer.kind, customerNameSnapshot: customer.name,
      customerTaxIdSnapshot: customer.taxId, confirmedAt: new Date(), version: sale.version + 1, updatedAt: new Date(),
    }).where(and(eq(sales.companyId, companyId), eq(sales.id, id)));
    await tx.insert(saleStatusHistory).values({ companyId, saleId: id, fromStatus: 'DRAFT', toStatus: 'CONFIRMED', actorUserId: userId });
    // D07: o histórico de OS começa na confirmação.
    if (sale.workOrderNumber) await tx.insert(saleReferenceHistory).values({ companyId, saleId: id, oldWorkOrderNumber: null, newWorkOrderNumber: sale.workOrderNumber, actorUserId: userId });
  }
```

`itemAmounts` deixa de ser usado em `confirmInTx`, mas continua em `prepare`; mantenha o import.

- [x] **Step 4: Rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts` → Expected: PASS (12 testes).
Run: `npm run backend:typecheck` → Expected: sem erros.

- [x] **Step 5: Deixar no working tree (não commitar)**

### Task 7: Regressão – rascunho fora do Financeiro e dos relatórios (CA01, D01)

**Files:**
- Test: `backend/tests/sale-drafts.test.ts`

Sem código de produção: o teste trava a garantia que a Spec queria no banco (D17 removida). Ele deve **passar já na primeira execução**; se falhar, há vazamento real e a causa precisa ser corrigida antes de seguir.

- [x] **Step 1: Escrever o teste**

```ts
describe('rascunho fora do financeiro (CA01)', () => {
  it('"Já recebida" em rascunho não aparece no Financeiro nem nos relatórios até a confirmação', async () => {
    const sale = await createDraft({ soldOn: '2026-11-20', installments: [{ paymentMethod: 'PIX', amount: '100.00', receivedOn: '2026-11-20' }] });
    const period = 'from=2026-11-01&to=2026-11-30';
    const read = async () => ({
      list: JSON.stringify((await call(app, as(), 'GET', '/finance/receivables')).json()),
      summary: (await call(app, as(), 'GET', '/finance/receivables/summary')).json(),
      detail: (await call(app, as(), 'GET', `/finance/receivables/${sale.id}`)).statusCode,
      receipts: JSON.stringify((await call(app, as(), 'GET', `/reports/service-receipts?${period}`)).json()),
      closed: JSON.stringify((await call(app, as(), 'GET', `/reports/closed-services?${period}`)).json()),
    });
    const before = await read();
    expect([before.list.includes(sale.orderCode), before.detail, before.receipts.includes(sale.orderCode), before.closed.includes(sale.orderCode)]).toEqual([false, 404, false, false]);
    expect(await db.select().from(s.receivables).where(eq(s.receivables.saleId, sale.id))).toEqual([]);
    const part = sale.installments[0];
    expect((await confirm(sale.id, 1, [{ installmentId: part.id, amount: part.amount, paymentMethod: part.paymentMethod, receivedOn: '2026-11-20' }])).statusCode).toBe(201);
    const after = await read();
    expect([after.list.includes(sale.orderCode), after.detail, after.receipts.includes(sale.orderCode), after.closed.includes(sale.orderCode)]).toEqual([true, 200, true, true]);
    expect(after.summary).not.toEqual(before.summary);
  });
});
```

- [x] **Step 2: Rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts -t "fora do financeiro"`
Expected: PASS. Se `before.detail` não for 404, confira `FinanceReadService.detail` (filtro `CONFIRMED`) antes de seguir.

- [x] **Step 3: Deixar no working tree (não commitar)**

---

## Etapa 3 – CRM seguindo a venda

### Task 8: Conversão sem vitória; confirmação converte a proposta e ganha a negociação

**Files:**
- Create: `backend/src/crm/proposal-sale-link.ts`
- Modify: `backend/src/crm/proposals.service.ts` (imports, `event`, `get`, `convert`)
- Modify: `backend/src/sales/sales.service.ts` (`confirmInTx`)
- Create/Test: `backend/tests/proposal-sale-link.test.ts`

- [x] **Step 1: Criar o arquivo de testes com a base e os casos**

```ts
// backend/tests/proposal-sale-link.test.ts
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { CrmModule } from '../src/crm/crm.module.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { OpportunitiesService } from '../src/crm/opportunities.service.js';
import { ProposalsService } from '../src/crm/proposals.service.js';
import { createLeadSchema } from '../src/crm/crm.schemas.js';
import { createProposalSchema } from '../src/crm/proposal.schemas.js';
import { SalesService } from '../src/sales/sales.service.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';
import type { Actor } from '../src/permissions/actor.js';
import { call, createTestDatabase, seed, startApp, type Seed, type TestDb } from './sale-drafts-harness.js';

let database: Awaited<ReturnType<typeof createTestDatabase>>, db: TestDb, app: NestFastifyApplication, data: Seed, owner: Actor;
let proposals: ProposalsService, capture: LeadCaptureService, opportunities: OpportunitiesService, sales: SalesService;
beforeAll(async () => {
  database = await createTestDatabase(); db = database.db; app = await startApp(db, [CrmModule]);
  proposals = app.get(ProposalsService); capture = app.get(LeadCaptureService); opportunities = app.get(OpportunitiesService); sales = app.get(SalesService);
}, 60_000);
afterAll(async () => { if (app) await app.close(); if (database) await database.drop(); vi.unstubAllEnvs(); });
beforeEach(async () => {
  data = await seed(db);
  const actor = await resolveActor(db, data.owner, data.company);
  if (!actor) throw new Error('Titular sem vínculo no teste');
  owner = actor;
});
afterEach(() => vi.restoreAllMocks());

const ctx = () => ({ userId: data.owner, companyId: data.company });
async function accepted() {
  const lead = await capture.create(ctx(), createLeadSchema.parse({ lead: { name: 'João', email: 'joao@example.test' }, interest: { primaryServiceId: data.service } }), randomUUID());
  const created = await proposals.create(ctx(), createProposalSchema.parse({ opportunityId: lead.opportunityId, newCustomer: {}, items: [{ serviceId: data.service, quantity: '1.0000', unitPrice: '100.00' }] }), randomUUID());
  const id = String(created.proposalId);
  await proposals.transition(ctx(), id, 'send', { expectedVersion: 1 }, randomUUID());
  await proposals.transition(ctx(), id, 'accept', { expectedVersion: 2 }, randomUUID());
  return { id, opportunityId: lead.opportunityId, customerId: String(created.customerId) };
}
const convert = async (id: string, expectedVersion = 3) => String((await proposals.convert(ctx(), id, { expectedVersion }, randomUUID(), owner)).saleId);
async function confirmConverted(saleId: string, customerId: string) {
  const draft = await sales.update(owner, saleId, { expectedVersion: 1, customerId, soldOn: '2026-11-20',
    items: [{ serviceId: data.service, quantity: '1.0000', unitPrice: '100.00', discountAmount: '0.00' }],
    installments: [{ paymentMethod: 'PIX', amount: '100.00', dueOn: '2026-12-20' }] }, 'test:confirm');
  return sales.confirm(owner, saleId, { expectedVersion: draft.version, initialReceipts: [] }, 'test:confirm');
}
const proposalRow = async (id: string) => (await db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id)))[0];
const opportunityRow = async (id: string) => (await db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, id)))[0];
const eventTypes = async (id: string) => (await db.select({ type: s.crmProposalEvents.eventType }).from(s.crmProposalEvents).where(eq(s.crmProposalEvents.proposalId, id))).map(e => e.type);
const lastStatusChange = async (opportunityId: string) => (await db.select().from(s.crmActivities)
  .where(and(eq(s.crmActivities.opportunityId, opportunityId), eq(s.crmActivities.kind, 'STATUS_CHANGED'))).orderBy(desc(s.crmActivities.recordedAt), desc(s.crmActivities.id)).limit(1))[0];

describe('conversão e confirmação', () => {
  it('converter cria só o rascunho: proposta ACCEPTED e negociação intacta', async () => {
    const p = await accepted(), saleId = await convert(p.id);
    expect(await proposalRow(p.id)).toMatchObject({ status: 'ACCEPTED', convertedAt: null, version: 3 });
    expect((await opportunityRow(p.opportunityId)).commercialStatus).toBe('NEW');
    expect(await eventTypes(p.id)).toContain('SALE_DRAFT_CREATED');
    expect((await sales.get(data.company, saleId)).status).toBe('DRAFT');
    const [registry] = await db.select().from(s.saleOrderCodes).where(eq(s.saleOrderCodes.saleId, saleId));
    expect(registry.sourceProposalId).toBe(p.id);
  });
  it('conversões simultâneas devolvem a mesma venda', async () => {
    const p = await accepted();
    const ids = await Promise.all(Array.from({ length: 4 }, () => convert(p.id)));
    expect(new Set(ids).size).toBe(1);
  });
  it('confirmar converte a proposta e ganha a negociação, na mesma transação', async () => {
    const p = await accepted(), saleId = await convert(p.id);
    await confirmConverted(saleId, p.customerId);
    const proposal = await proposalRow(p.id);
    expect([proposal.status, proposal.version, proposal.convertedAt !== null]).toEqual(['CONVERTED', 4, true]);
    expect(await eventTypes(p.id)).toContain('SALE_CONFIRMED');
    const opportunity = await opportunityRow(p.opportunityId);
    expect([opportunity.commercialStatus, opportunity.closedAt !== null]).toEqual(['WON', true]);
    expect(await lastStatusChange(p.opportunityId)).toMatchObject({ causeReference: `sale:${saleId}`, changes: { before: 'NEW', after: 'WON' } });
  });
  it('com a configuração desligada a negociação não é ganha', async () => {
    const settings = await proposals.settings(ctx());
    await proposals.updateSettings(ctx(), { expectedVersion: settings.version, winOpportunityOnProposalConversion: false });
    const p = await accepted(), saleId = await convert(p.id);
    await confirmConverted(saleId, p.customerId);
    expect([(await proposalRow(p.id)).status, (await opportunityRow(p.opportunityId)).commercialStatus]).toEqual(['CONVERTED', 'NEW']);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/proposal-sale-link.test.ts`
Expected: FAIL. "converter cria só o rascunho" recebe `status: 'CONVERTED'`; "confirmar converte..." não encontra `SALE_CONFIRMED`.

- [x] **Step 3: Criar `backend/src/crm/proposal-sale-link.ts`**

```ts
// backend/src/crm/proposal-sale-link.ts
import { NotFoundException } from '@nestjs/common';
import { crmActivities, crmOpportunities, crmProposalEvents, crmProposals, crmSettings } from '@gestaonf/database/schema';
import { and, eq } from 'drizzle-orm';
import type { CrmTx } from './crm-normalization.js';
import { proposalCode } from './proposal-money.js';

/**
 * Proposta e negociação seguindo a venda (Plan, itens 5 e 6). Funções que recebem a transação do chamador, sem injeção:
 * Vendas chama o CRM sem ciclo de módulos. Ordem de lock única: proposta → venda → negociação.
 */
export type Proposal = typeof crmProposals.$inferSelect;
export type LinkActor = { companyId: string; userId: string };
export type LinkedSale = { saleId: string; orderCode: string };

export async function lockProposalInTx(tx: CrmTx, companyId: string, proposalId: string): Promise<Proposal> {
  const [proposal] = await tx.select().from(crmProposals).where(and(eq(crmProposals.companyId, companyId), eq(crmProposals.id, proposalId))).for('update').limit(1);
  if (!proposal) throw new NotFoundException('Proposta de origem não encontrada');
  return proposal;
}

async function lockOpportunityInTx(tx: CrmTx, companyId: string, opportunityId: string) {
  const [opportunity] = await tx.select().from(crmOpportunities).where(and(eq(crmOpportunities.companyId, companyId), eq(crmOpportunities.id, opportunityId))).for('update').limit(1);
  if (!opportunity) throw new NotFoundException('Negociação não encontrada');
  return opportunity;
}

/** Ponto único de gravação de evento da proposta: evento imutável, atividade no CRM e última atividade da negociação. */
export async function recordProposalEventInTx(tx: CrmTx, actor: LinkActor, proposal: Proposal, kind: string,
  before: Record<string, unknown> | null, after: Record<string, unknown>, reason?: string | null) {
  const [event] = await tx.insert(crmProposalEvents).values({ companyId: actor.companyId, proposalId: proposal.id, actorType: 'USER', actorUserId: actor.userId, eventType: kind, before, after, reason }).returning();
  await tx.insert(crmActivities).values({ companyId: actor.companyId, contactId: proposal.contactId, opportunityId: proposal.opportunityId, proposalId: proposal.id,
    kind: `PROPOSAL_${kind}`, actorType: 'USER', actorUserId: actor.userId, causeReference: `proposal-event:${event.id}`,
    changes: { proposalCode: proposalCode(proposal.proposalNumber), eventId: event.id, status: proposal.status } });
  await tx.update(crmOpportunities).set({ lastActivityAt: new Date() }).where(and(eq(crmOpportunities.companyId, actor.companyId), eq(crmOpportunities.id, proposal.opportunityId)));
}

/** Sem linha de configuração, vale o padrão da coluna (ligado). */
async function winsOnConfirmation(tx: CrmTx, companyId: string) {
  const [settings] = await tx.select({ win: crmSettings.winOpportunityOnProposalConversion }).from(crmSettings).where(eq(crmSettings.companyId, companyId)).limit(1);
  return settings?.win ?? true;
}

/** Venda de proposta confirmada: ACCEPTED → CONVERTED e, se configurado, negociação Ganha com causa `sale:<id>`. Legada já CONVERTED não muda. */
export async function markProposalSaleConfirmedInTx(tx: CrmTx, actor: LinkActor, proposal: Proposal, sale: LinkedSale) {
  if (proposal.status !== 'ACCEPTED') return;
  const now = new Date();
  const [updated] = await tx.update(crmProposals).set({ status: 'CONVERTED', convertedAt: now, version: proposal.version + 1, updatedAt: now }).where(eq(crmProposals.id, proposal.id)).returning();
  if (await winsOnConfirmation(tx, actor.companyId)) {
    const opportunity = await lockOpportunityInTx(tx, actor.companyId, proposal.opportunityId);
    if (opportunity.commercialStatus !== 'WON') {
      await tx.update(crmOpportunities).set({ commercialStatus: 'WON', closedAt: now, reasonCode: null, reasonText: null, version: opportunity.version + 1, updatedAt: now }).where(eq(crmOpportunities.id, opportunity.id));
      await tx.insert(crmActivities).values({ companyId: actor.companyId, contactId: proposal.contactId, opportunityId: proposal.opportunityId, kind: 'STATUS_CHANGED',
        actorType: 'USER', actorUserId: actor.userId, changes: { before: opportunity.commercialStatus, after: 'WON' }, causeReference: `sale:${sale.saleId}` });
    }
  }
  await recordProposalEventInTx(tx, actor, updated, 'SALE_CONFIRMED', { status: 'ACCEPTED' }, { status: 'CONVERTED', saleId: sale.saleId, orderCode: sale.orderCode });
}
```

- [x] **Step 4: Ajustar `proposals.service.ts`**

- Import de `drizzle-orm`: acrescente `ne`. Acrescente `import { recordProposalEventInTx } from './proposal-sale-link.js';`.
- `event` passa a delegar (mesmo efeito de antes, agora num ponto único):

```ts
  private event(a: CrmAccess, tx: CrmTx, p: Proposal, kind: string, before: Record<string, unknown> | null, after: Record<string, unknown>, reason?: string | null) {
    return recordProposalEventInTx(tx, a, p, kind, before, after, reason);
  }
```

- `get`: no `select` de `sales`, troque o `where` por `and(eq(sales.companyId, a.companyId), eq(sales.sourceProposalId, id), ne(sales.status, 'CANCELED'))`.
- `convert`: na busca de `existing`, use o mesmo filtro com `ne(sales.status, 'CANCELED')`. Depois de `const sale = await this.saleService.createDraftInTx(...)`, **substitua** o `update` para CONVERTED, o bloco `settingsInTx`/vitória e o evento CONVERTED por:

```ts
      // Proposta continua ACCEPTED: vira CONVERTED (e a negociação Ganha) só quando o pedido for confirmado.
      await this.event(a, tx, p, 'SALE_DRAFT_CREATED', { status: p.status }, { status: p.status, saleId: sale.id, orderCode: sale.orderCode });
      return { ...this.result(p), saleId: sale.id, orderCode: sale.orderCode, saleStatus: sale.status, reviewUrl: `/portal-de-servicos?editar=${sale.id}&empresa=${a.companyId}` };
```

`settingsInTx` continua usado por `transition`, `settings` e `updateSettings`; `this.history` continua usado em `create` e `transition`.

- [x] **Step 5: Ligar a confirmação à proposta em `sales.service.ts`**

Imports: `import { lockProposalInTx, markProposalSaleConfirmedInTx } from '../crm/proposal-sale-link.js';`.

No início de `confirmInTx`, troque a leitura da venda por (lock da proposta antes da venda):

```ts
    const { companyId, userId } = actor;
    const [head] = await tx.select({ sourceProposalId: sales.sourceProposalId }).from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).limit(1);
    if (!head) throw new NotFoundException('Pedido não encontrado');
    const proposal = head.sourceProposalId ? await lockProposalInTx(tx, companyId, head.sourceProposalId) : null;
    const [sale] = await tx.select().from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).for('update').limit(1);
```

No fim de `confirmInTx`, depois do histórico de OS:

```ts
    if (proposal) await markProposalSaleConfirmedInTx(tx, { companyId, userId }, proposal, { saleId: id, orderCode: sale.orderCode });
```

- [x] **Step 6: Rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/proposal-sale-link.test.ts` → Expected: PASS (4 testes).
Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts` → Expected: PASS (13 testes).
Run: `npm run backend:typecheck` → Expected: sem erros.

- [x] **Step 7: Deixar no working tree (não commitar)**

### Task 9: Excluir venda confirmada desfaz proposta e negociação; Nero sem lock invertido

**Files:**
- Modify: `backend/src/crm/proposal-sale-link.ts` (`revertProposalConversionInTx`)
- Modify: `backend/src/sales/sales.service.ts` (`cancelInTx`)
- Modify: `backend/src/assistant/tools/payment-operations.ts` (`cancelSaleOperation`)
- Test: `backend/tests/proposal-sale-link.test.ts`, `backend/tests/sale-drafts.test.ts`

- [x] **Step 1: Escrever os testes que falham**

Em `backend/tests/sale-drafts.test.ts`:

```ts
describe('excluir (cancelar)', () => {
  it('rascunho não é cancelado: 409 SALE_IS_DRAFT', async () => {
    const sale = await createDraft();
    const res = await call(app, as(), 'POST', `/sales/${sale.id}/cancel`, { expectedVersion: 1, reason: 'Teste de exclusão' });
    expect([res.statusCode, res.json().code]).toEqual([409, 'SALE_IS_DRAFT']);
  });
});
```


Em `backend/tests/proposal-sale-link.test.ts`:

```ts
async function confirmedFromProposal() {
  const p = await accepted(), saleId = await convert(p.id);
  const confirmed = await confirmConverted(saleId, p.customerId);
  return { ...p, saleId, version: confirmed.version };
}
const cancel = (saleId: string, version: number) => sales.cancel(data.company, saleId, data.owner, version, 'Cliente desistiu');

describe('excluir a venda confirmada da proposta', () => {
  it('proposta volta a ACCEPTED, negociação volta à situação anterior e a proposta pode virar pedido de novo', async () => {
    const p = await confirmedFromProposal();
    await cancel(p.saleId, p.version);
    expect(await proposalRow(p.id)).toMatchObject({ status: 'ACCEPTED', convertedAt: null, version: 5 });
    const [reverted] = await db.select().from(s.crmProposalEvents).where(and(eq(s.crmProposalEvents.proposalId, p.id), eq(s.crmProposalEvents.eventType, 'CONVERSION_REVERTED')));
    expect(reverted.reason).toBe('Cliente desistiu');
    expect(await opportunityRow(p.opportunityId)).toMatchObject({ commercialStatus: 'NEW', closedAt: null });
    expect(await lastStatusChange(p.opportunityId)).toMatchObject({ causeReference: `sale-cancel:${p.saleId}`, changes: { before: 'WON', after: 'NEW' } });
    expect(await convert(p.id, 5)).not.toBe(p.saleId);
  });
  it('mudança manual depois da vitória não é revertida', async () => {
    const p = await confirmedFromProposal();
    const qualified = await opportunities.status(ctx(), p.opportunityId, { expectedVersion: (await opportunityRow(p.opportunityId)).version, status: 'QUALIFIED' });
    await opportunities.status(ctx(), p.opportunityId, { expectedVersion: qualified.version, status: 'WON' });
    await cancel(p.saleId, p.version);
    expect([(await proposalRow(p.id)).status, (await opportunityRow(p.opportunityId)).commercialStatus]).toEqual(['ACCEPTED', 'WON']);
  });
  it('sem situação anterior válida, volta para QUALIFIED', async () => {
    const p = await confirmedFromProposal();
    await db.update(s.crmActivities).set({ changes: { after: 'WON' } }).where(eq(s.crmActivities.causeReference, `sale:${p.saleId}`));
    await cancel(p.saleId, p.version);
    expect(await opportunityRow(p.opportunityId)).toMatchObject({ commercialStatus: 'QUALIFIED', closedAt: null });
  });
  it('vitória automática legada (causa proposal:<id>) também é revertida', async () => {
    const p = await confirmedFromProposal();
    await db.update(s.crmActivities).set({ causeReference: `proposal:${p.id}` }).where(eq(s.crmActivities.causeReference, `sale:${p.saleId}`));
    await cancel(p.saleId, p.version);
    expect((await opportunityRow(p.opportunityId)).commercialStatus).toBe('NEW');
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts -t "excluir"` → Expected: FAIL (200: o rascunho é cancelado).
Run: `npm run test -w @gestaonf/api -- tests/proposal-sale-link.test.ts -t "excluir a venda"` → Expected: FAIL (proposta continua CONVERTED).

- [x] **Step 3: Implementar a reversão em `proposal-sale-link.ts`**

Imports: troque o import de `drizzle-orm` por `import { and, desc, eq } from 'drizzle-orm';` e acrescente `import { terminal } from './crm-normalization.js';` e `import { statuses } from './crm.schemas.js';`.

```ts
const RESTORABLE = new Set<string>(statuses.filter((status) => status !== 'WON'));
/** Fallback quando a vitória não guarda a situação anterior: última situação aberta do funil. */
const FALLBACK_STATUS = 'QUALIFIED';

/**
 * Venda confirmada de proposta excluída: CONVERTED → ACCEPTED e, se a negociação foi ganha automaticamente por esta venda
 * (ou pela conversão legada da mesma proposta) e ninguém mudou a situação depois, ela volta à situação anterior.
 */
export async function revertProposalConversionInTx(tx: CrmTx, actor: LinkActor, proposal: Proposal, sale: LinkedSale, reason: string) {
  if (proposal.status !== 'CONVERTED') return;
  const now = new Date();
  const [updated] = await tx.update(crmProposals).set({ status: 'ACCEPTED', convertedAt: null, version: proposal.version + 1, updatedAt: now }).where(eq(crmProposals.id, proposal.id)).returning();
  await recordProposalEventInTx(tx, actor, updated, 'CONVERSION_REVERTED', { status: 'CONVERTED', saleId: sale.saleId, orderCode: sale.orderCode }, { status: 'ACCEPTED' }, reason);
  const opportunity = await lockOpportunityInTx(tx, actor.companyId, proposal.opportunityId);
  if (opportunity.commercialStatus !== 'WON') return;
  const [last] = await tx.select({ causeReference: crmActivities.causeReference, changes: crmActivities.changes }).from(crmActivities)
    .where(and(eq(crmActivities.companyId, actor.companyId), eq(crmActivities.opportunityId, opportunity.id), eq(crmActivities.kind, 'STATUS_CHANGED')))
    .orderBy(desc(crmActivities.recordedAt), desc(crmActivities.id)).limit(1);
  if (!last || (last.causeReference !== `sale:${sale.saleId}` && last.causeReference !== `proposal:${proposal.id}`)) return;
  const before = last.changes.before;
  const target = typeof before === 'string' && RESTORABLE.has(before) ? before : FALLBACK_STATUS;
  await tx.update(crmOpportunities).set({ commercialStatus: target, closedAt: terminal(target) ? now : null, version: opportunity.version + 1, updatedAt: now, lastActivityAt: now })
    .where(eq(crmOpportunities.id, opportunity.id));
  await tx.insert(crmActivities).values({ companyId: actor.companyId, contactId: proposal.contactId, opportunityId: proposal.opportunityId, kind: 'STATUS_CHANGED',
    actorType: 'USER', actorUserId: actor.userId, changes: { before: 'WON', after: target }, causeReference: `sale-cancel:${sale.saleId}` });
}
```

`reasonCode`/`reasonText` já são nulos numa negociação WON (`crm_opportunities_reason_chk`); um destino LOST/DISQUALIFIED sem motivo é aceito pelo mesmo CHECK.

- [x] **Step 4: `cancelInTx` em `sales.service.ts`**

Acrescente `revertProposalConversionInTx` ao import de `../crm/proposal-sale-link.js` e troque o início do método, até o teste de situação/versão (inclusive), por:

```ts
  async cancelInTx(tx: SalesTx, companyId: string, id: string, userId: string, expectedVersion: number, reason: string) {
    const [head] = await tx.select({ sourceProposalId: sales.sourceProposalId }).from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).limit(1);
    if (!head) throw new NotFoundException('Pedido não encontrado');
    const proposal = head.sourceProposalId ? await lockProposalInTx(tx, companyId, head.sourceProposalId) : null;
    const [sale] = await tx.select().from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).for('update').limit(1);
    if (!sale) throw new NotFoundException('Pedido não encontrado');
    if (sale.status === 'DRAFT') throw new ConflictException({ statusCode: 409, code: 'SALE_IS_DRAFT', message: 'Rascunho não é excluído: use "Descartar rascunho".' });
    if (sale.status === 'CANCELED' || sale.version !== expectedVersion) throw new ConflictException('Pedido não pode ser cancelado nesta versão');
```

No fim do método, depois do `insert` em `saleStatusHistory`:

```ts
    if (proposal) await revertProposalConversionInTx(tx, { companyId, userId }, proposal, { saleId: id, orderCode: sale.orderCode }, reason);
```

- [x] **Step 5: Nero `cancelar_venda` (`payment-operations.ts`)**

Em `cancelSaleOperation.execute`, troque `findSale(tx, ctx.companyId, args.numero_pedido, { lock: true })` por `findSale(tx, ctx.companyId, args.numero_pedido)` e acrescente o comentário: `// Sem lock aqui: cancelInTx trava proposta → venda e confere a versão; travar a venda antes inverteria a ordem.` No fim do texto de `description`, acrescente: ` Rascunho não pode ser cancelado: oriente a usar "Descartar rascunho" no Portal de Serviços.`

- [x] **Step 6: Rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/proposal-sale-link.test.ts` → Expected: PASS (8 testes).
Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts` → Expected: PASS (14 testes).
Run: `npm run backend:typecheck` → Expected: sem erros.

- [x] **Step 7: Deixar no working tree (não commitar)**

---

## Etapa 4 – Descarte

### Task 10: Descartar rascunho (`POST /sales/:id/discard`)

**Files:**
- Modify: `backend/src/files/files.service.ts` (`releaseSaleFilesInTx`, import `ne`)
- Modify: `backend/src/crm/proposal-sale-link.ts` (`recordSaleDraftDiscardedInTx`)
- Modify: `backend/src/sales/sales.service.ts` (`discardDraft`, `Logger`, imports)
- Modify: `backend/src/sales/sales.schemas.ts` (`discardSaleSchema`)
- Modify: `backend/src/sales/sales.controller.ts` (rota)
- Test: `backend/tests/sale-drafts.test.ts`, `backend/tests/proposal-sale-link.test.ts`

- [x] **Step 1: Escrever os testes que falham**

Em `backend/tests/sale-drafts.test.ts`:

```ts
const discard = (id: string, version: number, userId = data.owner) => call(app, as(userId), 'POST', `/sales/${id}/discard`, { expectedVersion: version });
async function attach(saleId: string) {
  const key = randomUUID();
  const [file] = await db.insert(s.storedFiles).values({ companyId: data.company, createdByUserId: data.owner, saleId, requestKey: key, requestHash: '0'.repeat(64),
    fileName: 'nota.pdf', mimeType: 'application/pdf', expectedBytes: 10, sizeBytes: 10, sha256: 'b'.repeat(64), bucket: 'teste', stagingKey: `staging/${key}`,
    objectKey: `objects/${key}`, status: 'READY', expiresAt: new Date(Date.now() + 3_600_000), readyAt: new Date() }).returning();
  return file;
}

describe('descartar rascunho', () => {
  it('apaga a venda e as filhas, entrega os anexos ao worker e não reaproveita o número', async () => {
    const sale = await createDraft(ready);
    const file = await attach(sale.id);
    expect((await discard(sale.id, 1)).statusCode).toBe(204);
    expect(await salesCount()).toBe(0);
    expect(await db.select().from(s.saleItems).where(eq(s.saleItems.saleId, sale.id))).toEqual([]);
    expect(await db.select().from(s.saleInstallments).where(eq(s.saleInstallments.saleId, sale.id))).toEqual([]);
    expect(await db.select().from(s.saleStatusHistory).where(eq(s.saleStatusHistory.saleId, sale.id))).toEqual([]);
    const [stored] = await db.select().from(s.storedFiles).where(eq(s.storedFiles.id, file.id));
    expect([stored.status, stored.saleId, stored.deletedAt !== null]).toEqual(['DELETING', null, true]);
    const [registry] = await db.select().from(s.saleOrderCodes).where(and(eq(s.saleOrderCodes.companyId, data.company), eq(s.saleOrderCodes.orderCode, sale.orderCode)));
    expect([registry.saleId, registry.discardedByUserId, registry.discardedAt !== null]).toEqual([sale.id, data.owner, true]);
    const free = sale.orderCode === '99999' ? '99998' : '99999';
    vi.spyOn(codes, 'orderCode').mockReturnValueOnce(sale.orderCode).mockReturnValueOnce(free);
    expect((await createDraft()).orderCode).toBe(free);
  });
  it('próprio rascunho com Criar vendas; o de outra pessoa exige Excluir venda', async () => {
    const own = await createDraft({}, data.member);
    expect((await discard(own.id, 1, data.member)).statusCode).toBe(204);
    const others = await createDraft();
    const denied = await discard(others.id, 1, data.member);
    expect([denied.statusCode, denied.json().permission]).toEqual([403, 'sales.delete']);
    expect((await discard(others.id, 1, data.other)).statusCode).toBe(204);
  });
  it('versão, situação e rascunho já descartado', async () => {
    const sale = await createDraft(ready);
    expect((await discard(sale.id, 9)).json().code).toBe('VERSION_CONFLICT');
    expect((await confirm(sale.id, 1)).statusCode).toBe(201);
    expect((await discard(sale.id, 2)).json().code).toBe('SALE_LOCKED');
    const draft = await createDraft();
    expect((await discard(draft.id, 1)).statusCode).toBe(204);
    expect((await discard(draft.id, 1)).statusCode).toBe(404);
    expect((await call(app, as(), 'GET', `/sales/${draft.id}`)).statusCode).toBe(404);
  });
  it('descarte concorrente com confirmação e com salvamento: um vence e o estado fica íntegro', async () => {
    const first = await createDraft(ready);
    const [confirmed, discarded] = await Promise.all([confirm(first.id, 1), discard(first.id, 1)]);
    expect([confirmed.statusCode, discarded.statusCode].filter(code => code < 300)).toHaveLength(1);
    const receivables = await db.select().from(s.receivables).where(eq(s.receivables.saleId, first.id));
    expect(receivables).toHaveLength(confirmed.statusCode === 201 ? 1 : 0);
    const second = await createDraft();
    const [saved, gone] = await Promise.all([patch(second.id, 1, { notes: 'x' }), discard(second.id, 1)]);
    expect([saved.statusCode, gone.statusCode].filter(code => code < 300)).toHaveLength(1);
  });
});
```

Em `backend/tests/proposal-sale-link.test.ts`:

```ts
describe('descartar o rascunho da proposta', () => {
  it('proposta continua ACCEPTED, grava o evento informativo e pode virar pedido de novo', async () => {
    const p = await accepted(), saleId = await convert(p.id);
    await sales.discardDraft(owner, saleId, 1, 'test:discard');
    expect(await proposalRow(p.id)).toMatchObject({ status: 'ACCEPTED', version: 3 });
    expect(await eventTypes(p.id)).toContain('SALE_DRAFT_DISCARDED');
    expect((await opportunityRow(p.opportunityId)).commercialStatus).toBe('NEW');
    expect(await convert(p.id)).not.toBe(saleId);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts -t "descartar"` → Expected: FAIL (404 da rota inexistente em vez de 204).
Run: `npm run test -w @gestaonf/api -- tests/proposal-sale-link.test.ts -t "descartar"` → Expected: FAIL (`sales.discardDraft is not a function`; o typecheck também acusa).

- [x] **Step 3: Anexos – `files.service.ts`**

Acrescente `ne` ao import de `drizzle-orm` e, logo depois de `syncSaleInTx`:

```ts
  /** Descarte do rascunho (D23): desvincula os anexos e entrega o objeto no R2 ao worker de limpeza (mesmo padrão da remoção). */
  async releaseSaleFilesInTx(tx: Tx, companyId: string, saleId: string) {
    const now = new Date();
    await tx.update(storedFiles).set({ status: 'DELETING', deletedAt: now, updatedAt: now })
      .where(and(eq(storedFiles.companyId, companyId), eq(storedFiles.saleId, saleId), ne(storedFiles.status, 'DELETED')));
    await tx.update(storedFiles).set({ saleId: null, updatedAt: now }).where(and(eq(storedFiles.companyId, companyId), eq(storedFiles.saleId, saleId)));
  }
```

- [x] **Step 4: Evento informativo – `proposal-sale-link.ts`**

```ts
/** Rascunho de proposta descartado: a proposta não muda (continua ACCEPTED); fica o rastro do pedido apagado. */
export async function recordSaleDraftDiscardedInTx(tx: CrmTx, actor: LinkActor, proposal: Proposal, sale: LinkedSale) {
  await recordProposalEventInTx(tx, actor, proposal, 'SALE_DRAFT_DISCARDED', { saleId: sale.saleId, orderCode: sale.orderCode }, { status: proposal.status });
}
```

- [x] **Step 5: Serviço – `sales.service.ts`**

Imports: acrescente `Logger` ao import de `@nestjs/common`; `nfseDps`, `nfseEmissionRequests`, `nfsePreviews` ao import do schema; `recordSaleDraftDiscardedInTx` ao import de `../crm/proposal-sale-link.js`. Na classe, `private readonly logger = new Logger(SalesService.name);`. Depois de `cancel`:

```ts
  /** Descarte (D03, D23): exclusão física e atômica do rascunho. Lock proposta → venda, como confirmar e cancelar. */
  async discardDraft(actor: Actor, id: string, expectedVersion: number, entry: string) {
    const { companyId, userId } = actor;
    const discarded = await this.database.db.transaction(async (tx) => {
      const [head] = await tx.select({ sourceProposalId: sales.sourceProposalId }).from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).limit(1);
      if (!head) throw new NotFoundException('Pedido não encontrado');
      const proposal = head.sourceProposalId ? await lockProposalInTx(tx, companyId, head.sourceProposalId) : null;
      const [sale] = await tx.select().from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).for('update').limit(1);
      if (!sale) throw new NotFoundException('Pedido não encontrado');
      assertDraft(sale, expectedVersion);
      // D25: o próprio rascunho com Criar vendas; o de outra pessoa com Excluir venda.
      requirePermission(actor, sale.createdByUserId === userId ? 'sales.create' : 'sales.delete', entry);
      const [emission] = await tx.select({ id: nfseEmissionRequests.id }).from(nfseEmissionRequests).where(and(eq(nfseEmissionRequests.companyId, companyId), eq(nfseEmissionRequests.saleId, id))).limit(1);
      const [dps] = await tx.select({ id: nfseDps.id }).from(nfseDps).where(and(eq(nfseDps.companyId, companyId), eq(nfseDps.sourceSaleId, id))).limit(1);
      if (emission || dps) throw new ConflictException({ statusCode: 409, code: 'SALE_HAS_FISCAL_RECORDS', message: 'Este rascunho tem registros fiscais e não pode ser descartado.' });
      const [receivable] = await tx.select({ id: receivables.id }).from(receivables).where(and(eq(receivables.companyId, companyId), eq(receivables.saleId, id))).limit(1);
      if (receivable) throw new ConflictException({ statusCode: 409, code: 'SALE_HAS_RECEIVABLES', message: 'Este rascunho tem contas a receber e não pode ser descartado.' });
      await this.files.releaseSaleFilesInTx(tx, companyId, id);
      await tx.delete(nfsePreviews).where(and(eq(nfsePreviews.companyId, companyId), eq(nfsePreviews.saleId, id)));
      await tx.delete(saleStatusHistory).where(and(eq(saleStatusHistory.companyId, companyId), eq(saleStatusHistory.saleId, id)));
      await tx.delete(saleReferenceHistory).where(and(eq(saleReferenceHistory.companyId, companyId), eq(saleReferenceHistory.saleId, id)));
      await tx.delete(saleInstallments).where(and(eq(saleInstallments.companyId, companyId), eq(saleInstallments.saleId, id)));
      await tx.delete(saleItems).where(and(eq(saleItems.companyId, companyId), eq(saleItems.saleId, id)));
      await tx.delete(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id)));
      // O registro fica: o número não volta a ser sorteado e serve de auditoria do descarte (D22).
      await tx.update(saleOrderCodes).set({ discardedAt: new Date(), discardedByUserId: userId })
        .where(and(eq(saleOrderCodes.companyId, companyId), eq(saleOrderCodes.orderCode, sale.orderCode)));
      if (proposal) await recordSaleDraftDiscardedInTx(tx, { companyId, userId }, proposal, { saleId: id, orderCode: sale.orderCode });
      return sale;
    });
    this.logger.log({ event: 'sale_draft_discarded', companyId, saleId: id, orderCode: discarded.orderCode, userId, sourceProposalId: discarded.sourceProposalId });
  }
```

- [x] **Step 6: Schema e rota**

`backend/src/sales/sales.schemas.ts`, ao lado de `cancelSaleSchema`:

```ts
export const discardSaleSchema = z.strictObject({ expectedVersion: z.number().int().positive() });
```

`backend/src/sales/sales.controller.ts`: acrescente `HttpCode` ao import de `@nestjs/common`, `ApiOperation` já está importado, `discardSaleSchema` ao import dos schemas e, depois da rota `:id/cancel`:

```ts
  @Post(':id/discard')
  @HttpCode(204)
  @RequirePermission('sales.access')
  @ApiOperation({ summary: 'Descarta (apaga) um rascunho. Próprio: Criar vendas; de outra pessoa: Excluir venda. O número não é reaproveitado.' })
  @ApiBody({ schema: z.toJSONSchema(discardSaleSchema, { io: 'input' }) as Record<string, unknown> })
  async discard(@Req() req: RequestContext, @Param('id') id: string, @Body() body: unknown) {
    const input = parseInput(discardSaleSchema, body);
    await this.service.discardDraft(req.actor!, parseInput(saleIdSchema, id), input.expectedVersion, routeEntry(req));
  }
```

A permissão fina fica no serviço (depende de quem criou o rascunho); a rota exige só o acesso ao Portal, como `GET /sales/:id`.

- [x] **Step 7: Rodar e ver passar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts.test.ts` → Expected: PASS (18 testes).
Run: `npm run test -w @gestaonf/api -- tests/proposal-sale-link.test.ts` → Expected: PASS (9 testes).
Run: `npm run backend:typecheck` → Expected: sem erros.

- [x] **Step 8: Deixar no working tree (não commitar)**

---

## Etapa 5 – Frontend: base

### Task 11: Cliente da API

**Files:**
- Modify: `frontend/src/api/client.ts` (tipos de venda, `ApiIssue`, `createSale`, `updateSale`, `discardSale`)

- [x] **Step 1: Alterar tipos e chamadas**

```ts
export type SaleInput = { customerId: string; soldOn: string | null; fiscalSeriesId?: string | null; workOrderNumber?: string | null; notes?: string | null; attachmentIds?: string[]; items: SaleItemInput[]; installments: SaleInstallmentInput[] };
export type ConfirmedSaleInput = Omit<SaleInput, 'soldOn' | 'items' | 'installments'> & { soldOn: string; items: (SaleItemInput & { id?: string })[]; installments: (SaleInstallmentInput & { id?: string })[] };
```

Em `Sale`, acrescente `createdByUserId: string;` (o servidor já devolve). Em `ApiIssue`: `export type ApiIssue = { path: string; message: string; code?: string };`.

Em `api`, substitua `createSale` e `updateSale` e acrescente `discardSale` logo depois de `cancelSale`:

```ts
  createSale: (companyId: string, input: SaleInput, key: string, options: { keepalive?: boolean } = {}) =>
    request<SaleDetail>('/sales', { method: 'POST', headers: { 'Idempotency-Key': key }, body: json(input), keepalive: options.keepalive }, { companyId }),
  updateSale: (companyId: string, id: string, expectedVersion: number, input: SaleInput, options: { keepalive?: boolean } = {}) =>
    request<SaleDetail>(`/sales/${id}`, { method: 'PATCH', body: json({ ...input, expectedVersion }), keepalive: options.keepalive }, { companyId }),
```

```ts
  discardSale: (companyId: string, id: string, expectedVersion: number) =>
    request<void>(`/sales/${id}/discard`, { method: 'POST', body: json({ expectedVersion }) }, { companyId }),
```

- [x] **Step 2: Rodar o typecheck e ver as quebras esperadas**

Run: `npm run frontend:typecheck`
Expected: FAIL apenas onde `SaleInput.soldOn` virou nulo dentro de `SaleEditor.tsx` (montagem do `ConfirmedSaleInput`). Essas linhas são reescritas na Task 16; por ora, no caminho `confirmedEdit` de `submit`, monte `edited` com `soldOn` explícito: `const edited: ConfirmedSaleInput = { ...payload, soldOn, items: ..., installments: ... };` (`soldOn` é o estado do formulário, validado como não vazio no começo de `submit`).

- [x] **Step 3: Rodar e ver passar**

Run: `npm run frontend:typecheck` → Expected: sem erros.

- [x] **Step 4: Deixar no working tree (não commitar)**

### Task 12: Módulo puro do rascunho (`sale-draft.ts`)

**Files:**
- Create: `frontend/src/features/sales/sale-draft.ts`
- Modify: `frontend/src/features/sales/SaleEditor.tsx` (passa a importar tipos e cálculos daqui)

Sem executor de testes unitários no frontend: a verificação é `frontend:typecheck` aqui e os e2e E01–E05 da Task 15, que exercitam cada ramo de `toDraftRequest`.

- [x] **Step 1: Criar o módulo**

```ts
// frontend/src/features/sales/sale-draft.ts
import type { KeyboardEvent } from 'react';
import type { PaymentMethod, SaleDetail, SaleInput, SaleInstallmentInput, SaleItemInput, TaxSnapshot } from '../../api/client';

export type ItemLine = { key: string; id?: string; serviceId: string; name: string; taxProfileId?: string | null; taxSnapshot?: TaxSnapshot | null; description?: string | null; performedOn?: string | null; quantity: string; unitPrice: string; discountAmount: string; discountPercent: string; discountBasis: 'AMOUNT' | 'PERCENT'; referencePrice: string | null; referenceDiscount: Readonly<{ amount: string; quantity: string }> | null };
/** `touched`: a linha foi alterada nesta sessão do editor. Linha nova nunca tocada não é enviada (Plan, item 1). */
export type PaymentLine = { key: string; id?: string; paycode?: string | null; hasHistory?: boolean; initiallyPaid?: boolean; paidAmount?: string; paymentMethod: PaymentMethod; amount: string; dueOn: string; state: 'PAID' | 'PENDING'; receivedOn: string; touched?: boolean };

export const today = () => new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const money = (value: string) => Number(value.replace(',', '.'));
export const fixed = (value: string, places: number) => Number.isFinite(money(value)) && money(value) >= 0 ? money(value).toFixed(places) : null;
export const grossCents = (line: Pick<ItemLine, 'quantity' | 'unitPrice'>) => {
  const gross = Math.round(money(line.quantity) * money(line.unitPrice) * 100);
  return Number.isFinite(gross) ? gross : 0;
};
export const discountCents = (value: string) => Math.round(money(value || '0') * 100);
export const discountPercent = (amount: string, gross: number) => gross > 0 && Number.isFinite(discountCents(amount)) ? (discountCents(amount) / gross * 100).toFixed(2) : '0.00';
export const lineTotalCents = (line: ItemLine) => Math.max(0, grossCents(line) - discountCents(line.discountAmount));

/** Ids dos campos: o indicador e as pendências da confirmação levam o foco até eles. */
export const fieldIds = {
  customer: 'sale-customer-input', soldOn: 'sale-sold-on', taxRule: 'sale-tax-rule', service: 'sale-service-input', addPayment: 'sale-add-payment',
  quantity: (key: string) => `sale-item-${key}-quantity`, unitPrice: (key: string) => `sale-item-${key}-unit-price`,
  discountAmount: (key: string) => `sale-item-${key}-discount-amount`, discountPercent: (key: string) => `sale-item-${key}-discount-percent`,
  amount: (key: string) => `sale-payment-${key}-amount`, dueOn: (key: string) => `sale-payment-${key}-due-on`, receivedOn: (key: string) => `sale-payment-${key}-received-on`,
} as const;

export type FieldIssue = { fieldId: string; label: string };
export type DraftForm = { customerId: string; soldOn: string; workOrderNumber: string; notes: string; attachmentIds?: string[]; items: ItemLine[]; payments: PaymentLine[]; taxRuleInvalid: boolean };
export type DraftRequest =
  | { kind: 'empty' }
  | { kind: 'needs-customer' }
  | { kind: 'invalid'; issue: FieldIssue }
  | { kind: 'denied' }
  | { kind: 'ready'; input: SaleInput; itemKeys: string[]; paymentKeys: string[] };

const QUANTITY = /^(?:0|[1-9]\d{0,10})\.\d{4}$/;
const MONEY = /^(?:0|[1-9]\d{0,12})\.\d{2}$/;
/** Texto do campo no formato da API, ou `null` se vazio, negativo, não numérico ou acima do limite do servidor. */
function normalized(value: string, places: number, pattern: RegExp) {
  if (value.trim() === '') return null;
  const number = money(value);
  if (!Number.isFinite(number) || number < 0) return null;
  const text = number.toFixed(places);
  return pattern.test(text) ? text : null;
}
const units = (value: string) => BigInt(value.replace('.', ''));
/** Bruto exato, com o mesmo arredondamento do servidor (`itemAmounts`). */
const exactGrossCents = (quantity: string, unitPrice: string) => (units(quantity) * units(unitPrice) + 5000n) / 10000n;

function itemInput(line: ItemLine): { input: SaleItemInput } | { issue: FieldIssue } {
  const quantity = normalized(line.quantity, 4, QUANTITY);
  if (!quantity || units(quantity) <= 0n) return { issue: { fieldId: fieldIds.quantity(line.key), label: `quantidade de ${line.name}` } };
  const unitPrice = normalized(line.unitPrice, 2, MONEY);
  // Q3: para aceitar valor unitário zero, troque "<= 0n" por "< 0n" aqui e na Task 5.
  if (!unitPrice || units(unitPrice) <= 0n) return { issue: { fieldId: fieldIds.unitPrice(line.key), label: `valor unitário de ${line.name}` } };
  const percent = money(line.discountPercent || '0');
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return { issue: { fieldId: fieldIds.discountPercent(line.key), label: `desconto percentual de ${line.name}` } };
  const discountAmount = normalized(line.discountAmount || '0', 2, MONEY);
  if (!discountAmount || units(discountAmount) > exactGrossCents(quantity, unitPrice)) return { issue: { fieldId: fieldIds.discountAmount(line.key), label: `desconto em reais de ${line.name}` } };
  return { input: { serviceId: line.serviceId, ...(line.taxProfileId !== undefined ? { taxProfileId: line.taxProfileId } : {}), quantity, unitPrice, discountAmount,
    ...(line.description !== undefined ? { description: line.description } : {}), ...(line.performedOn !== undefined ? { performedOn: line.performedOn } : {}) } };
}

function paymentInput(line: PaymentLine, index: number): { input: SaleInstallmentInput } | { issue: FieldIssue } | null {
  if (!line.touched && !line.id) return null;
  const number = index + 1;
  const amount = normalized(line.amount, 2, MONEY);
  if (!amount || units(amount) <= 0n) return { issue: { fieldId: fieldIds.amount(line.key), label: `valor do recebimento ${number}` } };
  if (line.state === 'PENDING') return line.dueOn ? { input: { paymentMethod: line.paymentMethod, amount, dueOn: line.dueOn } } : { issue: { fieldId: fieldIds.dueOn(line.key), label: `vencimento do recebimento ${number}` } };
  return line.receivedOn ? { input: { paymentMethod: line.paymentMethod, amount, receivedOn: line.receivedOn } } : { issue: { fieldId: fieldIds.receivedOn(line.key), label: `data de recebimento do recebimento ${number}` } };
}

/** D26: "Já recebida" incluída ou alterada (forma, valor ou data) em relação ao salvo, como o servidor conta. */
function receiptsAdded(saved: SaleDetail | null, installments: SaleInstallmentInput[]) {
  const pool = (saved?.installments ?? []).flatMap((part) => part.initialReceivedOn ? [`${part.paymentMethod}|${part.amount}|${part.initialReceivedOn}`] : []);
  let added = 0;
  for (const part of installments) {
    if (!part.receivedOn) continue;
    const at = pool.indexOf(`${part.paymentMethod}|${part.amount}|${part.receivedOn}`);
    if (at >= 0) pool.splice(at, 1); else added++;
  }
  return added;
}

/** Conversão única do formulário para a API (D15). Nunca devolve payload parcial: o PATCH substitui itens e parcelas. */
export function toDraftRequest(form: DraftForm, context: { saved: SaleDetail | null; canReceive: boolean }): DraftRequest {
  if (!context.saved) {
    const hasContent = form.items.length > 0 || form.payments.some((line) => line.touched) || form.workOrderNumber.trim() !== '' || form.notes.trim() !== '';
    if (!form.customerId) return hasContent ? { kind: 'needs-customer' } : { kind: 'empty' };
    if (!form.items.length) return { kind: 'empty' }; // D04: nasce com cliente e um serviço salvo
  } else if (!form.customerId) return { kind: 'invalid', issue: { fieldId: fieldIds.customer, label: 'cliente' } };
  if (form.taxRuleInvalid) return { kind: 'invalid', issue: { fieldId: fieldIds.taxRule, label: 'regra de tributação' } };
  const items: SaleItemInput[] = [];
  for (const line of form.items) {
    const result = itemInput(line);
    if ('issue' in result) return { kind: 'invalid', issue: result.issue };
    items.push(result.input);
  }
  const installments: SaleInstallmentInput[] = [], paymentKeys: string[] = [];
  for (const [index, line] of form.payments.entries()) {
    const result = paymentInput(line, index);
    if (!result) continue;
    if ('issue' in result) return { kind: 'invalid', issue: result.issue };
    installments.push(result.input); paymentKeys.push(line.key);
  }
  if (!context.canReceive && receiptsAdded(context.saved, installments) > 0) return { kind: 'denied' };
  const input: SaleInput = { customerId: form.customerId, soldOn: form.soldOn || null, workOrderNumber: form.workOrderNumber.trim() || null, notes: form.notes.trim() || null,
    ...(form.attachmentIds ? { attachmentIds: form.attachmentIds } : {}), items, installments };
  return { kind: 'ready', input, itemKeys: form.items.map((line) => line.key), paymentKeys };
}

/** Chave estável do que seria enviado: decide se há algo novo a salvar. */
export function draftKey(input: SaleInput) {
  return JSON.stringify([input.customerId, input.soldOn ?? null, input.workOrderNumber ?? null, input.notes ?? null, input.attachmentIds ? [...input.attachmentIds].sort() : null,
    input.items.map((item) => [item.serviceId, item.taxProfileId ?? null, item.quantity, item.unitPrice, item.discountAmount, item.description ?? null, item.performedOn ?? null]),
    input.installments.map((part) => [part.paymentMethod, part.amount, part.dueOn ?? null, part.receivedOn ?? null])]);
}
/** Identidade de cada estado do pedido de salvamento (o efeito do hook só reage quando ela muda). */
export function requestKey(request: DraftRequest) {
  return request.kind === 'ready' ? `ready:${draftKey(request.input)}` : request.kind === 'invalid' ? `invalid:${request.issue.fieldId}` : request.kind;
}

type Comparable = { customerId: string; soldOn: string | null; workOrderNumber?: string | null; notes?: string | null;
  items: ReadonlyArray<{ serviceId: string; quantity: string; unitPrice: string; discountAmount: string }>;
  installments: ReadonlyArray<{ paymentMethod: PaymentMethod; amount: string; dueOn?: string | null; receivedOn?: string | null }> };
const comparable = (value: Comparable) => JSON.stringify([value.customerId, value.soldOn, value.workOrderNumber ?? null, value.notes ?? null,
  value.items.map((item) => [item.serviceId, item.quantity, item.unitPrice, item.discountAmount]),
  value.installments.map((part) => [part.paymentMethod, part.amount, part.dueOn ?? null, part.receivedOn ?? null])]);
/** Resposta perdida (D11): o servidor já tem o conteúdo enviado? Ignora o que o servidor deriva (tributação, descrição). */
export function sameDraft(sale: SaleDetail, input: SaleInput) {
  return comparable({ ...sale, installments: sale.installments.map((part) => ({ paymentMethod: part.paymentMethod, amount: part.amount, dueOn: part.dueOn, receivedOn: part.initialReceivedOn })) })
    === comparable(input);
}

/** Campo do formulário para o `path` de uma pendência do servidor (422 SALE_NOT_READY). */
export function serverFieldId(path: string, keys: { itemKeys: string[]; paymentKeys: string[] }): string | null {
  const [root, index, field] = path.split('.');
  if (root === 'customerId') return fieldIds.customer;
  if (root === 'soldOn') return fieldIds.soldOn;
  if (root === 'items') {
    const key = index === undefined ? undefined : keys.itemKeys[Number(index)];
    if (!key) return fieldIds.service;
    return field === 'unitPrice' ? fieldIds.unitPrice(key) : field === 'discountAmount' ? fieldIds.discountAmount(key) : fieldIds.quantity(key);
  }
  if (root === 'installments') {
    const key = index === undefined ? undefined : keys.paymentKeys[Number(index)];
    return key ? fieldIds.amount(key) : fieldIds.addPayment;
  }
  return null;
}

/** P3: campos numéricos só positivos. Bloqueia sinal e notação científica na digitação; `unsigned` limpa a colagem. */
export function blockSignKeys(event: KeyboardEvent<HTMLInputElement>) {
  if (['-', '+', 'e', 'E'].includes(event.key)) event.preventDefault();
}
export const unsigned = (value: string) => value.replace(/[-+eE]/g, '');
```

- [x] **Step 2: Fazer o editor usar o módulo**

Em `frontend/src/features/sales/SaleEditor.tsx`, apague as definições locais de `ItemLine`, `PaymentLine`, `today`, `money`, `fixed`, `grossCents`, `discountCents`, `discountPercent` e `lineTotalCents` e importe-as:

```ts
import { blockSignKeys, discountCents, discountPercent, draftKey, fieldIds, fixed, grossCents, lineTotalCents, money, serverFieldId, today, toDraftRequest, unsigned, type ItemLine, type PaymentLine } from './sale-draft';
```

Para o typecheck passar nesta tarefa, importe agora só o que o arquivo já usa (`discountCents`, `discountPercent`, `fixed`, `grossCents`, `lineTotalCents`, `money`, `today`, `ItemLine`, `PaymentLine`); o resto entra na Task 16.

- [x] **Step 3: Rodar e ver passar**

Run: `npm run frontend:typecheck` → Expected: sem erros (`noUnusedLocals` acusa import sem uso; por isso o import parcial no Step 2).

- [x] **Step 4: Deixar no working tree (não commitar)**

### Task 13: Guarda de saída e hook de salvamento automático

**Files:**
- Create: `frontend/src/components/leave-guard.ts`
- Modify: `frontend/src/components/WorkspaceLayout.tsx` (`<aside id="workspace-sidebar" ...>`)
- Create: `frontend/src/features/sales/useSaleAutosave.ts`

Verificação: `frontend:typecheck` aqui; comportamento pelos e2e da Task 15 (E01, E02, E06, E07, E09).

- [x] **Step 1: Guarda de saída**

```ts
// frontend/src/components/leave-guard.ts
/** Guarda de saída da tela aberta (R02): o BrowserRouter não tem `useBlocker`. Um guarda por vez; devolve `true` quando pode sair. */
type Guard = () => boolean;
let current: Guard | null = null;

export function setLeaveGuard(guard: Guard): () => void {
  current = guard;
  return () => { if (current === guard) current = null; };
}

export function confirmLeave(): boolean {
  return current ? current() : true;
}
```

Em `frontend/src/components/WorkspaceLayout.tsx`: `import { confirmLeave } from './leave-guard';` e, na tag `<aside id="workspace-sidebar" ...>`, acrescente o atributo:

```tsx
onClickCapture={(event) => { if (event.target instanceof Element && event.target.closest('a[href]') && !confirmLeave()) { event.preventDefault(); event.stopPropagation(); } }}
```

O `Link` do React Router não navega quando o evento chega com `defaultPrevented`.

- [x] **Step 2: Hook `useSaleAutosave` (parte 1: estado e envio)**

```ts
// frontend/src/features/sales/useSaleAutosave.ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, type SaleDetail, type SaleInput } from '../../api/client';
import { setLeaveGuard } from '../../components/leave-guard';
import { draftKey, requestKey, sameDraft, type DraftRequest } from './sale-draft';

export type SaveState =
  | { kind: 'idle' } | { kind: 'needs-customer' } | { kind: 'invalid'; fieldId: string; label: string } | { kind: 'denied' }
  | { kind: 'pending' } | { kind: 'saving' } | { kind: 'saved'; at: Date }
  | { kind: 'error'; message: string } | { kind: 'conflict' } | { kind: 'gone' } | { kind: 'locked' };
type Step = 'again' | 'done' | 'stop';

export const LEAVE_MESSAGE = 'Há alterações não salvas. Sair mesmo assim?';
const DEBOUNCE_MS = 800;

/** Estado do indicador quando não há o que enviar. */
function resting(request: DraftRequest): SaveState | null {
  if (request.kind === 'needs-customer') return { kind: 'needs-customer' };
  if (request.kind === 'invalid') return { kind: 'invalid', ...request.issue };
  if (request.kind === 'denied') return { kind: 'denied' };
  if (request.kind === 'empty') return { kind: 'idle' };
  return null;
}

/**
 * Salvamento automático do rascunho (D15): uma requisição em voo, só o último estado pendente, versão encadeada.
 * POST com chave fixa e o mesmo corpo nas retentativas; depois, PATCH. Conflitos conforme a D11.
 */
export function useSaleAutosave({ enabled, companyId, initial, request, onSaved, onGone, onLocked }: {
  enabled: boolean; companyId: string; initial: SaleDetail | null; request: DraftRequest;
  onSaved: (sale: SaleDetail) => void; onGone: () => void; onLocked: (sale: SaleDetail) => void;
}) {
  const [state, setState] = useState<SaveState>({ kind: 'idle' });
  const saved = useRef<SaleDetail | null>(initial);
  /** Linha de base: o formulário como abriu. Abrir um rascunho não gera salvamento. */
  const savedKey = useRef<string | null>(initial && request.kind === 'ready' ? draftKey(request.input) : null);
  const savedAt = useRef<Date | null>(null);
  const latest = useRef(request);
  const createKey = useRef(crypto.randomUUID());
  const createBody = useRef<SaleInput | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const immediate = useRef(false);
  /** Conflito, descarte ou confirmação em outro lugar, ou saída confirmada: nada mais é enviado. */
  const stopped = useRef(false);
  const callbacks = useRef({ onSaved, onGone, onLocked });
  useEffect(() => { latest.current = request; callbacks.current = { onSaved, onGone, onLocked }; });

  const unsaved = useCallback(() => {
    const current = latest.current;
    if (current.kind === 'empty') return false;
    return current.kind !== 'ready' || draftKey(current.input) !== savedKey.current || inFlight.current !== null || timer.current !== undefined;
  }, []);

  const fail = useCallback(async (cause: unknown, body: SaleInput): Promise<Step> => {
    const error = cause instanceof ApiError ? cause : null;
    const status = error?.status ?? 0;
    // POST recusado de forma definitiva: o próximo envio é outro pedido de criação (outra chave, corpo novo).
    if (!saved.current && status >= 400 && status < 500) { createBody.current = null; createKey.current = crypto.randomUUID(); }
    if (status === 403) { setState({ kind: 'denied' }); return 'stop'; }
    if (status === 404) { stopped.current = true; setState({ kind: 'gone' }); callbacks.current.onGone(); return 'stop'; }
    if (saved.current && (error?.code === 'SALE_LOCKED' || error?.code === 'VERSION_CONFLICT')) {
      const current = await api.sale(companyId, saved.current.id).catch(() => null);
      if (current && current.status !== 'DRAFT') { stopped.current = true; setState({ kind: 'locked' }); callbacks.current.onLocked(current); return 'stop'; }
      if (current && error?.code === 'VERSION_CONFLICT' && sameDraft(current, body)) {
        // Resposta perdida: o servidor já tem o que foi enviado. Adota a versão e segue.
        saved.current = current; savedKey.current = draftKey(body); callbacks.current.onSaved(current);
        return 'again';
      }
      stopped.current = true; setState({ kind: 'conflict' }); return 'stop';
    }
    setState({ kind: 'error', message: status === 0 ? 'sem conexão com o sistema.' : error?.message ?? 'não foi possível salvar.' });
    return 'stop';
  }, [companyId]);

  const sendOnce = useCallback(async (): Promise<Step> => {
    const current = latest.current;
    if (current.kind !== 'ready') return 'done';
    if (saved.current && draftKey(current.input) === savedKey.current) return 'done';
    setState({ kind: 'saving' });
    const body = saved.current ? current.input : (createBody.current ??= current.input);
    try {
      const sale = saved.current
        ? await api.updateSale(companyId, saved.current.id, saved.current.version, body)
        : await api.createSale(companyId, body, createKey.current);
      saved.current = sale; savedKey.current = draftKey(body);
      callbacks.current.onSaved(sale);
      const next = latest.current;
      return next.kind === 'ready' && draftKey(next.input) !== savedKey.current ? 'again' : 'done';
    } catch (cause) {
      return fail(cause, body);
    }
  }, [companyId, fail]);

```ts
  // continuação de useSaleAutosave (parte 2: fila, agendamento, saída)
  const settle = useCallback(() => {
    const rest = resting(latest.current);
    if (rest) { setState(rest); return; }
    savedAt.current = new Date();
    setState({ kind: 'saved', at: savedAt.current });
  }, []);

  const run = useCallback(() => {
    if (inFlight.current) return inFlight.current;
    const loop = (async () => {
      let step: Step;
      do { step = await sendOnce(); } while (step === 'again' && !stopped.current);
      if (step === 'done') settle();
    })().finally(() => { inFlight.current = null; });
    inFlight.current = loop;
    return loop;
  }, [sendOnce, settle]);

  const key = requestKey(request);
  useEffect(() => {
    if (!enabled || stopped.current) return;
    const delay = immediate.current ? 0 : DEBOUNCE_MS;
    immediate.current = false;
    window.clearTimeout(timer.current); timer.current = undefined;
    const current = latest.current;
    if (current.kind !== 'ready') { const rest = resting(current); if (rest && !inFlight.current) setState(rest); return; }
    if (saved.current && draftKey(current.input) === savedKey.current) {
      // Voltou ao conteúdo salvo: nada a enviar.
      if (!inFlight.current) setState(savedAt.current ? { kind: 'saved', at: savedAt.current } : { kind: 'idle' });
      return;
    }
    setState((previous) => previous.kind === 'saving' ? previous : { kind: 'pending' });
    timer.current = window.setTimeout(() => { timer.current = undefined; void run(); }, delay);
  }, [enabled, key, run]);

  /** Ações discretas (cliente, serviço, parcela, dropdown, anexo) salvam na hora: chame antes de mudar o estado. */
  const now = useCallback(() => { immediate.current = true; }, []);
  /** Blur: envia o que estiver agendado sem esperar o debounce. */
  const blur = useCallback(() => {
    if (timer.current === undefined) return;
    window.clearTimeout(timer.current); timer.current = undefined;
    void run();
  }, [run]);
  const retry = useCallback(() => { void run(); }, [run]);
  /** Descarrega a fila (Voltar, Confirmar, Descartar). `saved` diz se o formulário ficou igual ao servidor. */
  const flush = useCallback(async () => {
    if (timer.current !== undefined) { window.clearTimeout(timer.current); timer.current = undefined; }
    if (inFlight.current) await inFlight.current;
    const current = latest.current;
    if (!stopped.current && current.kind === 'ready' && (!saved.current || draftKey(current.input) !== savedKey.current)) await run();
    return { saved: !stopped.current && !unsaved(), sale: saved.current };
  }, [run, unsaved]);
  const stop = useCallback(() => { stopped.current = true; window.clearTimeout(timer.current); timer.current = undefined; }, []);

  useEffect(() => {
    if (!enabled) return;
    const release = setLeaveGuard(() => !unsaved() || window.confirm(LEAVE_MESSAGE));
    const beforeUnload = (event: BeforeUnloadEvent) => { if (unsaved()) event.preventDefault(); };
    window.addEventListener('beforeunload', beforeUnload);
    return () => { release(); window.removeEventListener('beforeunload', beforeUnload); };
  }, [enabled, unsaved]);

  // Desmontagem com alteração válida pendente (ex.: troca de empresa no cabeçalho): último envio com keepalive.
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    const current = latest.current, sale = saved.current;
    if (!enabled || stopped.current || current.kind !== 'ready' || !sale || inFlight.current || draftKey(current.input) === savedKey.current) return;
    void api.updateSale(companyId, sale.id, sale.version, current.input, { keepalive: true }).catch(() => undefined);
  }, [enabled, companyId]);

  return { state, now, blur, retry, flush, stop };
}
```

- [x] **Step 3: Rodar o typecheck**

Run: `npm run frontend:typecheck` → Expected: sem erros (o hook ainda não é usado; arquivo exportado não acusa `noUnusedLocals`).

- [x] **Step 4: Deixar no working tree (não commitar)**

### Task 14: Ações da venda – permissões, menu ⋯, diálogo de descarte e anexos

**Files:**
- Modify: `frontend/src/features/sales/sale-permissions.ts`
- Modify: `frontend/src/features/sales/SaleActionsMenu.tsx`
- Create: `frontend/src/features/sales/SaleDiscardDialog.tsx`
- Modify: `frontend/src/features/sales/SalesPage.tsx` (chamadas de `saleActions`, menus, diálogo)
- Modify: `frontend/src/features/sales/SaleDetailPanel.tsx` (prop `userId`, menu, diálogo)
- Modify: `frontend/src/features/files/SaleAttachments.tsx` (`confirmRemoval`)

Verificação: `frontend:typecheck` aqui; E08 e E10 na Task 15.

- [x] **Step 1: Regra das ações (espelho da D24/D25 do servidor)**

```ts
// frontend/src/features/sales/sale-permissions.ts (substitui SaleActions, noSaleActions e saleActions)
import type { Sale } from '../../api/client';

export type SaleActions = Readonly<{ edit: boolean; remove: boolean; discard: boolean; finance: boolean }>;

export const noSaleActions: SaleActions = { edit: false, remove: false, discard: false, finance: false };

/** Regra única das ações da venda na interface. O servidor decide do mesmo jeito: excluir só confirmada; descartar o próprio rascunho com Criar vendas, o de outra pessoa com Excluir venda. */
export function saleActions(sale: Pick<Sale, 'status' | 'createdByUserId'>, access: Pick<PermissionView, 'can' | 'viewer'>, userId: string): SaleActions {
  if (sale.status === 'CANCELED') return noSaleActions;
  const draft = sale.status === 'DRAFT';
  return {
    edit: access.can(draft ? 'sales.create' : 'sales.edit'),
    remove: !draft && access.can('sales.delete'),
    discard: draft && access.can(sale.createdByUserId === userId ? 'sales.create' : 'sales.delete'),
    // O Financeiro só lista parcelas de vendas confirmadas.
    finance: sale.status === 'CONFIRMED' && canOpenScreen(access.viewer, 'finance'),
  };
}
```

Mantenha os imports existentes de `canOpenScreen` e `PermissionView`; troque o import de `SaleStatus` por `Sale`.

- [x] **Step 2: Menu ⋯**

Em `SaleActionsMenu.tsx`: acrescente a prop `onDiscard: (trigger: HTMLButtonElement | null) => void;` (na desestruturação e no tipo); troque `if (!actions.edit && !actions.remove && !actions.finance) return null;` por `if (!actions.edit && !actions.remove && !actions.discard && !actions.finance) return null;` e, depois do item "Excluir":

```tsx
      {actions.discard && <button type="button" role="menuitem" className="dropdown-item" onClick={() => choose(() => onDiscard(triggerRef.current))}>Descartar rascunho</button>}
```

- [x] **Step 3: Diálogo de descarte**

```tsx
// frontend/src/features/sales/SaleDiscardDialog.tsx
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, ApiError } from '../../api/client';

/** Confirmação de "Descartar rascunho" (D03): apaga de vez. 404 = já descartado em outro lugar, tratado como sucesso. */
export function SaleDiscardDialog({ companyId, sale, onClose, onDiscarded }: {
  companyId: string; sale: { id: string; orderCode: string; version: number }; onClose: () => void; onDiscarded: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  /** Trava síncrona contra duplo clique (o `isPending` só atualiza no tick seguinte). */
  const sending = useRef(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const discard = useMutation({
    mutationFn: () => api.discardSale(companyId, sale.id, sale.version),
    onSuccess: () => { ref.current?.close(); onDiscarded(); },
    onError: (cause) => {
      if (cause instanceof ApiError && cause.status === 404) { ref.current?.close(); onDiscarded(); return; }
      setError(cause instanceof Error ? cause.message : 'Não foi possível descartar o rascunho.');
    },
    onSettled: () => { sending.current = false; },
  });
  const cancel = () => { if (discard.isPending) return; ref.current?.close(); onClose(); };
  const submit = (event: FormEvent) => { event.preventDefault(); if (sending.current) return; sending.current = true; discard.mutate(); };
  return <dialog ref={ref} className="sale-delete-dialog" aria-labelledby="sale-discard-title" aria-describedby="sale-discard-text" onCancel={(event) => { event.preventDefault(); cancel(); }}>
    <form onSubmit={submit}>
      <h2 id="sale-discard-title">Descartar rascunho #{sale.orderCode}</h2>
      <p id="sale-discard-text">O rascunho e os anexos serão apagados.</p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <footer><button type="button" className="button button--secondary" onClick={cancel}>Voltar</button>
        <button type="submit" className="button button--danger" disabled={discard.isPending}>{discard.isPending ? 'Descartando...' : 'Descartar rascunho'}</button></footer>
    </form>
  </dialog>;
}
```

`showModal` põe o foco no primeiro botão ("Voltar"), a opção segura.

- [x] **Step 4: Ligar na lista e no detalhe**

`SalesPage.tsx`:
- `import { SaleDiscardDialog } from './SaleDiscardDialog';`
- estado: `const [discarding, setDiscarding] = useState<{ sale: Sale; trigger: HTMLButtonElement | null } | null>(null);`
- as quatro chamadas `saleActions(<status>, accessFor(<empresa>))` passam a `saleActions(<venda>, accessFor(<empresa>), user.id)`: no efeito de `?editar=` (`detail`), em `openSale` (`sale`), na tabela e no cartão móvel (`sale`).
- nos dois `<SaleActionsMenu ...>`: `onDiscard={(trigger) => setDiscarding({ sale, trigger })}`.
- `<SaleDetailPanel ... userId={user.id} />`.
- depois do `SaleDeleteDialog`:

```tsx
    {discarding && <SaleDiscardDialog companyId={discarding.sale.companyId} sale={discarding.sale} onClose={() => { discarding.trigger?.focus(); setDiscarding(null); }} onDiscarded={() => { const { sale } = discarding; setDiscarding(null); document.getElementById('sales-ledger-title')?.focus(); changed(`Rascunho #${sale.orderCode} descartado.`, sale.companyId); }} />}
```

`SaleDetailPanel.tsx`:
- prop nova `userId: string` (na assinatura e no tipo); `const actions = sale.data ? saleActions(sale.data, access, userId) : noSaleActions;`
- `import { SaleDiscardDialog } from './SaleDiscardDialog';` e `const [discardTrigger, setDiscardTrigger] = useState<HTMLButtonElement | null | undefined>(undefined);`
- no `<SaleActionsMenu ...>`: `onDiscard={setDiscardTrigger}`.
- ao lado do `SaleDeleteDialog`:

```tsx
  {discardTrigger !== undefined && sale.data && <SaleDiscardDialog companyId={companyId} sale={sale.data} onClose={() => { discardTrigger?.focus(); setDiscardTrigger(undefined); }} onDiscarded={() => { const code = sale.data?.orderCode ?? ''; setDiscardTrigger(undefined); onChanged(`Rascunho #${code} descartado.`); onClose(); }} />}
```

- [x] **Step 5: Confirmação ao remover anexo (D12)**

Em `frontend/src/features/files/SaleAttachments.tsx`, acrescente a prop opcional `confirmRemoval?: boolean` (assinatura e tipo) e troque o botão de remover por:

```tsx
      <button type="button" onClick={() => { if (confirmRemoval && !window.confirm(`Remover o anexo ${file.fileName}? Ele será apagado deste rascunho.`)) return; onChange(files.filter(entry => entry.id !== file.id)); }} disabled={disabled || !!uploading} aria-label={`Remover ${file.fileName}`} title={confirmRemoval ? 'Remover anexo' : 'Remover anexo ao salvar a venda'}><X size={13} /></button>
```

- [x] **Step 6: Rodar o typecheck**

Run: `npm run frontend:typecheck` → Expected: sem erros.

- [x] **Step 7: Deixar no working tree (não commitar)**

---

## Etapa 6 – Frontend: editor e Portal

### Task 15: E2E do rascunho (escritos antes da integração)

**Files:**
- Create: `frontend/e2e/sale-drafts.spec.ts`

A API é simulada com estado (`page.route('**:4030/**')`), no padrão do antigo `frontend/e2e/sales-overview.spec.ts` (ver `git show d9431df~1:frontend/e2e/sales-overview.spec.ts`), sem depender dos helpers apagados.

- [x] **Step 1: Escrever o mock e os testes**

```ts
// frontend/e2e/sale-drafts.spec.ts
import { expect, test, type Page } from '@playwright/test';
import { ALL_PERMISSIONS } from '@gestaonf/permissions';

const ORIGIN = new URL(process.env.E2E_BASE_URL || `${process.env.LOCAL_HTTPS_ENABLED === 'true' ? 'https' : 'http'}://127.0.0.1:3001`).origin;
const COMPANY = '11111111-1111-4111-8111-111111111111', SALE = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const CUSTOMER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', SERVICE = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const company = { id: COMPANY, tradeName: 'Alfa Serviços', accountId: 'acc1', logoId: null, roleLabel: 'OWNER', accountOwner: true, permissions: [...ALL_PERMISSIONS] };
const customer = { id: CUSTOMER, name: 'Maria Cliente', taxId: null, phone: null, status: 'ACTIVE', kind: 'PF' };
const service = { id: SERVICE, name: 'Consultoria', internalCode: null, suggestedUnitPrice: '100.00', status: 'ACTIVE', unitLabel: 'UN', description: null };
const pdf = { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', companyId: COMPANY, saleId: SALE, fileName: 'nota.pdf', mimeType: 'application/pdf', sizeBytes: 10, status: 'READY', width: null, height: null, pageCount: 1, createdAt: '2026-11-25T12:00:00Z', readyAt: '2026-11-25T12:00:00Z' };

type Body = { customerId: string; soldOn: string | null; workOrderNumber?: string | null; notes?: string | null; expectedVersion?: number; attachmentIds?: string[];
  items: Array<{ serviceId: string; quantity: string; unitPrice: string; discountAmount: string }>;
  installments: Array<{ paymentMethod: string; amount: string; dueOn?: string; receivedOn?: string }> };
const cents = (value: string) => Math.round(Number(value) * 100), text = (value: number) => (value / 100).toFixed(2);
function detail(body: Body, version: number, status = 'DRAFT', attachments: unknown[] = []) {
  const items = body.items.map((item, index) => {
    const gross = Math.round(Number(item.quantity) * cents(item.unitPrice));
    return { id: `item-${index}`, serviceId: item.serviceId, position: index + 1, serviceNameSnapshot: 'Consultoria', descriptionSnapshot: null, quantity: item.quantity, unitPrice: item.unitPrice,
      grossAmount: text(gross), discountAmount: item.discountAmount, totalAmount: text(gross - cents(item.discountAmount)), performedOn: null, taxProfileRevisionId: null, taxSnapshot: null };
  });
  const subtotal = items.reduce((sum, item) => sum + cents(item.grossAmount), 0), discount = items.reduce((sum, item) => sum + cents(item.discountAmount), 0);
  return { id: SALE, companyId: COMPANY, orderCode: '52663', workOrderNumber: body.workOrderNumber ?? null, customerId: body.customerId, customerNameSnapshot: 'Maria Cliente',
    customerKindSnapshot: 'PF', customerTaxIdSnapshot: null, status, soldOn: body.soldOn, subtotalAmount: text(subtotal), discountAmount: text(discount), totalAmount: text(subtotal - discount),
    notes: body.notes ?? null, fiscalSeriesId: null, version, createdAt: '2026-11-25T12:00:00Z', confirmedAt: status === 'CONFIRMED' ? '2026-11-25T12:00:00Z' : null,
    createdByUserId: 'user', createdByUserName: 'Pedro', items, attachments,
    installments: body.installments.map((part, index) => ({ id: `part-${index}`, number: index + 1, paycode: null, paymentMethod: part.paymentMethod, amount: part.amount, dueOn: part.dueOn ?? null,
      initialReceivedOn: part.receivedOn ?? null, receivableId: null, paidAmount: '0.00', remainingAmount: part.amount, paymentStatus: 'DRAFT', movements: [] })) };
}
type Server = { sale: ReturnType<typeof detail> | null; posts: Body[]; patches: Body[]; confirms: Array<{ expectedVersion: number }>; discards: number;
  failNextPatch: 'lost' | 'denied' | null; confirmResponse: { status: number; json: unknown } | null };
const newServer = (sale: ReturnType<typeof detail> | null = null): Server => ({ sale, posts: [], patches: [], confirms: [], discards: 0, failNextPatch: null, confirmResponse: null });
const baseBody: Body = { customerId: CUSTOMER, soldOn: '2026-11-25', items: [{ serviceId: SERVICE, quantity: '1.0000', unitPrice: '100.00', discountAmount: '0.00' }], installments: [] };

async function mockApi(page: Page, server: Server) {
  await page.addInitScript((id) => { sessionStorage.setItem('gestaonf.companyId', id); }, COMPANY);
  const cors = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'Content-Type, X-Company-Id, Idempotency-Key', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, OPTIONS' };
  await page.route('**:4030/**', async (route) => {
    const request = route.request(), method = request.method(), path = new URL(request.url()).pathname;
    const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
    if (method === 'OPTIONS') return reply({});
    if (path === '/auth/me') return reply({ id: 'user', name: 'Pedro', email: 'pedro@example.test', avatarId: null, profileVersion: 1 });
    if (path === '/companies') return reply([company]);
    if (path === '/companies/current') return reply({ id: COMPANY, tradeName: 'Alfa Serviços', cityIbgeCode: '3550308' });
    if (path === '/customers') return reply({ items: [customer], total: 1 });
    if (path === '/services') return reply({ items: [service], total: 1 });
    if (path === '/fiscal/tax-profiles') return reply([]);
    if (path === '/files/capabilities') return reply({ enabled: false, mimeTypes: [], imageMaxBytes: 1, pdfMaxBytes: 1, maxAttachments: 10, uploadTtlSeconds: 60 });
    if (path === '/sales' && method === 'GET') return reply({ items: server.sale ? [server.sale] : [], total: server.sale ? 1 : 0, limit: 20, offset: 0 });
    if (path === '/sales' && method === 'POST') {
      const body = request.postDataJSON() as Body; server.posts.push(body);
      server.sale ??= detail(body, 1);
      return reply(server.sale, 201);
    }
    if (path === `/sales/${SALE}` && method === 'GET') return server.sale ? reply(server.sale) : reply({ message: 'Pedido não encontrado' }, 404);
    if (path === `/sales/${SALE}` && method === 'PATCH') {
      const body = request.postDataJSON() as Body; server.patches.push(body);
      if (!server.sale) return reply({ message: 'Pedido não encontrado' }, 404);
      if (body.expectedVersion !== server.sale.version) return reply({ statusCode: 409, code: 'VERSION_CONFLICT', message: 'Pedido alterado. Atualize antes de salvar.' }, 409);
      const fail = server.failNextPatch; server.failNextPatch = null;
      if (fail === 'denied') return reply({ statusCode: 403, code: 'PERMISSION_DENIED', permission: 'sales.create', message: 'Você não tem permissão para realizar essa ação.' }, 403);
      server.sale = detail(body, server.sale.version + 1, 'DRAFT', server.sale.attachments.filter((file) => (body.attachmentIds ?? [pdf.id]).includes((file as { id: string }).id)));
      if (fail === 'lost') return route.abort('failed'); // gravou, mas a resposta não chegou
      return reply(server.sale);
    }
    if (path === `/sales/${SALE}/confirm`) {
      server.confirms.push(request.postDataJSON());
      if (server.confirmResponse) return reply(server.confirmResponse.json, server.confirmResponse.status);
      if (!server.sale) return reply({ message: 'Pedido não encontrado' }, 404);
      server.sale = { ...server.sale, status: 'CONFIRMED', version: server.sale.version + 1 };
      return reply(server.sale, 201);
    }
    if (path === `/sales/${SALE}/discard`) { server.discards++; server.sale = null; return route.fulfill({ status: 204, headers: cors }); }
    return reply({ items: [], total: 0 });
  });
}

const status = (page: Page) => page.locator('.sale-save-status [role="status"]');
async function addService(page: Page) {
  await page.getByRole('combobox', { name: 'Buscar serviço' }).click();
  await page.getByRole('option', { name: /Consultoria/ }).click();
  await page.getByRole('button', { name: 'Salvar serviço' }).click();
}
async function chooseCustomer(page: Page) {
  await page.getByRole('combobox', { name: 'Buscar cliente' }).click();
  await page.getByRole('option', { name: /Maria Cliente/ }).click();
}
async function openDraft(page: Page, server: Server) {
  await mockApi(page, server);
  await page.goto(`/portal-de-servicos?editar=${SALE}&empresa=${COMPANY}`);
  await expect(page.getByText(`RASCUNHO #52663`)).toBeVisible();
}

test('E01: nasce com cliente e serviço em qualquer ordem; URL e empresa travam', async ({ page }) => {
  const server = newServer();
  await mockApi(page, server);
  await page.goto('/portal-de-servicos?novo=1');
  await addService(page);
  await expect(status(page)).toHaveText('Escolha o cliente para salvar o rascunho');
  await page.waitForTimeout(1200);
  expect(server.posts).toHaveLength(0);
  await chooseCustomer(page);
  await expect(status(page)).toContainText('Salvo às');
  expect(server.posts).toHaveLength(1);
  expect(server.posts[0].installments).toEqual([]); // linha padrão nunca tocada não vai
  await expect(page).toHaveURL(new RegExp(`editar=${SALE}`));
  await expect(page.getByRole('combobox', { name: 'Empresa' })).toBeDisabled();
  await expect(page.getByText('RASCUNHO #52663')).toBeVisible();
});

test('E02: digitação rápida gera um PATCH com o último valor', async ({ page }) => {
  const server = newServer(detail(baseBody, 1));
  await openDraft(page, server);
  await page.getByLabel('Observações da venda').pressSequentially('abc', { delay: 40 });
  await expect(status(page)).toContainText('Salvo às');
  expect(server.patches.map((body) => body.notes)).toEqual(['abc']);
});

test('E03: campo inválido pausa, aponta o campo e nada é enviado', async ({ page }) => {
  const server = newServer(detail(baseBody, 1));
  await openDraft(page, server);
  const price = page.getByLabel('Valor unitário de Consultoria');
  await price.fill('0');
  await expect(status(page)).toHaveText('Não salvo: corrija valor unitário de Consultoria');
  await page.getByRole('button', { name: 'Ir para o campo' }).click();
  await expect(price).toBeFocused();
  await page.waitForTimeout(1200);
  expect(server.patches).toHaveLength(0);
  await price.fill('120');
  await expect(status(page)).toContainText('Salvo às');
  expect(server.patches.at(-1)?.items[0].unitPrice).toBe('120.00');
});

test('E04: o sinal de menos é bloqueado', async ({ page }) => {
  await openDraft(page, newServer(detail(baseBody, 1)));
  const quantity = page.getByLabel('Quantidade de Consultoria');
  await quantity.fill('');
  await quantity.press('-');
  await quantity.press('2');
  await expect(quantity).toHaveValue('2');
});

test('E05: pendências do 422 levam ao campo; depois confirma com a versão final', async ({ page }) => {
  const server = newServer(detail({ ...baseBody, soldOn: null }, 1));
  server.confirmResponse = { status: 422, json: { statusCode: 422, code: 'SALE_NOT_READY', message: 'Informe a data da venda. Adicione pelo menos uma forma de pagamento.',
    errors: [{ code: 'SOLD_ON_REQUIRED', path: 'soldOn', message: 'Informe a data da venda.' }, { code: 'INSTALLMENTS_REQUIRED', path: 'installments', message: 'Adicione pelo menos uma forma de pagamento.' }] } };
  await openDraft(page, server);
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  await page.getByRole('button', { name: 'Informe a data da venda.' }).click();
  await expect(page.getByLabel('Data da venda')).toBeFocused();
  await page.getByLabel('Data da venda').fill('2026-11-25');
  server.confirmResponse = null;
  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  await expect(page.getByText('Pedido #52663 confirmado com sucesso.')).toBeVisible();
  expect(server.patches.at(-1)?.soldOn).toBe('2026-11-25');
  expect(server.confirms.at(-1)?.expectedVersion).toBe(2);
});

test('E06: falha de rede mostra "Tentar novamente"; resposta perdida adota a versão', async ({ page }) => {
  const server = newServer(detail(baseBody, 1));
  await openDraft(page, server);
  server.failNextPatch = 'lost';
  const notes = page.getByLabel('Observações da venda');
  await notes.fill('perdida');
  await expect(status(page)).toHaveText('Não salvo: sem conexão com o sistema.');
  await expect(notes).toHaveValue('perdida');
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(status(page)).toContainText('Salvo às');
  expect(server.sale?.version).toBe(2);
  await expect(page.getByRole('button', { name: 'Recarregar' })).toHaveCount(0);
});

test('E07: conflito com outra aba oferece "Recarregar"', async ({ page }) => {
  const server = newServer(detail(baseBody, 1));
  await openDraft(page, server);
  server.sale = detail({ ...baseBody, notes: 'de outra aba' }, 2);
  await page.getByLabel('Observações da venda').fill('desta aba');
  await expect(status(page)).toContainText('alterado em outra aba');
  await page.getByRole('button', { name: 'Recarregar' }).click();
  await expect(page.getByLabel('Observações da venda')).toHaveValue('de outra aba');
});

test('E08: descartar pede confirmação e volta para a lista', async ({ page }) => {
  const server = newServer(detail(baseBody, 1));
  await openDraft(page, server);
  await page.getByRole('button', { name: 'Descartar rascunho' }).click();
  const dialog = page.getByRole('dialog', { name: 'Descartar rascunho #52663' });
  await expect(dialog).toContainText('O rascunho e os anexos serão apagados.');
  await dialog.getByRole('button', { name: 'Descartar rascunho' }).dblclick();
  await expect(page.getByText('Rascunho #52663 descartado.')).toBeVisible();
  expect(server.discards).toBe(1);
  await expect(page.getByRole('heading', { name: 'Portal de Serviços' })).toBeVisible();
});

test('E09: Voltar com campo inválido avisa antes de sair', async ({ page }) => {
  await openDraft(page, newServer(detail(baseBody, 1)));
  await page.getByLabel('Valor unitário de Consultoria').fill('0');
  page.once('dialog', (dialog) => { expect(dialog.message()).toBe('Há alterações não salvas. Sair mesmo assim?'); void dialog.dismiss(); });
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page.getByText('RASCUNHO #52663')).toBeVisible();
  page.once('dialog', (dialog) => { void dialog.accept(); });
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Portal de Serviços' })).toBeVisible();
});

test('E10: remover anexo do rascunho pede confirmação', async ({ page }) => {
  const server = newServer(detail(baseBody, 1, 'DRAFT', [pdf]));
  await openDraft(page, server);
  page.once('dialog', (dialog) => { void dialog.dismiss(); });
  await page.getByRole('button', { name: 'Remover nota.pdf' }).click();
  await expect(page.getByText('nota.pdf')).toBeVisible();
  await page.waitForTimeout(300);
  expect(server.patches).toHaveLength(0);
  page.once('dialog', (dialog) => { void dialog.accept(); });
  await page.getByRole('button', { name: 'Remover nota.pdf' }).click();
  await expect(status(page)).toContainText('Salvo às');
  expect(server.patches.at(-1)?.attachmentIds).toEqual([]);
});
```

- [x] **Step 2: Rodar e ver falhar**

Terminal 1: `npm run frontend:dev`. Terminal 2:
Run: `npm run test:e2e -w frontend -- e2e/sale-drafts.spec.ts`
Expected: FAIL nos 10 testes. E01 não encontra `.sale-save-status` (o editor ainda não tem indicador); os demais param no mesmo ponto ou em "RASCUNHO #52663" com o botão "Confirmar pedido" fazendo submit do formulário inteiro.

- [x] **Step 3: Deixar no working tree (não commitar)**

### Task 16: Editor com salvamento automático

**Files:**
- Modify: `frontend/src/features/sales/SaleEditor.tsx`
- Modify: `frontend/src/features/sales/sales.css`

Árvore e estado: `SaleEditor` é dono do formulário (como hoje) e de `savedSale` (última resposta do servidor, para número, versão, trava da empresa e "Descartar"). `draftRequest` é **derivado** do formulário a cada render (`toDraftRequest`), sem estado próprio. `useSaleAutosave` é dono da fila e do estado do indicador. Sem efeito para sincronizar formulário e servidor: o hook reage à chave do pedido. Custo de render: `toDraftRequest` percorre até 100 itens e 100 parcelas por render (O(n), desprezível); nenhuma animação nova.

- [x] **Step 1: Props, imports e estado**

Imports novos:

```ts
import { api, ApiError, type ApiIssue, type Company, type ConfirmedSaleInput, type Customer, type CustomerInput, type PaymentMethod, type SaleDetail, type Service, type StoredFile } from '../../api/client';
import { blockSignKeys, discountCents, discountPercent, fieldIds, fixed, grossCents, lineTotalCents, money, serverFieldId, today, toDraftRequest, unsigned, type DraftRequest, type ItemLine, type PaymentLine } from './sale-draft';
import { LEAVE_MESSAGE, useSaleAutosave, type SaveState } from './useSaleAutosave';
import { SaleDiscardDialog } from './SaleDiscardDialog';
import { saleActions } from './sale-permissions';
```

(`TaxSnapshot` sai do import de `client`: o tipo `ItemLine` agora vem de `sale-draft`.)

Assinatura:

```ts
export function SaleEditor({ companyId, companies, draft, userId, onCompanyChange, onClose, onCreated, onDraftSaved, onReload, onLocked, onGone, onDiscarded }: {
  companyId: string; companies: Company[]; draft?: SaleDetail | null; userId: string; onCompanyChange: (id: string) => void; onClose: () => void; onCreated: (sale: SaleDetail) => void;
  onDraftSaved: (sale: SaleDetail) => void; onReload: (saleId: string) => void; onLocked: (sale: SaleDetail) => void; onGone: () => void;
  onDiscarded: (sale: { id: string; orderCode: string; companyId: string }) => void;
}) {
```

Troque `needsReceivePermission` por `const needsReceivePermission = (line: PaymentLine) => line.state === 'PAID' && !line.initiallyPaid;` (D26: no rascunho também só conta recebimento novo) e retire o segundo argumento em todas as chamadas.

Estado:
- `const [soldOn, setSoldOn] = useState(draft ? draft.soldOn ?? '' : today());` (rascunho aberto mantém a data vazia; abrir não gera salvamento).
- **Remova** `pendingDraft`, `createKey` e o estado `denied` (só servia ao complemento "Rascunho preservado" da mensagem de erro, que sai; o texto padrão de permissão continua vindo do servidor ou de `receiptBlocked`).
- Acrescente:

```ts
  const [savedSale, setSavedSale] = useState<SaleDetail | null>(draft?.status === 'DRAFT' ? draft : null);
  const [issues, setIssues] = useState<ApiIssue[]>([]);
  const [discardOpen, setDiscardOpen] = useState(false);
  /** Trava síncrona contra duplo clique em Confirmar. */
  const confirming = useRef(false);
```

Depois de `selectedRuleUnavailable`:

```ts
  const draftRequest: DraftRequest = confirmedEdit ? { kind: 'empty' } : toDraftRequest({ customerId, soldOn, workOrderNumber, notes,
    ...(canAttach ? { attachmentIds: attachments.map((file) => file.id) } : {}), items, payments, taxRuleInvalid: selectedRuleUnavailable }, { saved: savedSale, canReceive });
  const autosave = useSaleAutosave({ enabled: !confirmedEdit, companyId, initial: draft?.status === 'DRAFT' ? draft : null, request: draftRequest,
    onSaved: (sale) => { setSavedSale(sale); onDraftSaved(sale); }, onGone, onLocked });
  const canDiscard = savedSale ? saleActions(savedSale, access, userId).discard : false;
  /** Linhas enviadas na última gravação, na ordem do servidor: traduzem o `path` das pendências em campo. */
  const fieldKeys = { itemKeys: items.map((line) => line.key), paymentKeys: payments.filter((line) => line.touched || line.id).map((line) => line.key) };
  function focusField(id: string | null) { if (id) document.getElementById(id)?.focus(); }
  function changePayment(key: string, patch: Partial<PaymentLine>) {
    setPayments((current) => current.map((entry) => entry.key === key ? { ...entry, ...patch, touched: true } : entry));
  }
```

- [x] **Step 2: Ações discretas salvam na hora (D15)**

Chame `autosave.now()` na **primeira linha** de: `chooseCustomer`, `saveService` (depois do `validItem`), do `onClick` de remover serviço, do `onChange` da regra de tributação, do `onClick` de remover parcela, dos dois `SaleDropdown` da parcela e do `onChange` dos anexos. Os `onChange` de parcela passam a usar `changePayment(line.key, { ... })` (marca `touched`). Exemplos:

```tsx
onClick={() => { autosave.now(); setPayments((current) => current.filter((entry) => entry.key !== line.key)); }}
onChange={(paymentMethod) => { autosave.now(); changePayment(line.key, { paymentMethod }); }}
onChange={(event) => changePayment(line.key, { amount: unsigned(event.target.value) })}
<SaleAttachments key={companyId} companyId={companyId} files={attachments} onChange={(files) => { autosave.now(); setAttachments(files); }} onBusyChange={setUploading} disabled={saving} confirmRemoval={!confirmedEdit} />
```

No `<form>`: `onBlur={confirmedEdit ? undefined : autosave.blur}` (texto e número salvam no blur ou após ~800 ms).

- [x] **Step 3: Só positivos e ids dos campos**

- Inputs numéricos (quantidade, valor unitário, desconto R$ e %, valor da parcela), na linha e no `SaleServiceModal`: `onKeyDown={blockSignKeys}` e o valor passa por `unsigned(event.target.value)` antes de `changeItem`/`changePayment`/`onChange`.
- Ids: `id={fieldIds.customer}` no combobox de cliente; `id={fieldIds.soldOn}` na data da venda (troque `required` por `required={confirmedEdit}`); `id={fieldIds.taxRule}` no `<select>` da regra; `id={fieldIds.service}` no combobox de serviço; `id={fieldIds.quantity(line.key)}`, `fieldIds.unitPrice`, `fieldIds.discountAmount`, `fieldIds.discountPercent` nos inputs da linha; na parcela `id={fieldIds.amount(line.key)} aria-label={`Valor do recebimento ${index + 1}`}`, `id={fieldIds.dueOn(line.key)}`, `id={fieldIds.receivedOn(line.key)}` (datas com `required={confirmedEdit}`); `id={fieldIds.addPayment}` em "Adicionar forma de pagamento".

- [x] **Step 4: Salvar (venda confirmada), confirmar, voltar e descartar**

Substitua `submit` inteiro (o rascunho não usa mais o submit; Enter num campo não confirma o pedido):

```ts
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmedEdit || !draft) return; // rascunho: salvamento automático; confirmação pelo botão
    setError('');
    if (uploading) { setError('Aguarde o envio e a validação dos anexos antes de salvar.'); return; }
    if (!companyId || !customerId || !items.length || !soldOn) { setError('Selecione a empresa e o cliente e adicione ao menos um serviço.'); return; }
    if (selectedRuleUnavailable) { setError('A regra tributária selecionada não atende todos os serviços desta venda. Escolha outra regra ou Sem regra.'); return; }
    if (!payments.length || items.some((line) => !validItem(line)) ||
      payments.some((line) => !fixed(line.amount, 2) || money(line.amount) <= 0 || (line.state === 'PENDING' ? !line.dueOn : !line.receivedOn))) {
      setError('Revise quantidade, valores e datas dos serviços e dos recebimentos.'); return;
    }
    if (receiptBlocked) { setError(PERMISSION_DENIED_MESSAGE); paymentRef.current?.scrollIntoView({ block: 'start' }); return; }
    if (Math.abs(Math.round(total * 100) - Math.round(paymentTotal * 100)) > 0 || total <= 0) {
      setError('A soma das formas de pagamento precisa ser igual ao total dos serviços.'); paymentRef.current?.scrollIntoView({ block: 'start' }); return;
    }
    const edited: ConfirmedSaleInput = {
      customerId, soldOn, workOrderNumber: workOrderNumber.trim() || null, notes: notes.trim() || null, ...(canAttach ? { attachmentIds: attachments.map((file) => file.id) } : {}),
      items: items.map((line) => ({ ...(line.id ? { id: line.id } : {}), serviceId: line.serviceId, ...(line.taxProfileId !== undefined ? { taxProfileId: line.taxProfileId } : {}), quantity: fixed(line.quantity, 4) ?? '', unitPrice: fixed(line.unitPrice, 2) ?? '', discountAmount: fixed(line.discountAmount || '0', 2) ?? '', ...(line.description !== undefined ? { description: line.description } : {}), ...(line.performedOn !== undefined ? { performedOn: line.performedOn } : {}) })),
      installments: payments.map((line): ConfirmedSaleInput['installments'][number] => ({ ...(line.id ? { id: line.id } : {}), paymentMethod: line.paymentMethod, amount: fixed(line.amount, 2) ?? '', ...(line.state === 'PAID' ? { receivedOn: line.receivedOn } : { dueOn: line.dueOn }) })),
    };
    setSaving(true);
    try { onCreated(await api.updateConfirmedSale(companyId, draft.id, draft.version, edited)); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar a venda. Tente novamente.');
    } finally { setSaving(false); }
  }
```

(A validação acima já garante os valores; `?? ''` só existe para não usar `!`.) Os `scrollIntoView` perdem o `behavior: 'smooth'` (sem animação de rolagem, respeita movimento reduzido).

Acrescente, depois de `submit`:

```ts
  /** Confirmar pedido (D05): descarrega a fila e confirma com a versão final; as regras vêm do servidor (422). */
  async function confirmDraft() {
    if (confirming.current) return;
    setError(''); setIssues([]);
    if (uploading) { setError('Aguarde o envio e a validação dos anexos antes de confirmar.'); return; }
    if (draftRequest.kind === 'needs-customer' || draftRequest.kind === 'empty') { setError('Escolha o cliente e adicione ao menos um serviço.'); return; }
    if (draftRequest.kind === 'invalid') { focusField(draftRequest.issue.fieldId); return; }
    confirming.current = true; setSaving(true);
    try {
      const { saved, sale } = await autosave.flush();
      if (!saved || !sale) return; // o indicador mostra o motivo (D10)
      const initialReceipts = sale.installments.flatMap((part) => part.initialReceivedOn
        ? [{ installmentId: part.id, amount: part.amount, paymentMethod: part.paymentMethod, receivedOn: part.initialReceivedOn }] : []);
      const confirmed = await api.confirmSale(companyId, sale.id, sale.version, initialReceipts);
      autosave.stop();
      onCreated(confirmed);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'SALE_NOT_READY') { setIssues(cause.issues); return; }
      if (cause instanceof ApiError && cause.code === 'SALE_LOCKED' && savedSale) {
        const current = await api.sale(companyId, savedSale.id).catch(() => null);
        if (current && current.status !== 'DRAFT') { autosave.stop(); onLocked(current); return; }
      }
      setError(cause instanceof Error ? cause.message : 'Não foi possível confirmar o pedido. Tente novamente.');
    } finally { confirming.current = false; setSaving(false); }
  }

  /** Voltar (D05): descarrega a fila; se algo ficou sem salvar, pergunta. */
  async function leave() {
    if (confirmedEdit) { onClose(); return; }
    const { saved } = await autosave.flush();
    if (!saved && !window.confirm(LEAVE_MESSAGE)) return;
    autosave.stop(); onClose();
  }

  /** Descartar (D03): grava o que estiver pendente para usar a versão final e abre a confirmação. */
  async function openDiscard() { await autosave.flush(); setDiscardOpen(true); }
```

- [x] **Step 5: Marcação**

- Topo: `<button type="button" className="sale-back" onClick={() => void leave()} disabled={saving || uploading}>`; o rótulo `<span>` vira `{confirmedEdit ? `EDITAR PEDIDO #${draft.orderCode}` : savedSale ? `RASCUNHO #${savedSale.orderCode}` : 'NOVO LANÇAMENTO'}` e o `h1` usa `savedSale` do mesmo jeito (`Continuar pedido #...`).
- Empresa: `disabled={saving || !!draft || !!savedSale}` (D14: trava quando o rascunho nasce).
- Antes do `<footer>`, troque o bloco `{error && ...}` por:

```tsx
      {issues.length > 0 && <div className="sale-form-error sale-confirm-issues" role="alert"><strong>Para confirmar o pedido, resolva:</strong>
        <ul>{issues.map((issue) => <li key={`${issue.code ?? ''}:${issue.path}`}><button type="button" onClick={() => focusField(serverFieldId(issue.path, fieldKeys))}>{issue.message}</button></li>)}</ul></div>}
      {error && <div className="sale-form-error" role="alert">{error}</div>}
```

- `<footer>` inteiro:

```tsx
      <footer className="sale-editor-footer">
        {confirmedEdit ? <div><CreditCard size={18} /><span>Os códigos e o histórico dos pagamentos serão preservados.</span></div>
          : <SaveStatus state={autosave.state} onFocusField={focusField} onRetry={autosave.retry} onReload={() => { if (savedSale) onReload(savedSale.id); }} />}
        <div>{confirmedEdit ? <>
          <button type="button" className="button button--secondary" onClick={onClose} disabled={saving || uploading}>Cancelar</button>
          <button type="submit" className="button button--primary" disabled={saving || uploading}>{saving ? 'Salvando...' : 'Salvar alterações'}</button>
        </> : <>
          <button type="button" className="button button--secondary" onClick={() => void leave()} disabled={saving}>Voltar</button>
          {savedSale && canDiscard && <button type="button" className="button button--secondary" onClick={() => void openDiscard()} disabled={saving || uploading}>Descartar rascunho</button>}
          <button type="button" className="button button--primary" onClick={() => void confirmDraft()} disabled={saving || uploading}>{saving ? 'Confirmando...' : 'Confirmar pedido'}</button>
        </>}</div>
      </footer>
```

- Depois do `</form>`:

```tsx
    {discardOpen && savedSale && <SaleDiscardDialog companyId={companyId} sale={savedSale} onClose={() => setDiscardOpen(false)}
      onDiscarded={() => { autosave.stop(); onDiscarded({ id: savedSale.id, orderCode: savedSale.orderCode, companyId }); }} />}
```

- Fora do componente `SaleEditor` (ao lado de `SaleServiceModal`):

```tsx
const lowerFirst = (value: string) => value.charAt(0).toLowerCase() + value.slice(1);
function saveStatusText(state: SaveState) {
  switch (state.kind) {
    case 'pending': return 'Alterações pendentes…';
    case 'saving': return 'Salvando…';
    case 'saved': return `Salvo às ${state.at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    case 'needs-customer': return 'Escolha o cliente para salvar o rascunho';
    case 'invalid': return `Não salvo: corrija ${state.label}`;
    case 'denied': return `Não salvo: ${lowerFirst(PERMISSION_DENIED_MESSAGE)}`;
    case 'error': return `Não salvo: ${state.message}`;
    case 'conflict': return 'Não salvo: este rascunho foi alterado em outra aba ou por outra pessoa. Recarregar descarta o que você mudou depois do último salvamento.';
    case 'gone': return 'Este rascunho foi descartado.';
    case 'locked': return 'Este pedido já foi confirmado.';
    default: return '';
  }
}

/** Indicador do rascunho (D10): região viva sempre montada; os botões ficam fora dela. */
function SaveStatus({ state, onFocusField, onRetry, onReload }: { state: SaveState; onFocusField: (id: string) => void; onRetry: () => void; onReload: () => void }) {
  return <div className="sale-save-status">
    <p role="status">{saveStatusText(state)}</p>
    {state.kind === 'invalid' && <button type="button" className="sale-save-status__action" onClick={() => onFocusField(state.fieldId)}>Ir para o campo</button>}
    {state.kind === 'error' && <button type="button" className="sale-save-status__action" onClick={onRetry}>Tentar novamente</button>}
    {state.kind === 'conflict' && <button type="button" className="sale-save-status__action" onClick={onReload}>Recarregar</button>}
  </div>;
}
```

`frontend/src/features/sales/sales.css`, no fim:

```css
.sale-save-status { display: flex; align-items: center; gap: 0.75rem; min-height: 2rem; }
.sale-save-status p { margin: 0; }
.sale-save-status__action, .sale-confirm-issues button { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; text-decoration: underline; cursor: pointer; }
.sale-save-status__action { font-weight: 600; }
.sale-confirm-issues ul { margin: 0.5rem 0 0; padding-left: 1.25rem; }
```

(Sem transição nem animação: o texto troca no lugar, custo só de paint do texto.)

- [x] **Step 6: Typecheck**

Run: `npm run frontend:typecheck`
Expected: FAIL só em `SalesPage.tsx` (props novas obrigatórias de `SaleEditor`: `userId`, `onDraftSaved`, `onReload`, `onLocked`, `onGone`, `onDiscarded`). É resolvido na Task 17; não crie valores provisórios.

- [x] **Step 7: Deixar no working tree (não commitar)**

### Task 17: Portal – URL persistente, recarregar, conflito e descarte

**Files:**
- Modify: `frontend/src/features/sales/SalesPage.tsx`
- Test: `frontend/e2e/sale-drafts.spec.ts` (Task 15)

- [x] **Step 1: Acrescentar ao e2e os casos de permissão e de pedido confirmado em outra aba**

No fim de `frontend/e2e/sale-drafts.spec.ts`:

```ts
test('E12: 403 pausa o salvamento com o texto padrão e retoma na próxima alteração', async ({ page }) => {
  const server = newServer(detail(baseBody, 1));
  await openDraft(page, server);
  server.failNextPatch = 'denied';
  const notes = page.getByLabel('Observações da venda');
  await notes.fill('sem permissão');
  await expect(status(page)).toHaveText('Não salvo: você não tem permissão para realizar essa ação.');
  await notes.fill('agora vai');
  await expect(status(page)).toContainText('Salvo às');
  expect(server.sale?.notes).toBe('agora vai');
});

test('E13: rascunho confirmado em outra aba abre o pedido confirmado', async ({ page }) => {
  const server = newServer(detail(baseBody, 1));
  await openDraft(page, server);
  server.sale = detail(baseBody, 2, 'CONFIRMED');
  await page.getByLabel('Observações da venda').fill('tarde demais');
  await expect(page.getByText('Pedido #52663 já foi confirmado.')).toBeVisible();
  await expect(page.getByText('RASCUNHO #52663')).toHaveCount(0);
});
```

Run: `npm run test:e2e -w frontend -- e2e/sale-drafts.spec.ts -g "E12|E13"`
Expected: FAIL (o `SaleEditor` ainda exige props que a página não passa; o typecheck também acusa).

- [x] **Step 2: Estado e funções**

Acrescente:

```ts
  const [editorKey, setEditorKey] = useState(0);
  /** Id da venda aberta no editor: evita reabrir quando a própria página grava `?editar=` (D14). */
  const [editorSaleId, setEditorSaleId] = useState<string | null>(null);
```

Em `openEditor`, acrescente `setEditorSaleId(draft?.id ?? null);`. Substitua `created` e acrescente as funções abaixo (o `onClose` inline do `<SaleEditor>` passa a ser `closeEditor`):

```ts
  function setEditParams(sale: { id: string; companyId: string } | null) {
    setParams((previous) => { const next = new URLSearchParams(previous); if (sale) { next.set('editar', sale.id); next.set('empresa', sale.companyId); } else { next.delete('editar'); next.delete('empresa'); } return next; }, { replace: true });
  }
  function closeEditor() { setEditing(false); setEditingDraft(null); setEditorSaleId(null); setEditParams(null); }
  /** Primeiro salvamento do rascunho: a URL passa a apontar para ele (recarregar a página retoma). */
  function draftSaved(sale: SaleDetail) { if (editorSaleId !== sale.id) { setEditorSaleId(sale.id); setEditParams(sale); } }
  async function reloadDraft(saleId: string) {
    try { const sale = await api.sale(editorCompanyId, saleId); setEditingDraft(sale); setEditorKey((key) => key + 1); }
    catch { setToast('Não foi possível recarregar o pedido. Tente novamente.'); }
  }
  function lockedElsewhere(sale: SaleDetail) { closeEditor(); openDetail(sale.id, sale.companyId); setToast(`Pedido #${sale.orderCode} já foi confirmado.`); }
  function gone() { const saleCompanyId = editorCompanyId; closeEditor(); changed('Este rascunho foi descartado.', saleCompanyId); }
  function discarded(sale: { orderCode: string; companyId: string }) { closeEditor(); changed(`Rascunho #${sale.orderCode} descartado.`, sale.companyId); }
  function created(sale: Sale) {
    const existing = editingDraft;
    closeEditor();
    changed(`Pedido #${sale.orderCode} ${existing?.status === 'CONFIRMED' ? 'atualizado' : 'confirmado'} com sucesso.`, sale.companyId);
    if (!existing) openDetail(sale.id, sale.companyId);
    setPage(0); setStatus('ALL'); setSearch(''); setSearchInput('');
  }
```

Em `openEditor`, depois de `setEditing(true);`: `if (draft?.status === 'DRAFT') setEditParams(draft);` (abrir um rascunho pela lista ou pelo detalhe também deixa a URL retomável). Em `changeCompany` (troca pelo cabeçalho), acrescente `setEditorSaleId(null); setEditParams(null);`: sem isso a URL do rascunho seguraria a empresa antiga; o editor desmonta e envia o pendente com `keepalive`. No efeito de `workspaceNav`, acrescente `setEditorSaleId(null);` ao lado de `setEditing(false)`.

- [x] **Step 3: Efeito de `?editar=` sem limpar a URL do rascunho**

Substitua o efeito que hoje começa com `if (!params.get('editar') || !companies.data) return;` por:

```ts
  useEffect(() => {
    if (!params.get('editar') || !companies.data) return;
    if (editing && reviewId && reviewId === editorSaleId) return; // a URL aponta para o rascunho já aberto
    if (!reviewId || !reviewCompanyId) { setToast('Pedido ou empresa inválidos.'); setEditParams(null); return; }
    let active = true;
    void api.sale(reviewCompanyId, reviewId).then(detail => {
      if (!active) return;
      const actions = saleActions(detail, accessFor(reviewCompanyId), user.id);
      if (detail.status === 'DRAFT' && actions.edit) { openEditor(detail); return; } // D14: a URL do rascunho permanece
      if (detail.status === 'CANCELED' || !actions.edit) openDetail(detail.id, reviewCompanyId); else openEditor(detail);
      setEditParams(null);
    }).catch(() => { if (active) { setToast('Não foi possível abrir o pedido. Tente novamente.'); setEditParams(null); } });
    return () => { active = false; };
  }, [params, setParams, companies.data, reviewId, reviewCompanyId, editing, editorSaleId]);
```

- [x] **Step 4: Editor**

```tsx
    {editing && companies.data ? <SaleEditor key={editorKey} companyId={editorCompanyId} companies={companies.data.filter((c) => accessFor(c.id).can('sales.create') || c.id === editingDraft?.companyId)}
      draft={editingDraft} userId={user.id} onCompanyChange={changeEditorCompany} onClose={closeEditor} onCreated={created} onDraftSaved={draftSaved}
      onReload={(saleId) => void reloadDraft(saleId)} onLocked={lockedElsewhere} onGone={gone} onDiscarded={discarded} /> : <main ...>
```

(`resume` continua chamando `openEditor`.)

- [x] **Step 5: Rodar e ver passar**

Run: `npm run frontend:typecheck` → Expected: sem erros.
Run (com `npm run frontend:dev` no outro terminal): `npm run test:e2e -w frontend -- e2e/sale-drafts.spec.ts`
Expected: PASS (12 testes). Falhas típicas e causa: E01 sem URL → `draftSaved` não chamado (confira `onSaved` no hook); E07 sem "Recarregar" → `fail` não distingue `VERSION_CONFLICT`; E09 sai sem perguntar → `flush` devolvendo `saved: true` com `invalid`.

- [ ] **Step 6: Verificar teclado e leitor de tela (CA11)**

A região viva e o retorno de foco passaram no Chromium, assim como a navegação por teclado. A escuta em NVDA ou Narrador está pendente.

Manual, com `npm run frontend:dev`: Tab percorre Voltar → Descartar rascunho → Confirmar pedido; o texto do indicador é anunciado (NVDA/Narrador) ao mudar; "Ir para o campo" e cada pendência levam o foco ao campo; Esc fecha o diálogo de descarte e devolve o foco. Registre o resultado na entrega da etapa.

- [x] **Step 7: Deixar no working tree (não commitar)**

---

## Etapa 7 – CRM no frontend

### Task 18: Proposta com pedido vinculado

**Files:**
- Modify: `frontend/src/features/crm/ProposalEditor.tsx` (rótulos de eventos; banner do vínculo; botão "Criar pedido")
- Modify: `frontend/src/features/crm/ProposalsPage.tsx` (texto da configuração)
- Create: `frontend/e2e/proposal-linked-sale.spec.ts`

- [x] **Step 1: Escrever o e2e que falha**

```ts
// frontend/e2e/proposal-linked-sale.spec.ts
import { expect, test } from '@playwright/test';
import { ALL_PERMISSIONS } from '@gestaonf/permissions';

const ORIGIN = new URL(process.env.E2E_BASE_URL || `${process.env.LOCAL_HTTPS_ENABLED === 'true' ? 'https' : 'http'}://127.0.0.1:3001`).origin;
const COMPANY = '11111111-1111-4111-8111-111111111111', PROPOSAL = '88888888-8888-4888-8888-888888888888', SALE = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const CONTACT = '22222222-2222-4222-8222-222222222222', OPPORTUNITY = '33333333-3333-4333-8333-333333333333', CUSTOMER = '44444444-4444-4444-8444-444444444444', SERVICE = '55555555-5555-4555-8555-555555555555';
type Linked = { id: string; orderCode: string; status: 'DRAFT' | 'CONFIRMED' } | null;
const proposal = (status: 'ACCEPTED' | 'CONVERTED', sale: Linked) => ({ id: PROPOSAL, companyId: COMPANY, proposalNumber: 1, proposalCode: 'P-000001', contactId: CONTACT, opportunityId: OPPORTUNITY,
  customerId: CUSTOMER, title: 'Implantação de CRM', recipientName: 'Maria Silva', recipientOrganization: null, recipientEmail: null, recipientTaxId: null, commercialDescription: null,
  paymentTerms: null, notes: null, terms: null, validUntil: null, subtotalAmount: '5000.00', discountAmount: '0.00', totalAmount: '5000.00', status, effectiveStatus: status,
  version: 4, createdAt: '2026-11-20T10:00:00Z', updatedAt: '2026-11-20T10:00:00Z', sentAt: '2026-11-20T10:00:00Z', acceptedAt: '2026-11-21T10:00:00Z', declinedAt: null,
  convertedAt: status === 'CONVERTED' ? '2026-11-22T10:00:00Z' : null, declineReason: null, sale,
  items: [{ id: 'item1', proposalId: PROPOSAL, serviceId: SERVICE, position: 1, serviceNameSnapshot: 'Consultoria CRM', descriptionSnapshot: null, unitLabelSnapshot: 'UN', quantity: '1.0000',
    unitPrice: '5000.00', discountType: 'AMOUNT', discountInput: '0.00', grossAmount: '5000.00', discountAmount: '0.00', totalAmount: '5000.00' }] });

const cases: Array<{ name: string; status: 'ACCEPTED' | 'CONVERTED'; sale: Linked; text: string | null; button: string }> = [
  { name: 'rascunho vinculado', status: 'ACCEPTED', sale: { id: SALE, orderCode: '52663', status: 'DRAFT' }, text: 'Pedido #52663 em rascunho, aguardando confirmação.', button: 'Continuar pedido' },
  { name: 'pedido confirmado', status: 'CONVERTED', sale: { id: SALE, orderCode: '52663', status: 'CONFIRMED' }, text: 'Pedido #52663 confirmado.', button: 'Abrir pedido' },
  { name: 'sem pedido', status: 'ACCEPTED', sale: null, text: null, button: 'Criar pedido' },
];
for (const item of cases) test(`E11: proposta com ${item.name}`, async ({ page }) => {
  await page.addInitScript((id) => { sessionStorage.setItem('gestaonf.companyId', id); }, COMPANY);
  await page.route('**:4030/**', async (route) => {
    const request = route.request(), path = new URL(request.url()).pathname;
    const reply = (json: unknown) => route.fulfill({ json, headers: { 'access-control-allow-origin': ORIGIN, 'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'Content-Type, X-Company-Id, Idempotency-Key', 'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS' } });
    if (request.method() === 'OPTIONS') return reply({});
    if (path === '/auth/me') return reply({ id: 'user', name: 'Pedro', email: 'pedro@example.test', avatarId: null, profileVersion: 1 });
    if (path === '/companies') return reply([{ id: COMPANY, tradeName: 'Alfa Serviços', accountId: 'acc1', logoId: null, roleLabel: 'OWNER', accountOwner: true, permissions: [...ALL_PERMISSIONS] }]);
    if (path === `/crm/proposals/${PROPOSAL}`) return reply(proposal(item.status, item.sale));
    if (path === '/crm/proposals') return reply({ items: [], total: 0, limit: 20, offset: 0, summary: { total: 0, totalAmount: '0.00', sent: 0, expired: 0, accepted: 0, converted: 0 } });
    return reply({ items: [], total: 0 });
  });
  await page.goto(`/propostas?abrir=${PROPOSAL}&empresa=${COMPANY}`);
  if (item.text) await expect(page.getByText(item.text)).toBeVisible();
  await expect(page.getByRole('button', { name: item.button })).toBeVisible();
  if (item.sale) await expect(page.getByRole('button', { name: 'Criar pedido' })).toHaveCount(0);
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `npm run test:e2e -w frontend -- e2e/proposal-linked-sale.spec.ts`
Expected: FAIL em "rascunho vinculado" e "pedido confirmado" (texto atual "Pedido 52663 vinculado." e botão "Abrir pedido"; "Criar pedido" aparece junto no caso ACCEPTED com rascunho).

- [x] **Step 3: Implementar**

`ProposalEditor.tsx`:
- rótulos de eventos (`const actions: Record<string, string> = { ... }`): mantenha `CONVERTED: 'Pedido criado'` (histórico) e acrescente `SALE_DRAFT_CREATED: 'Pedido criado em rascunho', SALE_DRAFT_DISCARDED: 'Rascunho do pedido descartado', SALE_CONFIRMED: 'Pedido confirmado', CONVERSION_REVERTED: 'Pedido excluído; proposta disponível para novo pedido'`.
- banner do vínculo (linha que começa com `{current?.sale && <div className="proposal-linked-sale">`): substitua por

```tsx
        {current?.sale && <div className="proposal-linked-sale"><Check size={17} /> {current.sale.status === 'DRAFT' ? `Pedido #${current.sale.orderCode} em rascunho, aguardando confirmação.` : `Pedido #${current.sale.orderCode} confirmado.`} <button type="button" onClick={() => { if (current.sale) navigate(`/portal-de-servicos?editar=${current.sale.id}&empresa=${companyId}`); }}>{current.sale.status === 'DRAFT' ? 'Continuar pedido' : 'Abrir pedido'} <ArrowRight size={14} /></button></div>}
```

- botão "Criar pedido": a condição `current?.status === 'ACCEPTED' && access.can('proposals.convert')` passa a `current?.status === 'ACCEPTED' && !current.sale && access.can('proposals.convert')`.

`ProposalsPage.tsx`: o texto `Marcar negociação como ganha quando a proposta aceita virar pedido` passa a `Marcar negociação como ganha quando o pedido da proposta for confirmado`.

- [x] **Step 4: Rodar e ver passar**

Run: `npm run frontend:typecheck` → Expected: sem erros.
Run: `npm run test:e2e -w frontend -- e2e/proposal-linked-sale.spec.ts` → Expected: PASS (3 testes).

- [x] **Step 5: Deixar no working tree (não commitar)**

---

## Etapa 8 – Correção de dados legados (condicional)

### Task 19 (condicional, Q1): Correção única dos dados legados do CRM

**Executar só se o Pedro aprovar a Q1.** Sem aprovação, pule para a Task 20 e registre "Q1 pendente" na entrega.

**Files:**
- Create: `backend/database/drizzle/00NN_sale_drafts_crm_legacy.sql` (+ journal), via `npm run db:generate -w backend/database -- --custom --name=sale_drafts_crm_legacy`
- Create/Test: `backend/tests/sale-drafts-legacy.test.ts`
- Modify: `backend/tests/sale-drafts-schema.test.ts` (`holdLast: 2`, porque a migração da Task 2 deixa de ser a última)

- [ ] **Step 1: Escrever o teste que falha**

```ts
// backend/tests/sale-drafts-legacy.test.ts
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { CrmModule } from '../src/crm/crm.module.js';
import { LeadCaptureService } from '../src/crm/lead-capture.service.js';
import { ProposalsService } from '../src/crm/proposals.service.js';
import { createLeadSchema } from '../src/crm/crm.schemas.js';
import { createProposalSchema } from '../src/crm/proposal.schemas.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';
import { createTestDatabase, seed, startApp, type TestDb } from './sale-drafts-harness.js';

let database: Awaited<ReturnType<typeof createTestDatabase>>, db: TestDb, app: NestFastifyApplication;
beforeAll(async () => { database = await createTestDatabase({ holdLast: 1 }); db = database.db; app = await startApp(db, [CrmModule]); }, 60_000);
afterAll(async () => { if (app) await app.close(); if (database) await database.drop(); vi.unstubAllEnvs(); });

describe('correção dos dados legados do CRM', () => {
  it('proposta CONVERTED sem pedido confirmado volta a ACCEPTED e a vitória automática é desfeita', async () => {
    const data = await seed(db), ctx = { userId: data.owner, companyId: data.company };
    const owner = await resolveActor(db, data.owner, data.company);
    if (!owner) throw new Error('Titular sem vínculo no teste');
    const proposals = app.get(ProposalsService), capture = app.get(LeadCaptureService);
    const lead = await capture.create(ctx, createLeadSchema.parse({ lead: { name: 'João' }, interest: { primaryServiceId: data.service } }), randomUUID());
    const created = await proposals.create(ctx, createProposalSchema.parse({ opportunityId: lead.opportunityId, newCustomer: {}, items: [{ serviceId: data.service, quantity: '1.0000', unitPrice: '100.00' }] }), randomUUID());
    const id = String(created.proposalId);
    await proposals.transition(ctx, id, 'send', { expectedVersion: 1 }, randomUUID());
    await proposals.transition(ctx, id, 'accept', { expectedVersion: 2 }, randomUUID());
    await proposals.convert(ctx, id, { expectedVersion: 3 }, randomUUID(), owner);
    // Estado legado: conversão antiga marcava CONVERTED e WON (causa proposal:<id>) com a venda ainda em rascunho.
    await db.update(s.crmProposals).set({ status: 'CONVERTED', convertedAt: new Date(), version: 4 }).where(eq(s.crmProposals.id, id));
    await db.update(s.crmOpportunities).set({ commercialStatus: 'WON', closedAt: new Date() }).where(eq(s.crmOpportunities.id, lead.opportunityId));
    const [opportunity] = await db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, lead.opportunityId));
    await db.insert(s.crmActivities).values({ companyId: data.company, contactId: opportunity.contactId, opportunityId: opportunity.id, kind: 'STATUS_CHANGED', actorType: 'USER',
      actorUserId: data.owner, changes: { before: 'NEW', after: 'WON' }, causeReference: `proposal:${id}`, recordedAt: sql`now() - interval '1 minute'` });
    await database.applyHeldMigrations();
    const [proposal] = await db.select().from(s.crmProposals).where(eq(s.crmProposals.id, id));
    expect([proposal.status, proposal.convertedAt, proposal.version]).toEqual(['ACCEPTED', null, 5]);
    const [event] = await db.select().from(s.crmProposalEvents).where(and(eq(s.crmProposalEvents.proposalId, id), eq(s.crmProposalEvents.eventType, 'CONVERSION_REVERTED')));
    expect(event.actorType).toBe('SYSTEM');
    const [after] = await db.select().from(s.crmOpportunities).where(eq(s.crmOpportunities.id, lead.opportunityId));
    expect([after.commercialStatus, after.closedAt]).toEqual(['NEW', null]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts-legacy.test.ts`
Antes de rodar, gere o arquivo vazio: `npm run db:generate -w backend/database -- --custom --name=sale_drafts_crm_legacy` (assim ele é a última migração e é o que o teste retém). Expected: FAIL em `expect([proposal.status, ...])`: a proposta continua `CONVERTED` (migração ainda vazia).

- [ ] **Step 3: Escrever a migração**

Conteúdo de `backend/database/drizzle/00NN_sale_drafts_crm_legacy.sql` (dois comandos; o segundo enxerga o resultado do primeiro):

```sql
-- Q1: proposta só fica CONVERTED com pedido confirmado. As demais voltam a ACCEPTED, com evento e atividade de sistema.
WITH reverted AS (
  UPDATE crm_proposals p SET status = 'ACCEPTED', converted_at = NULL, version = p.version + 1, updated_at = now()
  WHERE p.status = 'CONVERTED'
    AND NOT EXISTS (SELECT 1 FROM sales s WHERE s.company_id = p.company_id AND s.source_proposal_id = p.id AND s.status = 'CONFIRMED')
  RETURNING p.id, p.company_id, p.contact_id, p.opportunity_id, p.proposal_number
), events AS (
  INSERT INTO crm_proposal_events (company_id, proposal_id, actor_type, event_type, before, after, reason)
  SELECT company_id, id, 'SYSTEM', 'CONVERSION_REVERTED', '{"status":"CONVERTED"}'::jsonb, '{"status":"ACCEPTED"}'::jsonb,
    'Correção: a proposta só fica convertida quando o pedido é confirmado.' FROM reverted
  RETURNING id, proposal_id
)
INSERT INTO crm_activities (company_id, contact_id, opportunity_id, proposal_id, kind, actor_type, cause_reference, changes)
SELECT r.company_id, r.contact_id, r.opportunity_id, r.id, 'PROPOSAL_CONVERSION_REVERTED', 'SYSTEM', 'proposal-event:' || e.id,
  jsonb_build_object('proposalCode', 'P-' || lpad(r.proposal_number::text, 6, '0'), 'eventId', e.id, 'status', 'ACCEPTED')
FROM reverted r JOIN events e ON e.proposal_id = r.id;--> statement-breakpoint
-- Negociação ganha automaticamente pela conversão (causa proposal:<id>) de proposta que voltou a ACCEPTED, sem mudança manual depois: volta à situação anterior (fallback QUALIFIED).
WITH last_change AS (
  SELECT DISTINCT ON (a.opportunity_id) a.opportunity_id, a.cause_reference, a.changes
  FROM crm_activities a WHERE a.kind = 'STATUS_CHANGED' AND a.opportunity_id IS NOT NULL
  ORDER BY a.opportunity_id, a.recorded_at DESC, a.id DESC
), targets AS (
  SELECT o.id, CASE WHEN lc.changes->>'before' IN ('NEW','CONTACTING','QUALIFIED','DISQUALIFIED','LOST') THEN lc.changes->>'before' ELSE 'QUALIFIED' END AS target
  FROM crm_opportunities o
  JOIN last_change lc ON lc.opportunity_id = o.id
  JOIN crm_proposals p ON p.company_id = o.company_id AND lc.cause_reference = 'proposal:' || p.id::text
  WHERE o.commercial_status = 'WON' AND p.status = 'ACCEPTED'
), updated AS (
  UPDATE crm_opportunities o SET commercial_status = t.target, closed_at = CASE WHEN t.target IN ('LOST','DISQUALIFIED') THEN now() ELSE NULL END,
    version = o.version + 1, updated_at = now(), last_activity_at = now()
  FROM targets t WHERE o.id = t.id
  RETURNING o.id, o.company_id, o.contact_id, t.target
)
INSERT INTO crm_activities (company_id, contact_id, opportunity_id, kind, actor_type, cause_reference, changes)
SELECT company_id, contact_id, id, 'STATUS_CHANGED', 'SYSTEM', 'migration:sale-drafts', jsonb_build_object('before', 'WON', 'after', target) FROM updated;
```

Antes de aplicar em produção, rode as consultas de contagem equivalentes (SELECT com os mesmos filtros) e informe os números ao Pedro.

- [ ] **Step 4: Ajustar o teste da migração da Task 2**

Em `backend/tests/sale-drafts-schema.test.ts`, troque `createTestDatabase({ holdLast: 1 })` por `createTestDatabase({ holdLast: 2 })` (as duas migrações desta funcionalidade ficam retidas e são aplicadas juntas depois de semear as vendas legadas).

- [ ] **Step 5: Rodar e ver passar**

Run: `npm run db:check` → Expected: sem divergências.
Run: `npm run test -w @gestaonf/api -- tests/sale-drafts-legacy.test.ts tests/sale-drafts-schema.test.ts` → Expected: PASS (3 testes).

- [ ] **Step 6: Deixar no working tree (não commitar)**

---

## Etapa 9 – Ajuda do produto

### Task 20: Ajuda do produto (D16)

**Files:**
- Modify: `backend/src/support/help/portal-servicos.md`, `financeiro.md`, `permissoes-e-acesso.md`, `emitir-nfse.md`, `propostas.md`, `crm.md`

Sem teste automatizado (texto). Verificação: `grep` dos termos antigos no fim da tarefa.

- [x] **Step 1: `portal-servicos.md`**

Passo 7 passa a ser:

```md
7. A venda vira **rascunho** e é salva automaticamente assim que tiver o cliente e um serviço. O indicador ao lado dos botões mostra "Salvando…", "Salvo às HH:MM" ou o que falta corrigir. Quando estiver tudo pronto, clique em **Confirmar pedido**: só então o pedido entra no **Financeiro**.
```

O parágrafo "Para acompanhar..." passa a:

```md
Para acompanhar, use as abas **Todos**, **Confirmados**, **Rascunhos** e **Excluídas** e o campo de busca (pedido, OS ou cliente). Clique em um pedido para abrir. No rascunho, tudo o que você altera é salvo sozinho; o rascunho pode ficar incompleto (sem data, sem forma de pagamento ou com valores que ainda não fecham), mas valores inválidos, como zero ou negativo, não são salvos até você corrigir. **Confirmar pedido** confere tudo e lista o que falta, com um atalho para cada campo. **Voltar** sai do rascunho (o que foi salvo continua lá). **Descartar rascunho** apaga o rascunho e os anexos de vez; o número do pedido não é reutilizado. Para consultar baixas e estornos, no menu **⋯** do pedido confirmado use **Ir para o financeiro**. Para excluir um pedido confirmado, use o menu **⋯** e clique em **Excluir**: o sistema pede o motivo, e o pedido fica no histórico como **Excluída**. Recebimentos ou NFS-e ativos impedem a exclusão.
```

No parágrafo de permissões, troque "Rascunhos são alterados por quem tem **Criar vendas**." por "Rascunhos são alterados por quem tem **Criar vendas**. Descartar o próprio rascunho exige **Criar vendas**; o rascunho de outra pessoa, **Excluir venda**." e troque "**Excluir** exige **Excluir venda**." por "**Excluir** (só pedido confirmado) exige **Excluir venda**."

Em "Problemas comuns", substitua os três primeiros itens e o item do rascunho depois de falha por:

```md
- "Não salvo: corrija …": um campo tem valor inválido (vazio, zero ou negativo). Clique em **Ir para o campo**, corrija, e o salvamento volta sozinho.
- "Escolha o cliente para salvar o rascunho": o rascunho só nasce com o cliente e um serviço.
- **Confirmar pedido** mostrou uma lista do que falta: clique em cada item para ir ao campo. A soma das formas de pagamento precisa ser igual ao total dos serviços.
- "Não salvo: sem conexão com o sistema.": clique em **Tentar novamente**; o que você preencheu continua na tela.
- "Este rascunho foi alterado em outra aba ou por outra pessoa": clique em **Recarregar** para ver a versão atual. O que você mudou depois do último salvamento é descartado.
```

- [x] **Step 2: Demais artigos**

- `financeiro.md`, logo depois do primeiro parágrafo de "O que é": `Rascunhos não aparecem aqui: os recebimentos de um pedido só entram no Financeiro quando ele é confirmado no **Portal de Serviços**, inclusive os marcados como **Já recebida**.`
- `permissoes-e-acesso.md`: a frase "**Criar vendas** permite montar e alterar rascunhos." vira "**Criar vendas** permite montar, alterar e confirmar rascunhos e descartar os próprios rascunhos; descartar o rascunho de outra pessoa exige **Excluir venda**." e o item do menu **⋯** vira "No menu **⋯** da venda confirmada, **Excluir** aparece para quem tem a permissão **Excluir venda**; no rascunho, a opção é **Descartar rascunho**. A venda excluída continua no histórico, com a situação **Excluída**; o rascunho descartado é apagado."
- `emitir-nfse.md`, passo 2: "Se o pedido estiver como **Rascunho**, clique nele e depois em **Confirmar pedido**. A nota só é emitida de pedido confirmado."
- `propostas.md`: o passo 9 vira "Com a proposta aceita, clique em **Criar pedido**. O pedido nasce como **rascunho** no **Portal de Serviços** e a proposta mostra **Continuar pedido**. A proposta passa a **Convertida** (e, se configurado, a negociação a **Ganho**) só quando o pedido é confirmado. Se o rascunho for descartado, a proposta continua **Aceita** e pode gerar outro pedido. Se o pedido confirmado for excluído, a proposta volta a **Aceita** e a negociação volta à situação anterior, quando foi ganha por esse pedido." O item "O botão **Criar pedido** só aparece com a proposta aceita." vira "O botão **Criar pedido** só aparece com a proposta aceita e sem pedido vinculado."
- `crm.md`, depois da frase das situações comerciais: "Com a opção das propostas ligada, a negociação vira **Ganho** quando o pedido da proposta é confirmado no **Portal de Serviços**, e volta à situação anterior se esse pedido for excluído (a menos que alguém tenha mudado a situação depois)."

- [x] **Step 3: Verificar termos antigos**

Run: `grep -rn "Registrar venda de serviço\|Tentar confirmar\|Salvar alterações\*\* guarda sem confirmar\|virar pedido" backend/src/support/help`
Expected: nenhuma linha.

- [x] **Step 4: Deixar no working tree (não commitar)**

---

## Etapa 10 – Verificação final

### Task 21: Suítes, tipos e migração

**Files:** nenhum.

- [x] **Step 1: Backend**

Run: `npm run test -w @gestaonf/api -- tests/sale-drafts-schema.test.ts tests/sale-confirmation-rules.test.ts tests/sale-drafts.test.ts tests/proposal-sale-link.test.ts` (e `tests/sale-drafts-legacy.test.ts` se a Task 19 foi executada)
Expected: PASS em todos.

- [x] **Step 2: Tipos e migração**

Run: `npm run backend:typecheck && npm run db:typecheck && npm run frontend:typecheck && npm run db:check`
Expected: sem erros.

- [x] **Step 3: E2E**

Com `npm run frontend:dev` em outro terminal:
Run: `npm run test:e2e -w frontend -- e2e/sale-drafts.spec.ts e2e/proposal-linked-sale.spec.ts`
Expected: PASS (15 testes).

- [x] **Step 4: Conferência manual curta**

Com a API real (`npm run backend:dev`) e o banco local: criar rascunho, recarregar a página no meio da digitação (deve retomar o último estado salvo), confirmar, ver no Financeiro; converter uma proposta aceita, confirmar o pedido (proposta Convertida, negociação Ganho), excluir o pedido (proposta Aceita, negociação na situação anterior).

- [x] **Step 5: Deixar no working tree (não commitar)** e entregar o resumo: tarefas, testes executados, Q1/Q3/Q4 pendentes.

---

### Resultado da verificação integrada

- Checkout `GestaoNF-rascunho-integrado`, branch `codex/vendas-rascunho-integrado` com base na `main` `735c016`. O formulário mantém a nova UX.
- O Revisor aprovou a integração. Passaram 54 testes em PostgreSQL isolado, 37 testes Playwright, os três typechecks, `db:check` e `git diff --check`. A compilação de produção do frontend também passou.
- Em Chromium com a API real e PostgreSQL isolado, passaram retomada pela URL, confirmação por teclado, entrada no Financeiro, vínculo e reversão do CRM, descarte e retorno do foco.
- A Task 19 permanece condicional à aprovação da Q1. Na Task 17, a escuta do anúncio em NVDA ou Narrador está pendente.

## Self-review

**Cobertura Spec → tarefas** (numeração da Spec salva; "subst." = item da seção "Decisões que substituem a Spec")

| Requisito | Tarefas | Verificação |
|---|---|---|
| D01, CA01 (sem financeiro no rascunho) | 6, 7 | teste "fora do financeiro" |
| D02, CA08 (venda confirmada inalterada) | 16 (`submit` só para `confirmedEdit`) | typecheck; conferência manual da Task 21 |
| D03, D23 (subst. 2), CA07 (descarte) | 10, 14, 16 | testes "descartar rascunho"; E08 |
| D04, CA02 (nascimento) | 12, 13, 16 | E01 |
| D05 (botões) | 16 | E05, E08, E09 |
| D06 (aba Todos soma rascunhos) | — (comportamento atual de `overview`, sem mudança) | — |
| D07, CA09 (histórico de OS) | 3, 4, 6 | testes "não grava histórico de OS" e "confirmação válida" |
| D08 (sem migração de dados da venda) | 2 | teste de backfill |
| D09 revertida (subst. 1), CA03, CA04 | 4, 12, 16 | teste "aceita incompleto e recusa linha inválida"; E02, E03 |
| D10, CA11 (indicador) | 16 | E01–E03, E06, E12; verificação manual da Task 17 |
| D11, CA06 (conflitos) | 13, 17 | E06, E07, E12, E13; 404 coberto pelo hook (`onGone`) |
| D12 (anexo) | 14 | E10 |
| D13, D27 (inativos) | 4, 5, 6 | testes "serviço inativado" e "pendências" |
| D14 (URL, empresa) | 16, 17 | E01 |
| D15 (salvamento) | 12, 13 | E01, E02 |
| D16, CA10 (ajuda) | 20 | grep |
| D17, D18, D20, D21, D28, D30 | removidas (subst. 1 e 2) | — |
| D19, CA05 (422) | 5, 6, 16 | testes de `confirmationIssues` e "pendências"; E05 |
| D22 (registro de números) | 2, 3, 10 | testes de criação e descarte |
| D24 (excluir só confirmada) | 9, 14 | teste "SALE_IS_DRAFT" |
| D25 / P1 (quem descarta) | 10, 14 | teste de permissões do descarte |
| D26 (`finance.receive` por diferença) | 4, 12 | teste "finance.receive só para recebimento incluído ou alterado" |
| D29 (rota de OS) | 4 | teste "rota de OS foi removida" |
| D31 (Nero) | 9 (`cancelar_venda`) | typecheck (ordem de lock coberta pelos testes de cancelamento) |
| D32 + subst. 5 (proposta) | 2, 8, 9, 10, 18 | `proposal-sale-link.test.ts`; E11 |
| subst. 6 (negociação) | 8, 9 | testes de vitória, reversão, mudança manual e fallback |
| subst. 4 / P3 (só positivos) | 4 (servidor), 5, 12, 16 | E03, E04 |
| R08 (concorrência) | 3, 4, 8, 10 | POST/PATCH/conversão simultâneos; descarte × confirmação × salvamento |
| Q1 (dados legados) | 19, condicional | `sale-drafts-legacy.test.ts` |

**Lacunas conscientes:** sem e2e de "Editar venda" confirmada (antigo E15): o caminho foi isolado em `submit` com a mesma validação de antes; fica na conferência manual. Sem teste do worker R2 (antigo T13): o descarte usa o mesmo estado `DELETING` que o worker já trata; o teste verifica o estado entregue ao worker.

**Placeholders:** nenhum "TBD"/"TODO". Os únicos pontos abertos são decisões do Pedro (Q1, Q3, Q4), marcados no texto e com tarefa condicional ou troca local indicada.

**Consistência de nomes e tipos:**
- Harness: `createTestDatabase({ holdLast })`, `applyHeldMigrations`, `drop`, `startApp`, `seed`, `grant`, `call` (Tasks 1, 2, 3, 8, 19).
- Backend: `ORDER_CODE_TAKEN` (3); `confirmationIssues`, `ConfirmationFacts`, `ConfirmationIssue` (5, 6); `lockProposalInTx`, `recordProposalEventInTx`, `markProposalSaleConfirmedInTx` (8), `revertProposalConversionInTx` (9), `recordSaleDraftDiscardedInTx` (10); `releaseSaleFilesInTx`, `discardDraft`, `discardSaleSchema` (10); códigos `SALE_NOT_READY`, `SALE_IS_DRAFT`, `SALE_HAS_FISCAL_RECORDS`, `SALE_HAS_RECEIVABLES`, `SALE_LOCKED`, `VERSION_CONFLICT`.
- Frontend: `toDraftRequest(form, { saved, canReceive })`, `DraftRequest`, `draftKey`, `requestKey`, `sameDraft`, `serverFieldId`, `fieldIds`, `blockSignKeys`, `unsigned` (12); `useSaleAutosave` devolve `{ state, now, blur, retry, flush, stop }` e recebe `{ enabled, companyId, initial, request, onSaved, onGone, onLocked }` (13, 16); `saleActions(sale, access, userId)` com `discard` (14); props novas do `SaleEditor`: `userId`, `onDraftSaved`, `onReload(saleId)`, `onLocked(sale)`, `onGone()`, `onDiscarded({ id, orderCode, companyId })` (16, 17); `api.discardSale`, `createSale/updateSale(..., { keepalive })` (11).
- Contagens esperadas: `sale-drafts.test.ts` 18; `proposal-sale-link.test.ts` 9; `sale-confirmation-rules.test.ts` 5; `sale-drafts-schema.test.ts` 2; e2e 12 + 3.
