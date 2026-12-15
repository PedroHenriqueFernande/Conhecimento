# Conta Passos - Endurecimento de Segurança - Plan 3 - Uploads, autenticação e configuração

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar o XSS armazenado e os desvios de conteúdo nos uploads (F3). Igualar o custo dos ramos do login e tirar a senha fixa do seed (F4). Impedir que a produção suba com afrouxamentos e parar de vazar mensagens internas em 5xx (F5). Criar a verificação local de dependências, segredos e autorização, a retenção de 90 dias dos eventos de segurança e os ADRs (F6).

**Architecture:**
- **Uploads:**
  - imagem identificada pelo conteúdo (`file-type` mais `sharp` com limite de pixels), sempre regravada como webp;
  - vídeo por URL assinada que amarra o tamanho, com conferência do objeto no confirm;
  - entrega com allowlist de Content-Type, `nosniff` e CSP `sandbox`.
- **Regras únicas:** cada regra num lugar só: `afrouxamentosDeProducao()` e `verificarServidorHttp()` (env), `cookieSecure()`, `corpoDoErro()` (handler), `compararComHashFalso()` (hash).
- **Verificação:** `security:check` local e suíte de autorização em integração no Docker existente.

**Tech Stack:** Fastify 5.12 / TypeScript / Prisma 5.22 / Zod 4 / Vitest 4 / sharp 0.35 / file-type 21 / AWS SDK v3 3.1189 (Railway); Next.js 16 / React 19 / Tailwind 4 (Vercel).

**Spec:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Conta Passos - Endurecimento de Segurança - Spec.md`. Cobertura:
- F3 inteiro;
- F4: R4.2, R4.4, R4.5 e R4.6;
- F5 e F6 inteiros;
- C1, C2 e C6;
- operações O3, O4, O5, O9 e O10.

F7 fica no Plan 4.

**Repositório:** `C:\Users\pedro\Documents\GitHub\ContaPassos` (branch `main`, base `6ce2a9c` mais a Etapa 4 do Plan 2 quando publicada).

---

## Regras de execução

- **Sem commits nem staging** pelos agentes. Os passos "Commit sugerido" são só agrupamento, e o Pedro commita quando pedir.
- **Ciclo por etapa:** o Implementador executa; o Revisor faz conformidade e qualidade numa passagem; as correções voltam ao Implementador; a etapa só avança com aprovação. Achado de planejamento vai ao Arquiteto.
- **Trabalhar na `main` local, sem worktree.**
- **Nenhuma migration neste Plan** (a Spec diz "Sem migration"). Nada de `prisma db push`. Se alguma task descobrir que precisa de migration, ela para e volta ao Arquiteto. Migrations só local, quem roda em produção é o Pedro, e toda migration nova vem com `npm run db:verify-privileges` (grants e RLS).
- `BackEnd/.env.main` é só leitura. Nenhum agente roda script contra produção. As conferências em produção ficam nos checklists do Pedro, são só de leitura (transação `READ ONLY` com `statement_timeout`) e não imprimem segredos.
- Interface sem travessão (usar vírgula). Tailwind só com classes estáticas. Nunca criar `Usuario` a partir de dados de terceiro.

## Ordem e dependências com o Plan 2

| Etapa do Plan 3 | Arquivos em comum com a Etapa 4 do Plan 2 | Ordem segura |
|---|---|---|
| 1 (F5) | nenhum. A Etapa 4 não altera `env.ts`, `app.ts` (handler), `cookies.ts`, `auth-flow.utils.ts` nem `ensureRateLimitIdentity` | Pode ser implementada em paralelo. Publica depois da Etapa 4 do Plan 2, porque cada push republica os 3 serviços |
| 2 (F3) | nenhum | Independente |
| 3 (F4) | **`auth.routes.ts` (login, ramos 401) e `account-proof.service.ts`**, que a Etapa 4 reescreve (`authThrottle.verificar` antes do `findFirst`, `registrarFalha` nos 4 ramos) | **Só começa com a Etapa 4 do Plan 2 aprovada e publicada** (a partir de 15/12 18:06). O hash falso entra junto dos `registrarFalha`, sem mover as linhas do throttle |
| 4 (F6) | nenhum. A suíte IDOR roda sobre o código que existir | Por último. A emenda do ADR-017 e o ADR do rate limit descrevem o estado final do Plan 2 |

Sequência recomendada:
1. Plan 2, Etapa 4.
2. Plan 3, Etapa 1. Pré-requisitos do Pedro: O3 e as variáveis da Task 6.
3. Etapa 2, seguida do O5.
4. Etapa 3, com o O4 antes.
5. Etapa 4, com o O9 antes e o O10.

A Task 6 do Plan 1 (patch do Next, 15/12) não conflita: na Etapa 2, o frontend só muda em `editar/page.tsx` e num arquivo novo.

## Baseline

Registrada na Task 1 e de novo no início da Etapa 3, depois do Plan 2 completo:
- Backend: `npx tsc --noEmit -p tsconfig.json`, `npm test` (anotar o total; eram 683 no início do Plan 2, e hoje são mais).
- Frontend: `npx tsc --noEmit`, `npm test`, `npx eslint` (31 erros e 120 avisos no Plan 2).
- Integração em Docker: o procedimento e o critério do Plan 1, seção "Baseline da integração em Docker":
  - contexto copiado sem a pasta vazia `prisma/migrations/20261218100000_tipos_inscricao_contract`;
  - lista `BackEnd/logs/integracao/baseline-fails.txt` (262 FAIL);
  - critério: `comm -13` vazio, ou seja, nenhum FAIL novo.

## Mapa de arquivos

| Arquivo | Etapa | Responsabilidade da mudança |
|---|---|---|
| `docs/operations/reports/2026-12-inventario-erros-internos.md` (novo) | 1 | inventário de R5.6 |
| `BackEnd/src/config/env.ts`, `BackEnd/src/server.ts` | 1 | `APP_ENV`; `afrouxamentosDeProducao()` (todo processo) e `verificarServidorHttp()` (só o servidor HTTP, chamado no `server.ts`); avisos de homologação |
| `BackEnd/src/config/cookie-secure.ts` (novo) | 1 | `cookieSecure()`, a única regra do `Secure` |
| `BackEnd/src/modules/auth/cookies.ts`, `auth-flow.utils.ts`, `BackEnd/src/services/http-rate-limit.service.ts` | 1 | passam a usar `cookieSecure()` |
| `BackEnd/src/utils/resposta-de-erro.ts` (novo), `BackEnd/src/app.ts` | 1 | corpo do erro global (C2) |
| módulos apontados pelo inventário | 1 | conversões para erro de domínio 4xx |
| `BackEnd/src/modules/uploads/uploads.validation.ts` (novo) | 2 | validação de imagem e de vídeo, mensagens C6 |
| `BackEnd/src/modules/uploads/uploads.entrega.ts` (novo) | 2 | chave de entrega e cabeçalhos |
| `BackEnd/src/modules/uploads/uploads.schemas.ts`, `uploads.service.ts`, `uploads.routes.ts` | 2 | presign, confirm, upload e entrega |
| `BackEnd/src/config/r2.ts` | 2 | cliente de assinatura sem checksum automático |
| `BackEnd/src/scripts/uploads/auditar-tipos-bucket.ts` (novo) | 2 | auditoria só de leitura (R3.14) |
| `frontEnd/src/app/admin/eventos/[id]/editar/video-percurso.ts` (novo), `page.tsx` | 2 | recusa prévia, `tamanhoBytes`, mensagens |
| `BackEnd/src/utils/hash.ts`, `auth.routes.ts`, `account-proof.service.ts`, `server.ts` | 3 | hash falso (R4.4) |
| `BackEnd/src/scripts/db/seed-admin.ts` (novo), `prisma/seed.ts`, `package.json`, `docs/operations/local-development.md` | 3 | seed sem senha fixa (R4.5) |
| `BackEnd/src/services/retencao-acesso.service.ts`, `workers/expiration.worker.ts` | 4 | 90 dias (R6.5) |
| `frontEnd/src/app/privacidade/page.tsx` | 4 | linha de retenção (R6.6) |
| `BackEnd/src/scripts/seguranca/security-check.ts` (novo), `audit-allowlist.json` (novo), `.gitleaks.toml` (novo, raiz), `docs/operations/verificacao-de-seguranca.md` (novo) | 4 | R6.1 a R6.3 |
| `BackEnd/src/__tests__/autorizacao/autorizacao.integration.test.ts` (novo), `pedido-acesso.fixtures.ts` | 4 | suíte IDOR (R6.4) |
| `docs/architecture/adr-018-*.md`, `adr-019-*.md` (novos), `adr-017-*.md` | 4 | R6.7 |

---

# ETAPA 1: Configuração de produção e respostas de erro (F5) (publicável sozinha)

Pré-requisitos do Pedro: itens 1 a 3 do checklist desta etapa, **antes do deploy**.

### Task 1: Registrar a baseline

**Files:** nenhuma alteração.

- [x] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test`. Expected: exit 0. Anotar o total.
- [x] **Step 2:** Frontend: `npx tsc --noEmit && npm test && npx eslint 2>&1 | tail -3`. Expected: anotar os totais.
- [x] **Step 3:** Integração em Docker (procedimento do Plan 1). Expected: `comm -13` vazio.

### Task 2: Inventário dos erros que chegam ao handler (R5.6)

**Files:** Create `docs/operations/reports/2026-12-inventario-erros-internos.md`.

Hoje o handler (`app.ts:394-449`) devolve `error.message` para qualquer status. Depois da Task 5, todo 5xx passa a "Erro interno do servidor". Esta task encontra o que o usuário hoje lê numa resposta 5xx e que deixaria de ler.

- [x] **Step 1: Candidatos a `throw new Error` (sem statusCode):**
  ```bash
  cd BackEnd && grep -rnE "throw new Error\(" src --include=*.ts | grep -v __tests__ | grep -vE "src/(scripts|workers)/|src/(server|worker|whatsapp-worker)\.ts"
  ```
- [x] **Step 2: Erros de domínio com status 5xx:**
  ```bash
  grep -rnE "Error\([^)]*,\s*5[0-9]{2}\)|statusCode:\s*5[0-9]{2}" src --include=*.ts | grep -v __tests__
  ```
  Exemplos já vistos:
  - `AuthFlowError` com 503 em `auth-flow.utils.ts:35`, `email-change.service.ts:15,42` e `identity-policy.service.ts:97,148`;
  - `PresskitError` com 503 em `presskit.routes.ts:143,164`;
  - `PaymentPricingError` com 503 em `payment-quote.service.ts:49,140`.
- [x] **Step 3: Classificar cada ocorrência** pela cadeia de chamada até a rota:
  - **(a) não alcança o handler:** worker, boot, script, ou a rota captura e responde sozinha. Exemplo: `PaymentPricingError` em `pedidos.routes.ts:359,1237` e as 17 capturas `instanceof AuthFlowError`.
  - **(b) alcança o handler com mensagem técnica:** erro interno legítimo, sem ação.
  - **(c) alcança o handler com frase escrita para o usuário:** converter. Isso vale para `throw new Error` sem status (hoje 500) e para erro de domínio 5xx que não é capturado.
- [x] **Step 4: Escrever o relatório** com a tabela: `arquivo:linha | mensagem | rota(s) | alcança o handler? (motivo) | classe (a/b/c) | ação`. Um item (c) com status 5xx legítimo (indisponibilidade real) pode ser respondido pela própria rota, no padrão de `pedidos.routes.ts:359`, em vez de virar 4xx. A ação diz qual dos dois.
- [ ] **Step 5:** Entregar o relatório ao Revisor antes da Task 5. As conversões (c) entram na Task 5, Step 5.

### Task 3: `APP_ENV` e regras de produção (R5.1 a R5.3)

**Files:**
- Modify: `BackEnd/src/config/env.ts`, `BackEnd/src/server.ts`
- Test: `BackEnd/src/config/__tests__/env-perfil-producao.test.ts` (novo)

**Decisão do Pedro (14/12/2026):** as regras de modo (`RATE_LIMIT_MODE=disabled`, `PAYMENT_GATEWAY=mock`) ficam no `superRefine` e valem para todo processo. As de presença (`PROXY_CLIENT_IP_SECRET`, `RATE_LIMIT_REDIS_URL`) valem só para o servidor HTTP. São verificadas por `verificarServidorHttp()`, que só o `server.ts` chama. Workers, WhatsApp Worker e scripts não usam essas variáveis.

