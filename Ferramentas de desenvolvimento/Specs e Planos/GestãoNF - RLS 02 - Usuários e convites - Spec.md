# GestãoNF - RLS 02 - Usuários e convites - Spec

**Lote:** 1 (00, 01, 02).
**Depende de:** 00 e 01 implantadas, com a migration 0083 e a API do Plan 01.
**Spec mestra:** [[GestãoNF - RLS - Spec Mestra]], seções 3, 6 e 7.
**Status:** aprovada pelo Pedro em 09/12/2026.

## 0. Objetivo e resultado esperado

**Objetivo.** Proteger por RLS as 4 tabelas de convites e gestão de membros, no modo por contratação, mexendo o mínimo no código adaptado pela 01. A Spec também traz a regra de negócio do limite de 10 empresas por convite (Q1).

**Resultado esperado:**
- o papel `gestaonf_app` só lê e grava linhas das 4 tabelas da contratação que está no contexto;
- sem contratação no contexto, a leitura dá erro, e não lista vazia em silêncio;
- comandos e eventos ficam só de inclusão para o `app`;
- a expiração de convites varre no `system` e processa no `app`;
- o despacho de e-mail de convite lê o convite no contexto da contratação dele;
- um convite com mais de 10 empresas é recusado na criação e na edição.

## 1. Inventário (código de 09/12/2026)

### 1.1 Tabelas

| Tabela | `schema.ts` | Chaves e índices relevantes |
|---|---|---|
| `user_invitations` | `:158` | `token_hash` único global; `(account_id, id)` único; `(account_id, email_normalized)` único quando PENDING; índice `(account_id, status, created_at)`; índice `(status, expires_at)` |
| `user_invitation_companies` | `:190` | PK `(invitation_id, company_id)`; FKs compostas `(account_id, invitation_id)` e `(account_id, company_id)` |
| `user_management_commands` | `:195` | único `(account_id, actor_user_id, request_key)`; FK composta `(account_id, invitation_id)` |
| `user_management_events` | `:202` | `company_id` anulável; FKs compostas `(account_id, invitation_id)` e `(account_id, company_id)`; índice `(account_id, created_at)` |

As 4 tabelas têm `account_id NOT NULL`, por isso todas ficam no modo por contratação.

### 1.2 Quem toca as 4 tabelas

**A. Já rodam com contexto de contratação pela 01 (sem mudança de código):**
- **Titular**, via `command`/`asOwner` (R13 da 01):
  - em `users.service.ts`: `create` (`:179-206`; `:193`, `:197`, `:198`), `invitation` (`:208`), `reissueInTx` (`:214-230`; `:222`, `:223`, `:226`), `rotate` (`:235`), `updateInvitationAccess` (`:247`, `:254`) e `revoke` (`:265`, `:268`);
  - `commandInTx` (`:163`, `:168`), `expireInTx` (`:156`), `event` (`:148`) e `applyCompanies` (`:391-392`);
  - `list` (`:469`), `companyRoster` (`:582-584`) e `capacityInTx` (SQL cru, `:122-131`).
- **Aceite**, por `invitationContext` (R16 da 01): `lookup` (`:272`), `lockToken` (`:289`), `requirePendingInvitation` (`:296`), `grant` com o evento e `:368`, além de `preview`, `acceptNew` e `acceptExisting`.
- **Nero**, por `contextFor` (R15 da 01), que dá a contratação só ao titular:
  - `invitationInCompany` (`:478-480`) e `invitationResult` (`:491-492`);
  - `revokeInvitationInTx` (`:501`) e `resendInvitationInTx` (`:514`), chamados por `assistant/tools/user-operations.ts:106,126,146`;
  - a leitura `companyRoster` (`assistant/tools/user-tools.ts:33`).
- **Cobrança:** `accounts.service.ts:69,75,77` (`applySubscription`, `:61-80`, job com contratação, R19 da 01; hoje sem chamador em `src/`).

**B. Precisam de mecanismo próprio:**

