# Conta Passos - Endurecimento de Segurança - Plan 2 - Rate limit

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corrigir a origem do IP e substituir o `@fastify/rate-limit` por um avaliador multi-balde (ator, IP, sujeito e recurso) e um controle de falhas de senha que não denuncia contas nem permite bloquear a vítima (frente F2). Também desligar com 410 os oráculos sem consumidor (R4.1) e limpar o `useCpfLookup` (R4.3).

**Architecture:**
- **IP:** o IP do cliente é decidido uma vez, no primeiro `onRequest`: Vercel com segredo, senão `X-Real-Ip` da borda, senão hops. Ele é regravado no XFF, para que todo consumidor de `request.ip` veja o mesmo valor.
- **Política:** escolhida por `METHOD + routeOptions.url` numa tabela central, com famílias por prefixo e validação no `onReady`.
- **Avaliação:** em `preValidation`, os baldes da requisição são incrementados num único Lua, num Redis na mesma região do Backend, com fallback local por instância (D8). O `authThrottle` usa o mesmo store, com reserva atômica.
- **Rollout:** dimensões de IP começam em `observe` e mudam por override, sem deploy.

**Tech Stack:** Fastify 5.12 / TypeScript / ioredis 5.10 / Zod 4 / Vitest 4 (Railway); Next.js 16.5 / React 19 / Tailwind 4 (Vercel).

**Spec:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Conta Passos - Endurecimento de Segurança - Spec.md` (F2 inteiro, R4.1, R4.3, D3 a D8, D11, D21, D23 a D26, C1 a C7, emendas E1 a E7 de 14/12/2026).

**Repositório:** `C:\Users\pedro\Documents\GitHub\ContaPassos` (branch `main`, base `6d975e0`).

---

## Regras de execução

- **Sem commits nem staging** pelos agentes. Ao fim de cada etapa aprovada pelo Revisor, o Pedro faz o commit dela, e cada etapa é publicada e revertida sozinha.
- **Ciclo por etapa:** Implementador executa as tasks; Revisor faz conformidade e qualidade numa passagem; correções voltam ao Implementador; a etapa só avança com aprovação. Achado de planejamento vai ao Arquiteto.
- **Trabalhar na `main` local, sem worktree.**
- **Nenhuma migration** neste Plan. Nada de `prisma db push`. `BackEnd/.env.main` é só leitura e nenhum agente roda script contra produção.
- **Ordem:** Etapa 1 → Etapa 2 (independente; pode sair junto com a 1) → O11 (Pedro) → Etapa 3 → Etapa 4 → O8. A Etapa 3 só começa com a Etapa 1 publicada, a telemetria conferida e o aceite de O11 cumprido.
- Textos de interface sem travessão (usar vírgula). Tailwind só com classes estáticas.

## Baseline registrada em 14/12/2026

| Item | Backend | Frontend |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | exit 0 |
| Testes unitários | 683 passando (`npm test`) | registrar na Task 1 |
| Lint | não há script | 31 erros e 120 avisos (`npx eslint`) |
| Integração em Docker | 262 linhas `FAIL` de base, conforme a seção "Baseline da integração em Docker" do Plan 1, com a lista `BackEnd/logs/integracao/baseline-fails.txt` e o mesmo procedimento e critério (nenhum FAIL novo; total igual mais os testes acrescentados) | |

## Mapa de arquivos

| Arquivo | Etapa | Responsabilidade da mudança |
|---|---|---|
| `BackEnd/src/services/client-ip.service.ts` | 1 | decide origem e fonte do IP e regrava o XFF; monitor de origem |
| `BackEnd/src/app.ts` | 1, 3 | liga a resolução de origem (1); troca o `@fastify/rate-limit` pelo avaliador e pela validação (3) |
| `BackEnd/src/middlewares/ip-ban.middleware.ts` | 1 | ban por snapshot em memória |
| `BackEnd/src/modules/dev/dev.routes.ts` | 1 | recarrega o snapshot ao banir ou revogar |
| `BackEnd/src/config/rate-limit-redis.ts` | 1 | prazo de handshake separado; `family: 0` |
| `BackEnd/src/services/rate-limit-metrics.service.ts` | 1, 3, 4 | latência, motivos, conexão e origens (1); dimensões e observe (3); throttle (4) |
| `BackEnd/src/lib/resilient-rate-limit-store.ts` | 1, 3, 4 | motivos de fallback (1); operações multi-chave (3); reserva (4) |
| `frontEnd/src/lib/server-api.ts` e consumidores; `frontEnd/src/proxy.ts` | 1 | cabeçalhos internos e de cliente (R2.14) |
| `frontEnd/src/app/dev/performance/page.tsx` | 1, 3 | exibir telemetria do Redis e origens (1); dimensões (3) |
| `BackEnd/src/modules/auth/endpoints-removidos.ts` (novo), `auth.routes.ts`, `enriquecimento.routes.ts` | 2 | 410 de R4.1 |
| `frontEnd/src/hooks/useCpfLookup.ts` | 2 | só os modos `account-admin` e `account-pdv` |
| `BackEnd/src/services/rate-limit-policies.ts` (novo), `http-rate-limit.service.ts`, `config/env.ts`, rotas com `config.rateLimit`, `package.json` | 3 | tabela, avaliador, validação, overrides, remoção do plugin e das envs |
| `BackEnd/scripts/rate-limit-metricas.mjs` (novo) | 3 | relatório só de leitura para o O8 |
| `BackEnd/src/services/auth-throttle.service.ts` (novo), `auth.routes.ts`, `identity.routes.ts`, `account-proof.service.ts`, `password-reset.service.ts` | 4 | controle de falhas de senha |
| `frontEnd/src/app/login/page.tsx`, `frontEnd/src/app/login/login-erros.ts` (novo) | 4 | 429 e bloqueio no login |

---

# ETAPA 1: IP real, ban em snapshot, cabeçalhos internos e telemetria do Redis (publicável sozinha)

Pré-requisito do Pedro: o item 1 do checklist desta etapa (bans ativos), **antes do deploy**.

### Task 1: Registrar a baseline

**Files:** nenhuma alteração.

- [ ] **Step 1:** Em `BackEnd/`: `npx tsc --noEmit -p tsconfig.json && npm test`. Expected: exit 0; 683 testes passando.
- [ ] **Step 2:** Em `frontEnd/`: `npx tsc --noEmit && npm test && npx eslint 2>&1 | tail -3`. Expected: tsc exit 0; registrar o total de testes; lint com 31 erros e 120 avisos.
- [ ] **Step 3:** Integração em Docker pelo procedimento do Plan 1. Expected: `comm -13` vazio contra `baseline-fails.txt`.

### Task 2: Origem e fonte do IP

**Files:**
- Modify: `BackEnd/src/services/client-ip.service.ts` (substitui `aplicarIpDoClienteViaProxy`)
- Modify: `BackEnd/src/services/rate-limit-metrics.service.ts` (contagem por origem)
- Modify: `BackEnd/src/app.ts:14-15` (imports) e `:86-96` (primeiro hook)
- Modify: `BackEnd/src/services/__tests__/client-ip.service.test.ts` (substituir o primeiro `describe`; manter o de `confiancaDeProxy`)

- [ ] **Step 1: Escrever os testes**

Em `client-ip.service.test.ts`, trocar o import e o primeiro `describe` (linhas 1 a 36) por:
```ts
import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import { confiancaDeProxy, criarMonitorDeOrigem, resolverOrigemDoCliente, type ResolucaoOrigem } from '../client-ip.service.js';

const SECRET = 'proxy-secret-with-at-least-32-characters!!';
const CPX = ['x-cp-proxy-secret', 'x-cp-client-ip', 'x-cp-internal-call'];

// null = "sem segredo configurado"; undefined cairia no valor padrão e o caso nunca seria exercitado.
async function visto(headers: Record<string, string>, secret: string | null = SECRET) {
  const app = Fastify({ trustProxy: confiancaDeProxy(1) });
  let resolucao: ResolucaoOrigem | undefined;
  app.addHook('onRequest', async (request) => { resolucao = resolverOrigemDoCliente(request.raw, secret ?? undefined); });
  app.get('/', async (request) => ({ ip: request.ip, vazou: CPX.filter((h) => h in request.headers) }));
  const res = await app.inject({ method: 'GET', url: '/', remoteAddress: '100.64.0.1', headers });
  await app.close();
  return { ...(res.json() as { ip: string; vazou: string[] }), r: resolucao! };
}

describe('resolverOrigemDoCliente (Spec D6, R2.12)', () => {
  it('proxy da Vercel com segredo usa o IP do cliente e ignora o X-Real-Ip da borda', async () => {
    const v = await visto({ 'x-forwarded-for': '34.1.1.1, 46.151.194.10', 'x-real-ip': '34.1.1.1', 'x-cp-client-ip': '177.10.20.30', 'x-cp-proxy-secret': SECRET });
    expect(v).toMatchObject({ ip: '177.10.20.30', vazou: [], r: { origem: 'proxy', fonte: 'proxy-vercel' } });
  });
  it('direto usa o X-Real-Ip da borda, não o nó da CDN', async () => {
    const v = await visto({ 'x-forwarded-for': '187.52.93.143, 46.151.194.10', 'x-real-ip': '187.52.93.143' });
    expect(v).toMatchObject({ ip: '187.52.93.143', r: { origem: 'direct', fonte: 'x-real-ip', xRealIpDivergeDoXff: false } });
  });
  it('IP de cliente forjado sem o segredo certo cai no X-Real-Ip', async () => {
    const v = await visto({ 'x-real-ip': '200.1.1.1', 'x-cp-client-ip': '1.2.3.4', 'x-cp-proxy-secret': 'errado' });
    expect(v).toMatchObject({ ip: '200.1.1.1', vazou: [], r: { origem: 'direct' } });
  });
  it('chamada interna com segredo é internal e não vaza cabeçalhos', async () => {
    const v = await visto({ 'x-real-ip': '34.1.1.1', 'x-cp-internal-call': '1', 'x-cp-proxy-secret': SECRET });
    expect(v).toMatchObject({ ip: '34.1.1.1', vazou: [], r: { origem: 'internal', fonte: 'x-real-ip' } });
  });
  it('marca interna sem segredo, com segredo errado ou sem segredo configurado é direct', async () => {
    expect((await visto({ 'x-real-ip': '9.9.9.9', 'x-cp-internal-call': '1' })).r.origem).toBe('direct');
    expect((await visto({ 'x-real-ip': '9.9.9.9', 'x-cp-internal-call': '1', 'x-cp-proxy-secret': 'errado' })).r.origem).toBe('direct');
    expect((await visto({ 'x-real-ip': '9.9.9.9', 'x-cp-internal-call': '1', 'x-cp-proxy-secret': SECRET }, null)).r.origem).toBe('direct');
  });
  it('IP de cliente inválido com segredo válido não vira proxy', async () => {
    const v = await visto({ 'x-forwarded-for': '46.151.1.1', 'x-cp-client-ip': '1.2.3.4, 9.9.9.9', 'x-cp-proxy-secret': SECRET });
    expect(v).toMatchObject({ ip: '46.151.1.1', r: { origem: 'direct', fonte: 'hops' } });
  });
  it('sem X-Real-Ip (dev local, testes) usa hops', async () => {
    expect(await visto({ 'x-forwarded-for': '46.151.1.1' })).toMatchObject({ ip: '46.151.1.1', r: { fonte: 'hops' } });
    expect(await visto({ 'x-forwarded-for': '46.151.1.1', 'x-real-ip': 'lixo' })).toMatchObject({ ip: '46.151.1.1', r: { fonte: 'hops' } });
  });
  it('aceita IPv6 e sinaliza divergência entre X-Real-Ip e a primeira entrada do XFF', async () => {
    expect((await visto({ 'x-real-ip': '2804:14c::1' })).ip).toBe('2804:14c::1');
    const v = await visto({ 'x-forwarded-for': '1.1.1.1, 46.151.1.1', 'x-real-ip': '2.2.2.2' });
    expect(v).toMatchObject({ ip: '2.2.2.2', r: { xRealIpDivergeDoXff: true } });
  });
});