- [x] **Step 1: Teste que falha**, no padrão de `env-zod-defaults.test.ts`: `vi.mock('dotenv/config')`, `process.env` controlado, `vi.resetModules()`.
  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  vi.mock('dotenv/config', () => ({}));
  const ORIGINAL = { ...process.env };
  const SEGREDO = 'x'.repeat(40);
  beforeEach(() => {
    vi.resetModules();
    Object.assign(process.env, {
      NODE_ENV: 'production', JWT_SECRET: SEGREDO, JWT_ACCESS_SECRET: SEGREDO, JWT_REFRESH_SECRET: SEGREDO,
      RESEND_API_KEY: 're_teste', MERCADOPAGO_WEBHOOK_SECRET: 'segredo-webhook',
      PROXY_CLIENT_IP_SECRET: 'p'.repeat(40), RATE_LIMIT_REDIS_URL: 'redis://rl.example:6379',
    });
    for (const k of ['APP_ENV', 'RATE_LIMIT_MODE', 'PAYMENT_GATEWAY', 'LOCAL_DEVELOPMENT']) delete process.env[k];
  });
  afterEach(() => { process.env = { ...ORIGINAL }; vi.restoreAllMocks(); });
  const carregar = async () => import('../env.js');

  describe('perfil de produção (R5.2, R5.3; aceite F5 a)', () => {
    it('produção completa sobe, com APP_ENV padrão production, e o servidor HTTP passa', async () => {
      const { env, verificarServidorHttp } = await carregar();
      expect(env.APP_ENV).toBe('production');
      expect(() => verificarServidorHttp(env)).not.toThrow();
    });
    it.each([['RATE_LIMIT_MODE', 'disabled'], ['PAYMENT_GATEWAY', 'mock']])(
      'todo processo de produção recusa %s=%s', async (chave, valor) => {
        process.env[chave] = valor;
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        await expect(carregar()).rejects.toThrow('Variaveis de ambiente invalidas');
        expect(JSON.stringify(erro.mock.calls)).toContain(chave);
      });
    it('sem as envs de presença, o env carrega (Workers sobem) e só o servidor HTTP recusa', async () => {
      Object.assign(process.env, { PROXY_CLIENT_IP_SECRET: '', RATE_LIMIT_REDIS_URL: '' });
      const { env, verificarServidorHttp } = await carregar();
      expect(() => verificarServidorHttp(env)).toThrow(/PROXY_CLIENT_IP_SECRET.*RATE_LIMIT_REDIS_URL/);
    });
    it.each(['PROXY_CLIENT_IP_SECRET', 'RATE_LIMIT_REDIS_URL'])('servidor HTTP de produção recusa sem %s', async (chave) => {
      process.env[chave] = '';
      const { env, verificarServidorHttp } = await carregar();
      expect(() => verificarServidorHttp(env)).toThrow(chave);
    });
    it('homologação aceita os quatro afrouxamentos e avisa cada um', async () => {
      Object.assign(process.env, { APP_ENV: 'homolog', RATE_LIMIT_MODE: 'disabled', PAYMENT_GATEWAY: 'mock',
        PROXY_CLIENT_IP_SECRET: '', RATE_LIMIT_REDIS_URL: '', MERCADOPAGO_MOCK_URL: 'http://mock.example' });
      const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { env, verificarServidorHttp } = await carregar();
      expect(() => verificarServidorHttp(env)).not.toThrow();
      const texto = aviso.mock.calls.flat().join(' ');
      for (const trecho of ['rate limit desligado', 'gateway de pagamento simulado', 'PROXY_CLIENT_IP_SECRET', 'RATE_LIMIT_REDIS_URL']) expect(texto).toContain(trecho);
    });
    it('fora de produção (NODE_ENV=test) nada muda', async () => {
      Object.assign(process.env, { NODE_ENV: 'test', RATE_LIMIT_MODE: 'disabled', PROXY_CLIENT_IP_SECRET: '', RATE_LIMIT_REDIS_URL: '' });
      const { env, verificarServidorHttp } = await carregar();
      expect(() => verificarServidorHttp(env)).not.toThrow();
    });
  });
  ```
  Se a produção exigir outra env não listada aqui, acrescentá-la ao `beforeEach` e registrar no relatório.
- [x] **Step 2:** `npx vitest run src/config/__tests__/env-perfil-producao.test.ts`. Expected: FAIL.
- [x] **Step 3: Implementar** em `env.ts`:
  - no `z.object`, depois de `NODE_ENV`: `APP_ENV: z.enum(['production', 'homolog']).default('production'),`
  - antes de `envSchema`:
  ```ts
  /** Afrouxamentos proibidos em produção para todo processo (R5.2) e só avisados em homologação (R5.3). */
  export function afrouxamentosDeProducao(data: { RATE_LIMIT_MODE: string; PAYMENT_GATEWAY: string }): Array<{ chave: string; descricao: string }> {
    const lista: Array<{ chave: string; descricao: string }> = [];
    if (data.RATE_LIMIT_MODE === 'disabled') lista.push({ chave: 'RATE_LIMIT_MODE', descricao: 'rate limit desligado (RATE_LIMIT_MODE=disabled)' });
    if (data.PAYMENT_GATEWAY === 'mock') lista.push({ chave: 'PAYMENT_GATEWAY', descricao: 'gateway de pagamento simulado (PAYMENT_GATEWAY=mock)' });
    return lista;
  }

  /**
   * Envs exigidas só pelo servidor HTTP (R5.2, decisão do Pedro de 14/12/2026): o segredo do proxy da Vercel e o
   * Redis do rate limit só são usados pelo Backend. Workers, WhatsApp Worker e scripts não as exigem.
   */
  export function exigenciasDoServidorHttp(data: { PROXY_CLIENT_IP_SECRET?: string; RATE_LIMIT_REDIS_URL?: string }): string[] {
    return (['PROXY_CLIENT_IP_SECRET', 'RATE_LIMIT_REDIS_URL'] as const).filter((chave) => !data[chave]);
  }

  /** Chamada só por server.ts, antes de qualquer conexão. Produção: recusa a subida. Homologação: avisa. */
  export function verificarServidorHttp(dados: { NODE_ENV: string; APP_ENV: string; PROXY_CLIENT_IP_SECRET?: string; RATE_LIMIT_REDIS_URL?: string }): void {
    if (dados.NODE_ENV !== 'production') return;
    const faltando = exigenciasDoServidorHttp(dados);
    if (faltando.length === 0) return;
    if (dados.APP_ENV === 'production') {
      throw new Error(`Servidor HTTP em producao exige ${faltando.join(' e ')}. Em homologacao, defina APP_ENV=homolog`);
    }
    console.warn(`[Config] Homologacao (APP_ENV=homolog): servidor HTTP sem ${faltando.join(', ')}`);
  }
  ```
  - no fim do `superRefine`:
  ```ts
  if (data.NODE_ENV === 'production' && data.APP_ENV === 'production') {
    for (const item of afrouxamentosDeProducao(data)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: [item.chave],
        message: `Producao nao admite ${item.descricao}. Em homologacao, defina APP_ENV=homolog` });
    }
  }
  ```
  - junto dos logs de inicialização (todo processo):
  ```ts
  if (env.NODE_ENV === 'production' && env.APP_ENV === 'homolog') {
    const lista = afrouxamentosDeProducao(envData);
    console.warn(`[Config] Homologacao (APP_ENV=homolog): ${lista.length ? `afrouxamentos ativos: ${lista.map((i) => i.descricao).join('; ')}` : 'sem afrouxamentos de modo'}`);
  }
  ```
  - em `BackEnd/src/server.ts`, importar `verificarServidorHttp` de `./config/env.js` e chamar `verificarServidorHttp(env);` como **primeira linha do `try` de `start()`**, antes de `validatePaymentTokenEncryptionConfig()`. O `catch` existente registra o erro e encerra com `process.exit(1)`, e a subida falha antes de qualquer conexão. `worker.ts` e `whatsapp-worker.ts` **não** chamam a função.
- [x] **Step 4:** Rodar o teste do Step 2 e `npm test`. Expected: PASS. Nenhum teste existente usa `NODE_ENV=production` com env real, mas, se algum quebrar, listar. `grep -n "verificarServidorHttp" src/server.ts src/worker.ts src/whatsapp-worker.ts`. Expected: só `server.ts`.
- [ ] **Commit sugerido:** `Add: APP_ENV e bloqueio de afrouxamentos em producao`

### Task 4: `cookieSecure()` (R5.4)

**Files:**
- Create: `BackEnd/src/config/cookie-secure.ts`
- Modify: `BackEnd/src/modules/auth/cookies.ts:14`, `BackEnd/src/modules/auth/auth-flow.utils.ts:8`, `BackEnd/src/services/http-rate-limit.service.ts:95`
- Test: `BackEnd/src/config/__tests__/cookie-secure.test.ts` (novo) e `BackEnd/src/services/__tests__/http-rate-limit.service.test.ts`

O helper fica num módulo próprio, e não em `env.ts`, para que os testes que fazem mock de `env.js` exercitem a função real.

- [x] **Step 1: Teste que falha** (aceite F5 b):
  ```ts
  import { describe, expect, it, vi } from 'vitest';
  const settings = vi.hoisted(() => ({ NODE_ENV: 'production', COOKIE_SECURE: false, COOKIE_SAMESITE: 'lax', COOKIE_DOMAIN: '', isProduction: true }));
  vi.mock('../env.js', () => ({ env: settings }));
  import { cookieSecure } from '../cookie-secure.js';
  import { getClearCookieOptions, getCookieOptions } from '../../modules/auth/cookies.js';
  import { flowCookieOptions } from '../../modules/auth/auth-flow.utils.js';

  describe('cookieSecure (R5.4)', () => {
    it('produção com COOKIE_SECURE=false: sessão e fluxo saem Secure', () => {
      expect(cookieSecure()).toBe(true);
      expect(getCookieOptions(60).secure).toBe(true);
      expect(getClearCookieOptions().secure).toBe(true);
      expect(flowCookieOptions().secure).toBe(true);
    });
    it('desenvolvimento: só com COOKIE_SECURE=true', () => {
      Object.assign(settings, { NODE_ENV: 'development', isProduction: false, COOKIE_SECURE: false });
      expect(cookieSecure()).toBe(false);
      settings.COOKIE_SECURE = true;
      expect(cookieSecure()).toBe(true);
    });
  });
  ```
  Em `http-rate-limit.service.test.ts`, o `setCookie` do mock passa a guardar as opções (`setCookie(nome, valor, opcoes) { r.cookies.set(nome, { valor, opcoes }); ... }`, ajustando quem lê `r.cookies`). Novo caso: `carregar({ NODE_ENV: 'production', COOKIE_SECURE: false })`, requisição anônima sem `cp_rl_sid`, e conferir `opcoes.secure === true`.
- [x] **Step 2:** Rodar os dois arquivos. Expected: FAIL.
- [x] **Step 3: Implementar:**
  ```ts
  // BackEnd/src/config/cookie-secure.ts
  import { env } from './env.js';
  /** Única regra do atributo Secure dos cookies (R5.4): sempre em produção; fora dela, só com COOKIE_SECURE=true (HTTPS local). */
  export function cookieSecure(): boolean {
    return env.NODE_ENV === 'production' || env.COOKIE_SECURE === true;
  }
  ```
  Trocar `secure: env.COOKIE_SECURE` (`cookies.ts:14` e `http-rate-limit.service.ts:95`) e `secure: env.isProduction || env.COOKIE_SECURE` (`auth-flow.utils.ts:8`) por `secure: cookieSecure()`.
- [x] **Step 4:** `grep -rn "COOKIE_SECURE" src --include=*.ts | grep -v __tests__`. Expected: só `config/env.ts` e `config/cookie-secure.ts`. Depois, `npm test`: PASS.
- [ ] **Commit sugerido:** `Fix: Cookies sempre Secure em producao`

### Task 5: Erro interno genérico com `requestId` (R5.5) e conversões de R5.6

**Files:**
- Create: `BackEnd/src/utils/resposta-de-erro.ts`
- Modify: `BackEnd/src/app.ts:394-449` e os arquivos de conversão do inventário
- Test: `BackEnd/src/utils/__tests__/resposta-de-erro.test.ts`, `BackEnd/src/__tests__/erro-interno.integration.test.ts` (novos)

- [x] **Step 1: Teste unitário que falha:**
  ```ts
  import { describe, expect, it } from 'vitest';
  import { corpoDoErro } from '../resposta-de-erro.js';
  describe('corpoDoErro (R5.5, C2)', () => {
    it('5xx: mensagem genérica, statusCode e requestId, sem a mensagem interna', () => {
      const corpo = corpoDoErro(Object.assign(new Error('conexao recusada 10.0.0.3'), { code: 'PAYMENT_QUOTE_X' }), 500, 'req-1');
      expect(corpo).toEqual({ error: 'Erro interno do servidor', statusCode: 500, requestId: 'req-1' });
      expect(corpoDoErro(new Error('detalhe'), 503, 'req-2')).toEqual({ error: 'Erro interno do servidor', statusCode: 503, requestId: 'req-2' });
    });
    it('4xx: mantém mensagem e só os códigos permitidos de hoje', () => {
      expect(corpoDoErro(Object.assign(new Error('Cotação vencida.'), { code: 'PAYMENT_QUOTE_STALE' }), 409, 'r'))
        .toEqual({ error: 'Cotação vencida.', code: 'PAYMENT_QUOTE_STALE', statusCode: 409 });
      expect(corpoDoErro(Object.assign(new Error('Proibido.'), { code: 'OUTRO' }), 403, 'r')).toEqual({ error: 'Proibido.', statusCode: 403 });
    });
  });
  ```
- [x] **Step 2:** Rodar. Expected: FAIL (o módulo não existe).
- [x] **Step 3: Implementar:**
  ```ts
  // BackEnd/src/utils/resposta-de-erro.ts
  /** Códigos de domínio que o handler global já expunha em 4xx (comportamento mantido, R5.5). */
  const CODIGOS_EXPOSTOS = /^(PAYMENT_QUOTE_|INSTALLMENTS_|IDEMPOTENCY_PAYLOAD_CONFLICT|PAYMENT_IN_PROGRESS)/;
  export const MENSAGEM_ERRO_INTERNO = 'Erro interno do servidor';

  /** Corpo da resposta do handler global. 5xx nunca leva error.message (C2); o log e o ErrorLog guardam a mensagem completa. */
  export function corpoDoErro(error: { message?: string; code?: unknown }, statusCode: number, requestId: string) {
    if (statusCode >= 500) return { error: MENSAGEM_ERRO_INTERNO, statusCode, requestId };
    return {
      error: error.message || MENSAGEM_ERRO_INTERNO,
      ...(typeof error.code === 'string' && CODIGOS_EXPOSTOS.test(error.code) ? { code: error.code } : {}),
      statusCode,
    };
  }
  ```
  Em `app.ts`, o `reply.status(statusCode).send({...})` final do handler vira:
  ```ts
  reply.status(statusCode).send(corpoDoErro(error, statusCode, String((request as any).requestId ?? request.id)));
  ```
  `app.log.error(error)` e o `prisma.errorLog.create` continuam com `error.message`. Os ramos de Zod e Prisma ficam como estão.
- [x] **Step 4: Teste de integração** (aceite F5 c) em `src/__tests__/erro-interno.integration.test.ts`. A rota usada é `GET /api/legal/documentos/vigente`, que chama `ensureCurrentTermsDocument()` sem `try/catch` (`legal.routes.ts:23-31`):
  ```ts
  import { afterAll, beforeAll, expect, it, vi } from 'vitest';
  const controle = vi.hoisted(() => ({ erro: null as Error | null }));
  vi.mock('../modules/legal/legal-document.service.js', async (original) => {
    const modulo = await original<typeof import('../modules/legal/legal-document.service.js')>();
    return { ...modulo, ensureCurrentTermsDocument: async () => {
      if (controle.erro) throw controle.erro;
      return modulo.ensureCurrentTermsDocument();
    } };
  });
  import { app } from '../app.js';
  import { disconnectDatabase } from '../config/database.js';
  beforeAll(async () => { await app.ready(); });
  afterAll(async () => { await app.close(); await disconnectDatabase(); });

  it('500 com mensagem interna responde a genérica com requestId', async () => {
    controle.erro = new Error('senha do banco: segredo-interno');
    const r = await app.inject({ method: 'GET', url: '/api/legal/documentos/vigente' });
    expect(r.statusCode).toBe(500);
    expect(r.json()).toEqual({ error: 'Erro interno do servidor', statusCode: 500, requestId: expect.any(String) });
    expect(r.body).not.toContain('segredo-interno');
  });
  it('4xx de domínio preserva a mensagem', async () => {
    controle.erro = Object.assign(new Error('Documento indisponível para você.'), { statusCode: 409 });
    const r = await app.inject({ method: 'GET', url: '/api/legal/documentos/vigente' });
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe('Documento indisponível para você.');
  });
  ```
- [x] **Step 5: Conversões (c) do inventário.** Para cada item:
  - usar a classe de erro do próprio módulo quando existir (por exemplo `LoteError`, `CupomValidacaoError`, `VinculoError`), com status 4xx e código;
  - se o módulo não tiver classe, e só nesse caso, criar `BackEnd/src/utils/erro-de-negocio.ts` com `export class ErroDeNegocio extends Error { constructor(message: string, readonly statusCode: 400 | 404 | 409 | 422 = 400, readonly code?: string) { super(message); this.name = 'ErroDeNegocio'; } }`;
  - quando a ação for "rota responde", capturar na rota, como em `pedidos.routes.ts:359`.

  Cada conversão ganha um teste no arquivo de testes do módulo: status 4xx, mensagem preservada e nenhum efeito colateral novo.
- [x] **Step 6:** `npm test` mais a integração no Docker. Expected: PASS; `comm -13` vazio.
- [ ] **Commit sugerido:** `Fix: Erro interno sem mensagem tecnica e com requestId`

### Task 6: Verificação da Etapa 1

- [x] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test && npm run build`. Expected: verde.
- [x] **Step 2:** Integração em Docker. Expected: `comm -13` vazio; total igual mais os novos.
- [ ] **Step 3: Relatório:** arquivos por task, testes novos, saída do `comm`, caminho do inventário e a lista das conversões.