| # | Caminho | Problema | Requisito |
|---|---|---|---|
| M1 | `accounts.service.ts`: `createInTx` (`:25-34`, evento `:32`), chamado por `POST /accounts` (`accounts.controller.ts:13`); e `defaultPlansAccount` (`:47-59`, evento `:56`), chamado no passo 1 da criação de empresa com a cobrança desligada (`companies.service.ts:66`, R12 da 01) e no checkout de empresa nova (`billing-checkout.service.ts:144`) | grava o evento `ACCOUNT_CREATED`/`LOCAL_ACCOUNT_ACTIVATED` num contexto só de usuário, sem a contratação recém-criada | R6 |
| M2 | `users.service.ts:604-605` (`expireDue`) | a varredura atravessa contratações | R7 |
| M3 | `email-dispatch.service.ts:81-82` | o claim do worker lê o convite e as empresas alvo sem contexto | R8 |
| M4 | `app_resolve_invitation` (0083) | função DEFINER que lê `user_invitations`; com FORCE, precisa da policy do dono (D7 da 01) | R2 |

**C. No mesmo arquivo, mas em tabelas de outras Specs:** `revokeNero` (`users.service.ts:446-452`) grava em `whatsapp_consent_events` e atualiza `whatsapp_link_companies`, `whatsapp_requests`, `whatsapp_link_challenges` e `whatsapp_outbound_messages`. Não muda nesta Spec; fica como contrato (seção 10).

**D. Nada mais:**
- nenhum script de `backend/scripts` toca as 4 tabelas;
- nenhum trigger;
- as migrations 0021 e 0041 inserem eventos, mas já estão aplicadas e rodam antes da 0087.

### 1.3 ON CONFLICT, unicidade, FKs, travas

- **ON CONFLICT:** nenhum nas 4 tabelas. Os de `users.service.ts` (`:293` em `users`; `:324` e `:394` em `account_members`) são da 09a e da 01.
- **Idempotência dos comandos:** é SELECT seguido de INSERT (`:151`, `:156`), depois da trava `FOR UPDATE` da contratação (`requireOwner` com lock). A chave única inclui `account_id`, então uma colisão só revela linha da própria contratação.
- **Unicidade global:** só `token_hash`, aleatório de 256 bits. A revelação numa colisão é desprezível.
- **FKs:** todas as que ligam tabelas por contratação já são compostas com `account_id`. Também existem FKs simples para `accounts` (a raiz) e para `users` (09a).
- **Travas:** há `FOR UPDATE` só em `user_invitations` (`:195`, `:264`, e `:440-442` com `of: userInvitations`). Nenhum `FOR UPDATE`/`FOR SHARE` nas outras 3 tabelas, que não terão policy de UPDATE.

### 1.4 Exceções desta Spec (teto: 6)

| # | Exceção da mestra | Mecanismo |
|---|---|---|
| 1 | Prévia pública por token | `app_resolve_invitation` (0083) e a policy `user_invitations_owner_definer` (R2) |
| 2 | Aceite novo e existente | contexto de contratação da R16 da 01; sem mecanismo novo |
| 3 | Expiração de convites | varredura no `system` e processamento no `app` por contratação (R7) |
| 4 | Idempotência dos comandos | sem mecanismo próprio (1.3) |
| 5 | Eventos com `company_id` nulo | sem mecanismo: a policy é por contratação |
| 6 | Consentimentos do WhatsApp | sem mudança; contrato para a 07a e a 07b (seção 10) |

Além das 6, entram:
- o ramo do titular no INSERT de eventos (M1, R6);
- a origem R4g no despacho de e-mail (M3, R8).

### 1.5 Tamanho

- 4 tabelas e 1 migration.
- Código de produção alterado:
  - `users.service.ts` (só `expireDue`, `create` e `updateInvitationAccess`);
  - `users.module.ts`;
  - `email-dispatch.service.ts`;
  - `permissions/company-limit.ts`.
- 1 arquivo novo: `users/invitation-expiry-candidates.ts`.

## 2. Decisão do Pedro (09/12/2026)

**Q1, opção (a): limite de empresas por convite.**
- Na criação e na edição de convite, mais de 10 empresas é recusado com HTTP 409, `code INVITATION_COMPANY_LIMIT` e a mensagem "Um convite pode incluir no máximo 10 empresas, o limite atual por usuário.".
- O número vem de `MAX_COMPANIES_PER_USER`.
- Convites pendentes com mais de 10 ficam como estão.
- Sem mudança de frontend.

