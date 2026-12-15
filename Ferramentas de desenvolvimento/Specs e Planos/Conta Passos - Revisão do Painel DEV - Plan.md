---
tipo: plan
projeto: "[[Conta Passos]]"
spec: "[[Conta Passos - Revisão do Painel DEV - Spec]]"
status: pronto para implementar
criado: 2026-12-14
---

# Conta Passos - Revisão do Painel DEV - Plano de implementação

> **Para agentes executores:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** executar as etapas E1 a E5 da Spec "Conta Passos - Revisão do Painel DEV".
- E1: remover funções legadas do `/dev`, corrigir o `.vercelignore` e deixar o menu responsivo.
- E2: corrigir a trilha de segurança, a auditoria de IPs, o motor de alertas e a retenção.
- E3: criar a Central de logs e atualizar Erros, Webhooks e Filas.
- E4: apagar os anexos de bug report e dropar as tabelas.
- E5: remover o Asaas (código, `asaas_subcontas` e colunas), com trava de dados na migração.

**Arquitetura:** monólito Fastify com Prisma. As regras novas ficam em lugar único:
- `services/security.service.ts`: catálogo e gravação de eventos;
- `services/ip-ban.service.ts`: ban e IP confiável;
- `services/alert.service.ts`: avaliador com estado no banco.

Rotas finas validam com Zod. No front (Next.js App Router), o shell do `/dev` ganha `<aside>` no desktop e `<dialog>` no celular; a Central fica em `/dev/logs`, com abas na URL e paginação por cursor.

**Stack:** Node/TypeScript, Fastify 5, Prisma 5, PostgreSQL 16, Redis, BullMQ, Vitest; Next.js 16, React 19, Tailwind 4, Vitest + Testing Library (happy-dom).

**Spec (fonte dos requisitos):** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Conta Passos - Revisão do Painel DEV - Spec.md`. As referências "Spec §x", "Dx" e "Ax.y" apontam para ela.

---

## Regras de execução

1. **Repositório:** `C:\Users\pedro\Documents\GitHub\ContaPassos`. Comandos do backend rodam em `BackEnd/`; os do frontend, em `frontEnd/`.
2. **Commits:** o Implementador **nunca** roda `git add/commit/mv/stash/reset/checkout/push`. Cada tarefa termina num **Checkpoint**, com a mensagem sugerida no padrão do repositório (`Feat:`, `Fix:`, `Delete:`, em português). Pedro faz o commit quando quiser. Todo arquivo criado precisa aparecer no `git status`: antes do checkpoint, `git check-ignore --no-index -v <arquivos criados>` não devolve nada.
3. **Precisa de confirmação explícita de Pedro antes** (o Implementador para e pede):
   - qualquer comando contra produção (`*:production`, migrações, scripts, Redis de produção);
   - `DEL cp:test_runs` em produção;
   - o modo `--executar` do script que apaga anexos do R2;
   - a criação das migrações destrutivas da E4 e da E5.
   
   Deploys são feitos por Pedro.
4. **Next.js 16:** antes de escrever código de front, leia `frontEnd/AGENTS.md` e o guia pertinente em `frontEnd/node_modules/next/dist/docs/`, principalmente sobre `useSearchParams`/Suspense.
5. **Comandos de teste:**
   - BackEnd unitários: `npm test`. Um arquivo: `npx vitest run src/caminho/arquivo.test.ts`.
   - BackEnd build e typecheck: `npm run build`.
   - BackEnd integração (Docker, banco e Redis reais), nesta ordem: `npm run test:docker:up` → `npm run test:docker:migrate` → `npm run test:docker:integration` → `npm run test:docker:down`. Um arquivo: `docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts <arquivo>`.
   - frontEnd: `npm run lint`, `npm test`, `npm run build`. Um arquivo: `npx vitest run src/caminho/arquivo.test.tsx`.
   - **Critério de lint (Spec A1.6), vale para todo "npm run lint ... PASS" deste plano:** o `npm run lint` já sai com exit 1 no HEAD `cbe63f0` (20 erros e 115 avisos preexistentes). PASS significa: (a) o resumo final do `npm run lint` não passa de 20 erros e 115 avisos (depois da Tarefa 3.13: no máximo 12 erros); (b) arquivos criados têm 0 problemas: `git ls-files -o --exclude-standard -- src | grep -E '\.(ts|tsx)$' | xargs npx eslint --max-warnings=0`; (c) nos arquivos modificados, nenhuma mensagem do `npx eslint <arquivo>` cai em linha do `git diff -U0`. Não corrija erros preexistentes fora do escopo da tarefa.
   - **Critério da integração (linha de base), vale para todo "suíte de integração ... Esperado: PASS" deste plano, completa ou parcial:** no HEAD `28505cb` a suíte já falha em 28 arquivos e 260 testes, todos por `Unique constraint failed` em `loteKit.create` (`vinculo.fixtures.ts:139`), fora do escopo deste plano. PASS significa: (a) nenhum teste falha fora da lista de base; (b) todo arquivo de teste criado ou modificado pela etapa passa 100%, rodado pelo comando de um arquivo; (c) a lista de base é a do commit em que a etapa começou, gerada pelo Revisor ou pela sessão principal fora do working tree de Pedro e guardada no scratchpad da etapa como `integracao-base-<commit>.txt`. Extração: `npm run test:docker:integration 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | tee <scratchpad>/integracao-<rótulo>.log`; lista: `grep -E '^ *FAIL ' <log> | sed -E 's/^ *FAIL +//' | sort -u`; comparação: `comm -13 <base> <atual>` vazio. Falha nova em arquivo que a etapa não toca (por exemplo, trabalho paralelo de Pedro) não é corrigida pelo Implementador: vai ao coordenador com a evidência.
6. **Padrões do repositório:**
   - Zod com `detalhesValidacao` (`BackEnd/src/utils/validation-details.js`) e erro `{ error, code, statusCode, details? }`;
   - `dbPrimary()` para leitura que precede escrita;
   - testes de integração como em `BackEnd/src/modules/presskit/__tests__/presskit.integration.test.ts`: `app.inject` e cookie com `generateAccessToken({ sub, tipo })`.
7. **Proibido:** `any`/`as` novos sem validação, `catch` vazio, `setTimeout` para esperar animação, `dangerouslySetInnerHTML` em logs, dependência nova. Única exceção, explícita: as telas Erros, Webhooks e Filas já tipam a resposta da API sem validar (`response.json() as ...`); a Tarefa 3.13/3.14 mantém essa tipagem (`json as ...`, só depois de `res.ok`) e não acrescenta validação, que fica fora do escopo. A Central (`/dev/logs`) valida tudo com Zod.
8. **Forma dos comandos de produção** (`BackEnd/scripts/assert-production-database.mjs`): no shell de Pedro, em `BackEnd/`, `NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run <script>:production`. Sem `NODE_ENV=production` no shell, a guarda recusa. Onde este plano escreve `npm run <script>:production`, use essa forma.

## Mapa de arquivos

| Arquivo | Etapa | Responsabilidade |
|---|---|---|
| `.vercelignore` | E1 | padrões ancorados na raiz |
| `.gitignore` | E1 | negações para `frontEnd/src/app/dev/logs/` e `BackEnd/src/scripts/bug-reports/` |
| `frontEnd/src/app/dev/_components/dev-nav.ts` | E1/E3 | fonte única do menu |
| `frontEnd/src/app/dev/_components/DevNavList.tsx` | E1 | lista de navegação acessível |
| `frontEnd/src/app/dev/_components/DevMobileMenu.tsx` | E1 | botão e `<dialog>` do menu no celular |
| `frontEnd/src/app/dev/layout.tsx` | E1 | gate de auth e shell responsivo |
| `frontEnd/src/app/globals.css` | E1 | animação do dialog |
| `BackEnd/src/services/security.service.ts` | E2 | catálogo, gravação, hash de e-mail e CPF, falha de gravação |
| `BackEnd/src/services/ip-ban.service.ts` (novo) | E2 | regras de ban e IP confiável com auditoria transacional |
| `BackEnd/src/services/alert.service.ts` | E2 | avaliador de alertas com estado no banco |
| `BackEnd/src/services/client-ip.service.ts` | E2 | `canonicalizarIp`, forma única do IP; o XFF é regravado na forma canônica |
| `BackEnd/src/middlewares/ip-ban.middleware.ts` | E2 | snapshot e consulta de bans na forma canônica |
| `BackEnd/src/worker.ts`, `BackEnd/src/server.ts` | E2 | o shutdown espera o avaliador de alertas |
| `BackEnd/src/services/instance.service.ts` | E2 | `getPublishedInstancesMetrics` |
| `BackEnd/prisma/migrations/20261220100000_painel_dev_trilha/migration.sql` | E2 | coluna, índices, índice parcial, limpeza |
| `BackEnd/prisma/scripts/seguranca-remover-emails.sql` | E2 | limpeza pós-rollout |
| `BackEnd/src/modules/dev/logs.routes.ts` (novo) | E3 | API da Central |
| `BackEnd/src/modules/dev/logs-cursor.ts` (novo) | E3 | codificar e decodificar o cursor keyset |
| `frontEnd/src/app/dev/logs/**` (novo) | E3 | UI da Central |
| `frontEnd/src/app/dev/_components/api-dev.ts` (novo) | E3 | leitura JSON com cancelamento e mensagem de erro da API |
| `frontEnd/src/app/dev/queues/_components/FilasBackground.tsx` (novo) | E3 | seções de workers e filas BullMQ |
| `frontEnd/src/hooks/useAutoRefresh.ts` | E3 | polling sem sobreposição e pausado em aba oculta |
| `BackEnd/src/scripts/bug-reports/apagar-anexos.ts` (novo) | E4 | apaga só as chaves listadas |
| `BackEnd/prisma/migrations/20261221100000_remover_bug_reports/migration.sql` | E4 | DROP |
| `BackEnd/src/services/gateway/asaas.gateway.ts` | E5 | apagado |
| `BackEnd/prisma/migrations/20261222100000_remover_asaas/migration.sql` | E5 | trava de dados e DROP do Asaas |

---

## Fase 0 — Verificações pré-implementação (só leitura)

### Tarefa 0.1: registrar as verificações V2 a V6

V1 já está verificada: `DISABLE_WORKERS=true` no web e `false` no Workers.

- [ ] **V2.** Pedro abre o deploy atual do frontend na Vercel, aba **Source**, e confere se `frontEnd/src/app/dev/workers/` está ausente. Registre: confirmado ou não.
- [ ] **V3.** Pedro procura nos logs do serviço Backend do Railway por `[Webhook MP] Assinatura` e diz se o campo `ip` é público (do remetente) ou interno (10.x, 100.64.x, 172.16–31.x). Se for interno, registre como limitação na E2 (o evento sai com esse IP). Não bloqueia.
- [ ] **V4.** Pedro roda em produção, só leitura (cliente SQL ou `node script\trocas.mjs consultar` do Sebastian):
  ```sql
  SELECT date_trunc('day', "timestamp") AS dia, count(*) FROM security_events GROUP BY 1 ORDER BY 1;
  SELECT event, count(*) FROM security_events GROUP BY 1 ORDER BY 2 DESC;
  SELECT pg_size_pretty(pg_total_relation_size('security_events')) AS tamanho;
  ```
  Projeção: (média diária × 190) e (tamanho ÷ dias existentes × 190). **Se a projeção passar de 1 GB, pare e informe Pedro antes da Tarefa 2.9.**
- [ ] **V5.** `SELECT alert, count(*) FROM incidents WHERE resolved_at IS NULL GROUP BY alert;` Registre. A migração da Tarefa 2.5 fecha os duplicados.
- [ ] **V6.** Pedro confirma que `R2_BUCKET` de produção é o bucket público e que `<R2_PUBLIC_BASE_URL>/bug-reports/kit.jpeg` responde 200 no navegador.
- [ ] **Checkpoint:** os resultados vão para o relatório da etapa. Não há código.

---

## Etapa E1 — Remoções, `.vercelignore`, rota de correção e sidebar

### Tarefa 1.1: ancorar o `.vercelignore`

**Arquivos:** modificar `.vercelignore` (raiz).

- [ ] **Passo 1:** substitua o bloco final (de `BackEnd/` até `artifacts/`) por:
  ```
  /BackEnd/
  /database/
  /workers/
  /docs/
  /logs/
  /backups/
  /exports/
  /artifacts/
  ```
  As linhas anteriores (`.git/` … `**/*.tsbuildinfo`) não mudam.
- [ ] **Passo 2:** confira com o git, que segue a mesma semântica gitignore:
  ```bash
  git ls-files -i -c --exclude-from=.vercelignore | grep -c "^frontEnd/src/app/dev/"
  git ls-files -i -c --exclude-from=.vercelignore | grep -c "^BackEnd/"
  ```
  Esperado: `0` na primeira linha e um número maior que 600 na segunda. Antes da correção, a primeira devolvia `1` (`frontEnd/src/app/dev/workers/page.tsx`), o que comprova a causa do 404.
- [ ] **Checkpoint:** `Fix: Ancora o .vercelignore na raiz (paginas /dev/workers e /dev/logs sumiam do deploy)`.

### Tarefa 1.1b: negações estreitas no `.gitignore` (Spec E1.1b, A1.7)

**Arquivos:** modificar `.gitignore` (raiz).

- [ ] **Passo 1: teste que falha.** Os dois comandos devolvem as linhas `.gitignore:27:logs/` e `.gitignore:74:BackEnd/src/scripts/*`:
  ```bash
  git check-ignore --no-index -v frontEnd/src/app/dev/logs/page.tsx frontEnd/src/app/dev/logs/_components/CentralLogs.tsx frontEnd/src/app/dev/logs/_components/__tests__/SegurancaAba.test.tsx
  git check-ignore --no-index -v BackEnd/src/scripts/bug-reports/apagar-anexos.ts BackEnd/src/scripts/bug-reports/__tests__/apagar-anexos.test.ts
  ```
- [ ] **Passo 2:** logo depois da linha `logs/` (bloco `# Logs`), acrescente:
  ```
  # /dev/logs do painel DEV é rota do front, não diretório de log (Spec Revisão do Painel DEV, E1.1b).
  !frontEnd/src/app/dev/logs/
  ```
  No bloco de `BackEnd/src/scripts/*`, depois de `!BackEnd/src/scripts/uploads/`, acrescente:
  ```
  !BackEnd/src/scripts/bug-reports/
  ```
  Não ancore `logs/`, porque isso passaria a versionar `BackEnd/logs/`.
- [ ] **Passo 3:** os dois comandos do Passo 1 não devolvem nada (exit 1). E este devolve as 3 linhas, porque esses caminhos continuam ignorados:
  ```bash
  git check-ignore --no-index -v BackEnd/logs/x.log logs/x.log BackEnd/src/scripts/merge-contas-anny.ts
  ```
- [ ] **Checkpoint:** junto com a Tarefa 1.1: `Fix: Ancora o .vercelignore e libera /dev/logs e scripts/bug-reports no .gitignore`.

### Tarefa 1.2: remover Bugs (código), mantendo as tabelas até a E4

**Arquivos:**
- Apagar: `frontEnd/src/app/relatar-bug/` (pasta inteira), `frontEnd/src/app/dev/bug-reports/` (pasta inteira), `BackEnd/src/modules/bug-reports/` (pasta inteira).
- Modificar:
  - `BackEnd/src/app.ts`: o import da linha 70 e `app.register(bugReportsRoutes, ...)` da linha 223;
  - `BackEnd/src/modules/dev/dev.routes.ts`: linha 16 (import `bugReportsService`), linhas 19-24 (`BUG_REPORT_STATUSES`, `isBugReportStatus`) e linhas 270-444 (as 4 rotas `/bug-reports*`);
  - `BackEnd/src/services/rate-limit-policies.ts`: a linha 38 (`bugReport: {...}`) e a linha 107 (`'POST /api/bug-reports': ...`);
  - `BackEnd/src/services/__tests__/rate-limit-policies.test.ts`: a asserção da linha 22;
  - `BackEnd/src/services/__tests__/rate-limit-paridade.integration.test.ts`: a linha 25;
  - `BackEnd/src/lib/__tests__/sharp-pipelines.test.ts`: o `it('bug report ...')` da linha 56, com o corpo;
  - `frontEnd/src/app/dev/layout.tsx`: o item de menu da linha 20, que será substituído na Tarefa 1.6;
  - `BackEnd/prisma/schema.prisma`: acima de `enum BugReportStatus` (~2044), `model BugReport` (~2051) e `model BugReportAttachment` (~2079), adicione `/// Removido do código na E1; DROP na E4 (Spec Revisão do Painel DEV)`. **Não remova os modelos nem as relações de `Usuario` (linhas 65-66). Não gere migração.**

- [ ] **Passo 1:** apague as pastas e as linhas listadas.
- [ ] **Passo 2:** `cd BackEnd && npm run build`. Esperado: sucesso, sem erros de import.
- [ ] **Passo 3:** `npm test`. Esperado: PASS.
- [ ] **Passo 4:**
  ```bash
  git grep -n -i "bug-report\|bugReport\|relatar-bug" -- BackEnd/src frontEnd/src
  ```
  Esperado: nenhuma linha (A1.1).
- [ ] **Passo 5:** `cd BackEnd && npx prisma validate && git diff -U0 prisma/schema.prisma`. Esperado: validação OK, e o diff só tem as 3 linhas `///` adicionadas. Nenhuma pasta nova em `prisma/migrations/`.
- [ ] **Checkpoint:** `Delete: Remove o relato de bugs (formulario publico, modulo e painel DEV); tabelas saem na E4`.

### Tarefa 1.3: remover Relatório, Testes k6, Workers e a rota de correção

**Arquivos:**
- Apagar: `frontEnd/src/app/dev/financeiro/`, `frontEnd/src/app/dev/testes/`, `frontEnd/src/app/dev/workers/`.
- Modificar `BackEnd/src/modules/dev/dev.routes.ts`. Use os números de linha **originais**; depois da 1.2 eles mudam, então localize pelo comentário de cada rota:
  - `// GET /api/dev/workers` até o fim da rota (orig. 707-727);
  - `// GET /api/dev/financeiro ...` (orig. 825-893);
  - `// POST /api/dev/testes ...`, `// GET /api/dev/testes ...` e `// DELETE /api/dev/testes/:id ...` (orig. 973-1040);
  - o bloco `/** POST /api/dev/fix/reprocessar-pedidos-aprovados ... */` e a rota (orig. 1042-1165);
  - os imports que sobrarem sem uso (`mpGateway`, `confirmarOuReparar` e os demais que o `tsc`/lint apontar).
- Modificar `BackEnd/src/services/alert.service.ts:129`: `action: 'Verifique /dev/queues e os logs do servico Workers no Railway'`.

- [ ] **Passo 1:** apague.
- [ ] **Passo 2:** `cd BackEnd && npm run build && npm test`. Esperado: PASS.
- [ ] **Passo 3:**
  ```bash
  git grep -n "dev/financeiro\|dev/testes\|dev/workers\|cp:test_runs\|reprocessar-pedidos" -- BackEnd/src frontEnd/src
  ```
  Esperado: só as entradas de `frontEnd/src/app/dev/layout.tsx`, que saem na Tarefa 1.6 (A1.2 é conferido de novo lá).
- [ ] **Checkpoint:** `Delete: Remove Relatorio, Testes k6, Workers e a rota de correcao do painel DEV`.

### Tarefa 1.4: fonte única do menu e lista de navegação

**Arquivos:**
- Criar `frontEnd/src/app/dev/_components/dev-nav.ts`
- Criar `frontEnd/src/app/dev/_components/DevNavList.tsx`
- Teste: `frontEnd/src/app/dev/_components/__tests__/DevNavList.test.tsx`

- [ ] **Passo 1: teste que falha**
```tsx
// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DevNavList } from "../DevNavList";
import { isItemAtivo } from "../dev-nav";

afterEach(cleanup);