**Checklist do Pedro (Etapa 1)**

Antes do deploy:
1. **O3:** `APP_ENV=homolog` no serviço `api-homologacao` (Railway, ambiente homologacao). Sem isso, a homologação deixa de subir quando a branch `contapassosv2` receber este código.
2. **Variáveis do serviço Backend** (só ele executa `server.ts`). Conferir só a presença, sem valores:
   ```bash
   railway variables -s "Backend" -e production --json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const v=JSON.parse(s);for(const k of ['PROXY_CLIENT_IP_SECRET','RATE_LIMIT_REDIS_URL'])console.log(k,Boolean(v[k]));console.log('RATE_LIMIT_MODE',v.RATE_LIMIT_MODE??'(padrao enforce)');console.log('PAYMENT_GATEWAY',v.PAYMENT_GATEWAY??'(padrao mercadopago)')})"
   ```
   - As duas precisam estar presentes. Sem elas, o Backend não sobe.
   - Nos Workers e no WhatsApp Worker, conferir só `RATE_LIMIT_MODE` diferente de `disabled` e `PAYMENT_GATEWAY` diferente de `mock` (as regras de modo valem para todo processo), com o mesmo comando e `-s "<serviço>"`. Esses serviços **não** precisam de `PROXY_CLIENT_IP_SECRET` nem de `RATE_LIMIT_REDIS_URL` (decisão do Pedro de 14/12/2026).
3. **`BackEnd/.env.main`** (recomendado, não bloqueante). Os scripts de produção não executam `server.ts`, então a falta dessas duas variáveis não os impede de rodar. Manter o arquivo alinhado com o Backend evita surpresa se algum script vier a subir o servidor HTTP. Conferir a presença:
   ```bash
   node -e "const v=require('dotenv').parse(require('fs').readFileSync('.env.main'));for(const k of ['PROXY_CLIENT_IP_SECRET','RATE_LIMIT_REDIS_URL'])console.log(k,Boolean(v[k]))"
   ```
   Acrescentar o que faltar.
4. Commit da etapa e publicação.

Depois do deploy:
5. Logs dos 3 serviços: nenhum `Variaveis de ambiente invalidas`. No Backend, nenhum `Servidor HTTP em producao exige`. Na homologação, a linha `[Config] Homologacao (APP_ENV=homolog)` aparece.
6. No navegador, em DevTools, Application, Cookies: `cp_access`, `cp_refresh` e `cp_rl_sid` com `Secure`.
7. `/dev/errors`: o próximo 5xx aparece com a mensagem completa. A resposta da API traz `requestId`, que permite localizar o erro.

**Rollback:** redeploy do deployment anterior. Nenhum dado é alterado.

---

# ETAPA 2: Uploads e entrega de arquivos (F3) (publicável sozinha)

### Task 7: Validação de imagem (R3.2, R3.3, C6)

**Files:**
- Create: `BackEnd/src/modules/uploads/uploads.validation.ts`
- Test: `BackEnd/src/modules/uploads/__tests__/uploads.validation.test.ts`

Mesmo padrão do presskit (`presskit.validation.ts:64-80`: `file-type` mais `sharp` com `limitInputPixels: 40_000_000`). O limite de 40 MP é o mesmo do presskit: cobre qualquer imagem de até 10 MB de uso real (banner e card) e limita a memória de decodificação a cerca de 160 MB.

- [x] **Step 1: Testes que falham.** Os buffers são gerados com `sharp({ create: { width, height, channels: 3, background: '#336699' } })`.
  - (a) PNG válido 2000x1000 com `tipo` banner gera webp: `(await sharp(saida).metadata()).format === 'webp'`, largura ≤ 1400 e altura ≤ 500 (aceite F3 c).
  - (b) HTML (`Buffer.from('<html><script>alert(1)</script></html>')`) gera `UploadRecusadoError` com code `FORMATO_IMAGEM` (aceites a e b).
  - (c) `.bin` aleatório (`randomBytes(2048)`) dá `FORMATO_IMAGEM`.
  - (d) GIF (`sharp(...).gif()`) dá `FORMATO_IMAGEM`.
  - (e) PNG com IHDR adulterado para 50000x50000 dá `IMAGEM_ILEGIVEL` (aceite d). O helper do teste reescreve largura e altura no IHDR e recalcula o CRC com `zlib.crc32` (Node ≥ 20.15; senão, uma função de CRC32 de 8 linhas no teste). O teste confere antes que `sharp(buf).metadata()` lê 50000x50000, para provar que a recusa vem do limite e não de um arquivo corrompido.
  - (f) JPEG truncado (os primeiros 200 bytes de um JPEG válido) dá `IMAGEM_ILEGIVEL`.
- [x] **Step 2:** `npx vitest run src/modules/uploads/__tests__/uploads.validation.test.ts`. Expected: FAIL.
- [x] **Step 3: Implementar:**
  ```ts
  import sharp from 'sharp';
  import { CONTENT_TYPES_IMAGEM, type TipoImagem } from './uploads.schemas.js';

  export const LIMITE_PIXELS_IMAGEM = 40_000_000;
  export const TAMANHO_MAXIMO_VIDEO_BYTES = 209_715_200; // 200 MB
  /** Caixa de saída de cada imagem (redimensionamento atual, mantido). */
  export const DIMENSOES_DE_SAIDA: Record<TipoImagem, readonly [number, number]> = {
    card: [800, 800], kit: [1200, 800], banner: [1400, 500],
  };
  export const MENSAGENS_UPLOAD = {
    FORMATO_IMAGEM: 'Formato de imagem não aceito. Envie JPG, PNG ou WEBP.',
    IMAGEM_ILEGIVEL: 'Não foi possível ler a imagem. Envie outro arquivo.',
    FORMATO_VIDEO: 'Formato de vídeo não aceito. Envie MP4, WEBM ou MOV.',
    VIDEO_GRANDE: 'O vídeo passa de 200 MB. Envie um arquivo menor.',
    NAO_CORRESPONDE: 'O arquivo enviado não corresponde ao formato informado.',
    VIDEO_AUSENTE: 'Não encontramos o vídeo enviado. Envie novamente.',
  } as const;
  export type MotivoDeRecusa = keyof typeof MENSAGENS_UPLOAD;

  export class UploadRecusadoError extends Error {
    readonly statusCode = 400;
    constructor(readonly code: MotivoDeRecusa) { super(MENSAGENS_UPLOAD[code]); this.name = 'UploadRecusadoError'; }
  }

  const MIMES_IMAGEM = new Set<string>(CONTENT_TYPES_IMAGEM);
  const FORMATOS_SHARP = new Set(['jpeg', 'png', 'webp']);

  /** Identifica pelo conteúdo, decodifica com limite e devolve sempre webp. Nada é gravado aqui. */
  export async function prepararImagem(buffer: Buffer, tipo: TipoImagem): Promise<Buffer> {
    const { fileTypeFromBuffer } = await import('file-type');
    const detectado = await fileTypeFromBuffer(buffer);
    if (!detectado || !MIMES_IMAGEM.has(detectado.mime)) throw new UploadRecusadoError('FORMATO_IMAGEM');
    let metadata: sharp.Metadata;
    try { metadata = await sharp(buffer, { limitInputPixels: LIMITE_PIXELS_IMAGEM }).metadata(); }
    catch { throw new UploadRecusadoError('IMAGEM_ILEGIVEL'); }
    if (!metadata.format || !FORMATOS_SHARP.has(metadata.format)) throw new UploadRecusadoError('FORMATO_IMAGEM');
    if (!metadata.width || !metadata.height || metadata.width * metadata.height > LIMITE_PIXELS_IMAGEM) {
      throw new UploadRecusadoError('IMAGEM_ILEGIVEL');
    }
    const [largura, altura] = DIMENSOES_DE_SAIDA[tipo];
    try {
      return await sharp(buffer, { limitInputPixels: LIMITE_PIXELS_IMAGEM })
        .rotate()
        .resize(largura, altura, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch { throw new UploadRecusadoError('IMAGEM_ILEGIVEL'); }
  }
  ```
  `.rotate()` aplica a orientação EXIF antes de descartar os metadados. Sem isso, foto de celular sai deitada (ver Decisões).
- [x] **Step 4:** Rodar. Expected: PASS.

### Task 8: Rota `/upload` (R3.1 a R3.4)

**Files:**
- Modify: `BackEnd/src/modules/uploads/uploads.routes.ts:66-181`, `uploads.service.ts:157-167`
- Test: `BackEnd/src/modules/uploads/__tests__/uploads.routes.test.ts` (novo)

O teste da rota sobe um Fastify mínimo com `@fastify/multipart` (limite de 10 MB, como em `app.ts:152`) e `uploadsRoutes` no prefixo `/api/uploads`. Mocks:
- `../../../config/env.js`: `{ env: { R2_BUCKET: 'publico', isDevelopment: false, BACKEND_URL: 'https://api.example' } }`;
- `../../../config/r2.js`: `{ r2Client: { send }, r2PresignClient: {} }`;
- `../../../config/database.js`: `prisma.evento.findUnique` e `update`;
- `../../../middlewares/auth.middleware.js`: `adminMiddleware: async () => {}`;
- `../../eventos/eventos-cache.js`: `invalidarCacheEvento: vi.fn()`;
- `@aws-sdk/s3-request-presigner`: `getSignedUrl: vi.fn(async () => 'https://r2.example/assinada?X-Amz-SignedHeaders=content-length%3Bhost')`.

O corpo multipart é montado à mão, no padrão de `conta-exclusao-mutacoes.integration.test.ts:42`, com um helper `corpoMultipart({ eventoId, tipo }, { nome, mimetype, conteudo })`.

- [x] **Step 1: Testes que falham:**
  - HTML com mimetype `image/png` e `tipo=banner`: 400, `code: 'FORMATO_IMAGEM'`, `send` não chamado e `prisma.evento.update` não chamado (aceite a);
  - `.bin` com `text/html`: 400, nada gravado (aceite b);
  - `tipo=percurso`: 400 `'Tipo inválido. Use: card, kit ou banner'` (R3.1);
  - PNG válido: 200, um `PutObjectCommand` com `ContentType: 'image/webp'`, `Key` terminando em `.webp` e `Body` webp (aceite c, R3.4).