## 3. Requisitos

### Funções e policies (migration 0087)

- **R1. `public.app_account_ids_required()`** (desvio E1):
  - plpgsql, `STABLE SECURITY INVOKER SET search_path = pg_catalog`;
  - chama `public.app_account_ids()`, que já dá erro sem contexto;
  - com o conjunto vazio, lança `42501` com a mensagem `rls_account_context_missing`;
  - `REVOKE` de `PUBLIC` e `GRANT EXECUTE` a `gestaonf_app`;
  - é usada nas policies desta Spec que não têm OR.
- **R2. Policy do dono:** `user_invitations_owner_definer FOR SELECT TO <dono> USING (true)`, com o dono resolvido por `pg_get_userbyid(relowner)` na própria migration, como na 0083. É a única tabela desta Spec lida por função DEFINER.
- **R3. Policies `TO gestaonf_app`.** "ctxA" é `(SELECT public.app_account_ids_required())::uuid[]`.

| Tabela | Policy | Comando | Expressão |
|---|---|---|---|
| `user_invitations` | `user_invitations_app` | SELECT | USING `account_id = ANY(ctxA)` |
| | `user_invitations_app_insert` | INSERT | WITH CHECK `account_id = ANY(ctxA)` |
| | `user_invitations_app_update` | UPDATE | USING e WITH CHECK `account_id = ANY(ctxA)` |
| `user_invitation_companies` | `user_invitation_companies_app` | SELECT | USING `account_id = ANY(ctxA)` |
| | `user_invitation_companies_app_insert` | INSERT | WITH CHECK `account_id = ANY(ctxA)` |
| | `user_invitation_companies_app_delete` | DELETE | USING `account_id = ANY(ctxA)` |
| `user_management_commands` | `user_management_commands_app` | SELECT | USING `account_id = ANY(ctxA)` |
| | `user_management_commands_app_insert` | INSERT | WITH CHECK `account_id = ANY(ctxA)` |
| `user_management_events` | `user_management_events_app` | SELECT | USING `account_id = ANY(ctxA)` |
| | `user_management_events_app_insert` | INSERT | WITH CHECK `account_id = ANY((SELECT public.app_account_ids())::uuid[]) OR account_id IN (SELECT a.id FROM public.accounts a WHERE a.owner_user_id = (SELECT public.app_user_id()))` |

  Cada uma das 4 tabelas tem também `<t>_system FOR ALL TO gestaonf_system USING (true) WITH CHECK (true)`. No total são 15 policies.
- **R4. Só inclusão em comandos e eventos.** `user_management_commands` e `user_management_events` não têm policy de UPDATE nem de DELETE para o `app`. O mesmo vale para DELETE em `user_invitations` e UPDATE em `user_invitation_companies`. O código atual não usa nenhum desses comandos (1.2).
- **R5. Ordem sem ciclo (R8 da 01):**
  - só o INSERT de eventos cita outra tabela (`accounts`);
  - `accounts` cita `companies`, e `companies` não cita nada;
  - nenhuma policy desta Spec cita `users`, e nenhuma policy da 01 cita as tabelas desta Spec.

### Caminhos com mecanismo próprio

- **R6. M1, evento da criação de contratação.** Sem mudança de código.
  - O ramo do titular no INSERT de eventos (R3) aceita o evento gravado em `createInTx` no contexto só de usuário: a linha de `accounts` recém-criada já é visível ao titular na mesma transação.
  - `applySubscription` passa pelo primeiro ramo (job com contratação).
- **R7. M2, expiração de convites:**
  - novo `backend/src/users/invitation-expiry-candidates.ts`: provider `InvitationExpiryCandidates`, que injeta `SystemDatabaseService`;
  - o método `dueAccounts(limit = 50): Promise<string[]>` faz a consulta atual de `expireDue` (`selectDistinct` de `account_id` com `PENDING` e `expires_at <= now`) no pool `system` e devolve só os IDs;
  - `UsersService` recebe o provider pelo construtor. `expireDue` usa `dueAccounts()`, e cada contratação continua numa transação própria em `{ kind: 'job', userId: null, companyIds: [], accountIds: [accountId] }`, com a trava de `accounts` e `expireInTx` como hoje;
  - `UsersModule` registra o provider;
  - o arquivo entra na allowlist do F2 (R16).
