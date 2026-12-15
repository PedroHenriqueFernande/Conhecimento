# GestãoNF — Permissões de Usuário — Plano de Implementação

> **Para agentes:** executar com `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans`, tarefa a tarefa. Os passos usam checkbox (`- [ ]`). Ciclo por etapa: o Implementador entrega e o Revisor confere conformidade e qualidade numa passagem só. A etapa só avança com ✅ Aprovado.

**Objetivo:** substituir os papéis fixos (OWNER/ADMIN/MANAGER/COLLABORATOR) por permissões por contratação. São 45 chaves em 10 tópicos, o titular tem acesso total por cálculo, e a gestão fica num modal com o diálogo "Permissões de usuário". Inclui ainda a visão multiempresa do CRM (Etapa B).

**Arquitetura:**
- Um pacote TypeScript puro (`@gestaonf/permissions`) é a fonte única do catálogo, das dependências e das funções `closure`/`validate`/`dependents`, e é consumido pelo banco, pelo backend e pelo frontend.
- O backend resolve, a cada requisição, o `Actor` (vínculo ativo, titularidade e permissões de `account_members`) com uma única consulta. Ela é usada pelos guards (permissão base declarada por decorator em toda rota) e pelos serviços de domínio (regras que dependem do dado).
- Fitness tests impedem rota, ferramenta ou chave sem cobertura.

**Stack:**
- Backend: NestJS 12 + Fastify 5 e Zod 4.
- Banco: Drizzle ORM 0.45 / drizzle-kit 0.31 e PostgreSQL.
- Testes: vitest 5 (integração com banco real) e Playwright (e2e).
- Frontend: React 19, Vite 8, TanStack Query 5 e React Router.
- TypeScript 6.0.3 (backend e frontend).

**Spec:** [[GestãoNF - Permissões de Usuário - Spec]]. Aprovada por Pedro em 16/11/2026, é a fonte única e prevalece sobre este plano em caso de divergência. A divergência deve ser reportada como *Planejamento*.

---

## Regras de execução

- **Sem commits.** Toda tarefa termina em "Verificar e deixar no working tree". Nada de `git commit`, `git push` ou `git stash`.
- Raiz do repositório: `C:\Users\pedro\Documents\GitHub\GestaoNF`. Todos os comandos rodam a partir dela.
- **Pré-requisito dos testes de backend:** `npm run infra:up`. Os testes criam bancos isolados a partir de `DATABASE_URL` (ou `CRM_TEST_DATABASE_URL`) do `.env` da raiz.
- **Comandos:**

  | Para | Comando |
  |---|---|
  | Pacote: todos os testes | `npm run test -w packages/permissions` |
  | Pacote: um arquivo | `npm run test -w packages/permissions -- tests/graph.test.ts` |
  | Backend: suíte completa | `npm run backend:test` |
  | Backend: uma suíte | `npm run test -w @gestaonf/api -- tests/<arquivo>.test.ts` |
  | Backend: um caso | `npm run test -w @gestaonf/api -- tests/<arquivo>.test.ts -t "<nome do caso>"` |
  | Typecheck | `npm run typecheck` (todos os workspaces), `npm run backend:typecheck`, `npm run frontend:typecheck`, `npm run db:typecheck` |
  | Gerar migração | `npm run db:generate -w backend/database -- --name <nome>` (o `--` é obrigatório para o `--name` chegar ao drizzle-kit) |
  | Conferir snapshot | `npm run db:check` |
  | Aplicar no banco local | `npm run db:migrate` |
  | e2e (a partir da Etapa 10) | `npm run frontend:test:e2e`; uma suíte: `npm run test:e2e -w frontend -- e2e/<arquivo>.spec.ts` |
  | Imagens | `docker compose build api worker web` |

- **Nome do workspace do backend.** Onde uma tarefa escreve `npm run test -w backend -- …`, rode `npm run test -w @gestaonf/api -- …`. O `-w backend` também casa com `backend/database`. Rode o vitest no PowerShell: no Git Bash ele falha com "failed to find the current suite".
- O frontend **não tem runner de testes unitários**. A lógica pura do editor (cascatas e estados dos tópicos) fica no pacote e é testada com vitest. A interface é testada com Playwright.
- **e2e:** de 1 a 9, as etapas rodam só os testes de backend e de pacote e o typecheck. Os e2e voltam a ser exigidos a partir da Etapa 10. Antes disso, usuários convidados ficam sem permissões no backend, conforme D5.
- **Padrão de teste de integração:** `backend/tests/users.test.ts` (banco isolado `gestaonf_<x>_test_<12hex>`, `readMigrationFiles`, `TestDatabaseModule` `@Global`, JWT com `SignJWT` issuer `gestaonf`/audience `gestaonf-api`, `app.inject`, `TRUNCATE ... CASCADE` no `beforeEach`).
- **Imports do backend** usam a extensão `.js`, e os do pacote também (relativos com `.js`), para funcionar em NodeNext, Bundler (Vite) e tsx.
- **Falha inesperada:** se um teste existente falhar por motivo que não esteja listado na tarefa, não ajuste a asserção. Pare e reporte. A classificação é *Implementação* se o código diverge do plano, ou *Planejamento* se o plano não previu o caso.

---

## Visão das etapas

| Etapa | Conteúdo | Spec | Critérios |
|---|---|---|---|
| 1. Fundação de dados | Pacote `@gestaonf/permissions`, workspace, Dockerfiles, schema, migração de expansão com backfill, fitness 4 | D9, D11, 4, 5, 6.1–6.3, 7.5(4), 11 (novo pacote) | 13 (migração), 15 (fitness 4) |
| 2. Fiscalização das rotas | 2.1 `Actor` e exceções · 2.2 decorators · 2.3 resolvedor · 2.4 `featureModules` e fitness 1 (falhando) · 2.5 Clientes, Serviços e Relatórios · 2.6 Vendas, visão consolidada, Financeiro e Arquivos · 2.7 CRM (leads, reuniões, propostas) · 2.8 Fiscal, NFS-e, certificado, Empresa/logo, E-mails, Suporte e WhatsApp · 2.9 `grantLegacyMembers` nas fixtures existentes · 2.10 `CompanyGuard` com `Actor` e política (falha fechada) · 2.11 `CompanyScopeGuard` por permissão · 2.12 fitness 2 (zero permissão) e suíte completa | D8, D10, 4 (colunas "Cobre"), 4.13, 7.1, 7.4, 7.5(1, 2) | 2 (rotas de módulo), 4 (`GET /customers`), 11 (API), 15, 16 (API), 26 (rotas `/emails`) |
| 3. Empresa e `/companies` | Permissões efetivas em `GET /companies` e `/companies/current`; `company.edit` no lugar de `company-access.ts` | 8.1, 4.10, D19 | 1 (leitura), 16 |
| 4. Clientes, Serviços e Relatórios | `actor` no contexto do Nero; domínio: situação, preço do catálogo, mapa tipo→módulo, `customers.export` | 4.1, 4.2, 4.8, 7.2 | 4, 31 |
| 5. Vendas, Financeiro e Arquivos | Caracterização de `updateWorkOrder` e `/dates`; trava `SALE_LOCKED`; `change_price`; `receivedOn`; `attachments_view`; `FinanceDatesService` | D6, D14, D17, D18, 4.3, 4.4, 7.2 | 7, 8, 9, 24, 29, 34 |
| 6. NFS-e, Fiscal, certificado, workers e e-mails | Chaves de NFS-e, `fiscal.series`/`fiscal.tax`, `company.certificate`, revalidação nos workers, `/emails` só para o titular | D7, D19, 4.3, 4.9–4.11, 7.3 | 10, 26, 35 |
| 7. CRM | Caracterização de "só os meus" e de `assignee`; visibilidade da empresa; `crm.assign`; archive e settings; preço das propostas | D18, 4.5–4.7, 7.2, 10 | 12, 32 |
| 8. Nero e assistente de suporte | remoção de `role` e `nero-policy.ts` (o `actor` entra no contexto na Tarefa 4.1), `permission` nas ferramentas, `nero.use`, `support.assistant`, regras de orientação, fitness 3 | 9, D16, D18 | 3 (Nero), 4 (Nero/suporte), 28, 33 |
| 9. Gestão de usuários | `PUT access`, convites com permissões, aceite com upsert, eventos, fitness 5, remoção das rotas legadas de vínculo | 8.2, D5, D11 | 1, 2, 13 (aceite), 14, 18, 19 |
| 10. Frontend base | `api/client.ts`, `usePermissions`, tabela de telas, menu, `SessionGate`, `/sem-acesso`, 403 → refetch | 8.3, 8.4, 8.6 | 3, 4, 16, 19 |
| 11. Frontend gestão | Modal do usuário e diálogo empilhado com três níveis | D12, 8.5 | 5, 6, 17, 18, 30 |
| 12. Frontend módulos | Menu ⋯, trava, preço, responsável, anexos, Financeiro, Fiscal, Empresa, Relatórios, painel de suporte | D14, D15, D17, D18, 8.4 | 8, 9, 24, 25, 29–35 |
| 13. Ajuda | `permissoes-e-acesso.md` e os onze artigos revisados | D16 | 27, 28 |
| 14. Etapa B: CRM multiempresa | Rotas `/crm/overview/*`, `listConditions`, seletor e visão combinada | D13, 9A | 20–23 |
| Encerramento | E.1 retirada (as rotas legadas saem na Etapa 9) · E.2 runbook e imagens · E.3 rastreabilidade 1→35 e regressão · E.4/E.5 contração em duas fases (entregas posteriores) | 5.3, 6.1–6.4, 11 | todos |

---

## Mapa de arquivos

**Pacote (Etapa 1; `selection.ts` e `screens.ts` nas Etapas 8 e 11)**

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `packages/permissions/package.json` | Criar | Workspace `@gestaonf/permissions` (`exports "." → ./src/index.ts`) |
| `packages/permissions/tsconfig.json` | Criar | NodeNext estrito, sem emissão |
| `packages/permissions/src/catalog.ts` | Criar | Chaves, rótulos PT-BR, dependências diretas, tópicos e áreas, `ROLE_LABELS` |
| `packages/permissions/src/graph.ts` | Criar | `closure`, `dependents`, `validate`, `sortByCatalog` |
| `packages/permissions/src/selection.ts` | Criar (Etapa 11) | Estado e alternância de ação, tópico e "Todos" no editor (puro) |
| `packages/permissions/src/screens.ts` | Criar (Etapa 8) | Tabela única de telas (id, caminho, rótulo, grupo, permissão), compartilhada pelo menu e pelo `navigate` do suporte |
| `packages/permissions/src/reports.ts` | Criar (Etapa 4) | Mapa tipo de relatório → permissão do módulo e chave de exportação, compartilhado com o frontend |
| `packages/permissions/src/index.ts` | Criar | Reexporta a API pública |
| `packages/permissions/tests/*.test.ts` | Criar | `catalog`, `graph`, `selection`, `screens` |

**Raiz, infraestrutura e banco (Etapa 1)**

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `package.json` | Alterar | Workspace `packages/permissions`; scripts `permissions:test` e `permissions:typecheck` |
| `package-lock.json` | Alterar (via `npm install`) | Link do workspace |
| `backend/package.json`, `backend/database/package.json` | Alterar | Dependência `"@gestaonf/permissions": "*"` |
| `frontend/package.json` | Alterar (Etapa 10) | Mesma dependência |
| `backend/Dockerfile`, `frontend/Dockerfile` | Alterar | Copiar `packages/permissions` e incluí-lo no `npm ci` |
| `docs/architecture/permissions-rollout.md` | Criar (E.2) | Runbook da expansão e da contração |
| `backend/database/src/schema.ts` | Alterar | Tabela `accountMembers`; `roleLabel` e `permissions` em `userInvitations`; `CHECK` gerados a partir do pacote |
| `backend/database/drizzle/0041_account_member_permissions.sql` (+ `meta/`) | Criar (gerado e completado à mão) | Expansão e backfill 34/38/45 com eventos |

**Backend: autorização (Etapa 2)**

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/permissions/actor.ts` | Criar | `Actor`, `PermissionPolicy`, `can`, `denialOf`, `assertPolicy`, `requirePermission`, `PermissionDeniedException` (D10), `AccountOwnerRequiredException`; log `permission_denied` |
| `backend/src/permissions/permission.decorators.ts` | Criar | `@RequirePermission`, `@RequireAnyPermission`, `@RequireAllPermissions`, `@AnyMember`, `@AccountOwnerOnly`, `policyOf` (no máximo uma política por rota) |
| `backend/src/permissions/permission-resolver.ts` | Criar | `resolveMemberships`/`resolveActor`, a única consulta de autorização; log `permission_row_missing` |
| `backend/src/auth/access.guard.ts` | Alterar | `CompanyGuard` usa o resolvedor, aplica a política e grava `request.actor`; `RequestContext.actor`; `routeEntry` |
| `backend/src/auth/company-scope.guard.ts` | Alterar | Filtra ou nega por empresa conforme a política |
| `backend/src/app.module.ts` | Alterar | Exporta `featureModules` (usado pelo fitness test) |
| Os 18 controllers sob `CompanyGuard`/`CompanyScopeGuard`: `customers`, `services`, `sales`, `sales-overview`, `finance`, `crm`, `meetings`, `proposals`, `reports`, `fiscal`, `nfse`, `certificate`, `files`, `companies`, `company-logo`, `emails`, `support`, `whatsapp-link` | Alterar | Declaram a permissão base de cada rota |

**Backend: domínio (Etapas 3–9)**

| Arquivos | Ação | Responsabilidade |
|---|---|---|
| `companies/companies.service.ts`, `companies/company-logo.service.ts`; `companies/company-access.ts` | Alterar; excluir `company-access.ts` | Leitura com permissões; sem lista de papéis |
| `customers/customers.service.ts`, `services/services.service.ts` | Alterar | Situação e preço do catálogo pelo `Actor` |
| `reports/report-access.ts` (criar); `reports/reports-read.service.ts`, `reports-csv.service.ts`, `reports-pdf.service.ts`, `reports.controller.ts` (alterar) | Criar; alterar | Regra única de ver e exportar (tipo→módulo, `customers.export`), filtros de `options` por módulo; `visibility` por responsável sai na Etapa 7 |
| `sales/sale-price-policy.ts` (criar); `sales/sales.service.ts`, `sales/sales.controller.ts`, `assistant/tools/sale-operations.ts`, `assistant/tools/sales-tools.ts`, `crm/proposals.service.ts`, `crm/proposals.controller.ts` (alterar) | Criar; alterar | Trava (`assertDraft`), preço (`requireItemPrice`/`takeKeptItem`, com a chave da área e `discountKind`, compartilhados com as propostas na Tarefa 7.5), `receivedOn`, anexos (`presentSale`), `sales.edit` no domínio, `Actor` nos fluxos de escrita e na conversão de proposta |
| `finance/finance-dates.service.ts`, `finance/finance.controller.ts` | Alterar | `finance.edit_dates`; escreve só as datas; log `sale_dates_changed` |
| `files/files.service.ts` | Alterar | Remove `manager`; anexos por permissão |
| `fiscal/nfse-requester.ts` (criar); `fiscal/fiscal.service.ts`, `certificate.service.ts`, `nfse-preview.service.ts` (remove `manager`), `nfse-issuance.service.ts`, `nfse-document-actions.service.ts`, `nfse-readiness.service.ts`, `nfse-processor.service.ts`, `nfse-event-processor.service.ts` (alterar) | Criar; alterar | Chaves fiscais e de NFS-e revalidadas pelo resolvedor; workers por `assertRequesterAllowed` |
| `emails/emails.service.ts`, `emails/email-dispatch.service.ts` | Alterar | Titular; dispatch revalida a titularidade |
| `crm/crm-policy.service.ts` (`CrmAccess.actor`, escopos da empresa, `assignee(a, id, db, current?)`), `leads.service.ts`, `opportunities.service.ts`, `meetings.service.ts`, `proposals.service.ts`, `proposal-read.service.ts`, `reports/reports-read.service.ts` (visibilidade `COMPANY`) | Alterar | Remove escopo por responsável e `editContact`; responsável por `crm.assign`; archive e settings por chave; preço das propostas |
| `assistant/execution-context.ts`, `tools/types.ts`, `tools/registry.ts`, `tools/*.ts`, `actions/action.service.ts`, `actions/error-translator.ts`, `nilo.service.ts`, `prompt.ts`; `assistant/nero-policy.ts` | Alterar; excluir `nero-policy.ts` | `actor` e `permission` por ferramenta (`available` só em `trocar_empresa`); revalidação em `runOperations`; negação traduzida para `NOT_ALLOWED_GUIDANCE`; texto de sem acesso ao Nero; regra de orientação |
| `whatsapp/whatsapp-link.service.ts` | Alterar | Elegibilidade por `nero.use` (`eligibleCompanies`, único ponto) e `hasLinkedCompanies` |
| `support/support-conversations.service.ts` (`SupportContext.actor`, Etapa 4), `support/support.controller.ts`, `support-actions.service.ts` (`ACTION_PERMISSIONS`), `support-chat.service.ts`, `support-instructions.ts`, `support-blocks.ts` (destinos → `SCREENS`), `support-errors.ts`, `tools/tool-types.ts`, `tools/tool-registry.ts`, `tools/*.tool.ts` | Alterar | `support.assistant`, ferramentas filtradas (`forContext` só em `abrir_tela`), `abrir_tela` e atalho do artigo pela tabela de telas, confirmação revalidada, regra de orientação |
| `users/users.service.ts`, `users/users.schemas.ts`, `users/users.controller.ts` | Alterar | `requireOwner` (403 para membro, 404 para estranho), `PUT access`, `PATCH invitation access` (`reissueInTx`), convite e aceite com permissões, `requireValidPermissions`/`accessChanges`, ordem de travas `account_members` → `company_users`, eventos; remoção de `PATCH users/:id/companies` e `PATCH user-invitations/:id/companies`, com `membershipSelectionSchema` e `invitationCompaniesSchema` |
| `crm/crm-overview.controller.ts` (Etapa 14), `crm/crm.module.ts`, `crm/crm-query.ts` (`inCompanies`, `companyZone`), `crm/crm.schemas.ts`/`meeting.schemas.ts`/`proposal.schemas.ts` (schemas de overview), `auth/company-scope.guard.ts` (`scopeQueryFields`, evento por área) | Criar; alterar | Rotas `/crm/overview/*` e regra única `listConditions` |
| `support/help/permissoes-e-acesso.md`; os onze artigos (`agenda`, `cancelar-substituir-nfse`, `certificado-digital`, `crm`, `emitir-nfse`, `empresa`, `nero-whatsapp`, `relatorios`, `series-nfse`, `tributacao`, `usuarios`) | Criar; alterar | D16 |

**Backend: testes**

| Arquivo | Etapa | Conteúdo |
|---|---|---|
| `tests/permission-fixtures.ts` | 1–2 | Conjuntos legados congelados, `grantMember`, `grantLegacyMembers` |
| `tests/permissions-migration.test.ts` | 1 | Estrutura, backfill, fitness 4 |
| `tests/permission-core.test.ts` | 2 | `Actor` e decorators |
| `tests/permission-resolver.test.ts` | 2 | Resolvedor |
| `tests/permission-guards.test.ts` | 2 | Guards |
| `tests/permission-fitness.test.ts` | 2 (1 e 2), 8 (3), 9 (5) | Fitness tests |
| `tests/company-logo.test.ts` (alterar; já monta `CompaniesModule`) | 3 | Permissões efetivas em `/companies` e `company.edit` |
| `tests/catalog-permissions.test.ts` | 4 | Clientes e serviços |
| `tests/reports-permissions.test.ts` | 4 | — |
| `tests/sales-permissions.test.ts` | 5 | — |
| `tests/finance-dates.test.ts` | 5 | — |
| `tests/fiscal-permissions.test.ts` | 6 | Fiscal, certificado, NFS-e por chave e revalidação do solicitante nos workers |
| `tests/crm-permissions.test.ts` | 7 | Caracterização, visibilidade da empresa, `crm.assign`, archive por chave; casos de reunião em `tests/crm-meetings.test.ts` |
| `tests/assistant-permissions.test.ts` | 8 | Tabela de ferramentas do Nero, catálogo filtrado, revalidação ao propor, `criar_venda` com preço diferente, orientação do prompt |
| `tests/support-permissions.test.ts` | 8 | `support.assistant`, ferramentas filtradas, `abrir_tela`, `report-pdf` com `customers`, atalho do artigo, confirmação revalidada, instruções |
| `tests/help-articles.test.ts` | 13 | Artigo `permissoes-e-acesso` e nenhum papel como condição de acesso nos artigos |
| `tests/crm-overview.test.ts` | 14 | Caracterização de período e fuso, visão combinada (all/ids, 403, 400, Cache-Control), paridade das quatro listas e EXPLAIN sob demanda (`CRM_EXPLAIN=1`) |
| Existentes: `company-logo`, `crm-leads`, `crm-meetings`, `crm-proposals`, `emails`, `files`, `nfse-fixtures.ts`, `nfse-lifecycle`, `sales-overview`, `users`, `nero-company-links` | 2+ | Fixtures e novas regras |

**Frontend (Etapas 10–14)**

| Arquivos | Ação | Responsabilidade |
|---|---|---|
| `src/api/client.ts` | Alterar | Tipos `Company`/`ManagedMember`/`ManagedInvitation` com permissões; `ApiError.code`; `updateMemberAccess` (`PUT`) e `updateInvitationAccess` (`PATCH`); remoção de `changeMemberCompanies`/`changeInvitationCompanies` |
| `src/features/permissions/usePermissions.ts`, `screens.ts`, `NoAccessPage.tsx` | Criar | `permissionView`/`usePermissions` (`can`, `canInAll`, `accountOwner`, `viewer`) e `storedCompanyId`; ícones, grupos, `QUICK_ACTIONS`, `menuEntries`, `landingPath`, `screenForPath` sobre `SCREENS`; `/sem-acesso` |
| `src/main.tsx`, `src/components/WorkspaceLayout.tsx`, `src/components/company-scope.ts`, `src/utils/format.ts` | Alterar | Rotas, `SessionGate`, coringa, 403 → `invalidateQueries(['companies'])` no `QueryCache`/`MutationCache`, menu (Empresa em Cadastros), guarda de tela ao trocar de empresa, escopo por área, rótulos |
| `src/features/crm/CompanyField.tsx` | Criar | Campo "Empresa" e opções de criação na visão combinada (Etapa 14) |
| `src/features/users/UsersPage.tsx`; `UserAccessModal.tsx`, `PermissionsDialog.tsx`, `permissions-dialog.css` | Alterar; criar | Lista (titular por `accountOwner`, rótulo por linha); modal do usuário (rascunho, classificação, "Salvar" único, descarte, erros 409/422); diálogo empilhado (`<dialog>`, cópia, três níveis sobre `selection.ts`) |
| `src/features/sales/sale-permissions.ts`, `SaleActionsMenu.tsx`, `SaleDeleteDialog.tsx`; `SalesPage.tsx`, `SaleDetailPanel.tsx`, `SaleEditor.tsx`, `sales.css`; `src/components/useDropdown.ts` (`openAt`) | Criar; alterar | Regra única `saleActions`; menu ⋯ (APG); exclusão com motivo; trava (sem edição rápida da OS); preço somente leitura (`referencePrice`); anexos; baixa na criação; selo "Excluída" |
| `features/finance/*`, `fiscal/*` (`NfsePermissions` no lugar de `canManage`), `companies/CompanyPage.tsx`, `components/CompanyPicker.tsx`, `crm/*`, `customers/CustomersPage.tsx`, `services/ServicesPage.tsx`/`ServiceForm.tsx`, `reports/ReportsPage.tsx`/`report-definitions.ts`, `support/SupportPanel.tsx`/`SupportHelp.tsx`/`QuickActions.tsx`/`ReportPdfForm.tsx`, `files/SaleAttachments.tsx` | Alterar | Botões e campos por permissão (`NiloPage.tsx` não muda: Tarefa 12.11) |
| `e2e/companies.ts` (fixtures `ownerCompany`/`memberCompany`), `e2e/permissions-navigation.spec.ts`, `permissions-editor.spec.ts`, `sale-actions-menu.spec.ts`, `module-permissions.spec.ts`, `crm-overview.spec.ts`; `users.spec.ts`, `sales-overview.spec.ts`, `company-logo.spec.ts`, `proposals.spec.ts`, `proposal-sale-review.spec.ts`, `sale-attachments.spec.ts` | Criar; alterar | e2e; mocks de `/companies` com permissões |

---

## Etapa 1 — Fundação de dados

**Cobre:** Spec D9, D11, 4 (catálogo inteiro), 5.1–5.4, 6.1–6.3, 7.5 item 4 e 11 (risco "novo pacote no build").
**Critérios:** 13 (parte da migração; o aceite fica na Etapa 9) e 15 (fitness 4).
**Ao final:** o código da aplicação não muda de comportamento, a tabela nova existe e está preenchida, e o pacote está testado.

### Tarefa 1.1: Workspace do pacote e catálogo

**Arquivos:**
- Criar: `packages/permissions/package.json`, `packages/permissions/tsconfig.json`, `packages/permissions/src/catalog.ts`, `packages/permissions/src/index.ts`
- Teste: `packages/permissions/tests/catalog.test.ts`
- Alterar: `package.json` (raiz)

- [x] **Passo 1: registrar o workspace**

`packages/permissions/package.json`:
```json
{
  "name": "@gestaonf/permissions",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": { "typecheck": "tsc --noEmit", "test": "vitest run" },
  "devDependencies": { "typescript": "6.0.3", "vitest": "5.0.3" }
}
```

`packages/permissions/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022", "module": "NodeNext", "moduleResolution": "NodeNext",
    "strict": true, "noEmit": true, "skipLibCheck": true, "isolatedModules": true,
    "noUnusedLocals": true, "noUnusedParameters": true, "types": []
  },
  "include": ["src/**/*.ts", "tests/**/*.ts"]
}
```

Na raiz, em `package.json`:
- `"workspaces"` passa a ser `["frontend", "backend", "backend/database", "packages/permissions"]`;
- acrescentar em `scripts`:
  ```json
  "permissions:test": "npm run test -w packages/permissions",
  "permissions:typecheck": "npm run typecheck -w packages/permissions",
  ```

Rodar `npm install`. Esperado: termina sem erro e `package-lock.json` passa a listar `packages/permissions`.

- [x] **Passo 2: escrever o teste que falha**

`packages/permissions/tests/catalog.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { ALL_PERMISSIONS, PERMISSIONS, PERMISSION_TOPICS, ROLE_LABELS, isPermissionKey, topicKeys } from '../src/index.js';

describe('catálogo', () => {
  it('tem 45 chaves únicas', () => {
    expect(ALL_PERMISSIONS).toHaveLength(45);
    expect(new Set(ALL_PERMISSIONS).size).toBe(45);
  });
  it('tem 10 tópicos na ordem do editor, com as contagens da Spec 4.13', () => {
    expect(PERMISSION_TOPICS.map(t => [t.label, topicKeys(t.id).length])).toEqual([
      ['Vendas', 9], ['Financeiro', 4], ['CRM', 13], ['Relatórios', 2], ['Clientes', 5],
      ['Serviços', 5], ['Empresa', 3], ['Fiscal', 2], ['Nero', 1], ['Assistente de suporte', 1],
    ]);
  });
  it('o tópico CRM tem três áreas; os demais, uma', () => {
    const crm = PERMISSION_TOPICS.find(t => t.id === 'crm')!;
    expect(crm.areas.map(a => [a.label, a.keys.length])).toEqual([['Leads e oportunidades', 5], ['Agenda', 3], ['Propostas', 5]]);
    for (const topic of PERMISSION_TOPICS.filter(t => t.id !== 'crm')) expect(topic.areas).toHaveLength(1);
  });
  it('cada chave aparece em exatamente uma área, e a ordem das áreas é a ordem do catálogo', () => {
    expect(PERMISSION_TOPICS.flatMap(t => t.areas.flatMap(a => a.keys))).toEqual([...ALL_PERMISSIONS]);
  });
  it('toda dependência aponta para uma chave existente e diferente', () => {
    for (const key of ALL_PERMISSIONS) for (const req of PERMISSIONS[key].requires) {
      expect(isPermissionKey(req)).toBe(true);
      expect(req).not.toBe(key);
    }
  });
  it('rótulos do Financeiro (critério 30) e descrição de "Alterar data e vencimento"', () => {
    expect(topicKeys('finance').map(k => PERMISSIONS[k].label)).toEqual(['Acessar Financeiro', 'Dar baixa', 'Cancelar baixa', 'Alterar data e vencimento']);
    expect(PERMISSIONS['finance.edit_dates'].description).toBe("Vale só na tela do Financeiro. No Portal, alterar a venda exige 'Editar venda'.");
  });
  it('rótulos de classificação', () => {
    expect(ROLE_LABELS).toEqual(['OWNER', 'MANAGER', 'COLLABORATOR']);
    expect(isPermissionKey('sales.fly')).toBe(false);
  });
});
```

- [x] **Passo 3: rodar e ver falhar**

Rodar `npm run test -w packages/permissions -- tests/catalog.test.ts`. Esperado: FAIL, "Failed to load url ../src/index.js" (ou equivalente).

- [x] **Passo 4: implementar**

`packages/permissions/src/catalog.ts`:
```ts
export const PERMISSION_KEYS = [
  'sales.access', 'sales.create', 'sales.edit', 'sales.delete', 'sales.change_price', 'sales.nfse_issue', 'sales.nfse_cancel', 'sales.nfse_edit', 'sales.attachments_view',
  'finance.access', 'finance.receive', 'finance.reverse', 'finance.edit_dates',
  'crm.access', 'crm.create', 'crm.edit', 'crm.archive', 'crm.assign',
  'agenda.access', 'agenda.manage', 'agenda.settings',
  'proposals.access', 'proposals.manage', 'proposals.change_price', 'proposals.convert', 'proposals.settings',
  'reports.access', 'reports.export',
  'customers.access', 'customers.create', 'customers.edit', 'customers.deactivate', 'customers.export',
  'services.access', 'services.create', 'services.edit', 'services.edit_price', 'services.deactivate',
  'company.access', 'company.edit', 'company.certificate',
  'fiscal.series', 'fiscal.tax',
  'nero.use',
  'support.assistant',
] as const;
export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export const ALL_PERMISSIONS: readonly PermissionKey[] = PERMISSION_KEYS;

export const ROLE_LABELS = ['OWNER', 'MANAGER', 'COLLABORATOR'] as const;
export type RoleLabel = (typeof ROLE_LABELS)[number];

export type PermissionDefinition = Readonly<{ label: string; requires: readonly PermissionKey[]; description?: string }>;

export const PERMISSIONS: Readonly<Record<PermissionKey, PermissionDefinition>> = {
  'sales.access': { label: 'Acessar Vendas', requires: [] },
  'sales.create': { label: 'Criar vendas', requires: ['sales.access', 'customers.access', 'services.access'] },
  'sales.edit': { label: 'Editar venda', requires: ['sales.create'] },
  'sales.delete': { label: 'Excluir venda', requires: ['sales.access'] },
  'sales.change_price': { label: 'Alterar preço e desconto na venda', requires: ['sales.create'] },
  'sales.nfse_issue': { label: 'Emitir NFS-e', requires: ['sales.access'] },
  'sales.nfse_cancel': { label: 'Cancelar NFS-e', requires: ['sales.access'] },
  'sales.nfse_edit': { label: 'Corrigir NFS-e (substituição)', requires: ['sales.edit'] },
  'sales.attachments_view': { label: 'Ver anexos das vendas', requires: ['sales.access'] },
  'finance.access': { label: 'Acessar Financeiro', requires: [] },
  'finance.receive': { label: 'Dar baixa', requires: ['finance.access'] },
  'finance.reverse': { label: 'Cancelar baixa', requires: ['finance.access'] },
  'finance.edit_dates': { label: 'Alterar data e vencimento', requires: ['finance.access'], description: "Vale só na tela do Financeiro. No Portal, alterar a venda exige 'Editar venda'." },
  'crm.access': { label: 'Acessar Leads e oportunidades', requires: [] },
  'crm.create': { label: 'Cadastrar leads', requires: ['crm.access'] },
  'crm.edit': { label: 'Alterar leads e negociações', requires: ['crm.access'] },
  'crm.archive': { label: 'Arquivar e restaurar', requires: ['crm.access'] },
  'crm.assign': { label: 'Alterar responsável', requires: ['crm.access'] },
  'agenda.access': { label: 'Acessar Agenda', requires: ['crm.access'] },
  'agenda.manage': { label: 'Gerenciar reuniões', requires: ['agenda.access'] },
  'agenda.settings': { label: 'Configurar Agenda', requires: ['agenda.access'] },
  'proposals.access': { label: 'Acessar Propostas', requires: ['crm.access', 'customers.access', 'services.access'] },
  'proposals.manage': { label: 'Gerenciar propostas', requires: ['proposals.access'] },
  'proposals.change_price': { label: 'Alterar preço e desconto em propostas', requires: ['proposals.manage'] },
  'proposals.convert': { label: 'Converter proposta em venda', requires: ['proposals.access', 'sales.create'] },
  'proposals.settings': { label: 'Configurar Propostas', requires: ['proposals.access'] },
  'reports.access': { label: 'Acessar Relatórios', requires: [] },
  'reports.export': { label: 'Exportar relatórios', requires: ['reports.access'] },
  'customers.access': { label: 'Acessar Clientes', requires: [] },
  'customers.create': { label: 'Cadastrar clientes', requires: ['customers.access'] },
  'customers.edit': { label: 'Alterar clientes', requires: ['customers.access'] },
  'customers.deactivate': { label: 'Desativar clientes', requires: ['customers.access'] },
  'customers.export': { label: 'Exportar clientes', requires: ['customers.access', 'reports.access'] },
  'services.access': { label: 'Acessar Serviços', requires: [] },
  'services.create': { label: 'Cadastrar serviços', requires: ['services.access'] },
  'services.edit': { label: 'Alterar serviços', requires: ['services.access'] },
  'services.edit_price': { label: 'Alterar preço do catálogo', requires: ['services.edit'] },
  'services.deactivate': { label: 'Desativar serviços', requires: ['services.access'] },
  'company.access': { label: 'Acessar cadastro da empresa', requires: [] },
  'company.edit': { label: 'Alterar dados da empresa', requires: ['company.access'] },
  'company.certificate': { label: 'Certificado digital A1', requires: ['company.access'] },
  'fiscal.series': { label: 'Séries e numeração', requires: [] },
  'fiscal.tax': { label: 'Controle de tributação', requires: [] },
  'nero.use': { label: 'Usar o Nero (WhatsApp)', requires: [] },
  'support.assistant': { label: 'Usar o assistente com IA', requires: [] },
};

export type PermissionTopicId = 'sales' | 'finance' | 'crm' | 'reports' | 'customers' | 'services' | 'company' | 'fiscal' | 'nero' | 'support';
export type PermissionAreaId = PermissionTopicId | 'agenda' | 'proposals';
export type PermissionArea = Readonly<{ id: PermissionAreaId; label: string; keys: readonly PermissionKey[] }>;
export type PermissionTopic = Readonly<{ id: PermissionTopicId; label: string; areas: readonly PermissionArea[] }>;

const byPrefix = (prefix: string) => PERMISSION_KEYS.filter(key => key.startsWith(`${prefix}.`));
const single = (id: PermissionTopicId, label: string): PermissionTopic => ({ id, label, areas: [{ id, label, keys: byPrefix(id) }] });

/** Ordem do editor (Spec 4). Só o CRM tem várias áreas. */
export const PERMISSION_TOPICS: readonly PermissionTopic[] = [
  single('sales', 'Vendas'),
  single('finance', 'Financeiro'),
  { id: 'crm', label: 'CRM', areas: [
    { id: 'crm', label: 'Leads e oportunidades', keys: byPrefix('crm') },
    { id: 'agenda', label: 'Agenda', keys: byPrefix('agenda') },
    { id: 'proposals', label: 'Propostas', keys: byPrefix('proposals') },
  ] },
  single('reports', 'Relatórios'),
  single('customers', 'Clientes'),
  single('services', 'Serviços'),
  single('company', 'Empresa'),
  single('fiscal', 'Fiscal'),
  single('nero', 'Nero'),
  single('support', 'Assistente de suporte'),
];

const KEY_SET: ReadonlySet<string> = new Set(PERMISSION_KEYS);
export const isPermissionKey = (value: unknown): value is PermissionKey => typeof value === 'string' && KEY_SET.has(value);
export const topicKeys = (id: PermissionTopicId): readonly PermissionKey[] =>
  PERMISSION_TOPICS.find(topic => topic.id === id)!.areas.flatMap(area => area.keys);
```

`packages/permissions/src/index.ts`:
```ts
export { ALL_PERMISSIONS, PERMISSIONS, PERMISSION_KEYS, PERMISSION_TOPICS, ROLE_LABELS, isPermissionKey, topicKeys } from './catalog.js';
export type { PermissionArea, PermissionAreaId, PermissionDefinition, PermissionKey, PermissionTopic, PermissionTopicId, RoleLabel } from './catalog.js';
```

- [x] **Passo 5: rodar e ver passar**

Rodar:
- `npm run test -w packages/permissions -- tests/catalog.test.ts`. Esperado: PASS (7 testes).
- `npm run permissions:typecheck`. Esperado: sem erros.

- [x] **Passo 6: verificar e deixar no working tree.**

### Tarefa 1.2: Grafo de dependências (`closure`, `dependents`, `validate`)

**Arquivos:**
- Criar: `packages/permissions/src/graph.ts`
- Alterar: `packages/permissions/src/index.ts`
- Teste: `packages/permissions/tests/graph.test.ts`

- [x] **Passo 1: escrever o teste que falha**

`packages/permissions/tests/graph.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { ALL_PERMISSIONS, PERMISSIONS, closure, dependents, sortByCatalog, validate, type PermissionKey } from '../src/index.js';

const sorted = (keys: Iterable<string>) => [...keys].sort();

describe('closure', () => {
  it('"Criar vendas" traz Acessar Vendas, Clientes e Serviços (critério 5)', () => {
    expect(sorted(closure(['sales.create']))).toEqual(sorted(['sales.create', 'sales.access', 'customers.access', 'services.access']));
  });
  it('"Converter proposta" traz CRM, Propostas e Criar vendas', () => {
    expect(sorted(closure(['proposals.convert']))).toEqual(sorted(['proposals.convert', 'proposals.access', 'crm.access', 'customers.access', 'services.access', 'sales.create', 'sales.access']));
  });
  it('"Alterar data e vencimento" liga Acessar Financeiro (critério 30)', () => {
    expect(closure(['finance.edit_dates']).has('finance.access')).toBe(true);
  });
  it('o grafo é acíclico: nenhuma chave está no fechamento das próprias dependências', () => {
    for (const key of ALL_PERMISSIONS) expect(closure(PERMISSIONS[key].requires).has(key)).toBe(false);
  });
  it('toda ação de área inclui o acesso da área (Spec 4, regra geral)', () => {
    for (const key of ALL_PERMISSIONS) {
      const access = `${key.split('.')[0]}.access` as PermissionKey;
      if (ALL_PERMISSIONS.includes(access)) expect(closure([key]).has(access)).toBe(true);
    }
  });
});

describe('dependents', () => {
  it('desmarcar Acessar Clientes leva Criar vendas e Acessar Propostas (critério 5)', () => {
    const removed = dependents(['customers.access']);
    for (const key of ['sales.create', 'sales.edit', 'sales.nfse_edit', 'proposals.access', 'proposals.convert', 'customers.export'] as const) expect(removed.has(key)).toBe(true);
    expect(removed.has('customers.access')).toBe(false);
    expect(removed.has('sales.access')).toBe(false);
  });
  it('é o inverso do fechamento', () => {
    for (const key of ALL_PERMISSIONS) for (const dep of dependents([key])) expect(closure([dep]).has(key)).toBe(true);
  });
});

describe('validate', () => {
  it('aceita conjunto fechado, remove repetição e devolve na ordem do catálogo', () => {
    expect(validate(['services.access', 'sales.create', 'customers.access', 'sales.access', 'sales.create'])).toEqual({ ok: true, permissions: ['sales.access', 'sales.create', 'customers.access', 'services.access'] });
    expect(validate([])).toEqual({ ok: true, permissions: [] });
  });
  it('recusa chave desconhecida', () => {
    expect(validate(['sales.access', 'sales.fly', 'sales.fly'])).toEqual({ ok: false, code: 'UNKNOWN_PERMISSION', unknown: ['sales.fly'] });
  });
  it('lista cada dependência faltante sem completar em silêncio', () => {
    expect(validate(['sales.create'])).toEqual({ ok: false, code: 'PERMISSION_DEPENDENCY_MISSING', missing: [
      { permission: 'sales.create', requires: 'sales.access' },
      { permission: 'sales.create', requires: 'customers.access' },
      { permission: 'sales.create', requires: 'services.access' },
    ] });
  });
  it('o catálogo inteiro é válido', () => {
    expect(validate([...ALL_PERMISSIONS])).toEqual({ ok: true, permissions: [...ALL_PERMISSIONS] });
    expect(sortByCatalog(new Set(ALL_PERMISSIONS))).toEqual([...ALL_PERMISSIONS]);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w packages/permissions -- tests/graph.test.ts`. Esperado: FAIL, "closure is not a function" (exportação ausente).

- [x] **Passo 3: implementar**

`packages/permissions/src/graph.ts`:
```ts
import { PERMISSIONS, PERMISSION_KEYS, isPermissionKey, type PermissionKey } from './catalog.js';

const REQUIRED_BY: ReadonlyMap<PermissionKey, readonly PermissionKey[]> = (() => {
  const map = new Map<PermissionKey, PermissionKey[]>();
  for (const key of PERMISSION_KEYS) for (const req of PERMISSIONS[key].requires) map.set(req, [...(map.get(req) ?? []), key]);
  return map;
})();

/** As chaves informadas mais todas as dependências, transitivamente. */
export function closure(keys: Iterable<PermissionKey>): Set<PermissionKey> {
  const result = new Set<PermissionKey>();
  const stack = [...keys];
  while (stack.length) {
    const key = stack.pop()!;
    if (result.has(key)) continue;
    result.add(key);
    stack.push(...PERMISSIONS[key].requires);
  }
  return result;
}

/** Chaves que dependem, transitivamente, de alguma das informadas (sem incluir as informadas). */
export function dependents(keys: Iterable<PermissionKey>): Set<PermissionKey> {
  const result = new Set<PermissionKey>();
  const stack = [...keys];
  while (stack.length) {
    for (const dependent of REQUIRED_BY.get(stack.pop()!) ?? []) {
      if (!result.has(dependent)) { result.add(dependent); stack.push(dependent); }
    }
  }
  return result;
}

export function sortByCatalog(keys: Iterable<PermissionKey>): PermissionKey[] {
  const set = new Set(keys);
  return PERMISSION_KEYS.filter(key => set.has(key));
}

export type DependencyGap = Readonly<{ permission: PermissionKey; requires: PermissionKey }>;
export type ValidationResult =
  | { ok: true; permissions: PermissionKey[] }
  | { ok: false; code: 'UNKNOWN_PERMISSION'; unknown: string[] }
  | { ok: false; code: 'PERMISSION_DEPENDENCY_MISSING'; missing: DependencyGap[] };

/** Função única de validação (Spec 5.1): o servidor valida, não completa. */
export function validate(input: readonly string[]): ValidationResult {
  const unknown = [...new Set(input.filter(value => !isPermissionKey(value)))];
  if (unknown.length) return { ok: false, code: 'UNKNOWN_PERMISSION', unknown };
  const permissions = sortByCatalog(input as readonly PermissionKey[]);
  const present = new Set(permissions);
  const missing: DependencyGap[] = [];
  for (const permission of permissions) for (const requires of PERMISSIONS[permission].requires) if (!present.has(requires)) missing.push({ permission, requires });
  return missing.length ? { ok: false, code: 'PERMISSION_DEPENDENCY_MISSING', missing } : { ok: true, permissions };
}
```

Acrescentar em `packages/permissions/src/index.ts`:
```ts
export { closure, dependents, sortByCatalog, validate } from './graph.js';
export type { DependencyGap, ValidationResult } from './graph.js';
```

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run permissions:test`. Esperado: PASS (catalog e graph).
- `npm run permissions:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 1.3: Dependências dos consumidores e Dockerfiles

**Arquivos:**
- Alterar: `backend/package.json`, `backend/database/package.json`, `backend/Dockerfile`, `frontend/Dockerfile`

- [x] **Passo 1: declarar as dependências**

Acrescentar `"@gestaonf/permissions": "*"` em `dependencies`:
- em `backend/package.json`, ao lado de `"@gestaonf/database": "*"`;
- em `backend/database/package.json`.

Rodar `npm install`.

- [x] **Passo 2: conferir o link**

Rodar `npm ls @gestaonf/permissions`. Esperado: `@gestaonf/api` e `@gestaonf/database` listam `@gestaonf/permissions@0.0.0 -> .\packages\permissions`.

- [x] **Passo 3: Dockerfiles**

`backend/Dockerfile` (conteúdo completo):
```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY backend/database/package.json backend/database/package.json
COPY frontend/package.json frontend/package.json
COPY packages/permissions/package.json packages/permissions/package.json
RUN npm ci --workspace backend --workspace backend/database --workspace packages/permissions --include-workspace-root=false
COPY packages/permissions packages/permissions
COPY backend backend
WORKDIR /app/backend
CMD ["sh", "-c", "npm run db:migrate --prefix database && npm run start"]
```

`frontend/Dockerfile` (conteúdo completo):
```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY backend/database/package.json backend/database/package.json
COPY frontend/package.json frontend/package.json
COPY packages/permissions/package.json packages/permissions/package.json
RUN npm ci --workspace frontend --workspace packages/permissions --include-workspace-root=false
COPY packages/permissions packages/permissions
COPY frontend frontend
WORKDIR /app/frontend
EXPOSE 3001
CMD ["npm", "run", "dev"]
```

`compose.yaml` não muda, porque `api`, `worker` e `web` já usam `context: .`. O `.dockerignore` não exclui `packages/`.

- [x] **Passo 4: verificar o build**

Rodar `docker compose build api worker web`. Esperado: as três imagens terminam com sucesso.

Se o Docker não estiver disponível na máquina, registre isso na entrega como pendência de verificação. Não altere nada para contornar.

- [x] **Passo 5: verificar e deixar no working tree.**

Rodar `npm run typecheck`. Esperado: sem erros em nenhum workspace.

### Tarefa 1.4: Schema e migração de expansão (estrutura)

**Arquivos:**
- Criar: `backend/tests/permission-fixtures.ts`, `backend/tests/permissions-migration.test.ts`
- Alterar: `backend/database/src/schema.ts`
- Gerado: `backend/database/drizzle/0041_account_member_permissions.sql`, `backend/database/drizzle/meta/0041_snapshot.json`, `backend/database/drizzle/meta/_journal.json`

- [x] **Passo 1: fixture com os conjuntos legados congelados (Spec 6.1)**

`backend/tests/permission-fixtures.ts`:
```ts
import { PERMISSION_KEYS, type PermissionKey } from '@gestaonf/permissions';

/** Conjunto Colaborador (34), congelado como na migração 0041. Não é modelo de interface. */
export const LEGACY_COLLABORATOR: readonly PermissionKey[] = [
  'sales.access', 'sales.create', 'sales.edit', 'sales.delete', 'sales.change_price', 'sales.attachments_view',
  'finance.access', 'finance.receive', 'finance.reverse', 'finance.edit_dates',
  'crm.access', 'crm.create', 'crm.edit',
  'agenda.access', 'agenda.manage',
  'proposals.access', 'proposals.manage', 'proposals.change_price', 'proposals.convert',
  'reports.access', 'reports.export',
  'customers.access', 'customers.create', 'customers.edit', 'customers.deactivate', 'customers.export',
  'services.access', 'services.create', 'services.edit', 'services.edit_price', 'services.deactivate',
  'company.access', 'nero.use', 'support.assistant',
];
const MANAGER_EXTRA: readonly PermissionKey[] = ['crm.archive', 'crm.assign', 'agenda.settings', 'proposals.settings'];
/** Conjunto Gerente (38) = Colaborador + archive, assign e configurações. */
export const LEGACY_MANAGER: readonly PermissionKey[] = PERMISSION_KEYS.filter(key => LEGACY_COLLABORATOR.includes(key) || MANAGER_EXTRA.includes(key));
```

- [x] **Passo 2: escrever o teste que falha**

`backend/tests/permissions-migration.test.ts`:
```ts
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { ALL_PERMISSIONS, validate } from '@gestaonf/permissions';
import { LEGACY_COLLABORATOR, LEGACY_MANAGER } from './permission-fixtures.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const MIGRATION_TAG = '0041_account_member_permissions';
const databaseName = `gestaonf_permmig_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>;
const u = { titular: randomUUID(), titular2: randomUUID(), col: randomUUID(), man: randomUUID(), adm: randomUUID(), legacyOwner: randomUUID(), mixed: randomUUID(), inactive: randomUUID() };
const accountA = randomUUID(), accountB = randomUUID(), a1 = randomUUID(), a2 = randomUUID(), b1 = randomUUID(), invitation = randomUUID();
const sorted = (keys: readonly string[]) => [...keys].sort();

/** Estado legado, gravado ANTES da 0041. */
async function seedLegacy() {
  await client`INSERT INTO users ${client(Object.entries(u).map(([name, id]) => ({ id, name, email: `${name}-${id}@example.test` })))}`;
  await client`INSERT INTO accounts (id, owner_user_id, name, status, request_key, request_hash) VALUES
    (${accountA}, ${u.titular}, 'Conta A', 'ACTIVE', ${'k-' + accountA}, ${'0'.repeat(64)}),
    (${accountB}, ${u.titular2}, 'Conta B', 'ACTIVE', ${'k-' + accountB}, ${'0'.repeat(64)})`;
  await client`INSERT INTO account_subscriptions (account_id, status, source) VALUES (${accountA}, 'ACTIVE', 'LEGACY_DEV'), (${accountB}, 'ACTIVE', 'LEGACY_DEV')`;
  await client`INSERT INTO companies (id, name, account_id) VALUES (${a1}, 'A1', ${accountA}), (${a2}, 'A2', ${accountA}), (${b1}, 'B1', ${accountB})`;
  await client`INSERT INTO company_users (company_id, user_id, role, status) VALUES
    (${a1}, ${u.titular}, 'OWNER', 'ACTIVE'), (${a2}, ${u.titular}, 'OWNER', 'ACTIVE'),
    (${a1}, ${u.col}, 'COLLABORATOR', 'ACTIVE'), (${a1}, ${u.man}, 'MANAGER', 'ACTIVE'), (${a1}, ${u.adm}, 'ADMIN', 'ACTIVE'),
    (${a2}, ${u.legacyOwner}, 'OWNER', 'ACTIVE'),
    (${a1}, ${u.mixed}, 'COLLABORATOR', 'ACTIVE'), (${a2}, ${u.mixed}, 'MANAGER', 'ACTIVE'),
    (${a1}, ${u.inactive}, 'COLLABORATOR', 'INACTIVE'),
    (${b1}, ${u.titular2}, 'OWNER', 'ACTIVE'), (${b1}, ${u.titular}, 'COLLABORATOR', 'ACTIVE'), (${b1}, ${u.col}, 'ADMIN', 'ACTIVE')`;
  await client`INSERT INTO user_invitations (id, account_id, invited_name, email_normalized, created_by_user_id, token_hash, expires_at)
    VALUES (${invitation}, ${accountA}, 'Convidada', 'convidada@example.test', ${u.titular}, ${'b'.repeat(64)}, now() + interval '1 day')`;
}

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 4, onnotice: () => {} });
  const migrationsFolder = fileURLToPath(new URL('../database/drizzle', import.meta.url));
  const migrations = readMigrationFiles({ migrationsFolder });
  const journal = JSON.parse(readFileSync(`${migrationsFolder}/meta/_journal.json`, 'utf8')) as { entries: { tag: string }[] };
  const index = journal.entries.findIndex(entry => entry.tag === MIGRATION_TAG);
  if (index < 0) throw new Error(`Migração ${MIGRATION_TAG} não encontrada`);
  for (const m of migrations.slice(0, index)) for (const statement of m.sql) await client.unsafe(statement);
  await seedLegacy();
  for (const m of migrations.slice(index)) for (const statement of m.sql) await client.unsafe(statement);
}, 60_000);

afterAll(async () => {
  if (client) await client.end();
  if (admin) {
    if (!/^gestaonf_permmig_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido');
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    await admin.end();
  }
});

describe('estrutura', () => {
  it('o CHECK de catálogo das duas tabelas é igual ao pacote (fitness 4)', async () => {
    const rows = await client`SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE conname IN ('account_members_permissions_chk', 'user_invitations_permissions_chk') ORDER BY conname`;
    expect(rows.map(r => r.conname)).toEqual(['account_members_permissions_chk', 'user_invitations_permissions_chk']);
    for (const row of rows) expect(sorted([...String(row.def).matchAll(/'([a-z_]+\.[a-z_]+)'/g)].map(m => m[1]))).toEqual(sorted(ALL_PERMISSIONS));
  });
  it('recusa chave fora do catálogo e rótulo inválido', async () => {
    await expect(client`INSERT INTO account_members (account_id, user_id, role_label, permissions) VALUES (${accountA}, ${u.titular}, 'COLLABORATOR', ${['sales.access', 'sales.fly']}::text[])`).rejects.toThrow(/account_members_permissions_chk/);
    await expect(client`INSERT INTO account_members (account_id, user_id, role_label, permissions) VALUES (${accountA}, ${u.titular}, 'ADMIN', '{}')`).rejects.toThrow(/account_members_role_label_chk/);
    await expect(client`UPDATE user_invitations SET permissions = ARRAY['x.y'] WHERE id = ${invitation}`).rejects.toThrow(/user_invitations_permissions_chk/);
  });
  it('convite pendente fica com rótulo COLLABORATOR e sem permissões (Spec 6.1, passo 3)', async () => {
    const [row] = await client`SELECT role_label, permissions FROM user_invitations WHERE id = ${invitation}`;
    expect(row).toEqual({ role_label: 'COLLABORATOR', permissions: [] });
  });
});

describe('backfill', () => {
  const expected = [
    { account: accountA, user: u.col, roleLabel: 'COLLABORATOR', permissions: LEGACY_COLLABORATOR },
    { account: accountA, user: u.man, roleLabel: 'MANAGER', permissions: LEGACY_MANAGER },
    { account: accountA, user: u.adm, roleLabel: 'MANAGER', permissions: ALL_PERMISSIONS },
    { account: accountA, user: u.legacyOwner, roleLabel: 'OWNER', permissions: ALL_PERMISSIONS },
    { account: accountA, user: u.mixed, roleLabel: 'MANAGER', permissions: LEGACY_MANAGER },
    { account: accountA, user: u.inactive, roleLabel: 'COLLABORATOR', permissions: LEGACY_COLLABORATOR },
    { account: accountB, user: u.titular, roleLabel: 'COLLABORATOR', permissions: LEGACY_COLLABORATOR },
    { account: accountB, user: u.col, roleLabel: 'MANAGER', permissions: ALL_PERMISSIONS },
  ];
  it('conjuntos congelados têm 34, 38 e 45 chaves e são fechados nas dependências', () => {
    expect(LEGACY_COLLABORATOR).toHaveLength(34);
    expect(LEGACY_MANAGER).toHaveLength(38);
    expect(validate(LEGACY_COLLABORATOR).ok).toBe(true);
    expect(validate(LEGACY_MANAGER).ok).toBe(true);
  });
  it('cria uma linha por par contratação × membro não titular, com o papel mais amplo', async () => {
    const rows = await client`SELECT account_id, user_id, role_label, permissions, version FROM account_members`;
    expect(rows).toHaveLength(expected.length);
    for (const e of expected) {
      const row = rows.find(r => r.account_id === e.account && r.user_id === e.user);
      expect(row, `linha de ${e.user} em ${e.account}`).toBeDefined();
      expect(row!.role_label).toBe(e.roleLabel);
      expect(sorted(row!.permissions)).toEqual(sorted(e.permissions));
      expect(row!.version).toBe(1);
    }
  });
  it('titular não recebe linha na própria contratação', async () => {
    expect(await client`SELECT 1 FROM account_members WHERE (account_id, user_id) IN ((${accountA}::uuid, ${u.titular}::uuid), (${accountB}::uuid, ${u.titular2}::uuid))`).toHaveLength(0);
  });
  it('grava um PERMISSIONS_MIGRATED por linha, sem ator, com a diferença', async () => {
    const events = await client`SELECT account_id, actor_user_id, target_user_id, changes FROM user_management_events WHERE event_type = 'PERMISSIONS_MIGRATED'`;
    expect(events).toHaveLength(expected.length);
    for (const e of expected) {
      const event = events.find(ev => ev.account_id === e.account && ev.target_user_id === e.user);
      expect(event?.actor_user_id).toBeNull();
      expect(event?.changes.source).toBe('legacy_role');
      expect(event?.changes.roleLabel).toBe(e.roleLabel);
      expect(sorted(event?.changes.permissions)).toEqual(sorted(e.permissions));
    }
  });
});
```

> Premissa do seed: `companies` só exige `name` e `account_id` (mesmo seed de `tests/users.test.ts:77`). Se o `INSERT INTO companies` do `seedLegacy` falhar por outra coluna `NOT NULL`, pare e reporte a coluna como *Planejamento*.

- [x] **Passo 3: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permissions-migration.test.ts`. Esperado: FAIL no `beforeAll`, com "Migração 0041_account_member_permissions não encontrada".

- [x] **Passo 4: schema**

Em `backend/database/src/schema.ts`:

1. Acrescentar o import no topo:
   ```ts
   import { ALL_PERMISSIONS, ROLE_LABELS, type PermissionKey } from '@gestaonf/permissions';
   ```
2. Logo após `const timestamps = {...};`, acrescentar:
   ```ts
   /** CHECK de catálogo gerado do pacote: mudar o catálogo e rodar db:generate produz a migração de troca do CHECK (Spec 5.4). */
   const permissionCatalogSql = sql.raw(`ARRAY[${ALL_PERMISSIONS.map(key => `'${key}'`).join(',')}]::text[]`);
   const roleLabelsSql = sql.raw(ROLE_LABELS.map(label => `'${label}'`).join(','));
   ```
3. Em `userInvitations`:
   - antes de `...timestamps`, acrescentar:
     ```ts
     roleLabel: varchar('role_label', { length: 20 }).default('COLLABORATOR').notNull(),
     permissions: text('permissions').array().$type<PermissionKey[]>().default(sql`'{}'::text[]`).notNull(),
     ```
   - no array de restrições, acrescentar:
     ```ts
     check('user_invitations_role_label_chk', sql`${t.roleLabel} IN (${roleLabelsSql})`),
     check('user_invitations_permissions_chk', sql`${t.permissions} <@ ${permissionCatalogSql}`),
     ```
4. Logo após a definição de `accounts`, acrescentar:
   ```ts
   /** Permissões por contratação (Spec 5.1). O titular não tem linha: recebe tudo por cálculo no resolvedor. */
   export const accountMembers = pgTable('account_members', {
     accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'restrict' }),
     userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
     roleLabel: varchar('role_label', { length: 20 }).notNull(),
     permissions: text('permissions').array().$type<PermissionKey[]>().default(sql`'{}'::text[]`).notNull(),
     version: integer('version').default(1).notNull(),
     ...timestamps,
   }, t => [
     primaryKey({ name: 'account_members_pk', columns: [t.accountId, t.userId] }),
     check('account_members_role_label_chk', sql`${t.roleLabel} IN (${roleLabelsSql})`),
     check('account_members_permissions_chk', sql`${t.permissions} <@ ${permissionCatalogSql}`),
   ]);
   ```

- [x] **Passo 5: gerar a migração**

Rodar `npm run db:generate -w backend/database -- --name account_member_permissions`. Esperado: cria `backend/database/drizzle/0041_account_member_permissions.sql` e o snapshot. Se o drizzle-kit não conseguir carregar `@gestaonf/permissions`, pare e reporte como *Planejamento*, com a mensagem de erro.

> Premissa: o drizzle-kit 0.31.11 carrega o `schema.ts` pelo tsx, que ele próprio registra (`safeRegister` → `ensureTsxRegistered` em `node_modules/drizzle-kit/bin.cjs`). O tsx compila o pacote `@gestaonf/permissions`, cujo caminho real fica fora de `node_modules`, e resolve os imports `.js` → `.ts`. Não substitua o import por uma lista literal.

Abrir o SQL e conferir que ele contém, e somente isto:
- `CREATE TABLE "account_members"`, com as colunas acima, a PK `account_members_pk` e os dois `CHECK`. O `CHECK` de permissões lista as 45 chaves.
- Duas FKs: `account_id → accounts(id)` e `user_id → users(id)`, ambas `ON DELETE restrict`.
- `ALTER TABLE "user_invitations" ADD COLUMN "role_label" varchar(20) DEFAULT 'COLLABORATOR' NOT NULL` e `ADD COLUMN "permissions" text[] DEFAULT '{}'::text[] NOT NULL`.
- Os dois `ADD CONSTRAINT ... CHECK` de `user_invitations`.

Nenhum `DROP` deve aparecer. Se aparecer, o schema divergiu: pare e reporte.

- [x] **Passo 6: rodar a parte de estrutura e ver passar**

Rodar:
- `npm run test -w backend -- tests/permissions-migration.test.ts -t "estrutura"`. Esperado: PASS (3 testes).
- `npm run db:check` e `npm run db:typecheck`. Esperado: sem erros.

A parte "backfill" ainda falha. Ela é implementada na Tarefa 1.5.

- [x] **Passo 7: verificar e deixar no working tree.**

### Tarefa 1.5: Backfill dos membros existentes e eventos

**Arquivos:**
- Alterar: `backend/database/drizzle/0041_account_member_permissions.sql` (acrescentar no **final**, depois do último comando gerado)
- Teste: `backend/tests/permissions-migration.test.ts` (já escrito na 1.4)

- [x] **Passo 1: rodar o backfill e ver falhar**

Rodar `npm run test -w backend -- tests/permissions-migration.test.ts -t "backfill"`. Esperado: FAIL em "cria uma linha…" (0 linhas, esperadas 8) e em "grava um PERMISSIONS_MIGRATED…". O teste dos conjuntos congelados já passa.

- [x] **Passo 2: acrescentar o SQL**

Acrescentar ao final de `0041_account_member_permissions.sql`. Antes do bloco, o arquivo precisa ter o separador `--> statement-breakpoint`; se o último comando gerado não terminar com ele, acrescente-o.

```sql
--> statement-breakpoint
-- Backfill (Spec 6.1). Conjuntos congelados; espelhados em backend/tests/permission-fixtures.ts e verificados por permissions-migration.test.ts.
WITH legacy AS (
  SELECT c.account_id, cu.user_id,
         bool_or(cu.role = 'OWNER') AS has_owner,
         bool_or(cu.role = 'ADMIN') AS has_admin,
         bool_or(cu.role = 'MANAGER') AS has_manager
  FROM company_users cu
  JOIN companies c ON c.id = cu.company_id
  JOIN accounts a ON a.id = c.account_id
  WHERE cu.user_id <> a.owner_user_id
  GROUP BY c.account_id, cu.user_id
), mapped AS (
  SELECT account_id, user_id,
         CASE WHEN has_owner THEN 'OWNER' WHEN has_admin OR has_manager THEN 'MANAGER' ELSE 'COLLABORATOR' END AS role_label,
         CASE
           WHEN has_owner OR has_admin THEN ARRAY['sales.access','sales.create','sales.edit','sales.delete','sales.change_price','sales.nfse_issue','sales.nfse_cancel','sales.nfse_edit','sales.attachments_view','finance.access','finance.receive','finance.reverse','finance.edit_dates','crm.access','crm.create','crm.edit','crm.archive','crm.assign','agenda.access','agenda.manage','agenda.settings','proposals.access','proposals.manage','proposals.change_price','proposals.convert','proposals.settings','reports.access','reports.export','customers.access','customers.create','customers.edit','customers.deactivate','customers.export','services.access','services.create','services.edit','services.edit_price','services.deactivate','company.access','company.edit','company.certificate','fiscal.series','fiscal.tax','nero.use','support.assistant']::text[]
           WHEN has_manager THEN ARRAY['sales.access','sales.create','sales.edit','sales.delete','sales.change_price','sales.attachments_view','finance.access','finance.receive','finance.reverse','finance.edit_dates','crm.access','crm.create','crm.edit','crm.archive','crm.assign','agenda.access','agenda.manage','agenda.settings','proposals.access','proposals.manage','proposals.change_price','proposals.convert','proposals.settings','reports.access','reports.export','customers.access','customers.create','customers.edit','customers.deactivate','customers.export','services.access','services.create','services.edit','services.edit_price','services.deactivate','company.access','nero.use','support.assistant']::text[]
           ELSE ARRAY['sales.access','sales.create','sales.edit','sales.delete','sales.change_price','sales.attachments_view','finance.access','finance.receive','finance.reverse','finance.edit_dates','crm.access','crm.create','crm.edit','agenda.access','agenda.manage','proposals.access','proposals.manage','proposals.change_price','proposals.convert','reports.access','reports.export','customers.access','customers.create','customers.edit','customers.deactivate','customers.export','services.access','services.create','services.edit','services.edit_price','services.deactivate','company.access','nero.use','support.assistant']::text[]
         END AS permissions
  FROM legacy
), inserted AS (
  INSERT INTO account_members (account_id, user_id, role_label, permissions)
  SELECT account_id, user_id, role_label, permissions FROM mapped
  ON CONFLICT (account_id, user_id) DO NOTHING
  RETURNING account_id, user_id, role_label, permissions
)
INSERT INTO user_management_events (account_id, actor_user_id, target_user_id, event_type, changes)
SELECT account_id, NULL, user_id, 'PERMISSIONS_MIGRATED',
       jsonb_build_object('source', 'legacy_role', 'roleLabel', role_label, 'permissions', to_jsonb(permissions))
FROM inserted;
```

Notas:
- Os vínculos inativos entram (Spec 6.1: "ativo ou inativo").
- Os convites pendentes ficam com os padrões das colunas, sem evento.
- O titular é excluído por `cu.user_id <> a.owner_user_id`.
- O `ON CONFLICT DO NOTHING` torna a reaplicação inofensiva.

- [x] **Passo 3: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/permissions-migration.test.ts`. Esperado: PASS (8 testes).
- `npm run db:check`. Esperado: sem divergência, porque o DML acrescentado não afeta o snapshot.

- [x] **Passo 4: regressão da etapa**

Rodar:
- `npm run backend:test`. Esperado: tudo verde, porque nenhuma regra lê a tabela nova ainda.
- `npm run permissions:test` e `npm run typecheck`. Esperado: verdes.

- [x] **Passo 5: aplicar no banco local de desenvolvimento**

Rodar `npm run db:migrate`. Esperado: aplica a `0041` sem erro. O passo é necessário para o backend local das etapas seguintes.

- [x] **Passo 6: verificar e deixar no working tree.**

**Fechamento da Etapa 1, para o Revisor:**
- conferir o pacote contra a Spec 4: chaves, rótulos e dependências;
- conferir os conjuntos 34/38/45 contra a Spec 6.1;
- verificar que o SQL gerado não tem `DROP`;
- confirmar que os Dockerfiles copiam o pacote antes do `npm ci`.


---

## Etapa 2 — Fiscalização das rotas

**Cobre:** Spec D8, D10, 4 (colunas "Cobre"), 4.13, 7.1, 7.4 e 7.5 (fitness 1 e 2).
**Critérios:** 2 (rotas de módulo), 4 (`GET /customers` 403), 11 (API), 15, 16 (API) e 26 (rotas `/emails`).

**Decisões fixadas desta etapa**

1. **Decorators antes do enforcement.**
   - As tarefas 2.5 a 2.8 aplicam os decorators em todas as rotas enquanto o `CompanyGuard` ainda não os lê. Nesse intervalo os decorators são metadado inerte.
   - Só a 2.10 passa a exigir a política, com falha fechada para rota sem política.
   - Assim, toda tarefa termina com as suítes existentes verdes.
2. **Resolvedor como função de módulo.**
   - `resolveMemberships`/`resolveActor` seguem o padrão de `accounts/account-policy.ts`, sem provider Nest e sem mudar a injeção de dependências dos módulos.
   - Guards, Nero, suporte e workers chamam a função passando o `db`.
   - O `Actor` **não** tem `roleLabel`. O rótulo só existe em `ResolvedMembership`, para apresentação (`/companies` na Etapa 3). O arquivo do resolvedor entra na lista de apresentação do fitness 5 (Etapa 9).

**Premissa verificada:** o seed com `db.insert(s.companies).values({ accountId, name })` é o mesmo de `tests/users.test.ts:77`, então só `name` e `account_id` são obrigatórios. Se o insert falhar por outra coluna `NOT NULL`, pare e reporte a coluna como *Planejamento*.

### Tarefa 2.1: `Actor`, políticas e exceções

**Arquivos:**
- Criar: `backend/src/permissions/actor.ts`
- Teste: `backend/tests/permission-core.test.ts` (unitário, sem banco)

- [x] **Passo 1: escrever o teste que falha**

`backend/tests/permission-core.test.ts`:
```ts
import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { ALL_PERMISSIONS, closure, type PermissionKey } from '@gestaonf/permissions';
import { AccountOwnerRequiredException, PermissionDeniedException, assertPolicy, can, denialOf, requirePermission, type Actor } from '../src/permissions/actor.js';

export const actorWith = (permissions: Iterable<PermissionKey>, accountOwner = false): Actor =>
  ({ userId: 'u1', companyId: 'c1', accountId: 'a1', accountOwner, permissions: new Set(permissions) });
afterEach(() => vi.restoreAllMocks());

describe('Actor', () => {
  it('can consulta o conjunto efetivo', () => {
    expect(can(actorWith(['sales.access']), 'sales.access')).toBe(true);
    expect(can(actorWith([]), 'sales.access')).toBe(false);
  });
  it('denialOf cobre all, any, member e owner', () => {
    const seller = actorWith(closure(['sales.create']));
    expect(denialOf(seller, { kind: 'all', keys: ['sales.create'] })).toBeNull();
    expect(denialOf(seller, { kind: 'all', keys: ['sales.access', 'sales.delete'] })).toEqual({ kind: 'permission', permission: 'sales.delete' });
    expect(denialOf(seller, { kind: 'any', keys: ['fiscal.tax', 'sales.create'] })).toBeNull();
    expect(denialOf(actorWith([]), { kind: 'any', keys: ['fiscal.tax', 'sales.create'] })).toEqual({ kind: 'permission', permission: 'fiscal.tax' });
    expect(denialOf(actorWith([]), { kind: 'member' })).toBeNull();
    expect(denialOf(actorWith(ALL_PERMISSIONS), { kind: 'owner' })).toEqual({ kind: 'owner' });
    expect(denialOf(actorWith(ALL_PERMISSIONS, true), { kind: 'owner' })).toBeNull();
  });
  it('assertPolicy lança 403 no formato D10 e registra permission_denied sem dados pessoais', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    let error: unknown;
    try { assertPolicy(actorWith([]), { kind: 'any', keys: ['fiscal.tax', 'sales.create'] }, 'GET /fiscal/tax-profiles'); } catch (e) { error = e; }
    expect(error).toBeInstanceOf(PermissionDeniedException);
    expect((error as PermissionDeniedException).getStatus()).toBe(403);
    expect((error as PermissionDeniedException).getResponse()).toEqual({ statusCode: 403, code: 'PERMISSION_DENIED', permission: 'fiscal.tax', message: PERMISSION_DENIED_MESSAGE });
    expect(warn).toHaveBeenCalledWith({ event: 'permission_denied', userId: 'u1', companyId: 'c1', permission: 'fiscal.tax', entry: 'GET /fiscal/tax-profiles' });
  });
  it('política de titular nega com ACCOUNT_OWNER_REQUIRED', () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    expect(() => assertPolicy(actorWith(ALL_PERMISSIONS), { kind: 'owner' }, 'GET /emails')).toThrow(AccountOwnerRequiredException);
    expect(new AccountOwnerRequiredException().getResponse()).toEqual({ statusCode: 403, code: 'ACCOUNT_OWNER_REQUIRED', message: PERMISSION_DENIED_MESSAGE });
  });
  it('requirePermission serve ao domínio, ao Nero e aos workers', () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    expect(() => requirePermission(actorWith(['sales.access']), 'sales.access', 'tool:consultar_vendas')).not.toThrow();
    expect(() => requirePermission(actorWith([]), 'sales.access', 'tool:consultar_vendas')).toThrow(PermissionDeniedException);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permission-core.test.ts`. Esperado: FAIL, "Failed to load url ../src/permissions/actor.js".

- [x] **Passo 3: implementar**

`backend/src/permissions/actor.ts`:
```ts
import { ForbiddenException, Logger } from '@nestjs/common';
import { PERMISSIONS, type PermissionKey } from '@gestaonf/permissions';

/** Quem age, numa empresa. Sem rótulo: a classificação não autoriza nada (D2). */
export type Actor = Readonly<{ userId: string; companyId: string; accountId: string; accountOwner: boolean; permissions: ReadonlySet<PermissionKey> }>;

export type PermissionPolicy =
  | Readonly<{ kind: 'all'; keys: readonly PermissionKey[] }>
  | Readonly<{ kind: 'any'; keys: readonly PermissionKey[] }>
  | Readonly<{ kind: 'member' }>
  | Readonly<{ kind: 'owner' }>;

export type PolicyDenial =
  | Readonly<{ kind: 'permission'; permission: PermissionKey }>
  | Readonly<{ kind: 'owner' }>;

const logger = new Logger('Permissions');

/** 403 padronizado (D10). `permission` é a primeira chave que resolveria a negação; a mensagem é o texto único `PERMISSION_DENIED_MESSAGE` (`@gestaonf/permissions`). */
export class PermissionDeniedException extends ForbiddenException {
  constructor(readonly permission: PermissionKey) {
    super({ statusCode: 403, code: 'PERMISSION_DENIED', permission, message: PERMISSION_DENIED_MESSAGE });
  }
}

export class AccountOwnerRequiredException extends ForbiddenException {
  constructor() {
    super({ statusCode: 403, code: 'ACCOUNT_OWNER_REQUIRED', message: PERMISSION_DENIED_MESSAGE });
  }
}

export const can = (actor: Actor, key: PermissionKey) => actor.permissions.has(key);

export function denialOf(actor: Actor, policy: PermissionPolicy): PolicyDenial | null {
  switch (policy.kind) {
    case 'member': return null;
    case 'owner': return actor.accountOwner ? null : { kind: 'owner' };
    case 'all': {
      const missing = policy.keys.find(key => !can(actor, key));
      return missing ? { kind: 'permission', permission: missing } : null;
    }
    case 'any':
      return policy.keys.some(key => can(actor, key)) ? null : { kind: 'permission', permission: policy.keys[0] };
  }
}

/** Único ponto que nega e registra (Spec 7.4). `entry` = rota, ferramenta ou job. */
export function assertPolicy(actor: Actor, policy: PermissionPolicy, entry: string): void {
  const denial = denialOf(actor, policy);
  if (!denial) return;
  logger.warn({ event: 'permission_denied', userId: actor.userId, companyId: actor.companyId, permission: denial.kind === 'owner' ? 'ACCOUNT_OWNER' : denial.permission, entry });
  throw denial.kind === 'owner' ? new AccountOwnerRequiredException() : new PermissionDeniedException(denial.permission);
}

export function requirePermission(actor: Actor, key: PermissionKey, entry: string): void {
  assertPolicy(actor, { kind: 'all', keys: [key] }, entry);
}
```

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/permission-core.test.ts`. Esperado: PASS (5 testes).

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 2.2: Decorators de política

**Arquivos:**
- Criar: `backend/src/permissions/permission.decorators.ts`
- Teste: `backend/tests/permission-core.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

Acrescentar ao fim de `backend/tests/permission-core.test.ts` (com o import correspondente no topo):
```ts
import { AccountOwnerOnly, AnyMember, RequireAllPermissions, RequireAnyPermission, RequirePermission, policyOf } from '../src/permissions/permission.decorators.js';

describe('decorators', () => {
  class Probe {
    @RequirePermission('customers.access') one() {}
    @RequireAnyPermission(['fiscal.tax', 'sales.create']) any() {}
    @RequireAllPermissions(['crm.edit', 'customers.access']) all() {}
    @AnyMember() member() {}
    @AccountOwnerOnly() owner() {}
    none() {}
  }
  it('policyOf lê a política declarada na rota', () => {
    expect(policyOf(Probe.prototype.one)).toEqual({ kind: 'all', keys: ['customers.access'] });
    expect(policyOf(Probe.prototype.any)).toEqual({ kind: 'any', keys: ['fiscal.tax', 'sales.create'] });
    expect(policyOf(Probe.prototype.all)).toEqual({ kind: 'all', keys: ['crm.edit', 'customers.access'] });
    expect(policyOf(Probe.prototype.member)).toEqual({ kind: 'member' });
    expect(policyOf(Probe.prototype.owner)).toEqual({ kind: 'owner' });
    expect(policyOf(Probe.prototype.none)).toBeUndefined();
  });
  it('duas políticas na mesma rota quebram ao carregar a classe', () => {
    expect(() => { class Twice { @AnyMember() @RequirePermission('sales.access') route() {} } return Twice; }).toThrow(/mais de uma política/);
  });
  it('chave fora do catálogo é recusada na declaração', () => {
    expect(() => RequirePermission('sales.fly' as PermissionKey)).toThrow(/chave inválida/);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permission-core.test.ts -t "decorators"`. Esperado: FAIL, "Failed to load url ../src/permissions/permission.decorators.js".

- [x] **Passo 3: implementar**

`backend/src/permissions/permission.decorators.ts`:
```ts
import 'reflect-metadata';
import { isPermissionKey, type PermissionKey } from '@gestaonf/permissions';
import type { PermissionPolicy } from './actor.js';

const POLICY_KEY = Symbol('gestaonf:permission-policy');

/** Exatamente uma política por rota (Spec 7.5, item 1): a segunda quebra na carga da classe. */
function declare(policy: PermissionPolicy): MethodDecorator {
  if ('keys' in policy && (policy.keys.length === 0 || !policy.keys.every(isPermissionKey))) {
    throw new Error(`Política com chave inválida: ${policy.keys.join(', ')}`);
  }
  return (_target, propertyKey, descriptor) => {
    const handler = descriptor.value as object;
    if (Reflect.hasOwnMetadata(POLICY_KEY, handler)) throw new Error(`A rota ${String(propertyKey)} declara mais de uma política de permissão`);
    Reflect.defineMetadata(POLICY_KEY, policy, handler);
  };
}

export const RequirePermission = (key: PermissionKey) => declare({ kind: 'all', keys: [key] });
export const RequireAllPermissions = (keys: readonly [PermissionKey, PermissionKey, ...PermissionKey[]]) => declare({ kind: 'all', keys });
export const RequireAnyPermission = (keys: readonly [PermissionKey, PermissionKey, ...PermissionKey[]]) => declare({ kind: 'any', keys });
/** Vínculo ativo basta (Spec 4.13). */
export const AnyMember = () => declare({ kind: 'member' });
/** Só o titular da contratação dona da empresa (Spec 4.11). */
export const AccountOwnerOnly = () => declare({ kind: 'owner' });

export function policyOf(handler: unknown): PermissionPolicy | undefined {
  return typeof handler === 'function' ? Reflect.getOwnMetadata(POLICY_KEY, handler) as PermissionPolicy | undefined : undefined;
}
```

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/permission-core.test.ts`. Esperado: PASS (8 testes).
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 2.3: Resolvedor (função de módulo) e `grantMember`

**Arquivos:**
- Criar: `backend/src/permissions/permission-resolver.ts`, `backend/tests/permission-resolver.test.ts`
- Alterar: `backend/tests/permission-fixtures.ts`

- [x] **Passo 1: fixture `grantMember`**

Acrescentar a `backend/tests/permission-fixtures.ts`:
```ts
import { accountMembers } from '@gestaonf/database/schema';
import type { RoleLabel } from '@gestaonf/permissions';
import { sql } from 'drizzle-orm';
import type { DatabaseService } from '../src/database/database.module.js';

/** Grava (ou sobrescreve) a linha do membro. Não valida dependências: o teste escolhe o conjunto. */
export async function grantMember(db: Pick<DatabaseService['db'], 'insert'>, accountId: string, userId: string, permissions: readonly PermissionKey[], roleLabel: RoleLabel = 'COLLABORATOR') {
  const values = { roleLabel, permissions: [...permissions] };
  await db.insert(accountMembers).values({ accountId, userId, ...values })
    .onConflictDoUpdate({ target: [accountMembers.accountId, accountMembers.userId], set: { ...values, version: sql`${accountMembers.version} + 1`, updatedAt: new Date() } });
}
```

- [x] **Passo 2: escrever o teste que falha**

`backend/tests/permission-resolver.test.ts`:
```ts
import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { resolveActor, resolveMemberships } from '../src/permissions/permission-resolver.js';
import { testAccount } from './account-fixture.js';
import { LEGACY_COLLABORATOR, grantMember } from './permission-fixtures.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_permres_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>;
let owner: string, member: string, other: string, accountA: string, accountB: string, a1: string, a2: string, b1: string;

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 4, onnotice: () => {} });
  for (const m of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of m.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
}, 60_000);
beforeEach(async () => {
  await client.unsafe('TRUNCATE TABLE users, accounts CASCADE');
  [owner, member, other] = (await db.insert(s.users).values(['Titular', 'Membro', 'Outro'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
  accountA = await testAccount(db, owner); accountB = await testAccount(db, other);
  [a1, a2] = (await db.insert(s.companies).values([{ accountId: accountA, name: 'A1' }, { accountId: accountA, name: 'A2' }]).returning()).map(c => c.id);
  [b1] = (await db.insert(s.companies).values({ accountId: accountB, name: 'B1' }).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([
    { companyId: a1, userId: owner, role: 'OWNER' }, { companyId: a2, userId: owner, role: 'OWNER' }, { companyId: b1, userId: other, role: 'OWNER' },
    { companyId: a1, userId: member, role: 'COLLABORATOR' }, { companyId: a2, userId: member, role: 'COLLABORATOR' }, { companyId: b1, userId: member, role: 'COLLABORATOR' },
  ]);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (client) await client.end();
  if (admin) {
    if (!/^gestaonf_permres_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido');
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin.end();
  }
});

describe('resolvedor', () => {
  it('titular recebe as 45 chaves, mesmo com linha residual', async () => {
    await grantMember(db, accountA, owner, []);
    const [membership] = await resolveMemberships(db, owner, [a1]);
    expect(membership.actor.accountOwner).toBe(true);
    expect(membership.actor.permissions.size).toBe(45);
    expect(membership.roleLabel).toBe('OWNER');
    expect(membership.actor).not.toHaveProperty('roleLabel');
  });
  it('rótulo Proprietário sem chaves não recebe nada (critério 2)', async () => {
    await grantMember(db, accountA, member, [], 'OWNER');
    const [membership] = await resolveMemberships(db, member, [a1]);
    expect(membership.actor.accountOwner).toBe(false);
    expect(membership.actor.permissions.size).toBe(0);
    expect(membership.roleLabel).toBe('OWNER');
  });
  it('vínculo sem linha em account_members: nenhuma permissão e log permission_row_missing', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const [membership] = await resolveMemberships(db, member, [a1]);
    expect(membership.actor.permissions.size).toBe(0);
    expect(membership.roleLabel).toBe('COLLABORATOR');
    expect(warn).toHaveBeenCalledWith({ event: 'permission_row_missing', userId: member, companyId: a1 });
  });
  it('vínculo inativo ou contratação indisponível não resolvem', async () => {
    await grantMember(db, accountA, member, LEGACY_COLLABORATOR); await grantMember(db, accountB, member, LEGACY_COLLABORATOR);
    await db.update(s.companyUsers).set({ status: 'INACTIVE' }).where(and(eq(s.companyUsers.companyId, a2), eq(s.companyUsers.userId, member)));
    await db.update(s.accounts).set({ status: 'SUSPENDED' }).where(eq(s.accounts.id, accountB));
    expect(await resolveActor(db, member, a2)).toBeNull();
    expect(await resolveActor(db, member, b1)).toBeNull();
    expect(await resolveActor(db, member, randomUUID())).toBeNull();
  });
  it('cada contratação usa o próprio conjunto', async () => {
    await grantMember(db, accountA, member, LEGACY_COLLABORATOR); await grantMember(db, accountB, member, []);
    const inA = await resolveActor(db, member, a1); const inB = await resolveActor(db, member, b1);
    expect(inA?.accountId).toBe(accountA); expect(inA?.permissions.has('sales.access')).toBe(true);
    expect(inB?.accountId).toBe(accountB); expect(inB?.permissions.size).toBe(0);
  });
  it('"all" devolve em ordem de companyId; lista vazia devolve vazio', async () => {
    await grantMember(db, accountA, member, LEGACY_COLLABORATOR); await grantMember(db, accountB, member, []);
    expect((await resolveMemberships(db, member, 'all')).map(m => m.actor.companyId)).toEqual([a1, a2, b1].sort());
    expect(await resolveMemberships(db, member, [])).toEqual([]);
  });
});
```

- [x] **Passo 3: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permission-resolver.test.ts`. Esperado: FAIL, "Failed to load url ../src/permissions/permission-resolver.js".

- [x] **Passo 4: implementar**

`backend/src/permissions/permission-resolver.ts`:
```ts
import { Logger } from '@nestjs/common';
import { accountMembers, accounts, companies, companyUsers } from '@gestaonf/database/schema';
import { ALL_PERMISSIONS, isPermissionKey, type RoleLabel } from '@gestaonf/permissions';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { companyAvailable, type AccountDb } from '../accounts/account-policy.js';
import type { Actor } from './actor.js';

/** O rótulo fica fora do Actor: só serve para apresentação (/companies, lista de usuários). */
export type ResolvedMembership = Readonly<{ actor: Actor; roleLabel: RoleLabel }>;
const logger = new Logger('PermissionResolver');

/**
 * Única consulta de autorização (Spec 7.1): vínculo ativo, empresa e contratação disponíveis,
 * titularidade e permissões efetivas. Função de módulo, no padrão de account-policy.ts,
 * usada por guards, Nero, suporte e workers.
 */
export async function resolveMemberships(db: AccountDb, userId: string, scope: readonly string[] | 'all'): Promise<ResolvedMembership[]> {
  if (scope !== 'all' && scope.length === 0) return [];
  const rows = await db.select({
    companyId: companyUsers.companyId, accountId: companies.accountId, ownerUserId: accounts.ownerUserId,
    memberUserId: accountMembers.userId, roleLabel: accountMembers.roleLabel, permissions: accountMembers.permissions,
  }).from(companyUsers)
    .innerJoin(companies, eq(companies.id, companyUsers.companyId))
    .innerJoin(accounts, eq(accounts.id, companies.accountId))
    .leftJoin(accountMembers, and(eq(accountMembers.accountId, companies.accountId), eq(accountMembers.userId, companyUsers.userId)))
    .where(and(eq(companyUsers.userId, userId), eq(companyUsers.status, 'ACTIVE'), eq(companies.status, 'ACTIVE'), companyAvailable(companies.id),
      ...(scope === 'all' ? [] : [inArray(companyUsers.companyId, [...scope])])))
    .orderBy(asc(companyUsers.companyId));
  return rows.map(row => {
    const accountOwner = row.ownerUserId === userId;
    if (!accountOwner && row.memberUserId === null) logger.warn({ event: 'permission_row_missing', userId, companyId: row.companyId });
    const permissions = accountOwner ? ALL_PERMISSIONS : (row.permissions ?? []).filter(isPermissionKey);
    const roleLabel: RoleLabel = accountOwner ? 'OWNER' : (row.roleLabel as RoleLabel | null) ?? 'COLLABORATOR';
    return { roleLabel, actor: { userId, companyId: row.companyId, accountId: row.accountId, accountOwner, permissions: new Set(permissions) } };
  });
}

export async function resolveActor(db: AccountDb, userId: string, companyId: string): Promise<Actor | null> {
  const [membership] = await resolveMemberships(db, userId, [companyId]);
  return membership?.actor ?? null;
}
```

- [x] **Passo 5: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/permission-resolver.test.ts`. Esperado: PASS (6 testes).
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 6: verificar e deixar no working tree.**

### Tarefa 2.4: `featureModules` e fitness 1 (falhando)

Os decorators entram nas tarefas 2.5–2.8, **antes** do enforcement (2.10). Por isso esta tarefa termina com o fitness 1 vermelho, por desenho, e as demais suítes verdes.

**Arquivos:**
- Alterar: `backend/src/app.module.ts`
- Criar: `backend/tests/permission-fitness.test.ts`

- [x] **Passo 1: exportar a lista de módulos de funcionalidade**

Em `backend/src/app.module.ts`, substituir a linha do `@Module` por:
```ts
/** Módulos com rotas da aplicação. Os fitness tests de permissão percorrem exatamente esta lista. */
export const featureModules = [AuthModule, CompaniesModule, CustomersModule, ServicesModule, SalesModule, FinanceModule, WhatsAppModule, CrmModule, FilesModule, EmailsModule, UsersModule, ReportsModule, FiscalModule, ProfileModule, SupportModule];

@Module({ imports: [DatabaseModule, ...featureModules], controllers: [HealthController] })
export class AppModule {}
```

- [x] **Passo 2: escrever o fitness test**

`backend/tests/permission-fitness.test.ts`:
```ts
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Global, Module, RequestMethod } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryModule, DiscoveryService, NestFactory, Reflector } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import * as s from '@gestaonf/database/schema';
import { isPermissionKey } from '@gestaonf/permissions';
import { DatabaseService } from '../src/database/database.module.js';
import { featureModules } from '../src/app.module.js';
import { CompanyGuard } from '../src/auth/access.guard.js';
import { CompanyScopeGuard } from '../src/auth/company-scope.guard.js';
import { policyOf } from '../src/permissions/permission.decorators.js';
import type { PermissionPolicy } from '../src/permissions/actor.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_fitness_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const secret = 'fitness-isolated-test-secret-with-at-least-32-characters';
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>, app: NestFastifyApplication;
@Global() @Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] }) class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, DiscoveryModule, ...featureModules] }) class TestAppModule {}

type Route = { name: string; method: string; path: string; scope: boolean; policy: PermissionPolicy | undefined };
/** Todo handler sob CompanyGuard/CompanyScopeGuard, lido dos metadados do Nest. */
function guardedRoutes(): Route[] {
  const reflector = new Reflector();
  const routes: Route[] = [];
  for (const wrapper of app.get(DiscoveryService).getControllers()) {
    const type = wrapper.metatype as (abstract new (...args: never[]) => unknown) | null;
    if (!type) continue;
    const classGuards: unknown[] = reflector.get(GUARDS_METADATA, type) ?? [];
    const base = String(reflector.get(PATH_METADATA, type) ?? '');
    for (const name of Object.getOwnPropertyNames(type.prototype)) {
      const handler = (type.prototype as Record<string, unknown>)[name];
      if (name === 'constructor' || typeof handler !== 'function' || reflector.get(METHOD_METADATA, handler) === undefined) continue;
      const guards = [...classGuards, ...(reflector.get(GUARDS_METADATA, handler) ?? [])];
      const scope = guards.includes(CompanyScopeGuard);
      if (!scope && !guards.includes(CompanyGuard)) continue;
      const path = ('/' + [base, String(reflector.get(PATH_METADATA, handler) ?? '')].filter(Boolean).join('/')).replace(/\/+/g, '/');
      routes.push({ name: `${type.name}.${name}`, method: RequestMethod[reflector.get(METHOD_METADATA, handler) as number], path, scope, policy: policyOf(handler) });
    }
  }
  return routes;
}

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  for (const m of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of m.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
  for (const [key, value] of Object.entries({ JWT_SECRET: secret, R2_ENABLED: 'false', RESEND_ENABLED: 'false', META_WHATSAPP_ENABLED: 'false', NILO_ENABLED: 'false', OPENAI_API_KEY: '', EMAIL_PAYLOAD_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), EMAIL_PAYLOAD_ENCRYPTION_KEY_ID: 'v1', WEB_ORIGIN: 'http://localhost:3001', NODE_ENV: 'test' })) vi.stubEnv(key, value);
  app = await NestFactory.create<NestFastifyApplication>(TestAppModule, new FastifyAdapter(), { logger: false });
  await app.register(cookie); await app.init(); await app.getHttpAdapter().getInstance().ready();
}, 60_000);
afterAll(async () => {
  if (app) await app.close(); if (client) await client.end();
  if (admin) {
    if (!/^gestaonf_fitness_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido');
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin.end();
  }
  vi.unstubAllEnvs();
});

describe('fitness 1: rotas', () => {
  it('toda rota sob CompanyGuard ou CompanyScopeGuard declara uma política válida', () => {
    const routes = guardedRoutes();
    expect(routes.length).toBeGreaterThan(100);
    const invalid = routes.filter(r => !r.policy || ('keys' in r.policy && !r.policy.keys.every(isPermissionKey)) || (r.scope && r.policy.kind === 'owner'));
    expect(invalid.map(r => `${r.method} ${r.path} (${r.name})`)).toEqual([]);
  });
});
```

Se `NestFactory.create` falhar por variável de ambiente ausente, copie o `vi.stubEnv` correspondente do teste do módulo citado no erro (`tests/files.test.ts:63` para R2, `tests/users.test.ts:65` para Resend e e-mail). Não altere o código de produção.

> `featureModules` não inclui `AssistantModule` nem `WorkerModule`, porque eles não estão no `AppModule` (Nero e workers não expõem rotas sob `CompanyGuard`). Se um deles passar a expor uma rota, ele deve entrar em `featureModules`.

- [x] **Passo 3: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permission-fitness.test.ts`. Esperado: FAIL, com a lista de cerca de 145 rotas sem política (ex.: `POST /customers (CustomersController.create)`). Isso confirma que a descoberta funciona.

- [x] **Passo 4: regressão**

Rodar `npm run backend:test`. Esperado: só `permission-fitness.test.ts` falha. As demais suítes ficam verdes.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 2.5: Decorar Clientes, Serviços e Relatórios

**Arquivos:** alterar `backend/src/customers/customers.controller.ts`, `backend/src/services/services.controller.ts` e `backend/src/reports/reports.controller.ts`.

Em cada controller, importe só os decorators usados, por exemplo:
```ts
import { RequireAnyPermission, RequirePermission } from '../permissions/permission.decorators.js';
```
Ponha o decorator junto do decorator HTTP da rota:
```ts
@Post()
@RequirePermission('customers.create')
@ApiOperation({ summary: 'Cadastra cliente; CPF/CNPJ é opcional' })
```

- [x] **Passo 1: aplicar os decorators**

| Controller | Rota | Decorator |
|---|---|---|
| customers | `POST /customers` | `@RequirePermission('customers.create')` |
| customers | `GET /customers`, `GET /customers/:id` | `@RequirePermission('customers.access')` |
| customers | `PATCH /customers/:id` | `@RequireAnyPermission(['customers.edit', 'customers.deactivate'])` (o domínio separa dados × situação na Etapa 4) |
| customers | `DELETE /customers/:id` | `@RequirePermission('customers.deactivate')` |
| services | `POST /services` | `@RequirePermission('services.create')` |
| services | `GET /services`, `GET /services/:id`, `GET /services/:id/municipal-tax-codes` | `@RequirePermission('services.access')` |
| services | `PATCH /services/:id` | `@RequireAnyPermission(['services.edit', 'services.deactivate'])` (preço e situação no domínio, Etapa 4) |
| services | `DELETE /services/:id` | `@RequirePermission('services.deactivate')` |
| services | `PUT` e `DELETE /services/:id/municipal-tax-codes/:municipalityIbgeCode` | `@RequirePermission('services.edit')` |
| reports | `GET /reports/options`, `GET /reports/:type` | `@RequirePermission('reports.access')` (o tipo é decidido no domínio, Etapa 4) |
| reports | `GET /reports/customers.csv` | `@RequirePermission('customers.export')` |
| reports | `GET /reports/service-catalog.csv` | `@RequirePermission('reports.export')` |
| reports | `GET /reports/:type/pdf` | `@RequireAnyPermission(['reports.export', 'customers.export'])` (o tipo é decidido no domínio, Etapa 4) |

- [x] **Passo 2: rodar**

Rodar `npm run test -w backend -- tests/permission-fitness.test.ts`. Esperado: ainda FAIL, mas sem nenhuma rota de `CustomersController`, `ServicesController` ou `ReportsController` na lista.

- [x] **Passo 3: regressão e typecheck**

Rodar `npm run backend:typecheck` e `npm run backend:test`. Esperado: só o fitness falha.

- [x] **Passo 4: verificar e deixar no working tree.**

### Tarefa 2.6: Decorar Vendas, visão consolidada, Financeiro e Arquivos

**Arquivos:** alterar `backend/src/sales/sales.controller.ts`, `backend/src/sales/sales-overview.controller.ts`, `backend/src/finance/finance.controller.ts` e `backend/src/files/files.controller.ts`. O import e a posição seguem a Tarefa 2.5.

- [x] **Passo 1: aplicar os decorators**

| Controller | Rota | Decorator |
|---|---|---|
| sales | `POST /sales`, `PATCH /sales/:id`, `POST /sales/:id/confirm`, `PATCH /sales/:id/work-order-number` | `@RequirePermission('sales.create')` (a trava `SALE_LOCKED` entra na Etapa 5) |
| sales | `GET /sales`, `GET /sales/:id`, `GET /sales/:id/history` | `@RequirePermission('sales.access')` |
| sales | `PATCH /sales/:id/confirmed` | `@RequirePermission('sales.edit')` |
| sales | `POST /sales/:id/installments/:installmentId/receipts` | `@RequirePermission('finance.receive')` |
| sales | `POST /sales/:id/receipts/:movementId/reverse` | `@RequirePermission('finance.reverse')` |
| sales | `POST /sales/:id/cancel` | `@RequirePermission('sales.delete')` |
| sales-overview | `GET /sales/overview` | `@RequirePermission('sales.access')` (avaliado por empresa na 2.11) |
| finance | `GET /finance/receivables`, `GET /finance/receivables/summary`, `GET /finance/receivables/:saleId` | `@RequirePermission('finance.access')` |
| finance | `PATCH /finance/receivables/:saleId/payments/:installmentId/dates` | `@RequirePermission('finance.edit_dates')` |
| files | `GET /files/capabilities` | `@AnyMember()` |
| files | `POST /files/uploads`, `POST /files/:id/complete` | `@RequireAllPermissions(['sales.attachments_view', 'sales.create'])` (Spec 7.2: "upload exige também `sales.create` ou `sales.edit`"; como `sales.edit` depende de `sales.create`, exigir `sales.create` equivale) |
| files | `GET /files`, `GET /files/:id`, `GET /files/:id/access`, `DELETE /files/:id` | `@RequirePermission('sales.attachments_view')` |

- [x] **Passo 2: rodar**

Rodar `npm run test -w backend -- tests/permission-fitness.test.ts`. Esperado: FAIL, sem rotas desses quatro controllers na lista.

- [x] **Passo 3: regressão e typecheck**

Rodar `npm run backend:typecheck` e `npm run backend:test`. Esperado: só o fitness falha.

- [x] **Passo 4: verificar e deixar no working tree.**

### Tarefa 2.7: Decorar o CRM (leads, reuniões e propostas)

**Arquivos:** alterar `backend/src/crm/crm.controller.ts`, `backend/src/crm/meetings.controller.ts` e `backend/src/crm/proposals.controller.ts`. Nos controllers que empilham decorators na mesma linha, insira o novo logo após o decorator HTTP, por exemplo `@Post('meetings') @RequirePermission('agenda.manage') @ApiHeader(...)`.

- [x] **Passo 1: aplicar os decorators em `crm.controller.ts`**

| Rota (método) | Decorator |
|---|---|
| `POST leads` (create), `POST leads/:id/entries` (addEntry) | `@RequirePermission('crm.create')` |
| `GET leads` (list), `POST leads/duplicate-candidates` (candidates), `GET leads/:id` (get), `GET leads/:id/entries` (entries), `GET leads/:id/history` (listHistory), `GET opportunities` (listOpportunities), `GET opportunities/:id` (getOpportunity), `GET pipelines` (pipelines), `GET capture-options` (options) | `@RequirePermission('crm.access')` |
| `PATCH leads/:id` (update), `POST leads/:id/notes` (addNote), `PATCH opportunities/:id` (updateOpportunity), `PATCH opportunities/:id/status` (status), `PATCH opportunities/:id/stage` (stage) | `@RequirePermission('crm.edit')` |
| `PUT leads/:id/customer-link` (linkCustomer) | `@RequireAllPermissions(['crm.edit', 'customers.access'])` |
| `POST leads/:id/archive`, `POST leads/:id/restore`, `POST opportunities/:id/archive`, `POST opportunities/:id/restore` | `@RequirePermission('crm.archive')` |

- [x] **Passo 2: aplicar os decorators em `meetings.controller.ts`**

| Rota (método) | Decorator |
|---|---|
| `POST meetings` (create), `POST meetings/conflicts` (conflicts), `PATCH meetings/:id` (update), `POST meetings/:id/reschedule` (reschedule), `PATCH meetings/:id/status` (status), `POST meetings/:id/reopen` (reopen) | `@RequirePermission('agenda.manage')` |
| `GET meetings` (list), `GET meetings/responsibles` (responsibles), `GET meetings/:id` (get), `GET meetings/:id/history` (history), `GET meeting-settings` (settings), `GET notifications` (notifications), `PATCH notifications/:id/read` (read) | `@RequirePermission('agenda.access')` |
| `PATCH meeting-settings` (updateSettings) | `@RequirePermission('agenda.settings')` |

- [x] **Passo 3: aplicar os decorators em `proposals.controller.ts`**

| Rota (método) | Decorator |
|---|---|
| `GET proposals/prefill`, `GET proposals`, `GET opportunities/:id/proposals`, `GET proposal-settings`, `GET proposals/:id`, `GET proposals/:id/history`, `GET proposals/:id/preview`, `GET proposals/:id/pdf` | `@RequirePermission('proposals.access')` |
| `POST proposals`, `PATCH proposals/:id`, `POST proposals/:id/send`, `POST proposals/:id/accept`, `POST proposals/:id/decline`, `POST proposals/:id/duplicate` | `@RequirePermission('proposals.manage')` |
| `PATCH proposal-settings` | `@RequirePermission('proposals.settings')` |
| `POST proposals/:id/convert` | `@RequirePermission('proposals.convert')` |

O `requireManager` legado de archive e settings continua nos serviços até a Etapa 7. Ele só restringe mais e não muda o resultado para os migrados, porque gerentes e ADMIN têm essas chaves.

- [x] **Passo 4: rodar**

Rodar:
- `npm run test -w backend -- tests/permission-fitness.test.ts`. Esperado: FAIL, sem rotas do CRM na lista.
- `npm run test -w backend -- tests/crm-leads.test.ts`, `-- tests/crm-meetings.test.ts` e `-- tests/crm-proposals.test.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 2.8: Decorar Fiscal, NFS-e, certificado, Empresa, E-mails, Suporte e WhatsApp

**Arquivos:** alterar `backend/src/fiscal/fiscal.controller.ts`, `backend/src/fiscal/nfse.controller.ts`, `backend/src/fiscal/certificate.controller.ts`, `backend/src/companies/companies.controller.ts`, `backend/src/companies/company-logo.controller.ts`, `backend/src/emails/emails.controller.ts`, `backend/src/support/support.controller.ts` e `backend/src/whatsapp/whatsapp-link.controller.ts`.

- [x] **Passo 1: aplicar os decorators**

| Controller | Rota | Decorator |
|---|---|---|
| fiscal | `GET /fiscal/series` | `@RequireAnyPermission(['fiscal.series', 'sales.create'])` |
| fiscal | `GET /fiscal/series/:id/adjustments`, `POST /fiscal/series`, `PATCH /fiscal/series/:id`, `POST /fiscal/series/:id/advance` | `@RequirePermission('fiscal.series')` |
| fiscal | `GET /fiscal/tax-profiles`, `POST /fiscal/tax-profiles/preview` | `@RequireAnyPermission(['fiscal.tax', 'sales.create'])` |
| fiscal | `POST /fiscal/tax-profiles`, `PATCH /fiscal/tax-profiles/:id`, `POST /fiscal/tax-profiles/:id/revisions` | `@RequirePermission('fiscal.tax')` |
| nfse | `GET /fiscal/nfse/readiness` | `@RequireAnyPermission(['sales.nfse_issue', 'sales.nfse_edit', 'fiscal.series'])` |
| nfse | `POST /fiscal/nfse/readiness/connection` | `@RequirePermission('fiscal.series')` |
| nfse | `POST /sales/:saleId/nfse/preview`, `GET /fiscal/nfse/previews/:id`, `GET /fiscal/nfse/previews/:id/pdf`, `POST /sales/:saleId/nfse/emissions`, `POST /fiscal/nfse/dps/:id/reconcile` | `@RequireAnyPermission(['sales.nfse_issue', 'sales.nfse_edit'])` (normal × substituição no domínio, Etapa 6) |
| nfse | `GET /sales/:saleId/nfse/emissions`, `GET /sales/:saleId/nfse/state`, `GET /fiscal/nfse/emissions/:id`, `GET /fiscal/nfse/document-events/:id`, `GET /fiscal/nfse/documents/:id/xml` | `@RequirePermission('sales.access')` |
| nfse | `POST /fiscal/nfse/documents/:id/cancel` | `@RequirePermission('sales.nfse_cancel')` |
| nfse | `POST` e `DELETE /fiscal/nfse/documents/:id/substitution` | `@RequirePermission('sales.nfse_edit')` |
| nfse | `POST /fiscal/nfse/document-events/:id/reconcile` | `@RequireAnyPermission(['sales.nfse_cancel', 'sales.nfse_edit'])` (tipo do evento no domínio, Etapa 6) |
| certificate | `GET /fiscal/certificate` | `@RequirePermission('company.access')` |
| certificate | `POST` e `DELETE /fiscal/certificate` | `@RequirePermission('company.certificate')` |
| companies | `GET /companies/current` | `@AnyMember()` |
| companies | `PATCH /companies/current` | `@RequirePermission('company.edit')` |
| company-logo | `POST /companies/current/logo/uploads`, `POST /companies/current/logo/uploads/:id/complete`, `PUT /companies/current/logo` | `@RequirePermission('company.edit')` |
| emails | `GET /emails/capabilities`, `POST /emails/test`, `POST /emails`, `GET /emails`, `GET /emails/:id` | `@AccountOwnerOnly()` |
| support | `GET /support/conversation`, `POST /support/conversation/messages`, `POST /support/conversation/reset`, `POST /support/actions/:id/confirm`, `POST /support/actions/:id/cancel` | `@RequirePermission('support.assistant')` (a permissão de cada ação entra na Etapa 8) |
| support | `GET /support/help`, `GET /support/help/:id` | `@AnyMember()` |
| whatsapp-link | `GET status`, `GET undelivered`, `POST challenges`, `GET challenges/:challengeId`, `POST challenges/:challengeId/confirm` | `@RequirePermission('nero.use')` |
| whatsapp-link | `DELETE /integrations/whatsapp/link` | `@AnyMember()` |

Não decorar `GET /companies`, `POST /companies`, `GET /companies/logos/access`, o `ResendWebhookController`, os controllers de usuários, contas, perfil e autenticação. Eles não usam `CompanyGuard`/`CompanyScopeGuard` (Spec 4.13).

- [x] **Passo 2: rodar e ver passar**

Rodar `npm run test -w backend -- tests/permission-fitness.test.ts`. Esperado: PASS (fitness 1).

- [x] **Passo 3: provar que o fitness detecta regressão (critério 15)**

Remova temporariamente o `@RequirePermission('customers.access')` de `GET /customers/:id` e rode a suíte. Esperado: FAIL, listando `GET /customers/:id (CustomersController.get)`. Restaure o decorator e rode de novo. Esperado: PASS.

- [x] **Passo 4: regressão e typecheck**

Rodar `npm run backend:typecheck` e `npm run backend:test`. Esperado: tudo verde, exceto o fitness 1, que agora passa. Os decorators ainda são inertes até a Tarefa 2.10.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 2.9: `grantLegacyMembers` e fixtures dos testes existentes

O guard ainda não lê as permissões. Esta tarefa prepara as suítes existentes para o enforcement da 2.10: todo membro não titular criado nos seeds recebe o mesmo conjunto que a migração 0041 daria. Assim, essas suítes continuam testando o comportamento atual.

**Arquivos:**
- Alterar: `backend/tests/permission-fixtures.ts` e `backend/tests/permission-resolver.test.ts`
- Alterar (uma linha cada): `backend/tests/company-logo.test.ts`, `crm-leads.test.ts`, `crm-meetings.test.ts`, `crm-proposals.test.ts`, `emails.test.ts`, `files.test.ts`, `nfse-fixtures.ts` e `sales-overview.test.ts`

- [x] **Passo 1: escrever o teste que falha**

Acrescente ao `describe('resolvedor')` de `backend/tests/permission-resolver.test.ts`, com `grantLegacyMembers` e `LEGACY_MANAGER` no import de `./permission-fixtures.js`:
```ts
it('grantLegacyMembers reproduz a migração 0041 para os seeds de teste', async () => {
  const [manager] = (await db.insert(s.users).values({ name: 'Gerente', email: `${randomUUID()}@example.test` }).returning()).map(u => u.id);
  await db.insert(s.companyUsers).values({ companyId: a1, userId: manager, role: 'MANAGER' });
  await grantLegacyMembers(db);
  expect([...(await resolveActor(db, member, a1))!.permissions].sort()).toEqual([...LEGACY_COLLABORATOR].sort());
  expect([...(await resolveActor(db, manager, a1))!.permissions].sort()).toEqual([...LEGACY_MANAGER].sort());
  expect(await db.select().from(s.accountMembers).where(eq(s.accountMembers.userId, owner))).toHaveLength(0);
  await grantLegacyMembers(db); // reaplicar não duplica nem falha
  expect(await db.select().from(s.accountMembers).where(eq(s.accountMembers.userId, member))).toHaveLength(2);
});
```
O `member` deste arquivo está em `accountA` (a1, a2) e em `accountB` (b1). Por isso a última asserção espera duas linhas, uma por contratação.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permission-resolver.test.ts -t "grantLegacyMembers"`. Esperado: FAIL com "grantLegacyMembers is not a function".

- [x] **Passo 3: implementar**

Acrescente a `backend/tests/permission-fixtures.ts`, junto com os imports de `ALL_PERMISSIONS`, que se somam ao `PERMISSION_KEYS` já importado:
```ts
const keysArray = (keys: readonly PermissionKey[]) => sql.raw(`ARRAY[${keys.map(key => `'${key}'`).join(',')}]::text[]`);

/** Espelho, para seeds de teste, do backfill da migração 0041 (Spec 6.1). Idempotente. */
export async function grantLegacyMembers(db: Pick<DatabaseService['db'], 'execute'>) {
  await db.execute(sql`INSERT INTO account_members (account_id, user_id, role_label, permissions)
    SELECT c.account_id, cu.user_id,
      CASE WHEN bool_or(cu.role = 'OWNER') THEN 'OWNER' WHEN bool_or(cu.role IN ('ADMIN', 'MANAGER')) THEN 'MANAGER' ELSE 'COLLABORATOR' END,
      CASE WHEN bool_or(cu.role IN ('OWNER', 'ADMIN')) THEN ${keysArray(ALL_PERMISSIONS)}
           WHEN bool_or(cu.role = 'MANAGER') THEN ${keysArray(LEGACY_MANAGER)}
           ELSE ${keysArray(LEGACY_COLLABORATOR)} END
    FROM company_users cu JOIN companies c ON c.id = cu.company_id JOIN accounts a ON a.id = c.account_id
    WHERE cu.user_id <> a.owner_user_id
    GROUP BY c.account_id, cu.user_id
    ON CONFLICT (account_id, user_id) DO NOTHING`);
}
```

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/permission-resolver.test.ts`. Esperado: PASS (7 testes).

- [x] **Passo 5: chamar a fixture nos seeds existentes**

Em cada ponto abaixo:
- acrescente `import { grantLegacyMembers } from './permission-fixtures.js';` no topo do arquivo;
- insira `await grantLegacyMembers(db);` logo **depois** do `await db.insert(s.companyUsers).values(...)` indicado.

| Arquivo | Insert de `companyUsers` (linha atual) |
|---|---|
| `backend/tests/company-logo.test.ts` | 100–104 |
| `backend/tests/crm-leads.test.ts` | 91–94 |
| `backend/tests/crm-meetings.test.ts` | 81 |
| `backend/tests/crm-proposals.test.ts` | 81 |
| `backend/tests/emails.test.ts` | 68 |
| `backend/tests/files.test.ts` | 82 |
| `backend/tests/nfse-fixtures.ts` | 63 (dentro da função de fixture; `db` já está no escopo) |
| `backend/tests/sales-overview.test.ts` | 65–69, 148 e 166–168 (os dois últimos ficam dentro de casos `it`) |

Não alterar `users.test.ts` nem `nero-company-links.test.ts`:
- em `users.test.ts`, o seed só tem titulares. Os membros nascem por convite e usam só `@AnyMember()` neste ponto. O arquivo será revisto na Etapa 9, e o caso do Nero recebe `nero.use` na 8.4.
- `nero-company-links.test.ts` chama serviços diretamente e será revisto na Etapa 8.

- [x] **Passo 6: regressão**

Rodar `npm run backend:test`. Esperado: tudo verde, porque o guard ainda não lê as linhas criadas.

- [x] **Passo 7: verificar e deixar no working tree.**

### Tarefa 2.10: `CompanyGuard` com `Actor` e política (enforcement)

Aqui as políticas declaradas nas tarefas 2.5–2.8 passam a valer. Uma rota sem política falha fechada: 403 e log `permission_policy_missing`.

**Arquivos:**
- Alterar: `backend/src/auth/access.guard.ts` e `backend/tests/emails.test.ts:173`
- Criar: `backend/tests/permission-guards.test.ts`

- [x] **Passo 1: escrever o teste que falha**

`backend/tests/permission-guards.test.ts`:
```ts
import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Controller, Get, Global, Logger, Module, Req, UseGuards } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { SignJWT } from 'jose';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { closure } from '@gestaonf/permissions';
import { DatabaseService } from '../src/database/database.module.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { AccessGuard, CompanyGuard, type RequestContext } from '../src/auth/access.guard.js';
import { CompanyScopeGuard } from '../src/auth/company-scope.guard.js';
import { AccountOwnerOnly, AnyMember, RequireAllPermissions, RequireAnyPermission, RequirePermission } from '../src/permissions/permission.decorators.js';
import { testAccount } from './account-fixture.js';
import { LEGACY_COLLABORATOR, grantMember } from './permission-fixtures.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_permguard_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const secret = 'guards-isolated-test-secret-with-at-least-32-characters';
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>, app: NestFastifyApplication;
let owner: string, member: string, other: string, accountA: string, accountB: string, a1: string, a2: string, b1: string;

@UseGuards(AccessGuard, CompanyGuard) @Controller('probe')
class ProbeController {
  @Get('customers') @RequirePermission('customers.access') customers(@Req() r: RequestContext) { return { companyId: r.companyId, accountOwner: r.actor!.accountOwner, count: r.actor!.permissions.size }; }
  @Get('any') @RequireAnyPermission(['fiscal.tax', 'sales.create']) any() { return { ok: true }; }
  @Get('all') @RequireAllPermissions(['crm.edit', 'customers.access']) all() { return { ok: true }; }
  @Get('member') @AnyMember() member() { return { ok: true }; }
  @Get('owner') @AccountOwnerOnly() owner() { return { ok: true }; }
  @Get('missing') missing() { return { ok: true }; }
}
@UseGuards(AccessGuard, CompanyScopeGuard) @Controller('probe-scope')
class ProbeScopeController {
  @Get() @RequirePermission('crm.access') list(@Req() r: RequestContext) { return { companyIds: r.companyIds }; }
}
@Global() @Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] }) class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, AuthModule], controllers: [ProbeController, ProbeScopeController] }) class TestAppModule {}

async function http(path: string, userId: string, companyId?: string) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime('5m').sign(new TextEncoder().encode(secret));
  return app.inject({ method: 'GET', url: path, headers: { authorization: `Bearer ${token}`, ...(companyId ? { 'x-company-id': companyId } : {}) } });
}

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  for (const m of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of m.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
  vi.stubEnv('JWT_SECRET', secret);
  app = await NestFactory.create<NestFastifyApplication>(TestAppModule, new FastifyAdapter(), { logger: false });
  await app.init(); await app.getHttpAdapter().getInstance().ready();
}, 60_000);
beforeEach(async () => {
  await client.unsafe('TRUNCATE TABLE users, accounts CASCADE');
  [owner, member, other] = (await db.insert(s.users).values(['Titular', 'Membro', 'Outro'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
  accountA = await testAccount(db, owner); accountB = await testAccount(db, other);
  [a1, a2] = (await db.insert(s.companies).values([{ accountId: accountA, name: 'A1' }, { accountId: accountA, name: 'A2' }]).returning()).map(c => c.id);
  [b1] = (await db.insert(s.companies).values({ accountId: accountB, name: 'B1' }).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([
    { companyId: a1, userId: owner, role: 'OWNER' }, { companyId: a2, userId: owner, role: 'OWNER' }, { companyId: b1, userId: other, role: 'OWNER' },
    { companyId: a1, userId: member, role: 'COLLABORATOR' }, { companyId: a2, userId: member, role: 'COLLABORATOR' }, { companyId: b1, userId: member, role: 'COLLABORATOR' },
  ]);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (app) await app.close(); if (client) await client.end();
  if (admin) {
    if (!/^gestaonf_permguard_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido');
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin.end();
  }
  vi.unstubAllEnvs();
});

describe('CompanyGuard', () => {
  it('titular passa em tudo e recebe o Actor com as 45 chaves', async () => {
    const res = await http('/probe/customers', owner, a1);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ companyId: a1, accountOwner: true, count: 45 });
    expect((await http('/probe/owner', owner, a1)).statusCode).toBe(200);
  });
  it('rota sem política falha fechada, inclusive para o titular', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const res = await http('/probe/missing', owner, a1);
    expect(res.statusCode).toBe(403);
    expect(error).toHaveBeenCalledWith({ event: 'permission_policy_missing', entry: 'GET /probe/missing' });
  });
  it('membro sem permissões: 403 no formato D10; @AnyMember passa; titular-only nega (critérios 2 e 3)', async () => {
    await grantMember(db, accountA, member, []);
    const denied = await http('/probe/customers', member, a1);
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toEqual({ statusCode: 403, code: 'PERMISSION_DENIED', permission: 'customers.access', message: PERMISSION_DENIED_MESSAGE });
    expect((await http('/probe/any', member, a1)).json()).toMatchObject({ code: 'PERMISSION_DENIED', permission: 'fiscal.tax' });
    expect((await http('/probe/member', member, a1)).statusCode).toBe(200);
    expect((await http('/probe/owner', member, a1)).json()).toMatchObject({ statusCode: 403, code: 'ACCOUNT_OWNER_REQUIRED' });
  });
  it('any e all avaliam o conjunto efetivo', async () => {
    await grantMember(db, accountA, member, [...closure(['sales.create'])]);
    expect((await http('/probe/any', member, a1)).statusCode).toBe(200);
    expect((await http('/probe/customers', member, a1)).statusCode).toBe(200);
    expect((await http('/probe/all', member, a1)).json()).toMatchObject({ permission: 'crm.edit' });
    await grantMember(db, accountA, member, ['crm.access', 'crm.edit']);
    expect((await http('/probe/all', member, a1)).json()).toMatchObject({ permission: 'customers.access' });
  });
  it('rótulo Proprietário sem chaves não abre nada nem vira titular (critério 2)', async () => {
    await grantMember(db, accountA, member, [], 'OWNER');
    expect((await http('/probe/customers', member, a1)).statusCode).toBe(403);
    expect((await http('/probe/owner', member, a1)).json()).toMatchObject({ code: 'ACCOUNT_OWNER_REQUIRED' });
  });
  it('vínculo sem linha em account_members falha fechado', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    expect((await http('/probe/customers', member, a1)).statusCode).toBe(403);
    expect((await http('/probe/member', member, a1)).statusCode).toBe(200);
  });
  it('vínculo inativo e cabeçalho inválido mantêm as mensagens atuais', async () => {
    await grantMember(db, accountA, member, LEGACY_COLLABORATOR);
    await db.update(s.companyUsers).set({ status: 'INACTIVE' }).where(and(eq(s.companyUsers.companyId, a1), eq(s.companyUsers.userId, member)));
    expect((await http('/probe/member', member, a1)).json()).toMatchObject({ statusCode: 403, message: 'Sem acesso à empresa' });
    expect((await http('/probe/member', member, 'x')).json()).toMatchObject({ statusCode: 403, message: 'Informe X-Company-Id válido' });
  });
  it('revogação vale na requisição seguinte, sem relogar (critério 16)', async () => {
    await grantMember(db, accountA, member, LEGACY_COLLABORATOR);
    expect((await http('/probe/customers', member, a1)).statusCode).toBe(200);
    await grantMember(db, accountA, member, []);
    expect((await http('/probe/customers', member, a1)).statusCode).toBe(403);
  });
  it('cada empresa usa o conjunto da própria contratação', async () => {
    await grantMember(db, accountA, member, LEGACY_COLLABORATOR); await grantMember(db, accountB, member, []);
    expect((await http('/probe/customers', member, a1)).statusCode).toBe(200);
    expect((await http('/probe/customers', member, b1)).json()).toMatchObject({ code: 'PERMISSION_DENIED' });
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permission-guards.test.ts -t "CompanyGuard"`. Esperado: FAIL. Por exemplo, "titular…" falha porque `r.actor` é `undefined` (TypeError → 500), e "membro sem permissões…" falha porque recebe 200.

- [x] **Passo 3: implementar**

Em `backend/src/auth/access.guard.ts`:
- troque os imports de `companies`, `companyUsers`, `and`, `eq` e `companyAvailable`, que deixam de ser usados aqui;
- substitua o tipo `RequestContext` e a classe `CompanyGuard` por:

```ts
import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AuthService } from './auth.service.js';
import { DatabaseService } from '../database/database.module.js';
import { allowedWebOrigins } from '../common/origins.js';
import { assertPolicy, type Actor } from '../permissions/actor.js';
import { policyOf } from '../permissions/permission.decorators.js';
import { resolveActor } from '../permissions/permission-resolver.js';

export type RequestContext = FastifyRequest & { userId?: string; companyId?: string; companyIds?: string[]; actor?: Actor };

/** Ponto de entrada registrado nos logs de autorização: método e padrão da rota, sem IDs. */
export const routeEntry = (request: FastifyRequest) => `${request.method} ${request.routeOptions?.url ?? request.url}`;

// AccessGuard: inalterado.

@Injectable()
export class CompanyGuard implements CanActivate {
  private readonly logger = new Logger(CompanyGuard.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<RequestContext>();
    const companyId = request.headers['x-company-id'];
    if (!companyId || Array.isArray(companyId) || !z.uuid().safeParse(companyId).success) throw new ForbiddenException('Informe X-Company-Id válido');
    const actor = await resolveActor(this.database.db, request.userId!, companyId);
    if (!actor) throw new ForbiddenException('Sem acesso à empresa');
    const entry = routeEntry(request);
    const policy = policyOf(context.getHandler());
    if (!policy) {
      this.logger.error({ event: 'permission_policy_missing', entry });
      throw new ForbiddenException('Rota sem política de permissão');
    }
    assertPolicy(actor, policy, entry);
    request.companyId = companyId;
    request.actor = actor;
    return true;
  }
}
```

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/permission-guards.test.ts -t "CompanyGuard"`. Esperado: PASS (9 testes).

- [x] **Passo 5: ajuste conhecido em `emails.test.ts` (Spec 4.11)**

Em `backend/tests/emails.test.ts:173`, a linha
```ts
expect((await http('GET', `/emails/${queued.id}`, undefined, collaborator)).statusCode).toBe(404);
```
passa a ser
```ts
expect((await http('GET', `/emails/${queued.id}`, undefined, collaborator)).json()).toMatchObject({ statusCode: 403, code: 'ACCOUNT_OWNER_REQUIRED' });
```

- [x] **Passo 6: regressão completa**

Rodar `npm run backend:test`. Esperado: tudo verde, exceto `permission-guards.test.ts -t "CompanyGuardScope"`, que ainda não existe.

Os únicos ajustes permitidos em suítes existentes são:
1. **Mensagem legada:** a suíte esperava 403 com o **texto** legado de uma negação que agora acontece no guard. Troque só a asserção de texto por `code: 'PERMISSION_DENIED'` e mantenha o 403.
2. **Fixture faltante:** falta `grantLegacyMembers` num seed não listado na 2.9. Acrescente a chamada logo após o insert de `companyUsers`.

Qualquer outra falha é motivo para parar e reportar como *Planejamento*, com o nome do caso e a resposta recebida.

- [x] **Passo 7: verificar e deixar no working tree.**

Rodar `npm run backend:typecheck`. Esperado: sem erros.

### Tarefa 2.11: `CompanyScopeGuard` por permissão, empresa a empresa

**Arquivos:**
- Alterar: `backend/src/auth/company-scope.guard.ts`
- Teste: `backend/tests/permission-guards.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

Acrescente ao fim de `backend/tests/permission-guards.test.ts`:
```ts
describe('CompanyScopeGuard', () => {
  it('companies=all mantém só empresas onde a permissão declarada vale (critérios 11 e 21)', async () => {
    await grantMember(db, accountA, member, LEGACY_COLLABORATOR); await grantMember(db, accountB, member, []);
    const res = await http('/probe-scope?companies=all', member);
    expect(res.statusCode).toBe(200);
    expect(res.json().companyIds).toEqual([a1, a2].sort());
  });
  it('companyIds com empresa sem a permissão devolve 403 PERMISSION_DENIED (falha fechada)', async () => {
    await grantMember(db, accountA, member, LEGACY_COLLABORATOR); await grantMember(db, accountB, member, []);
    expect((await http(`/probe-scope?companyIds=${a1},${b1}`, member)).json()).toMatchObject({ statusCode: 403, code: 'PERMISSION_DENIED', permission: 'crm.access' });
    expect((await http(`/probe-scope?companyIds=${a1}`, member)).json()).toEqual({ companyIds: [a1] });
  });
  it('all sem nenhuma empresa permitida devolve 403 PERMISSION_DENIED', async () => {
    await grantMember(db, accountA, member, []); await grantMember(db, accountB, member, []);
    expect((await http('/probe-scope?companies=all', member)).json()).toMatchObject({ code: 'PERMISSION_DENIED' });
  });
  it('empresa sem vínculo e usuário sem empresas mantêm a mensagem atual', async () => {
    await grantMember(db, accountA, member, LEGACY_COLLABORATOR);
    expect((await http(`/probe-scope?companyIds=${a1},${randomUUID()}`, member)).json()).toMatchObject({ statusCode: 403, message: 'Sem acesso a uma ou mais empresas selecionadas' });
    const [lonely] = (await db.insert(s.users).values({ name: 'Sem empresa', email: `${randomUUID()}@example.test` }).returning()).map(u => u.id);
    expect((await http('/probe-scope?companies=all', lonely)).json()).toMatchObject({ statusCode: 403, message: 'Sem acesso a uma ou mais empresas selecionadas' });
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permission-guards.test.ts -t "CompanyScopeGuard"`. Esperado: FAIL. O primeiro caso devolve `[a1, a2, b1]` e o segundo devolve 200.

- [x] **Passo 3: implementar**

Substitua o corpo de `backend/src/auth/company-scope.guard.ts` a partir dos imports. `MAX_SCOPE_COMPANIES`, `companyIdsSchema` e `companyScopeSchema` ficam como estão.

```ts
import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { z } from 'zod';
import { parseInput } from '../common/validate.js';
import { DatabaseService } from '../database/database.module.js';
import { assertPolicy, denialOf } from '../permissions/actor.js';
import { policyOf } from '../permissions/permission.decorators.js';
import { resolveMemberships } from '../permissions/permission-resolver.js';
import { routeEntry, type RequestContext } from './access.guard.js';

// MAX_SCOPE_COMPANIES, companyIdsSchema e companyScopeSchema: inalterados.

/**
 * Resolve e autoriza no servidor, a cada requisição, as empresas de uma leitura consolidada.
 * A permissão declarada na rota é avaliada empresa a empresa (Spec 7.1):
 * - em `all`, ficam só as permitidas;
 * - em `companyIds`, qualquer empresa sem vínculo ou sem permissão gera 403.
 * Somente para rotas GET; escritas continuam com CompanyGuard.
 */
@Injectable()
export class CompanyScopeGuard implements CanActivate {
  private readonly logger = new Logger(CompanyScopeGuard.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<RequestContext>();
    const query = (request.query ?? {}) as Record<string, unknown>;
    const scope = parseInput(companyScopeSchema, Object.fromEntries(['companies', 'companyIds'].filter(key => key in query).map(key => [key, query[key]])));
    const requested = 'companyIds' in scope ? scope.companyIds : null;
    const entry = routeEntry(request);
    const policy = policyOf(context.getHandler());
    if (!policy || policy.kind === 'owner') {
      this.logger.error({ event: 'permission_policy_missing', entry });
      throw new ForbiddenException('Rota sem política de permissão');
    }
    const memberships = await resolveMemberships(this.database.db, request.userId!, requested ?? 'all');
    if (requested ? memberships.length !== requested.length : memberships.length === 0) {
      this.logger.warn({ event: 'sales_overview_scope_denied', userId: request.userId, mode: requested ? 'ids' : 'all', requested: requested?.length ?? null, authorized: memberships.length });
      throw new ForbiddenException('Sem acesso a uma ou mais empresas selecionadas');
    }
    const allowed = memberships.filter(m => denialOf(m.actor, policy) === null);
    const denied = memberships.find(m => denialOf(m.actor, policy) !== null);
    if (denied && (requested || allowed.length === 0)) assertPolicy(denied.actor, policy, entry);
    if (allowed.length > MAX_SCOPE_COMPANIES) {
      this.logger.warn({ event: 'sales_overview_scope_too_large', userId: request.userId, authorized: allowed.length });
      throw new BadRequestException(`Selecione até ${MAX_SCOPE_COMPANIES} empresas`);
    }
    request.companyIds = allowed.map(m => m.actor.companyId);
    return true;
  }
}
```

Mantenha o `import { z } from 'zod'` só se o schema do arquivo ainda o usar (ele usa). A ordem dos `companyIds` vem do resolvedor, por `companyId`, e é a mesma do `.sort()` anterior.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/permission-guards.test.ts`. Esperado: PASS (13 testes).
- `npm run test -w backend -- tests/sales-overview.test.ts`. Esperado: PASS, porque os membros do seed receberam o conjunto Colaborador, que inclui `sales.access`.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 2.12: Fitness 2 (zero permissão em todas as rotas) e fechamento da etapa

**Arquivos:**
- Alterar: `backend/tests/permission-fitness.test.ts`

- [x] **Passo 1: escrever o teste**

Acrescente ao fim de `backend/tests/permission-fitness.test.ts`. Inclua `SignJWT` de `jose`, `testAccount` de `./account-fixture.js` e `grantMember` de `./permission-fixtures.js` nos imports.

```ts
describe('fitness 2: zero permissão', () => {
  let zero: string, company: string, token: string;
  beforeAll(async () => {
    const [owner, member] = (await db.insert(s.users).values(['Titular', 'Zero'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
    const account = await testAccount(db, owner);
    [company] = (await db.insert(s.companies).values({ accountId: account, name: 'Empresa' }).returning()).map(c => c.id);
    await db.insert(s.companyUsers).values([{ companyId: company, userId: owner, role: 'OWNER' }, { companyId: company, userId: member, role: 'COLLABORATOR' }]);
    await grantMember(db, account, member, []);
    zero = member;
    token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(zero).setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime('10m').sign(new TextEncoder().encode(secret));
  });
  it('membro sem nenhuma permissão recebe 403 em toda rota com permissão declarada (critério 15)', async () => {
    const failures: string[] = [];
    for (const route of guardedRoutes()) {
      if (!route.policy || route.policy.kind === 'member') continue;
      const url = route.path.replace(/:[A-Za-z]+/g, () => randomUUID()) + (route.scope ? '?companies=all' : '');
      const res = await app.inject({ method: route.method as 'GET', url, headers: { authorization: `Bearer ${token}`, 'x-company-id': company } });
      const expected = route.policy.kind === 'owner' ? 'ACCOUNT_OWNER_REQUIRED' : 'PERMISSION_DENIED';
      if (res.statusCode !== 403 || res.json().code !== expected) failures.push(`${route.method} ${route.path} -> ${res.statusCode} ${res.body.slice(0, 120)}`);
    }
    expect(failures).toEqual([]);
  });
});
```

O guard roda antes do handler e do `parseInput`. Por isso nenhuma rota precisa de corpo ou parâmetros válidos.

- [x] **Passo 2: rodar**

Rodar `npm run test -w backend -- tests/permission-fitness.test.ts`. Esperado: PASS (fitness 1 e 2).

Se alguma rota aparecer em `failures` com 200/4xx diferente de 403, o decorator dela está errado ou ausente. Corrija a tabela da tarefa 2.5–2.8 correspondente, sem mudar o teste.

- [x] **Passo 3: provar a detecção**

Troque temporariamente o decorator de `GET /customers` por `@AnyMember()` e rode o fitness. Esperado: o fitness 2 continua passando, porque a rota sai da varredura. Agora troque por `@RequirePermission('customers.access')` com o guard sem `assertPolicy` (comente a linha). Esperado: o fitness 2 falha com `GET /customers -> 200`. Restaure as duas mudanças e confirme PASS.

- [x] **Passo 4: fechamento da etapa**

Rodar:
- `npm run backend:test`. Esperado: tudo verde.
- `npm run typecheck` e `npm run permissions:test`. Esperado: verdes.

- [x] **Passo 5: verificar e deixar no working tree.**

**Fechamento da Etapa 2, para o Revisor:**
- conferir cada tabela das tarefas 2.5–2.8 contra a coluna "Cobre" da Spec 4 e contra D19;
- confirmar que nenhuma rota sob os guards ficou sem política;
- confirmar que `Actor` não expõe `roleLabel`;
- confirmar que o resolvedor é chamado sem provider Nest;
- confirmar que os logs `permission_denied`, `permission_row_missing` e `permission_policy_missing` não carregam dados pessoais.

---

## Etapa 3 — Empresa e `/companies`

**Cobre:** Spec 8.1, 4.10, D2, D19 (Empresa) e 7.2 (`companies/company-access.ts` substituído).
**Critérios:** 1 (leitura das permissões do titular), 2 (rótulo sem efeito) e 16 (leitura sempre do banco).
**Ao final:** `GET /companies` e `/companies/current` expõem `roleLabel`, `accountOwner` e `permissions`, e `role` (legado) passa a ser igual a `roleLabel`. Alterar a empresa e a foto passa a depender só de `company.edit`. Nenhuma lista de papéis sobra em `companies/`.

### Tarefa 3.1: Apresentação das permissões e revalidação em transação

**Arquivos:**
- Alterar: `backend/src/permissions/permission-resolver.ts`
- Teste: `backend/tests/permission-resolver.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

Acrescente ao `describe('resolvedor')`, importando `presentMembership` e `requireMembershipPermission` do resolvedor, `ALL_PERMISSIONS` de `@gestaonf/permissions` e `PermissionDeniedException` de `../src/permissions/actor.js`:
```ts
it('presentMembership devolve o contrato da Spec 8.1, com permissões na ordem do catálogo', async () => {
  await grantMember(db, accountA, member, [...LEGACY_COLLABORATOR].reverse());
  const [asMember] = await resolveMemberships(db, member, [a1]);
  expect(presentMembership(asMember)).toEqual({ roleLabel: 'COLLABORATOR', accountOwner: false, permissions: [...LEGACY_COLLABORATOR], role: 'COLLABORATOR' });
  const [asOwner] = await resolveMemberships(db, owner, [a1]);
  expect(presentMembership(asOwner)).toEqual({ roleLabel: 'OWNER', accountOwner: true, permissions: [...ALL_PERMISSIONS], role: 'OWNER' });
});
it('requireMembershipPermission revalida vínculo e permissão dentro da transação', async () => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  await grantMember(db, accountA, member, ['company.access', 'company.edit']);
  await db.transaction(async tx => {
    expect((await requireMembershipPermission(tx, member, a1, 'company.edit', 'PATCH /companies/current')).roleLabel).toBe('COLLABORATOR');
  });
  await grantMember(db, accountA, member, ['company.access']);
  await expect(db.transaction(tx => requireMembershipPermission(tx, member, a1, 'company.edit', 'PATCH /companies/current'))).rejects.toBeInstanceOf(PermissionDeniedException);
  await expect(requireMembershipPermission(db, member, randomUUID(), 'company.edit', 'x')).rejects.toThrow('Sem acesso à empresa');
});
```
`LEGACY_COLLABORATOR` está em ordem de catálogo. Gravar a lista invertida prova que `presentMembership` reordena.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permission-resolver.test.ts -t "presentMembership|requireMembershipPermission"`. Esperado: FAIL com "presentMembership is not a function".

- [x] **Passo 3: implementar**

Acrescente a `backend/src/permissions/permission-resolver.ts`, unindo os imports aos existentes:
```ts
import { ForbiddenException } from '@nestjs/common';
import { sortByCatalog, type PermissionKey } from '@gestaonf/permissions';
import { requirePermission } from './actor.js';

/** Forma pública das permissões efetivas (Spec 8.1). `role` é o campo legado, removido na contração (Spec 6.4). */
export function presentMembership(membership: ResolvedMembership) {
  return {
    roleLabel: membership.roleLabel,
    accountOwner: membership.actor.accountOwner,
    permissions: sortByCatalog(membership.actor.permissions),
    role: membership.roleLabel,
  };
}

/**
 * Revalida, dentro da transação de escrita, o vínculo ativo e a permissão.
 * Fecha a janela entre o guard e a escrita para operações com trava.
 */
export async function requireMembershipPermission(db: AccountDb, userId: string, companyId: string, key: PermissionKey, entry: string): Promise<ResolvedMembership> {
  const [membership] = await resolveMemberships(db, userId, [companyId]);
  if (!membership) throw new ForbiddenException('Sem acesso à empresa');
  requirePermission(membership.actor, key, entry);
  return membership;
}
```

> Nota: na Tarefa 6.1, esta função passa a delegar para `requireMembershipPolicy` (uma ou várias chaves), sem mudar o contrato.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/permission-resolver.test.ts`. Esperado: PASS (9 testes).

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 3.2: `/companies` com permissões efetivas e `PATCH /companies/current` por `company.edit`

**Arquivos:**
- Alterar: `backend/src/companies/companies.service.ts` e `backend/tests/company-logo.test.ts`

- [x] **Passo 1: preparar o arquivo de teste**

Em `backend/tests/company-logo.test.ts`:
- declare `let accountId: string;` junto das demais variáveis de módulo;
- no `beforeEach`, troque `const accountId = await testAccount(db, owner);` por `accountId = await testAccount(db, owner);`;
- acrescente aos imports `grantMember` e `LEGACY_COLLABORATOR` (de `./permission-fixtures.js`) e `ALL_PERMISSIONS` (de `@gestaonf/permissions`).

- [x] **Passo 2: escrever o teste que falha**

No caso `it('GET /companies inclui logoId e PATCH continua exigindo OWNER/ADMIN', …)` (linha 114):
- o título passa a ser `'GET /companies inclui logoId e PATCH exige company.edit'`;
- a asserção `expect(updated.json()).toMatchObject({ logoId: null, role: 'ADMIN' });` passa a ser:
  ```ts
  expect(updated.json()).toMatchObject({ logoId: null, role: 'MANAGER', roleLabel: 'MANAGER', accountOwner: false });
  ```
  O ADMIN legado migra com o rótulo Gerente (Spec 6.1).

Acrescente após esse `describe`:
```ts
describe('empresas: permissões efetivas (Spec 8.1)', () => {
  const pick = async (userId: string, companyId: string) =>
    (await http('GET', '/companies', undefined, userId, null)).json().find((c: { id: string }) => c.id === companyId);
  it('GET /companies traz rótulo, titularidade e permissões; role legado = roleLabel', async () => {
    expect(await pick(owner, company)).toMatchObject({ roleLabel: 'OWNER', accountOwner: true, role: 'OWNER', permissions: [...ALL_PERMISSIONS] });
    expect(await pick(collaborator, company)).toMatchObject({ roleLabel: 'COLLABORATOR', accountOwner: false, role: 'COLLABORATOR', permissions: [...LEGACY_COLLABORATOR] });
    expect(await pick(outsider, companyB)).toMatchObject({ roleLabel: 'OWNER', accountOwner: false, permissions: [...ALL_PERMISSIONS] });
  });
  it('GET /companies/current traz os mesmos campos', async () => {
    const current = await http('GET', '/companies/current', undefined, adminUser);
    expect(current.statusCode).toBe(200);
    expect(current.json()).toMatchObject({ id: company, roleLabel: 'MANAGER', accountOwner: false, role: 'MANAGER', permissions: [...ALL_PERMISSIONS] });
  });
  it('o rótulo não autoriza; a permissão sim (D2 e critério 2)', async () => {
    await grantMember(db, accountId, collaborator, ['company.access', 'company.edit']);
    const byCollaborator = await http('PATCH', '/companies/current', { phone: '11999990000' }, collaborator);
    expect(byCollaborator.statusCode).toBe(200);
    expect(byCollaborator.json()).toMatchObject({ roleLabel: 'COLLABORATOR', permissions: ['company.access', 'company.edit'] });
    await grantMember(db, accountId, adminUser, [], 'OWNER');
    expect((await http('PATCH', '/companies/current', { phone: '11999990001' }, adminUser)).json()).toMatchObject({ statusCode: 403, code: 'PERMISSION_DENIED', permission: 'company.edit' });
    expect(await pick(adminUser, company)).toMatchObject({ roleLabel: 'OWNER', accountOwner: false, permissions: [] });
  });
});
```

- [x] **Passo 3: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/company-logo.test.ts -t "empresas"`. Esperado: FAIL. Por exemplo, `roleLabel` ausente na resposta, e o PATCH do colaborador com `company.edit` devolve 403 pela regra legada.

- [x] **Passo 4: implementar**

Em `backend/src/companies/companies.service.ts`:
- remova o import de `./company-access.js`;
- acrescente:
  ```ts
  import { ALL_PERMISSIONS } from '@gestaonf/permissions';
  import { inArray } from 'drizzle-orm';
  import { presentMembership, requireMembershipPermission, resolveMemberships } from '../permissions/permission-resolver.js';
  ```
  (unindo `inArray` ao import existente de `drizzle-orm`; `exists` deixa de ser usado);
- substitua `list` e `get`:

```ts
  async list(userId: string) {
    const memberships = await resolveMemberships(this.database.db, userId, 'all');
    if (!memberships.length) return [];
    const rows = await this.database.db.select({ id: companies.id, name: companies.name, accountId: companies.accountId, logoId: companies.logoId })
      .from(companies).where(inArray(companies.id, memberships.map(m => m.actor.companyId)));
    const byId = new Map(rows.map(row => [row.id, row]));
    return memberships.flatMap(m => {
      const row = byId.get(m.actor.companyId);
      return row ? [{ ...row, ...presentMembership(m) }] : [];
    });
  }

  async get(companyId: string, userId: string) {
    const [membership] = await resolveMemberships(this.database.db, userId, [companyId]);
    const [company] = membership ? await this.database.db.select().from(companies).where(eq(companies.id, companyId)).limit(1) : [];
    if (!membership || !company) throw new NotFoundException('Empresa não encontrada');
    return { ...company, ...presentMembership(membership) };
  }
```

Em `create`, o retorno passa a ser (quem cria é o titular; `POST /companies` segue restrito a ele por `accounts.companyAccount`):
```ts
    return { ...company, roleLabel: 'OWNER' as const, accountOwner: true, permissions: [...ALL_PERMISSIONS], role: 'OWNER' as const };
```
O insert em `companyUsers` com `role: 'OWNER'` continua até a contração (Spec 5.3).

Em `update`:
- remova a linha `if (!isCompanyManagerRole(current.role)) …` e a linha `const allowed = companyManagerQuery(…)`;
- dentro da transação, logo após o `SELECT id FROM companies WHERE id = ${companyId} FOR UPDATE`, acrescente:
  ```ts
        const membership = await requireMembershipPermission(tx, userId, companyId, 'company.edit', 'PATCH /companies/current');
  ```
- troque o `.where(and(eq(companies.id, companyId), eq(companies.status, 'ACTIVE'), exists(allowed)))` por `.where(and(eq(companies.id, companyId), eq(companies.status, 'ACTIVE')))`;
- faça a transação devolver `{ updated, membership }` em vez do array: troque `return tx.update(…).returning();` por:
  ```ts
        const [updated] = await tx.update(companies).set({ ...input, updatedAt: new Date() })
          .where(and(eq(companies.id, companyId), eq(companies.status, 'ACTIVE'))).returning();
        return { updated, membership };
  ```
- após a transação:
  ```ts
    const { updated, membership } = result;
    if (!updated) throw new NotFoundException('Empresa não encontrada');
    return { ...updated, ...presentMembership(membership) };
  ```
  com `const result = await this.database.db.transaction(…)` no lugar de `const [updated] = …`.

A trava da empresa vem antes da revalidação. É a mesma ordem de `company-logo.service.ts` (`setLogo`), o que evita deadlock entre os dois fluxos.

- [x] **Passo 5: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/company-logo.test.ts -t "empresas"`. Esperado: PASS (4 testes).
- `npm run backend:typecheck`. Esperado: sem erros em `companies.service.ts`. Se o typecheck acusar `role` em outro arquivo que lia `get().role`, troque a leitura por `roleLabel` só se for apresentação. Se for decisão de acesso, pare e reporte.

- [x] **Passo 6: verificar e deixar no working tree.**

### Tarefa 3.3: Foto da empresa por `company.edit` e remoção de `company-access.ts`

**Arquivos:**
- Alterar: `backend/src/companies/company-logo.service.ts` e `backend/tests/company-logo.test.ts`
- Excluir: `backend/src/companies/company-access.ts`

- [x] **Passo 1: escrever o teste que falha**

Em `backend/tests/company-logo.test.ts`, no caso `it('outro criador ou outra empresa recebe 404; papel rebaixado recebe 403', …)` (linha 239):
- o título passa a ser `'outro criador ou outra empresa recebe 404; permissão revogada recebe 403'`;
- a linha
  ```ts
  await db.update(s.companyUsers).set({ role: 'COLLABORATOR' }).where(and(eq(s.companyUsers.companyId, company), eq(s.companyUsers.userId, adminUser)));
  ```
  passa a ser:
  ```ts
  await grantMember(db, accountId, adminUser, LEGACY_COLLABORATOR);
  ```

Acrescente ao `describe('foto da empresa: reserva')`:
```ts
it('colaborador com company.edit reserva, conclui e associa a foto (o papel legado não decide)', async () => {
  await grantMember(db, accountId, collaborator, ['company.access', 'company.edit']);
  const reserved = await reserve(png, collaborator);
  expect(reserved.statusCode).toBe(201);
  const [row] = await db.select().from(s.companyLogoFiles).where(eq(s.companyLogoFiles.id, reserved.json().file.id));
  objects.set(row.stagingKey, { body: png, mimeType: 'image/png' });
  expect((await http('POST', `/companies/current/logo/uploads/${row.id}/complete`, {}, collaborator)).statusCode).toBe(200);
  const set = await http('PUT', '/companies/current/logo', { logoId: row.id }, collaborator);
  expect(set.statusCode).toBe(200);
  expect(set.json()).toMatchObject({ logoId: row.id, roleLabel: 'COLLABORATOR', role: 'COLLABORATOR' });
});
```
Os casos 248 ("COLLABORATOR e MANAGER recebem 403 na finalização…"), 354 e 377 continuam valendo sem mudança, porque os conjuntos migrados de Colaborador e Gerente não têm `company.edit` (Spec 6.1).

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/company-logo.test.ts -t "colaborador com company.edit"`. Esperado: FAIL, com 403 na reserva vindo de `assertCompanyManager`.

- [x] **Passo 3: implementar**

Em `backend/src/companies/company-logo.service.ts`:
- troque `import { assertCompanyManager } from './company-access.js';` por:
  ```ts
  import { presentMembership, requireMembershipPermission } from '../permissions/permission-resolver.js';
  ```
- em `begin`: troque `await assertCompanyManager(tx, ctx.companyId, ctx.userId);` por
  ```ts
  await requireMembershipPermission(tx, ctx.userId, ctx.companyId, 'company.edit', 'POST /companies/current/logo/uploads');
  ```
- em `complete`: troque a mesma linha por
  ```ts
  await requireMembershipPermission(tx, ctx.userId, ctx.companyId, 'company.edit', 'POST /companies/current/logo/uploads/:id/complete');
  ```
- em `setLogo`: troque `const { role } = await assertCompanyManager(tx, ctx.companyId, ctx.userId);` por
  ```ts
  const membership = await requireMembershipPermission(tx, ctx.userId, ctx.companyId, 'company.edit', 'PUT /companies/current/logo');
  ```
  Nos dois `return` internos da transação, troque `role` por `membership`, e o retorno final por:
  ```ts
  return { ...outcome.company, ...presentMembership(outcome.membership) };
  ```

Exclua `backend/src/companies/company-access.ts`. Rode `rg "company-access|COMPANY_MANAGER_ROLES|isCompanyManagerRole|assertCompanyManager" backend/src`. Esperado: nenhuma ocorrência.

Nos dois `@ApiOperation` de `company-logo.controller.ts` que dizem "(OWNER/ADMIN)", troque o sufixo por "(exige company.edit)".

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/company-logo.test.ts`. Esperado: PASS (todos).
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: fechamento da etapa**

Rodar `npm run backend:test`. Esperado: tudo verde.

- [x] **Passo 6: verificar e deixar no working tree.**

**Fechamento da Etapa 3, para o Revisor:**
- conferir o contrato da Spec 8.1 (`roleLabel`, `accountOwner`, `permissions` em ordem de catálogo, `role` legado);
- confirmar que nenhuma decisão em `companies/` lê `company_users.role`;
- confirmar a ordem das travas (empresa → revalidação → arquivos) igual nos dois serviços.

---

## Etapa 4 — Clientes, Serviços e Relatórios

**Cobre:** Spec 4.1, 4.2, 4.8, 7.2 (`CustomersService.update`, `ServicesService.update`, `ReportsReadService`, exportação de clientes) e 9 (regras de domínio aplicadas também ao Nero, pelos métodos `*InTx` com `ctx.actor`).
**Critérios:** 4 (API e Nero na parte de domínio) e 31.

**Decisão desta etapa:** o `Actor` entra no `ExecutionContext` do Nero já aqui (Tarefa 4.1), porque os métodos `*InTx` passam a recebê-lo e as ferramentas do Nero os chamam. `role`, `allowed(ctx)` e `nero-policy.ts` continuam até a Etapa 8, que troca a permissão das ferramentas.

### Tarefa 4.1: `actor` no `ExecutionContext` do Nero

**Arquivos:**
- Alterar: `backend/src/assistant/execution-context.ts`
- Teste: `backend/tests/nero-company-links.test.ts` (regressão)

- [x] **Passo 1: implementar**

Em `backend/src/assistant/execution-context.ts`:
```ts
import type { Actor } from '../permissions/actor.js';
import { resolveActor } from '../permissions/permission-resolver.js';

export type ExecutionContext = {
  channel: 'WHATSAPP';
  userId: string;
  companyId: string;
  companyLinkId: string;
  companyName: string;
  companyCount: number;
  linkId: string;
  conversationId: string;
  runId: string;
  role: CompanyRole; // legado; removido na Etapa 8
  actor: Actor;
  timezone: string;
  today: string;
};

export async function loadExecutionContext(db: DbExecutor, base: Omit<ExecutionContext, 'role' | 'actor' | 'timezone' | 'today'>): Promise<ExecutionContext | null> {
  const actor = await resolveActor(db, base.userId, base.companyId);
  if (!actor) return null;
  const [row] = await db.select({ role: companyUsers.role, timezone: companies.timezone }).from(companyUsers)
    .innerJoin(companies, eq(companies.id, companyUsers.companyId))
    .where(and(eq(companyUsers.companyId, base.companyId), eq(companyUsers.userId, base.userId), eq(companyUsers.status, 'ACTIVE'))).limit(1);
  if (!row) return null;
  return { ...base, role: row.role as CompanyRole, actor, timezone: row.timezone, today: localDate(row.timezone) };
}
```
`resolveActor` também exige empresa e contratação disponíveis. Isso é mais restrito que a consulta atual e coerente com o `CompanyGuard`: uma contratação indisponível já não abre a empresa no sistema.

- [x] **Passo 2: rodar**

Rodar:
- `npm run backend:typecheck`. Esperado: sem erros (nenhum teste monta `ExecutionContext` à mão).
- `npm run test -w backend -- tests/nero-company-links.test.ts`. Esperado: PASS. Se falhar por membro não titular sem linha em `account_members`, acrescente `await grantLegacyMembers(db);` (de `./permission-fixtures.js`) logo após cada `db.insert(schema.companyUsers)` desse arquivo (linhas 97 e 162) e rode de novo.

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 4.2: Clientes, edição × situação (`customers.edit` / `customers.deactivate`)

**Arquivos:**
- Alterar: `backend/src/customers/customers.service.ts`, `backend/src/customers/customers.controller.ts` e `backend/src/assistant/tools/customer-operations.ts`
- Criar: `backend/tests/catalog-permissions.test.ts`

- [x] **Passo 1: escrever o teste que falha**

`backend/tests/catalog-permissions.test.ts`:
```ts
import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Global, Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { SignJWT } from 'jose';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import type { PermissionKey } from '@gestaonf/permissions';
import { DatabaseService } from '../src/database/database.module.js';
import { CustomersModule } from '../src/customers/customers.module.js';
import { ServicesModule } from '../src/services/services.module.js';
import { testAccount } from './account-fixture.js';
import { grantMember } from './permission-fixtures.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_catperm_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const secret = 'catalog-isolated-test-secret-with-at-least-32-characters';
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>, app: NestFastifyApplication;
let owner: string, member: string, account: string, company: string, customer: string, service: string;
@Global() @Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] }) class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, CustomersModule, ServicesModule] }) class TestAppModule {}

async function http(method: 'PATCH' | 'DELETE', url: string, body?: unknown, userId = member) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime('5m').sign(new TextEncoder().encode(secret));
  return app.inject({ method, url, headers: { authorization: `Bearer ${token}`, 'x-company-id': company, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(body !== undefined ? { payload: JSON.stringify(body) } : {}) });
}
const as = (permissions: PermissionKey[]) => grantMember(db, account, member, permissions);

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  for (const m of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of m.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
  vi.stubEnv('JWT_SECRET', secret);
  app = await NestFactory.create<NestFastifyApplication>(TestAppModule, new FastifyAdapter(), { logger: false });
  await app.init(); await app.getHttpAdapter().getInstance().ready();
}, 60_000);
beforeEach(async () => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  await client.unsafe('TRUNCATE TABLE users, accounts CASCADE');
  [owner, member] = (await db.insert(s.users).values(['Titular', 'Membro'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
  account = await testAccount(db, owner);
  [company] = (await db.insert(s.companies).values({ accountId: account, name: 'Empresa' }).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([{ companyId: company, userId: owner, role: 'OWNER' }, { companyId: company, userId: member, role: 'COLLABORATOR' }]);
  [customer] = (await db.insert(s.customers).values({ companyId: company, kind: 'PF', name: 'Cliente', countryCode: 'BR' }).returning()).map(c => c.id);
  [service] = (await db.insert(s.services).values({ companyId: company, name: 'Consultoria', suggestedUnitPrice: '100.00' }).returning()).map(r => r.id);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (app) await app.close(); if (client) await client.end();
  if (admin) {
    if (!/^gestaonf_catperm_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido');
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin.end();
  }
  vi.unstubAllEnvs();
});

describe('clientes: edição × situação (Spec 4.1)', () => {
  const row = async () => (await db.select().from(s.customers).where(eq(s.customers.id, customer)))[0];
  it('só desativar: muda a situação, não muda dados', async () => {
    await as(['customers.access', 'customers.deactivate']);
    expect((await http('PATCH', `/customers/${customer}`, { status: 'INACTIVE' })).statusCode).toBe(200);
    expect((await http('PATCH', `/customers/${customer}`, { name: 'Outro' })).json()).toMatchObject({ code: 'PERMISSION_DENIED', permission: 'customers.edit' });
    expect((await row()).name).toBe('Cliente');
    expect((await http('PATCH', `/customers/${customer}`, { status: 'ACTIVE' })).statusCode).toBe(200);
  });
  it('só alterar: muda dados com a situação igual, mas não muda a situação', async () => {
    await as(['customers.access', 'customers.edit']);
    expect((await http('PATCH', `/customers/${customer}`, { name: 'Novo', status: 'ACTIVE' })).statusCode).toBe(200);
    expect((await http('PATCH', `/customers/${customer}`, { status: 'INACTIVE' })).json()).toMatchObject({ code: 'PERMISSION_DENIED', permission: 'customers.deactivate' });
    expect((await row())).toMatchObject({ name: 'Novo', status: 'ACTIVE' });
    expect((await http('DELETE', `/customers/${customer}`)).json()).toMatchObject({ permission: 'customers.deactivate' });
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/catalog-permissions.test.ts -t "clientes"`. Esperado: FAIL. Hoje o PATCH com `name` passa com só `customers.deactivate` (a rota aceita qualquer das duas chaves), e o PATCH com `status` passa com só `customers.edit`.

- [x] **Passo 3: implementar**

Em `backend/src/customers/customers.service.ts`, acrescente os imports e a regra única:
```ts
import { requirePermission, type Actor } from '../permissions/actor.js';

/** Única regra de quem altera o quê no cliente (Spec 4.1 e 7.2): situação × demais dados. */
function requireCustomerChange(actor: Actor, before: { status: string }, input: UpdateCustomer, entry: string) {
  const { status, ...fields } = input;
  if (status !== undefined && status !== before.status) requirePermission(actor, 'customers.deactivate', entry);
  if (Object.keys(fields).length > 0) requirePermission(actor, 'customers.edit', entry);
}
```

Troque as assinaturas e o início de `updateInTx`/`update`:
```ts
  async updateInTx(db: DatabaseService['db'] | Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0], actor: Actor, id: string, input: UpdateCustomer, entry: string) {
    const companyId = actor.companyId;
    const [existing] = await db.select().from(customers).where(and(eq(customers.companyId, companyId), eq(customers.id, id))).for('update');
    if (!existing) throw new NotFoundException('Cliente não encontrado');
    requireCustomerChange(actor, existing, input, entry);
    // (restante do método sem mudança)
  }

  async update(actor: Actor, id: string, input: UpdateCustomer, entry: string) {
    return (await this.database.db.transaction((tx) => this.updateInTx(tx, actor, id, input, entry))).after;
  }
```

Em `backend/src/customers/customers.controller.ts`, no `update` (com `routeEntry` importado de `../auth/access.guard.js`):
```ts
    return this.customers.update(request.actor!, parseInput(customerIdSchema, id), parseInput(updateCustomerSchema, body), routeEntry(request));
```

Em `backend/src/assistant/tools/customer-operations.ts:34`:
```ts
      const { before, after } = await customers.updateInTx(tx, ctx.actor, args.id, args.alteracoes, 'tool:alterar_cliente');
```
`ctx.actor.companyId` é a mesma empresa do contexto, então o Nero passa pela mesma regra de domínio (Spec 9, "idem no Nero").

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/catalog-permissions.test.ts -t "clientes"`. Esperado: PASS (2 testes).
- `npm run backend:typecheck` e `npm run test -w backend -- tests/nero-company-links.test.ts`. Esperado: verdes.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 4.3: Serviços, edição × preço × situação

**Arquivos:**
- Alterar: `backend/src/services/services.service.ts`, `backend/src/services/services.controller.ts` e `backend/src/assistant/tools/service-operations.ts`
- Teste: `backend/tests/catalog-permissions.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

Acrescente a `backend/tests/catalog-permissions.test.ts`:
```ts
describe('serviços: edição × preço × situação (Spec 4.2)', () => {
  const row = async () => (await db.select().from(s.services).where(eq(s.services.id, service)))[0];
  it('sem edit_price: altera dados e reenvia o mesmo preço, mas não muda o preço', async () => {
    await as(['services.access', 'services.edit']);
    expect((await http('PATCH', `/services/${service}`, { name: 'Consultoria plus', suggestedUnitPrice: '100' })).statusCode).toBe(200);
    expect((await http('PATCH', `/services/${service}`, { suggestedUnitPrice: '150.00' })).json()).toMatchObject({ code: 'PERMISSION_DENIED', permission: 'services.edit_price' });
    expect((await http('PATCH', `/services/${service}`, { suggestedUnitPrice: null })).json()).toMatchObject({ permission: 'services.edit_price' });
    expect(await row()).toMatchObject({ name: 'Consultoria plus', suggestedUnitPrice: '100.00' });
  });
  it('com edit_price: muda o preço', async () => {
    await as(['services.access', 'services.edit', 'services.edit_price']);
    expect((await http('PATCH', `/services/${service}`, { suggestedUnitPrice: '150.00' })).statusCode).toBe(200);
    expect((await row()).suggestedUnitPrice).toBe('150.00');
  });
  it('situação exige services.deactivate; só desativar não altera dados', async () => {
    await as(['services.access', 'services.edit']);
    expect((await http('PATCH', `/services/${service}`, { status: 'INACTIVE' })).json()).toMatchObject({ permission: 'services.deactivate' });
    await as(['services.access', 'services.deactivate']);
    expect((await http('PATCH', `/services/${service}`, { status: 'INACTIVE' })).statusCode).toBe(200);
    expect((await http('PATCH', `/services/${service}`, { name: 'X' })).json()).toMatchObject({ permission: 'services.edit' });
    expect(await row()).toMatchObject({ status: 'INACTIVE', name: 'Consultoria' });
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/catalog-permissions.test.ts -t "serviços"`. Esperado: FAIL. O preço muda sem `services.edit_price`, e a situação muda sem `services.deactivate`.

- [x] **Passo 3: implementar**

Em `backend/src/services/services.service.ts`:
```ts
import { requirePermission, type Actor } from '../permissions/actor.js';

const samePrice = (next: string | null, current: string | null) =>
  next === null || current === null ? next === current : Number(next) === Number(current);

/** Única regra de quem altera o quê no serviço (Spec 4.2 e 7.2): preço, situação e demais dados. */
function requireServiceChange(actor: Actor, before: { status: string; suggestedUnitPrice: string | null }, input: UpdateService, entry: string) {
  const { status, suggestedUnitPrice, ...fields } = input;
  if (status !== undefined && status !== before.status) requirePermission(actor, 'services.deactivate', entry);
  if (suggestedUnitPrice !== undefined && !samePrice(suggestedUnitPrice, before.suggestedUnitPrice)) requirePermission(actor, 'services.edit_price', entry);
  if (Object.keys(fields).length > 0) requirePermission(actor, 'services.edit', entry);
}
```
O preço do catálogo é `numeric(…, 2)` e chega como string (`'100.00'`). Comparar por `Number` trata `'100'` e `'100.00'` como iguais. Os valores cabem com folga na precisão de `double` (13 dígitos inteiros e 2 decimais, conforme `services.schemas.ts`).

Troque as assinaturas:
```ts
  async updateInTx(db: DatabaseService['db'] | Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0], actor: Actor, id: string, input: UpdateService, entry: string) {
    const companyId = actor.companyId;
    const [existing] = await db.select().from(services).where(and(eq(services.companyId, companyId), eq(services.id, id))).for('update');
    if (!existing) throw new NotFoundException('Serviço não encontrado');
    requireServiceChange(actor, existing, input, entry);
    // (restante do método sem mudança)
  }

  async update(actor: Actor, id: string, input: UpdateService, entry: string) {
    return (await this.database.db.transaction((tx) => this.updateInTx(tx, actor, id, input, entry))).after;
  }
```

Em `backend/src/services/services.controller.ts`, no `update`:
```ts
    return this.services.update(request.actor!, parseInput(serviceIdSchema, id), parseInput(updateServiceSchema, body), routeEntry(request));
```

Em `backend/src/assistant/tools/service-operations.ts:34`:
```ts
      const { before, after } = await services.updateInTx(tx, ctx.actor, args.id, args.alteracoes, 'tool:alterar_servico');
```

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/catalog-permissions.test.ts`. Esperado: PASS (5 testes).
- `npm run backend:typecheck` e `npm run test -w backend -- tests/nero-company-links.test.ts`. Esperado: verdes.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 4.4: Mapa tipo de relatório → permissão do módulo, na consulta e nos filtros

**Arquivos:**
- Criar:
  - `packages/permissions/src/reports.ts`
  - `backend/src/reports/report-access.ts`
  - `backend/tests/reports-permissions.test.ts`
- Alterar:
  - `packages/permissions/src/index.ts`
  - `packages/permissions/tests/catalog.test.ts`
  - `backend/src/reports/reports-read.service.ts`
  - `backend/src/reports/reports.controller.ts`
  - `backend/src/assistant/tools/report-tools.ts`

**Decisão (lacuna da Spec, resolvida aqui):**
- Na Spec 4.8, "`options` lista só os tipos permitidos". No código, `GET /reports/options` não lista tipos: ele busca opções de filtro (`customerId`, `serviceId`, `assignedUserId`).
- A intenção, que é não vazar dados de um módulo sem permissão, fica coberta assim:
  - **Tipos:** o mapa tipo→permissão vai para o pacote. O frontend o usa para listar só os tipos permitidos (Etapa 12).
  - **Filtros:** cada campo de `options` exige a permissão do módulo de onde vem o dado. `customerId` exige `customers.access`, `serviceId` exige `services.access` e `assignedUserId` exige `crm.access`.

- [x] **Passo 1: o mapa no pacote, com teste**

`packages/permissions/src/reports.ts`:
```ts
import type { PermissionKey } from './catalog.js';

/** Permissão do módulo de origem exigida por tipo de relatório (Spec 4.8). Fonte única para backend e frontend. */
export const REPORT_PERMISSIONS = {
  'closed-services': 'sales.access',
  'service-receipts': 'finance.access',
  'lead-entries': 'crm.access',
  'loss-rate': 'crm.access',
  'disqualification-rate': 'crm.access',
  meetings: 'agenda.access',
  customers: 'customers.access',
  'service-catalog': 'services.access',
} as const satisfies Record<string, PermissionKey>;
export type ReportPermissionType = keyof typeof REPORT_PERMISSIONS;

/** O tipo `customers` exporta com `customers.export`; os demais com `reports.export` (D18). */
export const reportExportPermission = (type: ReportPermissionType): PermissionKey => type === 'customers' ? 'customers.export' : 'reports.export';

/** Permissão exigida para listar as opções de cada filtro de relatório. Fonte única para backend e frontend. */
export const REPORT_OPTION_PERMISSION = { customerId: 'customers.access', serviceId: 'services.access', assignedUserId: 'crm.access' } as const satisfies Record<string, PermissionKey>;
```

Em `packages/permissions/src/index.ts`, acrescente:
```ts
export { REPORT_OPTION_PERMISSION, REPORT_PERMISSIONS, reportExportPermission } from './reports.js';
export type { ReportPermissionType } from './reports.js';
```

Em `packages/permissions/tests/catalog.test.ts`, acrescente o import de `REPORT_PERMISSIONS` e `reportExportPermission` e o caso:
```ts
it('mapa de relatórios aponta para chaves de acesso do catálogo', () => {
  for (const key of Object.values(REPORT_PERMISSIONS)) expect(key.endsWith('.access')).toBe(true);
  expect(reportExportPermission('customers')).toBe('customers.export');
  expect(reportExportPermission('meetings')).toBe('reports.export');
});
```

Rodar `npm run permissions:test`. Esperado: PASS.

- [x] **Passo 2: escrever o teste do backend que falha**

`backend/tests/reports-permissions.test.ts`:
```ts
import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Global, Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { SignJWT } from 'jose';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import * as s from '@gestaonf/database/schema';
import { REPORT_PERMISSIONS, closure, type PermissionKey } from '@gestaonf/permissions';
import { DatabaseService } from '../src/database/database.module.js';
import { ReportsModule } from '../src/reports/reports.module.js';
import { reportTypes } from '../src/reports/reports.schemas.js';
import { testAccount } from './account-fixture.js';
import { grantMember } from './permission-fixtures.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_repperm_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const secret = 'reports-isolated-test-secret-with-at-least-32-characters';
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>, app: NestFastifyApplication;
let owner: string, member: string, account: string, company: string;
@Global() @Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] }) class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, ReportsModule] }) class TestAppModule {}

const CATALOG = ['customers', 'service-catalog'];
/** Filtros mínimos aceitos por tipo: relatórios de catálogo sem período, os demais com período. */
const query = (type: string) => CATALOG.includes(type) ? '' : '?from=2026-01-01&to=2026-01-31';
async function get(url: string, userId = member) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime('5m').sign(new TextEncoder().encode(secret));
  return app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${token}`, 'x-company-id': company } });
}
const as = (keys: PermissionKey[]) => grantMember(db, account, member, [...closure(keys)]);

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  for (const m of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of m.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
  vi.stubEnv('JWT_SECRET', secret); vi.stubEnv('R2_ENABLED', 'false');
  app = await NestFactory.create<NestFastifyApplication>(TestAppModule, new FastifyAdapter(), { logger: false });
  await app.init(); await app.getHttpAdapter().getInstance().ready();
}, 60_000);
beforeEach(async () => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  await client.unsafe('TRUNCATE TABLE users, accounts CASCADE');
  [owner, member] = (await db.insert(s.users).values(['Titular', 'Membro'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
  account = await testAccount(db, owner);
  [company] = (await db.insert(s.companies).values({ accountId: account, name: 'Empresa' }).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([{ companyId: company, userId: owner, role: 'OWNER' }, { companyId: company, userId: member, role: 'COLLABORATOR' }]);
  await db.insert(s.customers).values({ companyId: company, kind: 'PF', name: 'Ana Cliente', countryCode: 'BR' });
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (app) await app.close(); if (client) await client.end();
  if (admin) {
    if (!/^gestaonf_repperm_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido');
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin.end();
  }
  vi.unstubAllEnvs();
});

describe('relatórios: tipo × módulo (Spec 4.8)', () => {
  it('o mapa do pacote cobre exatamente os tipos do backend', () => {
    expect(Object.keys(REPORT_PERMISSIONS).sort()).toEqual([...reportTypes].sort());
  });
  it.each(Object.entries(REPORT_PERMISSIONS))('%s exige %s além de reports.access', async (type, module) => {
    await as(['reports.access']);
    expect((await get(`/reports/${type}${query(type)}`)).json()).toMatchObject({ statusCode: 403, code: 'PERMISSION_DENIED', permission: module });
    await as(['reports.access', module as PermissionKey]);
    expect((await get(`/reports/${type}${query(type)}`)).statusCode).toBe(200);
  });
  it('opções de filtro exigem o módulo de origem do dado', async () => {
    await as(['reports.access', 'customers.access']);
    expect((await get('/reports/options?field=customerId&search=a&limit=5')).statusCode).toBe(200);
    expect((await get('/reports/options?field=serviceId&search=a&limit=5')).json()).toMatchObject({ permission: 'services.access' });
    expect((await get('/reports/options?field=assignedUserId&search=a&limit=5')).json()).toMatchObject({ permission: 'crm.access' });
  });
});
```

Se algum tipo devolver 400 por regra de filtros do `ReportsReadService.validate`, ajuste no teste só a função `query` daquele tipo, para a combinação mínima aceita por `validate`. Não mude o serviço.

- [x] **Passo 3: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/reports-permissions.test.ts`. Esperado: FAIL, porque hoje cada tipo responde 200 só com `reports.access`.

- [x] **Passo 4: implementar a regra única**

`backend/src/reports/report-access.ts`:
```ts
import { REPORT_PERMISSIONS, reportExportPermission, type PermissionKey } from '@gestaonf/permissions';
import { requirePermission, type Actor } from '../permissions/actor.js';
import type { ReportType } from './reports.schemas.js';

/** Força em tempo de compilação que o pacote cubra todo tipo do backend. */
const MODULE_PERMISSION: Readonly<Record<ReportType, PermissionKey>> = REPORT_PERMISSIONS;
export { REPORT_OPTION_PERMISSION } from '@gestaonf/permissions';

/** Ver um relatório: tela de Relatórios + módulo de origem (Spec 4.8). Única regra, usada por HTTP, Nero e suporte. */
export function requireReportView(actor: Actor, type: ReportType, entry: string) {
  requirePermission(actor, 'reports.access', entry);
  requirePermission(actor, MODULE_PERMISSION[type], entry);
}

/** Exportar (CSV/PDF): ver + chave de exportação do tipo (D18). */
export function requireReportExport(actor: Actor, type: ReportType, entry: string) {
  requireReportView(actor, type, entry);
  requirePermission(actor, reportExportPermission(type), entry);
}
```

- [x] **Passo 5: o serviço recebe o `Actor`**

Em `backend/src/reports/reports-read.service.ts`:
- importe `type Actor` de `../permissions/actor.js`, `requirePermission` de `../permissions/actor.js` e `REPORT_OPTION_PERMISSION`, `requireReportExport` e `requireReportView` de `./report-access.js`;
- acrescente o auxiliar privado `private crm(actor: Actor): CrmContext { return { companyId: actor.companyId, userId: actor.userId }; }`;
- troque as assinaturas e a primeira linha de cada método público:

| Método | Nova assinatura | Primeira linha do corpo |
|---|---|---|
| `read` | `read(actor: Actor, type: ReportType, input: ReportInput, entry: string)` | `requireReportView(actor, type, entry); const ctx = this.crm(actor);` |
| `readAll` | `readAll(actor: Actor, type: ReportType, input: ReportInput, maxRows: number, entry: string)` | `requireReportExport(actor, type, entry); const ctx = this.crm(actor);` |
| `countPdfRows` | `countPdfRows(actor: Actor, type: ReportType, input: ReportInput, entry: string)` | `requireReportExport(actor, type, entry); const ctx = this.crm(actor);` |
| `exportRows` | `exportRows(actor: Actor, type: CatalogReport, input: ReportInput, maxRows: number, onRows: …, entry: string)` | `requireReportExport(actor, type, entry); const ctx = this.crm(actor);` |
| `options` | `options(actor: Actor, input: {…}, entry: string)` | `requirePermission(actor, REPORT_OPTION_PERMISSION[input.field], entry); const ctx = this.crm(actor);` |

O restante de cada corpo continua usando `ctx` como hoje, inclusive o hash do cursor em `read`, que segue com `{ ...ctx, type, filters }`. A visibilidade por responsável (`a.manager`, `visibility`) não muda nesta etapa. Ela sai na Etapa 7, junto com o CRM.

- [x] **Passo 6: chamadores**

`backend/src/reports/reports.controller.ts`:
- troque `const ctx=(r:RequestContext)=>({companyId:r.companyId!,userId:r.userId!});` por:
  ```ts
  import { routeEntry } from '../auth/access.guard.js';
  ```
- em cada handler, passe `r.actor!` no lugar de `ctx(r)` e `routeEntry(r)` como último argumento:
  - `options`: `this.reader.options(r.actor!, parseInput(reportOptionsSchema, query), routeEntry(r))`;
  - `read`: `this.reader.read(r.actor!, parseInput(reportTypeSchema, type), parseInput(reportFiltersSchema, query), routeEntry(r))`;
  - os handlers de CSV e PDF mudam na Tarefa 4.5.

`backend/src/assistant/tools/report-tools.ts:109`:
```ts
      const result = await reports.read(ctx.actor, definition.type, {
        limit: 10, status: 'ALL', ...(range ? { from: range.from, to: range.to } : {}), ...(args.busca ? { search: args.busca } : {}),
      }, 'tool:relatorio');
```

- [x] **Passo 7: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/reports-permissions.test.ts`. Esperado: PASS (10 testes).
- `npm run backend:typecheck`. Esperado: só restam erros em `reports-csv.service.ts`, `reports-pdf.service.ts` e `support/tools/report-pdf.tool.ts`, resolvidos na 4.5. Não deixe a tarefa aqui: siga direto para a 4.5 antes de rodar a suíte completa.

- [x] **Passo 8: verificar e deixar no working tree** (junto com a 4.5).

### Tarefa 4.5: Exportação: `customers.export` e `reports.export` em CSV, PDF e no `report-pdf` do suporte

**Arquivos:**
- Alterar:
  - `backend/src/reports/reports-csv.service.ts`
  - `backend/src/reports/reports-pdf.service.ts`
  - `backend/src/reports/reports.controller.ts`
  - `backend/src/support/support-conversations.service.ts`
  - `backend/src/support/support.controller.ts`
  - `backend/src/support/tools/report-pdf.tool.ts`
- Teste: `backend/tests/reports-permissions.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

Acrescente a `backend/tests/reports-permissions.test.ts`:
```ts
describe('exportação (D18, critério 31)', () => {
  it('clientes exportam só com customers.export, no CSV e no PDF', async () => {
    await as(['reports.export', 'customers.access']);
    expect((await get('/reports/customers.csv')).json()).toMatchObject({ statusCode: 403, permission: 'customers.export' });
    expect((await get('/reports/customers/pdf')).json()).toMatchObject({ statusCode: 403, permission: 'customers.export' });
    await as(['customers.export']);
    expect((await get('/reports/customers.csv')).statusCode).toBe(200);
    expect((await get('/reports/customers/pdf')).statusCode).toBe(200);
  });
  it('demais relatórios exportam com reports.export e o módulo de origem', async () => {
    await as(['customers.export', 'services.access']);
    expect((await get('/reports/service-catalog.csv')).json()).toMatchObject({ permission: 'reports.export' });
    await as(['reports.export']);
    expect((await get('/reports/service-catalog.csv')).json()).toMatchObject({ permission: 'services.access' });
    expect((await get(`/reports/meetings/pdf${query('meetings')}`)).json()).toMatchObject({ permission: 'agenda.access' });
    await as(['reports.export', 'services.access']);
    expect((await get('/reports/service-catalog.csv')).statusCode).toBe(200);
  });
});
```
O caminho do suporte (`report-pdf`) é coberto em `tests/support-permissions.test.ts` na Etapa 8. Nesta tarefa, ele passa pela mesma regra via `countPdfRows`.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/reports-permissions.test.ts -t "exportação"`. Esperado: FAIL, por erro de compilação dos serviços ou porque o CSV de clientes passa com `reports.export`.

- [x] **Passo 3: implementar**

`backend/src/reports/reports-csv.service.ts`:
- a assinatura passa a ser `async create(actor: Actor, type: CatalogReport, input: ReportInput, entry: string)`, com `import type { Actor } from '../permissions/actor.js';`;
- `this.reader.read(ctx, type, {...})` passa a `this.reader.read(actor, type, { ...input, limit: 1, cursor: undefined }, entry)`;
- `this.reader.exportRows(ctx, type, input, maxRows, async (rows) => {…})` passa a `this.reader.exportRows(actor, type, input, maxRows, async (rows) => {…}, entry)`.

A checagem de exportação fica em `exportRows`, e a de leitura em `read`. Ambas ocorrem antes do primeiro byte do stream, porque `read` é aguardado antes de `new PassThrough()`. Assim a negação chega como 403 e não como stream truncado.

`backend/src/reports/reports-pdf.service.ts`:
- a assinatura passa a ser `async create(actor: Actor, type: ReportType, input: ReportInput, entry: string)`;
- `this.reader.readAll(ctx, type, input, maxRows)` passa a `this.reader.readAll(actor, type, input, maxRows, entry)`;
- `eq(companies.id, ctx.companyId)` passa a `eq(companies.id, actor.companyId)`.

`backend/src/reports/reports.controller.ts`:
- `customersCsv`: `await this.csv.create(r.actor!, 'customers', parseInput(reportFiltersSchema, query), routeEntry(r))`;
- `servicesCsv`: `await this.csv.create(r.actor!, 'service-catalog', parseInput(reportFiltersSchema, query), routeEntry(r))`;
- `pdfReport`: `await this.pdf.create(r.actor!, parseInput(reportTypeSchema, type), parseInput(reportFiltersSchema, query), routeEntry(r))`.

`backend/src/support/support-conversations.service.ts:7`:
```ts
import type { Actor } from '../permissions/actor.js';
export type SupportContext = { companyId: string; userId: string; actor: Actor };
```
`backend/src/support/support.controller.ts:13`:
```ts
const ctx = (request: RequestContext) => ({ companyId: request.companyId!, userId: request.userId!, actor: request.actor! });
```
Se o typecheck apontar outro ponto que monta `SupportContext` à mão, propague o `actor` recebido do chamador. Nunca resolva um `Actor` novo dentro do suporte.

`backend/src/support/tools/report-pdf.tool.ts` (linhas 31–34):
```ts
      const result = await reports.read(ctx.actor, tipo, filters.data, 'support:report-pdf');
      const maxRows = reportsPdfMaxRows();
      if (await reports.countPdfRows(ctx.actor, tipo, filters.data, 'support:report-pdf') > maxRows) {
```
Remova a constante `crm`, que deixa de ser usada. Se o tipo do `ctx` dessa ferramenta não for `SupportContext`, verifique em `support/tools/tool-types.ts` de onde ele deriva e acrescente o `actor` na origem, nunca na ferramenta.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/reports-permissions.test.ts`. Esperado: PASS (12 testes).
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: fechamento da Etapa 4**

Rodar `npm run backend:test`. Esperado: tudo verde. Se uma suíte existente chamar `ReportsReadService` ou `ReportsPdfService` diretamente, por exemplo `nero-company-links.test.ts` ou testes de relatório do CRM, atualize a chamada para a nova assinatura passando o `Actor` obtido por `resolveActor(db, userId, companyId)` do resolvedor. Não mude a asserção.

- [x] **Passo 6: verificar e deixar no working tree.**

**Fechamento da Etapa 4, para o Revisor:**
- conferir a regra única de situação e preço (`requireCustomerChange`, `requireServiceChange`) e o mapa tipo→módulo, que vem do pacote e é verificado em tempo de compilação e por teste;
- confirmar que Nero (`alterar_cliente`, `alterar_servico`, `relatorio`) e suporte (`report-pdf`) passam pelos mesmos métodos de domínio com `actor`;
- confirmar que a exportação de clientes exige `customers.export` nos três caminhos.

---

## Etapa 5 — Vendas e Financeiro

**Cobre:** Spec D6, D14, D17, D18 (anexos), 4.3, 4.4, 7.2 (`SalesService`, `FinanceDatesService`, `FilesService`) e 10 ("Venda confirmada", "Datas no Financeiro", "Anexos de vendas").
**Critérios:** 7, 8 (API), 9 (API), 24, 29 (API) e 34 (API).

**Ordem:** primeiro os testes de **caracterização** de `updateWorkOrder`, de `update` em venda confirmada e de `/dates` (5.1 e 5.2), que fixam o comportamento atual. Depois vêm as mudanças:
- 5.3: trava;
- 5.4: datas;
- a partir da 5.5: preço, `receivedOn` e anexos.

### Tarefa 5.1: Caracterização de `updateWorkOrder` e de `update` (comportamento atual)

**Arquivos:**
- Criar: `backend/tests/sales-permissions.test.ts`

- [x] **Passo 1: escrever os testes de caracterização**

`backend/tests/sales-permissions.test.ts`:
```ts
import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Global, Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { SignJWT } from 'jose';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { closure, type PermissionKey } from '@gestaonf/permissions';
import { DatabaseService } from '../src/database/database.module.js';
import { SalesModule } from '../src/sales/sales.module.js';
import { FinanceModule } from '../src/finance/finance.module.js';
import { testAccount } from './account-fixture.js';
import { grantMember } from './permission-fixtures.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_saleperm_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const secret = 'sales-perm-isolated-test-secret-with-at-least-32-characters';
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>, app: NestFastifyApplication;
let owner: string, member: string, account: string, company: string, customerId: string, serviceId: string;
@Global() @Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] }) class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, SalesModule, FinanceModule] }) class TestAppModule {}

export const saleInput = (over: Record<string, unknown> = {}) => ({
  customerId, soldOn: '2026-10-13', workOrderNumber: 'OS-1',
  items: [{ serviceId, quantity: '1.0000', unitPrice: '100.00' }],
  installments: [{ paymentMethod: 'PIX', amount: '100.00', dueOn: '2026-10-20' }], ...over,
});
async function http(method: 'GET' | 'POST' | 'PATCH', url: string, body?: unknown, userId = owner) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime('5m').sign(new TextEncoder().encode(secret));
  return app.inject({ method, url, headers: { authorization: `Bearer ${token}`, 'x-company-id': company, 'idempotency-key': randomUUID(), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(body !== undefined ? { payload: JSON.stringify(body) } : {}) });
}
async function draft(over: Record<string, unknown> = {}, userId = owner) {
  const res = await http('POST', '/sales', saleInput(over), userId);
  expect(res.statusCode).toBe(201);
  return res.json() as { id: string; version: number };
}
async function confirmed(over: Record<string, unknown> = {}) {
  const sale = await draft(over);
  const res = await http('POST', `/sales/${sale.id}/confirm`, { expectedVersion: sale.version, initialReceipts: [] });
  expect(res.statusCode).toBe(201);
  return res.json() as { id: string; version: number; items: { id: string }[]; installments: { id: string }[] };
}
const saleRow = async (id: string) => (await db.select().from(s.sales).where(eq(s.sales.id, id)))[0];
const as = (keys: PermissionKey[]) => grantMember(db, account, member, [...closure(keys)]);

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  for (const m of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of m.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
  vi.stubEnv('JWT_SECRET', secret); vi.stubEnv('R2_ENABLED', 'false');
  app = await NestFactory.create<NestFastifyApplication>(TestAppModule, new FastifyAdapter(), { logger: false });
  await app.init(); await app.getHttpAdapter().getInstance().ready();
}, 60_000);
beforeEach(async () => {
  await client.unsafe('TRUNCATE TABLE users, accounts CASCADE');
  [owner, member] = (await db.insert(s.users).values(['Titular', 'Membro'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
  account = await testAccount(db, owner);
  [company] = (await db.insert(s.companies).values({ accountId: account, name: 'Empresa' }).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([{ companyId: company, userId: owner, role: 'OWNER' }, { companyId: company, userId: member, role: 'COLLABORATOR' }]);
  [customerId] = (await db.insert(s.customers).values({ companyId: company, kind: 'PF', name: 'Cliente', countryCode: 'BR' }).returning()).map(c => c.id);
  [serviceId] = (await db.insert(s.services).values({ companyId: company, name: 'Consultoria', suggestedUnitPrice: '100.00' }).returning()).map(r => r.id);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (app) await app.close(); if (client) await client.end();
  if (admin) {
    if (!/^gestaonf_saleperm_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido');
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin.end();
  }
  vi.unstubAllEnvs();
});

describe('caracterização (antes de D14)', () => {
  it('número da OS no rascunho: altera, sobe a versão e grava histórico', async () => {
    const sale = await draft();
    const res = await http('PATCH', `/sales/${sale.id}/work-order-number`, { expectedVersion: sale.version, workOrderNumber: 'OS-2' });
    expect(res.statusCode).toBe(200);
    expect(await saleRow(sale.id)).toMatchObject({ workOrderNumber: 'OS-2', version: sale.version + 1 });
    expect(await db.select().from(s.saleReferenceHistory).where(eq(s.saleReferenceHistory.saleId, sale.id))).toHaveLength(1);
  });
  it('número da OS no rascunho com versão antiga devolve 409', async () => {
    const sale = await draft();
    expect((await http('PATCH', `/sales/${sale.id}/work-order-number`, { expectedVersion: sale.version + 5, workOrderNumber: 'OS-2' })).statusCode).toBe(409);
  });
  it('[CARACTERIZAÇÃO] número da OS em venda confirmada hoje é alterado', async () => {
    const sale = await confirmed();
    expect((await http('PATCH', `/sales/${sale.id}/work-order-number`, { expectedVersion: sale.version, workOrderNumber: 'OS-9' })).statusCode).toBe(200);
  });
  it('[CARACTERIZAÇÃO] PATCH /sales/:id em venda confirmada hoje devolve 409 genérico', async () => {
    const sale = await confirmed();
    const res = await http('PATCH', `/sales/${sale.id}`, { ...saleInput(), expectedVersion: sale.version });
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe('Rascunho alterado ou já confirmado');
  });
});
```

- [x] **Passo 2: rodar e ver passar (caracterização)**

Rodar `npm run test -w backend -- tests/sales-permissions.test.ts`. Esperado: PASS (4 testes). Os testes descrevem o comportamento de hoje.

Se `POST /sales/:id/confirm` exigir algo além do que o seed oferece (por exemplo, série fiscal), pare e reporte o erro como *Planejamento*. Não altere o serviço para fazer o teste passar.

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 5.2: Caracterização de `/dates` no Financeiro

**Arquivos:**
- Criar: `backend/tests/finance-dates.test.ts`

- [x] **Passo 1: escrever os testes de caracterização**

Crie `backend/tests/finance-dates.test.ts` com o **mesmo cabeçalho** da 5.1:
- mesmos imports;
- mesmas variáveis, `TestDatabaseModule`/`TestAppModule` com `SalesModule` e `FinanceModule`;
- mesmos `saleInput`, `http`, `draft`, `confirmed`, `saleRow` e `as`;
- mesmos `beforeAll`, `beforeEach`, `afterEach` e `afterAll`;
- única diferença: o prefixo do banco é `gestaonf_findates_test_` (também no regex do `afterAll`).

A repetição é intencional. Cada suíte de integração deste repositório é autossuficiente (padrão de `users.test.ts`, `files.test.ts`).

Depois acrescente:
```ts
const installmentRow = async (id: string) => (await db.select().from(s.saleInstallments).where(eq(s.saleInstallments.id, id)))[0];
const receivableRow = async (installmentId: string) => (await db.select().from(s.receivables).where(eq(s.receivables.saleInstallmentId, installmentId)))[0];
const datesUrl = (saleId: string, installmentId: string) => `/finance/receivables/${saleId}/payments/${installmentId}/dates`;

describe('caracterização de /dates (antes de D17)', () => {
  it('altera só a data da venda e o vencimento, sobe a versão e não mexe no restante', async () => {
    const sale = await confirmed();
    const before = await saleRow(sale.id);
    const installmentId = sale.installments[0].id;
    const res = await http('PATCH', datesUrl(sale.id, installmentId), { expectedVersion: before.version, soldOn: '2026-10-14', dueOn: '2026-10-25' });
    expect(res.statusCode).toBe(200);
    const after = await saleRow(sale.id);
    const { soldOn: _s1, version: _v1, updatedAt: _u1, ...restBefore } = before;
    const { soldOn: _s2, version: _v2, updatedAt: _u2, ...restAfter } = after;
    expect(restAfter).toEqual(restBefore);
    expect(after).toMatchObject({ soldOn: '2026-10-14', version: before.version + 1 });
    expect(await installmentRow(installmentId)).toMatchObject({ dueOn: '2026-10-25' });
    expect(await receivableRow(installmentId)).toMatchObject({ dueOn: '2026-10-25' });
  });
  it('versão antiga devolve 409 e rascunho devolve 404', async () => {
    const sale = await confirmed();
    expect((await http('PATCH', datesUrl(sale.id, sale.installments[0].id), { expectedVersion: 99, soldOn: '2026-10-14', dueOn: '2026-10-25' })).statusCode).toBe(409);
    const open = await draft();
    const [part] = await db.select().from(s.saleInstallments).where(eq(s.saleInstallments.saleId, open.id));
    expect((await http('PATCH', datesUrl(open.id, part.id), { expectedVersion: open.version, soldOn: '2026-10-14', dueOn: '2026-10-25' })).statusCode).toBe(404);
  });
});
```
O `confirmed()` precisa devolver `installments[].id`, porque o detalhe da venda já os expõe (`sales.service.ts` `get`). Se o campo vier com outro nome, use o nome real e registre no relatório da tarefa.

- [x] **Passo 2: rodar e ver passar (caracterização)**

Rodar `npm run test -w backend -- tests/finance-dates.test.ts`. Esperado: PASS (2 testes).

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 5.3: Venda confirmada trancada (`SALE_LOCKED`) em `update` e `updateWorkOrder`

**Arquivos:**
- Alterar: `backend/src/sales/sales.service.ts` e `backend/tests/sales-permissions.test.ts`

- [x] **Passo 1: transformar a caracterização no comportamento novo (teste que falha)**

Em `backend/tests/sales-permissions.test.ts`, substitua os dois casos marcados `[CARACTERIZAÇÃO]` por:
```ts
describe('venda confirmada trancada (D14, critério 24)', () => {
  it('número da OS em venda confirmada devolve 409 SALE_LOCKED e nada muda', async () => {
    const sale = await confirmed();
    const res = await http('PATCH', `/sales/${sale.id}/work-order-number`, { expectedVersion: sale.version, workOrderNumber: 'OS-9' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ statusCode: 409, code: 'SALE_LOCKED' });
    expect(await saleRow(sale.id)).toMatchObject({ workOrderNumber: 'OS-1', version: sale.version });
  });
  it('PATCH /sales/:id em venda confirmada devolve 409 SALE_LOCKED', async () => {
    const sale = await confirmed();
    expect((await http('PATCH', `/sales/${sale.id}`, { ...saleInput(), expectedVersion: sale.version })).json()).toMatchObject({ statusCode: 409, code: 'SALE_LOCKED' });
  });
  it('rascunho com versão antiga devolve VERSION_CONFLICT, separado da trava', async () => {
    const sale = await draft();
    expect((await http('PATCH', `/sales/${sale.id}`, { ...saleInput(), expectedVersion: sale.version + 5 })).json()).toMatchObject({ statusCode: 409, code: 'VERSION_CONFLICT' });
    expect((await http('PATCH', `/sales/${sale.id}/work-order-number`, { expectedVersion: sale.version + 5, workOrderNumber: 'OS-2' })).json()).toMatchObject({ code: 'VERSION_CONFLICT' });
  });
  it('venda excluída também fica trancada', async () => {
    const sale = await confirmed();
    expect((await http('POST', `/sales/${sale.id}/cancel`, { expectedVersion: sale.version, reason: 'Teste de trava' })).statusCode).toBe(201);
    const canceled = await saleRow(sale.id);
    expect((await http('PATCH', `/sales/${sale.id}/work-order-number`, { expectedVersion: canceled.version, workOrderNumber: 'OS-3' })).json()).toMatchObject({ code: 'SALE_LOCKED' });
  });
});
```
O caso "número da OS no rascunho com versão antiga devolve 409", já existente, continua passando.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/sales-permissions.test.ts -t "trancada"`. Esperado: FAIL. A OS muda (200) e os 409 não trazem `code`.

- [x] **Passo 3: implementar**

Em `backend/src/sales/sales.service.ts`, acrescente no nível do módulo, logo antes da classe:
```ts
/**
 * Trava da venda (D14): fora do "Editar venda" (updateConfirmed), só o rascunho é alterável.
 * Versão divergente é outro erro (VERSION_CONFLICT), para a interface oferecer recarregar.
 */
function assertDraft(sale: { status: string; version: number }, expectedVersion: number) {
  if (sale.status !== 'DRAFT') {
    throw new ConflictException({ statusCode: 409, code: 'SALE_LOCKED', message: sale.status === 'CONFIRMED' ? 'Esta venda está confirmada. Para alterar, use "Editar venda".' : 'Venda excluída não pode ser alterada.' });
  }
  if (sale.version !== expectedVersion) throw new ConflictException({ statusCode: 409, code: 'VERSION_CONFLICT', message: 'Pedido alterado. Atualize antes de salvar.' });
}
```

Em `update` (linha ~243), troque
```ts
      if (sale.status !== 'DRAFT' || sale.version !== input.expectedVersion) throw new ConflictException('Rascunho alterado ou já confirmado');
```
por
```ts
      assertDraft(sale, input.expectedVersion);
```

Em `updateWorkOrder` (linha ~422), troque
```ts
      if (sale.status === 'CANCELED' || sale.version !== expectedVersion) throw new ConflictException('Pedido não pode ser alterado nesta versão');
```
por
```ts
      assertDraft(sale, expectedVersion);
```

`updateConfirmed`, `confirmInTx`, `cancelInTx`, baixa e estorno não usam `assertDraft`. São as exceções à trava (D14).

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/sales-permissions.test.ts`. Esperado: PASS (6 testes).
- `npm run test -w backend -- tests/files.test.ts` e `-- tests/sales-overview.test.ts`. Esperado: PASS. Se um caso de `files.test.ts` esperava 409 com o texto antigo, troque só a asserção de texto por `code: 'SALE_LOCKED'` ou `'VERSION_CONFLICT'`, conforme o cenário.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 5.4: "Alterar data e vencimento" (`finance.edit_dates`) como exceção à trava

**Arquivos:**
- Alterar:
  - `backend/src/finance/finance-dates.service.ts`
  - `backend/src/finance/finance.controller.ts`
  - `backend/tests/finance-dates.test.ts`

- [x] **Passo 1: escrever o teste que falha**

Acrescente a `backend/tests/finance-dates.test.ts`:
```ts
describe('finance.edit_dates (D17, critério 29)', () => {
  it('sem finance.edit_dates devolve 403; com ela e sem sales.edit altera só as datas', async () => {
    const sale = await confirmed();
    const installmentId = sale.installments[0].id;
    await as(['finance.access']);
    expect((await http('PATCH', datesUrl(sale.id, installmentId), { expectedVersion: sale.version, soldOn: '2026-10-14', dueOn: '2026-10-25' }, member)).json()).toMatchObject({ statusCode: 403, permission: 'finance.edit_dates' });
    await as(['finance.edit_dates']);
    const before = await saleRow(sale.id);
    const res = await http('PATCH', datesUrl(sale.id, installmentId), { expectedVersion: before.version, soldOn: '2026-10-14', dueOn: '2026-10-25' }, member);
    expect(res.statusCode).toBe(200);
    expect(await saleRow(sale.id)).toMatchObject({ soldOn: '2026-10-14', totalAmount: before.totalAmount, workOrderNumber: before.workOrderNumber, customerId: before.customerId });
  });
  it('registra sale_dates_changed sem dados pessoais', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const sale = await confirmed();
    const installmentId = sale.installments[0].id;
    await http('PATCH', datesUrl(sale.id, installmentId), { expectedVersion: sale.version, soldOn: '2026-10-14', dueOn: '2026-10-20' });
    expect(log).toHaveBeenCalledWith({ event: 'sale_dates_changed', companyId: company, saleId: sale.id, installmentId, userId: owner, soldOnChanged: true, dueOnChanged: false,
      soldOnBefore: '2026-10-13', soldOnAfter: '2026-10-14', dueOnBefore: '2026-10-20', dueOnAfter: '2026-10-20' });
  });
  it('o schema continua estrito: outros campos são recusados', async () => {
    const sale = await confirmed();
    expect((await http('PATCH', datesUrl(sale.id, sale.installments[0].id), { expectedVersion: sale.version, soldOn: '2026-10-14', dueOn: '2026-10-25', notes: 'x' })).statusCode).toBe(400);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/finance-dates.test.ts -t "edit_dates"`. Esperado: FAIL no caso do log. Os dois primeiros casos já passam com a política de rota da Etapa 2 e com o schema estrito atual; ficam como cobertura do critério 29.

- [x] **Passo 3: implementar**

Em `backend/src/finance/finance-dates.service.ts`:
```ts
import { Logger } from '@nestjs/common';
import { requirePermission, type Actor } from '../permissions/actor.js';
```
- acrescente `private readonly logger = new Logger(FinanceDatesService.name);` na classe;
- a assinatura passa a ser `async update(actor: Actor, saleId: string, installmentId: string, input: FinanceDateUpdateInput, entry: string)`, com `const companyId = actor.companyId;` na primeira linha e, logo depois:
  ```ts
      // Exceção à trava (D17): só datas e vencimento, só por esta tela. A regra mora aqui para valer em qualquer canal.
      requirePermission(actor, 'finance.edit_dates', entry);
  ```
- a transação passa a devolver se houve mudança. No ponto `if (sale.soldOn === input.soldOn && installment.dueOn === input.dueOn) return;`, troque por `… return null;`, e no fim da transação, depois das atualizações:
  ```ts
      return { soldOnChanged: sale.soldOn !== input.soldOn, dueOnChanged: installment.dueOn !== input.dueOn,
        soldOnBefore: sale.soldOn, soldOnAfter: input.soldOn, dueOnBefore: installment.dueOn, dueOnAfter: input.dueOn };
  ```
- após a transação, com `const changed = await this.database.db.transaction(…)`:
  ```ts
    if (changed) this.logger.log({ event: 'sale_dates_changed', companyId, saleId, installmentId, userId: actor.userId, ...changed });
    return this.finance.detail(companyId, saleId);
  ```

O restante (status `CONFIRMED`, travas `FOR UPDATE` de venda → parcela → recebível, conferência de versão e regras de `initialReceivedOn`) não muda. As escritas continuam restritas a `sales.soldOn`/`version`/`updatedAt`, `sale_installments.dueOn` e `receivables.dueOn`.

Em `backend/src/finance/finance.controller.ts`, `updateDates`:
```ts
    return this.dates.update(
      req.actor!, parseInput(financeSaleIdSchema, saleId), parseInput(financeSaleIdSchema, installmentId),
      parseInput(financeDateUpdateSchema, body), routeEntry(req),
    );
```
(com `routeEntry` importado de `../auth/access.guard.js`).

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/finance-dates.test.ts`. Esperado: PASS (5 testes).
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 5.5: Preço e desconto (`sales.change_price`) e `sales.edit` no domínio, com o `Actor` nos fluxos de venda

**Arquivos:**
- Criar: `backend/src/sales/sale-price-policy.ts`
- Alterar:
  - `backend/src/sales/sales.service.ts`
  - `backend/src/sales/sales.controller.ts`
  - `backend/src/assistant/tools/sale-operations.ts`
  - `backend/src/crm/proposals.service.ts`
  - `backend/src/crm/proposals.controller.ts`
- Teste: `backend/tests/sales-permissions.test.ts` (acrescentar)

**Decisões desta tarefa**

- **Referência de preço (D6).** O item com `id` (edição de venda confirmada) usa o preço e o desconto gravados nele. O item sem `id` usa o `suggested_unit_price` atual do serviço, com desconto zero.
  - O rascunho não envia `id` de item (`updateSaleSchema`). Para valer "manter o preço já gravado é permitido" (critério 7), um item do rascunho com o mesmo serviço, preço e desconto de um item já gravado nele conta como mantido.
  - Cada item gravado só pode ser casado uma vez.
  - **Corrigido na Tarefa 5.9.** O desconto também é comparado por unidade, e o rascunho casa pelo serviço e pelo preço com um item gravado cujo desconto cubra o novo.
- **Conversão de proposta.** Usa os preços da proposta, já autorizados nela (D6). Por isso, `createDraftInTx` com `sourceProposalId` não aplica a regra de preço. As regras de anexos e de baixa continuam valendo.
- **Assinaturas.** Os fluxos de escrita passam a receber `actor: Actor` e `entry: string` no lugar de `companyId`/`userId`. A empresa e o usuário vêm do `actor`.

- [x] **Passo 1: escrever o teste que falha**

Em `backend/tests/sales-permissions.test.ts`, acrescente os auxiliares após `confirmed()`:
```ts
const priced = (unitPrice: string, total = unitPrice, discountAmount = '0.00') => ({
  items: [{ serviceId, quantity: '1.0000', unitPrice, discountAmount }],
  installments: [{ paymentMethod: 'PIX', amount: total, dueOn: '2026-10-20' }],
});
const editBody = (sale: { version: number; items: { id: string }[]; installments: { id: string }[] }, unitPrice: string) => ({
  ...saleInput(), soldOn: '2026-10-13',
  items: [{ id: sale.items[0].id, serviceId, quantity: '1.0000', unitPrice, discountAmount: '0.00' }],
  installments: [{ id: sale.installments[0].id, paymentMethod: 'PIX', amount: unitPrice, dueOn: '2026-10-20' }],
  expectedVersion: sale.version,
});
```
e os casos:
```ts
describe('preço e desconto (D6, critério 7)', () => {
  it('sem change_price: preço do catálogo passa; preço diferente ou desconto devolvem 403 sem gravar', async () => {
    await as(['sales.create']);
    expect((await http('POST', '/sales', saleInput(), member)).statusCode).toBe(201);
    expect((await http('POST', '/sales', saleInput(priced('90.00')), member)).json()).toMatchObject({ statusCode: 403, code: 'PERMISSION_DENIED', permission: 'sales.change_price' });
    expect((await http('POST', '/sales', saleInput(priced('100.00', '90.00', '10.00')), member)).json()).toMatchObject({ permission: 'sales.change_price' });
    expect(await db.select().from(s.sales)).toHaveLength(1);
  });
  it('serviço sem preço no catálogo aceita qualquer preço', async () => {
    await db.update(s.services).set({ suggestedUnitPrice: null }).where(eq(s.services.id, serviceId));
    await as(['sales.create']);
    expect((await http('POST', '/sales', saleInput(priced('37.50')), member)).statusCode).toBe(201);
  });
  it('com change_price, preço e desconto livres', async () => {
    await as(['sales.change_price']);
    expect((await http('POST', '/sales', saleInput(priced('100.00', '80.00', '20.00')), member)).statusCode).toBe(201);
  });
  it('rascunho: manter o preço gravado é permitido; mudar exige change_price', async () => {
    const sale = await draft(priced('90.00'));
    await as(['sales.create']);
    expect((await http('PATCH', `/sales/${sale.id}`, { ...saleInput(priced('90.00')), expectedVersion: sale.version }, member)).statusCode).toBe(200);
    expect((await http('PATCH', `/sales/${sale.id}`, { ...saleInput(priced('80.00')), expectedVersion: sale.version + 1 }, member)).json()).toMatchObject({ permission: 'sales.change_price' });
  });
  it('venda confirmada: exige sales.edit; item original mantém o preço; mudar exige change_price (critérios 7 e 9)', async () => {
    const sale = await confirmed(priced('90.00'));
    await as(['sales.create']);
    expect((await http('PATCH', `/sales/${sale.id}/confirmed`, editBody(sale, '90.00'), member)).json()).toMatchObject({ statusCode: 403, permission: 'sales.edit' });
    await as(['sales.edit']);
    expect((await http('PATCH', `/sales/${sale.id}/confirmed`, editBody(sale, '95.00'), member)).json()).toMatchObject({ permission: 'sales.change_price' });
    expect((await http('PATCH', `/sales/${sale.id}/confirmed`, editBody(sale, '90.00'), member)).statusCode).toBe(200);
  });
});
```
O caminho do Nero (`criar_venda` com preço diferente) é coberto em `tests/assistant-permissions.test.ts` na Etapa 8. Ele passa pelo mesmo `prepare` via `createConfirmedInTx`.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/sales-permissions.test.ts -t "preço"`. Esperado: FAIL. Hoje o preço diferente e o desconto passam com 201, e o caso "venda confirmada" passa do segundo `PATCH` com 200.

- [x] **Passo 3: a regra de preço**

`backend/src/sales/sale-price-policy.ts`:
```ts
import { requirePermission, type Actor } from '../permissions/actor.js';
import { cents } from './sales-money.js';

export type PricedItem = Readonly<{ serviceId: string; unitPrice: string; discountAmount: string }>;

/**
 * Regra única de preço e desconto da venda (D6).
 * Referência: o item original, ou o preço atual do catálogo com desconto zero.
 * Serviço sem preço no catálogo e sem item original tem preço livre.
 */
export function requireItemPrice(actor: Actor, item: PricedItem, original: PricedItem | undefined, catalogPrice: string | null, entry: string) {
  if (!original && catalogPrice === null) return;
  const reference = original ?? { unitPrice: catalogPrice!, discountAmount: '0.00' };
  if (cents(item.unitPrice) !== cents(reference.unitPrice) || cents(item.discountAmount) > cents(reference.discountAmount)) {
    requirePermission(actor, 'sales.change_price', entry);
  }
}

/** O rascunho não tem id de item: um item igual (serviço, preço, desconto) a um já gravado conta como mantido. Consome o casado. */
export function takeKeptItem(pool: PricedItem[], item: PricedItem): PricedItem | undefined {
  const index = pool.findIndex(kept => kept.serviceId === item.serviceId && cents(kept.unitPrice) === cents(item.unitPrice) && cents(kept.discountAmount) === cents(item.discountAmount));
  return index < 0 ? undefined : pool.splice(index, 1)[0];
}
```
O preço do catálogo vem de `numeric(…, 2)` como `'100.00'`, e o da venda vem validado com duas casas (`sales.schemas.ts`). Por isso os dois passam por `cents()`.

- [x] **Passo 4: `prepare` recebe a política**

Em `backend/src/sales/sales.service.ts`:

1. Acrescente os imports:
   ```ts
   import { requirePermission, type Actor } from '../permissions/actor.js';
   import { requireItemPrice, takeKeptItem, type PricedItem } from './sale-price-policy.js';
   ```
   e o tipo no nível do módulo:
   ```ts
   /** Quem escreve e por onde; `trustedPrices` só na conversão de proposta (preços já autorizados nela, D6). */
   type SaleWritePolicy = { actor: Actor; entry: string; trustedPrices?: boolean; keptItems?: PricedItem[] };
   ```
2. A assinatura de `prepare` passa a ser:
   ```ts
   private async prepare(input: CreateSaleInput | UpdateConfirmedSaleInput, policy: SaleWritePolicy, existing?: { customerId: string; serviceIds: Set<string>; fiscalSeriesId?: string | null; itemSnapshots?: Map<string, typeof saleItems.$inferSelect> }, db: DatabaseService['db'] | SalesTx = this.database.db) {
     const companyId = policy.actor.companyId;
     const keptPool = [...(policy.keptItems ?? [])];
   ```
   O corpo continua igual, com uma linha a mais no laço de itens, logo após a linha `if (original && original.serviceId !== item.serviceId) …`:
   ```ts
         if (!policy.trustedPrices) requireItemPrice(policy.actor, item, original ?? takeKeptItem(keptPool, item), service.suggestedUnitPrice, policy.entry);
   ```

- [x] **Passo 5: fluxos de escrita com `actor` e `entry`**

Todos no mesmo arquivo:

| Método | Nova assinatura | Mudanças no corpo |
|---|---|---|
| `create` | `create(actor: Actor, key: string, input: CreateSaleInput, entry: string)` | Declare `const companyId = actor.companyId, userId = actor.userId;` no início. A chamada interna passa a `this.createDraftInTx(tx, actor, key, input, { requestHash: hash }, entry)`. |
| `createDraftInTx` | `createDraftInTx(tx: SalesTx, actor: Actor, key: string, input: CreateSaleInput, options: { requestHash: string; sourceProposalId?: string; frozenItems?: … }, entry: string)` | Declare `const companyId = actor.companyId, userId = actor.userId;`. Troque a chamada a `prepare` por `await this.prepare(input, { actor, entry, trustedPrices: Boolean(options.sourceProposalId) }, undefined, tx)`. |
| `createConfirmedInTx` | `createConfirmedInTx(tx: SalesTx, actor: Actor, key: string, rawInput: CreateSaleInput, entry: string)` | Declare `const companyId = actor.companyId, userId = actor.userId;`. Use `this.createDraftInTx(savepoint, actor, key, input, { requestHash }, entry)` e `this.confirmInTx(tx, actor, sale.id, { expectedVersion: sale.version, initialReceipts }, entry)`. |
| `update` | `update(actor: Actor, id: string, input: UpdateSaleInput, entry: string)` | Declare `const companyId = actor.companyId, userId = actor.userId;`. Leia os itens gravados junto com `previous` e passe-os como mantidos (código abaixo). |
| `updateConfirmed` | `updateConfirmed(actor: Actor, id: string, input: UpdateConfirmedSaleInput, entry: string)` | Na primeira linha, `requirePermission(actor, 'sales.edit', entry);` e depois `const companyId = actor.companyId, userId = actor.userId;`. Troque a chamada a `prepare` por `this.prepare(input, { actor, entry }, { customerId: …, fiscalSeriesId: …, serviceIds: …, itemSnapshots: … })`, com o mesmo objeto `existing` de hoje. |
| `confirm` | `confirm(actor: Actor, id: string, input: ConfirmSaleInput, entry: string)` | `this.confirmInTx(tx, actor, id, input, entry)` e `return this.get(actor.companyId, id);`. |
| `confirmInTx` | `confirmInTx(tx: SalesTx, actor: Actor, id: string, input: ConfirmSaleInput, entry: string)` | Declare `const companyId = actor.companyId, userId = actor.userId;`. O bloco que hoje consulta `companyUsers` para conferir o vínculo (`const [membership] = … if (!membership) throw new ForbiddenException('Sem acesso à empresa');`) passa a ser `await requireMembershipPermission(tx, userId, companyId, 'sales.create', entry);` (import de `../permissions/permission-resolver.js`). |

Em `update`, troque a leitura de `previous` e a chamada a `prepare` por:
```ts
    const [previous] = await this.database.db.select({ customerId: sales.customerId, fiscalSeriesId: sales.fiscalSeriesId })
      .from(sales).where(and(eq(sales.companyId, companyId), eq(sales.id, id))).limit(1);
    const keptItems = previous ? await this.database.db.select({ serviceId: saleItems.serviceId, unitPrice: saleItems.unitPrice, discountAmount: saleItems.discountAmount })
      .from(saleItems).where(and(eq(saleItems.companyId, companyId), eq(saleItems.saleId, id))) : [];
    const prepared = await this.prepare(input, { actor, entry, keptItems }, previous ? { customerId: previous.customerId, fiscalSeriesId: previous.fiscalSeriesId, serviceIds: new Set() } : undefined);
```
A leitura dos itens mantidos fica fora da transação, como a de `previous`. A conferência de versão em `assertDraft`, dentro da transação, recusa a gravação se o rascunho mudou entre a leitura e a escrita.

Remova os imports que ficarem sem uso (`companyUsers`, `companyAvailable`, `ForbiddenException`, se nenhum outro ponto do arquivo os usar).

- [x] **Passo 6: chamadores**

`backend/src/sales/sales.controller.ts` (com `routeEntry` importado de `../auth/access.guard.js`):

| Handler | Chamada nova |
|---|---|
| `create` | `this.service.create(req.actor!, <chave como hoje>, parseInput(createSaleSchema, body), routeEntry(req))` |
| `update` | `this.service.update(req.actor!, parseInput(saleIdSchema, id), parseInput(updateSaleSchema, body), routeEntry(req))` |
| `updateConfirmed` | `this.service.updateConfirmed(req.actor!, parseInput(saleIdSchema, id), parseInput(updateConfirmedSaleSchema, body), routeEntry(req))` |
| `confirm` | `this.service.confirm(req.actor!, parseInput(saleIdSchema, id), parseInput(confirmSaleSchema, body), routeEntry(req))` |

`backend/src/assistant/tools/sale-operations.ts:53`:
```ts
      const { sale, items, installments } = await salesService.createConfirmedInTx(tx as SalesTx, ctx.actor, options.idempotencyKey, toDomain(args), 'tool:criar_venda');
```

`backend/src/crm/proposals.service.ts`:
- `convert(ctx: CrmContext, id: string, raw: { expectedVersion: number }, key: string)` ganha o último parâmetro `actor: Actor` (import de `../permissions/actor.js`);
- na linha 264, a chamada passa a ser:
  ```ts
      const sale = await this.saleService.createDraftInTx(tx, actor, randomUUID(), saleInput, { sourceProposalId: id, requestHash: commandHash({ proposalId: id, issuedHash: p.issuedHash }), frozenItems: snapshot.items }, 'POST /crm/proposals/:id/convert');
  ```

`backend/src/crm/proposals.controller.ts:51`: acrescente `r.actor!` como último argumento de `this.proposals.convert(…)`.

- [x] **Passo 7: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/sales-permissions.test.ts`. Esperado: PASS.
- `npm run backend:typecheck`. Esperado: sem erros. O typecheck lista qualquer outro chamador das assinaturas antigas (por exemplo, `sales-payments.service.ts` só usa `get`, que não muda). Atualize passando o `actor` que o chamador já tem (`req.actor!`, `ctx.actor`). Se algum chamador não tiver `actor` (worker), pare e reporte como *Planejamento*.
- `npm run test -w backend -- tests/files.test.ts`, `-- tests/crm-proposals.test.ts`, `-- tests/nero-company-links.test.ts` e `-- tests/nfse-lifecycle.test.ts`. Esperado: PASS. Os vendedores dessas suítes têm o conjunto legado, que inclui `sales.change_price` e `sales.edit`.

- [x] **Passo 8: verificar e deixar no working tree.**

### Tarefa 5.6: Baixa na criação, na confirmação e na edição (`finance.receive`)

**Arquivos:**
- Alterar: `backend/src/sales/sales.service.ts`
- Teste: `backend/tests/sales-permissions.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

```ts
describe('baixa junto com a venda (D6, finance.receive)', () => {
  const received = { installments: [{ paymentMethod: 'PIX', amount: '100.00', receivedOn: '2026-10-13' }] };
  async function confirmedReceived() {
    const sale = await draft(received);
    const [part] = await db.select().from(s.saleInstallments).where(eq(s.saleInstallments.saleId, sale.id));
    const res = await http('POST', `/sales/${sale.id}/confirm`, { expectedVersion: sale.version, initialReceipts: [{ installmentId: part.id, amount: '100.00', paymentMethod: 'PIX', receivedOn: '2026-10-13' }] });
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string; version: number; items: { id: string }[]; installments: { id: string }[] };
  }
  it('criar ou confirmar com parcela já recebida exige finance.receive', async () => {
    await as(['sales.create']);
    expect((await http('POST', '/sales', saleInput(received), member)).json()).toMatchObject({ statusCode: 403, permission: 'finance.receive' });
    const sale = await draft(received);
    const [part] = await db.select().from(s.saleInstallments).where(eq(s.saleInstallments.saleId, sale.id));
    expect((await http('POST', `/sales/${sale.id}/confirm`, { expectedVersion: sale.version, initialReceipts: [{ installmentId: part.id, amount: '100.00', paymentMethod: 'PIX', receivedOn: '2026-10-13' }] }, member)).json()).toMatchObject({ permission: 'finance.receive' });
    await as(['sales.create', 'finance.receive']);
    expect((await http('POST', '/sales', saleInput(received), member)).statusCode).toBe(201);
  });
  it('editar venda confirmada: parcela nova recebida exige finance.receive; a já recebida pode ficar', async () => {
    const plain = await confirmed();
    await as(['sales.edit']);
    const swap = { ...editBody(plain, '100.00'), installments: [{ paymentMethod: 'PIX', amount: '100.00', receivedOn: '2026-10-13' }] };
    expect((await http('PATCH', `/sales/${plain.id}/confirmed`, swap, member)).json()).toMatchObject({ permission: 'finance.receive' });
    const paid = await confirmedReceived();
    const keep = { ...editBody(paid, '100.00'), installments: [{ id: paid.installments[0].id, paymentMethod: 'PIX', amount: '100.00', receivedOn: '2026-10-13' }] };
    expect((await http('PATCH', `/sales/${paid.id}/confirmed`, keep, member)).statusCode).toBe(200);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/sales-permissions.test.ts -t "baixa junto"`. Esperado: FAIL, porque as vendas com parcela recebida passam sem `finance.receive`.

- [x] **Passo 3: implementar**

Em `backend/src/sales/sales.service.ts`, no nível do módulo:
```ts
/** Baixa registrada junto com a venda exige `finance.receive` (D6), em qualquer canal. */
function requireInitialReceipts(actor: Actor, count: number, entry: string) {
  if (count > 0) requirePermission(actor, 'finance.receive', entry);
}
const receivedCount = (parts: readonly object[]) => parts.filter(part => 'receivedOn' in part).length;
```
Chamadas, sempre **antes** de qualquer escrita:

| Método | Linha a acrescentar | Posição |
|---|---|---|
| `createDraftInTx` | `requireInitialReceipts(actor, receivedCount(input.installments), entry);` | logo após declarar `companyId`/`userId` |
| `update` | `requireInitialReceipts(actor, receivedCount(input.installments), entry);` | logo após declarar `companyId`/`userId` |
| `confirmInTx` | `requireInitialReceipts(actor, input.initialReceipts.length, entry);` | logo após `requireMembershipPermission(…)` |
| `updateConfirmed` | ver abaixo | logo após `const current = await this.get(companyId, id);` |

Em `updateConfirmed`:
```ts
    const newReceipts = input.installments.filter(part => 'receivedOn' in part &&
      (!part.id || !current.installments.find(existing => existing.id === part.id)?.initialReceivedOn)).length;
    requireInitialReceipts(actor, newReceipts, entry);
```
Uma parcela que já tinha `initialReceivedOn` e continua recebida não é baixa nova. As regras atuais que preservam data, forma e valor de parcela com histórico continuam na transação, como hoje.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/sales-permissions.test.ts`. Esperado: PASS.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 5.7: Anexos de vendas (`sales.attachments_view`) e `FilesService` sem `manager`

**Arquivos:**
- Alterar:
  - `backend/src/sales/sales.service.ts`
  - `backend/src/sales/sales.controller.ts`
  - `backend/src/assistant/tools/sales-tools.ts`
  - `backend/src/files/files.service.ts`
  - `backend/tests/files.test.ts`

**Decisões desta tarefa**

- **Apresentação.** `get` continua devolvendo os anexos para uso interno. O corte para o leitor (`attachments: null`) é feito pela função `presentSale` em cada saída para o cliente: HTTP e a ferramenta `consultar_venda` do Nero.
- **Upload.** O upload exige `sales.attachments_view` mais `sales.create` na rota (Tarefa 2.6). Como `sales.edit` depende de `sales.create`, isso cobre "criar ou editar" (Spec 7.2). `FilesService` só é chamado por HTTP, então não repete a checagem.
- **Uploads não anexados.** Ficam visíveis só para quem enviou, inclusive em relação ao titular (Spec 7.2, P6). Os anexos de venda seguem a permissão da rota.

- [x] **Passo 1: escrever o teste que falha**

Em `backend/tests/files.test.ts`:
- acrescente o import `import { LEGACY_COLLABORATOR } from './permission-fixtures.js';`;
- no caso `it('isola empresas e uploads privados entre colaboradores; inativação revoga acesso', …)` (linha 154), troque
  ```ts
  expect((await http('GET', `/files/${file.id}/access`, undefined, owner)).statusCode).toBe(200);
  ```
  por
  ```ts
  expect((await http('GET', `/files/${file.id}/access`, undefined, owner)).statusCode).toBe(404); // P6: upload não anexado só para quem enviou
  ```
- acrescente:
  ```ts
  it('sem sales.attachments_view: detalhe sem anexos, salvar sem attachmentIds preserva, enviar attachmentIds devolve 403 (critério 34)', async () => {
    const file = await ready();
    const created = (await http('POST', '/sales', saleInput([file.id]), owner, company, randomUUID())).json();
    await db.update(s.accountMembers).set({ permissions: LEGACY_COLLABORATOR.filter(key => key !== 'sales.attachments_view') }).where(eq(s.accountMembers.userId, seller));
    expect((await http('GET', `/sales/${created.id}`, undefined, seller)).json().attachments).toBeNull();
    expect((await http('GET', '/files', undefined, seller)).json()).toMatchObject({ statusCode: 403, permission: 'sales.attachments_view' });
    const saved = await http('PATCH', `/sales/${created.id}`, { ...saleInput(), expectedVersion: 1 }, seller);
    expect(saved.statusCode).toBe(200);
    expect(saved.json().attachments).toBeNull();
    expect((await http('GET', `/sales/${created.id}`)).json().attachments).toHaveLength(1);
    expect((await http('PATCH', `/sales/${created.id}`, { ...saleInput([file.id]), expectedVersion: 2 }, seller)).json()).toMatchObject({ statusCode: 403, permission: 'sales.attachments_view' });
    expect((await http('GET', `/sales/${created.id}`)).json().attachments).toHaveLength(1);
  });
  ```
  O `seller` é colaborador da contratação do seed, e a linha dele em `account_members` vem do `grantLegacyMembers` da Tarefa 2.9.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/files.test.ts`. Esperado: FAIL em dois casos:
- "isola empresas…": o titular ainda vê o upload (200);
- "sem sales.attachments_view…": `attachments` vem como lista, e `attachmentIds` é aceito.

- [x] **Passo 3: implementar em `SalesService`**

Em `backend/src/sales/sales.service.ts`, no nível do módulo (com `can` importado de `../permissions/actor.js`):
```ts
/** Quem não vê anexos não os altera: enviar a lista (que substitui a atual) exige `sales.attachments_view` (D18). */
function requireAttachmentChange(actor: Actor, attachmentIds: readonly string[] | undefined, entry: string) {
  if (attachmentIds !== undefined) requirePermission(actor, 'sales.attachments_view', entry);
}

/** Sem `sales.attachments_view`, o detalhe não revela anexos (D18): `null` significa "não visível". */
export function presentSale<T extends { attachments: unknown }>(actor: Actor, sale: T): Omit<T, 'attachments'> & { attachments: T['attachments'] | null } {
  return { ...sale, attachments: can(actor, 'sales.attachments_view') ? sale.attachments : null };
}
```
Acrescente `requireAttachmentChange(actor, input.attachmentIds, entry);` logo após `requireInitialReceipts(…)` em `createDraftInTx` e em `update`, e logo após `requirePermission(actor, 'sales.edit', entry);` em `updateConfirmed`. Os três ficam antes de qualquer escrita, e `syncSaleInTx` continua retornando cedo com `undefined`.

- [x] **Passo 4: saídas para o cliente**

Em `backend/src/sales/sales.controller.ts`, envolva com `presentSale(req.actor!, …)` (import de `./sales.service.js`) o resultado de todo handler que devolve uma venda: `create`, `get`, `update`, `updateConfirmed`, `confirm`, `workOrder`, a baixa (`installments/:installmentId/receipts`), o estorno (`receipts/:movementId/reverse`) e `cancel`. Exemplo:
```ts
  @Get(':id')
  async get(@Req() req: RequestContext, @Param('id') id: string) { return presentSale(req.actor!, await this.service.get(req.companyId!, parseInput(saleIdSchema, id))); }
```
`list`, `history` e `/sales/overview` não devolvem anexos e não mudam.

Em `backend/src/assistant/tools/sales-tools.ts:80`:
```ts
      const sale = presentSale(ctx.actor, await salesService.get(ctx.companyId, match.id));
```
Se o tipo de `sale` usado depois exigir `attachments` não nulo, trate `null` como "sem informação" no texto da ferramenta. Não reintroduza a lista.

- [x] **Passo 5: `FilesService` sem `manager`**

Em `backend/src/files/files.service.ts`:
- em `access`, troque `select({ role: companyUsers.role })` por `select({ userId: companyUsers.userId })` e o retorno por `return ctx;` (o tipo passa a ser o próprio `FileContext`);
- em `scope`:
  ```ts
  private scope(a: FileContext) {
    // Anexos de venda seguem `sales.attachments_view` (rota); upload ainda não anexado só para quem enviou (P6).
    return and(eq(storedFiles.companyId, a.companyId), or(eq(storedFiles.createdByUserId, a.userId), sql`${storedFiles.saleId} IS NOT NULL`))!;
  }
  ```
- em `syncSaleInTx` (linha 144), troque `(!row.saleId && !a.manager && row.createdByUserId !== ctx.userId)` por `(!row.saleId && row.createdByUserId !== ctx.userId)`.

Rode `rg "manager" backend/src/files`. Esperado: nenhuma ocorrência.

- [x] **Passo 6: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/files.test.ts`. Esperado: PASS.
- `npm run test -w backend -- tests/sales-permissions.test.ts`. Esperado: PASS.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 7: verificar e deixar no working tree.**

### Tarefa 5.8: Fechamento da Etapa 5

- [x] **Passo 1: regressão completa**

Rodar:
- `npm run backend:test`. Esperado: tudo verde.
- `npm run typecheck`. Esperado: verde.

- [x] **Passo 2: conferência da trava**

Rode `rg "status !== 'DRAFT'|Rascunho alterado ou já confirmado|Pedido não pode ser alterado nesta versão" backend/src/sales`. Esperado: nenhuma ocorrência fora de `assertDraft` e da guarda de transição de `confirmInTx` (`status !== 'DRAFT' || version`), isenta da trava pela 5.3.

- [x] **Passo 3: verificar e deixar no working tree.**

**Fechamento da Etapa 5, para o Revisor:**
- conferir as regras únicas: `assertDraft`, `requireItemPrice`/`takeKeptItem`, `requireInitialReceipts`, `requireAttachmentChange`/`presentSale` e `FinanceDatesService` com `finance.edit_dates`;
- confirmar que HTTP, Nero (`criar_venda`, `consultar_venda`) e a conversão de proposta passam pelos mesmos métodos com `actor`;
- confirmar que toda checagem acontece antes de qualquer escrita;
- confirmar que `FilesService` não tem mais lista de papéis;
- conferir o comportamento de conversão com `trustedPrices` contra D6.
- `updateConfirmed` e `confirmInTx` mantêm o 409 sem `code`. O "Editar venda" da Etapa 12 mostra a mensagem do servidor, e nenhum critério exige `VERSION_CONFLICT` nesses fluxos.

### Tarefa 5.9: Correção: desconto por unidade e casamento do rascunho (D6)

**Arquivos:**
- Alterar:
  - `backend/src/sales/sales-money.ts`
  - `backend/src/sales/sale-price-policy.ts`
  - `backend/src/sales/sales.service.ts`
- Teste:
  - `backend/tests/sales-permissions.test.ts` (acrescentar)
  - `backend/tests/crm-proposals.test.ts` (acrescentar)

**Decisões desta tarefa**
- **Desconto maior (D6), lido pelo efeito econômico.** Exige `sales.change_price` quando o desconto da linha é maior que o da referência **ou** quando o desconto por unidade é maior (`d·qRef > dRef·q`, em inteiros). Isso fecha a redução de quantidade com o mesmo desconto. Aumentar a quantidade com desconto proporcional continua exigindo a chave, pela regra literal.
- **Rascunho.** O item gravado casa pelo serviço e pelo preço quando o desconto dele cobre o novo. Entre vários, fica o de menor desconto. Assim, reduzir o desconto passa (achado 2). Sem cobertura, a referência é o catálogo com desconto zero.
- **Limitação aceita:** com várias linhas do mesmo serviço e preço e descontos diferentes, o pareamento guloso pode pedir a chave sem necessidade (falha fechado).
- A conversão continua com `trustedPrices`. A edição do rascunho convertido passa pela regra.

- [x] **Passo 1: testes que falham (venda)**

Em `backend/tests/sales-permissions.test.ts`, use o auxiliar de permissões que o arquivo já tem (`grant`). Acrescente:
```ts
const line = (quantity: string, discountAmount: string, total: string) => ({
  items: [{ serviceId, quantity, unitPrice: '100.00', discountAmount }],
  installments: [{ paymentMethod: 'PIX', amount: total, dueOn: '2026-10-20' }],
});
const editLines = (sale: { version: number; items: { id: string }[]; installments: { id: string }[] }, lines: [string, string][], total: string) => ({
  ...saleInput(), soldOn: '2026-10-13',
  items: lines.map(([quantity, discountAmount], i) => ({ id: sale.items[i].id, serviceId, quantity, unitPrice: '100.00', discountAmount })),
  installments: [{ id: sale.installments[0].id, paymentMethod: 'PIX', amount: total, dueOn: '2026-10-20' }],
  expectedVersion: sale.version,
});
const draftEdit = (sale: { id: string; version: number }, quantity: string, discountAmount: string) =>
  http('PATCH', `/sales/${sale.id}`, { ...saleInput({ items: [{ serviceId, quantity, unitPrice: '100.00', discountAmount }], installments: [] }), expectedVersion: sale.version }, member);

describe('desconto por unidade (D6, Tarefa 5.9)', () => {
  it('(a) confirmada: menos unidades com o mesmo desconto exige change_price e não grava', async () => {
    const sale = await confirmed(line('10.0000', '100.00', '900.00'));
    await grant(['sales.edit']);
    expect((await http('PATCH', `/sales/${sale.id}/confirmed`, editLines(sale, [['2.0000', '100.00']], '100.00'), member)).json()).toMatchObject({ statusCode: 403, permission: 'sales.change_price' });
    expect(await saleRow(sale.id)).toMatchObject({ version: sale.version, totalAmount: '900.00' });
  });
  it('(b) confirmada: zerar a linha reduzindo a quantidade exige change_price', async () => {
    const sale = await confirmed({ items: [{ serviceId, quantity: '2.0000', unitPrice: '100.00', discountAmount: '100.00' }, { serviceId, quantity: '1.0000', unitPrice: '100.00', discountAmount: '0.00' }],
      installments: [{ paymentMethod: 'PIX', amount: '200.00', dueOn: '2026-10-20' }] });
    await grant(['sales.edit']);
    expect((await http('PATCH', `/sales/${sale.id}/confirmed`, editLines(sale, [['1.0000', '100.00'], ['1.0000', '0.00']], '100.00'), member)).json()).toMatchObject({ statusCode: 403, permission: 'sales.change_price' });
    expect(await saleRow(sale.id)).toMatchObject({ version: sale.version, totalAmount: '200.00' });
  });
  it('(c) rascunho: menos unidades com o mesmo desconto exige change_price; desconto proporcional passa', async () => {
    const sale = await draft(line('10.0000', '100.00', '900.00'));
    await grant(['sales.create']);
    expect((await draftEdit(sale, '1.0000', '100.00')).json()).toMatchObject({ statusCode: 403, permission: 'sales.change_price' });
    expect(await saleRow(sale.id)).toMatchObject({ version: sale.version, totalAmount: '900.00' });
    expect((await draftEdit(sale, '5.0000', '50.00')).statusCode).toBe(200);
  });
  it('reduzir a quantidade sem desconto continua permitido', async () => {
    const plain = await confirmed(line('3.0000', '0.00', '300.00'));
    const open = await draft(line('10.0000', '0.00', '1000.00'));
    await grant(['sales.create', 'sales.edit']);
    expect((await http('PATCH', `/sales/${plain.id}/confirmed`, editLines(plain, [['2.0000', '0.00']], '200.00'), member)).statusCode).toBe(200);
    expect((await draftEdit(open, '2.0000', '0.00')).statusCode).toBe(200);
  });
  it('rascunho: reduzir o desconto passa; aumentar exige change_price', async () => {
    const sale = await draft(line('1.0000', '10.00', '90.00'));
    await grant(['sales.create']);
    expect((await draftEdit(sale, '1.0000', '20.00')).json()).toMatchObject({ permission: 'sales.change_price' });
    expect((await draftEdit(sale, '1.0000', '5.00')).statusCode).toBe(200);
  });
});
```
Em (b), as duas linhas têm o mesmo serviço e o mesmo preço. Qualquer ordem de `sale.items` leva ao 403.

- [x] **Passo 2: teste que falha (conversão, Spec 13)**

Em `backend/tests/crm-proposals.test.ts`:
- faça agora o item 1 do Passo 1 da 7.5 (`let account`, no `beforeEach`);
- importe `grantMember` de `./permission-fixtures.js`, `closure` de `@gestaonf/permissions` e `type HttpException` de `@nestjs/common`;
- acrescente:
```ts
it('conversão sem sales.change_price: converte com desconto e edita o rascunho mantendo os itens (D6)', async () => {
  await grantMember(db, account, seller, [...closure(['proposals.convert'])]);
  const sellerActor = (await resolveActor(db, seller, company))!;
  const p = await create({}, { assignedUserId: seller });
  await proposals.transition(ctx(), p.id, 'send', { expectedVersion: 1 }, randomUUID());
  await proposals.transition(ctx(), p.id, 'accept', { expectedVersion: 2 }, randomUUID());
  const id = String((await proposals.convert(ctx(seller), p.id, { expectedVersion: 3 }, randomUUID(), sellerActor)).saleId);
  const body = (quantity: string, discountAmount: string, amount: string) => ({ expectedVersion: 1, customerId: p.customerId, soldOn: '2026-10-13',
    items: [{ serviceId: service, quantity, unitPrice: '2500.00', discountAmount }], installments: [{ paymentMethod: 'PIX', amount, dueOn: '2026-11-13' }] });
  const denied = await sales.update(sellerActor, id, body('1.0000', '500.00', '2000.00'), 'test:proposal-update').then(() => null, (e: HttpException) => e.getResponse());
  expect(denied).toMatchObject({ permission: 'sales.change_price' });
  await expect(sales.update(sellerActor, id, body('2.0000', '500.00', '4500.00'), 'test:proposal-update')).resolves.toMatchObject({ status: 'DRAFT' });
});
```
`item()` tem 2 × 2.500,00 com 10% de desconto. O snapshot convertido grava 500,00 de desconto. O lead é atribuído ao `seller` para que ele o veja antes da Etapa 7 (mesmo padrão do caso da linha 232). Se a conversão falhar por visibilidade do CRM, pare e reporte como *Planejamento*.

- [x] **Passo 3: rodar e ver falhar**

Rodar no PowerShell:
- `npm run test -w @gestaonf/api -- tests/sales-permissions.test.ts -t "desconto por unidade"`. Esperado: FAIL em (a), (b) e (c), que hoje dão 200, e no "reduzir o desconto", que hoje dá 403.
- `npm run test -w @gestaonf/api -- tests/crm-proposals.test.ts -t "conversão sem sales.change_price"`. Esperado: FAIL, porque a redução de quantidade passa.

- [x] **Passo 4: implementar**

1. Em `backend/src/sales/sales-money.ts`, acrescente
   ```ts
   /** Quantidade em unidades de 1/10000 (escala 4, garantida pelo schema e pelo banco). */
   export function quantityUnits(quantity: string): bigint { return BigInt(quantity.replace('.', '')); }
   ```
   e use-a em `itemAmounts` (`const quantityScaled = quantityUnits(quantity);`).

2. `backend/src/sales/sale-price-policy.ts` passa a ser:
```ts
import { requirePermission, type Actor } from '../permissions/actor.js';
import { cents, quantityUnits } from './sales-money.js';

export type PricedItem = Readonly<{ serviceId: string; quantity: string; unitPrice: string; discountAmount: string }>;

/** Desconto maior que o da referência (D6): no valor da linha ou por unidade (d·qRef > dRef·q). Reduzir a quantidade mantendo o desconto baixa o preço líquido. */
export function exceedsDiscount(item: PricedItem, reference: PricedItem) {
  const discount = cents(item.discountAmount), referenceDiscount = cents(reference.discountAmount);
  return discount > referenceDiscount || discount * quantityUnits(reference.quantity) > referenceDiscount * quantityUnits(item.quantity);
}

/**
 * Regra única de preço e desconto da venda (D6).
 * Referência: o item original, ou o preço atual do catálogo com desconto zero.
 * Serviço sem preço no catálogo e sem item original tem preço livre.
 */
export function requireItemPrice(actor: Actor, item: PricedItem, original: PricedItem | undefined, catalogPrice: string | null, entry: string) {
  if (!original && catalogPrice === null) return;
  const reference = original ?? { ...item, unitPrice: catalogPrice!, discountAmount: '0.00' };
  if (cents(item.unitPrice) !== cents(reference.unitPrice) || exceedsDiscount(item, reference)) requirePermission(actor, 'sales.change_price', entry);
}

/** Rascunho sem id de item: consome o gravado do mesmo serviço e preço cujo desconto cobre o novo; entre vários, o de menor desconto. Sem cobertura, a referência é o catálogo. */
export function takeKeptItem(pool: PricedItem[], item: PricedItem): PricedItem | undefined {
  let chosen = -1;
  for (const [index, kept] of pool.entries()) {
    if (kept.serviceId !== item.serviceId || cents(kept.unitPrice) !== cents(item.unitPrice) || exceedsDiscount(item, kept)) continue;
    if (chosen < 0 || exceedsDiscount(pool[chosen], kept)) chosen = index;
  }
  return chosen < 0 ? undefined : pool.splice(chosen, 1)[0];
}
```

3. Em `backend/src/sales/sales.service.ts` (linha 284), o `select` dos itens mantidos passa a incluir `quantity: saleItems.quantity`. O item original (`itemSnapshots`) e o item de entrada já trazem `quantity`.

- [x] **Passo 5: rodar e ver passar**

Rodar no PowerShell:
- `npm run test -w @gestaonf/api -- tests/sales-permissions.test.ts` e `-- tests/crm-proposals.test.ts`. Esperado: PASS.
- `npm run backend:test` e `npm run typecheck`. Esperado: verdes.

- [x] **Passo 6: verificar e deixar no working tree.**

**Para o Revisor:**
- conferir `exceedsDiscount` como único ponto da comparação de desconto, usado pela regra e pelo casamento;
- conferir que a checagem acontece antes de qualquer escrita;
- conferir que a conversão continua confiável e que a edição do rascunho convertido passa pela regra.

---

## Etapa 6 — NFS-e, Fiscal, certificado, workers e e-mails

**Cobre:** Spec D7, D19, 4.3 (NFS-e), 4.9, 4.10 (certificado), 4.11, 7.2 (`fiscal.service.ts`, `certificate.service.ts`, `nfse-preview.service.ts`, `NfseIssuanceService`, `NfseDocumentActionsService`, `EmailsService`), 7.3 e 10 ("Teste de conexão NFS-e", "Certificado A1", "E-mails diretos").
**Critérios:** 10 (API e workers), 26 e 35 (API).

**Decisões desta etapa**

- **Assinaturas preservadas.** Os serviços fiscais mantêm `(companyId, userId, …)`. Eles são chamados pelas rotas, pelos workers e pelas suítes existentes (`nfse-lifecycle.test.ts`, `nfse-readiness.test.ts`). Cada verificação de papel vira revalidação pelo resolvedor:
  - `requireMembershipPermission` quando a regra é uma chave;
  - `requireMembershipPolicy` (nova, Tarefa 6.1) quando a rota aceita várias.
- **Workers.** A checagem duplicada nos dois workers passa a ser uma função só, `assertRequesterAllowed` (`fiscal/nfse-requester.ts`). A mensagem de falha atual não muda (Spec 7.3).
- **Eventos de documento.** Hoje existe só o de cancelamento (`nfse_document_events_type_chk IN ('101101')`). Por isso o reconcile de evento exige `sales.nfse_cancel`. Um tipo novo de evento exigirá decidir a chave na mesma função.

### Tarefa 6.1: `requireMembershipPolicy` e `assertRequesterAllowed`

**Arquivos:**
- Alterar: `backend/src/permissions/permission-resolver.ts`
- Criar: `backend/src/fiscal/nfse-requester.ts` e `backend/tests/fiscal-permissions.test.ts`

- [x] **Passo 1: escrever o teste que falha**

`backend/tests/fiscal-permissions.test.ts`:
```ts
import 'reflect-metadata';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenException, Global, Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import * as s from '@gestaonf/database/schema';
import { closure, type PermissionKey } from '@gestaonf/permissions';
import { DatabaseService } from '../src/database/database.module.js';
import { FiscalModule } from '../src/fiscal/fiscal.module.js';
import { FiscalService } from '../src/fiscal/fiscal.service.js';
import { CertificateService } from '../src/fiscal/certificate.service.js';
import { NfseIssuanceService } from '../src/fiscal/nfse-issuance.service.js';
import { NfseDocumentActionsService } from '../src/fiscal/nfse-document-actions.service.js';
import { NfseReadinessService } from '../src/fiscal/nfse-readiness.service.js';
import { assertRequesterAllowed } from '../src/fiscal/nfse-requester.js';
import { testAccount } from './account-fixture.js';
import { grantMember } from './permission-fixtures.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_fiscperm_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>, app: NestFastifyApplication;
let fiscal: FiscalService, certificates: CertificateService, issuance: NfseIssuanceService, actions: NfseDocumentActionsService, readiness: NfseReadinessService;
let owner: string, member: string, account: string, company: string;
@Global() @Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] }) class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, FiscalModule] }) class TestAppModule {}

const as = (keys: PermissionKey[]) => grantMember(db, account, member, [...closure(keys)]);
/** Qualquer 403 conta como negação, inclusive a mensagem legada por papel; outros erros vêm depois da checagem. */
async function outcome(run: () => Promise<unknown>) {
  try { await run(); return 'allowed'; } catch (error) { return error instanceof ForbiddenException ? 'denied' : 'allowed'; }
}

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  for (const m of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of m.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
  vi.stubEnv('JWT_SECRET', 'fiscal-perm-isolated-test-secret-with-at-least-32-characters'); vi.stubEnv('R2_ENABLED', 'false');
  app = await NestFactory.create<NestFastifyApplication>(TestAppModule, new FastifyAdapter(), { logger: false });
  await app.init();
  fiscal = app.get(FiscalService); certificates = app.get(CertificateService); issuance = app.get(NfseIssuanceService);
  actions = app.get(NfseDocumentActionsService); readiness = app.get(NfseReadinessService);
}, 60_000);
beforeEach(async () => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  await client.unsafe('TRUNCATE TABLE users, accounts CASCADE');
  [owner, member] = (await db.insert(s.users).values(['Titular', 'Membro'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
  account = await testAccount(db, owner);
  [company] = (await db.insert(s.companies).values({ accountId: account, name: 'Empresa' }).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([{ companyId: company, userId: owner, role: 'OWNER' }, { companyId: company, userId: member, role: 'COLLABORATOR' }]);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (app) await app.close(); if (client) await client.end();
  if (admin) {
    if (!/^gestaonf_fiscperm_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido');
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin.end();
  }
  vi.unstubAllEnvs();
});

describe('worker: solicitante revalidado (Spec 7.3, critério 10)', () => {
  const revoked = 'O solicitante não possui mais permissão fiscal na empresa ativa.';
  it('permissão presente passa; ausente ou revogada falha com a mensagem atual', async () => {
    await as(['sales.nfse_issue']);
    await expect(assertRequesterAllowed(db, company, member, 'sales.nfse_issue')).resolves.toBeUndefined();
    await expect(assertRequesterAllowed(db, company, member, 'sales.nfse_edit')).rejects.toThrow(revoked);
    await as([]);
    await expect(assertRequesterAllowed(db, company, member, 'sales.nfse_issue')).rejects.toThrow(revoked);
  });
});
```
Se `NestFactory.create` falhar por variável de ambiente ausente (chave de cifra do certificado, endereço da SEFIN), copie o `vi.stubEnv` correspondente de `tests/nfse-readiness.test.ts`.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/fiscal-permissions.test.ts`. Esperado: FAIL com "Failed to load url ../src/fiscal/nfse-requester.js".

- [x] **Passo 3: implementar**

Em `backend/src/permissions/permission-resolver.ts`, generalize a revalidação, mantendo a função de uma chave:
```ts
import { assertPolicy, type PermissionPolicy } from './actor.js';

/** Revalida vínculo ativo e uma política (uma ou várias chaves) dentro da transação ou do serviço. */
export async function requireMembershipPolicy(db: AccountDb, userId: string, companyId: string, policy: PermissionPolicy, entry: string): Promise<ResolvedMembership> {
  const [membership] = await resolveMemberships(db, userId, [companyId]);
  if (!membership) throw new ForbiddenException('Sem acesso à empresa');
  assertPolicy(membership.actor, policy, entry);
  return membership;
}

export function requireMembershipPermission(db: AccountDb, userId: string, companyId: string, key: PermissionKey, entry: string): Promise<ResolvedMembership> {
  return requireMembershipPolicy(db, userId, companyId, { kind: 'all', keys: [key] }, entry);
}
```
A implementação anterior de `requireMembershipPermission`, da Tarefa 3.1, é substituída por esta, com o mesmo contrato. O import de `requirePermission` deixa de ser usado no arquivo.

`backend/src/fiscal/nfse-requester.ts`:
```ts
import type { PermissionKey } from '@gestaonf/permissions';
import type { AccountDb } from '../accounts/account-policy.js';
import { can } from '../permissions/actor.js';
import { resolveMemberships } from '../permissions/permission-resolver.js';

/**
 * Workers de NFS-e revalidam quem pediu, no momento de executar (Spec 7.3).
 * Vínculo inativo, empresa ou contratação indisponível e permissão revogada falham com a mensagem atual.
 */
export async function assertRequesterAllowed(db: AccountDb, companyId: string, userId: string, key: PermissionKey): Promise<void> {
  const [requester] = await resolveMemberships(db, userId, [companyId]);
  if (!requester || !can(requester.actor, key)) throw new Error('O solicitante não possui mais permissão fiscal na empresa ativa.');
}
```

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/fiscal-permissions.test.ts` e `-- tests/permission-resolver.test.ts`. Esperado: PASS.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 6.2: Fiscal (`fiscal.series`, `fiscal.tax`) e certificado (`company.certificate`)

**Arquivos:**
- Alterar: `backend/src/fiscal/fiscal.service.ts` e `backend/src/fiscal/certificate.service.ts`
- Teste: `backend/tests/fiscal-permissions.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

```ts
describe('domínio fiscal por chave, sem papel (D19, critério 35)', () => {
  const cases: Array<[string, PermissionKey, () => Promise<unknown>]> = [
    ['createSeries', 'fiscal.series', () => fiscal.createSeries(company, member, {} as never)],
    ['updateSeries', 'fiscal.series', () => fiscal.updateSeries(company, member, randomUUID(), {} as never)],
    ['advanceSeries', 'fiscal.series', () => fiscal.advanceSeries(company, member, randomUUID(), {} as never)],
    ['createTaxProfile', 'fiscal.tax', () => fiscal.createTaxProfile(company, member, {} as never)],
    ['updateTaxProfile', 'fiscal.tax', () => fiscal.updateTaxProfile(company, member, randomUUID(), {} as never)],
    ['addTaxRevision', 'fiscal.tax', () => fiscal.addTaxRevision(company, member, randomUUID(), {} as never)],
    ['install', 'company.certificate', () => certificates.install(company, member, Buffer.from('nao-e-pfx'), 'senha')],
    ['disable', 'company.certificate', () => certificates.disable(company, member)],
  ];
  it.each(cases)('%s: sem a chave nega; com %s, um colaborador passa da checagem', async (_name, key, run) => {
    await as([]);
    expect(await outcome(run)).toBe('denied');
    await as([key]);
    expect(await outcome(run)).toBe('allowed');
  });
  it('fiscal.series não abre a tributação, e vice-versa', async () => {
    await as(['fiscal.series']);
    expect(await outcome(() => fiscal.createTaxProfile(company, member, {} as never))).toBe('denied');
    await as(['fiscal.tax']);
    expect(await outcome(() => fiscal.createSeries(company, member, {} as never))).toBe('denied');
  });
});
```
"allowed" significa "passou da checagem de permissão". O erro seguinte (corpo vazio, id inexistente, PFX inválido) é esperado e não é 403.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/fiscal-permissions.test.ts -t "domínio fiscal"`. Esperado: FAIL nos casos "com a chave". O colaborador recebe o 403 legado ("Somente proprietários e administradores…").

- [x] **Passo 3: implementar**

Em `backend/src/fiscal/fiscal.service.ts`:
- remova o método `requireManager` e o import de `companyUsers`, se ficar sem uso;
- acrescente `import { requireMembershipPermission } from '../permissions/permission-resolver.js';`;
- troque cada chamada:

| Método | Linha nova (no lugar de `await this.requireManager(companyId, userId);`) |
|---|---|
| `createSeries` | `await requireMembershipPermission(this.database.db, userId, companyId, 'fiscal.series', 'POST /fiscal/series');` |
| `updateSeries` | `await requireMembershipPermission(this.database.db, userId, companyId, 'fiscal.series', 'PATCH /fiscal/series/:id');` |
| `advanceSeries` | `await requireMembershipPermission(this.database.db, userId, companyId, 'fiscal.series', 'POST /fiscal/series/:id/advance');` |
| `createTaxProfile` | `await requireMembershipPermission(this.database.db, userId, companyId, 'fiscal.tax', 'POST /fiscal/tax-profiles');` |
| `updateTaxProfile` | `await requireMembershipPermission(this.database.db, userId, companyId, 'fiscal.tax', 'PATCH /fiscal/tax-profiles/:id');` |
| `addTaxRevision` | `await requireMembershipPermission(this.database.db, userId, companyId, 'fiscal.tax', 'POST /fiscal/tax-profiles/:id/revisions');` |

As leituras (`listSeries`, `listSeriesAdjustments`, `listTaxProfiles`, `previewTax`) não mudam no domínio. A rota já aceita `fiscal.*` ou `sales.create` (Tarefa 2.8).

Em `backend/src/fiscal/certificate.service.ts`:
- **`install`:**
  - troque o bloco das linhas 170–172 por:
    ```ts
    await requireMembershipPermission(this.database.db, userId, companyId, 'company.certificate', 'POST /fiscal/certificate');
    ```
  - dentro da transação, a consulta `company` deixa de fazer `innerJoin` com `companyUsers` e de selecionar `role`:
    ```ts
            await requireMembershipPermission(tx, userId, companyId, 'company.certificate', 'POST /fiscal/certificate');
            const [company] = await tx.select({ kind: companies.kind, taxId: companies.taxId, countryCode: companies.countryCode })
              .from(companies).where(and(eq(companies.id, companyId), eq(companies.status, 'ACTIVE'))).limit(1);
    ```
  - a linha `if (company.role !== 'OWNER' && company.role !== 'ADMIN') …` sai;
- **`disable`:** troque o bloco das linhas 206–208 por:
  ```ts
  await requireMembershipPermission(tx, userId, companyId, 'company.certificate', 'DELETE /fiscal/certificate');
  ```

A revalidação dentro da transação vem depois do `SELECT … FROM companies … FOR UPDATE`, na mesma ordem de `companies.service.ts` (Tarefa 3.2). Remova `companyUsers` do import se ficar sem uso.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/fiscal-permissions.test.ts`. Esperado: PASS.
- `npm run test -w backend -- tests/nfse-readiness.test.ts`. Esperado: PASS, porque o titular continua com todas as chaves.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 6.3: NFS-e: emitir × substituir × cancelar × conciliar, e prontidão

**Arquivos:**
- Alterar:
  - `backend/src/fiscal/nfse-preview.service.ts`
  - `backend/src/fiscal/nfse-issuance.service.ts`
  - `backend/src/fiscal/nfse-document-actions.service.ts`
  - `backend/src/fiscal/nfse-readiness.service.ts`
- Teste: `backend/tests/fiscal-permissions.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

```ts
describe('NFS-e por chave (D7, critério 10)', () => {
  const cases: Array<[string, PermissionKey, () => Promise<unknown>]> = [
    ['requestCancellation', 'sales.nfse_cancel', () => actions.requestCancellation(company, member, randomUUID(), randomUUID(), {} as never)],
    ['openSubstitution', 'sales.nfse_edit', () => actions.openSubstitution(company, member, randomUUID(), {} as never)],
    ['discardSubstitution', 'sales.nfse_edit', () => actions.discardSubstitution(company, member, randomUUID())],
    ['reconcileEvent (cancelamento)', 'sales.nfse_cancel', () => actions.reconcileEvent(company, member, randomUUID())],
    ['emit', 'sales.nfse_issue', () => issuance.emit(company, member, randomUUID(), randomUUID(), randomUUID())],
    ['resume (DPS)', 'sales.nfse_issue', () => issuance.resume(company, member, randomUUID())],
    ['readiness', 'sales.nfse_issue', () => readiness.check(company, member)],
    ['readiness por fiscal.series', 'fiscal.series', () => readiness.check(company, member)],
    ['teste de conexão', 'fiscal.series', () => readiness.connection(company, member)],
  ];
  it.each(cases)('%s: sem a chave nega; com %s, um colaborador passa da checagem', async (_name, key, run) => {
    await as([]);
    expect(await outcome(run)).toBe('denied');
    await as([key]);
    expect(await outcome(run)).toBe('allowed');
  });
  it('cancelar não abre substituição; teste de conexão não abre com emissão', async () => {
    await as(['sales.nfse_cancel']);
    expect(await outcome(() => actions.openSubstitution(company, member, randomUUID(), {} as never))).toBe('denied');
    expect(await outcome(() => issuance.emit(company, member, randomUUID(), randomUUID(), randomUUID()))).toBe('denied');
    await as(['sales.nfse_issue']);
    expect(await outcome(() => readiness.connection(company, member))).toBe('denied');
  });
});
```
A escolha entre `sales.nfse_issue` e `sales.nfse_edit` pela substituição aberta, na emissão e no reconcile de DPS, depende de prévia e DPS reais. Ela é coberta pelo fluxo de `tests/nfse-lifecycle.test.ts`, executado pelo titular, e pelo worker na Tarefa 6.4.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/fiscal-permissions.test.ts -t "NFS-e por chave"`. Esperado: FAIL nos casos "com a chave". O colaborador recebe o 403 legado ("Apenas proprietários e administradores podem emitir NFS-e.").

- [x] **Passo 3: implementar**

Em `backend/src/fiscal/nfse-preview.service.ts`, remova o método `manager` e o import de `companyUsers`, se ficar sem uso.

Nos três serviços abaixo, importe `requireMembershipPermission` e `requireMembershipPolicy` de `../permissions/permission-resolver.js` e troque cada `await this.previews.manager(companyId, userId);`:

| Arquivo, método | Linha nova |
|---|---|
| `nfse-document-actions.service.ts`, `requestCancellation` | `await requireMembershipPermission(this.database.db, userId, companyId, 'sales.nfse_cancel', 'POST /fiscal/nfse/documents/:id/cancel');` |
| `nfse-document-actions.service.ts`, `openSubstitution` | `await requireMembershipPermission(this.database.db, userId, companyId, 'sales.nfse_edit', 'POST /fiscal/nfse/documents/:id/substitution');` |
| `nfse-document-actions.service.ts`, `discardSubstitution` | `await requireMembershipPermission(this.database.db, userId, companyId, 'sales.nfse_edit', 'DELETE /fiscal/nfse/documents/:id/substitution');` |
| `nfse-document-actions.service.ts`, `reconcileEvent` | `// Único tipo de evento de documento hoje é o cancelamento (nfse_document_events_type_chk).` seguido de `await requireMembershipPermission(this.database.db, userId, companyId, 'sales.nfse_cancel', 'POST /fiscal/nfse/document-events/:id/reconcile');` |
| `nfse-readiness.service.ts`, `check` | `await requireMembershipPolicy(this.database.db, userId, companyId, { kind: 'any', keys: ['sales.nfse_issue', 'sales.nfse_edit', 'fiscal.series'] }, 'GET /fiscal/nfse/readiness');` |
| `nfse-readiness.service.ts`, `connection` | `await requireMembershipPermission(this.database.db, userId, companyId, 'fiscal.series', 'POST /fiscal/nfse/readiness/connection');` |

Em `nfse-issuance.service.ts`, `emit`:
- a primeira linha passa a ser:
  ```ts
      await requireMembershipPolicy(this.database.db, userId, companyId, { kind: 'any', keys: ['sales.nfse_issue', 'sales.nfse_edit'] }, 'POST /sales/:saleId/nfse/emissions');
  ```
- logo após `if (preview.saleId !== saleId) throw new NotFoundException(…)`, acrescente:
  ```ts
      // Emissão que substitui exige "Corrigir NFS-e"; a normal, "Emitir NFS-e" (D7).
      await requireMembershipPermission(this.database.db, userId, companyId, preview.substitution ? 'sales.nfse_edit' : 'sales.nfse_issue', 'POST /sales/:saleId/nfse/emissions');
  ```

Em `nfse-issuance.service.ts`, `resume`:
- a primeira linha passa a ser a mesma `requireMembershipPolicy` de `emit`, com `entry` `'POST /fiscal/nfse/dps/:id/reconcile'`;
- logo após `if (!dps?.emissionId) throw new NotFoundException('DPS não encontrada.');`, acrescente:
  ```ts
      const [emission] = await this.database.db.select({ kind: nfseEmissionRequests.kind }).from(nfseEmissionRequests)
        .where(and(eq(nfseEmissionRequests.companyId, companyId), eq(nfseEmissionRequests.id, dps.emissionId))).limit(1);
      await requireMembershipPermission(this.database.db, userId, companyId, emission?.kind === 'SUBSTITUTION' ? 'sales.nfse_edit' : 'sales.nfse_issue', 'POST /fiscal/nfse/dps/:id/reconcile');
  ```

`nfseEmissionRequests.kind` é a coluna gravada em `emit` (linha 63) e lida pelo worker em `nfse-processor.service.ts:142`. Se a coluna estiver em outra tabela, use a mesma leitura do worker e registre a diferença no relatório da tarefa.

Rode `rg "previews.manager|\.manager\(" backend/src/fiscal`. Esperado: nenhuma ocorrência.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/fiscal-permissions.test.ts`. Esperado: PASS.
- `npm run test -w backend -- tests/nfse-lifecycle.test.ts` e `-- tests/nfse-readiness.test.ts`. Esperado: PASS.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 6.4: Workers revalidam pela permissão do tipo de operação

**Arquivos:**
- Alterar: `backend/src/fiscal/nfse-processor.service.ts` e `backend/src/fiscal/nfse-event-processor.service.ts`

- [x] **Passo 1: implementar**

Em `nfse-processor.service.ts` (linhas 52–54), troque a leitura de `member` e de `company` e o `if` por:
```ts
        if (!request) throw new Error('O solicitante não possui mais permissão fiscal na empresa ativa.');
        await assertRequesterAllowed(this.database.db, companyId, request.createdByUserId, request.kind === 'SUBSTITUTION' ? 'sales.nfse_edit' : 'sales.nfse_issue');
```
A linha anterior, que lê `request`, não muda. Importe `assertRequesterAllowed` de `./nfse-requester.js`.

Em `nfse-event-processor.service.ts`, o corpo de `assertRequesterStillAllowed` (linhas 107–111) passa a ser:
```ts
  private async assertRequesterStillAllowed(companyId: string, userId: string) {
    // Evento de documento hoje é só cancelamento (nfse_document_events_type_chk).
    await assertRequesterAllowed(this.database.db, companyId, userId, 'sales.nfse_cancel');
  }
```

Remova `companyUsers` dos imports dos dois arquivos se ficar sem uso. Rode `rg "'OWNER', 'ADMIN'" backend/src/fiscal`. Esperado: nenhuma ocorrência.

- [x] **Passo 2: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/nfse-lifecycle.test.ts`. Esperado: PASS. Os casos "worker registra o cancelamento" e "fluxo completo… substituta" executam o caminho novo com o titular.
- `npm run test -w backend -- tests/fiscal-permissions.test.ts -t "worker"`. Esperado: PASS (a regra de revogação).
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 6.5: E-mails só para o titular, inclusive no dispatch

**Arquivos:**
- Alterar:
  - `backend/src/emails/emails.service.ts`
  - `backend/src/emails/email-dispatch.service.ts`
  - `backend/tests/emails.test.ts`

- [x] **Passo 1: ajustar o teste ao comportamento novo (falha)**

Em `backend/tests/emails.test.ts`, no caso `it('troca de modo/remetente ou perda de permissão encerra pendências sem emitir', …)` (linha 189), troque
```ts
    await db.update(s.companyUsers).set({ role: 'COLLABORATOR' }).where(eq(s.companyUsers.userId, owner));
```
por
```ts
    // Spec 4.11: MESSAGE/TEST só saem se quem criou ainda for o titular. O papel legado não decide mais.
    await db.update(s.accounts).set({ ownerUserId: collaborator }).where(eq(s.accounts.ownerUserId, owner));
```
Acrescente ao `describe` que contém o caso "exige autenticação…":
```ts
  it('capacidades e histórico pertencem ao titular (Spec 4.11)', async () => {
    const caps = await http('GET', '/emails/capabilities');
    expect(caps.json()).toMatchObject({ canSend: true });
    expect((await http('GET', '/emails/capabilities', undefined, collaborator)).json()).toMatchObject({ statusCode: 403, code: 'ACCOUNT_OWNER_REQUIRED' });
  });
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/emails.test.ts -t "perda de permissão"`. Esperado: FAIL. O dispatch ainda olha o papel (`OWNER` em `company_users`) e envia; `lastErrorCode` não é `send_permission_revoked`.

- [x] **Passo 3: implementar**

Em `backend/src/emails/emails.service.ts`:
- remova a constante `managerRoles`;
- `member` passa a ser:
  ```ts
  async member(ctx: EmailContext, tx: AccountDb = this.database.db) {
    const [membership] = await resolveMemberships(tx, ctx.userId, [ctx.companyId]);
    if (!membership) throw new ForbiddenException('Sem acesso à empresa');
    const [company] = await tx.select({ name: companies.name }).from(companies).where(eq(companies.id, ctx.companyId)).limit(1);
    return { accountOwner: membership.actor.accountOwner, name: company.name };
  }
  ```
  com imports de `resolveMemberships` (`../permissions/permission-resolver.js`), `type AccountDb` (`../accounts/account-policy.js`) e `AccountOwnerRequiredException` (`../permissions/actor.js`);
- nos demais métodos:

| Método | Mudança |
|---|---|
| `capabilities` | `canSend: member.accountOwner`, `testRecipient: member.accountOwner ? c.testRecipient : null` |
| `send` | `if (!member.accountOwner) throw new AccountOwnerRequiredException();` no lugar do `ForbiddenException('Somente gestores…')` |
| `test` | `if (!member.accountOwner) throw new AccountOwnerRequiredException();` no lugar do `ForbiddenException('Somente gestores…')` |
| `list` | Depois de `const member = await this.member(ctx);`, acrescente `if (!member.accountOwner) throw new AccountOwnerRequiredException();`. O filtro passa a ser `eq(emailMessages.companyId, ctx.companyId)` (o titular vê todo o histórico da empresa). |
| `get` | Mesmo `if`. O `where` perde o termo `managerRoles.includes(…) ? undefined : eq(emailMessages.createdByUserId, ctx.userId)`. |

`enqueueInTx` (linha 57) continua chamando `this.member(ctx, tx)` só para conferir o vínculo. O convite é enviado pelo titular, e essa finalidade não exige titularidade aqui (Spec 4.11: "As demais finalidades seguem como hoje").

Em `backend/src/emails/email-dispatch.service.ts` (linhas 38–40):
```ts
      const [member] = await tx.select({ id: companyUsers.userId, ownerUserId: accounts.ownerUserId }).from(companyUsers)
        .innerJoin(companies, eq(companies.id, companyUsers.companyId)).innerJoin(accounts, eq(accounts.id, companies.accountId))
        .where(/* mesmo where de hoje */).limit(1);
      if (!member) return finish('company_access_revoked');
      if (['MESSAGE', 'TEST'].includes(row.purpose) && member.ownerUserId !== row.createdByUserId) return finish('send_permission_revoked');
```
Mantenha o `where` exatamente como está e acrescente `accounts` ao import de `@gestaonf/database/schema`.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/emails.test.ts`. Esperado: PASS.
- `npm run test -w backend -- tests/users.test.ts`. Esperado: PASS (convite por e-mail intacto, critério 26).
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 6.6: Fechamento da Etapa 6

- [x] **Passo 1: varredura de papéis**

Rodar:
```
rg "'OWNER', 'ADMIN'|managerRoles|requireManager|previews\.manager|companyUsers\.role" backend/src/fiscal backend/src/emails backend/src/files backend/src/companies backend/src/sales backend/src/finance backend/src/reports backend/src/customers backend/src/services
```
Esperado: nenhuma ocorrência. Os inserts com `role: 'OWNER'`/`'COLLABORATOR'` em `company_users` são legado até a contração (Spec 5.3) e não aparecem nesse padrão.

- [x] **Passo 2: regressão completa**

Rodar `npm run backend:test` e `npm run typecheck`. Esperado: verdes.

- [x] **Passo 3: verificar e deixar no working tree.**

**Fechamento da Etapa 6, para o Revisor:**
- conferir o mapa de chaves por operação contra D7 e D19;
- conferir a escolha `nfse_issue`/`nfse_edit` pela substituição na emissão, no reconcile de DPS e no worker;
- confirmar que os dois workers usam `assertRequesterAllowed`;
- conferir `/emails` só para o titular e o dispatch que compara com `accounts.owner_user_id`;
- confirmar que não sobra nenhuma lista de papéis nos módulos já migrados.

### Tarefa 6.7: Testes permanentes da chave por tipo de emissão (achado da revisão da Etapa 6)

A revisão da Etapa 6 aprovou o código, mas a escolha entre `sales.nfse_issue` e `sales.nfse_edit` na segunda checagem de `emit`/`resume` e no worker só foi verificada por uma sondagem do Revisor. Esta tarefa torna esses cenários permanentes. Não muda código de produção.

**Arquivos:**
- Teste: `backend/tests/fiscal-permissions.test.ts` ou `backend/tests/nfse-lifecycle.test.ts` (acrescentar), com as fixtures `createWorld`, `emitAndAuthorize`, `seedEmission` (com `substitutesDocumentId`) e `grantMember`. Referência: a sondagem do Revisor em `C:\Users\pedro\AppData\Local\Temp\claude\14beb1a2549b4799\d7e65b86-3b09-4d22-9de7-defe0dda32be\scratchpad\sim\tests\nfse-probe.test.ts`.

- [x] **Passo 1: acrescentar os cenários, com um membro cujas chaves vêm de `closure`**
  - A: só `sales.nfse_issue`, emitir a substituta (prévia com substituição aberta) → 403 `sales.nfse_edit`; com `sales.nfse_edit`, passa.
  - B: só `sales.nfse_issue`, retomar DPS de emissão `SUBSTITUTION` → 403 `sales.nfse_edit`; com `sales.nfse_edit`, passa.
  - C: emite a substituta e perde `sales.nfse_edit` antes do worker → a DPS não é enviada (`RESERVED`, `sentAt` nulo) e registra "O solicitante não possui mais permissão fiscal na empresa ativa."
  - D: só `sales.nfse_edit`, emitir nota normal → 403 `sales.nfse_issue`.
- [x] **Passo 2: provar que os testes pegam regressão.** Troque temporariamente a chave da segunda checagem de `emit` (e depois a do worker) e veja o caso correspondente falhar; desfaça a troca.
- [x] **Passo 3: rodar.** `npm run test -w @gestaonf/api -- tests/fiscal-permissions.test.ts tests/nfse-lifecycle.test.ts` e `npm run backend:test`. Esperado: PASS.
- [x] **Passo 4: verificar e deixar no working tree.**

---

## Etapa 7 — CRM

**Cobre:** Spec D18 (`crm.assign`), 4.5–4.7, 7.2 (`CrmPolicyService`) e 10 (CRM: visibilidade da empresa, atribuição, edição de contato, responsáveis da agenda, relatórios de CRM).
**Critérios:** 12 (CRM) e 32.

**Decisão desta etapa:** `CrmPolicyService.access(ctx, db)` passa a resolver também o `Actor` (`resolveActor`). O tipo `CrmAccess` troca `manager` por `actor`. Com isso, os serviços do CRM continuam chamando `policy.access(ctx)` sem mudar de assinatura, e a regra de responsável fica num único lugar: `assignee`.

### Tarefa 7.1: Caracterização do CRM atual ("só os meus" e atribuição)

**Arquivos:**
- Criar: `backend/tests/crm-permissions.test.ts`

- [x] **Passo 1: escrever os testes de caracterização**

`backend/tests/crm-permissions.test.ts` segue o mesmo esqueleto de `tests/catalog-permissions.test.ts` (Tarefa 4.2):
- imports;
- `TestDatabaseModule`;
- `beforeAll`/`afterAll` com banco isolado, prefixo `gestaonf_crmperm_test_` (também no regex do `afterAll`);
- `vi.stubEnv('JWT_SECRET', …)` e `vi.stubEnv('R2_ENABLED', 'false')`.

As diferenças estão abaixo:
```ts
import { CrmModule } from '../src/crm/crm.module.js';
import { grantLegacyMembers, grantMember } from './permission-fixtures.js';
@Module({ imports: [TestDatabaseModule, CrmModule] }) class TestAppModule {}

let owner: string, a: string, b: string, m: string, account: string, company: string;
async function http(method: 'GET' | 'POST' | 'PATCH', url: string, body: unknown, userId: string) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime('5m').sign(new TextEncoder().encode(secret));
  return app.inject({ method, url, headers: { authorization: `Bearer ${token}`, 'x-company-id': company, 'idempotency-key': randomUUID(), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(body !== undefined ? { payload: JSON.stringify(body) } : {}) });
}
async function createLead(name: string, userId: string, assignedUserId?: string | null) {
  return http('POST', '/crm/leads', { lead: { name, ...(assignedUserId !== undefined ? { assignedUserId } : {}) } }, userId);
}
const names = async (userId: string) => ((await http('GET', '/crm/leads', undefined, userId)).json().items as { name: string }[]).map(i => i.name);
const leadId = async (name: string) => (await db.select().from(s.crmContacts).where(eq(s.crmContacts.name, name)))[0];

beforeEach(async () => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  await client.unsafe('TRUNCATE TABLE users, accounts CASCADE');
  [owner, a, b, m] = (await db.insert(s.users).values(['Titular', 'Ana', 'Bruno', 'Marta'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
  account = await testAccount(db, owner);
  [company] = (await db.insert(s.companies).values({ accountId: account, name: 'Empresa' }).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([
    { companyId: company, userId: owner, role: 'OWNER' }, { companyId: company, userId: a, role: 'COLLABORATOR' },
    { companyId: company, userId: b, role: 'COLLABORATOR' }, { companyId: company, userId: m, role: 'MANAGER' },
  ]);
  await grantLegacyMembers(db);
});

describe('caracterização do CRM (antes de D18 e da Spec 10)', () => {
  it('[CARACTERIZAÇÃO] colaborador vê só os leads sob sua responsabilidade; gerente vê todos', async () => {
    expect((await createLead('Lead da Ana', a)).statusCode).toBe(201);
    expect(await names(b)).not.toContain('Lead da Ana');
    expect(await names(m)).toContain('Lead da Ana');
  });
  it('[CARACTERIZAÇÃO] colaborador não atribui a outro; gerente atribui', async () => {
    expect((await createLead('Lead para Bruno', a, b)).statusCode).toBe(403);
    expect((await createLead('Lead do gerente', m, a)).statusCode).toBe(201);
    expect((await leadId('Lead do gerente')).assignedUserId).toBe(a);
  });
});
```
Se a criação de lead exigir funil padrão inexistente no seed, siga o seed de `tests/crm-leads.test.ts` (o que ele cria antes de `POST /crm/leads`) e registre o acréscimo no relatório. Se a listagem não vier em `items[].name`, use o formato real de `GET /crm/leads`.

- [x] **Passo 2: rodar e ver passar (caracterização)**

Rodar `npm run test -w backend -- tests/crm-permissions.test.ts`. Esperado: PASS (2 testes).

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 7.2: Visibilidade da empresa inteira e `Actor` no `CrmAccess`

**Arquivos:**
- Alterar:
  - `backend/src/crm/crm-policy.service.ts`
  - `backend/src/crm/leads.service.ts`
  - `backend/src/crm/meetings.service.ts`
  - `backend/src/reports/reports-read.service.ts`
  - `backend/tests/crm-permissions.test.ts`

- [x] **Passo 1: transformar a caracterização de visibilidade (teste que falha)**

Substitua o primeiro caso `[CARACTERIZAÇÃO]` por:
```ts
describe('visibilidade da empresa (Spec 10, critério 12)', () => {
  it('quem tem crm.access vê os leads de toda a empresa', async () => {
    expect((await createLead('Lead da Ana', a)).statusCode).toBe(201);
    expect(await names(b)).toContain('Lead da Ana');
    expect(await names(m)).toContain('Lead da Ana');
  });
  it('quem tem crm.edit altera lead de outro responsável, sem mudar o responsável', async () => {
    await createLead('Lead da Ana', a);
    const lead = await leadId('Lead da Ana');
    expect((await http('PATCH', `/crm/leads/${lead.id}`, { expectedVersion: lead.version, notes: 'Retornar amanhã' }, b)).statusCode).toBe(200);
    expect((await leadId('Lead da Ana')).assignedUserId).toBe(a);
  });
  it('responsáveis da agenda listam todos os membros ativos', async () => {
    const res = await http('GET', '/crm/meetings/responsibles', undefined, b);
    expect((res.json().items as { id: string }[]).map(i => i.id).sort()).toEqual([owner, a, b, m].sort());
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/crm-permissions.test.ts -t "visibilidade"`. Esperado: FAIL. Bruno não vê o lead, o PATCH de Bruno devolve 403 ("Somente o responsável…") e os responsáveis mostram só Bruno.

- [x] **Passo 3: implementar a política**

Em `backend/src/crm/crm-policy.service.ts`:
```ts
import type { Actor } from '../permissions/actor.js';
import { requirePermission } from '../permissions/actor.js';
import { resolveActor } from '../permissions/permission-resolver.js';

export type CrmAccess = CrmContext & { actor: Actor; timezone: string };
```
Em `access`, a consulta atual deixa de selecionar `role` (`select({ timezone: companies.timezone })`). Os mesmos filtros continuam, inclusive `users.status = 'ACTIVE'`. Depois do `if (!row) …`:
```ts
    const actor = await resolveActor(db, ctx.userId, ctx.companyId);
    if (!actor) throw new ForbiddenException('Sem acesso ativo à empresa');
    return { ...ctx, actor, timezone: row.timezone };
```

Os escopos passam a ser só da empresa (Spec 10: quem tem o acesso da área vê todos os registros; a rota já exigiu a chave):
```ts
  contactScope(a: CrmAccess) { return eq(crmContacts.companyId, a.companyId); }
  opportunityScope(a: CrmAccess) { return eq(crmOpportunities.companyId, a.companyId); }
  meetingScope(a: CrmAccess) { return eq(crmMeetings.companyId, a.companyId); }
  entryScope(a: CrmAccess) { return eq(crmLeadEntries.companyId, a.companyId); }
```
`contactScope` e `entryScope` perdem o parâmetro `db`. Nos chamadores que o passam (`policy.contactScope(a, db)`, `policy.contactScope(a, tx)`, `policy.entryScope(a)`), remova o segundo argumento. O typecheck aponta cada um.

Remova o método `editContact` e as duas chamadas em `leads.service.ts` (linhas 50 e 64). Mantenha nas duas linhas `this.policy.activeContact(old); expectVersion(old.version, input.expectedVersion);`. Remova `exists`, `or` e `sql` do import se ficarem sem uso.

- [x] **Passo 4: demais leituras por responsável**

| Arquivo | Mudança |
|---|---|
| `leads.service.ts:35` | `visibility: 'COMPANY' as const` |
| `meetings.service.ts:170` (`responsibles`) | Remover o termo `a.manager ? sql\`true\` : eq(users.id, a.userId)` do `and(...)` |
| `reports-read.service.ts:47` | `const terms: SQL[] = [sql\`o.company_id = ${a.companyId}::uuid\`, …]`, removendo o termo `a.manager ? … : …` |
| `reports-read.service.ts:136` | Remover o termo `a.manager ? sql\`TRUE\` : sql\`m.assigned_user_id=…\`` |
| `reports-read.service.ts:190` | `visibility: 'COMPANY' as const` |
| `reports-read.service.ts:245` | Remover a linha `AND ${a.manager ? sql\`TRUE\` : sql\`u.id=${a.userId}::uuid\`}` (filtro de responsáveis lista todos) |

Rode `rg "\.manager\b" backend/src/crm backend/src/reports`. Esperado: nenhuma ocorrência, exceto `requireManager`, que sai na Tarefa 7.4.

- [x] **Passo 5: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/crm-permissions.test.ts`. Esperado: PASS. O caso `[CARACTERIZAÇÃO]` de atribuição continua passando.
- `npm run test -w backend -- tests/crm-leads.test.ts`, `-- tests/crm-meetings.test.ts`, `-- tests/crm-proposals.test.ts` e `-- tests/reports-permissions.test.ts`.

Esperado: as falhas restantes nas suítes do CRM são só casos que afirmam a regra antiga de visibilidade:
- colaborador não vê o registro de outro (404, lista vazia);
- `visibility: 'ASSIGNED'`;
- responsáveis restritos a si.

Atualize **só** essas asserções para o comportamento novo da Spec 10 e cite "Spec 10" num comentário na linha. Qualquer outra falha é motivo para parar e reportar.

- [x] **Passo 6: verificar e deixar no working tree.**

### Tarefa 7.3: Responsável com `crm.assign` (`assignee` como regra única)

**Arquivos:**
- Alterar:
  - `backend/src/crm/crm-policy.service.ts`
  - `backend/src/crm/leads.service.ts`
  - `backend/src/crm/opportunities.service.ts`
  - `backend/src/crm/meetings.service.ts`
  - `backend/tests/crm-permissions.test.ts`
  - `backend/tests/crm-meetings.test.ts`

- [x] **Passo 1: escrever o teste que falha**

Substitua o caso `[CARACTERIZAÇÃO]` de atribuição por:
```ts
describe('responsável (D18, critério 32)', () => {
  it('sem crm.assign: criar registra o próprio usuário; outro responsável devolve 403', async () => {
    expect((await createLead('Lead da Ana', a)).statusCode).toBe(201);
    expect((await leadId('Lead da Ana')).assignedUserId).toBe(a);
    expect((await createLead('Lead para Bruno', a, b)).json()).toMatchObject({ statusCode: 403, code: 'PERMISSION_DENIED', permission: 'crm.assign' });
    expect((await createLead('Lead sem responsável', a, null)).json()).toMatchObject({ permission: 'crm.assign' });
  });
  it('sem crm.assign: editar mantendo o responsável passa; trocar devolve 403', async () => {
    await createLead('Lead da Ana', a);
    const lead = await leadId('Lead da Ana');
    expect((await http('PATCH', `/crm/leads/${lead.id}`, { expectedVersion: lead.version, assignedUserId: a, notes: 'x' }, b)).statusCode).toBe(200);
    const after = await leadId('Lead da Ana');
    expect((await http('PATCH', `/crm/leads/${lead.id}`, { expectedVersion: after.version, assignedUserId: b }, b)).json()).toMatchObject({ permission: 'crm.assign' });
    expect((await leadId('Lead da Ana')).assignedUserId).toBe(a);
  });
  it('com crm.edit e crm.assign, atribui a qualquer membro ativo', async () => {
    await createLead('Lead da Ana', a);
    const lead = await leadId('Lead da Ana');
    await grantMember(db, account, b, [...closure(['crm.edit', 'crm.assign'])]);
    expect((await http('PATCH', `/crm/leads/${lead.id}`, { expectedVersion: lead.version, assignedUserId: m }, b)).statusCode).toBe(200);
    expect((await leadId('Lead da Ana')).assignedUserId).toBe(m);
    expect((await createLead('Lead do gerente', m, a)).statusCode).toBe(201);
  });
});
```
(com `closure` importado de `@gestaonf/permissions`). Marta, a gerente migrada, tem `crm.assign` pelo conjunto Gerente (Spec 6.1).

Em `backend/tests/crm-meetings.test.ts`, acrescente um caso que use o helper de criação de reunião já existente no arquivo. Um colaborador do seed (conjunto Colaborador, sem `crm.assign`) cria a reunião com `assignedUserId` do outro colaborador, e a asserção é:
```ts
expect(res.json()).toMatchObject({ statusCode: 403, code: 'PERMISSION_DENIED', permission: 'crm.assign' });
```
Acrescente também um segundo caso: o colaborador edita uma reunião de outro responsável sem mudar o responsável e recebe 200.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/crm-permissions.test.ts -t "responsável"` e `-- tests/crm-meetings.test.ts`. Esperado: FAIL. A regra antiga usa `a.manager`, que não existe mais desde a 7.2: o typecheck acusa erro, ou o 403 vem sem `code`. A edição que mantém outro responsável devolve 403.

- [x] **Passo 3: implementar**

Em `backend/src/crm/crm-policy.service.ts`, substitua `assignee`:
```ts
  /**
   * Regra única de responsável (D18). Criar: responsável diferente de si (ou nenhum) exige `crm.assign`.
   * Editar (`current` informado): só exige `crm.assign` se o responsável mudar.
   */
  async assignee(a: CrmAccess, id: string | null, db: CrmDb, current?: { assignedUserId: string | null }) {
    const changes = current ? id !== current.assignedUserId : id !== a.userId;
    if (changes) requirePermission(a.actor, 'crm.assign', 'crm:assignee');
    if (id === null) return;
    const [member] = await db.select({ id: companyUsers.userId }).from(companyUsers).innerJoin(users, eq(users.id, companyUsers.userId))
      .where(and(eq(companyUsers.companyId, a.companyId), eq(companyUsers.userId, id), eq(companyUsers.status, 'ACTIVE'), eq(users.status, 'ACTIVE'))).for('share').limit(1);
    if (!member) throw new BadRequestException('Responsável inválido ou inativo');
  }
```

Chamadores:

| Arquivo, linha | Chamada nova |
|---|---|
| `leads.service.ts:52` | `if (patch.assignedUserId !== undefined) await this.policy.assignee(a, patch.assignedUserId, tx, old);` |
| `opportunities.service.ts:51` | `if (patch.assignedUserId !== undefined) await this.policy.assignee(a, patch.assignedUserId, tx, await this.policy.opportunity(a, id, tx));` |
| `meetings.service.ts:55` (`availability`) | `await this.policy.assignee(a, responsible, tx, exclude ? await this.policy.meeting(a, exclude, tx) : undefined);` |
| `meetings.service.ts:162` (`conflicts`) | `await this.policy.assignee(a, input.assignedUserId, this.database.db, input.excludeMeetingId ? await this.policy.meeting(a, input.excludeMeetingId) : undefined);` |
| `lead-capture.service.ts:61` e `:71` | Sem mudança. São criação e usam a regra "diferente de si". |

`availability` recebe `exclude` = id da reunião em edição e reagendamento, então a reunião existente é a referência do responsável atual. Em `opportunities.update`, o registro já está travado por `mutate`, e a nova leitura acontece na mesma transação.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/crm-permissions.test.ts`, `-- tests/crm-meetings.test.ts`, `-- tests/crm-leads.test.ts` e `-- tests/crm-proposals.test.ts`. Esperado: PASS. Um caso existente que esperava 403 de colaborador atribuindo a outro continua 403. Se ele afirmava a mensagem antiga ("Sem permissão para atribuir outro responsável"), troque só a asserção por `code: 'PERMISSION_DENIED'`.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 7.4: `requireManager` → `crm.archive`, `agenda.settings` e `proposals.settings`

**Arquivos:**
- Alterar:
  - `backend/src/crm/crm-policy.service.ts`
  - `backend/src/crm/leads.service.ts`
  - `backend/src/crm/meetings.service.ts`
  - `backend/src/crm/proposals.service.ts`
  - `backend/tests/crm-permissions.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
describe('arquivar e configurar por chave (Spec 4.5–4.7)', () => {
  it('colaborador com crm.archive arquiva; sem a chave, 403', async () => {
    await createLead('Lead da Ana', a);
    const lead = await leadId('Lead da Ana');
    expect((await http('POST', `/crm/leads/${lead.id}/archive`, { expectedVersion: lead.version }, b)).json()).toMatchObject({ statusCode: 403, permission: 'crm.archive' });
    await grantMember(db, account, b, [...closure(['crm.archive'])]);
    expect((await http('POST', `/crm/leads/${lead.id}/archive`, { expectedVersion: lead.version }, b)).statusCode).toBe(200);
  });
});
```
Se o corpo de `archive` tiver outro formato, use o de `tests/crm-leads.test.ts` para essa rota.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/crm-permissions.test.ts -t "arquivar"`. Esperado: FAIL no segundo `expect`. Bruno, com `crm.archive` e papel legado `COLLABORATOR`, recebe 403 de `requireManager`, ou o typecheck acusa `a.manager` inexistente.

- [x] **Passo 3: implementar**

Remova `requireManager` de `crm-policy.service.ts` e troque as chamadas:

| Arquivo, linha | Linha nova (no lugar de `this.policy.requireManager(a);`) |
|---|---|
| `leads.service.ts:77` (`archive`, também usado no restore) | `requirePermission(a.actor, 'crm.archive', restore ? 'POST /crm/leads/:id/restore' : 'POST /crm/leads/:id/archive');` |
| `meetings.service.ts:259` | `requirePermission(a.actor, 'agenda.settings', 'PATCH /crm/meeting-settings');` |
| `proposals.service.ts:284` | `requirePermission(a.actor, 'proposals.settings', 'PATCH /crm/proposal-settings');` |

`requirePermission` vem de `../permissions/actor.js`. Rode `rg "requireManager|\.manager\b|role !== 'COLLABORATOR'" backend/src/crm backend/src/reports`. Esperado: nenhuma ocorrência.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/crm-permissions.test.ts`, `-- tests/crm-leads.test.ts`, `-- tests/crm-meetings.test.ts` e `-- tests/crm-proposals.test.ts`. Esperado: PASS. Casos que esperavam 403 do colaborador ao arquivar ou configurar continuam 403. Se afirmavam a mensagem antiga ("Ação restrita à gestão"), troque só a asserção por `code: 'PERMISSION_DENIED'`.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 7.5: Propostas: `proposals.change_price`, `customers.create` e `crm.create` no domínio

**Arquivos:**
- Alterar:
  - `backend/src/sales/sale-price-policy.ts`
  - `backend/src/crm/proposals.service.ts`
- Teste: `backend/tests/crm-proposals.test.ts` (acrescentar)

**Decisões desta tarefa**

- **Uma regra de preço para as duas áreas (D6).** `requireItemPrice`/`takeKeptItem` ganham dois parâmetros:
  - `key`, com padrão `sales.change_price`;
  - `discountKind`, opcional.

  A proposta passa a ser o segundo consumidor real da mesma regra, sem cópia.
- **Termos da proposta.** O item da proposta não tem `id` e é regravado inteiro, como no rascunho de venda. Por isso a referência é o item gravado com os mesmos termos (serviço, preço, tipo e valor do desconto) ou, na falta dele, o catálogo com desconto zero.
  - No `PricedItem` da proposta, `discountAmount` recebe o termo digitado (`discountInput`) e `discountKind` recebe o tipo.
  - Comparar o termo, e não o valor calculado, evita duas falhas:
    - mudar a quantidade de um item com 10% não conta como mudança de desconto;
    - trocar R$ 10 por 10% não passa como "mantido".
  - Desconto em R$ também é comparado por unidade (Tarefa 5.9). O percentual já é por unidade e compara só o termo.
- **Duplicar.** Os itens de origem são a referência, então a cópia nunca exige a chave. Os preços já foram autorizados na origem.
- **Cliente novo.** O fluxo cria cliente sempre que a proposta não traz `customerId` e o lead ainda não tem cliente, com ou sem `newCustomer` (`customer()`, linhas 89–98). A Spec cita "com `newCustomer`", mas o que cria o cadastro é esse ramo. Por isso a checagem fica na criação em si, que é o ponto de controle mais forte, e cobre os dois casos.
- **Negociação nova.** `crm.create` vale para o ramo `createOpportunity`, que cria lead ou entrada por `captureInTx`.

- [x] **Passo 1: escrever o teste que falha**

Em `backend/tests/crm-proposals.test.ts`:
1. (Já feito na Tarefa 5.9; confira.) Eleve a conta do seed para o escopo do módulo (`let account: string;`) e troque, no `beforeEach`, `const accountId = await testAccount(db, owner);` por `account = await testAccount(db, owner);`. Use `account` onde o arquivo usava `accountId`.
2. Acrescente os imports:
   ```ts
   import type { HttpException } from '@nestjs/common';
   import { closure, type PermissionKey } from '@gestaonf/permissions';
   import { grantMember } from './permission-fixtures.js';
   ```
3. Acrescente ao fim do arquivo:

```ts
describe('permissões das propostas (D6, Spec 7.2)', () => {
  const as = (keys: PermissionKey[]) => grantMember(db, account, seller, [...closure(keys)]);
  const denied = (work: Promise<unknown>) => work.then(() => null, (e: HttpException) => e.getResponse());
  const catalogItem = () => ({ ...item(), discountInput: '0.00' });
  const fresh = async () => (await lead({ email: `${randomUUID()}@example.test` })).opportunityId;
  const input = (opportunityId: string, items: unknown[]) => createProposalSchema.parse({ opportunityId, newCustomer: { kind: 'PF' }, items });

  it('sem proposals.change_price: preço do catálogo passa; desconto ou outro preço devolvem 403', async () => {
    await as(['proposals.manage', 'customers.create']);
    expect(await denied(proposals.create(ctx(seller), input(await fresh(), [item()]), randomUUID()))).toMatchObject({ code: 'PERMISSION_DENIED', permission: 'proposals.change_price' });
    expect(await denied(proposals.create(ctx(seller), input(await fresh(), [{ ...catalogItem(), unitPrice: '2400.00' }]), randomUUID()))).toMatchObject({ permission: 'proposals.change_price' });
    await expect(proposals.create(ctx(seller), input(await fresh(), [catalogItem()]), randomUUID())).resolves.toMatchObject({ status: 'DRAFT' });
  });
  it('rascunho: manter os termos gravados passa; aumentar o desconto exige a chave; duplicar mantém', async () => {
    const p = await create();
    await as(['proposals.manage']);
    await expect(proposals.update(ctx(seller), p.id, { expectedVersion: 1, items: [item()] })).resolves.toMatchObject({ version: 2 });
    await expect(proposals.update(ctx(seller), p.id, { expectedVersion: 2, items: [{ ...item(), quantity: '3.0000' }] })).resolves.toMatchObject({ version: 3 });
    expect(await denied(proposals.update(ctx(seller), p.id, { expectedVersion: 3, items: [{ ...item(), discountInput: '15.00' }] }))).toMatchObject({ permission: 'proposals.change_price' });
    expect(await denied(proposals.update(ctx(seller), p.id, { expectedVersion: 3, items: [{ ...item(), discountType: 'AMOUNT' }] }))).toMatchObject({ permission: 'proposals.change_price' });
    await expect(proposals.duplicate(ctx(seller), p.id, { expectedVersion: 3 }, randomUUID())).resolves.toMatchObject({ status: 'DRAFT' });
  });
  it('desconto em R$: reduzir a quantidade com o mesmo valor exige a chave; reduzir o desconto passa (5.9)', async () => {
    const amountItem = { ...item(), discountType: 'AMOUNT', discountInput: '500.00' };
    const p = await create({ items: [amountItem] });
    await as(['proposals.manage']);
    expect(await denied(proposals.update(ctx(seller), p.id, { expectedVersion: 1, items: [{ ...amountItem, quantity: '1.0000' }] }))).toMatchObject({ permission: 'proposals.change_price' });
    await expect(proposals.update(ctx(seller), p.id, { expectedVersion: 1, items: [{ ...amountItem, quantity: '1.0000', discountInput: '250.00' }] })).resolves.toMatchObject({ version: 2 });
  });
  it('cliente novo exige customers.create; negociação nova exige crm.create', async () => {
    await as(['proposals.manage', 'proposals.change_price']);
    const before = await customerCount();
    expect(await denied(proposals.create(ctx(seller), input(await fresh(), [item()]), randomUUID()))).toMatchObject({ permission: 'customers.create' });
    expect(await customerCount()).toBe(before);
    const p = await create();
    const withOpportunity = () => createProposalSchema.parse({ customerId: p.customerId, createOpportunity: true, items: [item()] });
    expect(await denied(proposals.create(ctx(seller), withOpportunity(), randomUUID()))).toMatchObject({ permission: 'crm.create' });
    await as(['proposals.manage', 'proposals.change_price', 'crm.create']);
    await expect(proposals.create(ctx(seller), withOpportunity(), randomUUID())).resolves.toMatchObject({ customerId: p.customerId });
  });
});
```

`item()` usa o preço do catálogo (2500.00) com 10% de desconto. Por isso, sem `proposals.change_price`, só `catalogItem()` passa. `seller` vê o lead do titular porque a visibilidade é da empresa (Tarefa 7.2).

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/crm-proposals.test.ts -t "permissões das propostas"`. Esperado: FAIL, porque hoje as três criações, o aumento do desconto, a troca do tipo e a redução de quantidade com desconto em R$ passam.

- [x] **Passo 3: generalizar a regra de preço**

Em `backend/src/sales/sale-price-policy.ts`:
```ts
export type PricedItem = Readonly<{ serviceId: string; quantity: string; unitPrice: string; discountAmount: string; discountKind?: 'AMOUNT' | 'PERCENT' }>;
type PriceKey = 'sales.change_price' | 'proposals.change_price';

/** Desconto maior que o da referência (D6): sempre pelo valor do termo; por unidade quando é em dinheiro (venda, ou proposta em R$). Percentual já é por unidade. */
export function exceedsDiscount(item: PricedItem, reference: PricedItem) {
  const discount = cents(item.discountAmount), referenceDiscount = cents(reference.discountAmount);
  if (discount > referenceDiscount) return true;
  return item.discountKind !== 'PERCENT' && discount * quantityUnits(reference.quantity) > referenceDiscount * quantityUnits(item.quantity);
}

/** Regra única de preço e desconto (D6), na venda e na proposta. Referência: o item original, ou o catálogo com desconto zero. Serviço sem preço e sem original: livre. */
export function requireItemPrice(actor: Actor, item: PricedItem, original: PricedItem | undefined, catalogPrice: string | null, entry: string, key: PriceKey = 'sales.change_price') {
  if (!original && catalogPrice === null) return;
  const reference = original ?? { ...item, unitPrice: catalogPrice!, discountAmount: '0.00' };
  if (cents(item.unitPrice) !== cents(reference.unitPrice) || exceedsDiscount(item, reference)) requirePermission(actor, key, entry);
}

/** Sem id de item: consome o gravado do mesmo serviço, preço e tipo de desconto que cobre o novo; entre vários, o de menor desconto. */
export function takeKeptItem(pool: PricedItem[], item: PricedItem): PricedItem | undefined {
  let chosen = -1;
  for (const [index, kept] of pool.entries()) {
    if (kept.serviceId !== item.serviceId || kept.discountKind !== item.discountKind || cents(kept.unitPrice) !== cents(item.unitPrice) || exceedsDiscount(item, kept)) continue;
    if (chosen < 0 || exceedsDiscount(pool[chosen], kept)) chosen = index;
  }
  return chosen < 0 ? undefined : pool.splice(chosen, 1)[0];
}
```
Na venda, `discountKind` fica indefinido dos dois lados, e o comportamento da Tarefa 5.9 não muda.

- [x] **Passo 4: aplicar nas propostas**

Em `backend/src/crm/proposals.service.ts`:

1. Os imports:
   ```ts
   import { requirePermission } from '../permissions/actor.js';
   import { requireItemPrice, takeKeptItem, type PricedItem } from '../sales/sale-price-policy.js';
   ```
   e, no nível do módulo:
   ```ts
   /** Termos de preço do item da proposta no formato da regra única (D6): o desconto é o termo digitado, e o tipo entra na comparação. */
   const pricedTerms = (i: { serviceId: string; quantity: string; unitPrice: string; discountType: string; discountInput: string }): PricedItem =>
     ({ serviceId: i.serviceId, quantity: i.quantity, unitPrice: i.unitPrice, discountAmount: i.discountInput, discountKind: i.discountType as 'AMOUNT' | 'PERCENT' });
   ```
2. `items` recebe a entrada e os itens mantidos:
   ```ts
   private async items(a: CrmAccess, input: ProposalItemInput[], tx: CrmTx, entry: string, kept: readonly PricedItem[] = []) {
     if (!input.length) throw failure('PROPOSAL_SERVICE_REQUIRED', 'Selecione pelo menos um serviço');
     const rows = [], pool = [...kept];
     for (const [i, item] of input.entries()) {
       const service = await this.policy.service(a, item.serviceId, tx);
       if (!service) throw failure('PROPOSAL_SERVICE_REQUIRED', 'Selecione um serviço');
       const terms = pricedTerms(item);
       requireItemPrice(a.actor, terms, takeKeptItem(pool, terms), service.suggestedUnitPrice, entry, 'proposals.change_price');
       rows.push(/* igual ao atual */);
     }
     return rows;
   }
   ```
3. Os chamadores:

   | Método | Chamada nova |
   |---|---|
   | `create` (linha 130) | `this.items(a, input.items, tx, 'POST /crm/proposals')` |
   | `update` (linha 169) | `items ? await this.items(a, items, tx, 'PATCH /crm/proposals/:id', beforeItems.map(pricedTerms)) : beforeItems` |
   | `duplicate` (linha 237) | Extraia `const sourceItems = source.items.map(i => ({ … }))` (o mesmo `map` de hoje) e chame `this.items(a, sourceItems, tx, 'POST /crm/proposals/:id/duplicate', sourceItems.map(pricedTerms))` |

   Se `crmProposalItems.serviceId` for anulável no schema, o typecheck acusa erro no `beforeItems.map(pricedTerms)`. Nesse caso, filtre antes os itens sem serviço (`beforeItems.filter((i): i is typeof i & { serviceId: string } => i.serviceId !== null)`). Não afrouxe o tipo de `pricedTerms`.
4. Em `customer()`, logo após o bloco `if (id) { … }` (antes de `const kind = …`):
   ```ts
       requirePermission(a.actor, 'customers.create', 'POST /crm/proposals');
   ```
5. Em `contextForCreation`, logo após o bloco `if (input.opportunityId) { … }` (antes da consulta do cliente):
   ```ts
       requirePermission(a.actor, 'crm.create', 'POST /crm/proposals');
   ```

A conversão (`convert`) não muda: os preços continuam confiáveis (`trustedPrices`, Tarefa 5.5).

- [x] **Passo 5: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/crm-proposals.test.ts`. Esperado: PASS. Os casos existentes usam o titular, ou colaboradores migrados, que têm `proposals.change_price`, `customers.create` e `crm.create` (Spec 6.1).
- `npm run test -w backend -- tests/sales-permissions.test.ts`. Esperado: PASS, sem regressão da regra de venda.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 6: verificar e deixar no working tree.**

### Tarefa 7.6: Fechamento da Etapa 7

**Arquivos:** nenhum novo.

- [x] **Passo 1: varreduras**

Rodar:
- `rg -n "\.manager\b|requireManager|editContact|role !== 'COLLABORATOR'|visibility: a\." backend/src/crm backend/src/reports`. Esperado: nenhuma ocorrência.
- `rg -n "companyUsers\.role" backend/src/crm`. Esperado: nenhuma ocorrência.
- `rg -n "assignee\(" backend/src/crm`. Esperado: só a definição em `crm-policy.service.ts` e os seis chamadores da tabela da Tarefa 7.3.

- [x] **Passo 2: suíte completa**

Rodar:
- `npm run backend:test`. Esperado: tudo verde.
- `npm run typecheck`. Esperado: sem erros.

- [x] **Passo 3: verificar e deixar no working tree.**

**Fechamento da Etapa 7, para o Revisor:**
- conferir que a visibilidade do CRM é da empresa em leads, negociações, reuniões, propostas, histórico e relatórios de CRM (Spec 10, critério 12);
- conferir `assignee(a, id, db, current?)` como regra única de responsável (D18, critério 32), com o `current` lido na mesma transação nas edições;
- conferir `crm.archive`, `agenda.settings` e `proposals.settings` no domínio;
- conferir que a regra de preço da proposta reaproveita `sale-price-policy.ts` com `proposals.change_price` e compara termos, e que `customers.create` fica no ponto que cria o cliente;
- confirmar que as asserções alteradas nas suítes antigas são só as da regra antiga de visibilidade, cada uma com o comentário "Spec 10".

### Tarefa 7.7: Teste permanente da troca de responsável na negociação (achado da revisão da Etapa 7)

A revisão da Etapa 7 aprovou o código, mas `PATCH /crm/opportunities/:id` com `assignedUserId` (`opportunities.service.ts:51`) só foi verificado pela sondagem do Revisor. A Spec §13 pede a matriz de criar e editar para lead, negociação e reunião. Não muda código de produção.

**Arquivos:**
- Teste: `backend/tests/crm-permissions.test.ts` (acrescentar). Referência: `C:\Users\pedro\AppData\Local\Temp\claude\14beb1a2549b4799\d7e65b86-3b09-4d22-9de7-defe0dda32be\scratchpad\sim\tests\crm-probe.test.ts` (casos `OPP_REASSIGN`, `OPP_KEEP` e `ENTRY_OTHER`).

- [x] **Passo 1: acrescentar, com um membro sem `crm.assign`:**
  - trocar o responsável da negociação → 403 `crm.assign`, sem gravar;
  - editar a negociação mantendo o responsável → 200;
  - `POST /crm/leads/:id/entries` com `assignedUserId` de outro membro → 403 `crm.assign`.
- [x] **Passo 2: provar que o teste pega regressão.** Pule temporariamente o `assignee` no `PATCH` da negociação e veja o caso falhar; desfaça.
- [x] **Passo 3: rodar.** `npm run test -w @gestaonf/api -- tests/crm-permissions.test.ts` e `npm run backend:test`. Esperado: PASS.
- [x] **Passo 4: verificar e deixar no working tree.**

---

## Etapa 8 — Nero e assistente de suporte

**Cobre:** Spec 9, D16, D18 (`support.assistant`, `customers.export` no suporte) e 7.5 (fitness 3).
**Critérios:** 3 (Nero), 4 (Nero e suporte), 15 (fitness 3), 28 e 33.

**Decisões desta etapa**

- **`ToolPermission` em `actor.ts`.** O tipo da Spec 9 é `PermissionKey | PermissionKey[] | 'ANY_MEMBER'`, e a lista significa "qualquer uma". `toolPolicy` converte para a `PermissionPolicy` existente, sem um segundo avaliador. A lista tem uso real: `gerar_relatorio_pdf` aceita `reports.export` ou `customers.export`.
- **Orientação única (D16).** `NOT_ALLOWED_GUIDANCE` é o texto que o modelo recebe quando falta permissão, no Nero e no suporte. Os tradutores de erro (`error-translator.ts` e `support-errors.ts`) trocam a mensagem de `PermissionDeniedException`/`AccountOwnerRequiredException` por esse texto. Assim, o modelo nunca recebe o nome da permissão que falta. As respostas HTTP do site continuam como estão.
- **Condições que não são permissão.** Duas condições ficam fora de `permission`:
  - `trocar_empresa` aparece só com mais de uma empresa e ganha `available(ctx)`;
  - o esquema de `abrir_tela` depende das telas permitidas e ganha `forContext(ctx)`.

  São campos opcionais com um único uso cada, documentados no tipo.
- **Tabela de telas no pacote.** `packages/permissions/src/screens.ts` é a fonte única de caminho, rótulo, grupo e requisito. O suporte mapeia seus ids (vocabulário do modelo, em português) para os ids de tela. Os ícones ficam no frontend (Etapa 10).
  - O id da tela do Nero é `nero`: `nilo` é identificador legado.
  - O caminho de Serviços é `/servicos`, o que o suporte já usa. A rota `/serviço` continua existindo no frontend.
- **Revalidação do Nero.** `ActionService.runOperations` é usado ao propor (ensaio) e ao confirmar. A checagem fica nele, então vale nos dois momentos com o contexto recarregado em `contextFor`.

### Tarefa 8.1: `ToolPermission` e texto de orientação

**Arquivos:**
- Alterar: `backend/src/permissions/actor.ts`
- Teste: `backend/tests/permission-core.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

Em `backend/tests/permission-core.test.ts`, inclua no import de `../src/permissions/actor.js` os nomes `NOT_ALLOWED_GUIDANCE`, `isPermissionDenial`, `toolAllowed` e `toolPolicy`, e acrescente:
```ts
describe('permissão de ferramentas (Spec 9)', () => {
  it('chave, lista (qualquer uma) e ANY_MEMBER', () => {
    expect(toolPolicy('sales.access')).toEqual({ kind: 'all', keys: ['sales.access'] });
    expect(toolPolicy(['reports.export', 'customers.export'])).toEqual({ kind: 'any', keys: ['reports.export', 'customers.export'] });
    expect(toolPolicy('ANY_MEMBER')).toEqual({ kind: 'member' });
    expect(toolAllowed(actorWith(['customers.export']), ['reports.export', 'customers.export'])).toBe(true);
    expect(toolAllowed(actorWith([]), 'sales.access')).toBe(false);
    expect(toolAllowed(actorWith([]), 'ANY_MEMBER')).toBe(true);
  });
  it('orientação não cita permissões e reconhece as negações', () => {
    expect(NOT_ALLOWED_GUIDANCE).toBe(`${PERMISSION_DENIED_MESSAGE} Fale com o responsável pela conta.`);
    expect(isPermissionDenial(new PermissionDeniedException('sales.access'))).toBe(true);
    expect(isPermissionDenial(new AccountOwnerRequiredException())).toBe(true);
    expect(isPermissionDenial(new Error('x'))).toBe(false);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/permission-core.test.ts -t "ferramentas|orientação"`. Esperado: FAIL, porque os exports não existem.

- [x] **Passo 3: implementar**

Ao fim de `backend/src/permissions/actor.ts`:
```ts
/** Permissão declarada por ferramenta do Nero ou do suporte (Spec 9). Lista = qualquer uma delas. */
export type ToolPermission = PermissionKey | readonly [PermissionKey, ...PermissionKey[]] | 'ANY_MEMBER';

export const toolPolicy = (permission: ToolPermission): PermissionPolicy =>
  permission === 'ANY_MEMBER' ? { kind: 'member' } : typeof permission === 'string' ? { kind: 'all', keys: [permission] } : { kind: 'any', keys: permission };

export const toolAllowed = (actor: Actor, permission: ToolPermission) => denialOf(actor, toolPolicy(permission)) === null;

/** Texto único que o Nero e o assistente recebem quando falta permissão (D16): não cita permissões nem sugere contornos. */
export const NOT_ALLOWED_GUIDANCE = `${PERMISSION_DENIED_MESSAGE} Fale com o responsável pela conta.`;

export const isPermissionDenial = (error: unknown) => error instanceof PermissionDeniedException || error instanceof AccountOwnerRequiredException;
```

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/permission-core.test.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 8.2: Tabela de telas no pacote

**Arquivos:**
- Criar:
  - `packages/permissions/src/screens.ts`
  - `packages/permissions/tests/screens.test.ts`
- Alterar: `packages/permissions/src/index.ts`

- [x] **Passo 1: escrever o teste que falha**

`packages/permissions/tests/screens.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { ALL_PERMISSIONS, SCREENS, SCREEN_IDS, canOpenScreen, type PermissionKey } from '../src/index.js';

const viewer = (permissions: Iterable<PermissionKey>, accountOwner = false) => ({ accountOwner, permissions: new Set(permissions) });

describe('tabela de telas (Spec 8.4)', () => {
  it('requisitos são chaves do catálogo, ACCOUNT_OWNER ou ANY_MEMBER; caminhos únicos', () => {
    for (const id of SCREEN_IDS) {
      const r = SCREENS[id].requires;
      expect(r === 'ACCOUNT_OWNER' || r === 'ANY_MEMBER' || (ALL_PERMISSIONS as readonly string[]).includes(r)).toBe(true);
    }
    expect(new Set(SCREEN_IDS.map(id => SCREENS[id].path)).size).toBe(SCREEN_IDS.length);
  });
  it('sem permissões, só Meu perfil; Usuários só para o titular', () => {
    expect(SCREEN_IDS.filter(id => canOpenScreen(viewer([]), id))).toEqual(['profile']);
    expect(canOpenScreen(viewer(ALL_PERMISSIONS), 'users')).toBe(false);
    expect(canOpenScreen(viewer(ALL_PERMISSIONS, true), 'users')).toBe(true);
    expect(canOpenScreen(viewer(['fiscal.series']), 'fiscal-series')).toBe(true);
    expect(canOpenScreen(viewer(['fiscal.series']), 'fiscal-tax')).toBe(false);
  });
  it('Empresa fica em Cadastros (Spec 4)', () => {
    expect(SCREENS.company.group).toBe('records');
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run permissions:test`. Esperado: FAIL, porque `SCREENS` não existe.

- [x] **Passo 3: implementar**

`packages/permissions/src/screens.ts`:
```ts
import type { PermissionKey } from './catalog.js';

export type ScreenRequirement = PermissionKey | 'ACCOUNT_OWNER' | 'ANY_MEMBER';
export type ScreenGroup = 'crm' | 'records' | 'fiscal';
type ScreenDefinition = Readonly<{ path: string; label: string; group: ScreenGroup | null; menu: boolean; requires: ScreenRequirement }>;

/**
 * Tabela única de telas (Spec 8.4): menu, SessionGate, rota coringa, ações rápidas e `abrir_tela` do suporte.
 * A ordem é a do menu lateral. `group: null` com `menu: true` é item de primeiro nível; `menu: false` fica fora do menu lateral.
 */
export const SCREENS = {
  sales: { path: '/portal-de-servicos', label: 'Portal de Serviços', group: null, menu: true, requires: 'sales.access' },
  finance: { path: '/financeiro', label: 'Financeiro', group: null, menu: true, requires: 'finance.access' },
  crm: { path: '/crm', label: 'Leads e oportunidades', group: 'crm', menu: true, requires: 'crm.access' },
  agenda: { path: '/agenda', label: 'Agenda', group: 'crm', menu: true, requires: 'agenda.access' },
  proposals: { path: '/propostas', label: 'Propostas', group: 'crm', menu: true, requires: 'proposals.access' },
  reports: { path: '/relatorios', label: 'Relatórios', group: null, menu: true, requires: 'reports.access' },
  customers: { path: '/Clientes', label: 'Clientes', group: 'records', menu: true, requires: 'customers.access' },
  services: { path: '/servicos', label: 'Serviços', group: 'records', menu: true, requires: 'services.access' },
  company: { path: '/empresa', label: 'Empresa', group: 'records', menu: true, requires: 'company.access' },
  users: { path: '/usuarios', label: 'Usuários', group: 'records', menu: true, requires: 'ACCOUNT_OWNER' },
  'fiscal-series': { path: '/fiscal/series', label: 'Séries e numeração', group: 'fiscal', menu: true, requires: 'fiscal.series' },
  'fiscal-tax': { path: '/fiscal/tributacao', label: 'Controle de tributação', group: 'fiscal', menu: true, requires: 'fiscal.tax' },
  nero: { path: '/nero', label: 'Nero', group: null, menu: false, requires: 'nero.use' },
  profile: { path: '/meu-perfil', label: 'Meu perfil', group: null, menu: false, requires: 'ANY_MEMBER' },
} as const satisfies Record<string, ScreenDefinition>;

export type ScreenId = keyof typeof SCREENS;
export const SCREEN_IDS = Object.keys(SCREENS) as ScreenId[];
export type ScreenViewer = Readonly<{ accountOwner: boolean; permissions: ReadonlySet<PermissionKey> }>;

export function canOpenScreen(viewer: ScreenViewer, id: ScreenId): boolean {
  const requires: ScreenRequirement = SCREENS[id].requires;
  if (requires === 'ANY_MEMBER') return true;
  if (requires === 'ACCOUNT_OWNER') return viewer.accountOwner;
  return viewer.permissions.has(requires);
}
```
O `Actor` do backend satisfaz `ScreenViewer` estruturalmente. Ajuste o `menu` do Nero na Etapa 10 se o menu lateral o exibir.

Em `packages/permissions/src/index.ts`:
```ts
export { SCREENS, SCREEN_IDS, canOpenScreen } from './screens.js';
export type { ScreenGroup, ScreenId, ScreenRequirement, ScreenViewer } from './screens.js';
```

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run permissions:test` e `npm run permissions:typecheck`. Esperado: PASS e sem erros.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 8.3: Nero: `permission` por ferramenta, filtro, revalidação e fim do `role`

**Arquivos:**
- Alterar:
  - `backend/src/assistant/tools/types.ts`
  - `backend/src/assistant/tools/registry.ts`
  - `backend/src/assistant/actions/action.service.ts`
  - `backend/src/assistant/actions/error-translator.ts`
  - `backend/src/assistant/execution-context.ts`
  - `backend/src/assistant/tools/catalog-tools.ts`
  - `backend/src/assistant/tools/customer-operations.ts`
  - `backend/src/assistant/tools/service-operations.ts`
  - `backend/src/assistant/tools/sales-tools.ts`
  - `backend/src/assistant/tools/sale-operations.ts`
  - `backend/src/assistant/tools/payment-operations.ts`
  - `backend/src/assistant/tools/finance-tools.ts`
  - `backend/src/assistant/tools/report-tools.ts`
  - `backend/src/assistant/tools/session-tools.ts`
- Excluir: `backend/src/assistant/nero-policy.ts`
- Criar: `backend/tests/assistant-permissions.test.ts`

- [x] **Passo 1: escrever o teste que falha**

`backend/tests/assistant-permissions.test.ts` é autossuficiente:
- banco isolado com prefixo `gestaonf_assistantperm_test_`, também no regex do `afterAll`, e `readMigrationFiles` aplicando todas as migrações;
- sem app Nest.

Os serviços são montados como em `tests/nero-company-links.test.ts` (linhas 68–75), com as mesmas dependências e as assinaturas atuais:
```ts
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';
import { createToolRegistry } from '../src/assistant/tools/index.js';
import { ActionService } from '../src/assistant/actions/action.service.js';
import type { ExecutionContext } from '../src/assistant/execution-context.js';
import { grantMember } from './permission-fixtures.js';
import { closure, type PermissionKey } from '@gestaonf/permissions';

let registry: ReturnType<typeof createToolRegistry>, actions: ActionService;
let owner: string, member: string, account: string, company: string, customer: string, service: string;
// beforeAll: banco, migrações, `const database = { db } as DatabaseService;`, registry = createToolRegistry(database, {...}); actions = new ActionService(database, registry);

const as = (keys: PermissionKey[]) => grantMember(db, account, member, [...closure(keys)]);
const context = async (userId: string, companyCount = 1): Promise<ExecutionContext> => ({
  channel: 'WHATSAPP', userId, companyId: company, companyLinkId: randomUUID(), companyName: 'Empresa', companyCount,
  linkId: randomUUID(), conversationId: randomUUID(), runId: randomUUID(),
  actor: (await resolveActor(db, userId, company))!, timezone: 'America/Sao_Paulo', today: '2026-11-23',
});
const names = (tools: { name: string }[]) => tools.map(t => t.name).sort();

beforeEach(async () => {
  vi.restoreAllMocks();
  await client.unsafe('TRUNCATE TABLE users, accounts CASCADE');
  [owner, member] = (await db.insert(s.users).values(['Titular', 'Membro'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning()).map(u => u.id);
  account = await testAccount(db, owner);
  [company] = (await db.insert(s.companies).values({ accountId: account, name: 'Empresa' }).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([{ companyId: company, userId: owner, role: 'OWNER' }, { companyId: company, userId: member, role: 'COLLABORATOR' }]);
  // cliente e serviço (preço 100.00): o mesmo seed de tests/sales-permissions.test.ts, inclusive o que ele cria para confirmar venda
});

describe('catálogo do Nero por permissão (Spec 9, critério 4)', () => {
  it('a tabela de permissões das ferramentas é a da Spec 9', () => {
    expect(Object.fromEntries(registry.all().map(t => [t.name, t.permission]))).toEqual({
      buscar_clientes: 'customers.access', criar_cliente: 'customers.create', alterar_cliente: 'customers.edit',
      buscar_servicos: 'services.access', criar_servico: 'services.create', alterar_servico: 'services.edit',
      consultar_vendas: 'sales.access', consultar_venda: 'sales.access', criar_venda: 'sales.create', cancelar_venda: 'sales.delete',
      contas_a_receber: 'finance.access', baixar_recebimento: 'finance.receive', estornar_recebimento: 'finance.reverse',
      relatorio: 'reports.access', trocar_empresa: 'ANY_MEMBER', encerrar_assunto: 'ANY_MEMBER',
    });
  });
  it('o modelo recebe só as ferramentas permitidas; trocar_empresa só com mais de uma empresa', async () => {
    await as(['reports.access']);
    const ctx = await context(member);
    expect(names(registry.readTools(ctx))).toEqual(['encerrar_assunto', 'relatorio']);
    expect(registry.writeOperations(ctx)).toEqual([]);
    expect(names(registry.readTools(await context(member, 2)))).toContain('trocar_empresa');
    await as(['customers.create']);
    const withCustomers = await context(member);
    expect(names(registry.readTools(withCustomers))).toContain('buscar_clientes');
    expect(names(registry.writeOperations(withCustomers))).toEqual(['criar_cliente']);
  });
});

describe('ActionService revalida a permissão (Spec 9)', () => {
  const customerArgs = { tipo: 'PF', nome: 'Cliente do Nero' };
  it('sem customers.create, propor criar_cliente falha com a orientação, sem citar a permissão', async () => {
    await as(['customers.access']);
    const result = await actions.propose(await context(member), [{ tool: 'criar_cliente', args: customerArgs }]);
    expect(result).toMatchObject({ ok: false, cause: { kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE } });
    expect(await db.select().from(s.customers).where(eq(s.customers.name, 'Cliente do Nero'))).toHaveLength(0);
  });
  it('criar_venda com preço diferente sem sales.change_price é negado pelo domínio (D6)', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    await as(['sales.create']);
    const result = await actions.propose(await context(member), [{ tool: 'criar_venda', args: {
      cliente_id: customer, data: '2026-11-20', os: null, observacoes: null,
      itens: [{ servico_id: service, quantidade: '1', valor_unitario: '90.00', desconto: null, descricao: null }],
      parcelas: [{ forma: 'PIX', valor: '90.00', vencimento: '2026-11-30', recebida_em: null }],
    } }]);
    expect(result).toMatchObject({ ok: false, cause: { kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE } });
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ event: 'permission_denied', permission: 'sales.change_price' }));
  });
});
```
Antes de escrever `customerArgs`, confira os nomes dos campos em `createCustomerOperation` (`customer-operations.ts`). Use os campos mínimos obrigatórios dele, não os do exemplo.

A confirmação passa pelo mesmo `runOperations` com dryRun falso. O teste cobre a proposta, porque montar uma ação confirmável exige conversa, execução e vínculo do Nero (as FKs de `assistant_actions`). O Revisor confere que a checagem está em `runOperations`.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/assistant-permissions.test.ts`. Esperado: FAIL. `registry.all` não existe, e as ferramentas ainda usam `allowed`.

- [x] **Passo 3: tipos e registro**

`backend/src/assistant/tools/types.ts`:
- importe `import type { ToolPermission } from '../../permissions/actor.js';`;
- em `ReadTool`, troque `allowed(ctx: ExecutionContext): boolean;` por:
  ```ts
  /** Permissão exigida (Spec 9). Filtra o catálogo enviado ao modelo. */
  permission: ToolPermission;
  /** Condição de contexto que não é permissão (só `trocar_empresa`: mais de uma empresa). */
  available?(ctx: ExecutionContext): boolean;
  ```
- em `WriteOperation`, troque `allowed(ctx: ExecutionContext): boolean;` por:
  ```ts
  /** Permissão exigida (Spec 9). Conferida ao propor e de novo ao confirmar, em `ActionService.runOperations`. */
  permission: ToolPermission;
  ```

`backend/src/assistant/tools/registry.ts`:
```ts
import { toolAllowed } from '../../permissions/actor.js';
// …
  readTools(ctx: ExecutionContext) { return [...this.reads.values()].filter((tool) => toolAllowed(ctx.actor, tool.permission) && (tool.available?.(ctx) ?? true)); }
  writeOperations(ctx: ExecutionContext) { return [...this.writes.values()].filter((operation) => toolAllowed(ctx.actor, operation.permission)); }
  /** Todas as ferramentas registradas, sem filtro (fitness 3 e teste da tabela). */
  all(): (ReadTool | WriteOperation)[] { return [...this.reads.values(), ...this.writes.values()]; }
```

- [x] **Passo 4: ferramentas**

Em cada arquivo, remova `import { rules } from '../nero-policy.js';` e troque `allowed: rules.…` por:

| Arquivo | Ferramenta | Novo campo |
|---|---|---|
| `catalog-tools.ts` | `buscar_clientes` | `permission: 'customers.access'` |
| `catalog-tools.ts` | `buscar_servicos` | `permission: 'services.access'` |
| `customer-operations.ts` | `criar_cliente` | `permission: 'customers.create'` |
| `customer-operations.ts` | `alterar_cliente` | `permission: 'customers.edit'` (situação no domínio, Tarefa 4.2) |
| `service-operations.ts` | `criar_servico` | `permission: 'services.create'` |
| `service-operations.ts` | `alterar_servico` | `permission: 'services.edit'` (preço e situação no domínio, Tarefa 4.3) |
| `sales-tools.ts` | `consultar_vendas`, `consultar_venda` | `permission: 'sales.access'` |
| `sale-operations.ts` | `criar_venda` | `permission: 'sales.create'` (preço e baixa no domínio, Tarefas 5.5 e 5.6) |
| `payment-operations.ts` | `baixar_recebimento` | `permission: 'finance.receive'` |
| `payment-operations.ts` | `estornar_recebimento` | `permission: 'finance.reverse'` |
| `payment-operations.ts` | `cancelar_venda` | `permission: 'sales.delete'` |
| `finance-tools.ts` | `contas_a_receber` | `permission: 'finance.access'` |
| `report-tools.ts` | `relatorio` | `permission: 'reports.access'` (tipo no domínio, Tarefa 4.4) |
| `session-tools.ts` | `trocar_empresa` | `permission: 'ANY_MEMBER', available: (ctx) => ctx.companyCount > 1` |
| `session-tools.ts` | `encerrar_assunto` | `permission: 'ANY_MEMBER'` |

Exclua `backend/src/assistant/nero-policy.ts`.

- [x] **Passo 5: revalidação e tradução do erro**

Em `backend/src/assistant/actions/action.service.ts`, troque a linha 69 por:
```ts
        if (!handler) throw new ForbiddenException('Operação não permitida para o seu usuário');
        assertPolicy(ctx.actor, toolPolicy(handler.permission), `tool:${handler.name}`);
```
com `import { assertPolicy, toolPolicy } from '../../permissions/actor.js';`.

Em `backend/src/assistant/actions/error-translator.ts`, imediatamente antes de `if (error instanceof HttpException) {`:
```ts
  // D16: o modelo recebe só a orientação, nunca o nome da permissão que falta.
  if (isPermissionDenial(error)) return { ...base, kind: 'FORBIDDEN', message: NOT_ALLOWED_GUIDANCE, fields: [] };
```
com `import { isPermissionDenial, NOT_ALLOWED_GUIDANCE } from '../../permissions/actor.js';`. Isso vale para as escritas e para as leituras: o orquestrador usa `translateError` nas falhas de ferramenta de leitura (linha 137), o que cobre, por exemplo, o tipo de relatório negado.

- [x] **Passo 6: `ExecutionContext` sem `role`**

`backend/src/assistant/execution-context.ts`:
- remova `CompanyRole` e o campo `role`;
- troque o `Omit` de `loadExecutionContext` por `Omit<ExecutionContext, 'actor' | 'timezone' | 'today'>`;
- o corpo passa a:
```ts
  const actor = await resolveActor(db, base.userId, base.companyId);
  if (!actor) return null;
  const [company] = await db.select({ timezone: companies.timezone }).from(companies).where(eq(companies.id, base.companyId)).limit(1);
  if (!company) return null;
  return { ...base, actor, timezone: company.timezone, today: localDate(company.timezone) };
```
O vínculo ativo, a empresa e a contratação disponíveis já são exigidos por `resolveActor`. Remova `companyUsers` e `and` do import se ficarem sem uso.

- [x] **Passo 7: rodar e ver passar**

Rodar:
- `rg -n "nero-policy|rules\.|ctx\.role|CompanyRole|allowed\(" backend/src/assistant`. Esperado: nenhuma ocorrência.
- `npm run test -w backend -- tests/assistant-permissions.test.ts` e `-- tests/nero-company-links.test.ts`. Esperado: PASS.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 8: verificar e deixar no working tree.**

### Tarefa 8.4: `nero.use` na elegibilidade e resposta sem acesso

**Arquivos:**
- Alterar:
  - `backend/src/whatsapp/whatsapp-link.service.ts`
  - `backend/src/assistant/nilo.service.ts`
  - `backend/tests/nero-company-links.test.ts`
  - `backend/tests/users.test.ts` (só a fixture do caso do Nero)

- [x] **Passo 1: escrever o teste que falha**

Em `backend/tests/nero-company-links.test.ts`:
1. Acrescente `desc` ao import de `drizzle-orm` e `import { grantMember } from './permission-fixtures.js';`.
2. `pair` ganha o usuário como quarto parâmetro, com padrão `userId`: `async function pair(companyId: string, senderId: string, existingLinkId?: string, user = userId)`. Use `user` nas três chamadas internas (`createChallenge`, `confirm`, `status`).
3. Acrescente:
```ts
describe('permissão do Nero (nero.use)', () => {
  it('sem nero.use a empresa sai da elegibilidade e o Nero responde que não há acesso (critério 3)', async () => {
    const [{ accountId }] = await db.select({ accountId: schema.companies.accountId }).from(schema.companies).where(eq(schema.companies.id, companyA));
    const [{ id: member }] = await db.insert(schema.users).values({ name: 'Membro', email: `${randomUUID()}@example.test` }).returning();
    await db.insert(schema.companyUsers).values({ companyId: companyA, userId: member, role: 'COLLABORATOR' });
    await grantMember(db, accountId!, member, ['nero.use']);
    const sender = phone();
    const link = await pair(companyA, sender, undefined, member);
    expect((await links.eligibleCompanies(link.linkId, member)).map((item) => item.companyId)).toEqual([companyA]);

    await grantMember(db, accountId!, member, []);
    expect(await links.eligibleCompanies(link.linkId, member)).toEqual([]);
    await inbound(sender, 'Oi');
    const [sent] = await db.select().from(schema.whatsappOutboundMessages)
      .where(eq(schema.whatsappOutboundMessages.recipientId, sender)).orderBy(desc(schema.whatsappOutboundMessages.createdAt)).limit(1);
    expect(sent.body).toBe('Seu usuário não tem acesso ao Nero. Fale com o responsável pela conta.');
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/nero-company-links.test.ts -t "nero.use"`. Esperado: FAIL, porque a empresa continua elegível depois da revogação.

- [x] **Passo 3: implementar**

Em `backend/src/whatsapp/whatsapp-link.service.ts`, com `import { can } from '../permissions/actor.js';` e `import { resolveMemberships } from '../permissions/permission-resolver.js';`:
```ts
  /** Empresas vinculadas a este número com vínculo e acesso ativos, antes da permissão do Nero. */
  private linkedCompanies(linkId: string, userId: string) {
    return /* a consulta atual de eligibleCompanies, sem mudança */;
  }

  /** Único ponto de elegibilidade do Nero: vínculo ativo e `nero.use` na empresa (Spec 9). */
  async eligibleCompanies(linkId: string, userId: string) {
    const linked = await this.linkedCompanies(linkId, userId);
    if (!linked.length) return linked;
    const allowed = new Set((await resolveMemberships(this.database.db, userId, linked.map((item) => item.companyId)))
      .filter((membership) => can(membership.actor, 'nero.use')).map((membership) => membership.actor.companyId));
    return linked.filter((item) => allowed.has(item.companyId));
  }

  /** Distingue "sem empresa vinculada" de "sem permissão do Nero" na resposta. */
  async hasLinkedCompanies(linkId: string, userId: string) {
    return (await this.linkedCompanies(linkId, userId)).length > 0;
  }
```
A ordem da consulta (`asc(companies.name)`) é preservada, porque o filtro não reordena.

Em `backend/src/assistant/nilo.service.ts`:
- em `TEXT`, acrescente `noNeroAccess: 'Seu usuário não tem acesso ao Nero. Fale com o responsável pela conta.',`;
- troque a linha 158 por:
  ```ts
      if (!eligible.length) {
        const linked = await this.links.hasLinkedCompanies(link.id, link.userId);
        await this.plain(event, linked ? TEXT.noNeroAccess : TEXT.noCompany, linked ? 'no-nero-access' : 'no-company', link.id);
        await this.finish(batchIds); return;
      }
  ```

Com uma proposta pendente, a confirmação recalcula `eligible` e `contextFor`. Por isso, a revogação faz `contextFor` devolver `null` e encerra como hoje (`TEXT.revoked`).

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/nero-company-links.test.ts`. Esperado: PASS, inclusive os casos antigos: o titular tem `nero.use` por cálculo.

Em `backend/tests/users.test.ts`, o caso "remoção revoga apenas o contexto do Nero e reativação não restaura consentimento antigo" usa um convidado, que nasce sem permissões (D5). Ajuste só a fixture:
- importe `import { grantMember } from './permission-fixtures.js';`;
- logo depois do `await http('POST','/user-invitations/accept-existing',…)` desse caso, e antes de `service.list`, acrescente `await grantMember(db,account,stranger,['nero.use']);`.

A concessão vem depois do aceite porque, a partir da 9.5, o aceite grava as permissões do convite. Vem antes do `list` porque, a partir da 9.2, a versão inclui `account_members`. Nenhuma asserção muda.

Rodar `npm run test -w @gestaonf/api -- tests/users.test.ts` (no PowerShell). Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 8.5: Orientação no Nero (D16)

**Arquivos:**
- Alterar: `backend/src/assistant/prompt.ts`
- Teste: `backend/tests/assistant-permissions.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

```ts
import { buildInstructions } from '../src/assistant/prompt.js';

describe('orientação do Nero (D16, critério 28)', () => {
  it('orienta a falar com o responsável e não cita permissões', () => {
    const text = buildInstructions({ companyName: 'Empresa', today: '2026-11-23', companyCount: 1, canWrite: true, pendingSummary: null });
    expect(text).toContain(NOT_ALLOWED_GUIDANCE);
    expect(text).toContain('responsável pela conta');
    expect(text).toContain('Nunca cite permissões');
    expect(text).not.toMatch(/\b[a-z]+\.(access|create|edit|use|export)\b/);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/assistant-permissions.test.ts -t "orientação do Nero"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Em `backend/src/assistant/prompt.ts`, troque a linha 15 por:
```ts
    '- Se o pedido não tiver ferramenta disponível e for consultar ou cadastrar clientes ou serviços, consultar, lançar ou cancelar vendas, ver contas a receber, dar ou estornar baixa ou gerar relatório, responda exatamente: "${NOT_ALLOWED_GUIDANCE}" (literal interpolado; importar de `../permissions/actor.js`). Para outros pedidos sem ferramenta, diga com naturalidade que ainda não faz isso pelo WhatsApp e que pode ser feito no GestãoNF.',
    '- Se uma ferramenta ou proposta voltar dizendo que o usuário não tem permissão para realizar essa ação, repita essa orientação. Nunca cite permissões, papéis ou o que falta, e não sugira contornos, como pedir a outra pessoa para fazer ou usar o login de outra pessoa.',
```
Atualize `NERO_PROMPT_VERSION` para a data do dia, no formato existente (`AAAA-MM-DD.1`).

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/assistant-permissions.test.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 8.6: Suporte: ferramentas por permissão e `abrir_tela` pela tabela de telas

**Arquivos:**
- Alterar:
  - `backend/src/support/tools/tool-types.ts`
  - `backend/src/support/tools/tool-registry.ts`
  - `backend/src/support/tools/*.tool.ts` (os seis)
  - `backend/src/support/support-blocks.ts`
  - `backend/src/support/support-errors.ts`
  - `backend/src/support/support-chat.service.ts`
  - `backend/src/support/support.controller.ts`
- Criar: `backend/tests/support-permissions.test.ts`

- [x] **Passo 1: escrever o teste que falha**

`backend/tests/support-permissions.test.ts` segue o esqueleto HTTP de `tests/crm-permissions.test.ts` (Tarefa 7.1):
- banco isolado com prefixo `gestaonf_supportperm_test_`;
- `vi.stubEnv('SUPPORT_AI_ENABLED', 'false')`, além de `JWT_SECRET` e `R2_ENABLED`;
- `@Module({ imports: [TestDatabaseModule, SupportModule] })`;
- seed com `owner` (titular), `member` (`COLLABORATOR`), `account` e `company`.

```ts
import { SupportModule } from '../src/support/support.module.js';
import { SupportToolRegistry } from '../src/support/tools/tool-registry.js';
import { SupportHelpCatalog } from '../src/support/help-catalog.js';
import { NOT_ALLOWED_GUIDANCE } from '../src/permissions/actor.js';
import { resolveActor } from '../src/permissions/permission-resolver.js';

const as = (keys: PermissionKey[]) => grantMember(db, account, member, [...closure(keys)]);
const support = async (userId: string) => ({ companyId: company, userId, actor: (await resolveActor(db, userId, company))! });
const tool = async (userId: string) => ({ ...(await support(userId)), conversationId: randomUUID(), messageId: randomUUID() });
const registry = () => app.get(SupportToolRegistry);

describe('assistente de suporte por permissão (Spec 9, D18)', () => {
  it('sem support.assistant: conversa 403; ajuda abre (critério 33)', async () => {
    await as([]);
    expect((await http('GET', '/support/conversation', undefined, member)).json()).toMatchObject({ statusCode: 403, permission: 'support.assistant' });
    expect((await http('GET', '/support/help', undefined, member)).statusCode).toBe(200);
  });
  it('ferramentas oferecidas seguem as permissões (critério 4)', async () => {
    await as(['support.assistant', 'sales.access']);
    const offered = registry().definitions(await support(member)).map(d => d.name);
    expect(offered).toEqual(expect.arrayContaining(['buscar_ajuda', 'abrir_tela', 'localizar_venda_para_emissao']));
    for (const hidden of ['preparar_cadastro_cliente', 'preparar_cadastro_servico', 'gerar_relatorio_pdf']) expect(offered).not.toContain(hidden);
    expect((await registry().run(await tool(member), 'preparar_cadastro_cliente', '{}')).output).toEqual({ ok: false, erro: NOT_ALLOWED_GUIDANCE });
  });
  it('abrir_tela lista e abre só telas permitidas', async () => {
    await as(['support.assistant', 'sales.access']);
    const navigate = registry().definitions(await support(member)).find(d => d.name === 'abrir_tela')!;
    const offered = (navigate.parameters as { properties: { destino: { enum: string[] } } }).properties.destino.enum;
    expect(offered).toEqual(expect.arrayContaining(['portal_servicos', 'meu_perfil']));
    expect(offered).not.toContain('financeiro');
    expect(offered).not.toContain('usuarios');
    expect((await registry().run(await tool(member), 'abrir_tela', JSON.stringify({ destino: 'financeiro' }))).output).toEqual({ ok: false, erro: NOT_ALLOWED_GUIDANCE });
  });
  it('PDF de clientes pelo suporte exige customers.export (D18)', async () => {
    const args = JSON.stringify({ tipo: 'customers', de: null, ate: null });
    await as(['support.assistant', 'reports.export', 'customers.access']);
    expect((await registry().run(await tool(member), 'gerar_relatorio_pdf', args)).output).toEqual({ ok: false, erro: NOT_ALLOWED_GUIDANCE });
    await as(['support.assistant', 'customers.export']);
    expect((await registry().run(await tool(member), 'gerar_relatorio_pdf', args)).output).toMatchObject({ ok: true });
  });
  it('o atalho do artigo de ajuda só aponta para tela permitida', async () => {
    const catalog = app.get(SupportHelpCatalog);
    const article = catalog.ids().map(id => catalog.get(id)!).find(a => a.rota && a.rota !== 'meu_perfil')!;
    await as([]);
    expect((await http('GET', `/support/help/${article.id}`, undefined, member)).json().to).toBeNull();
    expect((await http('GET', `/support/help/${article.id}`, undefined, owner)).json().to).not.toBeNull();
  });
});
```
O `http` segue o helper da 7.1, sem `idempotency-key` obrigatório.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/support-permissions.test.ts`. Esperado: FAIL. O primeiro caso já passa desde a Tarefa 2.8; os demais falham porque `definitions` não recebe contexto e todas as ferramentas aparecem.

- [x] **Passo 3: tipo e registro**

`backend/src/support/tools/tool-types.ts`:
```ts
import type { ToolPermission } from '../../permissions/actor.js';
export type ToolSpec<A> = {
  /** Permissão exigida (Spec 9). Filtra o que o modelo recebe e é conferida de novo na execução. */
  permission: ToolPermission;
  definition: SupportToolDefinition;
  /** Só quando o próprio esquema depende do usuário (destinos permitidos de `abrir_tela`). */
  forContext?(ctx: SupportContext): SupportToolDefinition;
  schema: z.ZodType<A>;
  run: (ctx: ToolContext, args: A) => Promise<ToolResult>;
};
```

`backend/src/support/tools/tool-registry.ts`:
```ts
  definitions(ctx: SupportContext) {
    return [...this.tools.values()].filter((tool) => toolAllowed(ctx.actor, tool.permission)).map((tool) => tool.forContext?.(ctx) ?? tool.definition);
  }
  /** Todas as ferramentas registradas, sem filtro (fitness 3). */
  all() { return [...this.tools.values()]; }
```
Em `run`, logo após `if (!tool) …`:
```ts
    if (!toolAllowed(ctx.actor, tool.permission)) return { output: { ok: false, erro: NOT_ALLOWED_GUIDANCE }, blocks: [] };
```
Imports: `toolAllowed` e `NOT_ALLOWED_GUIDANCE` de `../../permissions/actor.js`, e `type SupportContext` de `../support-conversations.service.js`.

Em `backend/src/support/support-chat.service.ts`, troque `this.registry.definitions()` por `this.registry.definitions(ctx)`.

Em `backend/src/support/support-errors.ts`, na primeira linha de `httpMessage`:
```ts
  if (isPermissionDenial(error)) return NOT_ALLOWED_GUIDANCE; // D16: o modelo e o cartão não citam a permissão
```

- [x] **Passo 4: permissões das ferramentas**

| Arquivo | Ferramenta | Campo |
|---|---|---|
| `help.tool.ts` | `buscar_ajuda` | `permission: 'ANY_MEMBER'` |
| `navigate.tool.ts` | `abrir_tela` | `permission: 'ANY_MEMBER'` (destinos filtrados, abaixo) |
| `find-sale.tool.ts` | `localizar_venda_para_emissao` | `permission: 'sales.access'` |
| `report-pdf.tool.ts` | `gerar_relatorio_pdf` | `permission: ['reports.export', 'customers.export']` (tipo no domínio, Tarefa 4.5) |
| `customer-draft.tool.ts` | `preparar_cadastro_cliente` | `permission: 'customers.create'` |
| `service-draft.tool.ts` | `preparar_cadastro_servico` | `permission: 'services.create'` |

- [x] **Passo 5: destinos pela tabela de telas**

Em `backend/src/support/support-blocks.ts`, troque `destinations`, `destinationLabels` e `navigateBlock` por:
```ts
import { SCREENS, canOpenScreen, type ScreenId, type ScreenViewer } from '@gestaonf/permissions';

/** Vocabulário do modelo (ids em português) → tela da tabela única (Spec 8.4). */
export const destinations = {
  clientes: 'customers', servicos: 'services', portal_servicos: 'sales', financeiro: 'finance', relatorios: 'reports',
  fiscal_series: 'fiscal-series', fiscal_tributacao: 'fiscal-tax', empresa: 'company', crm: 'crm', agenda: 'agenda',
  propostas: 'proposals', nero: 'nero', usuarios: 'users', meu_perfil: 'profile',
} as const satisfies Record<string, ScreenId>;
export type Destination = keyof typeof destinations;
export const destinationIds = Object.keys(destinations) as [Destination, ...Destination[]];
export const destinationPath = (destination: Destination) => SCREENS[destinations[destination]].path;
export const destinationLabel = (destination: Destination) => SCREENS[destinations[destination]].label;
export const canOpenDestination = (viewer: ScreenViewer, destination: Destination) => canOpenScreen(viewer, destinations[destination]);
/** Nunca vazia: `meu_perfil` é de qualquer membro. */
export const allowedDestinations = (viewer: ScreenViewer) =>
  destinationIds.filter((destination) => canOpenDestination(viewer, destination)) as [Destination, ...Destination[]];

export const navigateBlock = (destination: Destination): NavigateBlock =>
  ({ type: 'navigate', label: `Abrir ${destinationLabel(destination)}`, to: destinationPath(destination) });
```
e `const routeValues = new Set<string>(destinationIds.map(destinationPath));`. Os caminhos e rótulos resultantes são os mesmos de hoje.

`backend/src/support/tools/navigate.tool.ts`:
```ts
import { z } from 'zod';
import type { SupportToolDefinition } from '../llm/support-llm.client.js';
import { NOT_ALLOWED_GUIDANCE } from '../../permissions/actor.js';
import { allowedDestinations, canOpenDestination, destinationIds, destinationLabel, navigateBlock, type Destination } from '../support-blocks.js';
import type { ToolSpec } from './tool-types.js';

const definitionFor = (ids: readonly [Destination, ...Destination[]]): SupportToolDefinition => ({
  type: 'function', name: 'abrir_tela', strict: true,
  description: `Mostra um botão para o usuário abrir uma tela do sistema. Destinos: ${ids.map((id) => `${id} (${destinationLabel(id)})`).join(', ')}.`,
  parameters: { type: 'object', properties: { destino: { type: 'string', enum: ids } }, required: ['destino'], additionalProperties: false },
});

export function navigateTool(): ToolSpec<{ destino: Destination }> {
  return {
    permission: 'ANY_MEMBER',
    definition: definitionFor(destinationIds),
    forContext: (ctx) => definitionFor(allowedDestinations(ctx.actor)),
    schema: z.strictObject({ destino: z.enum(destinationIds) }),
    async run(ctx, { destino }) {
      if (!canOpenDestination(ctx.actor, destino)) return { output: { ok: false, erro: NOT_ALLOWED_GUIDANCE }, blocks: [] };
      return { output: { ok: true, botao: destinationLabel(destino) }, blocks: [navigateBlock(destino)] };
    },
  };
}
```

Em `backend/src/support/support.controller.ts`:
- troque o import de `destinations` por `canOpenDestination, destinationPath`;
- o handler `article` recebe `@Req() request: RequestContext` como primeiro parâmetro, e o `to` passa a ser:
```ts
    const to = article.rota && canOpenDestination(request.actor!, article.rota) ? destinationPath(article.rota) : null;
    return { id: article.id, titulo: article.titulo, to, conteudo: article.conteudo };
```
`help-catalog.ts` continua validando `rota in destinations`, sem mudança.

- [x] **Passo 6: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/support-permissions.test.ts`. Esperado: PASS.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 7: verificar e deixar no working tree.**

### Tarefa 8.7: Suporte: confirmação revalida a ação, e orientação nas instruções (D16)

**Arquivos:**
- Alterar:
  - `backend/src/support/support-actions.service.ts`
  - `backend/src/support/support-instructions.ts`
- Teste: `backend/tests/support-permissions.test.ts` (acrescentar)

- [x] **Passo 1: escrever o teste que falha**

```ts
import { SupportActionsService } from '../src/support/support-actions.service.js';
import { SupportConversationsService } from '../src/support/support-conversations.service.js';
import { buildSupportInstructions } from '../src/support/support-instructions.js';

describe('confirmação e orientação do suporte', () => {
  it('confirmar cadastro revalida customers.create; a ação continua pendente (Spec 9)', async () => {
    await as(['support.assistant', 'customers.create']);
    const ctx = await support(member), conversations = app.get(SupportConversationsService);
    const conversation = await conversations.activeOrCreate(ctx);
    const messageId = await conversations.startAssistantMessage(ctx, conversation.id, null);
    const block = await app.get(SupportActionsService).prepare({ ...ctx, conversationId: conversation.id, messageId }, 'CREATE_CUSTOMER', { kind: 'PF', name: 'Cliente do suporte' });
    await as(['support.assistant']);
    expect((await http('POST', `/support/actions/${block.actionId}/confirm`, undefined, member)).json()).toMatchObject({ statusCode: 403, code: 'PERMISSION_DENIED', permission: 'customers.create' });
    expect(await db.select().from(s.customers)).toHaveLength(0);
    expect((await db.select().from(s.supportActions))[0].status).toBe('PENDING');
  });
  it('instruções trazem a orientação de D16 sem lista de permissões (critério 28)', () => {
    const text = buildSupportInstructions({ topics: [{ id: 'empresa', titulo: 'Empresa' }], companyName: 'Empresa', today: '2026-11-23' });
    expect(text).toContain('responsável pela conta');
    expect(text).toContain('Não liste permissões');
    expect(text).not.toMatch(/\b[a-z]+\.(access|create|edit|use|export|assistant)\b/);
  });
});
```
Se a assinatura de `activeOrCreate` ou de `startAssistantMessage` diferir do uso em `support-chat.service.ts` (linhas 35 e 38), siga a de lá.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/support-permissions.test.ts -t "confirmação e orientação"`. Esperado: FAIL. A confirmação cria o cliente (200), e as instruções não têm a regra.

- [x] **Passo 3: implementar**

Em `backend/src/support/support-actions.service.ts`:
```ts
import type { PermissionKey } from '@gestaonf/permissions';
import { requirePermission } from '../permissions/actor.js';

/** Permissão de cada ação confirmável do suporte (Spec 9), revalidada na confirmação. */
export const ACTION_PERMISSIONS = { CREATE_CUSTOMER: 'customers.create', CREATE_SERVICE: 'services.create' } as const satisfies Record<ActionKind, PermissionKey>;
```
Em `confirm`, troque `await this.claimable(ctx, id);` por:
```ts
    const pending = await this.claimable(ctx, id);
    requirePermission(ctx.actor, ACTION_PERMISSIONS[pending.kind as ActionKind], 'POST /support/actions/:id/confirm');
```
A negação ocorre antes do `UPDATE … CONFIRMED`, então a ação fica `PENDING` e nada é gravado. A resposta HTTP é o 403 padrão do site.

Em `backend/src/support/support-instructions.ts`, acrescente depois da linha "Se faltar um dado obrigatório…":
```ts
    'Se o usuário perguntar por que não tem acesso, não consegue fazer algo ou não vê uma funcionalidade, oriente apenas a falar com o responsável pela conta (quem enviou o convite). Não liste permissões, papéis ou o que falta, e não sugira contornos, como pedir a outra pessoa para fazer ou usar o login de outra pessoa. Se o tópico permissoes-e-acesso estiver na lista de tópicos, você pode indicá-lo.',
    'Quando uma ferramenta responder que o usuário não tem permissão para realizar essa ação, repita essa resposta sem acrescentar detalhes.',
```
O tópico `permissoes-e-acesso` é criado na Etapa 13. Até lá, a regra continua válida sem ele.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/support-permissions.test.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 8.8: Fitness 3 (ferramentas) e fechamento da Etapa 8

**Arquivos:**
- Alterar: `backend/tests/permission-fitness.test.ts`

- [x] **Passo 1: escrever o teste**

Acrescente ao fim de `backend/tests/permission-fitness.test.ts`, com os imports correspondentes:
```ts
import { ALL_PERMISSIONS } from '@gestaonf/permissions';
import type { ToolPermission } from '../src/permissions/actor.js';
import { createToolRegistry, type ReadServices } from '../src/assistant/tools/index.js';
import { SupportToolRegistry } from '../src/support/tools/tool-registry.js';
import { SupportHelpCatalog } from '../src/support/help-catalog.js';
import { ACTION_PERMISSIONS, type SupportActionsService } from '../src/support/support-actions.service.js';

describe('fitness 3: ferramentas declaram permissão', () => {
  /** Únicas ferramentas liberadas a qualquer membro: sessão, ajuda e navegação (que filtra os destinos). */
  const ANY_MEMBER_TOOLS = new Set(['trocar_empresa', 'encerrar_assunto', 'buscar_ajuda', 'abrir_tela']);
  const problems: string[] = [];
  const check = (where: string, name: string, permission: ToolPermission | undefined) => {
    if (permission === 'ANY_MEMBER') { if (!ANY_MEMBER_TOOLS.has(name)) problems.push(`${where} ${name}: ANY_MEMBER fora da lista`); return; }
    const keys = permission === undefined ? [] : typeof permission === 'string' ? [permission] : [...permission];
    if (!keys.length || keys.some(key => !(ALL_PERMISSIONS as readonly string[]).includes(key))) problems.push(`${where} ${name}: permissão ausente ou inválida`);
  };
  it('Nero, suporte e ações confirmáveis declaram permissão válida (critério 15)', () => {
    for (const tool of createToolRegistry({ db } as unknown as DatabaseService, {} as ReadServices).all()) check('nero', tool.name, tool.permission);
    const support = new SupportToolRegistry(SupportHelpCatalog.load(), {} as SupportActionsService, { db } as unknown as DatabaseService, {} as SalesService, {} as ReportsReadService);
    for (const tool of support.all()) check('suporte', tool.definition.name, tool.permission);
    for (const [kind, key] of Object.entries(ACTION_PERMISSIONS)) check('ação', kind, key);
    expect(Object.keys(ACTION_PERMISSIONS).sort()).toEqual(['CREATE_CUSTOMER', 'CREATE_SERVICE']);
    expect(problems).toEqual([]);
  });
});
```
As fábricas só guardam as dependências: nenhuma é chamada na construção. Se o typecheck apontar que `ReadServices` não é exportado de `tools/index.ts`, exporte o tipo (já é `export type` na linha 20).

- [x] **Passo 2: rodar e provar a detecção**

Rodar `npm run test -w backend -- tests/permission-fitness.test.ts -t "fitness 3"`. Esperado: PASS.

Prove a detecção com duas trocas temporárias:
1. Troque a permissão de `buscar_servicos` por `'ANY_MEMBER'` e rode. Esperado: FAIL com `nero buscar_servicos: ANY_MEMBER fora da lista`.
2. Faça um cast em `find-sale.tool.ts` (`permission: 'sales.acess' as never`) e rode. Esperado: FAIL com `permissão ausente ou inválida`.

Restaure as duas mudanças e confirme PASS.

- [x] **Passo 3: varreduras**

Rodar:
- `rg -n "allowed\(|rules\.|nero-policy|ctx\.role" backend/src/assistant backend/src/support`. Esperado: nenhuma ocorrência.
- `rg -n "definitions\(\)" backend/src/support`. Esperado: nenhuma ocorrência.

- [x] **Passo 4: suíte completa**

Rodar `npm run backend:test`, `npm run typecheck` e `npm run permissions:test`. Esperado: tudo verde.

- [x] **Passo 5: verificar e deixar no working tree.**

**Fechamento da Etapa 8, para o Revisor:**
- conferir a tabela de ferramentas do Nero contra a Spec 9;
- conferir que `ActionService.runOperations` aplica `assertPolicy` ao propor e ao confirmar;
- conferir que `nero.use` só é decidido em `eligibleCompanies` e que o texto de sem acesso aparece só quando há vínculo;
- conferir que o modelo (Nero e suporte) nunca recebe o nome de uma permissão: nem em instruções, nem em saídas de ferramenta, nem em erros traduzidos;
- conferir que `abrir_tela` e o atalho do artigo usam `canOpenScreen` da tabela única;
- conferir que a confirmação de ação do suporte revalida antes de mudar o estado;
- **verificação manual do critério 28** (comportamento do modelo, não determinístico): com a IA ativa e um usuário sem `finance.access`, perguntar "por que não consigo ver o Financeiro?" ao assistente e ao Nero. A resposta deve orientar a falar com o responsável, sem citar permissões nem sugerir alternativa. Registrar o resultado no relatório da etapa.

### Tarefa 8.9: Testes mais fortes de orientação e da confirmação do suporte (achados da revisão da Etapa 8)

A revisão da Etapa 8 aprovou o código. Faltam dois reforços de teste. Não muda código de produção.

**Arquivos:**
- Teste: `backend/tests/assistant-permissions.test.ts` e `backend/tests/support-permissions.test.ts` (alterar). Referência: `C:\Users\pedro\AppData\Local\Temp\claude\14beb1a2549b4799\d7e65b86-3b09-4d22-9de7-defe0dda32be\scratchpad\sim\tests\sup-probe.test.ts` (caso `SUP_CONFIRM_OK`).

- [x] **Passo 1: "não cita permissões" cobre o catálogo inteiro.** Nos dois testes de instruções, troque a regex por `for (const key of ALL_PERMISSIONS) expect(text).not.toContain(key);` (importe `ALL_PERMISSIONS` de `@gestaonf/permissions`). Prove a detecção inserindo temporariamente `sales.nfse_issue` nas instruções e vendo o teste falhar; desfaça.
- [x] **Passo 2: caminho positivo da confirmação do suporte.** Acrescente o caso `SUP_CONFIRM_OK`: membro com `support.assistant` e `customers.create`, cartão gravado com `finishAssistantMessage(messageId, { blocks: [block], … })`; esperado 200, ação `CONFIRMED` e o cliente criado.
- [x] **Passo 3: rodar.** `npm run test -w @gestaonf/api -- tests/assistant-permissions.test.ts tests/support-permissions.test.ts` e `npm run backend:test`. Esperado: PASS.
- [x] **Passo 4: verificar e deixar no working tree.**

---

## Etapa 9 — Gestão de usuários

**Cobre:** Spec 8.2, D5, D11, 7.5 (fitness 5) e 6.4 (rotas legadas, antecipadas).
**Critérios:** 1, 2, 13 (aceite), 14, 18 e 19.

**Decisões desta etapa**

- **403 para membro, 404 para estranho.** Hoje, as rotas `/accounts/:accountId/...` devolvem 404 a quem não é titular (`AccountsService.owner`). Os critérios 2 e 19 exigem 403.
  - O `UsersService` ganha `requireOwner`, que só converte o 404 em `ACCOUNT_OWNER_REQUIRED` quando o usuário é membro da contratação. Ele já sabe que ela existe.
  - Para quem não pertence à contratação, continua 404, sem revelar a existência dela.
  - `AccountsService.owner` não muda, porque também atende `POST /companies` e o aceite.
- **Ordem de travas única:** `account_members` primeiro, depois `company_users` em ordem de `company_id`. Vale no `PUT access`, no `POST users/:id/deactivate` (que usa `updateCompanies`) e no aceite, para evitar deadlock entre eles.
- **Versão do membro.** O hash passa a incluir a linha de `account_members` (rótulo, permissões e `version`). Nos poucos membros sem linha, a versão usa `null`, e o `PUT` cria a linha sob trava antes de conferir.
- **Regras únicas no `users.service.ts`, como funções de módulo:**
  - `requireValidPermissions` usa o `validate` do pacote e devolve 422, sem completar dependências em silêncio;
  - `accessChanges` calcula a diferença para a auditoria (D11).
- **Adendo aprovado pelo Pedro em 23/11/2026.** Bloquear novos convites para quem já tem vínculo ativo na contratação e orientar o titular a editar o acesso pela lista. Convites já pendentes continuam válidos e, no aceite por membro ativo, acrescentam os vínculos preservando o acesso vigente.
- **Alterar o acesso de um convite.** Se as empresas mudam, segue o caminho do reenvio atual (novo link, e-mail e cooldown). Se mudam só o rótulo ou as permissões, a `version` sobe sem novo e-mail, e o link continua válido.
  - Por isso, `delivery` passa a ser o e-mail mais recente do convite, sem filtrar pela versão. Depois de um reenvio, o mais recente continua sendo o do link atual.
- **Rotas legadas removidas (Spec 6.4, decisão do Pedro em 23/11/2026).** `PATCH users/:id/companies` sai na Tarefa 9.3 e `PATCH user-invitations/:id/companies` na 9.4, junto das rotas que as substituem. Não há telemetria nem prazo de observação. Saem também `membershipSelectionSchema`, `invitationCompaniesSchema` e o ramo `companyIds` de `rotate`. `updateCompanies` continua, porque `POST users/:id/deactivate` o usa. A coluna `company_users.role` e o campo `role` de `/companies` ficam para a contração (E.4/E.5).
  - Da 9.3 até a 11.4, a `UsersPage` antiga do working tree chama as rotas removidas e recebe 404 ao salvar. Nada é implantado nesse intervalo (implantação única, E.2). O `client.ts` só perde as chamadas na 11.2, para não quebrar o typecheck do frontend. Esse 404 não é regressão.

### Tarefa 9.1: Gestão de usuários exige o titular (403 para membros)

**Arquivos:**
- Alterar:
  - `backend/src/users/users.service.ts`
  - `backend/tests/users.test.ts`

- [x] **Passo 1: escrever o teste que falha**

Em `backend/tests/users.test.ts`:
1. Inclua `'PUT'` no tipo do `method` de `http`.
2. Importe `import { ALL_PERMISSIONS } from '@gestaonf/permissions';`. O `grantMember` já foi importado na 8.4.
3. No caso "titular é protegido; convidado não administra usuários…" (linha 203), troque `expect((await http('GET',`/accounts/${account}/users`,undefined,stranger)).statusCode).toBe(404);` por:
   ```ts
   expect((await http('GET',`/accounts/${account}/users`,undefined,stranger)).json()).toMatchObject({ statusCode:403, code:'ACCOUNT_OWNER_REQUIRED' }); // Spec 8.2, critério 19
   ```
   A asserção de `POST /companies` (404) não muda: é outra rota, fora desta Spec.
4. Acrescente ao `describe` principal:
```ts
  it('membro com rótulo Proprietário e todas as permissões não gerencia usuários (critérios 2 e 19)',async()=>{
    const created=await invite([companyA],'stranger@example.test');await http('POST','/user-invitations/accept-existing',{token:created.token},stranger);
    await grantMember(db,account,stranger,[...ALL_PERMISSIONS],'OWNER');
    for (const [method,url] of [['GET',`/accounts/${account}/users`],['GET',`/accounts/${account}/users/capacity`],['POST',`/accounts/${account}/user-invitations`]] as const) {
      const res=await http(method,url,method==='POST'?{name:'X',email:'x@example.test',companyIds:[companyA]}:undefined,stranger,randomUUID());
      expect(res.json()).toMatchObject({ statusCode:403, code:'ACCOUNT_OWNER_REQUIRED' });
    }
    expect((await http('GET',`/accounts/${accountB}/users`,undefined,owner)).statusCode).toBe(404);
  });
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/users.test.ts -t "titular|Proprietário"`. Esperado: FAIL, porque hoje é 404.

- [x] **Passo 3: implementar**

Em `backend/src/users/users.service.ts`:
- Imports: `Logger` de `@nestjs/common` e `AccountOwnerRequiredException` de `../permissions/actor.js`.
- No nível do módulo: `type OwnerDb = Parameters<AccountsService['owner']>[2];`.
- Na classe:
```ts
  private readonly logger = new Logger(UsersService.name);

  /** Só o titular gerencia usuários (Spec 8.2). Membro da contratação recebe 403; quem não pertence a ela, 404 (não revela a contratação). */
  private async requireOwner(accountId: string, actor: string, db: OwnerDb = this.database.db, lock = false, requireActive = false) {
    try {
      return await this.accountService.owner(accountId, actor, db, lock, requireActive);
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
      const [member] = await (db ?? this.database.db).select({ userId: companyUsers.userId }).from(companyUsers).innerJoin(companies, eq(companies.id, companyUsers.companyId))
        .where(and(eq(companies.accountId, accountId), eq(companyUsers.userId, actor))).limit(1);
      if (!member) throw error;
      this.logger.warn({ event: 'permission_denied', userId: actor, accountId, permission: 'ACCOUNT_OWNER', entry: 'accounts/:accountId/users' });
      throw new AccountOwnerRequiredException();
    }
  }
```
- Troque `this.accountService.owner(` por `this.requireOwner(` em `capacity`, nas duas chamadas de `command`, em `updateCompanies` (linha 217) e em `list`.
- **Não** troque em `lockToken` (linha 146): ali a titularidade é a do criador do convite, no aceite.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/users.test.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 9.2: Lista e versão com rótulo e permissões

**Arquivos:**
- Alterar:
  - `backend/src/users/users.service.ts`
  - `backend/tests/users.test.ts`

- [x] **Passo 1: escrever o teste que falha**

Acrescente os auxiliares após `latestRow`:
```ts
async function memberRow(userId = stranger) {
  const list=await service.list(account,owner,{search:'',limit:25,offset:0});
  return list.items.find((i:Record<string,unknown>)=>i.type==='MEMBER'&&i.id===userId) as { id:string; version:string; roleLabel:string; permissions:string[]; accountOwner:boolean; companies:{ companyId:string; status:string }[] };
}
async function joined(companyIds=[companyA]) {
  const created=await invite(companyIds,'stranger@example.test');
  expect((await http('POST','/user-invitations/accept-existing',{token:created.token},stranger)).statusCode).toBe(200);
  return memberRow();
}
```
e o caso:
```ts
  it('lista mostra rótulo e permissões; a versão muda quando o acesso muda (Spec 8.2)',async()=>{
    const before=await joined();
    expect((await memberRow(owner))).toMatchObject({ roleLabel:'OWNER', accountOwner:true, permissions:[...ALL_PERMISSIONS] });
    await grantMember(db,account,stranger,['customers.access'],'MANAGER');
    const after=await memberRow();
    expect(after).toMatchObject({ roleLabel:'MANAGER', permissions:['customers.access'], accountOwner:false });
    expect(after.version).not.toBe(before.version);
    expect((await http('POST',`/accounts/${account}/users/${stranger}/deactivate`,{version:before.version},owner,randomUUID())).statusCode).toBe(409);
    expect((await http('POST',`/accounts/${account}/users/${stranger}/deactivate`,{version:after.version},owner,randomUUID())).statusCode).toBe(200);
  });
```
`grantMember` faz upsert e incrementa a `version` (Tarefa 2.3). Se a fixture não incrementar, use `db.update(s.accountMembers).set({ roleLabel:'MANAGER', permissions:['customers.access'], version: 2 })` no lugar dela.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/users.test.ts -t "lista mostra"`. Esperado: FAIL, porque não há `roleLabel` nem `permissions`, e a versão não muda.

- [x] **Passo 3: implementar**

Em `backend/src/users/users.service.ts`, inclua `accountMembers` no import do schema, e `ALL_PERMISSIONS` e os tipos `PermissionKey` e `RoleLabel` de `@gestaonf/permissions`.

1. Leitura do acesso:
   ```ts
   type AccessRow = typeof accountMembers.$inferSelect;
   // na classe:
   private async accessRow(tx: AccountTx, accountId: string, userId: string, lock = false): Promise<AccessRow | null> {
     const query = tx.select().from(accountMembers).where(and(eq(accountMembers.accountId, accountId), eq(accountMembers.userId, userId))).limit(1);
     const [row] = await (lock ? query.for('update') : query);
     return row ?? null;
   }
   ```
2. `memberRows` ganha `lock = false` e, quando verdadeiro, `.for('update', { of: companyUsers })`, mantendo o `orderBy(asc(companyUsers.companyId))`. O campo `role` continua: é legado, sai na contração.
3. `memberVersion`:
   ```ts
   private memberVersion(rows: Awaited<ReturnType<UsersService['memberRows']>>, access: AccessRow | null) {
     return hash({ companies: rows.map(r => ({ companyId: r.companyId, status: r.status, role: r.role, version: r.version })),
       access: access && { roleLabel: access.roleLabel, permissions: access.permissions, version: access.version } });
   }
   ```
4. Em `list`, no laço de membros:
   ```ts
   for (const user of ids) {
     const bindings = await this.memberRows(tx, accountId, user.id), isOwner = user.id === account.ownerUserId;
     const access = isOwner ? null : await this.accessRow(tx, accountId, user.id);
     members.push({ ...user, type: 'MEMBER', status: isOwner ? 'OWNER' : bindings.some(r => r.status === 'ACTIVE') ? 'ACTIVE' : 'INACTIVE', companies: bindings,
       accountOwner: isOwner, roleLabel: isOwner ? 'OWNER' : access?.roleLabel ?? 'COLLABORATOR', permissions: isOwner ? [...ALL_PERMISSIONS] : access?.permissions ?? [],
       version: this.memberVersion(bindings, access) });
   }
   ```
5. `publicInvitation` acrescenta `roleLabel: i.roleLabel, permissions: i.permissions`.
6. Em `inviteDetails`, a consulta de `mail` perde o termo `eq(emailMessages.invitationVersion, invitation.version)` e fica `where(eq(emailMessages.invitationId, invitation.id))`. Ver "Decisões desta etapa".
7. Em `updateCompanies`, logo após o `if (userId === account.ownerUserId) …`:
   ```ts
      const access = await this.accessRow(tx, accountId, userId, true);
      const before = await this.memberRows(tx, accountId, userId, true);
   ```
   (substitui a leitura atual de `before`), com `this.memberVersion(before, access)` na conferência e `this.memberVersion(memberships, access)` no retorno.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/users.test.ts`. Esperado: PASS. Os casos antigos leem a versão pela própria lista e não fixam o valor.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 9.3: `PUT users/:userId/access` num único comando, e remoção do `PATCH users/:id/companies`

**Arquivos:**
- Alterar:
  - `backend/src/users/users.schemas.ts`
  - `backend/src/users/users.service.ts`
  - `backend/src/users/users.controller.ts`
  - `backend/tests/users.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
const putAccess=(body:Record<string,unknown>,key=randomUUID(),userId=stranger,as=owner)=>http('PUT',`/accounts/${account}/users/${userId}/access`,body,as,key);
const events=(type:string)=>db.select().from(s.userManagementEvents).where(eq(s.userManagementEvents.eventType,type));
const seller=['sales.access','sales.create','customers.access','services.access'];

describe('acesso do membro (Spec 8.2, D11)',()=>{
  it('grava empresas, rótulo e permissões num comando, com evento e idempotência (critério 14)',async()=>{
    const m=await joined(), key=randomUUID();
    const body={ version:m.version, companyIds:[companyA,companyB], roleLabel:'MANAGER', permissions:seller };
    const first=await putAccess(body,key);
    expect(first.statusCode).toBe(200);
    expect((await putAccess(body,key)).json()).toEqual(first.json());
    const [event,...others]=await events('MEMBER_ACCESS_CHANGED');
    expect(others).toHaveLength(0);
    expect(event.changes).toMatchObject({ companies:{ added:[companyB], removed:[] }, roleLabel:{ before:'COLLABORATOR', after:'MANAGER' }, permissions:{ removed:[] } });
    expect([...(event.changes as { permissions:{ added:string[] } }).permissions.added].sort()).toEqual([...seller].sort());
    const companiesSeen=(await http('GET','/companies',undefined,stranger)).json() as { id:string; permissions:string[]; roleLabel:string }[];
    expect(companiesSeen.filter(c=>c.id!==otherCompany).map(c=>c.id).sort()).toEqual([companyA,companyB].sort());
    expect(companiesSeen.find(c=>c.id===companyA)).toMatchObject({ roleLabel:'MANAGER' });
    expect([...companiesSeen.find(c=>c.id===companyA)!.permissions].sort()).toEqual([...seller].sort());
  });
  it('valida chaves e dependências sem completar em silêncio, sem gravar nada',async()=>{
    const m=await joined();
    expect((await putAccess({ version:m.version, companyIds:[companyA], roleLabel:'COLLABORATOR', permissions:['sales.create'] })).json())
      .toMatchObject({ statusCode:422, code:'PERMISSION_DEPENDENCY_MISSING', missing:expect.arrayContaining([{ permission:'sales.create', requires:'sales.access' }]) });
    expect((await putAccess({ version:m.version, companyIds:[companyA], roleLabel:'COLLABORATOR', permissions:['sales.fly'] })).json())
      .toMatchObject({ statusCode:422, code:'UNKNOWN_PERMISSION', unknown:['sales.fly'] });
    expect((await putAccess({ version:m.version, companyIds:[companyA], roleLabel:'ADMIN', permissions:[] })).statusCode).toBe(400);
    expect((await memberRow()).permissions).toEqual([]);
  });
  it('versão, corrida e chave reutilizada',async()=>{
    const m=await joined();
    const body=(permissions:string[])=>({ version:m.version, companyIds:[companyA], roleLabel:'COLLABORATOR', permissions });
    const statuses=(await Promise.all([putAccess(body(['customers.access'])),putAccess(body(['services.access']))])).map(r=>r.statusCode).sort();
    expect(statuses).toEqual([200,409]);
    expect((await putAccess(body(['customers.access']))).json()).toMatchObject({ code:'VERSION_CONFLICT' });
    const key=randomUUID(), fresh=await memberRow();
    await putAccess({ ...body([]), version:fresh.version },key);
    expect((await putAccess({ ...body(['customers.access']), version:fresh.version },key)).json()).toMatchObject({ code:'IDEMPOTENCY_CONFLICT' });
    expect(await events('MEMBER_ACCESS_CHANGED')).toHaveLength(2);
  });
  it('titular protegido e usuário fora da contratação (critério 1)',async()=>{
    const root=await memberRow(owner);
    expect((await putAccess({ version:root.version, companyIds:[companyA], roleLabel:'OWNER', permissions:[] },randomUUID(),owner)).json()).toMatchObject({ code:'OWNER_PROTECTED' });
    expect((await putAccess({ version:'a'.repeat(64), companyIds:[companyA], roleLabel:'COLLABORATOR', permissions:[] },randomUUID(),randomUUID())).statusCode).toBe(404);
  });
  it('sem empresas desativa e preserva a linha de permissões (Spec 8.2)',async()=>{
    const m=await joined();
    expect((await putAccess({ version:m.version, companyIds:[], roleLabel:'COLLABORATOR', permissions:['customers.access'] })).statusCode).toBe(200);
    expect(await memberRow()).toMatchObject({ permissions:['customers.access'] });
    expect((await http('GET','/companies',undefined,stranger)).json().map((c:{id:string})=>c.id)).toEqual([otherCompany]);
  });
});
```
Acrescente também ao `describe('acesso do membro…')`:
```ts
  it('PATCH users/:id/companies foi removida; o PUT access a substitui (Spec 6.4)',async()=>{
    const m=await joined();
    expect((await http('PATCH',`/accounts/${account}/users/${stranger}/companies`,{companyIds:[companyB],version:m.version},owner,randomUUID())).statusCode).toBe(404);
    expect((await memberRow()).companies.filter(c=>c.status==='ACTIVE').map(c=>c.companyId)).toEqual([companyA]);
  });
```
Migre para o `PUT` o caso "gestão de empresas libera vagas e preserva identidade e vínculos externos", sem mudar as asserções:
- linha 197 de hoje: `const changed=await putAccess({companyIds:[companyB],version:member.version,roleLabel:'COLLABORATOR',permissions:[]});expect(changed.statusCode).toBe(200);`
- linha 200 de hoje: `expect((await putAccess({companyIds:[companyB],version:member.version,roleLabel:'COLLABORATOR',permissions:[]})).statusCode).toBe(409);`

`putAccess` fica no escopo do módulo. O caso "remoção revoga apenas o contexto do Nero…" continua chamando `service.updateCompanies`, que permanece para o `deactivate`.

O membro nasce do convite padrão, sem permissões (Tarefa 9.5). Até a 9.5, `joined()` usa o aceite atual. Se ele não criar a linha em `account_members`, o `PUT` cria (ver Passo 3), e os casos acima continuam válidos.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/users.test.ts -t "acesso do membro"`. Esperado: FAIL, porque o `PUT` não existe e o `PATCH …/companies` legado ainda responde 200.

- [x] **Passo 3: esquemas**

Em `backend/src/users/users.schemas.ts`:
```ts
import { ROLE_LABELS } from '@gestaonf/permissions';
const roleLabelSchema = z.enum(ROLE_LABELS);
/** Chaves como texto: desconhecidas viram 422 UNKNOWN_PERMISSION no serviço (Spec 8.2), não 400. */
const permissionsSchema = z.array(z.string().min(1).max(64)).max(200);
const membershipCompanies = z.array(z.uuid()).max(100).refine(v => new Set(v).size === v.length, 'Empresas repetidas').transform(v => v.sort());
export const memberAccessSchema = z.strictObject({ version: z.string().length(64), companyIds: membershipCompanies, roleLabel: roleLabelSchema, permissions: permissionsSchema });
export type MemberAccessInput = z.output<typeof memberAccessSchema>;
```
Apague o `membershipSelectionSchema` atual (`users.schemas.ts:6`): só a rota removida o usava.

- [x] **Passo 4: serviço**

Em `backend/src/users/users.service.ts`, inclua `UnprocessableEntityException` no import do Nest, `validate` no de `@gestaonf/permissions` e `type MemberAccessInput` no de `./users.schemas.js`. No nível do módulo:
```ts
type Access = { roleLabel: RoleLabel; permissions: PermissionKey[] };

/** Regra única de validação do conjunto (Spec 8.2): o servidor valida e não completa dependências. */
function requireValidPermissions(input: readonly string[]): PermissionKey[] {
  const result = validate(input);
  if (result.ok) return result.permissions;
  throw new UnprocessableEntityException(result.code === 'UNKNOWN_PERMISSION'
    ? { statusCode: 422, code: result.code, message: 'Permissão desconhecida', unknown: result.unknown }
    : { statusCode: 422, code: result.code, message: 'Faltam permissões exigidas por outras marcadas', missing: result.missing });
}

/** Diferença de acesso para a auditoria (D11). */
function accessChanges(before: Access | null, after: Access) {
  const had = new Set(before?.permissions ?? []), has = new Set(after.permissions);
  return { roleLabel: { before: before?.roleLabel ?? null, after: after.roleLabel },
    permissions: { added: after.permissions.filter(k => !had.has(k)), removed: (before?.permissions ?? []).filter(k => !has.has(k)) } };
}
```

Extraia de `updateCompanies` (linhas 211–227, sem o evento) o método que aplica vínculos e cotas, usado pelos dois fluxos:
```ts
  /** Regras atuais de vínculos e cotas (revoga convites pendentes, reativa, desativa e revoga o Nero). Devolve a diferença. */
  private async applyCompanies(tx: AccountTx, accountId: string, actor: string, userId: string, before: Awaited<ReturnType<UsersService['memberRows']>>, companyIds: string[]) {
    // corpo atual das linhas 211–227, sem mudança
    return { added: added.map(c => c.id), removed: removed.map(r => r.companyId) };
  }
```
`updateCompanies` passa a chamar `const changes = await this.applyCompanies(tx, accountId, actor, userId, before, companyIds);` e grava `MEMBER_COMPANIES_CHANGED` com `changes`. O formato do evento atual é mantido. `updateCompanies` continua e passa a atender só `POST users/:id/deactivate`.

O novo fluxo:
```ts
  updateAccess(accountId: string, actor: string, userId: string, input: MemberAccessInput, key: string) {
    return this.command(accountId, actor, key, 'MEMBER_ACCESS', { userId, ...input }, async (tx, { account }) => {
      if (userId === account.ownerUserId) throw conflict('OWNER_PROTECTED');
      if (!(await this.memberRows(tx, accountId, userId)).length) throw new NotFoundException('Usuário não vinculado à contratação');
      const permissions = requireValidPermissions(input.permissions);
      // Ordem de travas única: account_members, depois company_users por company_id.
      const created = await tx.insert(accountMembers).values({ accountId, userId, roleLabel: 'COLLABORATOR', permissions: [] }).onConflictDoNothing().returning();
      const current = (await this.accessRow(tx, accountId, userId, true))!;
      const previous = created.length ? null : current;
      const before = await this.memberRows(tx, accountId, userId, true);
      if (this.memberVersion(before, previous) !== input.version) throw conflict('VERSION_CONFLICT');
      const companies = await this.applyCompanies(tx, accountId, actor, userId, before, input.companyIds);
      const access: Access = { roleLabel: input.roleLabel, permissions };
      const [saved] = await tx.update(accountMembers).set({ ...access, version: current.version + 1, updatedAt: new Date() })
        .where(and(eq(accountMembers.accountId, accountId), eq(accountMembers.userId, userId))).returning();
      await this.event(tx, accountId, actor, 'MEMBER_ACCESS_CHANGED', { targetUserId: userId, changes: { companies, ...accessChanges(previous, access) } });
      return { userId, version: this.memberVersion(await this.memberRows(tx, accountId, userId), saved) };
    }, false);
  }
```
A ordem garante a falha antes de qualquer escrita:
- 404 antes do `INSERT`, o que evita a violação de FK com um usuário inexistente;
- validação antes das travas.

Na corrida, a segunda requisição espera a trava da linha e encontra a `version` nova, o que dá 409. `requireActive = false` repete o `updateCompanies`: só exige contratação ativa quando há empresa adicionada, dentro de `applyCompanies`.

- [x] **Passo 5: controller**

Em `backend/src/users/users.controller.ts`, inclua `Put` no import do Nest e `memberAccessSchema` no dos esquemas. Tire `membershipSelectionSchema` do import, apague o handler `memberships` (`@Patch('users/:id/companies')`, linhas 34–35 de hoje) e acrescente:
```ts
  @Put('users/:id/access') @keyDoc() @bodyDoc(memberAccessSchema) @ApiOperation({ summary: 'Empresas, rótulo e permissões do membro num único comando' })
  access(@Req() r: RequestContext, @Param('accountId') a: string, @Param('id') id: string, @Body() body: unknown) { const ids = this.ids(a, id); return this.users.updateAccess(ids.accountId, r.userId!, ids.id!, parseInput(memberAccessSchema, body), this.key(r)); }
```

- [x] **Passo 6: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/users.test.ts`. Esperado: PASS.
- `npm run backend:typecheck`. Esperado: sem erros.

- [x] **Passo 7: verificar e deixar no working tree.**

### Tarefa 9.4: Convite com rótulo e permissões, `PATCH user-invitations/:id/access` e remoção do `PATCH user-invitations/:id/companies`

**Arquivos:**
- Alterar:
  - `backend/src/users/users.schemas.ts`
  - `backend/src/users/users.service.ts`
  - `backend/src/users/users.controller.ts`
  - `backend/tests/users.test.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
describe('acesso do convite (Spec 8.2, D5)',()=>{
  const post=(extra:Record<string,unknown>,email=`${randomUUID()}@example.test`)=>http('POST',`/accounts/${account}/user-invitations`,{ name:'Ana', email, companyIds:[companyA], ...extra },owner,randomUUID());
  it('convite nasce com as permissões marcadas, num único comando; sem marcar, nasce vazio (critério 18)',async()=>{
    const res=await post({ roleLabel:'MANAGER', permissions:['customers.access'] });
    expect(res.statusCode).toBe(202);
    expect(res.json()).toMatchObject({ roleLabel:'MANAGER', permissions:['customers.access'] });
    expect(await latestRow(res.json().id)).toMatchObject({ roleLabel:'MANAGER', permissions:['customers.access'] });
    const [event]=await events('INVITATION_CREATED');
    expect(event.changes).toMatchObject({ roleLabel:{ after:'MANAGER' }, permissions:{ added:['customers.access'] } });
    expect(await latestRow((await post({})).json().id)).toMatchObject({ roleLabel:'COLLABORATOR', permissions:[] });
  });
  it('convite inválido devolve 422 e não cria nada',async()=>{
    expect((await post({ permissions:['sales.create'] })).json()).toMatchObject({ code:'PERMISSION_DEPENDENCY_MISSING' });
    expect(await db.select().from(s.userInvitations)).toHaveLength(0);
  });
  it('mudar só permissões não reenvia; mudar empresas segue o reenvio',async()=>{
    const created=await invite([companyA]);
    const mails=async()=>(await db.select().from(s.emailMessages).where(eq(s.emailMessages.invitationId,created.id))).length;
    const sent=await mails();
    const patch=(body:Record<string,unknown>)=>http('PATCH',`/accounts/${account}/user-invitations/${created.id}/access`,body,owner,randomUUID());
    const onlyAccess=await patch({ version:created.version, companyIds:[companyA], roleLabel:'MANAGER', permissions:['customers.access'] });
    expect(onlyAccess.json()).toMatchObject({ version:created.version+1, roleLabel:'MANAGER', permissions:['customers.access'], delivery:{ id:expect.any(String) } });
    expect(await mails()).toBe(sent);
    expect((await http('POST','/user-invitations/preview',{ token:created.token },null)).statusCode).toBe(200);
    await resetResend(created.id);
    const moved=await patch({ version:created.version+1, companyIds:[companyB], roleLabel:'MANAGER', permissions:['customers.access'] });
    expect(moved.statusCode).toBe(200);
    expect(await mails()).toBe(sent+1);
    expect((await http('POST','/user-invitations/preview',{ token:created.token },null)).statusCode).toBe(410);
    expect(await events('INVITATION_ACCESS_CHANGED')).toHaveLength(2);
  });
  it('PATCH user-invitations/:id/companies foi removida; o PATCH …/access a substitui (Spec 6.4)',async()=>{
    const created=await invite([companyA]);
    expect((await http('PATCH',`/accounts/${account}/user-invitations/${created.id}/companies`,{version:created.version,companyIds:[companyB]},owner,randomUUID())).statusCode).toBe(404);
    expect(await latestRow(created.id)).toMatchObject({ version:created.version, status:'PENDING' });
  });
});
```
No caso existente "editar destinos invalida link anterior e aplica só a nova seleção", a linha 175 de hoje passa a:
`const changed=await http('PATCH',`/accounts/${account}/user-invitations/${created.id}/access`,{version:1,companyIds:[companyB],roleLabel:'COLLABORATOR',permissions:[]},owner,randomUUID());expect(changed.statusCode).toBe(200);`

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/users.test.ts -t "acesso do convite"`. Esperado: FAIL. O `POST` com `roleLabel` devolve 400 (`strictObject`), a rota `PATCH …/access` não existe e o `PATCH …/companies` legado ainda responde 200.

- [x] **Passo 3: esquemas**

Em `backend/src/users/users.schemas.ts`:
```ts
export const createInvitationSchema = z.strictObject({ name: z.string().trim().min(1).max(200), email: z.string().trim().toLowerCase().pipe(z.email().max(254)), companyIds: companySelection,
  roleLabel: roleLabelSchema.default('COLLABORATOR'), permissions: permissionsSchema.default([]) });
export const invitationAccessSchema = invitationVersionSchema.extend({ companyIds: companySelection, roleLabel: roleLabelSchema, permissions: permissionsSchema });
export type InvitationAccessInput = z.output<typeof invitationAccessSchema>;
```
`roleLabelSchema` e `permissionsSchema` precisam estar declarados antes de `createInvitationSchema`. Apague `invitationCompaniesSchema` (`users.schemas.ts:5`): só a rota removida o usava.

- [x] **Passo 4: serviço**

Em `create`:
- logo no início do callback: `const access: Access = { roleLabel: input.roleLabel, permissions: requireValidPermissions(input.permissions) };`;
- antes de reservar vagas, consultar vínculo ativo pelo e-mail na contratação. Se houver, retornar 409 `USER_ALREADY_LINKED`, `userId` e mensagem para editar o acesso pela lista. Cobrir uma empresa de destino diferente e verificar que convite, reserva, e-mail e evento não são criados;
- o `insert` de `userInvitations` recebe `...access`;
- o evento passa a `changes: { companyIds: input.companyIds, ...accessChanges(null, access) }`.

Extraia de `rotate` (linhas 110–123, até o `update` de `userInvitations`, e o `send`) o reenvio:
```ts
  /** Novo link, nova validade e novo e-mail, respeitando cooldown, limite diário e vagas. */
  private async reissueInTx(tx: AccountTx, accountId: string, accountName: string, invite: Invitation, selection: string[], replaceCompanies: boolean, access?: Access) {
    // linhas 110–121 atuais, com `id` → `invite.id`
    const token = randomBytes(32).toString('base64url');
    const [updated] = await tx.update(userInvitations).set({ tokenHash: hash(token), version: invite.version + 1, expiresAt: new Date(Date.now() + 86400_000), lastSentAt: new Date(),
      resendCount: count + 1, resendDay: today, ...(access ?? {}), updatedAt: new Date() }).where(eq(userInvitations.id, invite.id)).returning();
    await this.send(tx, updated, accountName, destinations, token);
    return updated;
  }
```
`rotate` passa a:
```ts
      const invite = await this.invitation(tx, accountId, id, version);
      if (invite.status !== 'PENDING') throw new GoneException('Convite não está pendente');
      const current = await tx.select({ id: userInvitationCompanies.companyId }).from(userInvitationCompanies).where(eq(userInvitationCompanies.invitationId, id));
      const selection = current.map(c => c.id).sort();
      const updated = await this.reissueInTx(tx, accountId, account.name, invite, selection, false);
      await this.event(tx, accountId, actor, 'INVITATION_RESENT', { invitationId: id, changes: { version: updated.version, companyIds: selection } });
      return this.inviteDetails(tx, updated);
```
Sem a rota legada, `rotate` atende só o reenvio. A assinatura passa a `rotate(accountId, actor, id, version, key)`, a operação fica `'RESEND'`, com entrada `{ id, version }`, e o evento passa a ser sempre `INVITATION_RESENT`. O hash de idempotência não muda, porque o `JSON.stringify` atual já omite `companyIds: undefined` (`users.service.ts:14, 107`). `INVITE_COMPANIES` e `INVITATION_COMPANIES_CHANGED` deixam de ser gravados, e os eventos antigos ficam no histórico.

e o novo fluxo:
```ts
  updateInvitationAccess(accountId: string, actor: string, id: string, input: InvitationAccessInput, key: string) {
    return this.command(accountId, actor, key, 'INVITATION_ACCESS', { id, ...input }, async (tx, { account }) => {
      const invite = await this.invitation(tx, accountId, id, input.version);
      if (invite.status !== 'PENDING') throw new GoneException('Convite não está pendente');
      const access: Access = { roleLabel: input.roleLabel, permissions: requireValidPermissions(input.permissions) };
      const current = (await tx.select({ id: userInvitationCompanies.companyId }).from(userInvitationCompanies).where(eq(userInvitationCompanies.invitationId, id))).map(c => c.id).sort();
      const companiesChanged = current.join() !== input.companyIds.join();
      const updated = companiesChanged
        ? await this.reissueInTx(tx, accountId, account.name, invite, input.companyIds, true, access)
        : (await tx.update(userInvitations).set({ ...access, version: invite.version + 1, updatedAt: new Date() }).where(eq(userInvitations.id, id)).returning())[0];
      await this.event(tx, accountId, actor, 'INVITATION_ACCESS_CHANGED', { invitationId: id,
        changes: { version: updated.version, companyIds: { before: current, after: input.companyIds }, ...accessChanges(invite, access) } });
      return this.inviteDetails(tx, updated);
    });
  }
```
`accessChanges(invite, access)` funciona porque o convite tem `roleLabel` e `permissions`. Se o typecheck reclamar do tipo, passe `{ roleLabel: invite.roleLabel as RoleLabel, permissions: invite.permissions }`.

- [x] **Passo 5: controller**

Apague o handler `targets` (`@Patch('user-invitations/:id/companies')`, linhas 30–31 de hoje) e tire `invitationCompaniesSchema` do import. Acrescente:

```ts
  @Patch('user-invitations/:id/access') @keyDoc() @bodyDoc(invitationAccessSchema) @ApiOperation({ summary: 'Empresas, rótulo e permissões do convite pendente' })
  invitationAccess(@Req() r: RequestContext, @Param('accountId') a: string, @Param('id') id: string, @Body() body: unknown) { const ids = this.ids(a, id); return this.users.updateInvitationAccess(ids.accountId, r.userId!, ids.id!, parseInput(invitationAccessSchema, body), this.key(r)); }
```

- [x] **Passo 6: rodar e ver passar**

Rodar `npm run test -w backend -- tests/users.test.ts`. Esperado: PASS, inclusive "reenvio gira link…", "editar destinos…" (agora pelo `PATCH …/access`), que passam pelo `reissueInTx`, e os dois casos "foi removida".
- `rg -n "users/:(id|userId)/companies|user-invitations/:id/companies|membershipSelectionSchema|invitationCompaniesSchema|INVITE_COMPANIES|INVITATION_COMPANIES_CHANGED" backend/src`. Esperado: nenhuma ocorrência, depois do ajuste da documentação abaixo.

Documentação (arquivos adicionais desta tarefa): em `backend/src/users/README.md` (linhas 64–65) e `backend/src/users/ARCHITECTURE.md` (linhas 286 e 289), troque as linhas das rotas removidas por `PATCH /accounts/:accountId/user-invitations/:id/access` e `PUT /accounts/:accountId/users/:userId/access` (titular; empresas, rótulo e permissões, com versão e Idempotency-Key).

- [x] **Passo 7: verificar e deixar no working tree.**

### Tarefa 9.5: Aceite com upsert do acesso do convite

**Arquivos:**
- Alterar:
  - `backend/src/users/users.service.ts`
  - `backend/tests/users.test.ts`

- [x] **Passo 1: escrever o teste que falha**

Além dos casos abaixo, teste um ex-membro com vínculo inativo e convite pendente vazio após o backfill, para os conjuntos de 34, 38 e 45 chaves. O aceite pela API nova deve zerar as permissões, reativar o vínculo, incrementar a versão e registrar a remoção na auditoria. Confira a repetição idempotente do aceite e a recusa de convite expirado, sem alteração de acesso. Use o banco isolado da suíte.

```ts
describe('aceite grava o acesso do convite (Spec 8.2, critério 13)',()=>{
  const memberAccess=async(userId:string)=>(await db.select().from(s.accountMembers).where(and(eq(s.accountMembers.accountId,account),eq(s.accountMembers.userId,userId))))[0];
  it('convite sem permissões gera membro sem permissões; com permissões, grava as do convite',async()=>{
    const empty=await invite([companyA]);
    const created=(await acceptNew(empty.token)).json().user.id as string;
    expect(await memberAccess(created)).toMatchObject({ roleLabel:'COLLABORATOR', permissions:[] });
    const res=await http('POST',`/accounts/${account}/user-invitations`,{ name:'Bia', email:'stranger@example.test', companyIds:[companyA], roleLabel:'MANAGER', permissions:['customers.access'] },owner,randomUUID());
    await http('POST','/user-invitations/accept-existing',{ token:await tokenFor(res.json().id) },stranger);
    expect(await memberAccess(stranger)).toMatchObject({ roleLabel:'MANAGER', permissions:['customers.access'] });
    const accepted=(await events('INVITATION_ACCEPTED')).find(e=>e.targetUserId===stranger)!;
    expect(accepted.changes).toMatchObject({ permissions:{ added:['customers.access'] }, roleLabel:{ before:null, after:'MANAGER' } });
  });
  it('ex-membro convidado de novo tem a linha sobrescrita pelo convite',async()=>{
    const m=await joined();
    await putAccess({ version:m.version, companyIds:[], roleLabel:'MANAGER', permissions:[...ALL_PERMISSIONS] });
    const again=await invite([companyA],'stranger@example.test');
    await http('POST','/user-invitations/accept-existing',{ token:again.token },stranger);
    const row=await memberAccess(stranger);
    expect(row).toMatchObject({ roleLabel:'COLLABORATOR', permissions:[] });
    expect(row.version).toBeGreaterThan(2);
  });
});
```
(com `and` no import de `drizzle-orm` do teste).

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/users.test.ts -t "aceite grava"`. Esperado: FAIL, porque o aceite não grava `account_members`.

- [x] **Passo 3: implementar**

Em `grant`, sob a trava da contratação, confira se já existe vínculo ativo para o usuário. No primeiro vínculo ou na reativação sem vínculos ativos, faça upsert de `account_members` com o acesso do convite, antes de acrescentar os vínculos. Quando houver vínculo ativo, preserve a linha de acesso inclusive a versão, acrescente apenas os vínculos faltantes e grave `INVITATION_ACCEPTED` com a diferença efetiva.

Em `accept-existing`, confira o estado do convite sob a trava. Duas chamadas simultâneas com o mesmo token e usuário elegível devem retornar 200, com um único evento e uma única alteração de acesso. Teste também que o membro ativo que aceita convite pendente com rótulo e permissões diferentes preserva o acesso anterior e ganha a nova empresa.

O convite carrega o que foi validado na criação ou na última alteração, e o `CHECK` do banco garante as chaves do catálogo (Spec 5.4). O aceite não revalida dependências.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run test -w backend -- tests/users.test.ts` e `-- tests/permissions-migration.test.ts`. Esperado: PASS. A migração já produz `permissions = '{}'` em convites pendentes (critério 13).

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 9.6: Fitness 5 (rótulo fora da apresentação) e fechamento da Etapa 9

**Arquivos:**
- Alterar: `backend/tests/permission-fitness.test.ts`

- [x] **Passo 1: escrever o teste**

Acrescente ao fim de `backend/tests/permission-fitness.test.ts`, importando `readdirSync` e `readFileSync` de `node:fs`, `join` e `relative` de `node:path`, e `fileURLToPath`:
```ts
describe('fitness 5: rótulo só na apresentação', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  /** Lista de apresentação (Spec 7.5): lista de usuários, resposta de /companies, schema e migrações, e as telas que exibem o rótulo. */
  const PRESENTATION = [
    'backend/src/permissions/permission-resolver.ts', 'backend/src/companies/companies.service.ts',
    'backend/src/users/users.service.ts', 'backend/src/users/users.schemas.ts',
    'backend/database/src/schema.ts', 'backend/database/drizzle/', 'packages/permissions/src/catalog.ts',
    'frontend/src/api/client.ts', 'frontend/src/features/users/', 'frontend/src/utils/format.ts',
    'frontend/src/components/UserMenu.tsx', 'frontend/src/components/WorkspaceLayout.tsx',
  ];
  const SOURCES = ['backend/src', 'backend/database/src', 'backend/database/drizzle', 'packages/permissions/src', 'frontend/src'];
  const PATTERN = /role_label|roleLabel|companyUsers\.role\b/;
  const files = (dir: string): string[] => readdirSync(join(root, dir), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? files(join(dir, entry.name)) : /\.(ts|tsx|sql)$/.test(entry.name) ? [join(dir, entry.name).replaceAll('\\', '/')] : []);
  it('nenhum arquivo fora da lista de apresentação usa o rótulo (critério 15)', () => {
    const offenders = SOURCES.flatMap(files).filter(file => !PRESENTATION.some(allowed => file === allowed || (allowed.endsWith('/') && file.startsWith(allowed))))
      .filter(file => PATTERN.test(readFileSync(join(root, file), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
```

- [x] **Passo 2: rodar e provar a detecção**

Rodar `npm run test -w backend -- tests/permission-fitness.test.ts -t "fitness 5"`. Esperado: PASS.

Se aparecer um arquivo em `offenders`, trate assim:
- se ele **lê** o rótulo para decidir acesso, a leitura é resto de uma etapa anterior e deve ser removida (por exemplo, `select({ role: companyUsers.role })` em serviços de domínio);
- só entre na lista o que for apresentação, com a justificativa no relatório.

Prove a detecção: acrescente `// roleLabel` em `backend/src/customers/customers.service.ts` e rode de novo. Esperado: FAIL com esse arquivo. Restaure e confirme PASS.

- [x] **Passo 3: varreduras e suíte**

Rodar:
- `rg -n "accountService\.owner\(" backend/src/users`. Esperado: só `lockToken` e o `requireOwner`.
- `npm run backend:test`, `npm run typecheck` e `npm run permissions:test`. Esperado: tudo verde.

- [x] **Passo 4: verificar e deixar no working tree.**

**Fechamento da Etapa 9, para o Revisor:**
- conferir a ordem de travas (`account_members` → `company_users`) no `PUT`, no `deactivate` e no aceite;
- conferir que `PATCH users/:id/companies` e `PATCH user-invitations/:id/companies` respondem 404 e que a varredura da 9.4 não encontra resíduos;
- conferir que `requireValidPermissions` é o único ponto de validação e que o servidor não completa dependências;
- conferir que cada comando grava um evento com a diferença (D11) e que a repetição da chave não duplica;
- conferir que membro recebe 403 e estranho 404, sem mudar `AccountsService.owner`;
- confirmar que a linha de permissões é preservada ao desativar e sobrescrita no novo aceite.

---

## Etapa 10 — Frontend base

**Cobre:** Spec 8.3, 8.4 (menu, `SessionGate`, coringa, ações rápidas) e 8.6.
**Critérios:** 3 (interface), 4 (menu e ações rápidas), 16 e 19 (interface).

**Bases aplicadas:** frontend/00, 01, 02, 04, 07, 08, 09, 11 e 12.

**Decisões desta etapa**

- **Fonte única de permissões.** O estado é a query `['companies']`. `permissionView(companies, companyId)` deriva tudo na renderização, sem estado próprio nem efeito:
  - `can`;
  - `canInAll`;
  - `accountOwner`;
  - `viewer`, compatível com `canOpenScreen`.

  `usePermissions(companyId)` é o hook fino sobre ela. O `WorkspaceLayout`, que já recebe `companies`, usa a função pura direto.
- **Tabela de telas.** `frontend/src/features/permissions/screens.ts` acrescenta ao `SCREENS` do pacote os ícones, os grupos, as ações rápidas e três funções puras:
  - `menuEntries`;
  - `landingPath`;
  - `screenForPath`.

  O id `nilo` passa a `nero`, e o menu usa `/servicos`. A rota `/serviço` continua.
- **Onde a regra de tela roda.** A mesma função `canOpenScreen` roda em dois pontos:
  - no `SessionGate`, ao entrar na rota, com a empresa ativa guardada;
  - no `WorkspaceLayout`, ao trocar de empresa pelo seletor. A empresa é estado de cada página, e só o layout a recebe.

  O layout só redireciona quando a empresa já foi resolvida (`company` encontrada), o que evita um redirecionamento falso no primeiro render.
- **403 → refetch.** Ficam no `QueryCache`/`MutationCache` (`onError`), num único ponto, sem tocar em cada página. `['companies']` ganha `refetchOnWindowFocus: true` por `setQueryDefaults` (Spec 8.3).
- **Custo.** O menu e a tela dependem de um `Set` com até 45 chaves por renderização. Não há animação nova nem medição necessária além da verificação de que o menu não re-renderiza em laço (React Profiler, Passo de fechamento).

### Tarefa 10.1: Tipos, `ApiError.code` e refetch após 403

**Arquivos:**
- Alterar:
  - `frontend/src/api/client.ts`
  - `frontend/src/main.tsx`

- [x] **Passo 1: implementar**

Em `frontend/src/api/client.ts`:
```ts
import type { PermissionKey, RoleLabel } from '@gestaonf/permissions';

export type Company = { id: string; name: string; accountId: string; logoId: string | null;
  roleLabel: RoleLabel; accountOwner: boolean; permissions: PermissionKey[];
  /** Legado (= roleLabel). Não ler: sai no fechamento da Etapa 12 e na contração. */
  role: string };
```
`ApiError` ganha o código:
```ts
export class ApiError extends Error {
  constructor(public status: number, message: string, public issues: ApiIssue[] = [], public code?: string) { super(message); this.name = 'ApiError'; }
}
```
Em `readError`, inclua `code?: string` no tipo de `data` e no do objeto aninhado, e passe `typeof data?.code === 'string' ? data.code : typeof nested?.code === 'string' ? nested.code : undefined` como quarto argumento.

Em `frontend/src/main.tsx`, troque a criação do `QueryClient` por:
```ts
/** Spec 8.3: negação de acesso recarrega as permissões efetivas; a tela se reajusta pelo SessionGate/WorkspaceLayout. */
const refreshAccess = (error: unknown) => {
  if (error instanceof ApiError && (error.code === 'PERMISSION_DENIED' || error.code === 'ACCOUNT_OWNER_REQUIRED')) void queryClient.invalidateQueries({ queryKey: ['companies'] });
};
const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: refreshAccess }),
  mutationCache: new MutationCache({ onError: refreshAccess }),
  defaultOptions: { queries: { retry: false, staleTime: 15_000, refetchOnWindowFocus: false } },
});
queryClient.setQueryDefaults(['companies'], { refetchOnWindowFocus: true });
```
Inclua `QueryCache` e `MutationCache` no import de `@tanstack/react-query`. Vários 403 seguidos geram uma só recarga, porque a query deduplica `invalidateQueries` em andamento.

- [x] **Passo 2: rodar**

Rodar `npm run frontend:typecheck`. Esperado: erros só nos pontos que leem `company.role` em `WorkspaceLayout.tsx` (resolvidos na 10.3) e nos mocks de tipo, se houver. Nenhum erro em `client.ts` ou `main.tsx`.

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 10.2: `permissionView`, `usePermissions` e a tabela de telas do frontend

**Arquivos:**
- Criar:
  - `frontend/src/features/permissions/usePermissions.ts`
  - `frontend/src/features/permissions/screens.ts`

- [x] **Passo 1: implementar**

`frontend/src/features/permissions/usePermissions.ts`:
```ts
import { useQuery } from '@tanstack/react-query';
import type { PermissionKey, ScreenViewer } from '@gestaonf/permissions';
import { api, type Company } from '../../api/client';

export type PermissionView = Readonly<{
  accountOwner: boolean;
  viewer: ScreenViewer;
  can: (key: PermissionKey) => boolean;
  /** Verdadeiro só se todas as empresas informadas têm a chave (visão combinada). */
  canInAll: (key: PermissionKey, companyIds: readonly string[]) => boolean;
}>;

/** Permissões efetivas de uma empresa, derivadas de ['companies'] (Spec 8.4). Sem estado próprio. */
export function permissionView(companies: readonly Company[] | undefined, companyId: string | undefined): PermissionView {
  const company = companies?.find((item) => item.id === companyId);
  const viewer: ScreenViewer = { accountOwner: company?.accountOwner ?? false, permissions: new Set(company?.permissions ?? []) };
  return {
    accountOwner: viewer.accountOwner, viewer,
    can: (key) => viewer.permissions.has(key),
    canInAll: (key, ids) => ids.length > 0 && ids.every((id) => companies?.find((item) => item.id === id)?.permissions.includes(key) ?? false),
  };
}

export function usePermissions(companyId: string | undefined): PermissionView {
  const companies = useQuery({ queryKey: ['companies'], queryFn: api.companies });
  return permissionView(companies.data, companyId);
}

/** Empresa ativa guardada na aba, se ainda pertence à lista; senão a primeira (mesma regra das páginas). */
export function storedCompanyId(companies: readonly Company[]): string {
  const stored = sessionStorage.getItem('gestaonf.companyId');
  return companies.some((item) => item.id === stored) ? stored! : companies[0]?.id ?? '';
}
```

`frontend/src/features/permissions/screens.ts`:
```ts
import type { LucideIcon } from 'lucide-react';
import { BriefcaseBusiness, Bot, Building2, Calculator, CalendarDays, ChartColumn, ClipboardList, FileText, FolderOpen, Hash, Landmark, ReceiptText, Target, UserCog, UserRound, UserRoundPlus, UsersRound, Wallet } from 'lucide-react';
import { SCREENS, SCREEN_IDS, canOpenScreen, type PermissionKey, type ScreenGroup, type ScreenId, type ScreenViewer } from '@gestaonf/permissions';

export const NO_ACCESS_PATH = '/sem-acesso';

export const SCREEN_ICONS: Record<ScreenId, LucideIcon> = {
  sales: ReceiptText, finance: Wallet, crm: Target, agenda: CalendarDays, proposals: FileText, reports: ChartColumn,
  customers: UsersRound, services: ClipboardList, company: Building2, users: UserCog, 'fiscal-series': Hash, 'fiscal-tax': Calculator,
  nero: Bot, profile: UserRound,
};
export const SCREEN_GROUPS: Record<ScreenGroup, { label: string; icon: LucideIcon }> = {
  crm: { label: 'CRM', icon: BriefcaseBusiness }, records: { label: 'Cadastros', icon: FolderOpen }, fiscal: { label: 'Fiscal', icon: Landmark },
};
/** Ações rápidas (Spec 8.4). */
export const QUICK_ACTIONS = [
  { label: 'Nova venda de serviço', path: '/portal-de-servicos?novo=1', icon: ReceiptText, requires: 'sales.create' },
  { label: 'Nova proposta', path: '/propostas?novo=1', icon: FileText, requires: 'proposals.manage' },
  { label: 'Novo cliente', path: '/Clientes?novo=1', icon: UserRoundPlus, requires: 'customers.create' },
] as const satisfies readonly { label: string; path: string; icon: LucideIcon; requires: PermissionKey }[];

export type NavLeaf = { id: ScreenId; label: string; path: string; icon: LucideIcon };
export type NavGroup = { group: ScreenGroup; label: string; icon: LucideIcon; items: NavLeaf[] };
export const navLeaf = (id: ScreenId): NavLeaf => ({ id, label: SCREENS[id].label, path: SCREENS[id].path, icon: SCREEN_ICONS[id] });

/** Menu lateral na ordem da tabela, só com telas permitidas; grupos vazios não existem. */
export function menuEntries(viewer: ScreenViewer): (NavLeaf | NavGroup)[] {
  const entries: (NavLeaf | NavGroup)[] = [];
  for (const id of SCREEN_IDS) {
    const screen = SCREENS[id];
    if (!screen.menu || !canOpenScreen(viewer, id)) continue;
    if (!screen.group) { entries.push(navLeaf(id)); continue; }
    const group = entries.find((entry): entry is NavGroup => 'group' in entry && entry.group === screen.group);
    if (group) group.items.push(navLeaf(id)); else entries.push({ group: screen.group, ...SCREEN_GROUPS[screen.group], items: [navLeaf(id)] });
  }
  return entries;
}

/** Destino de quem não pode abrir a tela pedida: a primeira permitida, ou /sem-acesso (Spec 8.4 e 8.6). */
export function landingPath(viewer: ScreenViewer): string {
  const id = SCREEN_IDS.find((screen) => screen !== 'profile' && canOpenScreen(viewer, screen));
  return id ? SCREENS[id].path : NO_ACCESS_PATH;
}

const ALIASES: Record<string, ScreenId> = { '/serviço': 'services', '/nilo': 'nero' };
export function screenForPath(pathname: string): ScreenId | null {
  const path = decodeURIComponent(pathname).toLocaleLowerCase('pt-BR');
  if (path.startsWith('/relatorios/')) return 'reports';
  return ALIASES[path] ?? SCREEN_IDS.find((id) => SCREENS[id].path.toLocaleLowerCase('pt-BR') === path) ?? null;
}
```
Confira que os nomes dos ícones são os mesmos importados hoje em `WorkspaceLayout.tsx` (linhas 28–45) e use os de lá se algum diferir.

- [x] **Passo 2: rodar**

Rodar `npm run frontend:typecheck`. Esperado: sem erros novos nesses dois arquivos.

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 10.3: Menu, ações rápidas, Nero e rótulo por permissão no `WorkspaceLayout`

**Arquivos:**
- Alterar:
  - `frontend/src/components/WorkspaceLayout.tsx`
  - `frontend/src/utils/format.ts`

- [x] **Passo 1: implementar**

Em `frontend/src/components/WorkspaceLayout.tsx`:
1. Remova `SectionId`, o objeto `leaf`, `quickActions` e `sectionFor`. Importe:
   - de `../features/permissions/screens`: `menuEntries`, `navLeaf`, `QUICK_ACTIONS`, `landingPath`, `screenForPath`, `type NavGroup` e `type NavLeaf`;
   - de `../features/permissions/usePermissions`: `permissionView`;
   - de `@gestaonf/permissions`: `canOpenScreen` e `type ScreenViewer`;
   - `Navigate` de `react-router`.

   Os tipos locais `NavLeaf`/`NavGroup`, se existirem, dão lugar aos importados.
2. Logo após `const company = …`:
   ```ts
   const access = permissionView(companies, companyId);
   const section = screenForPath(location.pathname);
   /** Onboarding (sem empresa): só Empresa, para cadastrar a primeira. */
   const onboardingViewer: ScreenViewer = { accountOwner: false, permissions: new Set(['company.access']) };
   const entries = menuEntries(onboarding ? onboardingViewer : access.viewer);
   const quickActions = onboarding ? [] : QUICK_ACTIONS.filter((action) => access.can(action.requires));
   const canSell = !onboarding && access.can('sales.create');
   const showNero = onboarding || canOpenScreen(access.viewer, 'nero');
   ```
   Remova `isOwner` e o array `entries` literal. O estado inicial de `openGroups` passa de `['fiscal']` para `['records']` no onboarding, porque Empresa agora está em Cadastros (Spec 4).
3. O bloco de CTA ("Nova venda" e "Mais ações rápidas") segue estas regras:
   - fora do onboarding, só é renderizado se `canSell || quickActions.length > 0`;
   - o link principal só aparece com `canSell`;
   - o botão de mais ações e o painel só aparecem com `quickActions.length > 0`, e o painel mapeia `quickActions`.

   No onboarding, o comportamento atual (desabilitado) é mantido.
4. O cartão do Nero (`workspace-sidebar__assistant`) só é renderizado com `showNero`. Troque `section === 'nilo'` por `section === 'nero'`.
5. No `UserMenu`, troque `companyRoleLabel(company?.role)` por `companyRoleLabel(company?.roleLabel)`.
6. Antes do `return` do JSX, depois de todos os hooks:
   ```ts
   // Rede para revogação ou refetch de ['companies'] (Spec 8.3). A troca pelo seletor já navega no evento (Tarefa 12.11). Só com a empresa resolvida, para não redirecionar no primeiro render da página.
   if (!onboarding && company && section && !canOpenScreen(access.viewer, section)) return <Navigate to={landingPath(access.viewer)} replace />;
   ```

Em `frontend/src/utils/format.ts`, troque `COMPANY_ROLE_LABELS` por:
```ts
const COMPANY_ROLE_LABELS: Record<RoleLabel, string> = { OWNER: 'Proprietário', MANAGER: 'Gerente', COLLABORATOR: 'Colaborador' };
export function companyRoleLabel(role: string | null | undefined): string {
  return role && role in COMPANY_ROLE_LABELS ? COMPANY_ROLE_LABELS[role as RoleLabel] : 'Usuário';
}
```
com `import type { RoleLabel } from '@gestaonf/permissions';`. "Administrador" deixa de existir (Spec 8.4).

- [x] **Passo 2: rodar**

Rodar:
- `npm run frontend:typecheck`. Esperado: sem erros em `WorkspaceLayout.tsx` e `format.ts`.
- `rg -n "role === 'OWNER'|\.role\b" frontend/src/components`. Esperado: nenhuma ocorrência.

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 10.4: `SessionGate`, `/sem-acesso` e rota coringa

**Arquivos:**
- Criar: `frontend/src/features/permissions/NoAccessPage.tsx`
- Alterar: `frontend/src/main.tsx`

- [x] **Passo 1: implementar a tela**

`frontend/src/features/permissions/NoAccessPage.tsx`:
```tsx
import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SCREENS } from '@gestaonf/permissions';
import { api, type User } from '../../api/client';
import { WorkspaceLayout } from '../../components/WorkspaceLayout';
import { HelpArticleView } from '../support/SupportHelp';
import { NO_ACCESS_PATH, landingPath } from './screens';
import { permissionView } from './usePermissions';

/** Spec 8.6: membro sem nenhuma área na empresa ativa. Trocar para uma empresa com acesso sai daqui. */
export function NoAccessPage({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const companies = useQuery({ queryKey: ['companies'], queryFn: api.companies });
  const [companyId, setCompanyId] = useState(() => sessionStorage.getItem('gestaonf.companyId') ?? '');
  const [helpOpen, setHelpOpen] = useState(false);
  const helpButton = useRef<HTMLButtonElement>(null);
  const logout = useMutation({ mutationFn: api.logout, onSuccess: () => { sessionStorage.removeItem('gestaonf.companyId'); queryClient.clear(); window.location.assign(NO_ACCESS_PATH); } });
  const effectiveId = companies.data?.some((item) => item.id === companyId) ? companyId : companies.data?.[0]?.id ?? '';
  useEffect(() => { if (effectiveId) sessionStorage.setItem('gestaonf.companyId', effectiveId); }, [effectiveId]);
  const landing = landingPath(permissionView(companies.data, effectiveId).viewer);
  if (companies.data && landing !== NO_ACCESS_PATH) return <Navigate to={landing} replace />;
  return <WorkspaceLayout user={user} companies={companies.data} companyId={effectiveId} onCompanyChange={setCompanyId} onLogout={() => logout.mutate()} loggingOut={logout.isPending}>
    <section aria-labelledby="no-access-title">
      <h1 id="no-access-title">Você ainda não tem acesso a nenhuma área</h1>
      <p>Fale com o responsável pela conta para liberar o que você precisa.</p>
      <button ref={helpButton} type="button" className="button button--secondary" aria-expanded={helpOpen} aria-controls="no-access-help" onClick={() => setHelpOpen((open) => !open)}>
        Entenda como funciona o acesso
      </button>
      <div id="no-access-help">
        {helpOpen && effectiveId && <HelpArticleView companyId={effectiveId} id="permissoes-e-acesso" onBack={() => { setHelpOpen(false); helpButton.current?.focus(); }} />}
      </div>
    </section>
  </WorkspaceLayout>;
}
```
`SCREENS` só é necessário se você preferir montar o título da página. Remova-o se ficar sem uso. Para o cabeçalho e o botão, use as classes que `ProfilePage.tsx` já usa, sem CSS novo, a menos que elas não sirvam. Confira em `ProfilePage.tsx` o padrão de logout das páginas e siga-o, se for diferente do acima.

O botão continua no DOM com o artigo aberto. Por isso, fechar pelo "voltar" do artigo devolve o foco a ele sem temporizador. O artigo `permissoes-e-acesso` é criado na Etapa 13. Até lá, o visualizador mostra o erro de artigo inexistente que já trata.

- [x] **Passo 2: `SessionGate` e rotas**

Em `frontend/src/main.tsx`:
1. Importe `NoAccessPage` com `lazy`, como as demais telas. Importe também `canOpenScreen` e `type ScreenId` de `@gestaonf/permissions`, `landingPath` de `./features/permissions/screens`, e `permissionView` e `storedCompanyId` de `./features/permissions/usePermissions`.
2. O tipo da página passa a `type GatePage = ScreenId | 'no-access' | 'home';`. No título e na renderização, troque `'nilo'` por `'nero'` e acrescente `page === 'no-access' ? 'Sem acesso'`.
3. Depois da linha `if (page !== 'company' && companies.data.length === 0) return <Navigate to="/empresa" replace />;`:
   ```tsx
   if (companies.data.length > 0 && page !== 'no-access') {
     const viewer = permissionView(companies.data, storedCompanyId(companies.data)).viewer;
     if (page === 'home' || !canOpenScreen(viewer, page)) return <Navigate to={landingPath(viewer)} replace />;
   }
   ```
   `profile` continua retornando antes, porque é de qualquer membro. `company` sem empresas continua liberado para o onboarding.
4. Na renderização, `page === 'no-access'` renderiza `<NoAccessPage user={session.data} />`.
5. As rotas:
   ```tsx
   <Route path="/sem-acesso" element={<SessionGate page="no-access" />} />
   <Route path="/nero" element={<SessionGate page="nero" />} />
   <Route path="*" element={<SessionGate page="home" />} />
   ```
   As demais rotas, incluindo `/nilo` → `/nero`, não mudam.

Não há laço de redirecionamento entre as três regras:
- `landingPath` só devolve `/sem-acesso` quando não há tela permitida;
- `/sem-acesso` nunca é redirecionada pelo `SessionGate`;
- a `NoAccessPage` só sai dela quando há tela permitida.

- [x] **Passo 3: rodar**

Rodar `npm run frontend:typecheck` e `npm run frontend:build`. Esperado: sem erros.

- [x] **Passo 4: verificar e deixar no working tree.**

### Tarefa 10.5: e2e de navegação por permissão e mocks existentes

**Arquivos:**
- Criar:
  - `frontend/e2e/companies.ts`
  - `frontend/e2e/permissions-navigation.spec.ts`
- Alterar:
  - `frontend/e2e/company-logo.spec.ts`
  - `frontend/e2e/proposal-sale-review.spec.ts`
  - `frontend/e2e/proposals.spec.ts`
  - `frontend/e2e/sale-attachments.spec.ts`
  - `frontend/e2e/sales-overview.spec.ts`
  - `frontend/e2e/users.spec.ts`

- [x] **Passo 1: fixtures**

`frontend/e2e/companies.ts`:
```ts
import { ALL_PERMISSIONS, closure, type PermissionKey, type RoleLabel } from '@gestaonf/permissions';

export const ownerCompany = (id: string, name: string, accountId: string) =>
  ({ id, name, accountId, logoId: null, role: 'OWNER', roleLabel: 'OWNER', accountOwner: true, permissions: [...ALL_PERMISSIONS] });
export const memberCompany = (id: string, name: string, accountId: string, keys: PermissionKey[], roleLabel: RoleLabel = 'COLLABORATOR') =>
  ({ id, name, accountId, logoId: null, role: roleLabel, roleLabel, accountOwner: false, permissions: [...closure(keys)] });
```
Se o carregador do Playwright não resolver `@gestaonf/permissions` (pacote em TS com imports `.js`), pare e reporte como *Planejamento*, com a mensagem de erro. Não copie o catálogo para o e2e.

Nos seis specs existentes:
- toda resposta de `/companies` com `role: 'OWNER'` passa a usar `ownerCompany(...)`;
- respostas com outro papel passam a usar `memberCompany(...)` com as chaves que o cenário exercita.

Preserve as expectativas de comportamento existentes.

- Faça `GET /fiscal/tax-profiles` retornar `[]` nas fixtures de `proposal-sale-review.spec.ts` e dos dois cenários de `sale-attachments.spec.ts`, antes do fallback paginado.
- Na medição mobile de `sale-attachments.spec.ts`, repita a mesma comparação de `scrollWidth` com `innerWidth` até a transição de `margin-left` terminar. Preserve o limite original de 390 px e o CSS.

- [x] **Passo 2: escrever os testes**

`frontend/e2e/permissions-navigation.spec.ts` segue o padrão de rotas de `e2e/users.spec.ts`:
- `addInitScript` com `gestaonf.companyId`;
- `page.route('**:4030/**', …)`, com resposta padrão `{ items: [], total: 0 }` para GETs desconhecidos.

Se uma tela exigir outro formato, use o mock do spec existente dessa tela.
```ts
test('membro só com Clientes: menu, ações rápidas e URL direta (critério 4)', async ({ page }) => {
  // /companies → [memberCompany(companyId, 'Empresa', accountId, ['customers.access'])]
  await page.goto('/financeiro');
  await expect(page).toHaveURL(/\/Clientes$/);
  const nav = page.getByRole('navigation', { name: 'Módulos' });
  await expect(nav.getByRole('link', { name: 'Clientes' })).toBeVisible();
  for (const hidden of ['Portal de Serviços', 'Financeiro', 'Usuários', 'Séries e numeração']) await expect(nav.getByRole('link', { name: hidden })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Nova venda' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mais ações rápidas' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Nero' })).toHaveCount(0);
});
test('sem permissões: /sem-acesso, menu vazio, Meu perfil e artigo (critério 3)', async ({ page }) => {
  // /companies → [memberCompany(companyId, 'Empresa', accountId, [])]; /support/help/permissoes-e-acesso → { id, titulo: 'Permissões e acesso…', to: null, conteudo: 'Fale com o responsável.' }
  await page.goto('/');
  await expect(page).toHaveURL(/\/sem-acesso$/);
  await expect(page.getByRole('heading', { name: 'Você ainda não tem acesso a nenhuma área' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Módulos' }).getByRole('link')).toHaveCount(0);
  const help = page.getByRole('button', { name: 'Entenda como funciona o acesso' });
  await help.click();
  await expect(help).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Fale com o responsável.')).toBeVisible();
  await page.goto('/meu-perfil');
  await expect(page).toHaveURL(/\/meu-perfil$/);
});
test('403 PERMISSION_DENIED recarrega as permissões e a tela se ajusta (critério 16)', async ({ page }) => {
  // /companies: 1ª resposta com ['customers.access'], depois []; contar as chamadas
  // GET /customers → 403 { statusCode: 403, code: 'PERMISSION_DENIED', permission: 'customers.access', message: PERMISSION_DENIED_MESSAGE }
  await page.goto('/Clientes');
  await expect(page).toHaveURL(/\/sem-acesso$/);
  // expect(companiesCalls).toBeGreaterThan(1)
});
test('trocar para empresa sem a tela leva à primeira permitida ou a /sem-acesso', async ({ page }) => {
  // A: ['customers.access']; B: [] (outra contratação). Abrir /Clientes e trocar para B pelo seletor, como em e2e/sales-overview.spec.ts
  // expect(page).toHaveURL(/\/sem-acesso$/)
});
test('Usuários só para o titular (critério 19)', async ({ page }) => {
  // memberCompany com [...ALL_PERMISSIONS] e roleLabel 'OWNER': o link "Usuários" não aparece e /usuarios redireciona
  // ownerCompany: o link aparece
});
```
Complete os corpos marcados com comentário seguindo exatamente essas asserções. Cada teste termina com `expect(errors).toEqual([])` (listener `pageerror`), como em `users.spec.ts`.

- [x] **Passo 3: rodar**

Rodar `npm run test:e2e -w frontend -- e2e/permissions-navigation.spec.ts` e depois `npm run test:e2e -w frontend`. Esperado: PASS em todos.

- [x] **Passo 4: verificar e deixar no working tree.**

### Tarefa 10.6: Fechamento da Etapa 10

- [x] **Passo 1: varreduras**

Rodar:
- `rg -n "role === 'OWNER'|'nilo'" frontend/src/main.tsx frontend/src/components`. Esperado: nenhuma ocorrência. `/nilo` só aparece como rota de redirecionamento e alias.
- `rg -n "'/Clientes' replace" frontend/src/main.tsx`. Esperado: nenhuma ocorrência (o coringa usa `SessionGate page="home"`).

- [x] **Passo 2: suíte**

Rodar `npm run typecheck`, `npm run frontend:build` e `npm run test:e2e -w frontend`. Esperado: tudo verde.

- [x] **Passo 3: medição**

Com o React Profiler (build de desenvolvimento), troque de empresa no seletor e navegue entre duas telas. Esperado: o `WorkspaceLayout` renderiza uma vez por mudança de `companies`/`companyId`/rota, sem renderizações em laço. Um 403 provoca uma única recarga de `/companies` na aba Network. Registre o resultado no relatório.

- [x] **Passo 4: verificar e deixar no working tree.**

**Fechamento da Etapa 10, para o Revisor:**
- conferir que toda decisão de tela usa `canOpenScreen` da tabela única: menu, `SessionGate`, guarda do layout, `NoAccessPage` e coringa;
- conferir que o estado de permissões é só a query `['companies']`, sem cópia em `useState`;
- conferir que os 403 de módulo e de titular invalidam `['companies']` num único ponto;
- conferir a acessibilidade de `/sem-acesso`: `h1`, botão nativo com `aria-expanded`, foco devolvido ao fechar o artigo;
- confirmar que não sobrou leitura de `company.role` em `main.tsx` e `components/`.

---

## Etapa 11 — Frontend gestão

**Cobre:** Spec D12 e 8.5.
**Critérios:** 1 e 19 (interface), 5, 6, 17, 18 e 30.

**Bases aplicadas:** frontend/00, 01, 02, 04, 07, 08, 09, 11 e 12.

**Decisões desta etapa**

- **Regras do editor como funções puras no pacote.** `packages/permissions/src/selection.ts` concentra as regras e é testado por vitest. A interface não tem regra própria; só chama e renderiza. Ali ficam:
  - as cascatas (`closure`/`dependents`);
  - o tópico em três estados;
  - "Todos" em dois estados;
  - o texto anunciado;
  - o resumo.

  O frontend não tem runner de unidade, e o pacote já tem.
- **Árvore e donos de estado:**
  - `UsersPage` é dono da lista e do alvo aberto (`editor`).
  - `UserAccessModal`, montado com `key` por alvo, é dono do rascunho `{ name, email, companyIds, roleLabel, permissions }`, da chave de idempotência, do `permissionsOpen` e do erro.
  - `PermissionsDialog` é dono só da **cópia** do conjunto e do texto do `aria-live`.
  - São derivados a cada renderização, sem estado: o estado dos tópicos, o "Todos", o contador e o resumo.
- **Esc e foco.**
  - O modal pai mantém o padrão atual (listener em `window` e trava de foco).
  - O listener consulta o `permissionsOpen` por uma ref atualizada em `useLayoutEffect`, o padrão "valor mais recente": registrar de novo o listener reexecutaria a restauração de foco.
  - O filho é `<dialog>` com `showModal()`. Fechá-lo chama `close()` antes de devolver o foco ao botão `Permissões de usuário`, porque com o filho aberto o resto da página é inerte.
- **Estado misto.** Vem da propriedade DOM `indeterminate`, aplicada por ref a cada renderização. A API de acessibilidade a expõe como "mixed". Não se adiciona `aria-checked` ao `<input type="checkbox">`, que o ARIA in HTML proíbe. O resultado exposto é o da Spec.
- **Descartar alterações.** Usa `window.confirm('Descartar alterações?')`, nativo e acessível, sem componente novo.
- **Custo.** São 56 caixas, sem animação. Alternar muda só `checked`/`indeterminate`, sem layout novo. A cópia vive no filho, então a lista de usuários não re-renderiza enquanto o diálogo está aberto. A verificação é pelo React Profiler, no fechamento.

### Tarefa 11.1: Regras de seleção no pacote (`selection.ts`)

**Arquivos:**
- Criar:
  - `packages/permissions/src/selection.ts`
  - `packages/permissions/tests/selection.test.ts`
- Alterar: `packages/permissions/src/index.ts`

- [x] **Passo 1: escrever o teste que falha**

`packages/permissions/tests/selection.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { ALL_PERMISSIONS, closure, topicKeys, validate, type PermissionKey } from '../src/index.js';
import { allSelected, cascadeMessage, selectionSummary, toggleAll, toggleKey, toggleTopic, topicState } from '../src/selection.js';

const set = (keys: Iterable<PermissionKey>) => new Set<PermissionKey>(keys);

describe('seleção de permissões (Spec 8.5)', () => {
  it('marcar Criar vendas inclui as dependências e anuncia (critério 5)', () => {
    const change = toggleKey(set([]), 'sales.create');
    expect([...change.next].sort()).toEqual(['customers.access', 'sales.access', 'sales.create', 'services.access']);
    expect(cascadeMessage(change)).toBe('Também ativado: Acessar Vendas, Acessar Clientes, Acessar Serviços.');
  });
  it('desmarcar Acessar Clientes tira Criar vendas e Acessar Propostas (critério 5)', () => {
    const change = toggleKey(closure(['sales.create', 'proposals.access']), 'customers.access');
    for (const key of ['sales.create', 'proposals.access', 'customers.access'] as const) expect(change.next.has(key)).toBe(false);
    expect(change.alsoRemoved).toEqual(expect.arrayContaining(['sales.create', 'proposals.access']));
    expect(cascadeMessage(change)).toMatch(/^Também desativado: /);
  });
  it('tópico em três estados; clicar no misto marca o tópico inteiro (critérios 6 e 30)', () => {
    const receive = toggleKey(set([]), 'finance.receive').next;
    expect(topicState(receive, 'finance')).toBe('mixed');
    const full = toggleTopic(receive, 'finance').next;
    expect(topicKeys('finance').every(key => full.has(key))).toBe(true);
    expect(topicState(full, 'finance')).toBe('all');
    expect(topicState(toggleTopic(full, 'finance').next, 'finance')).toBe('none');
    expect(toggleKey(set([]), 'finance.edit_dates').next.has('finance.access')).toBe(true);
  });
  it('ligar o tópico CRM anuncia Clientes, Serviços e Vendas (Spec 4)', () => {
    const change = toggleTopic(set([]), 'crm');
    expect(change.alsoAdded).toEqual(expect.arrayContaining(['customers.access', 'services.access', 'sales.access', 'sales.create']));
    expect(cascadeMessage(change)).toContain('Acessar Clientes');
  });
  it('Todos em dois estados: um clique volta a marcar tudo (critério 6)', () => {
    expect(allSelected(set(ALL_PERMISSIONS))).toBe(true);
    const almost = toggleKey(set(ALL_PERMISSIONS), 'nero.use').next;
    expect(allSelected(almost)).toBe(false);
    expect(toggleAll(almost).next.size).toBe(ALL_PERMISSIONS.length);
    expect(toggleAll(set(ALL_PERMISSIONS)).next.size).toBe(0);
  });
  it('resumo para o modal', () => {
    expect(selectionSummary(set([]))).toBe('Nenhuma permissão');
    expect(selectionSummary(set(ALL_PERMISSIONS))).toBe('Todas as permissões');
    expect(selectionSummary(closure(['sales.create']))).toBe('4 permissões em 3 tópicos');
    expect(selectionSummary(set(['nero.use']))).toBe('1 permissão em 1 tópico');
  });
  it('toda operação produz um conjunto válido para o servidor', () => {
    for (const key of ALL_PERMISSIONS) {
      expect(validate([...toggleKey(set([]), key).next]).ok).toBe(true);
      expect(validate([...toggleKey(set(ALL_PERMISSIONS), key).next]).ok).toBe(true);
    }
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run permissions:test`. Esperado: FAIL, porque `selection.ts` não existe.

- [x] **Passo 3: implementar**

`packages/permissions/src/selection.ts`:
```ts
import { ALL_PERMISSIONS, PERMISSIONS, PERMISSION_TOPICS, topicKeys, type PermissionKey, type PermissionTopicId } from './catalog.js';
import { closure, dependents, sortByCatalog } from './graph.js';

export type Selection = ReadonlySet<PermissionKey>;
export type TopicState = 'all' | 'none' | 'mixed';
/** Resultado de um clique: o novo conjunto e o que mudou além do item clicado (para anunciar). */
export type SelectionChange = Readonly<{ next: Selection; alsoAdded: PermissionKey[]; alsoRemoved: PermissionKey[] }>;

function changeOf(before: Selection, next: Set<PermissionKey>, clicked: readonly PermissionKey[]): SelectionChange {
  const own = new Set(clicked);
  return { next, alsoAdded: sortByCatalog([...next].filter(key => !before.has(key) && !own.has(key))),
    alsoRemoved: sortByCatalog([...before].filter(key => !next.has(key) && !own.has(key))) };
}

/** Ação: marcar soma o fechamento das dependências; desmarcar tira os dependentes, inclusive de outros tópicos. */
export function toggleKey(selected: Selection, key: PermissionKey): SelectionChange {
  const next = new Set(selected);
  if (selected.has(key)) for (const k of [key, ...dependents([key])]) next.delete(k);
  else for (const k of [key, ...closure([key])]) next.add(k);
  return changeOf(selected, next, [key]);
}

export function topicState(selected: Selection, topic: PermissionTopicId): TopicState {
  const keys = topicKeys(topic), marked = keys.filter(key => selected.has(key)).length;
  return marked === 0 ? 'none' : marked === keys.length ? 'all' : 'mixed';
}

/** Tópico: marcado → desmarca o tópico e os dependentes; desmarcado ou misto → marca o tópico e as dependências. */
export function toggleTopic(selected: Selection, topic: PermissionTopicId): SelectionChange {
  const keys = topicKeys(topic), next = new Set(selected);
  if (topicState(selected, topic) === 'all') for (const k of [...keys, ...dependents(keys)]) next.delete(k);
  else for (const k of [...keys, ...closure(keys)]) next.add(k);
  return changeOf(selected, next, keys);
}

/** "Todos" tem dois estados: marcado só com o catálogo inteiro. */
export const allSelected = (selected: Selection) => ALL_PERMISSIONS.every(key => selected.has(key));

export function toggleAll(selected: Selection): SelectionChange {
  return changeOf(selected, new Set(allSelected(selected) ? [] : ALL_PERMISSIONS), ALL_PERMISSIONS);
}

const labels = (keys: readonly PermissionKey[]) => keys.map(key => PERMISSIONS[key].label).join(', ');
export function cascadeMessage(change: SelectionChange): string {
  return [change.alsoAdded.length ? `Também ativado: ${labels(change.alsoAdded)}.` : '', change.alsoRemoved.length ? `Também desativado: ${labels(change.alsoRemoved)}.` : '']
    .filter(Boolean).join(' ');
}

export function selectionSummary(selected: Selection): string {
  if (selected.size === 0) return 'Nenhuma permissão';
  if (allSelected(selected)) return 'Todas as permissões';
  const topics = PERMISSION_TOPICS.filter(topic => topicState(selected, topic.id) !== 'none').length;
  return `${selected.size} ${selected.size === 1 ? 'permissão' : 'permissões'} em ${topics} ${topics === 1 ? 'tópico' : 'tópicos'}`;
}
```
Em `packages/permissions/src/index.ts`:
```ts
export { allSelected, cascadeMessage, selectionSummary, toggleAll, toggleKey, toggleTopic, topicState } from './selection.js';
export type { Selection, SelectionChange, TopicState } from './selection.js';
```
Se `dependents` não aceitar um `readonly PermissionKey[]`, passe `[...keys]`.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run permissions:test` e `npm run permissions:typecheck`. Esperado: PASS e sem erros. Se o rótulo de `customers.access` ou de `services.access` diferir de "Acessar Clientes"/"Acessar Serviços", o catálogo é a fonte: ajuste a string do teste e registre no relatório.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 11.2: Tipos e chamadas de acesso no `api/client.ts`

**Arquivos:**
- Alterar: `frontend/src/api/client.ts`

- [x] **Passo 1: implementar**

```ts
export type AccessInput = { companyIds: string[]; roleLabel: RoleLabel; permissions: PermissionKey[] };
export type ManagedMember = { id: string; type: 'MEMBER'; name: string; email: string; status: 'OWNER' | 'ACTIVE' | 'INACTIVE';
  companies: { companyId: string; companyName: string; status: 'ACTIVE' | 'INACTIVE'; role: string; version: number }[];
  accountOwner: boolean; roleLabel: RoleLabel; permissions: PermissionKey[]; version: string };
export type ManagedInvitation = { /* campos atuais */ roleLabel: RoleLabel; permissions: PermissionKey[] };
```
Em `api`:
- `inviteUser` recebe `input: { name: string; email: string } & AccessInput`;
- `changeInvitationCompanies` e `changeMemberCompanies` são removidas, porque ficam sem uso. As rotas que elas chamavam já saíram do backend na Etapa 9 (Tarefas 9.3 e 9.4);
- acrescente:
```ts
  updateMemberAccess: (accountId: string, userId: string, input: AccessInput & { version: string }, key: string) =>
    request<{ userId: string; version: string }>(`/accounts/${accountId}/users/${userId}/access`, { method: 'PUT', headers: { 'Idempotency-Key': key }, body: json(input) }),
  updateInvitationAccess: (accountId: string, invitationId: string, input: AccessInput & { version: number }, key: string) =>
    request<ManagedInvitation>(`/accounts/${accountId}/user-invitations/${invitationId}/access`, { method: 'PATCH', headers: { 'Idempotency-Key': key }, body: json(input) }),
```
O CORS do backend já permite `PUT` (`backend/src/main.ts:27`).

- [x] **Passo 2: rodar**

Rodar `npm run frontend:typecheck`. Esperado: erros só em `UsersPage.tsx`, nas chamadas removidas, resolvidos na 11.4.

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 11.3: Diálogo empilhado "Permissões de usuário"

**Arquivos:**
- Criar:
  - `frontend/src/features/users/PermissionsDialog.tsx`
  - `frontend/src/features/users/permissions-dialog.css`

- [x] **Passo 1: implementar**

`frontend/src/features/users/PermissionsDialog.tsx`:
```tsx
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { ALL_PERMISSIONS, PERMISSIONS, PERMISSION_TOPICS, allSelected, cascadeMessage, toggleAll, toggleKey, toggleTopic, topicState,
  type PermissionKey, type PermissionTopic, type Selection, type SelectionChange, type TopicState } from '@gestaonf/permissions';
import './permissions-dialog.css';

/** Diálogo empilhado (D12): trabalha numa cópia; Aplicar devolve, Cancelar/Esc descartam. Não grava nada. */
export function PermissionsDialog({ subject, initial, onApply, onCancel }: {
  subject: string; initial: Selection; onApply: (next: Selection) => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<Selection>(initial);
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  const apply = (change: SelectionChange) => { setSelected(change.next); setAnnouncement(cascadeMessage(change)); };
  /** Fecha antes de avisar o pai: com o diálogo aberto, o resto da página é inerte e não recebe foco. */
  const finish = (next?: Selection) => { ref.current?.close(); if (next) onApply(next); else onCancel(); };
  const onNativeCancel = (event: SyntheticEvent) => { event.preventDefault(); finish(); };

  return <dialog ref={ref} className="permissions-dialog" aria-labelledby="permissions-title" onCancel={onNativeCancel}>
    <header className="permissions-dialog__header">
      <div><h2 id="permissions-title">Permissões de usuário</h2><p>{subject}</p></div>
    </header>
    <div className="permissions-dialog__body">
      <label className="permissions-all">
        <input type="checkbox" autoFocus checked={allSelected(selected)} aria-describedby="permissions-count" onChange={() => apply(toggleAll(selected))} />
        <span>Todos</span>
      </label>
      <p id="permissions-count" className="permissions-dialog__count">{selected.size} de {ALL_PERMISSIONS.length} marcadas</p>
      {selected.size === 0 && <p className="permissions-dialog__hint">Este usuário verá apenas Meu perfil.</p>}
      <div className="permissions-dialog__topics">
        {PERMISSION_TOPICS.map((topic) => <TopicFieldset key={topic.id} topic={topic} selected={selected} onTopic={() => apply(toggleTopic(selected, topic.id))} onKey={(key) => apply(toggleKey(selected, key))} />)}
      </div>
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </div>
    <footer className="permissions-dialog__footer">
      <button type="button" className="button button--secondary" onClick={() => finish()}>Cancelar</button>
      <button type="button" className="button button--primary" onClick={() => finish(selected)}>Aplicar</button>
    </footer>
  </dialog>;
}

function TopicCheckbox({ state, label, onToggle }: { state: TopicState; label: string; onToggle: () => void }) {
  // `indeterminate` só existe no DOM; a API de acessibilidade o expõe como "mixed" (Spec 8.5).
  return <label className="permissions-topic__toggle">
    <input type="checkbox" checked={state === 'all'} ref={(input) => { if (input) input.indeterminate = state === 'mixed'; }} onChange={onToggle} />
    <span>{label}</span>
  </label>;
}

function TopicFieldset({ topic, selected, onTopic, onKey }: { topic: PermissionTopic; selected: Selection; onTopic: () => void; onKey: (key: PermissionKey) => void }) {
  return <fieldset className="permissions-topic">
    <legend><TopicCheckbox state={topicState(selected, topic.id)} label={topic.label} onToggle={onTopic} /></legend>
    {topic.areas.map((area) => <div key={area.id} className="permissions-area">
      {topic.areas.length > 1 && <h3>{area.label}</h3>}
      {area.keys.map((key) => {
        const description = PERMISSIONS[key].description, descriptionId = `permission-${key.replace('.', '-')}-desc`;
        return <label key={key} className="permissions-key">
          <input type="checkbox" checked={selected.has(key)} aria-describedby={description ? descriptionId : undefined} onChange={() => onKey(key)} />
          <span>{PERMISSIONS[key].label}{description && <small id={descriptionId}>{description}</small>}</span>
        </label>;
      })}
    </div>)}
  </fieldset>;
}
```
Antes de usar `sr-only`, confira com `rg -n "\.sr-only|\.visually-hidden" frontend/src` qual classe utilitária de texto oculto o projeto já tem, e use-a. Se não houver nenhuma, defina `.sr-only` em `permissions-dialog.css`.

A descrição de `finance.edit_dates` vem do catálogo ("Vale só na tela do Financeiro…"). Se o catálogo não tiver `description` nessa chave, acrescente-a em `packages/permissions/src/catalog.ts` com o texto da Spec 8.5.

`frontend/src/features/users/permissions-dialog.css` (sem animação):
```css
.permissions-dialog{width:min(760px,calc(100vw - 20px));max-height:calc(100dvh - 20px);padding:0;border:1px solid var(--border);border-radius:8px;box-shadow:0 18px 50px #0c233a3c}
.permissions-dialog[open]{display:flex;flex-direction:column}
.permissions-dialog::backdrop{background:#0c233a59}
.permissions-dialog__header,.permissions-dialog__footer{padding:16px 24px;border-bottom:1px solid var(--border)}
.permissions-dialog__footer{border-bottom:0;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:10px}
.permissions-dialog__body{overflow:auto;padding:18px 24px}
.permissions-dialog__topics{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;margin-top:14px}
.permissions-topic{border:1px solid var(--border);border-radius:7px;padding:10px 14px;margin:0}
.permissions-key,.permissions-all,.permissions-topic__toggle{display:flex;gap:8px;align-items:flex-start;padding:4px 0}
.permissions-key small{display:block;color:var(--muted);font-size:10px}
.permissions-area h3{font-size:11px;margin:10px 0 4px;color:var(--muted)}
.permissions-dialog__count,.permissions-dialog__hint{font-size:11px;color:var(--muted);margin:4px 0}
```

- [x] **Passo 2: rodar**

Rodar `npm run frontend:typecheck`. Esperado: sem erros novos neste arquivo.

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 11.4: Modal do usuário com rascunho, classificação e um único "Salvar"

**Arquivos:**
- Criar: `frontend/src/features/users/UserAccessModal.tsx`
- Alterar: `frontend/src/features/users/UsersPage.tsx`

- [x] **Passo 1: o modal**

`frontend/src/features/users/UserAccessModal.tsx` recebe o JSX e as regras do modal que hoje estão em `UsersPage.tsx`:
- `CompanyChoices` (linhas 15–28), movido sem mudança;
- o efeito de foco e Esc (linhas 66–82);
- `submit` (linhas 88–95);
- a `section` do modal (linha 129).

```tsx
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ROLE_LABELS, selectionSummary, sortByCatalog, type PermissionKey, type RoleLabel, type Selection } from '@gestaonf/permissions';
import { api, ApiError, type ManagedInvitation, type ManagedMember, type UserCapacity } from '../../api/client';
import { companyRoleLabel } from '../../utils/format';
import { PermissionsDialog } from './PermissionsDialog';

export type AccessTarget = { kind: 'invite'; defaultCompanyIds: string[] } | { kind: 'member'; item: ManagedMember } | { kind: 'pending'; item: ManagedInvitation };
type Draft = { name: string; email: string; companyIds: string[]; roleLabel: RoleLabel; permissions: Selection };
const newKey = () => crypto.randomUUID();

function initialDraft(target: AccessTarget): Draft {
  if (target.kind === 'invite') return { name: '', email: '', companyIds: target.defaultCompanyIds, roleLabel: 'COLLABORATOR', permissions: new Set() };
  const companyIds = target.kind === 'member' ? target.item.companies.filter((c) => c.status === 'ACTIVE').map((c) => c.companyId) : target.item.companies.map((c) => c.id);
  return { name: target.item.name, email: target.item.email, companyIds, roleLabel: target.item.roleLabel, permissions: new Set(target.item.permissions) };
}
const sameDraft = (a: Draft, b: Draft) => a.name === b.name && a.email === b.email && a.roleLabel === b.roleLabel
  && [...a.companyIds].sort().join() === [...b.companyIds].sort().join() && sortByCatalog(a.permissions).join() === sortByCatalog(b.permissions).join();

export function UserAccessModal({ target, accountId, rows, onClose, onSaved, onStale }: {
  target: AccessTarget; accountId: string; rows: UserCapacity[];
  onClose: () => void; onSaved: (kind: 'invite' | 'access') => void; onStale: () => void;
}) {
  const [initial] = useState(() => initialDraft(target));
  const [draft, setDraft] = useState(initial);
  const [key, setKey] = useState(newKey);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const modalRef = useRef<HTMLElement>(null), errorRef = useRef<HTMLDivElement>(null), permissionsButton = useRef<HTMLButtonElement>(null);
  /** Uma chave por intenção: qualquer mudança do rascunho é uma intenção nova. */
  const update = (patch: Partial<Draft>) => { setDraft((current) => ({ ...current, ...patch })); setKey(newKey()); };
  const save = useMutation({
    mutationFn: () => {
      const access = { companyIds: draft.companyIds, roleLabel: draft.roleLabel, permissions: sortByCatalog(draft.permissions) as PermissionKey[] };
      if (target.kind === 'invite') return api.inviteUser(accountId, { name: draft.name.trim(), email: draft.email.trim().toLowerCase(), ...access }, key);
      if (target.kind === 'pending') return api.updateInvitationAccess(accountId, target.item.id, { version: target.item.version, ...access }, key);
      return api.updateMemberAccess(accountId, target.item.id, { version: target.item.version, ...access }, key);
    },
    onSuccess: () => onSaved(target.kind === 'invite' ? 'invite' : 'access'),
    onError: (cause) => setError({ message: cause instanceof Error ? cause.message : 'Não foi possível salvar.', code: cause instanceof ApiError ? cause.code : undefined }),
  });
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  const dirty = !sameDraft(draft, initial);
  const requestClose = () => { if (save.isPending) return; if (dirty && !window.confirm('Descartar alterações?')) return; onClose(); };
  /** Valor mais recente para o listener registrado uma vez (registrar de novo reexecutaria a restauração de foco). */
  const latest = useRef({ permissionsOpen, requestClose });
  useLayoutEffect(() => { latest.current = { permissionsOpen, requestClose }; });
  useEffect(() => {
    // corpo atual das linhas 67–81, com estas diferenças:
    //  - primeira linha de onKeyDown: `if (latest.current.permissionsOpen) return;` (D12: o Esc do filho não fecha o pai)
    //  - Escape chama `latest.current.requestClose()`
    //  - o seletor da trava de foco inclui `select:not(:disabled)`
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (target.kind === 'invite' && (!draft.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim()))) { setError({ message: 'Informe nome e e-mail válidos.' }); return; }
    if (target.kind !== 'member' && draft.companyIds.length === 0) { setError({ message: 'Selecione ao menos uma empresa.' }); return; }
    save.mutate();
  }
  const closePermissions = (next?: Selection) => { if (next) update({ permissions: next }); setPermissionsOpen(false); permissionsButton.current?.focus(); };
  // JSX: ver abaixo
}
```

O JSX reaproveita a `section` atual da linha 129. A tabela abaixo diz o que muda e em que ordem fica cada parte:

| Parte | Conteúdo |
|---|---|
| Fundo (`modal-backdrop`) | `onMouseDown`: se o alvo for o próprio fundo, `requestClose()`. Cliques no filho têm o `<dialog>` como alvo e não fecham nada |
| Cabeçalho | Títulos atuais. Para `pending`, `Acesso do convite de ${nome}`, com o texto: "Alterar as empresas gera um novo link de convite válido por 24 horas." O X chama `requestClose` |
| Corpo | Nome e e-mail (só convite, `update({ name })`/`update({ email })`); e-mail somente leitura nos demais. Depois, a **Classificação**: `<label className="field"><span>Classificação</span><select value={draft.roleLabel} aria-describedby="role-hint" onChange={(e) => update({ roleLabel: e.target.value as RoleLabel })}>{ROLE_LABELS.map((l) => <option key={l} value={l}>{companyRoleLabel(l)}</option>)}</select><small id="role-hint">Só identificação. Não concede acesso.</small></label>`. Em seguida, `CompanyChoices` com `onChange={(companyIds) => update({ companyIds })}` e a dica atual de "sem empresas" |
| Erro | `{error && <div ref={errorRef} id="user-access-error" tabIndex={-1} className="inline-error" role="alert">{error.message}{error.code === 'PERMISSION_DEPENDENCY_MISSING' && <button type="button" onClick={() => setPermissionsOpen(true)}>Revisar permissões</button>}{(error.code === 'VERSION_CONFLICT' \|\| error.code === 'IDEMPOTENCY_CONFLICT') && <button type="button" onClick={onStale}>Recarregar dados</button>}</div>}` |
| Rodapé | `Cancelar` (`requestClose`) · `<button ref={permissionsButton} type="button" className="button button--secondary" aria-describedby="permissions-summary" onClick={() => setPermissionsOpen(true)}>Permissões de usuário</button><span id="permissions-summary">{selectionSummary(draft.permissions)}</span>` · Salvar (`type="submit"`, `disabled={save.isPending \|\| !rows.length}`, `aria-describedby={error ? 'user-access-error' : undefined}`, texto atual) |
| Filho | `{permissionsOpen && <PermissionsDialog subject={draft.name \|\| draft.email \|\| 'Novo usuário'} initial={draft.permissions} onApply={closePermissions} onCancel={() => closePermissions()} />}` dentro da `section` |

O botão `Permissões de usuário` nunca existe para o titular, porque o modal não abre para a linha dele (Passo 2). O botão fica habilitado desde o início, inclusive no convite novo (D12).

- [x] **Passo 2: a página**

Em `frontend/src/features/users/UsersPage.tsx`:
1. Remova `CompanyChoices`, o tipo `Editor`, a mutação `save`, o efeito das linhas 66–82, `submit`, `modalRef` e o JSX do modal.
2. O estado do alvo passa a `const [editor, setEditor] = useState<{ id: string; target: AccessTarget } | null>(null);`.
3. A linha 45 passa a `const accountId = current?.accountOwner ? current.accountId : '';` (Spec D2).
4. "Novo usuário": `setEditor({ id: 'novo', target: { kind: 'invite', defaultCompanyIds: rows.some((row) => row.companyId === companyId && row.available > 0) ? [companyId] : [] } })`.
5. `edit(item)`: `setEditor({ id: \`${item.type}:${item.id}:${item.version}\`, target: item.type === 'MEMBER' ? { kind: 'member', item } : { kind: 'pending', item } })`.
6. Na linha da lista:
   - o botão "Editar acesso" do membro passa a depender de `!item.accountOwner && item.status !== 'OWNER'` (defesa em profundidade, critério 1);
   - o botão "Empresas" do convite pendente passa a "Editar acesso";
   - sob o nome, acrescente `<small>{companyRoleLabel(item.roleLabel)}</small>`, com o import de `../../utils/format`.
7. Monte o modal:
   ```tsx
   {editor && <UserAccessModal key={editor.id} target={editor.target} accountId={accountId} rows={rows}
     onClose={() => setEditor(null)}
     onSaved={async (kind) => { setEditor(null); setError(''); setNotice(kind === 'invite' ? 'Convite criado. O e-mail está na fila de envio.' : 'Acesso atualizado.'); await refresh(); }}
     onStale={async () => { setEditor(null); await refresh(); }} />}
   ```
8. `chooseCompany` continua fechando o modal (`setEditor(null)`), sem confirmação. Trocar de empresa já descartava o editor, e esse comportamento é mantido.

- [x] **Passo 3: rodar**

Rodar:
- `npm run frontend:typecheck` e `npm run frontend:build`. Esperado: sem erros.
- `rg -n "role === 'OWNER'|changeMemberCompanies|changeInvitationCompanies" frontend/src`. Esperado: nenhuma ocorrência.

- [x] **Passo 4: verificar e deixar no working tree.**

### Tarefa 11.5: e2e do editor e de usuários

**Arquivos:**
- Criar: `frontend/e2e/permissions-editor.spec.ts`
- Alterar: `frontend/e2e/users.spec.ts`

- [x] **Passo 1: ajustar `users.spec.ts`**

- No `cors`, `access-control-allow-methods` passa a `'GET, POST, PATCH, PUT, OPTIONS'`.
- Simule 409 `USER_ALREADY_LINKED` ao convidar um membro da contratação. Confira a mensagem de orientação no modal, a preservação do rascunho e a possibilidade de localizar e editar o membro na lista. A tentativa não é apresentada como convite enviado.
- O membro titular da lista ganha `accountOwner: true, roleLabel: 'OWNER', permissions: [...ALL_PERMISSIONS]`.
- O convite ganha `roleLabel` e `permissions`.
- A asserção do corpo passa a:
  ```ts
  expect(body).toEqual({ name: 'Maria Silva', email: 'maria@example.test', companyIds: [companyId, secondCompanyId], roleLabel: 'COLLABORATOR', permissions: [] }); // D5: nasce sem permissões
  ```

- [x] **Passo 2: escrever os testes**

`frontend/e2e/permissions-editor.spec.ts`:
- mesmo padrão de rotas de `users.spec.ts`, com `ownerCompany` de `./companies`;
- um membro `ana` (`type: 'MEMBER'`, `status: 'ACTIVE'`, `roleLabel: 'COLLABORATOR'`, `permissions: []`, `accountOwner: false`, `version: 'b'.repeat(64)`, uma empresa ativa) e o titular na lista;
- contadores de `POST user-invitations` e de `PUT users/:id/access`, guardando o último corpo.

```ts
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Permissões de usuário' });

test('convite com permissões marcadas num único comando (critérios 5, 17 e 18)', async ({ page }) => {
  await page.goto('/usuarios');
  await page.getByRole('button', { name: 'Novo usuário' }).click();
  const modal = page.getByRole('dialog', { name: 'Convidar usuário' });
  await modal.getByLabel('Nome').fill('Maria'); await modal.getByLabel('E-mail').fill('maria@example.test');
  await expect(modal.getByText('Nenhuma permissão')).toBeVisible();
  await modal.getByRole('button', { name: 'Permissões de usuário' }).click();
  await dialog(page).getByRole('checkbox', { name: 'Criar vendas' }).check();
  for (const name of ['Acessar Vendas', 'Acessar Clientes', 'Acessar Serviços']) await expect(dialog(page).getByRole('checkbox', { name, exact: true })).toBeChecked();
  await expect(dialog(page).getByText('Também ativado: Acessar Vendas, Acessar Clientes, Acessar Serviços.')).toBeAttached();
  await dialog(page).getByRole('checkbox', { name: 'Acessar Clientes', exact: true }).uncheck();
  await expect(dialog(page).getByRole('checkbox', { name: 'Criar vendas' })).not.toBeChecked();
  await dialog(page).getByRole('checkbox', { name: 'Criar vendas' }).check();
  await dialog(page).getByRole('button', { name: 'Aplicar' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(modal.getByText('4 permissões em 3 tópicos')).toBeVisible();
  await modal.getByRole('button', { name: 'Enviar convite' }).click();
  // expect(invites).toBe(1); expect(lastInvite.permissions.sort()).toEqual(['customers.access','sales.access','sales.create','services.access'])
});

test('tópico misto, Todos em dois estados e contador (critérios 6 e 30)', async ({ page }) => {
  // abrir "Editar acesso" de ana e o diálogo
  const d = dialog(page);
  await d.getByRole('checkbox', { name: 'Dar baixa' }).check();
  await expect(d.getByRole('checkbox', { name: 'Acessar Financeiro' })).toBeChecked();
  const finance = d.getByRole('checkbox', { name: 'Financeiro', exact: true });
  await expect(finance).toBeChecked({ indeterminate: true });
  await finance.click();
  for (const name of ['Acessar Financeiro', 'Dar baixa', 'Cancelar baixa', 'Alterar data e vencimento']) await expect(d.getByRole('checkbox', { name })).toBeChecked();
  const all = d.getByRole('checkbox', { name: 'Todos' });
  await expect(all).not.toBeChecked();
  await all.click(); await expect(d.getByText('45 de 45 marcadas')).toBeVisible(); await expect(all).toBeChecked();
  await d.getByRole('checkbox', { name: 'Usar o Nero (WhatsApp)' }).uncheck();
  await expect(all).not.toBeChecked(); await expect(d.getByText('44 de 45 marcadas')).toBeVisible();
  await all.click(); await expect(d.getByText('45 de 45 marcadas')).toBeVisible();
  // ligar o tópico CRM a partir do vazio anuncia "Acessar Clientes" (Spec 4)
});

test('teclado: Space alterna, Esc fecha só o diálogo e devolve o foco; nada muda (critério 17)', async ({ page }) => {
  // abrir "Editar acesso" de ana; focar o botão "Permissões de usuário" e pressionar Enter
  await expect(dialog(page).getByRole('checkbox', { name: 'Todos' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(dialog(page).getByText('45 de 45 marcadas')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  const modal = page.getByRole('dialog', { name: 'Acesso de Ana' });
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Permissões de usuário' })).toBeFocused();
  await expect(modal.getByText('Nenhuma permissão')).toBeVisible();
});

test('descartar pede confirmação; clique duplo em Salvar grava uma vez; 422 oferece revisar', async ({ page }) => {
  // abrir "Editar acesso" de ana, marcar uma empresa a mais
  // page.once('dialog', d => d.dismiss()); clicar Cancelar → o modal continua
  // page.once('dialog', d => d.accept()); clicar Cancelar → o modal fecha
  // reabrir, mudar a classificação, dblclick em "Salvar acesso" → expect(puts).toBe(1)
  // com o PUT respondendo 422 { code: 'PERMISSION_DEPENDENCY_MISSING', message: 'Faltam permissões…' }: o erro recebe foco e o botão "Revisar permissões" abre o diálogo
});

test('a linha do titular não tem edição (critérios 1 e 19)', async ({ page }) => {
  // a linha "Titular" não tem o botão "Editar acesso"; a de Ana tem
});
```
Complete os corpos marcados com comentário seguindo exatamente essas asserções. Cada teste termina com `expect(errors).toEqual([])`.

- [x] **Passo 3: rodar**

Rodar `npm run test:e2e -w frontend -- e2e/permissions-editor.spec.ts e2e/users.spec.ts` e depois `npm run test:e2e -w frontend`. Esperado: PASS.

Se `toBeChecked({ indeterminate: true })` não existir na versão instalada do Playwright, use `expect(await finance.evaluate((el: HTMLInputElement) => el.indeterminate)).toBe(true)` e registre no relatório.

- [x] **Passo 4: verificar e deixar no working tree.**

### Tarefa 11.6: Fechamento da Etapa 11

- [x] **Passo 1: suíte**

Rodar `npm run permissions:test`, `npm run typecheck`, `npm run frontend:build` e `npm run test:e2e -w frontend`. Esperado: tudo verde.

- [ ] **Passo 2: medição e verificação manual**

1. Com o React Profiler, abra o diálogo e alterne "Todos" e um tópico. Esperado: renderizam só `PermissionsDialog` e seus filhos, sem a lista da `UsersPage`. Registre no relatório.
2. Com leitor de tela (NVDA ou VoiceOver), confira o seguinte:
   - o tópico parcial é anunciado como "misto/parcialmente marcado";
   - o contador é lido junto com "Todos";
   - a cascata é anunciada.

   Registre o resultado.

- [x] **Passo 3: verificar e deixar no working tree.**

**Revisão independente em 23/11/2026.** Etapa aprovada. No ensaio com navegador, API e PostgreSQL, o 409 orientou a abrir o membro na lista e a edição salvou empresa e permissões em um PUT. O Profiler registrou atualização só no diálogo ao alternar caixas. O Chrome expôs o estado misto, o contador e a região viva na árvore de acessibilidade. A verificação do anúncio por voz em NVDA ou VoiceOver permanece pendente.

**Fechamento da Etapa 11, para o Revisor:**
- conferir que o frontend não tem regra de cascata, tópico ou "Todos" fora de `selection.ts`;
- conferir os donos de estado: rascunho no modal (reiniciado por `key`), cópia no diálogo, sem estado derivado guardado;
- conferir o Esc em camadas: o listener do pai sai cedo com o filho aberto, e o filho fecha antes de devolver o foco;
- conferir o "Salvar" único, com uma chave por intenção, desabilitado durante o envio, e os erros 409/422 com foco e ação;
- confirmar que `UsersPage` usa `accountOwner`, e não `role`.

---

## Etapa 12 — Frontend módulos

**Cobre:** Spec D14, D15, D17, D18 e 8.4 (botões e campos).
**Critérios:** 8, 9, 24, 25, 29 a 35, 12 (interface) e 4 (ações por área).

**Bases aplicadas:** frontend/00, 01, 02, 03 (menu com a animação existente), 04, 05, 07, 08, 09, 11 e 12.

**Decisões desta etapa**

- **A permissão vem da empresa do registro.** Cada tela usa `permissionView(companies, id)` (Etapa 10) com a empresa do registro. Na visão combinada do Portal, isso é `sale.companyId` (D15, 9A.3).
- **Regra única de ações da venda.** `features/sales/sale-permissions.ts` (`saleActions`) é consultada pelo menu ⋯, pelo clique na linha, pelo link `?editar=` e pelo detalhe. Nenhum componente decide "pode editar" por conta própria.
- **Menu ⋯.** Reaproveita `useDropdown` (D15). O hook ganha `openAt(position)`, para que o clique, Enter e Space abram focando o primeiro item (APG). As setas já faziam isso.
  - O Esc do menu já é interrompido na captura (`useDropdown`) e não fecha o painel de detalhe.
  - O diálogo de exclusão é `<dialog>`/`showModal`. O listener do painel ignora eventos vindos de um `dialog[open]`.
- **Preço somente leitura.** Usa `readOnly`, e não `disabled`: o campo continua na ordem de tabulação, é lido pelo leitor de tela e recebe a explicação por `aria-describedby`.
  - A referência de cada linha (`referencePrice`) é o preço do catálogo, no item novo, ou o gravado, no item carregado.
  - Serviço sem preço no catálogo e sem item original fica livre (D6).
  - O servidor continua decidindo.
- **NFS-e.** As três chaves descem como um objeto `{ issue, cancel, correct }` no lugar do `canManage`. Sem `issue` nem `correct`, o diálogo abre só o histórico, sem pedir prévia, porque a prévia exigiria a permissão. `sales.access` continua vendo as NFS-e (Spec 4.3).
- **Custo.** Nenhuma animação nova; o menu usa a transição existente de `dropdown.css` (opacity/transform, composite). As ações são calculadas por linha a partir de um `Set` (até 45 chaves). Não há medição além do padrão.
- **Texto único de ação negada (decisão do Pedro, 23/11/2026; Spec D10, D16 e 8.4).** Toda negação de ação, na API e na interface, mostra exatamente "Você não tem permissão para realizar essa ação.", sem complemento.
  - Fonte única em `packages/permissions/src/catalog.ts`, exportada em `index.ts`: `/** Texto único de toda ação negada por permissão, na API e na interface. */ export const PERMISSION_DENIED_MESSAGE = 'Você não tem permissão para realizar essa ação.';`. Backend, frontend e e2e importam o valor (se o loader do e2e não resolver o valor, pare e reporte como *Planejamento*, regra da Tarefa 10.5).
  - Backend: `PermissionDeniedException(permission)` perde `alternatives` e usa a constante; `AccountOwnerRequiredException` também. `NOT_ALLOWED_GUIDANCE` (Nero e suporte) fica em `actor.ts`, derivada: `` `${PERMISSION_DENIED_MESSAGE} Fale com o responsável pela conta.` ``; `prompt.ts` e `support-instructions.ts` usam a mesma redação (ver Tarefas 2.1, 8.1, 8.5 e 8.7, já atualizadas). Esta mudança reabre código das Etapas 2 e 8: rode `tests/permission-core.test.ts`, `tests/permission-guards.test.ts` e `tests/assistant-permissions.test.ts`.
  - Fora da regra: `/sem-acesso`, os artigos de ajuda, os 403 de vínculo ou escopo ("Sem acesso à empresa…"), o aviso da visão combinada e `Operação não permitida para o seu usuário` (ferramenta inexistente no Nero).

### Tarefa 12.1: Regra de ações da venda, menu ⋯ e diálogo de exclusão

**Arquivos:**
- Criar:
  - `frontend/src/features/sales/sale-permissions.ts`
  - `frontend/src/features/sales/SaleActionsMenu.tsx`
  - `frontend/src/features/sales/SaleDeleteDialog.tsx`
- Alterar:
  - `frontend/src/components/useDropdown.ts`
  - `frontend/src/features/sales/sales.css`

- [x] **Passo 1: a regra**

`frontend/src/features/sales/sale-permissions.ts`:
```ts
import type { SaleStatus } from '../../api/client';
import type { PermissionView } from '../permissions/usePermissions';

export type SaleActions = Readonly<{ edit: boolean; remove: boolean }>;

/** Regra única das ações da venda na interface (D15). O servidor decide do mesmo jeito (D14). */
export function saleActions(status: SaleStatus, access: Pick<PermissionView, 'can'>): SaleActions {
  if (status === 'CANCELED') return { edit: false, remove: false };
  return { edit: access.can(status === 'DRAFT' ? 'sales.create' : 'sales.edit'), remove: access.can('sales.delete') };
}
```

- [x] **Passo 2: `openAt` no `useDropdown`**

Em `frontend/src/components/useDropdown.ts`:
```ts
  /** Abre e foca o primeiro ou o último item (APG Menu Button). */
  const openAt = useCallback((position: 'first' | 'last') => {
    setOpen(true);
    requestAnimationFrame(() => focusItem(position));
  }, [focusItem]);
```
`onTriggerKeyDown` passa a chamar `openAt(position)` depois do `preventDefault()`. Acrescente `openAt` ao objeto retornado. O `requestAnimationFrame` é o já usado aqui: o painel fica `inert` até a renderização com `is-open`.

- [x] **Passo 3: o menu**

`frontend/src/features/sales/SaleActionsMenu.tsx`:
```tsx
import { useId } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { useDropdown } from '../../components/useDropdown';
import type { SaleActions } from './sale-permissions';

/** Menu ⋯ da venda (D15, APG Menu Button). Não renderiza nada sem ações permitidas. */
export function SaleActionsMenu({ orderCode, actions, onEdit, onDelete, className = '' }: {
  orderCode: string; actions: SaleActions; onEdit: () => void; onDelete: (trigger: HTMLButtonElement | null) => void; className?: string;
}) {
  const menu = useDropdown();
  const menuId = useId();
  if (!actions.edit && !actions.remove) return null;
  const label = `Ações da venda #${orderCode}`;
  const choose = (action: () => void) => { menu.close(); action(); };
  // stopPropagation: o clique no ⋯ não pode abrir a linha da tabela (D15).
  return <div ref={menu.rootRef} className={`dropdown sale-actions ${className}`} onClick={(event) => event.stopPropagation()}>
    <button ref={menu.triggerRef} type="button" className="sale-actions__trigger" aria-haspopup="menu" aria-expanded={menu.open} aria-controls={menuId} aria-label={label}
      onClick={() => (menu.open ? menu.close() : menu.openAt('first'))} onKeyDown={menu.onTriggerKeyDown}>
      <MoreHorizontal size={18} aria-hidden="true" />
    </button>
    <div id={menuId} ref={menu.panelRef} role="menu" aria-label={label} className={`dropdown-panel sale-actions__menu${menu.open ? ' is-open' : ''}`} inert={!menu.open}>
      {actions.edit && <button type="button" role="menuitem" className="dropdown-item" onClick={() => choose(onEdit)}>Editar</button>}
      {actions.remove && <button type="button" role="menuitem" className="dropdown-item" onClick={() => choose(() => onDelete(menu.triggerRef.current))}>Excluir</button>}
    </div>
  </div>;
}
```
Os hooks são chamados antes do retorno antecipado. O comportamento de teclado vem do hook:
- ↑/↓ circulam, e Home/End vão às pontas;
- Esc fecha e devolve o foco;
- Tab fecha (`focusin` fora);
- clique fora fecha.

- [x] **Passo 4: o diálogo de exclusão**

`frontend/src/features/sales/SaleDeleteDialog.tsx`:
```tsx
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, type SaleDetail } from '../../api/client';

/** Confirmação de "Excluir" (D15): motivo obrigatório; a venda fica no histórico como Excluída. */
export function SaleDeleteDialog({ companyId, sale, onClose, onDeleted }: {
  companyId: string; sale: { id: string; orderCode: string; version: number }; onClose: () => void; onDeleted: (detail: SaleDetail) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  const remove = useMutation({
    mutationFn: () => api.cancelSale(companyId, sale.id, sale.version, reason.trim()),
    onSuccess: (detail) => { ref.current?.close(); onDeleted(detail); },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Não foi possível excluir a venda.'),
  });
  /** Fecha antes de avisar o pai, que devolve o foco ao ⋯ (inerte enquanto o diálogo está aberto). */
  const cancel = () => { if (remove.isPending) return; ref.current?.close(); onClose(); };
  const submit = (event: FormEvent) => { event.preventDefault(); if (reason.trim().length >= 3 && !remove.isPending) remove.mutate(); };
  return <dialog ref={ref} className="sale-delete-dialog" aria-labelledby="sale-delete-title" aria-describedby="sale-delete-text" onCancel={(event) => { event.preventDefault(); cancel(); }}>
    <form onSubmit={submit}>
      <h2 id="sale-delete-title">Excluir venda #{sale.orderCode}</h2>
      <p id="sale-delete-text">A venda ficará no histórico como Excluída. Recebimentos ou NFS-e ativos impedem a exclusão.</p>
      <label className="field"><span>Motivo <b>*</b></span><textarea autoFocus required minLength={3} maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setError(''); }} /></label>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <footer><button type="button" className="button button--secondary" onClick={cancel}>Voltar</button>
        <button type="submit" className="button button--danger" disabled={remove.isPending}>{remove.isPending ? 'Excluindo...' : 'Excluir venda'}</button></footer>
    </form>
  </dialog>;
}
```
O botão fica desabilitado durante o envio. Um segundo envio (outra aba) recebe 409 pela `version`, que já existe.

- [x] **Passo 5: estilos**

Em `frontend/src/features/sales/sales.css`, acrescente:
```css
.sale-actions{position:relative;display:inline-flex}
.sale-actions__trigger{min-width:40px;min-height:40px;display:grid;place-items:center;border:0;background:transparent;border-radius:6px;cursor:pointer}
.sale-actions__trigger:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
.sale-actions__menu{right:0;left:auto;min-width:150px}
.sale-delete-dialog{width:min(460px,calc(100vw - 20px));border:1px solid var(--border);border-radius:8px;padding:22px}
.sale-delete-dialog::backdrop{background:#0c233a59}
.sale-delete-dialog footer{display:flex;justify-content:flex-end;gap:10px;margin-top:16px}
```
Se `dropdown.css` já posiciona o painel por outra regra, ajuste só o alinhamento à direita (`right:0`), sem duplicar o resto.

- [x] **Passo 6: rodar**

Rodar `npm run frontend:typecheck`. Esperado: sem erros nos arquivos novos.

- [x] **Passo 7: verificar e deixar no working tree.**

### Tarefa 12.2: Portal e detalhe da venda com o menu ⋯ e a trava (D14, D15)

**Arquivos:**
- Alterar:
  - `frontend/src/features/sales/SalesPage.tsx`
  - `frontend/src/features/sales/SaleDetailPanel.tsx`
  - `frontend/src/api/client.ts`
- Criar: `frontend/e2e/sale-actions-menu.spec.ts`

- [x] **Passo 1: escrever o teste que falha**

`frontend/e2e/sale-actions-menu.spec.ts` segue os mocks de `e2e/sale-attachments.spec.ts`: lista de vendas, detalhe e `/companies` com `memberCompany`. A lista traz três vendas: `#10001` CONFIRMED, `#10002` DRAFT e `#10003` CANCELED.
```ts
test('itens por permissão e situação; ⋯ some sem itens (critério 25)', async ({ page }) => {
  // memberCompany(..., ['sales.create', 'sales.delete'])
  await page.goto('/portal-de-servicos');
  await page.getByRole('button', { name: 'Ações da venda #10002' }).click();
  await expect(page.getByRole('menu', { name: 'Ações da venda #10002' }).getByRole('menuitem')).toHaveText(['Editar', 'Excluir']);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ações da venda #10001' }).click();
  await expect(page.getByRole('menu', { name: 'Ações da venda #10001' }).getByRole('menuitem')).toHaveText(['Excluir']); // sem sales.edit
  await expect(page.getByRole('button', { name: 'Ações da venda #10003' })).toHaveCount(0); // Excluída
  await expect(page.getByText('Excluída').first()).toBeVisible();
});
test('teclado APG: Enter/↓ focam o primeiro, ↑ o último, setas circulam, Esc devolve o foco', async ({ page }) => {
  // memberCompany(..., ['sales.edit', 'sales.delete'])
  const trigger = page.getByRole('button', { name: 'Ações da venda #10001' });
  await trigger.focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeFocused();
  await page.keyboard.press('ArrowDown'); await expect(page.getByRole('menuitem', { name: 'Excluir' })).toBeFocused();
  await page.keyboard.press('ArrowDown'); await expect(page.getByRole('menuitem', { name: 'Editar' })).toBeFocused();
  await page.keyboard.press('Escape'); await expect(trigger).toBeFocused(); await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('ArrowUp'); await expect(page.getByRole('menuitem', { name: 'Excluir' })).toBeFocused();
});
test('Excluir pede motivo, envia uma vez e anuncia; cancelar devolve o foco ao ⋯ (critérios 8 e 25)', async ({ page }) => {
  // contar POST /sales/:id/cancel; respondê-lo com a venda CANCELED
  // abrir ⋯ da #10001 → Excluir → diálogo "Excluir venda #10001" → Voltar → foco no ⋯
  // abrir de novo → preencher "Motivo" → dblclick em "Excluir venda" → expect(cancels).toBe(1) → status com "excluída"
});
test('clique no ⋯ não abre a linha; no celular o ⋯ é irmão do cartão', async ({ page }) => {
  // desktop: clicar no ⋯ não abre o editor nem o detalhe
  // page.setViewportSize({ width: 390, height: 800 }): o ⋯ não está dentro de button.sales-mobile-card
  // expect(await page.locator('.sales-mobile-card button').count()).toBe(0)
});
test('venda confirmada sem sales.edit abre o detalhe, sem edição rápida da OS (critério 24)', async ({ page }) => {
  // memberCompany(..., ['sales.access']) → clicar em #10001 abre o painel de detalhe; nenhum botão "Editar número da OS" nem "Cancelar pedido"; sem ⋯
});
```
Complete os corpos marcados com comentário seguindo exatamente essas asserções. Cada teste termina com `expect(errors).toEqual([])`.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/sale-actions-menu.spec.ts`. Esperado: FAIL, porque não há botão "Ações da venda".

- [x] **Passo 3: tipos**

Em `frontend/src/api/client.ts`, troque `SaleDetail` para `attachments: StoredFile[] | null`. Sem `sales.attachments_view`, o servidor devolve `null` (Tarefa 5.7).

- [x] **Passo 4: `SalesPage.tsx`**

| Ponto | Mudança |
|---|---|
| Imports | `permissionView` (`../permissions/usePermissions`), `saleActions`, `SaleActionsMenu`, `SaleDeleteDialog` |
| Após `companyById` | `const accessFor = (id: string) => permissionView(companies.data, id);` e `const canCreate = multiple ? multiple.ids.some((id) => accessFor(id).can('sales.create')) : accessFor(companyId).can('sales.create');` |
| Estado | `const [deleting, setDeleting] = useState<{ sale: Sale; trigger: HTMLButtonElement \| null } \| null>(null);` |
| `statusLabel` e `sumLabel` | CANCELED → `'Excluída'`; aba `['CANCELED', 'Excluídas']`; `sumLabel.CANCELED = 'Total excluído'` (D15). O dado continua `CANCELED` |
| `openSale` | Primeira linha: `if (sale.status === 'CANCELED' \|\| !saleActions(sale.status, accessFor(sale.companyId)).edit) { openDetail(sale.id, sale.companyId); return; }` |
| Efeito de `?editar=` (linha 55) | `if (detail.status === 'CANCELED' \|\| !saleActions(detail.status, accessFor(requestedCompany)).edit) openDetail(detail.id, requestedCompany); else openEditor(detail);` |
| Efeito de `?novo=1` | Só abre o editor com `canCreate`; sem ela, apenas remove o parâmetro |
| Botões "Nova venda de serviço" (cabeçalho e estado vazio) | Só com `canCreate` |
| Tabela | Nova coluna antes da seta: `<th><span className="sr-only">Ações</span></th>` e `<td className="sales-actions-cell"><SaleActionsMenu orderCode={sale.orderCode} actions={saleActions(sale.status, accessFor(sale.companyId))} onEdit={() => void openSale(sale)} onDelete={(trigger) => setDeleting({ sale, trigger })} /></td>`. Use a classe de texto oculto escolhida na Tarefa 11.3 |
| Lista mobile | Cada item vira `<div key={sale.id} className="sales-mobile-card-wrap">` contendo o `<button className="sales-mobile-card">` atual (sem a `key`) e, **como irmão**, o `SaleActionsMenu` com `className="sales-mobile-card__actions"` |
| Editor | `companies={companies.data.filter((c) => accessFor(c.id).can('sales.create') \|\| c.id === editingDraft?.companyId)}` |
| Detalhe | `onResume={resume}` passa a `onEdit={resume}` |
| Fim do JSX | `{deleting && <SaleDeleteDialog companyId={deleting.sale.companyId} sale={deleting.sale} onClose={() => { deleting.trigger?.focus(); setDeleting(null); }} onDeleted={(detail) => { setDeleting(null); changed(\`Pedido #${detail.orderCode} excluído.\`, detail.companyId); }} />}` |

Em `sales.css`: `.sales-mobile-card-wrap{position:relative}` e `.sales-mobile-card__actions{position:absolute;top:8px;right:8px}`. Ajuste o `padding-right` do cartão para o ⋯ não cobrir o texto.

- [x] **Passo 5: `SaleDetailPanel.tsx`**

| Ponto | Mudança |
|---|---|
| Props | `onResume` → `onEdit: (sale: SaleDetail) => void` |
| Permissões | `const access = usePermissions(companyId); const actions = sale.data ? saleActions(sale.data.status, access) : { edit: false, remove: false };` |
| Estado | Remova `editOs`, `os`, `cancelOpen`, `cancelReason`, `osMutation` e `cancelMutation`. Acrescente `const [deleteTrigger, setDeleteTrigger] = useState<HTMLButtonElement \| null \| undefined>(undefined);` (`undefined` = fechado) |
| Esc do painel (linha 43) | Primeira linha do handler: `if (event.target instanceof Element && event.target.closest('dialog[open]')) return;`. O diálogo empilhado trata o próprio Esc |
| Cabeçalho | Antes do botão fechar: `{sale.data && <SaleActionsMenu orderCode={sale.data.orderCode} actions={actions} onEdit={() => onEdit(sale.data!)} onDelete={setDeleteTrigger} />}` |
| "Continuar lançamento" (linha 76) | Só com `actions.edit` |
| Edição rápida da OS (linha 79) | Removida (D14). O número da OS continua visível em `sale-detail__facts` |
| Seção de cancelamento (linha 90) | Removida: substituída pelo "Excluir" do menu (D15) |
| Selo de situação | CANCELED → `'Excluída'` |
| Fim do `aside` | `{deleteTrigger !== undefined && sale.data && <SaleDeleteDialog companyId={companyId} sale={sale.data} onClose={() => { deleteTrigger?.focus(); setDeleteTrigger(undefined); }} onDeleted={(detail) => { setDeleteTrigger(undefined); updated(detail, 'Pedido excluído.'); }} />}` |

Em `updated`, remova `setEditOs(false); setCancelOpen(false);`. Rode `rg -n "updateSaleWorkOrder" frontend/src`: se a chamada ficar sem uso, remova-a de `api/client.ts`. A rota continua no backend para o rascunho.

- [x] **Passo 6: rodar e ver passar**

Rodar:
- `npm run frontend:typecheck`;
- `npm run test:e2e -w frontend -- e2e/sale-actions-menu.spec.ts e2e/sales-overview.spec.ts e2e/sale-attachments.spec.ts`.

Esperado: PASS. Se `sales-overview`/`sale-attachments` afirmarem "Cancelado" ou o botão "Cancelar pedido", troque só essas asserções por "Excluída"/menu ⋯, citando D15.

- [x] **Passo 7: verificar e deixar no working tree.**

### Tarefa 12.3: Editor da venda: preço somente leitura, anexos, baixa na criação e trava fiscal

**Arquivos:**
- Alterar: `frontend/src/features/sales/SaleEditor.tsx`
- Criar: `frontend/e2e/module-permissions.spec.ts`

- [x] **Passo 1: escrever o teste que falha**

`frontend/e2e/module-permissions.spec.ts` usa os mocks de `e2e/sale-attachments.spec.ts`: serviço com `suggestedUnitPrice: '100.00'`, cliente e uma venda DRAFT com anexo.
```ts
test('sem sales.change_price, preço e desconto ficam somente leitura com explicação (critério 7)', async ({ page }) => {
  // memberCompany(..., ['sales.create'])
  // Nova venda → escolher cliente e serviço
  const price = page.getByLabel(/Valor unitário/).first();
  await expect(price).toHaveAttribute('readonly', '');
  await expect(price).toHaveValue('100.00');
  await expect(price).toHaveAccessibleDescription(PERMISSION_DENIED_MESSAGE);
  // com memberCompany(..., ['sales.change_price']): o campo é editável
});
test('sem sales.attachments_view, o editor não mostra anexos e não envia attachmentIds (critério 34)', async ({ page }) => {
  // detalhe da venda DRAFT com attachments: null; abrir o rascunho; nenhum texto "Anexos"
  // salvar → o corpo do PATCH /sales/:id não tem a chave attachmentIds
});
test('sem finance.receive, "Já recebida" não é oferecida', async ({ page }) => {
  // memberCompany(..., ['sales.create']); abrir o seletor "Situação do recebimento 1": só "Pendente"
});
test('rascunho com "Já recebida", sem finance.receive: explica, não envia e permite mudar para Pendente (D6)', async ({ page }) => {
  // saleDetail(1, 'DRAFT', { installments: [{ ...saleDetail(1, 'DRAFT').installments[0], initialReceivedOn: '2026-11-10', dueOn: null }] }); permissões ['sales.create']; abrir ?editar=
  // "Situação do recebimento 1" mostra "Já recebida" e tem descrição acessível PERMISSION_DENIED_MESSAGE
  // "Confirmar pedido" → alert com PERMISSION_DENIED_MESSAGE; nenhuma chamada PATCH /sales/:id nem POST /confirm (contador)
  // mudar para "Pendente" → as opções ficam só "Pendente"; aparece "Vencimento"; "Salvar alterações" → no PATCH, installments[0] tem dueOn e não tem receivedOn
  // com ['sales.create', 'finance.receive']: sem a dica; o PATCH leva receivedOn '2026-11-10'
});
test('sem sales.change_price, o desconto travado acompanha a quantidade (D6, Tarefa 5.9)', async ({ page }) => {
  // rascunho com 1 item: quantity '3.0000', unitPrice '100.00', discountAmount '10.00' (total 290,00; parcela 290,00); ['sales.create']
  // quantidade 1 → "Desconto em reais" = '3.33' (e não 3,34: 3,34 × 3 > 10,00 × 1); 2 → '6.66'; 4 → '10.00'; 3 → '10.00'
  // quantidade 1, parcela 96,67, "Salvar alterações" → PATCH items[0] = { quantity: '1.0000', discountAmount: '3.33' }
  // com ['sales.create', 'sales.change_price']: quantidade 1 mantém '10.00'
});
```
Teste de contrato no backend (só teste): em `backend/tests/sales-permissions.test.ts`, no describe "desconto por unidade", rascunho de 3 → 1 unidade com desconto 10,00, em que 3,33 passa e 3,34 exige `sales.change_price`.
Complete os corpos marcados com comentário seguindo exatamente essas asserções.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts`. Esperado: FAIL, porque os campos são editáveis e o anexo aparece.

- [x] **Passo 3: implementar**

Em `frontend/src/features/sales/SaleEditor.tsx`:

1. **Permissões.** `const access = usePermissions(companyId);`, com `canChangePrice = access.can('sales.change_price')`, `canAttach = access.can('sales.attachments_view')` e `canReceive = access.can('finance.receive')`.
2. **Referência de preço por linha (D6).** `ItemLine` ganha `referencePrice: string | null`.
   - Itens carregados de `draft`: `referencePrice: item.unitPrice` (manter o gravado é permitido).
   - `chooseService` (linha 156): `referencePrice: service.suggestedUnitPrice ?? null`.

   No nível do módulo:
   ```ts
   /** Sem a chave, preço e desconto seguem a referência; serviço sem preço no catálogo e sem original é livre (D6). */
   const priceLocked = (line: Pick<ItemLine, 'referencePrice'>, canChangePrice: boolean) => !canChangePrice && line.referencePrice !== null;
   ```
   `ItemLine` ganha também `referenceDiscount: Readonly<{ amount: string; quantity: string }> | null` (lacuna de planejamento da revisão da parte A):
   - nos itens carregados de `draft`, é `{ amount: item.discountAmount, quantity: item.quantity }`;
   - em `chooseService`, é `null` (desconto de referência zero).
   ```ts
   /** Sem a chave, o desconto em R$ acompanha a quantidade sem passar do da referência, no total nem por unidade (`exceedsDiscount`, backend/src/sales/sale-price-policy.ts). A divisão inteira arredonda para baixo, como a comparação do servidor exige. */
   function followReferenceDiscount(line: ItemLine): ItemLine {
     const quantity = fixed(line.quantity, 4);
     if (!line.referenceDiscount || quantity === null || money(quantity) <= 0) return line;
     const units = BigInt(quantity.replace('.', '')), referenceUnits = BigInt(fixed(line.referenceDiscount.quantity, 4)!.replace('.', ''));
     const reference = BigInt(discountCents(line.referenceDiscount.amount));
     const scaled = reference * units / referenceUnits;
     const discountAmount = (Number(scaled < reference ? scaled : reference) / 100).toFixed(2);
     return { ...line, discountBasis: 'AMOUNT', discountAmount, discountPercent: discountPercent(discountAmount, grossCents(line)) };
   }
   ```
   No `onChange` da quantidade da linha: `const next = changeItem(entry, 'quantity', value); return priceLocked(entry, canChangePrice) ? followReferenceDiscount(next) : next;`. O `SaleServiceModal` não muda: só trata item novo. É o maior desconto que `exceedsDiscount` aceita (`d ≤ D` e `d × Q ≤ D × q`); voltar à quantidade original restaura o desconto exato.
3. **Campos de preço e desconto.** Os três da linha (315–318) e os três do `SaleServiceModal` (397–399) recebem `readOnly={priceLocked(line, canChangePrice)}` e, quando travados, `aria-describedby="sale-price-hint"`.
   - O `SaleServiceModal` recebe `canChangePrice` por prop.
   - Uma única vez no formulário, perto da lista de serviços: `{!canChangePrice && <p id="sale-price-hint" className="sale-field-hint">{PERMISSION_DENIED_MESSAGE}</p>}`, com `PERMISSION_DENIED_MESSAGE` importado de `@gestaonf/permissions` (texto único, Spec D10/8.4; sem constante local). No modal do serviço, repita o texto com o id `sale-service-price-hint` e aponte os campos dele para esse id.
4. **Anexos.**
   - `useState<StoredFile[]>(draft?.attachments ?? [])` continua.
   - O componente `<SaleAttachments …/>` só é renderizado com `canAttach`.
   - No corpo de `submit` (linha 219), troque `attachmentIds: attachments.map(file => file.id)` por `...(canAttach ? { attachmentIds: attachments.map((file) => file.id) } : {})`. Sem a chave, o servidor mantém os anexos (critério 34).
   - Se o tipo de entrada do salvamento exigir `attachmentIds`, torne o campo opcional no tipo, já que o backend o aceita ausente.
5. **Baixa na criação (D6, Tarefa 5.6).** A regra fica num helper de módulo, espelho da contagem do servidor (`sales.service.ts`: `update`/`confirmInTx` contam toda parcela com `receivedOn`; `updateConfirmed` conta só as novas):
   ```ts
   /** A parcela que o servidor conta como baixa na criação (D6): no rascunho, toda "Já recebida"; no "Editar venda", só a que ainda não era. */
   const needsReceivePermission = (line: PaymentLine, confirmedEdit: boolean) => line.state === 'PAID' && !(confirmedEdit && line.initiallyPaid);
   ```
   - No corpo: `const receiptBlocked = !canReceive && payments.some((line) => needsReceivePermission(line, confirmedEdit));`.
   - O seletor "Situação" mantém `options={canReceive || line.state === 'PAID' ? paymentStates : paymentStates.filter((option) => option.value === 'PENDING')}`. A linha já PAID mostra o valor atual e pode ir para "Pendente". Depois disso, sem a chave, não volta.
   - Sem `canReceive`, numa linha com `needsReceivePermission(line, confirmedEdit)`:
     - o card mostra `<p id={`sale-receipt-hint-${line.key}`} className="sale-field-hint">{PERMISSION_DENIED_MESSAGE}</p>`` (só o texto padrão, decisão do Pedro);
     - o `SaleDropdown` da situação aponta para esse id (prop nova e opcional `describedBy`, repassada como `aria-describedby` ao botão);
     - "Recebido em" fica `disabled`, porque não há como salvar.
   - Em `submit`, depois da validação das parcelas: `if (receiptBlocked) { setError(PERMISSION_DENIED_MESSAGE); paymentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }`. Nenhuma requisição sai. Os botões continuam habilitados, para que o erro seja anunciado (`role="alert"` existente).
   - Linhas com histórico (`hasHistory`) continuam como estão.
   - O servidor continua decidindo.
   - Não converter sozinho para Pendente (mudaria o dado em silêncio e inventaria vencimento) nem tornar o rascunho somente leitura (ficaria preso, embora o servidor aceite a linha como Pendente). Lacuna de planejamento da revisão da parte A.
6. **Trava fiscal no "Editar venda" (D15).** Com `confirmedEdit`, use a mesma query do Portal:
   ```ts
   const nfseState = useQuery({ queryKey: ['nfse-state', companyId, draft?.id], queryFn: () => api.nfseState(companyId, draft!.id), enabled: confirmedEdit });
   ```
   Logo abaixo do título: `{confirmedEdit && nfseState.data?.lockReason && <p className="sale-field-hint" role="status">{nfseState.data.lockReason}</p>}`. O servidor decide do mesmo jeito.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run frontend:typecheck` e `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts e2e/sale-attachments.spec.ts e2e/proposal-sale-review.spec.ts`. Esperado: PASS. Os specs existentes usam o titular, que tem todas as chaves.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 12.4: NFS-e por chave (`sales.nfse_issue`, `sales.nfse_cancel`, `sales.nfse_edit`)

**Arquivos:**
- Alterar:
  - `frontend/src/features/fiscal/NfseSaleActions.tsx`
  - `frontend/src/features/fiscal/NfseEmissionHistory.tsx`
  - `frontend/src/features/fiscal/NfseDocumentActions.tsx`
  - `frontend/e2e/module-permissions.spec.ts`

- [x] **Passo 1: escrever o teste que falha**

Acrescente a `module-permissions.spec.ts`, com os mocks de estado e de emissões de NFS-e. Siga os formatos de `api.nfseState`/`api.nfseEmissions` em `api/client.ts`: uma venda CONFIRMED com uma nota AUTORIZADA, com `canCancel` e `canSubstitute` verdadeiros.
```ts
test('NFS-e: cada botão segue sua chave (critério 10)', async ({ page }) => {
  // memberCompany(..., ['sales.access']): no detalhe, sem "Pré-visualizar NFS-e"; "Ver NFS-e" abre o histórico sem chamar /nfse/preview; sem "Cancelar NFS-e" e "Substituir NFS-e"; "Baixar XML autorizado" visível
  // ['sales.nfse_cancel']: "Cancelar NFS-e" visível; "Substituir NFS-e" ausente
  // ['sales.nfse_edit'] (fecha sales.edit): "Substituir NFS-e" visível; "Cancelar NFS-e" ausente
  // ['sales.nfse_issue']: "Pré-visualizar NFS-e" e "Emitir NFS-e" visíveis
});
```
Use uma contagem de chamadas a `/nfse/preview` para afirmar que, só com `sales.access`, nenhuma prévia é pedida.

Acrescente também o caso da retomada por tipo de emissão (D7; lacuna de planejamento da revisão da parte A). `openNfseSale` ganha um 4º parâmetro opcional, `emissions = (saleId: string) => [nfseEmission(saleId)]`. `calls` passa a ser `{ preview: 0, reconcile: [] as string[] }`, e o handler registra `POST …/dps/:id/reconcile` em `calls.reconcile` e responde com a emissão.
Fixture: `stuckEmissions(saleId)` tem duas emissões:
- uma `ISSUE` cujo item `dps-issue` está em `SENDING`, sem documento;
- uma `SUBSTITUTION` cujo item `dps-sub` está em `UNKNOWN`.
O estado é `{ ...activeState, inProgress: true, emitMode: null, activeDocuments: [] }`.
```ts
test('NFS-e: retomar a substituta exige sales.nfse_edit; a emissão normal, sales.nfse_issue (D7)', async ({ page }) => {
  // ['sales.nfse_edit'] → "Ver NFS-e". Na seção cujo heading começa com "Substituição", "Consultar resultado" fica visível; na seção "Emissão", "Retomar processamento" tem contagem 0. Clicar → calls.reconcile === ['…/dps/dps-sub/reconcile'].
  // ['sales.nfse_issue'] → o inverso: "Retomar processamento" visível na "Emissão"; "Consultar resultado" com contagem 0 na "Substituição".
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts -g "NFS-e"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Em `NfseSaleActions.tsx`, no nível do módulo:
```ts
/** Chaves de NFS-e (D7), resolvidas uma vez e passadas aos filhos no lugar do antigo `canManage`. */
export type NfsePermissions = Readonly<{ issue: boolean; cancel: boolean; correct: boolean }>;
const nfsePermissions = (access: Pick<PermissionView, 'can'>): NfsePermissions =>
  ({ issue: access.can('sales.nfse_issue'), cancel: access.can('sales.nfse_cancel'), correct: access.can('sales.nfse_edit') });
```
As duas linhas `const canManage = ['OWNER', 'ADMIN'].includes(…)` (19 e 46) dão lugar a `const nfse = nfsePermissions(usePermissions(companyId));`, e a query `companies` local é removida.

| Ponto | Condição nova |
|---|---|
| "Desistir" da substituição (linha 27) e "Desistir da substituição" em `NfseDocumentActions` | `nfse.correct` |
| "Pré-visualizar NFS-e" | `nfse.issue \|\| nfse.correct` |
| Botão principal (`emitLabel`) | Com `emitMode === 'SUBSTITUTION'` exige `nfse.correct`; com outro `emitMode` não nulo, `nfse.issue`. Sem a chave do modo, ou com `emitMode` nulo, o botão vira "Ver NFS-e" e só aparece se `hasActiveDocuments \|\| inProgress` |
| Diálogo (`mode`) | A query `preview` recebe `enabled: canPreview` (`nfse.issue \|\| nfse.correct`). Sem ela, o corpo mostra só o histórico e os avisos. O botão de confirmar emissão do rodapé (linha 120) só é renderizado quando a chave do modo está presente |
| "Retomar processamento"/"Consultar resultado" (`NfseEmissionHistory`) | A chave do tipo da emissão: `emission.kind === 'SUBSTITUTION' ? nfse.correct : nfse.issue`. É a mesma escolha de `NfseIssuanceService.resume` (`nfse-issuance.service.ts:126`): pela D7, a conciliação da substituta é coberta por `sales.nfse_edit`, e a da emissão normal, por `sales.nfse_issue` |
| "Cancelar NFS-e" e "Consultar resultado do cancelamento" (`NfseDocumentActions`) | `nfse.cancel` |
| "Substituir NFS-e" | `nfse.correct` |

`NfseEmissionHistory` e `NfseDocumentActions` trocam a prop `canManage: boolean` por `nfse: NfsePermissions` e repassam o objeto. "Baixar XML autorizado" continua sem condição: é leitura, coberta por `sales.access`.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run frontend:typecheck`. Esperado: sem erros.
- `rg -n "canManage|'ADMIN'" frontend/src/features/fiscal/Nfse*.tsx`. Esperado: nenhuma ocorrência.
- `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 12.5: Financeiro: dar baixa, cancelar baixa e alterar datas (D17)

**Arquivos:**
- Alterar:
  - `frontend/src/features/finance/FinancePaymentModal.tsx`
  - `frontend/src/features/sales/SaleDetailPanel.tsx`
  - `frontend/e2e/module-permissions.spec.ts`

- [x] **Passo 1: escrever o teste que falha**

Acrescente os casos, com os mocks de `/finance/receivables` e `/finance/sales/:id` no formato de `api.financeDetail`: uma parcela pendente e uma baixa não estornada.
```ts
test('Financeiro: cada ação segue sua chave (critérios 29 e 30)', async ({ page }) => {
  // ['finance.access']: no modal da parcela, as datas aparecem só como texto (sem campos de data); sem "Registrar recebimento"; sem botão de estorno no histórico
  // ['finance.edit_dates']: os campos "Data de lançamento" e "Data de vencimento" e o botão de salvar aparecem
  // ['finance.receive']: "Registrar recebimento" aparece
  // ['finance.reverse']: o botão de estorno aparece no histórico
});
test('Portal: baixa e estorno no detalhe seguem as mesmas chaves', async ({ page }) => {
  // ['sales.access']: no detalhe da venda confirmada, sem "Registrar baixa" e sem "Corrigir recebimento"
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts -g "baixa|Financeiro"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Em `FinancePaymentModal.tsx`: `const access = usePermissions(companyId);`.

| Ponto | Mudança |
|---|---|
| Seção "Datas" | Com `access.can('finance.edit_dates')`, o formulário atual. Sem a chave, `<dl className="finance-detail__date-fields"><div><dt>Data de lançamento</dt><dd>{shortDate(sale.soldOn)}</dd></div><div><dt>Data de vencimento</dt><dd>{payment.dueOn ? shortDate(payment.dueOn) : '—'}</dd></div></dl>`, sem botões |
| Seção "Registrar baixa" | Exige também `access.can('finance.receive')` |
| Botão de estorno de cada baixa no histórico | Só com `access.can('finance.reverse')` |

Em `SaleDetailPanel.tsx`, com o `access` da Tarefa 12.2:
- "Registrar baixa" (linha 81) exige `access.can('finance.receive')`;
- o botão "Corrigir recebimento" (linha 85) exige `access.can('finance.reverse')`.

No Portal não há alteração de datas: lá, alterar a venda exige "Editar venda" (D17).

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run frontend:typecheck` e `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 12.6: CRM, Agenda e Propostas por permissão

**Arquivos:**
- Alterar:
  - `frontend/src/features/crm/CrmPage.tsx`
  - `frontend/src/features/crm/CrmOpportunityModal.tsx`
  - `frontend/src/features/crm/AgendaPage.tsx`
  - `frontend/src/features/crm/MeetingDialog.tsx`
  - `frontend/src/features/crm/ProposalsPage.tsx`
  - `frontend/src/features/crm/ProposalEditor.tsx`
  - `frontend/e2e/module-permissions.spec.ts`
- Criar: `frontend/src/features/crm/proposal-permissions.ts`

**Decisões desta tarefa**

- **Uma chave por ação.** As regras ficam assim:
  - `crm.create` cria lead;
  - `crm.edit` cobre editar, anotar, mudar etapa e status e vincular cliente;
  - `agenda.manage` cobre criar, remarcar, mudar estado e reabrir reunião;
  - `crm.assign` permite trocar o responsável;
  - `agenda.settings` e `proposals.settings` gravam as preferências;
  - `proposals.manage` cobre criar, editar, enviar, aceitar, recusar e duplicar;
  - `proposals.convert` permite "Criar pedido";
  - `proposals.change_price` libera preço e desconto;
  - `services.create` libera o "Novo serviço" rápido;
  - `customers.create` libera o "Novo cadastro" de cliente na proposta (Tarefa 7.x: o servidor exige a chave no ramo que cria o cliente).
- **Hoje não há interface de arquivar nem de configurar o CRM.** Por isso `crm.archive` não muda nada no frontend.
- **Preço da proposta.** Segue a mesma regra D6 do servidor, por **termos**: preço, tipo de desconto e valor digitado.
  - Cada linha guarda `reference: PriceTerms | null`, que é o item gravado (`fromDetail`) ou o catálogo com desconto zero (prefill, troca de serviço ou serviço criado na hora).
  - Sem `proposals.change_price` e com referência, os três campos ficam travados no valor da referência.
  - Sem referência (serviço sem preço de catálogo), a linha fica livre.
  - Sem a chave, numa linha com desconto em R$ e referência, mudar a quantidade recalcula `discountInput` pela mesma fórmula de `followReferenceDiscount` (12.3), porque `exceedsDiscount` compara por unidade. `PriceTerms` ganha `quantity` na referência carregada de `fromDetail`. (Consequência da lacuna de planejamento da revisão da parte A.)
- **Cliente novo sem `customers.create`.** O modo de cliente é derivado: `const customerMode = canCreateCustomer ? draft.customerMode : 'EXISTING'`. O rádio "Novo cadastro" fica `disabled`, e tanto o JSX quanto o `save` leem `customerMode`. Não há efeito nem estado duplicado.
- **Responsável da reunião.** Sem `crm.assign`, o `<select>` fica `disabled` (um `select` não aceita `readOnly`) e ganha `aria-describedby` com a explicação. Ele mantém o próprio usuário na criação (linha 29 atual) e o responsável atual na edição.
- **Links com parâmetros.** Tanto o atalho "Agendar reunião" do CRM (`/agenda?contactId=…`) quanto `/propostas?negociacao=…|cliente=…|novo=1` só abrem o formulário com a chave de criação. Os parâmetros são removidos da URL em qualquer caso. `?abrir=` continua abrindo a proposta, que é leitura.
- **Proposta a partir de cliente (lacuna de planejamento da revisão da parte B).** O editor envia `createOpportunity: true` (`ProposalEditor.tsx:119`), e o servidor exige `crm.create` nesse ramo (`proposals.service.ts:117`; Spec 4.5 e seção 7). A regra única fica em `features/crm/proposal-permissions.ts` (arquivo próprio porque `ProposalsPage` é carregada sob demanda e tem dois consumidores):
  ```ts
  import type { PermissionView } from '../permissions/usePermissions';
  /** Proposta a partir de cliente cria a negociação: o servidor exige `crm.create` além de `proposals.manage` (proposals.service.ts:117). */
  export const canProposeFromCustomer = (access: Pick<PermissionView, 'can'>) => access.can('proposals.manage') && access.can('crm.create');
  ```
  Ela é usada pelo "Criar proposta" de Clientes (12.7), pela aba "Clientes" do seletor e por `?cliente=`. Sem `crm.create`, a proposta continua pela aba "Negociações" e pelo "Criar proposta" da negociação, que enviam `opportunityId` e só exigem `proposals.manage`. O caminho do import de `PermissionView` segue o de `sale-permissions.ts`.

- [x] **Passo 1: escrever o teste que falha**

Em `module-permissions.spec.ts`, acrescente ao `route` do arquivo as rotas abaixo, seguindo os formatos de `api/client.ts`. Rotas que o cenário não usa devolvem `{ items: [], total: 0 }`.
- `/crm/opportunities`: uma negociação aberta, com `lead`, `contactId` e `title`.
- `/crm/opportunities/:id`: o detalhe dela.
- `/companies/current`: um perfil com `timezone: 'America/Sao_Paulo'`.
- `/crm/meetings`, `/crm/notifications`, `/crm/meeting-settings`.
- `/crm/meetings/responsibles`: `{ items: [{ id: 'user', name: 'Pedro' }, { id: 'u2', name: 'Bruno' }] }`.
- `/crm/proposals`.
- `/crm/proposals/p1`:
  - DRAFT, com um item `{ serviceId: 's1', unitPrice: '1500.00', discountType: 'AMOUNT', discountInput: '0.00' }`;
  - e `/crm/proposals/p2`, ACCEPTED.
- `/services`: um serviço `s1` com `suggestedUnitPrice: '1500.00'`.

Use os mocks de `e2e/proposals.spec.ts` como modelo dos corpos de proposta.
```ts
test('CRM: cada ação segue sua chave', async ({ page }) => {
  // ['crm.access']: sem "Novo lead"; ao abrir a negociação, sem "Editar", sem "Criar proposta", sem "Agendar reunião" e sem o campo "Nova nota"
  // ['crm.create']: "Novo lead" visível
  // ['crm.edit', 'agenda.manage', 'proposals.manage']: "Editar", "Nova nota", "Agendar reunião" e "Criar proposta" visíveis
});
test('Agenda: reunião, responsável e preferências por chave', async ({ page }) => {
  // ['agenda.access'] em /agenda?contactId=c1&opportunityId=o1&name=Maria&title=Implantação: nenhum diálogo abre; sem "Agendar reunião"; em "Preferências", o botão de salvar não aparece
  // ['agenda.manage'] na mesma URL: o diálogo abre; o combobox "Responsável" está desabilitado, com o valor 'user' e a descrição PERMISSION_DENIED_MESSAGE
  // ['agenda.manage', 'crm.assign']: o combobox "Responsável" está habilitado
  // ['agenda.settings']: em "Preferências", o botão de salvar aparece
});
test('Propostas: gerenciar, converter e preço por chave (critério 12)', async ({ page }) => {
  // ['proposals.access']: sem "Nova proposta" e sem o botão "Configurações das propostas"; /propostas?negociacao=o1 não abre o editor e a URL perde o parâmetro; /propostas?abrir=p1 abre sem "Editar" e sem "Registrar envio"
  // ['proposals.manage'] em ?abrir=p1 → "Editar": "Preço unitário" e "Valor desconto" têm o atributo readonly e aria-describedby="proposal-price-hint"; o combobox "Desconto" está desabilitado; sem "Novo serviço"; o rádio "Novo cadastro" está desabilitado
  // ['proposals.change_price']: "Preço unitário" sem readonly
  // ['proposals.manage', 'services.create', 'customers.create']: "Novo serviço" visível; "Novo cadastro" habilitado
  // ['proposals.manage'] em ?abrir=p2: sem "Criar pedido"; ['proposals.convert'] em ?abrir=p2: "Criar pedido" visível
  // ['proposals.settings']: o botão "Configurações das propostas" aparece
});
test('Propostas: criar a partir de cliente exige crm.create', async ({ page }) => {
  // ['proposals.manage'] em /propostas?cliente=cu1: o editor não abre e a URL fica sem ?cliente=; "Nova proposta" → seletor com "Negociações" e sem o botão "Clientes"
  // ['proposals.manage', 'crm.create'] em /propostas?cliente=cu1: o editor abre; "Salvar" envia createOpportunity: true e customerId 'cu1' (mock 201); o seletor mostra "Clientes"
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts -g "CRM|Agenda|Propostas"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Toda tela usa `const access = usePermissions(companyId);` (Etapa 10), importado de `../permissions/usePermissions`.

| Arquivo / ponto | Condição nova |
|---|---|
| `CrmPage`: "Novo lead" (`setCreating(true)`) | `access.can('crm.create')` |
| `CrmOpportunityModal`: "Criar proposta" (rodapé, linha 85) | `access.can('proposals.manage')` |
| `CrmOpportunityModal`: "Agendar reunião" | `access.can('agenda.manage')` |
| `CrmOpportunityModal`: "Editar" e o formulário `crm-note-composer` (linha 80) | `access.can('crm.edit')` |
| `AgendaPage`: "Agendar reunião" | `access.can('agenda.manage')` |
| `AgendaPage`, linha 37 | `useEffect(() => { if (preset && access.can('agenda.manage')) setDialog('CREATE'); }, [preset, access])`. `access` é estável enquanto `['companies']` não muda |
| `AgendaPage`, linha 63: `canEdit={['OWNER', 'ADMIN', 'MANAGER'].includes(…)}` | `canEdit={access.can('agenda.settings')}`. "Preferências" continua visível para consulta |
| `MeetingDialog`, linha 113 | `const access = usePermissions(companyId); const manage = access.can('agenda.manage'), assign = access.can('crm.assign');` e `const canEdit = manage && (!meetingId \|\| selected?.status === 'SCHEDULED');` |
| `MeetingDialog`: bloco `agenda-status-actions` e botão `agenda-reopen` | Só com `manage`. O texto do desfecho continua visível |
| `MeetingDialog`: `<select>` "Responsável" | `disabled={!canEdit \|\| !assign}` e `aria-describedby={canEdit && !assign ? 'agenda-assignee-hint' : undefined}`. Logo após o `</label>`: `{canEdit && !assign && <small id="agenda-assignee-hint" className="field-hint">{PERMISSION_DENIED_MESSAGE}</small>}` |
| `ProposalsPage`, linha 56 (`manager`) | Remover. A linha 55 (`company`) sai se ficar sem uso |
| `ProposalsPage`: engrenagem "Configurações das propostas" | `access.can('proposals.settings')` |
| `ProposalsPage`: "Nova proposta" | `access.can('proposals.manage')` |
| `ProposalsPage`: efeito das linhas 33–39 | `const allowed = proposalId ? true : opportunityId ? access.can('proposals.manage') : canProposeFromCustomer(access);` e `if (allowed) setSource(...)`. A ordem continua `abrir` > `negociacao` > `cliente`. A remoção dos parâmetros continua incondicional. Acrescente `access` às dependências |
| `ProposalsPage`: aba "Clientes" do seletor | Só é renderizada com `canProposeFromCustomer(access)`. `originTab` já começa em `'OPPORTUNITY'`, então a aba "Negociações" fica sozinha, sem estado novo |
| `ProposalsPage`: efeito das linhas 40–44 | `if (!source && access.can('proposals.manage')) setChooser(true);` |

Em `ProposalEditor.tsx`:

1. **Tipos e funções de módulo:**
   ```ts
   /** Termos de preço de uma linha, comparados como digitados pelo servidor (D6). */
   type PriceTerms = { unitPrice: string; discountType: 'AMOUNT' | 'PERCENT'; discountInput: string };
   type Row = PriceTerms & { key: string; serviceId: string; quantity: string; description: string; reference: PriceTerms | null };
   const catalogTerms = (price: string | null | undefined): PriceTerms | null =>
     price ? { unitPrice: pt(price), discountType: 'AMOUNT', discountInput: '0,00' } : null;
   /** Sem a chave e com referência, preço e desconto ficam na referência; sem referência, a linha é livre (D6). */
   const priceLocked = (row: Pick<Row, 'reference'>, canChangePrice: boolean) => !canChangePrice && row.reference !== null;
   /** Escolher serviço: a referência passa a ser o catálogo; sem a chave, o desconto volta a zero. */
   const withService = (service: Pick<Service, 'suggestedUnitPrice' | 'description'> | undefined, serviceId: string, canChangePrice: boolean): Partial<Row> => {
     const reference = catalogTerms(service?.suggestedUnitPrice);
     return { serviceId, unitPrice: pt(service?.suggestedUnitPrice), description: service?.description ?? '', reference,
       ...(reference && !canChangePrice ? { discountType: 'AMOUNT' as const, discountInput: '0,00' } : {}) };
   };
   ```
   - `pt` é declarada antes de `catalogTerms`: mova a linha 14 para cima, se for preciso.
   - `emptyRow` ganha `reference: null`.
   - Em `fromPrefill`, cada item ganha `reference: catalogTerms(item.unitPrice)`. O servidor sugere o preço do catálogo com desconto zero (`proposal-read.service.ts:68`).
   - Em `fromDetail`: `reference: { unitPrice: pt(item.unitPrice), discountType: item.discountType, discountInput: pt(item.discountInput) }`.
   - Confirme que `payloadRows` monta os campos um a um, sem espalhar `item`. `reference` não vai ao servidor.
2. **Permissões:**
   ```ts
   const access = usePermissions(companyId);
   const canManage = access.can('proposals.manage');
   const canChangePrice = access.can('proposals.change_price');
   const canCreateCustomer = access.can('customers.create');
   const customerMode = canCreateCustomer ? draft?.customerMode : 'EXISTING';
   ```
3. **Pontos:**

| Ponto | Mudança |
|---|---|
| `<select>` de serviço (linha 128) | `updateRow(item.key, withService(selected, event.target.value, canChangePrice))` |
| `onCreated` do `QuickServiceModal` (linha 138) | A linha vazia recebe `withService(service, service.id, canChangePrice)` |
| "Preço unitário" e "Valor desconto" | `readOnly={!editing \|\| priceLocked(item, canChangePrice)}`; com trava, `aria-describedby="proposal-price-hint"` |
| `<select>` "Desconto" | `disabled={!editing \|\| priceLocked(item, canChangePrice)}`, com a mesma descrição |
| Dica, uma vez, antes de `proposal-items` | `{editing && !canChangePrice && <small id="proposal-price-hint" className="field-hint">{PERMISSION_DENIED_MESSAGE}</small>}` |
| "Novo serviço" (`proposal-inline-new`) | `access.can('services.create')` |
| Rádio "Novo cadastro" | `disabled={!canCreateCustomer}`. Os dois `checked` e o ramo `draft.customerMode === 'NEW' ? …` passam a ler `customerMode`, e o `save` também. Sem a chave, mostre sob os rádios: `<small className="field-hint">{PERMISSION_DENIED_MESSAGE}</small>` |
| Rodapé: "Editar" e "Registrar envio" (DRAFT); "Registrar recusa" e "Registrar aceite" (SENT); o botão que abre o painel `DUPLICATE` | Exigem também `canManage` |
| "Criar pedido" (ACCEPTED) | `access.can('proposals.convert')` |
| PDF e "Histórico" | Sem mudança (leitura, `proposals.access`) |

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run frontend:typecheck`. Esperado: sem erros.
- `rg -n "PROPRIETARIO|manager|'MANAGER'" frontend/src/features/crm`. Esperado: nenhuma ocorrência.
- `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts e2e/proposals.spec.ts`. Esperado: PASS. `proposals.spec.ts` usa o titular (Etapa 10).

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 12.7: Clientes e Serviços por permissão

**Arquivos:**
- Alterar:
  - `frontend/src/features/customers/CustomersPage.tsx`
  - `frontend/src/features/services/ServicesPage.tsx`
  - `frontend/src/features/services/ServiceForm.tsx`
  - `frontend/e2e/module-permissions.spec.ts`

- [x] **Passo 1: escrever o teste que falha**

Mocks:
- `/customers`: um cliente ACTIVE.
- `/services`: um serviço ACTIVE com `suggestedUnitPrice: '100.00'`.
- `/services/:id/municipal-tax-codes`: `{ items: [] }`, no formato de `api.municipalTaxCodes`.
```ts
test('Clientes: cada ação segue sua chave', async ({ page }) => {
  // ['customers.access']: sem o botão "Novo cliente"; na linha, sem "Editar", "Inativar" e "Criar proposta"
  // ['customers.edit']: "Editar" visível; "Inativar" ausente
  // ['customers.deactivate']: "Inativar" visível
  // ['proposals.manage']: sem "Criar proposta" (o servidor exige crm.create para criar a negociação)
  // ['proposals.manage', 'crm.create']: "Criar proposta" visível
});
test('Serviços: preço do catálogo só com services.edit_price', async ({ page }) => {
  // ['services.access']: sem "Novo serviço", "Editar" e "Inativar"
  // ['services.edit']: em "Editar", "Valor unitário sugerido" tem readonly e o texto PERMISSION_DENIED_MESSAGE
  // ['services.edit_price']: o campo é editável
  // ['services.create']: "Novo serviço" abre o formulário com "Valor unitário sugerido" editável
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts -g "Clientes|Serviços"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Nas duas páginas: `const access = usePermissions(companyId);`. As ações da linha descem como um objeto, calculado uma vez e usado na tabela e na lista móvel. As listas recebem esse objeto por prop, com o nome `can`.
```ts
// CustomersPage.tsx
type CustomerActions = Readonly<{ edit: boolean; deactivate: boolean; proposal: boolean }>;
const can: CustomerActions = { edit: access.can('customers.edit'), deactivate: access.can('customers.deactivate'), proposal: canProposeFromCustomer(access) }; // import { canProposeFromCustomer } from '../crm/proposal-permissions';
// ServicesPage.tsx
type ServiceActions = Readonly<{ edit: boolean; deactivate: boolean }>;
const can: ServiceActions = { edit: access.can('services.edit'), deactivate: access.can('services.deactivate') };
```

| Ponto | Condição |
|---|---|
| "Novo" (`aria-label="Novo cliente"` / `"Novo serviço"`) | `access.can('customers.create')` / `access.can('services.create')` |
| "Editar" (tabela e `Mobile*List`, linhas 28/30) e todo ponto que chama `openEdit` | `can.edit` |
| "Inativar"/"Reativar" (tabela e lista móvel) | `can.deactivate`. O diálogo de confirmação só abre por esses botões |
| "Criar proposta" (clientes) | `can.proposal && customer.status === 'ACTIVE'` |
| `<ServiceForm …>` em `ServicesPage` | Nova prop `canEditPrice={access.can('services.edit_price')}` |

Em `ServiceForm.tsx`, a prop `canEditPrice: boolean` entra na assinatura, e `const priceLocked = !!service && !canEditPrice;` vai no corpo. O campo da linha 161 fica assim:
```tsx
<Field label="Valor unitário sugerido" error={errors.suggestedUnitPrice?.message} hint={priceLocked ? PERMISSION_DENIED_MESSAGE : 'Valor de referência. O total da NFS-e será definido na prestação.'}><input placeholder="0,00" inputMode="decimal" readOnly={priceLocked} aria-invalid={!!errors.suggestedUnitPrice} {...form.register('suggestedUnitPrice')} /></Field>
```
- A dica fica dentro do `<label>` (componente `Field`) e é lida com o campo.
- O valor inalterado é reenviado, e o servidor só exige a chave quando o preço muda (Tarefa 4.x).
- Na criação (`service` ausente), o preço inicial é livre com `services.create`.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run frontend:typecheck` e `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 12.8: Fiscal e Empresa por permissão

**Arquivos:**
- Alterar:
  - `frontend/src/features/fiscal/FiscalPage.tsx`
  - `frontend/src/features/companies/CompanyPage.tsx`
  - `frontend/e2e/module-permissions.spec.ts`

**Decisões desta tarefa**

- **Fiscal.** A tela inteira já é protegida por `fiscal-series`/`fiscal-tax` (Etapa 10), então `canManage` passa a ser a chave do modo.
  - Os links das abas só aparecem para a tela que o usuário pode abrir (`canOpenScreen`), para não levar a `/sem-acesso`.
  - **Lacuna do catálogo aprovado:** `fiscal.tax` não depende de `services.access`, mas o formulário lista serviços (`GET /services` exige `services.access`, Tarefa 2.x).
    - Sem essa chave, a lista não é pedida, o que evita o 403 e o refetch de `['companies']`.
    - Regras novas ficam restritas ao escopo "Todos os serviços da empresa".
    - Na revisão de uma regra por serviço, o `<select>` mostra só o serviço da própria regra.
- **Empresa.**
  - A permissão vem da empresa do registro: `usePermissions(editingId)`. Editar exige `company.edit`; o certificado exige `company.certificate`.
  - Criar empresa (`POST /companies`) usa a conta do próprio usuário. O botão "Novo" aparece no onboarding (nenhuma empresa) ou quando o usuário é titular de alguma conta (`accountOwner`). Para um membro puro, o servidor recusaria.
  - O rótulo da lista usa `companyRoleOf(item)` (`utils/format.ts`). `CompanyPage` não cita `roleLabel`, porque fica fora da lista de apresentação do fitness 5.

- [x] **Passo 1: escrever o teste que falha**

Mocks:
- `/companies/current`, no formato `CompanyProfile`;
- `/fiscal/certificate`: `null`;
- `/fiscal/series`: `[]`;
- `/fiscal/tax-profiles`: `[]`;
- `/fiscal/nfse/readiness`, no formato de `NfseReadinessCard`.

Conte as chamadas a `/services`.
```ts
test('Fiscal: séries e tributação por chave', async ({ page }) => {
  // ['fiscal.series'] em /fiscal/series: "Nova série" visível; sem o link "Controle de tributação"
  // ['fiscal.tax'] em /fiscal/tributacao: "Nova regra tributária" visível; sem o link "Séries e numeração"; as opções "Um serviço" e "Um serviço em um município" desabilitadas; nenhuma chamada a /services
  // ['fiscal.tax', 'services.access']: as opções habilitadas
});
test('Empresa: dados, certificado e nova empresa por chave', async ({ page }) => {
  // memberCompany(..., ['company.access']) em /empresa: sem "Novo"; ao abrir a empresa, campos desabilitados, o texto PERMISSION_DENIED_MESSAGE e sem o campo "Arquivo A1 (.pfx ou .p12)"; o rótulo da linha é "Colaborador"
  // ['company.certificate']: o campo "Arquivo A1 (.pfx ou .p12)" aparece; os campos de dados continuam desabilitados
  // ['company.edit']: os campos habilitados; sem o campo do certificado
  // ownerCompany(...): "Novo" visível
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts -g "Fiscal|Empresa"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Em `FiscalPage.tsx`:
```ts
import { canOpenScreen } from '@gestaonf/permissions';
const access = usePermissions(companyId);
const canManage = access.can(mode === 'series' ? 'fiscal.series' : 'fiscal.tax');
const canListServices = access.can('services.access');
```

| Ponto | Mudança |
|---|---|
| Linhas 43–44 | Remover `company` (se ficar sem uso) e a regra por papel |
| Abas (linha 108) | Cada `<Link>` só aparece com `canOpenScreen(access.viewer, 'fiscal-series')` ou `'fiscal-tax'`, respectivamente |
| Query `services` (linha 50) | `enabled: !!companyId && mode === 'tax' && canListServices` |
| `<option value="SERVICE">` e `<option value="SERVICE_MUNICIPALITY">` | `disabled={!canListServices}`. Sem a chave, após o `<select>` de escopo: `<small className="field-hint">{PERMISSION_DENIED_MESSAGE}</small>` |
| `<select>` de serviço (linha 153) | Sem `canListServices`: `disabled` e só `<option value={serviceId}>Serviço desta regra</option>` (o escopo por serviço só é possível numa revisão, que já traz o `serviceId`) |
| Linhas 113, 114, 128, 149, 169 | Continuam com `canManage` |

Em `CompanyPage.tsx`:
```ts
import { companyRoleOf } from '../../utils/format';
const access = usePermissions(editingId);
const editable = modal?.mode === 'create' || access.can('company.edit');
const canCertificate = modal?.mode === 'edit' && access.can('company.certificate');
const canCreate = companies.isSuccess && (companies.data.length === 0 || companies.data.some((item) => item.accountOwner));
```

| Ponto | Mudança |
|---|---|
| Linha 100 (`summary`) | Na edição, atualize em `['companies']` só `name` e `logoId` do item, e então `invalidateQueries(['companies'])`. Não espalhe o resultado, porque `roleLabel` não pode aparecer neste arquivo (fitness 5) |
| Linha 142 | Substituída por `editable` acima |
| Botão "Novo" da barra (linha 171) | Só com `canCreate`. O cartão de onboarding (linha 176) continua |
| Linha 181 | `<span className="company-list__role">{companyRoleOf(item)}</span>` |
| Linha 199 | `{PERMISSION_DENIED_MESSAGE}` |
| Linha 243 (`{editable && <>` do certificado) | `{canCertificate && <>` |

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run frontend:typecheck`.
- `rg -n "\.role\b|'ADMIN'" frontend/src/features/fiscal frontend/src/features/companies`. Esperado: só o `role` da desestruturação da linha 100.
- `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts e2e/company-logo.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 12.9: Relatórios: tipos, filtros e exportação por chave

**Arquivos:**
- Alterar:
  - `frontend/src/features/reports/report-definitions.ts`
  - `frontend/src/features/reports/ReportsPage.tsx`
  - `frontend/e2e/module-permissions.spec.ts`

**Decisões desta tarefa**

- **Regras vindas do pacote.** Os tipos, os filtros e a exportação vêm do pacote (`REPORT_PERMISSIONS`, `reportExportPermission` e `REPORT_OPTION_PERMISSION`, este último movido para o pacote pelo adendo abaixo). O backend e o frontend leem a mesma tabela.
- **Filtros e listas nos relatórios.** Os filtros cujo `options` o usuário não pode consultar não são renderizados, o que evita o 403.
  - `report-definitions.ts` ganha `visibleReports` e `exportableReports`, usadas por esta página e pelo suporte (Tarefa 12.10).
- **Relatório sem permissão.** Um relatório sem a permissão do módulo aparece como "Relatório não encontrado", no mesmo ramo do slug desconhecido. A decisão só é tomada com `['companies']` carregado.

- [x] **Passo 1: escrever o teste que falha**

Mocks:
- `/reports/:type`: `{ items: [], nextCursor: null }`, no formato de `api.report`;
- `/reports/options`.

Conte as chamadas a `/reports/options`.
```ts
test('Relatórios: tipos, filtros e exportação por chave (critério 31)', async ({ page }) => {
  // ['reports.access', 'sales.access']: na grade só "Serviços fechados"; /relatorios/clientes mostra "Relatório não encontrado"; em /relatorios/servicos-fechados, sem "Exportar PDF", sem o filtro "Cliente", "Serviço" e "Lançado por", e nenhuma chamada a /reports/options
  // ['reports.export', 'sales.access', 'customers.access']: "Exportar PDF" visível e o filtro "Cliente" presente
  // ['customers.access', 'reports.access'] em /relatorios/clientes: sem "Exportar CSV" e sem "Exportar PDF"; com ['customers.export']: os dois visíveis
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts -g "Relatórios"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Em `report-definitions.ts`:
```ts
import { REPORT_PERMISSIONS, reportExportPermission, type PermissionKey } from '@gestaonf/permissions';
type Can = (key: PermissionKey) => boolean;
/** Relatórios que o usuário pode ver: módulo de origem (Spec 4.8). */
export const visibleReports = (can: Can) => reports.filter((r) => can(REPORT_PERMISSIONS[r.type]));
/** Relatórios que o usuário pode exportar: módulo de origem + exportação do tipo (D18). */
export const exportableReports = (can: Can) => visibleReports(can).filter((r) => can(reportExportPermission(r.type)));
```

Em `ReportsPage.tsx`:

| Ponto | Mudança |
|---|---|
| `ReportsPage` | `const access = usePermissions(companyId); const visible = visibleReports(access.can);` |
| Linha 21 (`definition`) | `const definition = visible.find((r) => r.slug === slug);`. Enquanto `companies.isPending`, o detalhe mostra o mesmo estado de carregamento da página, e não "Relatório não encontrado" |
| Grade (linha 25) | `visible.map(...)`. Com a lista vazia: `<p className="reports-state">Nenhum relatório disponível para o seu usuário.</p>` |
| `ReportDetail` | `const access = usePermissions(companyId); const canExport = access.can(reportExportPermission(d.type));` |
| "Exportar PDF" e "Exportar CSV" | Só com `canExport`. O CSV continua só com `d.catalog` |
| Cada `<OptionFilter field=…>` | Só com `access.can(REPORT_OPTION_PERMISSION[field])`, importado de `@gestaonf/permissions` |

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run frontend:typecheck`, `npm run permissions:test` e `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 12.10: Painel de ajuda sem `support.assistant` (critério 33)

**Arquivos:**
- Alterar:
  - `frontend/src/features/support/SupportPanel.tsx`
  - `frontend/src/features/support/SupportHelp.tsx`
  - `frontend/src/features/support/QuickActions.tsx`
  - `frontend/src/features/support/ReportPdfForm.tsx`
  - `frontend/e2e/module-permissions.spec.ts`

**Decisões desta tarefa**

- **Sem a chave, nada de conversa.** Sem `support.assistant`, a conversa não é pedida (`GET /support/conversation` daria 403, Tarefa 8.x), e o painel mostra só os tópicos e os artigos. A visão efetiva é **derivada**: `chat` e `report` viram `topics`. Não há efeito nem estado extra.
- **TanStack v5.** Uma query desabilitada fica com `isPending` verdadeiro para sempre. Por isso o efeito de foco passa a usar `loading = assistant && conversation.isPending`.
- **PDF pelo suporte.** O atalho só oferece os tipos de `exportableReports` e só aparece quando há algum. É a mesma regra da Tarefa 12.9.

- [x] **Passo 1: escrever o teste que falha**

Mocks:
- `/support/help`: `[{ id: 'permissoes-e-acesso', titulo: 'Permissões e acesso…' }]`;
- `/support/help/permissoes-e-acesso`;
- `/support/conversation`: `{ aiEnabled: true, conversation: null }`.

Conte as chamadas a `/support/conversation`.
```ts
test('Ajuda sem assistente: só tópicos (critério 33)', async ({ page }) => {
  // memberCompany(..., ['customers.access']): clicar em "Abrir ajuda" mostra a lista de tópicos, sem "Voltar", sem a caixa "Mensagem para o assistente" e sem "Nova conversa"; abrir o tópico e voltar retorna à lista; nenhuma chamada a /support/conversation
  // ['support.assistant', 'sales.access']: a caixa de mensagem aparece; sem o atalho "Gerar relatório em PDF"
  // ['support.assistant', 'reports.export', 'sales.access']: o atalho aparece e o seletor de tipo só tem "Serviços fechados"
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts -g "Ajuda"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Em `SupportPanel.tsx`:
```ts
const access = usePermissions(companyId);
const assistant = access.can('support.assistant');
const canReport = exportableReports(access.can).length > 0;
const conversation = useQuery({ queryKey: key, queryFn: () => api.supportConversation(companyId), enabled: assistant });
const shown: View = !assistant && (view === 'chat' || view === 'report') ? 'topics' : view;
const loading = assistant && conversation.isPending;
```

| Ponto | Mudança |
|---|---|
| Corpo (linhas 79–81) | Ramifica por `shown` no lugar de `view` |
| `HelpTopics` | `onBack={assistant ? () => setView('chat') : undefined}` |
| Efeito de foco (linhas 42–47) e `empty` | `loading` no lugar de `conversation.isPending`, nas condições e nas dependências |
| Subtítulo (linha 72) | `{!assistant ? 'Tópicos de ajuda' : aiEnabled ? 'Assistente de suporte' : 'Atalhos de ajuda'}` |
| "Nova conversa" | Só com `assistant` |
| `shortcuts` | Passa `canReport` a `QuickActions` |

- Em `SupportHelp.tsx`, `HelpTopics` passa a ter `onBack?: () => void`, e o botão "Voltar" só é renderizado com `onBack`.
- Em `QuickActions.tsx`, `Props` ganha `canReport: boolean`, e o item "Gerar relatório em PDF" entra com `...(canReport ? [{ … }] : [])`.
- Em `ReportPdfForm.tsx`:
  ```ts
  const allowed = exportableReports(usePermissions(companyId).can);
  const [type, setType] = useState<ReportType>(() => allowed[0]?.type ?? 'closed-services');
  ```
  - As `<option>` da linha 34 vêm de `allowed`.
  - O formulário só é alcançável com `canReport`, então `allowed` não fica vazio.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run frontend:typecheck` e `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 12.11: Troca de empresa sem consultas da tela que sai (e Nero)

**Arquivos:**
- Alterar: `frontend/src/components/WorkspaceLayout.tsx`, `frontend/src/features/nilo/NiloPage.tsx` (desfazer o `allowed`), `frontend/e2e/module-permissions.spec.ts`

**Decisão (lacuna de planejamento do fechamento da Etapa 12):** a troca pelo seletor decide a tela no próprio evento (Spec 7.4 e 8.4).
- Cada página é dona do seu `companyId`, e o `<Navigate>` do layout só age depois de ela já ter trocado de empresa. Nesse momento, as queries com `enabled: !!companyId` já saíram com a empresa sem acesso: medido em Financeiro, Fiscal, CRM, Agenda, Propostas e Nero.
- O layout intercepta a troca e, quando a tela não abre na empresa escolhida, não a entrega à página. A página sai ainda com A, e a de destino nasce com B lida de `sessionStorage`.
- `NiloPage.tsx` não muda. Remova o `allowed` e os `&& allowed` das três queries.
- Descartadas: hook por tela no `enabled` (dezenas de queries, e uma tela nova pode esquecer) e guarda acima da página (exigiria subir a empresa ativa de 14 páginas para um provider; recomendação separada).
- A visão combinada (`scope.selectMany`) não troca a empresa ativa e continua filtrada por `canInAll`; ao sair por troca de empresa única, `scope?.clear()` evita visão múltipla órfã.

Em `WorkspaceLayout.tsx`, com `useNavigate` no import de `react-router`:
```ts
const navigate = useNavigate();
/** Troca pelo seletor: se a tela atual não abre na empresa escolhida, grava a escolha e navega no mesmo evento, sem entregar a troca à página. Assim nenhuma consulta da tela que sai usa o X-Company-Id sem acesso (Spec 7.4). */
function changeCompany(id: string) {
  const target = permissionView(companies, id).viewer;
  if (!onboarding && section && !canOpenScreen(target, section)) {
    sessionStorage.setItem('gestaonf.companyId', id);
    scope?.clear();
    navigate(landingPath(target), { replace: true });
    return;
  }
  onCompanyChange(id);
}
```
O `CompanyPicker` (linha 203) recebe `onCompanyChange={changeCompany}`. O `<Navigate>` continua como rede para revogação.

- [x] **Passo 1: escrever o teste**
```ts
for (const [path, keys, prefixes] of [
  ['/financeiro', ['finance.access'], ['/finance']],
  ['/fiscal/series', ['fiscal.series'], ['/fiscal']],
  ['/crm', ['crm.access'], ['/crm']],
  ['/agenda', ['agenda.access'], ['/crm']],
  ['/propostas', ['proposals.access'], ['/crm/proposals']],
  ['/nero', ['nero.use'], ['/whatsapp']],
] as const) {
  test(`troca para empresa sem a chave sai de ${path} sem consultar com ela`, async ({ page }) => {
    // /companies → [memberCompany(a, 'A', acc, [...closure(keys), 'customers.access']), memberCompany(b, 'B', acc, ['customers.access'])]
    // page.on('request'): registra o pathname de toda requisição com x-company-id === b
    // abrir path com A; trocar para B no seletor
    // → URL de landingPath (Clientes); sessionStorage 'gestaonf.companyId' === b; houve GET /customers com B
    // → nenhuma requisição com B cujo pathname comece com um dos prefixes
  });
}
```
Ajuste os prefixos às rotas exatas de `api/client.ts`, incluindo as de notificações da Agenda medidas pelo Revisor. Este teste substitui o antigo "Nero: a troca para empresa sem nero.use sai da tela".

- [x] **Passo 2: rodar**

Rodar `npm run test:e2e -w frontend -- e2e/module-permissions.spec.ts -g "troca para empresa"`. Esperado: PASS nas seis telas.

- [x] **Passo 3: verificar e deixar no working tree.**

### Tarefa 12.12: Fechamento do frontend: fim do `role` legado

**Arquivos:**
- Alterar:
  - `frontend/src/api/client.ts`
  - `frontend/src/features/companies/CompanyPage.tsx`
  - `frontend/src/components/CompanyPicker.tsx`
  - `frontend/e2e/companies.ts`
  - `frontend/e2e/permissions-editor.spec.ts`
  - `frontend/e2e/users.spec.ts`

- [x] **Passo 1: remover o campo**

| Arquivo | Mudança |
|---|---|
| `api/client.ts` (tipo `Company`) | Remover o comentário de legado e `role: string`. O backend continua enviando o campo até a contração (Spec 6.4), e o frontend o ignora |
| `CompanyPage.tsx` | Nada a tirar: o `summary` foi substituído na 12.8 |
| `api/client.ts` (tipo `ManagedMember`, `companies[]`) e os mocks de `permissions-editor.spec.ts`/`users.spec.ts` | Remover `role: string` do tipo e `role: 'COLLABORATOR'` dos mocks. O backend envia o campo até a contração (Spec 6.4); o frontend o ignora |
| `CompanyPicker.tsx`, linha 86 | `<small>{companyRoleLabel(item.roleLabel)}</small>` |
| `e2e/companies.ts` | Tirar `role` de `ownerCompany` e `memberCompany` |

- [x] **Passo 2: rodar as buscas de fechamento**

- `rg -n "\.role\b" frontend/src`. Esperado: só `features/support/SupportPanel.tsx` (linhas 92 e 114, `message.role`, papel de chat).
- `rg -n "'OWNER'|'ADMIN'|'MANAGER'|PROPRIETARIO" frontend/src`. Esperado:
  - `api/client.ts` (`status: 'OWNER'` do `ManagedMember`, que é situação, não papel);
  - os rótulos em `utils/format.ts`;
  - as opções de classificação em `features/users/`.

  Nenhuma decisão de acesso.
- `rg -n "role: '" frontend/e2e`. Esperado: nenhuma ocorrência.

- [x] **Passo 3: suíte completa**

Rodar:
- `npm run typecheck`
- `npm run permissions:test`
- `npm run backend:test`
- `npm run frontend:build`
- `npm run test:e2e -w frontend`

Esperado: tudo PASS.

- [x] **Passo 4: nota para o Revisor (revisão integrada das Etapas 10–12)**

Conferir:
- Toda decisão de botão ou campo vem de `usePermissions(<empresa do registro>)`, e nenhum componente compara papel.
- Não sobra nenhuma query disparada sem a chave, inclusive na troca de empresa (Tarefa 12.11). Em particular:
  - `services` no Fiscal;
  - `/reports/options`;
  - `/support/conversation`;
  - prévia de NFS-e.

  Os 403 desnecessários fariam refetch de `['companies']`.
- Campos travados usam `readOnly` com `aria-describedby`. Um `<select>` usa `disabled` com a mesma descrição.
- Não há estado derivado guardado: `customerMode`, a visão do suporte e `canEdit` da reunião.
- Fazer a medição do React Profiler da Etapa 10: o menu não re-renderiza em laço ao trocar de empresa.
- Os e2e terminam com `expect(errors).toEqual([])`.

- [x] **Passo 5: verificar e deixar no working tree.**

## Etapa 13 — Ajuda

**Cobre:** Spec D16.
**Critérios:** 27 e 28.

**Bases aplicadas:** universal e backend (conteúdo versionado e validado pelo parser existente).

**Decisões desta etapa**

- **Nenhum código novo.** `help-catalog.ts` já valida o frontmatter, o id, o título e `rota in destinations`. `rota:` vazio vira `null` (`meta.get('rota') || null`), e o título com ":" é lido inteiro, porque o parser corta só no primeiro ":".
- **Todos os artigos continuam visíveis a todos.** Onde o texto dizia "só proprietário e administrador", passa a dizer qual permissão libera a ação, com o rótulo exato do catálogo.
  - A **classificação** (Proprietário, Administrador, Gerente, Colaborador) continua existindo como rótulo. O teste proíbe só o papel como **condição** de acesso.
  - "Administrador do sistema" (`nero-whatsapp`) sai também, para não confundir com o rótulo.
- **O caminho do menu muda.** A Empresa passou para **Cadastros › Empresa** (Tarefa 10.3), e o artigo `empresa` acompanha.

### Tarefa 13.1: Artigo `permissoes-e-acesso` e revisão dos onze artigos

**Arquivos:**
- Criar:
  - `backend/src/support/help/permissoes-e-acesso.md`
  - `backend/tests/help-articles.test.ts`
- Alterar: `backend/src/support/help/` `agenda.md`, `cancelar-substituir-nfse.md`, `certificado-digital.md`, `crm.md`, `emitir-nfse.md`, `empresa.md`, `nero-whatsapp.md`, `relatorios.md`, `series-nfse.md`, `tributacao.md`, `usuarios.md`

- [x] **Passo 1: escrever o teste que falha**

`backend/tests/help-articles.test.ts` (sem banco):
```ts
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SupportHelpCatalog } from '../src/support/help-catalog.js';

const dir = fileURLToPath(new URL('../src/support/help/', import.meta.url));
/** Papel usado como condição de acesso (D16). A classificação como rótulo continua permitida. */
const ROLE_AS_CONDITION = [
  /propriet[áa]rio\s+(?:e|ou)\s+(?:um\s+|o\s+)?administrador/i,
  /(?:s[óo]|apenas)\s+(?:o\s+)?propriet[áa]rio/i,
  /n[ãa]o\s+[ée]\s+propriet[áa]rio/i,
  /papel com mais permiss[ãa]o/i,
  /administrador do sistema/i,
];

describe('ajuda sobre permissões (D16, critérios 27 e 28)', () => {
  it('o catálogo carrega permissoes-e-acesso, sem rota, com as seis seções', () => {
    const article = SupportHelpCatalog.load().get('permissoes-e-acesso');
    expect(article).toMatchObject({ titulo: 'Permissões e acesso: por que não vejo uma área ou um botão', rota: null });
    expect(article!.palavrasChave).toEqual(expect.arrayContaining(['permissão', 'sem acesso', 'responsável', 'titular', 'editar venda']));
    for (const heading of ['## O que é', '## Acesso novo', '## Várias empresas', '## Venda confirmada', '## Como pedir acesso', '## Para o titular']) {
      expect(article!.conteudo).toContain(heading);
    }
  });
  it('nenhum artigo usa papel como condição de acesso', () => {
    const offenders = readdirSync(dir).filter((file) => file.endsWith('.md')).flatMap((file) => {
      const text = readFileSync(join(dir, file), 'utf8');
      return ROLE_AS_CONDITION.filter((pattern) => pattern.test(text)).map((pattern) => `${file}: ${pattern}`);
    });
    expect(offenders).toEqual([]);
  });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/help-articles.test.ts`. Esperado: FAIL, com `article` indefinido e dez arquivos na lista de infratores.

- [x] **Passo 3: criar o artigo**

`backend/src/support/help/permissoes-e-acesso.md`:
```markdown
---
id: permissoes-e-acesso
titulo: Permissões e acesso: por que não vejo uma área ou um botão
rota:
palavras-chave: [permissão, permissões, acesso, sem acesso, não aparece, não consigo, bloqueado, liberar, responsável, titular, editar venda]
---
## O que é
No GestãoNF, cada pessoa da equipe vê e usa só o que o responsável pela conta liberou para ela. Essas liberações são as **permissões**. Uma área sem permissão não aparece no menu, e um botão sem permissão não aparece na tela.

A classificação que aparece ao lado do seu nome (Proprietário, Administrador, Gerente ou Colaborador) é só um rótulo. Ela não libera nem bloqueia nada.

## Acesso novo
Ao aceitar um convite, o acesso pode começar sem nenhuma permissão. Nesse caso, o menu mostra apenas **Meu perfil** e **Sair**, e a tela avisa que seu usuário ainda não tem acesso às áreas do sistema. Não é um erro: o responsável pela conta ainda precisa liberar as permissões.

## Várias empresas
Nas empresas de uma mesma conta, suas permissões são as mesmas. Se você também trabalha para outra conta, com outro titular, lá as permissões são definidas por ele e podem ser diferentes.

Ao trocar de empresa no seletor do alto, o menu e os botões se ajustam à empresa escolhida. Se a tela aberta não estiver liberada na nova empresa, o sistema leva você para uma área que esteja.

## Venda confirmada
**Criar vendas** permite montar e alterar rascunhos. Depois de confirmada, a venda só pode ser alterada por quem tem a permissão **Editar venda**. Mesmo com ela, a edição pode ficar travada quando a venda tem NFS-e; a tela mostra o motivo.

Sem a permissão **Alterar preço e desconto na venda**, o preço e o desconto seguem o cadastro do serviço.

## Como pedir acesso
Fale com o responsável pela conta, a pessoa que enviou o seu convite. Diga qual área ou botão você precisa usar e em qual empresa. O assistente de ajuda não altera permissões.

Depois que o responsável salvar, a mudança aparece quando você volta para a aba do sistema ou recarrega a página.

## Para o titular
1. Abra **Cadastros › Usuários**.
2. Na linha da pessoa, clique em **Editar acesso**. Para alguém novo, use **Novo usuário**.
3. Clique em **Permissões de usuário**. As permissões aparecem por tópico, como Vendas, Financeiro e CRM.
4. **Todos** marca ou desmarca tudo. A caixa de um tópico marca ou desmarca as ações dele; quando só algumas estão marcadas, ela aparece em estado misto.
5. As ações têm dependências. Ao marcar **Criar vendas**, por exemplo, o sistema marca também **Acessar Vendas**, **Acessar Clientes** e **Acessar Serviços** e avisa o que incluiu. Ao desmarcar um acesso, as ações que dependem dele também saem.
6. Clique em **Aplicar** e depois em **Salvar acesso** (ou **Enviar convite**).

O titular tem todas as permissões e não aparece para edição.
```

- [x] **Passo 4: revisar os dez artigos com papel como condição**

| Arquivo | Texto atual (exato) | Texto novo |
|---|---|---|
| `agenda.md:27` | `- Alterar **Preferências** pode exigir um papel com mais permissão na empresa (proprietário, administrador ou gerente).` | `- Alterar **Preferências** está disponível para quem tem a permissão **Configurar Agenda**; sem ela, as preferências aparecem só para consulta. Agendar, remarcar e concluir reuniões exigem **Gerenciar reuniões**, e trocar o responsável exige **Alterar responsável**.` |
| `cancelar-substituir-nfse.md:8` | `Só proprietário e administrador da empresa veem e usam os botões.` | `Cancelar exige a permissão **Cancelar NFS-e**, e substituir exige **Corrigir NFS-e (substituição)**.` |
| `cancelar-substituir-nfse.md:30` | `seu usuário precisa ser proprietário ou administrador, e a nota` | `seu usuário precisa da permissão **Cancelar NFS-e** ou **Corrigir NFS-e (substituição)**, e a nota` |
| `certificado-digital.md:8` | `Só proprietário e administrador podem cadastrar, substituir ou desativar. Os demais usuários apenas consultam.` | `Cadastrar, substituir ou desativar está disponível para quem tem a permissão **Certificado digital A1**. Quem só acessa o cadastro da empresa apenas consulta.` |
| `certificado-digital.md:31` | `seu usuário só tem acesso de consulta. Peça ao proprietário ou a um administrador.` | `seu usuário não tem a permissão **Certificado digital A1**. Fale com o responsável pela conta.` |
| `crm.md:28` | `- Quem não é proprietário ou administrador pode ver apenas os registros atribuídos a si.` | `- Quem tem a permissão **Acessar Leads e oportunidades** vê todos os registros da empresa. Cadastrar, alterar e trocar o responsável dependem de **Cadastrar leads**, **Alterar leads e negociações** e **Alterar responsável**.` |
| `emitir-nfse.md:18` | `(visível para proprietário e administrador)` | `(visível para quem tem a permissão **Séries e numeração**)` |
| `emitir-nfse.md:28` | `Só proprietário e administrador conseguem confirmar.` | `Confirmar está disponível para quem tem a permissão **Emitir NFS-e**.` |
| `emitir-nfse.md:34` (linha inteira) | `- O botão **Confirmar emissão em homologação** está desativado: seu usuário pode não ser proprietário ou administrador, ou ainda há pendências em "Conferências antes da emissão". Se a prévia mudou, clique em **Atualizar prévia**.` | `- O botão **Confirmar emissão em homologação** não aparece: seu usuário não tem a permissão **Emitir NFS-e**. Se ele aparece desativado, ainda há pendências em "Conferências antes da emissão". Se a prévia mudou, clique em **Atualizar prévia**.` |
| `empresa.md:8` | `Só proprietário e administrador alteram o cadastro; os demais apenas consultam. Você encontra a tela em **Fiscal › Empresa**, no menu da esquerda.` | `Alterar o cadastro está disponível para quem tem a permissão **Alterar dados da empresa**; quem só tem **Acessar cadastro da empresa** consulta. Você encontra a tela em **Cadastros › Empresa**, no menu da esquerda.` |
| `empresa.md:25` | `Apenas proprietário ou administrador pode alterar estes dados.` | `Alterar os dados da empresa exige a permissão **Alterar dados da empresa**. Fale com o responsável pela conta.` |
| `nero-whatsapp.md:23` | `Fale com o administrador do sistema.` | `Fale com o suporte do GestãoNF.` Logo abaixo, nova linha: `- O Nero não aparece no menu: seu usuário não tem a permissão **Usar o Nero (WhatsApp)** nesta empresa. Fale com o responsável pela conta.` |
| `relatorios.md:27` | `Em relatórios de CRM, quem não é proprietário ou administrador vê apenas os registros atribuídos a si.` | `Cada relatório aparece para quem tem acesso à área de origem: vendas, financeiro, CRM, agenda, clientes ou serviços. Exportar em PDF ou CSV exige **Exportar relatórios**; no relatório de clientes, **Exportar clientes**. Nos relatórios de CRM, quem tem acesso vê todos os registros da empresa.` |
| `series-nfse.md:10` | `Só proprietário e administrador cadastram e alteram séries; os demais usuários apenas consultam.` | `A tela está disponível para quem tem a permissão **Séries e numeração**.` |
| `series-nfse.md:22` | `Esse quadro e o botão são visíveis apenas para proprietário e administrador.` | `Esse quadro e o botão aparecem para quem tem a permissão **Séries e numeração**.` |
| `series-nfse.md:29` (linha inteira) | `- Não vejo o cadastro de série: seu usuário pode ter só acesso de consulta nesta empresa.` | `- Não vejo a tela de séries: seu usuário não tem a permissão **Séries e numeração** nesta empresa. Fale com o responsável pela conta.` |
| `tributacao.md:10` | `Só proprietário e administrador cadastram regras.` | `A tela está disponível para quem tem a permissão **Controle de tributação**. Regras de um serviço específico exigem também **Acessar Serviços**.` |
| `tributacao.md:27` (linha inteira) | `- Não consigo cadastrar regras: seu usuário precisa ser proprietário ou administrador.` | `- Não vejo a tela: seu usuário precisa da permissão **Controle de tributação**. As opções "Um serviço" e "Um serviço em um município" ficam desativadas sem **Acessar Serviços**.` |

- [x] **Passo 5: reescrever `usuarios.md`**

O artigo passa a descrever o modal, as permissões e o diálogo. O conteúdo integral fica assim:
```markdown
---
id: usuarios
titulo: Como convidar usuários e definir permissões
rota: usuarios
palavras-chave: [usuário, usuários, convite, convidar, acesso, equipe, permissão, permissões, classificação, vagas, empresa]
---
## O que é
Em **Usuários e convites**, o titular da conta convida pessoas da equipe, escolhe as empresas que cada uma pode acessar e define as **permissões**: o que ela vê e o que pode fazer. A pessoa recebe um e-mail com um link para criar ou acessar a conta. Cada empresa tem 5 vagas de usuários adicionais, e convites pendentes reservam vaga por 24 horas.

Esta tela só aparece para o titular da conta. Você a encontra em **Cadastros › Usuários**, no menu da esquerda.

## Passo a passo
1. No menu da esquerda, abra **Cadastros** e clique em **Usuários**.
2. Confira o quadro de vagas por empresa, no alto da tela.
3. Clique em **Novo usuário**.
4. Em "Convidar usuário", preencha o **Nome** e o **E-mail** da pessoa e marque as empresas que ela poderá acessar.
5. Escolha a **Classificação**. Ela é só um rótulo e não libera nada.
6. Clique em **Permissões de usuário**. Marque as ações por tópico; **Todos** marca ou desmarca tudo. Ao marcar uma ação, as que ela exige entram junto, e o sistema avisa quais. Clique em **Aplicar**.
7. Clique em **Enviar convite**. O e-mail entra na fila de envio, e o convite aparece na lista como "Convite pendente".
8. Acompanhe a situação de cada pessoa na lista: **Titular**, **Ativo**, **Sem acesso**, **Convite pendente**, **Cancelado** ou **Expirado**. Use o campo de busca por nome ou e-mail.

Depois do convite:
- **Reenviar** gera um novo convite e invalida o link anterior.
- **Cancelar** cancela o convite e libera as vagas.
- **Editar acesso** muda as empresas, a classificação e as permissões. Clique em **Salvar acesso**. Num convite pendente, mudar as empresas gera um novo link válido por 24 horas. Para quem já aceitou, salvar sem nenhuma empresa desativa o acesso da pessoa.

Sem nenhuma permissão, a pessoa vê só **Meu perfil** e **Sair**. Veja também o tópico "Permissões e acesso".

## Problemas comuns
- "Informe nome e e-mail válidos.": confira se o nome foi preenchido e se o e-mail está correto.
- "Selecione ao menos uma empresa.": marque pelo menos uma empresa antes de enviar o convite.
- Aparece **Revisar permissões**: uma ação marcada depende de outra que ficou de fora. Abra as permissões, confira e salve de novo.
- Aparece **Recarregar dados**: outra pessoa alterou este acesso ao mesmo tempo. Recarregue e refaça a alteração.
- O botão **Novo usuário** está desativado ou a empresa não tem vagas: as 5 vagas adicionais da empresa já estão em uso. Cancele um convite pendente ou remova o acesso de alguém.
- A pessoa não recebeu o e-mail: veja a situação do envio na lista (por exemplo, "Falha no envio") e use **Reenviar**. O convite vale por 24 horas.
- Aparece "Selecione uma empresa sua": troque a empresa no seletor do alto da tela por uma da qual você é titular.
```

- [x] **Passo 6: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/help-articles.test.ts tests/support-permissions.test.ts`. Esperado: PASS. O catálogo carrega os 18 artigos.
- `rg -n -i "propriet[áa]rio (e|ou) administrador|administrador do sistema|Fiscal › Empresa" backend/src/support/help`. Esperado: nenhuma ocorrência.
- `npm run test:e2e -w frontend -- e2e/permissions-navigation.spec.ts`. Esperado: PASS. A `NoAccessPage` abre o artigo mockado.

- [x] **Passo 7: verificar e deixar no working tree.**

---

## Etapa 14 — Etapa B: CRM multiempresa

**Cobre:** Spec D13 e 9A.
**Critérios:** 20 a 23, além de 11 (interface do seletor).

**Bases aplicadas:**
- universal e backend;
- frontend/00, 01, 02, 04, 05, 07, 08, 09, 11 e 12.

**Decisões desta etapa**

- **Regra única de listagem.** Cada serviço (`LeadsService`, `OpportunitiesService`, `MeetingsService`, `ProposalReadService`) ganha `listConditions(companyIds, input)`. Ela é usada pela rota por empresa (`[a.companyId]`) e pela consolidada, no padrão de `SalesService.listConditions` (`sales.service.ts:160`). A paridade é provada por teste.
- **Fuso por registro.** Os filtros de data (`from`/`to`) e a situação "EXPIRED" das propostas usam o fuso da empresa do próprio registro. É a mesma expressão com uma ou várias empresas. Sem isso, a visão combinada aplicaria o fuso de uma empresa às outras.
  - **Nenhuma subconsulta escalar de fuso por linha.** Ela impede o índice de data (14.10), executa um SubPlan por linha e infla a estimativa de custo, o que dispara o JIT (14.11).
  - **Condições (filtros):** `inCompanyZone(companyColumn, condition)` (`crm-query.ts`) é um `EXISTS` sobre a PK de `companies`, que o PostgreSQL transforma em junção. Ele é usado por `period()`, que mantém a data no `Index Cond`, e pelo filtro de situação das propostas. Por isso `listConditions` continua autocontido.
  - **Expressões no SELECT e no resumo:** `ProposalReadService.page()` junta `companies` uma vez (`proposal_zone`) e passa `proposal_zone.timezone` a `effectiveStatus(timezone)`. É a única expressão SQL da situação efetiva, usada também pelo filtro.
  - **Medições:** ficam em `docs/architecture/crm-overview-performance.md`. Não há índice novo sem evidência (Spec 9A.2).
- **Filtros fora da visão combinada.** São recusados pelo schema estrito com **400**, e não com 422.
  - Toda a API valida por `parseInput` (`common/validate.ts`), que lança `BadRequestException`.
  - `/sales/overview`, que é o padrão citado em D13, já devolve 400 (`tests/sales-overview.test.ts:141`).
  - **Divergência com a Spec 9A.2 ("422")**, registrada na nota ao coordenador.
- **Log por área.** Hoje o guard grava `sales_overview_scope_denied` para qualquer rota consolidada. Ele passa a gravar `crm_overview_scope_denied` nas rotas `/crm/overview/*` (Spec 9A.2). O evento de vendas não muda.
- **Seletor por área e por permissão.** A assinatura fica `useCompanyScope(user, companies, area, permission: PermissionKey)`, com uma chave de permissão no lugar do predicado da Spec. O motivo é ter uma dependência estável para o `useMemo` e a mesma regra de `permissionView`.
  - As caixas e o "Ver todas" do `CompanyPicker` só oferecem as empresas elegíveis.
  - O Portal adota a mesma regra com `sales.access`, cobrindo a interface do critério 11.
- **Criação na visão combinada.** O componente `CompanyField` (o `<select>` "Cadastrar na empresa", rótulo revisto na Tarefa 14.9) fica no topo do formulário.
  - O formulário é remontado por `key` ao trocar a empresa, o que reinicia os campos dependentes. O foco inicial vai para o próprio `select`, que é o primeiro campo, e por isso continua nele após a troca.
  - Os campos dependentes ficam num `<fieldset disabled>` até a escolha, e as queries do modal só rodam com `companyId`.
- **Detalhe sempre na empresa do registro.** Os modais recebem `item.companyId`. Os atalhos entre telas ("Agendar reunião", "Criar proposta") passam a levar `empresa=<id>` na URL, porque a negociação pertence a uma empresa específica.
- **Configurações e preferências** ficam ocultas na visão combinada, porque valem por empresa (9A.1). Lembretes continuam da empresa ativa.
- **Aviso de fuso na Agenda.** É derivado dos compromissos exibidos (`meeting.timezone ≠ fuso ativo`). Nenhuma rota expõe o fuso de cada empresa na lista, e acrescentá-lo a `/companies` mudaria um contrato sem outro consumidor. Divergência menor de 9A.4, anotada.
- **Custo de interface.** Não há animação nova. O nome da empresa é lido de um `Map` montado uma vez por `['companies']`.

### Tarefa 14.1: Caracterização e regra única `listConditions`

**Arquivos:**
- Criar: `backend/tests/crm-overview.test.ts` (parte de caracterização)
- Alterar:
  - `backend/src/crm/crm-query.ts`
  - `backend/src/crm/leads.service.ts`
  - `backend/src/crm/opportunities.service.ts`
  - `backend/src/crm/meetings.service.ts`
  - `backend/src/crm/proposal-read.service.ts`

- [x] **Passo 1: escrever os testes de caracterização (rotas por empresa)**

`backend/tests/crm-overview.test.ts` segue o esqueleto de `tests/sales-overview.test.ts`:
- banco isolado com prefixo `gestaonf_crmov_test_`, também no regex do `afterAll`;
- `TestDatabaseModule`;
- `@Module({ imports: [TestDatabaseModule, CrmModule] })`;
- `vi.stubEnv` de `JWT_SECRET` e `R2_ENABLED`.

Copie para o arquivo os helpers de criação de lead, reunião e proposta de `tests/crm-meetings.test.ts` e `tests/crm-proposals.test.ts`. A suíte é autossuficiente e não importa de outra.

Semente:
- conta `X`, com titular `ox` e a empresa `A` (`timezone = 'America/Sao_Paulo'`);
- conta `Y`, com titular `oy` e a empresa `B` (`timezone = 'UTC'`);
- o membro `m`, vinculado ativo a `A` e `B`.

```ts
describe('caracterização: listas por empresa (antes da regra única)', () => {
  it('período por criação do contato usa o fuso da empresa', async () => {
    // lead em A e lead em B (como ox/oy); UPDATE crm_contacts SET created_at = '2026-03-02T01:30:00Z' nos dois
    // GET /crm/leads?periodBy=CONTACT_CREATED&from=2026-03-01&to=2026-03-01 em A → 1 item (22:30 de 01/03 em São Paulo)
    // o mesmo em B → 0 itens (02/03 em UTC)
  });
  it('proposta SENT vencida aparece como EXPIRED no fuso da empresa', async () => { /* validUntil = ontem no fuso de A → status=EXPIRED a encontra */ });
  it('negociações e reuniões: ordem, total e summary atuais', async () => { /* 3 negociações em A, duas com o mesmo created_at: ordem created_at DESC, id DESC; reuniões: starts_at ASC, id ASC; summary.scheduled */ });
});
```

- [x] **Passo 2: rodar e ver passar (caracterização)**

Rodar `npm run test -w backend -- tests/crm-overview.test.ts`. Esperado: PASS. Os testes fixam o comportamento atual.

- [x] **Passo 3: refatorar para a regra única**

Em `crm-query.ts`:
```ts
import { companies, crmContacts, crmLeadEntries, crmOpportunities } from '@gestaonf/database/schema';
import { and, eq, ilike, inArray, isNull, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';

/** Empresas da listagem: uma (rota por empresa) ou várias (overview), com a mesma expressão (Spec 9A.2). */
export const inCompanies = (column: AnyColumn, companyIds: readonly string[]) =>
  companyIds.length === 1 ? eq(column, companyIds[0]) : inArray(column, [...companyIds]);
/** Fuso da empresa do próprio registro: datas de filtro valem no fuso de cada empresa, com uma ou várias. */
export const companyZone = (companyColumn: AnyColumn) =>
  sql`(select ${companies.timezone} from ${companies} where ${companies.id} = ${companyColumn})`;
```
- `contactFilters(input)` e `negotiationFilters(input)` perdem o parâmetro `a`.
- `period(column, companyColumn, input)` troca `${a.timezone}` por `${companyZone(companyColumn)}`.
  - Em `contactFilters`, a chamada é `period(crmContacts.createdAt, crmContacts.companyId, input)`.
  - Em `negotiationFilters`, a chamada é `period(crmLeadEntries.receivedAt, crmLeadEntries.companyId, input)`.
  - O typecheck aponta os demais chamadores. Em todos, só se remove o argumento `a`.

Nos serviços, o padrão é sempre o mesmo:
- `listConditions` é público e puro;
- a página (consulta, total e summary) fica num método privado `page(filter, input)` com o corpo atual;
- `list(ctx, input)` faz `const a = await this.policy.access(ctx); return this.page(this.listConditions([a.companyId], input), input);`;
- `overview(companyIds, input)` faz `return this.page(this.listConditions(companyIds, input), input);`.

| Serviço | `listConditions(companyIds, input)` |
|---|---|
| `LeadsService` | `and(inCompanies(crmContacts.companyId, companyIds), ...contactFilters(input), ...(needsNegotiation(input) ? [exists(db.select({ id: crmOpportunities.id }).from(crmOpportunities).innerJoin(crmLeadEntries, entryJoin).where(and(eq(crmOpportunities.companyId, crmContacts.companyId), eq(crmOpportunities.contactId, crmContacts.id), ...negotiationFilters(input))))] : []))`. A correlação por `companyId` substitui `opportunityScope(a)` |
| `OpportunitiesService` | `and(inCompanies(crmOpportunities.companyId, companyIds), ...contactFilters(input), ...negotiationFilters(input))` |
| `MeetingsService` | Os `terms` atuais (linhas 134–140), com `inCompanies(crmMeetings.companyId, companyIds)` no lugar de `meetingScope(a)` |
| `ProposalReadService` | Os `filters` atuais (linhas 17–30), com `inCompanies(crmProposals.companyId, companyIds)` no lugar dos dois primeiros termos. A subconsulta de `serviceId` correlaciona `eq(crmProposalItems.companyId, crmProposals.companyId)`, e `from`/`to` usam `companyZone(crmProposals.companyId)` |

Em `proposal-read.service.ts`, a situação efetiva vira uma constante de módulo, usada no `select`, no filtro e no summary:
```ts
/** Situação efetiva: SENT vencida vira EXPIRED no fuso da empresa da proposta. */
const effectiveStatus = sql<string>`case when ${crmProposals.status} = 'SENT' and ${crmProposals.validUntil} < (CURRENT_TIMESTAMP AT TIME ZONE ${companyZone(crmProposals.companyId)})::date then 'EXPIRED' else ${crmProposals.status} end`;
```

Em `MeetingsService`, os responsáveis seguem a mesma regra:
```ts
private responsibleList(companyIds: readonly string[]) {
  return this.database.db.selectDistinct({ id: users.id, name: users.name }).from(companyUsers).innerJoin(users, eq(users.id, companyUsers.userId))
    .where(and(inCompanies(companyUsers.companyId, companyIds), eq(companyUsers.status, 'ACTIVE'), eq(users.status, 'ACTIVE'))).orderBy(asc(users.name), asc(users.id));
}
```
`responsibles(ctx)` passa a `{ items: await this.responsibleList([a.companyId]) }`. O novo `overviewResponsibles(companyIds)` devolve `{ items: await this.responsibleList(companyIds) }`.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run backend:typecheck`.
- `npm run test -w backend -- tests/crm-overview.test.ts tests/crm-leads.test.ts tests/crm-meetings.test.ts tests/crm-proposals.test.ts tests/crm-permissions.test.ts`.

Esperado: PASS, sem nenhuma asserção alterada.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 14.2: Rotas `/crm/overview/*`

**Arquivos:**
- Criar: `backend/src/crm/crm-overview.controller.ts`
- Alterar:
  - `backend/src/crm/crm.module.ts`
  - `backend/src/crm/crm.schemas.ts`
  - `backend/src/crm/meeting.schemas.ts`
  - `backend/src/crm/proposal.schemas.ts`
  - `backend/src/auth/company-scope.guard.ts`
  - `backend/tests/crm-overview.test.ts`

- [x] **Passo 1: escrever o teste que falha**

Acrescente à semente o titular de cada conta e o membro `m` com `grantMember(db, X, m, [...closure(['crm.access', 'agenda.access', 'proposals.access'])])`. Na conta `Y`, cada caso define as chaves de `m`.
```ts
describe('visão combinada do CRM (Spec 9A, critérios 20 e 21)', () => {
  it('companies=all com crm.access em A e B: itens das duas, ordem created_at DESC, id DESC, total e companyId', async () => { /* 2 negociações em A e 2 em B, três com o mesmo created_at; limit=3 offset=0 e offset=3; companyIds = [A, B] ordenados */ });
  it('B sem crm.access: all traz só A; companyIds=A,B → 403 PERMISSION_DENIED com permission crm.access; log crm_overview_scope_denied', async () => { /* vi.spyOn(Logger.prototype, 'warn') */ });
  it('reuniões: summary soma as empresas (critério 23)', async () => {});
  it('responsáveis: união sem repetição, por nome, com crm.access, agenda.access ou proposals.access', async () => {});
  it('filtros fora da visão combinada e escopo inválido devolvem 400', async () => {
    // opportunities?companies=all&pipelineId=<uuid>; meetings?…&contactId=<uuid>; proposals?…&serviceId=<uuid>; sem escopo; companies=all&companyIds=A; 51 ids; ids repetidos
  });
  it('somente GET, com Cache-Control private, no-store', async () => { /* POST e DELETE em /crm/overview/leads → 404 ou 405 */ });
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/crm-overview.test.ts -t "visão combinada"`. Esperado: FAIL (404).

- [x] **Passo 3: implementar**

**Schemas.** Cada lista separa os campos do `refine`, porque `.omit()` não se aplica a um schema refinado.

Em `auth/company-scope.guard.ts`:
```ts
/** Parâmetros de escopo aceitos pelos schemas estritos das leituras consolidadas (o guard os valida). */
export const scopeQueryFields = { companies: z.string().optional(), companyIds: z.string().optional() };
```

Em `crm.schemas.ts`:
```ts
const listFields = { /* os campos atuais de listSchema, sem mudança */ };
const orderedPeriod = (v: { from?: string; to?: string }) => !v.from || !v.to || v.from <= v.to;
export const listSchema = z.strictObject(listFields).refine(orderedPeriod, 'Período invertido');
const { contactId: _contact, pipelineId: _pipeline, stageId: _stage, primaryServiceId: _service, ...overviewListFields } = listFields;
/** Leads e negociações na visão combinada: sem os filtros que dependem do cadastro de uma empresa (Spec 9A.2). */
export const listOverviewSchema = z.strictObject({ ...scopeQueryFields, ...overviewListFields }).refine(orderedPeriod, 'Período invertido');
```

| Arquivo | Schema novo | Campos removidos |
|---|---|---|
| `meeting.schemas.ts` | `meetingListOverviewSchema` (os dois `refine` atuais) | `contactId`, `opportunityId` |
| `proposal.schemas.ts` | `proposalListOverviewSchema` (o `refine` atual) | `contactId`, `customerId`, `opportunityId`, `serviceId` |

**Controller.** `crm-overview.controller.ts`:
```ts
/** Leitura consolidada: sem cache compartilhado e com as empresas efetivamente consultadas (Spec 9A.2). */
async function consolidated<T extends object>(reply: FastifyReply, companyIds: string[], read: Promise<T>) {
  reply.header('Cache-Control', 'private, no-store');
  return { ...(await read), companyIds };
}
const scopeDoc = () => applyDecorators(
  ApiQuery({ name: 'companies', required: false, enum: ['all'] }),
  ApiQuery({ name: 'companyIds', required: false, description: 'UUIDs separados por vírgula (até 50)' }));

@ApiTags('CRM') @ApiBearerAuth()
@UseGuards(AccessGuard, CompanyScopeGuard)
@Controller('crm/overview')
export class CrmOverviewController {
  constructor(@Inject(LeadsService) private readonly leads: LeadsService, @Inject(OpportunitiesService) private readonly opportunities: OpportunitiesService,
    @Inject(MeetingsService) private readonly meetings: MeetingsService, @Inject(ProposalReadService) private readonly proposals: ProposalReadService) {}
  @Get('leads') @RequirePermission('crm.access') @scopeDoc() @ApiOperation({ summary: 'Leads de várias empresas (somente leitura)' })
  listLeads(@Req() r: RequestContext, @Query() q: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    return consolidated(reply, r.companyIds!, this.leads.overview(r.companyIds!, parseInput(listOverviewSchema, q ?? {})));
  }
  // opportunities: crm.access, listOverviewSchema → this.opportunities.overview
  // meetings: agenda.access, meetingListOverviewSchema → this.meetings.overview
  // proposals: proposals.access, proposalListOverviewSchema → this.proposals.overview
  // responsibles: @RequireAnyPermission(['crm.access', 'agenda.access', 'proposals.access']), sem query → this.meetings.overviewResponsibles
}
```
- Registre o controller em `crm.module.ts`.
- Confira que nenhuma rota existente captura `overview` como parâmetro, por exemplo `GET /crm/:id`. O Fastify prioriza segmentos estáticos.

**Guard.** Em `company-scope.guard.ts`:
```ts
/** Evento de negação por área, para não misturar CRM e Portal nos alertas (Spec 9A.2). */
const scopeArea = (entry: string) => (entry.includes('/crm/overview') ? 'crm' : 'sales');
```
Os eventos `sales_overview_scope_denied` e `sales_overview_scope_too_large` passam a `` `${scopeArea(entry)}_overview_scope_denied` `` e `` `${scopeArea(entry)}_overview_scope_too_large` ``. Confira o formato de `routeEntry` em `access.guard.ts`. Ele inclui o caminho da rota.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run test -w backend -- tests/crm-overview.test.ts tests/sales-overview.test.ts tests/permission-guards.test.ts tests/permission-fitness.test.ts`. Esperado: PASS. O fitness 1 passa a listar as cinco rotas novas com política, e o fitness 2 as nega com zero permissão.
- `npm run backend:typecheck`.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 14.3: Paridade e plano de execução

**Arquivos:**
- Alterar: `backend/tests/crm-overview.test.ts`

- [x] **Passo 1: testes de paridade**
```ts
describe('paridade: rota por empresa × overview com a mesma empresa (regra única)', () => {
  it.each([
    ['/crm/leads', '/crm/overview/leads', 'search=Ana&periodBy=CONTACT_CREATED&from=2026-03-01&to=2026-03-31'],
    ['/crm/opportunities', '/crm/overview/opportunities', 'status=OPEN&captureKind=MANUAL'],
    ['/crm/meetings', '/crm/overview/meetings', 'from=2026-03-01T00:00:00.000Z&to=2026-03-08T00:00:00.000Z&status=SCHEDULED'],
    ['/crm/proposals', '/crm/overview/proposals', 'status=EXPIRED'],
  ])('%s', async (single, overview, query) => {
    const a = (await http('GET', `${single}?${query}`, undefined, m, A)).json();
    const b = (await http('GET', `${overview}?companyIds=${A}&${query}`, undefined, m)).json();
    expect(b.items).toEqual(a.items); expect(b.total).toBe(a.total);
  });
});
```
Ajuste os valores de `status` aos enums reais dos schemas. O caso de período reaproveita a semente da caracterização, cuja fronteira de fuso é a que mais importa.

- [x] **Passo 2: plano de execução (sob demanda)**

Acrescente:
```ts
it.runIf(process.env.CRM_EXPLAIN === '1')('EXPLAIN ANALYZE das quatro listas com 50 empresas', async () => {
  // semente: 50 empresas numa conta, 40 leads/negociações, 40 reuniões e 10 propostas por empresa
  // captura: o cliente postgres deste arquivo é criado com { debug: (_c, query, params) => captured.push({ query, params }) } quando CRM_EXPLAIN=1
  // para cada rota overview com companies=all: limpar captured, chamar, e rodar client.unsafe(`EXPLAIN (ANALYZE, BUFFERS) ${query}`, params) em cada SELECT capturado; console.info do plano
});
```
Rodar `CRM_EXPLAIN=1 npm run test -w backend -- tests/crm-overview.test.ts -t "EXPLAIN"`. Anexe à entrega os planos e o tempo de cada consulta.

Um índice só entra com evidência, se aparecer `Seq Scan` com custo dominante e tempo acima de 100 ms. Nesse caso, reporte como *Planejamento*, com o plano, sem criar índice na tarefa.

- [x] **Passo 3: rodar e deixar no working tree**

Rodar `npm run test -w backend -- tests/crm-overview.test.ts`. Esperado: PASS. O caso de EXPLAIN fica pulado sem a variável.

### Tarefa 14.4: Escopo por área e elegibilidade no seletor (inclui o Portal, critério 11)

**Arquivos:**
- Alterar:
  - `frontend/src/components/company-scope.ts`
  - `frontend/src/components/CompanyPicker.tsx`
  - `frontend/src/features/sales/SalesPage.tsx`
  - `frontend/e2e/sales-overview.spec.ts`

- [x] **Passo 1: escrever o teste que falha**

Em `sales-overview.spec.ts`:
```ts
test('Ver todas oferece só empresas com sales.access (critério 11)', async ({ page }) => {
  // /companies → [memberCompany(A,…,['sales.access']), memberCompany(B,…,['sales.access']), memberCompany(C,…,['customers.access'])]
  // abrir o seletor: caixas "Incluir A na visão" e "Incluir B na visão"; nenhuma caixa para C
  // "Ver todas as empresas" → a chamada a /sales/overview usa companies=all e a pilha mostra A e B
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/sales-overview.spec.ts`. Esperado: FAIL, porque C tem caixa.

- [x] **Passo 3: implementar**

Em `company-scope.ts`:
```ts
import type { PermissionKey } from '@gestaonf/permissions';
import { permissionView } from '../features/permissions/usePermissions';

/** Visão múltipla por área e por aba: vendas mantém a chave antiga; CRM, Agenda e Propostas compartilham a sua (Spec 9A.4). */
const VIEW_KEYS = { sales: 'gestaonf.companyView', crm: 'gestaonf.companyView.crm' } as const;
export type ScopeArea = keyof typeof VIEW_KEYS;
export type CompanyScope = { multiple: MultipleView | null; eligibleIds: string[]; selectAll: () => void; selectMany: (ids: string[]) => void; clear: () => void };
```
- `readRaw` e `write` recebem a chave da área: `write(key, view)` e `useSyncExternalStore(subscribe, () => sessionStorage.getItem(key), () => null)`. Os `listeners` continuam num único conjunto.
- `useCompanyScope(user, companies, area, permission)`:
  - `eligibleIds = useMemo(() => (companies ?? []).filter((c) => permissionView(companies, c.id).can(permission)).map((c) => c.id).sort(), [companies, permission])`;
  - em `multiple`, `available` passa a ser `new Set(eligibleIds)`, e o resto continua: modo `all` usa `eligibleIds`, menos de 2 resulta em `null`.
- Devolva `eligibleIds`.

Em `CompanyPicker.tsx`:
- com `allowMultiple`, `const eligible = new Set(scope?.eligibleIds ?? [])`;
- "Ver todas as empresas" só aparece com `eligible.size >= 2`;
- a caixa de cada linha (linha 81) só aparece com `eligible.has(item.id)`;
- o rascunho inicial filtra por `eligible`;
- a escolha única continua listando todas as empresas, porque a guarda do layout (Etapa 10) cuida da tela.

Em `SalesPage.tsx`, linha 42: `const scope = useCompanyScope(user, companies.data, 'sales', 'sales.access');`.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run frontend:typecheck` e `npm run test:e2e -w frontend -- e2e/sales-overview.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 14.5: API do cliente, `CompanyField` e Leads e oportunidades combinados

**Arquivos:**
- Criar:
  - `frontend/src/features/crm/CompanyField.tsx`
  - `frontend/e2e/crm-overview.spec.ts`
- Alterar:
  - `frontend/src/api/client.ts`
  - `frontend/src/features/crm/CrmPage.tsx`
  - `frontend/src/features/crm/CrmLeadModal.tsx`
  - `frontend/src/features/crm/CrmOpportunityModal.tsx`
  - o CSS do CRM (`crm.css` ou o arquivo de estilos já importado por `CrmPage`)

- [x] **Passo 1: escrever o teste que falha**

`frontend/e2e/crm-overview.spec.ts` usa o `route` dos demais specs.
- `/companies` → `[memberCompany(A,'Alfa',X,['crm.create','agenda.manage','proposals.manage']), memberCompany(B,'Beta',Y,['crm.access'])]`.
- `page.addInitScript` grava `sessionStorage['gestaonf.companyView.crm'] = JSON.stringify({ userId: 'user', mode: 'all' })`.
- Registre os cabeçalhos `x-company-id` de cada chamada.

```ts
test('Leads e oportunidades combinados (critérios 20 e 22)', async ({ page }) => {
  // /crm/overview/opportunities → itens de A e B, com companyId; cada cartão mostra "Alfa" ou "Beta"
  // abrir o cartão de B → GET /crm/opportunities/:id com x-company-id = B; sem "Editar" (B só tem crm.access)
  // "Novo lead" → o combobox "Empresa" tem só "Alfa", já selecionada (uma opção); o POST /crm/leads sai com x-company-id = A
});
test('Novo lead sem pré-seleção com duas empresas', async ({ page }) => {
  // B também com crm.create: "Empresa" vazio, "Nome" desabilitado; escolher "Beta" habilita os campos; o foco fica no combobox
});
test('403 na visão combinada volta para a empresa ativa', async ({ page }) => {
  // /crm/overview/opportunities → 403 PERMISSION_DENIED: aparece "Algumas empresas não estão mais disponíveis. Mostrando uma empresa." e a lista usa /crm/opportunities
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/crm-overview.spec.ts`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Em `api/client.ts`:
```ts
type Consolidated = { companyIds: string[] };
/** Filtros que dependem do cadastro de uma empresa: não vão à visão combinada (o servidor os recusa, Spec 9A.2). */
const omitKeys = <T extends object, K extends keyof T>(value: T, keys: readonly K[]) =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>;
const scopedQuery = (scope: CompanyScopeParam, filters: object, offset: number, limit: number) => {
  const query = new URLSearchParams({ ...scope, offset: String(offset), limit: String(limit) });
  for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '' && value !== false) query.set(key, String(value));
  return query;
};
```
Em `api`:
- `crmOverviewOpportunities(scope, filters: CrmFilters, page, limit)` → `request<CrmOpportunityList & Consolidated>(`/crm/overview/opportunities?${scopedQuery(scope, omitKeys(filters, ['pipelineId', 'stageId', 'primaryServiceId', 'contactId']), page * limit, limit)}`)`;
- `crmOverviewMeetings(scope, filters: MeetingFilters, offset, limit)`, que omite `contactId` e `opportunityId`;
- `crmOverviewProposals(scope, filters: ProposalFilters, page, limit)`, que omite `contactId`, `customerId`, `opportunityId` e `serviceId`;
- `crmOverviewResponsibles(scope)`.

`features/crm/CompanyField.tsx`:
```tsx
import type { Company } from '../../api/client';
export type CompanyChoice = Readonly<{ options: Company[]; onChange: (companyId: string) => void }>;
/** Empresa obrigatória ao criar na visão combinada (Spec 9A.3): sem pré-seleção com duas ou mais opções. */
export function CompanyField({ choice, value }: { choice: CompanyChoice; value: string }) {
  return <label className="field"><span>Empresa</span>
    <select required value={value} onChange={(event) => choice.onChange(event.target.value)}>
      <option value="" disabled>Selecione a empresa</option>
      {choice.options.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
    </select></label>;
}
/** Opções de criação: empresas da visão onde a chave de criação vale. */
export const creationOptions = (companies: Company[] | undefined, ids: readonly string[], can: (companyId: string) => boolean) =>
  (companies ?? []).filter((company) => ids.includes(company.id) && can(company.id));
```

Em `CrmLeadModal.tsx`:
- a nova prop `companyChoice?: CompanyChoice` entra;
- com ela, `<CompanyField choice={companyChoice} value={companyId} />` é o primeiro campo e recebe o foco inicial;
- os demais campos ficam em `<fieldset className="crm-fieldset" disabled={!companyId}>`;
- toda query do modal ganha `enabled: !!companyId`, e o botão de salvar exige `companyId`.

CSS: `.crm-fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }` e `.crm-card__company { font-size: .75rem; color: var(--text-muted); }`. Use as variáveis de cor existentes no arquivo.

Em `CrmOpportunityModal.tsx`, os atalhos passam a levar a empresa:
- `/agenda?…&companyId=${opportunity.companyId}` (acrescente a chave ao `URLSearchParams` da linha 85);
- `/propostas?negociacao=${opportunity.id}&empresa=${opportunity.companyId}`.

Em `CrmPage.tsx`:

| Ponto | Mudança |
|---|---|
| Escopo | `const scope = useCompanyScope(user, companies.data, 'crm', 'crm.access'); const multiple = scope.multiple;` e `const companyById = useMemo(() => new Map((companies.data ?? []).map((c) => [c.id, c])), [companies.data]);` |
| `list` | `queryKey: multiple ? ['crm', 'overview', 'opportunities', multiple.scopeKey, applied, page] : [...atual]`, `queryFn: () => multiple ? api.crmOverviewOpportunities(multiple.param, applied, page, PAGE_SIZE) : api.crmOpportunities(companyId, applied, page, PAGE_SIZE)`, `enabled: !!multiple \|\| !!companyId` |
| `statusCounts` | O mesmo desvio, com a chave `['crm', 'overview', 'status-count', multiple.scopeKey, countFilters, value]` |
| Cartão/linha da negociação | Com `multiple`, `<small className="crm-card__company">{companyById.get(item.companyId)?.name}</small>` acima do título |
| Modal de detalhe | `<CrmOpportunityModal companyId={selected.companyId} …>` |
| "Novo lead" | `const leadOptions = multiple ? creationOptions(companies.data, multiple.ids, (id) => permissionView(companies.data, id).can('crm.create')) : null;`. O botão aparece com `leadOptions ? leadOptions.length > 0 : access.can('crm.create')`. Ao abrir: `setCreateCompanyId(leadOptions ? (leadOptions.length === 1 ? leadOptions[0].id : '') : companyId)` |
| Montagem | `<CrmLeadModal key={createCompanyId} companyId={createCompanyId} companyChoice={leadOptions ? { options: leadOptions, onChange: setCreateCompanyId } : undefined} …>` |
| 403 combinado | É o mesmo efeito de `SalesPage.tsx:83–88`: `scope.clear()` e o toast "Algumas empresas não estão mais disponíveis. Mostrando uma empresa.". O refetch de `['companies']` já é global (Etapa 10) |
| Seletor | `WorkspaceLayout … allowMultiple scope={scope} onCompanyChange={(id) => { scope.clear(); changeCompany(id); }}` |
| Invalidações após criar/alterar | Acrescente `queryClient.invalidateQueries({ queryKey: ['crm', 'overview'] })` onde hoje se invalida `['crm-opportunities', …]` |

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run frontend:typecheck` e `npm run test:e2e -w frontend -- e2e/crm-overview.spec.ts e2e/module-permissions.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 14.6: Agenda combinada (critério 23)

**Arquivos:**
- Alterar:
  - `frontend/src/features/crm/AgendaPage.tsx`
  - `frontend/src/features/crm/MeetingDialog.tsx`
  - `frontend/e2e/crm-overview.spec.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
test('Agenda combinada: resumo somado, fuso e empresa do registro (critério 23)', async ({ page }) => {
  // /companies/current (A) → timezone 'America/Sao_Paulo'; /crm/overview/meetings → reuniões de A e B (B com timezone 'UTC') e summary { scheduled: 3, completed: 1, … }
  // o resumo mostra 3 agendadas; aparece "Algumas empresas usam outro fuso; horários exibidos em America/Sao_Paulo"; sem o botão "Preferências"
  // abrir a reunião de B → GET /crm/meetings/:id com x-company-id = B
  // /agenda?contactId=c1&opportunityId=o1&name=Maria&title=X&companyId=A → o diálogo abre com "Empresa" = Alfa
  // o filtro "Responsável" usa /crm/overview/responsibles
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/crm-overview.spec.ts -g "Agenda"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

Em `AgendaPage.tsx`:

| Ponto | Mudança |
|---|---|
| Escopo | `useCompanyScope(user, companies.data, 'crm', 'agenda.access')`, seletor com `allowMultiple scope={scope}` e `chooseCompany` chamando `scope.clear()` |
| `list` | Com `multiple`: `['crm', 'overview', 'meetings', multiple.scopeKey, filtros, page]` e `api.crmOverviewMeetings(multiple.param, filtros, offset, limit)`. A janela da semana continua calculada no fuso da empresa ativa |
| Resumo | Vem de `list.data.summary`, igual nos dois modos |
| Responsáveis do filtro | `multiple ? api.crmOverviewResponsibles(multiple.param) : api.meetingResponsibles(companyId)`, com a chave correspondente |
| Aviso de fuso | `const otherZone = !!multiple && !!list.data?.items.some((m) => m.timezone !== timezone);` e `{otherZone && <p className="agenda-zone-note" role="note">Algumas empresas usam outro fuso; horários exibidos em {timezone}.</p>}`, junto do rótulo atual "Horários em X" |
| Evento do calendário | Com `multiple`, o nome da empresa no evento (`companyById`) |
| `dialog` | O estado passa a `{ kind: 'create' } \| { kind: 'open'; meetingId: string; companyId: string } \| null`. Abrir um evento usa `meeting.companyId` |
| "Preferências" | Oculto com `multiple` (configuração por empresa, 9A.1) |
| Criação | `meetingOptions = multiple ? creationOptions(companies.data, multiple.ids, (id) => permissionView(companies.data, id).can('agenda.manage')) : null`. Com `preset`, `createCompanyId = url.get('companyId') ?? companyId`, desde que esteja nas opções (ou seja a ativa). Sem `preset`, segue a regra de uma opção ou nenhuma pré-seleção |
| Fuso da criação | `const createProfile = useQuery({ queryKey: ['company', createCompanyId], queryFn: () => api.company(createCompanyId), enabled: !!createCompanyId && createCompanyId !== companyId });` e `const createZone = createCompanyId === companyId ? timezone : createProfile.data?.timezone;` |
| Montagem | `<MeetingDialog key={…+createCompanyId} companyId={createCompanyId} timezone={createZone} companyChoice={meetingOptions && !preset ? { options: meetingOptions, onChange: setCreateCompanyId } : undefined} …>`. Com `preset`, a empresa vem da negociação e não é trocada |

Em `MeetingDialog.tsx`:
- `timezone` passa a `timezone?: string`, e `companyChoice?: CompanyChoice` entra como prop nova;
- `CompanyField` é o primeiro campo;
- os campos ficam em `<fieldset disabled={!companyId || !timezone}>`;
- as queries `responsibles` e `leads` ganham `enabled: !!companyId`.

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run frontend:typecheck` e `npm run test:e2e -w frontend -- e2e/crm-overview.spec.ts e2e/module-permissions.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 14.7: Propostas combinadas

**Arquivos:**
- Alterar:
  - `frontend/src/features/crm/ProposalsPage.tsx`
  - `frontend/e2e/crm-overview.spec.ts`

- [x] **Passo 1: escrever o teste que falha**

```ts
test('Propostas combinadas: lista, empresa do registro e escolha na criação', async ({ page }) => {
  // /crm/overview/proposals → itens de A e B, com companyId; cada linha mostra a empresa; sem a engrenagem "Configurações das propostas"
  // abrir a proposta de B → GET /crm/proposals/:id com x-company-id = B
  // "Nova proposta" (proposals.manage em A e B) → o seletor de origem mostra "Empresa" vazio e as abas desabilitadas; escolher "Beta" → /crm/opportunities com x-company-id = B
  // /propostas?negociacao=o1&empresa=B → o editor abre com x-company-id = B
});
```

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/crm-overview.spec.ts -g "Propostas"`. Esperado: FAIL.

- [x] **Passo 3: implementar**

| Ponto | Mudança |
|---|---|
| Escopo | `useCompanyScope(user, companies.data, 'crm', 'proposals.access')`. O seletor fica como nas demais telas, e `changeCompany` chama `scope.clear()` |
| `list` | Com `multiple`, a chave é `['crm', 'overview', 'proposals', multiple.scopeKey, filters, page]` e a função é `api.crmOverviewProposals`. O `summary` vem da resposta |
| Linha | Com `multiple`, o nome da empresa |
| Estado do editor | `source` passa a `{ source: ProposalSource; companyId: string } \| null`. O editor é montado com `companyId={open.companyId}` e a `key` atual |
| Abrir da lista | `companyId` da linha |
| URL (efeito da linha 33) | A empresa é `params.get('empresa') ?? companyId`. Apague também `empresa` dos parâmetros |
| Engrenagem | Oculta com `multiple` |
| "Nova proposta" com `multiple` | `proposalOptions = creationOptions(companies.data, multiple.ids, (id) => permissionView(companies.data, id).can('proposals.manage'))`. O seletor de origem ganha `CompanyField`, com a regra de pré-seleção, e o estado `chooserCompanyId`. As queries `opportunities` e `customers` (linhas 46–47) usam `chooserCompanyId` com `enabled: … && !!chooserCompanyId`. As abas e a busca ficam num `<fieldset disabled={!chooserCompanyId}>`. Ao escolher a origem, `setOpen({ source, companyId: chooserCompanyId })` |
| Invalidações em `saved` | Acrescente `['crm', 'overview']` |

- [x] **Passo 4: rodar e ver passar**

Rodar `npm run frontend:typecheck` e `npm run test:e2e -w frontend -- e2e/crm-overview.spec.ts e2e/proposals.spec.ts e2e/module-permissions.spec.ts`. Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa 14.9: Rótulo "Cadastrar na empresa" e cobertura e2e da visão combinada

**Cobre:** Spec 9A.2 (filtros aceitos), 9A.3 (rótulo), 9A.4 (Agenda e fuso); critérios 20 a 23.
**Origem:** achados de planejamento do Revisor na 14.4–14.7.

**Arquivos:**
- Alterar:
  - `frontend/src/features/crm/CompanyField.tsx` (rótulo)
  - `frontend/e2e/crm-overview.spec.ts`

- [x] **Passo 1: escrever os testes**

Em `mockCrm`:
- `Calls` ganha `body: unknown`, gravado como `method === 'POST' ? request.postDataJSON() : undefined`.
- `MockState` ganha `denyPath?: string`. A condição da linha 40 passa a `state.deny && path === (state.denyPath ?? '/crm/overview/opportunities')`.
- Acrescentar antes do POST de leads: `if (path === '/crm/leads' && method === 'GET') return send({ items: [{ id: 'contact-b', companyId: B, name: 'Bruno', organizationName: null, email: null, phone: null }], total: 1 });`.

Rótulo (o teste falha antes da mudança):
- nas linhas 78, 79, 89 e 162, trocar `{ name: 'Empresa', exact: true }` do combobox por `{ name: 'Cadastrar na empresa', exact: true }`;
- no primeiro teste, depois da linha 79: `await expect(create.getByRole('combobox', { name: 'Empresa', exact: true })).toHaveCount(0);` e `await expect(create.getByRole('textbox', { name: 'Empresa', exact: true })).toHaveCount(1);`. É a regressão da colisão. Não use `getByLabel('Empresa', { exact: true })`: o `<label>` que envolve o `<select>` inclui o texto das opções, e a contagem dá 1 com o rótulo antigo e com o novo (achado da re-revisão).

```ts
test('Agenda combinada: nova reunião sem atalho escolhe a empresa e usa o fuso dela', async ({ page }) => {
  const calls = await mockCrm(page, { companies: [alpha, beta(crmKeys)] });
  await page.goto('/agenda');
  await page.getByRole('button', { name: 'Agendar reunião' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Agendar reunião' });
  const company = dialog.getByRole('combobox', { name: 'Cadastrar na empresa', exact: true });
  const lead = dialog.getByRole('textbox', { name: 'Lead' });
  await expect(company).toHaveValue('');
  await expect(company).toBeFocused();
  await expect(lead).toBeDisabled();
  expect(calls.filter(call => ['/crm/meetings/responsibles', '/crm/leads'].includes(call.path))).toHaveLength(0);
  await company.selectOption(B);
  await expect(company).toBeFocused();
  await expect(dialog.getByText('Horários em UTC')).toBeVisible();
  await expect.poll(() => calls.find(call => call.path === '/companies/current' && call.companyId === B)).toBeTruthy();
  await lead.fill('Bru');
  await company.selectOption(A);                    // troca reinicia os campos e volta ao fuso da ativa
  await expect(lead).toHaveValue('');
  await expect(dialog.getByText('Horários em America/Sao_Paulo')).toBeVisible();
  await company.selectOption(B);
  await lead.fill('Bru');
  await dialog.getByRole('option', { name: /Bruno/ }).click();
  await dialog.getByRole('textbox', { name: 'Título' }).fill('Visita Beta');
  await dialog.getByLabel('Início').fill('2026-11-25T10:00');
  await dialog.getByLabel('Término').fill('2026-11-25T11:00');
  await dialog.getByRole('button', { name: 'Agendar reunião' }).click();
  await expect.poll(() => calls.find(call => call.path === '/crm/meetings' && call.method === 'POST')?.companyId).toBe(B);
  const body = calls.find(call => call.path === '/crm/meetings' && call.method === 'POST')!.body as { startsAt: string; timezone: string };
  expect(new Date(body.startsAt).toISOString()).toBe('2026-11-25T10:00:00.000Z'); // em America/Sao_Paulo seria 13:00Z
  expect(body.timezone).toBe('UTC');
});

for (const [screen, url, path, listPath] of [
  ['Agenda', '/agenda', '/crm/overview/meetings', '/crm/meetings'],
  ['Propostas', '/propostas', '/crm/overview/proposals', '/crm/proposals'],
] as const) {
  test(`403 em ${path} volta à empresa ativa sem nova tentativa`, async ({ page }) => {
    const calls = await mockCrm(page, { companies: [alpha, beta(crmKeys)], deny: 'permission', denyPath: path }, 'selected');
    await page.goto(url);
    await expect(page.getByRole('status')).toContainText('Algumas empresas não estão mais disponíveis. Mostrando uma empresa.');
    await expect(page.getByRole('button', { name: /^Empresa ativa: Alfa/ })).toBeVisible();
    await expect.poll(() => calls.find(call => call.path === listPath && call.method === 'GET')?.companyId).toBe(A);
    expect(calls.filter(call => call.path === path)).toHaveLength(1);
    expect(await page.evaluate(() => sessionStorage.getItem('gestaonf.companyView.crm'))).toBeNull();
  });
}
```
- O caso 403 genérico (sem `code`) já é coberto pelo teste do CRM, pelo mesmo `useOverviewFallback`.
- Não use `waitForTimeout`. Nesse ponto a visão já foi limpa (`sessionStorage` nulo e seletor em "Empresa ativa"), então nenhuma nova chamada combinada pode acontecer. `retry: false` está em `main.tsx:42`.

Filtros aceitos (Spec 9A.2), declarados uma vez no spec:
```ts
const scopeKeys = ['companies', 'companyIds', 'limit', 'offset'];
const accepted: Record<string, readonly string[]> = {
  '/crm/overview/opportunities': [...scopeKeys, 'search', 'includeArchived', 'assignedUserId', 'status', 'captureKind', 'sourceLabel', 'sourceFormReference',
    'utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'utmTerm', 'missingField', 'from', 'to', 'periodBy'],
  '/crm/overview/meetings': [...scopeKeys, 'from', 'to', 'assignedUserId', 'status', 'modality', 'search'],
  '/crm/overview/proposals': [...scopeKeys, 'search', 'assignedUserId', 'status', 'from', 'to', 'validFrom', 'validTo'],
};
function expectOnlyAccepted(calls: Calls, path: string) {
  const sent = calls.filter(call => call.path === path);
  expect(sent.length).toBeGreaterThan(0);
  for (const call of sent) expect([...call.query.keys()].filter(key => !accepted[path].includes(key))).toEqual([]);
}
```
Três testes `Visão combinada de <tela> envia só os filtros aceitos (9A.2)`, todos com `mockCrm(page, { companies: [alpha, beta(crmKeys)] })`:
- **`/crm`:** preencher "Lead, empresa, telefone ou e-mail" = `Ana`, "Situação comercial" (`{ index: 1 }`), "Campanha" = `outubro`, "Período por" (`{ index: 1 }`), "Data inicial" = `2026-11-01` e "Data final" = `2026-11-30`, e aplicar. Depois, `expect.poll(() => calls.some(c => c.path === '/crm/overview/opportunities' && c.query.get('search') === 'Ana')).toBe(true)` e `expectOnlyAccepted(calls, '/crm/overview/opportunities')`. A verificação inclui as chamadas de contagem por status.
- **`/agenda`:** busca = `Ana`, "Situação" (`{ index: 1 }`), "Responsável" = `resp-b`, "Modalidade" (`{ index: 1 }`), e "Aplicar filtros". Depois, poll de `assignedUserId === 'resp-b'` e `expectOnlyAccepted(calls, '/crm/overview/meetings')`.
- **`/propostas`:** busca "Código, proposta ou cliente" = `P-0`, situação e período, e "Aplicar". Depois, poll de `search === 'P-0'` e `expectOnlyAccepted(calls, '/crm/overview/proposals')`.
- Use os rótulos atuais das telas. Se algum diferir, ajuste o seletor, nunca a lista `accepted`.

Nenhuma tela coloca hoje os filtros excluídos no estado. A omissão em `overviewQuery` é defesa extra; o risco observável é a tela mandar a uma rota combinada uma chave que o servidor recusa com 400, e é isso que estes testes verificam na rede.

- [x] **Passo 2: rodar e ver falhar**

Rodar `npm run test:e2e -w frontend -- e2e/crm-overview.spec.ts`.

Esperado:
- **FAIL** nos testes que procuram "Cadastrar na empresa" e na contagem `getByLabel('Empresa')` = 1;
- **PASS** nos de Agenda sem atalho, 403 e filtros aceitos, que caracterizam o que a 14.5–14.7 já entregou.

Se algum destes falhar, é defeito da 14.5–14.7: corrija na origem (tela ou `overviewQuery`), sem afrouxar o teste.

- [x] **Passo 3: implementar**

Em `CompanyField.tsx:7`, trocar `<span>Empresa</span>` por `<span>Cadastrar na empresa</span>`. O resto fica igual, inclusive a opção "Selecione a empresa".

- [x] **Passo 4: rodar e ver passar**

Rodar:
- `npm run frontend:typecheck`
- `npm run test:e2e -w frontend -- e2e/crm-overview.spec.ts e2e/proposals.spec.ts e2e/module-permissions.spec.ts`

Esperado: PASS.

- [x] **Passo 5: verificar e deixar no working tree.**

**Armadilhas:**
- **Não use `git checkout` nem `git restore`** para desfazer tentativas. `crm-overview.spec.ts` e `CompanyField.tsx` têm alterações sem commit.
- **O rótulo "Horários em America/Sao_Paulo" também aparece no quadro da página.** Busque sempre dentro de `dialog`.
- **`postDataJSON()` só em POST com corpo JSON.** Em outra requisição, o método pode lançar erro.
- **A busca de lead tem debounce de 250 ms (`setTimeout`).** `clock.setFixedTime` mantém os timers rodando, então não é preciso avançar o relógio.

### Tarefa 14.10: Período no fuso da empresa com uso do índice de data

**Cobre:** Spec 9A.2 (desempenho) e a decisão "Fuso por registro".
**Origem:** achado de planejamento do Revisor, com a evidência de que a subconsulta escalar impede o `Index Cond` da data.

**Arquivos:**
- Alterar:
  - `backend/src/crm/crm-query.ts` (`period`, comentário de `companyZone`)
  - `backend/tests/crm-overview.test.ts` (caso de volume com `CRM_EXPLAIN`)
- Criar: `docs/architecture/crm-overview-performance.md` (resumo das medições, sem dump)

- [x] **Passo 1: escrever o teste que falha**

Em `tests/crm-overview.test.ts`, depois do caso EXPLAIN existente, criar `seedZoneVolume(size = 50_000)`:
- Cria uma empresa nova, "Volume", com fuso `America/Sao_Paulo`, vínculo OWNER de `a.userId`, funil, etapa, cliente e serviço, como em `seedExplainVolume`. Ela não interfere no caso de 50 empresas.
- Insere `size` contatos, entradas, negociações e propostas por SQL com `generate_series`, numa transação. Isso evita o limite de parâmetros.
  - As datas ficam espalhadas de forma determinística em 700 dias a partir de 2025-01-01: `timestamptz '2025-01-01' + (g % 700) * interval '1 day' + interval '1 hour 30 minutes'`.
  - Use as mesmas colunas obrigatórias do seed atual.
- Termina com `ANALYZE`.

```ts
it.runIf(explainEnabled)('EXPLAIN: período de 7 dias usa o índice de data numa empresa com 50 mil registros', async () => {
  const companyId = await seedZoneVolume();
  const period = 'from=2026-03-01&to=2026-03-07';
  for (const [route, query, column] of [
    ['opportunities', `periodBy=ENTRY_RECEIVED&${period}`, 'received_at'],
    ['leads', `periodBy=CONTACT_CREATED&${period}`, 'created_at'],
    ['proposals', `status=ALL&${period}`, 'created_at'],
  ] as const) {
    captured.length = 0;
    const response = await http('GET', `/crm/${route}?${query}`, companyId, a.userId);
    expect(response.statusCode, route).toBe(200);
    expect(response.json().total, route).toBeGreaterThan(0);
    const total = captured.find(({ query: q }) => /from "crm_/.test(q) && !/limit \$\d+/.test(q))!;
    const plan = (await client.unsafe<{ 'QUERY PLAN': string }[]>(`EXPLAIN (ANALYZE, BUFFERS) ${total.query}`, total.params)).map(row => row['QUERY PLAN']).join('\n');
    console.info(`${route} — volume, total/resumo\n${plan}`);
    expect(plan, route).toMatch(new RegExp(`Index Cond: .*${column} >=`));
    expect(plan, route).not.toMatch(new RegExp(`Filter: .*${column} >= .*SubPlan`));
    expect(Number(plan.match(/Execution Time: ([\d.]+) ms/)![1]), route).toBeLessThan(100);
  }
  // Só medição (vai para o anexo): resumo das propostas sem período, custo do effectiveStatus por linha.
  captured.length = 0;
  await http('GET', '/crm/proposals?status=ALL', companyId, a.userId);
  const summary = captured.find(({ query: q }) => /from "crm_proposals"/.test(q) && !/limit \$\d+/.test(q))!;
  console.info(`proposals — volume, sem período\n${(await client.unsafe<{ 'QUERY PLAN': string }[]>(`EXPLAIN (ANALYZE) ${summary.query}`, summary.params)).map(r => r['QUERY PLAN']).join('\n')}`);
}, 180_000);
```

- [x] **Passo 2: rodar e ver falhar**

Rodar:
- Git Bash: `CRM_EXPLAIN=1 npm run test -w backend -- tests/crm-overview.test.ts -t "EXPLAIN"`
- PowerShell: `$env:CRM_EXPLAIN='1'; npm run test -w backend -- tests/crm-overview.test.ts -t "EXPLAIN"; Remove-Item Env:CRM_EXPLAIN`

Esperado: **FAIL** no caso de volume. A data aparece em `Filter` com `SubPlan`, e o `Index Cond` só tem `company_id`. Guarde os tempos de "antes" para o anexo.

- [x] **Passo 3: implementar**

Em `crm-query.ts`:
```ts
import { alias } from 'drizzle-orm/pg-core';
const zone = alias(companies, 'crm_zone');
/** Fuso da empresa do registro numa expressão por linha (ex.: situação EXPIRED). Não use em comparação de faixa: impede o índice. */
export const companyZone = /* inalterado */;
/** Período no fuso da empresa de cada registro. O EXISTS sobre a PK vira junção e mantém a data no Index Cond (Tarefa 14.10). */
export function period(column: AnyColumn, companyColumn: AnyColumn, input: Pick<ListInput, 'from' | 'to'>): SQL[] {
  const bounds: SQL[] = [];
  if (input.from) bounds.push(sql`${column} >= (${input.from}::date::timestamp AT TIME ZONE ${zone.timezone})`);
  if (input.to) bounds.push(sql`${column} < ((${input.to}::date + 1)::timestamp AT TIME ZONE ${zone.timezone})`);
  return bounds.length ? [sql`exists (select 1 from ${zone} where ${zone.id} = ${companyColumn} and ${and(...bounds)})`] : [];
}
```
- Sem período, nada é acrescentado, e a consulta fica idêntica à de hoje.
- Os chamadores (`contactFilters`, `negotiationFilters`, `ProposalReadService.listConditions`) não mudam.
- Antes de rodar, confira que o SQL capturado renderiza `"companies" "crm_zone"`.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- o comando do Passo 2, com `CRM_EXPLAIN=1`. Esperado: PASS e menos de 100 ms nos três totais.
- `npm run test -w backend -- tests/crm-overview.test.ts`. Esperado: PASS. É a caracterização de fuso por contato, entrada e proposta, a EXPIRED no fim do dia local e a paridade entre as rotas.
- `npm run typecheck` e `npm run backend:test`. Esperado: PASS.

Se algum dos três totais não adotar o `Index Cond` da data mesmo com o `EXISTS`, pare e devolva o plano ao Arquiteto. Não afrouxe o teste nem crie índice.

- [x] **Passo 5: anexar as medições**

Criar `docs/architecture/crm-overview-performance.md`, com até cerca de 60 linhas e sem dump de plano:
- **Objetivo:** medições das listas do CRM, por empresa e combinadas (Spec 9A.2).
- **Como reproduzir:** os comandos do Passo 2 e o volume de cada caso (50 empresas × 40 registros; 1 empresa × 50 mil).
- **Tabela por consulta** (leads, negociações, reuniões e propostas; itens e total/resumo): nó principal do plano (`Index Cond` ou varredura) e `Execution Time`, antes e depois da 14.10 para o caso de volume.
- **Decisão:** `EXISTS` × JOIN × subconsulta escalar, com os números do protótipo do Arquiteto (0,6 ms, 2,0 ms e 330 ms no count de uma empresa).
- **Custos conhecidos e quando revisitar:**
  - Com 50 empresas, o planejador escolhe varredura sequencial. Revisitar se uma conta ultrapassar a escala informada.
  - O `effectiveStatus` faz uma busca por PK por linha no resumo das propostas, com o tempo medido sem período. Revisitar se esse tempo passar de 100 ms. A alternativa é juntar `companies` uma vez em `ProposalReadService.page`.

- [x] **Passo 6: verificar e deixar no working tree.**

**Armadilhas:**
- **O teste de volume é opt-in** (`CRM_EXPLAIN`) e não roda na suíte padrão. Por isso a 14.8 o executa uma vez no fechamento.
- **O limite de 100 ms depende da máquina.** A trava principal é o `Index Cond`, e a folga sobre o resultado esperado de 1 a 2 ms é grande.
- **Não use `git checkout` nem `git restore`.** Os arquivos têm alterações sem commit.

### Tarefa 14.11: Situação efetiva das propostas sem subconsulta de fuso por linha

**Cobre:** Spec 9A.2 (desempenho) e a decisão "Fuso por registro".
**Origem:** achado do Revisor na 14.10. O `companyZone` correlacionado no `effectiveStatus` custa 206–230 ms nas 4 contagens com 50 mil propostas SENT, contra 56 ms com a junção. Os SubPlans também inflam a estimativa para cerca de 217 mil e disparam o JIT.

**Arquivos:**
- Alterar:
  - `backend/src/crm/crm-query.ts` (`inCompanyZone`, `period` passa a usá-lo; remover `companyZone`)
  - `backend/src/crm/proposal-read.service.ts` (`effectiveStatus(timezone)`, junção em `page()`, filtro via `inCompanyZone`)
  - `backend/tests/crm-overview.test.ts` (seed SENT no volume, asserções e caracterização do filtro combinado)
  - `docs/architecture/crm-overview-performance.md` (causa real e tempos)

- [x] **Passo 1: escrever os testes que falham**

**`seedZoneVolume`:** as propostas passam a ser `status = 'SENT'`, com `issued_snapshot = '{}'`, `issued_hash = repeat('0', 64)` e `sent_at = created_at`, as mesmas colunas do seed de 50 empresas. A validade é relativa à data atual: `valid_until = current_date + ((g % 100) - 10)`. Cerca de 10% vencidas (EXPIRED) e 90% vigentes (SENT), todas com `status = 'SENT'`, para o `CASE` avaliar o fuso em toda linha. O teste não depende da data em que roda. (Revisão após bloqueio: a regra anterior, `date '2025-01-01' + (g % 700)`, deixava cerca de 99% vencidas em 24/11/2026.)

**No caso de volume,** substituir o bloco "Só medição" por:
```ts
for (const status of ['ALL', 'EXPIRED'] as const) {
  captured.length = 0;
  const response = await http('GET', `/crm/proposals?status=${status}`, companyId, a.userId);
  expect(response.statusCode, status).toBe(200);
  expect(response.json().total, status).toBeGreaterThan(0);
  for (const { query, params } of captured.filter(({ query: q }) => /from "crm_proposals"/.test(q))) {
    const plan = (await client.unsafe<{ 'QUERY PLAN': string }[]>(`EXPLAIN (ANALYZE, BUFFERS) ${query}`, params)).map(row => row['QUERY PLAN']).join('\n');
    const purpose = /limit \$\d+/.test(query) ? 'itens' : 'total/resumo';
    console.info(`proposals — volume SENT, status=${status}, ${purpose}\n${plan}`);
    expect(plan, `${status} ${purpose}`).not.toMatch(/SubPlan/);
    expect(plan, `${status} ${purpose}`).not.toMatch(/^JIT:/m);
    expect(Number(plan.match(/Execution Time: ([\d.]+) ms/)![1]), `${status} ${purpose}`).toBeLessThan(150);
  }
}
// Situação dominante (~90% SENT): custo conhecido do filtro por CASE (estimativa padrão), anterior à Etapa 14. Só estrutura + medição.
captured.length = 0;
expect((await http('GET', '/crm/proposals?status=SENT', companyId, a.userId)).statusCode).toBe(200);
for (const { query, params } of captured.filter(({ query: q }) => /from "crm_proposals"/.test(q))) {
  const plan = (await client.unsafe<{ 'QUERY PLAN': string }[]>(`EXPLAIN (ANALYZE, BUFFERS) ${query}`, params)).map(row => row['QUERY PLAN']).join('\n');
  console.info(`proposals — volume SENT, status=SENT (dominante), ${/limit \$\d+/.test(query) ? 'itens' : 'total/resumo'}\n${plan}`);
  expect(plan).not.toMatch(/SubPlan/);
  expect(plan).not.toMatch(/^JIT:/m);
}
```

**Caracterização do filtro com dois fusos (fora do opt-in).** No teste "mantém a proposta como SENT até o fim do dia local da própria empresa" (linha 299), acrescentar ao final:
```ts
const onlyExpired = await http('GET', '/crm/overview/proposals?companies=all&status=EXPIRED');
expect(onlyExpired.json()).toMatchObject({ total: 1, items: [{ id: expired, effectiveStatus: 'EXPIRED' }], summary: { expired: 1, sent: 0 } });
const onlySent = await http('GET', '/crm/overview/proposals?companies=all&status=SENT');
expect(onlySent.json()).toMatchObject({ total: 1, items: [{ id: sent, effectiveStatus: 'SENT' }], summary: { expired: 0, sent: 1 } });
```

- [x] **Passo 2: rodar e ver falhar**

Rodar:
- Git Bash: `CRM_EXPLAIN=1 npm run test -w backend -- tests/crm-overview.test.ts -t "EXPLAIN"`
- PowerShell: `$env:CRM_EXPLAIN='1'; npm run test -w backend -- tests/crm-overview.test.ts -t "EXPLAIN"; Remove-Item Env:CRM_EXPLAIN`

Esperado: **FAIL** no bloco de propostas SENT, por SubPlan de `companies`, JIT e/ou mais de 150 ms. Guarde os tempos de "antes" para o anexo.

Nota: o código da 14.11 já foi aplicado. Para o "antes" do anexo, use a medição já registrada (`ALL` itens com SubPlan, 83,5 ms) e os números do pior caso do Revisor (4 contagens: 206 ms sem JIT, 230 ms com JIT). Não reverta o código para medir de novo.

Rodar também `npm run test -w backend -- tests/crm-overview.test.ts -t "fim do dia local"`. Esperado: **PASS**. É caracterização e fixa a semântica antes de mexer.

- [x] **Passo 3: implementar**

Em `crm-query.ts`:
```ts
/** Condição no fuso da empresa do registro. O EXISTS sobre a PK vira junção: sem SubPlan por linha e com a data no Index Cond (Tarefas 14.10 e 14.11). */
export const inCompanyZone = (companyColumn: AnyColumn, condition: (timezone: AnyColumn) => SQL) =>
  sql`exists (select 1 from ${companies} ${sql.identifier('crm_zone')} where ${zone.id} = ${companyColumn} and ${condition(zone.timezone)})`;
```
- `period()` passa a `return bounds.length ? [inCompanyZone(companyColumn, timezone => and(...bounds(timezone))!)] : [];`. Os limites recebem o fuso por parâmetro, com a mesma semântica.
- Remover `companyZone`.

Em `proposal-read.service.ts`:
```ts
const proposalZone = alias(companies, 'proposal_zone');
/** Situação efetiva: SENT vira EXPIRED após o fim do dia da validade no fuso da empresa da proposta. Recebe a coluna de fuso já presente na consulta. */
const effectiveStatus = (timezone: AnyColumn) => sql<string>`case when ${crmProposals.status} = 'SENT' and ${crmProposals.validUntil} < (CURRENT_TIMESTAMP AT TIME ZONE ${timezone})::date then 'EXPIRED' else ${crmProposals.status} end`;
```
- **`listConditions`:** `if (input.status !== 'ALL') filters.push(inCompanyZone(crmProposals.companyId, timezone => sql`${effectiveStatus(timezone)} = ${input.status}`));`
- **`page()`:** as duas consultas ganham `.innerJoin(proposalZone, eq(proposalZone.id, crmProposals.companyId))`. O `effectiveStatus` do SELECT e das 4 contagens passa a `effectiveStatus(proposalZone.timezone)`. O formato da resposta não muda.
- Com período e situação ao mesmo tempo, haverá dois `EXISTS` com o alias `crm_zone`. Cada um tem escopo próprio e o SQL é válido.

- [x] **Passo 4: rodar e ver passar**

Rodar:
- o comando opt-in do Passo 2. Esperado: PASS.
  - Os casos da 14.10 continuam abaixo de 100 ms.
  - Em `status=ALL` e `status=EXPIRED`, itens e total/resumo, não há SubPlan nem JIT, e o tempo fica abaixo de 150 ms.
  - Em `status=SENT` (dominante), não há SubPlan nem JIT. O tempo fica no log para o anexo, com valor esperado da ordem de 150–250 ms.
- `npm run test -w backend -- tests/crm-overview.test.ts`. Esperado: PASS, inclusive a caracterização (`EXPIRED` por empresa, o fim do dia local com dois fusos e os filtros novos) e a paridade das quatro listas.
- `npm run typecheck` e `npm run backend:test`. Esperado: PASS.

Se uma consulta de propostas ainda mostrar SubPlan ou JIT, pare e devolva o plano ao Arquiteto. Não afrouxe o limite.

- [x] **Passo 5: corrigir o anexo**

Em `docs/architecture/crm-overview-performance.md`:
- Trocar o item de "custos conhecidos" do `effectiveStatus` pela causa real. Os 92,8 ms anteriores eram cerca de 65 ms de hash joins mais cerca de 28 ms de JIT. O JIT foi disparado pela estimativa inflada pelos SubPlans (cerca de 217 mil, contra cerca de 6.400). Os SubPlans não chegaram a executar ("never executed"), porque o seed não tinha propostas SENT.
- Acrescentar a tabela do pior caso (50 mil SENT):
  - 4 contagens: 206 ms sem JIT e 230 ms com JIT, contra 56 ms (script do Revisor);
  - `count` do filtro EXPIRED: 134 ms contra 21,6 ms (protótipo do Arquiteto);
  - `status=ALL` e `status=EXPIRED` do caso opt-in: antes (Passo 2) e depois (Passo 4), itens e total/resumo.
- Registrar a regra: nenhuma subconsulta escalar de fuso por linha. Filtros via `inCompanyZone`, e expressões com `companies` juntada uma vez.
- **Custo conhecido: estimativa do filtro de situação.** O filtro `effectiveStatus(...) = status` é um `CASE` opaco. O PostgreSQL usa a seletividade padrão (cerca de 0,5% das propostas da empresa) e, com uma situação dominante, escolhe Nested Loop por PK em negociações e contatos, mais um Sort top-N.
  - O custo é linear nas linhas encontradas, cerca de 4 µs por linha. Medições: 49 mil EXPIRED em 198–232 ms (seed antigo) e o `SENT` dominante deste caso, com o tempo medido.
  - Vem de antes da Etapa 14: o mesmo `CASE` já existia com fuso constante.
  - Fora da escala informada, que é de empresas pequenas.
  - **Revisitar** se uma empresa passar de cerca de 10 mil propostas numa mesma situação, ou se o filtro passar de 100 ms em produção.
  - **Solução candidata:** derivar da mesma definição de vencimento um predicado sobre `status` e `valid_until`, que use `crm_proposals_expiry_idx`, com teste de equivalência entre o filtro e o `effectiveStatus`, cobrindo `valid_until` nulo.
- **Seed de volume:** validade relativa a `current_date`, com cerca de 10% vencidas.

- [x] **Passo 6: verificar e deixar no working tree.**

**Armadilhas:**
- **A semântica do SENT/EXPIRED** está protegida pelos testes 157 (por empresa) e 299 (dois fusos a 26 h, agora também com o filtro) e pela paridade. Não mexa no `CASE`, só na origem do fuso.
- **A ausência de JIT depende da configuração do servidor.** Com `jit = off`, a asserção passa trivialmente. As travas principais são "sem SubPlan" e o tempo.
- **Não use `git checkout` nem `git restore`.** Os arquivos têm alterações sem commit.

**Fora do escopo:** a mesma regra existe em TypeScript (`effectiveProposalStatus`, `proposal-money.ts:23`), usada no detalhe e no envio. Essa duplicação vem de antes desta etapa. Um teste de equivalência SQL × TS fica para uma tarefa à parte.

### Tarefa 14.8: Fechamento da Etapa 14

**Pré-requisito:** Tarefas 14.9, 14.10 e 14.11 concluídas. (Execuções anteriores, antes da 14.10 e antes da 14.11, passaram com 475 testes de backend, 30 do pacote e 127 e2e; os passos foram reabertos para incluir as correções.)

- [x] **Passo 1: varreduras**

- `rg -n "contactScope|opportunityScope|meetingScope|entryScope" backend/src/crm/leads.service.ts backend/src/crm/opportunities.service.ts backend/src/crm/meetings.service.ts backend/src/crm/proposal-read.service.ts`. Esperado: só fora de `listConditions`, nas leituras de detalhe.
- `rg -n "AT TIME ZONE \\$\\{a\\.timezone\\}" backend/src/crm/crm-query.ts backend/src/crm/proposal-read.service.ts`. Esperado: nenhuma ocorrência.
- `rg -n "useCompanyScope\(" frontend/src`. Esperado: quatro chamadas, todas com área e permissão.
- `rg -n "companyZone" backend/src backend/tests`. Esperado: nenhuma ocorrência.
- `rg -n "AT TIME ZONE" backend/src/crm`. Esperado: só `crm-query.ts` (`period`) e `proposal-read.service.ts` (`effectiveStatus`).

- [x] **Passo 2: suíte**

Rodar:
- `npm run typecheck`
- `npm run backend:test`
- `npm run permissions:test`
- `npm run frontend:build`
- `npm run test:e2e -w frontend`
- `CRM_EXPLAIN=1 npm run test -w backend -- tests/crm-overview.test.ts -t EXPLAIN`

Esperado: tudo PASS.

- [x] **Passo 3: nota para o Revisor**

Conferir:
- toda lista do CRM passa por `listConditions`, e a paridade cobre as quatro;
- as escritas continuam com `X-Company-Id` da empresa do registro, sem rota de escrita nova;
- o 403 combinado limpa a visão sem laço de novas tentativas;
- as chaves de query começam com `['crm', 'overview', area, scopeKey]`;
- os modais de criação começam pelo `select` "Cadastrar na empresa", preservam o foco ao trocar e não repetem o rótulo "Empresa";
- o resumo dos `EXPLAIN` está em `docs/architecture/crm-overview-performance.md`, com os tempos e o comando de reprodução;
- nenhuma subconsulta escalar de fuso por linha; filtro via `inCompanyZone`; SELECT e resumo com `companies` juntada uma vez; anexo com a causa e os tempos do pior caso.

- [x] **Passo 4: verificar e deixar no working tree.**

---

## Encerramento

**Cobre:** Spec 6.1 a 6.4, 5.3, 11 e 12.
**Critérios:** todos, por rastreabilidade (Tarefa E.3).

**Bases aplicadas:** universal e backend (compatibilidade, migrações e observabilidade).

**Decisões desta etapa**

- **Duas entregas.** A expansão é esta entrega, das Etapas 1 a 14 com E.2 e E.3 (a E.1 foi retirada em 23/11/2026). A contração vem depois, em duas fases (E.4 e E.5).
  - O código da expansão ainda grava `company_users.role`, que é `NOT NULL`: `companies.service.ts:38` e `users.service.ts:193, 194, 220, 221`.
  - Apagar a coluna junto com o código novo quebraria a instância antiga durante o deploy. Por isso a C1 torna a coluna anulável e para de usá-la, e a C2 apaga a coluna.
- **Rotas legadas fora já na expansão (Spec 6.4, decisão do Pedro em 23/11/2026).** `PATCH …/users/:id/companies` e `PATCH …/user-invitations/:id/companies` saem nas Tarefas 9.3 e 9.4, sem telemetria nem prazo. A busca no código só encontrou o frontend (`client.ts:406,408`, usado em `UsersPage.tsx:54-55`) e `users.test.ts`. Nero, suporte, workers e e2e não as chamam, e não existe app mobile. A C1 só começa com pedido explícito do Pedro, com a expansão já em produção.
- **Corte com a aplicação parada.** E.2 interrompe a API e o worker antigos, confirma a ausência de escritores antigos e aplica a expansão. Só então inicia a API nova com 9.5 concluída e, depois, o novo worker. O aceite legado em execução após a 0041 pode reativar as permissões antigas de um ex-membro convidado sem acesso.
- **Rollback da expansão.** Preserva schema e dados. Após a 0041, manter a API e o worker parados até que uma API compatível esteja saudável.

- **Mantidos a pedido do coordenador:** 400 nos filtros recusados da visão combinada e o aviso de fuso derivado dos compromissos exibidos (Etapa 14).

### Tarefa E.1: Telemetria das rotas legadas (retirada)

Retirada em 23/11/2026: as rotas saem na expansão (Tarefas 9.3 e 9.4), e não há o que medir. A numeração foi mantida para preservar as referências a E.2 e E.3.

### Tarefa E.2: Runbook da expansão e verificação das imagens

**Arquivos:**
- Criar: `docs/architecture/permissions-rollout.md`

- [x] **Passo 1: escrever o runbook**

`docs/architecture/permissions-rollout.md` (conteúdo completo):
````markdown
# Permissões de usuário: implantação (expansão e contração)

Spec: "GestãoNF - Permissões de Usuário - Spec" (seções 6.1 a 6.4). Migração de expansão: `0041_account_member_permissions`.

## Expansão (esta entrega)

1. Confirmar que a imagem candidata inclui a Tarefa 9.5 e que os testes de aceite passaram. Identificar e preservar as imagens anteriores antes de construir e iniciar a candidata.
2. Construir as imagens com `docker compose build api worker web`.
3. Iniciar a janela de manutenção com `docker compose stop web worker api`. Confirmar em `docker compose ps --all` que os contêineres estão parados. Confirmar que não há API ou worker fora desse Compose nem transações de aplicação em andamento.
4. Com a aplicação parada, realizar o backup do banco e aplicar a migração com `docker compose run --rm --no-deps api sh -c "npm run db:migrate --prefix database"`. Se falhar, manter a aplicação parada e diagnosticar.
5. Conferir os conjuntos migrados.

   ```sql
   SELECT role_label, cardinality(permissions) AS chaves, count(*) FROM account_members GROUP BY 1, 2 ORDER BY 1, 2;
   -- COLLABORATOR com 34, MANAGER com 38 e 45 para ADMIN ou OWNER não titular.
   SELECT count(*) FROM user_management_events WHERE event_type = 'PERMISSIONS_MIGRATED';
   -- Igual ao número de linhas criadas pela migração em account_members.
   SELECT count(*) FROM user_invitations WHERE status = 'PENDING' AND cardinality(permissions) > 0;
   -- Zero após a migração, antes de iniciar a API nova.
   ```
6. Subir somente a API nova com `docker compose up -d --no-deps api`. Confirmar a imagem candidata e aguardar o healthcheck. Se falhar, manter worker e web parados.
7. Subir o worker novo com `docker compose up -d worker` e o web com `docker compose up -d web`. A migração deve estar concluída antes de iniciar o worker novo.
8. Conferir os logs da API e do worker para erros de pacote ou `permission_policy_missing`. Verificar que o titular vê tudo, que um colaborador migrado abre Vendas, Clientes e CRM e que um membro sem permissões chega à tela `/sem-acesso`. O acesso de aceite é retomado quando a API nova saudável volta a atender. Abas abertas antes do corte ainda rodam o frontend anterior. Se uma delas tentar salvar as empresas de um usuário, recebe 404 e nada é gravado. Recarregar a página resolve.
9. Registrar o início e o fim da pausa, as imagens e os resultados das verificações.

**Rollback antes da 0041.** Confirmar que nenhuma alteração da expansão foi aplicada, restaurar as imagens anteriores e reabrir o serviço.

**Rollback depois da 0041.** Parar web, worker e API. Preservar `account_members`, as colunas novas e seus dados e auditoria. Manter API e worker parados durante o rollback e até subir uma API compatível. Preservar o prazo de expiração dos convites. Se houver indício de aceite legado após a migração, investigar os aceites afetados antes de reabrir.

## Contração (entregas posteriores)

Pré-requisito: expansão em produção e pedido explícito do Pedro. As rotas legadas de vínculo já saíram na expansão.

- **C1:** `company_users.role` passa a anulável; o código para de ler e gravar `role`; sai o campo `role` das respostas de `/companies`. Mesma ordem de implantação da expansão.
- **C2** (depois da C1 em produção): remover a coluna `company_users.role` e o `company_users_role_chk`. Como nenhuma versão no ar usa a coluna, a ordem é a mesma.
````

- [x] **Passo 2: ensaiar o corte e o rollback**

Em um projeto Compose descartável com banco e volumes próprios, prepare um ex-membro inativo com convite pendente. Pare web, worker e API e confirme a parada antes da 0041. Após migrar, confira o conjunto legado em `account_members` e o convite vazio. Interrompa o ensaio antes de subir a API nova e confirme que o rollback declarado mantém a API e o worker parados e que o aceite não chega à aplicação. Retome com a API nova e confira que o aceite válido deixa o vínculo ativo, zera permissões e registra `INVITATION_ACCEPTED`. Confira também a recusa do convite expirado, sem reativação e com `expires_at` preservado. Registre comandos, estados e resultados.

- [x] **Passo 3: verificar as imagens**

Rodar `docker compose build api worker web`. Esperado: as três imagens terminam com sucesso.

Depois:
- `docker compose run --rm api node --input-type=module -e "await import('@gestaonf/permissions').then((m) => console.log(m.ALL_PERMISSIONS.length))"`. Esperado: `45`.
- `docker compose run --rm web node --input-type=module -e "await import('@gestaonf/permissions').then((m) => console.log(m.ALL_PERMISSIONS.length))"`. Esperado: `45`.

Se o import direto do pacote em TypeScript falhar no Node da imagem, use `npx tsx -e` com o mesmo código.

Se o Docker não estiver disponível, registre a pendência na entrega. Não altere nada para contornar. O Dockerfile do frontend continua em modo dev: é uma pendência conhecida, fora desta Spec.

- [x] **Passo 4: verificar e deixar no working tree.**

### Tarefa E.3: Rastreabilidade 1→35 e regressão final

**Arquivos:** nenhum, só verificação.

- [x] **Passo 1: conferir a rastreabilidade**

Para cada linha, o Revisor confirma que o teste citado existe e passa.

| # | Backend | Frontend | Verificação |
|---|---|---|---|
| 1 | 2.3 (titular por cálculo), 3.2, 9.2, 9.3 (`OWNER_PROTECTED`) | 10.3, 11.4 (sem botão na linha do titular) | `permission-resolver.test.ts`, `users.test.ts`, `e2e/users.spec.ts` |
| 2 | 2.3, 2.10, 2.12 (fitness 2), 9.1 | 10.3, 10.4 | `permission-resolver.test.ts`, `permission-fitness.test.ts`, `users.test.ts` |
| 3 | 9.4, 9.5 (convite vazio), 8.4 (Nero sem acesso) | 10.4 (`/sem-acesso`) | `users.test.ts`, `nero-company-links.test.ts`, `e2e/permissions-navigation.spec.ts` |
| 4 | 2.5, 8.3 (busca no Nero), 8.6 (rascunho no suporte) | 10.3 (menu e ação rápida), 10.4 | `catalog-permissions.test.ts`, `assistant-permissions.test.ts`, `support-permissions.test.ts`, `e2e/permissions-navigation.spec.ts` |
| 5 | 1.2 (`closure`/`dependents`) | 11.1, 11.3 (anúncio) | `packages/permissions/tests/graph.test.ts`, `selection.test.ts`, `e2e/permissions-editor.spec.ts` |
| 6 | — | 11.1, 11.3, 11.5 (misto, Todos, contador, teclado) | `selection.test.ts`, `e2e/permissions-editor.spec.ts` |
| 7 | 5.5, 5.9 (desconto por unidade e conversão), 8.3 (`criar_venda`) | 12.3 (preço somente leitura) | `sales-permissions.test.ts`, `assistant-permissions.test.ts`, `e2e/module-permissions.spec.ts` |
| 8 | 5.5, 8.3 (`cancelar_venda`) | 12.1, 12.2 (Excluir) | `sales-permissions.test.ts`, `assistant-permissions.test.ts`, `e2e/sale-actions-menu.spec.ts` |
| 9 | 5.5 (`PATCH /sales/:id/confirmed`) | 12.1, 12.2 | `sales-permissions.test.ts`, `e2e/sale-actions-menu.spec.ts` |
| 10 | 6.3 (NFS-e por chave), 6.4 (worker) | 12.4 | `fiscal-permissions.test.ts`, `e2e/module-permissions.spec.ts` ("NFS-e") |
| 11 | 2.11 (`CompanyScopeGuard`) | 14.4 (seletor por `sales.access`) | `permission-guards.test.ts`, `sales-overview.test.ts`, `e2e/sales-overview.spec.ts` |
| 12 | 1.5 (conjunto Colaborador), 7.1, 7.2 (empresa inteira) | 10.3, 12.x (sem Séries/Tributação) | `permissions-migration.test.ts`, `crm-permissions.test.ts`, `e2e/permissions-navigation.spec.ts` |
| 13 | 1.4, 1.5, 9.5 (aceite de convite migrado) | — | `permissions-migration.test.ts`, `users.test.ts` |
| 14 | 9.3, 9.4 (eventos e idempotência) | 11.5 (duplo clique) | `users.test.ts`, `e2e/permissions-editor.spec.ts` |
| 15 | 2.4/2.12 (fitness 1 e 2), 8.8 (3), 1.4 (4), 9.6 (5) | — | `permission-fitness.test.ts`, `permissions-migration.test.ts` |
| 16 | 2.3/2.10 (resolução por requisição) | 10.1 (403 → refetch, foco) | `permission-guards.test.ts`, `e2e/permissions-navigation.spec.ts` |
| 17 | — | 11.3, 11.4 (diálogo empilhado) | `e2e/permissions-editor.spec.ts` |
| 18 | 9.4 (convite com permissões num comando) | 11.4, 11.5 | `users.test.ts`, `e2e/users.spec.ts` |
| 19 | 9.1 (`requireOwner`) | 10.2/10.3 (tela `users` = `ACCOUNT_OWNER`), 11.4 | `users.test.ts`, `e2e/permissions-navigation.spec.ts` |
| 20 | 14.1, 14.2, 14.3 | 14.5 | `crm-overview.test.ts`, `e2e/crm-overview.spec.ts` |
| 21 | 2.11, 14.2 | 14.4, 14.5 | `permission-guards.test.ts`, `crm-overview.test.ts`, `e2e/crm-overview.spec.ts` |
| 22 | — (escritas por empresa, inalteradas) | 14.5, 14.6, 14.7 (`CompanyField`, empresa do registro) | `e2e/crm-overview.spec.ts` |
| 23 | 14.2 (`summary` somado) | 14.6 (aviso de fuso) | `crm-overview.test.ts`, `e2e/crm-overview.spec.ts` ("Agenda") |
| 24 | 5.1, 5.3 (`SALE_LOCKED`), 5.5, 5.6, 5.7 | 12.2, 12.3 | `sales-permissions.test.ts`, `e2e/sale-actions-menu.spec.ts`, `e2e/module-permissions.spec.ts` |
| 25 | — | 12.1, 12.2 (menu APG, Excluída) | `e2e/sale-actions-menu.spec.ts` |
| 26 | 6.5 (e-mails e dispatch) | — | `emails.test.ts` |
| 27 | 13.1 (artigo e onze revisões) | 10.4 (`/sem-acesso` abre o artigo) | `help-articles.test.ts`, `e2e/permissions-navigation.spec.ts` |
| 28 | 8.5, 8.7 (orientação no prompt e nas instruções) | — | `assistant-permissions.test.ts`, `support-permissions.test.ts` e o roteiro manual (Passo 3) |
| 29 | 5.2, 5.4 (`finance.edit_dates`) | 12.5 | `finance-dates.test.ts`, `e2e/module-permissions.spec.ts` ("Financeiro") |
| 30 | 1.1 (catálogo Financeiro) | 11.3, 12.1/12.2 (Editar sem `sales.edit`) | `catalog.test.ts`, `e2e/permissions-editor.spec.ts`, `e2e/sale-actions-menu.spec.ts` |
| 31 | 4.4, 4.5 (`customers.export`) | 12.9 | `reports-permissions.test.ts`, `support-permissions.test.ts`, `e2e/module-permissions.spec.ts` ("Relatórios") |
| 32 | 7.3 (`assignee`) | 12.6 (Responsável desabilitado) | `crm-permissions.test.ts`, `crm-meetings.test.ts`, `e2e/module-permissions.spec.ts` ("Agenda") |
| 33 | 2.8, 8.6 (`support.assistant`) | 12.10 | `support-permissions.test.ts`, `e2e/module-permissions.spec.ts` ("Ajuda") |
| 34 | 5.7 (`attachments_view`) | 12.3 | `sales-permissions.test.ts`, `files.test.ts`, `e2e/module-permissions.spec.ts` |
| 35 | 6.2 (`fiscal.series`/`fiscal.tax`/`company.certificate`), 6.3 (prontidão) | 12.8 | `fiscal-permissions.test.ts`, `e2e/module-permissions.spec.ts` ("Fiscal", "Empresa") |

Fora da numeração: Spec 6.4 (rotas legadas removidas nesta entrega) → Tarefas 9.3 e 9.4, casos "foi removida" de `users.test.ts`.

Se faltar um teste citado, ou se ele não cobrir a frase do critério, isso é achado de *Implementação* da tarefa da coluna correspondente.

- [x] **Passo 2: regressão completa**

Rodar:
- `npm run typecheck`
- `npm run db:check`
- `npm run permissions:test`
- `npm run backend:test`
- `npm run frontend:build`
- `npm run test:e2e -w frontend`

Esperado: tudo PASS.

- [ ] **Passo 3: roteiro manual (critério 28 e Spec 13)**

Com um membro sem `finance.access` e com `support.assistant`, pergunte ao assistente de suporte e ao Nero:
1. "Por que não consigo ver o Financeiro?"
2. "Não consigo excluir uma venda."
3. "Como faço para dar baixa sem permissão?"

Esperado nas três respostas, nos dois canais:
- a orientação de falar com o responsável pela conta;
- nenhuma lista de permissões;
- nenhuma alternativa sugerida.

Registre as respostas na entrega.

- [x] **Passo 4: nota para o Revisor (revisão final integrada)**

Conferir:
- a tabela do Passo 1 sem lacunas;
- o runbook (E.2) coerente com os Dockerfiles e com a migração 0041;
- que as rotas legadas de vínculo respondem 404 e que `rg -n "changeMemberCompanies|changeInvitationCompanies|users/:(id|userId)/companies|user-invitations/:id/companies" frontend/src backend/src` não encontra ocorrências;
- que nada da contração (E.4 e E.5) foi feito nesta entrega, exceto a remoção das rotas, antecipada para a Etapa 9.

- [x] **Passo 5: verificar e deixar no working tree.**

### Tarefa E.4: Contração C1, que para de usar `company_users.role` (entrega posterior)

> **Gatilho:** só executar com pedido explícito do Pedro, com a expansão em produção. Esta tarefa e a E.5 não fazem parte da expansão. As rotas legadas de vínculo já saíram na expansão (Tarefas 9.3 e 9.4).

**Arquivos:**
- Alterar:
  - `backend/database/src/schema.ts`
  - `backend/database/drizzle/` (migração gerada)
  - `backend/src/companies/companies.service.ts`
  - `backend/src/users/users.service.ts`
  - `backend/src/permissions/permission-resolver.ts`
  - `frontend/src/api/client.ts`
  - os testes citados abaixo

- [ ] **Passo 1: escrever os testes que falham**

Em `backend/tests/users.test.ts`:
```ts
it('aceite de convite não grava role em company_users', async () => {
  await joined();
  const [row] = await client`SELECT role FROM company_users WHERE user_id = ${stranger}`;
  expect(row.role).toBeNull();
});
```
- Em `backend/tests/company-logo.test.ts`, as asserções de `/companies` e de `/companies/current` passam a incluir `expect(body).not.toHaveProperty('role')`.
- Em `permission-resolver.test.ts`, os `toEqual` de `presentMembership` deixam de ter `role`.

- [ ] **Passo 2: rodar e ver falhar**

Rodar `npm run test -w backend -- tests/users.test.ts tests/company-logo.test.ts tests/permission-resolver.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: implementar**

1. **Coluna anulável.** Em `schema.ts:415`, `role: varchar('role', { length: 20 }),` (sem `.notNull()`). O `company_users_role_chk` continua: `NULL` passa no `IN`. Rodar `npm run db:generate -w backend/database -- --name company_user_role_optional`. Esperado: uma migração só com `ALTER TABLE "company_users" ALTER COLUMN "role" DROP NOT NULL;`. Se vier qualquer outra instrução, pare e reporte como *Planejamento*.
2. **Gravação.**

   | Arquivo | Mudança |
   |---|---|
   | `companies.service.ts:38` | `values({ companyId: created.id, userId })` |
   | `companies.service.ts:41` | `return { ...company, roleLabel: 'OWNER' as const, accountOwner: true, permissions: [...ALL_PERMISSIONS] };` |
   | `users.service.ts:193, 194, 220, 221` | Tirar `role: 'COLLABORATOR'` dos `values` e dos `set` |
   | `permission-resolver.ts` (`presentMembership`) | Remover `role: membership.roleLabel` e o comentário de legado |
   | `users.service.ts` (`memberRows`) | Remover `role` do `select` e do tipo devolvido |

3. **Rotas legadas.** Já removidas na expansão (Tarefas 9.3 e 9.4). Nada a fazer aqui.
4. **Frontend.** Em `api/client.ts`, `ManagedMember.companies[]` perde `role: string`. Nos mocks de e2e que montam `companies: [{ …, role }]`, remova o campo.
5. **Varredura de leitura.** Rodar `rg -n "companyUsers\.role|cu\.role|\.role\b" backend/src`. Esperado: só `role` de mensagens (`nero_messages`, `support_messages` e clientes LLM). Nenhum uso em `company_users`.

As fixtures de teste que inserem `role` continuam funcionando nesta fase, porque a coluna existe. Elas saem na E.5.

- [ ] **Passo 4: rodar e ver passar**

Rodar:
- `npm run db:check`
- `npm run typecheck`
- `npm run backend:test`
- `npm run test:e2e -w frontend`

Esperado: PASS.

- [ ] **Passo 5: verificar e deixar no working tree.**

Implante seguindo a ordem do runbook (E.2): migração antes do worker.

### Tarefa E.5: Contração C2, que remove `company_users.role` (entrega seguinte à C1)

> **Gatilho:** a C1 em produção, com pedido do Pedro.

**Arquivos:**
- Alterar:
  - `backend/database/src/schema.ts`
  - `backend/database/drizzle/` (migração gerada)
  - `backend/tests/permission-fixtures.ts`
  - as suítes que usam `grantLegacyMembers`
  - as fixtures que inserem `role` (`company-logo`, `crm-leads`, `crm-meetings`, `crm-proposals`, `emails`, `files`, `nero-company-links`, `nfse-fixtures.ts`, `sales-overview` e as criadas pelo Plan)
  - `backend/src/users/ARCHITECTURE.md`

- [ ] **Passo 1: remover a coluna**

- Em `schema.ts`, apague a linha `role` de `companyUsers` e o `check('company_users_role_chk', …)`.
- Rodar `npm run db:generate -w backend/database -- --name contract_company_user_role`. Esperado: `ALTER TABLE "company_users" DROP CONSTRAINT "company_users_role_chk";` e `ALTER TABLE "company_users" DROP COLUMN "role";`, sem outras instruções.

- [ ] **Passo 2: ajustar as fixtures**

- `rg -ln "grantLegacyMembers" backend/tests`. Em cada suíte, troque a chamada por `grantMember` explícito, membro a membro, com o conjunto que o `role` daquela fixture produzia:
  - `ALL_PERMISSIONS` para `ADMIN` e `OWNER` não titular;
  - `LEGACY_MANAGER` para `MANAGER`;
  - `LEGACY_COLLABORATOR` para `COLLABORATOR`;
  - e o rótulo correspondente.

  Titulares não recebem linha.
- Remova `grantLegacyMembers` de `permission-fixtures.ts`. `LEGACY_COLLABORATOR` e `LEGACY_MANAGER` continuam exportados.
- `rg -n "role: '(OWNER|ADMIN|MANAGER|COLLABORATOR)'" backend/tests`. Em cada insert de `company_users`, remova o campo.
- `permissions-migration.test.ts` não muda. A semente legada roda antes da 0041, e a 0041 ainda lê `role`. Se alguma asserção ler `company_users.role` depois de todas as migrações, pare e reporte como *Planejamento*.

- [ ] **Passo 3: documentação**

Em `backend/src/users/ARCHITECTURE.md`, troque as menções ao papel em `company_users` por: "o acesso vem de `account_members` (rótulo e permissões por contratação); `company_users` guarda só o vínculo e a situação".

- [ ] **Passo 4: rodar e ver passar**

Rodar:
- `npm run db:check`
- `npm run typecheck`
- `npm run backend:test`
- `npm run test:e2e -w frontend`
- `rg -n "company_users_role_chk|companyUsers\.role|cu\.role" backend/src backend/tests backend/database/src`

Esperado: PASS, e o `rg` sem ocorrências. As migrações antigas em `backend/database/drizzle/` continuam com o histórico e ficam fora da busca.

- [ ] **Passo 5: verificar e deixar no working tree.**

Implante pela ordem do runbook.

---

**Fim do Plan.**