- [x] **Step 2:** Rodar. Expected: FAIL.
- [x] **Step 3: Implementar na rota:**
  - validação do tipo: `if (!(TIPOS_IMAGEM as readonly string[]).includes(tipo)) return reply.status(400).send({ success: false, error: 'Tipo inválido. Use: card, kit ou banner' });`
  - substituir o bloco "Comprimir imagens" (linhas 132-146) por `fileBuffer = await prepararImagem(fileBuffer, tipo as TipoImagem); const contentType = 'image/webp';`, com `gerarKey(..., contentType)` e `uploadFile(key, fileBuffer, contentType)`. O `mimeType` do multipart deixa de ser lido para qualquer decisão; remover a variável.
  - no `catch`, antes do 500: `if (error instanceof UploadRecusadoError) return reply.status(400).send({ success: false, error: error.message, code: error.code });`
  - em `uploads.service.ts`, `contentTypeToExt`: `'video/quicktime': 'mov'` (hoje `'mp4'`).
- [x] **Step 4:** Rodar. Expected: PASS.

### Task 9: Presign amarrado ao tamanho (R3.5, R3.6; aceite e, f)

**Files:**
- Modify: `uploads.schemas.ts:30-41`, `uploads.service.ts:30-38`, `uploads.routes.ts:14-60`, `BackEnd/src/config/r2.ts`
- Test: `uploads.routes.test.ts`, `BackEnd/src/modules/uploads/__tests__/uploads.presign.test.ts` (novo)

**Evidência (protótipo no scratchpad, SDK 3.1189):**
- Hoje a URL assinada sai com `X-Amz-SignedHeaders=host` e com `x-amz-checksum-crc32` (o CRC do corpo vazio). Com `ContentLength`, passa a `content-length;host`.
- Com `requestChecksumCalculation: 'WHEN_REQUIRED'`, o parâmetro de checksum some.
- O R2 não implementa `x-amz-sdk-checksum-algorithm` (tabela de compatibilidade S3 da Cloudflare), e há relatos de PUT recusado por causa disso. O vídeo de percurso pode já estar falhando hoje; isso não foi verificado.

- [x] **Step 1: Testes que falham:**
  - em `uploads.presign.test.ts`, com o SDK real e credenciais falsas (sem rede), mockando só `env.js` com `R2_ENDPOINT: 'https://conta.r2.example'`, `R2_ACCESS_KEY_ID: 'AKIAFALSA'`, `R2_SECRET_ACCESS_KEY: 'segredo'`, `R2_BUCKET: 'publico'`:
  ```ts
  const url = new URL(await uploadsService.getPresignedPutUrl('eventos/e/percurso/a.mp4', 'video/mp4', 1234, 600));
  expect(url.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toContain('content-length');
  expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
  expect([...url.searchParams.keys()].some((k) => k.startsWith('x-amz-checksum'))).toBe(false);
  ```
  - em `uploads.routes.test.ts`:
    - presign com `tamanhoBytes: 209_715_201` dá 400;
    - presign com `contentType: 'image/png'` dá 400;
    - presign com `tipo: 'banner'` dá 400;
    - presign sem `tamanhoBytes` dá 400;
    - presign válido (`video/mp4`, 10 MB) dá 200 com `expiresIn: 600`.
- [x] **Step 2:** Rodar. Expected: FAIL.
- [x] **Step 3: Implementar.**

  Schemas:
  ```ts
  import { TAMANHO_MAXIMO_VIDEO_BYTES } from './uploads.validation.js';
  const tamanhoDoVideo = z.number().int().min(1).max(TAMANHO_MAXIMO_VIDEO_BYTES);
  export const presignSchema = z.object({
    eventoId: z.string().min(1, 'ID de evento obrigatório'),
    tipo: z.literal('percurso'),
    contentType: z.enum(CONTENT_TYPES_VIDEO),
    fileName: z.string().min(1).max(200),
    tamanhoBytes: tamanhoDoVideo,
  });
  export const confirmSchema = z.object({
    eventoId: z.string().min(1, 'ID de evento obrigatório'),
    tipo: z.literal('percurso'),
    key: z.string().min(1),
    tamanhoBytes: tamanhoDoVideo.optional(),
  });
  ```
  A constante fica em `uploads.validation.ts`. Se isso criar import circular com `CONTENT_TYPES_IMAGEM`, movê-la para `uploads.schemas.ts` e importá-la na validação.

  Em `config/r2.ts`:
  ```ts
  /**
   * Só para URLs assinadas de envio direto pelo navegador. Desde o 3.729, o SDK põe na URL o
   * x-amz-checksum-crc32 do corpo vazio, que o R2 não implementa. Aqui o checksum só entra quando
   * a operação exige.
   */
  export const r2PresignClient = new S3Client({
    region: 'auto', endpoint: env.R2_ENDPOINT, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID || '', secretAccessKey: env.R2_SECRET_ACCESS_KEY || '' },
  });
  ```
  Serviço:
  ```ts
  async getPresignedPutUrl(key: string, contentType: string, tamanhoBytes: number, expiresIn: number): Promise<string> {
    const command = new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: key, ContentType: contentType, ContentLength: tamanhoBytes });
    return getSignedUrl(r2PresignClient, command, { expiresIn });
  }
  ```
  Rota:
  - `const data = presignSchema.parse(request.body);` sai do `try`, para que o ZodError chegue ao handler global como 400 (R1.6);
  - `export const EXPIRACAO_PRESIGN_VIDEO_S = 600;` em `uploads.routes.ts`;
  - `getPresignedPutUrl(key, data.contentType, data.tamanhoBytes, EXPIRACAO_PRESIGN_VIDEO_S)` e `expiresIn: EXPIRACAO_PRESIGN_VIDEO_S` na resposta.
- [x] **Step 4:** Rodar. Expected: PASS.

### Task 10: Confirm com conferência do objeto (R3.7; aceite g)

**Files:**
- Modify: `uploads.validation.ts`, `uploads.routes.ts:187-232`
- Test: `uploads.validation.test.ts`, `uploads.routes.test.ts`

- [x] **Step 1: Testes que falham** (com `send` mockado, por tipo de comando):
  - Head `{ ContentLength: 5000, ContentType: 'video/mp4' }` e Get com os bytes de `<html>...` dão `FORMATO_VIDEO`, e a ordem dos comandos é `HeadObjectCommand`, `GetObjectCommand` (com `Range: 'bytes=0-4099'`) e `DeleteObjectCommand` (aceite g);
  - Head com `ContentLength: 209_715_201` dá `VIDEO_GRANDE` e apaga o objeto;
  - Head com `ContentLength: 5000` e declarado 4000 dá `NAO_CORRESPONDE` e apaga o objeto;
  - Head com `ContentType: 'text/html'` dá `FORMATO_VIDEO` e apaga o objeto;
  - Head em `video/webm` com cabeçalho MP4 (`ftypisom`) dá `NAO_CORRESPONDE` e apaga o objeto;
  - MP4 válido (cabeçalho `ftypisom` de 32 bytes) com `video/mp4` passa, e MOV (`ftypqt  `) com `video/mp4` também passa (par ISO BMFF, como no presskit);
  - Head 404 (`{ name: 'NotFound', $metadata: { httpStatusCode: 404 } }`) dá `VIDEO_AUSENTE`, sem Delete;
  - Head com timeout genérico propaga o erro, sem Delete;
  - Delete que falha mantém a recusa (400) e registra `console.error`;
  - na rota, confirm recusado dá 400, `{ code }` e nenhum `prisma.evento.update`. Chave de outro evento dá 400 "Key inválida para este evento", sem nenhum comando S3.
- [x] **Step 2:** Rodar. Expected: FAIL.
- [x] **Step 3: Implementar** em `uploads.validation.ts`:
  ```ts
  import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
  import { env } from '../../config/env.js';
  import { r2Client } from '../../config/r2.js';
  import { CONTENT_TYPES_VIDEO } from './uploads.schemas.js';

  const BYTES_DE_ASSINATURA = 4100;
  const opcoesR2 = () => ({ abortSignal: AbortSignal.timeout(30_000) });
  const naoEncontrado = (e: unknown) => (e as { name?: string })?.name === 'NotFound'
    || (e as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode === 404;
  /** Família do contêiner: mp4 e quicktime são ISO BMFF; m4v é MP4 (mesma regra do presskit). */
  function familia(mime: string | undefined): 'iso' | 'webm' | null {
    if (mime === 'video/mp4' || mime === 'video/quicktime' || mime === 'video/x-m4v') return 'iso';
    if (mime === 'video/webm') return 'webm';
    return null;
  }

  /** R3.7: confere o objeto enviado por URL assinada; se recusar, apaga e lança UploadRecusadoError. */
  export async function validarVideoEnviado(key: string, tamanhoDeclarado?: number): Promise<void> {
    let cabecalho: { ContentLength?: number; ContentType?: string };
    try { cabecalho = await r2Client.send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key: key }), opcoesR2()); }
    catch (error) { if (naoEncontrado(error)) throw new UploadRecusadoError('VIDEO_AUSENTE'); throw error; }
    const motivo = motivoDoCabecalho(cabecalho, tamanhoDeclarado) ?? await motivoDoConteudo(key, cabecalho.ContentType!);
    if (!motivo) return;
    try { await r2Client.send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET, Key: key }), opcoesR2()); }
    catch (error) { console.error('[Uploads] Falha ao apagar vídeo recusado', { key, erro: (error as Error).message }); }
    throw new UploadRecusadoError(motivo);
  }

  function motivoDoCabecalho(c: { ContentLength?: number; ContentType?: string }, declarado?: number): MotivoDeRecusa | null {
    if (!c.ContentType || !(CONTENT_TYPES_VIDEO as readonly string[]).includes(c.ContentType)) return 'FORMATO_VIDEO';
    if (c.ContentLength === undefined || c.ContentLength > TAMANHO_MAXIMO_VIDEO_BYTES) return 'VIDEO_GRANDE';
    if (declarado !== undefined && c.ContentLength !== declarado) return 'NAO_CORRESPONDE';
    return null;
  }

  async function motivoDoConteudo(key: string, contentType: string): Promise<MotivoDeRecusa | null> {
    const objeto = await r2Client.send(new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: key, Range: `bytes=0-${BYTES_DE_ASSINATURA - 1}` }), opcoesR2());
    const bytes = Buffer.from(await objeto.Body!.transformToByteArray());
    const { fileTypeFromBuffer } = await import('file-type');
    const detectada = familia((await fileTypeFromBuffer(bytes))?.mime);
    if (!detectada) return 'FORMATO_VIDEO';
    return detectada === familia(contentType) ? null : 'NAO_CORRESPONDE';
  }
  ```
  Rota `/confirm`:
  - `confirmSchema.parse` fora do `try`;
  - `validarChave(data.key)` da Task 11 (403 se recusar) **antes** de `validateKeyOwnership`. O `startsWith` aceitaria `eventos/{id}/percurso/../x`;
  - posse primeiro: chave de outro evento não é apagada;
  - depois `await validarVideoEnviado(data.key, data.tamanhoBytes)`;
  - no `catch`: `if (error instanceof UploadRecusadoError) return reply.status(400).send({ success: false, error: error.message, code: error.code });`
- [x] **Step 4:** Rodar. Expected: PASS.

### Task 11: Entrega endurecida (R3.9 a R3.13; aceites h, i, j)

**Files:**
- Create: `BackEnd/src/modules/uploads/uploads.entrega.ts`
- Modify: `uploads.routes.ts:236-266`, `uploads.service.ts:132-152`
- Test: `BackEnd/src/modules/uploads/__tests__/uploads.entrega.test.ts` e `uploads.routes.test.ts`

- [x] **Step 1: Testes que falham:**
  - `chaveDaUrl('/api/uploads/file/eventos/e1/banner/a.webp?v=2')` devolve `'eventos/e1/banner/a.webp'` (a query sai);
  - 403 (`ChaveRecusadaError`) para:
    - `eventos/%2e%2e/x` e `eventos/..%2Fsegredo` (aceite j);
    - `eventos//a`;
    - `eventos/./a`;
    - `eventos\\a` codificado como `%5C`;
    - `privado/a`;
    - `%E0%A4%A` (URI malformada);
  - `eventos/%252e%252e/a` é decodificado uma vez só e vira o segmento literal `%2e%2e`, que é aceito (prova de que não há segunda decodificação);
  - `cabecalhosDeEntrega('image/webp')` leva o tipo, `public, max-age=31536000, immutable`, ACAO `*`, `nosniff` e a CSP;
  - `cabecalhosDeEntrega('text/html')` e `cabecalhosDeEntrega(undefined)` levam `application/octet-stream`, `attachment`, `private, no-store`, sem ACAO, com `nosniff` e a CSP (aceite h);
  - na rota (Get mockado com `Body` em `Readable.from(['x'])`):
    - `text/html` sai com esses cabeçalhos e status 200;
    - `image/png` sai com o tipo e a CSP (aceite i);
    - `GET /api/uploads/file/eventos/%2e%2e/x` dá 403 sem chamar `send`;
    - o `GetObjectCommand` recebe exatamente a chave validada;
    - com `isDevelopment: false`, nenhum `console.log` contém a URL nem a chave (R3.13).