- **R8. M3, despacho de e-mail de convite** (`email-dispatch.service.ts`). Na transação do claim, o bloco `if (row.invitationId)` troca as duas leituras atuais (`:56-57`) por um método privado `invitationState(row)`, em consultas avulsas, como as checagens da 01:
  1. sem `row.companyId`, devolve nulo;
  2. lê `companies.account_id` de `row.companyId` em `{ kind: 'job', userId: row.createdByUserId, companyIds: [row.companyId] }`; sem linha, devolve nulo;
  3. lê o convite pelo ID e as empresas alvo numa transação curta de leitura em `{ kind: 'job', userId: row.createdByUserId, companyIds: [], accountIds: [accountId] }` (origem R4g).

  Resultado nulo, convite ausente ou contratação diferente (o convite fica invisível) cancelam a mensagem com o `cancel()` atual, sem envio. É falha fechada.

  A checagem de empresas disponíveis (`usableCompanies`, em lotes, da 01) e todas as demais decisões do claim continuam iguais e na mesma ordem.

  Invariante usado: `users.service.ts:205` enfileira o convite com `company_id` = a primeira empresa do convite, sempre da mesma contratação (`selected`, `:113-118`).
- **R9. Origens de `accountIds` (atualiza a R4 da 01):**
  - (a) a (d) e (f) não mudam;
  - (e) passa a ser "a contratação devolvida pela varredura de expiração no `system`" (R7);
  - (g) é nova: "a contratação da empresa da linha de e-mail de convite, lida no contexto de job dessa empresa" (R8);
  - a allowlist da T-L8 ganha `src/emails/email-dispatch.service.ts`;
  - `users.service.ts` continua nela, por (a), (c) e (e).
- **R10. Mínimo no código da 01.** Fora de R7, R8 e R11 a R13, nenhum caminho da seção 1.2 A muda.

### Limite de empresas por convite (Q1)

- **R11. Regra.** Criar convite, ou editar o acesso de um convite pendente, com mais de `MAX_COMPANIES_PER_USER` empresas distintas é recusado com:
  - `ConflictException({ statusCode: 409, code: 'INVITATION_COMPANY_LIMIT', limit: MAX_COMPANIES_PER_USER, message: 'Um convite pode incluir no máximo ${MAX_COMPANIES_PER_USER} empresas, o limite atual por usuário.' })`;
  - o texto sai de `companyLimitMessage`, ou de uma função irmã em `permissions/company-limit.ts`, a fonte única do número.
- **R12. Onde fica: no serviço, não no Zod.**
  - **Motivo:** `parseInput` transforma erro do Zod em HTTP 400 com a mensagem "Dados inválidos" (`common/validate.ts:7`), e a tela mostra `conflictMessages[code] ?? cause.message` (`UserAccessModal.tsx:52-55`). Pelo Zod não haveria nem o 409 nem a mensagem pedida.
  - O `companySelection` do Zod (`users.schemas.ts:9`) continua com o teto técnico de 100.
  - **Função:** `assertInvitationCompanyLimit(companyIds)` em `permissions/company-limit.ts`, sem acesso ao banco.
  - **Chamada em `create`:** na primeira linha da ação de `command`. Fica depois da titularidade e da idempotência, para que 403 e 404 continuem com precedência.
  - **Chamada em `updateInvitationAccess`:** logo depois da checagem de `PENDING`, para que 404 e 410 continuem com precedência.
  - O 409 não grava comando (a transação é desfeita).
- **R13. Convites que já existem:**
  - um convite pendente com mais de 10 continua pendente;
  - pode ser reenviado (`rotate` e o reenvio do Nero) e cancelado;
  - só pode ser editado se o conjunto final tiver 10 empresas ou menos;
  - o aceite continua bloqueado pela R21 da 01, como hoje.