describe("DevNavList", () => {
  it("marca só o item ativo com aria-current", () => {
    render(<DevNavList pathname="/dev/errors" />);
    expect(screen.getByRole("link", { name: "Erros" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBeNull();
  });
  it("não confunde prefixo de outro item", () => {
    expect(isItemAtivo("/dev/errors/abc", "/dev/errors")).toBe(true);
    expect(isItemAtivo("/dev/errorsx", "/dev/errors")).toBe(false);
  });
  it("não lista as telas removidas", () => {
    render(<DevNavList pathname="/dev/overview" />);
    for (const nome of ["Bugs", "Workers", "Relatório", "Testes k6"]) {
      expect(screen.queryByRole("link", { name: nome })).toBeNull();
    }
  });
});
```
- [ ] **Passo 2:** `cd frontEnd && npx vitest run src/app/dev/_components/__tests__/DevNavList.test.tsx`. Esperado: FAIL (módulo não existe).
- [ ] **Passo 3: `dev-nav.ts`** (os paths são os mesmos de `layout.tsx:17-31`)
```ts
export type DevNavItem = { href: string; label: string; icon: string };
export type DevNavGroup = { grupo: string; itens: DevNavItem[] };

// Paths SVG copiados do menuItems original de layout.tsx.
const ICON = {
  overview: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
  performance: "M13 10V3L4 14h7v7l9-11h-7z",
  erros: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
  pagamentos: "M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z",
  webhooks: "M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  filas: "M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10",
  seguranca: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z",
  acessosAdmin: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622z",
  presskit: "M3 7h7l2 2h9v10H3V7zm0-2h7l2 2",
  incidentes: "M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9",
  cache: "M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4",
} as const;

// Fonte única do menu do console DEV (aside no desktop e <dialog> no celular).
export const devNav: DevNavGroup[] = [
  {
    grupo: "Monitoramento",
    itens: [
      { href: "/dev/overview", label: "Overview", icon: ICON.overview },
      { href: "/dev/performance", label: "Performance", icon: ICON.performance },
      { href: "/dev/errors", label: "Erros", icon: ICON.erros },
      { href: "/dev/payments", label: "Pagamentos", icon: ICON.pagamentos },
      { href: "/dev/webhooks", label: "Webhooks", icon: ICON.webhooks },
      { href: "/dev/queues", label: "Filas", icon: ICON.filas },
      { href: "/dev/cache", label: "Cache/Redis", icon: ICON.cache },
    ],
  },
  {
    grupo: "Segurança e acessos",
    itens: [
      // Até a E3: Segurança e Incidentes. Na Tarefa 3.12 os dois viram "Central de logs".
      { href: "/dev/security", label: "Segurança", icon: ICON.seguranca },
      { href: "/dev/incidents", label: "Incidentes", icon: ICON.incidentes },
      { href: "/dev/admin-access", label: "Acessos Admin", icon: ICON.acessosAdmin },
      { href: "/dev/presskit-access", label: "Acessos Presskit", icon: ICON.presskit },
    ],
  },
];

export function isItemAtivo(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
```
- [ ] **Passo 4: `DevNavList.tsx`**
```tsx
"use client";
import Link from "next/link";
import { devNav, isItemAtivo } from "./dev-nav";

type Props = { pathname: string; onNavigate?: () => void };

export function DevNavList({ pathname, onNavigate }: Props) {
  return (
    <nav aria-label="Console DEV" className="flex-1 space-y-5 px-3 py-4">
      {devNav.map((grupo) => (
        <div key={grupo.grupo}>
          <h2 className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">{grupo.grupo}</h2>
          <ul className="space-y-1">
            {grupo.itens.map((item) => {
              const ativo = isItemAtivo(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={ativo ? "page" : undefined}
                    onClick={onNavigate}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      ativo ? "bg-emerald-500/10 text-emerald-400" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    }`}
                  >
                    <svg aria-hidden="true" className="h-4 w-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                    </svg>
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
```
- [ ] **Passo 5:** rode o teste do Passo 2. Esperado: PASS.
- [ ] **Checkpoint:** junto com a Tarefa 1.6.

### Tarefa 1.5: menu do celular com `<dialog>` nativo

Precedente no repositório: `frontEnd/src/app/atleta/perfil/_components/ExcluirContaDialog.tsx` usa `<dialog>` com `showModal()`.

**Arquivos:**
- Criar `frontEnd/src/app/dev/_components/DevMobileMenu.tsx`
- Modificar `frontEnd/src/app/globals.css`, acrescentando no fim
- Teste: `frontEnd/src/app/dev/_components/__tests__/DevMobileMenu.test.tsx`

- [ ] **Passo 1: teste que falha**
```tsx
// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DevMobileMenu } from "../DevMobileMenu";

let mudancaMedia: ((e: { matches: boolean }) => void) | null = null;
let desktop = false;
beforeEach(() => {
  mudancaMedia = null;
  desktop = false;
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    matches: desktop,
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => { mudancaMedia = fn; },
    removeEventListener: vi.fn(),
  })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const botao = () => screen.getByRole("button", { name: "Abrir menu" });
const dialogo = () => document.getElementById("dev-menu") as HTMLDialogElement;

describe("DevMobileMenu", () => {
  it("abre pelo botão e reflete aria-expanded", () => {
    render(<DevMobileMenu pathname="/dev/overview" email="dev@x.test" />);
    expect(botao().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(botao());
    expect(dialogo().open).toBe(true);
    expect(botao().getAttribute("aria-expanded")).toBe("true");
  });
  it("cliques repetidos no botão terminam aberto, sem erro", () => {
    render(<DevMobileMenu pathname="/dev/overview" email="dev@x.test" />);
    fireEvent.click(botao()); fireEvent.click(botao()); fireEvent.click(botao());
    expect(dialogo().open).toBe(true);
  });
  it("fechar (botão, Escape nativo ou link) sincroniza o estado e devolve o foco", () => {
    render(<DevMobileMenu pathname="/dev/overview" email="dev@x.test" />);
    fireEvent.click(botao());
    fireEvent.click(screen.getByRole("button", { name: "Fechar menu" }));
    expect(dialogo().open).toBe(false);
    expect(botao().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(botao());

    fireEvent.click(botao());
    act(() => dialogo().close()); // o Escape nativo termina em close()
    expect(botao().getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(botao());
    fireEvent.click(screen.getByRole("link", { name: "Erros" }));
    expect(dialogo().open).toBe(false);
  });
  it("fecha ao virar desktop e entrega o foco ao layout, não ao botão oculto", () => {
    const onFecharNoDesktop = vi.fn();
    render(<DevMobileMenu pathname="/dev/overview" email="dev@x.test" onFecharNoDesktop={onFecharNoDesktop} />);
    fireEvent.click(botao());
    desktop = true;
    act(() => mudancaMedia?.({ matches: true }));
    expect(dialogo().open).toBe(false);
    expect(onFecharNoDesktop).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(botao());
  });
});
```
- [ ] **Passo 2:** `npx vitest run src/app/dev/_components/__tests__/DevMobileMenu.test.tsx`. Esperado: FAIL.
- [ ] **Passo 3: `DevMobileMenu.tsx`**
```tsx
"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DevNavList } from "./DevNavList";

const DESKTOP = "(min-width: 1024px)";

type Props = { pathname: string; email: string; onFecharNoDesktop?: () => void };

// Menu do console DEV abaixo de lg. O <dialog> modal cuida do foco preso, do Escape e do fundo inerte.
// O estado `aberto` só espelha o dialog: muda ao abrir e no evento `close`, venha ele de onde vier.
export function DevMobileMenu({ pathname, email, onFecharNoDesktop }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const [aberto, setAberto] = useState(false);

  function abrir() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    setAberto(true);
  }

  function fechar() {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
  }

  useEffect(() => {
    const media = window.matchMedia(DESKTOP);
    const aoMudar = (evento: { matches: boolean }) => {
      if (evento.matches && dialogRef.current?.open) dialogRef.current.close();
    };
    media.addEventListener("change", aoMudar);
    return () => media.removeEventListener("change", aoMudar);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-slate-800 bg-slate-900 px-4 lg:hidden">
        <span className="text-sm font-bold uppercase tracking-widest text-emerald-400">DEV Console</span>
        <button
          ref={botaoRef}
          type="button"
          aria-controls="dev-menu"
          aria-expanded={aberto}
          aria-label="Abrir menu"
          onClick={abrir}
          className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </header>
      <dialog
        id="dev-menu"
        ref={dialogRef}
        aria-label="Menu do console DEV"
        className="dev-menu-dialog bg-slate-900 text-slate-100"
        onClose={() => {
          setAberto(false);
          // Spec 9.1: o foco volta ao botão. Se o fechamento veio da troca para ≥1024px, o botão está
          // oculto (lg:hidden) e focus() não teria efeito; o layout decide o destino (o <main>).
          if (window.matchMedia(DESKTOP).matches) onFecharNoDesktop?.();
          else botaoRef.current?.focus();
        }}
        onClick={(evento) => { if (evento.target === evento.currentTarget) fechar(); }}
      >
        <div className="flex h-full flex-col font-mono">
          <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
            <span className="text-sm font-bold uppercase tracking-widest text-emerald-400">DEV Console</span>
            <button
              type="button"
              onClick={fechar}
              aria-label="Fechar menu"
              className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <DevNavList pathname={pathname} onNavigate={fechar} />
          </div>
          <div className="border-t border-slate-800 px-4 py-4">
            <p className="text-xs text-slate-500">{email}</p>
            <Link href="/" onClick={fechar} className="mt-1 block text-xs text-slate-500 hover:text-slate-300">← Site</Link>
          </div>
        </div>
      </dialog>
    </>
  );
}
```
- [ ] **Passo 4: CSS** (acrescentar ao fim de `frontEnd/src/app/globals.css`, fora de `@theme`)
```css
/* Menu do console DEV no celular (Spec 9.1). Só transform e opacity: custo de composição. */
.dev-menu-dialog {
  position: fixed;
  inset: 0 auto 0 0;
  margin: 0;
  padding: 0;
  border: 0;
  height: 100dvh;
  max-height: none;
  width: min(18rem, 85vw);
  max-width: none;
  transform: translateX(-100%);
  opacity: 0;
  transition:
    transform 180ms cubic-bezier(.4, 0, 1, 1),
    opacity 180ms cubic-bezier(.4, 0, 1, 1),
    overlay 180ms allow-discrete,
    display 180ms allow-discrete;
}
.dev-menu-dialog[open] {
  transform: none;
  opacity: 1;
  transition-duration: 250ms;
  transition-timing-function: cubic-bezier(.2, 0, 0, 1);
}
@starting-style {
  .dev-menu-dialog[open] { transform: translateX(-100%); opacity: 0; }
}
.dev-menu-dialog::backdrop {
  background: rgb(0 0 0 / 0.6);
  opacity: 0;
  transition: opacity 180ms linear, overlay 180ms allow-discrete, display 180ms allow-discrete;
}
.dev-menu-dialog[open]::backdrop { opacity: 1; }
@starting-style {
  .dev-menu-dialog[open]::backdrop { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .dev-menu-dialog,
  .dev-menu-dialog[open] {
    transform: none;
    transition: opacity 120ms linear, overlay 120ms allow-discrete, display 120ms allow-discrete;
  }
  @starting-style {
    .dev-menu-dialog[open] { transform: none; opacity: 0; }
  }
}
:root:has(.dev-menu-dialog[open]) { overflow: hidden; }
```
- [ ] **Passo 5:** rode o teste do Passo 2. Esperado: PASS.
- [ ] **Checkpoint:** junto com a Tarefa 1.6.

### Tarefa 1.6: shell responsivo em `layout.tsx`

**Arquivos:** modificar `frontEnd/src/app/dev/layout.tsx`.

- [ ] **Passo 1:**
  - Remova `menuItems` (linhas 16-32).
  - Mantenha `DevUser`, o Effect de `/auth/me` (linhas 40-57), o spinner (59-65) e `if (!user) return null`.
  - Troque o JSX de retorno (linhas 69-106) por:
```tsx
  return (
    <div className="min-h-dvh bg-slate-950 font-mono text-slate-100 lg:flex">
      <aside className="hidden w-56 flex-shrink-0 flex-col overflow-y-auto border-r border-slate-800 bg-slate-900 lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="flex h-16 items-center border-b border-slate-800 px-5">
          <span className="text-sm font-bold uppercase tracking-widest text-emerald-400">DEV Console</span>
        </div>
        <DevNavList pathname={pathname} />
        <div className="border-t border-slate-800 px-4 py-4">
          <p className="text-xs text-slate-500">{user.email}</p>
          <Link href="/" className="mt-1 block text-xs text-slate-600 transition-colors hover:text-slate-400">← Site</Link>
        </div>
      </aside>
      <DevMobileMenu pathname={pathname} email={user.email} onFecharNoDesktop={() => mainRef.current?.focus()} />
      <main ref={mainRef} tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">{children}</main>
    </div>
  );
```
  - Imports: `import { DevNavList } from "./_components/DevNavList";` e `import { DevMobileMenu } from "./_components/DevMobileMenu";`.
  - Acrescente `useRef` ao import de `react` e declare `const mainRef = useRef<HTMLElement>(null);` junto dos outros hooks, no topo do componente, **antes** dos `return` antecipados (spinner e `if (!user) return null`), para não violar a ordem dos hooks. O `<main>` com `tabIndex={-1}` fica fora da ordem de Tab e só recebe foco por código.
- [ ] **Passo 2:** `cd frontEnd && npm test && npm run build`. Esperado: PASS. Lint pelo critério da Regra 5: `dev-nav.ts`, `DevNavList.tsx`, `DevMobileMenu.tsx` e os testes deles com 0 problemas; totais de no máximo 20 erros e 115 avisos.
- [ ] **Passo 3:**
  ```bash
  git grep -n "dev/financeiro\|dev/testes\|dev/workers\|dev/bug-reports" -- frontEnd/src BackEnd/src
  ```
  Esperado: nada (A1.2).
- [ ] **Checkpoint:** `Feat: Menu do console DEV responsivo (aside no desktop, dialog no celular)`.

### Tarefa 1.7: contêiner das telas `/dev` (Spec 9.4)

**Arquivos:** modificar `page.tsx` em `frontEnd/src/app/dev/` nas pastas `overview`, `performance`, `errors`, `payments`, `webhooks`, `queues`, `security`, `incidents`, `cache`, `admin-access`, `presskit-access`.

- [ ] **Passo 1:** em cada arquivo, a classe `p-8` do contêiner raiz vira `p-4 sm:p-6 lg:p-8`. Para localizar: `git grep -n '"p-8' -- frontEnd/src/app/dev`.
- [ ] **Passo 2:** todo `<table` cujo pai não tenha `overflow-x-auto` ganha um `<div className="overflow-x-auto">` em volta. Para localizar: `git grep -n "<table" -- frontEnd/src/app/dev`. Na Performance, só esses dois ajustes: nenhuma mudança de dados ou lógica.
- [ ] **Passo 3:** `npm run build`. Esperado: PASS. Lint pelo critério da Regra 5. As telas tocadas só em padding e wrapper mantêm os erros preexistentes (`no-explicit-any` em cache:21, incidents:17, overview:38-39, security:5, 32, 35 e 36, webhooks:22), e nenhum deles cai em linha alterada.
- [ ] **Passo 4 (manual, com `npm run dev` e login DEV local):**
  - DevTools em 375 px, 768 px e 1280 px. Em 375 px e 768 px, nenhuma rolagem horizontal da página (só dentro das tabelas). O botão de menu aparece abaixo de 1024 px. O aside aparece a partir de 1024 px.
  - Só teclado: Tab até o botão, Enter abre, o foco entra no dialog, Tab circula dentro dele, Escape fecha e o foco volta ao botão.
  - Clique no backdrop fecha. Clique num link navega e fecha.
  - Abrir e redimensionar para 1280 px fecha o menu, e o foco fica no `<main>`, não no `<body>` (no console: `document.activeElement.tagName === "MAIN"`).
  - Rendering → `prefers-reduced-motion: reduce`: abre sem deslizar.
  - Performance com CPU 4×: abrir e fechar 10 vezes rápido, sem long task acima de 50 ms; na transição só aparece Composite.
- [ ] **Checkpoint:** `Fix: Telas do console DEV sem estouro horizontal no celular`.

### Tarefa 1.8: verificação final e deploy da E1

- [ ] **Passo 1:** `cd BackEnd && npm run build && npm test`; `cd ../frontEnd && npm test && npm run build`. Esperado: PASS. Lint pelo critério da Regra 5 (A1.6). Registre no checkpoint o resumo do `npm run lint` (esperado: 20 erros e 115 avisos).
- [ ] **Passo 2:** suíte de integração completa (Regras, item 5). Esperado: PASS, inclusive `rate-limit-paridade`.
- [ ] **Nota para o commit (Pedro):** `git diff --stat frontEnd/src/app/globals.css` mostra cerca de 1.093 linhas porque o blob do HEAD tem fins de linha mistos (`git ls-files --eol` → `i/-text w/mixed`) e o `core.autocrlf=true` normaliza para LF. A mudança real aparece em `git diff --ignore-cr-at-eol --stat` (+50/−1). Aceite a normalização (o arquivo passa a `i/lf`, como o resto do repositório) e cite no corpo do commit. Não reescreva o arquivo para preservar os CR.
- [ ] **Passo 3: deploy (Pedro).**
  1. Vercel (front e `.vercelignore`). Conferir na aba Source que `frontEnd/src/app/dev/` tem as subpastas restantes (A1.4) e que o menu funciona em produção.
  2. Railway: serviços Backend e Workers.
  3. **Com confirmação de Pedro:** no Redis de produção (`REDIS_URL`), `DEL cp:test_runs`. Esperado: `(integer) 1` ou `0`.
  4. Conferir A1.3. Esperado 404 em: `POST /api/bug-reports`, `GET /api/dev/financeiro`, `GET /api/dev/testes`, `GET /api/dev/workers` e `POST /api/dev/fix/reprocessar-pedidos-aprovados`.
- [ ] **Rollback E1:** revert do commit e redeploy. Não há mudança de dados; o DEL não precisa de volta.

---

## Etapa E2 — Trilha de segurança, IPs, motor de alertas e retenção

### Tarefa 2.1: catálogo único e `logSecurityEvent` (Spec E2.1, E2.2)

**Arquivos:**
- Modificar `BackEnd/src/services/security.service.ts` (arquivo inteiro)
- Modificar `BackEnd/src/middlewares/auth.middleware.ts:216` (remover o comentário `// DEV_ACCESS não é registrado — ação interna`)
- Teste: criar `BackEnd/src/services/__tests__/security.service.test.ts`

- [ ] **Passo 1: teste que falha**
```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ create: vi.fn(), incr: vi.fn(), expire: vi.fn() }));
vi.mock('../../config/database.js', () => ({ prisma: { securityEvent: { create: mocks.create } } }));
vi.mock('../../config/redis.js', () => ({ redisClient: { incr: mocks.incr, expire: mocks.expire } }));

import { logSecurityEvent, registrarFalhaGravacaoSeguranca, SECURITY_EVENTS } from '../security.service.js';

const gravado = () => mocks.create.mock.calls.at(-1)?.[0].data;

beforeEach(() => {
  mocks.create.mockReset().mockResolvedValue({});
  mocks.incr.mockReset().mockResolvedValue(1);
  mocks.expire.mockReset().mockResolvedValue(1);
});

describe('logSecurityEvent', () => {
  it('grava LOGIN_OK de DEV com userTipo nos details', () => {
    logSecurityEvent({ event: 'LOGIN_OK', ip: '1.2.3.4', userId: 'u1', userTipo: 'DEV', route: '/api/auth/login' });
    expect(gravado()).toMatchObject({ event: 'LOGIN_OK', userId: 'u1', details: { userTipo: 'DEV' } });
    expect(gravado()).not.toHaveProperty('userTipo');
  });
  it('grava eventos em /api/admin e /api/dev', () => {
    logSecurityEvent({ event: 'RATE_LIMIT_HIT', ip: '1.2.3.4', route: '/api/admin/eventos?x=1' });
    expect(gravado()).toMatchObject({ event: 'RATE_LIMIT_HIT', route: '/api/admin/eventos' });
  });
  it('troca email por emailHash estável e sem distinção de caixa', () => {
    logSecurityEvent({ event: 'LOGIN_FAILED', ip: '1.2.3.4', details: { email: 'Fulano@Example.com' } });
    const a = gravado().details;
    logSecurityEvent({ event: 'LOGIN_FAILED', ip: '1.2.3.4', details: { email: 'fulano@example.com' } });
    const b = gravado().details;
    expect(a).not.toHaveProperty('email');
    expect(a.emailHash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.emailHash).toBe(b.emailHash);
  });
  it('continua trocando cpf por cpfHash', () => {
    logSecurityEvent({ event: 'LOGIN_FAILED', ip: '1.2.3.4', details: { cpf: '529.982.247-25' } });
    expect(gravado().details).not.toHaveProperty('cpf');
    expect(gravado().details.cpfHash).toMatch(/^[0-9a-f]{64}$/);
  });
  it('falha de gravação não é silenciosa', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.create.mockRejectedValueOnce(new Error('db down'));
    logSecurityEvent({ event: 'LOGIN_OK', ip: '1.2.3.4' });
    await vi.waitFor(() => expect(mocks.incr).toHaveBeenCalledWith(expect.stringMatching(/^cp:seguranca:falhas_gravacao:\d{4}-\d{2}-\d{2}$/)));
    expect(mocks.expire).toHaveBeenCalledWith(expect.any(String), 8 * 86400);
    expect(erro).toHaveBeenCalledWith('[security-log-falha]', { event: 'LOGIN_OK', erro: 'db down' });
    erro.mockRestore();
  });
  it('catálogo sem os eventos removidos', () => {
    for (const removido of ['DEV_ACCESS', 'RESET_USED', 'MAGIC_LINK_SENT']) expect(SECURITY_EVENTS).not.toContain(removido);
    expect(SECURITY_EVENTS).toContain('WEBHOOK_SIGNATURE_INVALID');
    expect(SECURITY_EVENTS).toContain('GOOGLE_ACCOUNT_CREATED');
  });
  it('registrarFalhaGravacaoSeguranca tolera Redis fora', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.incr.mockRejectedValueOnce(new Error('redis down'));
    await registrarFalhaGravacaoSeguranca('LOGIN_OK', new Error('x'));
    expect(erro).toHaveBeenCalledTimes(2);
    erro.mockRestore();
  });
});
```
- [ ] **Passo 2:** `cd BackEnd && npx vitest run src/services/__tests__/security.service.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: implementação** (substitui o conteúdo de `security.service.ts`)
```ts
import { createHmac } from 'node:crypto';
import { prisma } from '../config/database.js';
import { redisClient } from '../config/redis.js';
import { env } from '../config/env.js';
import { normalizeEmail } from '../utils/email.js';

// Fonte única dos nomes de eventos de segurança (Spec E2.1). A API da Central valida contra esta lista.
export const IDENTITY_EVENTS = [
  'ACCOUNT_PROOF_VERIFIED', 'EMAIL_CHANGE_REQUESTED', 'EMAIL_CHANGED', 'GOOGLE_LOGIN_OK', 'GOOGLE_LINKED',
  'GOOGLE_PROFILE_COMPLETED', 'GOOGLE_ACCOUNT_CREATED', 'MAGIC_LINK_USED', 'PASSWORD_RESET_USED', 'ADMIN_RECOVERY_AUTHORIZED',
] as const;
export const SECURITY_EVENTS = [
  'LOGIN_OK', 'LOGIN_FAILED', 'REFRESH_FAILED', 'RATE_LIMIT_HIT', 'ORIGIN_BLOCKED', 'FORBIDDEN_ACCESS', 'RESET_REQUESTED',
  'GOOGLE_STARTED', 'GOOGLE_PENDING', 'GOOGLE_CALLBACK_REJECTED', 'CUPOM_RESTRITO_NEGADO', 'WEBHOOK_SIGNATURE_INVALID',
  ...IDENTITY_EVENTS,
] as const;
export type IdentityEventType = typeof IDENTITY_EVENTS[number];
export type SecurityEventType = typeof SECURITY_EVENTS[number];
// Eventos OAuth não carregam códigos, tokens nem dados pessoais do provedor.

const FALHAS_TTL_S = 8 * 86400;
const dataSaoPaulo = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

export function chaveFalhasGravacao(agora = new Date()): string {
  return `cp:seguranca:falhas_gravacao:${dataSaoPaulo.format(agora)}`;
}

// Gravação perdida precisa ficar visível: log estruturado e contador diário no Redis (exibido no Overview e na Central).
export async function registrarFalhaGravacaoSeguranca(event: string, err: unknown): Promise<void> {
  console.error('[security-log-falha]', { event, erro: err instanceof Error ? err.message : String(err) });
  if (!redisClient) return;
  const chave = chaveFalhasGravacao();
  try {
    await redisClient.incr(chave);
    await redisClient.expire(chave, FALHAS_TTL_S);
  } catch (redisErr) {
    console.error('[security-log-falha] contador indisponível', { erro: redisErr instanceof Error ? redisErr.message : String(redisErr) });
  }
}

export function logSecurityEvent(data: {
  event: SecurityEventType;
  ip?: string;
  userAgent?: string;
  userId?: string;
  userTipo?: string;
  route?: string;
  details?: Record<string, Prisma.InputJsonValue | null>;
}) {
  const { userTipo, details, ...base } = data;
  const route = base.route?.split('?')[0];
  const detalhes: Record<string, Prisma.InputJsonValue | null> = { ...(details ?? {}) };
  if (typeof detalhes.cpf === 'string') {
    detalhes.cpfHash = fingerprintCpfForSecurityLog(detalhes.cpf);
    delete detalhes.cpf;
  }
  if (typeof detalhes.email === 'string') {
    detalhes.emailHash = fingerprintEmailForSecurityLog(detalhes.email);
    delete detalhes.email;
  }
  if (userTipo) detalhes.userTipo = userTipo;
  const payload = {
    ...base,
    ...(route ? { route } : {}),
    ...(Object.keys(detalhes).length > 0 ? { details: detalhes } : {}),
  };
  prisma.securityEvent.create({ data: payload }).catch((err) => registrarFalhaGravacaoSeguranca(data.event, err));
}

function hmacSeguranca(valor: string): string {
  const key = env.RATE_LIMIT_KEY_SECRET ?? env.JWT_ACCESS_SECRET;
  return createHmac('sha256', key).update(valor).digest('hex');
}

export function fingerprintCpfForSecurityLog(cpf: string): string {
  return hmacSeguranca(`security:cpf:${cpf.replace(/\D/g, '')}`);
}

export function fingerprintEmailForSecurityLog(email: string): string {
  return hmacSeguranca(`security:email:${normalizeEmail(email)}`);
}
```
  Adicione `import type { Prisma } from '@prisma/client';` no topo. Os emissores atuais passam `details` com valores primitivos, que cabem em `Prisma.InputJsonValue`. Se o `tsc` reclamar de algum emissor, ajuste o valor no emissor, nunca com `as`.
- [ ] **Passo 4:** rode o teste do Passo 2 e depois `npm run build && npm test`. Esperado: PASS. `fingerprintCpfForSecurityLog` mantém o mesmo resultado; confira com `git grep -n fingerprintCpfForSecurityLog -- src` e com os testes que o usam.
- [ ] **Checkpoint:** `Fix: Trilha de seguranca grava ADMIN/DEV, troca e-mail por hash e expoe falhas de gravacao`.

### Tarefa 2.2: emissores de autenticação e cupom (Spec E2.3)

**Arquivos:**
- Modificar `BackEnd/src/modules/auth/auth.routes.ts:515` (`METHOD_UNAVAILABLE`) e a rota `POST /esqueci-senha` (:942)
- Modificar `BackEnd/src/modules/cupons/cupom-validacao.service.ts:85-95`
- Teste: unitário de rota em `BackEnd/src/modules/auth/__tests__/esqueci-senha-evento.test.ts` (novo)

- [ ] **Passo 1: teste que falha**
```ts
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ logSecurityEvent: vi.fn(), requestReset: vi.fn() }));
vi.mock('../../../services/security.service.js', async (orig) => ({
  ...(await orig<typeof import('../../../services/security.service.js')>()),
  logSecurityEvent: mocks.logSecurityEvent,
}));
vi.mock('../password-reset.service.js', () => ({ passwordResetService: { requestReset: mocks.requestReset } }));

import Fastify from 'fastify';
import { authRoutes } from '../auth.routes.js';

describe('POST /esqueci-senha', () => {
  it('grava RESET_REQUESTED com IP e e-mail (vira hash no serviço), exista a conta ou não', async () => {
    const app = Fastify();
    await app.register(authRoutes, { prefix: '/api/auth' });
    const res = await app.inject({ method: 'POST', url: '/api/auth/esqueci-senha', payload: { email: 'Ninguem@Example.com' }, headers: { 'user-agent': 'vitest' } });
    expect(res.statusCode).toBe(200);
    expect(mocks.logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({
      event: 'RESET_REQUESTED', ip: '127.0.0.1', userAgent: 'vitest', route: '/api/auth/esqueci-senha',
      details: { email: 'ninguem@example.com' },
    }));
    await app.close();
  });
});
```
  Se registrar `authRoutes` isolado exigir mais mocks (banco, Redis), siga o padrão de `src/modules/auth/__tests__/identity-flows.integration.test.ts` (linhas 1-40), que já monta `authRoutes` com mocks de `database`, `redis` e `env`, e transforme este teste em `*.integration.test.ts` no mesmo arquivo de pasta.
- [ ] **Passo 2:** `npx vitest run src/modules/auth/__tests__/esqueci-senha-evento.test.ts`. Esperado: FAIL (evento não emitido).
- [ ] **Passo 3: implementação**
  - Em `POST /esqueci-senha`, logo depois de `({ email } = schema.parse(request.body))` dar certo:
    ```ts
    logSecurityEvent({ event: 'RESET_REQUESTED', ip: request.ip, userAgent: request.headers['user-agent'], route: '/api/auth/esqueci-senha', details: { email } });
    ```
  - Em `auth.routes.ts:515`:
    ```ts
    logSecurityEvent({ event: 'LOGIN_FAILED', ip: request.ip, userAgent: request.headers['user-agent'], userId: usuario.id, route: '/api/auth/login', details: { reason: 'METHOD_UNAVAILABLE', email: body.email } });
    ```
  - Em `cupom-validacao.service.ts`, troque `}).catch(() => {});` (fim do `securityEvent.create`) por `}).catch((err) => registrarFalhaGravacaoSeguranca('CUPOM_RESTRITO_NEGADO', err));` e importe `registrarFalhaGravacaoSeguranca` de `../../services/security.service.js`.
- [ ] **Passo 3b (dado pessoal no `create` direto):** `cupom-validacao.service.ts` grava `details: { cupomId, pedidoId, motivo }`, sem e-mail. Nada a mudar além do catch.
- [ ] **Passo 4:** teste do Passo 2, depois `npm run build && npm test`. Esperado: PASS.
- [ ] **Checkpoint:** `Feat: Evento RESET_REQUESTED e contexto completo no LOGIN_FAILED`.

### Tarefa 2.3: `WEBHOOK_SIGNATURE_INVALID` (Spec E2.3)

**Arquivos:**
- Modificar `BackEnd/src/modules/webhooks/webhooks.routes.ts`: ramos `:66-76` (ausente) e `:87-95` (inválida); remover as rotas `POST` e `GET /asaas`, a função `integracaoAsaasAtiva` e o import `mapearEventoAsaasParaCanonico` (Asaas é legado, decisão de Pedro em 15/12; o gateway e o resto do código Asaas ficam)
- Teste: criar `BackEnd/src/modules/webhooks/__tests__/webhook-assinatura-evento.test.ts`

- [ ] **Passo 1: teste que falha.** Siga a montagem de `src/modules/webhooks/__tests__/mercadopago-signature.test.ts` (mocks de `env`, banco e filas desse arquivo) e acrescente o mock:
```ts
const sec = vi.hoisted(() => ({ logSecurityEvent: vi.fn() }));
vi.mock('../../../services/security.service.js', async (orig) => ({
  ...(await orig<typeof import('../../../services/security.service.js')>()),
  logSecurityEvent: sec.logSecurityEvent,
}));
```
  Casos (com `MERCADOPAGO_WEBHOOK_SECRET` definido no env do teste):
```ts
it('MP sem assinatura gera evento com IP', async () => {
  const res = await app.inject({ method: 'POST', url: '/api/webhooks/mercadopago?data.id=1&type=payment', payload: { type: 'payment', data: { id: '1' } } });
  expect(res.statusCode).toBe(401);
  expect(sec.logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({
    event: 'WEBHOOK_SIGNATURE_INVALID', ip: '127.0.0.1', route: '/api/webhooks/mercadopago',
    details: expect.objectContaining({ gateway: 'mercadopago', motivo: 'ausente' }),
  }));
});
it('MP com assinatura inválida gera evento', async () => {
  const res = await app.inject({ method: 'POST', url: '/api/webhooks/mercadopago?data.id=1&type=payment',
    headers: { 'x-signature': 'ts=1,v1=deadbeef', 'x-request-id': 'r1' }, payload: { type: 'payment', data: { id: '1' } } });
  expect(res.statusCode).toBe(401);
  expect(sec.logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({ details: expect.objectContaining({ motivo: 'invalida' }) }));
});
```
  Se o teste existente montar a rota de outro jeito (por exemplo, com `app` real), use exatamente a montagem dele. Asaas: `POST` e `GET /api/webhooks/asaas` respondem 404.
- [ ] **Passo 2:** rode o arquivo. Esperado: FAIL.
- [ ] **Passo 3: implementação.** Nos dois ramos do MP, antes do `return reply.status(401)`:
```ts
logSecurityEvent({
  event: 'WEBHOOK_SIGNATURE_INVALID', ip: request.ip, userAgent: request.headers['user-agent'],
  route: '/api/webhooks/mercadopago',
  details: { gateway: 'mercadopago', motivo: 'ausente', notificationType }, // 'invalida' no 2º ramo
});
```
  Importe `logSecurityEvent`. `logMercadoPagoSignatureFailure` (webhook_logs) continua igual.
- [ ] **Passo 4:** teste e depois `npm run build && npm test`. Esperado: PASS.
- [ ] **Checkpoint:** `Feat: Webhook com assinatura invalida vira evento de seguranca com IP`.

### Tarefa 2.4: origem (IP e user-agent) nos eventos de identidade (Spec E2.3)

**Arquivos:**
- Modificar `BackEnd/src/modules/auth/account-security.service.ts:75-82`.
- Modificar os chamadores e as rotas que chamam esses serviços:
  - `account-proof.service.ts`: `verifyAccountProof`, chamada em :82;
  - `email-change.service.ts`: `createEmailChange` :30, `confirmEmailChange` :62, `requestEmailChange`;
  - `google.routes.ts:62,76`;
  - `identity-policy.service.ts`: `completeGoogleProfile` :142 (já recebe `context.ip`/`context.userAgent`) e `linkPendingGoogle` :160;
  - `identity.routes.ts:140`;
  - `magic-link.service.ts`: `consumirMagicLink` :97;
  - `password-reset.service.ts`: `resetPassword` :207.
- Teste: estender `BackEnd/src/modules/auth/__tests__/identity-flows.integration.test.ts`.

- [ ] **Passo 1: teste que falha.** No arquivo, localize o caso que exercita `POST /api/auth/reset-password` com sucesso (`git grep -n "reset-password" -- src/modules/auth/__tests__/identity-flows.integration.test.ts`). Ao fim dele, acrescente:
```ts
const evento = await state.db.securityEvent.findFirst({ where: { event: 'PASSWORD_RESET_USED' }, orderBy: { timestamp: 'desc' } });
expect(evento?.ip).toBe('127.0.0.1');
const auditoria = await state.db.logAuditoria.findFirst({ where: { entidade: 'identidade', descricao: 'PASSWORD_RESET_USED' }, orderBy: { criadoEm: 'desc' } });
expect(auditoria?.ipAddress).toBe('127.0.0.1');
```
  Acrescente a mesma conferência (evento correspondente) no caso de magic link consumido (`MAGIC_LINK_USED`) e no de troca de e-mail confirmada (`EMAIL_CHANGED`), se existirem no arquivo.
- [ ] **Passo 2:** rode o arquivo pelo comando de integração de um arquivo (Regras, item 5). Esperado: FAIL (`ip` nulo).
- [ ] **Passo 3: implementação**
```ts
export type OrigemRequisicao = { ip?: string; userAgent?: string };

export async function auditIdentity(
  tx: Prisma.TransactionClient, event: IdentityEventType, userId: string,
  details: Record<string, string | number | boolean | null> = {}, actorId = userId, origem?: OrigemRequisicao,
) {
  await tx.logAuditoria.create({ data: {
    usuarioId: actorId, tipo: 'EDITAR', entidade: 'identidade', entidadeId: userId,
    descricao: event, dadosDepois: details, ipAddress: origem?.ip ?? null, userAgent: origem?.userAgent ?? null,
  } });
  const safeDetails = Object.fromEntries(Object.entries(details).filter(([key]) => ['flowId', 'requestId', 'proofId', 'method', 'purpose', 'tokenId'].includes(key)));
  await tx.securityEvent.create({ data: { event, userId, details: safeDetails, ip: origem?.ip ?? null, userAgent: origem?.userAgent ?? null } });
}
```
  Importe `IdentityEventType` de `../../services/security.service.js`.
  
  Cada função de serviço listada ganha o **último** parâmetro opcional `origem?: OrigemRequisicao` e o repassa ao `auditIdentity`. `createEmailChange` já tem `actorId` e `redirect` com default; acrescente `origem` depois de `redirect`.

  Exceção: em `completeGoogleProfile`, use `{ ip: context.ip, userAgent: context.userAgent }`.

  Toda rota que chama essas funções passa `{ ip: request.ip, userAgent: request.headers['user-agent'] }`. Para achar todas: `git grep -n "verifyAccountProof(\|createEmailChange(\|requestEmailChange(\|confirmEmailChange(\|linkPendingGoogle(\|consumirMagicLink(\|resetPassword(" -- src`. Chamador sem `request` (worker, script) não passa origem.
- [ ] **Passo 4:** teste do Passo 1, `npm run build`, `npm test` e a suíte de integração de `src/modules/auth`. Esperado: PASS.
- [ ] **Checkpoint:** `Fix: Eventos de identidade passam a registrar IP e user-agent`.

### Tarefa 2.5: migração M2.1 e schema (Spec §8; aditiva, com limpeza de dados)

> **Confirmação de Pedro** antes de aplicar em produção (Tarefa 2.11). Localmente e no Docker de testes, pode aplicar.

**Arquivos:**
- Criar `BackEnd/prisma/migrations/20261220100000_painel_dev_trilha/migration.sql`
- Modificar `BackEnd/prisma/schema.prisma`:
  - `model TrustedIp` (~1938): campo `adicionadoPorId String? @map("adicionado_por_id")`;
  - `model SecurityEvent` (~1910): `@@index([ip, timestamp])` e `@@index([userId, timestamp])`;
  - `model Incident` (~1826): comentário `/// Índice único parcial incidents_alert_aberto_key (alert) WHERE resolved_at IS NULL, só na migração 20261220100000: no máximo um incidente aberto por alerta.`

- [ ] **Passo 1:** `migration.sql`
```sql
-- Spec Revisão do Painel DEV, E2 (M2.1). Aditiva, com limpeza de e-mail em security_events (D2).
BEGIN;

ALTER TABLE "trusted_ips" ADD COLUMN "adicionado_por_id" TEXT;

CREATE INDEX "security_events_ip_timestamp_idx" ON "security_events"("ip", "timestamp");
CREATE INDEX "security_events_user_id_timestamp_idx" ON "security_events"("user_id", "timestamp");

-- Fecha incidentes abertos duplicados; mantém aberto só o mais recente de cada alerta.
UPDATE "incidents" SET "resolved_at" = now()
WHERE "resolved_at" IS NULL
  AND "id" NOT IN (
    SELECT DISTINCT ON ("alert") "id" FROM "incidents"
    WHERE "resolved_at" IS NULL
    ORDER BY "alert", "started_at" DESC, "id" DESC
  );

CREATE UNIQUE INDEX "incidents_alert_aberto_key" ON "incidents"("alert") WHERE "resolved_at" IS NULL;

-- E-mail em claro não fica na trilha de 190 dias.
UPDATE "security_events" SET "details" = "details" - 'email' WHERE "details" ? 'email';

COMMIT;
```
- [ ] **Passo 2:** `cd BackEnd && npx prisma validate && npx prisma generate && npm run build`. Esperado: PASS.
- [ ] **Passo 3:** no Docker de testes: `npm run test:docker:up && npm run test:docker:migrate`. Esperado: a migração aplica sem erro.
- [ ] **Passo 4 (atenção):** nunca rode `prisma migrate dev` depois desta migração. O Prisma não representa o índice parcial e geraria um `DROP INDEX "incidents_alert_aberto_key"` (mesmo caso do precedente `20261014120000_presskit/migration.sql:115`). Migrações novas são escritas à mão, como esta.
- [ ] **Passo 5 (condição ligada à V4, antes da Tarefa 2.11):** os dois `CREATE INDEX` desta migração rodam dentro da transação e bloqueiam INSERT/UPDATE/DELETE em `security_events` até o `COMMIT` (lock SHARE). Enquanto isso, as gravações de `logSecurityEvent` esperam ocupando conexões do pool. Se a V4 mostrar `pg_total_relation_size('security_events')` de até 256 MB, a migração fica como está (o build leva segundos). Acima disso, antes do deploy: tire as duas linhas `CREATE INDEX "security_events_..."` desta migração e crie `20261220100100_security_events_ip_idx/migration.sql` e `20261220100200_security_events_user_idx/migration.sql`, cada uma com **uma única** instrução `CREATE INDEX CONCURRENTLY IF NOT EXISTS ... ;` e sem `BEGIN/COMMIT`. `CONCURRENTLY` não roda em bloco de transação, e o Prisma só não abre um quando o arquivo tem uma instrução. Os `@@index` do schema não mudam. Se o build concorrente falhar, o índice fica `INVALID`: `DROP INDEX CONCURRENTLY` e depois `db:resolve-rolled-back:production`, com confirmação de Pedro. Como a M2.1 já foi aplicada no Docker de testes, recrie esse banco depois da mudança (`test:docker:down` → `up` → `migrate`).
- [ ] **Checkpoint:** `Feat: Migracao da trilha do painel DEV (autor em trusted_ips, indices e incidente unico aberto)`.

### Tarefa 2.6: serviço de IPs com auditoria transacional (Spec E2.4)

**Arquivos:**
- Criar `BackEnd/src/services/ip-ban.service.ts`
- Teste: criar `BackEnd/src/services/__tests__/ip-ban.service.integration.test.ts`

- [ ] **Passo 1: teste que falha**
```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { dbPrimary, disconnectDatabase } from '../../config/database.js';
import { banirIp, confiarIp, IpBanError, removerConfianca, revogarBan } from '../ip-ban.service.js';

const db = dbPrimary();
const owner = new PrismaClient({ datasourceUrl: process.env.TEST_OWNER_DATABASE_URL });
const run = randomUUID().slice(0, 6);
let dev: { id: string };
const sol = () => ({ id: dev.id, ip: '10.0.0.1', userAgent: 'vitest' });
const ipTeste = (n: number) => `198.51.100.${n}`; // TEST-NET-2

beforeAll(async () => {
  dev = await db.usuario.create({ data: { nome: 'Dev IP', email: `ipban-${run}@example.test`, tipo: 'DEV' }, select: { id: true } });
  await db.ipBan.deleteMany({ where: { ip: { startsWith: '198.51.100.' } } });
  await db.trustedIp.deleteMany({ where: { ip: { startsWith: '198.51.100.' } } });
});
afterAll(async () => { await owner.$disconnect(); await disconnectDatabase(); });

const auditorias = (entidade: string, entidadeId: string) => db.logAuditoria.count({ where: { entidade, entidadeId } });

describe('ip-ban.service', () => {
  it('ban padrão é permanente e grava 1 auditoria', async () => {
    const ban = await banirIp({ ip: ` ${ipTeste(1)} `, motivo: 'varredura', solicitante: sol() });
    expect(ban.ip).toBe(ipTeste(1));
    expect(ban.expiresAt).toBeNull();
    expect(await auditorias('IpBan', ban.id)).toBe(1);
  });
  it('duração opcional define expiresAt', async () => {
    const ban = await banirIp({ ip: ipTeste(2), motivo: 'teste', duracaoHoras: 24, solicitante: sol() });
    expect(ban.expiresAt!.getTime() - ban.banidoEm.getTime()).toBe(24 * 3_600_000);
  });
  it('recusa IP inválido, o próprio IP e IP confiável', async () => {
    await expect(banirIp({ ip: 'abc', motivo: 'xxx', solicitante: sol() })).rejects.toMatchObject({ code: 'IP_INVALIDO' });
    await expect(banirIp({ ip: '10.0.0.1', motivo: 'xxx', solicitante: sol() })).rejects.toMatchObject({ code: 'IP_DO_SOLICITANTE' });
    await confiarIp({ ip: ipTeste(3), label: 'escritório', solicitante: sol() });
    await expect(banirIp({ ip: ipTeste(3), motivo: 'xxx', solicitante: sol() })).rejects.toBeInstanceOf(IpBanError);
    expect(await db.ipBan.findUnique({ where: { ip: ipTeste(3) } })).toBeNull();
  });
  it('revogar e remover inexistentes dão erro de não encontrado', async () => {
    await expect(revogarBan({ ip: ipTeste(9), solicitante: sol() })).rejects.toMatchObject({ code: 'BAN_NAO_ENCONTRADO' });
    await expect(removerConfianca({ ip: ipTeste(9), solicitante: sol() })).rejects.toMatchObject({ code: 'CONFIAVEL_NAO_ENCONTRADO' });
  });
  it('revogar desativa e audita; remover confiança apaga e audita', async () => {
    const ban = await banirIp({ ip: ipTeste(4), motivo: 'teste', solicitante: sol() });
    await revogarBan({ ip: ipTeste(4), solicitante: sol() });
    expect((await db.ipBan.findUnique({ where: { ip: ipTeste(4) } }))?.ativo).toBe(false);
    expect(await auditorias('IpBan', ban.id)).toBe(2);
    const t = await confiarIp({ ip: ipTeste(5), label: 'casa', solicitante: sol() });
    expect(t.adicionadoPorId).toBe(dev.id);
    await removerConfianca({ ip: ipTeste(5), solicitante: sol() });
    expect(await auditorias('TrustedIp', t.id)).toBe(2);
  });
  it('falha na auditoria desfaz o ban (mesma transação)', async () => {
    await owner.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION falhar_auditoria_teste() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'falha forçada'; END $$ LANGUAGE plpgsql`);
    await owner.$executeRawUnsafe(`CREATE TRIGGER falhar_auditoria_teste BEFORE INSERT ON logs_auditoria FOR EACH ROW WHEN (NEW.user_agent = 'falhar-auditoria') EXECUTE FUNCTION falhar_auditoria_teste()`);
    try {
      await expect(banirIp({ ip: ipTeste(6), motivo: 'teste', solicitante: { ...sol(), userAgent: 'falhar-auditoria' } })).rejects.toThrow();
      expect(await db.ipBan.findUnique({ where: { ip: ipTeste(6) } })).toBeNull();
    } finally {
      await owner.$executeRawUnsafe('DROP TRIGGER IF EXISTS falhar_auditoria_teste ON logs_auditoria');
      await owner.$executeRawUnsafe('DROP FUNCTION IF EXISTS falhar_auditoria_teste()');
    }
  });
  it('ban e confiança simultâneos no mesmo IP: nunca ban ativo com confiança anterior', async () => {
    const ip = ipTeste(7);
    await Promise.allSettled([
      banirIp({ ip, motivo: 'corrida', solicitante: sol() }),
      confiarIp({ ip, label: 'corrida', solicitante: sol() }),
    ]);
    const ban = await db.ipBan.findUnique({ where: { ip } });
    const conf = await db.trustedIp.findUnique({ where: { ip } });
    if (ban?.ativo && conf) expect(conf.addedAt.getTime()).toBeGreaterThanOrEqual(ban.banidoEm.getTime());
  });
});
```
- [ ] **Passo 2:** rode o arquivo pelo comando de integração de um arquivo. Esperado: FAIL (módulo não existe).
- [ ] **Passo 3: implementação**
```ts
import { isIP } from 'node:net';
import type { IpBan, Prisma, TrustedIp } from '@prisma/client';
import { dbPrimary } from '../config/database.js';
import { recarregarBans } from '../middlewares/ip-ban.middleware.js';

// Lugar único das regras de ban de IP e de IP confiável do painel DEV (Spec E2.4, D8).
export type Solicitante = { id: string; ip: string; userAgent?: string };
export type CodigoErroIp = 'IP_INVALIDO' | 'IP_DO_SOLICITANTE' | 'IP_CONFIAVEL' | 'BAN_NAO_ENCONTRADO' | 'CONFIAVEL_NAO_ENCONTRADO';

export class IpBanError extends Error {
  constructor(readonly code: CodigoErroIp) {
    super(code);
    this.name = 'IpBanError';
  }
}

export function normalizarIp(ip: string): string {
  const normalizado = ip.trim().toLowerCase();
  if (isIP(normalizado) === 0) throw new IpBanError('IP_INVALIDO');
  return normalizado;
}

// Serializa ban e confiança do mesmo IP. pg_advisory_xact_lock retorna void, por isso $executeRaw.
// A Spec do Argos usa a mesma chave ('ip:' || ip) nas funções argos.banir_ip/revogar_ip.
async function travarIp(tx: Prisma.TransactionClient, ip: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ip:${ip}`}))`;
}

const fotoBan = (b: IpBan) => ({ ip: b.ip, motivo: b.motivo, ativo: b.ativo, expiresAt: b.expiresAt?.toISOString() ?? null });
const fotoConfiavel = (t: TrustedIp) => ({ ip: t.ip, label: t.label });

function auditoria(sol: Solicitante, dados: { tipo: 'CRIAR' | 'EDITAR' | 'DELETAR'; entidade: 'IpBan' | 'TrustedIp'; entidadeId: string; descricao: string; antes?: Prisma.InputJsonObject; depois?: Prisma.InputJsonObject }) {
  return {
    usuarioId: sol.id, tipo: dados.tipo, entidade: dados.entidade, entidadeId: dados.entidadeId, descricao: dados.descricao,
    dadosAntes: dados.antes, dadosDepois: dados.depois, ipAddress: sol.ip, userAgent: sol.userAgent ?? null,
  };
}

export async function banirIp(input: { ip: string; motivo: string; duracaoHoras?: number; solicitante: Solicitante }): Promise<IpBan> {
  const ip = normalizarIp(input.ip);
  if (ip === input.solicitante.ip.trim().toLowerCase()) throw new IpBanError('IP_DO_SOLICITANTE');
  const agora = new Date();
  const expiresAt = input.duracaoHoras ? new Date(agora.getTime() + input.duracaoHoras * 3_600_000) : null;
  const ban = await dbPrimary().$transaction(async (tx) => {
    await travarIp(tx, ip);
    if (await tx.trustedIp.findUnique({ where: { ip }, select: { id: true } })) throw new IpBanError('IP_CONFIAVEL');
    const antes = await tx.ipBan.findUnique({ where: { ip } });
    const estavaAtivo = !!antes && antes.ativo && (antes.expiresAt === null || antes.expiresAt > agora);
    const dados = { motivo: input.motivo, ativo: true, banidoPorId: input.solicitante.id, banidoEm: agora, expiresAt };
    const depois = await tx.ipBan.upsert({ where: { ip }, create: { ip, ...dados }, update: dados });
    await tx.logAuditoria.create({ data: auditoria(input.solicitante, {
      tipo: estavaAtivo ? 'EDITAR' : 'CRIAR', entidade: 'IpBan', entidadeId: depois.id,
      descricao: 'IP banido pelo painel DEV', antes: antes ? fotoBan(antes) : undefined, depois: fotoBan(depois),
    }) });
    return depois;
  });
  await recarregarBans({ forcar: true });
  return ban;
}

export async function revogarBan(input: { ip: string; solicitante: Solicitante }): Promise<void> {
  const ip = normalizarIp(input.ip);
  const agora = new Date();
  await dbPrimary().$transaction(async (tx) => {
    await travarIp(tx, ip);
    const antes = await tx.ipBan.findUnique({ where: { ip } });
    if (!antes || !antes.ativo || (antes.expiresAt !== null && antes.expiresAt <= agora)) throw new IpBanError('BAN_NAO_ENCONTRADO');
    const depois = await tx.ipBan.update({ where: { ip }, data: { ativo: false } });
    await tx.logAuditoria.create({ data: auditoria(input.solicitante, {
      tipo: 'EDITAR', entidade: 'IpBan', entidadeId: depois.id, descricao: 'Ban de IP revogado pelo painel DEV',
      antes: fotoBan(antes), depois: fotoBan(depois),
    }) });
  });
  await recarregarBans({ forcar: true });
}

export async function confiarIp(input: { ip: string; label: string; solicitante: Solicitante }): Promise<TrustedIp> {
  const ip = normalizarIp(input.ip);
  return dbPrimary().$transaction(async (tx) => {
    await travarIp(tx, ip);
    const antes = await tx.trustedIp.findUnique({ where: { ip } });
    const depois = await tx.trustedIp.upsert({
      where: { ip },
      create: { ip, label: input.label, adicionadoPorId: input.solicitante.id },
      update: { label: input.label, adicionadoPorId: input.solicitante.id },
    });
    await tx.logAuditoria.create({ data: auditoria(input.solicitante, {
      tipo: antes ? 'EDITAR' : 'CRIAR', entidade: 'TrustedIp', entidadeId: depois.id, descricao: 'IP marcado como confiável pelo painel DEV',
      antes: antes ? fotoConfiavel(antes) : undefined, depois: fotoConfiavel(depois),
    }) });
    return depois;
  });
}

export async function removerConfianca(input: { ip: string; solicitante: Solicitante }): Promise<void> {
  const ip = normalizarIp(input.ip);
  await dbPrimary().$transaction(async (tx) => {
    await travarIp(tx, ip);
    const antes = await tx.trustedIp.findUnique({ where: { ip } });
    if (!antes) throw new IpBanError('CONFIAVEL_NAO_ENCONTRADO');
    await tx.trustedIp.delete({ where: { ip } });
    await tx.logAuditoria.create({ data: auditoria(input.solicitante, {
      tipo: 'DELETAR', entidade: 'TrustedIp', entidadeId: antes.id, descricao: 'IP removido dos confiáveis pelo painel DEV',
      antes: fotoConfiavel(antes),
    }) });
  });
}

