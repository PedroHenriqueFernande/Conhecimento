# GestãoNF - RLS 01 - Vínculos - Spec

**Status:** aprovada pelo Pedro em 09/12/2026. As decisões P1 e P2 são de 09/12/2026.
**Spec mestra:** [[GestãoNF - RLS - Spec Mestra]]. Esta Spec cita as seções dela como "M3.2", "M3.7" etc.
**Depende de:** [[GestãoNF - RLS 00 - Fundação - Spec]], implantada e estável, inclusive em produção. Esta Spec altera dois arquivos da 00 (`tenant-context.ts` e os testes F1, F2 e F3), então a implementação só começa com a 00 concluída.
**Lote:** 1 (00, 01, 02).
**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`, branch `main`. O inventário é de 09/12/2026. A última migration no disco é a `0081` (00, sem commit); a `0082` está reservada para a 00.

## 0. Objetivo e resultado esperado

Ativar o RLS nas 5 tabelas de contratação, empresa e vínculo, que são a raiz do tenant. Com isso:
- todo caminho que lê ou grava essas tabelas roda com contexto;
- a autorização inicial (`resolveMemberships`) deixa de depender de leitura sem contexto;
- o titular opera a contratação inteira por um contexto próprio, de contratação;
- passa a valer o limite de **10 empresas por usuário** (P1).

**Resultado:**
- as 5 tabelas ficam protegidas, com ENABLE, FORCE e as policies da seção 3;
- 4 funções SECURITY DEFINER de propósito único;
- a GUC `app.account_ids`;
- os pontos de entrada fora do HTTP (workers, Nero e formulário público) rodam com contexto, mesmo os de domínios das Specs 03 a 08, cujas tabelas continuam pendentes;
- a suíte inteira passa como `gestaonf_app`.

## 1. Inventário (código de 09/12/2026)

### 1.1 Tabelas
Linhas de `backend/database/src/schema.ts`:

| Tabela | Linha | Chave | Observação |
|---|---|---|---|
| `accounts` | 117 | `id` | `owner_user_id`; únicos `(owner_user_id, request_key)` |
| `account_members` | 127 | `(account_id, user_id)` | `role_label`, `permissions`, `version` |
| `account_subscriptions` | 147 | `account_id` | `status`, `source`, `current_period_ends_at`, `additional_users_per_company` |
| `companies` | 264 | `id` | `account_id` (FK simples para `accounts`), `status` |
| `company_users` | 532 | `(company_id, user_id)` | `status` ACTIVE/INACTIVE; índice `company_users_user_id_idx`; FK simples para `companies` |

Nenhum caminho apaga linhas dessas tabelas: procurei `.delete(` e `delete from` em `src` e `scripts`.

### 1.2 Quem toca as 5 tabelas

**A. HTTP com `CompanyGuard` ou `CompanyScopeGuard`.** O interceptor da 00 já dá o contexto da empresa (ou das empresas). A regra é ler só empresas do contexto:
- `companies/companies.service.ts:39` (get) e `:71-73` (`FOR UPDATE`);
- `companies/company-logo.service.ts:45-121`;
- `companies/company-settings.service.ts:18,26`;
- `crm/crm-policy.service.ts:18-20`;
- `files/files.service.ts:78-80`;
- `fiscal/fiscal.service.ts:54-251` (`FOR UPDATE` em `:62` e `:82`);
- `fiscal/certificate.service.ts:185-218` (`FOR UPDATE` em `:192` e `:217`);
- `fiscal/nfse-*` (document-actions, issuance, readiness, preview, xml-export);
- `fiscal/company-fiscal-lock.ts:46`;
- `finance/*` (inclusive `finance-ledger.ts:137`);
- `sales/*`, `crm/*` (rotas autenticadas), `emails/emails.service.ts:60`, `support/support-chat.service.ts`;
- `reports/reports-read.service.ts:201-385` (scope de até 50).

**B. HTTP só com `AccessGuard`** (contexto do usuário, sem empresas):
- `GET` e `POST /companies` (`companies.service.ts:27`, `:46`);
- `GET` e `POST /accounts` (`accounts/accounts.service.ts:21-41`);
- `company-logo.service.ts:149` (`access`, multiempresa);
- `GET` e `POST /fiscal/nfse/my-rejections` (`nfse-rejections.service.ts:21-34`);
- todas as rotas `accounts/:accountId/*` de `users.controller.ts` (`users.service.ts`);
- `user-invitations/accept-existing`.

**C. Guards,** que rodam antes do interceptor: `auth/access.guard.ts:43` e `auth/company-scope.guard.ts:44`.

**D. Rotas públicas:**
- prévia e aceite de convite novo (`users.service.ts:277`, `:286`);
- formulário público (`crm/form-submission.service.ts:55-65`, `:79-85`, `:142-144`; `publicLogoJoin` em `company-logo.service.ts:29`).

**E. Nero e worker com usuário:**
- `assistant/execution-context.ts:32-34`: o `resolveActor` e a leitura de `companies.timezone` ficam fora do wrapper da R16;
- `whatsapp/whatsapp-link.service.ts:29-45` (`eligibleCompanies`, chamado em `assistant/nilo.service.ts:364`);
- `assistant/media/received-media.service.ts:159`;
- `assistant/fiscal/nfse-followup.service.ts:162-165`;
- `fiscal/nfse-requester.ts:11` (chamado por `nfse-processor.service.ts:90` e `nfse-event-processor.service.ts:122`);
- ações do Nero de gestão de usuários: `assistant/tools/user-operations.ts:106,126,146`, executadas nas transações da R17 da 00 (`assistant/actions/action.service.ts:120,138,297`);
- leitura `assistant/tools/user-tools.ts:33` (`companyRoster`).

**F. Worker sem usuário:**
- `emails/email-dispatch.service.ts:58,68`;
- `crm/meeting-reminder.service.ts:36-46`;
- `fiscal/accountant-xml-delivery.service.ts:125-135` (varredura com `companies` e `accounts`);
- `company-logo.service.ts:194-211` (limpeza);
- `jobs/nfse-worker.service.ts:75,103-106`: o processamento lê `companies` em `certificate.service.ts:106`;
- `users.service.ts:567-570` (`expireDue`, `FOR UPDATE` em `accounts`).

**G. Script:** `backend/scripts/users-preflight.ts:7`, que já roda no `system` (R18 da 00).

**Regra de disponibilidade:** `accounts/account-policy.ts:8` (`companyAvailable`) e `:10` (`assertCompanyUsable`). Ela lê `companies`, `accounts` e `account_subscriptions` e é usada nos grupos A, B, D, E e F.

### 1.3 ON CONFLICT, unicidade, FKs e triggers
- **`users.service.ts:324`:** `onConflictDoUpdate` em `account_members` (no `grant`). Sob RLS, a linha em conflito precisa estar visível. Com o contexto de contratação, ela está.
- **`users.service.ts:394`:** `onConflictDoNothing` em `account_members` (`updateAccess`), seguido de `accessRow(...)!`. Se a linha existir e estiver invisível, o `!` quebra com null. Com o contexto de contratação, ela está visível. A R30 cobre com teste.
- **Unicidade global:** `accounts_owner_command_uq (owner_user_id, request_key)` só revela a existência ao próprio titular. É aceitável.
- **FKs simples:**
  - `companies.account_id → accounts` e `company_users.company_id → companies`;
  - o WITH CHECK das policies roda antes da checagem da FK e impede apontar para uma linha fora do contexto;
  - as FKs simples de tabelas de domínio para `companies` (por exemplo `customers_company_id_companies_id_fk`) revelam só a existência de um UUID de empresa. A Spec 00 já aceitou isso.
- **Triggers:** nenhum lê as 5 tabelas (0018, 0050, 0051 e 0053 conferidas). A 0053 só fez um `UPDATE account_members` de dados, já aplicado.

### 1.4 Exceções desta Spec (teto: 6)

| # | Exceção | Mecanismo |
|---|---|---|
| 1 | `resolveMemberships` sem contexto (guards, Nero, workers) | função DEFINER `app_user_memberships()`; depois, consulta no `app` com o contexto resolvido (R9) |
| 2 | Criar contratação e empresa | contratação: ramo do titular na policy; empresa: dois passos, com o contexto de contratação no segundo (R12) |
| 3 | Titular operando a contratação, inclusive empresas inativas | `asOwner` e o contexto de contratação (R13 a R15) |
| 4 | Aceite de convite gravando vínculos | função DEFINER `app_resolve_invitation(token_hash)`; depois, o contexto de contratação (R16) |
| 5 | Lotação por contratação (`users.service.ts:110-119`) | o mesmo contexto de contratação das exceções 3 e 4; sem mecanismo próprio (R17) |
| 6 | Nomes de colegas | contrato para a 09a (seção 10); a 01 não protege `users` |

Além das 6, entram dois mecanismos que vêm de outras Specs, registrados como desvio D1:
- `app_resolve_public_form(slug)`, que é a exceção 1 da 04;
- a varredura do XML ao contador no `system`, que é a exceção 2 da 05.

O limite de 10 empresas acrescenta a função `app_user_company_count(user_id)`.

### 1.5 Tamanho
- 5 tabelas e 6 exceções.
- Cerca de 20 arquivos de serviço alterados, acima do teto de cerca de 15 (desvio D1).
- 2 arquivos novos de código e 1 migration.

## 2. Decisões do Pedro (09/12/2026)
- **P1.** No máximo **10 empresas por usuário**, somando todas as contratações de que ele participa.
  - A inclusão que levaria à 11ª é bloqueada com uma mensagem clara.
  - O limite fica numa constante única.
  - Quem já tem mais de 10 mantém o acesso; só as novas inclusões são bloqueadas.
- **P2.** O colaborador vê só os colegas das empresas do contexto. O titular vê a contratação inteira. Fica registrado como contrato para a 09a (seção 10).

## 3. Requisitos

### Contexto (altera a 00)
- **R1. `TenantContext` ganha `accountIds: readonly string[]`.**
  - É opcional na entrada e normalizado para `[]`, para não mexer nos chamadores atuais.
  - Validação em `runWithContext`:
    - UUIDs válidos e sem repetição;
    - no máximo **1** contratação;
    - `companyIds` continua com no máximo 50;
    - contexto sem empresa e sem contratação só vale para `user` e para `public`. O `public` vazio existe só para chamar os resolvedores DEFINER (R16 e R25); qualquer tabela por empresa nele dá `rls_company_context_missing`. `job` exige empresa ou contratação;
    - `user` exige `userId`.
- **R2. `contextSql` aplica 4 `SET LOCAL` num só comando:** `app.context`, `app.user_id`, `app.company_ids` e `app.account_ids`. Os valores são conferidos como hoje. O interceptor da 00 (R14) sempre passa `accountIds: []`.
- **R3. Os tetos do contexto (justificativa pedida em P1):**
  - **`accountIds`: 1.** Nenhum fluxo desta Spec precisa de mais de uma contratação por vez. Um conjunto menor reduz o estrago de um erro.
  - **`companyIds`: continua 50**, como teto técnico. Ele não substitui a regra de negócio.
    - O limite de 10 vale nas **inclusões** (R20 a R23).
    - Se o teto do contexto também fosse 10, um usuário antigo com 12 vínculos teria erro em `/companies` e nos guards. Isso contraria "não bloquear o acesso existente".
    - Um teste confere `MAX_COMPANIES_PER_USER <= 50`.
    - Se a consulta da seção 7 mostrar que ninguém passa de 10, nem no local nem no Neon, baixar o teto para 10 vira uma mudança de uma linha, em uma Spec futura.
- **R4. Origem de `accountIds` (extensão da I5), somente:**
  - (a) a linha devolvida por `AccountsService.owner()` para o próprio ator;
  - (b) o `accountId` de um `Actor` com `accountOwner = true`, vindo do `resolveMemberships`;
  - (c) o retorno de `app_resolve_invitation`;
  - (d) a contratação criada ou escolhida pelo próprio titular no passo 1 da R12;
  - (e) a linha lida pelo worker (`expireDue`, até a 02 mover a varredura para o `system`);
  - (f) a fronteira de cobrança `applySubscription`.

  Nunca vem de parâmetro de rota sem essa verificação, de corpo, de cabeçalho ou de argumento de ferramenta de IA. Um teste estático (T-L8) limita `accountIds:` com valor diferente de `[]` a uma allowlist de arquivos.

### Funções novas (migration 0083)
- **R5. Funções de contexto,** em SQL ou plpgsql, `STABLE SECURITY INVOKER SET search_path = pg_catalog`, com `REVOKE` de `PUBLIC` e `GRANT` a `gestaonf_app`:
  - `public.app_company_ids_or_empty()`: chama `app_context_kind()`, que dá erro sem contexto, e devolve `app.company_ids` como `uuid[]`. Vazio vira `'{}'`, sem erro;
  - `public.app_account_ids()`: igual, para `app.account_ids`.

  São necessárias porque, num OR, o InitPlan de `app_company_ids()` pode ser avaliado e dar erro com o conjunto vazio. Usá-las só nas policies destas 5 tabelas é o desvio D4.
- **R6. Funções SECURITY DEFINER e FORCE.** Com FORCE, o dono também passa pelo RLS. Uma função DEFINER do dono, num dono sem BYPASSRLS (Neon, T-F8), veria zero linhas.
  - A 0083 cria, em cada tabela lida por função DEFINER, a policy `<t>_owner_definer FOR SELECT TO <dono> USING (true)`, onde o dono é `pg_get_userbyid(relowner)`, resolvido na própria migration.
  - Nesta Spec, isso vale para `companies` e `company_users`. As Specs que protegerem `user_invitations` (02) e `crm_forms` (04) criam a delas.
  - O dono só é usado em migrations, e a verificação no boot já o recusa no runtime. A policy não amplia o acesso de ninguém que rode a aplicação.
  - Desvio D7.
- **R7. Funções SECURITY DEFINER,** pela M3.7: propósito único, colunas mínimas, `SET search_path = pg_catalog, public`, nomes qualificados, `REVOKE` de `PUBLIC`, `GRANT` a `gestaonf_app` e teste negativo para cada uma.
  - `app_user_memberships()` devolve `(company_id, account_id, link_active, company_active)` para todos os vínculos de `app_user_id()`. Sem usuário no contexto, devolve vazio; sem contexto, dá erro.
  - `app_user_company_count(p_user_id uuid)` devolve um `integer`: os vínculos `ACTIVE` do usuário, em qualquer status de empresa. Exige contexto e devolve só o número, nenhuma linha.
  - `app_resolve_invitation(p_token_hash text)` devolve `(invitation_id, account_id)` do convite com aquele hash, em qualquer status. Exige contexto. O TS continua conferindo status e validade, sob trava.
  - `app_resolve_public_form(p_slug text)` devolve `(form_id, company_id)` do formulário com aquele slug e `deleted_at IS NULL`. Exige contexto.

### Policies (forma da M3.4, com a função em subconsulta escalar e o cast `::uuid[]`)
- **R8. Regra de ordem:** `companies` é a base e não referencia nenhuma tabela. As outras 4 referenciam só `companies` ou `accounts`. Nenhuma das 5 referencia `users`. Uma policy de `companies` que citasse `accounts`, mesmo só no WITH CHECK, fecharia ciclo, e o rewriter recusa ("infinite recursion detected in policy").

| Tabela | Policies `TO gestaonf_app` | Expressão |
|---|---|---|
| `companies` | `companies_app` FOR ALL | `id = ANY(ctx empresas) OR account_id = ANY(ctx contratações)`, em USING e WITH CHECK |
| `company_users` | `company_users_app` FOR ALL | `company_id = ANY(ctx empresas) OR company_id IN (SELECT c.id FROM public.companies c WHERE c.account_id = ANY(ctx contratações))` |
| `accounts` | `accounts_app` FOR SELECT | `owner_user_id = (SELECT app_user_id()) OR id = ANY(ctx contratações) OR id IN (SELECT c.account_id FROM public.companies c)` |
| | `accounts_app_insert` FOR INSERT; USING de `accounts_app_update` FOR UPDATE | `owner_user_id = (SELECT app_user_id()) OR id = ANY(ctx contratações)` |
| | WITH CHECK de `accounts_app_update` | `(SELECT app_context_kind()) = 'job' AND id = ANY(ctx contratações)` |
| `account_subscriptions` | `account_subscriptions_app` FOR SELECT | `account_id = ANY(ctx contratações) OR account_id IN (SELECT a.id FROM public.accounts a WHERE a.owner_user_id = (SELECT app_user_id())) OR account_id IN (SELECT c.account_id FROM public.companies c)`: os três ramos do `accounts_app`, cada um com índice (a forma `IN (SELECT a.id FROM accounts a)` fazia Seq Scan de `accounts` em todo `companyAvailable`; T-F7; Arquiteto, 12/12/2026) |
| | `_app_insert`; USING de `_app_update` | `account_id = ANY(ctx contratações) OR account_id IN (SELECT a.id FROM public.accounts a WHERE a.owner_user_id = (SELECT app_user_id()))` |
| | WITH CHECK de `_app_update` | `(SELECT app_context_kind()) = 'job' AND account_id = ANY(ctx contratações)` |
| `account_members` | `account_members_app` FOR SELECT | `account_id = ANY(ctx contratações) OR (user_id = (SELECT app_user_id()) AND account_id IN (SELECT c.account_id FROM public.companies c))` |
| | `_app_insert` e `_app_update` | `account_id = ANY(ctx contratações)` |

Nas tabelas acima, "ctx empresas" é `(SELECT public.app_company_ids_or_empty())::uuid[]` e "ctx contratações" é `(SELECT public.app_account_ids())::uuid[]`.

Cada tabela tem também:
- `<t>_system FOR ALL TO gestaonf_system USING (true) WITH CHECK (true)`;
- `<t>_owner_definer`, onde a R6 se aplica.

Não há policy de DELETE no `app` nas 3 tabelas de contratação, então o DELETE fica negado. `companies` e `company_users` seguem o FOR ALL da M3.4.

**Gravação de contratação e assinatura (Arquiteto, 12/12/2026).** O único UPDATE é o `applySubscription` (R19, `job` com a contratação). O USING da policy de UPDATE mantém o titular e o contexto de contratação porque o `SELECT ... FOR UPDATE` do `owner(..., lock)` usa esse USING (passos 1 e 2 da R12, `asOwner`, aceite da R16). Já o WITH CHECK aceita só `job` com a contratação: um UPDATE em contexto de usuário dá `42501`. O INSERT mantém o ramo do titular, porque `createInTx` cria contratação e assinatura no contexto de usuário. Em contexto de empresa, o `FOR UPDATE` dessas duas tabelas não devolve linha. Nenhum caminho trava a contratação nesse contexto, e quem precisar usa o contexto de contratação.

**Empresa não muda de contratação (Arquiteto, 12/12/2026).** O WITH CHECK de `companies_app` não pode citar `accounts` (regra de ordem), e o ramo `id = ANY(ctx empresas)` aceitaria qualquer `account_id`. O trigger `companies_account_immutable` (`BEFORE UPDATE OF account_id`) recusa a troca com `23514`, em todos os papéis. Nenhum caminho muda `account_id` hoje. Transferência de empresa entre contratações exige Spec própria.

**O que a tabela garante:**
- O colaborador restrito a A1 não vê A2, nem os `account_members` dos outros. Ele vê a linha de `accounts` e de `account_subscriptions` de A, que o `companyAvailable` exige.
- Os ramos de contratação só existem quando `accountIds` vem de uma das origens da R4.
- Contexto só de usuário: `companies`, `company_users` e `account_members` ficam vazios, e `accounts` mostra só as contratações de que ele é titular.

### Resolvedor e rotas só com `AccessGuard`
- **R9. `resolveMemberships(db, userId, scope)`:**
  - **Com o `db` raiz:**
    1. Roda `app_user_memberships()` em `runWithContext({ kind: 'user', userId, companyIds: [] })`.
    2. Filtra `link_active` e `company_active` e, se houver, o `scope`.
    3. Roda a consulta atual, sem mudar regra nenhuma, em `runWithContext({ kind: 'user', userId, companyIds: <filtradas> })`. A disponibilidade continua só em `companyAvailable`.
  - **Com transação** (`db instanceof PgTransaction`): roda a consulta atual direto, sob o contexto da transação. Uma empresa fora do contexto fica invisível e vira negação, o que é uma falha segura.
  - Guards, Nero, workers e os chamadores de `requireMembership*` não mudam.
- **R10.** Em `permission-resolver.ts`, entra o helper `runAsMember(userId, memberships, fn)`, que é `runWithContext({ kind: 'user', userId, companyIds: memberships.map(m => m.actor.companyId) }, fn)`. Esse é o único jeito de as rotas da classe B lerem dados por empresa. Ele é aplicado em:
  - `companies.service.ts:27-38` (`list`);
  - `company-logo.service.ts:149` (`access`): passa a partir de `resolveMemberships('all')`;
  - `nfse-rejections.service.ts` (`pending` e `acknowledge`).
- **R11.** `GET /accounts` e `accounts.service.ts:21` funcionam sem mudança: o contexto de usuário mostra as contratações de que ele é titular.

### Contratação e empresa
- **R12. `POST /companies` em dois passos:**
  1. A transação 1, sob o contexto de usuário, chama `AccountsService.companyAccount`. Ela usa a contratação informada (revalidada por `owner`) ou escolhe uma contratação disponível do titular. Se ele não tiver nenhuma ativa, cria a `local-default-account` já `ACTIVE` (`LEGACY_DEV`), em qualquer ambiente, inclusive produção: o cadastro de empresa não exige pagamento (commit 4395813). A criação é idempotente pela chave.
  2. A transação 2, em `runWithContext({ kind: 'user', userId, companyIds: [], accountIds: [conta] })`:
     - refaz `owner(conta, userId, lock, requireActive)`;
     - aplica o limite (R21);
     - insere `companies` e `company_users` (OWNER).

  A atomicidade entre os dois passos só se perde quando o passo 1 cria a `local-default-account`, o que acontece em qualquer ambiente para quem não tem contratação ativa. Se o passo 2 falhar (por exemplo, 409 do limite da R21), a contratação fica `ACTIVE` e sem empresa. Um retry, ou a próxima criação, a reaproveita pela chave e pela busca de contratação disponível, sem duplicar. Não há compensação: a contratação vazia não dá acesso a dado de empresa. `POST /accounts` (`createInTx`) não muda: o WITH CHECK de `owner_user_id = app_user_id()` e a advisory lock já existentes bastam.

### Titular e gestão de usuários
- **R13. `UsersService.asOwner(accountId, actor, fn)`:**
  - verifica a titularidade com `requireOwner` sem trava, fora de transação, e roda `fn` em `{ kind: 'user', userId: actor, accountIds: [accountId] }`;
  - toda rota `accounts/:accountId/*` e `companyRoster` passam por ele;
  - a revalidação com trava dentro da transação continua como hoje (`commandInTx`, `owner(..., lock)`).
- **R14. Fallback 403/404 de `requireOwner` (`users.service.ts:87-98`).** A busca por vínculo do ator na contratação passa a usar `app_user_memberships()`, com qualquer `account_id` igual e qualquer status. Isso preserva o comportamento da "Spec 8.2": o membro, mesmo inativo, recebe 403; quem não pertence recebe 404.
- **R15. Ações do Nero de gestão** (`revokeInvitationInTx`, `resendInvitationInTx`, `removeMemberInTx`):
  - o registro da operação declara o escopo de contratação;
  - `action.service.ts` abre a transação com `companyIds: [ctx.companyId]` e `accountIds: [ctx.actor.accountId]` só se `ctx.actor.accountOwner` for verdadeiro (origem R4b);
  - nos outros casos, mantém o contexto de empresa, e a operação falha em `requireOwner`, como hoje.

### Convites (aceite)
- **R16. Aceite de convite:**
  - `preview` e `acceptNew` chamam `app_resolve_invitation(hash)` em `{ kind: 'public', userId: null, companyIds: [] }`;
  - `acceptExisting` faz o mesmo no contexto de usuário da requisição;
  - a transação atual roda em `{ kind: 'public' | 'user', userId, accountIds: [account_id] }`;
  - `lookup`, `lockToken`, `requirePendingInvitation`, `checkSpace` e `grant` não mudam de regra.
- **R17. Lotação.** `capacityInTx` roda sob o contexto de contratação das R13 e R16, sem mecanismo próprio. `user_invitations` (02) e `users` (09a) continuam pendentes.
- **R18. `expireDue`.** Cada transação por contratação roda em `{ kind: 'job', userId: null, accountIds: [c.accountId] }`. A varredura em `user_invitations` continua no `app` até a 02.
- **R19. `applySubscription`** (sem rota) roda em `{ kind: 'job', userId: null, accountIds: [accountId] }`.

### Limite de 10 empresas por usuário (P1)
- **R20. Fonte única:** `backend/src/permissions/company-limit.ts` exporta:
  - `MAX_COMPANIES_PER_USER = 10`;
  - `assertCompanyLimit(tx, userId, targetCompanyIds, audience)`, com `audience` igual a `'self'` ou `'member'`.

  A função faz, em ordem:
  1. `pg_advisory_xact_lock(hashtextextended('user-company-limit:' || userId, 0))`;
  2. `current = app_user_company_count(userId)`;
  3. `adding` = alvos sem vínculo `ACTIVE` daquele usuário, lidos sob o contexto da transação; uma empresa nova conta 1;
  4. se `adding > 0` e `current + adding > MAX`, lança `ConflictException`.

  A contagem usa os vínculos `ACTIVE`, em qualquer status de empresa. Isso evita contornar o limite por reativação.
- **R21. Pontos de inclusão,** os únicos que criam ou reativam um vínculo `ACTIVE`:
  - `CompaniesService.create`, passo 2, com `audience: 'self'`;
  - `UsersService.grant` (aceite), com `'self'`;
  - `UsersService.applyCompanies` (titular, por HTTP ou Nero), com `'member'`.

  Um teste estático (T-L7d) falha se outro arquivo fizer `insert` em `companyUsers` ou `update` com `status: 'ACTIVE'`.
- **R22. Concorrência.** A trava do limite vem **depois** da trava da contratação e **antes** das travas de linha de `company_users`. Nenhuma transação trava vínculos de duas contratações.
  - Duas inclusões para o mesmo usuário, em contratações diferentes, ficam serializadas pela trava do usuário.
  - A contagem roda depois de adquirida a trava e, em READ COMMITTED, enxerga o commit da outra transação.
  - Ordem resultante, que vale para o `grant`:
    1. `accounts`;
    2. `account_members`;
    3. limite;
    4. `company_users`.
  - `applyCompanies` trava as linhas de `company_users` da própria contratação antes do limite. Mesmo assim não há ciclo, porque quem segura linhas (X, U) sempre segura antes a trava da contratação X.
- **R23. Quem já tem mais de 10** mantém todo o acesso. Qualquer inclusão nova é bloqueada até ele ficar abaixo do limite. Remover acesso nunca é bloqueado.
- **R24. Resposta:** HTTP **409**, corpo `{ message, code: 'USER_COMPANY_LIMIT_REACHED', limit: 10 }`. Mensagens:
  - **criar empresa:** "Você já participa de 10 empresas, o limite atual por usuário. Para cadastrar outra, peça ao titular para remover seu acesso a uma delas.";
  - **aceitar convite:** "Você participa de {current} empresas e este convite incluiria mais {adding}. O limite atual é de 10 empresas por usuário. Peça a um titular para remover seu acesso a alguma delas ou para enviar um convite com menos empresas.";
  - **titular incluindo empresas num membro:** "Este usuário atingiu o limite de 10 empresas por usuário e não pode receber acesso a mais empresas agora."
    - Não informa a contagem, porque ela inclui contratações de que o titular não faz parte (P2).
  - O número 10 vem da constante.

### Pontos de entrada fora do HTTP (desvio D1)
- **R25. Contexto por item,** com a empresa vinda da linha lida ou reservada:
  - **Nero, `execution-context.ts:31-36`:** depois do `resolveActor`, a leitura do fuso roda em `{ kind: 'user', userId, companyIds: [companyId] }`.
  - **`whatsapp-link.service.ts` (`eligibleCompanies`):**
    - primeiro `resolveMemberships('all')`;
    - depois `linkedCompanies` em `runAsMember`;
    - por fim, o filtro de `nero.use` como hoje.
  - **`nfse-followup.service.ts:162-165`:** `{ kind: 'user', userId: row.userId, companyIds: [row.companyId] }`.
  - **`email-dispatch.service.ts:57-70`:**
    - as checagens de empresas do convite e de vínculo do autor saem da transação de claim e viram consultas avulsas;
    - rodam em `{ kind: 'job', userId: authorId ?? null, companyIds: <alvos ou [row.companyId]> }`;
    - em READ COMMITTED, a visibilidade é a mesma de hoje.
  - **`meeting-reminder.service.ts:38`:** cada transação por candidato roda em `{ kind: 'job', userId: null, companyIds: [candidate.companyId] }`.
  - **`company-logo.service.ts:194-211`:** a varredura devolve também `companyId`, e cada transação roda com essa empresa.
  - **`jobs/nfse-worker.service.ts:75` e `:103-106`:** cada `discardUnsentDps`, `archive`, `events.process` e `processor.process` roda em `{ kind: 'job', userId: null, companyIds: [companyId] }`.
  - **`accountant-xml-delivery.service.ts:125-135`:**
    - a varredura sai para `backend/src/fiscal/accountant-xml-candidates.ts`, no pool `system`; o arquivo entra na allowlist do F2;
    - o processamento de cada candidato roda em `{ kind: 'job', userId: ownerUserId, companyIds: [companyId] }`.
  - **`form-submission.service.ts` (`view`, `logo`, `submit`):**
    - `app_resolve_public_form(slug)` em `{ kind: 'public', userId: null, companyIds: [] }`, antes de qualquer transação;
    - depois as consultas atuais em `{ kind: 'public', userId: null, companyIds: [company_id] }`;
    - slug inexistente devolve o mesmo `formNotFound()` de hoje.
- **R26.** Os caminhos que o Plan encontrar além destes seguem a mesma regra, com a empresa vinda de uma origem da I5. A suíte inteira como `app` (T-L6) serve de oráculo.

### Frontend, catálogo e fitness
- **R27. Frontend sem alteração.** As telas já mostram o `message` do erro: `UserAccessModal.tsx:51` usa `conflictMessages[code] ?? cause.message`, e `AcceptInvitationPage.tsx:42` usa `cause.message`. O Plan confere a tela de criação de empresa e só muda algo se ela não mostrar o `message`.
- **R28. Catálogo F1:**
  - as 5 tabelas passam a `protegida`, no modo `vinculos`;
  - o catálogo guarda o conjunto exato de policies e expressões da R8 de cada tabela;
  - `<t>_owner_definer` é aceita só com `FOR SELECT`, `TO` o dono e `USING (true)`.
- **R29.** F2 ganha `fiscal/accountant-xml-candidates.ts`. F3 confere os 4 `SET LOCAL`.
- **R30.** Nenhuma regra de negócio muda, exceto o limite de 10.

## 4. Migration `0083_rls_links.sql` (`--custom`)

```sql
-- Contexto
CREATE FUNCTION public.app_company_ids_or_empty() RETURNS uuid[]
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN COALESCE(NULLIF(current_setting('app.company_ids', true), ''), '{}')::uuid[];
END $$;
-- app_account_ids(): igual, com app.account_ids.

-- SECURITY DEFINER (M3.7); LANGUAGE sql evita conflito de nome com as colunas do RETURNS TABLE
CREATE FUNCTION public.app_user_memberships()
RETURNS TABLE (company_id uuid, account_id uuid, link_active boolean, company_active boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT cu.company_id, c.account_id, cu.status = 'ACTIVE', c.status = 'ACTIVE'
  FROM public.company_users cu JOIN public.companies c ON c.id = cu.company_id
  WHERE cu.user_id = public.app_user_id()
$$;

CREATE FUNCTION public.app_user_company_count(p_user_id uuid) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.app_context_kind();
  RETURN (SELECT count(*)::int FROM public.company_users cu WHERE cu.user_id = p_user_id AND cu.status = 'ACTIVE');
END $$;
-- app_resolve_invitation(p_token_hash text) e app_resolve_public_form(p_slug text): mesmo padrão,
-- PERFORM app_context_kind() e depois RETURN QUERY com as colunas do contrato (R7).

-- REVOKE ALL ... FROM PUBLIC; GRANT EXECUTE ... TO gestaonf_app, nas 6 funções.

-- Policy do dono para as funções DEFINER (R6)
DO $$ DECLARE t text; o text; BEGIN
  FOREACH t IN ARRAY ARRAY['companies','company_users'] LOOP
    SELECT pg_get_userbyid(relowner) INTO o FROM pg_class WHERE oid = ('public.' || t)::regclass;
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO %I USING (true)', t || '_owner_definer', t, o);
  END LOOP;
END $$;

-- Para cada uma das 5 tabelas: ENABLE, FORCE, as policies da R8 e <t>_system.
```

**Reversão da 0083,** como uma migration nova ou, numa emergência, por `psql` como dono:
- `DROP POLICY` das policies `_app*`, `_system` e `_owner_definer`;
- `ALTER TABLE ... NO FORCE ROW LEVEL SECURITY` e `DISABLE ROW LEVEL SECURITY` nas 5 tabelas.

As funções ficam, porque o código da 01 as chama e elas funcionam sem RLS. Apagar as funções só faz sentido junto com a volta do código.

## 5. Arquivos

**Criar:**
- `backend/database/drizzle/0083_rls_links.sql`, com o snapshot e o journal;
- `backend/src/permissions/company-limit.ts`: o limite, a trava, a contagem e as mensagens (R20 a R24);
- `backend/src/fiscal/accountant-xml-candidates.ts`: a varredura no `system`;
- testes em `backend/tests/rls/`: `links-policies`, `links-definers`, `links-entrypoints`, `company-limit` e `account-ids-origin`.

**Modificar:**
- `database/tenant-context.ts` (R1 a R3);
- `permissions/permission-resolver.ts` (R9 e R10);
- `companies/companies.service.ts` (R10 e R12);
- `companies/company-logo.service.ts` (R10 e R25);
- `accounts/accounts.service.ts` (R19 e o passo 1 da R12);
- `users/users.service.ts` (R13, R14, R16 a R18 e R21);
- `fiscal/nfse-rejections.service.ts` (R10);
- `assistant/execution-context.ts`, `assistant/actions/action.service.ts` e `assistant/tools/user-operations.ts` (R15 e R25);
- `whatsapp/whatsapp-link.service.ts`, `assistant/fiscal/nfse-followup.service.ts`, `emails/email-dispatch.service.ts`, `crm/meeting-reminder.service.ts`, `fiscal/accountant-xml-delivery.service.ts`, `jobs/nfse-worker.service.ts` e `crm/form-submission.service.ts` (R25);
- os testes F1, F2 e F3 da 00 e o catálogo (R28 e R29).

## 6. Testes

**Seed da matriz:**
- contratação A (titular OA), com as empresas A1 e A2, sendo A2 inativa;
- contratação B (titular U), com a empresa B1;
- U é colaborador só de A1;
- V é colaborador de A2.

| Teste | Critério |
|---|---|
| T-L1 Kit `vinculos` | Para cada tabela e cada contexto (U com [A1], U com [B1], OA com contratação A, U só usuário, `job` com [A1], `public` com contratação A): ver, inserir, atualizar e travar só o esperado na R8. U com [A1] não vê A2 nem `account_members` de V. U só usuário vê só a contratação B em `accounts`. Escrita em `accounts`, `account_subscriptions` e `account_members` fora do contexto de contratação dá erro de policy. UPDATE em `accounts` e `account_subscriptions` só com `job` e a contratação; o titular só trava. `companies.account_id` não muda (`23514`). |
| T-L2 Recursão | SELECT, INSERT, UPDATE e `FOR UPDATE` nas 5 tabelas, sob cada `kind`, sem `42P17`. Teste de catálogo: a policy de `companies` não cita tabela, e as 5 não citam `users`. |
| T-L3 Negativos DEFINER | Sem contexto, cada função dá erro. `app_user_memberships` com `public` devolve vazio e nunca traz vínculo de outro usuário. Token ou slug inexistente devolvem vazio. `app_user_company_count` devolve só o inteiro. Nenhuma função lista, e nenhuma devolve colunas fora do contrato. |
| T-L4 Dono sem superusuário | No banco do T-F8, as 4 funções DEFINER devolvem as linhas certas. Sem a R6, falhariam. |
| T-L5 Resolvedor | Guard sem contexto prévio; transação com contexto [X] pedindo Y devolve vazio; `'all'` com 12 vínculos funciona (usuário antigo); 403 e 404 de `requireOwner` como hoje, inclusive para membro inativo. |
| T-L6 Oráculo | A suíte backend inteira roda como `gestaonf_app` com as 5 tabelas protegidas, sem `42501`. Inclui testes por ponto de entrada da R25: worker de NFS-e, e-mail de convite, lembrete, limpeza de logo, XML ao contador, Nero (`eligibleCompanies`, execução, acompanhamento e as 3 ações de membro) e formulário público. |
| T-L7 Limite | (a) 10 vínculos e criar a 11ª dá 409, sem gravar nada. (b) Aceite que passaria de 10 dá 409; o convite continua pendente. (c) Titular incluindo empresas: 409 com a mensagem "member", sem contagem. (d) Teste estático da R21. (e) Concorrência: dois aceites em contratações diferentes e uma criação mais um aceite, em paralelo, com 9 vínculos: um vence e o outro recebe 409; o total final é 10. (f) Usuário com 12 mantém o acesso e não ganha a 13ª. (g) Reativar um vínculo inativo conta como inclusão. |
| T-L8 Origem de `accountIds` | Teste estático: valor diferente de `[]` só nos arquivos da allowlist da R4. |
| T-L9 Entre contratações | U não chega a dados de A2 nem de V por nenhuma rota `accounts/A/*`, que dá 403 porque U é membro; nem pelo Nero, nem pelo aceite de um convite de B. |
| T-L10 ON CONFLICT | `users.service.ts:324` e `:394` sob o contexto de contratação, com linha existente: sem null e sem erro. |
| T-F1, F2, F3, F7 | F1: 5 tabelas protegidas conforme R28. F2: o arquivo novo. F3: 4 `SET LOCAL`. F7: planos da consulta do resolvedor, de `companies` por id, de `company_users` por (empresa, usuário) e de `capacityInTx`, com volume e ANALYZE: as policies não acrescentam varredura sem limite, nem nas subconsultas delas, e cada consulta mantém o índice da tabela consultada (adaptação A4 do Plan). |
| Bench | O guard (definer + consulta) medido com o bench da 00. O Plan registra o valor de base e o novo. |

## 7. Implantação (passos do Pedro)

**Pré-condição:** a 00 implantada e estável em produção.

**Conferência só de leitura,** no local (pelo Plan) e no Neon (pelo Pedro, no SQL Editor):
```sql
select user_id, count(*) from company_users where status = 'ACTIVE' group by user_id having count(*) > 10;
```
O resultado é informativo e não bloqueia a implantação (R23).

### 7.1 Local
1. `npm run infra:up`.
2. `npm run backend:dev`: o `predev` aplica a 0083.
3. Teste rápido:
   - login;
   - `/companies`;
   - criar empresa;
   - a página de usuários da contratação, como titular;
   - convidar e aceitar com outro usuário;
   - tentar a 11ª empresa, que deve dar a mensagem da R24;
   - uma pergunta ao Nero;
   - o formulário público;
   - o log do worker sem `42501`.

### 7.2 Neon + Railway
Só com a autorização do Pedro. Nenhum agente aplica nada.
1. **Backup:** branch filho com "Current data"; anotar a hora em UTC.
2. **Janela:** parar `api` e `worker` no Railway. O código antigo, com a 0083 aplicada, perde o acesso às 5 tabelas.
3. **Aplicação deliberada, da máquina do Pedro,** com a trava de ambiente (R29 da 00): só `npm run db:migrate`, sem bootstrap novo, contra o Neon us-east-1 (projeto `twilight-wave-71434519`, branch `production`). Antes, confira que o host termina em `.us-east-1.aws.neon.tech` e que o journal tem só as migrations anteriores à 0083. A contagem e a última migration ficam no Plan, parametrizadas. Nunca use `PROD_DATABASE_URL`, que é da região anterior.
4. **Conferência:** as 5 tabelas com `relrowsecurity` e `relforcerowsecurity` verdadeiros; as 6 funções com `prosecdef` correto.
5. **Deploy** do código da 01 em `api` e `worker`. Não há variável nova.
6. **Verificação:** o teste rápido de 7.1 no frontend de produção, e os logs sem `42501` nem `rls_*`.

### 7.3 Docker (`compose.yaml`, perfil `full`)
1. `pg_dump`.
2. `docker compose --profile full up -d --build`: o `migrate` aplica a 0083 antes de `api` e `worker`.
3. Teste rápido.

### 7.4 Reversão
- **Nível A, com o sistema no ar:** o SQL de reversão da 0083 como dono (no Neon, pelo SQL Editor). O código da 01 continua funcionando com as tabelas sem RLS.
- **Nível B:** o nível A, mais o redeploy do deployment anterior no Railway, ou o commit anterior no Docker.
- **Nível C:** restore instantâneo para a hora anotada em 7.2, passo 1.

## 8. Critérios de aceite
1. As 5 tabelas estão protegidas conforme R8 e R28, e T-F1 passa.
2. T-L1 a T-L10, T-F2, T-F3 e T-F7 passam, e T-F8 passa com T-L4.
3. A suíte backend inteira passa como `gestaonf_app` (T-L6).
4. Nenhuma leitura das 5 tabelas fica sem contexto. Erros `42501` em produção são tratados como defeito.
5. O limite de 10 vale nos 3 pontos de inclusão, com 409 e as mensagens da R24, e sem passar de 10 sob concorrência.
6. Quem já tem mais de 10 mantém o acesso.
7. O comportamento de 403 e 404, o aceite, a lotação, o Nero e o formulário público ficam iguais aos de hoje.
8. Implantação local sem falhas. A produção só com a autorização do Pedro.

## 9. Desvios da Spec mestra (09/12/2026, Spec 01)
- **D1. Escopo ampliado.** A 01 dá contexto aos pontos de entrada de workers, Nero e formulário público de outros domínios (R25). Ela antecipa a exceção 1 da 04 e a exceção 2 da 05 e fica com cerca de 20 arquivos de serviço, acima do teto. Motivo: a regra de corte, combinada com D6 (sem contexto, erro), já que `companies`, `accounts` e `account_subscriptions` são lidas nesses caminhos via `companyAvailable`. As tabelas desses domínios continuam pendentes.
- **D2.** `account_subscriptions`, classificada como "account" na M6, também é lida no contexto de empresa, por derivação via `accounts → companies`, porque o `companyAvailable` exige.
- **D3.** A GUC `app.account_ids`, o campo `TenantContext.accountIds` (no máximo 1), o 4º `SET LOCAL` em `contextSql` e a origem restrita (R4), com teste estático.
- **D4.** As funções `app_company_ids_or_empty()` e `app_account_ids()` não dão erro com conjunto vazio. São usadas só nas 5 tabelas. Nelas, o contexto só de usuário devolve vazio em vez de falhar alto; a cobertura é a T-L6.
- **D5.** Limite de 10 empresas por usuário (P1) nas inclusões. O teto técnico de `companyIds` continua 50 (R3).
- **D6.** Policies separadas por comando (`_app_insert` e `_app_update`) em 3 tabelas, para que o colaborador leia sem poder gravar.
- **D7.** Correção da M3.7: com FORCE, a função DEFINER do dono exige a policy `<t>_owner_definer FOR SELECT TO <dono>` nas tabelas que ela lê. Isso vale para todas as Specs seguintes.

## 10. Contratos para as próximas Specs
- **09a (`users`), por P2:**
  - `id = app_user_id() OR id IN (SELECT user_id FROM company_users) OR id IN (SELECT owner_user_id FROM accounts WHERE id = ANY(app_account_ids()))`;
  - `company_users` já filtra pelo contexto: no contexto de empresa, aparecem os colegas daquelas empresas; no contexto de contratação, que só o titular tem, aparece a contratação inteira;
  - a 09a decide se o vínculo inativo conta como colega (autores antigos em histórico);
  - nenhuma policy das 5 tabelas pode passar a citar `users`.
- **02:**
  - policy `user_invitations_owner_definer`, porque `app_resolve_invitation` lê essa tabela;
  - varredura de `expireDue` no `system`, depois do que a R4e sai da allowlist;
  - o resto da 02 não muda o código desta Spec.
- **04:** `crm_forms_owner_definer`. `app_resolve_public_form` já existe.

## 11. Riscos específicos
- **Caminho sem contexto.** Mitigação: T-L6, o teste rápido e os logs.
- **Latência do guard,** que passa a fazer duas transações curtas: +3 idas ao banco por resolução fora de transação, e em produção cada ida custa a latência entre o Railway e o Neon. Mitigação: bench (seção 6), com o C4 da 00 como controle. Se o bench não passar, a alternativa é resolver o vínculo e a consulta numa só transação, o que muda a R7 e a R9 (decisão de Spec).
- **Mau uso de `accountIds`.** Mitigação: R4 e T-L8.
- **`email-dispatch` com as checagens fora da transação.** É equivalente em READ COMMITTED. Mitigação: o teste de cancelamento de convite com empresa indisponível.
- **Divergência de ambiente nas funções DEFINER.** Mitigação: R6 e T-L4.

## 12. Fora do escopo
- Policies de `users` (09a) e das tabelas da 02.
- Mover claims para o `system`: 05 (NFS-e), 06 (e-mail) e 04 (lembretes).
- Validar na criação de um convite que ele tenha no máximo 10 empresas. Hoje o aceite já bloqueia. Fica como recomendação separada.
