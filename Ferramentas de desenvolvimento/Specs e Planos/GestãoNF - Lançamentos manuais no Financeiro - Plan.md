# GestãoNF — Lançamentos manuais no Financeiro — Plano de implementação

> **Para os agentes de execução** — Siga a skill `superpowers:subagent-driven-development` com os papéis Implementador e Revisor. Use os passos com caixas `- [x]` para acompanhar a execução. Entregue as alterações na árvore de trabalho para revisão de Pedro, conforme a regra do GestãoNF sobre Git.

**Goal** — Registrar, consultar, baixar e estornar parcelas de Receita e Despesa no Financeiro e permitir que o mesmo cadastro seja cliente e fornecedor.

**Architecture** — O Financeiro grava lançamentos, parcelas e movimentos manuais em tabelas próprias. Uma projeção de leitura reúne parcelas manuais e de vendas confirmadas. Vendas, Nero e Relatórios seguem o contrato atual de recebíveis. O papel de fornecedor é uma flag no cadastro existente.

**Tech Stack** — React, TanStack Query, Vite, NestJS/Fastify, Zod, PostgreSQL, Drizzle, Vitest e Playwright.

**Spec aprovada** — [[GestãoNF - Lançamentos manuais no Financeiro - Spec]].

**Repositório** — `C:\Users\pedro\Documents\GitHub\GestaoNF`. **Base aplicada** — Princípios de Engenharia, Engenharia Backend, Engenharia Frontend 00–05 e 07–12 e Superpowers 5.1.0, skill `writing-plans`.

---

## Preparação

- [x] Registrar `git status --short` e `git diff --stat`. Preservar as alterações em andamento, em especial `FinancePage.tsx`, `finance.css`, `CustomersPage.tsx` e `FilterPanel`. O índice do Git fica sob controle do usuário.
- [x] Conferir o tip de `backend/database/drizzle/meta/_journal.json`. Na elaboração do Plan, o último índice era 59, com `0059_nero_media_ordinals`. A próxima migration é `0060_finance_manual_entries` se o tip permanecer nesse ponto. Se houver uma migration posterior, gerar com a numeração seguinte.
- [x] Ler `ArquivosMD/procedimento-padrao-testes.md`. Registrar a origem dos casos, scripts e artefatos temporários. Mantê-los disponíveis para a revisão da etapa e para a revisão integrada. Depois, remover apenas os criados para esta entrega, preservando testes, ferramentas e configurações anteriores.
- [x] Em cada etapa A–D, repassar ao Implementador e ao Revisor os caminhos de Spec e Plan, a responsabilidade e os comandos. Iniciar a revisão ao receber a entrega da etapa. Retornar achados de implementação à mesma thread do Implementador e voltar ao mesmo Revisor. Encaminhar lacunas de planejamento ao Arquiteto. Avançar após a aprovação da etapa e fechar com revisão integrada.

## Mapa de arquivos

| Arquivos | Responsabilidade |
| --- | --- |
| `packages/permissions/src/catalog.ts`, `packages/permissions/src/screens.ts` | Permissões manuais e rótulo da tela Clientes/Fornecedores. |
| `backend/database/src/schema.ts`, `backend/database/drizzle/0060_finance_manual_entries.sql`, `backend/database/drizzle/meta/0060_snapshot.json`, `backend/database/drizzle/meta/_journal.json` | Flag, persistência, índices, constraints e migration. Numeração conforme o tip real. |
| `backend/src/customers/customers.schemas.ts`, `backend/src/customers/customers.service.ts` | Semântica da flag na API de Clientes. |
| `shared/finance/package.json`, `shared/finance/manual-schedule.ts`, `backend/Dockerfile`, `frontend/Dockerfile` | Regra pura usada pelo servidor e pela prévia. O package local delimita ESM e os Dockerfiles incluem o diretório. |
| `backend/src/finance/finance-manual.schemas.ts`, `backend/src/finance/finance-manual.service.ts`, `backend/src/finance/finance-manual.controller.ts`, `backend/src/finance/finance.module.ts` | Validação, gravação, detalhe e rotas manuais. |
| `backend/src/finance/finance-sale-balances.ts`, `backend/src/finance/finance-read.service.ts`, `backend/src/finance/finance-ledger.schemas.ts`, `backend/src/finance/finance-ledger.service.ts`, `backend/src/finance/finance-ledger.controller.ts` | Fonte de saldo de venda, projeção das duas origens, filtros, cursor e resumo. |
| `frontend/src/api/client.ts`, `frontend/src/api/finance-manual.types.ts` | Cliente HTTP e contratos da lista, resumo, detalhe e mutações. |
| `frontend/src/features/customers/CustomerForm.tsx`, `frontend/src/features/customers/CustomersPage.tsx`, `frontend/src/features/customers/customer-form.css` | Chave Fornecedor e identificação do papel no cadastro. |
| `frontend/src/features/customers/CustomerLookup.tsx`, `frontend/src/features/customers/customer-lookup.css`, `frontend/src/features/sales/SaleEditor.tsx`, `frontend/src/features/sales/sales.css` | Busca compartilhada. Vendas continua responsável pelo cadastro rápido e autosave. |
| `frontend/src/features/finance/FinancePage.tsx`, `frontend/src/features/finance/finance.css`, `frontend/src/features/finance/finance-utils.ts`, `frontend/src/features/finance/FinanceManualEntryDialog.tsx`, `frontend/src/features/finance/FinanceManualInstallmentDialog.tsx`, `frontend/src/features/finance/finance-manual.css` | Lista, modal de criação, ficha da parcela, baixa e estorno. |
| `backend/tests/finance-manual-migration.test.ts`, `backend/tests/finance-manual-schedule.test.ts`, `backend/tests/finance-manual-http.test.ts`, `backend/tests/finance-ledger-http.test.ts`, `frontend/e2e/finance-manual.spec.ts` | Casos temporários de migração, cálculo, API e navegador. |