export function listarBansAtivos() {
  return dbPrimary().ipBan.findMany({
    where: { ativo: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    orderBy: { banidoEm: 'desc' },
    select: { id: true, ip: true, motivo: true, banidoEm: true, expiresAt: true, banidoPorId: true },
  });
}

export function listarConfiaveis() {
  return dbPrimary().trustedIp.findMany({ orderBy: { addedAt: 'desc' } });
}
```
- [ ] **Passo 4:** rode o teste. Esperado: PASS. Depois, `npm run build`.
- [ ] **Checkpoint:** `Feat: Servico de ban e IP confiavel com travas e auditoria na mesma transacao`.

### Tarefa 2.6b: forma canônica do IP (Spec E2.4, A2.13; correção da revisão da E2)

**Arquivos:**
- Modificar `BackEnd/src/services/client-ip.service.ts`: `canonicalizarIp` e `resolverOrigemDoCliente`
- Modificar `BackEnd/src/services/ip-ban.service.ts`: `normalizarIp` e a trava `IP_DO_SOLICITANTE`
- Modificar `BackEnd/src/middlewares/ip-ban.middleware.ts`: `consultar` e `ipEstaBanido`
- Testes: `client-ip.service.test.ts`, `ip-ban.middleware.test.ts`, `ip-ban.service.integration.test.ts`, `dev-ips.integration.test.ts`

- [ ] **Passo 1: testes que falham**
  - `src/services/__tests__/client-ip.service.test.ts` (importe `canonicalizarIp`):
```ts
describe('canonicalizarIp (Spec E2.4)', () => {
  it.each([
    ['203.0.113.9', '203.0.113.9'], [' 203.0.113.9 ', '203.0.113.9'],
    ['2001:DB8:0:0::77', '2001:db8::77'], ['2001:0db8:0000:0000:0000:ff00:0042:8329', '2001:db8::ff00:42:8329'],
    ['::ffff:10.9.9.9', '10.9.9.9'], ['::FFFF:0a09:0909', '10.9.9.9'], ['0:0:0:0:0:ffff:10.9.9.9', '10.9.9.9'], ['::1', '::1'],
  ])('%s → %s', (entrada, esperado) => { expect(canonicalizarIp(entrada)).toBe(esperado); });
  it.each(['abc', '', '010.0.0.1', 'fe80::1%eth0'])('%s é inválido', (entrada) => { expect(canonicalizarIp(entrada)).toBeNull(); });
  it('proxy e X-Real-Ip regravam o XFF na forma canônica', async () => {
    expect((await visto({ 'x-cp-client-ip': '2001:DB8:0:0::1', 'x-cp-proxy-secret': SECRET })).ip).toBe('2001:db8::1');
    expect((await visto({ 'x-real-ip': '::ffff:203.0.113.9' })).ip).toBe('203.0.113.9');
  });
});
```
  - `src/middlewares/__tests__/ip-ban.middleware.test.ts`:
```ts
it('compara na forma canônica e ignora linha legada inválida (revisão da E2)', async () => {
  mocks.findMany.mockResolvedValue([
    { ip: '2001:DB8:0:0::78', expiresAt: null }, { ip: '203.0.113.9', expiresAt: null }, { ip: 'lixo legado', expiresAt: null },
    { ip: '2001:db8::79', expiresAt: new Date(5_000) }, { ip: '2001:DB8::79', expiresAt: null },
  ]);
  const { recarregarBans, ipEstaBanido } = await modulo();
  await recarregarBans();
  expect(ipEstaBanido('2001:db8::78')).toBe(true);
  expect(ipEstaBanido('::ffff:203.0.113.9')).toBe(true);
  expect(ipEstaBanido('2001:db8::79', 10_000)).toBe(true); // duplicata canônica: vale a mais restritiva
  expect(ipEstaBanido('não é ip')).toBe(false);
});
```
  - `src/services/__tests__/ip-ban.service.integration.test.ts`: no `beforeAll`, acrescente `deleteMany({ where: { ip: { startsWith: '2001:db8:a:' } } })` em `ipBan` e em `trustedIp`. Importe `ipEstaBanido` de `../../middlewares/ip-ban.middleware.js` e acrescente:
```ts
it('mesma forma canônica para IP informado, solicitante e snapshot (revisão da E2)', async () => {
  await confiarIp({ ip: '2001:db8:a::77', label: 'v6', solicitante: sol() });
  await expect(banirIp({ ip: '2001:DB8:A:0:0::77', motivo: 'xxx', solicitante: sol() })).rejects.toMatchObject({ code: 'IP_CONFIAVEL' });
  await expect(banirIp({ ip: '::ffff:10.0.0.1', motivo: 'xxx', solicitante: sol() })).rejects.toMatchObject({ code: 'IP_DO_SOLICITANTE' });
  const ban = await banirIp({ ip: '2001:db8:a:0::78', motivo: 'xxx', solicitante: sol() });
  expect(ban.ip).toBe('2001:db8:a::78');
  expect(ipEstaBanido('2001:db8:a::78')).toBe(true);
  expect(ipEstaBanido('2001:DB8:A:0:0:0:0:78')).toBe(true);
  await revogarBan({ ip: '2001:DB8:A::78', solicitante: sol() });
  expect(ipEstaBanido('2001:db8:a::78')).toBe(false);
});
```
  - `src/modules/dev/__tests__/dev-ips.integration.test.ts`: no `beforeAll`, limpe `2001:db8:b:` nas duas tabelas e acrescente:
```ts
it('travas na forma canônica (revisão da E2)', async () => {
  const d = { ...dev, tipo: 'DEV' };
  expect((await inject('POST', '/api/dev/trusted-ips', d, { ip: '2001:db8:b::77', label: 'v6' })).status).toBe(201);
  const confiavel = await inject('POST', '/api/dev/ip-bans', d, { ip: '2001:DB8:B:0:0::77', motivo: 'abc' });
  expect([confiavel.status, confiavel.body.code]).toEqual([409, 'IP_CONFIAVEL']);
  const proprio = await inject('POST', '/api/dev/ip-bans', d, { ip: '::ffff:127.0.0.1', motivo: 'abc' }); // o inject usa 127.0.0.1
  expect([proprio.status, proprio.body.code]).toEqual([409, 'IP_DO_SOLICITANTE']);
});
```
- [ ] **Passo 2:** rode os quatro arquivos (unitários com `npx vitest run`, integração pelo comando de um arquivo). Esperado: FAIL.
- [ ] **Passo 3: implementação**
  - `client-ip.service.ts`, depois de `primeiro`:
```ts
const IPV4_MAPEADO = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/;

/**
 * Forma única de um IP no sistema (Spec E2.4). IPv4 como veio; IPv4 mapeado em IPv6 vira IPv4;
 * IPv6 comprimido e minúsculo pelo serializador WHATWG (RFC 5952). Zona (%eth0) ou texto que não é IP: null.
 */
export function canonicalizarIp(entrada: string): string | null {
  const ip = entrada.trim();
  const versao = isIP(ip);
  if (versao === 4) return ip;
  if (versao !== 6 || ip.includes('%')) return null;
  let host: string;
  try { host = new URL(`http://[${ip}]/`).hostname.slice(1, -1); } catch { return null; }
  const mapeado = IPV4_MAPEADO.exec(host);
  if (!mapeado) return host;
  const [, altoHex = '0', baixoHex = '0'] = mapeado;
  const alto = parseInt(altoHex, 16);
  const baixo = parseInt(baixoHex, 16);
  return `${alto >> 8}.${alto & 255}.${baixo >> 8}.${baixo & 255}`;
}
```
    Em `resolverOrigemDoCliente`:
    - proxy: `const ipCliente = typeof ipInformado === 'string' ? canonicalizarIp(ipInformado) : null;` e `if (segredoValido && ipCliente) {` (o resto igual);
    - X-Real-Ip: `const xRealIp = canonicalizarIp(primeiro(headers['x-real-ip']) ?? '');`, `if (!xRealIp) return { origem, fonte: 'hops', xRealIpDivergeDoXff: false };` e, no retorno, `xRealIpDivergeDoXff: !!primeiroXff && canonicalizarIp(primeiroXff) !== xRealIp`.
  - `ip-ban.service.ts`: troque `import { isIP } from 'node:net';` por `import { canonicalizarIp } from './client-ip.service.js';`. Novo corpo de `normalizarIp`: `const canonico = canonicalizarIp(ip); if (!canonico) throw new IpBanError('IP_INVALIDO'); return canonico;`. Em `banirIp`, a trava vira `if (ip === canonicalizarIp(input.solicitante.ip)) throw new IpBanError('IP_DO_SOLICITANTE');`.
  - `ip-ban.middleware.ts`: importe `canonicalizarIp` de `../services/client-ip.service.js`.
    - Em `consultar`, o `.then` passa a ser:
```ts
.then((lista) => {
  const mapa = new Map<string, number | null>();
  for (const b of lista) {
    const ip = canonicalizarIp(b.ip);
    if (!ip) continue; // linha legada que não é IP nunca casou com request.ip
    const expira = b.expiresAt?.getTime() ?? null;
    const atual = mapa.get(ip);
    // Duas linhas legadas com a mesma forma canônica: vale a mais restritiva.
    mapa.set(ip, atual === undefined ? expira : atual === null || expira === null ? null : Math.max(atual, expira));
  }
  banidos = mapa;
})
```
    - `ipEstaBanido`: `const chave = canonicalizarIp(ip); if (!chave) return false; const expira = banidos.get(chave);`, e o resto igual.
- [ ] **Passo 4:** rode os quatro arquivos. Esperado: PASS. Depois, `npm run build && npm test`. Lint pela Regra 5.
- [ ] **Checkpoint:** `Fix: Forma canonica do IP no ban, no IP confiavel e no bloqueio`.

### Tarefa 2.7: rotas de IP com Zod e códigos de erro (Spec E2.5)

**Arquivos:**
- Modificar `BackEnd/src/modules/dev/dev.routes.ts` (rotas `/trusted-ips` e `/ip-bans`, orig. 895-958)
- Modificar `frontEnd/src/app/dev/security/page.tsx:59` (envia `label`, para compatibilidade até a E3)
- Teste: criar `BackEnd/src/modules/dev/__tests__/dev-ips.integration.test.ts`

- [ ] **Passo 1: teste que falha.** A montagem segue `presskit.integration.test.ts:1-45` (`app`, `generateAccessToken`, `inject` com cookie `env.COOKIE_NAME_ACCESS` e `origin: 'http://localhost:3000'`). Crie um usuário DEV e um ADMIN em `beforeAll`.
```ts
it('ADMIN recebe 403', async () => {
  expect((await inject('GET', '/api/dev/ip-bans', { ...admin, tipo: 'ADMIN' })).status).toBe(403);
});
it('valida o corpo e mapeia os códigos', async () => {
  const d = { ...dev, tipo: 'DEV' };
  expect((await inject('POST', '/api/dev/ip-bans', d, { ip: '198.51.100.20' })).body.code).toBe('VALIDATION_ERROR'); // sem motivo
  expect((await inject('POST', '/api/dev/ip-bans', d, { ip: 'xx', motivo: 'abc' })).body.code).toBe('IP_INVALIDO');
  expect((await inject('POST', '/api/dev/ip-bans', d, { ip: '127.0.0.1', motivo: 'abc' })).status).toBe(409); // IP do inject
  const ok = await inject('POST', '/api/dev/ip-bans', d, { ip: '198.51.100.20', motivo: 'abc' });
  expect(ok.status).toBe(201);
  expect(ok.body.ban.expiresAt).toBeNull();
  expect((await inject('DELETE', '/api/dev/ip-bans/198.51.100.99', d)).status).toBe(404);
  expect((await inject('POST', '/api/dev/trusted-ips', d, { ip: '198.51.100.21' })).status).toBe(400); // sem label
  expect((await inject('POST', '/api/dev/trusted-ips', d, { ip: '198.51.100.21', label: 'casa' })).status).toBe(201);
  expect((await inject('POST', '/api/dev/ip-bans', d, { ip: '198.51.100.21', motivo: 'abc' })).body.code).toBe('IP_CONFIAVEL');
  expect((await inject('DELETE', '/api/dev/trusted-ips/198.51.100.98', d)).status).toBe(404);
});
```
- [ ] **Passo 2:** rode o arquivo. Esperado: FAIL.
- [ ] **Passo 3: implementação.** Em `dev.routes.ts`, troque as 6 rotas de IP por:
```ts
const banSchema = z.object({
  ip: z.string().min(1).max(64),
  motivo: z.string().trim().min(3).max(500),
  duracaoHoras: z.number().int().min(1).max(8760).optional(),
});
const confiavelSchema = z.object({ ip: z.string().min(1).max(64), label: z.string().trim().min(1).max(100) });
const ERRO_IP: Record<CodigoErroIp, { status: number; mensagem: string }> = {
  IP_INVALIDO: { status: 400, mensagem: 'IP inválido.' },
  IP_DO_SOLICITANTE: { status: 409, mensagem: 'Não é possível banir o seu próprio IP.' },
  IP_CONFIAVEL: { status: 409, mensagem: 'IP está na lista de confiáveis. Remova-o antes de banir.' },
  BAN_NAO_ENCONTRADO: { status: 404, mensagem: 'Não há ban ativo para este IP.' },
  CONFIAVEL_NAO_ENCONTRADO: { status: 404, mensagem: 'IP não está na lista de confiáveis.' },
};

function solicitanteDe(request: FastifyRequest): Solicitante | null {
  const usuario = request.usuario;
  if (!usuario) return null;
  return { id: usuario.id, ip: request.ip, userAgent: request.headers['user-agent'] };
}

async function comErroIp(reply: FastifyReply, acao: () => Promise<FastifyReply>): Promise<FastifyReply> {
  try {
    return await acao();
  } catch (err) {
    if (err instanceof IpBanError) {
      const { status, mensagem } = ERRO_IP[err.code];
      return reply.status(status).send({ error: mensagem, code: err.code, statusCode: status });
    }
    throw err;
  }
}
```
  As rotas:
```ts
app.get('/trusted-ips', { preHandler: devMiddleware }, async (_request, reply) => reply.send({ trusted: await listarConfiaveis() }));

app.post('/trusted-ips', { preHandler: devMiddleware }, async (request, reply) => {
  const parsed = confiavelSchema.safeParse(request.body);
  if (!parsed.success) return reply.status(400).send({ error: 'Dados invalidos.', code: 'VALIDATION_ERROR', statusCode: 400, details: detalhesValidacao(parsed.error) });
  const solicitante = solicitanteDe(request);
  if (!solicitante) return reply.status(401).send({ error: 'Não autenticado.', code: 'UNAUTHORIZED', statusCode: 401 });
  return comErroIp(reply, async () => reply.status(201).send({ trusted: await confiarIp({ ...parsed.data, solicitante }) }));
});

app.delete('/trusted-ips/:ip', { preHandler: devMiddleware }, async (request, reply) => {
  const { ip } = request.params as { ip: string };
  const solicitante = solicitanteDe(request);
  if (!solicitante) return reply.status(401).send({ error: 'Não autenticado.', code: 'UNAUTHORIZED', statusCode: 401 });
  return comErroIp(reply, async () => { await removerConfianca({ ip, solicitante }); return reply.send({ ok: true }); });
});

app.get('/ip-bans', { preHandler: devMiddleware }, async (_request, reply) => reply.send({ bans: await listarBansAtivos() }));

app.post('/ip-bans', { preHandler: devMiddleware }, async (request, reply) => {
  const parsed = banSchema.safeParse(request.body);
  if (!parsed.success) return reply.status(400).send({ error: 'Dados invalidos.', code: 'VALIDATION_ERROR', statusCode: 400, details: detalhesValidacao(parsed.error) });
  const solicitante = solicitanteDe(request);
  if (!solicitante) return reply.status(401).send({ error: 'Não autenticado.', code: 'UNAUTHORIZED', statusCode: 401 });
  return comErroIp(reply, async () => reply.status(201).send({ ban: await banirIp({ ...parsed.data, solicitante }) }));
});

app.delete('/ip-bans/:ip', { preHandler: devMiddleware }, async (request, reply) => {
  const { ip } = request.params as { ip: string };
  const solicitante = solicitanteDe(request);
  if (!solicitante) return reply.status(401).send({ error: 'Não autenticado.', code: 'UNAUTHORIZED', statusCode: 401 });
  return comErroIp(reply, async () => { await revogarBan({ ip, solicitante }); return reply.send({ ok: true }); });
});
```
  Imports:
  - `import { z } from 'zod';`
  - `import type { FastifyReply, FastifyRequest } from 'fastify';`
  - `import { detalhesValidacao } from '../../utils/validation-details.js';`
  - de `../../services/ip-ban.service.js`: `banirIp, confiarIp, IpBanError, listarBansAtivos, listarConfiaveis, removerConfianca, revogarBan, type CodigoErroIp, type Solicitante`.
  
  Remova o import de `recarregarBans`, que agora é chamado pelo serviço.
- [ ] **Passo 4 (compatibilidade do front até a E3):** em `frontEnd/src/app/dev/security/page.tsx:59`, o body passa a ser `JSON.stringify({ ip, label: "Marcado pelo painel DEV" })`.
- [ ] **Passo 5:** rode o teste de integração, depois `npm run build && npm test`, e `cd ../frontEnd && npm run lint && npm run build`. Esperado: PASS.
- [ ] **Checkpoint:** `Fix: Rotas de IP do painel DEV com validacao, travas e auditoria`.

### Tarefa 2.8: motor de alertas com estado no banco e avaliador no serviço de Workers (Spec E2.6, D9, V1)

Contexto (V1): em produção, o web roda com `DISABLE_WORKERS=true` e o Workers com `false`. Hoje o motor só inicia em `server.ts:128` (bloco `!disableWorkers`), portanto **não roda em produção**. Depois desta tarefa, roda no `worker.ts`. O `server.ts` mantém a chamada só para o desenvolvimento local; com o índice parcial, dois avaliadores não duplicam incidente. O painel lê o banco, sem HTTP ao Workers.

**Arquivos:**
- Modificar `BackEnd/src/services/instance.service.ts`: acrescentar `snapshotMetricasSchema`, `SnapshotMetricas` e `getPublishedInstancesMetrics`
- Modificar `BackEnd/src/services/alert.service.ts`: arquivo inteiro
- Modificar `BackEnd/src/worker.ts`: iniciar em ~129-134 e parar em ~143-148
- Modificar `BackEnd/src/modules/dev/dev.routes.ts`: `GET /incidents` (orig. 960-971) e o import da linha 7
- Teste: criar `BackEnd/src/services/__tests__/alert.service.integration.test.ts`

- [ ] **Passo 1: teste que falha**
```ts
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { dbPrimary, disconnectDatabase } from '../../config/database.js';
import { avaliarAlertas, type FontesAlerta } from '../alert.service.js';

const db = dbPrimary();
const agora = () => new Date();
const inst = (totalRequests: number, totalErrors: number, p95: number) => ({
  instanceId: `i-${Math.random()}`, timestamp: Date.now(),
  metrics: { totalRequests, totalErrors, p95 },
});
const fonte = (lista: ReturnType<typeof inst>[] | null): FontesAlerta => ({ obterMetricasInstancias: async () => lista });
const abertos = (alert: string) => db.incident.count({ where: { alert, resolvedAt: null } });

beforeEach(async () => { await db.incident.deleteMany({ where: { alert: { in: ['error_rate_high', 'p95_high'] } } }); });
afterAll(async () => { await disconnectDatabase(); });

describe('avaliarAlertas', () => {
  it('dois avaliadores simultâneos abrem um único incidente', async () => {
    const ruim = fonte([inst(100, 50, 10)]);
    await Promise.all([avaliarAlertas(ruim, agora()), avaliarAlertas(ruim, agora())]);
    expect(await abertos('error_rate_high')).toBe(1);
  });
  it('condição falsa fecha o incidente aberto', async () => {
    await avaliarAlertas(fonte([inst(100, 50, 10)]), agora());
    await avaliarAlertas(fonte([inst(100, 0, 10)]), agora());
    expect(await abertos('error_rate_high')).toBe(0);
  });
  it('fonte indisponível não abre nem fecha', async () => {
    await avaliarAlertas(fonte([inst(100, 50, 10)]), agora());
    await avaliarAlertas(fonte(null), agora());
    await avaliarAlertas(fonte([]), agora());
    expect(await abertos('error_rate_high')).toBe(1);
  });
  it('p95 é o máximo entre instâncias com pelo menos 10 requisições', async () => {
    await avaliarAlertas(fonte([inst(5, 0, 5000), inst(100, 0, 100)]), agora());
    expect(await abertos('p95_high')).toBe(0);
    await avaliarAlertas(fonte([inst(100, 0, 1500), inst(100, 0, 100)]), agora());
    expect(await abertos('p95_high')).toBe(1);
  });
  it('FAILED antigo de e-mail não conta para o alerta', async () => {
    const duasHoras = new Date(Date.now() - 2 * 3_600_000);
    await db.emailJob.createMany({ data: Array.from({ length: 11 }, (_, i) => ({
      type: 'PEDIDO_CONFIRMADO_RESUMO' as const, to: `alerta-teste-${i}@example.test`, payloadJson: {}, status: 'FAILED' as const, createdAt: duasHoras, scheduledAt: duasHoras,
    })) });
    const recentes = await db.emailJob.count({ where: { status: 'FAILED', createdAt: { gte: new Date(Date.now() - 3_600_000) } } });
    await avaliarAlertas(fonte([inst(100, 0, 10)]), agora());
    const aberto = await db.incident.findFirst({ where: { alert: 'email_queue_failed', resolvedAt: null } });
    if (recentes <= 10) expect(aberto).toBeNull();
    await db.emailJob.deleteMany({ where: { to: { startsWith: 'alerta-teste-' } } });
  });
});
```
- [ ] **Passo 2:** rode o arquivo pelo comando de integração de um arquivo. Esperado: FAIL.
- [ ] **Passo 3a: `instance.service.ts`** (acrescentar; o resto do arquivo não muda)
```ts
import { z } from 'zod';

// Só os campos que o motor de alertas usa, validados na leitura do Redis.
export const snapshotMetricasSchema = z.object({
  instanceId: z.string(),
  timestamp: z.number(),
  metrics: z.object({ totalRequests: z.number(), totalErrors: z.number(), p95: z.number() }),
});
export type SnapshotMetricas = z.infer<typeof snapshotMetricasSchema>;

/**
 * Snapshots publicados pelas instâncias web nos últimos 90 s, sem incluir o processo atual.
 * Usado pelo avaliador de alertas no serviço de Workers. `null` = Redis indisponível (sem decisão).
 */
export async function getPublishedInstancesMetrics(): Promise<SnapshotMetricas[] | null> {
  if (!redisClient) return null;
  try {
    const todos = await redisClient.hgetall(HASH_KEY);
    const corte = Date.now() - 90_000;
    const lista: SnapshotMetricas[] = [];
    for (const json of Object.values(todos)) {
      let bruto: unknown;
      try { bruto = JSON.parse(json); } catch { continue; } // snapshot corrompido: ignorado, os demais valem
      const resultado = snapshotMetricasSchema.safeParse(bruto);
      if (resultado.success && resultado.data.timestamp > corte) lista.push(resultado.data);
    }
    return lista;
  } catch (err) {
    console.error('[AlertEngine] metricas das instancias indisponiveis', { erro: err instanceof Error ? err.message : String(err) });
    return null;
  }
}
```
- [ ] **Passo 3b: `alert.service.ts`** (substitui o arquivo)
```ts
import { dbPrimary } from '../config/database.js';
import { getPublishedInstancesMetrics, type SnapshotMetricas } from './instance.service.js';

// Avaliador de alertas (Spec E2.6). O estado vive no banco: índice único parcial
// incidents_alert_aberto_key garante no máximo um incidente aberto por alerta, mesmo com dois avaliadores.
type Db = ReturnType<typeof dbPrimary>;
type Decisao =
  | { name: string; severity: 'P1' | 'P2'; service: string; condition: boolean; message: string }
  | { name: string; indisponivel: true };

export type FontesAlerta = { obterMetricasInstancias(): Promise<SnapshotMetricas[] | null> };
const fontesPadrao: FontesAlerta = { obterMetricasInstancias: getPublishedInstancesMetrics };

const MIN_REQUISICOES_P95 = 10;
const MIN = 60_000;

export const DIAGNOSES: Record<string, { cause: string; action: string }> = {
  error_rate_high: {
    cause: 'Alta taxa de erros 5xx — pode ser crash no handler, banco indisponível ou deploy com bug',
    action: 'Verifique /dev/errors e os logs do serviço Backend no Railway',
  },
  p95_high: {
    cause: 'Latência alta — possível query N+1, índice faltando no banco ou Redis lento',
    action: 'Verifique /dev/performance (rotas lentas) e /dev/cache (latência do Redis)',
  },
  email_queue_failed: {
    cause: 'Worker de e-mail falhando — Resend com problema ou payload inválido',
    action: 'Verifique /dev/queues e os logs do serviço Workers no Railway',
  },
  notification_queue_stalled: {
    cause: 'Worker de notificações in-app parado ou falhando; a fila notificacoes está acumulando jobs',
    action: 'Verifique /dev/queues e os logs do serviço Workers no Railway',
  },
};

const msgErro = (err: unknown) => (err instanceof Error ? err.message : String(err));

async function checagensHttp(fontes: FontesAlerta): Promise<Decisao[]> {
  const instancias = await fontes.obterMetricasInstancias();
  if (!instancias || instancias.length === 0) {
    return [{ name: 'error_rate_high', indisponivel: true }, { name: 'p95_high', indisponivel: true }];
  }
  const total = instancias.reduce((s, i) => s + i.metrics.totalRequests, 0);
  const erros = instancias.reduce((s, i) => s + i.metrics.totalErrors, 0);
  const taxa = total > 0 ? erros / total : 0;
  const comTrafego = instancias.filter((i) => i.metrics.totalRequests >= MIN_REQUISICOES_P95);
  const p95 = comTrafego.length > 0 ? Math.max(...comTrafego.map((i) => i.metrics.p95)) : 0;
  return [
    { name: 'error_rate_high', severity: 'P1', service: 'web', condition: total > 10 && taxa > 0.1,
      message: `Taxa de erro ${(taxa * 100).toFixed(1)}% > 10% (5 min, ${instancias.length} instância(s))` },
    { name: 'p95_high', severity: 'P2', service: 'web', condition: p95 > 1000,
      message: `p95 ${p95}ms > 1000ms (máximo entre instâncias, 5 min)` },
  ];
}

async function checagemEmail(db: Db, agora: Date): Promise<Decisao> {
  try {
    const [falhas, atrasados] = await Promise.all([
      db.emailJob.count({ where: { status: 'FAILED', createdAt: { gte: new Date(agora.getTime() - 60 * MIN) } } }),
      db.emailJob.count({ where: { status: 'PENDING', scheduledAt: { lt: new Date(agora.getTime() - 10 * MIN) } } }),
    ]);
    return { name: 'email_queue_failed', severity: 'P1', service: 'email_worker', condition: falhas > 10 || atrasados > 50,
      message: `E-mail: ${falhas} FAILED na última hora, ${atrasados} PENDING há mais de 10 min` };
  } catch (err) {
    console.error('[AlertEngine] checagem de e-mail falhou', { erro: msgErro(err) });
    return { name: 'email_queue_failed', indisponivel: true };
  }
}

async function checagemNotificacoes(db: Db, agora: Date): Promise<Decisao> {
  try {
    const [falhas, pendentes, travados] = await Promise.all([
      db.notificacaoJob.count({ where: { status: 'FAILED', createdAt: { gte: new Date(agora.getTime() - 60 * MIN) } } }),
      db.notificacaoJob.count({ where: { status: 'PENDING' } }),
      db.notificacaoJob.count({ where: { status: 'PROCESSING', scheduledAt: { lt: new Date(agora.getTime() - 10 * MIN) } } }),
    ]);
    return { name: 'notification_queue_stalled', severity: 'P1', service: 'notificacoes_worker',
      condition: falhas > 0 || pendentes > 50 || travados > 0,
      message: `Notificações: ${falhas} FAILED na última hora, ${pendentes} PENDING, ${travados} PROCESSING há mais de 10 min` };
  } catch (err) {
    console.error('[AlertEngine] checagem de notificações falhou', { erro: msgErro(err) });
    return { name: 'notification_queue_stalled', indisponivel: true };
  }
}

export async function avaliarAlertas(fontes: FontesAlerta = fontesPadrao, agora: Date = new Date()): Promise<void> {
  const db = dbPrimary();
  const decisoes = [...(await checagensHttp(fontes)), await checagemEmail(db, agora), await checagemNotificacoes(db, agora)];
  for (const d of decisoes) {
    if ('indisponivel' in d) continue; // sem dado, sem decisão: não abre nem fecha
    try {
      if (d.condition) {
        await db.incident.createMany({
          data: [{ severity: d.severity, alert: d.name, message: d.message, service: d.service, startedAt: agora }],
          skipDuplicates: true, // ON CONFLICT DO NOTHING contra o índice parcial
        });
        await db.incident.updateMany({ where: { alert: d.name, resolvedAt: null }, data: { message: d.message } });
      } else {
        await db.incident.updateMany({ where: { alert: d.name, resolvedAt: null }, data: { resolvedAt: agora } });
      }
    } catch (err) {
      console.error('[AlertEngine] falha ao gravar incidente', { alert: d.name, erro: msgErro(err) });
    }
  }
}

let intervalo: NodeJS.Timeout | null = null;
let emAndamento = false;

export function iniciarAlertEngine(): void {
  if (intervalo) return;
  intervalo = setInterval(() => {
    if (emAndamento) return; // avaliação anterior ainda rodando: pula este ciclo
    emAndamento = true;
    avaliarAlertas()
      .catch((err) => console.error('[AlertEngine] falha na avaliação', { erro: msgErro(err) }))
      .finally(() => { emAndamento = false; });
  }, 60_000);
  console.log('⚡ AlertEngine: ativo (60s)');
}

export function pararAlertEngine(): void {
  if (intervalo) { clearInterval(intervalo); intervalo = null; }
}
```
- [ ] **Passo 3c: `worker.ts`.** `import { iniciarAlertEngine, pararAlertEngine } from './services/alert.service.js';`. Chame `iniciarAlertEngine();` logo depois de `iniciarMetaEventsWorker();` (~134) e pare o avaliador como na Tarefa 2.8b.
- [ ] **Passo 3d: `GET /api/dev/incidents`** (temporário até a E3c, com o mesmo formato de resposta). Troque o import da linha 7 por `import { DIAGNOSES } from '../../services/alert.service.js';` e o corpo por:
```ts
const [active, recent] = await Promise.all([
  prisma.incident.findMany({ where: { resolvedAt: null }, orderBy: { startedAt: 'desc' } }),
  prisma.incident.findMany({ orderBy: { startedAt: 'desc' }, take: 20 }),
]);
const alertStates = active.map((i) => ({ name: i.alert, active: true, message: i.message, service: i.service ?? undefined, detectedAt: i.startedAt }));
const diagnosis = active.map((i) => ({ alert: i.alert, active: true, ...(DIAGNOSES[i.alert] ?? {}) }));
return reply.send({ active, recent, alertStates, diagnosis });
```
- [ ] **Passo 4:** teste de integração, depois `npm run build && npm test`. Esperado: PASS. `git grep -n "getAlertStates\|getDiagnosis" -- src` não devolve nada.
- [ ] **Checkpoint:** `Fix: Motor de alertas no servico de Workers com estado no banco e sem incidentes duplicados`.

### Tarefa 2.8b: shutdown espera a avaliação em curso (Spec A2.14; correção da revisão da E2)

**Arquivos:** modificar `BackEnd/src/services/alert.service.ts` (fim do arquivo), `BackEnd/src/worker.ts` (`shutdown`) e `BackEnd/src/server.ts` (handlers `SIGINT`/`SIGTERM`). Criar o teste `BackEnd/src/services/__tests__/alert-engine-parada.test.ts`.

- [ ] **Passo 1: teste que falha**
```ts
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ metricas: vi.fn() }));
vi.mock('../../config/database.js', () => ({ dbPrimary: () => ({}) }));
vi.mock('../instance.service.js', () => ({ getPublishedInstancesMetrics: mocks.metricas }));

import { iniciarAlertEngine, pararAlertEngine } from '../alert.service.js';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('pararAlertEngine (shutdown)', () => {
  it('para o agendamento e só resolve depois da avaliação em curso', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    let liberar!: (v: null) => void;
    mocks.metricas.mockReturnValue(new Promise((r) => { liberar = r; }));
    iniciarAlertEngine();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mocks.metricas).toHaveBeenCalledTimes(1);
    let parou = false;
    const parada = pararAlertEngine().then(() => { parou = true; });
    await Promise.resolve();
    expect(parou).toBe(false);
    liberar(null);
    await parada;
    expect(parou).toBe(true);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(mocks.metricas).toHaveBeenCalledTimes(1); // não agenda de novo
  });
  it('sem avaliação em curso, resolve na hora', async () => {
    await expect(pararAlertEngine()).resolves.toBeUndefined();
  });
});
```
- [ ] **Passo 2:** `npx vitest run src/services/__tests__/alert-engine-parada.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: implementação**
  - Em `alert.service.ts`, substitua do `let intervalo` até o fim do arquivo por:
```ts
let intervalo: NodeJS.Timeout | null = null;
let avaliacaoEmCurso: Promise<void> | null = null;

export function iniciarAlertEngine(): void {
  if (intervalo) return;
  intervalo = setInterval(() => {
    if (avaliacaoEmCurso) return; // avaliação anterior ainda rodando: pula este ciclo
    avaliacaoEmCurso = avaliarAlertas()
      .catch((err) => console.error('[AlertEngine] falha na avaliação', { erro: msgErro(err) }))
      .finally(() => { avaliacaoEmCurso = null; });
  }, 60_000);
  console.log('⚡ AlertEngine: ativo (60s)');
}

/** Para o agendamento e espera a avaliação em curso: o shutdown não desconecta o banco no meio dela. */
export async function pararAlertEngine(): Promise<void> {
  if (intervalo) { clearInterval(intervalo); intervalo = null; }
  await avaliacaoEmCurso;
}
```
  - `worker.ts`: em `shutdown`, remova `pararAlertEngine();` e chame `await pararAlertEngine();` logo depois do `console.log` inicial, antes de `await pararWorker();`.
  - `server.ts`: nos dois handlers, troque `pararAlertEngine();` por `await pararAlertEngine();`, na mesma posição.
- [ ] **Passo 4:** rode o teste. Esperado: PASS. Depois, `npm run build && npm test`. Lint pela Regra 5.
- [ ] **Checkpoint:** `Fix: Shutdown espera a avaliacao de alertas em curso`.

### Tarefa 2.9: retenção de `security_events` em 190 dias (Spec E2.7, D2)

> Pré-condição: V4 feita, sem projeção acima de 1 GB (ou Pedro autorizou seguir).

**Arquivos:**
- Modificar `BackEnd/src/services/retencao-acesso.service.ts`: acrescentar `RETENCAO_LOGS_DIAS` e `limparLogsTecnicos`
- Modificar `BackEnd/src/workers/expiration.worker.ts:291-297`: usar `limparLogsTecnicos`
- Teste: criar `BackEnd/src/services/__tests__/retencao-logs.test.ts`

- [ ] **Passo 1: teste que falha**
```ts
import { describe, expect, it, vi } from 'vitest';
import { limparLogsTecnicos, RETENCAO_LOGS_DIAS, RETENCAO_REGISTRO_ACESSO_DIAS } from '../retencao-acesso.service.js';

const fake = () => {
  const mk = () => ({ deleteMany: vi.fn().mockResolvedValue({ count: 0 }) });
  return { slowRequestLog: mk(), errorLog: mk(), webhookLog: mk(), workerLog: mk(), securityEvent: mk() };
};
const DIA = 86400_000;

describe('limparLogsTecnicos', () => {
  it('prazos da Política: seguranca 190, erros e webhooks 30, slow 14, workers 7', () => {
    expect(RETENCAO_LOGS_DIAS).toEqual({ seguranca: RETENCAO_REGISTRO_ACESSO_DIAS, erros: 30, webhooks: 30, lentas: 14, workers: 7 });
    expect(RETENCAO_REGISTRO_ACESSO_DIAS).toBe(190);
  });
  it('apaga security_events com mais de 190 dias e preserva 189', async () => {
    const db = fake();
    const agora = Date.UTC(2027, 5, 30);
    await limparLogsTecnicos(db, agora);
    const corte: Date = db.securityEvent.deleteMany.mock.calls[0][0].where.timestamp.lt;
    expect(corte.getTime()).toBe(agora - 190 * DIA);
    expect(new Date(agora - 191 * DIA) < corte).toBe(true);
    expect(new Date(agora - 189 * DIA) < corte).toBe(false);
    expect(db.errorLog.deleteMany.mock.calls[0][0].where.timestamp.lt.getTime()).toBe(agora - 30 * DIA);
  });
});
```
- [ ] **Passo 2:** `npx vitest run src/services/__tests__/retencao-logs.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: implementação** (acrescentar em `retencao-acesso.service.ts`)
```ts
/** Prazos dos logs técnicos e de segurança (Política, seção 11; Spec D2). */
export const RETENCAO_LOGS_DIAS = {
  seguranca: RETENCAO_REGISTRO_ACESSO_DIAS, // registros de acesso e segurança: 6 meses (Marco Civil)
  erros: 30,
  webhooks: 30,
  lentas: 14,
  workers: 7,
} as const;

type ApagaPorData = { deleteMany(args: { where: { timestamp: { lt: Date } } }): Contagem };
type DbLogs = { slowRequestLog: ApagaPorData; errorLog: ApagaPorData; webhookLog: ApagaPorData; workerLog: ApagaPorData; securityEvent: ApagaPorData };

export async function limparLogsTecnicos(db: DbLogs, agora = Date.now()) {
  const antes = (dias: number) => ({ where: { timestamp: { lt: new Date(agora - dias * 86400_000) } } });
  const [lentas, erros, webhooks, workers, seguranca] = await Promise.all([
    db.slowRequestLog.deleteMany(antes(RETENCAO_LOGS_DIAS.lentas)),
    db.errorLog.deleteMany(antes(RETENCAO_LOGS_DIAS.erros)),
    db.webhookLog.deleteMany(antes(RETENCAO_LOGS_DIAS.webhooks)),
    db.workerLog.deleteMany(antes(RETENCAO_LOGS_DIAS.workers)),
    db.securityEvent.deleteMany(antes(RETENCAO_LOGS_DIAS.seguranca)),
  ]);
  return { lentas: lentas.count, erros: erros.count, webhooks: webhooks.count, workers: workers.count, seguranca: seguranca.count };
}
```
  Em `expiration.worker.ts`, troque o `Promise.all` das linhas 291-297 por `const logs = await limparLogsTecnicos(db, agora);` e importe a função. Na linha 303 use `logs.lentas + logs.erros + logs.webhooks + logs.workers + logs.seguranca` no lugar de `slowDel.count + ... + securityDel.count`. Na mensagem da linha 306, use `logs.lentas`, `logs.erros`, `logs.webhooks`, `logs.workers` e `logs.seguranca` nos lugares correspondentes.
- [ ] **Passo 4:** teste e depois `npm run build && npm test`. Esperado: PASS.
- [ ] **Checkpoint:** `Feat: Eventos de seguranca retidos por 190 dias (registros de acesso)`.

### Tarefa 2.10: script de limpeza pós-rollout

**Arquivos:**
- Criar `BackEnd/prisma/scripts/seguranca-remover-emails.sql`
- Modificar `BackEnd/package.json` (scripts)

- [ ] **Passo 1:** SQL:
```sql
-- Pós-rollout da E2 (Spec Revisão do Painel DEV): remove e-mail em claro gravado por instâncias antigas durante o deploy.
UPDATE "security_events" SET "details" = "details" - 'email' WHERE "details" ? 'email';
```
- [ ] **Passo 2:** em `package.json`, ao lado de `db:rollback-rls:production`:
```json
"db:seguranca:remover-emails": "node scripts/assert-local-database.mjs && prisma db execute --schema prisma/schema.prisma --file prisma/scripts/seguranca-remover-emails.sql",
"db:seguranca:remover-emails:production": "node scripts/assert-production-database.mjs && prisma db execute --schema prisma/schema.prisma --file prisma/scripts/seguranca-remover-emails.sql",
```
- [ ] **Passo 3:** com o banco local (`npm run local:up`), `npm run db:seguranca:remover-emails`. Esperado: termina sem erro.
- [ ] **Checkpoint:** `Feat: Script de limpeza de e-mail na trilha de seguranca`.

### Tarefa 2.11: verificação e deploy da E2

- [ ] **Passo 1:** `cd BackEnd && npm run build && npm test`, suíte de integração completa; `cd ../frontEnd && npm run lint && npm test && npm run build`. Esperado: PASS.
- [ ] **Passo 2 (manual, local):** login de um usuário DEV grava `LOGIN_OK` com `details.userTipo = 'DEV'` (A2.1); uma requisição a `/api/admin/...` com origem bloqueada grava `ORIGIN_BLOCKED` (A2.2).
- [ ] **Passo 2b (Pedro, produção, só leitura): V9 da Spec.** Rode a consulta da V9 e compare cada linha devolvida com `canonicalizarIp`. Se alguma diferir, Pedro decide a correção (com confirmação) antes do item 2 do Passo 3. Sem linhas, ou com elas corrigidas, siga.
- [ ] **Passo 3: deploy (Pedro, com confirmação explícita para cada comando de produção).**
  1. Vercel: o front com o `label` da Tarefa 2.7, Passo 4. Vai **antes** do backend: o backend antigo aceita `label`.
  2. `cd BackEnd && npm run db:deploy:production`. Aplica a M2.1 e roda `verify-privileges --expect=schema`. Esperado: sucesso.
  3. Railway: serviços Backend e Workers.
  4. Com todas as instâncias novas no ar: `npm run db:seguranca:remover-emails:production`.
  5. Conferir:
     - nos logs do Workers, `⚡ AlertEngine: ativo (60s)`; nos do web, essa linha não aparece;
     - `SELECT alert, count(*) FROM incidents WHERE resolved_at IS NULL GROUP BY alert;` devolve no máximo 1 por alerta (A2.10);
     - `SELECT count(*) FROM security_events WHERE details ? 'email';` devolve 0 (A2.3);
     - login DEV em produção gera `LOGIN_OK` (A2.1).
- [ ] **Rollback E2:**
  - Código: revert e redeploy.
  - Banco: a M2.1 é compatível com o código antigo (coluna nula, índices); não precisa desfazer. Se o motor antigo voltar, o índice parcial só faz o `create` duplicado falhar, e ele já é engolido pelo `.catch(() => {})` antigo.
  - A remoção de e-mail é irreversível por decisão (D2).
  - O revert devolve o comportamento do HEAD `28505cb`: `auth.routes.ts:505,521` volta a gravar `details.email` em claro, e a limpeza antiga (`expiration.worker.ts:296`) volta a apagar `security_events` com mais de 14 dias. O e-mail fica, então, com a retenção antiga de 14 dias, como antes da E2.
  - Quanto mais tarde o rollback, mais trilha com mais de 14 dias se perde na primeira limpeza. Se a trilha já tiver valor de investigação, Pedro decide antes; a alternativa é reverter só o commit defeituoso e manter a Tarefa 2.9.
  - Ao reimplantar a E2, o item 4 do Passo 3 (`db:seguranca:remover-emails:production`, idempotente) é obrigatório de novo, com confirmação de Pedro. É ele que impede que os e-mails gravados durante o rollback fiquem 190 dias.

---

## Etapa E3 — Central de logs, Erros, Webhooks e Filas

Ordem de deploy (D10): **E3a**, backend com rotas novas e antigas (Tarefas 3.1 a 3.8) → **E3b**, frontend (3.9 a 3.15) → **E3c**, backend sem `/security` e `/incidents` (3.16).

Zod do backend é a v4 (`BackEnd/package.json`): datas com `z.iso.datetime({ offset: true })` e números de query com `z.coerce.number()`.

### Tarefa 3.1: cursor keyset e helpers de resumo

**Arquivos:**
- Criar `BackEnd/src/modules/dev/logs-cursor.ts`
- Criar `BackEnd/src/modules/dev/seguranca-resumo.ts`
- Modificar `BackEnd/src/services/security.service.ts`: acrescentar `lerFalhasGravacaoHoje`
- Teste: criar `BackEnd/src/modules/dev/__tests__/logs-cursor.test.ts`

- [ ] **Passo 1: teste que falha**
```ts
import { describe, expect, it } from 'vitest';
import { codificarCursor, decodificarCursor, paginar } from '../logs-cursor.js';