- [x] **Step 2:** Rodar. Expected: FAIL.
- [x] **Step 3: Implementar:**
  ```ts
  // BackEnd/src/modules/uploads/uploads.entrega.ts
  const PREFIXO_DA_ROTA = '/api/uploads/file/';
  export const PREFIXOS_DE_ENTREGA = ['eventos/', 'usuarios/'] as const;
  /** Allowlist de entrega (R3.11). Fora dela, download sem cache (R3.12). */
  export const TIPOS_DE_ENTREGA = new Set(['image/webp', 'image/jpeg', 'image/png', 'video/mp4', 'video/webm', 'video/quicktime']);
  const CABECALHOS_SEMPRE = { 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" };

  export class ChaveRecusadaError extends Error {
    constructor() { super('KEY_NAO_PERMITIDA'); this.name = 'ChaveRecusadaError'; }
  }

  /** R3.9: chave já decodificada; devolve a mesma string ou recusa. */
  export function validarChave(chave: string): string {
    if (chave.includes('\\') || chave.includes('\0')) throw new ChaveRecusadaError();
    if (chave.split('/').some((s) => s === '' || s === '.' || s === '..')) throw new ChaveRecusadaError();
    if (!PREFIXOS_DE_ENTREGA.some((p) => chave.startsWith(p))) throw new ChaveRecusadaError();
    return chave;
  }

  /** Caminho cru da requisição, sem query; decodificado uma única vez. */
  export function chaveDaUrl(url: string): string {
    const caminho = url.split('?')[0];
    if (!caminho.startsWith(PREFIXO_DA_ROTA)) throw new ChaveRecusadaError();
    let chave: string;
    try { chave = decodeURIComponent(caminho.slice(PREFIXO_DA_ROTA.length)); } catch { throw new ChaveRecusadaError(); }
    return validarChave(chave);
  }

  export function cabecalhosDeEntrega(contentType: string | undefined): Record<string, string> {
    const tipo = contentType?.split(';')[0].trim().toLowerCase();
    if (tipo && TIPOS_DE_ENTREGA.has(tipo)) {
      return { ...CABECALHOS_SEMPRE, 'Content-Type': tipo, 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*' };
    }
    return { ...CABECALHOS_SEMPRE, 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment', 'Cache-Control': 'private, no-store' };
  }
  ```
  - `getFileStream(key)`: troca a normalização própria (linhas 134-139) por `const chave = validarChave(key);` (defesa em profundidade, sem decodificar) e usa `Key: chave`.
  - Rota:
  ```ts
  app.get('/file/*', async (request, reply) => {
    let chave: string;
    try { chave = chaveDaUrl(request.url); } catch { return reply.status(403).send({ error: 'Acesso negado' }); }
    if (env.isDevelopment) console.log('[Uploads Proxy] Key:', chave);
    try {
      const { stream, contentType, contentLength } = await uploadsService.getFileStream(chave);
      reply.headers(cabecalhosDeEntrega(contentType));
      if (contentLength) reply.header('Content-Length', contentLength);
      return reply.send(stream);
    } catch (error) {
      console.error('[Uploads Proxy] Erro:', (error as Error).message);
      return reply.status(404).send({ error: 'Arquivo não encontrado' });
    }
  });
  ```
  O CORS global pode refletir uma Origin permitida (as do próprio site) em requisições com `Origin`. O teste de "sem ACAO" usa requisição sem `Origin`, como as de `<img>` e `<video>`.
- [x] **Step 4:** Rodar. Expected: PASS.
- [ ] **Commit sugerido (Tasks 7 a 11):** `Fix: Uploads validados pelo conteudo e entrega com allowlist de tipo`

### Task 12: Script de auditoria do bucket (R3.14; aceite k)

**Files:**
- Create: `BackEnd/src/scripts/uploads/auditar-tipos-bucket.ts`
- Test: `BackEnd/src/scripts/uploads/__tests__/auditar-tipos-bucket.test.ts`

O script não importa `config/env.ts`: lê só `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` e `R2_BUCKET` de `process.env`. Assim, não depende da validação completa nem das regras da Etapa 1.

- [x] **Step 1: Testes que falham** (cliente falso `{ send }`):
  - duas páginas de `ListObjectsV2` (com `NextContinuationToken`) para `eventos/` e uma para `usuarios/`;
  - Head devolve `image/webp`, `text/html` e `application/octet-stream`, este para uma chave `.bin`;
  - o relatório tem exatamente os itens fora da allowlist (motivo `tipo-fora-da-allowlist`) e os `.bin` (motivo `extensao-bin`);
  - **todo comando enviado é `ListObjectsV2Command` ou `HeadObjectCommand`**, conferido por `constructor.name` em todas as chamadas (aceite k);
  - `validarCaminhoDeSaida('C:/Users/pedro/Documents/GitHub/ContaPassos/x.json', raiz)` lança erro; um caminho fora do repositório passa.
- [x] **Step 2:** Rodar. Expected: FAIL.
- [x] **Step 3: Implementar:**
  - `export async function auditarTiposDoBucket(cliente: { send: S3Client['send'] }, bucket: string, prefixos = PREFIXOS_DE_ENTREGA)`:
    - lista paginada, com `MaxKeys: 1000`;
    - Head com concorrência 8 (fila simples);
    - devolve `{ total, foraDaAllowlist: Array<{ key, contentType, tamanho, ultimaAlteracao, motivo }> }`;
    - usa `TIPOS_DE_ENTREGA` e `PREFIXOS_DE_ENTREGA` de `uploads.entrega.ts`.
  - `export function validarCaminhoDeSaida(caminho: string, raizDoRepositorio: string): string`: resolve o caminho, recusa se estiver dentro da raiz (comparação sem diferenciar maiúsculas no Windows) e exige `.json`.
  - CLI, ativada só quando o arquivo é o executado (`import.meta.url === pathToFileURL(process.argv[1]).href`):
    - `--saida <arquivo.json>` obrigatório;
    - monta o `S3Client` com as 4 envs e `forcePathStyle`;
    - grava JSON com `geradoEm`, `bucket`, `total` e `itens`;
    - imprime só os totais e o caminho.
- [x] **Step 4:** Rodar. Expected: PASS.
- [ ] **Commit sugerido:** `Add: Auditoria somente leitura dos tipos do bucket publico`

### Task 13: Frontend do vídeo de percurso (R3.8)

**Files:**
- Create: `frontEnd/src/app/admin/eventos/[id]/editar/video-percurso.ts`
- Modify: `frontEnd/src/app/admin/eventos/[id]/editar/page.tsx:1252-1274`
- Test: `frontEnd/src/app/admin/eventos/[id]/editar/__tests__/video-percurso.test.ts`

- [x] **Step 1: Teste que falha:**
  ```ts
  import { describe, expect, it } from 'vitest';
  import { corpoDoConfirm, corpoDoPresign, recusaDoVideo, TAMANHO_MAXIMO_VIDEO_BYTES } from '../video-percurso';
  describe('vídeo de percurso (R3.8)', () => {
    it('recusa acima de 200 MB e formato fora da lista, antes do envio', () => {
      expect(recusaDoVideo({ size: TAMANHO_MAXIMO_VIDEO_BYTES + 1, type: 'video/mp4' })).toBe('O vídeo passa de 200 MB. Envie um arquivo menor.');
      expect(recusaDoVideo({ size: 10, type: 'video/x-msvideo' })).toBe('Formato de vídeo não aceito. Envie MP4, WEBM ou MOV.');
      expect(recusaDoVideo({ size: TAMANHO_MAXIMO_VIDEO_BYTES, type: 'video/quicktime' })).toBeNull();
    });
    it('envia tamanhoBytes no presign e no confirm', () => {
      const arquivo = { name: 'percurso.mp4', size: 1234, type: 'video/mp4' };
      expect(corpoDoPresign('e1', arquivo)).toEqual({ eventoId: 'e1', tipo: 'percurso', fileName: 'percurso.mp4', contentType: 'video/mp4', tamanhoBytes: 1234 });
      expect(corpoDoConfirm('e1', 'k', arquivo)).toEqual({ eventoId: 'e1', tipo: 'percurso', key: 'k', tamanhoBytes: 1234 });
    });
    it('mensagens sem travessão', () => {
      expect(recusaDoVideo({ size: TAMANHO_MAXIMO_VIDEO_BYTES + 1, type: 'video/mp4' })).not.toMatch(/[\u2013\u2014]/);
    });
  });
  ```
- [x] **Step 2:** `npx vitest run "src/app/admin/eventos/[id]/editar/__tests__/video-percurso.test.ts"`. Expected: FAIL.
- [x] **Step 3: Implementar** `video-percurso.ts`:
  - as constantes `TAMANHO_MAXIMO_VIDEO_BYTES = 200 * 1024 * 1024` e `TIPOS_DE_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime']`;
  - as duas mensagens de C6;
  - `recusaDoVideo`, `corpoDoPresign` e `corpoDoConfirm`.

  Em `page.tsx`, `uploadVideo`:
  - antes de `setUploadingVideo(true)`: `const recusa = recusaDoVideo(file); if (recusa) { setErro(recusa); return; }`;
  - presign com `JSON.stringify(corpoDoPresign(eventoId, file))` e confirm com `JSON.stringify(corpoDoConfirm(eventoId, key, file))`;
  - corrigir o mojibake da linha 1270 (`"vÃ­deo"` para `"vídeo"`);
  - o XHR que termina com status ≥ 300 rejeita com `"Não foi possível enviar o vídeo. Tente novamente."`.

  As mensagens do backend já são exibidas (`e.error`, `confirmBody.error`).
- [x] **Step 4:** Frontend: `npx tsc --noEmit && npm test`. Expected: PASS.
- [ ] **Commit sugerido:** `Fix: Envio do video de percurso informa o tamanho e recusa acima de 200 MB`

### Task 14: Verificação da Etapa 2

- [x] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test && npm run build`. Expected: verde.
- [x] **Step 2:** Integração em Docker. Expected: `comm -13` vazio.
- [x] **Step 3:** Frontend: `npx tsc --noEmit && npm test && npm run build && npx eslint 2>&1 | tail -3`. Expected: sem erro novo de lint.
- [x] **Step 4:** `grep -rn "\[Uploads Proxy\] URL" BackEnd/src`. Expected: vazio.
- [x] **Step 5: Relatório:** arquivos, testes novos e a saída do `comm`.

**Checklist do Pedro (Etapa 2)**

Antes do deploy:
1. Commit da etapa. Publicar o Backend e depois o frontend. A ordem inversa não quebra nada: o backend antigo ignora `tamanhoBytes`.

Depois do deploy:
2. **Cabeçalhos:**
   - `curl -sI "https://api.contapassos.com.br/api/uploads/file/<chave de um banner existente>"`: `content-type: image/...`, `x-content-type-options: nosniff`, `content-security-policy: default-src 'none'; sandbox`;
   - `curl -s -o /dev/null -w "%{http_code}" "https://api.contapassos.com.br/api/uploads/file/eventos/%2e%2e/x"`: `403`.
3. **Imagem:** no admin, enviar um PNG como banner de um evento de teste. Ele aparece e a chave termina em `.webp`.
4. **Prova do aceite F3 (f) e (g) no R2** (comprovação documentada), num evento de teste:
   - DevTools, Console, no admin: `const r = await fetch('/api/uploads/presign',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({eventoId:'<id>',tipo:'percurso',fileName:'t.mp4',contentType:'video/mp4',tamanhoBytes:10})}).then(r=>r.json())`;
   - PUT com 11 bytes: `curl -s -o /dev/null -w "%{http_code}" -X PUT -H "Content-Type: video/mp4" --data-binary "01234567890" "<r.uploadUrl>"`. Expected: `403` (SignatureDoesNotMatch);
   - novo presign e PUT com exatamente 10 bytes (`0123456789`). Expected: `200`. Isso também prova que o envio direto funciona sem o checksum;
   - `fetch('/api/uploads/confirm', …{eventoId, tipo:'percurso', key: r.key, tamanhoBytes: 10})`. Expected: 400 "Formato de vídeo não aceito…", e `curl -sI` da chave dá 404 (objeto apagado);
   - anotar os três resultados no fechamento;
   - por fim, enviar um vídeo real pela tela. Ele aparece no evento.
5. **O5, auditoria do bucket** (só leitura):
   `NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npx tsx src/scripts/uploads/auditar-tipos-bucket.ts --saida "C:/Users/pedro/Documents/auditoria-bucket-<data>.json"`.
   - Para cada item fora da allowlist: ele já sai como download, sem cache. Decidir se apaga (manual, no painel do R2) e se o evento precisa de nova imagem.
   - Se houver item, limpar o cache da Vercel (Project, Settings, Data Cache, Purge) para que o otimizador de imagens não sirva versões antigas.

**Rollback:**
- redeploy anterior (Backend e Vercel);
- vídeos enviados com o novo frontend continuam válidos no backend antigo;
- imagens gravadas como `.webp` continuam servidas.

---

# ETAPA 3: Superfície de autenticação (F4) (publicável sozinha)

**Pré-requisitos:**
- Etapa 4 do Plan 2 aprovada e publicada, porque mexe nos mesmos ramos de `auth.routes.ts` e em `account-proof.service.ts`.
- Item 1 do checklist desta etapa (O4), antes do deploy.
- Refazer a Task 1 (baseline) no início desta etapa.

### Task 15: Helper do hash falso (R4.4)

**Files:**
- Modify: `BackEnd/src/utils/hash.ts`, `BackEnd/src/server.ts`
- Test: `BackEnd/src/utils/__tests__/hash-falso.test.ts` (novo)

**Decisão sobre a geração:** o hash é gerado uma vez, num `Promise` memoizado, e `server.ts` o prepara antes do `listen` ("na subida"). Não é gerado no import, porque muitos testes fazem mock de `env.js` sem `PASSWORD_HASH_ROUNDS`, e um `hashSync` no topo do módulo quebraria esses testes.

- [ ] **Step 1: Teste que falha:**
  ```ts
  import bcrypt from 'bcryptjs';
  import { describe, expect, it, vi } from 'vitest';
  vi.mock('../../config/env.js', () => ({ env: { NODE_ENV: 'test', PASSWORD_HASH_ROUNDS: 5 } }));
  import { compararComHashFalso, prepararHashFalso } from '../hash.js';

  describe('hash falso (R4.4)', () => {
    it('custo igual a PASSWORD_HASH_ROUNDS e gerado uma vez só', async () => {
      const hash = await prepararHashFalso();
      expect(bcrypt.getRounds(hash)).toBe(5);
      expect(await prepararHashFalso()).toBe(hash);
    });
    it('compara exatamente uma vez e sempre devolve false', async () => {
      await prepararHashFalso();
      const compare = vi.spyOn(bcrypt, 'compare');
      expect(await compararComHashFalso('qualquer-senha')).toBe(false);
      expect(compare).toHaveBeenCalledTimes(1);
    });
  });
  ```
- [ ] **Step 2:** `npx vitest run src/utils/__tests__/hash-falso.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementar** em `hash.ts`:
  ```ts
  import { randomBytes } from 'node:crypto';
  let hashFalso: Promise<string> | null = null;

  /**
   * Hash de uma senha aleatória, com o custo atual. É usado quando não há senha a comparar, para que os
   * ramos "conta inexistente", "inativa" e "sem senha" custem o mesmo que uma senha errada (R4.4).
   * Gerado uma vez; server.ts chama na subida.
   */
  export function prepararHashFalso(): Promise<string> {
    hashFalso ??= bcrypt.hash(randomBytes(32).toString('base64url'), saltRounds());
    return hashFalso;
  }

  /** Sempre false; existe só para igualar o tempo de resposta. */
  export async function compararComHashFalso(senha: string): Promise<false> {
    await bcrypt.compare(senha, await prepararHashFalso());
    return false;
  }
  ```
  Em `server.ts`, antes de `await app.listen(...)`, acrescentar `await prepararHashFalso();`.