## Etapa A — Banco, permissões e cadastro

### A1 — Migração e integridade

**Arquivos** — Schema Drizzle, migration, snapshot, journal e catálogo do mapa. Teste em `backend/tests/finance-manual-migration.test.ts`.

- [x] Preparar o teste com `createTestDatabase('finance_manual_migration')` de `backend/tests/helpers/crm-test-env.ts`. Rodar `env.migrate(60)` para aplicar os índices 0–59 quando `0059` ainda for o predecessor. Derivar a contagem pelo journal em checkout posterior. Inserir cliente, membro e convite com os dados e permissões do schema anterior usando o cliente SQL. Aplicar as migrations restantes. Verificar o mesmo ID e CPF/CNPJ, `is_supplier = false`, as novas chaves aceitas pelos dois CHECKs, chave inexistente rejeitada com `23514` e FK de contraparte de outra empresa rejeitada com `23503`. Em caso separado, aplicar o histórico completo em banco vazio. Chamar `env.drop()` em `finally`.
- [x] Rodar `npm run test -w @gestaonf/api -- --maxWorkers=1 tests/finance-manual-migration.test.ts`. Esperar falha nas estruturas novas antes da migration.
- [x] Adicionar `finance.manual_create`, `finance.manual_settle` e `finance.manual_reverse` a `PERMISSION_KEYS`. Rótulos **Lançar valores**, **Baixar lançamentos manuais** e **Estornar baixas manuais**. Criação depende de `finance.access` e `customers.access`. As outras dependem de `finance.access`. Alterar o label da tela `customers` para **Clientes/Fornecedores**, conservando a rota.
- [x] Adicionar `isSupplier: boolean('is_supplier').default(false).notNull()`. Criar as tabelas conforme a matriz. Aplicar `ON DELETE RESTRICT` às FKs de histórico, seguindo o padrão de `receivables` e `receivableMovements`.

| Tabela | Campos e restrições |
| --- | --- |
| `finance_manual_entries` | `id`, `company_id`, `customer_id`, `customer_name_snapshot`, `type` com `REVENUE/EXPENSE`, `total_amount numeric(15,2) > 0`, `installment_count` inteiro de 1 a 100, `posted_on date`, `notes` até 2.000, `created_by_user_id` e `created_at timestamptz`. Único `(company_id,id)`. FKs para `customers(company_id,id)` e `company_users(company_id,user_id)`. Índice em `(company_id,created_at,id)`. |
| `finance_manual_installments` | `id`, `company_id`, `entry_id`, `number` de 1 a 100, `amount numeric(15,2) > 0` e `due_on date`. Únicos `(company_id,id)` e `(company_id,entry_id,number)`. FK composta para o lançamento. Índice `(company_id,due_on,id)`. |
| `finance_manual_movements` | `id`, `company_id`, `installment_id`, `kind` com `SETTLEMENT/REVERSAL`, `amount numeric(15,2) > 0`, `effective_on date`, `created_by_user_id`, `recorded_at timestamptz`, `reverses_movement_id` e `reason`. Único `(company_id,installment_id,id)` e índice `(company_id,installment_id,recorded_at,id)`. FKs para parcela, autoria e movimento original da mesma parcela. Índice único parcial `(company_id,reverses_movement_id) WHERE kind = 'REVERSAL'`. Baixa tem referência e motivo nulos. Estorno exige referência distinta de `id` e motivo de 3 a 100 caracteres. |
| `finance_manual_commands` | `company_id`, `idempotency_key uuid`, `actor_user_id`, `request_hash char(64)`, `result jsonb` e `created_at timestamptz`. Chave primária `(company_id,idempotency_key)`. FK de autoria para o vínculo da empresa. Resultado contém somente IDs técnicos. |

- [x] Gerar com `npm run db:generate -w backend/database -- --name finance_manual_entries`. Inspecionar SQL, journal e snapshot. O SQL inclui `ADD COLUMN is_supplier boolean DEFAULT false NOT NULL` e substitui `account_members_permissions_chk` e `user_invitations_permissions_chk` para reconhecer o catálogo completo. Se o Drizzle omitir a alteração de definição do CHECK, incluir os `DROP CONSTRAINT` e `ADD CONSTRAINT` explícitos com o marcador de statements do Drizzle. Preservar os arrays já concedidos.
- [x] Repetir o teste de migração, `npm run db:check` e `npm run permissions:test`. Esperar aprovação dos cenários de base atualizada, base vazia, constraints e catálogo. A ordem de implantação futura é migration seguida dos processos novos. Um rollback de código conserva os dados aditivos.