describe('cursor keyset', () => {
  it('ida e volta', () => {
    const t = new Date('2026-12-20T10:00:00.123Z');
    expect(decodificarCursor(codificarCursor(t, 'abc'))).toEqual({ t, id: 'abc' });
  });
  it('cursor inválido vira null', () => {
    expect(decodificarCursor('nao-e-base64-json')).toBeNull();
    expect(decodificarCursor(Buffer.from('{"t":"x","id":"a"}').toString('base64url'))).toBeNull();
  });
  it('paginar corta em limit e só devolve cursor quando há mais', () => {
    const linhas = [3, 2, 1].map((n) => ({ id: `i${n}`, timestamp: new Date(n * 1000) }));
    const p = paginar(linhas, 2, (l) => l.timestamp);
    expect(p.itens.map((l) => l.id)).toEqual(['i3', 'i2']);
    expect(decodificarCursor(p.proximoCursor!)).toEqual({ t: new Date(2000), id: 'i2' });
    expect(paginar(linhas.slice(0, 2), 2, (l) => l.timestamp).proximoCursor).toBeNull();
  });
});
```
- [ ] **Passo 2:** `npx vitest run src/modules/dev/__tests__/logs-cursor.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: `logs-cursor.ts`**
```ts
import { z } from 'zod';

// Cursor opaco da paginação keyset da Central (ordem: data desc, id desc). Spec E3.1, D12.
const cursorSchema = z.object({ t: z.iso.datetime(), id: z.string().min(1).max(64) });
export type Cursor = { t: Date; id: string };

export function codificarCursor(t: Date, id: string): string {
  return Buffer.from(JSON.stringify({ t: t.toISOString(), id })).toString('base64url');
}

export function decodificarCursor(valor: string): Cursor | null {
  let bruto: unknown;
  try { bruto = JSON.parse(Buffer.from(valor, 'base64url').toString('utf8')); } catch { return null; } // texto que não é JSON = cursor inválido
  const r = cursorSchema.safeParse(bruto);
  return r.success ? { t: new Date(r.data.t), id: r.data.id } : null;
}

// Recebe limit+1 linhas já ordenadas; devolve no máximo `limit` e o cursor da última, se houver mais.
export function paginar<T extends { id: string }>(linhas: T[], limit: number, data: (l: T) => Date) {
  const itens = linhas.slice(0, limit);
  const ultima = itens[itens.length - 1];
  return { itens, proximoCursor: linhas.length > limit && ultima ? codificarCursor(data(ultima), ultima.id) : null };
}
```
- [ ] **Passo 4: `lerFalhasGravacaoHoje`** (em `security.service.ts`)
```ts
export async function lerFalhasGravacaoHoje(): Promise<number | null> {
  if (!redisClient) return null;
  try {
    const valor = await redisClient.get(chaveFalhasGravacao());
    return valor ? Number(valor) : 0;
  } catch (err) {
    console.error('[security-log-falha] leitura do contador falhou', { erro: err instanceof Error ? err.message : String(err) });
    return null;
  }
}
```
- [ ] **Passo 5: `seguranca-resumo.ts`.** Usado pela Central (`/logs/resumo`) e pelo Overview (`/dashboard`).
```ts
import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { lerFalhasGravacaoHoje } from '../../services/security.service.js';
import { listarBansAtivos } from '../../services/ip-ban.service.js';

export async function confiaveisAtuais(): Promise<string[]> {
  return (await prisma.trustedIp.findMany({ select: { ip: true } })).map((r) => r.ip);
}

// IP confiável sai; evento sem IP (ex.: identidade) sempre fica. `notIn` sozinho descartaria os nulos.
export function filtroSemConfiaveis(confiaveis: string[]): Prisma.SecurityEventWhereInput {
  return confiaveis.length === 0 ? {} : { OR: [{ ip: null }, { ip: { notIn: confiaveis } }] };
}

export async function resumoSeguranca24h() {
  const desde = new Date(Date.now() - 86_400_000);
  const confiaveis = await confiaveisAtuais();
  const filtro = { AND: [{ timestamp: { gte: desde } }, filtroSemConfiaveis(confiaveis)] };
  const [porTipo, incidentesAbertos, bans, falhasGravacaoHoje] = await Promise.all([
    prisma.securityEvent.groupBy({ by: ['event'], where: filtro, _count: { id: true }, orderBy: { _count: { id: 'desc' } } }),
    prisma.incident.count({ where: { resolvedAt: null } }),
    listarBansAtivos(),
    lerFalhasGravacaoHoje(),
  ]);
  const eventosPorTipo = porTipo.map((g) => ({ event: g.event, count: g._count.id }));
  return {
    eventosPorTipo,
    eventos24h: eventosPorTipo.reduce((s, g) => s + g.count, 0),
    incidentesAbertos,
    bansAtivos: bans.length,
    falhasGravacaoHoje,
  };
}
```
- [ ] **Passo 6:** teste do Passo 2 e `npm run build`. Esperado: PASS.
- [ ] **Checkpoint:** junto com a Tarefa 3.4.

### Tarefa 3.2: `GET /api/dev/logs/seguranca` e `/resumo`

**Arquivos:**
- Criar `BackEnd/src/modules/dev/logs.routes.ts`
- Modificar `BackEnd/src/app.ts`: depois da linha 218, `app.register(devLogsRoutes, { prefix: '/api/dev/logs' });`, com o import
- Teste: criar `BackEnd/src/modules/dev/__tests__/dev-logs.integration.test.ts`

- [ ] **Passo 1: teste que falha.** Montagem como em `presskit.integration.test.ts:1-45`. `beforeAll` cria DEV e ADMIN.
```ts
const run = randomUUID().slice(0, 6);
const d = () => ({ ...dev, tipo: 'DEV' });
it('ADMIN recebe 403 nas rotas da Central', async () => {
  for (const url of ['/api/dev/logs/seguranca', '/api/dev/logs/resumo', '/api/dev/logs/auditoria', '/api/dev/logs/incidentes']) {
    expect((await inject('GET', url, { ...admin, tipo: 'ADMIN' })).status).toBe(403);
  }
});
it('evento sem IP aparece; IP confiável some por padrão e aparece com incluirConfiaveis', async () => {
  const usuarioId = `u-${run}`;
  await db.securityEvent.create({ data: { event: 'MAGIC_LINK_USED', userId: usuarioId } });
  await db.trustedIp.upsert({ where: { ip: '203.0.113.7' }, create: { ip: '203.0.113.7', label: 'teste' }, update: {} });
  await db.securityEvent.create({ data: { event: 'LOGIN_OK', userId: usuarioId, ip: '203.0.113.7' } });
  const padrao = await inject('GET', `/api/dev/logs/seguranca?usuarioId=${usuarioId}`, d());
  expect(padrao.body.itens.map((e: { event: string }) => e.event)).toEqual(['MAGIC_LINK_USED']);
  const todos = await inject('GET', `/api/dev/logs/seguranca?usuarioId=${usuarioId}&incluirConfiaveis=true`, d());
  expect(todos.body.itens).toHaveLength(2);
  expect(todos.body.itens.find((e: { ip: string | null }) => e.ip === '203.0.113.7').ipConfiavel).toBe(true);
});
it('valida limit, período, evento e cursor', async () => {
  expect((await inject('GET', '/api/dev/logs/seguranca?limit=101', d())).status).toBe(400);
  const desde = new Date(Date.now() - 191 * 86_400_000).toISOString();
  expect((await inject('GET', `/api/dev/logs/seguranca?desde=${encodeURIComponent(desde)}`, d())).body.code).toBe('PERIODO_INVALIDO');
  expect((await inject('GET', '/api/dev/logs/seguranca?eventos=NAO_EXISTE', d())).status).toBe(400);
  expect((await inject('GET', '/api/dev/logs/seguranca?cursor=xyz', d())).body.code).toBe('CURSOR_INVALIDO');
});
it('paginação por cursor não repete nem pula com eventos novos entre páginas', async () => {
  const usuarioId = `p-${run}`;
  for (let i = 0; i < 5; i++) await db.securityEvent.create({ data: { event: 'LOGIN_FAILED', userId: usuarioId, ip: '192.0.2.1' } });
  const p1 = await inject('GET', `/api/dev/logs/seguranca?usuarioId=${usuarioId}&limit=2`, d());
  await db.securityEvent.create({ data: { event: 'LOGIN_FAILED', userId: usuarioId, ip: '192.0.2.1' } }); // chega entre páginas
  const p2 = await inject('GET', `/api/dev/logs/seguranca?usuarioId=${usuarioId}&limit=2&cursor=${p1.body.proximoCursor}`, d());
  const p3 = await inject('GET', `/api/dev/logs/seguranca?usuarioId=${usuarioId}&limit=2&cursor=${p2.body.proximoCursor}`, d());
  const ids = [...p1.body.itens, ...p2.body.itens, ...p3.body.itens].map((e: { id: string }) => e.id);
  expect(new Set(ids).size).toBe(5);
  expect(p3.body.proximoCursor).toBeNull();
});
it('resumo devolve as contagens', async () => {
  const r = await inject('GET', '/api/dev/logs/resumo', d());
  expect(r.status).toBe(200);
  expect(r.body).toEqual(expect.objectContaining({ eventosPorTipo: expect.any(Array), incidentesAbertos: expect.any(Number), bansAtivos: expect.any(Number) }));
});
```
- [ ] **Passo 2:** rode o arquivo. Esperado: FAIL (404 nas rotas).
- [ ] **Passo 3: `logs.routes.ts`** (parte de segurança; as Tarefas 3.3 e 3.4 acrescentam rotas no mesmo arquivo)
```ts
import type { FastifyInstance, FastifyReply } from 'fastify';
import { canonicalizarIp } from '../../services/client-ip.service.js';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { devMiddleware } from '../../middlewares/auth.middleware.js';
import { prisma } from '../../config/database.js';
import { SECURITY_EVENTS, type SecurityEventType } from '../../services/security.service.js';
import { listarBansAtivos } from '../../services/ip-ban.service.js';
import { detalhesValidacao } from '../../utils/validation-details.js';
import { decodificarCursor, paginar, type Cursor } from './logs-cursor.js';
import { confiaveisAtuais, filtroSemConfiaveis, resumoSeguranca24h } from './seguranca-resumo.js';

const DIA = 86_400_000;
const booleano = z.enum(['true', 'false']).transform((v) => v === 'true');
const limite = (padrao: number) => z.coerce.number().int().min(1).max(100).default(padrao);
const periodo = { desde: z.iso.datetime({ offset: true }).optional(), ate: z.iso.datetime({ offset: true }).optional() };
const eventoSchema = z.enum(SECURITY_EVENTS);

const segurancaQuery = z.object({
  ...periodo,
  eventos: z.string().max(2000).optional()
    .transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : undefined))
    .pipe(z.array(eventoSchema).max(20).optional()),
  ip: z.string().max(64).transform((v, ctx) => {
    const ip = canonicalizarIp(v); // mesma forma de request.ip, security_events.ip e dos bans (Spec E2.4)
    if (!ip) { ctx.addIssue({ code: 'custom', message: 'IP inválido' }); return z.NEVER; }
    return ip;
  }).optional(),
  usuarioId: z.string().min(1).max(64).optional(),
  rota: z.string().min(1).max(200).optional(),
  privilegiados: booleano.optional(),
  incluirConfiaveis: booleano.default(false),
  cursor: z.string().max(500).optional(),
  limit: limite(50),
});

function erro(reply: FastifyReply, status: number, code: string, error: string, details?: unknown) {
  return reply.status(status).send({ error, code, statusCode: status, ...(details ? { details } : {}) });
}

// Período padrão: [ate - padraoMs, ate]; intervalo maior que maxDias é recusado.
export function resolverPeriodo(desde: string | undefined, ate: string | undefined, padraoMs: number, maxDias: number) {
  const fim = ate ? new Date(ate) : new Date();
  const inicio = desde ? new Date(desde) : new Date(fim.getTime() - padraoMs);
  if (inicio > fim || fim.getTime() - inicio.getTime() > maxDias * DIA) return null;
  return { inicio, fim };
}

function lerCursor(valor: string | undefined): Cursor | null | 'invalido' {
  if (!valor) return null;
  return decodificarCursor(valor) ?? 'invalido';
}

export async function devLogsRoutes(app: FastifyInstance) {
  app.get('/seguranca', { preHandler: devMiddleware }, async (request, reply) => {
    const q = segurancaQuery.safeParse(request.query);
    if (!q.success) return erro(reply, 400, 'VALIDATION_ERROR', 'Parâmetros inválidos.', detalhesValidacao(q.error));
    const p = resolverPeriodo(q.data.desde, q.data.ate, DIA, 190);
    if (!p) return erro(reply, 400, 'PERIODO_INVALIDO', 'Período inválido (máximo de 190 dias, início antes do fim).');
    const cursor = lerCursor(q.data.cursor);
    if (cursor === 'invalido') return erro(reply, 400, 'CURSOR_INVALIDO', 'Cursor inválido.');

    const confiaveis = await confiaveisAtuais();
    const and: Prisma.SecurityEventWhereInput[] = [{ timestamp: { gte: p.inicio, lte: p.fim } }];
    if (q.data.eventos) and.push({ event: { in: q.data.eventos satisfies SecurityEventType[] } });
    if (q.data.ip) and.push({ ip: q.data.ip });
    if (q.data.usuarioId) and.push({ userId: q.data.usuarioId });
    if (q.data.rota) and.push({ route: { startsWith: q.data.rota } });
    if (q.data.privilegiados) {
      and.push({ OR: [{ details: { path: ['userTipo'], equals: 'ADMIN' } }, { details: { path: ['userTipo'], equals: 'DEV' } }] });
    }
    if (!q.data.incluirConfiaveis) and.push(filtroSemConfiaveis(confiaveis));
    // O lte é redundante no resultado, mas limita a varredura do índice; o OR sozinho não entra na condição dele.
    if (cursor) and.push({ timestamp: { lte: cursor.t } }, { OR: [{ timestamp: { lt: cursor.t } }, { timestamp: cursor.t, id: { lt: cursor.id } }] });

    const [linhas, bans] = await Promise.all([
      prisma.securityEvent.findMany({ where: { AND: and }, orderBy: [{ timestamp: 'desc' }, { id: 'desc' }], take: q.data.limit + 1 }),
      listarBansAtivos(),
    ]);
    const conf = new Set(confiaveis);
    const banidos = new Set(bans.map((b) => b.ip));
    const { itens, proximoCursor } = paginar(linhas, q.data.limit, (l) => l.timestamp);
    return reply.send({
      itens: itens.map((e) => ({ ...e, ipConfiavel: e.ip !== null && conf.has(e.ip), ipBanido: e.ip !== null && banidos.has(e.ip) })),
      proximoCursor,
    });
  });

  app.get('/resumo', { preHandler: devMiddleware }, async (_request, reply) => {
    const r = await resumoSeguranca24h();
    return reply.send({
      eventosPorTipo: r.eventosPorTipo,
      incidentesAbertos: r.incidentesAbertos,
      bansAtivos: r.bansAtivos,
      falhasGravacaoHoje: r.falhasGravacaoHoje,
    });
  });
}
```
  `app.ts`: `import { devLogsRoutes } from './modules/dev/logs.routes.js';` e o registro acima.
- [ ] **Passo 3b: teste do filtro `ip` canônico (revisão da E3a)**, no `dev-logs.integration.test.ts`:
```ts
it('filtro ip usa a forma canônica', async () => {
  const usuarioId = `ip6-${run}`;
  await db.securityEvent.create({ data: { event: 'LOGIN_FAILED', userId: usuarioId, ip: '2001:db8:77::5' } });
  const r = await inject('GET', `/api/dev/logs/seguranca?usuarioId=${usuarioId}&ip=${encodeURIComponent('2001:DB8:77:0:0:0:0:5')}`, d());
  expect(r.body.itens).toHaveLength(1);
  expect((await inject('GET', `/api/dev/logs/seguranca?ip=${encodeURIComponent('fe80::1%eth0')}`, d())).status).toBe(400);
});
```
  O teste atual de paginação ("não repete nem pula") continua valendo para o `lte` dos Passos 3/3.3/3.4. O resultado não muda.
- [ ] **Passo 4:** rode o teste (só os casos de segurança e resumo; os de auditoria e incidentes passam nas tarefas seguintes). Depois, `npm run build`.
- [ ] **Checkpoint:** junto com a Tarefa 3.4.

### Tarefa 3.3: `GET /api/dev/logs/auditoria` e `/auditoria/:id`

**Arquivos:** modificar `logs.routes.ts` e `dev-logs.integration.test.ts`.

- [ ] **Passo 1: teste que falha** (acrescentar)
```ts
it('lista de auditoria sem dados_*; detalhe com dados_* e autor', async () => {
  const log = await db.logAuditoria.create({ data: { usuarioId: dev.id, tipo: 'EDITAR', entidade: `Teste${run}`, entidadeId: 'x', descricao: 'teste', dadosAntes: { a: 1 }, dadosDepois: { a: 2 } } });
  const lista = await inject('GET', `/api/dev/logs/auditoria?entidade=Teste${run}`, d());
  expect(lista.status).toBe(200);
  expect(lista.body.itens[0]).not.toHaveProperty('dadosAntes');
  expect(lista.body.itens[0].autor.id).toBe(dev.id);
  const det = await inject('GET', `/api/dev/logs/auditoria/${log.id}`, d());
  expect(det.body.dadosDepois).toEqual({ a: 2 });
  expect((await inject('GET', '/api/dev/logs/auditoria/nao-existe', d())).status).toBe(404);
  expect((await inject('GET', '/api/dev/logs/auditoria?tipo=XYZ', d())).status).toBe(400);
});
```
- [ ] **Passo 2:** rode. Esperado: FAIL.
- [ ] **Passo 3: implementação** (dentro de `devLogsRoutes`, com o schema fora da função)
```ts
const auditoriaQuery = z.object({
  ...periodo,
  entidade: z.string().min(1).max(64).optional(),
  tipo: z.enum(['CRIAR', 'EDITAR', 'DELETAR', 'LOGIN', 'LOGOUT', 'PAGAMENTO', 'REEMBOLSO', 'OUTRO']).optional(),
  usuarioId: z.string().min(1).max(64).optional(),
  entidadeId: z.string().min(1).max(64).optional(),
  cursor: z.string().max(500).optional(),
  limit: limite(50),
});
const camposListaAuditoria = {
  id: true, criadoEm: true, usuarioId: true, tipo: true, entidade: true, entidadeId: true, descricao: true, ipAddress: true, userAgent: true,
} as const;
```
```ts
app.get('/auditoria', { preHandler: devMiddleware }, async (request, reply) => {
  const q = auditoriaQuery.safeParse(request.query);
  if (!q.success) return erro(reply, 400, 'VALIDATION_ERROR', 'Parâmetros inválidos.', detalhesValidacao(q.error));
  const p = resolverPeriodo(q.data.desde, q.data.ate, 30 * DIA, 366);
  if (!p) return erro(reply, 400, 'PERIODO_INVALIDO', 'Período inválido (máximo de 366 dias, início antes do fim).');
  const cursor = lerCursor(q.data.cursor);
  if (cursor === 'invalido') return erro(reply, 400, 'CURSOR_INVALIDO', 'Cursor inválido.');
  const and: Prisma.LogAuditoriaWhereInput[] = [{ criadoEm: { gte: p.inicio, lte: p.fim } }];
  if (q.data.entidade) and.push({ entidade: q.data.entidade });
  if (q.data.tipo) and.push({ tipo: q.data.tipo });
  if (q.data.usuarioId) and.push({ usuarioId: q.data.usuarioId });
  if (q.data.entidadeId) and.push({ entidadeId: q.data.entidadeId });
  if (cursor) and.push({ criadoEm: { lte: cursor.t } }, { OR: [{ criadoEm: { lt: cursor.t } }, { criadoEm: cursor.t, id: { lt: cursor.id } }] });
  const linhas = await prisma.logAuditoria.findMany({
    where: { AND: and }, orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }], take: q.data.limit + 1, select: camposListaAuditoria,
  });
  const { itens, proximoCursor } = paginar(linhas, q.data.limit, (l) => l.criadoEm);
  const ids = [...new Set(itens.map((l) => l.usuarioId).filter((id): id is string => id !== null))];
  const autores = new Map((await prisma.usuario.findMany({ where: { id: { in: ids } }, select: { id: true, nome: true, email: true } })).map((u) => [u.id, u]));
  return reply.send({ itens: itens.map((l) => ({ ...l, autor: l.usuarioId ? autores.get(l.usuarioId) ?? null : null })), proximoCursor });
});

app.get('/auditoria/:id', { preHandler: devMiddleware }, async (request, reply) => {
  const { id } = request.params as { id: string };
  const log = await prisma.logAuditoria.findUnique({ where: { id } });
  if (!log) return erro(reply, 404, 'NAO_ENCONTRADO', 'Registro de auditoria não encontrado.');
  return reply.send(log);
});
```
- [ ] **Passo 4:** rode. Esperado: PASS.
- [ ] **Checkpoint:** junto com a Tarefa 3.4.

### Tarefa 3.4: `GET /api/dev/logs/incidentes`

**Arquivos:** modificar `logs.routes.ts` e `dev-logs.integration.test.ts`.

- [ ] **Passo 1: teste que falha** (acrescentar)
```ts
it('incidentes: abertos com diagnóstico e histórico paginado', async () => {
  await db.incident.deleteMany({ where: { alert: 'p95_high' } });
  await db.incident.create({ data: { alert: 'p95_high', severity: 'P2', message: 'teste', service: 'web' } });
  const r = await inject('GET', '/api/dev/logs/incidentes?limit=1', d());
  expect(r.status).toBe(200);
  const aberto = r.body.abertos.find((i: { alert: string }) => i.alert === 'p95_high');
  expect(aberto.diagnostico.action).toContain('/dev/performance');
  expect(r.body.historico).toHaveLength(1);
});
```
- [ ] **Passo 2:** rode. Esperado: FAIL.
- [ ] **Passo 3: implementação**
```ts
const incidentesQuery = z.object({ cursor: z.string().max(500).optional(), limit: limite(20) });
```
```ts
app.get('/incidentes', { preHandler: devMiddleware }, async (request, reply) => {
  const q = incidentesQuery.safeParse(request.query);
  if (!q.success) return erro(reply, 400, 'VALIDATION_ERROR', 'Parâmetros inválidos.', detalhesValidacao(q.error));
  const cursor = lerCursor(q.data.cursor);
  if (cursor === 'invalido') return erro(reply, 400, 'CURSOR_INVALIDO', 'Cursor inválido.');
  const [abertos, linhas] = await Promise.all([
    prisma.incident.findMany({ where: { resolvedAt: null }, orderBy: { startedAt: 'desc' } }),
    prisma.incident.findMany({
      where: cursor ? { startedAt: { lte: cursor.t }, OR: [{ startedAt: { lt: cursor.t } }, { startedAt: cursor.t, id: { lt: cursor.id } }] } : {},
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }], take: q.data.limit + 1,
    }),
  ]);
  const { itens, proximoCursor } = paginar(linhas, q.data.limit, (l) => l.startedAt);
  return reply.send({ abertos: abertos.map((i) => ({ ...i, diagnostico: DIAGNOSES[i.alert] ?? null })), historico: itens, proximoCursor });
});
```
  Import: `import { DIAGNOSES } from '../../services/alert.service.js';`.
- [ ] **Passo 4:** rode o arquivo inteiro, depois `npm run build && npm test`. Esperado: PASS (A3.1 a A3.6).
- [ ] **Checkpoint:** `Feat: API da Central de logs (seguranca, auditoria, incidentes) com paginacao por cursor`.

### Tarefa 3.5: Erros e Webhooks com validação e filtros (Spec E3.2, E3.3)

**Arquivos:**
- Modificar `BackEnd/src/modules/dev/dev.routes.ts`: `GET /errors` (orig. 179-205) e `GET /webhooks` (orig. 680-705)
- Teste: criar `BackEnd/src/modules/dev/__tests__/dev-painel.integration.test.ts` (montagem como em `presskit.integration.test.ts:1-45`)

- [ ] **Passo 1: teste que falha**
```ts
it('erros e webhooks: query inválida dá 400, não 500', async () => {
  for (const url of ['/api/dev/errors?page=abc', '/api/dev/errors?sinceHours=721', '/api/dev/webhooks?limit=1000', '/api/dev/webhooks?result=xyz']) {
    expect((await inject('GET', url, d())).status).toBe(400);
  }
});
it('webhooks filtra por resultado e conta assinatura inválida', async () => {
  await db.webhookLog.create({ data: { externalId: `w-${run}`, eventType: 'payment', result: 'signature_invalid' } });
  const r = await inject('GET', '/api/dev/webhooks?result=signature_invalid&limit=100', d());
  expect(r.status).toBe(200);
  expect(r.body.logs.every((l: { result: string }) => l.result === 'signature_invalid')).toBe(true);
  expect(r.body.kpis.assinaturaInvalida).toBeGreaterThanOrEqual(1);
});
```
- [ ] **Passo 2:** rode. Esperado: FAIL.
- [ ] **Passo 3: implementação** (`dev.routes.ts`; schemas no topo do arquivo)
```ts
const booleano = z.enum(['true', 'false']).transform((v) => v === 'true');
const paginaQuery = {
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sinceHours: z.coerce.number().int().min(1).max(720).default(24),
};
const errosQuery = z.object({
  ...paginaQuery,
  severity: z.enum(['WARN', 'ERROR', 'FATAL']).optional(),
  statusCode: z.coerce.number().int().min(100).max(599).optional(),
  route: z.string().min(1).max(200).optional(),
  errorType: z.string().min(1).max(200).optional(),
  q: z.string().min(1).max(200).optional(),
  userId: z.string().min(1).max(64).optional(),
});
const webhooksQuery = z.object({
  ...paginaQuery,
  result: z.enum(['processed', 'ignored', 'error', 'signature_missing', 'signature_invalid']).optional(),
  gateway: z.enum(['mercadopago']).optional(),
  duplicado: booleano.optional(),
});
```
  Em `GET /errors`, troque as linhas que leem `query` e montam `where` (orig. 180-205) por:
```ts
const parsed = errosQuery.safeParse(request.query);
if (!parsed.success) return reply.status(400).send({ error: 'Parâmetros inválidos.', code: 'VALIDATION_ERROR', statusCode: 400, details: detalhesValidacao(parsed.error) });
const { page, limit, sinceHours, severity, statusCode, route, errorType, userId, q } = parsed.data;
const since = new Date(Date.now() - sinceHours * 60 * 60 * 1000);
const where: Prisma.ErrorLogWhereInput = { timestamp: { gte: since } };
if (severity) where.severity = severity;
if (route) where.route = { contains: route, mode: 'insensitive' };
if (errorType) where.errorType = { contains: errorType, mode: 'insensitive' };
if (userId) where.userId = userId;
if (statusCode !== undefined) where.statusCode = statusCode;
if (q) {
  where.OR = [
    { message: { contains: q, mode: 'insensitive' } },
    { errorType: { contains: q, mode: 'insensitive' } },
    { route: { contains: q, mode: 'insensitive' } },
    { requestId: { contains: q, mode: 'insensitive' } },
  ];
}
```
  O resto da rota (KPIs, agrupamentos, resposta) não muda. Em `filters`, use as variáveis novas.

  Em `GET /webhooks`, o corpo inteiro:
```ts
const parsed = webhooksQuery.safeParse(request.query);
if (!parsed.success) return reply.status(400).send({ error: 'Parâmetros inválidos.', code: 'VALIDATION_ERROR', statusCode: 400, details: detalhesValidacao(parsed.error) });
const { page, limit, sinceHours, result, gateway, duplicado } = parsed.data;
const since24h = new Date(Date.now() - 86400000);
const where: Prisma.WebhookLogWhereInput = { timestamp: { gte: new Date(Date.now() - sinceHours * 3600000) } };
if (result) where.result = result;
if (gateway) where.gateway = gateway;
if (duplicado !== undefined) where.isDuplicate = duplicado;
const [logs, total, total24h, processados, ignorados, erros, duplicados, assinaturaInvalida] = await Promise.all([
  prisma.webhookLog.findMany({ where, orderBy: { timestamp: 'desc' }, skip: (page - 1) * limit, take: limit }),
  prisma.webhookLog.count({ where }),
  prisma.webhookLog.count({ where: { timestamp: { gte: since24h } } }),
  prisma.webhookLog.count({ where: { result: 'processed', timestamp: { gte: since24h } } }),
  prisma.webhookLog.count({ where: { result: 'ignored', timestamp: { gte: since24h } } }),
  prisma.webhookLog.count({ where: { result: 'error', timestamp: { gte: since24h } } }),
  prisma.webhookLog.count({ where: { isDuplicate: true, timestamp: { gte: since24h } } }),
  prisma.webhookLog.count({ where: { result: { in: ['signature_missing', 'signature_invalid'] }, timestamp: { gte: since24h } } }),
]);
const dedupRate = total24h > 0 ? (duplicados / total24h * 100).toFixed(1) : '0.0';
return reply.send({ logs, total, page, limit, kpis: { total24h, processados, ignorados, erros, duplicados, dedupRate, assinaturaInvalida } });
```
  Imports: `import type { Prisma } from '@prisma/client';` (`z` e `detalhesValidacao` já vieram na Tarefa 2.7).
- [ ] **Passo 4:** rode. Esperado: PASS (A3.7). Depois, `npm run build`.
- [ ] **Checkpoint:** `Fix: Erros e Webhooks do painel DEV com validacao, tetos e filtros`.

### Tarefa 3.6: Filas com workers e filas BullMQ (Spec E3.4)

**Arquivos:**
- Criar `BackEnd/src/modules/dev/filas-status.ts`
- Modificar `BackEnd/src/modules/dev/dev.routes.ts`: `GET /queues` (orig. 729-791)
- Teste: criar `BackEnd/src/modules/dev/__tests__/filas-status.test.ts`

- [ ] **Passo 1: teste que falha**
```ts
import { describe, expect, it, vi } from 'vitest';
vi.mock('../../../config/database.js', () => ({ prisma: {} }));
import { contarFila } from '../filas-status.js';

describe('contarFila', () => {
  it('devolve as contagens', async () => {
    const fila = { getJobCounts: vi.fn().mockResolvedValue({ waiting: 1, prioritized: 2, paused: 4, active: 2, delayed: 3, failed: 4, completed: 5 }) };
    expect(await contarFila('email', () => fila, 100)).toEqual({ fila: 'email', contagens: { waiting: 7, active: 2, delayed: 3, failed: 4, completed: 5 }, erro: null });
    expect(fila.getJobCounts).toHaveBeenCalledWith('waiting', 'prioritized', 'paused', 'active', 'delayed', 'failed', 'completed');
  });
  it('falha ou timeout de uma fila vira aviso, sem lançar', async () => {
    const quebrada = { getJobCounts: vi.fn().mockRejectedValue(new Error('redis down')) };
    expect(await contarFila('x', () => quebrada, 100)).toEqual({ fila: 'x', contagens: null, erro: 'redis down' });
    const lenta = { getJobCounts: () => new Promise<Record<string, number>>(() => {}) };
    expect((await contarFila('y', () => lenta, 20)).erro).toBe('timeout 20ms');
  });
});
```
- [ ] **Passo 2:** `npx vitest run src/modules/dev/__tests__/filas-status.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: `filas-status.ts`**
```ts
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { getCardProcessingQueue } from '../../queues/card-processing.queue.js';
import { getEmailQueue } from '../../queues/email.queue.js';
import { getMetaEventsQueue } from '../../queues/meta-events.queue.js';
import { getNotificacoesQueue } from '../../queues/notificacoes.queue.js';
import { getPixGeracaoQueue } from '../../queues/pix-geracao.queue.js';
import { getExpirationQueue, getNotificacoesGeradorQueue } from '../../queues/schedulers.queue.js';
import { getWebhookQueue } from '../../queues/webhook.queue.js';
import { getWhatsappQueue } from '../../queues/whatsapp.queue.js';

type FilaContavel = { getJobCounts(...tipos: string[]): Promise<Record<string, number>> };
export type StatusFila = {
  fila: string;
  contagens: { waiting: number; active: number; delayed: number; failed: number; completed: number } | null;
  erro: string | null;
};

// BullMQ 5: job com priority fica em 'prioritized', não em 'wait' (e-mail e WhatsApp sempre usam prioridade);
// fila pausada guarda os jobs em 'paused'. Os três somam em waiting (Spec E3.4).
const TIPOS = ['waiting', 'prioritized', 'paused', 'active', 'delayed', 'failed', 'completed'] as const;

// Timeout aqui é limite de espera de I/O (Redis), não sincronização de UI.
function comTimeout<T>(promessa: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rejeitar) => { timer = setTimeout(() => rejeitar(new Error(`timeout ${ms}ms`)), ms); });
  return Promise.race([promessa, limite]).finally(() => clearTimeout(timer));
}

export async function contarFila(fila: string, obter: () => FilaContavel, timeoutMs = 2000): Promise<StatusFila> {
  try {
    const c = await comTimeout(obter().getJobCounts(...TIPOS), timeoutMs);
    return { fila, contagens: { waiting: (c.waiting ?? 0) + (c.prioritized ?? 0) + (c.paused ?? 0), active: c.active ?? 0, delayed: c.delayed ?? 0, failed: c.failed ?? 0, completed: c.completed ?? 0 }, erro: null };
  } catch (err) {
    return { fila, contagens: null, erro: err instanceof Error ? err.message : String(err) };
  }
}

export function statusFilasBullmq(): Promise<StatusFila[]> {
  const filas: Array<[string, () => FilaContavel]> = [
    ['email', getEmailQueue],
    ['webhook', getWebhookQueue],
    ['notificacoes', getNotificacoesQueue],
    ['notificacoes-gerador', getNotificacoesGeradorQueue],
    ['expiration', getExpirationQueue],
    ['card-processing', getCardProcessingQueue],
    ['pix-geracao', getPixGeracaoQueue],
    ['whatsapp', getWhatsappQueue],
    ...(env.META_INTEGRATION_ENABLED === 'true' ? [['meta-events', getMetaEventsQueue] as [string, () => FilaContavel]] : []),
  ];
  return Promise.all(filas.map(([nome, obter]) => contarFila(nome, obter)));
}