- [ ] **Step 4:** Rodar. Expected: PASS.

### Task 16: Uso no login e na prova de conta (R4.4; aceite F4 b)

**Files:**
- Modify: `BackEnd/src/modules/auth/auth.routes.ts` (login, ramos de falha), `BackEnd/src/modules/auth/account-proof.service.ts:64-66`
- Test: `BackEnd/src/modules/auth/__tests__/login-hash-falso.integration.test.ts` (novo)

- [ ] **Step 1: Teste de integração que falha.**
  - Setup: `app` e fixtures de `pedido-acesso.fixtures.ts`.
  - Usuários: um INATIVO com senha (`db.usuario.update` com `status: 'INATIVO'` e `senha: await hashPassword('Senha-de-teste-1')`), um ATIVO sem senha e um ATIVO com senha.
  - Antes dos casos: `await prepararHashFalso()` e `const compare = vi.spyOn(bcrypt, 'compare')`, com `compare.mockClear()` em cada caso.

  | Caso | Corpo do `POST /api/auth/login` | Esperado |
  |---|---|---|
  | inexistente | `email: 'ninguem-<runId>@example.test'` | 401 com `CREDENCIAIS_INVALIDAS_MSG`; `compare` 1 vez |
  | inativo | e-mail do INATIVO, senha certa | 401; `compare` 1 vez |
  | sem senha | e-mail do ATIVO sem senha | 401; `compare` 1 vez |
  | controle | e-mail do ATIVO com senha errada | 401; `compare` 1 vez |

  Os quatro corpos 401 são idênticos (`toEqual`). Se o `authThrottle` (Plan 2, Etapa 4) devolver 429 antes do 4º caso, usar e-mails distintos (um por caso, como acima) e conferir que o teste roda dentro dos tetos do `authLogin`.
- [ ] **Step 2:** No Docker, só este arquivo:
  ```bash
  docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/modules/auth/__tests__/login-hash-falso.integration.test.ts
  ```
  Expected: FAIL nos três primeiros casos (0 chamadas).
- [ ] **Step 3: Implementar no login.** Nos ramos `!usuario`, `usuario.status !== 'ATIVO'` e `!usuario.senha`, a primeira linha do ramo passa a ser `await compararComHashFalso(body.senha);`, antes de `logSecurityEvent` e de `authThrottle.registrarFalha`. As linhas do throttle (verificação antes do `findFirst`, falha e sucesso) **não mudam de lugar**. O ramo da senha errada continua com o `comparePassword` real.

  Em `account-proof.service.ts:64-66`, trocar o hash fixo `$2a$10$N9qo8…`:
  ```ts
  valid = user?.senha ? await comparePassword(input.senha, user.senha) : await compararComHashFalso(input.senha);
  ```
  A semântica fica igual: sem senha continua `false`.
- [ ] **Step 4:** `grep -rnE "\\\$2[aby]\\\$[0-9]{2}\\\$" BackEnd/src --include=*.ts | grep -v __tests__`. Expected: vazio. Rodar o teste do Step 2 de novo e `npm test`. Expected: PASS.
- [ ] **Commit sugerido (Tasks 15 e 16):** `Fix: Login com custo igual nos ramos sem senha`

### Task 17: Seed sem senha fixa (R4.5; aceite F4 c)

**Files:**
- Create: `BackEnd/src/scripts/db/seed-admin.ts`
- Modify: `BackEnd/prisma/seed.ts`, `BackEnd/package.json`, `docs/operations/local-development.md`
- Test: `BackEnd/src/scripts/db/__tests__/seed-admin.test.ts`

A regra da senha fica em `src/` para entrar no Vitest. O `seed.ts` a importa com `tsx`.

- [ ] **Step 1: Teste que falha:**
  ```ts
  import { describe, expect, it } from 'vitest';
  import { senhaDoAdminDoSeed } from '../seed-admin.js';
  describe('senha do admin do seed (R4.5)', () => {
    it('sem SEED_ADMIN_PASSWORD falha com mensagem clara', () => {
      expect(() => senhaDoAdminDoSeed({})).toThrow('Defina SEED_ADMIN_PASSWORD');
    });
    it('menos de 10 caracteres falha', () => {
      expect(() => senhaDoAdminDoSeed({ SEED_ADMIN_PASSWORD: 'curta123' })).toThrow('pelo menos 10 caracteres');
    });
    it('10 ou mais passa', () => {
      expect(senhaDoAdminDoSeed({ SEED_ADMIN_PASSWORD: 'senha-local-1' })).toBe('senha-local-1');
    });
  });
  ```
- [ ] **Step 2:** Rodar. Expected: FAIL.
- [ ] **Step 3: Implementar:**
  ```ts
  // BackEnd/src/scripts/db/seed-admin.ts
  /** Até o Plan 4 (política de senha de F7), o mínimo é 10 caracteres. O Plan 4 troca esta regra pelo schema único. */
  export const TAMANHO_MINIMO_SENHA_SEED = 10;
  export function senhaDoAdminDoSeed(ambiente: Record<string, string | undefined>): string {
    const senha = ambiente.SEED_ADMIN_PASSWORD ?? '';
    if (!senha) throw new Error('Defina SEED_ADMIN_PASSWORD (pelo menos 10 caracteres) para criar o admin local.');
    if (senha.length < TAMANHO_MINIMO_SENHA_SEED) throw new Error('SEED_ADMIN_PASSWORD precisa ter pelo menos 10 caracteres.');
    return senha;
  }
  ```
  `prisma/seed.ts`:
  - remover o comentário `(senha: admin123)`;
  - importar `senhaDoAdminDoSeed` de `../src/scripts/db/seed-admin.js`;
  - na primeira linha de `main()`: `const senha = senhaDoAdminDoSeed(process.env);`, e depois `bcrypt.hash(senha, 10)`.

  `package.json`:
  - `"seed": "node scripts/assert-local-database.mjs && tsx prisma/seed.ts"`;
  - no bloco `"prisma"`: `"seed": "node scripts/assert-local-database.mjs && tsx prisma/seed.ts"`. Assim o seed automático do `prisma migrate dev`/`reset` também recusa banco não local (ver Decisões).

  `docs/operations/local-development.md`: um parágrafo "Seed local" dizendo que é preciso `SEED_ADMIN_PASSWORD` no `.env` local, com pelo menos 10 caracteres, e que não existe senha padrão.
- [ ] **Step 4: Aceite (c) manual** em `BackEnd/`, sem tocar em nenhum banco:
  - `SEED_ADMIN_PASSWORD= npm run seed`. Expected: exit diferente de 0 com "Defina SEED_ADMIN_PASSWORD". O assert local passa primeiro, e o erro sai antes de qualquer consulta;
  - `DATABASE_URL=postgresql://u:p@db.exemplo.com:5432/x npm run seed`. Expected: exit diferente de 0 pelo `assert-local-database`, sem conectar.

  Anotar as duas saídas no relatório. `npm test`: PASS.
- [ ] **Commit sugerido:** `Fix: Seed exige senha do admin por variavel e so roda em banco local`

### Task 18: Verificação da Etapa 3