### A2 — Chave Fornecedor

**Arquivos** — Clientes no backend, frontend e cliente HTTP do mapa. Caso temporário de Clientes em `backend/tests/finance-manual-http.test.ts`, no grupo `cadastro fornecedor`.

- [x] Com API real, testar criação sem flag, criação com flag ligada, alteração de telefone omitindo flag e desligamento. Verificar o mesmo ID e situação. Preparar membro com autorização para inativação e sem `customers.edit`. Ao enviar somente `isSupplier`, esperar 403. Rodar `npm run test -w @gestaonf/api -- --maxWorkers=1 tests/finance-manual-http.test.ts -t "cadastro fornecedor"` e esperar falha inicial na flag.
- [x] Acrescentar `isSupplier: z.boolean().optional()` às entradas. Na criação gravar `input.isSupplier ?? false`. Na edição incluir em `.set()` somente se informado, inclusive quando é `false`. Incluir o campo nas projeções de Clientes e preservá-lo em atualizações de situação.
- [x] Tipar `Customer.isSupplier: boolean` e `CustomerInput.isSupplier?: boolean`. Vincular a chave **Fornecedor** ao campo de formulário iniciado em `customer?.isSupplier ?? false`. Mostrar **Fornecedor** ao lado do nome na tabela e no cartão móvel. Preservar filtros, navegação e invalidação de cache.
- [x] Repetir o caso de Clientes e executar `npm run typecheck`. Esperar que a omissão preserve o valor e o mesmo cadastro continue elegível para Vendas.

### A3 — Divisão e vencimentos compartilhados

**Arquivos** — `shared/finance/package.json`, `shared/finance/manual-schedule.ts`, os dois Dockerfiles e `backend/tests/finance-manual-schedule.test.ts`.

- [x] Escrever casos de R$ 100,00 em três, R$ 0,02 em três, R$ 0,01 em uma, máximo de `numeric(15,2)`, 31 de janeiro em ano comum e bissexto, dezembro para janeiro, data inválida e estouro do ano 9999. Rodar `npm run test -w @gestaonf/api -- tests/finance-manual-schedule.test.ts` e esperar falha pela ausência da função.
- [x] Criar `shared/finance/package.json` com `{"private":true,"type":"module"}`. Exportar `buildManualSchedule`, com erro por campo ou lista de parcelas, usando datas civis e dinheiro exato.