export async function ultimosCiclosWorkers() {
  const ler = (jobName: string) => prisma.workerLog.findMany({ where: { jobName }, orderBy: { timestamp: 'desc' }, take: 10 });
  const [expiration, email] = await Promise.all([ler('expiration_worker'), ler('email_worker')]);
  return {
    expiration_worker: { ultimoCiclo: expiration[0] ?? null, recentes: expiration },
    email_worker: { ultimoCiclo: email[0] ?? null, recentes: email },
  };
}
```
  No mock do teste, os getters das filas não são chamados (só `contarFila`). Se o import de `filas-status.ts` abrir conexões no teste, acrescente `vi.mock` dos módulos de fila devolvendo funções vazias.
- [ ] **Passo 4:** em `GET /queues`, logo antes do `return reply.send({`, acrescente `const [workers, bullmq] = await Promise.all([ultimosCiclosWorkers(), statusFilasBullmq()]);`. Acrescente `workers` e `bullmq` ao objeto da resposta; os campos atuais não mudam.
- [ ] **Passo 5:** teste do Passo 2. No `dev-painel.integration.test.ts`:
```ts
it('queues inclui workers e bullmq', async () => {
  const r = await inject('GET', '/api/dev/queues', d());
  expect(r.status).toBe(200);
  expect(r.body.workers).toHaveProperty('expiration_worker');
  expect(Array.isArray(r.body.bullmq)).toBe(true);
});
```
  Rode e depois `npm run build`. Esperado: PASS.
- [ ] **Passo 6: contagem com Redis real (revisão da E3a).** Crie `BackEnd/src/modules/dev/__tests__/filas-status.integration.test.ts`:
```ts
import { afterAll, describe, expect, it } from 'vitest';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { createQueueConnection } from '../../../config/bullmq.js';
import { contarFila } from '../filas-status.js';

const fila = new Queue(`teste-contagem-${randomUUID().slice(0, 6)}`, { connection: createQueueConnection() });
afterAll(async () => { await fila.obliterate({ force: true }); await fila.close(); });

describe('contarFila com Redis real', () => {
  it('jobs com prioridade e de fila pausada contam como aguardando', async () => {
    await fila.add('a', {}, { priority: 1 });
    await fila.add('b', {}, { priority: 5 });
    await fila.add('c', {});
    expect((await contarFila('teste', () => fila)).contagens?.waiting).toBe(3);
    await fila.pause();
    await fila.add('d', {});
    expect((await contarFila('teste', () => fila)).contagens?.waiting).toBe(4);
  });
});
```
  Rode pelo comando de integração de um arquivo. Esperado: FAIL antes dos Passos P9/P10 (`waiting: 1`) e PASS depois. Rode também o unitário do Passo 2 e `npm run build`.
- [ ] **Checkpoint:** `Feat: Filas do painel DEV mostram workers e filas BullMQ`.

### Tarefa 3.7: Overview com bloco de segurança (Spec E3.5)

**Arquivos:** modificar `BackEnd/src/modules/dev/dev.routes.ts`, `GET /dashboard` (orig. 77-124).

- [ ] **Passo 1:** acrescente `resumoSeguranca24h()` ao `Promise.all` da rota (import de `./seguranca-resumo.js`) e, na resposta, `seguranca: { incidentesAbertos: r.incidentesAbertos, eventos24h: r.eventos24h, falhasGravacaoHoje: r.falhasGravacaoHoje }`. Nada mais muda.
- [ ] **Passo 2:** no `dev-painel.integration.test.ts`:
```ts
it('dashboard traz o bloco de segurança', async () => {
  const r = await inject('GET', '/api/dev/dashboard', d());
  expect(r.body.seguranca).toEqual(expect.objectContaining({ incidentesAbertos: expect.any(Number), eventos24h: expect.any(Number) }));
});
```
  Rode e depois `npm run build && npm test`. Esperado: PASS.
- [ ] **Checkpoint:** `Feat: Overview do painel DEV com resumo de seguranca`.

### Tarefa 3.8: deploy E3a (backend)

- [ ] **Passo 1:** suíte completa do backend (unitários e integração). Esperado: PASS.
- [ ] **Passo 2 (Pedro):** deploy dos serviços Backend e Workers no Railway. `/api/dev/security` e `/api/dev/incidents` continuam no ar; o front antigo segue funcionando.
- [ ] **Passo 3:** com sessão DEV, em produção, `GET /api/dev/logs/resumo` responde 200.
- [ ] **Rollback:** revert do código. Não há mudança de banco.

### Tarefa 3.9: `useAutoRefresh` sem sobreposição e pausado em aba oculta (Spec 9.3)

**Arquivos:**
- Modificar `frontEnd/src/hooks/useAutoRefresh.ts` (arquivo inteiro)
- Teste: criar `frontEnd/src/hooks/__tests__/useAutoRefresh.test.ts`

- [ ] **Passo 1: teste que falha**
```ts
// @vitest-environment happy-dom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutoRefresh } from "../useAutoRefresh";

let visibilidade: DocumentVisibilityState = "visible";
beforeEach(() => {
  vi.useFakeTimers();
  visibilidade = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibilidade);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("useAutoRefresh", () => {
  it("não dispara outro ciclo enquanto o anterior não terminou", async () => {
    let resolver: () => void = () => {};
    const cb = vi.fn(() => new Promise<void>((r) => { resolver = r; }));
    renderHook(() => useAutoRefresh(cb, 1000, true));
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(cb).toHaveBeenCalledTimes(1);
    resolver();
    await vi.advanceTimersByTimeAsync(1000);
    expect(cb).toHaveBeenCalledTimes(2);
  });
  it("pausa com a aba oculta e roda ao voltar", async () => {
    const cb = vi.fn();
    renderHook(() => useAutoRefresh(cb, 1000, true));
    visibilidade = "hidden";
    await vi.advanceTimersByTimeAsync(3000);
    expect(cb).not.toHaveBeenCalled();
    visibilidade = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
```
- [ ] **Passo 2:** `cd frontEnd && npx vitest run src/hooks/__tests__/useAutoRefresh.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: implementação**
```ts
import { useEffect, useRef } from "react";

/**
 * Polling periódico (Spec 9.3): não sobrepõe ciclos e pausa com a aba oculta,
 * rodando uma vez ao voltar a ficar visível.
 * O callback trata os próprios erros; uma rejeição é só registrada aqui.
 */
export function useAutoRefresh(
  callback: () => void | Promise<unknown>,
  intervalMs = 10_000,
  enabled = true
) {
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;
    let emAndamento = false;
    const executar = () => {
      if (emAndamento || document.visibilityState === "hidden") return;
      emAndamento = true;
      Promise.resolve()
        .then(() => savedCallback.current())
        .catch((err: unknown) => console.error("[useAutoRefresh]", err))
        .finally(() => { emAndamento = false; });
    };
    const aoMudarVisibilidade = () => { if (document.visibilityState === "visible") executar(); };
    const id = setInterval(executar, intervalMs);
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
    };
  }, [intervalMs, enabled]);
}
```
- [ ] **Passo 4:** rode o teste e depois `npm test`. Esperado: PASS. As telas que já usam o hook não mudam: a assinatura continua compatível.
- [ ] **Checkpoint:** `Fix: Auto-refresh do painel DEV sem requisicoes sobrepostas e pausado em aba oculta`.

### Tarefa 3.10: tipos da Central e `useLogsPaginados`

**Arquivos:**
- Criar `frontEnd/src/app/dev/_components/api-dev.ts` (leitura JSON validada e mensagem de erro da API; usado pela Central, por Erros e por Webhooks)
- Criar `frontEnd/src/app/dev/logs/_components/tipos.ts`
- Criar `frontEnd/src/app/dev/logs/_components/useLogsPaginados.ts`
- Teste: criar `frontEnd/src/app/dev/logs/_components/__tests__/useLogsPaginados.test.ts`

- [ ] **Passo 0: `api-dev.ts`**
```ts
import type { z } from "zod";
import { apiFetch } from "@/lib/api";

const ehErroApi = (v: unknown): v is { error: string } =>
  typeof v === "object" && v !== null && "error" in v && typeof v.error === "string";

/** Mensagem do corpo de erro padrão do backend ({ error, code, statusCode }) ou uma genérica. */
export function mensagemDeErro(json: unknown, status: number): string {
  return ehErroApi(json) ? json.error : `Erro ${status} ao carregar.`;
}

export function mensagemFalha(err: unknown): string {
  return err instanceof Error ? err.message : "Falha ao carregar.";
}

/** GET com cancelamento; resposta não-OK vira Error com a mensagem da API; sucesso é validado pelo esquema. */
export async function buscarJson<T>(url: string, esquema: z.ZodType<T>, signal: AbortSignal): Promise<T> {
  const res = await apiFetch(url, { signal });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(mensagemDeErro(json, res.status));
  return esquema.parse(json);
}
```

- [ ] **Passo 1: `tipos.ts`** (validação das respostas na fronteira)
```ts
import { z } from "zod";

// Espelho do catálogo do backend (BackEnd/src/services/security.service.ts, SECURITY_EVENTS), usado só no filtro.
// O backend valida; evento desconhecido aqui não quebra a lista, que aceita qualquer string em `event`.
export const EVENTOS_SEGURANCA = [
  "LOGIN_OK", "LOGIN_FAILED", "REFRESH_FAILED", "RATE_LIMIT_HIT", "ORIGIN_BLOCKED", "FORBIDDEN_ACCESS", "RESET_REQUESTED",
  "GOOGLE_STARTED", "GOOGLE_PENDING", "GOOGLE_CALLBACK_REJECTED", "CUPOM_RESTRITO_NEGADO", "WEBHOOK_SIGNATURE_INVALID",
  "ACCOUNT_PROOF_VERIFIED", "EMAIL_CHANGE_REQUESTED", "EMAIL_CHANGED", "GOOGLE_LOGIN_OK", "GOOGLE_LINKED",
  "GOOGLE_PROFILE_COMPLETED", "GOOGLE_ACCOUNT_CREATED", "MAGIC_LINK_USED", "PASSWORD_RESET_USED", "ADMIN_RECOVERY_AUTHORIZED",
] as const;

export type Pagina<T> = { itens: T[]; proximoCursor: string | null };

export const eventoSegurancaSchema = z.object({
  id: z.string(), timestamp: z.string(), event: z.string(), ip: z.string().nullable(), userAgent: z.string().nullable(),
  userId: z.string().nullable(), route: z.string().nullable(), details: z.unknown(), ipConfiavel: z.boolean(), ipBanido: z.boolean(),
});
export type EventoSeguranca = z.infer<typeof eventoSegurancaSchema>;
export const paginaSegurancaSchema = z.object({ itens: z.array(eventoSegurancaSchema), proximoCursor: z.string().nullable() });

export const auditoriaItemSchema = z.object({
  id: z.string(), criadoEm: z.string(), usuarioId: z.string().nullable(),
  autor: z.object({ id: z.string(), nome: z.string().nullable(), email: z.string().nullable() }).nullable(),
  tipo: z.string(), entidade: z.string(), entidadeId: z.string().nullable(), descricao: z.string(),
  ipAddress: z.string().nullable(), userAgent: z.string().nullable(),
});
export type AuditoriaItem = z.infer<typeof auditoriaItemSchema>;
export const paginaAuditoriaSchema = z.object({ itens: z.array(auditoriaItemSchema), proximoCursor: z.string().nullable() });
export const auditoriaDetalheSchema = auditoriaItemSchema.omit({ autor: true }).extend({ dadosAntes: z.unknown(), dadosDepois: z.unknown() });

export const incidenteSchema = z.object({
  id: z.string(), startedAt: z.string(), resolvedAt: z.string().nullable(), severity: z.string(),
  alert: z.string(), message: z.string(), service: z.string().nullable(),
});
export type Incidente = z.infer<typeof incidenteSchema>;
export const incidentesSchema = z.object({
  abertos: z.array(incidenteSchema.extend({ diagnostico: z.object({ cause: z.string(), action: z.string() }).nullable() })),
  historico: z.array(incidenteSchema),
  proximoCursor: z.string().nullable(),
});
export const paginaHistoricoIncidentesSchema = incidentesSchema.transform((r) => ({ itens: r.historico, proximoCursor: r.proximoCursor }));

export const resumoSchema = z.object({
  eventosPorTipo: z.array(z.object({ event: z.string(), count: z.number() })),
  incidentesAbertos: z.number(), bansAtivos: z.number(), falhasGravacaoHoje: z.number().nullable(),
});

export const bansSchema = z.object({ bans: z.array(z.object({
  id: z.string(), ip: z.string(), motivo: z.string().nullable(), banidoEm: z.string(), expiresAt: z.string().nullable(), banidoPorId: z.string().nullable(),
})) });
export const confiaveisSchema = z.object({ trusted: z.array(z.object({
  id: z.string(), ip: z.string(), label: z.string().nullable(), addedAt: z.string(), adicionadoPorId: z.string().nullable(),
})) });

```
- [ ] **Passo 2: teste que falha** (`useLogsPaginados.test.ts`)
```ts
// @vitest-environment happy-dom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => api);
import { useLogsPaginados } from "../useLogsPaginados";

const schema = z.object({ itens: z.array(z.object({ id: z.string() })), proximoCursor: z.string().nullable() });
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

beforeEach(() => api.apiFetch.mockReset());

describe("useLogsPaginados", () => {
  it("carrega, acrescenta com carregarMais e marca vazio", async () => {
    api.apiFetch
      .mockResolvedValueOnce(resposta({ itens: [{ id: "a" }], proximoCursor: "c1" }))
      .mockResolvedValueOnce(resposta({ itens: [{ id: "b" }], proximoCursor: null }));
    const { result } = renderHook(() => useLogsPaginados("/dev/logs/seguranca?x=1", schema));
    await waitFor(() => expect(result.current.status).toBe("pronto"));
    act(() => result.current.carregarMais());
    await waitFor(() => expect(result.current.itens.map((i) => i.id)).toEqual(["a", "b"]));
    expect(api.apiFetch.mock.calls[1][0]).toBe("/dev/logs/seguranca?x=1&cursor=c1");
    expect(result.current.proximoCursor).toBeNull();
  });
  it("resposta atrasada do filtro anterior não sobrescreve o atual", async () => {
    let liberarAntiga: (r: Response) => void = () => {};
    api.apiFetch
      .mockImplementationOnce(() => new Promise<Response>((r) => { liberarAntiga = r; }))
      .mockResolvedValueOnce(resposta({ itens: [{ id: "novo" }], proximoCursor: null }));
    const { result, rerender } = renderHook(({ url }) => useLogsPaginados(url, schema), { initialProps: { url: "/a" } });
    rerender({ url: "/b" });
    await waitFor(() => expect(result.current.itens.map((i) => i.id)).toEqual(["novo"]));
    liberarAntiga(resposta({ itens: [{ id: "velho" }], proximoCursor: null }));
    await new Promise((r) => setTimeout(r, 0));
    expect(result.current.itens.map((i) => i.id)).toEqual(["novo"]);
    expect((api.apiFetch.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
  });
  it("erro da API vira status erro com a mensagem", async () => {
    api.apiFetch.mockResolvedValueOnce(resposta({ error: "Parâmetros inválidos." }, 400));
    const { result } = renderHook(() => useLogsPaginados("/a", schema));
    await waitFor(() => expect(result.current.status).toBe("erro"));
    expect(result.current.erro).toBe("Parâmetros inválidos.");
  });
});
```
- [ ] **Passo 3:** `npx vitest run src/app/dev/logs/_components/__tests__/useLogsPaginados.test.ts`. Esperado: FAIL.
- [ ] **Passo 4: `useLogsPaginados.ts`**
```ts
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { buscarJson as buscar, mensagemFalha as msg } from "../../_components/api-dev";
import type { Pagina } from "./tipos";

type Dados<T> = { chave: string; itens: T[]; proximoCursor: string | null; erro: string | null };

/**
 * Lista paginada por cursor da Central (Spec 9.2). `url` já contém os filtros aplicados:
 * url nova zera a lista e cancela a requisição anterior. O status é derivado: enquanto os dados
 * em memória não pertencem à url atual, a lista está "carregando".
 */
export function useLogsPaginados<T>(url: string, esquema: z.ZodType<Pagina<T>>) {
  const [versao, setVersao] = useState(0);
  const chave = `${versao}|${url}`;
  const [dados, setDados] = useState<Dados<T> | null>(null);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erroMais, setErroMais] = useState<string | null>(null);
  const maisRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    maisRef.current?.abort();
    buscar(url, esquema, ctrl.signal)
      .then((p) => { if (!ctrl.signal.aborted) setDados({ chave, itens: p.itens, proximoCursor: p.proximoCursor, erro: null }); })
      .catch((err: unknown) => { if (!ctrl.signal.aborted) setDados({ chave, itens: [], proximoCursor: null, erro: msg(err) }); });
    return () => ctrl.abort();
  }, [url, esquema, chave]);

  const atuais = dados && dados.chave === chave ? dados : null;

  const carregarMais = useCallback(() => {
    if (!atuais?.proximoCursor || carregandoMais) return;
    const ctrl = new AbortController();
    maisRef.current = ctrl;
    setCarregandoMais(true);
    setErroMais(null);
    const sep = url.includes("?") ? "&" : "?";
    buscar(`${url}${sep}cursor=${encodeURIComponent(atuais.proximoCursor)}`, esquema, ctrl.signal)
      .then((p) => { if (!ctrl.signal.aborted) setDados((d) => (d && d.chave === chave ? { ...d, itens: [...d.itens, ...p.itens], proximoCursor: p.proximoCursor } : d)); })
      .catch((err: unknown) => { if (!ctrl.signal.aborted) setErroMais(msg(err)); })
      .finally(() => { if (maisRef.current === ctrl) setCarregandoMais(false); });
  }, [atuais, carregandoMais, url, esquema, chave]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  const status: "carregando" | "pronto" | "vazio" | "erro" =
    !atuais ? "carregando" : atuais.erro ? "erro" : atuais.itens.length === 0 ? "vazio" : "pronto";

  return {
    status,
    itens: atuais?.itens ?? [],
    proximoCursor: atuais?.proximoCursor ?? null,
    erro: atuais?.erro ?? null,
    carregandoMais,
    erroMais,
    carregarMais,
    recarregar,
  };
}
```
  Os esquemas passados ao hook são constantes de módulo (de `tipos.ts`). Nunca crie o esquema dentro do componente: isso refaria a busca a cada render.
- [ ] **Passo 5:** rode o teste. Esperado: PASS. `npm run lint` sem avisos novos.
- [ ] **Checkpoint:** junto com a Tarefa 3.12.

### Tarefa 3.11: `IpAcaoDialog`, um dialog para banir, confiar, revogar e remover

**Arquivos:**
- Criar `frontEnd/src/app/dev/logs/_components/IpAcaoDialog.tsx`
- Teste: criar `frontEnd/src/app/dev/logs/_components/__tests__/IpAcaoDialog.test.tsx`

- [ ] **Passo 1: teste que falha**
```tsx
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => api);
import { IpAcaoDialog } from "../IpAcaoDialog";

afterEach(() => { cleanup(); api.apiFetch.mockReset(); });

describe("IpAcaoDialog", () => {
  it("banir: padrão permanente, envia motivo, desabilita durante o envio e conclui", async () => {
    let liberar: (r: Response) => void = () => {};
    api.apiFetch.mockImplementationOnce(() => new Promise<Response>((r) => { liberar = r; }));
    const concluido = vi.fn();
    render(<IpAcaoDialog acao={{ tipo: "banir", ip: "198.51.100.1" }} onFechar={vi.fn()} onConcluido={concluido} />);
    expect((screen.getByLabelText("Duração") as HTMLSelectElement).value).toBe("");
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "varredura" } });
    fireEvent.click(screen.getByRole("button", { name: "Banir IP" }));
    fireEvent.click(screen.getByRole("button", { name: "Banir IP" }));
    expect(api.apiFetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(api.apiFetch.mock.calls[0][1].body)).toEqual({ ip: "198.51.100.1", motivo: "varredura" });
    liberar(new Response(JSON.stringify({ ban: {} }), { status: 201 }));
    await waitFor(() => expect(concluido).toHaveBeenCalledWith({ tipo: "banir", ip: "198.51.100.1" }));
  });
  it("mostra o erro da API", async () => {
    api.apiFetch.mockResolvedValueOnce(new Response(JSON.stringify({ error: "IP está na lista de confiáveis." }), { status: 409 }));
    render(<IpAcaoDialog acao={{ tipo: "banir", ip: "198.51.100.1" }} onFechar={vi.fn()} onConcluido={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Banir IP" }));
    expect(await screen.findByText("IP está na lista de confiáveis.")).toBeTruthy();
  });
});
```
- [ ] **Passo 2:** rode. Esperado: FAIL.
- [ ] **Passo 3: implementação**
```tsx
"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/api";
import { mensagemDeErro } from "../../_components/api-dev";

export type AcaoIp = { tipo: "banir" | "confiar" | "revogar" | "remover"; ip: string };

const TITULO: Record<AcaoIp["tipo"], string> = {
  banir: "Banir IP", confiar: "Marcar IP como confiável", revogar: "Revogar ban", remover: "Remover dos confiáveis",
};
const DURACOES = [
  { valor: "", rotulo: "Permanente" }, { valor: "1", rotulo: "1 hora" }, { valor: "24", rotulo: "24 horas" },
  { valor: "168", rotulo: "7 dias" }, { valor: "720", rotulo: "30 dias" },
];

function requisicao(acao: AcaoIp, motivo: string, duracao: string, label: string): [string, RequestInit] {
  const ip = encodeURIComponent(acao.ip);
  const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  switch (acao.tipo) {
    case "banir": return ["/dev/ip-bans", json({ ip: acao.ip, motivo, ...(duracao ? { duracaoHoras: Number(duracao) } : {}) })];
    case "confiar": return ["/dev/trusted-ips", json({ ip: acao.ip, label })];
    case "revogar": return [`/dev/ip-bans/${ip}`, { method: "DELETE" }];
    case "remover": return [`/dev/trusted-ips/${ip}`, { method: "DELETE" }];
  }
}

type Props = { acao: AcaoIp; onFechar: () => void; onConcluido: (acao: AcaoIp) => void };

// Montado pelo pai só quando há ação; abre como modal na montagem.
export function IpAcaoDialog({ acao, onFechar, onConcluido }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const enviandoRef = useRef(false);
  const [motivo, setMotivo] = useState("");
  const [duracao, setDuracao] = useState("");
  const [label, setLabel] = useState("");
  const [estado, setEstado] = useState<{ status: "idle" | "enviando" | "erro"; erro: string | null }>({ status: "idle", erro: null });

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviandoRef.current) return; // cliques repetidos: uma requisição só
    enviandoRef.current = true;
    setEstado({ status: "enviando", erro: null });
    try {
      const [url, init] = requisicao(acao, motivo.trim(), duracao, label.trim());
      const res = await apiFetch(url, init);
      if (!res.ok) {
        const json: unknown = await res.json().catch(() => null);
        setEstado({ status: "erro", erro: mensagemDeErro(json, res.status) });
        return;
      }
      ref.current?.close(); // primeiro: o dialog devolve o foco ao botão de origem
      onConcluido(acao); // depois: o pai move o foco se esse botão vai sumir na recarga
    } catch {
      setEstado({ status: "erro", erro: "Falha de rede. Tente de novo." });
    } finally {
      enviandoRef.current = false;
    }
  }

  const enviando = estado.status === "enviando";
  return (
    <dialog ref={ref} aria-labelledby="ip-acao-titulo" onClose={onFechar} className="m-auto w-[min(28rem,92vw)] rounded-lg border border-slate-700 bg-slate-900 p-0 text-slate-100 backdrop:bg-black/60">
      <form onSubmit={enviar} className="space-y-4 p-5 font-mono">
        <h2 id="ip-acao-titulo" className="text-base font-bold">{TITULO[acao.tipo]}</h2>
        <p className="text-sm text-slate-400">IP: <span className="text-slate-200">{acao.ip}</span></p>
        {acao.tipo === "banir" && (
          <>
            <label className="block text-xs text-slate-400">Motivo
              <input value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={500}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-100" />
            </label>
            <label className="block text-xs text-slate-400">Duração
              <select value={duracao} onChange={(e) => setDuracao(e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-100">
                {DURACOES.map((d) => <option key={d.valor} value={d.valor}>{d.rotulo}</option>)}
              </select>
            </label>
          </>
        )}
        {acao.tipo === "confiar" && (
          <label className="block text-xs text-slate-400">Rótulo
            <input value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={100}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-100" />
          </label>
        )}
        <p aria-live="polite" className="min-h-5 text-sm text-red-400">{estado.erro}</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => ref.current?.close()} className="rounded px-3 py-1.5 text-sm text-slate-400 hover:bg-slate-800">Cancelar</button>
          <button type="submit" disabled={enviando} className="rounded bg-red-500/20 px-3 py-1.5 text-sm text-red-300 hover:bg-red-500/30 disabled:opacity-50">
            {TITULO[acao.tipo]}
          </button>
        </div>
      </form>
    </dialog>
  );
}
```
- [ ] **Passo 4:** rode o teste. Esperado: PASS. Se o happy-dom não validar `required` no submit, o primeiro teste continua valendo: o backend recusa motivo vazio (Tarefa 2.7).
- [ ] **Checkpoint:** junto com a Tarefa 3.12.

### Tarefa 3.12: Central de logs (página, abas, troca do menu e remoção das telas antigas) (Spec 9.2)

**Antes de escrever:** leia `frontEnd/node_modules/next/dist/docs/app/api-reference/functions/use-search-params.md`, seção *Prerendering*. Na build de produção, um componente cliente que chama `useSearchParams` precisa estar dentro de `<Suspense>`, senão a build falha. Por isso `page.tsx` é um Server Component que só envolve `CentralLogs` em `Suspense`.

**Arquivos:**
- Criar `frontEnd/src/app/dev/logs/page.tsx`
- Criar `frontEnd/src/app/dev/logs/_components/useRecurso.ts` (GET único com recarga e cancelamento; usado por resumo, incidentes abertos, IPs e detalhe de auditoria)
- Criar `frontEnd/src/app/dev/logs/_components/CentralLogs.tsx` (abas pela URL e cartão de resumo)
- Criar `frontEnd/src/app/dev/logs/_components/EstadoLista.tsx` (carregando, vazio, erro com "Tentar de novo", "Carregar mais")
- Criar `frontEnd/src/app/dev/logs/_components/SegurancaAba.tsx`, `AuditoriaAba.tsx`, `IncidentesAba.tsx`, `IpsAba.tsx`
- Modificar `frontEnd/src/app/dev/_components/dev-nav.ts` e `frontEnd/src/app/dev/_components/__tests__/DevNavList.test.tsx`
- Apagar `frontEnd/src/app/dev/security/` e `frontEnd/src/app/dev/incidents/`
- Testes: criar `frontEnd/src/app/dev/logs/_components/__tests__/SegurancaAba.test.tsx`, `IpsAba.test.tsx` e `CentralLogs.test.tsx`

- [ ] **Passo 1: testes que falham**

`SegurancaAba.test.tsx`:
```tsx
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => api);
import { SegurancaAba, montarUrlSeguranca, FILTROS_SEGURANCA_INICIAIS } from "../SegurancaAba";

const vazio = () => new Response(JSON.stringify({ itens: [], proximoCursor: null }), { status: 200 });
afterEach(() => { cleanup(); api.apiFetch.mockReset(); });

describe("montarUrlSeguranca", () => {
  it("período pré-definido manda desde e ate do mesmo instante (190 dias exatos passam no backend)", () => {
    const agora = new Date("2026-12-14T12:00:00.000Z");
    const url = new URL(montarUrlSeguranca({ ...FILTROS_SEGURANCA_INICIAIS, horas: "4560" }, agora), "http://x");
    expect(url.pathname).toBe("/dev/logs/seguranca");
    expect(new Date(url.searchParams.get("ate")!).getTime() - new Date(url.searchParams.get("desde")!).getTime()).toBe(190 * 86_400_000);
    expect(url.searchParams.get("incluirConfiaveis")).toBe("false");
  });
  it("eventos em lista separada por vírgula e campos vazios omitidos", () => {
    const url = new URL(montarUrlSeguranca({ ...FILTROS_SEGURANCA_INICIAIS, eventos: ["LOGIN_FAILED", "RATE_LIMIT_HIT"] }, new Date()), "http://x");
    expect(url.searchParams.get("eventos")).toBe("LOGIN_FAILED,RATE_LIMIT_HIT");
    expect(url.searchParams.has("ip")).toBe(false);
  });
});

describe("SegurancaAba", () => {
  it("digitar no filtro não busca; aplicar busca uma vez com o IP", async () => {
    api.apiFetch.mockImplementation(async () => vazio());
    render(<SegurancaAba />);
    await screen.findByText("Nenhum evento no período.");
    const chamadas = api.apiFetch.mock.calls.length;
    fireEvent.change(screen.getByLabelText("IP"), { target: { value: "203.0.113.9" } });
    expect(api.apiFetch.mock.calls.length).toBe(chamadas);
    fireEvent.click(screen.getByRole("button", { name: "Aplicar filtros" }));
    await waitFor(() => expect(api.apiFetch.mock.calls.length).toBe(chamadas + 1));
    expect(String(api.apiFetch.mock.calls.at(-1)![0])).toContain("ip=203.0.113.9");
  });
  it("mostra o erro da API e permite tentar de novo", async () => {
    api.apiFetch.mockResolvedValueOnce(new Response(JSON.stringify({ error: "Período inválido." }), { status: 400 }));
    api.apiFetch.mockImplementation(async () => vazio());
    render(<SegurancaAba />);
    expect(await screen.findByText("Período inválido.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Nenhum evento no período.")).toBeTruthy();
  });
});
```

`CentralLogs.test.tsx`:
```tsx
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const nav = vi.hoisted(() => ({ params: new URLSearchParams("aba=ips") }));
vi.mock("next/navigation", () => ({ useSearchParams: () => nav.params }));
const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => api);
import { CentralLogs } from "../CentralLogs";

afterEach(() => { cleanup(); api.apiFetch.mockReset(); });

describe("CentralLogs", () => {
  it("a aba vem da URL e é marcada com aria-current", () => {
    api.apiFetch.mockImplementation(() => new Promise(() => {}));
    render(<CentralLogs />);
    expect(screen.getByRole("link", { name: "IPs" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Segurança" }).getAttribute("aria-current")).toBeNull();
  });
  it("aba desconhecida cai em Segurança", () => {
    nav.params = new URLSearchParams("aba=xyz");
    api.apiFetch.mockImplementation(() => new Promise(() => {}));
    render(<CentralLogs />);
    expect(screen.getByRole("link", { name: "Segurança" }).getAttribute("aria-current")).toBe("page");
  });
});
```
- [ ] **Passo 1b: foco depois das ações de IP (Spec A3.14).** No `describe("SegurancaAba")` do `SegurancaAba.test.tsx` (importe `within` de `@testing-library/react`):
```tsx
  it("depois de banir pela linha, o foco vai para a seção (a lista recarrega)", async () => {
    const evento = { id: "e1", timestamp: "2026-12-14T10:00:00.000Z", event: "LOGIN_FAILED", ip: "203.0.113.9", userAgent: null, userId: null, route: null, details: null, ipConfiavel: false, ipBanido: false };
    api.apiFetch.mockImplementation(async (_url: string, init?: RequestInit) => init?.method === "POST"
      ? new Response(JSON.stringify({ ban: {} }), { status: 201 })
      : new Response(JSON.stringify({ itens: [evento], proximoCursor: null }), { status: 200 }));
    render(<SegurancaAba />);
    fireEvent.click(await screen.findByRole("button", { name: "Banir IP" }));
    const dialogo = screen.getByRole("dialog");
    fireEvent.change(within(dialogo).getByLabelText("Motivo"), { target: { value: "varredura" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Banir IP" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("region", { name: "Eventos de segurança" })));
  });
```
  Crie `IpsAba.test.tsx`. O objeto `ban` segue os campos de `bansSchema` do Passo 8; ajuste se o esquema pedir outro campo:
```tsx
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => api);
import { IpsAba } from "../IpsAba";

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });
const ban = { id: "b1", ip: "198.51.100.7", motivo: "varredura", banidoEm: "2026-12-14T10:00:00.000Z", expiresAt: null, banidoPorId: null };
afterEach(() => { cleanup(); api.apiFetch.mockReset(); });

describe("IpsAba", () => {
  it("revogar: a linha some e o foco vai para a seção de bans, não para o body", async () => {
    let revogado = false;
    api.apiFetch.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === "DELETE") { revogado = true; return json({ ok: true }); }
      if (url.startsWith("/dev/ip-bans")) return json({ bans: revogado ? [] : [ban] });
      return json({ trusted: [] });
    });
    render(<IpsAba />);
    fireEvent.click(await screen.findByRole("button", { name: "Revogar" }));
    fireEvent.click(screen.getByRole("button", { name: "Revogar ban" }));
    await screen.findByText("Nenhum IP banido.");
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Bans ativos" }));
  });
});
```
- [ ] **Passo 2:** `cd frontEnd && npx vitest run src/app/dev/logs`. Esperado: FAIL (módulos não existem).

- [ ] **Passo 3: `useRecurso.ts`**
```ts
"use client";
import { useCallback, useEffect, useState } from "react";
import type { z } from "zod";
import { buscarJson, mensagemFalha } from "../../_components/api-dev";

type Estado<T> = { url: string; chave: string; dados: T | null; erro: string | null };

/**
 * GET de um recurso com recarga. Ao recarregar a mesma url, mantém os dados anteriores
 * (sem piscar no polling). `url` nula não busca. Cancelamento por AbortController.
 */
export function useRecurso<T>(url: string | null, esquema: z.ZodType<T>) {
  const [versao, setVersao] = useState(0);
  const chave = url === null ? null : `${versao}|${url}`;
  const [estado, setEstado] = useState<Estado<T> | null>(null);

  useEffect(() => {
    if (url === null || chave === null) return;
    const ctrl = new AbortController();
    buscarJson(url, esquema, ctrl.signal)
      .then((dados) => { if (!ctrl.signal.aborted) setEstado({ url, chave, dados, erro: null }); })
      .catch((err: unknown) => { if (!ctrl.signal.aborted) setEstado({ url, chave, dados: null, erro: mensagemFalha(err) }); });
    return () => ctrl.abort();
  }, [url, chave, esquema]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  const daUrl = estado && estado.url === url ? estado : null;
  return {
    dados: daUrl?.dados ?? null,
    erro: daUrl && daUrl.chave === chave ? daUrl.erro : null,
    carregando: url !== null && daUrl === null,
    recarregar,
  };
}
```

- [ ] **Passo 4: `EstadoLista.tsx`**
```tsx
type Props = { status: "carregando" | "pronto" | "vazio" | "erro"; erro: string | null; vazio: string; onTentarDeNovo: () => void };

/** Estados de uma lista da Central (Spec 9.2): erro nunca vira lista vazia silenciosa. */
export function EstadoLista({ status, erro, vazio, onTentarDeNovo }: Props) {
  if (status === "carregando") return <p role="status" className="py-8 text-center text-xs text-slate-500">Carregando…</p>;
  if (status === "vazio") return <p className="py-8 text-center text-xs text-slate-500">{vazio}</p>;
  if (status === "erro") {
    return (
      <div role="alert" className="flex items-center justify-between gap-3 rounded border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
        <span>{erro}</span>
        <button type="button" onClick={onTentarDeNovo} className="rounded border border-red-500/40 px-2 py-1 hover:bg-red-500/20">Tentar de novo</button>
      </div>
    );
  }
  return null;
}

type MaisProps = { temMais: boolean; carregando: boolean; erro: string | null; onCarregarMais: () => void };

export function CarregarMais({ temMais, carregando, erro, onCarregarMais }: MaisProps) {
  if (!temMais) return null;
  return (
    <div className="flex flex-col items-center gap-2 py-3">
      {erro && <p role="alert" className="text-xs text-red-400">{erro}</p>}
      <button type="button" onClick={onCarregarMais} disabled={carregando}
        className="rounded bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700 disabled:opacity-50">
        {carregando ? "Carregando…" : "Carregar mais"}
      </button>
    </div>
  );
}
```

- [ ] **Passo 5: `SegurancaAba.tsx`** (parte 1: filtros e URL)
```tsx
"use client";
import { Fragment, memo, useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { useLogsPaginados } from "./useLogsPaginados";
import { EVENTOS_SEGURANCA, paginaSegurancaSchema, type EventoSeguranca } from "./tipos";
import { CarregarMais, EstadoLista } from "./EstadoLista";
import { IpAcaoDialog, type AcaoIp } from "./IpAcaoDialog";

const HORA = 3_600_000;
const PERIODOS = [
  { valor: "1", rotulo: "1 hora" }, { valor: "24", rotulo: "24 horas" }, { valor: "168", rotulo: "7 dias" },
  { valor: "720", rotulo: "30 dias" }, { valor: "4560", rotulo: "190 dias" },
];

export type FiltrosSeguranca = {
  horas: string; desde: string; ate: string; eventos: string[]; ip: string; usuarioId: string; rota: string;
  privilegiados: boolean; incluirConfiaveis: boolean;
};
export const FILTROS_SEGURANCA_INICIAIS: FiltrosSeguranca = {
  horas: "24", desde: "", ate: "", eventos: [], ip: "", usuarioId: "", rota: "", privilegiados: false, incluirConfiaveis: false,
};

/** URL da API a partir dos filtros aplicados. Período pré-definido usa o mesmo `agora` em desde e ate. */
export function montarUrlSeguranca(f: FiltrosSeguranca, agora: Date): string {
  const p = new URLSearchParams({ limit: "50", incluirConfiaveis: String(f.incluirConfiaveis) });
  if (f.desde || f.ate) {
    if (f.desde) p.set("desde", new Date(f.desde).toISOString());
    if (f.ate) p.set("ate", new Date(f.ate).toISOString());
  } else {
    p.set("desde", new Date(agora.getTime() - Number(f.horas) * HORA).toISOString());
    p.set("ate", agora.toISOString());
  }
  if (f.eventos.length > 0) p.set("eventos", f.eventos.join(","));
  if (f.ip.trim()) p.set("ip", f.ip.trim());
  if (f.usuarioId.trim()) p.set("usuarioId", f.usuarioId.trim());
  if (f.rota.trim()) p.set("rota", f.rota.trim());
  if (f.privilegiados) p.set("privilegiados", "true");
  return `/dev/logs/seguranca?${p.toString()}`;
}

const campo = "mt-1 w-full rounded border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500/50";

type LinhaProps = { evento: EventoSeguranca; onAcao: (acao: AcaoIp) => void };

// memo: expandir uma linha re-renderiza só ela (Spec 9.5).
const LinhaEvento = memo(function LinhaEvento({ evento, onAcao }: LinhaProps) {
  const [aberta, setAberta] = useState(false);
  const ip = evento.ip;
  return (
    <Fragment>
      <tr className="border-b border-slate-800/50 align-top">
        <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{new Date(evento.timestamp).toLocaleString("pt-BR")}</td>
        <td className="px-3 py-2 font-mono text-xs text-slate-200">{evento.event}</td>
        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-slate-300">
          {ip ?? "-"}
          {evento.ipConfiavel && <span className="ml-2 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-400">confiável</span>}
          {evento.ipBanido && <span className="ml-2 rounded bg-red-500/10 px-1.5 py-0.5 text-[10px] text-red-400">banido</span>}
        </td>
        <td className="px-3 py-2 font-mono text-xs text-slate-400">{evento.userId ?? "-"}</td>
        <td className="max-w-[16rem] truncate px-3 py-2 font-mono text-xs text-slate-400">{evento.route ?? "-"}</td>
        <td className="whitespace-nowrap px-3 py-2 text-right text-xs">
          <button type="button" aria-expanded={aberta} onClick={() => setAberta((a) => !a)} className="rounded px-2 py-1 text-slate-400 hover:bg-slate-800">Detalhes</button>
          {ip && !evento.ipBanido && (
            <button type="button" onClick={() => onAcao({ tipo: "banir", ip })} className="rounded px-2 py-1 text-red-400 hover:bg-red-500/10">Banir IP</button>
          )}
          {ip && !evento.ipConfiavel && (
            <button type="button" onClick={() => onAcao({ tipo: "confiar", ip })} className="rounded px-2 py-1 text-emerald-400 hover:bg-emerald-500/10">Marcar como confiável</button>
          )}
        </td>
      </tr>
      {aberta && (
        <tr className="border-b border-slate-800/50 bg-slate-950/60">
          <td colSpan={6} className="px-3 py-2">
            <p className="mb-1 text-[10px] text-slate-500">User-agent: {evento.userAgent ?? "-"}</p>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all text-[11px] text-slate-300">{JSON.stringify(evento.details ?? null, null, 2)}</pre>
          </td>
        </tr>
      )}
    </Fragment>
  );
});
```
  (parte 2: componente, no mesmo arquivo)
```tsx
export function SegurancaAba() {
  const [rascunho, setRascunho] = useState<FiltrosSeguranca>(FILTROS_SEGURANCA_INICIAIS);
  const [aplicados, setAplicados] = useState(() => ({ filtros: FILTROS_SEGURANCA_INICIAIS, agora: new Date() }));
  const [acao, setAcao] = useState<AcaoIp | null>(null);
  const url = useMemo(() => montarUrlSeguranca(aplicados.filtros, aplicados.agora), [aplicados]);
  const lista = useLogsPaginados(url, paginaSegurancaSchema);

  // Recalcula o período a partir de agora: "Atualizar" e a conclusão de uma ação mostram eventos novos.
  const atualizar = useCallback(() => setAplicados((a) => ({ ...a, agora: new Date() })), []);
  const secaoRef = useRef<HTMLElement>(null);
  // A ação recarrega a lista e desmonta o botão de origem: o foco vai para a seção, não para o body (A3.14).
  const concluido = useCallback(() => { atualizar(); secaoRef.current?.focus(); }, [atualizar]);
  const onAcao = useCallback((a: AcaoIp) => setAcao(a), []);
  const aplicar = (e: FormEvent) => { e.preventDefault(); setAplicados({ filtros: rascunho, agora: new Date() }); };
  const mudar = <K extends keyof FiltrosSeguranca>(k: K, v: FiltrosSeguranca[K]) => setRascunho((r) => ({ ...r, [k]: v }));

  return (
    <section ref={secaoRef} tabIndex={-1} aria-label="Eventos de segurança" className="space-y-4 focus:outline-none">
      <form onSubmit={aplicar} className="grid grid-cols-1 gap-3 rounded-lg border border-slate-800 bg-slate-900 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs text-slate-400">Período
          <select value={rascunho.horas} onChange={(e) => mudar("horas", e.target.value)} className={campo}>
            {PERIODOS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-400">De (opcional)
          <input type="datetime-local" value={rascunho.desde} onChange={(e) => mudar("desde", e.target.value)} className={campo} />
        </label>
        <label className="text-xs text-slate-400">Até (opcional)
          <input type="datetime-local" value={rascunho.ate} onChange={(e) => mudar("ate", e.target.value)} className={campo} />
        </label>
        <label className="text-xs text-slate-400 sm:row-span-2">Eventos
          <select multiple size={5} value={rascunho.eventos}
            onChange={(e) => mudar("eventos", Array.from(e.target.selectedOptions, (o) => o.value))} className={campo}>
            {EVENTOS_SEGURANCA.map((ev) => <option key={ev} value={ev}>{ev}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-400">IP
          <input value={rascunho.ip} onChange={(e) => mudar("ip", e.target.value)} className={campo} />
        </label>
        <label className="text-xs text-slate-400">Usuário (ID)
          <input value={rascunho.usuarioId} onChange={(e) => mudar("usuarioId", e.target.value)} className={campo} />
        </label>
        <label className="text-xs text-slate-400">Rota (prefixo)
          <input value={rascunho.rota} onChange={(e) => mudar("rota", e.target.value)} className={campo} />
        </label>
        <div className="flex flex-col justify-end gap-2 text-xs text-slate-400">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={rascunho.privilegiados} onChange={(e) => mudar("privilegiados", e.target.checked)} />
            Só ADMIN e DEV
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={rascunho.incluirConfiaveis} onChange={(e) => mudar("incluirConfiaveis", e.target.checked)} />
            Incluir IPs confiáveis
          </label>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
          <button type="submit" className="rounded bg-emerald-500/20 px-3 py-1.5 text-xs text-emerald-300 hover:bg-emerald-500/30">Aplicar filtros</button>
          <button type="button" onClick={atualizar} className="rounded px-3 py-1.5 text-xs text-slate-400 hover:bg-slate-800">Atualizar</button>
        </div>
      </form>

      <EstadoLista status={lista.status} erro={lista.erro} vazio="Nenhum evento no período." onTentarDeNovo={lista.recarregar} />
      {lista.itens.length > 0 && (
        <div className="relative overflow-x-auto rounded-lg border border-slate-800 bg-slate-900">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2">Quando</th><th className="px-3 py-2">Evento</th><th className="px-3 py-2">IP</th>
                <th className="px-3 py-2">Usuário</th><th className="px-3 py-2">Rota</th><th className="px-3 py-2"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>{lista.itens.map((ev) => <LinhaEvento key={ev.id} evento={ev} onAcao={onAcao} />)}</tbody>
          </table>
        </div>
      )}
      <CarregarMais temMais={lista.proximoCursor !== null} carregando={lista.carregandoMais} erro={lista.erroMais} onCarregarMais={lista.carregarMais} />

      {acao && <IpAcaoDialog key={`${acao.tipo}:${acao.ip}`} acao={acao} onFechar={() => setAcao(null)} onConcluido={concluido} />}
    </section>
  );
}
```
  "De/Até", quando preenchidos, têm precedência sobre "Período". O backend recusa intervalo acima de 190 dias com 400 `PERIODO_INVALIDO`, e a mensagem aparece no `EstadoLista`.

- [ ] **Passo 6: `AuditoriaAba.tsx`**
```tsx
"use client";
import { memo, useCallback, useMemo, useState, type FormEvent } from "react";
import { useLogsPaginados } from "./useLogsPaginados";
import { useRecurso } from "./useRecurso";
import { auditoriaDetalheSchema, paginaAuditoriaSchema, type AuditoriaItem } from "./tipos";
import { CarregarMais, EstadoLista } from "./EstadoLista";

const DIA = 86_400_000;
const PERIODOS = [{ valor: "1", rotulo: "24 horas" }, { valor: "7", rotulo: "7 dias" }, { valor: "30", rotulo: "30 dias" }, { valor: "90", rotulo: "90 dias" }, { valor: "365", rotulo: "365 dias" }];
const TIPOS = ["CRIAR", "EDITAR", "DELETAR", "LOGIN", "LOGOUT", "PAGAMENTO", "REEMBOLSO", "OUTRO"];
type Filtros = { dias: string; entidade: string; tipo: string; usuarioId: string; entidadeId: string };
const INICIAIS: Filtros = { dias: "30", entidade: "", tipo: "", usuarioId: "", entidadeId: "" };
const campo = "mt-1 w-full rounded border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500/50";

function montarUrl(f: Filtros, agora: Date): string {
  const p = new URLSearchParams({ limit: "50", desde: new Date(agora.getTime() - Number(f.dias) * DIA).toISOString(), ate: agora.toISOString() });
  for (const k of ["entidade", "tipo", "usuarioId", "entidadeId"] as const) if (f[k].trim()) p.set(k, f[k].trim());
  return `/dev/logs/auditoria?${p.toString()}`;
}

type LinhaProps = { item: AuditoriaItem; selecionada: boolean; onSelecionar: (id: string) => void };
const Linha = memo(function Linha({ item, selecionada, onSelecionar }: LinhaProps) {
  return (
    <tr className={`border-b border-slate-800/50 ${selecionada ? "bg-emerald-500/5" : ""}`}>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{new Date(item.criadoEm).toLocaleString("pt-BR")}</td>
      <td className="px-3 py-2 font-mono text-xs text-slate-200">{item.tipo}</td>
      <td className="px-3 py-2 text-xs text-slate-300">{item.entidade}{item.entidadeId ? ` · ${item.entidadeId}` : ""}</td>
      <td className="px-3 py-2 text-xs text-slate-400">{item.autor?.nome ?? item.usuarioId ?? "-"}</td>
      <td className="px-3 py-2 text-xs text-slate-300">{item.descricao}</td>
      <td className="px-3 py-2 text-right">
        <button type="button" aria-pressed={selecionada} onClick={() => onSelecionar(item.id)} className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800">Ver dados</button>
      </td>
    </tr>
  );
});

function Detalhe({ id }: { id: string }) {
  const d = useRecurso(`/dev/logs/auditoria/${encodeURIComponent(id)}`, auditoriaDetalheSchema);
  if (d.carregando) return <p role="status" className="text-xs text-slate-500">Carregando detalhe…</p>;
  if (d.erro || !d.dados) {
    return <p role="alert" className="text-xs text-red-400">{d.erro ?? "Falha ao carregar."} <button type="button" onClick={d.recarregar} className="underline">Tentar de novo</button></p>;
  }
  const blocos = [{ titulo: "Antes", valor: d.dados.dadosAntes }, { titulo: "Depois", valor: d.dados.dadosDepois }];
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {blocos.map(({ titulo, valor }) => (
        <div key={titulo}>
          <h3 className="mb-1 text-xs uppercase tracking-wider text-slate-500">{titulo}</h3>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-950 p-2 text-[11px] text-slate-300">{JSON.stringify(valor ?? null, null, 2)}</pre>
        </div>
      ))}
    </div>
  );
}

export function AuditoriaAba() {
  const [rascunho, setRascunho] = useState<Filtros>(INICIAIS);
  const [aplicados, setAplicados] = useState(() => ({ filtros: INICIAIS, agora: new Date() }));
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const url = useMemo(() => montarUrl(aplicados.filtros, aplicados.agora), [aplicados]);
  const lista = useLogsPaginados(url, paginaAuditoriaSchema);
  const onSelecionar = useCallback((id: string) => setSelecionado((s) => (s === id ? null : id)), []);
  const aplicar = (e: FormEvent) => { e.preventDefault(); setSelecionado(null); setAplicados({ filtros: rascunho, agora: new Date() }); };
  const mudar = (k: keyof Filtros, v: string) => setRascunho((r) => ({ ...r, [k]: v }));

  return (
    <section aria-label="Auditoria" className="space-y-4">
      <form onSubmit={aplicar} className="grid grid-cols-1 gap-3 rounded-lg border border-slate-800 bg-slate-900 p-4 sm:grid-cols-3 lg:grid-cols-6">
        <label className="text-xs text-slate-400">Período
          <select value={rascunho.dias} onChange={(e) => mudar("dias", e.target.value)} className={campo}>
            {PERIODOS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-400">Entidade
          <input value={rascunho.entidade} onChange={(e) => mudar("entidade", e.target.value)} className={campo} />
        </label>
        <label className="text-xs text-slate-400">Tipo
          <select value={rascunho.tipo} onChange={(e) => mudar("tipo", e.target.value)} className={campo}>
            <option value="">Todos</option>
            {TIPOS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-400">Usuário (ID)
          <input value={rascunho.usuarioId} onChange={(e) => mudar("usuarioId", e.target.value)} className={campo} />
        </label>
        <label className="text-xs text-slate-400">ID da entidade
          <input value={rascunho.entidadeId} onChange={(e) => mudar("entidadeId", e.target.value)} className={campo} />
        </label>
        <div className="flex items-end">
          <button type="submit" className="rounded bg-emerald-500/20 px-3 py-1.5 text-xs text-emerald-300 hover:bg-emerald-500/30">Aplicar filtros</button>
        </div>
      </form>

      <EstadoLista status={lista.status} erro={lista.erro} vazio="Nenhum registro no período." onTentarDeNovo={lista.recarregar} />
      {lista.itens.length > 0 && (
        <div className="relative overflow-x-auto rounded-lg border border-slate-800 bg-slate-900">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2">Quando</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Entidade</th>
                <th className="px-3 py-2">Autor</th><th className="px-3 py-2">Descrição</th><th className="px-3 py-2"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>{lista.itens.map((i) => <Linha key={i.id} item={i} selecionada={i.id === selecionado} onSelecionar={onSelecionar} />)}</tbody>
          </table>
        </div>
      )}
      <CarregarMais temMais={lista.proximoCursor !== null} carregando={lista.carregandoMais} erro={lista.erroMais} onCarregarMais={lista.carregarMais} />
      {selecionado && (
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4">
          <Detalhe key={selecionado} id={selecionado} />
        </div>
      )}
    </section>
  );
}
```

- [ ] **Passo 7: `IncidentesAba.tsx`**
```tsx
"use client";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { useLogsPaginados } from "./useLogsPaginados";
import { useRecurso } from "./useRecurso";
import { incidentesSchema, paginaHistoricoIncidentesSchema } from "./tipos";
import { CarregarMais, EstadoLista } from "./EstadoLista";

// Severidades gravadas pelo motor (alert.service.ts, Tarefa 2.8): P1 e P2. Desconhecida usa a cor neutra.
const corSeveridade: Record<string, string> = { P1: "text-red-400", P2: "text-yellow-400" };
const data = (iso: string) => new Date(iso).toLocaleString("pt-BR");

export function IncidentesAba() {
  // limit=1: aqui só interessam os abertos; o histórico tem lista própria.
  const abertos = useRecurso("/dev/logs/incidentes?limit=1", incidentesSchema);
  const historico = useLogsPaginados("/dev/logs/incidentes?limit=20", paginaHistoricoIncidentesSchema);
  // Só os abertos se atualizam sozinhos (Spec 9.2). Uma busca nova cancela a anterior.
  useAutoRefresh(abertos.recarregar, 30_000, true);

  return (
    <div className="space-y-6">
      <section aria-labelledby="inc-abertos" className="space-y-2">
        <h2 id="inc-abertos" className="text-xs uppercase tracking-wider text-slate-500">Abertos</h2>
        {abertos.carregando && <p role="status" className="text-xs text-slate-500">Carregando…</p>}
        {abertos.erro && (
          <p role="alert" className="text-xs text-red-400">{abertos.erro} <button type="button" onClick={abertos.recarregar} className="underline">Tentar de novo</button></p>
        )}
        {abertos.dados && abertos.dados.abertos.length === 0 && <p className="text-xs text-emerald-400">Nenhum incidente aberto.</p>}
        {abertos.dados?.abertos.map((i) => (
          <article key={i.id} className="rounded-lg border border-red-500/30 bg-red-500/5 p-4">
            <p className="text-sm font-semibold"><span className={corSeveridade[i.severity] ?? "text-slate-300"}>{i.severity}</span> · {i.alert}</p>
            <p className="text-xs text-slate-300">{i.message}</p>
            <p className="text-[11px] text-slate-500">Desde {data(i.startedAt)}{i.service ? ` · ${i.service}` : ""}</p>
            {i.diagnostico && (
              <dl className="mt-2 space-y-1 text-xs text-slate-400">
                <div><dt className="inline font-semibold">Causa provável: </dt><dd className="inline">{i.diagnostico.cause}</dd></div>
                <div><dt className="inline font-semibold">Ação: </dt><dd className="inline">{i.diagnostico.action}</dd></div>
              </dl>
            )}
          </article>
        ))}
      </section>

      <section aria-labelledby="inc-historico" className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 id="inc-historico" className="text-xs uppercase tracking-wider text-slate-500">Histórico</h2>
          <button type="button" onClick={historico.recarregar} className="text-xs text-slate-500 hover:text-slate-300">Atualizar</button>
        </div>
        <EstadoLista status={historico.status} erro={historico.erro} vazio="Nenhum incidente registrado." onTentarDeNovo={historico.recarregar} />
        {historico.itens.length > 0 && (
          <div className="relative overflow-x-auto rounded-lg border border-slate-800 bg-slate-900">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-3 py-2">Início</th><th className="px-3 py-2">Severidade</th><th className="px-3 py-2">Alerta</th>
                  <th className="px-3 py-2">Mensagem</th><th className="px-3 py-2">Resolvido</th>
                </tr>
              </thead>
              <tbody>
                {historico.itens.map((i) => (
                  <tr key={i.id} className="border-b border-slate-800/50">
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{data(i.startedAt)}</td>
                    <td className={`px-3 py-2 text-xs ${corSeveridade[i.severity] ?? "text-slate-300"}`}>{i.severity}</td>
                    <td className="px-3 py-2 font-mono text-xs text-slate-300">{i.alert}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{i.message}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{i.resolvedAt ? data(i.resolvedAt) : "Aberto"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <CarregarMais temMais={historico.proximoCursor !== null} carregando={historico.carregandoMais} erro={historico.erroMais} onCarregarMais={historico.carregarMais} />
      </section>
    </div>
  );
}
```
  Sobre o tipo: `paginaHistoricoIncidentesSchema` é um `transform` cuja saída é `Pagina<Incidente>`, compatível com o parâmetro `z.ZodType<Pagina<T>>` do hook. Se o `tsc` reclamar da entrada do tipo, troque a assinatura do hook para `z.ZodType<Pagina<T>, unknown>`. Não use `as`.

- [ ] **Passo 8: `IpsAba.tsx`**
```tsx
"use client";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { useRecurso } from "./useRecurso";
import { bansSchema, confiaveisSchema } from "./tipos";
import { IpAcaoDialog, type AcaoIp } from "./IpAcaoDialog";

const data = (iso: string) => new Date(iso).toLocaleString("pt-BR");
const campo = "mt-1 w-full rounded border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500/50";
const th = "px-3 py-2";

// Motivo, duração (Permanente por padrão) e rótulo são pedidos no IpAcaoDialog: uma só lógica de envio.
function FormIp({ titulo, botao, onAbrir }: { titulo: string; botao: string; onAbrir: (ip: string) => void }) {
  const [ip, setIp] = useState("");
  const enviar = (e: FormEvent) => { e.preventDefault(); if (ip.trim()) onAbrir(ip.trim()); };
  return (
    <form onSubmit={enviar} className="flex items-end gap-2 rounded-lg border border-slate-800 bg-slate-900 p-4">
      <label className="flex-1 text-xs text-slate-400">{titulo}
        <input value={ip} onChange={(e) => setIp(e.target.value)} required maxLength={64} className={campo} />
      </label>
      <button type="submit" className="rounded bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700">{botao}</button>
    </form>
  );
}

function Erro({ erro, onTentar }: { erro: string; onTentar: () => void }) {
  return <p role="alert" className="text-xs text-red-400">{erro} <button type="button" onClick={onTentar} className="underline">Tentar de novo</button></p>;
}

export function IpsAba() {
  const bans = useRecurso("/dev/ip-bans", bansSchema);
  const confiaveis = useRecurso("/dev/trusted-ips", confiaveisSchema);
  const [acao, setAcao] = useState<AcaoIp | null>(null);
  const recarregarBans = bans.recarregar;
  const recarregarConfiaveis = confiaveis.recarregar;
  const secaoBansRef = useRef<HTMLElement>(null);
  const secaoConfiaveisRef = useRef<HTMLElement>(null);
  // Revogar e remover tiram a linha de origem: o foco vai para a seção (A3.14). Pelos formulários, o botão continua e mantém o foco.
  const concluido = useCallback((feita: AcaoIp) => {
    recarregarBans();
    recarregarConfiaveis();
    if (feita.tipo === "revogar") secaoBansRef.current?.focus();
    if (feita.tipo === "remover") secaoConfiaveisRef.current?.focus();
  }, [recarregarBans, recarregarConfiaveis]);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-2">
        <FormIp titulo="IP para banir" botao="Banir IP" onAbrir={(ip) => setAcao({ tipo: "banir", ip })} />
        <FormIp titulo="IP confiável" botao="Adicionar IP confiável" onAbrir={(ip) => setAcao({ tipo: "confiar", ip })} />
      </div>

      <section ref={secaoBansRef} tabIndex={-1} aria-labelledby="ips-bans" className="space-y-2 focus:outline-none">
        <h2 id="ips-bans" className="text-xs uppercase tracking-wider text-slate-500">Bans ativos</h2>
        {bans.carregando && <p role="status" className="text-xs text-slate-500">Carregando…</p>}
        {bans.erro && <Erro erro={bans.erro} onTentar={bans.recarregar} />}
        {bans.dados && bans.dados.bans.length === 0 && <p className="text-xs text-slate-500">Nenhum IP banido.</p>}
        {bans.dados && bans.dados.bans.length > 0 && (
          <div className="relative overflow-x-auto rounded-lg border border-slate-800 bg-slate-900">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wider text-slate-500">
                <th className={th}>IP</th><th className={th}>Motivo</th><th className={th}>Desde</th><th className={th}>Expira</th><th className={th}><span className="sr-only">Ações</span></th>
              </tr></thead>
              <tbody>
                {bans.dados.bans.map((b) => (
                  <tr key={b.id} className="border-b border-slate-800/50">
                    <td className="px-3 py-2 font-mono text-xs text-slate-200">{b.ip}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{b.motivo ?? "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{data(b.banidoEm)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{b.expiresAt ? data(b.expiresAt) : "Permanente"}</td>
                    <td className="px-3 py-2 text-right"><button type="button" onClick={() => setAcao({ tipo: "revogar", ip: b.ip })} className="rounded px-2 py-1 text-xs text-slate-300 hover:bg-slate-800">Revogar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section ref={secaoConfiaveisRef} tabIndex={-1} aria-labelledby="ips-confiaveis" className="space-y-2 focus:outline-none">
        <h2 id="ips-confiaveis" className="text-xs uppercase tracking-wider text-slate-500">IPs confiáveis</h2>
        {confiaveis.carregando && <p role="status" className="text-xs text-slate-500">Carregando…</p>}
        {confiaveis.erro && <Erro erro={confiaveis.erro} onTentar={confiaveis.recarregar} />}
        {confiaveis.dados && confiaveis.dados.trusted.length === 0 && <p className="text-xs text-slate-500">Nenhum IP confiável.</p>}
        {confiaveis.dados && confiaveis.dados.trusted.length > 0 && (
          <div className="relative overflow-x-auto rounded-lg border border-slate-800 bg-slate-900">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wider text-slate-500">
                <th className={th}>IP</th><th className={th}>Rótulo</th><th className={th}>Desde</th><th className={th}><span className="sr-only">Ações</span></th>
              </tr></thead>
              <tbody>
                {confiaveis.dados.trusted.map((t) => (
                  <tr key={t.id} className="border-b border-slate-800/50">
                    <td className="px-3 py-2 font-mono text-xs text-slate-200">{t.ip}</td>
                    <td className="px-3 py-2 text-xs text-slate-400">{t.label ?? "-"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{data(t.addedAt)}</td>
                    <td className="px-3 py-2 text-right"><button type="button" onClick={() => setAcao({ tipo: "remover", ip: t.ip })} className="rounded px-2 py-1 text-xs text-slate-300 hover:bg-slate-800">Remover</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {acao && <IpAcaoDialog key={`${acao.tipo}:${acao.ip}`} acao={acao} onFechar={() => setAcao(null)} onConcluido={concluido} />}
    </div>
  );
}
```

- [ ] **Passo 9: `CentralLogs.tsx`**
```tsx
"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRecurso } from "./useRecurso";
import { resumoSchema } from "./tipos";
import { SegurancaAba } from "./SegurancaAba";
import { AuditoriaAba } from "./AuditoriaAba";
import { IncidentesAba } from "./IncidentesAba";
import { IpsAba } from "./IpsAba";

const ABAS = [
  { id: "seguranca", rotulo: "Segurança" }, { id: "auditoria", rotulo: "Auditoria" },
  { id: "incidentes", rotulo: "Incidentes" }, { id: "ips", rotulo: "IPs" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

// Carregado uma vez e no botão "Atualizar" (Spec 9.2).
function Resumo() {
  const r = useRecurso("/dev/logs/resumo", resumoSchema);
  const total = r.dados?.eventosPorTipo.reduce((s, e) => s + e.count, 0) ?? 0;
  const falhas = r.dados?.falhasGravacaoHoje ?? null;
  return (
    <section aria-label="Resumo das últimas 24 horas" className="rounded-lg border border-slate-800 bg-slate-900 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs uppercase tracking-wider text-slate-500">Últimas 24 horas</h2>
        <button type="button" onClick={r.recarregar} className="text-xs text-slate-500 hover:text-slate-300">Atualizar</button>
      </div>
      {r.carregando && <p role="status" className="text-xs text-slate-500">Carregando…</p>}
      {r.erro && <p role="alert" className="text-xs text-red-400">{r.erro}</p>}
      {r.dados && (
        <>
          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div><dt className="text-slate-500">Eventos</dt><dd className="font-mono text-lg text-slate-100">{total}</dd></div>
            <div><dt className="text-slate-500">Incidentes abertos</dt><dd className={`font-mono text-lg ${r.dados.incidentesAbertos > 0 ? "text-red-400" : "text-slate-100"}`}>{r.dados.incidentesAbertos}</dd></div>
            <div><dt className="text-slate-500">Bans ativos</dt><dd className="font-mono text-lg text-slate-100">{r.dados.bansAtivos}</dd></div>
            <div><dt className="text-slate-500">Falhas de gravação hoje</dt><dd className={`font-mono text-lg ${(falhas ?? 0) > 0 ? "text-yellow-400" : "text-slate-100"}`}>{falhas ?? "indisponível"}</dd></div>
          </dl>
          {r.dados.eventosPorTipo.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-400">
              {r.dados.eventosPorTipo.map((e) => <li key={e.event} className="rounded bg-slate-800 px-2 py-0.5 font-mono">{e.event}: {e.count}</li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export function CentralLogs() {
  const params = useSearchParams();
  const pedida = params.get("aba");
  const aba: Aba = ABAS.find((a) => a.id === pedida)?.id ?? "seguranca";
  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <h1 className="text-xl font-bold text-slate-100">Central de logs</h1>
      <Resumo />
      <nav aria-label="Seções da central" className="flex gap-1 overflow-x-auto border-b border-slate-800">
        {ABAS.map((a) => (
          <Link key={a.id} href={`/dev/logs?aba=${a.id}`} aria-current={a.id === aba ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${a.id === aba ? "border-emerald-500 text-emerald-400" : "border-transparent text-slate-400 hover:text-slate-200"}`}>
            {a.rotulo}
          </Link>
        ))}
      </nav>
      {aba === "seguranca" && <SegurancaAba />}
      {aba === "auditoria" && <AuditoriaAba />}
      {aba === "incidentes" && <IncidentesAba />}
      {aba === "ips" && <IpsAba />}
    </div>
  );
}
```
  Trocar de aba desmonta a anterior, e os filtros dela voltam ao padrão. É intencional: a URL guarda só a aba.

`frontEnd/src/app/dev/logs/page.tsx`:
```tsx
import { Suspense } from "react";
import { CentralLogs } from "./_components/CentralLogs";

// Server Component: o Suspense é exigido pelo useSearchParams na build de produção (Next 16).
export default function DevLogsPage() {
  return (
    <Suspense fallback={<p role="status" className="p-8 text-xs text-slate-500">Carregando…</p>}>
      <CentralLogs />
    </Suspense>
  );
}
```

- [ ] **Passo 10: menu.** Em `frontEnd/src/app/dev/_components/dev-nav.ts`, no grupo "Segurança e acessos", troque o comentário e os itens Segurança e Incidentes por um só item, e apague a chave `incidentes` de `ICON`:
```ts
      { href: "/dev/logs", label: "Central de logs", icon: ICON.seguranca },
```
  Em `DevNavList.test.tsx`, acrescente:
```tsx
  it("tem a Central de logs no lugar de Segurança e Incidentes", () => {
    render(<DevNavList pathname="/dev/logs" />);
    expect(screen.getByRole("link", { name: "Central de logs" }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("link", { name: "Segurança" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Incidentes" })).toBeNull();
  });
```
- [ ] **Passo 11: remover as telas antigas.** `rm -r frontEnd/src/app/dev/security frontEnd/src/app/dev/incidents`. Depois, `grep -rn "dev/security\|dev/incidents" frontEnd/src`. Esperado: nenhum resultado.
- [ ] **Passo 12:** `cd frontEnd && npx vitest run src/app/dev && npm run lint && npm run build`. Esperado: PASS, sem avisos novos de react-hooks e com a rota `/dev/logs` na saída da build.
- [ ] **Passo 13 (manual, local, com o backend local):** como DEV, em `/dev/logs`:
  - trocar as quatro abas pela URL e pelo teclado (Tab e Enter);
  - aplicar filtros e usar "Carregar mais" até o fim;
  - banir um IP de teste (`198.51.100.10`), ver o indicador "banido" e revogar na aba IPs;
  - tentar banir `127.0.0.1` (o próprio IP) e ver o erro 409 dentro do dialog;
  - Escape fecha o dialog e o foco volta ao botão que o abriu;
  - clique duplo em "Banir IP" no dialog gera uma requisição só (aba Network).
- [ ] **Checkpoint:** `Feat: Central de logs do painel DEV (seguranca, auditoria, incidentes e IPs)`.

### Tarefa 3.13: Erros e Webhooks no front (Spec 9.3)

**Arquivos:**
- Modificar `frontEnd/src/app/dev/errors/page.tsx`
- Modificar `frontEnd/src/app/dev/webhooks/page.tsx` (arquivo inteiro)
- Testes: criar `frontEnd/src/app/dev/errors/__tests__/page.test.tsx` e `frontEnd/src/app/dev/webhooks/__tests__/page.test.tsx`

- [ ] **Passo 1: testes que falham**

`errors/__tests__/page.test.tsx`:
```tsx
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => api);
import DevErrorsPage from "../page";

const erro400 = () => new Response(JSON.stringify({ error: "Parâmetros inválidos." }), { status: 400 });
afterEach(() => { cleanup(); api.apiFetch.mockReset(); });

describe("Erros", () => {
  it("mostra o erro da API em vez de engolir", async () => {
    api.apiFetch.mockImplementation(async () => erro400());
    render(<DevErrorsPage />);
    expect(await screen.findByText("Parâmetros inválidos.")).toBeTruthy();
  });
  it("digitar não busca; aplicar busca com o período escolhido", async () => {
    api.apiFetch.mockImplementation(async () => erro400());
    render(<DevErrorsPage />);
    await screen.findByText("Parâmetros inválidos.");
    const antes = api.apiFetch.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "timeout" } });
    fireEvent.change(screen.getByLabelText("Período"), { target: { value: "720" } });
    expect(api.apiFetch.mock.calls.length).toBe(antes);
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(api.apiFetch.mock.calls.length).toBe(antes + 1));
    const url = String(api.apiFetch.mock.calls.at(-1)![0]);
    expect(url).toContain("sinceHours=720");
    expect(url).toContain("q=timeout");
  });
});
```

`webhooks/__tests__/page.test.tsx`:
```tsx
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => api);
import DevWebhooksPage from "../page";