- [ ] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test && npm run build`. Expected: verde.
- [ ] **Step 2:** Integração em Docker. Expected: `comm -13` vazio.
- [ ] **Step 3: Relatório:** arquivos, testes novos, saídas do Step 4 da Task 17 e do `comm`.

**Checklist do Pedro (Etapa 3)**

Antes do deploy:
1. **O4, conferência só de leitura em produção.** Não imprime hash nem senha:
   ```bash
   NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npx tsx -e "
   import { PrismaClient } from '@prisma/client'; import bcrypt from 'bcryptjs';
   const p = new PrismaClient();
   const r = await p.\$transaction(async (tx) => {
     await tx.\$executeRawUnsafe('SET TRANSACTION READ ONLY');
     await tx.\$executeRawUnsafe(\"SET LOCAL statement_timeout = '5s'\");
     const seed = await tx.usuario.findUnique({ where: { email: 'admin@contapassos.com.br' }, select: { id: true, tipo: true, status: true, senha: true } });
     const privilegiados = await tx.usuario.findMany({ where: { tipo: { in: ['ADMIN', 'DEV'] } }, select: { email: true, tipo: true, status: true, criadoEm: true } });
     const acessos = await tx.adminAccess.findMany({ where: { status: 'ATIVO' }, select: { usuario: { select: { email: true } }, concedidoEm: true } });
     return { seed: seed && { tipo: seed.tipo, status: seed.status, senhaConhecida: !!seed.senha && await bcrypt.compare('admin123', seed.senha) }, privilegiados, acessos };
   });
   console.log(JSON.stringify(r, null, 2)); await p.\$disconnect();"
   ```
   - Se `senhaConhecida: true`: trocar a senha ou suspender a conta antes do deploy, e revogar as sessões dela.
   - Revisar a lista de ADMIN, DEV e AdminAccess ATIVO, e revogar quem não deve ter acesso.
2. Commit da etapa e publicação.

Depois do deploy:
3. Login com senha errada e login com e-mail inexistente: a mesma mensagem e tempos parecidos (a aba Network do DevTools basta).
4. `/dev/errors`: nenhum erro novo em `/api/auth/login`.

**Rollback:** redeploy anterior. O seed não roda em produção.

---

# ETAPA 4: Verificação local, retenção e decisões registradas (F6) (publicável sozinha)

**Pré-requisitos:** O9 (o Pedro revisa o texto da Task 20) antes do deploy. O10 depois de instalar o gitleaks (Task 21).

### Task 19: Retenção de 90 dias dos eventos de segurança (R6.5; aceite F6 c)

**Files:**
- Modify: `BackEnd/src/services/retencao-acesso.service.ts`, `BackEnd/src/workers/expiration.worker.ts:290-296`
- Test: `BackEnd/src/services/__tests__/retencao-acesso.service.test.ts`

Hoje o prazo é de 14 dias (`expiration.worker.ts:296`). A Spec amplia para 90 dias, e a Política de Privacidade passa a declarar esse prazo (Task 20).

- [ ] **Step 1: Teste que falha:**
  ```ts
  it('eventos de segurança: 89 dias ficam, 91 dias saem (R6.5)', async () => {
    const agora = Date.UTC(2027, 0, 31);
    let where: { timestamp: { lt: Date } } | undefined;
    const db = { securityEvent: { deleteMany: async (args: { where: { timestamp: { lt: Date } } }) => { where = args.where; return { count: 3 }; } } };
    expect(await limparEventosDeSeguranca(db, agora)).toBe(3);
    const dia = 86_400_000;
    const removido = (idadeDias: number) => new Date(agora - idadeDias * dia) < where!.timestamp.lt;
    expect(removido(89)).toBe(false);
    expect(removido(91)).toBe(true);
    expect(RETENCAO_EVENTOS_DE_SEGURANCA_DIAS).toBe(90);
  });
  ```
- [ ] **Step 2:** Rodar. Expected: FAIL.
- [ ] **Step 3: Implementar** em `retencao-acesso.service.ts`:
  ```ts
  /** Registros de segurança (tentativas, bloqueios, alertas, com IP e identificador): 90 dias, como na Política (seção 11). */
  export const RETENCAO_EVENTOS_DE_SEGURANCA_DIAS = 90;
  export async function limparEventosDeSeguranca(
    db: { securityEvent: { deleteMany(args: { where: { timestamp: { lt: Date } } }): Contagem } },
    agora = Date.now(),
  ): Promise<number> {
    const limite = new Date(agora - RETENCAO_EVENTOS_DE_SEGURANCA_DIAS * 86400_000);
    return (await db.securityEvent.deleteMany({ where: { timestamp: { lt: limite } } })).count;
  }
  ```
  No worker:
  - tirar `db.securityEvent.deleteMany(...)` do `Promise.all` e o `securityDel` da desestruturação;
  - depois de `limparRegistrosDeAcesso`: `const segurancaRemovidos = await limparEventosDeSeguranca(db, agora);`;
  - trocar `securityDel.count` por `segurancaRemovidos` no total e no log.
- [ ] **Step 4:** Rodar mais `npm test`. Expected: PASS.

### Task 20: Política de Privacidade (R6.6; aceite F6 d)

**Files:**
- Modify: `frontEnd/src/app/privacidade/page.tsx:27,212-213`
- Test: `frontEnd/src/app/privacidade/__tests__/page.test.tsx` (novo)

- [ ] **Step 1: Teste que falha.** Começa com `// @vitest-environment happy-dom` e usa a Testing Library, como os testes de componente existentes:
  - renderiza a página;
  - `screen.getByText(/Registros de segurança \(tentativas de acesso, bloqueios e alertas, com endereço IP e identificador informado\):/)`;
  - o item da lista contém `90 dias`;
  - o texto de "Última atualização" contém a data nova;
  - nenhum texto da seção 11 contém `\u2013` ou `\u2014`.
- [ ] **Step 2:** Rodar. Expected: FAIL.
- [ ] **Step 3: Implementar:**
  - depois da linha 212 ("Registros de acesso…"):
    ```tsx
    <li><strong>Registros de segurança (tentativas de acesso, bloqueios e alertas, com endereço IP e identificador informado):</strong> 90 dias</li>
    ```
  - linha 27: `Última atualização: <dia> de <mês> de <ano>`, com a data em que a etapa for implementada. O Pedro confirma a data em O9. Manter o restante da linha.
- [ ] **Step 4:** Frontend: `npx tsc --noEmit && npm test`. Expected: PASS.
- [ ] **Commit sugerido (Tasks 19 e 20):** `Fix: Eventos de seguranca mantidos por 90 dias, conforme a Politica de Privacidade`

### Task 21: `npm run security:check`, allowlist e gitleaks (R6.1 a R6.3; aceite F6 a)

**Files:**
- Create: `BackEnd/src/scripts/seguranca/security-check.ts`, `BackEnd/src/scripts/seguranca/audit-allowlist.json` (conteúdo `[]`), `.gitleaks.toml` (raiz), `docs/operations/verificacao-de-seguranca.md`
- Modify: `BackEnd/package.json` (`"security:check": "tsx src/scripts/seguranca/security-check.ts"`)
- Test: `BackEnd/src/scripts/seguranca/__tests__/security-check.test.ts`

**Formato real conferido em 14/12:** `npm audit --omit=dev --json` produz `{ auditReportVersion, vulnerabilities, metadata }`. Cada `vulnerabilities[pacote].via` mistura strings (propagação) e objetos de aviso `{ source, name, title, url, severity, range }`. O GHSA vem da `url`. Estado de hoje: BackEnd com 4 avisos moderados e 0 alto; frontEnd com 0. Logo, o check passa hoje.

- [ ] **Step 1: Testes que falham** (funções puras e um JSON de exemplo no próprio teste):
  - `avisosBloqueantes(auditJson)` devolve só os objetos `via` com severidade `high` ou `critical`, deduplicados por `id` (GHSA extraído da URL, ou `npm-<source>` se não houver) e `pacote`; `moderate` fica de fora;
  - `avaliar({ backend, frontend }, allowlist, hoje)`:
    - aviso alto fora da allowlist resulta em `falhou: true`;
    - com entrada `{ id, pacote, motivo, adicionadoEm: '2026-12-15', expiraEm: '2027-01-15' }` e `hoje = 2026-12-20`, resulta em `falhou: false`;
    - com `hoje = 2027-01-16`, resulta em `falhou: true`, com a mensagem "entrada expirada" (aceite a);
  - `validarAllowlist` recusa entrada sem `motivo` ou com data inválida (Zod);
  - `gitleaksDisponivel(spawn)` com ENOENT resulta em aviso, não em falha.
- [ ] **Step 2:** Rodar. Expected: FAIL.
- [ ] **Step 3: Implementar** `security-check.ts`:
  - **funções puras exportadas:** as do Step 1, mais `resumo(resultado): string` (linhas legíveis: o pacote, o id, a severidade e o motivo de bloquear ou permitir).
  - **`auditar(cwd)`:** `spawnSync('npm', ['audit', '--omit=dev', '--json'], { cwd, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 })`. O código de saída é ignorado, porque o npm sai com 1 quando há aviso. Faz o parse do `stdout`; JSON inválido ou campo `error` vira falha "npm audit indisponível em <pasta>".
  - **`gitleaks`:** se `gitleaks version` der ENOENT, imprime o aviso "gitleaks não instalado, varredura de segredos ignorada (ver docs/operations/verificacao-de-seguranca.md)". Senão roda `gitleaks dir <raiz> --config <raiz>/.gitleaks.toml --redact --no-banner --exit-code 1`; status 1 é falha e status 126 é "flag desconhecida, atualize o gitleaks".
  - **`main`**, só quando o arquivo é o executado: audita `BackEnd` e `frontEnd`, aplica a allowlist (`audit-allowlist.json`, validada), roda o gitleaks, imprime o resumo e faz `process.exitCode = falhou ? 1 : 0`.

  `.gitleaks.toml`, sintaxe de `[allowlist]`, aceita em toda a v8:
  ```toml
  [extend]
  useDefault = true

  [allowlist]
  description = "Arquivos fora do controle de versao (ja cobertos pelo .gitignore)"
  paths = [
    '''(^|[\\/])node_modules[\\/]''', '''(^|[\\/])\.next[\\/]''', '''(^|[\\/])dist[\\/]''', '''(^|[\\/])coverage[\\/]''',
    '''(^|[\\/])logs[\\/]''', '''(^|[\\/])\.email-campaigns[\\/]''', '''(^|[\\/])\.env(\.[^\\/]*)?$''',
  ]
  ```
  Antes de fechar a lista, conferir o `.gitignore` da raiz e o do BackEnd e incluir os demais diretórios ignorados que tenham dados locais.

  `docs/operations/verificacao-de-seguranca.md`, curto:
  - **instalação no Windows:** baixar `gitleaks_<versão>_windows_x64.zip` da página de releases do repositório `gitleaks/gitleaks`, extrair `gitleaks.exe` numa pasta do PATH e conferir com `gitleaks version`. Winget e scoop não foram verificados;
  - **O10, varredura do histórico inteiro, uma vez:** `gitleaks git C:/Users/pedro/Documents/GitHub/ContaPassos --redact --no-banner --log-opts="--all" --report-format json --report-path C:/Users/pedro/Documents/gitleaks-historico.json`. Relatório fora do repositório. Para cada achado, decidir se o segredo deve ser rotacionado (segredo no histórico continua exposto mesmo depois de removido);
  - **quando rodar `npm run security:check`:** antes de cada publicação e uma vez por semana;
  - **como acrescentar uma entrada na allowlist:** os 5 campos e o prazo máximo sugerido de 30 dias.
- [ ] **Step 4:** Testes: PASS. Depois, `npm run security:check` em `BackEnd/`. Expected: exit 0, o resumo com 0 bloqueantes e o aviso do gitleaks se ele não estiver instalado. Anotar a saída.
- [ ] **Commit sugerido:** `Add: Verificacao local de dependencias e segredos`

### Task 22: Suíte de autorização (R6.4; aceite F6 b)

**Files:**
- Create: `BackEnd/src/__tests__/autorizacao/autorizacao.integration.test.ts`
- Modify: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.fixtures.ts` (`criarUsuario` aceita `'DEV'`), `BackEnd/package.json`

**Script:** `"test:autorizacao": "vitest run --config vitest.integration.config.ts src/__tests__/autorizacao"`.

**Execução no Docker:**
```bash
docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test npm run test:autorizacao
```

A suíte também roda dentro da integração completa, porque o padrão `src/**/__tests__/**/*.integration.test.ts` já a inclui.

**Atores** (todos criados direto no banco pelas fixtures):
- A e B: ATLETA;
- ADMIN;
- DEV;
- AA: ATLETA com `AdminAccess` ATIVO;
- PDV: ATLETA com `ColaboradorPdv` e `ColaboradorPdvEvento` só no evento E1.

**Dados de B:** evento E1 criado pelo ADMIN, pedido RASCUNHO de B, inscrição de B no pedido e pagamento PENDENTE do pedido, com `criarPedido`, `criarInscricao` e `criarPagamentoDoPedido`. Evento E2 sem vínculo PDV.

**Ambiente:** no topo do arquivo, `vi.hoisted(() => { process.env.RATE_LIMIT_MODE = 'disabled'; })`. A suíte testa autorização, não rate limit, e faz centenas de chamadas do mesmo ator. `NODE_ENV=test` permite isso.

**Limpeza:** apagar `colaboradorPdvEvento`, `colaboradorPdv` e `adminAccess` dos usuários criados, e só então chamar `limparFixtures()`. `ColaboradorPdv` não tem `onDelete: Cascade` para o usuário.

**Regras gerais, geradas a partir das rotas registradas.** Usar `rotasColetadas()` de `http-rate-limit.service.ts` depois de `app.ready()`. Na URL, `:param` vira `idor-inexistente` e `*` vira `idor/x`. Os métodos mutantes levam `payload: {}`, e todas as chamadas usam `chamar()`, com `Origin` permitida.

| # | Rotas | Ator | Esperado |
|---|---|---|---|
| G1 | toda rota que começa com `/api/admin/` ou tem um segmento `admin` (`/\/admin(\/\|$)/`, por exemplo `/api/inscricoes/admin/relatorio` e `/api/meia-entrada/admin/arquivos/:arquivoId`) | A | 403 |
| G2 | toda rota `/api/dev/*` (inclui `/api/dev/admin-access` e `/api/dev/presskit-access`) | A, ADMIN, AA | 403 |

**Exceções:** ficam num mapa `EXCECOES: Record<string, string>` (`'GET /api/...': 'motivo'`), vazio de início. O teste falha listando todas as rotas que não deram 403 (e não só a primeira). Exceção só entra com motivo e é apontada no relatório ao Revisor.

**Casos por objeto (B é a vítima e A o autor).** "Negado" significa status em `[403, 404]`, corpo sem o CPF e sem o e-mail de B, e estado de B inalterado quando a operação muda dados (`estadoDoPedido` ou leitura direta antes e depois).

| # | Requisição de A | Esperado |
|---|---|---|
| O1 | `GET /api/pedidos/:pedidoB` | negado |
| O2 | `POST /api/pedidos/:pedidoB/cupom` com `{ codigo: 'QUALQUER' }` | negado, pedido inalterado |
| O3 | `DELETE /api/pedidos/:pedidoB/inscricoes/:inscricaoB` | negado, inscrição ativa |
| O4 | `POST /api/pedidos/:pedidoB/checkout` com corpo válido mínimo (o mesmo que `pedido-acesso.integration.test.ts` usa para "outro 403") | negado, sem pagamento novo |
| O5 | `GET /api/inscricoes/:inscricaoB` | negado |
| O6 | `PATCH /api/inscricoes/:inscricaoB/concluir` | negado, status inalterado |
| O7 | `GET /api/pagamentos/:pagamentoB`, `GET /api/pagamentos/:pagamentoB/status`, `POST /api/pagamentos/:pagamentoB/refresh-status`, `GET /api/pagamentos/inscricao/:inscricaoB` | negado nos quatro |
| O8 | `GET /api/meia-entrada/admin/arquivos/<id de ComprovacaoMeiaArquivo de B>`, criado pela fixture, ou `idor-inexistente` se o modelo exigir arquivo no R2 | 403, sem conteúdo |
| O9 | PDV: `POST /api/enriquecimento/cpf-conta-pdv` com `{ cpf: '52998224725', eventoId: E2 }` | 403. Controle: com E1, status diferente de 403 (200 ou 404 de CPF), o que prova que a recusa vem do vínculo |
| O10 | A, sem `PresskitAccess`: `POST /api/presskit/pastas` com `{ nome: 'x' }` e `GET /api/presskit/uploads/idor-inexistente` | 403 nos dois |
| O11 | `GET /api/auth/me` com o cookie de A | id devolvido igual a A (conferir o formato, `body.usuario?.id ?? body.id`) |
| O12 | `PUT /api/usuarios/me` com `{ nome: 'Nome Alterado Teste', id: B.id, usuarioId: B.id }` | o nome de B fica igual; só A muda |
| O13 | `GET /api/usuarios/:B` | 403 |
| O14 | `GET /api/usuarios/me` | sem dados de nenhum usuário. Hoje devolve 501 sem autenticação (`usuarios.routes.ts:131`); fixar esse comportamento |

- [ ] **Step 1:** Escrever a suíte como acima. Ajustar `criarUsuario` para `tipo: 'ATLETA' | 'ADMIN' | 'DEV'`.
- [ ] **Step 2:** Rodar no Docker. Expected: PASS. Se G1 ou G2 acharem uma rota sem 403, **parar e reportar ao Arquiteto** (é um achado de segurança, não um teste a ajustar), salvo exceção com motivo evidente.
- [ ] **Step 3: Verificação manual do aceite F6 (b):**
  - remover temporariamente a checagem de posse de `GET /api/inscricoes/:id` (`inscricoes.routes.ts:726` e seguintes, a comparação com `usuarioId`);
  - rodar a suíte. Expected: FAIL em O5;
  - restaurar e conferir que `git diff --stat` não mostra `inscricoes.routes.ts`;
  - registrar no relatório.
- [ ] **Commit sugerido:** `Add: Suite de autorizacao por recurso e papel`

### Task 23: ADRs (R6.7; aceite F6 e)

**Files:**
- Create: `docs/architecture/adr-018-csp-unsafe-inline-risco-aceito.md`, `docs/architecture/adr-019-rate-limit-em-camadas.md`
- Modify: `docs/architecture/adr-017-roles-de-runtime-e-rls-deny-by-default.md` (nova seção no fim)

Formato do ADR-016 (título, Data, Status, Escopo, Contexto, Decisão, Alternativas, Consequências), curto.

- [ ] **Step 1: ADR-018.**
  - Contexto: CSP em `frontEnd/vercel.json:28` com `script-src 'self' 'unsafe-inline' …`. Não há script inline próprio; os inline vêm do Next.
  - Decisão: manter, como risco aceito (D15).
  - Alternativas: nonce via `proxy.ts`, que força renderização dinâmica em todas as páginas e perde o cache estático; `Content-Security-Policy-Report-Only` com nonce em paralelo, que é só observação.
  - Mitigação: F3 fecha a principal fonte de HTML injetado (uploads com `sandbox` e `nosniff`).
  - Condição de revisão: surgir script inline próprio, conteúdo de terceiros renderizado como HTML (por exemplo `dangerouslySetInnerHTML` com dado de usuário), ou o Next oferecer nonce sem renderização dinâmica.
- [ ] **Step 2: ADR-019.** Contexto: o problema da chave única e o Redis distante. Decisão: D3 a D8 da Spec, resumidos:
  - avaliador próprio em `preValidation` com vários baldes num Lua;
  - dimensões de ator, IP, sujeito e recurso;
  - tabela de políticas por rota, validada no `onReady`;
  - IP real decidido uma vez;
  - Redis na mesma região, com fallback local por instância;
  - `authThrottle` sem denunciar contas.

  Alternativas: `@fastify/rate-limit` com chave composta, ou limite na borda (Cloudflare/Vercel). Consequências: tabela a manter a cada rota nova (o `onReady` falha sem política), overrides sem deploy, métricas no `/dev/performance`. Apontar os arquivos `services/rate-limit-policies.ts`, `services/http-rate-limit.service.ts` e `services/auth-throttle.service.ts`.
- [ ] **Step 3: Emenda ao ADR-017.** Seção `## Controle compensatório (dezembro de 2026)`:
  - a RLS não separa os dados por atleta;
  - a autorização por recurso fica na aplicação e é verificada pela suíte `BackEnd/src/__tests__/autorizacao/autorizacao.integration.test.ts`, com `npm run test:autorizacao` (no Docker de teste) antes de cada publicação que mexa em rotas ou middlewares;
  - rota nova sob `/admin` ou `/api/dev` entra automaticamente nas regras G1 e G2.
- [ ] **Commit sugerido:** `Add: ADRs do CSP e do rate limit e controle compensatorio do ADR-017`

### Task 24: Verificação da Etapa 4

- [ ] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test && npm run build && npm run security:check`. Expected: verde; o check com exit 0.
- [ ] **Step 2:** Integração em Docker, completa. Expected: `comm -13` vazio; total igual mais os testes novos (a suíte de autorização e o `login-hash-falso`, se ainda não contados).
- [ ] **Step 3:** Frontend: `npx tsc --noEmit && npm test && npm run build && npx eslint 2>&1 | tail -3`. Expected: sem erro novo.
- [ ] **Step 4: Relatório:**
  - arquivos;
  - testes;
  - saída do `security:check`;
  - registro da verificação manual da Task 22;
  - caminhos dos ADRs.

**Checklist do Pedro (Etapa 4)**

Antes do deploy:
1. **O9:** ler a linha nova e a data de "Última atualização" em `/privacidade` (`npm run dev` local, ou o diff de `page.tsx`) e aprovar o texto.
2. Instalar o gitleaks (`docs/operations/verificacao-de-seguranca.md`) e rodar **O10** uma vez. Para cada achado do relatório, decidir sobre a rotação.
3. Commit da etapa e publicação.

Depois do deploy:
4. `/privacidade` em produção mostra a linha de 90 dias.
5. No dia seguinte, log do Workers com `[Worker] Cleanup diário`. O número de `security` cai, porque só vão sair eventos com mais de 90 dias, e os que existem hoje têm no máximo 14 dias.
6. Agendar o `security:check` semanal (lembrete pessoal; sem CI, por decisão).

**Rollback:** redeploy anterior. A retenção maior não apaga nada a mais. Voltar para 14 dias só apagaria mais cedo.

---

## Self-review: cobertura da Spec

| Requisito | Task | Requisito | Task |
|---|---|---|---|
| R3.1 | 8 | R4.2 | Fechamento (pendência com data) |
| R3.2, R3.3 | 7, 8 | R4.4 | 15, 16 |
| R3.4 | 8 | R4.5 | 17 |
| R3.5, R3.6 | 9 | R4.6 | sem mudança (registrado na Spec) |
| R3.7 | 10 | R5.1 a R5.3 | 3 |
| R3.8 | 13 | R5.4 | 4 |
| R3.9 a R3.13 | 11 | R5.5 | 5 |
| R3.14 | 12 | R5.6 | 2, 5 |
| Aceites F3 (a) a (k) | 8 (a, b, c); 7 (d); 9 (e, f automatizado); checklist da Etapa 2, item 4 (f, g no R2); 10 (g); 11 (h, i, j); 12 (k) | R6.1 a R6.3 | 21 |
| Aceites F4 (b), (c) | 16, 17. Os aceites (a) e (d) são do Plan 2 | R6.4 | 22 |
| Aceites F5 (a) a (d) | 3, 4, 5, Fechamento | R6.5, R6.6, R6.7 | 19, 20, 23 |
| C1 (`APP_ENV`, `SEED_ADMIN_PASSWORD`) | 3, 17 | Aceites F6 (a) a (e) | 21, 22, 19, 20, 23 |
| C2 (erro interno) | 5 | C6 (mensagens) | 7, 10, 13 |
| O3, O4, O5, O9, O10 | checklists das Etapas 1, 3, 2 e 4 | Sem migration | confirmado: nenhuma task cria schema |

**Conferências feitas:**
- Nenhum requisito de F7 entrou.
- Cada risco tem teste:
  - conteúdo disfarçado: 7, 8, 10;
  - traversal e dupla decodificação: 11;
  - tamanho: 9, 10;
  - vazamento de mensagem: 5;
  - enumeração por tempo: 16;
  - IDOR: 22;
  - boot quebrado por env: checklist da Etapa 1 e Task 3;
  - retenção: 19.
- Os nomes seguem o vocabulário do repositório (português, `*.service.ts`, `__tests__`).
- Nenhuma dependência nova: `file-type`, `sharp`, `bcryptjs` e o SDK já existem.

## Fechamento

Ao concluir as quatro etapas, a sessão principal registra no fechamento deste Plan:
1. **Inventário de R5.6:** `docs/operations/reports/2026-12-inventario-erros-internos.md`, com a lista das conversões (aceite F5 d).
2. **ADRs:**
   - `docs/architecture/adr-018-csp-unsafe-inline-risco-aceito.md`;
   - `docs/architecture/adr-019-rate-limit-em-camadas.md`;
   - a seção "Controle compensatório" do `adr-017-…` (aceite F6 e).
3. **Prova manual do F3 (f) e (g) no R2:** os três resultados do item 4 do checklist da Etapa 2.
4. **Verificação manual da suíte de autorização** (Task 22, Step 3).
5. **Pendência R4.2, com data:** remover de vez as quatro rotas em 410 (`/api/auth/verificar-cpf`, `/api/auth/verificar-senha`, `/api/auth/login-cpf` e `/api/enriquecimento/cpf-conta`), mais `endpoints-removidos.ts` e o teste delas.
   - Data sugerida: **15/01/2027**, ou 4 semanas depois do deploy da Etapa 4 deste Plan, o que vier depois.
   - Antes de remover, conferir nos logs de produção que essas rotas não receberam chamadas legítimas no período.
6. **Resultados de O5 e O10:** objetos fora da allowlist e achados do gitleaks, cada um com a decisão tomada.

---

## Listas finais consolidadas (Partes 1 e 2)

### Pontos a confirmar com o Pedro

Nenhum em aberto. O texto e a data da Política de Privacidade (O9) continuam como pendência da Etapa 4.

### Decisões confirmadas pelo Pedro (14/12/2026)

1. **Regras de presença só no servidor HTTP.** `PROXY_CLIENT_IP_SECRET` e `RATE_LIMIT_REDIS_URL` são exigidas por `verificarServidorHttp()`, chamada só no `server.ts`. Workers, WhatsApp Worker e scripts não as exigem. As regras de modo (`RATE_LIMIT_MODE=disabled`, `PAYMENT_GATEWAY=mock`) continuam no `superRefine`, para todo processo. A Spec (D12, R2.15, R5.2, R5.3 e o aceite F5 a) foi emendada.
2. **Mensagem nova fora de C6** aprovada: "Não encontramos o vídeo enviado. Envie novamente." (confirm sem objeto no R2).
3. **`.rotate()` aprovado:** fotos com orientação EXIF passam a sair na orientação correta.

### Decisões tomadas que não estão explícitas na Spec

**Etapa 1**
- O inventário de R5.6 fica em `docs/operations/reports/2026-12-inventario-erros-internos.md`.
- `ErroDeNegocio` só é criada se alguma conversão não tiver classe no próprio módulo.
- Erro 5xx de domínio com mensagem útil é respondido pela própria rota. O handler não tem exceção: todo 5xx sai genérico.
- `cookieSecure()` fica em `config/cookie-secure.ts`, para ser testável com o `env` mockado.
- As regras de F5 ficam todas em `env.ts`: `afrouxamentosDeProducao()` (modo, todo processo, `superRefine`) e `exigenciasDoServidorHttp()` com `verificarServidorHttp()` (presença, só `server.ts`). Cada uma tem o seu aviso de homologação.

**Etapa 2**
- Limite de 40 MP, igual ao presskit, com checagem explícita de largura vezes altura além do `limitInputPixels`.
- `.rotate()` acrescentado.
- `quicktime` passa a gerar a extensão `.mov`.
- `m4v` aceito como MP4, como no presskit.
- `confirmSchema`:
  - aceita só `percurso`;
  - ganha `tamanhoBytes` opcional, que é o "declarado" de R3.7;
  - a chave passa por `validarChave` antes da posse, e a posse vem antes de qualquer apagamento.
- `r2PresignClient` com `requestChecksumCalculation: 'WHEN_REQUIRED'`. Evidência: protótipo no scratchpad e a compatibilidade S3 do R2. Hoje o vídeo pode já estar falhando; isso não foi verificado.
- `expiresIn` do vídeo fixo em 600 s.
- Erro de schema no presign e no confirm sai pelo handler global (400 `Dados invalidos`, R1.6).
- O frontend também recusa antes do envio por formato.
- O XHR com falha mostra "Não foi possível enviar o vídeo. Tente novamente.".
- O script de auditoria não importa `config/env.ts`, grava JSON obrigatoriamente fora do repositório e limita a concorrência a 8.
- O aceite (f) é comprovado manualmente no R2 (não há MinIO no compose), mais o teste automatizado de `content-length` entre os cabeçalhos assinados.

**Etapa 3**
- O hash falso é gerado sob demanda e memoizado, preparado no `server.ts`.
- O hash falso também é usado em `account-proof.service.ts`, no lugar do hash fixo.
- `prisma.seed` do `package.json` também passa pelo `assert-local-database`.
- A regra da senha do seed fica em `src/scripts/db/seed-admin.ts`.

**Etapa 4**
- `limparEventosDeSeguranca()` fica em `retencao-acesso.service.ts`.
- `security:check` em TypeScript via `tsx`, em `src/scripts/seguranca/`, em vez de `.mjs`.
- O gitleaks roda em `dir` com `.gitleaks.toml` na raiz, ignorando os diretórios fora do Git.
- A suíte IDOR:
  - gera as regras G1 e G2 a partir das rotas registradas, cobrindo todo segmento `/admin/`, e não só `/api/admin/*`;
  - desliga o rate limit só dentro dela;
  - fixa o 501 de `GET /api/usuarios/me`.
- ADRs com os números 018 (CSP) e 019 (rate limit).
- Data sugerida para o R4.2: 15/01/2027.

### Pendências que dependem do Pedro

**Etapa 1, antes do deploy**
- O3: `APP_ENV=homolog` em `api-homologacao`.
- `RATE_LIMIT_REDIS_URL` e `PROXY_CLIENT_IP_SECRET` presentes no Backend (bloqueante). Nos Workers e no WhatsApp Worker, só conferir que `RATE_LIMIT_MODE` não é `disabled` e `PAYMENT_GATEWAY` não é `mock`.
- As mesmas duas variáveis no `.env.main` (recomendado, não bloqueante).

**Etapa 2, depois do deploy**
- Conferir os cabeçalhos e o 403.
- Prova manual do (f) e do (g) no R2.
- Envio de vídeo real.
- O5: rodar o script de auditoria, decidir sobre os objetos fora da allowlist e, se houver algum, limpar o cache da Vercel.

**Etapa 3, antes do deploy**
- O4: conferência por hash do admin do seed e revisão das contas ADMIN, DEV e AdminAccess, só de leitura.

**Etapa 4**
- O9 (texto e data da Política).
- Instalar o gitleaks e rodar o O10 (histórico), decidindo sobre rotações.
- Lembrete semanal do `security:check`.

**Fechamento**
- Remoção das rotas 410 (R4.2) a partir de 15/01/2027.

**Commits:** todos, quando o Pedro pedir.

### Fora do escopo / Recomendações separadas

- `database/init.sql:514` ainda cria um admin padrão. O `docker-compose.yml:64` usa `PGADMIN_DEFAULT_PASSWORD: admin123`. Ambos são só locais e merecem um ajuste à parte.
- `GET /api/usuarios/me` é uma rota morta (501). A remoção é separada.
- A validação de vídeo do presskit e a do uploads agora têm lógica parecida, em dois pontos. Unificar só numa terceira ocorrência.
- A entrega de vídeo sem suporte a `Range` (sem seek eficiente) é um comportamento existente e não foi tratada.