```ts
type Field = 'totalAmount' | 'installmentCount' | 'firstDueOn';
type Item = { number: number; amount: string; dueOn: string };
type Result = { ok: true; items: Item[] } | { ok: false; field: Field; message: string };

function daysInMonth(year: number, month: number): number {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function buildManualSchedule(totalAmount: string, installmentCount: number, firstDueOn: string): Result {
  const fail = (field: Field, message: string): Result => ({ ok: false, field, message });
  if (!/^(?:0|[1-9]\d{0,12})\.\d{2}$/.test(totalAmount)) {
    return fail('totalAmount', 'Informe um valor em reais com até duas casas decimais.');
  }
  if (!Number.isInteger(installmentCount) || installmentCount < 1 || installmentCount > 100) {
    return fail('installmentCount', 'Informe de 1 a 100 parcelas.');
  }
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(firstDueOn);
  if (!date) return fail('firstDueOn', 'Informe um vencimento válido.');
  const [year, month, day] = date.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return fail('firstDueOn', 'Informe um vencimento válido.');
  }
  const cents = BigInt(totalAmount.replace('.', ''));
  const count = BigInt(installmentCount);
  if (cents < count) return fail('totalAmount', 'Cada parcela precisa valer pelo menos R$ 0,01.');
  const base = cents / count;
  const remainder = cents % count;
  const two = (value: number) => String(value).padStart(2, '0');
  const items: Item[] = [];
  for (let index = 0; index < installmentCount; index++) {
    const ordinal = year * 12 + month - 1 + index;
    const dueYear = Math.floor(ordinal / 12);
    if (dueYear > 9999) {
      return fail('firstDueOn', 'A sequência de vencimentos excede o intervalo permitido.');
    }
    const dueMonth = ordinal % 12 + 1;
    const dueDay = Math.min(day, daysInMonth(dueYear, dueMonth));
    const amount = base + (BigInt(index) < remainder ? 1n : 0n);
    items.push({
      number: index + 1,
      amount: `${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`,
      dueOn: `${String(dueYear).padStart(4, '0')}-${two(dueMonth)}-${two(dueDay)}`,
    });
  }
  return { ok: true, items };
}
```

- [x] No backend, importar `../../../shared/finance/manual-schedule.js` a partir de `backend/src/finance`. No frontend, importar `../../../../shared/finance/manual-schedule.ts` a partir de `frontend/src/features/finance`. Acrescentar `COPY shared/finance shared/finance` nos Dockerfiles após a instalação, junto das fontes.
- [x] Repetir os casos e `npm run typecheck`. Esperar 33,34 + 33,33 + 33,33, ajustes de fevereiro incluindo ano bissexto, retorno ao dia 31 e rejeição de data ou divisão inválida. Na revisão A, conferir também o upgrade com dados anteriores e o respeito às mudanças de Clientes.

## Etapa B — API e transações de lançamentos manuais

**Arquivos** — `backend/src/finance/finance-manual.schemas.ts`, `finance-manual.service.ts`, `finance-manual.controller.ts` e `finance.module.ts` do mapa. Teste em `backend/tests/finance-manual-http.test.ts`.

- [x] Usar `createTestDatabase`, `seedCompany`, `seedMember` e `createHttpApp` conforme `backend/tests/helpers/crm-test-env.ts`. Referência de JWT e `app.inject` em `backend/tests/crm-forms-routes.test.ts`. Preparar duas empresas, cliente ativo e inativo, titular, membro com permissões antigas, criador sem baixa e operador de baixa/estorno. Cobrir criação dos dois tipos com e sem baixa inicial, empresa/cliente divergentes, inativo, baixa inicial em lote, data de baixa futura, motivo inválido e ausência de permissões. Para corridas, usar `Promise.all` em duas requisições efetivas e consultar a contagem no PostgreSQL. Rodar `npm run test -w @gestaonf/api -- --maxWorkers=1 tests/finance-manual-http.test.ts`. As rotas manuais devem falhar antes de serem registradas.
- [x] Definir objetos Zod estritos. Na entrada de criação, normalizar observação opcional para `null` quando vazia e datas opcionais de forma determinística. Usar UUIDs, data civil `YYYY-MM-DD`, quantidade inteira de 1 a 100 e decimal canônico. Rejeitar baixa inicial com quantidade superior a 1. O servidor valida a regra compartilhada.
- [x] Registrar a tabela de contratos. Usar `AccessGuard` e `CompanyGuard` e a empresa validada no cabeçalho `X-Company-Id`. As escritas exigem `Idempotency-Key` UUID.

| Rota | Entrada e autorização | Resultado |
| --- | --- | --- |
| `POST /finance/manual-entries` | `{customerId,type,totalAmount,installmentCount,postedOn,firstDueOn,notes?,settledOn?}`. `finance.manual_create` e `customers.access`. Se `settledOn` existir, também `finance.manual_settle`. | `{entryId,installmentIds}` |
| `GET /finance/manual-installments/:installmentId` | `finance.access`. | Ficha e movimentos da parcela. |
| `POST /finance/manual-installments/:installmentId/settlements` | `{effectiveOn}` e `finance.manual_settle`. | `{entryId,installmentId,movementId}` |
| `POST /finance/manual-installments/:installmentId/reversals` | `{movementId,reason}` e `finance.manual_reverse`. Motivo aparado com 3 a 100 caracteres. | `{entryId,installmentId,movementId}` |

- [x] Revalidar política com `requireMembershipPolicy` dentro da transação, inclusive no replay. Preparar tupla canônica com operação, ator, alvo e payload normalizado. Calcular SHA-256 e predefinir UUIDs de resultado. Reservar a chave com o padrão abaixo na mesma transação das escritas de negócio. Em caso de reserva existente, ler a linha com uma segunda instrução sob `READ COMMITTED`. Retornar o resultado antigo com ator e hash iguais. Responder 409 para conteúdo diferente. Uma falha de negócio faz rollback também da reserva.

```sql
INSERT INTO finance_manual_commands
  (company_id, idempotency_key, actor_user_id, request_hash, result, created_at)
VALUES ($1, $2, $3, $4, $5::jsonb, now())
ON CONFLICT (company_id, idempotency_key) DO NOTHING
RETURNING idempotency_key;
```

- [x] Na criação inédita, selecionar cliente por empresa e ID com `FOR SHARE`, validar ativo e capturar o nome. Persistir cabeçalho, parcelas e, se aplicável, baixa integral em conjunto. Calcular hoje como data civil no fuso da empresa, reaproveitando a regra de `finance-read.service.ts` em serviço/função comum quando preciso. Preservar o vencimento informado. Data de baixa futura produz erro de campo.
- [x] Em baixa e estorno inéditos, selecionar a parcela por empresa e ID com `FOR UPDATE`. Retornar 404 para parcela fora do escopo. Considerar vigente cada `SETTLEMENT` sem `REVERSAL` que a referencia, sempre por empresa e parcela. Baixa exige ausência de movimento vigente e grava o valor integral. Estorno exige que o ID informado seja a baixa vigente, grava o mesmo valor com a data civil atual e registra o motivo. Responder 409 para transições incompatíveis. Preservar todos os movimentos.
- [x] Retornar na ficha empresa, IDs, posição e quantidade de parcelas, tipo, contraparte e nome registrado, valor, data de lançamento, vencimento, observação, `settlement: 'PENDING'|'PAID'`, `isOverdue`, `liveMovementId` e movimentos em `(recordedAt,id)`. Cada movimento contém ID, natureza, valor, data efetiva, instante, autoria, referência e motivo. Vencida significa saldo positivo e vencimento anterior a hoje no fuso da empresa.
- [x] Repetir os testes HTTP e `npm run backend:typecheck`. Esperar a mesma resposta técnica no replay, 409 com payload divergente, exatamente um resultado nas corridas de baixa e de estorno com chaves diferentes, 404 para parcela em empresa alheia e preservação do detalhe após inativação do cliente. Verificar a autorização vigente em replays. Registrar evidência de saldo e contagem de movimentos.

## Etapa C — Lista conjunta, filtros e totais

**Arquivos** — `backend/src/finance/finance-sale-balances.ts`, `finance-read.service.ts`, `finance-ledger.schemas.ts`, `finance-ledger.service.ts`, `finance-ledger.controller.ts` e `finance.module.ts` do mapa. Teste em `backend/tests/finance-ledger-http.test.ts`.

- [x] Criar fixture com venda confirmada, parcial, cancelada e de outra empresa, lote de despesa com apenas uma parcela no intervalo, receita manual baixada e estornada e grupos das duas origens com o mesmo instante. Usar `backend/tests/nero-sales-fixture.ts` como referência para gerar vendas elegíveis. Caracterizar lista, resumo e detalhe atuais de `/finance/receivables`, a ferramenta de recebíveis do Nero e o relatório de serviços na mesma fixture. Executar `npm run test -w @gestaonf/api -- --maxWorkers=1 tests/finance-ledger-http.test.ts`. A caracterização legada passa e as rotas novas estão ausentes.
- [x] Extrair `financeSaleBalanceRows(companyId): SQL` de `balances()`. Preservar junção de venda confirmada, parcela e recebível, soma dos movimentos e aliases. A leitura antiga monta `WITH balances AS (${financeSaleBalanceRows(companyId)})` com filtros e respostas atuais.
- [x] Criar `GET /finance/ledger` e `GET /finance/ledger/summary` com `finance.access`. Reaproveitar semântica de `customerId`, `search`, `orderCode`, `paycode`, `workOrderNumber`, `paymentMethod`, `settlement`, `overdue` e intervalo. A lista nova usa `dateBasis=POSTED|DUE|RECEIPT`, `type=ALL|REVENUE|EXPENSE`, `limit` de 1 a 100 com padrão 20, e cursor opaco. O resumo recebe somente filtros.
- [x] Projetar com `UNION ALL`, tipos SQL alinhados e empresa aplicada em ambos os ramos. `SALE` usa tipo `REVENUE`, grupo `sale.id`, instante `confirmed_at`, `posted_on=sold_on` e dados dos modais atuais, inclusive `version`, `installment_id` e `receivable_id`. `MANUAL` usa tipo do lançamento, grupo `entry.id`, instante `created_at`, vencimento e saldo da parcela, baixa vigente e `NULL` tipado para metadados exclusivos de venda. Usar mesma data civil nos dois ramos.
- [x] Combinar critérios por `AND` e materializar a indicação `matches_filter` na projeção. Filtro exclusivo de venda força `kind = 'SALE'`. `EXPENSE` combinado com pedido resulta vazio. `PENDING` tem valor baixado zero, `PARTIAL` exige venda com baixa e saldo positivo, `PAID` exige saldo zero. `DUE` exige vencimento. `RECEIPT` exige baixa vigente no período ou qualquer baixa vigente se o período estiver vazio. Para venda com mais de uma baixa vigente, basta uma correspondente. `POSTED` filtra pela data projetada de lançamento.
- [x] Aplicar a seguinte ordem de consulta. Os comentários indicam os pontos de composição com os fragmentos SQL descritos nos passos anteriores.

```sql
WITH projection AS (
  /* SELECT das parcelas de vendas UNION ALL SELECT das parcelas manuais */
),
candidates AS (
  SELECT p.*, (/* filtros de p */) AS matches_filter FROM projection p
),
group_page AS (
  SELECT entered_at, kind, group_id FROM candidates
  WHERE matches_filter
    /* com cursor: AND (entered_at, kind, group_id) < ($1, $2, $3) */
  GROUP BY entered_at, kind, group_id
  ORDER BY entered_at DESC, kind DESC, group_id DESC
  LIMIT /* limit + 1 */
)
SELECT c.* FROM candidates c
JOIN group_page g USING (entered_at, kind, group_id)
ORDER BY c.entered_at DESC, c.kind DESC, c.group_id DESC, c.number ASC;
```

- [x] Devolver `{items,nextCursor,limit}`, com grupos discriminados por `kind`. Identificar parcelas irmãs fora do filtro com `matchesFilter:false`. Descartar o grupo excedente e compor o cursor a partir do último grupo entregue. Usar `{at,kind,id,hash}`, com `at` textual sem perda dos microssegundos e hash de empresa e filtros normalizados. Cursor inválido ou de outro recorte retorna 400.
- [x] Calcular resumo sobre `candidates WHERE matches_filter` antes de paginar, usando o mesmo construtor de projeção e critérios. Retornar `{revenue,expense}`, ambos com `paymentCount`, `originalAmount`, `paidAmount`, `remainingAmount` e `overdueAmount`, em zero para a direção ausente. Agregar como `numeric` sem estreitar ao limite individual. Servir valores monetários como strings.
- [x] Repetir os testes e `npm run backend:typecheck`. Esperar ausência de duplicatas em empate, recorte por empresa, filtros contraditórios vazios, parcelas de contexto fora dos totais, baixa estornada fora do período de baixa e agregação acima do limite de uma parcela. Comparar as respostas legadas, o relatório de serviços e a ferramenta do Nero antes e depois. Na revisão C, examinar a consulta com cardinalidade representativa e confirmar que a leitura ocorre por conjunto.

## Etapa D — Interface e verificação ponta a ponta

### D1 — Tipos e busca

**Arquivos** — Cliente HTTP, tipos manuais e busca compartilhada no mapa.

- [x] Adicionar `FinanceLedgerGroup` como união de grupo `SALE` e grupo `MANUAL`, parcelas com `matchesFilter` e tipos de resumo/ficha. Implementar `financeLedger`, `financeLedgerSummary`, `createManualEntry`, `manualInstallment`, `settleManualInstallment` e `reverseManualSettlement` sobre os contratos B/C. Conservar os métodos de recebíveis e venda. Encaminhar um `AbortSignal` opcional nas buscas de Clientes.
- [x] Extrair `CustomerLookup` de `SaleEditor.tsx` com `companyId`, `selected: {id,name}|null`, `onSelect`, `label`, `disabled` e `inputId`. A chave de consulta inclui empresa e termo, com busca ativa e sinal de cancelamento. Manter o texto digitado localmente e invalidar seleção ao editar o texto. Usar IDs únicos, foco de opção, setas, Enter e Escape. Escape fecha primeiro a lista em vez de fechar o diálogo inteiro. Vendas continua dona de **Novo**, cadastro rápido e autosave. Invalidar buscas da empresa após cadastrar ou editar um cliente, inclusive pelo fluxo rápido.
- [x] Rodar `npm run frontend:typecheck`. Confirmar busca de cliente e cadastro rápido no E2E de Venda previsto em D4.

### D2 — Lançar valor

**Arquivos** — `frontend/src/features/finance/FinanceManualEntryDialog.tsx`, `finance-manual.css`, `finance-utils.ts`, `FinancePage.tsx` e E2E.

- [x] Montar o formulário no `RegistrationDialog` com os campos da Spec, corpo e rodapé padrão. Mostrar **Lançar valor** quando houver empresa elegível. A lista da página segue a empresa ativa, e o modal mantém a empresa escolhida até a confirmação. Buscar o perfil via `api.company(companyId)`, em `GET /companies/current`, antes de sugerir datas. A consulta de empresas não contém fuso. Ao trocar a empresa, limpar a contraparte, remontar a busca com `key={companyId}`, descartar resultados atrasados e atualizar defaults de data e permissões dependentes da empresa.
- [x] Formatar a entrada em pt-BR, serializar decimal e usar `buildManualSchedule` para prévia de valor e vencimento por parcela. Na exibição, formatar a parte inteira com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).formatToParts(BigInt(whole))` e substituir a parte fracionária pelos dígitos do decimal. Usar o mesmo padrão no resumo.
- [x] Desabilitar **Baixar agora** para duas ou mais parcelas ou ausência de permissão de baixa. Limpar a chave e a data ao aumentar a quantidade. Enviar `settledOn` somente se há uma parcela, chave ligada e data válida. Quando a quantidade bloquear, mostrar um botão focável **Como baixar parcelas**, ligado por `aria-describedby` à dica **“Baixe as parcelas desejadas pela lista do Financeiro.”**. Mostrar por hover e foco, abrir por toque sem alternância dupla causada pelo foco do clique e permitir fechar por Escape. Manter a dica dentro do diálogo.
- [x] Gerar `crypto.randomUUID()` por intenção de envio. Usar trava síncrona no handler antes de iniciar a mutação. Reaproveitar a chave e o payload da intenção na retentativa. Em erro de transporte com resultado incerto, resolver o mesmo envio por replay antes de aceitar um segundo com conteúdo alterado. Em erro definitivo preservar rascunho, anunciar o erro e focar o campo correspondente. Durante o envio usar `dismissDisabled` e fechar pelo componente após o sucesso.
- [x] Na conclusão do fechamento, ativar empresa de destino quando mudar, limpar filtros e resetar cursor. Na mesma empresa, manter filtros e voltar à primeira página. Invalidar lista e resumo da empresa de destino. Mostrar confirmação com **Ver lançamento**, abrindo a primeira parcela devolvida pela API mesmo quando a lista está filtrada. Devolver foco ao gatilho disponível ou ao título da tela.

### D3 — Lista, ficha e ações

**Arquivos** — `frontend/src/features/finance/FinancePage.tsx`, `finance.css`, `FinanceManualInstallmentDialog.tsx`, `finance-manual.css` e E2E.

- [x] Consumir lista e resumo da nova projeção com cache por empresa, filtros e cursor. Preservar o `FilterPanel` e a conversão de `?pedido=...` em filtro de pedido. Usar **Data de lançamento** e `POSTED` localmente na tela. Renderizar juntas as parcelas dos grupos e identificar contexto fora do filtro. Resumir Receita e Despesa separadamente.
- [x] Renderizar **Tipo** em desktop e celular, com **Receita** em verde e **Despesa** em vermelho, sempre com texto e contraste. Receita é o tipo da venda. Manual mostra **Lançamento manual**, contraparte e **Parcela N/M**. Usar `—` nos campos exclusivos das vendas. Abrir detalhes por `{kind:'SALE',saleId,installmentId}` ou `{kind:'MANUAL',installmentId}`. Preservar `FinanceReceiptDialog` e `FinancePaymentModal` para vendas.
- [x] Montar a ficha manual no `RegistrationDialog`. **Baixar** na lista abre a ficha no formulário de baixa para parcela em aberto e operador autorizado. Pré-preencher hoje no fuso da empresa. **Estornar** aparece na baixa vigente para operador autorizado, mostra a baixa original e exige motivo. Preservar todas as linhas de histórico. Usar trava e chave por intenção, invalidar ficha, lista e resumo no sucesso. Ações de venda realizadas na lista invalidam tanto a projeção quanto as chaves de recebíveis usadas por outros componentes.
- [x] Conferir foco, nomes acessíveis, estados assíncronos anunciados e modo de movimento reduzido. Posicionar busca e dica no diálogo, usando o fluxo do painel para manter a interação durante a animação. Garantir que digitar no modal atualize somente o formulário e a busca.

### D4 — Verificação e revisão integrada

- [x] Disponibilizar PostgreSQL local. Usar `npm run infra:up` quando necessário. `createTestDatabase` lê `CRM_TEST_DATABASE_URL` ou `DATABASE_URL` e cria uma base temporária separada. Usar origem com acesso local e `CREATEDB`. Rodar `npm run test -w @gestaonf/api -- --maxWorkers=1 tests/finance-manual-migration.test.ts tests/finance-manual-schedule.test.ts tests/finance-manual-http.test.ts tests/finance-ledger-http.test.ts` e depois a suíte existente com `npm run test -w @gestaonf/api -- --maxWorkers=1`. Registrar aprovação, falhas e casos pulados como resultados distintos.
- [x] Preparar outro banco de teste para o navegador com nome `gestaonf_finance_web_` seguido por 12 caracteres hexadecimais. Adaptar o fixture local para criar a base e devolver a URL ao processo de teste, sem exibi-la. Confirmar `current_database()` com o nome gerado e então executar `npm run db:migrate` com `DATABASE_URL` desse banco. Guardar o nome e os handles dos processos para limpeza seletiva.
- [x] Iniciar a API no banco isolado com `npm run dev:api -w @gestaonf/api`. Usar portas locais `43102` para API e `43101` para web, `API_ORIGIN=http://localhost:43102`, `WEB_ORIGIN=http://localhost:43101`, `LOCAL_HTTPS_ENABLED=false`, `NODE_ENV=development` e `ACCOUNTS_ALLOW_LOCAL_ACTIVATION=true`, com JWT local de teste e integrações externas desativadas. Iniciar `npm run dev -w frontend -- --port 43101 --strictPort` com `VITE_API_URL=http://localhost:43102`.
- [x] Em `frontend/e2e/finance-manual.spec.ts`, semear titular, duas empresas, clientes distintos e uma venda confirmada usando as rotas reais e as entradas Zod correspondentes. Usar `page.request` para compartilhar cookies entre registro e navegador. Rodar `npm run test:e2e -w frontend -- finance-manual.spec.ts` com `E2E_BASE_URL=http://localhost:43101`. O config padrão usa Chrome e um worker.
- [x] No desktop, verificar chave Fornecedor, busca em Venda e cadastro rápido, formulário por teclado, resposta atrasada da empresa A após troca para B, prévia mensal, dica por hover/foco, clique duplo, seleção de empresa no sucesso e **Ver lançamento** com filtro incompatível. Testar lista, filtros, atalho de pedido, coluna Tipo, ficha de venda, ficha manual, baixa, estorno e totais com API real. Controlar somente o tempo de resposta da busca para exercitar o resultado obsoleto. Em contexto móvel `hasTouch:true`, testar toque na dica e presença do tipo e das ações. Em `reducedMotion:'reduce'`, verificar retorno de foco.
- [x] Rodar `npm run typecheck`, `npm run permissions:test`, `npm run db:check`, `npm run frontend:build` e `git diff --check`. Validar que ambos os contextos Docker incluem `shared/finance`. Conferir abertura, busca, prévia e filtros no build de produção com limitação de CPU e dados representativos. Testar builds Docker quando o ambiente de execução disponibilizar os builders usados pelo projeto.
- [x] Fazer a revisão final integrada com o Revisor. Conferir a cobertura da Spec, as autorizações, o instante do lançamento separado das datas civis e a preservação dos consumidores antigos e das alterações alheias. Registrar resultados reais e limitações de verificação. Encerrar somente os processos iniciados nesta etapa, fechar conexões e remover somente bases cujo nome corresponder ao prefixo e identificador criados pela execução. Remover casos e artefatos temporários registrados. Revisar o diff final.