const corpo = {
  logs: [], total: 0, page: 1, limit: 20,
  kpis: { total24h: 3, processados: 1, ignorados: 0, erros: 0, duplicados: 0, dedupRate: "0.0", assinaturaInvalida: 2 },
};
afterEach(() => { cleanup(); api.apiFetch.mockReset(); });

describe("Webhooks", () => {
  it("mostra o KPI de assinatura inválida e o vazio", async () => {
    api.apiFetch.mockImplementation(async () => new Response(JSON.stringify(corpo), { status: 200 }));
    render(<DevWebhooksPage />);
    expect(await screen.findByText("Assinatura inválida 24h")).toBeTruthy();
    expect(screen.getByText("Nenhum webhook no período.")).toBeTruthy();
  });
  it("aplica filtros de resultado e gateway só no submit", async () => {
    api.apiFetch.mockImplementation(async () => new Response(JSON.stringify(corpo), { status: 200 }));
    render(<DevWebhooksPage />);
    await screen.findByText("Assinatura inválida 24h");
    const antes = api.apiFetch.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Resultado"), { target: { value: "signature_invalid" } });
    fireEvent.change(screen.getByLabelText("Gateway"), { target: { value: "mercadopago" } });
    expect(api.apiFetch.mock.calls.length).toBe(antes);
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(api.apiFetch.mock.calls.length).toBe(antes + 1));
    const url = String(api.apiFetch.mock.calls.at(-1)![0]);
    expect(url).toContain("result=signature_invalid");
    expect(url).toContain("gateway=mercadopago");
  });
});
```
- [ ] **Passo 2:** `cd frontEnd && npx vitest run src/app/dev/errors src/app/dev/webhooks`. Esperado: FAIL.

- [ ] **Passo 3: Erros.** Em `errors/page.tsx`:
  1. Imports: `import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";` e `import { mensagemDeErro, mensagemFalha } from "../_components/api-dev";`.
  2. Troque o estado e o `load` (orig. `:79-112`, do `const [data, ...` até o fim de `applyFilters`) por:
```tsx
  const [data, setData] = useState<ErrorsData | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ErrorEntry | null>(null);
  const [rascunho, setRascunho] = useState<Filters>(initialFilters);
  const [aplicados, setAplicados] = useState<Filters>(initialFilters);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const controleRef = useRef<AbortController | null>(null);

  // Busca só com os filtros aplicados; cada busca cancela a anterior.
  // Cadeia de promessas, como em useRecurso: o setState só roda no retorno da resposta, e resposta de busca cancelada é descartada.
  const load = useCallback(() => {
    controleRef.current?.abort();
    const ctrl = new AbortController();
    controleRef.current = ctrl;
    const params = new URLSearchParams({ page: String(page), limit: "25", sinceHours: aplicados.sinceHours });
    for (const [key, value] of Object.entries(aplicados)) {
      if (key !== "sinceHours" && value.trim()) params.set(key, value.trim());
    }
    return apiFetch(`/dev/errors?${params.toString()}`, { signal: ctrl.signal })
      .then(async (res) => {
        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) throw new Error(mensagemDeErro(json, res.status));
        if (ctrl.signal.aborted) return;
        setData(json as ErrorsData); // mesmo contrato tipado de antes (o arquivo já fazia `as Promise<ErrorsData>`)
        setErro(null);
      })
      .catch((err: unknown) => { if (!ctrl.signal.aborted) setErro(mensagemFalha(err)); })
      .finally(() => { if (controleRef.current === ctrl) setLoading(false); });
  }, [aplicados, page]);

  useEffect(() => {
    void load();
    return () => controleRef.current?.abort();
  }, [load]);
  useAutoRefresh(load, 10_000, autoRefresh);

  const applyFilters = (e: FormEvent) => { e.preventDefault(); setPage(1); setAplicados(rascunho); };
  const limparFiltros = () => { setRascunho(initialFilters); setAplicados(initialFilters); setPage(1); };
```
  3. Botão Refresh (orig. `:130`): `onClick={() => void load()}`. Procure outros `load(` com argumento e troque por `setPage(...)` (a paginação já usa `setPage`).
  4. Logo depois do cabeçalho, acrescente:
```tsx
      {erro && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          <span>{erro}</span>
          <button type="button" onClick={() => void load()} className="rounded border border-red-500/40 px-2 py-1 hover:bg-red-500/20">Tentar de novo</button>
        </div>
      )}
```
  5. Bloco de filtros (orig. `:151-183`): troque o `<div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-3">` por `<form onSubmit={applyFilters} className="...mesmas classes...">` (e o `</div>` de fechamento por `</form>`); `filters` → `rascunho`, `setFilters` → `setRascunho`. Cada `input`/`select` ganha `aria-label` igual ao placeholder atual ("Buscar", "Rota", "Tipo", "User ID", "Severidade", "Status"); o select de período ganha `aria-label="Período"` e as opções:
```tsx
            <option value="1">1 hora</option>
            <option value="24">24 horas</option>
            <option value="168">7 dias</option>
            <option value="720">30 dias</option>
```
  O botão Aplicar vira `<button type="submit" ...>Aplicar</button>` e o Limpar vira `<button type="button" onClick={limparFiltros} ...>Limpar</button>`.
  6. Contêiner e tabelas já ajustados na Tarefa 1.7; não mexa no resto.