- **R14. Frontend sem alteração.** O modal já mostra o `message` de um 409 cujo `code` não está em `conflictMessages`, e o cliente lê `message` e `code` do corpo (`frontend/src/api/client.ts:325-328`).

### Catálogo, fitness e regra geral

- **R15. Catálogo F1:**
  - as 4 tabelas passam a `protegida`, no modo novo `contratacao`;
  - o catálogo guarda o conjunto exato de policies e expressões da R3;
  - `user_invitations_owner_definer` é aceita só com `FOR SELECT`, `TO` o dono e `USING (true)`.
- **R16. F2:** a allowlist ganha `src/users/invitation-expiry-candidates.ts`.
- **R17. F7**, com o critério A4 do Plan 01: com volume e ANALYZE, o RLS não acrescenta nenhuma varredura sem limite ao plano da mesma consulta sem RLS (diferença de multiconjunto, `compareUnbounded`). A consulta mantém o índice esperado, e o plano com RLS fica num snapshot versionado. Consultas:
  - busca por `token_hash` (`lookup`, `:272`; `user_invitations_token_hash_unique`);
  - lista de convites da contratação (`:469`; `user_invitations_account_idx`);
  - consulta de comando anterior (`:163`; `user_management_commands_key_uq`);
  - `capacityInTx` (`:122-131`), com as tabelas de convite protegidas (`companies_account_id_id_uq`, como na 01).
- **R18.** Nenhuma regra de negócio muda, exceto as R11 e R13.

## 4. Migration `0087_rls_invitations.sql` (`--custom`)

Gerar com `npm run db:generate -w backend/database -- --custom --name=rls_invitations`. Se o próximo número livre não for 0087, vale o número real.

```sql
CREATE FUNCTION public.app_account_ids_required() RETURNS uuid[]
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE ids uuid[];
BEGIN
  ids := public.app_account_ids();
  IF cardinality(ids) = 0 THEN
    RAISE EXCEPTION 'rls_account_context_missing' USING ERRCODE = '42501';
  END IF;
  RETURN ids;
END $$;
REVOKE ALL ON FUNCTION public.app_account_ids_required() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_account_ids_required() TO gestaonf_app;

DO $$ DECLARE o text; BEGIN
  SELECT pg_get_userbyid(relowner) INTO o FROM pg_class WHERE oid = 'public.user_invitations'::regclass;
  EXECUTE format('CREATE POLICY user_invitations_owner_definer ON public.user_invitations FOR SELECT TO %I USING (true)', o);
END $$;

-- Para cada uma das 4 tabelas: ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY,
-- as policies da R3 e <t>_system FOR ALL TO gestaonf_system USING (true) WITH CHECK (true).
```

A migration não altera dados, então não precisa do NO FORCE/FORCE da seção 3.9 da mestra.

**Reversão da 0087**, como migration nova ou, numa emergência, por `psql` como dono. A função fica, porque não tem efeito sem as policies.

```sql
BEGIN;
ALTER TABLE public.user_invitations NO FORCE ROW LEVEL SECURITY;          ALTER TABLE public.user_invitations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_invitation_companies NO FORCE ROW LEVEL SECURITY; ALTER TABLE public.user_invitation_companies DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_management_commands NO FORCE ROW LEVEL SECURITY;  ALTER TABLE public.user_management_commands DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_management_events NO FORCE ROW LEVEL SECURITY;    ALTER TABLE public.user_management_events DISABLE ROW LEVEL SECURITY;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public'
    AND tablename IN ('user_invitations','user_invitation_companies','user_management_commands','user_management_events') LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;
COMMIT;
```

## 5. Arquivos

**Criar:**
- `backend/database/drizzle/0087_rls_invitations.sql`, com o snapshot do drizzle-kit;
- `backend/src/users/invitation-expiry-candidates.ts` (R7);
- os testes da seção 6 em `backend/tests/rls/`.