## Rastreio dos critérios de aceite

| Critério da Spec | Evidência esperada |
| --- | --- |
| 1. Cliente e fornecedor no mesmo registro | A1/A2 e D4. Migração de cadastro existente, mesmo ID, situação e vínculos, toggle de criação e edição. |
| 2. Modal padrão, acessibilidade e isolamento por empresa | B e D1/D2/D4. Vínculo validado no servidor, busca isolada, teclado, toque e foco. |
| 3. Divisão exata, vencimentos e limites | A3, B e D2. Casos de centavos, parcelas positivas, fim de mês e ano bissexto. |
| 4. Baixa inicial e lote em aberto | B e D2/D4. Baixa única para ambos os tipos, bloqueio visual acessível, limpeza de estado e rejeição na API. |
| 5. Lista mista, filtros, totais e compatibilidade | C e D3/D4. Cursor, filtro de pedido, contexto fora dos totais, relatório de serviços e consulta do Nero. |
| 6. Histórico, autorização, replay e concorrência | A1, B e D3/D4. PostgreSQL real, baixa e estorno simultâneos, troca de empresa e permissões distintas. |
| 7. Verificações reais e limpeza | D4. PostgreSQL, desktop e celular, build, revisão integrada e limpeza seletiva. |

## Registro de execução e revisão — 04/12/2026