- [ ] **Passo 4: Webhooks** (`webhooks/page.tsx`, arquivo inteiro)
```tsx
"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { apiFetch } from "@/lib/api";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { mensagemDeErro, mensagemFalha } from "../_components/api-dev";

type WebhookEntry = {
  id: string; timestamp: string; gateway: string; externalId: string; mpStatus: string | null; statusBefore: string | null;
  statusAfter: string | null; durationMs: number | null; isDuplicate: boolean; result: string; errorMessage: string | null;
};
type WebhooksData = {
  logs: WebhookEntry[]; total: number; page: number; limit: number;
  kpis: { total24h: number; processados: number; ignorados: number; erros: number; duplicados: number; dedupRate: string; assinaturaInvalida: number };
};
type Filtros = { sinceHours: string; result: string; gateway: string; duplicado: string };
const INICIAIS: Filtros = { sinceHours: "24", result: "", gateway: "", duplicado: "" };

const resultColor: Record<string, string> = {
  processed: "text-emerald-400", ignored: "text-slate-500", error: "text-red-400",
  signature_missing: "text-orange-400", signature_invalid: "text-orange-400",
};
const campo = "mt-1 w-full rounded border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500/50";

export default function DevWebhooksPage() {
  const [data, setData] = useState<WebhooksData | null>(null);
  const [page, setPage] = useState(1);
  const [rascunho, setRascunho] = useState<Filtros>(INICIAIS);
  const [aplicados, setAplicados] = useState<Filtros>(INICIAIS);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const controleRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controleRef.current?.abort();
    const ctrl = new AbortController();
    controleRef.current = ctrl;
    const params = new URLSearchParams({ page: String(page), limit: "20", sinceHours: aplicados.sinceHours });
    if (aplicados.result) params.set("result", aplicados.result);
    if (aplicados.gateway) params.set("gateway", aplicados.gateway);
    if (aplicados.duplicado) params.set("duplicado", aplicados.duplicado);
    return apiFetch(`/dev/webhooks?${params.toString()}`, { signal: ctrl.signal })
      .then(async (res) => {
        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) throw new Error(mensagemDeErro(json, res.status));
        if (ctrl.signal.aborted) return;
        setData(json as WebhooksData); // contrato tipado como antes (o arquivo já tipava a resposta assim)
        setErro(null);
      })
      .catch((err: unknown) => { if (!ctrl.signal.aborted) setErro(mensagemFalha(err)); })
      .finally(() => { if (controleRef.current === ctrl) setLoading(false); });
  }, [aplicados, page]);

  useEffect(() => {
    void load();
    return () => controleRef.current?.abort();
  }, [load]);
  useAutoRefresh(load, 10_000, autoRefresh);

  const aplicar = (e: FormEvent) => { e.preventDefault(); setPage(1); setAplicados(rascunho); };
  const mudar = (k: keyof Filtros, v: string) => setRascunho((r) => ({ ...r, [k]: v }));
  const totalPaginas = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-8 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold text-slate-100">Webhooks</h1>
          {autoRefresh && <span className="flex items-center gap-1.5 text-xs text-emerald-500"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />LIVE</span>}
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setAutoRefresh(!autoRefresh)}
            className={`rounded border px-2 py-1 text-xs transition-colors ${autoRefresh ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-slate-700 text-slate-500"}`}>
            {autoRefresh ? "Auto ●" : "Auto ○"}
          </button>
          <button type="button" onClick={() => void load()} className="text-xs text-slate-500 transition-colors hover:text-slate-300">↻ Refresh</button>
        </div>
      </div>

      <form onSubmit={aplicar} className="grid grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-slate-900 p-4 md:grid-cols-5">
        <label className="text-xs text-slate-400">Período
          <select value={rascunho.sinceHours} onChange={(e) => mudar("sinceHours", e.target.value)} className={campo}>
            <option value="1">1 hora</option><option value="24">24 horas</option><option value="168">7 dias</option><option value="720">30 dias</option>
          </select>
        </label>
        <label className="text-xs text-slate-400">Resultado
          <select value={rascunho.result} onChange={(e) => mudar("result", e.target.value)} className={campo}>
            <option value="">Todos</option><option value="processed">processed</option><option value="ignored">ignored</option>
            <option value="error">error</option><option value="signature_missing">signature_missing</option><option value="signature_invalid">signature_invalid</option>
          </select>
        </label>
        <label className="text-xs text-slate-400">Gateway
          <select value={rascunho.gateway} onChange={(e) => mudar("gateway", e.target.value)} className={campo}>
            <option value="">Todos</option><option value="mercadopago">Mercado Pago</option>
          </select>
        </label>
        <label className="text-xs text-slate-400">Duplicado
          <select value={rascunho.duplicado} onChange={(e) => mudar("duplicado", e.target.value)} className={campo}>
            <option value="">Todos</option><option value="true">Sim</option><option value="false">Não</option>
          </select>
        </label>
        <div className="flex items-end">
          <button type="submit" className="rounded border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-400 hover:bg-emerald-500/20">Aplicar</button>
        </div>
      </form>

      {erro && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          <span>{erro}</span>
          <button type="button" onClick={() => void load()} className="rounded border border-red-500/40 px-2 py-1 hover:bg-red-500/20">Tentar de novo</button>
        </div>
      )}

      {loading && !data && <div role="status" className="flex h-32 items-center justify-center text-xs text-slate-500">Carregando…</div>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            {[
              { label: "Total 24h", value: data.kpis.total24h, color: "text-slate-100" },
              { label: "Processados", value: data.kpis.processados, color: "text-emerald-400" },
              { label: "Ignorados", value: data.kpis.ignorados, color: "text-slate-500" },
              { label: "Erros", value: data.kpis.erros, color: data.kpis.erros > 0 ? "text-red-400" : "text-slate-500" },
              { label: "Duplicados", value: `${data.kpis.duplicados} (${data.kpis.dedupRate}%)`, color: data.kpis.duplicados > 0 ? "text-yellow-400" : "text-slate-500" },
              { label: "Assinatura inválida 24h", value: data.kpis.assinaturaInvalida, color: data.kpis.assinaturaInvalida > 0 ? "text-orange-400" : "text-slate-500" },
            ].map(({ label, value, color }) => (
              <div key={label} className="rounded-lg border border-slate-800 bg-slate-900 p-4">
                <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">{label}</p>
                <p className={`font-mono text-2xl font-bold ${color}`}>{value}</p>
              </div>
            ))}
          </div>

          <div className="relative overflow-x-auto rounded-lg border border-slate-800 bg-slate-900">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 text-left">Timestamp</th>
                <th className="px-4 py-3 text-left">Gateway</th>
                <th className="px-4 py-3 text-left">External ID</th>
                <th className="px-4 py-3 text-left">Status no gateway</th>
                <th className="px-4 py-3 text-left">Transição</th>
                <th className="px-4 py-3 text-right">ms</th>
                <th className="px-4 py-3 text-left">Result</th>
                <th className="px-4 py-3 text-left">Dup</th>
              </tr></thead>
              <tbody>
                {data.logs.map((w) => (
                  <tr key={w.id} className={`border-b border-slate-800/50 hover:bg-slate-800/30 ${w.isDuplicate ? "opacity-50" : ""}`}>
                    <td className="px-4 py-3 text-xs text-slate-500">{new Date(w.timestamp).toLocaleString("pt-BR")}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">{w.gateway}</td>
                    <td className="max-w-[120px] truncate px-4 py-3 font-mono text-xs text-slate-400">{w.externalId}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">{w.mpStatus ?? "-"}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">{w.statusBefore ? `${w.statusBefore} → ${w.statusAfter}` : "-"}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">{w.durationMs ?? "-"}</td>
                    <td className="px-4 py-3"><span className={`font-mono text-xs ${resultColor[w.result] ?? "text-slate-400"}`} title={w.errorMessage ?? undefined}>{w.result}</span></td>
                    <td className="px-4 py-3">{w.isDuplicate && <span className="rounded border border-yellow-500/30 bg-yellow-500/10 px-1.5 py-0.5 text-[10px] text-yellow-400">DUP</span>}</td>
                  </tr>
                ))}
                {data.logs.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-600">Nenhum webhook no período.</td></tr>}
              </tbody>
            </table>
          </div>

          {data.total > data.limit && (
            <div className="flex items-center justify-center gap-3">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="rounded bg-slate-800 px-3 py-1.5 text-xs text-slate-400 transition-colors hover:bg-slate-700 disabled:opacity-40">← Anterior</button>
              <span className="text-xs text-slate-500">{page} / {totalPaginas}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPaginas, p + 1))} disabled={page >= totalPaginas} className="rounded bg-slate-800 px-3 py-1.5 text-xs text-slate-400 transition-colors hover:bg-slate-700 disabled:opacity-40">Próximo →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
```
  `gateway` vem do modelo `WebhookLog` (default `"mercadopago"`); a rota devolve as linhas inteiras (`findMany` sem `select`, Tarefa 3.5).
- [ ] **Passo 5:** rode os testes do Passo 1, depois `npm run lint`. Esperado: PASS.
- [ ] **Checkpoint:** `Fix: Erros e Webhooks do painel DEV com filtros no envio, cancelamento e erro visivel`.

### Tarefa 3.14: Filas e Overview no front (Spec 9.3)

**Arquivos:**
- Criar `frontEnd/src/app/dev/queues/_components/FilasBackground.tsx` (seções "Workers (último ciclo)" e "Filas BullMQ")
- Modificar `frontEnd/src/app/dev/queues/page.tsx` e `frontEnd/src/app/dev/overview/page.tsx`
- Teste: criar `frontEnd/src/app/dev/queues/_components/__tests__/FilasBackground.test.tsx`

- [ ] **Passo 1: teste que falha**
```tsx
// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { FilasBackground } from "../FilasBackground";

afterEach(cleanup);
const ciclo = { id: "w1", timestamp: "2026-12-14T10:00:00.000Z", jobName: "expiration_worker", startedAt: "2026-12-14T10:00:00.000Z", finishedAt: "2026-12-14T10:00:01.000Z", durationMs: 1000, result: "success", itemsProcessed: 3, error: null, service: "worker" };

describe("FilasBackground", () => {
  it("fila com erro aparece com aviso e as demais continuam", () => {
    render(<FilasBackground
      workers={{ expiration_worker: { ultimoCiclo: ciclo, recentes: [ciclo] }, email_worker: { ultimoCiclo: null, recentes: [] } }}
      bullmq={[
        { fila: "email", contagens: { waiting: 1, active: 0, delayed: 0, failed: 2, completed: 10 }, erro: null },
        { fila: "webhook", contagens: null, erro: "timeout 2000ms" },
      ]}
    />);
    expect(screen.getByText("timeout 2000ms")).toBeTruthy();
    expect(screen.getByText("email")).toBeTruthy();
    expect(screen.getByText("Sem execuções registradas.")).toBeTruthy();
  });
});
```
- [ ] **Passo 2:** `npx vitest run src/app/dev/queues`. Esperado: FAIL.
- [ ] **Passo 3: `FilasBackground.tsx`**
```tsx
export type CicloWorker = {
  id: string; timestamp: string; jobName: string; startedAt: string; finishedAt: string; durationMs: number;
  result: string; itemsProcessed: number; error: string | null; service: string;
};
export type WorkerResumo = { ultimoCiclo: CicloWorker | null; recentes: CicloWorker[] };
export type StatusFilaBullmq = {
  fila: string;
  contagens: { waiting: number; active: number; delayed: number; failed: number; completed: number } | null;
  erro: string | null;
};
type Props = { workers: Record<string, WorkerResumo>; bullmq: StatusFilaBullmq[] };

const NOMES: Record<string, string> = { expiration_worker: "Expiração e limpeza", email_worker: "E-mails" };
const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR");
const th = "px-3 py-2 text-left";

/** Seções novas da tela Filas (Spec E3.4): uma fila com erro não esconde as outras. */
export function FilasBackground({ workers, bullmq }: Props) {
  return (
    <>
      <section aria-labelledby="filas-workers">
        <h2 id="filas-workers" className="mb-3 text-xs uppercase tracking-wider text-slate-500">Workers (último ciclo)</h2>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {Object.entries(workers).map(([nome, w]) => (
            <div key={nome} className="rounded-lg border border-slate-800 bg-slate-900 p-4">
              <p className="mb-2 text-sm font-semibold text-slate-200">{NOMES[nome] ?? nome}</p>
              {w.ultimoCiclo === null ? (
                <p className="text-xs text-slate-500">Sem execuções registradas.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="border-b border-slate-800 uppercase tracking-wider text-slate-500">
                      <th className={th}>Início</th><th className={th}>Duração</th><th className={th}>Itens</th><th className={th}>Resultado</th>
                    </tr></thead>
                    <tbody>
                      {w.recentes.map((c) => (
                        <tr key={c.id} className="border-b border-slate-800/50">
                          <td className="whitespace-nowrap px-3 py-1.5 text-slate-400">{hora(c.startedAt)}</td>
                          <td className="px-3 py-1.5 font-mono text-slate-300">{c.durationMs} ms</td>
                          <td className="px-3 py-1.5 font-mono text-slate-300">{c.itemsProcessed}</td>
                          <td className={`px-3 py-1.5 font-mono ${c.result === "success" ? "text-emerald-400" : "text-red-400"}`} title={c.error ?? undefined}>{c.result}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="filas-bullmq">
        <h2 id="filas-bullmq" className="mb-3 text-xs uppercase tracking-wider text-slate-500">Filas BullMQ</h2>
        <div className="relative overflow-x-auto rounded-lg border border-slate-800 bg-slate-900">
          <table className="w-full text-xs">
            <thead><tr className="border-b border-slate-800 uppercase tracking-wider text-slate-500">
              <th className={th}>Fila</th><th className={th}>Aguardando</th><th className={th}>Ativos</th><th className={th}>Agendados</th>
              <th className={th}>Falhos</th><th className={th}>Concluídos</th>
            </tr></thead>
            <tbody>
              {bullmq.map((f) => (
                <tr key={f.fila} className="border-b border-slate-800/50">
                  <td className="px-3 py-1.5 font-mono text-slate-200">{f.fila}</td>
                  {f.contagens ? (
                    <>
                      <td className="px-3 py-1.5 font-mono text-slate-300">{f.contagens.waiting}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-300">{f.contagens.active}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-300">{f.contagens.delayed}</td>
                      <td className={`px-3 py-1.5 font-mono ${f.contagens.failed > 0 ? "text-red-400" : "text-slate-300"}`}>{f.contagens.failed}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-300">{f.contagens.completed}</td>
                    </>
                  ) : (
                    <td colSpan={5} className="px-3 py-1.5 text-yellow-400"><span className="sr-only">Erro ao ler a fila: </span>{f.erro}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
```
  Os valores de `result` em `worker_logs` são `success` e `failure` (`BackEnd/src/workers/expiration.worker.ts:420,430`, `email.worker.ts:393`).
- [ ] **Passo 4: `queues/page.tsx`.**
  1. Import: `import { FilasBackground, type StatusFilaBullmq, type WorkerResumo } from "./_components/FilasBackground";`.
  2. Em `interface QueuesData`, acrescente `workers: Record<string, WorkerResumo>;` e `bullmq: StatusFilaBullmq[];`.
  3. Dentro do bloco `{data && (` (orig. `:117`), depois da última seção existente, acrescente `<FilasBackground workers={data.workers} bullmq={data.bullmq} />`.
  4. O `load` atual (orig. `:69-74`) não trata falha: a rejeição fica sem tratamento e a tela some sem aviso. Troque-o pelo padrão da Tarefa 3.13, que devolve a Promise ao `useAutoRefresh` (sem sobreposição):
```tsx
  const [erro, setErro] = useState<string | null>(null);
  const controleRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controleRef.current?.abort();
    const ctrl = new AbortController();
    controleRef.current = ctrl;
    return apiFetch("/dev/queues", { signal: ctrl.signal })
      .then(async (res) => {
        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) throw new Error(mensagemDeErro(json, res.status));
        if (ctrl.signal.aborted) return;
        setData(json as QueuesData); // mesmo contrato tipado de antes
        setErro(null);
      })
      .catch((err: unknown) => { if (!ctrl.signal.aborted) setErro(mensagemFalha(err)); })
      .finally(() => { if (controleRef.current === ctrl) setLoading(false); });
  }, []);

  useEffect(() => {
    void load();
    return () => controleRef.current?.abort();
  }, [load]);
```
     Imports: `useRef` de `react` e `import { mensagemDeErro, mensagemFalha } from "../_components/api-dev";`. Renderize o mesmo banner de erro da Tarefa 3.13 (Passo 3, item 4) logo abaixo do cabeçalho.
- [ ] **Passo 5: `overview/page.tsx`.**
  1. Import: `import Link from "next/link";`.
  2. Em `DashboardData`, acrescente `seguranca?: { incidentesAbertos: number; eventos24h: number; falhasGravacaoHoje: number | null };` (opcional: o front da E3b é publicado depois da E3a, mas o tipo tolera a ausência).
  3. Logo antes do comentário `{/* KPIs de métricas (agregadas) */}`, acrescente:
```tsx
      {dashboard?.seguranca && (
        <section aria-label="Segurança" className="space-y-3">
          {(dashboard.seguranca.falhasGravacaoHoje ?? 0) > 0 && (
            <p role="alert" className="rounded border border-yellow-500/30 bg-yellow-500/10 px-4 py-2 text-xs text-yellow-300">
              {dashboard.seguranca.falhasGravacaoHoje} evento(s) de segurança não foram gravados hoje. Veja os logs `[security-log-falha]` no Railway.
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Link href="/dev/logs?aba=incidentes" className="rounded-lg border border-slate-800 bg-slate-900 p-4 hover:border-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
              <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Incidentes abertos</p>
              <p className={`font-mono text-2xl font-bold ${dashboard.seguranca.incidentesAbertos > 0 ? "text-red-400" : "text-slate-100"}`}>{dashboard.seguranca.incidentesAbertos}</p>
            </Link>
            <Link href="/dev/logs?aba=seguranca" className="rounded-lg border border-slate-800 bg-slate-900 p-4 hover:border-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
              <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Eventos de segurança 24h</p>
              <p className="font-mono text-2xl font-bold text-slate-100">{dashboard.seguranca.eventos24h}</p>
            </Link>
          </div>
        </section>
      )}
```
  Fora do escopo: o `catch {}` do `load` da Overview (`:44`) fica como está; a Spec não pede mudança nele. Registre em "Recomendações separadas" se incomodar.
- [ ] **Passo 6:** `npx vitest run src/app/dev && npm run lint && npm run build`. Esperado: PASS.
- [ ] **Checkpoint:** `Feat: Filas com workers e BullMQ e Overview com resumo de seguranca no painel DEV`.

### Tarefa 3.15: verificação de performance e deploy E3b (frontend) (Spec 9.5, A3.10)

- [ ] **Passo 1:** `cd frontEnd && npm test && npm run build`. Esperado: PASS. Lint pelo critério da Regra 5, com a linha de base reduzida: no máximo 12 erros (security e incidents saem na 3.12, e webhooks é reescrito na 3.13).
- [ ] **Passo 2 (manual, build de produção local: `npm run build && npm run start`, Chrome DevTools > Performance, CPU 4× slowdown):**
  - abrir e fechar o menu do celular 10 vezes rapidamente (viewport 375 px): nenhuma long task acima de 50 ms e nenhum evento *Layout* durante as transições (só *Composite*/*Paint* do dialog);
  - na Central, aba Segurança com dados locais, carregar 5 páginas de 50 itens; com o React Profiler (React DevTools, build de profiling ou `npm run dev`), expandir uma linha: só `LinhaEvento` daquela linha re-renderiza;
  - registre os números (maior long task, componentes no commit) na descrição do checkpoint ou do PR.
  Se a lista inteira re-renderizar ao expandir, a causa é uma prop instável em `LinhaEvento` (confira se `onAcao` vem do `useCallback`). Corrija a causa; não acrescente memoização em outros pontos sem medir.
- [ ] **Passo 2b (manual, A3.13 e A3.14).** Build de produção local, Chrome DevTools > Device Toolbar com largura 375, dados locais. Em `/dev/logs` (abas Segurança, Auditoria, Incidentes e IPs, com pelo menos uma linha em cada tabela), `/dev/errors`, `/dev/webhooks`, `/dev/queues` e `/dev/overview`, rode no Console `document.documentElement.scrollWidth <= innerWidth`. Esperado: `true` em todas; as tabelas rolam dentro do próprio contêiner. Abra "Banir IP" em 375 px e em 1280 px: o dialog fica centralizado. Só com o teclado, revogue um ban na aba IPs: o foco fica na seção "Bans ativos" (não no `body`: `document.activeElement` no Console). Registre junto dos números do Passo 2. O happy-dom não mede layout; por isso a verificação é no navegador.
- [ ] **Passo 3 (Pedro):** deploy do front na Vercel. Pré-condição: E3a no ar (Tarefa 3.8).
- [ ] **Passo 4:** conferir A3.10: com sessão DEV, `https://<domínio do front>/dev/logs` responde 200 e mostra as abas. Conferir A3.8 em `/dev/queues` e o KPI novo em `/dev/webhooks`.
- [ ] **Rollback:** redeploy do build anterior na Vercel (Instant Rollback). O backend da E3a continua compatível com o front antigo.

### Tarefa 3.16: E3c, contração do backend (remover `/api/dev/security` e `/api/dev/incidents`) (Spec D10, A3.9)

> Só depois da Tarefa 3.15 no ar: nenhum front publicado pode chamar essas rotas.

**Arquivos:** modificar `BackEnd/src/modules/dev/dev.routes.ts`; testes que chamem as rotas removidas.

- [ ] **Passo 1:** `grep -rn "dev/security\|dev/incidents" frontEnd/src BackEnd/src`. Esperado: só as duas rotas em `dev.routes.ts` e, se houver, testes do backend que as chamam.
- [ ] **Passo 2:** em `dev.routes.ts`, apague o handler `app.get('/security', ...)` (orig. `:794-817`) e o `app.get('/incidents', ...)` (o da Tarefa 2.8, Passo 3d). Mantenha `getTrustedIps` e `excludeTrustedIps`: `/dashboard` e `/performance` usam os dois (`dev.routes.ts:78,86,129,143,152`). Remova os imports que ficarem sem uso (o `tsc` e o eslint apontam), inclusive `DIAGNOSES` se só o `/incidents` o usava.
- [ ] **Passo 3:** se algum teste chamava as rotas removidas, troque-o por uma asserção de 404:
```ts
it('rotas antigas foram removidas (E3c)', async () => {
  expect((await inject('GET', '/api/dev/security', d())).status).toBe(404);
  expect((await inject('GET', '/api/dev/incidents', d())).status).toBe(404);
});
```
  Acrescente esse caso a `BackEnd/src/modules/dev/__tests__/dev-painel.integration.test.ts` de qualquer forma.
- [ ] **Passo 4:** `cd BackEnd && npm run build && npm test` e o arquivo de integração `dev-painel.integration.test.ts`. Esperado: PASS.
- [ ] **Checkpoint:** `Delete: Rotas antigas de seguranca e incidentes do painel DEV`.
- [ ] **Passo 5 (Pedro):** deploy dos serviços Backend e Workers no Railway. Conferir A3.9: `GET /api/dev/security` e `GET /api/dev/incidents` dão 404 em produção e `grep -rn "dev/security\|dev/incidents" frontEnd/src` não acha nada.
- [ ] **Rollback:** revert do commit da E3c e redeploy. Sem mudança de banco.

---

## Etapa E4 — Limpeza do R2 e DROP das tabelas de bug report

Pré-condição: E1 em produção há pelo menos um deploy (nenhum código grava em `bug_reports`). Ordem (Spec §12, E4): script em dry-run → `--executar` até 0 falhas → conferir `kit.jpeg` → migração DROP → deploy.

### Tarefa 4.1: script `apagar-anexos.ts` (Spec E4.1)

**Arquivos:**
- Criar `BackEnd/src/scripts/bug-reports/apagar-anexos.ts`
- Modificar `BackEnd/package.json` (dois scripts)
- Teste: criar `BackEnd/src/scripts/bug-reports/__tests__/apagar-anexos.test.ts`

- [ ] **Passo 1: teste que falha**
```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ queryRaw: vi.fn(), send: vi.fn(), disconnect: vi.fn() }));
vi.mock('../../../config/database.js', () => ({ dbPrimary: () => ({ $queryRaw: mocks.queryRaw }), disconnectDatabase: mocks.disconnect }));
vi.mock('../../../config/r2.js', () => ({ r2Client: { send: mocks.send } }));
vi.mock('../../../config/env.js', () => ({ env: { R2_BUCKET: 'bucket-teste' } }));

import { apagarChaves, chaveElegivel, classificar, main } from '../apagar-anexos.js';

const linha = (id: string, bug_report_id: string, key: string, size_bytes = 10) => ({ id, bug_report_id, key, size_bytes });

beforeEach(() => {
  mocks.queryRaw.mockReset();
  mocks.send.mockReset().mockResolvedValue({});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('chaveElegivel', () => {
  it('aceita só bug-reports/<id>/<arquivo>', () => {
    expect(chaveElegivel({ bug_report_id: 'b1', key: 'bug-reports/b1/a.webp' })).toBe(true);
    expect(chaveElegivel({ bug_report_id: 'b1', key: 'bug-reports/kit.jpeg' })).toBe(false);
    expect(chaveElegivel({ bug_report_id: 'b1', key: 'bug-reports/b2/a.webp' })).toBe(false);
    expect(chaveElegivel({ bug_report_id: 'b1', key: 'bug-reports/b1/../kit.jpeg' })).toBe(false);
    expect(chaveElegivel({ bug_report_id: 'b1', key: 'bug-reports/b1//a.webp' })).toBe(false);
    expect(chaveElegivel({ bug_report_id: 'b1', key: 'bug-reports/b1/' })).toBe(false);
    expect(chaveElegivel({ bug_report_id: '', key: 'bug-reports//a.webp' })).toBe(false);
  });
});

describe('classificar', () => {
  it('elegíveis + ignoradas = total, com bytes só das elegíveis', () => {
    const c = classificar([linha('1', 'b1', 'bug-reports/b1/a.webp', 100), linha('2', 'b1', 'bug-reports/kit.jpeg', 7)]);
    expect(c.total).toBe(2);
    expect(c.elegiveis.map((l) => l.id)).toEqual(['1']);
    expect(c.ignoradas.map((l) => l.id)).toEqual(['2']);
    expect(c.bytesElegiveis).toBe(100);
  });
});

describe('apagarChaves', () => {
  it('NoSuchKey conta como sucesso; outro erro conta como falha', async () => {
    mocks.send
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NoSuchKey' }))
      .mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'AccessDenied', $metadata: { httpStatusCode: 403 } }));
    const r = await apagarChaves({ send: mocks.send }, 'b', ['k1', 'k2', 'k3']);
    expect(r.apagadas).toBe(2);
    expect(r.falhas).toEqual([{ key: 'k3', erro: 'AccessDenied (403)' }]);
  });
  it('no máximo 10 exclusões ao mesmo tempo', async () => {
    let emVoo = 0; let maximo = 0;
    mocks.send.mockImplementation(async () => { emVoo++; maximo = Math.max(maximo, emVoo); await Promise.resolve(); emVoo--; return {}; });
    await apagarChaves({ send: mocks.send }, 'b', Array.from({ length: 25 }, (_, i) => `k${i}`));
    expect(mocks.send).toHaveBeenCalledTimes(25);
    expect(maximo).toBeLessThanOrEqual(10);
  });
});

describe('main', () => {
  const linhas = [linha('1', 'b1', 'bug-reports/b1/a.webp'), linha('2', 'b1', 'bug-reports/kit.jpeg')];
  it('dry-run (padrão) não apaga nada', async () => {
    mocks.queryRaw.mockResolvedValue(linhas);
    expect(await main([])).toBe(0);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it('--executar apaga só as elegíveis, nunca kit.jpeg', async () => {
    mocks.queryRaw.mockResolvedValue(linhas);
    expect(await main(['--executar'])).toBe(0);
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.send.mock.calls[0][0].input).toEqual({ Bucket: 'bucket-teste', Key: 'bug-reports/b1/a.webp' });
  });
  it('--executar com falha sai com 1', async () => {
    mocks.queryRaw.mockResolvedValue(linhas);
    mocks.send.mockRejectedValue(Object.assign(new Error('x'), { name: 'InternalError' }));
    expect(await main(['--executar'])).toBe(1);
  });
});
```
- [ ] **Passo 2:** `cd BackEnd && npx vitest run src/scripts/bug-reports/__tests__/apagar-anexos.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: implementação** (`apagar-anexos.ts`)
```ts
// BackEnd/src/scripts/bug-reports/apagar-anexos.ts
//
// Spec Revisão do Painel DEV, E4.1. Apaga do R2 SÓ as chaves listadas em bug_report_attachments.
// Nunca lista nem apaga por prefixo: `bug-reports/kit.jpeg` (fora da tabela) é usado em
// BackEnd/.email-campaigns/send-cooperforte.ts e precisa continuar no bucket.
// Padrão: dry-run. `--listar` imprime as chaves elegíveis. `--executar` apaga.
// Nunca imprime URL, credencial nem conteúdo. Script de uso único: sai do repositório junto com o DROP (Tarefa 4.3).
//
//   npm run bug-reports:apagar-anexos [-- --listar | -- --executar]
import { DeleteObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { dbPrimary, disconnectDatabase } from '../../config/database.js';
import { env } from '../../config/env.js';
import { r2Client } from '../../config/r2.js';

export type LinhaAnexo = { id: string; bug_report_id: string; key: string; size_bytes: number };
export type Classificacao = { total: number; elegiveis: LinhaAnexo[]; ignoradas: LinhaAnexo[]; bytesElegiveis: number };
type ClienteR2 = { send: S3Client['send'] };

const LOTE = 10;

/** Elegível só se for exatamente bug-reports/<bug_report_id>/<arquivo>, sem `..`, `.` ou segmento vazio. */
export function chaveElegivel(linha: Pick<LinhaAnexo, 'bug_report_id' | 'key'>): boolean {
  const id = linha.bug_report_id;
  if (!id || id.includes('/')) return false;
  const prefixo = `bug-reports/${id}/`;
  if (!linha.key.startsWith(prefixo) || linha.key.length === prefixo.length) return false;
  return linha.key.split('/').every((s) => s.length > 0 && s !== '.' && s !== '..');
}

export function classificar(linhas: LinhaAnexo[]): Classificacao {
  const elegiveis = linhas.filter((l) => chaveElegivel(l));
  const ignoradas = linhas.filter((l) => !chaveElegivel(l));
  return { total: linhas.length, elegiveis, ignoradas, bytesElegiveis: elegiveis.reduce((s, l) => s + Number(l.size_bytes), 0) };
}

function descreverErro(e: unknown): { texto: string; naoEncontrado: boolean } {
  if (typeof e !== 'object' || e === null) return { texto: String(e), naoEncontrado: false };
  const nome = 'name' in e && typeof e.name === 'string' ? e.name : 'Erro';
  const meta = '$metadata' in e && typeof e.$metadata === 'object' && e.$metadata !== null ? e.$metadata : null;
  const status = meta && 'httpStatusCode' in meta && typeof meta.httpStatusCode === 'number' ? meta.httpStatusCode : null;
  return {
    texto: status === null ? nome : `${nome} (${status})`,
    naoEncontrado: nome === 'NoSuchKey' || nome === 'NotFound' || status === 404,
  };
}

/** Apaga as chaves em lotes de 10 concorrentes. Chave inexistente conta como apagada (idempotente). */
export async function apagarChaves(cliente: ClienteR2, bucket: string, chaves: string[]) {
  let apagadas = 0;
  const falhas: Array<{ key: string; erro: string }> = [];
  for (let i = 0; i < chaves.length; i += LOTE) {
    const lote = chaves.slice(i, i + LOTE);
    const resultados = await Promise.allSettled(lote.map((Key) => cliente.send(new DeleteObjectCommand({ Bucket: bucket, Key }))));
    resultados.forEach((r, j) => {
      if (r.status === 'fulfilled') { apagadas++; return; }
      const erro = descreverErro(r.reason);
      if (erro.naoEncontrado) apagadas++;
      else falhas.push({ key: lote[j], erro: erro.texto });
    });
  }
  return { apagadas, falhas };
}

export async function main(args: string[]): Promise<number> {
  const executar = args.includes('--executar');
  const listar = args.includes('--listar');
  const linhas = await dbPrimary().$queryRaw<LinhaAnexo[]>`
    SELECT id, bug_report_id, key, size_bytes FROM bug_report_attachments ORDER BY id`;
  const c = classificar(linhas);

  console.log(`[apagar-anexos] linhas: ${c.total}; elegíveis: ${c.elegiveis.length}; ignoradas: ${c.ignoradas.length}; bytes elegíveis: ${c.bytesElegiveis}`);
  for (const l of c.ignoradas) console.log(`[apagar-anexos] ignorada (fora do padrão): id=${l.id} key=${l.key}`);
  if (listar) for (const l of c.elegiveis) console.log(`[apagar-anexos] elegível: ${l.key}`);

  if (!executar) {
    console.log('[apagar-anexos] dry-run: nada foi apagado. Use --executar para apagar.');
    return 0;
  }
  const r = await apagarChaves(r2Client, env.R2_BUCKET, c.elegiveis.map((l) => l.key));
  console.log(`[apagar-anexos] apagadas (inclui já inexistentes): ${r.apagadas}; falhas: ${r.falhas.length}`);
  for (const f of r.falhas) console.error(`[apagar-anexos] falha: key=${f.key} erro=${f.erro}`);
  return r.falhas.length > 0 ? 1 : 0;
}

// Só executa como CLI quando este é o arquivo executado (o pacote é CommonJS, sem import.meta),
// como em src/scripts/uploads/auditar-tipos-bucket.ts.
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  main(process.argv.slice(2))
    .then((codigo) => { process.exitCode = codigo; })
    .catch((erro: unknown) => {
      console.error(`[apagar-anexos] falha: ${erro instanceof Error ? erro.message : String(erro)}`);
      process.exitCode = 1;
    })
    .finally(() => disconnectDatabase());
}
```
  Se o `tsc` recusar `r2Client` como `ClienteR2` por causa das sobrecargas de `send`, faça como em `auditar-tipos-bucket.ts` (procure como ele tipa o cliente) em vez de usar `as`.
- [ ] **Passo 4:** em `BackEnd/package.json`, ao lado dos scripts `db:*`:
```json
"bug-reports:apagar-anexos": "node scripts/assert-local-database.mjs && tsx src/scripts/bug-reports/apagar-anexos.ts",
"bug-reports:apagar-anexos:production": "node scripts/assert-production-database.mjs && tsx src/scripts/bug-reports/apagar-anexos.ts",
```
- [ ] **Passo 5:** rode o teste, depois `npm run build && npm test`. Esperado: PASS.
- [ ] **Passo 6 (local):** com o banco local (`npm run local:up`), `npm run bug-reports:apagar-anexos` mostra os totais e não apaga nada.
- [ ] **Checkpoint:** `Feat: Script para apagar anexos de bug report do R2 por chave`.

### Tarefa 4.1b: conferência no R2 antes de apagar (Spec E4.1, A4.2; correção da revisão da E4)

`DeleteObject` de chave inexistente responde 204 no R2 e no S3. Com bucket ou endpoint errados, a 4.2 daria "0 falhas" sem apagar nada, e a M4.1 apagaria o inventário (D1). Um `HeadObject` por chave, só de leitura, separa o que existe do que já não existe.

**Arquivos:** modificar `BackEnd/src/scripts/bug-reports/apagar-anexos.ts` e `BackEnd/src/scripts/bug-reports/__tests__/apagar-anexos.test.ts`.

- [ ] **Passo 1: testes que falham** (`apagar-anexos.test.ts`)
  - Acrescente `import { DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';`. O mock de env passa a ser `({ env: { R2_BUCKET: 'bucket-teste', R2_ENDPOINT: 'https://conta.r2.example/caminho' } })`, e o import do script inclui `inventariar`.
  - Novo `describe`:
```ts
describe('inventariar', () => {
  it('separa existentes, inexistentes (404) e falhas, sem apagar', async () => {
    mocks.send
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NotFound', $metadata: { httpStatusCode: 404 } }))
      .mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'Forbidden', $metadata: { httpStatusCode: 403 } }));
    const r = await inventariar({ send: mocks.send }, 'b', ['k1', 'k2', 'k3']);
    expect(r).toEqual({ existem: ['k1'], inexistentes: ['k2'], falhas: [{ key: 'k3', erro: 'Forbidden (403)' }] });
    expect(mocks.send.mock.calls.every(([cmd]) => cmd instanceof HeadObjectCommand)).toBe(true);
  });
});
```
  - No `describe('main')`, troque o teste `'--executar apaga só as elegíveis, nunca kit.jpeg'` por estes:
```ts
  it('--executar confere e apaga só as elegíveis que existem, nunca kit.jpeg', async () => {
    mocks.queryRaw.mockResolvedValue(linhas);
    expect(await main(['--executar'])).toBe(0);
    expect(mocks.send).toHaveBeenCalledTimes(2);
    expect(mocks.send.mock.calls[0][0]).toBeInstanceOf(HeadObjectCommand);
    expect(mocks.send.mock.calls[1][0]).toBeInstanceOf(DeleteObjectCommand);
    expect(mocks.send.mock.calls[1][0].input).toEqual({ Bucket: 'bucket-teste', Key: 'bug-reports/b1/a.webp' });
  });
  it('--conferir só consulta e mostra o destino sem URL completa', async () => {
    mocks.queryRaw.mockResolvedValue(linhas);
    expect(await main(['--conferir'])).toBe(0);
    expect(mocks.send.mock.calls.every(([cmd]) => cmd instanceof HeadObjectCommand)).toBe(true);
    const saida = vi.mocked(console.log).mock.calls.flat().join('\n');
    expect(saida).toContain('bucket=bucket-teste endpoint=conta.r2.example');
    expect(saida).not.toContain('https://');
    expect(saida).toContain('existem 1');
  });
  it('--executar com chave já inexistente não chama Delete', async () => {
    mocks.queryRaw.mockResolvedValue(linhas);
    mocks.send.mockRejectedValue(Object.assign(new Error('x'), { name: 'NotFound', $metadata: { httpStatusCode: 404 } }));
    expect(await main(['--executar'])).toBe(0);
    expect(mocks.send.mock.calls.some(([cmd]) => cmd instanceof DeleteObjectCommand)).toBe(false);
  });
  it('--executar com falha de consulta não apaga nada e sai com 1', async () => {
    mocks.queryRaw.mockResolvedValue(linhas);
    mocks.send.mockRejectedValue(Object.assign(new Error('x'), { name: 'AccessDenied', $metadata: { httpStatusCode: 403 } }));
    expect(await main(['--executar'])).toBe(1);
    expect(mocks.send.mock.calls.some(([cmd]) => cmd instanceof DeleteObjectCommand)).toBe(false);
  });
  it('--executar com falha na exclusão sai com 1', async () => {
    mocks.queryRaw.mockResolvedValue(linhas);
    mocks.send.mockResolvedValueOnce({}).mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'InternalError' }));
    expect(await main(['--executar'])).toBe(1);
  });
```
  Os demais testes continuam: `chaveElegivel`, `classificar`, `apagarChaves` e o dry-run sem chamadas ao R2.
- [ ] **Passo 2:** `cd BackEnd && npx vitest run src/scripts/bug-reports/__tests__/apagar-anexos.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: implementação** (`apagar-anexos.ts`)
  - No cabeçalho, troque a linha `// Padrão: dry-run. \`--listar\` imprime as chaves elegíveis. \`--executar\` apaga.` por:
    `// Padrão: dry-run, sem rede. \`--listar\` imprime as elegíveis. \`--conferir\` (só leitura) faz HeadObject por chave: DeleteObject`
    `// de chave inexistente responde 204, e só a consulta distingue bucket errado de chave já apagada. \`--executar\` confere e apaga só as que existem.`
  - Na linha de uso: `//   npm run bug-reports:apagar-anexos [-- --listar] [-- --conferir | -- --executar]`.
  - Import: `import { DeleteObjectCommand, HeadObjectCommand, type S3Client } from '@aws-sdk/client-s3';`.
  - Substitua o bloco de `apagarChaves` (do comentário `/** Apaga as chaves em lotes de 10 concorrentes. ...` até o fim da função) por:
```ts
type Falha = { key: string; erro: string };

/** Executa `acao` por chave em lotes de 10 concorrentes e devolve o resultado de cada chave, na ordem. */
async function emLotes<T>(chaves: string[], acao: (key: string) => Promise<T>) {
  const resultados: Array<{ key: string; r: PromiseSettledResult<T> }> = [];
  for (let i = 0; i < chaves.length; i += LOTE) {
    const lote = chaves.slice(i, i + LOTE);
    const r = await Promise.allSettled(lote.map(acao));
    r.forEach((x, j) => resultados.push({ key: lote[j], r: x }));
  }
  return resultados;
}

/** Só leitura: HeadObject por chave separa o que existe do que já não existe (DeleteObject responde 204 nos dois casos). */
export async function inventariar(cliente: ClienteR2, bucket: string, chaves: string[]) {
  const existem: string[] = [];
  const inexistentes: string[] = [];
  const falhas: Falha[] = [];
  for (const { key, r } of await emLotes(chaves, (Key) => cliente.send(new HeadObjectCommand({ Bucket: bucket, Key })))) {
    if (r.status === 'fulfilled') { existem.push(key); continue; }
    const erro = descreverErro(r.reason);
    if (erro.naoEncontrado) inexistentes.push(key);
    else falhas.push({ key, erro: erro.texto });
  }
  return { existem, inexistentes, falhas };
}

/** Apaga as chaves em lotes de 10 concorrentes. Chave que sumiu entre a conferência e a exclusão conta como apagada. */
export async function apagarChaves(cliente: ClienteR2, bucket: string, chaves: string[]) {
  let apagadas = 0;
  const falhas: Falha[] = [];
  for (const { key, r } of await emLotes(chaves, (Key) => cliente.send(new DeleteObjectCommand({ Bucket: bucket, Key })))) {
    if (r.status === 'fulfilled') { apagadas++; continue; }
    const erro = descreverErro(r.reason);
    if (erro.naoEncontrado) apagadas++;
    else falhas.push({ key, erro: erro.texto });
  }
  return { apagadas, falhas };
}

/** Bucket e só o host do endpoint, para Pedro conferir o destino antes de apagar. */
function destinoR2(bucket: string, endpoint: string | undefined): string {
  let host = '(endpoint padrão do SDK)';
  if (endpoint) {
    try { host = new URL(endpoint).host; } catch { host = '(R2_ENDPOINT inválido)'; }
  }
  return `bucket=${bucket} endpoint=${host}`;
}
```
  - Em `main`, logo depois de `const listar = args.includes('--listar');`, acrescente `const conferir = executar || args.includes('--conferir');`. Substitua do `if (!executar) {` até o `return r.falhas.length > 0 ? 1 : 0;` por:
```ts
  if (!conferir) {
    console.log('[apagar-anexos] dry-run: nada foi apagado. Use --conferir para consultar o R2 ou --executar para apagar.');
    return 0;
  }
  console.log(`[apagar-anexos] destino: ${destinoR2(env.R2_BUCKET, env.R2_ENDPOINT)}`);
  const inv = await inventariar(r2Client, env.R2_BUCKET, c.elegiveis.map((l) => l.key));
  console.log(`[apagar-anexos] no bucket: existem ${inv.existem.length}; já inexistentes ${inv.inexistentes.length}; falhas de consulta ${inv.falhas.length}`);
  for (const f of inv.falhas) console.error(`[apagar-anexos] falha ao consultar: key=${f.key} erro=${f.erro}`);
  if (!executar) {
    console.log('[apagar-anexos] conferência: nada foi apagado. Use --executar para apagar.');
    return inv.falhas.length > 0 ? 1 : 0;
  }
  if (inv.falhas.length > 0) {
    console.error('[apagar-anexos] consulta com falha: nada foi apagado.');
    return 1;
  }
  const r = await apagarChaves(r2Client, env.R2_BUCKET, inv.existem);
  console.log(`[apagar-anexos] apagadas: ${r.apagadas} de ${inv.existem.length} existentes; falhas: ${r.falhas.length}`);
  for (const f of r.falhas) console.error(`[apagar-anexos] falha: key=${f.key} erro=${f.erro}`);
  return r.falhas.length > 0 ? 1 : 0;
```
- [ ] **Passo 4:** rode o teste. Esperado: PASS. Depois, `npm run build && npm test`; lint pela Regra 5.
- [ ] **Passo 5 (opcional, local, quando o Docker voltar):** o Passo 6 da 4.1 (`npm run bug-reports:apagar-anexos`, sem flags, sem rede). Não bloqueia a 4.2: o dry-run de produção do Passo 2 da 4.2 é só leitura e passa pela mesma consulta SQL.
- [ ] **Checkpoint:** `Fix: Script de anexos confere no R2 o que existe antes de apagar`.

### Tarefa 4.2: limpeza do R2 em produção (Spec A4.1 a A4.3)

> **Cada comando desta tarefa exige confirmação explícita de Pedro.** Use a forma da Regra 8. O `.env.main` precisa ter as credenciais R2 de produção (`R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`).

- [ ] **Passo 1:** o script roda da máquina de Pedro, em `BackEnd/`, a partir do código da Tarefa 4.1; não precisa de deploy.
- [ ] **Passo 2 (dry-run e conferência, só leitura):** `npm run bug-reports:apagar-anexos:production -- --listar --conferir`. Conferir: (a) A4.1: elegíveis + ignoradas = linhas; (b) a linha `destino:` mostra o bucket de produção (`contapassos`) e o host do endpoint R2 de produção; (c) `existem` > 0 e 0 falhas de consulta. Se `existem` for 0 com elegíveis > 0, **pare**: bucket ou endpoint errados, ou os objetos já não existem, e Pedro decide; (d) toda chave elegível tem a forma `bug-reports/<id>/<arquivo>`, e nenhuma é imagem de campanha (elas ficam na raiz de `bug-reports/`, como `kit.jpeg`). Revisar a lista de ignoradas com Pedro: nenhuma é apagada. Anote o valor de `existem`.
- [ ] **Passo 3 (execução):** `npm run bug-reports:apagar-anexos:production -- --executar`. Esperado: o mesmo `destino:` do Passo 2, "apagadas: N de N existentes" com N igual ao `existem` do Passo 2, `falhas: 0` e código de saída 0. Com falha, repetir o mesmo comando (ele confere de novo e só apaga o que ainda existe) até 0. Falha persistente: parar e reportar o `erro` (nome e status) a Pedro.
- [ ] **Passo 4:** `npm run bug-reports:apagar-anexos:production -- --conferir` (só leitura). Esperado: `existem 0` e 0 falhas de consulta (A4.2).
- [ ] **Passo 5 (A4.3):** `curl -s -o /dev/null -w "%{http_code}\n" "<R2_PUBLIC_BASE_URL>/bug-reports/kit.jpeg"`. Esperado: `200`. Se não for 200, **pare**: não avance para a Tarefa 4.3 e avise Pedro.
- [ ] **Rollback:** não há. Objetos apagados do R2 não voltam (D1: sem exportação, decisão de Pedro). A guarda é o dry-run e o padrão exato de chave.

### Tarefa 4.3: migração DROP, schema e arquivo de rollback (Spec E4.2, E4.3, A4.4, A4.5)

> **Pré-condições:** Tarefa 4.2 concluída com 0 falhas e `kit.jpeg` respondendo 200, e **confirmação explícita de Pedro para criar esta migração** (destrutiva e irreversível).

**Arquivos:**
- Criar `BackEnd/prisma/migrations/20261221100000_remover_bug_reports/migration.sql`
- Modificar `BackEnd/prisma/schema.prisma`: apagar `enum BugReportStatus` (~:2044), `model BugReport` (~:2051), `model BugReportAttachment` (~:2079) e as duas relações de `Usuario` (`:65-66`: `bugReports` e `bugReportsResolvidos`)
- Modificar `BackEnd/prisma/rollback/20261114121000_rls_deny_by_default.down.sql` (linhas 11-14)
- Apagar `BackEnd/src/scripts/bug-reports/` (script de uso único; sem as tabelas ele não tem o que ler) e os dois scripts `bug-reports:*` do `package.json`. É o que torna o A4.5 verdadeiro: o script contém `bug_report` no SQL.

- [ ] **Passo 1: `migration.sql`**
```sql
-- Spec Revisão do Painel DEV, E4 (M4.1). DESTRUTIVA E IRREVERSÍVEL.
-- Só depois de `bug-reports:apagar-anexos:production -- --executar` com 0 falhas (Tarefa 4.2).
-- Sem exportação (D1, decisão de Pedro).
BEGIN;
-- O DROP de bug_reports remove as FKs para usuarios e pede AccessExclusiveLock nela, que está no caminho de
-- login e de toda requisição autenticada. Enquanto espera, quem chega depois em usuarios espera atrás dele.
-- 2 s limitam esse travamento; se faltar o lock, a transação desfaz tudo e o deploy pode ser repetido.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '60s';
DROP TABLE "bug_report_attachments";
DROP TABLE "bug_reports";
DROP TYPE "BugReportStatus";
COMMIT;
```
- [ ] **Passo 2:** edite o `schema.prisma` como listado acima (incluindo os comentários `///` da Tarefa 1.2). `cd BackEnd && npx prisma validate && npx prisma generate && npm run build`. Esperado: PASS. Não rode `prisma migrate dev` (Tarefa 2.5, Passo 4).
- [ ] **Passo 3: rollback RLS.** Nas linhas 11-14 do `.down.sql`, troque por:
```sql
DROP POLICY IF EXISTS contapassos_app_acesso ON "bug_report_attachments";
ALTER TABLE IF EXISTS "bug_report_attachments" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS contapassos_app_acesso ON "bug_reports";
ALTER TABLE IF EXISTS "bug_reports" DISABLE ROW LEVEL SECURITY;
```
- [ ] **Passo 4: validar no Docker de testes** (banco descartável):
```bash
cd BackEnd
npm run test:docker:up && npm run test:docker:migrate
docker compose -f ../docker-compose.yml -p contapassos-test --profile test exec -T postgres-test \
  psql -U postgres -d contapassos_test -v ON_ERROR_STOP=1 -f - < prisma/rollback/20261114121000_rls_deny_by_default.down.sql
npm run test:docker:down
```
  Esperado: a migração aplica, e o `.down.sql` termina sem erro com as tabelas já removidas (o PostgreSQL só emite NOTICE "relation does not exist, skipping"). Se o `DROP POLICY IF EXISTS ... ON` falhar por tabela inexistente, apague as 4 linhas e acrescente no topo do arquivo: `-- bug_reports e bug_report_attachments foram removidas na migração 20261221100000_remover_bug_reports (Spec Revisão do Painel DEV, E4).` Rode o passo de novo.
- [ ] **Passo 5:** apague `BackEnd/src/scripts/bug-reports/`, os scripts `bug-reports:apagar-anexos` e `bug-reports:apagar-anexos:production` do `package.json` e a linha `!BackEnd/src/scripts/bug-reports/` do `.gitignore` (Tarefa 1.1b). Depois, A4.5: `git grep -n -i "bug_report\|BugReport" -- BackEnd/src BackEnd/prisma/schema.prisma`. Esperado: nenhum resultado.
- [ ] **Passo 6:** `npm run build && npm test` e a suíte de integração completa. Esperado: PASS.
- [ ] **Checkpoint:** `Delete: Tabelas de bug report (migracao destrutiva apos limpeza do R2)`. Pedro commita a migração, o schema, o `.down.sql` e a remoção do script juntos (Spec §12, E4, item 4).
- [ ] **Passo 7 (Pedro, com confirmação, em horário de pouco tráfego):** `time npm run db:deploy:production` (forma da Regra 8, com `time` na frente). Conferir A4.4: a migração aplica e `verify-privileges --expect=schema` passa.
  - Se falhar por lock, siga `docs/operations/database-roles-runbook.md`, seção "Nova tentativa quando M2 (ou outra migration com lock) estoura `lock_timeout`", com estas trocas:
    - critério (b): `SELECT to_regclass('public.bug_reports'), to_regclass('public.bug_report_attachments');` devolve as duas tabelas, ou seja, sem efeito parcial;
    - item 3: `npm run db:resolve-rolled-back:production -- 20261221100000_remover_bug_reports`;
    - em seguida, nova confirmação de Pedro e `db:deploy:production` de novo.
  - Três falhas seguidas por lock, ou qualquer falha fora dos critérios: aborte a janela e investigue a transação longa (`pg_stat_activity`). Nada foi alterado.
- [ ] **Passo 8 (Pedro):** deploy dos serviços Backend e Workers no Railway (o Prisma Client novo não conhece as tabelas removidas).
- [ ] **Rollback:** não há para os dados (irreversível por decisão). Se o deploy do código falhar, o código anterior a esta tarefa não usa as tabelas desde a E1, então reverter só o código é seguro; não tente recriar as tabelas.

---

## Etapa E5 — Remoção do Asaas (Spec E5, D15)

Começa só com a E4 concluída (M4.1 aplicada). Ordem: V7/V8 → código e schema (commit 1, deploy) → migração (commit 2, `db:deploy:production`). Nunca no mesmo commit: o código anterior lê `gateway_id`.

### Tarefa 5.0: verificações V7 e V8 (Pedro, produção, só leitura)

- [ ] **Passo 1 (V7):** com confirmação de Pedro, no banco de produção:
  ```sql
  SELECT count(*) FROM asaas_subcontas;                                    -- 0
  SELECT gateway_source, count(*) FROM pagamentos GROUP BY 1;              -- nenhum ASAAS
  SELECT count(*) FILTER (WHERE gateway_id IS DISTINCT FROM mercadopago_id) AS diferentes, count(*) AS preenchidos FROM pagamentos WHERE gateway_id IS NOT NULL;  -- diferentes = 0
  SELECT source, count(*), count(gateway_payment_id) FROM webhook_jobs GROUP BY 1;  -- só MERCADOPAGO, terceiro campo 0
  SELECT count(*), pg_size_pretty(pg_total_relation_size('pagamentos')) FROM pagamentos;
  ```
- [ ] **Passo 2 (V8):** no Railway, `PAYMENT_GATEWAY` está ausente ou com o valor `mercadopago` em todos os serviços que rodam o BackEnd.
- [x] **Resultado da V7 (Pedro, 15/12/2026):** `asaas_subcontas` 0; `MERCADOPAGO` 17.322 e `MANUAL_IMPORTACAO` 4 (aceitos, mantidos); `gateway_id` em 1 pagamento do Mercado Pago, igual ao `mercadopago_id` (diferentes = 0); `webhook_jobs` 16.147, todos `MERCADOPAGO`, 0 com `gateway_payment_id`; `pagamentos` 17.326 linhas, 107 MB. Sem sinal de Asaas: segue.
- [x] **Resultado da V8 (15/12/2026, Railway CLI, só leitura):** produção: `Conta Passos Backend` e `Conta Passos Workers` com `PAYMENT_GATEWAY=mercadopago`; `WhatsApp Worker` sem a variável. Homologação: `api-homologacao` com `mercadopago`, demais sem a variável. Nenhum serviço com `asaas` e nenhuma variável `ASAAS_*`.
- [ ] **Parada:** qualquer sinal de Asaas (`gateway_source` ASAAS, `gateway_id` diferente do `mercadopago_id`, `asaas_subcontas` > 0, `webhook_jobs` fora do Mercado Pago ou com `gateway_payment_id`) interrompe a E5 e volta para Pedro. A trava da M5.1 confere os mesmos critérios no deploy.

### Tarefa 5.1: remover o Asaas do código e do schema (Spec E5.1, E5.2, A5.2 a A5.4)

**Arquivos:**
- Apagar `BackEnd/src/services/gateway/asaas.gateway.ts`
- Modificar `BackEnd/src/services/gateway/index.ts`, `gateway-persistence.ts`, `BackEnd/src/services/circuit-breaker.service.ts`, `BackEnd/src/workers/webhook.worker.ts`, `BackEnd/src/config/env.ts`, `BackEnd/prisma/schema.prisma`, `BackEnd/scripts/setup-local-env.mjs`, `docs/operations/local-development.md`, `frontEnd/src/app/dev/payments/page.tsx` e os usos de `Pagamento.gatewayId` que o `tsc` apontar
- Testes: `BackEnd/src/config/__tests__/env-zod-defaults.test.ts`, `BackEnd/src/services/gateway/__tests__/gateway-persistence.test.ts`, `BackEnd/src/modules/inscricoes/__tests__/troca-kit-desativada.integration.test.ts`, `BackEnd/src/services/__tests__/refund-erros-de-estado.test.ts` e as fixtures de integração que gravam `gatewayId`

- [ ] **Passo 1: testes que falham.**

  Em `env-zod-defaults.test.ts`, dentro do `describe`:
  ```ts
  it('PAYMENT_GATEWAY=asaas não é mais aceito (E5)', async () => {
    process.env.PAYMENT_GATEWAY = 'asaas';
    await expect(carregarEnv()).rejects.toThrow('Variaveis de ambiente invalidas');
  });
  ```
  Em `gateway-persistence.test.ts`, troque o import por `import { camposGatewayPagamento, criarPagamentoGatewayIdempotente, idConsultaGateway } from '../gateway-persistence.js';` e acrescente:
  ```ts
  describe('idConsultaGateway (E5)', () => {
    it('usa o ID da order na Orders API e o mercadopagoId na Payments API', () => {
      expect(idConsultaGateway({ gatewayApiVersion: 'ORDERS_API', mercadopagoOrderId: 'ORD1', mercadopagoId: 'p1' })).toBe('ORD1');
      expect(idConsultaGateway({ gatewayApiVersion: 'PAYMENTS_API', mercadopagoId: 'p1' })).toBe('p1');
      expect(idConsultaGateway({ gatewayApiVersion: 'PAYMENTS_API', mercadopagoId: null })).toBeNull();
    });
    it('camposGatewayPagamento não escreve a coluna gatewayId', () => {
      expect(camposGatewayPagamento({ gatewayId: 'p1' })).not.toHaveProperty('gatewayId');
    });
  });
  ```
  Em `troca-kit-desativada.integration.test.ts`:
  - acrescente `import { mpGateway } from '../../../services/gateway/index.js';`;
  - no teste "webhook de pagamento aprovado de troca expirada", troque o trecho de `const gatewayId = \`asaas-troca-...\`` até a chamada de `processarJob` por:
  ```ts
    const mercadopagoId = `mp-troca-${randomUUID().slice(0, 8)}`;
    const dataAprovacao = new Date(agora - 20 * 60_000).toISOString();
    const pagamento = await db.pagamento.create({
      data: { trocaKitId: troca.id, valor: 5000, valorLiquido: 5000, metodoPagamento: 'PIX', status: 'EXPIRADO', mercadopagoId },
    });
    const consulta = vi.spyOn(mpGateway, 'consultarPagamento').mockResolvedValue({
      id: mercadopagoId, mercadopagoId, gatewayApiVersion: 'PAYMENTS_API', status: 'approved', statusDetail: 'accredited',
      valorCentavos: 5000, dateApproved: dataAprovacao, externalReference: troca.id,
    });
    const job = await db.webhookJob.create({
      data: {
        source: 'MERCADOPAGO', mercadopagoId, mpStatus: 'approved', dedupeKey: `troca-desativada-${randomUUID()}`,
        payload: { dateApproved: dataAprovacao },
      },
    });
    const antes = await fotografia(c, inscricao.id, troca.id, pagamento.id);

    await expect(processarJob({
      id: job.id, source: job.source, mercadopagoId, mercadopagoOrderId: null,
      gatewayEventType: job.gatewayEventType, mpStatus: job.mpStatus, payload: job.payload, attempts: job.attempts,
    })).rejects.toMatchObject({ code: 'TROCA_MEIA_DESATIVADA' });
    expect(consulta).toHaveBeenCalledWith(mercadopagoId);
    consulta.mockRestore();
  ```
  - no mesmo teste, `toMatchObject({ jobId: job.id, source: 'ASAAS', ...` passa a `source: 'MERCADOPAGO'`;
  - acrescente ao `describe`:
  ```ts
  it('job de origem diferente de MERCADOPAGO é recusado sem consultar o gateway (E5)', async () => {
    const consulta = vi.spyOn(mpGateway, 'consultarPagamento');
    const job = await db.webhookJob.create({ data: { source: 'OUTRO', mpStatus: 'approved', dedupeKey: `origem-${randomUUID()}`, payload: {} } });
    await expect(processarJob({
      id: job.id, source: job.source, mercadopagoId: null, mercadopagoOrderId: null,
      gatewayEventType: job.gatewayEventType, mpStatus: job.mpStatus, payload: job.payload, attempts: job.attempts,
    })).rejects.toThrow('WEBHOOK_SOURCE_NAO_SUPORTADO');
    expect(consulta).not.toHaveBeenCalled();
    consulta.mockRestore();
  });
  ```
  Se a leitura do provedor exigir outros campos, complete pelo tipo `ConsultaResult` (`gateway.port.ts:164`). Não volte a usar a origem ASAAS.

- [ ] **Passo 2:** `cd BackEnd && npx vitest run src/config/__tests__/env-zod-defaults.test.ts src/services/gateway/__tests__/gateway-persistence.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: gateway.**
  - Apague `src/services/gateway/asaas.gateway.ts`.
  - Em `src/services/gateway/index.ts`:
    - comentário `import { mpGateway, asaasGateway } from ...` passa a `import { mpGateway } from ...`;
    - apague `import { asaasGateway } from './asaas.gateway.js';`, `export { asaasGateway } from './asaas.gateway.js';` e o bloco `if (env.PAYMENT_GATEWAY === 'asaas') { console.warn(...) }`;
    - `Para pagamentos históricos, use mpGateway ou asaasGateway diretamente.` passa a `Para pagamentos existentes, use gatewayParaPagamento.`;
    - apague `if (gatewaySource === 'ASAAS') return asaasGateway;`;
    - o comentário `// default: MercadoPago (legado)` passa a `// toda fonte gravada usa o Mercado Pago: MERCADOPAGO e as 4 linhas MANUAL_IMPORTACAO de 06/05/2026 (V7)`.
  - Em `gateway-persistence.ts`:
    - em `camposGatewayPagamento`, apague `gatewayId: null,`;
    - em `criarPagamentoGatewayIdempotente`, apague o bloco `if (data.gatewayId) { ... }`;
    - o comentário `Mercado Pago/Asaas podem devolver` passa a `O Mercado Pago pode devolver`;
    - `idConsultaGateway` fica:
  ```ts
  export function idConsultaGateway(pagamento: {
    gatewayApiVersion?: string | null;
    mercadopagoOrderId?: string | null;
    mercadopagoId?: string | null;
  }) {
    if (pagamento.gatewayApiVersion === 'ORDERS_API') return pagamento.mercadopagoOrderId ?? null;
    return pagamento.mercadopagoId ?? null;
  }
  ```
  - Em `circuit-breaker.service.ts`, apague o bloco `// Instância singleton para chamadas ao Asaas` e `asaasCircuitBreaker`.

- [ ] **Passo 4: worker** (`src/workers/webhook.worker.ts`; localize pelo conteúdo):
  - apague a linha de comentário ` *   - source=ASAAS:       busca pagamento por gatewayId`;
  - no tipo do parâmetro de `processarJob`, apague `gatewayPaymentId: string | null;`;
  - `const externalId = job.mercadopagoOrderId ?? job.mercadopagoId ?? job.gatewayPaymentId ?? job.id;` passa a `const externalId = job.mercadopagoOrderId ?? job.mercadopagoId ?? job.id;`;
  - logo depois do bloco `if (claimed.count === 0) { ... return; }`, insira:
  ```ts
      // Desde a E5 só existe o Mercado Pago (a M5.1 confirmou que não há jobs de outra origem).
      if (job.source !== 'MERCADOPAGO') throw new Error('WEBHOOK_SOURCE_NAO_SUPORTADO');
  ```
  - `if (job.source === 'MERCADOPAGO') {`, o bloco da leitura do provedor, perde a condição; mantenha o corpo;
  - o comentário `// MP: busca por mercadopagoId (unique); Asaas: busca por gatewayId` passa a `// Busca por mercadopagoOrderId (order) ou mercadopagoId (unique)`. Apague o ramo `if (job.source === 'ASAAS') { ... } else`; o `if (job.gatewayEventType === 'order' || job.mercadopagoOrderId)` passa a ser o primeiro ramo;
  - `if (!pagamentoBase) { ... }` passa a `if (!pagamentoBase) throw new Error('WEBHOOK_PAYMENT_IDENTITY_NOT_FOUND');`, e `if (!pagamento) { ... }` passa a `if (!pagamento) throw new Error('WEBHOOK_PAYMENT_NOT_FOUND');`. Os descartes eram só para o Asaas.

- [ ] **Passo 5: schema.** Em `prisma/schema.prisma`:
  - apague `asaasSubconta AsaasSubconta?` (em `Evento`, `:192`), o bloco `// ─── Subcontas Asaas ...` com `model AsaasSubconta`, a linha `gatewayId ... @unique @map("gateway_id")` e o comentário acima dela (`:470-471`), e `gatewayPaymentId ... // preenchido para jobs Asaas` (`:1877`);
  - em `Pagamento`, acima de `gatewaySource`, acrescente `/// Origem do pagamento: "MERCADOPAGO" em todo pagamento criado pelo código; 4 linhas "MANUAL_IMPORTACAO" foram inseridas fora do código em 06/05/2026 e são tratadas como Mercado Pago. Asaas removido na E5.`;
  - em `WebhookJob.source`, o comentário `// "MERCADOPAGO" | "ASAAS"` passa a `// sempre "MERCADOPAGO" desde a E5`;
  - `npx prisma validate && npx prisma generate`. Nunca `prisma migrate dev`.

- [ ] **Passo 6: usos de `Pagamento.gatewayId`.** `npm run build`. O `tsc` aponta os selects e tipos restantes:
  - `payment-attempt.service.ts:28,62,138`, `unpaid-finalization.service.ts:76`, `troca-kit.service.ts:189` e `dev.routes.ts:319`: apague `gatewayId`;
  - não mexa em `params.gatewayId` de `gateway.port.ts`, `mercadopago.gateway.ts`, `mock.gateway.ts` nem em `executeRefundOperation`: é o ID genérico do port;
  - front, `frontEnd/src/app/dev/payments/page.tsx`: apague `gatewayId: string | null;` (`:36`), e `return payment.gatewayId ?? payment.mercadopagoId ?? ...` (`:157`) passa a `return payment.mercadopagoId ?? payment.mercadopagoOrderId ?? payment.id;`.

- [ ] **Passo 7: env e local.**
  - Em `src/config/env.ts`, `PAYMENT_GATEWAY: z.enum(['mercadopago', 'asaas', 'mock'])` passa a `z.enum(['mercadopago', 'mock'])`. Apague os blocos `// Asaas` e `// Asaas Subcontas` (as 11 `ASAAS_*`).
  - `scripts/setup-local-env.mjs:19`: apague `ASAAS_[A-Z_]+|` da regex.
  - `docs/operations/local-development.md:40`: `Resend, R2, Google, API Brasil e Asaas usam` passa a `Resend, R2, Google e API Brasil usam`.

- [ ] **Passo 8: testes que gravavam `gatewayId`.** O ID vem do simulador do Mercado Pago; a coluna existia só para o Asaas. Troque por `mercadopagoId`:
  - `src/modules/tipos-inscricao/__tests__/vinculo.fixtures.ts:186`;
  - `pagamento-tardio-legada.integration.test.ts:89,120`;
  - `ciclo-cota.integration.test.ts:186`;
  - em `src/services/__tests__/refund-erros-de-estado.test.ts`, a propriedade `gatewayId` de `pagamentoBase` e dos `extra` passa a `mercadopagoId` (`:61`: `gatewayId: 'g1', mercadopagoId: null` passa a `mercadopagoId: 'g1'`; `:107`, `:118`, `:129`: `gatewayId:` passa a `mercadopagoId:`). Não mexa em `refund-erros-de-negocio.test.ts:92`, que é o parâmetro do port.

- [ ] **Passo 8b (só na máquina de Pedro): `src/scripts/repair-financial-mirrors.ts`.** O arquivo é ignorado pelo Git (`.gitignore:76`, `BackEnd/src/scripts/*`), mas o `tsc` local o compila (`tsconfig.json`, `include: ["src/**/*"]`). Sem este passo, o `npm run build` local quebra depois do schema novo. Railway e CI não têm o arquivo. Se ele existir: no select (`:145`), `gatewayId: true,` passa a `mercadopagoOrderId: true,`; no relatório (`:206`), `gatewayId: pagamento.mercadopagoId ?? pagamento.gatewayId,` passa a `gatewayId: pagamento.mercadopagoId ?? pagamento.mercadopagoOrderId,`. É só o rótulo de um relatório de auditoria, não reembolso; a única linha com `gateway_id` tinha o mesmo valor do `mercadopago_id`.

- [ ] **Passo 9:**
  - `npm run build && npm test` e a suíte de integração completa (Regra 5). Esperado: PASS.
  - `cd ../frontEnd && npm test && npm run build`, com o lint pela Regra 5.
  - A5.2: `git grep -n -i "asaas" -- BackEnd/src BackEnd/scripts BackEnd/prisma/schema.prisma frontEnd/src docs/operations/local-development.md`. Esperado: nada.
- [ ] **Checkpoint 1 (sem migração):** `Delete: Remove o gateway Asaas do codigo (legado, nunca usado em producao)`.
- [ ] **Deploy (Pedro), com a Tarefa 5.0 já feita:**
  - Railway, Backend e Workers. A Vercel pode ir em qualquer ordem, porque o front antigo tolera `gatewayId` ausente.
  - Conferir que webhooks do Mercado Pago chegam a `DONE` (`SELECT status, count(*) FROM webhook_jobs WHERE created_at > now() - interval '1 hour' GROUP BY 1;`).
- [ ] **Rollback:** revert do código e redeploy. O banco ainda não mudou.

### Tarefa 5.2: migração M5.1 com trava e rollback RLS (Spec E5.3, E5.4, A5.5)

> **Pré-condições:** Tarefa 5.1 em produção e confirmação explícita de Pedro para criar esta migração (destrutiva e irreversível).

**Arquivos:**
- Criar `BackEnd/prisma/migrations/20261222100000_remover_asaas/migration.sql`
- Modificar `BackEnd/prisma/rollback/20261114121000_rls_deny_by_default.down.sql` (linha 10)

- [ ] **Passo 1:** com a migração **ainda não criada**: `cd BackEnd && npm run test:docker:up && npm run test:docker:migrate`. O banco de testes fica no estado anterior à M5.1.
- [ ] **Passo 2: `migration.sql`**
  ```sql
  -- Spec Revisão do Painel DEV, E5 (M5.1). DESTRUTIVA E IRREVERSÍVEL.
  -- Pré-condições: E4 concluída; código da E5 em produção (Backend e Workers); V7 sem sinal de Asaas.
  -- A trava confirma no próprio deploy que o Asaas nunca foi usado em produção (decisão de Pedro, 15/12/2026).
  BEGIN;
  SET LOCAL lock_timeout = '5s';
  SET LOCAL statement_timeout = '60s';

  -- Escrita bloqueada antes de contar: nada entra entre a conferência e o DROP.
  LOCK TABLE "asaas_subcontas", "pagamentos", "webhook_jobs" IN ACCESS EXCLUSIVE MODE;

  DO $$
  DECLARE
    v_subcontas bigint;
    v_pagamentos_fonte bigint;
    v_pagamentos_gateway_id bigint;
    v_jobs bigint;
  BEGIN
    SELECT count(*) INTO v_subcontas FROM "asaas_subcontas";
    -- Só sinais reais de Asaas (Pedro, 15/12/2026, depois da V7). Passam: as 4 linhas MANUAL_IMPORTACAO
    -- (inseridas fora do código em 06/05/2026) e o pagamento do Mercado Pago com gateway_id igual ao mercadopago_id.
    SELECT count(*) INTO v_pagamentos_fonte FROM "pagamentos" WHERE upper(btrim("gateway_source")) = 'ASAAS';
    SELECT count(*) INTO v_pagamentos_gateway_id FROM "pagamentos" WHERE "gateway_id" IS NOT NULL AND "gateway_id" IS DISTINCT FROM "mercadopago_id";
    SELECT count(*) INTO v_jobs FROM "webhook_jobs"
      WHERE "source" IS DISTINCT FROM 'MERCADOPAGO' OR "gateway_payment_id" IS NOT NULL;
    IF v_subcontas + v_pagamentos_fonte + v_pagamentos_gateway_id + v_jobs > 0 THEN
      RAISE EXCEPTION 'M5.1 abortada: ha sinal de Asaas (asaas_subcontas=%, pagamentos com gateway_source ASAAS=%, pagamentos com gateway_id diferente do mercadopago_id=%, webhook_jobs fora do Mercado Pago=%). Nada foi alterado.',
        v_subcontas, v_pagamentos_fonte, v_pagamentos_gateway_id, v_jobs;
    END IF;
  END $$;

  DROP TABLE "asaas_subcontas";
  ALTER TABLE "pagamentos" DROP COLUMN "gateway_id";
  ALTER TABLE "webhook_jobs" DROP COLUMN "gateway_payment_id";

  COMMIT;
  ```
- [ ] **Passo 3: rollback RLS.** No `.down.sql`, `ALTER TABLE "asaas_subcontas" DISABLE ROW LEVEL SECURITY;` passa a `ALTER TABLE IF EXISTS "asaas_subcontas" DISABLE ROW LEVEL SECURITY;`. O `DROP POLICY IF EXISTS` da linha 9 fica.
- [ ] **Passo 4: trava no Docker (A5.5)**, com `PSQL='docker compose -f ../docker-compose.yml -p contapassos-test --profile test exec -T postgres-test psql -U postgres -d contapassos_test -v ON_ERROR_STOP=1'`:
  ```bash
  $PSQL -c "INSERT INTO webhook_jobs (id, source, mp_status, payload, dedupe_key) VALUES ('trava-asaas', 'ASAAS', 'approved', '{}', 'trava-asaas');"
  $PSQL -f - < prisma/migrations/20261222100000_remover_asaas/migration.sql     # esperado: ERROR ... M5.1 abortada ... webhook_jobs fora do Mercado Pago=1
  $PSQL -c "SELECT to_regclass('public.asaas_subcontas');"                      # esperado: asaas_subcontas (nada removido)
  $PSQL -c "DELETE FROM webhook_jobs WHERE id = 'trava-asaas';"
  # Pagamentos: sinal de Asaas aborta; MANUAL_IMPORTACAO e gateway_id igual ao mercadopago_id passam (V7 de 15/12).
  INS="INSERT INTO pagamentos (id, valor, valor_liquido, metodo_pagamento, atualizado_em, gateway_source, mercadopago_id, gateway_id) VALUES"
  $PSQL -c "$INS ('trava-fonte', 100, 100, 'PIX', now(), 'ASAAS', NULL, NULL);"
  $PSQL -f - < prisma/migrations/20261222100000_remover_asaas/migration.sql     # esperado: ERROR ... pagamentos com gateway_source ASAAS=1
  $PSQL -c "DELETE FROM pagamentos WHERE id = 'trava-fonte';"
  $PSQL -c "$INS ('trava-gid', 100, 100, 'PIX', now(), 'MERCADOPAGO', 'mp-trava-1', 'outro-id');"
  $PSQL -f - < prisma/migrations/20261222100000_remover_asaas/migration.sql     # esperado: ERROR ... gateway_id diferente do mercadopago_id=1
  $PSQL -c "DELETE FROM pagamentos WHERE id = 'trava-gid';"
  $PSQL -c "$INS ('ok-manual', 100, 100, 'PIX', now(), 'MANUAL_IMPORTACAO', NULL, NULL), ('ok-gid-igual', 100, 100, 'PIX', now(), 'MERCADOPAGO', 'mp-trava-2', 'mp-trava-2');"
  $PSQL -f - < prisma/migrations/20261222100000_remover_asaas/migration.sql     # esperado: COMMIT
  $PSQL -c "SELECT count(*) FROM pagamentos WHERE id IN ('ok-manual', 'ok-gid-igual');"   # esperado: 2 (a M5.1 aplicou sem barrar)
  $PSQL -c "DELETE FROM pagamentos WHERE id IN ('ok-manual', 'ok-gid-igual');"
  $PSQL -f - < prisma/rollback/20261114121000_rls_deny_by_default.down.sql      # esperado: sem erro
  npm run test:docker:down
  ```
  Se o `.down.sql` falhar por tabela inexistente, siga o procedimento alternativo da Tarefa 4.3, Passo 4.
- [ ] **Passo 5:** suíte de integração completa, agora com a M5.1 aplicada pelo `migrate-test` (Regra 5). Esperado: PASS.
- [ ] **Checkpoint 2:** `Delete: Migracao que remove asaas_subcontas e colunas Asaas, com trava de dados`.

### Tarefa 5.3: deploy da M5.1 (Pedro) (Spec A5.6, E5.5)

- [ ] **Passo 1 (com confirmação, horário de pouco tráfego):** `npm run db:deploy:production` (forma da Regra 8).
  - Em qualquer falha, nada mudou. O Prisma só mostra `25P02`; a mensagem da trava e o `55P03` ficam no log do servidor (revisão da 5.2). Antes do `resolve`, rode as consultas da V7 (só leitura) para classificar:
    - qualquer sinal de Asaas: foi a trava. Registre os números da V7 e pare; a decisão volta para Pedro.
    - tudo zerado: faltou lock (`lock_timeout`). `npm run db:resolve-rolled-back:production -- 20261222100000_remover_asaas` e tente de novo.
  - Pior caso de espera (revisão da 5.2): o `lock_timeout` vale por pedido de lock, e o DROP de `asaas_subcontas` pede também `eventos` (FK). Checkout e webhooks podem esperar até cerca de 15 s e `eventos` até 5 s antes do rollback.
- [ ] **Passo 2 (A5.6):**
  - `verify-privileges --expect=schema` passa;
  - `SELECT to_regclass('public.asaas_subcontas');` dá nulo;
  - `SELECT table_name, column_name FROM information_schema.columns WHERE (table_name, column_name) IN (('pagamentos','gateway_id'), ('webhook_jobs','gateway_payment_id'));` não devolve linhas;
  - o primeiro webhook do Mercado Pago depois do deploy chega a `DONE`.
- [ ] **Passo 3 (E5.5):** remover do Railway, em todos os serviços, `ASAAS_API_KEY`, `ASAAS_ENVIRONMENT`, `ASAAS_WEBHOOK_TOKEN` e `ASAAS_SUBCONTA_{CPFCNPJ,PHONE,CEP,ENDERECO,NUMERO,BAIRRO,NASCIMENTO,INCOME}`. Também do `.env.main` local.
- [ ] **Rollback:** nenhum para dados (irreversível, D15). O código só pode voltar até a versão da Tarefa 5.1; as anteriores leem `gateway_id`.

---

## Resumo de deploy e rollback por etapa

| Etapa | Ordem de deploy (Pedro) | Confirmações de Pedro | Rollback |
|---|---|---|---|
| Fase 0 | — | leitura em produção (V2 a V6) | — |
| E1 | Vercel → Railway (Backend e Workers) → `DEL cp:test_runs` → A1.3 | `DEL cp:test_runs` no Redis de produção | revert do código; sem banco. As tabelas de bug report continuam intactas |
| E2 | V9 → Vercel (front com `label`) → `db:deploy:production` (M2.1) → Railway → `db:seguranca:remover-emails:production` | migração e script de limpeza | código: revert (o código antigo volta a gravar e-mail e a reter 14 dias; ver Tarefa 2.11). M2.1 é aditiva e compatível com o código antigo. A remoção de e-mail é irreversível (D2). Reimplantar a E2 exige rodar de novo `db:seguranca:remover-emails:production` |
| E3a | Railway | — | revert do código. Até a E3b, a tela antiga de Webhooks mostra 24 h, não 30 dias (padrão da E3.3); nenhum campo muda |
| E3b | Vercel | — | Instant Rollback da Vercel; o backend E3a serve os dois fronts |
| E3c | Railway | — | revert do commit da E3c |
| E4 | script `--conferir` (destino e `existem` > 0) → `--executar` → `--conferir` (`existem 0`) → `kit.jpeg` 200 → commit da M4.1 → `db:deploy:production` → Railway | cada comando do script, a criação da migração e o deploy dela | nenhum para dados (R2 e DROP irreversíveis, D1). Código: revert seguro, nada usa as tabelas desde a E1 |
| E5 | V7/V8 → commit 1 (código e schema) → Railway → webhooks `DONE` → commit 2 (M5.1) → `db:deploy:production` em pouco tráfego → remover `ASAAS_*` | V7/V8 em produção, criação da M5.1 e o deploy dela | antes da M5.1: revert do código. Depois: nada para dados; o código só volta até a versão da Tarefa 5.1 |

## Auto-revisão: cobertura da Spec

| Critério | Onde é garantido |
|---|---|
| A1.1, A1.2 | Tarefas 1.2 e 1.3 (greps no fim de cada uma) e 1.8 |
| A1.3 | Tarefa 1.8 (conferência em produção após o deploy) |
| A1.4 | Tarefa 1.1 (`git ls-files -i -c --exclude-from=.vercelignore`) e V2 na Tarefa 0.1; conferência final na 1.8 |
| A1.5 | Tarefas 1.5 (teste do dialog: fechamento por Escape/`close()`, foco devolvido) e 1.7 (checklist manual em 375/768/1280 px, teclado, movimento reduzido); custo medido na 3.15 |
| A1.6 | Tarefa 1.8 |
| A2.1, A2.2, A2.12 | Tarefa 2.1 (teste unitário de `logSecurityEvent`) e 2.11 (conferência em produção) |
| A2.3 | Tarefas 2.1 (`emailHash`), 2.5 (limpeza na M2.1) e 2.10 (limpeza pós-rollout); SQL de conferência na 2.11 |
| A2.4 | Tarefa 2.2 (`esqueci-senha-evento.test.ts`, e-mail existente e inexistente) |
| A2.5 | Tarefa 2.4 (`origem` em `auditIdentity` e chamadores; teste em `identity-flows`) |
| A2.6 | Tarefa 2.3 (MP ausente, MP inválida, rotas Asaas removidas) |
| A2.7 | Tarefa 2.6 (1 linha de auditoria por operação; trigger que falha desfaz o ban) |
| A2.8 | Tarefas 2.6 e 2.7 (`dev-ips.integration.test.ts`: 400/404/409 e ban permanente por padrão) |
| A2.9 | Tarefa 2.8 (avaliações simultâneas, abrir e fechar) |
| A2.10 | Tarefa 2.5 (fecha duplicados e cria o índice parcial) e 2.11 (SQL em produção) |
| A2.11 | Tarefa 2.9 (190 apaga, 189 preserva) |
| A2.13 | Tarefa 2.6b (unitários de `canonicalizarIp` e do middleware; integração no serviço e em `dev-ips`) e V9 na 2.11 |
| A2.14 | Tarefa 2.8b (`alert-engine-parada.test.ts`) |
| A3.1 a A3.5 | Tarefa 3.2 (`dev-logs.integration.test.ts`). O `FORBIDDEN_ACCESS` do A3.5 vem do `devMiddleware` existente (`BackEnd/src/middlewares/auth.middleware.ts:93,144`) |
| A3.6 | Tarefa 3.3 |
| A3.7 | Tarefa 3.5 |
| A3.8 | Tarefas 3.6 (backend, timeout por fila) e 3.14 (`FilasBackground.test.tsx`) |
| A3.9 | Tarefa 3.16 |
| A3.10 | Tarefa 3.15 |
| A3.11 | Tarefa 3.2, Passo 3b (`dev-logs.integration.test.ts`) |
| A3.12 | Tarefa 3.6, Passos 1 e 6 (unitário com mock e `filas-status.integration.test.ts` com Redis real) |
| A3.13 | Tarefas 3.12 a 3.14 (wrapper `relative`, `grid-cols-1`, `m-auto` no dialog) e 3.15, Passo 2b (375 px no navegador) |
| A3.14 | Tarefas 3.11 (close antes de `onConcluido(acao)`) e 3.12, Passo 1b (`SegurancaAba.test.tsx` e `IpsAba.test.tsx`) |
| A4.1 a A4.3 | Tarefas 4.1b (conferência por HeadObject, testes de `inventariar` e `main`) e 4.2 |
| A4.4, A4.5 | Tarefa 4.3 |
| A5.1 | Tarefa 5.0 |
| A5.2 a A5.4 | Tarefa 5.1 (grep, `env-zod-defaults.test.ts`, `troca-kit-desativada.integration.test.ts`) |
| A5.5 | Tarefa 5.2 (trava e `.down.sql` no Docker) |
| A5.6 | Tarefa 5.3 |
| V1 | já verificada (Spec); a 2.8 liga o motor só em `worker.ts`, e a 2.11 confere o log `⚡ AlertEngine` só no serviço Workers |
| V2 a V6 | Tarefa 0.1 (V4 com parada se a projeção passar de 1 GB) |
| Spec 9.1 a 9.5 | Tarefas 1.4 a 1.7 (9.1, 9.4), 3.9 a 3.14 (9.2, 9.3), 3.15 (9.5) |

**Decisões de implementação tomadas neste Plan (dentro das decisões da Spec):**
- `frontEnd/src/app/dev/_components/api-dev.ts` concentra a leitura JSON com cancelamento e a mensagem de erro da API, usada pela Central, por Erros, Webhooks e Filas (reuso real em quatro telas).
- A Central usa dois hooks: `useLogsPaginados` (listas por cursor) e `useRecurso` (GET único com recarga, usado em resumo, incidentes abertos, IPs e detalhe de auditoria). O estado guarda a chave carregada e o "carregando" é derivado, sem `setState` síncrono em Effect.
- Os formulários da aba IPs só recebem o IP e abrem o mesmo `IpAcaoDialog` da aba Segurança, onde ficam motivo, duração (Permanente por padrão) e rótulo: uma só lógica de envio.
- Períodos pré-definidos da Central mandam `desde` e `ate` calculados do mesmo instante, para que "190 dias" não passe do teto do backend por alguns milissegundos.
- O script `apagar-anexos.ts` sai do repositório junto com o DROP (Tarefa 4.3): ele contém `bug_report` no SQL e o A4.5 exige `git grep` vazio em `BackEnd/src`.
- E5: `pagamentos.gateway_id` e `webhook_jobs.gateway_payment_id` saem porque só o Asaas os preenchia (`git show ebdea95`: `gatewayId` só com `PAYMENT_GATEWAY === 'asaas'`). `gateway_source` e `source` ficam. A trava conta com as tabelas bloqueadas, e código e migração vão em commits separados, nessa ordem.
- Erros, Webhooks e Filas mantêm a tipagem atual da resposta sem validação Zod (Regra 7); a Spec não pede validação nelas.

**Fora do escopo / recomendações separadas:**
- O `catch {}` silencioso no `load` da Overview (`frontEnd/src/app/dev/overview/page.tsx:44`) e nas demais telas `/dev` que a Spec não cita (Pagamentos, Cache, Performance).
- Validação Zod das respostas de Erros, Webhooks e Filas.
- `useAutoRefresh` com callback que só incrementa versão (Central, incidentes abertos) não se beneficia da trava de sobreposição; o cancelamento da requisição anterior cobre o caso.