**Modificar:**
- `backend/src/users/users.service.ts`: construtor e `expireDue` (R7); `create` e `updateInvitationAccess` (R11 a R13);
- `backend/src/users/users.module.ts` (R7);
- `backend/src/emails/email-dispatch.service.ts` (R8);
- `backend/src/permissions/company-limit.ts` (R11);
- os testes da 00 e da 01: `catalog.ts` e `catalog-check.ts` (R15), `source-rules.test.ts` (F2 e T-L8) e `migrations-owner.test.ts` (T-C3).

## 6. Testes

**Seed:** a matriz da 01 (`seedLinks`), mais:
- um convite pendente de A para as empresas A1 e A2, com token conhecido;
- um convite pendente de B para B1;
- um comando e um evento em cada contratação.

| Teste | Critério |
|---|---|
| T-C1 Kit `contratacao` | Para cada tabela e cada contexto (OA com contratação A; U com contratação B; U só com [A1]; U só usuário; job com A; `public` com A): ler, inserir, atualizar e apagar só o esperado na R3. Sem contratação no contexto, a leitura dá `42501`/`rls_account_context_missing`. Linha de outra contratação nunca aparece. |
| T-C2 Só inclusão | Como `app`, com a contratação certa: UPDATE e DELETE em comandos e eventos, DELETE em convites e UPDATE em empresas do convite afetam 0 linhas, e a linha continua igual. |
| T-C3 Dono sem superusuário | No banco do T-F8: `app_resolve_invitation` devolve a linha certa. Sem a R2, devolveria vazio. |
| T-C4 Catálogo e recursão | F1 com as 15 policies exatas. Nenhuma policy cita `users`. SELECT, INSERT, UPDATE e `FOR UPDATE` sob cada `kind`, sem `42P17`. |
| T-C5 Evento da criação (M1) | `POST /accounts` e a criação de empresa sem contratação gravam o evento no contexto só de usuário. INSERT de evento para contratação de outro titular, nesse contexto, é negado. `applySubscription` grava evento e comando. |
| T-C6 Expiração (M2) | Como `app`, com a varredura no `system`: só os convites vencidos de cada contratação viram `EXPIRED`, os e-mails são cancelados e o evento é gravado. Um convite vencido de outra contratação não muda dentro da transação errada. F2 com o arquivo novo. |
| T-C7 Despacho (M3) | Como `app`: convite válido chega a `ACCEPTED`. Revogado, versão trocada, vencido, empresa inativa ou convite de outra contratação na linha: `CANCELED`, sem envio. Mensagem não-convite sem mudança. |
| T-C8 Entre contratações | U, titular de B, não chega a convites, comandos ou eventos de A por nenhuma rota `accounts/A/*` (403/404 como hoje), nem pelo token de um convite de A aceito como B, nem pelo Nero. |
| T-C9 Limite por convite | Criar com 11 empresas: 409 com `code INVITATION_COMPANY_LIMIT`, `limit 10` e a mensagem da R11, sem convite, comando nem e-mail gravados. Criar com 10: passa. Editar um pendente de 12 mantendo 12: 409. Editar reduzindo para 10: passa. Reenviar o de 12: passa. Não titular com 11 recebe 403/404, e não 409. |
| T-C10 Idempotência sob RLS | Repetir a chave devolve o mesmo resultado. Chave repetida com corpo diferente dá `IDEMPOTENCY_CONFLICT`. Duas chamadas iguais em paralelo terminam como hoje. |
| T-L8 (atualizado) | `accountIds` não vazio só na allowlist da R9, com `email-dispatch.service.ts`. |
| T-F1, F2, F7 | R15, R16 e R17. |
| Oráculo | A suíte backend inteira roda como `gestaonf_app`, sem `42501`, incluindo as caracterizações de usuários, aceite de convite, outbox de e-mail e Nero usuários. |

## 7. Implantação (passos do Pedro)

**Pré-condição:** a 01 implantada e estável em produção. A 02 vai num deploy separado, depois da 01.

**Conferência só de leitura** (local pelo Plan; Neon pelo Pedro, no SQL Editor). Os resultados são informativos e não bloqueiam:

```sql
select count(*) from email_messages where invitation_id is not null and company_id is null and send_status in ('QUEUED','RETRYING','SENDING');
select i.id, count(*) from user_invitations i join user_invitation_companies c on c.invitation_id = i.id where i.status = 'PENDING' group by i.id having count(*) > 10;
```

