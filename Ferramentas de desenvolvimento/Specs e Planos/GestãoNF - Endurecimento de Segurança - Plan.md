# GestãoNF - Endurecimento de Segurança - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. O Implementador implementa cada tarefa, e o Revisor revisa conformidade e qualidade numa só passagem por etapa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Goal:** Fechar as oito lacunas de segurança da Spec (rate limit e enumeração na autenticação, TRUST_PROXY, Swagger, cabeçalhos, sessões e senha, recuperação de senha, verificação de e-mail por código e frontend de produção) sem regredir o que já está correto.

**Architecture:** Tudo continua no monólito NestJS/Fastify.
- O limitador fica num único serviço Postgres (`RequestThrottleService`), com todos os números num só arquivo (`common/rate-limits.ts`).
- Os fluxos de conta que enviam e-mail ficam num módulo novo, `account-access/`, que importa `AuthModule` e `EmailsModule`. Os e-mails sem empresa passam pela outbox existente, com payload cifrado.
- O frontend de produção vira um build estático servido por Caddy, com a CSP montada a partir de variáveis de ambiente.

**Tech Stack:** NestJS 12 + Fastify 5, Drizzle + PostgreSQL, zod, jose, node:crypto (scrypt, HMAC, HKDF), Vitest 5, React 19 + Vite 8 + TanStack Query + react-hook-form, Playwright, Caddy 2.

**Spec aprovada (08/12/2026):** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Endurecimento de Segurança - Spec.md` ([[GestãoNF - Endurecimento de Segurança - Spec]])
**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF` (branch `main`)

### Regras do projeto (substituem os padrões da skill)

- **Sem commit.** Agentes não fazem commit; tudo fica no working tree. Cada tarefa termina com um passo de verificação (testes da tarefa + typecheck) no lugar do commit.
- **Nunca** usar `git stash`, `git restore` ou `git reset`.
- **O working tree tem alterações de outras funcionalidades que não podem ser tocadas:** `backend/database/drizzle/0075_nero_nfse_followups.sql`, `meta/0075_snapshot.json`, o `_journal.json` modificado, as alterações já existentes em `backend/database/src/schema.ts`, arquivos de `fiscal/` e `assistant/`, `common/derived-key.ts` e testes `nero-*`.
  - Em `schema.ts`, edite só os trechos indicados nas tarefas.
  - Antes de gerar uma migração, rode `git status --short backend/database` e confirme que a 0075 alheia continua lá, sem alteração.
- **Migrações:** são geradas com o drizzle-kit do projeto: em `backend/database/`, `npx drizzle-kit generate --name <nome>`. Também são validadas com `npm run db:check` na raiz.
  - Este plano numera 0076 a 0079 porque a 0075 está ocupada. (A Spec previa 0075 a 0078.)
  - Se outra migração entrar antes, use o número que o drizzle-kit gerar. Os testes deste plano não dependem do número.
- **Texto de permissão negada:** "Você não tem permissão para realizar essa ação."
- **Pré-requisitos para rodar os testes:** `npm run infra:up` (Postgres e Redis) e `.env` na raiz com `DATABASE_URL`.
  - Um arquivo de teste isolado roda de dentro de `backend/`: `npx vitest run tests/<arquivo>.test.ts`.
  - A suíte inteira roda pela raiz: `npm run backend:test`.

### Decisões de plano (diferem da Spec só na forma)

- O módulo `account-access` é criado já na E3, não na E4. A troca de senha precisa enviar e-mail a partir da E4, e o `AuthModule` não pode importar o `EmailsModule`, porque `EmailsModule` já importa `AuthModule`.
- Os limites por usuário usam a chave `user:<operação>:<userId>`. A Spec escreve `user:<userId>:<operação>`. Muda só a ordem dos termos; continua sendo uma chave por usuário e operação.
- X1 e X2 ficam no fim da E3. Em 09/12/2026 Pedro aprovou a X1 (executar depois da E3.T6) e descartou a X2. E4 e E5 não dependem delas.

---

## Mapa de arquivos (todas as etapas)

### Backend: criar

| Arquivo | Etapa | Responsabilidade (uma frase) |
|---|---|---|
| `backend/src/common/security-headers.ts` | E1 | Hook `onSend` que aplica os cabeçalhos de segurança da API a todas as respostas |
| `backend/src/common/api-docs.ts` | E1 | Registra o Swagger fora de produção e só ali |
| `backend/src/common/rate-limits.ts` | E2 | Único lugar dos números de rate limit (regras nomeadas e limites por usuário) |
| `backend/src/common/throttle.module.ts` | E2 | Módulo Nest que fornece e exporta `RequestThrottleService` |
| `backend/src/account-access/account-access.module.ts` | E3 | Módulo dos fluxos de conta (senha, sessões, recuperação, cadastro); importa Auth, Throttle e, a partir da E4, Emails |
| `backend/src/account-access/account-access.controller.ts` | E3 | Rotas `@Controller('auth')` de troca de senha e sessões; na E4, recuperação; na E5, cadastro |
| `backend/src/account-access/account-access.schemas.ts` | E3 | Schemas zod das rotas do módulo |
| `backend/src/account-access/password-change.service.ts` | E3 | Troca de senha autenticada e "encerrar sessões nos outros dispositivos" |
| `backend/src/common/opaque-token.ts` | E4 | Gera token opaco de 32 bytes e calcula seu sha256 (substitui as cópias em auth e users) |
| `backend/src/account-access/account-emails.ts` | E4 | Assuntos e textos dos e-mails de conta, exatamente como na Spec |
| `backend/src/account-access/password-reset.service.ts` | E4 | Pedido e confirmação de redefinição de senha |
| `backend/src/jobs/account-tokens-cleanup-worker.service.ts` | E4 | Apaga tokens de redefinição e, na E5, pendências de cadastro vencidas ou consumidas |
| `backend/src/common/one-time-code.ts` | E5 | Gera código de 6 dígitos, calcula o HMAC com chave HKDF e compara em tempo constante |
| `backend/src/account-access/signup.service.ts` | E5 | Cadastro em dois passos: pedido, reenvio e confirmação por código |
| `backend/src/auth/password-policy.ts` | X2 (opcional) | Regra de senha (12 a 128 caracteres e fora da lista de senhas comuns) |
| `backend/src/auth/common-passwords.txt` | X2 (opcional) | Lista versionada de senhas comuns com 12 ou mais caracteres |

### Backend: modificar

| Arquivo | Etapas | O que muda |
|---|---|---|
| `backend/src/common/trust-proxy.ts` | E1 | Regra de produção + aviso `trust_proxy_mismatch` |
| `backend/src/main.ts` | E1, E4 | Liga cabeçalhos, aviso de proxy e Swagger por ambiente; na E4, checagem de boot de `AUTH_DEV_LOG_SECRETS` |
| `backend/src/auth/auth.schemas.ts` | E1, E5 | Senha do login com 1 a 128 caracteres; na E5, novos schemas de cadastro |
| `backend/src/common/request-throttle.service.ts` | E2 | `consume`, `reset`, `consumeForUser`; evento `rate_limited` |
| `backend/src/crm/crm.module.ts:28` | E2 | Deixa de declarar `RequestThrottleService` e importa `ThrottleModule` |
| `backend/src/users/users.controller.ts:11,39-48` | E2 | Rotas de convite passam a usar o limitador único |
| `backend/src/users/users.module.ts:8` | E2 | Remove `InvitationThrottleService` e importa `ThrottleModule` |
| `backend/src/users/invitation-throttle.service.ts` | E2 | **Removido** |
| `backend/src/jobs/invitation-expiry-worker.service.ts:15` | E2 | Remove a limpeza de `invitation_request_limits` |
| `backend/src/auth/auth.module.ts` | E2 | Importa `ThrottleModule` |
| `backend/src/auth/auth.service.ts` | E2, E3, E4, E5 | Login com limites e scrypt fictício; `auth_version` em `issueTokens`, `verifyAccess` e `refresh`; `revokeAllAndBump`; na E4, `opaque-token`; na E5, sai `register` |
| `backend/src/auth/auth.controller.ts` | E2, E5 | Limite por IP no login e no cadastro; na E5, a rota de cadastro sai daqui e vai para `account-access` |
| `backend/src/reports/reports.controller.ts`, `backend/src/reports/reports-overview.controller.ts`, `backend/src/reports/reports.module.ts` | E2 | Limite por usuário em PDF e CSV |
| `backend/src/fiscal/nfse.controller.ts`, `backend/src/fiscal/nfse-xml-export.controller.ts`, `backend/src/fiscal/fiscal.module.ts` | E2 | Limite por usuário em prévia, PDF e XML. O `fiscal.module.ts` tem alteração alheia no working tree: mexer só no `imports` |
| `backend/src/crm/proposals.controller.ts` | E2 | Limite por usuário no PDF de proposta |
| `backend/database/src/schema.ts` | E2 a E5 | Remove `invitationRequestLimits`; `auth_version`; `password_changed_at`; mudanças em `email_messages`; `password_reset_tokens`; `signup_requests`; `email_verified_at` NOT NULL |
| `backend/database/drizzle/0076…0079_*.sql` + `meta/` | E2 a E5 | Gerados pelo drizzle-kit, com os ajustes de SQL indicados nas tarefas |
| `backend/src/app.module.ts:31` | E3 | `AccountAccessModule` entra em `featureModules` |
| `backend/src/emails/emails.service.ts` | E4 | `enqueueAccountEmailInTx` |
| `backend/src/emails/email-dispatch.service.ts` | E4 | Ramo para mensagens sem empresa, cancelamento por finalidade, AAD por `sensitive_ref` |
| `backend/src/users/users.service.ts` | E4 | `hash` passa a vir de `common/opaque-token.ts` |
| `backend/src/jobs/worker.module.ts` | E4 | Registra `AccountTokensCleanupWorkerService` |
| `.env.example` | E4, E6 | `EMAIL_ACCOUNT_DAILY_LIMIT`, `AUTH_DEV_LOG_SECRETS`, variáveis do web |

### Backend: testes

| Arquivo | Etapa | Cobre |
|---|---|---|
| `backend/tests/trust-proxy.test.ts` (modificar) | E1 | Regra de produção e aviso de proxy |
| `backend/tests/security-headers.test.ts` | E1 | Cabeçalhos da API |
| `backend/tests/api-docs.test.ts` | E1 | Swagger por ambiente |
| `backend/tests/auth-schemas.test.ts` | E1, E5 | Limites de senha e schemas de cadastro |
| `backend/tests/invitation-throttle-characterization.test.ts` | E2 (antes) | Limites atuais do convite |
| `backend/tests/request-throttle.test.ts` (modificar) | E2 | `consume`, `reset`, `consumeForUser` |
| `backend/tests/helpers/auth-test-kit.ts` | E2 | `seedUserWithPassword`, `loginRequest`, `nextIp`, `AUTH_TEST_SECRET` |
| `backend/tests/auth-login-throttle.test.ts` | E2 | Limites de login e cadastro, scrypt fictício, concorrência |
| `backend/tests/user-rate-limits.test.ts` | E2 | Limite por usuário nas rotas caras |
| `backend/tests/security-migrations.test.ts` | E2 a E5 | Estado final do schema de cada migração deste plano |
| `backend/tests/auth-sessions.test.ts` | E3 | `auth_version`, troca de senha, `revoke-others`, corridas |
| `backend/tests/email-outbox-characterization.test.ts` | E4 (antes) | Comportamento atual da outbox e do despachante |
| `backend/tests/account-emails.test.ts` | E4 | E-mails sem empresa, teto diário, modo teste, segredo em log de desenvolvimento |
| `backend/tests/password-reset.test.ts` | E4 | Pedido uniforme, uso único, revogação |
| `backend/tests/invitation-acceptance-characterization.test.ts` | E5 (antes) | Preview sem escrita, verificação no aceite, conferência de e-mail |
| `backend/tests/one-time-code.test.ts` | E5 | Geração, HMAC e comparação |
| `backend/tests/signup.test.ts` | E5 | Cadastro uniforme, tentativas, reenvio, concorrência |
| `backend/tests/password-policy.test.ts` | X2 (opcional) | Senhas comuns recusadas nos quatro fluxos |

Os seeds que inserem em `users` passam a informar `emailVerifiedAt` na E5: `helpers/crm-test-env.ts`, `helpers/users-test-kit.ts`, `accountant-xml-schema.test.ts`, `crm-status-automation.test.ts`, `nero-crm-integration.test.ts`, `nero-multicompany.test.ts`, `nero-users.test.ts` e `nfse-fixtures.ts`.

### Frontend e infraestrutura

| Arquivo | Etapa | Responsabilidade |
|---|---|---|
| `frontend/src/api/client.ts` (modificar) | E3 a E5, X1 | Chamadas novas: `changePassword`, `revokeOtherSessions`, `requestPasswordReset`, `confirmPasswordReset`, `register` (novo retorno), `resendSignupCode`, `verifySignup`; refresh entre abas (X1) |
| `frontend/src/features/profile/SecuritySection.tsx` | E3 | Formulário "Alterar senha" e "Encerrar sessões em outros dispositivos" |
| `frontend/src/features/profile/ProfilePage.tsx` (modificar) | E3 | Renderiza `SecuritySection` |
| `frontend/src/features/profile/profile.css` (modificar) | E3 | Estilos da seção com as classes já existentes |
| `frontend/src/features/auth/AuthScreen.tsx` (modificar) | E4, E5 | Layout e estado de `mode` / `pendingEmail` |
| `frontend/src/features/auth/LoginForm.tsx` | E4 | Formulário de login extraído, com o link "Esqueci minha senha" |
| `frontend/src/features/auth/ForgotPasswordForm.tsx` | E4 | Pedido de redefinição |
| `frontend/src/features/auth/ResetPasswordPage.tsx` | E4 | Rota `/redefinir-senha` |
| `frontend/src/features/auth/RegisterForm.tsx` | E5 | Formulário de cadastro extraído |
| `frontend/src/features/auth/SignupCodeForm.tsx` | E5 | Código de 6 dígitos, reenvio com contagem regressiva |
| `frontend/src/main.tsx` (modificar) | E4 | Rota lazy `/redefinir-senha` |
| `frontend/e2e/account-security.spec.ts` | E3 a E5 | Fluxos de conta ponta a ponta |
| `frontend/e2e/csp-smoke.spec.ts` | E6 | Smoke contra o container Caddy, falha em violação de CSP |
| `frontend/e2e/refresh-tabs.spec.ts` | X1 (aprovada) | Duas abas sem cair no login |
| `frontend/Dockerfile` (modificar) | E6 | Estágios `dev`, `build` e `production` |
| `frontend/Caddyfile` | E6 | Servidor estático, SPA, cache, CSP e cabeçalhos |
| `frontend/caddy-entrypoint.sh` | E6 | Recusa subir sem `API_ORIGIN` |
| `compose.yaml` (modificar) | E6 | `target`, `args` e ambiente do serviço `web` |

---

## Etapa E1. Borda da API (sem migração)

### E1.T1: `TRUST_PROXY` obrigatório em produção

**Files:**
- Modify: `backend/src/common/trust-proxy.ts:3-9`
- Test: `backend/tests/trust-proxy.test.ts`

- [ ] **Step 1: Escrever o teste que falha.** Acrescente ao final de `backend/tests/trust-proxy.test.ts`, depois da linha 27:

```ts
describe('TRUST_PROXY em produção (Spec Endurecimento E1.1)', () => {
  const message = 'Em produção, defina TRUST_PROXY com os IPs/CIDRs do proxy reverso, ou false se a API recebe conexões diretas.';
  it.each(['', '   '])('vazio em produção derruba o boot (%j)', (setting) => {
    expect(() => trustProxySetting(setting, 'production')).toThrow(message);
  });
  it('false explícito é aceito em produção', () => {
    expect(trustProxySetting('false', 'production')).toBe(false);
  });
  it('lista explícita é aceita em produção', () => {
    expect(trustProxySetting('10.0.0.0/8', 'production')).toEqual(['10.0.0.0/8']);
  });
  it('fora de produção, vazio continua desligado', () => {
    expect(trustProxySetting('', 'development')).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Em `backend/`: `npx vitest run tests/trust-proxy.test.ts`
  Esperado: FAIL em "vazio em produção derruba o boot", com `expected [Function] to throw an error`.

- [ ] **Step 3: Implementação mínima.** Substitua as linhas 3 a 9 de `backend/src/common/trust-proxy.ts` por:

```ts
export const TRUST_PROXY_PRODUCTION_MESSAGE = 'Em produção, defina TRUST_PROXY com os IPs/CIDRs do proxy reverso, ou false se a API recebe conexões diretas.';

export function trustProxySetting(value = process.env.TRUST_PROXY, nodeEnv = process.env.NODE_ENV): false | string[] {
  const setting = value?.trim().toLowerCase();
  if (!setting) {
    if (nodeEnv === 'production') throw new Error(TRUST_PROXY_PRODUCTION_MESSAGE);
    return false;
  }
  if (setting === 'false') return false;
  const addresses = setting.split(',').map((entry) => entry.trim());
  if (addresses.every(validProxyAddress)) return addresses;
  throw new Error('TRUST_PROXY deve conter IPs ou CIDRs explícitos, separados por vírgula, ou ficar vazio.');
}
```

- [ ] **Step 4: Rodar e ver passar.** Em `backend/`: `npx vitest run tests/trust-proxy.test.ts`
  Esperado: PASS em todos os testes do arquivo, incluindo os 4 grupos antigos.

- [ ] **Step 5: Verificação.** Na raiz: `npm run backend:typecheck`. Esperado: sai sem erros.

### E1.T2: Aviso `trust_proxy_mismatch`

**Files:**
- Modify: `backend/src/common/trust-proxy.ts`
- Test: `backend/tests/trust-proxy.test.ts:1`

- [ ] **Step 1: Escrever o teste que falha.**
  - Troque a linha 1 de `backend/tests/trust-proxy.test.ts` por `import { describe, expect, it, vi } from 'vitest';`.
  - Troque a linha 3 por `import { registerTrustProxyMismatchWarning, trustProxySetting } from '../src/common/trust-proxy.js';`.
  - Acrescente ao final do arquivo:

```ts
describe('aviso trust_proxy_mismatch (Spec Endurecimento E1.1)', () => {
  async function start(trust: false | string[]) {
    const app = fastify({ trustProxy: trust });
    const warn = vi.fn();
    registerTrustProxyMismatchWarning(app, trust, warn);
    app.get('/', async () => ({ ok: true }));
    await app.ready();
    return { app, warn };
  }
  it('proxy desligado: avisa uma única vez quando chega X-Forwarded-For, sem o valor do cabeçalho', async () => {
    const { app, warn } = await start(false);
    try {
      await app.inject({ url: '/' });
      expect(warn).not.toHaveBeenCalled();
      await app.inject({ url: '/', headers: { 'x-forwarded-for': '203.0.113.9' } });
      await app.inject({ url: '/', headers: { 'x-forwarded-for': '203.0.113.10' } });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith({ event: 'trust_proxy_mismatch' });
    } finally {
      await app.close();
    }
  });
  it('proxy configurado: nunca avisa', async () => {
    const { app, warn } = await start(['198.51.100.2']);
    try {
      await app.inject({ url: '/', remoteAddress: '198.51.100.2', headers: { 'x-forwarded-for': '203.0.113.9' } });
      expect(warn).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Em `backend/`: `npx vitest run tests/trust-proxy.test.ts`
  Esperado: FAIL com `SyntaxError` ou `does not provide an export named 'registerTrustProxyMismatchWarning'`.

- [ ] **Step 3: Implementação mínima.**
  - Na linha 1 de `backend/src/common/trust-proxy.ts`, acrescente o import: `import type { FastifyInstance } from 'fastify';`.
  - Acrescente ao final do arquivo:

```ts
type MismatchWarning = { event: 'trust_proxy_mismatch' };

/** Spec Endurecimento E1.1: X-Forwarded-For com o proxy desligado indica limites por IP colapsados. Avisa uma vez por processo, sem o valor. */
export function registerTrustProxyMismatchWarning(
  fastify: FastifyInstance,
  trustProxy: false | string[],
  warn: (payload: MismatchWarning) => void = (payload) => fastify.log.warn(payload),
) {
  if (trustProxy !== false) return;
  let warned = false;
  fastify.addHook('onRequest', async (request) => {
    if (warned || request.headers['x-forwarded-for'] === undefined) return;
    warned = true;
    warn({ event: 'trust_proxy_mismatch' });
  });
}
```

- [ ] **Step 4: Rodar e ver passar.** Em `backend/`: `npx vitest run tests/trust-proxy.test.ts`. Esperado: PASS.

- [ ] **Step 5: Verificação.** Na raiz: `npm run backend:typecheck`. Esperado: sem erros.

### E1.T3: Cabeçalhos de segurança da API

**Files:**
- Create: `backend/src/common/security-headers.ts`
- Test: `backend/tests/security-headers.test.ts`

- [ ] **Step 1: Escrever o teste que falha.** Crie `backend/tests/security-headers.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import fastify from 'fastify';
import { API_CSP, registerSecurityHeaders, securityHeadersOptions, type SecurityHeadersOptions } from '../src/common/security-headers.js';

async function appWith(options: SecurityHeadersOptions) {
  const app = fastify();
  registerSecurityHeaders(app, options);
  app.get('/x', async () => ({ ok: true }));
  app.post('/auth/login', async (_request, reply) => reply.code(401).send({ message: 'Credenciais inválidas' }));
  app.get('/auth/me', async (_request, reply) => reply.header('Cache-Control', 'private, no-store').send({ id: '1' }));
  app.get('/docs-json', async () => ({ openapi: '3.1.0' }));
  await app.ready();
  return app;
}

describe('cabeçalhos de segurança da API (Spec Endurecimento E1.3)', () => {
  it('aplica nosniff, no-referrer e CSP em 200, 401 e 404', async () => {
    const app = await appWith({ production: false });
    try {
      for (const [method, url] of [['GET', '/x'], ['POST', '/auth/login'], ['GET', '/nao-existe']] as const) {
        const response = await app.inject({ method, url });
        expect(response.headers['x-content-type-options'], url).toBe('nosniff');
        expect(response.headers['referrer-policy'], url).toBe('no-referrer');
        expect(response.headers['content-security-policy'], url).toBe(API_CSP);
        expect(response.headers['strict-transport-security'], url).toBeUndefined();
      }
    } finally { await app.close(); }
  });
  it('no-store em /auth/* sem sobrescrever o private, no-store de /auth/me', async () => {
    const app = await appWith({ production: false });
    try {
      expect((await app.inject({ method: 'POST', url: '/auth/login' })).headers['cache-control']).toBe('no-store');
      expect((await app.inject({ url: '/auth/me' })).headers['cache-control']).toBe('private, no-store');
      expect((await app.inject({ url: '/x' })).headers['cache-control']).toBeUndefined();
    } finally { await app.close(); }
  });
  it('fora de produção /docs* fica sem CSP; em produção recebe CSP', async () => {
    const dev = await appWith({ production: false });
    const prod = await appWith({ production: true, apiOrigin: 'http://localhost:4030' });
    try {
      expect((await dev.inject({ url: '/docs-json' })).headers['content-security-policy']).toBeUndefined();
      expect((await prod.inject({ url: '/docs-json' })).headers['content-security-policy']).toBe(API_CSP);
    } finally { await dev.close(); await prod.close(); }
  });
  it('HSTS só com produção e API_ORIGIN https', async () => {
    const cases: [SecurityHeadersOptions, string | undefined][] = [
      [{ production: true, apiOrigin: 'https://api.exemplo.com.br' }, 'max-age=31536000'],
      [{ production: true, apiOrigin: 'http://api.exemplo.com.br' }, undefined],
      [{ production: false, apiOrigin: 'https://api.exemplo.com.br' }, undefined],
    ];
    for (const [options, expected] of cases) {
      const app = await appWith(options);
      try { expect((await app.inject({ url: '/x' })).headers['strict-transport-security'], JSON.stringify(options)).toBe(expected); }
      finally { await app.close(); }
    }
  });
  it('lê NODE_ENV e API_ORIGIN do ambiente', () => {
    expect(securityHeadersOptions({ NODE_ENV: 'production', API_ORIGIN: 'https://api.x' })).toEqual({ production: true, apiOrigin: 'https://api.x' });
    expect(securityHeadersOptions({ NODE_ENV: 'development' })).toEqual({ production: false, apiOrigin: undefined });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Em `backend/`: `npx vitest run tests/security-headers.test.ts`
  Esperado: FAIL com `Failed to load url ../src/common/security-headers.js`.

- [ ] **Step 3: Implementação mínima.** Crie `backend/src/common/security-headers.ts`:

```ts
import type { FastifyInstance } from 'fastify';

export type SecurityHeadersOptions = { production: boolean; apiOrigin?: string };

/** Spec Endurecimento E1.3. A API só serve JSON: nada pode ser carregado nem enquadrado. */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'";
export const API_HSTS = 'max-age=31536000';

export function securityHeadersOptions(env: NodeJS.ProcessEnv = process.env): SecurityHeadersOptions {
  return { production: env.NODE_ENV === 'production', apiOrigin: env.API_ORIGIN };
}

/** Registrar antes de `app.init()`/`listen()`. `onSend` também cobre erros e 404. */
export function registerSecurityHeaders(fastify: FastifyInstance, options: SecurityHeadersOptions) {
  const hsts = options.production && options.apiOrigin?.startsWith('https://') === true;
  fastify.addHook('onSend', async (request, reply, payload) => {
    const path = request.url.split('?')[0];
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    // A interface do Swagger (só fora de produção) precisa carregar scripts e estilos próprios.
    if (options.production || !path.startsWith('/docs')) reply.header('Content-Security-Policy', API_CSP);
    if (hsts) reply.header('Strict-Transport-Security', API_HSTS);
    if (path.startsWith('/auth/') && !reply.hasHeader('cache-control')) reply.header('Cache-Control', 'no-store');
    return payload;
  });
}
```

- [ ] **Step 4: Rodar e ver passar.** Em `backend/`: `npx vitest run tests/security-headers.test.ts`. Esperado: PASS (5 testes).

- [ ] **Step 5: Verificação.** Na raiz: `npm run backend:typecheck`. Esperado: sem erros.

### E1.T4: Swagger por ambiente

**Files:**
- Create: `backend/src/common/api-docs.ts`
- Test: `backend/tests/api-docs.test.ts`

- [ ] **Step 1: Escrever o teste que falha.** Crie `backend/tests/api-docs.test.ts`:

```ts
import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { setupApiDocs } from '../src/common/api-docs.js';

@Controller('ping')
class PingController { @Get() ping() { return { ok: true }; } }
@Module({ controllers: [PingController] })
class PingModule {}

let app: NestFastifyApplication | undefined;
async function start(nodeEnv: string) {
  app = await NestFactory.create<NestFastifyApplication>(PingModule, new FastifyAdapter(), { logger: false });
  const exposed = setupApiDocs(app, nodeEnv);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return { app, exposed };
}
afterEach(async () => { await app?.close(); app = undefined; });

describe('Swagger por ambiente (Spec Endurecimento E1.2)', () => {
  it('produção: /docs e /docs-json respondem 404', async () => {
    const { app, exposed } = await start('production');
    expect(exposed).toBe(false);
    expect((await app.inject({ url: '/docs-json' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/docs' })).statusCode).toBe(404);
  });
  it('fora de produção: /docs-json devolve o OpenAPI 3.1.0 e /docs existe', async () => {
    const { app, exposed } = await start('development');
    expect(exposed).toBe(true);
    const json = await app.inject({ url: '/docs-json' });
    expect(json.statusCode).toBe(200);
    expect(json.json()).toMatchObject({ openapi: '3.1.0', info: { title: 'GestãoNF API' } });
    expect((await app.inject({ url: '/docs' })).statusCode).not.toBe(404);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Em `backend/`: `npx vitest run tests/api-docs.test.ts`
  Esperado: FAIL com `Failed to load url ../src/common/api-docs.js`.

- [ ] **Step 3: Implementação mínima.** Crie `backend/src/common/api-docs.ts`, com o mesmo documento de `main.ts:39-42`:

```ts
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Spec Endurecimento E1.2: o contrato não é publicado em produção. Devolve se registrou. */
export function setupApiDocs(app: INestApplication, nodeEnv = process.env.NODE_ENV): boolean {
  if (nodeEnv === 'production') return false;
  const document = SwaggerModule.createDocument(app, new DocumentBuilder()
    .setTitle('GestãoNF API').setVersion('0.1.0').setOpenAPIVersion('3.1.0')
    .addBearerAuth().addCookieAuth('access_token').build());
  SwaggerModule.setup('docs', app, document, { jsonDocumentUrl: 'docs-json' });
  return true;
}
```

- [ ] **Step 4: Rodar e ver passar.** Em `backend/`: `npx vitest run tests/api-docs.test.ts`. Esperado: PASS (2 testes).

- [ ] **Step 5: Verificação.** Na raiz: `npm run backend:typecheck`. Esperado: sem erros.

### E1.T5: Senha do login limitada e ligação em `main.ts`

**Files:**
- Modify: `backend/src/auth/auth.schemas.ts:14`
- Modify: `backend/src/main.ts:1-44`
- Test: `backend/tests/auth-schemas.test.ts`

- [ ] **Step 1: Escrever o teste que falha.** Crie `backend/tests/auth-schemas.test.ts`:

```ts
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseInput } from '../src/common/validate.js';
import { loginSchema } from '../src/auth/auth.schemas.js';

describe('loginSchema (Spec Endurecimento E1.4)', () => {
  it('recusa senha vazia e acima de 128 caracteres', () => {
    expect(() => parseInput(loginSchema, { email: 'a@b.com', password: 'x'.repeat(129), client: 'web' })).toThrow(BadRequestException);
    expect(() => parseInput(loginSchema, { email: 'a@b.com', password: '', client: 'web' })).toThrow(BadRequestException);
  });
  it('aceita 128 caracteres e normaliza o e-mail', () => {
    expect(parseInput(loginSchema, { email: ' A@B.com ', password: 'x'.repeat(128), client: 'web' }).email).toBe('a@b.com');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Em `backend/`: `npx vitest run tests/auth-schemas.test.ts`
  Esperado: FAIL em "recusa senha vazia e acima de 128 caracteres", com `expected [Function] to throw an error`.

- [ ] **Step 3: Implementação mínima, parte 1.** Em `backend/src/auth/auth.schemas.ts`, troque a linha 14 (`password: z.string(),`) por:

```ts
  password: z.string().min(1).max(128),
```

- [ ] **Step 4: Rodar e ver passar.** Em `backend/`: `npx vitest run tests/auth-schemas.test.ts`. Esperado: PASS (2 testes).

- [ ] **Step 5: Implementação mínima, parte 2.** Substitua o conteúdo inteiro de `backend/src/main.ts` por:

```ts
import 'reflect-metadata';
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import { AppModule } from './app.module.js';
import { allowedWebOrigins } from './common/origins.js';
import { localHttpsOptions } from './common/local-https.js';
import { PublicRequestExceptionFilter } from './common/public-request-exception.filter.js';
import { createPublicLogController, publicRouterOptions, registerPublicRequestHandling, registerPublicRouteLimits } from './common/public-routes.js';
import { registerTrustProxyMismatchWarning, trustProxySetting } from './common/trust-proxy.js';
import { registerSecurityHeaders, securityHeadersOptions } from './common/security-headers.js';
import { setupApiDocs } from './common/api-docs.js';
import { registerWebhookTransport } from './whatsapp/webhook-transport.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

async function bootstrap() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não configurada');
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET deve ter pelo menos 32 caracteres');
  const https = localHttpsOptions();
  const trustProxy = trustProxySetting();
  const adapter = new FastifyAdapter({
    logger: true, logController: createPublicLogController(), requestIdHeader: false, routerOptions: publicRouterOptions,
    trustProxy, ...(https ? { https } : {}),
  });
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter);
  registerPublicRouteLimits(adapter.getInstance());
  registerPublicRequestHandling(adapter.getInstance());
  registerTrustProxyMismatchWarning(adapter.getInstance(), trustProxy);
  registerSecurityHeaders(adapter.getInstance(), securityHeadersOptions());
  app.useGlobalFilters(new PublicRequestExceptionFilter(adapter));
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: 2 * 1024 * 1024, fieldSize: 1024, files: 1, fields: 1, parts: 2 } });
  await registerWebhookTransport(app);
  app.enableCors({
    origin: allowedWebOrigins(),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });
  setupApiDocs(app);
  await app.listen(Number(process.env.API_PORT ?? '4030'), '0.0.0.0');
}

bootstrap().catch((error) => { console.error(error); process.exitCode = 1; });
```

- [ ] **Step 6: Verificação.**
  - Na raiz: `npm run backend:typecheck`. Esperado: sem erros.
  - Em `backend/`: `npx vitest run tests/trust-proxy.test.ts tests/security-headers.test.ts tests/api-docs.test.ts tests/auth-schemas.test.ts`. Esperado: PASS nos 4 arquivos.

### E1.T6: Fechamento da E1

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Suíte e typecheck.** Na raiz: `npm run backend:test` e `npm run backend:typecheck`. Esperado: tudo verde. Os testes alheios que já falhavam antes da etapa devem ser registrados no relatório, não corrigidos.
- [ ] **Step 2: Checagem manual do boot.** Com `NODE_ENV=production` e `TRUST_PROXY=` no ambiente, `npm run start -w backend` encerra com a mensagem: "Em produção, defina TRUST_PROXY com os IPs/CIDRs do proxy reverso, ou false se a API recebe conexões diretas."
- [ ] **Step 3: Critérios de aceite da E1 (Spec 7.3).**
  - [ ] Boot de produção sem `TRUST_PROXY` falha com a mensagem definida.
  - [ ] `/docs` responde 404 em produção.
  - [ ] Os cabeçalhos da tabela E1.3 aparecem em todas as respostas (200, 401, 404).
  - [ ] Os testes da E1 passam.

---

## Etapa E2. Limitador unificado e limites

Objetivo da etapa: um só limitador (`RequestThrottleService` sobre `public_request_limits`), com todos os números em `backend/src/common/rate-limits.ts`; limites de login, cadastro e convite; scrypt sempre executado no login; limite por usuário nas rotas caras. Migração: 0076 (remove `invitation_request_limits`).

Convenção de chave (decisão de plano registrada no cabeçalho): a chave persistida é o sha256 de `<rótulo>:<sujeito>`. Para os limites por usuário o rótulo é `user:<operação>`, logo a chave é `user:<operação>:<userId>`.

Ordem obrigatória: **E2.T0 (caracterização das fronteiras que este plano não pode quebrar) roda depois do fechamento da E1 e antes da E2.T1**, e fica verde até o fim do plano.

### E2.T0: Caracterização das fronteiras preservadas (Spec 5.2.11), antes de mexer

**Files:**
- Modify: `backend/src/common/origins.ts` (nova função `webCorsOptions`, só movendo a configuração)
- Modify: `backend/src/main.ts` (o `app.enableCors({...})` passa a usar `webCorsOptions()`)
- Test: `backend/tests/security-boundaries-characterization.test.ts` (criar)

Por que existe: a invariante 5.2.11 (CORS fechado, Origin nas escritas por cookie, HMAC dos webhooks, `no-store` em `/public/*`) não tinha teste que falhasse se uma etapa a quebrasse. O E3 mexe em `verifyAccess` e a E5 mexe no `AuthController`; esta caracterização fixa o comportamento atual antes disso. Os testes passam desde a primeira execução; se algum falhar, **pare e relate**: o comportamento atual difere do esperado e a decisão volta ao Arquiteto.

Decisão de plano: a configuração de CORS hoje está escrita dentro de `main.ts` (bloco `app.enableCors` da E1.T5) e não pode ser testada sem subir o `bootstrap`. Ela passa para `webCorsOptions()` em `common/origins.ts`, ao lado de `allowedWebOrigins`, **sem mudar nenhum valor**. O teste exercita o mesmo objeto que o `main.ts` usa. Copiar a configuração para o teste foi descartado: testaria uma cópia.

Comportamentos fixados (código atual):
- CORS: `@fastify/cors` com `origin: allowedWebOrigins()`, `credentials: true`. Preflight de origem permitida: 204 com `access-control-allow-origin` igual à origem e `access-control-allow-credentials: true`. Origem fora da lista: 204 **sem** `access-control-allow-origin` (o navegador bloqueia; o servidor não recusa a requisição, por isso a checagem de Origin abaixo é necessária). Conferido em protótipo com `@fastify/cors` 11.3.0.
- `allowedWebOrigins()`: fora de produção, `WEB_ORIGIN`, `API_ORIGIN` e as origens locais; em produção, só `WEB_ORIGIN` e `API_ORIGIN`.
- `AccessGuard` (`auth/access.guard.ts:24-27`): escrita (método fora de GET, HEAD e OPTIONS) autenticada por cookie sem `Origin` ou com `Origin` fora da lista dá **403** `Origem da requisição inválida`, antes de validar o token. Bearer dispensa `Origin`. Leitura por cookie dispensa `Origin`.
- `AuthController.assertWebOrigin` (`auth/auth.controller.ts:70-75`): `POST /auth/refresh` por cookie (sem `refreshToken` no corpo) e `POST /auth/logout` com cookie `refresh_token` (sem `refreshToken` no corpo) exigem `Origin` permitida; sem ela, **400** (não 403) `Origem da requisição inválida`. Com `refreshToken` no corpo (mobile), não há checagem.
- WAHA (`whatsapp/waha-webhook.ts:15-23`): HMAC-SHA512 sobre os bytes recebidos, assinatura de 128 hex, algoritmo `sha512` sem diferenciar maiúsculas; qualquer outro caso é `false`.
- Meta (`whatsapp/meta-signature.service.ts`): `sha256=<64 hex>` sobre o corpo bruto; assinatura ausente, fora do formato ou errada, e `META_APP_SECRET` ausente, lançam `UnauthorizedException`.
- `/public/*` (`common/public-routes.ts:37-40`): `Cache-Control: no-store` em toda resposta de rota pública; rotas privadas não recebem o cabeçalho por esse hook.

- [ ] **Step 1: Mover a configuração de CORS para `webCorsOptions` (sem mudar valores)**

Em `backend/src/common/origins.ts`, acrescente ao final do arquivo:

```ts
/** CORS da API: só as origens de `allowedWebOrigins`, com credenciais (cookies). Usado pelo main.ts e pelos testes. */
export function webCorsOptions() {
  return {
    origin: allowedWebOrigins(),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  };
}
```

Em `backend/src/main.ts` (versão da E1.T5):
- troque `import { allowedWebOrigins } from './common/origins.js';` por `import { webCorsOptions } from './common/origins.js';`;
- troque o bloco

```ts
  app.enableCors({
    origin: allowedWebOrigins(),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });
```

por

```ts
  app.enableCors(webCorsOptions());
```

Run (raiz): `npm run backend:typecheck`
Expected: sem erros.

Run (raiz): `git diff -- backend/src/main.ts backend/src/common/origins.ts`
Expected: só o import, o bloco trocado e a função nova; nenhum valor diferente.

- [ ] **Step 2: Escrever a caracterização**

Crie `backend/tests/security-boundaries-characterization.test.ts`:

```ts
import 'reflect-metadata';
import { createHmac } from 'node:crypto';
import cookie from '@fastify/cookie';
import { Controller, Get, HttpCode, Module, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AccessGuard } from '../src/auth/access.guard.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import { allowedWebOrigins, webCorsOptions } from '../src/common/origins.js';
import { registerPublicRequestHandling } from '../src/common/public-routes.js';
import { MetaSignatureService } from '../src/whatsapp/meta-signature.service.js';
import { hasValidWahaHmac } from '../src/whatsapp/waha-webhook.js';
import { createHttpApp, createTestDatabase } from './helpers/crm-test-env.js';

// Spec Endurecimento 5.2.11: fronteiras que nenhuma etapa pode quebrar. Caracterização: verde antes e depois.
const WEB = 'https://app.exemplo.com.br';
const API = 'https://api.exemplo.com.br';
const FOREIGN = 'https://malicioso.example.test';
const USER_ID = '77777777-7777-4777-8777-777777777777';
const json = { 'content-type': 'application/json' };
const invalidOrigin = 'Origem da requisição inválida';

@Controller('boundary-probe')
class BoundaryProbe {
  @Get() @UseGuards(AccessGuard) read() { return { ok: true }; }
  @Post() @HttpCode(200) @UseGuards(AccessGuard) write() { return { ok: true }; }
}

@Controller('public/boundary-probe')
class PublicBoundaryProbe {
  @Get() view() { return { ok: true }; }
}

@Module({ imports: [AuthModule], controllers: [BoundaryProbe, PublicBoundaryProbe] })
class BoundaryProbeModule {}

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let auth: AuthService;

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', 'boundary-characterization-secret-32-chars-min');
  vi.stubEnv('LOCAL_HTTPS_ENABLED', 'false');
  vi.stubEnv('WEB_ORIGIN', WEB);
  vi.stubEnv('API_ORIGIN', API);
  env = await createTestDatabase('security_boundaries');
  await env.migrate();
  app = await createHttpApp(env.db, BoundaryProbeModule, async (instance) => {
    await instance.register(cookie);
    registerPublicRequestHandling(instance.getHttpAdapter().getInstance());
    instance.enableCors(webCorsOptions());
  });
  auth = app.get(AuthService);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('CORS (webCorsOptions, o mesmo objeto do main.ts)', () => {
  const preflight = (origin: string) => app.inject({
    method: 'OPTIONS', url: '/boundary-probe',
    headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
  });

  it('preflight de origem permitida: allow-origin igual à origem, com credenciais', async () => {
    const response = await preflight(WEB);
    expect(response.statusCode).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(WEB);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('origem fora da lista: sem allow-origin no preflight nem na resposta', async () => {
    expect((await preflight(FOREIGN)).headers['access-control-allow-origin']).toBeUndefined();
    const read = await app.inject({ method: 'GET', url: '/public/boundary-probe', headers: { origin: FOREIGN } });
    expect(read.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('origens permitidas: locais só fora de produção', () => {
    expect(allowedWebOrigins()).toEqual(expect.arrayContaining([WEB, API, 'http://localhost:3001', 'http://127.0.0.1:3001']));
    const previous = process.env.NODE_ENV ?? 'test';
    vi.stubEnv('NODE_ENV', 'production');
    try {
      expect(allowedWebOrigins()).toEqual([WEB, API]);
    } finally {
      vi.stubEnv('NODE_ENV', previous);
    }
  });
});

describe('Origin nas escritas autenticadas por cookie (AccessGuard)', () => {
  const byCookie = { cookie: 'access_token=token-de-cookie' };

  it('POST por cookie sem Origin: 403, antes de validar o token', async () => {
    const verify = vi.spyOn(auth, 'verifyAccess').mockResolvedValue(USER_ID);
    const response = await app.inject({ method: 'POST', url: '/boundary-probe', headers: byCookie });
    expect(response.statusCode).toBe(403);
    expect(response.json<{ message: string }>().message).toBe(invalidOrigin);
    expect(verify).not.toHaveBeenCalled();
  });

  it('POST por cookie com Origin fora da lista: 403', async () => {
    const verify = vi.spyOn(auth, 'verifyAccess').mockResolvedValue(USER_ID);
    const response = await app.inject({ method: 'POST', url: '/boundary-probe', headers: { ...byCookie, origin: FOREIGN } });
    expect(response.statusCode).toBe(403);
    expect(response.json<{ message: string }>().message).toBe(invalidOrigin);
    expect(verify).not.toHaveBeenCalled();
  });

  it('POST por cookie com Origin permitida: passa e valida o token do cookie', async () => {
    const verify = vi.spyOn(auth, 'verifyAccess').mockResolvedValue(USER_ID);
    const response = await app.inject({ method: 'POST', url: '/boundary-probe', headers: { ...byCookie, origin: WEB } });
    expect(response.statusCode).toBe(200);
    expect(verify).toHaveBeenCalledWith('token-de-cookie');
  });

  it('GET por cookie dispensa Origin', async () => {
    vi.spyOn(auth, 'verifyAccess').mockResolvedValue(USER_ID);
    expect((await app.inject({ method: 'GET', url: '/boundary-probe', headers: byCookie })).statusCode).toBe(200);
  });

  it('Bearer dispensa Origin, mesmo em escrita', async () => {
    const verify = vi.spyOn(auth, 'verifyAccess').mockResolvedValue(USER_ID);
    const response = await app.inject({ method: 'POST', url: '/boundary-probe', headers: { authorization: 'Bearer token-bearer' } });
    expect(response.statusCode).toBe(200);
    expect(verify).toHaveBeenCalledWith('token-bearer');
  });

  it('sem token: 401', async () => {
    expect((await app.inject({ method: 'POST', url: '/boundary-probe', headers: { origin: WEB } })).statusCode).toBe(401);
  });
});

describe('refresh e logout por cookie exigem Origin (AuthController.assertWebOrigin)', () => {
  const refreshCookie = { ...json, cookie: 'refresh_token=refresh-de-cookie' };

  it('refresh por cookie sem Origin ou com Origin fora da lista: 400, sem consultar a sessão', async () => {
    const refresh = vi.spyOn(auth, 'refresh');
    for (const headers of [refreshCookie, { ...refreshCookie, origin: FOREIGN }]) {
      const response = await app.inject({ method: 'POST', url: '/auth/refresh', headers, payload: {} });
      expect(response.statusCode).toBe(400);
      expect(response.json<{ message: string }>().message).toBe(invalidOrigin);
    }
    expect(refresh).not.toHaveBeenCalled();
  });

  it('refresh por cookie com Origin permitida: passa da checagem (sessão desconhecida dá 401)', async () => {
    const response = await app.inject({ method: 'POST', url: '/auth/refresh', headers: { ...refreshCookie, origin: WEB }, payload: {} });
    expect(response.statusCode).toBe(401);
  });

  it('refresh com refreshToken no corpo (mobile) dispensa Origin', async () => {
    const response = await app.inject({ method: 'POST', url: '/auth/refresh', headers: json, payload: { refreshToken: 'refresh-de-corpo' } });
    expect(response.statusCode).toBe(401);
  });

  it('logout com cookie sem Origin: 400, sem revogar nada', async () => {
    const logout = vi.spyOn(auth, 'logout');
    const response = await app.inject({ method: 'POST', url: '/auth/logout', headers: refreshCookie, payload: {} });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ message: string }>().message).toBe(invalidOrigin);
    expect(logout).not.toHaveBeenCalled();
  });

  it('logout com cookie e Origin permitida, ou mobile sem cookie: 204', async () => {
    expect((await app.inject({ method: 'POST', url: '/auth/logout', headers: { ...refreshCookie, origin: WEB }, payload: {} })).statusCode).toBe(204);
    expect((await app.inject({ method: 'POST', url: '/auth/logout', headers: json, payload: { refreshToken: 'refresh-de-corpo' } })).statusCode).toBe(204);
  });
});

describe('webhook WAHA: HMAC-SHA512 sobre o corpo bruto (hasValidWahaHmac)', () => {
  const secret = 'segredo-waha-de-teste';
  const body = Buffer.from('{"event":"message","payload":{"id":"evento-1"}}');
  const sign = (data: Buffer, key = secret) => createHmac('sha512', key).update(data).digest('hex');

  it('assinatura válida, com o algoritmo em qualquer caixa', () => {
    expect(hasValidWahaHmac(body, sign(body), 'sha512', secret)).toBe(true);
    expect(hasValidWahaHmac(body, sign(body), 'SHA512', secret)).toBe(true);
  });

  it('assinatura inválida: de outro corpo ou de outro segredo', () => {
    expect(hasValidWahaHmac(body, sign(Buffer.from('{}')), 'sha512', secret)).toBe(false);
    expect(hasValidWahaHmac(body, sign(body, 'outro-segredo'), 'sha512', secret)).toBe(false);
  });

  it('algoritmo errado ou ausente', () => {
    expect(hasValidWahaHmac(body, sign(body), 'sha256', secret)).toBe(false);
    expect(hasValidWahaHmac(body, createHmac('sha256', secret).update(body).digest('hex'), 'sha256', secret)).toBe(false);
    expect(hasValidWahaHmac(body, sign(body), undefined, secret)).toBe(false);
  });

  it('assinatura ausente, fora do formato ou corpo ausente', () => {
    expect(hasValidWahaHmac(body, undefined, 'sha512', secret)).toBe(false);
    expect(hasValidWahaHmac(body, 'z'.repeat(128), 'sha512', secret)).toBe(false);
    expect(hasValidWahaHmac(body, sign(body).slice(0, 64), 'sha512', secret)).toBe(false);
    expect(hasValidWahaHmac(undefined, sign(body), 'sha512', secret)).toBe(false);
  });
});

describe('webhook Meta: X-Hub-Signature-256 (MetaSignatureService)', () => {
  const secret = 'segredo-meta-de-teste';
  const body = Buffer.from('{"object":"whatsapp_business_account","entry":[]}');
  const sign = (data: Buffer) => `sha256=${createHmac('sha256', secret).update(data).digest('hex')}`;
  const signatures = new MetaSignatureService();

  it('assinatura válida não lança', () => {
    vi.stubEnv('META_APP_SECRET', secret);
    expect(() => signatures.verify(body, sign(body))).not.toThrow();
  });

  it('assinatura inválida: 401', () => {
    vi.stubEnv('META_APP_SECRET', secret);
    expect(() => signatures.verify(body, sign(Buffer.from('{}')))).toThrow(UnauthorizedException);
    expect(() => signatures.verify(body, sign(Buffer.from('{}')))).toThrow('Assinatura Meta inválida');
  });

  it('assinatura ausente ou fora do formato: 401', () => {
    vi.stubEnv('META_APP_SECRET', secret);
    for (const signature of [undefined, 'sha1=abc', `sha256=${'a'.repeat(63)}`]) {
      expect(() => signatures.verify(body, signature)).toThrow('Assinatura Meta ausente ou inválida');
    }
  });

  it('sem META_APP_SECRET: 401, nunca aceita', () => {
    vi.stubEnv('META_APP_SECRET', '');
    expect(() => signatures.verify(body, sign(body))).toThrow('META_APP_SECRET não configurado');
  });
});

describe('rotas /public/* sem cache (registerPublicRequestHandling)', () => {
  it('rota pública responde com Cache-Control no-store; a privada não recebe o cabeçalho desse hook', async () => {
    expect((await app.inject({ method: 'GET', url: '/public/boundary-probe' })).headers['cache-control']).toBe('no-store');
    vi.spyOn(auth, 'verifyAccess').mockResolvedValue(USER_ID);
    const privateRead = await app.inject({ method: 'GET', url: '/boundary-probe', headers: { authorization: 'Bearer token-bearer' } });
    expect(privateRead.statusCode).toBe(200);
    expect(privateRead.headers['cache-control']).toBeUndefined();
  });
});
```

- [ ] **Step 3: Rodar a caracterização**

Run (em `backend/`): `npx vitest run tests/security-boundaries-characterization.test.ts`
Expected: PASS em todos os testes já na primeira execução. Se algum falhar, não ajuste o teste para passar: registre a diferença e devolva ao Arquiteto.

- [ ] **Step 4: Nada mais mudou**

Run (raiz): `npm run backend:test`
Expected: verde (falhas alheias que já existiam são registradas no relatório, não corrigidas).

Run (raiz): `git status --short backend/src`
Expected: entre os arquivos desta tarefa, só `backend/src/common/origins.ts` e `backend/src/main.ts`.

### E2.T1: Caracterização dos limites atuais do convite (antes de mexer)

**Files:**
- Test: `backend/tests/invitation-throttle-characterization.test.ts` (criar)

Este teste fixa o comportamento atual de `users/invitation-throttle.service.ts` (preview: 100 por IP a cada 15 min; aceite: 20 por IP a cada 15 min, somando `accept-new` e `accept-existing`). Ele deve passar **antes** e **depois** de E2.T3. O throttle roda antes da validação do token, então um token de formato válido e inexistente responde 410 até o limite.

- [ ] **Step 1: Escrever o teste de caracterização**

```ts
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthService } from '../src/auth/auth.service.js';
import { UsersModule } from '../src/users/users.module.js';
import { createHttpApp, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';
import { stubInvitationEmailEnv } from './helpers/users-test-kit.js';

/** Plan Endurecimento E2.T1: limites das rotas públicas de convite. Verde antes e depois da unificação do limitador. */
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let ownerToken: string;
const token = 'A'.repeat(43);
const post = (url: string, ip: string, payload: object, headers: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url, headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...headers }, payload });

beforeAll(async () => {
  stubInvitationEmailEnv();
  vi.stubEnv('JWT_SECRET', 'invitation-throttle-isolated-test-secret-32-chars');
  env = await createTestDatabase('invite_throttle');
  await env.migrate();
  app = await createHttpApp(env.db, UsersModule);
  const seed = await seedCompany(env.db);
  ownerToken = (await app.get(AuthService).issueTokens(seed.ownerId)).accessToken;
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });

describe('limites das rotas públicas de convite (caracterização)', () => {
  it('preview: 100 por IP em 15 min; a 101ª dá 429; outro IP segue livre', async () => {
    const ip = '203.0.113.21';
    for (let i = 0; i < 100; i += 1) expect((await post('/user-invitations/preview', ip, { token })).statusCode).toBe(410);
    expect((await post('/user-invitations/preview', ip, { token })).statusCode).toBe(429);
    expect((await post('/user-invitations/preview', '203.0.113.22', { token })).statusCode).toBe(410);
  }, 60_000);
  it('aceite: 20 por IP em 15 min, somando accept-new e accept-existing; o 21º dá 429', async () => {
    const ip = '203.0.113.23';
    const acceptNew = () => post('/user-invitations/accept-new', ip, { token, password: 'senha-forte-123', passwordConfirmation: 'senha-forte-123', client: 'mobile' });
    const acceptExisting = () => post('/user-invitations/accept-existing', ip, { token }, { authorization: `Bearer ${ownerToken}` });
    for (let i = 0; i < 10; i += 1) expect((await acceptNew()).statusCode).toBe(410);
    for (let i = 0; i < 10; i += 1) expect((await acceptExisting()).statusCode).toBe(410);
    expect((await acceptNew()).statusCode).toBe(429);
    expect((await acceptExisting()).statusCode).toBe(429);
  }, 60_000);
});
```

- [ ] **Step 2: Rodar e ver passar (caracterização do comportamento atual)**

Run (em `backend/`): `npx vitest run tests/invitation-throttle-characterization.test.ts`
Expected: PASS (2 testes). Se falhar, **pare**: o comportamento atual difere do caracterizado; relate ao Arquiteto antes de seguir.

- [ ] **Step 3: Verificação**

Run (raiz): `npm run backend:typecheck`
Expected: sem erros.

### E2.T2: Regras nomeadas, `consume`/`reset`/`consumeForUser` e `ThrottleModule`

**Files:**
- Create: `backend/src/common/rate-limits.ts`
- Create: `backend/src/common/throttle.module.ts`
- Modify: `backend/src/common/request-throttle.service.ts` (arquivo inteiro, 31 linhas)
- Modify: `backend/src/crm/crm.module.ts:3,27-28`
- Test: `backend/tests/request-throttle.test.ts` (acrescentar)

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/request-throttle.test.ts`, troque a linha 1 por:

```ts
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { RATE_LIMITS, USER_RATE_LIMITS } from '../src/common/rate-limits.js';
```

e acrescente ao final do arquivo:

```ts
describe('regras nomeadas (Spec Endurecimento E2.1)', () => {
  const rule = { label: 'test:rule', maximum: 2, windowSeconds: 900 } as const;
  it('consume usa a chave <rótulo>:<sujeito> e respeita o máximo', async () => {
    const subject = randomUUID();
    await throttle.consume(rule, subject);
    await throttle.consume(rule, subject);
    await expect(throttle.consume(rule, subject)).rejects.toMatchObject({ status: 429, response: { code: 'RATE_LIMITED' } });
    const key = createHash('sha256').update(`test:rule:${subject}`).digest('hex');
    const [row] = await env.db.execute<{ count: number }>(sql`select count from public_request_limits where key = ${key}`);
    expect(row.count).toBe(2);
  });
  it('reset apaga a chave e libera o sujeito', async () => {
    const subject = randomUUID();
    await throttle.consume(rule, subject);
    await throttle.consume(rule, subject);
    await throttle.reset(rule, subject);
    await expect(throttle.consume(rule, subject)).resolves.toBeUndefined();
  });
  it('consumeForUser limita por usuário e operação, sem afetar outro usuário', async () => {
    const [a, b] = [randomUUID(), randomUUID()];
    for (let i = 0; i < USER_RATE_LIMITS['xml-export'].maximum; i += 1) await throttle.consumeForUser(a, 'xml-export');
    await expect(throttle.consumeForUser(a, 'xml-export')).rejects.toMatchObject({ status: 429 });
    await expect(throttle.consumeForUser(b, 'xml-export')).resolves.toBeUndefined();
    await expect(throttle.consumeForUser(a, 'report-csv')).resolves.toBeUndefined();
  });
  it('registra rate_limited só com o rótulo, nunca com o sujeito', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const subject = randomUUID();
      await throttle.consume(rule, subject);
      await throttle.consume(rule, subject);
      await expect(throttle.consume(rule, subject)).rejects.toMatchObject({ status: 429 });
      expect(warn).toHaveBeenCalledWith({ event: 'rate_limited', scope: 'test:rule' });
      expect(JSON.stringify(warn.mock.calls)).not.toContain(subject);
    } finally {
      warn.mockRestore();
    }
  });
  it('números da Spec E2.1, E2.3, E2.4 e E2.5', () => {
    expect(RATE_LIMITS).toEqual({
      loginIp: { label: 'login:ip', maximum: 30, windowSeconds: 900 },
      loginIpEmail: { label: 'login:ip-email', maximum: 10, windowSeconds: 900 },
      loginEmail: { label: 'login:email', maximum: 50, windowSeconds: 3600 },
      registerIp: { label: 'register:ip', maximum: 10, windowSeconds: 3600 },
      invitationPreviewIp: { label: 'invitation:preview:ip', maximum: 100, windowSeconds: 900 },
      invitationAcceptIp: { label: 'invitation:accept:ip', maximum: 20, windowSeconds: 900 },
    });
    expect(USER_RATE_LIMITS).toEqual({
      'report-pdf': { label: 'user:report-pdf', maximum: 20, windowSeconds: 600 },
      'report-csv': { label: 'user:report-csv', maximum: 60, windowSeconds: 600 },
      'nfse-preview': { label: 'user:nfse-preview', maximum: 30, windowSeconds: 600 },
      'nfse-pdf': { label: 'user:nfse-pdf', maximum: 60, windowSeconds: 600 },
      'xml-export': { label: 'user:xml-export', maximum: 10, windowSeconds: 600 },
      'proposal-pdf': { label: 'user:proposal-pdf', maximum: 30, windowSeconds: 600 },
    });
  });
});
```

Observação: as etapas E3, E4 e E5 acrescentam entradas a `RATE_LIMITS` e atualizam este mesmo `toEqual`.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/request-throttle.test.ts`
Expected: FAIL com `Failed to load url ../src/common/rate-limits.js`.

- [ ] **Step 3: Implementação mínima**

Crie `backend/src/common/rate-limits.ts`:

```ts
/** Regra de janela fixa. A chave persistida é o sha256 de `<label>:<sujeito>`; o log registra só `label`. */
export type RateRule = { readonly label: string; readonly maximum: number; readonly windowSeconds: number };

const rule = (label: string, maximum: number, windowSeconds: number): RateRule => ({ label, maximum, windowSeconds });

/** Spec Endurecimento E2: único lugar dos números de rate limit de autenticação e convite. */
export const RATE_LIMITS = {
  loginIp: rule('login:ip', 30, 900),
  loginIpEmail: rule('login:ip-email', 10, 900),
  loginEmail: rule('login:email', 50, 3600),
  registerIp: rule('register:ip', 10, 3600),
  invitationPreviewIp: rule('invitation:preview:ip', 100, 900),
  invitationAcceptIp: rule('invitation:accept:ip', 20, 900),
} as const satisfies Record<string, RateRule>;

/** Spec Endurecimento E2.5: limite por usuário nas rotas caras (pdfkit roda no event loop). */
export const USER_RATE_LIMITS = {
  'report-pdf': rule('user:report-pdf', 20, 600),
  'report-csv': rule('user:report-csv', 60, 600),
  'nfse-preview': rule('user:nfse-preview', 30, 600),
  'nfse-pdf': rule('user:nfse-pdf', 60, 600),
  'xml-export': rule('user:xml-export', 10, 600),
  'proposal-pdf': rule('user:proposal-pdf', 30, 600),
} as const satisfies Record<string, RateRule>;

export type UserLimitedOperation = keyof typeof USER_RATE_LIMITS;
```

Substitua o conteúdo inteiro de `backend/src/common/request-throttle.service.ts` por:

```ts
import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.module.js';
import { USER_RATE_LIMITS, type RateRule, type UserLimitedOperation } from './rate-limits.js';

const scopeKey = (scope: string) => createHash('sha256').update(scope).digest('hex');

@Injectable()
export class RequestThrottleService {
  private readonly logger = new Logger(RequestThrottleService.name);

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  /** Persiste só o hash do escopo. O rótulo fixo identifica o limite sem registrar IP, e-mail ou ID. */
  async check(scope: string, maximum: number, windowSeconds: number, label: string): Promise<void> {
    const key = scopeKey(scope);
    const expired = sql`public_request_limits.started_at <= now() - make_interval(secs => ${windowSeconds}::double precision)`;
    const rows = await this.database.db.execute(sql`
      insert into public_request_limits (key, started_at, count) values (${key}, now(), 1)
      on conflict (key) do update set
        count = case when ${expired} then 1 else public_request_limits.count + 1 end,
        started_at = case when ${expired} then now() else public_request_limits.started_at end
      where ${expired} or public_request_limits.count < ${maximum}
      returning count
    `);
    if (rows.length === 0) {
      this.logger.warn({ event: 'rate_limited', scope: label });
      throw new HttpException({
        statusCode: 429, code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
      }, 429);
    }
  }

  /** Consome uma unidade da regra para o sujeito (IP, e-mail, IP+e-mail ou ID). */
  consume(rule: RateRule, subject: string): Promise<void> {
    return this.check(`${rule.label}:${subject}`, rule.maximum, rule.windowSeconds, rule.label);
  }

  /** Zera o contador da regra para o sujeito (ex.: IP+e-mail depois de um login bem-sucedido). */
  async reset(rule: RateRule, subject: string): Promise<void> {
    await this.database.db.execute(sql`delete from public_request_limits where key = ${scopeKey(`${rule.label}:${subject}`)}`);
  }

  consumeForUser(userId: string, operation: UserLimitedOperation): Promise<void> {
    return this.consume(USER_RATE_LIMITS[operation], userId);
  }
}
```

Crie `backend/src/common/throttle.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { RequestThrottleService } from './request-throttle.service.js';

/** Limitador único (Spec Endurecimento D8). Sem estado próprio: depende só do DatabaseService global. */
@Module({ providers: [RequestThrottleService], exports: [RequestThrottleService] })
export class ThrottleModule {}
```

Em `backend/src/crm/crm.module.ts`, troque a linha 3 por:

```ts
import { ThrottleModule } from '../common/throttle.module.js';
```

e troque as linhas 27 e 28 por:

```ts
  imports: [AuthModule, SalesModule, CustomersModule, CompaniesModule, ThrottleModule], controllers: [CrmController, CrmOverviewController, MeetingsController, ProposalsController, FormsController, PublicFormsController],
  providers: [CrmPolicyService, CrmHistoryService, LeadCaptureService, LeadsService, OpportunitiesService, MeetingsService, MeetingReminderService, ProposalsService, ProposalReadService, ProposalDocumentService, FormsService, FormSubmissionService],
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/request-throttle.test.ts tests/public-forms-http.test.ts tests/form-submission.test.ts tests/form-submission-concurrency.test.ts`
Expected: PASS nos 4 arquivos (os testes de formulário público continuam verdes: as chaves `form-submit:*` não mudaram).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`
Expected: sem erros.

### E2.T3: Convites no limitador único e remoção de `InvitationThrottleService`

**Files:**
- Modify: `backend/src/users/users.controller.ts:11,39-48`
- Modify: `backend/src/users/users.module.ts:6,8`
- Delete: `backend/src/users/invitation-throttle.service.ts`
- Modify: `backend/src/jobs/invitation-expiry-worker.service.ts` (arquivo inteiro, 18 linhas)
- Test: `backend/tests/invitation-throttle-characterization.test.ts` (acrescentar)

- [ ] **Step 1: Escrever o teste que falha**

Acrescente ao final de `backend/tests/invitation-throttle-characterization.test.ts`:

```ts
describe('convite no limitador único (Spec Endurecimento E2.1)', () => {
  it('o 429 do convite tem o corpo padrão RATE_LIMITED', async () => {
    const ip = '203.0.113.24';
    for (let i = 0; i < 100; i += 1) await post('/user-invitations/preview', ip, { token });
    const blocked = await post('/user-invitations/preview', ip, { token });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual({ statusCode: 429, code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' });
  }, 60_000);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/invitation-throttle-characterization.test.ts`
Expected: FAIL no teste novo. O corpo atual é `{ statusCode: 429, message: 'Aguarde antes de tentar novamente' }`, sem `code`. Os 2 testes de caracterização continuam PASS.

- [ ] **Step 3: Implementação mínima**

Em `backend/src/users/users.controller.ts`, troque a linha 11 por:

```ts
import { RequestThrottleService } from '../common/request-throttle.service.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
```

e substitua a classe `InvitationAcceptanceController` (linhas 39 a 48 originais) por:

```ts
@ApiTags('Aceite de convites') @Controller('user-invitations')
export class InvitationAcceptanceController {
  constructor(@Inject(UsersService) private readonly users: UsersService, @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService) {}
  @Post('preview') @HttpCode(200) @Header('Cache-Control', 'no-store') @bodyDoc(previewSchema)
  async preview(@Req() r: RequestContext, @Body() body: unknown) { await this.throttle.consume(RATE_LIMITS.invitationPreviewIp, r.ip); return this.users.preview(parseInput(previewSchema, body).token); }
  @Post('accept-new') @HttpCode(201) @Header('Cache-Control', 'no-store') @bodyDoc(acceptNewSchema)
  async acceptNew(@Req() r: RequestContext, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) { await this.throttle.consume(RATE_LIMITS.invitationAcceptIp, r.ip); const input = parseInput(acceptNewSchema, body); return authResponse(await this.users.acceptNew(input.token, input.password), input.client, reply); }
  @Post('accept-existing') @HttpCode(200) @Header('Cache-Control', 'no-store') @UseGuards(AccessGuard) @ApiBearerAuth() @bodyDoc(previewSchema)
  async acceptExisting(@Req() r: RequestContext, @Body() body: unknown) { await this.throttle.consume(RATE_LIMITS.invitationAcceptIp, r.ip); return this.users.acceptExisting(parseInput(previewSchema, body).token, r.userId!); }
}
```

Em `backend/src/users/users.module.ts`, troque a linha 6 por:

```ts
import { ThrottleModule } from '../common/throttle.module.js';
```

e a linha 8 por:

```ts
@Module({ imports: [AuthModule, AccountsModule, EmailsModule, ThrottleModule], controllers: [UsersController, InvitationAcceptanceController], providers: [UsersService], exports: [UsersService] })
```

Apague o arquivo `backend/src/users/invitation-throttle.service.ts`.

Substitua o conteúdo inteiro de `backend/src/jobs/invitation-expiry-worker.service.ts` por (sai a limpeza de `invitation_request_limits`; os contadores de convite passam a ser limpos por `PublicLimitsCleanupWorkerService`):

```ts
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { UsersService } from '../users/users.service.js';
@Injectable()
export class InvitationExpiryWorkerService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | null = null;
  private stopping = false;
  private readonly logger = new Logger(InvitationExpiryWorkerService.name);
  constructor(@Inject(UsersService) private readonly users: UsersService) {}
  onApplicationBootstrap() { this.tick(); this.timer = setInterval(() => this.tick(), 60_000); }
  private tick() {
    if (this.running || this.stopping) return;
    this.running = this.users.expireDue().then(() => undefined).catch(() => { this.logger.error({ event: 'invitation_expiry_failed' }); }).finally(() => { this.running = null; });
  }
  async onModuleDestroy() { this.stopping = true; if (this.timer) clearInterval(this.timer); await this.running; }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/invitation-throttle-characterization.test.ts tests/users-service-characterization.test.ts`
Expected: PASS nos 2 arquivos (3 testes no primeiro).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.
Run (raiz): `git grep -n "InvitationThrottleService\|invitation_request_limits" -- backend/src`. Expected: nenhuma linha.

### E2.T4: Migração 0076, remove `invitation_request_limits`

**Files:**
- Modify: `backend/database/src/schema.ts:132` (remove só a linha de `invitationRequestLimits`)
- Create (gerado): `backend/database/drizzle/0076_drop_invitation_request_limits.sql` + `backend/database/drizzle/meta/0076_snapshot.json` + entrada no `meta/_journal.json`
- Test: `backend/tests/security-migrations.test.ts` (criar; cresce em E3, E4 e E5)

- [ ] **Step 1: Escrever o teste que falha**

Crie `backend/tests/security-migrations.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { createTestDatabase } from './helpers/crm-test-env.js';

/** Plan Endurecimento: estado do schema depois de todas as migrações. Não depende da numeração (0076 a 0079 neste plano). */
let env: Awaited<ReturnType<typeof createTestDatabase>>;
beforeAll(async () => { env = await createTestDatabase('security_mig'); await env.migrate(); }, 90_000);
afterAll(async () => { await env?.drop(); });

const regclass = async (name: string) => (await env.db.execute<{ oid: string | null }>(sql`select to_regclass(${name})::text as oid`))[0].oid;

describe('E2: limitador único (Spec Endurecimento E2.2)', () => {
  it('invitation_request_limits não existe e public_request_limits continua', async () => {
    expect(await regclass('public.invitation_request_limits')).toBeNull();
    expect(await regclass('public.public_request_limits')).toBe('public_request_limits');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/security-migrations.test.ts`
Expected: FAIL com `expected 'invitation_request_limits' to be null`.

- [ ] **Step 3: Alterar o schema e gerar a migração**

1. Rode `git status --short backend/database` na raiz e confirme que a `0075_nero_nfse_followups.sql` (de outra funcionalidade) continua presente. **Não** altere nada dela.
2. Em `backend/database/src/schema.ts`, apague a linha que começa com `export const invitationRequestLimits = pgTable('invitation_request_limits'` (linha 132 no momento da escrita). Não mexa em mais nada do arquivo.
3. Em `backend/database/`: `npx drizzle-kit generate --name drop_invitation_request_limits`
4. Abra o arquivo gerado. O conteúdo esperado é exatamente:

```sql
DROP TABLE "invitation_request_limits" CASCADE;
```

Se o arquivo gerado contiver **qualquer outra instrução** (sinal de que o snapshot da 0075 alheia está desatualizado em relação ao `schema.ts`), apague os três artefatos gerados nesta etapa (o `.sql`, o `0076_snapshot.json` e a entrada nova do `_journal.json`, restaurando o journal à mão), **não** edite a 0075 e relate o bloqueio ao Arquiteto.

Reversão documentada (não executar): recriar a tabela vazia com `CREATE TABLE "invitation_request_limits" ("key" char(64) PRIMARY KEY NOT NULL, "started_at" timestamp with time zone NOT NULL, "count" integer NOT NULL); CREATE INDEX "invitation_request_limits_started_idx" ON "invitation_request_limits" USING btree ("started_at");`. Os contadores perdidos são passageiros (janela de 15 min).

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/security-migrations.test.ts tests/invitation-throttle-characterization.test.ts`
Expected: PASS nos 2 arquivos.

- [ ] **Step 5: Verificação**

Run (raiz): `npm run db:check`. Expected: sai sem apontar problemas ("Everything's fine").
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E2.T5: Kit de teste de autenticação

**Files:**
- Create: `backend/tests/helpers/auth-test-kit.ts`

Kit usado pelos testes de E2.T6 em diante. O seed já grava `emailVerifiedAt`, que passa a ser obrigatório na E5.

- [ ] **Step 1: Criar o kit**

```ts
import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import * as s from '@gestaonf/database/schema';
import type { AuthService } from '../../src/auth/auth.service.js';
import type { TestDb } from './crm-test-env.js';

export const AUTH_TEST_SECRET = 'auth-hardening-isolated-test-secret-32-chars';

let ipCounter = 0;
/** IP único por chamada (faixa de benchmark 198.18.0.0/15): cada teste usa contadores próprios no limitador. */
export function nextIp(): string {
  ipCounter += 1;
  return `198.18.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
}

/** Usuário com e-mail verificado e senha conhecida. */
export async function seedUserWithPassword(
  db: TestDb, auth: AuthService, input: { email?: string; password?: string; status?: 'ACTIVE' | 'INACTIVE' } = {},
) {
  const email = input.email ?? `${randomUUID()}@example.test`;
  const password = input.password ?? 'senha-correta-123';
  const [user] = await db.insert(s.users).values({ name: 'Pessoa de teste', email, emailVerifiedAt: new Date(), status: input.status ?? 'ACTIVE' }).returning();
  await db.insert(s.userCredentials).values({ userId: user.id, passwordHash: await auth.hashPassword(password) });
  return { userId: user.id, email, password };
}

/** Login como cliente mobile: os tokens voltam no corpo, sem depender do plugin de cookies. */
export function loginRequest(app: NestFastifyApplication, ip: string, email: string, password: string) {
  return app.inject({
    method: 'POST', url: '/auth/login',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    payload: { email, password, client: 'mobile' },
  });
}
```

- [ ] **Step 2: Verificação**

Run (raiz): `npm run backend:typecheck`
Expected: sem erros (o `tsconfig.json` do backend inclui `tests/**/*.ts`).

### E2.T6: Login e cadastro com limites e scrypt fictício

**Files:**
- Modify: `backend/src/auth/auth.module.ts` (arquivo inteiro, 8 linhas)
- Modify: `backend/src/auth/auth.service.ts:1-53,104-111`
- Modify: `backend/src/auth/auth.controller.ts:1-33`
- Test: `backend/tests/auth-login-throttle.test.ts` (criar)

- [ ] **Step 1: Escrever o teste que falha**

Crie `backend/tests/auth-login-throttle.test.ts`:

```ts
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AuthModule } from '../src/auth/auth.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import { createHttpApp, createTestDatabase } from './helpers/crm-test-env.js';
import { AUTH_TEST_SECRET, loginRequest, nextIp, seedUserWithPassword } from './helpers/auth-test-kit.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let auth: AuthService;
const rateLimited = { statusCode: 429, code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' };
const unknownEmail = () => `${randomUUID()}@example.test`;

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  env = await createTestDatabase('auth_throttle');
  await env.migrate();
  app = await createHttpApp(env.db, AuthModule);
  auth = app.get(AuthService);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('login (Spec Endurecimento E2.3)', () => {
  it('IP: 30 tentativas em 15 min; a 31ª dá 429 sem rodar o scrypt', async () => {
    const ip = nextIp();
    for (let i = 0; i < 30; i += 1) expect((await loginRequest(app, ip, unknownEmail(), 'qualquer-senha')).statusCode).toBe(401);
    const scrypt = vi.spyOn(auth, 'passwordMatches');
    const blocked = await loginRequest(app, ip, unknownEmail(), 'qualquer-senha');
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual(rateLimited);
    expect(scrypt).not.toHaveBeenCalled();
  }, 60_000);

  it('IP: o limite vem antes da validação (corpo inválido também conta)', async () => {
    const ip = nextIp();
    for (let i = 0; i < 30; i += 1) expect((await loginRequest(app, ip, 'nao-e-email', 'x')).statusCode).toBe(400);
    expect((await loginRequest(app, ip, 'nao-e-email', 'x')).statusCode).toBe(429);
  });

  it('IP+e-mail: 10 tentativas em 15 min; a 11ª dá 429 mesmo com a senha certa; outro IP entra', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const ip = nextIp();
    for (let i = 0; i < 10; i += 1) expect((await loginRequest(app, ip, user.email, 'senha-errada-000')).statusCode).toBe(401);
    expect((await loginRequest(app, ip, user.email, user.password)).statusCode).toBe(429);
    expect((await loginRequest(app, nextIp(), user.email, user.password)).statusCode).toBe(200);
  }, 60_000);

  it('login bem-sucedido zera o contador IP+e-mail', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const ip = nextIp();
    for (let i = 0; i < 9; i += 1) expect((await loginRequest(app, ip, user.email, 'senha-errada-000')).statusCode).toBe(401);
    expect((await loginRequest(app, ip, user.email, user.password)).statusCode).toBe(200);
    for (let i = 0; i < 10; i += 1) expect((await loginRequest(app, ip, user.email, 'senha-errada-000')).statusCode).toBe(401);
  }, 60_000);

  it('e-mail: 50 por hora somando IPs; vale também para e-mail inexistente', async () => {
    const email = unknownEmail();
    for (let i = 0; i < 50; i += 1) expect((await loginRequest(app, nextIp(), email, 'qualquer-senha')).statusCode).toBe(401);
    expect((await loginRequest(app, nextIp(), email, 'qualquer-senha')).statusCode).toBe(429);
  }, 90_000);

  it('resposta única e scrypt sempre: inexistente, inativo e senha errada', async () => {
    const active = await seedUserWithPassword(env.db, auth);
    const inactive = await seedUserWithPassword(env.db, auth, { status: 'INACTIVE' });
    const scrypt = vi.spyOn(auth, 'passwordMatches');
    const missing = await loginRequest(app, nextIp(), unknownEmail(), 'qualquer-senha');
    expect(scrypt).toHaveBeenLastCalledWith('qualquer-senha', null);
    const blocked = await loginRequest(app, nextIp(), inactive.email, inactive.password);
    expect(scrypt).toHaveBeenLastCalledWith(inactive.password, null);
    const wrong = await loginRequest(app, nextIp(), active.email, 'senha-errada-000');
    expect(scrypt).toHaveBeenLastCalledWith('senha-errada-000', expect.stringMatching(/^scrypt:/));
    expect(scrypt).toHaveBeenCalledTimes(3);
    for (const response of [missing, blocked, wrong]) expect(response.statusCode).toBe(401);
    expect(blocked.json()).toEqual(missing.json());
    expect(wrong.json()).toEqual(missing.json());
    expect(missing.json()).toMatchObject({ message: 'Credenciais inválidas' });
  }, 60_000);

  it('concorrência: 40 logins simultâneos do mesmo IP; exatamente 30 passam do limite', async () => {
    const ip = nextIp();
    const responses = await Promise.all(Array.from({ length: 40 }, () => loginRequest(app, ip, unknownEmail(), 'qualquer-senha')));
    expect(responses.filter((r) => r.statusCode === 429)).toHaveLength(10);
    expect(responses.filter((r) => r.statusCode === 401)).toHaveLength(30);
  }, 90_000);
});

describe('cadastro (Spec Endurecimento E2.4)', () => {
  const register = (ip: string) => app.inject({
    method: 'POST', url: '/auth/register', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    payload: { name: 'Pessoa nova', email: unknownEmail(), password: 'senha-correta-123', client: 'mobile' },
  });
  it('IP: 10 cadastros por hora; o 11º dá 429 antes do scrypt', async () => {
    const ip = nextIp();
    for (let i = 0; i < 10; i += 1) expect((await register(ip)).statusCode).toBe(201);
    const hash = vi.spyOn(auth, 'hashPassword');
    const blocked = await register(ip);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual(rateLimited);
    expect(hash).not.toHaveBeenCalled();
  }, 60_000);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/auth-login-throttle.test.ts`
Expected: FAIL. O primeiro teste falha com `passwordMatches does not exist` (o `vi.spyOn` recusa método inexistente) ou com o 31º pedido respondendo 401 em vez de 429. O teste de cadastro falha com `expected 201 to be 429`.

- [ ] **Step 3: Implementação mínima**

Substitua o conteúdo inteiro de `backend/src/auth/auth.module.ts` por:

```ts
import { Module } from '@nestjs/common';
import { ThrottleModule } from '../common/throttle.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AccessGuard, CompanyGuard } from './access.guard.js';
import { CompanyScopeGuard } from './company-scope.guard.js';

@Module({ imports: [ThrottleModule], controllers: [AuthController], providers: [AuthService, AccessGuard, CompanyGuard, CompanyScopeGuard], exports: [AuthService, AccessGuard, CompanyGuard, CompanyScopeGuard] })
export class AuthModule {}
```

Em `backend/src/auth/auth.service.ts`, substitua as linhas 1 a 53 (dos imports até o fim de `login`) por:

```ts
import { ConflictException, Inject, Injectable, UnauthorizedException, type OnModuleInit } from '@nestjs/common';
import { authSessions, userCredentials, users } from '@gestaonf/database/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { DatabaseService } from '../database/database.module.js';
import { isUniqueViolation } from '../common/validate.js';
import { RequestThrottleService } from '../common/request-throttle.service.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import type { z } from 'zod';
import type { loginSchema, registerSchema } from './auth.schemas.js';

const derivePassword = (password: string, salt: string, length: number) => new Promise<Buffer>((resolve, reject) => {
  scryptCallback(password, salt, length, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
    if (error) reject(error);
    else resolve(key);
  });
});
const ACCESS_SECONDS = 15 * 60;
const REFRESH_DAYS = 30;

@Injectable()
export class AuthService implements OnModuleInit {
  /** Hash fictício (Spec Endurecimento E2.3): o login sem credencial utilizável custa o mesmo scrypt do login real. */
  private dummyHash = '';

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService,
  ) {}

  async onModuleInit() {
    this.dummyHash = await this.hashPassword(randomBytes(32).toString('hex'));
  }

  private get jwtKey(): Uint8Array {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) throw new Error('JWT_SECRET deve ter pelo menos 32 caracteres');
    return new TextEncoder().encode(secret);
  }

  async register(input: z.infer<typeof registerSchema>) {
    const passwordHash = await this.hashPassword(input.password);
    try {
      const result = await this.database.db.transaction(async (tx) => {
        const [user] = await tx.insert(users).values({ name: input.name, email: input.email }).returning();
        await tx.insert(userCredentials).values({ userId: user.id, passwordHash });
        return { user: { id: user.id, name: user.name, email: user.email, avatarId: user.avatarId, profileVersion: user.profileVersion } };
      });
      return { ...result, ...(await this.issueTokens(result.user.id)) };
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('E-mail já cadastrado');
      throw error;
    }
  }

  /** Spec Endurecimento E2.3. O limite por IP é aplicado no controller, antes da validação. */
  async login(input: z.infer<typeof loginSchema>, ip: string) {
    const ipEmail = `${ip}:${input.email}`;
    await this.throttle.consume(RATE_LIMITS.loginIpEmail, ipEmail);
    await this.throttle.consume(RATE_LIMITS.loginEmail, input.email);
    const rows = await this.database.db.select({ user: users, credential: userCredentials }).from(users)
      .innerJoin(userCredentials, eq(userCredentials.userId, users.id)).where(eq(users.email, input.email)).limit(1);
    const record = rows[0];
    const stored = record && record.user.status === 'ACTIVE' ? record.credential.passwordHash : null;
    const valid = await this.passwordMatches(input.password, stored);
    if (!record || stored === null || !valid) throw new UnauthorizedException('Credenciais inválidas');
    await this.throttle.reset(RATE_LIMITS.loginIpEmail, ipEmail);
    return { user: { id: record.user.id, name: record.user.name, email: record.user.email, avatarId: record.user.avatarId, profileVersion: record.user.profileVersion }, ...(await this.issueTokens(record.user.id)) };
  }

  /** Sempre roda o scrypt. Sem credencial utilizável (inexistente, inativo, sem senha), compara com o hash fictício e devolve false. */
  async passwordMatches(password: string, stored: string | null): Promise<boolean> {
    if (stored === null) {
      if (!this.dummyHash) this.dummyHash = await this.hashPassword(randomBytes(32).toString('hex'));
      await this.verifyPassword(password, this.dummyHash);
      return false;
    }
    return this.verifyPassword(password, stored);
  }
```

O restante do arquivo (`me`, `verifyAccess`, `refresh`, `logout`, `issueTokens`, `hashToken`, `hashPassword`, `verifyPassword`) **não muda** nesta tarefa.

Em `backend/src/auth/auth.controller.ts`, substitua as linhas 1 a 33 (dos imports até o fim de `login`) por:

```ts
import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../common/validate.js';
import { allowedWebOrigins } from '../common/origins.js';
import { RequestThrottleService } from '../common/request-throttle.service.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { AccessGuard, type RequestContext } from './access.guard.js';
import { AuthService } from './auth.service.js';
import { loginSchema, refreshSchema, registerSchema, type ClientType } from './auth.schemas.js';
import { authResponse } from './auth-response.js';

@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService,
  ) {}

  @Post('register')
  @ApiOperation({ summary: 'Cria a conta do usuário; a empresa é cadastrada depois' })
  @ApiBody({ schema: z.toJSONSchema(registerSchema, { io: 'input' }) as Record<string, unknown> })
  async register(@Body() body: unknown, @Req() request: RequestContext, @Res({ passthrough: true }) reply: FastifyReply) {
    // Spec Endurecimento E2.4: limite antes da validação e do scrypt.
    await this.throttle.consume(RATE_LIMITS.registerIp, request.ip);
    const input = parseInput(registerSchema, body);
    const result = await this.auth.register(input);
    return this.respond(result, input.client, reply);
  }

  @Post('login')
  @HttpCode(200)
  @ApiBody({ schema: z.toJSONSchema(loginSchema, { io: 'input' }) as Record<string, unknown> })
  async login(@Body() body: unknown, @Req() request: RequestContext, @Res({ passthrough: true }) reply: FastifyReply) {
    // Spec Endurecimento E2.3: o limite por IP vem antes da validação; os demais, antes da consulta e do scrypt.
    await this.throttle.consume(RATE_LIMITS.loginIp, request.ip);
    const input = parseInput(loginSchema, body);
    const result = await this.auth.login(input, request.ip);
    return this.respond(result, input.client, reply);
  }
```

As rotas `refresh`, `logout` e `me` e os métodos privados `respond` e `assertWebOrigin` (linhas 35 a 76 originais) **não mudam**.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/auth-login-throttle.test.ts`
Expected: PASS (8 testes; o arquivo leva alguns segundos por causa do scrypt real).

- [ ] **Step 5: Verificação**

Run (em `backend/`): `npx vitest run tests/users-service-characterization.test.ts tests/crm-forms-routes.test.ts tests/request-throttle.test.ts`
Expected: PASS. Esses arquivos usam `AuthService.issueTokens`, e `AuthModule` agora importa `ThrottleModule`.
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E2.T7: Limite por usuário nas rotas caras

**Files:**
- Modify: `backend/src/reports/reports.controller.ts:16,21-39`
- Modify: `backend/src/reports/reports-overview.controller.ts:25-29,40-55`
- Modify: `backend/src/reports/reports.module.ts:1-9`
- Modify: `backend/src/fiscal/nfse.controller.ts:19-22,33-47,62-67`
- Modify: `backend/src/fiscal/nfse-xml-export.controller.ts:17-19,25-29`
- Modify: `backend/src/fiscal/fiscal.module.ts` (só um import e o array `imports` da linha 23; o arquivo tem alteração alheia no working tree)
- Modify: `backend/src/crm/proposals.controller.ts:21-23,64-68`
- Test: `backend/tests/user-rate-limits.test.ts` (criar)
- Modify (teste): `backend/tests/nfse-xml-export.test.ts:193` e `backend/tests/accountant-xml-delivery.test.ts:189` (acrescentar `ThrottleModule` aos módulos de teste)

- [ ] **Step 1: Escrever o teste que falha**

Os controllers reais entram num módulo de teste com serviços substituídos que respondem 404, seguindo o padrão de `tests/nfse-xml-export.test.ts:193-194`. O limite roda antes de qualquer trabalho, então os pedidos abaixo do teto respondem 404 ou 400 e o pedido seguinte responde 429.

```ts
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module, NotFoundException } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthModule } from '../src/auth/auth.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import { ThrottleModule } from '../src/common/throttle.module.js';
import { USER_RATE_LIMITS, type UserLimitedOperation } from '../src/common/rate-limits.js';
import { ReportsController } from '../src/reports/reports.controller.js';
import { ReportsOverviewController } from '../src/reports/reports-overview.controller.js';
import { ReportsReadService } from '../src/reports/reports-read.service.js';
import { ReportsCsvService } from '../src/reports/reports-csv.service.js';
import { ReportsPdfService } from '../src/reports/reports-pdf.service.js';
import { NfseController } from '../src/fiscal/nfse.controller.js';
import { NfsePreviewService } from '../src/fiscal/nfse-preview.service.js';
import { NfseIssuanceService } from '../src/fiscal/nfse-issuance.service.js';
import { NfseDocumentActionsService } from '../src/fiscal/nfse-document-actions.service.js';
import { NfseReadinessService } from '../src/fiscal/nfse-readiness.service.js';
import { NfseXmlExportController } from '../src/fiscal/nfse-xml-export.controller.js';
import { NfseXmlExportService } from '../src/fiscal/nfse-xml-export.service.js';
import { AccountantXmlDeliveryService } from '../src/fiscal/accountant-xml-delivery.service.js';
import { ProposalsController } from '../src/crm/proposals.controller.js';
import { ProposalsService } from '../src/crm/proposals.service.js';
import { ProposalReadService } from '../src/crm/proposal-read.service.js';
import { ProposalDocumentService } from '../src/crm/proposal-document.service.js';
import { createHttpApp, createTestDatabase, seedCompany, seedMember } from './helpers/crm-test-env.js';
import { AUTH_TEST_SECRET } from './helpers/auth-test-kit.js';

const notFound = async () => { throw new NotFoundException('stub'); };

@Module({
  imports: [AuthModule, ThrottleModule],
  controllers: [ReportsController, ReportsOverviewController, NfseController, NfseXmlExportController, ProposalsController],
  providers: [
    { provide: ReportsReadService, useValue: {} },
    { provide: ReportsCsvService, useValue: { create: notFound, createOverview: notFound } },
    { provide: ReportsPdfService, useValue: { create: notFound, createOverview: notFound } },
    { provide: NfsePreviewService, useValue: { create: notFound, get: notFound } },
    { provide: NfseIssuanceService, useValue: { activeDocumentsForPdf: notFound } },
    { provide: NfseDocumentActionsService, useValue: {} },
    { provide: NfseReadinessService, useValue: {} },
    { provide: NfseXmlExportService, useValue: { openDownload: notFound, summary: notFound } },
    { provide: AccountantXmlDeliveryService, useValue: {} },
    { provide: ProposalsService, useValue: {} },
    { provide: ProposalReadService, useValue: {} },
    { provide: ProposalDocumentService, useValue: { pdf: notFound } },
  ],
})
class ExpensiveRoutesFeature {}

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let seed: Awaited<ReturnType<typeof seedCompany>>;

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  env = await createTestDatabase('user_limits');
  await env.migrate();
  app = await createHttpApp(env.db, ExpensiveRoutesFeature);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });

async function headersFor(userId: string, companyId: string) {
  const { accessToken } = await app.get(AuthService).issueTokens(userId);
  return { authorization: `Bearer ${accessToken}`, 'x-company-id': companyId, 'content-type': 'application/json', 'idempotency-key': randomUUID() };
}

type Route = { method: 'GET' | 'POST'; url: () => string; payload?: object };
const id = () => randomUUID();
const cases: [UserLimitedOperation, Route[]][] = [
  ['report-pdf', [{ method: 'GET', url: () => '/reports/customers/pdf' }, { method: 'GET', url: () => '/reports/overview/customers/pdf?companies=all' }]],
  ['report-csv', [{ method: 'GET', url: () => '/reports/customers.csv' }, { method: 'GET', url: () => '/reports/service-catalog.csv' }, { method: 'GET', url: () => '/reports/overview/customers/csv?companies=all' }]],
  ['nfse-preview', [{ method: 'POST', url: () => `/sales/${id()}/nfse/preview`, payload: {} }]],
  ['nfse-pdf', [{ method: 'GET', url: () => `/fiscal/nfse/previews/${id()}/pdf` }, { method: 'GET', url: () => `/sales/${id()}/nfse/pdf` }]],
  ['xml-export', [{ method: 'GET', url: () => '/fiscal/nfse/xml-export?year=2026&month=11' }]],
  ['proposal-pdf', [{ method: 'GET', url: () => `/crm/proposals/${id()}/pdf` }]],
];

describe('limite por usuário nas rotas caras (Spec Endurecimento E2.5)', () => {
  it.each(cases)('%s: as rotas da operação dividem o mesmo teto; acima dele, 429', async (operation, routes) => {
    seed = await seedCompany(env.db);
    const headers = await headersFor(seed.ownerId, seed.companyId);
    const call = (route: Route) => app.inject({ method: route.method, url: route.url(), headers, ...(route.payload ? { payload: route.payload } : {}) });
    const { maximum } = USER_RATE_LIMITS[operation];
    for (let i = 0; i < maximum; i += 1) expect((await call(routes[i % routes.length])).statusCode, `${operation} #${i + 1}`).not.toBe(429);
    for (const route of routes) {
      const blocked = await call(route);
      expect(blocked.statusCode, `${operation} ${route.url()}`).toBe(429);
      expect(blocked.json()).toMatchObject({ code: 'RATE_LIMITED' });
    }
  }, 60_000);

  it('o teto de um usuário não afeta outro usuário da mesma empresa', async () => {
    seed = await seedCompany(env.db);
    const member = await seedMember(env.db, seed, 'COLLABORATOR', ['reports.access', 'reports.export', 'customers.export']);
    const owner = await headersFor(seed.ownerId, seed.companyId);
    for (let i = 0; i < USER_RATE_LIMITS['report-pdf'].maximum; i += 1) await app.inject({ method: 'GET', url: '/reports/customers/pdf', headers: owner });
    expect((await app.inject({ method: 'GET', url: '/reports/customers/pdf', headers: owner })).statusCode).toBe(429);
    expect((await app.inject({ method: 'GET', url: '/reports/customers/pdf', headers: await headersFor(member, seed.companyId) })).statusCode).not.toBe(429);
  }, 60_000);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/user-rate-limits.test.ts`
Expected: FAIL nos 7 testes com `expected 404 to be 429` (ou 400, conforme a validação de cada rota): hoje não há limite por usuário.

- [ ] **Step 3: Implementação mínima**

Em todas as rotas abaixo, a **primeira linha** do handler passa a ser `await this.throttle.consumeForUser(<request>.userId!, '<operação>');`. Os guards (`AccessGuard`, `CompanyGuard`, `CompanyScopeGuard`) já autenticaram e autorizaram antes do handler.

**`backend/src/reports/reports.controller.ts`**
- Acrescente o import depois da linha 10: `import { RequestThrottleService } from '../common/request-throttle.service.js';`
- Troque o construtor (linha 16) por:

```ts
  constructor(@Inject(ReportsReadService) private readonly reader:ReportsReadService,@Inject(ReportsCsvService) private readonly csv:ReportsCsvService,@Inject(ReportsPdfService) private readonly pdf:ReportsPdfService,@Inject(RequestThrottleService) private readonly throttle:RequestThrottleService) {}
```

- Troque os handlers `customersCsv`, `servicesCsv` e `pdfReport` (linhas 21 a 40, incluindo os decorators) por:

```ts
  @Get('customers.csv')
  @RequirePermission('customers.export')
  @ApiOperation({summary:'Exporta todos os clientes filtrados, até 50 mil registros'})
  async customersCsv(@Req() r:RequestContext,@Query() query:unknown,@Res() reply:FastifyReply) {
    await this.throttle.consumeForUser(r.userId!,'report-csv');
    const stream=await this.csv.create(r.actor!,'customers',parseInput(reportFiltersSchema,query),routeEntry(r));
    return reply.header('Content-Type','text/csv; charset=utf-8').header('Cache-Control','private, no-store').header('Content-Disposition','attachment; filename="clientes.csv"').send(stream);
  }
  @Get('service-catalog.csv')
  @RequirePermission('reports.export')
  async servicesCsv(@Req() r:RequestContext,@Query() query:unknown,@Res() reply:FastifyReply) {
    await this.throttle.consumeForUser(r.userId!,'report-csv');
    const stream=await this.csv.create(r.actor!,'service-catalog',parseInput(reportFiltersSchema,query),routeEntry(r));
    return reply.header('Content-Type','text/csv; charset=utf-8').header('Cache-Control','private, no-store').header('Content-Disposition','attachment; filename="servicos.csv"').send(stream);
  }
  @Get(':type/pdf')
  @RequireAnyPermission(['reports.export', 'customers.export'])
  @ApiOperation({summary:'Gera o PDF do relatório com todos os registros filtrados'})
  async pdfReport(@Req() r:RequestContext,@Param('type') type:unknown,@Query() query:unknown,@Res() reply:FastifyReply) {
    await this.throttle.consumeForUser(r.userId!,'report-pdf');
    const file=await this.pdf.create(r.actor!,parseInput(reportTypeSchema,type),parseInput(reportFiltersSchema,query),routeEntry(r));
    return reply.header('Content-Type','application/pdf').header('Cache-Control','private, no-store').header('Content-Disposition',`attachment; filename="${file.filename}"`).send(file.buffer);
  }
```

**`backend/src/reports/reports-overview.controller.ts`**
- Acrescente o import depois da linha 11: `import { RequestThrottleService } from '../common/request-throttle.service.js';`
- Troque o construtor (linhas 25 a 29) por:

```ts
  constructor(
    @Inject(ReportsReadService) private readonly reader: ReportsReadService,
    @Inject(ReportsCsvService) private readonly csv: ReportsCsvService,
    @Inject(ReportsPdfService) private readonly pdf: ReportsPdfService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService,
  ) {}
```

- Em `csvReport` (linha 42), insira como primeira linha do corpo: `    await this.throttle.consumeForUser(request.userId!, 'report-csv');`
- Em `pdfReport` (linha 52), insira como primeira linha do corpo: `    await this.throttle.consumeForUser(request.userId!, 'report-pdf');`

**`backend/src/reports/reports.module.ts`**
- Acrescente o import depois da linha 3: `import { ThrottleModule } from '../common/throttle.module.js';`
- Troque a linha 9 por:

```ts
@Module({imports:[AuthModule,CrmModule,ThrottleModule],controllers:[ReportsController,ReportsOverviewController],providers:[ReportsReadService,ReportsCsvService,ReportsPdfService],exports:[ReportsReadService,ReportsPdfService]})
```

**`backend/src/fiscal/nfse.controller.ts`**
- Acrescente o import depois da linha 12: `import { RequestThrottleService } from '../common/request-throttle.service.js';`
- Troque o construtor (linhas 20 a 22) por:

```ts
  constructor(@Inject(NfsePreviewService) private readonly previews: NfsePreviewService, @Inject(NfseIssuanceService) private readonly issuance: NfseIssuanceService,
    @Inject(NfseDocumentActionsService) private readonly actions: NfseDocumentActionsService,
    @Inject(NfseReadinessService) private readonly readiness: NfseReadinessService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService) {}
```

- Troque o handler `preview` (linhas 33 a 37) por:

```ts
  @Post('sales/:saleId/nfse/preview')
  @RequireAnyPermission(['sales.nfse_issue', 'sales.nfse_edit'])
  async preview(@Req() req: RequestContext, @Param('saleId') saleId: string, @Headers('idempotency-key') key: string, @Body() body: unknown) {
    await this.throttle.consumeForUser(req.userId!, 'nfse-preview');
    return this.previews.create(req.companyId!, req.userId!, parseInput(nfseIdSchema, saleId), parseInput(nfseIdSchema, key), parseInput(nfsePreviewSchema, body));
  }
```

- Em `pdf` (`fiscal/nfse/previews/:id/pdf`, linha 45) e em `salePdf` (`sales/:saleId/nfse/pdf`, linha 64), insira como primeira linha do corpo: `    await this.throttle.consumeForUser(req.userId!, 'nfse-pdf');`

**`backend/src/fiscal/nfse-xml-export.controller.ts`**
- Acrescente o import depois da linha 10: `import { RequestThrottleService } from '../common/request-throttle.service.js';`
- Troque o construtor (linhas 18 e 19) por:

```ts
  constructor(@Inject(NfseXmlExportService) private readonly exports: NfseXmlExportService,
    @Inject(AccountantXmlDeliveryService) private readonly deliveries: AccountantXmlDeliveryService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService) {}
```

- Em `download` (linha 27), insira como primeira linha do corpo: `    await this.throttle.consumeForUser(req.userId!, 'xml-export');`

**`backend/src/fiscal/fiscal.module.ts`** (edição pontual; não toque no resto do arquivo)
- Acrescente o import depois da linha 21: `import { ThrottleModule } from '../common/throttle.module.js';`
- Na linha 23, troque `imports: [AuthModule, FilesModule, EmailsModule]` por `imports: [AuthModule, FilesModule, EmailsModule, ThrottleModule]`.

**`backend/src/crm/proposals.controller.ts`**
- Acrescente o import depois da linha 12: `import { RequestThrottleService } from '../common/request-throttle.service.js';`
- Troque o construtor (linhas 21 a 22) por:

```ts
  constructor(@Inject(ProposalsService) private readonly proposals: ProposalsService, @Inject(ProposalReadService) private readonly read: ProposalReadService,
    @Inject(ProposalDocumentService) private readonly documents: ProposalDocumentService, @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService) {}
```

- No handler `pdf` (`proposals/:id/pdf`), insira como primeira linha do corpo: `    await this.throttle.consumeForUser(r.userId!, 'proposal-pdf');`

**Testes com módulo próprio que montam `NfseXmlExportController`** (o controller agora injeta `RequestThrottleService`, e `AuthModule` não o reexporta):
- `backend/tests/nfse-xml-export.test.ts:193`: troque `imports: [AuthModule]` por `imports: [AuthModule, ThrottleModule]` e acrescente aos imports do arquivo `import { ThrottleModule } from '../src/common/throttle.module.js';`.
- `backend/tests/accountant-xml-delivery.test.ts:189`: troque `imports: [AuthModule, EmailsModule]` por `imports: [AuthModule, EmailsModule, ThrottleModule]` e acrescente o mesmo import.

O `CrmModule` já importa `ThrottleModule` desde E2.T2.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/user-rate-limits.test.ts`
Expected: PASS (7 testes).

- [ ] **Step 5: Verificação**

Run (em `backend/`): `npx vitest run tests/nfse-xml-export.test.ts tests/accountant-xml-delivery.test.ts tests/crm-proposals-intx.test.ts tests/crm-forms-routes.test.ts`
Expected: PASS nos 4 arquivos.
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E2.T8: Fechamento da E2

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Suíte, typecheck e schema**

Run (raiz): `npm run backend:test`
Expected: verde. Falhas que já existiam antes da etapa, em arquivos alheios, são registradas no relatório e não são corrigidas aqui.

Run (raiz): `npm run backend:typecheck`
Expected: sem erros.

Run (raiz): `npm run db:check`
Expected: sem problemas.

Run (raiz): `npm run frontend:typecheck`
Expected: sem erros. A E2 não altera o frontend; o 429 do convite já é exibido por `readError` em `frontend/src/api/client.ts:319-327`.

- [ ] **Step 2: Varreduras**

Run (raiz): `git grep -n "public_rate_limited\|InvitationThrottleService\|invitation_request_limits" -- backend/src backend/tests`
Expected: nenhuma linha.

Run (raiz): `git grep -n "consumeForUser" -- backend/src`
Expected: 11 linhas: 10 chamadas em controllers mais a definição em `backend/src/common/request-throttle.service.ts`. As chamadas são:
- `report-csv` em `customersCsv`, `servicesCsv` e `csvReport`;
- `report-pdf` nos dois `pdfReport`;
- `nfse-preview` em `preview`;
- `nfse-pdf` em `pdf` e `salePdf`;
- `xml-export` em `download`;
- `proposal-pdf` em `pdf`.

Confira a lista nominalmente, não só o número.

- [ ] **Step 3: Critérios de aceite da E2 (Spec 7.3)**

- [ ] Os limites da seção E2 valem com os números definidos (`tests/request-throttle.test.ts`, teste "números da Spec").
- [ ] O scrypt nunca roda depois de um 429: login e cadastro (`tests/auth-login-throttle.test.ts`).
- [ ] O login executa o scrypt para usuário inexistente (hash fictício) e responde igual para inexistente, inativo e senha errada.
- [ ] `invitation_request_limits` não existe (`tests/security-migrations.test.ts`) e os convites mantêm os limites (`tests/invitation-throttle-characterization.test.ts`).
- [ ] As rotas caras respondem 429 acima do teto, só para aquele usuário (`tests/user-rate-limits.test.ts`).
- [ ] A caracterização das fronteiras continua verde: CORS, Origin nas escritas por cookie, refresh e logout, HMAC dos webhooks e `no-store` em `/public/*` (`tests/security-boundaries-characterization.test.ts`).


---

## Etapa E3. Sessões, troca de senha e encerrar sessões

Objetivo da etapa:
- `users.auth_version` vira um ponto único de revogação. O access token carrega `ver` e a sessão grava a versão.
- `AuthService.revokeAllAndBump` é a primitiva usada pela troca de senha, por "encerrar sessões nos outros dispositivos" e, na E4, pela redefinição.
- O módulo `account-access` é criado nesta etapa (decisão de plano registrada no cabeçalho), com `@Controller('auth')`.
- Meu Perfil ganha a seção "Segurança".
- Migração: 0077.

Também nasce aqui `backend/src/auth/password-policy.ts` com `newPasswordSchema` (12 a 128 caracteres), a regra única da nova senha, usada por E3, E4 e E5. A tarefa opcional X2 só acrescenta a lista de senhas comuns a esse schema. Por isso E4 e E5 não dependem de X2, e X2 não depende de E4 nem de E5. Atualize o mapa de arquivos: `password-policy.ts` é criado na E3, e não na X2.

### E3.T1: Migração 0077, versão de autenticação e data da troca de senha

**Files:**
- Modify: `backend/database/src/schema.ts`, tabelas `users` (bloco `export const users = pgTable(`), `user_credentials` e `auth_sessions`
- Create (gerado): `backend/database/drizzle/0077_auth_version.sql` + `meta/0077_snapshot.json` + entrada no `meta/_journal.json`
- Modify: `backend/tests/helpers/crm-test-env.ts:64,85` (inserts em `users` por SQL explícito; correção registrada durante a escrita da E5)
- Test: `backend/tests/security-migrations.test.ts` (acrescentar)

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/security-migrations.test.ts`, acrescente aos imports `import { violatedConstraint } from '../src/common/validate.js';` e, ao final do arquivo:

```ts
const columns = async (table: string) => (await env.db.execute<{ column_name: string; is_nullable: string; column_default: string | null }>(
  sql`select column_name, is_nullable, column_default from information_schema.columns where table_schema = 'public' and table_name = ${table}`));

describe('E3: versão de autenticação (Spec Endurecimento E3.1)', () => {
  it('users.auth_version e auth_sessions.auth_version: integer NOT NULL DEFAULT 1', async () => {
    for (const table of ['users', 'auth_sessions']) {
      const column = (await columns(table)).find((c) => c.column_name === 'auth_version');
      expect(column, table).toMatchObject({ is_nullable: 'NO', column_default: '1' });
    }
  });
  it('users_auth_version_chk recusa zero', async () => {
    const [user] = await env.db.execute<{ id: string }>(sql`insert into users (name, email) values ('Versão', ${`versao-${Date.now()}@example.test`}) returning id`);
    const failure = await env.db.execute(sql`update users set auth_version = 0 where id = ${user.id}`).then(() => null, (error: unknown) => violatedConstraint(error));
    expect(failure).toBe('users_auth_version_chk');
  });
  it('user_credentials.password_changed_at aceita nulo', async () => {
    const column = (await columns('user_credentials')).find((c) => c.column_name === 'password_changed_at');
    expect(column).toMatchObject({ is_nullable: 'YES' });
  });
});
```

Observação: o `insert into users` acima não informa `email_verified_at`. Na E5, quando a coluna virar NOT NULL, esse insert passa a informar `email_verified_at` (ajuste descrito na E5).

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/security-migrations.test.ts`
Expected: FAIL nos 3 testes novos (por exemplo, `expected undefined to match object { is_nullable: 'NO', … }`).

- [ ] **Step 3: Alterar o schema e gerar a migração**

1. Na raiz, rode `git status --short backend/database` e confirme que a 0075 alheia continua intocada.
2. Em `backend/database/src/schema.ts`, faça só estas edições.
   - No bloco `export const users = pgTable(`, acrescente a coluna depois de `status: varchar('status', { length: 16 }).default('ACTIVE').notNull(),`:

```ts
    authVersion: integer('auth_version').default(1).notNull(),
```

   - Na lista de restrições do mesmo bloco, depois de `check('users_status_chk', sql\`${table.status} IN ('ACTIVE', 'INACTIVE')\`),`, acrescente:

```ts
    check('users_auth_version_chk', sql`${table.authVersion} > 0`),
```

   - Em `export const userCredentials = pgTable('user_credentials', {`, acrescente depois de `passwordHash: text('password_hash').notNull(),`:

```ts
  passwordChangedAt: timestamp('password_changed_at', { withTimezone: true }),
```

   - Em `export const authSessions = pgTable(`, acrescente depois de `revokedAt: timestamp('revoked_at', { withTimezone: true }),`:

```ts
    authVersion: integer('auth_version').default(1).notNull(),
```

3. Em `backend/database/`, rode `npx drizzle-kit generate --name auth_version`.
4. Confira o SQL gerado. Ele deve conter exatamente estas quatro instruções (a ordem pode variar), e nada mais:

```sql
ALTER TABLE "auth_sessions" ADD COLUMN "auth_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_credentials" ADD COLUMN "password_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "auth_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_auth_version_chk" CHECK ("users"."auth_version" > 0);
```

   Se houver qualquer outra instrução, siga o mesmo procedimento de bloqueio de E2.T4: desfaça só os artefatos desta migração e relate.

   As linhas existentes recebem 1 pelo DEFAULT. As sessões e os usuários atuais ficam coerentes, porque a versão inicial é a mesma.

- [ ] **Step 3b: Seeds de teste por SQL explícito em `users`**

O Drizzle lista no insert todas as colunas do schema (`insert into "users" ("id","name","email","auth_version","email_verified_at") values (default,$1,$2,default,default)`). Depois desta migração, os testes que param o banco numa migração antiga falham com "column auth_version does not exist": `company-settings-migration` (para na 73), `crm-forms-drop-help-migration` (55), `crm-forms-schema` (53) e `simples-total-tax-migration` (74).

Em `backend/tests/helpers/crm-test-env.ts`, troque a linha 64 (em `seedCompany`):

```ts
  const [user] = await db.insert(s.users).values({ name: 'Titular', email: `${randomUUID()}@example.test` }).returning();
```

por:

```ts
  // SQL explícito, como em companies: o Drizzle listaria colunas que não existem nas migrations antigas usadas por alguns testes.
  const [user] = await db.execute<{ id: string }>(sql`INSERT INTO users (name, email, email_verified_at) VALUES ('Titular', ${`${randomUUID()}@example.test`}, now()) RETURNING id`);
```

E troque a linha 85 (em `seedMember`):

```ts
  const [user] = await db.insert(s.users).values({ name: 'Membro', email: `${randomUUID()}@example.test` }).returning();
```

por:

```ts
  const [user] = await db.execute<{ id: string }>(sql`INSERT INTO users (name, email, email_verified_at) VALUES ('Membro', ${`${randomUUID()}@example.test`}, now()) RETURNING id`);
```

A coluna `email_verified_at` existe desde a 0021, então o mesmo texto vale antes e depois da E5 (a E5.T3 manda chegar a este texto; se esta correção já foi aplicada, aquele passo não muda nada).

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/security-migrations.test.ts tests/company-settings-migration.test.ts tests/crm-forms-drop-help-migration.test.ts tests/crm-forms-schema.test.ts tests/simples-total-tax-migration.test.ts`
Expected: PASS em todos (4 testes em `security-migrations.test.ts`).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run db:check`. Expected: sem problemas.
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.


### E3.T2: Versão no token, na sessão e na renovação; primitiva `revokeAllAndBump`

**Files:**
- Modify: `backend/src/auth/auth.service.ts` (`verifyAccess`, `refresh`, `issueTokens`; novos `AuthTx` e `revokeAllAndBump`; import de `sql`)
- Test: `backend/tests/auth-sessions.test.ts` (criar)

Pontos de controle (Spec E3.2): `issueTokens` grava a versão no token e na sessão; `verifyAccess` e `refresh` recusam versão diferente da atual. `revokeAllAndBump` é a única forma de incrementar a versão.

Chamador existente afetado: `backend/src/users/users.service.ts:296` passa `tx` a `issueTokens`. O tipo do parâmetro passa de `Pick<…, 'insert'>` para `Pick<…, 'insert' | 'select'>`, e a transação do Drizzle satisfaz os dois. O usuário recém-criado nessa transação é visível ao `select` da própria transação.

- [ ] **Step 1: Escrever o teste que falha**

Crie `backend/tests/auth-sessions.test.ts`:

```ts
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { SignJWT, decodeJwt } from 'jose';
import { and, eq, isNull } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { AuthModule } from '../src/auth/auth.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import { createHttpApp, createTestDatabase } from './helpers/crm-test-env.js';
import { AUTH_TEST_SECRET, seedUserWithPassword } from './helpers/auth-test-kit.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let auth: AuthService;

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  env = await createTestDatabase('auth_sessions');
  await env.migrate();
  app = await createHttpApp(env.db, AuthModule);
  auth = app.get(AuthService);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });

const me = (accessToken: string) => app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${accessToken}` } });
const refresh = (refreshToken: string) => app.inject({
  method: 'POST', url: '/auth/refresh', headers: { 'content-type': 'application/json' }, payload: { refreshToken },
});
const activeSessions = (userId: string) => env.db.select().from(s.authSessions)
  .where(and(eq(s.authSessions.userId, userId), isNull(s.authSessions.revokedAt)));

describe('versão de autenticação (Spec Endurecimento E3.2)', () => {
  it('access token sem o claim ver dá 401', async () => {
    const { userId } = await seedUserWithPassword(env.db, auth);
    const legacy = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId)
      .setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime('900s')
      .sign(new TextEncoder().encode(AUTH_TEST_SECRET));
    expect((await me(legacy)).statusCode).toBe(401);
  });

  it('issueTokens grava ver no token e a mesma versão na sessão', async () => {
    const { userId } = await seedUserWithPassword(env.db, auth);
    const tokens = await auth.issueTokens(userId);
    expect(decodeJwt(tokens.accessToken).ver).toBe(1);
    const [session] = await activeSessions(userId);
    expect(session.authVersion).toBe(1);
    expect((await me(tokens.accessToken)).statusCode).toBe(200);
  });

  it('revokeAllAndBump incrementa a versão e derruba access e refresh antigos', async () => {
    const { userId } = await seedUserWithPassword(env.db, auth);
    const old = await auth.issueTokens(userId);
    const other = await auth.issueTokens(userId);
    const version = await env.db.transaction((tx) => auth.revokeAllAndBump(tx, userId));
    expect(version).toBe(2);
    expect(await activeSessions(userId)).toHaveLength(0);
    expect((await me(old.accessToken)).statusCode).toBe(401);
    expect((await me(other.accessToken)).statusCode).toBe(401);
    expect((await refresh(old.refreshToken)).statusCode).toBe(401);
    expect((await refresh(other.refreshToken)).statusCode).toBe(401);

    const fresh = await auth.issueTokens(userId);
    expect(decodeJwt(fresh.accessToken).ver).toBe(2);
    expect((await me(fresh.accessToken)).statusCode).toBe(200);
  });

  it('refresh recusa a sessão de versão antiga mesmo sem revoked_at', async () => {
    const { userId } = await seedUserWithPassword(env.db, auth);
    const old = await auth.issueTokens(userId);
    await env.db.update(s.users).set({ authVersion: 2 }).where(eq(s.users.id, userId));
    expect((await refresh(old.refreshToken)).statusCode).toBe(401);
  });

  it('refresh normal renova, preserva a versão e rotaciona o refresh token', async () => {
    const { userId } = await seedUserWithPassword(env.db, auth);
    const first = await auth.issueTokens(userId);
    const response = await refresh(first.refreshToken);
    expect(response.statusCode).toBe(200);
    const renewed = response.json<{ accessToken: string; refreshToken: string }>();
    expect(decodeJwt(renewed.accessToken).ver).toBe(1);
    expect((await me(renewed.accessToken)).statusCode).toBe(200);
    expect((await refresh(first.refreshToken)).statusCode).toBe(401);
  });

  it('usuário inativo: access token com a versão atual continua dando 401', async () => {
    const { userId } = await seedUserWithPassword(env.db, auth);
    const tokens = await auth.issueTokens(userId);
    await env.db.update(s.users).set({ status: 'INACTIVE' }).where(eq(s.users.id, userId));
    expect((await me(tokens.accessToken)).statusCode).toBe(401);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/auth-sessions.test.ts`
Expected: FAIL em cinco testes: "sem o claim ver" (`expected 200 to be 401`), "issueTokens grava ver" (`expected undefined to be 1`), "revokeAllAndBump" (`auth.revokeAllAndBump is not a function`), "versão antiga" (`expected 200 to be 401`) e "refresh normal" (`expected undefined to be 1`). O teste do usuário inativo já passa (caracterização do comportamento atual).

- [ ] **Step 3: Implementação mínima**

Em `backend/src/auth/auth.service.ts`:

1. Troque o import do drizzle por:

```ts
import { and, eq, isNull, sql } from 'drizzle-orm';
```

2. Logo depois de `const REFRESH_DAYS = 30;`, acrescente:

```ts
/** Transação do Drizzle usada pelos fluxos que revogam sessões. */
export type AuthTx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];
```

3. Substitua o método `verifyAccess` inteiro por:

```ts
  /** Spec Endurecimento E3.2: o token precisa carregar `ver` igual à versão atual do usuário ativo. */
  async verifyAccess(token: string): Promise<string> {
    try {
      const { payload } = await jwtVerify(token, this.jwtKey, { issuer: 'gestaonf', audience: 'gestaonf-api' });
      if (typeof payload.sub !== 'string' || typeof payload.ver !== 'number') throw new Error('invalid claims');
      const [user] = await this.database.db.select({ authVersion: users.authVersion }).from(users)
        .where(and(eq(users.id, payload.sub), eq(users.status, 'ACTIVE'))).limit(1);
      if (!user || user.authVersion !== payload.ver) throw new Error('stale version');
      return payload.sub;
    } catch { throw new UnauthorizedException('Sessão inválida ou expirada'); }
  }
```

4. No método `refresh`, substitua as duas linhas que leem o usuário (`const [user] = await tx.select({ id: users.id })…` e `if (!user) throw …`) por:

```ts
      const [user] = await tx.select({ id: users.id, authVersion: users.authVersion }).from(users)
        .where(and(eq(users.id, session.userId), eq(users.status, 'ACTIVE'))).limit(1);
      // Sessão emitida antes de um incremento de versão não renova, mesmo que a revogação ainda não a tenha alcançado.
      if (!user || user.authVersion !== session.authVersion) throw new UnauthorizedException('Sessão inválida ou expirada');
```

5. Substitua o método `issueTokens` inteiro por:

```ts
  /** Spec Endurecimento E3.2: a versão é lida na mesma transação da emissão e gravada no token e na sessão. */
  async issueTokens(userId: string, tx: Pick<DatabaseService['db'], 'insert' | 'select'> = this.database.db) {
    const [user] = await tx.select({ authVersion: users.authVersion }).from(users).where(eq(users.id, userId)).limit(1);
    if (!user) throw new UnauthorizedException('Sessão inválida ou expirada');
    const accessToken = await new SignJWT({ ver: user.authVersion }).setProtectedHeader({ alg: 'HS256' }).setSubject(userId)
      .setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime(`${ACCESS_SECONDS}s`).sign(this.jwtKey);
    const refreshToken = randomBytes(48).toString('base64url');
    await tx.insert(authSessions).values({
      userId, tokenHash: this.hashToken(refreshToken), expiresAt: new Date(Date.now() + REFRESH_DAYS * 86400_000), authVersion: user.authVersion,
    });
    return { accessToken, refreshToken, expiresIn: ACCESS_SECONDS };
  }

  /**
   * Spec Endurecimento E3.2: primitiva única de revogação. Roda dentro da transação do chamador.
   * O UPDATE trava a linha do usuário (equivale ao SELECT … FOR UPDATE da Spec) até o commit.
   * Devolve a nova versão.
   */
  async revokeAllAndBump(tx: AuthTx, userId: string): Promise<number> {
    const [user] = await tx.update(users).set({ authVersion: sql`${users.authVersion} + 1`, updatedAt: new Date() })
      .where(eq(users.id, userId)).returning({ authVersion: users.authVersion });
    if (!user) throw new UnauthorizedException('Sessão inválida ou expirada');
    await tx.update(authSessions).set({ revokedAt: new Date() })
      .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
    return user.authVersion;
  }
```

O método `me` não muda e continua servindo `GET /auth/me`; `verifyAccess` deixa de chamá-lo porque precisa da versão.

Por que a corrida "refresh simultâneo a um incremento" fica fechada: se o refresh grava a sessão nova antes do incremento, ela nasce com a versão antiga, e tanto o access token (`ver`) quanto a renovação seguinte são recusados. Isso vale mesmo que o UPDATE de revogação não enxergue a linha inserida depois do início do seu comando.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/auth-sessions.test.ts`
Expected: PASS (6 testes).

- [ ] **Step 5: Verificação**

Run (em `backend/`): `npx vitest run tests/auth-login-throttle.test.ts tests/users-service-characterization.test.ts tests/invitation-throttle-characterization.test.ts tests/crm-forms-routes.test.ts`
Expected: PASS. Esses arquivos emitem tokens por `issueTokens` ou pelo aceite de convite (`users.service.ts:296`, que passa `tx`).
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E3.T3: Módulo `account-access`, política de senha e `POST /auth/password`

**Files:**
- Create: `backend/src/auth/password-policy.ts` (regra única da nova senha)
- Modify: `backend/src/auth/auth.schemas.ts` (`registerSchema.password` passa a usar `newPasswordSchema`; exportar `clientSchema`)
- Modify: `backend/src/users/users.schemas.ts:1,20` (`acceptNewSchema.password` passa a usar `newPasswordSchema`)
- Modify: `backend/src/common/rate-limits.ts` (`RATE_LIMITS.passwordChangeUser`)
- Modify: `backend/tests/request-throttle.test.ts` (o `toEqual` de "números da Spec")
- Create: `backend/src/account-access/account-access.schemas.ts` (entrada das rotas de segurança da conta)
- Create: `backend/src/account-access/password-change.service.ts` (troca de senha autenticada)
- Create: `backend/src/account-access/account-access.controller.ts` (rotas `/auth/password` e, na T4, `/auth/sessions/revoke-others`)
- Create: `backend/src/account-access/account-access.module.ts`
- Modify: `backend/src/app.module.ts:4,31` (import e `featureModules`)
- Test: `backend/tests/account-access.test.ts` (criar)

Chave do limite: `user:password-change:<userId>`, no formato `<rótulo>:<sujeito>` do limitador (decisão de plano registrada no cabeçalho; a Spec E3.3 escreve `user:<id>:password-change`, mesma regra e mesmos números).

`registerSchema` e `acceptNewSchema` já exigem 12 a 128 caracteres. Passar a usar `newPasswordSchema` não muda comportamento: só concentra a regra num lugar, para que E4, E5 e a opcional X2 mexam num arquivo só.

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/request-throttle.test.ts`, no teste `números da Spec E2.1, E2.3, E2.4 e E2.5`, renomeie para `números da Spec E2.1, E2.3, E2.4, E2.5 e E3.3` e acrescente ao objeto esperado de `RATE_LIMITS`, depois de `invitationAcceptIp`:

```ts
      passwordChangeUser: { label: 'user:password-change', maximum: 5, windowSeconds: 900 },
```

Crie `backend/tests/account-access.test.ts`:

```ts
import 'reflect-metadata';
import cookie from '@fastify/cookie';
import { Logger } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { decodeJwt } from 'jose';
import { and, eq, isNull } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { AccountAccessModule } from '../src/account-access/account-access.module.js';
import { PasswordChangeService } from '../src/account-access/password-change.service.js';
import { AuthService } from '../src/auth/auth.service.js';
import { allowedWebOrigins } from '../src/common/origins.js';
import { createHttpApp, createTestDatabase } from './helpers/crm-test-env.js';
import { AUTH_TEST_SECRET, loginRequest, nextIp, seedUserWithPassword } from './helpers/auth-test-kit.js';

type Tokens = { accessToken: string; refreshToken: string };
const NEW_PASSWORD = 'nova-senha-segura-456';
const WRONG_PASSWORD = 'senha-errada-000';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let auth: AuthService;

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  env = await createTestDatabase('account_access');
  await env.migrate();
  app = await createHttpApp(env.db, AccountAccessModule, async (instance) => { await instance.register(cookie); });
  auth = app.get(AuthService);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });
afterEach(() => { vi.restoreAllMocks(); });

const json = { 'content-type': 'application/json' };
const me = (accessToken: string) => app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${accessToken}` } });
const refresh = (refreshToken: string) => app.inject({ method: 'POST', url: '/auth/refresh', headers: json, payload: { refreshToken } });
const changePassword = (accessToken: string, currentPassword: string, newPassword: string) => app.inject({
  method: 'POST', url: '/auth/password', headers: { ...json, authorization: `Bearer ${accessToken}` },
  payload: { currentPassword, newPassword, client: 'mobile' },
});
const authVersionOf = async (userId: string) =>
  (await env.db.select({ authVersion: s.users.authVersion }).from(s.users).where(eq(s.users.id, userId)))[0].authVersion;
const credentialOf = async (userId: string) =>
  (await env.db.select().from(s.userCredentials).where(eq(s.userCredentials.userId, userId)))[0];
const activeSessions = (userId: string) => env.db.select().from(s.authSessions)
  .where(and(eq(s.authSessions.userId, userId), isNull(s.authSessions.revokedAt)));

describe('POST /auth/password (Spec Endurecimento E3.3)', () => {
  it('troca a senha, encerra as outras sessões e mantém o dispositivo atual', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const user = await seedUserWithPassword(env.db, auth);
    const current = await auth.issueTokens(user.userId);
    const other = await auth.issueTokens(user.userId);

    const response = await changePassword(current.accessToken, user.password, NEW_PASSWORD);
    expect(response.statusCode).toBe(200);
    const body = response.json<Tokens & { status: string }>();
    expect(body.status).toBe('PASSWORD_CHANGED');
    expect(decodeJwt(body.accessToken).ver).toBe(2);
    expect((await me(body.accessToken)).statusCode).toBe(200);
    for (const old of [current, other]) {
      expect((await me(old.accessToken)).statusCode).toBe(401);
      expect((await refresh(old.refreshToken)).statusCode).toBe(401);
    }
    expect((await refresh(body.refreshToken)).statusCode).toBe(200);
    expect((await loginRequest(app, nextIp(), user.email, user.password)).statusCode).toBe(401);
    expect((await loginRequest(app, nextIp(), user.email, NEW_PASSWORD)).statusCode).toBe(200);
    expect((await credentialOf(user.userId)).passwordChangedAt).toBeInstanceOf(Date);
    expect(log).toHaveBeenCalledWith({ event: 'password_changed', userId: user.userId });
    expect(log).toHaveBeenCalledWith({ event: 'sessions_revoked', userId: user.userId, reason: 'password_change' });
    expect(JSON.stringify(log.mock.calls)).not.toContain(NEW_PASSWORD);
  });

  it('senha atual errada: 400 sem trocar nada', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const tokens = await auth.issueTokens(user.userId);
    const response = await changePassword(tokens.accessToken, WRONG_PASSWORD, NEW_PASSWORD);
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'CURRENT_PASSWORD_INVALID', message: 'Senha atual incorreta.' });
    expect(await authVersionOf(user.userId)).toBe(1);
    expect((await credentialOf(user.userId)).passwordChangedAt).toBeNull();
    expect((await me(tokens.accessToken)).statusCode).toBe(200);
    expect((await loginRequest(app, nextIp(), user.email, user.password)).statusCode).toBe(200);
  });

  it('nova senha igual à atual: 400 PASSWORD_UNCHANGED', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const tokens = await auth.issueTokens(user.userId);
    const response = await changePassword(tokens.accessToken, user.password, user.password);
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'PASSWORD_UNCHANGED', message: 'A nova senha deve ser diferente da atual.' });
    expect(await authVersionOf(user.userId)).toBe(1);
  });

  it('nova senha curta: 400 de validação no campo newPassword', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const tokens = await auth.issueTokens(user.userId);
    const response = await changePassword(tokens.accessToken, user.password, 'curta');
    expect(response.statusCode).toBe(400);
    expect(response.json<{ errors: { path: string }[] }>().errors.map((issue) => issue.path)).toEqual(['newPassword']);
  });

  it('sem autenticação: 401', async () => {
    const response = await app.inject({ method: 'POST', url: '/auth/password', headers: json, payload: { currentPassword: 'x', newPassword: NEW_PASSWORD, client: 'mobile' } });
    expect(response.statusCode).toBe(401);
  });

  it('a 6ª tentativa em 15 minutos dá 429 e não roda o scrypt', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const tokens = await auth.issueTokens(user.userId);
    for (let i = 0; i < 5; i += 1) expect((await changePassword(tokens.accessToken, WRONG_PASSWORD, NEW_PASSWORD)).statusCode).toBe(400);
    const scrypt = vi.spyOn(auth, 'passwordMatches');
    const blocked = await changePassword(tokens.accessToken, user.password, NEW_PASSWORD);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toMatchObject({ code: 'RATE_LIMITED' });
    expect(scrypt).not.toHaveBeenCalled();
  });

  it('duas trocas simultâneas: uma conclui e a outra recebe 409, sem estado parcial', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const service = app.get(PasswordChangeService);
    const passwords = ['primeira-nova-senha-1', 'segunda-nova-senha-2'];
    // Barreira: as duas trocas só seguem depois de ambas terem verificado a senha atual.
    const hash = auth.hashPassword.bind(auth);
    let arrived = 0;
    let release = () => {};
    const bothVerified = new Promise<void>((resolve) => { release = resolve; });
    vi.spyOn(auth, 'hashPassword').mockImplementation(async (password: string) => {
      arrived += 1;
      if (arrived === 2) release();
      await bothVerified;
      return hash(password);
    });

    const results = await Promise.allSettled(passwords.map((newPassword) =>
      service.changePassword(user.userId, { currentPassword: user.password, newPassword })));
    const winner = results.findIndex((result) => result.status === 'fulfilled');
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { status: 409, response: { code: 'PASSWORD_CHANGED_CONCURRENTLY', message: 'Sua senha foi alterada em outra sessão. Entre novamente.' } },
    });
    expect(await authVersionOf(user.userId)).toBe(2);
    expect(await activeSessions(user.userId)).toHaveLength(1);
    expect((await loginRequest(app, nextIp(), user.email, passwords[winner])).statusCode).toBe(200);
    expect((await loginRequest(app, nextIp(), user.email, passwords[1 - winner])).statusCode).toBe(401);
  });

  it('cliente web: tokens novos só em cookies e o corpo sem tokens', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const tokens = await auth.issueTokens(user.userId);
    const response = await app.inject({
      method: 'POST', url: '/auth/password',
      headers: { ...json, origin: allowedWebOrigins()[0], cookie: `access_token=${tokens.accessToken}` },
      payload: { currentPassword: user.password, newPassword: NEW_PASSWORD, client: 'web' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'PASSWORD_CHANGED', expiresIn: 900 });
    expect(response.cookies.map((c) => c.name).sort()).toEqual(['access_token', 'refresh_token']);
    const access = response.cookies.find((c) => c.name === 'access_token')?.value ?? '';
    expect((await app.inject({ method: 'GET', url: '/auth/me', headers: { cookie: `access_token=${access}` } })).statusCode).toBe(200);
    expect((await me(tokens.accessToken)).statusCode).toBe(401);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/account-access.test.ts tests/request-throttle.test.ts`
Expected: FAIL. `account-access.test.ts` falha ao carregar (`Failed to load url ../src/account-access/account-access.module.js`); em `request-throttle.test.ts`, "números da Spec" falha porque falta `passwordChangeUser`.

- [ ] **Step 3: Implementação mínima**

Crie `backend/src/auth/password-policy.ts`:

```ts
import { z } from 'zod';

/** Regra única da nova senha (Spec Endurecimento E3.3, E4 e E5): cadastro, aceite de convite, troca e redefinição. */
export const newPasswordSchema = z.string().min(12).max(128);
```

Em `backend/src/auth/auth.schemas.ts`:
- acrescente `import { newPasswordSchema } from './password-policy.js';` depois de `import { z } from 'zod';`;
- em `registerSchema`, troque `password: z.string().min(12).max(128),` por `password: newPasswordSchema,`;
- ao final do arquivo, acrescente:

```ts
export const clientSchema = client;
```

Em `backend/src/users/users.schemas.ts`:
- acrescente `import { newPasswordSchema } from '../auth/password-policy.js';` depois da linha 2;
- na linha de `acceptNewSchema`, troque `password: z.string().min(12).max(128)` por `password: newPasswordSchema`.

Em `backend/src/common/rate-limits.ts`, acrescente a `RATE_LIMITS`, depois de `invitationAcceptIp`:

```ts
  /** Spec Endurecimento E3.3: troca de senha, por usuário. Sujeito: userId. */
  passwordChangeUser: rule('user:password-change', 5, 900),
```

Crie `backend/src/account-access/account-access.schemas.ts`:

```ts
import { z } from 'zod';
import { clientSchema } from '../auth/auth.schemas.js';
import { newPasswordSchema } from '../auth/password-policy.js';

/** Spec Endurecimento E3.3. */
export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: newPasswordSchema,
  client: clientSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
```

Crie `backend/src/account-access/password-change.service.ts`:

```ts
import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { userCredentials, users } from '@gestaonf/database/schema';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.module.js';
import { RequestThrottleService } from '../common/request-throttle.service.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { AuthService } from '../auth/auth.service.js';
import type { ChangePasswordInput } from './account-access.schemas.js';

@Injectable()
export class PasswordChangeService {
  private readonly logger = new Logger(PasswordChangeService.name);

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService,
  ) {}

  /** Spec Endurecimento E3.3. Limite antes do scrypt; o hash verificado é conferido de novo sob lock. */
  async changePassword(userId: string, input: Pick<ChangePasswordInput, 'currentPassword' | 'newPassword'>) {
    await this.throttle.consume(RATE_LIMITS.passwordChangeUser, userId);
    const [credential] = await this.database.db.select({ passwordHash: userCredentials.passwordHash })
      .from(userCredentials).where(eq(userCredentials.userId, userId)).limit(1);
    const verifiedHash = credential?.passwordHash ?? null;
    if (!(await this.auth.passwordMatches(input.currentPassword, verifiedHash))) {
      throw new BadRequestException({ code: 'CURRENT_PASSWORD_INVALID', message: 'Senha atual incorreta.' });
    }
    if (input.newPassword === input.currentPassword) {
      throw new BadRequestException({ code: 'PASSWORD_UNCHANGED', message: 'A nova senha deve ser diferente da atual.' });
    }
    const passwordHash = await this.auth.hashPassword(input.newPassword);

    const tokens = await this.database.db.transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
      const [current] = await tx.select({ passwordHash: userCredentials.passwordHash })
        .from(userCredentials).where(eq(userCredentials.userId, userId)).limit(1);
      if (current?.passwordHash !== verifiedHash) {
        throw new ConflictException({ code: 'PASSWORD_CHANGED_CONCURRENTLY', message: 'Sua senha foi alterada em outra sessão. Entre novamente.' });
      }
      await tx.update(userCredentials).set({ passwordHash, passwordChangedAt: new Date() }).where(eq(userCredentials.userId, userId));
      await this.auth.revokeAllAndBump(tx, userId);
      return this.auth.issueTokens(userId, tx);
    });

    this.logger.log({ event: 'password_changed', userId });
    this.logger.log({ event: 'sessions_revoked', userId, reason: 'password_change' });
    return { status: 'PASSWORD_CHANGED' as const, ...tokens };
  }
}
```

Crie `backend/src/account-access/account-access.controller.ts`:

```ts
import { Body, Controller, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../common/validate.js';
import { AccessGuard, type RequestContext } from '../auth/access.guard.js';
import { authResponse } from '../auth/auth-response.js';
import { changePasswordSchema } from './account-access.schemas.js';
import { PasswordChangeService } from './password-change.service.js';

/** Rotas de segurança da conta do próprio usuário. Prefixo `auth` para que o cookie de refresh (path `/auth`) acompanhe. */
@ApiTags('Autenticação')
@ApiBearerAuth()
@UseGuards(AccessGuard)
@Controller('auth')
export class AccountAccessController {
  constructor(@Inject(PasswordChangeService) private readonly passwords: PasswordChangeService) {}

  @Post('password')
  @HttpCode(200)
  @ApiOperation({ summary: 'Troca a senha e encerra as sessões nos outros dispositivos' })
  @ApiBody({ schema: z.toJSONSchema(changePasswordSchema, { io: 'input' }) as Record<string, unknown> })
  async changePassword(@Req() request: RequestContext, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    const input = parseInput(changePasswordSchema, body);
    const result = await this.passwords.changePassword(request.userId!, input);
    return authResponse(result, input.client, reply);
  }
}
```

Crie `backend/src/account-access/account-access.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ThrottleModule } from '../common/throttle.module.js';
import { AccountAccessController } from './account-access.controller.js';
import { PasswordChangeService } from './password-change.service.js';

/** Spec Endurecimento D14: fluxos de conta que, a partir da E4, enviam e-mail. Fica fora do AuthModule porque o EmailsModule importa o AuthModule. */
@Module({ imports: [AuthModule, ThrottleModule], controllers: [AccountAccessController], providers: [PasswordChangeService] })
export class AccountAccessModule {}
```

Em `backend/src/app.module.ts`:
- depois de `import { AuthModule } from './auth/auth.module.js';`, acrescente `import { AccountAccessModule } from './account-access/account-access.module.js';`;
- em `featureModules`, troque `[AuthModule, CompaniesModule,` por `[AuthModule, AccountAccessModule, CompaniesModule,`.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/account-access.test.ts tests/request-throttle.test.ts`
Expected: PASS (8 testes em `account-access.test.ts`; o arquivo leva alguns segundos por causa do scrypt real).

- [ ] **Step 5: Verificação**

Run (em `backend/`): `npx vitest run tests/auth-login-throttle.test.ts tests/auth-sessions.test.ts tests/users-service-characterization.test.ts tests/invitation-throttle-characterization.test.ts`
Expected: PASS. Cadastro e aceite de convite continuam recusando senha com menos de 12 caracteres.
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E3.T4: `POST /auth/sessions/revoke-others`

**Files:**
- Modify: `backend/src/auth/auth.service.ts` (import de `Logger`; campo `logger`; método `revokeOtherSessions`)
- Modify: `backend/src/account-access/account-access.schemas.ts` (`revokeOthersSchema`)
- Modify: `backend/src/account-access/account-access.controller.ts` (rota nova; `AuthService` no construtor)
- Test: `backend/tests/account-access.test.ts` (acrescentar)

`revokeOtherSessions` fica no `AuthService`, ao lado de `issueTokens` e `revokeAllAndBump`: é uma operação de sessão, sem e-mail. A rota fica no `AccountAccessController`, junto da troca de senha, porque as duas formam a seção "Segurança" da conta.

- [ ] **Step 1: Escrever o teste que falha**

Ao final de `backend/tests/account-access.test.ts`, acrescente:

```ts
const origin = allowedWebOrigins()[0];
const jar = (tokens: Tokens) => `access_token=${tokens.accessToken}; refresh_token=${tokens.refreshToken}`;
const revokeOthers = (accessToken: string) => app.inject({
  method: 'POST', url: '/auth/sessions/revoke-others', headers: { ...json, authorization: `Bearer ${accessToken}` }, payload: { client: 'mobile' },
});

describe('POST /auth/sessions/revoke-others (Spec Endurecimento E3.4)', () => {
  it('derruba o outro dispositivo (outro jar de cookies) e mantém o atual', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const user = await seedUserWithPassword(env.db, auth);
    const deviceA = await auth.issueTokens(user.userId);
    const deviceB = await auth.issueTokens(user.userId);

    const response = await app.inject({
      method: 'POST', url: '/auth/sessions/revoke-others', headers: { ...json, origin, cookie: jar(deviceA) }, payload: { client: 'web' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'SESSIONS_REVOKED', expiresIn: 900 });
    const jarA = response.cookies.map((c) => `${c.name}=${c.value}`).join('; ');

    expect((await app.inject({ method: 'GET', url: '/auth/me', headers: { cookie: jarA } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/auth/me', headers: { cookie: jar(deviceB) } })).statusCode).toBe(401);
    const refreshB = await app.inject({ method: 'POST', url: '/auth/refresh', headers: { ...json, origin, cookie: jar(deviceB) }, payload: {} });
    expect(refreshB.statusCode).toBe(401);
    const refreshA = await app.inject({ method: 'POST', url: '/auth/refresh', headers: { ...json, origin, cookie: jarA }, payload: {} });
    expect(refreshA.statusCode).toBe(200);
    expect(log).toHaveBeenCalledWith({ event: 'sessions_revoked', userId: user.userId, reason: 'revoke_others' });
  });

  it('sem autenticação: 401', async () => {
    const response = await app.inject({ method: 'POST', url: '/auth/sessions/revoke-others', headers: json, payload: { client: 'mobile' } });
    expect(response.statusCode).toBe(401);
  });

  it('corrida com refresh: depois do commit, nenhum token renovado na versão antiga funciona', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    for (let round = 0; round < 5; round += 1) {
      const deviceA = await auth.issueTokens(user.userId);
      const deviceB = await auth.issueTokens(user.userId);
      const [renewed, revoked] = await Promise.all([refresh(deviceB.refreshToken), revokeOthers(deviceA.accessToken)]);
      expect(revoked.statusCode).toBe(200);
      expect([200, 401]).toContain(renewed.statusCode);
      if (renewed.statusCode === 200) {
        const tokensB = renewed.json<Tokens>();
        expect((await me(tokensB.accessToken)).statusCode).toBe(401);
        expect((await refresh(tokensB.refreshToken)).statusCode).toBe(401);
      }
      const tokensA = revoked.json<Tokens>();
      expect((await me(tokensA.accessToken)).statusCode).toBe(200);
    }
    expect(await activeSessions(user.userId)).toHaveLength(1);
  });
});
```

O teste de corrida aceita os dois desfechos do refresh (200 ou 401), porque a ordem real entre as transações varia. Em qualquer ordem, o invariante verificado é o da Spec: depois do commit do `revoke-others`, nada emitido na versão antiga funciona. Ao final das 5 rodadas, só a sessão da última resposta de A continua ativa.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/account-access.test.ts -t "revoke-others"`
Expected: FAIL. A rota não existe: `expected 404 to be 200` no primeiro e no terceiro teste, e `expected 404 to be 401` no segundo.

- [ ] **Step 3: Implementação mínima**

Em `backend/src/auth/auth.service.ts`:
- no import de `@nestjs/common`, acrescente `Logger`;
- logo depois de `private dummyHash = '';`, acrescente:

```ts
  private readonly logger = new Logger(AuthService.name);
```

- depois do método `revokeAllAndBump`, acrescente:

```ts
  /** Spec Endurecimento E3.4: encerra todas as sessões e emite tokens novos só para o dispositivo atual. */
  async revokeOtherSessions(userId: string) {
    const tokens = await this.database.db.transaction(async (tx) => {
      await this.revokeAllAndBump(tx, userId);
      return this.issueTokens(userId, tx);
    });
    this.logger.log({ event: 'sessions_revoked', userId, reason: 'revoke_others' });
    return { status: 'SESSIONS_REVOKED' as const, ...tokens };
  }
```

Em `backend/src/account-access/account-access.schemas.ts`, acrescente ao final:

```ts
/** Spec Endurecimento E3.4. */
export const revokeOthersSchema = z.strictObject({ client: clientSchema });
```

Em `backend/src/account-access/account-access.controller.ts`:
- troque o import dos schemas por `import { changePasswordSchema, revokeOthersSchema } from './account-access.schemas.js';`;
- acrescente `import { AuthService } from '../auth/auth.service.js';`;
- troque o construtor por:

```ts
  constructor(
    @Inject(PasswordChangeService) private readonly passwords: PasswordChangeService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}
```

- depois do método `changePassword`, acrescente:

```ts
  @Post('sessions/revoke-others')
  @HttpCode(200)
  @ApiOperation({ summary: 'Encerra as sessões nos outros dispositivos e mantém o atual' })
  @ApiBody({ schema: z.toJSONSchema(revokeOthersSchema, { io: 'input' }) as Record<string, unknown> })
  async revokeOthers(@Req() request: RequestContext, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    const input = parseInput(revokeOthersSchema, body);
    const result = await this.auth.revokeOtherSessions(request.userId!);
    return authResponse(result, input.client, reply);
  }
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/account-access.test.ts tests/auth-sessions.test.ts`
Expected: PASS (11 testes em `account-access.test.ts`, 6 em `auth-sessions.test.ts`).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E3.T5: Seção "Segurança" em Meu Perfil

**Files:**
- Modify: `frontend/src/api/client.ts` (objeto `api`, depois de `logout:`, linha 522)
- Create: `frontend/src/features/profile/SecuritySection.tsx` (formulário de troca de senha e encerramento das outras sessões)
- Modify: `frontend/src/features/profile/ProfilePage.tsx:1-9,157` (import e renderização)
- Modify: `frontend/src/features/profile/profile.css` (acrescentar ao final)
- Create: `frontend/e2e/origin.ts` (origem local usada pelos mocks de CORS)
- Test: `frontend/e2e/account-security.spec.ts` (criar)

A pasta `frontend/e2e/` está vazia no working tree atual (os specs antigos foram removidos em `d9431df`), mas `frontend/playwright.config.ts` continua apontando `testDir: './e2e'`. O helper `origin.ts` é recriado com o mesmo conteúdo que tinha antes de `d9431df`.

Estado (Spec E3.5): cada ação tem a própria mutação. Os valores do formulário ficam no react-hook-form; as mensagens de sucesso e o diálogo aberto/fechado são os únicos `useState`. O único Effect sincroniza o `<dialog>` nativo (sistema externo ao React), no padrão de `FormsPage.tsx:103-108`. Os campos não são desabilitados durante o envio: o foco no campo com erro do servidor (`setError` com `shouldFocus`) falharia num input desabilitado. Só o botão fica desabilitado, e uma ref impede o envio duplo antes do re-render.

- [ ] **Step 1: Escrever o teste que falha**

Crie `frontend/e2e/origin.ts`:

```ts
export const localWebOrigin = new URL(process.env.E2E_BASE_URL || `${process.env.LOCAL_HTTPS_ENABLED === 'true' ? 'https' : 'http'}://127.0.0.1:3001`).origin;
```

Crie `frontend/e2e/account-security.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { localWebOrigin } from './origin';

const cors = { 'access-control-allow-origin': localWebOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'Content-Type, X-Company-Id, Idempotency-Key', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS' };
const user = { id: '55555555-5555-4555-8555-555555555555', name: 'Pessoa de teste', email: 'pessoa@example.test', avatarId: null, profileVersion: 1 };
type Reply = { status: number; json: unknown };
const PASSWORD_CHANGED: Reply = { status: 200, json: { status: 'PASSWORD_CHANGED', expiresIn: 900 } };
const OLD = 'senha-antiga-123';
const NEW = 'nova-senha-segura-456';

async function openSecurity(page: Page, options: { password?: Reply; delayMs?: number } = {}) {
  const calls: { password: unknown[]; revoke: number } = { password: [], revoke: 0 };
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**:4030/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
    if (request.method() === 'OPTIONS') return reply({});
    if (path === '/auth/me') return reply(user);
    if (path === '/companies') return reply([]);
    if (path === '/auth/password') {
      calls.password.push(request.postDataJSON());
      if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
      const answer = options.password ?? PASSWORD_CHANGED;
      return reply(answer.json, answer.status);
    }
    if (path === '/auth/sessions/revoke-others') {
      calls.revoke += 1;
      if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
      return reply({ status: 'SESSIONS_REVOKED', expiresIn: 900 });
    }
    return reply({});
  });
  await page.goto('/meu-perfil');
  const security = page.getByRole('region', { name: 'Segurança' });
  await expect(security).toBeVisible();
  return { calls, errors, security };
}

test('troca a senha só pelo teclado e anuncia o resultado', async ({ page }) => {
  const { calls, errors, security } = await openSecurity(page);
  await security.getByLabel('Senha atual').focus();
  await page.keyboard.type(OLD);
  await page.keyboard.press('Tab');
  await page.keyboard.type(NEW);
  await page.keyboard.press('Tab');
  await page.keyboard.type(NEW);
  await page.keyboard.press('Enter');
  await expect(security.getByRole('status').filter({ hasText: 'Senha alterada.' }))
    .toHaveText('Senha alterada. As sessões nos outros dispositivos foram encerradas.');
  expect(calls.password).toEqual([{ currentPassword: OLD, newPassword: NEW, client: 'web' }]);
  await expect(security.getByLabel('Senha atual')).toHaveValue('');
  await expect(security.getByLabel('Nova senha', { exact: true })).toHaveValue('');
  await expect(security.getByLabel('Confirmar nova senha')).toHaveValue('');
  expect(errors).toEqual([]);
});

test('confirmação diferente: erro ligado ao campo, foco nele e nenhuma requisição', async ({ page }) => {
  const { calls, security } = await openSecurity(page);
  await security.getByLabel('Senha atual').fill(OLD);
  await security.getByLabel('Nova senha', { exact: true }).fill(NEW);
  await security.getByLabel('Confirmar nova senha').fill('outra-senha-qualquer-1');
  await security.getByRole('button', { name: 'Alterar senha' }).click();
  const confirmation = security.getByLabel('Confirmar nova senha');
  await expect(confirmation).toBeFocused();
  await expect(confirmation).toHaveAttribute('aria-invalid', 'true');
  await expect(confirmation).toHaveAccessibleDescription('As senhas precisam ser iguais.');
  expect(calls.password).toHaveLength(0);
});

test('senha atual incorreta: erro do servidor no campo e foco nele', async ({ page }) => {
  const { security } = await openSecurity(page, {
    password: { status: 400, json: { code: 'CURRENT_PASSWORD_INVALID', message: 'Senha atual incorreta.' } },
  });
  await security.getByLabel('Senha atual').fill('senha-errada-000');
  await security.getByLabel('Nova senha', { exact: true }).fill(NEW);
  await security.getByLabel('Confirmar nova senha').fill(NEW);
  await security.getByRole('button', { name: 'Alterar senha' }).click();
  const current = security.getByLabel('Senha atual');
  await expect(current).toBeFocused();
  await expect(current).toHaveAttribute('aria-invalid', 'true');
  await expect(current).toHaveAccessibleDescription('Senha atual incorreta.');
});

test('clique duplo envia uma única troca', async ({ page }) => {
  const { calls, security } = await openSecurity(page, { delayMs: 400 });
  await security.getByLabel('Senha atual').fill(OLD);
  await security.getByLabel('Nova senha', { exact: true }).fill(NEW);
  await security.getByLabel('Confirmar nova senha').fill(NEW);
  await security.getByRole('button', { name: 'Alterar senha' }).dblclick();
  await expect(security.getByRole('status').filter({ hasText: 'Senha alterada.' })).toBeVisible();
  expect(calls.password).toHaveLength(1);
});

test('encerrar sessões: Esc fecha sem pedir; a confirmação conclui e anuncia', async ({ page }) => {
  const { calls, errors, security } = await openSecurity(page);
  const trigger = security.getByRole('button', { name: 'Encerrar sessões em outros dispositivos' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Encerrar sessões em outros dispositivos?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Os outros dispositivos precisarão entrar de novo.');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(calls.revoke).toBe(0);

  await trigger.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Encerrar sessões' }).click();
  await expect(dialog).toBeHidden();
  await expect(security.getByRole('status').filter({ hasText: 'Sessões encerradas' }))
    .toHaveText('Sessões encerradas nos outros dispositivos.');
  expect(calls.revoke).toBe(1);
  expect(errors).toEqual([]);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Pré-requisito: `npm run frontend:dev` rodando (porta 3001). A API é toda mockada; o backend não precisa estar no ar.
Run (em `frontend/`): `npx playwright test e2e/account-security.spec.ts`
Expected: FAIL nos 5 testes, em `openSecurity`: `expect(locator).toBeVisible()` não encontra a região "Segurança".

- [ ] **Step 3: Implementação mínima**

Em `frontend/src/api/client.ts`, no objeto `api`, logo depois da linha de `logout:`, acrescente:

```ts
  /** Spec Endurecimento E3.3. 400 com `code` para erros de campo; os cookies novos chegam na resposta. */
  changePassword: (currentPassword: string, newPassword: string) => request<{ status: 'PASSWORD_CHANGED' }>('/auth/password', { method: 'POST', body: json({ currentPassword, newPassword, client: 'web' }) }),
  /** Spec Endurecimento E3.4. */
  revokeOtherSessions: () => request<{ status: 'SESSIONS_REVOKED' }>('/auth/sessions/revoke-others', { method: 'POST', body: json({ client: 'web' }) }),
```

Crie `frontend/src/features/profile/SecuritySection.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { CircleAlert, KeyRound, LogOut } from 'lucide-react';
import { api, ApiError } from '../../api/client';

/** Espelha `newPasswordSchema` do backend para orientar antes do envio; o servidor continua sendo a regra (Spec Endurecimento E3.5). */
const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual.'),
  newPassword: z.string().min(12, 'A senha deve ter pelo menos 12 caracteres.').max(128, 'A senha deve ter no máximo 128 caracteres.'),
  confirmation: z.string(),
}).refine((values) => values.newPassword === values.confirmation, { path: ['confirmation'], message: 'As senhas precisam ser iguais.' });
type PasswordValues = z.infer<typeof passwordSchema>;
type PasswordField = keyof PasswordValues;
const EMPTY: PasswordValues = { currentPassword: '', newPassword: '', confirmation: '' };

/** Erros do servidor que pertencem a um campo do formulário. */
function serverFieldError(error: unknown): { field: PasswordField; message: string } | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code === 'CURRENT_PASSWORD_INVALID') return { field: 'currentPassword', message: error.message };
  if (error.code === 'PASSWORD_UNCHANGED') return { field: 'newPassword', message: error.message };
  return null;
}

export function SecuritySection() {
  const form = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema), defaultValues: EMPTY });
  const { errors, isSubmitting } = form.formState;
  const [passwordNotice, setPasswordNotice] = useState('');
  const [revokeNotice, setRevokeNotice] = useState('');
  const [confirmingRevoke, setConfirmingRevoke] = useState(false);
  const passwordInFlight = useRef(false);
  const revokeInFlight = useRef(false);
  const revokeDialog = useRef<HTMLDialogElement>(null);
  const revokeTrigger = useRef<HTMLButtonElement>(null);

  const changePassword = useMutation({
    mutationFn: (values: PasswordValues) => api.changePassword(values.currentPassword, values.newPassword),
    onSuccess: () => {
      form.reset(EMPTY);
      setPasswordNotice('Senha alterada. As sessões nos outros dispositivos foram encerradas.');
    },
    onError: (error) => {
      const fieldError = serverFieldError(error);
      if (fieldError) form.setError(fieldError.field, { message: fieldError.message }, { shouldFocus: true });
    },
  });
  const revoke = useMutation({
    mutationFn: api.revokeOtherSessions,
    onSuccess: () => {
      setConfirmingRevoke(false);
      setRevokeNotice('Sessões encerradas nos outros dispositivos.');
    },
  });

  // O <dialog> nativo é um sistema externo ao React: abrir e fechar segue o estado.
  useEffect(() => {
    const dialog = revokeDialog.current;
    if (!dialog) return;
    if (confirmingRevoke && !dialog.open) dialog.showModal();
    if (!confirmingRevoke && dialog.open) {
      dialog.close();
      revokeTrigger.current?.focus();
    }
  }, [confirmingRevoke]);

  const submitPassword = form.handleSubmit(async (values) => {
    if (passwordInFlight.current) return;
    passwordInFlight.current = true;
    setPasswordNotice('');
    try {
      await changePassword.mutateAsync(values);
    } catch {
      // O erro é exibido a partir do estado da mutação (campo ou alerta geral).
    } finally {
      passwordInFlight.current = false;
    }
  });

  function openRevoke() {
    setRevokeNotice('');
    revoke.reset();
    setConfirmingRevoke(true);
  }

  function confirmRevoke() {
    if (revokeInFlight.current) return;
    revokeInFlight.current = true;
    revoke.mutate(undefined, { onSettled: () => { revokeInFlight.current = false; } });
  }

  const generalError = changePassword.error && !serverFieldError(changePassword.error) ? changePassword.error.message : '';
  const pending = isSubmitting || changePassword.isPending;
  const describedBy = (field: PasswordField, hint?: string) =>
    [errors[field] ? `security-${field}-error` : '', hint ?? ''].filter(Boolean).join(' ') || undefined;

  return <section className="profile-card security-card" aria-labelledby="security-title">
    <header className="security-card__header">
      <h2 id="security-title">Segurança</h2>
      <p>Altere sua senha ou encerre o acesso nos outros dispositivos.</p>
    </header>
    <form className="profile-fields" noValidate onSubmit={(event) => { void submitPassword(event); }}>
      <h3>Alterar senha</h3>
      <label htmlFor="security-currentPassword">Senha atual</label>
      <input id="security-currentPassword" type="password" autoComplete="current-password" aria-invalid={Boolean(errors.currentPassword)} aria-describedby={describedBy('currentPassword')} {...form.register('currentPassword')} />
      {errors.currentPassword && <small id="security-currentPassword-error" className="security-card__error">{errors.currentPassword.message}</small>}
      <label htmlFor="security-newPassword">Nova senha</label>
      <input id="security-newPassword" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.newPassword)} aria-describedby={describedBy('newPassword', 'security-newPassword-hint')} {...form.register('newPassword')} />
      {errors.newPassword && <small id="security-newPassword-error" className="security-card__error">{errors.newPassword.message}</small>}
      <small id="security-newPassword-hint">Use de 12 a 128 caracteres.</small>
      <label htmlFor="security-confirmation">Confirmar nova senha</label>
      <input id="security-confirmation" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.confirmation)} aria-describedby={describedBy('confirmation')} {...form.register('confirmation')} />
      {errors.confirmation && <small id="security-confirmation-error" className="security-card__error">{errors.confirmation.message}</small>}
      {generalError && <div className="profile-message profile-message--error" role="alert"><CircleAlert size={17} aria-hidden="true" />{generalError}</div>}
      <div role="status" aria-live="polite">{passwordNotice && <p className="profile-message profile-message--success">{passwordNotice}</p>}</div>
      <button type="submit" className="button button--primary" disabled={pending}><KeyRound size={16} aria-hidden="true" />{pending ? 'Alterando…' : 'Alterar senha'}</button>
    </form>
    <div className="security-card__sessions">
      <h3>Sessões em outros dispositivos</h3>
      <p>Encerra o acesso em todos os outros navegadores e aplicativos. Este dispositivo continua conectado.</p>
      <button ref={revokeTrigger} type="button" className="button" onClick={openRevoke}><LogOut size={16} aria-hidden="true" />Encerrar sessões em outros dispositivos</button>
      <div role="status" aria-live="polite">{revokeNotice && <p className="profile-message profile-message--success">{revokeNotice}</p>}</div>
    </div>
    <dialog ref={revokeDialog} className="confirm-card" aria-labelledby="security-revoke-title" onCancel={(event) => {
      event.preventDefault();
      if (!revoke.isPending) setConfirmingRevoke(false);
    }}>
      <h2 id="security-revoke-title">Encerrar sessões em outros dispositivos?</h2>
      <p>Os outros dispositivos precisarão entrar de novo.</p>
      {revoke.error && <p className="profile-message profile-message--error" role="alert">{revoke.error.message}</p>}
      <div className="confirm-card__actions">
        <button type="button" className="button button--secondary" disabled={revoke.isPending} onClick={() => setConfirmingRevoke(false)}>Cancelar</button>
        <button type="button" className="button button--danger" disabled={revoke.isPending} onClick={confirmRevoke}>{revoke.isPending ? 'Encerrando…' : 'Encerrar sessões'}</button>
      </div>
    </dialog>
  </section>;
}
```

Os testes conferem a descrição acessível (`toHaveAccessibleDescription`) só em "Senha atual" e "Confirmar nova senha". Em "Nova senha", a descrição também inclui a dica "Use de 12 a 128 caracteres.".

Em `frontend/src/features/profile/ProfilePage.tsx`:
- depois de `import { putSignedUpload } from '../../api/signed-upload';`, acrescente `import { SecuritySection } from './SecuritySection';`;
- entre `</form>` (linha 157) e `</main>`, acrescente:

```tsx
      <SecuritySection />
```

Em `frontend/src/features/profile/profile.css`, acrescente ao final do arquivo:

```css
.profile-card+.profile-card{margin-top:24px}.security-card__header{padding:28px 30px 0}.security-card__header p{font-size:11px;color:var(--muted);margin:0}.security-card h3{font:700 13px var(--display-font);margin:0 0 14px}.security-card .profile-fields{padding-top:22px}.security-card .profile-fields>.button{justify-self:start;margin-top:6px}.profile-fields .security-card__error{color:#bd443d;margin-top:-12px}.security-card__sessions{padding:24px 30px 28px;border-top:1px solid var(--border)}.security-card__sessions p{font-size:11px;color:var(--muted);line-height:1.5;margin:0 0 14px}
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `frontend/`): `npx playwright test e2e/account-security.spec.ts`
Expected: PASS (5 testes).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run frontend:typecheck`. Expected: sem erros.
Verificação manual rápida em `/meu-perfil` (com o backend real e um usuário de teste): trocar a senha, conferir que a sessão atual segue ativa e que uma segunda janela anônima logada antes cai no login ao navegar.

### E3.T6: Fechamento da etapa E3

- [ ] **Step 1: Suíte e verificações estáticas**

Pré-requisitos: `npm run infra:up` e `.env` com `DATABASE_URL`.
Run (raiz): `npm run db:check`. Expected: sem problemas; a 0077 é a última migração.
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.
Run (raiz): `npm run backend:test`. Expected: PASS em toda a suíte, incluindo `auth-sessions`, `account-access`, `security-migrations`, `request-throttle`, `auth-login-throttle` e os testes de convite.
Run (raiz): `npm run frontend:typecheck`. Expected: sem erros.
Run (raiz, com `npm run frontend:dev` no ar): `npm run frontend:test:e2e`. Expected: PASS em `account-security.spec.ts`.

- [ ] **Step 2: Conferir o escopo do working tree**

Run (raiz): `git status --short`
Expected: além das alterações desta etapa, só as alterações alheias que já existiam antes (migração 0075, `fiscal/*`, `assistant/*`, testes `nero-*` e `nfse-*`). Nenhuma delas foi editada. Não fazer commit.

- [ ] **Step 3: Checklist da Spec 7.3 (E3)**

- [ ] Depois de trocar a senha: access token antigo dá 401, refresh antigo dá 401, o dispositivo atual continua funcionando e `ver` foi incrementado (`account-access.test.ts`, "troca a senha…").
- [ ] Senha atual errada dá 400 sem trocar nada ("senha atual errada…").
- [ ] Duas trocas simultâneas: uma conclui e a outra recebe 409, sem estado parcial ("duas trocas simultâneas…").
- [ ] Corrida entre refresh e `revoke-others`: depois do commit, nenhuma sessão de versão antiga renova ("corrida com refresh…").
- [ ] `revoke-others` derruba outro "dispositivo" (outro jar de cookies) e mantém o atual ("derruba o outro dispositivo…").
- [ ] Token sem `ver` dá 401 (`auth-sessions.test.ts`).
- [ ] Depois de trocar a senha ou encerrar sessões, nenhum token ou sessão antiga funciona e o dispositivo atual segue logado.
- [ ] A seção "Segurança" funciona por teclado e anuncia os resultados (`account-security.spec.ts`).

Efeito esperado no deploy desta etapa: os access tokens emitidos antes não têm `ver` e passam a dar 401. O frontend chama o refresh automaticamente (`client.ts`, `request`), e as sessões existentes têm `auth_version = 1`, igual à versão dos usuários; a renovação funciona e ninguém é deslogado. Clientes mobile que não renovam ao receber 401 precisam entrar de novo.

---

### X1 (APROVADA por Pedro em 09/12/2026; executar ao fim da E3, depois da E3.T6): Refresh serializado entre abas

**Files:**
- Modify: `frontend/src/api/client.ts:329-338` (`refreshSession`)
- Test: `frontend/e2e/refresh-tabs.spec.ts` (criar)

Independente de E4 e E5: só muda o frontend, sem contrato novo. Usa `frontend/e2e/origin.ts`, criado na E3.T5.

Por que funciona (Spec X1): a aba que espera o lock só dispara o `fetch` depois que a outra terminou. O navegador lê o cookie no momento do envio, então a segunda renovação já usa o refresh token rotacionado pela primeira. `navigator.locks` existe em contexto seguro (HTTPS, `localhost` e `127.0.0.1`).

- [ ] **Step 1: Escrever o teste que falha**

Crie `frontend/e2e/refresh-tabs.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { localWebOrigin } from './origin';

const cors = { 'access-control-allow-origin': localWebOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'Content-Type, X-Company-Id, Idempotency-Key', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS' };
const user = { id: '66666666-6666-4666-8666-666666666666', name: 'Pessoa de teste', email: 'pessoa@example.test', avatarId: null, profileVersion: 1 };

/** Simula o backend: um refresh concorrente com outro em voo recebe 401, como a rotação real (`auth.service.ts`, `FOR UPDATE`). */
function createRefreshServer() {
  const state = { inFlight: 0, maxInFlight: 0, refreshes: 0 };
  async function mock(page: Page) {
    let meCalls = 0;
    await page.route('**:4030/**', async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
      if (request.method() === 'OPTIONS') return reply({});
      if (path === '/auth/me') {
        meCalls += 1;
        // Primeira chamada de cada aba: o access token venceu.
        return meCalls === 1 ? reply({ message: 'Sessão inválida ou expirada' }, 401) : reply(user);
      }
      if (path === '/auth/refresh') {
        state.refreshes += 1;
        state.inFlight += 1;
        state.maxInFlight = Math.max(state.maxInFlight, state.inFlight);
        const concurrent = state.inFlight > 1;
        await new Promise((resolve) => setTimeout(resolve, 800));
        state.inFlight -= 1;
        return concurrent ? reply({ message: 'Sessão inválida ou expirada' }, 401) : reply({ expiresIn: 900 });
      }
      if (path === '/companies') return reply([]);
      return reply({});
    });
  }
  return { state, mock };
}

test('duas abas com o access vencido renovam sem cair no login', async ({ context }) => {
  const server = createRefreshServer();
  const errors: string[] = [];
  const [first, second] = await Promise.all([context.newPage(), context.newPage()]);
  for (const page of [first, second]) {
    page.on('pageerror', (error) => errors.push(error.message));
    await server.mock(page);
  }
  await Promise.all([first.goto('/meu-perfil'), second.goto('/meu-perfil')]);
  for (const page of [first, second]) {
    await expect(page.getByRole('heading', { name: 'Dados pessoais' })).toBeVisible();
    await expect(page.getByText('Bem-vindo de volta')).toHaveCount(0);
  }
  expect(server.state.refreshes).toBe(2);
  expect(server.state.maxInFlight).toBe(1);
  expect(errors).toEqual([]);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Pré-requisito: `npm run frontend:dev` no ar.
Run (em `frontend/`): `npx playwright test e2e/refresh-tabs.spec.ts`
Expected: FAIL. Sem o lock, as duas abas renovam ao mesmo tempo: `maxInFlight` é 2, e uma das abas mostra "Bem-vindo de volta" (o `toBeVisible` de "Dados pessoais" falha nessa aba).

Se o teste passar antes da mudança (as duas abas não chegaram a renovar ao mesmo tempo nesta máquina), aumente o atraso de 800 ms para 2000 ms e rode de novo; o teste só vale se falhar sem o lock.

- [ ] **Step 3: Implementação mínima**

Em `frontend/src/api/client.ts`, substitua a função `refreshSession` inteira (linhas 329 a 338) por:

```ts
/** Spec Endurecimento X1: um refresh por vez entre abas. Quem espera o lock renova com o cookie já rotacionado pela outra aba. */
async function refreshSession(): Promise<void> {
  if (!refreshPromise) {
    const run = () => fetch(`${API_URL}/auth/refresh`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}',
    }).then(async (response) => {
      if (!response.ok) throw await readError(response);
    });
    // Sem Web Locks (navegador antigo ou contexto inseguro), mantém o comportamento anterior: um refresh por aba.
    const exclusive = 'locks' in navigator ? navigator.locks.request('gestaonf-auth-refresh', run) : run();
    refreshPromise = exclusive.finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `frontend/`): `npx playwright test e2e/refresh-tabs.spec.ts e2e/account-security.spec.ts`
Expected: PASS (6 testes).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run frontend:typecheck`. Expected: sem erros.

---

### X2 (OPCIONAL: executar somente com aprovação explícita de Pedro): Bloquear senhas muito comuns

> **DESCARTADA por Pedro em 09/12/2026. Não executar.** A tarefa fica registrada só como referência.

**Files:**
- Create: `backend/src/auth/common-passwords.txt` (gerado; lista versionada com a fonte no cabeçalho)
- Modify: `backend/src/auth/password-policy.ts` (lista e `refine`)
- Modify: `backend/src/common/validate.ts:4-10` (`parseInput` propaga o `code` das issues `custom`)
- Modify: `frontend/src/features/profile/SecuritySection.tsx` (`serverFieldError` reconhece `PASSWORD_TOO_COMMON`)
- Test: `backend/tests/password-policy.test.ts` (criar)
- Test: `frontend/e2e/account-security.spec.ts` (acrescentar)

**Ordem em relação à E5:** se a E5 já tiver sido executada, o `registerSchema` não aceita mais `client`; nos testes da X2, omita `client: 'web'` na chamada de `registerSchema`. Se a X2 rodar antes da E5, a E5.T4 já tem o passo condicional que corrige esse teste.

Independência: E3.T3 já concentrou a regra em `newPasswordSchema`, usado pela troca de senha, pelo cadastro (`registerSchema`) e pelo aceite de convite (`acceptNewSchema`); E4 (redefinição) e E5 (cadastro com código) também usam esse schema. X2 pode rodar antes ou depois de E4 e E5. Se rodar depois, a redefinição e o cadastro novo herdam a regra sem edição, e o erro chega aos formulários delas como issue de validação no campo da senha (`errors[].path`).

Fonte da lista: "100k-most-used-passwords-NCSC" (NCSC do Reino Unido, a partir do Have I Been Pwned), publicada no SecLists, fixada no commit `1a7bb9127eca9e6ff2fc0301c597fe6e16a0cb56`. Filtro: 12 a 128 caracteres (as mais curtas já são recusadas pelo tamanho), minúsculas, sem repetição. Resultado conferido nesta etapa de planejamento: 1259 senhas.

- [ ] **Step 1: Gerar a lista**

Run (Git Bash, na raiz do repositório):

```bash
URL=https://raw.githubusercontent.com/danielmiessler/SecLists/1a7bb9127eca9e6ff2fc0301c597fe6e16a0cb56/Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt
curl -fsSL "$URL" -o "$TEMP/ncsc-100k.txt"
sha256sum "$TEMP/ncsc-100k.txt"
{
  echo "# Senhas populares com 12 a 128 caracteres, em minúsculas (Spec Endurecimento X2, ASVS 5.0 nível 1)."
  echo "# Fonte: SecLists, Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt"
  echo "# Commit: 1a7bb9127eca9e6ff2fc0301c597fe6e16a0cb56 (sha256 do arquivo de origem: c2e5696882c603b76bb67a47ee970897e5a76fc4c3f5547abe3d0ca340c576e0)"
  echo "# Linhas iniciadas por # são comentários. Regenerar com o comando do Plan X2, Step 1."
  tr -d '\r' < "$TEMP/ncsc-100k.txt" | awk 'length($0) >= 12 && length($0) <= 128' | tr '[:upper:]' '[:lower:]' | LC_ALL=C sort -u
} > backend/src/auth/common-passwords.txt
grep -vc '^#' backend/src/auth/common-passwords.txt
grep -v '^#' backend/src/auth/common-passwords.txt | sha256sum
```

Expected:
- `sha256sum` do arquivo baixado: `c2e5696882c603b76bb67a47ee970897e5a76fc4c3f5547abe3d0ca340c576e0`.
- Contagem: `1259`.
- `sha256sum` do corpo da lista: `91bd61f293a74ebc6ca32aa3e7a3d99438c35862e75567378fbfd88a72104617`.

Se algum valor divergir, pare e relate: a fonte mudou ou o ambiente gerou outra ordenação. Nenhuma linha do corpo começa com `#` (conferido no planejamento), então o cabeçalho não colide com senhas.

- [ ] **Step 2: Escrever o teste que falha**

Crie `backend/tests/password-policy.test.ts`:

```ts
import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { isCommonPassword, newPasswordSchema } from '../src/auth/password-policy.js';
import { registerSchema } from '../src/auth/auth.schemas.js';
import { acceptNewSchema } from '../src/users/users.schemas.js';
import { changePasswordSchema } from '../src/account-access/account-access.schemas.js';
import { AccountAccessModule } from '../src/account-access/account-access.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import { parseInput } from '../src/common/validate.js';
import { createHttpApp, createTestDatabase } from './helpers/crm-test-env.js';
import { AUTH_TEST_SECRET, seedUserWithPassword } from './helpers/auth-test-kit.js';

const COMMON = 'password1234';
const UNCOMMON = 'cavalo-correto-bateria-grampo';
const tooCommon = { message: 'Essa senha é muito comum. Escolha outra.', code: 'PASSWORD_TOO_COMMON' };

function issuesOf(run: () => unknown) {
  try {
    run();
  } catch (error) {
    if (!(error instanceof BadRequestException)) throw error;
    const body = error.getResponse();
    return typeof body === 'object' && 'errors' in body ? body.errors : [];
  }
  return [];
}

describe('lista de senhas comuns (Spec Endurecimento X2)', () => {
  it('reconhece senhas da lista sem diferenciar maiúsculas', () => {
    expect(isCommonPassword(COMMON)).toBe(true);
    expect(isCommonPassword('PassWord1234')).toBe(true);
    expect(isCommonPassword('1q2w3e4r5t6y')).toBe(true);
    expect(isCommonPassword(UNCOMMON)).toBe(false);
  });

  it('newPasswordSchema recusa a senha comum e aceita a incomum', () => {
    expect(newPasswordSchema.safeParse(COMMON).success).toBe(false);
    expect(newPasswordSchema.safeParse(UNCOMMON).success).toBe(true);
  });

  it('o 400 traz PASSWORD_TOO_COMMON no campo da senha em cadastro, aceite de convite e troca', () => {
    expect(issuesOf(() => parseInput(registerSchema, { name: 'Pessoa', email: 'pessoa@example.test', password: COMMON, client: 'web' })))
      .toEqual([{ path: 'password', ...tooCommon }]);
    expect(issuesOf(() => parseInput(acceptNewSchema, { token: 'A'.repeat(43), password: COMMON, passwordConfirmation: COMMON })))
      .toEqual([{ path: 'password', ...tooCommon }]);
    expect(issuesOf(() => parseInput(changePasswordSchema, { currentPassword: 'qualquer', newPassword: COMMON, client: 'web' })))
      .toEqual([{ path: 'newPassword', ...tooCommon }]);
  });

  it('outras issues continuam sem code', () => {
    expect(issuesOf(() => parseInput(changePasswordSchema, { currentPassword: 'qualquer', newPassword: 'curta', client: 'web' })))
      .toEqual([{ path: 'newPassword', message: expect.any(String) }]);
  });
});

describe('troca de senha com senha comum (HTTP)', () => {
  let env: Awaited<ReturnType<typeof createTestDatabase>>;
  let app: NestFastifyApplication;

  beforeAll(async () => {
    vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
    env = await createTestDatabase('password_policy');
    await env.migrate();
    app = await createHttpApp(env.db, AccountAccessModule);
  }, 90_000);
  afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });

  it('POST /auth/password recusa a senha comum com 400 e aceita a incomum', async () => {
    const auth = app.get(AuthService);
    const user = await seedUserWithPassword(env.db, auth);
    const { accessToken } = await auth.issueTokens(user.userId);
    const send = (newPassword: string) => app.inject({
      method: 'POST', url: '/auth/password', headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` },
      payload: { currentPassword: user.password, newPassword, client: 'mobile' },
    });
    const refused = await send(COMMON);
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({ errors: [{ path: 'newPassword', ...tooCommon }] });
    expect((await send(UNCOMMON)).statusCode).toBe(200);
  });
});
```

O token `'A'.repeat(43)` satisfaz `tokenSchema` (`users.schemas.ts:18`, 43 caracteres base64url), o mesmo usado na caracterização da E2.T1; assim, a única issue do aceite é a da senha.

Em `frontend/e2e/account-security.spec.ts`, acrescente:

```ts
test('senha muito comum: erro do servidor no campo "Nova senha" e foco nele', async ({ page }) => {
  const { security } = await openSecurity(page, {
    password: { status: 400, json: { message: 'Dados inválidos', errors: [{ path: 'newPassword', message: 'Essa senha é muito comum. Escolha outra.', code: 'PASSWORD_TOO_COMMON' }] } },
  });
  await security.getByLabel('Senha atual').fill(OLD);
  await security.getByLabel('Nova senha', { exact: true }).fill('password1234');
  await security.getByLabel('Confirmar nova senha').fill('password1234');
  await security.getByRole('button', { name: 'Alterar senha' }).click();
  const next = security.getByLabel('Nova senha', { exact: true });
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute('aria-invalid', 'true');
  await expect(security.getByText('Essa senha é muito comum. Escolha outra.')).toBeVisible();
  await expect(security.getByRole('alert')).toHaveCount(0);
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/password-policy.test.ts`
Expected: FAIL. `isCommonPassword` não existe (`isCommonPassword is not a function`); `newPasswordSchema` aceita `password1234`; as issues não têm `code`; o `POST /auth/password` com a senha comum responde 200.
Run (em `frontend/`, com `npm run frontend:dev` no ar): `npx playwright test e2e/account-security.spec.ts -g "muito comum"`
Expected: FAIL: o foco não vai para "Nova senha" e aparece o alerta geral "Dados inválidos".

- [ ] **Step 4: Implementação mínima**

Substitua `backend/src/auth/password-policy.ts` inteiro por:

```ts
import { readFileSync } from 'node:fs';
import { z } from 'zod';

/** Spec Endurecimento X2: lista versionada (fonte no cabeçalho do arquivo), comparada em minúsculas. */
const COMMON_PASSWORDS = new Set(
  readFileSync(new URL('./common-passwords.txt', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .map((line) => line.toLowerCase()),
);

export const isCommonPassword = (password: string) => COMMON_PASSWORDS.has(password.toLowerCase());

/** Regra única da nova senha (Spec Endurecimento E3.3, E4, E5 e X2): cadastro, aceite de convite, troca e redefinição. */
export const newPasswordSchema = z.string().min(12).max(128).refine((password) => !isCommonPassword(password), {
  message: 'Essa senha é muito comum. Escolha outra.',
  params: { code: 'PASSWORD_TOO_COMMON' },
});
```

Em `backend/src/common/validate.ts`, substitua a função `parseInput` inteira por:

```ts
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException({ message: 'Dados inválidos', errors: result.error.issues.map((issue) => {
      // Regras de negócio declaradas com `refine(..., { params: { code } })` expõem o código à interface (Spec Endurecimento X2).
      const code = issue.code === 'custom' && typeof issue.params?.code === 'string' ? issue.params.code : undefined;
      return { path: issue.path.join('.'), message: issue.message, ...(code ? { code } : {}) };
    }) });
  }
  return result.data;
}
```

Em `frontend/src/features/profile/SecuritySection.tsx`, substitua a função `serverFieldError` inteira por:

```ts
/** Erros do servidor que pertencem a um campo do formulário. */
function serverFieldError(error: unknown): { field: PasswordField; message: string } | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code === 'CURRENT_PASSWORD_INVALID') return { field: 'currentPassword', message: error.message };
  if (error.code === 'PASSWORD_UNCHANGED') return { field: 'newPassword', message: error.message };
  const tooCommon = error.issues.find((issue) => issue.code === 'PASSWORD_TOO_COMMON');
  if (tooCommon) return { field: 'newPassword', message: tooCommon.message };
  return null;
}
```

O tipo `ApiIssue` (`client.ts:308`) já tem `code?: string`; o `readError` já lê `errors` do corpo.

- [ ] **Step 5: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/password-policy.test.ts tests/account-access.test.ts tests/auth-login-throttle.test.ts tests/users-service-characterization.test.ts`
Expected: PASS. As senhas dos seeds e dos testes (`senha-correta-123`, `nova-senha-segura-456`, `primeira-nova-senha-1`, `segunda-nova-senha-2`) não estão na lista.
Run (em `frontend/`): `npx playwright test e2e/account-security.spec.ts`
Expected: PASS (6 testes).

- [ ] **Step 6: Verificação**

Run (raiz): `npm run backend:typecheck` e `npm run frontend:typecheck`. Expected: sem erros.
Run (raiz): `npm run backend:test`. Expected: PASS. Se algum teste existente usar uma senha da lista, troque a senha do teste (não a lista) e registre no relatório.

---

## Etapa E4. E-mails de conta e recuperação de senha

Objetivo da etapa (Spec E4):
- A outbox `email_messages` e o despachante passam a aceitar mensagens de conta, sem empresa: `PASSWORD_RESET` e `PASSWORD_CHANGED` agora, `SIGNUP_CODE` e `SIGNUP_EXISTING_ACCOUNT` na E5.
- Recuperação de senha por link (D6): `POST /auth/password-reset/request` e `/confirm`, token de uso único em `password_reset_tokens`, validade de 30 minutos e sem login automático (Spec 2.3).
- A troca de senha da E3 passa a enviar `PASSWORD_CHANGED`.
- Frontend: "Esqueci minha senha" na tela de acesso e a rota `/redefinir-senha`.
- Migração: 0078 (a Spec chama de "0077 partes 1 e 2"; a numeração mudou porque a 0075 está ocupada).

Ordem obrigatória: **E4.T1 (caracterização da outbox) fica verde antes de qualquer mudança em `backend/src/emails/`.** Ela continua verde até o fim da etapa.

Decisões de plano desta etapa:
- **`PASSWORD_CHANGED` é aviso, não condição.** Se o e-mail de conta estiver indisponível (teto diário, `EMAIL_DISABLED` em produção, `WEB_ORIGIN` inválido), a troca ou a redefinição de senha conclui do mesmo jeito e registra `password_changed_email_unavailable`. Motivo: a regra "503 igual para todos os ramos" (Spec E4.1) existe para não revelar contas nos pedidos públicos; ela não se aplica a quem já provou a posse da senha ou do link. Bloquear a redefinição por falta de cota impediria a pessoa de recuperar a conta.
- **A checagem de boot de `AUTH_DEV_LOG_SECRETS` fica em `emailConfig`** (`emails/emails.config.ts`), e não em `main.ts` (o mapa previa `main.ts`). `emailConfig` roda na construção do `ResendProviderService`, que existe tanto na API quanto no worker; assim os dois processos recusam o boot, e a regra é testável como função pura.
- **O limite por IP vem antes da validação, no controller**, e o limite por e-mail vem no serviço, antes de qualquer consulta, como no login da E2.
- **`RESEND_ENABLED=false` fora de produção** pula o enfileiramento com o log `account_email_skipped_disabled { purpose }`. É um evento separado de `account_email_skipped_test_mode`, para que o diagnóstico diga qual dos dois motivos valeu.
- **Formulários (recomendação 7, aceita):** os formulários novos da E4 e da E5 levam cada issue de validação do servidor (`errors[].path`) ao campo correspondente, com o helper `frontend/src/features/auth/server-issues.ts` criado nesta etapa.

### E4.T1: Caracterização da outbox e do despachante (antes de mexer)

**Files:**
- Test: `backend/tests/email-outbox-characterization.test.ts` (criar)

Fixa o comportamento atual das mensagens de empresa e de convite (Spec 6, "Antes da E4"). Usa `emailStack` de `tests/accountant-xml-fixtures.ts` (transporte substituído por `vi.fn`, nada sai para a rede) e `seedCompany` de `helpers/crm-test-env.ts`. O teste não altera nenhum arquivo de produção.

- [ ] **Step 1: Escrever o teste**

Crie `backend/tests/email-outbox-characterization.test.ts`:

```ts
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { emailErrorCode } from '../src/emails/emails.service.js';
import { EmailProviderError } from '../src/emails/resend-provider.service.js';
import { ACCOUNTANT, emailStack } from './accountant-xml-fixtures.js';
import { createTestDatabase, seedCompany } from './helpers/crm-test-env.js';

/** Plan Endurecimento E4.T1: comportamento da outbox antes dos e-mails de conta. Verde antes e depois da E4. */
let env: Awaited<ReturnType<typeof createTestDatabase>>;
type Stack = ReturnType<typeof emailStack>;

beforeAll(async () => {
  // EmailPayloadService e webOrigin() leem o ambiente na construção ou na chamada.
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY', Buffer.alloc(32, 5).toString('base64'));
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY_ID', 'caracterizacao');
  vi.stubEnv('EMAIL_PAYLOAD_PREVIOUS_KEYS', '{}');
  vi.stubEnv('WEB_ORIGIN', 'http://localhost:3001');
  env = await createTestDatabase('email_outbox_char');
  await env.migrate();
}, 90_000);
afterAll(async () => { await env?.drop(); vi.unstubAllEnvs(); });

const message = { to: ACCOUNTANT, subject: 'Assunto de teste', message: 'Corpo de teste.' };
const rowOf = async (id: string) => (await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.id, id)))[0];

/** Deixa só a mensagem `id` na fila e libera o intervalo mínimo de 1 s do despachante. */
async function dispatchOnly(stack: Stack, id: string) {
  await env.db.update(s.emailMessages).set({ sendStatus: 'CANCELED', encryptedPayload: null, encryptionKeyId: null })
    .where(and(inArray(s.emailMessages.sendStatus, ['QUEUED', 'RETRYING']), ne(s.emailMessages.id, id)));
  await env.db.update(s.emailMessages).set({ lastAttemptAt: new Date(0) }).where(isNotNull(s.emailMessages.lastAttemptAt));
  await stack.dispatcher.dispatchOne();
  return rowOf(id);
}

async function seedInvitation(world: Awaited<ReturnType<typeof seedCompany>>) {
  const email = `delivered+${randomUUID().slice(0, 8)}@resend.dev`;
  const token = randomBytes(32).toString('base64url');
  const [invite] = await env.db.insert(s.userInvitations).values({
    accountId: world.accountId, invitedName: 'Convidada', emailNormalized: email, createdByUserId: world.ownerId,
    tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 86_400_000),
  }).returning();
  await env.db.insert(s.userInvitationCompanies).values({ invitationId: invite.id, accountId: world.accountId, companyId: world.companyId });
  return { invite, token, email };
}

async function enqueueInvitation(stack: Stack, world: Awaited<ReturnType<typeof seedCompany>>) {
  const { invite, token, email } = await seedInvitation(world);
  const queued = await env.db.transaction((tx) => stack.emails.enqueueInvitationInTx(tx, { companyId: world.companyId, userId: world.ownerId },
    { id: invite.id, version: invite.version, email, name: 'Convidada', accountName: 'Conta', companies: ['Empresa de teste'] }, token));
  return { invite, queued };
}

describe('outbox de empresa (caracterização)', () => {
  it('enfileira, despacha com o transporte substituído e chega a ACCEPTED', async () => {
    const world = await seedCompany(env.db);
    const stack = emailStack(env.db);
    const queued = await stack.emails.enqueue({ companyId: world.companyId, userId: world.ownerId }, message, `char/${randomUUID()}`, 'MESSAGE');
    expect(queued).toMatchObject({ companyId: world.companyId, purpose: 'MESSAGE', to: ACCOUNTANT, sendStatus: 'QUEUED' });
    const row = await dispatchOnly(stack, queued.id);
    expect(row.sendStatus).toBe('ACCEPTED');
    expect(row.providerEmailId).toBe(await stack.send.mock.results[0].value);
    expect(stack.send).toHaveBeenCalledTimes(1);
    expect(stack.send.mock.calls[0][1]).toBe(`gestaonf-email/${queued.id}`);
    expect(stack.send.mock.calls[0][0]).toMatchObject({ from: stack.config.from, to: ACCOUNTANT, subject: message.subject });
  });

  it('chave repetida: mesmo conteúdo devolve a mesma mensagem; conteúdo diferente dá EMAIL_KEY_REUSED', async () => {
    const world = await seedCompany(env.db);
    const stack = emailStack(env.db);
    const ctx = { companyId: world.companyId, userId: world.ownerId };
    const key = `char-key/${randomUUID()}`;
    const first = await stack.emails.enqueue(ctx, message, key, 'MESSAGE');
    const again = await stack.emails.enqueue(ctx, message, key, 'MESSAGE');
    expect(again.id).toBe(first.id);
    const reused = await stack.emails.enqueue(ctx, { ...message, subject: 'Outro assunto' }, key, 'MESSAGE').catch((error: unknown) => error);
    expect(emailErrorCode(reused)).toBe('EMAIL_KEY_REUSED');
  });

  it('limite diário por empresa dá 429 EMAIL_DAILY_LIMIT', async () => {
    const world = await seedCompany(env.db);
    const stack = emailStack(env.db, { EMAIL_COMPANY_DAILY_LIMIT: '2' });
    const ctx = { companyId: world.companyId, userId: world.ownerId };
    await stack.emails.enqueue(ctx, message, `char-limit/${randomUUID()}`, 'MESSAGE');
    await stack.emails.enqueue(ctx, message, `char-limit/${randomUUID()}`, 'MESSAGE');
    await expect(stack.emails.enqueue(ctx, message, `char-limit/${randomUUID()}`, 'MESSAGE'))
      .rejects.toMatchObject({ status: 429, response: { code: 'EMAIL_DAILY_LIMIT' } });
  });

  it('modo teste recusa destinatário externo com EMAIL_RECIPIENT_NOT_ALLOWED', async () => {
    const world = await seedCompany(env.db);
    const stack = emailStack(env.db);
    await expect(stack.emails.enqueue({ companyId: world.companyId, userId: world.ownerId }, { ...message, to: 'externo@example.test' }, `char-test/${randomUUID()}`, 'MESSAGE'))
      .rejects.toMatchObject({ status: 400, response: { code: 'EMAIL_RECIPIENT_NOT_ALLOWED' } });
  });

  it('autor sem vínculo ativo: FAILED com company_access_revoked, sem envio', async () => {
    const world = await seedCompany(env.db);
    const stack = emailStack(env.db);
    const queued = await stack.emails.enqueue({ companyId: world.companyId, userId: world.ownerId }, message, `char-member/${randomUUID()}`, 'ACCOUNTANT_XML');
    await env.db.update(s.companyUsers).set({ status: 'INACTIVE' })
      .where(and(eq(s.companyUsers.companyId, world.companyId), eq(s.companyUsers.userId, world.ownerId)));
    const row = await dispatchOnly(stack, queued.id);
    expect(row).toMatchObject({ sendStatus: 'FAILED', lastErrorCode: 'company_access_revoked' });
    expect(stack.send).not.toHaveBeenCalled();
  });

  it('falha transitória do provedor vai para RETRYING', async () => {
    const world = await seedCompany(env.db);
    const stack = emailStack(env.db);
    const queued = await stack.emails.enqueue({ companyId: world.companyId, userId: world.ownerId }, message, `char-retry/${randomUUID()}`, 'MESSAGE');
    stack.send.mockRejectedValueOnce(new EmailProviderError('rate_limit_exceeded', true, false, 1000));
    const row = await dispatchOnly(stack, queued.id);
    expect(row).toMatchObject({ sendStatus: 'RETRYING', lastErrorCode: 'rate_limit_exceeded', attempts: 1 });
  });
});

describe('outbox de convite (caracterização)', () => {
  it('payload cifrado, sem texto puro; limpo ao chegar em ACCEPTED', async () => {
    const world = await seedCompany(env.db);
    const stack = emailStack(env.db);
    const { invite, queued } = await enqueueInvitation(stack, world);
    const before = await rowOf(queued.id);
    expect(before).toMatchObject({ invitationId: invite.id, invitationVersion: 1, textBody: null, htmlBody: null });
    expect(before.encryptedPayload).not.toBeNull();
    const row = await dispatchOnly(stack, queued.id);
    expect(row).toMatchObject({ sendStatus: 'ACCEPTED', encryptedPayload: null, encryptionKeyId: null });
    expect(stack.send.mock.calls[0][0].html).toContain('Aceitar convite');
  });

  it('convite revogado: CANCELED sem envio e payload apagado', async () => {
    const world = await seedCompany(env.db);
    const stack = emailStack(env.db);
    const { invite, queued } = await enqueueInvitation(stack, world);
    await env.db.update(s.userInvitations).set({ status: 'REVOKED', revokedAt: new Date() }).where(eq(s.userInvitations.id, invite.id));
    const row = await dispatchOnly(stack, queued.id);
    expect(row).toMatchObject({ sendStatus: 'CANCELED', encryptedPayload: null });
    expect(stack.send).not.toHaveBeenCalled();
  });

  it('convite com versão trocada: CANCELED sem envio', async () => {
    const world = await seedCompany(env.db);
    const stack = emailStack(env.db);
    const { invite, queued } = await enqueueInvitation(stack, world);
    await env.db.update(s.userInvitations).set({ version: 2 }).where(eq(s.userInvitations.id, invite.id));
    const row = await dispatchOnly(stack, queued.id);
    expect(row).toMatchObject({ sendStatus: 'CANCELED', encryptedPayload: null });
    expect(stack.send).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Rodar e ver passar no código atual**

Run (em `backend/`): `npx vitest run tests/email-outbox-characterization.test.ts`
Expected: PASS (9 testes). Este teste caracteriza o comportamento existente: ele precisa passar **antes** de qualquer mudança. Se algum falhar, o teste está descrevendo errado o comportamento atual: corrija o teste (nunca o código de produção) e relate a diferença.

- [ ] **Step 3: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E4.T2: Migração 0078, e-mails sem empresa e `password_reset_tokens`

**Files:**
- Modify: `backend/database/src/schema.ts` (bloco `export const emailMessages = pgTable(`; nova tabela `passwordResetTokens` logo depois do bloco `authSessions`)
- Create (gerado): `backend/database/drizzle/0078_account_emails.sql` + `meta/0078_snapshot.json` + entrada no `meta/_journal.json`
- Test: `backend/tests/security-migrations.test.ts` (acrescentar)

Além do que a Spec E4.1 lista, esta migração acrescenta `email_messages_sensitive_source_chk` (`invitation_id` e `sensitive_ref` nunca juntos). Motivo: o despachante decifra com o AAD de uma das duas fontes; com as duas preenchidas, a escolha ficaria ambígua. A restrição é barata e torna o estado impossível.

- [ ] **Step 1: Escrever o teste que falha**

Ao final de `backend/tests/security-migrations.test.ts`, acrescente (os imports de `sql`, `env`, `columns`, `regclass` e `violatedConstraint` já existem; acrescente `import { randomUUID } from 'node:crypto';` e `import * as s from '@gestaonf/database/schema';` se ainda não estiverem no arquivo):

```ts
const failureOf = (operation: Promise<unknown>) => operation.then(() => null, (error: unknown) => violatedConstraint(error) ?? 'erro sem constraint');
const accountEmail = (overrides: Partial<typeof s.emailMessages.$inferInsert> = {}) => env.db.insert(s.emailMessages).values({
  companyId: null, createdByUserId: null, requestKey: `conta/${randomUUID()}`, requestHash: '0'.repeat(64), purpose: 'PASSWORD_CHANGED',
  fromAddress: 'no-reply@gestaonf.test', toAddress: 'pessoa@example.test', subject: 'Aviso', textBody: 'texto', htmlBody: '<p>texto</p>', testMode: false,
  ...overrides,
});

describe('E4: e-mails de conta e tokens de redefinição (Spec Endurecimento E4.1 e E4.2)', () => {
  it('email_messages aceita mensagem sem empresa e tem sensitive_ref varchar(120)', async () => {
    const all = await columns('email_messages');
    expect(all.find((c) => c.column_name === 'company_id')).toMatchObject({ is_nullable: 'YES' });
    expect(all.find((c) => c.column_name === 'created_by_user_id')).toMatchObject({ is_nullable: 'YES' });
    expect(all.find((c) => c.column_name === 'sensitive_ref')).toMatchObject({ is_nullable: 'YES' });
    expect(await failureOf(accountEmail())).toBeNull();
  });

  it('sem empresa só com finalidade de conta, e finalidade de conta só sem empresa', async () => {
    expect(await failureOf(accountEmail({ purpose: 'MESSAGE' }))).toBe('email_messages_account_purpose_chk');
  });

  it('empresa e autor são nulos juntos', async () => {
    const [user] = await env.db.execute<{ id: string }>(sql`insert into users (name, email) values ('Autor', ${`autor-${randomUUID()}@example.test`}) returning id`);
    expect(await failureOf(accountEmail({ createdByUserId: user.id }))).toBe('email_messages_account_author_chk');
  });

  it('request_key é único entre as mensagens de conta', async () => {
    const requestKey = `conta/${randomUUID()}`;
    expect(await failureOf(accountEmail({ requestKey }))).toBeNull();
    expect(await failureOf(accountEmail({ requestKey }))).toBe('email_messages_account_request_uq');
  });

  it('com sensitive_ref, só payload cifrado; sem as duas fontes juntas', async () => {
    const sensitive = { sensitiveRef: `password-reset:${randomUUID()}`, textBody: null, htmlBody: null, purpose: 'PASSWORD_RESET' };
    expect(await failureOf(accountEmail({ ...sensitive, textBody: 'segredo' }))).toBe('email_messages_content_chk');
    expect(await failureOf(accountEmail({ ...sensitive, encryptedPayload: 'iv.tag.dados', encryptionKeyId: 'v1' }))).toBeNull();
    expect(await failureOf(accountEmail({ ...sensitive, sendStatus: 'ACCEPTED', providerEmailId: randomUUID(), acceptedAt: new Date() }))).toBeNull();
    expect(await regclass('public.email_messages_account_created_idx')).toBe('email_messages_account_created_idx');
  });

  it('password_reset_tokens: no máximo um token ativo por usuário', async () => {
    const [user] = await env.db.execute<{ id: string }>(sql`insert into users (name, email) values ('Redefinição', ${`reset-${randomUUID()}@example.test`}) returning id`);
    const token = () => ({ userId: user.id, tokenHash: randomUUID().replace(/-/g, '').padEnd(64, '0'), expiresAt: new Date(Date.now() + 1_800_000) });
    const [first] = await env.db.insert(s.passwordResetTokens).values(token()).returning();
    expect(await failureOf(env.db.insert(s.passwordResetTokens).values(token()))).toBe('password_reset_tokens_active_user_uq');
    await env.db.update(s.passwordResetTokens).set({ supersededAt: new Date() }).where(sql`${s.passwordResetTokens.id} = ${first.id}`);
    expect(await failureOf(env.db.insert(s.passwordResetTokens).values(token()))).toBeNull();
    expect(await failureOf(env.db.insert(s.passwordResetTokens).values({ ...token(), tokenHash: first.tokenHash, consumedAt: new Date() })))
      .toBe('password_reset_tokens_token_hash_uq');
  });
});
```

Observação: os dois `insert into users` acima não informam `email_verified_at`; a E5 acrescenta essa coluna a eles, como na E3.T1.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/security-migrations.test.ts`
Expected: FAIL nos 6 testes novos. O arquivo pode nem compilar no Vitest (`s.passwordResetTokens` indefinido e `sensitiveRef` desconhecido); a falha esperada no primeiro teste é `expected { is_nullable: 'NO' } to match object { is_nullable: 'YES' }`.

- [ ] **Step 3: Alterar o schema e gerar a migração**

1. Na raiz, rode `git status --short backend/database` e confirme que a 0075 alheia e as alterações alheias de `schema.ts` continuam intocadas.
2. Em `backend/database/src/schema.ts`, no bloco `export const emailMessages = pgTable('email_messages', {`:
   - troque `companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),` por:

```ts
  /** Nulo só nas mensagens de conta (Spec Endurecimento E4.1); a FK composta não se aplica com nulos (MATCH SIMPLE). */
  companyId: uuid('company_id').references(() => companies.id, { onDelete: 'restrict' }),
```

   - troque `createdByUserId: uuid('created_by_user_id').notNull(),` por:

```ts
  createdByUserId: uuid('created_by_user_id'),
```

   - depois de `invitationVersion: integer('invitation_version'),`, acrescente:

```ts
  /** AAD do payload cifrado das mensagens de conta (`password-reset:<id>`, `signup:<id>:<versão>`). Sem FK: a limpeza dos tokens não pode travar. */
  sensitiveRef: varchar('sensitive_ref', { length: 120 }),
```

   - troque a linha inteira de `check('email_messages_content_chk', …)` por:

```ts
  check('email_messages_content_chk', sql`(${t.invitationId} IS NULL AND ${t.sensitiveRef} IS NULL AND ${t.textBody} IS NOT NULL AND ${t.htmlBody} IS NOT NULL AND ${t.encryptedPayload} IS NULL) OR ((${t.invitationId} IS NOT NULL OR ${t.sensitiveRef} IS NOT NULL) AND ${t.textBody} IS NULL AND ${t.htmlBody} IS NULL AND ((${t.encryptedPayload} IS NOT NULL AND ${t.encryptionKeyId} IS NOT NULL) OR ${t.sendStatus} IN ('ACCEPTED','FAILED','UNKNOWN','CANCELED')))`),
```

   - depois de `check('email_messages_accepted_chk', …),`, acrescente:

```ts
  check('email_messages_account_purpose_chk', sql`(${t.companyId} IS NULL) = (${t.purpose} IN ('SIGNUP_CODE','SIGNUP_EXISTING_ACCOUNT','PASSWORD_RESET','PASSWORD_CHANGED'))`),
  check('email_messages_account_author_chk', sql`(${t.companyId} IS NULL) = (${t.createdByUserId} IS NULL)`),
  check('email_messages_sensitive_source_chk', sql`${t.invitationId} IS NULL OR ${t.sensitiveRef} IS NULL`),
  uniqueIndex('email_messages_account_request_uq').on(t.requestKey).where(sql`${t.companyId} IS NULL`),
  index('email_messages_account_created_idx').on(t.createdAt).where(sql`${t.companyId} IS NULL`),
```

3. Logo depois do bloco `export const authSessions = pgTable(…);`, acrescente:

```ts
/** Spec Endurecimento E4.2: token de redefinição de senha. Só o sha256 é guardado; no máximo um ativo por usuário. */
export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: char('token_hash', { length: 64 }).notNull().unique('password_reset_tokens_token_hash_uq'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  supersededAt: timestamp('superseded_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex('password_reset_tokens_active_user_uq').on(t.userId).where(sql`${t.consumedAt} IS NULL AND ${t.supersededAt} IS NULL`),
  index('password_reset_tokens_expires_idx').on(t.expiresAt),
]);
```

4. Em `backend/database/`, rode `npx drizzle-kit generate --name account_emails`.
5. Confira o SQL gerado. A ordem e a formatação podem variar, mas ele deve conter estas instruções, e nada mais:
   - `CREATE TABLE "password_reset_tokens"` com as 7 colunas e `CONSTRAINT "password_reset_tokens_token_hash_uq" UNIQUE("token_hash")`;
   - `ALTER TABLE "email_messages" ALTER COLUMN "company_id" DROP NOT NULL`;
   - `ALTER TABLE "email_messages" ALTER COLUMN "created_by_user_id" DROP NOT NULL`;
   - `ALTER TABLE "email_messages" ADD COLUMN "sensitive_ref" varchar(120)`;
   - `ALTER TABLE "password_reset_tokens" ADD CONSTRAINT … FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade`;
   - `CREATE UNIQUE INDEX "password_reset_tokens_active_user_uq" … WHERE …`, `CREATE INDEX "password_reset_tokens_expires_idx"`;
   - `CREATE UNIQUE INDEX "email_messages_account_request_uq" … WHERE "email_messages"."company_id" IS NULL` e `CREATE INDEX "email_messages_account_created_idx" … WHERE …`;
   - `ALTER TABLE "email_messages" DROP CONSTRAINT "email_messages_content_chk"` seguido do `ADD CONSTRAINT "email_messages_content_chk" CHECK (…)` novo;
   - `ADD CONSTRAINT` de `email_messages_account_purpose_chk`, `email_messages_account_author_chk` e `email_messages_sensitive_source_chk`.

   Se houver qualquer outra instrução (por exemplo, algo das alterações alheias de `schema.ts`), siga o procedimento de bloqueio de E2.T4: desfaça só os artefatos desta migração e relate.

   As linhas existentes de `email_messages` têm empresa, autor e finalidade de empresa, então os CHECKs novos valem para elas sem backfill.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/security-migrations.test.ts tests/email-outbox-characterization.test.ts`
Expected: PASS. A caracterização da outbox continua verde com o schema novo.

- [ ] **Step 5: Verificação**

Run (raiz): `npm run db:check`. Expected: sem problemas.
Run (raiz): `npm run backend:typecheck`.
Expected: erros de tipo **só** em `backend/src/emails/email-dispatch.service.ts`, porque `row.companyId` e `row.createdByUserId` passaram a aceitar nulo. A E4.T3, a tarefa seguinte, reescreve esse arquivo e devolve o typecheck ao verde; não aplique correção provisória. Execute E4.T2 e E4.T3 em sequência, sem outra tarefa entre elas. Qualquer erro em outro arquivo bloqueia: relate.

### E4.T3: Despachante com mensagens de conta

**Files:**
- Modify: `backend/src/emails/email-dispatch.service.ts` (arquivo inteiro, 87 linhas)
- Test: `backend/tests/account-emails.test.ts` (criar)

Mudanças (Spec E4.1, "Despachante"):
- `company_id IS NULL`: pula a checagem de vínculo e permissão (linhas 42-44 atuais) e a supressão por empresa (linhas 49-52).
- `sensitive_ref` preenchido: antes de enviar, confere se o segredo ainda vale (`accountSecretUsable`); se não valer, cancela e apaga o payload, como o convite revogado.
- Decifra com AAD = `sensitive_ref` e apaga o payload ao chegar em `ACCEPTED`.
- O resto do arquivo é igual, linha a linha: as mensagens de empresa e de convite seguem cobertas pela caracterização da E4.T1.

`accountSecretUsable` conhece só `password-reset:<id>` nesta etapa; a E5 acrescenta `signup:<id>:<versão>`. Prefixo desconhecido cancela a mensagem (falha fechada).

- [ ] **Step 1: Escrever o teste que falha**

Crie `backend/tests/account-emails.test.ts`:

```ts
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { EmailPayloadService } from '../src/emails/email-payload.service.js';
import { emailStack, PRODUCTION_EMAIL_ENV } from './accountant-xml-fixtures.js';
import { createTestDatabase } from './helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
type Stack = ReturnType<typeof emailStack>;

beforeAll(async () => {
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY', Buffer.alloc(32, 9).toString('base64'));
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY_ID', 'conta');
  vi.stubEnv('EMAIL_PAYLOAD_PREVIOUS_KEYS', '{}');
  vi.stubEnv('WEB_ORIGIN', 'http://localhost:3001');
  env = await createTestDatabase('account_emails');
  await env.migrate();
}, 90_000);
afterAll(async () => { await env?.drop(); vi.unstubAllEnvs(); });

const rowOf = async (id: string) => (await env.db.select().from(s.emailMessages).where(eq(s.emailMessages.id, id)))[0];

/** Deixa só a mensagem `id` na fila e libera o intervalo mínimo de 1 s do despachante. */
async function dispatchOnly(stack: Stack, id: string) {
  await env.db.update(s.emailMessages).set({ sendStatus: 'CANCELED', encryptedPayload: null, encryptionKeyId: null })
    .where(and(inArray(s.emailMessages.sendStatus, ['QUEUED', 'RETRYING']), ne(s.emailMessages.id, id)));
  await env.db.update(s.emailMessages).set({ lastAttemptAt: new Date(0) }).where(isNotNull(s.emailMessages.lastAttemptAt));
  await stack.dispatcher.dispatchOne();
  return rowOf(id);
}

async function seedUser() {
  const [user] = await env.db.insert(s.users).values({ name: 'Pessoa', email: `${randomUUID()}@example.test`, emailVerifiedAt: new Date() }).returning();
  return user;
}

async function seedResetToken(userId: string, state: Partial<typeof s.passwordResetTokens.$inferInsert> = {}) {
  const [token] = await env.db.insert(s.passwordResetTokens).values({
    userId, tokenHash: createHash('sha256').update(randomUUID()).digest('hex'), expiresAt: new Date(Date.now() + 1_800_000), ...state,
  }).returning();
  return token;
}

/** Linha de conta gravada diretamente (a E4.T5 cria o caminho de serviço), com o mesmo remetente e modo do stack. */
async function insertAccountRow(stack: Stack, values: Partial<typeof s.emailMessages.$inferInsert>) {
  const [row] = await env.db.insert(s.emailMessages).values({
    companyId: null, createdByUserId: null, requestKey: `conta/${randomUUID()}`, requestHash: '0'.repeat(64), purpose: 'PASSWORD_CHANGED',
    fromAddress: stack.config.from, toAddress: 'pessoa@example.test', subject: 'Aviso de conta', textBody: 'texto do aviso', htmlBody: '<p>texto do aviso</p>',
    testMode: stack.config.testMode, ...values,
  }).returning();
  return row;
}

async function insertResetRow(stack: Stack, tokenId: string) {
  const ref = `password-reset:${tokenId}`;
  const encrypted = new EmailPayloadService().encrypt({ text: 'link secreto', html: '<p>link secreto</p>' }, ref);
  return insertAccountRow(stack, { purpose: 'PASSWORD_RESET', sensitiveRef: ref, textBody: null, htmlBody: null, ...encrypted });
}

describe('despachante: mensagens de conta (Spec Endurecimento E4.1)', () => {
  it('mensagem sem empresa sai sem checagem de vínculo', async () => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const row = await insertAccountRow(stack, {});
    const sent = await dispatchOnly(stack, row.id);
    expect(sent.sendStatus).toBe('ACCEPTED');
    expect(stack.send.mock.calls[0][0]).toMatchObject({ to: 'pessoa@example.test', text: 'texto do aviso' });
  });

  it('PASSWORD_RESET de token válido: decifra com AAD = sensitive_ref e apaga o payload em ACCEPTED', async () => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const user = await seedUser();
    const token = await seedResetToken(user.id);
    const row = await insertResetRow(stack, token.id);
    const sent = await dispatchOnly(stack, row.id);
    expect(sent).toMatchObject({ sendStatus: 'ACCEPTED', encryptedPayload: null, encryptionKeyId: null });
    expect(stack.send.mock.calls[0][0]).toMatchObject({ text: 'link secreto', html: '<p>link secreto</p>' });
  });

  it.each([
    ['consumido', { consumedAt: new Date() }],
    ['substituído', { supersededAt: new Date() }],
    ['vencido', { expiresAt: new Date(Date.now() - 1000) }],
  ])('PASSWORD_RESET de token %s: CANCELED sem envio e sem payload', async (_label, state) => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const user = await seedUser();
    const token = await seedResetToken(user.id, state);
    const row = await insertResetRow(stack, token.id);
    expect(await dispatchOnly(stack, row.id)).toMatchObject({ sendStatus: 'CANCELED', encryptedPayload: null });
    expect(stack.send).not.toHaveBeenCalled();
  });

  it('PASSWORD_RESET de token apagado pela limpeza: CANCELED', async () => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const row = await insertResetRow(stack, randomUUID());
    expect(await dispatchOnly(stack, row.id)).toMatchObject({ sendStatus: 'CANCELED', encryptedPayload: null });
    expect(stack.send).not.toHaveBeenCalled();
  });

  it('sensitive_ref de prefixo desconhecido: CANCELED (falha fechada)', async () => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const ref = `desconhecido:${randomUUID()}`;
    const encrypted = new EmailPayloadService().encrypt({ text: 'x', html: 'x' }, ref);
    const row = await insertAccountRow(stack, { purpose: 'PASSWORD_RESET', sensitiveRef: ref, textBody: null, htmlBody: null, ...encrypted });
    expect(await dispatchOnly(stack, row.id)).toMatchObject({ sendStatus: 'CANCELED' });
    expect(stack.send).not.toHaveBeenCalled();
  });
});
```

O `seedUser` já informa `emailVerifiedAt`, que vira obrigatório na E5.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/account-emails.test.ts`
Expected: FAIL nos 7 testes. O despachante atual roda a checagem de vínculo com `company_id` nulo: toda linha de conta termina `FAILED` com `company_access_revoked`, em vez de `ACCEPTED` (dois primeiros testes) ou `CANCELED` (demais).

- [ ] **Step 3: Implementação mínima**

Substitua `backend/src/emails/email-dispatch.service.ts` inteiro por:

```ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import { accounts, companies, companyUsers, emailAttachments, emailMessages, passwordResetTokens, userInvitations, userInvitationCompanies } from '@gestaonf/database/schema';
import { and, asc, desc, eq, inArray, lte, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.module.js';
import { allowedTestRecipient } from './emails.config.js';
import { EmailsService, type EmailTransaction } from './emails.service.js';
import { EmailProviderError, ResendProviderService } from './resend-provider.service.js';
import { EmailPayloadService } from './email-payload.service.js';
import { companyAvailable } from '../accounts/account-policy.js';

/** O lease precisa superar o timeout do provedor (15 s, ou 60 s com anexo) mais a leitura e a codificação do anexo, com margem. */
export const LEASE_MS = 60_000;
export const LEASE_WITH_ATTACHMENT_MS = 120_000;

/**
 * Spec Endurecimento E4.1: a mensagem de conta só sai enquanto o segredo que ela carrega ainda vale.
 * Prefixo desconhecido ou linha apagada pela limpeza: não sai (falha fechada).
 */
async function accountSecretUsable(tx: EmailTransaction, ref: string, now: Date): Promise<boolean> {
  const reset = /^password-reset:([0-9a-f-]{36})$/.exec(ref);
  if (reset) {
    const [token] = await tx.select({ consumedAt: passwordResetTokens.consumedAt, supersededAt: passwordResetTokens.supersededAt, expiresAt: passwordResetTokens.expiresAt })
      .from(passwordResetTokens).where(eq(passwordResetTokens.id, reset[1])).limit(1);
    return !!token && !token.consumedAt && !token.supersededAt && token.expiresAt > now;
  }
  return false;
}

@Injectable()
export class EmailDispatchService {
  private readonly logger = new Logger(EmailDispatchService.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService, @Inject(ResendProviderService) private readonly provider: ResendProviderService, @Inject(EmailsService) private readonly emails: EmailsService, @Inject(EmailPayloadService) private readonly payloads: EmailPayloadService) {}

  async dispatchOne() {
    if (!this.provider.config.enabled) return;
    const claimed = await this.database.db.transaction(async tx => {
      const lock = await tx.execute(sql`select pg_try_advisory_xact_lock(hashtextextended('resend-dispatch',0)) as acquired`);
      if (!lock[0]?.acquired) return null;
      const now = new Date();
      const [last] = await tx.select({ at: emailMessages.lastAttemptAt }).from(emailMessages).where(sql`${emailMessages.lastAttemptAt} is not null`).orderBy(desc(emailMessages.lastAttemptAt)).limit(1);
      if (last?.at && now.getTime() - last.at.getTime() < 1000) return null;
      const [row] = await tx.select().from(emailMessages).where(or(and(inArray(emailMessages.sendStatus, ['QUEUED', 'RETRYING']), lte(emailMessages.availableAt, now)), and(eq(emailMessages.sendStatus, 'SENDING'), lte(emailMessages.leaseUntil, now)))).orderBy(asc(emailMessages.availableAt), asc(emailMessages.createdAt)).limit(1).for('update', { skipLocked: true });
      if (!row) return null;
      const cancel = async () => {
        await tx.update(emailMessages).set({ sendStatus: 'CANCELED', encryptedPayload: null, encryptionKeyId: null, leaseToken: null, leaseUntil: null, updatedAt: now }).where(eq(emailMessages.id, row.id)); return null;
      };
      if (row.invitationId) {
        const [invite] = await tx.select().from(userInvitations).where(eq(userInvitations.id, row.invitationId));
        const targets = await tx.select({ id: userInvitationCompanies.companyId }).from(userInvitationCompanies).where(eq(userInvitationCompanies.invitationId, row.invitationId));
        const usable = targets.length ? await tx.select({ id: companies.id }).from(companies).where(and(inArray(companies.id, targets.map(t => t.id)), companyAvailable(companies.id))) : [];
        if (!invite || invite.status !== 'PENDING' || invite.version !== row.invitationVersion || invite.expiresAt <= now || !targets.length || usable.length !== targets.length) return cancel();
      }
      if (row.sensitiveRef && !(await accountSecretUsable(tx, row.sensitiveRef, now))) return cancel();
      const finish = async (code: string) => { await tx.update(emailMessages).set({ sendStatus: row.mayHaveSent ? 'UNKNOWN' : 'FAILED', lastErrorCode: code, leaseToken: null, leaseUntil: null, updatedAt: now }).where(eq(emailMessages.id, row.id)); return null; };
      if (row.firstAttemptAt && now.getTime() - row.firstAttemptAt.getTime() >= 23 * 60 * 60_000) return finish('idempotency_window_expired');
      if (row.attempts >= 8) return finish('attempts_exhausted');
      const companyId = row.companyId, authorId = row.createdByUserId;
      // Mensagens de conta (Spec Endurecimento E4.1) não têm empresa nem autor: sem checagem de vínculo nem supressão por empresa.
      if (companyId && authorId) {
        const [member] = await tx.select({ id: companyUsers.userId, ownerUserId: accounts.ownerUserId }).from(companyUsers).innerJoin(companies, eq(companies.id, companyUsers.companyId)).innerJoin(accounts, eq(accounts.id, companies.accountId)).where(and(eq(companyUsers.companyId, companyId), eq(companyUsers.userId, authorId), eq(companyUsers.status, 'ACTIVE'), eq(companies.status, 'ACTIVE'), companyAvailable(companies.id))).limit(1);
        if (!member) return finish('company_access_revoked');
        if (['MESSAGE', 'TEST'].includes(row.purpose) && member.ownerUserId !== authorId) return finish('send_permission_revoked');
      }
      const config = this.provider.config;
      if (config.testMode && !allowedTestRecipient(row.toAddress, config)) return finish('test_recipient_restricted');
      // A row keeps its original test-mode and sender snapshot across configuration changes.
      if (row.testMode !== config.testMode || row.fromAddress !== config.from) return finish('configuration_changed');
      if (!config.testMode && companyId) {
        const [suppressed] = await tx.select({ id: emailMessages.id }).from(emailMessages).where(and(eq(emailMessages.companyId, companyId), eq(emailMessages.toAddress, row.toAddress), inArray(emailMessages.deliveryStatus, ['BOUNCED', 'COMPLAINED', 'SUPPRESSED']))).limit(1);
        if (suppressed) return finish('recipient_suppressed');
      }
      const [attached] = await tx.select({ id: emailAttachments.id }).from(emailAttachments).where(eq(emailAttachments.emailMessageId, row.id)).limit(1);
      const [result] = await tx.update(emailMessages).set({ sendStatus: 'SENDING', attempts: row.attempts + 1, firstAttemptAt: row.firstAttemptAt ?? now, lastAttemptAt: now, leaseToken: randomUUID(), leaseUntil: new Date(now.getTime() + (attached ? LEASE_WITH_ATTACHMENT_MS : LEASE_MS)), mayHaveSent: true, updatedAt: now }).where(eq(emailMessages.id, row.id)).returning();
      return { row: result, previouslyUncertain: row.mayHaveSent };
    });
    if (!claimed) return;
    const { row, previouslyUncertain } = claimed;
    // AAD do payload cifrado: convite (id:versão) ou mensagem de conta (sensitive_ref). Sem AAD, o conteúdo está em texto puro.
    const aad = row.invitationId ? `${row.invitationId}:${row.invitationVersion}` : row.sensitiveRef;
    let providerId: string | null = null, failure: EmailProviderError | null = null;
    // Bytes congelados no enfileiramento: a retentativa reenvia o mesmo anexo com a mesma Idempotency-Key.
    const attachments = await this.database.db.select({ filename: emailAttachments.filename, content: emailAttachments.content })
      .from(emailAttachments).where(eq(emailAttachments.emailMessageId, row.id)).orderBy(asc(emailAttachments.filename));
    try {
      let content: { text: string; html: string };
      try { content = aad ? this.payloads.decrypt(row.encryptedPayload!, row.encryptionKeyId!, aad) : { text: row.textBody!, html: row.htmlBody! }; }
      catch { throw new EmailProviderError('sensitive_payload_unavailable', false, false); }
      providerId = await this.provider.send({ from: row.fromAddress, to: row.toAddress, subject: row.subject, ...content, ...(row.replyTo ? { reply_to: row.replyTo } : {}), ...(attachments.length ? { attachments: attachments.map(item => ({ filename: item.filename, content: item.content.toString('base64') })) } : {}) }, `gestaonf-email/${row.id}`);
    }
    catch (error) { failure = error instanceof EmailProviderError ? error : new EmailProviderError('network_error', true, true); }
    await this.database.db.transaction(async tx => {
      const [current] = await tx.select().from(emailMessages).where(and(eq(emailMessages.id, row.id), eq(emailMessages.leaseToken, row.leaseToken!))).for('update');
      if (!current) return;
      const now = new Date();
      if (providerId) {
        const [accepted] = await tx.update(emailMessages).set({ sendStatus: 'ACCEPTED', providerEmailId: providerId, acceptedAt: now, lastErrorCode: null, leaseToken: null, leaseUntil: null, ...(aad ? { encryptedPayload: null, encryptionKeyId: null } : {}), updatedAt: now }).where(eq(emailMessages.id, row.id)).returning();
        await this.emails.applyEvents(tx, accepted);
      } else {
        const ambiguous = previouslyUncertain || failure!.ambiguous;
        const deadline = row.firstAttemptAt!.getTime() + 23 * 60 * 60_000;
        const next = new Date(now.getTime() + Math.max(Math.min(60 * 60_000, 5_000 * 2 ** row.attempts), failure!.retryAfterMs));
        const retry = failure!.retryable && row.attempts < 8 && next.getTime() < deadline;
        await tx.update(emailMessages).set({ sendStatus: retry ? 'RETRYING' : ambiguous ? 'UNKNOWN' : 'FAILED', mayHaveSent: ambiguous, availableAt: next, lastErrorCode: failure!.code, leaseToken: null, leaseUntil: null, updatedAt: now }).where(eq(emailMessages.id, row.id));
      }
    });
    this.logger.log({ event: 'email_dispatch', emailId: row.id, result: providerId ? 'ACCEPTED' : failure!.code });
  }
}
```

Diferenças em relação ao arquivo atual, para conferência na revisão: import de `passwordResetTokens` e de `type EmailTransaction`; função `accountSecretUsable`; `cancel` extraído (o UPDATE é o mesmo da linha 36 atual); checagem de `sensitiveRef`; bloco de vínculo dentro de `if (companyId && authorId)`; supressão com `&& companyId`; `aad` no lugar de `row.invitationId` na decifragem e na limpeza do payload.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/account-emails.test.ts tests/email-outbox-characterization.test.ts tests/email-attachments.test.ts`
Expected: PASS (7 testes em `account-emails.test.ts`; a caracterização e os anexos seguem verdes).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros (o typecheck volta ao verde depois da E4.T2).

### E4.T4: `common/opaque-token.ts` no lugar das cópias de geração e hash de token

**Files:**
- Create: `backend/src/common/opaque-token.ts`
- Modify: `backend/src/auth/auth.service.ts` (import de `node:crypto`; método `hashToken` removido; usos em `refresh`, `logout` e `issueTokens`)
- Modify: `backend/src/users/users.service.ts:4,182-183,211-212,257,263`
- Test: `backend/tests/opaque-token.test.ts` (criar)

Refatoração sem mudança de comportamento (Spec E4.2): o refresh token continua com 48 bytes e o convite com 32; os dois continuam guardados como sha256 em hex. O `hash` genérico de `users.service.ts:18` continua existindo, porque também calcula o hash de JSON (linhas 149 e 349); só os tokens de convite passam a usar o helper.

Testes de caracterização que cobrem a troca: `invitation-throttle-characterization.test.ts`, `users-service-characterization.test.ts`, `auth-sessions.test.ts` e `auth-login-throttle.test.ts`. Rode-os antes (verdes) e depois.

- [ ] **Step 1: Escrever o teste que falha**

Crie `backend/tests/opaque-token.test.ts`:

```ts
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createOpaqueToken, hashOpaqueToken } from '../src/common/opaque-token.js';

describe('token opaco (Spec Endurecimento E4.2)', () => {
  it('gera 32 bytes em base64url e devolve o sha256 em hex', () => {
    const { token, hash } = createOpaqueToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(createOpaqueToken().token).not.toBe(token);
  });

  it('aceita outro tamanho (refresh token de 48 bytes)', () => {
    expect(createOpaqueToken(48).token).toMatch(/^[A-Za-z0-9_-]{64}$/);
  });

  it('hashOpaqueToken é o sha256 em hex', () => {
    expect(hashOpaqueToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/opaque-token.test.ts`
Expected: FAIL com `Failed to load url ../src/common/opaque-token.js`.

Antes de mexer nos serviços, rode também (devem estar verdes):
Run (em `backend/`): `npx vitest run tests/invitation-throttle-characterization.test.ts tests/users-service-characterization.test.ts tests/auth-sessions.test.ts tests/auth-login-throttle.test.ts`
Expected: PASS.

- [ ] **Step 3: Implementação mínima**

Crie `backend/src/common/opaque-token.ts`:

```ts
import { createHash, randomBytes } from 'node:crypto';

/** Spec Endurecimento E4.2: só o sha256 em hex de um token opaco é guardado no banco. */
export const hashOpaqueToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Token opaco em base64url (32 bytes = 43 caracteres) e o hash que vai para o banco. */
export function createOpaqueToken(bytes = 32) {
  const token = randomBytes(bytes).toString('base64url');
  return { token, hash: hashOpaqueToken(token) };
}
```

Em `backend/src/auth/auth.service.ts`:
- troque `import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';` por `import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';`;
- acrescente `import { createOpaqueToken, hashOpaqueToken } from '../common/opaque-token.js';`;
- apague o método `private hashToken(token: string) { return createHash('sha256').update(token).digest('hex'); }`;
- em `refresh`, troque `const tokenHash = this.hashToken(token);` por `const tokenHash = hashOpaqueToken(token);`;
- em `logout`, troque `eq(authSessions.tokenHash, this.hashToken(token))` por `eq(authSessions.tokenHash, hashOpaqueToken(token))`;
- em `issueTokens`, troque `const refreshToken = randomBytes(48).toString('base64url');` por `const { token: refreshToken, hash: refreshHash } = createOpaqueToken(48);` e, no `insert`, `tokenHash: this.hashToken(refreshToken)` por `tokenHash: refreshHash`.

Em `backend/src/users/users.service.ts`:
- troque `import { createHash, randomBytes } from 'node:crypto';` por `import { createHash } from 'node:crypto';` e acrescente `import { createOpaqueToken, hashOpaqueToken } from '../common/opaque-token.js';`;
- linhas 182-183: troque `const token = randomBytes(32).toString('base64url');` por `const { token, hash: tokenHash } = createOpaqueToken();` e, no `values(...)` seguinte, `tokenHash: hash(token),` por `tokenHash,`;
- linhas 211-212: a mesma troca (`const { token, hash: tokenHash } = createOpaqueToken();` e `tokenHash,` no `set(...)`);
- linhas 257 e 263: troque `hash(token)` por `hashOpaqueToken(token)`.

Depois das trocas, confirme com `grep -n "randomBytes\|hash(token)" backend/src/users/users.service.ts backend/src/auth/auth.service.ts` que só resta o `randomBytes` do `dummyHash` em `auth.service.ts`.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/opaque-token.test.ts tests/invitation-throttle-characterization.test.ts tests/users-service-characterization.test.ts tests/auth-sessions.test.ts tests/auth-login-throttle.test.ts tests/email-outbox-characterization.test.ts`
Expected: PASS.

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E4.T5: Configuração e `EmailsService.enqueueAccountEmailInTx`

**Files:**
- Modify: `backend/src/emails/emails.config.ts` (`emailConfig`: `accountDailyLimit`, `production`, `devLogSecrets` e checagem de boot)
- Modify: `backend/src/emails/emails.service.ts` (imports; tipos `AccountEmailPurpose` e `AccountEmailInput`; `logger`; métodos `assertAccountEmailAvailable` e `enqueueAccountEmailInTx`)
- Test: `backend/tests/account-emails.test.ts` (acrescentar)

Regras (Spec E4.1):
- Marca "GestãoNF". Sem empresa, sem vínculo, sem limite e supressão por empresa.
- Teto global `EMAIL_ACCOUNT_DAILY_LIMIT` (padrão 500 por dia UTC), contado sob o advisory lock `emails-admission:account`. Acima dele: 503 `EMAIL_TEMPORARILY_UNAVAILABLE`.
- `RESEND_ENABLED=false`: fora de produção, pula com `account_email_skipped_disabled`; em produção, 503 `EMAIL_DISABLED`.
- Modo teste com destinatário não permitido: pula com `account_email_skipped_test_mode`.
- Pular devolve `null`; a resposta HTTP de quem chamou não muda.
- `AUTH_DEV_LOG_SECRETS=true` (só fora de produção): registra `{ event: 'account_email_dev_secret_logged', purpose, to, secret }` antes de qualquer decisão de pular, para testar com qualquer endereço. É a única exceção controlada à regra de logs sem segredo (Spec 5.2, invariante 10).
- O hash de idempotência não inclui o conteúdo cifrado: para mensagens com `sensitiveRef`, a identidade é a referência, e o segredo nunca entra em `request_hash`.

`assertAccountEmailAvailable` é público porque os pedidos públicos (redefinição agora, cadastro na E5) precisam do mesmo 503 no ramo que não enfileira nada (Spec E4.1, "vale igual para todos os ramos").

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/account-emails.test.ts`:
- acrescente aos imports `import { Logger } from '@nestjs/common';`, `import { afterEach } from 'vitest';` (junte ao import existente do Vitest), `import { count, gte, isNull } from 'drizzle-orm';` (junte ao import existente do drizzle-orm), `import { emailConfig } from '../src/emails/emails.config.js';`, `import { emailErrorCode, type AccountEmailInput } from '../src/emails/emails.service.js';` e `import { ACCOUNTANT } from './accountant-xml-fixtures.js';` (junte ao import existente);
- logo depois do `afterAll`, acrescente `afterEach(() => { vi.restoreAllMocks(); });`;
- ao final do arquivo, acrescente:

```ts
const plain = (overrides: Partial<AccountEmailInput> = {}): AccountEmailInput => ({
  purpose: 'PASSWORD_CHANGED', to: 'pessoa@example.test', key: `password-changed/${randomUUID()}`,
  subject: 'Sua senha do GestãoNF foi alterada', text: 'texto', html: '<p>texto</p>', ...overrides,
});
const accountEmailsToday = async () => {
  const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
  const [usage] = await env.db.select({ value: count() }).from(s.emailMessages).where(and(isNull(s.emailMessages.companyId), gte(s.emailMessages.createdAt, dayStart)));
  return usage.value;
};

describe('configuração dos e-mails de conta (Spec Endurecimento E4.1)', () => {
  it('teto diário padrão 500 e configurável', () => {
    expect(emailConfig({}).accountDailyLimit).toBe(500);
    expect(emailConfig({ EMAIL_ACCOUNT_DAILY_LIMIT: '20' }).accountDailyLimit).toBe(20);
    expect(emailConfig({ EMAIL_ACCOUNT_DAILY_LIMIT: '' }).accountDailyLimit).toBe(500);
  });

  it('AUTH_DEV_LOG_SECRETS=true em produção derruba o boot; fora de produção é aceito', () => {
    const production = { NODE_ENV: 'production', RESEND_TEST_MODE: 'false', RESEND_FROM: 'GestãoNF <no-reply@gestaonf.test>' };
    expect(() => emailConfig({ ...production, AUTH_DEV_LOG_SECRETS: 'true' })).toThrow('AUTH_DEV_LOG_SECRETS');
    expect(emailConfig({ ...production, AUTH_DEV_LOG_SECRETS: 'false' })).toMatchObject({ production: true, devLogSecrets: false });
    expect(emailConfig({ AUTH_DEV_LOG_SECRETS: 'true' })).toMatchObject({ production: false, devLogSecrets: true });
  });
});

describe('enqueueAccountEmailInTx (Spec Endurecimento E4.1)', () => {
  it('grava sem empresa nem autor, com a marca GestãoNF, e respeita a chave', async () => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const input = plain();
    const queued = await env.db.transaction((tx) => stack.emails.enqueueAccountEmailInTx(tx, input));
    expect(queued).toMatchObject({ companyId: null, purpose: 'PASSWORD_CHANGED', to: 'pessoa@example.test', sendStatus: 'QUEUED' });
    const row = await rowOf(queued!.id);
    expect(row).toMatchObject({ createdByUserId: null, sensitiveRef: null, textBody: 'texto', htmlBody: '<p>texto</p>', fromAddress: stack.config.from });
    const again = await env.db.transaction((tx) => stack.emails.enqueueAccountEmailInTx(tx, input));
    expect(again?.id).toBe(queued!.id);
    const reused = await env.db.transaction((tx) => stack.emails.enqueueAccountEmailInTx(tx, { ...input, text: 'outro' })).catch((error: unknown) => error);
    expect(emailErrorCode(reused)).toBe('EMAIL_KEY_REUSED');
  });

  it('com sensitiveRef: só payload cifrado, e o segredo fora do request_hash', async () => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const ref = `password-reset:${randomUUID()}`;
    const queued = await env.db.transaction((tx) => stack.emails.enqueueAccountEmailInTx(tx, plain({
      purpose: 'PASSWORD_RESET', key: `password-reset/${randomUUID()}`, sensitiveRef: ref, text: 'link-secreto-123', html: '<a>link-secreto-123</a>',
    })));
    const row = await rowOf(queued!.id);
    expect(row).toMatchObject({ sensitiveRef: ref, textBody: null, htmlBody: null, encryptionKeyId: 'conta' });
    expect(new EmailPayloadService().decrypt(row.encryptedPayload!, 'conta', ref)).toEqual({ text: 'link-secreto-123', html: '<a>link-secreto-123</a>' });
    expect(JSON.stringify(row)).not.toContain('link-secreto-123');
  });

  it('teto diário: acima dele, 503 EMAIL_TEMPORARILY_UNAVAILABLE no enfileiramento e na checagem', async () => {
    const limit = (await accountEmailsToday()) + 1;
    const stack = emailStack(env.db, { ...PRODUCTION_EMAIL_ENV, EMAIL_ACCOUNT_DAILY_LIMIT: String(limit) });
    await env.db.transaction((tx) => stack.emails.enqueueAccountEmailInTx(tx, plain()));
    const unavailable = { status: 503, response: { code: 'EMAIL_TEMPORARILY_UNAVAILABLE', message: 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.' } };
    await expect(env.db.transaction((tx) => stack.emails.enqueueAccountEmailInTx(tx, plain()))).rejects.toMatchObject(unavailable);
    await expect(stack.emails.assertAccountEmailAvailable()).rejects.toMatchObject(unavailable);
  });

  it('modo teste: destinatário não permitido é pulado sem erro e sem linha; o permitido é gravado', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const stack = emailStack(env.db);
    const before = await accountEmailsToday();
    expect(await env.db.transaction((tx) => stack.emails.enqueueAccountEmailInTx(tx, plain({ to: 'externo@example.test' })))).toBeNull();
    expect(await accountEmailsToday()).toBe(before);
    expect(log).toHaveBeenCalledWith({ event: 'account_email_skipped_test_mode', purpose: 'PASSWORD_CHANGED' });
    expect(await env.db.transaction((tx) => stack.emails.enqueueAccountEmailInTx(tx, plain({ to: ACCOUNTANT })))).toMatchObject({ to: ACCOUNTANT });
  });

  it('desligado: fora de produção pula; em produção, 503 EMAIL_DISABLED', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const local = emailStack(env.db, { RESEND_ENABLED: 'false' });
    expect(await env.db.transaction((tx) => local.emails.enqueueAccountEmailInTx(tx, plain()))).toBeNull();
    expect(log).toHaveBeenCalledWith({ event: 'account_email_skipped_disabled', purpose: 'PASSWORD_CHANGED' });
    const production = emailStack(env.db, { RESEND_ENABLED: 'false', NODE_ENV: 'production' });
    const disabled = { status: 503, response: { code: 'EMAIL_DISABLED' } };
    await expect(env.db.transaction((tx) => production.emails.enqueueAccountEmailInTx(tx, plain()))).rejects.toMatchObject(disabled);
    await expect(production.emails.assertAccountEmailAvailable()).rejects.toMatchObject(disabled);
  });

  it('AUTH_DEV_LOG_SECRETS=true registra o segredo mesmo quando o envio é pulado; sem a flag, nunca', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const quiet = emailStack(env.db);
    await env.db.transaction((tx) => quiet.emails.enqueueAccountEmailInTx(tx, plain({ to: 'externo@example.test', devSecret: 'segredo-silencioso' })));
    expect(JSON.stringify(log.mock.calls)).not.toContain('segredo-silencioso');

    const loud = emailStack(env.db, { AUTH_DEV_LOG_SECRETS: 'true' });
    await env.db.transaction((tx) => loud.emails.enqueueAccountEmailInTx(tx, plain({ to: 'externo@example.test', devSecret: 'http://localhost:3001/redefinir-senha#token=abc' })));
    expect(log).toHaveBeenCalledWith({ event: 'account_email_dev_secret_logged', purpose: 'PASSWORD_CHANGED', to: 'externo@example.test', secret: 'http://localhost:3001/redefinir-senha#token=abc' });
    expect(log).toHaveBeenCalledWith({ event: 'account_email_skipped_test_mode', purpose: 'PASSWORD_CHANGED' });
  });
});
```

`emailStack` (de `accountant-xml-fixtures.ts`) monta a configuração com o objeto recebido, sem ler `NODE_ENV` do processo; por isso os testes passam `NODE_ENV: 'production'` explicitamente quando querem produção.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/account-emails.test.ts`
Expected: FAIL nos 8 testes novos: `accountDailyLimit` é `undefined`, `emailConfig` não recusa `AUTH_DEV_LOG_SECRETS` em produção e `stack.emails.enqueueAccountEmailInTx is not a function`. Os 7 testes do despachante (E4.T3) seguem passando.

- [ ] **Step 3: Implementação mínima**

Em `backend/src/emails/emails.config.ts`, troque a linha `return { enabled, testMode, from, apiKey, testRecipient, replyTo, webhookSecret, dailyLimit };` por:

```ts
  // Spec Endurecimento E4.1: teto global dos e-mails de conta (sem empresa), por dia UTC.
  const accountDailyLimit = z.coerce.number().int().min(1).max(100_000).parse(env.EMAIL_ACCOUNT_DAILY_LIMIT || '500');
  const production = env.NODE_ENV === 'production';
  const devLogSecrets = flag.parse(env.AUTH_DEV_LOG_SECRETS || 'false');
  // O log de segredos de conta é ferramenta de desenvolvimento: em produção, API e worker recusam o boot.
  if (devLogSecrets && production) throw new Error('AUTH_DEV_LOG_SECRETS=true não é permitido em produção');
  return { enabled, testMode, from, apiKey, testRecipient, replyTo, webhookSecret, dailyLimit, accountDailyLimit, production, devLogSecrets };
```

Em `backend/src/emails/emails.service.ts`:
- no import de `@nestjs/common`, acrescente `Logger`;
- troque `import { and, count, desc, eq, gte, inArray, sql } from 'drizzle-orm';` por `import { and, count, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';`;
- troque `import { allowedTestRecipient } from './emails.config.js';` por `import { allowedTestRecipient, emailAddress } from './emails.config.js';`;
- logo depois de `export type EmailRow = typeof emailMessages.$inferSelect;`, acrescente:

```ts
/** Finalidades sem empresa (Spec Endurecimento E4.1); o CHECK `email_messages_account_purpose_chk` usa a mesma lista. */
export type AccountEmailPurpose = 'SIGNUP_CODE' | 'SIGNUP_EXISTING_ACCOUNT' | 'PASSWORD_RESET' | 'PASSWORD_CHANGED';
export type AccountEmailInput = {
  purpose: AccountEmailPurpose;
  to: string;
  key: string;
  subject: string;
  text: string;
  html: string;
  /** Presente quando o conteúdo carrega segredo (link ou código): vai cifrado, com AAD = sensitiveRef. */
  sensitiveRef?: string;
  /** Mostrado no log só com AUTH_DEV_LOG_SECRETS=true, fora de produção. */
  devSecret?: string;
};
```

- dentro da classe `EmailsService`, logo antes do construtor, acrescente `private readonly logger = new Logger(EmailsService.name);`;
- depois do método `enqueueInvitationInTx`, acrescente:

```ts
  /** Spec Endurecimento E4.1: 503 igual para todos os ramos quando o e-mail de conta não pode sair. */
  async assertAccountEmailAvailable(db: Pick<DatabaseService['db'], 'select'> = this.database.db) {
    const c = this.provider.config;
    if (!c.enabled && c.production) throw new ServiceUnavailableException({ code: 'EMAIL_DISABLED', message: 'Envio de e-mails ainda não ativado' });
    const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
    const [usage] = await db.select({ value: count() }).from(emailMessages).where(and(isNull(emailMessages.companyId), gte(emailMessages.createdAt, dayStart)));
    if (usage.value >= c.accountDailyLimit) {
      throw new ServiceUnavailableException({ code: 'EMAIL_TEMPORARILY_UNAVAILABLE', message: 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.' });
    }
  }

  /**
   * Spec Endurecimento E4.1: e-mail de conta (sem empresa), na transação do fluxo que o origina.
   * Devolve null quando o envio é pulado fora de produção (modo teste ou Resend desligado); quem chama responde igual.
   */
  async enqueueAccountEmailInTx(tx: EmailTransaction, input: AccountEmailInput) {
    const c = this.provider.config;
    const to = parseInput(emailAddress, input.to);
    const key = parseInput(emailKeySchema, input.key);
    if (c.devLogSecrets && input.devSecret) this.logger.log({ event: 'account_email_dev_secret_logged', purpose: input.purpose, to, secret: input.devSecret });
    if (!c.enabled && !c.production) { this.logger.log({ event: 'account_email_skipped_disabled', purpose: input.purpose }); return null; }
    if (c.enabled && c.testMode && !allowedTestRecipient(to, c)) { this.logger.log({ event: 'account_email_skipped_test_mode', purpose: input.purpose }); return null; }
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('emails-admission:account',0))`);
    const hash = createHash('sha256').update(JSON.stringify({ to, subject: input.subject, purpose: input.purpose, sensitiveRef: input.sensitiveRef ?? null, body: input.sensitiveRef ? null : input.text })).digest('hex');
    const [existing] = await tx.select().from(emailMessages).where(and(isNull(emailMessages.companyId), eq(emailMessages.requestKey, key))).limit(1);
    if (existing) {
      if (existing.requestHash !== hash) throw new ConflictException({ code: 'EMAIL_KEY_REUSED', message: 'Chave de envio já usada em outra solicitação' });
      return publicEmail(existing);
    }
    await this.assertAccountEmailAvailable(tx);
    const encrypted = input.sensitiveRef ? this.payloads.encrypt({ text: input.text, html: input.html }, input.sensitiveRef) : {};
    const [row] = await tx.insert(emailMessages).values({
      companyId: null, createdByUserId: null, requestKey: key, requestHash: hash, purpose: input.purpose, fromAddress: c.from, toAddress: to, replyTo: c.replyTo,
      subject: input.subject, textBody: input.sensitiveRef ? null : input.text, htmlBody: input.sensitiveRef ? null : input.html, testMode: c.testMode,
      sensitiveRef: input.sensitiveRef ?? null, ...encrypted,
    }).returning();
    return publicEmail(row);
  }
```

O conteúdo chega pronto (assunto, texto e HTML) de `account-access/account-emails.ts` (E4.T6), que usa `renderEmail` com a marca "GestãoNF".

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/account-emails.test.ts tests/email-outbox-characterization.test.ts tests/email-attachments.test.ts`
Expected: PASS (15 testes em `account-emails.test.ts`).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E4.T6: Pedido de redefinição: `POST /auth/password-reset/request`

**Files:**
- Create: `backend/src/account-access/account-emails.ts` (assuntos, textos e links dos e-mails de conta, exatamente como na Spec)
- Create: `backend/src/account-access/password-reset.service.ts` (pedido nesta tarefa; confirmação na E4.T7)
- Modify: `backend/src/account-access/account-access.schemas.ts` (`passwordResetRequestSchema`)
- Modify: `backend/src/account-access/account-access.controller.ts` (arquivo inteiro: guards por método e rota nova)
- Modify: `backend/src/account-access/account-access.module.ts` (importa `EmailsModule`; provê `PasswordResetService`)
- Modify: `backend/src/common/rate-limits.ts` e `backend/tests/request-throttle.test.ts` (três regras novas)
- Modify: `backend/tests/helpers/auth-test-kit.ts` (`stubAccountEmailEnv`)
- Test: `backend/tests/password-reset.test.ts` (criar)

Fluxo (Spec E4.3):
1. Controller: limite `reset-request:ip` (10 por hora) antes da validação.
2. Serviço: limite `reset-request:email` (3 por hora), depois `assertAccountEmailAvailable` (o 503 vale igual para todos os ramos), e só então a consulta ao usuário.
3. Usuário ACTIVE: numa transação, marca o token ativo anterior com `superseded_at`, cria o novo (30 minutos) e enfileira `PASSWORD_RESET` cifrado com `sensitiveRef = password-reset:<tokenId>` e chave `password-reset/<tokenId>`. O link é `{WEB_ORIGIN}/redefinir-senha#token=<token>`.
4. Usuário inexistente ou inativo: nada.
5. Sempre 202 `{ status: 'REQUESTED' }`.
6. Corrida: a violação de `password_reset_tokens_active_user_uq` num pedido concorrente é sucesso (o vencedor já enfileirou o e-mail).

A classe `AccountAccessController` deixa de ter `@UseGuards(AccessGuard)` no nível da classe: as rotas de redefinição (e, na E5, de cadastro) são públicas. O guard e o `@ApiBearerAuth()` passam para os dois métodos da E3.

Risco residual documentado (Spec E4.3): o ramo do usuário existente faz mais trabalho no banco (poucos milissegundos). Não envolve scrypt e é limitado pelos dois throttles.

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/request-throttle.test.ts`, no teste "números da Spec", renomeie para `números da Spec E2.1, E2.3, E2.4, E2.5, E3.3 e E4.3-E4.4` e acrescente ao objeto esperado de `RATE_LIMITS`, depois de `passwordChangeUser`:

```ts
      resetRequestIp: { label: 'reset-request:ip', maximum: 10, windowSeconds: 3600 },
      resetRequestEmail: { label: 'reset-request:email', maximum: 3, windowSeconds: 3600 },
      resetConfirmIp: { label: 'reset-confirm:ip', maximum: 20, windowSeconds: 900 },
```

Em `backend/tests/helpers/auth-test-kit.ts`, acrescente `import { vi } from 'vitest';` aos imports e, ao final do arquivo:

```ts
/**
 * Resend ligado, sem modo teste: qualquer destinatário é enfileirado. Nada é enviado, porque o despachante não roda nos apps HTTP de teste.
 * Os serviços de e-mail leem o ambiente na construção: chame ANTES de criar o app.
 */
export function stubAccountEmailEnv(overrides: Record<string, string> = {}) {
  vi.stubEnv('RESEND_ENABLED', 'true');
  vi.stubEnv('RESEND_TEST_MODE', 'false');
  vi.stubEnv('RESEND_API_KEY', 're_teste');
  vi.stubEnv('RESEND_FROM', 'GestãoNF <no-reply@gestaonf.test>');
  vi.stubEnv('RESEND_TEST_RECIPIENT', '');
  vi.stubEnv('RESEND_REPLY_TO', '');
  vi.stubEnv('RESEND_WEBHOOK_SECRET', '');
  vi.stubEnv('EMAIL_ACCOUNT_DAILY_LIMIT', '500');
  vi.stubEnv('AUTH_DEV_LOG_SECRETS', 'false');
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY', Buffer.alloc(32, 7).toString('base64'));
  vi.stubEnv('EMAIL_PAYLOAD_ENCRYPTION_KEY_ID', 'conta-teste');
  vi.stubEnv('EMAIL_PAYLOAD_PREVIOUS_KEYS', '{}');
  vi.stubEnv('WEB_ORIGIN', 'http://localhost:3001');
  for (const [name, value] of Object.entries(overrides)) vi.stubEnv(name, value);
}
```

Crie `backend/tests/password-reset.test.ts`:

```ts
import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { and, eq, isNull } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { AccountAccessModule } from '../src/account-access/account-access.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import { EmailPayloadService } from '../src/emails/email-payload.service.js';
import { EmailsService } from '../src/emails/emails.service.js';
import { createHttpApp, createTestDatabase } from './helpers/crm-test-env.js';
import { AUTH_TEST_SECRET, nextIp, seedUserWithPassword, stubAccountEmailEnv } from './helpers/auth-test-kit.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let auth: AuthService;

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  stubAccountEmailEnv();
  env = await createTestDatabase('password_reset');
  await env.migrate();
  app = await createHttpApp(env.db, AccountAccessModule);
  auth = app.get(AuthService);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });
afterEach(() => { vi.restoreAllMocks(); });

const json = { 'content-type': 'application/json' };
const requestReset = (email: string, ip = nextIp()) => app.inject({
  method: 'POST', url: '/auth/password-reset/request', headers: { ...json, 'x-forwarded-for': ip }, payload: { email },
});
const tokensOf = (userId: string) => env.db.select().from(s.passwordResetTokens).where(eq(s.passwordResetTokens.userId, userId));
const activeTokensOf = (userId: string) => env.db.select().from(s.passwordResetTokens)
  .where(and(eq(s.passwordResetTokens.userId, userId), isNull(s.passwordResetTokens.consumedAt), isNull(s.passwordResetTokens.supersededAt)));
const emailsTo = (to: string, purpose: string) => env.db.select().from(s.emailMessages)
  .where(and(isNull(s.emailMessages.companyId), eq(s.emailMessages.toAddress, to), eq(s.emailMessages.purpose, purpose)));
/** Decifra a mensagem de redefinição e devolve o conteúdo e o token do link. */
function openResetEmail(row: typeof s.emailMessages.$inferSelect) {
  const content = new EmailPayloadService().decrypt(row.encryptedPayload!, row.encryptionKeyId!, row.sensitiveRef!);
  const token = /redefinir-senha#token=([A-Za-z0-9_-]{43})/.exec(content.text)?.[1] ?? '';
  return { content, token };
}
const unknownEmail = () => `${randomUUID()}@example.test`;

describe('POST /auth/password-reset/request (Spec Endurecimento E4.3)', () => {
  it('resposta idêntica para e-mail existente, inexistente e inativo; só o existente gera token e e-mail', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const active = await seedUserWithPassword(env.db, auth);
    const inactive = await seedUserWithPassword(env.db, auth, { status: 'INACTIVE' });
    const unknown = unknownEmail();
    const responses = [await requestReset(active.email), await requestReset(inactive.email), await requestReset(unknown)];
    for (const response of responses) {
      expect(response.statusCode).toBe(202);
      expect(response.json()).toEqual({ status: 'REQUESTED' });
      expect(response.headers['content-type']).toBe(responses[0].headers['content-type']);
    }
    expect(await tokensOf(active.userId)).toHaveLength(1);
    expect(await tokensOf(inactive.userId)).toHaveLength(0);
    expect(await emailsTo(inactive.email, 'PASSWORD_RESET')).toHaveLength(0);
    expect(await emailsTo(unknown, 'PASSWORD_RESET')).toHaveLength(0);
    expect(log).toHaveBeenCalledWith({ event: 'password_reset_requested', found: true });
    expect(log).toHaveBeenCalledWith({ event: 'password_reset_requested', found: false });
    const logged = JSON.stringify(log.mock.calls);
    for (const email of [active.email, inactive.email, unknown]) expect(logged).not.toContain(email);
  });

  it('o e-mail é cifrado, aponta para /redefinir-senha e o token vale 30 minutos', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const before = Date.now();
    await requestReset(user.email);
    const [token] = await tokensOf(user.userId);
    const [row] = await emailsTo(user.email, 'PASSWORD_RESET');
    expect(row).toMatchObject({ subject: 'Redefinição de senha do GestãoNF', sensitiveRef: `password-reset:${token.id}`, requestKey: `password-reset/${token.id}`, textBody: null, htmlBody: null });
    const opened = openResetEmail(row);
    expect(opened.content.text).toContain('Recebemos um pedido para redefinir a sua senha. Use o link abaixo em até 30 minutos. Se não foi você, ignore este e-mail; sua senha continua a mesma.');
    expect(opened.content.text).toContain(`http://localhost:3001/redefinir-senha#token=${opened.token}`);
    expect(opened.content.html).toContain('Criar nova senha');
    expect(createHash('sha256').update(opened.token).digest('hex')).toBe(token.tokenHash);
    expect(token.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 29 * 60_000);
    expect(token.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 31 * 60_000);
  });

  it('novo pedido substitui o token anterior', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    await requestReset(user.email);
    await requestReset(user.email);
    const tokens = await tokensOf(user.userId);
    expect(tokens).toHaveLength(2);
    expect(tokens.filter((token) => token.supersededAt !== null)).toHaveLength(1);
    expect(await activeTokensOf(user.userId)).toHaveLength(1);
  });

  it('pedidos concorrentes: todos 202 e um único token ativo', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const responses = await Promise.all([requestReset(user.email), requestReset(user.email), requestReset(user.email)]);
    expect(responses.map((response) => response.statusCode)).toEqual([202, 202, 202]);
    expect(await activeTokensOf(user.userId)).toHaveLength(1);
  });

  it('o 4º pedido do mesmo e-mail na hora dá 429, existindo a conta ou não', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const unknown = unknownEmail();
    for (const email of [user.email, unknown]) {
      for (let i = 0; i < 3; i += 1) expect((await requestReset(email)).statusCode).toBe(202);
      const blocked = await requestReset(email);
      expect(blocked.statusCode).toBe(429);
      expect(blocked.json()).toMatchObject({ code: 'RATE_LIMITED' });
    }
  });

  it('o 11º pedido do mesmo IP na hora dá 429, mesmo com corpo inválido', async () => {
    const ip = nextIp();
    for (let i = 0; i < 10; i += 1) expect((await requestReset(unknownEmail(), ip)).statusCode).toBe(202);
    expect((await requestReset('nao-e-email', ip)).statusCode).toBe(429);
  });

  it('e-mail de conta indisponível: o mesmo 503 para conta existente e inexistente, sem criar token', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    vi.spyOn(app.get(EmailsService), 'assertAccountEmailAvailable').mockRejectedValue(new ServiceUnavailableException({
      code: 'EMAIL_TEMPORARILY_UNAVAILABLE', message: 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.',
    }));
    const existing = await requestReset(user.email);
    const missing = await requestReset(unknownEmail());
    expect(existing.statusCode).toBe(503);
    expect(existing.json()).toEqual(missing.json());
    expect(await tokensOf(user.userId)).toHaveLength(0);
  });

  it('e-mail inválido: 400', async () => {
    expect((await requestReset('nao-e-email')).statusCode).toBe(400);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/password-reset.test.ts tests/request-throttle.test.ts`
Expected: FAIL. `password-reset.test.ts` responde 404 em todas as chamadas (a rota não existe); em `request-throttle.test.ts`, "números da Spec" falha por faltar `resetRequestIp`.

- [ ] **Step 3: Implementação mínima**

Em `backend/src/common/rate-limits.ts`, acrescente a `RATE_LIMITS`, depois de `passwordChangeUser`:

```ts
  /** Spec Endurecimento E4.3: pedido de redefinição. Sujeitos: IP e e-mail normalizado. */
  resetRequestIp: rule('reset-request:ip', 10, 3600),
  resetRequestEmail: rule('reset-request:email', 3, 3600),
  /** Spec Endurecimento E4.4: confirmação da redefinição, por IP. */
  resetConfirmIp: rule('reset-confirm:ip', 20, 900),
```

Crie `backend/src/account-access/account-emails.ts`:

```ts
import { ServiceUnavailableException } from '@nestjs/common';
import { webOrigin } from '../common/web-origin.js';
import { escapeEmailHtml, renderEmail } from '../emails/email-template.js';

/** Conteúdo pronto de um e-mail de conta (Spec Endurecimento E4.1). Textos exatamente como na Spec. */
export type AccountEmailContent = { subject: string; text: string; html: string };

const BRAND = 'GestãoNF';
const BRASILIA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

/** Data e hora de Brasília, como aparece no aviso de senha alterada. */
export const brasiliaDateTime = (date: Date) => BRASILIA.format(date);

function requireWebOrigin(): URL {
  const base = webOrigin();
  if (!base) throw new ServiceUnavailableException('WEB_ORIGIN inválido para e-mails de conta');
  return base;
}

/** O texto leva o link por extenso (clientes sem HTML); o HTML ganha o botão, no padrão do convite (`emails.service.ts`). */
function withAction(subject: string, message: string, action: { label: string; href: string }): AccountEmailContent {
  const content = renderEmail(BRAND, subject, `${message}\n\n${action.href}`);
  const button = `<p><a href="${escapeEmailHtml(action.href)}" style="display:inline-block;background:#126b82;color:white;padding:12px 20px;text-decoration:none;border-radius:4px">${escapeEmailHtml(action.label)}</a></p>`;
  return { subject, text: content.text, html: content.html.replace('</h1>', `</h1>${button}`) };
}

/** Link de redefinição. O token vai no fragmento: não chega aos logs de servidor nem ao Referer (padrão do convite). */
export function passwordResetLink(token: string): string {
  const link = new URL('/redefinir-senha', requireWebOrigin());
  link.hash = `token=${token}`;
  return link.href;
}

/** Spec Endurecimento E4.1, PASSWORD_RESET. */
export function passwordResetEmail(link: string): AccountEmailContent {
  return withAction('Redefinição de senha do GestãoNF',
    'Recebemos um pedido para redefinir a sua senha. Use o link abaixo em até 30 minutos. Se não foi você, ignore este e-mail; sua senha continua a mesma.',
    { label: 'Criar nova senha', href: link });
}

/** Spec Endurecimento E4.1, PASSWORD_CHANGED. O link leva à tela de login (a raiz mostra o login a quem não tem sessão). */
export function passwordChangedEmail(changedAt: Date): AccountEmailContent {
  const origin = requireWebOrigin().origin;
  return withAction('Sua senha do GestãoNF foi alterada',
    `A senha da sua conta foi alterada em ${brasiliaDateTime(changedAt)}. Se não foi você, redefina sua senha agora em ${origin}.`,
    { label: 'Ir para o login', href: new URL('/', origin).href });
}
```

Em `backend/src/account-access/account-access.schemas.ts`, acrescente ao final:

```ts
const emailSchema = z.email().max(254).transform((value) => value.trim().toLowerCase());

/** Spec Endurecimento E4.3. */
export const passwordResetRequestSchema = z.strictObject({ email: emailSchema });
```

Crie `backend/src/account-access/password-reset.service.ts`:

```ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import { passwordResetTokens, users } from '@gestaonf/database/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../database/database.module.js';
import { RequestThrottleService } from '../common/request-throttle.service.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { createOpaqueToken } from '../common/opaque-token.js';
import { violatedConstraint } from '../common/validate.js';
import { AuthService } from '../auth/auth.service.js';
import { EmailsService } from '../emails/emails.service.js';
import { passwordResetEmail, passwordResetLink } from './account-emails.js';

/** Spec Endurecimento 2.3: o link de redefinição vale 30 minutos. */
export const PASSWORD_RESET_TTL_MS = 30 * 60_000;

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(EmailsService) private readonly emails: EmailsService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService,
  ) {}

  /**
   * Spec Endurecimento E4.3. Quem chama responde 202 em todos os ramos; o limite por IP já foi aplicado no controller.
   * O 503 de e-mail indisponível é decidido antes de consultar o usuário, para valer igual nos dois ramos.
   */
  async request(email: string): Promise<void> {
    await this.throttle.consume(RATE_LIMITS.resetRequestEmail, email);
    await this.emails.assertAccountEmailAvailable();
    const [user] = await this.database.db.select({ id: users.id, status: users.status }).from(users).where(eq(users.email, email)).limit(1);
    if (!user || user.status !== 'ACTIVE') {
      this.logger.log({ event: 'password_reset_requested', found: false });
      return;
    }
    const { token, hash } = createOpaqueToken();
    try {
      await this.database.db.transaction(async (tx) => {
        await tx.update(passwordResetTokens).set({ supersededAt: new Date() })
          .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.consumedAt), isNull(passwordResetTokens.supersededAt)));
        const [created] = await tx.insert(passwordResetTokens)
          .values({ userId: user.id, tokenHash: hash, expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS) })
          .returning({ id: passwordResetTokens.id });
        const link = passwordResetLink(token);
        await this.emails.enqueueAccountEmailInTx(tx, {
          purpose: 'PASSWORD_RESET', to: email, key: `password-reset/${created.id}`, sensitiveRef: `password-reset:${created.id}`, devSecret: link,
          ...passwordResetEmail(link),
        });
      });
    } catch (error) {
      // Pedido concorrente venceu pelo índice de token ativo; o e-mail dele já está na fila (Spec E4.3).
      if (violatedConstraint(error) !== 'password_reset_tokens_active_user_uq') throw error;
    }
    this.logger.log({ event: 'password_reset_requested', found: true });
  }
}
```

O campo `auth` já entra no construtor porque a confirmação (E4.T7) usa `hashPassword` e `revokeAllAndBump`.

Substitua `backend/src/account-access/account-access.controller.ts` inteiro por:

```ts
import { Body, Controller, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { parseInput } from '../common/validate.js';
import { RequestThrottleService } from '../common/request-throttle.service.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { AccessGuard, type RequestContext } from '../auth/access.guard.js';
import { authResponse } from '../auth/auth-response.js';
import { AuthService } from '../auth/auth.service.js';
import { changePasswordSchema, passwordResetRequestSchema, revokeOthersSchema } from './account-access.schemas.js';
import { PasswordChangeService } from './password-change.service.js';
import { PasswordResetService } from './password-reset.service.js';

/**
 * Rotas de conta do próprio usuário. Prefixo `auth` para que o cookie de refresh (path `/auth`) acompanhe.
 * Troca de senha e sessões exigem login; redefinição (e, na E5, cadastro) são públicas e começam pelo limite por IP.
 */
@ApiTags('Autenticação')
@Controller('auth')
export class AccountAccessController {
  constructor(
    @Inject(PasswordChangeService) private readonly passwords: PasswordChangeService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PasswordResetService) private readonly resets: PasswordResetService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService,
  ) {}

  @Post('password')
  @HttpCode(200)
  @UseGuards(AccessGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Troca a senha e encerra as sessões nos outros dispositivos' })
  @ApiBody({ schema: z.toJSONSchema(changePasswordSchema, { io: 'input' }) as Record<string, unknown> })
  async changePassword(@Req() request: RequestContext, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    const input = parseInput(changePasswordSchema, body);
    const result = await this.passwords.changePassword(request.userId!, input);
    return authResponse(result, input.client, reply);
  }

  @Post('sessions/revoke-others')
  @HttpCode(200)
  @UseGuards(AccessGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Encerra as sessões nos outros dispositivos e mantém o atual' })
  @ApiBody({ schema: z.toJSONSchema(revokeOthersSchema, { io: 'input' }) as Record<string, unknown> })
  async revokeOthers(@Req() request: RequestContext, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    const input = parseInput(revokeOthersSchema, body);
    const result = await this.auth.revokeOtherSessions(request.userId!);
    return authResponse(result, input.client, reply);
  }

  @Post('password-reset/request')
  @HttpCode(202)
  @ApiOperation({ summary: 'Pede o link de redefinição de senha; a resposta é a mesma exista ou não a conta' })
  @ApiBody({ schema: z.toJSONSchema(passwordResetRequestSchema, { io: 'input' }) as Record<string, unknown> })
  async requestPasswordReset(@Req() request: RequestContext, @Body() body: unknown) {
    // Spec Endurecimento E4.3: limite por IP antes da validação e de qualquer consulta.
    await this.throttle.consume(RATE_LIMITS.resetRequestIp, request.ip);
    const input = parseInput(passwordResetRequestSchema, body);
    await this.resets.request(input.email);
    return { status: 'REQUESTED' as const };
  }
}
```

Substitua `backend/src/account-access/account-access.module.ts` inteiro por:

```ts
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { ThrottleModule } from '../common/throttle.module.js';
import { AccountAccessController } from './account-access.controller.js';
import { PasswordChangeService } from './password-change.service.js';
import { PasswordResetService } from './password-reset.service.js';

/** Spec Endurecimento D14: fluxos de conta que enviam e-mail. Fica fora do AuthModule porque o EmailsModule importa o AuthModule. */
@Module({
  imports: [AuthModule, EmailsModule, ThrottleModule],
  controllers: [AccountAccessController],
  providers: [PasswordChangeService, PasswordResetService],
})
export class AccountAccessModule {}
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/password-reset.test.ts tests/request-throttle.test.ts tests/account-access.test.ts`
Expected: PASS (8 testes em `password-reset.test.ts`; `account-access.test.ts` continua verde com as rotas autenticadas e o guard por método).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E4.T7: Confirmação: `POST /auth/password-reset/confirm`

**Files:**
- Modify: `backend/src/account-access/account-emails.ts` (`enqueuePasswordChangedInTx`)
- Modify: `backend/src/account-access/password-reset.service.ts` (método `confirm`)
- Modify: `backend/src/account-access/account-access.schemas.ts` (`passwordResetConfirmSchema`)
- Modify: `backend/src/account-access/account-access.controller.ts` (rota nova)
- Test: `backend/tests/password-reset.test.ts` (acrescentar)

Ordem (Spec E4.4):
1. Controller: limite `reset-confirm:ip` (20 por 15 minutos) antes da validação.
2. Scrypt da nova senha.
3. Transação:
   - consumo atômico condicional do token (`UPDATE … WHERE token_hash = … AND consumed_at IS NULL AND superseded_at IS NULL AND expires_at > now() RETURNING user_id`); sem linha, 410;
   - usuário travado e ACTIVE, senão 410;
   - upsert da credencial e `password_changed_at`;
   - `revokeAllAndBump`;
   - `email_verified_at = coalesce(email_verified_at, now())` (quem recebeu o link provou o e-mail);
   - `PASSWORD_CHANGED` como aviso (decisão de plano no topo da etapa).
4. Depois do commit: `reset` do contador `login:email` dessa pessoa.
5. 200 `{ status: 'PASSWORD_RESET' }`, **sem login automático** (sem cookies nem tokens).

O 410 é lançado dentro da transação; o rollback desfaz o consumo do token no caso "usuário inativo", e o link continua inválido de qualquer forma, porque o usuário segue inativo.

Ordem de locks: `password_reset_tokens` → `users` → `user_credentials`. A troca de senha (E3) trava `users` antes de `user_credentials`, na mesma ordem relativa; não há ciclo.

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/password-reset.test.ts`:
- troque `import { and, eq, isNull } from 'drizzle-orm';` por `import { and, desc, eq, isNull } from 'drizzle-orm';`;
- acrescente `import { RequestThrottleService } from '../src/common/request-throttle.service.js';` e `import { RATE_LIMITS } from '../src/common/rate-limits.js';`;
- no import de `./helpers/auth-test-kit.js`, acrescente `loginRequest`;
- ao final do arquivo, acrescente:

```ts
const NEW_PASSWORD = 'senha-redefinida-789';
const confirmReset = (token: string, password = NEW_PASSWORD, ip = nextIp()) => app.inject({
  method: 'POST', url: '/auth/password-reset/confirm', headers: { ...json, 'x-forwarded-for': ip }, payload: { token, password },
});
const me = (accessToken: string) => app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${accessToken}` } });
const refresh = (refreshToken: string) => app.inject({ method: 'POST', url: '/auth/refresh', headers: json, payload: { refreshToken } });
const userRow = async (userId: string) => (await env.db.select().from(s.users).where(eq(s.users.id, userId)))[0];

/** Pede a redefinição e devolve o token do e-mail mais recente. */
async function resetTokenFor(email: string) {
  expect((await requestReset(email)).statusCode).toBe(202);
  const [row] = await env.db.select().from(s.emailMessages)
    .where(and(eq(s.emailMessages.toAddress, email), eq(s.emailMessages.purpose, 'PASSWORD_RESET'))).orderBy(desc(s.emailMessages.createdAt)).limit(1);
  return openResetEmail(row).token;
}
const invalid = { code: 'PASSWORD_RESET_INVALID', message: 'Este link é inválido ou expirou. Peça um novo link.' };

describe('POST /auth/password-reset/confirm (Spec Endurecimento E4.4)', () => {
  it('redefine sem login automático: sessões revogadas, versão incrementada e PASSWORD_CHANGED enfileirado', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const user = await seedUserWithPassword(env.db, auth);
    const old = await auth.issueTokens(user.userId);
    const verifiedAt = (await userRow(user.userId)).emailVerifiedAt;
    const token = await resetTokenFor(user.email);

    const response = await confirmReset(token);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'PASSWORD_RESET' });
    expect(response.headers['set-cookie']).toBeUndefined();

    expect((await me(old.accessToken)).statusCode).toBe(401);
    expect((await refresh(old.refreshToken)).statusCode).toBe(401);
    const row = await userRow(user.userId);
    expect(row.authVersion).toBe(2);
    expect(row.emailVerifiedAt).toEqual(verifiedAt);
    expect((await loginRequest(app, nextIp(), user.email, user.password)).statusCode).toBe(401);
    expect((await loginRequest(app, nextIp(), user.email, NEW_PASSWORD)).statusCode).toBe(200);

    const [changed] = await emailsTo(user.email, 'PASSWORD_CHANGED');
    expect(changed).toMatchObject({ subject: 'Sua senha do GestãoNF foi alterada', requestKey: `password-changed/${user.userId}/2`, sensitiveRef: null });
    expect(changed.textBody).toContain('A senha da sua conta foi alterada em ');
    expect(changed.textBody).toContain('Se não foi você, redefina sua senha agora em http://localhost:3001.');
    expect(log).toHaveBeenCalledWith({ event: 'password_reset_completed', userId: user.userId });
    expect(log).toHaveBeenCalledWith({ event: 'sessions_revoked', userId: user.userId, reason: 'password_reset' });
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain(token);
    expect(logged).not.toContain(NEW_PASSWORD);
  });

  it('zera o contador login:email da pessoa', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const throttle = app.get(RequestThrottleService);
    for (let i = 0; i < RATE_LIMITS.loginEmail.maximum; i += 1) await throttle.consume(RATE_LIMITS.loginEmail, user.email);
    expect((await loginRequest(app, nextIp(), user.email, user.password)).statusCode).toBe(429);
    expect((await confirmReset(await resetTokenFor(user.email))).statusCode).toBe(200);
    expect((await loginRequest(app, nextIp(), user.email, NEW_PASSWORD)).statusCode).toBe(200);
  });

  it('dois confirm simultâneos com o mesmo token: um 200 e um 410', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const token = await resetTokenFor(user.email);
    const statuses = (await Promise.all([confirmReset(token), confirmReset(token, 'outra-senha-redefinida-1')])).map((r) => r.statusCode).sort();
    expect(statuses).toEqual([200, 410]);
    expect((await userRow(user.userId)).authVersion).toBe(2);
  });

  it('token vencido, substituído, já usado ou desconhecido: 410 PASSWORD_RESET_INVALID', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const superseded = await resetTokenFor(user.email);
    const expired = await resetTokenFor(user.email);
    await env.db.update(s.passwordResetTokens).set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(s.passwordResetTokens.tokenHash, createHash('sha256').update(expired).digest('hex')));
    const used = await resetTokenFor(user.email);
    expect((await confirmReset(used)).statusCode).toBe(200);
    for (const token of [superseded, expired, used, 'A'.repeat(43)]) {
      const response = await confirmReset(token);
      expect(response.statusCode).toBe(410);
      expect(response.json()).toMatchObject(invalid);
    }
  });

  it('usuário inativado depois do pedido: 410 e nada muda', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const token = await resetTokenFor(user.email);
    await env.db.update(s.users).set({ status: 'INACTIVE' }).where(eq(s.users.id, user.userId));
    const response = await confirmReset(token);
    expect(response.statusCode).toBe(410);
    expect(response.json()).toMatchObject(invalid);
    expect((await userRow(user.userId)).authVersion).toBe(1);
  });

  it('senha nova curta: 400 com a issue no campo password', async () => {
    const response = await confirmReset('A'.repeat(43), 'curta');
    expect(response.statusCode).toBe(400);
    expect(response.json<{ errors: { path: string }[] }>().errors.map((issue) => issue.path)).toEqual(['password']);
  });

  it('o 21º confirm do mesmo IP em 15 minutos dá 429 sem rodar o scrypt', async () => {
    const ip = nextIp();
    for (let i = 0; i < 20; i += 1) expect((await confirmReset('A'.repeat(43), NEW_PASSWORD, ip)).statusCode).toBe(410);
    const scrypt = vi.spyOn(auth, 'hashPassword');
    expect((await confirmReset('A'.repeat(43), NEW_PASSWORD, ip)).statusCode).toBe(429);
    expect(scrypt).not.toHaveBeenCalled();
  });

  it('e-mail de conta indisponível não impede a redefinição', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn');
    const user = await seedUserWithPassword(env.db, auth);
    const token = await resetTokenFor(user.email);
    vi.spyOn(app.get(EmailsService), 'assertAccountEmailAvailable').mockRejectedValue(new ServiceUnavailableException({
      code: 'EMAIL_TEMPORARILY_UNAVAILABLE', message: 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.',
    }));
    expect((await confirmReset(token)).statusCode).toBe(200);
    expect(await emailsTo(user.email, 'PASSWORD_CHANGED')).toHaveLength(0);
    expect(warn).toHaveBeenCalledWith({ event: 'password_changed_email_unavailable', userId: user.userId, code: 'EMAIL_TEMPORARILY_UNAVAILABLE' });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/password-reset.test.ts -t "confirm"`
Expected: FAIL. A rota não existe: as chamadas a `/auth/password-reset/confirm` respondem 404.

- [ ] **Step 3: Implementação mínima**

Em `backend/src/account-access/account-access.schemas.ts`, acrescente ao final:

```ts
/** Spec Endurecimento E4.4. A regra da nova senha é a única (`newPasswordSchema`). */
export const passwordResetConfirmSchema = z.strictObject({ token: z.string().min(1).max(200), password: newPasswordSchema });
```

Em `backend/src/account-access/account-emails.ts`:
- troque `import { ServiceUnavailableException } from '@nestjs/common';` por `import { ServiceUnavailableException, type Logger } from '@nestjs/common';`;
- acrescente `import { emailErrorCode, type EmailsService, type EmailTransaction } from '../emails/emails.service.js';`;
- ao final do arquivo, acrescente:

```ts
/**
 * Plan Endurecimento E4 (decisão): PASSWORD_CHANGED é aviso. E-mail de conta indisponível não desfaz a troca nem a redefinição.
 * A chave usa a versão de autenticação nova, que muda a cada troca: uma mensagem por troca.
 */
export async function enqueuePasswordChangedInTx(
  emails: EmailsService, tx: EmailTransaction, user: { id: string; email: string }, authVersion: number, changedAt: Date, logger: Logger,
): Promise<void> {
  try {
    await emails.enqueueAccountEmailInTx(tx, { purpose: 'PASSWORD_CHANGED', to: user.email, key: `password-changed/${user.id}/${authVersion}`, ...passwordChangedEmail(changedAt) });
  } catch (error) {
    if (!(error instanceof ServiceUnavailableException)) throw error;
    logger.warn({ event: 'password_changed_email_unavailable', userId: user.id, code: emailErrorCode(error) ?? 'WEB_ORIGIN_INVALID' });
  }
}
```

A exceção capturada é lançada antes de qualquer SQL com erro (checagem de cota, `EMAIL_DISABLED` ou `WEB_ORIGIN`), então a transação de quem chamou continua válida.

Em `backend/src/account-access/password-reset.service.ts`:
- troque o import do Nest por `import { GoneException, Inject, Injectable, Logger } from '@nestjs/common';`;
- troque `import { passwordResetTokens, users } from '@gestaonf/database/schema';` por `import { passwordResetTokens, userCredentials, users } from '@gestaonf/database/schema';`;
- troque `import { and, eq, isNull } from 'drizzle-orm';` por `import { and, eq, isNull, sql } from 'drizzle-orm';`;
- troque `import { createOpaqueToken } from '../common/opaque-token.js';` por `import { createOpaqueToken, hashOpaqueToken } from '../common/opaque-token.js';`;
- troque `import { passwordResetEmail, passwordResetLink } from './account-emails.js';` por `import { enqueuePasswordChangedInTx, passwordResetEmail, passwordResetLink } from './account-emails.js';`;
- depois de `export const PASSWORD_RESET_TTL_MS = 30 * 60_000;`, acrescente:

```ts
const resetInvalid = () => new GoneException({ code: 'PASSWORD_RESET_INVALID', message: 'Este link é inválido ou expirou. Peça um novo link.' });
```

- depois do método `request`, acrescente:

```ts
  /** Spec Endurecimento E4.4. O limite por IP já foi aplicado no controller. Sem login automático (Spec 2.3). */
  async confirm(input: { token: string; password: string }) {
    const passwordHash = await this.auth.hashPassword(input.password);
    const changedAt = new Date();
    const owner = await this.database.db.transaction(async (tx) => {
      // Uso único: o UPDATE condicional é a verificação; dois confirm simultâneos não consomem o mesmo token.
      const [token] = await tx.update(passwordResetTokens).set({ consumedAt: changedAt })
        .where(and(eq(passwordResetTokens.tokenHash, hashOpaqueToken(input.token)), isNull(passwordResetTokens.consumedAt), isNull(passwordResetTokens.supersededAt), sql`${passwordResetTokens.expiresAt} > now()`))
        .returning({ userId: passwordResetTokens.userId });
      if (!token) throw resetInvalid();
      const [user] = await tx.select({ id: users.id, email: users.email, status: users.status }).from(users).where(eq(users.id, token.userId)).for('update');
      if (!user || user.status !== 'ACTIVE') throw resetInvalid();
      await tx.insert(userCredentials).values({ userId: user.id, passwordHash, passwordChangedAt: changedAt })
        .onConflictDoUpdate({ target: userCredentials.userId, set: { passwordHash, passwordChangedAt: changedAt } });
      const version = await this.auth.revokeAllAndBump(tx, user.id);
      // Quem recebeu o link provou o e-mail.
      await tx.update(users).set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` }).where(eq(users.id, user.id));
      await enqueuePasswordChangedInTx(this.emails, tx, user, version, changedAt, this.logger);
      return user;
    });
    await this.throttle.reset(RATE_LIMITS.loginEmail, owner.email);
    this.logger.log({ event: 'password_reset_completed', userId: owner.id });
    this.logger.log({ event: 'sessions_revoked', userId: owner.id, reason: 'password_reset' });
    return { status: 'PASSWORD_RESET' as const };
  }
```

Em `backend/src/account-access/account-access.controller.ts`:
- troque o import dos schemas por `import { changePasswordSchema, passwordResetConfirmSchema, passwordResetRequestSchema, revokeOthersSchema } from './account-access.schemas.js';`;
- depois do método `requestPasswordReset`, acrescente:

```ts
  @Post('password-reset/confirm')
  @HttpCode(200)
  @ApiOperation({ summary: 'Define a nova senha com o link recebido; não inicia sessão' })
  @ApiBody({ schema: z.toJSONSchema(passwordResetConfirmSchema, { io: 'input' }) as Record<string, unknown> })
  async confirmPasswordReset(@Req() request: RequestContext, @Body() body: unknown) {
    // Spec Endurecimento E4.4: limite por IP antes da validação e do scrypt.
    await this.throttle.consume(RATE_LIMITS.resetConfirmIp, request.ip);
    const input = parseInput(passwordResetConfirmSchema, body);
    return this.resets.confirm(input);
  }
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/password-reset.test.ts`
Expected: PASS (16 testes; o arquivo leva alguns segundos por causa do scrypt real).

- [ ] **Step 5: Verificação**

Run (em `backend/`): `npx vitest run tests/account-emails.test.ts tests/email-outbox-characterization.test.ts tests/auth-sessions.test.ts`
Expected: PASS.
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E4.T8: Troca de senha (E3) passa a enviar `PASSWORD_CHANGED`

**Files:**
- Modify: `backend/src/account-access/password-change.service.ts` (construtor, transação e imports)
- Test: `backend/tests/account-access.test.ts` (`beforeAll` e dois testes novos)

Fecha o ponto deixado em aberto na Spec E3.3 ("enfileirar `PASSWORD_CHANGED` (E4; antes da E4, sem e-mail)"). Mesma regra da redefinição: o e-mail é aviso e não desfaz a troca.

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/account-access.test.ts`:
- no import de `./helpers/auth-test-kit.js`, acrescente `stubAccountEmailEnv`;
- no `beforeAll`, logo depois de `vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);`, acrescente `stubAccountEmailEnv();`;
- ao final do `describe('POST /auth/password (Spec Endurecimento E3.3)', …)`, antes do `});` que o fecha, acrescente:

```ts
  it('enfileira PASSWORD_CHANGED para o e-mail da conta, uma vez por troca (Spec E3.3 e E4.1)', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const tokens = await auth.issueTokens(user.userId);
    expect((await changePassword(tokens.accessToken, user.password, NEW_PASSWORD)).statusCode).toBe(200);
    const rows = await env.db.select().from(s.emailMessages)
      .where(and(isNull(s.emailMessages.companyId), eq(s.emailMessages.toAddress, user.email), eq(s.emailMessages.purpose, 'PASSWORD_CHANGED')));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ requestKey: `password-changed/${user.userId}/2`, subject: 'Sua senha do GestãoNF foi alterada' });
  });

  it('e-mail de conta indisponível não impede a troca', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const tokens = await auth.issueTokens(user.userId);
    vi.spyOn(app.get(EmailsService), 'assertAccountEmailAvailable').mockRejectedValue(new ServiceUnavailableException({ code: 'EMAIL_DISABLED', message: 'Envio de e-mails ainda não ativado' }));
    expect((await changePassword(tokens.accessToken, user.password, NEW_PASSWORD)).statusCode).toBe(200);
    expect(await authVersionOf(user.userId)).toBe(2);
  });
```

e acrescente aos imports: `import { ServiceUnavailableException } from '@nestjs/common';` (junte ao import de `Logger`) e `import { EmailsService } from '../src/emails/emails.service.js';`.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/account-access.test.ts`
Expected: FAIL em "enfileira PASSWORD_CHANGED…" (`expected [] to have a length of 1`). O teste de indisponibilidade já passa (a troca ainda não usa e-mail).

- [ ] **Step 3: Implementação mínima**

Em `backend/src/account-access/password-change.service.ts`:
- acrescente os imports `import { EmailsService } from '../emails/emails.service.js';` e `import { enqueuePasswordChangedInTx } from './account-emails.js';`;
- no construtor, depois do parâmetro de `RequestThrottleService`, acrescente `@Inject(EmailsService) private readonly emails: EmailsService,`;
- substitua o bloco `const tokens = await this.database.db.transaction(async (tx) => { … });` inteiro por:

```ts
    const changedAt = new Date();
    const tokens = await this.database.db.transaction(async (tx) => {
      const [user] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, userId)).for('update');
      const [current] = await tx.select({ passwordHash: userCredentials.passwordHash })
        .from(userCredentials).where(eq(userCredentials.userId, userId)).limit(1);
      if (!user || current?.passwordHash !== verifiedHash) {
        throw new ConflictException({ code: 'PASSWORD_CHANGED_CONCURRENTLY', message: 'Sua senha foi alterada em outra sessão. Entre novamente.' });
      }
      await tx.update(userCredentials).set({ passwordHash, passwordChangedAt: changedAt }).where(eq(userCredentials.userId, userId));
      const version = await this.auth.revokeAllAndBump(tx, userId);
      await enqueuePasswordChangedInTx(this.emails, tx, user, version, changedAt, this.logger);
      return this.auth.issueTokens(userId, tx);
    });
```

`PasswordChangeService` já está no `AccountAccessModule`, que importa `EmailsModule` desde a E4.T6.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/account-access.test.ts`
Expected: PASS (13 testes). O teste de duas trocas simultâneas continua com um 409, e só a vencedora enfileira `PASSWORD_CHANGED`.

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E4.T9: Limpeza dos tokens de redefinição

**Files:**
- Create: `backend/src/jobs/account-tokens-cleanup-worker.service.ts`
- Modify: `backend/src/jobs/worker.module.ts:22,29` (import e `providers`)
- Test: `backend/tests/password-reset.test.ts` (acrescentar)

Padrão de `public-limits-cleanup-worker.service.ts`: execução na subida e a cada hora, sem sobreposição, parada limpa. A diferença é o método público `purge()`, que devolve quantas linhas apagou e permite testar a regra sem timers. Regra (Spec E4.5): apaga tokens consumidos, substituídos ou vencidos há mais de 1 dia. Na E5, o mesmo `purge()` passa a apagar as pendências de cadastro.

As mensagens `PASSWORD_RESET` que ainda apontam para um token apagado são canceladas pelo despachante (E4.T3, "token apagado pela limpeza").

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/password-reset.test.ts`, acrescente `import { AccountTokensCleanupWorkerService } from '../src/jobs/account-tokens-cleanup-worker.service.js';` e `import { DatabaseService } from '../src/database/database.module.js';` e, ao final do arquivo:

```ts
describe('limpeza dos tokens (Spec Endurecimento E4.5)', () => {
  it('apaga consumidos, substituídos e vencidos há mais de 1 dia; mantém o resto', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const day = 86_400_000;
    const old = new Date(Date.now() - 2 * day);
    const recent = new Date(Date.now() - 60 * 60_000);
    const token = (state: Partial<typeof s.passwordResetTokens.$inferInsert>) => ({
      userId: user.userId, tokenHash: createHash('sha256').update(randomUUID()).digest('hex'), expiresAt: new Date(Date.now() + 1_800_000), ...state,
    });
    await env.db.insert(s.passwordResetTokens).values([
      token({ consumedAt: old, expiresAt: old }),
      token({ supersededAt: old }),
      token({ consumedAt: recent }),
      token({ supersededAt: recent }),
    ]);
    // Um só ativo por usuário: o vencido antigo e o ativo atual entram depois, um de cada vez.
    await env.db.insert(s.passwordResetTokens).values(token({ expiresAt: old }));
    await env.db.update(s.passwordResetTokens).set({ supersededAt: recent })
      .where(and(eq(s.passwordResetTokens.userId, user.userId), isNull(s.passwordResetTokens.consumedAt), isNull(s.passwordResetTokens.supersededAt)));
    await env.db.insert(s.passwordResetTokens).values(token({}));

    const purged = await new AccountTokensCleanupWorkerService(app.get(DatabaseService)).purge();
    expect(purged).toBeGreaterThanOrEqual(3);
    const remaining = await tokensOf(user.userId);
    expect(remaining).toHaveLength(3);
    expect(remaining.filter((row) => row.consumedAt === null && row.supersededAt === null)).toHaveLength(1);
  });
});
```

Linhas apagadas, do usuário do teste: consumido antigo, substituído antigo e vencido antigo (este último, marcado como substituído há 1 hora, cai pela regra de vencimento). Ficam: consumido recente, substituído recente e o ativo. O `toBeGreaterThanOrEqual(3)` admite tokens antigos de outros testes do mesmo banco; a contagem exata é conferida pelas linhas restantes do usuário.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/password-reset.test.ts -t "limpeza"`
Expected: FAIL com `Failed to load url ../src/jobs/account-tokens-cleanup-worker.service.js`.

- [ ] **Step 3: Implementação mínima**

Crie `backend/src/jobs/account-tokens-cleanup-worker.service.ts`:

```ts
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../database/database.module.js';

/** Spec Endurecimento E4.5: apaga tokens de conta já sem uso, depois de 1 dia de folga para diagnóstico. */
@Injectable()
export class AccountTokensCleanupWorkerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AccountTokensCleanupWorkerService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | null = null;
  private stopping = false;

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  onApplicationBootstrap() {
    this.tick();
    this.timer = setInterval(() => this.tick(), 60 * 60_000);
  }

  /** Devolve quantas linhas foram apagadas. */
  async purge(): Promise<number> {
    const removed = await this.database.db.execute(sql`
      delete from password_reset_tokens
      where consumed_at < now() - interval '1 day'
         or superseded_at < now() - interval '1 day'
         or expires_at < now() - interval '1 day'
      returning id`);
    return removed.length;
  }

  private tick() {
    if (this.running || this.stopping) return;
    this.running = this.purge()
      .then(() => undefined)
      .catch(() => { this.logger.error({ event: 'account_tokens_cleanup_failed' }); })
      .finally(() => { this.running = null; });
  }

  async onModuleDestroy() {
    this.stopping = true;
    clearInterval(this.timer);
    await this.running;
  }
}
```

Em `backend/src/jobs/worker.module.ts`:
- depois de `import { PublicLimitsCleanupWorkerService } from './public-limits-cleanup-worker.service.js';`, acrescente `import { AccountTokensCleanupWorkerService } from './account-tokens-cleanup-worker.service.js';`;
- em `providers`, troque `PublicLimitsCleanupWorkerService,` por `PublicLimitsCleanupWorkerService, AccountTokensCleanupWorkerService,`.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/password-reset.test.ts`
Expected: PASS (17 testes).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E4.T10: Frontend: "Esqueci minha senha" e `/redefinir-senha`

**Files:**
- Modify: `frontend/src/api/client.ts` (objeto `api`, depois de `revokeOtherSessions:`)
- Create: `frontend/src/features/auth/server-issues.ts` (leva `errors[].path` do servidor ao campo do formulário; usado pela E4 e pela E5)
- Create: `frontend/src/features/auth/LoginForm.tsx` (login extraído de `AuthScreen`, com "Esqueci minha senha")
- Create: `frontend/src/features/auth/ForgotPasswordForm.tsx` (pedido de redefinição)
- Create: `frontend/src/features/auth/ResetPasswordPage.tsx` (rota `/redefinir-senha`)
- Modify: `frontend/src/features/auth/AuthScreen.tsx` (arquivo inteiro: layout e `mode`; o formulário de cadastro fica aqui até a E5)
- Modify: `frontend/src/features/auth/auth.css` (acrescentar ao final)
- Modify: `frontend/src/main.tsx:35,105` (lazy import e rota)
- Test: `frontend/e2e/account-security.spec.ts` (acrescentar)

Decisões de interface (Spec E4.6):
- Estado: `AuthScreen` guarda só `mode` (`login` | `register` | `forgot`), o e-mail levado do login para o pedido e se o foco deve ir ao primeiro campo. Cada formulário tem a própria mutação.
- Foco: ao trocar de modo por ação da pessoa, o primeiro campo do formulário novo recebe o foco (`autoFocus` só nesse caso; na primeira carga da tela, não). Isso evita perder o foco quando o botão clicado some.
- O pedido mantém o formulário visível depois do envio (permite reenviar) e anuncia o resultado num `role="status"` que já existe no DOM antes da mensagem.
- `ResetPasswordPage` limpa o fragmento com `history.replaceState` na montagem, para o token não ficar no histórico; recarregar a página depois disso exige abrir o link de novo, e a tela orienta isso.
- O login deixa de exigir 12 caracteres no cliente (agora pede só que a senha não esteja vazia). O servidor aceita de 1 a 128 desde a E1, e a regra de tamanho vale para senha nova, não para a senha de entrar.
- Campos novos usam `label` com `htmlFor`, e o erro fica fora do `label`, ligado por `aria-describedby`. No padrão atual (erro dentro do `label`), a mensagem entrava no nome acessível do campo.

- [ ] **Step 1: Escrever o teste que falha**

Ao final de `frontend/e2e/account-security.spec.ts`, acrescente:

```ts
type AuthCalls = { reset: unknown[]; confirm: unknown[] };

/** Sem sessão: /auth/me e /auth/refresh respondem 401, e o SessionGate mostra a tela de acesso. */
async function mockSignedOut(page: Page, options: { reset?: Reply; confirm?: Reply } = {}) {
  const calls: AuthCalls = { reset: [], confirm: [] };
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**:4030/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
    if (request.method() === 'OPTIONS') return reply({});
    if (path === '/auth/me' || path === '/auth/refresh') return reply({ message: 'Sessão inválida ou expirada' }, 401);
    if (path === '/auth/password-reset/request') {
      calls.reset.push(request.postDataJSON());
      const answer = options.reset ?? { status: 202, json: { status: 'REQUESTED' } };
      return reply(answer.json, answer.status);
    }
    if (path === '/auth/password-reset/confirm') {
      calls.confirm.push(request.postDataJSON());
      const answer = options.confirm ?? { status: 200, json: { status: 'PASSWORD_RESET' } };
      return reply(answer.json, answer.status);
    }
    return reply({});
  });
  return { calls, errors };
}
const RESET_TOKEN = 'B'.repeat(43);

test('esqueci minha senha: pedido pelo teclado, foco no campo e mensagem uniforme', async ({ page }) => {
  const { calls, errors } = await mockSignedOut(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bem-vindo de volta' })).toBeVisible();
  await page.getByLabel('E-mail').fill('pessoa@example.test');
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
  await expect(page.getByRole('heading', { name: 'Redefinir senha' })).toBeVisible();
  await expect(page.getByText('Informe seu e-mail. Se houver uma conta, enviaremos um link para criar uma nova senha.')).toBeVisible();
  const email = page.getByLabel('E-mail');
  await expect(email).toBeFocused();
  await expect(email).toHaveValue('pessoa@example.test');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Se houver uma conta' }))
    .toHaveText('Se houver uma conta para este e-mail, enviamos um link válido por 30 minutos. Confira também a caixa de spam.');
  expect(calls.reset).toEqual([{ email: 'pessoa@example.test' }]);
  await page.getByRole('button', { name: 'Voltar para o login' }).click();
  await expect(page.getByRole('heading', { name: 'Bem-vindo de volta' })).toBeVisible();
  await expect(page.getByLabel('E-mail')).toBeFocused();
  expect(errors).toEqual([]);
});

test('pedido de redefinição limitado: o 429 aparece como alerta', async ({ page }) => {
  await mockSignedOut(page, { reset: { status: 429, json: { statusCode: 429, code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' } } });
  await page.goto('/');
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
  await page.getByLabel('E-mail').fill('pessoa@example.test');
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByRole('alert')).toHaveText('Muitas tentativas. Aguarde alguns minutos e tente novamente.');
});

test('redefinir: o token sai da URL, a senha é enviada e não há login automático', async ({ page }) => {
  const { calls, errors } = await mockSignedOut(page);
  await page.goto(`/redefinir-senha#token=${RESET_TOKEN}`);
  await expect(page.getByRole('heading', { name: 'Criar nova senha' })).toBeVisible();
  await expect(page).toHaveURL(/\/redefinir-senha$/);
  await page.getByLabel('Nova senha', { exact: true }).fill('senha-redefinida-789');
  await page.getByLabel('Confirmar nova senha').fill('senha-redefinida-789');
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Senha alterada.' })).toHaveText('Senha alterada. Entre com a nova senha.');
  expect(calls.confirm).toEqual([{ token: RESET_TOKEN, password: 'senha-redefinida-789' }]);
  await page.getByRole('button', { name: 'Ir para o login' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Bem-vindo de volta' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('redefinir com link vencido: mensagem do servidor e caminho para pedir outro', async ({ page }) => {
  await mockSignedOut(page, { confirm: { status: 410, json: { code: 'PASSWORD_RESET_INVALID', message: 'Este link é inválido ou expirou. Peça um novo link.' } } });
  await page.goto(`/redefinir-senha#token=${RESET_TOKEN}`);
  await page.getByLabel('Nova senha', { exact: true }).fill('senha-redefinida-789');
  await page.getByLabel('Confirmar nova senha').fill('senha-redefinida-789');
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  await expect(page.getByRole('alert')).toHaveText('Este link é inválido ou expirou. Peça um novo link.');
  await expect(page.getByRole('link', { name: 'Pedir um novo link' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar nova senha' })).toHaveCount(0);
});

test('redefinir: issue de validação do servidor vai para o campo da senha', async ({ page }) => {
  await mockSignedOut(page, { confirm: { status: 400, json: { message: 'Dados inválidos', errors: [{ path: 'password', message: 'Essa senha é muito comum. Escolha outra.', code: 'PASSWORD_TOO_COMMON' }] } } });
  await page.goto(`/redefinir-senha#token=${RESET_TOKEN}`);
  await page.getByLabel('Nova senha', { exact: true }).fill('password1234');
  await page.getByLabel('Confirmar nova senha').fill('password1234');
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  const field = page.getByLabel('Nova senha', { exact: true });
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription(/Essa senha é muito comum\. Escolha outra\./);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('redefinir sem token no link: orientação, sem formulário', async ({ page }) => {
  await mockSignedOut(page);
  await page.goto('/redefinir-senha');
  await expect(page.getByRole('heading', { name: 'Link incompleto' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar nova senha' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Ir para a tela de acesso' })).toBeVisible();
});
```

O teste "issue de validação do servidor" usa um 400 com `PASSWORD_TOO_COMMON` só como exemplo de issue de campo (recomendação 7). Ele não depende da X2: o mock responde no lugar do servidor.

- [ ] **Step 2: Rodar e ver falhar**

Pré-requisito: `npm run frontend:dev` no ar.
Run (em `frontend/`): `npx playwright test e2e/account-security.spec.ts`
Expected: FAIL nos 6 testes novos (não existe o botão "Esqueci minha senha" nem a rota `/redefinir-senha`, que cai no `SessionGate` e mostra o login). Os 5 testes da E3 continuam passando.

- [ ] **Step 3: Implementação mínima**

Em `frontend/src/api/client.ts`, no objeto `api`, logo depois da linha de `revokeOtherSessions:`, acrescente:

```ts
  /** Spec Endurecimento E4.3: 202 igual para qualquer e-mail. */
  requestPasswordReset: (email: string) => request<{ status: 'REQUESTED' }>('/auth/password-reset/request', { method: 'POST', body: json({ email }) }, { retryAuth: false }),
  /** Spec Endurecimento E4.4: define a senha nova; não inicia sessão. */
  confirmPasswordReset: (token: string, password: string) => request<{ status: 'PASSWORD_RESET' }>('/auth/password-reset/confirm', { method: 'POST', body: json({ token, password }) }, { retryAuth: false }),
```

Crie `frontend/src/features/auth/server-issues.ts`:

```ts
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '../../api/client';

/** Issues de validação do servidor (`errors[].path`) que pertencem a algum dos campos do formulário. */
export function serverIssuesFor<T extends FieldValues>(error: unknown, fields: readonly Path<T>[]) {
  if (!(error instanceof ApiError)) return [];
  return error.issues.flatMap((issue) => {
    const field = fields.find((name) => name === issue.path);
    return field ? [{ field, message: issue.message }] : [];
  });
}

/** Leva cada issue ao seu campo; o primeiro recebe o foco. Devolve true se alguma foi aplicada (sem alerta geral). */
export function applyServerIssues<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, fields: readonly Path<T>[]): boolean {
  const issues = serverIssuesFor(error, fields);
  issues.forEach(({ field, message }, index) => setError(field, { message }, { shouldFocus: index === 0 }));
  return issues.length > 0;
}
```

Crie `frontend/src/features/auth/LoginForm.tsx`:

```tsx
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, ApiError } from '../../api/client';

const loginSchema = z.object({
  email: z.email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe sua senha.'),
});
type LoginValues = z.infer<typeof loginSchema>;

/** Login (extraído de AuthScreen na E4). "Esqueci minha senha" leva o e-mail digitado para o pedido de redefinição. */
export function LoginForm({ autoFocus, onForgotPassword }: { autoFocus: boolean; onForgotPassword: (email: string) => void }) {
  const queryClient = useQueryClient();
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const { errors } = form.formState;
  const mutation = useMutation({
    mutationFn: (values: LoginValues) => api.login(values.email, values.password),
    onSuccess: async () => {
      for (const key of ['companies', 'company', 'customers', 'services', 'sales', 'sale']) queryClient.removeQueries({ queryKey: [key] });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
  const submit = form.handleSubmit(async (values) => { await mutation.mutateAsync(values).catch(() => undefined); });

  return <form onSubmit={(event) => { void submit(event); }} noValidate>
    <div className="field">
      <label htmlFor="login-email">E-mail</label>
      <input id="login-email" type="email" autoComplete="email" placeholder="voce@empresa.com.br" autoFocus={autoFocus} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'login-email-error' : undefined} {...form.register('email')} />
      {errors.email && <small id="login-email-error" className="field-error">{errors.email.message}</small>}
    </div>
    <div className="field">
      <label htmlFor="login-password">Senha</label>
      <input id="login-password" type="password" autoComplete="current-password" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'login-password-error' : undefined} {...form.register('password')} />
      {errors.password && <small id="login-password-error" className="field-error">{errors.password.message}</small>}
    </div>
    <div className="auth-forgot"><button type="button" onClick={() => onForgotPassword(form.getValues('email'))}>Esqueci minha senha</button></div>
    {mutation.isError && <div className="inline-error" role="alert">{mutation.error instanceof ApiError ? mutation.error.message : 'Não foi possível continuar.'}</div>}
    <button className="button button--primary auth-submit" type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Aguarde...' : 'Entrar no GestãoNF'}<ArrowRight size={17} aria-hidden="true" /></button>
  </form>;
}
```

Crie `frontend/src/features/auth/ForgotPasswordForm.tsx`:

```tsx
import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../../api/client';
import { applyServerIssues, serverIssuesFor } from './server-issues';

const forgotSchema = z.object({ email: z.email('Informe um e-mail válido.') });
type ForgotValues = z.infer<typeof forgotSchema>;
const FIELDS = ['email'] as const;

/** Spec Endurecimento E4.6: pedido de redefinição. A mensagem é a mesma exista ou não a conta. */
export function ForgotPasswordForm({ initialEmail, onBack }: { initialEmail: string; onBack: () => void }) {
  const form = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: initialEmail } });
  const { errors } = form.formState;
  const [sent, setSent] = useState(false);
  const inFlight = useRef(false);
  const mutation = useMutation({
    mutationFn: (values: ForgotValues) => api.requestPasswordReset(values.email),
    onSuccess: () => setSent(true),
    onError: (error) => { applyServerIssues(error, form.setError, FIELDS); },
  });
  const submit = form.handleSubmit(async (values) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSent(false);
    try { await mutation.mutateAsync(values); } catch { /* exibido pelo estado da mutação */ } finally { inFlight.current = false; }
  });
  const generalError = mutation.isError && serverIssuesFor(mutation.error, FIELDS).length === 0 ? mutation.error.message : '';

  return <>
    <form onSubmit={(event) => { void submit(event); }} noValidate>
      <div className="field">
        <label htmlFor="forgot-email">E-mail</label>
        <input id="forgot-email" type="email" autoComplete="email" placeholder="voce@empresa.com.br" autoFocus aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'forgot-email-error' : undefined} {...form.register('email')} />
        {errors.email && <small id="forgot-email-error" className="field-error">{errors.email.message}</small>}
      </div>
      {generalError && <div className="inline-error" role="alert">{generalError}</div>}
      <div role="status" aria-live="polite">{sent && <p className="auth-notice">Se houver uma conta para este e-mail, enviamos um link válido por 30 minutos. Confira também a caixa de spam.</p>}</div>
      <button className="button button--primary auth-submit" type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Aguarde...' : 'Enviar link'}<ArrowRight size={17} aria-hidden="true" /></button>
    </form>
    <div className="auth-switch"><button type="button" className="auth-back" onClick={onBack}>Voltar para o login</button></div>
  </>;
}
```

`ForgotPasswordForm` só é montado por ação da pessoa ("Esqueci minha senha"), por isso o `autoFocus` é fixo.

Substitua `frontend/src/features/auth/AuthScreen.tsx` inteiro por:

```tsx
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, ApiError } from '../../api/client';
import { Brand } from '../../components/Brand';
import heroImage from '../../assets/auth/nero-whatsapp.webp';
import heroImageSmall from '../../assets/auth/nero-whatsapp-960.webp';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { LoginForm } from './LoginForm';
import './auth.css';

const registerSchema = z.object({
  name: z.string(),
  email: z.email('Informe um e-mail válido.'),
  password: z.string().min(12, 'A senha deve ter pelo menos 12 caracteres.'),
});
type RegisterValues = z.infer<typeof registerSchema>;
type Mode = 'login' | 'register' | 'forgot';

const HEADINGS: Record<Mode, { title: string; hint: string }> = {
  login: { title: 'Bem-vindo de volta', hint: 'Entre para acessar o sistema.' },
  register: { title: 'Criar sua conta', hint: 'Crie sua conta. Em seguida, cadastre sua empresa para acessar o sistema.' },
  forgot: { title: 'Redefinir senha', hint: 'Informe seu e-mail. Se houver uma conta, enviaremos um link para criar uma nova senha.' },
};

export function AuthScreen() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>('login');
  const [forgotEmail, setForgotEmail] = useState('');
  // Só depois de uma troca de modo feita pela pessoa: o botão clicado some, e o foco vai ao primeiro campo do formulário novo.
  const [focusFirstField, setFocusFirstField] = useState(false);
  const form = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), defaultValues: { name: '', email: '', password: '' } });
  const mutation = useMutation({
    mutationFn: (values: RegisterValues) => api.register(values.name.trim(), values.email, values.password),
    onSuccess: async () => {
      for (const key of ['companies', 'company', 'customers', 'services', 'sales', 'sale']) queryClient.removeQueries({ queryKey: [key] });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  function changeMode(next: Mode) {
    setMode(next);
    setFocusFirstField(true);
    mutation.reset();
    form.clearErrors();
  }

  async function submitRegister(values: RegisterValues) {
    if (!values.name.trim()) { form.setError('name', { message: 'Informe seu nome.' }); return; }
    await mutation.mutateAsync(values).catch(() => undefined);
  }

  const heading = HEADINGS[mode];
  return (
    <main className="auth-layout">
      <section className="auth-visual" aria-label="Conheça o GestãoNF">
        <div className="auth-visual__brand"><Brand /></div>
        <figure className="auth-visual__media">
          <img
            src={heroImage}
            srcSet={`${heroImageSmall} 960w, ${heroImage} 1507w`}
            sizes="(max-width: 960px) 100vw, 60vw"
            width={1507}
            height={940}
            fetchPriority="high"
            decoding="async"
            alt="Empreendedor pede ao Nero, por áudio no WhatsApp, para lançar uma venda e emitir a nota fiscal; o Nero responde com a venda registrada e o PDF da NFS-e."
          />
        </figure>
        <div className="auth-visual__caption">
          <p className="auth-visual__eyebrow"><Sparkles size={14} aria-hidden="true" /> NERO · SEU ASSISTENTE NO WHATSAPP</p>
          <h1>Venda, emita e gerencie.<br /><span>Sem perder tempo.</span></h1>
          <p className="auth-visual__lead">Peça por mensagem ou áudio: o Nero lança a venda e emite a nota fiscal para você.</p>
        </div>
      </section>
      <section className="auth-panel" aria-label="Acesso ao GestãoNF">
        <div className="auth-panel__brand"><Brand /></div>
        <div className="auth-card">
          <div className="auth-card__icon"><LockKeyhole size={22} /></div>
          <p className="eyebrow">ACESSO AO SISTEMA</p>
          <h2>{heading.title}</h2>
          <p className="auth-card__hint">{heading.hint}</p>
          {mode === 'login' && <LoginForm autoFocus={focusFirstField} onForgotPassword={(email) => { setForgotEmail(email); changeMode('forgot'); }} />}
          {mode === 'forgot' && <ForgotPasswordForm initialEmail={forgotEmail} onBack={() => changeMode('login')} />}
          {mode === 'register' && <form onSubmit={form.handleSubmit(submitRegister)} noValidate>
            <label className="field"><span>Seu nome <b>*</b></span><input autoComplete="name" placeholder="Nome completo" autoFocus={focusFirstField} {...form.register('name')} aria-invalid={!!form.formState.errors.name} />{form.formState.errors.name && <small className="field-error">{form.formState.errors.name.message}</small>}</label>
            <label className="field"><span>E-mail <b>*</b></span><input type="email" autoComplete="email" placeholder="voce@empresa.com.br" {...form.register('email')} aria-invalid={!!form.formState.errors.email} />{form.formState.errors.email && <small className="field-error">{form.formState.errors.email.message}</small>}</label>
            <label className="field"><span>Senha <b>*</b></span><input type="password" autoComplete="new-password" placeholder="Mínimo de 12 caracteres" {...form.register('password')} aria-invalid={!!form.formState.errors.password} />{form.formState.errors.password && <small className="field-error">{form.formState.errors.password.message}</small>}</label>
            {mutation.isError && <div className="inline-error" role="alert">{mutation.error instanceof ApiError ? mutation.error.message : 'Não foi possível continuar.'}</div>}
            <button className="button button--primary auth-submit" type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Aguarde...' : 'Criar conta'}<ArrowRight size={17} /></button>
          </form>}
          {mode !== 'forgot' && <div className="auth-switch">{mode === 'login' ? 'Ainda não tem uma conta?' : 'Já tem uma conta?'} <button type="button" onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Criar conta' : 'Entrar'}</button></div>}
        </div>
        <footer className="auth-footer"><ShieldCheck size={13} aria-hidden="true" /> Dados separados por empresa · GestãoNF</footer>
      </section>
    </main>
  );
}
```

O formulário de cadastro fica igual ao atual (mesmo markup e mesmo `api.register`), só restrito ao modo `register`; a E5 o substitui por `RegisterForm` e `SignupCodeForm`.

Crie `frontend/src/features/auth/ResetPasswordPage.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { api, ApiError } from '../../api/client';
import { Brand } from '../../components/Brand';
import { applyServerIssues, serverIssuesFor } from './server-issues';
import './auth.css';

/** Mesmo formato do convite (`AcceptInvitationPage.tsx:10-13`): 32 bytes em base64url. */
function tokenFromFragment() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '';
}

/** Espelha `newPasswordSchema` do backend para orientar antes do envio; o servidor continua sendo a regra. */
const resetSchema = z.object({
  password: z.string().min(12, 'A senha deve ter pelo menos 12 caracteres.').max(128, 'A senha deve ter no máximo 128 caracteres.'),
  confirmation: z.string(),
}).refine((values) => values.password === values.confirmation, { path: ['confirmation'], message: 'As senhas precisam ser iguais.' });
type ResetValues = z.infer<typeof resetSchema>;
const FIELDS = ['password'] as const;

/** Spec Endurecimento E4.6: rota `/redefinir-senha`, fora do SessionGate. Não inicia sessão. */
export function ResetPasswordPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [token] = useState(tokenFromFragment);
  const inFlight = useRef(false);
  const form = useForm<ResetValues>({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirmation: '' } });
  const { errors } = form.formState;
  const mutation = useMutation({
    mutationFn: (values: ResetValues) => api.confirmPasswordReset(token, values.password),
    // A redefinição encerrou todas as sessões; o ['me'] em cache, se houver, deixou de valer.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
    onError: (error) => { applyServerIssues(error, form.setError, FIELDS); },
  });

  // A URL é um sistema externo: o token sai do fragmento e do histórico assim que é lido.
  useEffect(() => {
    document.title = 'GestãoNF · Redefinir senha';
    if (window.location.hash) window.history.replaceState(null, '', '/redefinir-senha');
  }, []);

  const submit = form.handleSubmit(async (values) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try { await mutation.mutateAsync(values); } catch { /* exibido pelo estado da mutação */ } finally { inFlight.current = false; }
  });

  const invalidLink = mutation.error instanceof ApiError && mutation.error.status === 410;
  const generalError = mutation.isError && !invalidLink && serverIssuesFor(mutation.error, FIELDS).length === 0 ? mutation.error.message : '';

  return <main className="auth-reset">
    <div className="auth-card">
      <div className="auth-reset__brand"><Brand /></div>
      <div className="auth-card__icon"><KeyRound size={22} aria-hidden="true" /></div>
      <p className="eyebrow">ACESSO AO SISTEMA</p>
      {!token ? <>
        <h1>Link incompleto</h1>
        <p className="auth-card__hint">Abra o link completo recebido no e-mail. Se ele não funcionar, peça um novo na tela de acesso, em "Esqueci minha senha".</p>
        <Link className="button button--secondary" to="/">Ir para a tela de acesso</Link>
      </> : mutation.isSuccess ? <>
        <h1>Criar nova senha</h1>
        <div role="status"><p className="auth-notice">Senha alterada. Entre com a nova senha.</p></div>
        <button type="button" className="button button--primary auth-submit" autoFocus onClick={() => navigate('/', { replace: true })}>Ir para o login</button>
      </> : invalidLink ? <>
        <h1>Criar nova senha</h1>
        <div className="inline-error" role="alert">{mutation.error?.message}</div>
        <Link className="button button--secondary" to="/">Pedir um novo link</Link>
      </> : <>
        <h1>Criar nova senha</h1>
        <p className="auth-card__hint">Escolha uma senha com 12 a 128 caracteres. Depois, entre com ela.</p>
        <form onSubmit={(event) => { void submit(event); }} noValidate>
          <div className="field">
            <label htmlFor="reset-password">Nova senha</label>
            <input id="reset-password" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'reset-password-error' : undefined} {...form.register('password')} />
            {errors.password && <small id="reset-password-error" className="field-error">{errors.password.message}</small>}
          </div>
          <div className="field">
            <label htmlFor="reset-confirmation">Confirmar nova senha</label>
            <input id="reset-confirmation" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.confirmation)} aria-describedby={errors.confirmation ? 'reset-confirmation-error' : undefined} {...form.register('confirmation')} />
            {errors.confirmation && <small id="reset-confirmation-error" className="field-error">{errors.confirmation.message}</small>}
          </div>
          {generalError && <div className="inline-error" role="alert">{generalError}</div>}
          <button className="button button--primary auth-submit" type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Salvando...' : 'Salvar nova senha'}</button>
        </form>
      </>}
    </div>
  </main>;
}
```

Notas sobre o estado: não há `useState` além do token lido uma vez; sucesso e link inválido são derivados da mutação. O `role="status"` do sucesso nasce junto com a mensagem, mas o botão "Ir para o login" recebe o foco (o botão de envio sumiu), e o leitor de tela anuncia o contexto da tela nova.

Em `frontend/src/main.tsx`:
- logo depois da linha `const AcceptInvitationPage = lazy(…);`, acrescente:

```tsx
const ResetPasswordPage = lazy(() => import('./features/auth/ResetPasswordPage').then((module) => ({ default: module.ResetPasswordPage })));
```

- logo depois da rota `<Route path="/aceitar-convite" … />`, acrescente:

```tsx
    <Route path="/redefinir-senha" element={<Suspense fallback={<div className="startup"><Brand /><div className="loading-line" /></div>}><ResetPasswordPage /></Suspense>} />
```

Em `frontend/src/features/auth/auth.css`, acrescente ao final:

```css
.auth-forgot { display: flex; justify-content: flex-end; margin-top: -6px; }
.auth-forgot button, .auth-back {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--primary);
  font-size: 11.5px;
  font-weight: 720;
}
.auth-forgot button:hover, .auth-back:hover { text-decoration: underline; }
.auth-notice { margin: 0; color: #31404a; font-size: 12px; line-height: 1.5; }
.auth-reset { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f3f6f8; }
.auth-reset .auth-card { width: min(440px, 100%); }
.auth-reset h1 { margin: 8px 0 5px; font-family: var(--display-font); font-size: 24px; font-weight: 700; letter-spacing: -.6px; }
.auth-reset__brand { margin-bottom: 20px; }
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `frontend/`, com `npm run frontend:dev` no ar): `npx playwright test e2e/account-security.spec.ts`
Expected: PASS (11 testes: 5 da E3 e 6 desta tarefa).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run frontend:typecheck`. Expected: sem erros.
Verificação manual rápida (com `npm run frontend:dev`): a tela de acesso continua com login e "Criar conta" funcionando como antes; "Esqueci minha senha" e "Voltar para o login" alternam sem perder o foco.

### E4.T11: Variáveis de ambiente e fechamento da etapa E4

**Files:**
- Modify: `.env.example` (bloco "Resend transactional e-mails")

- [ ] **Step 1: Documentar as variáveis**

Em `.env.example`, logo depois da linha `EMAIL_COMPANY_DAILY_LIMIT=100`, acrescente:

```dotenv
# Account e-mails (password reset, password changed, signup code): global daily cap (UTC), no company
EMAIL_ACCOUNT_DAILY_LIMIT=500
# Development only: logs the reset link / signup code of every account e-mail. API and worker refuse to boot with true in production
AUTH_DEV_LOG_SECRETS=false
```

O bloco seguinte do arquivo ("Invitations: AES-256 key…") passa a valer também para os e-mails de conta cifrados. Troque o comentário `# Invitations: AES-256 key (Base64, 32 random bytes); server-side only` por `# Invitations and account e-mails: AES-256 key (Base64, 32 random bytes); server-side only`.

- [ ] **Step 2: Suíte e verificações estáticas**

Pré-requisitos: `npm run infra:up` e `.env` com `DATABASE_URL`.
Run (raiz): `npm run db:check`. Expected: sem problemas; a 0078 é a última migração.
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.
Run (raiz): `npm run backend:test`. Expected: PASS em toda a suíte, incluindo `email-outbox-characterization`, `account-emails`, `password-reset`, `opaque-token`, `account-access`, `security-migrations`, `request-throttle` e `email-attachments`.
Run (raiz): `npm run frontend:typecheck`. Expected: sem erros.
Run (raiz, com `npm run frontend:dev` no ar): `npm run frontend:test:e2e`. Expected: PASS.

- [ ] **Step 3: Conferir o escopo do working tree**

Run (raiz): `git status --short`
Expected: além das alterações das etapas deste plano, só as alterações alheias que já existiam (migração 0075, `fiscal/*`, `assistant/*`, `common/derived-key.ts`, testes `nero-*` e `nfse-*`). Nenhuma delas foi editada. Não fazer commit.

- [ ] **Step 4: Checklist da Spec 6 e 7.3 (E4)**

- [ ] Pedido de redefinição: 202 idêntico para e-mail existente, inexistente e inativo; só o existente gera token e e-mail (`password-reset.test.ts`).
- [ ] Novo pedido substitui o token anterior.
- [ ] Dois `confirm` simultâneos com o mesmo token: um 200 e um 410 (token de uso único sob concorrência).
- [ ] Token vencido dá 410.
- [ ] Depois da redefinição: sessões revogadas, versão incrementada, contador `login:email` zerado e `PASSWORD_CHANGED` enfileirado.
- [ ] O despachante cancela `PASSWORD_RESET` de token consumido ou substituído (`account-emails.test.ts`).
- [ ] Payload cifrado limpo em `ACCEPTED`.
- [ ] Mensagens de conta não exigem empresa; o teto diário dá 503.
- [ ] Modo teste pula destinatário não permitido sem mudar a resposta.
- [ ] `AUTH_DEV_LOG_SECRETS=true` com `NODE_ENV=production` derruba o boot.
- [ ] O scrypt nunca roda depois de um 429 (confirm: limite por IP antes do scrypt; troca de senha: E3).
- [ ] Nenhum segredo em texto puro em `email_messages` nem nos logs (`request_hash` sem o segredo; logs conferidos nos testes).
- [ ] A caracterização da outbox continua verde.
- [ ] Redefinição ponta a ponta com o e-mail de teste de Pedro (manual, abaixo).

- [ ] **Step 5: Roteiro manual (Pedro, com o próprio e-mail)**

Pré-requisitos no `.env` local: `RESEND_ENABLED=true`, `RESEND_TEST_MODE=true`, `RESEND_TEST_RECIPIENT=<e-mail da conta Resend de Pedro>`, `EMAIL_PAYLOAD_ENCRYPTION_KEY` preenchida, API e worker no ar.
1. Na tela de acesso, "Esqueci minha senha" com o e-mail de Pedro (o mesmo de `RESEND_TEST_RECIPIENT`). Conferir a mensagem uniforme.
2. Receber "Redefinição de senha do GestãoNF", abrir o link: a URL fica `/redefinir-senha` sem o token.
3. Definir a senha nova: "Senha alterada. Entre com a nova senha." Nenhuma sessão é aberta.
4. Receber "Sua senha do GestãoNF foi alterada", com data e hora de Brasília.
5. Abrir o mesmo link de novo: "Este link é inválido ou expirou. Peça um novo link."
6. Uma sessão aberta antes em outro navegador cai no login na próxima navegação.
7. Opcional: com `AUTH_DEV_LOG_SECRETS=true`, pedir para um e-mail qualquer de teste; o link aparece no console da API (`account_email_dev_secret_logged`) e nenhum e-mail sai.

---

## Etapa E5. Cadastro com código de 6 dígitos

Objetivo da etapa (Spec E5):
- A conta só passa a existir depois que a pessoa prova a posse do e-mail com um código de 6 dígitos (D4, D7). Até lá, o cadastro fica em `signup_requests`.
- `POST /auth/register` responde 202 idêntico para e-mail novo e existente; `POST /auth/register/resend` e `POST /auth/register/verify` completam o fluxo. As três rotas ficam no módulo `account-access` (D14) e saem do `AuthController`.
- `users.email_verified_at` passa a ser NOT NULL, com backfill.
- O convite não muda (D5): as três garantias do aceite ganham caracterização antes de qualquer mudança.
- Frontend: `RegisterForm` e `SignupCodeForm` na tela de acesso.
- Migração: 0079 (a Spec chama de "0078"; a numeração mudou porque a 0075 está ocupada).

Ordem obrigatória: **E5.T1 (caracterização do convite) fica verde antes de qualquer mudança no cadastro, no schema ou nos seeds.** Ela continua verde até o fim da etapa.

Decisões de plano desta etapa:
- **O `register` antigo sai na mesma tarefa da migração (E5.T3).** Com `email_verified_at NOT NULL`, o caminho antigo deixaria de compilar e de funcionar; removê-lo ali mantém o typecheck verde em todas as tarefas. Entre E5.T3 e E5.T4 não existe rota de cadastro (estado intermediário, nunca publicado).
- **`code_hash` provisório dentro da transação.** O HMAC depende do `id` e da `code_version`, que só existem depois do upsert. O upsert grava `'0' * 64` e, na mesma transação, o `UPDATE` grava o HMAC real. O valor provisório nunca é visível fora da transação.
- **CHECK `signup_requests_password_chk`** (`(consumed_at IS NULL) = (password_hash IS NOT NULL)`), além do que a Spec E5.1 lista. Garante no banco que a pendência ativa tem senha e que a consumida não guarda o hash.
- **No 409 do `verify`, a pendência fica consumida.** A transação confirma o consumo (e apaga o hash) e só depois o serviço responde 409. Assim o hash da senha não fica guardado até a limpeza.
- **O `verify` trava a pendência e confere a versão** (`SELECT … FOR UPDATE` com `code_version` da tentativa) antes de consumir. Um reenvio entre a comparação e o consumo invalida o código comparado. Dois `verify` simultâneos: o segundo espera a trava, não encontra a pendência ativa e recebe 400.
- **O aviso de conta existente é montado antes do ramo.** `signupExistingAccountEmail()` lê `WEB_ORIGIN`; montá-lo antes da consulta faz um `WEB_ORIGIN` inválido dar o mesmo 503 nos dois ramos.
- **Os schemas de cadastro ficam em `auth/auth.schemas.ts`**, como o mapa prevê: `registerSchema` (sem `client`), `signupResendSchema` e `signupVerifySchema`. O controller do `account-access` os importa.
- **Regras de limite:** `signupSendEmailInterval` (`signup-send:email-interval`, 1 por 60 s), `signupSendEmailHour` (`signup-send:email`, 5 por hora) e `signupVerifyIp` (`signup-verify:ip`, 30 por 15 min). Os rótulos precisam ser diferentes porque a chave persistida é o sha256 de `<rótulo>:<sujeito>`. O `resendAfterSeconds` da resposta vem de `RATE_LIMITS.signupSendEmailInterval.windowSeconds`, para o número existir num lugar só.
- **Reenvio sem pendência não roda scrypt.** A Spec E5.4 manda "nada" nesse ramo; a invariante 5.2.3 ("os dois ramos rodam o scrypt e enfileiram um e-mail") vale para o cadastro. O reenvio continua com 202 idêntico. Risco aceito por Pedro em 09/12/2026.
- **Frontend:** o `AuthScreen` guarda `mode` (`login` | `register` | `verify` | `forgot`) e `pendingSignup` (`{ email, resendAfterSeconds }`). Não existe `forgot-sent` (Spec E5.9): desde a E4, o `ForgotPasswordForm` mantém o formulário visível e anuncia o envio num `role="status"`.

Riscos residuais documentados:
- O ramo do e-mail novo faz um pouco mais de trabalho no banco que o ramo do existente (upsert e cifragem). Os dois rodam o scrypt, que domina o tempo, e os dois são limitados por IP e por e-mail. Mesmo critério da Spec E4.3.
- O reenvio com pendência cifra e enfileira; sem pendência, não. A diferença revela, no máximo, que existe um cadastro em andamento para o e-mail, não que a conta exista. O limite por e-mail e por IP vale igual.

### E5.T1: Caracterização do aceite de convite (antes de mexer)

**Files:**
- Test: `backend/tests/invitation-acceptance-characterization.test.ts` (criar)

Este teste fixa as garantias do convite listadas na Spec E5.7 e na seção 6 ("Antes da E5"). Ele deve passar **antes** e **depois** de toda a E5. Todos os usuários semeados aqui já informam `emailVerifiedAt`, para o teste continuar válido depois do NOT NULL da E5.T3. Por isso, "o preview não grava `email_verified_at`" é conferido assim: o preview não cria usuário, não altera o convite e não mexe no `email_verified_at` nem no `updated_at` de quem já existe.

- [ ] **Step 1: Escrever o teste de caracterização**

```ts
import 'reflect-metadata';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { AuthService } from '../src/auth/auth.service.js';
import { UsersModule } from '../src/users/users.module.js';
import { createHttpApp, createTestDatabase, seedCompany } from './helpers/crm-test-env.js';
import { seedInvitation, stubInvitationEmailEnv } from './helpers/users-test-kit.js';
import { AUTH_TEST_SECRET, nextIp } from './helpers/auth-test-kit.js';

/** Plan Endurecimento E5.T1 (Spec E5.7 e seção 6): garantias do aceite de convite. Verde antes e depois da E5. */
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
const PASSWORD = 'senha-do-convite-123';
const VERIFIED_AT = new Date('2020-01-02T03:04:05.000Z');

beforeAll(async () => {
  stubInvitationEmailEnv();
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  env = await createTestDatabase('invite_accept');
  await env.migrate();
  app = await createHttpApp(env.db, UsersModule);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });

const post = (url: string, payload: object, headers: Record<string, string> = {}) => app.inject({
  method: 'POST', url, headers: { 'content-type': 'application/json', 'x-forwarded-for': nextIp(), ...headers }, payload,
});
const newEmail = () => `convidado-${randomUUID()}@example.test`;
const usersWith = (email: string) => env.db.select().from(s.users).where(eq(s.users.email, email));
const invitationRow = async (id: string) => (await env.db.select().from(s.userInvitations).where(eq(s.userInvitations.id, id)))[0];

/** Convite pendente para `email`, numa empresa própria, com token conhecido (o seed grava um hash aleatório). */
async function invite(email: string) {
  const seed = await seedCompany(env.db);
  const token = randomBytes(32).toString('base64url');
  const row = await seedInvitation(env.db, seed, { name: 'Pessoa convidada', email, companyIds: [seed.companyId] });
  await env.db.update(s.userInvitations).set({ tokenHash: createHash('sha256').update(token).digest('hex') }).where(eq(s.userInvitations.id, row.id));
  return { seed, token, invitationId: row.id };
}

describe('aceite de convite (caracterização, Spec Endurecimento E5.7)', () => {
  it('preview não grava nada: nem usuário, nem email_verified_at, nem o convite', async () => {
    const email = newEmail();
    const { token, invitationId } = await invite(email);
    const before = await invitationRow(invitationId);
    const response = await post('/user-invitations/preview', { token });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ nextStep: 'DEFINE_PASSWORD' });
    expect(await usersWith(email)).toHaveLength(0);
    expect(await invitationRow(invitationId)).toEqual(before);

    const existingEmail = newEmail();
    const [person] = await env.db.insert(s.users).values({ name: 'Pessoa existente', email: existingEmail, emailVerifiedAt: VERIFIED_AT }).returning();
    const other = await invite(existingEmail);
    const preview = await post('/user-invitations/preview', { token: other.token });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({ nextStep: 'LOGIN' });
    const [after] = await usersWith(existingEmail);
    expect(after.emailVerifiedAt).toEqual(VERIFIED_AT);
    expect(after.updatedAt).toEqual(person.updatedAt);
  });

  it('acceptNew grava email_verified_at e conclui o convite', async () => {
    const email = newEmail();
    const { token, invitationId } = await invite(email);
    const startedAt = Date.now();
    const response = await post('/user-invitations/accept-new', { token, password: PASSWORD, passwordConfirmation: PASSWORD, client: 'mobile' });
    expect(response.statusCode).toBe(201);
    const [user] = await usersWith(email);
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(user.emailVerifiedAt!.getTime()).toBeGreaterThanOrEqual(startedAt - 1000);
    expect(await invitationRow(invitationId)).toMatchObject({ status: 'ACCEPTED', acceptedByUserId: user.id });
  });

  it('acceptExisting com a conta de outro e-mail: 403 INVITATION_EMAIL_MISMATCH e o convite segue pendente', async () => {
    const { seed, token, invitationId } = await invite(newEmail());
    const { accessToken } = await app.get(AuthService).issueTokens(seed.ownerId);
    const response = await post('/user-invitations/accept-existing', { token }, { authorization: `Bearer ${accessToken}` });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: 'INVITATION_EMAIL_MISMATCH', message: 'Use a conta do e-mail convidado' });
    expect((await invitationRow(invitationId)).status).toBe('PENDING');
  });

  it('acceptNew com e-mail já cadastrado: 409 LOGIN_REQUIRED, sem credencial nova', async () => {
    const email = newEmail();
    const [person] = await env.db.insert(s.users).values({ name: 'Pessoa existente', email, emailVerifiedAt: VERIFIED_AT }).returning();
    const { token, invitationId } = await invite(email);
    const response = await post('/user-invitations/accept-new', { token, password: PASSWORD, passwordConfirmation: PASSWORD, client: 'mobile' });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ code: 'LOGIN_REQUIRED' });
    expect(await env.db.select().from(s.userCredentials).where(eq(s.userCredentials.userId, person.id))).toHaveLength(0);
    expect((await invitationRow(invitationId)).status).toBe('PENDING');
  });
});
```

Cada teste cria a própria empresa, para a capacidade de usuários (5 por empresa no seed) não interferir. Cada requisição usa um IP novo (`nextIp`), para os limites do convite (E2) não interferirem.

- [ ] **Step 2: Rodar e ver passar (caracterização do comportamento atual)**

Run (em `backend/`): `npx vitest run tests/invitation-acceptance-characterization.test.ts`
Expected: PASS (4 testes). Se falhar, **pare**: o comportamento atual difere do caracterizado; relate ao Arquiteto antes de seguir.

- [ ] **Step 3: Verificação**

Run (raiz): `npm run backend:typecheck`
Expected: sem erros.

### E5.T2: `common/one-time-code.ts`, o código de 6 dígitos

**Files:**
- Create: `backend/src/common/one-time-code.ts` (gera o código, calcula o HMAC com chave HKDF e compara em tempo constante; único lugar da validade e do teto de tentativas)
- Test: `backend/tests/one-time-code.test.ts` (criar)

Regras (Spec E5.2): `crypto.randomInt(0, 1_000_000)` com zeros à esquerda; `HMAC-SHA256(chave, "<signupId>:<codeVersion>:<código>")`; chave derivada por HKDF-SHA256 de `JWT_SECRET`, com sal vazio e `info = 'gestaonf/signup-code/v1'`; comparação com `timingSafeEqual`; validade de 15 minutos; 5 tentativas. Não confundir com `common/derived-key.ts` (alheio, não versionado), que gera UUID determinístico e não tem relação com esta chave.

- [ ] **Step 1: Escrever o teste que falha**

Crie `backend/tests/one-time-code.test.ts`:

```ts
import { createHmac, hkdfSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateSignupCode, hashSignupCode, SIGNUP_CODE_MAX_ATTEMPTS, SIGNUP_CODE_TTL_MS, signupCodeMatches } from '../src/common/one-time-code.js';

const SECRET = 'one-time-code-isolated-test-secret-32-chars';
const ID = '6f1c0b9e-2d4a-4c1e-9b7a-3e5d2f1a0c8b';

beforeEach(() => { vi.stubEnv('JWT_SECRET', SECRET); });
afterEach(() => { vi.unstubAllEnvs(); });

describe('código de uso único do cadastro (Spec Endurecimento E5.2)', () => {
  it('validade de 15 minutos e 5 tentativas por código', () => {
    expect(SIGNUP_CODE_TTL_MS).toBe(15 * 60_000);
    expect(SIGNUP_CODE_MAX_ATTEMPTS).toBe(5);
  });

  it('gera 6 dígitos, com zeros à esquerda', () => {
    const codes = Array.from({ length: 5000 }, () => generateSignupCode());
    expect(codes.every((code) => /^\d{6}$/.test(code))).toBe(true);
    expect(codes.some((code) => code.startsWith('0'))).toBe(true);
    expect(new Set(codes).size).toBeGreaterThan(4900);
  });

  it('guarda HMAC-SHA256 de "<id>:<versão>:<código>" com chave HKDF do JWT_SECRET', () => {
    const key = Buffer.from(hkdfSync('sha256', SECRET, '', 'gestaonf/signup-code/v1', 32));
    expect(hashSignupCode(ID, 3, '012345')).toBe(createHmac('sha256', key).update(`${ID}:3:012345`).digest('hex'));
    expect(hashSignupCode(ID, 3, '012345')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('a versão e o segredo entram no hash', () => {
    const stored = hashSignupCode(ID, 1, '123456');
    expect(hashSignupCode(ID, 2, '123456')).not.toBe(stored);
    vi.stubEnv('JWT_SECRET', 'outro-segredo-isolado-de-teste-32-chars');
    expect(hashSignupCode(ID, 1, '123456')).not.toBe(stored);
  });

  it('compara em tempo constante: certo, errado, outra versão e hash malformado', () => {
    const stored = hashSignupCode(ID, 1, '123456');
    expect(signupCodeMatches(stored, ID, 1, '123456')).toBe(true);
    expect(signupCodeMatches(stored, ID, 1, '123457')).toBe(false);
    expect(signupCodeMatches(stored, ID, 2, '123456')).toBe(false);
    expect(signupCodeMatches('abc', ID, 1, '123456')).toBe(false);
  });

  it('recusa JWT_SECRET ausente ou curto', () => {
    vi.stubEnv('JWT_SECRET', 'curto');
    expect(() => hashSignupCode(ID, 1, '123456')).toThrow('JWT_SECRET deve ter pelo menos 32 caracteres');
  });
});
```

Em 5000 códigos, a chance de nenhum começar com zero é 0,9^5000 (desprezível), e o número esperado de repetidos é cerca de 12; por isso os limites `some` e `> 4900` não oscilam.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/one-time-code.test.ts`
Expected: FAIL com `Failed to load url ../src/common/one-time-code.js`.

- [ ] **Step 3: Implementação mínima**

Crie `backend/src/common/one-time-code.ts`:

```ts
import { createHmac, hkdfSync, randomInt, timingSafeEqual } from 'node:crypto';

/** Spec Endurecimento E5.2: o código vale 15 minutos. */
export const SIGNUP_CODE_TTL_MS = 15 * 60_000;
/** Spec Endurecimento E5.2: no máximo 5 tentativas por código; a 6ª é recusada mesmo com o código certo. */
export const SIGNUP_CODE_MAX_ATTEMPTS = 5;

/** Chave do HMAC, derivada de JWT_SECRET por HKDF-SHA256 (sal vazio). Trocar o `info` invalida todos os códigos pendentes. */
function signupCodeKey(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET deve ter pelo menos 32 caracteres');
  return Buffer.from(hkdfSync('sha256', secret, '', 'gestaonf/signup-code/v1', 32));
}

/** Código de 6 dígitos, uniforme entre 000000 e 999999. */
export function generateSignupCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** O que vai para `signup_requests.code_hash`. O id e a versão no texto amarram o código a uma pendência e a um envio. */
export function hashSignupCode(signupId: string, codeVersion: number, code: string): string {
  return createHmac('sha256', signupCodeKey()).update(`${signupId}:${codeVersion}:${code}`).digest('hex');
}

/** Comparação em tempo constante. Hash guardado malformado nunca confere. */
export function signupCodeMatches(storedHash: string, signupId: string, codeVersion: number, code: string): boolean {
  const expected = Buffer.from(hashSignupCode(signupId, codeVersion, code), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return stored.length === expected.length && timingSafeEqual(stored, expected);
}
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/one-time-code.test.ts`
Expected: PASS (6 testes).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E5.T3: Migração 0079, `signup_requests`, `email_verified_at` NOT NULL e saída do cadastro antigo

**Files:**
- Modify: `backend/database/src/schema.ts` (bloco `export const users = pgTable(`; nova tabela `signupRequests` logo depois do bloco `passwordResetTokens`)
- Create (gerado): `backend/database/drizzle/0079_signup_requests.sql` + `meta/0079_snapshot.json` + entrada no `meta/_journal.json`; o SQL recebe o backfill à mão
- Modify: `backend/src/auth/auth.service.ts` (sai o método `register`)
- Modify: `backend/src/auth/auth.controller.ts` (sai a rota `register`)
- Modify: `backend/tests/auth-login-throttle.test.ts` (sai o bloco "cadastro"; o limite por IP do cadastro novo é testado em `signup.test.ts`, E5.T4)
- Modify (só a linha do insert em `users`): `backend/tests/helpers/crm-test-env.ts:64,85`, `backend/tests/helpers/users-test-kit.ts:34`, `backend/tests/accountant-xml-schema.test.ts:27`, `backend/tests/crm-status-automation.test.ts:147`, `backend/tests/nero-crm-integration.test.ts:152`, `backend/tests/nero-multicompany.test.ts:265`, `backend/tests/nero-users.test.ts:311`, `backend/tests/nfse-fixtures.ts:52`
- Test: `backend/tests/security-migrations.test.ts` (três `insert into users` de E3.T1 e E4.T2 passam a informar `email_verified_at`; testes novos)

Por que o cadastro antigo sai aqui: `AuthService.register` cria o usuário sem `email_verified_at`. Com o NOT NULL, ele deixa de compilar (o tipo de insert de `users` passa a exigir `emailVerifiedAt`) e falharia no banco. Removê-lo junto com a migração mantém o typecheck verde. A rota nova chega na E5.T4.

Os números de linha dos seeds são os do working tree atual. Se mudarem, localize com `grep -rn "insert(s.users)" backend/tests`. Em `nfse-fixtures.ts`, que tem alterações alheias no working tree, edite **somente** a linha do insert em `users`.

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/security-migrations.test.ts`:
- no teste "users_auth_version_chk recusa zero" (E3.T1), troque `` insert into users (name, email) values ('Versão', ${`versao-${Date.now()}@example.test`}) returning id `` por `` insert into users (name, email, email_verified_at) values ('Versão', ${`versao-${Date.now()}@example.test`}, now()) returning id ``;
- no teste "empresa e autor são nulos juntos" (E4.T2), troque `` insert into users (name, email) values ('Autor', ${`autor-${randomUUID()}@example.test`}) returning id `` por `` insert into users (name, email, email_verified_at) values ('Autor', ${`autor-${randomUUID()}@example.test`}, now()) returning id ``;
- no teste "password_reset_tokens: no máximo um token ativo por usuário" (E4.T2), troque `` insert into users (name, email) values ('Redefinição', ${`reset-${randomUUID()}@example.test`}) returning id `` por `` insert into users (name, email, email_verified_at) values ('Redefinição', ${`reset-${randomUUID()}@example.test`}, now()) returning id ``;
- ao final do arquivo, acrescente (os imports de `sql`, `randomUUID`, `s`, `beforeAll`, `afterAll`, `createTestDatabase` e os helpers `env`, `columns`, `regclass` e `failureOf` já existem; confira e acrescente o que faltar):

```ts
/** Código de erro do Postgres, também quando o Drizzle embrulha o erro em `cause`. */
const pgCode = (error: unknown): string | undefined => {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('code' in error && typeof error.code === 'string') return error.code;
  return 'cause' in error ? pgCode(error.cause) : undefined;
};
const signupRow = (overrides: Partial<typeof s.signupRequests.$inferInsert> = {}) => env.db.insert(s.signupRequests).values({
  emailNormalized: `cadastro-${randomUUID()}@example.test`, name: 'Pessoa', passwordHash: 'scrypt:teste', codeHash: '0'.repeat(64),
  expiresAt: new Date(Date.now() + 900_000), ...overrides,
});

describe('E5: cadastro pendente e e-mail verificado (Spec Endurecimento E5.1)', () => {
  it('users.email_verified_at é NOT NULL', async () => {
    expect((await columns('users')).find((c) => c.column_name === 'email_verified_at')).toMatchObject({ is_nullable: 'NO' });
    const failure = await env.db.execute(sql`insert into users (name, email) values ('Sem verificação', ${`sem-${randomUUID()}@example.test`})`)
      .then(() => null, (error: unknown) => pgCode(error));
    expect(failure).toBe('23502');
  });

  it('signup_requests: e-mail normalizado, nome aparado e não vazio, versão positiva, tentativas de 0 a 5', async () => {
    expect(await failureOf(signupRow({ emailNormalized: 'Maiuscula@Example.test' }))).toBe('signup_requests_email_normalized_chk');
    expect(await failureOf(signupRow({ name: '' }))).toBe('signup_requests_name_nonblank_chk');
    expect(await failureOf(signupRow({ name: ' Pessoa' }))).toBe('signup_requests_name_trimmed_chk');
    expect(await failureOf(signupRow({ codeVersion: 0 }))).toBe('signup_requests_code_version_chk');
    expect(await failureOf(signupRow({ attempts: 6 }))).toBe('signup_requests_attempts_chk');
    expect(await failureOf(signupRow({ attempts: 5 }))).toBeNull();
  });

  it('uma pendência ativa por e-mail; a consumida libera o e-mail', async () => {
    const email = `cadastro-${randomUUID()}@example.test`;
    expect(await failureOf(signupRow({ emailNormalized: email }))).toBeNull();
    expect(await failureOf(signupRow({ emailNormalized: email }))).toBe('signup_requests_active_email_uq');
    await env.db.update(s.signupRequests).set({ consumedAt: new Date(), passwordHash: null }).where(sql`${s.signupRequests.emailNormalized} = ${email}`);
    expect(await failureOf(signupRow({ emailNormalized: email }))).toBeNull();
  });

  it('o hash da senha existe só enquanto a pendência está ativa', async () => {
    expect(await failureOf(signupRow({ passwordHash: null }))).toBe('signup_requests_password_chk');
    expect(await failureOf(signupRow({ consumedAt: new Date() }))).toBe('signup_requests_password_chk');
    expect(await failureOf(signupRow({ consumedAt: new Date(), passwordHash: null }))).toBeNull();
    expect(await regclass('public.signup_requests_expires_idx')).toBe('signup_requests_expires_idx');
  });
});

describe('E5: backfill de email_verified_at na 0079', () => {
  // O journal começa em 0: antes da 0079 existem 79 migrações (0000 a 0078).
  const migrationsBefore = 79;
  let legacy: Awaited<ReturnType<typeof createTestDatabase>>;
  let unverifiedId: string;
  let verifiedId: string;

  beforeAll(async () => {
    legacy = await createTestDatabase('signup_backfill');
    await legacy.migrate(migrationsBefore);
    [{ id: unverifiedId }] = await legacy.db.execute<{ id: string }>(sql`insert into users (name, email) values ('Antiga', ${`antiga-${randomUUID()}@example.test`}) returning id`);
    [{ id: verifiedId }] = await legacy.db.execute<{ id: string }>(sql`insert into users (name, email, email_verified_at) values ('Verificada', ${`verificada-${randomUUID()}@example.test`}, '2020-01-02T03:04:05Z') returning id`);
    await legacy.migrate(1);
  }, 90_000);
  afterAll(async () => { await legacy?.drop(); });

  it('preenche com created_at quem não tinha e mantém quem já tinha', async () => {
    const rows = await legacy.db.execute<{ id: string; backfilled: boolean; kept: boolean }>(sql`
      select id, email_verified_at = created_at as backfilled, email_verified_at = '2020-01-02T03:04:05Z'::timestamptz as kept
      from users where id in (${unverifiedId}, ${verifiedId})`);
    expect(rows.find((row) => row.id === unverifiedId)).toMatchObject({ backfilled: true });
    expect(rows.find((row) => row.id === verifiedId)).toMatchObject({ kept: true });
  });
});
```

`name: ''` (e não `'   '`) isola `signup_requests_name_nonblank_chk`: com espaços, as duas restrições de nome falham e o Postgres reporta uma delas sem ordem garantida.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/security-migrations.test.ts`
Expected: FAIL. O arquivo pode nem carregar no Vitest (`s.signupRequests` indefinido); a falha esperada no primeiro teste novo é `expected { is_nullable: 'YES' } to match object { is_nullable: 'NO' }`.

- [ ] **Step 3: Alterar o schema e gerar a migração**

1. Na raiz, rode `git status --short backend/database` e confirme que a 0075 alheia e as alterações alheias de `schema.ts` continuam intocadas.
2. Em `backend/database/src/schema.ts`, no bloco `export const users = pgTable(`, troque `emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),` por:

```ts
    /** Spec Endurecimento E5.1: todo usuário tem e-mail verificado (cadastro por código, aceite de convite ou backfill da 0079). */
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }).notNull(),
```

3. Logo depois do bloco `export const passwordResetTokens = pgTable(…);` (E4.T2), acrescente:

```ts
/**
 * Spec Endurecimento E5.1: cadastro à espera do código. A conta só nasce no `verify`.
 * Só o HMAC do código é guardado (`common/one-time-code.ts`); o hash da senha some ao consumir.
 */
export const signupRequests = pgTable('signup_requests', {
  id: uuid('id').defaultRandom().primaryKey(),
  emailNormalized: varchar('email_normalized', { length: 254 }).notNull(),
  name: varchar('name', { length: 200 }).notNull(),
  passwordHash: text('password_hash'),
  codeHash: char('code_hash', { length: 64 }).notNull(),
  codeVersion: integer('code_version').default(1).notNull(),
  attempts: integer('attempts').default(0).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  ...timestamps,
}, (t) => [
  check('signup_requests_email_normalized_chk', sql`${t.emailNormalized} = lower(btrim(${t.emailNormalized}))`),
  check('signup_requests_name_nonblank_chk', sql`length(btrim(${t.name})) > 0`),
  check('signup_requests_name_trimmed_chk', sql`${t.name} = btrim(${t.name})`),
  check('signup_requests_code_version_chk', sql`${t.codeVersion} > 0`),
  check('signup_requests_attempts_chk', sql`${t.attempts} BETWEEN 0 AND 5`),
  check('signup_requests_password_chk', sql`(${t.consumedAt} IS NULL) = (${t.passwordHash} IS NOT NULL)`),
  uniqueIndex('signup_requests_active_email_uq').on(t.emailNormalized).where(sql`${t.consumedAt} IS NULL`),
  index('signup_requests_expires_idx').on(t.expiresAt),
]);
```

4. Em `backend/database/`, rode `npx drizzle-kit generate --name signup_requests`.
5. Confira o SQL gerado (`0079_signup_requests.sql`). A ordem e a formatação podem variar, mas ele deve conter estas instruções, e nada mais:
   - `CREATE TABLE "signup_requests"` com as 11 colunas e os 6 `CONSTRAINT … CHECK`;
   - `CREATE UNIQUE INDEX "signup_requests_active_email_uq" … WHERE "signup_requests"."consumed_at" IS NULL`;
   - `CREATE INDEX "signup_requests_expires_idx"`;
   - `ALTER TABLE "users" ALTER COLUMN "email_verified_at" SET NOT NULL`.

   Se houver qualquer outra instrução (por exemplo, algo das alterações alheias de `schema.ts`), siga o procedimento de bloqueio de E2.T4: desfaça só os artefatos desta migração e relate.
6. O drizzle-kit não gera o backfill. No `0079_signup_requests.sql`, imediatamente antes da linha `ALTER TABLE "users" ALTER COLUMN "email_verified_at" SET NOT NULL;`, acrescente a linha:

```sql
UPDATE "users" SET "email_verified_at" = "created_at" WHERE "email_verified_at" IS NULL;--> statement-breakpoint
```

   Confira que a linha anterior ao `UPDATE` termina em `--> statement-breakpoint` (o migrador separa os comandos por esse marcador). Não edite o snapshot: o backfill não muda o schema.

- [ ] **Step 4: Tirar o cadastro antigo**

Em `backend/src/auth/auth.service.ts`:
- remova o método `async register(input: z.infer<typeof registerSchema>) { … }` inteiro (do comentário ou da assinatura até a chave que o fecha);
- troque `import type { loginSchema, registerSchema } from './auth.schemas.js';` por `import type { loginSchema } from './auth.schemas.js';`;
- remova a linha `import { isUniqueViolation } from '../common/validate.js';` e o `ConflictException` do import de `@nestjs/common`, se `grep -n "isUniqueViolation\|ConflictException" backend/src/auth/auth.service.ts` não mostrar outro uso.

Em `backend/src/auth/auth.controller.ts`:
- remova o método `register` inteiro, do decorator `@Post('register')` até a chave que fecha o método;
- troque `import { loginSchema, refreshSchema, registerSchema, type ClientType } from './auth.schemas.js';` por `import { loginSchema, refreshSchema, type ClientType } from './auth.schemas.js';`.

O `registerSchema` continua em `auth.schemas.ts`; a E5.T4 o reescreve sem `client`.

Em `backend/tests/auth-login-throttle.test.ts`, remova o bloco `describe('cadastro (Spec Endurecimento E2.4)', () => { … });` inteiro. O limite por IP do cadastro passa a ser testado em `signup.test.ts` (E5.T4), com o contrato novo (202).

- [ ] **Step 5: Seeds com `emailVerifiedAt`**

Edite só a linha indicada em cada arquivo. Não reformate, não reordene imports e não mexa em outras linhas.

`backend/tests/helpers/crm-test-env.ts`, função `seedCompany`: substitua a linha que insere o usuário titular (a versão Drizzle original, `const [user] = await db.insert(s.users).values({ name: 'Titular', … }).returning();`, ou a versão SQL, se a correção da E3.T1 já a trocou) por:

```ts
  // SQL explícito: o Drizzle listaria todas as colunas atuais de users, e há testes que param o banco numa migration antiga.
  const [user] = await db.execute<{ id: string }>(sql`INSERT INTO users (name, email, email_verified_at) VALUES ('Titular', ${`${randomUUID()}@example.test`}, now()) RETURNING id`);
```

Na função `seedMember` do mesmo arquivo, substitua a linha do usuário `'Membro'` da mesma forma:

```ts
  // SQL explícito, pelo mesmo motivo de seedCompany.
  const [user] = await db.execute<{ id: string }>(sql`INSERT INTO users (name, email, email_verified_at) VALUES ('Membro', ${`${randomUUID()}@example.test`}, now()) RETURNING id`);
```

`email_verified_at` existe desde a 0021, então esses inserts valem também nos testes que param numa migração antiga (`company-settings-migration`, `crm-forms-drop-help-migration`, `crm-forms-schema` e `simples-total-tax-migration`).

Nos demais arquivos, acrescente `emailVerifiedAt: new Date()` ao objeto de valores, logo depois do `email`:

- `backend/tests/helpers/users-test-kit.ts:34`: troque `` .values({ name: input.name, email: input.email }) `` por `` .values({ name: input.name, email: input.email, emailVerifiedAt: new Date() }) ``;
- `backend/tests/accountant-xml-schema.test.ts:27`: troque `` .values({ name: 'Membro', email: `${randomUUID()}@example.test` }) `` por `` .values({ name: 'Membro', email: `${randomUUID()}@example.test`, emailVerifiedAt: new Date() }) ``;
- `backend/tests/crm-status-automation.test.ts:147`: troque `` .values({ name: 'Gestora', email: `${randomUUID()}@example.test` }) `` por `` .values({ name: 'Gestora', email: `${randomUUID()}@example.test`, emailVerifiedAt: new Date() }) ``;
- `backend/tests/nero-crm-integration.test.ts:152`: troque `` .values({ name: 'Só da Filial', email: `${Math.random()}@example.test` }) `` por `` .values({ name: 'Só da Filial', email: `${Math.random()}@example.test`, emailVerifiedAt: new Date() }) ``;
- `backend/tests/nero-multicompany.test.ts:265`: troque `` .values({ name: 'Outro', email: `${randomUUID()}@example.test` }) `` por `` .values({ name: 'Outro', email: `${randomUUID()}@example.test`, emailVerifiedAt: new Date() }) ``;
- `backend/tests/nero-users.test.ts:311`: troque `` .values({ name: 'Zeca', email: `zeca.${randomUUID()}@example.test` }) `` por `` .values({ name: 'Zeca', email: `zeca.${randomUUID()}@example.test`, emailVerifiedAt: new Date() }) ``;
- `backend/tests/nfse-fixtures.ts:52`: troque `` ({ name, email: `${randomUUID()}@example.test` }) `` por `` ({ name, email: `${randomUUID()}@example.test`, emailVerifiedAt: new Date() }) ``.

`nfse-fixtures.ts` tem alterações alheias no working tree. Antes de editar, anote a saída de `git diff --numstat -- backend/tests/nfse-fixtures.ts`. Depois, a mesma saída deve mostrar exatamente uma linha a mais em cada coluna (adicionadas e removidas), e `git diff -U0 -- backend/tests/nfse-fixtures.ts | grep -c "insert(s.users)"` deve dar 2 (a linha removida e a adicionada). Qualquer outra diferença: desfaça a sua edição à mão (nunca com `git restore`, `checkout` ou `stash`) e relate.

Confira que não sobrou nenhum insert sem a coluna: `grep -rn "insert(s.users)" backend/tests | grep -v emailVerifiedAt` deve vir vazio.

- [ ] **Step 6: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/security-migrations.test.ts tests/invitation-acceptance-characterization.test.ts tests/auth-login-throttle.test.ts`
Expected: PASS. A caracterização do convite continua verde.

Run (em `backend/`): `npx vitest run tests/company-settings-migration.test.ts tests/crm-forms-drop-help-migration.test.ts tests/crm-forms-schema.test.ts tests/simples-total-tax-migration.test.ts tests/accountant-xml-schema.test.ts tests/crm-status-automation.test.ts tests/users-service-characterization.test.ts`
Expected: PASS.

- [ ] **Step 7: Verificação**

Run (raiz): `npm run db:check`. Expected: sem problemas; a 0080 é a última migração (C-E5.1).
Run (raiz): `npm run backend:typecheck`. Expected: sem erros. Um erro de tipo em insert de `users` aponta um seed esquecido: corrija só a linha do insert.
Run (raiz): `npm run backend:test`. Expected: PASS em toda a suíte (inclui os testes `nero-*` e `nfse-*` que usam os seeds alterados).

### E5.T4: `POST /auth/register` com código: limites, e-mails e `SignupService.register`

**Files:**
- Modify: `backend/src/common/rate-limits.ts` e `backend/tests/request-throttle.test.ts` (três regras novas)
- Modify: `backend/src/auth/auth.schemas.ts` (arquivo inteiro: `registerSchema` sem `client`, `signupResendSchema`, `signupVerifySchema`)
- Modify: `backend/tests/auth-schemas.test.ts` (schemas de cadastro)
- Modify: `backend/src/account-access/account-emails.ts` (`signupCodeEmail`, `signupExistingAccountEmail`)
- Create: `backend/src/account-access/signup.service.ts` (cadastro nesta tarefa; reenvio na E5.T5; confirmação na E5.T6)
- Modify: `backend/src/account-access/account-access.controller.ts` (arquivo inteiro: injeta `SignupService` e ganha a rota `register`)
- Modify: `backend/src/account-access/account-access.module.ts` (provê `SignupService`)
- Modify (condicional): `backend/tests/password-policy.test.ts`, só se a X2 já tiver sido executada
- Test: `backend/tests/signup.test.ts` (criar)

Fluxo (Spec E5.3):
1. Controller: limite `register:ip` (10 por hora) antes da validação.
2. Validação: `{ name, email, password }`, sem `client`.
3. Serviço: limites `signup-send:email-interval` (1 por 60 s) e `signup-send:email` (5 por hora), nessa ordem; depois `assertAccountEmailAvailable` e a montagem do aviso de conta existente (o 503 vale igual nos dois ramos).
4. Scrypt da senha, **sempre**.
5. Usuário com o e-mail existe: enfileira `SIGNUP_EXISTING_ACCOUNT` em texto simples, chave `signup-existing/<uuid aleatório>`; o hash é descartado.
6. Não existe: numa transação, upsert da pendência ativa (nome, hash, `code_version + 1`, `attempts = 0`, validade nova), HMAC do código novo e `SIGNUP_CODE` cifrado (`sensitive_ref signup:<id>:<versão>`, chave `signup-code/<id>/<versão>`).
7. Sempre 202 `{ status: 'CODE_SENT', resendAfterSeconds: 60 }`.

- [ ] **Step 1: Escrever o teste que falha**

Em `backend/tests/request-throttle.test.ts`, no teste "números da Spec", renomeie para `números da Spec E2.1, E2.3, E2.4, E2.5, E3.3, E4.3-E4.4 e E5.2-E5.5` e acrescente ao objeto esperado de `RATE_LIMITS`, depois de `resetConfirmIp`:

```ts
      signupSendEmailInterval: { label: 'signup-send:email-interval', maximum: 1, windowSeconds: 60 },
      signupSendEmailHour: { label: 'signup-send:email', maximum: 5, windowSeconds: 3600 },
      signupVerifyIp: { label: 'signup-verify:ip', maximum: 30, windowSeconds: 900 },
```

Em `backend/tests/auth-schemas.test.ts`, troque `import { loginSchema } from '../src/auth/auth.schemas.js';` por `import { loginSchema, registerSchema, signupResendSchema, signupVerifySchema } from '../src/auth/auth.schemas.js';` e acrescente ao final:

```ts
describe('schemas de cadastro (Spec Endurecimento E5.3-E5.5)', () => {
  const password = 'x'.repeat(12);
  it('cadastro: sem `client`, nome aparado, senha de 12 a 128 caracteres', () => {
    expect(parseInput(registerSchema, { name: ' Pessoa ', email: 'P@Example.test', password })).toEqual({ name: 'Pessoa', email: 'p@example.test', password });
    expect(() => parseInput(registerSchema, { name: 'Pessoa', email: 'p@example.test', password, client: 'web' })).toThrow(BadRequestException);
    expect(() => parseInput(registerSchema, { name: 'Pessoa', email: 'p@example.test', password: 'x'.repeat(11) })).toThrow(BadRequestException);
    expect(() => parseInput(registerSchema, { name: 'Pessoa', email: 'p@example.test', password: 'x'.repeat(129) })).toThrow(BadRequestException);
    expect(() => parseInput(registerSchema, { name: '   ', email: 'p@example.test', password })).toThrow(BadRequestException);
  });
  it('confirmação: código de exatamente 6 dígitos e `client` obrigatório', () => {
    expect(parseInput(signupVerifySchema, { email: 'P@Example.test', code: '012345', client: 'web' })).toEqual({ email: 'p@example.test', code: '012345', client: 'web' });
    for (const code of ['12345', '1234567', '12345a', ' 123456']) {
      expect(() => parseInput(signupVerifySchema, { email: 'p@example.test', code, client: 'web' })).toThrow(BadRequestException);
    }
    expect(() => parseInput(signupVerifySchema, { email: 'p@example.test', code: '123456' })).toThrow(BadRequestException);
  });
  it('reenvio: só o e-mail', () => {
    expect(parseInput(signupResendSchema, { email: 'P@Example.test' })).toEqual({ email: 'p@example.test' });
    expect(() => parseInput(signupResendSchema, { email: 'p@example.test', name: 'Pessoa' })).toThrow(BadRequestException);
  });
});
```

Crie `backend/tests/signup.test.ts`. O cabeçalho já traz os imports e helpers usados nas tarefas E5.T5 a E5.T7, que acrescentam blocos `describe` ao final deste arquivo:

```ts
import 'reflect-metadata';
import cookie from '@fastify/cookie';
import { randomUUID } from 'node:crypto';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { AccountAccessModule } from '../src/account-access/account-access.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import { RATE_LIMITS } from '../src/common/rate-limits.js';
import { RequestThrottleService } from '../src/common/request-throttle.service.js';
import { DatabaseService } from '../src/database/database.module.js';
import { EmailPayloadService } from '../src/emails/email-payload.service.js';
import { EmailsService } from '../src/emails/emails.service.js';
import { AccountTokensCleanupWorkerService } from '../src/jobs/account-tokens-cleanup-worker.service.js';
import { createHttpApp, createTestDatabase } from './helpers/crm-test-env.js';
import { AUTH_TEST_SECRET, loginRequest, nextIp, seedUserWithPassword, stubAccountEmailEnv } from './helpers/auth-test-kit.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let app: NestFastifyApplication;
let auth: AuthService;
let throttle: RequestThrottleService;

beforeAll(async () => {
  vi.stubEnv('JWT_SECRET', AUTH_TEST_SECRET);
  stubAccountEmailEnv();
  env = await createTestDatabase('signup');
  await env.migrate();
  app = await createHttpApp(env.db, AccountAccessModule, async (instance) => { await instance.register(cookie); });
  auth = app.get(AuthService);
  throttle = app.get(RequestThrottleService);
}, 90_000);
afterAll(async () => { await app?.close(); await env?.drop(); vi.unstubAllEnvs(); });
afterEach(() => { vi.restoreAllMocks(); });

const PASSWORD = 'senha-do-cadastro-123';
const CODE_SENT = { status: 'CODE_SENT', resendAfterSeconds: 60 };
const INVALID_CODE = { code: 'SIGNUP_CODE_INVALID', message: 'Código inválido ou expirado. Confira o código ou peça um novo.' };
const RATE_LIMITED = { statusCode: 429, code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' };

const post = (url: string, payload: object, ip = nextIp()) => app.inject({
  method: 'POST', url, headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, payload,
});
const register = (email: string, ip?: string) => post('/auth/register', { name: 'Pessoa nova', email, password: PASSWORD }, ip);
const resend = (email: string, ip?: string) => post('/auth/register/resend', { email }, ip);
const verify = (email: string, code: string, client: 'web' | 'mobile' = 'mobile', ip?: string) => post('/auth/register/verify', { email, code, client }, ip);
const newEmail = () => `cadastro-${randomUUID()}@example.test`;
const wrongCode = (code: string) => (code === '000000' ? '111111' : '000000');
const usersWith = (email: string) => env.db.select().from(s.users).where(eq(s.users.email, email));
const pendingOf = (email: string) => env.db.select().from(s.signupRequests).where(eq(s.signupRequests.emailNormalized, email));
const emailsTo = (to: string, purpose: string) => env.db.select().from(s.emailMessages)
  .where(and(isNull(s.emailMessages.companyId), eq(s.emailMessages.toAddress, to), eq(s.emailMessages.purpose, purpose)));
/** Libera o intervalo de 60 s do e-mail. O intervalo em si é conferido no teste de limites por e-mail (E5.T5). */
const releaseInterval = (email: string) => throttle.reset(RATE_LIMITS.signupSendEmailInterval, email);

/** Decifra o SIGNUP_CODE do e-mail (o da versão pedida ou o mais recente) e extrai o código. */
async function codeSent(email: string, version?: number) {
  const versionOf = (row: typeof s.emailMessages.$inferSelect) => Number(row.sensitiveRef!.split(':')[2]);
  const rows = (await emailsTo(email, 'SIGNUP_CODE')).sort((a, b) => versionOf(b) - versionOf(a));
  const row = version === undefined ? rows[0] : rows.find((candidate) => versionOf(candidate) === version)!;
  const content = new EmailPayloadService().decrypt(row.encryptedPayload!, row.encryptionKeyId!, row.sensitiveRef!);
  return { row, content, code: /Use o código (\d{6})/.exec(content.text)?.[1] ?? '' };
}

describe('POST /auth/register (Spec Endurecimento E5.3)', () => {
  it('202 idêntico para e-mail novo e existente; scrypt nos dois ramos; o e-mail certo em cada ramo; nenhum usuário criado', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const existing = await seedUserWithPassword(env.db, auth);
    const fresh = newEmail();
    const hash = vi.spyOn(auth, 'hashPassword');
    const responses = [await register(fresh), await register(existing.email)];
    for (const response of responses) {
      expect(response.statusCode).toBe(202);
      expect(response.json()).toEqual(CODE_SENT);
      expect(response.headers['content-type']).toBe(responses[0].headers['content-type']);
    }
    expect(hash).toHaveBeenCalledTimes(2);
    expect(await usersWith(fresh)).toHaveLength(0);

    const [pending] = await pendingOf(fresh);
    expect(pending).toMatchObject({ name: 'Pessoa nova', codeVersion: 1, attempts: 0, consumedAt: null });
    expect(pending.passwordHash).toMatch(/^scrypt:/);
    const { row, content, code } = await codeSent(fresh);
    expect(row).toMatchObject({
      requestKey: `signup-code/${pending.id}/1`, sensitiveRef: `signup:${pending.id}:1`, textBody: null, htmlBody: null, subject: 'Código de verificação do GestãoNF',
    });
    expect(code).toMatch(/^\d{6}$/);
    expect(content.text).toContain(`Use o código ${code} para confirmar seu e-mail e criar sua conta no GestãoNF. Ele vale por 15 minutos. Se você não pediu este cadastro, ignore este e-mail.`);

    const notices = await emailsTo(existing.email, 'SIGNUP_EXISTING_ACCOUNT');
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ subject: 'Você já tem uma conta no GestãoNF', sensitiveRef: null, encryptedPayload: null });
    expect(notices[0].requestKey).toMatch(/^signup-existing\/[0-9a-f-]{36}$/);
    expect(notices[0].textBody).toContain('Recebemos um pedido de cadastro com este e-mail, mas ele já tem uma conta. Para acessar, entre com sua senha ou use "Esqueci minha senha" na tela de login: http://localhost:3001. Se não foi você, ignore este e-mail.');
    expect(await emailsTo(existing.email, 'SIGNUP_CODE')).toHaveLength(0);
    expect(await pendingOf(existing.email)).toHaveLength(0);

    expect(log).toHaveBeenCalledWith({ event: 'signup_code_sent', signupId: pending.id });
    expect(log).toHaveBeenCalledWith({ event: 'signup_existing_notified' });
    const logged = JSON.stringify(log.mock.calls);
    for (const secret of [code, PASSWORD, fresh, existing.email]) expect(logged).not.toContain(secret);
  });

  it('cadastrar de novo o mesmo e-mail atualiza nome e senha da pendência e gera código novo', async () => {
    const email = newEmail();
    expect((await register(email)).statusCode).toBe(202);
    const [first] = await pendingOf(email);
    await releaseInterval(email);
    const again = await post('/auth/register', { name: 'Outro nome', email, password: 'outra-senha-segura-9' });
    expect(again.statusCode).toBe(202);
    const rows = await pendingOf(email);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: first.id, name: 'Outro nome', codeVersion: 2, attempts: 0 });
    expect(rows[0].passwordHash).not.toBe(first.passwordHash);
    expect(rows[0].codeHash).not.toBe(first.codeHash);
    expect((await codeSent(email, 2)).row.sensitiveRef).toBe(`signup:${first.id}:2`);
  });

  it('IP: 10 cadastros por hora; o 11º dá 429 antes do scrypt', async () => {
    const ip = nextIp();
    for (let i = 0; i < 10; i += 1) expect((await register(newEmail(), ip)).statusCode).toBe(202);
    const hash = vi.spyOn(auth, 'hashPassword');
    const blocked = await register(newEmail(), ip);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual(RATE_LIMITED);
    expect(hash).not.toHaveBeenCalled();
  }, 60_000);

  it('e-mail indisponível: 503 igual nos dois ramos, antes do scrypt e sem pendência', async () => {
    vi.spyOn(EmailsService.prototype, 'assertAccountEmailAvailable').mockRejectedValue(new ServiceUnavailableException({
      code: 'EMAIL_TEMPORARILY_UNAVAILABLE', message: 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.',
    }));
    const existing = await seedUserWithPassword(env.db, auth);
    const fresh = newEmail();
    const hash = vi.spyOn(auth, 'hashPassword');
    const responses = [await register(fresh), await register(existing.email)];
    for (const response of responses) {
      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual(responses[0].json());
    }
    expect(hash).not.toHaveBeenCalled();
    expect(await pendingOf(fresh)).toHaveLength(0);
  });

  it('entrada: `client` não é mais aceito; nome vazio, e-mail inválido e senha curta dão 400 no campo', async () => {
    expect((await post('/auth/register', { name: 'Pessoa', email: newEmail(), password: PASSWORD, client: 'web' })).statusCode).toBe(400);
    const invalid = await post('/auth/register', { name: '   ', email: 'x', password: 'curta' });
    expect(invalid.statusCode).toBe(400);
    expect((invalid.json() as { errors: { path: string }[] }).errors.map((issue) => issue.path).sort()).toEqual(['email', 'name', 'password']);
  });
});
```

O `seedUserWithPassword` (E2.T5) já grava `emailVerifiedAt`. O teste de limite por IP substitui o bloco "cadastro" que a E5.T3 tirou de `auth-login-throttle.test.ts`.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/signup.test.ts tests/auth-schemas.test.ts tests/request-throttle.test.ts`
Expected: FAIL. Em `signup.test.ts`, os 5 testes falham porque `/auth/register` responde 404 (a rota saiu na E5.T3). Em `auth-schemas.test.ts`, os 3 testes novos falham (`signupResendSchema` e `signupVerifySchema` não existem; o `registerSchema` atual exige `client`). Em `request-throttle.test.ts`, "números da Spec" falha.

- [ ] **Step 3: Implementação mínima**

Em `backend/src/common/rate-limits.ts`, acrescente a `RATE_LIMITS`, depois de `resetConfirmIp`:

```ts
  /**
   * Spec Endurecimento E5.2-E5.4: envios de código (cadastro e reenvio), por e-mail normalizado.
   * O intervalo também é o `resendAfterSeconds` da resposta. Rótulos diferentes porque a chave é `<rótulo>:<sujeito>`.
   */
  signupSendEmailInterval: rule('signup-send:email-interval', 1, 60),
  signupSendEmailHour: rule('signup-send:email', 5, 3600),
  /** Spec Endurecimento E5.5: confirmações de código, por IP. */
  signupVerifyIp: rule('signup-verify:ip', 30, 900),
```

Substitua `backend/src/auth/auth.schemas.ts` inteiro por:

```ts
import { z } from 'zod';
import { newPasswordSchema } from './password-policy.js';

const client = z.enum(['web', 'mobile']);
const email = z.email().max(254).transform((value) => value.trim().toLowerCase());

/** Spec Endurecimento E5.3: o cadastro não emite tokens (a conta nasce no `verify`), por isso não recebe `client`. */
export const registerSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  email,
  password: newPasswordSchema,
});

/** Spec Endurecimento E5.4. */
export const signupResendSchema = z.strictObject({ email });

/** Spec Endurecimento E5.5. */
export const signupVerifySchema = z.strictObject({ email, code: z.string().regex(/^\d{6}$/), client });

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1).max(128),
  client,
});

export const refreshSchema = z.strictObject({ refreshToken: z.string().optional() });
export type ClientType = z.infer<typeof client>;
export const clientSchema = client;
```

O `loginSchema` passa a usar a constante `email`, com a mesma regra de antes; o teste da E1 ("aceita 128 caracteres e normaliza o e-mail") confere que nada mudou.

Em `backend/src/account-access/account-emails.ts`:
- acrescente `import { SIGNUP_CODE_TTL_MS } from '../common/one-time-code.js';` aos imports;
- ao final do arquivo, acrescente:

```ts
/** Spec Endurecimento E5.8, SIGNUP_CODE. O código não vai no assunto, para não aparecer em notificações. Vai cifrado. */
export function signupCodeEmail(code: string): AccountEmailContent {
  const subject = 'Código de verificação do GestãoNF';
  const minutes = SIGNUP_CODE_TTL_MS / 60_000;
  return { subject, ...renderEmail(BRAND, subject, `Use o código ${code} para confirmar seu e-mail e criar sua conta no GestãoNF. Ele vale por ${minutes} minutos. Se você não pediu este cadastro, ignore este e-mail.`) };
}

/** Spec Endurecimento E5.8, SIGNUP_EXISTING_ACCOUNT. Sem segredo: vai em texto simples. Lança 503 se WEB_ORIGIN for inválido. */
export function signupExistingAccountEmail(): AccountEmailContent {
  const subject = 'Você já tem uma conta no GestãoNF';
  const origin = requireWebOrigin().origin;
  return { subject, ...renderEmail(BRAND, subject, `Recebemos um pedido de cadastro com este e-mail, mas ele já tem uma conta. Para acessar, entre com sua senha ou use "Esqueci minha senha" na tela de login: ${origin}. Se não foi você, ignore este e-mail.`) };
}
```

Crie `backend/src/account-access/signup.service.ts`. Alguns imports só passam a ser usados no reenvio (E5.T5) e na confirmação (E5.T6), que acrescentam métodos a esta classe:

```ts
import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { signupRequests, userCredentials, users } from '@gestaonf/database/schema';
import { and, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../database/database.module.js';
import { RequestThrottleService } from '../common/request-throttle.service.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { generateSignupCode, hashSignupCode, SIGNUP_CODE_MAX_ATTEMPTS, SIGNUP_CODE_TTL_MS, signupCodeMatches } from '../common/one-time-code.js';
import { AuthService } from '../auth/auth.service.js';
import { EmailsService, type EmailTransaction } from '../emails/emails.service.js';
import { signupCodeEmail, signupExistingAccountEmail } from './account-emails.js';

/** Resposta única do cadastro e do reenvio (Spec E5.3 e E5.4). O intervalo de reenvio é o da regra de limite. */
export const SIGNUP_CODE_SENT = { status: 'CODE_SENT', resendAfterSeconds: RATE_LIMITS.signupSendEmailInterval.windowSeconds } as const;

/** `code_hash` provisório entre o upsert e o HMAC, que depende do id e da versão. Nunca é visível fora da transação. */
const UNSET_CODE_HASH = '0'.repeat(64);

@Injectable()
export class SignupService {
  private readonly logger = new Logger(SignupService.name);

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(EmailsService) private readonly emails: EmailsService,
    @Inject(RequestThrottleService) private readonly throttle: RequestThrottleService,
  ) {}

  /**
   * Spec Endurecimento E5.3. Quem chama responde 202 nos dois ramos; o limite por IP já foi aplicado no controller.
   * Tudo o que pode falhar (limites, 503) acontece antes do ramo, para valer igual para e-mail novo e existente.
   */
  async register(input: { name: string; email: string; password: string }): Promise<void> {
    await this.consumeSendLimits(input.email);
    await this.emails.assertAccountEmailAvailable();
    // Montado antes do ramo: um WEB_ORIGIN inválido dá o mesmo 503 para e-mail novo e existente.
    const existingNotice = signupExistingAccountEmail();
    // O scrypt roda nos dois ramos; para conta existente, o hash é descartado.
    const passwordHash = await this.auth.hashPassword(input.password);
    const [existing] = await this.database.db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
    if (existing) {
      await this.database.db.transaction((tx) => this.emails.enqueueAccountEmailInTx(tx, {
        purpose: 'SIGNUP_EXISTING_ACCOUNT', to: input.email, key: `signup-existing/${randomUUID()}`, ...existingNotice,
      }));
      this.logger.log({ event: 'signup_existing_notified' });
      return;
    }
    const signupId = await this.database.db.transaction(async (tx) => {
      const [pending] = await tx.insert(signupRequests)
        .values({ emailNormalized: input.email, name: input.name, passwordHash, codeHash: UNSET_CODE_HASH, expiresAt: new Date(Date.now() + SIGNUP_CODE_TTL_MS) })
        .onConflictDoUpdate({
          target: signupRequests.emailNormalized,
          targetWhere: sql`${signupRequests.consumedAt} IS NULL`,
          set: {
            name: sql`excluded.name`, passwordHash: sql`excluded.password_hash`, codeVersion: sql`${signupRequests.codeVersion} + 1`,
            attempts: 0, expiresAt: sql`excluded.expires_at`, updatedAt: new Date(),
          },
        })
        .returning({ id: signupRequests.id, codeVersion: signupRequests.codeVersion });
      await this.sendNewCode(tx, pending, input.email);
      return pending.id;
    });
    this.logger.log({ event: 'signup_code_sent', signupId });
  }

  /** Spec Endurecimento E5.2: 1 envio por 60 s e 5 por hora, por e-mail; cadastro e reenvio somam. */
  private async consumeSendLimits(email: string) {
    await this.throttle.consume(RATE_LIMITS.signupSendEmailInterval, email);
    await this.throttle.consume(RATE_LIMITS.signupSendEmailHour, email);
  }

  /** Grava o HMAC do código novo e enfileira o SIGNUP_CODE cifrado, na transação que criou a versão. */
  private async sendNewCode(tx: EmailTransaction, pending: { id: string; codeVersion: number }, email: string) {
    const code = generateSignupCode();
    await tx.update(signupRequests).set({ codeHash: hashSignupCode(pending.id, pending.codeVersion, code) }).where(eq(signupRequests.id, pending.id));
    await this.emails.enqueueAccountEmailInTx(tx, {
      purpose: 'SIGNUP_CODE', to: email, key: `signup-code/${pending.id}/${pending.codeVersion}`, sensitiveRef: `signup:${pending.id}:${pending.codeVersion}`,
      devSecret: code, ...signupCodeEmail(code),
    });
  }
}
```

O `ON CONFLICT (email_normalized) WHERE consumed_at IS NULL` infere o índice parcial `signup_requests_active_email_uq`. Isso foi conferido num protótipo descartável contra o Postgres local (tabela temporária, transação desfeita): o primeiro cadastro insere com versão 1; o seguinte, com a pendência ativa, sobe a versão e zera as tentativas; depois de consumida, um cadastro novo cria outra linha com versão 1.

Em `backend/src/account-access/account-access.controller.ts` (versão da E4: troca de senha, sessões, pedido e confirmação de redefinição):
- troque o import `import { changePasswordSchema, passwordResetConfirmSchema, passwordResetRequestSchema, revokeOthersSchema } from './account-access.schemas.js';` por estas três linhas (os schemas de reenvio e confirmação são usados na E5.T5 e na E5.T6):

```ts
import { registerSchema, signupResendSchema, signupVerifySchema } from '../auth/auth.schemas.js';
import { changePasswordSchema, passwordResetConfirmSchema, passwordResetRequestSchema, revokeOthersSchema } from './account-access.schemas.js';
import { SIGNUP_CODE_SENT, SignupService } from './signup.service.js';
```

- no construtor, depois de `@Inject(PasswordResetService) private readonly resets: PasswordResetService,`, acrescente `@Inject(SignupService) private readonly signups: SignupService,`;
- no comentário da classe, troque `redefinição (e, na E5, cadastro) são públicas` por `redefinição e cadastro são públicas`;
- depois do método `confirmPasswordReset`, acrescente:

```ts
  @Post('register')
  @HttpCode(202)
  @ApiOperation({ summary: 'Inicia o cadastro e envia o código de verificação; a resposta é a mesma exista ou não a conta' })
  @ApiBody({ schema: z.toJSONSchema(registerSchema, { io: 'input' }) as Record<string, unknown> })
  async register(@Req() request: RequestContext, @Body() body: unknown) {
    // Spec Endurecimento E5.3: limite por IP antes da validação e do scrypt.
    await this.throttle.consume(RATE_LIMITS.registerIp, request.ip);
    const input = parseInput(registerSchema, body);
    await this.signups.register(input);
    return SIGNUP_CODE_SENT;
  }
```

Substitua `backend/src/account-access/account-access.module.ts` inteiro por:

```ts
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { ThrottleModule } from '../common/throttle.module.js';
import { AccountAccessController } from './account-access.controller.js';
import { PasswordChangeService } from './password-change.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { SignupService } from './signup.service.js';

/** Spec Endurecimento D14: fluxos de conta que enviam e-mail. Fica fora do AuthModule porque o EmailsModule importa o AuthModule. */
@Module({
  imports: [AuthModule, EmailsModule, ThrottleModule],
  controllers: [AccountAccessController],
  providers: [PasswordChangeService, PasswordResetService, SignupService],
})
export class AccountAccessModule {}
```

**Condicional (X2):** se `backend/tests/password-policy.test.ts` existir (a X2 opcional já foi executada), no teste "o 400 traz PASSWORD_TOO_COMMON no campo da senha…", troque `parseInput(registerSchema, { name: 'Pessoa', email: 'pessoa@example.test', password: COMMON, client: 'web' })` por `parseInput(registerSchema, { name: 'Pessoa', email: 'pessoa@example.test', password: COMMON })`. Sem isso, o `strictObject` acrescenta a issue de chave desconhecida e o `toEqual` falha. Se o arquivo não existir, nada a fazer.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/signup.test.ts tests/auth-schemas.test.ts tests/request-throttle.test.ts tests/password-reset.test.ts tests/account-access.test.ts`
Expected: PASS (5 testes em `signup.test.ts`). Se a X2 já tiver sido executada, inclua `tests/password-policy.test.ts` no comando.

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E5.T5: `POST /auth/register/resend`

**Files:**
- Modify: `backend/src/account-access/signup.service.ts` (método `resend`)
- Modify: `backend/src/account-access/account-access.controller.ts` (rota `register/resend`)
- Test: `backend/tests/signup.test.ts` (acrescentar)

Fluxo (Spec E5.4): limite `register:ip` no controller, antes da validação; no serviço, os mesmos limites por e-mail do cadastro e o 503; com pendência ativa, numa transação, `code_version + 1`, `attempts = 0`, validade nova, HMAC do código novo e `SIGNUP_CODE`; sem pendência (inclusive e-mail já cadastrado), nada. Sempre 202 `{ status: 'CODE_SENT', resendAfterSeconds: 60 }`.

- [ ] **Step 1: Escrever o teste que falha**

Ao final de `backend/tests/signup.test.ts`, acrescente:

```ts
describe('POST /auth/register/resend (Spec Endurecimento E5.4)', () => {
  it('com pendência: código novo, versão nova e tentativas zeradas', async () => {
    const email = newEmail();
    await register(email);
    const [first] = await pendingOf(email);
    await env.db.update(s.signupRequests).set({ attempts: 3 }).where(eq(s.signupRequests.id, first.id));
    await releaseInterval(email);
    const response = await resend(email);
    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual(CODE_SENT);
    const [pending] = await pendingOf(email);
    expect(pending).toMatchObject({ id: first.id, codeVersion: 2, attempts: 0, name: 'Pessoa nova', passwordHash: first.passwordHash });
    expect(pending.expiresAt.getTime()).toBeGreaterThanOrEqual(first.expiresAt.getTime());
    expect((await codeSent(email, 2)).row).toMatchObject({ requestKey: `signup-code/${first.id}/2`, sensitiveRef: `signup:${first.id}:2` });
  });

  it('sem pendência (e-mail desconhecido ou já cadastrado): 202 igual, sem e-mail e sem pendência', async () => {
    const existing = await seedUserWithPassword(env.db, auth);
    const unknown = newEmail();
    for (const email of [unknown, existing.email]) {
      const response = await resend(email);
      expect(response.statusCode).toBe(202);
      expect(response.json()).toEqual(CODE_SENT);
      expect(await emailsTo(email, 'SIGNUP_CODE')).toHaveLength(0);
      expect(await emailsTo(email, 'SIGNUP_EXISTING_ACCOUNT')).toHaveLength(0);
      expect(await pendingOf(email)).toHaveLength(0);
    }
  });

  it('por e-mail: intervalo de 60 s e no máximo 5 envios por hora, somando cadastro e reenvio', async () => {
    const email = newEmail();
    expect((await register(email)).statusCode).toBe(202);
    const hash = vi.spyOn(auth, 'hashPassword');
    expect((await register(email)).statusCode).toBe(429);
    expect((await resend(email)).statusCode).toBe(429);
    expect(hash).not.toHaveBeenCalled();
    for (let i = 0; i < 4; i += 1) {
      await releaseInterval(email);
      expect((await resend(email)).statusCode).toBe(202);
    }
    await releaseInterval(email);
    const blocked = await resend(email);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual(RATE_LIMITED);
    expect((await pendingOf(email))[0].codeVersion).toBe(5);
  });
});
```

Contagem do último teste: o cadastro é o 1º envio da hora; as duas tentativas seguintes param no intervalo (a regra por hora nem é consumida, porque o intervalo vem antes); os 4 reenvios completam 5; o 6º envio para na regra por hora, mesmo com o intervalo liberado.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/signup.test.ts -t "resend"`
Expected: FAIL nos 3 testes: `/auth/register/resend` responde 404.

- [ ] **Step 3: Implementação mínima**

Em `backend/src/account-access/signup.service.ts`, depois do método `register`, acrescente:

```ts
  /** Spec Endurecimento E5.4. Quem chama responde 202 sempre; sem pendência ativa (inclusive conta existente), nada acontece. */
  async resend(email: string): Promise<void> {
    await this.consumeSendLimits(email);
    await this.emails.assertAccountEmailAvailable();
    const signupId = await this.database.db.transaction(async (tx) => {
      const [pending] = await tx.update(signupRequests)
        .set({ codeVersion: sql`${signupRequests.codeVersion} + 1`, attempts: 0, expiresAt: new Date(Date.now() + SIGNUP_CODE_TTL_MS), updatedAt: new Date() })
        .where(and(eq(signupRequests.emailNormalized, email), isNull(signupRequests.consumedAt)))
        .returning({ id: signupRequests.id, codeVersion: signupRequests.codeVersion });
      if (!pending) return null;
      await this.sendNewCode(tx, pending, email);
      return pending.id;
    });
    if (signupId) this.logger.log({ event: 'signup_code_sent', signupId });
  }
```

Em `backend/src/account-access/account-access.controller.ts`, depois do método `register`, acrescente:

```ts
  @Post('register/resend')
  @HttpCode(202)
  @ApiOperation({ summary: 'Reenvia o código de verificação do cadastro; a resposta é sempre a mesma' })
  @ApiBody({ schema: z.toJSONSchema(signupResendSchema, { io: 'input' }) as Record<string, unknown> })
  async resendSignupCode(@Req() request: RequestContext, @Body() body: unknown) {
    // Spec Endurecimento E5.4: o reenvio soma no limite por IP do cadastro.
    await this.throttle.consume(RATE_LIMITS.registerIp, request.ip);
    const input = parseInput(signupResendSchema, body);
    await this.signups.resend(input.email);
    return SIGNUP_CODE_SENT;
  }
```

Uma pendência vencida e não consumida ainda é "ativa" para o índice e para o reenvio: o reenvio lhe dá código e validade novos. A limpeza (E5.T7) apaga a que ficar vencida há mais de 1 dia.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/signup.test.ts`
Expected: PASS (8 testes).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E5.T6: `POST /auth/register/verify`: a conta nasce aqui

**Files:**
- Modify: `backend/src/account-access/signup.service.ts` (método `verify`)
- Modify: `backend/src/account-access/account-access.controller.ts` (rota `register/verify`)
- Test: `backend/tests/signup.test.ts` (acrescentar)

Fluxo (Spec E5.5):
1. Controller: limite `signup-verify:ip` (30 por 15 min) antes da validação.
2. Tentativa gravada **antes** da comparação, num comando atômico: `UPDATE signup_requests SET attempts = attempts + 1 WHERE email_normalized = $1 AND consumed_at IS NULL AND expires_at > now() AND attempts < 5 RETURNING id, code_hash, code_version`. Sem linha: 400 `SIGNUP_CODE_INVALID`, log `signup_code_rejected { reason: 'no_active' }`.
3. HMAC comparado em tempo constante. Diferente: 400 `SIGNUP_CODE_INVALID`, log `{ reason: 'mismatch' }`.
4. Transação: `SELECT … FOR UPDATE` da pendência (mesmo id, não consumida, mesma versão); consumo (`consumed_at = now()`, `password_hash = NULL`); `INSERT users` com `email_verified_at` e `ON CONFLICT DO NOTHING`; credencial com o hash da pendência; `issueTokens` na mesma transação.
5. Pendência já consumida ou com versão nova (corrida com outro `verify` ou com um reenvio): 400 `SIGNUP_CODE_INVALID`. Conflito no insert de `users` (conta criada por convite no meio do caminho): a transação confirma o consumo e o serviço responde 409 `ACCOUNT_ALREADY_EXISTS`.
6. 201 `{ user }` com cookies (web) ou tokens (mobile); log `signup_completed { userId }`.

- [ ] **Step 1: Escrever o teste que falha**

Ao final de `backend/tests/signup.test.ts`, acrescente:

```ts
describe('POST /auth/register/verify (Spec Endurecimento E5.5)', () => {
  /** Cadastro de um e-mail novo e o código enviado. */
  async function pendingSignup() {
    const email = newEmail();
    expect((await register(email)).statusCode).toBe(202);
    return { email, code: (await codeSent(email)).code };
  }

  it('código certo (mobile): usuário verificado, credencial e sessão; a pendência é consumida e perde o hash', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const { email, code } = await pendingSignup();
    const response = await verify(email, code);
    expect(response.statusCode).toBe(201);
    const body = response.json() as { user: { id: string; name: string; email: string }; accessToken: string; refreshToken: string };
    expect(body.user).toMatchObject({ name: 'Pessoa nova', email });
    expect(body.accessToken).toEqual(expect.any(String));
    expect(body.refreshToken).toEqual(expect.any(String));
    const [user] = await usersWith(email);
    expect(user.id).toBe(body.user.id);
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await env.db.select().from(s.userCredentials).where(eq(s.userCredentials.userId, user.id))).toHaveLength(1);
    expect(await env.db.select().from(s.authSessions).where(eq(s.authSessions.userId, user.id))).toHaveLength(1);
    const [pending] = await pendingOf(email);
    expect(pending.consumedAt).toBeInstanceOf(Date);
    expect(pending.passwordHash).toBeNull();
    expect((await loginRequest(app, nextIp(), email, PASSWORD)).statusCode).toBe(200);
    expect(log).toHaveBeenCalledWith({ event: 'signup_completed', userId: user.id });
    expect(JSON.stringify(log.mock.calls)).not.toContain(code);
  });

  it('cliente web: cookies de sessão, sem tokens no corpo', async () => {
    const { email, code } = await pendingSignup();
    const response = await verify(email, code, 'web');
    expect(response.statusCode).toBe(201);
    expect(response.json()).not.toHaveProperty('accessToken');
    expect(response.json()).not.toHaveProperty('refreshToken');
    expect(response.cookies.map((cookie) => cookie.name).sort()).toEqual(['access_token', 'refresh_token']);
  });

  it('cinco tentativas erradas esgotam o código: a 6ª dá SIGNUP_CODE_INVALID mesmo com o código certo', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const { email, code } = await pendingSignup();
    for (let i = 0; i < 5; i += 1) {
      const wrong = await verify(email, wrongCode(code));
      expect(wrong.statusCode).toBe(400);
      expect(wrong.json()).toEqual(INVALID_CODE);
    }
    const last = await verify(email, code);
    expect(last.statusCode).toBe(400);
    expect(last.json()).toEqual(INVALID_CODE);
    expect(await usersWith(email)).toHaveLength(0);
    expect((await pendingOf(email))[0].attempts).toBe(5);
    expect(log.mock.calls.filter(([entry]) => JSON.stringify(entry) === JSON.stringify({ event: 'signup_code_rejected', reason: 'mismatch' }))).toHaveLength(5);
    expect(log).toHaveBeenCalledWith({ event: 'signup_code_rejected', reason: 'no_active' });
  });

  it('código vencido, e-mail sem pendência e código fora do formato', async () => {
    const { email, code } = await pendingSignup();
    await env.db.update(s.signupRequests).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(s.signupRequests.emailNormalized, email));
    expect((await verify(email, code)).json()).toEqual(INVALID_CODE);
    expect((await verify(newEmail(), '123456')).json()).toEqual(INVALID_CODE);
    const malformed = await verify(email, '12a456');
    expect(malformed.statusCode).toBe(400);
    expect((malformed.json() as { errors: { path: string }[] }).errors.map((issue) => issue.path)).toEqual(['code']);
  });

  it('o reenvio invalida o código anterior', async () => {
    const { email, code: first } = await pendingSignup();
    await releaseInterval(email);
    expect((await resend(email)).statusCode).toBe(202);
    const { code: second } = await codeSent(email, 2);
    // Os dois códigos são sorteados de forma independente: coincidem com chance de 1 em 1 milhão.
    expect((await verify(email, first)).json()).toEqual(INVALID_CODE);
    expect((await verify(email, second)).statusCode).toBe(201);
  });

  it('dois verify simultâneos com o código certo: um 201 e um 400', async () => {
    const { email, code } = await pendingSignup();
    const results = await Promise.all([verify(email, code), verify(email, code)]);
    expect(results.map((result) => result.statusCode).sort()).toEqual([201, 400]);
    expect(results.find((result) => result.statusCode === 400)!.json()).toEqual(INVALID_CODE);
    expect(await usersWith(email)).toHaveLength(1);
  });

  it('conta criada por convite no meio do caminho: 409 ACCOUNT_ALREADY_EXISTS e a pendência é consumida', async () => {
    const { email, code } = await pendingSignup();
    const [invited] = await env.db.insert(s.users).values({ name: 'Convidada', email, emailVerifiedAt: new Date() }).returning();
    const response = await verify(email, code);
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ code: 'ACCOUNT_ALREADY_EXISTS', message: 'Este e-mail já tem uma conta. Entre ou recupere sua senha.' });
    expect(await usersWith(email)).toHaveLength(1);
    expect(await env.db.select().from(s.userCredentials).where(eq(s.userCredentials.userId, invited.id))).toHaveLength(0);
    const [pending] = await pendingOf(email);
    expect(pending.consumedAt).toBeInstanceOf(Date);
    expect(pending.passwordHash).toBeNull();
  });

  it('IP: 30 confirmações em 15 min; a 31ª dá 429', async () => {
    const ip = nextIp();
    const email = newEmail();
    for (let i = 0; i < 30; i += 1) expect((await verify(email, '123456', 'mobile', ip)).statusCode).toBe(400);
    const blocked = await verify(email, '123456', 'mobile', ip);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual(RATE_LIMITED);
  }, 60_000);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/signup.test.ts -t "verify"`
Expected: FAIL nos 8 testes: `/auth/register/verify` responde 404.

- [ ] **Step 3: Implementação mínima**

Em `backend/src/account-access/signup.service.ts`:
- logo depois da constante `UNSET_CODE_HASH`, acrescente:

```ts
const invalidCode = () => new BadRequestException({ code: 'SIGNUP_CODE_INVALID', message: 'Código inválido ou expirado. Confira o código ou peça um novo.' });
```

- depois do método `resend`, acrescente:

```ts
  /**
   * Spec Endurecimento E5.5. O limite por IP já foi aplicado no controller.
   * Erro único (400) para código errado, vencido, esgotado ou inexistente; o 409 só depois de provada a posse do e-mail.
   */
  async verify(input: { email: string; code: string }) {
    // A tentativa é gravada antes da comparação, num comando atômico: 5 por código, nunca mais.
    const [attempt] = await this.database.db.update(signupRequests)
      .set({ attempts: sql`${signupRequests.attempts} + 1`, updatedAt: new Date() })
      .where(and(
        eq(signupRequests.emailNormalized, input.email), isNull(signupRequests.consumedAt),
        gt(signupRequests.expiresAt, sql`now()`), lt(signupRequests.attempts, SIGNUP_CODE_MAX_ATTEMPTS),
      ))
      .returning({ id: signupRequests.id, codeHash: signupRequests.codeHash, codeVersion: signupRequests.codeVersion });
    if (!attempt) {
      this.logger.log({ event: 'signup_code_rejected', reason: 'no_active' });
      throw invalidCode();
    }
    if (!signupCodeMatches(attempt.codeHash, attempt.id, attempt.codeVersion, input.code)) {
      this.logger.log({ event: 'signup_code_rejected', reason: 'mismatch' });
      throw invalidCode();
    }
    const outcome = await this.database.db.transaction(async (tx) => {
      // Trava e confere a versão: outro verify (já consumiu) ou um reenvio (versão nova) entre a comparação e aqui invalidam este código.
      const [pending] = await tx.select({ email: signupRequests.emailNormalized, name: signupRequests.name, passwordHash: signupRequests.passwordHash })
        .from(signupRequests)
        .where(and(eq(signupRequests.id, attempt.id), isNull(signupRequests.consumedAt), eq(signupRequests.codeVersion, attempt.codeVersion)))
        .for('update');
      if (!pending?.passwordHash) return { kind: 'stale' as const };
      await tx.update(signupRequests).set({ consumedAt: new Date(), passwordHash: null, updatedAt: new Date() }).where(eq(signupRequests.id, attempt.id));
      const [user] = await tx.insert(users).values({ name: pending.name, email: pending.email, emailVerifiedAt: new Date() }).onConflictDoNothing().returning();
      // Conta criada (por convite) depois do cadastro: o consumo fica confirmado, para o hash da senha não continuar guardado.
      if (!user) return { kind: 'exists' as const };
      await tx.insert(userCredentials).values({ userId: user.id, passwordHash: pending.passwordHash });
      const tokens = await this.auth.issueTokens(user.id, tx);
      return { kind: 'created' as const, user: { id: user.id, name: user.name, email: user.email, avatarId: user.avatarId, profileVersion: user.profileVersion }, tokens };
    });
    if (outcome.kind === 'stale') {
      this.logger.log({ event: 'signup_code_rejected', reason: 'no_active' });
      throw invalidCode();
    }
    if (outcome.kind === 'exists') throw new ConflictException({ code: 'ACCOUNT_ALREADY_EXISTS', message: 'Este e-mail já tem uma conta. Entre ou recupere sua senha.' });
    this.logger.log({ event: 'signup_completed', userId: outcome.user.id });
    return { user: outcome.user, ...outcome.tokens };
  }
```

Em `backend/src/account-access/account-access.controller.ts`, depois do método `resendSignupCode`, acrescente:

```ts
  @Post('register/verify')
  @HttpCode(201)
  @ApiOperation({ summary: 'Confirma o código, cria a conta com o e-mail verificado e inicia a sessão' })
  @ApiBody({ schema: z.toJSONSchema(signupVerifySchema, { io: 'input' }) as Record<string, unknown> })
  async verifySignup(@Req() request: RequestContext, @Body() body: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    // Spec Endurecimento E5.5: limite por IP antes da validação e de qualquer consulta.
    await this.throttle.consume(RATE_LIMITS.signupVerifyIp, request.ip);
    const input = parseInput(signupVerifySchema, body);
    const result = await this.signups.verify(input);
    return authResponse(result, input.client, reply);
  }
```

O login (Spec E5.6) não muda: o NOT NULL da E5.T3 garante que toda conta tem e-mail verificado.

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/signup.test.ts tests/invitation-acceptance-characterization.test.ts`
Expected: PASS (16 testes em `signup.test.ts`; a caracterização do convite continua verde).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E5.T7: Despachante com `signup:` e limpeza das pendências

**Files:**
- Modify: `backend/src/emails/email-dispatch.service.ts` (função `accountSecretUsable` e import de `signupRequests`)
- Modify: `backend/src/jobs/account-tokens-cleanup-worker.service.ts` (`purge()` apaga também `signup_requests`)
- Test: `backend/tests/account-emails.test.ts` (acrescentar) e `backend/tests/signup.test.ts` (acrescentar)

Regras:
- Despachante (Spec E4.1 com E5.2): `SIGNUP_CODE` com `sensitive_ref signup:<id>:<versão>` só sai se a pendência existir, não estiver consumida, tiver a mesma `code_version` e não estiver vencida. Caso contrário, `CANCELED` e payload apagado. Assim, o código de uma versão já substituída por reenvio nunca sai atrasado.
- Limpeza (Spec E4.5 com E5): apaga as pendências consumidas ou vencidas há mais de 1 dia. A mensagem que ainda apontar para uma pendência apagada é cancelada pelo despachante.

- [ ] **Step 1: Escrever o teste que falha**

Ao final de `backend/tests/account-emails.test.ts`, acrescente:

```ts
async function seedSignup(state: Partial<typeof s.signupRequests.$inferInsert> = {}) {
  const [row] = await env.db.insert(s.signupRequests).values({
    emailNormalized: `${randomUUID()}@example.test`, name: 'Pessoa', passwordHash: 'scrypt:teste', codeHash: '0'.repeat(64),
    expiresAt: new Date(Date.now() + 900_000), ...state,
  }).returning();
  return row;
}

async function insertSignupRow(stack: Stack, ref: string) {
  const encrypted = new EmailPayloadService().encrypt({ text: 'Use o código 123456', html: '<p>Use o código 123456</p>' }, ref);
  return insertAccountRow(stack, { purpose: 'SIGNUP_CODE', sensitiveRef: ref, textBody: null, htmlBody: null, ...encrypted });
}

describe('despachante: SIGNUP_CODE (Spec Endurecimento E5.2)', () => {
  it('pendência ativa na mesma versão: envia e apaga o payload', async () => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const pending = await seedSignup();
    const row = await insertSignupRow(stack, `signup:${pending.id}:1`);
    expect(await dispatchOnly(stack, row.id)).toMatchObject({ sendStatus: 'ACCEPTED', encryptedPayload: null, encryptionKeyId: null });
    expect(stack.send.mock.calls[0][0]).toMatchObject({ text: 'Use o código 123456' });
  });

  it.each([
    ['consumida', { consumedAt: new Date(), passwordHash: null }],
    ['vencida', { expiresAt: new Date(Date.now() - 1000) }],
    ['com versão nova (reenvio)', { codeVersion: 2 }],
  ])('pendência %s: CANCELED sem envio e sem payload', async (_label, state) => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const pending = await seedSignup(state);
    const row = await insertSignupRow(stack, `signup:${pending.id}:1`);
    expect(await dispatchOnly(stack, row.id)).toMatchObject({ sendStatus: 'CANCELED', encryptedPayload: null });
    expect(stack.send).not.toHaveBeenCalled();
  });

  it('pendência apagada pela limpeza: CANCELED', async () => {
    const stack = emailStack(env.db, PRODUCTION_EMAIL_ENV);
    const row = await insertSignupRow(stack, `signup:${randomUUID()}:1`);
    expect(await dispatchOnly(stack, row.id)).toMatchObject({ sendStatus: 'CANCELED', encryptedPayload: null });
    expect(stack.send).not.toHaveBeenCalled();
  });
});
```

Ao final de `backend/tests/signup.test.ts`, acrescente:

```ts
describe('limpeza das pendências de cadastro (Spec Endurecimento E4.5 e E5)', () => {
  it('apaga consumidas e vencidas há mais de 1 dia; mantém as recentes e a ativa', async () => {
    const day = 86_400_000;
    const old = new Date(Date.now() - 2 * day);
    const recent = new Date(Date.now() - 60 * 60_000);
    const emails = { consumedOld: newEmail(), expiredOld: newEmail(), consumedRecent: newEmail(), expiredRecent: newEmail(), active: newEmail() };
    const row = (email: string, state: Partial<typeof s.signupRequests.$inferInsert>) => ({
      emailNormalized: email, name: 'Pessoa', passwordHash: 'scrypt:teste', codeHash: '0'.repeat(64), expiresAt: new Date(Date.now() + 900_000), ...state,
    });
    await env.db.insert(s.signupRequests).values([
      row(emails.consumedOld, { consumedAt: old, expiresAt: old, passwordHash: null }),
      row(emails.expiredOld, { expiresAt: old }),
      row(emails.consumedRecent, { consumedAt: recent, passwordHash: null }),
      row(emails.expiredRecent, { expiresAt: recent }),
      row(emails.active, {}),
    ]);

    const purged = await new AccountTokensCleanupWorkerService(app.get(DatabaseService)).purge();
    expect(purged).toBeGreaterThanOrEqual(2);
    const remaining = await env.db.select({ email: s.signupRequests.emailNormalized }).from(s.signupRequests)
      .where(inArray(s.signupRequests.emailNormalized, Object.values(emails)));
    expect(remaining.map((r) => r.email).sort()).toEqual([emails.consumedRecent, emails.expiredRecent, emails.active].sort());
  });
});
```

O `toBeGreaterThanOrEqual(2)` admite linhas antigas de outros testes do mesmo banco; a regra é conferida pelas linhas que sobram entre as cinco deste teste.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `backend/`): `npx vitest run tests/account-emails.test.ts tests/signup.test.ts -t "SIGNUP_CODE|limpeza das pendências"`
Expected: FAIL em 2 testes: "pendência ativa na mesma versão" termina `CANCELED` em vez de `ACCEPTED` (hoje o prefixo `signup:` é desconhecido e cai na falha fechada), e a limpeza não apaga nenhuma pendência. Os casos de cancelamento já passam pela falha fechada; depois da implementação, eles passam pela regra certa.

- [ ] **Step 3: Implementação mínima**

Em `backend/src/emails/email-dispatch.service.ts`:
- no import de `@gestaonf/database/schema`, acrescente `signupRequests` depois de `passwordResetTokens`;
- na função `accountSecretUsable`, logo antes do `return false;` final, acrescente:

```ts
  const signup = /^signup:([0-9a-f-]{36}):(\d+)$/.exec(ref);
  if (signup) {
    const [pending] = await tx.select({ consumedAt: signupRequests.consumedAt, codeVersion: signupRequests.codeVersion, expiresAt: signupRequests.expiresAt })
      .from(signupRequests).where(eq(signupRequests.id, signup[1])).limit(1);
    // Spec Endurecimento E5.2: só o código da versão vigente sai; reenvio, consumo ou vencimento cancelam o anterior.
    return !!pending && !pending.consumedAt && pending.codeVersion === Number(signup[2]) && pending.expiresAt > now;
  }
```

- no comentário da função, troque `Prefixo desconhecido ou linha apagada pela limpeza: não sai (falha fechada).` por `Prefixos conhecidos: password-reset:<id> (E4) e signup:<id>:<versão> (E5). Prefixo desconhecido ou linha apagada pela limpeza: não sai (falha fechada).`

Em `backend/src/jobs/account-tokens-cleanup-worker.service.ts`:
- troque o comentário da classe por `/** Spec Endurecimento E4.5 e E5: apaga tokens de redefinição e pendências de cadastro já sem uso, depois de 1 dia de folga para diagnóstico. */`;
- troque o método `purge()` inteiro por:

```ts
  /** Devolve quantas linhas foram apagadas, somando as duas tabelas. */
  async purge(): Promise<number> {
    const resets = await this.database.db.execute(sql`
      delete from password_reset_tokens
      where consumed_at < now() - interval '1 day'
         or superseded_at < now() - interval '1 day'
         or expires_at < now() - interval '1 day'
      returning id`);
    const signups = await this.database.db.execute(sql`
      delete from signup_requests
      where consumed_at < now() - interval '1 day'
         or expires_at < now() - interval '1 day'
      returning id`);
    return resets.length + signups.length;
  }
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `backend/`): `npx vitest run tests/account-emails.test.ts tests/signup.test.ts tests/password-reset.test.ts tests/email-outbox-characterization.test.ts`
Expected: PASS (5 testes novos em `account-emails.test.ts`; 17 em `signup.test.ts`; a limpeza dos tokens de redefinição e a caracterização da outbox continuam verdes).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run backend:typecheck`. Expected: sem erros.

### E5.T8: Frontend: `RegisterForm`, `SignupCodeForm` e o passo do código

**Files:**
- Modify: `frontend/src/api/client.ts` (tipo `SignupCodeSent`; `register` com retorno novo; `resendSignupCode`; `verifySignup`)
- Create: `frontend/src/features/auth/RegisterForm.tsx` (cadastro extraído de `AuthScreen`)
- Create: `frontend/src/features/auth/SignupCodeForm.tsx` (código de 6 dígitos, reenvio com contagem regressiva)
- Modify: `frontend/src/features/auth/AuthScreen.tsx` (arquivo inteiro: `mode` com `verify` e `pendingSignup`; sem formulário próprio)
- Modify: `frontend/src/features/auth/auth.css` (acrescentar ao final)
- Test: `frontend/e2e/account-security.spec.ts` (acrescentar)

Decisões de interface (Spec E5.9):
- Árvore e donos do estado: `AuthScreen` guarda `mode`, `forgotEmail`, `pendingSignup` (`{ email, resendAfterSeconds }`) e `focusFirstField`. `RegisterForm` é dono do formulário de cadastro e da sua mutação; ao receber 202, chama `onCodeSent(email, resendAfterSeconds)` e é desmontado, levando a senha junto (a senha nunca sobe para o `AuthScreen`). `SignupCodeForm` é dono do formulário do código, das duas mutações (confirmar e reenviar), de `resendAt` e `now` (instantes, em ms) e de `resent`. Derivados, sem estado próprio: `waiting = now < resendAt` e os segundos restantes.
- Contagem regressiva: um `setInterval` de 1 s, criado só enquanto `waiting` é verdadeiro e limpo no cleanup do Effect (sistema externo: o relógio). A cada tique, só o `SignupCodeForm` renderiza de novo, e o custo é a troca de um texto (paint pequeno; nada de layout em cascata nem animação). O instante de liberação vem de `resendAfterSeconds` da resposta.
- Foco: o primeiro campo de cada formulário recebe o foco quando a troca de passo é feita pela pessoa (padrão da E4). No `SignupCodeForm`, o foco vai ao campo do código ao montar, via `setFocus` do react-hook-form, que usa a `ref` registrada do campo, sem `setTimeout`.
- Acessibilidade: elementos nativos (`form`, `label` com `htmlFor`, `input`, `button`); o erro fica fora do `label` e é ligado por `aria-describedby`; a confirmação do reenvio vai num `role="status"` com `aria-live="polite"`, que já existe no DOM antes da mensagem. Os erros do servidor (400 `SIGNUP_CODE_INVALID`, 409, 429) aparecem no campo do código, que recebe o foco. Issues de validação (`errors[].path`) vão ao campo correspondente (`server-issues.ts`, E4).
- Interações repetidas: os botões de envio ficam desabilitados enquanto a requisição está pendente, e uma `ref` de "em andamento" barra o segundo envio de um clique duplo antes de o estado da mutação atualizar (padrão do `ForgotPasswordForm`). "Reenviar código" fica desabilitado durante o intervalo e durante o próprio envio.
- Movimento: não há animação nova; nada a reduzir em `prefers-reduced-motion`.
- Desempenho: tela leve, sem listas. A verificação de long tasks com o build de produção fica na E6 (Spec E5.9).

- [ ] **Step 1: Escrever o teste que falha**

Ao final de `frontend/e2e/account-security.spec.ts`, acrescente:

```ts
type SignupCalls = { register: unknown[]; resend: unknown[]; verify: unknown[] };
const CODE_SENT: Reply = { status: 202, json: { status: 'CODE_SENT', resendAfterSeconds: 60 } };
const SIGNUP_TEXT = 'Se este e-mail puder ser usado para criar uma conta, você receberá um código de 6 dígitos em instantes. Ele vale por 15 minutos.';

/** Sem sessão até o `verify` responder 201; depois, /auth/me devolve o usuário (a conta não tem empresa). */
async function mockSignup(page: Page, options: { verify?: Reply; verifyDelayMs?: number } = {}) {
  const calls: SignupCalls = { register: [], resend: [], verify: [] };
  const errors: string[] = [];
  let signedIn = false;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**:4030/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
    if (request.method() === 'OPTIONS') return reply({});
    if (path === '/auth/me') return signedIn ? reply(user) : reply({ message: 'Sessão inválida ou expirada' }, 401);
    if (path === '/auth/refresh') return reply({ message: 'Sessão inválida ou expirada' }, 401);
    if (path === '/companies') return reply([]);
    if (path === '/auth/register') {
      calls.register.push(request.postDataJSON());
      return reply(CODE_SENT.json, CODE_SENT.status);
    }
    if (path === '/auth/register/resend') {
      calls.resend.push(request.postDataJSON());
      return reply(CODE_SENT.json, CODE_SENT.status);
    }
    if (path === '/auth/register/verify') {
      calls.verify.push(request.postDataJSON());
      if (options.verifyDelayMs) await new Promise((resolve) => setTimeout(resolve, options.verifyDelayMs));
      const answer = options.verify ?? { status: 201, json: { user, expiresIn: 900 } };
      if (answer.status === 201) signedIn = true;
      return reply(answer.json, answer.status);
    }
    return reply({});
  });
  return { calls, errors };
}

/** Preenche e envia o cadastro; para no passo do código. */
async function startSignup(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByLabel('Seu nome').fill('Pessoa nova');
  await page.getByLabel('E-mail').fill('nova@example.test');
  await page.getByLabel('Senha').fill('senha-nova-segura-1');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
}

const CODE_INVALID: Reply = { status: 400, json: { code: 'SIGNUP_CODE_INVALID', message: 'Código inválido ou expirado. Confira o código ou peça um novo.' } };

test('cadastro → código → entra, só pelo teclado', async ({ page }) => {
  const { calls, errors } = await mockSignup(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('heading', { name: 'Criar sua conta' })).toBeVisible();
  await expect(page.getByLabel('Seu nome')).toBeFocused();
  await page.keyboard.type('Pessoa nova');
  await page.keyboard.press('Tab');
  await page.keyboard.type('nova@example.test');
  await page.keyboard.press('Tab');
  await page.keyboard.type('senha-nova-segura-1');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
  await expect(page.getByText(SIGNUP_TEXT)).toBeVisible();
  expect(calls.register).toEqual([{ name: 'Pessoa nova', email: 'nova@example.test', password: 'senha-nova-segura-1' }]);
  await expect(page.getByLabel('Senha')).toHaveCount(0);
  const code = page.getByLabel('Código de verificação');
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(code).toHaveAttribute('inputmode', 'numeric');
  await expect(code).toHaveAttribute('maxlength', '6');
  await page.keyboard.type('123456');
  expect(errors).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/empresa$/);
  expect(calls.verify).toEqual([{ email: 'nova@example.test', code: '123456', client: 'web' }]);
});

test('reenvio: contagem regressiva, anúncio e novo intervalo', async ({ page }) => {
  await page.clock.install();
  const { calls } = await mockSignup(page);
  await startSignup(page);
  const resendButton = page.getByRole('button', { name: /^Reenviar/ });
  await expect(resendButton).toBeDisabled();
  await expect(resendButton).toHaveText(/^Reenviar em [01]:\d{2}$/);
  await page.clock.fastForward(15_000);
  await expect(resendButton).toHaveText(/^Reenviar em 0:4\d$/);
  await page.clock.fastForward(46_000);
  await expect(resendButton).toBeEnabled();
  await expect(resendButton).toHaveText('Reenviar código');
  await resendButton.click();
  await expect(page.getByRole('status').filter({ hasText: 'Enviamos' })).toHaveText('Enviamos um novo código.');
  expect(calls.resend).toEqual([{ email: 'nova@example.test' }]);
  await expect(resendButton).toBeDisabled();
});

test('código errado: a mensagem do servidor fica no campo, com foco', async ({ page }) => {
  await mockSignup(page, { verify: CODE_INVALID });
  await startSignup(page);
  await page.getByLabel('Código de verificação').fill('000000');
  await page.getByRole('button', { name: 'Confirmar e entrar' }).click();
  const field = page.getByLabel('Código de verificação');
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAccessibleDescription('Código inválido ou expirado. Confira o código ou peça um novo.');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('clique duplo em "Confirmar e entrar" gera uma requisição só', async ({ page }) => {
  const { calls } = await mockSignup(page, { verify: CODE_INVALID, verifyDelayMs: 300 });
  await startSignup(page);
  await page.getByLabel('Código de verificação').fill('000000');
  await page.getByRole('button', { name: 'Confirmar e entrar' }).dblclick();
  await expect(page.getByLabel('Código de verificação')).toHaveAttribute('aria-invalid', 'true');
  expect(calls.verify).toHaveLength(1);
});

test('conta já existente (409): mensagem no campo e caminho para o login', async ({ page }) => {
  await mockSignup(page, { verify: { status: 409, json: { code: 'ACCOUNT_ALREADY_EXISTS', message: 'Este e-mail já tem uma conta. Entre ou recupere sua senha.' } } });
  await startSignup(page);
  await page.getByLabel('Código de verificação').fill('123456');
  await page.getByRole('button', { name: 'Confirmar e entrar' }).click();
  await expect(page.getByLabel('Código de verificação')).toHaveAccessibleDescription('Este e-mail já tem uma conta. Entre ou recupere sua senha.');
  await page.getByRole('button', { name: 'Ir para o login' }).click();
  await expect(page.getByRole('heading', { name: 'Bem-vindo de volta' })).toBeVisible();
  await expect(page.getByLabel('E-mail')).toBeFocused();
});

test('"Usar outro e-mail" volta ao cadastro, com foco no nome', async ({ page }) => {
  await mockSignup(page);
  await startSignup(page);
  await page.getByRole('button', { name: 'Usar outro e-mail' }).click();
  await expect(page.getByRole('heading', { name: 'Criar sua conta' })).toBeVisible();
  await expect(page.getByLabel('Seu nome')).toBeFocused();
});
```

O teste do clique duplo usa um atraso de 300 ms na resposta para o segundo clique cair com a primeira requisição ainda pendente.

- [ ] **Step 2: Rodar e ver falhar**

Pré-requisito: `npm run frontend:dev` no ar.
Run (em `frontend/`): `npx playwright test e2e/account-security.spec.ts`
Expected: FAIL nos 6 testes novos: o cadastro atual não mostra o passo "Confirme seu e-mail" (o 202 só invalida `['me']`, que continua 401). Os 11 testes da E3 e da E4 continuam passando.

- [ ] **Step 3: Implementação mínima**

Em `frontend/src/api/client.ts`:
- logo depois da linha `export type User = { … };`, acrescente:

```ts
/** Spec Endurecimento E5.3-E5.4: resposta única do cadastro e do reenvio. */
export type SignupCodeSent = { status: 'CODE_SENT'; resendAfterSeconds: number };
```

- no objeto `api`, troque a linha de `register:` por:

```ts
  /** Spec Endurecimento E5.3: 202 igual para e-mail novo e existente; a conta só nasce no `verifySignup`. */
  register: (name: string, email: string, password: string) => request<SignupCodeSent>('/auth/register', { method: 'POST', body: json({ name, email, password }) }, { retryAuth: false }),
  /** Spec Endurecimento E5.4. */
  resendSignupCode: (email: string) => request<SignupCodeSent>('/auth/register/resend', { method: 'POST', body: json({ email }) }, { retryAuth: false }),
  /** Spec Endurecimento E5.5: cria a conta e inicia a sessão por cookie. */
  verifySignup: (email: string, code: string) => request<{ user: User; expiresIn: number }>('/auth/register/verify', { method: 'POST', body: json({ email, code, client: 'web' }) }, { retryAuth: false }),
```

Crie `frontend/src/features/auth/RegisterForm.tsx`:

```tsx
import { useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../../api/client';
import { applyServerIssues, serverIssuesFor } from './server-issues';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Informe seu nome.'),
  email: z.email('Informe um e-mail válido.'),
  password: z.string().min(12, 'A senha deve ter pelo menos 12 caracteres.').max(128, 'A senha deve ter no máximo 128 caracteres.'),
});
type RegisterValues = z.infer<typeof registerSchema>;
const FIELDS = ['name', 'email', 'password'] as const;

/** Spec Endurecimento E5.9: cadastro. Ao receber o 202, entrega só o e-mail e o intervalo; a senha fica neste formulário, que é desmontado. */
export function RegisterForm({ autoFocus, onCodeSent }: { autoFocus: boolean; onCodeSent: (email: string, resendAfterSeconds: number) => void }) {
  const form = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), defaultValues: { name: '', email: '', password: '' } });
  const { errors } = form.formState;
  const inFlight = useRef(false);
  const mutation = useMutation({
    mutationFn: (values: RegisterValues) => api.register(values.name, values.email, values.password),
    onSuccess: (result, values) => onCodeSent(values.email, result.resendAfterSeconds),
    onError: (error) => { applyServerIssues(error, form.setError, FIELDS); },
  });
  const submit = form.handleSubmit(async (values) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try { await mutation.mutateAsync(values); } catch { /* exibido pelo estado da mutação */ } finally { inFlight.current = false; }
  });
  const generalError = mutation.isError && serverIssuesFor(mutation.error, FIELDS).length === 0 ? mutation.error.message : '';

  return <form onSubmit={(event) => { void submit(event); }} noValidate>
    <div className="field">
      <label htmlFor="register-name">Seu nome</label>
      <input id="register-name" autoComplete="name" placeholder="Nome completo" autoFocus={autoFocus} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'register-name-error' : undefined} {...form.register('name')} />
      {errors.name && <small id="register-name-error" className="field-error">{errors.name.message}</small>}
    </div>
    <div className="field">
      <label htmlFor="register-email">E-mail</label>
      <input id="register-email" type="email" autoComplete="email" placeholder="voce@empresa.com.br" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'register-email-error' : undefined} {...form.register('email')} />
      {errors.email && <small id="register-email-error" className="field-error">{errors.email.message}</small>}
    </div>
    <div className="field">
      <label htmlFor="register-password">Senha</label>
      <input id="register-password" type="password" autoComplete="new-password" placeholder="Mínimo de 12 caracteres" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'register-password-error' : undefined} {...form.register('password')} />
      {errors.password && <small id="register-password-error" className="field-error">{errors.password.message}</small>}
    </div>
    {generalError && <div className="inline-error" role="alert">{generalError}</div>}
    <button className="button button--primary auth-submit" type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Aguarde...' : 'Criar conta'}<ArrowRight size={17} aria-hidden="true" /></button>
  </form>;
}
```

O 429 e o 503 do cadastro chegam sem `errors[]` e aparecem no alerta geral; issues de validação do servidor vão ao campo.

Crie `frontend/src/features/auth/SignupCodeForm.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, ApiError } from '../../api/client';
import { applyServerIssues } from './server-issues';

const codeSchema = z.object({ code: z.string().regex(/^\d{6}$/, 'Informe os 6 dígitos do código.') });
type CodeValues = z.infer<typeof codeSchema>;
const FIELDS = ['code'] as const;

/** "m:ss" do tempo que falta para liberar o reenvio. */
const countdown = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

type Props = { email: string; resendAfterSeconds: number; onUseAnotherEmail: () => void; onGoToLogin: () => void };

/** Spec Endurecimento E5.9: confirma o código de 6 dígitos; em sucesso, a sessão já vem nos cookies. */
export function SignupCodeForm({ email, resendAfterSeconds, onUseAnotherEmail, onGoToLogin }: Props) {
  const queryClient = useQueryClient();
  const form = useForm<CodeValues>({ resolver: zodResolver(codeSchema), defaultValues: { code: '' } });
  const { errors } = form.formState;
  const { setFocus } = form;
  const [resendAt, setResendAt] = useState(() => Date.now() + resendAfterSeconds * 1000);
  const [now, setNow] = useState(() => Date.now());
  const [resent, setResent] = useState(false);
  const inFlight = useRef(false);
  const waiting = now < resendAt;
  const remaining = Math.ceil((resendAt - now) / 1000);

  // Foco no campo do código ao montar, pela ref registrada no react-hook-form.
  useEffect(() => { setFocus('code'); }, [setFocus]);
  // Relógio da contagem regressiva: só existe enquanto o reenvio está bloqueado.
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [waiting]);

  const verify = useMutation({
    mutationFn: (values: CodeValues) => api.verifySignup(email, values.code),
    onSuccess: async () => {
      for (const key of ['companies', 'company', 'customers', 'services', 'sales', 'sale']) queryClient.removeQueries({ queryKey: [key] });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (error) => {
      if (applyServerIssues(error, form.setError, FIELDS)) return;
      form.setError('code', { message: error.message }, { shouldFocus: true });
    },
  });
  const resend = useMutation({
    mutationFn: () => api.resendSignupCode(email),
    onSuccess: (result) => {
      const at = Date.now();
      setNow(at);
      setResendAt(at + result.resendAfterSeconds * 1000);
      setResent(true);
      form.clearErrors('code');
    },
  });

  const submit = form.handleSubmit(async (values) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try { await verify.mutateAsync(values); } catch { /* exibido no campo */ } finally { inFlight.current = false; }
  });
  const accountExists = verify.error instanceof ApiError && verify.error.code === 'ACCOUNT_ALREADY_EXISTS';

  return <>
    <form onSubmit={(event) => { void submit(event); }} noValidate>
      <div className="field">
        <label htmlFor="signup-code">Código de verificação</label>
        <input id="signup-code" className="auth-code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} aria-invalid={Boolean(errors.code)} aria-describedby={errors.code ? 'signup-code-error' : undefined} {...form.register('code')} />
        {errors.code && <small id="signup-code-error" className="field-error">{errors.code.message}</small>}
      </div>
      {accountExists && <div className="auth-forgot"><button type="button" onClick={onGoToLogin}>Ir para o login</button></div>}
      <button className="button button--primary auth-submit" type="submit" disabled={verify.isPending}>{verify.isPending ? 'Aguarde...' : 'Confirmar e entrar'}<ArrowRight size={17} aria-hidden="true" /></button>
    </form>
    <div className="auth-code-actions">
      <button type="button" className="auth-back" disabled={waiting || resend.isPending} onClick={() => { setResent(false); resend.mutate(); }}>
        {waiting ? `Reenviar em ${countdown(remaining)}` : 'Reenviar código'}
      </button>
      <button type="button" className="auth-back" onClick={onUseAnotherEmail}>Usar outro e-mail</button>
    </div>
    <div role="status" aria-live="polite">{resent && <p className="auth-notice">Enviamos um novo código.</p>}</div>
    {resend.isError && <div className="inline-error" role="alert">{resend.error.message}</div>}
  </>;
}
```

Notas para a implementação:
- `pattern="\d{6}"` é atributo JSX entre aspas: a barra invertida chega literal ao DOM. Com `noValidate`, o navegador não bloqueia o envio; a regra que vale é a do `codeSchema`.
- `Date.now()` aparece só nos inicializadores de `useState`, no tique do intervalo e no `onSuccess` do reenvio, nunca no corpo do render.
- O `ApiError` de rede (status 0) também tem `message`, por isso o `onError` usa `error.message` direto.

Substitua `frontend/src/features/auth/AuthScreen.tsx` inteiro por:

```tsx
import { useState } from 'react';
import { LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react';
import { Brand } from '../../components/Brand';
import heroImage from '../../assets/auth/nero-whatsapp.webp';
import heroImageSmall from '../../assets/auth/nero-whatsapp-960.webp';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { LoginForm } from './LoginForm';
import { RegisterForm } from './RegisterForm';
import { SignupCodeForm } from './SignupCodeForm';
import './auth.css';

type Mode = 'login' | 'register' | 'verify' | 'forgot';
/** Cadastro à espera do código: só o e-mail e o intervalo de reenvio. A senha não sai do RegisterForm. */
type PendingSignup = { email: string; resendAfterSeconds: number };

const HEADINGS: Record<Mode, { title: string; hint: string }> = {
  login: { title: 'Bem-vindo de volta', hint: 'Entre para acessar o sistema.' },
  register: { title: 'Criar sua conta', hint: 'Crie sua conta. Em seguida, cadastre sua empresa para acessar o sistema.' },
  verify: { title: 'Confirme seu e-mail', hint: 'Se este e-mail puder ser usado para criar uma conta, você receberá um código de 6 dígitos em instantes. Ele vale por 15 minutos.' },
  forgot: { title: 'Redefinir senha', hint: 'Informe seu e-mail. Se houver uma conta, enviaremos um link para criar uma nova senha.' },
};

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('login');
  const [forgotEmail, setForgotEmail] = useState('');
  const [pendingSignup, setPendingSignup] = useState<PendingSignup | null>(null);
  // Só depois de uma troca de modo feita pela pessoa: o botão clicado some, e o foco vai ao primeiro campo do formulário novo.
  const [focusFirstField, setFocusFirstField] = useState(false);

  function changeMode(next: Mode) {
    setMode(next);
    setFocusFirstField(true);
  }

  const heading = HEADINGS[mode];
  return (
    <main className="auth-layout">
      <section className="auth-visual" aria-label="Conheça o GestãoNF">
        <div className="auth-visual__brand"><Brand /></div>
        <figure className="auth-visual__media">
          <img
            src={heroImage}
            srcSet={`${heroImageSmall} 960w, ${heroImage} 1507w`}
            sizes="(max-width: 960px) 100vw, 60vw"
            width={1507}
            height={940}
            fetchPriority="high"
            decoding="async"
            alt="Empreendedor pede ao Nero, por áudio no WhatsApp, para lançar uma venda e emitir a nota fiscal; o Nero responde com a venda registrada e o PDF da NFS-e."
          />
        </figure>
        <div className="auth-visual__caption">
          <p className="auth-visual__eyebrow"><Sparkles size={14} aria-hidden="true" /> NERO · SEU ASSISTENTE NO WHATSAPP</p>
          <h1>Venda, emita e gerencie.<br /><span>Sem perder tempo.</span></h1>
          <p className="auth-visual__lead">Peça por mensagem ou áudio: o Nero lança a venda e emite a nota fiscal para você.</p>
        </div>
      </section>
      <section className="auth-panel" aria-label="Acesso ao GestãoNF">
        <div className="auth-panel__brand"><Brand /></div>
        <div className="auth-card">
          <div className="auth-card__icon"><LockKeyhole size={22} /></div>
          <p className="eyebrow">ACESSO AO SISTEMA</p>
          <h2>{heading.title}</h2>
          <p className="auth-card__hint">{heading.hint}</p>
          {mode === 'login' && <LoginForm autoFocus={focusFirstField} onForgotPassword={(email) => { setForgotEmail(email); changeMode('forgot'); }} />}
          {mode === 'forgot' && <ForgotPasswordForm initialEmail={forgotEmail} onBack={() => changeMode('login')} />}
          {mode === 'register' && <RegisterForm autoFocus={focusFirstField} onCodeSent={(email, resendAfterSeconds) => { setPendingSignup({ email, resendAfterSeconds }); changeMode('verify'); }} />}
          {mode === 'verify' && pendingSignup && <SignupCodeForm
            email={pendingSignup.email}
            resendAfterSeconds={pendingSignup.resendAfterSeconds}
            onUseAnotherEmail={() => { setPendingSignup(null); changeMode('register'); }}
            onGoToLogin={() => { setPendingSignup(null); changeMode('login'); }}
          />}
          {(mode === 'login' || mode === 'register') && <div className="auth-switch">{mode === 'login' ? 'Ainda não tem uma conta?' : 'Já tem uma conta?'} <button type="button" onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Criar conta' : 'Entrar'}</button></div>}
        </div>
        <footer className="auth-footer"><ShieldCheck size={13} aria-hidden="true" /> Dados separados por empresa · GestãoNF</footer>
      </section>
    </main>
  );
}
```

Antes de substituir, confira que a parte visual (`auth-visual`, imagem, legenda, rodapé) do arquivo da E4 é igual à acima. Se uma revisão da E4 a tiver mudado, preserve a versão da E4 dessa parte e troque só o estado, os imports e o conteúdo do `auth-card`.

Em `frontend/src/features/auth/auth.css`, acrescente ao final:

```css
.auth-code { font-variant-numeric: tabular-nums; letter-spacing: .3em; }
.auth-code-actions { display: flex; justify-content: space-between; gap: 12px; margin-top: 14px; }
.auth-code-actions .auth-back:disabled { color: #7c8b94; cursor: default; text-decoration: none; }
```

- [ ] **Step 4: Rodar e ver passar**

Run (em `frontend/`, com `npm run frontend:dev` no ar): `npx playwright test e2e/account-security.spec.ts`
Expected: PASS (17 testes: 5 da E3, 6 da E4 e 6 desta tarefa).

- [ ] **Step 5: Verificação**

Run (raiz): `npm run frontend:typecheck`. Expected: sem erros (o `tsconfig` do frontend tem `noUnusedLocals`: os imports que saíram do `AuthScreen` não podem ficar).
Verificação manual rápida (com `npm run frontend:dev` e a API no ar): login, "Esqueci minha senha" e "Criar conta" alternam sem perder o foco; o cadastro leva ao passo do código; "Usar outro e-mail" volta ao cadastro vazio.

### E5.T9: Fechamento da etapa E5

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Suíte e verificações estáticas**

Pré-requisitos: `npm run infra:up` e `.env` com `DATABASE_URL`.
Run (raiz): `npm run db:check`. Expected: sem problemas; a 0080 é a última migração (C-E5.1).
Run (raiz): `npm run backend:typecheck`. Expected: sem erros.
Run (raiz): `npm run backend:test`. Expected: PASS em toda a suíte, incluindo `invitation-acceptance-characterization`, `one-time-code`, `signup`, `security-migrations`, `account-emails`, `password-reset`, `auth-schemas`, `auth-login-throttle`, `request-throttle`, os quatro testes de migração antiga (`company-settings-migration`, `crm-forms-drop-help-migration`, `crm-forms-schema`, `simples-total-tax-migration`) e os testes `nero-*` e `nfse-*` que usam os seeds alterados.
Run (raiz): `npm run frontend:typecheck`. Expected: sem erros.
Run (raiz, com `npm run frontend:dev` no ar): `npm run frontend:test:e2e`. Expected: PASS.

- [ ] **Step 2: Conferir o escopo do working tree**

Run (raiz): `git status --short`
Expected: além das alterações das etapas deste plano, só as alterações alheias que já existiam (migração 0075, `fiscal/*`, `assistant/*`, `common/derived-key.ts`, testes `nero-*` e `nfse-*`). Dos arquivos alheios, só `backend/tests/nfse-fixtures.ts` recebeu uma edição desta etapa, e apenas na linha do insert em `users` (confira com `git diff -U0 -- backend/tests/nfse-fixtures.ts`). Não fazer commit.

Run (raiz): `grep -rn "insert(s.users)" backend/tests | grep -v emailVerifiedAt`
Expected: vazio.

- [ ] **Step 3: Checklist da Spec 6, 5.2 e 7.3 (E5)**

- [ ] Caracterização do convite verde antes e depois da etapa: preview não grava nada; `acceptNew` grava `email_verified_at`; `acceptExisting` com outro e-mail dá 403 `INVITATION_EMAIL_MISMATCH`; `acceptNew` com e-mail cadastrado dá 409 `LOGIN_REQUIRED` (`invitation-acceptance-characterization.test.ts`).
- [ ] Cadastro: 202 com corpo idêntico para e-mail novo e existente; scrypt nos dois ramos (espião); e-mail certo em cada ramo (`signup.test.ts`).
- [ ] A conta só existe depois do código: nenhuma linha em `users` antes do `verify`.
- [ ] Código certo cria usuário verificado, credencial e sessão.
- [ ] Seis tentativas: a 6ª dá `SIGNUP_CODE_INVALID` mesmo com o código certo; a tentativa é gravada antes da comparação.
- [ ] O reenvio invalida o código anterior, no `verify` e no despachante (`account-emails.test.ts`).
- [ ] Intervalo de 60 s e 5 envios por hora, somando cadastro e reenvio.
- [ ] Dois `verify` simultâneos com o código certo: um 201 e um 400.
- [ ] Conta criada por convite no meio do caminho: 409 `ACCOUNT_ALREADY_EXISTS`, com a pendência consumida.
- [ ] Migração: backfill e NOT NULL sem falha; insert em `users` sem `email_verified_at` é recusado (`security-migrations.test.ts`); nenhum usuário existente fica sem acesso (o backfill usa `created_at`).
- [ ] Limpeza apaga pendências consumidas ou vencidas há mais de 1 dia.
- [ ] Controles da E5.2 comprovados: HMAC com chave HKDF, comparação em tempo constante, 15 minutos, 5 tentativas (`one-time-code.test.ts`, `signup.test.ts`).
- [ ] O throttle roda antes do scrypt no cadastro (429 do IP e do intervalo por e-mail sem chamar `hashPassword`).
- [ ] Código, senha e e-mail não aparecem nos logs de cadastro e confirmação; `SIGNUP_CODE` só cifrado em `email_messages`.
- [ ] Frontend: cadastro → código → entra pelo teclado; reenvio com contagem regressiva e anúncio; erro no campo com foco; clique duplo gera uma requisição; 409 leva ao login.

- [ ] **Step 4: Roteiro manual (Pedro, com o próprio e-mail)**

Pré-requisitos no `.env` local: `RESEND_ENABLED=true`, `RESEND_TEST_MODE=true`, `RESEND_TEST_RECIPIENT=<e-mail da conta Resend de Pedro>`, `EMAIL_PAYLOAD_ENCRYPTION_KEY` preenchida, API e worker no ar.
1. Na tela de acesso, "Criar conta" com o e-mail de Pedro (o mesmo de `RESEND_TEST_RECIPIENT`) e uma senha nova. A tela passa a "Confirme seu e-mail".
2. Receber "Código de verificação do GestãoNF": o código está no corpo, não no assunto.
3. Esperar a contagem e usar "Reenviar código": chega um código novo; o primeiro deixa de valer.
4. Digitar o código novo: a sessão abre e a tela leva ao cadastro da empresa.
5. Sair e tentar "Criar conta" de novo com o mesmo e-mail: a tela é a mesma ("Confirme seu e-mail"), e chega "Você já tem uma conta no GestãoNF", com o endereço do sistema.
6. Opcional: com `AUTH_DEV_LOG_SECRETS=true`, cadastrar um e-mail qualquer de teste; o código aparece no console da API (`account_email_dev_secret_logged`) e nenhum e-mail sai.

---

## Etapa E6. Frontend de produção (Caddy) e cabeçalhos

Objetivo da etapa (Spec E6):
- O `frontend/Dockerfile` ganha três estágios: `dev` (o comportamento atual, Vite em modo dev), `build` (`vite build` com `VITE_API_URL` obrigatório) e `production` (`caddy:2-alpine` servindo `dist/`).
- O Caddy serve o SPA com fallback para `index.html`, cache imutável em `/assets/*`, `no-cache` no restante, compressão e os cabeçalhos da Spec E6.2 (CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy` e HSTS opcional).
- O serviço `web` do Compose passa a usar `target`, `args` e as variáveis novas (`WEB_BUILD_TARGET`, `STORAGE_ORIGIN`, `WEB_SITE_ADDRESS`, `WEB_HSTS`).
- Um smoke Playwright contra o container falha diante de qualquer violação de CSP.
- Sem migração. A E6 é independente das demais (Spec 4) e pode entrar a qualquer momento.

Ordem obrigatória: **E6.T1 (caracterização do build e do dev atuais) fica verde antes de mexer no Dockerfile.** O smoke (E6.T3) é escrito antes da correção do zod (E6.T4) e falha primeiro.

Decisões de plano desta etapa:
- **`https://viacep.com.br` em `connect-src` (aceito por Pedro em 09/12/2026).** `frontend/src/utils/cep.ts:14` consulta o ViaCEP direto do navegador (cadastro de empresa e de cliente). Com o `connect-src` literal da Spec E6.2, a consulta de CEP quebraria em produção. A alternativa (consultar pela API) mudaria o backend e ficou fora deste plano.
- **zod sem `eval` (`jitless`).** O zod 4.6.5 testa `new Function("")` ao construir schemas de objeto (`node_modules/zod/v4/core/util.js:218-229`, chamado em `v4/core/schemas.js:1166-1168`). O comentário do próprio zod registra que CSPs estritas reportam essa sonda como `securitypolicyviolation`, mesmo com o erro capturado. A correção é `z.config({ jitless: true })` num módulo importado antes de qualquer outro em `main.tsx`. Nenhuma exceção entra em `script-src`.
- **HSTS por `expression`.** O Caddy substitui `{$VAR}` no texto antes de interpretar o arquivo. `@hsts expression` com `"{$WEB_HSTS:false}" == "true"` liga o cabeçalho só com `WEB_HSTS=true`. O entrypoint aceita só `true` ou `false`.
- **`/assets/*` sem fallback de SPA.** Um chunk inexistente dá 404, e não o `index.html` com cache imutável e tipo errado. O fallback vale só fora de `/assets/`.
- **`admin off`.** O container não abre a API administrativa do Caddy (porta 2019); a configuração só muda com uma imagem nova.
- **O entrypoint valida as origens.** `API_ORIGIN` e `STORAGE_ORIGIN` entram no texto da CSP. O entrypoint aceita só `http(s)://host[:porta]`, sem caminho, espaço, aspas, `;` ou `,`, e recusa subir com valor inválido. Assim, uma variável errada não injeta diretivas na CSP nem quebra a leitura do Caddyfile.
- **`.gitattributes` com `*.sh text eol=lf`.** O repositório usa `core.autocrlf=true` e não tem `.gitattributes`. Um `caddy-entrypoint.sh` com CRLF falha no Alpine (`/bin/sh^M`).
- **O smoke automatizado usa a API e o storage simulados** (`page.route`), no padrão de `account-security.spec.ts`. A CSP vale para requisições interceptadas, porque o bloqueio acontece no navegador antes da interceptação. As telas principais com dados reais, o R2 de desenvolvimento real, o PDF em nova aba, o QR do Nero e os downloads ficam no roteiro manual da E6.T6. A cobertura diverge da Spec 6 (que cita o R2 de desenvolvimento no smoke); a divergência está registrada na Auto-revisão.
- **Config própria do Playwright para o smoke** (`playwright.csp.config.ts`, porta 3091). O `playwright.config.ts` padrão passa a ignorar `csp-smoke.spec.ts`, para `npm run frontend:test:e2e` continuar rodando contra o Vite sem exigir o container.
- **Compose segue a Spec à risca:** `VITE_API_URL: ${API_ORIGIN}` e `API_ORIGIN: ${API_ORIGIN}`, sem valor padrão. Sem `API_ORIGIN`, o build de produção falha com mensagem clara, e o entrypoint recusa subir.
- **`infra/r2/cors.local.json` ganha `http://localhost:3001`.** O Caddy local serve HTTP, e o roteiro manual precisa enviar o avatar ao R2 de desenvolvimento a partir dele. A regra precisa ser aplicada no bucket por Pedro, preservando as regras existentes (`docs/architecture/meu-perfil.md:366`).

Riscos residuais documentados:
- O PDF da NFS-e abre em nova aba numa URL `blob:` (`frontend/src/features/fiscal/nfse-helpers.ts:14-27`). O documento `blob:` herda a CSP da página, com `object-src 'none'`. O visualizador de PDF do Chrome pode recusar a exibição. A verificação é manual (E6.T6); se falhar, é lacuna de planejamento: acionar o Arquiteto, sem relaxar `script-src` nem `object-src` por conta própria.
- Com `WEB_BUILD_TARGET` ausente, o `docker compose --profile full up` passa a subir o Caddy (HTTP) no lugar do Vite. Quem usa o Compose completo com `LOCAL_HTTPS_ENABLED=true` precisa definir `WEB_BUILD_TARGET=dev` no `.env` local. O `.env.example` documenta isso.
- `caddy:2-alpine` é uma tag móvel. Fixar por digest fica como recomendação separada.
- O processo do Caddy roda como root dentro do container (padrão da imagem oficial). Rodar com usuário próprio fica como recomendação separada.

### E6.T1: Caracterização do build e do modo dev atuais (antes de mexer)

**Files:**
- Nenhum arquivo é alterado. Esta tarefa só registra o comportamento atual.

Os comandos usam o Git Bash, na raiz do repositório. Em comandos `docker` com caminho absoluto de dentro do container, prefixe `MSYS_NO_PATHCONV=1`, para o Git Bash não converter `/etc/...` em caminho do Windows.

- [ ] **Step 1: O build de produção passa hoje com `VITE_API_URL` definido**

Run (raiz): `VITE_API_URL=http://localhost:4030 npm run frontend:build`
Expected: PASS (`tsc -b` sem erros e `vite build` gera `frontend/dist`).

Run (raiz): `grep -l "localhost:4030" frontend/dist/assets/*.js | head -1`
Expected: um arquivo listado (a URL da API foi embutida no bundle).

- [ ] **Step 2: O `index.html` gerado não tem script nem estilo inline**

Run (raiz): `grep -n "<script\|<style\|style=" frontend/dist/index.html`
Expected: só linhas `<script type="module" crossorigin src="/assets/...">`; nenhuma `<script>` sem `src`, nenhuma `<style>` e nenhum atributo `style=`.

Run (raiz): `grep -rn "dangerouslySetInnerHTML\|innerHTML\|document.write\|insertAdjacentHTML\|setAttribute('style'\|new Function\|eval(" frontend/src`
Expected: vazio. Os estilos dinâmicos usam `style={...}` do React ou `element.style.cssText`, que passam pelo CSSOM e não são bloqueados por `style-src 'self'`.

- [ ] **Step 3: A sonda de `eval` do zod existe na versão instalada**

Run (raiz): `grep -n "allowsEval = \|jitless" node_modules/zod/v4/core/util.js | head -5`
Expected: a definição de `allowsEval` com o desvio por `globalConfig.jitless` (por volta da linha 218). Se o arquivo ou o desvio não existirem, pare e relate: a E6.T4 depende deles.

- [ ] **Step 4: O Compose atual sobe o Vite no serviço `web`**

Run (raiz): `docker compose --profile full config web | grep -n "dockerfile\|target\|VITE_API_URL"`
Expected: só `dockerfile: frontend/Dockerfile`; nenhum `target` nem `VITE_API_URL`.

- [ ] **Step 5: O modo dev funciona**

Run (raiz, em outro terminal): `npm run frontend:dev`
Run (raiz): `curl -sk "$( [ "$(grep -E '^LOCAL_HTTPS_ENABLED=' .env | cut -d= -f2)" = "true" ] && echo https || echo http )://127.0.0.1:3001/" | grep -c 'id="root"'`
Expected: `1`. Pare o `frontend:dev` depois de conferir.

### E6.T2: Dockerfile multi-stage, Caddyfile e entrypoint

**Files:**
- Create: `.gitattributes`
- Create: `frontend/Caddyfile`
- Create: `frontend/caddy-entrypoint.sh`
- Modify: `frontend/Dockerfile` (arquivo inteiro)

O Caddyfile abaixo inclui `https://viacep.com.br` em `connect-src`, aceito por Pedro em 09/12/2026.

- [ ] **Step 1: `.gitattributes` com fim de linha LF para scripts de shell**

Crie `.gitattributes` na raiz:

```gitattributes
# Scripts de shell rodam no Alpine: CRLF quebra o interpretador (/bin/sh^M).
*.sh text eol=lf
```

- [ ] **Step 2: `frontend/Caddyfile`**

```caddyfile
{
	admin off
}

{$WEB_SITE_ADDRESS::3001} {
	root * /srv
	encode zstd gzip

	header {
		Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data: {$STORAGE_ORIGIN}; font-src 'self' data:; connect-src 'self' {$API_ORIGIN} {$STORAGE_ORIGIN} https://viacep.com.br; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "no-referrer"
		Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
	}

	# HSTS só com WEB_HSTS=true (HTTPS confirmado). {$...} é substituído antes da leitura do arquivo.
	@hsts expression `"{$WEB_HSTS:false}" == "true"`
	header @hsts Strict-Transport-Security "max-age=31536000"

	# Arquivos com hash no nome: cache longo e 404 quando não existem (sem fallback de SPA).
	handle /assets/* {
		header Cache-Control "public, max-age=31536000, immutable"
		file_server
	}

	# Demais caminhos: rotas do SPA caem no index.html, que nunca fica em cache sem revalidar.
	handle {
		header Cache-Control "no-cache"
		try_files {path} /index.html
		file_server
	}
}
```

Notas para quem implementa:
- `{$WEB_SITE_ADDRESS::3001}` usa `:3001` quando a variável está vazia ou ausente (HTTP; o TLS fica na plataforma). Com um domínio (por exemplo `app.seudominio.com.br`), o próprio Caddy emite o certificado; isso exige as portas 80 e 443 publicadas e um volume em `/data`, decisões do deploy (checklist de go-live).
- Com `STORAGE_ORIGIN` vazio, a CSP fica com espaços a mais (`data: ;`), o que é válido e retira o storage de `img-src` e `connect-src`.
- `-Server` e outros cabeçalhos fora da Spec não entram.

- [ ] **Step 3: `frontend/caddy-entrypoint.sh`**

```sh
#!/bin/sh
# Valida o ambiente antes de subir o Caddy. API_ORIGIN e STORAGE_ORIGIN entram no texto da CSP:
# só origens simples (esquema, host e porta) são aceitas, para nada se infiltrar no cabeçalho.
set -eu

fail() {
  echo "caddy-entrypoint: $1" >&2
  exit 1
}

check_origin() {
  name="$1"
  value="$2"
  case "$value" in
    http://*|https://*) ;;
    *) fail "$name deve começar com http:// ou https://." ;;
  esac
  case "$value" in
    *[!A-Za-z0-9.:/-]*) fail "$name aceita só a origem (esquema, host e porta), sem espaços, aspas, ';' ou ','." ;;
  esac
  case "${value#*://}" in
    ''|*/*) fail "$name deve ter host e não pode ter caminho nem barra no final." ;;
  esac
}

[ -n "${API_ORIGIN:-}" ] || fail "API_ORIGIN é obrigatório (origem da API, usada na CSP)."
check_origin API_ORIGIN "$API_ORIGIN"

if [ -n "${STORAGE_ORIGIN:-}" ]; then
  check_origin STORAGE_ORIGIN "$STORAGE_ORIGIN"
fi

case "${WEB_HSTS:-false}" in
  true|false) ;;
  *) fail "WEB_HSTS deve ser true ou false." ;;
esac

case "${WEB_SITE_ADDRESS:-}" in
  *[!A-Za-z0-9.:/,_-]*) fail "WEB_SITE_ADDRESS aceita só endereços do Caddy sem espaços, aspas ou chaves (ex.: :3001 ou app.seudominio.com.br)." ;;
esac

exec "$@"
```

Run (raiz): `grep -c $'\r' frontend/caddy-entrypoint.sh frontend/Caddyfile`
Expected: `0` nos dois. Se aparecer CRLF, converta o arquivo para LF antes de seguir.

- [ ] **Step 4: `frontend/Dockerfile` em três estágios**

Substitua o arquivo inteiro. O estágio `deps` é o conteúdo atual sem `EXPOSE` e `CMD`; o `dev` reproduz o comportamento de hoje.

```dockerfile
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY backend/database/package.json backend/database/package.json
COPY frontend/package.json frontend/package.json
COPY packages/permissions/package.json packages/permissions/package.json
RUN npm ci --workspace frontend --workspace packages/permissions --include-workspace-root=false
COPY packages/permissions packages/permissions
COPY shared/finance shared/finance
COPY frontend frontend
WORKDIR /app/frontend

# Desenvolvimento: Vite em modo dev (comportamento anterior). Use WEB_BUILD_TARGET=dev no Compose.
FROM deps AS dev
EXPOSE 3001
CMD ["npm", "run", "dev"]

# Build de produção: a URL da API é embutida no bundle e é obrigatória.
FROM deps AS build
ARG VITE_API_URL
RUN test -n "$VITE_API_URL" || { echo "VITE_API_URL é obrigatório no build de produção (--build-arg VITE_API_URL=https://api.seudominio.com.br)." >&2; exit 1; }
RUN VITE_API_URL="$VITE_API_URL" npm run build

# Produção: arquivos estáticos no Caddy, com CSP e cabeçalhos de segurança.
FROM caddy:2-alpine AS production
COPY frontend/Caddyfile /etc/caddy/Caddyfile
COPY frontend/caddy-entrypoint.sh /usr/local/bin/caddy-entrypoint.sh
RUN chmod 0755 /usr/local/bin/caddy-entrypoint.sh \
  && caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
COPY --from=build /app/frontend/dist /srv
EXPOSE 3001
ENTRYPOINT ["/usr/local/bin/caddy-entrypoint.sh"]
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
```

O `production` é o último estágio: um `docker build` sem `--target` gera a imagem de produção. O BuildKit só constrói os estágios de que o alvo depende, então `--target dev` não exige `VITE_API_URL`.

- [ ] **Step 5: O build falha sem `VITE_API_URL`**

Run (raiz): `docker build -f frontend/Dockerfile --target build -t gestaonf-web:sem-api .`
Expected: FAIL, com `VITE_API_URL é obrigatório no build de produção` na saída.

- [ ] **Step 6: Imagem de produção e de dev constroem**

Run (raiz): `docker build -f frontend/Dockerfile --target production --build-arg VITE_API_URL=http://localhost:4030 -t gestaonf-web:csp .`
Expected: PASS; o passo `caddy validate` imprime `Valid configuration`.

Run (raiz): `docker build -f frontend/Dockerfile --target dev -t gestaonf-web:dev .`
Expected: PASS.

- [ ] **Step 7: O entrypoint recusa ambiente inválido**

Cada comando deve sair com código 1 e a mensagem indicada, sem subir o Caddy:

Run (raiz): `docker run --rm gestaonf-web:csp; echo "saida=$?"`
Expected: `caddy-entrypoint: API_ORIGIN é obrigatório (origem da API, usada na CSP).` e `saida=1`.

Run (raiz): `docker run --rm -e "API_ORIGIN=http://localhost:4030; script-src *" gestaonf-web:csp; echo "saida=$?"`
Expected: mensagem `API_ORIGIN aceita só a origem ...` e `saida=1`.

Run (raiz): `docker run --rm -e API_ORIGIN=http://localhost:4030 -e STORAGE_ORIGIN=https://bucket.example.test/caminho gestaonf-web:csp; echo "saida=$?"`
Expected: mensagem `STORAGE_ORIGIN deve ter host e não pode ter caminho ...` e `saida=1`.

Run (raiz): `docker run --rm -e API_ORIGIN=http://localhost:4030 -e WEB_HSTS=sim gestaonf-web:csp; echo "saida=$?"`
Expected: `caddy-entrypoint: WEB_HSTS deve ser true ou false.` e `saida=1`.

- [ ] **Step 8: Cabeçalhos, cache, fallback e HSTS**

Run (raiz): `docker run -d --rm --name gestaonf-web-csp -p 127.0.0.1:3091:3001 -e API_ORIGIN=http://localhost:4030 -e STORAGE_ORIGIN=https://storage.example.test gestaonf-web:csp`

Run (raiz): `curl -sI http://127.0.0.1:3091/ | grep -i "content-security-policy\|x-content-type-options\|referrer-policy\|permissions-policy\|cache-control\|strict-transport"`
Expected: a CSP com `img-src 'self' blob: data: https://storage.example.test` e `connect-src 'self' http://localhost:4030 https://storage.example.test https://viacep.com.br`; `nosniff`; `no-referrer`; a `Permissions-Policy` da Spec; `Cache-Control: no-cache`; nenhuma linha `Strict-Transport-Security`.

Run (raiz): `curl -s -o /dev/null -w "%{http_code} %{content_type}\n" http://127.0.0.1:3091/relatorios/x`
Expected: `200 text/html; charset=utf-8`.

Run (raiz): `A=$(curl -s http://127.0.0.1:3091/ | grep -o '/assets/[^"]*\.js' | head -1); curl -sI -H "Accept-Encoding: gzip" "http://127.0.0.1:3091$A" | grep -i "cache-control\|content-encoding"`
Expected: `Cache-Control: public, max-age=31536000, immutable` e `Content-Encoding: gzip`.

Run (raiz): `curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3091/assets/nao-existe.js`
Expected: `404`.

Run (raiz): `docker rm -f gestaonf-web-csp && docker run -d --rm --name gestaonf-web-csp -p 127.0.0.1:3091:3001 -e API_ORIGIN=http://localhost:4030 -e WEB_HSTS=true gestaonf-web:csp && curl -sI http://127.0.0.1:3091/ | grep -i "strict-transport\|content-security"`
Expected: `Strict-Transport-Security: max-age=31536000`, e a CSP sem `storage.example.test` (STORAGE_ORIGIN vazio).

Run (raiz): `docker rm -f gestaonf-web-csp`

### E6.T3: Smoke de CSP contra o container (falha primeiro)

**Files:**
- Create: `frontend/playwright.csp.config.ts`
- Modify: `frontend/playwright.config.ts` (uma linha: `testIgnore`)
- Test: `frontend/e2e/csp-smoke.spec.ts` (criar)

O smoke roda contra a imagem `gestaonf-web:csp` da E6.T2, publicada em `127.0.0.1:3091`, com a API (`**:4030/**`), o storage (`https://storage.example.test`) e o ViaCEP simulados por `page.route`. O diretório `frontend/e2e` e o `origin.ts` existem desde a E3; se a E6 rodar antes da E3, crie `frontend/e2e/origin.ts` com o conteúdo da E3.T5.

- [ ] **Step 1: Config própria e exclusão no config padrão**

Crie `frontend/playwright.csp.config.ts`:

```ts
import { defineConfig } from '@playwright/test';

// O smoke de CSP roda contra o container de produção (Caddy), não contra o Vite.
// origin.ts lê E2E_BASE_URL; definir aqui mantém a origem do CORS simulado igual à da página.
process.env.E2E_BASE_URL ??= 'http://127.0.0.1:3091';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'csp-smoke.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  use: {
    baseURL: process.env.E2E_BASE_URL,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  reporter: 'list',
});
```

Em `frontend/playwright.config.ts`, logo depois de `testDir: './e2e',`, acrescente:

```ts
  testIgnore: 'csp-smoke.spec.ts',
```

- [ ] **Step 2: Escrever o smoke**

Crie `frontend/e2e/csp-smoke.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { localWebOrigin } from './origin';

declare global {
  interface Window { reportCspViolation: (text: string) => Promise<void> }
}

// Os mesmos valores passados ao container do smoke (veja o comando do Step 3).
const API_ORIGIN = 'http://localhost:4030';
const STORAGE_ORIGIN = 'https://storage.example.test';
const EXPECTED_CSP = `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data: ${STORAGE_ORIGIN}; font-src 'self' data:; connect-src 'self' ${API_ORIGIN} ${STORAGE_ORIGIN} https://viacep.com.br; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`;

const cors = { 'access-control-allow-origin': localWebOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'Content-Type, X-Company-Id, Idempotency-Key', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS' };
const storageCors = { 'access-control-allow-origin': localWebOrigin, 'access-control-allow-headers': 'Content-Type', 'access-control-allow-methods': 'PUT, GET, HEAD' };
type TestUser = { id: string; name: string; email: string; avatarId: string | null; profileVersion: number };
const user: TestUser = { id: '55555555-5555-4555-8555-555555555555', name: 'Pessoa de teste', email: 'pessoa@example.test', avatarId: null, profileVersion: 1 };
const AVATAR_ID = '66666666-6666-4666-8666-666666666666';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const later = () => new Date(Date.now() + 10 * 60_000).toISOString();

/** Registra toda violação de CSP: o evento do navegador e a mensagem do console. */
async function watchCsp(page: Page): Promise<string[]> {
  const violations: string[] = [];
  await page.exposeFunction('reportCspViolation', (text: string) => { violations.push(text); });
  await page.addInitScript(() => {
    window.addEventListener('securitypolicyviolation', (event) => {
      void window.reportCspViolation(`${event.effectiveDirective} bloqueou ${event.blockedURI || 'inline'} (${event.sourceFile}:${event.lineNumber})`);
    }, true);
  });
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(`console: ${message.text()}`);
  });
  return violations;
}

/** API, storage e ViaCEP simulados. Uma requisição barrada pela CSP nunca chega aqui. */
async function mockBackend(page: Page, options: { signedIn: boolean }) {
  let signedIn = options.signedIn;
  let current: TestUser = { ...user };
  const storage: string[] = [];
  await page.route('**:4030/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
    if (method === 'OPTIONS') return reply({});
    if (path === '/auth/me') return signedIn ? reply(current) : reply({ message: 'Sessão inválida ou expirada' }, 401);
    if (path === '/auth/refresh') return reply({ message: 'Sessão inválida ou expirada' }, 401);
    if (path === '/auth/login') { signedIn = true; return reply({ user: current, expiresIn: 900 }); }
    if (path === '/auth/register') return reply({ status: 'CODE_SENT', resendAfterSeconds: 60 }, 202);
    if (path === '/companies') return reply([]);
    if (path === '/profile/avatar/uploads' && method === 'POST') {
      return reply({ file: { id: AVATAR_ID, status: 'PENDING' }, upload: { url: `${STORAGE_ORIGIN}/avatars/${AVATAR_ID}?assinatura=put`, method: 'PUT', headers: { 'Content-Type': 'image/png' }, expiresAt: later() } });
    }
    if (path === `/profile/avatar/uploads/${AVATAR_ID}/complete`) {
      return reply({ file: { id: AVATAR_ID, status: 'READY', mimeType: 'image/png', width: 1, height: 1, sizeBytes: PNG.length }, expiresAt: later() });
    }
    if (path === '/profile/me' && method === 'PATCH') {
      current = { ...current, avatarId: AVATAR_ID, profileVersion: current.profileVersion + 1 };
      return reply(current);
    }
    if (path === '/profile/avatar/access') return reply({ avatarId: AVATAR_ID, url: `${STORAGE_ORIGIN}/avatars/${AVATAR_ID}?assinatura=get`, expiresAt: later() });
    return reply({});
  });
  await page.route(`${STORAGE_ORIGIN}/**`, async (route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: storageCors });
    storage.push(method);
    if (method === 'PUT') return route.fulfill({ status: 200, headers: storageCors, body: '' });
    return route.fulfill({ status: 200, headers: storageCors, contentType: 'image/png', body: PNG });
  });
  await page.route('https://viacep.com.br/**', (route) => route.fulfill({
    status: 200,
    headers: { 'access-control-allow-origin': '*' },
    json: { cep: '01001-000', logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP', ibge: '3550308' },
  }));
  return { storage };
}

test('o vigia de CSP detecta uma violação (controle negativo)', async ({ page }) => {
  const violations = await watchCsp(page);
  await mockBackend(page, { signedIn: false });
  await page.goto('/');
  await page.evaluate(() => fetch('https://bloqueado.example.test/teste').catch(() => null));
  await expect.poll(() => violations.join('\n')).toContain('bloqueado.example.test');
});

test('cabeçalhos, cache, rota profunda e 404 de asset', async ({ request }) => {
  const home = await request.get('/');
  expect(home.status()).toBe(200);
  const headers = home.headers();
  expect(headers['content-security-policy']).toBe(EXPECTED_CSP);
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=(), payment=()');
  expect(headers['cache-control']).toBe('no-cache');
  expect(headers['strict-transport-security']).toBeUndefined();

  const asset = /\/assets\/[^"]+\.js/.exec(await home.text())?.[0] ?? '';
  expect(asset).not.toBe('');
  const script = await request.get(asset);
  expect(script.status()).toBe(200);
  expect(script.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(script.headers()['content-security-policy']).toBe(EXPECTED_CSP);

  for (const path of ['/relatorios/x', '/f/qualquer-formulario', '/redefinir-senha']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['content-type'], path).toContain('text/html');
    expect(response.headers()['cache-control'], path).toBe('no-cache');
    expect(response.headers()['content-security-policy'], path).toBe(EXPECTED_CSP);
    expect(await response.text(), path).toContain('<div id="root"></div>');
  }

  expect((await request.get('/assets/nao-existe.js')).status()).toBe(404);
});

test('tela de acesso: login, cadastro com código, "Esqueci minha senha" e redefinição, sem violação', async ({ page }) => {
  const violations = await watchCsp(page);
  await mockBackend(page, { signedIn: false });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bem-vindo de volta' })).toBeVisible();

  await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
  await expect(page.getByRole('button', { name: 'Enviar link' })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar para o login' }).click();

  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('heading', { name: 'Criar sua conta' })).toBeVisible();
  await page.getByLabel('Seu nome').fill('Pessoa nova');
  await page.getByLabel('E-mail').fill('nova@example.test');
  await page.getByLabel('Senha').fill('senha-nova-segura-1');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
  await expect(page.getByLabel('Código de verificação')).toBeVisible();

  await page.goto(`/redefinir-senha#token=${'a'.repeat(43)}`);
  await expect(page.getByRole('heading', { name: 'Criar nova senha' })).toBeVisible();

  await page.goto('/');
  await page.getByLabel('E-mail').fill(user.email);
  await page.getByLabel('Senha').fill('senha-de-teste-123');
  await page.getByRole('button', { name: 'Entrar no GestãoNF' }).click();
  await expect(page).toHaveURL(/\/empresa$/);
  await expect(page.getByRole('heading', { name: 'Empresas', level: 1 })).toBeVisible();

  expect(violations).toEqual([]);
});

test('consulta de CEP ao ViaCEP permitida pela CSP', async ({ page }) => {
  const violations = await watchCsp(page);
  await mockBackend(page, { signedIn: false });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bem-vindo de volta' })).toBeVisible();
  const city = await page.evaluate(async () => {
    const response = await fetch('https://viacep.com.br/ws/01001000/json/');
    const data: unknown = await response.json();
    return data && typeof data === 'object' && 'localidade' in data ? String(data.localidade) : null;
  });
  expect(city).toBe('São Paulo');
  expect(violations).toEqual([]);
});

test('Meu Perfil: prévia em blob:, envio ao storage e foto pela URL assinada, sem violação', async ({ page }) => {
  const violations = await watchCsp(page);
  const { storage } = await mockBackend(page, { signedIn: true });
  await page.goto('/meu-perfil');
  await expect(page.getByRole('heading', { name: 'Dados pessoais' })).toBeVisible();

  await page.getByLabel('Escolher foto').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('img', { name: 'Prévia da foto selecionada' })).toHaveAttribute('src', /^blob:/);
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Alterações salvas.' })).toBeVisible();

  await expect.poll(() => storage.includes('GET')).toBe(true);
  expect(storage[0]).toBe('PUT');
  await expect(page.getByLabel(`Foto de ${user.name}`).locator('img').first())
    .toHaveAttribute('src', `${STORAGE_ORIGIN}/avatars/${AVATAR_ID}?assinatura=get`);

  expect(violations).toEqual([]);
});
```

- [ ] **Step 3: Rodar o smoke e ver a falha esperada**

Run (raiz): `docker build -f frontend/Dockerfile --target production --build-arg VITE_API_URL=http://localhost:4030 -t gestaonf-web:csp . && docker run -d --rm --name gestaonf-web-csp -p 127.0.0.1:3091:3001 -e API_ORIGIN=http://localhost:4030 -e STORAGE_ORIGIN=https://storage.example.test gestaonf-web:csp`

Run (em `frontend`): `npx playwright test -c playwright.csp.config.ts`
Expected: FAIL em três testes (tela de acesso, CEP e Meu Perfil), com violações `script-src bloqueou eval (...)` vindas do chunk que contém o zod. Passam o controle negativo e o de cabeçalhos. Se aparecer qualquer outra violação (estilo, imagem, fonte, conexão), pare e relate a mensagem: a correção não é relaxar a CSP sem decisão. A única exceção prevista na Spec E6.2 é `'unsafe-inline'` em `style-src`, com justificativa aprovada.

Run (raiz): `docker rm -f gestaonf-web-csp`

- [ ] **Step 4: O config padrão não roda o smoke**

Run (em `frontend`): `npx playwright test --list | grep -c csp-smoke`
Expected: `0`.

### E6.T4: zod sem `eval` (`jitless`)

**Files:**
- Create: `frontend/src/zod-csp.ts`
- Modify: `frontend/src/main.tsx` (primeira linha de import)
- Test: `frontend/e2e/csp-smoke.spec.ts` (já escrito na E6.T3)

Causa: o zod constrói um parser otimizado com `new Function` e, antes, testa se o navegador permite `eval`. Sob `script-src 'self'`, a sonda é bloqueada e reportada como violação, mesmo com o erro capturado pelo zod. O desvio oficial é `jitless`, que pula a sonda e usa o parser sem `eval`. O ganho do parser otimizado é irrelevante para os formulários do frontend.

- [ ] **Step 1: Módulo de configuração**

Crie `frontend/src/zod-csp.ts`:

```ts
import { z } from 'zod';

// A CSP de produção (script-src 'self') proíbe eval. Sem jitless, o zod testa `new Function`
// ao criar schemas de objeto, e o navegador reporta a sonda como violação de CSP.
// Este módulo precisa ser o primeiro import de main.tsx: a sonda roda na criação do schema.
z.config({ jitless: true });
```

- [ ] **Step 2: Importar antes de tudo em `main.tsx`**

Em `frontend/src/main.tsx`, acrescente como **primeira linha** do arquivo, antes de `import '@fontsource-variable/ibm-plex-sans';`:

```ts
import './zod-csp';
```

Os imports de ES modules são avaliados na ordem em que aparecem. Os schemas dos formulários são criados nos módulos das páginas (carregados depois, inclusive os lazy), então todos nascem com `jitless` ligado.

- [ ] **Step 3: Typecheck e build**

Run (raiz): `npm run frontend:typecheck`
Expected: sem erros.

Run (raiz): `VITE_API_URL=http://localhost:4030 npm run frontend:build`
Expected: PASS.

- [ ] **Step 4: O smoke passa**

Run (raiz): `docker build -f frontend/Dockerfile --target production --build-arg VITE_API_URL=http://localhost:4030 -t gestaonf-web:csp . && docker run -d --rm --name gestaonf-web-csp -p 127.0.0.1:3091:3001 -e API_ORIGIN=http://localhost:4030 -e STORAGE_ORIGIN=https://storage.example.test gestaonf-web:csp`

Run (em `frontend`): `npx playwright test -c playwright.csp.config.ts`
Expected: PASS nos 5 testes.

Run (raiz): `docker rm -f gestaonf-web-csp`

- [ ] **Step 5: Os fluxos e2e existentes continuam verdes no Vite**

Run (raiz, com `npm run frontend:dev` no ar): `npm run frontend:test:e2e`
Expected: PASS (as validações dos formulários continuam iguais com `jitless`).

### E6.T5: Compose, `.env.example` e CORS local do R2

**Files:**
- Modify: `compose.yaml` (serviço `web`, linhas 217-233)
- Modify: `.env.example` (bloco depois de `# WEB_PORT=3001`, por volta da linha 54)
- Modify: `infra/r2/cors.local.json`

- [ ] **Step 1: Serviço `web` no Compose**

Em `compose.yaml`, no serviço `web`, substitua o bloco `build` e o `environment`. Mantenha `profiles`, `restart`, `volumes`, `ports` e `depends_on` como estão:

```yaml
    build:
      context: .
      dockerfile: frontend/Dockerfile
      target: ${WEB_BUILD_TARGET:-production}
      args:
        VITE_API_URL: ${API_ORIGIN}
    environment:
      # Estágio production (Caddy)
      API_ORIGIN: ${API_ORIGIN}
      STORAGE_ORIGIN: ${STORAGE_ORIGIN:-}
      WEB_SITE_ADDRESS: ${WEB_SITE_ADDRESS:-:3001}
      WEB_HSTS: ${WEB_HSTS:-false}
      # Estágio dev (Vite)
      LOCAL_HTTPS_ENABLED: ${LOCAL_HTTPS_ENABLED:-false}
      LOCAL_HTTPS_CERT_FILE: /etc/gestaonf/https/localhost.pem
      LOCAL_HTTPS_KEY_FILE: /etc/gestaonf/https/localhost-key.pem
```

Run (raiz): `docker compose --profile full config web | grep -n "target\|VITE_API_URL\|API_ORIGIN\|STORAGE_ORIGIN\|WEB_SITE_ADDRESS\|WEB_HSTS"`
Expected: `target: production`, `VITE_API_URL` com o `API_ORIGIN` do `.env`, `WEB_SITE_ADDRESS: :3001` e `WEB_HSTS: "false"`.

Run (raiz): `WEB_BUILD_TARGET=dev docker compose --profile full config web | grep -n "target"`
Expected: `target: dev`.

Run (raiz): `docker compose config --services`
Expected: a lista de serviços, sem erro de interpolação (o `infra:up`, que só sobe `postgres` e `redis`, continua funcionando).

- [ ] **Step 2: Variáveis novas no `.env.example`**

Em `.env.example`, logo depois das linhas `# Porta da web no Compose completo (padrão 3001).` e `# WEB_PORT=3001`, acrescente:

```dotenv
# Estágio do frontend no Compose completo: production (Caddy, padrão) ou dev (Vite).
# O Caddy local serve HTTP: com LOCAL_HTTPS_ENABLED=true, use WEB_BUILD_TARGET=dev,
# ou ajuste WEB_ORIGIN para http://localhost:3001 ao testar o estágio production.
# WEB_BUILD_TARGET=production
# Origem exata das URLs assinadas do R2, só esquema e host (estilo virtual-hosted):
# https://<R2_BUCKET>.<R2_ACCOUNT_ID>.r2.cloudflarestorage.com
# Vazio retira o storage da CSP: upload e imagens do R2 deixam de funcionar no estágio production.
STORAGE_ORIGIN=
# Endereço do site no Caddy: :3001 (padrão; HTTP, com TLS na plataforma) ou o domínio,
# para o próprio Caddy emitir o certificado (exige as portas 80/443 e um volume em /data).
# WEB_SITE_ADDRESS=:3001
# HSTS no frontend. true somente com HTTPS confirmado no domínio.
WEB_HSTS=false
```

O build arg `VITE_API_URL` usa o `API_ORIGIN` já documentado na linha 10; não há variável nova para ele.

- [ ] **Step 3: Origem HTTP do Caddy local no CORS do R2 de desenvolvimento**

Em `infra/r2/cors.local.json`, acrescente `"http://localhost:3001"` a `AllowedOrigins`:

```json
    "AllowedOrigins": ["https://localhost:3001", "https://127.0.0.1:3001", "http://localhost:3001"],
```

Nada mais muda no arquivo. A regra só vale depois de aplicada no bucket de desenvolvimento por Pedro, preservando as regras existentes (procedimento em `docs/architecture/meu-perfil.md:366-372`); isso faz parte do roteiro manual (E6.T6).

Run (raiz): `node -e "JSON.parse(require('fs').readFileSync('infra/r2/cors.local.json','utf8')); console.log('ok')"`
Expected: `ok`.

- [ ] **Step 4: O estágio dev continua funcionando no Compose**

Run (raiz): `WEB_BUILD_TARGET=dev docker compose --profile full build web`
Expected: PASS, sem exigir `VITE_API_URL` válido.

### E6.T6: Fechamento da etapa E6 e roteiro manual

**Files:**
- Nenhum arquivo novo. Verificação e roteiro.

- [ ] **Step 1: Scripts da raiz**

Run (raiz): `npm run frontend:typecheck`. Expected: sem erros.
Run (raiz): `VITE_API_URL=http://localhost:4030 npm run frontend:build`. Expected: PASS.
Run (raiz, com `npm run frontend:dev` no ar): `npm run frontend:test:e2e`. Expected: PASS, sem executar `csp-smoke.spec.ts`.
Run (raiz): `npm run backend:test`. Expected: PASS (a E6 não muda o backend; confirma que nada vazou para ele).
Run (raiz e `frontend`): o smoke da E6.T4, Step 4. Expected: PASS nos 5 testes.

- [ ] **Step 2: Conferir o escopo do working tree**

Run (raiz): `git status --short`
Expected: além das alterações das etapas anteriores deste plano e das alterações alheias que já existiam, só os arquivos da E6: `.gitattributes`, `.env.example`, `compose.yaml`, `infra/r2/cors.local.json`, `frontend/Dockerfile`, `frontend/Caddyfile`, `frontend/caddy-entrypoint.sh`, `frontend/playwright.config.ts`, `frontend/playwright.csp.config.ts`, `frontend/e2e/csp-smoke.spec.ts`, `frontend/src/zod-csp.ts` e `frontend/src/main.tsx`. `frontend/dist` não aparece (está no `.gitignore`). Não fazer commit.

Run (raiz): `git check-attr eol -- frontend/caddy-entrypoint.sh`
Expected: `frontend/caddy-entrypoint.sh: eol: lf`.

- [ ] **Step 3: Checklist da Spec 7.3 (E6)**

- [ ] A imagem `production` serve com a CSP e os cabeçalhos da Spec E6.2 (E6.T2, Step 8; teste de cabeçalhos do smoke).
- [ ] `/assets/*` com cache imutável; `index.html` e rotas do SPA com `no-cache`; asset inexistente dá 404.
- [ ] Rota profunda recarregada (`/relatorios/x`) devolve o SPA.
- [ ] HSTS só com `WEB_HSTS=true`.
- [ ] Sem `VITE_API_URL`, o build de produção falha; sem `API_ORIGIN` ou com origem inválida, o container não sobe.
- [ ] Smoke sem violação de CSP: tela de acesso (login, cadastro, código, "Esqueci minha senha", redefinição), CEP e Meu Perfil com upload simulado; o controle negativo prova que o vigia funciona.
- [ ] Nenhuma exceção em `script-src`; `style-src` sem `'unsafe-inline'` (ou a exceção aprovada e justificada, se o smoke tiver exigido).
- [ ] `npm run dev` e `WEB_BUILD_TARGET=dev` continuam funcionando.
- [ ] Roteiro manual abaixo concluído, inclusive PDF, QR e upload real.

- [ ] **Step 4: Roteiro manual (Pedro), com a stack completa no estágio production**

Pré-requisitos:
- R2 de desenvolvimento habilitado no `.env` (`R2_ENABLED=true` e credenciais) e a regra de `infra/r2/cors.local.json` (com `http://localhost:3001`) aplicada no bucket.
- `STORAGE_ORIGIN` conferido: no passo 3 abaixo, a URL assinada real mostra a origem; se for diferente de `https://<R2_BUCKET>.<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`, corrija o valor e reconstrua.

Suba a stack com variáveis no shell (elas prevalecem sobre o `.env` na interpolação do Compose, sem editar o arquivo):

Run (raiz): `STORAGE_ORIGIN="https://$(grep -E '^R2_BUCKET=' .env | cut -d= -f2).$(grep -E '^R2_ACCOUNT_ID=' .env | cut -d= -f2).r2.cloudflarestorage.com" API_ORIGIN=http://localhost:4030 WEB_ORIGIN=http://localhost:3001 LOCAL_HTTPS_ENABLED=false WEB_BUILD_TARGET=production docker compose --profile full up -d --build`

O `STORAGE_ORIGIN` é montado com `R2_BUCKET` e `R2_ACCOUNT_ID` do `.env`. Em todos os passos, mantenha o DevTools aberto (Console e Rede): **nenhuma mensagem "Content Security Policy"** pode aparecer.

1. Abrir `http://localhost:3001`, entrar com uma conta real. O login funciona e os cookies de sessão são gravados.
2. Telas principais: Clientes, Serviços, Portal de Serviços, Financeiro, Relatórios, Séries fiscais, Tributação, Envio de XML, CRM, Agenda, Propostas, Formulários, Nero, Usuários, Configurações e Empresa. Cada uma carrega sem violação no console.
3. Meu Perfil: escolher uma foto (prévia aparece), salvar. Na aba Rede, o `PUT` vai para a origem do R2 e responde 2xx; a URL assinada confirma `STORAGE_ORIGIN`. A foto nova aparece no topo e no perfil.
4. Empresa: digitar um CEP válido e sair do campo. O endereço é preenchido (ViaCEP liberado em `connect-src`).
5. Venda com NFS-e: abrir a prévia e o PDF da nota em nova aba. O visualizador de PDF do Chrome exibe o documento e permite imprimir e baixar. **Se a aba ficar em branco ou o console mostrar `object-src`, pare e acione o Arquiteto** (lacuna de planejamento; não relaxar a CSP).
6. Nero: abrir a tela de conexão do WhatsApp e confirmar que o QR (imagem `data:`) aparece.
7. Relatórios: baixar o CSV e o PDF. Propostas: baixar o PDF de uma proposta. Os downloads (`blob:`) concluem.
8. Logo da empresa: enviar uma imagem em Empresa. Prévia e envio funcionam.
9. Formulário público `/f/<slug>` de um formulário publicado: abre e envia; a resposta inclui `frame-ancestors 'none'` (conferir no cabeçalho da aba Rede).
10. Recarregar `http://localhost:3001/relatorios` e `http://localhost:3001/relatorios/x`: o SPA abre (sem 404 do servidor).
11. Encerrar: `docker compose --profile full down`. Confirmar que `npm run frontend:dev` continua abrindo a aplicação como antes (HTTPS local, se `LOCAL_HTTPS_ENABLED=true`).

Se algum passo registrar violação de CSP, anote a diretiva, o recurso e a tela, e devolva ao Arquiteto antes de alterar o Caddyfile.

---

## Adendo ao mapa de arquivos

Arquivos que as tarefas de E2 a E6 criam ou alteram e que o mapa inicial não previa, além das divergências entre o mapa e as tarefas. Em caso de conflito, **vale a tarefa**.

### Arquivos novos fora do mapa

| Arquivo | Etapa | Motivo |
|---|---|---|
| `backend/tests/security-boundaries-characterization.test.ts` | E2 (E2.T0) | Caracterização da invariante 5.2.11 (CORS, Origin, refresh e logout por cookie, HMAC de WAHA e Meta, `no-store` em `/public/*`), verde antes e depois de todas as etapas |
| `backend/src/auth/password-policy.ts` | E3 (E3.T3) | Nasce na E3 com a regra de tamanho (`newPasswordSchema`), usada por troca, redefinição e cadastro. O mapa o atribuía à X2, descartada por Pedro em 09/12/2026: a lista de senhas comuns não entra |
| `backend/tests/account-access.test.ts` | E3 (E3.T3, E3.T4), E4 (E4.T8) | Troca de senha e `revoke-others` pelas rotas do módulo; na E4, o e-mail `PASSWORD_CHANGED` |
| `frontend/e2e/origin.ts` | E3 (E3.T5) | Exporta `localWebOrigin`, compartilhado pelos specs que simulam a API com CORS |
| `frontend/src/features/auth/server-issues.ts` | E4 (E4.T10) | Leva cada `errors[].path` de validação do servidor ao campo do formulário; usado pelos formulários da E4 e da E5 |
| `backend/tests/opaque-token.test.ts` | E4 (E4.T4) | Testa a geração e o hash de `common/opaque-token.ts` |
| `.gitattributes` | E6 (E6.T2) | `*.sh text eol=lf`, para o entrypoint não sair com CRLF |
| `frontend/playwright.csp.config.ts` | E6 (E6.T3) | Config própria do smoke contra o container (porta 3091) |
| `frontend/src/zod-csp.ts` | E6 (E6.T4) | `z.config({ jitless: true })`, para o zod não sondar `eval` sob a CSP |

### Arquivos alterados fora do mapa

| Arquivo | Etapa | Motivo |
|---|---|---|
| `backend/src/common/origins.ts`, `backend/src/main.ts` | E2 (E2.T0) | A configuração de CORS passa para `webCorsOptions()`, sem mudar valores, para o teste exercitar o mesmo objeto do `main.ts` |
| `backend/tests/nfse-xml-export.test.ts`, `backend/tests/accountant-xml-delivery.test.ts` | E2 (E2.T7) | Os módulos de teste passam a importar `ThrottleModule` |
| `backend/tests/helpers/crm-test-env.ts:64,85` | E3 (E3.T1) | Insert em `users` por SQL explícito (com `email_verified_at`), porque o Drizzle lista todas as colunas e quebra nos testes que param numa migração antiga. Correção já aplicada no Plan (Step 3b da E3.T1); não é tarefa nova |
| `backend/src/auth/auth.schemas.ts` | E3 (E3.T3) | `clientSchema` e `registerSchema` com `newPasswordSchema` (o mapa só previa E1 e E5) |
| `backend/src/users/users.schemas.ts` | E3 (E3.T3) | `acceptNewSchema` usa `newPasswordSchema`. A X2 não mexe mais neste arquivo |
| `backend/src/common/validate.ts`, `frontend/src/features/profile/SecuritySection.tsx` | X2 (descartada por Pedro em 09/12/2026) | Não se aplica. Seria o erro `PASSWORD_TOO_COMMON` ligado ao campo |
| `backend/src/account-access/account-access.controller.ts`, `account-access.schemas.ts`, `account-access.module.ts`, `password-change.service.ts` | E4 | O controller é reescrito com as rotas de recuperação; o módulo importa Emails; a troca de senha enfileira `PASSWORD_CHANGED` (E4.T8) |
| `backend/tests/helpers/auth-test-kit.ts` | E4 | `stubAccountEmailEnv` |
| `backend/tests/request-throttle.test.ts` | E4, E5 | Regras novas de `RATE_LIMITS` (redefinição e cadastro) |
| `backend/src/emails/emails.config.ts` | E4 (E4.T5) | A checagem de boot de `AUTH_DEV_LOG_SECRETS` com `NODE_ENV=production` fica aqui |
| `frontend/src/features/auth/auth.css` | E4, E5 | Estilos de "Esqueci minha senha", da redefinição e do passo do código |
| `.env.example` | E4 (E4.T11) | Comentário de `EMAIL_PAYLOAD_ENCRYPTION_KEY`, além das variáveis já previstas |
| `backend/src/account-access/account-emails.ts` | E5 | E-mails `SIGNUP_CODE` e de conta existente |
| `backend/src/common/rate-limits.ts` | E4, E5 | Regras de redefinição (E4) e de cadastro (E5); o mapa só citava a E2 |
| `backend/src/emails/email-dispatch.service.ts` | E5 (E5.T7) | Cancela `SIGNUP_CODE` de pendência consumida ou reenviada (ramo `signup:`) |
| `backend/tests/account-emails.test.ts` | E5 (E5.T7) | Cinco testes do ramo `signup:` |
| `backend/tests/auth-login-throttle.test.ts` | E5 (E5.T3) | Sai o bloco de cadastro (a rota antiga deixa de existir) |
| `backend/tests/password-policy.test.ts` | E5 (condicional) | Não se aplica: o arquivo só existiria com a X2, descartada por Pedro em 09/12/2026 |
| `backend/tests/nfse-fixtures.ts` | E5 (E5.T3) | Arquivo alheio; só a linha do insert em `users` ganha `emailVerifiedAt` |
| `infra/r2/cors.local.json` | E6 (E6.T5) | Origem `http://localhost:3001`, para o roteiro manual com o Caddy local |
| `frontend/playwright.config.ts` | E6 (E6.T3) | `testIgnore: 'csp-smoke.spec.ts'` |
| `frontend/src/main.tsx` | E6 (E6.T4) | Primeiro import passa a ser `./zod-csp` (o mapa só previa a E4) |

### Divergências entre o mapa e as tarefas

- `backend/src/main.ts` **não muda na E4.** A checagem de `AUTH_DEV_LOG_SECRETS` fica em `emails/emails.config.ts`. O `main.ts` muda na E1 e, na E2.T0, só a chamada de CORS passa a usar `webCorsOptions()`.
- **Schemas de cadastro em `auth/auth.schemas.ts`**, não em `account-access.schemas.ts` (E5.T4).
- **`password-policy.ts` nasce na E3**, não na X2.
- **`revokeOtherSessions` está no `AuthService`**, não em `password-change.service.ts`; o serviço de troca cuida só da senha.
- **Testes da E3:** o de `auth_version` fica em `auth-sessions.test.ts`; troca de senha e `revoke-others` ficam em `account-access.test.ts` (o mapa atribuía tudo a `auth-sessions.test.ts`).
- **`frontend/e2e/account-security.spec.ts`, `profile.css` e `ProfilePage.tsx`** entram na E3.T5, como o mapa previa.
- **Numeração das migrações:** 0076 (E2), 0077 (E3), 0078 (E4) e 0079 (E5). A Spec usa 0075 a 0078; a 0075 está ocupada por uma funcionalidade alheia.
- **`frontend/caddy-entrypoint.sh`** faz mais do que "recusar subir sem `API_ORIGIN`": valida também `STORAGE_ORIGIN`, `WEB_HSTS` e `WEB_SITE_ADDRESS`.

---

## Auto-revisão

Feita sobre o Plan completo (E1 a E6, X1 e X2) contra a Spec aprovada. As lacunas encontradas estão no fim da seção; não há declaração de cobertura total.

### Spec 3: requisitos por etapa → tarefas

| Requisito da Spec | Tarefas |
|---|---|
| Convenções: 429 `RATE_LIMITED` com mensagem fixa, chave sha256, log só com rótulo | E2.T2 |
| Convenções: logs sem e-mail, senha, código, token ou payload; exceção `AUTH_DEV_LOG_SECRETS` | E4.T3, E4.T5, E5.T4, E5.T7 (varreduras nos fechamentos E2.T8, E4.T11, E5.T9) |
| Convenções: web com cookies, mobile com tokens (`authResponse`) | E3.T3, E3.T4, E5.T6 |
| E1.1 `TRUST_PROXY` em produção e aviso de proxy | E1.T1, E1.T2 |
| E1.2 Swagger fora de produção | E1.T4 |
| E1.3 Cabeçalhos da API (inclui HSTS só em produção com HTTPS) | E1.T3, ligação em E1.T5 |
| E1.4 Senha do login com 1 a 128 caracteres | E1.T5 |
| E2.1 Limitador (`consume`, `reset`, `consumeForUser`, `ThrottleModule`) | E2.T2 |
| E2.2 Remoção de `invitation_request_limits` (migração 0076) | E2.T4; convites no limitador único em E2.T3, com caracterização em E2.T1 |
| E2.3 Login: ordem dos limites, scrypt fictício, zerar IP+e-mail no sucesso | E2.T5, E2.T6 |
| E2.4 Cadastro limitado por IP antes do scrypt | E2.T6; substituído pela E5.T4 |
| E2.5 Limite por usuário nas rotas caras | E2.T7 |
| E3.1 Migração 0077 (`auth_version`, `password_changed_at`) | E3.T1 |
| E3.2 Regra de versão (token, sessão, renovação; `revokeAllAndBump`) | E3.T2 |
| E3.3 Trocar senha | E3.T3; e-mail `PASSWORD_CHANGED` em E4.T8 |
| E3.4 Encerrar sessões nos outros dispositivos | E3.T4 |
| E3.5 Seção "Segurança" em Meu Perfil | E3.T5 |
| E4.1 E-mails de conta na outbox existente | E4.T1 (caracterização), E4.T2, E4.T3, E4.T5 |
| E4.2 `password_reset_tokens` (migração 0078) | E4.T2 |
| E4.3 Pedir redefinição | E4.T6 |
| E4.4 Redefinir | E4.T7 |
| E4.5 Limpeza | E4.T9 |
| E4.6 Módulo e frontend | E4.T10; variáveis em E4.T11; `opaque-token` em E4.T4 |
| E5.1 `signup_requests`, backfill e NOT NULL (migração 0079) | E5.T3 |
| E5.2 Código de 6 dígitos (HMAC com HKDF, tempo constante) | E5.T2 |
| E5.3 Cadastro | E5.T4 |
| E5.4 Reenviar | E5.T5 |
| E5.5 Confirmar | E5.T6 |
| E5.6 Login sem checar verificação (garantia no banco) | E5.T3 (NOT NULL); o login não muda |
| E5.7 Convite sem mudança | E5.T1 (caracterização antes e depois) |
| E5.8 E-mails do cadastro | E5.T4, E5.T7 |
| E5.9 Frontend do cadastro | E5.T8 |
| E6.1 Dockerfile multi-stage | E6.T2; Compose em E6.T5 |
| E6.2 Caddyfile, CSP e cabeçalhos | E6.T2, E6.T3, E6.T4 |
| E6.3 Variáveis novas no `.env.example` | E6.T5 |
| 2.2 Decisões em aberto | X1 aprovada e X2 descartada por Pedro em 09/12/2026 |

### Spec 5.2: invariantes → tarefas

| Invariante | Tarefas | Observação |
|---|---|---|
| 1. Throttle antes do scrypt e da consulta | E2.T6 (login, cadastro antigo), E3.T3 (troca), E4.T6 e E4.T7 (redefinição), E5.T4 (cadastro) | Espião do scrypt em E2.T6, E3.T3, E4.T7 (429 do `confirm`) e E5.T4. O pedido de redefinição (E4.T6) não roda scrypt |
| 2. Login com scrypt em todos os ramos e mensagem única | E2.T6 | |
| 3. Cadastro e reenvio com 202 idênticos; os dois ramos rodam scrypt e enfileiram e-mail | E5.T4 (cadastro), E5.T5 (reenvio) | O reenvio sem pendência não roda scrypt nem enfileira: risco aceito por Pedro em 09/12/2026 (Riscos residuais) |
| 4. `email_verified_at` NOT NULL | E5.T3 | |
| 5. Verificação do convite só no aceite | E5.T1 | |
| 6. `acceptExisting` exige o mesmo e-mail | E5.T1 | |
| 7. Tokens e códigos só em hash, uso único atômico, um ativo | E4.T2, E4.T4, E4.T7, E5.T3, E5.T6 | Índices parciais nas migrações 0078 e 0079 |
| 8. Tentativa persistida antes da comparação | E5.T6 | |
| 9. Troca, redefinição e "encerrar sessões" passam por `revokeAllAndBump` | E3.T2, E3.T3, E3.T4, E4.T7 | |
| 10. Segredos nunca em log nem em texto puro | E4.T3, E4.T5, E5.T7 | Boot recusa `AUTH_DEV_LOG_SECRETS` em produção |
| 11. CORS fechado, Origin nas escritas por cookie, HMAC dos webhooks, `/public/*` | E2.T0 (caracterização) | `security-boundaries-characterization.test.ts`, verde antes e depois de todas as etapas |

### Spec 6: testes → tarefas

| Teste da Spec | Tarefas |
|---|---|
| Caracterização antes da E2 (preview 100/15 min, aceite 20/15 min, limitador genérico) | E2.T1 |
| Fronteiras da invariante 5.2.11 (decisão de plano, não listada na Spec 6) | E2.T0 |
| Caracterização antes da E4 (outbox: os oito comportamentos) | E4.T1 |
| Caracterização antes da E5 (convite: preview, `acceptNew`, `acceptExisting`, `LOGIN_REQUIRED`) | E5.T1 |
| E1: `trustProxySetting`, cabeçalhos em 200/401/404, HSTS, `/docs`, senha de 129 caracteres | E1.T1 a E1.T5 |
| E2: 429 sem scrypt, e-mail inexistente limitado, scrypt para inexistente/inativo, sucesso zera IP+e-mail, 40 logins simultâneos, 21ª chamada de `report-pdf`, convites, migração | E2.T1 a E2.T7 |
| E3: tokens antigos recusados, senha atual errada, trocas simultâneas, corrida refresh × `revoke-others`, outro dispositivo derrubado, token sem `ver` | E3.T2, E3.T3, E3.T4 |
| E4: 202 idêntico, substituição do token, `confirm` simultâneo, token vencido, efeitos da redefinição, cancelamento no despachante, payload limpo, teto diário, modo teste, boot com `AUTH_DEV_LOG_SECRETS` | E4.T2 a E4.T9 |
| E5: os dez testes da Spec | E5.T3 a E5.T7 |
| Frontend E3 a E6: cadastro → código, reenvio, "Esqueci minha senha", troca e "encerrar sessões", teclado, clique duplo | E3.T5, E4.T10, E5.T8 |
| E6: smoke contra o container, cabeçalhos e cache, rota profunda | E6.T2 (Step 8), E6.T3, E6.T4 |
| E6: manual (PDF em nova aba, QR do Nero, CSV e PDF) | E6.T6 (Step 4) |

### Spec 7.3: critérios de aceite → tarefas

| Etapa | Onde é conferido |
|---|---|
| E1 | E1.T6, Step 3 |
| E2 | E2.T8, Step 3 |
| E3 | E3.T6, Step 3 |
| E4 | E4.T11, Step 4 |
| E5 | E5.T9, Step 3 |
| E6 | E6.T6, Step 3 e roteiro manual do Step 4 |

### Varredura de placeholders

- Nenhum "TBD", "TODO", "implementar depois", "similar à tarefa N" nem bloco de código incompleto nas tarefas.
- Os trechos entre sinais de menor e maior no Plan são de três tipos, nenhum deles lacuna de projeto: notação de formato de chave e de texto (`<rótulo>:<sujeito>`, `password-reset/<tokenId>`, `<operação>`), tipos genéricos de TypeScript e entradas de operação dos roteiros manuais (`<e-mail da conta Resend de Pedro>` na E4 e na E5; `<slug>` de um formulário publicado na E6.T6). A origem do R2 do roteiro da E6 é montada a partir do `.env`.
- Passo condicional deliberado, com a condição explícita: a criação de `frontend/e2e/origin.ts` se a E6 rodar antes da E3. Os condicionais ligados à X2 (`password-policy.test.ts` na E5 e o `client: 'web'` de `registerSchema`) ficam sem efeito, porque a X2 foi descartada.

### Consistência de nomes entre tarefas

- **`RATE_LIMITS`:** as 13 regras definidas (`loginIp`, `loginIpEmail`, `loginEmail`, `registerIp`, `invitationPreviewIp`, `invitationAcceptIp`, `passwordChangeUser`, `resetRequestIp`, `resetRequestEmail`, `resetConfirmIp`, `signupSendEmailInterval`, `signupSendEmailHour`, `signupVerifyIp`) são exatamente as usadas nas tarefas; nenhuma é usada sem definição nem definida sem uso. Os rótulos persistidos são distintos entre si (`signup-send:email-interval` × `signup-send:email`).
- **`RequestThrottleService`:** `check(scope, maximum, windowSeconds, label)` (assinatura original, preservada), `consume(rule, subject)`, `reset(rule, subject)` e `consumeForUser`, com o mesmo corpo de 429 em todas as rotas.
- **`AuthService`:** `login(input, ip)`, `passwordMatches`, `verifyAccess`, `refresh`, `issueTokens(userId, tx = db)`, `revokeAllAndBump(tx, userId)`, `revokeOtherSessions(userId)` e `hashPassword`. `register` sai na E5.T3 e nenhuma tarefa posterior o chama.
- **`EmailsService`:** `assertAccountEmailAvailable(db?)` e `enqueueAccountEmailInTx(tx, { purpose, to, key, subject, text, html, sensitiveRef?, devSecret? })`, com `AccountEmailPurpose` e `EmailTransaction` exportados; E4 e E5 usam a mesma forma.
- **`SignupService`:** `register(input)`, `resend(email)` e `verify({ email, code })`, com `SIGNUP_CODE_SENT` exportado.
- **Códigos de erro** usados no Plan: `RATE_LIMITED`, `CURRENT_PASSWORD_INVALID`, `PASSWORD_UNCHANGED`, `PASSWORD_CHANGED_CONCURRENTLY`, `PASSWORD_RESET_INVALID` (410), `EMAIL_DISABLED`, `EMAIL_TEMPORARILY_UNAVAILABLE` (503), `EMAIL_DAILY_LIMIT`, `EMAIL_RECIPIENT_NOT_ALLOWED`, `EMAIL_KEY_REUSED`, `SIGNUP_CODE_INVALID` (400), `ACCOUNT_ALREADY_EXISTS` (409), `INVITATION_EMAIL_MISMATCH` (403), `LOGIN_REQUIRED` (409) e `PASSWORD_TOO_COMMON` (só na X2, descartada). Cada código tem uma única grafia em todo o Plan.
- **Rotas do `account-access`** (`@Controller('auth')`): `password`, `sessions/revoke-others`, `password-reset/request` (202), `password-reset/confirm` (200), `register` (202), `register/resend` (202) e `register/verify` (201). Os specs do frontend simulam exatamente esses caminhos.
- **Textos do frontend** usados como seletores no smoke da E6 ("Bem-vindo de volta", "Esqueci minha senha", "Enviar link", "Voltar para o login", "Criar sua conta", "Confirme seu e-mail", "Código de verificação", "Criar nova senha", "Entrar no GestãoNF") são os definidos na E4.T10 e na E5.T8.

### Lacunas encontradas

Situação depois das respostas de Pedro em 09/12/2026.

1. **Reenvio sem pendência não roda scrypt nem enfileira e-mail (E5.T5): risco aceito por Pedro.** A Spec E5.4 manda "nada" nesse ramo; a invariante 5.2.3 pede os dois ramos com scrypt e e-mail. O 202 continua idêntico. A diferença revela, no máximo, um cadastro em andamento para o e-mail. Registrado em Riscos residuais.
2. **Smoke da E6 com API e storage simulados (aberta, documentada).** A Spec 6 pede o smoke com "telas principais" e "upload de avatar (com R2 de desenvolvimento)". O automatizado cobre a tela de acesso, a redefinição, a tela de Empresa, o CEP e Meu Perfil com upload simulado; as telas principais com dados reais e o R2 real ficam no roteiro manual da E6.T6 (passos 2, 3 e 8). Motivo: as telas principais dependem de dezenas de respostas da API com formatos próprios, e o R2 real exige credenciais e CORS de bucket.
3. **ViaCEP em `connect-src`: resolvida.** Aceito por Pedro. É a única diferença entre a CSP do Plan e a da Spec E6.2. O `z.config({ jitless: true })` (E6.T4) não muda a CSP; ele evita a única exceção que o zod exigiria (`'unsafe-eval'`).
4. **Invariante 5.2.11: resolvida pela E2.T0.** A caracterização `security-boundaries-characterization.test.ts` fixa CORS, Origin nas escritas por cookie (403), refresh e logout por cookie (400), dispensa para Bearer e mobile, HMAC de WAHA e Meta e `no-store` em `/public/*`, antes da E2.T1 e até o fim do plano.
5. **429 do `confirm` sem espião do scrypt: resolvida na E4.T7.** O teste do 21º pedido passa a provar que `hashPassword` não roda depois do 429.
6. **PDF em `blob:` sob a CSP (aberta).** Sem verificação automatizada possível no Chrome headless; depende do passo 5 do roteiro manual da E6.T6. Se falhar, é decisão nova de arquitetura, sem relaxar `script-src` nem `object-src`.
7. **`NODE_ENV` com padrão `development` no Compose (aberta, risco da Spec 7.1).** Nenhuma tarefa muda o padrão; a mitigação é o checklist de go-live (item 2). O boot de produção sem `TRUST_PROXY` (E1) e a checagem de `AUTH_DEV_LOG_SECRETS` (E4) só atuam com `NODE_ENV=production`, então esquecer a variável desliga essas proteções em silêncio.

---

## Riscos residuais

| Risco | Origem | Mitigação no Plan | O que resta |
|---|---|---|---|
| Reenvio sem pendência não roda scrypt; a diferença de trabalho revela um cadastro em andamento | E5.T5 (Spec E5.4 × 5.2.3) | 202 idêntico; limites por IP e por e-mail iguais nos dois ramos | **Risco aceito por Pedro em 09/12/2026** |
| O ramo do e-mail novo no cadastro e o da conta existente no pedido de redefinição fazem mais trabalho no banco | E5.T4, E4.T6 (Spec E4.3) | Os dois ramos rodam o scrypt, que domina o tempo; limites iguais | Diferença de poucos milissegundos, aceita pela Spec |
| A geração da 0076 pode arrastar as mudanças alheias de `schema.ts` e da 0075 (snapshot não commitado) | E2.T4 | Procedimento de bloqueio na E2.T4: conferir o SQL gerado e parar se aparecer qualquer coisa além do `DROP TABLE` | Se parar, a 0075 alheia precisa ser estabilizada antes; as 0077 a 0079 repetem a conferência |
| Vítima bloqueada pelo limite `login:email` (50 por hora) por um atacante | E2.T6 | Limite alto; sucesso na redefinição zera o contador (E4.T7) | Bloqueio temporário de até 1 hora possível |
| CSP quebra o PDF da NFS-e em `blob:` | E6 | Roteiro manual obrigatório (E6.T6, passo 5) | Sem verificação automatizada (Lacuna 6) |
| Consulta de CEP depende de um host externo liberado na CSP | E6 | `https://viacep.com.br` em `connect-src`, aceito por Pedro em 09/12/2026 | Se o ViaCEP mudar de domínio ou cair, o CEP deixa de preencher o endereço; o cadastro continua manual |
| `STORAGE_ORIGIN` diferente da origem real das URLs assinadas | E6 | Valor derivado do estilo virtual-hosted (`r2-storage.service.ts` sem `forcePathStyle`); conferência com URL real no roteiro (passo 3) | Upload e imagens quebram se o endpoint mudar (`R2_ENDPOINT` personalizado) |
| `docker compose --profile full up` passa a subir o Caddy (HTTP) por padrão | E6.T5 | `.env.example` orienta `WEB_BUILD_TARGET=dev` com HTTPS local | O `.env` local de Pedro precisa da linha nova se ele usa o Compose completo |
| `NODE_ENV` com padrão `development` no Compose desliga as proteções de produção | Spec 7.1 | Checklist de go-live | Lacuna 7 |
| `WEB_ORIGIN` inválido dá 503 nos e-mails de conta (cadastro, redefinição, aviso de troca) | E4.T5, E5.T4 | Falha visível e igual nos dois ramos, sem vazar existência de conta | Configuração correta no deploy |
| Cadastro e redefinição impossíveis sem domínio verificado no Resend | E4, E5 | Modo teste e `AUTH_DEV_LOG_SECRETS` para desenvolvimento | Pré-requisito de go-live (item 1) |
| Contrato de `/auth/register` mudou (202 com código, sem sessão) | E5.T4 | Frontend atualizado na mesma etapa (E5.T8) | Clientes externos (mobile futuro) precisam do fluxo novo |
| Trocar `JWT_SECRET` invalida sessões e os códigos de cadastro pendentes (chave HKDF derivada dele) | E5.T2 | Documentado no go-live | Pendências em andamento precisam de reenvio |
| `ArquivosMD/.permissoes-validation/rollout/verify.mjs` insere em `users` sem `email_verified_at` | E5.T3 | Script arquivado, fora da suíte | Quebra se for executado de novo depois da 0079 |
| X1 (refresh entre abas) aprovada por Pedro em 09/12/2026; X2 (senhas comuns) descartada por Pedro em 09/12/2026 | Spec 2.2 | X1 pronta e isolada | Sem X1, duas abas podem disputar o refresh. Sem X2, senhas longas porém comuns são aceitas; vale só a regra de 12 a 128 caracteres |
| `caddy:2-alpine` em tag móvel e processo do Caddy como root no container | E6.T2 | `admin off`, sem portas extras | Recomendação separada: fixar por digest e rodar com usuário próprio |
| Long tasks e desempenho do bundle de produção só observáveis no build da E6 | E6 | Smoke e roteiro rodam no build de produção | Sem orçamento de performance automatizado |

---

## Checklist de go-live (Spec 7.2, atualizado)

Não bloqueia a implementação. Vale para o primeiro deploy de produção com este plano aplicado.

- [ ] **1. E-mail de conta:** domínio verificado no Resend; `RESEND_ENABLED=true`; `RESEND_TEST_MODE=false`; `RESEND_FROM` no domínio próprio; webhook do Resend configurado com `RESEND_WEBHOOK_SECRET`.
- [ ] **2. Ambiente de produção:** `NODE_ENV=production` na API **e** no worker (o Compose usa `development` por padrão; sem isso, o boot não exige `TRUST_PROXY`, o Swagger fica exposto e a trava de `AUTH_DEV_LOG_SECRETS` não atua).
- [ ] **3. Proxy:** `TRUST_PROXY` com os IPs/CIDRs reais do proxy reverso, ou `false` com exposição direta.
- [ ] **4. TLS:** no Caddy (`WEB_SITE_ADDRESS` com o domínio, portas 80 e 443 publicadas e volume persistente em `/data`) ou na plataforma (`WEB_SITE_ADDRESS=:3001`). `WEB_HSTS=true` somente depois de confirmar o HTTPS no domínio.
- [ ] **5. Origens:** `API_ORIGIN` e `WEB_ORIGIN` em HTTPS. `API_ORIGIN` precisa estar definido no build da imagem `web` (vira `VITE_API_URL`) e no container. `STORAGE_ORIGIN` conferido com uma URL assinada real do bucket de produção. CORS do R2 de produção aplicado a partir de `infra/r2/cors.production.example.json`, com o domínio real.
- [ ] **6. Segredos de desenvolvimento:** `AUTH_DEV_LOG_SECRETS` ausente ou `false` (o boot de produção recusa `true`).
- [ ] **7. E-mails de conta:** `EMAIL_PAYLOAD_ENCRYPTION_KEY` (e `EMAIL_PAYLOAD_ENCRYPTION_KEY_ID`) definida, porque os e-mails de redefinição e de código são cifrados na outbox; `EMAIL_ACCOUNT_DAILY_LIMIT` revisado para o volume esperado (padrão 500 por dia).
- [ ] **8. `JWT_SECRET`:** definido e estável. Trocá-lo invalida todas as sessões e os códigos de cadastro pendentes (a chave HKDF do código deriva dele).
- [ ] **9. Frontend:** imagem `web` construída com `WEB_BUILD_TARGET=production` (padrão); o container sobe sem erro do entrypoint; `curl -sI` na raiz mostra a CSP com as origens reais, `nosniff`, `no-referrer` e a `Permissions-Policy`.
- [ ] **10. Migrações aplicadas na ordem** com `npm run db:migrate`: a 0075 (funcionalidade alheia, já no journal antes deste plano) e as deste plano, 0076 (E2, remove `invitation_request_limits`), 0077 (E3, `auth_version` e `password_changed_at`), 0078 (E4, e-mails sem empresa e `password_reset_tokens`) 0079 (E5, `signup_requests`, backfill e `email_verified_at` NOT NULL) e 0080 (E5, `ticket_hash`; apaga pendências de cadastro em aberto). Fazer backup antes da 0079, a única com backfill e NOT NULL.
- [ ] **11. Roteiro manual em produção:** cadastro com código; redefinição de senha pelo link do e-mail; troca de senha (com o aviso por e-mail); "encerrar sessões nos outros dispositivos"; convite para pessoa nova e para conta existente; PDF da NFS-e em nova aba; upload de avatar e de logo; QR do Nero; downloads de CSV e PDF; nenhuma mensagem "Content Security Policy" no console.

---

## Correções durante a implementação

Registro das decisões tomadas depois da revisão de cada etapa. Prevalecem sobre o texto original das tarefas citadas.

### E1 (revisão de 09/12/2026)

**C-E1.1 [Planejamento] Rejeições do roteador com os cabeçalhos da E1.3** (E1.T3, E1.T5, E1.T6). `respondToRouterError` (`common/public-routes.ts`) escreve direto no `ServerResponse`, antes de qualquer hook, e os 400/414 do roteador saíam sem `nosniff`, `no-referrer` e CSP.
- `security-headers.ts` exporta `baseSecurityHeaders(options): Record<string, string>` com os cabeçalhos fixos (nosniff, no-referrer, `API_CSP` e, só em produção com `API_ORIGIN` https, `API_HSTS`). `registerSecurityHeaders` calcula o conjunto uma vez e, no `onSend`, pula só a CSP na exceção de `/docs` fora de produção.
- `public-routes.ts`: o `writeHead` de `respondToRouterError` passa a espalhar `baseSecurityHeaders(securityHeadersOptions())` antes de `Content-Type`/`Content-Length`. `publicRouterOptions` continua constante; o `no-store` do ramo público continua; as rejeições privadas não ganham `no-store`.
- Teste em `security-headers.test.ts`, `describe('rejeições do roteador (Spec E1.3: todas as respostas)')`, com `vi.stubEnv` e `afterEach(() => vi.unstubAllEnvs())`, sobre `fastify({ routerOptions: publicRouterOptions })` + `registerSecurityHeaders(app, securityHeadersOptions())` e rotas `/x/:id` e `/public/x/:id`: 400 (`/x/%E0%A4%A`) e 414 (parâmetro com 101 caracteres) com os três cabeçalhos e sem HSTS em desenvolvimento; HSTS no 400 em produção com https; `/public/x/%E0%A4%A` com `no-store` e os três cabeçalhos. Rodar junto `public-request-privacy.test.ts` e `public-forms-http.test.ts`.
- Checklist da E1.T6: "cabeçalhos em todas as respostas, inclusive rejeições do roteador (400 e 414)".

**C-E1.2 [Implementação] Prefixos comparados com a URL crua.** `/%61uth/me` escapava do `no-store`. O caminho passa a vir de `request.routeOptions?.url` e, sem rota casada, do caminho decodificado; `/docs` é comparado por segmento exato (`/docs`, `/docs/…`, `/docs-json`). Teste: `inject` de `/%61uth/login` com `cache-control: no-store`.

**C-E1.3 [Planejamento] `TRUST_PROXY` no Compose** (E1.T6). Só no serviço `api` (o worker não serve HTTP nem lê a variável): `TRUST_PROXY: ${TRUST_PROXY:-}` logo depois de `NODE_ENV`. `.env.example:7` vira:

```
# IPs ou CIDRs explícitos dos proxies confiáveis, separados por vírgula. Fora de produção, vazio desliga.
# Em produção é obrigatório: a lista do proxy reverso, ou false se a API recebe conexões diretas (vazio impede a subida).
```

Verificação: `docker compose --profile full config api | grep TRUST_PROXY` e o mesmo com `TRUST_PROXY=10.0.0.0/8`.

Adendo ao mapa: `backend/src/common/public-routes.ts`, `compose.yaml` e `.env.example` também são alterados na E1.

### E2 (revisão de 09/12/2026)

E2 aprovada pelo Revisor. Desvio aprovado: em `backend/tests/nfse-production.test.ts:837`, `t.migrate(t.pending() - 7)` virou `t.migrate(69)` (0000 a 0068), no padrão absoluto dos demais testes de migração.

**C-E2.1 (afeta E3.T1: novo Step 3c e o Step 4).** A 0077 acrescenta `users.auth_version`, e `tests/nfse-production.test.ts`, teste "migração 0069", para na 0068 e semeia `users` pelo Drizzle (`createWorld`, `tests/nfse-fixtures.ts:52`), que lista todas as colunas do schema atual. Sem ajuste, o teste falha com `column "auth_version" does not exist`. Na E4 e na E5 o problema não se repete: elas não acrescentam colunas a tabelas semeadas por esse teste ou pelos outros quatro da lista.

**Step 3c (E3.T1), logo depois do Step 3b.** Em `backend/tests/nfse-production.test.ts`, no teste `limpa sales.fiscal_series_id e cria os índices parciais da trava`:
- no comentário, troque `(colunas da 0072 e da 0074, permissão da 0072)` por `(colunas da 0072, da 0074 e da 0077, permissão da 0072)`;
- depois de ``await t.db.execute(sql`ALTER TABLE companies ADD COLUMN simples_total_tax_percent numeric(4,2)`);``, acrescente ``await t.db.execute(sql`ALTER TABLE users ADD COLUMN auth_version integer DEFAULT 1 NOT NULL`);``;
- depois de ``await t.db.execute(sql`ALTER TABLE companies DROP COLUMN simples_total_tax_percent`);``, acrescente ``await t.db.execute(sql`ALTER TABLE users DROP COLUMN auth_version`);``.

**Step 4 (E3.T1):** acrescente `tests/nfse-production.test.ts` à lista do `npx vitest run`. Expected: PASS.

**Adendo ao mapa:** `backend/tests/nfse-production.test.ts` (E2: `t.migrate(69)`; E3.T1: coluna `users.auth_version` provisória no teste da 0069).

**C-E2.2 (afeta a E3: novo Step 0 da E3.T1, antes de qualquer mudança).** `backend/vitest.config.ts` só define `hookTimeout`. Com a suíte em paralelo, testes de integração antigos (`nfse-sale-auto-cancel`, `nfse-production`) levam de 3,5 a 5,05 s e estouram o `testTimeout` padrão de 5 s em parte das rodadas. Essa fragilidade já existia antes do plano e não é regressão da E2, mas torna instável o critério "suíte verde".

**Step 0 (E3.T1).** Substitua o conteúdo de `backend/vitest.config.ts` por:
```ts
import { defineConfig } from 'vitest/config';

// Os testes de integração criam e apagam bancos temporários; com a suíte em paralelo o DROP DATABASE passa de 10 s.
// Pelo mesmo motivo, testes de integração antigos (nfse-*, nero-*) passam de 5 s sob carga. 30 s evita o falso
// vermelho sem esconder travamento: um teste preso ainda falha. Testes com timeout próprio mantêm o seu.
export default defineConfig({ test: { hookTimeout: 60_000, testTimeout: 30_000 } });
```
Run (raiz): `npm run backend:test`, três vezes seguidas. Expected: nenhuma falha `Test timed out in 5000ms`. Se algum teste estourar os 30 s, é problema real: registre o teste e a duração no relatório e não aumente o limite.

**Adendo ao mapa:** `backend/vitest.config.ts` (E3.T1, Step 0: `testTimeout` global).

### E3 (revisão de 09/12/2026)

E3 e X1 reprovadas na primeira revisão por falha de desenho (token emitido depois do incremento sobrevivia à revogação). Decisões do Arquiteto abaixo; a Spec E3.2 foi ajustada no texto técnico, sem mudar requisito de negócio.

#### C-E3.1 [Importante]: a versão emitida é a versão validada; a revogação confere a versão que autenticou a requisição

**Decisão: a proposta (a) do Revisor, ampliada.** A (b) (`FOR SHARE` em `users` no refresh) foi descartada: inverte a ordem dos locks em relação a `revokeAllAndBump` (risco de 40P01) e não resolve o login.

**Causa.** `issueTokens` relia `users.auth_version` no momento da emissão. Um fluxo que validou o estado antigo (refresh da sessão órfã; login com a senha antiga, durante o scrypt) emitia na versão nova, e o token atrasado era promovido. A Spec E3.2 dizia "`ver` lido na mesma transação da emissão"; a regra correta é "**`ver` = a versão que o fluxo validou**".

**Mesma classe, encontrada ao conferir os chamadores.** `revokeOtherSessions` e `changePassword` incrementavam a versão sem conferir a versão do token que autenticou a requisição. O `AccessGuard` valida o token antes da transação. Exemplo: um dispositivo com sessão roubada dispara "encerrar sessões" logo antes de a vítima trocar a senha; a transação dele roda depois, incrementa de novo e emite tokens novos para ele. A sessão roubada sobrevive à troca de senha. Correção: `revokeAllAndBump(tx, userId, expectedVersion)` faz o UPDATE só com `auth_version = expectedVersion`; sem linha, 401. A redefinição (E4) passa `null`, porque não há sessão: o link prova o e-mail.

**Requisito de negócio: não muda.** É a garantia da Spec 5.2.9 e do critério 7.3 da E3. Muda só o texto técnico da Spec E3.2: trocar "`ver` lido na mesma transação da emissão" por "`ver` é a versão validada pelo fluxo (a da sessão no refresh, a lida junto com a credencial no login, a devolvida por `revokeAllAndBump` na troca e no encerramento); `revokeAllAndBump` só incrementa se a versão atual for a do token que autenticou a requisição". O coordenador salva a Spec.

**Contratos novos** (substituem os da E3.T2 e a linha `AuthService` da "Consistência de nomes"):
- `verifyAccess(token): Promise<{ userId: string; authVersion: number }>`. O `AccessGuard` grava `request.userId` e `request.authVersion`; `RequestContext` ganha `authVersion?: number`.
- `issueTokens(userId, authVersion, tx = db)`: a versão é obrigatória e não é relida. O tipo do `tx` passa a `Pick<DatabaseService['db'], 'insert'>`.
- `revokeAllAndBump(tx, userId, expectedVersion: number | null): Promise<number>`.
- `revokeOtherSessions(userId, authVersion)` e `PasswordChangeService.changePassword(userId, authVersion, input)`.

**Afeta (código já implementado da E3 e trechos do Plan):**

1. `backend/src/auth/auth.service.ts` (E3.T2):
   - `issueTokens`: corpo novo, abaixo.
   - `login`: a última linha passa a usar `this.issueTokens(record.user.id, record.user.authVersion)`, com o comentário `// C-E3.1: versão lida com a credencial, antes do scrypt; uma troca concluída durante o scrypt deixa este token velho.`
   - `refresh`: `return this.issueTokens(user.id, session.authVersion, tx);`.
   - `verifyAccess`: devolve `{ userId: payload.sub, authVersion: payload.ver }`, com o tipo de retorno acima.
   - `revokeAllAndBump`: corpo novo, abaixo.
   - `revokeOtherSessions`: corpo novo, abaixo.
   - `register` (existe até a E5.T3): o `return` da transação inclui `authVersion: user.authVersion`, e a emissão passa a ser `const { authVersion, ...result } = await …transaction(…); return { ...result, ...(await this.issueTokens(result.user.id, authVersion)) };`.
2. `backend/src/auth/access.guard.ts` (E3.T2): `const access = await this.auth.verifyAccess(token); request.userId = access.userId; request.authVersion = access.authVersion;` e `authVersion?: number` no tipo `RequestContext`.
3. `backend/src/account-access/password-change.service.ts` (E3.T3): assinatura `changePassword(userId: string, authVersion: number, input: …)`. Na transação, troque as duas últimas linhas por `const version = await this.auth.revokeAllAndBump(tx, userId, authVersion);` e `return this.auth.issueTokens(userId, version, tx);`.
4. `backend/src/account-access/account-access.controller.ts` (E3.T3, E3.T4): `this.passwords.changePassword(request.userId!, request.authVersion!, input)` e `this.auth.revokeOtherSessions(request.userId!, request.authVersion!)`.
5. `backend/src/users/users.service.ts:296` (fora do mapa, E3.T2): `issueTokens(created.id, tx)` → `issueTokens(created.id, created.authVersion, tx)`.
6. **E4.T7** (Plan, método `confirm`): `await this.auth.revokeAllAndBump(tx, user.id)` → `await this.auth.revokeAllAndBump(tx, user.id, null)`, com o comentário `// Sem sessão: quem tem o link provou o e-mail; não há versão autenticada a conferir.`
7. **E4.T8** (Plan, novo `changePassword`): a assinatura ganha `authVersion: number` como 2º parâmetro. `const version = await this.auth.revokeAllAndBump(tx, userId);` → `const version = await this.auth.revokeAllAndBump(tx, userId, authVersion);`. `return this.auth.issueTokens(userId, tx);` → `return this.auth.issueTokens(userId, version, tx);`.
8. **E5.T6** (Plan, `verify`): `const tokens = await this.auth.issueTokens(user.id, tx);` → `const tokens = await this.auth.issueTokens(user.id, user.authVersion, tx);`. O usuário acabou de ser inserido na mesma transação; `returning()` traz a versão inicial.
9. **E5.T3:** o `register` antigo sai como planejado; nenhuma mudança além do item 1.
10. **Testes:**
    - `tests/helpers/auth-test-kit.ts` ganha `issueTokensAtCurrentVersion` (abaixo). As 28 chamadas de teste `auth.issueTokens(X)` e `app.get(AuthService).issueTokens(X)` passam a `issueTokensAtCurrentVersion(app, X)`. Arquivos: `account-access`, `accountant-xml-delivery`, `auth-sessions`, `crm-form-listing`, `crm-forms-routes`, `crm-forms-schema`, `form-submission-concurrency`, `invitation-throttle-characterization`, `nero-sales-fixture`, `nfse-xml-export`, `user-rate-limits` e `users-service-characterization`. Os trechos do Plan que chamam `auth.issueTokens(...)` em testes da E4 e da E5 seguem a mesma troca.
    - `tests/auth-sessions.test.ts:54`: `revokeAllAndBump(tx, userId)` → `revokeAllAndBump(tx, userId, null)`.
    - `tests/account-access.test.ts:136`: `service.changePassword(user.userId, { … })` → `service.changePassword(user.userId, 1, { … })`.
    - `tests/security-boundaries-characterization.test.ts`: os seis `mockResolvedValue(USER_ID)` de `verifyAccess` passam a `mockResolvedValue({ userId: USER_ID, authVersion: 1 })`. O comportamento caracterizado não muda.

`AuthService`, corpos novos:

```ts
  /**
   * Spec Endurecimento E3.2 (C-E3.1): emite na versão que o fluxo VALIDOU, nunca na lida agora.
   * Reler a versão na emissão promoveria um token atrasado (refresh ou login concorrentes com uma revogação).
   * Com a versão validada, o token atrasado nasce velho e é recusado por verifyAccess e por refresh.
   */
  async issueTokens(userId: string, authVersion: number, tx: Pick<DatabaseService['db'], 'insert'> = this.database.db) {
    const accessToken = await new SignJWT({ ver: authVersion }).setProtectedHeader({ alg: 'HS256' }).setSubject(userId)
      .setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime(`${ACCESS_SECONDS}s`).sign(this.jwtKey);
    const refreshToken = randomBytes(48).toString('base64url');
    await tx.insert(authSessions).values({
      userId, tokenHash: this.hashToken(refreshToken), expiresAt: new Date(Date.now() + REFRESH_DAYS * 86400_000), authVersion,
    });
    return { accessToken, refreshToken, expiresIn: ACCESS_SECONDS };
  }

  /**
   * Spec Endurecimento E3.2: primitiva única de revogação, dentro da transação do chamador; devolve a nova versão.
   * C-E3.1: com `expectedVersion`, só incrementa se a versão atual for a do token que autenticou a requisição.
   * Outra revogação confirmada depois da autenticação faz o UPDATE não achar a linha: 401, sem incremento.
   * `null` só na redefinição por link (não há sessão).
   */
  async revokeAllAndBump(tx: AuthTx, userId: string, expectedVersion: number | null): Promise<number> {
    const [user] = await tx.update(users).set({ authVersion: sql`${users.authVersion} + 1`, updatedAt: new Date() })
      .where(expectedVersion === null ? eq(users.id, userId) : and(eq(users.id, userId), eq(users.authVersion, expectedVersion)))
      .returning({ authVersion: users.authVersion });
    if (!user) throw new UnauthorizedException('Sessão inválida ou expirada');
    await tx.update(authSessions).set({ revokedAt: new Date() })
      .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
    return user.authVersion;
  }

  /** Spec Endurecimento E3.4: encerra todas as sessões e emite tokens novos só para o dispositivo atual. */
  async revokeOtherSessions(userId: string, authVersion: number) {
    const tokens = await this.database.db.transaction(async (tx) => {
      const version = await this.revokeAllAndBump(tx, userId, authVersion);
      return this.issueTokens(userId, version, tx);
    });
    this.logger.log({ event: 'sessions_revoked', userId, reason: 'revoke_others' });
    return { status: 'SESSIONS_REVOKED' as const, ...tokens };
  }
```

Na troca de senha, o UPDATE condicional roda depois do `SELECT … FOR UPDATE` e da conferência do hash. Um 401 ali desfaz a troca da credencial, porque está na mesma transação. Duas trocas simultâneas continuam terminando em 409 `PASSWORD_CHANGED_CONCURRENTLY`, porque a conferência do hash vem antes.

`tests/helpers/auth-test-kit.ts`: troque `import type { AuthService }` por `import { AuthService }` e acrescente `import { eq } from 'drizzle-orm';` e `import { DatabaseService } from '../../src/database/database.module.js';`. Ao final do arquivo:

```ts
/** Tokens na versão atual do usuário. Em produção a versão é sempre a validada pelo fluxo (C-E3.1); nos testes, a atual. */
export async function issueTokensAtCurrentVersion(app: NestFastifyApplication, userId: string) {
  const { db } = app.get(DatabaseService);
  const [user] = await db.select({ authVersion: s.users.authVersion }).from(s.users).where(eq(s.users.id, userId)).limit(1);
  if (!user) throw new Error(`Usuário de teste inexistente: ${userId}`);
  return app.get(AuthService).issueTokens(userId, user.authVersion);
}
```

**Testes de regressão** (em `tests/account-access.test.ts`, num `describe` novo ao final). Acrescente `UnauthorizedException` ao import de `@nestjs/common`, e `issueTokensAtCurrentVersion` ao import de `./helpers/auth-test-kit.js`. Os dois primeiros reproduzem os cenários do Revisor com barreiras determinísticas e falham com o código anterior (token com `ver=2`, aceito). O terceiro cobre a revogação condicionada.

```ts
describe('versão emitida = versão validada (C-E3.1, Spec 5.2.9)', () => {
  /** Barreira aberta de fora: ordena dois fluxos concorrentes sem depender de tempo. */
  function gate() {
    let open!: () => void;
    const opened = new Promise<void>((resolve) => { open = resolve; });
    return { open, opened };
  }

  it('refresh concorrente com revoke-others: o token emitido depois do commit nasce velho e é recusado', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const bumped = gate(); const release = gate();
    const revoking = env.db.transaction(async (tx) => {
      await auth.revokeAllAndBump(tx, user.userId, 1);
      bumped.open();
      await release.opened;
    });
    await bumped.opened;
    // Sessão órfã: gravada depois do UPDATE de sessões da revogação, ainda na versão 1 (Spec E3.2 aceita a órfã que não renova).
    const orphan = await auth.issueTokens(user.userId, 1);
    const validated = gate(); const committed = gate();
    const original = auth.issueTokens.bind(auth);
    vi.spyOn(auth, 'issueTokens').mockImplementationOnce(async (...args) => {
      validated.open();
      await committed.opened;
      return original(...args);
    });
    const renewing = refresh(orphan.refreshToken);
    await validated.opened; // o refresh validou a órfã contra a versão 1, com a revogação ainda sem commit
    release.open();
    await revoking; // versão 2 confirmada antes da emissão
    committed.open();
    const renewed = await renewing;
    expect(renewed.statusCode).toBe(200);
    const tokens = renewed.json<Tokens>();
    expect(decodeJwt(tokens.accessToken).ver).toBe(1);
    expect((await me(tokens.accessToken)).statusCode).toBe(401);
    expect((await refresh(tokens.refreshToken)).statusCode).toBe(401);
    expect(await authVersionOf(user.userId)).toBe(2);
  }, 60_000);

  it('login com a senha antiga concorrente com a troca de senha: o token do login nasce velho e é recusado', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const checking = gate(); const changed = gate();
    const original = auth.passwordMatches.bind(auth);
    // Só a 1ª chamada (a do login) espera; a conferência da senha atual dentro da troca usa a implementação real.
    vi.spyOn(auth, 'passwordMatches').mockImplementationOnce(async (password, stored) => {
      checking.open();
      await changed.opened;
      return original(password, stored);
    });
    const loggingIn = loginRequest(app, nextIp(), user.email, user.password);
    await checking.opened; // o login já leu credencial e versão e está no scrypt
    await app.get(PasswordChangeService).changePassword(user.userId, 1, { currentPassword: user.password, newPassword: NEW_PASSWORD });
    changed.open();
    const login = await loggingIn;
    expect(login.statusCode).toBe(200);
    const tokens = login.json<Tokens>();
    expect(decodeJwt(tokens.accessToken).ver).toBe(1);
    expect((await me(tokens.accessToken)).statusCode).toBe(401);
    expect((await refresh(tokens.refreshToken)).statusCode).toBe(401);
  }, 60_000);

  it('revoke-others e troca de senha autenticados antes de outra revogação: 401, sem incremento e sem trocar a senha', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    await env.db.transaction((tx) => auth.revokeAllAndBump(tx, user.userId, 1)); // a outra revogação, já confirmada
    await expect(auth.revokeOtherSessions(user.userId, 1)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(app.get(PasswordChangeService).changePassword(user.userId, 1, { currentPassword: user.password, newPassword: NEW_PASSWORD }))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(await authVersionOf(user.userId)).toBe(2);
    expect((await credentialOf(user.userId)).passwordChangedAt).toBeNull();
    expect(await auth.passwordMatches(user.password, (await credentialOf(user.userId)).passwordHash)).toBe(true);
  });
});
```

A partir da E4.T8, o `changePassword` enfileira `PASSWORD_CHANGED`. O `beforeAll` deste arquivo já recebe `stubAccountEmailEnv` na E4.T8, então os testes acima continuam válidos.

**Steps** (nova tarefa de correção, antes de reenviar a E3 ao Revisor):
1. Escrever os três testes. Run (em `backend/`): `npx vitest run tests/account-access.test.ts -t "C-E3.1"`. Expected: FAIL. Os dois primeiros falham por `ver` 2 e `me` 200 (no código anterior, também na compilação, pela assinatura nova); o terceiro falha porque o incremento acontece.
2. Aplicar os itens 1 a 5 e 10. Run (raiz): `npm run backend:typecheck`. Expected: sem erros; o compilador aponta qualquer chamada de `issueTokens` ou `revokeAllAndBump` sem a versão.
3. Run (em `backend/`): `npx vitest run tests/account-access.test.ts tests/auth-sessions.test.ts tests/security-boundaries-characterization.test.ts tests/auth-login-throttle.test.ts`. Expected: PASS.
4. Run (raiz): `npm run backend:test`. Expected: verde.
5. Run (raiz): `grep -rn "issueTokens(\|revokeAllAndBump(" backend/src`. Expected: toda chamada passa a versão (ou `null`, só na redefinição da E4).
6. Os itens 6 a 8 são aplicados no Plan agora e implementados nas etapas E4 e E5.

#### C-E3.2 [Menor]: "40 logins simultâneos" falhava por esgotamento de conexões, não por corrida (afeta E2.T6 e `tests/helpers/crm-test-env.ts`)

**Decisão:** entram as duas medidas, (i) e (ii).
- **(i)** O teste passa a conferir o histograma inteiro. Um 500 por falta de conexão aparece como falha explícita, em vez de "menos 429".
- **(ii)** O pool dos bancos de teste cai de 20 para 10 conexões. A suíte roda arquivos em paralelo contra um Postgres de desenvolvimento com `max_connections=100`; 10 já é o valor de `crm-status-automation.test.ts`. Com o pool menor, as consultas excedentes esperam na fila do driver e não falham.

Descartados:
- subir `max_connections`: muda o ambiente de cada desenvolvedor e não o repositório;
- limitar os workers do Vitest: deixa a suíte inteira mais lenta para resolver um pico local.

O limitador não muda: está correto e falha fechado.

- `backend/tests/auth-login-throttle.test.ts`, teste `concorrência: 40 logins simultâneos…`: troque as duas linhas `expect(responses.filter(…429…))` e `expect(responses.filter(…401…))` por:
  ```ts
    const statuses = responses.reduce<Record<number, number>>((count, r) => ({ ...count, [r.statusCode]: (count[r.statusCode] ?? 0) + 1 }), {});
    // Histograma completo: um 500 (banco saturado) aparece como falha explícita, não como "menos 429".
    expect(statuses).toEqual({ 401: 30, 429: 10 });
  ```
- `backend/tests/helpers/crm-test-env.ts:38`: `postgres(url.toString(), { max: 20, onnotice: () => {} })` → `postgres(url.toString(), { max: 10, onnotice: () => {} })`, com o comentário `// 10 por banco: a suíte roda arquivos em paralelo contra um Postgres com max_connections=100; o excedente espera na fila do driver.`
- Verificação: `npm run backend:test` (raiz), três vezes seguidas. Expected: verde, sem `too many clients` e sem timeout. Se algum teste travar por precisar de mais de 10 conexões ao mesmo tempo, registre o teste e devolva ao Arquiteto; não volte a 20 sem decisão.

#### C-E3.3 [Menor]: registro do desvio em `tests/crm-forms-schema.test.ts` (afeta E3.T1, Step 3c)

Acrescentar à E3.T1, junto do Step 3c da C-E2.1:

> O teste `salva pela API as permissões de Formulários…` emite token num banco parado na 0055. Antes do `createHttpApp`, ele cria as colunas provisórias `users.auth_version` e `auth_sessions.auth_version` (`integer DEFAULT 1 NOT NULL`, com `sql` importado de `drizzle-orm`), no mesmo padrão de `nfse-production.test.ts`. É o único teste de migração antiga que emite token. Com a C-E3.1, as duas colunas continuam necessárias: o `verifyAccess` lê `users.auth_version` e o `issueTokens` grava `auth_sessions.auth_version`.

Adendo ao mapa: `backend/tests/crm-forms-schema.test.ts` (E3.T1: colunas provisórias de `auth_version`).

#### C-E3.4: desvio aceito em `tests/account-access.test.ts` (afeta E3.T4)

> No teste `corrida com refresh…`, a asserção final conta só as sessões ativas na versão atual (`active.filter((session) => session.authVersion === currentVersion)` com tamanho 1). Um refresh que grava a sessão antes do incremento, sem ser alcançado pelo UPDATE de sessões da revogação, deixa uma linha órfã na versão antiga, sem `revoked_at`. A Spec E3.2 aceita a órfã porque access e refresh a recusam. Depois da C-E3.1, a órfã também não consegue promover o token renovado (teste "refresh concorrente com revoke-others"). A limpeza de sessões vencidas a remove no prazo normal.

#### C-E3.5 [Menor]: timeout no refresh serializado da X1 (afeta X1)

**Decisão: entra.** Sem timeout, um `fetch` de refresh pendurado segura o `navigator.locks` e trava a renovação de todas as abas. Um refresh que falha já segue o caminho de "refresh recusado" (`request` relança o 401 original e a aplicação volta à tela de acesso), então o timeout não cria estado novo.

Em `frontend/src/api/client.ts`, na função `refreshSession`:
- acima dela, acrescente `const REFRESH_TIMEOUT_MS = 15_000;`, com o comentário `// X1: um refresh pendurado seguraria o lock de todas as abas.`;
- no `fetch` de `/auth/refresh`, acrescente `signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS)` às opções.

Limitação aceita: se o servidor rotacionou a sessão e a resposta chegou depois dos 15 s, o cookie novo se perde e a pessoa entra de novo. É o mesmo resultado de uma queda de rede no meio do refresh. Teste automatizado: não entra, porque esperar 15 s reais no Playwright é caro e o relógio simulado não garante `AbortSignal.timeout`. A verificação é a revisão de código mais o e2e `refresh-tabs.spec.ts` da X1 continuar verde (`npm run frontend:test:e2e`, com o `frontend:dev` no ar).

#### Nota de ambiente (sem mudança no Plan)

Rodar o npm e o Vitest a partir de `C:\` (caminho com a unidade em maiúscula). Com o cwd em `c:\`, o `vitest` é carregado duas vezes, por causa da diferença de caixa, e falha com "Vitest failed to find the runner". Sugestão: registrar em "Regras do projeto" do Plan.

**Fechamento da E3 (re-revisão de 09/12/2026): ✅ aprovada com a X1.** Mutações confirmaram que os 3 testes da C-E3.1 detectam o defeito real; suíte 3× verde (1157 testes); bloco "Primitiva única" da Spec E3.2 atualizado para o UPDATE condicional. Ambiente: rodar npm/Vitest sempre a partir de `C:\` maiúsculo (com `c:\` o Vitest duplica o módulo e falha com "failed to find the runner").

### E4 (revisão de 09/12/2026)

E4 reprovada na primeira revisão (oráculo de 503 no pedido de redefinição; teste de vencimento que não isolava a validade). Decisões do Arquiteto abaixo. Spec atualizada: 7.2 item 1 e convenção do log `account_email_dev_secret_logged`.

#### C-E4.1 [Importante]: configuração de e-mail de conta conferida antes do ramo, para todos; falha de boot em produção

**Decisão: (a) e (b) juntas.** A (a) garante a resposta uniforme mesmo com configuração errada (é ela que fecha o oráculo). A (b) faz a configuração errada aparecer no deploy, e não no primeiro pedido.

**Requisito de negócio: não muda.** É a Spec E4.1 ("503 vale igual para todos os ramos") e o critério 7.3 "Resposta uniforme".

1. **`backend/src/emails/emails.service.ts`, `assertAccountEmailAvailable` (E4.T5).** Passa a conferir, depois do `EMAIL_DISABLED` e antes da contagem do teto:
   - `WEB_ORIGIN`: sempre, porque o link é montado em qualquer ambiente;
   - a chave de cifra: quando o envio de fato grava (`c.enabled || c.production`). Fora de produção, com o envio desligado, o e-mail é pulado antes da cifra, e o fluxo de desenvolvimento com `AUTH_DEV_LOG_SECRETS` continua sem chave.
   - Os dois casos respondem o mesmo 503 do teto e registram o motivo só no log.

   ```ts
  /** Spec Endurecimento E4.1 (C-E4.1): 503 igual para todos os ramos, conferido antes de consultar a pessoa. */
  async assertAccountEmailAvailable(db: Pick<DatabaseService['db'], 'select'> = this.database.db) {
    const c = this.provider.config;
    if (!c.enabled && c.production) throw new ServiceUnavailableException({ code: 'EMAIL_DISABLED', message: 'Envio de e-mails ainda não ativado' });
    if (!webOrigin()) {
      this.logger.error({ event: 'account_email_misconfigured', reason: 'web_origin' });
      throw accountEmailUnavailable();
    }
    if (c.enabled || c.production) {
      try { this.payloads.requireKey(); } catch {
        this.logger.error({ event: 'account_email_misconfigured', reason: 'payload_key' });
        throw accountEmailUnavailable();
      }
    }
    const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
    const [usage] = await db.select({ value: count() }).from(emailMessages).where(and(isNull(emailMessages.companyId), gte(emailMessages.createdAt, dayStart)));
    if (usage.value >= c.accountDailyLimit) throw accountEmailUnavailable();
  }
   ```

   No topo do arquivo, junto dos imports (o `webOrigin` vem de `../common/web-origin.js`, que o arquivo já usa no convite):

   ```ts
/** Spec Endurecimento E4.1: corpo único do 503 de e-mail de conta (teto, chave ou origem). */
export const accountEmailUnavailable = () => new ServiceUnavailableException({ code: 'EMAIL_TEMPORARILY_UNAVAILABLE', message: 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.' });
   ```

2. **`backend/src/account-access/account-emails.ts`, `requireWebOrigin` (E4.T5).** Troque `throw new ServiceUnavailableException('WEB_ORIGIN inválido para e-mails de conta')` por `throw accountEmailUnavailable()`, importado de `../emails/emails.service.js`. Se uma origem inválida ainda chegar ali, o corpo é o mesmo.

3. **Borda do teto, o risco apontado pelo Revisor (E4.T6).** A pré-checagem roda fora do advisory lock. Perto do teto, a checagem dentro do lock (em `enqueueAccountEmailInTx`) pode recusar o ramo existente enquanto o inexistente recebe 202. Decisão: no ramo existente, o 503 de teto dentro da transação é absorvido. A transação é desfeita (sem token), o log registra `password_reset_dropped` e a resposta é o mesmo 202. No `request` de `password-reset.service.ts`, troque o `catch` por:

   ```ts
    } catch (error) {
      // Pedido concorrente venceu pelo índice de token ativo; o e-mail dele já está na fila (Spec E4.3).
      if (violatedConstraint(error) === 'password_reset_tokens_active_user_uq') { this.logger.log({ event: 'password_reset_requested', found: true }); return; }
      // C-E4.1: o teto foi atingido entre a pré-checagem e o lock. O ramo inexistente já respondeu 202; este também, sem token.
      if (error instanceof ServiceUnavailableException && emailErrorCode(error) === 'EMAIL_TEMPORARILY_UNAVAILABLE') {
        this.logger.warn({ event: 'password_reset_dropped', reason: 'account_daily_limit' });
        return;
      }
      throw error;
    }
   ```

   Antes de usar `emailErrorCode`, confira a assinatura em `emails.service.ts`: `account-emails.ts` já o importa de lá. Se ele não receber a exceção, compare `error.getResponse()` com o `code`.

   **Risco residual aceito:** o próprio teto global é um canal lateral na borda. Um pedido para uma conta existente consome uma unidade e o seguinte pode receber 503. Explorar isso exige levar o teto de 500 por dia ao limite por muitos IPs (o limite por e-mail é 3 por hora e o por IP é 10 por hora), o que já é uma negação de serviço visível. Entra em Riscos residuais.

4. **Boot em produção (b): `backend/src/emails/emails.config.ts` (E4.T5).** Depois da checagem de `AUTH_DEV_LOG_SECRETS`:

   ```ts
  // C-E4.1: em produção com envio ligado, os e-mails de conta exigem chave de cifra e WEB_ORIGIN válidos; sem eles, API e worker não sobem.
  if (enabled && production) {
    if (Buffer.from(env.EMAIL_PAYLOAD_ENCRYPTION_KEY ?? '', 'base64').length !== 32) throw new Error('Em produção com e-mails ativos, defina EMAIL_PAYLOAD_ENCRYPTION_KEY (32 bytes em base64)');
    if (!webOrigin(env)) throw new Error('Em produção com e-mails ativos, defina WEB_ORIGIN com https');
  }
   ```

   `backend/src/common/web-origin.ts`: `webOrigin()` passa a `webOrigin(env: NodeJS.ProcessEnv = process.env)` e lê `env.WEB_ORIGIN` e `env.NODE_ENV`. Os chamadores atuais não mudam. Se algum teste montar `emailConfig` com produção e envio ligado sem chave ou origem, ele passa a incluí-las.

5. **E5 (plano, sem código novo).**
   - `register` e `resend` já chamam `assertAccountEmailAvailable` antes do ramo (E5.T4 e E5.T5), então herdam a conferência de chave e origem.
   - No cadastro, os dois ramos enfileiram, então a borda do teto é simétrica.
   - **E5.T5:** no ramo do reenvio com pendência, aplicar o mesmo tratamento do item 3. Absorver o 503 de teto com `this.logger.warn({ event: 'signup_code_dropped', reason: 'account_daily_limit' })` e responder o 202 de sempre, porque o ramo sem pendência não enfileira nada.

**Testes**

`tests/password-reset.test.ts`, novo `describe('C-E4.1: e-mail de conta mal configurado ou no teto')`. Importe `EmailPayloadService` se ainda não estiver importado e `ServiceUnavailableException` de `@nestjs/common`.

```ts
describe('C-E4.1: e-mail de conta mal configurado ou no teto', () => {
  async function expectSameAnswer(userId: string, email: string) {
    const existing = await requestReset(email);
    const unknown = await requestReset(`${randomUUID()}@example.test`);
    expect(existing.statusCode).toBe(unknown.statusCode);
    expect(existing.json()).toEqual(unknown.json());
    expect(await tokensOf(userId)).toHaveLength(0);
    return existing;
  }

  it('sem chave de cifra: 503 idêntico para conta existente e inexistente, sem token', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    vi.spyOn(app.get(EmailPayloadService), 'requireKey').mockImplementation(() => { throw new ServiceUnavailableException('Proteção de convites não configurada'); });
    const response = await expectSameAnswer(user.userId, user.email);
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: 'EMAIL_TEMPORARILY_UNAVAILABLE' });
  });

  it('com WEB_ORIGIN inválido: 503 idêntico para conta existente e inexistente, sem token', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    vi.stubEnv('WEB_ORIGIN', 'http://gestaonf.example.test'); // http fora de localhost: inválido
    try {
      const response = await expectSameAnswer(user.userId, user.email);
      expect(response.statusCode).toBe(503);
      expect(response.json()).toMatchObject({ code: 'EMAIL_TEMPORARILY_UNAVAILABLE' });
    } finally {
      vi.stubEnv('WEB_ORIGIN', 'http://localhost:3001'); // valor de stubAccountEmailEnv
    }
  });

  it('teto atingido entre a pré-checagem e o lock: 202 idêntico, sem token e sem e-mail', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    vi.spyOn(app.get(EmailsService), 'enqueueAccountEmailInTx').mockRejectedValueOnce(new ServiceUnavailableException({
      code: 'EMAIL_TEMPORARILY_UNAVAILABLE', message: 'Não foi possível enviar o e-mail agora. Tente novamente mais tarde.',
    }));
    const response = await expectSameAnswer(user.userId, user.email);
    expect(response.statusCode).toBe(202);
    expect(await emailsTo(user.email, 'PASSWORD_RESET')).toHaveLength(0);
  });
});
```

`tests/account-emails.test.ts`, novo teste da checagem de boot, ao lado do teste de `AUTH_DEV_LOG_SECRETS`:

```ts
  it('produção com e-mails ativos exige chave de cifra e WEB_ORIGIN https (C-E4.1)', () => {
    const production = {
      NODE_ENV: 'production', RESEND_ENABLED: 'true', RESEND_TEST_MODE: 'false', RESEND_API_KEY: 're_teste',
      RESEND_FROM: 'GestãoNF <no-reply@gestaonf.com.br>', EMAIL_PAYLOAD_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), WEB_ORIGIN: 'https://app.gestaonf.com.br',
    };
    expect(() => emailConfig(production)).not.toThrow();
    expect(() => emailConfig({ ...production, EMAIL_PAYLOAD_ENCRYPTION_KEY: '' })).toThrow('EMAIL_PAYLOAD_ENCRYPTION_KEY');
    expect(() => emailConfig({ ...production, WEB_ORIGIN: 'http://app.gestaonf.com.br' })).toThrow('WEB_ORIGIN');
    expect(() => emailConfig({ ...production, RESEND_ENABLED: 'false', EMAIL_PAYLOAD_ENCRYPTION_KEY: '' })).not.toThrow();
  });
```

Run (em `backend/`): `npx vitest run tests/password-reset.test.ts tests/account-emails.test.ts tests/email-outbox-characterization.test.ts`. Expected: os quatro testes novos falham antes da correção (503 só para a conta existente; boot sem erro) e passam depois. O restante continua verde.

#### C-E4.2 [Importante]: o teste de token vencido precisa isolar o vencimento (afeta E4.T7, `tests/password-reset.test.ts`)

**Decisão:** o defeito é do Plan. O snippet da E4.T7 misturava "vencido" com "substituído", então o 410 vinha da substituição. Ele vira dois testes: o vencido ganha usuário e pedido próprios, sem pedido posterior, e prova que o token não foi substituído nem consumido antes do confirm. Com isso, a mutação `noexpiry` passa a ser detectada.

No Plan (E4.T7, por volta da linha 4975) e no arquivo, substitua o teste `token vencido, substituído, já usado ou desconhecido: 410 PASSWORD_RESET_INVALID` inteiro por:

```ts
  it('token vencido, sem nenhum pedido depois: 410 e nada muda', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const expired = await resetTokenFor(user.email);
    const expiredHash = createHash('sha256').update(expired).digest('hex');
    await env.db.update(s.passwordResetTokens).set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(s.passwordResetTokens.tokenHash, expiredHash));
    // Isolamento: o único motivo do 410 é a validade (nem substituído, nem consumido).
    const [row] = await env.db.select().from(s.passwordResetTokens).where(eq(s.passwordResetTokens.tokenHash, expiredHash));
    expect(row).toMatchObject({ supersededAt: null, consumedAt: null });
    const response = await confirmReset(expired);
    expect(response.statusCode).toBe(410);
    expect(response.json()).toMatchObject(invalid);
    expect((await userRow(user.userId)).authVersion).toBe(1);
    expect((await loginRequest(app, nextIp(), user.email, user.password)).statusCode).toBe(200);
  });

  it('token substituído, já usado ou desconhecido: 410 PASSWORD_RESET_INVALID', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const superseded = await resetTokenFor(user.email);
    const used = await resetTokenFor(user.email);
    expect((await confirmReset(used)).statusCode).toBe(200);
    for (const token of [superseded, used, 'A'.repeat(43)]) {
      const response = await confirmReset(token);
      expect(response.statusCode).toBe(410);
      expect(response.json()).toMatchObject(invalid);
    }
  });
```

Verificação: rode o arquivo (PASS). Depois, numa cópia local e descartável, retire `sql\`${passwordResetTokens.expiresAt} > now()\`` do `confirm` e rode de novo: o teste "token vencido…" precisa falhar. Volte o código e confirme com `git diff -- backend/src/account-access/password-reset.service.ts` que nada ficou alterado.

#### C-E4.3 [Menor]: troca de senha invalida os links de redefinição pendentes (afeta E4.T8) — APROVADA por Pedro em 09/12/2026; Spec E3.3 já atualizada

**Decisão: entra.** O link existe para recuperar o acesso de quem perdeu a senha. Depois de uma troca autenticada, um link antigo é só um caminho a mais para quem leu o e-mail da vítima. Isso costuma acontecer justamente quando ela troca a senha por suspeita de invasão.

**Muda requisito de negócio, de forma pequena: precisa da confirmação de Pedro.** Regra nova: "a troca de senha invalida os links de redefinição pendentes". Para o usuário, um link pedido antes da troca deixa de funcionar e mostra "Este link é inválido ou expirou. Peça um novo link.". Se Pedro recusar, nada desta correção entra.

Texto novo da Spec, ao final da E3.3 (Trocar senha): "Na mesma transação, os links de redefinição de senha ainda não usados passam a substituídos (`superseded_at`); o despachante cancela os e-mails `PASSWORD_RESET` correspondentes, como já faz com os substituídos (E4.1)."

No `changePassword` da E4.T8 (`password-change.service.ts`), logo depois do `UPDATE` de `userCredentials` e antes de `revokeAllAndBump`:

```ts
      // C-E4.3: a troca de senha invalida os links de redefinição pendentes (o despachante cancela o e-mail deles).
      await tx.update(passwordResetTokens).set({ supersededAt: changedAt })
        .where(and(eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.consumedAt), isNull(passwordResetTokens.supersededAt)));
```

Acrescente `passwordResetTokens` ao import de `@gestaonf/database/schema` e `and`/`isNull` ao de `drizzle-orm`. O ponto único da regra é o `changePassword`. O `revokeAllAndBump` não muda, porque o "encerrar sessões" não deve matar um link de recuperação.

Teste em `tests/password-reset.test.ts`, no `describe` do confirm. Use a assinatura de `changePassword` depois da C-E3.1 e importe `PasswordChangeService`:

```ts
  it('link pedido antes de uma troca de senha deixa de valer (C-E4.3)', async () => {
    const user = await seedUserWithPassword(env.db, auth);
    const token = await resetTokenFor(user.email);
    await app.get(PasswordChangeService).changePassword(user.userId, 1, { currentPassword: user.password, newPassword: NEW_PASSWORD });
    const [row] = await tokensOf(user.userId);
    expect(row.supersededAt).not.toBeNull();
    const response = await confirmReset(token, 'outra-senha-redefinida-2');
    expect(response.statusCode).toBe(410);
    expect(response.json()).toMatchObject(invalid);
    expect((await loginRequest(app, nextIp(), user.email, NEW_PASSWORD)).statusCode).toBe(200);
  });
```

Import novo no teste: `import { PasswordChangeService } from '../src/account-access/password-change.service.js';`. O `tokensOf` (linha 38) já devolve todos os tokens do usuário, inclusive os substituídos. No serviço, hoje só `eq` é importado de `drizzle-orm` (linha 3), e `passwordResetTokens` não vem do schema (linha 2).

#### C-E4.4 [Menor]: desvio aceito no `compose.yaml` e checklist de go-live (afeta E4.T11, mapa e Spec 7.2)

Registro, na E4.T11:

> `compose.yaml`, serviços `api` e `worker`: `EMAIL_ACCOUNT_DAILY_LIMIT: ${EMAIL_ACCOUNT_DAILY_LIMIT:-500}` e `AUTH_DEV_LOG_SECRETS: ${AUTH_DEV_LOG_SECRETS:-false}`. Os dois processos leem `emailConfig()` no boot: a API enfileira e o worker despacha. Confira também se os dois serviços repassam `EMAIL_PAYLOAD_ENCRYPTION_KEY`, `EMAIL_PAYLOAD_ENCRYPTION_KEY_ID` e `WEB_ORIGIN`. Com a C-E4.1, a ausência dessas variáveis em produção com e-mails ativos impede a subida. Acrescente o que faltar, no mesmo padrão `${VAR:-}`.

Adendo ao mapa: `compose.yaml` (E4.T11: variáveis de e-mail de conta nos serviços `api` e `worker`).

**Spec 7.2, item 1, texto novo** (a chave e a origem passam a constar do go-live):

> 1. Domínio verificado no Resend, `RESEND_TEST_MODE=false`, `RESEND_FROM` no domínio próprio e webhook configurado. `EMAIL_PAYLOAD_ENCRYPTION_KEY` (32 bytes em base64) e `EMAIL_PAYLOAD_ENCRYPTION_KEY_ID` definidas na API e no worker; `WEB_ORIGIN` em HTTPS. Com e-mails ativos em produção, a API e o worker não sobem sem elas. `EMAIL_ACCOUNT_DAILY_LIMIT` revisado para o volume esperado.

O checklist de go-live do Plan (seção final, itens 5 e 7) já cita a chave e o `WEB_ORIGIN`. Acrescente ao item 7: "sem elas, com `RESEND_ENABLED=true`, API e worker recusam o boot (C-E4.1)".

#### C-E4.5 [Menor]: link inválido na redefinição, com foco e destino corretos (afeta E4.T10 e a preservação na E5.T8)

**Decisão:** no 410, o foco vai para "Pedir um novo link", que abre o login já no modo "Redefinir senha". O destino atual (o login) obrigava a pessoa a clicar de novo em "Esqueci minha senha". O foco no BODY tira o leitor de tela do lugar. A regra não muda; é só uma correção de interface. O `<Link>` não aceita `autoFocus` do React, então o foco é gerenciado por ref e effect, como já se faz nesta página. O modo inicial vai pelo estado do router e não por query string: não entra na URL, e um F5 não o espalha.

`frontend/src/features/auth/ResetPasswordPage.tsx`:

```tsx
  const newLinkRef = useRef<HTMLAnchorElement>(null);
  // Link inválido: o formulário some; o foco vai para a única ação possível (C-E4.5).
  useEffect(() => { if (invalidLink) newLinkRef.current?.focus(); }, [invalidLink]);
```

(o effect fica depois da linha `const invalidLink = …`; `useEffect` e `useRef` já estão importados). No ramo `invalidLink`, o link fica:

```tsx
<Link ref={newLinkRef} className="button button--secondary" to="/" state={{ authMode: 'forgot' }}>Pedir um novo link</Link>
```

`frontend/src/features/auth/AuthScreen.tsx`: importe `useLocation` de `react-router` e troque o estado inicial do modo. Faça o estreitamento sem `as`, porque `location.state` é `unknown`:

```tsx
  const location = useLocation();
  const requestedMode: unknown = location.state;
  const startInForgot = typeof requestedMode === 'object' && requestedMode !== null
    && 'authMode' in requestedMode && requestedMode.authMode === 'forgot';
  const [mode, setMode] = useState<Mode>(startInForgot ? 'forgot' : 'login');
```

O foco no campo de e-mail já vem do `autoFocus` de `ForgotPasswordForm.tsx:37`. `focusFirstField` não muda. "Voltar", dentro do modo forgot, continua levando ao login.

**E5.T8:** quem reescrever o `AuthScreen` (modo `verify`) precisa manter o `startInForgot` e o `useLocation`. Acrescente ao checklist da E5.T8: "preservar o modo inicial vindo de `location.state.authMode` (C-E4.5)". O e2e abaixo cobre isso.

`frontend/e2e/account-security.spec.ts`, no teste `redefinir com link vencido…`, troque a linha `toBeVisible()` do link e acrescente ao final:

```ts
  const newLink = page.getByRole('link', { name: 'Pedir um novo link' });
  await expect(newLink).toBeFocused();
  await expect(page.getByRole('button', { name: 'Salvar nova senha' })).toHaveCount(0);
  await newLink.click();
  await expect(page.getByRole('heading', { name: 'Redefinir senha' })).toBeVisible();
  await expect(page.getByLabel('E-mail')).toBeFocused();
```

(apague o `toHaveCount(0)` antigo, que estava duplicado). Se `getByLabel('E-mail')` achar mais de um campo, use o `#forgot-email` com `page.locator('#forgot-email')`. Para isso, `mockSignedOut` precisa responder `/auth/me` com 401 também depois da navegação; ele já faz isso, porque o mock é por rota.

#### Observação: o log de desenvolvimento com `to` (sem mudança de código)

**Decisão:** manter `to` em `account_email_dev_secret_logged`. O log só existe com `AUTH_DEV_LOG_SECRETS=true` fora de produção (o boot recusa em produção). Ele serve para quem testa localmente saber de qual conta é o código ou o link. O dado pessoal mais sensível do evento já é o `secret`. O defeito era da Spec, que omitiu o campo.

**Texto novo da Spec** (na convenção de logs da E4, onde hoje está `account_email_dev_secret_logged {purpose}`): "`account_email_dev_secret_logged {purpose, to, secret}`, somente com `AUTH_DEV_LOG_SECRETS=true` fora de produção (o boot recusa a flag em produção). É o único log que carrega destinatário e segredo, aceito por ser ferramenta local."

#### Riscos residuais (acrescentar à lista do Plan)

- **Teto global na borda (C-E4.1):** quando o teto diário de e-mails de conta se esgota entre a pré-checagem e o lock, as duas respostas continuam idênticas (202). Ainda assim, uma vez esgotado o teto, todo pedido recebe 503, com ou sem conta. Isso não vaza existência de conta, mas permite a quem esgotar o teto deixar todos sem redefinição até a virada do dia. A mitigação é o throttle por IP e por e-mail. Aceito: subir o teto é configuração (`EMAIL_ACCOUNT_DAILY_LIMIT`).
- **Links pendentes depois da troca de senha (C-E4.3):** se Pedro recusar a C-E4.3, o risco fica aceito: um link pedido antes da troca vale até vencer (30 min).

#### Resumo para o coordenador

| Item | Tarefas afetadas | Muda regra de negócio? | Spec |
|---|---|---|---|
| C-E4.1 | E4.T5/E4.T6 (`emails.service`, `emails.config`, `web-origin`, `account-emails`, `password-reset.service`), E5.T5 | Não | E4.1 (resposta uniforme) e 7.2 |
| C-E4.2 | E4.T7 (teste) | Não | Não muda |
| C-E4.3 | E4.T8 (`password-change.service` + teste) | **Sim, pequena: requer confirmação de Pedro** | E3.3 (texto acima) |
| C-E4.4 | E4.T11, mapa, go-live | Não | 7.2 item 1 (texto acima) |
| C-E4.5 | E4.T10 (`ResetPasswordPage`, `AuthScreen`, e2e), E5.T8 | Não | Não muda |
| Log `to` | Nenhuma | Não | Convenção de logs (texto acima) |

#### C-E4.6 [Menor]: o modo inicial `forgot` não gruda no histórico (afeta E4.T10 e E5.T8)

Achado da re-revisão da E4: `history.state` sobrevive ao reload, então, depois de "Pedir um novo link", "Voltar para o login" + F5 (ou `location.assign('/')` na mesma entrada) reabria "Redefinir senha". Correção: no `AuthScreen`, depois de ler `authMode` do `location.state`, consumir o state uma única vez com `navigate(location.pathname, { replace: true, state: null })` num effect. O e2e da C-E4.5 ganha: depois de abrir o modo `forgot` pelo link, `page.reload()` abre o login. Executar junto com a E5.T8 (que reescreve o `AuthScreen`), preservando o modo inicial da C-E4.5.

**Fechamento da E4 (re-revisão de 09/12/2026): ✅ aprovada.** Casos A a F e 14 mutações detectadas; trava de boot conferida na API e no worker; suíte 1215 testes verde; e2e 12/12.

### E5 (revisão de 09/12/2026)

E5 reprovada na primeira revisão por pré-sequestro de conta (recadastro trocava a senha da pendência). Decisão do Arquiteto: opção (a), comprovante do cadastro (`signupTicket`). Regra de negócio inalterada; Spec E5.1/E5.3/E5.4/E5.5/E5.9, 6 e 7.3 atualizadas. Achados Menores de Implementação (7 mutações sem teste; `gcTime: 0` nas mutações com senha) tratados em paralelo pelo Implementador.

#### C-E5.1 [Importante · Planejamento]: o código só cria a conta junto com o comprovante do cadastro que gravou a senha (pré-sequestro)

**Causa (defeito da Spec E5.3, item 5, e da E5.5).** A senha da pendência é de quem fez o **último** `register`. O código, porém, prova só a posse do e-mail. Nada amarra uma coisa à outra: o dono do e-mail confirma a conta com a senha que outra pessoa escolheu. O Revisor reproduziu isso no caso D de `scratchpad\review\e5\signup.scratch.ts`.

**Decisão: opção (a), com o comprovante no corpo.** O `register` devolve um segredo opaco, o `signupTicket`: 32 bytes em base64url, sha256 no banco. O `verify` só conta a tentativa e compara o código quando o comprovante é o da pendência atual. Invariante: **o `ticket_hash` muda no mesmo comando que grava a senha e cria a versão do código (o upsert do `register`), e só nele.** O reenvio não troca o comprovante. Quem tem o código e quem escolheu a senha precisam, portanto, ser o mesmo cliente.

Por que as outras opções não entram:
- **(c) não fecha o ataque, só inverte a ordem.** Se o atacante cadastrar **primeiro** (com P_a), o cadastro da vítima não sobrescreve. A vítima recebe um código, do cadastro do atacante ou de um reenvio, digita esse código e a conta nasce com P_a. Além disso, a opção trava o e-mail por 15 min.
- **(b) fecha o ataque, mas cobra de 100% das pessoas.** A senha é digitada de novo no passo do código, e o scrypt roda a cada tentativa de verify. Muda a tela aprovada.
- **(d) não é aceitável.** A conta guarda certificado digital e emite nota fiscal.
- Também foi considerada a opção de pedir a senha só no passo do código (cadastro "e-mail primeiro"). É a mais pura, mas muda a ordem do formulário aprovado e reescreve quase todos os testes da E5. É desproporcional, já que a (a) fecha o mesmo ataque.

**Corpo, e não cookie.** O `register` não recebe `client`, e o app mobile precisa do comprovante no corpo. Um único contrato serve aos dois clientes. No web, o comprovante fica só em memória, ao lado do `pendingSignup`. Isso não piora a experiência: o passo do código já não sobrevive a um F5 (`AuthScreen` guarda `pendingSignup` em `useState`). Um XSS que leia o comprovante ainda precisaria do código, que está no e-mail.

**Enumeração.** O comprovante é gerado **antes** do ramo, com o mesmo formato nos dois. No ramo de conta existente, ele é descartado. As respostas 202 continuam idênticas na forma, mudando só o valor aleatório. No verify, comprovante errado, código errado, pendência inexistente e conta existente dão o mesmo 400.

**Bônus.** Antes, quem soubesse o e-mail esgotava as 5 tentativas do código da vítima. Agora o comprovante está no `WHERE` da contagem, então só o portador dele consome tentativas.

**Regra de negócio: não muda.** A verificação continua por código enviado ao e-mail, com os mesmos campos e a mesma sequência de telas. **Experiência: muda só num caso de borda, e Pedro deve ser informado (não bloqueia).**
- O código só funciona na tela em que foi feito o último cadastro daquele e-mail. Se o mesmo e-mail for cadastrado de novo em outra aba, outro aparelho ou por outra pessoa, a tela anterior passa a recusar o código, e a saída é cadastrar de novo.
- Na prática, isso só aparece sob ataque ou num recadastro paralelo. Hoje o passo do código só é alcançado logo depois do cadastro, na mesma tela.
- A mensagem de código inválido ganha a saída ("…ou faça o cadastro de novo").
- Quem esqueceu a senha que acabou de digitar continua como antes: "Usar outro e-mail" leva ao cadastro e sobrescreve a pendência, agora com comprovante novo. Depois de criada a conta, vale o "Esqueci minha senha".

#### Backend (afeta E5.T3, E5.T4, E5.T6)

**Migração (Step nova, ao final da E5.T3).** A 0079 não é editada: ela pode já estar aplicada em algum banco local, e o migrator não reaplica uma migração alterada. Em `backend/database/src/schema.ts`, no `signupRequests`, depois de `codeHash`:

```ts
  /** Spec Endurecimento E5.3 (C-E5.1): sha256 do comprovante devolvido pelo cadastro; muda só no upsert do cadastro. */
  ticketHash: char('ticket_hash', { length: 64 }).notNull(),
```

Em `backend/database/`: `npx drizzle-kit generate --name signup_ticket`. O SQL gerado (`0080_signup_ticket.sql`) deve conter só o `ALTER TABLE "signup_requests" ADD COLUMN "ticket_hash" char(64) NOT NULL;`. Antes dele, acrescente à mão:

```sql
-- C-E5.1: pendências são efêmeras (15 min); as anteriores ao comprovante não podem mais ser confirmadas.
DELETE FROM "signup_requests";--> statement-breakpoint
```

Em produção, a tabela acabou de ser criada pela 0079 e está vazia. Atualize as referências a "a 0079 é a última migração" (E5.T3, E5.T9 e linha 7790) para **0080**. No checklist de go-live (item 10), acrescente "e 0080 (E5, `ticket_hash`)" e mantenha o backup antes da 0079. No mapa de arquivos: `0080_signup_ticket.sql` + `meta/0080_snapshot.json`.

**`backend/src/auth/auth.schemas.ts` (E5.T6):**

```ts
/** Spec Endurecimento E5.5 (C-E5.1): `signupTicket` é o comprovante devolvido pelo `register` (43 caracteres base64url). */
export const signupVerifySchema = z.strictObject({ email, code: z.string().regex(/^\d{6}$/), signupTicket: z.string().regex(/^[A-Za-z0-9_-]{43}$/), client });
```

**`backend/src/account-access/signup.service.ts`:**
- Import: `import { createOpaqueToken, hashOpaqueToken } from '../common/opaque-token.js';`.
- `invalidCode()` passa a ter a mensagem: `'Código inválido ou expirado. Confira o código, peça um novo ou faça o cadastro de novo.'`.
- `register` (E5.T4) passa a retornar `Promise<string>`, o comprovante. Logo depois de `const existingNotice = …`:

```ts
    // C-E5.1: o comprovante nasce antes do ramo; para conta existente é descartado (a resposta tem a mesma forma).
    const ticket = createOpaqueToken();
```

  - No ramo `existing`, troque o `return;` por `return ticket.token;`.
  - No upsert, inclua `ticketHash: ticket.hash` no `.values({...})` e ``ticketHash: sql`excluded.ticket_hash` `` no `set`, ao lado de `passwordHash`. Comentário: `// C-E5.1: senha, comprovante e versão do código mudam juntos; quem cadastrou por último é o único que confirma.`
  - O método termina com `return ticket.token;`.
  - O `resend` **não muda**. Acrescente ao JSDoc: "Não troca o comprovante (C-E5.1): reenviar não dá a ninguém o direito de confirmar uma senha que não escolheu."
- `verify` (E5.T6): a assinatura passa a ser `verify(input: { email: string; code: string; signupTicket: string })`. No `where` da contagem atômica, acrescente `eq(signupRequests.ticketHash, hashOpaqueToken(input.signupTicket))` depois de `eq(signupRequests.emailNormalized, input.email)`. Comentário: `// C-E5.1: sem o comprovante do último cadastro, nem a tentativa conta (ninguém esgota o código alheio).`
  - Na transação, a conferência de `codeVersion` já cobre um cadastro concorrente, porque o comprovante só muda junto com a versão. Acrescente isso ao comentário existente.
  - O log `signup_code_rejected {reason:'no_active'}` passa a cobrir também o comprovante errado (sem consulta extra).
  - A comparação do comprovante por igualdade de hash no SQL dispensa o tempo constante: o hash é de 256 bits aleatórios, e não há o que adivinhar por tempo.

**`backend/src/account-access/account-access.controller.ts`, `register` (E5.T4):**

```ts
    const signupTicket = await this.signups.register(input);
    return { ...SIGNUP_CODE_SENT, signupTicket };
```

O `resendSignupCode` continua retornando `SIGNUP_CODE_SENT`. Atualize o `@ApiOperation` do `register`: "…; devolve o comprovante exigido na confirmação".

#### Frontend (afeta E5.T8)

- **`frontend/src/api/client.ts`:**
  - `export type SignupStarted = SignupCodeSent & { signupTicket: string };`
  - `register` passa a ser `request<SignupStarted>(…)`.
  - `verifySignup(email: string, code: string, signupTicket: string)` envia `json({ email, code, signupTicket, client: 'web' })`.
  - O `resendSignupCode` não muda.
- **`RegisterForm.tsx`:**
  - `onCodeSent: (email: string, started: SignupStarted) => void`.
  - `onSuccess: (result, values) => onCodeSent(values.email, result)`.
  - O `gcTime: 0` que o Implementador já está acrescentando também tira o comprovante do `MutationCache`.
- **`AuthScreen.tsx`:**
  - `type PendingSignup = { email: string; resendAfterSeconds: number; signupTicket: string }`, só em `useState`, **nunca** em `localStorage`, `sessionStorage` ou na URL.
  - `onCodeSent={(email, started) => { setPendingSignup({ email, resendAfterSeconds: started.resendAfterSeconds, signupTicket: started.signupTicket }); changeMode('verify'); }}`.
  - Repasse `signupTicket={pendingSignup.signupTicket}` ao `SignupCodeForm`.
  - Atualize o comentário da linha 14: "só o e-mail, o intervalo e o comprovante".
  - Ao voltar para `register` ("Usar outro e-mail"), o próximo 202 substitui o `pendingSignup` inteiro.
- **`SignupCodeForm.tsx`:** nova prop `signupTicket: string`, com `mutationFn: (values) => api.verifySignup(email, values.code, signupTicket)`. O reenvio não envia nem troca o comprovante. Nada mais muda: a mensagem de erro já vem do servidor, ligada ao campo.
- **Na E5.T8 já entregue,** nada mais muda (foco, contagem do reenvio, `aria-live`). A C-E4.5 (modo inicial `forgot`) continua valendo.

#### Testes (afeta os testes das E5.T4, E5.T6, E5.T7 e E5.T8 e os do Implementador para as mutações)

**Helper em `backend/tests/signup.test.ts`.** Para não reescrever cada chamada, `register` passa a guardar o comprovante do último 202 por e-mail, e `verify` o usa por padrão:

```ts
const TICKET = /^[A-Za-z0-9_-]{43}$/;
/** C-E5.1: comprovante do último 202 de cada e-mail; o `verify` usa este, salvo quando o teste passa outro. */
const lastTicket = new Map<string, string>();
const recordTicket = (email: string) => (response: Awaited<ReturnType<typeof post>>) => {
  if (response.statusCode === 202) lastTicket.set(email, (response.json() as { signupTicket: string }).signupTicket);
  return response;
};
const register = (email: string, ip?: string, password = PASSWORD, name = 'Pessoa nova') =>
  post('/auth/register', { name, email, password }, ip).then(recordTicket(email));
const verify = (email: string, code: string, client: 'web' | 'mobile' = 'mobile', ip?: string, signupTicket = lastTicket.get(email) ?? 'A'.repeat(43)) =>
  post('/auth/register/verify', { email, code, signupTicket, client }, ip);
```

O e-mail vai sem normalizar porque os testes usam `newEmail()` em minúsculas. Chamadas diretas a `post('/auth/register', …)` (por exemplo, no teste da linha 105) passam a usar o `register(email, undefined, senha, nome)`, para registrar o comprovante.

**Ajustes de testes existentes:**
- `signup.test.ts:67` (202 idêntico):
  - troque `expect(response.json()).toEqual(CODE_SENT)` por `expect(response.json()).toEqual({ ...CODE_SENT, signupTicket: expect.stringMatching(TICKET) })`;
  - acrescente que os dois comprovantes são diferentes;
  - acrescente `expect(pending.ticketHash).toBe(hashOpaqueToken(lastTicket.get(fresh)!))`;
  - inclua os dois comprovantes na lista de segredos que não aparecem no log.
- `signup.test.ts:105`: renomeie para "cadastrar de novo o mesmo e-mail atualiza nome, senha e comprovante e gera código novo". Guarde `const firstTicket = lastTicket.get(email)!` antes do segundo cadastro e acrescente:

```ts
    expect(rows[0].ticketHash).not.toBe(first.ticketHash);
    const { code } = await codeSent(email);
    expect((await verify(email, code, 'mobile', undefined, firstTicket)).json()).toMatchObject(INVALID_CODE);
    expect((await verify(email, code)).statusCode).toBe(201);
    expect((await loginRequest(app, nextIp(), email, 'outra-senha-segura-9')).statusCode).toBe(200);
```

- O `INVALID_CODE` (linha 39) ganha a mensagem nova. Procure o texto antigo com `grep -rn "Confira o código ou peça um novo" backend frontend` e atualize todas as ocorrências (testes e mocks do e2e).
- Inserções diretas em `signupRequests` passam a informar `ticketHash: hashOpaqueToken('comprovante-de-teste')`. Isso vale para `security-migrations.test.ts:100` (`signupRow`), `account-emails.test.ts:219` (`seedSignup`) e `signup.test.ts:330`. O `typecheck` aponta qualquer outra.
- `security-migrations.test.ts`, no teste de `signup_requests`: `ticket_hash` é `NOT NULL`. Confira `information_schema.columns`, coluna `is_nullable = 'NO'`.

**Testes de regressão novos** (`signup.test.ts`, `describe('C-E5.1: pré-sequestro do cadastro', …)`; importe `hashOpaqueToken` de `../src/common/opaque-token.js`):

```ts
  it('um cadastro posterior com outra senha não deixa a vítima confirmar a senha do atacante', async () => {
    const email = newEmail();
    const victimPassword = 'senha-da-vitima-12345';
    const attackerPassword = 'senha-do-atacante-123';
    expect((await register(email, undefined, victimPassword)).statusCode).toBe(202);
    const victimTicket = lastTicket.get(email)!;
    await releaseInterval(email);
    expect((await register(email, undefined, attackerPassword, 'Atacante')).statusCode).toBe(202);
    const { code } = await codeSent(email); // o código mais recente chega à caixa da vítima
    const refused = await verify(email, code, 'mobile', undefined, victimTicket);
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject(INVALID_CODE);
    expect(await usersWith(email)).toHaveLength(0);
    expect((await pendingOf(email))[0].attempts).toBe(0);
    // A saída da vítima: cadastrar de novo. O comprovante passa a ser o dela.
    await releaseInterval(email);
    expect((await register(email, undefined, victimPassword)).statusCode).toBe(202);
    expect((await verify(email, (await codeSent(email)).code)).statusCode).toBe(201);
    expect((await loginRequest(app, nextIp(), email, victimPassword)).statusCode).toBe(200);
    expect((await loginRequest(app, nextIp(), email, attackerPassword)).statusCode).toBe(401);
  });

  it('comprovante errado com o código certo: 400 igual, sem gastar tentativas do dono', async () => {
    const email = newEmail();
    expect((await register(email)).statusCode).toBe(202);
    const { code } = await codeSent(email);
    for (let i = 0; i < 6; i++) {
      const response = await verify(email, code, 'mobile', undefined, 'B'.repeat(43));
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject(INVALID_CODE);
    }
    expect((await pendingOf(email))[0].attempts).toBe(0);
    expect((await verify(email, code)).statusCode).toBe(201);
  });

  it('o reenvio não troca o comprovante: o código novo vale com o comprovante do cadastro', async () => {
    const email = newEmail();
    expect((await register(email)).statusCode).toBe(202);
    const [before] = await pendingOf(email);
    await releaseInterval(email);
    expect((await resend(email)).json()).toEqual(CODE_SENT); // o reenvio não devolve comprovante
    const [after] = await pendingOf(email);
    expect(after.ticketHash).toBe(before.ticketHash);
    expect(after.codeVersion).toBe(2);
    expect((await verify(email, (await codeSent(email, 2)).code)).statusCode).toBe(201);
  });

  it('confirmação sem comprovante ou com formato inválido: 400 de validação no campo, sem contar tentativa', async () => {
    const email = newEmail();
    expect((await register(email)).statusCode).toBe(202);
    const { code } = await codeSent(email);
    for (const payload of [{ email, code, client: 'mobile' }, { email, code, client: 'mobile', signupTicket: 'curto' }]) {
      const response = await post('/auth/register/verify', payload);
      expect(response.statusCode).toBe(400);
      expect(JSON.stringify(response.json())).toContain('signupTicket');
    }
    expect((await pendingOf(email))[0].attempts).toBe(0);
  });
```

Confira o formato de erro de validação com `parseInput` (outros testes da E5.T4 já conferem o campo, como em "entrada: `client` não é mais aceito"). Use a mesma asserção deles no lugar do `toContain`.

**Mutações que estes testes matam** (inclua no roteiro de mutação do Revisor):
- `upsertnoticket`: o `set` do upsert sem `ticketHash`. Morre no teste da vítima e no da linha 105.
- `verifynoticket`: o `WHERE` da contagem sem o comprovante. Morre no teste da vítima e no do comprovante errado.
- `ticketafterattempt`: o comprovante conferido depois de contar a tentativa. Morre no `attempts` igual a 0.
- `resendrotates`: o reenvio troca o comprovante. Morre no teste do reenvio.
- `existingnoticket`: o ramo existente sem `signupTicket`. Morre no `signup.test.ts:67`.

**Impacto nos testes de mutação que o Implementador está escrevendo** (`noforupdate`, `noversion`, `upsertnoreset`, `lateipreg`, `lateipverify`, `resendnoip`, `nonconst`):
- Nenhum muda de propósito. O upsert continua zerando `attempts` e renovando `expiresAt`, então o teste do `upsertnoreset` continua válido.
- Esse teste precisa confirmar com o comprovante do **segundo** cadastro, que é o padrão do helper.
- Todos os que chamam `verify` passam pelo helper e recebem o comprovante do último cadastro.
- `lateipverify` manda corpo inválido de propósito; o campo novo não muda isso.
- `nonconst` continua sobre o HMAC do código.
- Se algum desses testes inserir uma pendência direto no banco, inclua `ticketHash`.
- Se o Implementador terminar antes de a C-E5.1 entrar, o rebase é só o helper.

**e2e (`frontend/e2e/account-security.spec.ts`, E5.T8):**
- Mock: o `/auth/register` responde `{ status: 'CODE_SENT', resendAfterSeconds: 60, signupTicket: 'T'.repeat(43) }` (constante `REGISTER_SENT`). O `/auth/register/resend` continua com `CODE_SENT`.
- No teste do caminho feliz, confira `calls.verify[0]` igual a `{ email, code, signupTicket: 'T'.repeat(43), client: 'web' }`.
- No teste do reenvio, confira que o verify seguinte ainda manda o mesmo `signupTicket`.
- Um teste novo cobre o recadastro. O mock devolve `'U'.repeat(43)` no segundo `/auth/register`. "Usar outro e-mail" leva a um novo cadastro, e o verify passa a mandar o comprovante novo. Com isso, o `pendingSignup` é substituído inteiro.

#### Texto novo da Spec

**E5.1**, na tabela de `signup_requests`, depois de `code_hash`:

> | `ticket_hash` | char(64) | sha256 do comprovante do cadastro (C-E5.1); muda só no upsert do cadastro, nunca no reenvio |

Abaixo da tabela: "A coluna entra numa migração própria, a seguinte à de `signup_requests` (0080 no Plan), que apaga as pendências anteriores a ela."

**E5.3**, item 4 passa a ser:

> 4. **Sempre** rodar o scrypt da senha e gerar o comprovante do cadastro (`signupTicket`, 32 bytes aleatórios em base64url), inclusive quando o e-mail já existe. Nesse caso, o hash e o comprovante são descartados.

Item 5, subitem "Não existe":

> - **Não existe:** upsert da pendência ativa do e-mail (nome, `password_hash`, `ticket_hash`, código novo) e enfileirar `SIGNUP_CODE` cifrado (`sensitive_ref signup:<id>:<codeVersion>`, chave `signup-code/<id>/<codeVersion>`). Senha, comprovante e versão do código mudam no mesmo comando: só quem fez o último cadastro consegue confirmar.

Resposta:

> - **Resposta: sempre 202** `{ status: 'CODE_SENT', resendAfterSeconds: 60, signupTicket }`, com o mesmo formato nos dois ramos. O cliente guarda o comprovante só em memória e o envia na confirmação. Erros possíveis, iguais nos dois ramos: 400 de validação, 429 e 503 (E4).
> - **Por que o comprovante existe:** sem ele, quem cadastrasse o mesmo e-mail depois da vítima trocaria a senha da pendência, e a vítima, ao confirmar o código recebido, criaria a conta com a senha do atacante (pré-sequestro).

**E5.4**, novo item:

> - **Não troca o comprovante.** O reenvio só gera um código novo para a pendência existente. Confirmar continua exigindo o comprovante do último cadastro.

**E5.5:**

> - **Entrada:** `{ email, code: string /^\d{6}$/, signupTicket: string /^[A-Za-z0-9_-]{43}$/, client: 'web'|'mobile' }`.
> 2. Contar a tentativa num comando atômico **persistido antes da comparação**: `UPDATE signup_requests SET attempts = attempts + 1 WHERE email_normalized = $1 AND ticket_hash = sha256($ticket) AND consumed_at IS NULL AND expires_at > now() AND attempts < 5 RETURNING id, code_hash, code_version`. Sem linha → erro. Um comprovante errado não consome tentativas do dono.

Na tabela de erros, a mensagem do 400 `SIGNUP_CODE_INVALID` passa a ser: "Código inválido ou expirado. Confira o código, peça um novo ou faça o cadastro de novo." (único para código errado, vencido, esgotado ou inexistente, e para comprovante que não é o do último cadastro).

**E5.9:**

> - **`AuthScreen`** é dona de `mode` e de `pendingSignup` (`email`, `resendAfterSeconds`, `signupTicket`), definido quando o cadastro responde 202. Fica só em memória, nunca em storage nem na URL. A senha não fica guardada depois que o passo muda.
> - **API em `client.ts`:** `register(name, email, password)` (retorna `SignupStarted`, com `signupTicket`), `resendSignupCode(email)` e `verifySignup(email, code, signupTicket)`, todas com `retryAuth: false`.

**Seção 6 (testes) e critérios 7.x:** acrescente "Pré-sequestro: um cadastro posterior do mesmo e-mail com outra senha não permite confirmar a pendência com o comprovante anterior (C-E5.1)".

#### Riscos residuais (acrescentar à lista do Plan)

- **Recadastro em série (incômodo, não sequestro).** Quem sabe o e-mail pode cadastrar de novo a cada 60 s e invalidar a tela da vítima. O teto de 5 envios por hora também bloqueia a vítima até a janela virar. Isso já existia, porque o atacante já conseguia consumir os limites de envio de qualquer e-mail. Agora não leva mais à tomada da conta. Aceito, mitigado pelos limites por IP e por e-mail.
- **Comprovante só em memória.** Um F5 no passo do código exige recomeçar o cadastro. Isso já acontecia antes da C-E5.1.

#### Resumo para o coordenador

| Item | Tarefas e steps afetados | Muda regra de negócio? | Spec |
|---|---|---|---|
| C-E5.1, backend | E5.T3 (Step nova ao final: `schema.ts` + 0080), E5.T4 (`register`, controller), E5.T6 (`signupVerifySchema`, `verify`), E5.T5 (só o JSDoc), E5.T9 e go-live (0080) | **Não.** Contrato da API alterado (`signupTicket`), mas o `verify` é novo nesta Spec e não há cliente publicado | E5.1, E5.3, E5.4, E5.5 e 6/7 (textos acima) |
| C-E5.1, frontend | E5.T8 (`client.ts`, `RegisterForm`, `AuthScreen`, `SignupCodeForm`, e2e) | Não. Experiência muda só no recadastro paralelo; informar Pedro | E5.9 |
| C-E5.1, testes | `signup.test.ts` (helper, linhas 39, 67, 105, 330 e 4 testes novos), `security-migrations.test.ts:100`, `account-emails.test.ts:219` | — | — |

**Fechamento da E5 (re-revisão de 09/12/2026): ✅ aprovada.** Pré-sequestro fechado (casos D e D2), enumeração uniforme em todas as configurações, 27/27 mutações detectadas, 0080 conferida, comprovante fora de storage/URL/log; suíte 1267 testes, e2e 19/19. Linhas "0079 é a última" e item 10 do go-live atualizados para a 0080.

### E6 e revisão final (09/12/2026)

**E6: ✅ aprovada.** O Docker do host parou de iniciar containers; a evidência foi Caddy real executado dentro de `docker build` (entrypoint com 25 casos, cabeçalhos, cache, gzip, HSTS condicional) e o `dist` exato da imagem no Chrome com os cabeçalhos medidos (67 chunks sem violação; controle negativo com `jitless:!1` viola). Pendente: smoke real contra o container quando o Docker voltar, e roteiro manual E6.T6 (PDF em `blob:` sob `object-src 'none'`).

**Revisão final integrada: ✅ aprovada para o código.** Critérios 7.3 cumpridos, exceto os roteiros manuais; fluxo integrado (cadastro → redefinição → troca → recadastro) e cadeia 0076–0080 sobre dados legados verificados. Spec 7.2 item 7 corrigido para 0076 a 0080.