describe('criarMonitorDeOrigem', () => {
  it('conta origem e fonte e avisa divergência no máximo uma vez por intervalo', () => {
    let t = 0;
    const log = { warn: vi.fn() };
    const registrar = vi.fn();
    const m = criarMonitorDeOrigem({ agora: () => t, intervaloAvisoMs: 1000, log, registrar });
    const diverge: ResolucaoOrigem = { origem: 'direct', fonte: 'x-real-ip', xRealIpDivergeDoXff: true };
    m({ origem: 'proxy', fonte: 'proxy-vercel', xRealIpDivergeDoXff: false });
    expect(registrar).toHaveBeenCalledWith('proxy', 'proxy-vercel');
    m(diverge); m(diverge);
    expect(log.warn).toHaveBeenCalledTimes(1);
    t += 1000; m(diverge);
    expect(log.warn).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2:** `npx vitest run src/services/__tests__/client-ip.service.test.ts`. Expected: FAIL (exports inexistentes).

- [ ] **Step 3: Implementar em `client-ip.service.ts`**

Substituir o comentário e a função `aplicarIpDoClienteViaProxy` (linhas 12 a 34) por:
```ts
export const INTERNAL_CALL_HEADER = 'x-cp-internal-call';

export type OrigemCliente = 'proxy' | 'internal' | 'direct';
export type FonteIp = 'proxy-vercel' | 'x-real-ip' | 'hops';
export interface ResolucaoOrigem { origem: OrigemCliente; fonte: FonteIp; xRealIpDivergeDoXff: boolean }

declare module 'fastify' {
  interface FastifyRequest { origemCliente?: OrigemCliente }
}

function primeiro(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

/**
 * Decide uma vez, no primeiro onRequest, de onde vem o IP do cliente (Spec D6, R2.12), e o regrava
 * no x-forwarded-for: o request.ip do Fastify é recalculado dos cabeçalhos a cada leitura, então
 * sessões, antifraude, ban e rate limit passam a ver o mesmo valor.
 * - proxy: o /api da Vercel repassa o IP do navegador com o segredo compartilhado.
 * - internal: o servidor Next chama com o segredo e x-cp-internal-call: 1 (sem usuário por trás).
 * - direct: o resto. A borda da Railway sobrescreve X-Real-Ip com o IP do cliente; o XFF traz
 *   "<cliente>, <nó CDN>" e o número de saltos não é fixo, por isso hops só vale sem X-Real-Ip.
 * Os três cabeçalhos x-cp-* são sempre removidos: um chamador direto nunca os injeta adiante.
 */
export function resolverOrigemDoCliente(raw: { headers: IncomingHttpHeaders }, secret: string | undefined): ResolucaoOrigem {
  const headers = raw.headers;
  const segredoInformado = headers[PROXY_SECRET_HEADER];
  const ipInformado = headers[CLIENT_IP_HEADER];
  const marcaInterna = headers[INTERNAL_CALL_HEADER];
  delete headers[PROXY_SECRET_HEADER];
  delete headers[CLIENT_IP_HEADER];
  delete headers[INTERNAL_CALL_HEADER];

  const segredoValido = !!secret && typeof segredoInformado === 'string'
    && timingSafeEqual(digest(segredoInformado), digest(secret));
  const ipCliente = typeof ipInformado === 'string' ? ipInformado.trim() : '';
  if (segredoValido && isIP(ipCliente)) {
    headers['x-forwarded-for'] = ipCliente;
    return { origem: 'proxy', fonte: 'proxy-vercel', xRealIpDivergeDoXff: false };
  }

  const origem: OrigemCliente = segredoValido && marcaInterna === '1' ? 'internal' : 'direct';
  const xRealIp = primeiro(headers['x-real-ip'])?.trim() ?? '';
  if (!isIP(xRealIp)) return { origem, fonte: 'hops', xRealIpDivergeDoXff: false };

  const primeiroXff = primeiro(headers['x-forwarded-for'])?.split(',')[0]?.trim();
  headers['x-forwarded-for'] = xRealIp;
  return { origem, fonte: 'x-real-ip', xRealIpDivergeDoXff: !!primeiroXff && primeiroXff !== xRealIp };
}

/** Telemetria da origem (R2.24) e aviso de divergência entre X-Real-Ip e XFF, limitado por intervalo. */
export function criarMonitorDeOrigem(opcoes: {
  agora?: () => number;
  intervaloAvisoMs?: number;
  log?: Pick<Console, 'warn'>;
  registrar?: (origem: OrigemCliente, fonte: FonteIp) => void;
} = {}) {
  const agora = opcoes.agora ?? Date.now;
  const intervalo = opcoes.intervaloAvisoMs ?? 10 * 60_000;
  const log = opcoes.log ?? console;
  const registrar = opcoes.registrar ?? (() => {});
  let ultimoAviso: number | undefined;
  return (r: ResolucaoOrigem): void => {
    registrar(r.origem, r.fonte);
    if (!r.xRealIpDivergeDoXff) return;
    const t = agora();
    if (ultimoAviso !== undefined && t - ultimoAviso < intervalo) return;
    ultimoAviso = t;
    log.warn('[client-ip] X-Real-Ip diverge da primeira entrada do X-Forwarded-For; conferir a borda da Railway');
  };
}
```
O import de `IncomingHttpHeaders`, `digest`, `CLIENT_IP_HEADER` e `PROXY_SECRET_HEADER` já existem no arquivo.

Em `rate-limit-metrics.service.ts`, acrescentar:
```ts
const origens = new Map<string, number>();

/** Contagem por origem e fonte do IP (Spec R2.24); por instância. */
export function registrarOrigemDoCliente(origem: string, fonte: string): void {
  const chave = `${origem}:${fonte}`;
  origens.set(chave, (origens.get(chave) ?? 0) + 1);
}
```
No `return` de `getRateLimitMetricsSnapshot()`, acrescentar `origens: Object.fromEntries(origens),`.

Em `app.ts`:
- trocar o import de `client-ip.service.js` por `import { confiancaDeProxy, criarMonitorDeOrigem, criarMonitorDePeer, resolverOrigemDoCliente } from './services/client-ip.service.js';`;
- acrescentar `registrarOrigemDoCliente` ao import de `rate-limit-metrics.service.js`;
- substituir o bloco do primeiro hook por:
```ts
// Primeiro hook: decide a origem e o IP real do cliente antes de ban, rate limit, logs e antifraude lerem request.ip.
const monitorDePeer = criarMonitorDePeer();
const monitorDeOrigem = criarMonitorDeOrigem({ registrar: registrarOrigemDoCliente });
app.addHook('onRequest', async (request) => {
  const resolucao = resolverOrigemDoCliente(request.raw, env.PROXY_CLIENT_IP_SECRET);
  request.origemCliente = resolucao.origem;
  monitorDeOrigem(resolucao);
  monitorDePeer({
    remoteAddress: request.raw.socket?.remoteAddress,
    viaProxyVercel: resolucao.origem === 'proxy',
    temXff: typeof request.raw.headers['x-forwarded-for'] === 'string',
  });
});
```

- [ ] **Step 4:** `npx vitest run src/services/__tests__/client-ip.service.test.ts src/services/__tests__/proxy-peer.test.ts && npx tsc --noEmit -p tsconfig.json && grep -rn "aplicarIpDoClienteViaProxy" src`. Expected: PASS; tsc 0; grep vazio.

### Task 3: Ban de IP por snapshot (D26)

**Files:**
- Modify (reescrever): `BackEnd/src/middlewares/ip-ban.middleware.ts`
- Modify: `BackEnd/src/modules/dev/dev.routes.ts:940-942` e `:956-958` (recarga forçada depois de banir e de revogar)
- Create: `BackEnd/src/middlewares/__tests__/ip-ban.middleware.test.ts`

- [ ] **Step 1: Escrever o teste**
```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock('../../config/database.js', () => ({ dbPrimary: () => ({ ipBan: { findMany: mocks.findMany } }) }));

async function modulo() {
  vi.resetModules();
  return import('../ip-ban.middleware.js');
}
function reply() {
  const r = { status: vi.fn(), send: vi.fn() };
  r.status.mockReturnValue(r);
  return r;
}

beforeEach(() => { mocks.findMany.mockReset(); });

describe('ban de IP por snapshot (Spec D26)', () => {
  it('bloqueia banido sem expiração e libera os demais, com uma query para várias requisições', async () => {
    mocks.findMany.mockResolvedValue([{ ip: '1.2.3.4', expiresAt: null }]);
    const { ipBanMiddleware } = await modulo();
    const banido = reply();
    await ipBanMiddleware({ ip: '1.2.3.4' } as never, banido as never);
    expect(banido.status).toHaveBeenCalledWith(403);
    for (let i = 0; i < 20; i++) {
      const livre = reply();
      await ipBanMiddleware({ ip: `9.9.9.${i}` } as never, livre as never);
      expect(livre.status).not.toHaveBeenCalled();
    }
    expect(mocks.findMany).toHaveBeenCalledTimes(1);
  });

  it('respeita a expiração no momento da checagem', async () => {
    mocks.findMany.mockResolvedValue([{ ip: '1.2.3.4', expiresAt: new Date(10_000) }]);
    const { recarregarBans, ipEstaBanido } = await modulo();
    await recarregarBans();
    expect(ipEstaBanido('1.2.3.4', 9_999)).toBe(true);
    expect(ipEstaBanido('1.2.3.4', 10_000)).toBe(false);
  });

  it('recarga substitui a lista e falha do banco mantém a anterior', async () => {
    mocks.findMany.mockResolvedValueOnce([{ ip: '1.2.3.4', expiresAt: null }]);
    const { recarregarBans, ipEstaBanido } = await modulo();
    await recarregarBans();
    mocks.findMany.mockRejectedValueOnce(new Error('db fora'));
    await recarregarBans();
    expect(ipEstaBanido('1.2.3.4')).toBe(true);
    mocks.findMany.mockResolvedValueOnce([]);
    await recarregarBans();
    expect(ipEstaBanido('1.2.3.4')).toBe(false);
  });

  it('recarga forçada espera a consulta em voo, consulta de novo e só resolve com o ban novo (R2.12a)', async () => {
    let liberarPeriodica!: (lista: unknown[]) => void;
    mocks.findMany
      .mockReturnValueOnce(new Promise((resolve) => { liberarPeriodica = resolve; })) // leu antes do upsert
      .mockResolvedValueOnce([{ ip: '5.6.7.8', expiresAt: null }]); // já vê o ban
    const { recarregarBans, ipEstaBanido } = await modulo();
    const periodica = recarregarBans();
    const forcada = recarregarBans({ forcar: true });
    expect(recarregarBans()).toBe(forcada); // quem chega depois compartilha a recarga forçada
    liberarPeriodica([]);
    await periodica;
    await forcada;
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
    expect(ipEstaBanido('5.6.7.8')).toBe(true);
  });
});
```

- [ ] **Step 2:** `npx vitest run src/middlewares/__tests__/ip-ban.middleware.test.ts`. Expected: FAIL.

- [ ] **Step 3: Reescrever `ip-ban.middleware.ts`**
```ts
import type { FastifyReply, FastifyRequest } from 'fastify';
import { dbPrimary } from '../config/database.js';

const RECARGA_MS = 30_000;
const LIMITE_BANS = 50_000;

// ip → expiração em ms (null = sem expiração). Snapshot por instância (Spec D26): sem I/O por requisição.
let banidos: ReadonlyMap<string, number | null> = new Map();
let carregadoEm = 0;
let recarga: Promise<void> | null = null;

// Lê do primary: uma query a cada 30 s por réplica, e o ban recém-gravado no /dev nunca se perde por atraso da réplica de leitura.
function consultar(): Promise<void> {
  return dbPrimary().ipBan.findMany({
    where: { ativo: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    select: { ip: true, expiresAt: true },
    take: LIMITE_BANS,
  })
    .then((lista) => { banidos = new Map(lista.map((b) => [b.ip, b.expiresAt?.getTime() ?? null])); })
    .catch(() => {})
    .finally(() => { carregadoEm = Date.now(); });
}

/**
 * Recarrega os bans ativos. Falha do banco mantém o snapshot anterior. Sem `forcar`, chamadas
 * concorrentes compartilham a recarga em andamento. Com `forcar` (o /dev depois de banir ou revogar,
 * R2.12a), espera a recarga em voo, que pode ter lido antes da escrita, e faz outra consulta.
 * As recargas ficam em série: uma leitura antiga nunca sobrescreve uma mais nova.
 */
export function recarregarBans(opcoes: { forcar?: boolean } = {}): Promise<void> {
  if (recarga && !opcoes.forcar) return recarga;
  const atual: Promise<void> = (recarga ?? Promise.resolve())
    .then(consultar)
    .finally(() => { if (recarga === atual) recarga = null; });
  recarga = atual;
  return atual;
}

export function ipEstaBanido(ip: string, agora = Date.now()): boolean {
  const expira = banidos.get(ip);
  if (expira === undefined) return false;
  return expira === null || expira > agora;
}

export async function ipBanMiddleware(request: FastifyRequest, reply: FastifyReply) {
  if (carregadoEm === 0) await recarregarBans();
  else if (Date.now() - carregadoEm > RECARGA_MS) void recarregarBans();
  if (request.ip && ipEstaBanido(request.ip)) {
    return reply.status(403).send({ error: 'Acesso bloqueado.', statusCode: 403 });
  }
}
```

Em `dev.routes.ts`, nas rotas `POST /ip-bans` e `DELETE /ip-bans/:ip`, trocar o bloco "Invalidar cache Redis" (import dinâmico de `redis.js` mais `del`) por `await recarregarBans({ forcar: true });`. Assim, a resposta do `/dev` só volta depois que esta réplica já aplica o ban ou a revogação; a outra réplica aplica em até 30 s (R2.12a). Acrescentar `import { recarregarBans } from '../../middlewares/ip-ban.middleware.js';` no topo.

- [ ] **Step 4:** `npx vitest run src/middlewares/__tests__/ip-ban.middleware.test.ts && npx tsc --noEmit -p tsconfig.json && grep -rn "ip_ban:" src`. Expected: PASS; tsc 0; grep vazio.

### Task 4: Cliente Redis do rate limit e telemetria (D24, R2.24)

**Files:**
- Modify: `BackEnd/src/config/rate-limit-redis.ts`
- Modify: `BackEnd/src/services/rate-limit-metrics.service.ts`
- Modify: `BackEnd/src/lib/resilient-rate-limit-store.ts`
- Create: `BackEnd/src/services/__tests__/rate-limit-metrics.service.test.ts`

- [ ] **Step 1: Escrever o teste das peças puras**
```ts
import { describe, expect, it, vi } from 'vitest';
import { criarJanelaDeLatencia, criarRegistroDeErrosRedis } from '../rate-limit-metrics.service.js';

describe('janela de latência', () => {
  it('resume p50, p95 e máximo e descarta as amostras mais antigas', () => {
    const j = criarJanelaDeLatencia(4);
    expect(j.resumo()).toEqual({ amostras: 0, p50: null, p95: null, max: null });
    for (const ms of [500, 1, 2, 3, 4]) j.registrar(ms);
    expect(j.resumo()).toEqual({ amostras: 4, p50: 2, p95: 4, max: 4 });
  });
});

describe('registro de erros do Redis', () => {
  it('loga o primeiro erro do minuto na hora e resume o resto ao fechar o minuto', () => {
    const log = { error: vi.fn() };
    const r = criarRegistroDeErrosRedis({ log, limiteMensagens: 2 });
    r.registrar('Command timed out');
    r.registrar('Command timed out');
    r.registrar('outro');
    r.registrar('terceiro tipo');
    expect(log.error).toHaveBeenCalledTimes(1);
    r.fecharMinuto();
    expect(log.error).toHaveBeenCalledTimes(2);
    expect(log.error.mock.calls[1][0]).toContain('4 erros no último minuto');
    expect(r.snapshot()).toEqual({ 'Command timed out': 2, outro: 1 });
    r.fecharMinuto();
    expect(log.error).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2:** `npx vitest run src/services/__tests__/rate-limit-metrics.service.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar**

`config/rate-limit-redis.ts`: remover o listener `on('error')` (o registro passa para as métricas) e trocar as opções do cliente:
```ts
/**
 * Prazo do handshake (AUTH) e de comandos órfãos. O orçamento por requisição é
 * RATE_LIMIT_REDIS_TIMEOUT_MS, aplicado no store (Spec D24). Com o mesmo valor nos dois,
 * um AUTH acima de 200 ms derrubava a conexão em loop (ioredis recoverFromFatalError).
 */
const PRAZO_COMANDO_MS = 2_000;

export const rateLimitRedisClient = url && env.RATE_LIMIT_MODE === 'enforce'
  ? new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2_000,
      commandTimeout: PRAZO_COMANDO_MS,
      enableOfflineQueue: false,
      enableReadyCheck: false,
      lazyConnect: false,
      family: 0, // a rede privada da Railway pode resolver só em IPv6
    })
  : null;
```

`rate-limit-metrics.service.ts`, acrescentar:
```ts
export type MotivoFallback = 'sem-cliente' | 'modo-local' | 'circuito' | 'nao-conectado' | 'timeout' | 'erro';

export function criarJanelaDeLatencia(tamanho = 512) {
  const amostras: number[] = [];
  let proxima = 0;
  return {
    registrar(ms: number) {
      if (amostras.length < tamanho) { amostras.push(ms); return; }
      amostras[proxima] = ms;
      proxima = (proxima + 1) % tamanho;
    },
    resumo() {
      if (amostras.length === 0) return { amostras: 0, p50: null, p95: null, max: null };
      const o = [...amostras].sort((a, b) => a - b);
      const p = (q: number) => o[Math.min(o.length - 1, Math.ceil(q * o.length) - 1)];
      return { amostras: o.length, p50: p(0.5), p95: p(0.95), max: o[o.length - 1] };
    },
  };
}

/** Primeiro erro do minuto vai ao log na hora; os demais, num resumo por minuto (sem log por evento). */
export function criarRegistroDeErrosRedis(opcoes: { log?: Pick<Console, 'error'>; limiteMensagens?: number } = {}) {
  const log = opcoes.log ?? console;
  const limite = opcoes.limiteMensagens ?? 20;
  const total = new Map<string, number>();
  let noMinuto = 0;
  let ultimo = '';
  return {
    registrar(mensagem: string) {
      const msg = mensagem.slice(0, 120);
      if (total.has(msg) || total.size < limite) total.set(msg, (total.get(msg) ?? 0) + 1);
      ultimo = msg;
      if (noMinuto === 0) log.error(`[RateLimitRedis] ${msg}`);
      noMinuto += 1;
    },
    fecharMinuto() {
      if (noMinuto > 1) log.error(`[RateLimitRedis] ${noMinuto} erros no último minuto; último: ${ultimo}`);
      noMinuto = 0;
    },
    snapshot: () => Object.fromEntries(total),
  };
}

const latencia = criarJanelaDeLatencia();
const errosRedis = criarRegistroDeErrosRedis();
const motivosFallback = new Map<MotivoFallback, number>();
const conexao = { prontas: 0, reconexoes: 0 };
rateLimitRedisClient?.on('error', (error: Error) => errosRedis.registrar(error.message));
rateLimitRedisClient?.on('ready', () => { conexao.prontas += 1; });
rateLimitRedisClient?.on('reconnecting', () => { conexao.reconexoes += 1; });
const timerErros = setInterval(() => errosRedis.fecharMinuto(), 60_000);
timerErros.unref();

/** Toda operação concluída, inclusive a que chegou depois do orçamento: é ela que mostra a cauda real. */
export function registrarLatenciaRedis(ms: number): void {
  latencia.registrar(ms);
}
```
Trocar a assinatura de `recordRateLimitStoreResult` para `(result: { fallback: true; motivo: MotivoFallback } | { fallback: false; latencyMs: number })`. No ramo de fallback, acrescentar `motivosFallback.set(result.motivo, (motivosFallback.get(result.motivo) ?? 0) + 1);`.

No `return` do snapshot, acrescentar:
```ts
    escopo: 'instancia',
    redis: {
      latencia: latencia.resumo(),
      motivosFallback: Object.fromEntries(motivosFallback),
      conexao: { ...conexao, erros: errosRedis.snapshot() },
    },
```

`lib/resilient-rate-limit-store.ts`, dentro de `incr`:
```ts
    const fallback = (motivo: MotivoFallback) => {
      recordRateLimitStoreResult({ fallback: true, motivo });
      callback(null, shared.localIncrement(namespacedKey, timeWindow));
    };
    if (env.RATE_LIMIT_MODE === 'local') { fallback('modo-local'); return; }
    if (!rateLimitRedisClient) { fallback('sem-cliente'); return; }
    if (shared.circuitOpenUntil > Date.now()) { fallback('circuito'); return; }
    const startedAt = Date.now();
    let settled = false;
    const failToLocal = (motivo: MotivoFallback) => {
      if (settled) return;
      settled = true;
      shared.consecutiveFailures += 1;
      if (shared.consecutiveFailures >= 5) shared.circuitOpenUntil = Date.now() + 5_000;
      fallback(motivo);
    };
    const timeout = setTimeout(() => failToLocal('timeout'), env.RATE_LIMIT_REDIS_TIMEOUT_MS);
    timeout.unref();
    rateLimitRedisClient.eval(LUA, 1, namespacedKey, timeWindow)
      .then((raw) => {
        registrarLatenciaRedis(Date.now() - startedAt);
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        const result = raw as [number | string, number | string];
        shared.consecutiveFailures = 0;
        shared.circuitOpenUntil = 0;
        recordRateLimitStoreResult({ fallback: false, latencyMs: Date.now() - startedAt });
        callback(null, { current: Number(result[0]), ttl: Math.max(1, Number(result[1])) });
      })
      .catch((error: Error) => {
        clearTimeout(timeout);
        failToLocal(/writeable|closed|not connected/i.test(error.message) ? 'nao-conectado' : 'erro');
      });
```
Mantém-se o comentário sobre o prazo que cobre o ciclo inteiro. Importar `registrarLatenciaRedis` e o tipo `MotivoFallback`.

- [ ] **Step 4:** `npx vitest run src/services/__tests__/rate-limit-metrics.service.test.ts && npx tsc --noEmit -p tsconfig.json && npm test`. Expected: PASS; tsc 0; tudo verde. Se o tsc não aceitar `family` nas opções do ioredis, registrar no relatório e avisar o Arquiteto (não silenciar com `as`).

### Task 5: Cabeçalhos das chamadas do servidor Next (R2.14 emendado)

**Files:**
- Modify: `frontEnd/src/lib/server-api.ts`
- Modify: `frontEnd/src/app/eventos/[slug]/page.tsx:20,45`, `frontEnd/src/app/page.tsx:91`, `frontEnd/src/app/sitemap.ts:10`, `frontEnd/src/app/termos/page.tsx:18`
- Modify: `frontEnd/src/proxy.ts:40-53` e `:88-108`
- Create: `frontEnd/src/lib/__tests__/server-api.test.ts` (inclui os cabeçalhos repassados pelo `/api`)

- [ ] **Step 1: Escrever o teste**
```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { cabecalhosDoApiProxy, cabecalhosDoCliente, cabecalhosInternos } from "../server-api";

const SEGREDO = "s".repeat(40);
afterEach(() => vi.unstubAllEnvs());

describe("cabeçalhos do servidor Next para o backend (Spec R2.14)", () => {
  it("SSR sem usuário envia o segredo e a marca interna", () => {
    vi.stubEnv("PROXY_CLIENT_IP_SECRET", SEGREDO);
    expect(cabecalhosInternos()).toEqual({ "x-cp-proxy-secret": SEGREDO, "x-cp-internal-call": "1" });
  });
  it("em nome do usuário envia o IP do cliente com o segredo", () => {
    vi.stubEnv("PROXY_CLIENT_IP_SECRET", SEGREDO);
    expect(cabecalhosDoCliente(new Headers({ "x-real-ip": "177.10.20.30" })))
      .toEqual({ "x-cp-client-ip": "177.10.20.30", "x-cp-proxy-secret": SEGREDO });
    expect(cabecalhosDoCliente(new Headers({ "x-forwarded-for": "177.10.20.30, 10.0.0.1" })))
      .toEqual({ "x-cp-client-ip": "177.10.20.30", "x-cp-proxy-secret": SEGREDO });
  });
  it("sem segredo não envia nada", () => {
    vi.stubEnv("PROXY_CLIENT_IP_SECRET", "");
    expect(cabecalhosInternos()).toEqual({});
    expect(cabecalhosDoCliente(new Headers({ "x-real-ip": "1.2.3.4" }))).toEqual({});
  });
  it("o /api descarta x-cp-* vindos do navegador, inclusive a marca interna, e acrescenta o IP do cliente", () => {
    vi.stubEnv("PROXY_CLIENT_IP_SECRET", SEGREDO);
    const saida = cabecalhosDoApiProxy(new Headers({
      "x-real-ip": "177.10.20.30", "x-cp-internal-call": "1", "x-cp-client-ip": "1.1.1.1",
      "x-cp-proxy-secret": "forjado", cookie: "a=1",
    }));
    expect(saida.get("x-cp-internal-call")).toBeNull();
    expect(saida.get("x-cp-client-ip")).toBe("177.10.20.30");
    expect(saida.get("x-cp-proxy-secret")).toBe(SEGREDO);
    expect(saida.get("cookie")).toBe("a=1");
  });
  it("sem segredo, o /api só descarta os x-cp-*", () => {
    vi.stubEnv("PROXY_CLIENT_IP_SECRET", "");
    const saida = cabecalhosDoApiProxy(new Headers({ "x-real-ip": "1.2.3.4", "x-cp-internal-call": "1", "x-cp-proxy-secret": "forjado" }));
    expect([...saida.keys()].filter((nome) => nome.startsWith("x-cp-"))).toEqual([]);
  });
});
```

- [ ] **Step 2:** Em `frontEnd/`: `npx vitest run src/lib/__tests__/server-api.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar**

Em `server-api.ts`, acrescentar:
```ts
const PROXY_SECRET_HEADER = "x-cp-proxy-secret";

/** Fetch do servidor Next sem usuário por trás (SSR). O backend pula a camada de IP (Spec R2.14). */
export function cabecalhosInternos(): Record<string, string> {
  const segredo = process.env.PROXY_CLIENT_IP_SECRET;
  return segredo ? { [PROXY_SECRET_HEADER]: segredo, "x-cp-internal-call": "1" } : {};
}

/** Chamada em nome do usuário: repassa o IP que a Vercel atribuiu ao navegador (x-real-ip), com o segredo. */
export function cabecalhosDoCliente(origem: Headers): Record<string, string> {
  const segredo = process.env.PROXY_CLIENT_IP_SECRET;
  const ip = origem.get("x-real-ip")?.trim() || origem.get("x-forwarded-for")?.split(",")[0]?.trim();
  return segredo && ip ? { "x-cp-client-ip": ip, [PROXY_SECRET_HEADER]: segredo } : {};
}

const CABECALHOS_DO_SERVIDOR = ["x-cp-client-ip", PROXY_SECRET_HEADER, "x-cp-internal-call"] as const;

/**
 * Cabeçalhos que o /api da Vercel repassa ao backend. Descarta qualquer x-cp-* enviado pelo navegador
 * (inclusive a marca interna, que faria o backend pular a dimensão de IP, Spec R2.13) e acrescenta o
 * IP do cliente com o segredo.
 */
export function cabecalhosDoApiProxy(origem: Headers): Headers {
  const headers = new Headers(origem);
  for (const nome of CABECALHOS_DO_SERVIDOR) headers.delete(nome);
  for (const [nome, valor] of Object.entries(cabecalhosDoCliente(origem))) headers.set(nome, valor);
  return headers;
}
```
- Nos cinco fetches de SSR: acrescentar `headers: cabecalhosInternos(),` nas opções e importar de `@/lib/server-api`. Em `sitemap.ts` e `termos/page.tsx`, ao lado de `next: { revalidate }`. Na home e no evento, ao lado de `cache: "no-store"`.
- Em `proxy.ts`:
  - importar `cabecalhosDoCliente` de `@/lib/server-api`;
  - em `fetchMe` e `refresh`: `headers: { cookie: request.headers.get("cookie") ?? "", ...cabecalhosDoCliente(request.headers) },`;
  - em `apiProxyResponse`: o corpo inteiro passa a ser `return NextResponse.next({ request: { headers: cabecalhosDoApiProxy(request.headers) } });`, importando `cabecalhosDoApiProxy` de `@/lib/server-api`. Saem as remoções locais (`headers.delete`) e as constantes `CLIENT_IP_HEADER` e `PROXY_SECRET_HEADER` que ficarem sem uso: a regra de quais `x-cp-*` são descartados mora só em `server-api.ts`.

- [ ] **Step 4:** Em `frontEnd/`: `npx vitest run src/lib/__tests__/server-api.test.ts && npx tsc --noEmit && npm test && npx eslint 2>&1 | tail -3 && grep -rn "PROXY_CLIENT_IP_SECRET" src`. Expected: PASS; tsc 0; lint sem erro novo (31/120 ou menos); o grep aparece só em `src/lib/server-api.ts` e no teste.

### Task 6: Exibir a telemetria no `/dev/performance`

**Files:** Modify `frontEnd/src/app/dev/performance/page.tsx:11-16` (tipo) e o bloco "Rate limit individual" (`:98-107`).

- [ ] **Step 1:** No tipo `rateLimit`, acrescentar (opcionais, para conviver com o backend anterior durante o deploy):
```ts
    origens?: Record<string, number>;
    redis?: {
      latencia: { amostras: number; p50: number | null; p95: number | null; max: number | null };
      motivosFallback: Record<string, number>;
      conexao: { prontas: number; reconexoes: number; erros: Record<string, number> };
    };
```
- [ ] **Step 2:** Logo depois da `div` dos dois chips atuais, acrescentar:
```tsx
            {data.rateLimit.redis && (
              <div className="mb-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-slate-300">
                  p50 {data.rateLimit.redis.latencia.p50 ?? "-"} ms, p95 {data.rateLimit.redis.latencia.p95 ?? "-"} ms, máx {data.rateLimit.redis.latencia.max ?? "-"} ms ({data.rateLimit.redis.latencia.amostras} amostras)
                </span>
                <span className="rounded border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-slate-300">
                  conexões {data.rateLimit.redis.conexao.prontas}, reconexões {data.rateLimit.redis.conexao.reconexoes}
                </span>
                {Object.entries(data.rateLimit.redis.motivosFallback).map(([motivo, total]) => (
                  <span key={motivo} className="rounded border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-yellow-300">fallback {motivo}: {total}</span>
                ))}
                {Object.entries(data.rateLimit.redis.conexao.erros).map(([mensagem, total]) => (
                  <span key={mensagem} className="rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">{mensagem}: {total}</span>
                ))}
              </div>
            )}
            {data.rateLimit.origens && (
              <div className="mb-3 flex flex-wrap gap-2 text-xs">
                {Object.entries(data.rateLimit.origens).map(([origem, total]) => (
                  <span key={origem} className="rounded border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 font-mono text-cyan-300">{origem}: {total}</span>
                ))}
              </div>
            )}
```
- [ ] **Step 3:** Em `frontEnd/`: `npx tsc --noEmit && npx eslint src/app/dev/performance/page.tsx`. Expected: tsc 0; nenhum erro novo no arquivo.

### Task 7: Verificação da Etapa 1

**Files:** nenhuma alteração.

- [ ] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test && npm run build`. Expected: verde; 683 testes mais os novos.
- [ ] **Step 2:** Integração em Docker (procedimento do Plan 1). Expected: `comm -13` vazio; total igual.
- [ ] **Step 3:** Frontend: `npx tsc --noEmit && npm test && npm run build && npx eslint 2>&1 | tail -3`. Expected: verde; lint sem erro novo.
- [ ] **Step 4: Relatório:** arquivos por task; testes novos; saídas de `comm`.

**Checklist do Pedro (Etapa 1)**

Antes do deploy:
1. **Bans ativos** (só leitura), com o número de usuários distintos que usaram cada IP em 30 dias:
   `SELECT b.ip, b.motivo, b.banido_em, b.expires_at, count(DISTINCT s.usuario_id) AS usuarios FROM ip_bans b LEFT JOIN sessoes s ON s.ip_address = b.ip AND s.criado_em > now() - interval '30 days' WHERE b.ativo AND (b.expires_at IS NULL OR b.expires_at > now()) GROUP BY b.ip, b.motivo, b.banido_em, b.expires_at ORDER BY usuarios DESC;`
   - Bans sobre `46.151.*` ou `152.233.*` (CDN da Railway) deixam de ter efeito depois do deploy, porque o IP passa a ser o do cliente. Decidir se o motivo ainda existe.
   - Bans sobre IPs da Vercel **continuam valendo** para o SSR: home, eventos, sitemap e termos chegam como `internal`, com o `X-Real-Ip` do servidor da Vercel, e um ban nesse IP causa 403 intermitente nessas páginas. **Revogar no `/dev`, antes do deploy, todo ban sobre IP de infraestrutura compartilhada:** fora de `46.151.*` e `152.233.*`, com `usuarios` alto (mais de 5, por exemplo) ou com motivo que cite Vercel. Em caso de dúvida sobre um IP, revogar e anotar; ele pode ser banido de novo depois do deploy, já com o IP real.
   - Anotar o total; o snapshot carrega até 50.000.
2. Linha de base de IPs (só leitura): `SELECT count(*) AS total, count(*) FILTER (WHERE ip_address LIKE '46.151.%' OR ip_address LIKE '152.233.%') AS cdn, count(DISTINCT ip_address) AS distintos FROM sessoes WHERE criado_em > now() - interval '24 hours';`
3. No `/dev/performance`, anotar o estado atual do Redis (`redisAvailable`, latência) como "antes".
4. (Feito em 14/12/2026.) `RATE_LIMIT_BYPASS_IPS` já foi removida do serviço Backend (D25).
5. Commit da etapa. Publicar **primeiro o Backend**, depois o frontend. Se for o contrário, o backend antigo só deixa passar `x-cp-internal-call`, que é inofensivo.

Depois do deploy (até 1 h):
6. `/dev/performance` (recarregar algumas vezes: são duas réplicas):
   - origens com maioria em `direct:x-real-ip`; `proxy:proxy-vercel` presente (login Google, `/api`);
   - `internal:x-real-ip` depois do deploy do frontend;
   - `direct:hops` só residual (healthcheck).
7. Logs do Backend:
   - `[RateLimitRedis]` cai de cerca de 200 por minuto para no máximo uma linha de resumo por minuto;
   - nenhum `[client-ip] X-Real-Ip diverge`.
8. Redis "depois" (ainda o Upstash): anotar p50/p95, reconexões e motivos. Esperado:
   - reconexões perto de 0;
   - p95 entre cerca de 130 e 250 ms;
   - fallback por `timeout` aparecendo.

   Isso é a medida que justifica o O11.

Depois de 24 h:
9. Repetir a consulta do item 2, só para sessões criadas depois do deploy. Esperado: `cdn` perto de 0 e `distintos` perto de `total`.
10. `ErrorLog` e `security_events` sem anomalias. Nenhum relato de "Acesso bloqueado".

Em seguida, **O11** (Spec F0): criar o Redis na us-east4 e trocar só `RATE_LIMIT_REDIS_URL` no Backend e nos Workers (BullMQ, cache e o resto continuam no Upstash, D24), e conferir o aceite (p95 < 20 ms, reconexões 0, fallback por `timeout`/`nao-conectado` abaixo de 0,1%, nenhum `[RateLimitRedis]`). Esse aceite é o portão da Etapa 3.

**Rollback:** redeploy do deployment anterior (Backend e Vercel). Nenhum dado é alterado.

---

# ETAPA 2: Desligar oráculos sem consumidor (R4.1, R4.3) (publicável sozinha)

### Task 8: 410 nas quatro rotas (C5)

**Files:**
- Create: `BackEnd/src/modules/auth/endpoints-removidos.ts`
- Modify: `BackEnd/src/modules/auth/auth.routes.ts` (handlers de `/verificar-cpf` em `:560`, `/login-cpf` em `:738` e `/verificar-senha` em `:1148` saem e dão lugar a uma chamada; o hash fixo de `:1173` sai junto)
- Modify: `BackEnd/src/modules/enriquecimento/enriquecimento.routes.ts:101-135` (`/cpf-conta`)
- Create: `BackEnd/src/modules/auth/__tests__/endpoints-removidos.test.ts`
- Modify: `BackEnd/src/modules/auth/__tests__/reivindicacao-login.integration.test.ts:100-105`

- [ ] **Step 1: Escrever o teste**
```ts
import Fastify from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => {
  const tocado = vi.fn();
  const proxy = new Proxy({}, { get: (_t, prop) => { tocado(String(prop)); throw new Error(`banco acessado: ${String(prop)}`); } });
  return { tocado, prisma: proxy, dbPrimary: () => proxy };
});
vi.mock('../../../config/database.js', () => ({ prisma: db.prisma, dbPrimary: db.dbPrimary }));
vi.mock('../../../middlewares/auth.middleware.js', () => ({
  authMiddleware: async () => {}, adminMiddleware: async () => {}, colaboradorPdvMiddleware: async () => {},
}));

beforeEach(() => db.tocado.mockClear());

describe('endpoints sem consumidor respondem 410 sem tocar no banco (Spec R4.1, C5)', () => {
  it.each(['/verificar-cpf', '/verificar-senha', '/login-cpf'])('POST /api/auth%s', async (rota) => {
    const { endpointsAuthRemovidos } = await import('../endpoints-removidos.js');
    const app = Fastify();
    await app.register(async (a) => endpointsAuthRemovidos(a), { prefix: '/api/auth' });
    const res = await app.inject({ method: 'POST', url: `/api/auth${rota}`, payload: { cpf: '12345678909', email: 'a@b.com', senha: 'x' } });
    await app.close();
    expect(res.statusCode).toBe(410);
    expect(res.json()).toEqual({ code: 'ENDPOINT_REMOVED', error: 'Este recurso foi desativado. Atualize a página e tente novamente.' });
    expect(db.tocado).not.toHaveBeenCalled();
  });

  it('POST /api/enriquecimento/cpf-conta', async () => {
    const { enriquecimentoRoutes } = await import('../../enriquecimento/enriquecimento.routes.js');
    const app = Fastify();
    await app.register(enriquecimentoRoutes, { prefix: '/api/enriquecimento' });
    const res = await app.inject({ method: 'POST', url: '/api/enriquecimento/cpf-conta', payload: { cpf: '12345678909' } });
    await app.close();
    expect(res.statusCode).toBe(410);
    expect(res.json()).toEqual({ error: 'Busca automatica por CPF desativada.', code: 'CPF_LOOKUP_LEGACY', statusCode: 410 });
    expect(db.tocado).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2:** `npx vitest run src/modules/auth/__tests__/endpoints-removidos.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar**

`endpoints-removidos.ts`:
```ts
import type { FastifyInstance } from 'fastify';

/** Oráculos sem consumidor no frontend (Spec R4.1, D11). Remoção definitiva no ciclo seguinte (R4.2). */
export const RESPOSTA_ENDPOINT_REMOVIDO = {
  code: 'ENDPOINT_REMOVED',
  error: 'Este recurso foi desativado. Atualize a página e tente novamente.',
} as const;

export const ROTAS_AUTH_REMOVIDAS = ['/verificar-cpf', '/verificar-senha', '/login-cpf'] as const;

export function endpointsAuthRemovidos(app: FastifyInstance): void {
  for (const rota of ROTAS_AUTH_REMOVIDAS) {
    app.post(rota, async (_request, reply) => reply.code(410).send(RESPOSTA_ENDPOINT_REMOVIDO));
  }
}
```

Em `auth.routes.ts`:
- remover os três handlers inteiros, com os blocos de comentário de cabeçalho deles;
- no lugar do primeiro, chamar `endpointsAuthRemovidos(app);`, com o import;
- remover os imports e helpers que ficarem sem uso (o tsc aponta), sem mexer em outra rota.

Em `enriquecimento.routes.ts`, substituir a rota `/cpf-conta` (opções e handler) por:
```ts
  // Sem consumidor (Spec R4.1): 410 sem autenticação e sem banco. Remoção definitiva no ciclo seguinte (R4.2).
  app.post('/cpf-conta', async (_request, reply) => reply.status(410).send(CPF_LOOKUP_LEGACY_RESPONSE));
```
Remover `buscarUsuarioPorCpf`, `CPF_LOOKUP_FAILED_RESPONSE` e imports só se ficarem sem uso (`/cpf-conta-admin` e `/cpf-conta-pdv` continuam).

Em `reivindicacao-login.integration.test.ts`, substituir o teste "login com CPF e senha vincula a inscrição" por:
```ts
  it('login por CPF foi desativado (410) e o login por e-mail continua vinculando', async () => {
    const c = await cenario();
    const response = await call('/login-cpf', {}, { cpf: c.atleta.usuario.cpf, senha: SENHA });
    expect(response.statusCode).toBe(410);
    expect(response.json()).toMatchObject({ code: 'ENDPOINT_REMOVED' });
  });
```
O vínculo pelo login por e-mail já é coberto pelo primeiro teste do arquivo.

- [ ] **Step 4:** `npx vitest run src/modules/auth/__tests__/endpoints-removidos.test.ts && npx tsc --noEmit -p tsconfig.json && npm test`. Expected: PASS; tsc 0; verde. Se `http-rate-limit.service.test.ts` ("normaliza CPF", que usa a URL `/login-cpf`) continuar passando, deixá-lo como está: a Etapa 3 o reescreve.

### Task 9: `useCpfLookup` só com os modos vivos (R4.3)

**Files:**
- Modify: `frontEnd/src/hooks/useCpfLookup.ts:28-65` e `:140`
- Create: `frontEnd/src/hooks/__tests__/useCpfLookup.test.ts`

- [ ] **Step 1: Escrever o teste**
```ts
// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => api);

import { useCpfLookup } from "../useCpfLookup";

const CPF = "52998224725";

beforeEach(() => {
  api.apiFetch.mockReset();
  api.apiFetch.mockResolvedValue(new Response(JSON.stringify({ nome: "Atleta" }), { status: 200 }));
});

describe("useCpfLookup (Spec R4.3)", () => {
  it("account-admin consulta o endpoint do admin", async () => {
    const { result } = renderHook(() => useCpfLookup({ modo: "account-admin" }));
    await act(async () => { await result.current.buscarPorCpf(CPF); });
    expect(api.apiFetch).toHaveBeenCalledWith("/enriquecimento/cpf-conta-admin", expect.objectContaining({ body: JSON.stringify({ cpf: CPF }) }));
    expect(result.current.cpfStatus).toBe("encontrado");
  });
  it("account-pdv consulta o endpoint do PDV com o evento", async () => {
    const { result } = renderHook(() => useCpfLookup({ modo: "account-pdv", eventoId: "ev1" }));
    await act(async () => { await result.current.buscarPorCpf(CPF); });
    expect(api.apiFetch).toHaveBeenCalledWith("/enriquecimento/cpf-conta-pdv", expect.objectContaining({ body: JSON.stringify({ cpf: CPF, eventoId: "ev1" }) }));
  });
});
```

- [ ] **Step 2:** Em `frontEnd/`: `npx vitest run src/hooks/__tests__/useCpfLookup.test.ts`. Expected: PASS ou FAIL conforme o estado atual. O teste trava o comportamento dos modos vivos antes da limpeza.

- [ ] **Step 3: Implementar**
```ts
interface UseCpfLookupOptions {
  /** Só consultas autenticadas do admin e do PDV (Spec R4.3). Os modos públicos e de autenticação foram desativados. */
  modo: "account-admin" | "account-pdv";
  eventoId?: string;
}

const ENDPOINT_POR_MODO = {
  "account-admin": "/enriquecimento/cpf-conta-admin",
  "account-pdv": "/enriquecimento/cpf-conta-pdv",
} as const satisfies Record<UseCpfLookupOptions["modo"], string>;
```
- `export function useCpfLookup(options: UseCpfLookupOptions)`, com `const { modo } = options;` e `const endpoint = ENDPOINT_POR_MODO[modo];` no lugar da cadeia de ternários.
- Na linha da checagem de resultado vazio, trocar `modo === "account" ? data.vinculavel !== true : !data.nome && ...` por `!data.nome && !data.dataNascimento && !data.email && !data.telefone`.
- Remover `vinculavel` e `elegivelIdoso` de `CpfLookupResult` só se nenhum consumidor os ler (o tsc aponta).

- [ ] **Step 4:** Em `frontEnd/`: `npx vitest run src/hooks/__tests__/useCpfLookup.test.ts && npx tsc --noEmit && npm test && npx eslint 2>&1 | tail -3 && grep -rn "cpf-publico\|\"/enriquecimento/cpf\"\|modo: \"account\"\|modo: \"auth\"\|modo: \"public\"" src`. Expected: PASS; tsc 0 (os dois consumidores já passam `modo`); lint sem erro novo; grep vazio.

### Task 10: Verificação da Etapa 2

- [ ] **Step 1:** Backend `npx tsc --noEmit -p tsconfig.json && npm test && npm run build`; frontend `npx tsc --noEmit && npm test && npm run build`. Expected: verde.
- [ ] **Step 2:** Integração em Docker. Expected: `comm -13` vazio. A linha do teste antigo de `/login-cpf` pode sumir do conjunto de FAIL: se sumir, listar em `comm -23` e explicar.
- [ ] **Step 3: Relatório.**

**Checklist do Pedro (Etapa 2)**
1. Commit da etapa; publicar Backend e Vercel.
2. Smoke:
   - `curl -s -X POST https://api.contapassos.com.br/api/auth/verificar-senha -H 'content-type: application/json' -d '{}'` responde 410 `ENDPOINT_REMOVED`;
   - login por e-mail funciona;
   - busca de CPF no admin (inscritos) e no PDV funciona.
3. Em 24 h, sem aumento de `ErrorLog` nessas rotas.

**Rollback:** redeploy anterior.

---


# ETAPA 3: Avaliador multi-balde (substitui o @fastify/rate-limit)

**Portão:** a Etapa 1 está publicada e com a telemetria conferida, e o aceite de O11 está cumprido (Redis na us-east4). Sem isso, a Etapa 3 não começa.

**Decisões fixadas para esta etapa:**
- As políticas `orderStart` e `tracking` saem: nenhuma rota casa com elas. Nenhum dos padrões registrados em `/api/pedidos` termina em `/iniciar` nem é `/api/pedidos`, e nenhuma rota tem `/meta/track`. A Task 16 confirma pelo teste de paridade.
- Todo `config.rateLimit` de rota cai. O `onRoute` de `app.ts:130-132` apaga esses valores desde 27/07/2026, então o comportamento efetivo é o do resolvedor central, e a tabela da Task 11 preserva a **política** de cada rota, com as mudanças intencionais listadas na Task 16. Os **baldes** mudam de propósito: além do sujeito, as políticas de auth ganham o balde `actor`, que soma todas as rotas da política. O teto dele cobre o fluxo legítimo completo (R2.16a), e o teste "fluxos legítimos" da Task 13 prova isso. As rotas com limite declarado mais apertado que o efetivo (cortesia, filas, pedidos de cortesia) ficam como candidatas a política própria depois das métricas do O8. Isso vai no fechamento do Plan e não entra agora.
- A isenção `rateLimit: false` do webhook do WhatsApp (`whatsapp-webhook.routes.ts:65`) era efetiva: o `@fastify/rate-limit` 10.3.0 não instala hook quando encontra `false`, e o `onRoute` antigo só apagava valores verdadeiros. **Mudança intencional:** a rota passa a ter entrada explícita na política `webhook` (teto por provedor, 20.000 por minuto por user-agent), igual aos webhooks de pagamento. O segredo na URL continua sendo o controle de acesso, e o WhatsApp está fora de uso.

### Task 11: Políticas, tabela de rotas e overrides (R2.6 a R2.11, C3)

**Files:**
- Create: `BackEnd/src/services/rate-limit-policies.ts`
- Create: `BackEnd/src/services/__tests__/rate-limit-policies.test.ts`

- [ ] **Step 1: Escrever o teste**

```ts
import { describe, expect, it } from 'vitest';
import {
  FALHAS_PADRAO, TABELA_ROTAS, montarConfig, normalizarSujeito, resolverPolitica, validarTabelaDeRotas,
  type RotaRegistrada,
} from '../rate-limit-policies.js';

const CONFIG = montarConfig(undefined);
const id = (metodo: string, url?: string) => resolverPolitica(CONFIG, metodo, url).politica.id;

describe('tabela e resolução (Spec R2.6, R2.7)', () => {
  it('toda entrada aponta para política existente, e subjectFields só aparece em política com subject', () => {
    for (const [chave, entrada] of Object.entries(TABELA_ROTAS)) {
      expect(chave).toMatch(/^(GET|POST|PUT|PATCH|DELETE) \/api\//);
      const politica = CONFIG.politicas[entrada.politica];
      expect(politica).toBeDefined();
      if (entrada.subjectFields) expect(politica.dimensoes.subject).toBeDefined();
    }
  });
  it('entrada exata, HEAD como GET e barra final', () => {
    expect(id('POST', '/api/auth/login')).toBe('authLogin');
    expect(id('HEAD', '/api/auth/me')).toBe('defaultRead');
    expect(id('POST', '/api/bug-reports/')).toBe('bugReport');
  });
  it('famílias pelo padrão da rota, nunca pela URL concreta', () => {
    expect(id('POST', '/api/webhooks/mercadopago')).toBe('webhook');
    expect(id('GET', '/api/admin/fornecedores')).toBe('adminRead');
    expect(id('DELETE', '/api/dev/ip-bans/:ip')).toBe('adminMutation');
    expect(id('PUT', '/api/presskit/uploads/:id/dados')).toBe('presskitChunk');
    expect(id('GET', '/api/presskit/arquivos/:id/conteudo')).toBe('presskitStream');
    expect(id('GET', '/api/presskit/pastas')).toBe('presskitRead');
    expect(id('PATCH', '/api/presskit/pastas/:id')).toBe('presskitMutation');
    expect(id('POST', '/api/pedidos/:pedidoId/cupom')).toBe('cupomTentativa');
    expect(id('POST', '/api/pedidos/:pedidoId/checkout')).toBe('checkout');
    expect(id('GET', '/api/pedidos/:pedidoId')).toBe('orderStatus');
    expect(id('POST', '/api/pedidos/vincular')).toBe('orderMutation');
    expect(id('GET', '/api/pagamentos/:id/status')).toBe('paymentStatus');
  });
  it('sem entrada: GET vai para defaultRead, mutação vai para defaultMutation, 404 também', () => {
    expect(id('GET', '/api/eventos/:slug')).toBe('defaultRead');
    expect(id('POST', '/api/favoritos')).toBe('defaultMutation');
    expect(id('GET', undefined)).toBe('defaultRead');
    expect(id('DELETE', undefined)).toBe('defaultMutation');
  });
});

describe('sujeito (Spec R2.11)', () => {
  it('normaliza com as funções dos handlers e não gera balde para ausente, vazio ou não texto', () => {
    expect(normalizarSujeito('email', '  Atleta@Exemplo.com ')).toBe('atleta@exemplo.com');
    expect(normalizarSujeito('cpf', '123.456.789-09')).toBe('12345678909');
    expect(normalizarSujeito('identifier', '123.456.789-09')).toBe('12345678909');
    expect(normalizarSujeito('identifier', 'A@B.com')).toBe('a@b.com');
    expect(normalizarSujeito('token', '  abc ')).toBe('abc');
    expect(normalizarSujeito('cpf', 'abc')).toBeNull();
    expect(normalizarSujeito('email', undefined)).toBeNull();
    expect(normalizarSujeito('email', 42)).toBeNull();
  });
  it('o login declara só email: o campo cpf não participa da chave (aceite F2 a)', () => {
    expect(TABELA_ROTAS['POST /api/auth/login'].subjectFields).toEqual(['email']);
  });
});

describe('config e overrides (Spec C3, R2.16)', () => {
  it('sem override, toda dimensão ip começa em observe, inclusive na auth e no authThrottle (E3)', () => {
    for (const politica of Object.values(CONFIG.politicas)) {
      if (politica.dimensoes.ip) expect(politica.dimensoes.ip.mode, politica.id).toBe('observe');
    }
    expect(FALHAS_PADRAO.senha.ip.mode).toBe('observe');
    expect(FALHAS_PADRAO.senha.par.mode).toBe('enforce');
    expect(CONFIG.politicas.authLogin.dimensoes.subject).toEqual({ max: 20, windowMs: 900_000, mode: 'enforce' });
  });
  it('formato novo por dimensão e authFailures com mode', () => {
    const c = montarConfig(JSON.stringify({
      authLogin: { ip: { mode: 'enforce' }, subject: { max: 15 } },
      authFailures: { senha: { ip: { mode: 'enforce', max: 40 } } },
    }));
    expect(c.politicas.authLogin.dimensoes.ip).toEqual({ max: 100, windowMs: 900_000, mode: 'enforce' });
    expect(c.politicas.authLogin.dimensoes.subject?.max).toBe(15);
    expect(c.falhas.senha.ip).toEqual({ max: 40, windowMs: 900_000, mode: 'enforce' });
    expect(c.aplicados).toEqual(['authLogin.ip', 'authLogin.subject', 'authFailures.senha.ip']);
    expect(montarConfig(undefined).politicas.authLogin.dimensoes.ip?.mode).toBe('observe');
  });
  it('formato antigo vai para a dimensão principal, com aviso', () => {
    const c = montarConfig(JSON.stringify({ checkout: { max: 3 } }));
    expect(c.politicas.checkout.dimensoes.order?.max).toBe(3);
    expect(c.avisos[0]).toContain('formato antigo');
  });
  it.each([
    ['{"naoExiste":{"actor":{"max":1}}}', 'desconhecida'],
    ['{"authLogin":{"order":{"max":1}}}', 'desconhecida'],
    ['{"authFailures":{"totp":{"par":{"max":1}}}}', 'desconhecido'],
    ['{"authFailures":{"senha":{"usuario":{"max":1}}}}', 'desconhecida'],
    ['{"authLogin":{"actor":{"max":0}}}', ''],
    ['{"authLogin":{"actor":{"windowMs":999}}}', ''],
    ['{"authLogin":{"actor":{"mode":"block"}}}', ''],
    ['{"authLogin":{"actor":{"max":1,"extra":1}}}', ''],
    ['não é json', 'JSON'],
  ])('override inválido impede a subida: %s', (json, trecho) => {
    // toThrow('') vira /^$/ no Vitest 4 e nunca casa; sem trecho, basta lançar.
    if (trecho) expect(() => montarConfig(json)).toThrow(trecho);
    else expect(() => montarConfig(json)).toThrow();
  });
});

describe('validação da tabela contra as rotas (Spec R2.8)', () => {
  const rotas = (extra: RotaRegistrada[] = []): RotaRegistrada[] => [
    ...Object.keys(TABELA_ROTAS).map((chave) => {
      const [metodo, url] = chave.split(' ');
      return { metodo, url, temConfigRateLimit: false };
    }),
    ...extra,
  ];
  it('tabela completa e sem config.rateLimit passa; HEAD e OPTIONS são ignorados', () => {
    expect(validarTabelaDeRotas(rotas([
      { metodo: 'HEAD', url: '/api/auth/me', temConfigRateLimit: false },
      { metodo: 'OPTIONS', url: '/api/auth/qualquer', temConfigRateLimit: false },
    ]))).toEqual([]);
  });
  it('acusa entrada órfã, config.rateLimit e rota de auth sem entrada', () => {
    const semLogin = rotas().filter((r) => !(r.metodo === 'POST' && r.url === '/api/auth/login'));
    expect(validarTabelaDeRotas(semLogin)).toEqual(['entrada sem rota registrada: POST /api/auth/login']);
    expect(validarTabelaDeRotas(rotas([{ metodo: 'POST', url: '/api/filas/x', temConfigRateLimit: true }])))
      .toEqual(['config.rateLimit declarado em POST /api/filas/x; use a tabela central (Spec R2.8)']);
    expect(validarTabelaDeRotas(rotas([{ metodo: 'POST', url: '/api/auth/nova', temConfigRateLimit: false }])))
      .toEqual(['rota de auth sem entrada explícita: POST /api/auth/nova']);
  });
});
```

- [ ] **Step 2:** `npx vitest run src/services/__tests__/rate-limit-policies.test.ts`. Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implementar `rate-limit-policies.ts`**

```ts
import { z } from 'zod';
import { normalizeCpf } from '../utils/cpf.js';
import { normalizeEmail } from '../utils/email.js';

/**
 * O que é limitado e quanto (Spec F2.2, F2.5, C3). Não lê env nem faz I/O: a configuração efetiva
 * (padrões mais override) é montada uma vez por http-rate-limit.service.ts.
 */
export type Dimensao = 'actor' | 'ip' | 'subject' | 'order' | 'payment' | 'event' | 'provider';
export type Modo = 'enforce' | 'observe';
export interface Limite { max: number; windowMs: number; mode: Modo }
export type CampoSujeito = 'email' | 'cpf' | 'token' | 'flowToken' | 'identifier';
export type EscopoFalha = 'senha' | 'mfa';
export type ChaveFalha = 'par' | 'conta' | 'ip';

const MIN = 60_000;
const enf = (max: number, windowMs: number): Limite => ({ max, windowMs, mode: 'enforce' });
const obs = (max: number, windowMs: number): Limite => ({ max, windowMs, mode: 'observe' });

/** Tetos iniciais (F2.5). Toda dimensão ip começa em observe (R2.16, E3); o enforce vem por override (O8). */
const PADRAO = {
  authLogin: { principal: 'subject', dimensoes: { actor: enf(20, 15 * MIN), ip: obs(100, 15 * MIN), subject: enf(20, 15 * MIN) } },
  // actor soma todas as rotas da política: o teto cobre o fluxo legítimo completo (R2.16a). Força bruta fica no subject, no authThrottle e no ip.
  authLookup: { principal: 'subject', dimensoes: { actor: enf(120, 15 * MIN), ip: obs(60, 15 * MIN), subject: enf(30, 15 * MIN) } },
  authSignup: { principal: 'subject', dimensoes: { actor: enf(20, 15 * MIN), ip: obs(20, 60 * MIN), subject: enf(5, 15 * MIN) } },
  authRecovery: { principal: 'subject', dimensoes: { actor: enf(10, 15 * MIN), ip: obs(20, 15 * MIN), subject: enf(5, 15 * MIN) } },
  authReset: { principal: 'subject', dimensoes: { actor: enf(20, 15 * MIN), ip: obs(30, 15 * MIN), subject: enf(10, 15 * MIN) } },
  authRefresh: { principal: 'actor', dimensoes: { actor: enf(60, 15 * MIN), ip: obs(300, 15 * MIN) } },
  mfa: { principal: 'actor', dimensoes: { actor: enf(20, 15 * MIN), ip: obs(60, 15 * MIN) } },
  defaultMutation: { principal: 'actor', dimensoes: { actor: enf(60, MIN), ip: obs(300, MIN) } },
  defaultRead: { principal: 'ip', dimensoes: { ip: obs(1200, MIN) } },
  orderMutation: { principal: 'order', dimensoes: { order: enf(30, MIN), ip: obs(120, MIN) } },
  checkout: { principal: 'order', dimensoes: { order: enf(6, 5 * MIN), ip: obs(120, MIN) } },
  orderStatus: { principal: 'order', dimensoes: { order: enf(60, MIN), ip: obs(120, MIN) } },
  paymentStatus: { principal: 'payment', dimensoes: { payment: enf(60, MIN), ip: obs(120, MIN) } },
  // Códigos de uso único têm valor monetário: por ator, não por pedido (abrir outro carrinho não zera).
  cupomTentativa: { principal: 'actor', dimensoes: { actor: enf(10, 5 * MIN), ip: obs(120, MIN) } },
  bugReport: { principal: 'actor', dimensoes: { actor: enf(5, 10 * MIN), ip: obs(20, 10 * MIN) } },
  sseReconnect: { principal: 'event', dimensoes: { event: enf(12, MIN) } },
  adminRead: { principal: 'actor', dimensoes: { actor: enf(120, MIN) } },
  adminMutation: { principal: 'actor', dimensoes: { actor: enf(30, MIN) } },
  presskitRead: { principal: 'actor', dimensoes: { actor: enf(120, MIN) } },
  presskitStream: { principal: 'actor', dimensoes: { actor: enf(60, MIN) } },
  presskitMutation: { principal: 'actor', dimensoes: { actor: enf(30, MIN) } },
  presskitChunk: { principal: 'actor', dimensoes: { actor: enf(120, MIN) } },
  contaExclusao: { principal: 'actor', dimensoes: { actor: enf(5, 15 * MIN) } },
  webhook: { principal: 'provider', dimensoes: { provider: enf(20_000, MIN) } },
} satisfies Record<string, { principal: Dimensao; dimensoes: Partial<Record<Dimensao, Limite>> }>;

export type PoliticaId = keyof typeof PADRAO;
export interface Politica { id: PoliticaId; principal: Dimensao; dimensoes: Partial<Record<Dimensao, Limite>> }
export interface EntradaRota { politica: PoliticaId; subjectFields?: readonly CampoSujeito[] }

/** Limiares do authThrottle (R2.18). O escopo ip começa em observe (E3). */
export const FALHAS_PADRAO: Readonly<Record<EscopoFalha, Readonly<Record<ChaveFalha, Limite>>>> = {
  senha: { par: enf(5, 15 * MIN), conta: enf(20, 15 * MIN), ip: obs(30, 15 * MIN) },
  mfa: { par: enf(5, 15 * MIN), conta: enf(10, 15 * MIN), ip: obs(30, 15 * MIN) },
};

/**
 * Entradas exatas por "METHOD padrão-da-rota" (request.routeOptions.url, sem barra final).
 * Toda rota de /api/auth precisa estar aqui (R2.8c). As rotas 410 de R4.1 ficam em authLookup até a remoção (R4.2).
 */
export const TABELA_ROTAS: Readonly<Record<string, EntradaRota>> = {
  'POST /api/auth/login': { politica: 'authLogin', subjectFields: ['email'] },
  'GET /api/auth/google': { politica: 'authLogin' },
  'GET /api/auth/google/callback': { politica: 'authLogin' },

  'POST /api/auth/email/validate': { politica: 'authLookup', subjectFields: ['email'] },
  'GET /api/auth/identity/pending': { politica: 'authLookup' },
  'GET /api/auth/account-proof/status': { politica: 'authLookup' },
  'POST /api/auth/verificar-cpf': { politica: 'authLookup' },
  'POST /api/auth/verificar-senha': { politica: 'authLookup' },
  'POST /api/auth/login-cpf': { politica: 'authLookup' },
  'POST /api/auth/forgot-email/validar-cpf': { politica: 'authLookup' },
  'POST /api/auth/forgot-email/solicitar': { politica: 'authLookup' },
  'POST /api/enriquecimento/cpf-conta': { politica: 'authLookup' },
  'POST /api/enriquecimento/cpf-publico': { politica: 'authLookup' },
  'POST /api/enriquecimento/cpf': { politica: 'authLookup' },

  'POST /api/auth/cadastro': { politica: 'authSignup', subjectFields: ['email', 'cpf'] },
  'POST /api/auth/cadastro/verificar-email': { politica: 'authSignup', subjectFields: ['flowToken'] },
  'POST /api/auth/cadastro/reenviar-codigo': { politica: 'authSignup', subjectFields: ['flowToken'] },
  'PATCH /api/auth/cadastro/email': { politica: 'authSignup', subjectFields: ['flowToken', 'email'] },
  'POST /api/auth/completar-cpf': { politica: 'authSignup', subjectFields: ['cpf'] },
  'POST /api/auth/identity/intent': { politica: 'authSignup' },
  'POST /api/auth/identity/complete': { politica: 'authSignup' },
  'POST /api/auth/identity/link': { politica: 'authSignup' },
  'POST /api/auth/identity/email/request': { politica: 'authSignup' },
  'POST /api/auth/identity/email/verify': { politica: 'authSignup' },

  'POST /api/auth/esqueci-senha': { politica: 'authRecovery', subjectFields: ['email'] },
  'POST /api/auth/account-proof/request': { politica: 'authRecovery', subjectFields: ['identifier'] },

  'POST /api/auth/reset-password': { politica: 'authReset', subjectFields: ['token'] },
  'POST /api/auth/reset-email': { politica: 'authReset', subjectFields: ['token'] },
  'POST /api/auth/magic-link/consume': { politica: 'authReset', subjectFields: ['token'] },
  // O token da prova vem de cookie; a contenção é o authThrottle (usuario:) e as 10 tentativas por prova.
  'POST /api/auth/account-proof/verify': { politica: 'authReset' },
  'POST /api/auth/email-change/confirm': { politica: 'authReset', subjectFields: ['token'] },

  'POST /api/auth/refresh': { politica: 'authRefresh' },
  'GET /api/auth/me': { politica: 'defaultRead' },
  'POST /api/auth/logout': { politica: 'defaultMutation' },
  'POST /api/auth/novidades/exibir': { politica: 'defaultMutation' },

  'POST /api/bug-reports': { politica: 'bugReport' },
  'POST /api/usuarios/me/exclusao': { politica: 'contaExclusao' },
  'POST /api/pagamentos/cartao': { politica: 'checkout' },
  'POST /api/pagamentos/pix': { politica: 'checkout' },
  'POST /api/cupons/validar': { politica: 'cupomTentativa' },
  'GET /api/eventos/:eventoId/lotes/stream': { politica: 'sseReconnect' },
  // Era isenta (rateLimit:false no plugin antigo). Por decisão (R2.9), segue o teto por provedor da política webhook.
  'POST /api/webhooks/whatsapp/:secret': { politica: 'webhook' },
};

export function normalizarUrl(url: string): string {
  return url.length > 1 ? url.replace(/\/+$/, '') : url;
}

export function chaveDaRota(metodo: string, url: string): string {
  return `${metodo === 'HEAD' ? 'GET' : metodo} ${normalizarUrl(url)}`;
}

/** Famílias por prefixo do padrão da rota, avaliadas depois das entradas exatas (R2.6). */
function politicaPorFamilia(metodo: string, padrao: string): PoliticaId | null {
  if (padrao.startsWith('/api/webhooks/')) return 'webhook';
  if (padrao.startsWith('/api/dev') || padrao.startsWith('/api/admin')) return metodo === 'GET' ? 'adminRead' : 'adminMutation';
  if (padrao.startsWith('/api/presskit/')) {
    if (metodo === 'PUT' && padrao.endsWith('/dados')) return 'presskitChunk';
    if (metodo !== 'GET') return 'presskitMutation';
    if (padrao.endsWith('/conteudo') || padrao.endsWith('/miniatura')) return 'presskitStream';
    return 'presskitRead';
  }
  if (padrao.startsWith('/api/pedidos/')) {
    if (metodo === 'POST' && padrao.endsWith('/cupom')) return 'cupomTentativa';
    if (padrao.endsWith('/checkout')) return 'checkout';
    return metodo === 'GET' ? 'orderStatus' : 'orderMutation';
  }
  if (padrao.startsWith('/api/pagamentos/') && metodo === 'GET') return 'paymentStatus';
  return null;
}

export interface ConfigRateLimit {
  politicas: Record<PoliticaId, Politica>;
  falhas: Record<EscopoFalha, Record<ChaveFalha, Limite>>;
  aplicados: string[];
  avisos: string[];
}
export interface Resolucao { politica: Politica; entrada?: EntradaRota }

/** METHOD + padrão da rota → política (R2.6, R2.7). url ausente = 404, que vai para o default do método. */
export function resolverPolitica(config: ConfigRateLimit, metodo: string, url: string | undefined): Resolucao {
  const m = metodo === 'HEAD' ? 'GET' : metodo.toUpperCase();
  if (url) {
    const entrada = TABELA_ROTAS[chaveDaRota(m, url)];
    if (entrada) return { politica: config.politicas[entrada.politica], entrada };
    const familia = politicaPorFamilia(m, normalizarUrl(url));
    if (familia) return { politica: config.politicas[familia] };
  }
  return { politica: config.politicas[m === 'GET' ? 'defaultRead' : 'defaultMutation'] };
}

const NORMALIZAR: Record<CampoSujeito, (valor: string) => string> = {
  email: normalizeEmail,
  cpf: normalizeCpf,
  token: (v) => v.trim(),
  flowToken: (v) => v.trim(),
  identifier: (v) => (v.includes('@') ? normalizeEmail(v) : normalizeCpf(v)),
};

/** Mesmas normalizações dos handlers (R2.11). null = não gera balde (E4). */
export function normalizarSujeito(campo: CampoSujeito, valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const normalizado = NORMALIZAR[campo](valor);
  return normalizado.length > 0 ? normalizado : null;
}

const limiteOverride = z.object({
  max: z.number().int().min(1).optional(),
  windowMs: z.number().int().min(1000).optional(),
  mode: z.enum(['enforce', 'observe']).optional(),
}).strict();
const limiteOverrideAntigo = limiteOverride.omit({ mode: true });
const CHAVES_FALHA: readonly ChaveFalha[] = ['par', 'conta', 'ip'];

/** Padrões mais override (C3). Qualquer id, dimensão, escopo ou valor inválido lança: a aplicação não sobe. */
export function montarConfig(json: string | undefined): ConfigRateLimit {
  const politicas = Object.fromEntries(Object.entries(PADRAO).map(([id, p]) => [
    id, { id, principal: p.principal, dimensoes: { ...p.dimensoes } },
  ])) as Record<PoliticaId, Politica>;
  const falhas = structuredClone(FALHAS_PADRAO) as Record<EscopoFalha, Record<ChaveFalha, Limite>>;
  const aplicados: string[] = [];
  const avisos: string[] = [];
  if (!json) return { politicas, falhas, aplicados, avisos };

  let bruto: unknown;
  try { bruto = JSON.parse(json); } catch { throw new Error('RATE_LIMIT_POLICY_OVERRIDES_JSON não é JSON válido'); }
  const raiz = z.record(z.string(), z.record(z.string(), z.unknown())).parse(bruto);

  for (const [id, valor] of Object.entries(raiz)) {
    if (id === 'authFailures') {
      for (const [escopo, chaves] of Object.entries(valor)) {
        if (escopo !== 'senha' && escopo !== 'mfa') throw new Error(`Escopo de authFailures desconhecido: ${escopo}`);
        for (const [chave, override] of Object.entries(z.record(z.string(), limiteOverride).parse(chaves))) {
          if (!CHAVES_FALHA.includes(chave as ChaveFalha)) throw new Error(`Chave de authFailures.${escopo} desconhecida: ${chave}`);
          falhas[escopo][chave as ChaveFalha] = { ...falhas[escopo][chave as ChaveFalha], ...override };
          aplicados.push(`authFailures.${escopo}.${chave}`);
        }
      }
      continue;
    }
    if (!(id in politicas)) throw new Error(`Politica de rate limit desconhecida: ${id}`);
    const politica = politicas[id as PoliticaId];
    if ('max' in valor || 'windowMs' in valor) {
      const principal = politica.dimensoes[politica.principal]!;
      politica.dimensoes[politica.principal] = { ...principal, ...limiteOverrideAntigo.parse(valor) };
      aplicados.push(`${id}.${politica.principal}`);
      avisos.push(`Override de ${id} no formato antigo aplicado à dimensão ${politica.principal}; converter para o formato novo (Spec C3)`);
      continue;
    }
    for (const [dimensao, override] of Object.entries(valor)) {
      const atual = politica.dimensoes[dimensao as Dimensao];
      if (!atual) throw new Error(`Dimensao ${dimensao} desconhecida em ${id}`);
      politica.dimensoes[dimensao as Dimensao] = { ...atual, ...limiteOverride.parse(override) };
      aplicados.push(`${id}.${dimensao}`);
    }
  }
  return { politicas, falhas, aplicados, avisos };
}

export interface RotaRegistrada { metodo: string; url: string; temConfigRateLimit: boolean }

/** Fitness function do onReady (R2.8): entrada órfã, config.rateLimit em rota, rota de auth sem entrada. */
export function validarTabelaDeRotas(
  rotas: readonly RotaRegistrada[],
  tabela: Readonly<Record<string, EntradaRota>> = TABELA_ROTAS,
): string[] {
  const relevantes = rotas.filter((r) => r.metodo !== 'HEAD' && r.metodo !== 'OPTIONS');
  const existentes = new Set(relevantes.map((r) => chaveDaRota(r.metodo, r.url)));
  const erros: string[] = [];
  for (const chave of Object.keys(tabela)) {
    if (!existentes.has(chave)) erros.push(`entrada sem rota registrada: ${chave}`);
  }
  for (const r of rotas) {
    if (r.temConfigRateLimit) erros.push(`config.rateLimit declarado em ${r.metodo} ${r.url}; use a tabela central (Spec R2.8)`);
  }
  for (const r of relevantes) {
    const chave = chaveDaRota(r.metodo, r.url);
    if (normalizarUrl(r.url).startsWith('/api/auth/') && !tabela[chave]) erros.push(`rota de auth sem entrada explícita: ${chave}`);
  }
  return [...new Set(erros)];
}
```

- [ ] **Step 4:** `npx vitest run src/services/__tests__/rate-limit-policies.test.ts && npx tsc --noEmit -p tsconfig.json`. Expected: PASS; tsc 0. Se a ordem de `aplicados` divergir do teste por causa da ordem de iteração, corrigir o teste para `expect.arrayContaining`, e não o código.

### Task 12: Store multi-chave (R2.1, R2.4, R2.25)

**Files:**
- Modify (reescrever): `BackEnd/src/lib/resilient-rate-limit-store.ts`. A classe `ResilientRateLimitStore` sai junto com o plugin. A Task 14 troca o uso em `app.ts`.
- Create: `BackEnd/src/lib/__tests__/resilient-rate-limit-store.test.ts`

- [ ] **Step 1: Escrever o teste**

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  env: { RATE_LIMIT_MODE: 'enforce', RATE_LIMIT_REDIS_TIMEOUT_MS: 200, RATE_LIMIT_LOCAL_CACHE_SIZE: 1000 },
  cliente: { eval: vi.fn(), ping: vi.fn(), status: 'ready', once: vi.fn() } as { eval: ReturnType<typeof vi.fn>; ping: ReturnType<typeof vi.fn>; status: string; once: ReturnType<typeof vi.fn> } | null,
  resultado: vi.fn(),
}));
vi.mock('../../config/env.js', () => ({ env: m.env }));
vi.mock('../../config/rate-limit-redis.js', () => ({ get rateLimitRedisClient() { return m.cliente; } }));
vi.mock('../../services/rate-limit-metrics.service.js', () => ({ recordRateLimitStoreResult: m.resultado, registrarLatenciaRedis: vi.fn() }));

async function store() {
  vi.resetModules();
  return import('../resilient-rate-limit-store.js');
}

beforeEach(() => {
  m.env.RATE_LIMIT_MODE = 'enforce';
  m.cliente = { eval: vi.fn(), ping: vi.fn(), status: 'ready', once: vi.fn() };
  m.resultado.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const pedidos = [{ chave: 'cp:rl:v3:a', janelaMs: 60_000 }, { chave: 'cp:rl:v3:b', janelaMs: 900_000 }];

describe('incrementarBaldes', () => {
  it('uma ida ao Redis com todas as chaves e as janelas', async () => {
    m.cliente!.eval.mockResolvedValue([1, 60_000, 7, 1000]);
    const { incrementarBaldes } = await store();
    await expect(incrementarBaldes(pedidos)).resolves.toEqual([{ atual: 1, ttlMs: 60_000 }, { atual: 7, ttlMs: 1000 }]);
    expect(m.cliente!.eval).toHaveBeenCalledTimes(1);
    expect(m.cliente!.eval.mock.calls[0].slice(1)).toEqual([2, 'cp:rl:v3:a', 'cp:rl:v3:b', 60_000, 900_000]);
  });

  it('Redis fora da conexão: memória local por chave, com motivo e log único de transição (D8, R2.25)', async () => {
    m.cliente!.eval.mockRejectedValue(new Error("Stream isn't writeable and enableOfflineQueue options is false"));
    const { incrementarBaldes } = await store();
    await incrementarBaldes(pedidos);
    await expect(incrementarBaldes(pedidos)).resolves.toEqual([
      { atual: 2, ttlMs: expect.any(Number) }, { atual: 2, ttlMs: expect.any(Number) },
    ]);
    expect(m.resultado).toHaveBeenCalledWith({ fallback: true, motivo: 'nao-conectado' });
    expect(console.warn).toHaveBeenCalledTimes(1);
    m.cliente!.eval.mockResolvedValue([3, 100, 3, 100]);
    await incrementarBaldes(pedidos);
    expect(console.info).toHaveBeenCalledTimes(1);
  });

  it('estoura o orçamento por requisição e cai para a memória', async () => {
    vi.useFakeTimers();
    m.cliente!.eval.mockReturnValue(new Promise(() => {}));
    const { incrementarBaldes } = await store();
    const promessa = incrementarBaldes(pedidos);
    await vi.advanceTimersByTimeAsync(200);
    await expect(promessa).resolves.toEqual([{ atual: 1, ttlMs: expect.any(Number) }, { atual: 1, ttlMs: expect.any(Number) }]);
    expect(m.resultado).toHaveBeenCalledWith({ fallback: true, motivo: 'timeout' });
  });

  it('abre o circuito depois de 5 falhas seguidas', async () => {
    m.cliente!.eval.mockRejectedValue(new Error('boom'));
    const { incrementarBaldes } = await store();
    for (let i = 0; i < 5; i++) await incrementarBaldes(pedidos);
    await incrementarBaldes(pedidos);
    expect(m.cliente!.eval).toHaveBeenCalledTimes(5);
    expect(m.resultado).toHaveBeenLastCalledWith({ fallback: true, motivo: 'circuito' });
  });

  it('modo local e ausência de cliente não tocam o Redis', async () => {
    m.env.RATE_LIMIT_MODE = 'local';
    let s = await store();
    await s.incrementarBaldes(pedidos);
    expect(m.resultado).toHaveBeenLastCalledWith({ fallback: true, motivo: 'modo-local' });
    m.env.RATE_LIMIT_MODE = 'enforce';
    m.cliente = null;
    s = await store();
    await s.incrementarBaldes(pedidos);
    expect(m.resultado).toHaveBeenLastCalledWith({ fallback: true, motivo: 'sem-cliente' });
  });

  it('a janela local expira', async () => {
    vi.useFakeTimers();
    m.env.RATE_LIMIT_MODE = 'local';
    const { incrementarBaldes } = await store();
    await incrementarBaldes([pedidos[0]]);
    vi.advanceTimersByTime(60_001);
    await expect(incrementarBaldes([pedidos[0]])).resolves.toEqual([{ atual: 1, ttlMs: 60_000 }]);
  });
});
```

- [ ] **Step 2:** `npx vitest run src/lib/__tests__/resilient-rate-limit-store.test.ts`. Expected: FAIL.

- [ ] **Step 3: Reescrever `resilient-rate-limit-store.ts`**

```ts
import { env } from '../config/env.js';
import { rateLimitRedisClient } from '../config/rate-limit-redis.js';
import { recordRateLimitStoreResult, registrarLatenciaRedis, type MotivoFallback } from '../services/rate-limit-metrics.service.js';

/** Contagem de baldes no Redis do rate limit, com fallback local por instância (Spec D8, R2.4). */
export interface PedidoBalde { chave: string; janelaMs: number }
export interface ResultadoBalde { atual: number; ttlMs: number }

// Janela fixa: INCR em cada chave; a expiração nasce no primeiro incremento (ou é refeita se faltar). Uma ida ao Redis.
const LUA_INCREMENTAR = `
local saida = {}
for i, chave in ipairs(KEYS) do
  local atual = redis.call('INCR', chave)
  local ttl = redis.call('PTTL', chave)
  if atual == 1 or ttl < 0 then
    redis.call('PEXPIRE', chave, ARGV[i])
    ttl = tonumber(ARGV[i])
  end
  saida[#saida + 1] = atual
  saida[#saida + 1] = ttl
end
return saida
`;

type Entrada = { atual: number; expiraEm: number };
const local = new Map<string, Entrada>();

function incrementarLocal(chave: string, janelaMs: number): ResultadoBalde {
  const agora = Date.now();
  let entrada = local.get(chave);
  if (!entrada || entrada.expiraEm <= agora) entrada = { atual: 0, expiraEm: agora + janelaMs };
  entrada.atual += 1;
  local.delete(chave);
  local.set(chave, entrada);
  while (local.size > env.RATE_LIMIT_LOCAL_CACHE_SIZE) {
    const maisAntiga = local.keys().next().value as string | undefined;
    if (!maisAntiga) break;
    local.delete(maisAntiga);
  }
  return { atual: entrada.atual, ttlMs: Math.max(1, entrada.expiraEm - agora) };
}

let falhasSeguidas = 0;
let circuitoAteMs = 0;
let emFallback = false;

function usarLocal(motivo: MotivoFallback): void {
  recordRateLimitStoreResult({ fallback: true, motivo });
  if (emFallback || motivo === 'modo-local' || motivo === 'sem-cliente') return;
  emFallback = true;
  console.warn(`[RateLimit] Redis indisponível (${motivo}); limites na memória local desta instância`);
}

function voltarAoRedis(latencyMs: number): void {
  recordRateLimitStoreResult({ fallback: false, latencyMs });
  if (!emFallback) return;
  emFallback = false;
  console.info('[RateLimit] Redis de volta; limites compartilhados entre as instâncias');
}

type Cliente = NonNullable<typeof rateLimitRedisClient>;

/** Executa no Redis dentro do orçamento por requisição; se não der, executa a versão local. */
export function noRedisOuLocal<T>(remoto: (cliente: Cliente) => Promise<T>, localmente: () => T): Promise<T> {
  if (env.RATE_LIMIT_MODE === 'local') { usarLocal('modo-local'); return Promise.resolve(localmente()); }
  const cliente = rateLimitRedisClient;
  if (!cliente) { usarLocal('sem-cliente'); return Promise.resolve(localmente()); }
  if (circuitoAteMs > Date.now()) { usarLocal('circuito'); return Promise.resolve(localmente()); }

  const inicio = Date.now();
  return new Promise<T>((resolve) => {
    let resolvido = false;
    const falhar = (motivo: MotivoFallback) => {
      if (resolvido) return;
      resolvido = true;
      falhasSeguidas += 1;
      if (falhasSeguidas >= 5) circuitoAteMs = Date.now() + 5_000;
      usarLocal(motivo);
      resolve(localmente());
    };
    // O commandTimeout do cliente só cobre o comando no socket e o handshake (D24); este prazo cobre o ciclo inteiro.
    const prazo = setTimeout(() => falhar('timeout'), env.RATE_LIMIT_REDIS_TIMEOUT_MS);
    prazo.unref();
    remoto(cliente).then(
      (valor) => {
        registrarLatenciaRedis(Date.now() - inicio);
        if (resolvido) return;
        resolvido = true;
        clearTimeout(prazo);
        falhasSeguidas = 0;
        circuitoAteMs = 0;
        voltarAoRedis(Date.now() - inicio);
        resolve(valor);
      },
      (erro: Error) => {
        clearTimeout(prazo);
        falhar(/writeable|closed|not connected/i.test(erro.message) ? 'nao-conectado' : 'erro');
      },
    );
  });
}

export function incrementarBaldes(pedidos: readonly PedidoBalde[]): Promise<ResultadoBalde[]> {
  return noRedisOuLocal(
    async (cliente) => {
      const bruto = (await cliente.eval(
        LUA_INCREMENTAR, pedidos.length, ...pedidos.map((p) => p.chave), ...pedidos.map((p) => p.janelaMs),
      )) as Array<number | string>;
      return pedidos.map((_, i) => ({ atual: Number(bruto[2 * i]), ttlMs: Math.max(1, Number(bruto[2 * i + 1])) }));
    },
    () => pedidos.map((p) => incrementarLocal(p.chave, p.janelaMs)),
  );
}

/** PING para o resumo de subida (R2.23). Espera a conexão ficar pronta por até 2 s. */
export async function pingRedis(): Promise<{ resultado: 'ok' | 'falhou' | 'sem-cliente'; ms?: number }> {
  const cliente = rateLimitRedisClient;
  if (!cliente) return { resultado: 'sem-cliente' };
  const comPrazo = <T>(p: Promise<T>, ms: number) => Promise.race([
    p, new Promise<never>((_, rejeitar) => setTimeout(() => rejeitar(new Error('timeout')), ms).unref()),
  ]);
  try {
    if (cliente.status !== 'ready') await comPrazo(new Promise((ok) => cliente.once('ready', ok)), 2_000);
    const inicio = Date.now();
    await comPrazo(cliente.ping(), 1_000);
    return { resultado: 'ok', ms: Date.now() - inicio };
  } catch {
    return { resultado: 'falhou' };
  }
}
```

- [ ] **Step 4:** `npx vitest run src/lib/__tests__/resilient-rate-limit-store.test.ts`. Expected: PASS. `npx tsc --noEmit` ainda falha em `app.ts`, porque o import de `ResilientRateLimitStore` some; isso é esperado e a Task 14 resolve. Registrar no relatório e não contornar.


### Task 13: Avaliador em preValidation (R2.1 a R2.3, R2.11, R2.13, R2.15)

**Files:**
- Modify (reescrever): `BackEnd/src/services/http-rate-limit.service.ts`
- Modify: `BackEnd/src/services/rate-limit-metrics.service.ts` (contadores por dimensão; o envio ao Redis e o painel ficam na Task 15)
- Modify (reescrever): `BackEnd/src/services/__tests__/http-rate-limit.service.test.ts`

Saem `resolveHttpRateLimitPolicy`, `rateLimitKey`, `normalizedSubject` e o objeto `defaults`. `app.ts` continua quebrado no tsc até a Task 14; isso é esperado.

- [ ] **Step 1: Escrever o teste (substitui o arquivo inteiro)**

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyRequest } from 'fastify';

const ENV_PADRAO = {
  NODE_ENV: 'test', RATE_LIMIT_MODE: 'enforce', RATE_LIMIT_KEY_SECRET: 'segredo-de-teste-do-rate-limit-32-bytes',
  JWT_ACCESS_SECRET: 'x', COOKIE_NAME_ACCESS: 'cp_access', COOKIE_SECURE: false, TRUST_PROXY_HOPS: 1,
  PROXY_CLIENT_IP_SECRET: 'segredo-proxy' as string | undefined, RATE_LIMIT_POLICY_OVERRIDES_JSON: undefined as string | undefined,
};
const m = vi.hoisted(() => ({
  env: {} as Record<string, unknown>,
  contagens: new Map<string, number>(),
  log: vi.fn(), avaliacao: vi.fn(), decisao: vi.fn(),
  ping: vi.fn(async () => ({ resultado: 'ok', ms: 1 })),
}));
vi.mock('../../config/env.js', () => ({ env: m.env }));
vi.mock('../../utils/jwt.js', () => ({
  verifyAccessToken: (t: string) => { if (t.startsWith('ok:')) return { sub: t.slice(3) }; throw new Error('invalido'); },
}));
vi.mock('../security.service.js', () => ({ logSecurityEvent: m.log }));
vi.mock('../rate-limit-metrics.service.js', () => ({ registrarAvaliacao: m.avaliacao, registrarDecisao: m.decisao }));
vi.mock('../../lib/resilient-rate-limit-store.js', () => ({
  pingRedis: m.ping,
  incrementarBaldes: async (pedidos: Array<{ chave: string; janelaMs: number }>) => pedidos.map((p) => {
    const atual = (m.contagens.get(p.chave) ?? 0) + 1;
    m.contagens.set(p.chave, atual);
    return { atual, ttlMs: p.janelaMs };
  }),
}));

async function carregar(ajustes: Partial<typeof ENV_PADRAO> = {}) {
  Object.assign(m.env, ENV_PADRAO, ajustes);
  vi.resetModules();
  return import('../http-rate-limit.service.js');
}

type Origem = 'proxy' | 'internal' | 'direct';
function req(p: {
  metodo?: string; rota?: string; corpo?: unknown; params?: Record<string, unknown>;
  headers?: Record<string, string>; ip?: string; origem?: Origem; cookies?: Record<string, string>;
}): FastifyRequest {
  return {
    method: p.metodo ?? 'POST', url: p.rota ?? '/x', routeOptions: { url: p.rota }, body: p.corpo,
    params: p.params ?? {}, headers: p.headers ?? {}, ip: p.ip ?? '203.0.113.10',
    origemCliente: p.origem ?? 'direct', cookies: p.cookies ?? {},
  } as unknown as FastifyRequest;
}
function resposta() {
  const r = {
    statusCode: 200, headers: {} as Record<string, string>, corpo: undefined as unknown, cookies: new Map<string, string>(),
    code(c: number) { r.statusCode = c; return r; },
    header(k: string, v: string) { r.headers[k] = v; return r; },
    send(b: unknown) { r.corpo = b; return r; },
    setCookie(nome: string, valor: string) { r.cookies.set(nome, valor); return r; },
  };
  return r;
}
type Svc = Awaited<ReturnType<typeof carregar>>;
async function chamar(svc: Svc, request: FastifyRequest) {
  const reply = resposta();
  await svc.ensureRateLimitIdentity(request, reply as never);
  await svc.avaliarRateLimit(request, reply as never);
  return reply;
}
const login = (email: string | undefined, extra: { cpf?: string; ator?: string; ip?: string } = {}) => req({
  rota: '/api/auth/login', corpo: { email, senha: 'x', cpf: extra.cpf },
  headers: { 'x-test-actor': extra.ator ?? 'a1' }, ip: extra.ip,
});

beforeEach(() => {
  m.contagens.clear();
  m.log.mockReset(); m.avaliacao.mockReset(); m.decisao.mockReset();
});

describe('baldes (Spec R2.1, R2.2, R2.11, R2.13)', () => {
  it('login: variar o cpf não muda nenhuma chave, e o sujeito é só o email (aceite F2 a)', async () => {
    const svc = await carregar();
    const baldes = (cpf: string) => {
      const r = login('A@B.com', { cpf });
      r.rateLimitActor = 'anon:1';
      return svc.montarBaldes(r, svc.resolucaoDaRequisicao(r));
    };
    expect(baldes('11111111111').map((b) => b.chave)).toEqual(baldes('22222222222').map((b) => b.chave));
    expect(baldes('1').map((b) => b.dimensao)).toEqual(['actor', 'ip', 'subject.email']);
  });

  it('chave v3 sem dado pessoal', async () => {
    const svc = await carregar();
    const r = login('a@b.com');
    const sujeito = svc.montarBaldes(r, svc.resolucaoDaRequisicao(r)).find((b) => b.dimensao === 'subject.email')!;
    expect(sujeito.chave).toMatch(/^cp:rl:v3:authLogin:subject\.email:[\w-]{43}$/);
    expect(sujeito.chave).not.toContain('a@b.com');
  });

  it('sem email, ou com email vazio, não há balde de sujeito (E4)', async () => {
    const svc = await carregar();
    for (const email of [undefined, '   ']) {
      const r = login(email);
      expect(svc.montarBaldes(r, svc.resolucaoDaRequisicao(r)).map((b) => b.dimensao)).toEqual(['actor', 'ip']);
    }
  });

  it('origem internal não tem balde de ip (aceite F2 f)', async () => {
    const svc = await carregar();
    const r = req({ metodo: 'GET', rota: '/api/eventos/:slug', origem: 'internal' });
    expect(svc.montarBaldes(r, svc.resolucaoDaRequisicao(r))).toEqual([]);
  });

  it('checkout: mesmo pedido com atores diferentes dá chaves diferentes; mesmo ator e pedido, a mesma', async () => {
    const svc = await carregar();
    const chave = (ator: string) => {
      const r = req({ rota: '/api/pedidos/:pedidoId/checkout', params: { pedidoId: 'ped_1' } });
      r.rateLimitActor = ator;
      return svc.montarBaldes(r, svc.resolucaoDaRequisicao(r)).find((b) => b.dimensao === 'order')!.chave;
    };
    expect(chave('user:a')).not.toBe(chave('user:b'));
    expect(chave('user:a')).toBe(chave('user:a'));
  });

  it('PIX e cartão usam o inscricaoId do corpo como recurso', async () => {
    const svc = await carregar();
    for (const rota of ['/api/pagamentos/cartao', '/api/pagamentos/pix']) {
      const chave = (inscricaoId: string) => {
        const r = req({ rota, corpo: { inscricaoId } });
        r.rateLimitActor = 'user:a';
        return svc.montarBaldes(r, svc.resolucaoDaRequisicao(r)).find((b) => b.dimensao === 'order')!.chave;
      };
      expect(chave('insc_1')).not.toBe(chave('insc_2'));
    }
  });
});

describe('avaliação (Spec R2.3, C2)', () => {
  it('a 21ª tentativa com o mesmo email, de atores e IPs diferentes, recebe 429 C2 (aceite F2 c)', async () => {
    const svc = await carregar();
    for (let i = 1; i <= 20; i++) {
      expect((await chamar(svc, login('vitima@x.com', { ator: `a${i}`, ip: `198.51.100.${i}` }))).statusCode).toBe(200);
    }
    const r = await chamar(svc, login('vitima@x.com', { ator: 'a21', ip: '198.51.100.21' }));
    expect(r.statusCode).toBe(429);
    expect(r.headers['Retry-After']).toBe('900');
    expect(r.corpo).toEqual({
      code: 'RATE_LIMITED', error: 'Muitas tentativas. Aguarde antes de tentar novamente.',
      policy: 'authLogin', retryAfterSeconds: 900, requestId: null, statusCode: 429,
    });
    expect(JSON.stringify(r.corpo)).not.toMatch(/subject|email|ip/);
  });

  it('ip em observe conta e registra bloquearia, mas não bloqueia (R2.16)', async () => {
    const svc = await carregar();
    for (let i = 1; i <= 101; i++) {
      expect((await chamar(svc, login(`u${i}@x.com`, { ator: `a${i}` }))).statusCode).toBe(200);
    }
    expect(m.avaliacao).toHaveBeenCalledWith('authLogin', 'ip', 'bloquearia');
    expect(m.log).not.toHaveBeenCalled();
  });

  it('com ip em enforce por override, trocar de ator não escapa do balde de ip (aceite F2 b)', async () => {
    const svc = await carregar({ RATE_LIMIT_POLICY_OVERRIDES_JSON: JSON.stringify({ authLogin: { ip: { mode: 'enforce' } } }) });
    for (let i = 1; i <= 100; i++) await chamar(svc, login(`u${i}@x.com`, { ator: `a${i}` }));
    expect((await chamar(svc, login('outro@x.com', { ator: 'novo' }))).statusCode).toBe(429);
  });

  it('RATE_LIMIT_HIT uma vez por balde por janela, com o padrão da rota e sem dado pessoal', async () => {
    const svc = await carregar();
    for (let i = 1; i <= 23; i++) await chamar(svc, login('vitima@x.com', { ator: `a${i}`, ip: `198.51.100.${i}` }));
    expect(m.log).toHaveBeenCalledTimes(1);
    expect(m.log.mock.calls[0][0]).toMatchObject({
      event: 'RATE_LIMIT_HIT', route: '/api/auth/login', details: { politica: 'authLogin', dimensao: 'subject.email' },
    });
    expect(JSON.stringify(m.log.mock.calls[0][0])).not.toContain('vitima');
    expect(m.decisao).toHaveBeenLastCalledWith('authLogin', expect.stringMatching(/^cp:rl:v3:authLogin:subject\.email:/));
  });

  it('sem PROXY_CLIENT_IP_SECRET, ip em enforce por override é forçado a observe (R2.15)', async () => {
    const svc = await carregar({
      PROXY_CLIENT_IP_SECRET: undefined,
      RATE_LIMIT_POLICY_OVERRIDES_JSON: JSON.stringify({
        authLogin: { ip: { mode: 'enforce' } }, authFailures: { senha: { ip: { mode: 'enforce' } } },
      }),
    });
    expect(svc.CONFIG_RATE_LIMIT.politicas.authLogin.dimensoes.ip?.mode).toBe('observe');
    expect(svc.CONFIG_RATE_LIMIT.falhas.senha.ip.mode).toBe('observe');
    expect(svc.DIMENSOES_FORCADAS).toEqual(['authLogin.ip', 'authFailures.senha.ip']);
  });
});

describe('identidade do ator', () => {
  it('política sem dimensão de ator (defaultRead) não cria cookie nem ator', async () => {
    const svc = await carregar();
    const r = req({ metodo: 'GET', rota: '/api/eventos/:slug' });
    const reply = await chamar(svc, r);
    expect(reply.cookies.size).toBe(0);
    expect(r.rateLimitActor).toBeUndefined();
  });

  it('mutação anônima recebe cookie assinado, e a próxima reaproveita o mesmo ator', async () => {
    const svc = await carregar({ NODE_ENV: 'production' });
    const primeira = req({ rota: '/api/favoritos' });
    const reply = await chamar(svc, primeira);
    const cookie = reply.cookies.get('cp_rl_sid')!;
    expect(cookie).toMatch(/^[0-9a-f-]{36}\.[\w-]{43}$/);
    const segunda = req({ rota: '/api/favoritos', cookies: { cp_rl_sid: cookie } });
    const reply2 = await chamar(svc, segunda);
    expect(reply2.cookies.size).toBe(0);
    expect(segunda.rateLimitActor).toBe(primeira.rateLimitActor);
    const forjado = req({ rota: '/api/favoritos', cookies: { cp_rl_sid: `${cookie.split('.')[0]}.assinatura` } });
    expect((await chamar(svc, forjado)).cookies.size).toBe(1);
  });

  it('JWT válido vira user:<id>; x-test-actor só vale em NODE_ENV=test', async () => {
    let svc = await carregar({ NODE_ENV: 'production' });
    const r = req({ rota: '/api/favoritos', headers: { authorization: 'Bearer ok:u1', 'x-test-actor': 't' } });
    await chamar(svc, r);
    expect(r.rateLimitActor).toBe('user:u1');
    svc = await carregar();
    const t = req({ rota: '/api/favoritos', headers: { 'x-test-actor': 't' } });
    await chamar(svc, t);
    expect(t.rateLimitActor).toBe('test:t');
  });

  it('modo disabled e OPTIONS não avaliam nada', async () => {
    let svc = await carregar({ RATE_LIMIT_MODE: 'disabled' });
    await chamar(svc, login('a@b.com'));
    svc = await carregar();
    await chamar(svc, req({ metodo: 'OPTIONS', rota: '/api/auth/login' }));
    expect(m.contagens.size).toBe(0);
    expect(m.decisao).not.toHaveBeenCalled();
  });
});

describe('fluxos legítimos completos cabem nos tetos (Spec R2.16a)', () => {
  const ator = { 'x-test-actor': 'atleta-1' };
  const passo = (rota: string, corpo: Record<string, unknown> = {}, metodo = 'POST') =>
    req({ metodo, rota, corpo, headers: ator, ip: '198.51.100.50' });

  it('cadastro por e-mail com 409, 2 códigos errados e reenvio, depois desistência para o Google: nenhum 429', async () => {
    const svc = await carregar();
    const fluxo = [
      passo('/api/auth/cadastro', { email: 'ja@existe.com', cpf: '12345678909' }), // 409
      passo('/api/auth/cadastro', { email: 'novo@x.com', cpf: '12345678909' }),
      passo('/api/auth/cadastro/verificar-email', { flowToken: 'f1', codigo: '000000' }),
      passo('/api/auth/cadastro/verificar-email', { flowToken: 'f1', codigo: '111111' }),
      passo('/api/auth/cadastro/reenviar-codigo', { flowToken: 'f1' }),
      passo('/api/auth/cadastro/verificar-email', { flowToken: 'f1', codigo: '222222' }),
      passo('/api/auth/identity/intent', { mode: 'cadastro' }),
      passo('/api/auth/identity/email/request'),
      passo('/api/auth/identity/email/request'),
      passo('/api/auth/identity/email/verify', { codigo: '000000' }),
      passo('/api/auth/identity/email/verify', { codigo: '111111' }),
      passo('/api/auth/identity/email/verify', { codigo: '222222' }),
      passo('/api/auth/identity/complete'),
      passo('/api/auth/completar-cpf', { cpf: '123.456.789-09' }),
    ];
    for (const [i, r] of fluxo.entries()) expect((await chamar(svc, r)).statusCode, `passo ${i + 1}`).toBe(200);
  });

  it('recuperação: 4 pedidos de reset e o pedido de prova do Google; reset com 5 senhas recusadas e 3 magic links', async () => {
    const svc = await carregar();
    const fluxo = [
      ...Array.from({ length: 4 }, () => passo('/api/auth/esqueci-senha', { email: 'a@x.com' })),
      passo('/api/auth/account-proof/request', { identifier: 'a@x.com', purpose: 'GOOGLE_LINK' }),
      ...Array.from({ length: 6 }, () => passo('/api/auth/reset-password', { token: 't1', novaSenha: 'fraca' })),
      ...['m1', 'm2', 'm3'].map((token) => passo('/api/auth/magic-link/consume', { token })),
    ];
    for (const [i, r] of fluxo.entries()) expect((await chamar(svc, r)).statusCode, `passo ${i + 1}`).toBe(200);
  });

  it('operador de PDV valida 100 e-mails diferentes em 15 min sem 429 (authLookup por operador)', async () => {
    const svc = await carregar();
    for (let i = 0; i < 100; i++) {
      const r = req({ rota: '/api/auth/email/validate', corpo: { email: `atleta${i}@x.com` }, headers: { 'x-test-actor': 'operador-pdv' } });
      expect((await chamar(svc, r)).statusCode, `e-mail ${i + 1}`).toBe(200);
    }
  });
});
```

Toda nova rota de auth deve entrar no teste "fluxos legítimos" com o seu fluxo, se ela estender um fluxo existente.

Em `BackEnd/src/services/__tests__/rate-limit-metrics.service.test.ts` (criado na Task 4), acrescentar:
```ts
describe('contadores por dimensão (Spec R2.24)', () => {
  it('agrega verificadas, bloqueadas e bloqueariam por política e dimensão; a decisão alimenta a tabela por política', async () => {
    const metricas = await import('../rate-limit-metrics.service.js');
    metricas.registrarAvaliacao('authLogin', 'ip', 'bloquearia');
    metricas.registrarAvaliacao('authLogin', 'ip', 'permitido');
    metricas.registrarAvaliacao('authLogin', 'subject.email', 'bloqueado');
    metricas.registrarDecisao('authLogin', 'cp:rl:v3:authLogin:subject.email:x');
    metricas.registrarDecisao('authLogin', undefined);
    const s = metricas.getRateLimitMetricsSnapshot();
    expect(s.dimensoes).toEqual(expect.arrayContaining([
      { policy: 'authLogin', dimensao: 'ip', verificadas: 2, bloqueadas: 0, bloqueariam: 1 },
      { policy: 'authLogin', dimensao: 'subject.email', verificadas: 1, bloqueadas: 1, bloqueariam: 0 },
    ]));
    expect(s.policies.find((p) => p.policy === 'authLogin')).toMatchObject({ checked: 2, allowed: 1, blocked: 1, distinctBlockedActors: 1 });
  });
});
```
Se o arquivo isolar o módulo com `vi.resetModules()` no `beforeEach`, seguir o mesmo padrão. Não compartilhar estado com os testes da Task 4.

- [ ] **Step 2:** `npx vitest run src/services/__tests__/http-rate-limit.service.test.ts src/services/__tests__/rate-limit-metrics.service.test.ts`. Expected: FAIL (exports inexistentes).

- [ ] **Step 3: Métricas por dimensão em `rate-limit-metrics.service.ts`**

Acrescentar:
```ts
export type ResultadoAvaliacao = 'permitido' | 'bloqueado' | 'bloquearia';
type ContadoresDimensao = { verificadas: number; bloqueadas: number; bloqueariam: number };
const dimensoesTotais = new Map<string, ContadoresDimensao>();
const dimensoesPendentes = new Map<string, ContadoresDimensao>();

function contadoresDe(mapa: Map<string, ContadoresDimensao>, chave: string): ContadoresDimensao {
  let c = mapa.get(chave);
  if (!c) { c = { verificadas: 0, bloqueadas: 0, bloqueariam: 0 }; mapa.set(chave, c); }
  return c;
}

/** Um registro por balde avaliado (R2.24). "bloquearia" é o excesso num balde em observe. */
export function registrarAvaliacao(politica: string, dimensao: string, resultado: ResultadoAvaliacao): void {
  for (const mapa of [dimensoesTotais, dimensoesPendentes]) {
    const c = contadoresDe(mapa, `${politica}|${dimensao}`);
    c.verificadas += 1;
    if (resultado === 'bloqueado') c.bloqueadas += 1;
    if (resultado === 'bloquearia') c.bloqueariam += 1;
  }
}

/** Um registro por requisição avaliada; chaveBloqueada (já em HMAC) alimenta o total de atores distintos bloqueados. */
export function registrarDecisao(politica: string, chaveBloqueada: string | undefined): void {
  for (const map of [totals, pending]) {
    const counters = get(map, politica);
    counters.checked += 1;
    counters[chaveBloqueada ? 'blocked' : 'allowed'] += 1;
  }
  if (!chaveBloqueada) return;
  let set = actors.get(politica);
  if (!set) { set = new Set(); actors.set(politica, set); }
  if (set.size < 50_000) set.add(chaveBloqueada);
}
```
No `return` do snapshot, acrescentar:
```ts
    dimensoes: [...dimensoesTotais.entries()].map(([chave, c]) => {
      const [policy, dimensao] = chave.split('|');
      return { policy, dimensao, ...c };
    }),
```
`recordRateLimitDecision` continua no arquivo até a Task 14, porque `app.ts` ainda o importa. `dimensoesPendentes` é consumido pelo envio ao Redis na Task 15.

- [ ] **Step 4: Reescrever `http-rate-limit.service.ts`**

```ts
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../config/env.js';
import { incrementarBaldes } from '../lib/resilient-rate-limit-store.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { registrarAvaliacao, registrarDecisao, type ResultadoAvaliacao } from './rate-limit-metrics.service.js';
import {
  montarConfig, normalizarSujeito, resolverPolitica,
  type ConfigRateLimit, type Dimensao, type Limite, type Resolucao,
} from './rate-limit-policies.js';
import { logSecurityEvent } from './security.service.js';

/**
 * Rate limit HTTP por baldes (Spec F2.1): identifica o ator, monta os baldes da política da rota
 * e os incrementa numa ida ao Redis. O que é limitado e quanto fica em rate-limit-policies.ts.
 */
declare module 'fastify' {
  interface FastifyRequest {
    rateLimitActor?: string;
    rateLimitResolucao?: Resolucao;
  }
}

/** R2.15: sem o segredo do proxy nenhuma dimensão de IP bloqueia. Devolve o que foi forçado (resumo de subida). */
export function forcarIpEmObserve(config: ConfigRateLimit): string[] {
  const forcadas: string[] = [];
  for (const politica of Object.values(config.politicas)) {
    const ip = politica.dimensoes.ip;
    if (ip?.mode !== 'enforce') continue;
    politica.dimensoes.ip = { ...ip, mode: 'observe' };
    forcadas.push(`${politica.id}.ip`);
  }
  for (const [escopo, chaves] of Object.entries(config.falhas)) {
    if (chaves.ip.mode !== 'enforce') continue;
    chaves.ip = { ...chaves.ip, mode: 'observe' };
    forcadas.push(`authFailures.${escopo}.ip`);
  }
  return forcadas;
}

/** Configuração efetiva, montada uma vez: override inválido impede a subida (C3). */
export const CONFIG_RATE_LIMIT: ConfigRateLimit = montarConfig(env.RATE_LIMIT_POLICY_OVERRIDES_JSON);
export const DIMENSOES_FORCADAS: readonly string[] = env.PROXY_CLIENT_IP_SECRET ? [] : forcarIpEmObserve(CONFIG_RATE_LIMIT);

export function resolucaoDaRequisicao(request: FastifyRequest): Resolucao {
  request.rateLimitResolucao ??= resolverPolitica(CONFIG_RATE_LIMIT, request.method, request.routeOptions.url);
  return request.rateLimitResolucao;
}

function avaliavel(request: FastifyRequest): boolean {
  return env.RATE_LIMIT_MODE !== 'disabled' && request.method !== 'OPTIONS';
}

/** HMAC das chaves de rate limit; nenhum valor de ator, IP ou sujeito vai em claro ao Redis (R2.2). */
export function hmacDoRateLimit(valor: string): string {
  return createHmac('sha256', env.RATE_LIMIT_KEY_SECRET ?? env.JWT_ACCESS_SECRET).update(valor).digest('base64url');
}

function assinaturaDoCookie(id: string): string {
  return hmacDoRateLimit(`anon:${id}`);
}

function cookieAnonimoValido(valor?: string): string | null {
  if (!valor) return null;
  const [id, assinatura] = valor.split('.');
  if (!id || !assinatura) return null;
  const recebida = Buffer.from(assinatura);
  const esperada = Buffer.from(assinaturaDoCookie(id));
  if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) return null;
  return id;
}

const DIMENSOES_COM_ATOR: readonly Dimensao[] = ['actor', 'order', 'payment', 'event'];

/** Primeiro preValidation: identifica o ator só quando a política o usa (o cookie anônimo nasce só aí). */
export async function ensureRateLimitIdentity(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!avaliavel(request)) return;
  const { politica } = resolucaoDaRequisicao(request);
  if (!DIMENSOES_COM_ATOR.some((d) => politica.dimensoes[d])) return;
  if (env.NODE_ENV === 'test' && typeof request.headers['x-test-actor'] === 'string') {
    request.rateLimitActor = `test:${request.headers['x-test-actor']}`;
    return;
  }
  const token = request.cookies?.[env.COOKIE_NAME_ACCESS] ?? request.headers.authorization?.split(' ')[1];
  if (token) {
    try {
      request.rateLimitActor = `user:${verifyAccessToken(token).sub}`;
      return;
    } catch { /* token inválido ou expirado: segue como anônimo */ }
  }
  let id = cookieAnonimoValido(request.cookies?.cp_rl_sid);
  if (!id) {
    id = randomUUID();
    reply.setCookie('cp_rl_sid', `${id}.${assinaturaDoCookie(id)}`, {
      path: '/', httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'lax', maxAge: 30 * 24 * 60 * 60,
    });
  }
  request.rateLimitActor = `anon:${id}`;
}

export interface Balde { dimensao: string; limite: Limite; chave: string }

function comoObjeto(valor: unknown): Record<string, unknown> {
  return valor !== null && typeof valor === 'object' ? (valor as Record<string, unknown>) : {};
}

/** Mesmos campos do resolvedor anterior (paridade): parâmetro da rota, senão corpo. */
function recurso(request: FastifyRequest, tipo: 'order' | 'payment' | 'event'): string {
  const params = comoObjeto(request.params);
  const corpo = comoObjeto(request.body);
  if (tipo === 'order') return String(params.pedidoId ?? corpo.pedidoId ?? corpo.inscricaoId ?? 'none');
  if (tipo === 'payment') return String(params.id ?? corpo.pagamentoId ?? 'none');
  return String(params.eventoId ?? params.id ?? corpo.eventoId ?? 'none');
}

/** Baldes ativos da requisição (R2.1). ip é pulado em origem internal (R2.13); sujeito, um balde por campo (R2.11). */
export function montarBaldes(request: FastifyRequest, { politica, entrada }: Resolucao): Balde[] {
  const ator = request.rateLimitActor ?? 'anonymous';
  const baldes: Balde[] = [];
  const incluir = (dimensao: string, limite: Limite, valor: string) => {
    baldes.push({ dimensao, limite, chave: `cp:rl:v3:${politica.id}:${dimensao}:${hmacDoRateLimit(valor)}` });
  };
  for (const [dimensao, limite] of Object.entries(politica.dimensoes) as Array<[Dimensao, Limite]>) {
    if (dimensao === 'actor') incluir('actor', limite, ator);
    else if (dimensao === 'ip') {
      if (request.origemCliente !== 'internal') incluir('ip', limite, request.ip);
    } else if (dimensao === 'subject') {
      const corpo = comoObjeto(request.body);
      for (const campo of entrada?.subjectFields ?? []) {
        const valor = normalizarSujeito(campo, corpo[campo]);
        if (valor !== null) incluir(`subject.${campo}`, limite, `${campo}:${valor}`);
      }
    } else if (dimensao === 'provider') incluir('provider', limite, String(request.headers['user-agent'] ?? 'unknown'));
    else incluir(dimensao, limite, `${ator}:${recurso(request, dimensao)}`);
  }
  return baldes;
}

/** Segundo preValidation: incrementa todos os baldes numa ida ao store e decide (R2.3, C2). */
export async function avaliarRateLimit(request: FastifyRequest, reply: FastifyReply) {
  if (!avaliavel(request)) return;
  const resolucao = resolucaoDaRequisicao(request);
  const baldes = montarBaldes(request, resolucao);
  if (baldes.length === 0) return;
  const politica = resolucao.politica.id;
  const contagens = await incrementarBaldes(baldes.map((b) => ({ chave: b.chave, janelaMs: b.limite.windowMs })));

  let maiorTtlMs = 0;
  let chaveBloqueada: string | undefined;
  baldes.forEach((balde, i) => {
    const { atual, ttlMs } = contagens[i];
    const resultado: ResultadoAvaliacao = atual <= balde.limite.max
      ? 'permitido'
      : balde.limite.mode === 'enforce' ? 'bloqueado' : 'bloquearia';
    registrarAvaliacao(politica, balde.dimensao, resultado);
    if (resultado !== 'bloqueado') return;
    maiorTtlMs = Math.max(maiorTtlMs, ttlMs);
    chaveBloqueada ??= balde.chave;
    // Um evento por balde por janela (o primeiro excesso); os seguintes ficam só nas métricas.
    if (atual === balde.limite.max + 1) {
      logSecurityEvent({
        event: 'RATE_LIMIT_HIT', ip: request.ip, userAgent: request.headers['user-agent'],
        route: request.routeOptions.url ?? request.url, details: { politica, dimensao: balde.dimensao },
      });
    }
  });
  registrarDecisao(politica, chaveBloqueada);
  if (!chaveBloqueada) return;

  // C2: a resposta não diz qual dimensão estourou.
  const retryAfterSeconds = Math.max(1, Math.ceil(maiorTtlMs / 1000));
  return reply.code(429).header('Retry-After', String(retryAfterSeconds)).send({
    code: 'RATE_LIMITED',
    error: 'Muitas tentativas. Aguarde antes de tentar novamente.',
    policy: politica,
    retryAfterSeconds,
    requestId: (request as { requestId?: string }).requestId ?? null,
    statusCode: 429,
  });
}
```

- [ ] **Step 5:** `npx vitest run src/services/__tests__/http-rate-limit.service.test.ts src/services/__tests__/rate-limit-metrics.service.test.ts src/services/__tests__/rate-limit-policies.test.ts`. Expected: PASS. `npx tsc --noEmit` falha só em `app.ts`, nos imports removidos. Se aparecer outro erro, registrar no relatório.

### Task 14: Ligação no `app.ts`, validação no `onReady` e remoções (R2.5, R2.8 a R2.10, R2.23)

**Files:**
- Modify: `BackEnd/src/services/http-rate-limit.service.ts` (coletor e resumo)
- Modify: `BackEnd/src/app.ts:4,11-13,128-162`
- Modify: `BackEnd/src/services/rate-limit-metrics.service.ts` (sai `recordRateLimitDecision`)
- Modify: `BackEnd/src/config/env.ts:152-155` (saem `FORGOT_*` e `RESET_*`)
- Modify: todo arquivo com `config.rateLimit` (lista no Step 5)
- Modify: `BackEnd/package.json` e `package-lock.json` (`npm uninstall @fastify/rate-limit`)
- Test: `BackEnd/src/services/__tests__/http-rate-limit.service.test.ts`

- [ ] **Step 1: Teste do coletor e do resumo (acrescentar ao arquivo da Task 13)**

```ts
describe('coletor de rotas e resumo de subida (Spec R2.8, R2.23)', () => {
  it('coleta cada método e detecta config.rateLimit, inclusive false', async () => {
    const svc = await carregar();
    svc.coletarRota({ method: ['GET', 'HEAD'], url: '/api/auth/me', config: {} });
    svc.coletarRota({ method: 'POST', url: '/api/webhooks/whatsapp/:secret', config: { rateLimit: false } });
    expect(svc.rotasColetadas()).toEqual([
      { metodo: 'GET', url: '/api/auth/me', temConfigRateLimit: false },
      { metodo: 'HEAD', url: '/api/auth/me', temConfigRateLimit: false },
      { metodo: 'POST', url: '/api/webhooks/whatsapp/:secret', temConfigRateLimit: true },
    ]);
  });

  it('resumo não expõe segredo, conta rotas por política e lista as forçadas', async () => {
    const svc = await carregar({ PROXY_CLIENT_IP_SECRET: undefined });
    svc.coletarRota({ method: ['GET', 'HEAD'], url: '/api/auth/me' });
    svc.coletarRota({ method: 'POST', url: '/api/auth/login' });
    const resumo = await svc.resumoDeSubida();
    expect(resumo).toMatchObject({
      evento: 'rate-limit-subida', modo: 'enforce', redis: { resultado: 'ok' }, segredoProxy: 'nao',
      trustProxyHops: 1, rotasPorPolitica: { defaultRead: 1, authLogin: 1 },
    });
    expect(resumo.forcadasObserve).toEqual([]); // nenhuma dimensão ip em enforce nos padrões (E3)
    expect(resumo.avisos).toContain('PROXY_CLIENT_IP_SECRET ausente: dimensões de IP não bloqueiam (Spec R2.15)');
    expect(resumo.politicasSemRota).toContain('mfa');
    expect(JSON.stringify(resumo)).not.toContain('segredo-proxy');
  });
});
```

- [ ] **Step 2:** rodar o teste. Expected: FAIL.

- [ ] **Step 3: Coletor e resumo em `http-rate-limit.service.ts`**

Acrescentar `pingRedis` ao import do store e `type RotaRegistrada` ao import de `rate-limit-policies.js`. Depois:
```ts
const rotas: RotaRegistrada[] = [];

/** onRoute: só coleta, para a validação do onReady (R2.8). Não altera a rota. */
export function coletarRota(rota: { method: string | readonly string[]; url: string; config?: unknown }): void {
  const temConfigRateLimit = typeof rota.config === 'object' && rota.config !== null && 'rateLimit' in rota.config;
  for (const metodo of [rota.method].flat()) rotas.push({ metodo, url: rota.url, temConfigRateLimit });
}

export function rotasColetadas(): readonly RotaRegistrada[] {
  return rotas;
}

/** Uma linha estruturada na subida (R2.23). Nunca inclui o valor de segredos. */
export async function resumoDeSubida() {
  const rotasPorPolitica: Record<string, number> = {};
  for (const r of rotas) {
    if (r.metodo === 'HEAD' || r.metodo === 'OPTIONS') continue;
    const id = resolverPolitica(CONFIG_RATE_LIMIT, r.metodo, r.url).politica.id;
    rotasPorPolitica[id] = (rotasPorPolitica[id] ?? 0) + 1;
  }
  const politicas = Object.values(CONFIG_RATE_LIMIT.politicas);
  const segredoProxy = env.PROXY_CLIENT_IP_SECRET ? 'sim' : 'nao';
  return {
    evento: 'rate-limit-subida',
    modo: env.RATE_LIMIT_MODE,
    redis: await pingRedis(),
    segredoProxy,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    overrides: CONFIG_RATE_LIMIT.aplicados,
    avisos: [
      ...CONFIG_RATE_LIMIT.avisos,
      ...(segredoProxy === 'nao' ? ['PROXY_CLIENT_IP_SECRET ausente: dimensões de IP não bloqueiam (Spec R2.15)'] : []),
    ],
    forcadasObserve: DIMENSOES_FORCADAS,
    dimensoesEmObserve: politicas.flatMap((p) => Object.entries(p.dimensoes)
      .filter(([, limite]) => limite.mode === 'observe').map(([d]) => `${p.id}.${d}`)).length,
    rotasPorPolitica,
    // R2.8: política sem rota sai e vai para o fechamento do Plan; mfa é a exceção (rotas no Plan 4).
    politicasSemRota: politicas.map((p) => p.id).filter((id) => !rotasPorPolitica[id]),
  };
}
```

- [ ] **Step 4: `app.ts`**
  - Remover as linhas 4 (`import rateLimit`), 11 (`ResilientRateLimitStore`) e 13 (`recordRateLimitDecision`).
  - Linha 12 passa a ser: `import { avaliarRateLimit, coletarRota, ensureRateLimitIdentity, resumoDeSubida, rotasColetadas } from './services/http-rate-limit.service.js';`
  - Acrescentar `import { validarTabelaDeRotas } from './services/rate-limit-policies.js';`.
  - Substituir as linhas 128 a 162, do comentário "As politicas antigas..." até o fim do `if (env.NODE_ENV === 'test')`, por:

```ts
// Rate limit (Spec F2): a tabela central é a única fonte de limites. O onRoute só coleta as rotas
// para a validação do onReady; config.rateLimit em rota impede a subida (R2.8).
app.addHook('onRoute', coletarRota);
app.addHook('preValidation', ensureRateLimitIdentity);
app.addHook('preValidation', avaliarRateLimit);
app.addHook('onReady', async () => {
  const erros = validarTabelaDeRotas(rotasColetadas());
  if (erros.length > 0) throw new Error(`Tabela de rate limit inválida (Spec R2.8):\n- ${erros.join('\n- ')}`);
  // O PING pode levar até 3 s; o resumo não atrasa a subida.
  void resumoDeSubida().then((resumo) => console.info(JSON.stringify(resumo)));
});

if (env.NODE_ENV === 'test') {
  // Rota de carga e de integração do rate limit (k6 e Task 16): política defaultMutation.
  app.register(async (testApp) => {
    testApp.post('/api/test-support/rate-limit', async () => ({ ok: true }));
  });
}
```
Os hooks precisam ficar **antes** de qualquer `app.register` de rotas, como hoje. Não mudar a posição.

- [ ] **Step 5: Remover os `config.rateLimit` (R2.9), as envs (R2.10) e o plugin (R2.5)**

Remover cada `config: { rateLimit: ... }`. Quando `config` ficar vazio, remover a chave inteira. Se um import de `env` ficar sem uso, remover também. O destino de cada um vai para o relatório e para o fechamento do Plan:

| Rota | Declarado (nunca efetivo desde 27/07) | Efetivo antes, depois | Destino |
|---|---|---|---|
| POST `/api/auth/email/validate` | 30/1m | authLookup, igual (agora com balde por `email`) | cai; tabela |
| POST `/api/auth/cadastro` | 10/15m | authSignup 5/15m, igual (agora `email` e `cpf`) | cai; tabela |
| POST `/api/auth/verificar-cpf`, `/verificar-senha` (se ainda houver config depois da Etapa 2) | 20/15m | authLookup (410) | cai; tabela |
| POST `/api/auth/refresh` | 30/15m | authRefresh 60/15m, igual | cai; tabela |
| POST `/api/auth/esqueci-senha` | `FORGOT_*` 5/15m | defaultMutation; depois authRecovery 5/15m por `email` | migra para a tabela (authRecovery) |
| POST `/api/auth/reset-password`, `/reset-email` | `RESET_*` 10/15m | authReset 10/15m, igual (agora por `token`) | migra para a tabela (authReset) |
| `esqueci-senha-cpf.legacy.routes.ts` (não registrado) | `FORGOT_*` | nenhum | remover a config (senão o tsc quebra sem as envs) |
| POST `/api/enriquecimento/cpf-conta`, `/cpf-publico` | 20/5m, 3/5m | defaultMutation; depois authLookup (410) | cai; tabela |
| POST `/api/bug-reports` | 5/1m | bugReport 5/10m, igual | cai |
| GET `/api/eventos/:slug/tracking-config` | 120/1m | nenhum; depois defaultRead (observe) | cai |
| `/api/filas/*` (4 rotas, funcionalidade desligada) | 100, 30, 10, 10 /1m | defaultRead e defaultMutation | cai |
| POST `/api/inscricoes/cortesia/pesquisar`, `/cortesia/vincular` | 10/1m | defaultMutation 60/1m, igual | cai; **candidata** (O8) |
| POST `/api/inscricoes/:id/transferir` (admin) | 5/1m | defaultMutation 60/1m, igual | cai; **candidata** (O8) |
| POST `/api/meia-entrada/comprovantes` | 10/1m | defaultMutation 60/1m, igual | cai; **candidata** (O8) |
| POST `/api/pedidos/:pedidoId/opcoes-parcelamento`, `/retomar` | 15/1m, 20/1m | orderMutation 30/1m, igual | cai |
| POST `/api/pedidos/:pedidoId/cortesia/reconhecer`, `/cortesia`, `/finalizar-cortesia` | 12, 10, 5 /1m | orderMutation 30/1m, igual | cai; **candidata a cupomTentativa** (decisão do Pedro) |
| POST `/api/pedidos/:pedidoId/checkout` | 5/1m | checkout 6/5m, igual | cai |
| POST `/api/pedidos/conferir-selecao`, `/vincular` | 60/1m, 20/1m | orderMutation 30/1m, igual | cai |
| POST `/api/webhooks/mercadopago`, `/asaas` | 300/1m | webhook 20000/1m por user-agent, igual | cai |
| POST `/api/webhooks/whatsapp/:secret` | `false` (efetivo: sem limite) | sem limite; depois webhook 20.000/1m por user-agent | **mudança intencional**; entrada explícita (Task 11) |
| GET `/api/eventos/:eventoId/lotes/stream` | 20/1m | sseReconnect 12/1m, igual | cai; entrada explícita |
| `/api/admin/meta-integrations/*` | 30/1m, 5/1m | adminRead 120/1m, adminMutation 30/1m, igual | cai |

Também:
- em `auth.routes.ts`, atualizar os comentários acima de `/esqueci-senha` ("Rate limit por IP (5/15min) + por email (3/15min)") e de `/reset-password` para "Limites na tabela central (rate-limit-policies.ts, authRecovery)" e "(…, authReset)";
- em `env.ts`, remover `FORGOT_RATE_LIMIT_MAX`, `FORGOT_RATE_LIMIT_WINDOW_MIN`, `RESET_RATE_LIMIT_MAX` e `RESET_RATE_LIMIT_WINDOW_MIN`;
- em `rate-limit-metrics.service.ts`, remover `recordRateLimitDecision`, o tipo `Outcome` e o import de `FastifyRequest`, se ficarem sem uso;
- rodar `npm uninstall @fastify/rate-limit` em `BackEnd/`.

- [ ] **Step 6: Verificar**

```bash
cd BackEnd
npx tsc --noEmit -p tsconfig.json
grep -rnE "rateLimit:\s*(\{|false)|FORGOT_RATE|RESET_RATE|@fastify/rate-limit|resolveHttpRateLimitPolicy|rateLimitKey|recordRateLimitDecision|ResilientRateLimitStore" src package.json
npx vitest run src/services/__tests__/http-rate-limit.service.test.ts
npm test
```
Expected:
- tsc 0. Sem o plugin, um `rateLimit` esquecido em `config` vira erro de tipo, e isso também serve de guarda.
- grep vazio.
- PASS; `npm test` com 683 testes mais os novos, verde.

Se algum teste antigo depender de `resolveHttpRateLimitPolicy`, ele já foi substituído na Task 13. Qualquer outro teste quebrado vai para o relatório.


### Task 15: Métricas por dimensão no Redis e no painel (R2.24, aceite F2 j)

**Files:**
- Modify: `BackEnd/src/services/rate-limit-metrics.service.ts` (função `flush`)
- Modify: `BackEnd/src/services/__tests__/rate-limit-metrics.service.test.ts`
- Modify: `frontEnd/src/app/dev/performance/page.tsx` (tipo `rateLimit` e bloco "Rate limit individual")

Retenção de 15 dias: o O8 lê até 14 dias de "bloquearia" antes de passar as dimensões de fora da auth para enforce.

- [ ] **Step 1: Teste do envio**

```ts
describe('envio das dimensões ao Redis (Spec R2.24)', () => {
  it('grava por minuto, política e dimensão, com 15 dias, e reenvia se o pipeline falhar', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    const chamadas: unknown[][] = [];
    const exec = vi.fn().mockRejectedValueOnce(new Error('fora')).mockResolvedValue([]);
    const pipeline = new Proxy({}, { get: (_, nome) => nome === 'exec' ? exec : (...args: unknown[]) => { chamadas.push([nome, ...args]); } });
    vi.doMock('../../config/rate-limit-redis.js', () => ({ rateLimitRedisClient: { pipeline: () => pipeline, on: vi.fn() } }));
    const metricas = await import('../rate-limit-metrics.service.js');
    metricas.registrarAvaliacao('authLogin', 'ip', 'bloquearia');

    await vi.advanceTimersByTimeAsync(10_000); // 1º envio falha
    chamadas.length = 0;
    await vi.advanceTimersByTimeAsync(10_000); // reenvio
    const chave = (chamadas.find((c) => c[0] === 'hincrby' && c[2] === 'bloqueariam') ?? [])[1] as string;
    expect(chave).toMatch(/^cp:rl:metrics:\d+:authLogin:dim:ip$/);
    expect(chamadas).toContainEqual(['hincrby', chave, 'bloqueariam', 1]);
    expect(chamadas).toContainEqual(['hincrby', chave, 'verificadas', 1]);
    expect(chamadas).toContainEqual(['expire', chave, 15 * 24 * 60 * 60]);
    vi.doUnmock('../../config/rate-limit-redis.js');
    vi.useRealTimers();
  });
});
```
Se o arquivo da Task 4 já simula `rate-limit-redis.js` de outro jeito, adaptar o mock ao padrão dele, mantendo as mesmas asserções.

- [ ] **Step 2:** `npx vitest run src/services/__tests__/rate-limit-metrics.service.test.ts`. Expected: FAIL (nada gravado em `:dim:`).

- [ ] **Step 3: Implementar em `flush()`**

Trocar a primeira linha por:
```ts
  if (!rateLimitRedisClient || (pending.size === 0 && dimensoesPendentes.size === 0)) return;
```
Logo depois de `actors.clear();`:
```ts
  const dimensoesSnapshot = [...dimensoesPendentes.entries()];
  dimensoesPendentes.clear();
```
Depois do laço `for (const [policy, values] of actorSnapshot)`:
```ts
  // Retenção de 15 dias: o O8 avalia até 14 dias de "bloquearia" (scripts/rate-limit-metricas.mjs).
  for (const [chave, c] of dimensoesSnapshot) {
    const [politica, dimensao] = chave.split('|');
    const key = `cp:rl:metrics:${minute}:${politica}:dim:${dimensao}`;
    pipeline.hincrby(key, 'verificadas', c.verificadas);
    pipeline.hincrby(key, 'bloqueadas', c.bloqueadas);
    pipeline.hincrby(key, 'bloqueariam', c.bloqueariam);
    pipeline.expire(key, 15 * 24 * 60 * 60);
  }
```
No `catch`, depois do laço que devolve os contadores de política:
```ts
    for (const [chave, c] of dimensoesSnapshot) {
      const alvo = contadoresDe(dimensoesPendentes, chave);
      alvo.verificadas += c.verificadas;
      alvo.bloqueadas += c.bloqueadas;
      alvo.bloqueariam += c.bloqueariam;
    }
```

- [ ] **Step 4: Painel**

No tipo `rateLimit` (é opcional, porque o frontend pode subir antes do backend):
```ts
    dimensoes?: Array<{ policy: string; dimensao: string; verificadas: number; bloqueadas: number; bloqueariam: number }>;
```
Depois da `div` da tabela de políticas, ainda dentro do bloco "Rate limit individual":
```tsx
            {data.rateLimit.dimensoes && data.rateLimit.dimensoes.length > 0 && (
              <div className="mt-3 overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
                <table className="w-full text-sm">
                  <caption className="px-4 pt-3 text-left text-xs uppercase tracking-wider text-slate-500">
                    Por dimensão, nesta instância. Bloqueariam = excesso em dimensão observada, sem bloquear.
                  </caption>
                  <thead><tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                    <th scope="col" className="px-4 py-3 text-left">Politica</th>
                    <th scope="col" className="px-4 py-3 text-left">Dimensao</th>
                    <th scope="col" className="px-4 py-3 text-right">Verificadas</th>
                    <th scope="col" className="px-4 py-3 text-right">Bloqueadas</th>
                    <th scope="col" className="px-4 py-3 text-right">Bloqueariam</th>
                  </tr></thead>
                  <tbody>{[...data.rateLimit.dimensoes]
                    .sort((a, b) => b.bloqueariam - a.bloqueariam || b.bloqueadas - a.bloqueadas || b.verificadas - a.verificadas)
                    .map((item) => (
                      <tr key={`${item.policy}:${item.dimensao}`} className="border-b border-slate-800/50">
                        <td className="px-4 py-3 font-mono text-cyan-300">{item.policy}</td>
                        <td className="px-4 py-3 font-mono text-slate-300">{item.dimensao}</td>
                        <td className="px-4 py-3 text-right text-slate-300">{item.verificadas}</td>
                        <td className="px-4 py-3 text-right text-red-400">{item.bloqueadas}</td>
                        <td className="px-4 py-3 text-right text-yellow-400">{item.bloqueariam}</td>
                      </tr>
                    ))}</tbody>
                </table>
              </div>
            )}
```
Uma tabela nativa, com classes estáticas e o mesmo padrão visual da tabela de políticas. São cerca de 60 linhas no máximo, por política e dimensão, e não há interação, animação nem custo relevante de render.

- [ ] **Step 5:**
  - Backend: `npx vitest run src/services/__tests__/rate-limit-metrics.service.test.ts && npx tsc --noEmit -p tsconfig.json`.
  - Frontend: `npx tsc --noEmit && npx eslint src/app/dev/performance/page.tsx`.

  Expected: PASS, tsc 0 e nenhum erro novo de lint no arquivo.

### Task 16: Integração em Docker (aceites F2 c, f, g, h; R2.5)

**Files:**
- Modify: `docker-compose.yml` (âncora `&backend-test-env`)
- Create: `BackEnd/src/services/__tests__/rate-limit.integration.test.ts`
- Create: `BackEnd/src/services/__tests__/rate-limit-paridade.integration.test.ts`

- [ ] **Step 1: Segredo do proxy no ambiente de teste**

Em `docker-compose.yml`, na âncora, logo depois de `RATE_LIMIT_KEY_SECRET`:
```yaml
  PROXY_CLIENT_IP_SECRET: docker-test-proxy-client-ip-secret-48-bytes-minimum
```
Sem ele, R2.15 forçaria tudo a observe e o teste de `internal` seria pulado.

- [ ] **Step 2: `rate-limit.integration.test.ts`**

```ts
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { app } from '../../app.js';
import { disconnectDatabase } from '../../config/database.js';
import { rateLimitRedisClient } from '../../config/rate-limit-redis.js';
import { getRateLimitMetricsSnapshot } from '../rate-limit-metrics.service.js';

// Avaliador multi-balde com o app completo e o Redis do ambiente de teste (Spec F2.1).
// O IP do cliente vem de X-Real-Ip (origem direct, Spec R2.12). Cada execução usa atores, IPs e
// e-mails próprios, porque os contadores ficam no Redis entre execuções.
const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
const run = randomBytes(3).toString('hex');
const ip = (n: number) => `10.${parseInt(run.slice(0, 2), 16)}.${parseInt(run.slice(2, 4), 16)}.${n}`;
const base = { host: 'localhost:4000', origin: 'http://localhost:3000' };

function post(url: string, ator: string, ipCliente: string, payload: unknown = {}) {
  return app.inject({ method: 'POST', url, payload: payload as never,
    headers: { ...base, 'x-test-actor': `${run}-${ator}`, 'x-real-ip': ipCliente } });
}
function dimensao(policy: string, nome: string) {
  return getRateLimitMetricsSnapshot().dimensoes.find((d) => d.policy === policy && d.dimensao === nome)
    ?? { verificadas: 0, bloqueadas: 0, bloqueariam: 0 };
}

beforeAll(async () => { await app.ready(); });
afterAll(async () => {
  if (rateLimitRedisClient && rateLimitRedisClient.status !== 'ready') await rateLimitRedisClient.connect().catch(() => {});
  await app.close();
  await disconnectDatabase();
});

suite('rate limit multi-balde (integração)', () => {
  it('a 21ª tentativa de login com o mesmo email, de atores e IPs diferentes, recebe 429 (aceite c)', async () => {
    const email = `rl-${run}@example.test`;
    for (let i = 1; i <= 20; i++) {
      const r = await post('/api/auth/login', `l${i}`, ip(i), { email, senha: 'SenhaErrada123' });
      expect(r.statusCode, `tentativa ${i}`).not.toBe(429);
    }
    const r = await post('/api/auth/login', 'l21', ip(21), { email, senha: 'SenhaErrada123' });
    expect(r.statusCode).toBe(429);
    expect(r.json()).toMatchObject({ code: 'RATE_LIMITED', policy: 'authLogin', statusCode: 429 });
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('ip em observe: 21 cadastros do mesmo IP não bloqueiam e registram bloquearia (R2.16)', async () => {
    const antes = dimensao('authSignup', 'ip').bloqueariam;
    for (let i = 1; i <= 21; i++) {
      // Corpo vazio: o schema devolve 400, nada é gravado; os baldes já contaram no preValidation.
      expect((await post('/api/auth/cadastro', `c${i}`, ip(200))).statusCode).not.toBe(429);
    }
    expect(dimensao('authSignup', 'ip').bloqueariam).toBeGreaterThan(antes);
  });

  it.skipIf(!process.env.PROXY_CLIENT_IP_SECRET)('origem internal não incrementa a dimensão ip (aceite f)', async () => {
    const antes = dimensao('defaultRead', 'ip').verificadas;
    for (let i = 0; i < 3; i++) {
      await app.inject({ method: 'GET', url: '/health', headers: {
        ...base, 'x-cp-proxy-secret': process.env.PROXY_CLIENT_IP_SECRET!, 'x-cp-internal-call': '1', 'x-real-ip': ip(201),
      } });
    }
    expect(dimensao('defaultRead', 'ip').verificadas).toBe(antes);
    await app.inject({ method: 'GET', url: '/health', headers: { ...base, 'x-real-ip': ip(201) } });
    expect(dimensao('defaultRead', 'ip').verificadas).toBe(antes + 1);
  });

  // Último teste do arquivo: derruba a conexão do rate limit; o afterAll reconecta.
  it('com o Redis fora, os limites continuam pela memória local e há log de transição (aceite g, R2.5)', async () => {
    const aviso = vi.spyOn(console, 'warn');
    rateLimitRedisClient?.disconnect();
    for (let i = 1; i <= 60; i++) {
      expect((await post('/api/test-support/rate-limit', 'carga', ip(202))).statusCode, `req ${i}`).toBe(200);
    }
    expect((await post('/api/test-support/rate-limit', 'carga', ip(202))).statusCode).toBe(429);
    if (rateLimitRedisClient) {
      expect(aviso.mock.calls.filter(([m]) => String(m).startsWith('[RateLimit] Redis indisponível'))).toHaveLength(1);
    }
    aviso.mockRestore();
  });
});
```
O aceite h (a aplicação não sobe com tabela inválida) já está coberto de duas formas:
- pelos testes de `validarTabelaDeRotas` (Task 11);
- por todo teste de integração que chama `app.ready()`, porque cada um valida a árvore real de rotas.

- [ ] **Step 3: `rate-limit-paridade.integration.test.ts`**

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { disconnectDatabase } from '../../config/database.js';
import { CONFIG_RATE_LIMIT, rotasColetadas } from '../http-rate-limit.service.js';
import { normalizarUrl, resolverPolitica } from '../rate-limit-policies.js';

/**
 * Cópia congelada de resolveHttpRateLimitPolicy (6d975e0, http-rate-limit.service.ts:64-105), aplicada ao
 * padrão da rota. Serve só para provar que a tabela nova preserva o comportamento efetivo, com as
 * diferenças intencionais listadas abaixo (Plan 2, Etapa 3). Não reutilizar em código de produção.
 */
function politicaAntiga(method: string, url: string): string {
  const path = url.toLowerCase();
  if (path.startsWith('/api/webhooks/')) return 'webhook';
  if (path === '/api/test-support/rate-limit') return 'defaultMutation';
  if (method === 'POST' && path === '/api/usuarios/me/exclusao') return 'contaExclusao';
  if (path.startsWith('/api/dev') || path.startsWith('/api/admin')) return method === 'GET' ? 'adminRead' : 'adminMutation';
  if (path.startsWith('/api/presskit/')) {
    if (method === 'PUT' && path.endsWith('/dados')) return 'presskitChunk';
    if (method !== 'GET') return 'presskitMutation';
    if (path.includes('/conteudo') || path.includes('/miniatura')) return 'presskitStream';
    return 'presskitRead';
  }
  if (path.includes('/meta/track')) return 'tracking';
  if (path.includes('/bug-reports')) return 'bugReport';
  if (path.includes('/stream')) return 'sseReconnect';
  if (path.startsWith('/api/auth/')) {
    if (path.includes('/account-proof/')) return path.endsWith('/verify') ? 'authReset' : 'authRecovery';
    if (path.includes('/identity/')) return method === 'GET' ? 'authLookup' : 'authSignup';
    if (path.includes('/email-change/')) return path.endsWith('/confirm') ? 'authReset' : 'authRecovery';
    if (path.includes('/magic-link/')) return path.endsWith('/consume') ? 'authReset' : 'authRecovery';
    if (path.endsWith('/google') || path.endsWith('/google/callback')) return 'authLogin';
    if (path.includes('login')) return 'authLogin';
    if (path.includes('cadastro') || path.includes('signup') || path.includes('completar-cpf')) return 'authSignup';
    if (path.includes('forgot') || path.includes('recuper')) return 'authRecovery';
    if (path.includes('reset')) return 'authReset';
    if (path.includes('refresh')) return 'authRefresh';
    if (path.includes('cpf') || path.includes('email')) return 'authLookup';
  }
  if (path.startsWith('/api/pagamentos/') && method === 'GET') return 'paymentStatus';
  if (method === 'POST' && (path === '/api/pagamentos/cartao' || path === '/api/pagamentos/pix')) return 'checkout';
  if (method === 'POST' && path === '/api/cupons/validar') return 'cupomTentativa';
  if (path.startsWith('/api/pedidos')) {
    if (method === 'POST' && path.endsWith('/cupom')) return 'cupomTentativa';
    if (path.endsWith('/checkout')) return 'checkout';
    if (method === 'GET') return 'orderStatus';
    if (path === '/api/pedidos' || path.endsWith('/iniciar')) return 'orderStart';
    return 'orderMutation';
  }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return 'defaultMutation';
  return 'disabled';
}

// Diferenças intencionais. Além delas, todo GET que era "disabled" passa a defaultRead (R2.7).
const DIFERENCAS_ESPERADAS = [
  'GET /api/auth/account-proof/status: authRecovery -> authLookup',
  'POST /api/auth/esqueci-senha: defaultMutation -> authRecovery',
  'POST /api/auth/forgot-email/solicitar: authRecovery -> authLookup',
  'POST /api/auth/forgot-email/validar-cpf: authRecovery -> authLookup',
  'POST /api/auth/login-cpf: authLogin -> authLookup',
  'POST /api/auth/verificar-senha: defaultMutation -> authLookup',
  'POST /api/enriquecimento/cpf: defaultMutation -> authLookup',
  'POST /api/enriquecimento/cpf-conta: defaultMutation -> authLookup',
  'POST /api/enriquecimento/cpf-publico: defaultMutation -> authLookup',
];

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
beforeAll(async () => { await app.ready(); });
afterAll(async () => { await app.close(); await disconnectDatabase(); });

suite('paridade do resolvedor de políticas (Plan 2, Etapa 3)', () => {
  const rotas = () => rotasColetadas().filter((r) => r.metodo !== 'HEAD' && r.metodo !== 'OPTIONS');

  it('só as diferenças intencionais mudam de política', () => {
    const diferencas = [...new Set(rotas().flatMap((r) => {
      const url = normalizarUrl(r.url);
      const antiga = politicaAntiga(r.metodo, url);
      const nova = resolverPolitica(CONFIG_RATE_LIMIT, r.metodo, r.url).politica.id;
      return (antiga === 'disabled' ? 'defaultRead' : antiga) === nova ? [] : [`${r.metodo} ${url}: ${antiga} -> ${nova}`];
    }))].sort();
    expect(diferencas).toEqual([...DIFERENCAS_ESPERADAS].sort()); // '-' vem antes de ':' na ordenação
  });

  it('nenhuma rota registrada caía em orderStart ou tracking (remoção das duas políticas)', () => {
    const antigas = new Set(rotas().map((r) => politicaAntiga(r.metodo, normalizarUrl(r.url))));
    expect(antigas.has('orderStart')).toBe(false);
    expect(antigas.has('tracking')).toBe(false);
  });
});
```
Se a lista de diferenças divergir, **não editar `DIFERENCAS_ESPERADAS` para o teste passar**. Mandar a diferença ao Arquiteto como achado de *Planejamento*.

- [ ] **Step 4: Rodar a integração** pelo procedimento do Plan 1: contexto copiado sem a pasta vazia `prisma/migrations/20261218100000_tipos_inscricao_contract` e comparação com `BackEnd/logs/integracao/baseline-fails.txt`.

Expected:
- `comm -13` vazio, ou seja, nenhum FAIL novo;
- o total igual à baseline mais os 6 testes novos;
- os dois arquivos novos verdes.

Se um teste antigo passar a receber 429, a correção é no teste: um `x-test-actor` único por cenário. **Nunca subir limite.** Registrar no relatório.

### Task 17: Relatório de métricas para o O8 (só leitura)

**Files:** Create `BackEnd/scripts/rate-limit-metricas.mjs`

- [ ] **Step 1: Criar o script**

```js
#!/usr/bin/env node
// Relatório das métricas por dimensão do rate limit (Spec R2.24), base da decisão do O8.
// Uso: RATE_LIMIT_REDIS_URL=<url pública do Redis do rate limit> node scripts/rate-limit-metricas.mjs [--dias 7] [--politica authLogin]
// Somente leitura: executa SCAN e HGETALL. Não grava, não apaga e não imprime a URL.
import Redis from 'ioredis';

const args = process.argv.slice(2);
const opcao = (nome, padrao) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : padrao; };
const dias = Number(opcao('--dias', '7'));
const politicaFiltro = opcao('--politica');
const url = process.env.RATE_LIMIT_REDIS_URL;
if (!url) { console.error('Defina RATE_LIMIT_REDIS_URL.'); process.exit(1); }
if (!Number.isInteger(dias) || dias < 1 || dias > 15) { console.error('--dias deve ficar entre 1 e 15 (retenção das métricas).'); process.exit(1); }

const redis = new Redis(url, { lazyConnect: true, family: 0, connectTimeout: 5_000, maxRetriesPerRequest: 1 });
const desdeMinuto = Math.floor(Date.now() / 60_000) - dias * 24 * 60;
const totais = new Map();
let chavesLidas = 0;

try {
  await redis.connect();
  let cursor = '0';
  do {
    const [proximo, chaves] = await redis.scan(cursor, 'MATCH', 'cp:rl:metrics:*:dim:*', 'COUNT', 1000);
    cursor = proximo;
    // Formato: cp:rl:metrics:{minuto}:{politica}:dim:{dimensao}
    const alvo = chaves.map((chave) => ({ chave, partes: chave.split(':') }))
      .filter(({ partes }) => Number(partes[3]) >= desdeMinuto && (!politicaFiltro || partes[4] === politicaFiltro));
    if (alvo.length === 0) continue;
    const leitura = redis.pipeline();
    for (const { chave } of alvo) leitura.hgetall(chave);
    const resultados = await leitura.exec();
    alvo.forEach(({ partes }, i) => {
      const [erro, campos] = resultados[i];
      if (erro) return;
      chavesLidas += 1;
      const id = `${partes[4]}|${partes[6]}`;
      const t = totais.get(id) ?? { politica: partes[4], dimensao: partes[6], verificadas: 0, bloqueadas: 0, bloqueariam: 0, minutosComBloquearia: 0, picoBloqueariamMinuto: 0 };
      const bloqueariam = Number(campos.bloqueariam ?? 0);
      t.verificadas += Number(campos.verificadas ?? 0);
      t.bloqueadas += Number(campos.bloqueadas ?? 0);
      t.bloqueariam += bloqueariam;
      if (bloqueariam > 0) t.minutosComBloquearia += 1;
      t.picoBloqueariamMinuto = Math.max(t.picoBloqueariamMinuto, bloqueariam);
      totais.set(id, t);
    });
  } while (cursor !== '0');

  console.log(`Período: últimos ${dias} dias; chaves lidas: ${chavesLidas}.`);
  console.table([...totais.values()].sort((a, b) => a.politica.localeCompare(b.politica) || a.dimensao.localeCompare(b.dimensao)));
} finally {
  redis.disconnect();
}
```

- [ ] **Step 2: Verificar de ponta a ponta com um Redis temporário.** Os testes de integração terminam antes do envio das métricas, que acontece a cada 10 s num timer `unref`, então não servem para este Step. A gravação em si está coberta pela Task 15.
  - Subir um Redis descartável (por exemplo `docker run --rm -p 6390:6379 redis:7-alpine`).
  - Rodar o backend compilado (`npm run build`) com `RATE_LIMIT_REDIS_URL=redis://127.0.0.1:6390`, `RATE_LIMIT_MODE=enforce` e o restante do `.env` local.
  - Fazer 25 `POST /api/auth/cadastro` com corpo vazio e o mesmo `X-Real-Ip`, e 21 `POST /api/auth/login` com o mesmo e-mail e `X-Real-Ip` diferentes.
  - Esperar 15 s e rodar `RATE_LIMIT_REDIS_URL=redis://127.0.0.1:6390 node scripts/rate-limit-metricas.mjs --dias 1`.
  - Expected: a tabela tem `authSignup | ip` com `bloqueariam` maior que 0 e `authLogin | subject.email` com `bloqueadas` maior que 0.
  - Não rodar contra produção. Quem roda em produção é o Pedro (O8).

### Task 18: Verificação da Etapa 3

**Files:** nenhuma alteração.

- [ ] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test && npm run build`. Expected: verde, com 683 testes mais os das Etapas 1 a 3.
- [ ] **Step 2:** Integração em Docker (Task 16, Step 4). Expected: `comm -13` vazio.
- [ ] **Step 3:** Frontend: `npx tsc --noEmit && npm test && npm run build && npx eslint 2>&1 | tail -3`. Expected: verde, sem erro novo de lint além dos 31 erros e 120 avisos da baseline.
- [ ] **Step 4:** Subir o backend local uma vez, em `RATE_LIMIT_MODE=local`, e copiar para o relatório a linha `{"evento":"rate-limit-subida",...}`. Conferir:
  - `segredoProxy` aparece como `sim` ou `nao`, nunca com o valor;
  - `politicasSemRota` é `["mfa"]`.

  Qualquer outra política sem rota vai para o Arquiteto.
- [ ] **Step 5: Relatório:**
  - arquivos por task;
  - a tabela de destino dos `config.rateLimit` (Task 14);
  - os testes novos;
  - as saídas de `comm`;
  - a linha de resumo de subida;
  - a saída do script (Task 17).

**Checklist do Pedro (Etapa 3)**

Antes do deploy:
1. Aceite do O11 cumprido e anotado (p95, reconexões, fallback). Sem ele, a etapa não sobe.
2. Conferir o valor atual de `RATE_LIMIT_POLICY_OVERRIDES_JSON` no Backend.
   - Se tiver `orderStart`, `tracking` ou `disabled`, remover essas entradas **antes** do deploy: política desconhecida impede a subida (C3).
   - Entradas no formato antigo (`{"checkout":{"max":3}}`) continuam valendo, com aviso no log. Nelas, remover qualquer chave diferente de `max` e `windowMs` (por exemplo `"enabled": false`, que o resolvedor antigo aceitava). A validação nova recusa essas chaves com "Dimensao ... desconhecida", e a aplicação não sobe.
   - Não é preciso override para manter o IP em observe: esse é o padrão (E3).
3. `FORGOT_RATE_LIMIT_*` e `RESET_RATE_LIMIT_*` podem ser apagadas do serviço Backend. Se ficarem, são ignoradas.
4. Commit da etapa. Publicar o Backend; a ordem em relação ao frontend não importa, porque o campo `dimensoes` é opcional no painel.

Depois do deploy (até 1 h):
5. Nos logs das **duas** réplicas, a linha `rate-limit-subida` deve mostrar:
   - `redis.resultado: "ok"`;
   - `segredoProxy: "sim"`;
   - `forcadasObserve: []`;
   - `overrides` como esperado;
   - `politicasSemRota: ["mfa"]`.
6. `/dev/performance`:
   - Redis disponível;
   - tabela por dimensão preenchida;
   - `bloqueariam` aparecendo nas dimensões `ip`, se houver. É esperado e não bloqueia ninguém.
7. Smoke:
   - login por senha e por Google;
   - cadastro até o código de e-mail;
   - "Esqueci minha senha";
   - um checkout PIX;
   - o painel admin.
8. O KPI "Rate limit hits" de `/dev/security` deixa de ficar sempre em 0. Números baixos são esperados.

Depois de 24 h:
9. Rodar `node scripts/rate-limit-metricas.mjs --dias 1` com a URL pública do Redis do rate limit. Anotar `bloqueadas` por política e os maiores `bloqueariam`.
10. Nenhum relato de "Muitas tentativas" de usuário legítimo. Se houver, anotar a política e o horário e conferir na tabela antes de mexer em limite.

**Rollback:**
- Redeploy do deployment anterior. As chaves `cp:rl:v3:*` e `:dim:*` expiram sozinhas, e nenhum dado de negócio é alterado.
- Depois do rollback, o override, se tiver sido limpo no item 2, continua compatível com o resolvedor antigo.

---


# ETAPA 4: Controle de falhas de senha (authThrottle) (R2.17 a R2.22, C4)

**Portão:** a Etapa 3 está publicada há pelo menos 24 h, sem anomalia no checklist dela.

**Decisões fixadas para esta etapa:**
- O throttle usa o mesmo store, o mesmo Redis e o mesmo HMAC do avaliador. As chaves seguem o formato `cp:rl:v3:auth:{escopo}:{par|conta|ip}:{hmac}`, e os limites vêm de `CONFIG_RATE_LIMIT.falhas`, com overrides em `authFailures` (C3).
- Em origem `internal`, o `ip` é `null`, e os baldes `par` e `ip` são pulados (C4).
- Uma única função monta a resposta 429 do throttle, com o evento `RATE_LIMIT_HIT`: `responderBloqueio`. Na verificação de prova, que é um serviço sem `reply`, o bloqueio vira `ThrottleBloqueadoError`, e o `setErrorHandler` de `identity.routes.ts` o trata.
- O avaliador continua antes do throttle. No login, a 21ª tentativa com o mesmo e-mail recebe `RATE_LIMITED` do avaliador. O throttle é o que bloqueia o **par** (5 falhas por conta e IP) e as verificações de prova e de reautenticação do admin, que não têm balde de sujeito.

### Task 18A: Retirar a política e o escopo `mfa` (Emenda E9)

**Files:**
- Modify: `BackEnd/src/services/rate-limit-policies.ts` (linhas 13, 29, 57 e 204)
- Modify: `BackEnd/src/services/http-rate-limit.service.ts:219` (comentário)
- Test: `BackEnd/src/services/__tests__/rate-limit-policies.test.ts`, `BackEnd/src/services/__tests__/http-rate-limit.service.test.ts:300`

Não haverá MFA (Spec D14, E9). O campo `escopo` continua no contrato C4 como namespace da chave e do override, agora com um único valor.

- [ ] **Step 1: Testes que falham:**
  - em `rate-limit-policies.test.ts`, na lista de overrides inválidos (perto da linha 90, ao lado do caso `totp`): `['{"authFailures":{"mfa":{"par":{"max":1}}}}', 'desconhecido'],`;
  - novo caso: `expect(Object.keys(FALHAS_PADRAO)).toEqual(['senha'])` e `expect(montarConfig(undefined).politicas.map((p) => p.id)).not.toContain('mfa')`. Ajustar ao formato real de `politicas` em `ConfigRateLimit`;
  - em `http-rate-limit.service.test.ts:300`: `expect(resumo.politicasSemRota).toContain('mfa');` vira `expect(resumo.politicasSemRota).not.toContain('mfa');`.
- [ ] **Step 2:** `npx vitest run src/services/__tests__/rate-limit-policies.test.ts src/services/__tests__/http-rate-limit.service.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementar** em `rate-limit-policies.ts`:
  - `export type EscopoFalha = 'senha';`;
  - apagar a entrada `mfa:` de `PADRAO` (linha 29) e de `FALHAS_PADRAO` (linha 57);
  - na validação (linha 204): `if (!(escopo in FALHAS_PADRAO)) throw new Error(\`Escopo de authFailures desconhecido: ${escopo}\`);`.

  Em `http-rate-limit.service.ts:219`, o comentário passa a `// R2.8: política sem rota sai e vai para o fechamento do Plan.`
- [ ] **Step 4:** `npx tsc --noEmit -p tsconfig.json && npm test`. Expected: PASS. `grep -rn -i "mfa" BackEnd/src frontEnd/src --include=*.ts --include=*.tsx`. Expected: vazio.
- [ ] **Commit sugerido:** `Delete: Politica e escopo mfa do rate limit (sem MFA)`

**Acréscimo ao checklist do Pedro (Etapa 4), antes do deploy:** conferir que `RATE_LIMIT_POLICY_OVERRIDES_JSON` do Backend não contém `"mfa"`. Com a chave, o Backend não sobe. Conferência sem imprimir o valor:
`railway variables -s "Backend" -e production --json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log('contem mfa:', String(JSON.parse(s).RATE_LIMIT_POLICY_OVERRIDES_JSON??'').includes('mfa')))"`.
Depois do deploy, `politicasSemRota` passa a `[]` no `/dev/performance`.

### Task 19: Store: reservar, decrementar e apagar (R2.4, E5)

**Files:**
- Modify: `BackEnd/src/lib/resilient-rate-limit-store.ts`
- Modify: `BackEnd/src/lib/__tests__/resilient-rate-limit-store.test.ts`

- [ ] **Step 1: Teste (acrescentar)**

```ts
describe('reserva, decremento e remoção (Spec R2.4, R2.17)', () => {
  const pedidos = [
    { chave: 'cp:rl:v3:auth:senha:par:x', janelaMs: 900_000, max: 2, enforce: true },
    { chave: 'cp:rl:v3:auth:senha:ip:y', janelaMs: 900_000, max: 1, enforce: false },
  ];

  it('local: reserva até o limite do balde em enforce; observe passa do limite sem bloquear', async () => {
    m.env.RATE_LIMIT_MODE = 'local';
    const s = await store();
    await expect(s.reservarBaldes(pedidos)).resolves.toEqual({ reservado: true, atuais: [1, 1] });
    await expect(s.reservarBaldes(pedidos)).resolves.toEqual({ reservado: true, atuais: [2, 2] });
    await expect(s.reservarBaldes(pedidos)).resolves.toEqual({ reservado: false, indice: 0, ttlMs: expect.any(Number) });
    await s.decrementarBaldes([pedidos[0].chave]);
    await expect(s.reservarBaldes(pedidos)).resolves.toMatchObject({ reservado: true, atuais: [2, 3] });
    await s.apagarBaldes([pedidos[0].chave]);
    await expect(s.reservarBaldes(pedidos)).resolves.toMatchObject({ reservado: true, atuais: [1, 4] });
  });

  it('local: decrementar não passa de zero nem recria balde expirado', async () => {
    m.env.RATE_LIMIT_MODE = 'local';
    const s = await store();
    await s.decrementarBaldes(['cp:rl:v3:auth:senha:conta:z']);
    await expect(s.reservarBaldes([{ chave: 'cp:rl:v3:auth:senha:conta:z', janelaMs: 1000, max: 1, enforce: true }]))
      .resolves.toEqual({ reservado: true, atuais: [1] });
  });

  it('Redis: uma ida por operação, com trios (max, janela, enforce) e resposta interpretada', async () => {
    m.cliente!.eval.mockResolvedValueOnce([0, 0, 3, 7]).mockResolvedValueOnce([2, 5000]).mockResolvedValue(1);
    const s = await store();
    await expect(s.reservarBaldes(pedidos)).resolves.toEqual({ reservado: true, atuais: [3, 7] });
    expect(m.cliente!.eval.mock.calls[0].slice(1)).toEqual([2, pedidos[0].chave, pedidos[1].chave, 2, 900_000, 1, 1, 900_000, 0]);
    await expect(s.reservarBaldes(pedidos)).resolves.toEqual({ reservado: false, indice: 1, ttlMs: 5000 });
    await s.decrementarBaldes([pedidos[0].chave]);
    await s.apagarBaldes([pedidos[0].chave]);
    expect(m.cliente!.eval).toHaveBeenCalledTimes(4);
  });
});
```
O índice devolvido pelo Lua começa em 1, e o store o converte para começar em 0. É isso que o segundo caso do teste com Redis verifica: Lua 2 vira índice 1.

- [ ] **Step 2:** rodar o teste. Expected: FAIL.

- [ ] **Step 3: Implementar (acrescentar ao store)**

```ts
export interface PedidoReserva { chave: string; janelaMs: number; max: number; enforce: boolean }
export type ResultadoReserva =
  | { reservado: true; atuais: number[] }
  | { reservado: false; indice: number; ttlMs: number };

// Reserva atômica (E5): se algum balde em enforce já está no limite, devolve o índice (base 1) e o TTL
// sem incrementar nada; senão incrementa todos e devolve {0, 0, atuais...}. ARGV em trios (max, janela, enforce).
const LUA_RESERVAR = `
for i, chave in ipairs(KEYS) do
  local base = (i - 1) * 3
  if ARGV[base + 3] == '1' and tonumber(redis.call('GET', chave) or '0') >= tonumber(ARGV[base + 1]) then
    local ttl = redis.call('PTTL', chave)
    if ttl < 0 then ttl = tonumber(ARGV[base + 2]) end
    return {i, ttl}
  end
end
local saida = {0, 0}
for i, chave in ipairs(KEYS) do
  local atual = redis.call('INCR', chave)
  if atual == 1 or redis.call('PTTL', chave) < 0 then redis.call('PEXPIRE', chave, ARGV[(i - 1) * 3 + 2]) end
  saida[#saida + 1] = atual
end
return saida
`;
const LUA_DECREMENTAR = `
for _, chave in ipairs(KEYS) do
  if tonumber(redis.call('GET', chave) or '0') > 0 then redis.call('DECR', chave) end
end
return 1
`;
const LUA_APAGAR = `return redis.call('DEL', unpack(KEYS))`;

function contagemLocal(chave: string): Entrada | undefined {
  const entrada = local.get(chave);
  if (entrada && entrada.expiraEm > Date.now()) return entrada;
  local.delete(chave);
  return undefined;
}

function reservarLocal(pedidos: readonly PedidoReserva[]): ResultadoReserva {
  for (const [indice, p] of pedidos.entries()) {
    const entrada = contagemLocal(p.chave);
    if (p.enforce && entrada && entrada.atual >= p.max) return { reservado: false, indice, ttlMs: entrada.expiraEm - Date.now() };
  }
  return { reservado: true, atuais: pedidos.map((p) => incrementarLocal(p.chave, p.janelaMs).atual) };
}

export function reservarBaldes(pedidos: readonly PedidoReserva[]): Promise<ResultadoReserva> {
  return noRedisOuLocal(
    async (cliente) => {
      const args = pedidos.flatMap((p) => [p.max, p.janelaMs, p.enforce ? 1 : 0]);
      const bruto = (await cliente.eval(LUA_RESERVAR, pedidos.length, ...pedidos.map((p) => p.chave), ...args)) as Array<number | string>;
      const indice = Number(bruto[0]);
      if (indice > 0) return { reservado: false, indice: indice - 1, ttlMs: Math.max(1, Number(bruto[1])) };
      return { reservado: true, atuais: bruto.slice(2).map(Number) };
    },
    () => reservarLocal(pedidos),
  );
}

export async function decrementarBaldes(chaves: readonly string[]): Promise<void> {
  if (chaves.length === 0) return;
  await noRedisOuLocal(
    async (cliente) => { await cliente.eval(LUA_DECREMENTAR, chaves.length, ...chaves); },
    () => { for (const c of chaves) { const e = contagemLocal(c); if (e && e.atual > 0) e.atual -= 1; } },
  );
}

export async function apagarBaldes(chaves: readonly string[]): Promise<void> {
  if (chaves.length === 0) return;
  await noRedisOuLocal(
    async (cliente) => { await cliente.eval(LUA_APAGAR, chaves.length, ...chaves); },
    () => { for (const c of chaves) local.delete(c); },
  );
}
```
Com o Redis fora, o desfazer acontece só na memória local, e a reserva feita no Redis fica valendo até a janela expirar. Isso é conservador e coerente com D8. Registrar essa limitação como comentário acima de `decrementarBaldes`.

- [ ] **Step 4:** `npx vitest run src/lib/__tests__/resilient-rate-limit-store.test.ts`. Expected: PASS. O Lua real é exercitado na integração da Task 21.

### Task 20: Serviço `authThrottle` (C4, R2.17 a R2.20, R2.24)

**Files:**
- Create: `BackEnd/src/services/auth-throttle.service.ts`
- Create: `BackEnd/src/services/__tests__/auth-throttle.service.test.ts`
- Modify: `BackEnd/src/services/rate-limit-metrics.service.ts` (contadores do throttle)
- Modify: `frontEnd/src/app/dev/performance/page.tsx` (chips do throttle)

- [ ] **Step 1: Teste**

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyRequest } from 'fastify';

const m = vi.hoisted(() => ({
  env: { NODE_ENV: 'test', RATE_LIMIT_MODE: 'local', RATE_LIMIT_KEY_SECRET: 'segredo-de-teste-do-rate-limit-32-bytes',
    JWT_ACCESS_SECRET: 'x', RATE_LIMIT_LOCAL_CACHE_SIZE: 1000, RATE_LIMIT_REDIS_TIMEOUT_MS: 200,
    PROXY_CLIENT_IP_SECRET: 'p' as string | undefined, RATE_LIMIT_POLICY_OVERRIDES_JSON: undefined as string | undefined },
  log: vi.fn(), throttle: vi.fn(),
}));
vi.mock('../../config/env.js', () => ({ env: m.env }));
vi.mock('../../config/rate-limit-redis.js', () => ({ rateLimitRedisClient: null }));
vi.mock('../security.service.js', () => ({ logSecurityEvent: m.log }));
vi.mock('../rate-limit-metrics.service.js', () => ({
  registrarThrottle: m.throttle, registrarAvaliacao: vi.fn(), registrarDecisao: vi.fn(),
  recordRateLimitStoreResult: vi.fn(), registrarLatenciaRedis: vi.fn(),
}));

async function carregar() {
  vi.resetModules();
  return import('../auth-throttle.service.js');
}
const alvo = (ip: string | null, conta = 'email:vitima@x.com') => ({ escopo: 'senha' as const, conta, ip });

beforeEach(() => { m.log.mockReset(); m.throttle.mockReset(); });

describe('authThrottle (Spec C4, R2.17 a R2.21)', () => {
  it('5 falhas no par bloqueiam a 6ª tentativa do mesmo IP, e outro IP segue livre (aceite F2 d)', async () => {
    const { authThrottle } = await carregar();
    for (let i = 0; i < 5; i++) {
      expect(await authThrottle.verificar(alvo('198.51.100.1'))).toEqual({ bloqueado: false });
      await authThrottle.registrarFalha(alvo('198.51.100.1'));
    }
    expect(await authThrottle.verificar(alvo('198.51.100.1'))).toEqual({ bloqueado: true, motivo: 'PAR', retryAfterSeconds: 900 });
    expect(await authThrottle.verificar(alvo('198.51.100.2'))).toEqual({ bloqueado: false });
    expect(m.throttle).toHaveBeenCalledWith('senha', 'par', 'bloqueado');
  });

  it('20 falhas na conta, de IPs diferentes, bloqueiam até a senha certa de outro IP; zerarConta libera (aceite F2 e)', async () => {
    const { authThrottle } = await carregar();
    for (let i = 1; i <= 20; i++) {
      expect((await authThrottle.verificar(alvo(`198.51.100.${i}`))).bloqueado).toBe(false);
      await authThrottle.registrarFalha(alvo(`198.51.100.${i}`));
    }
    expect(await authThrottle.verificar(alvo('203.0.113.9'))).toMatchObject({ bloqueado: true, motivo: 'CONTA' });
    await authThrottle.zerarConta('senha', ['email:vitima@x.com', 'usuario:u1']);
    expect((await authThrottle.verificar(alvo('203.0.113.9'))).bloqueado).toBe(false);
  });

  it('sucesso desfaz a reserva da conta e apaga o par', async () => {
    const { authThrottle } = await carregar();
    for (let i = 0; i < 4; i++) { await authThrottle.verificar(alvo('198.51.100.1')); await authThrottle.registrarFalha(alvo('198.51.100.1')); }
    await authThrottle.verificar(alvo('198.51.100.1'));
    await authThrottle.registrarSucesso(alvo('198.51.100.1'));
    for (let i = 0; i < 5; i++) expect((await authThrottle.verificar(alvo('198.51.100.1'))).bloqueado).toBe(false);
  });

  it('ip em observe passa do limite sem bloquear e registra bloquearia (E3)', async () => {
    const { authThrottle } = await carregar();
    for (let i = 0; i < 31; i++) {
      expect((await authThrottle.verificar(alvo('198.51.100.7', `email:u${i}@x.com`))).bloqueado).toBe(false);
    }
    expect(m.throttle).toHaveBeenCalledWith('senha', 'ip', 'bloquearia');
  });

  it('ip null (origem internal) usa só o balde da conta', async () => {
    const { authThrottle } = await carregar();
    for (let i = 0; i < 20; i++) await authThrottle.verificar(alvo(null));
    expect(await authThrottle.verificar(alvo(null))).toMatchObject({ bloqueado: true, motivo: 'CONTA' });
  });

  it('respostaDoBloqueio segue C2, igual para conta existente ou não', async () => {
    const { respostaDoBloqueio } = await carregar();
    expect(respostaDoBloqueio('senha', { bloqueado: true, motivo: 'CONTA', retryAfterSeconds: 60 }, 'r1')).toEqual({
      code: 'AUTH_PASSWORD_TEMPORARILY_LOCKED',
      error: 'Muitas tentativas de senha para esta conta. Entre com o Google, use Esqueci minha senha ou aguarde alguns minutos.',
      retryAfterSeconds: 60, statusCode: 429,
    });
    expect(respostaDoBloqueio('senha', { bloqueado: true, motivo: 'IP', retryAfterSeconds: 60 }, 'r1')).toMatchObject({
      code: 'RATE_LIMITED', policy: 'authFailures', requestId: 'r1',
    });
  });

  it('alvoDaRequisicao: ip null só em origem internal', async () => {
    const { alvoDaRequisicao } = await carregar();
    expect(alvoDaRequisicao({ ip: '1.2.3.4', origemCliente: 'internal' } as FastifyRequest, 'senha', 'usuario:u').ip).toBeNull();
    expect(alvoDaRequisicao({ ip: '1.2.3.4', origemCliente: 'proxy' } as FastifyRequest, 'senha', 'usuario:u').ip).toBe('1.2.3.4');
  });
});
```

- [ ] **Step 2:** rodar o teste. Expected: FAIL.

- [ ] **Step 3: Métricas.** Em `rate-limit-metrics.service.ts`, acrescentar:
```ts
const throttle = new Map<string, number>();

/** Bloqueios, "bloquearia" e falhas do authThrottle por escopo e chave (R2.24); por instância. */
export function registrarThrottle(escopo: string, chave: string, resultado: 'bloqueado' | 'bloquearia' | 'falha'): void {
  const id = `${escopo}:${chave}:${resultado}`;
  throttle.set(id, (throttle.get(id) ?? 0) + 1);
}
```
No snapshot, acrescentar `throttle: Object.fromEntries(throttle),`. No painel:
- no tipo, `throttle?: Record<string, number>;`;
- depois do bloco `data.rateLimit.origens`, um bloco igual ao das origens que itere `data.rateLimit.throttle`, com a classe de chip `border-orange-500/30 bg-orange-500/10 text-orange-300` e o texto `{chave}: {total}`.

- [ ] **Step 4: Implementar `auth-throttle.service.ts`**

```ts
import type { FastifyReply, FastifyRequest } from 'fastify';
import { apagarBaldes, decrementarBaldes, reservarBaldes } from '../lib/resilient-rate-limit-store.js';
import { CONFIG_RATE_LIMIT, hmacDoRateLimit } from './http-rate-limit.service.js';
import { registrarThrottle } from './rate-limit-metrics.service.js';
import type { ChaveFalha, EscopoFalha } from './rate-limit-policies.js';
import { logSecurityEvent } from './security.service.js';

/**
 * Controle de falhas de verificação de senha (Spec F2.6, C4). Conta as falhas por par
 * (conta e IP), por conta e por IP, e bloqueia antes do bcrypt. Só as verificações de senha
 * consultam este bloqueio: Google, magic link e "Esqueci minha senha" seguem livres (R2.21).
 */
export interface AlvoFalha { escopo: EscopoFalha; conta: string; ip: string | null }
export type Bloqueio = { bloqueado: true; motivo: 'PAR' | 'CONTA' | 'IP'; retryAfterSeconds: number };
export type ResultadoThrottle = { bloqueado: false } | Bloqueio;

/** Bloqueio vindo de um serviço sem acesso ao reply; a rota o transforma em resposta com responderBloqueio. */
export class ThrottleBloqueadoError extends Error {
  constructor(readonly escopo: EscopoFalha, readonly resultado: Bloqueio) { super('THROTTLE_BLOQUEADO'); }
}

const MOTIVO: Record<ChaveFalha, Bloqueio['motivo']> = { par: 'PAR', conta: 'CONTA', ip: 'IP' };

function baldes(alvo: AlvoFalha): Array<{ tipo: ChaveFalha; chave: string }> {
  const valores: Array<[ChaveFalha, string]> = alvo.ip
    ? [['par', `${alvo.conta}|${alvo.ip}`], ['conta', alvo.conta], ['ip', alvo.ip]]
    : [['conta', alvo.conta]];
  return valores.map(([tipo, valor]) => ({ tipo, chave: `cp:rl:v3:auth:${alvo.escopo}:${tipo}:${hmacDoRateLimit(valor)}` }));
}

export function alvoDaRequisicao(request: FastifyRequest, escopo: EscopoFalha, conta: string): AlvoFalha {
  return { escopo, conta, ip: request.origemCliente === 'internal' ? null : request.ip };
}

export const authThrottle = {
  /** Antes de qualquer consulta ao usuário e do bcrypt: reserva uma tentativa de forma atômica (E5). */
  async verificar(alvo: AlvoFalha): Promise<ResultadoThrottle> {
    const lista = baldes(alvo);
    const limites = CONFIG_RATE_LIMIT.falhas[alvo.escopo];
    const r = await reservarBaldes(lista.map((b) => ({
      chave: b.chave, janelaMs: limites[b.tipo].windowMs, max: limites[b.tipo].max, enforce: limites[b.tipo].mode === 'enforce',
    })));
    if (r.reservado) {
      lista.forEach((b, i) => { if (r.atuais[i] > limites[b.tipo].max) registrarThrottle(alvo.escopo, b.tipo, 'bloquearia'); });
      return { bloqueado: false };
    }
    const tipo = lista[r.indice].tipo;
    registrarThrottle(alvo.escopo, tipo, 'bloqueado');
    return { bloqueado: true, motivo: MOTIVO[tipo], retryAfterSeconds: Math.max(1, Math.ceil(r.ttlMs / 1000)) };
  },

  /** A reserva já contou a falha; aqui só a métrica. */
  async registrarFalha(alvo: AlvoFalha): Promise<void> {
    registrarThrottle(alvo.escopo, 'conta', 'falha');
  },

  /** Desfaz a reserva da conta e do IP e apaga o par (R2.21). */
  async registrarSucesso(alvo: AlvoFalha): Promise<void> {
    const lista = baldes(alvo);
    await decrementarBaldes(lista.filter((b) => b.tipo !== 'par').map((b) => b.chave));
    await apagarBaldes(lista.filter((b) => b.tipo === 'par').map((b) => b.chave));
  },

  /** Reset de senha: zera a conta nas formas informadas (email: e usuario:). */
  async zerarConta(escopo: EscopoFalha, contas: readonly string[]): Promise<void> {
    await apagarBaldes(contas.map((conta) => `cp:rl:v3:auth:${escopo}:conta:${hmacDoRateLimit(conta)}`));
  },
};

/** Corpo C2 do bloqueio; idêntico para conta existente e inexistente (R2.20). */
export function respostaDoBloqueio(escopo: EscopoFalha, r: Bloqueio, requestId: string | null) {
  if (r.motivo === 'IP') {
    return { code: 'RATE_LIMITED', error: 'Muitas tentativas. Aguarde antes de tentar novamente.', policy: 'authFailures',
      retryAfterSeconds: r.retryAfterSeconds, requestId, statusCode: 429 };
  }
  return { code: 'AUTH_PASSWORD_TEMPORARILY_LOCKED',
    error: 'Muitas tentativas de senha para esta conta. Entre com o Google, use Esqueci minha senha ou aguarde alguns minutos.',
    retryAfterSeconds: r.retryAfterSeconds, statusCode: 429 };
}

/** Único ponto que responde 429 do throttle e grava RATE_LIMIT_HIT (sem e-mail nem conta no evento). */
export function responderBloqueio(request: FastifyRequest, reply: FastifyReply, escopo: EscopoFalha, r: Bloqueio) {
  logSecurityEvent({
    event: 'RATE_LIMIT_HIT', ip: request.ip, userAgent: request.headers['user-agent'],
    route: request.routeOptions.url ?? request.url, details: { politica: 'authFailures', escopo, motivo: r.motivo },
  });
  return reply.code(429).header('Retry-After', String(r.retryAfterSeconds))
    .send(respostaDoBloqueio(escopo, r, (request as { requestId?: string }).requestId ?? null));
}
```

- [ ] **Step 5:**
  - Backend: `npx vitest run src/services/__tests__/auth-throttle.service.test.ts src/services/__tests__/rate-limit-metrics.service.test.ts && npx tsc --noEmit -p tsconfig.json`.
  - Frontend: `npx tsc --noEmit`.

  Expected: PASS e tsc 0 nos dois.

### Task 21: Pontos de uso e integração (R2.21, R2.22; aceites F2 d, e)

**Files:**
- Modify: `BackEnd/src/modules/auth/auth.routes.ts:492-526` (login)
- Modify: `BackEnd/src/modules/auth/account-proof.service.ts:54-73` e `identity.routes.ts:26-32,106-110,125-130`
- Modify: `BackEnd/src/modules/auth/password-reset.service.ts:193-210`
- Create: `BackEnd/src/modules/auth/__tests__/auth-throttle.integration.test.ts`

- [ ] **Step 1: Teste de integração**

Usar o `app` completo, como `pedido-acesso.integration.test.ts`, com as fixtures `criarUsuario`, `db` e `limparFixtures` de `pedido-acesso.fixtures.js`.

Para contar o bcrypt, envolver `comparePassword` com um espião:
```ts
const espiao = vi.hoisted(() => ({ compare: vi.fn() }));
vi.mock('../../../utils/hash.js', async (original) => {
  const real = await original<typeof import('../../../utils/hash.js')>();
  return { ...real, comparePassword: (...a: Parameters<typeof real.comparePassword>) => { espiao.compare(); return real.comparePassword(...a); } };
});
```

Cenários, todos com `x-test-actor` e `x-real-ip` únicos por execução, como na Task 16:
1. **Aceite d:** usuário com senha `SenhaCerta123` (gravar o hash com `hashPassword` em `db.usuario.update`). Fazer 5 logins com senha errada do mesmo IP, cada um com 401. A 6ª, com a senha **certa**, recebe 429 `AUTH_PASSWORD_TEMPORARILY_LOCKED` com `Retry-After`, e `espiao.compare` não muda nessa chamada. A mesma senha certa, vinda de outro IP, recebe 200.
2. **Reserva atômica:** fazer 10 logins errados simultâneos (`Promise.all`) do mesmo IP contra outro e-mail. No máximo 5 respostas são 401, e o resto é 429. Este cenário prova o Lua da Task 19.
3. **Aceite e, de ponta a ponta:**
   - fazer 20 falhas de IPs diferentes contra um terceiro usuário;
   - a senha certa, de um IP novo, recebe 429;
   - o magic link continua funcionando: criar o token com `criarTokenMagicLink` (mesmo uso de `reivindicacao-login.integration.test.ts`) e chamar `POST /api/auth/magic-link/consume`, que responde 200;
   - criar um `passwordResetToken` válido para esse usuário (no mesmo formato que `identity-flows.integration.test.ts` usa) e chamar `POST /api/auth/reset-password`, que responde 200;
   - em seguida, `authThrottle.verificar({ escopo: 'senha', conta: 'usuario:<id>', ip: null })` e a mesma chamada com `email:<email>` devolvem `{ bloqueado: false }`.

   O login por senha logo depois continua barrado pelo balde de sujeito do avaliador até o fim da janela. Isso é esperado, porque o reset já autentica (ver a nota no cabeçalho).
4. **Prova de conta:** com uma prova `GOOGLE_LINK` criada como em `identity-flows.integration.test.ts`, fazer 5 `account-proof/verify` com senha errada do mesmo IP. A 6ª recebe 429 `AUTH_PASSWORD_TEMPORARILY_LOCKED`, e `attempts` da prova **não** aumenta nessa chamada.

Se algum fluxo de fixture não puder ser reproduzido como descrito, registrar no relatório qual foi o substituto. Não reduzir a asserção.

- [ ] **Step 2:** rodar só esse arquivo no Docker. Expected: FAIL.

- [ ] **Step 3: Login (`auth.routes.ts`)**

Importar `authThrottle`, `alvoDaRequisicao` e `responderBloqueio` de `../../services/auth-throttle.service.js`, e `normalizeEmail`, se ainda não estiver importado. Logo depois de `const body = loginSchema.parse(request.body);`:
```ts
      // Antes de qualquer consulta e do bcrypt (Spec R2.17); conta pelo e-mail, exista ou não (R2.19).
      const alvo = alvoDaRequisicao(request, 'senha', `email:${normalizeEmail(body.email)}`);
      const limite = await authThrottle.verificar(alvo);
      if (limite.bloqueado) return responderBloqueio(request, reply, 'senha', limite);
```
Antes de cada um dos quatro `return reply.status(401)` (inexistente, inativo, sem senha e senha errada), acrescentar `await authThrottle.registrarFalha(alvo);`. Logo depois de `if (!senhaValida) {...}`, antes de `emitirSessao`, acrescentar `await authThrottle.registrarSucesso(alvo);`. Se o `catch` responder 400 ou 500, a reserva fica contando como falha, o que é conservador (R2.17).

- [ ] **Step 4: Prova de conta**

Em `verifyAccountProof`:
- acrescentar `ip: string | null` ao `input`;
- entre `loadAccountProof` e o `updateMany` de `attempts`, para não gastar tentativa da prova quando houver bloqueio:
```ts
  const alvo = input.senha
    ? { escopo: 'senha' as const, conta: proof.usuarioId ? `usuario:${proof.usuarioId}` : `prova:${proof.id}`, ip: input.ip }
    : null;
  if (alvo) {
    const limite = await authThrottle.verificar(alvo);
    if (limite.bloqueado) throw new ThrottleBloqueadoError('senha', limite);
  }
```
Depois do cálculo de `valid` no ramo de senha, `if (alvo) await (valid ? authThrottle.registrarSucesso(alvo) : authThrottle.registrarFalha(alvo));`. O limite de 10 tentativas por prova continua igual.

Em `identity.routes.ts`:
- a rota `/account-proof/verify` passa `ip: request.origemCliente === 'internal' ? null : request.ip`;
- no `setErrorHandler`, como primeira linha:
```ts
    if (error instanceof ThrottleBloqueadoError) return responderBloqueio(request, reply, error.escopo, error.resultado);
```

- [ ] **Step 5: Reautenticação do admin (`identity.routes.ts:129-130`)**

Substituir a linha 130 por:
```ts
      if (!admin || admin.tipo !== 'ADMIN' || !admin.senha) return reply.code(403).send({ error: 'Reautenticação administrativa obrigatória.' });
      const alvo = alvoDaRequisicao(request, 'senha', `usuario:${admin.id}`);
      const limite = await authThrottle.verificar(alvo);
      if (limite.bloqueado) return responderBloqueio(request, reply, 'senha', limite);
      if (!(await comparePassword(body.senhaAtual, admin.senha))) {
        await authThrottle.registrarFalha(alvo);
        return reply.code(403).send({ error: 'Reautenticação administrativa obrigatória.' });
      }
      await authThrottle.registrarSucesso(alvo);
```
O evento `RATE_LIMIT_HIT` desta rota é descartado por `logSecurityEvent`, porque a rota fica em `/api/admin` (`security.service.ts:28`). A métrica do throttle registra o bloqueio do mesmo jeito. Mudar essa regra está fora do escopo.

- [ ] **Step 6: Reset zera a conta (`password-reset.service.ts`)**

- Ampliar o retorno para `{ usuarioId: string; tipo: string; authVersion: number; email: string }`.
- Dentro da transação, devolver `email: reset.usuario.email`.
- Trocar `return identityTransaction(...)` por `const resultado = await identityTransaction(...)`, seguido de:
```ts
    // R2.21: o reset bem-sucedido libera a conta nas duas formas (login por e-mail e verificações por id).
    await authThrottle.zerarConta('senha', [`usuario:${resultado.usuarioId}`, `email:${normalizeEmail(resultado.email)}`]);
    return resultado;
```
O store é fail-open e nunca rejeita, então o reset não falha por causa do Redis. O chamador em `auth.routes.ts:1094` desestrutura só os campos que já usa e não muda.

- [ ] **Step 7:**
  - `npx tsc --noEmit -p tsconfig.json && npm test`;
  - a integração inteira no Docker, pelo procedimento do Plan 1.

  Expected:
  - os quatro cenários verdes;
  - `comm -13` vazio;
  - o total igual à baseline mais os testes novos.

  Os testes antigos de `identity-flows` que chamam `verifyAccountProof` diretamente precisam passar `ip: null`. Essa é a única adaptação permitida neles.


### Task 22: Mensagens de bloqueio na página de login (R2.20, C2)

**Files:**
- Create: `frontEnd/src/app/login/login-erros.ts`
- Create: `frontEnd/src/app/login/__tests__/login-erros.test.ts`
- Modify: `frontEnd/src/app/login/page.tsx:48, 143-182, 295-302`

**Interface (Spec C2, frontend/04, 11, 12):**
- A página mantém a estrutura atual.
- O dono do estado é `LoginPage`: `loginError` (já existe) e `sugerirRecuperacao` (novo). Os dois são definidos juntos a partir de `mensagemDeErroDoLogin`, a única regra que decide a mensagem.
- Acessibilidade: o aviso continua no `role="alert"` existente, que é anunciado. O atalho é um `Link` nativo para `/forgot-password`, alcançável por Tab.
- Não há animação nem custo de render novo.
- Cliques repetidos continuam barrados pelo `submitting`.
- Os textos não têm travessão e as classes são estáticas.

- [ ] **Step 1: Teste**

```ts
import { describe, expect, it } from 'vitest';
import { LOGIN_CREDENTIALS_ERROR, mensagemDeErroDoLogin } from '../login-erros';

describe('mensagemDeErroDoLogin (Spec C2)', () => {
  it('senha bloqueada: mensagem do bloqueio e atalho de recuperação', () => {
    expect(mensagemDeErroDoLogin(429, { code: 'AUTH_PASSWORD_TEMPORARILY_LOCKED', retryAfterSeconds: 600 })).toEqual({
      mensagem: 'Muitas tentativas de senha para esta conta. Entre com o Google, use Esqueci minha senha ou aguarde alguns minutos.',
      sugerirRecuperacao: true,
    });
  });
  it('RATE_LIMITED informa a espera em minutos, no singular e no plural', () => {
    expect(mensagemDeErroDoLogin(429, { code: 'RATE_LIMITED', retryAfterSeconds: 61 }).mensagem)
      .toBe('Muitas tentativas. Aguarde cerca de 2 minutos e tente novamente.');
    expect(mensagemDeErroDoLogin(429, { code: 'RATE_LIMITED', retryAfterSeconds: 30 }).mensagem)
      .toBe('Muitas tentativas. Aguarde cerca de 1 minuto e tente novamente.');
    expect(mensagemDeErroDoLogin(429, null)).toEqual({
      mensagem: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.', sugerirRecuperacao: true,
    });
  });
  it('400 e 401 continuam como credenciais inválidas, sem atalho', () => {
    expect(mensagemDeErroDoLogin(401, { error: 'qualquer' })).toEqual({ mensagem: LOGIN_CREDENTIALS_ERROR, sugerirRecuperacao: false });
    expect(mensagemDeErroDoLogin(400, null).mensagem).toBe(LOGIN_CREDENTIALS_ERROR);
  });
  it('outros status usam o texto do servidor, quando houver', () => {
    expect(mensagemDeErroDoLogin(503, { error: 'Serviço indisponível.' }).mensagem).toBe('Serviço indisponível.');
    expect(mensagemDeErroDoLogin(500, 'html').mensagem).toBe(LOGIN_CREDENTIALS_ERROR);
  });
  it('nenhum texto usa travessão', () => {
    for (const [s, c] of [[429, { code: 'AUTH_PASSWORD_TEMPORARILY_LOCKED' }], [429, { retryAfterSeconds: 120 }], [401, null]] as const) {
      expect(mensagemDeErroDoLogin(s, c).mensagem).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
```

- [ ] **Step 2:** `npx vitest run src/app/login/__tests__/login-erros.test.ts`. Expected: FAIL.

- [ ] **Step 3: `login-erros.ts`**

```ts
/** Mensagem do erro de login por status e corpo da resposta (Spec C2). Única regra da página para isso. */
export const LOGIN_CREDENTIALS_ERROR = "Credenciais inválidas, verifique os dados inseridos.";

export interface ErroDoLogin { mensagem: string; sugerirRecuperacao: boolean }

function campos(corpo: unknown): { code?: unknown; error?: unknown; retryAfterSeconds?: unknown } {
  return corpo !== null && typeof corpo === "object" ? (corpo as Record<string, unknown>) : {};
}

function espera(segundos: unknown): string {
  if (typeof segundos !== "number" || !Number.isFinite(segundos) || segundos <= 0) return "Aguarde alguns minutos e tente novamente.";
  const minutos = Math.ceil(segundos / 60);
  return `Aguarde cerca de ${minutos} ${minutos === 1 ? "minuto" : "minutos"} e tente novamente.`;
}

export function mensagemDeErroDoLogin(status: number, corpo: unknown): ErroDoLogin {
  const dados = campos(corpo);
  if (status === 429 && dados.code === "AUTH_PASSWORD_TEMPORARILY_LOCKED") {
    return {
      mensagem: "Muitas tentativas de senha para esta conta. Entre com o Google, use Esqueci minha senha ou aguarde alguns minutos.",
      sugerirRecuperacao: true,
    };
  }
  if (status === 429) return { mensagem: `Muitas tentativas. ${espera(dados.retryAfterSeconds)}`, sugerirRecuperacao: true };
  if (status === 400 || status === 401) return { mensagem: LOGIN_CREDENTIALS_ERROR, sugerirRecuperacao: false };
  return {
    mensagem: typeof dados.error === "string" && dados.error.trim() ? dados.error : LOGIN_CREDENTIALS_ERROR,
    sugerirRecuperacao: false,
  };
}
```

- [ ] **Step 4: `page.tsx`**
  - Remover a constante `LOGIN_CREDENTIALS_ERROR` da linha 48. Se ela tiver outro uso na página, importar a de `./login-erros`.
  - Importar `mensagemDeErroDoLogin`.
  - Criar o estado `const [sugerirRecuperacao, setSugerirRecuperacao] = useState(false);` junto de `loginError`.
  - Em `handleSubmit`:
    - acrescentar `setSugerirRecuperacao(false);` depois de `setLoginError(null);`;
    - trocar `const result = await response.json();` por `const result = await response.json().catch(() => null);`. Uma resposta sem JSON, como a de um 502 da borda, deixa de cair em "Não foi possível conectar".
    - trocar o bloco `if (!response.ok) {...}` por:
```tsx
      if (!response.ok) {
        const erro = mensagemDeErroDoLogin(response.status, result);
        setLoginError(erro.mensagem);
        setSugerirRecuperacao(erro.sugerirRecuperacao);
        return;
      }
```
  - No aviso (linhas 295 a 302), trocar o `span` por:
```tsx
                  <div className="min-w-0 text-[13px] font-semibold text-red-700 leading-snug">
                    <p>{erroGoogle || loginError}</p>
                    {!erroGoogle && sugerirRecuperacao && (
                      <Link href="/forgot-password" className={`${authTextLink} mt-1 inline-block text-[13px]`}>
                        Esqueci minha senha
                      </Link>
                    )}
                  </div>
```
  - Conferir que o botão de envio já usa `disabled={submitting}`. Se não usar, acrescentar e registrar no relatório.

- [ ] **Step 5:** em `frontEnd/`: `npx vitest run src/app/login && npx tsc --noEmit && npx eslint src/app/login`. Expected: PASS, tsc 0 e nenhum erro novo de lint.

- [ ] **Step 6: Verificação manual, só com teclado (frontend/04):**
  - com o backend local em `RATE_LIMIT_MODE=local`, errar a senha 5 vezes e tentar a 6ª com a senha certa;
  - o aviso aparece com a mensagem e o link;
  - Tab chega ao link, e Enter abre `/forgot-password`;
  - registrar no relatório.

### Task 23: Verificação da Etapa 4

**Files:** nenhuma alteração.

- [ ] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test && npm run build`. Expected: verde.
- [ ] **Step 2:** Integração em Docker (procedimento do Plan 1). Expected: `comm -13` vazio; Task 16 e Task 21 verdes.
- [ ] **Step 3:** Frontend: `npx tsc --noEmit && npm test && npm run build && npx eslint 2>&1 | tail -3`. Expected: verde, sem erro novo de lint.
- [ ] **Step 4:** `grep -rn "comparePassword" BackEnd/src --include=*.ts | grep -v __tests__`. Toda chamada que verifica senha digitada por alguém precisa estar coberta pelo throttle (login, prova de conta e admin) ou ser comparação interna.
  - Se aparecer outra rota que compara senha informada pelo usuário, **parar e avisar o Arquiteto**. Isso é lacuna de planejamento.
  - Não incluir a rota por conta própria.
- [ ] **Step 5: Relatório:**
  - arquivos por task;
  - testes novos;
  - saídas de `comm`;
  - o resultado do grep do Step 4;
  - a verificação manual da Task 22.

**Checklist do Pedro (Etapa 4)**

Antes do deploy:
1. A Etapa 3 está publicada há 24 h ou mais, sem anomalia.
2. Commit da etapa. Publicar o Backend primeiro: o frontend antigo já mostra o `error` do 429 e não quebra.

Depois do deploy, com uma conta de teste sua:
3. Errar a senha 5 vezes no mesmo navegador. A 6ª tentativa, mesmo com a senha certa, mostra "Muitas tentativas de senha para esta conta..." e o link "Esqueci minha senha".
4. Com a conta ainda bloqueada:
   - "Continuar com Google" entra, se a conta tiver Google;
   - "Esqueci minha senha" envia o e-mail;
   - o reset pelo link troca a senha e já entra.
5. `/dev/performance`: aparecem os chips `senha:par:bloqueado` e `senha:conta:falha`. `/dev/security`: o KPI "Rate limit hits" registra o bloqueio.

Depois de 24 h:
6. Nenhum relato de usuário travado no login. Se houver, verificar se usa Google ou se fez o reset, antes de mexer em limite.

**Rollback:** redeploy do deployment anterior. As chaves `cp:rl:v3:auth:*` expiram em 15 minutos.

---

# ETAPA 5: Passagem das dimensões de IP para enforce (O8, R2.16)

Etapa operacional, feita pelo Pedro só por variável de ambiente, sem código. O Arquiteto e o Revisor não participam, salvo se um critério falhar.

**Ferramentas:**
- `node scripts/rate-limit-metricas.mjs --dias N [--politica X]`, com `RATE_LIMIT_REDIS_URL` público;
- `/dev/performance`, com as tabelas por dimensão e os chips do throttle;
- `/dev/security`.

**Critério para cada dimensão `ip`:**
- `bloqueariam` igual a 0 no período; ou
- todo `bloqueariam` explicado por ataque, isto é, concentrado em poucos minutos (`minutosComBloquearia` baixo) e coincidente com `RATE_LIMIT_HIT` de sujeito ou par no `/dev/security`.

Se houver `bloqueariam` espalhado por muitos minutos sem ataque, é usuário legítimo atrás de um IP compartilhado (rede corporativa, operadora com CGNAT). Nesse caso, **subir o `max` daquela dimensão**, não passar para enforce.

### Task 24: Fase A, auth (7 dias ou mais depois do deploy da Etapa 3)

- [ ] **Step 1:** Rodar `node scripts/rate-limit-metricas.mjs --dias 7` e aplicar o critério a:
  - `authLogin.ip`, `authLookup.ip`, `authSignup.ip`, `authRecovery.ip`, `authReset.ip` e `authRefresh.ip`;
  - os chips `senha:ip:bloquearia` do `/dev/performance`, olhando as duas réplicas.
- [ ] **Step 2:** Mesclar no `RATE_LIMIT_POLICY_OVERRIDES_JSON` do Backend (preservando entradas existentes) só as dimensões aprovadas:
```json
{"authLogin":{"ip":{"mode":"enforce"}},"authLookup":{"ip":{"mode":"enforce"}},"authSignup":{"ip":{"mode":"enforce"}},
 "authRecovery":{"ip":{"mode":"enforce"}},"authReset":{"ip":{"mode":"enforce"}},"authRefresh":{"ip":{"mode":"enforce"}},
 "authFailures":{"senha":{"ip":{"mode":"enforce"}}}}
```
- [ ] **Step 3:** Depois do reinício, conferir na linha `rate-limit-subida` das duas réplicas que:
  - `overrides` lista as entradas;
  - `forcadasObserve` está vazio. Se não estiver, o segredo do proxy sumiu e o enforce de IP não vale (R2.15).
- [ ] **Step 4:** Por 48 h:
  - a coluna "Bloqueadas" das dimensões `ip` mostra só valores baixos e explicáveis;
  - não há relato de "Muitas tentativas" de usuário legítimo.

**Rollback:** tirar a entrada da dimensão do JSON e reiniciar. O efeito é imediato e não precisa de deploy.

### Task 25: Fase B, demais políticas (cerca de 2 semanas depois do deploy da Etapa 3)

- [ ] **Step 1:** Rodar `node scripts/rate-limit-metricas.mjs --dias 14`. Aplicar o mesmo critério a `defaultMutation.ip`, `orderMutation.ip`, `checkout.ip`, `orderStatus.ip`, `paymentStatus.ip`, `cupomTentativa.ip` e `bugReport.ip`.
- [ ] **Step 2:** Mesclar os overrides aprovados, no mesmo formato. **`defaultRead.ip` continua em observe** (R2.7).
- [ ] **Step 3:** Repetir os Steps 3 e 4 da Task 24.
- [ ] **Step 4:** Com as métricas de 14 dias em mãos, decidir as rotas candidatas listadas no fechamento.
- [ ] **Step 5:** Depois de 30 dias estáveis, abrir uma tarefa pequena e separada para:
  - mover para os padrões do código (`PADRAO` e `FALHAS_PADRAO` em `rate-limit-policies.ts`) os modos que ficaram em enforce;
  - esvaziar o override.

  Hoje o enforce depende de uma variável de ambiente; se ela se perder, o sistema volta em silêncio para observe. O resumo de subida mostra isso, mas o padrão certo deve estar no código.

---

## Self-review

**Cobertura da Spec:**

| Requisito | Onde |
|---|---|
| D6, R2.12 (origem e fonte do IP), aceite k | Task 2 |
| R2.12a, D26 (ban por snapshot), aceite m | Task 3 |
| D24, R2.24 (telemetria do Redis) | Tasks 4 e 6 |
| R2.13, R2.14 (internal e cabeçalhos do Next), aceite f | Tasks 5 e 13, Task 16 |
| R4.1 e C5 (410), R4.3 (`useCpfLookup`), D21 | Tasks 8 e 9 |
| O11, aceite l | checklist da Etapa 1, portão da Etapa 3 |
| R2.6 a R2.11, C3, E4, aceites a, h, i | Tasks 11, 13 e 14 |
| R2.1 a R2.5, R2.25, aceites b, c, g | Tasks 12, 13 e 16 |
| R2.15 | Task 13 (`forcarIpEmObserve`) e Task 14 (resumo) |
| R2.16, E3 | padrões da Task 11; Etapa 5 |
| R2.23 (resumo de subida) | Task 14 |
| R2.24 (dimensões, origens, throttle), aceite j | Tasks 2, 13, 15 e 20 |
| R2.17 a R2.22, C4, E5, aceites d, e | Tasks 19, 20 e 21 |
| R2.20 no frontend | Task 22 |
| R4.2 (remoção definitiva das rotas 410) | **pendente:** ciclo seguinte ao deploy da Etapa 2. Revisar em **15/01/2027**: se `/dev/security` e os logs mostrarem zero chamadas às quatro rotas nos últimos 14 dias, abrir a remoção (rotas, `endpoints-removidos.ts`, entradas `authLookup` correspondentes na tabela) |

**Consistência entre tasks:**
- Task 13 define `hmacDoRateLimit`, `CONFIG_RATE_LIMIT`, `DIMENSOES_FORCADAS`, `montarBaldes`, `resolucaoDaRequisicao`, `registrarAvaliacao`, `registrarDecisao` e `contadoresDe`.
- Task 14 define `coletarRota`, `rotasColetadas` e `resumoDeSubida`, usados nas Tasks 16 e 18.
- Task 15 usa `contadoresDe` e `dimensoesPendentes`.
- Task 19 define `reservarBaldes`, `decrementarBaldes` e `apagarBaldes`.
- Task 20 define `authThrottle`, `alvoDaRequisicao`, `respostaDoBloqueio`, `responderBloqueio`, `ThrottleBloqueadoError` e `registrarThrottle`, usados na Task 21.
- O tsc fica vermelho só entre as Tasks 12 e 14, e isso está declarado nas próprias tasks.

**Placeholders:** não há. Os pontos que dependem de fixture de teste (Task 21) indicam o arquivo de referência e proíbem afrouxar a asserção.

## Fechamento

**Políticas removidas:**
- `orderStart` e `tracking`: nenhuma rota casava com elas (provado na Task 16).
- `disabled`: GETs sem entrada passam a `defaultRead`, só em observe.
- `mfa`: retirada na Task 18A (Emenda E9, sem MFA). `politicasSemRota` fica vazio.

**Rotas candidatas a política própria** (decisão do Pedro com as métricas da Task 25):

| Rota | Hoje | Sugestão |
|---|---|---|
| POST `/api/pedidos/:pedidoId/cortesia`, `/cortesia/reconhecer`, `/finalizar-cortesia` | orderMutation 30/1m por ator e pedido | `cupomTentativa` (10/5m por ator): código com valor monetário; abrir outro pedido zera o contador atual |
| POST `/api/inscricoes/cortesia/pesquisar`, `/cortesia/vincular` | defaultMutation 60/1m | política própria por ator, cerca de 10/1m (pesquisa por dado de terceiro) |
| POST `/api/inscricoes/:id/transferir` (admin) | defaultMutation 60/1m | `adminMutation` ou 5/1m por ator |
| POST `/api/meia-entrada/comprovantes` | defaultMutation 60/1m | cerca de 10/1m por ator (upload) |

**Limitações aceitas:**
1. **Reset de senha e sujeito do login.**
   - O reset zera a conta no throttle (`email:` e `usuario:`), mas o balde `authLogin.subject` do avaliador continua contando até o fim da janela de 15 min.
   - Depois de um ataque contra um e-mail, o login **por senha** desse e-mail pode continuar barrado por até 15 min, mesmo com a senha nova.
   - O usuário não fica travado: o reset já autentica, e Google e magic link seguem livres.
   - Zerar o sujeito no reset deixaria um atacante com acesso ao e-mail da vítima limpar o contador. Não vale o acoplamento.
2. **Redis fora.** Com o Redis indisponível, desfazer reserva e apagar par só agem na memória local. A reserva feita antes no Redis fica valendo até a janela expirar. É conservador (D8).
3. **Eventos em `/api/admin`.** `RATE_LIMIT_HIT` de rotas em `/api/admin` (reautenticação do admin) não é gravado, por regra existente de `security.service.ts:28`. A métrica do throttle cobre o caso.
4. **Métricas por instância.** As métricas em memória são por instância (o snapshot informa). A visão somada fica no Redis, pelo script.
5. **Custo por GET.** `defaultRead` soma uma ida ao Redis do rate limit por GET de usuário. O custo foi aceito com o O11, com p95 abaixo de 20 ms. Conferir o p95 no checklist da Etapa 3. Se subir, a alternativa é reduzir `defaultRead` a amostragem, numa mudança separada.

**Dependências para os próximos Plans:**
- **Plan 3:** o aceite F4 b (bcrypt uma vez nos ramos de inexistente, inativo e sem senha) mexe no mesmo handler de login. As linhas do throttle ficam **antes** do `findFirst`, e o `registrarFalha` de cada ramo se mantém.
- **Plan 3, D12:** o Plan 3 torna `PROXY_CLIENT_IP_SECRET` obrigatório em produção. Depois disso, `forcarIpEmObserve` só age fora de produção.
- **Plan 4:** só política de senha (Emenda E9). Não usa o rate limit além do que já existe.

<!-- FIM DO PLAN 2. -->