- A primeira consulta conta mensagens que a R8 cancelaria. O esperado é 0.
- A segunda lista os convites pendentes que a R13 preserva.

### 7.1 Local

1. `npm run infra:up`.
2. `npm run backend:dev`: o `predev` aplica a 0087.
3. **Conferência como dono:**
   - as 4 tabelas com `relrowsecurity` e `relforcerowsecurity` verdadeiros;
   - policies por tabela: `user_invitations` 5, `user_invitation_companies` 4, `user_management_commands` 3 e `user_management_events` 3;
   - `app_account_ids_required` com `prosecdef` falso.
4. **Teste rápido:**
   - como titular, abrir usuários da contratação;
   - convidar, editar o acesso, reenviar e cancelar um convite;
   - tentar um convite com 11 empresas, que deve mostrar a mensagem da R11;
   - aceitar um convite com outro usuário, novo e existente;
   - criar uma contratação nova;
   - no log do worker, o e-mail de convite enviado e a expiração sem `42501` nem `rls_*`.

### 7.2 Neon + Railway

**Só com a autorização explícita do Pedro, para aquela vez.** Nenhum agente aplica nada.

1. **Conferência:** `select count(*) from drizzle.__drizzle_migrations;` deve dar 87 (0000 a 0086: 00, 01 e cobrança aplicadas), com a última `created_at` = 1797128007965; depois da aplicação, 88. Rode também as duas consultas informativas acima. O passo a passo completo está no checklist de produção do Plan.
2. **Backup:** um branch filho com "Current data", chamado `antes-rls-02`. Anote a hora em UTC.
3. **Janela:** parar `api` e `worker` no Railway. O código da 01 com a 0087 aplicada falharia de forma visível na expiração e no despacho de convites.
4. **Aplicação deliberada, da máquina do Pedro,** com a trava de ambiente (R29 da 00): só `npm run db:migrate`, com `MIGRATION_DATABASE_URL` e `GESTAONF_CONFIRM_REMOTE_DB` como no checklist da 01. Sem bootstrap novo.
5. **Conferência:** a mesma de 7.1, passo 3.
6. **Deploy** do código da 02 em `api` e `worker`. Não há variável nova.
7. **Verificação:** o teste rápido de 7.1 no frontend de produção, sem o convite de 11 com dados reais. Logs sem `42501` nem `rls_*` por 15 minutos.

### 7.3 Docker (`compose.yaml`, perfil `full`)

1. `pg_dump`.
2. `docker compose --profile full up -d --build`: o `migrate` aplica a 0087 antes de `api` e `worker`.
3. Teste rápido.

### 7.4 Reversão

- **Nível A, com o sistema no ar:** o SQL de reversão da seção 4, como dono. O código da 02 continua funcionando com as tabelas sem RLS. A R11 continua valendo, porque é código.
- **Nível B:** o nível A, mais o redeploy do deployment anterior no Railway (código da 01), ou o commit anterior no Docker.
- **Nível C:** restore instantâneo para a hora anotada em 7.2, passo 2, ou o branch `antes-rls-02`.

## 8. Critérios de aceite

1. As 4 tabelas estão protegidas conforme R3 e R15, e T-F1 passa.
2. T-C1 a T-C10, T-L8 atualizado, T-F2, T-F7 e T-F8 (com T-C3) passam.
3. A suíte backend inteira passa como `gestaonf_app`.
4. Nenhuma leitura das 4 tabelas fica sem contratação no contexto. Erros `42501` em produção são tratados como defeito.
5. Comandos e eventos não podem ser alterados nem apagados pelo `app`.
6. A expiração varre no `system`; o despacho cancela, sem enviar, tudo o que não conseguir ler no contexto certo.
7. O convite com mais de 10 empresas é recusado conforme R11 a R13, sem mudança de frontend.
8. O comportamento de 403 e 404, do aceite, da lotação, do Nero e do despacho fica igual ao de hoje.
9. Implantação local sem falhas. A produção só com a autorização do Pedro.

## 9. Desvios da Spec mestra (09/12/2026, Spec 02)