Implementação concluída e aprovada pelo Revisor independente nas etapas A, B, C e na revisão integrada D. O código está na worktree **C:/Users/pedro/Documents/GitHub/GestaoNF-financeiro-lancamentos-manuais**, branch **codex/financeiro-lancamentos-manuais**, a partir de **1435471**. As alterações ficam editáveis na árvore de trabalho.

### Evidências

- Etapa A teve 14 testes direcionados em PostgreSQL isolado, incluindo atualização da 0059 e instalação do zero. O Revisor confirmou 909 divisões e a correção de edição concorrente da flag Fornecedor.
- Etapa B teve 13 testes HTTP. O Revisor também revogou a permissão enquanto uma operação esperava a trava e confirmou 403, sem movimentos ou reservas persistidos.
- Etapa C teve 9 testes de projeção e 22 testes combinados com a API manual. A fixture de 2.432 grupos e 6.528 parcelas confirmou uma consulta de dados por rota. Nesta medição, a lista levou aproximadamente 101 ms e o resumo 62 ms.
- A suíte ampla do backend passou com 226 testes aprovados e 6 pulados, em 24 arquivos aprovados e um pulado. Foi executada depois de A–C, antes das últimas mudanças da interface. A suíte direcionada final passou com 34 testes e PostgreSQL real.
- Os seis E2E finais passaram no Chrome sobre build de produção, API real e PostgreSQL real. O Revisor os executou independentemente e repetiu as regressões de atualização do cache, Escape na dica e resposta perdida após renovação de sessão.
- Somente atraso de busca, primeiro 401 e perda/recusa de resposta foram controlados no navegador para provocar as falhas. Renovação da sessão, gravações e conferência do resultado usaram a API e o banco de teste.
- Typecheck nos quatro workspaces, testes de permissões, Drizzle check, build de produção e diff check passaram. Ambos os contextos Docker construíram com a fonte compartilhada.
- O teste do build com CPU 4× limitada passou com 36 grupos e 108 parcelas. A medição incluindo carga inicial registrou 27 tarefas longas, com pico de 2.748 ms. Esse resultado comprova o fluxo, mas não estabelece ganho ou orçamento de desempenho. O Vite informou o bundle comum de aproximadamente 524 kB.

### Correções verificadas na revisão

- Editar outro campo em um cadastro aberto anteriormente preserva a classificação de fornecedor alterada por outra sessão.
- Uma resposta perdida depois do refresh conserva a mesma intenção e chave de envio e produz um único lançamento.
- Alterações de vendas no Portal invalidam a lista e o resumo conjuntos da empresa.
- Escape fecha primeiro a dica quando aberta por hover ou foco, preservando o rascunho.

### Ambiente e limpeza

O navegador usou o banco **gestaonf_finance_web_local** no container descartável dedicado **gestaonf-finance-web-check**, em vez do sufixo aleatório previsto no exemplo. A migration foi aplicada nesse container e **current_database()** foi conferido. A base habitual ficou fora dessas migrations.

Após a aprovação integrada, foram encerrados os processos de teste, removido o container e eliminados os sete arquivos de casos temporários, seus diretórios de resultados, o ambiente temporário da worktree e o build gerado. As ferramentas, configurações e testes preexistentes foram preservados. O diff final foi conferido e o índice do Git está vazio.