- **E1.** Função `app_account_ids_required()`. Estende ao modo por contratação a regra D6, que proíbe devolver lista vazia em silêncio (desvio da 00 sobre `app_company_ids()`).
  - As funções `_or_empty` da 01 ficam só onde a policy tem OR. Nesta Spec, isso é só o INSERT de eventos.
  - **Motivo:** sem contratação no contexto, uma leitura vazia em silêncio faria, por exemplo, o despacho cancelar convites válidos sem nenhum sinal.
- **E2.** A origem de `accountIds` ganha (g) e redefine (e) (R9).
  - Corrige a seção 10 da Spec 01: lá está escrito que "a R4e sai da allowlist", mas com a varredura no `system` a contratação continua necessária no processamento, agora com origem na linha da varredura.
  - `email-dispatch.service.ts` entra na allowlist da T-L8.
- **E3.** Das exceções da mestra para a 02, a 4 (idempotência) e a 5 (eventos com empresa nula) não precisam de mecanismo próprio. A 6 (consentimentos do WhatsApp) vira contrato para a 07a e a 07b. Entra o ramo do titular no INSERT de eventos (M1), que não estava na lista.

**Texto para a seção 7 da mestra** (a sessão principal aplica, com a aprovação do Pedro): "09/12/2026, Spec 02: desvios E1 a E3 da seção 9 da Spec 02. Resumo: função `app_account_ids_required()` (sem contratação no contexto, erro) nas tabelas por contratação; origem R4g e R4e redefinida (corrige a seção 10 da 01); exceções 4 e 5 sem mecanismo, 6 como contrato para a 07a/07b."

## 10. Contratos para as próximas Specs

- **07a e 07b (`revokeNero`, `users.service.ts:446-452`):** o titular, pela web ou pelo Nero, e só no contexto da contratação, revoga associações e grava consentimento `REVOKED` em links do WhatsApp de **outro** usuário. Também cancela pedidos, desafios e saídas desse usuário na empresa. As Specs de WhatsApp precisam:
  - de um ramo por contratação nas tabelas tocadas;
  - ou de mover esse trecho para um mecanismo próprio.

  O teste de remoção de membro (web e Nero) é a regressão obrigatória.
- **09a (`users`):** `acceptNew` usa `onConflictDoNothing` em `users` (`:293`). Sob RLS, o conflito com um usuário invisível continua resultando em `LOGIN_REQUIRED`, que é a intenção atual. A existência do e-mail já é revelada pela prévia (`nextStep`), então não há vazamento novo.
- **06 (e-mail):** quando o claim for para o `system`, as leituras do convite da R8 podem ir junto, e a origem R4g sai da allowlist.
- **01:** a correção da seção 10 (E2).

## 11. Riscos específicos

- **Código da 01 com a 0087 aplicada:** a expiração e o despacho de convites falham com `42501`. Mitigação: janela com `api` e `worker` parados (7.2).
- **Mensagem de convite sem `company_id`:** impossível no banco, pelo CHECK `email_messages_account_purpose_chk` (`schema.ts:94`); o passo 1 da R8 fica só como defesa, e a primeira consulta informativa da seção 7 dá sempre 0 (conferido ao escrever o Plan).
- **Nero com quem não é titular:** a permissão `ACCOUNT_OWNER` precisa ser checada antes do ensaio da ferramenta. Se não for, o resultado é um `42501` visível, não um vazamento. Conferido ao escrever o Plan: `assertPolicy` roda antes de `handler.execute` em `assistant/actions/action.service.ts:91`; risco resolvido.
- **Ida extra ao pool no despacho:** o pool `app` precisa de pelo menos 2 conexões, como já previsto na 01.
- **Divergência de ambiente na DEFINER:** mitigada pela R2 e pela T-C3.

## 12. Fora do escopo

- Policies de `users` (09a) e das tabelas do WhatsApp (07a e 07b).
- Mover o claim do despacho de e-mail para o `system` (06).
- Limitar a seleção de empresas na tela de convite (Q1, opção c).
- Expirar automaticamente, ou reduzir, convites pendentes com mais de 10 empresas.
